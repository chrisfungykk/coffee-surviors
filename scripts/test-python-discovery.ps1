# Real Python runtimes and disposable PEP 514 keys; no fake dependency executables.
param([Parameter(Mandatory=$true)][string]$Python)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
. (Join-Path $PSScriptRoot 'windows-environment.ps1')
$temp = Join-Path ([IO.Path]::GetTempPath()) ('coffee-python-qa-' + [guid]::NewGuid().ToString('N'))
$company = 'CoffeeQA_' + [guid]::NewGuid().ToString('N')
$saved = @{}
foreach ($name in @('LOCALAPPDATA','USERPROFILE','ProgramFiles','ProgramFiles(x86)','ProgramW6432','Path','PYTHONIOENCODING')) {
    $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
$views = @([Microsoft.Win32.RegistryView]::Registry64, [Microsoft.Win32.RegistryView]::Registry32)
function Assert-True($Value, [string]$Message) { if (!$Value) { throw $Message } }
try {
    $runtime = Join-Path $temp '中文使用者 空白\Programs\Python\Python310'
    & $Python -I -m venv --without-pip $runtime
    Assert-True ($LASTEXITCODE -eq 0) 'Cannot create actual Python venv'
    $exe = Join-Path $runtime 'Scripts\python.exe'
    $verified = Invoke-CoffeePythonProbe $exe
    Assert-True ($verified -eq $exe) 'Unicode/space executable path did not round trip'
    $env:PYTHONIOENCODING = 'cp950'
    Assert-True ((Invoke-CoffeePythonProbe $exe) -eq $exe) 'Inherited non-UTF8 encoding changed discovery'
    Assert-True (!(Invoke-CoffeePythonProbe $env:ComSpec)) 'Non-Python executable was accepted'
    Assert-True (!(Invoke-CoffeePythonProbe (Join-Path $temp 'missing.exe'))) 'Missing executable was accepted'
    Write-Output 'PASS real Python in Chinese/space path, cp950 parent, invalid and missing executable rejected'
    # The venv launcher is a real Python executable; place a complete venv at each search root.
    foreach ($spec in @(
        @('LOCALAPPDATA', 'local\Programs\Python\Python399'),
        @('USERPROFILE', 'profile\AppData\Local\Programs\Python\Python399'),
        @('ProgramFiles', 'machine\Python399'),
        @('ProgramFiles(x86)', 'machine32\Python399')
    )) {
        foreach ($n in @('LOCALAPPDATA','USERPROFILE','ProgramFiles','ProgramFiles(x86)','ProgramW6432')) {
            [Environment]::SetEnvironmentVariable($n, (Join-Path $temp 'absent'), 'Process')
        }
        $location = Join-Path $temp ($spec[1] + '\中文 空白')
        # Traditional layout expects python.exe at the runtime root, not Scripts.
        New-Item -ItemType Directory -Path $location -Force | Out-Null
        Copy-Item -LiteralPath $exe -Destination (Join-Path $location 'python.exe')
        Copy-Item -LiteralPath (Join-Path $runtime 'pyvenv.cfg') -Destination $location
        $expected = Join-Path $location 'python.exe'
        $searchBase = switch ($spec[0]) {
            'LOCALAPPDATA' { Join-Path $temp 'local' }
            'USERPROFILE' { Join-Path $temp 'profile' }
            'ProgramFiles' { Join-Path $temp 'machine' }
            'ProgramFiles(x86)' { Join-Path $temp 'machine32' }
        }
        # Keep the wildcard layout while retaining Chinese characters in the executable path.
        $parent = Split-Path $location
        Move-Item -LiteralPath (Join-Path $location 'python.exe') -Destination (Join-Path $parent 'python.exe')
        Move-Item -LiteralPath (Join-Path $location 'pyvenv.cfg') -Destination (Join-Path $parent 'pyvenv.cfg')
        $expected = Join-Path $parent 'python.exe'
        [Environment]::SetEnvironmentVariable($spec[0], $searchBase, 'Process')
        Assert-True ($expected -in @(Get-CoffeePythonCandidates)) ('Search source missing: ' + $spec[0])
        Assert-True ((Invoke-CoffeePythonProbe $expected) -eq $expected) ('Search result cannot execute: ' + $spec[0])
        if ($spec[0] -in @('LOCALAPPDATA','USERPROFILE')) {
            Assert-True ((Find-CoffeePython) -eq $expected) ('Find did not select runtime: ' + $spec[0])
        }
        Write-Output ('PASS actual runtime discovery: ' + $spec[0])
    }
    foreach ($view in $views) {
        $base = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::CurrentUser, $view)
        try {
            # A stale mapped drive or malformed registration must not hide the next tag.
            $bad = $base.CreateSubKey('Software\Python\' + $company + '\9.stale\InstallPath')
            try { $bad.SetValue('', 'COFFEE_MISSING_DRIVE:\Python') } finally { $bad.Dispose() }
            $key = $base.CreateSubKey('Software\Python\' + $company + '\3.99\InstallPath')
            try { $key.SetValue('ExecutablePath', $exe); $key.SetValue('', (Split-Path $exe)) } finally { $key.Dispose() }
            Assert-True ($exe -in @(Get-CoffeeRegisteredPython)) ('PEP 514 custom executable missing: ' + $view)
            $key = $base.OpenSubKey('Software\Python\' + $company + '\3.99\InstallPath', $true)
            try { $key.DeleteValue('ExecutablePath') } finally { $key.Dispose() }
            Assert-True ($exe -in @(Get-CoffeeRegisteredPython)) ('PEP 514 InstallPath default missing: ' + $view)
            $bad = $base.OpenSubKey('Software\Python\' + $company + '\9.stale\InstallPath', $true)
            try { $bad.SetValue('', '"invalid"') } finally { $bad.Dispose() }
            Assert-True ($exe -in @(Get-CoffeeRegisteredPython)) ('Malformed registration hid valid tag: ' + $view)
            Write-Output ('PASS real HKCU PEP 514 executable/default path: ' + $view)
        } finally { $base.Dispose() }
    }
    foreach ($name in $saved.Keys) { [Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process') }
    $env:Path = (Split-Path $exe) + ';' + $saved['Path']
    Assert-True ($exe -in @(Get-CoffeePythonCandidates)) 'Process PATH runtime missing'
    $launcher = Get-Command py -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($launcher) {
        $selected = Invoke-CoffeePythonProbe $launcher.Source '-3'
        Assert-True ($selected -and (Invoke-CoffeePythonProbe $selected)) 'Actual py launcher runtime failed'
        Write-Output 'PASS actual py launcher and direct executable revalidation'
    } else { Write-Output 'UNVERIFIED py launcher unavailable' }
    Write-Output 'PASS discovery suite completed (Windows PowerShell, actual executables; no installer simulation)'
} finally {
    foreach ($view in $views) {
        $base = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::CurrentUser, $view)
        try { $base.DeleteSubKeyTree('Software\Python\' + $company, $false) } finally { $base.Dispose() }
    }
    foreach ($name in $saved.Keys) { [Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process') }
    $resolved = [IO.Path]::GetFullPath($temp)
    if ([IO.Path]::GetDirectoryName($resolved) -eq [IO.Path]::GetTempPath().TrimEnd('\') -and
        [IO.Path]::GetFileName($resolved) -match '^coffee-python-qa-[0-9a-f]{32}$') {
        if (Test-Path -LiteralPath $resolved) { Remove-Item -LiteralPath $resolved -Recurse -Force }
    }
}
