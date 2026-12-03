#!/usr/bin/env node
'use strict';
// Exact product path classification for ordinary engineering PRs. This is not a
// QCP registry, historical evidence carry-forward, or an admission authority.
// The protected base must already contain this exact classifier and workflows.
const cp=require('node:child_process'),fs=require('node:fs'),assert=require('node:assert/strict');
const GROUPS={
  "ingress": [
    ".github/workflows/mcft-pv02-i1-native-mqtt.yml",
    "apps/server/src/infra/bline_stage1_schema_preprovision_v1.ts",
    "apps/server/src/projections/field_fertility_state_v1.ts",
    "apps/server/src/projections/field_sensing_overview_v1.ts",
    "apps/server/src/projections/field_sensing_summary_stage1_v1.ts",
    "apps/server/src/runtime/twin_runtime/customer_soil_evidence_ingress_v1.ts",
    "apps/server/src/runtime/twin_runtime/postgres_evidence_ingress_adapter_v1.ts",
    "apps/telemetry-ingest/src/main.ts",
    "apps/server/src/services/device_observation_service_v1.ts",
    "apps/telemetry-ingest/src/mqtt_observation_input_v1.ts",
    "apps/telemetry-ingest/src/mqtt_durable_raw_v1.ts",
    "apps/telemetry-ingest/src/mqtt_observation_input_v1.test.ts",
    "apps/telemetry-ingest/src/mqtt_durable_raw_v1.test.ts",
    "apps/server/src/evidence/physical_qc_v1.test.ts",
    "apps/server/src/evidence/stage1_physical_qc_consumption_guard_v1.test.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_PV02_I1_NATIVE_MQTT.ts"
  ],
  "math": [
    "apps/server/src/domain/twin_runtime/pv03_measured_layer_support_v1.ts",
    "apps/server/test/pv03_measured_layer_support_v1.test.ts",
    ".github/workflows/mcft-pv02-i2-customer-scalar.yml",
    "apps/server/src/domain/soil_water/hourly_water_balance_v1.ts",
    "apps/server/src/domain/twin_runtime/customer_scalar_runtime_config_v1.ts",
    "apps/server/src/domain/soil_water/customer_scalar_assimilation_v1.ts",
    "apps/server/src/domain/twin_runtime/pure_72h_forecast_math_v1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_PV02_I2_AB.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_02_DYNAMICS.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_02_DYNAMICS_NEGATIVE.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_03_OBSERVATION_ASSIMILATION.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_03_OBSERVATION_ASSIMILATION_NEGATIVE.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_04_PURE_FORECAST_MATH.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_04_PURE_FORECAST_MATH_NEGATIVE.ts"
  ],
  "composer": [
    "apps/server/src/runtime/twin_runtime/customer_native_runtime_composer_v1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_PV02_I2E_NATIVE_COMPOSITION.ts",
    ".github/workflows/mcft-pv02-i2e-native-composition.yml"
  ],
  "parameter_sources": [
    "apps/server/src/runtime/twin_runtime/customer_native_parameter_source_resolver_v1.ts"
  ],
  "persistence": [
    "apps/server/src/persistence/twin_runtime/postgres_customer_native_runtime_repository_v1.ts"
  ],
  "read_api": [
    "apps/server/src/routes/manager_customer_native_twin_v1.ts",
    "apps/server/test/manager_customer_native_twin_v1.test.ts",
    "apps/web/src/api/managerWorkspaceV1.test.ts",
    "apps/web/src/api/managerWorkspaceV1.ts",
    "apps/web/src/features/manager/CustomerNativeScenarioBrowserV1.fixture.tsx",
    "apps/web/src/features/manager/CustomerNativeScenarioPanelV1.test.tsx",
    "apps/web/src/features/manager/CustomerNativeScenarioPanelV1.tsx",
    "apps/web/src/features/manager/CustomerNativeTwinBrowserV1.fixture.tsx",
    "apps/web/src/features/manager/ManagerWorkspaceV1.tsx",
    "scripts/product/t14/native-joint.ts",
    "apps/server/src/repositories/field_twin_read_model/postgres_customer_native_runtime_read_repository_v1.ts",
    "apps/server/src/services/mcft_field_twin_read_api_v1.ts",
    "apps/server/src/routes/v1/mcft_field_twin_read_v1.ts",
    "apps/server/src/routes/openapi_mcft_field_twin_read_v1.ts"
  ]
};
const TEST_CONTROL_PATHS = new Set([
  'apps/server/test/manager_customer_native_twin_v1.test.ts',
  'apps/web/src/api/managerWorkspaceV1.test.ts',
  'apps/web/src/features/manager/CustomerNativeScenarioBrowserV1.fixture.tsx',
  'apps/web/src/features/manager/CustomerNativeScenarioPanelV1.test.tsx',
  'apps/web/src/features/manager/CustomerNativeTwinBrowserV1.fixture.tsx',
  'scripts/product/t14/native-joint.ts',
  'apps/server/test/pv03_measured_layer_support_v1.test.ts',
  'scripts/runtime_acceptance/ACCEPTANCE_MCFT_PV02_I1_NATIVE_MQTT.ts',
  'scripts/runtime_acceptance/ACCEPTANCE_MCFT_PV02_I2_AB.ts',
  'scripts/runtime_acceptance/ACCEPTANCE_MCFT_PV02_I2E_NATIVE_COMPOSITION.ts',
  'apps/telemetry-ingest/src/mqtt_observation_input_v1.test.ts',
  'apps/telemetry-ingest/src/mqtt_durable_raw_v1.test.ts',
  'apps/server/src/evidence/physical_qc_v1.test.ts',
  'apps/server/src/evidence/stage1_physical_qc_consumption_guard_v1.test.ts',
  'scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_02_DYNAMICS.ts',
  'scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_02_DYNAMICS_NEGATIVE.ts',
  'scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_03_OBSERVATION_ASSIMILATION.ts',
  'scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_03_OBSERVATION_ASSIMILATION_NEGATIVE.ts',
  'scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_04_PURE_FORECAST_MATH.ts',
  'scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_04_PURE_FORECAST_MATH_NEGATIVE.ts'
]);
function isTestControlPath(path) {
  return TEST_CONTROL_PATHS.has(path) || path.startsWith('scripts/runtime_acceptance/ACCEPTANCE_MCFT_PV02_');
}
const CLASSIFIER='scripts/governance_acceptance/MCFT_PV02_PRODUCT_CI_APPLICABILITY_V1.cjs';
const WORKFLOWS=['.github/workflows/mcft-cap-07-cap04-forecast-payload-reconciliation.yml','.github/workflows/mcft-cap-09-s2-registry-registration.yml','.github/workflows/mcft-cap-09-s2-database-evidence-ingress.yml','.github/workflows/mcft-cap-09-s6-production-equivalent-shadow-simulator.yml','.github/workflows/mcft-cap-09-ea5e2-runtime-dependency-graph.yml'];
const PRODUCT_WORKFLOWS=[
  '.github/workflows/mcft-pv02-i1-native-mqtt.yml',
  '.github/workflows/mcft-pv02-i2-customer-scalar.yml',
  '.github/workflows/mcft-pv02-i2e-native-composition.yml',
  '.github/workflows/mcft-pv02-product-ci-applicability.yml'
];
const CONTROL_PATHS=[CLASSIFIER,
  '.github/workflows/ci.yml',
  '.github/workflows/mcft-release-lane-v1.yml',
  'scripts/governance_acceptance/ACCEPTANCE_MCFT_RELEASE_LANE_V1.cjs',
  'scripts/governance_acceptance/MCFT_PV02_REQUIRED_RELEASE_V1.cjs',
  'scripts/governance_acceptance/VALIDATE_MCFT_PV02_NATIVE_RECEIPT_V1.cjs',
  'scripts/governance_acceptance/ACCEPTANCE_MCFT_PV02_REQUIRED_RELEASE_V1.test.cjs',
  'scripts/governance_acceptance/ACCEPTANCE_MCFT_PV02_PRODUCT_CI_APPLICABILITY_V1.cjs','scripts/governance_acceptance/MCFT_PV02_EA5E2_GRAPH_BEHAVIOR.cjs',...WORKFLOWS,...PRODUCT_WORKFLOWS,
  'docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-QUALIFICATION-CONTROL-PLANE-V1.json',
  'docs/digital_twin/mcft/MCFT-CANDIDATE-AUTHORITY-REGISTRY-V1.json'];

