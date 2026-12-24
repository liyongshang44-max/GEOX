import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCustomerAdmittedIrrigationV1} from '../../../scripts/product/e2e01/customer-admitted-irrigation.mjs';
import {customerWorkspaceProfile} from '../../../scripts/product/e2e01/contract.mjs';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {composeCustomerScienceReadersV1} from '../src/domain/decision/manager_customer_science_composition_v1.ts';
import {evaluateProductionScienceV1} from '../src/domain/decision/manager_production_science_v1.ts';

// Entirely synthetic independent authority and data. Native pair and science
// remain TEST_ONLY; these tests establish no real field science qualification.
function fixture(){
 const now=Date.now(),iso=h=>new Date(now+h*3600000).toISOString(),subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
 const policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',
  subject,farm_name:'TEST_ONLY Irrigation Adapter',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'fixture-owner',expires_at:iso(10),
  field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','READ_PRODUCTION_INPUTS','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS']};
 const profile=customerWorkspaceProfile(policy,subject);
 const scope={...profile.scope,field_id:profile.field_id,season_id:'test-season',zone_id:'test-zone'};
 const a={...profile.scope,field_id:profile.field_id,actor_id:'fdw_'+subject,mapping_version:'fdw-local-mapping-v1',action:'CAPTURE_DECISION_BASIS',valid_until_ms:now+60000};
 const p={fact_id:'test-program',source:'manager/field-program/v1',occurred_at:iso(-1),payload:{...scope,status:'DRAFT',crop_code:'CORN',targets:{planned_area_ha:1,yield_target_basis:{product_type:'GRAIN_MAIZE'}}}};
 const state={ref:'mcft_customer_state_'+('a'.repeat(24)),hash:'sha256:'+digest('state')},forecast={ref:'mcft_customer_forecast_'+('b'.repeat(24)),hash:'sha256:'+digest('forecast')};
 const pair={runtime_chain_id:'test:irrigation-adapter',exact_pair:{state_record_ref:state.ref,state_record_hash:state.hash,forecast_record_ref:forecast.ref,forecast_record_hash:forecast.hash}};
 const selection={purpose:'TEST_ONLY_TRACE_CAPTURE_AND_READ',approval_ref:'test-admitted-pair',actor_id:a.actor_id,mapping_version:a.mapping_version,valid_from:iso(-1),valid_until:iso(2),scope,mcft:pair};
 const {valid_from,valid_until,...id}=selection;
 const trace={approval_ref:selection.approval_ref,selection_identity:digest(id),authority_state:'TRACE_ONLY',action_authority:false,adr:null,mcft:{scope,runtime_chain_id:pair.runtime_chain_id,state_record:{object_ref:state.ref,object_hash:state.hash},forecast_record:{object_ref:forecast.ref,object_hash:forecast.hash},semantics:'TEST_ONLY_NATIVE_PAIR_TRACE_NOT_DECISION_QUALIFIED',freshness:'NOT_ESTABLISHED',action_authority:false}};
 const ref=name=>({ref:name,hash:digest(name)}),support=ref('test-hydraulic');
 const ctx={scope,program_fact_id:p.fact_id,science_reference_applicability:'FAO56_STANDARD_REFERENCE_MATCHED',evidence_kind:'MCFT_AUTHORIZED_TEST_ONLY',state_ref:state,forecast_ref:forecast,hydraulic_support_ref:support,issued_at:iso(-1),valid_until:iso(48),depletion_semantics:'DEPLETION_FROM_FIELD_CAPACITY_MM',capacity_semantics:'FC_MINUS_PWP_TOTAL_AVAILABLE_WATER_MM',taw_mm:120,root_depth_cm:100,daily_points:[{scope,day_start:iso(1),day_end:iso(25),hydraulic_support_hash:support.hash,stage_ref:ref('stage'),kc_ref:ref('kc'),et0_ref:ref('et0'),depletion_ref:ref('depletion'),stage_status:'RESOLVED',stage_code:'MID_SEASON',stage_valid_from:iso(1),stage_valid_until:iso(25),et0_semantics:'FAO56_GRASS_PM_DAILY_MM',kc_semantics:'RESOLVED_STAGE_SINGLE_CROP_COEFFICIENT',depletion_time_role:'END_OF_DAY_NO_ACTION_FORECAST',et0_mm_day:5,kc:1.2,depletion_mm:70}]};
 const evidence={decision_cutoff:iso(0),input_sha256:digest('test-evidence'),product_type:'GRAIN_MAIZE',crop_code:'CORN'};
 const store=new Map(),rows=[];
 let permitted=true,manager=true,reads=0;
 function setContext(context,mode='CURRENT'){
  const bytes=Buffer.from(JSON.stringify(context)),context_sha256=createHash('sha256').update(bytes).digest('hex');
  store.set(context_sha256,bytes);
  rows.splice(0,rows.length,{mode,program_fact_id:p.fact_id,context_sha256,selection:structuredClone(selection)});
 }
 setContext(ctx);
 const deps={testOnly:true,subject,readPolicy:()=>policy,readAdmissions:()=>rows,readContext:h=>{reads++;return store.get(h);},assertAuthority:()=>{if(!manager)throw Error('TEST_MANAGER_REVOKED');},assertCurrentAdmission:(_a,_p,r)=>permitted&&rows.some(x=>digest(x)===digest(r)),clock:()=>now};
 const adapter=createCustomerAdmittedIrrigationV1(deps),reader=composeCustomerScienceReadersV1(async()=>null,undefined,adapter.readInputs);
 return {a,p,ctx,trace,evidence,rows,store,policy,deps,adapter,reader,setContext,reads:()=>reads,revoke:()=>{permitted=false;},revokeManager:()=>{manager=false;}};
}
const evaluate=f=>evaluateProductionScienceV1(f.a,f.p,f.evidence,f.trace,f.reader);
test('exact admitted pair produces existing reference candidate only, no prescription',async()=>{
 const f=fixture();assert.equal(f.adapter.select(f.a,f.p).approval_ref,'test-admitted-pair');
 const out=await evaluate(f),ir=out.result.results.irrigation;
 assert.equal(ir.status,'REFERENCE_EVALUATED');assert.equal(ir.action_authority,false);assert.equal(ir.production_eligible,false);
 assert.equal(ir.scientific_qualification,'NOT_ESTABLISHED');assert.equal(ir.gross_depth_mm,null);
 assert.ok(out.result.candidates.some(x=>x.candidate_id==='IRRIGATION_REVIEW'));
 assert.ok(out.selection.some(x=>x.role==='irrigation.source_bundle'));
});
test('missing source never becomes a reference; no retained bytes read',async()=>{
 const f=fixture();f.rows.length=0;assert.equal(f.adapter.select(f.a,f.p),null);
 const out=await evaluateProductionScienceV1(f.a,f.p,f.evidence,null,f.reader);
 assert.equal(out.result.results.irrigation.status,'NOT_EVALUATED');assert.equal(f.reads(),0);
});
test('distinct field or program cannot borrow source',async()=>{
 const f=fixture();f.rows[0].program_fact_id='other-program';assert.equal(f.adapter.select(f.a,f.p),null);
 await assert.rejects(evaluate(f),/CUSTOMER_IRRIGATION_SOURCE_NOT_CURRENT/);assert.equal(f.reads(),0);
});
test('revoked independent source and expired owner deny before read',async()=>{
 const f=fixture();f.revoke();await assert.rejects(evaluate(f),/CUSTOMER_IRRIGATION_SOURCE_NOT_CURRENT/);assert.equal(f.reads(),0);
 const g=fixture();g.policy.status='REVOKED';g.policy.create_status='REVOKED';g.policy.field_grants=[];await assert.rejects(evaluate(g));assert.equal(g.reads(),0);
});
test('tampered bytes and mismatched native trace are rejected',async()=>{
 const f=fixture();f.store.set(f.rows[0].context_sha256,Buffer.from('{}'));await assert.rejects(evaluate(f),/CUSTOMER_IRRIGATION_SOURCE_NOT_CURRENT/);
 const g=fixture();g.trace.mcft.forecast_record.object_hash='sha256:'+digest('different');await assert.rejects(evaluate(g),/CUSTOMER_IRRIGATION_SOURCE_NOT_CURRENT/);assert.equal(g.reads(),0);
});
test('native trace alone or fixture evidence cannot be promoted',async()=>{
 const f=fixture();f.setContext({...f.ctx,evidence_kind:'ISOLATED_FIXTURE'});await assert.rejects(evaluate(f),/CUSTOMER_IRRIGATION_SOURCE_NOT_CURRENT/);
 const g=fixture();g.setContext({...g.ctx,taw_mm:null});const out=await evaluate(g);assert.equal(out.result.results.irrigation.status,'NOT_EVALUATED');
});
test('replay exactly pinned, denies revoked source; latest does not replace history',async()=>{
 const f=fixture(),out=await evaluate(f);
 f.rows[0].mode='RETAINED';
 assert.equal(f.adapter.select(f.a,f.p),null);assert.equal(f.adapter.retained(f.a,f.p).length,1);
 const retained={selection:out.selection,input_sha256:out.input_sha256,result_sha256:out.result_sha256};
 const replay=await evaluateProductionScienceV1(f.a,f.p,f.evidence,f.trace,f.reader,retained);
 assert.equal(replay.result_sha256,out.result_sha256);
 f.setContext({...f.ctx,taw_mm:150});
 await assert.rejects(evaluateProductionScienceV1(f.a,f.p,f.evidence,f.trace,f.reader,retained));
});
test('live assertion rejects source or manager changes after read',async()=>{
 const f=fixture(),resolved=await f.adapter.readInputs(f.a,f.p,f.evidence,f.trace,'CURRENT');
 f.revoke();assert.throws(resolved.assertCurrent,/CUSTOMER_IRRIGATION_SOURCE_NOT_CURRENT/);
 const g=fixture(),r=await g.adapter.readInputs(g.a,g.p,g.evidence,g.trace,'CAPTURE');
 g.revokeManager();assert.throws(r.assertCurrent,/TEST_MANAGER_REVOKED/);
});
test('incomplete port and production mode cannot instantiate',()=>{
 const f=fixture();assert.throws(()=>createCustomerAdmittedIrrigationV1({...f.deps,testOnly:false}));
 assert.throws(()=>createCustomerAdmittedIrrigationV1({...f.deps,assertCurrentAdmission:undefined}));
});
