import React from 'react';
import { draftSowingPdfTextReviewV1,sourceCountryTitleHintV1,type PdfTextPageV1,type PdfTextReviewV1 } from '../../../../../packages/agronomy-skills/src/manager-text-pdf-sowing-review-v1.mjs';
type Preview={name:string;pages:PdfTextPageV1[];review:PdfTextReviewV1;sourceHint:string|null};
const names={SOWING_DEPTH:"播种深度",ESTABLISHED_PLANT_DENSITY:"目标成株密度（不是播种粒数）",SOWING_SEED_DENSITY:"播种粒数密度",SOWING_TEMPERATURE:"播种温度条件"} as const;
const errors:Record<string,string>={
 PDF_SIZE_LIMIT:"首轮限 2 MiB 的文字 PDF，请选择较小文件。",
 PDF_INVALID:"无法确认文件是有效 PDF。",
 PDF_PAGE_LIMIT:"首轮限 80 页，请使用较短的原件。",
 PDF_TEXT_LIMIT:"文字过多，暂不能可靠识别；请使用较短的原件。",
 PDF_TIMEOUT:"读取超时，原件未上传、计划未改变。",
};
export default function ManagerAgronomyPdfPreviewV1({targetCountry}:{targetCountry:string|null}){
 const [open,setOpen]=React.useState(false),[busy,setBusy]=React.useState(false),[notice,setNotice]=React.useState(''),[preview,setPreview]=React.useState<Preview|null>(null),[page,setPage]=React.useState<number|null>(null);
 const pending=React.useRef<AbortController|null>(null);
 React.useEffect(()=>()=>pending.current?.abort(),[]);
 React.useEffect(()=>{pending.current?.abort();pending.current=null;setBusy(false);setPreview(null);setPage(null);setNotice('');},[targetCountry]);
 function clear(){pending.current?.abort();pending.current=null;setPreview(null);setPage(null);setBusy(false);setNotice('');setOpen(false);}
 async function select(file:File|null){
  pending.current?.abort();setPreview(null);setPage(null);setNotice('');if(!file){setBusy(false);return;}
  const job=new AbortController();pending.current=job;setBusy(true);
  try{
   const {extractLocalManagerPdfV1}=await import('./manager-pdf-local-extract-v1');
   if(job.signal.aborted)return;
   const {sourceSha256,pages}=await extractLocalManagerPdfV1(file,job.signal);
   const hint=sourceCountryTitleHintV1(pages);
   const review=draftSowingPdfTextReviewV1({pages,sourceSha256,declaredSourceCountry:hint?.country??null,targetCountry});
   if(pending.current!==job||job.signal.aborted)return;
   setPreview({name:file.name,pages,review,sourceHint:hint?.label??null});
  }catch(e){if(pending.current===job&&!job.signal.aborted){const code=e instanceof Error?e.message:'';setNotice(errors[code]??"无法可靠读取此 PDF（可能为扫描件、加密或复杂格式）。请核对原件，不产生农艺参数或改变计划。");}}
  finally{if(pending.current===job){pending.current=null;setBusy(false);}}
 }
 return <section aria-label="农技资料识别预览"><p>从当前计划添加农技资料，先识别文字和原件页码。此测试预览仅在浏览器内处理你选择的文件，不上传、不保存、更不自动采用。</p>
 {!open?<button type="button" className="customerButton" onClick={()=>setOpen(true)}>添加农技资料（PDF 预览）</button>:<>
 <label>选择农技资料 PDF <input type="file" accept="application/pdf,.pdf" aria-label="选择农技资料 PDF" onChange={e=>void select(e.currentTarget.files?.[0]??null)}/></label>{' '}
 <button type="button" className="customerButton" onClick={clear}>{busy?"取消识别":"关闭预览"}</button>
 {busy&&<p role="status">正在本机识别原件文字，请稍等。</p>}{notice&&<p role="status">{notice}</p>}
 {preview&&<div aria-label="农技资料识别结果">
 <p><strong>{preview.name}</strong> · {preview.pages.length} 页；可读取文字 {preview.review.text_pages_with_content} 页。</p>
 <p>{preview.sourceHint?"原件标题地区线索："+preview.sourceHint+"（不等于科学适用性）。":"未取得明确适用地区，请核对原件。"}</p>
 <p role="status">{preview.review.disposition==="OUTSIDE_DECLARED_SOURCE_COUNTRY"?"与当前登记地区不匹配，不用于本计划。":preview.review.disposition==="NO_SUPPORTED_TEXT_MATCH_REVIEW_REQUIRED"?"未可靠识别受支持的参数，需核对原件。":"仅识别待核对的候选，尚未通过专业审核或适用性评价。"}</p>
 {preview.review.findings.map((f,i)=><article key={i} className="r2Notice"><strong>{names[f.kind]}：{f.min}–{f.max} {f.unit}</strong><p>原件第 {f.locator.page} 页 · {f.locator.excerpt}</p><button type="button" className="customerButton" onClick={()=>setPage(f.locator.page)}>核对第 {f.locator.page} 页文字</button></article>)}
 {page!==null&&<section aria-label="原件页文字"><h4>原件第 {page} 页 · 提取文字（不是版式截图）</h4><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:300,overflow:"auto"}}>{preview.pages.find(p=>p.page===page)?.text}</p><button type="button" className="customerButton" onClick={()=>setPage(null)}>关闭原文核对</button></section>}
 <p>待独立审核及适用性确认；原计划、资源、工作日期保持原样。尚无正式资料入库许可的情况下不提供采用按钮。</p>
 </div>}</>}
 </section>;
}
