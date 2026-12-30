import { getDocument, PDFWorker } from 'pdfjs-dist';
import PdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker';
import type { PdfTextPageV1 } from '../../../../../packages/agronomy-skills/src/manager-text-pdf-sowing-review-v1.mjs';

// Local text only. No rendering, links, scripts, fetch of the original, storage,
// or upload. The separate worker is stopped when leaving the selected plan.
const maxBytes=2*1024*1024, maxPages=80, maxPageText=32000, maxAllText=500000;
export async function extractLocalManagerPdfV1(file:File,signal:AbortSignal){
 if(file.size<8||file.size>maxBytes)throw Error('PDF_SIZE_LIMIT');
 if(signal.aborted)throw Error('PDF_CANCELLED');
 const data=new Uint8Array(await file.arrayBuffer());
 if(data.length!==file.size||String.fromCharCode(...data.subarray(0,5))!=='%PDF-')throw Error('PDF_INVALID');
 if(signal.aborted)throw Error('PDF_CANCELLED');
 const digest=await crypto.subtle.digest('SHA-256',data);
 const sourceSha256=Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('');
 if(signal.aborted)throw Error('PDF_CANCELLED');
 const port=new PdfWorker(), worker=PDFWorker.create({port});
 // The core text parser is used, not the viewer or its scripting layer.
 const loading=getDocument({data,worker,isEvalSupported:false,useWasm:false,useWorkerFetch:false,
  disableFontFace:true,useSystemFonts:false,disableAutoFetch:true,stopAtErrors:true,verbosity:0});
 let timer:ReturnType<typeof setTimeout>|undefined;
 let stopReason='PDF_CANCELLED';
 let cleanupAbort=()=>{};
 const stopped=new Promise<never>((_,reject)=>{
  const stop=()=>{port.terminate();reject(Error(stopReason));};
  signal.addEventListener('abort',stop,{once:true});
  timer=setTimeout(()=>{stopReason='PDF_TIMEOUT';stop();},15000);
  cleanupAbort=()=>signal.removeEventListener('abort',stop);
  if(signal.aborted)stop();
 });
 async function read(){
  const pdf=await loading.promise;
  if(pdf.numPages<1||pdf.numPages>maxPages)throw Error('PDF_PAGE_LIMIT');
  const pages:PdfTextPageV1[]=[];let total=0;
  for(let page=1;page<=pdf.numPages;page++){
   if(signal.aborted)throw Error('PDF_CANCELLED');
   const p=await pdf.getPage(page),reader=p.streamTextContent().getReader();
   const chunks:string[]=[];let length=0;
   try{
    while(true){
     const part=await reader.read();if(part.done)break;
     for(const item of part.value.items){
      if(!('str' in item))continue;
      const text=item.str+(item.hasEOL?'\n':' ');
      length+=text.length;total+=text.length;
      if(length>maxPageText||total>maxAllText)throw Error('PDF_TEXT_LIMIT');
      chunks.push(text);
     }
    }
   }finally{
    void reader.cancel().catch(()=>{});
    p.cleanup();
   }
   pages.push({page,text:chunks.join('')});
  }
  return {sourceSha256,pages};
 }
 try{return await Promise.race([read(),stopped]);}
 finally{
  clearTimeout(timer);cleanupAbort();
  // A worker that may still be stuck cannot keep executing past cancellation.
  void loading.destroy().catch(()=>{});
  worker.destroy();port.terminate();
 }
}
