// Product-side composition for the trusted, in-process ADR guarded port.
const pending = () => Object.assign(new Error('CUSTOMER_SOURCE_SELECTION_DENIED'), {code:'CUSTOMER_SOURCE_SELECTION_DENIED'});

export function createCustomerAdrGuardedBackendV1({resolveGrant, originalPort, pdfOriginalPort, pdfDraftPort}={}) {
 if(typeof resolveGrant!=='function'||typeof originalPort?.intakeOriginal!=='function'||
  typeof originalPort?.readbackOriginal!=='function')throw Error('CUSTOMER_ADR_TRUSTED_GUARDED_PORT_REQUIRED');
 if(pdfOriginalPort!==undefined&&(typeof pdfOriginalPort.intakeOriginal!=='function'||typeof pdfOriginalPort.readbackOriginal!=='function'))throw Error('CUSTOMER_ADR_TRUSTED_PDF_PORT_REQUIRED');
 if(pdfDraftPort!==undefined&&(!pdfOriginalPort||typeof pdfDraftPort.draftClaims!=='function'))throw Error('CUSTOMER_ADR_TRUSTED_PDF_DRAFT_PORT_REQUIRED');
 const call=(action,pdf=false)=>async input=>{
  const g=input?.grant;
  if(g?.action!==action||![g.subject,g.organization_id,g.tenant_id,input.slotId].every(x=>typeof x==='string'&&x.length>0)||
   typeof input.assertCurrent!=='function')throw pending();
  const actor=Object.freeze({type:'USER',principalId:g.subject,organizationId:g.organization_id,tenantId:g.tenant_id});
  const assertCurrent=async()=>{await input.assertCurrent();return true;};
  const common={actor,slotId:input.slotId,assertCurrent};
  if(action==='DRAFT_PDF_CLAIMS'){if(!Number.isSafeInteger(input.page)||input.page<1||input.page>80)throw pending();return pdfDraftPort.draftClaims({...common,page:input.page});}
  let result;
  const port=pdf?pdfOriginalPort:originalPort;
  if(action==='INTAKE_ORIGINAL'||action==='INTAKE_PDF_ORIGINAL'){
   if(pdf?!Buffer.isBuffer(input.bytes):typeof input.original_utf8!=='string')throw pending();
   result=await port.intakeOriginal({...common,bytes:pdf?input.bytes:Buffer.from(input.original_utf8,'utf8')});
  }else result=await port.readbackOriginal(common);
  if(!result||result.mediaType!==(pdf?'application/pdf':'text/plain')||result.scientificUse!=='NOT_GRANTED_BY_INTAKE')throw pending();
  const {originalHash,byteLength,mediaType,scientificUse}=result;
  return {originalHash,byteLength,mediaType,scientificUse};
 };
 return Object.freeze({mode:'TEST_ONLY',resolveGrant,uploadOriginal:call('INTAKE_ORIGINAL'),readOriginal:call('READ_ORIGINAL'),...(pdfOriginalPort?{pdfOriginals:Object.freeze({uploadOriginal:call('INTAKE_PDF_ORIGINAL',true),readOriginal:call('READ_PDF_ORIGINAL',true),...(pdfDraftPort?{draftClaims:call('DRAFT_PDF_CLAIMS',true)}:{})})}:{})});
}
