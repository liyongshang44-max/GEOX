# Credential configuration only; no CDSE request, service startup or source grant.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if ($env:OS -ne 'Windows_NT') { throw 'S2_LOCAL_WINDOWS_REQUIRED' }
$dir = Join-Path $env:USERPROFILE 'GEOX-E2E01-LOCAL'
if (-not (Test-Path -LiteralPath $dir -PathType Container)) { throw 'S2_EXISTING_LOCAL_ROOT_REQUIRED' }
$target = Join-Path $dir 'cdse-credentials.dpapi'
if (Test-Path -LiteralPath $target) { throw 'S2_LOCAL_CREDENTIAL_EXISTS_NO_OVERWRITE' }
$id = Read-Host 'CDSE Client ID' -AsSecureString
$secret = Read-Host 'CDSE Client Secret' -AsSecureString
$plainId = $null; $plainSecret = $null; $json = $null; $secure = $null
try {
    $plainId = (New-Object System.Management.Automation.PSCredential('local',$id)).GetNetworkCredential().Password
    $plainSecret = (New-Object System.Management.Automation.PSCredential('local',$secret)).GetNetworkCredential().Password
    if ($plainId -notmatch '^[^\x00-\x20\x7f]{1,512}$' -or $plainSecret -notmatch '^[^\x00-\x20\x7f]{1,512}$') { throw 'S2_LOCAL_CREDENTIAL_FORMAT' }
    $json = @{clientId=$plainId;clientSecret=$plainSecret} | ConvertTo-Json -Compress
    $secure = ConvertTo-SecureString $json -AsPlainText -Force
    $cipher = ConvertFrom-SecureString $secure
    $bytes = [Text.UTF8Encoding]::new($false).GetBytes($cipher)
    $file = [IO.File]::Open($target,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try { $file.Write($bytes,0,$bytes.Length); $file.Flush($true) } finally { $file.Dispose() }
    Write-Host 'S2_LOCAL_CREDENTIAL_CONFIGURED_DPAPI_CURRENT_USER'
} finally {
    $plainId = $null; $plainSecret = $null; $json = $null
    if ($null -ne $secure) { $secure.Dispose() }
    $id.Dispose(); $secret.Dispose()
}
