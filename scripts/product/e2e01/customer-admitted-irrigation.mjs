// Trusted composition for the existing MCFT native-pair trace and FAO56
// reference consumer. Not a source grant, model, acquisition or browser API.
// Only an independently authorized MCFT source/custody adapter may supply
// these ports. No CLI/JSON policy can instantiate that authority.
import { createHash } from 'node:crypto';
import { customerWorkspaceProfile, customerAdrRouteFieldScopeV1 } from './contract.mjs';
import { digest } from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import { ProgramHoldV1 } from '../../../apps/server/src/domain/program/manager_field_program_v1.ts';

const keys=['tenant_id','project_id','group_id','field_id','season_id','zone_id'];
const sameScope=(a,b,ks=keys)=>ks.every(k=>typeof a?.[k]==='string'&&a[k]===b?.[k]);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const hash=v=>typeof v==='string'&&/^(sha256:)?[a-f0-9]{64}$/.test(v);
const sameHash=(a,b)=>hash(a)&&hash(b)&&a.replace(/^sha256:/,'')===b.replace(/^sha256:/,'');
const time=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const identity=g=>{const {valid_from,valid_until,...rest}=g;return digest(rest);};
const fail=()=>{throw new ProgramHoldV1(409,'CUSTOMER_IRRIGATION_SOURCE_NOT_CURRENT');};
const rawDigest=bytes=>createHash('sha256').update(bytes).digest('hex');
const objectRef=(role,x)=>{
 if(!x||typeof x.ref!=='string'||!x.ref||!hash(x.hash))fail();
 return {role,ref:x.ref,sha256:x.hash};
};

