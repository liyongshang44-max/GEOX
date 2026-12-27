// TEST_ONLY bridge: already retained raw telemetry -> original planning port.
// No ingestion, permission grant, resource reservation or actual quantity.
import {createHash} from 'node:crypto';
import type {AutonomousSimulatedResourceSnapshotV1} from '../domain/program/manager_autonomous_season_plan_v1.js';
type Scope=AutonomousSimulatedResourceSnapshotV1['scope'];
type Request={scope:Scope;program_fact_id:string;candidate_ids:string[]};
type Window={start_ms:number;end_ms:number};
type Quantity={metric:string;unit:'m3'|'L'|'seed'|'kg';quantity_unit:'M3_GROSS'|'SEEDS'|'KG_PRODUCT'};
export type SimulatedDeviceResourceBindingV1={
 scope:Scope;program_fact_id:string;candidate_id:string;resource_ref:string;device_id:string;source:string;max_age_ms:number;
 quantity:Quantity;flow?:{metric:string;unit:'m3/h'|'L/min'};capability?:{metric:string;unit:'bool'};windows?:Window[];duration_ms?:number;
};
type Database={query:(sql:string,values:any[])=>Promise<{rows:any[]}>};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(x:unknown)=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const same=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const ms=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
const sha=(x:string)=>createHash('sha256').update(x).digest('hex');
const units={m3:'M3_GROSS',L:'M3_GROSS',seed:'SEEDS',kg:'KG_PRODUCT'} as const;
const isWater=(b:SimulatedDeviceResourceBindingV1)=>b.quantity.quantity_unit==='M3_GROSS';
function validBinding(b:SimulatedDeviceResourceBindingV1){
 const m=[b.quantity?.metric,b.flow?.metric,b.capability?.metric].filter(x=>x!==undefined);
 const w=b.windows??[];
 return same(b.scope,b.scope)&&[b.program_fact_id,b.candidate_id,b.resource_ref,b.device_id].every(id)&&typeof b.source==='string'&&b.source.length>0&&b.source.length<=256&&!/[\x00-\x1f\x7f]/.test(b.source)&&ms(b.max_age_ms)&&b.max_age_ms>0&&b.max_age_ms<=86400000&&
 b.quantity&&units[b.quantity.unit]===b.quantity.quantity_unit&&m.every(id)&&new Set(m).size===m.length&&
 (isWater(b)?!!b.flow&&['m3/h','L/min'].includes(b.flow.unit)&&b.capability?.unit==='bool'&&w.length>0:!b.flow&&!b.capability)&&
 w.length<=64&&w.every(x=>ms(x.start_ms)&&ms(x.end_ms)&&x.end_ms>x.start_ms)&&
 (b.duration_ms===undefined||ms(b.duration_ms)&&b.duration_ms>0);
}
function mergedWindows(w:Window[],now:number,until:number):Window[]{
 const out:Window[]=[];
 for(const x of w.map(x=>({start_ms:Math.max(now,x.start_ms),end_ms:Math.min(until,x.end_ms)})).filter(x=>x.end_ms>x.start_ms).sort((a,b)=>a.start_ms-b.start_ms)){
  const prev=out.at(-1);if(prev&&x.start_ms<=prev.end_ms)prev.end_ms=Math.max(prev.end_ms,x.end_ms);else out.push(x);
 }return out;
}
export function createManagerSimulatedDeviceResourceReaderV1({db,bindings,now_ms=Date.now}:{db:Database;bindings:SimulatedDeviceResourceBindingV1[];now_ms?:()=>number}){
 // Configuration is server-trusted and copied once; never accept a device,
 // metric or unit from a manager request or derive authority from raw data.
 const config=structuredClone(bindings);
 if(config.length>128||!config.every(validBinding))throw Error('SIM_RESOURCE_BINDING_INVALID');
 if(config.some((b,i)=>config.slice(0,i).some(a=>same(a.scope,b.scope)&&a.program_fact_id===b.program_fact_id&&a.candidate_id===b.candidate_id)))throw Error('SIM_RESOURCE_BINDING_AMBIGUOUS');
 async function readRaw(b:SimulatedDeviceResourceBindingV1,metric:string,unit:string,now:number,bound:number){
  const q=await db.query(`SELECT fact_id,source,record_json FROM public.facts
   WHERE record_json->>'type'='raw_telemetry_v1' AND record_json#>>'{entity,tenant_id}'=$1
   AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,metric}'=$3
   ORDER BY occurred_at DESC,fact_id DESC LIMIT 2`,[b.scope.tenant_id,b.device_id,metric]);
  const r=q.rows[0],j=r?.record_json,p=j?.payload;
  if(!r||!p||j.type!=='raw_telemetry_v1'||j.schema_version!==1||j.entity?.tenant_id!==b.scope.tenant_id||j.entity?.device_id!==b.device_id||
    r.source!==b.source||p.source!==b.source||p.metric!==metric||p.unit!==unit||p.source_lane!=='SIMULATED_DEV_ONLY'||p.is_simulated!==true||p.formal_eligible!==false||p.evidence_level!=='DEBUG'||
    !ms(p.ts_ms)||p.ts_ms<bound||p.ts_ms>now||p.ts_ms+b.max_age_ms<=now||Date.parse(j.occurred_at)!==p.ts_ms||
    q.rows[1]?.record_json?.payload?.ts_ms===p.ts_ms)return null;
  const telemetry=sha([b.scope.tenant_id,b.device_id,metric,p.ts_ms].join('|'));
  if(r.fact_id!=='raw_'+telemetry||p.telemetry_id!==telemetry)return null;
  const value=unit==='bool'?(p.value===true||p.value===1?1:p.value===false||p.value===0?0:null):typeof p.value==='number'&&Number.isFinite(p.value)&&p.value>=0?p.value:null;
  return value===null?null:{value,ts:p.ts_ms,expires:p.ts_ms+b.max_age_ms,fact_id:r.fact_id+':'+sha(JSON.stringify([value,p.unit,p.ts_ms]))};
 }
 return async function readSimulatedResources(request:Request):Promise<(AutonomousSimulatedResourceSnapshotV1 & {rows:(AutonomousSimulatedResourceSnapshotV1["rows"][number]&{simulated_flow_m3_h:number|null})[]})|null>{
  const now=now_ms();if(!ms(now)||!same(request.scope,request.scope)||!id(request.program_fact_id)||!Array.isArray(request.candidate_ids)||request.candidate_ids.length>128||!request.candidate_ids.every(id))return null;
  const selected=config.filter(b=>same(b.scope,request.scope)&&b.program_fact_id===request.program_fact_id&&request.candidate_ids.includes(b.candidate_id));
  const observations: {b:SimulatedDeviceResourceBindingV1; quantity:number; flow:number|null; usable:boolean; ts:number; expires:number; facts:string[]; bound:number}[]=[];
  for(const b of selected){
   const bound=await db.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[b.scope.tenant_id,b.device_id]);
   const br=bound.rows[0],bt=typeof br?.bound_ts_ms==='number'||typeof br?.bound_ts_ms==='string'&&/^\d+$/.test(br.bound_ts_ms)?Number(br.bound_ts_ms):null;
   if(bound.rows.length!==1||br.field_id!==b.scope.field_id||!ms(bt)||bt>now)continue;
   const q=await readRaw(b,b.quantity.metric,b.quantity.unit,now,bt);if(!q)continue;
   let volume=b.quantity.unit==='L'?q.value/1000:q.value;
   if(b.quantity.quantity_unit==='SEEDS'&&!Number.isSafeInteger(volume))continue;
   let flow:number|null=null,usable=true,ts=q.ts,expires=q.expires,facts=[q.fact_id];
   if(isWater(b)){
    const f=await readRaw(b,b.flow!.metric,b.flow!.unit,now,bt),c=await readRaw(b,b.capability!.metric,b.capability!.unit,now,bt);
    if(!f||!c)continue;
    flow=b.flow!.unit==='L/min'?f.value*0.06:f.value;usable=c.value===1;
    ts=Math.min(ts,f.ts,c.ts);expires=Math.min(expires,f.expires,c.expires);facts.push(f.fact_id,c.fact_id);
   }
   if(!Number.isFinite(volume)||flow!==null&&!Number.isFinite(flow))continue;
   observations.push({b,quantity:volume,flow,usable,ts,expires,facts,bound:bt});
  }
  // Recheck current device bindings before projection; no stale cross-field join.
  for(const o of observations){
   const q=await db.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[o.b.scope.tenant_id,o.b.device_id]);
   if(q.rows.length!==1||q.rows[0].field_id!==o.b.scope.field_id||q.rows[0].bound_ts_ms==null||Number(q.rows[0].bound_ts_ms)!==o.bound)return null;
  }
  if(!observations.length)return null;
  const until=Math.min(...observations.map(x=>x.expires)),observed=Math.min(...observations.map(x=>x.ts));
  const rows=observations.map(o=>{
   const windows=mergedWindows(o.b.windows??[],now,until);
   // Reservoir volume is not deliverable without current flow, capability,
   // and a separately configured time window. Zero is evidenced only.
   const available=o.flow===null?o.quantity:o.usable?Math.min(o.quantity,o.flow*windows.reduce((v,w)=>v+(w.end_ms-w.start_ms),0)/3600000):0;
   return {candidate_id:o.b.candidate_id,resource_ref:o.b.resource_ref,available_quantity:Number.isFinite(available)?available:null,quantity_unit:o.b.quantity.quantity_unit,simulated_flow_m3_h:o.flow,duration_ms:o.b.duration_ms??null,windows};
  });
  // A shared resource may not be double-counted or have contradictory readings.
  if(rows.some(r=>rows.some(s=>s.resource_ref===r.resource_ref&&(s.available_quantity!==r.available_quantity||s.quantity_unit!==r.quantity_unit))))return null;
  const source_ref='sim-device-resource-'+sha(JSON.stringify(observations.map(o=>({binding:o.b,facts:o.facts,bound:o.bound}))));
  return {scope:structuredClone(request.scope),program_fact_id:request.program_fact_id,source_ref,observed_at_ms:observed,valid_until_ms:until,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows};
 };
}
