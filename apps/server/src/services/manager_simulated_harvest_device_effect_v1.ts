// Pure bounded virtual device effect. No source permission, scientific
// decision, scheduling, dispatch, DB write or customer/production authority.
// Trusted caller must atomically persist claim + effect + new independent
// model state using its existing journal/fence before exposing raw receipts.
import {readManagerSimulatedHarvestObservationV1,validateSimulatedHarvestObservationIntegrityV1,type SimulatedHarvestObservationV1,type SimulatedHarvestPortsV1} from './manager_simulated_harvest_observation_v1.js';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import type {projectManitobaSimulatedHarvestWindowV1} from './manager_simulated_manitoba_harvest_window_v1.js';

type Window=Extract<ReturnType<typeof projectManitobaSimulatedHarvestWindowV1>,{status:'TEST_ONLY_CONDITIONAL_HARVEST_WINDOW'}>;
type Scope=Window['scope'];
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false} as const;
const hold=(reason:string)=>({...flags,status:'HOLD' as const,reason});
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const ms=(x:unknown):x is number=>Number.isSafeInteger(x)&&Number(x)>=0;
const num=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const pct=(x:unknown):x is number=>num(x)&&x<=100;
const same=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const safe=(x:object)=>Object.entries(flags).every(([k,v])=>(x as Record<string,unknown>)[k]===v);
type Signed={content_sha256:string};
const sealed=<T extends object>(b:T)=>({...b,content_sha256:digest(b)});
function signed(x:Signed){const {content_sha256,...b}=x;return hex(content_sha256)&&digest(b)===content_sha256;}
export type SimulatedHarvestDeviceStateV1=typeof flags&Signed&{
 scope:Scope;program_fact_id:string;world_ref:string;world_initial_source_sha256:string;device_id:string;transport_id:string;wet_receiving_id:string;dryer_id:string;dry_storage_id:string;
 semantics:'INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST';
 revision:number;observed_at_ms:number;valid_until_ms:number;
 recoverable_standing_wet_kg:number;simulated_grain_moisture_pct:number;simulated_moisture_uncertainty_pct:number;
 combine_throughput_kg_per_hour:number;combine_ready:boolean;transport_free_kg:number;transport_loaded_kg:number;
 wet_receiving_unreserved_kg:number;dryer_unreserved_kg:number;dry_storage_unreserved_kg:number;downstream_reserved_kg:number;
};
export type SimulatedHarvestDeviceClaimV1=typeof flags&Signed&{
 scope:Scope;program_fact_id:string;approval_ref:string;claim_ref:string;world_ref:string;device_id:string;
 window_sha256:string;before_state_sha256:string;max_transfer_kg:number;started_at_ms:number;latest_finish_ms:number;
};
// Independent device clock/progress observation, not a duration or mass
// chosen by FOP. Exact current trusted run record is re-read by the port.
export type SimulatedHarvestDeviceRunV1=typeof flags&Signed&{
 scope:Scope;program_fact_id:string;claim_sha256:string;device_id:string;device_run_ref:string;
 started_at_ms:number;completed_at_ms:number;logical_completed_at:string;
 // New independently timed device start; old retained run records without
 // this field keep their existing historical replay semantics.
 device_started_at_ms?:number;
};
type EffectBody=typeof flags&{scope:Scope;program_fact_id:string;claim_ref:string;claim_sha256:string;device_run_sha256:string;world_ref:string;device_id:string;window_sha256:string;before_state_sha256:string;before_state:SimulatedHarvestDeviceStateV1;after_state:SimulatedHarvestDeviceStateV1;
 batch_ref:string;simulated_grain_mass_kg:number;simulated_grain_moisture_pct:number;actual_harvest_kg:null;actual_cost:null;modeled_fuel_consumption:null;
 grain_quality:null;harvest_loss_kg:null;drying_effect_established:false;observed_at_ms:number;semantics:'VIRTUAL_STANDING_RECOVERABLE_STOCK_TO_WET_TRANSPORT_NOT_PREDICTED_YIELD'};
