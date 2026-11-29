'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');

const SHA=/^[0-9a-f]{40}$/;
const I1='MCFT_PV02_I1_NATIVE_MQTT_V1';
const I2='MCFT_PV02_I2_CUSTOMER_SCALAR_V1';
const I2E='MCFT_PV02_I2E_NATIVE_COMPOSITION_V1';
const PERSISTENCE_PATHS=[
  'apps/server/src/persistence/twin_runtime/postgres_customer_native_runtime_repository_v1.ts',
  'apps/server/src/repositories/field_twin_read_model/postgres_customer_native_runtime_read_repository_v1.ts',
];
const text=(v)=>typeof v==='string'&&v.length>0;
const length=(v,n,label)=>assert(Array.isArray(v)&&v.length===n,label);
function testOnly(v){
  assert.equal(v.test_only,true,'PV02_RECEIPT_TEST_ONLY_REQUIRED');
  assert.equal(v.formal_eligible,false,'PV02_RECEIPT_FORMAL_AUTHORITY_FORBIDDEN');
  for(const key of ['production','production_authorized','production_eligible']){
    if(Object.hasOwn(v,key))assert.equal(v[key],false,'PV02_RECEIPT_PRODUCTION_AUTHORITY_FORBIDDEN');
  }
}
function forecast(v){
  assert.equal(v.schema_version,'mcft_customer_pure_72h_forecast_v1','PV02_FORECAST_SCHEMA');
  testOnly(v);assert.equal(v.scenario_eligible,false,'PV02_FORECAST_SCENARIO_AUTHORITY');
  assert(text(v.source_state_ref),'PV02_FORECAST_SOURCE_STATE_REQUIRED');
  for(const key of ['points','forcing','point_traces'])length(v[key],72,'PV02_FORECAST_72_'+key);
  for(let i=0;i<72;i++){
    const p=v.points[i];assert.equal(p.horizon_hour,i+1,'PV02_FORECAST_HORIZON');
    assert.equal(p.mass_balance_error_mm,'0.000000','PV02_FORECAST_MASS_BALANCE');
    assert(text(p.storage_mean_mm)&&Number.isFinite(Number(p.storage_mean_mm)),'PV02_FORECAST_STORAGE');
  }
}
function i1(r){
  assert.equal(r.status,'PASS_CUSTOMER_MQTT_TO_NATIVE_EVIDENCE_INGRESS_TEST_ONLY','PV02_I1_STATUS');
  assert.equal(r.binding.test_only,true,'PV02_I1_TEST_ONLY');
  assert.deepEqual(r.binding.scope,r.scope,'PV02_I1_SCOPE');
  assert.equal(r.physical_started,false,'PV02_I1_PHYSICAL_FORBIDDEN');
  assert.equal(r.root_zone_prediction,false,'PV02_I1_PREDICTION_FORBIDDEN');
  assert.equal(r.other_tenant_selected,0,'PV02_I1_CROSS_TENANT');
  length(r.cases,7,'PV02_I1_CASE_COUNT');
  assert.deepEqual(r.cases.map(c=>c.label),['normal_first','hard_range','non_numeric','missing_value','wrong_unit','missing_support','normal_last'],'PV02_I1_CASES');
  assert(r.cases.every(c=>text(c.raw_fact_id))&&new Set(r.cases.map(c=>c.raw_fact_id)).size===7,'PV02_I1_RAW_FACTS');
  const refs=[r.cases[0].observation_fact_id,r.cases[6].observation_fact_id].sort();
  assert(refs.every(text)&&refs[0]!==refs[1],'PV02_I1_OBSERVATION_REFS');
  const n=r.native_ingress;
  length(n.records,2,'PV02_I1_RECORDS');length(n.rejected,5,'PV02_I1_REJECTED');length(n.frozen.selected,2,'PV02_I1_SELECTED');
  assert.deepEqual(n.records.map(x=>x.source_record_id).sort(),refs,'PV02_I1_RECORD_REFS');
  assert.deepEqual(n.frozen.selected.map(x=>x.evidence_ref).sort(),refs,'PV02_I1_SELECTED_REFS');
  assert.deepEqual(n.rejected.map(x=>x.raw_fact_id).sort(),r.cases.slice(1,6).map(x=>x.raw_fact_id).sort(),'PV02_I1_REJECTED_REFS');
  assert.equal(n.frozen.future_evidence_leakage,false,'PV02_I1_FUTURE_LEAKAGE');
  for(const x of n.records){assert.equal(x.formal_eligible,false);assert.equal(x.is_simulated,true);assert.equal(x.canonical_payload.direct_root_zone_equivalence,false);}
}
function i2(r){
  assert.equal(r.status,'PASS','PV02_I2_STATUS');assert.equal(r.test_only,true);assert.equal(r.production,false);
  assert.equal(r.model,'CUSTOMER_SCALAR_V1');assert.equal(r.legacy_numerical_equivalence,true);assert.equal(r.negative_cases,5);assert.equal(r.forecast_negative_cases,3);
  length(r.results,2,'PV02_I2_RESULTS');for(const v of [...r.results,r.continuation])testOnly(v);
  assert.equal(r.customer_assimilation.point.status,'NO_USABLE_OBSERVATION');assert.equal(r.customer_assimilation.invalid.status,'NO_USABLE_OBSERVATION');
  assert.equal(r.customer_assimilation.update.status,'APPLIED_SYNTHETIC_ROOT_ZONE_MEAN');
  forecast(r.customer_forecast.predicted);forecast(r.customer_forecast.open_loop);
}
function composition(v){
  testOnly(v);assert.equal(v.production,false);testOnly(v.state);forecast(v.forecast);
  assert.equal(v.forecast.source_state_ref,v.state.state_ref,'PV02_COMPOSITION_STATE_BINDING');
}
function i2e(r,stage){
  assert(['composer','persistence-read'].includes(stage),'PV02_I2E_STAGE_REQUIRED');
  assert.equal(r.status,stage==='composer'?'PASS_I2E_MQTT_NATIVE_COMPOSER_TEST_ONLY':'PASS_I2E_E2_E7_E8_CUSTOMER_RUNTIME_TEST_ONLY','PV02_I2E_STATUS_FOR_INSTALLED_STAGE');
  composition(r.a);composition(r.b);
  assert.equal(r.a.assimilation,null);assert.equal(r.a.forecast.source_state_kind,'PRIOR_DRIVEN_NO_ASSIMILATION');
  assert.equal(r.b.assimilation.status,'APPLIED_SYNTHETIC_ROOT_ZONE_MEAN');
  if(stage==='composer'){
    assert(!Object.hasOwn(r,'persistence')&&!Object.hasOwn(r,'read_api'),'PV02_COMPOSER_ONLY_RECEIPT');
    composition(r.continuation);assert.equal(r.continuation.previous.state_ref,r.b.state.state_ref,'PV02_CONTINUATION_PREDECESSOR');return;
  }
  const p=r.persistence,h=r.read_api;
  for(const x of [p.a,p.b,p.idempotent_b]){assert.equal(x.test_only,true);assert.equal(x.production_eligible,false);}
  assert.equal(p.a.status,'INSERTED');assert.equal(p.b.status,'INSERTED');assert.equal(p.idempotent_b.status,'EXISTING_IDEMPOTENT_SUCCESS');
  assert.deepEqual(p.b.state_record,p.idempotent_b.state_record);assert.deepEqual(p.b.forecast_record,p.idempotent_b.forecast_record);
  assert.deepEqual(h.checks,{valid_get:200,cross_tenant:403,unknown_query:400,missing_chain:400,missing_runtime:404,post_not_registered:404,final_get:200});
  for(const v of [h.initial,h.final]){
    assert.equal(v.status,'TEST_ONLY_NOT_FOR_OPERATIONAL_USE');testOnly(v);assert.equal(v.production_eligible,false);testOnly(v.state);forecast(v.forecast);
    assert.equal(v.forecast.source_state_ref,v.state.state_ref,'PV02_HTTP_STATE_BINDING');
    assert.equal(v.forecast.issued_at,v.state_record.logical_time);assert.equal(v.state_record.logical_time,v.forecast_record.logical_time);
  }
  assert.deepEqual(h.initial.state_record,p.b.state_record);assert.deepEqual(h.initial.forecast_record,p.b.forecast_record);
  assert.deepEqual(h.final.state_record,p.continuation);assert.equal(h.final.previous_state_record_ref,h.initial.state_record.object_ref);
  assert.equal(r.continuation.previous_state_ref,h.initial.state.state_ref);assert.equal(r.continuation.state_ref,h.final.state.state_ref);assert.equal(r.continuation.forecast_points,72);
}
// Raw native receipts retain their existing producer contracts. Subject identity
// comes from exact checkout + same job, not invented fields in the raw JSON.
function validateReceipt(receipt,kind,expectedHeadSha,{checkoutHeadSha,stage}={}){
  assert(receipt&&typeof receipt==='object'&&!Array.isArray(receipt),'PV02_RECEIPT_OBJECT_REQUIRED');
  assert.match(expectedHeadSha||'',SHA,'PV02_RECEIPT_EXPECTED_HEAD_INVALID');
  assert.equal(checkoutHeadSha,expectedHeadSha,'PV02_RECEIPT_HEAD_MISMATCH');
  if(kind===I1)i1(receipt);else if(kind===I2)i2(receipt);else if(kind===I2E)i2e(receipt,stage);else throw Error('PV02_RECEIPT_KIND_UNSUPPORTED');
  return {status:'PASS_NATIVE_RECEIPT',receipt_kind:kind,native_status:receipt.status,head_sha:checkoutHeadSha,test_only:true,production_authorized:false,...(kind===I2E?{stage}:{})};
}
function installedStage(){
  const installed=PERSISTENCE_PATHS.map(p=>execFileSync('git',['ls-tree','--name-only','HEAD','--',p],{encoding:'utf8'}).trim()===p);
  assert.equal(installed[0],installed[1],'PV02_I2E_PARTIAL_PERSISTENCE_INSTALLATION');
  return installed[0]?'persistence-read':'composer';
}
if(require.main===module){
  try{
    const [file,kind,headSha,...rest]=process.argv.slice(2);
    assert(file&&kind&&headSha&&!rest.length,'PV02_RECEIPT_ARGUMENTS_REQUIRED');
    const checkoutHeadSha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
    const bytes=fs.readFileSync(file),receipt=JSON.parse(bytes.toString('utf8'));
    const validated=validateReceipt(receipt,kind,headSha,{checkoutHeadSha,stage:kind===I2E?installedStage():undefined});
    process.stdout.write(JSON.stringify({...validated,source_sha256:createHash('sha256').update(bytes).digest('hex'),run_id:process.env.GITHUB_RUN_ID||null,run_attempt:process.env.GITHUB_RUN_ATTEMPT||null})+'\n');
  }catch(error){
    console.error(error instanceof Error?error.message:String(error));
    process.exitCode=1;
  }
}
module.exports={validateReceipt};
