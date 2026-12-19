[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('start', 'cozy-cat', 'amber-hour', 'silver-star', 'steel-blue', 'nightfall', 'background', 'restore')]
  [string]$Action
)

$ErrorActionPreference = 'Stop'
$runtimeDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$bundleRoot = Split-Path -Parent $runtimeDir
$manifestPath = Join-Path $runtimeDir 'manifest.json'
$archivePath = Join-Path $runtimeDir 'engine.zip'
$stateRoot = Join-Path $env:LOCALAPPDATA 'CodexDreamSkin'
$engineRoot = Join-Path $stateRoot 'engine'
$userBackgroundRoot = Join-Path $stateRoot 'lite-user-background'
$userBackgroundState = Join-Path $userBackgroundRoot 'selection.json'

function Read-JsonFile {
  param([Parameter(Mandatory = $true)][string]$Path)
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
    throw "Required file is missing: $Path"
  }
  return Get-Content -Raw -Encoding UTF8 -LiteralPath $Path | ConvertFrom-Json -ErrorAction Stop
}

function Assert-Hash {
  param(
    [Parameter(Mandatory = $true)][string]$Path,
    [Parameter(Mandatory = $true)][string]$Expected
  )
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
    throw "Required file is missing: $Path"
  }
  $actual = (Get-FileHash -Algorithm SHA256 -LiteralPath $Path).Hash
  if ($actual -cne $Expected) {
    throw "File integrity check failed: $Path"
  }
}

function Assert-Bundle {
  param([Parameter(Mandatory = $true)][object]$Manifest)
  if ([int]$Manifest.schemaVersion -ne 1) {
    throw 'Unsupported package manifest version.'
  }
  foreach ($property in $Manifest.files.PSObject.Properties) {
    $relative = [string]$property.Name
    if ([System.IO.Path]::IsPathRooted($relative) -or $relative.Contains('..')) {
      throw "Unsafe package path in manifest: $relative"
    }
    $candidate = [System.IO.Path]::GetFullPath((Join-Path $bundleRoot $relative))
    $prefix = [System.IO.Path]::GetFullPath($bundleRoot).TrimEnd('\') + '\'
    if (-not $candidate.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) {
      throw "Package path escaped its bundle root: $relative"
    }
    Assert-Hash -Path $candidate -Expected ([string]$property.Value)
  }
}

function Test-InstalledRuntime {
  param([Parameter(Mandatory = $true)][object]$Manifest)
  if (-not (Test-Path -LiteralPath $engineRoot -PathType Container)) { return $false }
  foreach ($property in $Manifest.runtimeFiles.PSObject.Properties) {
    $relative = [string]$property.Name
    if ([System.IO.Path]::IsPathRooted($relative) -or $relative.Contains('..')) { return $false }
    $candidate = [System.IO.Path]::GetFullPath((Join-Path $engineRoot $relative))
    $prefix = [System.IO.Path]::GetFullPath($engineRoot).TrimEnd('\') + '\'
    if (-not $candidate.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) {
      return $false
    }
    if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) { return $false }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $candidate).Hash -cne [string]$property.Value) {
      return $false
    }
  }
  return $true
}

