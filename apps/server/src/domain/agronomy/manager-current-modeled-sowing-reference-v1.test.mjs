import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {evaluateNlGrainMaizeSowingV1} from './nl-grain-maize-sowing-v1.mjs';
import {projectManagerCurrentModeledSowingReferenceV1 as project} from './manager-current-modeled-sowing-reference-v1.mjs';
const stable=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
const h=v=>createHash('sha256').update(stable(v)).digest('hex'),seal=b=>({...b,content_sha256:h(b)}),res=b=>({...b,result_sha256:h(b)}),iso=x=>new Date(x).toISOString();
const start=Date.parse('2026-12-28T07:08:00.000Z'),now=start+1000,end=start+60000,priorTime=start-1000;
const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f'},identity={...scope,season_id:'season',program_id:'prog',program_fact_id:'pf'};
const program={source:'manager/field-program/v1',fact_id:'pf',occurred_at:iso(start-3600000),payload:{...scope,season_id:'season',program_id:'prog',status:'DRAFT',crop_code:'CORN',targets:{planned_area_ha:1,yield_target_basis:{product_type:'GRAIN_MAIZE'}}}};
const photo='291154e6ae035dff5f69d853537e7de9058d98ee97a6d93daf7f710e1617eb6f',seed={crop_code:'CORN',variety_name:'TEST-CORN-FAO',supplier:'Seed Example',lot_code:'TEST-FAO-220',maturity_system:'FAO',maturity_value:'220',source_kind:'RETAINED_ORIGINAL',original_sha256:photo};
const evidenceTime=ms=>{const e={scope,program_id:'prog',program_fact_id:'pf',season_id:'season',decision_cutoff:iso(ms),semantics:'MANAGER_DECLARED_INPUT_TRACE_ONLY',test_only:true,action_authority:false,crop_code:'CORN',product_type:'GRAIN_MAIZE',seed,seasonal_ref:{fact_id:'seed',original_sha256:photo}};return {...e,input_sha256:h(e)}};
const fact=(id,ms,more)=>seal({scope,season_id:'season',program_id:'prog',program_fact_id:'pf',fact_id:id,issued_at:iso(ms),...more});
const site=fact('site',priorTime,{region:'NL',reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date:'2026-12-27',season_end_date:'2027-01-28',texture:'HEAVY_CLAY_LOAM'});
const vals={depth_cm:3.5,soil_temperature_c:13,previous_soil_temperature_c:12,seedbed_fine:true,trafficable:true,moist_seed_zone:true,no_frost_risk:true,no_rain_access_risk:true};
const forecast=fact('old-forecast',priorTime,{...vals,evidence_kind:'ISOLATED_FIXTURE',start:iso(start),end:iso(end),valid_until:iso(end)});
const old=evaluateNlGrainMaizeSowingV1({test_only:true,program,evidence:evidenceTime(priorTime),site,conditions:[forecast]});const candidate={candidate_id:'SOWING_REFERENCE',action_authority:false,source_result_sha256:h(old),measure:{...old.measure,condition:'REFERENCE_WINDOW_REVIEW_REQUIRED'}};
const science=res({program_fact_id:'pf',test_only:true,production_eligible:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED',results:{sowing:old},candidates:[candidate]});
const plan={scope:{...scope,season_id:'season',program_id:'prog'},program_fact_id:'pf',status:'REFERENCE_ARRANGEMENT',test_only:true,production_hold:true,physical_execution:false,action_authority:false,semantic_sha256:h('plan'),source_science_sha256:h('preview'),lines:[{candidate_id:'SOWING_REFERENCE',status:'CONDITIONAL_SCHEDULE_REFERENCE',measure:candidate.measure,required_quantity:87500,quantity_unit:'SEEDS',action_authority:false,science_window_ref:'old-forecast',proposed_window:{start_ms:start,end_ms:end}}]};
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
function build(t,over={},qualityOver={},sourceFlag=true){
 // Independent model raw values retained as separate immutable bytes. The
 // case supplies environment inputs only, never the reference or a decision.
 const d=mkdtempSync(join(tmpdir(),'geox-current-sowing-'));t.after(()=>rmSync(d,{recursive:true,force:true}));
 const raw={...identity,observed_at:iso(now-1),scope:identity,previous:{ts_ms:start-100,value:12},current:{ts_ms:now-1,value:13},conditions:{...vals,...over},seed_lot:{lot_code:seed.lot_code,seeds_per_package:50000,field_emergence_fraction:.9,...qualityOver},source_approval_ref:'independent-model-world',valid_until:iso(end),...flags};
 const rawPath=join(d,'raw.json');writeFileSync(rawPath,JSON.stringify(raw));const reread=JSON.parse(readFileSync(rawPath));const rawDigest=h(reread);
 const ro=(which)=>({...reread[which],fact_id:'normalized-'+which,raw_ref:'raw-'+which,raw_sha256:h(reread[which]),content_sha256:h({raw:reread[which]})});
 const condition=fact('current-observation',now,{...reread.conditions,evidence_kind:'CURRENT_OBSERVED_TEST_ONLY',semantics:'INDEPENDENT_CURRENT_MODELED_SEEDBED_OBSERVATION_NOT_REAL_MEASUREMENT',source_ref:'independent-world-record',source_approval_ref:raw.source_approval_ref,source_evidence_sha256:rawDigest,prior_condition_fact_id:forecast.fact_id,prior_condition_sha256:forecast.content_sha256,start:iso(start),end:iso(end),valid_until:raw.valid_until,actual_observed_at:raw.observed_at,actual_retained_at:iso(now),raw_seed_depth_required:true,raw_seed_depth_observations:{semantics:'EXACT_SIMULATED_SEED_DEPTH_OBSERVATION_PAIR_TEST_ONLY',source_support_ref:'depth-installation',source_support_sha256:h('depth'),depth_cm:3.5,current:ro('current'),previous:ro('previous')},...flags});
 const seed_quality=fact('current-seed-quality',now,{...reread.seed_lot,seed_label_sha256:photo,source_ref:'independent-lot-record',source_approval_ref:raw.source_approval_ref,semantics:'INDEPENDENT_CURRENT_MODELED_SEED_LOT_QUALITY_NOT_REAL_CERTIFICATION',valid_until:raw.valid_until,...flags});
 const prior={science,plan};const priorPath=join(d,'prior.json');writeFileSync(priorPath,JSON.stringify(prior));
 let admitted=sourceFlag;
 return {prior,program,evidence:evidenceTime(now),site,condition,seed_quality,wall_now_ms:now,assertPriorRetained:x=>h(x)===h(JSON.parse(readFileSync(priorPath))),assertObservedCurrent:x=>admitted&&h(JSON.parse(readFileSync(rawPath)))===rawDigest&&h(x.condition)===h(condition)&&h(x.seed_quality)===h(seed_quality)&&x.wall_now_ms<end,revoke:()=>{admitted=false;},tamper:()=>writeFileSync(rawPath,JSON.stringify({...raw,conditions:{...raw.conditions,trafficable:false}}))};
}
test('original forecast cannot become observed; original result unchanged, independent actual observation + complete model lot can support current original arrangement',t=>{
 const x=build(t);const q=project(x);
 assert.equal(old.sowing_readiness,'CONDITIONAL_WINDOW_AVAILABLE');assert.equal(old.current_observed_readiness,undefined);
 assert.equal(q.status,'CURRENT_OBSERVED_REFERENCE_READY',JSON.stringify(q));
 assert.equal(project({...x,wall_now_ms:now+100}).reference.reference_sha256,q.reference.reference_sha256);
 assert.deepEqual(q.reference.measure,candidate.measure);assert.equal(q.reference.measure.condition,'REFERENCE_WINDOW_REVIEW_REQUIRED');assert.deepEqual(q.current_reference.measure,old.measure);assert.equal(q.current_reference.measure.condition,undefined);
 assert.equal(q.reference.quantity,87500);assert.equal(q.reference.real_method_qualification,false);assert.equal(q.reference.action_authority,false);
 assert.equal(q.current_reference.sowing_readiness,'WAIT_OR_CHECK');assert.deepEqual(q.current_reference.candidate_windows,[]);
 assert.equal(project({...x,condition:forecast}).status,'HOLD');
 assert.equal(evaluateNlGrainMaizeSowingV1({test_only:true,program,evidence:evidenceTime(now),site,conditions:[forecast]}).sowing_readiness,'WAIT_OR_CHECK');
});
test('independent source overage, revoke, raw bytes tamper, changed / foreign conditions and missing or wrong lot HOLD',t=>{
 for(const x of [build(t,{trafficable:false}),build(t,{seedbed_fine:false}),build(t,{}, {field_emergence_fraction:null}),build(t,{}, {lot_code:'foreign'}),build(t,{}, {},false)])assert.equal(project(x).status,'HOLD');
 const x=build(t);assert.equal(project({...x,wall_now_ms:end,evidence:evidenceTime(end)}).status,'HOLD');
 x.revoke();assert.equal(project(x).status,'HOLD');
 const y=build(t);y.tamper();assert.equal(project(y).status,'HOLD');
 const changed=build(t);const alteredMeasure={...candidate.measure,condition:'ALTERED_CONDITION'},alteredCandidate={...candidate,measure:alteredMeasure};const {result_sha256,...base}=science;const alteredPrior={science:res({...base,candidates:[alteredCandidate]}),plan:{...plan,lines:[{...plan.lines[0],measure:alteredMeasure}]}};
 assert.equal(project({...changed,prior:alteredPrior,assertPriorRetained:()=>true}).reason,'PRIOR_SOWING_CANDIDATE_CHANGED');
 const z=build(t);assert.equal(project({...z,program:{...program,payload:{...program.payload,field_id:'foreign'}}}).status,'HOLD');
 assert.equal(project({...z,evidence:{...z.evidence,seed:{...seed,variety_name:'other'}}}).status,'HOLD');
});
