// Normal manager host: independently permitted synthetic N_TOP reference
// context. The original same-plan raw reader, CBGV evaluator and review-slot
// projector own all inference, quantity and window decisions. No work grant,
// real soil/lab claim, Nmin method crosswalk or scientific qualification.
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {simulatedScenarioCalendarDigestV1} from '../../../apps/server/src/services/manager_simulated_scenario_calendar_v1.ts';
import {customerWorkspaceProfile,customerAdrRouteFieldScopeV1} from './contract.mjs';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'],fieldKeys=keys.slice(0,4);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const same=(a,b,ks=keys)=>ks.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const ms=x=>Number.isSafeInteger(x)&&x>=0;
const iso=x=>new Date(x).toISOString();
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
const safe=x=>Object.entries(flags).every(([k,v])=>x?.[k]===v);
const equal=(a,b)=>digest(a)===digest(b);
const labelKeys=['product_label','form','n_mass_pct','p2o5_mass_pct','k2o_mass_pct','effective_n_fraction'];
const rawSource='test-only/independent-adr-n-top-support/v1',rawType='simulated_adr_n_top_support_v1';
const cert='NOT_ESTABLISHED';
const sampleMetrics=[['sample_nmin','kg_N/ha'],['sample_depth_top','cm'],['sample_depth_bottom','cm'],['sample_row_distance','cm']];
const fail=()=>{throw Error('LOCAL_N_TOP_INDEPENDENT_REFERENCE_NOT_CURRENT');};
export async function prepareManagerLocalScenarioNTopSourceV1({writerPool,pool,profile,readPolicy,consent,current,readAdmission,readSourceAdmission,assertSourceAdmissionCurrent,readPreseasonAdmission,readCurrentProgram,readCurrentThermalIdentity,calendar}={}){
 const model=structuredClone(consent),c=structuredClone(calendar),scope=structuredClone(model?.scope),actor_id='fdw_'+profile?.subject;
 if(process.env.NODE_ENV==='production'||process.env.MCFT_I1_TEST_ONLY!=='1'||!writerPool||!pool||writerPool===pool||!same(scope,scope)||
  model.test_only!==true||model.production_hold!==true||model.physical_execution!==false||model.actor_id!==actor_id||model.reference_only===true||!id(model.approval_ref)||!id(model.owner_ref)||
  !ms(model.valid_until_ms)||!c||!equal(c,model.scenario_calendar)||!same(c.scope,scope,keys.slice(0,6))||c.program_fact_id!==scope.program_fact_id||c.crop_code!=='CORN'||
  ![readPolicy,current,readAdmission,readSourceAdmission,assertSourceAdmissionCurrent,readPreseasonAdmission,readCurrentProgram,readCurrentThermalIdentity].every(f=>typeof f==='function'))fail();
 const hash=simulatedScenarioCalendarDigestV1(c),base=Object.fromEntries(fieldKeys.map(k=>[k,scope[k]]));
 const sourceSnapshot=structuredClone(await readSourceAdmission());
 let closed=false,committed=null,sourceReady=true;
 // All three inputs are independently current owner/source permissions, not
 // an external legal or lab grant issued by the product. The previous base
 // fertilizer is required to be the exact same label/composition because
 // the existing historical reader uses it for the base N credit.
 function permit(){
  try{
   const p=structuredClone(readAdmission()),s=structuredClone(sourceSnapshot),b=structuredClone(readPreseasonAdmission()),now=Date.now();
   const policy=readPolicy(),workspace=customerWorkspaceProfile(policy,profile.subject),access=customerAdrRouteFieldScopeV1(policy,workspace,scope.field_id,now);
   if(closed||!sourceReady||current()!==true||!access||model.valid_until_ms<=now||
    !['READ_FIELD_PROGRAM','READ_PRODUCTION_INPUTS','READ_DECISION_BASIS'].every(k=>policy.field_grants.includes(k))||
    !p||p.schema!=='geox.local-owner-ntop-synthetic-reference.v1'||p.decision!=='AUTHORIZE_N_TOP_SIMULATED_REFERENCE_ONLY'||p.status!=='ACTIVE'||
    p.actor_id!==actor_id||!same(p.scope,scope)||!safe(p)||p.scientific_qualification!==cert||
    !id(p.approval_ref)||!id(p.source_approval_ref)||new Set([model.approval_ref,model.owner_ref,p.approval_ref,p.source_approval_ref]).size!==4||
    !ms(p.approved_at_ms)||!ms(p.valid_until_ms)||p.approved_at_ms>now||p.valid_until_ms<=now||
    !s||assertSourceAdmissionCurrent(structuredClone(s))!==true||!same(s.scope,scope)||s.approval_ref!==p.source_approval_ref||s.mode!=='TEST_ONLY'||s.source_lane!=='SIMULATED_DEV_ONLY'||
    s.production_hold!==true||s.physical_execution!==false||!ms(s.approved_at_ms)||s.approved_at_ms>now||!ms(s.valid_until_ms)||s.valid_until_ms<=now||
    !b||b.schema!=='geox.local-owner-preseason-synthetic-science.v1'||b.decision!=='AUTHORIZE_PRESEASON_SIMULATED_SCIENCE_REFERENCE_ONLY'||b.status!=='ACTIVE'||
    !same(b.scope,scope)||b.actor_id!==actor_id||!safe(b)||b.scientific_qualification!==cert||!id(b.approval_ref)||
    [p.approval_ref,p.source_approval_ref,model.approval_ref,model.owner_ref].includes(b.approval_ref)||!ms(b.approved_at_ms)||b.approved_at_ms>now||
    !ms(b.valid_until_ms)||b.valid_until_ms<=now)return null;
   const w=p.world,site=w?.site,f=w?.fertilizer,g=w?.credit_history;
   if(!w||Object.keys(w).sort().join('|')!==['source_ref','site','sample_device_id','fertilizer','credit_history'].sort().join('|')||typeof w.source_ref!=='string'||!w.source_ref.startsWith('test:')||w.source_ref.length<=5||!id(w.sample_device_id)||w.sample_device_id!==s.sample_device_id||
    JSON.stringify(Object.keys(site??{}).sort())!==JSON.stringify(['reference_applicability','region'])||
    site.region!=='NL'||site.reference_applicability!=='MAIZE_BROADCAST_REFERENCE_CONFIRMED'||
    !f||Object.keys(f).sort().join('|')!==[...labelKeys].sort().join('|')||typeof f.product_label!=='string'||!f.product_label.startsWith('TEST_ONLY ')||
    f.form!=='MINERAL_SINGLE_N'||typeof f.n_mass_pct!=='number'||!Number.isFinite(f.n_mass_pct)||f.n_mass_pct<=0||f.n_mass_pct>100||
    f.p2o5_mass_pct!==0||f.k2o_mass_pct!==0||f.effective_n_fraction!==1||!labelKeys.every(k=>f[k]===b.world?.[k])||
    !g||Object.keys(g).sort().join('|')!==['basis','complete','excludes_sampled_n','residual_n_kg_ha','other_committed_effective_n_kg_ha'].sort().join('|')||
    g.basis!=='BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA'||g.complete!==true||g.excludes_sampled_n!==true||g.residual_n_kg_ha!==0||g.other_committed_effective_n_kg_ha!==0)return null;
   // Original reader discovers the unique raw capability, not a string
   // supplied by a manager. No crosswalk or fabricated representative result.
   const matches=c.bindings.filter(b=>sampleMetrics.every(([m,u])=>b.observations.some(x=>x.metric===m&&x.unit===u)));
   if(matches.length!==1||matches[0].device_id!==w.sample_device_id)return null;
   return {p,s,b,hash:digest(p),sourceHash:digest(s),baseHash:digest(b),until:Math.min(model.valid_until_ms,p.valid_until_ms,s.valid_until_ms,b.valid_until_ms,access.until)};
  }catch{return null;}
 }
 function matches(g,x){return !!g&&!!x&&g.hash===x.hash&&g.sourceHash===x.sourceHash&&g.baseHash===x.baseHash&&g.until===x.until&&Date.now()<g.until;}
 const g=permit();if(!g)fail();
 const p=await readCurrentProgram(),identity=await readCurrentThermalIdentity();
 if(!p||p.fact_id!==scope.program_fact_id||p.source!=='manager/field-program/v1'||!same({...p.payload,program_fact_id:p.fact_id},scope)||
  p.payload.status!=='DRAFT'||p.payload.crop_code!=='CORN'||p.payload.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE'||p.payload.manager_reported_sowing||
  !identity||!same(identity.scope,scope,keys.slice(0,6))||identity.program_fact_id!==p.fact_id||identity.crop_code!=='CORN'||!id(identity.cultivar_id)||!matches(permit(),g))fail();
 // Actual separate read/write custody on the existing isolated runtime DB.
 const roles=await Promise.all([writerPool,pool].map(x=>x.query("SELECT current_database() db,session_user::text sr,current_user::text cr,rolsuper,has_schema_privilege(current_user,'public','CREATE') ddl,has_table_privilege(current_user,'public.facts','INSERT') writing FROM pg_roles WHERE rolname=current_user")));
 const wr=roles[0].rows[0],rd=roles[1].rows[0];
 if(roles.some(x=>x.rows.length!==1)||wr?.db!=='geox_pv02_i1_test'||wr.sr!=='geox_runtime_v1'||wr.cr!==wr.sr||wr.rolsuper!==false||wr.ddl!==false||wr.writing!==true||
  rd?.db!==wr.db||rd.sr!=='geox_i1_isolated_reader_v1'||rd.cr!==rd.sr||rd.rolsuper!==false||rd.ddl!==false||rd.writing!==false||!matches(permit(),g))fail();
 const key={scope,actor_id,owner_permission_sha256:g.hash,raw_source_permission_sha256:g.sourceHash,preseason_permission_sha256:g.baseHash,calendar_sha256:hash,identity};
 const fact_id='test-adr-ntop-'+digest(key);
 const contextAt=actual_retained_at=>{
  const body={...flags,source_lane:'SIMULATED_DEV_ONLY',scope:c.scope,program_fact_id:p.fact_id,calendar_sha256:hash,device_id:g.p.world.sample_device_id,
   semantics:'INDEPENDENT_TEST_ONLY_N_SAMPLE_SUPPORT',representative:true,method:'DIRECT_MODELED_SOIL_SAMPLE',
   approved_at_ms:Date.parse(actual_retained_at),valid_until_ms:g.until,
   source_ref:fact_id,source_approval_ref:g.p.source_approval_ref,owner_permission_sha256:g.hash,actual_retained_at};
  return {...flags,source_lane:'SIMULATED_DEV_ONLY',site:g.p.world.site,fertilizer:g.p.world.fertilizer,credit_history:g.p.world.credit_history,sample_support:{...body,content_sha256:digest(body)}};
 };
 const bodyAt=t=>({...key,...flags,source_lane:'SIMULATED_DEV_ONLY',scientific_qualification:cert,
  semantics:'INDEPENDENT_TEST_ONLY_HISTORICAL_DIRECT_N_REFERENCE_NOT_REAL_LAB_OR_COMMERCIAL_QUALIFICATION',
  approval_ref:g.p.approval_ref,raw_source_approval_ref:g.p.source_approval_ref,actual_retained_at:t,
  source_ref:g.p.world.source_ref,context:contextAt(t)});
 async function read(){
  const rows=(await pool.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[fact_id])).rows;
  if(!rows.length)return undefined;
  const row=rows[0],j=row?.record_json,b=j?.payload;
  if(rows.length!==1||row.fact_id!==fact_id||row.source!==rawSource||j?.type!==rawType||!b)return null;
  const {content_sha256,...body}=b,t=b.actual_retained_at;
  if(typeof t!=='string'||!Number.isFinite(Date.parse(t))||iso(Date.parse(t))!==t||iso(new Date(row.occurred_at).getTime())!==t||
   Date.parse(t)<Math.max(g.p.approved_at_ms,g.s.approved_at_ms,g.b.approved_at_ms)||Date.parse(t)>Date.now()||Date.parse(t)>=g.until||
   !hex(content_sha256)||digest(body)!==content_sha256||!equal(body,bodyAt(t)))return null;
  return b;
 }
 committed=await read();
 if(committed===undefined){
  if(!matches(permit(),g))fail();
  const ts=(await writerPool.query('SELECT clock_timestamp() AS now')).rows[0]?.now,t=iso(new Date(ts).getTime()),body=bodyAt(t);
  if(Date.parse(t)<Math.max(g.p.approved_at_ms,g.s.approved_at_ms,g.b.approved_at_ms)||Date.parse(t)>=g.until||!matches(permit(),g))fail();
  await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',
   [fact_id,t,rawSource,JSON.stringify({type:rawType,schema_version:1,entity:base,payload:{...body,content_sha256:digest(body)}})]);
  committed=await read();
 }
 if(!committed||!matches(permit(),g))fail();
 const context=structuredClone(committed.context);
 const assertCurrent=()=>!!committed&&!closed&&matches(permit(),g)&&equal(context,committed.context);
 // Refresh actual independent source custody through its trusted native
 // adapter. A new binding/permit is not permission to reuse old support.
 async function refresh(){
  try{
   if(closed)return false;
   const next=await readSourceAdmission();
   sourceReady=!!next&&equal(next,sourceSnapshot);
   if(!sourceReady||!matches(permit(),g)){sourceReady=false;return false;}
   return assertCurrent();
  }catch{sourceReady=false;return false;}
 }
 return Object.freeze({context,assertCurrent,refresh,close(){closed=true;committed=null;},proof:{source_ref:fact_id,source_sha256:committed.content_sha256,actual_retained_at:committed.actual_retained_at,program_fact_id:p.fact_id,calendar_sha256:hash,...flags,scientific_qualification:cert}});
}
