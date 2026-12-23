// Product-side composition for the trusted, in-process ADR guarded port.
const pending = () => Object.assign(new Error('CUSTOMER_SOURCE_SELECTION_DENIED'), {code:'CUSTOMER_SOURCE_SELECTION_DENIED'});

export function createCustomerAdrGuardedBackendV1({resolveGrant, originalPort, pdfOriginalPort, pdfDraftPort,pdfRegistrationPort,pdfDynamicReadback,pdfDynamicDraftPort}={}) {
 if(typeof resolveGrant!=='function'||typeof originalPort?.intakeOriginal!=='function'||
  typeof originalPort?.readbackOriginal!=='function')throw Error('CUSTOMER_ADR_TRUSTED_GUARDED_PORT_REQUIRED');
 if(pdfOriginalPort!==undefined&&(typeof pdfOriginalPort.intakeOriginal!=='function'||typeof pdfOriginalPort.readbackOriginal!=='function'))throw Error('CUSTOMER_ADR_TRUSTED_PDF_PORT_REQUIRED');
 if(pdfDraftPort!==undefined&&(!pdfOriginalPort||typeof pdfDraftPort.draftClaims!=='function'))throw Error('CUSTOMER_ADR_TRUSTED_PDF_DRAFT_PORT_REQUIRED');
 if(pdfRegistrationPort!==undefined&&(typeof pdfRegistrationPort.preflight!=='function'||typeof pdfRegistrationPort.registerOriginal!=='function'||typeof pdfDynamicReadback?.listOriginals!=='function'||typeof pdfDynamicReadback?.readOriginal!=='function'||typeof pdfDynamicDraftPort?.draftClaims!=='function')||pdfRegistrationPort===undefined&&(pdfDynamicReadback||pdfDynamicDraftPort))throw Error('CUSTOMER_ADR_TRUSTED_PDF_REGISTRATION_PORT_REQUIRED');
 const registrationCall=(operation,action)=>async input=>{
  const g=input?.grant;if(g?.action!==action||![g.subject,g.organization_id,g.tenant_id].every(x=>typeof x==='string'&&x.length>0)||typeof input.assertCurrent!=='function')throw pending();
  const actor=Object.freeze({type:'USER',principalId:g.subject,organizationId:g.organization_id,tenantId:g.tenant_id}),assertCurrent=async()=>{await input.assertCurrent();return true;};
  if(operation==='draftClaims'){
   if(typeof input.slotId!=='string'||!/^private-pdf-[a-f0-9]{64}$/.test(input.slotId)||!Number.isSafeInteger(input.page)||input.page<1||input.page>80||typeof input.expected_sha256!=='string'||!(/^[a-f0-9]{64}$/).test(input.expected_sha256))throw pending();
   const retained=await pdfDynamicReadback.readOriginal({actor,slotId:input.slotId,assertCurrent});if(retained?.originalHash!=='sha256:'+input.expected_sha256)throw Object.assign(Error('CUSTOMER_SOURCE_VERSION_MISMATCH'),{code:'CUSTOMER_SOURCE_VERSION_MISMATCH'});
   await assertCurrent();return pdfDynamicDraftPort.draftClaims({actor,slotId:input.slotId,assertCurrent,page:input.page});
  }
  if(typeof input.sourceSelection!=='string'||!input.sourceSelection||operation==='registerOriginal'&&typeof input.readBytes!=='function')throw pending();
  const port=operation==='listOriginals'?pdfDynamicReadback:pdfRegistrationPort;
  const method=operation==='listOriginals'&&typeof pdfDynamicReadback.listOriginalsWithReviewStatus==='function'?'listOriginalsWithReviewStatus':operation;
  return port[method]({actor,sourceSelection:input.sourceSelection,assertCurrent,...(operation==='registerOriginal'?{readBytes:input.readBytes}:{})});
 };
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
 return Object.freeze({mode:'TEST_ONLY',resolveGrant,uploadOriginal:call('INTAKE_ORIGINAL'),readOriginal:call('READ_ORIGINAL'),...(pdfOriginalPort?{pdfOriginals:Object.freeze({uploadOriginal:call('INTAKE_PDF_ORIGINAL',true),readOriginal:call('READ_PDF_ORIGINAL',true),...(pdfDraftPort?{draftClaims:call('DRAFT_PDF_CLAIMS',true)}:{})})}:{}),...(pdfRegistrationPort?{pdfRegistration:Object.freeze({preflight:registrationCall('preflight','REGISTER_PDF_ORIGINAL'),registerOriginal:registrationCall('registerOriginal','REGISTER_PDF_ORIGINAL'),listOriginals:registrationCall('listOriginals','READ_PDF_ORIGINAL'),draftClaims:registrationCall('draftClaims','DRAFT_PDF_CLAIMS')})}:{})});
}
