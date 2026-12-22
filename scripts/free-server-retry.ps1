<#
Asks Oracle for the CRM's permanent free server, and stops for good at the
first yes.

Oracle's free servers are often all taken ("Out of host capacity"), and one
comes free without notice. Task Scheduler runs this every few minutes, so this
PC is asking when that happens. Each run asks for one of the servers named in
its settings file, each kind in its turn, and one server at most is ever made.
When one is made it leaves a note on the Desktop and does nothing on later runs.

Its settings and the access key it signs with are in the folder .oci in your
user folder, not in this project: they name your Oracle account.

  pwsh scripts/free-server-retry.ps1          one try now
  pwsh scripts/free-server-retry.ps1 -Check   only lists the servers Oracle has now
#>
[CmdletBinding()]
param(
  [switch]$Check,
  [string]$Folder = (Join-Path $HOME '.oci')
)

$ErrorActionPreference = 'Stop'
$settingsFile = Join-Path $Folder 'rapid-tech-crm-free-server.json'
$doneFile = Join-Path $Folder 'rapid-tech-crm-free-server.done'
$logFile = Join-Path $Folder 'rapid-tech-crm-free-server.log'

if ((Test-Path $doneFile) -and -not $Check) { return }
$settings = Get-Content -Raw $settingsFile | ConvertFrom-Json

$key = [Security.Cryptography.RSA]::Create()
$key.ImportFromPem((Get-Content -Raw $settings.keyFile))
$client = [Net.Http.HttpClient]::new()
$client.Timeout = [TimeSpan]::FromSeconds(60)
$apiHost = "iaas.$($settings.region).oraclecloud.com"

# One signed call to Oracle's API. Oracle wants the date, the address and, when
# something is sent, its length, kind and hash, all signed with the access key.
function Invoke-Oracle([string]$Method, [string]$Path, [string]$Body) {
  $date = [DateTime]::UtcNow.ToString('r')
  $request = [Net.Http.HttpRequestMessage]::new(
    [Net.Http.HttpMethod]::new($Method), "https://$apiHost$Path")
  $signed = [ordered]@{
    'date'             = $date
    '(request-target)' = "$($Method.ToLower()) $Path"
    'host'             = $apiHost
  }
  if ($Body) {
    $bytes = [Text.Encoding]::UTF8.GetBytes($Body)
    $hash = [Convert]::ToBase64String([Security.Cryptography.SHA256]::HashData($bytes))
    $signed['content-length'] = "$($bytes.Length)"
    $signed['content-type'] = 'application/json'
    $signed['x-content-sha256'] = $hash
    $request.Content = [Net.Http.ByteArrayContent]::new($bytes)
    [void]$request.Content.Headers.TryAddWithoutValidation('content-type', 'application/json')
    [void]$request.Headers.TryAddWithoutValidation('x-content-sha256', $hash)
  }
  $text = ($signed.GetEnumerator() | ForEach-Object { "$($_.Key): $($_.Value)" }) -join "`n"
  $signature = [Convert]::ToBase64String($key.SignData(
      [Text.Encoding]::UTF8.GetBytes($text),
      [Security.Cryptography.HashAlgorithmName]::SHA256,
      [Security.Cryptography.RSASignaturePadding]::Pkcs1))
  $keyId = "$($settings.tenancy)/$($settings.user)/$($settings.fingerprint)"
  $names = $signed.Keys -join ' '
  $authorization = "Signature version=`"1`",keyId=`"$keyId`",algorithm=`"rsa-sha256`"," +
    "headers=`"$names`",signature=`"$signature`""
  [void]$request.Headers.TryAddWithoutValidation('date', $date)
  [void]$request.Headers.TryAddWithoutValidation('authorization', $authorization)

  $response = $client.Send($request)
  $answer = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  $data = $null
  if ($answer) { try { $data = $answer | ConvertFrom-Json } catch { $data = $null } }
  [pscustomobject]@{ Status = [int]$response.StatusCode; Data = $data }
}

function Write-Log([string]$Line) {
  $stamp = Get-Date -Format 'yyyy-MM-dd HH:mm'
  Add-Content -Path $logFile -Value "$stamp $Line"
  # Kept short: about a week of tries.
  $lines = @(Get-Content $logFile)
  if ($lines.Count -gt 3000) { Set-Content -Path $logFile -Value $lines[-2000..-1] }
}

