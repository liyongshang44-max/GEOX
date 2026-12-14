# TEST_ONLY, same interactive Windows account/DPAPI, bounded source grant.
[CmdletBinding()]
param([switch]$Remove)
$ErrorActionPreference='Stop'
$task='GEOX-Deere-Sandbox-Sync-TestOnly-V1'
if($Remove){
  & node (Join-Path $PSScriptRoot 'deere-sync-local-v1.mjs') --revoke
  if($LASTEXITCODE -ne 0){throw 'LOCAL_SOURCE_REVOCATION_FAILED'}
  if(Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue){Unregister-ScheduledTask -TaskName $task -Confirm:$false}
  Write-Host 'DEERE_LOCAL_SYNC_REVOKED_AND_TASK_REMOVED'
  return
}
$root=Join-Path $env:USERPROFILE 'GEOX-E2E01-LOCAL\deere-sync-test-only-v1'
$grant=Get-Content (Join-Path $root 'grant.json') -Raw | ConvertFrom-Json
$state=Get-Content (Join-Path $root 'state.json') -Raw | ConvertFrom-Json
$last=Get-Content (Join-Path $root 'last-attempt.json') -Raw | ConvertFrom-Json
if($grant.active -ne $true -or $grant.test_only -ne $true -or $grant.production_hold -ne $true -or $grant.org_id -ne '9593400' -or $grant.field_id -ne '6f6c9453-a32c-432c-a285-71a7ec4099bb'){throw 'SOURCE_GRANT_REQUIRED'}
$now=[DateTimeOffset]::UtcNow
$until=[DateTimeOffset]::Parse($grant.expires_at)
if($until -le $now -or $until -gt $now.AddHours(24)){throw 'SOURCE_GRANT_EXPIRY_INVALID'}
if($state.org_id -ne $grant.org_id -or $state.field_id -ne $grant.field_id -or $last.status -notin @('UPDATED','UNCHANGED','NOT_DUE') -or -not (Test-Path (Join-Path $root 'credentials.dpapi'))){throw 'SUCCESSFUL_LOCAL_CYCLE_REQUIRED'}
if(Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue){throw 'EXISTING_TASK_DO_NOT_OVERWRITE'}
$node=(Get-Command node -CommandType Application).Source
$runner=(Resolve-Path (Join-Path $PSScriptRoot 'deere-sync-local-v1.mjs')).Path
$start=[DateTime]::Now.AddMinutes(1)
$remaining=$until - [DateTimeOffset]$start
if($remaining.TotalMinutes -lt 15){throw 'SOURCE_GRANT_TOO_SHORT'}
$action=New-ScheduledTaskAction -Execute $node -Argument ('"'+$runner+'" --run') -WorkingDirectory $PSScriptRoot
$trigger=New-ScheduledTaskTrigger -Once -At $start -RepetitionInterval (New-TimeSpan -Minutes 15) -RepetitionDuration $remaining
$principal=New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$settings=New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
Register-ScheduledTask -TaskName $task -Action $action -Trigger $trigger -Principal $principal -Settings $settings -ErrorAction Stop | Out-Null
Write-Host 'DEERE_BOUNDED_LOCAL_SCHEDULE_REGISTERED'
Write-Host ('GRANT_EXPIRES_UTC='+$until.UtcDateTime.ToString('o'))
Write-Host 'CHECK_INTERVAL_MINUTES=15; PROVIDER_SYNC_DUE_INTERVAL_MINUTES=60; NO_PRODUCTION_OR_DB_WRITES'
