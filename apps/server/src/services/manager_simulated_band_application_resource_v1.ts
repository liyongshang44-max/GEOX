// Read-only existing native DEVICE/stock resource plus independently observed
// modeled mechanical geometry. This does NOT establish agronomic placement
// suitability, an application dose, synchronized execution or a work grant.
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {createHash} from 'node:crypto';
import {createManagerConnectedSimulatedResourcePlanningPortV1,readCurrentSimulatedStockCapabilityV1,readCurrentSimulatedBandApplicationCapabilityV1,readCurrentSimulatedStockAndBandCapabilitiesV1} from './manager_simulated_device_resource_reader_v1.js';
import type {SimulatedDeviceConnectionGrantV1} from '../routes/manager_simulated_device_connection_v1.js';
import type {AutonomousSimulatedResourceSnapshotV1} from '../domain/program/manager_autonomous_season_plan_v1.js';
type Scope=AutonomousSimulatedResourceSnapshotV1['scope'];
type DB={query:(sql:string,values:any[])=>Promise<{rows:any[]}>};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false} as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const ms=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
const pos=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const num=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const same=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const ts=(x:unknown)=>x instanceof Date?x.getTime():typeof x==='string'?Date.parse(x):NaN;
const sha=(x:string)=>createHash('sha256').update(x).digest('hex');
const safe=(x:any)=>Object.entries(flags).every(([k,v])=>x?.[k]===v);
const modes={N_BASE_REFERENCE:{stock:'N_STOCK',mode:'SPRING_BANDED_MODEL',reference:'SPRING_BANDED_REFERENCE_ONLY',template:'simulated_fertilizer_applicator'},
 P_BASE_REFERENCE:{stock:'P_STOCK',mode:'SIDE_BANDED_MODEL',reference:'SIDE_BAND_REFERENCE_ONLY',template:'simulated_phosphorus_applicator'}} as const;
