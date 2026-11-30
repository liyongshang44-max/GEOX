// Explicit bounded manager execution. No serialized credential or authority rehydration.
// Fresh directory/identity checks do not extend the manager-requested execution deadline.
import {ManagerAuthorityErrorV1,type ManagerAuthorityV1,type ManagerAuthorizerV1} from '../../auth/manager_authority_v1.js';
import {digest} from '../field/soil_csv_p2_v1.js';
import {AdrReviewConsumerErrorV1,type AdrReviewOperationV1,type AdrWriteInputV1,type AdrWriteRequirementsV1} from './adr_review_consumer_v1.js';

export type BoundedExecutionRequestV1={execution_mode:'BOUNDED_ASYNC';max_execution_ms:number};
export function parseBoundedExecutionRequestV1(body:unknown,enabledMax:number|undefined):BoundedExecutionRequestV1|null{
 if(body===undefined)return null;
 if(!body||typeof body!=='object'||Array.isArray(body))throw new AdrReviewConsumerErrorV1('ADR_NATIVE_REQUEST_BODY_INVALID');
 const x=body as Record<string,unknown>,keys=Object.keys(x);
 if(keys.length===0)return null;
 if(keys.length!==2||x.execution_mode!=='BOUNDED_ASYNC'||typeof x.max_execution_ms!=='number'||!Number.isSafeInteger(x.max_execution_ms)||x.max_execution_ms<1000||x.max_execution_ms>300000)throw new AdrReviewConsumerErrorV1('ADR_NATIVE_REQUEST_BODY_INVALID');
 if(!Number.isSafeInteger(enabledMax)||enabledMax===undefined||enabledMax<1000||enabledMax>300000||x.max_execution_ms>enabledMax)throw new AdrReviewConsumerErrorV1('ADR_BOUNDED_EXECUTION_NOT_ADMITTED');
 return {execution_mode:'BOUNDED_ASYNC',max_execution_ms:x.max_execution_ms};
}
export function executionAuthorityIdentityV1(a:ManagerAuthorityV1){
 return digest({actor_id:a.actor_id,tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,action:a.action,credential_ref:a.credential_ref,grant_source_ref:a.grant_source_ref,mapping_version:a.mapping_version});
}
export function assertBoundedExecutionV1(deadline:number,closing:boolean,now=Date.now()){
 if(closing||!Number.isSafeInteger(deadline)||now>=deadline)throw new AdrReviewConsumerErrorV1('ADR_BOUNDED_EXECUTION_STOPPED');
}
export function guardedExecutionAuthorityV1(authority:ManagerAuthorizerV1,deadline:number,closing:()=>boolean):ManagerAuthorizerV1{
 return {...authority,assertCurrent(a,f,act){assertBoundedExecutionV1(deadline,closing());authority.assertCurrent(a,f,act);}};
}
export async function refreshBoundedExecutionAuthorityV1(input:{authority:ManagerAuthorizerV1;credential:string;original:ManagerAuthorityV1;deadline:number;closing:()=>boolean}){
 const {authority,credential,original,deadline,closing}=input;
 assertBoundedExecutionV1(deadline,closing());
 const a=await authority.authorize(credential,original.field_id,'REQUEST_CROP_REVIEW');
 assertBoundedExecutionV1(deadline,closing());
 authority.assertCurrent(a,original.field_id,'REQUEST_CROP_REVIEW');
 if(executionAuthorityIdentityV1(a)!==executionAuthorityIdentityV1(original))throw new ManagerAuthorityErrorV1(403,'MANAGER_AUTHORITY_DENIED');
 return a;
}
export function createBoundedExecutionConsumerV1<T>(input:{authority:ManagerAuthorizerV1;credential:string;original:ManagerAuthorityV1;deadline:number;closing:()=>boolean;write:(a:ManagerAuthorityV1,op:AdrReviewOperationV1,request:AdrWriteInputV1,requirements?:AdrWriteRequirementsV1)=>Promise<T>}){
 return Object.freeze({async write(original:ManagerAuthorityV1,op:AdrReviewOperationV1,request:AdrWriteInputV1,requirements?:AdrWriteRequirementsV1){
  if(original!==input.original)throw new ManagerAuthorityErrorV1(403,'MANAGER_AUTHORITY_DENIED');
  const fresh=await refreshBoundedExecutionAuthorityV1(input);
  return input.write(fresh,op,request,requirements);
 }});
}
