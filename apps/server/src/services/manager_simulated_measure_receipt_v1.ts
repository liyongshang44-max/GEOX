// TEST_ONLY non-water modeled work + raw simulator receipt validation.
// No operation dispatch, native receipt, physical action, inventory or ledger write.
import {createHash} from 'node:crypto';
import {engineeringWorkKindV1,engineeringWorkCandidateV1,engineeringWorkUnitV1,validEngineeringWorkQualificationV1,validModeledNTopQualificationV1,validModeledHarvestQualificationV1,type EngineeringWorkQualificationV1,type EngineeringWorkKindV1,type AutonomousSeasonPlanReviewV1,type AutonomousSimulatedResourceSnapshotV1} from '../domain/program/manager_autonomous_season_plan_v1.js';
type Scope=AutonomousSeasonPlanReviewV1['scope'];
type Kind='SOWING'|'BASE_FERTILIZATION'|EngineeringWorkKindV1;
type Unit='SEEDS'|'KG_PRODUCT'|'KG_HARVEST_CAPACITY';
export type SimulatedMeasureBindingV1={scope:Scope;program_fact_id:string;candidate_id:string;kind:Kind;resource_ref:string;device_id:string;source:string;max_age_ms:number;capability_metric:string;price_metric:string;currency:'CNY'|'EUR';receipt_token_metric:string;receipt_quantity_metric:string};
export type SimulatedMeasureConsentV1={scope:Scope;program_fact_id:string;approval_ref:string;grant_ref:string;candidate_id:string;kind:Kind;max_quantity:number;quantity_unit:Unit;valid_until_ms:number;engineering_source_ref?:string;test_only:true;production_hold:true;physical_execution:false;action_authority:false};
type ResourceRequest={scope:Scope;program_fact_id:string;candidate_ids:string[]};
type DB={query:(sql:string,values:any[])=>Promise<{rows:any[]}>};
export type SimulatedMeasurePortsV1={db:DB;readResources:(request:ResourceRequest)=>Promise<AutonomousSimulatedResourceSnapshotV1|null>;grantCurrent:(consent:SimulatedMeasureConsentV1)=>Promise<boolean>;clock:()=>number;bindings:SimulatedMeasureBindingV1[];readEngineeringQualifications?:(scope:Scope,program:string)=>Promise<readonly EngineeringWorkQualificationV1[]>};
export type SimulatedMeasurePrepareInputV1={plan:AutonomousSeasonPlanReviewV1;candidate_id:string;source_event_ref:string;consent:SimulatedMeasureConsentV1};
type PreparedPayload={scope:Scope;program_fact_id:string;candidate_id:string;kind:Kind;quantity:number;quantity_unit:Unit;source_event_ref:string;approval_ref:string;grant_ref:string;science_sha256:string;plan_semantic_sha256:string;resource_ref:string;resource_source_ref:string;capability_fact_ref:string;price_fact_ref:string;device_id:string;device_bound_at_ms:number;currency:'CNY'|'EUR';unit_price:number;modeled_cost:number;consent_sha256:string;binding_sha256:string;prepared_at_ms:number;valid_until_ms:number;science_window_ref:string;proposed_window:{start_ms:number;end_ms:number};scientific_timing_established:boolean;engineering_qualification?:EngineeringWorkQualificationV1;test_only:true;production_hold:true;physical_execution:false;action_authority:false;actual_cost:null;actual_quantity:null};
export type PreparedSimulatedMeasureV1=PreparedPayload&{receipt_id:string;input_sha256:string};
export type ObservedSimulatedMeasureReceiptV1={receipt_id:string;input_sha256:string;prepared:PreparedSimulatedMeasureV1;simulated_observed_quantity:number;quantity_unit:Unit;simulated_observed_at_ms:number;simulated_receipt_refs:string[];modeled_cost:number;currency:'CNY'|'EUR';actual_cost:null;actual_consumption:false;native_receipt:false;formal_eligible:false;test_only:true;production_hold:true;physical_execution:false;action_authority:false};
const fields=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
import {digest} from '../domain/field/soil_csv_p2_v1.js';
const same=(a:Scope,b:Scope)=>fields.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const ms=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
const nonnegative=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const positive=(x:unknown):x is number=>nonnegative(x)&&x>0;
const kind=(x:unknown):x is Kind=>['SOWING','BASE_FERTILIZATION'].includes(String(x))||engineeringWorkKindV1(x);
const candidateFor=(k:Kind)=>engineeringWorkKindV1(k)?engineeringWorkCandidateV1(k):k==='SOWING'?'SOWING_REFERENCE':'N_BASE_REFERENCE';
const unit=(k:Kind):Unit=>engineeringWorkKindV1(k)?engineeringWorkUnitV1(k):k==='SOWING'?'SEEDS':'KG_PRODUCT';
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const stop=(reason:string)=>({status:'HOLD' as const,reason,test_only:true as const,production_hold:true as const,physical_execution:false as const,action_authority:false as const});
const receiptKey=(p:Pick<PreparedPayload,'scope'|'program_fact_id'|'candidate_id'|'approval_ref'|'grant_ref'>)=>'sim-measure-'+digest([fields.map(k=>p.scope[k]),p.program_fact_id,p.candidate_id,p.approval_ref,p.grant_ref]);
function exactBinding(ports:SimulatedMeasurePortsV1,scope:Scope,program:string,candidate:string){
 const rows=ports.bindings.filter(b=>same(scope,b.scope)&&b.program_fact_id===program&&b.candidate_id===candidate);
 if(rows.length!==1)return null;
 const b=rows[0],m=[b.capability_metric,b.price_metric,b.receipt_token_metric,b.receipt_quantity_metric];
 if(!kind(b.kind)||!id(b.device_id)||!id(b.resource_ref)||!m.every(id)||new Set(m).size!==m.length||!['EUR','CNY'].includes(b.currency)||typeof b.source!=='string'||!b.source.length||b.source.length>256||/[\x00-\x1f\x7f]/.test(b.source)||!ms(b.max_age_ms)||b.max_age_ms<=0||b.max_age_ms>86400000)return null;
 return b;
}
async function boundTime(db:DB,b:SimulatedMeasureBindingV1,now:number){
 const q=await db.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[b.scope.tenant_id,b.device_id]);
 const r=q.rows[0],t=typeof r?.bound_ts_ms==='number'||typeof r?.bound_ts_ms==='string'&&/^\d+$/.test(r.bound_ts_ms)?Number(r.bound_ts_ms):null;
 return q.rows.length===1&&r.field_id===b.scope.field_id&&ms(t)&&t<=now?t:null;
}
async function raw(db:DB,b:SimulatedMeasureBindingV1,metric:string,rawUnit:string,now:number,bound:number){
 const q=await db.query(`SELECT fact_id,source,record_json FROM public.facts WHERE record_json->>'type'='raw_telemetry_v1'
  AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,metric}'=$3 ORDER BY occurred_at DESC,fact_id DESC LIMIT 2`,[b.scope.tenant_id,b.device_id,metric]);
 const r=q.rows[0],j=r?.record_json,p=j?.payload;
 if(!r||!p||j.type!=='raw_telemetry_v1'||j.schema_version!==1||j.entity?.tenant_id!==b.scope.tenant_id||j.entity?.device_id!==b.device_id||r.source!==b.source||p.source!==b.source||
 p.metric!==metric||p.unit!==rawUnit||p.source_lane!=='SIMULATED_DEV_ONLY'||p.is_simulated!==true||p.formal_eligible!==false||p.evidence_level!=='DEBUG'||!ms(p.ts_ms)||p.ts_ms<bound||p.ts_ms>now||p.ts_ms+b.max_age_ms<=now||Date.parse(j.occurred_at)!==p.ts_ms||q.rows[1]?.record_json?.payload?.ts_ms===p.ts_ms)return null;
 const d=hash([b.scope.tenant_id,b.device_id,metric,p.ts_ms].join('|'));if(r.fact_id!=='raw_'+d||p.telemetry_id!==d)return null;
 return {value:p.value as unknown,ts:p.ts_ms,valid_until_ms:p.ts_ms+b.max_age_ms,ref:r.fact_id+':'+digest([p.value,rawUnit,p.ts_ms])};
}
function validConsent(c:SimulatedMeasureConsentV1,scope:Scope,program:string,candidate:string,k:Kind,quantity:number,now:number){
 return same(c.scope,scope)&&c.program_fact_id===program&&c.candidate_id===candidate&&c.kind===k&&id(c.approval_ref)&&id(c.grant_ref)&&c.quantity_unit===unit(k)&&(engineeringWorkKindV1(k)?id(c.engineering_source_ref):c.engineering_source_ref===undefined)&&positive(c.max_quantity)&&quantity<=c.max_quantity&&ms(c.valid_until_ms)&&now<c.valid_until_ms&&c.test_only===true&&c.production_hold===true&&c.physical_execution===false&&c.action_authority===false;
}
export async function currentEngineeringMeasureQualificationV1(q:EngineeringWorkQualificationV1|undefined,c:SimulatedMeasureConsentV1,ports:SimulatedMeasurePortsV1):Promise<boolean>{
 if(!engineeringWorkKindV1(c.kind))return q===undefined;
 if(!q||validModeledHarvestQualificationV1(q)||!ports.readEngineeringQualifications||q.source_ref!==c.engineering_source_ref||q.candidate_id!==c.candidate_id||q.kind!==c.kind||!validEngineeringWorkQualificationV1(q,c.scope,c.program_fact_id,ports.clock()))return false;
 try{const rows=(await ports.readEngineeringQualifications(c.scope,c.program_fact_id)).filter(z=>z.candidate_id===c.candidate_id);
 return rows.length===1&&digest(rows[0])===digest(q)&&validEngineeringWorkQualificationV1(rows[0],c.scope,c.program_fact_id,ports.clock())&&await ports.grantCurrent(c);}catch{return false;}
}
export async function prepareManagerSimulatedMeasureV1(input:SimulatedMeasurePrepareInputV1,ports:SimulatedMeasurePortsV1){
 const {plan,consent:c,candidate_id,source_event_ref}=input;let now=ports.clock();
 if(!ms(now)||!same(plan.scope,plan.scope)||!id(plan.program_fact_id)||!id(candidate_id)||!id(source_event_ref)||plan.test_only!==true||plan.production_hold!==true||plan.physical_execution!==false||plan.action_authority!==false||plan.status!=='REFERENCE_ARRANGEMENT'||!hex(plan.source_science_sha256)||!hex(plan.semantic_sha256))return stop('EXACT_PRODUCT_REFERENCE_REQUIRED');
 const lines=plan.lines.filter(v=>v.candidate_id===candidate_id),l=lines[0];
 if(lines.length!==1||!kind(l.measure.kind)||candidate_id!==candidateFor(l.measure.kind)||l.action_authority!==false||l.quantity_unit!==unit(l.measure.kind)||!positive(l.required_quantity)||l.quantity_unit==='SEEDS'&&!Number.isSafeInteger(l.required_quantity)||l.status!=='CONDITIONAL_SCHEDULE_REFERENCE'||!id(l.resource_ref))return stop('MEASURE_QUANTITY_OR_RESOURCE_NOT_ESTABLISHED');
 const w=l.proposed_window;
 if(!id(l.science_window_ref)||!w||!ms(w.start_ms)||!ms(w.end_ms)||w.start_ms>=w.end_ms||now<w.start_ms||now>=w.end_ms)return stop('SCIENTIFIC_TIMING_NOT_CURRENT');
 const k=l.measure.kind,q=l.required_quantity,eq=l.engineering_qualification,b=exactBinding(ports,plan.scope,plan.program_fact_id,candidate_id);
 if(!b||b.kind!==k||b.resource_ref!==l.resource_ref||!validConsent(c,plan.scope,plan.program_fact_id,candidate_id,k,q,now)||!await ports.grantCurrent(c))return stop('SCOPED_SIMULATION_CONSENT_OR_BINDING_MISSING');
 if(engineeringWorkKindV1(k)&&(!eq||eq.quantity!==q||eq.quantity_unit!==l.quantity_unit||eq.contract_sha256!==l.science_window_ref||w.start_ms<eq.window.start_ms||w.end_ms>eq.window.end_ms)||!await currentEngineeringMeasureQualificationV1(eq,c,ports))return stop('INDEPENDENT_ENGINEERING_QUALIFICATION_NOT_CURRENT');
 // Original planning port supplies observed resources (not a caller quantity).
 // Include all plan candidates to preserve shared-resource conflict semantics.
 const r=await ports.readResources({scope:plan.scope,program_fact_id:plan.program_fact_id,candidate_ids:plan.lines.map(x=>x.candidate_id)});
 now=ports.clock();if(!ms(now)||now<w.start_ms||now>=w.end_ms||now>=c.valid_until_ms)return stop('SCIENTIFIC_TIMING_NOT_CURRENT');
 if(!r||!same(r.scope,plan.scope)||r.program_fact_id!==plan.program_fact_id||r.source_ref!==plan.resource_source_ref||r.evidence_class!=='TEST_ONLY'||r.source_lane!=='SIMULATED_DEV_ONLY'||r.actual_quantity!==null||r.physical_execution!==false||r.action_authority!==false||!ms(r.observed_at_ms)||r.observed_at_ms>now||!ms(r.valid_until_ms)||r.valid_until_ms<=now||!id(r.source_ref))return stop('CURRENT_SIMULATED_RESOURCE_NOT_ESTABLISHED');
 const rows=r.rows.filter(x=>x.candidate_id===candidate_id),rr=rows[0];
 if(rows.length!==1||rr.resource_ref!==b.resource_ref||rr.quantity_unit!==unit(k)||!nonnegative(rr.available_quantity)||rr.available_quantity<q)return stop('SIMULATED_RESOURCE_SHORTFALL');
 if(!ms(rr.duration_ms)||rr.duration_ms<=0||w.end_ms-w.start_ms!==rr.duration_ms||w.end_ms>r.valid_until_ms||
 !rr.windows.some(x=>ms(x.start_ms)&&ms(x.end_ms)&&x.start_ms<=now&&x.end_ms>=w.end_ms))return stop('SIMULATED_DEVICE_WINDOW_NOT_CURRENT');
 const modeledTop=validModeledNTopQualificationV1(eq);
 if(validModeledHarvestQualificationV1(eq))return stop('HARVEST_MODEL_REQUIRES_STOCK_TRANSFER_JOURNAL');
 if(modeledTop&&(!positive(rr.simulated_throughput_kg_h)||q>rr.simulated_throughput_kg_h*rr.duration_ms/3600000))return stop('MODELED_N_TOP_THROUGHPUT_NOT_ESTABLISHED');
 const shared=r.rows.filter(x=>x.resource_ref===b.resource_ref&&!(modeledTop&&(x.candidate_id==='N_TOP_REFERENCE'||plan.settled_candidate_ids?.includes(x.candidate_id))));
 if(shared.some(x=>x.quantity_unit!==rr.quantity_unit||x.available_quantity!==rr.available_quantity)||shared.reduce((sum,x)=>{const p=plan.lines.find(l=>l.candidate_id===x.candidate_id);return sum+(p&&nonnegative(p.required_quantity)?p.required_quantity:Infinity);},0)>rr.available_quantity)return stop('SIMULATED_SHARED_RESOURCE_CONFLICT');
 const bt=await boundTime(ports.db,b,now);if(bt===null)return stop('DEVICE_FIELD_BINDING_MISSING');
 const cap=await raw(ports.db,b,b.capability_metric,'bool',now,bt),price=await raw(ports.db,b,b.price_metric,b.currency+'/'+(k==='SOWING'?'seed':'kg'),now,bt);
 if(!cap||!(cap.value===true||cap.value===1)||!price||!nonnegative(price.value))return stop('SIMULATED_DEVICE_OR_PRICE_EVIDENCE_MISSING');
 const cost=Math.round(q*price.value*100)/100;
 const until=Math.min(c.valid_until_ms,r.valid_until_ms,cap.valid_until_ms,price.valid_until_ms,w.end_ms,eq?.valid_until_ms??Infinity);
 if(!Number.isFinite(cost)||!await currentEngineeringMeasureQualificationV1(eq,c,ports)||!await ports.grantCurrent(c)||ports.clock()>=until||await boundTime(ports.db,b,now)!==bt)return stop('SIMULATION_INPUT_CHANGED');
 const p:PreparedPayload={scope:structuredClone(plan.scope),program_fact_id:plan.program_fact_id,candidate_id,kind:k,quantity:q,quantity_unit:unit(k),source_event_ref,approval_ref:c.approval_ref,grant_ref:c.grant_ref,science_sha256:plan.source_science_sha256,plan_semantic_sha256:plan.semantic_sha256,resource_ref:b.resource_ref,resource_source_ref:r.source_ref,capability_fact_ref:cap.ref,price_fact_ref:price.ref,device_id:b.device_id,device_bound_at_ms:bt,currency:b.currency,unit_price:price.value,modeled_cost:cost,consent_sha256:digest(c),binding_sha256:digest(b),prepared_at_ms:now,valid_until_ms:until,science_window_ref:l.science_window_ref,proposed_window:structuredClone(w),scientific_timing_established:!engineeringWorkKindV1(k),...(eq?{engineering_qualification:structuredClone(eq)}:{}),test_only:true,production_hold:true,physical_execution:false,action_authority:false,actual_cost:null,actual_quantity:null};
 return {status:'PREPARED' as const,prepared:{...p,receipt_id:receiptKey(p),input_sha256:digest(p)}};
}
// Integrity checks for durable journal replay: no live authorization renewal
// and no time-dependent reinterpretation of retained simulated observations.
const rawRef=(v:unknown)=>typeof v==='string'&&/^raw_[a-f0-9]{64}:[a-f0-9]{64}$/.test(v);
export function validatePreparedSimulatedMeasureIntegrityV1(prepared:PreparedSimulatedMeasureV1):boolean{
 try{
  const {receipt_id,input_sha256,...p}=prepared;
  return same(p.scope,p.scope)&&kind(p.kind)&&p.candidate_id===candidateFor(p.kind)&&[p.program_fact_id,p.candidate_id,p.source_event_ref,p.approval_ref,p.grant_ref,p.resource_ref,p.resource_source_ref,p.device_id,p.science_window_ref].every(id)&&
   [p.science_sha256,p.plan_semantic_sha256,p.consent_sha256,p.binding_sha256,input_sha256].every(hex)&&rawRef(p.capability_fact_ref)&&rawRef(p.price_fact_ref)&&p.capability_fact_ref!==p.price_fact_ref&&
   p.quantity_unit===unit(p.kind)&&positive(p.quantity)&&(p.quantity_unit!=='SEEDS'||Number.isSafeInteger(p.quantity))&&['CNY','EUR'].includes(p.currency)&&nonnegative(p.unit_price)&&nonnegative(p.modeled_cost)&&p.modeled_cost===Math.round(p.quantity*p.unit_price*100)/100&&
   ms(p.device_bound_at_ms)&&ms(p.prepared_at_ms)&&p.device_bound_at_ms<=p.prepared_at_ms&&ms(p.valid_until_ms)&&p.prepared_at_ms<p.valid_until_ms&&(engineeringWorkKindV1(p.kind)?p.scientific_timing_established===false&&!!p.engineering_qualification&&!validModeledHarvestQualificationV1(p.engineering_qualification)&&validEngineeringWorkQualificationV1(p.engineering_qualification,p.scope,p.program_fact_id,p.prepared_at_ms)&&p.engineering_qualification.candidate_id===p.candidate_id&&p.engineering_qualification.quantity===p.quantity&&p.engineering_qualification.contract_sha256===p.science_window_ref&&p.proposed_window.start_ms>=p.engineering_qualification.window.start_ms&&p.proposed_window.end_ms<=p.engineering_qualification.window.end_ms&&p.valid_until_ms<=p.engineering_qualification.valid_until_ms:p.scientific_timing_established===true&&p.engineering_qualification===undefined)&&ms(p.proposed_window?.start_ms)&&ms(p.proposed_window?.end_ms)&&p.proposed_window.start_ms<=p.prepared_at_ms&&p.valid_until_ms<=p.proposed_window.end_ms&&
   p.test_only===true&&p.production_hold===true&&p.physical_execution===false&&p.action_authority===false&&p.actual_cost===null&&p.actual_quantity===null&&receipt_id===receiptKey(p)&&input_sha256===digest(p);
 }catch{return false;}
}
export function validateObservedSimulatedMeasureReceiptIntegrityV1(r:ObservedSimulatedMeasureReceiptV1):boolean{
 try{return validatePreparedSimulatedMeasureIntegrityV1(r.prepared)&&r.receipt_id===r.prepared.receipt_id&&r.input_sha256===r.prepared.input_sha256&&r.simulated_observed_quantity===r.prepared.quantity&&r.quantity_unit===r.prepared.quantity_unit&&ms(r.simulated_observed_at_ms)&&r.simulated_observed_at_ms>=r.prepared.prepared_at_ms&&r.simulated_observed_at_ms<r.prepared.valid_until_ms&&Array.isArray(r.simulated_receipt_refs)&&r.simulated_receipt_refs.length===2&&r.simulated_receipt_refs.every(rawRef)&&new Set(r.simulated_receipt_refs).size===2&&r.modeled_cost===r.prepared.modeled_cost&&r.currency===r.prepared.currency&&r.actual_cost===null&&r.actual_consumption===false&&r.native_receipt===false&&r.formal_eligible===false&&r.test_only===true&&r.production_hold===true&&r.physical_execution===false&&r.action_authority===false;}catch{return false;}
}
export async function verifyManagerSimulatedMeasureReceiptV1(prepared:PreparedSimulatedMeasureV1,consent:SimulatedMeasureConsentV1,ports:SimulatedMeasurePortsV1){
 const {receipt_id,input_sha256,...p}=prepared,now=ports.clock();
 if(!validatePreparedSimulatedMeasureIntegrityV1(prepared)||!ms(now)||!same(p.scope,p.scope)||!kind(p.kind)||p.quantity_unit!==unit(p.kind)||!positive(p.quantity)||p.quantity_unit==='SEEDS'&&!Number.isSafeInteger(p.quantity)||!nonnegative(p.unit_price)||p.modeled_cost!==Math.round(p.quantity*p.unit_price*100)/100||!await currentEngineeringMeasureQualificationV1(p.engineering_qualification,consent,ports)||!id(p.science_window_ref)||!ms(p.proposed_window?.start_ms)||!ms(p.proposed_window?.end_ms)||p.proposed_window.start_ms>=p.proposed_window.end_ms||p.prepared_at_ms<p.proposed_window.start_ms||p.prepared_at_ms>=p.proposed_window.end_ms||p.test_only!==true||p.production_hold!==true||p.physical_execution!==false||p.action_authority!==false||p.actual_cost!==null||p.actual_quantity!==null||!ms(p.prepared_at_ms)||p.prepared_at_ms>now||!ms(p.valid_until_ms)||p.valid_until_ms<=now||receipt_id!==receiptKey(p)||input_sha256!==digest(p)||p.consent_sha256!==digest(consent)||!validConsent(consent,p.scope,p.program_fact_id,p.candidate_id,p.kind,p.quantity,now)||!await ports.grantCurrent(consent))return stop('PREPARED_INPUT_OR_CONSENT_CHANGED');
 const b=exactBinding(ports,p.scope,p.program_fact_id,p.candidate_id);
 if(!b||digest(b)!==p.binding_sha256||b.kind!==p.kind||b.device_id!==p.device_id)return stop('SIMULATED_BINDING_CHANGED');
 const bt=await boundTime(ports.db,b,now);if(bt===null||bt!==p.device_bound_at_ms||bt>p.prepared_at_ms)return stop('DEVICE_FIELD_BINDING_CHANGED');
 const token=await raw(ports.db,b,b.receipt_token_metric,'sha256',now,bt),quantity=await raw(ports.db,b,b.receipt_quantity_metric,p.kind==='SOWING'?'seed':'kg',now,bt);
 // No unbound raw consumption claim or replay against another prepared input.
 if(!token||!quantity||token.value!==input_sha256||token.ts!==quantity.ts||token.ts<p.prepared_at_ms||quantity.value!==p.quantity)return stop('SCOPED_SIMULATED_RECEIPT_MISSING_OR_MISMATCH');
 if(!await currentEngineeringMeasureQualificationV1(p.engineering_qualification,consent,ports)||!await ports.grantCurrent(consent)||ports.clock()>=p.valid_until_ms||await boundTime(ports.db,b,now)!==bt)return stop('SIMULATED_RECEIPT_SCOPE_CHANGED');
 const receipt:ObservedSimulatedMeasureReceiptV1={receipt_id,input_sha256,prepared:structuredClone(prepared),simulated_observed_quantity:p.quantity,quantity_unit:p.quantity_unit,simulated_observed_at_ms:token.ts,simulated_receipt_refs:[token.ref,quantity.ref],modeled_cost:p.modeled_cost,currency:p.currency,actual_cost:null,actual_consumption:false,native_receipt:false,formal_eligible:false,test_only:true,production_hold:true,physical_execution:false,action_authority:false};
 return {status:'SIMULATED_OBSERVED' as const,receipt};
}
