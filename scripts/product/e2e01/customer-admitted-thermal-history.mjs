// Retained source admission for the existing Manager plan. No external fetch,
// grant issuance, field-source selection by browser, or model qualification.
// Existing source/custody authority supplies the four callbacks; without
// independently admitted exact bytes this reader returns no source.
import {createHash} from 'node:crypto';
import {customerWorkspaceProfile,customerAdrRouteFieldScopeV1} from './contract.mjs';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_fact_id','boundary_version','boundary_sha256'];
const eq=(a,b,ks=keys)=>ks.every(k=>typeof a?.[k]==='string'&&a[k]===b?.[k]);
const instant=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const fail=()=>{throw Error('CUSTOMER_THERMAL_SOURCE_NOT_CURRENT');};
const sha=b=>createHash('sha256').update(b).digest('hex');
const exactTrue=v=>{if(v instanceof Promise)void v.catch(()=>{});return v===true;};
export function createCustomerAdmittedThermalHistoryV1({testOnly,subject,readPolicy,readAdmissions,readContext,assertAuthority,assertCurrentAdmission,clock=Date.now}={}){
 if(testOnly!==true||typeof subject!=='string'||![readPolicy,readAdmissions,readContext,assertAuthority,assertCurrentAdmission,clock].every(f=>typeof f==='function'))fail();
 function rowFor(a,scope){
  const now=clock(),policy=readPolicy(),profile=customerWorkspaceProfile(policy,subject),land=customerAdrRouteFieldScopeV1(policy,profile,a?.field_id,now);
  if(!land||!a||a.actor_id!=='fdw_'+subject||a.mapping_version!=='fdw-local-mapping-v1'||a.action!=='READ_FIELD_GEOMETRY'||
     !Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||!eq(a,profile.scope,keys.slice(0,3))||
     !eq(a,scope,keys.slice(0,4))||!keys.every(k=>typeof scope?.[k]==='string'&&scope[k].length)||
     !['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'].every(x=>policy.field_grants.includes(x))||!exactTrue(assertAuthority(a)))fail();
  const rows=readAdmissions(a,scope);
  if(!Array.isArray(rows)||rows.length>32)fail();
  const matches=rows.filter(r=>eq(r?.scope,scope));
  if(!matches.length)return null;if(matches.length!==1)fail();
  const row=structuredClone(matches[0]);
  if(row.actor_id!==a.actor_id||row.mapping_version!==a.mapping_version||row.mode!=='TEST_ONLY'||
     typeof row.approval_ref!=='string'||!row.approval_ref||!hash(row.context_sha256)||
     !instant(row.valid_from)||!instant(row.valid_until)||Date.parse(row.valid_from)>now||Date.parse(row.valid_until)<=now||Date.parse(row.valid_until)>land.until||
     !exactTrue(assertCurrentAdmission(a,scope,row)))fail();
  return row;
 }
 function load(row){
  const raw=readContext(row.context_sha256);
  if(!Buffer.isBuffer(raw)||!raw.length||raw.length>1024*1024||sha(raw)!==row.context_sha256)fail();
  let source;try{source=JSON.parse(raw.toString('utf8'));}catch{fail();}
  if(!source||!eq(source.scope,row.scope)||source.approval_ref!==row.approval_ref||
     !instant(source.available_at)||!instant(source.valid_until)||source.valid_until>row.valid_until||
     source.history_semantics!=='FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F'||!Array.isArray(source.days)||source.days.length>732||
     (source.stage_qualification!==undefined&&!source.cultivar_stage_policy))fail();
  // Independent admission covers availability, field-to-temperature spatial
  // qualification, source custody, cultivar-region policy applicability,
  // sowing record, uncertainty and method references. Bytes are immutable.
  return {...source,admitted_context_sha256:row.context_sha256};
 }
 const read=async(a,scope)=>{const row=rowFor(a,scope);return row?load(row):null;};
 const assertCurrent=(a,scope,source)=>{
  const row=rowFor(a,scope);if(!row||source.admitted_context_sha256!==row.context_sha256||
      digest(load(row))!==digest(source))return false;
  return true;
 };
 return Object.freeze({mode:'TEST_ONLY',read,assertCurrent});
}
