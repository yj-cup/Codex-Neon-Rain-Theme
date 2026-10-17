[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..\scripts\common-windows.ps1')
$node = Get-DreamSkinNodeRuntime
$injectorPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\scripts\injector.mjs'))
$arguments = @('-e', '"setInterval(() => {}, 1000)"', '--',
  (ConvertTo-DreamSkinProcessArgument -Value $injectorPath), '--watch',
  '--port', '19335', '--browser-id', 'recorded-injector-test')
$child = Start-Process -FilePath $node.Path -ArgumentList $arguments -WindowStyle Hidden -PassThru
try {
  Start-Sleep -Milliseconds 200
  if ($child.HasExited) { throw 'The process fixture exited before validation.' }
  $state = [pscustomobject]@{
    injectorPid = $child.Id
    injectorStartedAt = Get-DreamSkinProcessStartedAt -ProcessId $child.Id
    injectorPath = $injectorPath
    nodePath = $node.Path
    port = 19336
    browserId = 'recorded-injector-test'
  }
  # ConvertFrom-Json returns ISO timestamps as DateTime in current PowerShell.
  $state.injectorStartedAt = [datetime]::Parse(
    $state.injectorStartedAt,
    [Globalization.CultureInfo]::InvariantCulture,
    [Globalization.DateTimeStyles]::RoundtripKind)
  $mismatchRejected = $false
  try { $null = Stop-DreamSkinRecordedInjector -State $state } catch {
    if ($_.Exception.Message -notmatch 'identity does not match') { throw }
    $mismatchRejected = $true
  }
  if (-not $mismatchRejected -or $child.HasExited) {
    throw 'Mismatched state must leave the running process untouched.'
  }
  $state.port = 19335
  if (-not (Stop-DreamSkinRecordedInjector -State $state) -or -not $child.WaitForExit(5000)) {
    throw 'The matched injector did not exit.'
  }
  # Keep the original Start-Process handle open to reproduce rollback semantics.
  if (-not (Stop-DreamSkinRecordedInjector -State $state)) {
    throw 'A terminated process with an open handle must count as stopped.'
  }
  Write-Host 'PASS: recorded injector exit is handle-safe and mismatched state preserves the process.'
} finally {
  if (-not $child.HasExited) {
    Stop-Process -InputObject $child -Force -ErrorAction SilentlyContinue
    [void]$child.WaitForExit(5000)
  }
  $child.Dispose()
}
