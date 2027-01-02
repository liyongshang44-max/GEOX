import {unavailableAutonomousEnvironmentV1,validAutonomousEnvironmentReferenceV1,type AutonomousEnvironmentReferenceV1} from './manager_autonomous_reference_loop_v1.js';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import type {SimulatedNTopReviewInputV1} from '../domain/program/manager_simulated_n_top_review_slot_v1.js';
// Native internal read-only consumer. It shares the existing Program, seasonal
// evidence, confirmed soil and native MCFT/ADR science projection functions.
// No second manager app, HTTP endpoint, browser bearer, forecast refresh,
// actual resources, task writer or credential issuer is created here.
import type {Pool,PoolClient} from 'pg';
import {ManagerAuthorityErrorV1,type ManagerActionV1,type ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import {autonomousNativeDraftAdmissionV1,type createManagerAutonomousDraftAuthorityV1,type createManagerManualWorkRequestAuthorityV1} from '../auth/manager_autonomous_draft_authority_v1.js';
import {materializeAutonomousReferenceDraftRevisionV1,materializeManagerManualWorkRequestV1,retainManagerManualSowingArrangementV1,readManagerManualOccurrenceReviewHoldV1,validCurrentModeledSowingReleaseV1,type ManualCurrentSowingReleaseV1,type ManualWorkQualificationV1} from '../domain/program/manager_autonomous_reference_draft_writer_v1.js';
import type {createManagerAutonomousServiceAuthorityV1} from '../auth/manager_autonomous_service_authority_v1.js';
import {listManagerProgramInputsV1,readCurrentManagerProgramV1,readExactManagerProgramV1,type ProgramFactV1,ProgramHoldV1} from '../domain/program/manager_field_program_v1.js';
import {managerCropProductionScienceEnabledV1,currentManagerCropSkillV1} from '../domain/program/manager_crop_skill_v1.js';
import {readHistoricalProductionV1} from '../domain/program/manager_historical_production_v1.js';
import {findCurrentManagerSoilReportSelectionsV1,loadManagerConfirmedSoilReportV1,managerSoilReportReaderV1,managerSoilReportSelectionV1} from '../domain/field/manager_confirmed_soil_report_v1.js';
import {readManagerDecisionTimeBasisV1,readLatestManagerProgramBasisV1,previewManagerProductionScienceV1,managerProductionEvidenceSelectionV1,type ManagerBasisSourcesV1,type ManagerCurrentNitrogenNativeSourceV1,type ManagerCurrentWorkNativeSourceV1} from '../domain/decision/manager_decision_time_basis_v1.js';
import {projectGeoxProductionEvidenceV1} from '../domain/agronomy/production-evidence-v1.mjs';
import {selectManagerThermalCultivarIdentityV1} from '../domain/program/manager_season_thermal_progress_v1.js';
import {CROP_THERMAL_METHOD_V1,cropThermalReferencesChangedV1} from '../../../../packages/crop-skills/src/index.js';
import type {SimulatedCurrentThermalIdentityV1} from './manager_simulated_sowing_thermal_v1.js';
import {projectManagerAutonomousSeasonPlanV1,validEngineeringWorkQualificationV1,type EngineeringWorkQualificationV1,type AutonomousSeasonPlanReviewV1,type AutonomousSimulatedResourceSnapshotV1,validModeledHarvestExhaustionV1,type ModeledHarvestExhaustionV1,validModeledSpringBandNQualificationV1,type ModeledSpringBandNQualificationV1,type CurrentCoupledSowingReleaseV1} from '../domain/program/manager_autonomous_season_plan_v1.js';
import type {ManualModeledEffectPortsV1,VerifiedManualModeledEffectV1} from '../domain/program/manager_manual_modeled_effect_v1.js';
import {materializeManagerObservationRequestV1,type ObservationQualificationV1} from '../routes/manager_field_work_records_v1.js';
import {readManagerSeasonProductionInputsV1} from '../routes/manager_production_inputs_v1.js';
import {readPreseasonSoilWorkV1} from '../domain/program/preseason_soil_work_store_v1.js';
import {listMeasureReviewsV1} from '../domain/program/manager_measure_review_v1.js';
import type {AutonomousWorkOriginV1} from '../domain/program/preseason_soil_work_draft_v1.js';
type Authority=ReturnType<typeof createManagerAutonomousServiceAuthorityV1>;
type ReadPorts={
 mode:'TEST_ONLY'; retained_only:true;
 // Trusted existing exact source readers, separately admitted by the host.
 // No fallback to the public weather/region refresh or any acquisition port.
 basis:ManagerBasisSourcesV1;
 // Optional existing source reader using the SAME authorized transaction.
 // No nested connection or manager credential. It returns the original
 // ProductionScienceReader result and its independent current proof.
 readRetainedDecisionCutoff?:(tx:PoolClient,a:ManagerAuthorityV1,p:Awaited<ReturnType<typeof readCurrentManagerProgramV1>>,selection:ReturnType<typeof managerProductionEvidenceSelectionV1.parse>)=>Promise<string|null>;
 readProductionScienceInputsInTransaction?:(tx:PoolClient,...args:Parameters<NonNullable<ManagerBasisSourcesV1['readProductionScienceInputs']>>)=>ReturnType<NonNullable<ManagerBasisSourcesV1['readProductionScienceInputs']>>;
 assertCurrent:()=>true;
};
const deny=()=>new ManagerAuthorityErrorV1(403,'AUTONOMOUS_NATIVE_READ_DENIED');
// The original spring-band qualification evaluator requires exactly one
// current N candidate and one N resource row. A retained settled science
// aggregate can still supply exact nitrogen source bytes without an N
// candidate. In that case the full work qualification cannot succeed.
// This guard only suppresses that impossible callback; it does not mark
// settlement or replace current source/grant/plan/receipt verification.
export function hasCurrentSpringBandNWorkInputsV1(exact:ManagerCurrentNitrogenNativeSourceV1,resources:AutonomousSimulatedResourceSnapshotV1):boolean{
 const n=exact?.aggregate?.candidates,rows=resources?.rows;
 return Array.isArray(n)&&n.filter(x=>x?.candidate_id==='N_BASE_REFERENCE').length===1&&Array.isArray(rows)&&rows.filter(x=>x?.candidate_id==='N_BASE_REFERENCE').length===1;
}

type PlanningPort={mode:'TEST_ONLY';readSimulatedResources:(request:{scope:Omit<Authority['scope'],'program_fact_id'>;program_fact_id:string;candidate_ids:string[]})=>Promise<AutonomousSimulatedResourceSnapshotV1|null>;readSettledCandidateIds?:()=>Promise<readonly string[]>;readEngineeringQualifications?:(scope:Omit<Authority['scope'],'program_fact_id'>,program:string)=>Promise<readonly EngineeringWorkQualificationV1[]>;readModeledHarvestExhaustion?:(scope:Omit<Authority['scope'],'program_fact_id'>,program:string)=>Promise<ModeledHarvestExhaustionV1|null>;readModeledSpringBandNQualification?:(scope:Omit<Authority['scope'],'program_fact_id'>,program:string,preview:Record<string,unknown>,resource:AutonomousSimulatedResourceSnapshotV1,exact:ManagerCurrentNitrogenNativeSourceV1&{plan:AutonomousSeasonPlanReviewV1})=>Promise<ModeledSpringBandNQualificationV1|null>;readCurrentWorkScience?:(scope:Omit<Authority['scope'],'program_fact_id'>,program:string,preview:Record<string,unknown>,resource:AutonomousSimulatedResourceSnapshotV1,exact:ManagerCurrentWorkNativeSourceV1&{plan:AutonomousSeasonPlanReviewV1})=>Promise<void>;readCurrentCoupledSowingRelease?:(scope:Omit<Authority['scope'],'program_fact_id'>,program:string,preview:Record<string,unknown>,resource:AutonomousSimulatedResourceSnapshotV1,exact:ManagerCurrentWorkNativeSourceV1&{plan:AutonomousSeasonPlanReviewV1})=>Promise<{prior_checkpoint_revision:number;prior_checkpoint_sha256:string;reference:Record<string,any>;current_reference:Record<string,any>}|null>;readRetainedCoupledSowingCheckpoint?:(revision:number,sha256:string)=>Promise<import('./manager_autonomous_reference_loop_v1.js').AutonomousReferenceCheckpointV1|null>};
export function createManagerAutonomousNativeReaderV1({pool,authority,getCredential,sources,planning,draftAuthority,manualRequest,environmentReference,cooperateCurrentHost}:{
 pool:Pool;authority:Authority;getCredential:()=>Promise<string|null>;sources:ReadPorts;cooperateCurrentHost?:()=>Promise<void>;planning?:PlanningPort;environmentReference?:'RETAINED_ONLY_TEST_ONLY'|'RETAINED_AND_SCIENCE_TEST_ONLY';draftAuthority?:ReturnType<typeof createManagerAutonomousDraftAuthorityV1>;manualRequest?:{authority:ReturnType<typeof createManagerManualWorkRequestAuthorityV1>;readCurrentQualifications:(scope:Authority['scope'],plan:AutonomousSeasonPlanReviewV1,candidate_id:string,currentPreview:Record<string,unknown>)=>Promise<readonly ManualWorkQualificationV1[]>;effectVerification?:ManualModeledEffectPortsV1;manualWorkRequestCurrent?:(a:ManagerAuthorityV1,program:ProgramFactV1,work_id:string,origin:AutonomousWorkOriginV1)=>boolean;readCurrentSowingRelease?:(tx:PoolClient,scope:Authority['scope'],program:Awaited<ReturnType<typeof readCurrentManagerProgramV1>>)=>Promise<ManualCurrentSowingReleaseV1|null>;readCurrentObservationQualifications?:(scope:Authority['scope'],plan:AutonomousSeasonPlanReviewV1,exactScience:unknown,tx:PoolClient)=>Promise<readonly ObservationQualificationV1[]>};
}){
 if(sources.mode!=='TEST_ONLY'||sources.retained_only!==true||typeof sources.basis?.select!=='function'||
    typeof sources.assertCurrent!=='function'||typeof getCredential!=='function'||sources.readProductionScienceInputsInTransaction!==undefined&&(typeof sources.readProductionScienceInputsInTransaction!=='function'||sources.basis.readProductionScienceInputs!==undefined))throw deny();
 if(planning&&(planning.mode!=='TEST_ONLY'||typeof planning.readSimulatedResources!=='function'))throw deny();
 if(manualRequest&&(!planning||!!draftAuthority||planning.readEngineeringQualifications||planning.readModeledHarvestExhaustion||planning.readModeledSpringBandNQualification||planning.readCurrentWorkScience||planning.readCurrentCoupledSowingRelease||planning.readSettledCandidateIds||typeof manualRequest.readCurrentQualifications!=='function'))throw deny();
 if(draftAuthority&&(!planning||planning.readEngineeringQualifications||planning.readModeledHarvestExhaustion||planning.readModeledSpringBandNQualification||planning.readCurrentWorkScience||planning.readCurrentCoupledSowingRelease||!autonomousNativeDraftAdmissionV1()))throw deny();
 const scope=authority.scope;let loggedRegionalNutrients:string|null=null;const issuedSnapshots=new WeakSet<object>(),issuedPlans=new WeakMap<object,object>(),exactReferences=new WeakMap<object,SimulatedNTopReviewInputV1['science']>(),exactResources=new WeakMap<object,AutonomousSimulatedResourceSnapshotV1|null>(),exactNitrogenSources=new WeakMap<object,ManagerCurrentNitrogenNativeSourceV1>(),exactWorkSources=new WeakMap<object,ManagerCurrentWorkNativeSourceV1>();
 // Only these trusted retained-source contracts are forwarded. No source
 // reader can be provided in a request, no optional public service fallback.
 const assertSources=()=>{if(sources.assertCurrent()!==true)throw deny();};
 const currentCredential=async()=>{const token=await getCredential();if(!token)throw deny();return token;};
 async function grantCurrent(){try{assertSources();return await authority.grantCurrent(await currentCredential());}catch{return false;}}
 async function openAuthorizedRead(token:string){
  assertSources();
  const a=await authority.authorize(token,scope.field_id,'READ_FIELD_PROGRAM');
  const checks:(()=>void)[]=[()=>authority.assertCurrent(a,scope.field_id,'READ_FIELD_PROGRAM'),assertSources];
  const check=()=>checks.forEach(fn=>fn());
  const grant=async(action:ManagerActionV1,optional=false):Promise<ManagerAuthorityV1|null>=>{
   let g;try{g=await authority.authorize(token,scope.field_id,action);}catch(e){if(optional&&e instanceof ManagerAuthorityErrorV1&&e.status===403)return null;throw e;}
   if(g.actor_id!==a.actor_id||g.tenant_id!==scope.tenant_id||g.project_id!==scope.project_id||g.group_id!==scope.group_id||
    g.field_id!==scope.field_id||g.credential_ref!==a.credential_ref||g.mapping_version!==a.mapping_version)throw deny();
   const live=()=>authority.assertCurrent(g,scope.field_id,action);live();checks.push(live);return g;
  };
  const required=async(action:ManagerActionV1)=>{const g=await grant(action);if(!g)throw deny();return g;};
  return {a,checks,check,grant,required};
 }
 function composeSources(tx:PoolClient,context:Awaited<ReturnType<typeof openAuthorizedRead>>){
  const {a,checks,check,required}=context;
   const raw=sources.basis;
   const cfg:ManagerBasisSourcesV1={
    ...raw,select:(...args)=>{assertSources();return raw.select(...args);},
    cropScienceEnabled:(auth,program)=>managerCropProductionScienceEnabledV1(tx,auth,program),
    readProductionScienceInputs:raw.readProductionScienceInputs||sources.readProductionScienceInputsInTransaction?async(...args)=>{
     assertSources();
     // The independently issued manual capture lease authorizes the outer
     // Basis write, never the source's signed read port. Obtain the existing
     // distinct scoped service READ grant for this in-transaction source.
     if(manualRequest&&sources.readProductionScienceInputsInTransaction&&args[0].action==='CAPTURE_DECISION_BASIS'){
      const capture=args[0],read=await required('READ_DECISION_BASIS');
      if(capture.actor_id!==read.actor_id||capture.credential_ref!==read.credential_ref||capture.mapping_version!==read.mapping_version||['tenant_id','project_id','group_id','field_id'].some(k=>capture[k as keyof ManagerAuthorityV1]!==read[k as keyof ManagerAuthorityV1]))throw deny();
      args[0]=read;
     }
     const resolved=await (sources.readProductionScienceInputsInTransaction?sources.readProductionScienceInputsInTransaction(tx,...args):raw.readProductionScienceInputs!(...args));
     if(resolved?.assertCurrent){resolved.assertCurrent();checks.push(()=>resolved.assertCurrent!());}
     assertSources();return resolved;
    }:undefined,
    readProductionEvidence:async(auth,program,cutoff,selection,mode)=>{
     if(auth.actor_id!==a.actor_id||auth.credential_ref!==a.credential_ref||program.fact_id!==scope.program_fact_id||program.payload.season_id!==scope.season_id)throw deny();
     const current=await required('READ_PRODUCTION_INPUTS');
     const fieldScope={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id};
     const seasonal={scope:fieldScope,fact_id:selection.seasonal_fact_id,item:await readManagerSeasonProductionInputsV1(tx,current,scope.season_id)};
     const historical:{scope:typeof fieldScope;fact_id:string;item:Awaited<ReturnType<typeof readHistoricalProductionV1>>}[]=[];
     for(const h of selection.historical){
      const hg=await required('READ_HISTORICAL_PRODUCTION');
      const verify=()=>{if(raw.historicalProductionAllowed?.(hg,h.season_id)!==true)throw deny();};verify();checks.push(verify);
      historical.push({scope:fieldScope,fact_id:h.fact_id,item:await readHistoricalProductionV1(tx,hg,h.season_id)});
     }
     check();
     // Only the independently admitted manual source may anchor both current
     // preview and capture to its actual retained observation time. This
     // never changes a recorded historical cutoff or makes it current.
     let actualCutoff=cutoff;
     if(mode==='CAPTURE'&&(manualRequest||planning?.readCurrentCoupledSowingRelease&&planning.readRetainedCoupledSowingCheckpoint)&&sources.readRetainedDecisionCutoff){
      const anchored=await sources.readRetainedDecisionCutoff(tx,await required('READ_DECISION_BASIS'),program,selection);
      if(anchored!==null){
       const t=Date.parse(anchored);if(!Number.isSafeInteger(t)||new Date(t).toISOString()!==anchored||t>Date.parse(cutoff)||t<Date.parse(program.occurred_at))throw new ProgramHoldV1(409,'MANUAL_RETAINED_CUTOFF_INVALID');
       actualCutoff=anchored;
      }
     }
     check();
     try{return projectGeoxProductionEvidenceV1({program,decision_cutoff:actualCutoff,mode,seasonal,historical});}
     catch{throw new ProgramHoldV1(409,'PRODUCTION_EVIDENCE_VERSION_OR_SCOPE_INVALID');}
    }
   };
   const reportChecks:(()=>void)[]=[];
   const soilReader=managerSoilReportReaderV1(async(selection,requireCurrent)=>{
    const soilGrant=await required('READ_SOIL_DOCUMENT');
    const live=()=>authority.assertCurrent(soilGrant,scope.field_id,'READ_SOIL_DOCUMENT');live();reportChecks.push(live);
    const report=await loadManagerConfirmedSoilReportV1(tx,soilGrant,selection,requireCurrent,false);live();return report;
   },()=>reportChecks.forEach(fn=>fn()));
  return {raw,cfg,soilReader};
 }
 // Independent current identity read for the existing autonomous controller.
 // No browser session or synthetic cultivar ID authority. Resolve the actual
 // saved Program and current approved seed/evidence in their existing scope;
 // registry lifecycle and the service delegation remain independently current.
 async function readCurrentThermalIdentity():Promise<SimulatedCurrentThermalIdentityV1|null>{
  const token=await currentCredential(),context=await openAuthorizedRead(token),{a,check,grant}=context;
  let c:PoolClient|undefined;
  try{
   check();c=await pool.connect();const tx=c;
   await tx.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   await tx.query("SET LOCAL lock_timeout='5s'");await tx.query("SET LOCAL statement_timeout='15s'");
   const finish=async(value:SimulatedCurrentThermalIdentityV1|null)=>{
    check();await tx.query('COMMIT');check();
    if(!await authority.grantCurrent(token))throw deny();check();return value;
   };
   const p=await readCurrentManagerProgramV1(tx,a,scope.program_id);
   if(p.fact_id!==scope.program_fact_id||p.payload.season_id!==scope.season_id||p.payload.program_id!==scope.program_id||
    p.source!=='manager/field-program/v1'||p.payload.status!=='DRAFT')return await finish(null);
   const season=(await listManagerProgramInputsV1(tx,a)).seasons.find(x=>x.season_id===scope.season_id);
   if(!season||season.status==='CLOSED'||season.crop!==p.payload.crop_code||!season.start_date||!season.end_date)return await finish(null);
   const active=await currentManagerCropSkillV1(tx,a,p.payload.crop_code);
   if(!active?.thermal_method_id||p.payload.crop_code!=='CORN'||active.thermal_method_id!==CROP_THERMAL_METHOD_V1||
     cropThermalReferencesChangedV1(active,p.payload.crop_skill_snapshot,p.payload.crop_code))return await finish(null);
   const sg=await grant('READ_PRODUCTION_INPUTS',true);if(!sg)return await finish(null);
   const item=await readManagerSeasonProductionInputsV1(tx,sg,scope.season_id);
   const fieldScope={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id};
   const evidence=projectGeoxProductionEvidenceV1({program:p,decision_cutoff:new Date().toISOString(),mode:'CAPTURE',
     seasonal:{scope:fieldScope,fact_id:item.current?.fact_id??null,item}});
   const identity=selectManagerThermalCultivarIdentityV1(p,evidence);
   if(identity.status!=='IDENTITY_ONLY'||!identity.cultivar_id)return await finish(null);
   return await finish({scope:{...fieldScope,season_id:scope.season_id,program_id:scope.program_id},
    program_fact_id:p.fact_id,crop_code:'CORN',cultivar_id:identity.cultivar_id,thermal_method_id:CROP_THERMAL_METHOD_V1,
    season_start:season.start_date,season_end:season.end_date});
  }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c?.release();}
 }
 async function readSnapshot(){
  const started=performance.now();
  const token=await currentCredential(),context=await openAuthorizedRead(token),{a,checks,check,grant,required}=context;
  let c:PoolClient|undefined;
  try{
   check();c=await pool.connect();const tx=c;
   await tx.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   await tx.query("SET LOCAL lock_timeout='5s'");await tx.query("SET LOCAL statement_timeout='15s'");
   const p=await readCurrentManagerProgramV1(tx,a,scope.program_id);
   if(p.fact_id!==scope.program_fact_id||p.payload.season_id!==scope.season_id||p.payload.program_id!==scope.program_id||p.source!=='manager/field-program/v1')
    throw Error('AUTONOMOUS_SCOPE_INVALID');
   const snapshotBase={scope:{tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,season_id:scope.season_id,program_id:scope.program_id},
    program_fact_id:p.fact_id,test_only:true as const,action_authority:false as const};
   const catalog=await listManagerProgramInputsV1(tx,a),season=catalog.seasons.find(x=>x.season_id===scope.season_id);
   if(!season||season.crop!==p.payload.crop_code)throw Error('AUTONOMOUS_SCOPE_INVALID');
   const program_status=season.status==='CLOSED'?'CLOSED':p.payload.status;
   let internalReference:SimulatedNTopReviewInputV1['science']|undefined,internalNitrogen:ManagerCurrentNitrogenNativeSourceV1|undefined,internalWork:ManagerCurrentWorkNativeSourceV1|undefined,environment_reference:AutonomousEnvironmentReferenceV1|undefined;
   const finish=async(preview:Record<string,unknown>)=>{
    check();await tx.query('COMMIT');check();
    if(!await authority.grantCurrent(token))throw deny();assertSources();check();
    const result={...snapshotBase,program_status,...(environment_reference?{environment_reference}:{}),production_plan:{program_fact_id:p.fact_id,season_id:scope.season_id,context:{crop_code:p.payload.crop_code,planned_area_ha:p.payload.targets?.planned_area_ha??null,season_start:season.start_date??null,season_end:season.end_date??null},sources:{current_science_preview:preview}}};
    issuedSnapshots.add(result);if(internalReference)exactReferences.set(result,internalReference);if(internalNitrogen)exactNitrogenSources.set(result,internalNitrogen);if(internalWork)exactWorkSources.set(result,internalWork);
    // Only the existing authorized isolated native evaluator, after exact
    // transaction and grant rechecks. Sanitized diagnostic; no API change.
    if(process.env.NODE_ENV==='test'&&preview.status==='CURRENT_REFERENCE_PREVIEW'&&internalReference){
     const aggregate=internalReference as unknown as Record<string,any>,selection=Array.isArray(preview.science_selection)?preview.science_selection:[],pin=selection.find((x:any)=>x?.role==='independent.manitoba_nutrient_source_manifest');
     const {result_sha256,...body}=aggregate;
     if(pin&&aggregate.program_fact_id===p.fact_id&&aggregate.action_authority===false&&aggregate.test_only===true&&aggregate.scientific_qualification==='NOT_ESTABLISHED'&&typeof result_sha256==='string'&&digest(body)===result_sha256){
      const n=aggregate.results?.nitrogen,pk=aggregate.results?.phosphorus_potassium,identity=digest(selection.filter((x:any)=>x?.role?.startsWith('nitrogen.')||x?.role?.startsWith('phosphorus_potassium.')||x?.role==='independent.manitoba_nutrient_source_manifest'));
      if(loggedRegionalNutrients!==identity){loggedRegionalNutrients=identity;console.log('REGIONAL_NUTRIENT_NATIVE_REFERENCE_EVALUATED',JSON.stringify({program_fact_id:p.fact_id,result_sha256,science_input_sha256:preview.input_sha256,source_manifest_sha256:pin.sha256,source_selection_sha256:identity,nitrogen:{status:n?.status,regional_method:n?.regional_method,placement:n?.candidate?.placement,remaining_n_lb_ac:n?.remaining_n_lb_ac,missing_inputs:n?.missing_inputs},phosphorus_potassium:{status:pk?.status,regional_method:pk?.regional_method,placement:pk?.phosphorus?.candidate?.placement,remaining_sideband_lb_p2o5_ac:pk?.phosphorus?.remaining_sideband_lb_p2o5_ac,potassium_status:pk?.potassium?.prerequisite_reference_status,sulphur_status:pk?.sulphur?.prerequisite_reference_status,missing_inputs:pk?.missing_inputs},candidate_ids:aggregate.candidates?.map((c:any)=>c.candidate_id),scientific_qualification:'NOT_ESTABLISHED',test_only:true,action_authority:false}));}
     }else if(!pin&&loggedRegionalNutrients!==null){loggedRegionalNutrients=null;console.log('REGIONAL_NUTRIENT_NATIVE_REFERENCE_UNAVAILABLE',JSON.stringify({program_fact_id:p.fact_id,result_sha256,science_input_sha256:preview.input_sha256,action_authority:false,test_only:true}));}
    }
    if(performance.now()-started>=1000)console.log('LOCAL_AUTONOMOUS_NATIVE_SNAPSHOT_TIMING',JSON.stringify({elapsed_ms:Math.ceil(performance.now()-started),test_only:true}));
    return result;
   };
   const unavailable=(status:string)=>({status,persisted:false,action_authority:false});
   if(!['DRAFT','ACTIVE'].includes(program_status)||!season.start_date||!season.end_date)return await finish(unavailable('SOURCE_UNAVAILABLE'));
   // Only the explicit reference-only product admission invokes this
   // independently retained weather read. It is metadata, not agronomic
   // forcing, a root-zone estimate or a candidate source.
   if(environmentReference==='RETAINED_ONLY_TEST_ONLY'||environmentReference==='RETAINED_AND_SCIENCE_TEST_ONLY'){
    environment_reference=unavailableAutonomousEnvironmentV1();
    try{
     const bg=await required('READ_DECISION_BASIS');
     const trace=await sources.basis.weatherTrace?.(bg,p);
     if(trace){
      const g=await required('READ_FIELD_GEOMETRY');check();
      const rows=(await tx.query('SELECT updated_ts_ms,polygon_geojson_json FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2',[g.tenant_id,g.field_id])).rows;
      const r={status:'RETAINED_WEATHER_REFERENCE' as const,trace,action_authority:false as const};
      if(rows.length===1&&String(rows[0].updated_ts_ms)===trace.boundary_version&&digest({geometry:rows[0].polygon_geojson_json,updated_ts_ms:String(rows[0].updated_ts_ms)})===trace.boundary_sha256&&validAutonomousEnvironmentReferenceV1(r,snapshotBase.scope,p.fact_id,Date.now()))environment_reference=structuredClone(r);
     }
    }catch{/* No retained independent weather is UNKNOWN, never a soil value. */}
    if(environmentReference==='RETAINED_ONLY_TEST_ONLY')return await finish(unavailable('REFERENCE_ONLY_NO_EXECUTION'));
   }
   const bg=await required('READ_DECISION_BASIS'),sg=await required('READ_PRODUCTION_INPUTS');
   const {raw,cfg,soilReader}=composeSources(tx,context);
   const saved=await readLatestManagerProgramBasisV1(tx,bg,scope.program_id,scope.program_fact_id,cfg,soilReader);
   const retained=saved?.basis;
   const seasonal=await readManagerSeasonProductionInputsV1(tx,sg,scope.season_id);
   const historical:Array<{season_id:string;fact_id:string}>=[];
   // Preserve already chosen historical context rather than selecting an
   // unrelated previous season. Unknown or changed versions require review.
   for(const h of retained?.manager_production_evidence?.result?.historical_records??[]){
    const prior=catalog.seasons.find(s=>s.season_id===h.season_id);
    if(!prior||prior.status!=='CLOSED'||!prior.end_date||prior.end_date>=season.start_date)return await finish(unavailable('HISTORY_REVIEW_REQUIRED'));
    const hg=await required('READ_HISTORICAL_PRODUCTION');
    const verify=()=>{if(raw.historicalProductionAllowed?.(hg,h.season_id)!==true)throw deny();};verify();checks.push(verify);
    const history=await readHistoricalProductionV1(tx,hg,h.season_id);
    if(!history.current||history.current.fact_id!==h.fact_id)return await finish(unavailable('HISTORY_REVIEW_REQUIRED'));
    historical.push({season_id:h.season_id,fact_id:h.fact_id});
   }
   const soilGrant=await grant('READ_SOIL_DOCUMENT',true);
   const choices=soilGrant?await findCurrentManagerSoilReportSelectionsV1(tx,soilGrant):[];
   const old=retained?.manager_soil_report,same=old?choices.filter(x=>x.document_id===old.document_id):[];
   const chosen=old?same.length===1&&(same[0].revision>old.revision||same[0].revision===old.revision&&same[0].candidate_sha256===old.candidate_sha256)?same[0]:undefined:choices.length===1?choices[0]:undefined;
   if(old&&!chosen||!old&&choices.length>1)return await finish(unavailable('SOIL_REVIEW_REQUIRED'));
   const preview=await previewManagerProductionScienceV1(tx,bg,p,{seasonal_fact_id:seasonal.current?.fact_id??null,historical},cfg,chosen?{selection:chosen,read:soilReader}:undefined,planning?r=>{internalReference=r as SimulatedNTopReviewInputV1['science'];}:undefined,planning?.readModeledSpringBandNQualification?x=>{internalNitrogen=x;}:undefined,planning?.readCurrentWorkScience||planning?.readCurrentCoupledSowingRelease?x=>{internalWork=x;}:undefined,cooperateCurrentHost);
   // This is the exact existing reference projection; daily plan cap is a
   // constraint, not verified resource capacity or an executable dose.
   const options=preview.irrigation_method_comparison;
   const single=(preview as typeof preview & {irrigation_single_facility_refill_bound?:Record<string,unknown>|null}).irrigation_single_facility_refill_bound;
   return await finish({...preview,status:'CURRENT_REFERENCE_PREVIEW',irrigation_method_comparison:options?{...options,plan_daily_limit_mm:p.payload.constraints?.max_irrigation_mm_per_day??null}:null,...(single?{irrigation_single_facility_refill_bound:{...single,plan_daily_limit_mm:p.payload.constraints?.max_irrigation_mm_per_day??null}}:{})});
  }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c?.release();}
 }
 async function projectSeasonPlan(snapshot:Awaited<ReturnType<typeof readSnapshot>>,previous:AutonomousSeasonPlanReviewV1|null){
  if(!planning)return null;
  if(!issuedSnapshots.has(snapshot)||snapshot.program_fact_id!==scope.program_fact_id||!await grantCurrent())throw deny();
  const plan=snapshot.production_plan,preview=plan.sources.current_science_preview;
  const candidate_ids=Array.isArray(preview.candidates)?preview.candidates.flatMap((c:any)=>typeof c?.candidate_id==='string'?[c.candidate_id]:[]):[];
  const started=performance.now();
  let engineering_qualifications:readonly EngineeringWorkQualificationV1[]=[];
  if(planning.readEngineeringQualifications)try{const candidates=await planning.readEngineeringQualifications(snapshot.scope,snapshot.program_fact_id);engineering_qualifications=candidates.filter(q=>q&&candidates.filter(r=>r?.candidate_id===q.candidate_id).length===1&&validEngineeringWorkQualificationV1(q,snapshot.scope,snapshot.program_fact_id,Date.now()));}catch{/* independent source unavailable */}
  candidate_ids.push(...new Set(engineering_qualifications.map(q=>q.candidate_id)));
  const afterEngineering=performance.now();
  let harvest_exhaustion:ModeledHarvestExhaustionV1|null=null;
  if(planning.readModeledHarvestExhaustion)try{const v=await planning.readModeledHarvestExhaustion(snapshot.scope,snapshot.program_fact_id);if(validModeledHarvestExhaustionV1(v,snapshot.scope,snapshot.program_fact_id,Date.now())&&v.consent_ref===authority.approval_ref){harvest_exhaustion=v;if(!candidate_ids.includes('TEST_ONLY_HARVEST_WORK'))candidate_ids.push('TEST_ONLY_HARVEST_WORK');}}catch{/* independent source unavailable */}
  const afterExhaustion=performance.now();
  let resources:AutonomousSimulatedResourceSnapshotV1|null=null;
  try{if(candidate_ids.length)resources=await planning.readSimulatedResources({scope:snapshot.scope,program_fact_id:snapshot.program_fact_id,candidate_ids});}catch{/* resource failure is UNKNOWN, not zero or a science blockage */}
  const afterResources=performance.now();
  if(!await grantCurrent())throw deny();
  const settled_candidate_ids=await planning.readSettledCandidateIds?.();
  if(!await grantCurrent())throw deny();
  let modeled_spring_band_n:ModeledSpringBandNQualificationV1|null=null;
  const exact=exactNitrogenSources.get(snapshot),beforeN=performance.now();
  let nQualificationAttempted=false,coupledReleaseAttempted=false,retainedCheckpointAttempted=false,retainedCheckpointMs=0;
  if(resources&&exact&&exact.source_input_sha256===preview.input_sha256&&planning.readModeledSpringBandNQualification&&hasCurrentSpringBandNWorkInputsV1(exact,resources)&&await grantCurrent())try{
   nQualificationAttempted=true;
   const reference=projectManagerAutonomousSeasonPlanV1({settled_candidate_ids,scope:snapshot.scope,program_fact_id:snapshot.program_fact_id,...plan.context,preview,resources,engineering_qualifications,harvest_exhaustion,now_ms:Date.now()},previous);
   const q=await planning.readModeledSpringBandNQualification(snapshot.scope,snapshot.program_fact_id,preview,resources,{...structuredClone(exact),plan:structuredClone(reference)});
   if(validModeledSpringBandNQualificationV1(q,snapshot.scope,snapshot.program_fact_id,Date.now())&&q.consent_ref===authority.approval_ref&&await grantCurrent())modeled_spring_band_n=q;
  }catch{/* independent band model evidence unavailable */}
  if(!await grantCurrent())throw deny();
  const afterN=performance.now();
  let current_coupled_sowing_release:CurrentCoupledSowingReleaseV1|null=null;
  const currentWork=exactWorkSources.get(snapshot);
  if(resources&&currentWork&&currentWork.source_input_sha256===preview.input_sha256&&planning.readCurrentCoupledSowingRelease&&planning.readRetainedCoupledSowingCheckpoint)try{
   coupledReleaseAttempted=true;
   const reference=projectManagerAutonomousSeasonPlanV1({settled_candidate_ids,modeled_spring_band_n,scope:snapshot.scope,program_fact_id:snapshot.program_fact_id,...plan.context,preview,resources,engineering_qualifications,harvest_exhaustion,now_ms:Date.now()},previous);
   const release=await planning.readCurrentCoupledSowingRelease(snapshot.scope,snapshot.program_fact_id,structuredClone(preview),structuredClone(resources),{...structuredClone(currentWork),plan:structuredClone(reference)});
   if(release&&release.reference.consent_ref===authority.approval_ref&&digest(release.current_reference)===digest(currentWork.aggregate.results.sowing)&&release.current_reference.current_observed_readiness==='CURRENT_OBSERVED_REFERENCE_READY'&&release.current_reference.candidate_windows?.length===0&&release.reference.sowing_current_evaluator_result_sha256===release.current_reference.result_sha256){
    retainedCheckpointAttempted=true;const checkpointStarted=performance.now();
    try{const cp=await planning.readRetainedCoupledSowingCheckpoint(release.prior_checkpoint_revision,release.prior_checkpoint_sha256);
    if(cp?.plan_review&&cp.revision===release.prior_checkpoint_revision&&digest(cp)===release.prior_checkpoint_sha256&&cp.approval_ref===authority.approval_ref&&cp.program_fact_id===snapshot.program_fact_id&&digest(cp.scope)===digest(snapshot.scope)&&await grantCurrent())current_coupled_sowing_release={prior_checkpoint_revision:cp.revision,prior_checkpoint_sha256:release.prior_checkpoint_sha256,prior_plan:cp.plan_review,reference:release.reference,current_evaluator_result_sha256:release.current_reference.result_sha256};
    }finally{retainedCheckpointMs=performance.now()-checkpointStarted;}
   }
  }catch{/* current coupled reference unavailable; no work promoted */}
  const afterCoupled=performance.now();
  const result=projectManagerAutonomousSeasonPlanV1({current_coupled_sowing_release,settled_candidate_ids,modeled_spring_band_n,scope:snapshot.scope,program_fact_id:snapshot.program_fact_id,...plan.context,preview,resources,engineering_qualifications,harvest_exhaustion,now_ms:Date.now()},previous);const afterFinalProjection=performance.now(),exactWork=exactWorkSources.get(snapshot);if(resources&&exactWork&&exactWork.source_input_sha256===preview.input_sha256&&planning.readCurrentWorkScience){try{await planning.readCurrentWorkScience(snapshot.scope,snapshot.program_fact_id,structuredClone(preview),structuredClone(resources),{...structuredClone(exactWork),plan:structuredClone(result)});}catch{/* independent observer unavailable */}if(!await grantCurrent())throw deny();}issuedPlans.set(result,snapshot);exactResources.set(result,resources);const ended=performance.now();if(ended-started>=1000)console.log('LOCAL_AUTONOMOUS_NATIVE_PLAN_TIMING',JSON.stringify({engineering_ms:Math.ceil(afterEngineering-started),exhaustion_ms:Math.ceil(afterExhaustion-afterEngineering),resource_ms:Math.ceil(afterResources-afterExhaustion),remaining_ms:Math.ceil(ended-afterResources),candidate_count:candidate_ids.length,test_only:true,
  post_resource_grant_settled_ms:Math.ceil(beforeN-afterResources),n_qualification_gate_ms:Math.ceil(afterN-beforeN),n_qualification_attempted:nQualificationAttempted,coupled_release_ms:Math.ceil(Math.max(0,afterCoupled-afterN-retainedCheckpointMs)),coupled_release_attempted:coupledReleaseAttempted,retained_checkpoint_ms:Math.ceil(retainedCheckpointMs),retained_checkpoint_attempted:retainedCheckpointAttempted,final_projection_ms:Math.ceil(afterFinalProjection-afterCoupled),work_observer_ms:Math.ceil(ended-afterFinalProjection)}));return result;
 }
 // Recovery may reread one original independently verified manual sowing
 // occurrence, but must never materialize a new request during preflight.
 async function verifySettledManualRecovery(expected:VerifiedManualModeledEffectV1){
  if(!manualRequest?.readCurrentSowingRelease||!manualRequest.effectVerification||!await grantCurrent())return false;
  let tx:PoolClient|undefined,verified=false;
  try{
   const token=await currentCredential(),lease=await manualRequest.authority.authorize(token,scope),context=await openAuthorizedRead(token),{a,check,required}=context;
   if(lease.permit.allowed_observations?.length||lease.permit.allowed_work.length!==1||lease.permit.allowed_work[0].kind!=='SOWING'||lease.permit.allowed_work[0].quantity_unit!=='SEEDS')return false;
   check();await lease.assertLive();tx=await pool.connect();
   await tx.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
   await tx.query("SET LOCAL lock_timeout='5s'");await tx.query("SET LOCAL statement_timeout='15s'");
   const p=await readCurrentManagerProgramV1(tx,a,scope.program_id),bg=await required('READ_DECISION_BASIS');
   if(p.fact_id!==scope.program_fact_id||p.payload.program_id!==scope.program_id||p.payload.season_id!==scope.season_id)return false;
   const {cfg,soilReader}=composeSources(tx,context);
   let effect:VerifiedManualModeledEffectV1|undefined;
   const reason=await readManagerManualOccurrenceReviewHoldV1(tx,{lease,readProgram:a,readBasis:bg,program:p,candidate_id:'SOWING_REFERENCE',config:cfg,soilReader,check,effectPorts:manualRequest.effectVerification,onVerifiedEffect:e=>{effect=e;},clock:Date.now});
   // The field lock in the original occurrence reader is still held.
   // Verify that no second or unrelated manual note appeared during takeover.
   const notes=(await tx.query(`SELECT fact_id,source FROM public.facts WHERE source IN ('manager/field-program/production-measure/v1','manager/field-program/soil-work/v1')
    AND record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2 AND record_json#>>'{payload,group_id}'=$3 AND record_json#>>'{payload,field_id}'=$4 AND record_json#>>'{payload,program_id}'=$5 LIMIT 2`,[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id,scope.program_id])).rows;
   check();await lease.assertLive();
   verified=notes.length===1&&notes[0].fact_id===expected.work_id&&notes[0].source==='manager/field-program/production-measure/v1'&&reason==='MANUAL_REQUEST_MODELED_EFFECT_VERIFIED_NOT_ACTUAL'&&!!effect&&digest(effect)===digest(expected);
  }catch{return false;}finally{if(tx){await tx.query('ROLLBACK').catch(()=>{});tx.release();}}
  // The controller's current credential rechecks the durable consent and
  // renews the host epoch in its own connection/field transaction. Never
  // call that while holding this reader's field lock or single DB turn.
  // Both the in-transaction live permit and final outer check are retained.
  return verified&&await grantCurrent();
 }
 // Separate internal permitted write transaction; ordinary readSnapshot
 // remains READ ONLY. Only a plan object issued by this reader is accepted.
 async function materializeReferenceDrafts(snapshot:object,plan:AutonomousSeasonPlanReviewV1){
  if(!draftAuthority&&!manualRequest||draftAuthority&&!autonomousNativeDraftAdmissionV1()||issuedPlans.get(plan)!==snapshot||!issuedSnapshots.has(snapshot)||plan.status==='SCIENCE_NOT_CURRENT')throw deny();
  const original=snapshot as Awaited<ReturnType<typeof readSnapshot>>,preview=original.production_plan.sources.current_science_preview;
  const selection=managerProductionEvidenceSelectionV1.parse(preview.selection),soilSelection=preview.soil_report==null?undefined:managerSoilReportSelectionV1.parse(preview.soil_report);
  const token=await currentCredential(),lease=draftAuthority?await draftAuthority.authorize(token,scope):null,manualLease=manualRequest?await manualRequest.authority.authorize(token,scope):null,context=await openAuthorizedRead(token),{a,check,required}=context;
  let c:PoolClient|undefined;
  try{
   check();await (lease??manualLease)!.assertLive();c=await pool.connect();const tx=c;
   await tx.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
   await tx.query("SET LOCAL lock_timeout='5s'");await tx.query("SET LOCAL statement_timeout='15s'");
   const p=await readCurrentManagerProgramV1(tx,a,scope.program_id),bg=await required('READ_DECISION_BASIS');
   if(p.fact_id!==scope.program_fact_id||p.payload.program_id!==scope.program_id||p.payload.season_id!==scope.season_id)throw deny();
   const {cfg,soilReader}=composeSources(tx,context);
   let result;
   if(manualRequest&&manualLease){
    const work_ids:string[]=[],holds:{candidate_id:string;reason:string}[]=[],verified_modeled_effects:VerifiedManualModeledEffectV1[]=[];
    if(manualLease.permit.allowed_observations?.length){
     const science=exactReferences.get(snapshot);
     const obs=await materializeManagerObservationRequestV1(tx,{lease:manualLease,readProgram:a,program:p,science,check,readCurrentQualifications:()=>manualRequest.readCurrentObservationQualifications?.(scope,plan,science,tx)??Promise.resolve([]),clock:Date.now});
     if(obs.status==='HOLD')holds.push({candidate_id:'SEEDBED_OBSERVATION',reason:obs.reason});else work_ids.push(obs.fact_id);
    }
    let retained_sowing_arrangement:{basis_fact_id:string;plan_semantic_sha256:string}|null=null;
    const exactScience=exactReferences.get(snapshot);
    // The public preview omits result hashes; trusted original aggregate
    // supplies them only to the internal qualifier, never to ordinary HTTP.
    const privatePreview={...preview,candidates:exactScience?.candidates??[]};
    if(manualRequest.readCurrentSowingRelease){
     const priorReview=await readManagerManualOccurrenceReviewHoldV1(tx,{lease:manualLease,readProgram:a,readBasis:bg,program:p,candidate_id:'SOWING_REFERENCE',config:cfg,soilReader,check,effectPorts:manualRequest.effectVerification,onVerifiedEffect:e=>verified_modeled_effects.push(e),clock:Date.now});
     if(priorReview)holds.push({candidate_id:'SOWING_REFERENCE',reason:priorReview});
     else{
     // Before the window, retain the original Basis only. This is a
     // non-released reference, not an executable or reportable work note.
     retained_sowing_arrangement=await retainManagerManualSowingArrangementV1(tx,{lease:manualLease,readProgram:a,readBasis:bg,program:p,plan,config:cfg,selection,soilReader,soilSelection,check,clock:Date.now});
     const readRelease=()=>manualRequest.readCurrentSowingRelease!(tx,scope,p);
     const release=await readRelease();
     if(release&&validCurrentModeledSowingReleaseV1(release,release.prior_plan,manualLease.permit,Date.now())){
      const prior=release.prior_plan,priorBasis=await readManagerDecisionTimeBasisV1(tx,bg,release.prior_basis_fact_id,cfg,soilReader);
      const retained=priorBasis.basis.manager_production_science;
      // Explicit historical reference + current observed proof; not called a
      // new CURRENT scientific preview or a newly planned future window.
      const releasePreview={status:'RETAINED_ARRANGEMENT_WITH_CURRENT_OBSERVED_REFERENCE_TEST_ONLY',persisted:true,test_only:true,production_eligible:false,action_authority:false,input_sha256:prior.source_science_sha256,original_science_result_sha256:retained?.result?.result_sha256,candidates:retained?.result?.candidates??[],current_sowing_reference:release.reference};
      const r=await materializeManagerManualWorkRequestV1(tx,{lease:manualLease,readProgram:a,readBasis:bg,program:p,plan:prior,candidate_id:'SOWING_REFERENCE',config:cfg,selection,soilReader,soilSelection,check,readCurrentRelease:readRelease,readCurrentQualification:()=>manualRequest.readCurrentQualifications(scope,prior,'SOWING_REFERENCE',releasePreview),clock:Date.now});
      if(r.status==='HOLD')holds.push({candidate_id:'SOWING_REFERENCE',reason:r.reason});else work_ids.push(r.fact_id);
     }else holds.push({candidate_id:'SOWING_REFERENCE',reason:'MANUAL_REQUEST_CURRENT_OBSERVATION_NOT_ESTABLISHED'});
     }
    }
    // Only the ORIGINAL plan's currently feasible lines are considered.
    for(const line of plan.lines){if(manualRequest.readCurrentSowingRelease&&line.candidate_id==='SOWING_REFERENCE'||!manualLease.permit.allowed_work.length||line.status!=='CONDITIONAL_SCHEDULE_REFERENCE'||line.engineering_qualification)continue;
     const r=await materializeManagerManualWorkRequestV1(tx,{lease:manualLease,readProgram:a,readBasis:bg,program:p,plan,candidate_id:line.candidate_id,config:cfg,selection,soilReader,soilSelection,check,readCurrentQualification:()=>manualRequest.readCurrentQualifications(scope,plan,line.candidate_id,privatePreview),clock:Date.now});
     if(r.status==='HOLD')holds.push({candidate_id:line.candidate_id,reason:r.reason});else work_ids.push(r.fact_id);
    }
    result={status:'MANUAL_WORK_REQUESTS_RECHECKED' as const,plan_revision:plan.revision,work_ids,holds,...(retained_sowing_arrangement?{retained_sowing_arrangement}:{}),...(verified_modeled_effects.length?{verified_modeled_effects}:{}),action_authority:false as const,physical_execution:false as const,test_only:true as const};
   }else result=await materializeAutonomousReferenceDraftRevisionV1(tx,{lease:lease!,readProgram:a,readBasis:bg,program:p,plan,config:cfg,selection,soilReader,soilSelection,check});
   check();await (lease??manualLease)!.assertLive();check();await tx.query('COMMIT');
   return result;
  }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c?.release();}
 }
 // Read the existing work through its original integrity-checked readers
 // and current independent source. This supplies reference proof only to an
 // isolated existing action interface; it does not grant that action.
 async function readCurrentManualAssignment(workId:string){
  if(!manualRequest?.manualWorkRequestCurrent||!/^fop_measure_[0-9a-f]{64}$/.test(workId))return null;
  let c:PoolClient|undefined;
  try{
   const token=await currentCredential(),lease=await manualRequest.authority.authorize(token,scope),context=await openAuthorizedRead(token),{a,check,required}=context;
   await lease.assertLive();c=await pool.connect();const tx=c;
   await tx.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   const p=await readCurrentManagerProgramV1(tx,a,scope.program_id),bg=await required('READ_DECISION_BASIS');
   if(p.fact_id!==scope.program_fact_id||p.payload.season_id!==scope.season_id||p.payload.program_id!==scope.program_id)throw deny();
   const {cfg,soilReader}=composeSources(tx,context),workScope={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,actor_id:lease.permit.owner_actor_id};
   const records=await readPreseasonSoilWorkV1(tx,workScope,scope.program_id,{exact:(pr,f)=>readExactManagerProgramV1(tx,a,pr,f),current:pr=>readCurrentManagerProgramV1(tx,a,pr),basis:f=>readManagerDecisionTimeBasisV1(tx,bg,f,cfg,soilReader),check},'PRODUCTION');
   const item=records.find(w=>w.fact_id===workId),origin=item?.draft.autonomous_creation;
   const reviews=await listMeasureReviewsV1(tx,workScope,scope.program_id),review=reviews.get(workId);
   if(!origin?.manual_request||origin.approval_ref!==lease.permit.approval_ref||review||
      !manualRequest.manualWorkRequestCurrent(a,p,workId,origin))throw deny();
   check();await tx.query('COMMIT');c.release();c=undefined;
   await lease.assertLive();check();
   if(!manualRequest.manualWorkRequestCurrent(a,p,workId,origin))throw deny();
   return {lease,qualification_sha256:origin.manual_request.qualification_sha256};
  }catch{if(c)await c.query('ROLLBACK').catch(()=>{});return null;}finally{c?.release();}
 }
 async function readCurrentNTopReference(){
  if(!planning||!await grantCurrent())throw deny();
  const snapshot=await readSnapshot(),science=exactReferences.get(snapshot),plan=await projectSeasonPlan(snapshot,null),resources=plan&&exactResources.get(plan);
  if(!science||!plan||!resources||!await grantCurrent())return null;
  return {preview:snapshot.production_plan.sources.current_science_preview,science,expected_science_result_sha256:science.result_sha256,plan,resources};
 }
 return Object.freeze({scope,grantCurrent,readSnapshot,readCurrentThermalIdentity,...(planning?{projectSeasonPlan,readCurrentNTopReference}: {}),...(draftAuthority||manualRequest?{materializeReferenceDrafts}: {}),...(manualRequest?{verifySettledManualRecovery,readCurrentManualAssignment}: {})});
}
