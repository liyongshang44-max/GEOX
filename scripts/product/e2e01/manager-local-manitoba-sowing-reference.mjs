// Independently approved, simulated regional source adapter for the existing
// generic continuous reference provider. No source chooses a candidate, dose,
// phase or action. The existing ADR/FOP readers remain the only evaluators.
import {validGenericCapabilitySetPolicyV1,validGenericModeledIrrigationPolicyV1} from '../../../apps/server/src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts';
import {isDeepStrictEqual} from 'node:util';
import {createManitobaNutrientModelReaderV1} from './manager-local-manitoba-nutrient-reference.mjs';
import {createManitobaCoupledSowingSourceV1,validManitobaCoupledSowingSourceV1} from './manager-local-manitoba-coupled-source.mjs';
import {createManitobaSpringBandSourceV1} from './manager-local-manitoba-spring-band-source.mjs';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {MANITOBA_GRAIN_SOWING_SOURCE_V1 as source,MANITOBA_GRAIN_SOWING_SOURCE_DIGEST_V1 as manifest,verifyManitobaGrainSowingOriginalsV1} from '../../../apps/server/src/domain/agronomy/manitoba-grain-maize-sowing-source-v1.mjs';
import {selectManagerThermalCultivarIdentityV1} from '../../../apps/server/src/domain/program/manager_season_thermal_progress_v1.ts';
import {readCurrentManagerProgramV1} from '../../../apps/server/src/domain/program/manager_field_program_v1.ts';
import {managerCropProductionScienceEnabledV1} from '../../../apps/server/src/domain/program/manager_crop_skill_v1.ts';
import {readManagerSeasonProductionInputsV1} from '../../../apps/server/src/routes/manager_production_inputs_v1.ts';
import {projectGeoxProductionEvidenceV1} from '../../../apps/server/src/domain/agronomy/production-evidence-v1.mjs';
import {fieldWeatherLocationFromReaderV1} from '../../../apps/server/src/routes/manager_field_observe_context_v1.ts';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'],fieldKeys=keys.slice(0,4);
const same=(a,b,ks=keys)=>ks.every(k=>typeof a?.[k]==='string'&&a[k]===b?.[k]);
const exact=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const ref=x=>typeof x==='string'&&/^TEST_ONLY-[A-Za-z0-9_.:-]{1,100}$/.test(x);
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>0;
const num=(x,lo,hi)=>typeof x==='number'&&Number.isFinite(x)&&lo<=x&&x<=hi;
const iso=x=>new Date(x).toISOString(),flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
const seal=x=>({...x,content_sha256:digest(x)}),pin=(role,x)=>({role,ref:x.fact_id,sha256:x.content_sha256});
const recordSource='test-only/independent-regional-sowing-reference/v1';
const sourceType='simulated_regional_sowing_source_fact_v1';
const hold=()=>{throw Error('REGIONAL_SOWING_REFERENCE_NOT_CURRENT');};
// Batch immutable regional facts under the caller's existing scoped SQL
// transaction. All former per-row identity, payload and custody checks are
// applied to every requested exact ref. This is not a cache.
export async function readManagerLocalRegionalSourceRecordsV1(tx,scope,admissionHash,ids){
 if(!Array.isArray(ids)||!ids.length||ids.length>64||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!id))return null;
 const rows=(await tx.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows;
 if(rows.length!==ids.length||new Set(rows.map(r=>r.fact_id)).size!==rows.length)return null;
 const out=new Map();for(const r of rows){const payload=r.record_json?.payload,{content_sha256,...body}=payload??{};
  if(!ids.includes(r.fact_id)||r.source!==recordSource||r.record_json?.type!==sourceType||content_sha256!==digest(body)||payload.fact_id!==r.fact_id||!same(payload.scope,scope)||payload.admission_sha256!==admissionHash||iso(new Date(r.occurred_at).getTime())!==payload.actual_retained_at)return null;
  out.set(r.fact_id,payload);
 }return out;
}

// Original scoped SQL lookup validates row identity, content hash and custody.
// A cold reader may use that same lot only with the exact live coupled source
// and original retained intake. No new observation or seed lot is generated.
export function selectRetainedRegionalSeedLotSupportV1({saved,entry,observationCurrent,coupled,seedIntake,lot,approval_ref,now}){
 if(!saved||saved.kind!=='SEED_LOT_SUPPORT'||saved.approval_ref!==approval_ref||saved.semantics!=='INDEPENDENT_CURRENT_MODELED_SEED_LOT_QUALITY_NOT_REAL_CERTIFICATION'||!isDeepStrictEqual(saved.lot,lot)||!ms(Date.parse(saved.actual_retained_at))||Date.parse(saved.actual_retained_at)>now)return null;
 if(observationCurrent)return entry&&isDeepStrictEqual(saved,entry.lot)?saved:null;
 const original=coupled?.prior?.evidence?.seasonal_ref,quality=coupled?.seed_quality;
 if(!coupled?.assertCurrent?.()||!seedIntake?.fact_id||seedIntake.fact_id!==original?.fact_id||seedIntake.original_sha256!==original?.original_sha256||seedIntake.original_sha256!==lot.original_sha256||quality?.source_ref!==saved.fact_id||quality.seed_label_sha256!==lot.original_sha256||quality.lot_code!==lot.lot_code||quality.source_approval_ref!==approval_ref)return null;
 return entry&&!isDeepStrictEqual(saved,entry.lot)?null:saved;
}