// Bounded W2/W4 successor maintenance: an explicit class, not a PR/SHA exception.
// No mixed product, MCFT science, authority registry, or arbitrary workflow changes.
const W24_MAINTENANCE_PATHS=Object.freeze([
  '.github/workflows/bline-w2-caller-read-write-boundary.yml',
  '.github/workflows/bline-w4-execution-device-receipt-provenance.yml',
  '.github/workflows/ci.yml',
  'apps/server/src/routes/control_ao_act.ts',
  'scripts/governance_acceptance/ACCEPTANCE_BLINE_W4_CURRENT_SECURITY_INVARIANTS_V1.cjs',
  'scripts/runtime_acceptance/ACCEPTANCE_BLINE_W4_CURRENT_SECURITY_INVARIANTS_V1.ts',
]);
const W24_PROOFS=W24_MAINTENANCE_PATHS.slice(4);
function classifyW24Maintenance(files){
  const triggers=W24_MAINTENANCE_PATHS.filter(p=>p!=='.github/workflows/ci.yml'&&p!=='apps/server/src/routes/control_ao_act.ts');
  if(!files.some(f=>triggers.includes(f.filename)||triggers.includes(f.previous_filename)))return false;
  assert(files.length>0&&new Set(files.map(f=>f.filename)).size===files.length,'W24_DIFF_CARDINALITY');
  assert(files.every(f=>W24_MAINTENANCE_PATHS.includes(f.filename)&&!f.previous_filename&&
    (f.status==='modified'||(W24_PROOFS.includes(f.filename)&&f.status==='added'))),'W24_MAINTENANCE_SCOPE_INVALID');
  return true;
}
function w24GitFiles(base,head,git){
  const rows=git('diff','--no-renames','--name-status',base,head).split(/\r?\n/).filter(Boolean).map(l=>l.split('\t'));
  const files=rows.map(([status,filename])=>({filename,status:status==='M'?'modified':status==='A'?'added':status}));
  if(!classifyW24Maintenance(files))return null;
  const entry=(ref,p)=>git('ls-tree',ref,'--',p);
  for(const f of files){
    const before=entry(base,f.filename),after=entry(head,f.filename);
    assert(/^100644 blob [a-f0-9]{40}\t/.test(after),'W24_HEAD_REGULAR_FILE_REQUIRED:'+f.filename);
    assert(f.status==='added'?before==='':/^100644 blob [a-f0-9]{40}\t/.test(before),'W24_BASE_REGULAR_FILE_REQUIRED:'+f.filename);
  }
  for(const p of W24_PROOFS)assert(/^100644 blob [a-f0-9]{40}\t/.test(entry(head,p)),'W24_NATIVE_PROOF_REQUIRED:'+p);
  return files;
}

