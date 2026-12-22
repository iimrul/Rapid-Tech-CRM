<#
Copies the newest backup of the CRM from its server to this PC, into
storage\backups in this folder, and keeps the newest 30 there. A second copy,
away from the server, in case the server itself is lost.

Task Scheduler can run it every morning, with this as the program to start:
  pwsh -NoProfile -File "<this folder>\scripts\backup-pull.ps1"
#>
[CmdletBinding()]
param(
  [string]$Server = 'rapid-tech-crm',
  [int]$Keep = 30
)

$ErrorActionPreference = 'Stop'
$folder = Join-Path (Split-Path $PSScriptRoot -Parent) 'storage\backups'
New-Item -ItemType Directory -Force -Path $folder | Out-Null
Set-Location $folder

$newest = ssh $Server 'ls -1t /srv/rapid-tech-crm/backups/crm-*.dump 2>/dev/null | head -n 1'
if ($LASTEXITCODE -ne 0 -or -not $newest) { throw 'There is no backup on the server yet.' }
$stamp = ([IO.Path]::GetFileNameWithoutExtension("$newest".Trim())) -replace '^crm-', ''

foreach ($name in "crm-$stamp.dump", "files-$stamp.tar.gz") {
  if (Test-Path $name) { continue }
  # Copied under another name first, so a copy cut short never looks finished.
  scp -q "${Server}:/srv/rapid-tech-crm/backups/$name" "./$name.part"
  if ($LASTEXITCODE -ne 0) { throw "Copying $name did not work." }
  Move-Item -Force "$name.part" $name
}

# The newest $Keep of each kind stay; older ones go.
foreach ($pattern in 'crm-*.dump', 'files-*.tar.gz') {
  Get-ChildItem -Filter $pattern | Sort-Object Name -Descending | Select-Object -Skip $Keep |
    Remove-Item
}
Write-Host "The backup of $stamp is on this PC, in $folder."
