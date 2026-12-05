param([Parameter(Mandatory=$true)][string]$Exe, [Parameter(Mandatory=$true)][string]$Artifacts)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
$assembly=[Reflection.Assembly]::LoadFrom((Resolve-Path -LiteralPath $Exe).Path)
$type=$assembly.GetType('CoffeeSetup',$true)
$flags=[Reflection.BindingFlags]'NonPublic,Static'
$windowMethod=$type.GetMethod('SetupWindow',$flags)
$defaultMethod=$type.GetMethod('DefaultInstallFolder',$flags)
$temp=Join-Path ([IO.Path]::GetTempPath()) ('coffee-destination-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $temp | Out-Null
New-Item -ItemType Directory -Path $Artifacts -Force | Out-Null
function Open-TestWindow([string]$Path) {
    $form=$windowMethod.Invoke($null,@($Path))
    $form.StartPosition=[Windows.Forms.FormStartPosition]::Manual
    $form.Location=New-Object Drawing.Point(-30000,-30000)
    $form.ShowInTaskbar=$false
    $form.Show()
    [Windows.Forms.Application]::DoEvents()
    return $form
}
function Press-Install($Form) {
    $Form.Controls['start-install'].PerformClick()
    [Windows.Forms.Application]::DoEvents()
}
try {
    $default=$defaultMethod.Invoke($null,@())
    $expected=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Coffee 1.0'
    if ($default -ne $expected) {throw 'Default destination does not use the current user application folder'}
    $form=Open-TestWindow $default
    try {
        if ($form.Controls['install-folder'].Text -ne $expected) {throw 'Destination is not prefilled'}
        if ($form.Controls['start-install'].Text -ne '開始安裝') {throw 'Install action is missing'}
        $bitmap=New-Object Drawing.Bitmap($form.Width,$form.Height)
        try {$form.DrawToBitmap($bitmap,(New-Object Drawing.Rectangle(0,0,$form.Width,$form.Height)));$bitmap.Save((Join-Path $Artifacts 'installer-destination.png'))}
        finally {$bitmap.Dispose()}
    } finally {$form.Dispose()}
    $new=Join-Path $temp '中文使用者\Coffee 1.0'
    $form=Open-TestWindow $new
    try {
        Press-Install $form
        if ($form.DialogResult -ne [Windows.Forms.DialogResult]::OK -or $form.Tag -ne $new) {throw 'New destination was rejected'}
        if (Test-Path -LiteralPath $new) {throw 'Destination selection must not alter files before installation'}
    } finally {$form.Dispose()}
    $unrelated=Join-Path $temp 'Downloads'
    New-Item -ItemType Directory -Path $unrelated | Out-Null
    [IO.File]::WriteAllText((Join-Path $unrelated 'keep.txt'),'untouched')
    $form=Open-TestWindow $unrelated
    try {
        Press-Install $form
        if ($form.DialogResult -eq [Windows.Forms.DialogResult]::OK -or !$form.Controls['destination-error'].Text) {throw 'Unrelated nonempty directory was accepted'}
        if ([IO.File]::ReadAllText((Join-Path $unrelated 'keep.txt')) -ne 'untouched') {throw 'Unrelated directory changed'}
        $form.Controls['install-folder'].Text=''
        Press-Install $form
        if ($form.DialogResult -eq [Windows.Forms.DialogResult]::OK) {throw 'Empty destination was accepted'}
        $form.Controls['install-folder'].Text=[IO.Path]::GetPathRoot($temp)
        Press-Install $form
        if ($form.DialogResult -eq [Windows.Forms.DialogResult]::OK) {throw 'Drive root was accepted'}
        $form.Controls['install-folder'].Text=$new
        Press-Install $form
        if ($form.DialogResult -ne [Windows.Forms.DialogResult]::OK) {throw 'Corrected destination was rejected'}
    } finally {$form.Dispose()}
    $existing=Join-Path $temp 'existing-game'
    New-Item -ItemType Directory -Path (Join-Path $existing 'reference') | Out-Null
    foreach ($name in @('Start-Coffee.cmd','standalone-schema.sql','reference/main.js')) {[IO.File]::WriteAllText((Join-Path $existing $name),'synthetic existing game')}
    $form=Open-TestWindow $existing
    try {
        Press-Install $form
        if ($form.DialogResult -ne [Windows.Forms.DialogResult]::OK -or $form.Tag -ne $existing) {throw 'Existing game directory was rejected'}
    } finally {$form.Dispose()}
    @{defaultPrefilled=$true;newFolder=$true;unrelatedRejected=$true;emptyRejected=$true;driveRootRejected=$true;correction=$true;existingGame=$true;usedActualExecutable=$true} |
        ConvertTo-Json | Set-Content -LiteralPath (Join-Path $Artifacts 'installer-destination.json') -Encoding utf8
    Write-Output 'PASS actual EXE destination window: prefilled default, new folder, existing game, rejection and correction; no source folder required'
} finally {
    $resolved=[IO.Path]::GetFullPath($temp)
    if ([IO.Path]::GetDirectoryName($resolved) -ne [IO.Path]::GetTempPath().TrimEnd('\') -or [IO.Path]::GetFileName($resolved) -notmatch '^coffee-destination-[0-9a-f]{32}$') {throw 'Unexpected test cleanup target'}
    if (Test-Path -LiteralPath $resolved) {Remove-Item -LiteralPath $resolved -Recurse -Force}
}
