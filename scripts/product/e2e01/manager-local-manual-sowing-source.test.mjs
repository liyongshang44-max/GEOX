import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {readFile} from 'node:fs/promises';
import {registerManagerAutonomousProductTrialV1} from '../../../apps/server/src/routes/manager_autonomous_product_trial_v1.ts';
import {registerManagerDecisionWorkbenchV1} from '../../../apps/server/src/routes/manager_decision_workbench_v1.ts';
import {registerManagerProductionInputsV1} from '../../../apps/server/src/routes/manager_production_inputs_v1.ts';
import {prepareManagerLocalIsolatedAutonomyV1} from './manager-local-isolated-autonomy.mjs';
import {composeLocalCustomerAutonomousTrialV1} from './manager-local-customer-host.mjs';
import {validateIsolatedObservationAdmissionV1} from './manager-local-observation-source.mjs';
import {customerWorkspaceProfile} from './contract.mjs';
import {d40ManualSowingOwnerAdmission} from '../../../apps/server/test/manager_local_manual_sowing_admission_fixture.mjs';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE,iso=x=>new Date(x).toISOString(),delay=ms=>new Promise(ok=>setTimeout(ok,ms));
test('original owner parser distinguishes independent manual source and resources from observation-only permission',()=>{
 const a=d40ManualSowingOwnerAdmission(),v=a.observation_reference;
 assert(validateIsolatedObservationAdmissionV1(v,a.approval_ref));
 for(const mutate of [m=>({...m,physical_execution:true}),m=>({...m,science_approval_ref:m.human.approval_ref}),m=>({...m,current_environment:{...m.current_environment,current_available_at_ms:v.source.world.forecast.start_at_ms-1}}),m=>({...m,human:{...m.human,throughput_seeds_per_hour:0}}),m=>({...m,material:{...m.material,available_seeds:-1}}),m=>({...m,seed_quality:{...m.seed_quality,original_sha256:'bad'}})]){
  assert(!validateIsolatedObservationAdmissionV1({...v,manual_sowing:mutate(v.manual_sowing)},a.approval_ref));
 }
 assert(validateIsolatedObservationAdmissionV1({...v,manual_sowing:{...v.manual_sowing,current_environment:null}},a.approval_ref));
 assert(validateIsolatedObservationAdmissionV1({...v,manual_sowing:{...v.manual_sowing,material:null}},a.approval_ref));
});
test('actual original normal customer runtime composition: future arrangement, missing current source HOLD, independent current source release and one precise human declaration', {skip:!pg,timeout:110000}, async t=>{
 const {PGlite}=await import(pg),db=new PGlite(),app=Fastify();let host;
 t.after(async()=>{await app.close();await host?.close();await db.close();});
 await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint);CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,crop text,start_date date,end_date date,status text,updated_ts_ms bigint);");
 let queue=Promise.resolve();const query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};},pool={query,connect:async()=>{const before=queue;let release;queue=new Promise(ok=>release=ok);await before;return {query,release};}};
 // Small independent modeled plot (0.01 ha), separate from the 1ha ordinary
 // browser acceptance. No known quantity provided to FOP. Model work capacity
 // is unchanged; elapsed wall time is not accelerated.
 const owned=d40ManualSowingOwnerAdmission({lead_ms:18000,window_ms:70000,duration_ms:30000,current_available_delay_ms:4000}),subject='cccccccc-cccc-cccc-cccc-cccccccccccc',owner={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:owned.farm_name,revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:owned.approval_ref,expires_at:owned.expires_at,field_grants:['READ_FIELD_GEOMETRY','UPDATE_FIELD','CREATE_PLANNED_SEASON','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS','READ_FIELD_WORK_RECORD','WRITE_FIELD_WORK_RECORD']};
 const profile=customerWorkspaceProfile(owner,subject),fields={...profile.scope,field_id:profile.field_id},scope={...fields,season_id:'s',program_id:'program',program_fact_id:'p1'},actor_id='fdw_'+subject;
 const day=iso(Date.now()).slice(0,10),prior=iso(Date.now()-86400000).slice(0,10),later=iso(Date.now()+30*86400000).slice(0,10);
 await query('INSERT INTO public.field_index_v1 VALUES ($1,$2,$3,$4)',[fields.tenant_id,fields.project_id,fields.group_id,fields.field_id]);await query("INSERT INTO public.field_season_index_v1 VALUES($1,$2,'s','CORN',$3,$4,'PLANNED',$5)",[fields.tenant_id,fields.field_id,prior,later,Date.now()]);
 const p={...fields,season_id:'s',program_id:'program',status:'DRAFT',crop_code:'CORN',created_ts:Date.now(),updated_ts:Date.now(),goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},targets:{planned_area_ha:.01,yield_target_basis:{product_type:'GRAIN_MAIZE',moisture_pct:15,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'},yield_kg_per_ha:10000,seasonal_irrigation_mm:0},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null};
 await query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',['p1',iso(Date.now()),'manager/field-program/v1',JSON.stringify({type:'field_program_v1',payload:p})]);
 const a={...fields,actor_id,credential_ref:'manager-credential',mapping_version:'map',grant_source_ref:{issuer:'owner',id:'manager-field-work',version:'1'},valid_until_ms:Date.parse(owned.expires_at)};
 let admitted=true;const managerAuth={authorize:async(token,field,action)=>{assert.equal(field,fields.field_id);return {...a,action};},assertCurrent(){}},readPolicy=()=>admitted?owner:{...owner,status:'REVOKED'},readAdmission=()=>admitted?owned:null;
 const original=await readFile(new URL('../../../apps/server/test/fixtures/TEST_ONLY-MAIZE-FAO-PHONE.jpg',import.meta.url)),seed={crop_code:'CORN',variety_name:'TEST-CORN-FAO',supplier:'Seed Example',lot_code:'TEST-FAO-220',label_version:'DEMO-V1',maturity_system:'FAO',maturity_value:'220',provenance:{source_kind:'RETAINED_ORIGINAL',source_ref:'seed-photo-test',source_date:day},original:{name:'TEST_ONLY-MAIZE-FAO-PHONE.jpg',media_type:'image/jpeg',base64:original.toString('base64')}};
 registerManagerProductionInputsV1(app,pool,managerAuth);
 host=prepareManagerLocalIsolatedAutonomyV1({pool,profile,readPolicy,readAdmission});const composition=composeLocalCustomerAutonomousTrialV1({customer:profile,pool,readPolicy,referenceRuntime:host.referenceRuntime});
 registerManagerAutonomousProductTrialV1(app,pool,managerAuth,composition);registerManagerDecisionWorkbenchV1(app,pool,managerAuth,host.productPorts.r2BasisSources);
 const headers={authorization:'Bearer manager'},uri='/api/v1/manager/fields/'+fields.field_id+'/programs/program',trialUri=uri+'/autonomous-trial',get=async(path)=>(await app.inject({method:'GET',url:path,headers})),post=(path,payload)=>app.inject({method:'POST',url:path,headers,payload});
 const sr=await post('/api/v1/manager/fields/'+fields.field_id+'/seasons/s/production-inputs',{request_id:'seed-save',expected_fact_id:null,correction_reason:null,arable:null,seed,water:null});assert.equal(sr.statusCode,200,sr.body);
 const started=await post(trialUri,{action:'START',program_fact_id:'p1',confirm_simulation:true});assert.equal(started.statusCode,200,started.body);assert.equal(started.json().item.state,'RUNNING');
 const f=owned.observation_reference.source.world.forecast,world=owned.observation_reference.manual_sowing;
 const workRows=async()=>{const q=await get(uri+'/production-measures');assert.equal(q.statusCode,200,q.body);return q.json().item;};
 const until=async(fn,end,reason)=>{while(Date.now()<end){const r=await fn();if(r)return r;await delay(400);}throw Error(reason+" CHECKPOINT "+JSON.stringify(await checkpoint())+" TRIAL "+JSON.stringify((await get(trialUri)).json().item));};
 const checkpoint=async()=>{const rows=(await query("SELECT record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,kind}'='CHECKPOINT' ORDER BY (record_json#>>'{payload,body,event,revision}')::int DESC LIMIT 1")).rows;return rows[0]?.record_json?.payload?.body?.event?.checkpoint;};
 const before=await until(async()=>{const cp=await checkpoint();return cp?.draft_result?.retained_sowing_arrangement?cp:null;},f.start_at_ms-1500,'D40_NO_ORIGINAL_FUTURE_BASIS');assert.equal(before.draft_result.work_ids.length,0);assert.equal((await workRows()).length,0);
 await delay(Math.max(0,f.start_at_ms-Date.now())+200);
 const blocked=await until(async()=>{const cp=await checkpoint();return cp?.checked_at_ms>=f.start_at_ms&&cp.draft_result?.holds?.some(h=>h.reason==='MANUAL_REQUEST_CURRENT_OBSERVATION_NOT_ESTABLISHED')?cp:null;},world.current_environment.current_available_at_ms,'D40_NO_HOLD_WITHOUT_CURRENT_SOURCE');assert.equal(blocked.draft_result.work_ids.length,0);
 const w=await until(async()=>{const rows=await workRows();return rows.find(r=>r.draft?.autonomous_creation?.manual_request?.release);},f.start_at_ms+world.human.duration_ms-10000,'D40_NO_RELEASE_FROM_CURRENT_MODEL');const origin=w.draft.autonomous_creation,m=origin.manual_request;assert.equal(w.draft.action_authority,false);assert.equal(m.release.semantics,'CURRENT_OBSERVED_TEST_ONLY');assert.equal(origin.program_fact_id,'p1');assert.equal((await workRows()).length,1);
 const exactWait=Math.ceil(m.requested_quantity/world.human.throughput_seeds_per_hour*3600000);await delay(Math.max(0,m.release.released_at_ms+exactWait-Date.now())+100);
 const reviewUri=uri+'/production-measures/'+w.fact_id+'/review',review=await get(reviewUri);assert.equal(review.statusCode,200,review.body);assert.equal(review.json().item.editable,true);
 const actual=iso(Date.now()),report={request_id:'manual-report',expected_event_id:null,note:'TEST_ONLY independent model human declaration, no physical effect',action:'COMPLETE',actual_on:actual.slice(0,10),manual_execution_evidence:{actual_quantity:m.requested_quantity,quantity_unit:'SEEDS',evidence_ref:'TEST_ONLY-modeled-human-observed-record',completed_at:actual}};
 assert(Date.parse(actual)<origin.conditional_window.end_ms);assert(Date.parse(actual)>=m.release.released_at_ms+exactWait);
 const invalid=await post(reviewUri,{...report,request_id:'before-release',manual_execution_evidence:{...report.manual_execution_evidence,completed_at:iso(m.release.released_at_ms-1)}});assert.equal(invalid.statusCode,409,invalid.body);
 const feedback=await post(reviewUri,report);assert.equal(feedback.statusCode,200,feedback.body);
 const after=await get(reviewUri);assert.equal(after.json().item.state.status,'COMPLETED_REPORTED');assert.equal(after.json().item.actual_consumption,null);assert.equal(after.json().item.actual_operating_result,null);
 const held=await until(async()=>{const cp=await checkpoint();return cp?.draft_result?.holds?.some(h=>h.reason==='MANUAL_REQUEST_COMPLETION_REPORTED_EFFECT_UNVERIFIED')?cp:null;},origin.conditional_window.end_ms,'D40_NO_EFFECT_UNVERIFIED_RECHECK');assert.equal((await workRows()).length,1);
 const stopped=await post(trialUri,{action:'STOP',program_fact_id:'p1'});assert.equal(stopped.statusCode,200,stopped.body);admitted=false;
 const counts=(await query("SELECT source,count(*)::int n FROM public.facts GROUP BY source")).rows;
 assert.equal(counts.some(r=>r.source.includes('operating')||r.source.includes('dispatch')||r.source.includes('telemetry')),false);
 console.log('PASS_D40_FOCUSED_NORMAL_MANUAL_RUNTIME',JSON.stringify({quantity:m.requested_quantity,elapsed_modeled_human_wait_ms:exactWait,actual_effect:null,checkpoint_revision:held.revision,source_rows:counts.find(r=>r.source==='test-only/independent-manual-sowing-world/v1')?.n,action_authority:false,test_only:true}));
});
