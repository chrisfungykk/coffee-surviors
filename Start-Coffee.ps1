param([switch]$Transfer)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
function Find-CoffeePython {
    $candidates = @()
    $localDirs = @($env:LOCALAPPDATA, (Join-Path $env:USERPROFILE 'AppData\Local')) | Select-Object -Unique
    foreach ($base in $localDirs) {
        $patterns = @('Python\pythoncore-*\python.exe', 'Programs\Python\Python*\python.exe')
        foreach ($pattern in $patterns) {
            $candidates += @(Get-Item -Path (Join-Path $base $pattern) -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -ExpandProperty FullName)
        }
    }
    $candidates += @(Get-Command py,python,python3 -All -CommandType Application -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source)
    foreach ($candidate in ($candidates | Select-Object -Unique)) {
        $options = @()
        if ([IO.Path]::GetFileNameWithoutExtension($candidate) -eq 'py') { $options += '-3' }
        try {
            $exe = & $candidate @options -c 'import sys; print(sys.executable) if sys.version_info >= (3,10) else sys.exit(1)' 2>$null
            if ($LASTEXITCODE -eq 0 -and $exe -and (Test-Path -LiteralPath $exe -PathType Leaf)) { return $exe }
        } catch { continue }
    }
    return $null
}
function Resume-AfterRestart {
    $entry = Join-Path $PSScriptRoot 'Start-Coffee.ps1'
    if (!(Test-Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\RunOnce')) {New-Item 'HKCU:\Software\Microsoft\Windows\CurrentVersion\RunOnce' -Force | Out-Null}
    New-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\RunOnce' -Name 'CoffeeROSetup-10' -Value ('powershell.exe -NoProfile -ExecutionPolicy Bypass -File "' + $entry + '"') -PropertyType String -Force | Out-Null
    Write-Host 'Restart Windows to complete setup. Coffee RO will resume after sign-in.'
    exit 3010
}
function Get-CoffeeDockerError {
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $command = Get-Command docker -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (!$command) {return 'Docker CLI not installed'}
    $info.FileName = $command.Path
    $info.Arguments = 'info --format "{{.ServerVersion}}"'
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardError = $true
    $info.StandardErrorEncoding = [Text.Encoding]::UTF8
    $info.RedirectStandardOutput = $true
    $process = [Diagnostics.Process]::Start($info)
    try {
        $errorText = $process.StandardError.ReadToEndAsync()
        $output = $process.StandardOutput.ReadToEndAsync()
        if (!$process.WaitForExit(10000)) {
            $process.Kill()
            return 'Docker engine startup timed out'
        }
        if ($process.ExitCode -ne 0) {return ('Docker: ' + $errorText.Result)}
    } catch {
        return $_.Exception.Message
    } finally {$process.Dispose()}
}
function Install-CoffeeDependency([string]$id) {
    $manager=Get-Command winget -ErrorAction SilentlyContinue
    if ($manager) {
        & $manager.Source install --id $id --exact --source winget --accept-source-agreements --accept-package-agreements --disable-interactivity
        if ($LASTEXITCODE -in @(3010,1641)) { Resume-AfterRestart }
        if ($LASTEXITCODE -eq 0) { return }
    }
    $arch=if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') {'arm64'} else {'amd64'}
    if ($id -eq 'Python.Python.3.13') {
        $url="https://www.python.org/ftp/python/3.13.9/python-3.13.9-$arch.exe"
        $publisher='Python Software Foundation';$arguments=@('/quiet','InstallAllUsers=0','PrependPath=1')
    } else {
        $url="https://desktop.docker.com/win/main/$arch/Docker%20Desktop%20Installer.exe"
        $publisher='Docker';$arguments=@('install','--backend=wsl-2')
    }
    $file=Join-Path ([IO.Path]::GetTempPath()) ("coffee-install-"+[guid]::NewGuid()+".exe")
    try {
        Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $file
        $sig=Get-AuthenticodeSignature -LiteralPath $file
        if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch $publisher) {throw 'Installer signature verification failed'}
        $proc=Start-Process -FilePath $file -ArgumentList $arguments -PassThru -Wait -WindowStyle Hidden
        if ($proc.ExitCode -in @(3010,1641)) {Resume-AfterRestart}
        if ($proc.ExitCode -ne 0) {throw "Installer failed: $id ($($proc.ExitCode))"}
    } finally { if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file} }
}
$python = Find-CoffeePython
if (!$python) {Install-CoffeeDependency 'Python.Python.3.13';$python=Find-CoffeePython}
if (!$python) {throw 'Python installation did not provide a working interpreter.'}
if ($Transfer) {
    & $python -X utf8 scripts/transfer-ui.py
    exit $LASTEXITCODE
}
$dockerHomes=@((Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop'),(Join-Path $env:ProgramFiles 'Docker\Docker'))
$dockerBins=$dockerHomes | ForEach-Object {Join-Path $_ 'resources\bin'}
$env:Path=$env:Path+';'+($dockerBins -join ';')
function Test-CoffeeCompose {
    $cmd = Get-Command docker -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (!$cmd) {return $false}
    try { & $cmd.Source compose version *> $null; return ($LASTEXITCODE -eq 0) }
    catch { return $false }
}
function Find-CoffeeDesktop {
    foreach ($homeDir in $dockerHomes) {
        $candidate=Join-Path $homeDir 'Docker Desktop.exe'
        if (Test-Path -LiteralPath $candidate) { return $candidate }
    }
}
$desktop=Find-CoffeeDesktop
$needsDocker=!(Test-CoffeeCompose)
if ($needsDocker -or ($desktop -and (Get-CoffeeDockerError))) {
    $wsl=Get-Command wsl.exe -ErrorAction SilentlyContinue
    if ($wsl) {
        & $wsl.Source --status *> $null
        if ($LASTEXITCODE -ne 0) {
            $installed=Start-Process -FilePath $wsl.Source -ArgumentList '--install','--no-distribution' -Verb RunAs -Wait -PassThru
            if ($installed.ExitCode -in @(0,3010,1641)) {Resume-AfterRestart}
            throw "WSL setup failed ($($installed.ExitCode))"
        }
    }
    if ($needsDocker) {
        Install-CoffeeDependency 'Docker.DockerDesktop'
        $desktop=Find-CoffeeDesktop
        if (!(Test-CoffeeCompose)) {throw 'Docker Desktop installation finished but Docker Compose could not start.'}
    }
}
if ($desktop) {
    $probe = Get-CoffeeDockerError
    if ($probe -and $probe -notmatch 'denied|permission|\u62d2\u7d55|\u62d2\u7edd') {
        if (!(Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue)) {Start-Process -FilePath $desktop -WindowStyle Hidden}
        for ($i=0;$i -lt 90;$i++) {
            Start-Sleep 2
            if (!(Get-CoffeeDockerError)) {break}
        }
    }
}
& $python -X utf8 scripts/repair-db.py --check-engine
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $python -X utf8 scripts/setup-environment.py --upgrade
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $python -X utf8 scripts/prepare-client.py
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $python -X utf8 scripts/repair-db.py --startup
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $python -X utf8 scripts/setup-environment.py --show
