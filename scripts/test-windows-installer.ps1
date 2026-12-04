# Exercise the distributed CMD entry point with disposable dependency executables.
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$temp=Join-Path ([IO.Path]::GetTempPath()) ('coffee-installer-test-'+[guid]::NewGuid().ToString('N'))
$bin=Join-Path $temp 'bin'
$project=Join-Path $temp 'Coffee 1.0'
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
'@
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
        if(name=="winget") {
            bool python=line.Contains("Python.Python");
            string target=Path.Combine(Path.GetDirectoryName(exe),python ? "python.exe" : "docker.exe");
            Directory.CreateDirectory(Path.GetDirectoryName(target));
            File.Copy(exe,target,true);
        }
        if(name=="python" && args.Length>0 && args[0]=="-c") Console.WriteLine(exe);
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
        if ($LASTEXITCODE) {throw "Clean install failed ($LASTEXITCODE)"}
        $calls=Get-Content -LiteralPath $env:COFFEE_TEST_LOG -Raw
        if ($calls -notmatch '(?s)winget install --id Python\.Python\.3\.13.*wsl --status.*winget install --id Docker\.DockerDesktop.*repair-db\.py --check-engine.*setup-environment\.py --upgrade.*prepare-client\.py.*repair-db\.py --startup.*setup-environment\.py --show') {throw "Unexpected clean-install flow: $calls"}
        [IO.File]::WriteAllText($env:COFFEE_TEST_LOG,'')
        & $cmd /d /c 'Start-Coffee.cmd <nul'
        if ($LASTEXITCODE) {throw "Existing install failed ($LASTEXITCODE)"}
        $calls=Get-Content -LiteralPath $env:COFFEE_TEST_LOG -Raw
        if ($calls -match 'winget install' -or $calls -notmatch 'repair-db\.py --startup') {throw "Unexpected upgrade flow: $calls"}
        $releaseDir = Join-Path $project 'var/release'
        New-Item -Type Directory -Path $releaseDir | Out-Null
        Copy-Item -LiteralPath (Join-Path $root 'var/release/Coffee-1.0-Setup.exe') -Destination $releaseDir
        New-Item -Type File -Path (Join-Path $project 'standalone-schema.sql') | Out-Null
        [IO.File]::WriteAllText($env:COFFEE_TEST_LOG,'')
        & $cmd /d /c 'var\release\Coffee-1.0-Setup.exe <nul'
        if ($LASTEXITCODE) {throw "Project EXE failed ($LASTEXITCODE)"}
        $calls=Get-Content -LiteralPath $env:COFFEE_TEST_LOG -Raw
        if ($calls -match 'winget install' -or ([regex]::Matches($calls,'--check-engine')).Count -ne 1 -or $calls -notmatch '(?s)--check-engine.*--upgrade.*prepare-client\.py.*--startup.*--show') {throw "Unexpected EXE flow: $calls"}
    } finally {Pop-Location}
    Write-Output 'PASS double-click CMD path: absent Python and Docker installed in order, second start reuses them and upgrades'
} finally {
    $resolved=[IO.Path]::GetFullPath($temp)
    if ([IO.Path]::GetDirectoryName($resolved) -eq [IO.Path]::GetTempPath().TrimEnd('\') -and [IO.Path]::GetFileName($resolved) -match '^coffee-installer-test-[0-9a-f]{32}$') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
