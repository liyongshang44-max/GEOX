// Independently permitted isolated model-world scientific source, for the
// normal manager-local I1 host. No manager input table, production source,
// grant issuance, alternative forecast, role provisioning or device action.
// The owner-private TEST_ONLY permit precedes source materialization. Its
// dynamic plan binding is supplied by the trusted isolated runner AFTER the
// normal manager saves a real Program; the binding is not an external grant.
import {createHash} from 'node:crypto';
import {semanticHashV1} from '../../../apps/server/src/domain/twin_runtime/canonical_identity_v1.ts';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {resolveManagerObservedModelMaizeStageKcV1} from '../../../apps/server/src/domain/decision/manager_observed_model_maize_stage_kc_v1.ts';
import {resolveManagerIrrigationStageKcV1} from '../../../apps/server/src/domain/decision/manager_raw_irrigation_composition_v1.ts';
import {validateSingleFacilityRefillSupportV1} from '../../../apps/server/src/domain/agronomy/maize-irrigation-reference-v1.mjs';
import {composeManagerI1AdmittedIrrigationContextV1} from './manager-i1-irrigation-context.mjs';
import {customerWorkspaceProfile,customerAdrRouteFieldScopeV1} from './contract.mjs';
const keys=['tenant_id','project_id','group_id','field_id','season_id','zone_id'];
const full=[...keys,'program_id','program_fact_id'];
const hr=3600000,day=24*hr,iso=t=>new Date(t).toISOString(),text=x=>typeof x==='string'&&x.length>0&&x.trim()===x;
const sha=x=>typeof x==='string'&&/^sha256:[a-f0-9]{64}$/.test(x),same=(a,b,ks=full)=>ks.every(k=>text(a?.[k])&&a[k]===b?.[k]);
const instant=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&iso(Date.parse(x))===x;
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&iso(Date.parse(x+'T00:00:00Z')).slice(0,10)===x;
const decimal=x=>typeof x==='string'&&/^(0|[1-9][0-9]*)\.[0-9]{6}$/.test(x);
const ref=x=>typeof x==='string'&&x.startsWith('test:')&&x.length>5;
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
const held=reason=>({status:'HOLD',reason,...flags});
const seal=b=>({...b,content_sha256:semanticHashV1(b)});
const fieldScope=s=>Object.fromEntries(keys.map(k=>[k,s[k]]));

// One direct closed-hour evaluation reads the three independent ports
// together. Each still performs its original proof/DB and live rechecks.
// The same-H stage coordinator can now join existing work instead of deriving
// it serially for the scientific stage, source custody and native pair.
export async function readDirectI1PublishedInputsV1({selectStage,readSource,readPair,freshPublication}){
 // Only a publication returned by the existing native source in this same
 // invocation may take the short handoff. Recheck stage and original source
 // first; the source owner then verifies the exact publication and native
 // pair in a fresh repository read. Ordinary reads keep their full path.
 if(freshPublication){
  const [stage,source]=await Promise.all([selectStage(),readSource()]);
  return [stage,source,stage?.result&&source?await readPair(freshPublication):null];
 }
 return Promise.all([selectStage(),readSource(),readPair()]);
}


