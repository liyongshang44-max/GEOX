// TEST_ONLY bridge: already retained raw telemetry -> original planning port.
// No ingestion, permission grant, resource reservation or actual quantity.
import {DEVICE_TEMPLATES_V1} from '../domain/device_templates/device_templates_v1.js';
import {createHash} from 'node:crypto';
import type {SimulatedDeviceConnectionGrantV1} from '../routes/manager_simulated_device_connection_v1.js';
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
 // Durable first-connection proof; no pre-connection telemetry (even same-ms).
 connection_bound_ms?:number;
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
 (b.connection_bound_ms===undefined||ms(b.connection_bound_ms)&&b.connection_bound_ms>0)&&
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
   if(bound.rows.length!==1||br.field_id!==b.scope.field_id||!ms(bt)||bt>now||b.connection_bound_ms!==undefined&&b.connection_bound_ms!==bt)continue;
   const since=Math.max(bt,b.admitted_since_ms??0,b.connection_bound_ms===undefined?0:b.connection_bound_ms+1);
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
type Role='SEED_STOCK'|'N_STOCK'|'P_STOCK'|'WATER_RESERVOIR';
type RolePolicy={resource_ref:string;max_age_ms:number;windows?:Window[];duration_ms?:number};
export type SimulatedResourceDiscoveryAdmissionV1={
 scope:Scope;program_fact_id:string;source:string;valid_until_ms:number;
 roles:Partial<Record<Role,RolePolicy>>;
 // When the original manager connection path is used, the trusted
 // independent resource caller pins that connection approval and actor.
 // Neither this pin nor the read-only binding proof grants authority: the
 // current independently authorized device IDs are still read each time.
 connection_evidence?:{approval_ref:string;actor_id:string};
 // Independently granted device connection IDs, re-read on every discovery.
 // A newly connected device needs only this identity/permission and an existing
 // registry Skill; the owner never supplies raw metric names or units.
 readCurrentDeviceIds:()=>Promise<readonly string[]|null>|readonly string[]|null;
};
type ResourceSchema=Pick<SimulatedDeviceResourceBindingV1,'quantity'|'flow'|'capability'>&{candidates:readonly string[]};
const schemas:Record<Role,ResourceSchema>={
 SEED_STOCK:{quantity:{metric:'stock_quantity',unit:'seed',quantity_unit:'SEEDS'},candidates:['SOWING_REFERENCE']},
 N_STOCK:{quantity:{metric:'stock_quantity',unit:'kg',quantity_unit:'KG_PRODUCT'},candidates:['N_BASE_REFERENCE','N_TOP_REFERENCE']},
 P_STOCK:{quantity:{metric:'stock_quantity',unit:'kg',quantity_unit:'KG_PRODUCT'},candidates:['P_BASE_REFERENCE']},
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
// Explicit existing simulator-only review raw contracts; no physical
// calibration, scientific qualification, equipment dispatch or resource grant.
export const SIMULATED_REVIEW_SOURCE_READ_CAPABILITY_V1='SIMULATED_REVIEW_SOURCE_READ_V1';
export const SIMULATED_REVIEW_SOURCE_ROLES_V1={
 // Independent direct modeled field phenotype observations for irrigation
 // applicability. Never infer growth stage, Kc, actual field conditions or
 // dispatch authority from this read-only DEVICE role.
 IRRIGATION_PHENOLOGY:[['sample_count','count','模拟样本数量'],['silks_visible_outside_husk_count','count','模拟可见花丝株数'],['tassels_fully_emerged_count','count','模拟雄穗完全抽出株数'],['dent_count','count','模拟凹粒株数'],['black_layer_count','count','模拟黑层株数'],['senescent_leaf_count','count','模拟衰老叶片数量'],['row_leaf_intermingling_observed','bool','模拟行间叶片交叠观察'],['near_complete_soil_shading_observed','bool','模拟近完全土面遮阴观察'],['green_canopy_active','bool','模拟绿色冠层活性'],['harvest_or_termination_observed','bool','模拟收获或终止观察']],
 N_TOP_STAGE:[['leaf_collar_count','count','模拟叶领计数'],['exceptionally_cold_wet_spring','bool','模拟冷湿春季'],['low_mineralization_concern','bool','模拟矿化条件']],
 N_TOP_SAMPLE:[['sample_nmin','kg_N/ha','模拟土样Nmin'],['sample_depth_top','cm','模拟取样上界'],['sample_depth_bottom','cm','模拟取样下界'],['sample_row_distance','cm','模拟距作物行']],
 N_TOP_ACCESS:[['n_top_trafficable','bool','模拟田面通行']],
 N_TOP_WEATHER:[['n_top_weather_access','bool','模拟追肥天气条件'],['n_top_window_start','epoch_ms','模拟窗口起点'],['n_top_window_end','epoch_ms','模拟窗口终点']],
 HARVEST_KERNEL:[['preharvest_kernel_moisture','percent','模拟收获前籽粒水分'],['preharvest_kernel_uncertainty','percentage_point','模拟测量不确定度'],['preharvest_kernel_sample_id','id','模拟样本标识']],
 HARVEST_PHENOLOGY:[['preharvest_black_layer','bool','模拟黑层观察']],
 // Manitoba A independently observes physiological maturity cause.
 // The established B role above remains exactly one black-layer metric.
 HARVEST_PHENOLOGY_A:[['preharvest_black_layer','bool','模拟黑层观察'],['preharvest_no_premature_frost','bool','模拟无提前霜冻观察'],['preharvest_no_premature_disease','bool','模拟无提前病害观察'],['preharvest_no_premature_death','bool','模拟无提前死亡观察']],
 HARVEST_ACCESS:[['harvest_field_trafficable','bool','模拟收获田面通行']],
 HARVEST_WEATHER:[['harvest_weather_access','bool','模拟收获天气条件'],['harvest_weather_start','ISO_INSTANT','模拟天气窗口起点'],['harvest_weather_end','ISO_INSTANT','模拟天气窗口终点']],
 HARVEST_EQUIPMENT:[['harvest_combine_ready','bool','模拟玉米收获机可用'],['harvest_combine_start','ISO_INSTANT','模拟设备窗口起点'],['harvest_combine_end','ISO_INSTANT','模拟设备窗口终点']],
 // Independently admitted read-only route capacity and observations. Kg
 // expresses modeled receiving/transport capacity, never harvested mass.
 HARVEST_RISK:[['harvest_stalk_lodging_clear','bool','模拟倒伏风险观察'],['harvest_ear_drop_clear','bool','模拟落穗风险观察'],['harvest_stalk_rot_clear','bool','模拟茎腐风险观察'],['harvest_quality_risk_clear','bool','模拟籽粒质量风险观察']],
 HARVEST_CALIBRATION:[['harvest_combine_calibrated','bool','模拟收获机校准状态'],['harvest_calibrated_combine_id','id','模拟已校准设备标识']],
 HARVEST_TRANSPORT:[['harvest_transport_available_kg','kg','模拟可用运输容量']],
 HARVEST_RECEPTION:[['harvest_wet_receiving_available_kg','kg','模拟可用湿粮接收容量']],
 HARVEST_DRYING:[['harvest_dryer_accept_available_kg','kg','模拟可用烘干接收容量'],['harvest_dryer_safe_route_ready','bool','模拟烘干通路就绪'],['harvest_dryer_target_moisture_pct','percent','模拟烘干目标含水率']],
 HARVEST_STORAGE:[['harvest_dry_storage_available_kg','kg','模拟可用干粮仓容'],['harvest_dry_storage_safe_ready','bool','模拟干粮仓储就绪']],
} as const;
type ReviewRole=keyof typeof SIMULATED_REVIEW_SOURCE_ROLES_V1;
function reviewRole(p:any):ReviewRole|null{
 const d=p?.binding_conditions?.simulated_review_source_read_v1;
 return p?.category==='DEVICE'&&p.status==='ACTIVE'&&p.enabled===true&&p.scope_type==='TENANT'&&p.rollout_mode==='DIRECT'&&p.trigger_stage==='before_recommendation'&&
  Array.isArray(p.capabilities)&&p.capabilities.length===1&&p.capabilities[0]===SIMULATED_REVIEW_SOURCE_READ_CAPABILITY_V1&&
  d&&typeof d==='object'&&!Array.isArray(d)&&Object.keys(d).length===2&&d.adapter==='DEVICE_SIMULATOR_V1'&&typeof d.role==='string'&&Object.hasOwn(SIMULATED_REVIEW_SOURCE_ROLES_V1,d.role)?d.role as ReviewRole:null;
}
// Mechanical-model placement capability is separate from stock and from
// scientific method qualification. No other device role can inherit it.
export const SIMULATED_BAND_APPLICATION_READ_CAPABILITY_V1='SIMULATED_BAND_APPLICATION_READ_V1';
const bandDescriptors={
 SPRING_BANDED_MODEL:[['placement_mode','id','模拟春季条施模式'],['band_depth','cm','模拟条施深度'],['band_width','cm','模拟条带宽度'],['band_spacing','cm','模拟条带间距'],['application_throughput','kg/h','模拟施肥吞吐'],['application_duration','ms','模拟设备时窗']],
 SIDE_BANDED_MODEL:[['placement_mode','id','模拟种行侧条施模式'],['band_depth','cm','模拟侧条带深度'],['band_width','cm','模拟条带宽度'],['band_spacing','cm','模拟条带间距'],['seed_row_side_offset','cm','模拟相对种行侧距'],['seed_path_ref','id','独立模拟种行证据'],['seed_path_sha256','sha256','独立模拟种行证据摘要'],['application_throughput','kg/h','模拟施肥吞吐'],['application_duration','ms','模拟设备时窗']]
} as const;
type BandRole=keyof typeof bandDescriptors;
function bandRole(p:any):BandRole|null{
 const d=p?.binding_conditions?.simulated_band_application_read_v1;
 return p?.category==='DEVICE'&&p.status==='ACTIVE'&&p.enabled===true&&p.scope_type==='TENANT'&&p.rollout_mode==='DIRECT'&&p.trigger_stage==='before_recommendation'&&
  Array.isArray(p.capabilities)&&p.capabilities.length===1&&p.capabilities[0]===SIMULATED_BAND_APPLICATION_READ_CAPABILITY_V1&&
  d&&typeof d==='object'&&!Array.isArray(d)&&Object.keys(d).length===2&&d.adapter==='DEVICE_SIMULATOR_V1'&&typeof d.placement==='string'&&Object.hasOwn(bandDescriptors,d.placement)?d.placement as BandRole:null;
}
export const readCurrentSimulatedBandApplicationCapabilityV1=(db:Database,scope:Pick<Scope,'tenant_id'|'project_id'|'group_id'>,device:string,now=Date.now())=>readCurrentSimulatedRoleCapabilityV1(db,scope,device,now,false,false,true);
// Narrow native connection descriptor for explicit simulator-only stock
// templates, using the same current DEVICE Skill role as the resource reader.
export const readCurrentSimulatedStockCapabilityV1=(db:Database,scope:Pick<Scope,'tenant_id'|'project_id'|'group_id'>,device:string,now=Date.now())=>readCurrentSimulatedRoleCapabilityV1(db,scope,device,now,false);
export const readCurrentSimulatedReviewCapabilityV1=(db:Database,scope:Pick<Scope,'tenant_id'|'project_id'|'group_id'>,device:string,now=Date.now())=>readCurrentSimulatedRoleCapabilityV1(db,scope,device,now,true);
// A reservoir keeps its existing native flow-meter observation capability;
// the independently bound water resource DEVICE Skill is additionally required
// for a grouped role assignment. No type or stock role is synthesized.
export const readCurrentSimulatedWaterCapabilityV1=(db:Database,scope:Pick<Scope,'tenant_id'|'project_id'|'group_id'>,device:string,now=Date.now())=>readCurrentSimulatedRoleCapabilityV1(db,scope,device,now,false,true);
async function readCurrentSimulatedRoleInputsV1(db:Database,scope:Pick<Scope,'tenant_id'|'project_id'|'group_id'>,device:string,now:number){
 if(!id(device)||!ms(now)||!['tenant_id','project_id','group_id'].every(k=>id(scope[k as keyof typeof scope])))return null;
 const regs=await db.query(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='control' AND record_json->>'type'='device_registered_v1'
 AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 ORDER BY occurred_at DESC LIMIT 2`,[scope.tenant_id,device]);
 const bindings=await db.query(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='api/skill_registry/v1' AND record_json->>'type'='skill_binding_v1'
 AND record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2 AND record_json#>>'{payload,group_id}'=$3
 AND record_json#>>'{payload,scope_type}'='DEVICE' AND record_json#>>'{payload,bind_target}'=$4 ORDER BY occurred_at DESC LIMIT 513`,[scope.tenant_id,scope.project_id,scope.group_id,device]);
 return {regs:regs.rows,bindings:bindings.rows,readDefs:async(skill:string,version:string)=>{const defs=await db.query(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='api/skill_registry/v1' AND record_json->>'type'='skill_definition_v1'
    AND record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2 AND record_json#>>'{payload,group_id}'=$3
    AND record_json#>>'{payload,skill_id}'=$4 AND record_json#>>'{payload,version}'=$5 ORDER BY occurred_at DESC LIMIT 2`,[scope.tenant_id,scope.project_id,scope.group_id,skill,version]);
  return defs.rows;}};
}
async function readCurrentSimulatedRoleCapabilityV1(db:Database,scope:Pick<Scope,'tenant_id'|'project_id'|'group_id'>,device:string,now:number,review:boolean,water=false,band=false){
 const input=await readCurrentSimulatedRoleInputsV1(db,scope,device,now);if(!input)return null;
 return projectCurrentSimulatedRoleCapabilityV1(device,now,review,water,input.regs,input.bindings,input.readDefs,band);
}
// The stock and band projectors in one initial P proof consume the same
// current native rows. Each retains its original role/identity validation.
// Only this invocation de-duplicates exact referenced definition reads;
// the caller still performs its original independent final native re-read.
export async function readCurrentSimulatedStockAndBandCapabilitiesV1(db:Database,scope:Pick<Scope,'tenant_id'|'project_id'|'group_id'>,device:string,now=Date.now()){
 const input=await readCurrentSimulatedRoleInputsV1(db,scope,device,now);if(!input)return {stock:null,band:null};
 const defs=new Map<string,Promise<any[]>>(),readDefs=(skill:string,version:string)=>{const key=JSON.stringify([skill,version]);let found=defs.get(key);if(!found){found=input.readDefs(skill,version);defs.set(key,found);}return found;};
 const stock=await projectCurrentSimulatedRoleCapabilityV1(device,now,false,false,input.regs,input.bindings,readDefs,false);
 const band=await projectCurrentSimulatedRoleCapabilityV1(device,now,false,false,input.regs,input.bindings,readDefs,true);
 return {stock,band};
}
async function projectCurrentSimulatedRoleCapabilityV1(device:string,now:number,review:boolean,water:boolean,regRows:any[],bindingRows:any[],readDefs:(skill:string,version:string)=>Promise<any[]>,band=false){
 const regs={rows:regRows},bindings={rows:bindingRows};
 const r=latestUnique(regs.rows),rp=r?.record_json?.payload,template=rp?.device_template,t=DEVICE_TEMPLATES_V1[template],role=water&&template==='flow_meter'?'WATER_RESERVOIR':t?.simulated_resource_role;
 if(!r||rp.device_mode!=='simulator'||rp.device_template_registry_ref||(review?t?.simulated_review_source!==true:!role||!Object.hasOwn(schemas,role))||timestamp(r.occurred_at)>now)return null;
 if(bindings.rows.length>512)return null;
 const matches:{role:Role|ReviewRole|BandRole;skill_id:string;version:string;binding_fact_id:string;definition_fact_id:string;since:number}[]=[];
 for(const skill of new Set(bindings.rows.map(x=>x.record_json?.payload?.skill_id).filter(id))){
  const b=latestUnique(bindings.rows.filter(x=>x.record_json?.payload?.skill_id===skill)),p=b?.record_json?.payload;
  if(!b||!id(p?.version)||p.status!=='ACTIVE'||p.category!=='DEVICE'||p.rollout_mode!=='DIRECT'||p.trigger_stage!=='before_recommendation')continue;
  const defs={rows:await readDefs(skill,p.version)};
  const d=latestUnique(defs.rows),actual=band?bandRole(d?.record_json?.payload):review?reviewRole(d?.record_json?.payload):resourceRole(d?.record_json?.payload);
  if(actual&&d)matches.push({role:actual,skill_id:skill,version:p.version,binding_fact_id:b.fact_id,definition_fact_id:d.fact_id,since:Math.max(timestamp(b.occurred_at),timestamp(d.occurred_at),timestamp(r.occurred_at))});
 }
 const expectedBand=role==='N_STOCK'?'SPRING_BANDED_MODEL':role==='P_STOCK'?'SIDE_BANDED_MODEL':null;
 if(matches.length!==1||(band?matches[0].role!==expectedBand:!review&&matches[0].role!==role)||!ms(matches[0].since)||matches[0].since>now)return null;
 const m=matches[0],descriptors:readonly (readonly [string,string,string])[]=band?bandDescriptors[m.role as BandRole]:review?SIMULATED_REVIEW_SOURCE_ROLES_V1[m.role as ReviewRole]:[];
 const metrics:{metric:string;unit:string;label:string;group:string}[]=review||band?descriptors.map(([metric,unit,label])=>({metric,unit,label,group:'other'})):
  [{metric:schemas[role!].quantity.metric,label:role==='SEED_STOCK'?'可用模拟种子':role==='WATER_RESERVOIR'?'可用模拟蓄水':'可用模拟肥料',unit:schemas[role!].quantity.unit,group:'other'}];
 if(water)metrics.push({metric:'pump_flow',unit:'m3/h',label:'模拟泵流量',group:'water'},{metric:'pump_ready',unit:'bool',label:'模拟泵可用',group:'water'});
 return {device_id:device,template_code:template,registration_fact_id:r.fact_id,admitted_since_ms:m.since,role:m.role,
  skill_refs:[{skill_id:m.skill_id,version:m.version,binding_fact_id:m.binding_fact_id,definition_fact_id:m.definition_fact_id}],metrics};
}
// One bounded, transaction-local read for all registrations/DEVICE bindings
// and one for their exact referenced definition versions. Same original
// capability projector; no cached identity or allowance across invocations.
export async function readCurrentSimulatedReviewCapabilitiesV1(db:Database,scope:Pick<Scope,'tenant_id'|'project_id'|'group_id'>,devices:readonly string[],now=Date.now()){
 if(!Array.isArray(devices)||!devices.length||devices.length>32||!devices.every(id)||new Set(devices).size!==devices.length||!ms(now)||!['tenant_id','project_id','group_id'].every(k=>id(scope[k as keyof typeof scope])))return null;
 const q=await db.query(`SELECT d.device_id,
   (SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.occurred_at DESC),'[]'::jsonb) FROM
     (SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='control' AND record_json->>'type'='device_registered_v1'
      AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=d.device_id ORDER BY occurred_at DESC LIMIT 2) r) AS registrations,
   (SELECT COALESCE(jsonb_agg(to_jsonb(b) ORDER BY b.occurred_at DESC),'[]'::jsonb) FROM
     (SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='api/skill_registry/v1' AND record_json->>'type'='skill_binding_v1'
       AND record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2 AND record_json#>>'{payload,group_id}'=$3
       AND record_json#>>'{payload,scope_type}'='DEVICE' AND record_json#>>'{payload,bind_target}'=d.device_id ORDER BY occurred_at DESC LIMIT 513) b) AS bindings
   FROM unnest($4::text[]) AS d(device_id)`,[scope.tenant_id,scope.project_id,scope.group_id,[...devices]]);
 if(q.rows.length!==devices.length||new Set(q.rows.map(r=>r.device_id)).size!==devices.length||q.rows.some(r=>!devices.includes(r.device_id)||!Array.isArray(r.registrations)||!Array.isArray(r.bindings)||r.bindings.length>512))return null;
 const pairs=new Map<string,[string,string]>();
 for(const r of q.rows)for(const skill of new Set(r.bindings.map((x:any)=>x.record_json?.payload?.skill_id).filter(id))){
  const b=latestUnique(r.bindings.filter((x:any)=>x.record_json?.payload?.skill_id===skill)),p=b?.record_json?.payload;
  if(!b||!id(p?.version)||p.status!=='ACTIVE'||p.category!=='DEVICE'||p.rollout_mode!=='DIRECT'||p.trigger_stage!=='before_recommendation')continue;
  pairs.set(JSON.stringify([skill,p.version]),[skill as string,p.version]);
 }
 const all=[...pairs.values()];
 const defs=all.length?(await db.query(`SELECT d.skill_id,d.version,
   (SELECT COALESCE(jsonb_agg(to_jsonb(f) ORDER BY f.occurred_at DESC),'[]'::jsonb) FROM
     (SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='api/skill_registry/v1' AND record_json->>'type'='skill_definition_v1'
       AND record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2 AND record_json#>>'{payload,group_id}'=$3
       AND record_json#>>'{payload,skill_id}'=d.skill_id AND record_json#>>'{payload,version}'=d.version ORDER BY occurred_at DESC LIMIT 2) f) AS definitions
   FROM unnest($4::text[],$5::text[]) AS d(skill_id,version)`,[scope.tenant_id,scope.project_id,scope.group_id,all.map(x=>x[0]),all.map(x=>x[1])])).rows:[];
 if(defs.length!==all.length)return null;
 const map=new Map(defs.map(r=>[JSON.stringify([r.skill_id,r.version]),r.definitions]));
 if(map.size!==all.length)return null;
 const result:NonNullable<Awaited<ReturnType<typeof projectCurrentSimulatedRoleCapabilityV1>>>[]=[];
 for(const device of devices){
  const r=q.rows.find(x=>x.device_id===device);
  const cap=await projectCurrentSimulatedRoleCapabilityV1(device,now,true,false,r.registrations,r.bindings,async(s,v)=>map.get(JSON.stringify([s,v]))??[]);
  if(!cap)return null;result.push(cap);
 }
 return result;
}

export function createManagerSkillDiscoveredSimulatedDeviceResourceReaderV1({db,admission,now_ms=Date.now}:{db:Database;admission:SimulatedResourceDiscoveryAdmissionV1;now_ms?:()=>number}){
 const {readCurrentDeviceIds,...raw}=admission,grant=structuredClone(raw);
 const {scope,program_fact_id,source,roles,connection_evidence}=grant;
 if(!same(scope,scope)||!id(program_fact_id)||!id(source)||!ms(grant.valid_until_ms)||typeof readCurrentDeviceIds!=='function'||
   (connection_evidence!==undefined&&(!connection_evidence||!id(connection_evidence.approval_ref)||!id(connection_evidence.actor_id)))||
   !roles||Object.keys(roles).some(k=>!Object.hasOwn(schemas,k))||
   new Set(Object.values(roles).map(x=>x?.resource_ref)).size!==Object.keys(roles).length)throw Error('SIM_RESOURCE_DISCOVERY_ADMISSION_INVALID');

 async function discover(req:Request,now:number):Promise<{bindings:SimulatedDeviceResourceBindingV1[];device_ids:string[]}|null>{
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
  const found:{role:Role;device:string;refs:string[];since:number;connectionBoundMs?:number}[]=[];
  // A device without any resource-capability definition for its existing
  // Skill bindings cannot reach the original per-device proof below. Skip
  // native binding/history reads only in that negative case. Keep the full
  // independently granted device set in the returned config; every possible
  // resource (including historical/disabled, duplicate or changed definitions)
  // still follows the original current validation and subsequent rediscovery.
  const possibleSkills=new Set(defs.map(r=>r.record_json.payload.skill_id).filter(id));
  for(const device of devIds){
   const applicable=bindings.filter(r=>r.record_json.payload.bind_target===device);
   const skills=[...new Set(applicable.map(r=>r.record_json.payload.skill_id).filter(id))].filter(skillId=>possibleSkills.has(skillId));
   if(!skills.length)continue;
   // A permission allow-list can contain an approved installation still
   // waiting to connect (or connected elsewhere). It must not create a
   // false collision with a current same-field resource.
   // Each original connected resource needs both current native binding
   // and append-only binding history. Read the two bounded row sets in the
   // same statement/snapshot; preserve every exact row and ambiguity check.
   // No grant or later rediscovery is reused. The non-connected reader keeps
   // the original direct binding-only statement.
   let bounds:any[],historyRows:any[]=[];
   if(connection_evidence){
    const pair=await db.query(`SELECT
      (SELECT COALESCE(jsonb_agg(to_jsonb(b)),'[]'::jsonb) FROM (SELECT field_id,bound_ts_ms::text AS bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2) b) AS bounds,
      (SELECT COALESCE(jsonb_agg(to_jsonb(h) ORDER BY h.occurred_at DESC),'[]'::jsonb) FROM (SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE record_json->>'type'='device_bound_to_field_v1'
       AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 ORDER BY occurred_at DESC LIMIT 2) h) AS history`,[scope.tenant_id,device]);
    if(pair.rows.length!==1||!Array.isArray(pair.rows[0].bounds)||!Array.isArray(pair.rows[0].history))return null;
    bounds=pair.rows[0].bounds;historyRows=pair.rows[0].history;
   }else bounds=(await db.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[scope.tenant_id,device])).rows;
   const bound=bounds[0],boundMs=typeof bound?.bound_ts_ms==='number'||typeof bound?.bound_ts_ms==='string'&&/^\d+$/.test(bound.bound_ts_ms)?Number(bound.bound_ts_ms):null;
   if(bounds.length!==1||bound.field_id!==scope.field_id||!ms(boundMs)||boundMs>now)continue;
   let connectionRef:string|undefined;
   if(connection_evidence){
    const h=historyRows[0],j=h?.record_json,p=j?.payload;
    if(historyRows.length!==1||!id(h.fact_id)||h.source!=='control'||j.entity?.tenant_id!==scope.tenant_id||j.entity?.device_id!==device||j.entity?.field_id!==scope.field_id||
       timestamp(h.occurred_at)!==boundMs||p?.bound_ts_ms!==boundMs||p.actor_id!==connection_evidence.actor_id||p.approval_ref!==connection_evidence.approval_ref||
       p.source_lane!=='SIMULATED_DEV_ONLY'||p.test_only!==true||p.action_authority!==false||h.fact_id!=='bind_'+sha(['device_bound_to_field_v1',scope.tenant_id,device,scope.field_id].join('|')))continue;
    connectionRef=h.fact_id;
   }
   for(const skillId of skills){
    // Any latest disable, version change or same-time conflict invalidates the
    // prior active binding; never fall back to an older skill version.
    const br=latestUnique(applicable.filter(r=>r.record_json.payload.skill_id===skillId));
    const b=br?.record_json?.payload;
    if(!b||!id(b.version)||b.status!=='ACTIVE'||b.category!=='DEVICE'||b.rollout_mode!=='DIRECT'||b.trigger_stage!=='before_recommendation')continue;
    // The complete definition history of this skill/version is read below,
    // including a later definition that drops the capability. This avoids
    // interpreting a filtered historic ACTIVE as current.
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
    const resourceTemplate=DEVICE_TEMPLATES_V1[registered.payload.device_template];
    if(resourceTemplate?.simulated_resource_role&&resourceTemplate.simulated_resource_role!==role)continue;
    let credentialRef:string|undefined;
    if(connection_evidence){
     const credentials=await db.query(`SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE record_json->>'type' IN ('device_credential_issued_v1','device_credential_revoked_v1')
      AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,credential_id}'=$3
      ORDER BY occurred_at DESC LIMIT 2`,[scope.tenant_id,device,reg.credential_id]);
     const cr=latestUnique(credentials.rows),cj=cr?.record_json;
     if(!cr||cr.source!=='control'||cj.type!=='device_credential_issued_v1'||cj.payload?.status!=='ACTIVE'||
       cj.entity?.tenant_id!==scope.tenant_id||cj.entity?.device_id!==device||cj.payload.credential_id!==reg.credential_id||
       timestamp(cr.occurred_at)!==Number(reg.issued_ts_ms)||cj.payload.issued_ts_ms!==Number(reg.issued_ts_ms))continue;
     credentialRef=cr.fact_id;
    }
    const since=Math.max(timestamp(br.occurred_at),timestamp(dr.occurred_at),timestamp(reg.occurred_at),Number(reg.issued_ts_ms));
    if(!ms(since)||since>now)continue;
    const refs=[reg.fact_id,reg.credential_id,br.fact_id,dr.fact_id,...(connectionRef?[connectionRef]:[]),...(credentialRef?[credentialRef]:[])];
    found.push({role,device,refs,since,...(connectionRef?{connectionBoundMs:boundMs}:{})});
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
     flow:schema.flow,capability:schema.capability,windows,duration_ms:policy.duration_ms,admitted_since_ms:item.since,required_dev_source:'DEVICE_SIMULATOR_V1' as const,discovery_refs:item.refs,...(item.connectionBoundMs===undefined?{}:{connection_bound_ms:item.connectionBoundMs})};
    if(!validBinding(b))return null;
    out.push(b);
   }
  }
  return {bindings:out.sort((a,b)=>a.candidate_id.localeCompare(b.candidate_id)),device_ids:devIds};
 }
 return async function readDiscoveredResources(req:Request){
  const config=await discover(req,now_ms());
  if(!config?.bindings.length)return null;
  const read=createManagerSimulatedDeviceResourceReaderV1({db,bindings:config.bindings,now_ms});
  let snapshot=await read(req);
  const checkedAt=now_ms(),current=await discover(req,checkedAt);
  // Recheck both authority and the precise registry/credential version before
  // returning. A revocation or replacement during the read invalidates it.
  if(!snapshot||!current||JSON.stringify(config)!==JSON.stringify(current)||checkedAt>=snapshot.valid_until_ms)return null;
  if(connection_evidence){
   // Treat changed raw state during the scoped read as unresolved until the
   // next check, never return stale enabled-pump/available-stock evidence.
   const fresh=await read(req);
   if(!fresh||fresh.source_ref!==snapshot.source_ref)return null;
   const last=await discover(req,now_ms());
   if(!last||JSON.stringify(last)!==JSON.stringify(config))return null;
   snapshot=fresh;
  }
  // Current admission may expire/revoke while any asynchronous reads run.
  const lastAllowed=await readCurrentDeviceIds(),returnedAt=now_ms();
  if(!lastAllowed||!Array.isArray(lastAllowed)||lastAllowed.length>128||!lastAllowed.every(id)||new Set(lastAllowed).size!==lastAllowed.length||JSON.stringify([...lastAllowed].sort())!==JSON.stringify(config.device_ids)||!ms(returnedAt)||returnedAt>=Math.min(snapshot.valid_until_ms,grant.valid_until_ms))return null;
  return {...snapshot,valid_until_ms:Math.min(snapshot.valid_until_ms,grant.valid_until_ms)};
 };
}


