param([switch]$Transfer, [switch]$StartServices)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Set-Location -LiteralPath $PSScriptRoot
. (Join-Path $PSScriptRoot 'scripts/windows-environment.ps1')
if (!$StartServices -or $Transfer) { Initialize-CoffeeEnvironment -Transfer:$Transfer }
$python = Find-CoffeePython
if (!$python) { throw '找不到 Python。請重新啟動 Start-Coffee.cmd 檢查環境。' }
if ($Transfer) {
    & $python -X utf8 scripts/transfer-ui.py
    exit $LASTEXITCODE
}
Set-CoffeeDockerPath
Write-Host '[4/6] 更新專案設定及前端資源'
& $python -X utf8 scripts/setup-environment.py --upgrade
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $python -X utf8 scripts/prepare-client.py
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host '[5/6] 使用此專案建置遊戲與管理後台、啟動 PostgreSQL'
& $python -u -X utf8 scripts/repair-db.py --startup
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $python -X utf8 scripts/setup-environment.py --show
exit $LASTEXITCODE
