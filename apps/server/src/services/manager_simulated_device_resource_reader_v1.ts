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
 // Only the server-side discovery adapter sets these read-only provenance pins.
 admitted_since_ms?:number;required_dev_source?:'DEVICE_SIMULATOR_V1';discovery_refs?:string[];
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
 (b.duration_ms===undefined||ms(b.duration_ms)&&b.duration_ms>0)&&
 (b.admitted_since_ms===undefined||ms(b.admitted_since_ms))&&
 (b.required_dev_source===undefined||b.required_dev_source==='DEVICE_SIMULATOR_V1')&&
 (b.discovery_refs===undefined||Array.isArray(b.discovery_refs)&&b.discovery_refs.length<=8&&b.discovery_refs.every(id));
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
    r.source!==b.source||p.source!==b.source||p.metric!==metric||p.unit!==unit||p.source_lane!=='SIMULATED_DEV_ONLY'||(b.required_dev_source&&p.dev_source!==b.required_dev_source)||p.is_simulated!==true||p.formal_eligible!==false||p.evidence_level!=='DEBUG'||
    !ms(p.ts_ms)||p.ts_ms<bound||p.ts_ms>now||p.ts_ms+b.max_age_ms<=now||Date.parse(j.occurred_at)!==p.ts_ms||
    q.rows[1]?.record_json?.payload?.ts_ms===p.ts_ms)return null;
  const telemetry=sha([b.scope.tenant_id,b.device_id,metric,p.ts_ms].join('|'));
  if(r.fact_id!=='raw_'+telemetry||p.telemetry_id!==telemetry)return null;
  const value=unit==='bool'?(p.value===true||p.value===1?1:p.value===false||p.value===0?0:null):typeof p.value==='number'&&Number.isFinite(p.value)&&p.value>=0?p.value:null;
  return value===null?null:{value,ts:p.ts_ms,expires:p.ts_ms+b.max_age_ms,fact_id:r.fact_id+':'+sha(JSON.stringify([value,p.unit,p.ts_ms]))};
 }
 return async function readSimulatedResources(request:Request):Promise<(Omit<AutonomousSimulatedResourceSnapshotV1,"rows"> & {rows:(AutonomousSimulatedResourceSnapshotV1["rows"][number]&{simulated_flow_m3_h:number|null})[]})|null>{
  const now=now_ms();if(!ms(now)||!same(request.scope,request.scope)||!id(request.program_fact_id)||!Array.isArray(request.candidate_ids)||request.candidate_ids.length>128||!request.candidate_ids.every(id))return null;
  const selected=config.filter(b=>same(b.scope,request.scope)&&b.program_fact_id===request.program_fact_id&&request.candidate_ids.includes(b.candidate_id));
  const observations: {b:SimulatedDeviceResourceBindingV1; quantity:number; flow:number|null; usable:boolean; ts:number; expires:number; facts:string[]; bound:number}[]=[];
  for(const b of selected){
   const bound=await db.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[b.scope.tenant_id,b.device_id]);
   const br=bound.rows[0],bt=typeof br?.bound_ts_ms==='number'||typeof br?.bound_ts_ms==='string'&&/^\d+$/.test(br.bound_ts_ms)?Number(br.bound_ts_ms):null;
   if(bound.rows.length!==1||br.field_id!==b.scope.field_id||!ms(bt)||bt>now)continue;
   const since=Math.max(bt,b.admitted_since_ms??0);
   const q=await readRaw(b,b.quantity.metric,b.quantity.unit,now,since);if(!q)continue;
   let volume=b.quantity.unit==='L'?q.value/1000:q.value;
   if(b.quantity.quantity_unit==='SEEDS'&&!Number.isSafeInteger(volume))continue;
   let flow:number|null=null,usable=true,ts=q.ts,expires=q.expires,facts=[q.fact_id];
   if(isWater(b)){
    const f=await readRaw(b,b.flow!.metric,b.flow!.unit,now,since),c=await readRaw(b,b.capability!.metric,b.capability!.unit,now,since);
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

// TEST_ONLY resource-reading capability of the existing Skill Registry. The
// registry names a reviewed adapter/semantic role, never a free-form metric,
// conversion or candidate. The authorized owner still limits the connection,
// resource and work window. A device cannot create a grant by advertising a
// skill or sending a raw value. No production/control capability is inferred.
export const SIMULATED_RESOURCE_READ_CAPABILITY_V1='SIMULATED_RESOURCE_READ_V1';
type Role='SEED_STOCK'|'N_STOCK'|'WATER_RESERVOIR';
type RolePolicy={resource_ref:string;max_age_ms:number;windows?:Window[];duration_ms?:number};
export type SimulatedResourceDiscoveryAdmissionV1={
 scope:Scope;program_fact_id:string;source:string;valid_until_ms:number;
 roles:Partial<Record<Role,RolePolicy>>;
 // Independently granted device connection IDs, re-read on every discovery.
 // A newly connected device needs only this identity/permission and an existing
 // registry Skill; the owner never supplies raw metric names or units.
 readCurrentDeviceIds:()=>Promise<readonly string[]|null>|readonly string[]|null;
};
type ResourceSchema=Pick<SimulatedDeviceResourceBindingV1,'quantity'|'flow'|'capability'>&{candidates:readonly string[]};
const schemas:Record<Role,ResourceSchema>={
 SEED_STOCK:{quantity:{metric:'stock_quantity',unit:'seed',quantity_unit:'SEEDS'},candidates:['SOWING_REFERENCE']},
 N_STOCK:{quantity:{metric:'stock_quantity',unit:'kg',quantity_unit:'KG_PRODUCT'},candidates:['N_BASE_REFERENCE','N_TOP_REFERENCE']},
 WATER_RESERVOIR:{quantity:{metric:'tank_volume',unit:'m3',quantity_unit:'M3_GROSS'},flow:{metric:'pump_flow',unit:'m3/h'},capability:{metric:'pump_ready',unit:'bool'},candidates:['IRRIGATION_REVIEW']},
};
const timestamp=(x:unknown)=>x instanceof Date?x.getTime():typeof x==='string'?Date.parse(x):NaN;
function latestUnique(rows:any[]){
 if(!rows.length)return null;
 const max=Math.max(...rows.map(r=>timestamp(r.occurred_at))),latest=rows.filter(r=>timestamp(r.occurred_at)===max);
 return ms(max)&&latest.length===1&&id(latest[0].fact_id)?latest[0]:null;
}
const sameTriple=(p:any,s:Scope)=>p?.tenant_id===s.tenant_id&&p.project_id===s.project_id&&p.group_id===s.group_id;
function resourceRole(p:any):Role|null{
 const d=p?.binding_conditions?.simulated_resource_read_v1;
 return p?.category==='DEVICE'&&p.status==='ACTIVE'&&p.enabled===true&&p.scope_type==='TENANT'&&p.rollout_mode==='DIRECT'&&p.trigger_stage==='before_recommendation'&&
 Array.isArray(p.capabilities)&&p.capabilities.length===1&&p.capabilities[0]===SIMULATED_RESOURCE_READ_CAPABILITY_V1&&
 d&&typeof d==='object'&&!Array.isArray(d)&&Object.keys(d).length===2&&d.adapter==='DEVICE_SIMULATOR_V1'&&typeof d.role==='string'&&Object.hasOwn(schemas,d.role)?d.role as Role:null;
}
export function createManagerSkillDiscoveredSimulatedDeviceResourceReaderV1({db,admission,now_ms=Date.now}:{db:Database;admission:SimulatedResourceDiscoveryAdmissionV1;now_ms?:()=>number}){
 const {readCurrentDeviceIds,...raw}=admission,grant=structuredClone(raw);
 const {scope,program_fact_id,source,roles}=grant;
 if(!same(scope,scope)||!id(program_fact_id)||!id(source)||!ms(grant.valid_until_ms)||typeof readCurrentDeviceIds!=='function'||
   !roles||Object.keys(roles).some(k=>!Object.hasOwn(schemas,k))||
   new Set(Object.values(roles).map(x=>x?.resource_ref)).size!==Object.keys(roles).length)throw Error('SIM_RESOURCE_DISCOVERY_ADMISSION_INVALID');

 async function discover(req:Request,now:number):Promise<SimulatedDeviceResourceBindingV1[]|null>{
  if(!ms(now)||now>=grant.valid_until_ms||!same(req.scope,scope)||req.program_fact_id!==program_fact_id||
    !Array.isArray(req.candidate_ids)||req.candidate_ids.length>128||!req.candidate_ids.every(id))return null;
  const granted=await readCurrentDeviceIds();
  if(!granted||!Array.isArray(granted)||!granted.length||granted.length>128||!granted.every(id)||new Set(granted).size!==granted.length)return null;
  const devIds=[...granted].sort();
  // Read the original registry ledger, not its potentially stale read index.
  // Use the same current-state semantics as the registered observation route.
  const registry=await db.query(`SELECT fact_id,occurred_at,record_json FROM public.facts
   WHERE source='api/skill_registry/v1' AND record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2
    AND record_json#>>'{payload,group_id}'=$3 AND
    ((record_json->>'type'='skill_binding_v1' AND record_json#>>'{payload,scope_type}'='DEVICE'
      AND record_json#>>'{payload,bind_target}'=ANY($4::text[]))
      OR (record_json->>'type'='skill_definition_v1' AND record_json#>'{payload,capabilities}' ? $5))
   ORDER BY occurred_at DESC LIMIT 513`,[scope.tenant_id,scope.project_id,scope.group_id,devIds,SIMULATED_RESOURCE_READ_CAPABILITY_V1]);
  if(registry.rows.length>512)return null;
  const defs=registry.rows.filter(r=>r.record_json?.type==='skill_definition_v1'&&sameTriple(r.record_json.payload,scope));
  const bindings=registry.rows.filter(r=>r.record_json?.type==='skill_binding_v1'&&sameTriple(r.record_json.payload,scope));
  const found:{role:Role;device:string;refs:string[];since:number}[]=[];
  for(const device of devIds){
   const applicable=bindings.filter(r=>r.record_json.payload.bind_target===device);
   for(const skillId of new Set(applicable.map(r=>r.record_json.payload.skill_id).filter(id))){
    // Any latest disable, version change or same-time conflict invalidates the
    // prior active binding; never fall back to an older skill version.
    const br=latestUnique(applicable.filter(r=>r.record_json.payload.skill_id===skillId));
    const b=br?.record_json?.payload;
    if(!b||!id(b.version)||b.status!=='ACTIVE'||b.category!=='DEVICE'||b.rollout_mode!=='DIRECT'||b.trigger_stage!=='before_recommendation')continue;
    // The complete definition history of this skill/version is read below,
    // including a later definition that drops the capability. This avoids
    // interpreting a filtered historic ACTIVE as current.
    if(!defs.some(r=>r.record_json.payload.skill_id===skillId))continue;
    const all=await db.query(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='api/skill_registry/v1'
     AND record_json->>'type'='skill_definition_v1' AND record_json#>>'{payload,tenant_id}'=$1
     AND record_json#>>'{payload,project_id}'=$2 AND record_json#>>'{payload,group_id}'=$3
     AND record_json#>>'{payload,skill_id}'=$4 AND record_json#>>'{payload,version}'=$5
     ORDER BY occurred_at DESC LIMIT 2`,[scope.tenant_id,scope.project_id,scope.group_id,skillId,b.version]);
    const dr=latestUnique(all.rows),d=dr?.record_json?.payload,role=resourceRole(d);
    if(!role||!roles[role]||!schemas[role].candidates.some(x=>req.candidate_ids.includes(x))||!sameTriple(d,scope)||d.skill_id!==skillId||d.version!==b.version)continue;
    const r=await db.query(`SELECT f.fact_id,f.occurred_at,f.record_json,d.device_mode,c.credential_id,c.issued_ts_ms
       FROM public.facts f JOIN public.device_index_v1 d ON d.tenant_id=$1 AND d.device_id=$2
       JOIN public.device_credential_index_v1 c ON c.tenant_id=d.tenant_id AND c.device_id=d.device_id
        AND c.credential_id=d.last_credential_id AND c.status='ACTIVE' AND c.revoked_ts_ms IS NULL
       WHERE f.source='control' AND f.record_json->>'type'='device_registered_v1'
        AND f.record_json#>>'{entity,tenant_id}'=$1 AND f.record_json#>>'{entity,device_id}'=$2
        AND d.device_mode='simulator' AND d.last_credential_status='ACTIVE'
       ORDER BY f.occurred_at DESC LIMIT 2`,[scope.tenant_id,device]);
    const reg=latestUnique(r.rows),registered=reg?.record_json;
    if(!reg||reg.device_mode!=='simulator'||registered?.entity?.tenant_id!==scope.tenant_id||registered?.entity?.device_id!==device||registered?.payload?.device_mode!=='simulator'||!id(reg.credential_id)||reg.issued_ts_ms==null||!ms(Number(reg.issued_ts_ms))||Number(reg.issued_ts_ms)<=0)continue;
    const since=Math.max(timestamp(br.occurred_at),timestamp(dr.occurred_at),timestamp(reg.occurred_at),Number(reg.issued_ts_ms));
    if(!ms(since)||since>now)continue;
    found.push({role,device,refs:[reg.fact_id,reg.credential_id,br.fact_id,dr.fact_id],since});
   }
  }
  // Two devices claiming a single stock or one device claiming two unrelated
  // stocks is an unresolved mapping, not an invitation to choose or double count.
  const out:SimulatedDeviceResourceBindingV1[]=[];
  for(const item of found){
   if(found.filter(x=>x.role===item.role||x.device===item.device).length!==1)continue;
   const policy=roles[item.role]!,schema=schemas[item.role];
   // Modeled resource windows describe hypothetical availability, not
   // physical execution or extension of the wall-clock consent. Keep the
   // existing modeled window and cap the snapshot's validity separately.
   const windows=policy.windows??[];
   for(const candidate_id of schema.candidates.filter(x=>req.candidate_ids.includes(x))){
    const b={scope,program_fact_id,candidate_id,resource_ref:policy.resource_ref,device_id:item.device,source,max_age_ms:policy.max_age_ms,quantity:schema.quantity,
     flow:schema.flow,capability:schema.capability,windows,duration_ms:policy.duration_ms,admitted_since_ms:item.since,required_dev_source:'DEVICE_SIMULATOR_V1' as const,discovery_refs:item.refs};
    if(!validBinding(b))return null;
    out.push(b);
   }
  }
  return out.sort((a,b)=>a.candidate_id.localeCompare(b.candidate_id));
 }
 return async function readDiscoveredResources(req:Request){
  const config=await discover(req,now_ms());
  if(!config?.length)return null;
  const snapshot=await createManagerSimulatedDeviceResourceReaderV1({db,bindings:config,now_ms})(req);
  const checkedAt=now_ms(),current=await discover(req,checkedAt);
  // Recheck both authority and the precise registry/credential version before
  // returning. A revocation or replacement during the read invalidates it.
  if(!snapshot||!current||JSON.stringify(config)!==JSON.stringify(current)||checkedAt>=snapshot.valid_until_ms)return null;
  return {...snapshot,valid_until_ms:Math.min(snapshot.valid_until_ms,grant.valid_until_ms)};
 };
}
