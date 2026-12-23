#Requires -Version 7.4
<#
Puts the CRM live on its server. Run it in PowerShell, in this folder:

  pwsh scripts/deploy.ps1
      Puts the last commit of this folder live (a few minutes). Docker Desktop
      must be running: the CRM is built on this PC, because the free server has
      too little memory for that, and sent to the server ready to run.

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

docker version --format '{{.Server.Version}}' 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
  throw ('Docker Desktop is not running on this PC, and the CRM is built with it. Open it, ' +
    'wait until it says it is running, then run this again.')
}
# -n: or ssh listens to this window's keyboard, and sometimes never ends.
# BatchMode: a question nobody is there to answer is a failure, not a wait.
$quietly = '-n', '-o', 'BatchMode=yes', $Server
# The server's kind of processor, which the app is built for.
$platform = ssh @quietly "docker version --format '{{.Server.Os}}/{{.Server.Arch}}'"
if ($LASTEXITCODE -ne 0) { throw 'The server could not be reached. Nothing was changed.' }

# The files on their way to the server. This folder never goes to GitHub.
$work = Join-Path (Get-Location) 'storage\deploy'
$tar = Join-Path $env:SystemRoot 'System32\tar.exe'
if (Test-Path $work) { Remove-Item -Recurse -Force $work }
New-Item -ItemType Directory -Force "$work\source", "$work\image" | Out-Null

function Get-Megabytes($Parts) {
  [math]::Ceiling(($Parts | Measure-Object -Property Length -Sum).Sum / 1MB)
}
function Send-Image($Without) {
  $leaveOut = @($Without | ForEach-Object { "--exclude=./blobs/sha256/$($_.Name)" })
  # "docker load" reports success even when a part is missing. Only starting the
  # app shows it, so the server starts it once, to do nothing.
  $load = 'docker load && ' +
    'docker run --rm --pull never --network none --entrypoint true rapid-tech-crm:new'
  try {
    & $tar -cf - -C "$work\image" @leaveOut . | ssh -o BatchMode=yes $Server $load
  } catch {
    # The connection ended while there was more to send.
    Write-Host $_.Exception.Message
    $global:LASTEXITCODE = 1
  }
}

try {
  Invoke-Step 'Building it on this PC (a few minutes)' {
    # From the commit itself, so that nothing uncommitted gets in.
    git archive --output "$work\source.tar" $commit
    if ($LASTEXITCODE -eq 0) { & $tar -xf "$work\source.tar" -C "$work\source" }
    if ($LASTEXITCODE -ne 0) { return }
    $build = @('build', '--platform', $platform, '--provenance=false',
      '--label', "rapid-tech-crm.commit=$commit", '--tag', 'rapid-tech-crm:new', "$work\source")
    # On the newest Node.js 22, for its security fixes, when it can be fetched.
    docker @build --pull --quiet
    if ($LASTEXITCODE -ne 0) {
      # Not quiet this time: if it fails again, what it printed says why.
      Write-Host '== That did not work. Building once more, without fetching a newer Node.js'
      docker @build
    }
  }
  # The app's earlier versions on this PC, which nothing uses any more.
  docker image prune --force --filter 'label=rapid-tech-crm.commit' | Out-Null

  # The app is made of parts, each named after what is in it, and most stay the
  # same from one version to the next: only those the server lacks are sent.
  Invoke-Step 'Seeing what the server already has' {
    docker save --output "$work\image.tar" rapid-tech-crm:new
    if ($LASTEXITCODE -eq 0) { & $tar -xf "$work\image.tar" -C "$work\image" }
  }
  $parts = @(Get-ChildItem -File "$work\image\blobs\sha256")
  # First an earlier sending that broke off is ended. It may still be waiting
  # there for the rest, and would keep this one waiting too.
  $list = "pkill -xf 'docker load' && sleep 3; sudo -n ctr --namespace moby content ls --quiet"
  $there = @(ssh @quietly $list) -replace '^sha256:'
  $known = @($parts | Where-Object Name -In $there)
  $missing = @($parts | Where-Object Name -NotIn $there)
  Invoke-Step "Sending the rest to the server ($(Get-Megabytes $missing) MB)" {
    Send-Image $known
    if ($LASTEXITCODE -ne 0 -and $known) {
      Write-Host "== That did not work. Sending all of it ($(Get-Megabytes $parts) MB)"
      Send-Image @()
    }
    if ($LASTEXITCODE -ne 0) { return }
    git push --force --quiet "ssh://$Server/srv/rapid-tech-crm/repo.git" "${commit}:refs/heads/live"
  }
  Invoke-Step 'Starting it on the server' {
    # The server's script is written to a file there and run from that file.
    # Piped into bash instead, it would stop quietly at its first docker command.
    $script = '/srv/rapid-tech-crm/deploy.sh'
    $git = 'git --git-dir=/srv/rapid-tech-crm/repo.git'
    ssh @quietly "$git show ${commit}:deploy/deploy.sh > $script && bash $script $commit"
  }
} finally {
  # What is still in use after a broken connection goes at the start of the next run.
  Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
}
