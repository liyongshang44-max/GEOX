// HELD integration: the normal manager host can pass this reader config to the
// existing autonomous product lifecycle only after real independent I1 source,
// current scientific context, and manager execution/journal authority exist.
// This adapter does not create a pair, scientific context, grant, role or fact.
// It accepts only a read-only SQL principal in the SAME dedicated I1 database.
import {createCustomerAdmittedIrrigationV1} from './customer-admitted-irrigation.mjs';
import {ProgramHoldV1} from '../../../apps/server/src/domain/program/manager_field_program_v1.ts';
const fields=['tenant_id','project_id','group_id','field_id'];
const keys=[...fields,'season_id','program_id','program_fact_id'];
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const exact=(a,b,scopeKeys=keys)=>scopeKeys.every(k=>validId(a?.[k])&&a[k]===b?.[k]);
const held=reason=>Object.freeze({status:'HOLD',reason,readerConfig:null,test_only:true,action_authority:false,production_eligible:false,physical_execution:false});
const notCurrent=()=>{throw new ProgramHoldV1(409,'LOCAL_I1_RETAINED_SOURCE_NOT_CURRENT');};
const fn=x=>typeof x==='function';

// Check the native read credential rather than accepting an asserted role.
// No SQL role or privilege is created. The product/journal writer uses a
// separate independently checked role, never this reader's SQL credential or
// the I1 writer geox_runtime_v1. No source callbacks are consulted here.
export async function verifyManagerLocalI1ReaderPoolV1(pool){
 let c;
 try{
  c=await pool.connect();await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const r=(await c.query(`SELECT current_database() db,session_user::text AS session_role,current_user::text AS role,
    current_setting('transaction_read_only')='on' AS read_only,
    NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls) AS safe,
    pg_has_role(current_user,'geox_runtime_v1','MEMBER') AS i1_writer_member,
    has_schema_privilege(current_user,'public','CREATE') AS public_create,
    (SELECT bool_and(has_table_privilege(current_user,t,'SELECT')) FROM unnest(ARRAY['public.facts','public.twin_fact_visibility_epoch_v1','public.twin_fact_visibility_index_v1']) AS t) AS can_read,
    (SELECT bool_or(has_any_column_privilege(current_user,t,'INSERT,UPDATE') OR has_table_privilege(current_user,t,'DELETE,TRUNCATE,TRIGGER')) FROM unnest(ARRAY['public.facts','public.twin_fact_visibility_epoch_v1','public.twin_fact_visibility_index_v1']) AS t) AS can_write
    FROM pg_roles WHERE rolname=current_user`)).rows;
  const v=r[0];
  if(r.length!==1||v?.db!=='geox_pv02_i1_test')return held('LOCAL_I1_DEDICATED_DATABASE_REQUIRED');
  if(!validId(v.role)||v.role!==v.session_role||v.role==='geox_runtime_v1'||v.read_only!==true||v.safe!==true||v.i1_writer_member!==false||v.public_create!==false||v.can_read!==true||v.can_write!==false)return held('LOCAL_I1_INDEPENDENT_READ_ONLY_ROLE_REQUIRED');
  return Object.freeze({status:'READER_ROLE_VERIFIED',database:v.db,role:v.role,test_only:true,action_authority:false,production_eligible:false});
 }catch{return held('LOCAL_I1_READ_DATABASE_UNAVAILABLE');}
 finally{if(c){await c.query('ROLLBACK').catch(()=>{});c.release();}}
}

