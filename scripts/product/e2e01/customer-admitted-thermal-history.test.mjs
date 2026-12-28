import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {customerWorkspaceProfile} from './contract.mjs';
import {createCustomerAdmittedThermalHistoryV1} from './customer-admitted-thermal-history.mjs';
import {composeCustomerNativeReadPortsV1} from './customer-native-read-ports.mjs';
const NOW=Date.parse('2026-05-04T00:00:00.000Z'),until='2026-05-04T01:00:00.000Z';
const subject='90cfa68e-fda1-4eb9-82d1-2128595dba57';
const policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'Isolated thermal',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'],approval_ref:'fixture-land',expires_at:until};
const profile=customerWorkspaceProfile(policy,subject);
const scope={...profile.scope,field_id:profile.field_id,season_id:'season-a',program_fact_id:'plan-a',boundary_version:'1',boundary_sha256:'a'.repeat(64)};
const auth={...profile.scope,field_id:profile.field_id,actor_id:'fdw_'+subject,mapping_version:'fdw-local-mapping-v1',action:'READ_FIELD_GEOMETRY',valid_until_ms:Date.parse(until)};
const source={scope,approval_ref:'thermal-fixture',history_semantics:'FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F',available_at:'2026-05-03T23:00:00.000Z',valid_until:until,local_time_zone:'UTC',history_ref:{source_ref:'fixture-temp',source_sha256:'sha256:'+'b'.repeat(64)},days:[{local_date:'2026-05-02',coverage:'COMPLETE',max_temp_f:70,min_temp_f:50}]};
const raw=Buffer.from(JSON.stringify(source)),context_sha256=createHash('sha256').update(raw).digest('hex');
const row={scope,mode:'TEST_ONLY',actor_id:auth.actor_id,mapping_version:auth.mapping_version,approval_ref:source.approval_ref,context_sha256,valid_from:'2026-05-03T23:00:00.000Z',valid_until:until};
const provision=options=>createCustomerAdmittedThermalHistoryV1({testOnly:true,subject,readPolicy:()=>policy,readAdmissions:()=>[row],readContext:()=>raw,assertAuthority:()=>true,assertCurrentAdmission:()=>true,clock:()=>NOW,...options});

test('fixed admitted reader verifies retained bytes and exact scope; no inputs are fabricated',async()=>{
 const port=provision();
 const read=await port.read(auth,scope);assert.equal(read.admitted_context_sha256,context_sha256);assert.deepEqual(read.days,source.days);
 assert.equal(port.assertCurrent(auth,scope,read),true);
 assert.equal(await port.read(auth,{...scope,season_id:'other'}),null);
 assert.equal(await port.read(auth,{...scope,boundary_sha256:'c'.repeat(64)}),null);
 assert.equal(port.assertCurrent(auth,scope,{...read,days:[]}),false);
 await assert.rejects(()=>provision({readContext:()=>Buffer.from('tampered')}).read(auth,scope),/CUSTOMER_THERMAL_SOURCE_NOT_CURRENT/);
 await assert.rejects(()=>provision({readAdmissions:()=>[row,row]}).read(auth,scope),/CUSTOMER_THERMAL_SOURCE_NOT_CURRENT/);
});
test('independent authority expiry, revoked source, async admission, wrong actor and invalid config fail closed',async()=>{
 for(const options of [{clock:()=>Date.parse(until)},{assertCurrentAdmission:()=>false},{assertCurrentAdmission:()=>Promise.resolve(true)},{assertCurrentAdmission:()=>Promise.reject(Error('async'))},{assertAuthority:()=>false}]){
  await assert.rejects(()=>provision(options).read(auth,scope),/CUSTOMER_THERMAL_SOURCE_NOT_CURRENT/);
 }
 await assert.rejects(()=>provision().read({...auth,actor_id:'foreign'},scope),/CUSTOMER_THERMAL_SOURCE_NOT_CURRENT/);
 const config={customerWorkspace:'TEST_ONLY',r2DecisionWorkbench:'TEST_ONLY',subject};
 const args={testOnly:true,config,profile,readConfig:()=>config,readPolicy:()=>policy,clock:()=>NOW};
 assert.equal(composeCustomerNativeReadPortsV1(args).seasonThermalHistory,undefined);
 const composed=composeCustomerNativeReadPortsV1({...args,sourceBindings:{thermal:{readAdmissions:()=>[row],readContext:()=>raw,assertAuthority:()=>true,assertCurrentAdmission:()=>true}}});
 assert.equal((await composed.seasonThermalHistory.read(auth,scope)).admitted_context_sha256,context_sha256);
});

