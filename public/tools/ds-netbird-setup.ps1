<#
  DS NetBird launcher - setup

  Registers the ds-netbird:// link for the current Windows user (no admin
  rights needed). When a technician clicks "Connect" in the DS dashboard,
  the browser hands the link to this launcher, which:
    1. switches NetBird to the client's profile (if it is not already active),
    2. runs `netbird up` and waits until the connection is up,
    3. opens Remote Desktop to the client's jump host.

  The launcher never receives or stores passwords. Every value from the link is
  validated against a strict pattern before use, and commands are run with
  argument lists (no Invoke-Expression).

  Usage (PowerShell):
    .\ds-netbird-setup.ps1              install or update
    .\ds-netbird-setup.ps1 -Uninstall   remove
#>
param(
  [switch]$Uninstall,
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'DS\NetBirdLauncher'),
  # For testing: write the launcher without registering the link.
  [switch]$NoRegister
)

$ErrorActionPreference = 'Stop'
$scheme = 'ds-netbird'
$classKey = "HKCU:\Software\Classes\$scheme"
$launcherPath = Join-Path $InstallDir 'ds-netbird.ps1'

if ($Uninstall) {
  if (Test-Path $classKey) { Remove-Item -Path $classKey -Recurse -Force }
  if (Test-Path $InstallDir) { Remove-Item -Path $InstallDir -Recurse -Force }
  Write-Host 'DS NetBird launcher removed.'
  return
}

$launcher = @'
param(
  [Parameter(Mandatory = $true)][string]$Uri,
  # Print what would run instead of touching NetBird or opening RDP.
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$title = 'DS NetBird'

function Show-Message([string]$text, [string]$icon = 'Error') {
  if ($DryRun) { Write-Output "$($icon.ToUpper()): $text"; return }
  Add-Type -AssemblyName PresentationFramework
  [void][System.Windows.MessageBox]::Show($text, $title, 'OK', $icon)
}

function Fail([string]$text) {
  Show-Message $text 'Error'
  exit 1
}

# --- Parse and validate the link -------------------------------------------
if ($Uri -notmatch '^ds-netbird://connect/?\?(?<query>[^#]*)$') {
  Fail "This link is not a DS NetBird connection link."
}
$values = @{}
foreach ($pair in ($Matches['query'] -split '&')) {
  if (-not $pair) { continue }
  $parts = $pair -split '=', 2
  $key = [uri]::UnescapeDataString($parts[0])
  $value = if ($parts.Count -gt 1) { [uri]::UnescapeDataString($parts[1].Replace('+', ' ')) } else { '' }
  $values[$key] = $value
}

$profileName = [string]$values['profile']
$jumpHost = [string]$values['host']
$rdpUser = [string]$values['user']

if ($profileName -and $profileName -notmatch '^[A-Za-z0-9._-]{1,64}$') { Fail "Invalid NetBird profile name: $profileName" }
# Host or IP, optionally with the Remote Desktop port (10.0.0.50:3390).
if ($jumpHost -and ($jumpHost -notmatch '^[A-Za-z0-9.-]{1,253}(:(?<port>[0-9]{1,5}))?$' -or ($Matches['port'] -and ([int]$Matches['port'] -lt 1 -or [int]$Matches['port'] -gt 65535)))) { Fail "Invalid jump host: $jumpHost" }
if ($rdpUser -and $rdpUser -notmatch '^[A-Za-z0-9._@\\-]{1,128}$') { Fail "Invalid RDP user: $rdpUser" }
if (-not $profileName -and -not $jumpHost) { Fail 'The link has no NetBird profile or jump host.' }

# --- Locate NetBird ---------------------------------------------------------
$netbird = $null
$onPath = Get-Command netbird.exe -ErrorAction SilentlyContinue
if ($onPath) { $netbird = $onPath.Source }
elseif (Test-Path "$env:ProgramFiles\Netbird\netbird.exe") { $netbird = "$env:ProgramFiles\Netbird\netbird.exe" }
if (-not $netbird) { Fail 'NetBird is not installed on this computer.' }

function Invoke-NetBird([string[]]$arguments) {
  if ($DryRun) { Write-Host "RUN: netbird $($arguments -join ' ')"; return '' }
  $output = & $netbird @arguments 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0) { Fail "netbird $($arguments -join ' ') failed:`n$output" }
  return $output
}

function Get-NetBirdStatus {
  try { return (& $netbird status --json 2>$null | Out-String | ConvertFrom-Json) } catch { return $null }
}

# --- Switch profile and connect --------------------------------------------
$status = Get-NetBirdStatus
if ($profileName) {
  $profiles = & $netbird profile list 2>$null | Out-String
  $known = $profiles -split "`r?`n" | ForEach-Object { ($_.Trim() -split '\s+')[0] }
  if ($known -notcontains $profileName) {
    Fail "NetBird has no profile named '$profileName' on this computer. Create it in the NetBird app (log in to the client's network) and try again."
  }
  if (-not $status -or $status.profileName -ne $profileName) {
    # Switching profiles drops the current connection first.
    Invoke-NetBird @('down') | Out-Null
    Invoke-NetBird @('profile', 'select', $profileName) | Out-Null
  }
}

Invoke-NetBird @('up') | Out-Null

if (-not $DryRun) {
  $connected = $false
  for ($i = 0; $i -lt 45; $i++) {
    $status = Get-NetBirdStatus
    if ($status -and $status.management.connected -and $status.netbirdIp) { $connected = $true; break }
    Start-Sleep -Seconds 1
  }
  if (-not $connected) { Fail "NetBird did not connect within 45 seconds. Open the NetBird app to check the '$profileName' profile." }
}

# --- Open Remote Desktop to the jump host -----------------------------------
if ($jumpHost) {
  $rdpDir = Join-Path $env:TEMP 'DS-NetBird'
  # ':' is not allowed in Windows file names; the port stays in 'full address'.
  $rdpFile = Join-Path $rdpDir (($jumpHost -replace ':', '_') + '.rdp')
  $lines = @("full address:s:$jumpHost", 'prompt for credentials:i:1', 'screen mode id:i:2', 'redirectclipboard:i:1', 'authentication level:i:2')
  if ($rdpUser) { $lines += "username:s:$rdpUser" }
  if ($DryRun) {
    Write-Output "RDP: $rdpFile"
    $lines | ForEach-Object { Write-Output "  $_" }
  } else {
    New-Item -ItemType Directory -Force -Path $rdpDir | Out-Null
    Set-Content -Path $rdpFile -Value $lines -Encoding Unicode
    Start-Process -FilePath "$env:SystemRoot\System32\mstsc.exe" -ArgumentList @($rdpFile)
  }
}
'@

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
Set-Content -Path $launcherPath -Value $launcher -Encoding UTF8

if (-not $NoRegister) {
  $powershell = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
  $command = "`"$powershell`" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$launcherPath`" -Uri `"%1`""
  New-Item -Path $classKey -Force | Out-Null
  Set-ItemProperty -Path $classKey -Name '(default)' -Value 'URL:DS NetBird launcher'
  Set-ItemProperty -Path $classKey -Name 'URL Protocol' -Value ''
  New-Item -Path "$classKey\shell\open\command" -Force | Out-Null
  Set-ItemProperty -Path "$classKey\shell\open\command" -Name '(default)' -Value $command
}

Write-Host "DS NetBird launcher installed in $InstallDir"
if (-not $NoRegister) { Write-Host 'The Connect buttons in the DS dashboard can now start NetBird.' }
