// Explicitly invoked in a disposable local TEST_ONLY process; never a request handler.
import {execFile} from "node:child_process";
import {constants} from "node:fs";
import {open} from "node:fs/promises";
import {createHash} from "node:crypto";
import {draftSowingPdfTextReviewV1} from "../../../packages/agronomy-skills/src/manager-text-pdf-sowing-review-v1.mjs";
const maxBytes=2*1024*1024;
export async function probeLocalAdrTextPdfV1({testOnly,pdfPath,expectedSha256,firstPage=1,lastPage=40,declaredSourceCountry=null,targetCountry=null}){
 if(testOnly!==true||typeof pdfPath!=="string"||!pdfPath||!/^[a-f0-9]{64}$/.test(expectedSha256??"")||
    ![firstPage,lastPage].every(Number.isSafeInteger)||firstPage<1||lastPage<firstPage||lastPage>200||lastPage-firstPage>=40)throw Error("PDF_TEST_PROBE_INPUT_INVALID");
 const file=await open(pdfPath,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 let bytes;
 try{
  const stat=await file.stat();
  if(!stat.isFile()||stat.size<8||stat.size>maxBytes)throw Error("PDF_TEST_PROBE_FILE_INVALID");
  const buffer=Buffer.allocUnsafe(stat.size+1);
  let size=0;
  while(size<buffer.length){
   const {bytesRead}=await file.read(buffer,size,buffer.length-size,null);
   if(!bytesRead)break;
   size+=bytesRead;
  }
  if(size!==stat.size)throw Error("PDF_TEST_PROBE_FILE_CHANGED");
  bytes=buffer.subarray(0,size);
 }finally{await file.close();}
 const digest=createHash("sha256").update(bytes).digest("hex");
 if(bytes.subarray(0,5).toString("ascii")!=="%PDF-"||digest!==expectedSha256)throw Error("PDF_TEST_PROBE_IDENTITY_MISMATCH");
 const stdout=await new Promise((resolve,reject)=>{
  const child=execFile("/usr/bin/pdftotext",["-enc","UTF-8","-raw","-f",String(firstPage),"-l",String(lastPage),"-","-"],
   {timeout:5000,maxBuffer:500000,env:{LANG:"C.UTF-8"}},(error,out)=>error?reject(Error("PDF_TEXT_EXTRACT_FAILED")):resolve(out));
  child.stdin.on("error",()=>{}); // A failed extractor is reported by the exit callback.
  child.stdin.end(bytes);
 });
 const textPages=stdout.split("\f");
 if(textPages.at(-1)?.trim()==="")textPages.pop();
 if(!textPages.length)textPages.push("");
 if(textPages.length>lastPage-firstPage+1)throw Error("PDF_TEXT_PAGE_FRAMING_INVALID");
 return draftSowingPdfTextReviewV1({sourceSha256:digest,declaredSourceCountry,targetCountry,
  pages:textPages.map((text,index)=>({page:firstPage+index,text}))});
}
