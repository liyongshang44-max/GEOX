# Restore a trusted PostgreSQL custom-format dump to the explicitly selected database.
[CmdletBinding()]
param(
  [string]$RepoRoot = $PSScriptRoot,
  [Parameter(Mandatory)][string]$DumpFile,
  [string]$ContainerName = 'geox-postgres',
  [string]$DatabaseName = 'landos',
  [string]$DbUser = 'landos',
  [switch]$CreateDb
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# Pass arguments directly; neither database names nor paths are shell programs.
if ($ContainerName -cnotmatch '^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$' -or
    $DatabaseName -cnotmatch '^[A-Za-z_][A-Za-z0-9_-]{0,62}$' -or
    $DbUser -cnotmatch '^[A-Za-z_][A-Za-z0-9_-]{0,62}$') {
  throw 'RESTORE_DB_INVALID_TARGET'
}
$repo = (Resolve-Path -LiteralPath $RepoRoot).ProviderPath
if (-not [IO.Path]::IsPathRooted($DumpFile)) { $DumpFile = Join-Path $repo $DumpFile }
$dump = Get-Item -LiteralPath $DumpFile -Force -ErrorAction Stop
if ($dump.PSIsContainer -or $dump.Length -le 0) { throw 'RESTORE_DB_DUMP_REQUIRED' }

function Invoke-DockerChecked([string]$Phase, [string[]]$CommandArguments) {
  & docker @CommandArguments
  if ($LASTEXITCODE -ne 0) { throw ('RESTORE_DB_' + $Phase + '_FAILED: exit=' + $LASTEXITCODE) }
}

# Resolve a stable running container ID before staging any bytes. A new container
# reusing the name during the run must not receive this restore.
$running = Invoke-DockerChecked 'CONTAINER_LOOKUP' @('inspect', '--format', '{{.Id}} {{.State.Running}}', '--', $ContainerName)
if ([string]$running -cnotmatch '^([a-f0-9]{64}) true$') { throw 'RESTORE_DB_CONTAINER_NOT_RUNNING' }
$container = $Matches[1]
$work = '/tmp/geox-restore-' + [Guid]::NewGuid().ToString('N')
$archive = $work + '/archive.dump'
$staged = $false
try {
  Invoke-DockerChecked 'STAGE' @('exec', $container, 'mkdir', '-m', '0700', '--', $work) | Out-Null
  $staged = $true
  Invoke-DockerChecked 'COPY' @('cp', $dump.FullName, ("${container}:$archive")) | Out-Null
  Invoke-DockerChecked 'ARCHIVE_CHECK' @('exec', $container, 'pg_restore', '--format=custom', '--list', $archive) | Out-Null

  if ($CreateDb) {
    # PostgreSQL refuses if the name exists. Never drop a database to make room.
    Invoke-DockerChecked 'CREATE_NEW_ONLY' @('exec', $container, 'createdb', "--username=$DbUser", '--no-password', '--', $DatabaseName) | Out-Null
  }
  $restoreArgs = @('exec', $container, 'pg_restore', '--format=custom', "--username=$DbUser",
    "--dbname=$DatabaseName", '--no-password', '--single-transaction', '--exit-on-error', '--no-owner')
  if (-not $CreateDb) { $restoreArgs += @('--clean', '--if-exists') }
  Invoke-DockerChecked 'RESTORE_TRANSACTION' ($restoreArgs + @($archive)) | Out-Null
} finally {
  if ($staged) {
    # Cleanup cannot hide the main failure or imply a failed restore succeeded.
    try {
      Invoke-DockerChecked 'CLEANUP' @('exec', $container, 'rm', '-rf', '--', $work) | Out-Null
    } catch {
      Write-Warning ('Disposable restore staging needs cleanup: ' + $work)
    }
  }
}

Write-Host ('OK: db restored from ' + $dump.FullName)
Write-Host ('OK: database=' + $DatabaseName)
