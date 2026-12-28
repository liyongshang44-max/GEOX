import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {createManagerAuthorizerV1} from '../src/auth/manager_authority_v1.ts';
import {registerManagerSimulatedDeviceConnectionV1} from '../src/routes/fields_v1.ts';
import {createManagerSimulatedDeviceConnectionFixtureV1} from './manager_simulated_device_connection_fixture.mjs';
import {appendSkillDefinitionFact,appendSkillBindingFact} from '../src/domain/skill_registry/facts.ts';
import {SIMULATED_RESOURCE_READ_CAPABILITY_V1,SIMULATED_BAND_APPLICATION_READ_CAPABILITY_V1,readCurrentSimulatedBandApplicationCapabilityV1} from '../src/services/manager_simulated_device_resource_reader_v1.ts';
import {readCurrentModeledBandApplicationResourceV1,readCurrentModeledBandApplicationResourceProofV1} from '../src/services/manager_simulated_band_application_resource_v1.ts';
import {lockDeviceTemplateForRegistrationV1} from '../src/domain/device_templates/registered_device_template_v1.ts';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false};
test('separate current N/P stock and native band DEVICE capability; independent raw model geometry read-only, unknown method/seed path/credential HOLD',{skip:!pg,timeout:60000},async t=>{
 const {PGlite}=await import(pathToFileURL(pg).href),db=new PGlite(),app=Fastify();t.after(async()=>{await app.close();await db.close();});
 const triple={tenant_id:'test-tenant',project_id:'test-project',group_id:'test-group'},scope={...triple,field_id:'A',season_id:'season',program_id:'plan'},program_fact_id='plan-fact',subject='test',actor_id='fdw_'+subject,profile={scope:triple,field_id:'A'},now=Date.now(),until=now+90000,expires=new Date(until).toISOString();
 await db.exec(`CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE field_index_v1(tenant_id text,project_id text,group_id text,field_id text,PRIMARY KEY(tenant_id,field_id)); INSERT INTO field_index_v1 VALUES('test-tenant','test-project','test-group','A'),('test-tenant','test-project','test-group','B');`);
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};},pool={query,connect:async()=>({query,release(){}})};
 const specs=[{device_id:'TEST_ONLY-N',display_name:'TEST_ONLY N model stock',device_template:'simulated_fertilizer_applicator'},{device_id:'TEST_ONLY-P',display_name:'TEST_ONLY P model stock',device_template:'simulated_phosphorus_applicator'},{device_id:'TEST_ONLY-seed',display_name:'TEST_ONLY seed-path device',device_template:'simulated_seed_drill'}],roles={'TEST_ONLY-N':'N_STOCK','TEST_ONLY-P':'P_STOCK','TEST_ONLY-seed':'SEED_STOCK'};
 const fixture=await createManagerSimulatedDeviceConnectionFixtureV1({db,pool,profile,subject,expires,approvedDevices:specs,batchRoles:roles});
 const install=async(device,skill_id,capabilities,binding_conditions)=>{
  await appendSkillDefinitionFact(pool,{...triple,skill_id,version:'v1',display_name:'TEST_ONLY independent '+skill_id,category:'DEVICE',status:'ACTIVE',scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',input_schema_digest:'a'.repeat(64),output_schema_digest:'b'.repeat(64),enabled:true,capabilities,binding_conditions});
  await appendSkillBindingFact(pool,{...triple,skill_id,version:'v1',category:'DEVICE',scope_type:'DEVICE',bind_target:device,status:'ACTIVE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',changed_by_actor_id:'TEST_ONLY-synthetic-device-admin',changed_by_token_id:'TEST_ONLY-synthetic-device-admin',change_reason:'Independent model role'});
 };
 for(const [d,r] of Object.entries(roles))await install(d,'stock-'+r.toLowerCase(),[SIMULATED_RESOURCE_READ_CAPABILITY_V1],{simulated_resource_read_v1:{adapter:'DEVICE_SIMULATOR_V1',role:r}});
 assert.equal(await readCurrentSimulatedBandApplicationCapabilityV1(pool,triple,'TEST_ONLY-N'),null); // stock does not imply placement
 const method={N:'SPRING_BANDED_MODEL',P:'SIDE_BANDED_MODEL'};
 for(const [k,v] of Object.entries(method))await install('TEST_ONLY-'+k,'band-'+k.toLowerCase(),[SIMULATED_BAND_APPLICATION_READ_CAPABILITY_V1],{simulated_band_application_read_v1:{adapter:'DEVICE_SIMULATOR_V1',placement:v}});
 const noDb={query(){throw Error('unexpected DB access');}};
 await assert.rejects(()=>lockDeviceTemplateForRegistrationV1(noDb,triple,'simulated_phosphorus_applicator','real'),/SIMULATED_RESOURCE_TEMPLATE_TEST_ONLY/);
 const issuer='urn:TEST_ONLY',ref={issuer,id:'tenant-ref',version:'1'},membership={issuer,id:'membership-ref',version:'1'},identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(){return {};},authorize(){return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:ref,membership_ref:membership,membership_status:'ACTIVE',mapping_version:'1',credential_ref:'a'.repeat(64),valid_until:expires};},authorizeResource(){throw Error('denied');},invalidate(){}};
 const authority=createManagerAuthorizerV1({identity,canonicalTenantRef:ref,issuer,async resolveLandGrant({field_id,action}){return {...triple,field_id,action,actor_id,status:'ACTIVE',issuer,subject,canonical_tenant_ref:ref,membership_ref:membership,mapping_version:'1',source_ref:{issuer,id:'field-'+field_id,version:'1'},checked_at:new Date().toISOString(),valid_until:new Date(Math.min(until,Date.now()+15000)).toISOString()};}});
 registerManagerSimulatedDeviceConnectionV1(app,pool,authority,fixture.composition);
 const path='/api/v1/manager/fields/A/resources/device-connections',headers={authorization:'Bearer manager'},call=async(method,url,payload)=>app.inject({method,url,headers,...(payload?{payload}:{})});
 const proposal=(await call('GET',path)).json().connection_proposal;assert.equal(proposal.devices.length,3);assert.equal(proposal.devices.find(d=>d.device_id==='TEST_ONLY-P').role,'P_STOCK');assert.equal(proposal.devices.find(d=>d.device_id==='TEST_ONLY-P').metrics[0].unit,'kg');
 const grouped={device_ids:proposal.device_ids,proposal_sha256:proposal.proposal_sha256};assert.equal((await call('POST',path.replace('/A/','/B/')+'/batch',grouped)).statusCode,403);
 assert.equal((await call('POST',path+'/batch',grouped)).statusCode,200);
 const signed=x=>({...x,content_sha256:digest(x)}),retain=async(id,source,type,payload,t=Date.now())=>{const record={type,payload};await query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[id,new Date(t).toISOString(),source,JSON.stringify(record)]);return digest(record);};
 const pathAt=Date.now(),seedPath=signed({...flags,scope,program_fact_id,device_id:'TEST_ONLY-seed',approval_ref:'TEST_ONLY-independent-seed-path',row_spacing_cm:76.2,seed_depth_cm:4.445,observed_at_ms:pathAt,valid_until_ms:until,semantics:'INDEPENDENT_MODELED_SEED_PATH_GEOMETRY_NOT_EXECUTION'}),pathHash=await retain('seed-path','test-only/independent-modeled-seed-path/v1','modeled_seed_path_geometry_test_only_v1',seedPath,pathAt);
 const admissions={},originals={};
 for(const [k,v] of Object.entries(method)){
  const stockRole=roles['TEST_ONLY-'+k],lot='lot-'+k,product_label='TEST ONLY '+k+' product',lotAt=Date.now(),lotHash=await retain(lot,'test-only/independent-modeled-fertilizer-lot/v1','modeled_fertilizer_lot_v1',{...flags,scope,program_fact_id,product_label,stock_role:stockRole,approval_ref:'TEST_ONLY-lot-'+k,observed_at_ms:lotAt,valid_until_ms:until},lotAt);
  const original={semantics:'INDEPENDENT_VIRTUAL_MECHANICAL_GEOMETRY',mode:v,product_label};originals[k]=original;await retain('original-'+k,'TEST_ONLY-independent-model-original','TEST_ONLY-original',original);
  admissions[k]=signed({...flags,scope,program_fact_id,actor_id,approval_ref:'TEST_ONLY-band-'+k,connection_approval_ref:'TEST_ONLY-first-device-connection',status:'ACTIVE',device_id:'TEST_ONLY-'+k,candidate_id:k+'_BASE_REFERENCE',resource_ref:'resource-'+k,source:'device_simulator_v1',source_original_sha256:digest(original),product_lot_ref:lot,product_lot_sha256:lotHash,product_label,valid_until_ms:until,max_age_ms:60000,duration_ms:20000,windows:[{start_ms:now,end_ms:until}],semantics:'INDEPENDENT_MODELED_BAND_MECHANICAL_SOURCE_NOT_REAL_METHOD_QUALIFICATION',...(k==='P'?{seed_path_ref:'seed-path',seed_path_sha256:pathHash}:{})});
  const a=admissions[k],sample=[['placement_mode','id',v],['band_depth','cm',k==='P'?8:5],['band_width','cm',2],['band_spacing','cm',k==='P'?76.2:25],['application_throughput','kg/h',10000],['application_duration','ms',a.duration_ms],['stock_quantity','kg',k==='P'?75:150],['ready','bool',1],['model_band_source_sha256','sha256',a.source_original_sha256],['product_lot_ref','id',lot],['product_lot_sha256','sha256',lotHash],...(k==='P'?[['seed_row_side_offset','cm',5],['seed_path_ref','id','seed-path'],['seed_path_sha256','sha256',pathHash]]:[])];
  const bound=Number((await query('SELECT bound_ts_ms FROM device_binding_index_v1 WHERE device_id=$1',[a.device_id])).rows[0].bound_ts_ms);while(Date.now()<=bound)await new Promise(r=>setTimeout(r,2));const t=Date.now();
  for(const [metric,unit,value] of sample){try{await ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id:a.device_id,metric,unit,value,ts_ms:t},{source:'device_simulator_v1',...triple,field_id:'A',quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});}catch(e){if(typeof value==='number'||e.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw e;}}
 }
 let live=true,pathLive=true;
 const grant=()=>fixture.composition.resolveGrant({...triple,field_id:'A',actor_id,action:'READ_FIELD_RESOURCES'});
 const config=k=>({db:pool,readAdmission:()=>admissions[k],assertSourceCurrent:async a=>live&&digest(a)===digest(admissions[k])&&digest((await query('SELECT record_json FROM facts WHERE fact_id=$1',['original-'+k])).rows[0]?.record_json?.payload)===a.source_original_sha256,readConnectionGrant:grant,assertSeedPathCurrent:async s=>pathLive&&digest(s)===digest(seedPath)&&(await call('GET',path)).json().devices.some(d=>d.device_id===s.device_id&&d.role==='SEED_STOCK'&&d.status==='CONNECTED')});
 const n=await readCurrentModeledBandApplicationResourceV1(config('N')),p=await readCurrentModeledBandApplicationResourceV1(config('P'));
 assert.equal(n.status,'READ_ONLY_MODELED_BAND_RESOURCE_CURRENT',JSON.stringify(n));assert.equal(p.status,'READ_ONLY_MODELED_BAND_RESOURCE_CURRENT',JSON.stringify(p));assert.equal(n.available_modeled_product_kg,150);assert.equal(p.available_modeled_product_kg,75);assert.notEqual(n.resource_ref,p.resource_ref);
 assert.equal(n.method_reference,'SPRING_BANDED_REFERENCE_ONLY');assert.equal(p.method_reference,'SIDE_BAND_REFERENCE_ONLY');assert.equal(p.placement_effect_established,false);assert.equal(p.application_quantity,null);assert.equal(p.action_authority,false);
 for(const [k,cap] of [['N',n],['P',p]]){const proof=await readCurrentModeledBandApplicationResourceProofV1(config(k));assert.deepEqual(proof.capability,cap);assert.equal(proof.snapshot.source_ref,cap.resource_source_ref);assert.equal(proof.snapshot.rows[0].available_quantity,cap.available_modeled_product_kg);assert.equal(proof.snapshot.rows.length,1);}
 pathLive=false;assert.equal((await readCurrentModeledBandApplicationResourceV1(config('P'))).status,'HOLD');assert.equal((await readCurrentModeledBandApplicationResourceProofV1(config('P'))).snapshot,null);pathLive=true;
 await db.exec('BEGIN');
 await ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id:'TEST_ONLY-P',metric:'band_depth',unit:'m',value:8,ts_ms:Date.now()},{source:'device_simulator_v1',...triple,field_id:'A',quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});
 assert.equal((await readCurrentModeledBandApplicationResourceV1(config('P'))).status,'HOLD');await db.exec('ROLLBACK');

 live=false;assert.equal((await readCurrentModeledBandApplicationResourceV1(config('N'))).status,'HOLD');assert.equal((await readCurrentModeledBandApplicationResourceProofV1(config('N'))).snapshot,null);live=true;
 // Real native current role mismatch and credential revocation cannot fall
 // back to the old generic broadcast/stock capability.
 await appendSkillBindingFact(pool,{...triple,skill_id:'band-n',version:'v1',category:'DEVICE',scope_type:'DEVICE',bind_target:'TEST_ONLY-N',status:'DISABLED',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',changed_by_actor_id:'TEST_ONLY-synthetic-device-admin',changed_by_token_id:'TEST_ONLY-synthetic-device-admin',change_reason:'Independent withdrawal'});
 assert.equal((await readCurrentModeledBandApplicationResourceV1(config('N'))).status,'HOLD');
 await query("UPDATE device_credential_index_v1 SET status='REVOKED',revoked_ts_ms=$1 WHERE device_id='TEST_ONLY-P'",[Date.now()]);assert.equal((await readCurrentModeledBandApplicationResourceV1(config('P'))).status,'HOLD');
 console.log('PASS_MB_READ_ONLY_BAND_CAPABILITIES',{N_stock_kg:150,P_stock_kg:75,separate:true,physical_placement:false,scientific_qualification:false,actual_dispatch:false,unknown_path_and_revocation_held:true});
});