export function validManitobaSowingModelAdmissionV1(a,owner,now=Date.now()){
 try{
  const w=a?.world,l=w?.lot,s=w?.site,c=w?.calendar,f=w?.forecast,observations=w?.temperature_observations;
  const distinct=[a?.approval_ref,a?.region_approval_ref,a?.lot_approval_ref,a?.temperature_approval_ref,a?.calendar_approval_ref];
  return exact(a,['schema','status','workspace_approval_ref','approval_ref','region_approval_ref','lot_approval_ref','temperature_approval_ref','calendar_approval_ref','approved_at_ms','valid_until_ms','world',...Object.keys(flags)])&&
   a.schema==='geox.local-owner-regional-sowing-model-reference.v1'&&a.status==='ACTIVE'&&a.workspace_approval_ref===owner&&ref(owner)&&distinct.every(ref)&&new Set([owner,...distinct]).size===distinct.length+1&&
   Object.entries(flags).every(([k,v])=>a[k]===v)&&ms(a.approved_at_ms)&&a.approved_at_ms<=now&&ms(a.valid_until_ms)&&a.valid_until_ms>now&&
   exact(w,['region','crop_code','product_type','geometry_sha256','lot','site','calendar','forecast','temperature_observations'])&&w.region==='CA-MB'&&w.crop_code==='CORN'&&w.product_type==='GRAIN_MAIZE'&&sha(w.geometry_sha256)&&
   exact(l,['variety_name','lot_code','supplier','original_sha256','maturity_system','maturity_value','seeds_per_package','field_emergence_fraction'])&&[l.variety_name,l.lot_code,l.supplier,l.maturity_value].every(text)&&sha(l.original_sha256)&&l.maturity_system==='CHU'&&/^\d{4}$/.test(l.maturity_value)&&Number.isSafeInteger(l.seeds_per_package)&&l.seeds_per_package>0&&num(l.field_emergence_fraction,0.000001,1)&&
   exact(s,['ordinary_conditions','well_drained','fertility_suitable','seed_zone_moisture_suitable','texture','target_established_plants_per_acre',...(Object.hasOwn(s??{},'whole_seed_requirement_version')?['whole_seed_requirement_version']:[])])&&(!Object.hasOwn(s,'whole_seed_requirement_version')||s.whole_seed_requirement_version==='WHOLE_SEED_REQUIREMENT_V1')&&
   ['ordinary_conditions','well_drained','fertility_suitable','seed_zone_moisture_suitable'].every(k=>typeof s[k]==='boolean')&&s.texture==='ORDINARY_LOAM'&&num(s.target_established_plants_per_acre,24000,26000)&&
   exact(c,['semantics','modeled_day'])&&c.semantics==='SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK'&&/^\d{4}-\d{2}-\d{2}$/.test(c.modeled_day)&&iso(Date.parse(c.modeled_day)).slice(0,10)===c.modeled_day&&
   exact(f,['start_at_ms','end_at_ms','temperature_support_depth_cm','seed_depth_support_cm','seedbed_fine','trafficable','moist_seed_zone','no_frost_risk','no_rain_access_risk','soil_temperature_c'])&&
   ms(f.start_at_ms)&&ms(f.end_at_ms)&&f.end_at_ms>f.start_at_ms&&f.end_at_ms<=a.valid_until_ms&&f.temperature_support_depth_cm===source.temperature_support_depth_cm&&num(f.seed_depth_support_cm,.1,20)&&num(f.soil_temperature_c,-30,60)&&['seedbed_fine','trafficable','moist_seed_zone','no_frost_risk','no_rain_access_risk'].every(k=>typeof f[k]==='boolean')&&
   Array.isArray(observations)&&observations.length>=2&&observations.length<=16&&observations.every((r,i)=>exact(r,['available_at_ms','value_c'])&&ms(r.available_at_ms)&&r.available_at_ms>=a.approved_at_ms&&r.available_at_ms<f.start_at_ms&&num(r.value_c,-30,60)&&(!i||r.available_at_ms>observations[i-1].available_at_ms));
 }catch{return false;}
}
export function createManagerLocalManitobaSowingReferenceProviderV1({readIndependentSourceAdmission,readRetainedOriginals,readIndependentNutrientAdmission,readRetainedNutrientOriginals,readIndependentSpringBandAdmission,readRetainedFertilizerLotOriginal,readIndependentCoupledSowingAdmission,readRetainedPFertilizerLotOriginal,readRetainedSynchronizationOriginal}){
 if(typeof readIndependentSourceAdmission!=='function'||typeof readRetainedOriginals!=='function')throw Error('REGIONAL_SOWING_INDEPENDENT_SOURCE_REQUIRED');
 const independentCoupledGrantCurrent=(admission,regional)=>{try{
   const a=readIndependentCoupledSowingAdmission?.(),n=readIndependentSpringBandAdmission?.(),v=readIndependentNutrientAdmission?.(),w=a?.current_field,p=a?.p_lot,y=a?.synchronized_model;
   if(!a||!n||!v||a.nutrient_approval_ref!==v.approval_ref||n.nutrient_approval_ref!==v.approval_ref||!validManitobaCoupledSowingSourceV1(a,regional,{owner_ref:admission.approval_ref,valid_until_ms:Date.parse(admission.expires_at),...admission.modeled_work}))return false;
   const separate=[a.approval_ref,w.approval_ref,w.source_ref,w.temperature_approval_ref,w.issue_approval_ref,p.approval_ref,p.source_ref,y.approval_ref,y.source_ref,y.seed_path_approval_ref,n.approval_ref,n.field_access.approval_ref,n.field_access.source_ref,n.fertilizer_lot.approval_ref,n.fertilizer_lot.source_ref,...['approval_ref','site_approval_ref','stage_approval_ref','sample_approval_ref','target_approval_ref','input_ledger_approval_ref','n_label_approval_ref','p_label_approval_ref'].map(k=>v[k])];
   return separate.every(ref)&&new Set(separate).size===separate.length;
 }catch{return false;}};
 const grantCurrent=({admission})=>{try{const a=readIndependentSourceAdmission();return process.env.NODE_ENV!=='production'&&admission?.reference_only===true&&admission.continuous_reference===true&&validManitobaSowingModelAdmissionV1(a,admission.approval_ref)&&a.valid_until_ms<=Date.parse(admission.expires_at);}catch{return false;}};
 async function prepareSources({pool,writerPool=pool,profile,readPolicy,consent,current,signedReader,readRetainedCoupledPrior},modeled=false){
  const a=structuredClone(readIndependentSourceAdmission()),scope=structuredClone(consent.scope),actor='fdw_'+profile.subject,field=Object.fromEntries(fieldKeys.map(k=>[k,scope[k]])),w=a?.world;
  const {authority,getCredential}=signedReader.reader;
  // Read a single fresh policy for all predicates of this synchronous check.
  // No policy or credential is retained across an await or separate read.
  const live=()=>{try{if(closed||!current()||!isDeepStrictEqual(readIndependentSourceAdmission(),a)||!validManitobaSowingModelAdmissionV1(a,consent.owner_ref)||Date.now()>=consent.valid_until_ms)return false;const p=readPolicy();return p?.status==='ACTIVE'&&p.subject===profile.subject&&['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','READ_PRODUCTION_INPUTS','READ_DECISION_BASIS'].every(k=>p.field_grants.includes(k));}catch{return false;}};
  let closed=false,timer=null,busy=null,entry=null,lotPin=null;
  if(process.env.NODE_ENV==='production'||!pool||signedReader.reader.pool!==pool||!same(authority.scope,scope)||consent.actor_id!==actor||(modeled?consent.reference_only===true||consent.continuous_reference===true||!ref(consent.generic_sowing_approval_ref)||a.world.site.whole_seed_requirement_version!=='WHOLE_SEED_REQUIREMENT_V1':!consent.reference_only||!consent.continuous_reference)||!(consent.max_model_operations===0&&consent.max_model_water_m3===0||modeled&&ref(consent.generic_capability_set_approval_ref)&&ref(consent.generic_model_approval_ref)&&validGenericCapabilitySetPolicyV1(consent)&&validGenericModeledIrrigationPolicyV1(consent)&&Number.isSafeInteger(consent.max_model_operations)&&consent.max_model_operations>0&&consent.max_model_operations<=32&&Number.isFinite(consent.max_model_water_m3)&&consent.max_model_water_m3>0&&consent.max_model_water_m3<=10000)||consent.manual_work_request_approval_ref||!live())hold();
  const originalsCurrent=async()=>{try{return verifyManitobaGrainSowingOriginalsV1(await readRetainedOriginals());}catch{return false;}};
  const db=(await pool.query('SELECT current_database() db,current_user principal,version() engine,host(inet_server_addr()) ip,inet_server_port() port')).rows[0];
  if(modeled){
   const wr=(await writerPool.query('SELECT current_database() db,current_user principal,host(inet_server_addr()) ip,inet_server_port() port')).rows[0];
   if(process.env.MCFT_I1_TEST_ONLY!=='1'||pool===writerPool||db?.db!=='geox_pv02_i1_test'||db.principal!=='geox_i1_isolated_reader_v1'||db.ip!=='127.0.0.1'||Number(db.port)!==55480||wr?.db!==db.db||wr.principal!=='geox_runtime_v1'||wr.ip!==db.ip||Number(wr.port)!==55480)hold();
  }else if(pool!==writerPool||db?.db!=='template1'||db.principal!=='postgres'||!/Emscripten/.test(db.engine??''))hold();
  // Regional permissions must stay current, but the separately admitted soil
  // source does not depend on availability of temperature or seed-label bytes.
  if(!await originalsCurrent()&&!modeled&&typeof readIndependentNutrientAdmission!=='function')return {readProductionScienceInputsInTransaction:async()=>null,async close(){closed=true;}};
  const until=Math.min(a.valid_until_ms,consent.valid_until_ms),admissionHash=digest(a);
  const grant=async(action)=>{const token=await getCredential();if(!token||!live())hold();const g=await authority.authorize(token,scope.field_id,action);authority.assertCurrent(g,scope.field_id,action);return g;};
  const currentProgram=async(tx)=>{
   const pg=await grant('READ_FIELD_PROGRAM'),gg=await grant('READ_FIELD_GEOMETRY'),bg=await grant('READ_DECISION_BASIS');
   const p=await readCurrentManagerProgramV1(tx,pg,scope.program_id),season=(await tx.query('SELECT season_id,crop,start_date::text AS start_date,end_date::text AS end_date,status FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3',[scope.tenant_id,scope.field_id,scope.season_id])).rows;
   const geometry=(await fieldWeatherLocationFromReaderV1(tx,gg,scope.field_id)).binding;
   if(!p||p.fact_id!==scope.program_fact_id||p.source!=='manager/field-program/v1'||!same({...p.payload,program_fact_id:p.fact_id},scope)||p.payload.status!=='DRAFT'||p.payload.crop_code!==w.crop_code||p.payload.targets?.yield_target_basis?.product_type!==w.product_type||p.payload.manager_reported_sowing||
      season.length!==1||season[0].crop!==w.crop_code||season[0].status!=='PLANNED'||!season[0].start_date||!season[0].end_date||!geometry||digest(geometry.geometry)!==w.geometry_sha256||!await managerCropProductionScienceEnabledV1(tx,bg,p))return null;
   authority.assertCurrent(pg,scope.field_id,'READ_FIELD_PROGRAM');authority.assertCurrent(gg,scope.field_id,'READ_FIELD_GEOMETRY');authority.assertCurrent(bg,scope.field_id,'READ_DECISION_BASIS');return live()?{p,season:season[0],geometry}:null;
  };
  const ordinal=()=>w.temperature_observations.findLastIndex(x=>x.available_at_ms<=Date.now());
  const makeId=(kind,extra)=>'regional_sowing_'+digest({scope,admissionHash,kind,extra});
  const readRecords=(tx,ids)=>readManagerLocalRegionalSourceRecordsV1(tx,scope,admissionHash,ids);
  const readRecord=async(tx,id)=>(await readRecords(tx,[id]))?.get(id)??null;
  const retain=async(tx,kind,extra,payload)=>{
   const id=makeId(kind,extra),base={kind,fact_id:id,scope,admission_sha256:admissionHash,...flags,...payload};
   let saved=await readRecord(tx,id);if(saved){const {actual_retained_at,content_sha256,...rest}=saved;if(!isDeepStrictEqual(rest,base))hold();return saved;}
   const actual_retained_at=iso(Date.now()),record=seal({...base,actual_retained_at});
   await tx.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[id,actual_retained_at,recordSource,JSON.stringify({type:sourceType,payload:record})]);
   saved=await readRecord(tx,id);if(!isDeepStrictEqual(saved,record))hold();return saved;
  };
  const nutrients=createManitobaNutrientModelReaderV1({readAdmission:readIndependentNutrientAdmission,readOriginals:readRetainedNutrientOriginals,regional:a,scope,field,until,current:live,retain,readRecord,readRecords});
  const band=modeled&&consent.generic_spring_band_n_approval_ref?createManitobaSpringBandSourceV1({readAdmission:readIndependentSpringBandAdmission,readRetainedLotOriginal:readRetainedFertilizerLotOriginal,regional:a,consent,scope,current:live,retain,readRecord,readRecords}):null;
  const joint=modeled&&consent.generic_joint_side_band_p_approval_ref&&typeof readRetainedCoupledPrior==='function'?createManitobaCoupledSowingSourceV1({readAdmission:readIndependentCoupledSowingAdmission,readRetainedPOriginal:readRetainedPFertilizerLotOriginal,readRetainedSynchronizationOriginal,regional:a,consent,scope,current:live,retain,readRecord,readRecords}):null;
  // Prior arrangement is sourced from the exact retained original Plan by
  // the native host, not from a forecast being replayed as current.
  async function readCurrentCoupled(tx,prog){
   if(!joint?.latestObservationRef()||!live()||!prog)return null;
   const prior=await readRetainedCoupledPrior(tx,prog.p);if(!prior)return null;
   const v=await joint.read(tx,prior);return v?{...v,prior}:null;
  }
  async function refreshCoupled(){
   if(!joint||!live()||Date.now()<w.forecast.start_at_ms||!joint.hasDueObservation())return;
   const tx=await writerPool.connect();try{await tx.query('BEGIN');const prog=await currentProgram(tx);if(!prog){await tx.query('ROLLBACK');return;}
    const site=await readRecord(tx,makeId('SITE_SUPPORT',prog.geometry.boundary_sha256)),calendar=await readRecord(tx,makeId('MODEL_CALENDAR',w.calendar));
    const next=site&&calendar?await joint.refresh(tx,prog,{site,calendar}):null;
    if(!next||!live()){await tx.query('ROLLBACK');return;}await tx.query('COMMIT');joint.install(next);
    console.log('REGIONAL_COUPLED_CURRENT_SOURCE_RETAINED',JSON.stringify({program_fact_id:scope.program_fact_id,index:next.index,source_event_ref:next.normalized.fact_id,actual_observed_at_ms:next.raw.observed_at_ms,actual_retained_at:next.normalized.actual_retained_at,test_only:true,action_authority:false}));
   }catch{await tx.query('ROLLBACK').catch(()=>{});}finally{tx.release();}
  }
  async function refresh(){
   if(!live()||Date.now()>=w.forecast.start_at_ms){entry=null;return;}
   const i=ordinal();if(i<0||entry?.index===i)return;
   const tx=await writerPool.connect();try{await tx.query('BEGIN');const prog=await currentProgram(tx);if(!prog||!await originalsCurrent()||!live()||i!==ordinal()){await tx.query('ROLLBACK');entry=null;return;}
    const support=await retain(tx,'TEMPERATURE_DEPTH_SUPPORT',prog.geometry.boundary_sha256,{approval_ref:a.temperature_approval_ref,depth_cm:source.temperature_support_depth_cm,semantics:'INDEPENDENT_MODELED_TEMPERATURE_SUPPORT_NOT_REAL_SENSOR',boundary_sha256:prog.geometry.boundary_sha256});
    const site=await retain(tx,'SITE_SUPPORT',prog.geometry.boundary_sha256,{approval_ref:a.region_approval_ref,region:w.region,site:w.site,boundary_sha256:prog.geometry.boundary_sha256,geometry_sha256:w.geometry_sha256,manifest_sha256:manifest});
    const calendar=await retain(tx,'MODEL_CALENDAR',w.calendar,{approval_ref:a.calendar_approval_ref,calendar:w.calendar});
    const lot=await retain(tx,'SEED_LOT_SUPPORT',w.lot.original_sha256,{approval_ref:a.lot_approval_ref,lot:w.lot,semantics:'INDEPENDENT_CURRENT_MODELED_SEED_LOT_QUALITY_NOT_REAL_CERTIFICATION'});
    // At most the currently delivered source event. An overdue/skipped event
    // is not assigned a fictional earlier observation time.
    const observed_at_ms=Date.now();
    const raw=await retain(tx,'RAW_TEMPERATURE',i,{approval_ref:a.temperature_approval_ref,ordinal:i,depth_cm:source.temperature_support_depth_cm,value_c:w.temperature_observations[i].value_c,observed_at_ms,available_at_ms:w.temperature_observations[i].available_at_ms,source_support_ref:support.fact_id,source_support_sha256:support.content_sha256});
    const normalized=await retain(tx,'NORMALIZED_TEMPERATURE',i,{ordinal:i,raw_ref:raw.fact_id,raw_sha256:raw.content_sha256,observed_at_ms:raw.observed_at_ms,value_c:raw.value_c,unit:'C',depth_cm:source.temperature_support_depth_cm});
    const previous=i>0?await readRecord(tx,makeId('NORMALIZED_TEMPERATURE',i-1)):null;
    const previousRaw=previous?await readRecord(tx,previous.raw_ref):null;
    if(!live()||i!==ordinal())hold();await tx.query('COMMIT');
    // A skipped previous observation leaves real current evidence incomplete.
    entry=previous&&previousRaw&&previous.raw_sha256===previousRaw.content_sha256&&previous.observed_at_ms<normalized.observed_at_ms?{index:i,site,calendar,lot,support,raw,normalized,previous,previousRaw,geometry:prog.geometry,season:prog.season}:null;
    if(entry)console.log('REGIONAL_SOWING_INDEPENDENT_REFERENCE_RETAINED',JSON.stringify({program_fact_id:scope.program_fact_id,region:w.region,index:i,source_refs:[raw.fact_id,normalized.fact_id,previousRaw.fact_id,previous.fact_id],observed_at_ms:raw.observed_at_ms,depth_cm:source.temperature_support_depth_cm,modeled_day:w.calendar.modeled_day,test_only:true,action_authority:false}));
   }catch{await tx.query('ROLLBACK').catch(()=>{});entry=null;}finally{tx.release();}
  }
  // An incomplete pair must not attempt to re-create the same observation.
  let attempted=-1;
  async function refreshNutrients(){
   const permit=nutrients?.due();if(!permit)return;
   const tx=await writerPool.connect();try{await tx.query('BEGIN');const prog=await currentProgram(tx);if(!prog){await tx.query('ROLLBACK');return;}
    const site=await retain(tx,'SITE_SUPPORT',prog.geometry.boundary_sha256,{approval_ref:a.region_approval_ref,region:w.region,site:w.site,boundary_sha256:prog.geometry.boundary_sha256,geometry_sha256:w.geometry_sha256,manifest_sha256:manifest});
    const calendar=await retain(tx,'MODEL_CALENDAR',w.calendar,{approval_ref:a.calendar_approval_ref,calendar:w.calendar});
    const next=await nutrients.refresh(tx,prog,{site,calendar},permit);
    if(!next||!live()){await tx.query('ROLLBACK');return;}await tx.query('COMMIT');nutrients.install(next);
   }catch{await tx.query('ROLLBACK').catch(()=>{});}finally{tx.release();}
  }
  async function refreshBandSources(){
   const permit=band?.due();if(!permit)return;
   const tx=await writerPool.connect();try{await tx.query('BEGIN');const prog=await currentProgram(tx);if(!prog){await tx.query('ROLLBACK');return;}
    const nutrition=await nutrients?.read(tx,prog.p,{decision_cutoff:iso(Date.now())},prog.geometry);
    const next=await band.refresh(tx,prog,nutrition,permit);
    if(!next||!live()){await tx.query('ROLLBACK');return;}await tx.query('COMMIT');band.install(next);
   }catch{await tx.query('ROLLBACK').catch(()=>{});}finally{tx.release();}
  }
  const tick=()=>busy??(busy=(async()=>{const i=ordinal();if(i!==attempted){attempted=i;await refresh();}await refreshNutrients();await refreshBandSources();await refreshCoupled();})().finally(()=>{busy=null;}));
  await tick();timer=setInterval(()=>void tick(),250);
  const currentEntry=r=>live()&&entry===r&&r?.index===ordinal()&&Date.now()<Math.min(until,w.forecast.start_at_ms);
  async function readCurrentSeedLot(){
   if(!modeled||!live())return null;const r=entry;if((!currentEntry(r)&&!joint?.latestObservationRef())||!await originalsCurrent())return null;
   const tx=await pool.connect();try{await tx.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const prog=await currentProgram(tx),sg=await grant('READ_PRODUCTION_INPUTS');
    const coupled=prog&&!currentEntry(r)?await readCurrentCoupled(tx,prog):null;const lotCurrent=()=>currentEntry(r)||!!coupled&&joint?.latestObservationRef()===coupled.source_event_ref&&coupled.assertCurrent();
    if(!prog||!lotCurrent()||prog.geometry.boundary_sha256!==(currentEntry(r)?r.geometry.boundary_sha256:coupled?.site?.boundary_sha256)){await tx.query('ROLLBACK');lotPin=null;return null;}
    const seasonal=await readManagerSeasonProductionInputsV1(tx,sg,scope.season_id);
    const e=projectGeoxProductionEvidenceV1({program:prog.p,decision_cutoff:iso(Date.now()),mode:'CAPTURE',seasonal:{scope:field,fact_id:seasonal.current?.fact_id??null,item:seasonal}});
    const l=w.lot,seed=e?.seed;
    // The seed quality fact is immutable and independently retained. After
    // a process restart the old forecast entry is absent; use the current
    // independent coupled observation, original Plan intake and the exact
    // original seed lot row, not a recreated forecast or manager entry.
    const saved=await readRecord(tx,makeId('SEED_LOT_SUPPORT',l.original_sha256));
    const lotSupport=selectRetainedRegionalSeedLotSupportV1({saved,entry:r,observationCurrent:currentEntry(r),coupled,seedIntake:e?.seasonal_ref,lot:l,approval_ref:a.lot_approval_ref,now:Date.now()});
    if(!seed||seed.source_kind!=='RETAINED_ORIGINAL'||!['variety_name','lot_code','supplier','maturity_system','maturity_value','original_sha256'].every(k=>seed[k]===l[k])||e.seasonal_ref?.original_sha256!==l.original_sha256||!lotSupport){await tx.query('ROLLBACK');lotPin=null;return null;}
    const anchors=(await tx.query('SELECT fact_id,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[[seasonal.current.fact_id,lotSupport.fact_id]])).rows;
    if(anchors.length!==2||!lotCurrent()){await tx.query('ROLLBACK');lotPin=null;return null;}
    const lot={seed_lot_ref:seasonal.current.fact_id,seed_lot_sha256:digest(anchors.find(x=>x.fact_id===seasonal.current.fact_id).record_json),seed_quality_ref:lotSupport.fact_id,seed_quality_sha256:digest(anchors.find(x=>x.fact_id===lotSupport.fact_id).record_json),lot_code:l.lot_code,valid_until_ms:joint?Math.min(until,coupled?Date.parse(coupled.condition.valid_until):until):Math.min(until,w.forecast.start_at_ms)};
    authority.assertCurrent(sg,scope.field_id,'READ_PRODUCTION_INPUTS');await tx.query('COMMIT');if(!lotCurrent())return null;lotPin={entry:r,lot,lotCurrent};return structuredClone(lot);
   }catch{await tx.query('ROLLBACK').catch(()=>{});lotPin=null;return null;}finally{tx.release();}
  }
  // Identity only, not a current sowing or thermal/science qualification.
  // The shared post-settlement readers use the actual current signed service
  // grants and exact authorized region, boundary, seed photo and active Skill.
  // The caller's original transaction is used when supplied, never nested.
  async function readCurrentSettledCropIdentity(tx=null){
   if(!live()||!await originalsCurrent())return null;
   const own=!tx,db=tx??await pool.connect();try{
    if(own)await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const prog=await currentProgram(db),sg=await grant('READ_PRODUCTION_INPUTS');
    if(!prog){if(own)await db.query('COMMIT');return null;}
    const seasonal=await readManagerSeasonProductionInputsV1(db,sg,scope.season_id),e=projectGeoxProductionEvidenceV1({program:prog.p,decision_cutoff:iso(Date.now()),mode:'CAPTURE',seasonal:{scope:field,fact_id:seasonal.current?.fact_id??null,item:seasonal}}),i=selectManagerThermalCultivarIdentityV1(prog.p,e),seed=e?.seed,l=w.lot;
    authority.assertCurrent(sg,scope.field_id,'READ_PRODUCTION_INPUTS');
    const value=seed?.source_kind==='RETAINED_ORIGINAL'&&['variety_name','lot_code','supplier','maturity_system','maturity_value','original_sha256'].every(k=>seed[k]===l[k])&&e.seasonal_ref?.original_sha256===l.original_sha256&&i.status==='IDENTITY_ONLY'&&i.cultivar_id===l.variety_name&&i.identity_reference?.seasonal_fact_id===seasonal.current?.fact_id?{
      scope:Object.fromEntries(keys.slice(0,6).map(k=>[k,scope[k]])),program_fact_id:scope.program_fact_id,region:w.region,crop_code:w.crop_code,product_type:w.product_type,cultivar_id:i.cultivar_id,boundary_sha256:prog.geometry.boundary_sha256,boundary_version:prog.geometry.updated_ts_ms,seed_fact_id:seasonal.current.fact_id,seed_label_sha256:l.original_sha256,maturity_system:l.maturity_system,maturity_value:l.maturity_value,season_start:prog.season.start_date,season_end:prog.season.end_date}:null;
    if(own)await db.query('COMMIT');return live()&&value?value:null;
   }catch{if(own)await db.query('ROLLBACK').catch(()=>{});return null;}finally{if(own)db.release();}
  }
  const assertSeedLotCurrent=l=>!!lotPin&&lotPin.lotCurrent()&&isDeepStrictEqual(lotPin.lot,l)&&l.valid_until_ms>Date.now();
  async function readCurrentBandSources(tx=null){
   if(!band||!live())return null;const own=!tx,db=tx??await pool.connect();try{if(own)await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const prog=await currentProgram(db);const nutrition=prog?await nutrients?.read(db,prog.p,{decision_cutoff:iso(Date.now())},prog.geometry):null,result=prog?await band.read(db,nutrition):null;if(own)await db.query('COMMIT');return result;}catch{if(own)await db.query('ROLLBACK').catch(()=>{});return null;}finally{if(own)db.release();}
  }
  const latestObservationRef=()=>{
   const coupled=joint?.latestObservationRef();if(coupled)return coupled;
   const temperature=currentEntry(entry)?{ref:entry.normalized.fact_id,at_ms:entry.normalized.observed_at_ms}:null,access=band?.latestObservation();
   // Independent field access may open review before a warm sowing pair.
   // Neither chooses a work candidate.
   return access&&(!temperature||access.at_ms>temperature.at_ms)?access.ref:temperature?.ref??null;
  };
  const assertSourceCurrent=async ref=>{if(joint&&ref===joint.latestObservationRef()){const tx=await pool.connect();try{await tx.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const prog=await currentProgram(tx),v=await readCurrentCoupled(tx,prog);await tx.query('COMMIT');return v?.source_event_ref===ref&&v.assertCurrent();}catch{await tx.query('ROLLBACK').catch(()=>{});return false;}finally{tx.release();}}if(band&&ref===band.latestObservationRef()){const evidence=await readCurrentBandSources();return evidence?.source_event_ref===ref;}const r=entry;if(!currentEntry(r)||ref!==r.normalized.fact_id||!await originalsCurrent())return false;
   const tx=await pool.connect();try{await tx.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const prog=await currentProgram(tx),okay=!!prog&&prog.geometry.boundary_sha256===r.geometry.boundary_sha256&&isDeepStrictEqual(await readRecord(tx,r.raw.fact_id),r.raw)&&isDeepStrictEqual(await readRecord(tx,r.normalized.fact_id),r.normalized)&&currentEntry(r);await tx.query('COMMIT');return okay&&currentEntry(r);}catch{await tx.query('ROLLBACK').catch(()=>{});return false;}finally{tx.release();}};
  async function readProductionScienceInputsInTransaction(tx,g,p,e,_trace,mode){
   const r=entry;if(mode==='REPLAY'||!live()||!same(g,scope,fieldKeys)||g.actor_id!==actor||g.action!=='READ_DECISION_BASIS'||p.fact_id!==scope.program_fact_id||!same(e.scope,scope,fieldKeys)||e.program_fact_id!==p.fact_id||e.season_id!==scope.season_id)return null;
   authority.assertCurrent(g,scope.field_id,'READ_DECISION_BASIS');const prog=await currentProgram(tx);if(!prog)return null;
   const nutrition=await nutrients?.read(tx,p,e,prog.geometry);
   const nutrientOnly=()=>nutrition?{inputs:nutrition.inputs,selection:nutrition.selection,assertCurrent:()=>{authority.assertCurrent(g,scope.field_id,'READ_DECISION_BASIS');if(!live()||!nutrition.assertCurrent())hold();}}:null;
   const jointSource=await readCurrentCoupled(tx,prog);
   if(jointSource&&jointSource.decision_cutoff===e.decision_cutoff&&e.seed?.source_kind==='RETAINED_ORIGINAL'&&e.seasonal_ref?.fact_id===jointSource.prior.evidence?.seasonal_ref?.fact_id&&e.seed.original_sha256===w.lot.original_sha256&&e.seed.lot_code===w.lot.lot_code&&await originalsCurrent()){
    const {site,seed_quality,condition}=jointSource,selection=[pin('sowing.site',site),pin('sowing.seed_quality',seed_quality),pin('sowing.conditions.0',condition),{role:'independent.manitoba_sowing_source_manifest',ref:'sha256:'+manifest,sha256:manifest}];
    const assertCurrent=()=>{authority.assertCurrent(g,scope.field_id,'READ_DECISION_BASIS');if(!jointSource.assertCurrent()||!live()||nutrition&&!nutrition.assertCurrent())hold();};assertCurrent();
    return {inputs:{sowing:{site,seed_quality,conditions:[condition]},...nutrition?.inputs},selection:[...selection,...(nutrition?.selection??[])],assertCurrent};
   }
   const seed=e.seed,l=w.lot;
   if(!currentEntry(r)||seed?.source_kind!=='RETAINED_ORIGINAL'||!['variety_name','lot_code','supplier','maturity_system','maturity_value','original_sha256'].every(k=>seed[k]===l[k])||e.seasonal_ref?.original_sha256!==l.original_sha256||!await originalsCurrent())return nutrientOnly();
   if(prog.geometry.boundary_sha256!==r.geometry.boundary_sha256||!isDeepStrictEqual(prog.season,r.season))return nutrientOnly();
   const expectedRows=[r.site,r.calendar,r.lot,r.support,r.raw,r.normalized,r.previous,r.previousRaw],retainedRows=await readRecords(tx,expectedRows.map(x=>x.fact_id));if(!retainedRows||expectedRows.some(x=>!isDeepStrictEqual(retainedRows.get(x.fact_id),x)))return nutrientOnly();
   const issued_at=[r.site,r.calendar,r.lot,r.support,r.raw,r.normalized,r.previous,r.previousRaw].map(x=>x.actual_retained_at).sort().at(-1);
   if(!currentEntry(r)||issued_at>e.decision_cutoff||iso(w.forecast.start_at_ms)<e.decision_cutoff||w.forecast.end_at_ms>until||r.raw.observed_at_ms>Date.parse(e.decision_cutoff))return nutrientOnly();
   const fact=(kind,payload)=>seal({scope:field,program_id:scope.program_id,program_fact_id:scope.program_fact_id,season_id:scope.season_id,fact_id:makeId(kind,r.index),issued_at,...flags,...payload});
   const site=fact('SCIENCE_SITE',{region:w.region,reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date:r.season.start_date,season_end_date:r.season.end_date,...(modeled&&w.calendar.semantics==='SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK'&&w.calendar.modeled_day>=r.season.start_date&&w.calendar.modeled_day<=r.season.end_date?{model_season_clock:'INDEPENDENT_LOGICAL_MODEL_SEASON_NOT_WALL_CLOCK_V1',model_season_day:w.calendar.modeled_day}:{}),source_manifest_sha256:manifest,source_content_sha256:source.source_sha256,source_version:source.version,source_rights_status:source.rights,source_attribution:source.attribution,source_bytes_retained:true,source_lane:'INDEPENDENT_SIMULATED_DEV_ONLY',source_approval_ref:a.region_approval_ref,boundary_ref:r.site.fact_id,boundary_sha256:r.geometry.boundary_sha256,region_support_ref:r.site.fact_id,region_support_sha256:r.site.content_sha256,model_calendar_ref:r.calendar.fact_id,model_calendar_sha256:r.calendar.content_sha256,applicability_support_ref:r.site.fact_id,applicability_support_sha256:r.site.content_sha256,applicability_semantics:'INDEPENDENT_LOCAL_HYBRID_ENVIRONMENT_ORDINARY_GRAIN_MODEL_SUPPORT',...w.site,cultivar_name:l.variety_name,cultivar_maturity_system:l.maturity_system,cultivar_maturity_value:l.maturity_value,valid_until:iso(until)});
   const quality=fact('SCIENCE_LOT',{lot_code:l.lot_code,variety_name:l.variety_name,seed_label_sha256:l.original_sha256,seeds_per_package:l.seeds_per_package,field_emergence_fraction:l.field_emergence_fraction,source_ref:r.lot.fact_id,source_approval_ref:a.lot_approval_ref,semantics:'INDEPENDENT_CURRENT_MODELED_SEED_LOT_QUALITY_NOT_REAL_CERTIFICATION',valid_until:iso(until)});
   const obs=(n,raw)=>({fact_id:n.fact_id,raw_ref:raw.fact_id,content_sha256:n.content_sha256,raw_sha256:raw.content_sha256,ts_ms:n.observed_at_ms,value:n.value_c});
   const f=w.forecast,condition=fact('SCIENCE_CONDITION',{evidence_kind:'ISOLATED_FIXTURE',source_ref:r.raw.fact_id,source_approval_ref:a.temperature_approval_ref,start:iso(f.start_at_ms),end:iso(f.end_at_ms),valid_until:iso(until),depth_cm:f.seed_depth_support_cm,temperature_support_semantics:'INDEPENDENT_MODELED_TEMPERATURE_AT_4_INCHES_NOT_SEED_DEPTH',temperature_support_depth_cm:f.temperature_support_depth_cm,soil_temperature_c:f.soil_temperature_c,modeled_day:w.calendar.modeled_day,model_calendar_sha256:r.calendar.content_sha256,seedbed_fine:f.seedbed_fine,trafficable:f.trafficable,moist_seed_zone:f.moist_seed_zone,no_frost_risk:f.no_frost_risk,no_rain_access_risk:f.no_rain_access_risk,raw_temperature_depth_observations:{semantics:'EXACT_SIMULATED_MB_FOUR_INCH_TEMPERATURE_OBSERVATION_PAIR_TEST_ONLY',source_support_ref:r.support.fact_id,source_support_sha256:r.support.content_sha256,depth_cm:source.temperature_support_depth_cm,previous:obs(r.previous,r.previousRaw),current:obs(r.normalized,r.raw)}});
   const selection=[pin('sowing.site',site),pin('sowing.seed_quality',quality),pin('sowing.conditions.0',condition),{role:'independent.manitoba_sowing_source_manifest',ref:'sha256:'+manifest,sha256:manifest}];
   const assertCurrent=()=>{authority.assertCurrent(g,scope.field_id,'READ_DECISION_BASIS');if(!currentEntry(r)||nutrition&&!nutrition.assertCurrent())hold();};assertCurrent();
   return {inputs:{sowing:{site,seed_quality:quality,conditions:[condition]},...nutrition?.inputs},selection:[...selection,...(nutrition?.selection??[])],assertCurrent};
  }
  async function readRetainedDecisionCutoff(tx,g,p){
   if(!joint||!live()||!same(g,scope,fieldKeys)||g.actor_id!==actor||g.action!=='READ_DECISION_BASIS'||p.fact_id!==scope.program_fact_id)return null;
   authority.assertCurrent(g,scope.field_id,'READ_DECISION_BASIS');const prog=await currentProgram(tx),v=await readCurrentCoupled(tx,prog);return v&&v.assertCurrent()?v.decision_cutoff:null;
  }
  async function readCurrentCoupledSources(tx=null){const own=!tx,db=tx??await pool.connect();try{if(own)await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const prog=await currentProgram(db),v=await readCurrentCoupled(db,prog),nutrition=v&&prog?await nutrients?.read(db,prog.p,{decision_cutoff:v.decision_cutoff},prog.geometry):null;if(own)await db.query('COMMIT');return v?{...v,nutrition}:null;}catch{if(own)await db.query('ROLLBACK').catch(()=>{});return null;}finally{if(own)db.release();}}
  async function retainCurrentCoupledReference(input){
   if(!joint||!live()||!input?.physical_reference||!input?.coupled_reference)return null;
   const {physical_reference:physical,coupled_reference:coupled,current_reference:sc,prior_checkpoint_revision,prior_checkpoint_sha256}=input;
   const {reference_sha256:ph,...pb}=physical,{reference_sha256:ch,...cb}=coupled;
   if(ph!==digest(pb)||ch!==digest(cb)||coupled.sowing_current_reference_sha256!==ph||coupled.sowing_current_evaluator_result_sha256!==sc?.result_sha256||!same(coupled.scope,scope)||!same(physical.scope,scope)||coupled.consent_ref!==consent.approval_ref||coupled.model_joint_side_band_p_approval_ref!==consent.generic_joint_side_band_p_approval_ref)return null;
   const tx=await writerPool.connect();try{await tx.query('BEGIN');const prog=await currentProgram(tx),v=await readCurrentCoupled(tx,prog);if(!v||v.source_event_ref!==coupled.source_event_ref||v.condition.content_sha256!==physical.current_source_sha256||!v.assertCurrent()||!live()){await tx.query('ROLLBACK');return null;}
    const saved=await retain(tx,'MB_COUPLED_CURRENT_SCIENCE_REFERENCE',ch,{approval_ref:v.admission.model_work_approval_ref,consent_ref:consent.approval_ref,source_event_ref:v.source_event_ref,physical_reference:physical,coupled_reference:coupled,current_evaluator_result_sha256:sc.result_sha256,prior_checkpoint_revision,prior_checkpoint_sha256,region:v.site.region,regional_method:sc.regional_method,boundary_sha256:v.site.boundary_sha256,source_manifest_sha256:v.site.source_manifest_sha256,source_version:v.site.source_version,semantics:'INDEPENDENT_CURRENT_COUPLED_MODEL_REFERENCE_NOT_ACTUAL_OPERATION',model_calendar_sha256:physical.model_calendar_sha256,modeled_day:physical.modeled_day});
    if(!saved||!v.assertCurrent()||!live()){await tx.query('ROLLBACK');return null;}await tx.query('COMMIT');return saved;
   }catch{await tx.query('ROLLBACK').catch(()=>{});return null;}finally{tx.release();}
  }
  async function retainVerifiedNSettlement(input){
   if(!joint||!live())return null;const tx=await writerPool.connect();try{await tx.query('BEGIN');const prog=await currentProgram(tx);if(!prog){await tx.query('ROLLBACK');return null;}const next=await nutrients?.retainVerifiedSpringBandNEffect(tx,{...input,program:prog.p});if(!next||!live()){await tx.query('ROLLBACK');return null;}await tx.query('COMMIT');if(!nutrients.installVerifiedSpringBandNEffect(next))return null;console.log('REGIONAL_COUPLED_N_LEDGER_SUCCESSOR_RETAINED',JSON.stringify({program_fact_id:scope.program_fact_id,source_ref:next.successor.fact_id,source_sha256:next.successor.content_sha256,receipt_id:next.receipt.receipt_id,test_only:true,action_authority:false}));return next.successor;}catch{await tx.query('ROLLBACK').catch(()=>{});return null;}finally{tx.release();}
  }
  const close=async()=>{closed=true;clearInterval(timer);entry=null;lotPin=null;nutrients?.clear();band?.clear();joint?.clear();await busy;};
  if(!modeled)return {readProductionScienceInputsInTransaction,readCurrentSettledCropIdentity,close};
  // Existing Manitoba nutrition qualification is not established. Source
  // site suitability cannot prove there are no required pre-sowing measures.
  // The original typed controller may read current independent facts and
  // resources but cannot get a valid execution proof from this adapter.
  return {readProductionScienceInputsInTransaction,close,latestObservationRef,readCurrentSettledCropIdentity,...(joint?{readRetainedDecisionCutoff,retainVerifiedNSettlement,readCurrentCoupledSources,retainCurrentCoupledReference}:{}),fieldSource:{assertSourceCurrent,readCurrentSeedLot,assertSeedLotCurrent,...(band?{readCurrentBandSources,readCurrentBandFieldAccess:async()=> (await readCurrentBandSources())?.field_access??null,readCurrentFertilizerLot:async()=>(await readCurrentBandSources())?.lot??null,assertBandFieldAccessCurrent:band.assertFieldCurrent,assertFertilizerLotCurrent:band.assertLotCurrent}:{}),
   readCurrentModeledSowingProof:async()=>null,assertModeledSowingProofCurrent:()=>false}};
 }
 return Object.freeze({mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,grantCurrent,
  modeledGrantCurrent:({admission})=>{try{const a=readIndependentSourceAdmission();return process.env.NODE_ENV!=='production'&&admission?.reference_only===false&&ref(admission.modeled_work?.generic_sowing_approval_ref)&&validManitobaSowingModelAdmissionV1(a,admission.approval_ref)&&a.world.site.whole_seed_requirement_version==='WHOLE_SEED_REQUIREMENT_V1'&&a.valid_until_ms<=Date.parse(admission.expires_at)&&(!admission.modeled_work.generic_joint_side_band_p_approval_ref||typeof readIndependentCoupledSowingAdmission==='function'&&typeof readRetainedPFertilizerLotOriginal==='function'&&typeof readRetainedSynchronizationOriginal==='function'&&independentCoupledGrantCurrent(admission,a));}catch{return false;}},
  readIndependentModeledSourceIdentity:()=>{try{const a=readIndependentSourceAdmission();return validManitobaSowingModelAdmissionV1(a,a.workspace_approval_ref)?{source_approval_refs:[a.approval_ref,a.region_approval_ref,a.lot_approval_ref,a.temperature_approval_ref,a.calendar_approval_ref],lot_code:a.world.lot.lot_code,seed_label_sha256:a.world.lot.original_sha256}:null;}catch{return null;}},
  prepareSources:config=>prepareSources(config,false),prepareModeledSources:config=>prepareSources(config,true)});
}
