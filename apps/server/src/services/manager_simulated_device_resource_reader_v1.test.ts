import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createManagerSimulatedDeviceResourceReaderV1,createManagerSkillDiscoveredSimulatedDeviceResourceReaderV1,SIMULATED_RESOURCE_READ_CAPABILITY_V1,type SimulatedDeviceResourceBindingV1} from './manager_simulated_device_resource_reader_v1.js';
const now=Date.parse('2027-04-01T00:00:00Z'),day=86400000;
const scope={tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field',season_id:'season',program_id:'program'};
const binding:SimulatedDeviceResourceBindingV1={scope,program_fact_id:'program-fact',candidate_id:'IRRIGATION_REFERENCE',resource_ref:'reservoir',device_id:'pump-device',source:'sim-resource-test',max_age_ms:day,quantity:{metric:'tank_volume',unit:'m3',quantity_unit:'M3_GROSS'},flow:{metric:'pump_flow',unit:'m3/h'},capability:{metric:'pump_ready',unit:'bool'},windows:[{start_ms:now,end_ms:now+day}]};
const request={scope,program_fact_id:'program-fact',candidate_ids:['IRRIGATION_REFERENCE']};
function raw(metric:string,unit:string,value:unknown,ts=now){
 const telemetry_id=createHash('sha256').update([scope.tenant_id,binding.device_id,metric,ts].join('|')).digest('hex');
 return {fact_id:'raw_'+telemetry_id,source:binding.source,record_json:{type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(ts).toISOString(),entity:{tenant_id:scope.tenant_id,device_id:binding.device_id},payload:{telemetry_id,metric,unit,value,ts_ms:ts,source:binding.source,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}}};
}
function fixture(){
 const rows=[raw('tank_volume','m3',7000),raw('pump_flow','m3/h',250),raw('pump_ready','bool',true)];
 let field='field',reads=0;
 const reader=createManagerSimulatedDeviceResourceReaderV1({bindings:[binding],now_ms:()=>now,db:{async query(sql,values){
  reads++;assert.match(sql,/^SELECT/);
  if(sql.includes('device_binding_index_v1')){assert.deepEqual(values,['tenant','pump-device']);return {rows:[{field_id:field,bound_ts_ms:now-1000}]};}
  assert.match(sql,/public\.facts/);assert.deepEqual(values.slice(0,2),['tenant','pump-device']);
  return {rows:rows.filter(x=>x.record_json.payload.metric===values[2])};
 }}});
 return {rows,reader,field(v:string){field=v;},reads:()=>reads};
}
test('raw simulated reservoir and flow determine bounded plan resource without actual quantity or permissions',async()=>{
 const f=fixture(),a=await f.reader(request);
 assert.equal(a?.rows[0].available_quantity,6000);assert.equal(a?.actual_quantity,null);assert.equal(a?.physical_execution,false);assert.equal(a?.action_authority,false);
 assert.equal(a?.valid_until_ms,now+day);assert.match(a?.source_ref??'',/^sim-device-resource-[a-f0-9]{64}$/);
 f.rows[0]=raw('tank_volume','m3',1200);const b=await f.reader(request);
 assert.equal(b?.rows[0].available_quantity,1200);
 f.rows[2]=raw('pump_ready','bool',false);assert.equal((await f.reader(request))?.rows[0].available_quantity,0);
});
test('cross-field, program mismatch, missing, stale, unsupported unit and non-simulated raw evidence fail closed',async()=>{
 const f=fixture();assert.equal(await f.reader({...request,scope:{...scope,field_id:'other'}}),null);assert.equal(f.reads(),0);
 assert.equal(await f.reader({...request,program_fact_id:'other'}),null);assert.equal(f.reads(),0);
 f.field('other');assert.equal(await f.reader(request),null);f.field('field');
 f.rows[1]=raw('pump_flow','m3/h',250,now-day);assert.equal(await f.reader(request),null);
 f.rows[1]=raw('pump_flow','L/min',250);assert.equal(await f.reader(request),null);
 f.rows[1]=raw('pump_flow','m3/h',250);f.rows[1].record_json.payload.source_lane='FORMAL_OPERATION';assert.equal(await f.reader(request),null);
 f.rows.splice(1,1);assert.equal(await f.reader(request),null);
});
test('sample cannot predate current field binding, use future evidence or tampered raw identity',async()=>{
 const f=fixture();f.rows[0]=raw('tank_volume','m3',7000,now-2000);assert.equal(await f.reader(request),null);
 f.rows[0]=raw('tank_volume','m3',7000,now+1);assert.equal(await f.reader(request),null);
 f.rows[0]=raw('tank_volume','m3',7000);f.rows[0].fact_id='forged';assert.equal(await f.reader(request),null);
});


// Same registry/registration/credential/binding tables as the actual product,
// isolated in-memory database. The fixture sets only connection identity,
// reviewed role and raw observations; never assigns a metric to a candidate.
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('registered Skill discovers newly connected inventory and reservoir, feeds original plan, and fails closed on expiry/ambiguity/revocation', {skip:!pg},async()=>{
 const {PGlite}=await import(pg!);const db=new PGlite();
 try{
  await db.exec(`CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb);
   CREATE TABLE device_index_v1(tenant_id text,device_id text,device_mode text,last_credential_id text,last_credential_status text);
   CREATE TABLE device_credential_index_v1(tenant_id text,device_id text,credential_id text,status text,issued_ts_ms bigint,revoked_ts_ms bigint);
   CREATE TABLE device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);`);
  let clock=now,serial=0,allowed:string[]=[];
  const dbx={query:(sql:string,values:any[])=>db.query(sql,values)};
  const fact=async(type:string,source:string,payload:any,ts=now-1000,entity?:any)=>{const fid='f-'+(++serial);await db.query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[fid,new Date(ts).toISOString(),source,JSON.stringify({type,payload,entity})]);return fid;};
  const sk=(role:string,adapter='DEVICE_SIMULATOR_V1')=>({category:'DEVICE',status:'ACTIVE',enabled:true,scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',capabilities:[SIMULATED_RESOURCE_READ_CAPABILITY_V1],binding_conditions:{simulated_resource_read_v1:{role,adapter}}});
  const define=(skill_id:string,role:string,extra:any={},ts=now-1000)=>fact('skill_definition_v1','api/skill_registry/v1',{...scope,skill_id,version:'v1',...sk(role),...extra},ts);
  const bind=(device_id:string,skill_id:string,status='ACTIVE',ts=now-900)=>fact('skill_binding_v1','api/skill_registry/v1',{...scope,skill_id,version:'v1',category:'DEVICE',scope_type:'DEVICE',bind_target:device_id,status,rollout_mode:'DIRECT',trigger_stage:'before_recommendation'},ts);
  const connect=async(device_id:string,skill_id:string,mode='simulator')=>{
   allowed.push(device_id);await fact('device_registered_v1','control',{device_mode:mode},now-900,{tenant_id:scope.tenant_id,device_id});
   await db.query('INSERT INTO device_index_v1 VALUES($1,$2,$3,$4,$5)',[scope.tenant_id,device_id,mode,'cred-'+device_id,'ACTIVE']);
   await db.query('INSERT INTO device_credential_index_v1 VALUES($1,$2,$3,$4,$5,NULL)',[scope.tenant_id,device_id,'cred-'+device_id,'ACTIVE',now-850]);
   await db.query('INSERT INTO device_binding_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,device_id,scope.field_id,now-800]);await bind(device_id,skill_id);
  };
  const emit=async(device:string,m:string,u:string,v:unknown,ts=clock,dev_source='DEVICE_SIMULATOR_V1')=>{
   const telemetry_id=createHash('sha256').update([scope.tenant_id,device,m,ts].join('|')).digest('hex');
   await db.query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',['raw_'+telemetry_id,new Date(ts).toISOString(),binding.source,JSON.stringify({type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(ts).toISOString(),entity:{tenant_id:scope.tenant_id,device_id:device},payload:{telemetry_id,metric:m,unit:u,value:v,ts_ms:ts,source:binding.source,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source}})]);
  };
  const grant={scope,program_fact_id:'program-fact',source:binding.source,valid_until_ms:now+day,roles:{N_STOCK:{resource_ref:'stock-ref',max_age_ms:10000,windows:[{start_ms:now,end_ms:now+day}],duration_ms:1000},WATER_RESERVOIR:{resource_ref:'reservoir-ref',max_age_ms:10000,windows:[{start_ms:now,end_ms:now+day}]}}};
  const reader=createManagerSkillDiscoveredSimulatedDeviceResourceReaderV1({db:dbx,admission:{...grant,readCurrentDeviceIds:()=>allowed},now_ms:()=>clock});
  const r={scope,program_fact_id:'program-fact',candidate_ids:['N_BASE_REFERENCE','N_TOP_REFERENCE','IRRIGATION_REVIEW']};
  assert.equal(await reader(r),null);
  await define('skill-n','N_STOCK');await connect('new-meter-a','skill-n');await emit('new-meter-a','stock_quantity','kg',1000);
  let snapshot=await reader(r);assert.equal(snapshot?.rows.length,2);assert.deepEqual(snapshot?.rows.map(x=>[x.candidate_id,x.resource_ref,x.available_quantity]),[['N_BASE_REFERENCE','stock-ref',1000],['N_TOP_REFERENCE','stock-ref',1000]]);
  assert.equal(snapshot?.actual_quantity,null);assert.equal(snapshot?.action_authority,false);assert.equal(snapshot?.physical_execution,false);
  // Actual unchanged original-season plan consumer compares discovered quantity.
  const {projectManagerAutonomousSeasonPlanV1}=await import('../domain/program/manager_autonomous_season_plan_v1.js');
  const preview={status:'CURRENT_REFERENCE_PREVIEW',persisted:false,test_only:true,production_eligible:false,action_authority:false,input_sha256:'b'.repeat(64),decision_time:new Date(now).toISOString(),candidates:[{candidate_id:'N_BASE_REFERENCE',measure:{kind:'BASE_FERTILIZATION',area_ha:20,product_label:'N',product_rate_kg_per_ha:100,condition:'TEST_ONLY reference'},action_authority:false}]};
  const base={scope,program_fact_id:'program-fact',crop_code:'CORN',planned_area_ha:20,season_start:'2027-04-01',season_end:'2027-10-31',preview,now_ms:now};
  const nOnly={...r,candidate_ids:['N_BASE_REFERENCE']};
  const plan1=projectManagerAutonomousSeasonPlanV1({...base,resources:await reader(nOnly)});
  assert.equal(plan1.lines[0].status,'HOLD_SHORTFALL');assert.equal(plan1.lines[0].shortfall_quantity,1000);
  clock++;await emit('new-meter-a','stock_quantity','kg',3000);
  const plan2=projectManagerAutonomousSeasonPlanV1({...base,now_ms:clock,resources:await reader(nOnly)},plan1);
  assert.equal(plan2.lines[0].status,'AWAIT_SCIENCE_WINDOW');assert.equal(plan2.lines[0].shortfall_quantity,0);assert.equal(plan2.revision,2);

  // Another approved resource device connects without providing raw metric names.
  await define('skill-water','WATER_RESERVOIR');await connect('new-water-meter','skill-water');
  await emit('new-water-meter','tank_volume','m3',7000);await emit('new-water-meter','pump_flow','m3/h',250);await emit('new-water-meter','pump_ready','bool',true);
  snapshot=await reader(r);assert.equal(snapshot?.rows.length,3);
  const water=snapshot?.rows.find(x=>x.candidate_id==='IRRIGATION_REVIEW');assert.equal(water?.simulated_flow_m3_h,250);
  // 10s measurement expiry bounds deliverability, even though owner window is one day.
  assert.equal(water?.available_quantity,250*10000/3600000);
  clock++;await emit('new-water-meter','pump_flow','L/min',250);assert.equal((await reader(r))?.rows.some(x=>x.candidate_id==='IRRIGATION_REVIEW'),false);
  clock++;await emit('new-meter-a','stock_quantity','kg',5000,clock,'UNKNOWN_ADAPTER');assert.equal(await reader(r),null);
  clock++;await emit('new-meter-a','stock_quantity','kg',4000);assert.equal((await reader(nOnly))?.rows[0].available_quantity,4000);
  // A second device with same role is ambiguous; do not choose.
  await connect('new-meter-b','skill-n');await emit('new-meter-b','stock_quantity','kg',7000);
  assert.equal(await reader(nOnly),null);allowed=allowed.filter(x=>x!=='new-meter-b');assert.equal((await reader(nOnly))?.rows[0].available_quantity,4000);
  await define('skill-n','N_STOCK',{...sk('N_STOCK','UNSUPPORTED_PROTOCOL')},clock+1);clock++;
  assert.equal(await reader(nOnly),null);
  await define('skill-n','N_STOCK',{},clock+1);clock++;await emit('new-meter-a','stock_quantity','kg',4000);assert.equal((await reader(nOnly))?.rows[0].available_quantity,4000);
  await bind('new-meter-a','skill-n','DISABLED',clock+1);clock++;assert.equal(await reader(nOnly),null);
  await bind('new-meter-a','skill-n','ACTIVE',clock+1);clock++;assert.equal(await reader(nOnly),null);await emit('new-meter-a','stock_quantity','kg',4000);
  assert.equal((await reader(nOnly))?.rows[0].available_quantity,4000);
  await db.query("UPDATE device_credential_index_v1 SET status='REVOKED',revoked_ts_ms=$1 WHERE device_id='new-meter-a'",[clock]);assert.equal(await reader(nOnly),null);
  allowed=[];assert.equal(await reader(nOnly),null);
  clock=now+day;assert.equal(await reader(r),null);
 }finally{await db.close();}
});
