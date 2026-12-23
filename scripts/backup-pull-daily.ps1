<#
What Windows runs every morning, for the task "CRM backup copy": the copy itself
(backup-pull.ps1), with how each run went written to copy-log.txt, beside the
copies in storage\backups.

The task starts it with no window on the screen:
  conhost.exe --headless pwsh -NoProfile -File "<this folder>\scripts\backup-pull-daily.ps1"
A window can be closed, and closing it stops the copy half way. Started this
way, Windows records every run as a success, so the log is where a failed run
shows, with its reason. A "started" line with nothing after it is a run that
was cut off.
#>
[CmdletBinding()]
param(
  [string]$Server = 'rapid-tech-crm'
)

$log = Join-Path (Split-Path $PSScriptRoot -Parent) 'storage\backups\copy-log.txt'
New-Item -ItemType Directory -Force -Path (Split-Path $log -Parent) | Out-Null

function Write-Log([string]$Text) {
  Add-Content -Path $log -Value ('{0:yyyy-MM-dd HH:mm} {1}' -f (Get-Date), $Text)
}

Write-Log 'started'
try {
  $said = & (Join-Path $PSScriptRoot 'backup-pull.ps1') -Server $Server 6>&1 | Out-String
  Write-Log "OK: $($said.Trim())"
} catch {
  Write-Log "FAILED: $($_.Exception.Message)"
  exit 1
}
