# Create a checked logical backup without overwriting an existing archive.
[CmdletBinding()]
param(
  [string]$RepoRoot = $PSScriptRoot,
  [string]$BackupRoot = (Join-Path 'backups' 'ops'),
  [string]$ContainerName = 'geox-postgres',
  [string]$DatabaseName = 'landos',
  [string]$DbUser = 'landos',
  [string]$OutputFile = '',
  [switch]$SkipContainerCheck
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ($ContainerName -cnotmatch '^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$' -or
    $DatabaseName -cnotmatch '^[A-Za-z_][A-Za-z0-9_-]{0,62}$' -or
    $DbUser -cnotmatch '^[A-Za-z_][A-Za-z0-9_-]{0,62}$') {
  throw 'BACKUP_DB_INVALID_SOURCE'
}
$repo = (Resolve-Path -LiteralPath $RepoRoot).ProviderPath
function Resolve-FromRepo([string]$Path) {
  if (-not [IO.Path]::IsPathRooted($Path)) { $Path = Join-Path $repo $Path }
  return [IO.Path]::GetFullPath($Path)
}
if ([string]::IsNullOrWhiteSpace($OutputFile)) {
  $stamp = Get-Date -Format 'yyyyMMdd_HHmmss_fff'
  $OutputFile = Join-Path (Resolve-FromRepo $BackupRoot) ("geox_db_${DatabaseName}_$stamp.dump")
}
$output = Resolve-FromRepo $OutputFile
if (Test-Path -LiteralPath $output) { throw 'BACKUP_DB_OUTPUT_ALREADY_EXISTS' }

function Invoke-DockerChecked([string]$Phase, [string[]]$CommandArguments) {
  & docker @CommandArguments
  if ($LASTEXITCODE -ne 0) { throw ('BACKUP_DB_' + $Phase + '_FAILED: exit=' + $LASTEXITCODE) }
}
$running = Invoke-DockerChecked 'CONTAINER_LOOKUP' @('inspect', '--format', '{{.Id}} {{.State.Running}}', '--', $ContainerName)
if ([string]$running -cnotmatch '^([a-f0-9]{64}) (true|false)$') { throw 'BACKUP_DB_CONTAINER_UNKNOWN' }
$container = $Matches[1]
if (-not $SkipContainerCheck -and $Matches[2] -ne 'true') { throw 'BACKUP_DB_CONTAINER_NOT_RUNNING' }

$parent = [IO.Path]::GetDirectoryName($output)
[IO.Directory]::CreateDirectory($parent) | Out-Null
$id = [Guid]::NewGuid().ToString('N')
$stage = Join-Path $parent ('.geox-backup-stage-' + $id)
$work = '/tmp/geox-backup-' + $id
$archive = $work + '/archive.dump'
$staged = $false
try {
  Invoke-DockerChecked 'STAGE' @('exec', $container, 'mkdir', '-m', '0700', '--', $work) | Out-Null
  $staged = $true
  Invoke-DockerChecked 'DUMP' @('exec', $container, 'pg_dump', '--format=custom', "--username=$DbUser",
    "--dbname=$DatabaseName", '--no-password', "--file=$archive") | Out-Null
  Invoke-DockerChecked 'ARCHIVE_CHECK' @('exec', $container, 'pg_restore', '--format=custom', '--list', $archive) | Out-Null
  $sum = Invoke-DockerChecked 'ARCHIVE_HASH' @('exec', $container, 'sha256sum', '--', $archive)
  if ([string]$sum -cnotmatch '^([a-f0-9]{64})  /tmp/geox-backup-[a-f0-9]{32}/archive\.dump$') { throw 'BACKUP_DB_ARCHIVE_HASH_INVALID' }
  $expected = $Matches[1]
  Invoke-DockerChecked 'COPY' @('cp', ("${container}:$archive"), $stage) | Out-Null
  if ((Get-Item -LiteralPath $stage -Force).Length -le 0 -or
      (Get-FileHash -LiteralPath $stage -Algorithm SHA256).Hash -ine $expected) {
    throw 'BACKUP_DB_COPY_VERIFICATION_FAILED'
  }

  # Same-parent atomic move, and File.Move refuses to overwrite a racing output.
  [IO.File]::Move($stage, $output)
} finally {
  if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Force -ErrorAction SilentlyContinue }
  if ($staged) {
    try {
      Invoke-DockerChecked 'CLEANUP' @('exec', $container, 'rm', '-rf', '--', $work) | Out-Null
    } catch {
      Write-Warning ('Disposable backup staging needs cleanup: ' + $work)
    }
  }
}

Write-Host ('OK: db backup created ' + $output)
Write-Host ('OK: bytes=' + (Get-Item -LiteralPath $output).Length)