function Stop-LegacyTray {
  $legacyTray = [System.IO.Path]::GetFullPath((Join-Path $engineRoot 'scripts\tray-dream-skin.ps1'))
  $processes = Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe' OR Name = 'pwsh.exe'" `
    -OperationTimeoutSec 2 -ErrorAction SilentlyContinue
  foreach ($process in $processes) {
    if ($process.ProcessId -eq $PID -or -not $process.CommandLine) { continue }
    if ($process.CommandLine.IndexOf($legacyTray, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) {
      Stop-Process -Id $process.ProcessId -Force -ErrorAction Stop
    }
  }
}

function Remove-LegacyShortcuts {
  $shell = New-Object -ComObject WScript.Shell
  $folders = @(
    [Environment]::GetFolderPath('Desktop'),
    (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs')
  )
  foreach ($folder in $folders) {
    foreach ($name in @('Codex Dream Skin.lnk', 'Codex Dream Skin - Restore.lnk', 'Codex Dream Skin - Tray.lnk')) {
      $path = Join-Path $folder $name
      if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { continue }
      $shortcut = $shell.CreateShortcut($path)
      $isManaged = [System.IO.Path]::GetFileName([string]$shortcut.TargetPath) -ieq 'powershell.exe' -and
        ([string]$shortcut.Arguments).IndexOf('\CodexDreamSkin\', [System.StringComparison]::OrdinalIgnoreCase) -ge 0
      if ($isManaged) { Remove-Item -LiteralPath $path -Force }
    }
  }
}

function Install-Runtime {
  $tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ('codex-neon-rain-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tempRoot -ErrorAction Stop | Out-Null
  try {
    Expand-Archive -LiteralPath $archivePath -DestinationPath $tempRoot -ErrorAction Stop
    $installScript = Join-Path $tempRoot 'scripts\install-dream-skin.ps1'
    Assert-Hash -Path $installScript -Expected ([string]$manifest.runtimeFiles.'scripts/install-dream-skin.ps1')
    & $installScript -NoShortcuts
    if (-not $?) { throw 'Runtime installer returned a failure status.' }
  } finally {
    if (Test-Path -LiteralPath $tempRoot) {
      Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
  }
}

function Invoke-PackagedRestore {
  $tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ('codex-neon-rain-restore-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tempRoot -ErrorAction Stop | Out-Null
  try {
    Expand-Archive -LiteralPath $archivePath -DestinationPath $tempRoot -ErrorAction Stop
    $restoreScript = Join-Path $tempRoot 'scripts\restore-dream-skin.ps1'
    Assert-Hash -Path $restoreScript -Expected ([string]$manifest.runtimeFiles.'scripts/restore-dream-skin.ps1')
    & $restoreScript -RestoreBaseTheme -Uninstall -PromptRestart
    if (-not $?) { throw 'Restore returned a failure status.' }
  } finally {
    if (Test-Path -LiteralPath $tempRoot) {
      Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
  }
}

function Get-PreferredImagePath {
  $bundled = Join-Path $bundleRoot 'background.jpg'
  if (-not (Test-Path -LiteralPath $userBackgroundState -PathType Leaf)) { return $bundled }
  try {
    $selection = Read-JsonFile -Path $userBackgroundState
    $candidate = [System.IO.Path]::GetFullPath((Join-Path $userBackgroundRoot ([string]$selection.file)))
    $prefix = [System.IO.Path]::GetFullPath($userBackgroundRoot).TrimEnd('\') + '\'
    if (-not $candidate.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) { return $bundled }
    if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) { return $bundled }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $candidate).Hash -cne [string]$selection.sha256) {
      return $bundled
    }
    return $candidate
  } catch {
    return $bundled
  }
}

function Select-CustomBackground {
  if (-not (Test-InstalledRuntime -Manifest $manifest)) {
    throw 'Start the theme once before changing its background.'
  }
  Add-Type -AssemblyName System.Windows.Forms
  $dialog = New-Object System.Windows.Forms.OpenFileDialog
  $dialog.Title = 'Choose a Codex background image'
  $dialog.Filter = 'Images (*.png;*.jpg;*.jpeg;*.webp)|*.png;*.jpg;*.jpeg;*.webp'
  $dialog.Multiselect = $false
  if ($dialog.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) {
    Write-Host 'Background selection was cancelled.'
    return $null
  }

  . (Join-Path $engineRoot 'scripts\common-windows.ps1')
  . (Join-Path $engineRoot 'scripts\theme-windows.ps1')
  $source = [System.IO.Path]::GetFullPath($dialog.FileName)
  Assert-DreamSkinImageFile -Path $source

  Ensure-DreamSkinManagedDirectory -Path $userBackgroundRoot -Root $stateRoot
  $extension = [System.IO.Path]::GetExtension($source).ToLowerInvariant()
  $name = 'background' + $extension
  $target = Join-Path $userBackgroundRoot $name
  $temporary = Join-Path $userBackgroundRoot ('.background-' + [guid]::NewGuid().ToString('N') + $extension)
  try {
    Copy-Item -LiteralPath $source -Destination $temporary -Force
    Assert-DreamSkinImageFile -Path $temporary
    Move-Item -LiteralPath $temporary -Destination $target -Force
  } finally {
    Remove-Item -LiteralPath $temporary -Force -ErrorAction SilentlyContinue
  }

  $selection = [pscustomobject]@{
    schemaVersion = 1
    file = $name
    sha256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $target).Hash
  }
  Write-DreamSkinUtf8FileAtomically -Path $userBackgroundState `
    -Content (($selection | ConvertTo-Json -Depth 3) + "`r`n")
  return $target
}

function Apply-ThemeIfNeeded {
  param(
    [Parameter(Mandatory = $true)][string]$ImagePath,
    [Parameter(Mandatory = $true)][string]$ThemePath
  )
  $theme = Read-JsonFile -Path $themePath
  $videoPath = $null
  if ($theme.video) {
    if ($theme.video -notmatch '^[a-z0-9_-]+\.mp4$') { throw 'Invalid bundled video filename.' }
    $videoPath = Join-Path $bundleRoot $theme.video
    Assert-Hash -Path $videoPath -Expected $manifest.files.($theme.video)
  }
  . (Join-Path $engineRoot 'scripts\common-windows.ps1')
  . (Join-Path $engineRoot 'scripts\theme-windows.ps1')

  $paths = Get-DreamSkinThemePaths -StateRoot $stateRoot
  $apply = $true
  try {
    $active = Read-DreamSkinTheme -ThemeDirectory $paths.Active
    $apply = [string]$active.Theme.id -cne [string]$theme.id -or
      [bool]$active.VideoPath -ne [bool]$videoPath -or
      ($videoPath -and (Get-FileHash -LiteralPath $active.VideoPath).Hash -cne
        (Get-FileHash -LiteralPath $videoPath).Hash) -or
      [string]$active.Theme.name -cne [string]$theme.name -or
      [string]$active.Theme.appearance -cne [string]$theme.appearance -or
      (ConvertTo-Json $active.Theme.palette -Compress) -cne (ConvertTo-Json $theme.palette -Compress) -or
      (ConvertTo-Json $active.Theme.art -Compress) -cne (ConvertTo-Json $theme.art -Compress) -or
      (Get-FileHash -Algorithm SHA256 -LiteralPath $active.ImagePath).Hash -cne
      (Get-FileHash -Algorithm SHA256 -LiteralPath $ImagePath).Hash
  } catch {}

  if ($apply) {
    $null = Set-DreamSkinActiveTheme -ImagePath $ImagePath -VideoPath $videoPath -Theme $theme `
      -Name ([string]$theme.name) -StateRoot $stateRoot
  }
  $saved = @(Get-DreamSkinSavedThemes -StateRoot $stateRoot | Where-Object { $_.Name -ceq [string]$theme.name })
  if ($saved.Count -eq 0) {
    $null = Save-DreamSkinCurrentTheme -Name ([string]$theme.name) -StateRoot $stateRoot
  }
}

try {
  $manifest = Read-JsonFile -Path $manifestPath
  Assert-Bundle -Manifest $manifest
  if ($Action -eq 'restore') {
    Stop-LegacyTray
    Invoke-PackagedRestore
    Write-Host 'Official Codex appearance restored.' -ForegroundColor Green
    exit 0
  }

  if ($Action -eq 'background') {
    $selectedImage = Select-CustomBackground
    if ($null -eq $selectedImage) { exit 0 }
    Apply-ThemeIfNeeded -ImagePath $selectedImage -ThemePath (Join-Path $bundleRoot 'theme.json')
    $startScript = Join-Path $engineRoot 'scripts\start-dream-skin.ps1'
    & $startScript -PromptRestart
    if (-not $?) { throw 'Theme launcher returned a failure status.' }
    Write-Host 'Custom background saved and applied.' -ForegroundColor Green
    exit 0
  }
  if (-not (Test-InstalledRuntime -Manifest $manifest)) {
    Stop-LegacyTray
    Write-Host 'Installing or updating the verified compact runtime...' -ForegroundColor Cyan
    Install-Runtime
  }
  if (-not (Test-InstalledRuntime -Manifest $manifest)) {
    throw 'Installed runtime did not pass the package manifest check.'
  }
  Remove-LegacyShortcuts
  if ($Action -eq 'start') {
    $imagePath = Get-PreferredImagePath
    $themePath = Join-Path $bundleRoot 'theme.json'
  } else {
    $imagePath = Join-Path $bundleRoot "$Action.jpg"
    $themePath = Join-Path $bundleRoot "theme-$Action.json"
  }
  Apply-ThemeIfNeeded -ImagePath $imagePath -ThemePath $themePath

  $startScript = Join-Path $engineRoot 'scripts\start-dream-skin.ps1'
  & $startScript -PromptRestart
  if (-not $?) { throw 'Theme launcher returned a failure status.' }
  $activeLabel = (Read-JsonFile -Path $themePath).name
  Write-Host "$activeLabel is active. No tray or hidden PowerShell process was created." -ForegroundColor Green
} catch {
  Write-Host ''
  Write-Host $_.Exception.Message -ForegroundColor Red
  exit 1
}
