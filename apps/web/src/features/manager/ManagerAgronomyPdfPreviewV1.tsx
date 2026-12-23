import React from 'react';
import { draftSowingPdfTextReviewV1,sourceCountryTitleHintV1,type PdfTextPageV1,type PdfTextReviewV1 } from '../../../../../packages/agronomy-skills/src/manager-text-pdf-sowing-review-v1.mjs';
type Preview={name:string;file:File;pages:PdfTextPageV1[];sourceSha256:string;review:PdfTextReviewV1|null;sourceHint:string|null};
type Transport=(path:string,init:RequestInit)=>Promise<Response>;
type PdfSlot={slotId:string;expected_sha256:string};
type PdfSourceSelection={selectionId:string;display_name:string};
type PdfReviewStatus={candidate_versions:number;pending_count:number;source_faithful_accepted_count:number;source_faithful_rejected_count:number;scientificUse:'NOT_GRANTED_BY_REVIEW_STATUS'};
type PdfReceipt={reviewStatus?:PdfReviewStatus;slotId:string;originalHash:string;byteLength:number;mediaType:'application/pdf';scientificUse:'NOT_GRANTED_BY_INTAKE';evidence_class:'TEST_ONLY'};
const api='/api/v1/manager/customer-adr-sources';
// Local navigation hints only: page numbers, never nutrient concentration,
// qualification or regional/scientific applicability. Native K02 rereads the
// exact retained bytes independently when the manager chooses an admitted page.
export function managerPdfCandidatePageHintsV1(pages:readonly PdfTextPageV1[],review:Pick<PdfTextReviewV1,'findings'>|null){
 const available=pages.filter(p=>Number.isSafeInteger(p.page)&&p.page>=1&&p.page<=80&&p.text.trim()).map(p=>p.page);
 if(!review)return {suggestions:[],phosphorus:[],available:[...new Set(available)]};
 const phosphorus=pages.filter(p=>available.includes(p.page)&&/Mineral single phosphorus fertilizer label:/i.test(p.text.replace(/\s+/g,' '))).map(p=>p.page);
 const suggestions=[...new Set([...review.findings.map(f=>f.locator.page).filter(p=>available.includes(p)),...phosphorus])].sort((a,b)=>a-b);
 return {suggestions,phosphorus:[...new Set(phosphorus)],available:[...new Set(available)]};
}

function admittedSlot(raw:unknown,field:string,hash:string):PdfSlot|null{
 const v=raw as {field_id?:string;evidence_class?:string;scientificUse?:string;slots?:PdfSlot[]}|null;
 if(!v||v.field_id!==field||v.evidence_class!=='TEST_ONLY'||v.scientificUse!=='NOT_GRANTED_BY_INTAKE'||!Array.isArray(v.slots))return null;
 const exact=v.slots.filter(x=>x.expected_sha256===hash&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x.slotId));
 return exact.length===1?exact[0]:null;
}
function validReceipt(v:unknown,slot:PdfSlot,size:number):v is PdfReceipt{
 const x=v as PdfReceipt|null;
 return !!x&&x.slotId===slot.slotId&&x.originalHash==='sha256:'+slot.expected_sha256&&x.byteLength===size&&x.mediaType==='application/pdf'&&x.scientificUse==='NOT_GRANTED_BY_INTAKE'&&x.evidence_class==='TEST_ONLY';
}
function encodeBase64(bytes:Uint8Array){let data='';for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(data);}

