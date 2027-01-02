// Independent modeled field-observation reference provider for the existing
// local TEST_ONLY host. No real sensing, prescription or operational authority.
// The environment owns raw forecast/inspection availability, never the
// dependency decision or work request. The original science reader owns that.
import {isDeepStrictEqual} from 'node:util';
import {validateIsolatedManualSowingAdmissionV1,prepareManagerLocalManualSowingSourceV1} from './manager-local-manual-sowing-source.mjs';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {readCurrentManagerProgramV1} from '../../../apps/server/src/domain/program/manager_field_program_v1.ts';
import {managerCropProductionScienceEnabledV1} from '../../../apps/server/src/domain/program/manager_crop_skill_v1.ts';
import {readManagerSeasonProductionInputsV1} from '../../../apps/server/src/routes/manager_production_inputs_v1.ts';
import {projectGeoxProductionEvidenceV1} from '../../../apps/server/src/domain/agronomy/production-evidence-v1.mjs';
import {evaluateProductionScienceV1} from '../../../apps/server/src/domain/decision/manager_production_science_v1.ts';
import {currentSeedbedObservationDependencyV1} from '../../../apps/server/src/routes/manager_field_work_records_v1.ts';

const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'];
const fieldKeys=keys.slice(0,4),same=(a,b,ks=keys)=>ks.every(k=>typeof a?.[k]==='string'&&a[k]===b?.[k]);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const exact=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const ms=x=>Number.isSafeInteger(x)&&x>0;
const num=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const iso=x=>new Date(x).toISOString(),flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
const source='test-only/independent-observation-reference/v1',type='simulated_preseason_science_world_source_v1';
const hold=()=>{throw Error('ISOLATED_OBSERVATION_REFERENCE_NOT_CURRENT');};
const seal=x=>({...x,content_sha256:digest(x)});
export function validateIsolatedObservationAdmissionV1(a,owner,now=Date.now()){
 try{
  const h=a?.human_support,s=a?.source,w=s?.world,f=w?.forecast,updates=w?.seedbed_observations;
  return exact(a,['schema','status','approval_ref','valid_until_ms','human_support','source',...(Object.hasOwn(a??{},'manual_sowing')?['manual_sowing']:[]),...Object.keys(flags)])&&a.schema==='geox.local-owner-observation-reference.v1'&&a.status==='ACTIVE'&&Object.entries(flags).every(([k,v])=>a[k]===v)&&
   id(a.approval_ref)&&a.approval_ref!==owner&&ms(a.valid_until_ms)&&a.valid_until_ms>now&&
   exact(h,['method_ref','access_ref','valid_until_ms'])&&id(h.method_ref)&&id(h.access_ref)&&ms(h.valid_until_ms)&&h.valid_until_ms>now&&h.valid_until_ms<=a.valid_until_ms&&
   exact(s,['approval_ref','source_ref','version','valid_until_ms','world'])&&[s.approval_ref,s.source_ref,s.version].every(id)&&s.approval_ref!==a.approval_ref&&s.approval_ref!==owner&&s.source_ref.startsWith('test:')&&ms(s.valid_until_ms)&&s.valid_until_ms<=a.valid_until_ms&&
   exact(w,['crop_code','region','texture','forecast','seedbed_observations'])&&id(w.crop_code)&&w.region==='NL'&&['HEAVY_CLAY_LOAM','LIGHT_SAND_LOESS'].includes(w.texture)&&
   exact(f,['start_at_ms','end_at_ms','depth_cm','soil_temperature_c','previous_soil_temperature_c','trafficable','moist_seed_zone','no_frost_risk','no_rain_access_risk'])&&
   ms(f.start_at_ms)&&ms(f.end_at_ms)&&f.end_at_ms>f.start_at_ms&&f.end_at_ms<=s.valid_until_ms&&f.end_at_ms-now<=72*3600000&&num(f.depth_cm,.1,30)&&num(f.soil_temperature_c,-30,60)&&num(f.previous_soil_temperature_c,-30,60)&&
   ['trafficable','moist_seed_zone','no_frost_risk','no_rain_access_risk'].every(k=>typeof f[k]==='boolean')&&
   Array.isArray(updates)&&updates.length>=1&&updates.length<=8&&updates.every((r,i)=>exact(r,['available_at_ms','seedbed_fine'])&&ms(r.available_at_ms)&&r.available_at_ms<f.start_at_ms&&(r.seedbed_fine===null||typeof r.seedbed_fine==='boolean')&&(!i||r.available_at_ms>updates[i-1].available_at_ms))&&(!Object.hasOwn(a,'manual_sowing')||validateIsolatedManualSowingAdmissionV1(a.manual_sowing,a,owner,now));
 }catch{return false;}
}
export async function prepareManagerLocalObservationSourceV1({pool,sourcePool=pool,profile,consent,current,readAdmission,signedReader,registeredManualEffectProvider}){
 const a=structuredClone(readAdmission()?.observation_reference),scope=structuredClone(consent.scope),actor='fdw_'+profile.subject;
 if(process.env.NODE_ENV==='production'||!validateIsolatedObservationAdmissionV1(a,consent.owner_ref)||a.approval_ref!==consent.manual_work_request_approval_ref||a.approval_ref===consent.approval_ref||a.source.approval_ref===consent.approval_ref||a.valid_until_ms<consent.valid_until_ms||
    consent.reference_only!==true||consent.continuous_reference!==true||consent.max_model_operations!==0||consent.max_model_water_m3!==0||consent.test_only!==true||consent.production_hold!==true||consent.physical_execution!==false||consent.actor_id!==actor||
    !same(scope,signedReader.reader.authority.scope)||signedReader.reader.pool!==pool||typeof signedReader.createObservationRequestAuthority!=='function'||!current())hold();
 const ptr={approval_ref:a.approval_ref,method_ref:a.human_support.method_ref,valid_until_ms:Math.min(a.valid_until_ms,a.human_support.valid_until_ms,consent.valid_until_ms),...(a.manual_sowing?{manual_sowing_max_quantity:a.manual_sowing.max_quantity}:{})};
 const readPermit=()=>{const x=readAdmission()?.observation_reference;return current()&&x&&isDeepStrictEqual({approval_ref:x.approval_ref,human_support:x.human_support,valid_until_ms:x.valid_until_ms,status:x.status,manual_sowing:x.manual_sowing},{approval_ref:a.approval_ref,human_support:a.human_support,valid_until_ms:a.valid_until_ms,status:'ACTIVE',manual_sowing:a.manual_sowing})&&Date.now()<ptr.valid_until_ms?ptr:null;};
 const sourceCurrent=()=>{const x=readAdmission()?.observation_reference;return current()&&isDeepStrictEqual(x?.source,a.source)&&Date.now()<a.source.valid_until_ms;};
 const base=Object.fromEntries(fieldKeys.map(k=>[k,scope[k]]));
 const {authority,getCredential}=signedReader.reader;
 const readGrant=async(action)=>{const token=await getCredential();if(!token)hold();const g=await authority.authorize(token,scope.field_id,action);authority.assertCurrent(g,scope.field_id,action);return g;};
 const currentProgram=async(tx,g)=>{
  const p=await readCurrentManagerProgramV1(tx,g,scope.program_id);
  const season=(await tx.query('SELECT season_id,crop,start_date::text AS start_date,end_date::text AS end_date,status FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3',[scope.tenant_id,scope.field_id,scope.season_id])).rows;
  if(p.fact_id!==scope.program_fact_id||p.payload.season_id!==scope.season_id||p.payload.status!=='DRAFT'||p.payload.crop_code!==a.source.world.crop_code||season.length!==1||!['PLANNED','ACTIVE'].includes(season[0].status)||season[0].crop!==p.payload.crop_code||!season[0].start_date||!season[0].end_date)return null;
  return {p,season:season[0]};
 };
 const db=(await pool.query("SELECT current_database() AS db,current_user AS principal,version() AS engine,host(inet_server_addr()) AS addr,pg_catalog.has_schema_privilege(current_user,'public','CREATE') AS can_create")).rows[0];
 const embedded=db?.db==='template1'&&db.principal==='postgres'&&/Emscripten/.test(db.engine??'')&&sourcePool===pool;
 const native=db?.db==='geox_pv02_i1_test'&&db.principal==='geox_i1_isolated_manager_v1'&&db.addr==='127.0.0.1'&&db.can_create===false&&sourcePool!==pool&&process.env.NODE_ENV==='test'&&process.env.GEOX_RUNTIME_ENV==='test';
 if(!embedded&&!native)hold();
 if(native){const q=(await sourcePool.query("SELECT current_database() db,current_user principal,host(inet_server_addr()) addr,pg_catalog.has_schema_privilege(current_user,'public','CREATE') can_create")).rows[0];if(q?.db!==db.db||q.principal!=='geox_runtime_v1'||q.addr!==db.addr||q.can_create!==false)hold();}
 const manualAuthority=signedReader.createObservationRequestAuthority({permit:ptr,readCurrentPermit:readPermit,db});
 let entry=null,busy=null,timer=null,closed=false;const loggedScience=new Map();
 // Raw model environment changes are independently available by wall time;
 // no Plan phase, recommendation, receipt, manager report or task drives it.
 const index=()=>a.source.world.seedbed_observations.findLastIndex(x=>x.available_at_ms<=Date.now());
 const validEntry=()=>!!entry&&!closed&&sourceCurrent()&&entry.index===index()&&Date.now()<a.source.world.forecast.start_at_ms;
 async function publish(){
  if(closed||!sourceCurrent()||Date.now()>=a.source.world.forecast.start_at_ms){entry=null;return false;}
  const i=index();if(i<0){entry=null;return false;}if(entry?.index===i)return true;
  const g=await readGrant('READ_FIELD_PROGRAM'),tx=await sourcePool.connect();try{
   await tx.query('BEGIN');const prog=await currentProgram(tx,g);if(!prog||!sourceCurrent()||i!==index()||closed){await tx.query('ROLLBACK');return false;}
   const raw={scope,source_ref:a.source.source_ref,version:a.source.version,source_approval_ref:a.source.approval_ref,source_admission_sha256:digest(a.source),actual_retained_at:new Date((await tx.query('SELECT clock_timestamp() AS now')).rows[0].now).toISOString(),period:{start:prog.season.start_date,end:prog.season.end_date},world:{crop_code:a.source.world.crop_code,region:a.source.world.region,texture:a.source.world.texture,forecast:a.source.world.forecast,seedbed_observation:a.source.world.seedbed_observations[i]},semantics:'INDEPENDENT_TEST_ONLY_MODELED_OBSERVATION_REFERENCE_NOT_INSTRUMENT_DATA',...flags};
   const record=seal(raw),fact_id='observation_source_'+digest([scope,consent.approval_ref,a.source.approval_ref,i,digest(a.source)]);
   await tx.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[fact_id,raw.actual_retained_at,source,JSON.stringify({type,payload:record})]);
   const row=(await tx.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[fact_id])).rows[0];
   const saved=row?.record_json?.payload,{content_sha256,...body}=saved??{};
   if(row?.source!==source||row?.record_json?.type!==type||iso(new Date(row.occurred_at).getTime())!==body.actual_retained_at||content_sha256!==digest(body)||!isDeepStrictEqual({...body,actual_retained_at:raw.actual_retained_at},raw)||Date.parse(body.actual_retained_at)>Date.now()||Date.parse(body.actual_retained_at)<a.source.world.seedbed_observations[i].available_at_ms||!sourceCurrent()||closed||i!==index())hold();
   authority.assertCurrent(g,scope.field_id,'READ_FIELD_PROGRAM');await tx.query('COMMIT');
   if(!sourceCurrent()||closed||i!==index())return false;
   entry={index:i,fact_id,record:structuredClone(saved)};console.log('LOCAL_OBSERVATION_MODEL_SOURCE_RETAINED',JSON.stringify({program_fact_id:scope.program_fact_id,source_ref:fact_id,source_sha256:saved.content_sha256,index:i,seedbed_fine:saved.world.seedbed_observation.seedbed_fine,retained_at:saved.actual_retained_at,test_only:true}));return true;
  }catch(err){await tx.query('ROLLBACK').catch(()=>{});entry=null;throw err;}finally{tx.release();}
 }
 const tick=()=>busy??(busy=publish().catch(()=>{entry=null;return false;}).finally(()=>{busy=null;}));
 await tick();
 timer=setInterval(()=>void tick(),500);
 const pin=(role,f)=>({role,ref:f.fact_id,sha256:f.content_sha256});
 // Replay only the exact immutable source selected by the retained Basis.
 // Historical permission is the same independently current scoped source grant;
 // replay does not require the old environment still to be the latest one.
 // CAPTURE/CURRENT never substitute historical weather after its validity window.
 const historicalCurrent=()=>!closed&&sourceCurrent();
 async function readRetainedSource(tx,ref,prog,expectedSha){
  if(!historicalCurrent()||!id(ref)||!prog)return null;
  const row=(await tx.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[ref])).rows[0],record=row?.record_json?.payload;
  if(!record||row.source!==source||row.record_json.type!==type||row.fact_id!==ref||!same(record.scope,scope)||record.source_ref!==a.source.source_ref||record.version!==a.source.version||record.source_approval_ref!==a.source.approval_ref||record.source_admission_sha256!==digest(a.source)||record.semantics!=='INDEPENDENT_TEST_ONLY_MODELED_OBSERVATION_REFERENCE_NOT_INSTRUMENT_DATA'||!Object.entries(flags).every(([k,v])=>record[k]===v)||!isDeepStrictEqual(record.period,{start:prog.season.start_date,end:prog.season.end_date})||!isDeepStrictEqual(record.world?.forecast,a.source.world.forecast)||record.world?.crop_code!==a.source.world.crop_code||record.world?.region!==a.source.world.region||record.world?.texture!==a.source.world.texture)return null;
  const {content_sha256,...body}=record,i=a.source.world.seedbed_observations.findIndex(x=>isDeepStrictEqual(x,record.world.seedbed_observation)),stamp=Date.parse(record.actual_retained_at);
  if(i<0||ref!=='observation_source_'+digest([scope,consent.approval_ref,a.source.approval_ref,i,digest(a.source)])||content_sha256!==digest(body)||expectedSha!==undefined&&content_sha256!==expectedSha||!Number.isFinite(stamp)||iso(stamp)!==record.actual_retained_at||iso(new Date(row.occurred_at).getTime())!==record.actual_retained_at||stamp<a.source.world.seedbed_observations[i].available_at_ms||stamp>=a.source.world.forecast.start_at_ms||stamp>Date.now()||!historicalCurrent())return null;
  return {index:i,fact_id:ref,record};
 }
 async function readRetainedDecisionCutoff(tx,g,p,selection){
  if(!validEntry()||!historicalCurrent()||!same(g,scope,fieldKeys)||g.actor_id!==actor||g.action!=='READ_DECISION_BASIS'||p.fact_id!==scope.program_fact_id||p.payload.season_id!==scope.season_id||!selection||!id(selection.seasonal_fact_id)||!Array.isArray(selection.historical)||selection.historical.length)return null;
  authority.assertCurrent(g,scope.field_id,'READ_DECISION_BASIS');const selected=entry,pg=await readGrant('READ_FIELD_PROGRAM'),sg=await readGrant('READ_PRODUCTION_INPUTS'),prog=await currentProgram(tx,pg);
  const seasonal=await readManagerSeasonProductionInputsV1(tx,sg,scope.season_id),retained=await readRetainedSource(tx,selected.fact_id,prog,selected.record.content_sha256);
  if(!retained||!validEntry()||entry!==selected||seasonal.current?.fact_id!==selection.seasonal_fact_id)return null;
  // Do not shift the evidence cutoff before a newly corrected seed/input fact.
  // The original evidence reader independently rechecks retained content.
  const input=(await tx.query('SELECT occurred_at FROM public.facts WHERE fact_id=$1',[selection.seasonal_fact_id])).rows[0];
  if(!input||new Date(input.occurred_at).getTime()>Date.parse(retained.record.actual_retained_at))return null;
  authority.assertCurrent(g,scope.field_id,'READ_DECISION_BASIS');authority.assertCurrent(pg,scope.field_id,'READ_FIELD_PROGRAM');authority.assertCurrent(sg,scope.field_id,'READ_PRODUCTION_INPUTS');
  return validEntry()&&entry===selected&&historicalCurrent()?retained.record.actual_retained_at:null;
 }
 async function readInputs(tx,g,p,e,_trace,mode,selection){
  const replay=mode==='REPLAY';
  if(replay?!historicalCurrent():!validEntry()||!historicalCurrent())return null;
  if(!same(g,scope,fieldKeys)||g.actor_id!==actor||g.action!=='READ_DECISION_BASIS'||p.fact_id!==scope.program_fact_id||p.payload.season_id!==scope.season_id||e.program_fact_id!==p.fact_id||e.season_id!==scope.season_id||!same(e.scope,scope,fieldKeys)||e.seed?.source_kind!=='RETAINED_ORIGINAL'||e.seed.original_sha256!==e.seasonal_ref?.original_sha256)return null;
  authority.assertCurrent(g,scope.field_id,'READ_DECISION_BASIS');
  const currentSelected=entry,pg=await readGrant('READ_FIELD_PROGRAM'),prog=await currentProgram(tx,pg);
  if(!prog||!historicalCurrent())return null;
  const prior=replay?selection?.filter(x=>x.role==='independent.modeled_observation_source'):null;
  if(replay&&(!Array.isArray(selection)||selection.length!==3||prior?.length!==1))return null;
  const selected=await readRetainedSource(tx,replay?prior[0].ref:currentSelected.fact_id,prog,replay?prior[0].sha256:currentSelected.record.content_sha256);
  if(!selected||!replay&&(!validEntry()||entry!==currentSelected))return null;
  const w=selected.record.world,f=w.forecast,start=iso(f.start_at_ms),end=iso(f.end_at_ms),issued_at=selected.record.actual_retained_at,cutoff=e.decision_cutoff;
  if(typeof cutoff!=='string'||issued_at>cutoff||start<cutoff||start.slice(0,10)<prog.season.start_date||end.slice(0,10)>prog.season.end_date)return null;
  const fact=(name,more)=>seal({scope:base,season_id:scope.season_id,program_fact_id:p.fact_id,fact_id:selected.fact_id+':'+name,issued_at,...more});
  const site=fact('site',{region:w.region,reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date:prog.season.start_date,season_end_date:prog.season.end_date,texture:w.texture});
  const c=fact('condition',{evidence_kind:'ISOLATED_FIXTURE',start,end,valid_until:end,depth_cm:f.depth_cm,soil_temperature_c:f.soil_temperature_c,previous_soil_temperature_c:f.previous_soil_temperature_c,trafficable:f.trafficable,moist_seed_zone:f.moist_seed_zone,no_frost_risk:f.no_frost_risk,no_rain_access_risk:f.no_rain_access_risk,...(w.seedbed_observation.seedbed_fine===null?{}:{seedbed_fine:w.seedbed_observation.seedbed_fine})});
  const refs=[pin('sowing.site',site),pin('sowing.conditions.0',c),{role:'independent.modeled_observation_source',ref:selected.fact_id,sha256:selected.record.content_sha256}];
  if(replay&&!isDeepStrictEqual(refs,selection))return null;
  const verify=()=>{authority.assertCurrent(g,scope.field_id,'READ_DECISION_BASIS');authority.assertCurrent(pg,scope.field_id,'READ_FIELD_PROGRAM');if(!historicalCurrent()||!replay&&(!validEntry()||entry!==currentSelected))hold();};verify();
  return {inputs:{sowing:{site,conditions:[c]}},selection:refs,assertCurrent:verify};
 }
 const qualify=async(s,plan,science,tx)=>{
  if(!same(s,scope)||!same({...plan.scope,program_fact_id:plan.program_fact_id},scope)||!validEntry()||!readPermit())return [];
  const selected=entry,check=science?.results?.sowing?.condition_checks?.filter(x=>x.fact_id===selected.fact_id+':condition');
  if(check?.length!==1||!tx)return [];
  const row=(await tx.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[selected.fact_id])).rows[0];
  if(!validEntry()||entry!==selected||!readPermit()||row?.source!==source||row?.record_json?.type!==type||!isDeepStrictEqual(row.record_json.payload,selected.record)||iso(new Date(row.occurred_at).getTime())!==selected.record.actual_retained_at)return [];
  // The exact original evaluator result is observed after actual current source
  // readback; the marker cannot alter readiness or create a qualification.
  const readiness=science?.results?.sowing?.sowing_readiness,scienceKey=selected.index+':'+readiness;
  if(['WAIT_OR_CHECK','CONDITIONAL_WINDOW_AVAILABLE'].includes(readiness)&&typeof science.result_sha256==='string'&&/^[a-f0-9]{64}$/.test(science.result_sha256)&&Date.now()-(loggedScience.get(scienceKey)??0)>=5000){
   loggedScience.set(scienceKey,Date.now());console.log('LOCAL_OBSERVATION_NATIVE_SCIENCE_REFERENCE',JSON.stringify({program_fact_id:scope.program_fact_id,source_ref:selected.fact_id,source_sha256:selected.record.content_sha256,science_result_sha256:science.result_sha256,sowing_readiness:readiness,condition_reasons:check[0].reasons,observed_at:new Date().toISOString(),test_only:true,action_authority:false}));
  }
  if(check[0].reasons?.length!==1||check[0].reasons[0]!=='SEEDBED_UNKNOWN')return [];

  const body={scope,dependency_code:'SEEDBED_UNKNOWN',kind:'INSPECTION',method_ref:a.human_support.method_ref,support_ref:a.human_support.access_ref,support_sha256:digest(a.human_support),approval_ref:a.approval_ref,condition_fact_id:check[0].fact_id,condition_source_sha256:check[0].source_sha256,science_result_sha256:science.result_sha256,valid_from_ms:Date.parse(selected.record.actual_retained_at),valid_until_ms:Math.min(ptr.valid_until_ms,a.source.valid_until_ms,a.source.world.forecast.start_at_ms),...flags};
  const q={...body,qualification_sha256:digest(body)};
  return currentSeedbedObservationDependencyV1(science,q,Date.now())?[q]:[];
 };
 // Called under the existing work-record field lock and caller's transaction.
 // Recompute original current science from original seed/Plan + exact retained
 // current source; no stale checkpoint or nested pool acquisition.
 const observationCurrent=async(manager,q,tx)=>{
  try{
   if(!validEntry()||!readPermit()||!same(q.scope,scope)||!same(manager,scope,fieldKeys)||manager.actor_id!==actor||q.approval_ref!==a.approval_ref||q.method_ref!==a.human_support.method_ref||q.support_ref!==a.human_support.access_ref||q.support_sha256!==digest(a.human_support)||q.valid_until_ms>ptr.valid_until_ms||q.condition_fact_id!==entry.fact_id+':condition')return false;
   const pg=await readGrant('READ_FIELD_PROGRAM'),bg=await readGrant('READ_DECISION_BASIS'),sg=await readGrant('READ_PRODUCTION_INPUTS'),prog=await currentProgram(tx,pg);if(!prog||!await managerCropProductionScienceEnabledV1(tx,bg,prog.p))return false;
   const item=await readManagerSeasonProductionInputsV1(tx,sg,scope.season_id),e=projectGeoxProductionEvidenceV1({program:prog.p,decision_cutoff:new Date().toISOString(),mode:'CAPTURE',seasonal:{scope:base,fact_id:item.current?.fact_id??null,item},historical:[]});
   const result=await evaluateProductionScienceV1(bg,prog.p,e,null,(...args)=>readInputs(tx,...args),undefined,'CURRENT');
   authority.assertCurrent(pg,scope.field_id,'READ_FIELD_PROGRAM');authority.assertCurrent(sg,scope.field_id,'READ_PRODUCTION_INPUTS');authority.assertCurrent(bg,scope.field_id,'READ_DECISION_BASIS');
   const checks=result.result.results?.sowing?.condition_checks?.filter(r=>r.fact_id===q.condition_fact_id);
   return validEntry()&&!!readPermit()&&checks?.length===1&&checks[0].reasons?.length===1&&checks[0].reasons[0]==='SEEDBED_UNKNOWN'&&currentSeedbedObservationDependencyV1(result.result,q,Date.now(),true);
  }catch{return false;}
 };
 let modeled=null;try{if(a.manual_sowing)modeled=await prepareManagerLocalManualSowingSourceV1({pool,sourcePool,consent,a,scope,actor,readAdmission,current,sourceCurrent,readGrant,currentProgram,readInputs,readPermit,manualAuthority,registeredManualEffectProvider});}catch(error){closed=true;clearInterval(timer);entry=null;await busy;throw error;}
 // This port runs behind the original manager route's own auth/read checks;
 // the independent signed service still verifies each exact source. No
 // manager token is minted/reused as service authority and no CAPTURE access.
 async function managerScienceRead(g,p,e,trace,mode,selection){
  if(!modeled||!same(g,scope,fieldKeys)||g.actor_id!==actor||g.action!=='READ_DECISION_BASIS'||!Number.isSafeInteger(g.valid_until_ms)||g.valid_until_ms<=Date.now()||!current())return null;
  const bg=await readGrant('READ_DECISION_BASIS');return readInputs(pool,bg,p,e,trace,mode,selection);
 }
 return {manualRequest:{authority:manualAuthority,readCurrentQualifications:modeled?modeled.readCurrentQualifications:async()=>[],...(modeled?{readCurrentSowingRelease:modeled.readCurrentSowingRelease,manualWorkRequestCurrent:modeled.manualWorkRequestCurrent,...(modeled.effectVerification?{effectVerification:modeled.effectVerification}:{})}:{readCurrentObservationQualifications:qualify})},...(modeled?{planning:modeled.planning,manualWorkRequestCurrent:modeled.manualWorkRequestCurrent,managerScienceRead}:{}),readProductionScienceInputsInTransaction:readInputs,readRetainedDecisionCutoff,observationCurrent,
  async close(){closed=true;clearInterval(timer);entry=null;await busy;await modeled?.close();}};
}
