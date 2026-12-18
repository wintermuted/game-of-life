#!/usr/bin/env sh
# Linux/macOS entry point for local.ps1; arguments pass through unchanged,
# for example: ./packages/server/scripts/local.sh start -UiPort 32100
set -eu
if ! command -v pwsh >/dev/null 2>&1; then
  echo 'local.sh needs PowerShell 7 (pwsh): https://learn.microsoft.com/powershell/scripting/install/installing-powershell' >&2
  exit 127
fi
exec pwsh -NoLogo -NoProfile -File "$(dirname "$0")/local.ps1" "$@"