export type SimulatedHarvestDeviceEffectV1=EffectBody&Signed;
type Ports={
 grantCurrent:()=>boolean;windowCurrent:(w:Window)=>boolean;claimCurrent:(c:SimulatedHarvestDeviceClaimV1)=>boolean;
 stateCurrent:(s:SimulatedHarvestDeviceStateV1)=>boolean;runCurrent:(r:SimulatedHarvestDeviceRunV1)=>boolean;readCommittedEffect:(claim_ref:string)=>SimulatedHarvestDeviceEffectV1|null;
};
function applyTransfer(s:SimulatedHarvestDeviceStateV1,quantity:number,now:number){
 const {content_sha256:_before,...fields}=s;
 return sealed({...fields,revision:s.revision+1,observed_at_ms:now,recoverable_standing_wet_kg:s.recoverable_standing_wet_kg-quantity,
  transport_free_kg:s.transport_free_kg-quantity,transport_loaded_kg:s.transport_loaded_kg+quantity,
  // Reserve downstream route, do not pretend transport has arrived or grain
  // dried. No unknown harvest loss or grade is inferred from this transfer.
  wet_receiving_unreserved_kg:s.wet_receiving_unreserved_kg-quantity,dryer_unreserved_kg:s.dryer_unreserved_kg-quantity,
  dry_storage_unreserved_kg:s.dry_storage_unreserved_kg-quantity,downstream_reserved_kg:s.downstream_reserved_kg+quantity});
}
export function validateSimulatedHarvestDeviceEffectV1(e:SimulatedHarvestDeviceEffectV1){
 try{const before=e.before_state,q=e.simulated_grain_mass_kg;
 return signed(before)&&safe(before)&&before.content_sha256===e.before_state_sha256&&same(before.scope,e.scope)&&before.program_fact_id===e.program_fact_id&&before.world_ref===e.world_ref&&before.device_id===e.device_id&&
  before.observed_at_ms<=e.observed_at_ms&&e.observed_at_ms<before.valid_until_ms&&before.simulated_grain_moisture_pct===e.simulated_grain_moisture_pct&&
  [before.recoverable_standing_wet_kg,before.transport_free_kg,before.wet_receiving_unreserved_kg,before.dryer_unreserved_kg,before.dry_storage_unreserved_kg].every(v=>ms(v)&&v>=q)&&
  digest(e.after_state)===digest(applyTransfer(before,q,e.observed_at_ms))&& signed(e)&&safe(e)&&same(e.scope,e.after_state.scope)&&e.program_fact_id===e.after_state.program_fact_id&&e.world_ref===e.after_state.world_ref&&e.device_id===e.after_state.device_id&&signed(e.after_state)&&safe(e.after_state)&&
  e.batch_ref==='modeled-harvest-'+digest([e.scope,e.program_fact_id,e.world_ref,e.claim_ref,e.claim_sha256])&&hex(e.claim_sha256)&&hex(e.device_run_sha256)&&hex(e.before_state_sha256)&&hex(e.window_sha256)&&id(e.claim_ref)&&
  ms(e.simulated_grain_mass_kg)&&e.simulated_grain_mass_kg>0&&pct(e.simulated_grain_moisture_pct)&&ms(e.observed_at_ms)&&e.after_state.observed_at_ms===e.observed_at_ms&&
  e.actual_harvest_kg===null&&e.actual_cost===null&&e.modeled_fuel_consumption===null&&e.grain_quality===null&&e.harvest_loss_kg===null&&e.drying_effect_established===false&&e.semantics==='VIRTUAL_STANDING_RECOVERABLE_STOCK_TO_WET_TRANSPORT_NOT_PREDICTED_YIELD';
 }catch{return false;}
}
// Pure projection only: PREPARED is not a receipt or a committed effect.
// elapsed_ms is determined from current independently observed device start
// and completion times of a durable admitted claim, not a requested amount.
export function prepareSimulatedHarvestDeviceEffectV1(i:{state:SimulatedHarvestDeviceStateV1;claim:SimulatedHarvestDeviceClaimV1;window:Window;run:SimulatedHarvestDeviceRunV1},p:Ports){
 try{
  const {state:s,claim:c,window:w,run}=i,now=run.completed_at_ms,logical=run.logical_completed_at,deviceStart=run.device_started_at_ms===undefined?c.started_at_ms:run.device_started_at_ms;
  if(p.grantCurrent()!==true||p.claimCurrent(c)!==true||p.windowCurrent(w)!==true||p.runCurrent(run)!==true||!signed(run)||!safe(run)||!same(run.scope,c.scope)||run.program_fact_id!==c.program_fact_id||run.claim_sha256!==c.content_sha256||run.device_id!==c.device_id||run.started_at_ms!==c.started_at_ms||!id(run.device_run_ref)||!signed(c)||!safe(c)||!signed(s)||!safe(s)||p.stateCurrent(s)!==true||
   !same(s.scope,c.scope)||!same(s.scope,w.scope)||s.program_fact_id!==c.program_fact_id||s.program_fact_id!==w.program_fact_id||
   c.world_ref!==s.world_ref||c.device_id!==s.device_id||!id(c.claim_ref)||!id(c.approval_ref)||!id(s.world_ref)||!id(s.device_id)||!id(s.transport_id)||s.device_id!==w.equipment_device_id||s.transport_id!==w.transport_device_id||s.wet_receiving_id!==w.wet_receiving_device_id||s.dryer_id!==w.dryer_device_id||s.dry_storage_id!==w.dry_storage_device_id||
   !hex(s.world_initial_source_sha256)||c.window_sha256!==w.result_sha256||w.status!=='TEST_ONLY_CONDITIONAL_HARVEST_WINDOW'||!safe(w)||
   w.qualification!=='TEST_ONLY_BOUNDED_TECHNICAL_OPERATION_MODEL'||w.scientific_qualification!=='NOT_ESTABLISHED'||w.harvest_schedule_established!==false)
   return hold('HARVEST_DEVICE_CURRENT_CLAIM_OR_WORLD_REQUIRED');
  const {result_sha256,...body}=w;if(digest(body)!==result_sha256)return hold('HARVEST_DEVICE_WINDOW_INTEGRITY_INVALID');
  const old=p.readCommittedEffect(c.claim_ref);
  if(old){
   if(!validateSimulatedHarvestDeviceEffectV1(old)||old.claim_sha256!==c.content_sha256||old.device_run_sha256!==run.content_sha256||old.before_state_sha256!==c.before_state_sha256||old.window_sha256!==w.result_sha256||old.after_state.content_sha256!==s.content_sha256)return hold('HARVEST_DEVICE_REPLAY_CONFLICT');
   return {...flags,status:'REPLAY_COMMITTED_EFFECT' as const,effect:old};
  }
  if(c.before_state_sha256!==s.content_sha256||s.semantics!=='INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST'||
   !ms(s.revision)||!ms(s.observed_at_ms)||!ms(s.valid_until_ms)||!ms(c.started_at_ms)||!ms(c.latest_finish_ms)||!ms(now)||!ms(deviceStart)||deviceStart<c.started_at_ms||deviceStart>=now||
   s.observed_at_ms>c.started_at_ms||c.started_at_ms<w.wall_as_of_ms||now<=c.started_at_ms||now>=Math.min(c.latest_finish_ms,s.valid_until_ms,w.valid_until_ms)||
   typeof logical!=='string'||!Number.isFinite(Date.parse(logical))||new Date(logical).toISOString()!==logical||logical<w.logical_window.start||logical>=w.logical_window.end||
   s.combine_ready!==true||!pct(s.simulated_grain_moisture_pct)||!pct(s.simulated_moisture_uncertainty_pct)||s.simulated_grain_moisture_pct+s.simulated_moisture_uncertainty_pct>w.moisture_upper_bound_pct||
   ![s.recoverable_standing_wet_kg,s.transport_free_kg,s.transport_loaded_kg,s.wet_receiving_unreserved_kg,s.dryer_unreserved_kg,s.dry_storage_unreserved_kg,s.downstream_reserved_kg,c.max_transfer_kg].every(ms)||
   s.transport_free_kg>w.transport_capacity_kg||s.wet_receiving_unreserved_kg>w.wet_receiving_capacity_kg||s.dryer_unreserved_kg>w.dryer_capacity_kg||s.dry_storage_unreserved_kg>w.dry_storage_capacity_kg||!num(s.combine_throughput_kg_per_hour))return hold('HARVEST_DEVICE_PHYSICAL_INPUT_OR_TIME_INVALID');
  const quantity=Math.floor(Math.min(s.recoverable_standing_wet_kg,s.transport_free_kg,s.wet_receiving_unreserved_kg,s.dryer_unreserved_kg,s.dry_storage_unreserved_kg,c.max_transfer_kg,w.wet_route_capacity_kg,s.combine_throughput_kg_per_hour*(now-deviceStart)/3600000));
  if(!ms(quantity)||quantity<=0||!ms(s.transport_loaded_kg+quantity)||!ms(s.downstream_reserved_kg+quantity))return hold('HARVEST_DEVICE_NO_AVAILABLE_STOCK_OR_CAPACITY');
  const after=applyTransfer(s,quantity,now);
  const effect=sealed({...flags,scope:structuredClone(s.scope),program_fact_id:s.program_fact_id,claim_ref:c.claim_ref,claim_sha256:c.content_sha256,device_run_sha256:run.content_sha256,world_ref:s.world_ref,device_id:s.device_id,window_sha256:w.result_sha256,before_state_sha256:s.content_sha256,before_state:structuredClone(s),after_state:after,
   batch_ref:'modeled-harvest-'+digest([s.scope,s.program_fact_id,s.world_ref,c.claim_ref,c.content_sha256]),simulated_grain_mass_kg:quantity,simulated_grain_moisture_pct:s.simulated_grain_moisture_pct,
   actual_harvest_kg:null,actual_cost:null,modeled_fuel_consumption:null,grain_quality:null,harvest_loss_kg:null,drying_effect_established:false as const,observed_at_ms:now,semantics:'VIRTUAL_STANDING_RECOVERABLE_STOCK_TO_WET_TRANSPORT_NOT_PREDICTED_YIELD' as const});
  if(!validateSimulatedHarvestDeviceEffectV1(effect)||p.grantCurrent()!==true||p.claimCurrent(c)!==true||p.stateCurrent(s)!==true||p.windowCurrent(w)!==true||p.runCurrent(run)!==true)return hold('HARVEST_DEVICE_EFFECT_ADMISSION_CHANGED');
  return {...flags,status:'SIMULATED_HARVEST_EFFECT_PREPARED' as const,effect};
 }catch{return hold('HARVEST_DEVICE_EFFECT_INPUT_INVALID');}
}
// Only emit metric payloads compatible with the original harvest observation
// reader after independently confirmed durable CAS/claim/effect. This helper
// does not ingest or mutate, and leaves actual/quality/cost unknown.
export function projectCommittedHarvestDeviceRawV1(effect:SimulatedHarvestDeviceEffectV1,ports:{grantCurrent:()=>boolean;readCommittedEffect:(claim:string)=>SimulatedHarvestDeviceEffectV1|null;assertAfterStateCurrent:(s:SimulatedHarvestDeviceStateV1)=>boolean}){
 try{
  const retained=ports.readCommittedEffect(effect.claim_ref);
  if(ports.grantCurrent()!==true||!validateSimulatedHarvestDeviceEffectV1(effect)||!retained||digest(retained)!==digest(effect)||ports.assertAfterStateCurrent(effect.after_state)!==true)return hold('HARVEST_DEVICE_EFFECT_NOT_COMMITTED');
  return {...flags,status:'SIMULATED_HARVEST_RAW_READY' as const,device_id:effect.device_id,batch_ref:effect.batch_ref,observed_at_ms:effect.observed_at_ms,
   effect_sha256:effect.content_sha256,metrics:[{metric:'batch_token',unit:'batch_ref',value:effect.batch_ref},{metric:'grain_mass',unit:'kg',value:effect.simulated_grain_mass_kg},{metric:'grain_moisture',unit:'pct',value:effect.simulated_grain_moisture_pct}]};
 }catch{return hold('HARVEST_DEVICE_EFFECT_NOT_COMMITTED');}
}

