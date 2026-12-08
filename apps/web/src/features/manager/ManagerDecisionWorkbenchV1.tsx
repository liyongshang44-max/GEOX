import React from "react";
import {managerApi,type ManagedField,type ManagerTransport,type Review} from "../../api/managerWorkspaceV1";
import ManagerWorkspaceV1 from "./ManagerWorkspaceV1";
import {ProductPageShell,ProductPageHeader,ProductSectionCard} from "../../design-system/product";

type Priority="low"|"medium"|"high";
const keys=["yield_priority","quality_priority","residue_priority","water_saving_priority","cost_priority"] as const;
type GoalKey=typeof keys[number];
const labels:Record<GoalKey,string>={yield_priority:"产量",quality_priority:"品质",residue_priority:"残留控制",water_saving_priority:"节水",cost_priority:"成本"};
type Editable={goal_profile:Record<GoalKey,Priority>;targets:{yield_kg_per_ha:number|null;seasonal_irrigation_mm:number|null};constraints:{forbid_pesticide_classes:string[];forbid_fertilizer_types:string[];max_irrigation_mm_per_day:number|null;manual_approval_required_for:string[];allow_night_irrigation:boolean};budget:{max_cost_total:number|null;currency:string}|null};
type Program={fact_id:string;occurred_at:string;source:string;payload:Editable&{program_id:string;field_id:string;season_id:string;crop_code:string;name?:string|null;status:string;crop_selection?:{review_id:string;review_basis_sha256:string;selected_crop_code:string;target_start_date:string;target_end_date:string;semantics:string};revision?:{previous_fact_id:string|null;edited_by:string;edited_at:string}|null}};
type Inputs={field_id:string;seasons:{season_id:string;crop:string}[];programs:Program[]};
type Basis={fact_id:string;snapshot:{scope:{field_id:string;season_id:string};decision_time:string;assertions:{kind:string;value:unknown;source_ref:string;limitations:string[]}[]};basis:{status:string;decision_time:string;evidence_cutoff:string;program_fact_id:string;missing_sources:string[];state_refs:string[];forecast_refs:string[];knowledge_claim_refs:string[];freshness:string;uncertainty:string;action_authority:false;production_eligible:false;source_trace?:{approval_ref:string;authority_state:'TRACE_ONLY';mcft:{scope:{season_id:string;zone_id:string};state_record:{object_ref:string;object_hash:string;logical_time:string};forecast_record:{object_ref:string;object_hash:string;logical_time:string};semantics:string}|null;adr:{review_id:string;journal_sha256:string;assessment_refs:{logical_id:string;version:string;semantic_hash:string}[];recorded_at:string;semantics:string}|null}}};

