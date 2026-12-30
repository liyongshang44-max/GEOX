import {createHash} from 'node:crypto';
import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type CustomerAdrAdminActionV1,type CustomerAdrAdminGrantResolverV1,type CustomerAdrAdminScopeV1} from '../auth/manager_authority_v1.js';

type OriginalReceipt={originalHash:string;byteLength:number;mediaType:'text/plain';scientificUse:'NOT_GRANTED_BY_INTAKE'};
type PdfReceipt={originalHash:string;byteLength:number;mediaType:'application/pdf';scientificUse:'NOT_GRANTED_BY_INTAKE'};
type PdfSlot={slotId:string;expected_sha256:string};
type PdfSourceSelection={selectionId:string;display_name:string};
type PdfReviewStatus={candidate_versions:number;pending_count:number;source_faithful_accepted_count:number;source_faithful_rejected_count:number;scientificUse:'NOT_GRANTED_BY_REVIEW_STATUS'};
type RegisteredPdfReceipt=PdfReceipt&{slotId:string;reviewStatus?:PdfReviewStatus};
function verifiedReviewStatus(v:unknown){
 if(v===undefined)return undefined;
 const x=v as PdfReviewStatus|null;if(!x||typeof x!=='object'||Object.keys(x).length!==5||x.scientificUse!=='NOT_GRANTED_BY_REVIEW_STATUS'||![x.candidate_versions,x.pending_count,x.source_faithful_accepted_count,x.source_faithful_rejected_count].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=64)||x.candidate_versions>32||x.pending_count+x.source_faithful_accepted_count+x.source_faithful_rejected_count>2*x.candidate_versions)return reject(503,'CUSTOMER_SOURCE_RECEIPT_UNCONFIRMED');
 return {candidate_versions:x.candidate_versions,pending_count:x.pending_count,source_faithful_accepted_count:x.source_faithful_accepted_count,source_faithful_rejected_count:x.source_faithful_rejected_count,scientificUse:x.scientificUse};
}

