// P6-C3 transport only, ADR @ d63c3058d6b95873e811445920f7302ded980ef3.
// P02 SDK and pilot-host wire contract. No local scientific authority.
import type {ManagerAuthorizerV1,ManagerAuthorityV1} from '../../auth/manager_authority_v1.js';
import {digest,sha256} from '../field/soil_csv_p2_v1.js';

const operations = {
 createDecisionProblem:['/v1/decision-problems','adr.decision-problem.v1','DecisionProblem'],
 createContextDatum:['/v1/context-data','adr.context-datum.v1','ContextDatum'],
 createAuthorizedContextReference:['/v1/context-references','adr.authorized-context-reference.v1','AuthorizedContextReference'],
 resolveContextReference:['/v1/context-references','adr.context-receipt.v1','ResolvedContextDatumReceipt'],
 createContextManifest:['/v1/context-manifests','adr.context-manifest.v1','ContextManifest'],
 executeKnowledgeRetrieval:['/v1/knowledge-retrieval-results','adr.knowledge-retrieval-result.v1','KnowledgeRetrievalResult'],
 createApplicabilityAssessment:['/v1/applicability-assessments','adr.applicability-assessment.v1','ApplicabilityAssessment'],
} as const;
export type AdrReviewOperationV1=keyof typeof operations;
export type AdrRefV1={kind:string;logical_id:string;version:string;semantic_hash:string};
export type AdrPrincipalV1={principal_id:string;type:'USER'|'SERVICE_ACCOUNT';organization_id:string;tenant_id:string;program_ids:string[]};
type Resource=Record<string,unknown>&{contract_version:string};
export type AdrReviewBindingV1={
 authority_scope:{actor_id:string;tenant_id:string;project_id:string;group_id:string;field_id:string;mapping_version:string;credential_ref:string};
 request_sha256:string;principal:AdrPrincipalV1;authorization_ref:AdrRefV1;credential_ref:string;valid_until_ms:number;
};
export type AdrWriteInputV1={logical_id:string;version:string;resource:Resource;idempotency_key:string};
export type AdrWriteReceiptV1={ref:AdrRefV1;resource:Resource;request_sha256:string;wire_body_sha256:string;response_sha256:string;idempotency_key:string;principal:AdrPrincipalV1;authorization_ref:AdrRefV1;native_readback_checkpoint_sha256?:string};
export type AdrPreparedWriteV1={operation:AdrReviewOperationV1;path:string;request_sha256:string;idempotency_key:string;wire_body:string;wire_body_sha256:string;principal:AdrPrincipalV1;authorization_ref:AdrRefV1};
export type AdrReadbackV1={request_sha256:string;wire_body_sha256:string;idempotency_key:string;response_text:string;checkpoint_sha256:string};
export type AdrWriteRequirementsV1={target:{organization_id:string;tenant_id:string};same_runtime_authority?:{principal:AdrPrincipalV1;authorization_ref:AdrRefV1}};
export class AdrReviewConsumerErrorV1 extends Error{
 constructor(public readonly code:string,public readonly httpStatus:number|null=null){super(code);}
}
function fail(code:string,status:number|null=null):never{throw new AdrReviewConsumerErrorV1(code,status);}
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const exact=(x:unknown,keys:string[])=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const str=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.length<=512&&x.trim()===x&&!/[\x00-\x1f\x7f]/.test(x);
function jsonValue(x:unknown,depth=0):boolean{
 if(depth>32)return false;
 if(x===null||typeof x==='string'||typeof x==='boolean')return true;
 if(typeof x==='number')return Number.isFinite(x);
 if(Array.isArray(x))return x.length<=10000&&x.every(v=>jsonValue(v,depth+1));
 return record(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null)&&Object.keys(x).length<=1000&&Object.values(x).every(v=>jsonValue(v,depth+1));
}
function ref(x:unknown,kind:string):x is AdrRefV1{
 return exact(x,['kind','logical_id','version','semantic_hash'])&&record(x)&&x.kind===kind&&str(x.logical_id)&&str(x.version)&&typeof x.semantic_hash==='string'&&/^sha256:[a-f0-9]{64}$/.test(x.semantic_hash);
}
function validPrincipal(x:unknown):x is AdrPrincipalV1{
 return exact(x,['principal_id','type','organization_id','tenant_id','program_ids'])&&record(x)&&str(x.principal_id)&&str(x.organization_id)&&str(x.tenant_id)&&(x.type==='USER'||x.type==='SERVICE_ACCOUNT')&&Array.isArray(x.program_ids)&&x.program_ids.length>0&&x.program_ids.length<=64&&x.program_ids.every(str)&&new Set(x.program_ids).size===x.program_ids.length;
}
export function createAdrReviewConsumerV1(config:{
 baseUrl:string;authority:ManagerAuthorizerV1;
 resolveBinding(input:{manager:ManagerAuthorityV1;operation:AdrReviewOperationV1;request_sha256:string;request:AdrWriteInputV1}):Promise<AdrReviewBindingV1|null>;
 getCredential(ref:string):Promise<string>;timeoutMs?:number;transport?:typeof fetch;
 // Internal journal hook and narrowly scoped persisted native read-only port.
 // No fallback POST, and absence from the native index does not prove no commit.
 onPrepared?(prepared:AdrPreparedWriteV1):Promise<void>;
 readCommittedA08?(prepared:AdrPreparedWriteV1):Promise<AdrReadbackV1|null>;
}){
 const origin=new URL(config.baseUrl);
 if(origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)fail('ADR_HTTPS_ORIGIN_REQUIRED');
 const timeout=config.timeoutMs??5000;
 if(!Number.isSafeInteger(timeout)||timeout<1||timeout>30000||typeof config.resolveBinding!=='function'||typeof config.getCredential!=='function')fail('ADR_CONSUMER_CONFIG_INVALID');
 const transport=config.transport??fetch;
 return Object.freeze({
  async write(manager:ManagerAuthorityV1,operation:AdrReviewOperationV1,input:AdrWriteInputV1,requirements?:AdrWriteRequirementsV1):Promise<AdrWriteReceiptV1>{
   const field=manager.field_id;
   if(!field)fail('ADR_FIELD_REQUIRED');
   config.authority.assertCurrent(manager,field,'REQUEST_CROP_REVIEW');
   if(!Object.hasOwn(operations,operation))fail('ADR_OPERATION_DENIED');
   const [path,contract,kind]=operations[operation];
   if(!exact(input,['logical_id','version','resource','idempotency_key'])||!str(input.logical_id)||!str(input.version)||!str(input.idempotency_key)||!record(input.resource)||input.resource.contract_version!==contract)fail('ADR_REQUEST_CONTRACT_INVALID');
   if(!jsonValue(input))fail('ADR_REQUEST_JSON_INVALID');
   let endpoint:string=path;
   if(operation==='resolveContextReference'){
    const reference=input.resource.reference_ref;
    if(!ref(reference,'AuthorizedContextReference')||!/^[A-Za-z0-9_.:-]+$/.test(reference.logical_id))fail('ADR_REFERENCE_PATH_INVALID');
    endpoint=path+'/'+encodeURIComponent(reference.logical_id)+'/resolutions';
   }
   const serialized=JSON.stringify(input);
   if(Buffer.byteLength(serialized,'utf8')>1_000_000)fail('ADR_REQUEST_TOO_LARGE');
   const request=JSON.parse(serialized) as AdrWriteInputV1,request_sha256=digest({operation,request});
   const found=await config.resolveBinding({manager,operation,request_sha256,request:structuredClone(request)});
   if(!found)fail('ADR_AUTHORITY_BINDING_REQUIRED');
   const binding=structuredClone(found);
   const scope={actor_id:manager.actor_id,tenant_id:manager.tenant_id,project_id:manager.project_id,group_id:manager.group_id,field_id:field,mapping_version:manager.mapping_version,credential_ref:manager.credential_ref};
   const current=()=>{
    config.authority.assertCurrent(manager,field,'REQUEST_CROP_REVIEW');
    if(!Number.isFinite(binding.valid_until_ms)||binding.valid_until_ms<=Date.now()||binding.valid_until_ms>manager.valid_until_ms||
     (requirements&&(binding.principal?.organization_id!==requirements.target.organization_id||binding.principal?.tenant_id!==requirements.target.tenant_id||requirements.same_runtime_authority&&(digest(binding.principal)!==digest(requirements.same_runtime_authority.principal)||digest(binding.authorization_ref)!==digest(requirements.same_runtime_authority.authorization_ref))))||
     binding.request_sha256!==request_sha256||digest(binding.authority_scope)!==digest(scope)||!validPrincipal(binding.principal)||!ref(binding.authorization_ref,'AuthorizationDecisionAudit')||!str(binding.credential_ref))fail('ADR_AUTHORITY_BINDING_DENIED');
   };
   current();
   const token=await config.getCredential(binding.credential_ref);
   if(typeof token!=='string'||!token||token.length>32768||/\s/.test(token))fail('ADR_CREDENTIAL_REQUIRED');
   current();
   const body={logical_id:request.logical_id,version:request.version,principal:binding.principal,authorization_decision_ref:binding.authorization_ref,resource:request.resource};
   const wireBody=JSON.stringify(body),wire_body_sha256=sha256(wireBody);
   const prepared:AdrPreparedWriteV1={operation,path:endpoint,request_sha256,idempotency_key:request.idempotency_key,wire_body:wireBody,wire_body_sha256,principal:binding.principal,authorization_ref:binding.authorization_ref};
   if(config.onPrepared){await config.onPrepared(structuredClone(prepared));current();}
   let response:Response|undefined,recovered:AdrReadbackV1|null=null;
   try{
    response=await transport(new URL(endpoint,origin),{method:'POST',redirect:'error',signal:AbortSignal.timeout(timeout),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','Idempotency-Key':request.idempotency_key},body:wireBody});
   }catch{
    if(operation==='createApplicabilityAssessment'&&config.onPrepared&&config.readCommittedA08){
     try{recovered=await config.readCommittedA08(structuredClone(prepared));}catch{fail('ADR_WRITE_OUTCOME_UNKNOWN');}
     if(!recovered||recovered.request_sha256!==request_sha256||recovered.wire_body_sha256!==wire_body_sha256||recovered.idempotency_key!==request.idempotency_key||typeof recovered.response_text!=='string'||!/^[a-f0-9]{64}$/.test(recovered.checkpoint_sha256))fail('ADR_WRITE_OUTCOME_UNKNOWN');
    }else fail('ADR_WRITE_OUTCOME_UNKNOWN');
   }
   // A failed response does not necessarily mean the remote write did not commit.
   if(response&&response.status!==201){
    if([400,401,403,404,409,422].includes(response.status))fail('ADR_WRITE_REJECTED',response.status);
    fail('ADR_WRITE_OUTCOME_UNKNOWN',response.status);
   }
   try{
    const raw=recovered?recovered.response_text:await response!.text();
    if(raw.length>2_000_000)fail('ADR_RESPONSE_TOO_LARGE');
    const value:unknown=JSON.parse(raw);
    if(!record(value)||!ref(value.ref,kind)||value.ref.logical_id!==request.logical_id||value.ref.version!==request.version||!record(value.resource)||value.resource.contract_version!==contract)fail('ADR_RESPONSE_CONTRACT_INVALID');
    // The write was authorized before transmission. A valid response is a historical
    // fact, not authority for another write or for customer display. Preserve it even
    // if the initiating grant expired in flight; the next write rechecks authority.
    return {ref:value.ref,resource:value.resource as Resource,request_sha256,wire_body_sha256,response_sha256:sha256(raw),idempotency_key:request.idempotency_key,principal:binding.principal,authorization_ref:binding.authorization_ref,...(recovered?{native_readback_checkpoint_sha256:recovered.checkpoint_sha256}:{})};
   }catch{fail('ADR_WRITE_OUTCOME_UNKNOWN',201);}
  }
 });
}