export async function prepareManagerLocalI1RetainedBasisV1({pool,profile,readPolicy,consent:suppliedConsent,current,authority,getCredential,source,
 mode,isolated_database,external_sources_disabled,production_hold,physical_execution}={}){
 const consent=structuredClone(suppliedConsent),now=Date.now(),scope=consent?.scope;
 if(process.env.NODE_ENV==='production'||mode!=='TEST_ONLY'||isolated_database!==true||external_sources_disabled!==true||production_hold!==true||physical_execution!==false||
  consent?.test_only!==true||consent.production_hold!==true||consent.physical_execution!==false||
  // The existing reference-only consent cannot silently gain any native work.
  consent.reference_only===true||!Number.isFinite(consent.max_model_water_m3)||consent.max_model_water_m3<=0||
  !Number.isSafeInteger(consent.max_model_operations)||consent.max_model_operations<=0||
  !exact(scope,{...profile?.scope,field_id:profile?.field_id,...Object.fromEntries(keys.slice(4).map(k=>[k,scope?.[k]]))})||
  consent.actor_id!=='fdw_'+profile?.subject||!validId(consent.owner_ref)||!validId(consent.approval_ref)||!Number.isSafeInteger(consent.valid_until_ms)||consent.valid_until_ms<=now||
  !fn(readPolicy)||!fn(current)||!fn(getCredential)||!fn(authority?.assertCurrent)||!fn(authority?.grantCurrent)||!exact(scope,authority?.scope)||
  authority?.approval_ref!==consent.approval_ref||authority?.valid_until_ms!==consent.valid_until_ms||
  source?.mode!=='TEST_ONLY'||source.source_lane!=='SIMULATED_DEV_ONLY'||source.production_hold!==true||source.physical_execution!==false||
  source.action_authority!==false||![source.readAdmissions,source.readContext,source.assertCurrentAdmission].every(fn)){
  return held('LOCAL_I1_INDEPENDENT_MODEL_SOURCE_ADMISSION_REQUIRED');
 }
 const live=()=>{try{return current()===true&&Date.now()<consent.valid_until_ms;}catch{return false;}};
 if(!live())return held('LOCAL_I1_RETAINED_SOURCE_NOT_CURRENT');
 const role=await verifyManagerLocalI1ReaderPoolV1(pool);if(role.status==='HOLD')return role;
 try{const token=await getCredential();if(!token||!live()||!await authority.grantCurrent(token)||!live())return held('LOCAL_I1_SERVICE_READ_AUTHORITY_REQUIRED');}
 catch{return held('LOCAL_I1_SERVICE_READ_AUTHORITY_REQUIRED');}
 const match=(a,p)=>live()&&a?.actor_id===consent.actor_id&&exact(a,scope,fields)&&
  p?.source==='manager/field-program/v1'&&p.fact_id===scope.program_fact_id&&exact(p.payload,scope,keys.slice(0,6));
 const guard=(a,p)=>{if(!match(a,p))notCurrent();authority.assertCurrent(a,scope.field_id,a.action);};
 // Consume exactly the independently supplied MCFT selection/custody bytes.
 // The original native Basis reader performs the in-transaction CAP07
 // exact pair/forecast checks and original scientific applicability evaluation.
 const admitted=createCustomerAdmittedIrrigationV1({testOnly:true,subject:profile.subject,readPolicy,
  readAdmissions(a,p){guard(a,p);return source.readAdmissions(a,p);},
  readContext(hash){if(!live())notCurrent();return source.readContext(hash);},
  assertAuthority(a){if(!live()||a.actor_id!==consent.actor_id||!exact(a,scope,fields))notCurrent();authority.assertCurrent(a,scope.field_id,a.action);},
  assertCurrentAdmission(a,p,row){guard(a,p);
   const ref=row?.selection?.approval_ref;
   return validId(ref)&&ref!==consent.approval_ref&&ref!==consent.owner_ref&&row.program_fact_id===scope.program_fact_id&&
    exact(row.selection.scope,scope,keys.slice(0,5))&&validId(row.selection.scope.zone_id)&&
    source.assertCurrentAdmission(a,p,row)===true&&live();
  }});
 return Object.freeze({status:'PREPARED_READER_ONLY',reason:null,role,readerConfig:{pool,authority,getCredential:async()=>live()?getCredential():null,
  sources:{mode:'TEST_ONLY',retained_only:true,basis:{select:admitted.select,retained:admitted.retained,readProductionScienceInputs:admitted.readInputs},
   assertCurrent(){if(!live())notCurrent();return true;}}},
  test_only:true,action_authority:false,production_eligible:false,physical_execution:false});
}