// Explicitly approved world inputs, no chosen stage or decision. Exact
// scope, actor and approval references are independently set by the caller.
export function prepareManagerLocalI1ScientificSourceV1({writerPool,pool,profile,readPolicy,consent,current,scope:suppliedScope,
 readAdmission,readCurrentProgram,readCurrentThermalIdentity,readClosedHourSource,readPublishedPair,assertPublishedPairCurrent,readMethodComparison,assertMethodComparisonCurrent,readSingleFacilitySupport,assertSingleFacilitySupportCurrent,readModeledThermal,assertModeledThermalCurrent,readDirectObservedEvidence,assertDirectObservedEvidenceCurrent,readDirectStandardReference,assertDirectStandardReferenceCurrent}={}){
 const directPorts=[readDirectObservedEvidence,assertDirectObservedEvidenceCurrent,readDirectStandardReference,assertDirectStandardReferenceCurrent],directLane=directPorts.some(x=>x!==undefined);
 const scope=structuredClone(suppliedScope),model=structuredClone(consent),actor='fdw_'+profile?.subject;
 if(process.env.NODE_ENV==='production'||process.env.MCFT_I1_TEST_ONLY!=='1'||!same(scope,scope)||
  !same(scope,model?.scope,full.filter(k=>k!=='zone_id'))||model?.actor_id!==actor||model?.test_only!==true||model.production_hold!==true||model.physical_execution!==false||
  model.reference_only===true||!text(model.approval_ref)||!Number.isSafeInteger(model.valid_until_ms)||
  !writerPool||!pool||writerPool===pool||
  directLane&&(!directPorts.every(x=>typeof x==='function')||readModeledThermal!==undefined||assertModeledThermalCurrent!==undefined)||
  (readModeledThermal!==undefined||assertModeledThermalCurrent!==undefined)&&![readModeledThermal,assertModeledThermalCurrent].every(x=>typeof x==='function')||
  (readSingleFacilitySupport!==undefined||assertSingleFacilitySupportCurrent!==undefined)&&![readSingleFacilitySupport,assertSingleFacilitySupportCurrent].every(x=>typeof x==='function')||
  (readMethodComparison!==undefined||assertMethodComparisonCurrent!==undefined)&&![readMethodComparison,assertMethodComparisonCurrent].every(x=>typeof x==='function')||![readPolicy,current,readAdmission,readCurrentProgram,readCurrentThermalIdentity,readClosedHourSource,readPublishedPair,assertPublishedPairCurrent].every(x=>typeof x==='function'))
  throw Error('I1_SCIENCE_ISOLATED_SOURCE_HOST_REQUIRED');
 const base=fieldScope(scope),modeledLane=typeof readModeledThermal==='function';
 let epoch=0,entry=null,stageBusy=null,directStage=null,directWater=null;
 const clearContext=()=>{epoch++;entry=null;};
 const clear=()=>{clearContext();directStage=null;directWater=null;};
 function permit(){
  try{
   if(current()!==true||Date.now()>=model.valid_until_ms)return null;
   const raw=readAdmission(),p=structuredClone(raw?.science??raw),now=Date.now();
   const policy=readPolicy(),workspace=customerWorkspaceProfile(policy,profile.subject),access=customerAdrRouteFieldScopeV1(policy,workspace,scope.field_id,now);
   if(!access||!p||p.schema!=='geox.local-owner-i1-synthetic-science.v1'||p.decision!=='AUTHORIZE_I1_SIMULATED_SCIENCE_REFERENCE_ONLY'||p.status!=='ACTIVE'||
    !same(p.scope,scope)||p.actor_id!==actor||!text(p.approval_ref)||p.approval_ref===model.approval_ref||p.approval_ref===model.owner_ref||
    !text(p.source_approval_ref)||p.source_approval_ref===p.approval_ref||p.source_approval_ref===model.approval_ref||
    p.test_only!==true||p.production_hold!==true||p.physical_execution!==false||p.action_authority!==false||p.scientific_qualification!=='NOT_ESTABLISHED'||
    !Number.isSafeInteger(p.approved_at_ms)||!Number.isSafeInteger(p.valid_until_ms)||p.approved_at_ms>now||p.valid_until_ms<=now||
    !['READ_FIELD_PROGRAM','READ_PRODUCTION_INPUTS','READ_DECISION_BASIS'].every(k=>policy.field_grants.includes(k)))return null;
   const w=p.world;
   if(!w||w.crop_code!=='CORN'||w.product_type!=='GRAIN_MAIZE'||!text(w.cultivar_id)||
    (directLane?(w.phenology_semantics!=='INDEPENDENT_DIRECT_MODEL_PHENOLOGY_WALL_RELATIVE_FORECAST_ONLY'||![w.source_ref,w.water_use_ref].every(ref)||['thermal_method_id','cultivar_policy_ref','policy','sowing_date','daily_extrema_ref','min_temp_f','max_temp_f'].some(k=>Object.hasOwn(w,k))):
      (!text(w.thermal_method_id)||![w.source_ref,w.cultivar_policy_ref,w.water_use_ref].every(ref)||!w.policy||
    (modeledLane?(!model.scenario_calendar||w.calendar_semantics!=='SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK'||
      ['sowing_date','min_temp_f','max_temp_f','daily_extrema_ref'].some(k=>Object.hasOwn(w,k))):
      (!date(w.sowing_date)||!ref(w.daily_extrema_ref)||!Number.isFinite(w.min_temp_f)||!Number.isFinite(w.max_temp_f)||w.min_temp_f>w.max_temp_f))))||
    !Array.isArray(w.schedule)||!w.schedule.length||!w.mapping||
    w.et0_semantics!=='FAO56_EQUIVALENT_SIM_V1_SCENARIO_ASSUMPTION_NOT_MEASURED'||
    !decimal(w.et0_assumption_mm_hour)||!decimal(w.rain_assumption_mm_hour)||!w.hydraulic||
    !['root_depth_mm','field_capacity_fraction','wilting_point_fraction','saturation_fraction'].every(k=>decimal(w.hydraulic[k])))return null;
   return {p,hash:semanticHashV1(p),until:Math.min(p.valid_until_ms,model.valid_until_ms,access.until)};
  }catch{return null;}
 }
 const permitCurrent=h=>permit()?.hash===h;
 async function writerOK(){
  const r=(await writerPool.query(`SELECT current_database() db,session_user::text session_role,current_user::text role,
    rolsuper,has_schema_privilege(current_user,'public','CREATE') schema_create,
    has_table_privilege(current_user,'public.facts','INSERT') facts_insert
    FROM pg_roles WHERE rolname=current_user`)).rows;
  return r.length===1&&r[0].db==='geox_pv02_i1_test'&&r[0].role==='geox_runtime_v1'&&r[0].session_role===r[0].role&&
   r[0].rolsuper===false&&r[0].schema_create===false&&r[0].facts_insert===true;
 }
 async function readProgram(){
  const p=await readCurrentProgram();
  if(!p||p.source!=='manager/field-program/v1'||p.fact_id!==scope.program_fact_id||p.payload?.status!=='DRAFT'||
   p.payload.crop_code!=='CORN'||p.payload.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE'||
   !same({...p.payload,program_fact_id:p.fact_id},scope,full.filter(k=>k!=='zone_id')))return null;
  return p;
 }
 async function boundary(withCropIdentity=false){
  const x=(await writerPool.query(`SELECT p.updated_ts_ms,p.polygon_geojson_json FROM public.field_index_v1 f
    JOIN public.field_polygon_v1 p ON f.tenant_id=p.tenant_id AND f.field_id=p.field_id
    WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4 AND f.status='ACTIVE' LIMIT 2`,
   keys.slice(0,4).map(k=>scope[k]))).rows;
  if(x.length!==1||!x[0].polygon_geojson_json)return null;
  const boundary_version=String(x[0].updated_ts_ms);
  const native={boundary_version,boundary_sha256:digest(x[0])};
  if(!withCropIdentity)return native;
  // The original crop identity/owner source pins canonical geometry while
  // MCFT's retained raw pair pins the native SQL row. Read both from the
  // same actual row; never replace the MCFT custody identity with the crop pin.
  const geometry=typeof x[0].polygon_geojson_json==='string'?JSON.parse(x[0].polygon_geojson_json):x[0].polygon_geojson_json;
  return {...native,crop_identity_boundary_sha256:digest({geometry,updated_ts_ms:boundary_version})};
 }
 // The consent already owns the isolated model calendar. A separately
 // admitted cultivar policy is stored using the actual wall custody time;
 // its existing catalogue validity dates are only model-calendar labels.
 // No daily values, sowing date, stage or work decision are generated here.
 async function modeledCatalogRecord(grant,id){
  if(!modeledLane||!grant||!id||!permitCurrent(grant.hash))return null;
  const w=grant.p.world,c=model.scenario_calendar;
  if(!c||!date(c.start_day)||!date(c.end_day)||c.start_day>=c.end_day||
   c.start_day<id.season_start||c.end_day>id.season_end||!same(c.scope,scope,[...keys.slice(0,5),'program_id'])||
   c.program_fact_id!==scope.program_fact_id||c.crop_code!==id.crop_code||id.cultivar_id!==w.cultivar_id||id.thermal_method_id!==w.thermal_method_id||
   !Number.isFinite(w.policy?.maturity_gdu)||!Number.isFinite(w.policy?.conservative_r5_reference_min_remaining_gdu)||
   w.policy.maturity_gdu<=0||w.policy.conservative_r5_reference_min_remaining_gdu<=0||w.policy.conservative_r5_reference_min_remaining_gdu>=w.policy.maturity_gdu)
   return null;
  const key={scope,owner_permission_sha256:grant.hash,calendar_sha256:digest(c),current_crop_identity:id,declared_policy_ref:w.cultivar_policy_ref};
  const fact_id='test-adr-policy-'+semanticHashV1(key).slice(7);
  const valid_from=c.start_day+'T00:00:00.000Z',valid_until=iso(Date.parse(c.end_day+'T00:00:00.000Z')+day);
  const policyBody={scope:id.scope,program_fact_id:id.program_fact_id,crop_code:id.crop_code,cultivar_id:id.cultivar_id,
   source_ref:fact_id,test_only:true,source_lane:'SIMULATED_DEV_ONLY',formal_eligible:false,physical_execution:false,
   semantics:'VIRTUAL_CULTIVAR_THERMAL_POLICY_NOT_FIELD_QUALIFICATION',method_id:id.thermal_method_id,available_at:valid_from,policy:w.policy};
  const policy={...policyBody,content_sha256:digest(policyBody)};
  const entryBody={policy,version:'TEST_ONLY-permitted-cultivar-policy-v1',status:'ACTIVE',valid_from,valid_until};
  const catalog={...entryBody,content_sha256:digest(entryBody)};
  const expected={...key,...flags,source_lane:'SIMULATED_DEV_ONLY',
   semantics:'INDEPENDENT_APPROVED_MODELED_CULTIVAR_POLICY_NOT_REAL_FIELD_OR_COMMERCIAL_QUALIFICATION',catalog};
  const read=async()=>{
   const r=(await writerPool.query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[fact_id])).rows;
   if(!r.length)return undefined;
   const rec=r[0]?.record_json,body=rec?.payload;
   if(r.length!==1||r[0].source!=='test-only/independent-adr-modeled-cultivar-policy/v1'||
    rec?.type!=='simulated_adr_modeled_cultivar_policy_v1'||!body)return null;
   const {content_sha256,actual_retained_at,...content}=body;
   if(!sha(content_sha256)||semanticHashV1({...content,actual_retained_at})!==content_sha256||
    semanticHashV1(content)!==semanticHashV1(expected)||!instant(actual_retained_at)||
    iso(new Date(r[0].occurred_at).getTime())!==actual_retained_at||Date.parse(actual_retained_at)<grant.p.approved_at_ms||
    Date.parse(actual_retained_at)>Date.now())return null;
   return {fact_id,body,catalog};
  };
  let old=await read();if(old!==undefined)return old;
  if(!await writerOK()||!permitCurrent(grant.hash))return null;
  const t=(await writerPool.query('SELECT clock_timestamp() AS now')).rows[0]?.now,actual_retained_at=iso(new Date(t).getTime());
  const body=seal({...expected,actual_retained_at});
  if(Date.parse(actual_retained_at)<grant.p.approved_at_ms||!permitCurrent(grant.hash))return null;
  await writerPool.query(`INSERT INTO public.facts(fact_id,occurred_at,source,record_json)
    VALUES($1,$2,'test-only/independent-adr-modeled-cultivar-policy/v1',$3::jsonb) ON CONFLICT(fact_id) DO NOTHING`,
   [fact_id,actual_retained_at,JSON.stringify({type:'simulated_adr_modeled_cultivar_policy_v1',schema_version:1,entity:base,payload:body})]);
  old=await read();return permitCurrent(grant.hash)&&old?old:null;
 }
 async function readModeledThermalCatalog(){
  try{
   const grant=permit(),p=await readProgram(),id=await readCurrentThermalIdentity();
   if(!grant||!p||p.payload.manager_reported_sowing||!id||id.program_fact_id!==p.fact_id||
    !same(id.scope,scope,[...keys.slice(0,5),'program_id']))return [];
   const r=await modeledCatalogRecord(grant,id);
   return r&&permitCurrent(grant.hash)?[structuredClone(r.catalog)]:[];
  }catch{return [];}
 }
 const modeledCurrent=m=>!modeledLane||!!m&&assertModeledThermalCurrent(structuredClone(m))===true;
 // Verify the original controller-owned thermal input; only its exact
 // scenario journal snapshot and durable modeled sowing receipt are used.
 async function modeledThermalAt(H,grant,p,id){
  const m=await readModeledThermal({scope,logical_time:H}),i=m?.input;
  if(!i||!m.calendar||!m.history||!modeledCurrent(m)||!permitCurrent(grant.hash)||
   digest(m.calendar)!==digest(model.scenario_calendar)||p.payload.manager_reported_sowing||
   !same(i.scope,id.scope,[...keys.slice(0,5),'program_id'])||i.program_fact_id!==p.fact_id||
   i.crop_code!==id.crop_code||i.cultivar_id!==id.cultivar_id||i.thermal_method_id!==id.thermal_method_id||
   i.season_start!==id.season_start||i.season_end!==id.season_end||
   i.receipt?.prepared?.approval_ref!==model.approval_ref||i.receipt?.prepared?.program_fact_id!==p.fact_id||
   i.receipt?.prepared?.kind!=='SOWING'||i.receipt?.prepared?.candidate_id!=='SOWING_REFERENCE'||
   i.calendar?.semantics!=='SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK')return null;
  const catalog=await modeledCatalogRecord(grant,id);
  if(!catalog||digest(i.policy)!==digest(catalog.catalog.policy)||!modeledCurrent(m)||!permitCurrent(grant.hash))return null;
  return {snapshot:m,modeled:{input:i,calendar:m.calendar,history:m.history,wall_as_of:H},catalog};
 }
 // Retain one independent model-world raw history record. Its real DB
 // occurred_at/arrival timestamp is now; constituent date labels are only
 // simulated logical days. The record is never inserted into a real weather
 // or operational sowing truth lane and never given historical wall times.
 async function worldRecord(H,grant,id,b,modeledSource=null,direct=null){
  const w=grant.p.world,sowing=w.sowing_date,days=modeledSource||direct?0:(Date.parse(H.slice(0,10)+'T00:00:00Z')-Date.parse(sowing+'T00:00:00Z'))/day;
  if(!modeledSource&&!direct&&(!Number.isInteger(days)||days<1||days>366))return null;
  const calendar=modeledSource||direct?null:Array.from({length:days},(_,i)=>({local_date:iso(Date.parse(sowing+'T00:00:00Z')+i*day).slice(0,10),coverage:'COMPLETE',min_temp_f:w.min_temp_f,max_temp_f:w.max_temp_f}));
  const idSeed={scope,science_approval_ref:grant.p.approval_ref,owner_permission_sha256:grant.hash,logical_time:H,boundary:b,...(modeledSource?{model_snapshot_sha256:digest(modeledSource.snapshot)}:direct?{settled_source_snapshot_sha256:direct.settledSnapshot.content_sha256,phenotype_sha256:direct.phenotype.content_sha256,crop_identity_sha256:digest(direct.cropIdentity)}:{})};
  const fact_id='test-adr-world-'+semanticHashV1(idSeed).slice(7);
  const expected={...idSeed,...flags,source_lane:'SIMULATED_DEV_ONLY',world:w,
   current_crop_identity:id,...(direct?{history_semantics:'INDEPENDENT_DIRECT_MODEL_PHENOLOGY_WALL_RELATIVE_FORECAST_ONLY',model_logical_as_of:direct.settledSnapshot.logical_as_of,modeled_sowing_receipt_id:direct.settledSnapshot.sowing_receipt.receipt_id,modeled_sowing_receipt_sha256:digest(direct.settledSnapshot.sowing_receipt),modeled_sowing_effect_sha256:direct.settledSnapshot.sowing_effect_proof.sowing_effect_sha256,phenotype_source_ref:direct.phenotype.source_ref,phenotype_source_sha256:direct.phenotype.content_sha256}:modeledSource?{
    history_semantics:'ORIGINAL_MODELED_CALENDAR_HISTORY_AND_VERIFIED_SOWING_RECEIPT_NOT_REAL_WEATHER_OR_FIELD_SOWING',
    model_calendar_sha256:digest(modeledSource.modeled.calendar),model_history_sha256:modeledSource.modeled.history.history_sha256,
    model_thermal_input_sha256:digest(modeledSource.modeled.input),model_logical_as_of:modeledSource.modeled.input.calendar.logical_as_of,
    modeled_sowing_receipt_id:modeledSource.modeled.input.receipt.receipt_id,modeled_sowing_receipt_sha256:digest(modeledSource.modeled.input.receipt),
    modeled_cultivar_policy_ref:modeledSource.catalog.fact_id,modeled_cultivar_policy_sha256:modeledSource.catalog.body.content_sha256
   }:{history_semantics:'INDEPENDENT_SIMULATED_LOGICAL_DAILY_EXTREMA_NOT_REAL_WEATHER_OR_FIELD_SOWING',
    sowing_date:sowing,local_time_zone:'UTC',daily_extrema:calendar})};
  const read=async()=>{
   const r=(await writerPool.query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[fact_id])).rows;
   if(!r.length)return undefined;
   const rec=r[0]?.record_json,body=rec?.payload;
   if(r.length!==1||r[0].source!=='test-only/independent-adr-synthetic-world/v1'||rec?.type!=='simulated_adr_crop_world_source_v1'||!body)return null;
   const {content_sha256,actual_retained_at,...content}=body;
   if(!sha(content_sha256)||semanticHashV1({...content,actual_retained_at})!==content_sha256||
    semanticHashV1(content)!==semanticHashV1(expected)||!instant(actual_retained_at)||iso(new Date(r[0].occurred_at).getTime())!==actual_retained_at||
    actual_retained_at>H||Date.parse(actual_retained_at)<grant.p.approved_at_ms)return null;
   return {fact_id,body};
  };
  let old=await read();if(old===null)return null;if(old)return old;
  if(!permitCurrent(grant.hash)||modeledSource&&!modeledCurrent(modeledSource.snapshot)||direct&&!directCurrent(direct)||!await writerOK())return null;
  const t=(await writerPool.query('SELECT clock_timestamp() AS now')).rows[0]?.now,actual_retained_at=iso(new Date(t).getTime());
  if(actual_retained_at>=H||Date.parse(actual_retained_at)<grant.p.approved_at_ms||!permitCurrent(grant.hash))return null;
  const body=seal({...expected,actual_retained_at});
  await writerPool.query(`INSERT INTO public.facts(fact_id,occurred_at,source,record_json)
    VALUES($1,$2,'test-only/independent-adr-synthetic-world/v1',$3::jsonb) ON CONFLICT(fact_id) DO NOTHING`,
   [fact_id,actual_retained_at,JSON.stringify({type:'simulated_adr_crop_world_source_v1',schema_version:1,entity:base,payload:body})]);
  old=await read();return permitCurrent(grant.hash)&&old?old:null;
 }
 const identRef=(raw,path)=>({source_ref:raw.fact_id+':'+path,source_sha256:raw.body.content_sha256});
 // These are input-source field references into the retained world record,
 // independently chosen by the owner. The existing model determines stage;
 // no code supplies a stage value on behalf of the manager.
 const directCurrent=d=>!!d&&assertDirectObservedEvidenceCurrent(structuredClone(d))===true;
 const assertDirectWaterUseCurrent=u=>{try{return directLane&&!!directWater&&permitCurrent(directWater.grantHash)&&directCurrent(directWater.evidence)&&semanticHashV1(u)===semanticHashV1(directWater.waterUse);}catch{return false;}};
 const directProofCurrent=(d,u,k)=>directCurrent(d)&&assertDirectWaterUseCurrent(u)&&assertDirectStandardReferenceCurrent(structuredClone(k),structuredClone(u))===true;
 function assertCurrentSettledStage(stage,snapshot){try{return directLane&&!!directStage&&semanticHashV1(stage)===semanticHashV1(directStage.result)&&digest(snapshot)===digest(directStage.direct.settledSnapshot)&&directProofCurrent(directStage.direct,directStage.cropWaterUse.waterUse,directStage.cropWaterUse.direct.standardReference);}catch{return false;}}
 async function deriveDirect({program,logical_time:H}={}){
  const start=performance.now(),phases={};let previous=start,status='UNAVAILABLE';
  const mark=k=>{const at=performance.now();phases[k]=Math.floor(at-previous);previous=at;};
  const deny=reason=>{status=reason;return held(reason);};
  try{const grant=permit();mark('permit');if(!grant||!instant(H)||!H.endsWith(':00:00.000Z')||Date.parse(H)>=grant.until)return deny('I1_SCIENCE_OWNER_PERMIT_NOT_CURRENT');
  const p=await readProgram();mark('program');const boundaryProof=await boundary(true),w=grant.p.world;mark('boundary');
  if(!p||!boundaryProof||program&&digest(program)!==digest(p)||p.payload.manager_reported_sowing||grant.p.boundary_version!==undefined&&grant.p.boundary_version!==boundaryProof.boundary_version||grant.p.boundary_sha256!==undefined&&grant.p.boundary_sha256!==boundaryProof.crop_identity_boundary_sha256)return deny('I1_SCIENCE_CURRENT_PROGRAM_OR_BOUNDARY_MISMATCH');
  const {crop_identity_boundary_sha256,...b}=boundaryProof;
  const direct=await readDirectObservedEvidence({scope,logical_time:H,program:p}),id=direct?.cropIdentity;mark('direct_read');
  if(!direct)return deny('I1_SCIENCE_DIRECT_MODELED_PHENOLOGY_NOT_CURRENT');
  if(grant.p.boundary_sha256!==undefined&&(!id||id.boundary_version!==b.boundary_version||id.boundary_sha256!==crop_identity_boundary_sha256))return deny('I1_SCIENCE_CURRENT_PROGRAM_OR_BOUNDARY_MISMATCH');
  if(!id||id.cultivar_id!==w.cultivar_id||!direct?.settledSnapshot||!direct?.phenotype||!directCurrent(direct)||!permitCurrent(grant.hash))return deny('I1_SCIENCE_DIRECT_MODELED_PHENOLOGY_NOT_CURRENT');
  mark('direct_current');const raw=await worldRecord(H,grant,id,b,null,direct);mark('world_record');if(!raw||!directCurrent(direct)||!permitCurrent(grant.hash))return deny('I1_SCIENCE_DIRECT_RETAINED_WORLD_NOT_CURRENT');
  const end=iso(Date.parse(H)+72*hr),recorded=raw.body.actual_retained_at;
  const waterUse={scope:base,available_at:recorded,valid_until:end,ref:{ref:'test:'+raw.fact_id+':water-use',hash:raw.body.content_sha256},mapping:w.mapping,schedule:w.schedule};
  directWater={grantHash:grant.hash,evidence:structuredClone(direct),waterUse:structuredClone(waterUse)};
  mark('world_current');const standardReference=await readDirectStandardReference({scope,logical_time:H,settledSnapshot:direct.settledSnapshot,phenotype:direct.phenotype,cropIdentity:id,waterUse});mark('standard_reference');
  if(!standardReference||!directProofCurrent(direct,waterUse,standardReference)||!permitCurrent(grant.hash))return deny('I1_SCIENCE_DIRECT_STANDARD_REFERENCE_NOT_CURRENT');
  mark('standard_current');const cropWaterUse={identity:id,...b,direct:{...direct,standardReference},waterUse,world_source:{fact_id:raw.fact_id,content_sha256:raw.body.content_sha256,actual_retained_at:recorded,semantics:'INDEPENDENT_DIRECT_MODEL_PHENOLOGY_WALL_RELATIVE_FORECAST_ONLY'}};
  // The original resolver's live() synchronously checks the three exact
  // identities and then the water-use/standard proof in one conjunction,
  // both before and after projection. Its final callback already rechecks
  // all three independently current evidence sources via directProofCurrent.
  // Do not repeat the same whole-snapshot current assertion in the first
  // three comparisons; no result is retained across any asynchronous read.
  const stage=resolveManagerObservedModelMaizeStageKcV1({program:p,scope:base,asOf:H,until:end,...direct,waterUse,standardReference,assertSettledCurrent:x=>digest(x)===digest(direct.settledSnapshot),assertPhenotypeCurrent:x=>digest(x)===digest(direct.phenotype),assertCropIdentityCurrent:x=>digest(x)===digest(id),assertWaterUseCurrent:(u,k)=>directProofCurrent(direct,u,k)});
  mark('resolver');if(!stage||!directProofCurrent(direct,waterUse,standardReference)||!permitCurrent(grant.hash))return deny('I1_SCIENCE_DIRECT_STAGE_OR_REVIEWED_KC_UNRESOLVED');
  mark('final_current');const result={status:'STAGE_KC_READY',scope,program_fact_id:p.fact_id,logical_time:H,stage_ref:stage.stageRef,kc_ref:stage.kcRef,crop_stage_code:stage.kc.stage_code,kc_decimal:stage.kc.kc.toFixed(6),crop_water_use_sha256:semanticHashV1(cropWaterUse),world_source_ref:raw.fact_id,world_source_sha256:raw.body.content_sha256,modeledReference:stage.modeledReference,settled_source_snapshot_sha256:stage.settled_source_snapshot_sha256,settled_stage_evidence_sha256:stage.settled_stage_evidence_sha256,settled_stage_method_id:stage.settled_stage_method_id};
  status=result.status;mark('result');return {result,p,grant,raw,cropWaterUse,direct,modeledSource:null};
  }finally{const elapsed=Math.ceil(performance.now()-start);if(elapsed>=1000)console.log('LOCAL_ADR_DIRECT_STAGE_TIMING',JSON.stringify({scope,program_fact_id:scope.program_fact_id,logical_time:H,observed_at_ms:Date.now(),status,elapsed_ms:elapsed,phases_ms:phases,test_only:true,action_authority:false}));}
 }
 async function deriveStage({program,logical_time:H}={}){
  if(directLane)return deriveDirect({program,logical_time:H});
  const grant=permit();
  if(!grant||!instant(H)||!H.endsWith(':00:00.000Z')||Date.parse(H)>=grant.until)return held('I1_SCIENCE_OWNER_PERMIT_NOT_CURRENT');
  const p=await readProgram(),id=await readCurrentThermalIdentity(),b=await boundary(),w=grant.p.world;
  if(!p||program&&(program.fact_id!==p.fact_id||program.source!==p.source||program.occurred_at!==p.occurred_at||digest(program.payload)!==digest(p.payload))||!id||!b||!permitCurrent(grant.hash)||
   id.program_fact_id!==scope.program_fact_id||!same(id.scope,scope,[...keys.slice(0,5),'program_id'])||
   id.crop_code!==p.payload.crop_code||id.cultivar_id!==w.cultivar_id||id.thermal_method_id!==w.thermal_method_id||
   p.payload.crop_skill_snapshot?.thermal_method_id!==id.thermal_method_id||!date(id.season_start)||!date(id.season_end)||
   (modeledLane?!!p.payload.manager_reported_sowing:
    (w.sowing_date<id.season_start||H.slice(0,10)>id.season_end||
     p.payload.manager_reported_sowing?.earliest_date!==w.sowing_date||p.payload.manager_reported_sowing?.latest_date!==w.sowing_date))||
   grant.p.boundary_version!==undefined&&grant.p.boundary_version!==b.boundary_version||
   grant.p.boundary_sha256!==undefined&&grant.p.boundary_sha256!==b.boundary_sha256)
   return held('I1_SCIENCE_CURRENT_CROP_SEED_SOWING_OR_BOUNDARY_MISMATCH');
  const modeledSource=modeledLane?await modeledThermalAt(H,grant,p,id):null;
  if(modeledLane&&!modeledSource)return held('I1_SCIENCE_MODELED_EXACT_SOWING_HISTORY_NOT_CURRENT');
  const raw=await worldRecord(H,grant,id,b,modeledSource);
  if(!raw||!permitCurrent(grant.hash)||modeledSource&&!modeledCurrent(modeledSource.snapshot))return held('I1_SCIENCE_RETAINED_WORLD_NOT_CURRENT');
  const end=iso(Date.parse(H)+72*hr),recorded=raw.body.actual_retained_at;
  const tscope={...Object.fromEntries(keys.slice(0,5).map(k=>[k,scope[k]])),program_fact_id:p.fact_id,...b};
  const sowing={earliest_date:w.sowing_date,latest_date:w.sowing_date};
  const thermal=modeledLane?null:{scope:tscope,crop_code:'CORN',thermal_method_id:id.thermal_method_id,cultivar_id:id.cultivar_id,season_start:id.season_start,season_end:id.season_end,
   manager_sowing:p.payload.manager_reported_sowing,as_of:H,source:{scope:tscope,history_semantics:'FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F',approval_ref:grant.p.approval_ref,
    available_at:recorded,valid_until:end,local_time_zone:'UTC',days:raw.body.daily_extrema,history_ref:identRef(raw,'daily-extrema'),admitted_context_sha256:raw.body.content_sha256.slice(7),
    // Existing thermal API names actual_sowing; this reference is solely
    // the independently predeclared sowing event in the TEST_ONLY world,
    // not an actual physical farm operation or manager declaration promoted.
    actual_sowing:{...sowing,crop_code:'CORN',cultivar_id:id.cultivar_id,...identRef(raw,'world-sowing')},
    cultivar_stage_policy:{cultivar_id:id.cultivar_id,policy:w.policy,...identRef(raw,'cultivar-policy')},
    stage_qualification:{semantics:'EXACT_FIELD_REGION_CULTIVAR_THERMAL_POLICY',zone_id:scope.zone_id,region_id:'TEST_ONLY-independent-model-world',crop_code:'CORN',cultivar_id:id.cultivar_id,
     boundary_sha256:b.boundary_sha256,method_id:id.thermal_method_id,stage_system:'CORN_RESIDUAL_TO_MATURITY_MODEL_V1',region_ref:identRef(raw,'world-region'),
     cultivar_identity_ref:identRef(raw,'current-crop-identity'),method_ref:identRef(raw,'cultivar-policy'),uncertainty_ref:identRef(raw,'world-daily-extrema'),
     available_at:recorded,valid_from:recorded,valid_until:end}}};
  const waterUse={scope:base,available_at:recorded,valid_until:end,ref:{ref:'test:'+raw.fact_id+':water-use',hash:raw.body.content_sha256},mapping:w.mapping,schedule:w.schedule};
  const modeled=modeledSource?.modeled??null;
  const cropWaterUse={identity:id,...b,...(modeled?{modeled}:{thermal}),waterUse,world_source:{fact_id:raw.fact_id,content_sha256:raw.body.content_sha256,actual_retained_at:recorded,
   semantics:'INDEPENDENT_SIMULATED_WORLD_NOT_REAL_PHENOLOGY_OR_HISTORICAL_WEATHER'}};
  const stage=resolveManagerIrrigationStageKcV1({program:p,scope:base,asOf:H,until:end,observedAt:iso(Math.min(Date.now(),Date.parse(H))),thermal,modeled,waterUse});
  if(!stage||!permitCurrent(grant.hash)||modeledSource&&!modeledCurrent(modeledSource.snapshot))return held(modeledLane?'I1_SCIENCE_MODELED_STAGE_OR_REVIEWED_KC_UNRESOLVED':'I1_SCIENCE_STAGE_OR_REVIEWED_KC_UNRESOLVED');
  const result={status:'STAGE_KC_READY',scope,program_fact_id:p.fact_id,logical_time:H,stage_ref:stage.stageRef,kc_ref:stage.kcRef,
   crop_stage_code:stage.kc.stage_code,kc_decimal:stage.kc.kc.toFixed(6),
   crop_water_use_sha256:semanticHashV1(cropWaterUse),world_source_ref:raw.fact_id,world_source_sha256:raw.body.content_sha256};
  return {result,p,grant,raw,cropWaterUse,modeledSource};
 }
 // Both original direct readers share only an exact same-H derivation
 // already in flight. A fresh invocation still rereads the original sources;
 // an intervening clear/revocation or another H must never reuse this proof.
 async function selectDirectStage(request){
  let running=stageBusy;const joined=!!running;
  if(running&&(running.seq!==epoch||running.logical_time!==request.logical_time))return held('I1_SCIENCE_STAGE_READ_IN_PROGRESS');
  if(!running){
   const seq=epoch;
   running={seq,logical_time:request.logical_time,job:null};stageBusy=running;
   const owned=running;
   running.job=deriveStage(request).then(stage=>{
    if(seq!==epoch)return held('I1_SCIENCE_SOURCE_CLEARED');
    directStage=stage.result?stage:null;if(!directStage)directWater=null;
    return stage;
   }).catch(()=>held('I1_SCIENCE_STAGE_SOURCE_UNAVAILABLE')).finally(()=>{if(stageBusy===owned)stageBusy=null;});
  }
  const stage=await running.job;
  if(running.seq!==epoch)return held('I1_SCIENCE_SOURCE_CLEARED');
  if(stage.result&&request.program&&digest(request.program)!==digest(stage.p))return held('I1_SCIENCE_CURRENT_PROGRAM_OR_BOUNDARY_MISMATCH');
  if(joined&&stage.result&&!assertCurrentSettledStage(stage.result,stage.direct.settledSnapshot))return held('I1_SCIENCE_DIRECT_MODELED_PHENOLOGY_NOT_CURRENT');
  return stage;
 }
 async function readStageKc(request={}){
  if(request.scope&&!same(request.scope,scope))return held('I1_SCIENCE_WRONG_STAGE_SCOPE');
  if(directLane){const stage=await selectDirectStage(request);return stage.result?structuredClone(stage.result):stage;}
  if(stageBusy)return held('I1_SCIENCE_STAGE_READ_IN_PROGRESS');
  const seq=epoch,job=deriveStage(request);stageBusy=job;
  try{const stage=await job;if(directLane&&seq===epoch){directStage=stage.result?stage:null;if(!directStage)directWater=null;}return seq===epoch?(stage.result??stage):held('I1_SCIENCE_SOURCE_CLEARED');}
  catch{return held('I1_SCIENCE_STAGE_SOURCE_UNAVAILABLE');}finally{if(stageBusy===job)stageBusy=null;}
 }
 // Read the exact closed-hour source fact and verified I1 repository pair.
 // Science proof is derived within the EXISTING preapproved scope; it
 // cannot create a new permission and is never promoted to production.
 async function refresh({logical_time:H,freshPublication}={}){
  if(directLane){
   entry=null;
   if(!instant(H)||Date.parse(H)>Date.now()||!permit())return held('I1_SCIENCE_CLOSED_HOUR_OR_OWNER_NOT_CURRENT');
   if(stageBusy&&(stageBusy.seq!==epoch||stageBusy.logical_time!==H))return held('I1_SCIENCE_STAGE_READ_IN_PROGRESS');
   if(!stageBusy)epoch++;
  }else clear();const seq=epoch;
  try{
   if(!directLane&&(!instant(H)||Date.parse(H)>Date.now()||!permit()))return held('I1_SCIENCE_CLOSED_HOUR_OR_OWNER_NOT_CURRENT');
   let selected,receipt,published;
   if(directLane){
    [selected,receipt,published]=await readDirectI1PublishedInputsV1({
     selectStage:()=>selectDirectStage({logical_time:H}),
     readSource:()=>readClosedHourSource(scope,H),readPair:publication=>readPublishedPair(scope,H,publication),freshPublication});
   }else{
    selected=await deriveStage({logical_time:H});if(!selected.result)return selected;
    receipt=await readClosedHourSource(scope,H);published=await readPublishedPair(scope,H);
   }
   if(!selected.result)return selected;
   const {result,p,grant,raw,cropWaterUse,modeledSource,direct}=selected,w=grant.p.world;
   const sourceId=receipt?.fact_id??published?.source_ref,pair=published?.pair;
   if(!text(sourceId)||published?.source_ref!==sourceId||published?.logical_time!==H||published?.program_fact_id!==p.fact_id||
    !pair||!same(pair.request_scope,base,keys)||seq!==epoch||!permitCurrent(grant.hash))return held('I1_SCIENCE_EXACT_PUBLISHED_PAIR_REQUIRED');
   const rows=(await pool.query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[sourceId])).rows;
   const body=rows[0]?.record_json?.payload,config=body?.customer_config;
   if(rows.length!==1||rows[0].source!=='test-only/independent-source-admission/v1'||!body||!same(body.scope,scope)||
    !sha(body.content_sha256)||receipt?.content_sha256&&body.content_sha256!==receipt.content_sha256||
    published.source?.fact_id!==sourceId||semanticHashV1(body)!==semanticHashV1(published.source?.body)||
    iso(new Date(rows[0].occurred_at).getTime())!==body.actual_retained_at||body.source_approval_ref!==grant.p.source_approval_ref||
    body.boundary_version!==cropWaterUse.boundary_version||body.boundary_sha256!==cropWaterUse.boundary_sha256||
    body.stage_projection_sha256!==semanticHashV1(result)||semanticHashV1(body.stageKc)!==semanticHashV1(result)||semanticHashV1(published.stageKc)!==semanticHashV1(result)||
    config?.crop_stage_code!==result.crop_stage_code||config?.crop_context_ref!==result.stage_ref.ref||config?.kc_decimal!==result.kc_decimal||
    !Object.entries(w.hydraulic).every(([k,v])=>config.hydraulic?.[k]?.value===v)||
    body.historical?.et0_mm!==w.et0_assumption_mm_hour||body.historical?.rainfall_mm!==w.rain_assumption_mm_hour||
    body.future?.length!==72||!body.future.every(f=>f.et0_assumption_mm===w.et0_assumption_mm_hour&&f.precipitation_assumption_mm===w.rain_assumption_mm_hour&&f.crop_stage_code===result.crop_stage_code&&f.kc===result.kc_decimal))
    return held('I1_SCIENCE_CLOSED_HOUR_SOURCE_NOT_APPROVED_WORLD');
   // Existing active, independently approved owner science scope is the
   // authority. This object is a deterministic proof bound to its actual
   // source and pair, not an authorization issued by the product.
   const source={fact_id:sourceId,body},now=Date.now(),until=Math.min(grant.until,body.valid_until_ms,Date.parse(H)+hr),cutoff=iso(now);
   if(!Number.isSafeInteger(until)||until<=now||!permitCurrent(grant.hash))return held('I1_SCIENCE_OWNER_OR_SOURCE_EXPIRED');
   const exact_pair={state_record_ref:pair.state_record.object_ref,state_record_hash:pair.state_record.object_hash,forecast_record_ref:pair.forecast_record.object_ref,forecast_record_hash:pair.forecast_record.object_hash};
   // Closed-hour epoch is owned by the independent live MCFT source.
   // An exact retained H1 pair remains historical evidence, not H2 current
   // authority. No cached science proof survives the postwork effect,
   // source rollover, expiry, or revocation.
   const pairRequest={scope,logical_time:H,source_ref:sourceId,exact_pair};
   const nativeCurrent=()=>assertPublishedPairCurrent(structuredClone(pairRequest))===true;
   if(!nativeCurrent())return held('I1_SCIENCE_EXACT_PUBLISHED_PAIR_NOT_CURRENT');
   const a=seal({purpose:'I1_FAO56_REFERENCE_ONLY_TEST_ONLY',scope,...flags,source_lane:'SIMULATED_DEV_ONLY',
    approval_ref:grant.p.approval_ref,owner_permission_sha256:grant.hash,source_approval_ref:grant.p.source_approval_ref,source_fact_id:sourceId,source_content_sha256:body.content_sha256,
    admitted_at:cutoff,valid_until:iso(until),config_hash:semanticHashV1(config),runtime_chain_id:pair.runtime_chain_id,exact_pair,forecast_hash:pair.forecast.forecast_hash,forcing_hash:pair.forecast.forcing_hash,
    crop_water_use_sha256:result.crop_water_use_sha256,world_source_ref:raw.fact_id,world_source_sha256:raw.body.content_sha256,
    scientific_support:{hydraulic_semantics:'EFFECTIVE_ROOT_ZONE_FC_PWP_STORAGE_MM',hydraulic_support_ref:config.support.support_ref,stage_status:'RESOLVED',
     stage_basis:'INDEPENDENT_RETAINED_CROP_WATER_USE_PROJECTION_TEST_ONLY',stage_code:result.crop_stage_code,stage_ref:result.stage_ref.ref,stage_projection_hash:result.stage_ref.hash,kc_projection_hash:result.kc_ref.hash,
     kc_semantics:'RESOLVED_STAGE_SINGLE_CROP_COEFFICIENT',kc_decimal:result.kc_decimal,et0_semantics:'FAO56_GRASS_PM_HOURLY_ET0_RAIN_MM',et0_evidence_class:w.et0_semantics,
     depletion_semantics:'END_OF_DAY_NO_ACTION_FORECAST',valid_from:H,valid_until:iso(Date.parse(H)+72*hr)}});
   const check=(ad,s,program,rd,water)=>seq===epoch&&permitCurrent(grant.hash)&&Date.now()<until&&nativeCurrent()&&(!modeledSource||modeledCurrent(modeledSource.snapshot))&&(!direct||directProofCurrent(direct,cropWaterUse.waterUse,cropWaterUse.direct.standardReference))&&
    ad?.content_sha256===a.content_sha256&&semanticHashV1(ad)===semanticHashV1(a)&&s?.body?.content_sha256===body.content_sha256&&
    program?.fact_id===scope.program_fact_id&&rd?.state_record?.object_hash===exact_pair.state_record_hash&&rd?.forecast_record?.object_hash===exact_pair.forecast_record_hash&&
    semanticHashV1(water)===result.crop_water_use_sha256;
   const composed=composeManagerI1AdmittedIrrigationContextV1({program:p,pair,source,scientific_admission:a,cropWaterUse,decision_cutoff:cutoff,assertScientificAdmission:check,...(direct?{assertDirectObservedEvidenceCurrent,assertDirectStandardReferenceCurrent:(k,u)=>assertDirectWaterUseCurrent(u)&&assertDirectStandardReferenceCurrent(k,u)}:{})});
   if(composed.status!=='COMPOSED_REFERENCE_CONTEXT_TEST_ONLY'||!check(a,source,p,pair,cropWaterUse))return held(composed.reason??'I1_SCIENCE_SOURCE_CHANGED');
   // Optional, separately admitted Asset efficiency comparison. No
   // invented alternative facility and no product-selected dose. A missing
   // record preserves the hydrology reference while gross amount stays null.
   let methodComparison=null;
   if(readMethodComparison){
    const candidate=await readMethodComparison({scope:base,program:p,logical_time:H,decision_cutoff:cutoff});
    if(candidate){
     const {content_sha256,...m}=candidate;
     if(typeof content_sha256==='string'&&content_sha256===digest(m)&&m.semantics==='VERIFIED_METHOD_EFFICIENCY_COMPARISON_TEST_ONLY'&&
      same(m.scope,base,keys)&&m.program_fact_id===p.fact_id&&text(m.fact_id)&&m.test_only===true&&m.production_hold===true&&
      m.physical_execution===false&&m.action_authority===false&&instant(m.issued_at)&&m.issued_at<=cutoff&&instant(m.valid_until)&&m.valid_until>cutoff&&
      Array.isArray(m.options)&&m.options.length>=2&&m.options.length<=8&&new Set(m.options.map(o=>o.method)).size===m.options.length&&
      m.options.every(o=>text(o.method)&&text(o.facility_ref)&&typeof o.efficiency==='number'&&Number.isFinite(o.efficiency)&&o.efficiency>=.01&&o.efficiency<=1)&&
      assertMethodComparisonCurrent(candidate,{scope:base,program:p})===true)methodComparison=structuredClone(candidate);
    }
   }
   // A distinct, independent current Asset evidence reader; source absence
   // retains net science, never derives an efficiency or an action grant.
   const singleRequest={scope:base,program:p,logical_time:H,decision_cutoff:cutoff};
   let singleFacilitySupport=null;
   if(readSingleFacilitySupport){
    try{
     const candidate=await readSingleFacilitySupport(singleRequest);
     if(validateSingleFacilityRefillSupportV1(candidate,{scope:base,program_fact_id:p.fact_id,decision_cutoff:cutoff})&&
      candidate.approval_ref!==grant.p.approval_ref&&candidate.approval_ref!==grant.p.source_approval_ref&&
      assertSingleFacilitySupportCurrent(candidate,singleRequest)===true)singleFacilitySupport=structuredClone(candidate);
    }catch{/* No current facility evidence; do not promote to gross bound. */}
   }
   if(!check(a,source,p,pair,cropWaterUse))return held('I1_SCIENCE_SOURCE_CHANGED');
   const context={...composed.context,native_source:{...composed.context.native_source,
     et0_evidence_class:w.et0_semantics,world_source_ref:raw.fact_id,world_source_sha256:raw.body.content_sha256,
     actual_world_retained_at:raw.body.actual_retained_at,logical_time:H,owner_permission_sha256:grant.hash},
    ...(methodComparison?{method_comparison:methodComparison}:{}),
    ...(singleFacilitySupport?{single_facility_refill_support:singleFacilitySupport}:{})};
   const bytes=Buffer.from(JSON.stringify(context)),context_sha256=createHash('sha256').update(bytes).digest('hex');
   const selection={purpose:'TEST_ONLY_TRACE_CAPTURE_AND_READ',approval_ref:a.approval_ref,actor_id:actor,mapping_version:'fdw-local-mapping-v1',
    valid_from:cutoff,valid_until:iso(until),scope:base,mcft:{runtime_chain_id:pair.runtime_chain_id,exact_pair}};
   const row={mode:'CURRENT',program_fact_id:p.fact_id,context_sha256,selection};
   entry={row,bytes,permitHash:grant.hash,until,seq,check,a,source,p,pair,cropWaterUse,methodComparison,singleFacilitySupport,singleRequest};
   return {status:'SCIENTIFIC_CONTEXT_CURRENT_REFERENCE_ONLY',logical_time:H,context_sha256:row.context_sha256,program_fact_id:p.fact_id,
    proof_sha256:a.content_sha256,world_source_ref:raw.fact_id,owner_permission_sha256:grant.hash,stageKc:result,
    complete_future_days:context.daily_points.length,et0_evidence_class:w.et0_semantics,method_comparison_admitted:!!methodComparison,single_facility_refill_support_admitted:!!singleFacilitySupport,...flags};
  }catch{return held('I1_SCIENCE_CONTEXT_SOURCE_UNAVAILABLE');}
 }
 function active(){try{return !!entry&&entry.seq===epoch&&Date.now()<entry.until&&permitCurrent(entry.permitHash)&&entry.check(entry.a,entry.source,entry.p,entry.pair,entry.cropWaterUse)&&(!entry.methodComparison||assertMethodComparisonCurrent(entry.methodComparison,{scope:base,program:entry.p})===true)&&
  (!entry.singleFacilitySupport||validateSingleFacilityRefillSupportV1(entry.singleFacilitySupport,{scope:base,program_fact_id:entry.p.fact_id,decision_cutoff:iso(Date.now())})&&
    assertSingleFacilitySupportCurrent(entry.singleFacilitySupport,entry.singleRequest)===true);}catch{return false;}}
 function auth(a,p){return active()&&a?.actor_id===actor&&a?.mapping_version==='fdw-local-mapping-v1'&&same(a,scope,keys.slice(0,4))&&
  p?.fact_id===scope.program_fact_id&&p.source==='manager/field-program/v1'&&same(p.payload,scope,[...keys.slice(0,5),'program_id']);}
 return Object.freeze({mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,action_authority:false,
  readStageKc,readModeledThermalCatalog,refresh,clear,clearContext,assertDirectWaterUseCurrent,assertCurrentSettledStage,
  async readCurrentSettledStage(request){
   const include=request?.include_source_snapshot===true;
   if(include&&(!directLane||request.source_snapshot!==undefined||!same(request.scope,scope)))return null;
   const begin=performance.now(),selected=include?await selectDirectStage(request):null,r=include?(selected.result??selected):await readStageKc(request),snapshot=include?selected.direct?.settledSnapshot:request.source_snapshot,checked=performance.now(),current=r?.status==='STAGE_KC_READY'&&assertCurrentSettledStage(r,snapshot),end=performance.now();
   const elapsed=Math.ceil(end-begin);if(elapsed>=1000)console.log('LOCAL_ADR_SETTLED_STAGE_READ_TIMING',JSON.stringify({scope,program_fact_id:scope.program_fact_id,logical_time:request.logical_time,observed_at_ms:Date.now(),status:current?'STAGE_KC_READY':r?.status==='STAGE_KC_READY'?'I1_SCIENCE_CURRENT_SETTLED_STAGE_PROOF_NOT_CURRENT':r?.reason??'UNAVAILABLE',elapsed_ms:elapsed,phases_ms:{derive_read:Math.floor(checked-begin),final_proof:Math.floor(end-checked)},test_only:true,action_authority:false}));
   return current?(include?{snapshot:structuredClone(snapshot),stage:structuredClone(r)}:r):null;},
  readAdmissions(a,p){return auth(a,p)?[structuredClone(entry.row)]:[];},
  readContext(hash){return active()&&hash===entry.row.context_sha256?Buffer.from(entry.bytes):null;},
  assertCurrentAdmission(a,p,row){return auth(a,p)&&digest(row)===digest(entry.row);}});
}
