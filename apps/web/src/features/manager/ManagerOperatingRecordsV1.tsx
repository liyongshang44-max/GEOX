import React from "react";

type Common={line_ref:string;source_ref:string;occurred_on:string;item:string};
type AllocationProof={allocation_id:string;part_ref:string};
type Cost=Common&{kind:"COST";amount_minor:number;currency:string;allocation?:AllocationProof};
type Sale=Common&{kind:"SALE";quantity:number;unit:"kg"|"t";amount_minor:number;currency:string};
type Consumption=Common&{kind:"CONSUMPTION";quantity:number;unit:string};
type Line=Consumption|Cost|Sale;
export type OperatingRecords={program_id:string;program_fact_id:string;lines:Line[]};
export type OperatingYear={year:string;totals:{currency:string;recorded_cost_minor:number|null;recorded_sales_minor:number|null;recorded_difference_minor:number|null}[];
 consumption:Consumption[];costs?:Cost[];sales:Sale[];harvest_in_year:boolean;semantics:"RECORDED_LINES_ONLY_NOT_NET_PROFIT"};
type Option={id:string;fact:string;name:string};
type Draft={kind:Line["kind"];item:string;source_ref:string;line_ref:string;occurred_on:string;quantity:string;unit:string;amount:string;currency:string};
export type OperatingDraft={plan:string;fact:string;rows:Draft[]};
const kinds={CONSUMPTION:"投入消耗",COST:"已发生支出",SALE:"销售收入"};
const internalSource=(s:string)=>/^GEOX-MANAGER-DECLARATION-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s);
const blank=():Draft=>({kind:"CONSUMPTION",item:"",source_ref:"",line_ref:"",occurred_on:"",quantity:"",unit:"kg",amount:"",currency:"CNY"});
// Internal references are generated once when the user explicitly chooses
// a daily declaration. They are never substituted for a real external voucher.
export function dailyOperatingDraftV1(id=globalThis.crypto.randomUUID(),day=new Date().toLocaleDateString('sv-SE')):Draft{
 const source_ref='GEOX-MANAGER-DECLARATION-'+id;
 if(!internalSource(source_ref)||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)throw Error("记录编号或日期无效");
 return {...blank(),source_ref,line_ref:"1",occurred_on:day};
}
// Copy only the known original voucher header. The new row still needs its
// actual distinct line identity, item, kind, quantity and amount.
export function sameVoucherLineDraftV1(base:Draft):Draft{
 const src=base.source_ref.trim(),day=base.occurred_on;
 if(internalSource(src)||!src||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)throw Error("请先核对原凭证编号与日期。");
 return {...blank(),source_ref:src,occurred_on:day,currency:base.currency,kind:base.kind,unit:base.kind==="SALE"?"kg":base.kind==="CONSUMPTION"?base.unit:"kg"};
}

