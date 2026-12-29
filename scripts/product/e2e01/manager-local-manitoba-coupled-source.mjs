// Independent current model input for the original Manitoba joint work consumer.
// No candidate, rate, approval to execute, or future observation is supplied by
// this adapter; the original science and native typed work paths own those.
import {isDeepStrictEqual as eq} from 'node:util';
import {createHash} from 'node:crypto';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false};
const scienceFlags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'];
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(z=>Object.hasOwn(x,z));
const ref=x=>typeof x==='string'&&/^TEST_ONLY-[A-Za-z0-9_.:-]{1,100}$/.test(x),sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),ms=x=>Number.isSafeInteger(x)&&x>0,num=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
const iso=x=>new Date(x).toISOString(),seal=x=>({...x,content_sha256:digest(x)}),hash=b=>createHash('sha256').update(b).digest('hex');
const same=(a,b,k=keys)=>k.every(v=>typeof a?.[v]==='string'&&a[v]===b?.[v]);
const clock=(w,t)=>w?.start_ms<=t&&t<w?.end_ms;
const sourceTimes=['approval_ref','source_ref','approved_at_ms','available_at_ms','valid_until_ms'];
const window=(x,a,b)=>exact(x,['start_ms','end_ms'])&&ms(x.start_ms)&&ms(x.end_ms)&&a<=x.start_ms&&x.start_ms<x.end_ms&&x.end_ms<=b;
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
export function validManitobaCoupledSowingSourceV1(a,regional,consent,now=Date.now()){
 try{
  const w=a.current_field,p=a.p_lot,s=a.synchronized_model,f=regional.world.forecast;
  const refs=[regional.workspace_approval_ref,regional.approval_ref,regional.region_approval_ref,regional.lot_approval_ref,regional.temperature_approval_ref,regional.calendar_approval_ref,a.approval_ref,a.nutrient_approval_ref,a.model_work_approval_ref,consent.generic_sowing_approval_ref,consent.generic_spring_band_n_approval_ref,consent.generic_capability_set_approval_ref,w.approval_ref,w.temperature_approval_ref,w.issue_approval_ref,p.approval_ref,s.approval_ref,s.seed_path_approval_ref].filter(Boolean);
  const permission=x=>[x.approval_ref,x.source_ref].every(ref)&&ms(x.approved_at_ms)&&x.approved_at_ms<=now&&ms(x.available_at_ms)&&x.available_at_ms>=x.approved_at_ms&&ms(x.valid_until_ms)&&x.available_at_ms<x.valid_until_ms&&x.valid_until_ms<=a.valid_until_ms;
  return exact(a,['schema','status','workspace_approval_ref','regional_source_approval_ref','nutrient_approval_ref','model_work_approval_ref','approval_ref','valid_until_ms','current_field','p_lot','synchronized_model',...Object.keys(flags)])&&a.schema==='geox.local-owner-manitoba-coupled-sowing-model-sources.v1'&&a.status==='ACTIVE'&&Object.entries(flags).every(([k,v])=>a[k]===v)&&a.workspace_approval_ref===consent.owner_ref&&a.regional_source_approval_ref===regional.approval_ref&&a.model_work_approval_ref===consent.generic_joint_side_band_p_approval_ref&&refs.every(ref)&&new Set(refs).size===refs.length&&ms(a.valid_until_ms)&&now<a.valid_until_ms&&a.valid_until_ms<=Math.min(consent.valid_until_ms,regional.valid_until_ms)&&
  exact(w,[...sourceTimes,'temperature_approval_ref','issue_approval_ref','region','geometry_sha256','modeled_day','window','temperature_depth_cm','observations','seed_depth_cm','seedbed_fine','trafficable','moist_seed_zone','no_frost_risk','no_rain_access_risk','known_issues'])&&permission(w)&&ref(w.temperature_approval_ref)&&ref(w.issue_approval_ref)&&w.region==='CA-MB'&&w.geometry_sha256===regional.world.geometry_sha256&&w.modeled_day===regional.world.calendar.modeled_day&&window(w.window,f.start_at_ms,Math.min(f.end_at_ms,w.valid_until_ms))&&w.available_at_ms<=w.window.start_ms&&w.temperature_depth_cm===10.16&&num(w.seed_depth_cm,3.81,5.08)&&['seedbed_fine','trafficable','moist_seed_zone','no_frost_risk','no_rain_access_risk'].every(k=>typeof w[k]==='boolean')&&
  Array.isArray(w.observations)&&w.observations.length===2&&w.observations.every((v,i)=>exact(v,['available_at_ms','value_c'])&&ms(v.available_at_ms)&&clock(w.window,v.available_at_ms)&&num(v.value_c,-30,60)&&(!i||v.available_at_ms>w.observations[i-1].available_at_ms))&&Array.isArray(w.known_issues)&&w.known_issues.length<=32&&new Set(w.known_issues.map(z=>z.issue_ref)).size===w.known_issues.length&&w.known_issues.every(z=>exact(z,['issue_ref','code'])&&ref(z.issue_ref)&&text(z.code))&&
  exact(p,[...sourceTimes,'lot_code','original_sha256','label'])&&permission(p)&&text(p.lot_code)&&sha(p.original_sha256)&&exact(p.label,['product_label','n_mass_pct','p2o5_mass_pct','k2o_mass_pct','s_mass_pct'])&&text(p.label.product_label)&&p.label.n_mass_pct===0&&p.label.k2o_mass_pct===0&&p.label.s_mass_pct===0&&num(p.label.p2o5_mass_pct,0.000001,100)&&
  exact(s,[...sourceTimes,'seed_path_approval_ref','pair_operation_ref','seed_device_id','p_device_id','seed_original_sha256','p_original_sha256','original_sha256','window','seed_depth_cm','row_spacing_cm','minimum_joint_run_ms','execution_verification_reserve_ms','execution_verification_reserve_semantics'])&&permission(s)&&[s.seed_path_approval_ref,s.pair_operation_ref,s.seed_device_id,s.p_device_id].every(ref)&&s.seed_device_id!==s.p_device_id&&[s.seed_original_sha256,s.p_original_sha256,s.original_sha256].every(sha)&&new Set([s.seed_original_sha256,s.p_original_sha256,s.original_sha256,p.original_sha256]).size===4&&window(s.window,w.window.start_ms,Math.min(w.window.end_ms,s.valid_until_ms))&&s.seed_depth_cm===w.seed_depth_cm&&num(s.row_spacing_cm,1,200)&&ms(s.minimum_joint_run_ms)&&ms(s.execution_verification_reserve_ms)&&s.execution_verification_reserve_ms<=3600000&&s.execution_verification_reserve_semantics==='INDEPENDENT_MODEL_RUN_VERIFICATION_OVERHEAD_NOT_RESERVATION';
 }catch{return false;}
}
export function createManitobaCoupledSowingSourceV1({readAdmission,readRetainedPOriginal,readRetainedSynchronizationOriginal,regional,consent,scope,current,retain,readRecord,readRecords}){
 if(typeof readAdmission!=='function'||typeof readRetainedPOriginal!=='function'||typeof readRetainedSynchronizationOriginal!=='function')return null;
 const field=Object.fromEntries(keys.slice(0,6).map(k=>[k,scope[k]]));let entry=null;
 const grant=()=>{try{const a=structuredClone(readAdmission());return current()&&validManitobaCoupledSowingSourceV1(a,regional,consent)?a:null;}catch{return null;}};
 const live=a=>eq(grant(),a);
 const checkedOriginal=(read,sha256,expected)=>{try{const b=read();return Buffer.isBuffer(b)&&b.length>0&&b.length<=65536&&hash(b)===sha256&&eq(JSON.parse(b.toString('utf8')),expected);}catch{return false;}};
 const validOriginals=a=>{
  const p=a.p_lot,s=a.synchronized_model;
  return checkedOriginal(readRetainedPOriginal,p.original_sha256,{schema:'geox.independent-modeled-fertilizer-lot-original.v1',lot_code:p.lot_code,label:p.label,test_only:true,actual_certification:false})&&checkedOriginal(readRetainedSynchronizationOriginal,s.original_sha256,{schema:'geox.independent-modeled-synchronized-seed-p-support.v1',pair_operation_ref:s.pair_operation_ref,seed_device_id:s.seed_device_id,p_device_id:s.p_device_id,seed_original_sha256:s.seed_original_sha256,p_original_sha256:s.p_original_sha256,seed_depth_cm:s.seed_depth_cm,row_spacing_cm:s.row_spacing_cm,minimum_joint_run_ms:s.minimum_joint_run_ms,execution_verification_reserve_ms:s.execution_verification_reserve_ms,execution_verification_reserve_semantics:s.execution_verification_reserve_semantics,semantics:'INDEPENDENT_MODEL_SYNCHRONIZED_SEED_P_SUPPORT_NOT_ACTUAL',test_only:true,actual_certification:false});
 };
 // This is only a producer scheduling hint. Every actual refresh and
 // every consumer still validates current permission, originals and source
 // records. An installed observation is not a reason to start another
 // transaction, and a missed first observation is never backfilled.
 const due=()=>{
  const a=grant();if(!a)return null;
  const t=Date.now(),w=a.current_field,idx=t>=w.observations[1].available_at_ms?1:t>=w.observations[0].available_at_ms?0:-1;
  if(idx<0||!clock(w.window,t)||t>=w.valid_until_ms||entry&&entry.index===idx&&eq(entry.a,a)||idx===1&&(!entry||entry.index!==0||!eq(entry.a,a)))return null;
  return {a,idx,t};
 };
 async function refresh(tx,prog,regionalEntry){
  const hint=due();if(!hint||!prog||!regionalEntry||!await validOriginals(hint.a)||prog.geometry.boundary_sha256!==regionalEntry.site.boundary_sha256)return null;
  // Byte checks may take time; recompute the exact due event now, not from
  // the outer scheduling hint. Never backdate a skipped first observation.
  const next=due();if(!next||!eq(next.a,hint.a))return null;
  const {a,idx,t}=next,w=a.current_field;
  const ah=digest(a),base={coupled_admission_sha256:ah,boundary_sha256:prog.geometry.boundary_sha256,model_calendar_sha256:regionalEntry.calendar.content_sha256};
  const support=await retain(tx,'MB_COUPLED_CURRENT_TEMPERATURE_SUPPORT',ah,{...base,approval_ref:w.temperature_approval_ref,depth_cm:10.16,source_ref:w.source_ref,semantics:'INDEPENDENT_CURRENT_MODELED_MB_FOUR_INCH_SEEDBED_OBSERVATION_NOT_REAL_MEASUREMENT'});
  // Existing exact immutable retention helper rejects a second write of
  // different bytes; this adapter never backfills an overdue skipped sample.
  const observed_at_ms=Date.now(),raw=await retain(tx,'MB_COUPLED_CURRENT_TEMPERATURE_RAW',{ah,idx},{...base,approval_ref:w.temperature_approval_ref,depth_cm:10.16,value_c:w.observations[idx].value_c,available_at_ms:w.observations[idx].available_at_ms,observed_at_ms,source_support_ref:support.fact_id,source_support_sha256:support.content_sha256});
  const normalized=await retain(tx,'MB_COUPLED_CURRENT_TEMPERATURE_NORMALIZED',{ah,idx},{...base,raw_ref:raw.fact_id,raw_sha256:raw.content_sha256,observed_at_ms,value_c:raw.value_c,unit:'C',depth_cm:10.16});
  let fieldRaw=null,issues=null,lotRaw=null,syncRaw=null;
  if(idx===1){
   fieldRaw=await retain(tx,'MB_COUPLED_CURRENT_FIELD',ah,{...base,approval_ref:w.approval_ref,source_ref:w.source_ref,observed_at_ms,modeled_day:w.modeled_day,raw:{seedbed_fine:w.seedbed_fine,trafficable:w.trafficable,moist_seed_zone:w.moist_seed_zone,no_frost_risk:w.no_frost_risk,no_rain_access_risk:w.no_rain_access_risk,seed_depth_cm:w.seed_depth_cm}});
   issues=await retain(tx,'MB_COUPLED_CURRENT_FIELD_ISSUES',ah,{...base,approval_ref:w.issue_approval_ref,field_support_ref:fieldRaw.fact_id,field_support_sha256:fieldRaw.content_sha256,raw:w.known_issues});
   const p=a.p_lot,y=a.synchronized_model;
   if(t>=p.available_at_ms&&t<p.valid_until_ms)lotRaw=await retain(tx,'MB_COUPLED_P_LOT_ORIGINAL',ah,{...base,approval_ref:p.approval_ref,source_ref:p.source_ref,original_sha256:p.original_sha256,raw:{lot_code:p.lot_code,label:p.label}});
   if(t>=y.available_at_ms&&t<y.valid_until_ms)syncRaw=await retain(tx,'MB_COUPLED_SYNC_MODEL_ORIGINAL',ah,{...base,approval_ref:y.approval_ref,source_ref:y.source_ref,original_sha256:y.original_sha256,raw:{pair_operation_ref:y.pair_operation_ref,seed_device_id:y.seed_device_id,p_device_id:y.p_device_id,seed_original_sha256:y.seed_original_sha256,p_original_sha256:y.p_original_sha256,seed_depth_cm:y.seed_depth_cm,row_spacing_cm:y.row_spacing_cm,minimum_joint_run_ms:y.minimum_joint_run_ms,execution_verification_reserve_ms:y.execution_verification_reserve_ms,execution_verification_reserve_semantics:y.execution_verification_reserve_semantics,window:y.window}});
  }
  if(!live(a))return null;
  return {a,index:idx,raw,normalized,support,previous:idx===1?entry.normalized:null,previousRaw:idx===1?entry.raw:null,fieldRaw,issues,lotRaw,syncRaw,regionalEntry};
 }
 const ready=e=>e&&entry===e&&e.index===1&&live(e.a)&&validOriginals(e.a)&&clock(e.a.current_field.window,Date.now())&&Date.now()<e.a.current_field.valid_until_ms;
 function install(e){if(e)entry=e;}
 async function read(tx,prior){
  const x=entry;if(!ready(x)||!await validOriginals(x.a)||!prior?.site||!prior?.condition||!prior?.seed_quality||!prior?.plan)return null;
  const {a,raw,normalized,previous,previousRaw,fieldRaw,issues,support}=x,w=a.current_field;
  const line=prior.plan.lines?.filter(z=>z.candidate_id==='SOWING_REFERENCE'),slot=line?.[0]?.proposed_window;
  if(line?.length!==1||!slot||!same({...prior.plan.scope,program_fact_id:prior.plan.program_fact_id},scope)||slot.start_ms>w.window.start_ms||slot.end_ms>w.window.end_ms||raw.observed_at_ms<slot.start_ms||previousRaw.observed_at_ms<slot.start_ms||raw.observed_at_ms>=slot.end_ms||prior.condition.fact_id!==line[0].science_window_ref||prior.site.boundary_sha256!==fieldRaw.boundary_sha256||prior.site.model_calendar_sha256!==fieldRaw.model_calendar_sha256||prior.condition.modeled_day!==w.modeled_day)return null;
  const rows=[raw,normalized,previous,previousRaw,fieldRaw,issues,support,x.lotRaw,x.syncRaw].filter(Boolean);if(typeof readRecords==='function'){const retained=await readRecords(tx,rows.map(z=>z.fact_id));if(!retained||rows.some(z=>!eq(retained.get(z.fact_id),z)))return null;}else for(const z of rows)if(!eq(await readRecord(tx,z.fact_id),z))return null;
  const at=rows.map(z=>z.actual_retained_at).sort().at(-1),valid_until=iso(Math.min(a.valid_until_ms,w.valid_until_ms,w.window.end_ms));
  if(Date.parse(valid_until)<slot.end_ms||!ready(x))return null;
  const obs=(n,r)=>({fact_id:n.fact_id,raw_ref:r.fact_id,content_sha256:n.content_sha256,raw_sha256:r.content_sha256,ts_ms:n.observed_at_ms,value:n.value_c});
  const fieldIssue=seal({schema:'geox.current-model-material-field-issue-review.v1',coverage:'ADMITTED_CURRENT_MODEL_FIELD_STATE_ONLY_NOT_REAL_SURVEY',scope,source_ref:issues.fact_id,source_approval_ref:w.issue_approval_ref,source_evidence_sha256:issues.content_sha256,field_support_ref:fieldRaw.fact_id,field_support_sha256:fieldRaw.content_sha256,model_calendar_sha256:fieldRaw.model_calendar_sha256,modeled_day:w.modeled_day,observed_at:iso(fieldRaw.observed_at_ms),actual_retained_at:at,valid_until,known_issues:w.known_issues.map(z=>({...z,evidence_ref:issues.fact_id,evidence_sha256:issues.content_sha256,status:'UNRESOLVED_CURRENT_MATERIAL_ISSUE'})),...scienceFlags});
  const condition=seal({scope:Object.fromEntries(keys.slice(0,4).map(k=>[k,scope[k]])),season_id:scope.season_id,program_id:scope.program_id,program_fact_id:scope.program_fact_id,fact_id:'regional_current_sowing_'+digest([scope,raw.content_sha256,fieldRaw.content_sha256,prior.condition.content_sha256]),issued_at:at,evidence_kind:'CURRENT_OBSERVED_TEST_ONLY',semantics:'INDEPENDENT_CURRENT_MODELED_MB_FOUR_INCH_SEEDBED_OBSERVATION_NOT_REAL_MEASUREMENT',source_ref:fieldRaw.fact_id,source_approval_ref:w.approval_ref,source_evidence_sha256:fieldRaw.content_sha256,prior_condition_fact_id:prior.condition.fact_id,prior_condition_sha256:prior.condition.content_sha256,start:iso(slot.start_ms),end:iso(slot.end_ms),valid_until,actual_observed_at:iso(raw.observed_at_ms),actual_retained_at:at,depth_cm:w.seed_depth_cm,temperature_support_depth_cm:10.16,temperature_support_semantics:'INDEPENDENT_MODELED_TEMPERATURE_AT_4_INCHES_NOT_SEED_DEPTH',soil_temperature_c:raw.value_c,previous_soil_temperature_c:previousRaw.value_c,raw_temperature_depth_required:true,raw_temperature_depth_observations:{semantics:'EXACT_SIMULATED_MB_FOUR_INCH_TEMPERATURE_OBSERVATION_PAIR_TEST_ONLY',source_support_ref:support.fact_id,source_support_sha256:support.content_sha256,depth_cm:10.16,previous:obs(previous,previousRaw),current:obs(normalized,raw)},observed_condition_semantics:'CURRENT_INDEPENDENT_MODELED_FIELD_STATE_NOT_FORECAST',field_support_ref:fieldRaw.fact_id,field_support_sha256:fieldRaw.content_sha256,field_observed_at:iso(fieldRaw.observed_at_ms),modeled_day:w.modeled_day,model_calendar_sha256:fieldRaw.model_calendar_sha256,...fieldRaw.raw,current_material_issue_support:fieldIssue,...scienceFlags});
  return {condition,site:prior.site,seed_quality:prior.seed_quality,source_event_ref:normalized.fact_id,decision_cutoff:at,lotRaw:x.lotRaw,syncRaw:x.syncRaw,admission:a,assertObservedCurrent:v=>ready(x)&&eq(v.condition,condition)&&eq(v.site,prior.site)&&eq(v.seed_quality,prior.seed_quality)&&same(v.scope,scope),assertCurrent:()=>ready(x)};
 }
 return {grant,hasDueObservation:()=>!!due(),refresh,install,read,latestObservationRef:()=>ready(entry)?entry.normalized.fact_id:null,clear(){entry=null;}};
}
