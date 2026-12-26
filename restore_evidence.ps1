# Restore the legacy local evidence-export directory, not MinIO or a database.
[CmdletBinding()]
param(
  [string]$RepoRoot = $PSScriptRoot,
  [Parameter(Mandatory)][string]$ArchiveFile,
  [string]$EvidenceRoot = (Join-Path (Join-Path (Join-Path 'apps' 'server') 'runtime') 'evidence_exports_v1'),
  [switch]$VerifyOnly,
  [string]$ExpectedSha256 = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath $RepoRoot).ProviderPath
function Resolve-FromRepo([string]$Path) {
  if ([string]::IsNullOrWhiteSpace($Path)) { throw 'EVIDENCE_RESTORE_PATH_REQUIRED' }
  if (-not [IO.Path]::IsPathRooted($Path)) { $Path = Join-Path $repo $Path }
  return [IO.Path]::GetFullPath($Path)
}

$archive = Resolve-FromRepo $ArchiveFile
if (-not (Test-Path -LiteralPath $archive -PathType Leaf)) { throw 'EVIDENCE_RESTORE_ARCHIVE_NOT_FOUND' }
if ($ExpectedSha256 -and $ExpectedSha256 -notmatch '\A[a-fA-F0-9]{64}\z') { throw 'EVIDENCE_RESTORE_EXPECTED_HASH_INVALID' }
$archiveHash = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash
if ($ExpectedSha256 -and $archiveHash -ine $ExpectedSha256) { throw 'EVIDENCE_RESTORE_EXPECTED_HASH_MISMATCH' }

function Expand-CheckedEvidence([string]$stagingPath) {
  [IO.Directory]::CreateDirectory($stagingPath) | Out-Null
  Expand-Archive -LiteralPath $archive -DestinationPath $stagingPath
  $entries = @(Get-ChildItem -LiteralPath $stagingPath -Force)
  if ($entries.Count -ne 1 -or $entries[0].Name -cne 'evidence_exports_v1' -or -not $entries[0].PSIsContainer) {
    throw 'EVIDENCE_RESTORE_ARCHIVE_ROOT_INVALID'
  }
  $extracted = $entries[0].FullName
  if (($entries[0].Attributes -band [IO.FileAttributes]::ReparsePoint) -or
      @(Get-ChildItem -LiteralPath $extracted -Force -Recurse | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint }).Count -ne 0) {
    throw 'EVIDENCE_RESTORE_ARCHIVE_LINK_FORBIDDEN'
  }

  $files = @(Get-ChildItem -LiteralPath $extracted -Force -Recurse -File)
  if ($files.Count -eq 0 -or ($files.Count -eq 1 -and $files[0].FullName -ceq (Join-Path $extracted 'README_EMPTY_BACKUP.txt'))) {
    throw 'EVIDENCE_RESTORE_EMPTY_EXPORT'
  }
  if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ine $archiveHash) { throw 'EVIDENCE_RESTORE_ARCHIVE_CHANGED' }
  return $extracted
}

if ($VerifyOnly) {
  # Inspect in a disposable directory, not in or beside the requested target.
  $preflight = Join-Path ([IO.Path]::GetTempPath()) ('geox-evidence-verify-' + [Guid]::NewGuid().ToString('N'))
  try {
    Expand-CheckedEvidence $preflight | Out-Null
    Write-Host 'OK: evidence archive verified; target untouched'
  } finally {
    if (Test-Path -LiteralPath $preflight) { Remove-Item -LiteralPath $preflight -Recurse -Force -ErrorAction SilentlyContinue }
  }
  return
}

$target = (Resolve-FromRepo $EvidenceRoot).TrimEnd([char[]]@([IO.Path]::DirectorySeparatorChar, [IO.Path]::AltDirectorySeparatorChar))
if (-not $target -or -not [IO.Path]::IsPathRooted($target)) { throw 'EVIDENCE_RESTORE_ROOT_FORBIDDEN' }
$parent = [IO.Path]::GetDirectoryName($target)
if (-not $parent -or ($repo + [IO.Path]::DirectorySeparatorChar).StartsWith($target + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
  throw 'EVIDENCE_RESTORE_ROOT_FORBIDDEN'
}
[IO.Directory]::CreateDirectory($parent) | Out-Null
$name = [IO.Path]::GetFileName($target)
$id = [Guid]::NewGuid().ToString('N')
$stage = Join-Path $parent ('.' + $name + '.restore-stage-' + $id)
$previous = Join-Path $parent ($name + '.before-restore-' + $id)
$lockPath = Join-Path $parent ('.' + $name + '.restore.lock')
$lock = [IO.File]::Open($lockPath, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
$keptPrevious = $false

try {
  $existing = Get-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue
  if ($null -ne $existing -and (-not $existing.PSIsContainer -or ($existing.Attributes -band [IO.FileAttributes]::ReparsePoint))) {
    throw 'EVIDENCE_RESTORE_TARGET_NOT_PLAIN_DIRECTORY'
  }
  $extracted = Expand-CheckedEvidence $stage

  # Both moves are within the same parent filesystem. The verified directory
  # replaces the target only after extraction succeeds; never delete prior data.
  if ($null -ne $existing) {
    [IO.Directory]::Move($target, $previous)
    $keptPrevious = $true
  }
  try {
    [IO.Directory]::Move($extracted, $target)
  } catch {
    if ($keptPrevious -and -not (Test-Path -LiteralPath $target)) {
      try {
        [IO.Directory]::Move($previous, $target)
        $keptPrevious = $false
      } catch {
        throw ('EVIDENCE_RESTORE_ROLLBACK_REQUIRED: ' + $previous)
      }
    }
    if ($keptPrevious) { throw ('EVIDENCE_RESTORE_ROLLBACK_REQUIRED: ' + $previous) }
    throw
  }
} finally {
  if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue }
  $lock.Dispose()
  Remove-Item -LiteralPath $lockPath -Force -ErrorAction SilentlyContinue
}

Write-Host ('OK: evidence restored from ' + $archive)
Write-Host ('OK: evidence_root=' + $target)
if ($keptPrevious) { Write-Host ('OK: previous_evidence_root=' + $previous) }