// readAdmissions(a,p): current independently authorized admissions, each
// {mode: 'CURRENT'|'RETAINED', program_fact_id, context_sha256, selection:
// ManagerBasisSourceSelectionV1}. RETAINED is readback preference only.
// assertAuthority(a): existing live manager authority assertion.
// assertCurrentAdmission(a,p,row): must independently verify live scoped
// source/custody permission AND semantic admission of the hash-bound context
// (same field/season/zone, hydraulic support, stage, ET0/depletion). Must return
// true synchronously; a manifest/manager policy alone is not this authority.
// readContext(hex): exact retained bytes, never network; missing => hold.
// The native pair remains is_simulated:true / TRACE_ONLY; its existence alone
// does NOT establish field observations, hydraulic support or qualification.
export function createCustomerAdmittedIrrigationV1({testOnly,subject,readPolicy,readAdmissions,readContext,assertAuthority,assertCurrentAdmission,clock=Date.now}={}){
 if(testOnly!==true||typeof subject!=='string'||![readPolicy,readAdmissions,readContext,assertAuthority,assertCurrentAdmission,clock].every(x=>typeof x==='function'))fail();
 function authority(a,p){
  const policy=readPolicy(),profile=customerWorkspaceProfile(policy,subject),now=clock();
  const access=customerAdrRouteFieldScopeV1(policy,profile,a?.field_id,now);
  if(!access||!a||a.actor_id!=='fdw_'+subject||a.mapping_version!=='fdw-local-mapping-v1'||
    !Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||!['CAPTURE_DECISION_BASIS','READ_DECISION_BASIS'].includes(a.action)||
    !['READ_FIELD_PROGRAM','READ_PRODUCTION_INPUTS','READ_DECISION_BASIS',a.action].every(x=>policy.field_grants.includes(x))||
    !p?.fact_id||p.source!=='manager/field-program/v1'||!sameScope(profile.scope,a,keys.slice(0,3))||
    !sameScope(a,p.payload,keys.slice(0,4)))fail();
  assertAuthority(a);
  return {access,now};
 }
 function rows(a,p){
  const {access,now}=authority(a,p),all=readAdmissions(a,p);
  if(!Array.isArray(all)||all.length>32)fail();
  const result=all.filter(r=>r?.program_fact_id===p.fact_id&&r.selection?.scope?.field_id===a.field_id&&r.selection?.scope?.season_id===p.payload.season_id);
  for(const r of result){
   const g=r.selection;
   if(!['CURRENT','RETAINED'].includes(r.mode)||!sha(r.context_sha256)||!g.mcft||g.adr!==undefined||
    g.purpose!=='TEST_ONLY_TRACE_CAPTURE_AND_READ'||g.actor_id!==a.actor_id||g.mapping_version!==a.mapping_version||
    !sameScope(g.scope,p.payload,keys.slice(0,5))||typeof g.scope.zone_id!=='string'||!g.scope.zone_id||
    !time(g.valid_from)||!time(g.valid_until)||Date.parse(g.valid_from)>now||Date.parse(g.valid_until)<=now||Date.parse(g.valid_until)>access.until||
    assertCurrentAdmission(a,p,r)!==true)fail();
  }
  if(result.filter(r=>r.mode==='CURRENT').length>1||new Set(result.map(r=>identity(r.selection))).size!==result.length)fail();
  return structuredClone(result);
 }
 const current=(a,p)=>rows(a,p).find(r=>r.mode==='CURRENT');
 const select=(a,p)=>current(a,p)?.selection??null;
 const retained=(a,p)=>rows(a,p).filter(r=>r.mode==='RETAINED').map(r=>r.selection);
 function read(a,p,row,trace,evidence){
  const g=row.selection,m=trace?.mcft,x=g.mcft.exact_pair;
  if(!m||trace.approval_ref!==g.approval_ref||trace.selection_identity!==identity(g)||
    trace.authority_state!=='TRACE_ONLY'||trace.action_authority!==false||
    m.action_authority!==false||m.semantics!=='TEST_ONLY_NATIVE_PAIR_TRACE_NOT_DECISION_QUALIFIED'||
    m.freshness!=='NOT_ESTABLISHED'||!sameScope(m.scope,g.scope)||m.runtime_chain_id!==g.mcft.runtime_chain_id||
    m.state_record?.object_ref!==x.state_record_ref||!sameHash(m.state_record?.object_hash,x.state_record_hash)||
    m.forecast_record?.object_ref!==x.forecast_record_ref||!sameHash(m.forecast_record?.object_hash,x.forecast_record_hash))fail();
  const bytes=readContext(row.context_sha256);
  if(!Buffer.isBuffer(bytes)||bytes.length===0||bytes.length>512*1024||rawDigest(bytes)!==row.context_sha256)fail();
  let ctx;try{ctx=JSON.parse(bytes.toString('utf8'));}catch{fail();}
  const cutoff=evidence?.decision_cutoff;
  if(!ctx||ctx.evidence_kind!=='MCFT_AUTHORIZED_TEST_ONLY'||ctx.science_reference_applicability!=='FAO56_STANDARD_REFERENCE_MATCHED'||
    ctx.program_fact_id!==p.fact_id||!sameScope(ctx.scope,g.scope)||
    ctx.state_ref?.ref!==x.state_record_ref||!sameHash(ctx.state_ref?.hash,x.state_record_hash)||
    ctx.forecast_ref?.ref!==x.forecast_record_ref||!sameHash(ctx.forecast_ref?.hash,x.forecast_record_hash)||
    !time(cutoff)||!time(ctx.issued_at)||!time(ctx.valid_until)||ctx.issued_at>cutoff||ctx.valid_until<cutoff||
    Date.parse(g.valid_from)>Date.parse(cutoff)||!Array.isArray(ctx.daily_points)||ctx.daily_points.length<1||ctx.daily_points.length>3)fail();
  const selection=[{role:'irrigation.source_bundle',ref:'sha256:'+row.context_sha256,sha256:row.context_sha256}];
  for(const k of ['state_ref','forecast_ref','hydraulic_support_ref'])selection.push(objectRef('irrigation.'+k,ctx[k]));
  if(ctx.method_comparison!==undefined){
   const {content_sha256,...payload}=ctx.method_comparison??{};
   if(!sameHash(content_sha256,digest(payload))||typeof payload.fact_id!=='string'||!payload.fact_id)fail();
   selection.push({role:'irrigation.method_comparison',ref:payload.fact_id,sha256:content_sha256});
  }
  if(ctx.single_facility_refill_support!==undefined){
   const {content_sha256,...payload}=ctx.single_facility_refill_support??{};
   if(!sameHash(content_sha256,digest(payload))||typeof payload.fact_id!=='string'||!payload.fact_id)fail();
   selection.push({role:'irrigation.single_facility_refill_support',ref:payload.fact_id,sha256:content_sha256});
  }
  for(const [i,d] of ctx.daily_points.entries())for(const k of ['stage_ref','kc_ref','et0_ref','depletion_ref'])selection.push(objectRef('irrigation.daily.'+i+'.'+k,d?.[k]));
  return {inputs:{irrigation:{scope:g.scope,context:ctx}},selection};
 }
 async function readInputs(a,p,evidence,trace,mode,pinned){
  if(!['CAPTURE','CURRENT','REPLAY'].includes(mode))fail();
  const pin=pinned?.find(r=>r.role==='irrigation.source_bundle');
  if(mode==='REPLAY'&&!pin){if(pinned?.length)fail();return null;}
  const available=rows(a,p);
  const row=mode==='REPLAY'?available.find(r=>identity(r.selection)===trace?.selection_identity&&pin?.ref==='sha256:'+r.context_sha256&&sameHash(pin.sha256,r.context_sha256)):available.find(r=>r.mode==='CURRENT');
  if(!row){if(trace?.mcft||pin)fail();return null;}
  const result=read(a,p,row,trace,evidence);
  if(mode==='REPLAY'&&digest(result.selection)!==digest(pinned))fail();
  return {...result,assertCurrent:()=>{
   const latest=rows(a,p).find(r=>identity(r.selection)===identity(row.selection)&&r.context_sha256===row.context_sha256);
   if(!latest||(mode!=='REPLAY'&&latest.mode!=='CURRENT')||digest(read(a,p,latest,trace,evidence))!==digest(result))fail();
  }};
 }
 return Object.freeze({testOnly:true,select,retained,readInputs});
}
