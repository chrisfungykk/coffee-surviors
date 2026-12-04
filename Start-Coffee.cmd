@echo off
pushd "%~dp0" || exit /b 1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-Coffee.ps1"
set "coffee_result=%errorlevel%"
popd
pause
exit /b %coffee_result%