// Independent source-original TEST_ONLY device evidence. This is not a GEOX
// receipt, current Manitoba physical operation or claim of real science.
import {projectExternalObservedManagerThermalSourceV1 as projectB,projectRetainedManagerThermalSourceV1 as projectLegacy} from '../../../apps/server/src/domain/program/manager_season_thermal_progress_v1.ts';
const bNow=Date.parse('2030-08-15T12:00:00.000Z'),bUntil='2030-08-15T13:00:00.000Z',bScope={...scope,program_id:'plan-B'},bPolicy={...policy,expires_at:bUntil},bAuth={...auth,valid_until_ms:Date.parse(bUntil)},bFlags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,native_receipt:false};
const bStart='2030-04-15',bAvail='2030-08-15T11:00:00.000Z';
const bDays=Array.from({length:(Date.parse('2030-08-15')-Date.parse(bStart))/86400000},(_,i)=>({local_date:new Date(Date.parse(bStart)+i*86400000).toISOString().slice(0,10),coverage:'COMPLETE',max_temp_f:80,min_temp_f:60}));
const bRef=(name,value)=>({source_ref:name,source_sha256:'sha256:'+createHash('sha256').update(Buffer.from(JSON.stringify(value))).digest('hex')});
const common={semantics:'EXTERNAL_OBSERVED',source_data_class:'VIRTUAL_EXTERNAL_DEVICE_TEST_ONLY',scope:bScope,crop_code:'CORN',cultivar_id:'test-cultivar',region_id:'TEST_ONLY-CA-MB-WORLD',local_time_zone:'America/Winnipeg',source_lane:'SIMULATED_DEV_ONLY',...bFlags};
const event={...common,schema:'geox.virtual-external-sowing-event.v1',provider_id:'virtual-seeder',source_approval_ref:'external-sow-permit',event_id:'virtual-observed-sow-event',operation_kind:'SOWING',result_status:'COMPLETED',coverage_semantics:'VIRTUAL_DEVICE_OBSERVED_CURRENT_BOUNDARY_COMPLETION',event_time_semantics:'SIMULATED_MODEL_LOGICAL_TIME_NOT_ACTUAL_FIELD_TIME',execution_start:'2030-04-15T15:00:00.000Z',execution_end:'2030-04-15T16:00:00.000Z',observed_at:'2030-08-14T23:00:00.000Z',available_at:'2030-08-14T23:01:00.000Z'};
const archive={...common,schema:'geox.virtual-external-daily-extrema.v1',provider_id:'virtual-weather-archive',source_approval_ref:'external-archive-permit',sowing_event_id:event.event_id,history_semantics:'FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F',days:bDays,observed_at:'2030-08-15T10:58:00.000Z',available_at:'2030-08-15T10:59:00.000Z'};
function bFixture({eventPatch={},archivePatch={},admissionPatch={},sourcePatch={},rowPatch={},options={}}={}){
 const e={...event,...eventPatch},d={...archive,...archivePatch},observation_ref=bRef('independent-event-original',e),archive_ref=bRef('independent-archive-original',d);
 const admission={schema:'geox.external-observed-sowing-admission.v1',semantics:'EXTERNAL_OBSERVED',source_data_class:common.source_data_class,scope:bScope,provider_id:event.provider_id,source_approval_ref:event.source_approval_ref,archive_provider_id:archive.provider_id,archive_approval_ref:archive.source_approval_ref,observation_ref,archive_ref,valid_from:'2030-08-15T10:59:00.000Z',valid_until:bUntil,...bFlags,...admissionPatch};
 const s={...source,scope,approval_ref:'thermal-B-fixture',available_at:bAvail,valid_until:bUntil,local_time_zone:common.local_time_zone,history_ref:archive_ref,days:d.days,external_observed_sowing_admission:admission,cultivar_stage_policy:{cultivar_id:common.cultivar_id,policy:{maturity_gdu:1600,conservative_r5_reference_min_remaining_gdu:200},...bRef('test-only-policy',{synthetic:true})},stage_qualification:{semantics:'EXACT_FIELD_REGION_CULTIVAR_THERMAL_POLICY',zone_id:'test-zone',region_id:common.region_id,crop_code:common.crop_code,cultivar_id:common.cultivar_id,boundary_sha256:scope.boundary_sha256,method_id:'CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1',stage_system:'CORN_RESIDUAL_TO_MATURITY_MODEL_V1',region_ref:bRef('test-region',{synthetic:true}),cultivar_identity_ref:bRef('test-identity',{synthetic:true}),method_ref:bRef('test-method',{synthetic:true}),uncertainty_ref:bRef('test-uncertainty',{synthetic:true}),available_at:bAvail,valid_from:bAvail,valid_until:bUntil},...sourcePatch};
 const bytes=Buffer.from(JSON.stringify(s)),context_sha256=createHash('sha256').update(bytes).digest('hex'),r={...row,scope,actor_id:bAuth.actor_id,approval_ref:s.approval_ref,context_sha256,valid_from:bAvail,valid_until:bUntil,...rowPatch};
 const retainedBytes=new Map([[context_sha256,bytes],[observation_ref.source_sha256.slice(7),Buffer.from(JSON.stringify(e))],[archive_ref.source_sha256.slice(7),Buffer.from(JSON.stringify(d))]]);
 let lease=true,reads=0;const cfg={testOnly:true,subject,readPolicy:()=>bPolicy,readAdmissions:()=>[r],readContext:h=>{reads++;return retainedBytes.get(h);},assertAuthority:()=>true,assertCurrentAdmission:()=>lease,clock:()=>bNow,
  // Trusted provider/owner binding is a separate explicit seam, not the
  // decoded source's self-declared authenticity.
  assertExternalObservedSowingCurrent:(a,sc,p,ev,ar)=>lease&&a.actor_id===bAuth.actor_id&&sc.program_fact_id===scope.program_fact_id&&p.scope.program_id===bScope.program_id&&ev.provider_id===event.provider_id&&ar.provider_id===archive.provider_id&&ev.source_approval_ref===event.source_approval_ref&&ar.source_approval_ref===archive.source_approval_ref,...options};
 return {cfg,reader:createCustomerAdmittedThermalHistoryV1(cfg),retainedBytes,revoke(){lease=false;},reads:()=>reads,observation_ref,archive_ref};
}
const bInput={scope,crop_code:'CORN',cultivar_id:'test-cultivar',season_start:bStart,season_end:'2030-10-31',manager_sowing:null,as_of:new Date(bNow).toISOString()};
test('B independent EXTERNAL_OBSERVED virtual device RESULT and daily archive use exact original bytes; no GEOX work receipt',async()=>{
 const f=bFixture(),got=await f.reader.read(bAuth,scope);assert(got);assert(f.reads()>=3);assert.equal(f.reader.assertCurrent(bAuth,scope,got),true);
 const r=projectB({...bInput,source:got});assert.equal(r.status,'THERMAL_REFERENCE_ONLY');assert.equal(r.sowing_semantics,'EXTERNAL_OBSERVED_MODEL_SOWING_TEST_ONLY');assert.equal(r.external_observed_sowing_reference.native_receipt,false);assert.equal(r.external_observed_sowing_reference.actual_sowing_established,false);assert.equal(r.stage_authority.resolved_biological_stage,'R6_OR_LATER_MODEL_ESTIMATE');assert.equal(r.stage_authority.observed_biological_stage_claimed,false);assert.equal(r.science_authority,false);assert.equal(r.action_authority,false);assert.equal(r.production_eligible,false);assert.equal(r.bounds.expected_day_count,122);
 assert.equal(projectB({...bInput,source:{...got,external_observed_sowing:undefined}}).status,'NOT_EVALUATED');
 assert.equal(projectB({...bInput,source:got,manager_sowing:{earliest_date:'2030-04-16',latest_date:'2030-04-16'}}).reason_code,'ACTUAL_SOWING_SOURCE_CONFLICT');
 assert.equal(projectB({...bInput,source:got,cultivar_id:'other'}).status,'NOT_EVALUATED');
 assert.equal(projectB({...bInput,source:got,season_start:'2030-04-16'}).status,'NOT_EVALUATED');
 assert.equal(projectB({...bInput,source:{...got,days:got.days.slice(1)}}).status,'NOT_EVALUATED');
 const noPolicy=projectB({...bInput,source:{...got,cultivar_stage_policy:undefined,stage_qualification:undefined}});assert.equal(noPolicy.stage,null);assert.equal(noPolicy.stage_authority,null);
 f.revoke();await assert.rejects(()=>f.reader.read(bAuth,scope),/CUSTOMER_THERMAL_SOURCE_NOT_CURRENT/);
 console.log('EXTERNAL_OBSERVED_B_PROOF',JSON.stringify({test_only:true,source_data_class:got.external_observed_sowing.source_data_class,event:got.external_observed_sowing.event_id,proof_sha256:got.external_observed_sowing.proof_sha256,original_sha256:got.external_observed_sowing.observation_ref.source_sha256,archive_sha256:got.external_observed_sowing.archive_ref.source_sha256,days:r.bounds.expected_day_count,lower_gdu:r.bounds.lower_gdu,upper_gdu:r.bounds.upper_gdu,stage:r.stage_authority.resolved_biological_stage,native_receipt:false,actual_sowing_established:false,physical_execution:false,scientific_qualification:'NOT_ESTABLISHED'}));
});
test('B external observed proof holds on source tamper, planned/unknown/foreign events, partial archives, missing or revoked independent authorization',async()=>{
 for(const arg of [
  {eventPatch:{result_status:'PLANNED'}},{eventPatch:{result_status:'UNKNOWN'}},{eventPatch:{operation_kind:'HARVEST'}},{eventPatch:{coverage_semantics:'PARTIAL'}},{eventPatch:{source_data_class:'RETAINED_REAL_FIELD_OPERATION'}},{eventPatch:{scope:{...bScope,boundary_sha256:'f'.repeat(64)}}},{eventPatch:{scope:{...bScope,season_id:'foreign'}}},{eventPatch:{native_receipt:true}},{eventPatch:{execution_end:'2030-08-16T00:00:00.000Z'}},{eventPatch:{observed_at:'2030-08-16T00:00:00.000Z'}},{archivePatch:{scope:{...bScope,program_id:'foreign'}}},{archivePatch:{cultivar_id:'other'}},{archivePatch:{days:bDays.slice(1)}},{archivePatch:{days:[...bDays,{...bDays.at(-1),local_date:'2030-08-15'}]}},{archivePatch:{available_at:'2030-08-14T22:00:00.000Z'}},{archivePatch:{source_approval_ref:event.source_approval_ref}},{admissionPatch:{valid_until:'2030-08-15T12:00:00.000Z'}},{sourcePatch:{actual_sowing:{earliest_date:bStart,latest_date:bStart}}},{sourcePatch:{external_observed_sowing:{semantics:'EXTERNAL_OBSERVED'}}},{options:{assertExternalObservedSowingCurrent:undefined}},{options:{assertExternalObservedSowingCurrent:()=>false}},{options:{assertExternalObservedSowingCurrent:()=>Promise.resolve(true)}}
 ])await assert.rejects(()=>bFixture(arg).reader.read(bAuth,scope),/CUSTOMER_THERMAL_SOURCE_NOT_CURRENT/);
 const f=bFixture();f.retainedBytes.set(f.observation_ref.source_sha256.slice(7),Buffer.from('tampered'));await assert.rejects(()=>f.reader.read(bAuth,scope),/CUSTOMER_THERMAL_SOURCE_NOT_CURRENT/);
 const g=bFixture();g.retainedBytes.delete(g.archive_ref.source_sha256.slice(7));await assert.rejects(()=>g.reader.read(bAuth,scope),/CUSTOMER_THERMAL_SOURCE_NOT_CURRENT/);
 const legacy=await provision().read(auth,scope);assert.equal(projectB({...bInput,source:legacy}).status,'NOT_EVALUATED');
});
