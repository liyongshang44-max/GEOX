import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {createHash} from 'node:crypto';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {createManagerAuthorizerV1} from '../src/auth/manager_authority_v1.ts';
import {registerManagerSimulatedDeviceConnectionV1} from '../src/routes/fields_v1.ts';
import {createManagerSimulatedDeviceConnectionFixtureV1} from './manager_simulated_device_connection_fixture.mjs';
import {appendSkillDefinitionFact,appendSkillBindingFact} from '../src/domain/skill_registry/facts.ts';
import {SIMULATED_RESOURCE_READ_CAPABILITY_V1,SIMULATED_REVIEW_SOURCE_READ_CAPABILITY_V1,SIMULATED_REVIEW_SOURCE_ROLES_V1,createManagerConnectedSimulatedResourcePlanningPortV1} from '../src/services/manager_simulated_device_resource_reader_v1.ts';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
import {validManagerLocalGenericSowingDeviceAdmissionV1,validManagerLocalCommonInstallationAdmissionV1,resolveManagerLocalCommonInstallationV1,prepareManagerLocalCommonDevicesV1,currentManagerLocalCommonInstallationStateV1,createNativeSimulatedDeviceBindingReaderV1} from '../../../scripts/product/e2e01/manager-local-simulated-devices.mjs';
import {createManagerLocalRegisteredCommonDeviceProviderV1} from '../../../scripts/product/e2e01/manager-local-post-sowing-capabilities.mjs';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const sha=x=>createHash('sha256').update(x).digest('hex');
const harvestRoles=['HARVEST_KERNEL','HARVEST_PHENOLOGY','HARVEST_ACCESS','HARVEST_WEATHER','HARVEST_EQUIPMENT','HARVEST_RISK','HARVEST_CALIBRATION','HARVEST_TRANSPORT','HARVEST_RECEPTION','HARVEST_DRYING','HARVEST_STORAGE'];
const roleSets={SOWING:['SEED_STOCK'],SPRING_BAND_N:['N_STOCK'],P_SIDE_BAND_SYNC:['P_STOCK'],IRRIGATION:['ROOTZONE_PROBE','WEATHER_STATION','WATER_RESERVOIR'],IRRIGATION_PHENOLOGY:['IRRIGATION_PHENOLOGY'],HARVEST:harvestRoles,HARVEST_A:harvestRoles.map(r=>r==='HARVEST_PHENOLOGY'?'HARVEST_PHENOLOGY_A':r)};
const templates={SEED_STOCK:'simulated_seed_drill',N_STOCK:'simulated_fertilizer_applicator',P_STOCK:'simulated_phosphorus_applicator',ROOTZONE_PROBE:'soil_probe',WEATHER_STATION:'ambient_node',WATER_RESERVOIR:'flow_meter'};
const id=role=>'TEST_ONLY-'+role,profile={scope:{tenant_id:'test-tenant',project_id:'test-project',group_id:'test-group'},field_id:'A',subject:'test-subject'},scope={...profile.scope,field_id:profile.field_id},actor_id='fdw_'+profile.subject,approval_ref='TEST_ONLY-common-connection',install='TEST_ONLY-common-installation',installActor='TEST_ONLY-device-installer-'+sha(install).slice(0,16);
const stockLimits=[{candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:100000,max_cost:1000,currency:'EUR'},{candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:1000,max_cost:1000,currency:'EUR'},{candidate_id:'P_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:1000,max_cost:1000,currency:'EUR'}];
const allFlags={status:'ACTIVE',mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,action_authority:false};
const owner=(now,kinds=Object.keys(roleSets).filter(k=>k!=='HARVEST_A'))=>{
 const until=now+120000,work={generic_capability_set_approval_ref:'TEST_ONLY-capability-set',generic_capability_kinds:['SOWING','SPRING_BAND_N','P_SIDE_BAND_SYNC','IRRIGATION','HARVEST'],generic_sowing_approval_ref:'TEST_ONLY-sow-work',generic_spring_band_n_approval_ref:'TEST_ONLY-N-work',generic_joint_side_band_p_approval_ref:'TEST_ONLY-P-work',generic_model_approval_ref:'TEST_ONLY-water-work',generic_model_allowed_kinds:['IRRIGATION'],generic_model_max_cost:100,generic_model_currency:'EUR',max_model_water_m3:100,max_model_operations:2,generic_harvest_approval_ref:'TEST_ONLY-harvest-work',generic_harvest_observation_approval_ref:'TEST_ONLY-harvest-observation',generic_harvest_world_ref:'TEST_ONLY-harvest-world',generic_harvest_max_operations:2,generic_harvest_max_total_kg:1000,generic_harvest_cost_semantics:'UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY',harvest_crop_code:'CORN',generic_model_combination_approval_ref:'TEST_ONLY-serial-combination',generic_model_combination_resource_policy:'SERIAL_EXACT_CURRENT_RESOURCE_PARTITION_TEST_ONLY',work_limits:stockLimits};
 const band=(kind,role)=>({device_id:id(role),approval_ref:'TEST_ONLY-'+kind+'-geometry',source_approval_ref:'TEST_ONLY-'+kind+'-source',resource_approval_ref:'TEST_ONLY-'+kind+'-resource',source_original_sha256:sha(kind),initial_stock_kg:500,unit_price:.5,currency:'EUR',ready:true,band_depth_cm:8,band_width_cm:3,band_spacing_cm:75,throughput_kg_h:4000,duration_ms:120000,max_age_ms:360000,minimum_device_run_ms:100});
 const d={purpose:'FIELD_SIMULATED_SOWING_DEVICE_TEST_ONLY',status:'ACTIVE',approval_ref,installation_approval_ref:install,resource_approval_ref:'TEST_ONLY-seed-resource',source_approval_ref:'TEST_ONLY-SOWING-source',valid_until_ms:until,seed_drill_id:id('SEED_STOCK'),seed:{lot_code:'TEST_ONLY-lot',initial_stock:100000,ready:true,unit_price:.01,currency:'EUR',throughput_seeds_per_h:400000,minimum_device_run_ms:100,duration_ms:900000,max_age_ms:1800000,source_original_sha256:sha('SOWING')},spring_band_n:band('SPRING_BAND_N','N_STOCK'),side_band_p:{...band('P_SIDE_BAND_SYNC','P_STOCK'),band_side_offset_cm:5,joint_source_approval_ref:'TEST_ONLY-independent-joint',duration_ms:900000,max_age_ms:1800000}};
 const partitions=kinds.map(kind=>({kind,source_approval_ref:'TEST_ONLY-'+kind+'-source',source_ref:'TEST_ONLY-source-'+kind,source_sha256:sha(kind),device_ids:roleSets[kind].map(id)}));
 const body={...allFlags,schema:'geox.local-owner-common-native-device-installation.v1',scope,actor_id,owner_ref:'TEST_ONLY-owner',capability_set_approval_ref:work.generic_capability_set_approval_ref,connection_approval_ref:approval_ref,installation_approval_ref:install,resource_approval_ref:'TEST_ONLY-common-install-resource',valid_until_ms:until,partitions};
 return {...allFlags,reference_only:false,approval_ref:'TEST_ONLY-owner',expires_at:new Date(until).toISOString(),modeled_work:work,sowing_devices:d,common_device_installation:{...body,content_sha256:digest(body)}};
};
const seal=a=>{const {content_sha256,...body}=a.common_device_installation;a.common_device_installation={...body,content_sha256:digest(body)};return a;};
function grantFor(a){const roles=a.common_device_installation.partitions.flatMap(p=>roleSets[p.kind]);return {...scope,actor_id,approval_ref,status:'ACTIVE',mode:'TEST_ONLY',valid_until:a.expires_at,device_ids:roles.map(id),device_roles:Object.fromEntries(roles.map(role=>[id(role),{role,template_code:templates[role]??'simulated_review_source',installation_actor_id:installActor,installation_approval_ref:install}]))};}
function bindings(a,readCommonGrant){return a.common_device_installation.partitions.map(p=>()=>{const g=readCommonGrant();return g?{kind:p.kind,source_approval_ref:p.source_approval_ref,source_ref:p.source_ref,source_sha256:p.source_sha256,grant:{...g,device_ids:p.device_ids,device_roles:Object.fromEntries(p.device_ids.map(id=>[id,g.device_roles[id]]))}}:null;});}
test('full owner capabilities need actual independent common source partitions; missing sources never mint a device or block an admitted subset',()=>{
 const now=Date.now(),a=owner(now),readCommonGrant=()=>grantFor(a),readPartGrants=bindings(a,readCommonGrant),cfg={admission:a,profile,readCommonGrant,readPartGrants,clock:()=>now};
 assert(validManagerLocalCommonInstallationAdmissionV1(a,now));assert(validManagerLocalGenericSowingDeviceAdmissionV1(a,now));const plan=resolveManagerLocalCommonInstallationV1(cfg);assert(plan);assert.equal(plan.specs.length,18);assert.equal(plan.grant.device_ids.length,18);
 const subset=owner(now,['SOWING','SPRING_BAND_N','P_SIDE_BAND_SYNC']),sub=()=>grantFor(subset);assert.equal(resolveManagerLocalCommonInstallationV1({...cfg,admission:subset,readCommonGrant:sub,readPartGrants:bindings(subset,sub)}).specs.length,3);assert(!sub().device_ids.includes(id('WATER_RESERVOIR')));
 for(const mutate of [z=>delete z.common_device_installation,z=>z.common_device_installation.partitions[0].source_sha256='a'.repeat(64),z=>z.common_device_installation.partitions[1].device_ids[0]=id('SEED_STOCK'),z=>z.common_device_installation.partitions[3].source_approval_ref=z.modeled_work.generic_model_approval_ref,z=>z.common_device_installation.partitions.shift(),z=>z.common_device_installation.valid_until_ms=now-1]){let z=structuredClone(a);mutate(z);if(z.common_device_installation)seal(z);const g=()=>z.common_device_installation?grantFor(z):null;assert.equal(resolveManagerLocalCommonInstallationV1({...cfg,admission:z,readCommonGrant:g,readPartGrants:z.common_device_installation?bindings(z,g):[]}),null);}
 const expired=readPartGrants.slice();expired[3]=()=>null;assert.equal(resolveManagerLocalCommonInstallationV1({...cfg,readPartGrants:expired}),null);
 const wrong=readPartGrants.slice();wrong[4]=()=>({...readPartGrants[4](),source_ref:'TEST_ONLY-foreign-source'});assert.equal(resolveManagerLocalCommonInstallationV1({...cfg,readPartGrants:wrong}),null);
});
test('same synchronous full 18-device six-partition installation reads owner 3 to 2 and originals 18 to 12, preserving both grant brackets and every current original',()=>{
 const now=Date.now(),a=owner(now,Object.keys(roleSets).filter(k=>k!=='HARVEST')),originals=new Map(a.common_device_installation.partitions.map(p=>[p.source_ref,Buffer.from(p.kind)]));
 let wall=now,change=null,reads,restored=null;const reset=()=>{reads={owner:0,original:0,original_bytes:0,common:0,part:0};};reset();
 const provider=createManagerLocalRegisteredCommonDeviceProviderV1({clock:()=>wall,readInstallationAdmission:()=>a.common_device_installation,
  readIndependentPartitionOriginal:ref=>{reads.original++;const bytes=change==='ORIGINAL'&&reads.original===7?Buffer.from('tampered'):originals.get(ref);reads.original_bytes+=bytes.length;return bytes;},
  readNativeConnectionGrant:()=>{reads.common++;return change==='COMMON'&&reads.common===2?null:grantFor(a);},
  readIndependentPartitionGrant:({partition})=>{reads.part++;if(change==='PART'&&reads.part===7)return null;const g=grantFor(a);return {kind:partition.kind,source_ref:partition.source_ref,source_sha256:partition.source_sha256,source_approval_ref:partition.source_approval_ref,grant:{...g,device_ids:partition.device_ids,device_roles:Object.fromEntries(partition.device_ids.map(id=>[id,g.device_roles[id]]))}};}});
 const args={profile,readAdmission:()=>{reads.owner++;if(change==='EXPIRE'&&reads.owner===2)wall=Date.parse(a.expires_at);const c=change==='STALE'?restored:provider.readAdmission({profile,policy:a.modeled_work});if(!c)return null;restored=c;return {...a,approval_ref:change==='OWNER'&&reads.owner===2?'TEST_ONLY-foreign-owner':a.approval_ref,common_device_installation:c};}};
 const legacy=()=>{const admission=args.readAdmission();return resolveManagerLocalCommonInstallationV1({admission,profile,readCurrentSnapshot:()=>provider.readCurrentSnapshot(args),clock:()=>wall});};
 const initialPlan=legacy();assert(initialPlan);assert.equal(initialPlan.specs.length,18);const baseline={...reads};assert.equal(baseline.owner,3);assert.equal(baseline.original,18);assert.equal(baseline.common,2);assert.equal(baseline.part,12);
 const current=()=>currentManagerLocalCommonInstallationStateV1({initial:a,initialPlan,profile,readCurrentAdmissionSnapshot:()=>provider.readCurrentAdmissionSnapshot(args),clock:()=>wall});
 reset();assert.equal(current(),true);const optimized={...reads};assert.equal(optimized.owner,2);assert.equal(optimized.original,12);assert.equal(optimized.original_bytes*3,baseline.original_bytes*2);assert.equal(optimized.common,2);assert.equal(optimized.part,12);
 for(const v of ['ORIGINAL','COMMON','PART','OWNER','EXPIRE']){reset();change=v;wall=now;assert.equal(current(),false,v);}
 wall=now;change='STALE';reset();const first=a.common_device_installation.partitions[0];originals.set(first.source_ref,Buffer.from('changed'));assert.equal(current(),false,'stale object cannot replace original');
 originals.set(first.source_ref,Buffer.from(first.kind));change=null;reset();assert.equal(current(),true);assert.deepEqual(reads,optimized);
 // Same actual six-partition, 18-role fixture, both methods repeatedly
 // consume fresh original bytes and grants. Time is illustrative only.
 const trials=40,measure=fn=>{reset();const t=performance.now();for(let i=0;i<trials;i++)assert(fn());return {elapsed_ms:Number((performance.now()-t).toFixed(3)),...reads};};
 const old=measure(legacy),fresh=measure(current);assert.equal(old.owner,3*trials);assert.equal(fresh.owner,2*trials);assert.equal(old.original,18*trials);assert.equal(fresh.original,12*trials);assert.equal(old.common,fresh.common);assert.equal(old.part,fresh.part);
 console.log('FULL_COMMON_SAME_CALL_SOURCE_READS',{trials,baseline:old,optimized:fresh,originals_per_invocation:'18->12',both_grant_brackets_preserved:true,foreign_owner_tamper_expiry_rejected:true,test_only:true,physical_execution:false});
});
test('explicit Manitoba A harvest source variant retains old B one-metric contract and rejects wrong partition identity',()=>{
 const now=Date.now(),a=owner(now,Object.keys(roleSets).filter(k=>k!=='HARVEST')),g=()=>grantFor(a),cfg={admission:a,profile,readCommonGrant:g,readPartGrants:bindings(a,g),clock:()=>now};
 assert.deepEqual(SIMULATED_REVIEW_SOURCE_ROLES_V1.HARVEST_PHENOLOGY.map(([metric,unit])=>[metric,unit]),[['preharvest_black_layer','bool']]);
 assert.deepEqual(SIMULATED_REVIEW_SOURCE_ROLES_V1.HARVEST_PHENOLOGY_A.map(([metric,unit])=>[metric,unit]),[['preharvest_black_layer','bool'],['preharvest_no_premature_frost','bool'],['preharvest_no_premature_disease','bool'],['preharvest_no_premature_death','bool']]);
 const plan=resolveManagerLocalCommonInstallationV1(cfg);assert(plan);assert.equal(plan.specs.length,18);assert(plan.grant.device_ids.includes(id('HARVEST_PHENOLOGY_A')));assert(!plan.grant.device_ids.includes(id('HARVEST_PHENOLOGY')));
 const wrong=()=>{const r=g();r.device_roles[id('HARVEST_PHENOLOGY_A')].role='HARVEST_PHENOLOGY';return r;};assert.equal(resolveManagerLocalCommonInstallationV1({...cfg,readCommonGrant:wrong,readPartGrants:bindings(a,wrong)}),null);
 const both=owner(now),part=a.common_device_installation.partitions.find(x=>x.kind==='HARVEST_A');both.common_device_installation.partitions.push(part);seal(both);assert.equal(validManagerLocalCommonInstallationAdmissionV1(both,now),false);
});
for(const variant of ['HARVEST','HARVEST_A'])test('exact full common plan native registration and ordinary one-batch bind; '+variant+' protected shared installer rejects disposable SQL role',{skip:!pg,timeout:90000},async t=>{
 const {PGlite}=await import(pg),db=new PGlite(),app=Fastify();t.after(async()=>{await app.close();await db.close();});
 const a=owner(Date.now(),Object.keys(roleSets).filter(k=>!['HARVEST','HARVEST_A'].includes(k)||k===variant)),query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};},pool={query,connect:async()=>({query,release(){}})},writerPool={query,connect:pool.connect},installationPool={query,connect:pool.connect};
 await db.exec("CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);CREATE TABLE field_index_v1(tenant_id text,project_id text,group_id text,field_id text,PRIMARY KEY(tenant_id,field_id));INSERT INTO field_index_v1 VALUES('test-tenant','test-project','test-group','A');");
 const readCommonGrant=()=>grantFor(a),readPartGrants=bindings(a,readCommonGrant),cfg={admission:a,profile,readCommonGrant,readPartGrants},plan=resolveManagerLocalCommonInstallationV1(cfg);assert(plan);
 // The new original installer deliberately remains unusable without the
 // existing dedicated isolated DB, port and three protected SQL roles.
 await assert.rejects(()=>prepareManagerLocalCommonDevicesV1({pool,writerPool,installationPool,profile,readAdmission:()=>a,readCommonGrant,readPartGrants}),/ISOLATED_DEVICE_SQL_ROLE_BOUNDARY_REQUIRED/);
 assert.equal(Number((await query('SELECT count(*) n FROM facts')).rows[0].n),0);
 // PGlite exercises exactly the resolved role plan through the same
 // original native onboarding route; no bypass of the protected installer.
 const specs=plan.specs.map(({device_id,display_name,device_template})=>({device_id,display_name,device_template})),batchRoles=Object.fromEntries(plan.specs.map(s=>[s.device_id,s.assigned_role]));
 const fixture=await createManagerSimulatedDeviceConnectionFixtureV1({db,pool,profile:{scope:profile.scope,field_id:'A'},subject:profile.subject,expires:a.expires_at,approvedDevices:specs,batchRoles,installationActor:installActor,installationApprovalRef:install,connectionApprovalRef:approval_ref}),installedResources=new Map();
 for(const x of plan.specs.filter(x=>x.skill)){const kind=x.review?'simulated_review_source_read_v1':'simulated_resource_read_v1',def=await appendSkillDefinitionFact(pool,{...profile.scope,skill_id:x.skill,version:'v1',display_name:x.skill,category:'DEVICE',status:'ACTIVE',scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',input_schema_digest:'a'.repeat(64),output_schema_digest:'b'.repeat(64),enabled:true,capabilities:[x.review?SIMULATED_REVIEW_SOURCE_READ_CAPABILITY_V1:SIMULATED_RESOURCE_READ_CAPABILITY_V1],binding_conditions:{[kind]:{adapter:'DEVICE_SIMULATOR_V1',role:x.role}}}),binding=await appendSkillBindingFact(pool,{...profile.scope,skill_id:x.skill,version:'v1',category:'DEVICE',scope_type:'DEVICE',bind_target:x.device_id,status:'ACTIVE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',changed_by_actor_id:installActor,changed_by_token_id:install,change_reason:'Exact independent role grant'});installedResources.set(x.device_id,{def,binding,skill:x.skill});}
 const nativeGrant=()=>fixture.composition.resolveGrant({...scope,actor_id,action:'READ_FIELD_RESOURCES'}),nativeParts=bindings(a,nativeGrant),current=()=>resolveManagerLocalCommonInstallationV1({admission:a,profile,readCommonGrant:nativeGrant,readPartGrants:nativeParts})?.grant??null;
 assert.deepEqual(current(),plan.grant);
 const issuer='urn:TEST_ONLY',ref={issuer,id:'tenant-ref',version:'1'},member={issuer,id:'membership-ref',version:'1'},identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(){return {};},authorize(){return {issuer,subject:profile.subject,principal_kind:'HUMAN',canonical_tenant_ref:ref,membership_ref:member,membership_status:'ACTIVE',mapping_version:'1',credential_ref:'a'.repeat(64),valid_until:a.expires_at};},authorizeResource(){throw Error('not admitted');},invalidate(){}};
 const authority=createManagerAuthorizerV1({identity,canonicalTenantRef:ref,issuer,async resolveLandGrant({field_id,action}){return {...profile.scope,field_id,action,actor_id,status:'ACTIVE',issuer,subject:profile.subject,canonical_tenant_ref:ref,membership_ref:member,mapping_version:'1',source_ref:{issuer,id:'field-'+field_id,version:'1'},checked_at:new Date().toISOString(),valid_until:new Date(Math.min(Date.parse(a.expires_at),Date.now()+15000)).toISOString()};}});
 registerManagerSimulatedDeviceConnectionV1(app,pool,authority,{...fixture.composition,resolveGrant(x){return x.field_id==='A'&&x.actor_id===actor_id?current():null;}});
 const path='/api/v1/manager/fields/A/resources/device-connections',headers={authorization:'Bearer manager'},call=async(method,url,status,payload)=>{const r=await app.inject({method,url,headers,...(payload?{payload}:{})});assert.equal(r.statusCode,status,JSON.stringify(r.json()));return r.json();};
 const p=(await call('GET',path,200)).connection_proposal;assert.equal(p.devices.length,18);assert.equal(p.action_authority,false);const payload={device_ids:p.device_ids,proposal_sha256:p.proposal_sha256};await call('POST',path.replace('/A/','/B/')+'/batch',403,payload);await call('POST',path+'/batch',200,payload);assert.equal(Number((await query("SELECT count(*) n FROM facts WHERE record_json->>'type'='device_bound_to_field_v1'")).rows[0].n),18);
 const qualityDef=(await query("SELECT fact_id FROM facts WHERE record_json->>'type'='skill_definition_v1' AND record_json#>>'{payload,skill_id}'='sensor_quality_inference_v1'")).rows[0];
 let proofReads=0,denyAfter=null;const currentProof=()=>{proofReads++;return denyAfter===proofReads?null:current();};
 const native=createNativeSimulatedDeviceBindingReaderV1({pool,scope,actor_id,d:{...a.sowing_devices,approval_ref,installation_approval_ref:install},installerActor:installActor,specs:plan.specs,installedResources,deviceIds:plan.grant.device_ids,qualityDef,shared:true,active:()=>!!current(),readConnectionGrant:current,readCurrentBindingGrant:currentProof});
 proofReads=0;assert(await native.readDeviceBinding(id('SEED_STOCK')));assert.equal(proofReads,2);
 proofReads=0;assert.equal((await native.readDeviceBindings(roleSets[variant].map(id))).length,11);assert.equal(proofReads,2);
 proofReads=0;denyAfter=2;assert.equal(await native.readDeviceBinding(id('SEED_STOCK')),null);assert.equal(proofReads,2);
 proofReads=0;assert.equal(await native.readDeviceBindings(roleSets[variant].map(id)),null);assert.equal(proofReads,2);denyAfter=null;
 proofReads=0;assert(await native.readDeviceBinding(id('SEED_STOCK'),pool));assert.equal(proofReads,2);
 console.log('D93_SHARED_NATIVE_OWNER_PROOF_READS',{one_device:2,eleven_roles:2,after_read_revocation_rejected:true,physical_execution:false});
 const phen=await native.readDeviceBinding(id('IRRIGATION_PHENOLOGY'));assert(phen&&phen.role==='IRRIGATION_PHENOLOGY'&&phen.native_binding_sha256);const harvest=await native.readDeviceBindings(roleSets[variant].map(id));assert.equal(harvest.length,11);assert.equal((await native.readDeviceBinding(id('SEED_STOCK')))?.role,'SEED_STOCK');for(const role of ['ROOTZONE_PROBE','WEATHER_STATION','WATER_RESERVOIR'])assert.equal((await native.readDeviceBinding(id(role)))?.role,role);
 if(variant==='HARVEST_A'){
  // Original full common 18-role native onboarding, then read-only stock
  // evidence through the existing planning port; no claim or scenario schedule.
  const stockIds=['SEED_STOCK','P_STOCK'].map(id), stockBindings=await native.readDeviceBindings(stockIds);
  assert.equal(stockBindings.length,2);
  while(Date.now()<=Math.max(...stockBindings.map(x=>x.field_bound_ts_ms)))await new Promise(r=>setTimeout(r,2));
  const stockAt=Date.now();
  for(const [device_id,unit,value] of [[stockIds[0],'seed',150000],[stockIds[1],'kg',150]])await ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id,metric:'stock_quantity',unit,value,ts_ms:stockAt},{source:'device_simulator_v1',...scope,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});
  const resourceScope={...scope,season_id:'TEST_ONLY-season',program_id:'TEST_ONLY-program'},program_fact_id='TEST_ONLY-program-fact';
  const roles={SEED_STOCK:{resource_ref:'test-seed-stock',max_age_ms:90000,duration_ms:20000,windows:[{start_ms:stockAt,end_ms:Date.parse(a.expires_at)}]},P_STOCK:{resource_ref:'test-p-stock',max_age_ms:90000,duration_ms:20000,windows:[{start_ms:stockAt,end_ms:Date.parse(a.expires_at)}]}};
  let serviceLive=true,requestedIds=plan.grant.device_ids;
  const request={scope:resourceScope,program_fact_id,candidate_ids:['SOWING_REFERENCE','P_BASE_REFERENCE']};
  let reads=0,bindReads=0,historyReads=0,grantReads=0;
  const nativeResource=createManagerConnectedSimulatedResourcePlanningPortV1({db:{query:async(sql,args)=>{reads++;if(sql.includes('FROM public.device_binding_index_v1'))bindReads++;if(sql.includes("record_json->>'type'='device_bound_to_field_v1'"))historyReads++;return query(sql,args);}},scope:resourceScope,program_fact_id,actor_id,consent_valid_until_ms:Date.parse(a.expires_at),grantCurrent:()=>serviceLive,readConnectionGrant:()=>{grantReads++;return current();},readResourceAdmission:()=>({actor_id,admission:{scope:resourceScope,program_fact_id,source:'device_simulator_v1',valid_until_ms:Date.parse(a.expires_at),roles,readCurrentDeviceIds:()=>requestedIds}}),now_ms:()=>stockAt+1});
  const profileRead=async (ids,candidates=request.candidate_ids)=>{requestedIds=ids;reads=bindReads=historyReads=grantReads=0;const t=performance.now(),v=await nativeResource.readSimulatedResources({...request,candidate_ids:candidates});assert(v);const out={device_ids:ids.length,queries:reads,binding_queries:bindReads,binding_history_queries:historyReads,common_grant_reads:grantReads,elapsed_ms:performance.now()-t};assert.deepEqual(v.rows.map(r=>[r.candidate_id,r.available_quantity]),[['P_BASE_REFERENCE',150],['SOWING_REFERENCE',150000]].filter(([candidate])=>candidates.includes(candidate)));return {v,out};};
  const full=await profileRead(plan.grant.device_ids),scoped=await profileRead(stockIds);
  assert.deepEqual(full.v,scoped.v);
  // Four resource-capability roles may reach the original native proof;
  // the fourteen review-only roles do not need per-device history reads.
  assert.equal(full.out.binding_history_queries,12);assert.equal(scoped.out.binding_history_queries,6);
  assert.equal(full.out.common_grant_reads,scoped.out.common_grant_reads);assert(full.out.queries<100);
  console.log('FULL_18_NATIVE_RESOURCE_READ_PROFILE',JSON.stringify({full:full.out,scoped:scoped.out,actual_authority_grant_devices:plan.grant.device_ids.length,resource_only:true}));
  const fullTrials=[],scopedTrials=[];
  for(let i=0;i<7;i++){
   const pair=i%2?[await profileRead(stockIds),await profileRead(plan.grant.device_ids)]:[await profileRead(plan.grant.device_ids),await profileRead(stockIds)];
   const f=pair.find(x=>x.out.device_ids===18),q=pair.find(x=>x.out.device_ids===2);
   assert.deepEqual(f.v,full.v);assert.deepEqual(q.v,scoped.v);
   fullTrials.push(f.out.elapsed_ms);scopedTrials.push(q.out.elapsed_ms);
  }
  const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
  console.log('FULL_18_NATIVE_RESOURCE_REPEAT_PROFILE',JSON.stringify({trials:7,full_ms:fullTrials,scoped_ms:scopedTrials,full_median_ms:median(fullTrials),scoped_median_ms:median(scopedTrials),resource_only:true}));
  // Individual independently allowed seed/P resource lanes use the same
  // full 18-role connection grant but one resource device per discovery.
  const singleTrials={seed:[],p:[]};let firstSeed,firstP;
  for(let i=0;i<7;i++){
   const seed=await profileRead([stockIds[0]],['SOWING_REFERENCE']),p=await profileRead([stockIds[1]],['P_BASE_REFERENCE']);
   if(i===0){firstSeed=seed;firstP=p;}else{assert.deepEqual(seed.v,firstSeed.v);assert.deepEqual(p.v,firstP.v);}
   singleTrials.seed.push(seed.out.elapsed_ms);singleTrials.p.push(p.out.elapsed_ms);
  }
  assert.equal(firstSeed.out.common_grant_reads,full.out.common_grant_reads);assert.equal(firstP.out.common_grant_reads,full.out.common_grant_reads);assert.equal(firstSeed.out.queries,21);assert.equal(firstP.out.queries,21);assert.equal(firstSeed.out.binding_history_queries,3);assert.equal(firstP.out.binding_history_queries,3);
  console.log('FULL_18_NATIVE_SINGLE_LANE_PROFILE',JSON.stringify({seed:firstSeed.out,p:firstP.out,seed_trials_ms:singleTrials.seed,p_trials_ms:singleTrials.p,seed_median_ms:median(singleTrials.seed),p_median_ms:median(singleTrials.p),connection_grant_devices:18,resource_only:true}));


  serviceLive=false;assert.equal(await nativeResource.readSimulatedResources(request),null);serviceLive=true;
  requestedIds=plan.grant.device_ids;
  const ph=id('HARVEST_PHENOLOGY_A'),bound=await native.readDeviceBinding(ph);assert.equal(bound.role,'HARVEST_PHENOLOGY_A');
  const descriptors=SIMULATED_REVIEW_SOURCE_ROLES_V1.HARVEST_PHENOLOGY_A.map(([metric,unit])=>[metric,unit]);assert.deepEqual((await call('GET',path,200)).devices.find(d=>d.device_id===ph).metrics.map(({metric,unit})=>[metric,unit]),descriptors);
  while(Date.now()<=bound.field_bound_ts_ms)await new Promise(r=>setTimeout(r,2));
  const t0=Date.now(),emit=(metric,unit,value,ts_ms)=>ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id:ph,metric,unit,value,ts_ms},{source:'device_simulator_v1',...scope,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});
  for(const [metric,unit] of descriptors.slice(0,3))await emit(metric,unit,1,t0);
  const readRaw=async()=>(await call('GET',path,200)).devices.find(d=>d.device_id===ph).observations;
  assert.equal((await readRaw()).length,3); // Missing cause stays unknown.
  await emit('preharvest_no_premature_death','bool',0,Date.now());assert.equal((await readRaw()).find(x=>x.metric==='preharvest_no_premature_death').value,0); // Raw false is not replaced by a favorable value.
  await new Promise(r=>setTimeout(r,2));await emit('preharvest_no_premature_death','bool',1,Date.now());assert.equal((await readRaw()).length,4);
  await new Promise(r=>setTimeout(r,2));await emit('preharvest_no_premature_frost','kg',1,Date.now());assert.equal((await readRaw()).some(x=>x.metric==='preharvest_no_premature_frost'),false);
 }
 fixture.revoke();assert.equal(await native.readDeviceBinding(id('IRRIGATION_PHENOLOGY')),null);await call('GET',path,403);
 console.log('PASS_EXACT_COMMON_NATIVE_DIRECTORY',{devices:18,one_manager_confirmation:true,independent_partitions:6,protected_installer_disposable_role_rejected:true,physical_execution:false,action_authority:false});
});