const names={SOWING_DEPTH:"播种深度",ESTABLISHED_PLANT_DENSITY:"目标成株密度（不是播种粒数）",SOWING_SEED_DENSITY:"播种粒数密度",SOWING_TEMPERATURE:"播种温度条件"} as const;
const errors:Record<string,string>={
 PDF_SIZE_LIMIT:"首轮限 2 MiB 的文字 PDF，请选择较小文件。",
 PDF_INVALID:"无法确认文件是有效 PDF。",
 PDF_PAGE_LIMIT:"首轮限 80 页，请使用较短的原件。",
 PDF_TEXT_LIMIT:"文字过多，暂不能可靠识别；请使用较短的原件。",
 PDF_TIMEOUT:"读取超时，原件未上传、计划未改变。",
};
export default function ManagerAgronomyPdfPreviewV1({targetCountry,field,transport,scientificPreview=true}:{targetCountry:string|null;field:string;transport:Transport;scientificPreview?:boolean}){
 const [open,setOpen]=React.useState(false),[busy,setBusy]=React.useState(false),[notice,setNotice]=React.useState(''),[preview,setPreview]=React.useState<Preview|null>(null),[page,setPage]=React.useState<number|null>(null);
 const pending=React.useRef<AbortController|null>(null),saving=React.useRef<AbortController|null>(null),listing=React.useRef<AbortController|null>(null);
 const [retained,setRetained]=React.useState<PdfReceipt[]|null>(null),[listNotice,setListNotice]=React.useState(''),[listBusy,setListBusy]=React.useState(false);
 function clearList(){listing.current?.abort();listing.current=null;setRetained(null);setListNotice('');setListBusy(false);}
 async function listRetained(){
  clearList();const job=new AbortController();listing.current=job;setListBusy(true);
  try{
   const responses=await Promise.all([transport(api+'/pdf-originals',{method:'GET',cache:'no-store',signal:job.signal}),transport(api+'/pdf-registered-originals',{method:'GET',cache:'no-store',signal:job.signal})]);
   if(job.signal.aborted||listing.current!==job)return;
   const allowed=responses.filter(response=>response.ok),incomplete=responses.some(response=>!response.ok&&response.status!==403&&response.status!==404);
   if(!allowed.length){setListNotice(incomplete?'暂不能确认已保存原件。':'当前无可读取的农技原件入口或授权。');return;}
   const all:PdfReceipt[]=[];
   for(const response of allowed){const v=await response.json();
    if(v?.field_id!==field||v.evidence_class!=='TEST_ONLY'||v.scientificUse!=='NOT_GRANTED_BY_INTAKE'||!Array.isArray(v.originals)||v.originals.length>64||!v.originals.every((x:PdfReceipt)=>x&&typeof x.originalHash==='string'&&/^sha256:[a-f0-9]{64}$/.test(x.originalHash)&&typeof x.slotId==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x.slotId)&&Number.isSafeInteger(x.byteLength)&&x.byteLength>=8&&x.byteLength<=2*1024*1024&&validReceipt(x,{slotId:x.slotId,expected_sha256:x.originalHash.slice(7)},x.byteLength)))throw Error('PDF_LIST_INVALID');
    for(const item of v.originals)if(!all.some(existing=>existing.slotId===item.slotId))all.push(item);
   }
   if(job.signal.aborted||listing.current!==job)return;
   setRetained(all);setListNotice(incomplete?'部分原件暂不能确认。':all.length?'已读取当前授权内的原件元数据。':'当前授权范围内没有可读取的已保存原件。');
  }catch{if(!job.signal.aborted&&listing.current===job)setListNotice('暂不能确认已保存原件。');}
  finally{if(listing.current===job){listing.current=null;setListBusy(false);}}
 }

 const [registrationSources,setRegistrationSources]=React.useState<PdfSourceSelection[]>([]),[registrationSource,setRegistrationSource]=React.useState(''),[registeredDraft,setRegisteredDraft]=React.useState(false);
 const [draftSlot,setDraftSlot]=React.useState<PdfSlot|null>(null),[draftNotice,setDraftNotice]=React.useState('');
 const [slot,setSlot]=React.useState<PdfSlot|null>(null),[receipt,setReceipt]=React.useState<PdfReceipt|null>(null),[saveBusy,setSaveBusy]=React.useState(false),[saveNotice,setSaveNotice]=React.useState('');
 async function admission(hash:string,signal:AbortSignal,draft=false){
  const r=await transport(api+(draft?'/pdf-draft-admission':'/pdf-admission'),{method:'GET',cache:'no-store',signal});
  return r.ok?admittedSlot(await r.json(),field,hash):null;
 }
 async function registeredDraftAdmission(signal:AbortSignal){const r=await transport(api+'/pdf-registered-draft-admission',{method:'GET',cache:'no-store',signal});if(!r.ok)return false;const v=await r.json();return v?.field_id===field&&v.evidence_class==='TEST_ONLY'&&v.scientificUse==='NOT_GRANTED_BY_DRAFT';}
 async function registrationAdmission(signal:AbortSignal):Promise<PdfSourceSelection[]>{
  const r=await transport(api+'/pdf-registration-admission',{method:'GET',cache:'no-store',signal});if(!r.ok)return [];
  const raw=await r.json();if(raw?.field_id!==field||raw.evidence_class!=='TEST_ONLY'||raw.scientificUse!=='NOT_GRANTED_BY_INTAKE'||!Array.isArray(raw.sources)||raw.sources.length>16||!raw.sources.every((x:PdfSourceSelection)=>x&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(x.selectionId)&&typeof x.display_name==='string'&&x.display_name.length>0&&x.display_name.length<=120))return [];
  return raw.sources;
 }
 function resetStorage(){setRegistrationSources([]);setRegistrationSource('');setRegisteredDraft(false);saving.current?.abort();saving.current=null;setSlot(null);setDraftSlot(null);setDraftNotice('');setReceipt(null);setSaveBusy(false);setSaveNotice('');}

 React.useEffect(()=>()=>{pending.current?.abort();saving.current?.abort();listing.current?.abort();},[]);
 React.useEffect(()=>{pending.current?.abort();pending.current=null;setBusy(false);setPreview(null);setPage(null);setNotice('');resetStorage();clearList();},[targetCountry,field,scientificPreview]);
 function clear(){resetStorage();clearList();pending.current?.abort();pending.current=null;setPreview(null);setPage(null);setBusy(false);setNotice('');setOpen(false);}
 async function select(file:File|null){
  resetStorage();pending.current?.abort();setPreview(null);setPage(null);setNotice('');if(!file){setBusy(false);return;}
  const job=new AbortController();pending.current=job;setBusy(true);
  try{
   const {extractLocalManagerPdfV1}=await import('./manager-pdf-local-extract-v1');
   if(job.signal.aborted)return;
   const {sourceSha256,pages}=await extractLocalManagerPdfV1(file,job.signal);
   const hint=scientificPreview?sourceCountryTitleHintV1(pages):null;
   const review=scientificPreview?draftSowingPdfTextReviewV1({pages,sourceSha256,declaredSourceCountry:hint?.country??null,targetCountry}):null;
   if(pending.current!==job||job.signal.aborted)return;
   setPreview({name:file.name,file,pages,sourceSha256,review,sourceHint:hint?.label??null});
   // The ordinary local preview does not require or imply the separately
   // authorized exact PDF intake route. Absent/denied admission leaves it off.
   try{const [eligible,draft,registered,dynamicDraft]=await Promise.all([admission(sourceSha256,job.signal),scientificPreview?admission(sourceSha256,job.signal,true):Promise.resolve(null),registrationAdmission(job.signal),scientificPreview?registeredDraftAdmission(job.signal):Promise.resolve(false)]);if(pending.current===job&&!job.signal.aborted){setSlot(eligible);setDraftSlot(draft);setRegistrationSources(registered);setRegisteredDraft(dynamicDraft);}}catch{}
  }catch(e){if(pending.current===job&&!job.signal.aborted){const code=e instanceof Error?e.message:'';setNotice(errors[code]??"无法可靠读取此 PDF（可能为扫描件、加密或复杂格式）。请核对原件，不产生农艺参数或改变计划。");}}
  finally{if(pending.current===job){pending.current=null;setBusy(false);}}
 }
 async function storeOrRead(write:boolean){
  if(!preview||!slot||saving.current)return;
  const selected=preview,expected=slot,job=new AbortController();saving.current=job;setSaveBusy(true);setReceipt(null);setSaveNotice('');
  try{
   let init:RequestInit={method:'GET',cache:'no-store',signal:job.signal};
   if(write){
    const live=await admission(selected.sourceSha256,job.signal);
    if(!live||live.slotId!==expected.slotId){setSlot(null);setSaveNotice('原件接收授权已变化，未提交。');return;}
    const bytes=new Uint8Array(await selected.file.arrayBuffer());
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');
    if(hash!==expected.expected_sha256||job.signal.aborted){setSaveNotice('原件版本已变化，未提交。');return;}
    init={method:'POST',cache:'no-store',signal:job.signal,headers:{'content-type':'application/json'},body:JSON.stringify({original_base64:encodeBase64(bytes)})};
   }
   if(job.signal.aborted)return;
   const response=await transport(api+'/pdf-originals/'+encodeURIComponent(expected.slotId),init);
   if(job.signal.aborted||saving.current!==job)return;
   if(!response.ok){setSaveNotice(response.status===403?'当前无此原件接收或读取授权。':response.status===409?'原件与获准版本不同，未保存。':response.status===404?'尚无已保存的该原件。':'无法确认原件保存状态；请先读回元数据，不自动重试。');return;}
   const v=await response.json();
   if(!validReceipt(v,expected,selected.file.size))throw Error('PDF_RECEIPT_MISMATCH');
   if(job.signal.aborted||saving.current!==job)return;
   setReceipt(v);setSaveNotice(write?'已保存精确 PDF 原件，待独立审核，未取得科学使用资格。':'已读回精确原件元数据，未取得科学使用资格。');
  }catch{if(!job.signal.aborted&&saving.current===job)setSaveNotice('无法确认原件状态，请先读回元数据，不自动重试。');}
  finally{if(saving.current===job){saving.current=null;setSaveBusy(false);}}
 }
 async function registerSelectedOriginal(){
  if(!preview||!registrationSource||saving.current||receipt)return;
  const selected=preview,source=registrationSource,job=new AbortController();saving.current=job;setSaveBusy(true);setSaveNotice('');
  try{
   const live=await registrationAdmission(job.signal);
   if(!live.some(x=>x.selectionId===source)){setRegistrationSources(live);setRegistrationSource('');setSaveNotice('该来源接收授权已变化，未提交。');return;}
   const bytes=new Uint8Array(await selected.file.arrayBuffer());
   if(job.signal.aborted)return;
   const response=await transport(api+'/pdf-registrations/'+encodeURIComponent(source),{method:'POST',cache:'no-store',signal:job.signal,headers:{'content-type':'application/json'},body:JSON.stringify({original_base64:encodeBase64(bytes)})});
   if(job.signal.aborted||saving.current!==job)return;
   if(!response.ok){setSaveNotice(response.status===403?'来源身份或资料许可无法核实，未接收为科学资料。':'无法确认原件接收结果，请勿重复提交。');return;}
   const v=await response.json();
   if(!v||typeof v.slotId!=='string'||!/^private-pdf-[a-f0-9]{64}$/.test(v.slotId)||!validReceipt(v,{slotId:v.slotId,expected_sha256:selected.sourceSha256},selected.file.size))throw Error('PDF_REGISTRATION_RECEIPT_MISMATCH');
   if(job.signal.aborted||saving.current!==job)return;
   setReceipt(v);setSaveNotice('已按获准来源登记并保存精确 PDF 原件，待独立审核；未取得科学使用资格。');
  }catch{if(!job.signal.aborted&&saving.current===job)setSaveNotice('无法确认原件接收结果，请勿重复提交。');}
  finally{if(saving.current===job){saving.current=null;setSaveBusy(false);}}
 }
 async function draftPage(page:number){
  if(!scientificPreview||!preview?.review||!receipt||saving.current||!managerPdfCandidatePageHintsV1(preview.pages,preview.review).available.includes(page))return;
  const isDynamic=registeredDraft&&/^private-pdf-[a-f0-9]{64}$/.test(receipt.slotId);
  if(!isDynamic&&(!draftSlot||receipt.slotId!==draftSlot.slotId))return;
  const expected=isDynamic?{slotId:receipt.slotId,expected_sha256:receipt.originalHash.slice(7)}:draftSlot!,job=new AbortController();saving.current=job;setSaveBusy(true);setDraftNotice('');
  try{
   const live=isDynamic?await registeredDraftAdmission(job.signal):await admission(preview.sourceSha256,job.signal,true);
   if(!live||typeof live==='object'&&live.slotId!==expected.slotId){setDraftSlot(null);setRegisteredDraft(false);setDraftNotice('当前无独立科学资料提取授权。');return;}
   const response=await transport(api+(isDynamic?'/pdf-registered-originals/':'/pdf-originals/')+encodeURIComponent(expected.slotId)+'/draft-claims',{method:'POST',cache:'no-store',signal:job.signal,headers:{'content-type':'application/json'},body:JSON.stringify({page,...(isDynamic?{expected_sha256:expected.expected_sha256}:{})})});
   if(job.signal.aborted||saving.current!==job)return;
   if(!response.ok){setDraftNotice(response.status===403?'当前无独立科学资料提取授权。':'未能确认该页候选；原件仍保留，未改变生产计划。');return;}
   const v=await response.json();
   if(v?.originalHash!=='sha256:'+expected.expected_sha256||v.page!==page||v.evidence_class!=='TEST_ONLY'||v.scientificUse!=='NOT_GRANTED_BY_DRAFT'||!Number.isSafeInteger(v.candidate_count)||v.candidate_count<0||v.candidate_count>2||!['PENDING_INDEPENDENT_REVIEW','NO_SUPPORTED_TEXT_MATCH_REVIEW_REQUIRED'].includes(v.reviewState)||!['PENDING_INDEPENDENT_REVIEW','OUTSIDE_SOURCE_COUNTRY_HINT_NOT_APPLIED'].includes(v.targetDisposition))throw Error('PDF_DRAFT_RECEIPT_MISMATCH');
   if(job.signal.aborted||saving.current!==job)return;
   setDraftNotice(v.candidate_count?`原件第 ${page} 页已生成 ${v.candidate_count} 条待独立审核候选。${v.targetDisposition==='OUTSIDE_SOURCE_COUNTRY_HINT_NOT_APPLIED'?'地区线索不匹配，不用于本计划。':''}未取得科学使用资格。`:'该页未可靠生成受支持候选，原件仍保留。');
  }catch{if(!job.signal.aborted&&saving.current===job)setDraftNotice('未能确认该页候选；请核对原件，未自动重试。');}
  finally{if(saving.current===job){saving.current=null;setSaveBusy(false);}}
 }
 const hints=preview?managerPdfCandidatePageHintsV1(preview.pages,preview.review):null;
 return <section aria-label="农技资料识别预览"><p>从当前计划添加农技资料，先识别文字和原件页码。预览仅在浏览器内处理你选择的文件，不上传、不保存、更不自动采用。只有另行获准接收的精确原件才可以保存待审。</p>
 {!open?<button type="button" className="customerButton" onClick={()=>setOpen(true)}>添加农技资料（PDF 预览）</button>:<>
 <section aria-label="已保存农技资料"><button type="button" className="customerButton" disabled={listBusy} onClick={()=>void listRetained()}>查看已保存农技资料</button>{listNotice&&<p role="status">{listNotice}</p>}{retained?.map((item,index)=><article key={item.slotId}><p>PDF 原件 {index+1} · {item.byteLength} 字节 · 未取得科学使用资格</p>{item.reviewStatus?.scientificUse==='NOT_GRANTED_BY_REVIEW_STATUS'&&<p>候选版本 {item.reviewStatus.candidate_versions} · 待审核 {item.reviewStatus.pending_count} · 原文忠实性接受 {item.reviewStatus.source_faithful_accepted_count} · 拒绝 {item.reviewStatus.source_faithful_rejected_count}；不代表田块科学适用。</p>}</article>)}</section>
 <label>选择农技资料 PDF <input type="file" accept="application/pdf,.pdf" aria-label="选择农技资料 PDF" disabled={saveBusy} onChange={e=>void select(e.currentTarget.files?.[0]??null)}/></label>{' '}
 <button type="button" className="customerButton" disabled={saveBusy} onClick={clear}>{busy?"取消识别":"关闭预览"}</button>
 {busy&&<p role="status">正在本机识别原件文字，请稍等。</p>}{notice&&<p role="status">{notice}</p>}
 {preview&&<div aria-label="农技资料识别结果">
 <p><strong>{preview.name}</strong> · {preview.pages.length} 页；可读取文字 {preview.pages.filter(p=>p.text.trim()).length} 页。</p>
 {scientificPreview&&<p>{preview.sourceHint?"原件标题地区线索："+preview.sourceHint+"（不等于科学适用性）。":"未取得明确适用地区，请核对原件。"}</p>}
 <p role="status">{!preview.review?"当前作物仅支持原件登记、文字核对和历史回读；科学参数提取及适用性尚未接通，不用于本计划。":preview.review.disposition==="OUTSIDE_DECLARED_SOURCE_COUNTRY"?"与当前登记地区不匹配，不用于本计划。":preview.review.disposition==="NO_SUPPORTED_TEXT_MATCH_REVIEW_REQUIRED"?(hints?.phosphorus.length?"检测到单磷肥料标签文字线索，需由原件服务核对，不代表标签有效或适用。":"未可靠识别受支持的参数，需核对原件。"):"仅识别待核对的候选，尚未通过专业审核或适用性评价。"}</p>
 {preview.review?.findings.map((f,i)=><article key={i} className="r2Notice"><strong>{names[f.kind]}：{f.min}–{f.max} {f.unit}</strong><p>原件第 {f.locator.page} 页 · {f.locator.excerpt}</p><button type="button" className="customerButton" onClick={()=>setPage(f.locator.page)}>核对第 {f.locator.page} 页文字</button></article>)}
 {hints?.phosphorus.map(p=><article key={"p-label-"+p} className="r2Notice"><p>第 {p} 页含单磷肥料标签文字线索；尚未核实其成分、版本及来源。</p><button type="button" className="customerButton" onClick={()=>setPage(p)}>核对第 {p} 页标签文字</button></article>)}
 {!!hints?.available.length&&<label>核对原件文字页<select aria-label="核对原件文字页" value={page??""} onChange={e=>setPage(e.target.value?Number(e.target.value):null)}><option value="">请选择文字页</option>{hints.available.map(p=><option key={p} value={p}>第 {p} 页</option>)}</select></label>}
 {page!==null&&<section aria-label="原件页文字"><h4>原件第 {page} 页 · 提取文字（不是版式截图）</h4><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:300,overflow:"auto"}}>{preview.pages.find(p=>p.page===page)?.text}</p><button type="button" className="customerButton" onClick={()=>setPage(null)}>关闭原文核对</button></section>}
 {slot&&<section aria-label="已获准原件接收"><p>当前接收入口匹配该精确原件；保存时仍会复核来源及留存授权，不批准科学使用。</p><button type="button" className="customerButton" disabled={saveBusy||!!receipt} onClick={()=>void storeOrRead(true)}>保存 PDF 原件待审核</button><button type="button" className="customerButton" disabled={saveBusy} onClick={()=>void storeOrRead(false)}>读回原件元数据</button><p role="status">{saveNotice}</p>{receipt&&<p>原件字节数 {receipt.byteLength}；待独立审核。</p>}</section>}
 {!slot&&registrationSources.length>0&&<section aria-label="获准来源原件登记"><p>请选择已获准的资料来源。服务端还会核对实际原件的来源身份及授权；不是任意来源都可以保存。</p><label>资料来源 <select aria-label="资料来源" value={registrationSource} disabled={saveBusy||!!receipt} onChange={e=>setRegistrationSource(e.target.value)}><option value="">请选择</option>{registrationSources.map(x=><option key={x.selectionId} value={x.selectionId}>{x.display_name}</option>)}</select></label><button type="button" className="customerButton" disabled={!registrationSource||saveBusy||!!receipt} onClick={()=>void registerSelectedOriginal()}>登记并保存 PDF 原件</button><p role="status">{saveNotice}</p>{receipt&&<p>原件字节数 {receipt.byteLength}；待独立审核。</p>}</section>}
 {scientificPreview&&receipt&&(draftSlot&&receipt.slotId===draftSlot.slotId||registeredDraft&&/^private-pdf-[a-f0-9]{64}$/.test(receipt.slotId))&&<section aria-label="生成独立审核候选">{hints?.suggestions.map(p=><button key={p} type="button" className="customerButton" disabled={saveBusy} onClick={()=>void draftPage(p)}>生成第 {p} 页待审核候选</button>)}{page!==null&&hints?.available.includes(page)&&!hints.suggestions.includes(page)&&<button type="button" className="customerButton" disabled={saveBusy} onClick={()=>void draftPage(page)}>生成当前第 {page} 页待审核候选</button>}<p role="status">{draftNotice}</p></section>}
 <p>待独立审核及适用性确认；原计划、资源、工作日期保持原样。不提供未经科学审核的采用按钮。</p>
 </div>}</>}
 </section>;
}
