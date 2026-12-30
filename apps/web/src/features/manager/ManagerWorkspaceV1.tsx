import CustomerNativeTwinPanelV1 from './CustomerNativeTwinPanelV1';
import ManagerResearchScenarioPanelV1 from './ManagerResearchScenarioPanelV1';
import type {ManagerResearchResult} from '../../api/managerWorkspaceV1';
import CustomerNativeScenarioPanelV1 from './CustomerNativeScenarioPanelV1';
import type {CustomerNativeTwin} from '../../api/managerWorkspaceV1';
import React from 'react';
import ClimateContextPanelV1 from './ClimateContextPanelV1';
import AdrEvidencePanelV1 from './AdrEvidencePanelV1';
import HistoricalForecastPanelV1 from './HistoricalForecastPanelV1';
import {ProductPageShell,ProductPageHeader,ProductSectionCard} from '../../design-system/product';
import {managerApi,ManagerApiError,parsePolygon,csvBase64,documentRef,type ClimateContext,type ManagerTransport,type ManagedField,type AdrEvidence,type ScientificResult,type HistoricalForecast,type ObservationPage,type Boundary,type SoilDoc,type Review,type Assessment,type Followup} from '../../api/managerWorkspaceV1';
type Language='zh'|'en';
type Props={language:Language;sessionKey:string;transport:ManagerTransport;cropSelectionField?:string;soilOnly?:boolean;soilDraft?:React.MutableRefObject<boolean>;onCropReview?:(review:Review)=>void;onReviewChanged?:()=>void};
// A manager transcription is an original USER assertion artifact, not a laboratory's original file.
// Use the existing P2 CSV contract, versioning, confirmation and server-side validation.
const transcriptionPrefix='经理人工转录（非实验室原件）：';
const soilMethods={
 ph_water:{label:'水浸 pH',unit:'pH',method:'water_1_1'},
 organic_matter:{label:'有机质',unit:'percent_mass',method:'loss_on_ignition'},
 extractable_p:{label:'可提取磷',unit:'mg/kg',method:'Mehlich_3'},
 extractable_k:{label:'可提取钾',unit:'mg/kg',method:'Mehlich_3'}
} as const;
type TranscriptionRow={sample_id:string;sampled_on:string;latitude_deg:string;longitude_deg:string;depth_top_cm:string;depth_bottom_cm:string;analyte:keyof typeof soilMethods|'';value:string};
const blankTranscription=():TranscriptionRow=>({sample_id:'',sampled_on:'',latitude_deg:'',longitude_deg:'',depth_top_cm:'',depth_bottom_cm:'',analyte:'',value:''});
function transcriptionFile(rows:TranscriptionRow[]):File{
 const numeric=/^-?(?:0|[1-9]\d*)(?:\.\d{1,8})?$/;
 if(!rows.length||rows.length>100)throw Error('TRANSCRIPTION_ROW_LIMIT');
 const lines=rows.map(r=>{
  if(!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(r.sample_id)||!/^\d{4}-\d{2}-\d{2}$/.test(r.sampled_on)||!r.analyte||![r.latitude_deg,r.longitude_deg,r.depth_top_cm,r.depth_bottom_cm,r.value].every(v=>numeric.test(v)))throw Error('TRANSCRIPTION_FIELDS_REQUIRED');
  const m=soilMethods[r.analyte];
  return [r.sample_id,r.sampled_on,r.latitude_deg,r.longitude_deg,r.depth_top_cm,r.depth_bottom_cm,r.analyte,r.value,m.unit,m.method].join(',');
 });
 return new File(['sample_id,sampled_on,latitude_deg,longitude_deg,depth_top_cm,depth_bottom_cm,analyte,value,unit,method\n'+lines.join('\n')+'\n'],'manager-transcription.csv',{type:'text/csv'});
}
const economicsCrops=['CORN','SOYBEAN'] as const;
const economicsFields=['marketable_yield_t_per_ha','sale_price_per_t','variable_cost_per_ha'] as const;
type EconomicField=typeof economicsFields[number];
type EconomicDraft={value:string;source_ref:string;source_date:string};
type ProductBasis='FRESH_MASS'|'DRY_MASS'|'MARKETABLE_PRODUCT_MASS';
const emptyEconomic=():EconomicDraft=>({value:'',source_ref:'',source_date:''});
const parseEconomic=(v:EconomicDraft)=>{
 if(!v.value.trim()&&!v.source_ref.trim()&&!v.source_date)return null;
 if(!v.value.trim()||!v.source_ref.trim()||!v.source_date||!Number.isFinite(Number(v.value))||Number(v.value)<0)throw Error('CROP_ECONOMICS_SOURCE_REQUIRED');
 return {value:Number(v.value),source_ref:v.source_ref.trim(),source_date:v.source_date};
};
// Explicit composition only. sessionKey MUST change at logout, principal or tenant
// change. No legacy AuthProvider, fake session or default route registration.
export default function ManagerWorkspaceV1(props:Props){return <Workspace key={props.sessionKey} {...props}/>;}
function Workspace({language,transport,cropSelectionField,soilOnly,soilDraft,onCropReview,onReviewChanged}:Props){
 const tr=(zh:string,en:string)=>language==='zh'?zh:en;
 const api=React.useMemo(()=>managerApi(transport),[transport]);
 const [lands,setLands]=React.useState<ManagedField[]|null>(null);
 const [tab,setTab]=React.useState<'land'|'soil'|'questions'|'history'>(soilOnly?'soil':cropSelectionField?'questions':'land');
 const [fieldInput,setFieldInput]=React.useState(''),[name,setName]=React.useState(''),[area,setArea]=React.useState('');
 const [field,setField]=React.useState(''),[boundary,setBoundary]=React.useState<Boundary|null>(null),[polygon,setPolygon]=React.useState('');
 const [docs,setDocs]=React.useState<SoilDoc[]>([]),[reviews,setReviews]=React.useState<Review[]>([]),[more,setMore]=React.useState(false);
 const [docId,setDocId]=React.useState(''),[source,setSource]=React.useState(''),[file,setFile]=React.useState<File|null>(null);
 const [manualMode,setManualMode]=React.useState(false),[manualRows,setManualRows]=React.useState<TranscriptionRow[]>([blankTranscription()]),[manualConfirmed,setManualConfirmed]=React.useState(false);
 const changeManual=(i:number,k:keyof TranscriptionRow,v:string)=>{setManualRows(old=>old.map((r,j)=>j===i?{...r,[k]:v}:r));setManualConfirmed(false);};
 const resetManual=()=>{setManualMode(false);setManualRows([blankTranscription()]);setManualConfirmed(false);};
 const [docsRead,setDocsRead]=React.useState(false),[soilUncertain,setSoilUncertain]=React.useState(false),[fileKey,setFileKey]=React.useState(0);
 const [selected,setSelected]=React.useState<string[]>([]),[reviewId,setReviewId]=React.useState(''),[start,setStart]=React.useState(''),[end,setEnd]=React.useState('');
 const [economicEnabled,setEconomicEnabled]=React.useState(false),[economicCurrency,setEconomicCurrency]=React.useState(''),[economicBasis,setEconomicBasis]=React.useState<Record<string,ProductBasis|''>>({}),[economicDraft,setEconomicDraft]=React.useState<Record<string,EconomicDraft>>({});
 const economics=()=>{
  if(!cropSelectionField||!economicEnabled)return {};
  const currency=economicCurrency.trim().toUpperCase();
  if(!/^[A-Z]{3}$/.test(currency))throw Error('CROP_ECONOMICS_CURRENCY_REQUIRED');
  return {economics:{currency,candidates:economicsCrops.map(crop_code=>{
   const product_basis=economicBasis[crop_code];
   if(!product_basis)throw Error('CROP_ECONOMICS_PRODUCT_BASIS_REQUIRED');
   return {crop_code,product_basis,marketable_yield_t_per_ha:parseEconomic(economicDraft[crop_code+':marketable_yield_t_per_ha']??emptyEconomic()),sale_price_per_t:parseEconomic(economicDraft[crop_code+':sale_price_per_t']??emptyEconomic()),variable_cost_per_ha:parseEconomic(economicDraft[crop_code+':variable_cost_per_ha']??emptyEconomic())};
  })}};
 };
 const editEconomic=(key:string,k:keyof EconomicDraft,v:string)=>setEconomicDraft(old=>({...old,[key]:{...(old[key]??emptyEconomic()),[k]:v}}));
 const [review,setReview]=React.useState(''),[assessment,setAssessment]=React.useState<Assessment|null>(null),[followups,setFollowups]=React.useState<Followup[]>([]),[followupId,setFollowupId]=React.useState(''),[successor,setSuccessor]=React.useState('');
 const [climate,setClimate]=React.useState<ClimateContext|null>(null);
 const [evidence,setEvidence]=React.useState<AdrEvidence|null>(null);
 const [scientific,setScientific]=React.useState<ScientificResult|null>(null),[observations,setObservations]=React.useState<ObservationPage|null>(null);
 const [research,setResearch]=React.useState<ManagerResearchResult|null>(null);
 const [nativeTwin,setNativeTwin]=React.useState<CustomerNativeTwin|null>(null);
 const [forecast,setForecast]=React.useState<HistoricalForecast|null>(null),[forecastRun,setForecastRun]=React.useState('');
 React.useLayoutEffect(()=>{
  if(!soilOnly||!soilDraft)return;
  soilDraft.current=manualMode||!!file;
  return()=>{soilDraft.current=false;};
 },[soilOnly,soilDraft,manualMode,file]);
 const [busy,setBusy]=React.useState(false),[notice,setNotice]=React.useState(''),[error,setError]=React.useState(''),[detail,setDetail]=React.useState('');
 const locked=React.useRef(false),alive=React.useRef(true);
 React.useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const status=(s:string):string=>{
  const labels:Record<string,[string,string]>={
   HISTORICAL:['历史版本','Historical revision'],BOUNDARY_CHANGED_REVIEW_REQUIRED:['边界已变更，需重新核对','Boundary changed; review required'],MANAGER_CONFIRMED_ASSERTION:['经理已确认资料（非科学认证）','Manager-confirmed assertion (not scientific qualification)'],PENDING_CONFIRMATION:['待确认','Awaiting confirmation'],PENDING_NATIVE_ASSESSMENT:['问题已保存，待评价','Question saved; awaiting assessment'],NOT_REQUESTED:['未申请评价','Assessment not requested'],NATIVE_EXECUTION_ACCEPTED:['已受理，原生评价处理中','Accepted; native assessment in progress'],NATIVE_PER_CROP_EVALUATIONS_RECORDED:['双作物原生评价已记录（不代表种植推荐）','Per-crop native evaluations recorded (not a planting recommendation)'],NATIVE_ASSESSMENTS_RECORDED:['已记录原生评价引用，尚未获内容展示资格','Native assessment references recorded; content display not authorized'],NO_RETRIEVED_KNOWLEDGE:['未检索到匹配候选知识','No knowledge candidates retrieved'],NATIVE_RETRIEVAL_RECORDED_CONTEXT_REQUIRED:['已取得原生知识检索回执，缺少土壤上下文，未执行科学适用性评价','Native retrieval recorded; soil context missing; applicability not assessed'],HOLD_RETRIEVAL_CANDIDATE_LIMIT:['知识候选超出本次处理上限','Candidate limit exceeded'],OUTCOME_RECONCILIATION_REQUIRED:['结果需核对，禁止重复提交','Outcome requires reconciliation; do not resubmit'],HOLD_BEFORE_INVOCATION:['评价未启动','Assessment not invoked'],SUCCESSOR_CONTEXT_LINKED:['补充资料已关联','Supplemental evidence linked']
  };const pair=labels[s];return pair?tr(pair[0],pair[1]):tr('状态待核对','Status requires verification');
 };
 const scientificLabel=(s:string)=>{
 const l:Record<string,[string,string]>={DIRECTLY_APPLICABLE:['直接适用','Directly applicable'],APPLICABLE_WITH_GOVERNED_TRANSFORM:['需要已治理转换','Governed transformation required'],CALIBRATION_REQUIRED:['需要校准','Calibration required'],BOUNDED_EXTRAPOLATION:['有界外推','Bounded extrapolation'],UNRESOLVED:['适用性未确定','Applicability unresolved'],CONFLICT:['存在条件冲突','Conflicting conditions'],NOT_RELEVANT:['不相关','Not relevant'],QUALIFIED:['科学用途已具资格','Scientific use qualified'],UNQUALIFIED:['科学用途未具资格','Scientific use unqualified'],PROHIBITED:['禁止科学使用','Scientific use prohibited'],REVOKED:['资格已撤销','Qualification revoked'],MATERIAL:['与问题相关','Material to question'],ALLOWED:['允许原生运行用途','Native runtime use allowed'],CONDITIONAL:['有条件使用','Conditional use'],BLOCKED:['使用受阻','Use blocked'],MATCH:['匹配','Match'],MISMATCH:['不匹配','Mismatch'],UNKNOWN:['未知','Unknown'],AMBIGUOUS:['有歧义','Ambiguous'],TRANSFORMABLE:['可转换','Transformable'],INVALID:['无效','Invalid']};
 const pair=l[s];return pair?tr(pair[0],pair[1]):tr('待核对','Requires verification');
 };
 const run=async(fn:()=>Promise<void>)=>{
  if(locked.current)return;locked.current=true;setBusy(true);setError('');setDetail('');setNotice('');
  try{await fn();}catch(e){if(!alive.current)return;const x=e instanceof ManagerApiError?e:null;if(x?.status===401){setLands(null);clearField();setField('');}setError(x?.unknownWrite?tr('提交结果不确定。请重新读取服务端记录，勿重复提交。','Write outcome unknown. Read server records before any resubmission.'):x?.status===401?tr('正式登录已失效，请重新登录。','Formal session expired; sign in again.'):x?.status===403?tr('当前身份缺少该操作的独立授权。','This operation requires an independent grant.'):x?.status===409?tr('资料或版本冲突，请重新读取后核对。','Evidence or version conflict; reload and verify.'):tr('操作未完成，请检查服务端状态。','Operation incomplete; inspect server state.'));setDetail(x?.code??(e instanceof Error?e.message:'UNKNOWN'));}
  finally{locked.current=false;if(alive.current)setBusy(false);}
 };
 const clearField=()=>{setResearch(null);setNativeTwin(null);setClimate(null);setForecast(null);setForecastRun('');setScientific(null);setEvidence(null);setObservations(null);setBoundary(null);setPolygon('');setDocs([]);setDocsRead(false);setReviews([]);setMore(false);setSelected([]);setReview('');setAssessment(null);setFollowups([]);setDocId('');setSource('');setFile(null);resetManual();setReviewId('');setFollowupId('');setSuccessor('');setEconomicEnabled(false);setEconomicCurrency('');setEconomicBasis({});setEconomicDraft({});};
 const loadLands=async()=>{setLands(null);try{const result=await api.lands();if(!alive.current)return;setLands(result.fields);if(field&&!result.fields.some(x=>x.field_id===field)){clearField();setField('');}}catch(e){if(alive.current){clearField();setField('');}throw e;}};
 const openLand=async(id:string)=>{clearField();setField('');const b=await api.boundary(id);if(alive.current){setField(b.field_id);setFieldInput(b.field_id);setBoundary(b);setPolygon(b.geometry?JSON.stringify(b.geometry,null,2):'');}};
 React.useEffect(()=>{void run(async()=>{if(!cropSelectionField){await loadLands();return;}const result=await api.lands();if(!alive.current)return;if(!result.fields.some(x=>x.field_id===cropSelectionField))throw Error('CROP_SELECTION_LAND_NOT_AUTHORIZED');setLands(result.fields);await openLand(cropSelectionField);if(soilOnly)await loadDocs(cropSelectionField);else await loadReviews(cropSelectionField);});},[]); // fresh server read for each sessionKey mount
 const loadBoundary=async(id:string)=>{const b=await api.boundary(id);if(!alive.current)return;setBoundary(b);setPolygon(b.geometry?JSON.stringify(b.geometry,null,2):'');};
 const loadDocs=async(id:string)=>{
  if(soilOnly){setDocsRead(false);setDocs([]);setSelected([]);}
  try{
   const d=await api.documents(id);
   if(d.field_id!==id||!Array.isArray(d.documents)||new Set(d.documents.map(v=>v.document_id+":"+v.revision)).size!==d.documents.length)throw Error("SOIL_INVENTORY_SCOPE_MISMATCH");
   if(alive.current){setDocs(d.documents);setDocsRead(true);setSelected([]);}
   return d.documents;
  }catch(e){if(soilOnly&&alive.current){setDocs([]);setDocsRead(false);onReviewChanged?.();}throw e;}
 };
 const loadReviews=async(id:string)=>{const r=await api.reviews(id);if(!alive.current)return;setReviews(r.reviews);setMore(r.more_history_available);};
 const loadAssessment=async(id:string,r:string)=>{const a=await api.assessment(id,r);if(alive.current)setAssessment(a);};
 // Poll only the selected attempt. Never retry POST on an uncertain outcome.
 React.useEffect(()=>{
  if(!field||!review||assessment?.status!=='NATIVE_EXECUTION_ACCEPTED')return;
  const attempt=assessment.attempt_id;let cancelled=false,timer:ReturnType<typeof setTimeout>;
  const poll=async()=>{
   if(cancelled||!alive.current)return;
   if(locked.current){timer=setTimeout(poll,1000);return;}
   try{
    const next=await api.assessment(field,review);
    if(cancelled||!alive.current)return;
    if(next.attempt_id!==attempt)throw Error('ADR_ASSESSMENT_ATTEMPT_CHANGED');
    setAssessment(next);
    if(next.status==='NATIVE_EXECUTION_ACCEPTED')timer=setTimeout(poll,1000);
   }catch(e){
    if(cancelled||!alive.current)return;
    setAssessment(null);setScientific(null);setEvidence(null);
    setError(language==='zh'?'无法读取评价进度，请重新读取服务端记录，勿重复提交。':'Assessment status unavailable. Read server records before any resubmission.');
    setDetail(e instanceof ManagerApiError?e.code:e instanceof Error?e.message:'UNKNOWN');
   }
  };
  timer=setTimeout(poll,1000);
  return()=>{cancelled=true;clearTimeout(timer);};
 },[api,field,review,assessment?.status,assessment?.attempt_id,language]);
 const eligible=docs.filter(d=>d.current_context_eligible);
 const key=(d:SoilDoc)=>d.document_id+':'+d.revision;
 const current=docs.find(d=>d.document_id===docId&&d.latest_revision);
 const docSelection=eligible.filter(d=>selected.includes(key(d))).map(documentRef);
 const uploadSoil=async()=>{
  if(soilOnly&&(!docsRead||soilUncertain||!boundary?.geometry))throw Error("SOIL_READBACK_REQUIRED");
  if(soilOnly&&docId&&!current)throw Error("SOIL_REVISION_READBACK_REQUIRED");
  if(manualMode&&(!soilOnly||!manualConfirmed||!source.trim()||current&&!current.source_label.startsWith(transcriptionPrefix)))throw Error("TRANSCRIPTION_CONFIRMATION_OR_SOURCE_REQUIRED");
  const sourceLabel=manualMode?transcriptionPrefix+source.trim().replace(/^经理人工转录（非实验室原件）：/,''):source;
  const chosenFile=manualMode?transcriptionFile(manualRows):file,target=soilOnly&&!docId?"soil-"+crypto.randomUUID():docId;
  if(!chosenFile)throw Error("CSV_REQUIRED");
  const body={document_id:target,original_name:chosenFile.name,source_label:sourceLabel,original_base64:await csvBase64(chosenFile),previous_revision:current?.revision??0,previous_original_sha256:current?.original_sha256??null};
  if(!soilOnly){await api.upload(field,body);if(alive.current){setNotice(tr("上传已获回执；须核对提取资料。","Upload acknowledged; verify extracted assertions."));await loadDocs(field);}return;}
  const rawHash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await chosenFile.arrayBuffer())),b=>b.toString(16).padStart(2,"0")).join("");
  setDocId(target);let committed=false;
  try{
   const receipt=await api.upload(field,body);committed=true;
   const rows=await loadDocs(field),saved=rows.find(v=>v.document_id===target&&v.revision===body.previous_revision+1&&v.latest_revision);
   if(!saved||receipt.document_id!==target||receipt.revision!==saved.revision||receipt.original_sha256!==rawHash||saved.original_sha256!==rawHash||saved.candidate_sha256!==receipt.candidate_sha256||saved.upload_fact_id!==receipt.upload_fact_id||saved.source_label!==sourceLabel||saved.original_name!==chosenFile.name||saved.status!=="PENDING_CONFIRMATION"||saved.current_context_eligible!==false)throw Error("SOIL_UPLOAD_READBACK_MISMATCH");
   if(alive.current){setFile(null);setFileKey(k=>k+1);resetManual();setNotice(manualMode?tr("已保存人工录入资料并核对回读；请核对记录后确认。","Transcription saved and read back; verify assertions before confirmation."):tr("已保存报告版本并核对原件；请核对提取记录后确认。","Report revision saved and original checked; verify extracted records before confirmation."));onReviewChanged?.();}
  }catch(e){
   if(alive.current){if(committed||!(e instanceof ManagerApiError)||e.unknownWrite){setSoilUncertain(true);setDocsRead(false);setDocs([]);onReviewChanged?.();throw new ManagerApiError("SOIL_UPLOAD_READBACK_UNCERTAIN",0,true);}if(e.status===409){await loadDocs(field);onReviewChanged?.();}if(!docId)setDocId("");}
   throw e;
  }
 };
 const confirmSoil=async(d:SoilDoc)=>{
  if(soilOnly&&(!docsRead||soilUncertain))throw Error("SOIL_READBACK_REQUIRED");
  let committed=false;
  try{
   const receipt=await api.confirm(field,documentRef(d));committed=true;
   if(!alive.current)return;
   const rows=await loadDocs(field);
   if(soilOnly){
    const saved=rows.find(v=>v.document_id===d.document_id&&v.revision===d.revision&&v.latest_revision);
    if(!saved||!saved.current_context_eligible||saved.status!=="MANAGER_CONFIRMED_ASSERTION"||saved.original_sha256!==d.original_sha256||saved.candidate_sha256!==d.candidate_sha256||receipt.candidate_sha256!==d.candidate_sha256||!receipt.confirmation_fact_id||saved.confirmation_fact_id!==receipt.confirmation_fact_id)throw Error("SOIL_CONFIRM_READBACK_MISMATCH");
   }
   if(alive.current){setNotice(soilOnly?tr("报告确认已完成原生回读；尚非科学评价。","Confirmation read back; not a scientific evaluation."):tr("资料确认已获回执。","Confirmation acknowledged."));onReviewChanged?.();}
  }catch(e){if(soilOnly&&alive.current){if(committed||!(e instanceof ManagerApiError)||e.unknownWrite){setSoilUncertain(true);setDocsRead(false);setDocs([]);onReviewChanged?.();throw new ManagerApiError("SOIL_CONFIRM_READBACK_UNCERTAIN",0,true);}if(e.status===409||e.status===403){setDocsRead(false);setDocs([]);onReviewChanged?.();}}throw e;}
 };
 const guard=(event:React.FormEvent,fn:()=>Promise<void>)=>{event.preventDefault();void run(fn);};
 const button=(zh:string,en:string,fn:()=>Promise<void>,disabled=false)=><button className="customerButton" type="button" disabled={busy||disabled} onClick={()=>void run(fn)}>{tr(zh,en)}</button>;
 const content=<>
  <nav aria-label={tr('经理业务导航','Manager navigation')} className="customerFilterRow">
   {([['land','我的土地','My land'],['soil','需要处理','Needs attention'],['questions','农业问题','Agronomic questions'],['history','历史观测','Historical observations']] as const).filter(([id])=>soilOnly?id==='soil':!cropSelectionField||id==='soil'||id==='questions').map(([id,zh,en])=><button key={id} type="button" className={`customerFilterButton ${tab===id?'isActive':''}`} aria-pressed={tab===id} disabled={busy} onClick={()=>setTab(id)}>{tr(zh,en)}</button>)}
  </nav>
  {busy&&<p role="status">{tr('正在等待服务端回执，请勿重复操作。','Waiting for server receipt. Do not repeat the operation.')}</p>}
  {notice&&<p role="status">{notice}</p>}{error&&<div role="alert"><p>{error}</p><details><summary>{tr('技术诊断','Technical diagnostic')}</summary><code>{detail}</code></details></div>}
  {cropSelectionField?<details><summary>田块技术记录</summary><p>{tr('当前田块','Current field')}: {field||tr('未选择','None')}</p></details>:<p>{tr('当前田块','Current field')}: {field||tr('未选择','None')}</p>}
  {tab==='land'&&<ProductSectionCard title={tr('登记或打开田块','Register or open land')} subtitle={tr('登记后须取得独立田块访问授权。','Registration does not issue subsequent land access grants.')}>
   {button('刷新我的土地','Refresh my land',loadLands)}
   {lands!==null&&lands.length===0&&<p>{tr('当前没有已授权田块。登记后须由目录权威授予访问。','No currently authorized fields. Registration requires a separate directory grant.')}</p>}
   {lands?.map(l=><article key={l.field_id}><h3>{l.name}</h3><p>{l.field_id}{l.area_ha!==null?' · '+l.area_ha+' ha':''}</p>{button('打开土地档案','Open land record',()=>openLand(l.field_id))}</article>)}
   <fieldset disabled={busy}><form onSubmit={e=>guard(e,async()=>{
    await api.create({field_id:fieldInput,name,...(area?{area_ha:Number(area)}:{})});if(alive.current){clearField();setField('');setLands(null);setNotice(tr('登记已获服务端回执，等待独立田块授权。','Registration acknowledged; independent land access grant required.'));}
   })}><label>{tr('田块标识','Field ID')} <input required value={fieldInput} onChange={e=>setFieldInput(e.target.value)}/></label><label>{tr('名称','Name')} <input required value={name} onChange={e=>setName(e.target.value)}/></label><label>{tr('面积（公顷，可选）','Area (ha, optional)')} <input type="number" min="0.000001" max="1000000" step="any" value={area} onChange={e=>setArea(e.target.value)}/></label><button type="submit" className="customerButton">{tr('登记土地','Register land')}</button></form>
   {button('打开已授权田块','Open authorized field',()=>openLand(fieldInput),!fieldInput)}
   </fieldset>
   {field&&boundary&&<form onSubmit={e=>guard(e,async()=>{const shape=parsePolygon(polygon);setResearch(null);await api.updateBoundary(field,shape,boundary.field_updated_ts_ms);if(!alive.current)return;setNotice(tr('边界更新已获服务端回执。','Boundary update acknowledged.'));setDocs([]);setSelected([]);await loadBoundary(field);})}><fieldset disabled={busy}><p>{boundary.geometry?tr('已有确认边界','Confirmed boundary exists'):tr('尚无边界','No boundary yet')}</p><label>{tr('导入 WGS84 Polygon GeoJSON（经度、纬度）','Import WGS84 Polygon GeoJSON (longitude, latitude)')} <textarea rows={8} required value={polygon} onChange={e=>setPolygon(e.target.value)}/></label><button type="submit" className="customerButton">{tr('确认边界','Confirm boundary')}</button></fieldset></form>}
  </ProductSectionCard>}
  {tab==='soil'&&<ProductSectionCard title={tr('土壤检测资料','Soil test documents')} subtitle={soilOnly?tr('上传原始 CSV，或人工转录已有检测记录。两者分别标记来源，保存后均需确认。','Upload original CSV or transcribe existing test results. Sources are distinguished and both require confirmation.'):tr('先读取原生记录，再上传或确认指定版本。仅接受原始 CSV。','Read native records, then upload or confirm exact revisions. Original CSV only.')}>
   {button('读取资料','Read documents',async()=>{await loadDocs(field);if(soilOnly)onReviewChanged?.();},!field)}
   {soilOnly&&<section aria-label="土壤报告清单状态"><p>{!docsRead?tr("当前资料尚未核对或不可读取。","Evidence not verified or unavailable."):tr("当前有效确认报告：","Current confirmed reports: ")+eligible.length+tr("；待确认：","; pending: ")+docs.filter(d=>d.latest_revision&&d.status==="PENDING_CONFIRMATION").length+tr("；历史版本：","; historical: ")+docs.filter(d=>!d.latest_revision).length}</p>{soilUncertain&&<p role="alert">{tr("提交或回读未确认，本次资料工作台不再写入。请重新读取原生记录，确认后重新打开资料页。","Write or readback uncertain. No more writes in this workspace. Read native records before reopening.")}</p>}{docsRead&&docs.length===0&&<p>{tr("未登记土壤报告。","No registered soil reports.")}</p>}</section>}
   <form onSubmit={e=>guard(e,uploadSoil)}><fieldset disabled={busy||!field||!!soilOnly&&(!docsRead||soilUncertain||!boundary?.geometry)}>{soilOnly?<label>{tr('报告用途','Report revision')}<select aria-label={tr('报告用途','Report revision')} value={docId} onChange={e=>{setDocId(e.target.value);const previous=docs.find(d=>d.latest_revision&&d.document_id===e.target.value);setSource(previous?.source_label??'');setFile(null);setFileKey(k=>k+1);resetManual();}}><option value="">{tr('新增报告（系统自动编号）','New report (automatic ID)')}</option>{docId&&!docs.some(d=>d.document_id===docId)&&<option value={docId}>{tr('待核对的上传记录','Pending upload readback')}</option>}{docs.filter(d=>d.latest_revision).map(d=><option key={d.document_id} value={d.document_id}>{d.original_name} · {tr('更正版本','Correct revision')} {d.revision}</option>)}</select></label>:<label>{tr('资料标识','Document ID')} <input required value={docId} onChange={e=>setDocId(e.target.value)}/></label>}<label>{tr('来源说明','Source description')} <input required maxLength={manualMode?170:200} value={source} onChange={e=>{setSource(e.target.value);setManualConfirmed(false);}}/></label>{soilOnly&&(!current||current.source_label.startsWith(transcriptionPrefix))&&<div><button type="button" className="customerButton" aria-pressed={!manualMode} onClick={()=>{resetManual();setFile(null);setFileKey(k=>k+1);}}>{tr('上传原始 CSV','Upload original CSV')}</button><button type="button" className="customerButton" aria-pressed={manualMode} onClick={()=>{setManualMode(true);setFile(null);setManualConfirmed(false);if(source.startsWith(transcriptionPrefix))setSource(source.slice(transcriptionPrefix.length));}}>{tr('人工录入检测资料','Transcribe test results')}</button></div>}
   {manualMode?<section aria-label={tr('人工录入检测资料','Transcribe test results')}><p>{tr('仅转录已取得的检测记录。请输入报告编号或可追溯来源；不要猜测采样点、日期、深度、指标方法或数值。系统保存人工转录 CSV，不冒充实验室原件。','Transcribe only existing test results. Enter the report reference or traceable source; do not guess location, date, depth, method or values. The generated CSV is a user transcription, not a laboratory original.')}</p>{manualRows.map((r,i)=><fieldset key={i}><legend>{tr('检测记录','Test record')} {i+1}</legend><label>{tr('样本编号','Sample ID')}<input required value={r.sample_id} maxLength={64} onChange={e=>changeManual(i,'sample_id',e.target.value)}/></label><label>{tr('采样日期','Sampling date')}<input required type="date" value={r.sampled_on} onChange={e=>changeManual(i,'sampled_on',e.target.value)}/></label><label>{tr('纬度（WGS84）','Latitude (WGS84)')}<input required inputMode="decimal" value={r.latitude_deg} onChange={e=>changeManual(i,'latitude_deg',e.target.value)}/></label><label>{tr('经度（WGS84）','Longitude (WGS84)')}<input required inputMode="decimal" value={r.longitude_deg} onChange={e=>changeManual(i,'longitude_deg',e.target.value)}/></label><label>{tr('深度起点 cm','Top depth cm')}<input required inputMode="decimal" value={r.depth_top_cm} onChange={e=>changeManual(i,'depth_top_cm',e.target.value)}/></label><label>{tr('深度终点 cm','Bottom depth cm')}<input required inputMode="decimal" value={r.depth_bottom_cm} onChange={e=>changeManual(i,'depth_bottom_cm',e.target.value)}/></label><label>{tr('指标、单位与检测方法','Analyte, unit and method')}<select aria-label={tr('指标、单位与检测方法','Analyte, unit and method')} required value={r.analyte} onChange={e=>changeManual(i,'analyte',e.target.value)}><option value="">{tr('按实际报告选择','Select actual report method')}</option>{Object.entries(soilMethods).map(([code,m])=><option key={code} value={code}>{m.label} · {m.unit} · {m.method}</option>)}</select></label><label>{tr('实测记录数值','Recorded value')}<input required inputMode="decimal" value={r.value} onChange={e=>changeManual(i,'value',e.target.value)}/></label><button type="button" className="customerButton" disabled={manualRows.length===1} onClick={()=>{setManualRows(old=>old.filter((_,j)=>j!==i));setManualConfirmed(false);}}>{tr('移除本行','Remove row')}</button></fieldset>)}<button type="button" className="customerButton" disabled={manualRows.length>=100} onClick={()=>{setManualRows(old=>[...old,blankTranscription()]);setManualConfirmed(false);}}>{tr('增加检测记录','Add record')}</button><label><input type="checkbox" checked={manualConfirmed} onChange={e=>setManualConfirmed(e.target.checked)}/>{tr('已按真实来源核对数值、单位、方法及采样信息','Checked values, units, methods and sampling against the real source')}</label><button type="submit" className="customerButton" disabled={!manualConfirmed}>{tr('保存人工录入资料','Save transcription')}</button></section>:<><label>CSV <input aria-label="CSV" key={fileKey} type="file" accept=".csv,text/csv" required onChange={e=>setFile(e.target.files?.[0]??null)}/></label><button type="submit" className="customerButton">{tr('上传原始资料','Upload original')}</button></>}</fieldset></form>
   {docs.map(d=><article aria-label={soilOnly?tr('土壤报告版本','Soil report revision'):undefined} key={key(d)}><h3>{d.original_name} · {tr('版本','Revision')} {d.revision}</h3><p>{d.source_label} · {status(d.status)}</p>{soilOnly&&<><p>{d.current_context_eligible?tr('可用于当前报告关联；不代表科学认证。','Eligible for current report association; not scientific qualification.'):tr('不能作为当前有效报告关联。','Not eligible for current report association.')}</p><p>{tr('样本记录','Sample records')}：{d.candidates.length} · {tr('上传时间','Uploaded')}：{d.uploaded_at??tr('待核对','Unknown')}{d.confirmed_at?' · '+tr('确认时间','Confirmed')+'：'+d.confirmed_at:''}</p><details><summary>{tr('来源与版本追溯','Source and revision trace')}</summary><p>SHA-256: {d.original_sha256}</p><p>{tr('前一原件','Previous original')}: {d.previous_original_sha256??tr('无或未知','None or unknown')}</p><p>{tr('边界摘要','Boundary digest')}: {d.boundary_sha256??tr('待核对','Unknown')}</p></details></>}<div style={{overflowX:'auto'}}><table><thead><tr>{[tr('样本','Sample'),tr('日期','Date'),tr('坐标','Point'),tr('深度 cm','Depth cm'),tr('指标','Analyte'),tr('数值','Value'),tr('单位','Unit'),tr('方法','Method')].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{d.candidates.map(row=><tr key={row.row_number}><td>{row.sample_id}</td><td>{row.sampled_on}</td><td>{row.longitude_deg}, {row.latitude_deg}</td><td>{row.depth_top_cm}–{row.depth_bottom_cm}</td><td>{row.analyte}</td><td>{row.value}</td><td>{row.unit}</td><td>{row.method}</td></tr>)}</tbody></table></div>
    {d.latest_revision&&d.status==='PENDING_CONFIRMATION'&&button('确认报告记录（不是科学认证）','Confirm report assertions (not scientific qualification)',()=>confirmSoil(d),!!soilOnly&&(!docsRead||soilUncertain))}
   </article>)}
  </ProductSectionCard>}
  {tab==='questions'&&<ProductSectionCard title={tr('农业问题：作物适宜性','Agronomic questions: crop suitability')} subtitle={tr('比较玉米与大豆的生产条件、目标产量与资源限制；科学评价依据已有资料，经济数据可选。','First workflow: corn versus soybean. Submit a question without inventing conclusions.')}>
   {button('读取历史问题','Read question history',()=>loadReviews(field),!field)} {button('读取可用土检资料','Read eligible soil evidence',async()=>{await loadDocs(field);},!field)}
   <form onSubmit={e=>guard(e,async()=>{const requestReviewId=cropSelectionField&&!reviewId?crypto.randomUUID():reviewId;
    if(cropSelectionField)setReviewId(requestReviewId);
    await api.createReview(field,{review_id:requestReviewId,crop_codes:['CORN','SOYBEAN'],target_start_date:start,target_end_date:end,documents:docSelection,...economics()});if(!alive.current)return;if(cropSelectionField)setReviewId('');setNotice(tr('问题已保存，尚未完成科学评价。','Question saved; scientific assessment not completed.'));await loadReviews(field);if(cropSelectionField)onReviewChanged?.();})}><fieldset disabled={busy||!field}>
    {cropSelectionField?<details><summary>技术记录（可选）</summary><label>{tr('问题标识','Question ID')} <input value={reviewId} onChange={e=>setReviewId(e.target.value)}/></label></details>:<label>{tr('问题标识','Question ID')} <input required value={reviewId} onChange={e=>setReviewId(e.target.value)}/></label>}<label>{tr('目标开始日期','Target start')} <input type="date" required value={start} onChange={e=>setStart(e.target.value)}/></label><label>{tr('目标结束日期','Target end')} <input type="date" required min={start} value={end} onChange={e=>setEnd(e.target.value)}/></label>
    <p>{tr('选择已确认且仍适用于当前边界的资料：','Select confirmed evidence eligible for the current boundary:')}</p>{eligible.map(d=><label key={key(d)}><input type="checkbox" checked={selected.includes(key(d))} onChange={e=>setSelected(old=>e.target.checked?[...old,key(d)]:old.filter(k=>k!==key(d)))}/>{d.original_name} / {d.revision}</label>)}
    {!eligible.length&&<p>{tr('尚无已读取的合格资料；可以保存问题，但评价可能被阻断。','No eligible evidence loaded; a question may be saved but assessment may be blocked.')}</p>}
    {cropSelectionField&&<details><summary>经济比较（可选）</summary><section aria-label="候选作物经营数据">
      <h3>补充经济资料</h3><p>请录入实际合同、销售报价、历史商品产量或经营预算中的来源及日期；未经独立验证仅作为经理声明，空白为未知。系统不会填入默认值或给出实际利润排名。</p>
      <label><input type="checkbox" aria-label="录入候选经营数据" checked={economicEnabled} onChange={e=>setEconomicEnabled(e.target.checked)}/>录入候选经营数据</label>
      {economicEnabled&&<><label>比较币种<input aria-label="比较币种" value={economicCurrency} maxLength={3} onChange={e=>setEconomicCurrency(e.target.value)}/></label>
       {economicsCrops.map(crop=><fieldset key={crop}><legend>{crop==='CORN'?'玉米':'大豆'}</legend><label>商品重量口径<select aria-label={crop+' 商品重量口径'} value={economicBasis[crop]??''} onChange={e=>setEconomicBasis(old=>({...old,[crop]:e.target.value as ProductBasis|''}))}><option value="">请选择</option><option value="FRESH_MASS">鲜重</option><option value="DRY_MASS">干重</option><option value="MARKETABLE_PRODUCT_MASS">可销售商品重量</option></select></label>
        {economicsFields.map(k=>{const key=crop+':'+k,d=economicDraft[key]??emptyEconomic(),label:Record<EconomicField,string>={marketable_yield_t_per_ha:'预计可销售产量 t/ha',sale_price_per_t:'售价 / t',variable_cost_per_ha:'可变成本 / ha'};return <div key={key}><label>{label[k]}<input type="number" min="0" step="any" aria-label={crop+' '+label[k]} value={d.value} onChange={e=>editEconomic(key,'value',e.target.value)}/></label><label>来源引用<input aria-label={key+' 来源引用'} maxLength={256} value={d.source_ref} onChange={e=>editEconomic(key,'source_ref',e.target.value)}/></label><label>来源日期<input type="date" aria-label={key+' 来源日期'} value={d.source_date} onChange={e=>editEconomic(key,'source_date',e.target.value)}/></label></div>;})}</fieldset>)}
      </>}
    </section></details>}
    <button type="submit" className="customerButton" disabled={docSelection.length>10}>{tr('保存问题','Save question')}</button></fieldset></form>
   {button('读取同田块研究情景','Read same-field research scenarios',async()=>{setResearch(null);const x=await api.researchScenarios(field);if(alive.current)setResearch(x);},!field)}
   {research&&<ManagerResearchScenarioPanelV1 key={field+':'+research.archive_sha256} language={language} result={research}/>}
   {more&&<p>{tr('这里只列最近100条历史问题。','Only the most recent 100 questions are listed.')}</p>}
   {reviews.map(r=><article key={r.review_id}><h3>{r.review_id}</h3><p>{r.intent.target_start_date} – {r.intent.target_end_date} · {status(r.status)}</p>{cropSelectionField&&r.economics&&<section aria-label="历史经营比较"><p>经理声明估算 · {r.economics.currency}/ha · {r.economics.status==='INCOMPLETE'?'输入不完整':'非净利润、非实际收益'}</p>{r.economics.candidates.map(c=><article key={c.crop_code}><h4>{c.crop_code}</h4><p>收入：{c.estimated_revenue_per_ha??'UNKNOWN'}；贡献毛利：{c.estimated_contribution_margin_per_ha??'UNKNOWN'}；口径：{c.product_basis}</p><details><summary>原始经营来源</summary><pre>{JSON.stringify(c,null,2)}</pre></details></article>)}<p>科学适用性、资源及实际利润尚未确定，不产生作物排名。</p></section>}{button('查看评价进度','Read assessment status',async()=>{setReview(r.review_id);setClimate(null);setAssessment(null);setScientific(null);setEvidence(null);setFollowups([]);await loadAssessment(field,r.review_id);})}{cropSelectionField&&onCropReview&&<button className="customerButton" type="button" disabled={busy||field!==cropSelectionField} onClick={()=>onCropReview(r)}>{tr('使用此记录进行方案比较','Use this record for comparison')}</button>}</article>)}
   {review&&<article><h3>{tr('当前问题','Current question')}: {review}</h3>
    {assessment&&<><p>{status(assessment.status)}</p><p>{tr('原生评价引用数','Native assessment reference count')}: {assessment.assessment_refs.length}</p>{assessment.retrieval&&<p>{tr('知识候选数（非科学适用性结论）','Knowledge candidates (not a scientific applicability result)')}: {assessment.retrieval.candidate_count}</p>}<details><summary>{tr('原生引用及诊断','Native references and diagnostics')}</summary>{assessment.error_code&&<code>{assessment.error_code}</code>}<ul>{assessment.receipts.map(r=><li key={r.ref.logical_id}>{r.operation} · {r.ref.logical_id} · {r.ref.version} · {r.ref.semantic_hash}</li>)}{assessment.assessment_refs.map(ref=><li key={ref.semantic_hash}>{ref.logical_id} · {ref.version} · {ref.semantic_hash}</li>)}</ul></details></>}
    {assessment?.status==='NOT_REQUESTED'&&assessment.bounded_async_max_execution_ms!==undefined&&<p>{tr('提交后允许在当前身份和田块权限持续有效时后台评价，最长授权本次执行','Submitting authorizes this evaluation while identity and land grants remain valid, for up to')} {assessment.bounded_async_max_execution_ms/1000} {tr('秒。关闭页面不代表撤销授权；权限失效后停止新操作。','seconds. Closing the page does not revoke authorization; new operations stop when authority is invalid.')}</p>}
    {assessment?.status==='NOT_REQUESTED'&&assessment.native_request_available===false&&<p role="status">{tr('当前问题尚未获得独立原生科学评价接入许可。已保存问题可继续使用，但尚无科学结论。','This question does not yet have independently admitted native scientific review access. The saved question remains available; no scientific conclusion exists.')}</p>}
    {assessment?.status==='NOT_REQUESTED'&&assessment.native_request_available===true&&assessment.native_request_scope==='A01_A07_RETRIEVAL_ONLY'&&<p role="status">{tr('当前许可仅支持原生知识检索，尚不允许科学适用性评价或生产建议。','The current admission permits native knowledge retrieval only, not scientific applicability assessment or production advice.')}</p>}
    {button(assessment?.native_request_scope==='A01_A07_RETRIEVAL_ONLY'?'申请原生知识检索':'申请原生科学评价',assessment?.native_request_scope==='A01_A07_RETRIEVAL_ONLY'?'Request native knowledge retrieval':'Request native scientific assessment',async()=>{const max=assessment?.bounded_async_max_execution_ms;setAssessment(null);setScientific(null);setEvidence(null);const a=await api.assess(field,review,max);if(alive.current)setAssessment(a);},!assessment||assessment.status!=='NOT_REQUESTED'||assessment.native_request_available===false)}
    {button('查看历史农业气候','Read historical agricultural climate',async()=>{setClimate(null);const x=await api.climateContext(field,review);if(alive.current)setClimate(x);})}
    {climate&&<ClimateContextPanelV1 language={language} context={climate}/>}
    {button('查看农业知识证据','Read agricultural knowledge evidence',async()=>{setEvidence(null);const x=await api.knowledgeEvidence(field,review);if(alive.current)setEvidence(x);})}
    {evidence&&<AdrEvidencePanelV1 key={review+':'+evidence.valid_until} language={language} evidence={evidence}/>}
    {button('查看科学适用性及证据缺口','Read scientific applicability and evidence gaps',async()=>{setScientific(null);setEvidence(null);const x=await api.scientificResult(field,review);if(alive.current)setScientific(x);})}
    {scientific&&<section aria-label={tr('科学评价','Scientific assessment')}>
     <p>{tr('以下为历史评价记录，不是当前资格证明、作物排名或种植建议。','Recorded assessment only; not current qualification, a crop ranking or planting advice.')}</p>
     {scientific.display_status==='DISPLAY_PERMISSION_NOT_ESTABLISHED'?<p>{tr('评价内容尚未获展示授权。','Assessment content display is not authorized.')}</p>:scientific.display_status==='NO_COMPLETED_ASSESSMENTS'?<p>{status(scientific.status)}</p>:scientific.display_status==='AUTHORIZED_RECORDED_RESULT'?scientific.assessments.map(a=><article key={a.assessment_ref.semantic_hash}>
      {a.crop_code&&<h4>{a.crop_code==='CORN'?tr('玉米','Maize'):tr('大豆','Soybean')}</h4>}{a.knowledge_ref&&<p>{tr('知识引用','Knowledge reference')}: {a.knowledge_ref.logical_id} · {a.knowledge_ref.version}</p>}<h4>{tr('科学适用性','Scientific applicability')}: {scientificLabel(a.transport_status)}</h4>
      <p>{tr('科学使用状态','Scientific use')}: {scientificLabel(a.scientific_use_status)} · {tr('运行用途','Runtime use')}: {scientificLabel(a.runtime_use)} · {a.decision_relevance?tr('问题相关性','Relevance')+': '+scientificLabel(a.decision_relevance):tr('其他科学条件未授权展示','Other scientific conditions withheld')}</p>
      {a.conditions&&<><h5>{tr('条件匹配','Condition matching')}</h5><ul>{a.conditions.map((c,i)=><li key={c.semantic_id+':'+i}>{c.semantic_id}: {scientificLabel(c.status)}{c.status==='MISMATCH'&&(c.semantic_id==='crop.code'?<> · {tr('跨作物知识不匹配（不代表田块种植条件不合格）','Cross-crop knowledge mismatch (not a finding of unsuitable field conditions)')}</>:<> · {tr('科学条件不匹配（见原生条件标识）','Scientific condition mismatch (see native condition identifier)')}</>)}</li>)}</ul></>}
      {a.scientific_use_status==='PROHIBITED'&&<p>{tr('科学用途禁止（原生科学使用状态）','Scientific use prohibited (native scientific use status)')}</p>}
      {a.missing_context_semantic_ids&&<><h5>{tr('缺失上下文','Missing context')}</h5>{a.missing_context_semantic_ids.length?<ul>{a.missing_context_semantic_ids.map(s=><li key={s}>{s}</li>)}</ul>:<p>{tr('此记录未列出缺失语义；不代表全部农业证据已齐备。','No missing semantics listed in this record; not proof that all agronomic evidence is complete.')}</p>}</>}
      <h5>{tr('当地校准要求（原生代码）','Local calibration requirements (native codes)')}</h5>{a.required_calibration_codes.length?<ul>{a.required_calibration_codes.map(c=><li key={c}>{c}</li>)}</ul>:<p>{tr('此记录未列出校准代码。','No calibration codes listed in this record.')}</p>}
      <details><summary>{tr('未支持条件与证据引用','Unsupported constraints and evidence refs')}</summary><p>{a.unsupported_constraint_codes?.join(', ')}</p><code>{a.assessment_ref.logical_id} · {a.assessment_ref.semantic_hash}</code></details>
     </article>):<p>{tr('结果状态待核对。','Result status requires verification.')}</p>}
    </section>}
    {button('查看补充资料历史','Read follow-up history',async()=>{const f=await api.followups(field,review);if(alive.current)setFollowups(f.followups);})}
    <form onSubmit={e=>guard(e,async()=>{await api.linkFollowup(field,review,{followup_id:followupId,successor_review_id:successor});if(!alive.current)return;setNotice(tr('新问题已与前次证据基线关联。','Successor question linked to prior evidence basis.'));const f=await api.followups(field,review);if(alive.current)setFollowups(f.followups);})}><fieldset disabled={busy||!assessment||!['NATIVE_ASSESSMENTS_RECORDED','NO_RETRIEVED_KNOWLEDGE','NATIVE_RETRIEVAL_RECORDED_CONTEXT_REQUIRED','NATIVE_PER_CROP_EVALUATIONS_RECORDED'].includes(assessment.status)}><p>{tr('先上传及确认补充资料，保存同一目标的新问题，再关联。','Upload and confirm additional evidence, save a new question with the same target, then link it.')}</p><label>{tr('补充记录标识','Follow-up ID')} <input required value={followupId} onChange={e=>setFollowupId(e.target.value)}/></label><label>{tr('新问题','Successor question')} <select required value={successor} onChange={e=>setSuccessor(e.target.value)}><option value="">{tr('请选择','Select')}</option>{reviews.filter(r=>r.review_id!==review).map(r=><option key={r.review_id} value={r.review_id}>{r.review_id}</option>)}</select></label><button type="submit" className="customerButton">{tr('关联补充资料','Link supplemental evidence')}</button></fieldset></form>
    {followups.map(f=><p key={f.followup_id}>{f.result.baseline_review_id} → {f.result.successor_review_id} · {status(f.result.status)}</p>)}
   </article>}
  </ProductSectionCard>}
  {tab==='history'&&<ProductSectionCard title={tr('历史土壤观测','Historical soil observations')} subtitle={tr('近站点位观测，不能当作目标田块根区平均含水量或当前状态。','Near-site point observations, not target field root-zone average or current state.')}>
   {button('读取历史观测','Read historical observations',async()=>{setObservations(null);const x=await api.observations(field);if(alive.current)setObservations(x);},!field)}
   {observations&&observations.status==='UNAVAILABLE'&&<p>{tr('历史数据或展示权限尚不可用。','Historical data or display permission is unavailable.')}</p>}
   {observations&&observations.status==='AVAILABLE'&&!observations.items.length&&<p>{tr('授权范围内没有观测记录。','No observation records in the authorized scope.')}</p>}
   {observations&&observations.items.length>0&&<><p>{tr('当前已读记录','Records loaded')}: {observations.items.length}</p><div style={{overflowX:'auto'}}><table><thead><tr>{[tr('观测时间','Observed at'),tr('含水量（体积分数）','Water content (fraction)'),tr('深度 mm','Depth mm'),tr('数据集','Dataset'),tr('质量','Quality'),tr('来源记录','Source record')].map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>{observations.items.map(o=><tr key={o.fact_id}><td>{o.time.observed_at}</td><td>{o.measurement.value}</td><td>{o.measurement.measurement_depth_mm}</td><td>{o.dataset_id}</td><td>{o.quality.status==='PASS'?tr('通过','Pass'):tr('受限','Limited')}</td><td>{o.source_record_id}</td></tr>)}</tbody></table></div></>}
   {observations?.next_cursor&&button('下一页','Next page',async()=>{const x=await api.observations(field,observations.next_cursor!);if(alive.current)setObservations(x);})}
   {button('读取原生72小时水分预测','Read native 72-hour water forecast',async()=>{setNativeTwin(null);const x=await api.customerNativeTwin(field);if(alive.current)setNativeTwin(x);},!field)}
   {nativeTwin&&<><CustomerNativeTwinPanelV1 language={language} result={nativeTwin}/><CustomerNativeScenarioPanelV1 key={field+':'+nativeTwin.native.state_record.object_hash+':'+nativeTwin.native.forecast_record.object_hash} language={language} result={nativeTwin} calculate={body=>api.customerNativeScenarios(field,body)}/></>}
   {button('读取历史72小时预测及情景','Read historical 72-hour forecasts and scenarios',async()=>{setForecast(null);setForecastRun('');const x=await api.historicalForecast(field);if(alive.current){setForecast(x);setForecastRun(x.runs[0]?.forecast_ref.object_id??'');}},!field)}
   {forecast&&<HistoricalForecastPanelV1 language={language} forecast={forecast} runId={forecastRun} onRunChange={setForecastRun}/>} 
  </ProductSectionCard>}
 </>;
 if(cropSelectionField)return content;
 return <ProductPageShell surface="customer" ariaLabel={tr('农场经理工作台','Farm manager workspace')} top={<ProductPageHeader eyebrow="GEOX" title={tr('农场经理工作台','Farm manager workspace')} lead={tr('管理土地、核对资料和跟踪农业问题。','Manage land, verify evidence and track agronomic questions.')} nonclaim={tr('资料确认不代表科学资格；本工作台不产生作业授权。','Evidence confirmation is not scientific qualification; this workspace grants no execution authority.')}/>}>{content}</ProductPageShell>;
}