test('D79 explicitly admitted common SOWING and HARVEST needs neither artificial N/P nor water',()=>{
 const now=Date.now(),a=owner(now,['SOWING','HARVEST']),w=a.modeled_work,d=a.sowing_devices;
 for(const k of ['generic_spring_band_n_approval_ref','generic_joint_side_band_p_approval_ref','generic_model_approval_ref','generic_model_allowed_kinds','generic_model_max_cost','generic_model_currency','generic_model_combination_approval_ref','generic_model_combination_resource_policy'])delete w[k];
 Object.assign(w,{generic_capability_kinds:['SOWING','HARVEST'],work_limits:stockLimits.slice(0,1),max_model_operations:0,max_model_water_m3:0});
 delete d.spring_band_n;delete d.side_band_p;d.seed.duration_ms=600000;seal(a);
 assert(validManagerLocalGenericSowingDeviceAdmissionV1(a,now));
 const g=()=>grantFor(a);assert.equal(resolveManagerLocalCommonInstallationV1({admission:a,profile,readCommonGrant:g,readPartGrants:bindings(a,g),clock:()=>now}).specs.length,12);
 const bad=structuredClone(a);delete bad.common_device_installation;assert.equal(validManagerLocalGenericSowingDeviceAdmissionV1(bad,now),false);
 const bad2=structuredClone(a);bad2.modeled_work.max_model_operations=1;assert.equal(validManagerLocalGenericSowingDeviceAdmissionV1(bad2,now),false);
});

