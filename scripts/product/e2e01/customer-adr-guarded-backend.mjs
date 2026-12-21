// Product-side composition for the trusted, in-process ADR guarded port.
const pending = () => Object.assign(new Error('CUSTOMER_SOURCE_SELECTION_DENIED'), {code:'CUSTOMER_SOURCE_SELECTION_DENIED'});

export function createCustomerAdrGuardedBackendV1({resolveGrant, originalPort}={}) {
 if(typeof resolveGrant!=='function'||typeof originalPort?.intakeOriginal!=='function'||
  typeof originalPort?.readbackOriginal!=='function')throw Error('CUSTOMER_ADR_TRUSTED_GUARDED_PORT_REQUIRED');
 const call=action=>async input=>{
  const g=input?.grant;
  if(g?.action!==action||![g.subject,g.organization_id,g.tenant_id,input.slotId].every(x=>typeof x==='string'&&x.length>0)||
   typeof input.assertCurrent!=='function')throw pending();
  const actor=Object.freeze({type:'USER',principalId:g.subject,organizationId:g.organization_id,tenantId:g.tenant_id});
  const assertCurrent=async()=>{await input.assertCurrent();return true;};
  const common={actor,slotId:input.slotId,assertCurrent};
  let result;
  if(action==='INTAKE_ORIGINAL'){
   if(typeof input.original_utf8!=='string')throw pending();
   result=await originalPort.intakeOriginal({...common,bytes:Buffer.from(input.original_utf8,'utf8')});
  }else result=await originalPort.readbackOriginal(common);
  if(!result||result.mediaType!=='text/plain'||result.scientificUse!=='NOT_GRANTED_BY_INTAKE')throw pending();
  const {originalHash,byteLength,mediaType,scientificUse}=result;
  return {originalHash,byteLength,mediaType,scientificUse};
 };
 return Object.freeze({mode:'TEST_ONLY',resolveGrant,uploadOriginal:call('INTAKE_ORIGINAL'),readOriginal:call('READ_ORIGINAL')});
}