export const emptyOperatingDraft=():OperatingDraft=>({plan:"",fact:"",rows:[]});
export function operatingDraft(v?:OperatingRecords):OperatingDraft{
 return v?{plan:v.program_id,fact:v.program_fact_id,rows:v.lines.map(r=>({...blank(),...r,quantity:"quantity" in r?String(r.quantity):"",amount:"amount_minor" in r?(r.amount_minor/100).toFixed(2):""}))}:emptyOperatingDraft();
}
export function operatingRecords(value:OperatingDraft):OperatingRecords|undefined{
 if(!value.plan&&!value.rows.length)return undefined;
 if(!value.plan||!value.fact||!value.rows.length)throw Error("请为经营记录选择原生产计划并填写至少一条凭证明细");
 const lines=value.rows.map<Line>(row=>{
  const {kind,occurred_on,quantity,amount,currency}=row;
  const item=row.item.trim(),source_ref=row.source_ref.trim(),line_ref=row.line_ref.trim();
  if(!occurred_on||!item||!source_ref||!line_ref)throw Error("请填写经营明细的日期、商品、凭证和行号");
  if(kind!=="COST"&&(!Number.isFinite(Number(quantity))||Number(quantity)<=0))throw Error("请填写大于零的经营数量");
  const common={item,source_ref,line_ref,occurred_on};
  if(kind==="CONSUMPTION")return {...common,kind,quantity:Number(quantity),unit:row.unit};
  if(!/^\d+(?:\.\d{1,2})?$/.test(amount))throw Error("请填写已记录金额，最多两位小数");
  const [whole,decimal=""]=amount.split("."),amount_minor=Number(whole)*100+Number(decimal.padEnd(2,"0"));
  if(kind==="SALE"){
   if(row.unit!=="kg"&&row.unit!=="t")throw Error("销售仅接受 kg 或 t");
   return {...common,kind,currency,amount_minor,quantity:Number(quantity),unit:row.unit};
  }
  return {...common,kind,currency,amount_minor};
 });
 return {program_id:value.plan,program_fact_id:value.fact,lines};
}
export function OperatingRecordEditor({value,onChange,plans,bound,disabled,seasonOpen=false,lockedCosts=[]}:{value:OperatingDraft;onChange:(next:OperatingDraft)=>void;plans:Option[];bound?:OperatingRecords;disabled:boolean;seasonOpen?:boolean;lockedCosts?:readonly Cost[]}){
 const update=(i:number,patch:Partial<Draft>)=>onChange({...value,rows:value.rows.map((r,j)=>i===j?{...r,...patch}:r)});
 if(!plans.length&&!bound&&!value.rows.length)return null;
 return <fieldset disabled={disabled}><legend>录入本季实际经营记录（选填）</legend>
  <p>可直接登记日常消耗或费用；有正式凭证时按原凭证录入。不修改库存、不发起结算、不作为设备执行证据。</p>
  <label>经营记录所属原计划<select aria-label="经营记录所属原计划" value={value.plan} disabled={!!bound} onChange={e=>{
   const p=plans.find(p=>p.id===e.target.value);
   onChange({...value,plan:p?.id??"",fact:p?.fact??""});
  }}><option value="">不登记经营明细</option>{bound&&!plans.some(p=>p.id===bound.program_id)&&<option value={bound.program_id}>原绑定计划</option>}
  {plans.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
  {value.rows.map((row,i)=><fieldset key={i} disabled={lockedCosts.some(x=>row.kind==="COST"&&row.source_ref.trim()===x.source_ref&&row.line_ref.trim()===x.line_ref)}><legend>经营明细 {i+1}</legend>
   {lockedCosts.some(x=>row.kind==="COST"&&row.source_ref.trim()===x.source_ref&&row.line_ref.trim()===x.line_ref)&&<p>跨田分摊凭证的本田份额已保存；不可通过单田修改或删除，需统一核对。</p>}
   <label>记录类型<select value={row.kind} onChange={e=>update(i,{kind:e.target.value as Draft["kind"],unit:"kg"})}>{Object.entries(kinds).filter(([k])=>!seasonOpen||k!=="SALE").map(([k,n])=><option key={k} value={k}>{n}</option>)}</select></label>
   {(["item","occurred_on"] as const).map((k,j)=><label key={k}>{["项目或商品","业务日期"][j]}<input type={k==="occurred_on"?"date":"text"} value={row[k]} onChange={e=>update(i,{[k]:e.target.value})}/></label>)}
   {internalSource(row.source_ref)?<div><p>来源：经理日常声明（系统记录号，不是外部凭证）</p><details><summary>查看记录号</summary>{row.source_ref}/{row.line_ref}</details></div>: (["source_ref","line_ref"] as const).map((k,j)=><label key={k}>{["凭证编号","凭证行号"][j]}<input type="text" value={row[k]} onChange={e=>update(i,{[k]:e.target.value})}/></label>)}
   {row.kind!=="COST"&&<><label>数量<input type="number" min="0" step="any" value={row.quantity} onChange={e=>update(i,{quantity:e.target.value})}/></label><label>单位<select value={row.unit} onChange={e=>update(i,{unit:e.target.value})}>{(row.kind==="SALE"?["kg","t"]:["seed","kg","t","L","m3","h","kWh"]).map(k=><option key={k}>{k}</option>)}</select></label></>}
   {row.kind!=="CONSUMPTION"&&<><label>凭证金额<input inputMode="decimal" value={row.amount} onChange={e=>update(i,{amount:e.target.value})}/></label><label>币种<select value={row.currency} onChange={e=>update(i,{currency:e.target.value})}>{["CNY","EUR","USD","GBP"].map(k=><option key={k}>{k}</option>)}</select></label></>}
   <button type="button" className="customerButton" disabled={internalSource(row.source_ref)||!value.plan||value.rows.length>=50||!row.source_ref.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(row.occurred_on)||!Number.isFinite(Date.parse(row.occurred_on))||new Date(row.occurred_on).toISOString().slice(0,10)!==row.occurred_on} onClick={()=>onChange({...value,rows:[...value.rows,sameVoucherLineDraftV1(row)]})}>同一凭证增加下一行</button>
   <button type="button" className="customerButton" disabled={!!bound&&value.rows.length===1} onClick={()=>onChange({...value,rows:value.rows.filter((_,j)=>j!==i)})}>删除此明细</button>
  </fieldset>)}
  <button type="button" className="customerButton" disabled={!value.plan||value.rows.length>=50} onClick={()=>onChange({...value,rows:[...value.rows,blank()]})}>增加经营明细</button>
  <button type="button" className="customerButton gxPrimaryAction" disabled={!value.plan||value.rows.length>=50} onClick={()=>onChange({...value,rows:[...value.rows,dailyOperatingDraftV1()]})}>新增日常记录（无外部凭证）</button>
 </fieldset>;
}
const money=(n:number|null,currency:string)=>n===null?"待核对":(n/100).toLocaleString("zh-CN",{minimumFractionDigits:2,maximumFractionDigits:2})+" "+currency;
function OperatingTotals({rows}:{rows:OperatingYear["totals"]}){
 return <>{rows.map(x=><dl key={x.currency}><dt>已登记支出</dt><dd>{money(x.recorded_cost_minor,x.currency)}</dd><dt>已登记销售收入</dt><dd>{money(x.recorded_sales_minor,x.currency)}</dd><dt>已登记收支差额</dt><dd>{money(x.recorded_difference_minor,x.currency)}</dd></dl>)}</>;
}
export function PriorSeasonOperatingReference({rows,status,sourceCount}:{rows:Pick<OperatingYear,"year"|"totals">[];status?:"RECORDED_LINES_ONLY"|"CONFLICTED_PLAN"|"CONFLICTED_RECEIPT"|"SOURCE_UNAVAILABLE";sourceCount?:number}){
 return <section aria-label="往季经营参考"><h3>往季经营参考</h3>
  <p>只读：仅列该历史季已登记的收支，按业务发生年份和币种分开。空缺不算零，登记差额不是净利润，不会写入本季预算。</p>
  {sourceCount!==undefined&&sourceCount>0&&<p>{sourceCount===2?"已核对季内经营与闭季记录，相同凭证只计一次。":"已核对本次可读取的经营记录。"}</p>}
  {status==="SOURCE_UNAVAILABLE"?<p role="alert">该历史季经营来源尚不能完整核对，暂不显示收支汇总。</p>:status==="CONFLICTED_PLAN"||status==="CONFLICTED_RECEIPT"?<p role="alert">该历史季经营来源存在计划或凭证明细冲突，暂不显示收支汇总，请核对原记录。</p>:rows.length===0?<p>该历史季没有已登记的金额。</p>:rows.map(r=><section key={r.year} aria-label={r.year+" 年往季收支"}><h4>{r.year} 年</h4><OperatingTotals rows={r.totals}/></section>)}
 </section>;
}
export function OperatingYearSummary({rows}:{rows:OperatingYear[]}){
 return <div aria-label="经营记录年度明细"><p>只汇总已登记凭证。未登记不计为零；不同币种不合计；登记差额不是净利润。</p>
  {rows.map(r=><section key={r.year} aria-label={r.year+" 年经营记录"}><h4>{r.year} 年经营记录</h4>{r.harvest_in_year&&<p>该年有本季收获记录，尚未与实际结算重量自动对齐。</p>}
   <OperatingTotals rows={r.totals}/>
   {!!r.costs?.length&&<ul aria-label="支出凭证明细">{r.costs.map(x=><li key={JSON.stringify([x.source_ref,x.line_ref])}>{x.item} · {money(x.amount_minor,x.currency)} · {x.occurred_on} · {x.source_ref}/{x.line_ref}{x.allocation?" · 已核分摊本田份额":""}</li>)}</ul>}
   {!!r.consumption.length&&<ul aria-label="投入消耗明细">{r.consumption.map(x=><li key={JSON.stringify([x.source_ref,x.line_ref])}>{x.item} · {x.quantity} {x.unit} · {x.occurred_on} · {x.source_ref}/{x.line_ref}</li>)}</ul>}
   {!!r.sales.length&&<ul aria-label="销售重量及凭证">{r.sales.map(x=><li key={JSON.stringify([x.source_ref,x.line_ref])}>{x.item} · {x.quantity} {x.unit} · {x.occurred_on} · {x.source_ref}/{x.line_ref}</li>)}</ul>}
  </section>)}
 </div>;
}

// Historical versions are read-only, never added to current totals.
export function OperatingVersionHistory({versions,current}:{versions:readonly {fact_id:string;recorded_at:string;records:OperatingRecords}[];current:string|null}){
 return <details><summary>季内经营凭证版本历史</summary><p>历次保存的原始凭证；历史版本不重复计入当前经营汇总。</p>
  {[...versions].reverse().map(v=><section key={v.fact_id} aria-label={v.fact_id===current?"当前凭证版本":"历史凭证版本"}><h4>{v.recorded_at} · {v.fact_id===current?"当前版本":"历史版本"}</h4>
   <ul>{v.records.lines.map(x=><li key={JSON.stringify([x.kind,x.source_ref,x.line_ref])}>{kinds[x.kind]} · {x.item} · {x.occurred_on} · {"quantity" in x?`${x.quantity} ${x.unit} · `:""}{"amount_minor" in x?`${money(x.amount_minor,x.currency)} · `:""}{x.source_ref}/{x.line_ref}</li>)}</ul>
  </section>)}
 </details>;
}

// Each array is one authorized field/season; streams may overlap during close.
export function farmOperatingSubtotal(year:string,groups:readonly (readonly OperatingYear[])[]){
 const amounts=new Map<string,{cost:number|null;sales:number|null}>();let conflicted=0;
 // A reference number is not proof of a globally unique document. Only flag
 // identical declared monetary lines across distinct field/season groups;
 // keep the original records and exclude ALL suspect copies until verified.
 // Different declared amounts are retained (e.g. allocations), not certified.
 type Entry={line:Cost|Sale;groupIndex:number};
 const acrossGroups=new Map<string,Entry[]>();
 const byOriginal=new Map<string,Entry[]>();
 const proof=(x:Cost|Sale)=>x.kind==="COST"&&x.allocation&&/^fop_cost_allocation_[a-f0-9]{64}$/.test(x.allocation.allocation_id)&&/^[a-f0-9]{64}$/.test(x.allocation.part_ref)?x.allocation:null;
 for(const [groupIndex,rows] of groups.entries()){
  const seen=new Map<string,Cost|Sale>();let conflict=false;
  for(const r of rows.filter(x=>x.year===year)){
   if(!Array.isArray(r.costs)||!Array.isArray(r.sales)){conflict=true;break;}
   for(const x of [...r.costs,...r.sales]){
    if(!x.occurred_on.startsWith(year+"-")||!Number.isSafeInteger(x.amount_minor)||x.amount_minor<0){conflict=true;break;}
    const key=JSON.stringify([x.kind,x.source_ref,x.line_ref]);
    const old=seen.get(key);
    if(old&&[old.item,old.occurred_on,old.currency,old.amount_minor,old.kind==="SALE"?old.quantity:null,old.kind==="SALE"?old.unit:null].some((v,i)=>v!==[x.item,x.occurred_on,x.currency,x.amount_minor,x.kind==="SALE"?x.quantity:null,x.kind==="SALE"?x.unit:null][i])){conflict=true;break;}
    // Historical close may repeat exactly the original seasonal line, but
    // never erase a verified server-side allocation marker on the same line.
    if(old&&proof(old)&&proof(x)&&(proof(old)!.allocation_id!==proof(x)!.allocation_id||proof(old)!.part_ref!==proof(x)!.part_ref)){conflict=true;break;}
    seen.set(key,old&&proof(old)&&!proof(x)?old:x);
   }
   if(conflict)break;
  }
  if(conflict){conflicted++;continue;}
  for(const x of seen.values()){
   const key=JSON.stringify([x.kind,x.source_ref,x.line_ref,x.item,x.occurred_on,x.currency,x.amount_minor,
    x.kind==="SALE"?x.quantity:null,x.kind==="SALE"?x.unit:null]);
   const entry={line:x,groupIndex};const entries=acrossGroups.get(key)??[];entries.push(entry);acrossGroups.set(key,entries);
   if(x.kind==="COST"){const original=JSON.stringify([x.source_ref,x.line_ref,x.occurred_on]);const each=byOriginal.get(original)??[];each.push(entry);byOriginal.set(original,each);}
  }
 }
 const suspectedDuplicates:{line:Cost|Sale;groupIndexes:number[]}[]=[];
 const withheld=new Set<Entry>();
 // Once a source line has a server-verified allocation, any unrelated
 // declared copy or inconsistent part is suspect even if the amount differs.
 // Without such a marker, preserve the old exact-duplicate behavior.
 for(const entries of byOriginal.values()){
   const verified=entries.map(e=>proof(e.line));
   if(!verified.some(Boolean))continue;
   const same=verified.every(v=>!!v&&v.allocation_id===verified[0]?.allocation_id)&&new Set(verified.map(v=>v?.part_ref)).size===verified.length;
   if(!same){for(const e of entries)withheld.add(e);suspectedDuplicates.push({line:entries[0].line,groupIndexes:entries.map(e=>e.groupIndex)});}
 }
 for(const entries of acrossGroups.values()){
   const allowed=entries.filter(e=>!withheld.has(e));
   if(!allowed.length)continue;
   if(allowed.length>1){
    const verified=allowed.map(e=>proof(e.line));
    if(!(verified.every(v=>!!v&&v.allocation_id===verified[0]?.allocation_id)&&new Set(verified.map(v=>v?.part_ref)).size===verified.length)){
     suspectedDuplicates.push({line:allowed[0].line,groupIndexes:allowed.map(e=>e.groupIndex)});continue;
    }
   }
   for(const entry of allowed){
    const x=entry.line,r=amounts.get(x.currency)??{cost:null,sales:null},k=x.kind==="COST"?"cost":"sales";
    const next=(r[k]??0)+x.amount_minor;if(!Number.isSafeInteger(next))throw Error("金额超出汇总范围");
    r[k]=next;amounts.set(x.currency,r);
   }
 }
 return {conflicted,suspectedDuplicates,totals:[...amounts].sort(([a],[b])=>a.localeCompare(b)).map(([currency,r])=>({
  currency,recorded_cost_minor:r.cost,recorded_sales_minor:r.sales,recorded_difference_minor:r.cost===null||r.sales===null?null:r.sales-r.cost
 }))};
}
