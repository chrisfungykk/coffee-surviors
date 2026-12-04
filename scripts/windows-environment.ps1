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
    $cmdName = if ($Transfer) {'Move-Coffee.cmd'} else {'Start-Coffee.cmd'}
    $entry = Join-Path (Split-Path -Parent $PSScriptRoot) $cmdName
    if (!(Test-Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\RunOnce')) {New-Item 'HKCU:\Software\Microsoft\Windows\CurrentVersion\RunOnce' -Force | Out-Null}
    New-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\RunOnce' -Name 'CoffeeROSetup-10' -Value ('"'+(Join-Path ([Environment]::SystemDirectory) 'cmd.exe')+'" /d /c ""'+$entry+'""') -PropertyType String -Force | Out-Null
    Write-Host '需要重新啟動 Windows。登入後會從此專案繼續。'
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
    Write-Host "  正在安裝 $id，可能需要 Windows 授權。"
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
        Write-Host "  正在從軟體供應商下載 $id。"
        Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $file
        Write-Host "  下載完成，驗證安裝程式簽章。"
        $sig=Get-AuthenticodeSignature -LiteralPath $file
        if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch $publisher) {throw 'Installer signature verification failed'}
        $proc=Start-Process -FilePath $file -ArgumentList $arguments -PassThru -Wait -WindowStyle Hidden
        if ($proc.ExitCode -in @(3010,1641)) {Resume-AfterRestart}
        if ($proc.ExitCode -ne 0) {throw "Installer failed: $id ($($proc.ExitCode))"}
    } finally { if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file} }
}
function Get-CoffeeDockerHomes {
    Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop'
    Join-Path $env:ProgramFiles 'Docker\Docker'
}
function Set-CoffeeDockerPath {
    foreach ($installDir in (Get-CoffeeDockerHomes)) {
        $bin = Join-Path $installDir 'resources\bin'
        if ($bin -notin ($env:Path -split ';')) { $env:Path += ';' + $bin }
    }
}
function Test-CoffeeCompose {
    $cmd = Get-Command docker -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (!$cmd) {return $false}
    try { & $cmd.Source compose version *> $null; return ($LASTEXITCODE -eq 0) }
    catch { return $false }
}
function Find-CoffeeDesktop {
    foreach ($homeDir in (Get-CoffeeDockerHomes)) {
        $candidate=Join-Path $homeDir 'Docker Desktop.exe'
        if (Test-Path -LiteralPath $candidate) { return $candidate }
    }
}
function Initialize-CoffeeEnvironment([switch]$Transfer) {
    Write-Host '[1/6] 檢查 Python 3.10 以上版本'
    $python = Find-CoffeePython
    if (!$python) { Install-CoffeeDependency 'Python.Python.3.13'; $python = Find-CoffeePython }
    if (!$python) { throw '安裝後仍找不到可執行的 Python。' }
    Write-Host "  已找到 Python：$python"
    if ($Transfer) { return }
    Write-Host '[2/6] 檢查 WSL、Docker 與 Compose'
    Set-CoffeeDockerPath
    $desktop=Find-CoffeeDesktop
    $needsDocker=!(Test-CoffeeCompose)
    if (!$needsDocker) { Write-Host '  已找到 Docker Compose。' }
    $engineIssue = if ($desktop -and !$needsDocker) { Get-CoffeeDockerError }
    if ($needsDocker -or ($engineIssue -and $engineIssue -notmatch 'denied|permission|\u62d2\u7d55|\u62d2\u7edd')) {
        $wsl=Get-Command wsl.exe -ErrorAction SilentlyContinue
        if ($wsl) {
            Write-Host '  正在檢查 WSL 狀態。'
            & $wsl.Source --status *> $null
            if ($LASTEXITCODE -ne 0) {
                Write-Host '  正在安裝 WSL，請留意 Windows 授權視窗。'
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
    Write-Host '[3/6] 檢查 Docker 引擎連線'
    if ($desktop) {
        $probe = Get-CoffeeDockerError
        if ($probe -and $probe -notmatch 'denied|permission|\u62d2\u7d55|\u62d2\u7edd') {
            if (!(Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue)) {Start-Process -FilePath $desktop -WindowStyle Hidden}
            Write-Host '  等待 Docker Desktop 啟動。'
            $wait = [Diagnostics.Stopwatch]::StartNew()
            for ($i=0;$i -lt 90;$i++) {
                Start-Sleep 2
                if (!(Get-CoffeeDockerError)) {break}
                Write-Host ('  等待 Docker 引擎，已過 {0} 秒。' -f [int]$wait.Elapsed.TotalSeconds)
                if ($wait.Elapsed.TotalSeconds -ge 180) {break}
            }
        }
    }
    & $python -X utf8 scripts/repair-db.py --check-engine
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host '  Docker 引擎連線成功。'
}
if ($MyInvocation.InvocationName -ne '.') {
    $ErrorActionPreference = 'Stop'
    [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
    Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
    Initialize-CoffeeEnvironment
    exit 0
}
