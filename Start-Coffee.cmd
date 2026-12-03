@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\Start-Coffee.ps1"
set "coffee_result=%errorlevel%"
pause
exit /b %coffee_result%
