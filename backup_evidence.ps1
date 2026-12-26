# Back up local evidence exports, not MinIO or database state.
[CmdletBinding()]
param(
  [string]$RepoRoot = $PSScriptRoot,
  [string]$EvidenceRoot = (Join-Path (Join-Path (Join-Path 'apps' 'server') 'runtime') 'evidence_exports_v1'),
  [string]$BackupRoot = (Join-Path 'backups' 'ops'),
  [string]$OutputFile = '',
  [switch]$AllowEmpty
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath $RepoRoot).ProviderPath
function Resolve-FromRepo([string]$Path) {
  if ([string]::IsNullOrWhiteSpace($Path)) { throw 'EVIDENCE_BACKUP_PATH_REQUIRED' }
  if (-not [IO.Path]::IsPathRooted($Path)) { $Path = Join-Path $repo $Path }
  return [IO.Path]::GetFullPath($Path)
}
$source = Resolve-FromRepo $EvidenceRoot
$output = if ($OutputFile) { Resolve-FromRepo $OutputFile } else {
  Join-Path (Resolve-FromRepo $BackupRoot) ('geox_evidence_exports_' + (Get-Date -Format 'yyyyMMdd_HHmmss_fff') + '.zip')
}
$sourcePrefix = $source.TrimEnd([char[]]@([IO.Path]::DirectorySeparatorChar, [IO.Path]::AltDirectorySeparatorChar)) + [IO.Path]::DirectorySeparatorChar
if ($output.StartsWith($sourcePrefix, [StringComparison]::OrdinalIgnoreCase) -or $output -ieq $source) { throw 'EVIDENCE_BACKUP_OUTPUT_INSIDE_SOURCE' }
if (Test-Path -LiteralPath $output) { throw 'EVIDENCE_BACKUP_OUTPUT_ALREADY_EXISTS' }
$sourceInfo = Get-Item -LiteralPath $source -Force -ErrorAction SilentlyContinue
if ($null -ne $sourceInfo -and (-not $sourceInfo.PSIsContainer -or ($sourceInfo.Attributes -band [IO.FileAttributes]::ReparsePoint))) {
  throw 'EVIDENCE_BACKUP_SOURCE_NOT_PLAIN_DIRECTORY'
}
$entries = @()
if ($sourceInfo) { $entries = @(Get-ChildItem -LiteralPath $source -Force -Recurse) }
if (@($entries | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint }).Count -ne 0) { throw 'EVIDENCE_BACKUP_SOURCE_LINK_FORBIDDEN' }
$files = @($entries | Where-Object { -not $_.PSIsContainer })
if ($files.Count -eq 0 -and -not $AllowEmpty) { throw 'EVIDENCE_BACKUP_SOURCE_EMPTY_OR_MISSING' }

$parent = [IO.Path]::GetDirectoryName($output)
[IO.Directory]::CreateDirectory($parent) | Out-Null
$id = [Guid]::NewGuid().ToString('N')
$stage = Join-Path ([IO.Path]::GetTempPath()) ('geox-evidence-backup-' + $id)
$stageZip = Join-Path $parent ('.evidence-backup-' + $id + '.zip')
try {
  $stageContent = Join-Path $stage 'evidence_exports_v1'
  [IO.Directory]::CreateDirectory($stageContent) | Out-Null
  if ($files.Count -gt 0) {
    foreach ($child in (Get-ChildItem -LiteralPath $source -Force)) {
      Copy-Item -LiteralPath $child.FullName -Destination $stageContent -Recurse -Force
    }
  } else {
    Set-Content -LiteralPath (Join-Path $stageContent 'README_EMPTY_BACKUP.txt') -Value 'No evidence export files present at backup time.'
  }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::CreateFromDirectory($stage, $stageZip, [IO.Compression.CompressionLevel]::Optimal, $false)
  # Atomically publish beside the final path, refusing a racing overwrite.
  [IO.File]::Move($stageZip, $output)
} finally {
  if (Test-Path -LiteralPath $stageZip) { Remove-Item -LiteralPath $stageZip -Force -ErrorAction SilentlyContinue }
  if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue }
}
Write-Host ('OK: evidence backup created ' + $output)
Write-Host ('OK: sha256=' + (Get-FileHash -LiteralPath $output -Algorithm SHA256).Hash)
