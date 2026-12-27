import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createManagerSimulatedDeviceResourceReaderV1,type SimulatedDeviceResourceBindingV1} from './manager_simulated_device_resource_reader_v1.js';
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
