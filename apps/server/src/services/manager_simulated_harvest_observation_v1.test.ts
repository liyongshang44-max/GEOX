import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readManagerSimulatedHarvestObservationV1,validateSimulatedHarvestObservationIntegrityV1,type SimulatedHarvestBindingV1,type SimulatedHarvestObservationRequestV1,type SimulatedHarvestPortsV1} from './manager_simulated_harvest_observation_v1.js';
const now=Date.parse('2027-10-01T10:00:00Z'),scope={tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field',season_id:'season',program_id:'program'};
const req:SimulatedHarvestObservationRequestV1={scope,program_fact_id:'original-fact',crop_code:'CORN'};
const binding:SimulatedHarvestBindingV1={...req,device_id:'combine',source:'sim-scale',max_age_ms:3600000,mass_metric:'grain_mass',moisture_metric:'grain_moisture',batch_token_metric:'batch',price:{device_id:'price-board',source:'sim-price',metric:'grain_price',currency:'CNY',max_age_ms:30000}};
function raw(metric:string,unit:string,value:unknown,ts=now,device='combine',source='sim-scale'){
 const telemetry_id=createHash('sha256').update([scope.tenant_id,device,metric,ts].join('|')).digest('hex');
 return {fact_id:'raw_'+telemetry_id,source,record_json:{type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(ts).toISOString(),entity:{tenant_id:scope.tenant_id,device_id:device},payload:{telemetry_id,metric,unit,value,ts_ms:ts,source,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}}};
}
function fixture(){
 const rows=[raw('batch','batch_ref','batch-1'),raw('grain_mass','kg',50000),raw('grain_moisture','pct',14),raw('grain_price','CNY/kg',2,now,'price-board','sim-price')];
 let field='field',priceField='field',clock=now,bound=now-1000,grant=true;
 const ports:SimulatedHarvestPortsV1={clock:()=>clock,bindings:[binding],grantCurrent:async()=>grant,db:{async query(sql,values){assert.match(sql,/^SELECT/);if(sql.includes('device_binding_index'))return {rows:[{field_id:values[1]==='combine'?field:priceField,bound_ts_ms:bound}]};
 return {rows:rows.filter(x=>x.record_json.entity.device_id===values[1]&&x.record_json.payload.metric===values[2])};}}};
 return {ports,rows,setField:(x:string)=>field=x,setPriceField:(x:string)=>priceField=x,setNow:(x:number)=>clock=x,setGrant:(x:boolean)=>grant=x,setBound:(x:number)=>bound=x};
}
function reverse(v:any):any{if(Array.isArray(v))return v.map(reverse);if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).reverse().map(([k,x])=>[k,reverse(x)]));return v;}
test('automatically discover simulated batch from exact field-bound raw combine grain mass/moisture, price independently models wet-weight revenue only',async()=>{
 const f=fixture(),a=await readManagerSimulatedHarvestObservationV1(req,f.ports);assert.equal(a.status,'SIMULATED_OBSERVED');if(a.status!=='SIMULATED_OBSERVED')throw Error(a.reason);
 const r=a.receipt;assert.equal(r.batch_ref,'batch-1');assert.equal(r.simulated_grain_mass_kg,50000);assert.equal(r.simulated_moisture_pct,14);assert.equal(r.modeled_revenue?.modeled_total,100000);assert.equal(r.actual_harvest_kg,null);assert.equal(r.actual_revenue,null);assert.equal(r.maturity_established,false);assert.equal(r.harvest_schedule_established,false);assert.equal(r.action_authority,false);
 assert.equal(validateSimulatedHarvestObservationIntegrityV1(reverse(r)),true,'JSONB reordering invariant');assert.equal(validateSimulatedHarvestObservationIntegrityV1({...r,simulated_grain_mass_kg:1}),false);
 assert.deepEqual(await readManagerSimulatedHarvestObservationV1(req,f.ports),a);
 f.setNow(now+1000);f.rows[0]=raw('batch','batch_ref','batch-1',now+1000);f.rows[1]=raw('grain_mass','kg',51000,now+1000);f.rows[2]=raw('grain_moisture','pct',15,now+1000);
 const b=await readManagerSimulatedHarvestObservationV1(req,f.ports);if(b.status!=='SIMULATED_OBSERVED')throw Error(b.reason);
 assert.equal(b.receipt.receipt_id,r.receipt_id);assert.notEqual(b.receipt.harvest_evidence_sha256,r.harvest_evidence_sha256,'same batch conflicting evidence can be held by journal, not a new batch');
 f.rows[0]=raw('batch','batch_ref','batch-2',now+1000);
 const c=await readManagerSimulatedHarvestObservationV1(req,f.ports);if(c.status!=='SIMULATED_OBSERVED')throw Error(c.reason);assert.notEqual(c.receipt.receipt_id,r.receipt_id);
});
test('expired, foreign, wrong-unit, missing price produces unknown revenue without erasing simulated observation',async()=>{
 const f=fixture();
 const read=async()=>{const r=await readManagerSimulatedHarvestObservationV1(req,f.ports);if(r.status!=='SIMULATED_OBSERVED')throw Error(r.reason);assert.equal(r.receipt.price_status,'PRICE_UNKNOWN');assert.equal(r.receipt.modeled_revenue,null);return r.receipt;};
 f.setNow(now+30000);const a=await read();f.setNow(now);
 f.setPriceField('other');await read();f.setPriceField('field');
 f.rows[3]=raw('grain_price','EUR/kg',2,now,'price-board','sim-price');await read();f.rows.pop();const b=await read();
 assert.equal(a.receipt_id,b.receipt_id);assert.equal(a.harvest_evidence_sha256,b.harvest_evidence_sha256);assert.equal(validateSimulatedHarvestObservationIntegrityV1(b),true);
});
test('wrong Program/season/crop/batch, current field, stale/ambiguous/unpaired/missing/non-simulated raw pair HOLD',async()=>{
 const f=fixture(),h=async(input=req)=>assert.equal((await readManagerSimulatedHarvestObservationV1(input,f.ports)).status,'HOLD');
 await h({...req,program_fact_id:'other'});await h({...req,scope:{...scope,season_id:'other'}});await h({...req,crop_code:'SOYBEAN'});await h({...req,batch_ref:'other'});
 f.setField('foreign');await h();f.setField('field');
 f.rows[1]=raw('grain_mass','t',50000);await h();f.rows[1]=raw('grain_mass','kg',50000,now-1);await h();
 f.rows[1]=raw('grain_mass','kg',50000);f.rows[2]=raw('grain_moisture','pct',101);await h();f.rows[2]=raw('grain_moisture','pct',14);f.rows.push(f.rows[2]);await h();f.rows.pop();
 f.rows[1].record_json.payload.formal_eligible=true;await h();f.rows[1]=raw('grain_mass','kg',50000);f.rows[1].fact_id='forged';await h();f.rows[1]=raw('grain_mass','kg',50000);
 f.setNow(now+3600000);await h();f.setNow(now);f.setBound(now+1);await h();f.setBound(now-1000);f.setGrant(false);await h();
});
