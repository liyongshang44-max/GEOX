import {test} from 'node:test';
import assert from 'node:assert/strict';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {createManagerAutonomousServiceAuthorityV1} from '../src/auth/manager_autonomous_service_authority_v1.ts';
import {createManagerManualWorkRequestAuthorityV1,isIssuedManualWorkRequestLeaseV1} from '../src/auth/manager_autonomous_draft_authority_v1.ts';
import {validManualWorkQualificationV1,materializeManagerManualWorkRequestV1} from '../src/domain/program/manager_autonomous_reference_draft_writer_v1.ts';
import {savePreseasonSoilWorkV1,readPreseasonSoilWorkV1} from '../src/domain/program/preseason_soil_work_store_v1.ts';
import {validManualRequestFeedbackV1,reviewInputV1,listMeasureReviewsV1,saveMeasureReviewV1} from '../src/domain/program/manager_measure_review_v1.ts';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const fopLinkPg=process.env.GEOX_TEST_FOP_MANUAL_LINK_PG_URL;
test('independent test-only manual request requires exact qualifier, original note and manager declared review; no actual operation', {skip:!pg},async t=>{
 const {PGlite}=await import(pg),db=new PGlite();t.after(()=>db.close());
 await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);INSERT INTO public.field_index_v1 VALUES ('t','p','g','f');CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,status text);INSERT INTO public.field_season_index_v1 VALUES ('t','f','season','ACTIVE');");
 const c={query:async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};}};
 const a={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',actor_id:'manager'},scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'season',program_id:'program',program_fact_id:'p1'},scope6={...scope};delete scope6.program_fact_id;
 const now=Date.now(),until=now+60000,window={start_ms:now-1000,end_ms:now+30000},ref={issuer:'isolated-test',id:'tenant-identity',version:'1'},membership={issuer:ref.issuer,id:'service-membership',version:'1'};
 const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
 const d={purpose:'AUTONOMOUS_REFERENCE_READ_TEST_ONLY',status:'ACTIVE',test_only:true,production_hold:true,scope,owner_actor_id:a.actor_id,service_subject:'service-subject',service_issuer:ref.issuer,principal_kind:'SERVICE_ACCOUNT',canonical_tenant_ref:ref,membership_ref:membership,mapping_version:'map',approval_ref:'reader-approval',grant_source_ref:{issuer:'owner',id:'read',version:'1'},valid_until_ms:until,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS']};
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){assert.equal(token,'service-proof');return {issuer:ref.issuer,subject:d.service_subject,principal_kind:'SERVICE_ACCOUNT',canonical_tenant_ref:ref,membership_ref:membership,membership_status:'ACTIVE',mapping_version:d.mapping_version,credential_ref:'a'.repeat(64),valid_until:new Date(until).toISOString()};},authorize:x=>x,authorizeResource(){throw Error('NONE');},invalidate(){}};
 const readerAuthority=createManagerAutonomousServiceAuthorityV1({delegation:d,readCurrentDelegation:()=>d,identity,clock:()=>now});
 const permit={...d,...flags,purpose:'AUTONOMOUS_MANUAL_WORK_REQUEST_TEST_ONLY',approval_ref:'manual-approval',grant_source_ref:{issuer:'owner',id:'manual',version:'1'},max_drafts_per_revision:1,isolated_database_name:'template1',isolated_principal:'postgres',allowed_work:[{kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:10}]};delete permit.actions;
 let currentPermit=permit;const authority=createManagerManualWorkRequestAuthorityV1({mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,permit,readCurrentPermit:()=>currentPermit,readerAuthority,identity,clock:()=>now});
 const lease=await authority.authorize('service-proof',scope);assert(isIssuedManualWorkRequestLeaseV1(lease));assert(!isIssuedManualWorkRequestLeaseV1({...lease}));
 const measure={kind:'BASE_FERTILIZATION',area_ha:1,condition:'TEST_ONLY independent reference',product_label:'TEST N',product_rate_kg_per_ha:10};
 const plan={scope:scope6,program_fact_id:'p1',status:'REFERENCE_ARRANGEMENT',revision:1,semantic_sha256:'b'.repeat(64),source_science_sha256:'c'.repeat(64),resource_source_ref:'stock-source',resource_status:'SIMULATED_RESOURCE_REFERENCE_CURRENT',lines:[{candidate_id:'N_BASE_REFERENCE',measure,required_quantity:10,quantity_unit:'KG_PRODUCT',resource_available_quantity:20,shortfall_quantity:0,resource_ref:'stock',status:'CONDITIONAL_SCHEDULE_REFERENCE',proposed_window:window,action_authority:false}],...flags};
 const qb={scope,candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',qualification_ref:'qualification',source_ref:'independent-source',source_version:'v1',source_evidence_sha256:'d'.repeat(64),source_candidate_result_sha256:'c'.repeat(64),human_capability_ref:'independent-human-capability',human_capability_sha256:'e'.repeat(64),resource_source_ref:'stock-source',plan_semantic_sha256:plan.semantic_sha256,source_science_sha256:plan.source_science_sha256,owner_request_approval_ref:permit.approval_ref,quantity:10,quantity_unit:'KG_PRODUCT',window,valid_until_ms:until,qualification:'INDEPENDENT_TEST_ONLY_MANUAL_REQUEST_QUALIFICATION',real_method_qualification:false,...flags};
 const q={...qb,qualification_sha256:digest(qb)};assert(validManualWorkQualificationV1(q,plan,q.candidate_id,permit,now));assert(!validManualWorkQualificationV1(undefined,plan,q.candidate_id,permit,now));assert(!validManualWorkQualificationV1(q,{...plan,resource_status:'RESOURCE_UNKNOWN'},q.candidate_id,permit,now));assert(!validManualWorkQualificationV1(q,plan,q.candidate_id,{...permit,scope:{...scope,field_id:'foreign'}},now));assert(!validManualWorkQualificationV1(q,plan,q.candidate_id,permit,until));
 // Existing retained Basis/measure fixture intentionally NOT a real field
 // science qualification. The independent contract above gates this isolated API test.
 const fieldScope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f'};
 const p={fact_id:'p1',source:'manager/field-program/v1',payload:{...fieldScope,program_id:'program',season_id:'season',status:'DRAFT',targets:{planned_area_ha:1}}};
 const b={fact_id:'b1',snapshot:{scope:{...fieldScope,season_id:'season',zone_id:null}},basis:{program_id:'program',program_fact_id:'p1',status:'PARTIAL',authority_state:'TRACE_ONLY',test_only:true,action_authority:false,production_eligible:false,manager_production_evidence:{result:{program_fact_id:'p1',program_id:'program',season_id:'season',scope:fieldScope,scientific_qualification:'NOT_ESTABLISHED',action_authority:false,historical_records:[],input_sha256:'exact-input'}},manager_production_science:{selection:[{role:'fixture'}],result_sha256:'a'.repeat(64),result:{semantics:'SCIENCE_REFERENCE_CANDIDATES_NOT_EXECUTION',program_fact_id:'p1',production_evidence_sha256:'exact-input',action_authority:false,results:{nitrogen:{}},candidates:[{candidate_id:'N_BASE_REFERENCE',source:'nitrogen',source_result_sha256:'c'.repeat(64),measure,action_authority:false,details:{missing_inputs:[]}}]}}}};
 const readProgram=await readerAuthority.authorize('service-proof','f','READ_FIELD_PROGRAM'),readBasis=await readerAuthority.authorize('service-proof','f','READ_DECISION_BASIS');
 const noQualifier={lease,readProgram,readBasis,program:p,plan,candidate_id:q.candidate_id,config:{select:()=>null},selection:{},soilReader:{},check:()=>{},readCurrentQualification:async()=>[],clock:()=>now};
 const held=await materializeManagerManualWorkRequestV1(c,noQualifier);assert.equal(held.status,'HOLD');assert.equal(held.reason,'MANUAL_REQUEST_QUALIFICATION_NOT_CURRENT');assert.equal((await c.query('SELECT count(*)::int n FROM public.facts')).rows[0].n,0);
 await assert.rejects(materializeManagerManualWorkRequestV1(c,{...noQualifier,program:{...p,payload:{...p.payload,field_id:'foreign'}}}),/MANUAL_REQUEST_SCOPE_MISMATCH/);
 const origin={principal_kind:'SERVICE_ACCOUNT',service_subject:d.service_subject,service_issuer:d.service_issuer,delegation_ref:permit.grant_source_ref,approval_ref:permit.approval_ref,program_fact_id:'p1',basis_fact_id:'b1',candidate_id:q.candidate_id,plan_revision:1,plan_semantic_sha256:plan.semantic_sha256,source_science_sha256:plan.source_science_sha256,resource_source_ref:'stock-source',reference_status:'CONDITIONAL_SCHEDULE_REFERENCE',conditional_window:window,supersedes_work_id:null,manual_request:{semantics:'SYSTEM_REQUEST_FOR_HUMAN_EXECUTION_TEST_ONLY',qualification_ref:q.qualification_ref,qualification_sha256:q.qualification_sha256,human_capability_ref:q.human_capability_ref,source_ref:q.source_ref,requested_quantity:10,quantity_unit:'KG_PRODUCT',valid_until_ms:until,test_only:true,physical_execution:false,action_authority:false,real_method_qualification:false},...flags};
 const ports={exact:async()=>p,current:async()=>p,basis:async()=>b,check:()=>{},assertCurrentMeasure:async()=>{},assertManualRequestCurrent:async d=>{await lease.assertLive();assert(validManualWorkQualificationV1(q,plan,q.candidate_id,permit,now));assert.equal(d.autonomous_creation.manual_request.qualification_sha256,q.qualification_sha256);}};
 const intent={request_id:'manual-request-single',expected_program_fact_id:'p1',basis_fact_id:'b1',reason:'TEST_ONLY system request',responsible_party:null,production_measure_template:'BASE_FERTILIZATION',science_candidate_id:'N_BASE_REFERENCE'};
 await assert.rejects(savePreseasonSoilWorkV1(c,a,'program',intent,{...ports,assertManualRequestCurrent:undefined},'PRODUCTION',origin),/MANUAL_REQUEST_CURRENT_PERMIT_REQUIRED/);
 await assert.rejects(savePreseasonSoilWorkV1(c,a,'program',{...intent,manual_request:origin},ports,'PRODUCTION'),/WORK_INTENT_INVALID/);
 const saved=await savePreseasonSoilWorkV1(c,a,'program',intent,ports,'PRODUCTION',origin);assert.equal(saved.draft.need_source,'SYSTEM_MANUAL_WORK_REQUEST_TEST_ONLY');assert.equal(saved.draft.production_measure_summary.declared_quantity,10);assert.equal(saved.draft.action_authority,false);
 assert.equal((await savePreseasonSoilWorkV1(c,a,'program',intent,ports,'PRODUCTION',origin)).idempotent_replay,true);assert.equal((await readPreseasonSoilWorkV1(c,a,'program',ports,'PRODUCTION')).length,1);assert.equal((await readPreseasonSoilWorkV1(c,{...a,field_id:'foreign'},'program',ports,'PRODUCTION')).length,0);
 const report=reviewInputV1.parse({request_id:'report',expected_event_id:null,note:'manager report only',action:'COMPLETE',actual_on:new Date(now).toISOString().slice(0,10),manual_execution_evidence:{actual_quantity:9,quantity_unit:'KG_PRODUCT',evidence_ref:'operator declaration'}});
 assert(validManualRequestFeedbackV1(origin,report,now));assert(!validManualRequestFeedbackV1(undefined,report,now));assert(!validManualRequestFeedbackV1(origin,{...report,manual_execution_evidence:{...report.manual_execution_evidence,actual_quantity:11}},now));assert(!validManualRequestFeedbackV1(origin,report,until));
 const event=await saveMeasureReviewV1(c,a,'program',{work_id:saved.fact_id,season_id:'season',program_fact_id:'p1',basis_fact_id:'b1'},report,[],null,async()=>lease.assertLive());
 const read=(await listMeasureReviewsV1(c,a,'program')).get(saved.fact_id);assert.equal(read.state.status,'COMPLETED_REPORTED');assert.deepEqual(read.events[0],event);assert.equal(read.events[0].input.manual_execution_evidence.actual_quantity,9);
 currentPermit=null;await assert.rejects(lease.assertLive(),/DELEGATION_DENIED/);await assert.rejects(savePreseasonSoilWorkV1(c,a,'program',intent,ports,'PRODUCTION',origin),/DELEGATION_DENIED/);
 const counts=(await c.query("SELECT source,count(*)::int n FROM public.facts GROUP BY source")).rows;assert.equal(counts.reduce((n,r)=>n+r.n,0),2);assert.equal(counts.some(r=>r.source.includes('operating')||r.source.includes('dispatch')),false);
});

