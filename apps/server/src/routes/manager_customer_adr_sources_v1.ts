import {createHash} from 'node:crypto';
import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type CustomerAdrAdminActionV1,type CustomerAdrAdminGrantResolverV1,type CustomerAdrAdminScopeV1} from '../auth/manager_authority_v1.js';

type OriginalReceipt={originalHash:string;byteLength:number;mediaType:'text/plain';scientificUse:'NOT_GRANTED_BY_INTAKE'};
type PdfReceipt={originalHash:string;byteLength:number;mediaType:'application/pdf';scientificUse:'NOT_GRANTED_BY_INTAKE'};
type PdfSlot={slotId:string;expected_sha256:string};
type PdfOriginalsConfig={
 field_id:string;slots:readonly PdfSlot[];
 uploadOriginal(input:CustomerAdrAdminScopeV1&{slotId:string;bytes:Buffer}):Promise<PdfReceipt>;
 readOriginal(input:CustomerAdrAdminScopeV1&{slotId:string}):Promise<PdfReceipt>;
};
export type ManagerCustomerAdrSourcesConfigV1={
 mode:'TEST_ONLY';
 resolveGrant:CustomerAdrAdminGrantResolverV1;
 // Native storage owns transaction admission and must await assertCurrent before commit.
 uploadOriginal(input:CustomerAdrAdminScopeV1&{slotId:string;original_utf8:string}):Promise<OriginalReceipt>;
 readOriginal(input:CustomerAdrAdminScopeV1&{slotId:string}):Promise<OriginalReceipt>;
 // Separately admitted original bytes; no reuse of a structured original slot.
 pdfOriginals?:PdfOriginalsConfig;
};
const originalMax=128*1024, bodyMax=256*1024,pdfMax=2*1024*1024,pdfBodyMax=Math.ceil(pdfMax/3)*4+1024;
class InputError extends Error {
 constructor(readonly status:number,code:string){super(code);}
}
const reject=(s:number,code:string):never=>{throw new InputError(s,code);};
const originalSlot=(req:FastifyRequest)=>{
 const slotId=(req.params as {slotId?:string})?.slotId;
 if(typeof slotId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(slotId))return reject(400,'CUSTOMER_SOURCE_REQUEST_INVALID');
 return slotId;
};
function originalBody(req:FastifyRequest){
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']??''))return reject(415,'CUSTOMER_SOURCE_MEDIA_UNSUPPORTED');
 const b=req.body as {original_utf8?:string};
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==1||!Object.hasOwn(b,'original_utf8')||typeof b.original_utf8!=='string')return reject(400,'CUSTOMER_SOURCE_REQUEST_INVALID');
 const raw=b.original_utf8,bytes=Buffer.from(raw,'utf8');
 if(bytes.length>originalMax)return reject(413,'CUSTOMER_SOURCE_INPUT_TOO_LARGE');
 let row:unknown;try{row=JSON.parse(raw);}catch{return reject(415,'CUSTOMER_SOURCE_MEDIA_UNSUPPORTED');}
 if(bytes.toString('utf8')!==raw||typeof row!=='object'||!row||!('schema' in row)||row.schema!=='GEOX_SOWING_PARAMETER_ROW_V1'||JSON.stringify(row)!==raw)return reject(415,'CUSTOMER_SOURCE_MEDIA_UNSUPPORTED');
 return raw;
}
function metadata(slotId:string,r:OriginalReceipt,raw?:string){
 if(!r||!/^sha256:[0-9a-f]{64}$/.test(r.originalHash)||!Number.isSafeInteger(r.byteLength)||r.byteLength<1||r.byteLength>originalMax||r.mediaType!=='text/plain'||r.scientificUse!=='NOT_GRANTED_BY_INTAKE'||raw!==undefined&&(r.originalHash!=='sha256:'+createHash('sha256').update(raw).digest('hex')||r.byteLength!==Buffer.byteLength(raw)))return reject(503,'CUSTOMER_SOURCE_RECEIPT_UNCONFIRMED');
 return {slotId,originalHash:r.originalHash,byteLength:r.byteLength,mediaType:r.mediaType,scientificUse:r.scientificUse,evidence_class:'TEST_ONLY' as const};
}
function pdfBody(req:FastifyRequest,expected:string){
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']??''))return reject(415,'CUSTOMER_SOURCE_MEDIA_UNSUPPORTED');
 const b=req.body as {original_base64?:string};
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==1||typeof b.original_base64!=='string')return reject(400,'CUSTOMER_SOURCE_REQUEST_INVALID');
 const raw=b.original_base64;
 if(raw.length>Math.ceil(pdfMax/3)*4)return reject(413,'CUSTOMER_SOURCE_INPUT_TOO_LARGE');
 if(!raw||raw.length%4!==0||!(/^[A-Za-z0-9+/]+={0,2}$/).test(raw))return reject(400,'CUSTOMER_SOURCE_REQUEST_INVALID');
 const bytes=Buffer.from(raw,'base64');
 if(bytes.length>pdfMax)return reject(413,'CUSTOMER_SOURCE_INPUT_TOO_LARGE');
 if(bytes.length<8||bytes.toString('base64')!==raw||bytes.subarray(0,5).toString('ascii')!=='%PDF-')return reject(415,'CUSTOMER_SOURCE_MEDIA_UNSUPPORTED');
 if(createHash('sha256').update(bytes).digest('hex')!==expected)return reject(409,'CUSTOMER_SOURCE_VERSION_MISMATCH');
 return bytes;
}
function pdfMetadata(slot:PdfSlot,r:PdfReceipt,bytes?:Buffer){
 if(!r||r.originalHash!=='sha256:'+slot.expected_sha256||!Number.isSafeInteger(r.byteLength)||r.byteLength<8||r.byteLength>pdfMax||r.mediaType!=='application/pdf'||r.scientificUse!=='NOT_GRANTED_BY_INTAKE'||bytes&&r.byteLength!==bytes.length)return reject(503,'CUSTOMER_SOURCE_RECEIPT_UNCONFIRMED');
 return {slotId:slot.slotId,originalHash:r.originalHash,byteLength:r.byteLength,mediaType:r.mediaType,scientificUse:r.scientificUse,evidence_class:'TEST_ONLY' as const};
}
function nativeStatus(e:unknown):[number,string]{
 if(e instanceof ManagerAuthorityErrorV1)return [e.status,e.message];
 if(e instanceof InputError)return [e.status,e.message];
 const code=String((e as {code?:unknown})?.code??'');
 if(code.includes('EXACT_BYTES_MISMATCH')||code.includes('VERSION_CONFLICT')||code==='CUSTOMER_SOURCE_VERSION_MISMATCH')return [409,'CUSTOMER_SOURCE_VERSION_MISMATCH'];
 if(code.includes('NOT_RETAINED'))return [404,'CUSTOMER_SOURCE_NOT_RETAINED'];
 if(code.includes('REQUEST_INVALID'))return [400,'CUSTOMER_SOURCE_REQUEST_INVALID'];
 if(/DENIED|RIGHTS_/.test(code))return [403,'CUSTOMER_SOURCE_SELECTION_DENIED'];
 return [503,'CUSTOMER_SOURCE_UNAVAILABLE'];
}
export function registerManagerCustomerAdrSourcesV1(app:FastifyInstance,authority:ManagerAuthorizerV1,config:ManagerCustomerAdrSourcesConfigV1){
 const withAdmin=authority.withCustomerAdrAdmin;
 if(config.mode!=='TEST_ONLY'||!withAdmin||typeof config.resolveGrant!=='function'||typeof config.uploadOriginal!=='function'||typeof config.readOriginal!=='function')throw Error('CUSTOMER_SOURCE_COMPOSITION_REQUIRED');
 const base='/api/v1/manager/customer-adr-sources';
 const pdf=config.pdfOriginals;
 if(pdf&&(!/^field_customer_[a-f0-9]{32}$/.test(pdf.field_id)||!Array.isArray(pdf.slots)||pdf.slots.length<1||pdf.slots.length>16||new Set(pdf.slots.map(x=>x.slotId)).size!==pdf.slots.length||
    new Set(pdf.slots.map(x=>x.expected_sha256)).size!==pdf.slots.length||!pdf.slots.every(x=>/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x.slotId)&&/^[a-f0-9]{64}$/.test(x.expected_sha256))||typeof pdf.uploadOriginal!=='function'||typeof pdf.readOriginal!=='function'))throw Error('CUSTOMER_PDF_SOURCE_COMPOSITION_REQUIRED');

 async function run<T>(req:FastifyRequest,reply:FastifyReply,action:CustomerAdrAdminActionV1,status:number,operation:(scope:CustomerAdrAdminScopeV1)=>Promise<T>){
  reply.header('cache-control','no-store');
  try {
   if((req.raw.url??'').includes('?'))return reply.code(400).send({ok:false,error:'CUSTOMER_SOURCE_REQUEST_INVALID'});
   const m=/^Bearer ([^\s]+)$/.exec(req.headers.authorization??'');
   if(!m)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
   const result=await withAdmin!(m[1],action,async scope=>{
    await scope.assertCurrent();
    const value=await operation(scope);
    await scope.assertCurrent();
    return value;
   });
   return reply.code(status).send(result);
  }catch(e){const [status,code]=nativeStatus(e);return reply.code(status).send({ok:false,error:code});}
 }
 app.get(base+'/admission',(req,reply)=>run(req,reply,'INTAKE_ORIGINAL',200,async()=>({evidence_class:'TEST_ONLY',scientificUse:'NOT_GRANTED_BY_INTAKE'})));
 app.get(base+'/originals/:slotId',(req,reply)=>run(req,reply,'READ_ORIGINAL',200,async scope=>{
  const slotId=originalSlot(req);
  return metadata(slotId,await config.readOriginal({...scope,slotId}));
 }));
 app.post(base+'/originals/:slotId',{bodyLimit:bodyMax},(req,reply)=>run(req,reply,'INTAKE_ORIGINAL',201,async scope=>{
  const slotId=originalSlot(req),original_utf8=originalBody(req);
  return metadata(slotId,await config.uploadOriginal({...scope,slotId,original_utf8}),original_utf8);
 }));
 if(pdf){
  const slotFor=(req:FastifyRequest)=>{const id=originalSlot(req),slot=pdf.slots.find(x=>x.slotId===id);if(!slot)return reject(403,'CUSTOMER_SOURCE_SELECTION_DENIED');return slot;};
  // The native resolver must independently authorize these new actions. No
  // body-supplied scope, field, slot creation, source grant or science claim.
  app.get(base+'/pdf-admission',(req,reply)=>run(req,reply,'INTAKE_PDF_ORIGINAL',200,async()=>({
   field_id:pdf.field_id,slots:pdf.slots.map(({slotId,expected_sha256})=>({slotId,expected_sha256})),evidence_class:'TEST_ONLY',scientificUse:'NOT_GRANTED_BY_INTAKE'})));
  app.get(base+'/pdf-originals/:slotId',(req,reply)=>run(req,reply,'READ_PDF_ORIGINAL',200,async scope=>{
   const slot=slotFor(req);return pdfMetadata(slot,await pdf.readOriginal({...scope,slotId:slot.slotId}));
  }));
  app.post(base+'/pdf-originals/:slotId',{bodyLimit:pdfBodyMax},(req,reply)=>run(req,reply,'INTAKE_PDF_ORIGINAL',201,async scope=>{
   const slot=slotFor(req),bytes=pdfBody(req,slot.expected_sha256);
   return pdfMetadata(slot,await pdf.uploadOriginal({...scope,slotId:slot.slotId,bytes}),bytes);
  }));
 }

}

