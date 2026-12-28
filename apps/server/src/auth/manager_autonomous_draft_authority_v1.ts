// Additional, independent owner permission for INTERNAL TEST_ONLY production
// reference drafts only. Ordinary service READ delegation does not authorize
// capture or creation, and no HTTP surface receives this authority.
import {isDeepStrictEqual} from 'node:util';
import {ManagerAuthorityErrorV1,type ExternalRefV1,type FormalIdentityPortV1,type ManagerAuthorityV1,type VerifiedAssertion} from './manager_authority_v1.js';
import type {AutonomousNativeScopeV1,createManagerAutonomousServiceAuthorityV1} from './manager_autonomous_service_authority_v1.js';
type ReaderAuthority=ReturnType<typeof createManagerAutonomousServiceAuthorityV1>;
export type AutonomousDraftPermitV1={
 purpose:'AUTONOMOUS_REFERENCE_DRAFT_TEST_ONLY';status:'ACTIVE';test_only:true;production_hold:true;physical_execution:false;action_authority:false;
 scope:AutonomousNativeScopeV1;owner_actor_id:string;service_subject:string;service_issuer:string;principal_kind:'SERVICE_ACCOUNT';
 canonical_tenant_ref:ExternalRefV1;membership_ref:ExternalRefV1;mapping_version:string;approval_ref:string;grant_source_ref:ExternalRefV1;valid_until_ms:number;
 max_drafts_per_revision:number;
};
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const ref=(r:ExternalRefV1)=>!!r&&[r.issuer,r.id,r.version].every(v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=512);
const sameScope=(a:AutonomousNativeScopeV1,b:AutonomousNativeScopeV1)=>['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'].every(k=>id(a?.[k as keyof AutonomousNativeScopeV1])&&a[k as keyof AutonomousNativeScopeV1]===b?.[k as keyof AutonomousNativeScopeV1]);
const deny=()=>new ManagerAuthorityErrorV1(403,'AUTONOMOUS_REFERENCE_DRAFT_DELEGATION_DENIED');
export const autonomousNativeDraftAdmissionV1=()=>process.env.FOP_B10_NATIVE_AUTONOMOUS_DRAFT_TEST_ONLY==='1'&&process.env.FOP_B9_AUTONOMOUS_SEASON_PLAN_TEST_ONLY==='1'&&process.env.FOP_B8_NATIVE_AUTONOMOUS_DISPATCH_TEST_ONLY==='1'&&process.env.FOP_B7_NATIVE_AUTONOMOUS_TEST_ONLY==='1'&&process.env.FOP_B6_SIMULATED_OPERATING_TEST_ONLY==='1'&&process.env.FOP_B1_NATIVE_TEST_ONLY==='1'&&process.env.P6_TEST_ONLY==='1'&&process.env.NODE_ENV!=='production'&&process.env.GEOX_RUNTIME_ENV==='test'&&process.env.GITHUB_ACTIONS==='true'&&process.env.RUNNER_ENVIRONMENT==='github-hosted'&&process.env.GITHUB_EVENT_NAME==='pull_request'&&process.env.GITHUB_REPOSITORY==='liyongshang44-max/farm-decision-workspace'&&process.env.GITHUB_HEAD_REF==='acceptance/fop01b-native-b1-private';
export type ManualWorkRequestPermitV1=Omit<AutonomousDraftPermitV1,'purpose'>&{purpose:'AUTONOMOUS_MANUAL_WORK_REQUEST_TEST_ONLY';isolated_database_name:string;isolated_principal:string;allowed_work:readonly {kind:'SOWING'|'BASE_FERTILIZATION'|'TOP_DRESSING'|'IRRIGATION';quantity_unit:'SEEDS'|'KG_PRODUCT'|'M3_GROSS';max_quantity:number}[];allowed_observations?:readonly {dependency_code:'SEEDBED_UNKNOWN';kind:'INSPECTION';method_ref:string}[]};
const manualLeases=new WeakMap<object,ManualWorkRequestPermitV1>();
export const isIssuedManualWorkRequestLeaseV1=(v:unknown):boolean=>!!v&&typeof v==='object'&&manualLeases.has(v)&&isDeepStrictEqual(manualLeases.get(v),(v as {permit?:unknown}).permit);
type DraftAuthorityConfig<P extends AutonomousDraftPermitV1|ManualWorkRequestPermitV1>={permit:P;readCurrentPermit:()=>P|null;identity:FormalIdentityPortV1;readerAuthority:ReaderAuthority;clock?:()=>number};
export function createManagerAutonomousDraftAuthorityV1(config:DraftAuthorityConfig<AutonomousDraftPermitV1>){return createScopedDraftAuthority(config,autonomousNativeDraftAdmissionV1,'AUTONOMOUS_REFERENCE_DRAFT_TEST_ONLY');}
export function createManagerManualWorkRequestAuthorityV1(config:DraftAuthorityConfig<ManualWorkRequestPermitV1>&{mode:'TEST_ONLY';isolated_database:true;external_sources_disabled:true;production_hold:true;physical_execution:false}){
 const isolation=()=>config.mode==='TEST_ONLY'&&config.isolated_database===true&&config.external_sources_disabled===true&&config.production_hold===true&&config.physical_execution===false&&process.env.NODE_ENV!=='production';
 return createScopedDraftAuthority(config,isolation,'AUTONOMOUS_MANUAL_WORK_REQUEST_TEST_ONLY');
}
function createScopedDraftAuthority<P extends AutonomousDraftPermitV1|ManualWorkRequestPermitV1>(config:DraftAuthorityConfig<P>,admitted:()=>boolean,purpose:P['purpose']){
 if(!admitted())throw deny();
 const now=config.clock??Date.now,p=structuredClone(config.permit);
 const validManual=(v:ManualWorkRequestPermitV1)=>id(v.isolated_database_name)&&id(v.isolated_principal)&&Array.isArray(v.allowed_work)&&(v.allowed_work.length>0||v.allowed_observations?.length===1)&&v.allowed_work.length<=4&&new Set(v.allowed_work.map(x=>x.kind)).size===v.allowed_work.length&&v.allowed_work.every(x=>['SOWING','BASE_FERTILIZATION','TOP_DRESSING','IRRIGATION'].includes(x.kind)&&x.quantity_unit===(x.kind==='SOWING'?'SEEDS':x.kind==='IRRIGATION'?'M3_GROSS':'KG_PRODUCT')&&Number.isFinite(x.max_quantity)&&x.max_quantity>0)&&(v.allowed_observations===undefined||v.allowed_work.length===0&&Array.isArray(v.allowed_observations)&&v.allowed_observations.length===1&&v.allowed_observations.every(x=>x.dependency_code==='SEEDBED_UNKNOWN'&&x.kind==='INSPECTION'&&id(x.method_ref)));
 const valid=(v:P|null):v is P=>!!v&&v.purpose===purpose&&(v.purpose!=='AUTONOMOUS_MANUAL_WORK_REQUEST_TEST_ONLY'||validManual(v))&&v.status==='ACTIVE'&&v.test_only===true&&v.production_hold===true&&v.physical_execution===false&&v.action_authority===false&&v.principal_kind==='SERVICE_ACCOUNT'&&
  sameScope(v.scope,config.readerAuthority.scope)&&id(v.owner_actor_id)&&id(v.service_subject)&&typeof v.service_issuer==='string'&&v.service_issuer.length>0&&v.service_issuer.length<=512&&ref(v.canonical_tenant_ref)&&ref(v.membership_ref)&&ref(v.grant_source_ref)&&id(v.mapping_version)&&id(v.approval_ref)&&
  Number.isSafeInteger(v.valid_until_ms)&&v.valid_until_ms>now()&&v.valid_until_ms<=config.readerAuthority.valid_until_ms&&Number.isSafeInteger(v.max_drafts_per_revision)&&v.max_drafts_per_revision>=1&&v.max_drafts_per_revision<=16;
 if(!valid(p)||config.identity.kind!=='FORMAL_PROVIDER_NEUTRAL_IDENTITY'||typeof config.readCurrentPermit!=='function')throw deny();
 const current=()=>{const v=config.readCurrentPermit();if(!admitted()||!valid(p)||!valid(v)||!isDeepStrictEqual(p,v))throw deny();return v;};
 const verify=async(credential:string,a:ManagerAuthorityV1)=>{
  current();let ctx:unknown,opened=false;
  try{
   ctx=await config.identity.verify(credential,p.canonical_tenant_ref);opened=true;
   const v:VerifiedAssertion=config.identity.authorize(ctx);
   if(v.principal_kind!=='SERVICE_ACCOUNT'||v.subject!==p.service_subject||v.issuer!==p.service_issuer||v.membership_status!=='ACTIVE'||v.mapping_version!==p.mapping_version||
     !isDeepStrictEqual(v.canonical_tenant_ref,p.canonical_tenant_ref)||!isDeepStrictEqual(v.membership_ref,p.membership_ref)||v.credential_ref!==a.credential_ref||! /^(?:sha256:)?[a-f0-9]{64}$/.test(v.credential_ref)||
     Date.parse(v.valid_until)<=now()||!Number.isFinite(Date.parse(v.valid_until)))throw deny();
   current();
  }catch{throw deny();}finally{if(opened)config.identity.invalidate(ctx);}
 };
 // The CAPTURE grant is local to the original basis domain invocation.
 // The caller still has only READ through every general authorizer/HTTP route.
 async function authorize(credential:string,scope:AutonomousNativeScopeV1){
  if(!sameScope(scope,p.scope)||!credential||credential.length>16384)throw deny();
  current();const a=await config.readerAuthority.authorize(credential,scope.field_id,'READ_FIELD_PROGRAM');
  if(a.actor_id!==p.owner_actor_id||a.mapping_version!==p.mapping_version)throw deny();
  await verify(credential,a);
  const captureGrant:ManagerAuthorityV1=Object.freeze({...a,action:'CAPTURE_DECISION_BASIS',grant_source_ref:Object.freeze(structuredClone(p.grant_source_ref)),valid_until_ms:Math.min(a.valid_until_ms,p.valid_until_ms)});
  const check=()=>{current();config.readerAuthority.assertCurrent(a,scope.field_id,'READ_FIELD_PROGRAM');if(captureGrant.valid_until_ms<=now())throw deny();};check();
  const lease=Object.freeze({permit:structuredClone(p),captureGrant,check,async assertLive(){check();await verify(credential,a);check();}});if(p.purpose==='AUTONOMOUS_MANUAL_WORK_REQUEST_TEST_ONLY')manualLeases.set(lease,structuredClone(p as ManualWorkRequestPermitV1));return lease;
 }
 return Object.freeze({scope:Object.freeze(structuredClone(p.scope)),permit_approval_ref:p.approval_ref,authorize});
}
