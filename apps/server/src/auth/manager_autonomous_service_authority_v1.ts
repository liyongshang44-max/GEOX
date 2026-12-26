// Trusted INTERNAL TEST_ONLY service delegation. This is not an FDW issuer,
// not a public Manager authorizer, and is never registered on HTTP routes.
// A real service assertion must come from an independent formal verifier.
// The owner actor is the delegated data owner, not the authenticated principal.
import {ManagerAuthorityErrorV1,type ExternalRefV1,type FormalIdentityPortV1,type ManagerActionV1,type ManagerAuthorityV1,type VerifiedAssertion} from './manager_authority_v1.js';
export type AutonomousNativeScopeV1={tenant_id:string;project_id:string;group_id:string;field_id:string;season_id:string;program_id:string;program_fact_id:string};
const scopeKeys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'] as const;
const allowed=new Set<ManagerActionV1>(['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY','READ_SOIL_DOCUMENT','READ_HISTORICAL_PRODUCTION']);
const required:ManagerActionV1[]=['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS'];
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const ref=(v:ExternalRefV1|undefined)=>!!v&&[v.issuer,v.id,v.version].every(x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=512);
const sameRef=(a:ExternalRefV1,b:ExternalRefV1)=>ref(a)&&ref(b)&&a.issuer===b.issuer&&a.id===b.id&&a.version===b.version;
const sameScope=(a:AutonomousNativeScopeV1,b:AutonomousNativeScopeV1)=>scopeKeys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const deny=()=>new ManagerAuthorityErrorV1(403,'AUTONOMOUS_NATIVE_DELEGATION_DENIED');
export type AutonomousNativeDelegationV1={
 purpose:'AUTONOMOUS_REFERENCE_READ_TEST_ONLY'; status:'ACTIVE'; test_only:true; production_hold:true;
 scope:AutonomousNativeScopeV1; owner_actor_id:string; service_subject:string; service_issuer:string;
 principal_kind:'SERVICE_ACCOUNT'; canonical_tenant_ref:ExternalRefV1; membership_ref:ExternalRefV1; mapping_version:string;
 approval_ref:string; grant_source_ref:ExternalRefV1; valid_until_ms:number; actions:ManagerActionV1[];
};
export function createManagerAutonomousServiceAuthorityV1(config:{
 delegation:AutonomousNativeDelegationV1;
 // Existing formal-provider neutral verifier; no credentials created here.
 identity:FormalIdentityPortV1;
 // Separate trusted directory's live exact owner delegation, not request JSON.
 readCurrentDelegation:()=>AutonomousNativeDelegationV1|null;
 clock?:()=>number;
}){
 const now=config.clock??Date.now,d=structuredClone(config.delegation);
 const valid=(v:AutonomousNativeDelegationV1|null):v is AutonomousNativeDelegationV1=>!!v&&v.purpose==='AUTONOMOUS_REFERENCE_READ_TEST_ONLY'&&
  v.status==='ACTIVE'&&v.test_only===true&&v.production_hold===true&&v.principal_kind==='SERVICE_ACCOUNT'&&scopeKeys.every(k=>id(v.scope?.[k]))&&
  id(v.owner_actor_id)&&id(v.service_subject)&&typeof v.service_issuer==='string'&&v.service_issuer.length>0&&v.service_issuer.length<=512&&
  ref(v.canonical_tenant_ref)&&ref(v.membership_ref)&&ref(v.grant_source_ref)&&id(v.mapping_version)&&id(v.approval_ref)&&
  Number.isSafeInteger(v.valid_until_ms)&&v.valid_until_ms>now()&&v.valid_until_ms-now()<=86400000&&
  Array.isArray(v.actions)&&v.actions.length<=allowed.size&&new Set(v.actions).size===v.actions.length&&v.actions.every(a=>allowed.has(a))&&required.every(a=>v.actions.includes(a));
 if(config.identity?.kind!=='FORMAL_PROVIDER_NEUTRAL_IDENTITY'||typeof config.readCurrentDelegation!=='function'||!valid(d))throw deny();
 const issued=new WeakMap<object,VerifiedAssertion>();
 const current=(action?:ManagerActionV1)=>{
  const a=config.readCurrentDelegation();
  if(!valid(d)||!valid(a)||!sameScope(a.scope,d.scope)||a.owner_actor_id!==d.owner_actor_id||a.service_subject!==d.service_subject||
   a.service_issuer!==d.service_issuer||a.mapping_version!==d.mapping_version||a.approval_ref!==d.approval_ref||!sameRef(a.canonical_tenant_ref,d.canonical_tenant_ref)||
   !sameRef(a.membership_ref,d.membership_ref)||!sameRef(a.grant_source_ref,d.grant_source_ref)||a.valid_until_ms>d.valid_until_ms||
   a.actions.some(x=>!d.actions.includes(x))||(action!==undefined&&!a.actions.includes(action)))throw deny();
  return a;
 };
 const validate=(assertion:VerifiedAssertion)=>{
  if(assertion.issuer!==d.service_issuer||assertion.subject!==d.service_subject||assertion.principal_kind!=='SERVICE_ACCOUNT'||
   assertion.membership_status!=='ACTIVE'||assertion.mapping_version!==d.mapping_version||!sameRef(assertion.canonical_tenant_ref,d.canonical_tenant_ref)||
   !sameRef(assertion.membership_ref,d.membership_ref)||! /^(?:sha256:)?[a-f0-9]{64}$/.test(assertion.credential_ref)||
   !Number.isFinite(Date.parse(assertion.valid_until))||Date.parse(assertion.valid_until)<=now())throw deny();
 };
 const authorize=async(credential:string,field:string|null,action:ManagerActionV1):Promise<ManagerAuthorityV1>=>{
  if(field!==d.scope.field_id||!allowed.has(action)||typeof credential!=='string'||!credential||credential.length>16384)throw deny();
  current(action);let ctx:unknown,opened=false;
  try{
   ctx=await config.identity.verify(credential,d.canonical_tenant_ref);opened=true;
   const a=structuredClone(config.identity.authorize(ctx));validate(a);
   const approval=current(action),until=Math.min(approval.valid_until_ms,Date.parse(a.valid_until));
   if(until<=now())throw deny();
   const grant=Object.freeze({actor_id:d.owner_actor_id,tenant_id:d.scope.tenant_id,project_id:d.scope.project_id,group_id:d.scope.group_id,field_id:field,
    action,credential_ref:a.credential_ref,grant_source_ref:Object.freeze(structuredClone(approval.grant_source_ref)),mapping_version:a.mapping_version,valid_until_ms:until});
   issued.set(grant,a);return grant;
  }catch{throw deny();}
  finally{if(opened)config.identity.invalidate(ctx);}
 };
 const assertCurrent=(grant:ManagerAuthorityV1,field:string|null,action:ManagerActionV1)=>{
  const assertion=issued.get(grant);if(!assertion||field!==d.scope.field_id||grant.field_id!==field||grant.action!==action||grant.valid_until_ms<=now())throw deny();
  validate(assertion);const a=current(action);
  if(a.valid_until_ms<=now()||!sameRef(grant.grant_source_ref,a.grant_source_ref))throw deny();
 };
 return Object.freeze({scope:Object.freeze(structuredClone(d.scope)),approval_ref:d.approval_ref,valid_until_ms:d.valid_until_ms,authorize,assertCurrent,
  // Explicit check independent of a browser session. Re-verify the provider on
  // every boundary before returning a decision or processing a new event.
  async grantCurrent(credential:string){try{for(const action of required){const grant=await authorize(credential,d.scope.field_id,action);assertCurrent(grant,d.scope.field_id,action);}return true;}catch{return false;}}
 });
}
