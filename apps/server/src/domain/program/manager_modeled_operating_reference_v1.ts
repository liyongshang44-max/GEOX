// Read-only economic reference of an independently settled TEST_ONLY harvest.
// This is not a manager-declared operating record, production close, sale
// execution, or a financial authority. Reuse the existing voucher schema and
// annual subtotal semantics without writing to either real operating store.
import type {PoolClient} from 'pg';
import {digest} from '../field/soil_csv_p2_v1.js';
import {recordedOperations,summarizeOperatingYearsV1,type RecordedOperationsV1} from './manager_operating_summary_v1.js';
import type {ModeledSeasonCompletionEvidenceV1} from './manager_autonomous_native_checkpoint_store_v1.js';

type Scope=ModeledSeasonCompletionEvidenceV1['scope'];
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'] as const;
const source='test-only/independent-season-operating-voucher/v1';
const type='modeled_season_operating_voucher_v1';
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const uint=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>=0;
const hash=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const lineKey=(l:{source_ref:string;line_ref:string})=>JSON.stringify([l.source_ref,l.line_ref]);
export type ModeledSeasonOperatingVoucherV1={
 scope:Scope;actor_id:string;consent_ref:string;world_ref:string;approval_ref:string;model_completion_sha256:string;
 source_original_sha256:string;source_admission_sha256:string;buyer_source_document_sha256?:string;observed_at_ms:number;valid_until_ms:number;records:RecordedOperationsV1;
 sale_allocations:readonly {source_ref:string;line_ref:string;batch_ref:string;quantity_kg:number}[];
 semantics:'INDEPENDENT_MODELED_OPERATING_VOUCHER_NOT_ACTUAL';test_only:true;physical_execution:false;action_authority:false;
 content_sha256:string;
};
// Optional explicit independent source admission. Omission means that no
// financial source exists; a harvest grant is never a financial source.
export type ModeledSeasonOperatingVoucherPortsV1={
 readCurrent:(tx:Pick<PoolClient,'query'>,scope:Scope,consent:string,completion_sha256:string)=>Promise<{fact_id:string;evidence:ModeledSeasonOperatingVoucherV1}|null>;
 assertCurrent:(tx:Pick<PoolClient,'query'>,fact_id:string,voucher:ModeledSeasonOperatingVoucherV1)=>Promise<boolean>;
};
type Year={year:string;totals:{currency:string;modeled_cost_minor:number|null;modeled_sales_minor:number|null;modeled_difference_minor:number|null}[]};
type OperatingReferenceBaseV1={
 scope:Scope;completion_sha256:string;voucher_fact_id:string;voucher_sha256:string;
 modeled_stored_dry_kg:number;years:Year[];
 actual_cost:null;actual_revenue:null;current_season_close_authority:false;test_only:true;physical_execution:false;action_authority:false;
 semantics:'MODELED_RECORDED_LINES_ONLY_NOT_ACTUAL_NOT_NET_PROFIT';
};
export type ModeledSeasonOperatingReferenceV1=OperatingReferenceBaseV1&(
 {status:'MODEL_OPERATING_REFERENCE';modeled_sold_dry_kg:number;modeled_remaining_unsold_kg:0}|
 {status:'MODEL_OPERATING_PENDING_REFERENCE';modeled_sold_dry_kg:number|null;modeled_remaining_unsold_kg:null;modeled_unsettled_dry_kg:number;pending_reasons:('INDEPENDENT_SALE_COVERAGE_INCOMPLETE'|'INDEPENDENT_COST_VOUCHER_NOT_ESTABLISHED')[]}
);
export function validModeledSeasonOperatingReferenceV1(x:unknown,scope:Scope,completion:string|null,stored:number|null):x is ModeledSeasonOperatingReferenceV1{
 if(!x||typeof x!=='object'||Array.isArray(x))return false;
 const r=x as ModeledSeasonOperatingReferenceV1;
 const cost=Array.isArray(r.years)&&r.years.some(y=>Array.isArray(y?.totals)&&y.totals.some(t=>t&&uint(t.modeled_cost_minor)));
 const sales=Array.isArray(r.years)&&r.years.some(y=>Array.isArray(y?.totals)&&y.totals.some(t=>t&&uint(t.modeled_sales_minor)));
 const sold=sales&&uint(r.modeled_sold_dry_kg)&&r.modeled_sold_dry_kg>0?r.modeled_sold_dry_kg:!sales&&r.modeled_sold_dry_kg===null?0:null;
 const pending=['INDEPENDENT_SALE_COVERAGE_INCOMPLETE','INDEPENDENT_COST_VOUCHER_NOT_ESTABLISHED'].filter((_,i)=>i===0?r.modeled_sold_dry_kg!==stored:!cost);
 const settlement=r.status==='MODEL_OPERATING_REFERENCE'?pending.length===0&&r.modeled_remaining_unsold_kg===0:r.status==='MODEL_OPERATING_PENDING_REFERENCE'&&pending.length>0&&r.modeled_remaining_unsold_kg===null&&uint(r.modeled_unsettled_dry_kg)&&r.modeled_unsettled_dry_kg===Number(stored)-Number(sold)&&Array.isArray(r.pending_reasons)&&digest(r.pending_reasons)===digest(pending);
 return settlement&&!!r.scope&&keys.every(k=>r.scope[k]===scope[k])&&hash(completion)&&r.completion_sha256===completion&&id(r.voucher_fact_id)&&hash(r.voucher_sha256)&&uint(stored)&&stored>0&&r.modeled_stored_dry_kg===stored&&sold!==null&&sold<=stored&&
  r.actual_cost===null&&r.actual_revenue===null&&r.current_season_close_authority===false&&r.test_only===true&&r.physical_execution===false&&r.action_authority===false&&r.semantics==='MODELED_RECORDED_LINES_ONLY_NOT_ACTUAL_NOT_NET_PROFIT'&&
  Array.isArray(r.years)&&r.years.length>0&&r.years.length<=50&&new Set(r.years.map(y=>y?.year)).size===r.years.length&&r.years.every(y=>y&&/^\d{4}$/.test(y.year)&&Array.isArray(y.totals)&&y.totals.length>0&&new Set(y.totals.map(t=>t?.currency)).size===y.totals.length&&y.totals.every(t=>t&&['CNY','EUR','USD','GBP'].includes(t.currency)&&(t.modeled_cost_minor===null||uint(t.modeled_cost_minor))&&(t.modeled_sales_minor===null||uint(t.modeled_sales_minor))&&t.modeled_difference_minor===(t.modeled_cost_minor===null||t.modeled_sales_minor===null?null:t.modeled_sales_minor-t.modeled_cost_minor)));
}
export async function readModeledSeasonOperatingReferenceV1(tx:Pick<PoolClient,'query'>,ports:ModeledSeasonOperatingVoucherPortsV1|undefined,completion:ModeledSeasonCompletionEvidenceV1,clock:()=>number,grantCurrent:()=>boolean):Promise<ModeledSeasonOperatingReferenceV1|null>{
 try{
  if(!ports||!grantCurrent())return null;
  const v=await ports.readCurrent(tx,completion.scope,completion.consent_ref,completion.content_sha256);
  if(!v||!id(v.fact_id)||!await ports.assertCurrent(tx,v.fact_id,v.evidence)||!grantCurrent())return null;
  const x=v.evidence,{content_sha256,...body}=x,parsed=recordedOperations.safeParse(x.records),now=clock();
  if(!hash(content_sha256)||digest(body)!==content_sha256||!x.scope||!keys.every(k=>x.scope[k]===completion.scope[k])||x.actor_id!==completion.actor_id||x.consent_ref!==completion.consent_ref||x.world_ref!==completion.world_ref||
   !id(x.approval_ref)||[completion.approval_ref,completion.consent_ref].includes(x.approval_ref)||x.model_completion_sha256!==completion.content_sha256||!hash(x.source_original_sha256)||!hash(x.source_admission_sha256)||x.buyer_source_document_sha256!==undefined&&!hash(x.buyer_source_document_sha256)||x.semantics!=='INDEPENDENT_MODELED_OPERATING_VOUCHER_NOT_ACTUAL'||x.test_only!==true||x.physical_execution!==false||x.action_authority!==false||
   !uint(x.observed_at_ms)||!uint(x.valid_until_ms)||x.observed_at_ms<completion.observed_at_ms||x.observed_at_ms>now||now>=x.valid_until_ms||x.valid_until_ms>completion.valid_until_ms||!parsed.success||
   parsed.data.program_id!==completion.scope.program_id||parsed.data.program_fact_id!==completion.scope.program_fact_id||!Array.isArray(x.sale_allocations))return null;
  // Require exactly one independently retained financial voucher for this
  // completion. A competing copy cannot be silently selected or summed.
  const rows=(await tx.query("SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND "+keys.map((k,i)=>"record_json#>>'{payload,scope,"+k+"}'=$"+(i+3)).join(' AND ')+" AND record_json#>>'{payload,consent_ref}'=$10 AND record_json#>>'{payload,model_completion_sha256}'=$11 LIMIT 2",[source,type,...keys.map(k=>completion.scope[k]),completion.consent_ref,completion.content_sha256])).rows;
  if(rows.length!==1||rows[0].fact_id!==v.fact_id||digest(rows[0].record_json?.payload)!==digest(x)||new Date(rows[0].occurred_at).getTime()!==x.observed_at_ms)return null;
  const records=parsed.data,sales=records.lines.filter(l=>l.kind==='SALE');
  if(!records.lines.some(l=>l.kind==='COST'||l.kind==='SALE')||sales.length!==x.sale_allocations.length||new Set(x.sale_allocations.map(lineKey)).size!==sales.length)return null;
  const byBatch=new Map<string,number>();
  for(const s of sales){
   const a=x.sale_allocations.find(a=>lineKey(a)===lineKey(s));
   if(!a||!completion.batches.some(b=>b.batch_ref===a.batch_ref)||!uint(a.quantity_kg)||a.quantity_kg<=0||a.quantity_kg!==(s.unit==='t'?s.quantity*1000:s.quantity))return null;
   const total=(byBatch.get(a.batch_ref)??0)+a.quantity_kg;if(!uint(total)||total>completion.batches.find(b=>b.batch_ref===a.batch_ref)!.dry_mass_kg)return null;
   byBatch.set(a.batch_ref,total);
  }
  // Only observed independent sale lines count. The remainder is not
  // confirmed unsold stock or an actual receivable: it is uncovered by these
  // exact vouchers. Missing all vouchers still returns null above.
  const stored=completion.batches.reduce((n,b)=>n+b.dry_mass_kg,0),sold=[...byBatch.values()].reduce((n,q)=>n+q,0),hasCost=records.lines.some(l=>l.kind==='COST');
  if(!uint(stored)||!uint(sold)||sold>stored)return null;
  const reasons:('INDEPENDENT_SALE_COVERAGE_INCOMPLETE'|'INDEPENDENT_COST_VOUCHER_NOT_ESTABLISHED')[]=[];
  if(sold<stored)reasons.push('INDEPENDENT_SALE_COVERAGE_INCOMPLETE');
  if(!hasCost)reasons.push('INDEPENDENT_COST_VOUCHER_NOT_ESTABLISHED');
  const years=summarizeOperatingYearsV1(records,null).filter(y=>y.totals.length).map(y=>({year:y.year,totals:y.totals.map(t=>({currency:t.currency,modeled_cost_minor:t.recorded_cost_minor,modeled_sales_minor:t.recorded_sales_minor,modeled_difference_minor:t.recorded_difference_minor}))}));
  const result:ModeledSeasonOperatingReferenceV1={...(reasons.length?{status:'MODEL_OPERATING_PENDING_REFERENCE' as const,modeled_sold_dry_kg:sales.length?sold:null,modeled_remaining_unsold_kg:null,modeled_unsettled_dry_kg:stored-sold,pending_reasons:reasons}:{status:'MODEL_OPERATING_REFERENCE' as const,modeled_sold_dry_kg:sold,modeled_remaining_unsold_kg:0 as const}),scope:completion.scope,completion_sha256:completion.content_sha256,voucher_fact_id:v.fact_id,voucher_sha256:content_sha256,modeled_stored_dry_kg:stored,years,actual_cost:null,actual_revenue:null,current_season_close_authority:false,test_only:true,physical_execution:false,action_authority:false,semantics:'MODELED_RECORDED_LINES_ONLY_NOT_ACTUAL_NOT_NET_PROFIT'};
  if(!validModeledSeasonOperatingReferenceV1(result,completion.scope,completion.content_sha256,stored)||!await ports.assertCurrent(tx,v.fact_id,x)||!grantCurrent()||clock()>=x.valid_until_ms)return null;
  return result;
 }catch{return null;}
}
