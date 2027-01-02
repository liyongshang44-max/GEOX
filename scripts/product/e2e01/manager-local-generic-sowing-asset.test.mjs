import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {Pool} from 'pg';
import {readFile} from 'node:fs/promises';
import {createManagerLocalRegisteredSettledThermalV1} from './manager-local-registered-settled-thermal.mjs';
import {openManagerLocalIsolatedI1DatabaseV1} from './manager-local-isolated-i1-database.mjs';
import {pathToFileURL} from 'node:url';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {createManagerAuthorizerV1} from '../../../apps/server/src/auth/manager_authority_v1.ts';
import {registerManagerSimulatedDeviceConnectionV1} from '../../../apps/server/src/routes/fields_v1.ts';
import {registerManagerFieldResourcesV1} from '../../../apps/server/src/routes/manager_field_resources_v1.ts';
import {createManagerSimulatedDeviceConnectionFixtureV1} from '../../../apps/server/test/manager_simulated_device_connection_fixture.mjs';
import {appendSkillDefinitionFact,appendSkillBindingFact} from '../../../apps/server/src/domain/skill_registry/facts.ts';
import {SIMULATED_RESOURCE_READ_CAPABILITY_V1} from '../../../apps/server/src/services/manager_simulated_device_resource_reader_v1.ts';
import {projectManagerAutonomousSeasonPlanV1} from '../../../apps/server/src/domain/program/manager_autonomous_season_plan_v1.ts';
import {prepareManagerSimulatedMeasureV1,verifyManagerSimulatedMeasureReceiptV1} from '../../../apps/server/src/services/manager_simulated_measure_receipt_v1.ts';
import {validManagerLocalGenericSowingDeviceAdmissionV1,createNativeSimulatedDeviceBindingReaderV1} from './manager-local-simulated-devices.mjs';
import {prepareManagerLocalGenericSowingAssetV1,minimumModeledSeederRunMsV1,projectModeledSeederObservedQuantityV1} from './manager-local-generic-sowing-asset.mjs';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE,thermalConnection=process.env.GEOX_TEST_POST_SETTLED_THERMAL_PG_CONNECTION;
const weather='TEST_ONLY-independent-post-settlement-weather';
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
const scope={tenant_id:'test-tenant',project_id:'test-project',group_id:'test-group',field_id:'A',season_id:'season',program_id:'plan'},program_fact_id='plan-fact',full={...scope,program_fact_id},subject='test-subject',actor_id='fdw_'+subject,device='TEST_ONLY-seeder';
const owner=(now,until)=>({mode:'TEST_ONLY',status:'ACTIVE',reference_only:false,isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,approval_ref:'TEST_ONLY-owner',expires_at:new Date(until).toISOString(),modeled_work:{generic_sowing_approval_ref:'TEST_ONLY-sow',max_model_water_m3:0,max_model_operations:0,work_limits:[{candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:2000,max_cost:100,currency:'EUR'}]},sowing_devices:{purpose:'FIELD_SIMULATED_SOWING_DEVICE_TEST_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-first-device-connection',installation_approval_ref:'TEST_ONLY-synthetic-device-admin',resource_approval_ref:'TEST_ONLY-seed-stock-resource',source_approval_ref:'TEST_ONLY-independent-stock-source',valid_until_ms:until,seed_drill_id:device,seed:{lot_code:'LOT-EXACT',initial_stock:5000,ready:true,unit_price:.01,currency:'EUR',throughput_seeds_per_h:36000000,minimum_device_run_ms:100,duration_ms:20000,max_age_ms:60000,source_original_sha256:'a'.repeat(64)}}});
test('one isolated generic sowing seed source; no BASE/irrigation/unknown or fractional stock and elapsed capacity cannot mint seeds',()=>{
 const n=Date.now(),a=owner(n,n+60000);assert(validManagerLocalGenericSowingDeviceAdmissionV1(a,n));assert.equal(minimumModeledSeederRunMsV1(a.sowing_devices.seed,1000),100);assert.equal(projectModeledSeederObservedQuantityV1(a.sowing_devices.seed,5000,1000,99),null);assert.equal(projectModeledSeederObservedQuantityV1(a.sowing_devices.seed,5000,1000,100),1000);
 for(const mutate of [x=>x.sowing_devices.seed.initial_stock=2.5,x=>x.sowing_devices.seed.throughput_seeds_per_h=0,x=>x.sowing_devices.source_approval_ref=x.approval_ref,x=>x.sowing_devices.valid_until_ms=n,x=>x.sowing_devices.seed.scientific_dose=100,x=>x.modeled_work.max_model_water_m3=1,x=>x.modeled_work.work_limits.push({...x.modeled_work.work_limits[0],candidate_id:'N_BASE_REFERENCE'}),x=>x.sowing_devices.seed.lot_code=' ',x=>x.physical_execution=true]){const z=structuredClone(a);mutate(z);assert.equal(validManagerLocalGenericSowingDeviceAdmissionV1(z,n),false);}
});
for(const combined of thermalConnection?[true]:[false,true])test('actual original native seed registration and original modeled sow settlement '+(combined?'combined':'standalone')+(thermalConnection?' with independent live post-settlement MCFT source':''),{skip:!pg&&!thermalConnection,timeout:120000},async t=>{
 let db,thermalInfrastructure;
 if(thermalConnection){
  // Fresh original isolated database bootstrap only. Original writer and
  // read-only principal checks remain enabled in the MCFT source below.
  thermalInfrastructure=await openManagerLocalIsolatedI1DatabaseV1({connectionFile:thermalConnection});
  const adminPool=new Pool({host:'127.0.0.1',port:55480,database:'geox_pv02_i1_test',user:'agent',password:(await readFile(process.env.GEOX_TEST_POST_SETTLED_THERMAL_PG_ADMIN_PASSWORD_FILE,'utf8')).trim(),max:1}),client=await adminPool.connect();
  db={query:(...args)=>client.query(...args),exec:sql=>client.query(sql),close:async()=>{client.release();await adminPool.end();await thermalInfrastructure.close();}};
 }else {const {PGlite}=await import(pathToFileURL(pg).href);db=new PGlite();}
 const app=Fastify();t.after(async()=>{await app.close();await db.close();});
 const triple={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id},profile={scope:triple,field_id:scope.field_id},now=Date.now(),until=now+120000,a=owner(now,until),expires=a.expires_at;
 await db.exec(`CREATE TABLE IF NOT EXISTS facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);CREATE TABLE IF NOT EXISTS field_index_v1(tenant_id text,project_id text,group_id text,field_id text,PRIMARY KEY(tenant_id,field_id));INSERT INTO field_index_v1(tenant_id,project_id,group_id,field_id) VALUES('test-tenant','test-project','test-group','A');`);
 const query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rowCount??(r.rows.length||r.affectedRows||0)};},pool={query,connect:async()=>({query,release(){}})},writerPool={query,connect:pool.connect};
 if(combined){Object.assign(a.modeled_work,{generic_capability_set_approval_ref:'TEST_ONLY-capability-set',generic_capability_kinds:['SOWING','IRRIGATION'],generic_model_approval_ref:'TEST_ONLY-water',generic_model_allowed_kinds:['IRRIGATION'],generic_model_max_cost:10,generic_model_currency:'EUR',max_model_water_m3:3,max_model_operations:2});}
 const specs=[{device_id:device,display_name:'TEST_ONLY independently modeled seeder',device_template:'simulated_seed_drill',role:'SEED_STOCK'},...(thermalConnection?[{device_id:weather,display_name:'TEST_ONLY independent ambient source',device_template:'ambient_node',role:'WEATHER_STATION'}]:[])];
 const f=await createManagerSimulatedDeviceConnectionFixtureV1({db,pool,profile,subject,expires,approvedDevices:specs,batchRoles:Object.fromEntries(specs.map(x=>[x.device_id,x.role]))});
 const skill='geox.simulated-resource.seed_stock',def=await appendSkillDefinitionFact(pool,{...triple,skill_id:skill,version:'v1',display_name:'TEST_ONLY seed stock',category:'DEVICE',status:'ACTIVE',scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',input_schema_digest:'a'.repeat(64),output_schema_digest:'b'.repeat(64),enabled:true,capabilities:[SIMULATED_RESOURCE_READ_CAPABILITY_V1],binding_conditions:{simulated_resource_read_v1:{adapter:'DEVICE_SIMULATOR_V1',role:'SEED_STOCK'}}});
 const binding=await appendSkillBindingFact(pool,{...triple,skill_id:skill,version:'v1',category:'DEVICE',scope_type:'DEVICE',bind_target:device,status:'ACTIVE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',changed_by_actor_id:'TEST_ONLY-synthetic-device-admin',changed_by_token_id:'TEST_ONLY-synthetic-device-admin',change_reason:'Independent seed source'});
 const issuer='urn:TEST_ONLY',ref={issuer,id:'tenant-ref',version:'1'},membership={issuer,id:'membership-ref',version:'1'},identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(){return {};},authorize(){return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:ref,membership_ref:membership,membership_status:'ACTIVE',mapping_version:'1',credential_ref:'a'.repeat(64),valid_until:expires};},authorizeResource(){throw Error('not admitted');},invalidate(){}};
 let managerReadCurrent=true;
 const authority=createManagerAuthorizerV1({identity,canonicalTenantRef:ref,issuer,async resolveLandGrant({field_id,action}){if(!managerReadCurrent||field_id!=='A'||action!=='READ_FIELD_RESOURCES')return null;return {...triple,field_id,action,actor_id,status:'ACTIVE',issuer,subject,canonical_tenant_ref:ref,membership_ref:membership,mapping_version:'1',source_ref:{issuer,id:'read-field-'+field_id,version:'1'},checked_at:new Date().toISOString(),valid_until:new Date(Math.min(Date.parse(expires),Date.now()+15000)).toISOString()};}});
 registerManagerFieldResourcesV1(app,pool,authority);registerManagerSimulatedDeviceConnectionV1(app,pool,authority,f.composition);
 const path='/api/v1/manager/fields/A/resources/device-connections',headers={authorization:'Bearer manager'};
 const managerGet=async(url=path,status=200)=>{const r=await app.inject({method:'GET',url,headers});assert.equal(r.statusCode,status);return r.json();};
 const metadataPath=path.replace('/device-connections','');
 assert.deepEqual((await managerGet(metadataPath)).devices,[]);
 const first=await managerGet(),proposal=first.connection_proposal;assert.equal(proposal.device_ids.length,specs.length);assert.equal(first.devices.find(d=>d.device_id===device).status,'AVAILABLE_TO_CONNECT');assert.equal(first.devices.find(d=>d.device_id===device).role,'SEED_STOCK');
 assert(first.devices.find(d=>d.device_id===device).metrics.some(m=>m.metric==='stock_quantity'&&m.unit==='seed'));
 assert.equal((await app.inject({method:'POST',url:path+'/batch',headers,payload:{device_ids:proposal.device_ids,proposal_sha256:proposal.proposal_sha256}})).statusCode,200);
 const connected=await managerGet();assert.equal(connected.connection_proposal,null);assert.equal(connected.devices.find(d=>d.device_id===device).status,'CONNECTED');
 const listed=(await managerGet(metadataPath)).devices.find(d=>d.device_id===device);assert(listed);assert.equal(listed.device_mode,'simulator');assert.equal(listed.availability,null);assert.equal(listed.installation,null);
 let live=true,lotLive=true,proof=null,cp=null;let assetBindingReads=0,assetLotReads=0,denyBindingAt=Infinity,denyLotAt=Infinity;
 const grant=()=>live?f.composition.resolveGrant({...triple,field_id:'A',actor_id,action:'READ_FIELD_RESOURCES'}):null;
 const qualityDef=thermalConnection?(await query("SELECT fact_id FROM public.facts WHERE record_json->>'type'='skill_definition_v1' AND record_json#>>'{payload,skill_id}'='sensor_quality_inference_v1'")).rows[0]:null;
 const installation={readConnectionGrant:grant,...createNativeSimulatedDeviceBindingReaderV1({pool,scope:{...triple,field_id:'A'},actor_id,d:a.sowing_devices,installerActor:'TEST_ONLY-synthetic-device-admin',specs,installedResources:new Map([[device,{def,binding,skill}]]),deviceIds:specs.map(x=>x.device_id),qualityDef,sowingOnly:true,active:()=>live,readConnectionGrant:grant})};
 const countedInstallation={...installation,readDeviceBinding:async(...args)=>++assetBindingReads>=denyBindingAt?null:installation.readDeviceBinding(...args)};
 const consent={test_only:true,production_hold:true,physical_execution:false,scope:full,actor_id,approval_ref:'TEST_ONLY-consent',owner_ref:a.approval_ref,...structuredClone(a.modeled_work),created_at_ms:now,valid_until_ms:until};
 const lotFact={type:'TEST_ONLY-independent-seed-lot',payload:{scope:full,lot_code:'LOT-EXACT'}},qualityFact={type:'TEST_ONLY-independent-seed-quality',payload:{scope:full,lot_code:'LOT-EXACT',field_emergence_fraction:.9}};
 for(const [id,r] of [['lot',lotFact],['quality',qualityFact]])await query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[id,new Date().toISOString(),'TEST_ONLY-independent-source',JSON.stringify(r)]);
 const lot={seed_lot_ref:'lot',seed_lot_sha256:digest(lotFact),seed_quality_ref:'quality',seed_quality_sha256:digest(qualityFact),lot_code:'LOT-EXACT',valid_until_ms:until};
 const fieldSource={assertSourceCurrent:async ref=>live&&ref==='independent-seedbed-source',readCurrentSeedLot:async()=>++assetLotReads<denyLotAt&&lotLive?lot:null,assertSeedLotCurrent:l=>lotLive&&digest(l)===digest(lot),assertModeledSowingProofCurrent:q=>lotLive&&live&&proof&&digest(q)===digest(proof),
 async readCurrentModeledSowingProof({plan,source_event_ref,consent:c}){
  if(!lotLive)return null;if(proof&&proof.plan_semantic_sha256===plan.semantic_sha256&&proof.source_event_ref===source_event_ref)return proof;const line=plan.lines[0],body={...flags,scope,program_fact_id,approval_ref:c.approval_ref,model_sowing_approval_ref:c.model_sowing_approval_ref,candidate_id:'SOWING_REFERENCE',source_event_ref,science_sha256:plan.source_science_sha256,plan_semantic_sha256:plan.semantic_sha256,science_window_ref:line.science_window_ref,proposed_window:line.proposed_window,measure_sha256:digest(line.measure),quantity:line.required_quantity,quantity_unit:'SEEDS',resource_ref:line.resource_ref,resource_source_ref:plan.resource_source_ref,seed_lot_ref:lot.seed_lot_ref,seed_lot_sha256:lot.seed_lot_sha256,seed_quality_ref:lot.seed_quality_ref,seed_quality_sha256:lot.seed_quality_sha256,science_result_sha256:'e'.repeat(64),science_source_ref:'independent-method',science_source_version:'v1',other_prerequisites:'NO_UNRESOLVED_REQUIRED_PRE_SOWING_CONDITIONS_IN_MODEL_SCOPE',observed_at_ms:Date.now(),valid_until_ms:line.proposed_window.end_ms,minimum_execution_budget_ms:2000,minimum_device_run_ms:100,semantics:'INDEPENDENT_MODELED_SOWING_SOURCE_NOT_ACTUAL_AGRONOMIC_QUALIFICATION',real_method_qualification:false};
  const content_sha256=digest(body),fact_id='model-sowing-source-'+content_sha256;proof={...body,content_sha256,fact_id};await query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[fact_id,new Date(body.observed_at_ms).toISOString(),'test-only/independent-modeled-sowing-source/v1',JSON.stringify({type:'modeled_sowing_source_proof_v1',payload:proof})]);return proof;
 }};
 const journal={async readWorkReceiptState(){const rows=(await query("SELECT record_json FROM facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,approval_ref}'=$1",[consent.approval_ref])).rows,events=rows.map(r=>r.record_json.payload.body.event),receipts=events.filter(e=>e.kind==='WORK_RECEIPT').map(e=>e.receipt);return {checkpoint:cp,work_pending:events.some(e=>e.kind==='WORK_CLAIM')&&!receipts.length,work_receipts:receipts};}};
 assert.throws(()=>prepareManagerLocalGenericSowingAssetV1({pool,writerPool,installation,consent:{...consent,action_authority:true},current:()=>live,serviceCurrent:async()=>live,readAdmission:()=>a,fieldSource,journal}),/ISOLATED_GENERIC_SOWING_ASSET_ADMISSION_REQUIRED/);
 assert.throws(()=>prepareManagerLocalGenericSowingAssetV1({pool,writerPool,installation,consent:{...consent,action_authority:'unknown'},current:()=>live,serviceCurrent:async()=>live,readAdmission:()=>a,fieldSource,journal}),/ISOLATED_GENERIC_SOWING_ASSET_ADMISSION_REQUIRED/);
 const asset=prepareManagerLocalGenericSowingAssetV1({pool,writerPool,installation:countedInstallation,consent,current:()=>live,serviceCurrent:async()=>live,readAdmission:()=>a,fieldSource,journal});
 t.after(()=>asset.close());
 assert(await asset.refreshResourceState());
 const readStock=async()=>{const view=await managerGet();const d=view.devices.find(d=>d.device_id===device);assert.equal(d.status,'CONNECTED');assert.equal(d.role,'SEED_STOCK');assert.equal(d.source_lane,'SIMULATED_DEV_ONLY');assert.equal(view.connection_proposal,null);assert.equal(view.action_authority,false);return d.observations.find(x=>x.metric==='stock_quantity'&&x.unit==='seed')?.value;};
 assert.equal(await readStock(),5000);
 const req={scope,program_fact_id,candidate_ids:['SOWING_REFERENCE']},res=await asset.planning.readSimulatedResources(req);assert.equal(res?.rows[0].available_quantity,5000);
 // Exact native facts still undergo independent final checks. The inner
 // planner no longer rebuilds its already read initial seed pin.
 assetBindingReads=assetLotReads=0;const currentSeed=await asset.readCurrentSeedResourceEvidence();assert(currentSeed);assert.equal(currentSeed.resource.source_ref,res.source_ref);assert.equal(currentSeed.resource.rows[0].available_quantity,5000);assert.equal(assetBindingReads,3);assert.equal(assetLotReads,2);
 assetBindingReads=assetLotReads=0;denyBindingAt=3;assert.equal(await asset.readCurrentSeedResourceEvidence(),null);assert.equal(assetBindingReads,3);denyBindingAt=Infinity;
 assetBindingReads=assetLotReads=0;denyLotAt=2;assert.equal(await asset.readCurrentSeedResourceEvidence(),null);assert.equal(assetLotReads,2);denyLotAt=Infinity;
 assetBindingReads=assetLotReads=0;assert(await asset.readCurrentSeedResourceEvidence());assert.equal(assetBindingReads,3);assert.equal(assetLotReads,2);
 console.log('PASS_SEED_SAME_READ_PIN_NO_CROSS_CALL_CACHE',{native_binding_reads:assetBindingReads,lot_reads:assetLotReads,final_binding_denial:true,final_lot_denial:true});

 const today=new Date().toISOString().slice(0,10),start=new Date(now-86400000).toISOString().slice(0,10),end=new Date(now+86400000).toISOString().slice(0,10),pv={status:'CURRENT_REFERENCE_PREVIEW',persisted:false,test_only:true,production_eligible:false,action_authority:false,input_sha256:'b'.repeat(64),decision_time:new Date().toISOString(),candidates:[{candidate_id:'SOWING_REFERENCE',source_result_sha256:'c'.repeat(64),action_authority:false,measure:{kind:'SOWING',area_ha:1,condition:'TEST_ONLY independent scientific reference',seed_rate_seeds_per_ha:1000,depth_cm:4.445}}],sowing_window_reference:{status:'REFERENCE_CANDIDATE',sowing_readiness:'CONDITIONAL_WINDOW_AVAILABLE',test_only:true,production_eligible:false,action_authority:false,program_fact_id,season_id:scope.season_id,scope,candidate_windows:[{start:new Date(now-1000).toISOString(),end:new Date(until).toISOString(),condition_fact_id:'current-sowing-window',status:'CONDITIONAL_REFERENCE_WINDOW'}]}};
 const plan=projectManagerAutonomousSeasonPlanV1({scope,program_fact_id,crop_code:'CORN',planned_area_ha:1,season_start:start,season_end:end,preview:pv,resources:res,now_ms:Date.now()});assert.equal(plan.lines[0].status,'CONDITIONAL_SCHEDULE_REFERENCE');
 cp={source_event_ref:'independent-seedbed-source',plan_review:plan};
 const measureConsent={...flags,scope,program_fact_id,approval_ref:consent.approval_ref,grant_ref:'bounded-SOWING_REFERENCE',candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:2000,valid_until_ms:until,model_sowing_approval_ref:consent.generic_sowing_approval_ref};
 const ports={...asset.fieldWork.ports,clock:Date.now,grantCurrent:async()=>live};
 const prepared=await prepareManagerSimulatedMeasureV1({plan,candidate_id:'SOWING_REFERENCE',source_event_ref:cp.source_event_ref,consent:measureConsent},ports);assert.equal(prepared.status,'PREPARED',JSON.stringify(prepared));
 const work=prepared.prepared;assert.equal(await asset.fieldWork.emitModeledDeviceReceipt(work),null); // no durable claim
 const retain=async(k,event)=>{const body={scope:full,approval_ref:consent.approval_ref,event,test_only:true,physical_execution:false,action_authority:false},p={...full,approval_ref:consent.approval_ref,kind:k,body,body_sha256:digest(body)},id='fop_product_model_'+digest([Object.values(full),consent.approval_ref,k,work.receipt_id]);await query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[id,new Date().toISOString(),'fop/autonomous/product-model/test-only/v1',JSON.stringify({type:'fop_autonomous_product_model_test_only_v1',payload:p})]);};
 await retain('WORK_CLAIM',{kind:'WORK_CLAIM',prepared:work});
 lotLive=false;assert.equal(asset.fieldWork.assertModeledSowingProofCurrent(work.model_sowing_proof),false);assert.equal(await asset.fieldWork.emitModeledDeviceReceipt(work),null);lotLive=true;
 // A prior unresolved start survives process loss. Even malformed/partial
 // retained marker with exact deterministic identity prevents a new run.
 const marker='model-sowing-start-'+digest([full,consent.approval_ref,work.input_sha256]);
 const probe=prepareManagerLocalGenericSowingAssetV1({pool,writerPool,installation,consent,current:()=>live,serviceCurrent:async()=>live,readAdmission:()=>a,fieldSource,journal});
 assert(await probe.fieldWork.ports.readCurrentModeledSowingProof({plan,source_event_ref:cp.source_event_ref,consent:measureConsent}));
 await db.exec('BEGIN');await query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[marker,new Date().toISOString(),'test-only/independent-modeled-sowing-run/v1',JSON.stringify({type:'modeled_sowing_run_started_v1',payload:{unknown:true}})]);
 assert.equal(await probe.fieldWork.emitModeledDeviceReceipt(work),null);
 assert.equal(Number((await query("SELECT count(*) n FROM facts WHERE record_json->>'type'='modeled_sowing_run_proof_v1'")).rows[0].n),0);
 await db.exec('ROLLBACK');await probe.close();

 const refq=await asset.fieldWork.emitModeledDeviceReceipt(work);assert(refq);const run=await asset.fieldWork.ports.readCurrentModeledSowingRun(work);assert(run.completed_at_ms-run.started_at_ms>=100);assert.equal(run.observed_quantity,1000);assert.equal(Number((await query("SELECT count(*) n FROM facts WHERE record_json->>'type'='modeled_sowing_run_started_v1'")).rows[0].n),1);
 assert.equal(await asset.fieldWork.emitModeledDeviceReceipt(work),null);const result=await verifyManagerSimulatedMeasureReceiptV1(work,measureConsent,ports);assert.equal(result.status,'SIMULATED_OBSERVED',JSON.stringify(result));
 assert.equal(await asset.fieldWork.applyModeledReceipt(result.receipt),null);await retain('WORK_RECEIPT',{kind:'WORK_RECEIPT',receipt:result.receipt});
 const placement=await asset.fieldWork.applyModeledReceipt(result.receipt);assert(placement);assert.equal(await asset.fieldWork.applyModeledReceipt(result.receipt),placement);assert(await asset.fieldWork.confirmModeledReceiptEffect(result.receipt));
 const after=await asset.planning.readSimulatedResources(req);assert.equal(after?.rows[0].available_quantity,4000);assert.equal(await readStock(),4000);
 if(combined){
  const proof=await asset.fieldWork.readModeledSowingEffectProof(result.receipt);assert(proof);assert.equal(proof.sowing_receipt_id,result.receipt.receipt_id);
  const rows=(await query("SELECT fact_id,source,record_json,occurred_at FROM facts WHERE source='test-only/independent-modeled-sowing-effect/v1'")).rows;
  assert.equal(rows.length,1);const e=rows[0].record_json.payload,{content_sha256,...body}=e;
  assert.equal(content_sha256,digest(body));assert.equal(rows[0].fact_id,'model-sowing-effect-'+content_sha256);assert.equal(proof.sowing_effect_sha256,content_sha256);
  assert.equal(e.stock_before,5000);assert.equal(e.stock_after,4000);assert.equal(e.placement_event_ref,placement);
  const raws=(await query('SELECT fact_id,source,record_json FROM facts WHERE fact_id=ANY($1::text[])',[[e.stock_before_ref,e.stock_after_ref,e.placement_token_ref,e.placed_count_ref,e.placement_event_ref]])).rows;assert.equal(raws.length,5);
  assert.equal(raws.find(r=>r.fact_id===e.stock_before_ref).record_json.payload.value,5000);
  assert.equal(raws.find(r=>r.fact_id===e.stock_after_ref).record_json.payload.value,4000);
  // Completed custody is immutable history, not dependent on a new sowing
  // science window or fresh stock telemetry. Current owner/native binding
  // and exact retained raw bytes still have to verify.
  lotLive=false;assert.deepEqual(await asset.fieldWork.readModeledSowingEffectProof(result.receipt),proof);lotLive=true;
  const altered=structuredClone(result.receipt);altered.simulated_observed_quantity++;assert.equal(await asset.fieldWork.readModeledSowingEffectProof(altered),null);
  await db.exec('BEGIN');await query("INSERT INTO facts SELECT 'duplicate-settlement',occurred_at,source,record_json FROM facts WHERE fact_id=$1",[rows[0].fact_id]);assert.equal(await asset.fieldWork.readModeledSowingEffectProof(result.receipt),null);await db.exec('ROLLBACK');
  await db.exec('BEGIN');await query(thermalInfrastructure?"UPDATE facts SET record_json='{}'::jsonb WHERE fact_id=$1":"DELETE FROM facts WHERE fact_id=$1",[e.stock_before_ref]);assert.equal(await asset.fieldWork.readModeledSowingEffectProof(result.receipt),null);await db.exec('ROLLBACK');
  assert.deepEqual(await asset.fieldWork.readModeledSowingEffectProof(result.receipt),proof);
  if(thermalInfrastructure){
   // Existing real MCFT writer/read-only reader, original retained work
   // receipt and independent seed effect. Only the model world's raw
   // temperatures are inputs; no stage, Kc, dose, receipt or effect is seeded.
   const world={scope:full,approval_ref:'TEST_ONLY-independent-post-settlement-ambient',approved_at_ms:now,valid_until_ms:until,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,source_semantics:'INDEPENDENT_POST_SETTLEMENT_MODELED_ENVIRONMENT_NOT_ACTUAL_WEATHER',weather_device_id:weather,model_start_day:'2027-05-10',model_end_day:'2027-10-01',day_interval_ms:10000,max_age_ms:90000,publication_schedule:{semantics:'INDEPENDENT_PREDECLARED_MODELED_DAY_PUBLICATION_NOT_WORK_TRIGGERED',pause_after_count:2,resume_at_ms:until-1000},daily_extrema:[{min_temp_f:58,max_temp_f:80},{min_temp_f:59,max_temp_f:81},{min_temp_f:60,max_temp_f:82}]};
   let weatherCurrent=true;
   const currentReceipt=async()=>{const j=await journal.readWorkReceiptState();return !j.work_pending&&j.work_receipts.length===1?j.work_receipts[0]:null;};
   let proofReads=0, dateReads=0, dateCurrent=true,revokeWithinDate=false,proofGate=null;
   const readProof=async r=>{proofReads++;if(proofGate){const g=proofGate;proofGate=null;g.entered();await g.wait;}return asset.fieldWork.readModeledSowingEffectProof(r);};
   const registry=createManagerLocalRegisteredSettledThermalV1({supportsIndependentPolicy:()=>weatherCurrent,readWorldAdmission:()=>world,assertWorldAdmissionCurrent:({world:a})=>weatherCurrent&&digest(a)===digest(world),readOriginalModeledSowingDay:async ({receipt,proof:p,readModeledSowingEffectProof:readCurrent})=>{dateReads++;const checked=dateCurrent&&digest(receipt)===digest(result.receipt)&&p&&digest(p)===digest(await readCurrent(receipt));if(revokeWithinDate)weatherCurrent=false;return checked?world.model_start_day:null;},readCurrentTransactionContext:()=>null});
   const thermalOptions={infrastructure:thermalInfrastructure,profile,consent,current:()=>live,serviceCurrent:()=>true,readAdmission:()=>({modeled_work:consent}),installation,readCurrentSowingReceipt:currentReceipt,readModeledSowingEffectProof:readProof,readCurrentThermalIdentity:async()=>({scope,program_fact_id,crop_code:'CORN',region:'CA-MB',product_type:'GRAIN_MAIZE',cultivar_id:'TEST_ONLY-cultivar',season_start:'2027-05-01',season_end:'2027-10-31'})};const thermal=await registry.prepareSource(thermalOptions);assert(thermal);

   t.after(()=>thermal.close());
   const rawCounts=async()=>Number((await query("SELECT count(*) n FROM facts WHERE source='test-only/independent-post-settlement-thermal/v1' AND record_json->>'type'='modeled_post_settlement_thermal_day_v1'")).rows[0].n);
   // Invalidate independent placement raw bytes before first environmental
   // retention. No temperature day may be minted against invalid effect.
   await query("UPDATE facts SET record_json='{}'::jsonb WHERE fact_id=$1",[e.stock_before_ref]);
   assert.equal(await thermal.refresh(),null);assert.equal(await rawCounts(),0);
   const original=raws.find(r=>r.fact_id===e.stock_before_ref);
   await query('UPDATE facts SET record_json=$2::jsonb WHERE fact_id=$1',[original.fact_id,JSON.stringify(original.record_json)]);
   assert.deepEqual(await asset.fieldWork.readModeledSowingEffectProof(result.receipt),proof);
   const settle=proof.sowing_effect_retained_at_ms;
   // Real active read, not a mocked source result. Explicit writer is
   // requested while the original proof read is deliberately waiting.
   const overlap=async({revoke=false,close=false,source=thermal,beforeRelease}={})=>{
    let entered,release;const arrived=new Promise(ok=>entered=ok),wait=new Promise(ok=>release=ok);
    proofGate={entered,wait};const reader=source.readCurrentSettledThermalHistory();await arrived;
    const a=source.refresh(),b=source.refresh();await new Promise(ok=>setImmediate(ok));
    if(revoke)weatherCurrent=false;if(close)source.close();if(beforeRelease)await beforeRelease();release();
    return Promise.all([reader,a,b]);
   };
   assert(Date.now()<settle+10000);assert.deepEqual(await overlap(),[null,null,null]);assert.equal(await rawCounts(),0);
   while(Date.now()<settle+20001)await new Promise(ok=>setTimeout(ok,50));
   assert.equal(await thermal.readCurrentSettledThermalHistory(),null);assert.equal(await rawCounts(),0,'read-only must not publish overdue days');
   assert.deepEqual(await overlap({revoke:true}),[null,null,null]);assert.equal(await rawCounts(),0);weatherCurrent=true;
   const closedSource=await registry.prepareSource(thermalOptions);assert(closedSource);assert.deepEqual(await overlap({close:true,source:closedSource}),[null,null,null]);assert.equal(await rawCounts(),0);
   proofReads=0;dateReads=0;const start=performance.now();const [readResult,writeResult,joined]=await overlap();assert.equal(readResult,null);
   console.log('MCFT_READER_WRITER_OVERLAP_REAL_PG',{read_only_initial_result:readResult===null,writer_current:!!writeResult,joined_same:JSON.stringify(writeResult)===JSON.stringify(joined),retained_days:await rawCounts(),proofReads,dateReads});
   assert.deepEqual(writeResult,joined);assert(writeResult,'explicit writer request cannot be swallowed by active read-only run');assert.equal(await rawCounts(),2);
   const snapshot=writeResult;console.log('MCFT_SAME_CONTEXT_PROOF_READS',{proofReads,dateReads,elapsed_ms:performance.now()-start});assert.equal(proofReads,6);assert.equal(dateReads,3);assert(snapshot,'independent ambient history missing after original settled sow effect');
   assert.equal(snapshot.days.length,2);
   assert.equal(snapshot.sowing_effect_proof.sowing_effect_sha256,proof.sowing_effect_sha256);
   assert.equal(await rawCounts(),2);
   assert(snapshot.days.every(x=>x.actual_observed_at_ms>settle));
   // Repeat the actual retained history through the normal host composition:
   // its receipt reader already reads the independent seed proof. The
   // combined same-call port removes precisely the second identical check.
   let pairInvalid=false;
   const {readCurrentSettledSowingOriginWithProofV1}=await import('./manager-local-isolated-sowing-work.mjs');
   const {readPostSowingHistoricalSettlementV1}=await import('./manager-local-post-sowing-capabilities.mjs');
   const currentOriginPair=()=>readCurrentSettledSowingOriginWithProofV1({current:()=>live,isJoint:false,isBand:false,readWorkReceiptState:()=>journal.readWorkReceiptState(),readModeledSowingEffectProof:readProof});
   const freshPair=async()=>{const v=await readPostSowingHistoricalSettlementV1({consent,live:()=>live,serviceCurrent:()=>true,readSettledSowingOriginWithProof:currentOriginPair,readModeledSowingEffectProof:readProof});return v?{receipt:v.receipt,proof:pairInvalid?{...v.proof,sowing_receipt_id:'foreign'}:v.proof}:null;};
   const hostReceipt=async()=>(await freshPair())?.receipt??null;
   const legacy=await registry.prepareSource({...thermalOptions,readCurrentSowingReceipt:hostReceipt}),paired=await registry.prepareSource({...thermalOptions,readCurrentSowingReceipt:hostReceipt,readCurrentSowingSettlement:freshPair});
   assert(legacy);assert(paired);
   t.after(()=>{legacy.close();paired.close();});
   proofReads=0;const legacyStart=performance.now(),legacyResult=await legacy.readCurrentSettledThermalHistory(),legacyProfile={proof_reads:proofReads,elapsed_ms:Math.ceil(performance.now()-legacyStart)};
   proofReads=0;const pairedStart=performance.now(),pairedResult=await paired.readCurrentSettledThermalHistory(),pairedProfile={proof_reads:proofReads,elapsed_ms:Math.ceil(performance.now()-pairedStart)};
   assert.deepEqual(legacyResult,snapshot);assert.deepEqual(pairedResult,snapshot);assert.equal(await rawCounts(),2);
   console.log('MCFT_FRESH_SETTLEMENT_PAIR_REAL_PG_PROFILE',{legacy:legacyProfile,paired:pairedProfile});
   assert.equal(legacyProfile.proof_reads,6);assert.equal(pairedProfile.proof_reads,4);
   pairInvalid=true;assert.equal(await paired.readCurrentSettledThermalHistory(),null);assert.equal(await rawCounts(),2);pairInvalid=false;
   assert.deepEqual(await paired.readCurrentSettledThermalHistory(),snapshot);legacy.close();paired.close();

   dateCurrent=false;assert.equal(await thermal.refresh(),null);assert.equal(await rawCounts(),2);dateCurrent=true;
   revokeWithinDate=true;assert.equal(await thermal.refresh(),null);assert.equal(await rawCounts(),2);assert.equal(thermal.assertCurrentSettledThermalHistory(snapshot),false);revokeWithinDate=false;weatherCurrent=true;
   weatherCurrent=false;assert.equal(await thermal.refresh(),null);assert.equal(thermal.assertCurrentSettledThermalHistory(snapshot),false);
   assert.equal(await rawCounts(),2);
   weatherCurrent=true;
   const restored=await thermal.refresh();assert.deepEqual(restored,snapshot);assert.equal(await rawCounts(),2);
   // Two retained days are current; the third independent source day is
   // predeclared beyond this local run. An overlapping no-work refresh must
   // not invalidate the same reader's exact snapshot at promise handoff.
   assert(Date.now()<world.publication_schedule.resume_at_ms);
   let handoffEntered,handoffRelease;
   const handoffArrived=new Promise(ok=>handoffEntered=ok),handoffWait=new Promise(ok=>handoffRelease=ok);
   proofGate={entered:handoffEntered,wait:handoffWait};
   const finalReader=thermal.readCurrentSettledThermalHistory();await handoffArrived;
   const finalWriter=thermal.refresh(),finalWriterJoined=thermal.refresh();
   handoffRelease();const finalRead=await finalReader;
   const exactCurrentAtReaderReturn=thermal.assertCurrentSettledThermalHistory(finalRead);
   const [finalWrite,finalJoined]=await Promise.all([finalWriter,finalWriterJoined]);
   console.log('TEST_ONLY_SETTLED_READ_QUEUED_WRITER_IMMEDIATE_CURRENT',{exact_current_at_reader_return:exactCurrentAtReaderReturn,reader_days:finalRead?.days.length,writer_days:finalWrite?.days.length,retained_days:await rawCounts(),scheduled_days:world.daily_extrema.length,next_due_ms:world.publication_schedule.resume_at_ms});
   assert.deepEqual(finalRead,restored);assert.deepEqual(finalWrite,restored);assert.deepEqual(finalJoined,restored);
   assert.equal(exactCurrentAtReaderReturn,true,'unchanged queued writer must not invalidate fresh reader at handoff');
   weatherCurrent=false;assert.equal(thermal.assertCurrentSettledThermalHistory(finalRead),false);weatherCurrent=true;
   world.daily_extrema[0].min_temp_f++;assert.equal(thermal.assertCurrentSettledThermalHistory(finalRead),false);world.daily_extrema[0].min_temp_f--;
   assert.deepEqual(await overlap({beforeRelease:()=>query("UPDATE facts SET record_json='{}'::jsonb WHERE fact_id=$1",[original.fact_id])}),[null,null,null]);assert.equal(thermal.assertCurrentSettledThermalHistory(finalRead),false);assert.equal(await rawCounts(),2);
   await query('UPDATE facts SET record_json=$2::jsonb WHERE fact_id=$1',[original.fact_id,JSON.stringify(original.record_json)]);
   assert.deepEqual(await thermal.readCurrentSettledThermalHistory(),restored);
   // The original MCFT settled-source consumer must not start a second
   // independent read while ADR is still finishing the first read's exact
   // identity proof. Actual native settled thermal and original adapter are
   // used here; fixture phenotype identity is NOT a stage or scientific grant.
   const {readSettledI1DirectEvidenceV1}=await import('./manager-local-registered-settled-i1-environment.mjs');
   const {readCurrentGenericSettledSourceV1}=await import('./manager-local-i1-closed-hour-simulation.mjs');
   const target={...full,zone_id:'TEST_ONLY-zone'},H=new Date(Math.ceil(Date.now()/3600000)*3600000).toISOString(),modelPhenotype={scope:target},modelIdentity={scope:target};
   let identityEntered,identityRelease;const identityArrived=new Promise(ok=>identityEntered=ok),identityWait=new Promise(ok=>identityRelease=ok);
   const direct=readSettledI1DirectEvidenceV1({request:{scope:target,logical_time:H,program:{fact_id:program_fact_id}},target,live:()=>live,serviceCurrent:()=>true,settledThermalSource:thermal,phenotype:{readCurrentPhenotype:()=>modelPhenotype},getIdentity:async()=>{identityEntered();await identityWait;return modelIdentity;},observedCurrent:r=>thermal.assertCurrentSettledThermalHistory(r.settledSnapshot)&&r.phenotype===modelPhenotype&&r.cropIdentity===modelIdentity});
   await identityArrived;
   let secondRelease;const secondWait=new Promise(ok=>secondRelease=ok);proofGate={entered:()=>{},wait:secondWait};let requestedStage=0;
   const competing=readCurrentGenericSettledSourceV1({scope:target,logical_time:H,target,currentLogicalHour:()=>H,sourceApprovalRef:world.approval_ref,settledThermalSource:thermal,readCurrentSettledStage:async()=>{requestedStage++;await direct;return null;},assertCurrentSettledStage:()=>false,valid:()=>live});
   await new Promise(ok=>setImmediate(ok));identityRelease();const directResult=await direct;
   proofGate=null;secondRelease();const competingResult=await competing;
   console.log('D128_PURE_READER_MCFT_SEAM_REAL_PG',{direct_current:!!directResult,competing_stage_requests:requestedStage,fixture_stage_created:false,retained_days:await rawCounts()});
   assert(directResult,'same-H MCFT request must not invalidate the exact current native thermal read while ADR finishes');assert.deepEqual(directResult.settledSnapshot,restored);assert.equal(competingResult,null,'no science stage is created by this seam fixture');assert.equal(await rawCounts(),2);
   // A normal independent outer refresh can begin after ADR acquired its
   // exact thermal/phenotype pair, while current identity is still reading.
   // Use actual PG retention and original source's in-flight proof; no clock
   // or source changes in the positive case, and never accept a withdrawn one.
   const readDuringRefresh=async(revoke=false)=>{
    let enteredIdentity,releaseIdentity,enteredRefresh,releaseRefresh;
    const idArrived=new Promise(ok=>enteredIdentity=ok),idWait=new Promise(ok=>releaseIdentity=ok),refreshArrived=new Promise(ok=>enteredRefresh=ok),refreshWait=new Promise(ok=>releaseRefresh=ok);
    const result=readSettledI1DirectEvidenceV1({request:{scope:target,logical_time:H,program:{fact_id:program_fact_id}},target,live:()=>live,serviceCurrent:()=>true,settledThermalSource:thermal,phenotype:{readCurrentPhenotype:()=>modelPhenotype},getIdentity:async()=>{enteredIdentity();await idWait;return modelIdentity;},observedCurrent:r=>thermal.assertCurrentSettledThermalHistory(r.settledSnapshot)&&r.phenotype===modelPhenotype&&r.cropIdentity===modelIdentity});
    await idArrived;proofGate={entered:enteredRefresh,wait:refreshWait};const refresh=thermal.refresh();await refreshArrived;
    assert.equal(thermal.assertCurrentSettledThermalHistory(restored),false,'in-flight fresh source must fail closed before independent reread finishes');
    if(revoke)weatherCurrent=false;releaseIdentity();await new Promise(ok=>setImmediate(ok));releaseRefresh();
    const [adr,fresh]=await Promise.all([result,refresh]);return {adr,fresh};
   };
   const sameRefresh=await readDuringRefresh();assert.deepEqual(sameRefresh.fresh,restored);assert(sameRefresh.adr,'same exact source refresh cannot permanently lose the current ADR input');assert.deepEqual(sameRefresh.adr.settledSnapshot,restored);assert.equal(await rawCounts(),2);
   const deniedRefresh=await readDuringRefresh(true);assert.equal(deniedRefresh.adr,null);assert.equal(deniedRefresh.fresh,null);weatherCurrent=true;assert.deepEqual(await thermal.refresh(),restored);
   console.log('TEST_ONLY_ADR_DIRECT_CURRENT_DURING_REAL_PG_REFRESH',{same_exact_snapshot:!!sameRefresh.adr,revoked_denied:deniedRefresh.adr===null,retained_days:await rawCounts(),fixture_phenotype:true});
   // Exercise the second, native-source handoff using the same original PG
   // thermal provider. This port fixture does not create a scientific stage,
   // scientific authority, source publication or irrigation result.
   const handoffStage={status:'STAGE_KC_READY',scope:target,program_fact_id,logical_time:H,settled_source_snapshot_sha256:restored.content_sha256};
   async function nativeDuringRefresh(revoke){
    let reached,release;const entered=new Promise(r=>reached=r),gate=new Promise(r=>release=r);
    proofGate={entered:reached,wait:gate};const refreshing=thermal.refresh();await entered;
    const pending=readCurrentGenericSettledSourceV1({scope:target,logical_time:H,target,currentLogicalHour:()=>H,sourceApprovalRef:world.approval_ref,settledThermalSource:thermal,
     readCurrentSettledStage:()=>({snapshot:restored,stage:handoffStage}),
     assertCurrentSettledStage:(value,snapshot)=>digest(value)===digest(handoffStage)&&thermal.assertCurrentSettledThermalHistory(snapshot),valid:()=>live&&weatherCurrent});
    if(revoke)weatherCurrent=false;await new Promise(r=>setImmediate(r));release();proofGate=null;
    const [native,fresh]=await Promise.all([pending,refreshing]);return {native,fresh};
   }
   const joinedNative=await nativeDuringRefresh(false);assert.deepEqual(joinedNative.fresh,restored);assert.deepEqual(joinedNative.native?.snapshot,restored);assert.equal(await rawCounts(),2);
   const deniedNative=await nativeDuringRefresh(true);assert.equal(deniedNative.native,null);assert.equal(deniedNative.fresh,null);weatherCurrent=true;assert.deepEqual(await thermal.refresh(),restored);
   console.log('TEST_ONLY_NATIVE_SOURCE_HANDOFF_REAL_PG_REFRESH',{same_exact_snapshot:!!joinedNative.native,revoked_denied:deniedNative.native===null,retained_days:await rawCounts(),scientific_stage_fixture_only:true,native_publication:false,physical_execution:false});
   console.log('POST_SETTLEMENT_NATIVE_MCFT_THERMAL_PASS',{retained_days:restored.days.length,matched_sowing_receipt:true,missing_effect_blocked:true,source_interrupted:true,source_restored:true,duplicate_days:0,test_only:true,physical_execution:false});
  }
 }else {assert.equal(asset.fieldWork.readModeledSowingEffectProof,undefined);assert.equal(Number((await query("SELECT count(*) n FROM facts WHERE source='test-only/independent-modeled-sowing-effect/v1'")).rows[0].n),0);}

 managerReadCurrent=false;await managerGet(path,403);await managerGet(metadataPath,403);managerReadCurrent=true;
 await managerGet(path.replace('/A/','/B/'),403);
 f.revoke();await managerGet(path,403);
 live=false;assert.equal(await asset.planning.readSimulatedResources(req),null);assert.equal(await asset.fieldWork.confirmModeledReceiptEffect(result.receipt),false);
 console.log('PASS_NATIVE_MANAGER_CONNECTED_SEEDER_BALANCE_TEST_ONLY',{connected_by_collection_confirmation:1,technical_fields_entered:0,manager_directory_stock_before:5000,manager_directory_stock_after:4000,verified_modeled_placed:1000,resource_reader_stock_after:after.rows[0].available_quantity,manager_read_revocation_denied:true,foreign_field_denied:true,connection_revocation_denied:true,fixture_journal_not_autonomous_host:true,physical_execution:false,actual_consumption:false});
 console.log('PASS_GENERIC_SOWING_ASSET_NATIVE',{seed_qty:1000,initial:5000,remaining:4000,modeled_placed:1000,actual_elapsed_ms:run.completed_at_ms-run.started_at_ms,one_original_run:true,actual_consumption:false});
});
