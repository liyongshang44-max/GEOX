import {test} from 'node:test';
import assert from 'node:assert/strict';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {createManagerAutonomousServiceAuthorityV1} from '../src/auth/manager_autonomous_service_authority_v1.ts';
import {createManagerManualWorkRequestAuthorityV1,isIssuedManualWorkRequestLeaseV1} from '../src/auth/manager_autonomous_draft_authority_v1.ts';
import {validManualWorkQualificationV1,materializeManagerManualWorkRequestV1} from '../src/domain/program/manager_autonomous_reference_draft_writer_v1.ts';
import {savePreseasonSoilWorkV1,readPreseasonSoilWorkV1} from '../src/domain/program/preseason_soil_work_store_v1.ts';
import {validManualRequestFeedbackV1,reviewInputV1,listMeasureReviewsV1,saveMeasureReviewV1} from '../src/domain/program/manager_measure_review_v1.ts';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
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

test('original normal FOP retains future reference then publishes only current observed sowing and records precise UTC declaration',{skip:!pg,timeout:90000},async t=>{
 const {PGlite}=await import(pg),db=new PGlite(),{default:Fastify}=await import('fastify'),app=Fastify();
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
 const query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};const pool={query,connect:async()=>({query,release(){}})};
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
 const permit={...delegation,...flags,purpose:'AUTONOMOUS_MANUAL_WORK_REQUEST_TEST_ONLY',approval_ref:manual,grant_source_ref:{issuer:'owner',id:manual,version:'1'},max_drafts_per_revision:1,isolated_database_name:'template1',isolated_principal:'postgres',allowed_work:[{kind:'SOWING',quantity_unit:'SEEDS',max_quantity:100000}]};delete permit.actions;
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
 const reader=createManagerAutonomousNativeReaderV1({pool,authority,getCredential:async()=>active?'service-proof':null,sources:sourceCfg,planning:{mode:'TEST_ONLY',readSimulatedResources:async()=>active?resource:null},manualRequest:{authority:manualAuthority,readCurrentQualifications:readQualifications,readCurrentSowingRelease:readRelease,effectVerification:{
  async readCurrentPermit(_tx,s,id){return active&&effectReadAllowed&&effectPermit&&digest(s)===digest(scope)&&id===effectPermit.work_id?effectPermit:null;},
  async assertCurrent(tx,permit,rows){if(!active||!effectReadAllowed||digest(permit)!==digest(effectPermit))return false;for(const r of rows){const v=(await tx.query('SELECT record_json FROM public.facts WHERE fact_id=$1',[manualModeledEffectFactIdV1(r)])).rows[0]?.record_json?.payload;if(digest(v)!==digest(r))return false;}return true;}
 }},environmentReference:'RETAINED_AND_SCIENCE_TEST_ONLY'});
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
 const routes={select:()=>null,readProductionScienceInputs:(...args)=>exactRead({query},...args),manualWorkRequestCurrent:(_a,program,id,o)=>active&&id===workId&&program.fact_id==='p1'&&o.manual_request.qualification_sha256===issued?.qualification_sha256&&Date.now()<end};
 const reviewApp=Fastify();t.after(()=>reviewApp.close());registerManagerDecisionWorkbenchV1(reviewApp,pool,managerAuth,routes);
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
 const bad=await send({...report,manual_execution_evidence:{...report.manual_execution_evidence,completed_at:iso(origin.manual_request.release.released_at_ms-1)}});assert.equal(bad.statusCode,409,bad.body);
 const answer=await send(report);assert.equal(answer.statusCode,200,answer.body);
 const view=await reviewApp.inject({method:'GET',url,headers:{authorization:'Bearer manager'}});assert.equal(view.statusCode,200,view.body);const reviewed=view.json().item;
 assert.equal(reviewed.state.status,'COMPLETED_REPORTED');assert.equal(reviewed.actual_consumption,null);assert.equal(reviewed.actual_operating_result,null);
 canRepeat=false; // independent resource/remaining-time gate would deny a second operation
 await loop.tick('human-declaration');assert.equal(cp.draft_result.work_ids.length,0);assert(cp.draft_result.holds.some(h=>h.reason==='MANUAL_REQUEST_COMPLETION_REPORTED_EFFECT_UNVERIFIED'));assert.equal(cp.draft_result.verified_modeled_effects,undefined);
 // Independent effect admission read, not an actual stock or operating write.
 effectReadAllowed=true;await loop.tick('independent-effect-available');
 assert.equal(cp.draft_result.work_ids.length,0);assert(cp.draft_result.holds.some(h=>h.reason==='MANUAL_REQUEST_MODELED_EFFECT_VERIFIED_NOT_ACTUAL'),JSON.stringify(cp.draft_result));
 const verified=cp.draft_result.verified_modeled_effects[0];assert.equal(verified.modeled_quantity,modelCount);assert.equal(verified.actual_quantity,null);assert.equal(verified.actual_cost,null);assert.equal(verified.actual_operating_fact_written,false);
 await loop.tick('same-effect-no-repeat');assert.deepEqual(cp.draft_result.verified_modeled_effects,[verified]);assert.equal(cp.draft_result.work_ids.length,0);
 // Current source mismatch / tamper cannot become an effect by declaration.
 await query("UPDATE public.facts SET record_json=jsonb_set(record_json,'{payload,quantity}','86000'::jsonb) WHERE fact_id=$1",[fieldEffect.id]);
 await loop.tick('independent-effect-tampered');assert(cp.draft_result.holds.some(h=>h.reason==='MANUAL_REQUEST_INDEPENDENT_EFFECT_CONFLICT'));assert.equal(cp.draft_result.verified_modeled_effects,undefined);
 await query('UPDATE public.facts SET record_json=$2::jsonb WHERE fact_id=$1',[fieldEffect.id,JSON.stringify({type:'independent_manual_modeled_effect_observation_v1',payload:fieldEffect.record})]);
 effectReadAllowed=false;await loop.tick('independent-effect-revoked');assert(cp.draft_result.holds.some(h=>h.reason==='MANUAL_REQUEST_COMPLETION_REPORTED_EFFECT_UNVERIFIED'));assert.equal(cp.draft_result.verified_modeled_effects,undefined);
 const rows=await query("SELECT source,count(*)::int n FROM public.facts GROUP BY source");assert.equal(rows.rows.some(r=>r.source.includes('operating')||r.source.includes('dispatch')),false);
 active=false;assert.equal(await reader.grantCurrent(),false);assert.equal((await send(report)).statusCode,409);await putConsent('TERMINAL');
});
