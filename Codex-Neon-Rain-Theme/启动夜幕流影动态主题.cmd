@echo off
chcp 65001 >nul
title Codex Nightfall Motion Theme
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0.runtime\manager.ps1" -Action nightfall
set "THEME_EXIT=%ERRORLEVEL%"
echo.
if not "%THEME_EXIT%"=="0" echo Theme operation did not complete. Review the message above.
pause
exit /b %THEME_EXIT%