const KNOWN=new Set(Object.values(GROUPS).flat());
function classify(paths){
  const changed=[...new Set(paths)].sort();
  const unknown=changed.filter(p=>!KNOWN.has(p));
  const independentReviewRequired = changed.some(isTestControlPath);
  if(!changed.length||unknown.length)return {mode:'historical',unknown,changed,required_regressions:[],independent_review_required:independentReviewRequired};
  const ingress=changed.some(p=>GROUPS.ingress.includes(p)),math=changed.some(p=>GROUPS.math.includes(p)),composer=changed.some(p=>GROUPS.composer.includes(p));
  const parameterSources=changed.some(p=>GROUPS.parameter_sources.includes(p));
  const persistence=changed.some(p=>GROUPS.persistence.includes(p));
  const readApi=changed.some(p=>GROUPS.read_api.includes(p));
  const customerRuntime=composer||parameterSources||persistence||readApi;
  const required=['MAIN_CI','BLINE_AUTHORITY_UNCHANGED','EA5E2_GRAPH_BEHAVIOR'];
  if(ingress||customerRuntime)required.push('I1_NATIVE_MQTT','S2_REAL_PG_SHARED_INGRESS','S6_SIMULATION_BEHAVIOR');
  if(math||composer)required.push('I2_NATIVE_MATH','CAP02_03_04_FROZEN_SCIENCE');
  if(customerRuntime)required.push('I2E_NATIVE_COMPOSITION');
  if(parameterSources)required.push('I2E_PARAMETER_SOURCE_RESOLUTION');
  if(persistence)required.push('I2E_FACT_PERSISTENCE_VISIBILITY','STATE_PREDECESSOR_AND_IDEMPOTENCY');
  if(readApi)required.push('CAP07_S4_CUSTOMER_NATIVE_READ_API','CAP07_CAP04_FORECAST_PAYLOAD_DB','EXACT_SCOPE_AUTHORIZATION','FACT_VISIBILITY_SNAPSHOT');
  return {mode:'product-shared-regression',unknown,changed,required_regressions:required,independent_review_required:independentReviewRequired};
}
function git(...args){return cp.execFileSync('git',args,{encoding:'utf8'}).trim();}
function blob(ref,p){try{return git('rev-parse','--verify',ref+':'+p);}catch{return null;}}
function main(){
  const base=process.env.MCFT_BASE_SHA,head=git('rev-parse','HEAD');
  // The workflow supplies this from the actual GitHub PR/merge-group event.
  // A stacked PR base is not the protected main target, even with equal blobs.
  const baseRef=process.env.MCFT_BASE_REF||'';
  const mainTarget=baseRef==='main'||baseRef==='refs/heads/main';
  assert.match(base||'',/^[0-9a-f]{40}$/);
  const diff=git('diff','--name-status','--no-renames',base+'...'+head).split(/\r?\n/).filter(Boolean).map(l=>l.split('\t'));
  let result=classify(diff.map(row=>row[1]));
  // No delete/rename and no candidate-self authorization. All controlling paths
  // must have the same blob as the approved base, otherwise historical gates run.
  const controlExact=CONTROL_PATHS.every(p=>{const b=blob(base,p);return b&&b===blob(head,p);});
  if(!mainTarget||!controlExact||diff.some(row=>!['A','M'].includes(row[0]))||git('merge-base',base,head)!==base)result={...result,mode:'historical'};
  // The existing regression route is reused, with an explicit maintenance
  // disposition. Only the trusted base may classify this scope; ci.yml is the
  // sole protected-path exception and is independently Owner-reviewed.
  const maintenance=mainTarget&&git('merge-base',base,head)===base?w24GitFiles(base,head,git):null;
  if(maintenance){
    assert(CONTROL_PATHS.filter(p=>p!=='.github/workflows/ci.yml').every(p=>{const b=blob(base,p);return b&&b===blob(head,p);}), 'W24_OTHER_CONTROL_DRIFT');
    result={mode:'product-shared-regression',maintenance_disposition:'BOUNDED_W2_W4_CURRENT_SECURITY_MAINTENANCE',
      unknown:[],changed:maintenance.map(f=>f.filename).sort(),
      required_regressions:['MAIN_CI','BLINE_AUTHORITY_UNCHANGED','EA5E2_GRAPH_BEHAVIOR'],
      independent_review_required:true,maintenance_scope_exact:true};
  }
  const proof={schema_version:'MCFT_PV02_PRODUCT_CI_APPLICABILITY_V1',status:result.mode==='product-shared-regression'?'PRODUCT_REGRESSION_REQUIRED_NO_HISTORICAL_QUALIFICATION':'HISTORICAL_OR_UNCLASSIFIED_USE_EXISTING_GATES',
    base_sha:base,base_ref:baseRef,main_target:mainTarget,head_sha:head,control_exact:controlExact,...result,production_authorized:false,historical_qualification_claimed:false};
  fs.mkdirSync('acceptance-output',{recursive:true});
  fs.writeFileSync('acceptance-output/MCFT_PV02_PRODUCT_CI_ROUTE.json',JSON.stringify(proof,null,2)+'\n');
  if(process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'mode='+result.mode+'\n');
  console.log(JSON.stringify(proof));
}
if(require.main===module)main();
module.exports={classify,GROUPS,CONTROL_PATHS,TEST_CONTROL_PATHS,isTestControlPath,classifyW24Maintenance,w24GitFiles,W24_MAINTENANCE_PATHS};
