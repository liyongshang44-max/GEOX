'use strict';
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {w24GitFiles}=require('./MCFT_PV02_PRODUCT_CI_APPLICABILITY_V1.cjs');

const verifier = 'scripts/governance_acceptance/ACCEPTANCE_MCFT_CAP_09_EA5E2_RUNTIME_DEPENDENCY_GRAPH_V4.cjs';
const carrier = 'scripts/runtime_acceptance/MCFT_CAP_09_EA5E2_RUNTIME_DEPENDENCY_GRAPH_V4_BINDING.cjs';
const science = [
  'apps/server/src/external_evidence/provider/python/mcft_cap09_gfs_scientific_core_v1.py',
  'apps/server/src/external_evidence/provider/python/mcft_cap09_offline_retained_gfs_regression_v1.py',
];
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const base = process.env.MCFT_BASE_SHA;
assert.match(base || '', /^[0-9a-f]{40}$/);
const head = git('rev-parse', 'HEAD');
for (const file of [verifier, carrier, ...science]) {
  assert.equal(git('rev-parse', base + ':' + file), git('hash-object', file), file);
}

// Use the exact native resolver. Its frozen carrier check is reported separately.
// Only the explicitly diagnosed carrier-digest difference is admissible here.
const run = spawnSync(process.execPath, [verifier], { encoding: 'utf8' });
if (run.error) throw run.error;
const report = JSON.parse(run.stdout.trim());
assert.equal(report.schema_version, 'geox_mcft_cap09_ea5e2_rolling_runtime_dependency_graph_v5');
assert.deepEqual(report.required_runtime_discovery_missing, []);
assert.deepEqual(report.static_gate_uncovered_paths, []);
for (const key of ['phase6_retirement_authority_active', 'phase6_live_activation_retired',
  'phase6_live_manual_dispatch_forbidden', 'binding_carrier_in_exact_main_critical']) assert.equal(report[key], true, key);
for (const key of ['expensive_live_auto_dispatch_present', 'live_manual_dispatch_present', 'formal_effect']) assert.equal(report[key], false, key);
for (const file of [verifier, carrier, ...science]) assert(report.runtime_dependency_graph_paths.includes(file), file);
assert.equal(report.runtime_dependency_graph_count, new Set(report.runtime_dependency_graph_paths).size);
for (const digest of [report.expected_dependency_graph_sha256, report.carrier_dependency_graph_sha256]) assert.match(digest, /^sha256:[0-9a-f]{64}$/);
const matched = report.expected_dependency_graph_sha256 === report.carrier_dependency_graph_sha256;
assert.equal(report.status, matched ? 'PASS' : 'FAIL');
assert.equal(run.status, matched ? 0 : 1);
if (!matched) {
  const line = run.stderr.split('\n').find(value => value.startsWith('Error: EA5E2_ROLLING_RUNTIME_DEPENDENCY_GRAPH_V4_UNBOUND:'));
  assert(line, 'native verifier must diagnose the digest mismatch');
  const reason = JSON.parse(line.slice(line.indexOf('{')));
  assert.deepEqual(reason, { missing: [], uncovered: [], autoLive: false, manual: false, phase6Active: true,
    liveRetired: true, manualForbidden: true, carrierCritical: true, digestMatch: false, expected: report.expected_dependency_graph_sha256 });
}
// For bounded maintenance, independently run the same native resolver on the
// actual protected Base tree. A stale historical carrier is not promoted and
// actual dependency changes cannot pass this maintenance disposition.
let maintenanceGraph=null;
if(w24GitFiles(base,head,git)){
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'pv02-w24-base-'));
  const worktree=path.join(temp,'base');
  try{
    git('worktree','add','--detach',worktree,base);
    const baseRun=spawnSync(process.execPath,[verifier],{cwd:worktree,encoding:'utf8',maxBuffer:16*1024*1024});
    if(baseRun.error)throw baseRun.error;
    const before=JSON.parse(baseRun.stdout.trim());
    assert.equal(before.schema_version,report.schema_version,'W24_GRAPH_SCHEMA_DRIFT');
    assert.deepEqual(before.runtime_dependency_graph_paths,report.runtime_dependency_graph_paths,'W24_GRAPH_PATH_DRIFT');
    assert.equal(before.expected_dependency_graph_sha256,report.expected_dependency_graph_sha256,'W24_GRAPH_BYTE_DRIFT');
    assert.equal(before.carrier_dependency_graph_sha256,report.carrier_dependency_graph_sha256,'W24_HISTORICAL_CARRIER_DRIFT');
    assert.equal(before.status,report.status,'W24_GRAPH_STATUS_DRIFT');
    assert.equal(baseRun.status,run.status,'W24_NATIVE_GRAPH_EXIT_DRIFT');
    assert.deepEqual(before.required_runtime_discovery_missing,[]);
    assert.deepEqual(before.static_gate_uncovered_paths,[]);
    for(const key of ['phase6_retirement_authority_active','phase6_live_activation_retired','phase6_live_manual_dispatch_forbidden','binding_carrier_in_exact_main_critical','expensive_live_auto_dispatch_present','live_manual_dispatch_present','formal_effect'])assert.equal(before[key],report[key],key);
    if(!matched){
      const line=baseRun.stderr.split('\n').find(l=>l.startsWith('Error: EA5E2_ROLLING_RUNTIME_DEPENDENCY_GRAPH_V4_UNBOUND:'));
      assert(line,'W24_BASE_NATIVE_DIAGNOSTIC_REQUIRED');
      assert.deepEqual(JSON.parse(line.slice(line.indexOf('{'))),{missing:[],uncovered:[],autoLive:false,manual:false,phase6Active:true,liveRetired:true,manualForbidden:true,carrierCritical:true,digestMatch:false,expected:before.expected_dependency_graph_sha256});
    }
    maintenanceGraph={disposition:'CURRENT_DEPENDENCY_GRAPH_EXACTLY_PRESERVED',base_digest:before.expected_dependency_graph_sha256,head_digest:report.expected_dependency_graph_sha256,base_path_count:before.runtime_dependency_graph_paths.length,head_path_count:report.runtime_dependency_graph_paths.length,historical_carrier_matched:matched};
  }finally{
    if(fs.existsSync(worktree))git('worktree','remove','--force',worktree);
    fs.rmSync(temp,{recursive:true,force:true});
  }
}
const receipt = { status: 'PASS_PRODUCT_GRAPH_BEHAVIOR', base_sha: base, head_sha: head,
  graph_paths: report.runtime_dependency_graph_paths, current_digest: report.expected_dependency_graph_sha256,
  historical_carrier_digest: report.carrier_dependency_graph_sha256, historical_digest_matched: matched,
  ...(maintenanceGraph?{maintenance_graph:maintenanceGraph}:{}),historical_qualification_claimed: false, production_authorized: false };
fs.writeFileSync(path.join('acceptance-output', 'MCFT_PV02_GRAPH_BEHAVIOR.json'), JSON.stringify(receipt, null, 2) + '\n');
console.log(receipt.status, receipt.head_sha, receipt.current_digest);
