[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$bundleRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$runtimeRoot = Join-Path $bundleRoot 'DreamSkinRuntime'
$installScript = Join-Path $runtimeRoot 'scripts\install-dream-skin.ps1'
$sourceImage = Join-Path $bundleRoot 'background.jpg'
$themePath = Join-Path $bundleRoot 'theme.json'
$stateRoot = Join-Path $env:LOCALAPPDATA 'CodexDreamSkin'

try {
  if (-not (Test-Path -LiteralPath $installScript -PathType Leaf)) {
    throw "Theme runtime is incomplete: $installScript"
  }
  if (-not (Test-Path -LiteralPath $sourceImage -PathType Leaf)) {
    throw "Theme background is missing: $sourceImage"
  }
  if (-not (Test-Path -LiteralPath $themePath -PathType Leaf)) {
    throw "Theme metadata is missing: $themePath"
  }

  $runningCodex = @(Get-Process -Name codex -ErrorAction SilentlyContinue)
  if ($runningCodex.Count -gt 0) {
    Write-Host ''
    Write-Host 'Close Codex completely, then run the theme installer again.' -ForegroundColor Yellow
    Write-Host 'The installer will not force-close Codex or discard current input.' -ForegroundColor Yellow
    exit 2
  }

  Write-Host 'Installing the verified Codex Dream Skin runtime...' -ForegroundColor Cyan
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $installScript
  if ($LASTEXITCODE -ne 0) {
    throw "Dream Skin installation failed with exit code $LASTEXITCODE"
  }

  $engineScripts = Join-Path $stateRoot 'engine\scripts'
  $commonScript = Join-Path $engineScripts 'common-windows.ps1'
  $themeScript = Join-Path $engineScripts 'theme-windows.ps1'
  $startScript = Join-Path $engineScripts 'start-dream-skin.ps1'

  . $commonScript
  . $themeScript

  $theme = Get-Content -Raw -Encoding UTF8 -LiteralPath $themePath | ConvertFrom-Json
  $themeName = [string]$theme.name
  $null = Set-DreamSkinActiveTheme `
    -ImagePath $sourceImage `
    -Theme $theme `
    -Name $themeName `
    -StateRoot $stateRoot

  $saved = @(Get-DreamSkinSavedThemes -StateRoot $stateRoot | Where-Object { $_.Name -eq $themeName })
  if ($saved.Count -eq 0) {
    $null = Save-DreamSkinCurrentTheme -Name $themeName -StateRoot $stateRoot
  }

  Write-Host 'Theme saved. Starting Codex and verifying the live skin...' -ForegroundColor Cyan
  & powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File $startScript
  if ($LASTEXITCODE -ne 0) {
    throw "Theme startup or verification failed with exit code $LASTEXITCODE"
  }

  Write-Host ''
  Write-Host 'Neon Rain is active. Launch, tray, and restore shortcuts are on the desktop.' -ForegroundColor Green
  Write-Host 'To restore the official appearance, run Codex Dream Skin - Restore.' -ForegroundColor Green
} catch {
  Write-Host ''
  Write-Host $_.Exception.Message -ForegroundColor Red
  Write-Host 'Keep this theme bundle until setup succeeds. See README.md for recovery steps.' -ForegroundColor Yellow
  exit 1
}
