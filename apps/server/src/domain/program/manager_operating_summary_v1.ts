// Operating amounts declared from records; never derived from proposed work,
// inventory allocation or an estimate, and never execution or tax evidence.
import {z} from "zod";
import {isDeepStrictEqual} from "node:util";
export const operatingDate=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(x=>Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x);
const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const label=z.string().trim().min(1).max(160).refine(s=>!/[\x00-\x1f\x7f]/.test(s));
const qty=z.number().finite().positive().max(1e10);
const cents=z.number().int().safe().nonnegative().max(1e12);
const common={line_ref:label,source_ref:label,occurred_on:operatingDate,item:label};
const currency=z.enum(["CNY","EUR","USD","GBP"]);
const line=z.discriminatedUnion("kind",[
 z.object({...common,kind:z.literal("CONSUMPTION"),quantity:qty,unit:z.enum(["seed","kg","t","L","m3","h","kWh"])}).strict(),
 z.object({...common,kind:z.literal("COST"),amount_minor:cents,currency}).strict(),
 z.object({...common,kind:z.literal("SALE"),quantity:qty,unit:z.enum(["kg","t"]),amount_minor:cents,currency}).strict(),
]);
export const recordedOperations=z.object({program_id:id,program_fact_id:id,lines:z.array(line).min(1).max(50)}).strict()
 .refine(x=>new Set(x.lines.map(l=>JSON.stringify([l.kind,l.source_ref,l.line_ref]))).size===x.lines.length,"DUPLICATE_RECEIPT_LINE");
export type RecordedOperationsV1=z.infer<typeof recordedOperations>;
export function summarizeOperatingYearsV1(value:RecordedOperationsV1,harvestDate:string|null){
 const years=[...new Set(value.lines.map(x=>x.occurred_on.slice(0,4)).concat(harvestDate?[harvestDate.slice(0,4)]:[]))].sort();
 return years.map(year=>{
  const rows=value.lines.filter(x=>x.occurred_on.startsWith(year+"-"));
  const currencies=[...new Set(rows.flatMap(x=>"currency" in x?[x.currency]:[]))].sort();
  const totals=currencies.map(currency=>{
   const local=rows.filter(x=>"currency" in x&&x.currency===currency);
   const costs=local.filter(x=>x.kind==="COST");
   const sales=local.filter(x=>x.kind==="SALE");
   const recorded_cost_minor=costs.length?costs.reduce((v,x)=>v+x.amount_minor,0):null;
   const recorded_sales_minor=sales.length?sales.reduce((v,x)=>v+x.amount_minor,0):null;
   return {currency,recorded_cost_minor,recorded_sales_minor,
    recorded_difference_minor:recorded_sales_minor===null||recorded_cost_minor===null?null:recorded_sales_minor-recorded_cost_minor};
  });
  return {year,totals,consumption:rows.filter(x=>x.kind==="CONSUMPTION"),costs:rows.filter(x=>x.kind==="COST"),sales:rows.filter(x=>x.kind==="SALE"),
   harvest_in_year:harvestDate?.startsWith(year+"-")??false,
   semantics:"RECORDED_LINES_ONLY_NOT_NET_PROFIT" as const};
 });
}

// A selected prior closed season may already hold current-season vouchers.
// Compose exact recorded lines read-only; do not copy them into history or bind
// two distinct plan versions as if they were a single new record.
export function summarizePriorOperatingV1(seasonal:RecordedOperationsV1|null,closed:RecordedOperationsV1|null){
 const records=[seasonal,closed].filter((r):r is RecordedOperationsV1=>r!==null);
 if(!records.length)return null;
 if(new Set(records.map(r=>r.program_id)).size!==1)return {status:"CONFLICTED_PLAN" as const,years:[]};
 const lines=new Map<string,RecordedOperationsV1["lines"][number]>();
 for(const record of records)for(const l of record.lines){
  const key=JSON.stringify([l.kind,l.source_ref,l.line_ref]),old=lines.get(key);
  // Both inputs were parsed by the existing strict recordedOperations schema.
  if(old&&!isDeepStrictEqual(old,l))return {status:"CONFLICTED_RECEIPT" as const,years:[]};
  lines.set(key,l);
 }
 // Combined read-only line set can contain up to 100 entries. This is not a
 // persisted record; ordinary single-record schema limits remain unchanged.
 const years=summarizeOperatingYearsV1({program_id:records[0].program_id,program_fact_id:records[0].program_fact_id,lines:[...lines.values()]},null)
  .filter(y=>y.totals.length>0).map(({year,totals})=>({year,totals}));
 return {status:"RECORDED_LINES_ONLY" as const,years};
}
