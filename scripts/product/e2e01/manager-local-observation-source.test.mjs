import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {readFile} from 'node:fs/promises';
import {createManagerReferenceOnlyProductTrialCompositionV1} from '../../../apps/server/src/modules/product/manager_reference_only_product_trial_composition_v1.ts';
import {createManagerAutonomousNativeReaderV1} from '../../../apps/server/src/services/manager_autonomous_native_reader_v1.ts';
import {readManagerSeasonProductionInputsV1,registerManagerProductionInputsV1} from '../../../apps/server/src/routes/manager_production_inputs_v1.ts';
import {registerManagerFieldWorkRecordsV1} from '../../../apps/server/src/routes/manager_field_work_records_v1.ts';
import {signedRetainedReader} from './manager-local-isolated-autonomy.mjs';
import {prepareManagerLocalObservationSourceV1,validateIsolatedObservationAdmissionV1} from './manager-local-observation-source.mjs';
import {projectGeoxProductionEvidenceV1} from '../../../apps/server/src/domain/agronomy/production-evidence-v1.mjs';
import {readCurrentManagerProgramV1} from '../../../apps/server/src/domain/program/manager_field_program_v1.ts';
import {customerWorkspaceProfile} from './contract.mjs';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const iso=x=>new Date(x).toISOString();
test('normal reference composition consumes retained independent modeled source and actual native seed/Basis; one human declaration does not cure the scientific gap', {skip:!pg,timeout:60000}, async t=>{
 const {PGlite}=await import(pg),db=new PGlite(),app=Fastify();let adapter,prepared,signedSource;
 t.after(async()=>{await prepared?.close();await app.close();await db.close();});
 await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint);CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,crop text,start_date date,end_date date,status text,updated_ts_ms bigint);");
 let queue=Promise.resolve();
 const query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={query,connect:async()=>{const before=queue;let release;queue=new Promise(ok=>release=ok);await before;return {query,release};}};
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',owner={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'TEST_ONLY reference observation',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'TEST_ONLY-owner',expires_at:iso(Date.now()+180000),field_grants:['READ_FIELD_GEOMETRY','UPDATE_FIELD','CREATE_PLANNED_SEASON','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS','READ_FIELD_WORK_RECORD','WRITE_FIELD_WORK_RECORD']};
 const profile=customerWorkspaceProfile(owner,subject),fields={...profile.scope,field_id:profile.field_id},scope={...fields,season_id:'s',program_id:'program',program_fact_id:'p1'},actor_id='fdw_'+subject;
 const day=iso(Date.now()).slice(0,10),prior=iso(Date.now()-86400000).slice(0,10),later=iso(Date.now()+30*86400000).slice(0,10);
 await query('INSERT INTO public.field_index_v1 VALUES ($1,$2,$3,$4)',[fields.tenant_id,fields.project_id,fields.group_id,fields.field_id]);
 await query("INSERT INTO public.field_season_index_v1 VALUES($1,$2,'s','CORN',$3,$4,'PLANNED',$5)",[fields.tenant_id,fields.field_id,prior,later,Date.now()]);
 const p={...fields,season_id:'s',program_id:'program',status:'DRAFT',crop_code:'CORN',created_ts:Date.now(),updated_ts:Date.now(),goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},targets:{planned_area_ha:1,yield_target_basis:{product_type:'GRAIN_MAIZE',moisture_pct:15,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'},yield_kg_per_ha:10000,seasonal_irrigation_mm:0}};
 await query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',['p1',iso(Date.now()),'manager/field-program/v1',JSON.stringify({type:'field_program_v1',payload:p})]);
 const a={...fields,actor_id,credential_ref:'manager-credential',mapping_version:'map',grant_source_ref:{issuer:'owner',id:'manager-field-work',version:'1'},valid_until_ms:Date.now()+180000};
 const managerAuth={authorize:async(token,field,action)=>{assert.equal(field,fields.field_id);return {...a,action};},assertCurrent(){}};
 registerManagerProductionInputsV1(app,pool,managerAuth);
 registerManagerFieldWorkRecordsV1(app,pool,managerAuth,(a,q,tx)=>adapter?.observationCurrent(a,q,tx)??false);
 const original=await readFile(new URL('../../../apps/server/test/fixtures/TEST_ONLY-MAIZE-FAO-PHONE.jpg',import.meta.url));
 const seed={crop_code:'CORN',variety_name:'TEST-CORN-FAO',supplier:'TEST ONLY',lot_code:'LOT-SYNTHETIC',label_version:null,maturity_system:'FAO',maturity_value:'220',provenance:{source_kind:'RETAINED_ORIGINAL',source_ref:'seed-photo-test',source_date:day},original:{name:'TEST_ONLY-MAIZE-FAO-PHONE.jpg',media_type:'image/jpeg',base64:original.toString('base64')}};
 const sr=await app.inject({method:'POST',url:'/api/v1/manager/fields/'+fields.field_id+'/seasons/s/production-inputs',headers:{authorization:'Bearer manager'},payload:{request_id:'seed-save',expected_fact_id:null,correction_reason:null,arable:null,seed,water:null}});assert.equal(sr.statusCode,200,sr.body);
 const now=Date.now(),until=now+90000,restoredAt=now+12000,flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
 const observation={schema:'geox.local-owner-observation-reference.v1',status:'ACTIVE',approval_ref:'TEST_ONLY-observation',valid_until_ms:until,human_support:{method_ref:'TEST_ONLY-visual-seedbed-method',access_ref:'TEST_ONLY-human-access-permit',valid_until_ms:until},source:{approval_ref:'TEST_ONLY-independent-model-source',source_ref:'test:seedbed-world',version:'v1',valid_until_ms:until,world:{crop_code:'CORN',region:'NL',texture:'HEAVY_CLAY_LOAM',forecast:{start_at_ms:now+60000,end_at_ms:now+80000,depth_cm:3.5,soil_temperature_c:13,previous_soil_temperature_c:12,trafficable:true,moist_seed_zone:true,no_frost_risk:true,no_rain_access_risk:true},seedbed_observations:[{available_at_ms:now-100,seedbed_fine:null},{available_at_ms:restoredAt,seedbed_fine:true}]}},...flags};
 assert(validateIsolatedObservationAdmissionV1(observation,owner.approval_ref,now));assert(!validateIsolatedObservationAdmissionV1({...observation,approval_ref:owner.approval_ref},owner.approval_ref,now));
 let admitted=true;const readAdmission=()=>admitted?{observation_reference:observation}:null;
 const grant={purpose:'CURRENT_FIELD_PLAN_REFERENCE_ONLY_TEST_ONLY',status:'ACTIVE',mode:'TEST_ONLY',production_hold:true,physical_execution:false,action_authority:false,scope:fields,actor_id,owner_ref:owner.approval_ref,valid_until_ms:until,max_runtime_ms:90000,interval_ms:1000,continuous_reference:true,manual_work_request_approval_ref:observation.approval_ref};
 const composition=createManagerReferenceOnlyProductTrialCompositionV1({pool,mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,continuous_reference:true,readGrant:()=>admitted?grant:null,
  async prepareReader(consent,current){
   const signed=signedRetainedReader({pool,profile,consent,current,basis:{select:()=>null,retained:()=>[]},actor_id,source_ref:owner.approval_ref});
   signedSource=signed;adapter=await prepareManagerLocalObservationSourceV1({pool,profile,consent,current,readAdmission,signedReader:signed});
   signed.reader.planning={mode:'TEST_ONLY',readSimulatedResources:async()=>null};signed.reader.manualRequest=adapter.manualRequest;signed.reader.sources.readProductionScienceInputsInTransaction=adapter.readProductionScienceInputsInTransaction;
   return {reader:signed.reader,async close(){await adapter.close();signed.close();}};
  }});
 const resolved=composition.resolve(scope,actor_id);assert.equal(resolved.manual_work_request_approval_ref,observation.approval_ref);assert.equal(resolved.max_model_operations,0);
 const consent={scope,actor_id,owner_ref:owner.approval_ref,approval_ref:'TEST_ONLY-trial',created_at_ms:now,valid_until_ms:until,interval_ms:1000,max_model_operations:0,max_model_water_m3:0,reference_only:true,continuous_reference:true,manual_work_request_approval_ref:observation.approval_ref,...flags};
 await assert.rejects(composition.prepare({...consent,manual_work_request_approval_ref:undefined},()=>true),/CONSENT_DENIED/);
 prepared=await composition.prepare(consent,()=>true);
 const reader=createManagerAutonomousNativeReaderV1({...prepared.reader,environmentReference:'RETAINED_AND_SCIENCE_TEST_ONLY'});
 const s=await reader.readSnapshot(),plan=await reader.projectSeasonPlan(s,null);assert.equal(s.production_plan.sources.current_science_preview.results.sowing.status,'REFERENCE_CANDIDATE');assert.equal(s.production_plan.sources.current_science_preview.sowing_window_reference.sowing_readiness,'WAIT_OR_CHECK');
 const auth=signedSource.reader.authority,token=await signedSource.reader.getCredential(),bg=await auth.authorize(token,scope.field_id,'READ_DECISION_BASIS'),sg=await auth.authorize(token,scope.field_id,'READ_PRODUCTION_INPUTS');
 const readPinned=async()=>{
  const tx=await pool.connect();try{
   const item=await readManagerSeasonProductionInputsV1(tx,sg,scope.season_id),program=await readCurrentManagerProgramV1(tx,bg,scope.program_id),selection={seasonal_fact_id:item.current.fact_id,historical:[]};
   const cutoff=await adapter.readRetainedDecisionCutoff(tx,bg,program,selection);assert(cutoff&&Date.parse(cutoff)<=Date.now());assert.equal(await adapter.readRetainedDecisionCutoff(tx,bg,program,selection),cutoff);
   const evidence=projectGeoxProductionEvidenceV1({program,decision_cutoff:cutoff,mode:'CAPTURE',seasonal:{scope:fields,fact_id:item.current.fact_id,item},historical:[]});
   const captured=await adapter.readProductionScienceInputsInTransaction(tx,bg,program,evidence,null,'CAPTURE');assert(captured);assert.equal(captured.inputs.sowing.conditions[0].issued_at,cutoff);
   assert.equal(await adapter.readRetainedDecisionCutoff(tx,bg,program,{...selection,seasonal_fact_id:'foreign'}),null);
   return {program,evidence,captured};
  }finally{tx.release();}
 };
 const initialPinned=await readPinned();
 const r=await reader.materializeReferenceDrafts(s,plan);assert.equal(r.work_ids.length,1,JSON.stringify(r));
 const get=()=>app.inject({method:'GET',url:'/api/v1/manager/fields/'+fields.field_id+'/work-records',headers:{authorization:'Bearer manager'}});
 const view=(await get()).json().item.current[0];assert.equal(view.observation_status,'REQUEST_CURRENT');assert.equal(view.fact_id,r.work_ids[0]);
 const actual=iso(Date.now()),feedback={...view.intent,request_id:'observation-declaration',expected_fact_id:view.fact_id,correction_reason:'actual observation declaration',status:'COMPLETED',actual_on:actual.slice(0,10),result:'Seedbed observation',observation_declaration:{observed_at:actual,seedbed_fine:true,unit:'BOOLEAN',evidence_ref:'human-photo-reference'}};
 const report=await app.inject({method:'POST',url:'/api/v1/manager/fields/'+fields.field_id+'/work-records',headers:{authorization:'Bearer manager'},payload:feedback});assert.equal(report.statusCode,200,report.body);
 const s2=await reader.readSnapshot(),plan2=await reader.projectSeasonPlan(s2,plan);assert.equal(s2.production_plan.sources.current_science_preview.sowing_window_reference.sowing_readiness,'WAIT_OR_CHECK');assert.equal((await reader.materializeReferenceDrafts(s2,plan2)).holds[0].reason,'OBSERVATION_DECLARED_UNVERIFIED_RECHECK');
 // Wait for the independently admitted model source availability, not a
 // manager report-triggered synthetic value. Native reader reevaluates.
 await new Promise(ok=>setTimeout(ok,Math.max(0,restoredAt-Date.now())+1300));
 const s3=await reader.readSnapshot(),plan3=await reader.projectSeasonPlan(s3,plan2);assert.equal(s3.production_plan.sources.current_science_preview.sowing_window_reference.sowing_readiness,'CONDITIONAL_WINDOW_AVAILABLE');assert.equal((await reader.materializeReferenceDrafts(s3,plan3)).work_ids.length,0);
 assert.equal((await get()).json().item.current[0].observation_status,'MANAGER_DECLARED_UNVERIFIED');
 const newPinned=await readPinned();assert.notEqual(newPinned.captured.selection[2].ref,initialPinned.captured.selection[2].ref);
 const replayTx=await pool.connect();try{
  const {program,evidence,captured}=initialPinned;
  const reread=await adapter.readProductionScienceInputsInTransaction(replayTx,bg,program,evidence,null,'REPLAY',captured.selection);assert.deepEqual(reread.inputs,captured.inputs);assert.deepEqual(reread.selection,captured.selection);reread.assertCurrent();
  assert.equal(await adapter.readProductionScienceInputsInTransaction(replayTx,bg,program,evidence,null,'REPLAY',newPinned.captured.selection),null);
  const tampered=captured.selection.map((r,i)=>i===2?{...r,sha256:'0'.repeat(64)}:r);assert.equal(await adapter.readProductionScienceInputsInTransaction(replayTx,bg,program,evidence,null,'REPLAY',tampered),null);
 }finally{replayTx.release();}
 
 const counts=await query("SELECT source,count(*)::int n FROM public.facts GROUP BY source");
 assert.equal(counts.rows.find(x=>x.source==='test-only/independent-observation-reference/v1').n,2);assert.equal(counts.rows.find(x=>x.source==='manager/field-work-record/v1').n,2);
 assert.equal(counts.rows.some(x=>x.source.includes('operating')||x.source.includes('dispatch')||x.source.includes('telemetry')),false);
 admitted=false;assert.equal(await reader.grantCurrent(),false);
 const revokedTx=await pool.connect();try{assert.equal(await adapter.readProductionScienceInputsInTransaction(revokedTx,bg,initialPinned.program,initialPinned.evidence,null,'REPLAY',initialPinned.captured.selection),null);}finally{revokedTx.release();}
});