type Candidate=keyof typeof modes;
type Window={start_ms:number;end_ms:number};
export type ModeledBandApplicatorAdmissionV1=typeof flags&{
 scope:Scope;program_fact_id:string;actor_id:string;approval_ref:string;connection_approval_ref:string;status:'ACTIVE';
 device_id:string;candidate_id:Candidate;resource_ref:string;source:'device_simulator_v1';source_original_sha256:string;
 product_lot_ref:string;product_lot_sha256:string;product_label:string;
 valid_until_ms:number;max_age_ms:number;duration_ms:number;windows:Window[];
 semantics:'INDEPENDENT_MODELED_BAND_MECHANICAL_SOURCE_NOT_REAL_METHOD_QUALIFICATION';
 seed_path_ref?:string;seed_path_sha256?:string;content_sha256:string;
};
export type ModeledSeedPathSupportV1=typeof flags&{
 scope:Scope;program_fact_id:string;device_id:string;approval_ref:string;row_spacing_cm:number;seed_depth_cm:number;
 observed_at_ms:number;valid_until_ms:number;semantics:'INDEPENDENT_MODELED_SEED_PATH_GEOMETRY_NOT_EXECUTION';content_sha256:string;
};
type Config={
 db:DB;readAdmission:()=>ModeledBandApplicatorAdmissionV1|null;assertSourceCurrent:(a:ModeledBandApplicatorAdmissionV1)=>boolean|Promise<boolean>;
 readConnectionGrant:()=>SimulatedDeviceConnectionGrantV1|null|Promise<SimulatedDeviceConnectionGrantV1|null>;
 // The independent seed-path owner (not a manager declaration or an
 // inferred seeding target) verifies its own actual model source+binding.
 assertSeedPathCurrent?:(path:ModeledSeedPathSupportV1)=>boolean|Promise<boolean>;clock?:()=>number;
};
const absent=(reason:string)=>({...flags,status:'HOLD' as const,reason,actual_quantity:null,real_method_qualification:false,placement_effect_established:false});
const validWindow=(w:Window)=>ms(w?.start_ms)&&ms(w?.end_ms)&&w.start_ms<w.end_ms;
// The public capability digest is unchanged. The second, independently
// revalidated native snapshot is returned only to the same invocation, never
// cached or used across a separate work/qualification/receipt check.
export async function readCurrentModeledBandApplicationResourceV1(cfg:Config){
 return (await readCurrentModeledBandApplicationResourceProofV1(cfg)).capability;
}
export async function readCurrentModeledBandApplicationResourceProofV1(cfg:Config){
 const hold=(reason:string)=>({capability:absent(reason),snapshot:null});
 try{
 const {db}=cfg,clock=cfg.clock??Date.now,a=structuredClone(cfg.readAdmission()),now=clock();
 if(!a||!same(a.scope,a.scope)||!safe(a)||a.status!=='ACTIVE'||a.semantics!=='INDEPENDENT_MODELED_BAND_MECHANICAL_SOURCE_NOT_REAL_METHOD_QUALIFICATION'||a.source!=='device_simulator_v1'||!Object.hasOwn(modes,a.candidate_id)||
 ![a.program_fact_id,a.actor_id,a.approval_ref,a.connection_approval_ref,a.device_id,a.resource_ref,a.product_lot_ref].every(id)||typeof a.product_label!=='string'||!a.product_label.trim()||a.product_label.length>200||a.approval_ref===a.connection_approval_ref||!hex(a.source_original_sha256)||!hex(a.product_lot_sha256)||!hex(a.content_sha256)||
 !ms(now)||!ms(a.valid_until_ms)||now>=a.valid_until_ms||!ms(a.max_age_ms)||!a.max_age_ms||a.max_age_ms>3600000||!ms(a.duration_ms)||!a.duration_ms||a.duration_ms>=a.max_age_ms||
 !Array.isArray(a.windows)||!a.windows.length||a.windows.length>32||!a.windows.every(validWindow))return hold('INDEPENDENT_MODELED_BAND_ADMISSION_REQUIRED');
 const {content_sha256,...body}=a;if(digest(body)!==content_sha256)return hold('INDEPENDENT_MODELED_BAND_ADMISSION_CHANGED');
 const s=a.scope,role=modes[a.candidate_id],side=a.candidate_id==='P_BASE_REFERENCE';
 if(side?(!id(a.seed_path_ref)||!hex(a.seed_path_sha256)||typeof cfg.assertSeedPathCurrent!=='function'):a.seed_path_ref!==undefined||a.seed_path_sha256!==undefined)return hold('INDEPENDENT_MODELED_SEED_PATH_REQUIRED');
 const live=async()=>clock()<a.valid_until_ms&&digest(cfg.readAdmission())===digest(a)&&await cfg.assertSourceCurrent(a)===true;
 if(!await live())return hold('INDEPENDENT_MODELED_BAND_SOURCE_REVOKED');
 const grant=await cfg.readConnectionGrant();
 if(!grant||grant.status!=='ACTIVE'||grant.mode!=='TEST_ONLY'||grant.actor_id!==a.actor_id||grant.approval_ref!==a.connection_approval_ref||keys.slice(0,4).some(k=>grant[k as keyof SimulatedDeviceConnectionGrantV1]!==s[k])||!grant.device_ids.includes(a.device_id)||Date.parse(grant.valid_until)<=now)return hold('INDEPENDENT_MODELED_BAND_CONNECTION_REQUIRED');
 const planner=createManagerConnectedSimulatedResourcePlanningPortV1({db,scope:s,program_fact_id:a.program_fact_id,actor_id:a.actor_id,consent_valid_until_ms:a.valid_until_ms,grantCurrent:live,readConnectionGrant:cfg.readConnectionGrant,
  readResourceAdmission:()=>({actor_id:a.actor_id,admission:{scope:s,program_fact_id:a.program_fact_id,source:a.source,valid_until_ms:a.valid_until_ms,roles:{[role.stock]:{resource_ref:a.resource_ref,max_age_ms:a.max_age_ms,duration_ms:a.duration_ms,windows:a.windows}},readCurrentDeviceIds:()=>[a.device_id]}}),now_ms:clock});
 const req={scope:s,program_fact_id:a.program_fact_id,candidate_ids:[a.candidate_id]};
 // These are independent read-only current proofs. Collect them in
 // parallel; the same final live source/stock/band/raw checks remain below.
 const readInitialCapabilities=async()=>{if(side)return readCurrentSimulatedStockAndBandCapabilitiesV1(db,s,a.device_id,clock());const [stock,band]=await Promise.all([readCurrentSimulatedStockCapabilityV1(db,s,a.device_id,clock()),readCurrentSimulatedBandApplicationCapabilityV1(db,s,a.device_id,clock())]);return {stock,band};};
 const [snapshot,{stock,band}]=await Promise.all([planner.readSimulatedResources(req),readInitialCapabilities()]),r=snapshot?.rows[0];
 if(!snapshot||snapshot.rows.length!==1||!r||r.candidate_id!==a.candidate_id||r.resource_ref!==a.resource_ref||r.quantity_unit!=='KG_PRODUCT'||!num(r.available_quantity)||!stock||stock.role!==role.stock||stock.template_code!==role.template||!band||band.role!==role.mode||band.template_code!==role.template||band.registration_fact_id!==stock.registration_fact_id)return hold('CURRENT_NATIVE_STOCK_OR_BAND_SKILL_REQUIRED');
 const b=(await db.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[s.tenant_id,a.device_id])).rows;
 const bound=Number(b[0]?.bound_ts_ms);if(b.length!==1||b[0].field_id!==s.field_id||!ms(bound)||bound>=clock())return hold('CURRENT_NATIVE_BAND_BINDING_REQUIRED');
 const descriptors=[...band.metrics,{metric:'stock_quantity',unit:'kg'},{metric:'ready',unit:'bool'},{metric:'model_band_source_sha256',unit:'sha256'},{metric:'product_lot_ref',unit:'id'},{metric:'product_lot_sha256',unit:'sha256'}];
 const readRaw=async()=>{
  const raw=(await db.query(`SELECT DISTINCT ON(record_json#>>'{payload,metric}') fact_id,occurred_at,source,record_json,count(*) OVER(PARTITION BY record_json#>>'{payload,metric}',occurred_at) AS same_time_count
    FROM public.facts WHERE record_json->>'type'='raw_telemetry_v1' AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2
    AND record_json#>>'{payload,metric}'=ANY($3::text[]) ORDER BY record_json#>>'{payload,metric}',occurred_at DESC`,[s.tenant_id,a.device_id,descriptors.map(v=>v.metric)])).rows;
  if(raw.length!==descriptors.length)return null;const out:Record<string,{value:any;ref:string;unit:string;at:number}>={};
  for(const d of descriptors){const row=raw.find(q=>q.record_json?.payload?.metric===d.metric),j=row?.record_json,v=j?.payload,t=v?.ts_ms,expected=sha([s.tenant_id,a.device_id,d.metric,t].join('|'));
   if(!row||row.source!==a.source||v.source!==a.source||v.source_lane!=='SIMULATED_DEV_ONLY'||v.dev_source!=='DEVICE_SIMULATOR_V1'||v.is_simulated!==true||v.formal_eligible!==false||v.evidence_level!=='DEBUG'||j.schema_version!==1||j.entity?.device_id!==a.device_id||j.entity?.tenant_id!==s.tenant_id||v.unit!==d.unit||!ms(t)||t<=bound||t<Math.max(stock.admitted_since_ms,band.admitted_since_ms)||t>clock()||clock()-t>=a.max_age_ms||ts(row.occurred_at)!==t||ts(j.occurred_at)!==t||Number(row.same_time_count)!==1||v.telemetry_id!==expected||row.fact_id!=='raw_'+expected)return null;
   out[d.metric]={value:v.value,ref:row.fact_id,unit:d.unit,at:t};
  }
  if(new Set(Object.values(out).map(x=>x.at)).size!==1)return null;return out;
 };
 const [raw,lotResult]=await Promise.all([readRaw(),db.query('SELECT source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[a.product_lot_ref])]);
 if(!raw||raw.placement_mode.value!==role.mode||raw.model_band_source_sha256.value!==a.source_original_sha256||raw.product_lot_ref.value!==a.product_lot_ref||raw.product_lot_sha256.value!==a.product_lot_sha256||
  raw.stock_quantity.value!==r.available_quantity||![true,1].includes(raw.ready.value)||![raw.band_depth.value,raw.band_width.value,raw.band_spacing.value,raw.application_throughput.value].every(pos)||
  raw.band_width.value>raw.band_spacing.value||raw.application_duration.value!==a.duration_ms)return hold('CURRENT_MECHANICAL_BAND_GEOMETRY_OR_RESOURCE_UNKNOWN');
 // Exact independently retained product identity; a manager's transcription
 // cannot supply the source-current callback or be substituted here.
 const lot=lotResult.rows,q=lot[0]?.record_json?.payload;
 if(lot.length!==1||lot[0].source!=='test-only/independent-modeled-fertilizer-lot/v1'||lot[0].record_json?.type!=='modeled_fertilizer_lot_v1'||digest(lot[0].record_json)!==a.product_lot_sha256||!safe(q)||!same(q.scope,s)||q.program_fact_id!==a.program_fact_id||q.product_label!==a.product_label||q.stock_role!==role.stock||!id(q.approval_ref)||[a.approval_ref,a.connection_approval_ref].includes(q.approval_ref)||!ms(q.observed_at_ms)||q.observed_at_ms>clock()||ts(lot[0].occurred_at)!==q.observed_at_ms||!ms(q.valid_until_ms)||clock()>=q.valid_until_ms)return hold('CURRENT_INDEPENDENT_FERTILIZER_LOT_REQUIRED');
 let path:ModeledSeedPathSupportV1|null=null;
 if(side){
  if(raw.seed_path_ref.value!==a.seed_path_ref||raw.seed_path_sha256.value!==a.seed_path_sha256||!pos(raw.seed_row_side_offset.value))return hold('CURRENT_INDEPENDENT_SEED_PATH_GEOMETRY_REQUIRED');
  const z=(await db.query('SELECT source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[a.seed_path_ref])).rows;path=z[0]?.record_json?.payload;
  if(z.length!==1||z[0].source!=='test-only/independent-modeled-seed-path/v1'||z[0].record_json?.type!=='modeled_seed_path_geometry_test_only_v1'||digest(z[0].record_json)!==a.seed_path_sha256||!path||!safe(path)||!same(path.scope,s)||path.program_fact_id!==a.program_fact_id||path.semantics!=='INDEPENDENT_MODELED_SEED_PATH_GEOMETRY_NOT_EXECUTION'||
   !id(path.device_id)||path.device_id===a.device_id||!id(path.approval_ref)||path.approval_ref===a.approval_ref||!ms(path.observed_at_ms)||path.observed_at_ms>clock()||ts(z[0].occurred_at)!==path.observed_at_ms||!ms(path.valid_until_ms)||clock()>=path.valid_until_ms||
   !pos(path.row_spacing_cm)||!pos(path.seed_depth_cm)||raw.band_spacing.value!==path.row_spacing_cm||raw.band_depth.value<=path.seed_depth_cm||raw.seed_row_side_offset.value+raw.band_width.value/2>=path.row_spacing_cm/2||raw.seed_row_side_offset.value<=raw.band_width.value/2||
   path.content_sha256!==digest(Object.fromEntries(Object.entries(path).filter(([k])=>k!=='content_sha256')))||await cfg.assertSeedPathCurrent!(path)!==true)return hold('CURRENT_INDEPENDENT_SEED_PATH_GEOMETRY_REQUIRED');
 }
 const expiry=Math.min(a.valid_until_ms,snapshot.valid_until_ms,raw.placement_mode.at+a.max_age_ms,q.valid_until_ms,path?.valid_until_ms??Infinity);
 const [again,nextBand,nextRaw]=await Promise.all([planner.readSimulatedResources(req),readCurrentSimulatedBandApplicationCapabilityV1(db,s,a.device_id,clock()),readRaw()]);
 if(!again||again.source_ref!==snapshot.source_ref||digest(nextBand)!==digest(band)||digest(nextRaw)!==digest(raw)||clock()>=Math.min(expiry,again.valid_until_ms)||path&&await cfg.assertSeedPathCurrent!(path)!==true||!await live())return hold('CURRENT_MODELED_BAND_EVIDENCE_CHANGED');
 // Mechanical geometry and stock only. No quantity to apply, execution
 // slot, synchronized sowing assertion, or agronomic acceptance is issued.
 return {snapshot:again,capability:{...flags,status:'READ_ONLY_MODELED_BAND_RESOURCE_CURRENT' as const,scope:s,program_fact_id:a.program_fact_id,candidate_id:a.candidate_id,method_reference:role.reference,modeled_capability:role.mode,
  resource_ref:a.resource_ref,resource_source_ref:snapshot.source_ref,available_modeled_product_kg:r.available_quantity,observed_at_ms:raw.placement_mode.at,valid_until_ms:expiry,
  device_id:a.device_id,product_lot_ref:a.product_lot_ref,geometry:{band_depth_cm:raw.band_depth.value,band_width_cm:raw.band_width.value,band_spacing_cm:raw.band_spacing.value,side_offset_cm:side?raw.seed_row_side_offset.value:null,seed_path_ref:side?a.seed_path_ref:null},
  modeled_throughput_kg_h:raw.application_throughput.value,source_evidence_sha256:digest([a.content_sha256,stock,band,raw,snapshot.source_ref,path]),actual_quantity:null,real_method_qualification:false,placement_effect_established:false,application_quantity:null}};
 }catch{return hold('CURRENT_MODELED_BAND_RESOURCE_UNKNOWN');}
}
