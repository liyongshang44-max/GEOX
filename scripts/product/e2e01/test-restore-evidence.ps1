# TEST_ONLY: uses only generated archives and a temporary export directory.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$base = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).ProviderPath
$restore = Join-Path $base 'restore_evidence.ps1'
$backup = Join-Path $base 'backup_evidence.ps1'
$root = Join-Path ([IO.Path]::GetTempPath()) ('geox-restore-evidence-test-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root | Out-Null
function Expect([bool]$condition, [string]$reason) {
  if (-not $condition) { throw ('TEST_EXPECTATION_FAILED: ' + $reason) }
}
function Expect-Rejection([scriptblock]$action) {
  $rejected = $false
  try { & $action } catch { $rejected = $true }
  Expect $rejected 'restore should have rejected input'
}
try {
  $target = Join-Path $root 'live'
  New-Item -ItemType Directory -Path $target | Out-Null
  $old = Join-Path $target 'previous.txt'
  Set-Content -LiteralPath $old -Value 'existing field evidence'
  $bad = Join-Path $root 'bad.zip'
  Set-Content -LiteralPath $bad -Value 'not an archive'
  Expect-Rejection { & $restore -RepoRoot $root -ArchiveFile 'bad.zip' -EvidenceRoot 'live' }
  Expect ((Get-Content -LiteralPath $old -Raw).Trim() -eq 'existing field evidence') 'corrupt ZIP must not remove original export'
  $wrong = Join-Path $root 'wrong-root'
  New-Item -ItemType Directory -Path $wrong | Out-Null
  Set-Content -LiteralPath (Join-Path $wrong 'data.txt') -Value 'wrong directory'
  Compress-Archive -LiteralPath $wrong -DestinationPath (Join-Path $root 'wrong.zip')
  Expect-Rejection { & $restore -RepoRoot $root -ArchiveFile 'wrong.zip' -EvidenceRoot 'live' }
  Expect ((Get-Content -LiteralPath $old -Raw).Trim() -eq 'existing field evidence') 'wrong ZIP root must not remove original export'
  $seed = Join-Path $root 'evidence_exports_v1'
  New-Item -ItemType Directory -Path $seed | Out-Null
  Set-Content -LiteralPath (Join-Path $seed 'current.txt') -Value 'verified fixture export'
  Compress-Archive -LiteralPath $seed -DestinationPath (Join-Path $root 'good[1].zip')
  $lock = Join-Path $root '.live.restore.lock'
  New-Item -ItemType File -Path $lock | Out-Null
  Expect-Rejection { & $restore -RepoRoot $root -ArchiveFile 'good[1].zip' -EvidenceRoot 'live' }
  Expect (Test-Path -LiteralPath $old) 'overlapping restore must not change exports'
  Expect (Test-Path -LiteralPath $lock) 'overlapping restore must not clear another lock'
  Remove-Item -LiteralPath $lock -Force
  & $restore -RepoRoot $root -ArchiveFile 'good[1].zip' -EvidenceRoot 'live'
  Expect ((Get-Content -LiteralPath (Join-Path $target 'current.txt') -Raw).Trim() -eq 'verified fixture export') 'restored bytes'
  Expect (-not (Test-Path -LiteralPath $old)) 'previous files must not merge into restored snapshot'
  $kept = @(Get-ChildItem -LiteralPath $root -Filter 'live.before-restore-*' -Directory)
  Expect ($kept.Count -eq 1) 'exactly one adjacent backup'
  Expect ((Get-Content -LiteralPath (Join-Path $kept[0].FullName 'previous.txt') -Raw).Trim() -eq 'existing field evidence') 'old content preserved'
  & $restore -RepoRoot $root -ArchiveFile 'good[1].zip' -EvidenceRoot 'fresh'
  Expect (Test-Path -LiteralPath (Join-Path (Join-Path $root 'fresh') 'current.txt')) 'restore without a previous export directory'
  # Prove the actual paired backup/verify/restore round trip, including a
  # dotfile and a source name other than the normalized archive folder.
  $pair = Join-Path $root 'source[2]'
  New-Item -ItemType Directory -Path $pair | Out-Null
  Set-Content -LiteralPath (Join-Path $pair 'receipt.txt') -Value 'same retained evidence'
  Set-Content -LiteralPath (Join-Path $pair '.manifest') -Value 'fixture hidden evidence'
  & $backup -RepoRoot $root -EvidenceRoot 'source[2]' -OutputFile 'paired[2].zip'
  $pairHash = (Get-FileHash -LiteralPath (Join-Path $root 'paired[2].zip') -Algorithm SHA256).Hash
  Expect-Rejection { & $backup -RepoRoot $root -EvidenceRoot 'source[2]' -OutputFile 'paired[2].zip' }
  Expect ((Get-FileHash -LiteralPath (Join-Path $root 'paired[2].zip')).Hash -ceq $pairHash) 'existing archive never overwritten'
  Expect-Rejection { & $backup -RepoRoot $root -EvidenceRoot 'source[2]' -OutputFile 'source[2]/nested.zip' }
  & $restore -RepoRoot $root -ArchiveFile 'paired[2].zip' -EvidenceRoot 'not-created/exports' -ExpectedSha256 $pairHash -VerifyOnly
  Expect (-not (Test-Path -LiteralPath (Join-Path $root 'not-created'))) 'preview never creates destination or parent'
  & $restore -RepoRoot $root -ArchiveFile 'paired[2].zip' -EvidenceRoot 'paired-restore' -ExpectedSha256 $pairHash
  $restored = Join-Path $root 'paired-restore'
  foreach ($n in @('receipt.txt', '.manifest')) {
    Expect ((Get-FileHash -LiteralPath (Join-Path $pair $n)).Hash -ceq (Get-FileHash -LiteralPath (Join-Path $restored $n)).Hash) 'backup/restore exact bytes'
  }
  Expect-Rejection { & $restore -RepoRoot $root -ArchiveFile 'paired[2].zip' -EvidenceRoot 'live' -ExpectedSha256 ('0' * 64) }
  & $backup -RepoRoot $root -EvidenceRoot 'missing' -OutputFile 'empty-marker.zip' -AllowEmpty
  Expect-Rejection { & $restore -RepoRoot $root -ArchiveFile 'empty-marker.zip' -EvidenceRoot 'live' }
  Expect-Rejection { & $restore -RepoRoot $root -ArchiveFile 'empty-marker.zip' -VerifyOnly }
  Expect (Test-Path -LiteralPath (Join-Path $target 'current.txt')) 'wrong hash and empty marker leave existing exports untouched'
  Write-Host 'PASS_TEST_ONLY_EVIDENCE_BACKUP_VERIFY_COMPLETE_ROUNDTRIP_NO_OVERWRITE_OR_EMPTY_REPLACEMENT'
  Expect (@(Get-ChildItem -LiteralPath $root -Force | Where-Object { $_.Name -match '\.restore(-stage-|\.lock)' }).Count -eq 0) 'no stale lock or staging files'
  Write-Host 'PASS_TEST_ONLY_EVIDENCE_RESTORE_CORRUPT_WRONG_ROOT_LOCK_EXISTING_FRESH'
} finally {
  Remove-Item -LiteralPath $root -Recurse -Force
}
