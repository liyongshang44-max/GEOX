// Read-only reconciliation of independently observed modeled harvest route
// custody. Canonical harvest after_state remains immutable: reservations
// are not released into the next harvest claim or counted as harvested mass.
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {validateSimulatedHarvestDeviceEffectV1,type SimulatedHarvestDeviceEffectV1} from './manager_simulated_harvest_device_effect_v1.js';
import {validateSimulatedHarvestObservationIntegrityV1,type SimulatedHarvestObservationV1} from './manager_simulated_harvest_observation_v1.js';
type Scope=SimulatedHarvestDeviceEffectV1['scope']&{program_fact_id:string};
type DB={query:(sql:string,values:any[])=>Promise<{rows:any[]}>};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'] as const;
const kinds=['TRANSPORT_RECEIVED','DRYING_FINISHED','STORAGE_RECEIVED'] as const;
type Stage=typeof kinds[number];
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false} as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const whole=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
const safe=(v:any)=>Object.entries(flags).every(([k,x])=>v?.[k]===x);
const same=(v:any,s:Scope)=>keys.every(k=>id(s?.[k])&&v?.[k]===s[k]);
const t=(x:unknown)=>x instanceof Date?x.getTime():typeof x==='string'?Date.parse(x):NaN;
const source='test-only/independent-harvest-route-observation/v1',type='modeled_harvest_route_observation_v1';
const journalSource='fop/autonomous/product-model/test-only/v1',journalType='fop_autonomous_product_model_test_only_v1';
export type ModeledHarvestBatchCustodyV1={transport_wet_kg:number;wet_receiving_wet_kg:number;dryer_dry_pending_kg:number;stored_dry_kg:number;water_removed_kg:number;reservation_wet_kg:number};
export type ModeledHarvestRouteObservationV1=typeof flags&{
 scope:Scope;consent_ref:string;approval_ref:string;world_ref:string;batch_ref:string;receipt_id:string;effect_sha256:string;
 kind:Stage;device_id:string;native_binding_sha256:string;source_original_sha256:string;observed_at_ms:number;
 quantity_unit:'kg';mass_kg:number;input_mass_kg:number;water_removed_kg:number|null;device_started_at_ms:number;minimum_device_duration_ms:number;
 previous_stage_ref:string|null;previous_stage_sha256:string|null;before_state:ModeledHarvestBatchCustodyV1;after_state:ModeledHarvestBatchCustodyV1;content_sha256:string;
};
type Binding={device_id:string;role:string;template_code:string;native_binding_sha256:string;field_bound_ts_ms:number;admitted_since_ms:number};
type Config={
 scope:Scope;consent_ref:string;actor_id:string;world_ref:string;approval_ref:string;source_original_sha256:string;
 effects:readonly SimulatedHarvestDeviceEffectV1[];observations:readonly SimulatedHarvestObservationV1[];
 valid_until_ms:number;durations_ms:Record<Stage,number>;clock:()=>number;grantCurrent:()=>boolean|Promise<boolean>;
 // Trusted existing native installer read; each call validates current
 // credential, binding, DEVICE role and independently admitted owner.
 readDeviceBindings:(ids:string[],tx:DB)=>Promise<readonly Binding[]|null>;
};
type CompletedBatch={batch_ref:string;receipt_id:string;effect_sha256:string;wet_mass_kg:number;transport_received_at_ms:number;drying_finished_at_ms:number;stored_at_ms:number;dry_mass_kg:number;water_removed_kg:number;route_source_refs:readonly [string,string,string]};
export function modeledHarvestRouteFactIdV1(x:Pick<ModeledHarvestRouteObservationV1,'scope'|'consent_ref'|'world_ref'|'batch_ref'|'kind'>){return 'modeled-harvest-route-'+digest([x.scope,x.consent_ref,x.world_ref,x.batch_ref,x.kind]);}
const initial=(q:number):ModeledHarvestBatchCustodyV1=>({transport_wet_kg:q,wet_receiving_wet_kg:0,dryer_dry_pending_kg:0,stored_dry_kg:0,water_removed_kg:0,reservation_wet_kg:q});
const exact=(a:unknown,b:unknown)=>digest(a)===digest(b);
function nextState(kind:Stage,prior:ModeledHarvestBatchCustodyV1,q:number,mass:number,water:number|null):ModeledHarvestBatchCustodyV1|null{
 if(kind==='TRANSPORT_RECEIVED')return exact(prior,initial(q))&&mass===q&&water===null?{...prior,transport_wet_kg:0,wet_receiving_wet_kg:q}:null;
 if(kind==='DRYING_FINISHED')return prior.wet_receiving_wet_kg===q&&prior.transport_wet_kg===0&&whole(water)&&mass>0&&mass+water===q?{...prior,wet_receiving_wet_kg:0,dryer_dry_pending_kg:mass,water_removed_kg:water}:null;
 return prior.dryer_dry_pending_kg>0&&mass===prior.dryer_dry_pending_kg&&water===null?{...prior,dryer_dry_pending_kg:0,stored_dry_kg:mass,reservation_wet_kg:0}:null;
}
function validJournalRow(row:any,s:Scope,consent:string,kind:string,suffix:string){
 const p=row?.record_json?.payload,b=p?.body,e=b?.event;
 return row?.fact_id==='fop_product_model_'+digest([keys.map(k=>s[k]),consent,kind,suffix])&&row?.source===journalSource&&row.record_json?.type===journalType&&same(p,s)&&same(b?.scope,s)&&p.approval_ref===consent&&b.approval_ref===consent&&p.kind===kind&&e?.kind===kind&&b.test_only===true&&b.physical_execution===false&&b.action_authority===false&&p.body_sha256===digest(b)&&whole(t(row.occurred_at));
}
const eventId=(s:Scope,c:string,k:string,suffix:string)=>'fop_product_model_'+digest([keys.map(z=>s[z]),c,k,suffix]);
export async function readManagerModeledHarvestRouteResourceV1(db:DB,c:Config){
 try{
  const {scope:s,consent_ref:consent,world_ref:world,approval_ref:approval,source_original_sha256:original}=c;
  const live=async()=>whole(c.clock())&&c.clock()<c.valid_until_ms&&await c.grantCurrent()===true;
  if(!same(s,s)||![consent,c.actor_id,world,approval].every(id)||approval===consent||!hex(original)||!whole(c.valid_until_ms)||!await live()||
   !c.effects.length||c.effects.length>32||c.effects.length!==c.observations.length||
   !kinds.every(k=>whole(c.durations_ms?.[k])&&c.durations_ms[k]>0&&c.durations_ms[k]<=3600000))return null;
  const effects=[...c.effects].sort((a,b)=>a.before_state.revision-b.before_state.revision),observations=c.observations;
  if(new Set(effects.map(e=>e.batch_ref)).size!==effects.length||new Set(observations.map(o=>o.batch_ref)).size!==observations.length)return null;
  const modelRefs:string[]=[],expected=new Map<string,{effect:SimulatedHarvestDeviceEffectV1;receipt:SimulatedHarvestObservationV1;effectId:string;receiptId:string}>();
  const deviceRoles=new Map<string,string>();
  for(const [i,e] of effects.entries()){
   const o=observations.find(o=>o.batch_ref===e.batch_ref),a=e.after_state;
   if(!o||!validateSimulatedHarvestDeviceEffectV1(e)||!validateSimulatedHarvestObservationIntegrityV1(o)||
    !same({...e.scope,program_fact_id:e.program_fact_id},s)||!same({...o.scope,program_fact_id:o.program_fact_id},s)||e.world_ref!==world||
    !whole(e.simulated_grain_mass_kg)||e.simulated_grain_mass_kg!==o.simulated_grain_mass_kg||e.simulated_grain_moisture_pct!==o.simulated_moisture_pct||e.observed_at_ms!==o.simulated_observed_at_ms||e.device_id!==o.device_id||o.modeled_revenue!==null||
    (!i?e.before_state.revision!==0:!exact(e.before_state,effects[i-1].after_state)))return null;
   for(const [d,r] of [[e.device_id,'HARVEST_EQUIPMENT'],[a.transport_id,'HARVEST_TRANSPORT'],[a.wet_receiving_id,'HARVEST_RECEPTION'],[a.dryer_id,'HARVEST_DRYING'],[a.dry_storage_id,'HARVEST_STORAGE']]){
    if(!id(d)||(deviceRoles.has(d)&&deviceRoles.get(d)!==r))return null;deviceRoles.set(d,r);
   }
   const effectId=eventId(s,consent,'HARVEST_MODEL_EFFECT',e.claim_ref),receiptId=eventId(s,consent,'HARVEST_OBSERVATION',o.receipt_id);
   modelRefs.push(effectId,receiptId);expected.set(e.batch_ref,{effect:e,receipt:o,effectId,receiptId});
  }
  if(deviceRoles.size!==5||new Set(modelRefs).size!==modelRefs.length)return null;
  // Original retained journal events must be real readback, not a passed
  // claim, forecast, declared inventory, or preplanned work outcome.
  const models=(await db.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=ANY($1::text[])',[modelRefs])).rows;
  if(models.length!==modelRefs.length||!await live())return null;
  const retained=new Map(models.map(r=>[r.fact_id,r]));
  if(retained.size!==modelRefs.length)return null;
  for(const {effect:e,receipt:o,effectId,receiptId} of expected.values()){
   const er=retained.get(effectId),rr=retained.get(receiptId),ee=er?.record_json?.payload?.body?.event,re=rr?.record_json?.payload?.body?.event;
   if(!validJournalRow(er,s,consent,'HARVEST_MODEL_EFFECT',e.claim_ref)||!validJournalRow(rr,s,consent,'HARVEST_OBSERVATION',o.receipt_id)||
    !exact(ee.effect,e)||!exact(re.receipt,o)||re.model_claim_ref!==e.claim_ref||re.effect_sha256!==e.content_sha256||t(rr.occurred_at)<t(er.occurred_at))return null;
  }
  const ids=[...deviceRoles.keys()],bindings=await c.readDeviceBindings(ids,db);
  if(!bindings||bindings.length!==ids.length||new Set(bindings.map(b=>b.device_id)).size!==ids.length||
   bindings.some(b=>deviceRoles.get(b.device_id)!==b.role||b.template_code!=='simulated_review_source'||!hex(b.native_binding_sha256)||!whole(b.field_bound_ts_ms)||!whole(b.admitted_since_ms))||!await live())return null;
  const bindingMap=new Map(bindings.map(b=>[b.device_id,b]));
  // Query all scoped stages (including conflicting extras), not only three
  // convenient known IDs. Wrong or duplicate stage identity holds all.
  const rows=(await db.query(`SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2
   AND record_json#>>'{payload,scope,tenant_id}'=$3 AND record_json#>>'{payload,consent_ref}'=$4 AND record_json#>>'{payload,world_ref}'=$5 LIMIT $6`,[source,type,s.tenant_id,consent,world,effects.length*3+1])).rows;
  if(rows.length>effects.length*3||new Set(rows.map(r=>r.fact_id)).size!==rows.length||rows.some(r=>!expected.has(r.record_json?.payload?.batch_ref)))return null;
  const batches:CompletedBatch[]=[],custody:({batch_ref:string;state:ModeledHarvestBatchCustodyV1;route_source_refs:string[];complete:boolean})[]=[],pins:string[]=[];
  const total=initial(0);let newest=0;
  for(const [batch,{effect:e,receipt:o,receiptId}] of expected){
   const wet=e.simulated_grain_mass_kg,a=e.after_state,devices=[a.transport_id,a.dryer_id,a.dry_storage_id],stages=rows.filter(r=>r.record_json?.payload?.batch_ref===batch);
   if(stages.some(r=>!kinds.includes(r.record_json?.payload?.kind))||new Set(stages.map(r=>r.record_json?.payload?.kind)).size!==stages.length)return null;
   let state=initial(wet),priorRef:string|null=null,priorHash:string|null=null,priorAt=Math.max(e.observed_at_ms,t(retained.get(receiptId).occurred_at)),dry=0;const refs:string[]=[],times:number[]=[];
   for(const [i,kind] of kinds.entries()){
    const row=stages.find(r=>r.record_json?.payload?.kind===kind);
    if(!row)break;const p:ModeledHarvestRouteObservationV1=row.record_json.payload,b=bindingMap.get(devices[i])!;
    const {content_sha256,...body}=p,now=c.clock(),input=i===2?state.dryer_dry_pending_kg:wet;
    if(!safe(p)||!same(p.scope,s)||p.consent_ref!==consent||p.approval_ref!==approval||p.world_ref!==world||p.batch_ref!==batch||p.receipt_id!==o.receipt_id||p.effect_sha256!==e.content_sha256||
     p.source_original_sha256!==original||p.device_id!==devices[i]||p.native_binding_sha256!==b.native_binding_sha256||p.quantity_unit!=='kg'||
     p.kind!==kind||row.source!==source||row.record_json.type!==type||row.fact_id!==modeledHarvestRouteFactIdV1(p)||!hex(content_sha256)||digest(body)!==content_sha256||
     !whole(p.mass_kg)||p.mass_kg<=0||p.input_mass_kg!==input||!whole(p.device_started_at_ms)||!whole(p.observed_at_ms)||p.device_started_at_ms<priorAt||p.device_started_at_ms<=b.field_bound_ts_ms||p.device_started_at_ms<b.admitted_since_ms||
     p.minimum_device_duration_ms!==c.durations_ms[kind]||p.observed_at_ms-p.device_started_at_ms<p.minimum_device_duration_ms||p.observed_at_ms>now||p.observed_at_ms>=c.valid_until_ms||t(row.occurred_at)!==p.observed_at_ms||
     p.previous_stage_ref!==priorRef||p.previous_stage_sha256!==priorHash||!exact(p.before_state,state))return null;
    const next=nextState(kind,state,wet,p.mass_kg,p.water_removed_kg);
    // Whole kilograms, mass conservation and removal cannot exceed
    // available water in the independently observed wet grain (rounding
    // allowance <1kg). No inferred grade, price, fuel or loss.
    if(!next||!exact(p.after_state,next)||next.water_removed_kg>Math.ceil(wet*e.simulated_grain_moisture_pct/100))return null;
    state=next;priorAt=p.observed_at_ms;priorRef=row.fact_id;priorHash=content_sha256;refs.push(row.fact_id);times.push(priorAt);pins.push(row.fact_id+':'+content_sha256);if(i===1)dry=p.mass_kg;
   }
   if(refs.length!==stages.length)return null; // later stage without prior
   const complete=refs.length===3;
   if(complete)batches.push({batch_ref:batch,receipt_id:o.receipt_id,effect_sha256:e.content_sha256,wet_mass_kg:wet,transport_received_at_ms:times[0],drying_finished_at_ms:times[1],stored_at_ms:times[2],dry_mass_kg:dry,water_removed_kg:state.water_removed_kg,route_source_refs:[refs[0],refs[1],refs[2]]});
   custody.push({batch_ref:batch,state,route_source_refs:refs,complete});
   for(const k of Object.keys(total) as (keyof ModeledHarvestBatchCustodyV1)[]){total[k]+=state[k];if(!whole(total[k]))return null;}
   newest=Math.max(newest,...times,e.observed_at_ms);
  }
  // Current source re-read remains required; no snapshot can itself mint
  // authorization, and no prior state is modified.
  if(!await live())return null;
  const last=effects.at(-1)!.after_state,complete=batches.length===effects.length;
  return {...flags,scope:s,consent_ref:consent,world_ref:world,approval_ref:approval,
   batches,custody,total_custody:total,complete,observed_at_ms:newest,valid_until_ms:c.valid_until_ms,
   resource_source_ref:'harvest-route-resource-'+digest([s,consent,world,approval,original,last.content_sha256,pins,bindings]),
   last_harvest_state_sha256:last.content_sha256,canonical_reserved_wet_kg:last.downstream_reserved_kg,
   actual_quantity:null,actual_harvest_kg:null,actual_cost:null,actual_revenue:null};
 }catch{return null;}
}
