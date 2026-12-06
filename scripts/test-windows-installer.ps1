# Exercise the distributed CMD entry point with disposable dependency executables.
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$temp=Join-Path ([IO.Path]::GetTempPath()) ('coffee-installer-test-'+[guid]::NewGuid().ToString('N'))
$bin=Join-Path $temp 'bin'
$project=Join-Path $temp 'Coffee 2.0'
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
New-Item -Type Directory -Path $bin,$project | Out-Null
try {
    Copy-Item -LiteralPath (Join-Path $root 'Start-Coffee.cmd'),(Join-Path $root 'Start-Coffee.ps1') -Destination $project
    # Windows may repopulate these special folders when starting PowerShell.
    # Set them inside the child, before running the production bootstrap logic.
    $testScripts=Join-Path $project 'scripts'
    New-Item -Type Directory -Path $testScripts | Out-Null
    $fixture=Join-Path $testScripts 'windows-environment.ps1'
    Copy-Item -LiteralPath (Join-Path $root 'scripts/windows-environment.ps1') -Destination $fixture
    $source=[IO.File]::ReadAllText($fixture)
    $machine=@'
$env:ProgramFiles=Join-Path $env:COFFEE_TEST_MACHINE 'programs'
$env:LOCALAPPDATA=Join-Path $env:COFFEE_TEST_MACHINE 'local'
$env:USERPROFILE=Join-Path $env:COFFEE_TEST_MACHINE 'profile'
function Invoke-WebRequest { throw 'Network downloads are disabled in the installer simulation' }
function Start-Process {
    param($FilePath,$ArgumentList,$Verb,[switch]$Wait,[switch]$PassThru)
    if ($FilePath -ne (Join-Path $env:COFFEE_TEST_MACHINE 'bin\wsl.exe') -or $Verb -ne 'RunAs') {
        throw 'Unexpected process in installer simulation'
    }
    & $FilePath @ArgumentList
    return [pscustomobject]@{ExitCode=$LASTEXITCODE}
}
'@
    # Stop at the reboot boundary without touching the host registry.
    $source=$source.Replace('function Resume-AfterRestart {',
        'function Resume-AfterRestart { exit 3010 }' + [Environment]::NewLine + 'function Unused-RunOnce {')
    # A registered Python on the real host must not satisfy the empty fixture.
    $source=$source.Replace('function Get-CoffeePythonCandidates {',
        "function Get-CoffeePythonCandidates { Join-Path " + '$env:COFFEE_TEST_MACHINE' + " 'bin\python.exe' }" + [Environment]::NewLine + 'function Unused-HostCandidates {')
    [IO.File]::WriteAllText($fixture,($machine+[Environment]::NewLine+$source),(New-Object Text.UTF8Encoding($true)))
    $env:COFFEE_TEST_MACHINE=$temp
    $code=@'
using System;
using System.IO;
using System.Reflection;
class Stub {
    static int Main(string[] args) {
        string exe=Assembly.GetExecutingAssembly().Location;
        string name=Path.GetFileNameWithoutExtension(exe);
        string line=string.Join(" ",args);
        File.AppendAllText(Environment.GetEnvironmentVariable("COFFEE_TEST_LOG"),name+" "+line+Environment.NewLine);
        if(name=="wsl") {
            string state=Path.Combine(Path.GetDirectoryName(exe),"wsl-version");
            if(line=="--status") return File.Exists(state) ? 0 : 1;
            if(line=="--install --no-distribution") File.WriteAllText(state,"1.0.0");
            if(line=="--update --web-download") File.WriteAllText(state,"2.6.2");
            if(line=="--version") {
                Console.OutputEncoding=System.Text.Encoding.Unicode;
                Console.WriteLine("WSL: "+File.ReadAllText(state));
            }
        }
        if(name=="winget") {
            bool python=line.Contains("Python.Python");
            string target=python ? Path.Combine(Path.GetDirectoryName(exe),"python.exe") :
                Path.Combine(Environment.GetEnvironmentVariable("COFFEE_TEST_MACHINE"),@"programs\Docker\Docker\resources\bin\docker.exe");
            Directory.CreateDirectory(Path.GetDirectoryName(target));
            File.Copy(exe,target,true);
        }
        if(name=="python" && Array.IndexOf(args,"-c")>=0) {
            Console.OutputEncoding=new System.Text.UTF8Encoding(false);
            Console.WriteLine("\""+exe.Replace("\\","\\\\")+"\"");
        }
        return 0;
    }
}
'@
    $cs=Join-Path $temp 'stub.cs'
    [IO.File]::WriteAllText($cs,$code)
    $winget=Join-Path $bin 'winget.exe'
    & $compiler /nologo /target:exe "/out:$winget" $cs
    if ($LASTEXITCODE) {throw 'Cannot compile installer simulation'}
    Copy-Item -LiteralPath $winget -Destination (Join-Path $bin 'wsl.exe')
    $cmd=$env:ComSpec
    $env:COFFEE_TEST_LOG=Join-Path $temp 'calls.log'
    $env:LOCALAPPDATA=Join-Path $temp 'local'
    $env:ProgramFiles=Join-Path $temp 'programs'
    $env:USERPROFILE=Join-Path $temp 'profile'
    $env:Path=$bin+';'+(Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0')+';'+(Join-Path $env:WINDIR 'System32')
    Push-Location $project
    try {
        & $cmd /d /c 'Start-Coffee.cmd <nul'
        if ($LASTEXITCODE -ne 3010) {throw "Expected WSL reboot boundary, got $LASTEXITCODE"}
        & $cmd /d /c 'Start-Coffee.cmd <nul'
        if ($LASTEXITCODE) {throw "Clean install failed ($LASTEXITCODE)"}
        $calls=Get-Content -LiteralPath $env:COFFEE_TEST_LOG -Raw
        if ($calls -notmatch '(?s)wsl --install --no-distribution.*wsl --status.*wsl --version.*wsl --update --web-download.*wsl --version.*winget install --id Docker') {throw "Unexpected WSL flow: $calls"}
        if ($calls -notmatch '(?s)winget install --id Python\.Python\.3\.13.*wsl --status.*winget install --id Docker\.DockerDesktop.*repair-db\.py --check-engine.*setup-environment\.py --upgrade.*prepare-client\.py.*repair-db\.py --startup.*setup-environment\.py --show') {throw "Unexpected clean-install flow: $calls"}
        [IO.File]::WriteAllText($env:COFFEE_TEST_LOG,'')
        & $cmd /d /c 'Start-Coffee.cmd <nul'
        if ($LASTEXITCODE) {throw "Existing install failed ($LASTEXITCODE)"}
        $calls=Get-Content -LiteralPath $env:COFFEE_TEST_LOG -Raw
        if ($calls -match 'winget install' -or $calls -notmatch 'repair-db\.py --startup') {throw "Unexpected upgrade flow: $calls"}
    } finally {Pop-Location}
    Write-Output 'PASS simulated clean install: Python, WSL install, reboot, WSL upgrade, Docker, restart and reuse'
} finally {
    $resolved=[IO.Path]::GetFullPath($temp)
    if ([IO.Path]::GetDirectoryName($resolved) -eq [IO.Path]::GetTempPath().TrimEnd('\') -and [IO.Path]::GetFileName($resolved) -match '^coffee-installer-test-[0-9a-f]{32}$') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