type PdfRegistrationConfig={field_id:string;sources:readonly PdfSourceSelection[];
 preflight(input:CustomerAdrAdminScopeV1&{sourceSelection:string}):Promise<unknown>;
 registerOriginal(input:CustomerAdrAdminScopeV1&{sourceSelection:string;readBytes:()=>Buffer}):Promise<RegisteredPdfReceipt>;
 listOriginals(input:CustomerAdrAdminScopeV1&{sourceSelection:string}):Promise<RegisteredPdfReceipt[]>;
 draftClaims(input:CustomerAdrAdminScopeV1&{slotId:string;page:number;expected_sha256:string}):Promise<unknown>;
};
type PdfOriginalsConfig={
 field_id:string;slots:readonly PdfSlot[];
 uploadOriginal(input:CustomerAdrAdminScopeV1&{slotId:string;bytes:Buffer}):Promise<PdfReceipt>;
 readOriginal(input:CustomerAdrAdminScopeV1&{slotId:string}):Promise<PdfReceipt>;
 draftClaims?(input:CustomerAdrAdminScopeV1&{slotId:string;page:number}):Promise<unknown>;
};
export type ManagerCustomerAdrSourcesConfigV1={
 mode:'TEST_ONLY';
 resolveGrant:CustomerAdrAdminGrantResolverV1;
 // Native storage owns transaction admission and must await assertCurrent before commit.
 uploadOriginal(input:CustomerAdrAdminScopeV1&{slotId:string;original_utf8:string}):Promise<OriginalReceipt>;
 readOriginal(input:CustomerAdrAdminScopeV1&{slotId:string}):Promise<OriginalReceipt>;
 // Separately admitted original bytes; no reuse of a structured original slot.
 pdfOriginals?:PdfOriginalsConfig;
 pdfRegistration?:PdfRegistrationConfig;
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
function pdfBody(req:FastifyRequest,expected?:string){
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']??''))return reject(415,'CUSTOMER_SOURCE_MEDIA_UNSUPPORTED');
 const b=req.body as {original_base64?:string};
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==1||typeof b.original_base64!=='string')return reject(400,'CUSTOMER_SOURCE_REQUEST_INVALID');
 const raw=b.original_base64;
 if(raw.length>Math.ceil(pdfMax/3)*4)return reject(413,'CUSTOMER_SOURCE_INPUT_TOO_LARGE');
 if(!raw||raw.length%4!==0||!(/^[A-Za-z0-9+/]+={0,2}$/).test(raw))return reject(400,'CUSTOMER_SOURCE_REQUEST_INVALID');
 const bytes=Buffer.from(raw,'base64');
 if(bytes.length>pdfMax)return reject(413,'CUSTOMER_SOURCE_INPUT_TOO_LARGE');
 if(bytes.length<8||bytes.toString('base64')!==raw||bytes.subarray(0,5).toString('ascii')!=='%PDF-')return reject(415,'CUSTOMER_SOURCE_MEDIA_UNSUPPORTED');
 if(expected!==undefined&&createHash('sha256').update(bytes).digest('hex')!==expected)return reject(409,'CUSTOMER_SOURCE_VERSION_MISMATCH');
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
 const pdf=config.pdfOriginals,registration=config.pdfRegistration;
 if(registration&&(!/^field_customer_[a-f0-9]{32}$/.test(registration.field_id)||!Array.isArray(registration.sources)||registration.sources.length<1||registration.sources.length>16||new Set(registration.sources.map(x=>x.selectionId)).size!==registration.sources.length||!registration.sources.every(x=>/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(x.selectionId)&&typeof x.display_name==='string'&&x.display_name.trim()===x.display_name&&x.display_name.length>0&&x.display_name.length<=120)||typeof registration.preflight!=='function'||typeof registration.registerOriginal!=='function'||typeof registration.listOriginals!=='function'||typeof registration.draftClaims!=='function'))throw Error('CUSTOMER_PDF_REGISTRATION_COMPOSITION_REQUIRED');
 if(pdf&&(!/^field_customer_[a-f0-9]{32}$/.test(pdf.field_id)||!Array.isArray(pdf.slots)||pdf.slots.length<1||pdf.slots.length>16||new Set(pdf.slots.map(x=>x.slotId)).size!==pdf.slots.length||
    new Set(pdf.slots.map(x=>x.expected_sha256)).size!==pdf.slots.length||!pdf.slots.every(x=>/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x.slotId)&&/^[a-f0-9]{64}$/.test(x.expected_sha256))||typeof pdf.uploadOriginal!=='function'||typeof pdf.readOriginal!=='function'||pdf.draftClaims!==undefined&&typeof pdf.draftClaims!=='function'))throw Error('CUSTOMER_PDF_SOURCE_COMPOSITION_REQUIRED');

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
 const draftMetadata=(result:unknown,expected:string,page:number)=>{
   const v=result as {originalHash?:unknown;page?:unknown;targetDisposition?:unknown;reviewState?:unknown;claimCandidateRefs?:unknown;scientificUse?:unknown;productionAuthority?:unknown}|null;
   if(!v||v.originalHash!=='sha256:'+expected||v.page!==page||v.scientificUse!=='NOT_GRANTED_BY_DRAFT'||v.productionAuthority!==false||!['OUTSIDE_SOURCE_COUNTRY_HINT_NOT_APPLIED','PENDING_INDEPENDENT_REVIEW'].includes(String(v.targetDisposition))||!['NO_SUPPORTED_TEXT_MATCH_REVIEW_REQUIRED','PENDING_INDEPENDENT_REVIEW'].includes(String(v.reviewState))||!Array.isArray(v.claimCandidateRefs)||v.claimCandidateRefs.length>2||(v.reviewState==='PENDING_INDEPENDENT_REVIEW')!==(v.claimCandidateRefs.length>0))return reject(503,'CUSTOMER_SOURCE_RECEIPT_UNCONFIRMED');
   return {originalHash:v.originalHash,page,reviewState:v.reviewState,targetDisposition:v.targetDisposition,candidate_count:v.claimCandidateRefs.length,scientificUse:'NOT_GRANTED_BY_DRAFT',evidence_class:'TEST_ONLY'};
 };
 if(registration){
  const sourceFor=(req:FastifyRequest)=>{const id=(req.params as {selectionId?:string})?.selectionId;const source=registration.sources.find(v=>v.selectionId===id);if(!source)return reject(403,'CUSTOMER_SOURCE_SELECTION_DENIED');return source;};
  app.get(base+'/pdf-registration-admission',(req,reply)=>run(req,reply,'REGISTER_PDF_ORIGINAL',200,async scope=>{
   const sources:PdfSourceSelection[]=[];
   for(const source of registration.sources){try{const v=await registration.preflight({...scope,sourceSelection:source.selectionId}) as {status?:string;scientificUse?:string}|null;if(v?.status!=='APPROVED_SOURCE_CAN_SUBMIT_ORIGINAL_TEST_ONLY'||v.scientificUse!=='NOT_GRANTED_BY_INTAKE')throw Error('CUSTOMER_SOURCE_RECEIPT_UNCONFIRMED');sources.push(source);}catch(e){const [status]=nativeStatus(e);if(status!==403)throw e;}}
   return {field_id:registration.field_id,sources,evidence_class:'TEST_ONLY',scientificUse:'NOT_GRANTED_BY_INTAKE'};
  }));
  app.post(base+'/pdf-registrations/:selectionId',{bodyLimit:pdfBodyMax},(req,reply)=>run(req,reply,'REGISTER_PDF_ORIGINAL',201,async scope=>{
   const source=sourceFor(req);let bytes:Buffer|undefined;
   const saved=await registration.registerOriginal({...scope,sourceSelection:source.selectionId,readBytes:()=>bytes??=pdfBody(req)});
   if(!bytes||!saved||typeof saved.slotId!=='string'||!/^private-pdf-[a-f0-9]{64}$/.test(saved.slotId)||!/^sha256:[a-f0-9]{64}$/.test(saved.originalHash)||saved.originalHash!=='sha256:'+createHash('sha256').update(bytes).digest('hex'))return reject(503,'CUSTOMER_SOURCE_RECEIPT_UNCONFIRMED');
   return pdfMetadata({slotId:saved.slotId,expected_sha256:saved.originalHash.slice(7)},saved,bytes);
  }));
  app.get(base+'/pdf-registered-originals',(req,reply)=>run(req,reply,'READ_PDF_ORIGINAL',200,async scope=>{
   const originals:(ReturnType<typeof pdfMetadata>&{reviewStatus?:PdfReviewStatus})[]=[];
   for(const source of registration.sources){try{const rows=await registration.listOriginals({...scope,sourceSelection:source.selectionId});if(!Array.isArray(rows)||rows.length>64)return reject(503,'CUSTOMER_SOURCE_RECEIPT_UNCONFIRMED');for(const row of rows){if(!row||!/^private-pdf-[a-f0-9]{64}$/.test(row.slotId)||!/^sha256:[a-f0-9]{64}$/.test(row.originalHash)||originals.some(x=>x.slotId===row.slotId)||originals.length>=64)return reject(503,'CUSTOMER_SOURCE_RECEIPT_UNCONFIRMED');const reviewStatus=verifiedReviewStatus(row.reviewStatus);originals.push({...pdfMetadata({slotId:row.slotId,expected_sha256:row.originalHash.slice(7)},row),...(reviewStatus?{reviewStatus}:{})});}}catch(e){const [status]=nativeStatus(e);if(status!==403)throw e;}}
   return {field_id:registration.field_id,originals,evidence_class:'TEST_ONLY',scientificUse:'NOT_GRANTED_BY_INTAKE'};
  }));
  app.get(base+'/pdf-registered-draft-admission',(req,reply)=>run(req,reply,'DRAFT_PDF_CLAIMS',200,async()=>({field_id:registration.field_id,evidence_class:'TEST_ONLY',scientificUse:'NOT_GRANTED_BY_DRAFT'})));
  app.post(base+'/pdf-registered-originals/:slotId/draft-claims',{bodyLimit:1024},(req,reply)=>run(req,reply,'DRAFT_PDF_CLAIMS',200,async scope=>{
   const slotId=originalSlot(req),b=req.body as {page?:number;expected_sha256?:string}|null;
   if(!/^private-pdf-[a-f0-9]{64}$/.test(slotId)||!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']??'')||!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==2||typeof b.page!=='number'||!Number.isSafeInteger(b.page)||b.page<1||b.page>80||typeof b.expected_sha256!=='string'||!(/^[a-f0-9]{64}$/).test(b.expected_sha256))return reject(400,'CUSTOMER_SOURCE_REQUEST_INVALID');
   return draftMetadata(await registration.draftClaims({...scope,slotId,page:b.page,expected_sha256:b.expected_sha256}),b.expected_sha256,b.page);
  }));
 }
 if(pdf){
  const slotFor=(req:FastifyRequest)=>{const id=originalSlot(req),slot=pdf.slots.find(x=>x.slotId===id);if(!slot)return reject(403,'CUSTOMER_SOURCE_SELECTION_DENIED');return slot;};
  // The native resolver must independently authorize these new actions. No
  // body-supplied scope, field, slot creation, source grant or science claim.
  app.get(base+'/pdf-admission',(req,reply)=>run(req,reply,'INTAKE_PDF_ORIGINAL',200,async()=>({
   field_id:pdf.field_id,slots:pdf.slots.map(({slotId,expected_sha256})=>({slotId,expected_sha256})),evidence_class:'TEST_ONLY',scientificUse:'NOT_GRANTED_BY_INTAKE'})));
  // A returning manager can read independently admitted retained metadata without
  // selecting or re-uploading an original. No slot or hash from a denied source
  // is exposed; an unconfirmed storage error is not presented as an empty list.
  app.get(base+'/pdf-originals',(req,reply)=>run(req,reply,'READ_PDF_ORIGINAL',200,async scope=>{
   const originals:ReturnType<typeof pdfMetadata>[]=[];
   for(const slot of pdf.slots){
    try{originals.push(pdfMetadata(slot,await pdf.readOriginal({...scope,slotId:slot.slotId})));}
    catch(e){const [status]=nativeStatus(e);if(status!==403&&status!==404)throw e;}
   }
   return {field_id:pdf.field_id,originals,evidence_class:'TEST_ONLY' as const,scientificUse:'NOT_GRANTED_BY_INTAKE' as const};
  }));
  if(pdf.draftClaims){
   app.get(base+'/pdf-draft-admission',(req,reply)=>run(req,reply,'DRAFT_PDF_CLAIMS',200,async()=>({
    field_id:pdf.field_id,slots:pdf.slots.map(({slotId,expected_sha256})=>({slotId,expected_sha256})),evidence_class:'TEST_ONLY',scientificUse:'NOT_GRANTED_BY_INTAKE'})));
   app.post(base+'/pdf-originals/:slotId/draft-claims',{bodyLimit:1024},(req,reply)=>run(req,reply,'DRAFT_PDF_CLAIMS',200,async scope=>{
    const slot=slotFor(req),b=req.body as {page?:number}|null;
    if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']??'')||!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==1||typeof b.page!=='number'||!Number.isSafeInteger(b.page)||b.page<1||b.page>80)return reject(400,'CUSTOMER_SOURCE_REQUEST_INVALID');
    return draftMetadata(await pdf.draftClaims!({...scope,slotId:slot.slotId,page:b.page}),slot.expected_sha256,b.page);
   }));
  }
  app.get(base+'/pdf-originals/:slotId',(req,reply)=>run(req,reply,'READ_PDF_ORIGINAL',200,async scope=>{
   const slot=slotFor(req);return pdfMetadata(slot,await pdf.readOriginal({...scope,slotId:slot.slotId}));
  }));
  app.post(base+'/pdf-originals/:slotId',{bodyLimit:pdfBodyMax},(req,reply)=>run(req,reply,'INTAKE_PDF_ORIGINAL',201,async scope=>{
   const slot=slotFor(req),bytes=pdfBody(req,slot.expected_sha256);
   return pdfMetadata(slot,await pdf.uploadOriginal({...scope,slotId:slot.slotId,bytes}),bytes);
  }));
 }

}