const id=(x:string)=>/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const part=(x:string)=>{if(!id(x))throw Error("标识无效");return encodeURIComponent(x);};
const scalar=(v:string)=>{if(v.trim()==="")return null;const n=Number(v);if(!Number.isFinite(n)||n<0)throw Error("数值必须为非负有限数");return n;};
const list=(v:string)=>v.split(/[,，]/).map(x=>x.trim()).filter(Boolean);
type Form={name:string;season:string;priorities:Record<GoalKey,string>;yieldTarget:string;irrigation:string;daily:string;currency:string;cost:string;pesticides:string;fertilizers:string;approval:string;night:boolean};
const empty=():Form=>({name:"",season:"",priorities:{yield_priority:"",quality_priority:"",residue_priority:"",water_saving_priority:"",cost_priority:""},yieldTarget:"",irrigation:"",daily:"",currency:"",cost:"",pesticides:"",fertilizers:"",approval:"",night:false});
const asText=(v:number|null|undefined)=>v==null?"":String(v);
function formOf(p:Program):Form{const v=p.payload;return {name:v.name??"",season:v.season_id,priorities:{...v.goal_profile},yieldTarget:asText(v.targets?.yield_kg_per_ha),irrigation:asText(v.targets?.seasonal_irrigation_mm),daily:asText(v.constraints.max_irrigation_mm_per_day),currency:v.budget?.currency??"",cost:asText(v.budget?.max_cost_total),pesticides:v.constraints.forbid_pesticide_classes.join(","),fertilizers:v.constraints.forbid_fertilizer_types.join(","),approval:v.constraints.manual_approval_required_for.join(","),night:v.constraints.allow_night_irrigation};}
function editable(v:Form):Editable{
 if(keys.some(k=>!["low","medium","high"].includes(v.priorities[k])))throw Error("请明确选择五项经营优先级");
 const cost=scalar(v.cost),currency=v.currency.trim().toUpperCase();
 if((cost!==null||currency)&&!/^[A-Z]{3}$/.test(currency))throw Error("预算必须指定三位币种代码");
 return {goal_profile:v.priorities as Editable["goal_profile"],targets:{yield_kg_per_ha:scalar(v.yieldTarget),seasonal_irrigation_mm:scalar(v.irrigation)},constraints:{max_irrigation_mm_per_day:scalar(v.daily),forbid_pesticide_classes:list(v.pesticides),forbid_fertilizer_types:list(v.fertilizers),manual_approval_required_for:list(v.approval),allow_night_irrigation:v.night},budget:currency?{currency,max_cost_total:cost}:null};
}
class ReadError extends Error{constructor(message:string,readonly status:number,readonly unknownWrite:boolean){super(message);}}
export default function ManagerDecisionWorkbenchV1({sessionKey,transport}:{sessionKey:string;transport:ManagerTransport}){return <LandSelection key={sessionKey} transport={transport}/>;}
function LandSelection({transport}:{transport:ManagerTransport}){
 const [lands,setLands]=React.useState<ManagedField[]|null>(null),[field,setField]=React.useState(""),[error,setError]=React.useState("");
 const alive=React.useRef(true);
 const load=async()=>{setLands(null);setField("");setError("");try{const x=await managerApi(transport).lands();if(!Array.isArray(x.fields)||x.fields.some(f=>!id(f.field_id))||new Set(x.fields.map(f=>f.field_id)).size!==x.fields.length)throw Error("土地清单不符");if(alive.current){setLands(x.fields);if(x.fields.length===1)setField(x.fields[0].field_id);}}catch{if(alive.current)setError("无法核验已授权土地，请重新登录或重新读取。");}};
 React.useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;};},[]);
 return <><section className="customerFilterRow"><label>已授权土地<select aria-label="已授权土地" value={field} onChange={e=>setField(e.target.value)} disabled={!lands}><option value="">请选择土地</option>{lands?.map(f=><option key={f.field_id} value={f.field_id}>{f.name} · {f.field_id}</option>)}</select></label><button type="button" className="customerButton" onClick={()=>void load()}>重新核验土地清单</button>{error&&<p role="alert">{error}</p>}</section>{field&&lands?.some(f=>f.field_id===field)&&<Workbench key={field} field={field} transport={transport}/>}</>;
}
function Workbench({transport,field}:{transport:ManagerTransport;field:string}){
 const root="/api/v1/manager/fields/"+part(field);
 const [inputs,setInputs]=React.useState<Inputs|null>(null),[form,setForm]=React.useState<Form>(empty),[current,setCurrent]=React.useState<Program|null>(null),[history,setHistory]=React.useState<Program|null>(null),[basis,setBasis]=React.useState<Basis|null>(null),[basisId,setBasisId]=React.useState(""),[error,setError]=React.useState(""),[busy,setBusy]=React.useState(false),[unknown,setUnknown]=React.useState(false);
 const [showReview,setShowReview]=React.useState(false),[selectedReview,setSelectedReview]=React.useState<Review|null>(null),[newSeason,setNewSeason]=React.useState(false),[seasonId,setSeasonId]=React.useState(''),[chosenCrop,setChosenCrop]=React.useState('');
 const lock=React.useRef(false),alive=React.useRef(true);
 React.useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 async function call<T>(method:string,path:string,body?:unknown):Promise<T>{
  const write=method!=="GET";
  let response:Response;try{response=await transport(root+path,{method,cache:"no-store",redirect:"error",headers:{accept:"application/json",...(write?{"content-type":"application/json"}:{})},...(write?{body:JSON.stringify(body)}:{})});}catch{throw new ReadError("通信中断",0,write);}
  let x:any;try{x=await response.json();}catch{throw new ReadError("回执无法解析",response.status,write);}
  if(!response.ok||x?.ok!==true)throw new ReadError(String(x?.error??"请求未完成"),response.status,write&&response.status>=500);
  if(x.test_only!==true||x.production_eligible!==false||x.action_authority!==false)throw new ReadError("服务端资格边界不符",409,write);
  return x.item as T;
 }
 const clear=()=>{setInputs(null);setCurrent(null);setHistory(null);setBasis(null);setForm(empty());setSelectedReview(null);setShowReview(false);setNewSeason(false);setSeasonId('');setChosenCrop('');};
 const run=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError("");try{await fn();}catch(e){if(alive.current){if(e instanceof ReadError){if(e.status===401||e.status===403)clear();if(e.unknownWrite)setUnknown(true);setError(e.unknownWrite?"写入结果不确定。请回读服务端记录，不要重复提交。":e.status===409?"版本或业务约束冲突："+e.message:e.message);}else setError(e instanceof Error?e.message:"未知错误");}}finally{lock.current=false;if(alive.current)setBusy(false);}};
 const load=async()=>{const x=await call<Inputs>("GET","/programs");if(x.field_id!==field||!Array.isArray(x.seasons)||!Array.isArray(x.programs)||x.programs.some(p=>p.payload.field_id!==field))throw Error("田块范围不符");if(alive.current)setInputs(x);return x;};
 const accept=(p:Program)=>{if(p.payload.field_id!==field||!id(p.fact_id)||!id(p.payload.program_id))throw Error("Program回执范围不符");if(alive.current){setCurrent(p);setForm(formOf(p));setHistory(null);setBasis(null);setSelectedReview(null);setNewSeason(false);setSeasonId('');setChosenCrop('');}};
 const open=async(program:string)=>accept(await call<Program>("GET","/programs/"+part(program)));
 const patch=(k:keyof Form,value:Form[keyof Form])=>setForm(v=>({...v,[k]:value}));
 const textInput=(label:string,k:keyof Form,type="text")=><label>{label}<input aria-label={label} type={type} value={String(form[k])} onChange={e=>patch(k,e.target.value)} disabled={busy}/></label>;
 const button=(label:string,fn:()=>Promise<void>,disabled=false)=><button className="customerButton" type="button" onClick={()=>void run(fn)} disabled={busy||disabled}>{label}</button>;
 React.useEffect(()=>{void run(async()=>{await load();});},[]);
 return <ProductPageShell surface="customer" ariaLabel="农场经理决策工作台" top={<ProductPageHeader eyebrow="GEOX · TEST_ONLY" title="农场经理决策工作台" lead="设定经营目标、约束与预算，保存可回读的决策时点依据。" nonclaim="不生成行动建议、不批准作业、不执行设备。"/>}>
 <ProductSectionCard title="作物选择（种植前）">
  <p>经营目标：提高利润。先核对候选作物的科学适用性、资料及缺口，再选择经营方案。未取得实际价格、产量及成本时不排名；科学评价不是经营利润预测。</p>
  <button className="customerButton" type="button" disabled={busy} onClick={()=>setShowReview(v=>!v)}>{showReview?"收起作物选择":"打开作物选择"}</button>
  {showReview&&<ManagerWorkspaceV1 key={field} sessionKey={field} language="zh" transport={transport} cropSelectionField={field} onCropReview={r=>{setSelectedReview(r);setNewSeason(false);setSeasonId('');setChosenCrop('');setCurrent(null);setHistory(null);setBasis(null);setForm(empty());setShowReview(false);}}/>}
  {selectedReview&&<><p>已选择问题：{selectedReview.review_id} · {selectedReview.intent.crop_codes.join("、")} · {selectedReview.intent.target_start_date} – {selectedReview.intent.target_end_date}</p><p>此选择只关联经营问题；不代表科学资格或已决定种植。可以选择同作物同日期的已有季，或明确登记新的计划季。</p><button className="customerButton" type="button" disabled={busy} onClick={()=>{setSelectedReview(null);setNewSeason(false);setSeasonId('');setChosenCrop('');}}>取消关联作物问题</button></>}
 </ProductSectionCard>
 <ProductSectionCard title="经营计划">
  {button("重新读取计划及作物季",async()=>{await load();})}
  {inputs&&<><p>田块：{field}</p><label>已有经营计划<select aria-label="已有经营计划" value={current?.payload.program_id??""} disabled={busy} onChange={e=>{const v=e.target.value;if(v)void run(()=>open(v));else{setCurrent(null);setForm(empty());setHistory(null);setBasis(null);}}}><option value="">新建草稿</option>{inputs.programs.map(p=><option key={p.payload.program_id} value={p.payload.program_id}>{p.payload.name??p.payload.program_id} · {p.payload.status}</option>)}</select></label>
  <label>计划名称<input aria-label="计划名称" value={form.name} onChange={e=>patch("name",e.target.value)} disabled={busy||!!current}/></label>
  {selectedReview&&!current&&<><label><input type="checkbox" aria-label="登记新计划作物季" checked={newSeason} disabled={busy} onChange={e=>{setNewSeason(e.target.checked);patch("season","");}}/>登记新计划作物季（仅 PLANNED，不代表已经种植）</label>{newSeason&&<><label>计划作物季标识<input aria-label="计划作物季标识" value={seasonId} disabled={busy} onChange={e=>setSeasonId(e.target.value)}/></label><label>选定候选作物<select aria-label="选定候选作物" value={chosenCrop} disabled={busy} onChange={e=>setChosenCrop(e.target.value)}><option value="">请选择</option>{selectedReview.intent.crop_codes.map(code=><option key={code} value={code}>{code}</option>)}</select></label><p>计划日期：{selectedReview.intent.target_start_date} – {selectedReview.intent.target_end_date}；需独立登记权限。</p></>}</>}
  <label>实际作物季<select aria-label="实际作物季" value={form.season} onChange={e=>patch("season",e.target.value)} disabled={busy||!!current||newSeason}><option value="">选择现有作物季</option>{inputs.seasons.filter(s=>!selectedReview||selectedReview.intent.crop_codes.includes(s.crop?.toUpperCase()==="MAIZE"?"CORN":s.crop?.toUpperCase())).map(s=><option key={s.season_id} value={s.season_id}>{s.season_id} · {s.crop||"作物未知"}</option>)}</select></label>
  {!inputs.seasons.length&&<p>当前无已登记作物季。可先创建、评价及补充作物选择问题；确定方案后可在具备独立登记权限时新建计划季。</p>}
  <h3>经营优先级</h3>{keys.map(k=><label key={k}>{labels[k]}<select aria-label={labels[k]} value={form.priorities[k]} disabled={busy} onChange={e=>setForm(v=>({...v,priorities:{...v.priorities,[k]:e.target.value}}))}><option value="">未选择</option><option value="low">低</option><option value="medium">中</option><option value="high">高</option></select></label>)}
  <h3>量化目标、预算及约束</h3><p>空值为未知；0 是明确的零值。优先级不是数值优化权重。</p>
  {textInput("目标产量 kg/ha","yieldTarget","number")}{textInput("季节灌溉目标 mm","irrigation","number")}{textInput("每日灌溉上限 mm","daily","number")}{textInput("预算币种（如 USD）","currency")}{textInput("预算总上限","cost","number")}{textInput("禁止农药类别（逗号分隔）","pesticides")}{textInput("禁止肥料类别（逗号分隔）","fertilizers")}{textInput("须人工审批动作（逗号分隔）","approval")}
  <label><input type="checkbox" checked={form.night} disabled={busy} onChange={e=>patch("night",e.target.checked)}/>允许夜间灌溉（声明约束，不代表执行授权）</label>
  {!current?button("创建草稿",async()=>{const s=newSeason?{season_id:seasonId,crop:chosenCrop}:inputs.seasons.find(x=>x.season_id===form.season);if(!s?.crop||!id(s.season_id)||!form.name.trim()||(newSeason&&!selectedReview?.intent.crop_codes.includes(s.crop)))throw Error("请选择有效作物季及作物，并填写名称");const p=await call<Program>("POST","/programs",{...editable(form),request_id:crypto.randomUUID(),season_id:s.season_id,crop_code:s.crop,name:form.name.trim(),...(selectedReview?{crop_review_id:selectedReview.review_id}:{}),...(newSeason?{create_planned_season:true}:{})});setNewSeason(false);setSeasonId("");setChosenCrop("");accept(p);await load();},unknown||(!inputs.seasons.length&&!newSeason)):button("保存新版本",async()=>{const p=await call<Program>("PUT","/programs/"+part(current.payload.program_id),{...editable(form),expected_fact_id:current.fact_id});accept(p);await load();},unknown||current.payload.status!=="DRAFT")}
  {current&&<div><p>当前版本：{current.fact_id}</p><p>时间：{current.occurred_at}</p><p>编辑者：{current.payload.revision?.edited_by??"未知"}</p>{current.payload.crop_selection&&<p>作物选择问题：{current.payload.crop_selection.review_id} · {current.payload.crop_selection.selected_crop_code}（经理声明，仅追溯）</p>}{button("重新读取当前版本",()=>open(current.payload.program_id))}{current.payload.revision?.previous_fact_id&&button("回读上一版本",async()=>{const p=await call<Program>("GET","/programs/"+part(current.payload.program_id)+"/versions/"+part(current.payload.revision!.previous_fact_id!));if(p.fact_id!==current.payload.revision!.previous_fact_id)throw Error("历史版本不符");if(alive.current)setHistory(p);})}</div>}
  {history&&<details open><summary>上一版本 {history.fact_id}</summary><pre>{JSON.stringify({goals:history.payload.goal_profile,targets:history.payload.targets,budget:history.payload.budget,constraints:history.payload.constraints},null,2)}</pre></details>}
  </>}
 </ProductSectionCard>
 <ProductSectionCard title="决策时点依据">
  <p>保存当前已持久化计划版本的精确快照。科学证据未绑定时必须保持 PARTIAL。来源权限在每次读取时重新核验；读取失败不保留上次显示的依据。</p>
  {button("保存决策依据",async()=>{if(!current)return;setBasis(null);const x=await call<Basis>("POST","/decision-bases",{program_id:current.payload.program_id,program_fact_id:current.fact_id,request_id:crypto.randomUUID()});if(x.basis.program_fact_id!==current.fact_id||x.snapshot.scope.field_id!==field)throw Error("决策依据不符");if(alive.current){setBasisId(x.fact_id);setBasis(x);}},!current||unknown)}
  <label>已保存依据 ID<input aria-label="已保存依据 ID" value={basisId} onChange={e=>{setBasis(null);setBasisId(e.target.value);}} disabled={busy}/></label>{button("精确回读",async()=>{setBasis(null);const x=await call<Basis>("GET","/decision-bases/"+part(basisId));if(x.fact_id!==basisId||x.snapshot.scope.field_id!==field)throw Error("依据身份不符");if(alive.current)setBasis(x);},!basisId)}
  {basis&&<><p>状态：{basis.basis.status} · {basis.basis.decision_time}</p><p>证据截止：{basis.basis.evidence_cutoff}</p><p>计划版本：{basis.basis.program_fact_id}</p><p>缺失来源：{basis.basis.missing_sources.join("、")||"无"}</p><p>新鲜度：{basis.basis.freshness}；不确定性：{basis.basis.uncertainty}</p>{basis.basis.source_trace&&<section aria-label="精确来源引用"><h3>精确来源引用（仅追溯）</h3><p>以下为原生对象身份及历史依据，不代表当前根区观测、科学资格或行动建议。</p>{basis.basis.source_trace.mcft&&<><p>MCFT 模型状态 · 作物季 {basis.basis.source_trace.mcft.scope.season_id} · 区域 {basis.basis.source_trace.mcft.scope.zone_id}</p><p>状态 {basis.basis.source_trace.mcft.state_record.object_ref} · {basis.basis.source_trace.mcft.state_record.logical_time}</p><p>预测 {basis.basis.source_trace.mcft.forecast_record.object_ref} · {basis.basis.source_trace.mcft.forecast_record.logical_time}</p></>}{basis.basis.source_trace.adr&&<><p>ADR 历史适用性评价 · {basis.basis.source_trace.adr.review_id} · {basis.basis.source_trace.adr.recorded_at}</p><p>原生评价引用数：{basis.basis.source_trace.adr.assessment_refs.length}；未证明适用于本决策动作。</p></>}<details><summary>对象 hash 与时点</summary><pre>{JSON.stringify(basis.basis.source_trace,null,2)}</pre></details></section>}<details><summary>精确声明及来源</summary><pre>{JSON.stringify(basis.snapshot.assertions,null,2)}</pre></details></>}
 </ProductSectionCard>
 {busy&&<p role="status">等待服务端回执，勿重复操作。</p>}{error&&<p role="alert">{error}</p>}{unknown&&<p role="alert">未知写入结果：本会话禁止再次写入，请先核对持久化记录。</p>}
 </ProductPageShell>;
}
