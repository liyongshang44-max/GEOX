// Product host composition for a new customer's normal current plan. The
// independent owner grants only retained reference review within one field;
// the existing trial route supplies the verified current native program.
import type {Pool} from 'pg';
import type {AutonomousNativeScopeV1 as Scope} from '../../auth/manager_autonomous_service_authority_v1.js';
import {validManualWorkRequestScopeDisclosureV1,type ManualWorkRequestScopeDisclosureV1,type ManagerAutonomousProductTrialCompositionV1 as Composition,type ProductTrialConsentV1 as Consent} from '../../services/manager_autonomous_product_trial_v1.js';
type Prepared=Awaited<ReturnType<Composition['prepare']>>;
type FieldScope=Pick<Scope,'tenant_id'|'project_id'|'group_id'|'field_id'>;
export type ReferenceOnlyFieldAdmissionV1={purpose:'CURRENT_FIELD_PLAN_REFERENCE_ONLY_TEST_ONLY';status:'ACTIVE';mode:'TEST_ONLY';production_hold:true;physical_execution:false;action_authority:false;scope:FieldScope;actor_id:string;owner_ref:string;valid_until_ms:number;max_runtime_ms:number;interval_ms:number;continuous_reference?:true;manual_work_request_approval_ref?:string;manual_work_request_scope?:ManualWorkRequestScopeDisclosureV1};
const fieldKeys=['tenant_id','project_id','group_id','field_id'] as const;
const keys=[...fieldKeys,'season_id','program_id','program_fact_id'] as const;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
export function createManagerReferenceOnlyProductTrialCompositionV1(cfg:{
 mode:'TEST_ONLY';isolated_database:true;external_sources_disabled:true;production_hold:true;physical_execution:false;
 pool:Pool;continuous_reference?:true;readGrant:()=>ReferenceOnlyFieldAdmissionV1|null;
 prepareReader:(consent:Consent,current:()=>boolean)=>Promise<Pick<Prepared,'reader'|'close'>&{subscribe?:(notify:(ref:string)=>void)=>()=>void}>;
 onError?:(error:unknown)=>void;clock?:()=>number;
}):Composition{
 if(cfg.continuous_reference!==undefined&&cfg.continuous_reference!==true||cfg.mode!=='TEST_ONLY'||cfg.isolated_database!==true||cfg.external_sources_disabled!==true||cfg.production_hold!==true||cfg.physical_execution!==false||process.env.NODE_ENV==='production')throw Error('REFERENCE_ONLY_ISOLATION_REQUIRED');
 const clock=cfg.clock??Date.now;
 const resolve:Composition['resolve']=(scope,actor)=>{
  const g=cfg.readGrant(),now=clock();
  if(!g||g.continuous_reference!==cfg.continuous_reference||g.purpose!=='CURRENT_FIELD_PLAN_REFERENCE_ONLY_TEST_ONLY'||g.status!=='ACTIVE'||g.mode!=='TEST_ONLY'||g.production_hold!==true||g.physical_execution!==false||g.action_authority!==false||
    !keys.every(k=>id(scope[k]))||!fieldKeys.every(k=>g.scope[k]===scope[k])||!id(actor)||g.actor_id!==actor||!id(g.owner_ref)||
    !Number.isSafeInteger(g.valid_until_ms)||g.valid_until_ms<=now||!Number.isSafeInteger(g.max_runtime_ms)||g.max_runtime_ms<3000||g.max_runtime_ms>3600000||
    !Number.isSafeInteger(g.interval_ms)||g.interval_ms<1000||g.interval_ms>60000||g.manual_work_request_approval_ref!==undefined&&(!cfg.continuous_reference||!id(g.manual_work_request_approval_ref)||g.manual_work_request_approval_ref===g.owner_ref)||g.manual_work_request_scope!==undefined&&(!cfg.continuous_reference||!validManualWorkRequestScopeDisclosureV1(g.manual_work_request_scope,g.manual_work_request_approval_ref)))return null;
  return {scope:{...scope},actor_id:actor,owner_ref:g.owner_ref,valid_until_ms:g.valid_until_ms,max_runtime_ms:g.max_runtime_ms,interval_ms:g.interval_ms,
   reference_only:true,...(cfg.continuous_reference?{continuous_reference:true as const}:{}),...(g.manual_work_request_approval_ref?{manual_work_request_approval_ref:g.manual_work_request_approval_ref}:{}),...(g.manual_work_request_scope?{manual_work_request_scope:structuredClone(g.manual_work_request_scope)}:{}),max_model_water_m3:0,max_model_operations:0,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};
 };
 return {mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,resolve,
 async prepare(c,live){
  const current=()=>{try{const g=resolve(c.scope,c.actor_id);return live()&&!!g&&g.owner_ref===c.owner_ref&&g.continuous_reference===c.continuous_reference&&g.manual_work_request_approval_ref===c.manual_work_request_approval_ref&&g.valid_until_ms>=c.valid_until_ms&&g.max_runtime_ms>=c.valid_until_ms-c.created_at_ms&&g.interval_ms===c.interval_ms&&c.valid_until_ms>clock();}catch{return false;}};
  if(!current()||!id(c.approval_ref)||c.manual_work_request_approval_ref!==undefined&&c.manual_work_request_approval_ref===c.approval_ref||c.test_only!==true||c.production_hold!==true||c.physical_execution!==false||c.reference_only!==true||
   c.max_model_operations!==0||c.max_model_water_m3!==0||c.work_limits!==undefined||c.harvest_observation_limit!==undefined||c.harvest_crop_code!==undefined||c.scenario_calendar!==undefined)throw Error('REFERENCE_ONLY_CONSENT_DENIED');
  const p=await cfg.prepareReader(c,current);
  try{
   const r=p.reader;
   if(!current()||r.pool!==cfg.pool||!keys.every(k=>r.authority.scope[k]===c.scope[k])||r.authority.approval_ref!==c.approval_ref||r.authority.valid_until_ms!==c.valid_until_ms||
      r.sources.mode!=='TEST_ONLY'||r.sources.retained_only!==true||(!c.continuous_reference&&r.planning)||(c.continuous_reference&&!r.planning)||r.planning?.readEngineeringQualifications||r.planning?.readSettledCandidateIds||r.draftAuthority||(c.manual_work_request_approval_ref?r.manualRequest?.authority.permit_approval_ref!==c.manual_work_request_approval_ref||!keys.every(k=>r.manualRequest?.authority.scope[k]===c.scope[k]):!!r.manualRequest))throw Error('REFERENCE_ONLY_READER_DENIED');
   const token=await r.getCredential();
   if(!token||!await r.authority.grantCurrent(token)||!current())throw Error('REFERENCE_ONLY_SERVICE_DENIED');
   if(r.manualRequest){const lease=await r.manualRequest.authority.authorize(token,c.scope);await lease.assertLive();const disclosed=resolve(c.scope,c.actor_id)?.manual_work_request_scope;
    if(disclosed&&!lease.permit.allowed_work.some(w=>w.kind===disclosed.kind&&w.quantity_unit===disclosed.quantity_unit&&w.max_quantity===disclosed.max_quantity))throw Error('REFERENCE_ONLY_MANUAL_SCOPE_DISCLOSURE_MISMATCH');
    if(!current())throw Error('REFERENCE_ONLY_SERVICE_DENIED');}
   return {reader:{...r,getCredential:async()=>current()?r.getCredential():null,sources:{...r.sources,assertCurrent:()=>{if(!current())throw Error('REFERENCE_ONLY_REVOKED');return r.sources.assertCurrent();}}},
    close:()=>p.close(),ports:{clock,virtual:{clock,grantCurrent:async()=>false},async resolveVirtualInputs(){throw Error('REFERENCE_ONLY_NO_WORK');},async applyModeledReceipt(){throw Error('REFERENCE_ONLY_NO_WORK');},subscribe(notify){return c.continuous_reference&&p.subscribe?p.subscribe(notify):()=>{};},onOutcome(){throw Error('REFERENCE_ONLY_NO_WORK');},onError:cfg.onError??(()=>{})}};
  }catch(e){await p.close();throw e;}
 }};
}
