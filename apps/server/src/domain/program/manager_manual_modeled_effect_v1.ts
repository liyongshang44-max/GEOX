// Read-only verification of independently retained TEST_ONLY manual-work
// source facts. This is not a Task/Receipt writer, a manager declaration, a
// stock posting or an actual operating event. No new service or store.
import type {PoolClient} from 'pg';
import {digest} from '../field/soil_csv_p2_v1.js';
import type {ManualWorkRequestPermitV1} from '../../auth/manager_autonomous_draft_authority_v1.js';
import type {readPreseasonSoilWorkV1} from './preseason_soil_work_store_v1.js';
import type {MeasureReviewEventV1} from './manager_measure_review_v1.js';
type Scope=ManualWorkRequestPermitV1['scope'];
type Work=Awaited<ReturnType<typeof readPreseasonSoilWorkV1>>[number];
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'] as const;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const hash=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const ms=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>0;
const qty=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>=0&&Number(v)<=1e9;
const same=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
const source='test-only/independent-manual-modeled-effect/v1',type='independent_manual_modeled_effect_observation_v1';
const kinds=['STOCK_BEFORE','STOCK_AFTER','FIELD_SEED_PLACEMENT'] as const;
type Kind=typeof kinds[number];
export type ManualModeledEffectPermitV1=typeof flags&{
 purpose:'READ_INDEPENDENT_MANUAL_MODELED_EFFECT_TEST_ONLY';status:'ACTIVE';scope:Scope;owner_actor_id:string;manual_request_approval_ref:string;effect_approval_ref:string;source_ref:string;source_version:string;operation_ref:string;
 work_id:string;request_qualification_sha256:string;resource_source_ref:string;seed_lot_code:string;seed_label_sha256:string;seed_quality_source_sha256:string;valid_until_ms:number;
};
export type ManualModeledEffectRawV1=typeof flags&{
 scope:Scope;owner_actor_id:string;work_id:string;request_qualification_sha256:string;manual_request_approval_ref:string;effect_approval_ref:string;source_ref:string;source_version:string;operation_ref:string;resource_source_ref:string;seed_lot_code:string;seed_label_sha256:string;seed_quality_source_sha256:string;
 kind:Kind;unit:'SEEDS';quantity:number;observed_at_ms:number;retained_at_ms:number;operation_completed_at_ms:number|null;
 semantics:'INDEPENDENT_MODEL_ONLY_EXACT_WORK_TRANSFER_NO_OTHER_MOVEMENTS';actual_quantity:null;content_sha256:string;
};
export type ManualModeledEffectPortsV1={
 readCurrentPermit:(tx:Pick<PoolClient,'query'>,scope:Scope,work_id:string)=>Promise<ManualModeledEffectPermitV1|null>;
 assertCurrent:(tx:Pick<PoolClient,'query'>,permit:ManualModeledEffectPermitV1,rows:readonly ManualModeledEffectRawV1[])=>Promise<boolean>;
};
export type VerifiedManualModeledEffectV1=typeof flags&{
 status:'MODELED_EFFECT_VERIFIED_NOT_ACTUAL';semantics:'INDEPENDENT_MODELED_MANUAL_WORK_EFFECT_NOT_ACTUAL_OPERATING_FACT';scope:Scope;owner_actor_id:string;
 work_id:string;review_event_id:string;request_qualification_sha256:string;manual_request_approval_ref:string;effect_approval_ref:string;source_ref:string;source_version:string;operation_ref:string;resource_source_ref:string;seed_lot_code:string;seed_label_sha256:string;
 source_facts:{kind:Kind;fact_id:string;sha256:string}[];operation_completed_at_ms:number;modeled_quantity:number;quantity_unit:'SEEDS';actual_quantity:null;actual_cost:null;actual_operating_fact_written:false;effect_sha256:string;
};
export const manualModeledEffectFactIdV1=(p:Pick<ManualModeledEffectRawV1,'scope'|'source_ref'|'operation_ref'|'kind'>)=>'manual_model_effect_'+digest([p.scope.tenant_id,p.source_ref,p.operation_ref,p.kind]);
const hold=(reason:string)=>({status:'HOLD' as const,reason,actual_quantity:null,actual_cost:null,actual_operating_fact_written:false,...flags});
export function validVerifiedManualModeledEffectV1(e:VerifiedManualModeledEffectV1|undefined,scope:Scope,actor:string,approval:string):e is VerifiedManualModeledEffectV1{
 try{if(!e)return false;const {effect_sha256,...body}=e;
  return same(e.scope,scope)&&e.owner_actor_id===actor&&e.manual_request_approval_ref===approval&&[e.work_id,e.review_event_id,e.effect_approval_ref,e.source_ref,e.source_version,e.operation_ref,e.resource_source_ref].every(id)&&[e.request_qualification_sha256,e.seed_label_sha256,effect_sha256].every(hash)&&effect_sha256===digest(body)&&e.effect_approval_ref!==approval&&typeof e.seed_lot_code==='string'&&e.seed_lot_code.length>0&&e.status==='MODELED_EFFECT_VERIFIED_NOT_ACTUAL'&&e.semantics==='INDEPENDENT_MODELED_MANUAL_WORK_EFFECT_NOT_ACTUAL_OPERATING_FACT'&&e.quantity_unit==='SEEDS'&&qty(e.modeled_quantity)&&e.modeled_quantity>0&&ms(e.operation_completed_at_ms)&&Array.isArray(e.source_facts)&&e.source_facts.length===3&&kinds.every(k=>e.source_facts.filter(x=>x.kind===k&&id(x.fact_id)&&hash(x.sha256)&&x.fact_id===manualModeledEffectFactIdV1({...e,kind:k})).length===1)&&e.actual_quantity===null&&e.actual_cost===null&&e.actual_operating_fact_written===false&&e.test_only===true&&e.production_hold===true&&e.physical_execution===false&&e.action_authority===false;
 }catch{return false;}
}
export async function verifyManagerManualModeledEffectV1(tx:Pick<PoolClient,'query'>,i:{
 scope:Scope;owner_actor_id:string;manualPermit:ManualWorkRequestPermitV1;work:Work;completion:MeasureReviewEventV1;
 seed_lot_code:string;seed_label_sha256:string;ports:ManualModeledEffectPortsV1;clock:()=>number;check:()=>void;
}){
 try{
  const {scope,owner_actor_id,manualPermit,work,completion,ports}=i,origin=work.draft.autonomous_creation,m=origin?.manual_request,release=m?.release,w=origin?.conditional_window,now=i.clock();
  if(!m||!release||!w||completion.input.action!=='COMPLETE'||!completion.input.manual_execution_evidence?.completed_at||!same(scope,manualPermit.scope)||manualPermit.owner_actor_id!==owner_actor_id||manualPermit.approval_ref!==origin.approval_ref||manualPermit.status!=='ACTIVE'||manualPermit.purpose!=='AUTONOMOUS_MANUAL_WORK_REQUEST_TEST_ONLY'||manualPermit.valid_until_ms<=now||work.draft.program_fact_id!==scope.program_fact_id||work.draft.program_id!==scope.program_id||work.draft.season_id!==scope.season_id||!keys.slice(0,4).every(k=>work.draft.scope[k as keyof typeof work.draft.scope]===scope[k])||work.draft.prepared_for_actor_id!==owner_actor_id||work.draft.production_measure?.kind!=='SOWING'||m.quantity_unit!=='SEEDS'||!qty(m.requested_quantity)||m.requested_quantity<=0||completion.work_id!==work.fact_id||completion.program_fact_id!==scope.program_fact_id||completion.season_id!==scope.season_id||completion.basis_fact_id!==origin.basis_fact_id||!id(completion.id)||!id(origin.resource_source_ref)||!hash(i.seed_label_sha256)||typeof i.seed_lot_code!=='string'||!i.seed_lot_code.length)return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_NOT_ESTABLISHED');
  const declared=completion.input.manual_execution_evidence,completed=Date.parse(declared.completed_at!),reportAt=Date.parse(completion.at);
  if(!ms(completed)||!ms(reportAt)||completed<release.released_at_ms||completed<w.start_ms||completed>=w.end_ms||completed>reportAt||reportAt>now||completion.input.actual_on!==declared.completed_at!.slice(0,10)||declared.quantity_unit!=='SEEDS'||!qty(declared.actual_quantity)||declared.actual_quantity<=0)return hold('MANUAL_REQUEST_DECLARED_EFFECT_CONFLICT');
  i.check();const permit=structuredClone(await ports.readCurrentPermit(tx,scope,work.fact_id));
  if(!permit||permit.status!=='ACTIVE'||permit.purpose!=='READ_INDEPENDENT_MANUAL_MODELED_EFFECT_TEST_ONLY'||!same(permit.scope,scope)||permit.owner_actor_id!==owner_actor_id||permit.manual_request_approval_ref!==manualPermit.approval_ref||permit.effect_approval_ref===manualPermit.approval_ref||permit.effect_approval_ref===m.source_ref||permit.work_id!==work.fact_id||permit.request_qualification_sha256!==m.qualification_sha256||permit.resource_source_ref!==origin.resource_source_ref||permit.seed_lot_code!==i.seed_lot_code||permit.seed_label_sha256!==i.seed_label_sha256||permit.seed_quality_source_sha256!==release.seed_quality_source_sha256||![permit.effect_approval_ref,permit.source_ref,permit.source_version,permit.operation_ref].every(id)||!ms(permit.valid_until_ms)||permit.valid_until_ms<=now||permit.valid_until_ms>manualPermit.valid_until_ms||permit.test_only!==true||permit.production_hold!==true||permit.physical_execution!==false||permit.action_authority!==false)return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_PERMISSION_NOT_CURRENT');
  // Find *all* rows for this independently issued operation identity. A
  // conflicting duplicate/other scope is not filtered away into a success.
  const result=await tx.query("SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND record_json#>>'{payload,scope,tenant_id}'=$3 AND ((record_json#>>'{payload,source_ref}'=$4 AND record_json#>>'{payload,operation_ref}'=$5) OR record_json#>>'{payload,work_id}'=$6) LIMIT 4",[source,type,scope.tenant_id,permit.source_ref,permit.operation_ref,work.fact_id]);
  if(result.rows.length!==3)return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_NOT_ESTABLISHED');
  const observations:ManualModeledEffectRawV1[]=[],source_facts:VerifiedManualModeledEffectV1['source_facts']=[];
  for(const row of result.rows){
   const p=row.record_json?.payload as ManualModeledEffectRawV1|undefined;
   if(!p)return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_NOT_ESTABLISHED');
   const {content_sha256,...body}=p;
   if(row.source!==source||row.record_json?.type!==type||!kinds.includes(p.kind)||observations.some(x=>x.kind===p.kind)||row.fact_id!==manualModeledEffectFactIdV1(p)||!hash(content_sha256)||digest(body)!==content_sha256||!same(p.scope,scope)||p.owner_actor_id!==owner_actor_id||p.work_id!==work.fact_id||p.request_qualification_sha256!==m.qualification_sha256||p.manual_request_approval_ref!==manualPermit.approval_ref||p.effect_approval_ref!==permit.effect_approval_ref||p.source_ref!==permit.source_ref||p.source_version!==permit.source_version||p.operation_ref!==permit.operation_ref||p.resource_source_ref!==permit.resource_source_ref||p.seed_lot_code!==permit.seed_lot_code||p.seed_label_sha256!==permit.seed_label_sha256||p.seed_quality_source_sha256!==permit.seed_quality_source_sha256||p.semantics!=='INDEPENDENT_MODEL_ONLY_EXACT_WORK_TRANSFER_NO_OTHER_MOVEMENTS'||p.unit!=='SEEDS'||!qty(p.quantity)||!ms(p.observed_at_ms)||!ms(p.retained_at_ms)||p.observed_at_ms>p.retained_at_ms||p.retained_at_ms>now||new Date(row.occurred_at).getTime()!==p.retained_at_ms||(p.kind==='STOCK_BEFORE'?p.operation_completed_at_ms!==null:p.operation_completed_at_ms!==completed)||p.actual_quantity!==null||p.test_only!==true||p.production_hold!==true||p.physical_execution!==false||p.action_authority!==false)return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_CONFLICT');
   observations.push(p);source_facts.push({kind:p.kind,fact_id:row.fact_id,sha256:content_sha256});
  }
  const before=observations.find(x=>x.kind==='STOCK_BEFORE')!,after=observations.find(x=>x.kind==='STOCK_AFTER')!,field=observations.find(x=>x.kind==='FIELD_SEED_PLACEMENT')!,delta=before.quantity-after.quantity;
  if(before.observed_at_ms<release.released_at_ms||before.observed_at_ms>=completed||before.retained_at_ms>completed||after.observed_at_ms<completed||field.observed_at_ms<completed||!qty(delta)||delta<=0||delta!==field.quantity||delta>m.requested_quantity)return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_CONFLICT');
  if(delta!==declared.actual_quantity)return hold('MANUAL_REQUEST_DECLARED_EFFECT_CONFLICT');
  // The live provider controls custody independently; it may revoke between
  // source read and projection. Re-read exact permit and source assertion.
  if(!await ports.assertCurrent(tx,permit,structuredClone(observations))||digest(await ports.readCurrentPermit(tx,scope,work.fact_id))!==digest(permit)||i.clock()>=permit.valid_until_ms)return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_PERMISSION_NOT_CURRENT');
  i.check();
  const body:Omit<VerifiedManualModeledEffectV1,'effect_sha256'>={status:'MODELED_EFFECT_VERIFIED_NOT_ACTUAL',semantics:'INDEPENDENT_MODELED_MANUAL_WORK_EFFECT_NOT_ACTUAL_OPERATING_FACT',scope,owner_actor_id,work_id:work.fact_id,review_event_id:completion.id,request_qualification_sha256:m.qualification_sha256,manual_request_approval_ref:manualPermit.approval_ref,effect_approval_ref:permit.effect_approval_ref,source_ref:permit.source_ref,source_version:permit.source_version,operation_ref:permit.operation_ref,resource_source_ref:permit.resource_source_ref,seed_lot_code:permit.seed_lot_code,seed_label_sha256:permit.seed_label_sha256,source_facts:source_facts.sort((a,b)=>kinds.indexOf(a.kind)-kinds.indexOf(b.kind)),operation_completed_at_ms:completed,modeled_quantity:delta,quantity_unit:'SEEDS',actual_quantity:null,actual_cost:null,actual_operating_fact_written:false,...flags};
  const effect={...body,effect_sha256:digest(body)};return validVerifiedManualModeledEffectV1(effect,scope,owner_actor_id,manualPermit.approval_ref)?{status:'MODELED_EFFECT_VERIFIED_NOT_ACTUAL' as const,effect}:hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_CONFLICT');
 }catch{return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_UNAVAILABLE');}
}