test('D89 common original source reads twice, trusted fresh verified snapshot only once, changed/revoked grant rejects',()=>{
 const now=Date.now(),a=owner(now,Object.keys(roleSets).filter(k=>k!=='HARVEST')),g=()=>grantFor(a),cfg={admission:a,profile,clock:()=>now};
 let commonCount=0;const count=a.common_device_installation.partitions.map(()=>0),reads=bindings(a,g).map((r,i)=>()=>{count[i]++;return r();});
 const legacy=resolveManagerLocalCommonInstallationV1({...cfg,readCommonGrant:()=>{commonCount++;return g();},readPartGrants:reads});
 assert(legacy);assert.equal(commonCount,2);assert.deepEqual(count,count.map(()=>2));
 let snapshots=0,revoked=false;const readCurrentSnapshot=()=>{snapshots++;return revoked?null:{grant:g(),parts:bindings(a,g).map(r=>r())};};
 const resolve=()=>resolveManagerLocalCommonInstallationV1({...cfg,readCurrentSnapshot});
 assert.deepEqual(resolve(),legacy);assert.equal(snapshots,1);revoked=true;assert.equal(resolve(),null);assert.equal(snapshots,2);
 const modified=()=>{const s={grant:g(),parts:bindings(a,g).map(r=>r())};s.parts[3].grant.device_roles[id('ROOTZONE_PROBE')].role='WEATHER_STATION';return s;};
 assert.equal(resolveManagerLocalCommonInstallationV1({...cfg,readCurrentSnapshot:modified}),null);
 const mutable=bindings(a,g);let n=0;const initial=mutable[0];mutable[0]=()=>n++?null:initial();assert.equal(resolveManagerLocalCommonInstallationV1({...cfg,readCommonGrant:g,readPartGrants:mutable}),null);assert.equal(n,2);
 console.log('D89_COMMON_SOURCE_CURRENTNESS_READ_COUNTS',{independent_parts:count.length,legacy_before_after:count,verified_snapshot_reads:snapshots,physical_execution:false});
});
