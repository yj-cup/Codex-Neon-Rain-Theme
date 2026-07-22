@echo off
chcp 65001 >nul
title Change Codex Background
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0.runtime\manager.ps1" -Action background
set "THEME_EXIT=%ERRORLEVEL%"
echo.
if not "%THEME_EXIT%"=="0" echo Background change did not complete. Review the message above.
pause
exit /b %THEME_EXIT%
