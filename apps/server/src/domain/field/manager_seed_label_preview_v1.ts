// Local OCR preview only. Text extracted from an image is not a verified
// seed identity, agronomic qualification, resource fact, or execution authority.
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
export type SeedLabelFieldsV1={
 variety_name:string|null;supplier:string|null;lot_code:string|null;label_version:string|null;
 maturity_system:string|null;maturity_value:string|null;source_date:string|null;
};
export type SeedLabelPreviewV1={status:'REVIEW_REQUIRED'|'PARTIAL'|'UNREADABLE';original_sha256:string;fields:SeedLabelFieldsV1;crop_hint:string|null;crop_hints:string[];ambiguous:string[];test_only:true;action_authority:false};
const empty=():SeedLabelFieldsV1=>({variety_name:null,supplier:null,lot_code:null,label_version:null,maturity_system:null,maturity_value:null,source_date:null});
const labels:Record<keyof SeedLabelFieldsV1,RegExp>={
 variety_name:/^(?:variety(?: name)?|cultivar|品种(?:名称|正式名称)?)\s*[:：]\s*(.+)$/i,
 supplier:/^(?:supplier|manufacturer|供应商|生产商)\s*[:：]\s*(.+)$/i,
 lot_code:/^(?:lot(?: code| number| no\.?)?|batch(?: number| no\.?)?|种子批次|批次|批号)\s*[:：]\s*(.+)$/i,
 label_version:/^(?:label version|标签版本)\s*[:：]\s*(.+)$/i,
 maturity_system:/^(?:maturity system|熟期体系)\s*[:：]\s*(.+)$/i,
 maturity_value:/^(?:maturity value|熟期值)\s*[:：]\s*(.+)$/i,
 source_date:/^(?:pack date|packing date|label date|包装日期|标签日期)\s*[:：]\s*(.+)$/i,
};
const safe=(s:string)=>s.length>0&&s.length<=300&&!/[\x00-\x1f\x7f]/.test(s);
const date=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function parseSeedLabelTextV1(text:string):{fields:SeedLabelFieldsV1;crop_hint:string|null;crop_hints:string[];ambiguous:string[]}{
 const fields=empty(),ambiguous:string[]=[];
 const lines=text.slice(0,64000).split(/\r?\n/).map(x=>x.trim());
 for(const key of Object.keys(labels) as (keyof SeedLabelFieldsV1)[]){
  const values=[...new Set(lines.flatMap(line=>{const x=labels[key].exec(line)?.[1]?.trim();return x&&safe(x)?[x]:[]}))];
  if(values.length>1){ambiguous.push(key);continue;}
  if(values.length===1){if(key==='source_date'&&!date(values[0]))ambiguous.push(key);else fields[key]=values[0];}
 }
 // Neither a bare code nor an isolated number constitutes a maturity reference.
 if((fields.maturity_system===null)!==(fields.maturity_value===null)){fields.maturity_system=null;fields.maturity_value=null;ambiguous.push('maturity_pair');}
 const cropNames=[...new Set(lines.flatMap(line=>{const x=/^(?:crop|作\s*物)\s*[:：]\s*(.+)$/i.exec(line)?.[1]??/^([A-Za-z][A-Za-z -]{1,50}) SEED$/i.exec(line)?.[1];return x&&safe(x.trim())?[x.trim().toUpperCase()]:[];}))];
 if(cropNames.length>1)ambiguous.push('crop_hint');
 return {fields,crop_hint:cropNames.length===1?cropNames[0]:null,crop_hints:cropNames,ambiguous};
}
function jpegDimensionsV1(bytes:Buffer):[number,number]|null{
 let offset=2;
 while(offset+3<bytes.length){
  if(bytes[offset++]!==255)return null;
  while(bytes[offset]===255)offset++;
  const marker=bytes[offset++];
  if(marker===0xda||marker===0xd9)return null;
  if(marker===0x01||marker>=0xd0&&marker<=0xd7)continue;
  if(offset+2>bytes.length)return null;
  const size=bytes.readUInt16BE(offset);
  if(size<2||offset+size>bytes.length)return null;
  if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){
   if(size<8)return null;return [bytes.readUInt16BE(offset+5),bytes.readUInt16BE(offset+3)];
  }
  offset+=size;
 }
 return null;
}
export const MAX_SEED_LABEL_IMAGE_BYTES_V1=4*1024*1024;
export function validateSeedLabelImageV1(bytes:Buffer,mime:'image/png'|'image/jpeg'){
 if(bytes.length===0||bytes.length>MAX_SEED_LABEL_IMAGE_BYTES_V1)throw Error('SEED_LABEL_IMAGE_SIZE');
 const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 const jpeg=bytes[0]===255&&bytes[1]===216&&bytes.at(-2)===255&&bytes.at(-1)===217;
 if(mime==='image/png'&&!png||mime==='image/jpeg'&&!jpeg)throw Error('SEED_LABEL_IMAGE_SIGNATURE');
 const dimensions=png&&bytes.length>=24&&bytes.toString('ascii',12,16)==='IHDR'?[bytes.readUInt32BE(16),bytes.readUInt32BE(20)]:jpeg?jpegDimensionsV1(bytes):null;
 if(!dimensions||dimensions[0]<1||dimensions[1]<1||dimensions[0]*dimensions[1]>24_000_000)throw Error('SEED_LABEL_IMAGE_DIMENSIONS');
 return dimensions;
}
let inFlight=false;
export async function previewLocalSeedLabelImageV1(bytes:Buffer,mime:'image/png'|'image/jpeg',options:{executable:string;languages:'eng'|'eng+chi_sim'}):Promise<SeedLabelPreviewV1>{
 validateSeedLabelImageV1(bytes,mime);
 // Existing local image reader selected by the host, never an uploaded executable or shell argument.
 if(!/^\/[A-Za-z0-9_./-]+\/tesseract$/.test(options.executable)||!['eng','eng+chi_sim'].includes(options.languages))throw Error('SEED_LABEL_OCR_NOT_CONFIGURED');
 if(inFlight)throw Error('SEED_LABEL_OCR_BUSY');inFlight=true;
 try{
  const txt=await new Promise<string>((resolve,reject)=>{
   let result='',done=false;
   const child=spawn(options.executable,['stdin','stdout','-l',options.languages,'--psm','6'],{shell:false,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8',OMP_THREAD_LIMIT:'1'},stdio:['pipe','pipe','ignore']});
   const finish=(error?:Error)=>{if(done)return;done=true;clearTimeout(timer);if(error)reject(error);else resolve(result);};
   const timer=setTimeout(()=>{child.kill('SIGKILL');finish(Error('SEED_LABEL_OCR_TIMEOUT'));},8000);
   child.on('error',()=>finish(Error('SEED_LABEL_OCR_UNAVAILABLE')));
   child.stdout.setEncoding('utf8');child.stdout.on('data',chunk=>{result+=chunk;if(result.length>64000){child.kill('SIGKILL');finish(Error('SEED_LABEL_OCR_OUTPUT_LIMIT'));}});
   child.stdin.on('error',()=>{});child.on('close',code=>code===0?finish():finish(Error('SEED_LABEL_OCR_FAILED')));child.stdin.end(bytes);
  });
  const {fields,crop_hint,crop_hints,ambiguous}=parseSeedLabelTextV1(txt);
  return {status:fields.variety_name&&fields.supplier&&fields.lot_code&&fields.source_date&&!ambiguous.length?'REVIEW_REQUIRED':Object.values(fields).some(Boolean)?'PARTIAL':'UNREADABLE',original_sha256:createHash('sha256').update(bytes).digest('hex'),fields,crop_hint,crop_hints,ambiguous,test_only:true,action_authority:false};
 }finally{inFlight=false;}
}
