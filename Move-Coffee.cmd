@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\Start-Coffee.ps1" -Transfer
set "coffee_result=%errorlevel%"
if not "%coffee_result%"=="0" pause
exit /b %coffee_result%