// Bridge an independently committed model effect into the ORIGINAL harvesting
// observation and operating aggregation journal. No publisher or journal is
// created here. Caller owns the durable claim/state CAS and ingestion. It
// must supply the same authorized plan, explicit harvest observation grant,
// current device registry and existing journal transaction/fence. The prior
// synthetic capacity receipt can never be passed as a device effect.
export async function consumeCommittedSimulatedHarvestEffectV1(input:{scope:Scope;program_fact_id:string;crop_code:string;approval_ref:string;claim:SimulatedHarvestDeviceClaimV1;effect:SimulatedHarvestDeviceEffectV1},ports:{
 grantCurrent:()=>boolean;observationGrantCurrent:()=>boolean;claimCurrent:(c:SimulatedHarvestDeviceClaimV1)=>boolean;
 readCommittedEffect:(claim:string)=>SimulatedHarvestDeviceEffectV1|null;assertAfterStateCurrent:(s:SimulatedHarvestDeviceStateV1)=>boolean;
 observation:Omit<SimulatedHarvestPortsV1,'grantCurrent'>;
 // Only the original journal's fenced retain operation. It must run the
 // current callback INSIDE its transaction before committing; an unknown
 // result is never retried as new device work.
 recordHarvest:(receipt:SimulatedHarvestObservationV1,current:()=>boolean)=>Promise<{status:'RECORDED'|'HOLD'}>;
}){
 try{
  const {effect:e,claim:c}=input;
  const current=()=>ports.grantCurrent()===true&&ports.observationGrantCurrent()===true&&ports.claimCurrent(c)===true&&ports.assertAfterStateCurrent(e.after_state)===true&&digest(ports.readCommittedEffect(c.claim_ref))===digest(e);
  if(input.crop_code!=='CORN'||!same(input.scope,e.scope)||!same(input.scope,c.scope)||input.program_fact_id!==e.program_fact_id||input.program_fact_id!==c.program_fact_id||input.approval_ref!==c.approval_ref||!signed(c)||!safe(c)||c.content_sha256!==e.claim_sha256||c.claim_ref!==e.claim_ref||c.world_ref!==e.world_ref||c.device_id!==e.device_id||c.window_sha256!==e.window_sha256||c.before_state_sha256!==e.before_state_sha256||e.observed_at_ms<=c.started_at_ms||e.observed_at_ms>=c.latest_finish_ms||e.simulated_grain_mass_kg>c.max_transfer_kg||!current())return hold('HARVEST_EFFECT_SCOPE_OR_GRANT_NOT_CURRENT');
  const projected=projectCommittedHarvestDeviceRawV1(e,{grantCurrent:current,readCommittedEffect:ports.readCommittedEffect,assertAfterStateCurrent:ports.assertAfterStateCurrent});
  if(projected.status!=='SIMULATED_HARVEST_RAW_READY')return projected;
  const bindings=ports.observation.bindings.filter(b=>same(input.scope,b.scope)&&b.program_fact_id===input.program_fact_id&&b.crop_code===input.crop_code);
  const b=bindings[0];
  if(bindings.length!==1||b.device_id!==e.device_id||b.mass_metric!=='grain_mass'||b.moisture_metric!=='grain_moisture'||b.batch_token_metric!=='batch_token')return hold('HARVEST_EFFECT_OBSERVATION_BINDING_MISMATCH');
  // No modeled sale or income is implied by the transfer. Preserve an
  // independent price consumer for a later qualified operating event.
  const {price:_price,...binding}=b;
  const observed=await readManagerSimulatedHarvestObservationV1({scope:input.scope,program_fact_id:input.program_fact_id,crop_code:input.crop_code,batch_ref:e.batch_ref},{...ports.observation,bindings:[binding],grantCurrent:async()=>current()});
  if(observed.status!=='SIMULATED_OBSERVED')return observed;
  const r=observed.receipt;
  if(!validateSimulatedHarvestObservationIntegrityV1(r)||r.device_id!==e.device_id||r.batch_ref!==e.batch_ref||r.simulated_observed_at_ms!==e.observed_at_ms||r.simulated_grain_mass_kg!==e.simulated_grain_mass_kg||r.simulated_moisture_pct!==e.simulated_grain_moisture_pct||r.modeled_revenue!==null||!current())return hold('HARVEST_EFFECT_RAW_RECEIPT_CONFLICT');
  const result=await ports.recordHarvest(r,current);
  if(result.status!=='RECORDED')return hold('HARVEST_EFFECT_ORIGINAL_JOURNAL_NOT_RECORDED');
  // The receipt was recorded under the caller's original fence. It is
  // history, not authority for a new operation after a grant change.
  return {...flags,status:'SIMULATED_HARVEST_OBSERVATION_RECORDED' as const,receipt:r,effect_sha256:e.content_sha256,grain_quality:null,harvest_loss_kg:null,actual_harvest_kg:null,actual_revenue:null,actual_cost:null};
 }catch{return hold('HARVEST_EFFECT_RECONCILIATION_REQUIRED');}
}
