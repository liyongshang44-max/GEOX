// Read-only harvest feedback from retained simulated raw telemetry.
// No maturity inference, harvest recommendation, execution, actual sale,
// yield estimate, business ledger write, real receipt or authority grant.
import {createHash} from 'node:crypto';
type Scope={tenant_id:string;project_id:string;group_id:string;field_id:string;season_id:string;program_id:string};
export type SimulatedHarvestObservationRequestV1={scope:Scope;program_fact_id:string;crop_code:string;batch_ref?:string};
type Device={device_id:string;source:string;max_age_ms:number};
export type SimulatedHarvestBindingV1=Device&{
 scope:Scope;program_fact_id:string;crop_code:string;
 mass_metric:string;moisture_metric:string;batch_token_metric:string;
 price?:Device&{metric:string;currency:'EUR'|'CNY'};
};
type DB={query:(sql:string,values:any[])=>Promise<{rows:any[]}>};
export type SimulatedHarvestPortsV1={db:DB;clock:()=>number;bindings:SimulatedHarvestBindingV1[];grantCurrent:(request:SimulatedHarvestObservationRequestV1)=>Promise<boolean>};
type Revenue={currency:'EUR'|'CNY';unit_price_per_kg:number;modeled_total:number;basis:'SIMULATED_WET_GRAIN_MASS_AT_OBSERVED_PRICE_NOT_SALE';price_fact_ref:string;price_observed_at_ms:number;price_device_id:string;price_device_bound_at_ms:number;price_binding_sha256:string};
type HarvestPayload={
 scope:Scope;program_fact_id:string;crop_code:string;batch_ref:string;device_id:string;device_bound_at_ms:number;
 simulated_grain_mass_kg:number;simulated_moisture_pct:number;simulated_observed_at_ms:number;
 simulated_harvest_fact_refs:{mass:string;moisture:string;batch:string};binding_sha256:string;
 harvest_evidence_sha256:string;price_status:'SIMULATED_PRICE_CURRENT'|'PRICE_UNKNOWN';modeled_revenue:Revenue|null;
 actual_harvest_kg:null;actual_moisture_pct:null;actual_revenue:null;actual_cost:null;
 maturity_established:false;harvest_schedule_established:false;native_receipt:false;formal_eligible:false;
 source_lane:'SIMULATED_DEV_ONLY';test_only:true;production_hold:true;physical_execution:false;action_authority:false;
};
export type SimulatedHarvestObservationV1=HarvestPayload&{receipt_id:string;observation_sha256:string};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
const same=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const ms=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const nonnegative=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const sha=(v:string)=>createHash('sha256').update(v).digest('hex');
// JSONB may reorder object keys; canonicalize nested objects and retain array order.
function canonical(v:unknown):unknown{if(Array.isArray(v))return v.map(canonical);if(v!==null&&typeof v==='object')return Object.fromEntries(Object.entries(v).filter(([,x])=>x!==undefined).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>[k,canonical(x)]));return v;}
const digest=(v:unknown)=>sha(JSON.stringify(canonical(v)));
const rawRef=(v:unknown)=>typeof v==='string'&&/^raw_[a-f0-9]{64}:[a-f0-9]{64}$/.test(v);
const key=(v:Pick<HarvestPayload,'scope'|'program_fact_id'|'crop_code'|'batch_ref'>)=>'sim-harvest-'+digest([keys.map(k=>v.scope[k]),v.program_fact_id,v.crop_code,v.batch_ref]);
const harvestDigest=(v:Pick<HarvestPayload,'scope'|'program_fact_id'|'crop_code'|'batch_ref'|'device_id'|'device_bound_at_ms'|'simulated_grain_mass_kg'|'simulated_moisture_pct'|'simulated_observed_at_ms'|'simulated_harvest_fact_refs'|'binding_sha256'>)=>digest([keys.map(k=>v.scope[k]),v.program_fact_id,v.crop_code,v.batch_ref,v.device_id,v.device_bound_at_ms,v.simulated_grain_mass_kg,v.simulated_moisture_pct,v.simulated_observed_at_ms,v.simulated_harvest_fact_refs,v.binding_sha256]);
const hold=(reason:string)=>({status:'HOLD' as const,reason,test_only:true as const,production_hold:true as const,physical_execution:false as const,action_authority:false as const});
function validDevice(b:Device){return id(b?.device_id)&&typeof b.source==='string'&&b.source.length>0&&b.source.length<=256&&!/[\x00-\x1f\x7f]/.test(b.source)&&ms(b.max_age_ms)&&b.max_age_ms>0&&b.max_age_ms<=86400000;}
async function boundTime(db:DB,scope:Scope,d:Device,now:number){
 const q=await db.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[scope.tenant_id,d.device_id]);
 const r=q.rows[0],t=typeof r?.bound_ts_ms==='number'||typeof r?.bound_ts_ms==='string'&&/^\d+$/.test(r.bound_ts_ms)?Number(r.bound_ts_ms):null;
 return q.rows.length===1&&r.field_id===scope.field_id&&ms(t)&&t<=now?t:null;
}
async function raw(db:DB,scope:Scope,d:Device,metric:string,unit:string,now:number,bound:number){
 const q=await db.query(`SELECT fact_id,source,record_json FROM public.facts WHERE record_json->>'type'='raw_telemetry_v1'
  AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2
  AND record_json#>>'{payload,metric}'=$3 ORDER BY occurred_at DESC,fact_id DESC LIMIT 2`,[scope.tenant_id,d.device_id,metric]);
 const r=q.rows[0],j=r?.record_json,p=j?.payload;
 if(!r||!p||j.type!=='raw_telemetry_v1'||j.schema_version!==1||j.entity?.tenant_id!==scope.tenant_id||j.entity?.device_id!==d.device_id||
 r.source!==d.source||p.source!==d.source||p.metric!==metric||p.unit!==unit||p.source_lane!=='SIMULATED_DEV_ONLY'||p.is_simulated!==true||p.formal_eligible!==false||p.evidence_level!=='DEBUG'||
 !ms(p.ts_ms)||p.ts_ms<bound||p.ts_ms>now||p.ts_ms+d.max_age_ms<=now||Date.parse(j.occurred_at)!==p.ts_ms||q.rows[1]?.record_json?.payload?.ts_ms===p.ts_ms)return null;
 const t=sha([scope.tenant_id,d.device_id,metric,p.ts_ms].join('|'));
 if(r.fact_id!=='raw_'+t||p.telemetry_id!==t)return null;
 return {value:p.value as unknown,ts:p.ts_ms,expires:p.ts_ms+d.max_age_ms,ref:r.fact_id+':'+digest([p.value,unit,p.ts_ms])};
}
export async function readManagerSimulatedHarvestObservationV1(input:SimulatedHarvestObservationRequestV1,ports:SimulatedHarvestPortsV1){
 const now=ports.clock();if(!ms(now)||!same(input.scope,input.scope)||!id(input.program_fact_id)||!id(input.crop_code)||input.batch_ref!==undefined&&!id(input.batch_ref)||!await ports.grantCurrent(input))return hold('HARVEST_OBSERVATION_GRANT_OR_SCOPE_MISSING');
 const matches=ports.bindings.filter(b=>same(b.scope,input.scope)&&b.program_fact_id===input.program_fact_id&&b.crop_code===input.crop_code);
 if(matches.length!==1)return hold('SIMULATED_HARVEST_BINDING_MISSING_OR_AMBIGUOUS');
 const b=structuredClone(matches[0]),m=[b.mass_metric,b.moisture_metric,b.batch_token_metric];
 if(!validDevice(b)||!m.every(id)||new Set(m).size!==m.length)return hold('SIMULATED_HARVEST_BINDING_INVALID');
 const {db}=ports,bound=await boundTime(db,input.scope,b,now);
 if(bound===null)return hold('SIMULATED_HARVEST_DEVICE_FIELD_MISMATCH');
 const token=await raw(db,input.scope,b,b.batch_token_metric,'batch_ref',now,bound),mass=await raw(db,input.scope,b,b.mass_metric,'kg',now,bound),moisture=await raw(db,input.scope,b,b.moisture_metric,'pct',now,bound);
 if(!token||!mass||!moisture||!id(token.value)||input.batch_ref!==undefined&&input.batch_ref!==token.value||token.ts!==mass.ts||token.ts!==moisture.ts||!nonnegative(mass.value)||mass.value<=0||!nonnegative(moisture.value)||moisture.value>100)return hold('SIMULATED_HARVEST_PAIRED_RECEIPT_MISSING_OR_INVALID');
 let revenue:Revenue|null=null,priceExpiry:number|null=null;
 // Price is independent from combine telemetry. A missing, expired, foreign,
 // invalid or unavailable price may not suppress the observed grain receipt.
 const p=b.price;
 if(p&&validDevice(p)&&id(p.metric)&&['CNY','EUR'].includes(p.currency)&&p.device_id!==b.device_id){
  try{
   const t=await boundTime(db,input.scope,p,now);
   if(t!==null){const quote=await raw(db,input.scope,p,p.metric,p.currency+'/kg',now,t);
    if(quote&&nonnegative(quote.value)&&Number.isFinite(Math.round(mass.value*quote.value*100)/100)&&await boundTime(db,input.scope,p,now)===t){
     revenue={currency:p.currency,unit_price_per_kg:quote.value,modeled_total:Math.round(mass.value*quote.value*100)/100,basis:'SIMULATED_WET_GRAIN_MASS_AT_OBSERVED_PRICE_NOT_SALE',price_fact_ref:quote.ref,price_observed_at_ms:quote.ts,price_device_id:p.device_id,price_device_bound_at_ms:t,price_binding_sha256:digest(p)};priceExpiry=quote.expires;
    }
   }
  }catch{/* price unknown, not zero */}
 }
 const latest=ports.clock();
 if(!ms(latest)||latest<now||latest>=Math.min(token.expires,mass.expires,moisture.expires)||await boundTime(db,input.scope,b,latest)!==bound||
 !await ports.grantCurrent({...input,batch_ref:token.value}))return hold('SIMULATED_HARVEST_SCOPE_OR_FRESHNESS_CHANGED');
 if(revenue&&p){try{if(priceExpiry===null||latest>=priceExpiry||await boundTime(db,input.scope,p,latest)!==revenue.price_device_bound_at_ms)revenue=null;}catch{revenue=null;}}
 const {price:_price,...harvestBinding}=b;
 const evidence={scope:structuredClone(input.scope),program_fact_id:input.program_fact_id,crop_code:input.crop_code,batch_ref:token.value,device_id:b.device_id,device_bound_at_ms:bound,
 simulated_grain_mass_kg:mass.value,simulated_moisture_pct:moisture.value,simulated_observed_at_ms:token.ts,simulated_harvest_fact_refs:{mass:mass.ref,moisture:moisture.ref,batch:token.ref},binding_sha256:digest(harvestBinding)};
 const payload:HarvestPayload={...evidence,harvest_evidence_sha256:harvestDigest(evidence),price_status:revenue?'SIMULATED_PRICE_CURRENT':'PRICE_UNKNOWN',modeled_revenue:revenue,actual_harvest_kg:null,actual_moisture_pct:null,actual_revenue:null,actual_cost:null,maturity_established:false,harvest_schedule_established:false,native_receipt:false,formal_eligible:false,source_lane:'SIMULATED_DEV_ONLY',test_only:true,production_hold:true,physical_execution:false,action_authority:false};
 return {status:'SIMULATED_OBSERVED' as const,receipt:{...payload,receipt_id:key(payload),observation_sha256:digest(payload)}};
}
// Retained-journal integrity, not fresh authorization or acceptance of real harvest.
export function validateSimulatedHarvestObservationIntegrityV1(r:SimulatedHarvestObservationV1):boolean{
 try{const {receipt_id,observation_sha256,...p}=r,v=p.modeled_revenue,refs=p.simulated_harvest_fact_refs;
 return same(p.scope,p.scope)&&[p.program_fact_id,p.crop_code,p.batch_ref,p.device_id].every(id)&&typeof p.binding_sha256==='string'&&/^[a-f0-9]{64}$/.test(p.binding_sha256)&&
 nonnegative(p.simulated_grain_mass_kg)&&p.simulated_grain_mass_kg>0&&nonnegative(p.simulated_moisture_pct)&&p.simulated_moisture_pct<=100&&ms(p.device_bound_at_ms)&&ms(p.simulated_observed_at_ms)&&p.device_bound_at_ms<=p.simulated_observed_at_ms&&
 [refs.mass,refs.moisture,refs.batch].every(rawRef)&&new Set([refs.mass,refs.moisture,refs.batch]).size===3&&p.harvest_evidence_sha256===harvestDigest(p)&&
 (v===null?p.price_status==='PRICE_UNKNOWN':p.price_status==='SIMULATED_PRICE_CURRENT'&&['EUR','CNY'].includes(v.currency)&&nonnegative(v.unit_price_per_kg)&&nonnegative(v.modeled_total)&&v.modeled_total===Math.round(p.simulated_grain_mass_kg*v.unit_price_per_kg*100)/100&&v.basis==='SIMULATED_WET_GRAIN_MASS_AT_OBSERVED_PRICE_NOT_SALE'&&rawRef(v.price_fact_ref)&&typeof v.price_binding_sha256==='string'&&/^[a-f0-9]{64}$/.test(v.price_binding_sha256)&&id(v.price_device_id)&&v.price_device_id!==p.device_id&&ms(v.price_device_bound_at_ms)&&ms(v.price_observed_at_ms)&&v.price_device_bound_at_ms<=v.price_observed_at_ms)&&
 p.actual_harvest_kg===null&&p.actual_moisture_pct===null&&p.actual_revenue===null&&p.actual_cost===null&&p.maturity_established===false&&p.harvest_schedule_established===false&&p.native_receipt===false&&p.formal_eligible===false&&p.source_lane==='SIMULATED_DEV_ONLY'&&p.test_only===true&&p.production_hold===true&&p.physical_execution===false&&p.action_authority===false&&receipt_id===key(p)&&observation_sha256===digest(p);
 }catch{return false;}
}
