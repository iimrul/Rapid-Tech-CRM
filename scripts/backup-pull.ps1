<#
Copies the newest backup of the CRM from its server to this PC, into
storage\backups in this folder, and keeps the newest 30 there. A second copy,
away from the server, in case the server itself is lost.

Windows runs it every morning through backup-pull-daily.ps1, which starts it with
no window on the screen and keeps a log of how each run went.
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

# The newest backup's name and when it was made, then the time now, all as the
# server's clock has them.
# -n: ssh must not listen to this window's keyboard. Left to listen, it never
# ended in 18 calls out of 80 (measured 23 December 2026; none in 80 with -n).
# BatchMode: a question nobody is there to answer is a failure, not a wait.
$answer = ssh -n -o BatchMode=yes $Server (
  'cd /srv/rapid-tech-crm/backups && ls -1t crm-*.dump 2>/dev/null | ' +
  "head -n 1 | xargs -r stat -c '%n %Y' && date +%s")
if ($LASTEXITCODE -ne 0) { throw 'The server could not be reached, so no backup was copied.' }
$lines = @($answer | ForEach-Object { "$_".Trim() } | Where-Object { $_ })
if ($lines.Count -lt 2) { throw 'There is no backup on the server yet.' }
$newest, $made = $lines[0] -split ' '
$hoursOld = [math]::Floor(([long]$lines[1] - [long]$made) / 3600)
$stamp = ([IO.Path]::GetFileNameWithoutExtension($newest)) -replace '^crm-', ''

foreach ($name in "crm-$stamp.dump", "files-$stamp.tar.gz") {
  if (Test-Path $name) { continue }
  # Copied under another name first, so a copy cut short never looks finished.
  scp -q -o BatchMode=yes "${Server}:/srv/rapid-tech-crm/backups/$name" "./$name.part"
  if ($LASTEXITCODE -ne 0) { throw "Copying $name did not work." }
  Move-Item -Force "$name.part" $name
}

# The newest $Keep of each kind stay; older ones go.
foreach ($pattern in 'crm-*.dump', 'files-*.tar.gz') {
  Get-ChildItem -Filter $pattern | Sort-Object Name -Descending | Select-Object -Skip $Keep |
    Remove-Item
}
Write-Host "The backup of $stamp is on this PC, in $folder."
# One is made every night, so the newest is never much over 24 hours old. An
# older one means last night's backup was not made, and this run counts as
# failed so that it is noticed.
if ($hoursOld -ge 26) {
  throw ("The newest backup on the server is $hoursOld hours old: the nightly backup there " +
    'has stopped. Get help; the owner''s guide says what to show.')
}
