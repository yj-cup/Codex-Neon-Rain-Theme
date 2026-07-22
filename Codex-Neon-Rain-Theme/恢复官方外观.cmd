@echo off
chcp 65001 >nul
title Restore Codex Appearance
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0.runtime\manager.ps1" -Action restore
set "THEME_EXIT=%ERRORLEVEL%"
echo.
if not "%THEME_EXIT%"=="0" echo Restore did not complete. Review the message above.
pause
exit /b %THEME_EXIT%