// Optional trusted isolated host composition. Both live grants are existing
// independently supplied inputs; neither is created from the other, from
// device telemetry, from a display grant or from an HTTP request. The native
// service authority is checked independently before/after each plan cycle.
export function createManagerConnectedSimulatedResourcePlanningPortV1({db,scope,program_fact_id,actor_id,consent_valid_until_ms,grantCurrent,readConnectionGrant,readResourceAdmission,now_ms=Date.now}:{
 db:Database;scope:Scope;program_fact_id:string;actor_id:string;consent_valid_until_ms:number;
 grantCurrent:()=>Promise<boolean>|boolean;
 readConnectionGrant:()=>Promise<SimulatedDeviceConnectionGrantV1|null>|SimulatedDeviceConnectionGrantV1|null;
 readResourceAdmission:()=>Promise<{actor_id:string;admission:SimulatedResourceDiscoveryAdmissionV1}|null>|{actor_id:string;admission:SimulatedResourceDiscoveryAdmissionV1}|null;
 now_ms?:()=>number;
}){
 const exact=structuredClone(scope);
 if(!same(exact,exact)||!id(program_fact_id)||!id(actor_id)||!ms(consent_valid_until_ms))throw Error('SIM_CONNECTED_RESOURCE_COMPOSITION_INVALID');
 const validIds=(ids:readonly string[]|null)=>!!ids&&Array.isArray(ids)&&ids.length<=128&&ids.every(id)&&new Set(ids).size===ids.length;
 const load=async()=>{
  try{
   const now=now_ms();if(!ms(now)||consent_valid_until_ms<=now||!await grantCurrent())return null;
   const g=structuredClone(await readConnectionGrant()),r=await readResourceAdmission();
   if(!g||g.mode!=='TEST_ONLY'||g.status!=='ACTIVE'||g.actor_id!==actor_id||
     !keys.slice(0,4).every(k=>g[k as keyof SimulatedDeviceConnectionGrantV1]===exact[k])||!id(g.approval_ref)||!validIds(g.device_ids)||
     !r||r.actor_id!==actor_id||!same(r.admission.scope,exact)||r.admission.program_fact_id!==program_fact_id||
     !ms(r.admission.valid_until_ms)||typeof r.admission.readCurrentDeviceIds!=='function')return null;
   const {readCurrentDeviceIds,...raw}=r.admission,a=structuredClone(raw);
   if(a.connection_evidence&&(a.connection_evidence.actor_id!==actor_id||a.connection_evidence.approval_ref!==g.approval_ref))return null;
   const independentIds=await readCurrentDeviceIds();
   if(!validIds(independentIds)||!await grantCurrent())return null;
   const expiry=Math.min(consent_valid_until_ms,Date.parse(g.valid_until),a.valid_until_ms);
   if(!ms(expiry)||expiry<=now_ms())return null;
   const ids=[...g.device_ids].filter(d=>independentIds!.includes(d)).sort();
   // Full identities and input pins cannot change during one read. A new
   // grant/connection is seen on the next cycle, but never merged mid-read.
   const pin=JSON.stringify({a,g:{...g,device_ids:[...g.device_ids].sort()},independentIds:[...independentIds!].sort(),expiry});
   return {pin,ids,admission:{...a,valid_until_ms:expiry,connection_evidence:{actor_id,approval_ref:g.approval_ref}}};
  }catch{return null;}
 };
 return {mode:'TEST_ONLY' as const,async readSimulatedResources(req:Request){
  if(!same(req.scope,exact)||req.program_fact_id!==program_fact_id)return null;
  const initial=await load();if(!initial?.ids.length)return null;
  try{
   const read=createManagerSkillDiscoveredSimulatedDeviceResourceReaderV1({db,admission:{...initial.admission,readCurrentDeviceIds:async()=>{
    const live=await load();return live?.pin===initial.pin?live.ids:null;
   }},now_ms});
   const result=await read(req),current=await load();
   return result&&current?.pin===initial.pin&&await grantCurrent()&&result.valid_until_ms>now_ms()?result:null;
  }catch{return null;}
 }};
}
