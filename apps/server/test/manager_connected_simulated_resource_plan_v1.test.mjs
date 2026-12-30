// D19: independently registered simulator device and approved normal
// manager connection -> original resource reader -> same Program plan review.
// No new execution authority, resource posting or fabricated real inventory.
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {createManagerAuthorizerV1} from '../src/auth/manager_authority_v1.ts';
import {registerManagerSimulatedDeviceConnectionV1} from '../src/routes/fields_v1.ts';
import {registerManagerFieldResourcesV1} from '../src/routes/manager_field_resources_v1.ts';
import {createManagerSimulatedDeviceConnectionFixtureV1} from './manager_simulated_device_connection_fixture.mjs';
import {appendSkillDefinitionFact,appendSkillBindingFact} from '../src/domain/skill_registry/facts.ts';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
import {createManagerSkillDiscoveredSimulatedDeviceResourceReaderV1,createManagerConnectedSimulatedResourcePlanningPortV1,SIMULATED_RESOURCE_READ_CAPABILITY_V1} from '../src/services/manager_simulated_device_resource_reader_v1.ts';
import {projectManagerAutonomousSeasonPlanV1} from '../src/domain/program/manager_autonomous_season_plan_v1.ts';
import {createNativeAutonomousReaderFixture} from './manager_autonomous_native_authority_fixture.mjs';
import {createManagerAutonomousNativeReaderV1} from '../src/services/manager_autonomous_native_reader_v1.ts';
import {nativeScienceJourneyFixture} from './manager_native_science_journey_fixture.mjs';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('same original plan automatically reads newly connected reservoir; unbound candidate does not block, latest flow/ready/authority controls reference availability',{skip:!pg},async t=>{
 const {PGlite}=await import(pathToFileURL(pg).href),db=new PGlite(),app=Fastify();
 t.after(async()=>{await app.close();await db.close();});
 const triple={tenant_id:'test-tenant',project_id:'test-project',group_id:'test-group'},field_id='A',subject='test-subject',actor_id='fdw_'+subject;
 const profile={scope:triple,field_id},scope={...triple,field_id,season_id:'current-season',program_id:'original-program'},program_fact_id='same-program-fact';
 const expires=new Date(Date.now()+120000).toISOString(),source='device_simulator_v1';
 await db.exec(`CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE field_index_v1(tenant_id text,project_id text,group_id text,field_id text,area_ha numeric,area_m2 numeric,geojson_json jsonb,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));INSERT INTO field_index_v1(tenant_id,project_id,group_id,field_id,area_ha,area_m2,status) VALUES('test-tenant','test-project','test-group','A',1,10000,'ACTIVE'),('test-tenant','test-project','test-group','B',1,10000,'ACTIVE');
 CREATE TABLE field_season_index_v1(tenant_id text,field_id text,season_id text,crop text,start_date date,end_date date,status text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id,season_id));
 CREATE TABLE field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE twin_fact_visibility_epoch_v1(visibility_epoch_id text PRIMARY KEY,status text);INSERT INTO twin_fact_visibility_epoch_v1 VALUES('visibility-epoch-testing','ACTIVE');
 CREATE TABLE twin_fact_visibility_index_v1(fact_id text PRIMARY KEY,visibility_epoch_id text,visibility_anchor_xid8 xid8);`);
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 let queue=Promise.resolve();const pool={query,connect:async()=>{const prior=queue;let release;queue=new Promise(done=>{release=done;});await prior;return {query,release};}};
 const device='TEST_ONLY-new-reservoir-flow-node',other='TEST_ONLY-unbound-reservoir-flow-node';
 const f=await createManagerSimulatedDeviceConnectionFixtureV1({db,pool,profile,subject,expires,approvedDevices:[
  {device_id:device,display_name:'TEST_ONLY integrated reservoir/flow simulator',device_template:'flow_meter'},
  {device_id:other,display_name:'TEST_ONLY second unbound reservoir/flow simulator',device_template:'flow_meter'}]});
 // Independently approved adapter role. A generic flow meter/template does
 // NOT prove reservoir volume, pump readiness or physical delivery. This
 // specific existing TEST_ONLY Skill defines the simulator raw semantics.
 const skill_id='geox.simulated-resource.water_reservoir',version='v1';
 await appendSkillDefinitionFact({query},{...triple,skill_id,version,display_name:'TEST_ONLY integrated reservoir simulator resource',category:'DEVICE',status:'ACTIVE',scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',input_schema_digest:'a'.repeat(64),output_schema_digest:'b'.repeat(64),enabled:true,capabilities:[SIMULATED_RESOURCE_READ_CAPABILITY_V1],binding_conditions:{simulated_resource_read_v1:{role:'WATER_RESERVOIR',adapter:'DEVICE_SIMULATOR_V1'}}});
 for(const device_id of [device,other])await appendSkillBindingFact({query},{...triple,skill_id,version,category:'DEVICE',status:'ACTIVE',scope_type:'DEVICE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',bind_target:device_id,changed_by_actor_id:'TEST_ONLY-independent-device-installer',changed_by_token_id:'TEST_ONLY-resource-skill-approval',change_reason:'Independently approved simulated resource adapter'});
 const issuer='urn:TEST_ONLY',ref={issuer,id:'tenant-ref',version:'1'},membership={issuer,id:'membership-ref',version:'1'};
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){if(token!=='manager')throw Error('denied');return {};},authorize(){return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:ref,membership_ref:membership,membership_status:'ACTIVE',mapping_version:'1',credential_ref:'a'.repeat(64),valid_until:expires};},authorizeResource(){throw Error('create denied');},invalidate(){}};
 const authority=createManagerAuthorizerV1({identity,canonicalTenantRef:ref,issuer,async resolveLandGrant({field_id,action}){if(!['A','B'].includes(field_id)||action!=='READ_FIELD_RESOURCES')return null;return {...triple,field_id,action,actor_id,status:'ACTIVE',issuer,subject,canonical_tenant_ref:ref,membership_ref:membership,mapping_version:'1',source_ref:{issuer,id:'read-field-'+field_id,version:'1'},checked_at:new Date().toISOString(),valid_until:new Date(Math.min(Date.parse(expires),Date.now()+15000)).toISOString()};}});
 registerManagerFieldResourcesV1(app,pool,authority);registerManagerSimulatedDeviceConnectionV1(app,pool,authority,f.composition);
 const path='/api/v1/manager/fields/A/resources/device-connections',headers={authorization:'Bearer manager'};
 const call=async(method,url,code,payload)=>{const r=await app.inject({method,url,headers,...(payload===undefined?{}:{payload})});assert.equal(r.statusCode,code,JSON.stringify({status:r.statusCode,error:r.json().error??null}));return r.json();};
 const liveGrant=async()=>{try{const a=await authority.authorize('manager',field_id,'READ_FIELD_RESOURCES');return f.composition.resolveGrant(a);}catch{return null;}};
 const first=await liveGrant();assert(first);
 // Same exact saved native Program; the TEST_ONLY scientific source uses
 // the already existing native journey fixture. No preview object is
 // injected into, or copied into, the native reader.
 const wall=Date.now(),start=wall-3600000;
 const p={fact_id:program_fact_id,occurred_at:new Date(start).toISOString(),source:'manager/field-program/v1',payload:{...scope,crop_code:'CORN',status:'DRAFT',name:'TEST_ONLY connected same original plan',created_ts:start,updated_ts:start,goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},targets:{yield_kg_per_ha:10000,seasonal_irrigation_mm:null,planned_area_ha:1,yield_target_basis:{product_type:'GRAIN_MAIZE',moisture_pct:null,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'}},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:30,manual_approval_required_for:[],allow_night_irrigation:false},budget:null}};
 await query("INSERT INTO field_season_index_v1 VALUES($1,$2,$3,'CORN','2025-01-01','2035-12-31','PLANNED',$4)",[triple.tenant_id,field_id,scope.season_id,start]);
 const polygon={type:'Polygon',coordinates:[[[5.2,52.1],[5.201,52.1],[5.201,52.101],[5.2,52.101],[5.2,52.1]]]};
 await query('INSERT INTO field_polygon_v1 VALUES($1,$2,$3::jsonb,$4)',[triple.tenant_id,field_id,JSON.stringify(polygon),start]);
 await query('UPDATE field_index_v1 SET geojson_json=$3::jsonb,updated_ts_ms=$4,created_ts_ms=$4 WHERE tenant_id=$1 AND field_id=$2',[triple.tenant_id,field_id,JSON.stringify(polygon),start]);
 await query('INSERT INTO facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[p.fact_id,p.occurred_at,p.source,JSON.stringify({type:'field_program_v1',payload:p.payload})]);
 const nativeProfile={...profile,tenantRef:ref};
 const scientific=nativeScienceJourneyFixture({A:field_id,profile:nativeProfile,subject,expires,query});await scientific.activate(p,1,70);
 const delegation={scope,approval_ref:'TEST_ONLY-native-resource-reader',principal_kind:'SERVICE',service_id:'TEST_ONLY-native-resource-reader',delegated_actor_id:actor_id,owner_subject:subject,mapping_version:'fdw-local-mapping-v1',test_only:true,production_hold:true,status:'ACTIVE',valid_until_ms:Date.parse(expires),actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
 let serviceActive=true,resourceActive=true,independentResourceIds=[device,other];const owner={status:'ACTIVE',expires_at:expires,field_grants:delegation.actions};
 const service=createNativeAutonomousReaderFixture({pool,scope,programFactId:program_fact_id,delegation,readOwner:()=>({...owner,autonomous_service_grant:{...delegation,status:serviceActive?'ACTIVE':'REVOKED'}}),sources:scientific.sources,profile:nativeProfile});
 t.after(()=>service.close());
 let clock=Date.now();
 const readCurrentDeviceIds=async()=>{const g=await liveGrant();return g&&g.approval_ref===first.approval_ref&&g.actor_id===actor_id?g.device_ids:null;};
 const admission={scope,program_fact_id,source,valid_until_ms:Date.parse(first.valid_until),
  connection_evidence:{approval_ref:first.approval_ref,actor_id},roles:{WATER_RESERVOIR:{resource_ref:'existing-same-program-water-resource',max_age_ms:3600000,windows:[{start_ms:clock,end_ms:clock+3600000}]}},readCurrentDeviceIds};
 // Resource approval is distinct from the manager connection grant: the
 // independently authorized host supplies an exact Resource Scope/Role and
 // its own current device set; adapter intersects it with live connections.
 const resourceAdmission={...admission,connection_evidence:undefined,readCurrentDeviceIds:()=>resourceActive?independentResourceIds:null};
 const planning=createManagerConnectedSimulatedResourcePlanningPortV1({db:{query},scope,program_fact_id,actor_id,consent_valid_until_ms:delegation.valid_until_ms,
  grantCurrent:()=>service.grantCurrent(),readConnectionGrant:liveGrant,readResourceAdmission:()=>resourceActive?{actor_id,admission:resourceAdmission}:null,now_ms:()=>clock});
 const read=planning.readSimulatedResources;
 const reader=createManagerAutonomousNativeReaderV1({...service.readerConfig,planning});
 let nativePlan=null;
 const nativeReview=async()=>{const snapshot=await reader.readSnapshot();nativePlan=await reader.projectSeasonPlan(snapshot,nativePlan);assert.equal(nativePlan.program_fact_id,program_fact_id);return nativePlan;};
 const request={scope,program_fact_id,candidate_ids:['IRRIGATION_REVIEW']};
 const preview={status:'CURRENT_REFERENCE_PREVIEW',persisted:false,test_only:true,production_eligible:false,action_authority:false,input_sha256:'c'.repeat(64),decision_time:new Date(clock).toISOString(),candidates:[{candidate_id:'IRRIGATION_REVIEW',measure:{kind:'IRRIGATION',area_ha:1,gross_depth_mm:10,condition:'TEST_ONLY existing scientific reference'},action_authority:false}]};
 const planInput={scope,program_fact_id,crop_code:'CORN',planned_area_ha:1,season_start:'2027-04-01',season_end:'2027-10-31',preview};
 let plan;
 const advance=async()=>{clock=Math.max(Date.now(),clock);const resources=await read(request);plan=projectManagerAutonomousSeasonPlanV1({...planInput,resources,now_ms:clock},plan);assert.equal(plan.program_fact_id,program_fact_id);assert.equal(plan.action_authority,false);assert.equal(plan.physical_execution,false);return {resources,line:plan.lines.find(x=>x.candidate_id==='IRRIGATION_REVIEW'),revision:plan.revision};};
 const telemetry=async(device_id,metric,value,unit,ts_ms=Date.now())=>ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id,metric,value,unit,ts_ms},{...triple,field_id,source,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});
 const values=async(device_id,volume,flow,ready)=>{const ts=Math.max(Date.now(),clock+1);while(Date.now()<ts)await new Promise(r=>setTimeout(r,2));await telemetry(device_id,'tank_volume',volume,'m3',ts);await telemetry(device_id,'pump_flow',flow,'m3/h',ts);await telemetry(device_id,'pump_ready',ready,'bool',ts);clock=Date.now();};
 let state=await advance();assert.equal(state.line.required_quantity,100);assert.equal(state.line.status,'AWAIT_RESOURCE');assert.equal(state.resources,null);
 const p0=await nativeReview();assert.equal(p0.resource_status,'RESOURCE_UNKNOWN');assert(p0.lines.some(x=>x.candidate_id==='IRRIGATION_REVIEW'));
 assert.equal((await call('GET',path,200)).devices.filter(x=>x.status==='AVAILABLE_TO_CONNECT').length,2);
 // The physical-world simulator may already have emitted before the
 // device is connected; neither that state nor the unbound second device may
 // influence the original plan.
 await values(device,9000,9000,1);await values(other,9000,9000,1);assert.equal((await advance()).resources,null);
 await call('POST',path.replace('/A/','/B/')+'/'+device,403,{});
 await call('POST',path+'/'+device,200,{});assert.equal((await advance()).resources,null);
 assert.equal((await call('GET','/api/v1/manager/fields/A/resources',200)).devices.length,1);
 await values(device,500,0,1);state=await advance();assert.equal(state.line.status,'HOLD_SHORTFALL');assert.equal(state.line.resource_available_quantity,0);
 const stoppedRevision=state.revision;
 // New current independent flow and tank facts, no manager edits; second
 // eligible but unbound device cannot block the connected resource.
 await values(device,500,750,1);state=await advance();assert(state.line.resource_available_quantity>100);assert.equal(state.line.status,'AWAIT_SCIENCE_WINDOW');assert(state.revision>stoppedRevision);assert.equal(state.resources.actual_quantity,null);
 const activeRevision=state.revision,previousSource=state.resources.source_ref;
 const p1=await nativeReview();assert.equal(p1.resource_status,'SIMULATED_RESOURCE_REFERENCE_CURRENT');assert(p1.lines.find(x=>x.candidate_id==='IRRIGATION_REVIEW')?.resource_available_quantity>100);
 // An independent resource TTL shorter than the other two approvals remains
 // the hard bound; neither the connection nor the service can extend it.
 const earlierExpiry=clock+20000;
 const baseExpiry=resourceAdmission.valid_until_ms;resourceAdmission.valid_until_ms=earlierExpiry;
 const bounded=await read(request);assert(bounded&&bounded.valid_until_ms<=earlierExpiry);
 resourceAdmission.valid_until_ms=baseExpiry;
 const mismatched=createManagerConnectedSimulatedResourcePlanningPortV1({db:{query},scope,program_fact_id,actor_id,consent_valid_until_ms:delegation.valid_until_ms,
  grantCurrent:()=>service.grantCurrent(),readConnectionGrant:liveGrant,readResourceAdmission:()=>({actor_id:'different-actor',admission:resourceAdmission}),now_ms:()=>clock});
 assert.equal(await mismatched.readSimulatedResources(request),null);
 resourceActive=false;const disconnectedResource=await nativeReview();assert.equal(disconnectedResource.resource_status,'RESOURCE_UNKNOWN');resourceActive=true;
 assert.equal((await nativeReview()).resource_status,'SIMULATED_RESOURCE_REFERENCE_CURRENT');
 const incorrectProof=createManagerSkillDiscoveredSimulatedDeviceResourceReaderV1({db:{query},admission:{...admission,connection_evidence:{...admission.connection_evidence,approval_ref:'different-approval'}},now_ms:()=>clock});
 assert.equal(await incorrectProof(request),null);
 let rechecks=0;const revokedDuringReturn=createManagerSkillDiscoveredSimulatedDeviceResourceReaderV1({db:{query},admission:{...admission,readCurrentDeviceIds:async()=>++rechecks===4?null:readCurrentDeviceIds()},now_ms:()=>clock});
 assert.equal(await revokedDuringReturn(request),null);assert.equal(rechecks,4);
 await new Promise(r=>setTimeout(r,5));await telemetry(device,'pump_ready',0,'bool');clock=Date.now();
 state=await advance();assert.equal(state.line.status,'HOLD_SHORTFALL');assert.equal(state.line.resource_available_quantity,0);assert(state.revision>activeRevision);assert.notEqual(state.resources.source_ref,previousSource);
 await values(device,500,750,1);assert.equal((await advance()).line.status,'AWAIT_SCIENCE_WINDOW');
 await new Promise(r=>setTimeout(r,5));await telemetry(device,'pump_flow',750,'L/min');clock=Date.now();
 assert.equal((await advance()).line.status,'AWAIT_RESOURCE'); // wrong unit is unknown, not old fallback
 await values(device,500,750,1);assert.equal((await advance()).line.status,'AWAIT_SCIENCE_WINDOW');
 // A different resource authorization cannot manufacture a binding proof;
 // the current same-field manager binding remains the authoritative source.
 const staleAge=createManagerSkillDiscoveredSimulatedDeviceResourceReaderV1({db:{query},admission:{...admission,roles:{WATER_RESERVOIR:{...admission.roles.WATER_RESERVOIR,max_age_ms:1}}},now_ms:()=>clock+2});
 assert.equal(await staleAge(request),null);
 // Both connected, competing same stock: ambiguity must not double count.
 await call('POST',path+'/'+other,200,{});await values(other,500,750,1);assert.equal((await advance()).resources,null);
 // Connection grant still lists both, but only one has the independently
 // approved resource role for this Program. Intersection, not union.
 independentResourceIds=[device];assert.equal((await nativeReview()).resource_status,'SIMULATED_RESOURCE_REFERENCE_CURRENT');
 independentResourceIds=[other];assert.equal((await nativeReview()).resource_status,'SIMULATED_RESOURCE_REFERENCE_CURRENT');
 independentResourceIds=[];assert.equal((await nativeReview()).resource_status,'RESOURCE_UNKNOWN');
 independentResourceIds=[device,other];
 // Independently revoking the approved connection cannot leave a cached
 // available resource; immutable historical bindings remain.
 f.revoke();assert.equal((await advance()).line.status,'AWAIT_RESOURCE');await call('GET',path,403);
 assert.equal((await nativeReview()).resource_status,'RESOURCE_UNKNOWN');
 serviceActive=false;assert.equal(await planning.readSimulatedResources(request),null);
 assert.equal(Number((await db.query("SELECT count(*) n FROM facts WHERE record_json->>'type'='device_bound_to_field_v1'")).rows[0].n),2);
 console.log('PASS_D19_CONNECTED_RESOURCE_SAME_PLAN',JSON.stringify({program_fact_id,initial:'AWAIT_RESOURCE',zero_flow:'HOLD_SHORTFALL',available:'AWAIT_SCIENCE_WINDOW',stopped:'HOLD_SHORTFALL',wrong_unit:'AWAIT_RESOURCE',unbound_did_not_block:true,exact_connection_approval_required:true,revocation_during_read_rejected:true,stale_raw_rejected:true,connected_role_conflict:'RESOURCE_UNKNOWN',revoked:'AWAIT_RESOURCE',native_reader_current_plan:true,independent_resource_withdrawal:true,native_service_revocation:true,min_expiry:true,actor_mismatch_denied:true,device_id_intersection:true,actual_quantity:null,physical_execution:false,action_authority:false}));
});