# Oracle's refusal in a few words, for the log.
function Get-Refusal($Result) {
  $words = if ($Result.Data.message) { $Result.Data.message } else { 'no reason given' }
  "$($Result.Status) $words"
}

function Complete-Search([string]$Name, [string]$Shape) {
  $when = Get-Date -Format 'd MMM yyyy HH:mm'
  Set-Content -Path $doneFile -Value "$Name ($Shape), $when"
  $note = Join-Path ([Environment]::GetFolderPath('Desktop')) `
    'Rapid Tech CRM - free server ready.txt'
  Set-Content -Path $note -Value @(
    "Oracle has given the CRM its permanent free server: $Name ($Shape), on $when."
    ''
    'The CRM is not on it yet. Tell Claude, or whoever looks after the CRM:'
    '"the free server is ready".'
    ''
    'This PC has stopped asking Oracle. Nothing else needs doing here.'
  )
  Write-Log "MADE: $Name ($Shape). Asking has stopped."
}

try {
  $wanted = @($settings.servers)
  $list = Invoke-Oracle GET "/20160918/instances?compartmentId=$($settings.tenancy)&limit=100"
  if ($list.Status -ne 200) { throw "Oracle would not list the servers: $(Get-Refusal $list)" }
  $alive = @($list.Data | Where-Object { $_.lifecycleState -notin 'TERMINATED', 'TERMINATING' })

  if ($Check) {
    if (-not $alive) { 'Oracle has no servers in this account.' }
    $alive | ForEach-Object { "$($_.displayName): $($_.shape), $($_.lifecycleState)" }
    return
  }

  # Never a second one: a server of ours that already exists ends the search.
  $have = $alive | Where-Object { $_.displayName -in $wanted.name } | Select-Object -First 1
  if ($have) {
    Complete-Search $have.displayName $have.shape
    return
  }

  # One kind of server per run, each kind in its turn. Asked for a second kind
  # straight after the first, Oracle answers "Too many requests".
  $slot = [long][math]::Floor(([DateTime]::UtcNow - [DateTime]::UnixEpoch).TotalMinutes / 5)
  $turn = @($wanted[$slot % $wanted.Count])

  $sshKey = (Get-Content -Raw $settings.sshPublicKeyFile).Trim()
  $tried = foreach ($server in $turn) {
    # The newest Ubuntu image that fits this kind of server.
    $images = Invoke-Oracle GET ("/20160918/images?compartmentId=$($settings.tenancy)" +
      '&operatingSystem=Canonical%20Ubuntu&operatingSystemVersion=24.04' +
      "&shape=$($server.shape)&sortBy=TIMECREATED&sortOrder=DESC&limit=1")
    $image = @($images.Data)[0].id
    if ($images.Status -ne 200 -or -not $image) {
      "$($server.shape): no image ($(Get-Refusal $images))"
      continue
    }
    $ask = [ordered]@{
      availabilityDomain = $settings.availabilityDomain
      compartmentId      = $settings.tenancy
      displayName        = $server.name
      shape              = $server.shape
      sourceDetails      = [ordered]@{
        sourceType          = 'image'
        imageId             = $image
        bootVolumeSizeInGBs = $server.diskGB
      }
      createVnicDetails  = [ordered]@{ subnetId = $settings.subnet; assignPublicIp = $true }
      metadata           = [ordered]@{ ssh_authorized_keys = $sshKey }
    }
    if ($server.ocpus) {
      $ask.shapeConfig = [ordered]@{ ocpus = $server.ocpus; memoryInGBs = $server.memoryGB }
    }
    $made = Invoke-Oracle POST '/20160918/instances/' ($ask | ConvertTo-Json -Depth 5 -Compress)
    if ($made.Status -eq 200) {
      Complete-Search $server.name $server.shape
      return
    }
    "$($server.shape): $(Get-Refusal $made)"
  }
  Write-Log ($tried -join ' | ')
}
catch {
  Write-Log "FAILED: $($_.Exception.Message)"
  throw
}
