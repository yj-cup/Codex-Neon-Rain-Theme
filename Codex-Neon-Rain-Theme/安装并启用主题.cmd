@echo off
chcp 65001 >nul
title Codex 紫雨霓虹主题安装器
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0应用主题.ps1"
set "THEME_EXIT=%ERRORLEVEL%"
echo.
if not "%THEME_EXIT%"=="0" echo 安装未完成，请查看上方提示。
pause
exit /b %THEME_EXIT%
