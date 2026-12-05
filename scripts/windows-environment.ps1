function Invoke-CoffeePythonOutput([string]$File, [string]$Arguments) {
    $info = New-Object Diagnostics.ProcessStartInfo
    $info.FileName = $File
    $info.Arguments = $Arguments
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $info.StandardOutputEncoding = [Text.Encoding]::UTF8
    $info.StandardErrorEncoding = [Text.Encoding]::UTF8
    $info.EnvironmentVariables['PYLAUNCHER_ALLOW_INSTALL'] = '0'
    $info.EnvironmentVariables['PYTHONIOENCODING'] = 'utf-8'
    $info.EnvironmentVariables['PYTHONUTF8'] = '1'
    $info.EnvironmentVariables.Remove('PYLAUNCHER_ALWAYS_INSTALL')
    $process = $null
    try {
        $process = [Diagnostics.Process]::Start($info)
        $output = $process.StandardOutput.ReadToEndAsync()
        $errors = $process.StandardError.ReadToEndAsync()
        if (!$process.WaitForExit(8000)) { $process.Kill(); return $null }
        if ($process.ExitCode -ne 0) { return $null }
        return $output.Result.Trim()
    } catch { return $null }
    finally { if ($process) { $process.Dispose() } }
    return $null
}
function Invoke-CoffeePythonProbe([string]$File, [string]$Prefix = '') {
    # ASCII JSON survives Windows PowerShell's OEM/ANSI/UTF-8 output mismatch.
    $output = Invoke-CoffeePythonOutput $File ($Prefix + ' -I -X utf8 -c "import sys,json; print(json.dumps(sys.executable,ensure_ascii=True)) if sys.version_info >= (3,10) else sys.exit(1)"')
    try {
        $exe = $output | ConvertFrom-Json -ErrorAction Stop
        if ($exe -is [string] -and [IO.Path]::IsPathRooted($exe) -and (Test-Path -LiteralPath $exe -PathType Leaf)) { return $exe }
    } catch { return $null }
    return $null
}
function Get-CoffeeRegisteredPython {
    # PEP 514: all companies/tags, both hives and both registry views.
    foreach ($hive in @([Microsoft.Win32.RegistryHive]::CurrentUser, [Microsoft.Win32.RegistryHive]::LocalMachine)) {
        foreach ($view in @([Microsoft.Win32.RegistryView]::Registry64, [Microsoft.Win32.RegistryView]::Registry32)) {
            $base = $null; $pythonKey = $null
            try {
                $base = [Microsoft.Win32.RegistryKey]::OpenBaseKey($hive, $view)
                $pythonKey = $base.OpenSubKey('Software\Python')
                if (!$pythonKey) { continue }
                foreach ($company in $pythonKey.GetSubKeyNames()) {
                    $companyKey = $pythonKey.OpenSubKey($company)
                    try {
                        foreach ($tag in ($companyKey.GetSubKeyNames() | Sort-Object -Descending)) {
                            $install = $companyKey.OpenSubKey($tag + '\InstallPath')
                            if (!$install) { continue }
                            try {
                                $exe = $install.GetValue('ExecutablePath')
                                if ($exe -is [string] -and $exe) { [Environment]::ExpandEnvironmentVariables($exe) }
                                $homeDir = $install.GetValue('')
                                if ($homeDir -is [string] -and $homeDir) { [IO.Path]::Combine([Environment]::ExpandEnvironmentVariables($homeDir), 'python.exe') }
                            } catch { Write-Verbose ('Invalid Python registration: ' + $_.Exception.GetType().Name)
                            } finally { $install.Dispose() }
                        }
                    } finally { if ($companyKey) { $companyKey.Dispose() } }
                }
            } catch { Write-Verbose ('Python registry search: ' + $_.Exception.Message) }
            finally { if ($pythonKey) { $pythonKey.Dispose() }; if ($base) { $base.Dispose() } }
        }
    }
}
function Get-CoffeePythonCandidates {
    $candidates = @()
    $localDirs = @($env:LOCALAPPDATA)
    if ($env:USERPROFILE) { $localDirs += Join-Path $env:USERPROFILE 'AppData\Local' }
    $localDirs = @($localDirs | Where-Object { $_ } | Select-Object -Unique)
    foreach ($base in $localDirs) {
        $patterns = @('Python\pythoncore-*\python.exe', 'Programs\Python\Python*\python.exe')
        foreach ($pattern in $patterns) {
            $candidates += @(Get-Item -Path (Join-Path $base $pattern) -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -ExpandProperty FullName)
        }
    }
    $candidates += @(Get-CoffeeRegisteredPython)
    foreach ($base in (@($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:ProgramW6432) | Where-Object { $_ } | Select-Object -Unique)) {
        $candidates += @(Get-Item -Path (Join-Path $base 'Python*\python.exe') -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -ExpandProperty FullName)
    }
    # An installer changes persisted PATH without changing this process's PATH.
    foreach ($pathDir in (([Environment]::GetEnvironmentVariable('Path', 'User') + ';' + [Environment]::GetEnvironmentVariable('Path', 'Machine')) -split ';')) {
        if (!$pathDir.Trim()) { continue }
        foreach ($name in @('python.exe', 'python3.exe', 'py.exe')) {
            try {
                $directory = [Environment]::ExpandEnvironmentVariables($pathDir.Trim().Trim('"'))
                if ([IO.Path]::IsPathRooted($directory)) { $candidates += [IO.Path]::Combine($directory, $name) }
            } catch { Write-Verbose ('Invalid Python PATH entry: ' + $_.Exception.GetType().Name) }
        }
    }
    $candidates += @(Get-Command python,python3,py -All -CommandType Application -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source)
    if ($env:WINDIR) { $candidates += Join-Path $env:WINDIR 'py.exe' }
    foreach ($base in $localDirs) { $candidates += Join-Path $base 'Programs\Python\Launcher\py.exe' }
    $candidates | Where-Object { $_ } | Select-Object -Unique
}
function Find-CoffeePython {
    foreach ($candidate in (Get-CoffeePythonCandidates)) {
        if (!(Test-Path -LiteralPath $candidate -PathType Leaf)) { continue }
        $prefix = if ([IO.Path]::GetFileNameWithoutExtension($candidate) -eq 'py') { '-3' } else { '' }
        $exe = Invoke-CoffeePythonProbe $candidate $prefix
        if ($exe) {
            $verified = Invoke-CoffeePythonProbe $exe
            if ($verified) { return $verified }
        }
        if ($prefix) {
            # A broken/default old runtime must not hide other launcher runtimes.
            # Read ASCII selectors, not launcher paths in an unknown code page.
            # Ask each runtime to return its own path as escaped JSON instead.
            $listing = Invoke-CoffeePythonOutput $candidate '--list'
            foreach ($line in ($listing -split "`r?`n")) {
                if ($line -match '^\s*(-V:[A-Za-z0-9_.\-/]+|-\d[\d.\-]*)(?:\[-(?:32|64|arm64)\])?\s') {
                    $exe = Invoke-CoffeePythonProbe $candidate $Matches[1]
                    if ($exe) {
                        $verified = Invoke-CoffeePythonProbe $exe
                        if ($verified) { return $verified }
                    }
                }
            }
        }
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
        $wingetCode = $LASTEXITCODE
        if ($id -eq 'Python.Python.3.13') {
            if (Find-CoffeePython) { return }
            Write-Host "  winget 已結束（$wingetCode），仍未找到可執行的 Python，繼續自動修復。"
        } elseif ($wingetCode -eq 0) { return }
        if ($wingetCode -in @(3010,1641)) { Resume-AfterRestart }
    }
    $arch=if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') {'arm64'} else {'amd64'}
    if ($id -eq 'Python.Python.3.13') {
        $url="https://www.python.org/ftp/python/3.13.9/python-3.13.9-$arch.exe"
        $publisher='Python Software Foundation';$arguments=@('/quiet','InstallAllUsers=0','PrependPath=1')
    } else {
        $url="https://desktop.docker.com/win/main/$arch/Docker%20Desktop%20Installer.exe"
        $publisher='Docker';$arguments=@('install','--user','--backend=wsl-2')
    }
    $file=Join-Path ([IO.Path]::GetTempPath()) ("coffee-install-"+[guid]::NewGuid()+".exe")
    try {
        Write-Host "  正在從軟體供應商下載 $id。"
        Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $file
        Write-Host "  下載完成，驗證安裝程式簽章。"
        $sig=Get-AuthenticodeSignature -LiteralPath $file
        if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch $publisher) {throw 'Installer signature verification failed'}
        $proc=Start-Process -FilePath $file -ArgumentList $arguments -PassThru -Wait -WindowStyle Hidden
        if ($id -eq 'Python.Python.3.13') {
            if (Find-CoffeePython) { return }
            if ($proc.ExitCode -eq 1638) {
                Write-Host '  已安裝其他版本（1638），但直譯器無法執行。嘗試修復既有 Python。'
                $proc=Start-Process -FilePath $file -ArgumentList '/repair','/quiet' -PassThru -Wait -WindowStyle Hidden
                if (Find-CoffeePython) { return }
            }
            if ($proc.ExitCode -in @(3010,1641)) { Resume-AfterRestart }
            throw "Python 自動安裝／修復後仍無可執行的 3.10 以上版本（代碼 $($proc.ExitCode)）。請到 Windows 設定 → 應用程式 → Python → 修改 → Repair，完成後重新執行此安裝器。1638 不代表安裝成功。"
        }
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
function Test-CoffeeWslVersion([string]$exe) {
    # Some WSL versions write UTF-16 even to a redirected stdout stream.
    $text = (& $exe --version 2>$null | Out-String) -replace '\x00',''
    if ($LASTEXITCODE -ne 0) { return $false }
    $first = [regex]::Match($text, '\d+\.\d+\.\d+')
    return $first.Success -and ([version]$first.Value -ge [version]'2.1.5')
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
        if (!$wsl -and $needsDocker) {
            throw '找不到 WSL。請確認 Windows 支援 Docker Desktop 並已開啟硬體虛擬化。'
        }
        if ($wsl) {
            Write-Host '  正在檢查 WSL 狀態。'
            & $wsl.Source --status *> $null
            if ($LASTEXITCODE -ne 0) {
                Write-Host '  正在安裝 WSL，請留意 Windows 授權視窗。'
                $installed=Start-Process -FilePath $wsl.Source -ArgumentList '--install','--no-distribution' -Verb RunAs -Wait -PassThru
                if ($installed.ExitCode -in @(0,3010,1641)) {Resume-AfterRestart}
                throw "WSL setup failed ($($installed.ExitCode))"
            }
            if ($needsDocker -and !(Test-CoffeeWslVersion $wsl.Source)) {
                Write-Host '  正在更新 WSL 以支援 Docker Desktop，請留意 Windows 授權視窗。'
                $updated=Start-Process -FilePath $wsl.Source -ArgumentList '--update','--web-download' -Verb RunAs -Wait -PassThru
                if ($updated.ExitCode -in @(3010,1641)) {Resume-AfterRestart}
                if ($updated.ExitCode -ne 0 -or !(Test-CoffeeWslVersion $wsl.Source)) {
                    throw 'WSL 更新未完成。請確認 Windows 更新及網路可用後，再啟動此專案。'
                }
            }
        }
        if ($needsDocker) {
            Install-CoffeeDependency 'Docker.DockerDesktop'
            Set-CoffeeDockerPath
            $desktop=Find-CoffeeDesktop
            if (!(Test-CoffeeCompose)) {throw 'Docker Desktop installation finished but Docker Compose could not start.'}
        }
    }
    Write-Host '[3/6] 檢查 Docker 引擎連線'
    if ($desktop) {
        $probe = Get-CoffeeDockerError
        if ($probe -and $probe -notmatch 'denied|permission|\u62d2\u7d55|\u62d2\u7edd') {
            if (!(Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue)) {Start-Process -FilePath $desktop -WindowStyle Hidden}
            Write-Host '  等待 Docker Desktop 啟動。首次安裝請在 Docker Desktop 視窗確認使用條款。'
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