test('local immutable service assertion checks one same required-action provider boundary, fails closed at each current check',async()=>{
 const profile={tenantRef:{issuer:'isolated-test',id:'tenant1',version:'1'}};
 const scope={tenant_id:'tenant1',project_id:'project1',group_id:'group1',field_id:'field1',season_id:'season1',program_id:'program1',program_fact_id:'program-fact-1'};
 let calls=0,denyAt=Infinity;
 const signed=signedRetainedReader({pool:{},profile,consent:{scope,approval_ref:'test-trial',valid_until_ms:Date.now()+60000},current:()=>++calls<denyAt,basis:{select:()=>null,retained:()=>[]},actor_id:'owner-actor',source_ref:'source-owner'});
 const {authority,getCredential}=signed.reader,token=await getCredential();
 calls=0;assert.equal(await authority.grantCurrent(token),true);assert.equal(calls,4);
 for(const action of ['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS']){
  const grant=await authority.authorize(token,scope.field_id,action);authority.assertCurrent(grant,scope.field_id,action);
 }
 for(const n of [1,2,3,4]){calls=0;denyAt=n;assert.equal(await authority.grantCurrent(token),false);}
 calls=0;denyAt=Infinity;assert.equal(await authority.grantCurrent(token+'changed'),false);
 assert.equal(await authority.grantCurrent(token),true);signed.close();assert.equal(await authority.grantCurrent(token),false);
});
