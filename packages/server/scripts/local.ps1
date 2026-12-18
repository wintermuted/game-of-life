param(
    [ValidateSet('setup','start','stop','verify')][string] $Action = 'setup',
    [string] $StateDirectory,
    [ValidateRange(0,65535)][int] $UiPort = 0,
    [switch] $Ci,
    [switch] $LifecycleOnly,
    [switch] $SharedDeletion,
    [switch] $DeletionOnly,
    [string] $ProviderPatch,
    [switch] $RemoveOwnedState
)
$ErrorActionPreference = 'Stop'
if ($Ci -and $Action -ne 'verify') { throw 'CI mode is only supported for disposable verification.' }
if ($LifecycleOnly -and $Action -ne 'verify') { throw 'LifecycleOnly is only supported for disposable verification.' }
if ($SharedDeletion -and ($Action -ne 'verify' -or $LifecycleOnly)) { throw 'SharedDeletion requires disposable verification, separate from LifecycleOnly.' }
if ($DeletionOnly -and -not $SharedDeletion) { throw 'DeletionOnly requires SharedDeletion.' }
if ($ProviderPatch -and ($Ci -or $Action -ne 'verify')) { throw 'Provider patches are only allowed for explicit local disposable verification.' }
if ($ProviderPatch) { $ProviderPatch = (Resolve-Path -LiteralPath $ProviderPatch).Path }
$root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..'))
$server = Join-Path $root 'packages\server'
if (-not $StateDirectory) { $StateDirectory = Join-Path $root 'tmp\life-identity-local' }
$state = [System.IO.Path]::GetFullPath($StateDirectory)
$manifest = Join-Path $state 'run.json'
$revision = '127334fb9ab51b0419814d023583cfe99607ab5f'
function Run-Compose {
    $overlay = @()
    if ($Action -eq 'verify') { $overlay += @('-f', (Join-Path $server 'compose.identity.verify.yaml')) }
    if ($script:linuxHost) { $overlay += @('-f', (Join-Path $server 'compose.identity.linux.yaml')) }
    & docker compose --progress quiet --project-directory $script:source --env-file (Join-Path $script:source '.env') -p $script:run.project -f (Join-Path $script:source 'compose.yaml') -f (Join-Path $script:source 'compose.examples.yaml') -f (Join-Path $server 'compose.identity.yaml') @overlay @args
    if ($LASTEXITCODE -ne 0) { throw 'Task-owned Compose operation failed.' }
}
function Free-Port {
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
    $listener.Start()
    try { return $listener.LocalEndpoint.Port } finally { $listener.Stop() }
}
function Secret-File([string] $path, [switch] $Base64Url) {
    if (-not (Test-Path -LiteralPath $path)) {
        $bytes = [byte[]]::new(48)
        [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
        $value = [Convert]::ToBase64String($bytes)
        if ($Base64Url) { $value = $value.TrimEnd('=').Replace('+','-').Replace('/','_') }
        [System.IO.File]::WriteAllText($path, $value)
    }
}
if ($Action -eq 'verify' -and -not $PSBoundParameters.ContainsKey('StateDirectory')) {
    $state = Join-Path $root ('tmp\life-verify-' + [Guid]::NewGuid().ToString('N'))
    $manifest = Join-Path $state 'run.json'
}
if ($Action -eq 'verify' -and (Test-Path -LiteralPath $state)) {
    throw 'Verification requires a NEW unused StateDirectory; persistent instances will not be reset.'
}
$source = Join-Path $state 'provider'
$old = @{}
$verificationOwned = $false
$composeReady = $false
try {
    if ($Action -in @('setup','verify')) {
        if (-not (Test-Path $manifest)) {
            if ($Action -eq 'verify') {
                New-Item -ItemType Directory $state | Out-Null
                $verificationOwned = $true
            } else {
                New-Item -ItemType Directory -Force $state | Out-Null
            }
            $ports = @()
            while ($ports.Count -lt 4) {
                $port = Free-Port
                if ($ports -notcontains $port) { $ports += $port }
            }
            $run = @{
                project = 'life-identity-' + [Guid]::NewGuid().ToString('N').Substring(0,12)
                revision = $revision
                providerPatchSha256 = $(if ($ProviderPatch) { (Get-FileHash -LiteralPath $ProviderPatch -Algorithm SHA256).Hash.ToLowerInvariant() } else { $null })
                ports = $ports
            }
            $run | ConvertTo-Json | Set-Content -LiteralPath $manifest
        }
    }
    if (-not (Test-Path $manifest)) { throw 'Run setup first with this StateDirectory.' }
    $run = Get-Content -Raw $manifest | ConvertFrom-Json
    if ($run.project -notmatch '^life-identity-[a-f0-9]{12}$' -or $run.revision -ne $revision) {
        throw 'Unrecognized state manifest; no resources touched.'
    }
    if ($Action -in @('setup','verify') -and -not (Test-Path "$source\package.json")) {
        $account = & gh api user --jq .login
        if ($LASTEXITCODE -ne 0 -or $account -ne 'wintermuted') { throw 'Terminal GitHub credentials must belong to wintermuted.' }
        New-Item -ItemType Directory -Force $source | Out-Null
        & gh api "repos/wintermuted/player-character/tarball/$revision" > "$state\provider.tar.gz"
        if ($LASTEXITCODE -ne 0) { throw 'Pinned source download failed.' }
        & tar -xzf (Join-Path $state 'provider.tar.gz') -C $source --strip-components=1
        if ($LASTEXITCODE -ne 0) { throw 'Source archive extraction failed.' }
        if ($ProviderPatch) {
            # Do not let Git discover this consumer's enclosing worktree and skip provider paths.
            & git -C $source init --quiet
            if ($LASTEXITCODE -ne 0) { throw 'Private paired-provider repository initialization failed.' }
            & git -C $source apply -- $ProviderPatch
            if ($LASTEXITCODE -ne 0) { throw 'Explicit paired-provider patch failed.' }
            & git -C $source apply --reverse --check -- $ProviderPatch
            if ($LASTEXITCODE -ne 0) { throw 'Paired-provider patch application could not be confirmed.' }
            Write-Warning 'Verifying unpublished paired provider changes, not the immutable pin alone.'
        }
        Remove-Item -LiteralPath "$state\provider.tar.gz"
        & (Join-Path $source 'scripts\setup.ps1')
    }
    if ($Action -in @('setup','verify')) {
        # Docker creates missing bind sources as root on Linux; create them as the host user.
        if ($Ci -or $IsLinux) {
            foreach ($directory in @('identity\tls','identity\clients')) {
                New-Item -ItemType Directory -Force (Join-Path $state $directory) | Out-Null
            }
        }
        foreach ($app in @('a','b')) {
            $directory = Join-Path $state "bff\$app"
            New-Item -ItemType Directory -Force $directory | Out-Null
            Secret-File (Join-Path $directory 'runtime')
            Secret-File (Join-Path $directory 'migration')
            Secret-File (Join-Path $directory 'cleanup') -Base64Url
        }
        $enrollment = Join-Path $state 'bff\deletion'
        New-Item -ItemType Directory -Force $enrollment | Out-Null
        if ($SharedDeletion) { [IO.File]::WriteAllText((Join-Path $enrollment 'apps.json'), '[]') }
    }
    $linuxHost = $false
    if ($Action -in @('start','stop','verify')) {
        $engine = & docker info --format '{{.OperatingSystem}}' 2>$null
        if ($LASTEXITCODE -ne 0) { throw 'Docker engine unavailable.' }
        # Docker Desktop (Windows, macOS or Linux) routes host.docker.internal and maps
        # bind-mount ownership itself; a plain Linux engine needs the Linux overlay.
        $linuxHost = $Ci -or ($IsLinux -and "$engine" -notmatch 'Docker Desktop')
    }
    $values = @{
        BFF_SOURCE = $server; BFF_STATE = Join-Path $state 'bff'
        LOCAL_STATE = Join-Path $state 'identity'
        IDENTITY_PORT = [string]$run.ports[0]; MAILPIT_PORT = [string]$run.ports[1]
        APP_A_PORT = [string]$run.ports[2]; APP_B_PORT = [string]$run.ports[3]
        LIFE_STATE = $state; LIFE_PROJECT = $run.project
        LIFE_CI = $(if ($Ci) { '1' } else { '' })
        LIFE_LINUX_HOST = $(if ($linuxHost) { '1' } else { '' })
        LOCAL_UID = $(if ($linuxHost -and -not $env:LOCAL_UID) { [string](& id -u) } else { $env:LOCAL_UID })
        LOCAL_GID = $(if ($linuxHost -and -not $env:LOCAL_GID) { [string](& id -g) } else { $env:LOCAL_GID })
        LIFE_PROVIDER_PATCHED = $(if ($ProviderPatch) { '1' } else { '' })
        LOCAL_UI_ORIGIN = $(if ($UiPort) { "http://host.docker.internal:$UiPort" } else { '' })
        LOCAL_SESSION_RENEWAL = '1'
        LIFE_SHARED_DELETION = $(if ($SharedDeletion) { '1' } else { '' })
        LIFE_CLEANUP_SECRET_FILE = $(if ($SharedDeletion) { '/secrets/cleanup' } else { '' })
        LIFE_DELETION_APPS_FILE = $(if ($SharedDeletion) { '/deletion/apps.json' } else { '' })
        SHARED_DELETION_LOCAL_HTTP = $(if ($SharedDeletion) { '1' } else { '0' })
    }
    foreach ($name in $values.Keys) {
        $old[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
        [Environment]::SetEnvironmentVariable($name, $values[$name], 'Process')
    }
    if ($Action -eq 'setup') { Write-Host "Configured isolated project $($run.project)." }
    if ($Action -in @('start','verify')) {
        $composeReady = $true
        Run-Compose run --rm --no-deps --build tls-setup
        Run-Compose up -d --build --wait --wait-timeout 240 identity
        Run-Compose run --rm seed-clients
        if ($SharedDeletion) {
            $apps = foreach ($app in @('a','b')) {
                $client = Get-Content -Raw (Join-Path $state "identity\clients\$app\client.json") | ConvertFrom-Json
                Copy-Item -LiteralPath (Join-Path $state "bff\$app\cleanup") -Destination (Join-Path $state "bff\deletion\$app.secret")
                @{ appId = "life-$app"; clientId = $client.clientId; name = "Game of Life $($app.ToUpperInvariant())"; cleanupUrl = "https://app-$app.example.com:3443/api/account-cleanup"; secretFile = "/deletion/$app.secret" }
            }
            [IO.File]::WriteAllText((Join-Path $state 'bff\deletion\apps.json'), (ConvertTo-Json -InputObject @($apps) -Depth 4))
        }
        Run-Compose up -d --build --wait --wait-timeout 240 app-a app-b
        Write-Host "A: http://app-a.localhost:$($run.ports[2]); B: http://app-b.localhost:$($run.ports[3]); inbox: http://localhost:$($run.ports[1])"
        if ($Action -eq 'verify') {
            Push-Location $root
            try {
                $verification = Join-Path $PSScriptRoot $(if ($DeletionOnly) { 'verify-deletion.mjs' } elseif ($LifecycleOnly) { 'verify-session.mjs' } else { 'verify.mjs' })
                & node --import tsx $verification
                if ($LASTEXITCODE -ne 0) { throw 'Live compatibility verification failed.' }
            } finally { Pop-Location }
        }
    }
    if ($Action -eq 'stop') {
        if ($RemoveOwnedState) { Run-Compose down --volumes } else { Run-Compose down }
    }
} catch {
    $failure = $_
    if ($verificationOwned -and $composeReady) {
        try { Run-Compose logs --no-color --tail 40 migrate-a migrate-b } catch { Write-Warning 'Migration diagnostics unavailable.' }
        & node --input-type=module -e 'import {pathToFileURL} from "node:url";const {identityHarness}=await import(pathToFileURL(process.argv[1]).href);await (await identityHarness()).failureEvidence();' (Join-Path $server 'scripts\identity-harness.mjs')
        if ($LASTEXITCODE -ne 0) { Write-Warning 'Runtime diagnostics unavailable.' }
    }
    throw $failure
} finally {
    try {
        if ($verificationOwned) {
            try {
                if ($composeReady) { Run-Compose down --volumes --rmi local }
            } finally {
                # Only exact private paths belonging to the exclusively created run.
                foreach ($private in @($source, (Join-Path $state 'identity'), (Join-Path $state 'bff'))) {
                    if (Test-Path -LiteralPath $private) { Remove-Item -LiteralPath $private -Recurse -Force }
                }
                $archive = Join-Path $state 'provider.tar.gz'
                if (Test-Path -LiteralPath $archive) { Remove-Item -LiteralPath $archive -Force }
            }
            Write-Host "Sanitized verification evidence: $(Join-Path $state 'evidence')"
        }
    } finally {
        foreach ($name in $old.Keys) { [Environment]::SetEnvironmentVariable($name, $old[$name], 'Process') }
    }
}
