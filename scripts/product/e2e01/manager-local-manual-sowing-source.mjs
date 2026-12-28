// Independent model environment for the existing no-smart-device customer
// host. It only retains observed model source facts and resource availability;
// ADR and the original FOP journal own all quantity, window and release decisions.
import {isDeepStrictEqual} from 'node:util';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {projectGeoxProductionEvidenceV1} from '../../../apps/server/src/domain/agronomy/production-evidence-v1.mjs';
import {projectManagerCurrentModeledSowingReferenceV1} from '../../../apps/server/src/domain/agronomy/manager-current-modeled-sowing-reference-v1.mjs';
import {manualArrangementBasisIdV1,validCurrentModeledSowingReleaseV1} from '../../../apps/server/src/domain/program/manager_autonomous_reference_draft_writer_v1.ts';
import {createManagerManualWorkResourceAdapterV1} from '../../../apps/server/src/services/manager_manual_work_resources_v1.ts';
import {readManagerSeasonProductionInputsV1} from '../../../apps/server/src/routes/manager_production_inputs_v1.ts';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'],same=(a,b)=>keys.every(k=>typeof a?.[k]==='string'&&a[k]===b?.[k]);
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x),testId=x=>id(x)&&x.startsWith('TEST_ONLY-'),sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),ms=x=>Number.isSafeInteger(x)&&x>0,num=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
const exact=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const iso=x=>new Date(x).toISOString(),seal=x=>({...x,content_sha256:digest(x)}),validHash=x=>{if(!x)return false;const {content_sha256,...body}=x;return sha(content_sha256)&&digest(body)===content_sha256;};
const source='test-only/independent-manual-sowing-world/v1',type='simulated_manual_sowing_world_fact_v1';
const sourceKeys=['approval_ref','source_ref','version','valid_until_ms'];
const winKeys=['start_ms','end_ms'];
const windowOK=(x,f,until)=>exact(x,winKeys)&&ms(x.start_ms)&&ms(x.end_ms)&&x.start_ms<x.end_ms&&x.start_ms<f.end_at_ms&&x.end_ms>f.start_at_ms&&x.end_ms<=until;
export function validateIsolatedManualSowingAdmissionV1(m,a,owner,now=Date.now()){
 try{
  const f=a.source.world.forecast,c=m.current_environment,q=m.seed_quality,r=m.material,h=m.human;
  if(!exact(m,['schema','status','max_quantity','science_approval_ref','current_environment','seed_quality','material','human',...Object.keys(flags)])||m.schema!=='geox.local-owner-modeled-manual-sowing.v1'||m.status!=='ACTIVE'||!Object.entries(flags).every(([k,v])=>m[k]===v)||!testId(m.science_approval_ref)||!Number.isSafeInteger(m.max_quantity)||m.max_quantity<=0||m.max_quantity>100000000||a.source.world.crop_code!=='CORN'||f.end_at_ms-f.start_at_ms<60000)return false;
  const permits=[owner,a.approval_ref,a.source.approval_ref,m.science_approval_ref,...[c,q,r,h].filter(Boolean).map(x=>x.approval_ref)],refs=[a.source.source_ref,...[c,q,r,h].filter(Boolean).map(x=>x.source_ref)];
  if(!permits.every(testId)||new Set(permits).size!==permits.length||!refs.every(id)||new Set(refs).size!==refs.length)return false;
  const live=x=>x&&testId(x.approval_ref)&&testId(x.source_ref)&&id(x.version)&&ms(x.valid_until_ms)&&x.valid_until_ms>now&&x.valid_until_ms>=f.end_at_ms&&x.valid_until_ms<=a.valid_until_ms;
  if(c!==null&&(!live(c)||!exact(c,[...sourceKeys,'previous_available_at_ms','current_available_at_ms','depth_cm','previous_temperature_c','current_temperature_c','seedbed_fine','trafficable','moist_seed_zone','no_frost_risk','no_rain_access_risk','support_ref'])||!ms(c.previous_available_at_ms)||!ms(c.current_available_at_ms)||c.previous_available_at_ms>=f.start_at_ms||c.current_available_at_ms<f.start_at_ms||c.current_available_at_ms>=f.end_at_ms||c.current_available_at_ms-c.previous_available_at_ms>3600000||!num(c.depth_cm,.1,30)||!num(c.previous_temperature_c,-30,60)||!num(c.current_temperature_c,-30,60)||!testId(c.support_ref)||['seedbed_fine','trafficable','moist_seed_zone','no_frost_risk','no_rain_access_risk'].some(k=>typeof c[k]!=='boolean')))return false;
  if(q!==null&&(!live(q)||!exact(q,[...sourceKeys,'lot_code','original_sha256','seeds_per_package','field_emergence_fraction'])||!id(q.lot_code)||!sha(q.original_sha256)||!Number.isSafeInteger(q.seeds_per_package)||q.seeds_per_package<=0||!num(q.field_emergence_fraction,.01,1)))return false;
  if(r!==null&&(!live(r)||!exact(r,[...sourceKeys,'resource_ref','availability_ref','lot_code','available_seeds','window'])||!testId(r.resource_ref)||!testId(r.availability_ref)||!id(r.lot_code)||!Number.isSafeInteger(r.available_seeds)||r.available_seeds<0||!windowOK(r.window,f,r.valid_until_ms)))return false;
  if(h!==null&&(!live(h)||!exact(h,[...sourceKeys,'human_capability_ref','team_ref','worker_count','throughput_seeds_per_hour','duration_ms','equipment_ref','equipment_capability_ref','equipment_availability_ref','window'])||![h.human_capability_ref,h.team_ref,h.equipment_ref,h.equipment_capability_ref,h.equipment_availability_ref].every(testId)||!Number.isSafeInteger(h.worker_count)||h.worker_count<1||h.worker_count>1000||!num(h.throughput_seeds_per_hour,1,1000000)||!ms(h.duration_ms)||h.duration_ms>f.end_at_ms-f.start_at_ms||!windowOK(h.window,f,h.valid_until_ms)))return false;
  return true;
 }catch{return false;}
}
export async function prepareManagerLocalManualSowingSourceV1({pool,consent,a,scope,actor,readAdmission,current,sourceCurrent,readGrant,currentProgram,readInputs,readPermit,manualAuthority}){
 const m=structuredClone(a.manual_sowing),f=a.source.world.forecast,base=Object.fromEntries(keys.slice(0,4).map(k=>[k,scope[k]]));
 let closed=false,busy=null,timer,material=null,human=null,previous=null,previousNormalized=null,observed=null,currentNormalized=null,seed=null,science=null,release=null;
 const live=()=>!closed&&current()&&sourceCurrent()&&!!readPermit()&&isDeepStrictEqual(readAdmission()?.observation_reference?.manual_sowing,m)&&Date.now()<consent.valid_until_ms;
 // Actual same source signed permit, not manager credentials or a JSON grant.
 const readCurrentPermit=()=>live()?manualAuthority.readCurrentPermit():null;
 const fid=(tag,ref)=>'manual_sowing_'+digest([scope,consent.approval_ref,tag,ref]);
 async function readExact(tx,tag,x,record){
  if(!record||!x||!live()||Date.now()>=x.valid_until_ms)return null;
  const ref=fid(tag,x.approval_ref),rows=(await tx.query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[ref])).rows,r=rows[0],saved=r?.record_json?.payload;
  return rows.length===1&&r.source===source&&r.record_json.type===type&&isDeepStrictEqual(saved,record)&&validHash(saved)&&saved.scope&&same(saved.scope,scope)&&new Date(r.occurred_at).getTime()===saved.observed_at_ms?saved:null;
 }
 async function persist(tx,tag,x,body){
  const ref=fid(tag,x.approval_ref),stamp=new Date((await tx.query('SELECT clock_timestamp() AS now')).rows[0].now).getTime(),record=seal({...body,scope,owner_actor_id:actor,status:'ACTIVE',approval_ref:x.approval_ref,source_ref:x.source_ref,source_version:x.version,observed_at_ms:stamp,valid_until_ms:Math.min(x.valid_until_ms,consent.valid_until_ms),...flags});
  // Only independently due actual observations may be persisted. No
  // backdating, prior decision-derived observation or fake model's wall time.
  if(!live()||stamp>=record.valid_until_ms)throw Error('MANUAL_MODEL_SOURCE_NOT_CURRENT');
  await tx.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[ref,iso(stamp),source,JSON.stringify({type,payload:record})]);
  const rows=(await tx.query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[ref])).rows,r=rows[0],saved=r?.record_json?.payload;
  if(rows.length!==1||r.source!==source||r.record_json.type!==type||!validHash(saved)||!isDeepStrictEqual({...saved,observed_at_ms:stamp,content_sha256:record.content_sha256},record)||new Date(r.occurred_at).getTime()!==saved.observed_at_ms||saved.observed_at_ms>stamp)throw Error('MANUAL_MODEL_SOURCE_RETENTION_MISMATCH');
  return saved;
 }
 const exactLive=(x,pinned,approval)=>live()&&!!x&&!!pinned&&isDeepStrictEqual(x,pinned)&&validHash(x)&&Date.now()<approval.valid_until_ms&&Date.now()<x.valid_until_ms;
 async function publish(){
  if(!live())return;
  const now=Date.now(),needMaterial=m.material&&!material,needHuman=m.human&&!human,needPrevious=m.current_environment&&!previous&&now>=m.current_environment.previous_available_at_ms&&now<f.start_at_ms,
   needCurrent=m.current_environment&&previous&&!observed&&now>=m.current_environment.current_available_at_ms&&now<f.end_at_ms,needSeed=m.seed_quality&&!seed&&needCurrent;
  if(!needMaterial&&!needHuman&&!needPrevious&&!needCurrent)return;
  const pg=await readGrant('READ_FIELD_PROGRAM'),sg=await readGrant('READ_PRODUCTION_INPUTS'),tx=await pool.connect();let next={material,human,previous,previousNormalized,observed,currentNormalized,seed};
  try{
   await tx.query('BEGIN');const prog=await currentProgram(tx,pg),item=prog?await readManagerSeasonProductionInputsV1(tx,sg,scope.season_id):null;
   if(!prog||!item?.current?.intent?.seed||!live()){await tx.query('ROLLBACK');return;}
   const label=item.current.intent.seed;
   if(needMaterial&&label.lot_code===m.material.lot_code)next.material=await persist(tx,'MATERIAL',m.material,{semantics:'INDEPENDENT_CURRENT_MODELED_MATERIAL_AVAILABILITY_NOT_DECLARATION',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,rows:[{candidate_id:'SOWING_REFERENCE',resource_ref:m.material.resource_ref,availability_ref:m.material.availability_ref,quantity_unit:'SEEDS',available_quantity:m.material.available_seeds,windows:[m.material.window]}]});
   if(needHuman)next.human=await persist(tx,'HUMAN',m.human,{semantics:'INDEPENDENT_CURRENT_MODELED_HUMAN_AVAILABILITY_NOT_ASSIGNMENT',source_lane:'SIMULATED_DEV_ONLY',rows:[{kind:'SOWING',quantity_unit:'SEEDS',human_capability_ref:m.human.human_capability_ref,team_ref:m.human.team_ref,worker_count:m.human.worker_count,throughput_quantity_per_hour:m.human.throughput_seeds_per_hour,duration_ms:m.human.duration_ms,mechanism:'HUMAN_WITH_ORDINARY_EQUIPMENT',equipment:[{equipment_ref:m.human.equipment_ref,capability_ref:m.human.equipment_capability_ref,availability_ref:m.human.equipment_availability_ref,status:'READY_FOR_MODEL_MANUAL_USE'}],windows:[m.human.window],commitments:[]}]});
   const c=m.current_environment;
   if(needPrevious&&Date.now()<f.start_at_ms){
    next.previous=await persist(tx,'PREVIOUS_TEMPERATURE',c,{semantics:'INDEPENDENT_MODELED_SEED_DEPTH_RAW_NOT_REAL_MEASUREMENT',depth_cm:c.depth_cm,value:c.previous_temperature_c,support_ref:c.support_ref,availability_ms:c.previous_available_at_ms});
    next.previousNormalized=await persist(tx,'PREVIOUS_NORMALIZED',c,{semantics:'INDEPENDENT_MODELED_SEED_DEPTH_NORMALIZED_TEST_ONLY',raw_ref:fid('PREVIOUS_TEMPERATURE',c.approval_ref),raw_sha256:next.previous.content_sha256,ts_ms:next.previous.observed_at_ms,value:next.previous.value});
   }
   if(needCurrent&&Date.now()>=c.current_available_at_ms&&Date.now()<f.end_at_ms&&await readExact(tx,'PREVIOUS_TEMPERATURE',c,previous)){
    next.observed=await persist(tx,'CURRENT_ENVIRONMENT',c,{semantics:'INDEPENDENT_CURRENT_MODELED_SEEDBED_OBSERVATION_NOT_REAL_MEASUREMENT',depth_cm:c.depth_cm,value:c.current_temperature_c,support_ref:c.support_ref,availability_ms:c.current_available_at_ms,seedbed_fine:c.seedbed_fine,trafficable:c.trafficable,moist_seed_zone:c.moist_seed_zone,no_frost_risk:c.no_frost_risk,no_rain_access_risk:c.no_rain_access_risk});
    next.currentNormalized=await persist(tx,'CURRENT_NORMALIZED',c,{semantics:'INDEPENDENT_MODELED_SEED_DEPTH_NORMALIZED_TEST_ONLY',raw_ref:fid('CURRENT_ENVIRONMENT',c.approval_ref),raw_sha256:next.observed.content_sha256,ts_ms:next.observed.observed_at_ms,value:next.observed.value});
    if(needSeed&&label.lot_code===m.seed_quality.lot_code&&item.current.original_sha256===m.seed_quality.original_sha256)next.seed=await persist(tx,'SEED_LOT',m.seed_quality,{semantics:'INDEPENDENT_CURRENT_MODELED_SEED_LOT_QUALITY_NOT_REAL_CERTIFICATION',seed_fact_id:item.current.fact_id,lot_code:label.lot_code,original_sha256:item.current.original_sha256,seeds_per_package:m.seed_quality.seeds_per_package,field_emergence_fraction:m.seed_quality.field_emergence_fraction});
   }
   if(!live())throw Error('MANUAL_MODEL_SOURCE_REVOKED');await tx.query('COMMIT');
   for(const [tag,v,old] of [['MATERIAL',next.material,material],['HUMAN',next.human,human],['PREVIOUS_TEMPERATURE',next.previous,previous],['PREVIOUS_NORMALIZED',next.previousNormalized,previousNormalized],['CURRENT_ENVIRONMENT',next.observed,observed],['CURRENT_NORMALIZED',next.currentNormalized,currentNormalized],['SEED_LOT',next.seed,seed]])if(v&&!old)console.log('D40_MANUAL_MODEL_SOURCE_RETAINED',JSON.stringify({tag,program_fact_id:scope.program_fact_id,ref:v.source_ref,fact_id:fid(tag,v.approval_ref),content_sha256:v.content_sha256,observed_at_ms:v.observed_at_ms,test_only:true,action_authority:false}));
   ({material,human,previous,previousNormalized,observed,currentNormalized,seed}=next);
  }catch(e){await tx.query('ROLLBACK').catch(()=>{});console.log('D40_MANUAL_MODEL_SOURCE_WAIT',e?.message==='MANUAL_MODEL_SOURCE_RETENTION_MISMATCH'?'RETENTION_MISMATCH':'CURRENT_SOURCE_NOT_ESTABLISHED');}finally{tx.release();}
 }
 const refresh=()=>busy??(busy=publish().catch(()=>{if(live())console.log('D40_MANUAL_MODEL_SOURCE_WAIT','CURRENT_SOURCE_NOT_ESTABLISHED');}).finally(()=>{busy=null;}));await refresh();timer=setInterval(()=>void refresh(),1000);
 const adapter=createManagerManualWorkResourceAdapterV1({mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,readCurrentPermit,
  material:{read:s=>same(s,scope)?readExact(pool,'MATERIAL',m.material,material):null,assertCurrent:v=>exactLive(v,material,m.material)},human:{read:s=>same(s,scope)?readExact(pool,'HUMAN',m.human,human):null,assertCurrent:v=>exactLive(v,human,m.human)},
  science:{read:async(s,plan,candidate,preview)=>same(s,scope)&&candidate==='SOWING_REFERENCE'&&release&&preview?.current_sowing_reference?.reference_sha256===release.reference.reference_sha256&&plan.semantic_sha256===release.prior_plan.semantic_sha256&&science&&live()?science:null,assertCurrent:v=>!!science&&!!release&&live()&&Date.now()<release.reference.valid_until_ms&&isDeepStrictEqual(v,science)&&exactLive(observed,observed,m.current_environment)&&exactLive(seed,seed,m.seed_quality)}});
 async function readCurrentSowingRelease(tx,s,program){
  try{
   if(!same(s,scope)||!same({...program.payload,program_fact_id:program.fact_id},scope)||!live()||!previous||!previousNormalized||!observed||!currentNormalized||!seed||Date.now()<f.start_at_ms||Date.now()>=f.end_at_ms)return null;
   // Discover the original retained arrangement marker, then verify it is the
   // latest actual checkpoint before its own chosen window (the original FOP
   // writer independently performs that same exact scoped check).
   const rows=(await tx.query("SELECT fact_id,source,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND "+keys.map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+3)).join(' AND ')+" AND record_json#>>'{payload,approval_ref}'=$10 AND record_json#>>'{payload,kind}'='CHECKPOINT' AND record_json#>'{payload,body,event,checkpoint,draft_result,retained_sowing_arrangement}' IS NOT NULL AND (record_json#>>'{payload,body,event,checkpoint,checked_at_ms}')::bigint<$11 ORDER BY (record_json#>>'{payload,body,event,revision}')::int DESC LIMIT 1",['fop/autonomous/product-model/test-only/v1','fop_autonomous_product_model_test_only_v1',...keys.map(k=>scope[k]),consent.approval_ref,Date.now()])).rows;
   const row=rows[0],payload=row?.record_json?.payload,b=payload?.body,cp=b?.event?.checkpoint,marker=cp?.draft_result?.retained_sowing_arrangement,plan=cp?.plan_review,permit=readCurrentPermit(),line=plan?.lines?.find(l=>l.candidate_id==='SOWING_REFERENCE'),window=line?.proposed_window;
   if(!permit||!marker||!window||window.start_ms<f.start_at_ms||cp.checked_at_ms>=window.start_ms||window.end_ms>f.end_at_ms||Date.now()<window.start_ms||Date.now()>=window.end_ms||payload.body_sha256!==digest(b)||!same(b.scope,scope)||b.approval_ref!==consent.approval_ref||b.event.kind!=='CHECKPOINT'||b.event.revision!==cp.revision||marker.plan_semantic_sha256!==plan.semantic_sha256||marker.basis_fact_id!==manualArrangementBasisIdV1(plan,permit)||row.fact_id!=='fop_product_model_'+digest([keys.map(k=>scope[k]),consent.approval_ref,'CHECKPOINT',cp.revision]))return null;
   const basisRows=(await tx.query("SELECT record_json FROM public.facts WHERE fact_id=$1 AND source='manager/decision-time-basis/v1'",[marker.basis_fact_id])).rows,basis=basisRows[0]?.record_json?.basis,old=basis?.manager_production_science,oldEvidence=basis?.manager_production_evidence?.result,g=await readGrant('READ_DECISION_BASIS'),sg=await readGrant('READ_PRODUCTION_INPUTS'),pg=await readGrant('READ_FIELD_PROGRAM'),prog=await currentProgram(tx,pg);
   if(basisRows.length!==1||!old?.result||!oldEvidence||basis.program_fact_id!==scope.program_fact_id||old.input_sha256!==plan.source_science_sha256||!prog)return null;
   const priorSource=await readInputs(tx,g,program,oldEvidence,null,'REPLAY',old.selection);if(!priorSource)return null;priorSource.assertCurrent();
   const prev=await readExact(tx,'PREVIOUS_TEMPERATURE',m.current_environment,previous),cur=await readExact(tx,'CURRENT_ENVIRONMENT',m.current_environment,observed),prevNorm=await readExact(tx,'PREVIOUS_NORMALIZED',m.current_environment,previousNormalized),curNorm=await readExact(tx,'CURRENT_NORMALIZED',m.current_environment,currentNormalized),lot=await readExact(tx,'SEED_LOT',m.seed_quality,seed);
   if(!prev||!cur||!prevNorm||!curNorm||prevNorm.raw_sha256!==prev.content_sha256||curNorm.raw_sha256!==cur.content_sha256||!lot||prev.observed_at_ms>=cur.observed_at_ms||cur.observed_at_ms<window.start_ms||lot.seed_fact_id!==oldEvidence.seasonal_ref?.fact_id)return null;
   const item=await readManagerSeasonProductionInputsV1(tx,sg,scope.season_id);if(item.current?.fact_id!==lot.seed_fact_id||item.current.original_sha256!==lot.original_sha256)return null;
   const cutoff=iso(Math.max(cur.observed_at_ms,curNorm.observed_at_ms,lot.observed_at_ms)),evidence=projectGeoxProductionEvidenceV1({program,decision_cutoff:cutoff,mode:'CAPTURE',seasonal:{scope:base,fact_id:item.current.fact_id,item},historical:[]});
   const fact=(tag,x,more)=>seal({scope:base,season_id:scope.season_id,program_id:scope.program_id,program_fact_id:scope.program_fact_id,fact_id:fid(tag,x.approval_ref),issued_at:cutoff,...more});
   const ro=(tag,x)=>({fact_id:fid(tag,m.current_environment.approval_ref),raw_ref:x.raw_ref,raw_sha256:x.raw_sha256,content_sha256:x.content_sha256,ts_ms:x.ts_ms,value:x.value});
   const priorCondition=priorSource.inputs.sowing.conditions[0],condition=fact('CURRENT_ENVIRONMENT',m.current_environment,{evidence_kind:'CURRENT_OBSERVED_TEST_ONLY',semantics:cur.semantics,source_ref:fid('CURRENT_ENVIRONMENT',m.current_environment.approval_ref),source_approval_ref:m.current_environment.approval_ref,source_evidence_sha256:cur.content_sha256,prior_condition_fact_id:priorCondition.fact_id,prior_condition_sha256:priorCondition.content_sha256,start:iso(window.start_ms),end:iso(window.end_ms),valid_until:iso(cur.valid_until_ms),actual_observed_at:iso(cur.observed_at_ms),actual_retained_at:cutoff,depth_cm:cur.depth_cm,soil_temperature_c:cur.value,previous_soil_temperature_c:prev.value,seedbed_fine:cur.seedbed_fine,trafficable:cur.trafficable,moist_seed_zone:cur.moist_seed_zone,no_frost_risk:cur.no_frost_risk,no_rain_access_risk:cur.no_rain_access_risk,raw_seed_depth_required:true,raw_seed_depth_observations:{semantics:'EXACT_SIMULATED_SEED_DEPTH_OBSERVATION_PAIR_TEST_ONLY',source_support_ref:m.current_environment.support_ref,source_support_sha256:digest(m.current_environment),depth_cm:cur.depth_cm,current:ro('CURRENT_NORMALIZED',curNorm),previous:ro('PREVIOUS_NORMALIZED',prevNorm)},...flags});
   const quality=fact('SEED_LOT',m.seed_quality,{source_ref:fid('SEED_LOT',m.seed_quality.approval_ref),source_approval_ref:m.seed_quality.approval_ref,semantics:lot.semantics,lot_code:lot.lot_code,seed_label_sha256:lot.original_sha256,seeds_per_package:lot.seeds_per_package,field_emergence_fraction:lot.field_emergence_fraction,valid_until:iso(lot.valid_until_ms),...flags});
   const prior={science:old.result,plan},site=priorSource.inputs.sowing.site;
   const out=projectManagerCurrentModeledSowingReferenceV1({prior,program,evidence,site,seed_quality:quality,condition,wall_now_ms:Date.now(),assertPriorRetained:x=>live()&&isDeepStrictEqual(x,prior),assertObservedCurrent:x=>live()&&exactLive(cur,observed,m.current_environment)&&exactLive(lot,seed,m.seed_quality)&&isDeepStrictEqual(x.condition,condition)&&isDeepStrictEqual(x.seed_quality,quality)&&isDeepStrictEqual(x.site,site)});
   if(out.status!=='CURRENT_OBSERVED_REFERENCE_READY'){console.log('D40_MANUAL_CURRENT_REFERENCE_HOLD',out.reason);return null;}
   const candidate={prior_plan:plan,prior_basis_fact_id:marker.basis_fact_id,prior_checkpoint_revision:cp.revision,trial_approval_ref:consent.approval_ref,trial_valid_until_ms:consent.valid_until_ms,reference:out.reference};
   if(!validCurrentModeledSowingReleaseV1(candidate,plan,permit,Date.now()))return null;
   const proof=seal({scope,owner_actor_id:actor,status:'ACTIVE',approval_ref:m.science_approval_ref,source_ref:out.reference.current_source_ref,source_version:m.current_environment.version,observed_at_ms:Math.max(cur.observed_at_ms,curNorm.observed_at_ms,lot.observed_at_ms),valid_until_ms:out.reference.valid_until_ms,semantics:'INDEPENDENT_TEST_ONLY_SCIENTIFIC_REFERENCE_PROOF',real_method_qualification:false,candidate_id:'SOWING_REFERENCE',plan_semantic_sha256:plan.semantic_sha256,source_science_sha256:plan.source_science_sha256,source_candidate_result_sha256:out.reference.original_candidate_result_sha256,source_evidence_sha256:out.reference.current_source_sha256,measure_sha256:digest(out.reference.measure),current_sowing_reference_sha256:out.reference.reference_sha256,...flags});
   if(!release)console.log('D40_MANUAL_CURRENT_REFERENCE_READY',JSON.stringify({program_fact_id:scope.program_fact_id,prior_basis_fact_id:marker.basis_fact_id,reference_sha256:out.reference.reference_sha256,quantity:out.reference.quantity,window:out.reference.original_arrangement_window,action_authority:false,test_only:true}));
   release=candidate;science=proof;return candidate;
  }catch(e){console.log('D40_MANUAL_CURRENT_REFERENCE_HOLD','SOURCE_OR_RETAINED_ARRANGEMENT_UNESTABLISHED');return null;}
 }
 return {planning:adapter.planning,readCurrentQualifications:adapter.readCurrentQualifications,readCurrentSowingRelease,manualWorkRequestCurrent:adapter.manualWorkRequestCurrent,async close(){closed=true;clearInterval(timer);await busy;adapter.close();}};
}
