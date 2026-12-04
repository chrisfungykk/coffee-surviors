@echo off
setlocal
pushd "%~dp0" || exit /b 1
if /i "%~1"=="--environment-ready" (
    powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File ".\Start-Coffee.ps1" -StartServices
) else (
    powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File ".\Start-Coffee.ps1"
)
set "coffee_result=%errorlevel%"
if not "%coffee_result%"=="0" goto :finish
where ngrok >nul 2>&1
if errorlevel 1 (
    echo ngrok was not found. Install ngrok or place ngrok.exe in this folder.
    set "coffee_result=1"
    goto :finish
)
echo Starting ngrok for http://localhost:8788
echo Share the HTTPS address shown below. Keep this window open.
call ngrok http 8788
set "coffee_result=%errorlevel%"
:finish
popd
pause
exit /b %coffee_result%
