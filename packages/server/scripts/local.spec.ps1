$ErrorActionPreference = 'Stop'
$runner = Join-Path $PSScriptRoot 'local.ps1'
$root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..'))
$fixture = Join-Path $root ('tmp\life-script-test-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $fixture | Out-Null
$global:lifeFixture = @{ mode = ''; dockerCalls = @(); ghCalls = 0 }
function Assert([bool] $condition, [string] $message) {
    if (-not $condition) { throw $message }
}
function gh {
    $global:lifeFixture.ghCalls++
    $global:LASTEXITCODE = 0
    if ($args -contains 'user') { return 'wintermuted' }
    return 'disposable archive fixture'
}
function tar {
    Assert ([System.IO.File]::Exists($args[([Array]::IndexOf($args, '-xzf') + 1)])) 'Native tar archive path must exist.'
    $directory = $args[([Array]::IndexOf($args, '-C') + 1)]
    New-Item -ItemType Directory -Force (Join-Path $directory 'scripts') | Out-Null
    Set-Content -LiteralPath (Join-Path $directory 'package.json') '{}'
    Set-Content -LiteralPath (Join-Path $directory 'partial.key') 'fixture-only'
    if ($global:lifeFixture.mode -eq 'extract') {
        $global:LASTEXITCODE = 1
        return
    }
    Set-Content -LiteralPath (Join-Path $directory 'scripts\setup.ps1') @'
Set-Content -LiteralPath (Join-Path (Split-Path $PSScriptRoot -Parent) '.env') 'fixture-only'
if ($global:lifeFixture.mode -eq 'provision') { throw 'Injected provisioning failure.' }
'@
    Set-Content -LiteralPath (Join-Path $directory 'compose.yaml') 'services: {}'
    Set-Content -LiteralPath (Join-Path $directory 'compose.examples.yaml') 'services: {}'
    $global:LASTEXITCODE = 0
}
function docker {
    $global:lifeFixture.dockerCalls += ,@($args)
    if ($args -contains 'compose') {
        if ($global:lifeFixture.expectedPatch) {
            Assert ([System.IO.File]::Exists((Join-Path $env:LIFE_STATE 'provider\paired.txt'))) 'Paired patch must actually modify the downloaded provider before startup.'
            $global:lifeFixture.patchObserved = $true
        }
        if ($env:LIFE_CI -eq '1') {
            foreach ($directory in @('tls','clients')) {
                Assert ([System.IO.Directory]::Exists((Join-Path $env:LOCAL_STATE $directory))) 'CI must pre-create runner-owned provider mounts.'
            }
        }
        for ($index = 0; $index -lt $args.Count - 1; $index++) {
            if ($args[$index] -in @('--env-file','-f')) {
                Assert ([System.IO.File]::Exists($args[$index + 1])) 'Native Compose file paths must exist.'
            }
        }
        foreach ($app in @('a','b')) {
            Assert ([System.IO.File]::Exists((Join-Path $env:BFF_STATE "$app\runtime"))) 'Native runtime secret path must exist.'
        }
    }
    $global:LASTEXITCODE = 0
    if (($args -contains 'run' -and $global:lifeFixture.mode -eq 'startup') -or
        ($args -contains 'down' -and $global:lifeFixture.mode -eq 'teardown')) {
        $global:LASTEXITCODE = 1
    }
}
function node { $global:LASTEXITCODE = 0 }
function Run-Case([string] $mode, [string] $action = 'verify', [switch] $Ci, [string] $ProviderPatch) {
    $global:lifeFixture.mode = $mode
    $global:lifeFixture.expectedPatch = [bool]$ProviderPatch
    $global:lifeFixture.patchObserved = $false
    $global:lifeFixture.dockerCalls = @()
    $directory = Join-Path $fixture $(if ($Ci) { "$mode-ci" } elseif ($ProviderPatch) { "$mode-patch" } else { $mode })
    $failed = $false
    try { & $runner $action -StateDirectory $directory -Ci:$Ci -ProviderPatch $ProviderPatch } catch { $failed = $true }
    Assert $failed "$mode should fail."
    return $directory
}
$old = $env:BFF_SOURCE
$oldCi = $env:LIFE_CI
try {
    $existing = Join-Path $fixture 'existing'
    New-Item -ItemType Directory (Join-Path $existing 'provider') | Out-Null
    $sentinel = Join-Path $existing 'provider\keep.txt'
    Set-Content -LiteralPath $sentinel 'unrelated state'
    $before = $global:lifeFixture.ghCalls
    $failed = $false
    try { & $runner verify -StateDirectory $existing } catch { $failed = $true }
    Assert $failed 'Existing directory without run.json must be rejected.'
    Assert ((Get-Content -Raw $sentinel).Trim() -eq 'unrelated state') 'Pre-existing state was changed.'
    Assert ($global:lifeFixture.ghCalls -eq $before) 'Rejected directory must not provision.'
    foreach ($mode in @('extract','provision','startup','teardown')) {
        $directory = Run-Case $mode
        foreach ($private in @('provider','provider.tar.gz','identity','bff')) {
            Assert (-not (Test-Path -LiteralPath (Join-Path $directory $private))) "$mode left private $private."
        }
        $downs = @($global:lifeFixture.dockerCalls | Where-Object { $_ -contains 'down' })
        Assert ($downs.Count -eq $(if ($mode -in @('startup','teardown')) { 1 } else { 0 })) "$mode teardown readiness mismatch."
        foreach ($call in @($global:lifeFixture.dockerCalls | Where-Object { $_ -contains 'compose' })) {
            Assert ($call -contains (Join-Path $root 'packages\server\compose.identity.verify.yaml')) 'Disposable verification must consistently use the direct-runtime overlay.'
        }
        Assert ([string]$env:BFF_SOURCE -eq [string]$old) "$mode did not restore environment."
        Assert ([string]$env:LIFE_CI -eq [string]$oldCi) "$mode did not restore CI mode."
    }
    $patch = Join-Path $fixture 'paired.patch'
    [System.IO.File]::WriteAllText($patch, "--- /dev/null`n+++ b/paired.txt`n@@ -0,0 +1 @@`n+Applied paired provider fixture.`n")
    $paired = Run-Case 'startup' -ProviderPatch $patch
    Assert $global:lifeFixture.patchObserved 'Paired verification silently skipped the provider patch.'
    Assert (@($global:lifeFixture.dockerCalls | Where-Object { $_ -contains 'run' }).Count -gt 0) 'Paired verification must reach startup after applying the patch.'
    Assert (-not (Test-Path (Join-Path $paired 'provider'))) 'Paired startup failure left private provider state.'
    $ciDirectory = Run-Case 'startup' -Ci
    $ciCompose = @($global:lifeFixture.dockerCalls | Where-Object { $_ -contains 'compose' })
    Assert ($ciCompose.Count -gt 0) 'CI verification should call Compose.'
    foreach ($call in $ciCompose) {
        Assert ($call -contains (Join-Path $root 'packages\server\compose.identity.ci.yaml')) 'CI startup and teardown must use the Linux overlay.'
    }
    Assert (-not (Test-Path (Join-Path $ciDirectory 'provider'))) 'CI startup failure left private provider state.'
    Assert ([string]$env:LIFE_CI -eq [string]$oldCi) 'CI failure did not restore environment.'
    $before = $global:lifeFixture.ghCalls
    $rejected = Run-Case 'ci-persistent' 'setup' -Ci
    Assert (-not (Test-Path $rejected)) 'CI mode must not create persistent state.'
    Assert ($global:lifeFixture.ghCalls -eq $before) 'Rejected CI mode must not provision.'
    $persistent = Run-Case 'provision' 'setup'
    Assert (Test-Path -LiteralPath (Join-Path $persistent 'provider\.env')) 'Setup must retain persistent private state.'
    Assert ($global:lifeFixture.dockerCalls.Count -eq 0) 'Provisioning-only setup should not call Docker.'
    Write-Host 'PASS: existing state rejection, extraction/provisioning/startup/teardown cleanup, CI isolation, environment restoration and persistent setup.'
} finally {
    Remove-Item -LiteralPath $fixture -Recurse -Force
    Remove-Variable -Name lifeFixture -Scope Global
}
