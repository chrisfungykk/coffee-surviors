@echo off
setlocal
pushd "%~dp0" || exit /b 1
if /i "%~1"=="--environment-ready" (
    powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File ".\Start-Coffee.ps1" -StartServices
) else (
    powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File ".\Start-Coffee.ps1"
)
set "coffee_result=%errorlevel%"
popd
if /i not "%~1"=="--environment-ready" pause
exit /b %coffee_result%
