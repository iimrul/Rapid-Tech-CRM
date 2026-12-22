<#
Puts the CRM live on its server. Run it in PowerShell, in this folder:

  pwsh scripts/deploy.ps1
      Puts the last commit of this folder live (a few minutes).

  pwsh scripts/deploy.ps1 -Setup -Site rapidtech.duckdns.org
      Once, on a new server: installs what the CRM needs there
      (see deploy/setup-server.sh). Asks for nothing but may take a while.

The server is reached as "rapid-tech-crm": a name in this PC's SSH settings
(the file .ssh\config in your user folder) that holds its address and key.
#>
[CmdletBinding()]
param(
  [switch]$Setup,
  [string]$Site,
  [string]$Server = 'rapid-tech-crm'
)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

function Invoke-Step([string]$What, [scriptblock]$Command) {
  Write-Host "== $What"
  & $Command
  if ($LASTEXITCODE -ne 0) { throw "Stopped: $What did not work (exit code $LASTEXITCODE)." }
}

if ($Setup) {
  if ($Site -notmatch '^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$') {
    throw 'Give the address of the CRM, like: -Site rapidtech.duckdns.org'
  }
  Invoke-Step 'Copying the setup files to the server' {
    ssh $Server 'mkdir -p rapid-tech-crm-setup'
    if ($LASTEXITCODE -eq 0) {
      scp -q -r deploy/setup-server.sh deploy/systemd "${Server}:rapid-tech-crm-setup/"
    }
  }
  Invoke-Step 'Setting up the server' {
    ssh -t $Server "sudo bash rapid-tech-crm-setup/setup-server.sh $Site"
  }
  return
}

if (git status --porcelain --untracked-files=no) {
  throw 'Some changes are not committed yet. Only committed work goes live: commit them first.'
}
$commit = (git rev-parse HEAD).Trim()
Write-Host "Putting live: $(git log -1 --format='%h %s')"
Invoke-Step 'Sending the code to the server' {
  git push --force --quiet "ssh://$Server/srv/rapid-tech-crm/repo.git" "${commit}:refs/heads/live"
}
Invoke-Step 'Building and starting it on the server (a few minutes)' {
  # The server's script is written to a file there and run from that file.
  # Piped into bash instead, it would stop quietly at its first docker command.
  $script = '/srv/rapid-tech-crm/deploy.sh'
  $git = 'git --git-dir=/srv/rapid-tech-crm/repo.git'
  ssh $Server "$git show ${commit}:deploy/deploy.sh > $script && bash $script $commit"
}