test('original normal FOP retains future reference then publishes only current observed sowing and records precise UTC declaration',{skip:!pg&&!fopLinkPg,timeout:120000},async t=>{
 const native=!!fopLinkPg;let nativePool=null,db;
 if(native){
  assert.equal(process.env.NODE_ENV,'test');assert.equal(process.env.GEOX_RUNTIME_ENV,'test');
  const u=new URL(fopLinkPg);assert.equal(u.hostname,'127.0.0.1');assert.equal(u.pathname,'/geox_fop_manual_link_test');assert.equal(u.username,'geox_fop_fixture');
  const {Pool}=await import('pg');nativePool=new Pool({connectionString:fopLinkPg,max:8});
  db={query:(...a)=>nativePool.query(...a),exec:s=>nativePool.query(s),close:()=>nativePool.end()};
 }else{const {PGlite}=await import(pg);db=new PGlite();}
 const {default:Fastify}=await import('fastify'),app=Fastify();
 const {readFile}=await import('node:fs/promises');
 const {registerManagerProductionInputsV1,readManagerSeasonProductionInputsV1}=await import('../src/routes/manager_production_inputs_v1.ts');
 const {createManagerAutonomousNativeReaderV1}=await import('../src/services/manager_autonomous_native_reader_v1.ts');
 const {createManagerAutonomousReferenceLoopV1}=await import('../src/services/manager_autonomous_reference_loop_v1.ts');
 const {createIsolatedAutonomousProductJournalV1}=await import('../src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts');
 const {createProductHostEpochV1}=await import('../src/services/manager_autonomous_product_host_epoch_v1.ts');
 const {projectGeoxProductionEvidenceV1}=await import('../src/domain/agronomy/production-evidence-v1.mjs');
 const {projectManagerCurrentModeledSowingReferenceV1}=await import('../src/domain/agronomy/manager-current-modeled-sowing-reference-v1.mjs');
 const {manualArrangementBasisIdV1,validCurrentModeledSowingReleaseV1}=await import('../src/domain/program/manager_autonomous_reference_draft_writer_v1.ts');
 const {manualModeledEffectFactIdV1}=await import('../src/domain/program/manager_manual_modeled_effect_v1.ts');
 const {registerManagerDecisionWorkbenchV1}=await import('../src/routes/manager_decision_workbench_v1.ts');
 t.after(async()=>{await app.close();await db.close();});
 await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint);CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,crop text,start_date date,end_date date,status text,updated_ts_ms bigint);");
 const query=async(sql,args)=>{const r=await db.query(sql,args);return native?r:{...r,rowCount:r.rows.length||r.affectedRows||0};};const pool=nativePool??{query,connect:async()=>({query,release(){}})};
 if(native){
  // Preprovision with the original setup routines, then remove schema CREATE
  // before the normal FOP runtime starts. The runtime actor is not a DB admin.
  const {registerHumanExecutorV1Routes}=await import('../src/routes/human_executors_v1.ts');
  const {ensureDerivedSensingStateProjectionV1}=await import('../src/services/derived_sensing_state_service_v1.ts');
  const {ensureFieldFertilityStateProjectionV1}=await import('../src/projections/field_fertility_state_v1.ts');
  for(const migration of ['2026_04_30_security_audit_event_v1.sql','2026_06_21_operation_plan_index_v1.sql'])await query(await readFile(new URL('../db/migrations/'+migration,import.meta.url),'utf8'));
  await ensureDerivedSensingStateProjectionV1(pool);await ensureFieldFertilityStateProjectionV1(pool);
  await query("CREATE SCHEMA IF NOT EXISTS geox_b3a_receipt_v1");
  const setupApp=Fastify();registerHumanExecutorV1Routes(setupApp,pool);
  const old=process.env.GEOX_TOKENS_JSON;
  process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens:[{token:'directory-setup-local',token_id:'directory-setup-id',actor_id:'directory-owner',tenant_id:'t',project_id:'p',group_id:'g',role:'admin',revoked:false,allowed_field_ids:['f'],scopes:['devices.write']}]});
  try{const r=await setupApp.inject({method:'POST',url:'/api/v1/human-executors',headers:{authorization:'Bearer directory-setup-local'},payload:{executor_id:'named-worker',display_name:'isolated test worker',status:'ACTIVE',capabilities:['SOWING']}});assert.equal(r.statusCode,200,r.body);}finally{await setupApp.close();if(old===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=old;}
  const bootstrap=new URL(process.env.GEOX_TEST_FOP_MANUAL_LINK_BOOTSTRAP_URL);assert.equal(bootstrap.hostname,'127.0.0.1');assert.equal(bootstrap.pathname,'/geox_fop_manual_link_test');assert.equal(bootstrap.username,'agent');assert.equal(bootstrap.port,new URL(fopLinkPg).port);
  const {Pool}=await import('pg'),setupPool=new Pool({connectionString:bootstrap.href});
  try{await setupPool.query('ALTER SCHEMA public OWNER TO agent; REVOKE CREATE ON SCHEMA public FROM PUBLIC,geox_fop_fixture; GRANT USAGE ON SCHEMA public TO geox_fop_fixture');}finally{await setupPool.end();}
  assert.equal((await query("SELECT pg_catalog.has_schema_privilege(current_user,'public','CREATE') AS can_create")).rows[0].can_create,false);
 }
 const iso=x=>new Date(x).toISOString(),seal=x=>({...x,content_sha256:digest(x)}),flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
 const fields={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f'},scope={...fields,season_id:'s',program_id:'program',program_fact_id:'p1'},scope6={...scope};delete scope6.program_fact_id;
 const actor_id='manager',start0=Date.now(),until=start0+85000,day=iso(start0).slice(0,10),periodStart=iso(start0-86400000).slice(0,10),periodEnd=iso(start0+30*86400000).slice(0,10);
 await query("INSERT INTO public.field_index_v1 VALUES ('t','p','g','f')");
 await query("INSERT INTO public.field_season_index_v1 VALUES ('t','f','s','CORN',$1,$2,'PLANNED',$3)",[periodStart,periodEnd,start0]);
 const payload={...fields,season_id:'s',program_id:'program',status:'DRAFT',crop_code:'CORN',created_ts:start0,updated_ts:start0,goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},targets:{planned_area_ha:1,yield_target_basis:{product_type:'GRAIN_MAIZE',moisture_pct:15,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'},yield_kg_per_ha:10000,seasonal_irrigation_mm:0}};
 await query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',['p1',iso(start0),'manager/field-program/v1',JSON.stringify({type:'field_program_v1',payload})]);
 const p={fact_id:'p1',source:'manager/field-program/v1',occurred_at:iso(start0),payload},a={...fields,actor_id,credential_ref:'manager-credential',mapping_version:'map',grant_source_ref:{issuer:'owner',id:'manager-field-work',version:'1'},valid_until_ms:until};
 const managerAuth={authorize:async(token,field,action)=>{assert.equal(field,fields.field_id);return {...a,action};},assertCurrent(){}};
 registerManagerProductionInputsV1(app,pool,managerAuth);
 const original=await readFile(new URL('./fixtures/TEST_ONLY-MAIZE-FAO-PHONE.jpg',import.meta.url));
 const seed={crop_code:'CORN',variety_name:'TEST-CORN-FAO',supplier:'TEST ONLY',lot_code:'LOT-SYNTHETIC',label_version:null,maturity_system:'FAO',maturity_value:'220',provenance:{source_kind:'RETAINED_ORIGINAL',source_ref:'seed-photo-test',source_date:day},original:{name:'TEST_ONLY-MAIZE-FAO-PHONE.jpg',media_type:'image/jpeg',base64:original.toString('base64')}};
 const sr=await app.inject({method:'POST',url:'/api/v1/manager/fields/f/seasons/s/production-inputs',headers:{authorization:'Bearer manager'},payload:{request_id:'seed-save',expected_fact_id:null,correction_reason:null,arable:null,seed,water:null}});assert.equal(sr.statusCode,200,sr.body);
 const approval_ref='trial-approval',manual='manual-current-work',owner_ref='owner-approval',consent={scope,actor_id,approval_ref,owner_ref,created_at_ms:start0,valid_until_ms:until,interval_ms:1000,reference_only:true,continuous_reference:true,manual_work_request_approval_ref:manual,max_model_water_m3:0,max_model_operations:0,...flags};
 const putConsent=async(event)=>{const body={consent,event,reason:event==='TERMINAL'?'AUTHORITY_REVOKED':null};await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([scope,approval_ref,event]),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...scope,approval_ref,event,body,body_sha256:digest(body)}})]);};
 await putConsent('CONSENT');const isoConfig={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true},epoch=createProductHostEpochV1({...isoConfig,pool,scope,actor_id,approval_ref,valid_until_ms:until,lease_duration_ms:60000,clock:Date.now});assert(await epoch.claim());
 let active=true;const identityRef={issuer:'isolated-test',id:'tenant-id',version:'1'},membership={issuer:identityRef.issuer,id:'service-member',version:'1'};
 const delegation={purpose:'AUTONOMOUS_REFERENCE_READ_TEST_ONLY',status:'ACTIVE',test_only:true,production_hold:true,scope,owner_actor_id:actor_id,service_subject:'service-subject',service_issuer:identityRef.issuer,principal_kind:'SERVICE_ACCOUNT',canonical_tenant_ref:identityRef,membership_ref:membership,mapping_version:'map',approval_ref,grant_source_ref:{issuer:'owner',id:'read',version:'1'},valid_until_ms:until,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){assert.equal(token,'service-proof');return {issuer:identityRef.issuer,subject:delegation.service_subject,principal_kind:'SERVICE_ACCOUNT',canonical_tenant_ref:identityRef,membership_ref:membership,membership_status:'ACTIVE',mapping_version:'map',credential_ref:'a'.repeat(64),valid_until:iso(until)};},authorize:x=>x,authorizeResource(){throw Error('DENIED');},invalidate(){}};
 const authority=createManagerAutonomousServiceAuthorityV1({delegation,readCurrentDelegation:()=>active?delegation:null,identity});
 const permit={...delegation,...flags,purpose:'AUTONOMOUS_MANUAL_WORK_REQUEST_TEST_ONLY',approval_ref:manual,grant_source_ref:{issuer:'owner',id:manual,version:'1'},max_drafts_per_revision:1,isolated_database_name:native?'geox_fop_manual_link_test':'template1',isolated_principal:native?'geox_fop_fixture':'postgres',allowed_work:[{kind:'SOWING',quantity_unit:'SEEDS',max_quantity:100000}]};delete permit.actions;
 const manualAuthority=createManagerManualWorkRequestAuthorityV1({mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,permit,readCurrentPermit:()=>active?permit:null,readerAuthority:authority,identity});
 const priorTime=Date.now(),start=priorTime+11500,end=start+30000,priorCutoff=iso(priorTime);
 const fact=(id,t,extra)=>seal({scope:fields,season_id:'s',program_id:'program',program_fact_id:'p1',fact_id:id,issued_at:iso(t),...extra});
 const site=fact('source-site',priorTime,{region:'NL',reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date:periodStart,season_end_date:periodEnd,texture:'HEAVY_CLAY_LOAM'});
 const vals={depth_cm:3.5,soil_temperature_c:13,previous_soil_temperature_c:12,seedbed_fine:true,trafficable:true,moist_seed_zone:true,no_frost_risk:true,no_rain_access_risk:true};
 const forecast=fact('source-forecast',priorTime,{...vals,evidence_kind:'ISOLATED_FIXTURE',start:iso(start),end:iso(end),valid_until:iso(end)});
 const retain=async(id,record)=>query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',[id,'test-only/independent-manual-source/v1',JSON.stringify({payload:record})]);
 await retain(site.fact_id,site);await retain(forecast.fact_id,forecast);
 const retainedSource=async(tx,id)=>{const rows=(await tx.query("SELECT record_json FROM public.facts WHERE fact_id=$1 AND source='test-only/independent-manual-source/v1'",[id])).rows;return rows.length===1?rows[0].record_json.payload:null;};
 const exactRead=async(tx,g,program,evidence,trace,mode,selected)=>{
  assert.equal(g.action,'READ_DECISION_BASIS');
  const records=[await retainedSource(tx,site.fact_id),await retainedSource(tx,forecast.fact_id)];
  if(!active||program.fact_id!=='p1'||evidence.decision_cutoff!==priorCutoff||digest(records)!==digest([site,forecast])||mode!=='REPLAY'&&Date.now()>=start)return null;
  const selection=[{role:'sowing.site',ref:site.fact_id,sha256:site.content_sha256},{role:'sowing.conditions.0',ref:forecast.fact_id,sha256:forecast.content_sha256}];
  if(mode==='REPLAY'&&digest(selection)!==digest(selected))return null;
  return {inputs:{sowing:{site,conditions:[forecast]}},selection,assertCurrent(){assert(active);if(mode!=='REPLAY')assert(Date.now()<start);}};
 };
 // Independent model material and human resource evidence is stable through
 // the arrangement; no manager inventory declaration or configured dose.
 const resource={scope:scope6,program_fact_id:'p1',source_ref:'retained-model-human-stock',observed_at_ms:priorTime,valid_until_ms:end,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:'SOWING_REFERENCE',resource_ref:'seed-stock',quantity_unit:'SEEDS',available_quantity:100000,duration_ms:30000,windows:[{start_ms:start,end_ms:end}]}]};
 await retain('human-stock-source',resource);
 let currentObserved=null,issued=null,cp=null,canRepeat=true,effectPermit=null,effectReadAllowed=false;
 const readRelease=async(tx,s,program)=>{
  if(!active||!currentObserved||Date.now()<start||Date.now()>=end||digest(s)!==digest(scope))return null;
  const row=(await tx.query("SELECT record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>'{payload,body,event,checkpoint,draft_result,retained_sowing_arrangement}' IS NOT NULL ORDER BY occurred_at DESC LIMIT 1")).rows[0]?.record_json?.payload;
  const prior=row?.body?.event?.checkpoint,storedId=prior?.draft_result?.retained_sowing_arrangement?.basis_fact_id;
  const retained=(await tx.query('SELECT record_json FROM public.facts WHERE fact_id=$1',[storedId])).rows[0]?.record_json?.basis;
  if(!prior||!retained||row.body_sha256!==digest(row.body))return null;
  const observed=await retainedSource(tx,'current-actual-model-observation');if(digest(observed)!==digest(currentObserved))return null;
  const item=await readManagerSeasonProductionInputsV1(tx,{...a,action:'READ_PRODUCTION_INPUTS'},'s');
  const evidence=projectGeoxProductionEvidenceV1({program,decision_cutoff:observed.cutoff,mode:'CAPTURE',seasonal:{scope:fields,fact_id:item.current.fact_id,item},historical:[]});
  const out=projectManagerCurrentModeledSowingReferenceV1({prior:{science:retained.manager_production_science.result,plan:prior.plan_review},program,evidence,site,seed_quality:observed.seed_quality,condition:observed.condition,wall_now_ms:Date.now(),assertPriorRetained:x=>digest(x)===digest({science:retained.manager_production_science.result,plan:prior.plan_review}),assertObservedCurrent:x=>active&&digest(x.condition)===digest(observed.condition)&&digest(x.seed_quality)===digest(observed.seed_quality)&&Date.now()<end});
  if(out.status!=='CURRENT_OBSERVED_REFERENCE_READY'){console.log('D40_CURRENT_MODEL_HOLD',out.reason);return null;}
  const rel={prior_plan:prior.plan_review,prior_basis_fact_id:storedId,prior_checkpoint_revision:prior.revision,trial_approval_ref:approval_ref,trial_valid_until_ms:until,reference:out.reference};assert(validCurrentModeledSowingReleaseV1(rel,rel.prior_plan,permit,Date.now()));return rel;
 };
 const readQualifications=async(s,plan,candidate,preview)=>{
  if(!canRepeat||!active||!preview.current_sowing_reference||preview.status!=='RETAINED_ARRANGEMENT_WITH_CURRENT_OBSERVED_REFERENCE_TEST_ONLY'||digest(s)!==digest(scope))return [];
  const l=plan.lines.find(x=>x.candidate_id===candidate),ref=preview.current_sowing_reference,m=await retainedSource({query},'human-stock-source');
  if(!l||digest(m)!==digest(resource)||l.required_quantity>100000||l.required_quantity>20000000*(end-Date.now())/3600000)return [];
  const b={scope,candidate_id:candidate,kind:'SOWING',qualification_ref:'current-qualification',source_ref:'current-actual-model-observation',source_version:'v1',source_evidence_sha256:ref.current_source_sha256,source_candidate_result_sha256:ref.original_candidate_result_sha256,human_capability_ref:'model-person-machine',human_capability_sha256:digest(m),resource_source_ref:m.source_ref,plan_semantic_sha256:plan.semantic_sha256,source_science_sha256:plan.source_science_sha256,owner_request_approval_ref:manual,quantity:l.required_quantity,quantity_unit:'SEEDS',window:l.proposed_window,valid_until_ms:end,current_sowing_reference_sha256:ref.reference_sha256,qualification:'INDEPENDENT_TEST_ONLY_MANUAL_REQUEST_QUALIFICATION',real_method_qualification:false,...flags};
  issued={...b,qualification_sha256:digest(b)};return [issued];
 };
 const sourceCfg={mode:'TEST_ONLY',retained_only:true,basis:{select:()=>null},readRetainedDecisionCutoff:async()=>active&&Date.now()<start?priorCutoff:null,readProductionScienceInputsInTransaction:exactRead,assertCurrent(){assert(active);return true;}};
 const readerConfig={pool,authority,getCredential:async()=>active?'service-proof':null,sources:sourceCfg,planning:{mode:'TEST_ONLY',readSimulatedResources:async()=>active?resource:null},manualRequest:{authority:manualAuthority,readCurrentQualifications:readQualifications,readCurrentSowingRelease:readRelease,manualWorkRequestCurrent:(_a,program,id,o)=>active&&canRepeat&&program.fact_id==='p1'&&id.startsWith('fop_measure_')&&o.manual_request.qualification_sha256===issued?.qualification_sha256&&Date.now()<end,effectVerification:{
  async readCurrentPermit(_tx,s,id){return active&&effectReadAllowed&&effectPermit&&digest(s)===digest(scope)&&id===effectPermit.work_id?effectPermit:null;},
  async assertCurrent(tx,permit,rows){if(!active||!effectReadAllowed||digest(permit)!==digest(effectPermit))return false;for(const r of rows){const v=(await tx.query('SELECT record_json FROM public.facts WHERE fact_id=$1',[manualModeledEffectFactIdV1(r)])).rows[0]?.record_json?.payload;if(digest(v)!==digest(r))return false;}return true;}
 }},environmentReference:'RETAINED_AND_SCIENCE_TEST_ONLY'};
 const reader=createManagerAutonomousNativeReaderV1(readerConfig);
 const j=createIsolatedAutonomousProductJournalV1({...isoConfig,pool,scope,actor_id,approval_ref,valid_until_ms:until,max_model_water_m3:0,max_model_operations:0,reference_only:true,continuous_reference:true,manual_work_request_approval_ref:manual,interval_ms:1000,scenario_not_before_ms:start0,require_product_consent_journal:true,host_epoch:epoch,grantCurrent:()=>active,clock:Date.now});
 const loop=createManagerAutonomousReferenceLoopV1({scope:scope6,approval_ref,valid_until_ms:until,interval_ms:1000,reference_only:true,continuous_reference:true,manual_work_request:true,test_only:true,production_hold:true},{clock:Date.now,grantCurrent:reader.grantCurrent,readSnapshot:reader.readSnapshot,projectSeasonPlan:reader.projectSeasonPlan,materializeReferenceDrafts:reader.materializeReferenceDrafts,readCheckpoint:async()=>cp,persist:async(expected,next)=>{await j.checkpoint.persist(expected,next);cp=next;}});
 await loop.tick('prior-evidence');assert(cp?.draft_result?.retained_sowing_arrangement,JSON.stringify(cp));assert.equal(cp.draft_result.work_ids.length,0);assert.equal(cp.plan_review.lines.find(x=>x.candidate_id==='SOWING_REFERENCE').status,'CONDITIONAL_SCHEDULE_REFERENCE');
 assert.equal(cp.draft_result.retained_sowing_arrangement.basis_fact_id,manualArrangementBasisIdV1(cp.plan_review,permit));
 await new Promise(ok=>setTimeout(ok,Math.max(0,start-Date.now())+10));
 // First active window check with no actual current evidence must remain HOLD.
 await loop.tick('current-source-missing');assert.equal(cp.draft_result.work_ids.length,0);
 const retainedAt=Date.now(),seedHash=(await readManagerSeasonProductionInputsV1({query},{...a,action:'READ_PRODUCTION_INPUTS'},'s')).current.original_sha256;
 const ro=(id,ts,value)=>({fact_id:'normalized-'+id,raw_ref:'raw-'+id,raw_sha256:digest({ts,value}),content_sha256:digest({id,ts,value}),ts_ms:ts,value});
 const condition=fact('current-condition',retainedAt,{...vals,evidence_kind:'CURRENT_OBSERVED_TEST_ONLY',semantics:'INDEPENDENT_CURRENT_MODELED_SEEDBED_OBSERVATION_NOT_REAL_MEASUREMENT',source_ref:'current-actual-model-observation',source_approval_ref:'separate-model-world',source_evidence_sha256:digest(vals),prior_condition_fact_id:forecast.fact_id,prior_condition_sha256:forecast.content_sha256,start:iso(start),end:iso(end),valid_until:iso(end),actual_observed_at:iso(retainedAt),actual_retained_at:iso(retainedAt),raw_seed_depth_required:true,raw_seed_depth_observations:{semantics:'EXACT_SIMULATED_SEED_DEPTH_OBSERVATION_PAIR_TEST_ONLY',source_support_ref:'depth-installation',source_support_sha256:digest('depth'),depth_cm:3.5,current:ro('current',retainedAt,13),previous:ro('previous',start-100,12)},...flags});
 const seed_quality=fact('current-seed-quality',retainedAt,{lot_code:seed.lot_code,seeds_per_package:50000,field_emergence_fraction:.9,seed_label_sha256:seedHash,source_ref:'current-seed-lot',source_approval_ref:'separate-seed-lot-source',semantics:'INDEPENDENT_CURRENT_MODELED_SEED_LOT_QUALITY_NOT_REAL_CERTIFICATION',valid_until:iso(end),...flags});
 currentObserved={cutoff:iso(retainedAt),condition,seed_quality};await retain('current-actual-model-observation',currentObserved);
 await loop.tick('current-observed');assert.equal(cp.draft_result.work_ids.length,1,JSON.stringify(cp));
 const workId=cp.draft_result.work_ids[0];
 const work=(await query('SELECT record_json FROM public.facts WHERE fact_id=$1',[workId])).rows[0].record_json.payload.work_draft,origin=work.autonomous_creation;
 assert.equal(origin.manual_request.release.semantics,'CURRENT_OBSERVED_TEST_ONLY');assert.equal(origin.manual_request.requested_quantity,87500);assert.equal(work.action_authority,false);
 await loop.tick('duplicate-current');assert.deepEqual(cp.draft_result.work_ids,[workId]);
 let workerSubmit=null,workerReceiptId=null;
 if(native){
  // Current FOP created the work through its own normal loop. Separate
  // original control-plane principals now establish the independently
  // approved canonical task. No direct fixture approval or task insert.
  const {createHash}=await import('node:crypto');
  const {registerHumanExecutorV1Routes}=await import('../src/routes/human_executors_v1.ts');
  const {registerAoActV1Routes}=await import('../src/routes/control_ao_act.ts');
  const {registerApprovalRequestV1Routes}=await import('../src/routes/control_approval_request_v1.ts');
  const {registerAuthV1Routes}=await import('../src/routes/auth_v1.ts');
  const {registerCoreModule}=await import('../src/modules/core/registerCoreModule.ts');
  const control=Fastify();t.after(()=>control.close());registerCoreModule(control);
  const actor=(role,id,scopes,fieldsAllowed=['f'])=>({token:'fixture-token-'+id,token_id:'fixture-id-'+id,actor_id:id,role,revoked:false,tenant_id:'t',project_id:'p',group_id:'g',allowed_field_ids:fieldsAllowed,scopes});
  const tokens=[actor('admin','directory-owner',['devices.write']),actor('agronomist','requester',['prescription.submit_approval']),actor('approver','independent-approver',['approval.decide']),actor('operator','authorized-dispatcher',['action.task.create','action.task.dispatch']),actor('operator','named-worker',['action.read','action.task.dispatch','ao_act.receipt.write','action.receipt.submit']),actor('operator','wrong-field',['action.task.dispatch'],['other'])];
  const oldJson=process.env.GEOX_TOKENS_JSON,oldInternal=process.env.GEOX_INTERNAL_TASK_ISSUER_TOKEN;
  const refreshTokens=()=>process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens});refreshTokens();process.env.GEOX_INTERNAL_TASK_ISSUER_TOKEN=tokens[3].token;
  t.after(()=>{if(oldJson===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=oldJson;if(oldInternal===undefined)delete process.env.GEOX_INTERNAL_TASK_ISSUER_TOKEN;else process.env.GEOX_INTERNAL_TASK_ISSUER_TOKEN=oldInternal;});
  let revokeOnRecheck=false,readCount=0;
  registerHumanExecutorV1Routes(control,pool,{mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,readCurrent:async id=>{const proof=await reader.readCurrentManualAssignment(id);if(revokeOnRecheck&&++readCount===2){tokens[3].revoked=true;refreshTokens();}return proof;}});
  registerAoActV1Routes(control,pool);registerApprovalRequestV1Routes(control,pool);registerAuthV1Routes(control);
  const base=await control.listen({host:'127.0.0.1',port:0});
  const request=async(i,method,path,payload)=>{const r=await fetch(base+path,{method,headers:{authorization:'Bearer '+tokens[i].token,'content-type':'application/json'},...(payload===undefined?{}:{body:JSON.stringify(payload)})});return {status:r.status,body:await r.json()};};
  const good=async(...args)=>{const r=await request(...args);assert.equal(r.status,200,JSON.stringify(r.body));return r.body;};
  const proof=await reader.readCurrentManualAssignment(workId);assert(proof);assert.equal(proof.qualification_sha256,origin.manual_request.qualification_sha256);
  const path='/api/v1/work-assignments',assignment_id='fop_wa_'+createHash('sha256').update(workId).digest('hex');
  const link={work_fact_id:workId,program_fact_id:'p1',qualification_sha256:origin.manual_request.qualification_sha256,executor_id:'named-worker'};
  const proposed={...fields,season_id:'s',program_id:'program',issuer:{kind:'human',id:'requester',namespace:'fixture'},action_type:'SEED',target:{kind:'field',ref:'f'},time_window:{start_ts:start,end_ts:end},parameter_schema:{keys:[{name:'seed_count',type:'number'}]},parameters:{seed_count:87500},constraints:{},meta:{program_id:'program',season_id:'s',field_id:'f',allow_auto_task_issue:true,fop_manual_work_ref:link}};
  const pending=await good(1,'POST','/api/v1/approvals/request',proposed);
  const body={assignment_id,act_task_id:'not-yet-approved',executor_id:'named-worker',origin_ref_id:workId};
  assert.equal((await request(3,'POST',path,body)).status,409);
  const approved=await good(2,'POST','/api/v1/approvals/approve',{request_id:pending.request_id,program_id:'program',season_id:'s',field_id:'f',decision:'APPROVE'});
  assert(approved.act_task_id);body.act_task_id=approved.act_task_id;
  assert.equal((await request(5,'POST',path,body)).status,409);
  assert.equal((await request(3,'POST',path,{...body,executor_id:'wrong-worker'})).status,409);
  canRepeat=false;assert.equal((await request(3,'POST',path,body)).status,409);canRepeat=true;
  revokeOnRecheck=true;readCount=0;assert.equal((await request(3,'POST',path,body)).status,403);revokeOnRecheck=false;tokens[3].revoked=false;refreshTokens();
  assert.equal((await query('SELECT count(*)::int n FROM work_assignment_index_v1')).rows[0].n,0);
  const assigned=await good(3,'POST',path,body);assert.equal(assigned.assignment.executor_id,'named-worker');assert.equal(assigned.idempotent_replay,false);
  assert(!process.env.AUTH_IDP_LOGIN_URL);const login=await good(4,'POST','/api/v1/auth/login',{token:tokens[4].token});assert.equal(login.actor_id,'named-worker');
  await good(4,'POST',path+'/'+assignment_id+'/accept',{});
  const replay=await good(3,'POST',path,body);assert.equal(replay.idempotent_replay,true);assert.equal(replay.assignment.status,'ACCEPTED');
  const actual=await good(4,'GET',path);assert.equal(actual.items.length,1);assert.equal(actual.items[0].assignment_id,assignment_id);
  const rows=(await query('SELECT assignment_id,act_task_id,executor_id,status,origin_ref_id FROM work_assignment_index_v1')).rows;
  assert.deepEqual(rows,[{assignment_id,act_task_id:body.act_task_id,executor_id:'named-worker',status:'ACCEPTED',origin_ref_id:workId}]);
  assert.equal((await query("SELECT count(*)::int n FROM facts WHERE record_json->>'type'='ao_act_receipt_v0'")).rows[0].n,0);
  console.log('PASS_FOP_CURRENT_MANUAL_REQUEST_ORIGINAL_APPROVED_TASK_OWN_WORKER',JSON.stringify({current_fop_work:1,original_separate_approval:1,canonical_task:1,assignment:1,worker_accepted:1,original_worker_login:true,duplicate_replay_unchanged:true,mid_assignment_token_revocation_denied:true,manager_feedback:0,physical_execution:false,real_notification:false,reference_authority:false}));
  await good(4,'POST',path+'/'+assignment_id+'/arrive',{});
  const detail=await good(4,'GET',path+'/'+assignment_id);assert.equal(detail.assignment.status,'ARRIVED');
  const workerStart=detail.assignment.updated_ts_ms;
  let workerPage=null,workerBrowser=null,forbiddenWorkerRequests=[];
  if(process.env.GEOX_TEST_FOP_WORKER_BROWSER==='1'){
   const {spawn}=await import('node:child_process'),{fileURLToPath}=await import('node:url');
   const root=fileURLToPath(new URL('../../../',import.meta.url)),web=fileURLToPath(new URL('../../../apps/web/',import.meta.url)),webBase='http://127.0.0.1:5180';
   const proc=spawn(process.execPath,[web+'node_modules/vite/bin/vite.js','--config',web+'vite.config.ts','--host','127.0.0.1','--port','5180','--strictPort'],{cwd:root,env:{...process.env,GEOX_WEB_PROXY_TARGET:base,VITE_API_BASE_URL:webBase},stdio:'ignore'});t.after(()=>proc.kill('SIGTERM'));
   for(let i=0;i<50;i++){try{if((await fetch(webBase)).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
   const {chromium}=await import('@playwright/test');
   workerBrowser=await chromium.launch({headless:true,executablePath:process.env.GEOX_TEST_MANAGER_CHROMIUM_EXECUTABLE,args:['--no-sandbox']});t.after(()=>workerBrowser.close());
   const ctx=await workerBrowser.newContext({timezoneId:'UTC'});workerPage=await ctx.newPage();
   await workerPage.route('**/*',r=>r.request().url().startsWith(webBase)?r.continue():r.abort());
   workerPage.on('request',r=>{if(r.url().includes('/api/v1/human-executors')||r.url().includes('/work-assignments/sla-summary')||r.url().includes('/api/v1/manager/'))forbiddenWorkerRequests.push(r.url());});
   await workerPage.goto(webBase+'/login');await workerPage.locator('#token-input').fill(tokens[4].token);await workerPage.locator('button[type="submit"]').click();
   await workerPage.waitForURL(u=>!u.pathname.includes('/login'));await workerPage.goto(webBase+'/human-assignments/'+assignment_id);
   await workerPage.locator('#fop-seed-actual').waitFor();assert.equal(await workerPage.locator('#fop-seed-actual').inputValue(),'');assert.equal(await workerPage.getByPlaceholder('覆盖范围引用（必填）').inputValue(),'f');
  }
  await loop.tick('assigned-awaits-receipt');assert.equal(cp.draft_result.work_ids.length,0);assert(cp.draft_result.holds.some(h=>h.reason==='MANUAL_REQUEST_PRIOR_OCCURRENCE_RECONCILIATION_REQUIRED'));
  workerSubmit=async(quantity,completed)=>{
   const endpoint=path+'/'+assignment_id+'/submit';
   const body={status:'executed',execution_time:{start_ts:workerStart,end_ts:completed},execution_coverage:{kind:'field',ref:'f'},labor:{duration_minutes:1,worker_count:1},resource_usage:{consumables:[{name:'种子',amount:quantity,unit:'SEEDS'}]},observed_parameters:{seed_count:quantity},logs_refs:[{kind:'manual_ref',ref:'isolated-worker-observation'}],exception:{type:'NONE'}};
   assert.equal((await request(4,'POST',endpoint,{...body,observed_parameters:{}})).status,409);
   assert.equal((await request(4,'POST',endpoint,{...body,observed_parameters:{seed_count:87501}})).status,409);
   assert.equal((await request(4,'POST',endpoint,{...body,execution_coverage:{kind:'field',ref:'wrong-field'}})).status,409);
   assert.equal((await query("SELECT count(*)::int n FROM facts WHERE record_json->>'type'='ao_act_receipt_v0'")).rows[0].n,0);
   let result;
   if(workerPage){
    await workerPage.locator('#fop-seed-actual').fill(String(quantity));await workerPage.locator('#fop-seed-completed').fill(iso(completed).slice(0,-1));
    await workerPage.getByPlaceholder('每行一条引用（如 bucket://path/to/object 或外部证据ID）').fill('isolated-worker-observation-browser');
    const [response]=await Promise.all([workerPage.waitForResponse(r=>r.url().endsWith(endpoint)&&r.request().method()==='POST'),workerPage.getByRole('button',{name:'提交',exact:true}).click()]);
    result=await response.json();assert.equal(response.status(),200,JSON.stringify(result));
    await workerPage.getByText('当前状态：SUBMITTED',{exact:true}).waitFor({timeout:10000});assert.deepEqual(forbiddenWorkerRequests,[]);
    console.log('PASS_FOP_OWN_WORKER_BROWSER_ACTUAL_COUNT',JSON.stringify({normal_worker_login:true,actual_count_blank_initially:true,actual_quantity:quantity,manager_requests:0,physical_execution:false}));
   }else result=await good(4,'POST',endpoint,body);
   assert.equal(result.status,'SUBMITTED');assert(result.receipt_fact_id);
   assert.notEqual((await request(4,'POST',endpoint,body)).status,200);
   const canonical=(await query("SELECT record_json FROM facts WHERE fact_id=$1",[result.receipt_fact_id])).rows[0].record_json.payload;
   assert.equal(canonical.executor_id.id,'named-worker');assert.equal(canonical.observed_parameters.seed_count,quantity);
   assert.equal((await query("SELECT count(*)::int n FROM facts WHERE record_json->>'type'='ao_act_receipt_v0'")).rows[0].n,1);
   return result.receipt_fact_id;
  };
 }
 const routes={select:()=>null,readProductionScienceInputs:(...args)=>exactRead({query},...args),manualWorkRequestCurrent:(_a,program,id,o)=>active&&id===workId&&program.fact_id==='p1'&&o.manual_request.qualification_sha256===issued?.qualification_sha256&&Date.now()<end};
 const reviewApp=Fastify();t.after(()=>reviewApp.close());registerManagerDecisionWorkbenchV1(reviewApp,pool,managerAuth,routes);
 const linkedReviewPath='/api/v1/manager/fields/f/programs/program/production-measures/'+workId+'/review';
 if(native){
  const view=await reviewApp.inject({method:'GET',url:linkedReviewPath,headers:{authorization:'Bearer manager'}});assert.equal(view.statusCode,200,view.body);assert.equal(view.json().item.worker_assignment_status,'ARRIVED');assert.equal(view.json().item.editable,false);
  const changed=await query("UPDATE work_assignment_audit_v1 SET actor_id='wrong-actor' WHERE status='ARRIVED' RETURNING audit_id");assert.equal(changed.rows.length,1);
  const invalid=await reviewApp.inject({method:'GET',url:linkedReviewPath,headers:{authorization:'Bearer manager'}});assert.equal(invalid.statusCode,200,invalid.body);assert.equal(invalid.json().item.worker_assignment_status,'UNCONFIRMED');assert.equal(invalid.json().item.editable,false);
  await query("UPDATE work_assignment_audit_v1 SET actor_id='named-worker' WHERE audit_id=$1",[changed.rows[0].audit_id]);

  const forbidden=await reviewApp.inject({method:'POST',url:linkedReviewPath,headers:{authorization:'Bearer manager'},payload:{request_id:'not-worker',expected_event_id:null,note:'must not impersonate actual worker',action:'COMPLETE',actual_on:day,manual_execution_evidence:{actual_quantity:87500,quantity_unit:'SEEDS',evidence_ref:'not-worker',completed_at:iso(Date.now())}}});assert.equal(forbidden.statusCode,409,forbidden.body);assert(forbidden.body.includes('MANUAL_REQUEST_WORKER_FEEDBACK_OWNS_RESULT'));
 }

 // Independently predeclared isolated model work count and throughput,
 // not taken from manager's later declaration. No physical operation.
 const modelCount=87000,modelThroughput=20000000; // seeds/hour
 const modelSource='independent-model-manual-stock-field',effectApproval='independent-effect-owner',operation='external-model-operation-1';
 effectPermit={...flags,purpose:'READ_INDEPENDENT_MANUAL_MODELED_EFFECT_TEST_ONLY',status:'ACTIVE',scope,owner_actor_id:actor_id,manual_request_approval_ref:manual,effect_approval_ref:effectApproval,source_ref:modelSource,source_version:'v1',operation_ref:operation,work_id:workId,request_qualification_sha256:origin.manual_request.qualification_sha256,resource_source_ref:origin.resource_source_ref,seed_lot_code:seed.lot_code,seed_label_sha256:seedHash,seed_quality_source_sha256:origin.manual_request.release.seed_quality_source_sha256,valid_until_ms:until};
 const rawEffect=async(kind,n,observed,completed,over={})=>{
  const {purpose,status,valid_until_ms,...common}=effectPermit,record=seal({...common,kind,quantity:n,unit:'SEEDS',observed_at_ms:observed,retained_at_ms:Date.now(),operation_completed_at_ms:completed,semantics:'INDEPENDENT_MODEL_ONLY_EXACT_WORK_TRANSFER_NO_OTHER_MOVEMENTS',actual_quantity:null,...over});
  const id=manualModeledEffectFactIdV1(record);await query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',[id,iso(record.retained_at_ms),'test-only/independent-manual-modeled-effect/v1',JSON.stringify({type:'independent_manual_modeled_effect_observation_v1',payload:record})]);return {id,record};
 };
 const modelStart=Date.now();const beforeEffect=await rawEffect('STOCK_BEFORE',100000,modelStart,null);
 await new Promise(ok=>setTimeout(ok,Math.ceil(modelCount/modelThroughput*3600000)));
 const modeledCompleted=Date.now();assert(modeledCompleted<end);
 const afterEffect=await rawEffect('STOCK_AFTER',13000,modeledCompleted,modeledCompleted);
 const fieldEffect=await rawEffect('FIELD_SEED_PLACEMENT',modelCount,modeledCompleted,modeledCompleted);
 const actual=iso(modeledCompleted),report={request_id:'declared',expected_event_id:null,note:'human declaration only',action:'COMPLETE',actual_on:actual.slice(0,10),manual_execution_evidence:{actual_quantity:87000,quantity_unit:'SEEDS',evidence_ref:'human-photo',completed_at:actual}};
 assert(validManualRequestFeedbackV1(origin,reviewInputV1.parse(report),Date.now()));
 assert(!validManualRequestFeedbackV1(origin,reviewInputV1.parse({...report,manual_execution_evidence:{...report.manual_execution_evidence,completed_at:iso(origin.manual_request.release.released_at_ms-1)}}),Date.now()));
 const url='/api/v1/manager/fields/f/programs/program/production-measures/'+workId+'/review';
 const send=payload=>reviewApp.inject({method:'POST',url,headers:{authorization:'Bearer manager'},payload});
 if(native){
  workerReceiptId=await workerSubmit(modelCount,modeledCompleted);
  const view=await reviewApp.inject({method:'GET',url:linkedReviewPath,headers:{authorization:'Bearer manager'}});assert.equal(view.statusCode,200,view.body);assert.equal(view.json().item.worker_assignment_status,'SUBMITTED');assert.equal(view.json().item.editable,false);
  const bound=(await query("SELECT count(*)::int n FROM facts WHERE source='manager/field-program/production-measure-review/v1' AND record_json->>'type'='manager_measure_review_v1'")).rows[0].n;
  assert.equal(bound,0);console.log('PASS_FOP_ORIGINAL_WORKER_CANONICAL_RECEIPT',JSON.stringify({receipt_fact_id:workerReceiptId,actual_reported_seed_count:modelCount,planned_seed_count:87500,manager_feedback:0,physical_execution:false}));
 }else{
 const bad=await send({...report,manual_execution_evidence:{...report.manual_execution_evidence,completed_at:iso(origin.manual_request.release.released_at_ms-1)}});assert.equal(bad.statusCode,409,bad.body);
 const answer=await send(report);assert.equal(answer.statusCode,200,answer.body);
 const view=await reviewApp.inject({method:'GET',url,headers:{authorization:'Bearer manager'}});assert.equal(view.statusCode,200,view.body);const reviewed=view.json().item;
 assert.equal(reviewed.state.status,'COMPLETED_REPORTED');assert.equal(reviewed.actual_consumption,null);assert.equal(reviewed.actual_operating_result,null);
 }
 canRepeat=false; // independent resource/remaining-time gate would deny a second operation
 await loop.tick('human-declaration');assert.equal(cp.draft_result.work_ids.length,0);assert(cp.draft_result.holds.some(h=>h.reason==='MANUAL_REQUEST_COMPLETION_REPORTED_EFFECT_UNVERIFIED'));assert.equal(cp.draft_result.verified_modeled_effects,undefined);
 // Independent effect admission read, not an actual stock or operating write.
 effectReadAllowed=true;await loop.tick('independent-effect-available');
 assert.equal(cp.draft_result.work_ids.length,0);assert(cp.draft_result.holds.some(h=>h.reason==='MANUAL_REQUEST_MODELED_EFFECT_VERIFIED_NOT_ACTUAL'),JSON.stringify(cp.draft_result));
 const verified=cp.draft_result.verified_modeled_effects[0];if(native){assert.equal(verified.worker_receipt.receipt_fact_id,workerReceiptId);assert.equal(verified.worker_receipt.worker_actor_id,'named-worker');assert.equal(verified.review_event_id,undefined);}assert.equal(verified.modeled_quantity,modelCount);assert.equal(verified.actual_quantity,null);assert.equal(verified.actual_cost,null);assert.equal(verified.actual_operating_fact_written,false);
 await loop.tick('same-effect-no-repeat');assert.deepEqual(cp.draft_result.verified_modeled_effects,[verified]);assert.equal(cp.draft_result.work_ids.length,0);
 const {retainedSettledManualRecoveryEffectV1}=await import('../src/services/manager_autonomous_product_trial_v1.ts');
 assert.deepEqual(retainedSettledManualRecoveryEffectV1(consent,cp,workId,Date.now()),verified);
 assert.equal(retainedSettledManualRecoveryEffectV1(consent,cp,'wrong-work',Date.now()),null);
 assert.equal(retainedSettledManualRecoveryEffectV1(consent,{...cp,draft_result:{...cp.draft_result,work_ids:[workId]}},workId,Date.now()),null);
 assert.equal(retainedSettledManualRecoveryEffectV1(consent,{...cp,draft_result:{...cp.draft_result,holds:[]}},workId,Date.now()),null);
 assert.equal(await reader.verifySettledManualRecovery(verified),true);
 if(native){
  const saved=(await query("SELECT record_json FROM facts WHERE fact_id=$1",[workerReceiptId])).rows[0].record_json;
  await query("UPDATE facts SET record_json=jsonb_set(record_json,'{payload,observed_parameters,seed_count}','86000'::jsonb) WHERE fact_id=$1",[workerReceiptId]);
  await loop.tick('worker-quantity-conflict');assert(cp.draft_result.holds.some(h=>h.reason==='MANUAL_REQUEST_DECLARED_EFFECT_CONFLICT'));assert.equal(cp.draft_result.verified_modeled_effects,undefined);
  await query("UPDATE facts SET record_json=$2::jsonb WHERE fact_id=$1",[workerReceiptId,JSON.stringify(saved)]);
  effectReadAllowed=false;await loop.tick('worker-independent-source-revoked');assert.equal(cp.draft_result.verified_modeled_effects,undefined);
  effectReadAllowed=true;await loop.tick('worker-verified-once');assert.deepEqual(cp.draft_result.verified_modeled_effects,[verified]);assert.equal(cp.draft_result.work_ids.length,0);
  console.log('PASS_FOP_WORKER_RECEIPT_INDEPENDENT_EFFECT_RECHECK_NO_MANAGER',JSON.stringify({receipt:workerReceiptId,worker:'named-worker',modeled_quantity:verified.modeled_quantity,independent_observations:verified.source_facts.length,manager_feedback:0,manager_duplicate_blocked:true,manager_status_source_linked:true,planned:87500,actual_quantity:null,repeat_work_ids:0,wrong_report_rejected:true,source_revocation_rejected:true,recovery_read:true,physical_execution:false}));
  return;
 }
 // The real normal host's credential read acquires a separate durable
 // consent/epoch DB turn. A single-connection pool must not reenter while
 // the settled-work read still owns its field transaction.
 let locked=false,credentialReads=0;
 const oneTurn={query,async connect(){if(locked)throw Error('RECOVERY_NESTED_DB_TURN');locked=true;return {query,release(){assert(locked);locked=false;}};}};
 const oneTurnReader=createManagerAutonomousNativeReaderV1({...readerConfig,pool:oneTurn,getCredential:async()=>{const turn=await oneTurn.connect();try{credentialReads++;return active?'service-proof':null;}finally{turn.release();}}});
 assert.equal(await oneTurnReader.verifySettledManualRecovery(verified),true);
 assert.equal(locked,false);assert(credentialReads>=3);
 const {settledManualRecoveryWorkIdV1}=await import('../../../scripts/product/e2e01/manager-local-customer-host.mjs');
 const priorRows=(await query("SELECT fact_id,source,record_json FROM public.facts WHERE source='manager/field-program/production-measure/v1'")).rows;
 assert.equal(settledManualRecoveryWorkIdV1(priorRows,consent),workId);
 assert.equal(settledManualRecoveryWorkIdV1([...priorRows,...priorRows],consent),null);
 assert.equal(settledManualRecoveryWorkIdV1([{...priorRows[0],source:'manager/field-program/soil-work/v1'}],consent),null);
 assert.equal(settledManualRecoveryWorkIdV1(priorRows,{...consent,manual_work_request_approval_ref:'different'}),null);

 assert.equal(await reader.verifySettledManualRecovery({...verified,effect_sha256:'a'.repeat(64)}),false);
 const afterRecoveryRead=await query("SELECT count(*)::int n FROM public.facts WHERE source='manager/field-program/production-measure/v1'");
 assert.equal(afterRecoveryRead.rows[0].n,1);

 // Current source mismatch / tamper cannot become an effect by declaration.
 await query("UPDATE public.facts SET record_json=jsonb_set(record_json,'{payload,quantity}','86000'::jsonb) WHERE fact_id=$1",[fieldEffect.id]);
 assert.equal(await reader.verifySettledManualRecovery(verified),false);await loop.tick('independent-effect-tampered');assert(cp.draft_result.holds.some(h=>h.reason==='MANUAL_REQUEST_INDEPENDENT_EFFECT_CONFLICT'));assert.equal(cp.draft_result.verified_modeled_effects,undefined);
 await query('UPDATE public.facts SET record_json=$2::jsonb WHERE fact_id=$1',[fieldEffect.id,JSON.stringify({type:'independent_manual_modeled_effect_observation_v1',payload:fieldEffect.record})]);
 effectReadAllowed=false;assert.equal(await reader.verifySettledManualRecovery(verified),false);await loop.tick('independent-effect-revoked');assert(cp.draft_result.holds.some(h=>h.reason==='MANUAL_REQUEST_COMPLETION_REPORTED_EFFECT_UNVERIFIED'));assert.equal(cp.draft_result.verified_modeled_effects,undefined);
 const rows=await query("SELECT source,count(*)::int n FROM public.facts GROUP BY source");assert.equal(rows.rows.some(r=>r.source.includes('operating')||r.source.includes('dispatch')),false);
 // Reopen the original durable consent through the actual product
 // controller after the previous epoch naturally expires. The sources and
 // completed work are the exact original ones above, not a new replay.
 effectReadAllowed=true;await loop.tick('restore-independent-current-effect');
 assert.deepEqual(cp.draft_result.verified_modeled_effects,[verified]);
 const oldEpoch=await epoch.readLatest();
 await new Promise(ok=>setTimeout(ok,Math.max(0,oldEpoch.lease_until_ms-Date.now()+50)));
 const {createManagerReferenceOnlyProductTrialCompositionV1}=await import('../src/modules/product/manager_reference_only_product_trial_composition_v1.ts');
 const {createManagerAutonomousProductTrialV1}=await import('../src/services/manager_autonomous_product_trial_v1.ts');
 const baseComposition=createManagerReferenceOnlyProductTrialCompositionV1({pool,...isoConfig,physical_execution:false,continuous_reference:true,readGrant:()=>active?{purpose:'CURRENT_FIELD_PLAN_REFERENCE_ONLY_TEST_ONLY',status:'ACTIVE',mode:'TEST_ONLY',scope,actor_id,owner_ref,valid_until_ms:until,max_runtime_ms:85000,interval_ms:1000,continuous_reference:true,manual_work_request_approval_ref:manual,...flags}:null,prepareReader:async()=>({reader:readerConfig,close:async()=>{}})});
 const composition={...baseComposition,recovery:{list:async()=>[{scope,actor_id,manual_work_id:workId}],prepare:(c,live)=>baseComposition.prepare(c,live)}};
 const resumed=createManagerAutonomousProductTrialV1(pool,composition);t.after(()=>resumed.close());
 const revokeEffectBeforeRecovery=process.env.GEOX_TEST_MANUAL_RECOVERY_REVOKED==='1';
 if(revokeEffectBeforeRecovery)effectReadAllowed=false;
 await resumed.recoverConfigured();
 if(revokeEffectBeforeRecovery){
  const rejected=await resumed.read({...a,action:'READ_FIELD_PROGRAM'},p);
  assert.equal(rejected.state,'HOLD',JSON.stringify(rejected));
  assert.equal(rejected.reason,'TRIAL_RECOVERY_RECONCILIATION_REQUIRED');
  assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source='manager/field-program/production-measure/v1'")).rows[0].n,1);
  assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT'")).rows[0].n,1);
  return;
 }
 let recovered;
 for(let i=0;i<30;i++){recovered=await resumed.read({...a,action:'READ_FIELD_PROGRAM'},p);if(recovered.state==='RUNNING'&&recovered.manual_request_review?.verified_modeled_effects?.[0]?.effect_sha256===verified.effect_sha256)break;await new Promise(ok=>setTimeout(ok,250));}
 assert.equal(recovered?.state,'RUNNING',JSON.stringify(recovered));
 assert.equal(recovered.manual_request_review?.verified_modeled_effects?.[0]?.effect_sha256,verified.effect_sha256);
 assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source='manager/field-program/production-measure/v1'")).rows[0].n,1);
 assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT'")).rows[0].n,1);
 assert.notEqual((await epoch.readLatest()).host_epoch_id,oldEpoch.host_epoch_id);
 await resumed.revoke(a,p,()=>{assert(active);});
 active=false;assert.equal(await reader.grantCurrent(),false);assert.equal((await send(report)).statusCode,409);
});
