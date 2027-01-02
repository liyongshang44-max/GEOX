import {cropThermalReferencesChangedV1} from "../../../../packages/crop-skills/src/index.js";
import {compareDeclaredResourceWindowV1,planResourceAdvisoryV1,projectManagerAffectedWorkV1,overlapsSowingWorkDateV1} from "../domain/program/manager_plan_resource_review_v1.js";
import {readExactManagerRetainedS2V1,type ManagerRecordedFieldContextConfigV1} from "./manager_recorded_field_context_v1.js";
import {readCurrentCompletedInspectionsV1} from "./manager_field_work_records_v1.js";
import {readBoundWorkerAssignmentStatusV1} from "../domain/program/manager_manual_modeled_effect_v1.js";
import {listMeasureReviewsV1,reviewInputV1,validManualRequestFeedbackV1,saveMeasureReviewV1,selectableRecheckInspectionsV1,type ReviewInspectionV1} from "../domain/program/manager_measure_review_v1.js";
import {fieldWeatherLocationFromReaderV1,type ManagerFieldObserveContextConfigV1} from "./manager_field_observe_context_v1.js";
import {fieldWeatherDisplayDeadlineV1,validExactFieldWeatherGridV1} from "../services/weather_provider_v1.js";
import {open} from 'node:fs/promises';
import {isAbsolute} from 'node:path';
import type {FastifyInstance,FastifyRequest,FastifyReply} from "fastify";
import type {Pool,PoolClient} from "pg";
import {z} from "zod";
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type ManagerActionV1,type ManagerAuthorityV1} from "../auth/manager_authority_v1.js";
import {managerCropSkillCatalogV1,currentManagerCropSkillV1,managerCropProductionScienceEnabledV1} from "../domain/program/manager_crop_skill_v1.js";
import {additionalFieldFirstSeasonReadyV1,additionalFieldNextSeasonReadyV1,createManagerProgramV1,editManagerProgramV1,managerProgramCreateV1,managerProgramEditV1,managerProgramIntentCreateV1,managerProgramIntentBindV1,createManagerProgramIntentV1,prepareManagerProgramIntentBindV1,listManagerPendingProgramIntentsV1,readExactManagerProgramV1,readCurrentManagerProgramV1,listManagerProgramInputsV1,listManagerActiveSeasonThermalDeclarationsV1,ProgramHoldV1} from "../domain/program/manager_field_program_v1.js";
import {assertManagerProductionReferenceCurrentV1,previewManagerProductionScienceV1,captureManagerDecisionTimeBasisV1,readManagerDecisionTimeBasisV1,readLatestManagerProgramBasisV1,managerProductionEvidenceSelectionV1,productionReferenceSummary,type ManagerBasisSourcesV1} from "../domain/decision/manager_decision_time_basis_v1.js";

import {readNativeAutonomousStatusV1,readIsolatedAutonomousModelStatusV1,type IsolatedAutonomousModelReadPortV1} from "../domain/program/manager_autonomous_native_checkpoint_store_v1.js";
import {readAutonomousReferenceWorkStatesV1} from "../domain/program/manager_autonomous_reference_draft_writer_v1.js";
import {savePreseasonSoilWorkV1,readPreseasonSoilWorkV1,SoilWorkHoldV1} from "../domain/program/preseason_soil_work_store_v1.js";
import {prepareSourceBoundMeasureV1,summarizeProductionMeasureV1} from "../domain/program/preseason_soil_work_draft_v1.js";
import {projectManagerSeasonThermalProgressV1,projectRetainedManagerThermalSourceV1,projectManagerFopStageReviewV1,selectManagerThermalCultivarIdentityV1,type ManagerThermalReadScopeV1} from "../domain/program/manager_season_thermal_progress_v1.js";
import {managerSeasonalScienceBaselineV1} from "../domain/program/manager_seasonal_science_baseline_v1.js";
import {readAuthorizedManagerNativeTwinV1,type ManagerNativeTwinConfigV1} from "./manager_customer_native_twin_v1.js";

import {recordPreseasonSoilFeedbackV1} from "../domain/program/preseason_soil_feedback_v1.js";
import {recordProductionMeasureFeedbackV1} from "../domain/program/manager_production_measure_feedback_v1.js";

import {findCurrentManagerSoilReportSelectionsV1,managerSoilReportSelectionV1,loadManagerConfirmedSoilReportV1,managerSoilReportReaderV1,type ManagerSoilReportReaderV1} from "../domain/field/manager_confirmed_soil_report_v1.js";

import {evaluateSeasonalMaizeWaterYieldReferenceV1} from "../domain/soil_water/seasonal_maize_water_yield_reference_v1.js";
import {calculateDeclaredWaterSupplyV1,compareDeclaredWaterQuotaV1} from "../domain/field/declared_water_supply_v1.js";
import {digest,sha256} from "../domain/field/soil_csv_p2_v1.js";
import {validManagerPolygonV1} from "../domain/field/manager_polygon_v1.js";
import {GEOX_CBS_ARCHIVE_REGION_REFERENCE_V1} from '../domain/agronomy/manager-cbs-archive-region-reference-v1.mjs';
import {fetchGeoxAgriculturalRegionEditionV1,resolveGeoxCurrentPublicAgriculturalRegionV1,resolveGeoxArchiveAgriculturalRegionV1,isGeoxArchiveAgriculturalRegionPeriodV1,buildGeoxProductionScienceSiteContextV2,replayGeoxProductionScienceSiteContextV2,replayGeoxProductionScienceSiteContextV1} from "../domain/agronomy/manager-production-science-source-catalog-v1.mjs";

const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const exact=z.object({program_id:id,program_fact_id:id,request_id:id,soil_report:managerSoilReportSelectionV1.optional(),production_evidence:managerProductionEvidenceSelectionV1.optional()}).strict();
const scenarioDay=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v);
const query=z.object({fact_id:id.optional(),view:z.literal("production-plan").optional(),history_season_id:id.optional(),resource_anchor_field_id:id.optional(),
 scenario_candidate_id:id.optional(),scenario_basis_fact_id:id.optional(),scenario_start:scenarioDay.optional(),scenario_end:scenarioDay.optional()}).strict()
 .refine(q=>!q.view?!q.history_season_id&&!q.resource_anchor_field_id&&!q.scenario_candidate_id&&!q.scenario_basis_fact_id&&!q.scenario_start&&!q.scenario_end:!!q.fact_id)
 .refine(q=>!(q.scenario_candidate_id||q.scenario_basis_fact_id||q.scenario_start||q.scenario_end)||!!q.scenario_candidate_id&&!!q.scenario_basis_fact_id&&!!q.scenario_start&&!!q.scenario_end&&q.scenario_start<=q.scenario_end);
const waterReference=z.object({program_fact_id:id,eta_mm:z.union([z.literal(480),z.literal(520),z.literal(540)]),flow_m3_per_h:z.number().finite().min(0).max(1e9).nullable(),operating_hours_per_day:z.number().finite().min(0).max(24).nullable()}).strict();
// ADR owns suitability. Never infer a sowing window from grid rainfall or an air temperature.
export function currentSowingWindows(result:unknown,scope:Record<string,string>,version:string,
 start:string|null|undefined,end:string|null|undefined,now:number){
 const iso=z.string().datetime().refine(t=>Number.isFinite(Date.parse(t))&&new Date(t).toISOString()===t);
 const parsed=z.object({status:z.literal("REFERENCE_CANDIDATE"),sowing_readiness:z.literal("CONDITIONAL_WINDOW_AVAILABLE"),
  test_only:z.literal(true),action_authority:z.literal(false),production_eligible:z.literal(false),
  program_fact_id:z.literal(version),season_id:z.literal(scope.season_id),scope:z.record(z.string(),z.unknown()),decision_cutoff:iso,
  candidate_windows:z.array(z.object({start:iso,end:iso,status:z.literal("CONDITIONAL_REFERENCE_WINDOW"),
   evidence_kind:z.string(),condition_fact_id:z.string().min(1)}))}).safeParse(result);
 if(!parsed.success||!start||!end||!Number.isFinite(now))return [];
 const s=parsed.data,cutoff=Date.parse(s.decision_cutoff);
 if(cutoff>now||["tenant_id","project_id","group_id","field_id"].some(k=>!scope[k]||s.scope[k]!==scope[k]))return [];
 return s.candidate_windows.filter(w=>w.evidence_kind==="FIELD_FORECAST"&&Date.parse(w.start)>now&&w.end>w.start&&
  Date.parse(w.end)-cutoff<=72*3600000&&w.start.slice(0,10)>=start&&w.end.slice(0,10)<=end).sort((a,b)=>a.start.localeCompare(b.start));
}
const prefix="/api/v1/manager/fields/:field_id";
import {summarizePriorOperatingV1} from "../domain/program/manager_operating_summary_v1.js";
import {readSeasonOperatingV1,saveSeasonOperatingV1,costAllocationInputV1,saveOperatingAllocationV1} from "../domain/program/manager_season_operating_v1.js";
import {closeManagerSeasonForRecordsV1,readHistoricalProductionV1,saveHistoricalProductionV1} from "../domain/program/manager_historical_production_v1.js";
import {readManagerSeasonProductionInputsV1,readManagerSelectedArchiveV1,readManagerPlanSharedResourcesV1} from "./manager_production_inputs_v1.js";
// Byte-identical ADR #240 355d4047, source blob 55bc7781.
import {projectGeoxProductionEvidenceV1} from "../domain/agronomy/production-evidence-v1.mjs";
import type {FarmPlanGapReaderV1} from './manager_independent_farm_setup_v1.js';
import {managerOperatingSeasonReaderV1} from '../domain/program/manager_operating_season_reader_v1.js';
import {recordSowingAdoptionV1,readSowingAdoptionHistoryV1,readLatestSowingConfirmationV1,SowingAdoptionHoldV1,sowingExplanationV1,type SowingExplanationV1,type StoredSowingComparisonV1} from "../domain/program/manager_sowing_adoption_v1.js";

type FarmSciencePinV1={ref:string;seeds:number;basis_fact_id:string;science_candidate_id:string;science_result_sha256:string;explanation?:SowingExplanationV1};
type FarmSowingContextV1={c:PoolClient;authorization:ManagerAuthorityV1;bearer:string;field:string;program_id:string;program_fact_id:string;season_id:string;
 readScientificSowing?(target:{field:string;program_id:string;program_fact_id:string;season_id:string},lot_id:string):Promise<FarmSciencePinV1|null>};
export type ManagerFarmSowingSourcesV1={
 mode:"TEST_ONLY";
 assertWorkspaceCurrent(input:{authorization:ManagerAuthorityV1;field:string;program_id:string}):Promise<void>;
 readView(input:FarmSowingContextV1):Promise<unknown>;
 prepareComparison(input:FarmSowingContextV1):Promise<unknown>;
 revalidateComparison?(input:FarmSowingContextV1,id:string):Promise<unknown|null>;
 loadAndRecheckComparison(input:FarmSowingContextV1,id:string):Promise<StoredSowingComparisonV1|null>;
 saveCandidate?(input:FarmSowingContextV1,seeds:number):Promise<unknown>;
 resolveInitial?(input:FarmSowingContextV1,requestId:string,seeds:number|"SCIENCE"):Promise<StoredSowingComparisonV1|null>;
};
const readActions=new Set<ManagerActionV1>(["READ_FIELD_PROGRAM","READ_DECISION_BASIS","READ_HISTORICAL_PRODUCTION"]);
export function registerManagerDecisionWorkbenchV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,sources?:ManagerBasisSourcesV1,nativeTwin?:ManagerNativeTwinConfigV1,weatherConfig?:Pick<ManagerFieldObserveContextConfigV1,"boundWeatherGrid">,farmSowing?:ManagerFarmSowingSourcesV1,farmSetupAnchor?:string,satelliteConfig?:Pick<ManagerRecordedFieldContextConfigV1,"resolveS2Reference">,activeIntakeAllowed?:(a:ManagerAuthorityV1)=>boolean,additionalDraft?:{
   field:(field_id:string|null)=>boolean;
   assertWriteCurrent:(a:ManagerAuthorityV1)=>void;
   assertFirstSeasonCurrent?:(a:ManagerAuthorityV1)=>void;
   nextSeasonCurrent?:(a:ManagerAuthorityV1)=>string|null;
   assertOperatingWriteCurrent?:(a:ManagerAuthorityV1)=>void;
   assertMeasureWriteCurrent?:(a:ManagerAuthorityV1)=>void;
   readSowingBatch?:(c:PoolClient,a:ManagerAuthorityV1,lock:boolean)=>Promise<{
    warehouse_id:string;lot_id:string;stock_ref:ManagerAuthorityV1["grant_source_ref"];
    source_ref:ManagerAuthorityV1["grant_source_ref"];valid_until_ms:number;
   }|null>;
 },readConfirmedFarmPlanGap?:FarmPlanGapReaderV1,standaloneCustomerOperating=false,isolatedAutonomousModel?:IsolatedAutonomousModelReadPortV1){
 const firstSeasonAuthority=async(req:FastifyRequest,a:ManagerAuthorityV1)=>{
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
  if(!token||!a.field_id||!additionalDraft?.assertFirstSeasonCurrent)
    throw new ManagerAuthorityErrorV1(403,"ADDITIONAL_FIELD_FIRST_SEASON_WRITE_NOT_CURRENT");
  const grant=await authority.authorize(token,a.field_id,"CREATE_PLANNED_SEASON");
  if(grant.actor_id!==a.actor_id||grant.credential_ref!==a.credential_ref||grant.tenant_id!==a.tenant_id||
     grant.project_id!==a.project_id||grant.group_id!==a.group_id||grant.field_id!==a.field_id||grant.mapping_version!==a.mapping_version)
    throw new ManagerAuthorityErrorV1(403,"ADDITIONAL_FIELD_FIRST_SEASON_AUTHORITY_MISMATCH");
  const check=()=>{authority.assertCurrent(grant,a.field_id,"CREATE_PLANNED_SEASON");additionalDraft.assertFirstSeasonCurrent!(grant);};
  check();return {grant,check};
 };
 const nextSeasonAuthority=async(req:FastifyRequest,a:ManagerAuthorityV1)=>{
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
  if(!token||!a.field_id||!additionalDraft?.nextSeasonCurrent)return null;
  try{
   const g=await authority.authorize(token,a.field_id,"CREATE_PLANNED_SEASON");
   if(g.actor_id!==a.actor_id||g.credential_ref!==a.credential_ref||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.field_id!==a.field_id||g.mapping_version!==a.mapping_version)return null;
   const prior=additionalDraft.nextSeasonCurrent(g);if(!prior)return null;
   const check=()=>{authority.assertCurrent(g,a.field_id!,"CREATE_PLANNED_SEASON");if(additionalDraft!.nextSeasonCurrent!(g)!==prior)throw new ManagerAuthorityErrorV1(403,"ADDITIONAL_FIELD_NEXT_SEASON_NOT_CURRENT");};
   check();return {prior,grant:g,check};
  }catch(e){if(e instanceof ManagerAuthorityErrorV1&&e.status===403)return null;throw e;}
 };
 const readThermal=async(req:FastifyRequest,c:PoolClient,a:ManagerAuthorityV1,addCheck:(check:()=>void)=>void,s:{season_id:string;crop:string;start_date:string;end_date:string;status:string},p:Awaited<ReturnType<typeof readCurrentManagerProgramV1>>|null,sowing:{earliest_date:string;latest_date:string}|null)=>{
     const cropSkill=await currentManagerCropSkillV1(c,a,s.crop);
     const base={crop_code:s.crop,thermal_method_id:cropSkill?.thermal_method_id??null,season_start:s.start_date,season_end:s.end_date,sowing,history:null,as_of:new Date().toISOString()};
     const unavailable=()=>projectManagerSeasonThermalProgressV1(base);
     // Do not silently apply a newly enabled/disabled thermal implementation
     // to an immutable older Program snapshot. Separate scientific readers
     // retain independent eligibility; rebind the same plan, not a new season.
     if(p&&cropThermalReferencesChangedV1(cropSkill,p.payload.crop_skill_snapshot,s.crop))
       return {...unavailable(),status:"NOT_EVALUATED" as const,reason_code:"CROP_THERMAL_METHOD_CHANGED_REVIEW_REQUIRED",bounds:null,stage:null};

     const port=sources?.seasonThermalHistory;
     if(!cropSkill?.thermal_method_id||!port||!p||s.status!=="ACTIVE"||!s.start_date||!s.end_date)return unavailable();
     const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
     if(!token||!a.field_id)return unavailable();
     try{
       const g=await authority.authorize(token,a.field_id,"READ_FIELD_GEOMETRY");
       if(g.actor_id!==a.actor_id||g.credential_ref!==a.credential_ref||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.field_id!==a.field_id||g.mapping_version!==a.mapping_version)
         return unavailable();
       authority.assertCurrent(g,a.field_id,"READ_FIELD_GEOMETRY");
       const binding=(await fieldWeatherLocationFromReaderV1(c,g,a.field_id)).binding;
       if(!binding)return unavailable();
       const scope:ManagerThermalReadScopeV1={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,season_id:s.season_id,program_fact_id:p.fact_id,boundary_version:binding.updated_ts_ms,boundary_sha256:binding.boundary_sha256};
       const admitted=structuredClone(await port.read(g,scope));
       if(!admitted)return unavailable();
       const check=()=>{
         authority.assertCurrent(g,a.field_id!,"READ_FIELD_GEOMETRY");
         const proof:unknown=port.assertCurrent(g,scope,admitted);
         // An accidental async callback cannot authorize the read. Consume
         // its rejection without waiting or leaking through the response.
         if(proof instanceof Promise)void proof.catch(()=>{});
         if(proof!==true||Date.parse(admitted.valid_until)<=Date.now())throw new ManagerAuthorityErrorV1(403,"THERMAL_RETAINED_SOURCE_EXPIRED");
       };
       check();
       // Temperature history itself needs no seed read. Only a source with a
       // retained cultivar policy may use the existing independently authorized
       // seasonal evidence to match the current seed identity. Missing rights,
       // ambiguity or version mismatch must not turn into a prior declaration.
       let identity:ReturnType<typeof selectManagerThermalCultivarIdentityV1>|null=null,identityValidUntil=Infinity;
       if(admitted.cultivar_stage_policy){
         let seedGrant:ManagerAuthorityV1|null=null;
         try{seedGrant=await authority.authorize(token,a.field_id,"READ_PRODUCTION_INPUTS");}
         catch(e){if(!(e instanceof ManagerAuthorityErrorV1&&e.status===403))throw e;}
         if(seedGrant){
           const sg=seedGrant;identityValidUntil=sg.valid_until_ms;
           const seedCheck=()=>{
             authority.assertCurrent(sg,a.field_id!,"READ_PRODUCTION_INPUTS");
             if(sg.actor_id!==a.actor_id||sg.credential_ref!==a.credential_ref||sg.tenant_id!==a.tenant_id||sg.project_id!==a.project_id||sg.group_id!==a.group_id||sg.field_id!==a.field_id||sg.mapping_version!==a.mapping_version)
               throw new ManagerAuthorityErrorV1(403,"THERMAL_SEED_IDENTITY_SCOPE_DENIED");
           };
           seedCheck();
           const item=await readManagerSeasonProductionInputsV1(c,sg,s.season_id);
           seedCheck();
           const fieldScope={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id};
           const evidence=projectGeoxProductionEvidenceV1({program:p,decision_cutoff:new Date().toISOString(),mode:"CAPTURE",
             seasonal:{scope:fieldScope,fact_id:item.current?.fact_id??null,item}});
           identity=selectManagerThermalCultivarIdentityV1(p,evidence);
           seedCheck();addCheck(seedCheck);
         }else identity=selectManagerThermalCultivarIdentityV1(p,null);
       }
       // Even where the thermal history is independently readable, a denied
       // seed read or conflicting identity permits no cultivar stage estimate.
       // Do not suppress unrelated plan details or mutate the saved Program.
       if(identity?.status==="NOT_EVALUATED"){
         check();addCheck(check);
         return {...unavailable(),status:"NOT_EVALUATED" as const,reason_code:identity.reason_code,bounds:null,stage:null};
       }
       const result=projectRetainedManagerThermalSourceV1({scope,crop_code:s.crop,thermal_method_id:cropSkill.thermal_method_id,cultivar_id:identity?.cultivar_id??null,season_start:s.start_date,season_end:s.end_date,manager_sowing:base.sowing,source:admitted,as_of:new Date().toISOString()});
       check();addCheck(check);
       if("stage_authority" in result&&result.stage_authority){
         const stage=result.stage_authority;const checkStage=()=>{if(Date.parse(stage.valid_until)<=Date.now())throw new ManagerAuthorityErrorV1(403,"THERMAL_STAGE_QUALIFICATION_EXPIRED");};checkStage();addCheck(checkStage);
       }
       return "display_valid_until" in result?{...result,...(identity?.identity_reference?{cultivar_identity_reference:identity.identity_reference}:{}),display_valid_until:new Date(Math.min(Date.parse(result.display_valid_until),a.valid_until_ms,g.valid_until_ms,identityValidUntil)).toISOString()}:result;
     }catch(e){
       // Missing, revoked or mismatched source must not suppress unrelated
       // plan records or expose source internals.
       return unavailable();
     }
 };
 const run=async(req:FastifyRequest,reply:FastifyReply,action:ManagerActionV1,fn:(c:PoolClient,a:ManagerAuthorityV1,current:()=>void,addCheck:(check:()=>void)=>void)=>Promise<unknown>)=>{
  reply.header("cache-control","no-store");
  const p=req.params as Record<string,unknown>;
  if(!p || !Object.values(p).every(x=>id.safeParse(x).success)||!id.safeParse(p.field_id).success)
    return reply.code(404).send({ok:false,error:"NOT_FOUND"});
  if((action!=="READ_FIELD_PROGRAM"||!p.program_id)&&Object.keys((req.query??{}) as object).length)
    return reply.code(400).send({ok:false,error:"QUERY_INVALID"});
  const field=p.field_id as string;
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:"MANAGER_CREDENTIAL_REQUIRED"});
  let c:PoolClient|undefined;
  try{
   const a=await authority.authorize(token,field,action);
   const checks:(()=>void)[]=[];
   const current=()=>{authority.assertCurrent(a,field,action);checks.forEach(check=>check());};
   current();
   c=await pool.connect();
   await c.query(readActions.has(action)?"BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY":
      action==="CAPTURE_DECISION_BASIS"?"BEGIN ISOLATION LEVEL REPEATABLE READ":"BEGIN");
   await c.query("SET LOCAL lock_timeout='5s'");
   await c.query("SET LOCAL statement_timeout='15s'");
   const result=await fn(c,a,current,check=>checks.push(check));
   current();
   await c.query("COMMIT");
   if(readActions.has(action))current();
   return reply.send({ok:true,test_only:true,production_eligible:false,action_authority:false,item:result});
  }catch(e){
   if(c)await c.query("ROLLBACK").catch(()=>{});
   if(e instanceof ManagerAuthorityErrorV1||e instanceof ProgramHoldV1||e instanceof SoilWorkHoldV1)return reply.code(e.status).send({ok:false,error:e.message});
   if(e instanceof z.ZodError)return reply.code(400).send({ok:false,error:"INVALID_INPUT"});
   req.log.error({sqlstate:(e as any)?.code??null},"R2 Manager transaction failed");
   return reply.code(503).send({ok:false,error:"R2_MANAGER_UNAVAILABLE"});
  }finally{c?.release();}
 };
 // Planning-only notes reuse the existing Program write/read and Basis read grants.
 // No Task, SamplingPlan, executor, new role or execution permission is created.
 // Report-bearing basis access requires a separately verified current soil read grant.
 const soilReader=(req:FastifyRequest,c:PoolClient,a:ManagerAuthorityV1,addCheck:(check:()=>void)=>void,readOnly=false):ManagerSoilReportReaderV1=>{
   const reportChecks:(()=>void)[]=[];
   return managerSoilReportReaderV1(async(selection,requireCurrent)=>{
   const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
   if(!token||!a.field_id)throw new ProgramHoldV1(404,"NOT_FOUND");
   const field=a.field_id,g=await authority.authorize(token,field,"READ_SOIL_DOCUMENT");
   if(g.actor_id!==a.actor_id||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.field_id!==field||g.mapping_version!==a.mapping_version||g.credential_ref!==a.credential_ref)throw new ProgramHoldV1(409,"WORK_READ_AUTHORITY_MISMATCH");
   const check=()=>authority.assertCurrent(g,field,"READ_SOIL_DOCUMENT");
   check();addCheck(check);reportChecks.push(check);
   const report=await loadManagerConfirmedSoilReportV1(c,g,selection,requireCurrent,!readOnly);
   check();return report;
   },()=>reportChecks.forEach(check=>check()));
 };
 // Bind exact source versions with the same independent Manager read actions
 // used by the original seasonal/historical readers. No client facts or source grants.
 // Only deployment configuration selects the retained source. Never use request
 // metadata for the archive path or acquisition time. Replay never enters this branch.
 const archivePath=process.env.GEOX_CBS_ARCHIVE_2026_RETAINED_GEOJSON;
 const archiveAcquiredAt=process.env.GEOX_CBS_ARCHIVE_2026_ACQUIRED_AT;
 const archiveEnabled=archivePath!==undefined||archiveAcquiredAt!==undefined;
 const retainedArchiveBytes=async()=>{
   if(!archivePath||!archiveAcquiredAt||!isAbsolute(archivePath))throw new Error("CBS_ARCHIVE_SERVER_CONFIG_INVALID");
   const n=GEOX_CBS_ARCHIVE_REGION_REFERENCE_V1.derivative_byte_length;
   const handle=await open(archivePath,"r");
   try{
     const stat=await handle.stat();
     if(!stat.isFile()||stat.size!==n)throw new Error("CBS_ARCHIVE_DERIVATIVE_SIZE_INVALID");
     const bytes=Buffer.alloc(n+1);
     let length=0;while(length<bytes.length){
       const {bytesRead}=await handle.read(bytes,length,bytes.length-length,length);
       if(!bytesRead)break;length+=bytesRead;
     }
     if(length!==n)throw new Error("CBS_ARCHIVE_DERIVATIVE_SIZE_INVALID");
     return bytes.subarray(0,n);
   }finally{await handle.close();}
 };
 // Only the public edition is shared. Field overlays and grants stay request-local.
 let edition:any=null,editionUntil=0,pending:Promise<any>|undefined;
 const publicEdition=async()=>{
   if(Date.now()<editionUntil)return edition;
   if(!pending)pending=fetchGeoxAgriculturalRegionEditionV1().then((data:any)=>{
     if(!edition||edition.features_sha256!==data.features_sha256||edition.source_manifest_sha256!==data.source_manifest_sha256){
       edition={features:data.features,features_sha256:data.features_sha256,source_manifest_sha256:data.source_manifest_sha256,dataset_updated_at:data.dataset_updated_at,retrieved_at:data.retrieved_at};
     }
     editionUntil=Date.now()+300000;return edition;
   }).catch(()=>{edition=null;editionUntil=Date.now()+30000;return null;}).finally(()=>{pending=undefined;});
   return pending;
 };
 const sourceConfig=(req:FastifyRequest,c:PoolClient,addCheck:(check:()=>void)=>void):ManagerBasisSourcesV1=>{
   // The existing authorized seasonal reader already returns the actual PG
   // season period. Bind it to this request's exact evidence projection;
   // do not infer it from a source bundle or accept client-supplied dates.
   const seasonByEvidence=new WeakMap<object,{start_date:string;end_date:string}>();
   return {
   ...sources,select:sources?.select??(()=>null),cropScienceEnabled:(a,p)=>managerCropProductionScienceEnabledV1(c,a,p),
   weatherTrace:async(a,p)=>{
     const read=weatherConfig?.boundWeatherGrid,field=a.field_id;
     const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
     if(!read||!field||!token||p.payload.field_id!==field)return null;
     const geo=async()=>{
       const g=await authority.authorize(token,field,"READ_FIELD_GEOMETRY");
       authority.assertCurrent(g,field,"READ_FIELD_GEOMETRY");
       return g.actor_id===a.actor_id&&g.tenant_id===a.tenant_id&&g.project_id===a.project_id&&g.group_id===a.group_id&&g.field_id===field&&g.mapping_version===a.mapping_version&&g.credential_ref===a.credential_ref?g:null;
     };
     try{
       const g=await geo();if(!g)return null;
       const {location,binding}=await fieldWeatherLocationFromReaderV1(c,g,field);
       if(!binding||!location)return null;
       const grid=await read(binding,g);
       if(!("source" in grid)||!validExactFieldWeatherGridV1(grid,location))return null;
       const now=Date.now(),ts=Date.parse(grid.retrieved_at);
       if(ts>now||grid.source==="OPEN_METEO_FORECAST_GRID"&&Math.floor(ts/3600000)!==Math.floor(now/3600000)||Date.parse(grid.future[0].time_utc)!==(Math.floor(ts/3600000)+2)*3600000||grid.source==="MET_NORWAY_LOCATION_FORECAST_GRID"&&!grid.source_lease)return null;
       const next=await geo();
       if(!next||next.grant_source_ref.version!==g.grant_source_ref.version||(await fieldWeatherLocationFromReaderV1(pool,next,field)).binding?.boundary_sha256!==binding.boundary_sha256)return null;
       const deadline=fieldWeatherDisplayDeadlineV1(grid,Math.min(g.valid_until_ms,next.valid_until_ms),grid.source_lease);
       if(deadline===null)return null;
       const season=(await listManagerProgramInputsV1(c,a)).seasons.find(v=>v.season_id===p.payload.season_id&&v.crop===p.payload.crop_code);
       if(!season)return null;
       const future=grid.source==="MET_NORWAY_LOCATION_FORECAST_GRID"?grid.future.filter(pt=>Date.parse(pt.time_utc)-3600000>=now):grid.future;
       if(!future.length)return null;const from=future[0].time_utc,until=future.at(-1)!.time_utc;
       addCheck(()=>authority.assertCurrent(next,field,"READ_FIELD_GEOMETRY"));
       return {source:grid.source,semantics:grid.semantics,field_id:field,season_id:p.payload.season_id,program_fact_id:p.fact_id,
         boundary_version:binding.updated_ts_ms,boundary_sha256:binding.boundary_sha256,retrieved_at:grid.retrieved_at,
         from_utc:from,until_utc:until,result_sha256:digest(grid),action_authority:false,
         ...(grid.source_lease?{source_selection_sha256:grid.source_lease.source_selection_sha256,source_valid_until:grid.source_lease.valid_until}:{}),
         season_overlap:!season.start_date||!season.end_date?"UNKNOWN":until.slice(0,10)<season.start_date||from.slice(0,10)>season.end_date?"OUTSIDE":"OVERLAP"};
     }catch{return null;}
   },
   satelliteTrace:async(a,p)=>{
     const field=a.field_id,token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
     if(!satelliteConfig?.resolveS2Reference||!field||!token||p.payload.field_id!==field)return null;
     try{
       const g=await authority.authorize(token,field,"READ_FIELD_GEOMETRY");authority.assertCurrent(g,field,"READ_FIELD_GEOMETRY");
       if(g.actor_id!==a.actor_id||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.mapping_version!==a.mapping_version||g.credential_ref!==a.credential_ref)return null;
       const satellite=await readExactManagerRetainedS2V1(pool,authority,satelliteConfig.resolveS2Reference,g,token);
       if(!satellite?.rows.length)return null;
       const season=(await listManagerProgramInputsV1(c,a)).seasons.find(v=>v.season_id===p.payload.season_id&&v.crop===p.payload.crop_code);
       if(!season)return null;
       const rows=satellite.rows.map(({scene_id,sensing_time_utc,status,statistics_sha256})=>({scene_id,sensing_time_utc,status,statistics_sha256}));
       const now=Date.now();if(Date.parse(satellite.valid_until)<=now||rows.some(x=>!Number.isFinite(Date.parse(x.sensing_time_utc))||Date.parse(x.sensing_time_utc)>now))return null;
       addCheck(()=>authority.assertCurrent(g,field,"READ_FIELD_GEOMETRY"));
       const overlap=season.start_date&&season.end_date?rows.some(x=>x.sensing_time_utc.slice(0,10)>=season.start_date&&x.sensing_time_utc.slice(0,10)<=season.end_date)?"OVERLAP":"OUTSIDE":"UNKNOWN";
       return {source:satellite.source,field_id:field,season_id:p.payload.season_id,program_fact_id:p.fact_id,boundary_version:satellite.boundary_version,boundary_sha256:satellite.boundary_sha256,receipt_sha256s:[...satellite.receipt_sha256s],rows,season_overlap:overlap,scientific_qualification:"NOT_ESTABLISHED",action_authority:false,
         ...(satellite.source_selection_sha256?{source_selection_sha256:satellite.source_selection_sha256}:{})};
     }catch{return null;}
   },
   readProductionScienceInputs:async(a,p,evidence,trace,mode,selection)=>{
       const reviewedProjection="independent.reviewed_sowing_projection",autoSowingShadow="independent.automatic_shadow.sowing.site";
       const hasReviewedPin=selection?.some(x=>x.role===reviewedProjection)===true;
       const autoRole=(role:string)=>(role===autoSowingShadow||role!=="sowing.site"||!hasReviewedPin)&&(role==="independent.field_boundary"||role==="independent.region_hint"||role==="independent.agricultural_region"||role==="independent.knowledge_catalog"||role.startsWith("independent.knowledge_source.")||[autoSowingShadow,"sowing.site","nitrogen.site","phosphorus_potassium.site"].includes(role));
       // Private bundle pins (including site and boundary) belong to the authorized reader.
       const replayAutomatic=mode==="REPLAY"&&!selection?.some(x=>x.role==="independent.source_bundle")&&selection?.some(x=>x.role==="independent.field_boundary");
       const baseSelection=replayAutomatic?(selection??[]).filter(x=>!autoRole(x.role)):selection;
       const base=await sources?.readProductionScienceInputs?.(a,p,evidence,trace,mode,baseSelection)??null;
       let automatic:any=null,geometryCheck:(()=>void)|undefined;
       const period=evidence&&typeof evidence==="object"?seasonByEvidence.get(evidence):undefined;
       if(mode==="REPLAY"){
         const captured=replayAutomatic?(selection??[]).filter(x=>autoRole(x.role)):[];
         if(captured.length){
           if(!period)throw new ProgramHoldV1(409,"PRODUCTION_SCIENCE_SOWING_SEASON_CHANGED");
           const autoPins=captured.map(x=>x.role===autoSowingShadow?{...x,role:"sowing.site"}:x);
           const v2=captured.some(x=>x.role==="independent.knowledge_catalog")||captured.some(x=>x.role==="independent.agricultural_region");
           try{automatic=v2
             ?replayGeoxProductionScienceSiteContextV2({scope:{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id},season_id:p.payload.season_id,crop_code:p.payload.crop_code,product_type:(evidence as any)?.product_type,evidence,selection:autoPins,season_start_date:period.start_date,season_end_date:period.end_date})
             :replayGeoxProductionScienceSiteContextV1({scope:{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id},season_id:p.payload.season_id,crop_code:p.payload.crop_code,product_type:(evidence as any)?.product_type,evidence,selection:autoPins});}catch{throw new ProgramHoldV1(409,"PRODUCTION_KNOWLEDGE_REPLAY_SELECTION_CHANGED");}
         }
       }else if(!base?.selection.some(x=>autoRole(x.role)&&!(x.role==="sowing.site"&&base.selection.some(p=>p.role===reviewedProjection)))){
         const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1],field=a.field_id;
         if(!token||!field)throw new ManagerAuthorityErrorV1(403,"PRODUCTION_SCIENCE_BOUNDARY_SCOPE_DENIED");
         const g=await authority.authorize(token,field,"READ_FIELD_GEOMETRY");
         geometryCheck=()=>{
           authority.assertCurrent(g,field,"READ_FIELD_GEOMETRY");
           if(g.actor_id!==a.actor_id||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.field_id!==field||g.mapping_version!==a.mapping_version||g.credential_ref!==a.credential_ref)
             throw new ManagerAuthorityErrorV1(403,"PRODUCTION_SCIENCE_BOUNDARY_SCOPE_DENIED");
         };
         geometryCheck();addCheck(geometryCheck);
         if(!period)throw new ProgramHoldV1(409,"PRODUCTION_SCIENCE_SOWING_SEASON_CHANGED");
         const boundaryRows=await c.query<{polygon_geojson_json:unknown;updated_ts_ms:unknown}>(
           `SELECT p.polygon_geojson_json,p.updated_ts_ms
              FROM public.field_index_v1 f
              LEFT JOIN public.field_polygon_v1 p
                ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id
             WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4
             LIMIT 1`,
           [a.tenant_id,a.project_id,a.group_id,field]);
         const row=boundaryRows.rows[0];
         if(row?.polygon_geojson_json&&row.updated_ts_ms!==null&&row.updated_ts_ms!==undefined){
           let geometry:any=row.polygon_geojson_json;
           if(typeof geometry==="string"){try{geometry=JSON.parse(geometry);}catch{throw new ProgramHoldV1(409,"PRODUCTION_SCIENCE_FIELD_BOUNDARY_INVALID");}}
           if(!validManagerPolygonV1(geometry))throw new ProgramHoldV1(409,"PRODUCTION_SCIENCE_FIELD_BOUNDARY_INVALID");
           const boundaryVersion=String(row.updated_ts_ms),geometrySha=sha256(JSON.stringify({type:geometry.type,coordinates:geometry.coordinates}));
           if(!/^\d+$/.test(boundaryVersion)||!/^[a-f0-9]{64}$/.test(geometrySha))throw new ProgramHoldV1(409,"PRODUCTION_SCIENCE_FIELD_BOUNDARY_INVALID");
           const scope={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:field};
           const boundarySha=digest({...scope,boundary_version:boundaryVersion,geometry_sha256:geometrySha});
           const boundary={...scope,boundary_version:boundaryVersion,boundary_sha256:boundarySha,geometry_sha256:geometrySha,geometry};
           let region_resolution;
           if(archiveEnabled){
             try{
               region_resolution=resolveGeoxArchiveAgriculturalRegionV1({field_geometry:geometry,boundary_sha256:boundarySha,bytes:isGeoxArchiveAgriculturalRegionPeriodV1(period.start_date,period.end_date)?await retainedArchiveBytes():undefined,acquired_at:archiveAcquiredAt,decision_cutoff:(evidence as any)?.decision_cutoff,season_start_date:period.start_date,season_end_date:period.end_date});
             }catch{throw new ProgramHoldV1(409,"CBS_ARCHIVE_REFERENCE_UNAVAILABLE");}
           }else{
             region_resolution=await resolveGeoxCurrentPublicAgriculturalRegionV1({field_geometry:geometry,boundary_sha256:boundarySha,season_start_date:period.start_date,season_end_date:period.end_date,loadEdition:publicEdition});
           }
           automatic=buildGeoxProductionScienceSiteContextV2({scope,season_id:p.payload.season_id,crop_code:p.payload.crop_code,product_type:(evidence as any)?.product_type,boundary:{...boundary,region_resolution},issued_at:(evidence as any)?.decision_cutoff,season_start_date:period.start_date,season_end_date:period.end_date});
         }
       }
       const inputs:any={...(base?.inputs??{})};
       const reviewedActive=base?.selection.some(x=>x.role===reviewedProjection)===true;
       for(const [key,value] of Object.entries(automatic?.inputs??{})){
         if(key==="sowing"&&reviewedActive)continue;
         inputs[key]={...(inputs[key]??{}),...(value as any)};
       }
       const mergedSelection=[...(base?.selection??[]),...(automatic?.selection??[]).map((x:{role:string;ref:string;sha256:string})=>
         reviewedActive&&x.role==="sowing.site"?{...x,role:autoSowingShadow}:x)];
       if(!base&&!automatic)return null;
       const assertCurrent=()=>{base?.assertCurrent?.();geometryCheck?.();};
       assertCurrent();addCheck(assertCurrent);
       const resolved={inputs,selection:mergedSelection,assertCurrent};
       const site=resolved.inputs.sowing?.site;
       if(mode!=="REPLAY"&&site&&(!period||site.season_id!==p.payload.season_id||site.season_start_date!==period.start_date||site.season_end_date!==period.end_date))
         throw new ProgramHoldV1(409,"PRODUCTION_SCIENCE_SOWING_SEASON_CHANGED");
       return resolved;
    },
readProductionEvidence:async(a,p,cutoff,selection,mode)=>{
     const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1],field=a.field_id;
     if(!token||!field)throw new ManagerAuthorityErrorV1(403,"PRODUCTION_EVIDENCE_SCOPE_DENIED");
     const grant=async(action:"READ_PRODUCTION_INPUTS"|"READ_HISTORICAL_PRODUCTION",season?:string)=>{
       const g=await authority.authorize(token,field,action);
       const check=()=>{
         authority.assertCurrent(g,field,action);
         if(g.actor_id!==a.actor_id||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.field_id!==field||g.mapping_version!==a.mapping_version||g.credential_ref!==a.credential_ref||
            (action==="READ_HISTORICAL_PRODUCTION"&&(!season||sources?.historicalProductionAllowed?.(g,season)!==true)))
           throw new ManagerAuthorityErrorV1(403,"PRODUCTION_EVIDENCE_SCOPE_DENIED");
       };
       check();addCheck(check);return {g,check,scope:{tenant_id:g.tenant_id,project_id:g.project_id,group_id:g.group_id,field_id:field}};
     };
     const sg=await grant("READ_PRODUCTION_INPUTS");
     const seasonal={scope:sg.scope,fact_id:selection.seasonal_fact_id,item:await readManagerSeasonProductionInputsV1(c,sg.g,p.payload.season_id)};
     sg.check();
     const historical:{scope:typeof sg.scope;fact_id:string;item:Awaited<ReturnType<typeof readHistoricalProductionV1>>}[]=[];
     for(const h of selection.historical){
       const hg=await grant("READ_HISTORICAL_PRODUCTION",h.season_id);
       historical.push({scope:hg.scope,fact_id:h.fact_id,item:await readHistoricalProductionV1(c,hg.g,h.season_id)});
       hg.check();
     }
     try{
       const result=projectGeoxProductionEvidenceV1({program:p,decision_cutoff:cutoff,mode,seasonal,historical});
       seasonByEvidence.set(result,{start_date:seasonal.item.season.start_date,end_date:seasonal.item.season.end_date});
       return result;
     }
     catch{throw new ProgramHoldV1(409,"PRODUCTION_EVIDENCE_VERSION_OR_SCOPE_INVALID");}
   }
   };
 };
 const workPorts=async(req:FastifyRequest,c:PoolClient,a:ManagerAuthorityV1,current:()=>void,addCheck:(check:()=>void)=>void)=>{
   const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
   if(!token||!a.field_id||Object.keys((req.query??{}) as object).length)throw new ProgramHoldV1(400,"WORK_REQUEST_INVALID");
   const field=a.field_id;
   const grants=await Promise.all([authority.authorize(token,field,"READ_FIELD_PROGRAM"),authority.authorize(token,field,"READ_DECISION_BASIS")]);
   for(const g of grants)if(g.actor_id!==a.actor_id||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.field_id!==field||g.mapping_version!==a.mapping_version)throw new ProgramHoldV1(409,"WORK_READ_AUTHORITY_MISMATCH");
   const checkGrants=()=>{authority.assertCurrent(grants[0],field,"READ_FIELD_PROGRAM");authority.assertCurrent(grants[1],field,"READ_DECISION_BASIS");if(grants.some(g=>g.credential_ref!==a.credential_ref))throw new ProgramHoldV1(409,"WORK_READ_AUTHORITY_MISMATCH");};
   checkGrants();addCheck(checkGrants);
   const check=()=>{current();};
   check();
   const cfg=sourceConfig(req,c,addCheck),sr=soilReader(req,c,a,addCheck);
   return {scope:{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:field,actor_id:a.actor_id},
     latestBasis:(program:string,fact:string)=>readLatestManagerProgramBasisV1(c,grants[1],program,fact,cfg,sr),
     ports:{
     exact:(program:string,fact:string)=>readExactManagerProgramV1(c,grants[0],program,fact),
     current:(program:string)=>readCurrentManagerProgramV1(c,grants[0],program),
     basis:(fact:string)=>readManagerDecisionTimeBasisV1(c,grants[1],fact,cfg,sr),
     assertCurrentMeasure:async(draft:{program_id:string;program_fact_id:string;basis_fact_id:string;season_id:string;declared_work_window?:{start_date:string;end_date:string};resource_anchor_field_id?:string;resource_source_fact_id?:string})=>{
       check();
       if(draft.resource_anchor_field_id!==undefined||draft.resource_source_fact_id!==undefined){
         if(!draft.resource_anchor_field_id||!draft.resource_source_fact_id)throw new SoilWorkHoldV1(409,"WORK_RESOURCE_SOURCE_REFERENCE_INVALID");
         const resourceSource=await readManagerPlanSharedResourcesV1(c,authority,token,a,draft.resource_anchor_field_id,addCheck);
         if(resourceSource.fact_id!==draft.resource_source_fact_id)throw new SoilWorkHoldV1(409,"WORK_RESOURCE_SOURCE_CHANGED");
       }
       const latest=await readLatestManagerProgramBasisV1(c,grants[1],draft.program_id,draft.program_fact_id,cfg,sr);
       if(latest?.fact_id!==draft.basis_fact_id)throw new SoilWorkHoldV1(409,"WORK_MEASURE_BASIS_CHANGED");
       const program=await readExactManagerProgramV1(c,grants[0],draft.program_id,draft.program_fact_id);
       await assertManagerProductionReferenceCurrentV1(grants[1],program,latest,cfg,sr,check);
       const period=(await listManagerProgramInputsV1(c,grants[0])).seasons.find(x=>x.season_id===draft.season_id);
       const w=draft.declared_work_window;
       if(!period||w&&(period.start_date&&w.start_date<period.start_date||period.end_date&&w.end_date>period.end_date))throw new SoilWorkHoldV1(409,"WORK_MEASURE_OUTSIDE_SEASON");
       check();
     },
     assertCurrentCandidate:async(draft:{program_id:string;program_fact_id:string;basis_fact_id:string})=>{
       check();
       const latest=await readLatestManagerProgramBasisV1(c,grants[1],draft.program_id,draft.program_fact_id,cfg,sr);
       if(latest?.fact_id!==draft.basis_fact_id)throw new SoilWorkHoldV1(409,"WORK_REFERENCE_CANDIDATE_BASIS_CHANGED");
       const report=managerSoilReportSelectionV1.safeParse({document_id:latest.basis.manager_soil_report?.document_id,revision:latest.basis.manager_soil_report?.revision,candidate_sha256:latest.basis.manager_soil_report?.candidate_sha256});
       if(!report.success)throw new SoilWorkHoldV1(409,"WORK_REFERENCE_CANDIDATE_REPORT_MISSING");
       await sr(report.data,true);check();
     },
     check,
   }};
 };

 // Narrow product surface; the two data owners must provide a trusted broker.
 // It may store comparison receipts only on explicit preview POST, never GET.
 if(farmSowing?.mode==="TEST_ONLY"&&authority.readFarmOperationSources){
  const farmPath=prefix+"/programs/:program_id/farm-sowing";
  const adoptionInput=z.object({comparison_id:id,request_id:id}).strict();
  const context=async(req:FastifyRequest,c:PoolClient,a:ManagerAuthorityV1,current:()=>void,addCheck:(check:()=>void)=>void)=>{
   const program_id=(req.params as {program_id:string}).program_id;
   const bearer=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
   if(!bearer||!a.field_id)throw new ProgramHoldV1(404,"NOT_FOUND");
   const program=await readCurrentManagerProgramV1(c,a,program_id);
   const season_id=program.payload.season_id,field=a.field_id;
   await farmSowing.assertWorkspaceCurrent({authorization:a,field,program_id});
   current();
   const assertWriteCurrent=async()=>{
    await farmSowing.assertWorkspaceCurrent({authorization:a,field,program_id});
    const fresh=await authority.authorize(bearer,field,"WRITE_FIELD_PROGRAM");
    const same=fresh.actor_id===a.actor_id&&fresh.credential_ref===a.credential_ref&&fresh.tenant_id===a.tenant_id&&
      fresh.project_id===a.project_id&&fresh.group_id===a.group_id&&fresh.mapping_version===a.mapping_version&&
      fresh.grant_source_ref.issuer===a.grant_source_ref.issuer&&fresh.grant_source_ref.id===a.grant_source_ref.id&&
      fresh.grant_source_ref.version===a.grant_source_ref.version;
    if(!same)throw new ManagerAuthorityErrorV1(403,"MANAGER_AUTHORITY_DENIED");
    authority.assertCurrent(fresh,field,"WRITE_FIELD_PROGRAM");current();
   };
   const readScientificSowing=async(target:{field:string;program_id:string;program_fact_id:string;season_id:string},lot_id:string):Promise<FarmSciencePinV1|null>=>{
    // A shared farm scope is never a grant to the other field's raw Basis.
    try{
     const land=await authority.authorize(bearer,target.field,"READ_FIELD_PROGRAM");
     if(land.actor_id!==a.actor_id||land.credential_ref!==a.credential_ref||land.tenant_id!==a.tenant_id||
        land.project_id!==a.project_id||land.group_id!==a.group_id)throw new ManagerAuthorityErrorV1(403,"MANAGER_AUTHORITY_DENIED");
     const w=await workPorts(req,c,land,current,addCheck);
     const latest=await w.latestBasis(target.program_id,target.program_fact_id);
     if(!latest)return null;
     const exact=await w.ports.exact(target.program_id,target.program_fact_id);
     if(exact.payload.season_id!==target.season_id)return null;
     const t=prepareSourceBoundMeasureV1(exact,latest,"SOWING");
     if(!t.binding.science_candidate_id||!t.binding.science_result_sha256||t.binding.seed?.lot_code!==lot_id||
        t.seed_requirement_seeds===undefined||!Number.isSafeInteger(t.seed_requirement_seeds)||t.seed_requirement_seeds<=0)return null;
     await w.ports.assertCurrentMeasure({program_id:target.program_id,program_fact_id:target.program_fact_id,basis_fact_id:latest.fact_id,season_id:target.season_id});
     // A fresh receipt timestamp or Basis ID alone does not create a new
     // decision. Preserve changes to the exact source versions and measures.
     const ref=t.binding.scientific_reference;
     const result=ref?.result as {source_parameters_sha256?:unknown;candidate_windows?:unknown;status?:unknown;sowing_readiness?:unknown;source?:{id?:unknown;version?:unknown;locator?:unknown;density_depth_url?:unknown};source_seed_rate_range_seeds_per_ha?:unknown;grain_option_range_seeds_per_ha?:unknown}|undefined;
     const pins=Array.isArray(ref?.source_selection)?ref.source_selection.map((x:{role:string;ref:string;sha256:string})=>[x.role,x.ref,x.sha256]).sort((l,r)=>l[0].localeCompare(r[0])):[];
     const seal=digest([target.field,target.season_id,target.program_fact_id,t.binding.science_candidate_id,lot_id,
      t.binding.seasonal_fact_id,t.binding.history_refs,t.binding.seed,t.binding.soil_report_confirmation_fact_id,
      pins,t.measure,t.seed_requirement_seeds,result?.source_parameters_sha256??null,result?.candidate_windows??null,result?.status??null,result?.sowing_readiness??null]);
     const explanation=sowingExplanationV1.safeParse({
      basis_fact_id:latest.fact_id,source_name:result?.source?.id,source_version:result?.source?.version,
      source_locator:result?.source?.locator??result?.source?.density_depth_url??null,
      source_range:result?.source_seed_rate_range_seeds_per_ha,planning_range:result?.grain_option_range_seeds_per_ha,
      scenario_rate:t.measure.kind==="SOWING"?t.measure.seed_rate_seeds_per_ha:null,area_ha:t.measure.area_ha,condition:result?.sowing_readiness,
     });
     if(!explanation.success||Math.ceil(explanation.data.scenario_rate*explanation.data.area_ha)!==t.seed_requirement_seeds)return null;
     return {ref:"sowing_science_"+seal,seeds:t.seed_requirement_seeds,basis_fact_id:latest.fact_id,
       science_candidate_id:t.binding.science_candidate_id,science_result_sha256:t.binding.science_result_sha256,explanation:explanation.data};
    }catch(e){
     if(e instanceof ManagerAuthorityErrorV1&&[401,403].includes(e.status)||e instanceof ProgramHoldV1||e instanceof SoilWorkHoldV1||
        e instanceof Error&&/^WORK_(?:SOURCE|SCIENCE|NO_APPLICABLE|REVIEWED)/.test(e.message))return null;
     throw e;
    }
   };
   return {c,authorization:a,bearer,field,program_id,program_fact_id:program.fact_id,season_id,assertWriteCurrent,readScientificSowing};
  };
  const shape=z.object({active_field_seeds:z.number().int().safe().nonnegative().nullable().optional(),
    stock_scope_status:z.enum(["VERIFIED","DIFFERENT_BATCH","INCOMPLETE"]).optional(),may_compare:z.boolean().optional(),
    known_subtotal_seeds:z.number().int().safe().nonnegative(),
    current_gap_seeds:z.number().int().safe().nonnegative().nullable(),stock_seeds:z.number().int().safe().nonnegative().nullable(),
    all_candidate_gap_seeds:z.number().int().safe().nonnegative().nullable(),only_this_field_gap_seeds:z.number().int().safe().nonnegative().nullable(),
    comparison_id:id.nullable(),display_valid_until_ms:z.number().int().safe().positive(),may_register_initial:z.boolean().optional(),may_save_candidate:z.boolean().optional(),already_adopted:z.boolean().optional(),scientific_seeds:z.number().int().safe().positive().nullable().optional(),science_explanation:sowingExplanationV1.nullable().optional(),candidate_source:z.enum(["SCIENCE","MANAGER_DECLARED"]).nullable().optional()}).strip();
  const safeView=(raw:unknown,allowComparison:boolean)=>{
   const view=shape.parse(raw),now=Date.now();
   if(view.display_valid_until_ms<=now)throw new ProgramHoldV1(409,"FARM_SOWING_REFRESH_REQUIRED");
   const complete=view.current_gap_seeds!==null&&view.stock_seeds!==null;
   return {...view,display_valid_until_ms:Math.min(view.display_valid_until_ms,now+10000),
     stock_seeds:complete?view.stock_seeds:null,current_gap_seeds:complete?view.current_gap_seeds:null,
     all_candidate_gap_seeds:complete?view.all_candidate_gap_seeds:null,only_this_field_gap_seeds:complete?view.only_this_field_gap_seeds:null,
     comparison_id:allowComparison&&complete&&view.only_this_field_gap_seeds!==null?view.comparison_id:null};
  };
  const visibleHistory=async(p:FarmSowingContextV1,current:()=>void,addCheck:(check:()=>void)=>void,stockReadable:boolean)=>{
   let basisReadable=false;
   try {
    const access=await authority.authorize(p.bearer,p.field,"READ_DECISION_BASIS");
    if(access.actor_id===p.authorization.actor_id&&access.credential_ref===p.authorization.credential_ref&&
       access.tenant_id===p.authorization.tenant_id&&access.project_id===p.authorization.project_id&&access.group_id===p.authorization.group_id){
     const check=()=>authority.assertCurrent(access,p.field,"READ_DECISION_BASIS");check();addCheck(check);basisReadable=true;
    }
   }catch(e){if(!(e instanceof ManagerAuthorityErrorV1&&[401,403].includes(e.status)))throw e;}
   return (await readSowingAdoptionHistoryV1(p.c,p.authorization,p.season_id,current))
    .filter(r=>r.program_id===p.program_id).map(({science_explanation,stock_basis,...r})=>({...r,
      ...(basisReadable&&science_explanation?{science_explanation}:{}),...(stockReadable&&stock_basis?{stock_basis}:{})}));
  };
  app.get(farmPath,(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   const p=await context(req,c,a,current,addCheck);
   const view=safeView(await farmSowing.readView(p),false);
   let farm_plan_gap:Awaited<ReturnType<FarmPlanGapReaderV1>>=null;
   if(readConfirmedFarmPlanGap)try{farm_plan_gap=await readConfirmedFarmPlanGap(c,a,p.bearer,p.program_id,p.program_fact_id);}
   catch(e){if(!(e instanceof ManagerAuthorityErrorV1||e instanceof ProgramHoldV1||e instanceof SowingAdoptionHoldV1||e instanceof Error&&e.message==="FARM_SETUP_FACT_CHAIN_CONFLICT"))throw e;}
   if(farm_plan_gap){
    const expires=farm_plan_gap.valid_until_ms;
    addCheck(()=>{if(expires<=Date.now())throw new ProgramHoldV1(409,"FARM_SOWING_REFRESH_REQUIRED");});
   }
   const history=await visibleHistory(p,current,addCheck,view.stock_seeds!==null);
   await farmSowing.assertWorkspaceCurrent(p);current();
   return {view:farm_plan_gap?{...view,farm_plan_gap}:view,history};
  }));
  if(farmSowing.revalidateComparison)app.get(farmPath+"/preview/:comparison_id",(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   const p=await context(req,c,a,current,addCheck), comparison_id=(req.params as {comparison_id:string}).comparison_id;
   const snapshot=await farmSowing.revalidateComparison!(p,comparison_id);
   if(!snapshot)throw new ProgramHoldV1(409,"FARM_SOWING_COMPARISON_CHANGED");
   const view=safeView(snapshot,true);
   const history=await visibleHistory(p,current,addCheck,view.stock_seeds!==null);
   await farmSowing.assertWorkspaceCurrent(p);current();
   return {view,history};
  }));
  app.post(farmPath+"/preview",{bodyLimit:256},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   z.object({}).strict().parse(req.body);
   const p=await context(req,c,a,current,addCheck);
   await p.assertWriteCurrent();
   const view=safeView(await farmSowing.prepareComparison(p),true);
   await p.assertWriteCurrent();
   return {view};
  }));

  if(farmSowing.saveCandidate)app.post(farmPath+"/candidate",{bodyLimit:512},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   const b=z.object({required_seeds:z.number().int().safe().positive()}).strict().parse(req.body);
   const p=await context(req,c,a,current,addCheck);await p.assertWriteCurrent();
   const out=await farmSowing.saveCandidate!(p,b.required_seeds);await p.assertWriteCurrent();return out;
  }));
  if(farmSowing.resolveInitial)app.post(farmPath+"/initial",{bodyLimit:512},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   const b=z.union([z.object({required_seeds:z.number().int().safe().positive(),request_id:id}).strict(),
    z.object({source:z.literal("SCIENCE"),request_id:id}).strict()]).parse(req.body);
   const quantity="source" in b?b.source:b.required_seeds;
   const p=await context(req,c,a,current,addCheck);
   const first=await farmSowing.resolveInitial!(p,b.request_id,quantity);
   if(!first||first.expected_previous_fact_id!==null)throw new ProgramHoldV1(409,"FARM_SOWING_REFRESH_REQUIRED");
   try{return await recordSowingAdoptionV1(c,a,{request_id:b.request_id,comparison_id:first.id,program_id:p.program_id,season_id:p.season_id},{
    assertWriteCurrent:p.assertWriteCurrent,
    loadAndRecheckComparison:async comparison=>{const row=await farmSowing.resolveInitial!(p,b.request_id,quantity);
     return row?.id===comparison&&row.program_fact_id===p.program_fact_id?row:null;}
   });}catch(e){if(e instanceof Error&&e.message.startsWith("SOWING_ADOPTION_"))throw new ProgramHoldV1(409,e.message);throw e;}
  }));

  app.post(farmPath,{bodyLimit:2048},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   const input=adoptionInput.parse(req.body);
   const p=await context(req,c,a,current,addCheck);
   try{
    return await recordSowingAdoptionV1(c,a,{...input,season_id:p.season_id,program_id:p.program_id},{
     assertWriteCurrent:p.assertWriteCurrent,
     loadAndRecheckComparison:async comparison=>{const x=await farmSowing.loadAndRecheckComparison(p,comparison);
      return x?.program_fact_id===p.program_fact_id?x:null;}
    });
   }catch(e){if(e instanceof Error&&e.message.startsWith("SOWING_ADOPTION_"))throw new ProgramHoldV1(409,e.message);throw e;}
  }));
 }

 const additionalSowingContext=async(c:PoolClient,a:ManagerAuthorityV1,programId:string,lock:boolean)=>{
  if(!a.field_id||!additionalDraft?.field(a.field_id)||!additionalDraft.readSowingBatch)
    throw new ManagerAuthorityErrorV1(403,"ADDITIONAL_SOWING_CONFIRMATION_NOT_CURRENT");
  if(lock)additionalDraft.assertWriteCurrent(a);
  const batch=await additionalDraft.readSowingBatch(c,a,lock);
  if(!batch||batch.valid_until_ms<=Date.now())throw new ManagerAuthorityErrorV1(403,"ADDITIONAL_SOWING_CONFIRMATION_NOT_CURRENT");
  const {programs,seasons}=await listManagerProgramInputsV1(c,a);
  const open=programs.filter(p=>seasons.some(s=>s.season_id===p.payload.season_id&&["PLANNED","ACTIVE"].includes(s.status)));
  if(open.length!==1||open[0].payload.program_id!==programId||open[0].payload.status!=="DRAFT"||open[0].payload.crop_code!=="CORN")
    throw new ProgramHoldV1(409,"ADDITIONAL_SOWING_REQUIRES_ONE_OPEN_CORN_PLAN");
  const program=open[0],season=await managerOperatingSeasonReaderV1(c)({
   tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,season_id:program.payload.season_id
  });
  if(!season||season.crop!=="CORN"||!["PLANNED","ACTIVE"].includes(season.status))
    throw new ProgramHoldV1(409,"ADDITIONAL_SOWING_REQUIRES_ONE_OPEN_CORN_PLAN");
  return {batch,program,season};
 };
 const seedConfirmPath=prefix+"/programs/:program_id/sowing-demand";
 const nativeSowingHold=(e:unknown):never=>{if(e instanceof SowingAdoptionHoldV1)throw new ProgramHoldV1(409,e.message);throw e;};
 app.get(seedConfirmPath,(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
  const programId=(req.params as {program_id:string}).program_id;
  const x=await additionalSowingContext(c,a,programId,false);
  const active=await readLatestSowingConfirmationV1(c,a,x.season.season_id).catch(nativeSowingHold);
  const live=await additionalDraft!.readSowingBatch!(c,a,false);
  if(!live||digest(live)!==digest(x.batch))throw new ManagerAuthorityErrorV1(403,"ADDITIONAL_SOWING_CONFIRMATION_NOT_CURRENT");
  addCheck(()=>{if(x.batch.valid_until_ms<=Date.now())throw new ManagerAuthorityErrorV1(403,"ADDITIONAL_SOWING_CONFIRMATION_NOT_CURRENT");});
  current();
  const matches=active?.program_fact_id===x.program.fact_id&&active?.warehouse_id===x.batch.warehouse_id&&active?.lot_id===x.batch.lot_id;
  return {program_fact_id:x.program.fact_id,stock_revision:x.batch.stock_ref.version,warehouse_id:x.batch.warehouse_id,lot_id:x.batch.lot_id,
   expected_confirmation_fact_id:active?.fact_id??null,required_seeds:matches?active.required_seeds:null,valid_until_ms:x.batch.valid_until_ms};
 }));
 app.post(seedConfirmPath,{bodyLimit:1024},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
  const b=z.object({expected_program_fact_id:id,expected_confirmation_fact_id:id.nullable(),stock_revision:id,
   required_seeds:z.number().int().safe().positive(),request_id:id}).strict().parse(req.body);
  const programId=(req.params as {program_id:string}).program_id;
  const x=await additionalSowingContext(c,a,programId,true);
  if(x.program.fact_id!==b.expected_program_fact_id||x.batch.stock_ref.version!==b.stock_revision)
    throw new ProgramHoldV1(409,"ADDITIONAL_SOWING_REFRESH_REQUIRED");
  const approval=()=>{additionalDraft!.assertWriteCurrent(a);
   if(x.batch.valid_until_ms<=Date.now())throw new ManagerAuthorityErrorV1(403,"ADDITIONAL_SOWING_CONFIRMATION_NOT_CURRENT");};
  addCheck(approval);
  const compareId="third_sowing_"+digest([a.field_id,a.actor_id,programId,b,x.batch.stock_ref,x.batch.source_ref]);
  const declarationId="third_demand_"+digest([a.tenant_id,a.project_id,a.group_id,a.field_id,programId,x.program.fact_id,x.batch.warehouse_id,x.batch.lot_id,b.required_seeds]);
  const check=async()=>{
   current();
   const live=await additionalSowingContext(c,a,programId,false);
   if(digest([live.batch,live.program.fact_id,live.season])!==digest([x.batch,x.program.fact_id,x.season]))
    throw new ProgramHoldV1(409,"ADDITIONAL_SOWING_REFRESH_REQUIRED");
  };
  try{return await recordSowingAdoptionV1(c,a,{request_id:b.request_id,season_id:x.season.season_id,program_id:programId,comparison_id:compareId},{
   assertWriteCurrent:check,
   async loadAndRecheckComparison(comparisonId){
    if(comparisonId!==compareId)return null;
    await check();
    return {tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:x.season.field_id,actor_id:a.actor_id,
     season_id:x.season.season_id,program_id:programId,program_fact_id:x.program.fact_id,id:compareId,work_fact_id:declarationId,
     expected_previous_fact_id:b.expected_confirmation_fact_id,scope_ref:x.batch.source_ref,
     season_scope_ref:{issuer:"urn:geox:local:operating-season",id:x.season.season_id,version:x.season.version},stock_ref:x.batch.stock_ref,
     warehouse_id:x.batch.warehouse_id,lot_id:x.batch.lot_id,required_seeds:b.required_seeds};
   }
  });}catch(e){return nativeSowingHold(e);}
 }));

 const historical=(req:FastifyRequest,a:ManagerAuthorityV1,current:()=>void,addCheck:(check:()=>void)=>void)=>{
   const season=(req.params as {season_id:string}).season_id;
   const check=()=>{if(sources?.historicalProductionAllowed?.(a,season)!==true)throw new ManagerAuthorityErrorV1(403,"HISTORICAL_PRODUCTION_SCOPE_DENIED");};
   current();check();addCheck(check);return season;
 };
 // Ordinary independent TEST_ONLY customers use the same exact Program
 // permissions, not the setup-only two-field resource registry.
 if(farmSetupAnchor||standaloneCustomerOperating){
 app.get(prefix+"/programs/:program_id/operating-records",(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",async(c,a,_current,addCheck)=>{
  if(Object.keys((req.query??{}) as object).length)throw new ProgramHoldV1(400,"QUERY_INVALID");
  const view=await readSeasonOperatingV1(c,a,(req.params as {program_id:string}).program_id);
  if(!additionalDraft?.field(a.field_id))return view;
  let write_available=false;
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
  if(token&&additionalDraft.assertOperatingWriteCurrent)try{
   const g=await authority.authorize(token,a.field_id,"WRITE_FIELD_PROGRAM");
   if(g.actor_id===a.actor_id&&g.credential_ref===a.credential_ref&&g.tenant_id===a.tenant_id&&g.project_id===a.project_id&&g.group_id===a.group_id&&g.field_id===a.field_id&&g.mapping_version===a.mapping_version){
    const guard=()=>{authority.assertCurrent(g,a.field_id,"WRITE_FIELD_PROGRAM");additionalDraft.assertOperatingWriteCurrent!(g);};
    guard();addCheck(guard);write_available=true;
   }
  }catch(e){if(!(e instanceof ManagerAuthorityErrorV1&&e.status===403))throw e;}
  return {...view,write_available};
 }));
 app.post(prefix+"/programs/:program_id/operating-records",{bodyLimit:40000},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",(c,a,check,addCheck)=>{
  if(additionalDraft?.field(a.field_id)){
   if(!additionalDraft.assertOperatingWriteCurrent)throw new ManagerAuthorityErrorV1(403,"ADDITIONAL_FIELD_OPERATING_READ_ONLY");
   const guard=()=>additionalDraft.assertOperatingWriteCurrent!(a);guard();addCheck(guard);
  }
  return saveSeasonOperatingV1(c,a,(req.params as {program_id:string}).program_id,req.body,check);
 }));
 // Cross-field cost split: independently authorize READ and WRITE for every
 // exact selected field, preserve the additional operating-write gate, and
 // commit the whole original-line declaration in one existing transaction.
 app.post(prefix+"/programs/:program_id/operating-allocations",{bodyLimit:10000},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",async(c,a,check,addCheck)=>{
  const x=costAllocationInputV1.parse(req.body),program=(req.params as {program_id:string}).program_id;
  if(!x.parts.some(p=>p.field_id===a.field_id&&p.program_id===program))throw new ProgramHoldV1(400,"ALLOCATION_SCOPE_MISMATCH");
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
  if(!token)throw new ManagerAuthorityErrorV1(403,"ALLOCATION_SCOPE_DENIED");
  const grants=new Map<string,ManagerAuthorityV1>();
  for(const part of x.parts){
   for(const action of ["READ_FIELD_PROGRAM","WRITE_FIELD_PROGRAM"] as const){
    const g=await authority.authorize(token,part.field_id,action);
    const guard=()=>{
     if(g.actor_id!==a.actor_id||g.credential_ref!==a.credential_ref||g.mapping_version!==a.mapping_version||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.field_id!==part.field_id||g.action!==action)
      throw new ManagerAuthorityErrorV1(403,"ALLOCATION_SCOPE_DENIED");
     authority.assertCurrent(g,part.field_id,action);
     if(action==="WRITE_FIELD_PROGRAM"&&additionalDraft?.field(g.field_id)){
      if(!additionalDraft.assertOperatingWriteCurrent)throw new ManagerAuthorityErrorV1(403,"ADDITIONAL_FIELD_OPERATING_READ_ONLY");
      additionalDraft.assertOperatingWriteCurrent(g);
     }
    };
    guard();addCheck(guard);if(action==="WRITE_FIELD_PROGRAM")grants.set(part.field_id,g);
   }
  }
  check();return saveOperatingAllocationV1(c,a,x,grants,check);
 }));
 }
 app.get(prefix+"/historical-production/:season_id",(req,reply)=>run(req,reply,"READ_HISTORICAL_PRODUCTION",(c,a,current,addCheck)=>readHistoricalProductionV1(c,a,historical(req,a,current,addCheck))));
 app.post(prefix+"/historical-production/:season_id/close",{bodyLimit:2048},(req,reply)=>run(req,reply,"CLOSE_PRODUCTION_SEASON",async(c,a,current,addCheck)=>{
   const season=historical(req,a,current,addCheck),token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
   if(!token||!a.field_id)throw new ManagerAuthorityErrorV1(403,"SEASON_CLOSE_SCOPE_DENIED");
   const g=await authority.authorize(token,a.field_id,"READ_FIELD_PROGRAM");
   const h=await authority.authorize(token,a.field_id,"READ_HISTORICAL_PRODUCTION");
   const check=()=>{for(const x of [g,h]){
     authority.assertCurrent(x,a.field_id,x.action);
     if(x.actor_id!==a.actor_id||x.credential_ref!==a.credential_ref||x.mapping_version!==a.mapping_version||x.field_id!==a.field_id||x.group_id!==a.group_id||x.project_id!==a.project_id||x.tenant_id!==a.tenant_id)throw new ManagerAuthorityErrorV1(403,"SEASON_CLOSE_SCOPE_DENIED");
    }
    if(sources?.historicalProductionAllowed?.(h,season)!==true)throw new ManagerAuthorityErrorV1(403,"SEASON_CLOSE_SCOPE_DENIED");
   };
   check();addCheck(check);return closeManagerSeasonForRecordsV1(c,a,season,req.body,current);
 }));
 app.get(prefix+"/historical-production/:season_id/operating-summary",(req,reply)=>run(req,reply,"READ_HISTORICAL_PRODUCTION",async(c,a,current,addCheck)=>{
   const season=historical(req,a,current,addCheck);
   const v=await readHistoricalProductionV1(c,a,season),record=v.current?.record.operating;
   return {field_id:v.field_id,season_id:v.season.season_id,fact_id:record?v.current?.fact_id:null,
    program_id:record?.program_id??null,program_fact_id:record?.program_fact_id??null,years:v.current?.operating_years??[],
    semantics:"RECORDED_LINES_ONLY_NOT_NET_PROFIT",action_authority:false};
 }));
 app.post(prefix+"/historical-production/:season_id",{bodyLimit:100000},(req,reply)=>run(req,reply,"WRITE_HISTORICAL_PRODUCTION",async(c,a,current,addCheck)=>{
   const season=historical(req,a,current,addCheck),token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
   if(!token||!a.field_id)throw new ManagerAuthorityErrorV1(403,"HISTORICAL_PRODUCTION_SCOPE_DENIED");
   const g=await authority.authorize(token,a.field_id,"READ_HISTORICAL_PRODUCTION");
   const check=()=>{authority.assertCurrent(g,a.field_id,"READ_HISTORICAL_PRODUCTION");if(g.actor_id!==a.actor_id||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.field_id!==a.field_id||g.mapping_version!==a.mapping_version||sources?.historicalProductionAllowed?.(g,season)!==true)throw new ManagerAuthorityErrorV1(403,"HISTORICAL_PRODUCTION_SCOPE_DENIED");};
   check();addCheck(check);return saveHistoricalProductionV1(c,a,season,req.body,current);
 }));
 app.post(prefix+"/programs/:program_id/soil-work",{bodyLimit:4096},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   const w=await workPorts(req,c,a,current,addCheck);
   return savePreseasonSoilWorkV1(c,w.scope,(req.params as any).program_id,req.body,w.ports);
 }));
 app.get(prefix+"/programs/:program_id/soil-work",(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   const w=await workPorts(req,c,a,current,addCheck);
   return readPreseasonSoilWorkV1(c,w.scope,(req.params as any).program_id,w.ports);
 }));
 // Shared Program/Basis note store; legacy soil routes remain soil-only.
 const assertMeasureWrite=(a:ManagerAuthorityV1,addCheck:(check:()=>void)=>void)=>{
  if(additionalDraft?.field(a.field_id)){
   if(!additionalDraft.assertMeasureWriteCurrent)throw new ManagerAuthorityErrorV1(403,"ADDITIONAL_FIELD_MEASURE_READ_ONLY");
   const guard=()=>additionalDraft.assertMeasureWriteCurrent!(a);guard();addCheck(guard);
  }
 };
 const canMeasureWrite=async(token:string,a:ManagerAuthorityV1,addCheck:(check:()=>void)=>void)=>{
  if(!additionalDraft?.field(a.field_id))return true;
  try{
   const g=await authority.authorize(token,a.field_id!,"WRITE_FIELD_PROGRAM");
   if(g.actor_id!==a.actor_id||g.credential_ref!==a.credential_ref||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.field_id!==a.field_id||g.mapping_version!==a.mapping_version)return false;
   const check=()=>authority.assertCurrent(g,a.field_id!,"WRITE_FIELD_PROGRAM");
   check();assertMeasureWrite(g,addCheck);addCheck(check);return true;
  }catch(e){if(!(e instanceof ManagerAuthorityErrorV1&&e.status===403))throw e;return false;}
 };
 app.post(prefix+"/programs/:program_id/production-measures",{bodyLimit:4096},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   assertMeasureWrite(a,addCheck);
   const w=await workPorts(req,c,a,current,addCheck);
   return savePreseasonSoilWorkV1(c,w.scope,(req.params as any).program_id,req.body,w.ports,"PRODUCTION");
 }));
 app.get(prefix+"/programs/:program_id/production-measures",(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   const w=await workPorts(req,c,a,current,addCheck);
   return readPreseasonSoilWorkV1(c,w.scope,(req.params as any).program_id,w.ports,"PRODUCTION");
 }));
 const reviewPath=prefix+"/programs/:program_id/production-measures/:work_id/review";
 const measureReview=async(req:FastifyRequest,c:PoolClient,a:ManagerAuthorityV1,current:()=>void,addCheck:(check:()=>void)=>void,write:boolean)=>{
   if(write)assertMeasureWrite(a,addCheck);
   const {program_id,work_id}=req.params as {program_id:string;work_id:string};
   const w=await workPorts(req,c,a,current,addCheck),field=w.scope.field_id;
   const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))![1];
   const inspect=await authority.authorize(token,field,"READ_FIELD_WORK_RECORD");
   const checkInspection=()=>{authority.assertCurrent(inspect,field,"READ_FIELD_WORK_RECORD");
    if(inspect.actor_id!==a.actor_id||inspect.credential_ref!==a.credential_ref||inspect.mapping_version!==a.mapping_version||
       inspect.tenant_id!==a.tenant_id||inspect.project_id!==a.project_id||inspect.group_id!==a.group_id)
      throw new ManagerAuthorityErrorV1(403,"MEASURE_REVIEW_INSPECTION_SCOPE_DENIED");
   };
   checkInspection();addCheck(checkInspection);
   const hold=(code:string):never=>{throw new SoilWorkHoldV1(409,code);};
   if(write){
    const lock=await c.query("SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE",
     [a.tenant_id,a.project_id,a.group_id,field]);
    if(lock.rows.length!==1)throw new SoilWorkHoldV1(404,"NOT_FOUND");
   }
   const works=await readPreseasonSoilWorkV1(c,w.scope,program_id,w.ports,"PRODUCTION");
   const work=works.find(x=>x.fact_id===work_id);
   if(!work?.draft.production_measure)throw new SoilWorkHoldV1(404,"NOT_FOUND");
   const program=await w.ports.current(program_id);
   const period=(await listManagerProgramInputsV1(c,a)).seasons.find(x=>x.season_id===work.draft.season_id);
   const inSeason=(day:string)=>!!period?.start_date&&!!period?.end_date&&period.start_date<=day&&day<=period.end_date;
   let canWrite=write;
   if(!write)try{
    const g=await authority.authorize(token,field,"WRITE_FIELD_PROGRAM");
    canWrite=g.actor_id===a.actor_id&&g.credential_ref===a.credential_ref&&g.mapping_version===a.mapping_version&&
      g.tenant_id===a.tenant_id&&g.project_id===a.project_id&&g.group_id===a.group_id;
    if(canWrite){authority.assertCurrent(g,field,"WRITE_FIELD_PROGRAM");canWrite=await canMeasureWrite(token,a,addCheck);}
   }catch(e){if(!(e instanceof ManagerAuthorityErrorV1&&e.status===403))throw e;canWrite=false;}
   const manualOrigin=work.draft.autonomous_creation?.manual_request?work.draft.autonomous_creation:null;
   const manualCurrent=()=>!!manualOrigin&&manualOrigin.manual_request!.valid_until_ms>Date.now()&&sources?.manualWorkRequestCurrent?.(a,program,work_id,manualOrigin)===true;
   const workerAssignment=manualOrigin?.manual_request?.release&&work.draft.production_measure.kind==="SOWING"?
     await readBoundWorkerAssignmentStatusV1(c,{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:field,season_id:work.draft.season_id,program_id,program_fact_id:work.draft.program_fact_id},work):null;
   const editable=canWrite&&!workerAssignment&&(!work.draft.autonomous_creation||manualCurrent())&&program.fact_id===work.draft.program_fact_id&&program.payload.status==="DRAFT"&&
     !!period&&["PLANNED","ACTIVE"].includes(period.status);
   const all=await listMeasureReviewsV1(c,w.scope,program_id),present=all.get(work_id),events=present?.events??[];
   const edited=await recordProductionMeasureFeedbackV1(c,w.scope,program_id,work_id,undefined,w.ports,false,works);
   const choices=await readCurrentCompletedInspectionsV1(c,inspect),selectable=choices.filter(x=>inSeason(x.actual_on));
   const businessDraft=(d:typeof work.draft)=>digest([d.program_fact_id,d.basis_fact_id,d.production_measure,d.declared_work_window??null,
    d.responsible_party??null,d.declared_resource_need??null,d.resource_anchor_field_id??null,d.resource_source_fact_id??null]);
   const currentSuccessors=works.filter(x=>!x.draft.autonomous_creation&&x.draft.production_measure?.kind===work.draft.production_measure?.kind&&
     businessDraft(x.draft)!==businessDraft(work.draft)&&
    x.draft.program_fact_id===program.fact_id&&x.draft.season_id===work.draft.season_id&&Date.parse(x.created_at)>Date.parse(work.created_at)&&
    !all.get(x.fact_id)?.events.length&&![...all.values()].some(r=>r.events.some(e=>e.input.action==="REVISE"&&e.input.successor_id===x.fact_id)));
   const state=present?.state??{status:"OPEN" as const,last_id:null,pause_id:null,recheck_id:null,observation_on:null};
   const view=()=>({program_id,program_fact_id:work.draft.program_fact_id,season_id:work.draft.season_id,work_id,editable:editable&&!edited,
    events,state,...(workerAssignment?{worker_assignment_status:workerAssignment}:{}),inspections:selectable,recheck_inspections:selectableRecheckInspectionsV1(state,events,selectable),
    successors:manualOrigin?[]:currentSuccessors.map(x=>({id:x.fact_id,date:x.draft.declared_work_window?.start_date??null})),...(manualOrigin?{manual_request:manualOrigin.manual_request,manual_request_window:manualOrigin.conditional_window,manual_request_resource_ref:manualOrigin.resource_source_ref,feedback_semantics:'MANAGER_DECLARATION_NOT_EXECUTION_ACCEPTANCE',allowed_actions:['OBSERVE','CANCEL','COMPLETE'],actual_consumption:null,actual_operating_result:null}:{}),action_authority:false});
   const check=async()=>{
    current();
    if(write&&manualOrigin&&!manualCurrent())hold('MANUAL_REQUEST_FEEDBACK_PERMISSION_NOT_CURRENT');
    const fresh=await authority.authorize(token,field,"READ_FIELD_WORK_RECORD");
    if(fresh.credential_ref!==inspect.credential_ref||fresh.actor_id!==inspect.actor_id||fresh.mapping_version!==inspect.mapping_version||
       fresh.field_id!==inspect.field_id||fresh.tenant_id!==inspect.tenant_id||fresh.project_id!==inspect.project_id||fresh.group_id!==inspect.group_id||
       digest(fresh.grant_source_ref)!==digest(inspect.grant_source_ref))throw new ManagerAuthorityErrorV1(403,"MEASURE_REVIEW_INSPECTION_SCOPE_CHANGED");
    authority.assertCurrent(fresh,field,"READ_FIELD_WORK_RECORD");current();
   };
   if(!write){await check();return view();}
   if(workerAssignment)hold("MANUAL_REQUEST_WORKER_FEEDBACK_OWNS_RESULT");
   if(!editable||edited)hold("MEASURE_REVIEW_NOT_CURRENT");
   const input=reviewInputV1.parse(req.body);
   if(!validManualRequestFeedbackV1(manualOrigin??undefined,input,Date.now()))hold('MANUAL_REQUEST_FEEDBACK_INVALID');
   if(manualOrigin)addCheck(()=>{if(!manualCurrent())hold('MANUAL_REQUEST_FEEDBACK_PERMISSION_NOT_CURRENT');});
   const reference={work_id,season_id:work.draft.season_id,program_fact_id:work.draft.program_fact_id,basis_fact_id:work.draft.basis_fact_id};
   if(events.some(e=>e.input.request_id===input.request_id))
    return saveMeasureReviewV1(c,w.scope,program_id,reference,input,events,null,check);
   const linked=(id:string):ReviewInspectionV1=>{
    const x=selectable.find(x=>x.id===id);
    if(!x)return hold("MEASURE_REVIEW_INSPECTION_NOT_CURRENT");
    return {id:x.id,actual_on:x.actual_on,recorded_at:x.recorded_at};
   };
   let evidence:ReviewInspectionV1|null=null;
   if(input.action==="OBSERVE"||input.action==="COMPLETE"){
    if(!inSeason(input.actual_on))hold("MEASURE_REVIEW_OUTSIDE_SEASON");
    if(input.action==="OBSERVE"&&input.inspection_id)evidence=linked(input.inspection_id);
   }
   if(input.action==="RECHECK")evidence=linked(input.inspection_id);
   if(input.action==="RESUME"||input.action==="REVISE"&&(input.recheck_id||input.pause_id)){
    const checked=events.find(e=>e.id===input.recheck_id&&e.input.action==="RECHECK"&&e.input.pause_id===input.pause_id);
    if(!checked?.inspection)return hold("MEASURE_RECHECK_REQUIRED");
    evidence=linked(checked.inspection.id);
    if(input.action==="RESUME")await w.ports.assertCurrentMeasure!(work.draft);
   }
   if(input.action==="KEEP")await w.ports.assertCurrentMeasure!(work.draft);
   if(input.action==="REVISE"){
    const successor=currentSuccessors.find(x=>x.fact_id===input.successor_id);
    if(!successor)return hold("MEASURE_REVIEW_SUCCESSOR_INVALID");
    await w.ports.assertCurrentMeasure!(successor.draft);
   }
   return saveMeasureReviewV1(c,w.scope,program_id,reference,input,events,evidence,check);
 };
 app.get(reviewPath,(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",(c,a,current,addCheck)=>measureReview(req,c,a,current,addCheck,false)));
 app.post(reviewPath,{bodyLimit:4096},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",(c,a,current,addCheck)=>measureReview(req,c,a,current,addCheck,true)));
 const measureFeedback=async(req:FastifyRequest,c:PoolClient,a:ManagerAuthorityV1,current:()=>void,addCheck:(check:()=>void)=>void,write:boolean)=>{
   if(write)assertMeasureWrite(a,addCheck);
   const w=await workPorts(req,c,a,current,addCheck),p=req.params as {program_id:string;work_id:string};
   if(write){
    await c.query("SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE",
      [a.tenant_id,a.project_id,a.group_id,w.scope.field_id]);
    if((await listMeasureReviewsV1(c,w.scope,p.program_id)).has(p.work_id))throw new SoilWorkHoldV1(409,"MEASURE_REVIEW_USE_LINKED_WORKFLOW");
   }
   return recordProductionMeasureFeedbackV1(c,w.scope,p.program_id,p.work_id,req.body,w.ports,write);
 };
 app.post(prefix+"/programs/:program_id/production-measures/:work_id/feedback",{bodyLimit:4096},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",(c,a,current,addCheck)=>measureFeedback(req,c,a,current,addCheck,true)));
 app.get(prefix+"/programs/:program_id/production-measures/:work_id/feedback",(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",(c,a,current,addCheck)=>measureFeedback(req,c,a,current,addCheck,false)));
 const soilFeedback=async(req:FastifyRequest,c:PoolClient,a:ManagerAuthorityV1,current:()=>void,addCheck:(check:()=>void)=>void,write:boolean)=>{
   const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
   if(!token||!a.field_id||Object.keys((req.query??{}) as object).length)throw new ProgramHoldV1(400,"WORK_REQUEST_INVALID");
   const field=a.field_id;
   const actions=["READ_FIELD_PROGRAM","READ_DECISION_BASIS","READ_SOIL_DOCUMENT"] as const;
   const grants=await Promise.all(actions.map(action=>authority.authorize(token,field,action)));
   for(const g of grants)if(g.actor_id!==a.actor_id||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.field_id!==field||g.mapping_version!==a.mapping_version)throw new ProgramHoldV1(409,"WORK_READ_AUTHORITY_MISMATCH");
   const checkGrants=()=>grants.forEach((g,i)=>authority.assertCurrent(g,field,actions[i]));checkGrants();addCheck(checkGrants);
   const check=()=>{current();};
   const p=req.params as {program_id:string;work_id:string};
   return recordPreseasonSoilFeedbackV1(c,{program:grants[0],basis:grants[1],soil:grants[2],check},p.program_id,p.work_id,req.body,sourceConfig(req,c,addCheck),write);
 };
 app.post(prefix+"/programs/:program_id/soil-work/:work_id/feedback",{bodyLimit:4096},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",(c,a,current,addCheck)=>soilFeedback(req,c,a,current,addCheck,true)));
 app.get(prefix+"/programs/:program_id/soil-work/:work_id/feedback",(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",(c,a,current,addCheck)=>soilFeedback(req,c,a,current,addCheck,false)));
 // Both normal creation and exact intent binding use the same existing season,
 // authorization and additional-field policy path.
 const saveProgram=async(req:FastifyRequest,c:PoolClient,a:ManagerAuthorityV1,current:()=>void,addCheck:(check:()=>void)=>void,input:z.infer<typeof managerProgramCreateV1>,binding?:Awaited<ReturnType<typeof prepareManagerProgramIntentBindV1>>["binding"])=>{
   const checkIntake=input.active_season_intake?()=>{
     if(activeIntakeAllowed?.(a)!==true)throw new ProgramHoldV1(404,"ACTIVE_SEASON_INTAKE_NOT_ADMITTED");
   }:undefined;
   checkIntake?.();if(checkIntake)addCheck(checkIntake);
   if(additionalDraft?.field(a.field_id)){
     const guard=()=>additionalDraft.assertWriteCurrent(a);guard();addCheck(guard);
     if(!input.create_planned_season&&!checkIntake)return createManagerProgramV1(c,a,input,current,undefined,undefined,undefined,undefined,true,false,undefined,binding);
     const next=input.create_planned_season&&!checkIntake?await nextSeasonAuthority(req,a):null;
     if(next){addCheck(next.check);return createManagerProgramV1(c,a,input,current,undefined,next.check,next.grant.grant_source_ref,undefined,true,false,next.prior,binding);}
     if(!additionalDraft.assertFirstSeasonCurrent)throw new ProgramHoldV1(409,"ADDITIONAL_FIELD_OPEN_SEASON_REQUIRED");
     const season=await firstSeasonAuthority(req,a);addCheck(season.check);
     return createManagerProgramV1(c,a,input,current,undefined,season.check,season.grant.grant_source_ref,checkIntake,true,true,undefined,binding);
   }
   if(!input.crop_review_id&&!input.create_planned_season&&!checkIntake)return createManagerProgramV1(c,a,input,current,undefined,undefined,undefined,undefined,false,false,undefined,binding);
   const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
   if(!token||!a.field_id)throw new ProgramHoldV1(404,"NOT_FOUND");
   const review=input.crop_review_id?await authority.authorize(token,a.field_id,"READ_CROP_REVIEW"):null;
   if(review&&(review.actor_id!==a.actor_id||review.tenant_id!==a.tenant_id||review.project_id!==a.project_id||review.group_id!==a.group_id||review.field_id!==a.field_id||review.mapping_version!==a.mapping_version))
     throw new ProgramHoldV1(409,"CROP_REVIEW_AUTHORITY_MISMATCH");
   const check=review?()=>authority.assertCurrent(review,a.field_id,"READ_CROP_REVIEW"):undefined;
   check?.();if(check)addCheck(check);
   const planned=input.create_planned_season||checkIntake?await authority.authorize(token,a.field_id,"CREATE_PLANNED_SEASON"):null;
   if(planned&&(planned.actor_id!==a.actor_id||planned.tenant_id!==a.tenant_id||planned.project_id!==a.project_id||planned.group_id!==a.group_id||planned.field_id!==a.field_id||planned.mapping_version!==a.mapping_version))
     throw new ProgramHoldV1(409,"PLANNED_SEASON_AUTHORITY_MISMATCH");
   const checkSeason=planned?()=>authority.assertCurrent(planned,a.field_id,"CREATE_PLANNED_SEASON"):undefined;
   checkSeason?.();if(checkSeason)addCheck(checkSeason);
   const result=await createManagerProgramV1(c,a,input,current,check,checkSeason,planned?.grant_source_ref,checkIntake,false,false,undefined,binding);
   check?.();checkSeason?.();
   return result;
 };
 app.post(prefix+"/programs",{bodyLimit:32768},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   if((req.body as any)?.intent_only===true){
    if(additionalDraft?.field(a.field_id)){const guard=()=>additionalDraft.assertWriteCurrent(a);guard();addCheck(guard);}
    return createManagerProgramIntentV1(c,a,managerProgramIntentCreateV1.parse(req.body),current);
   }
   return saveProgram(req,c,a,current,addCheck,managerProgramCreateV1.parse(req.body));
 }));
 app.put(prefix+"/programs/:program_id",{bodyLimit:32768},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   const limited=additionalDraft?.field(a.field_id)===true;
   if(limited&&additionalDraft){const guard=()=>additionalDraft.assertWriteCurrent(a);guard();addCheck(guard);}
   if((req.body as any)?.bind_intent===true){
    const pending=await prepareManagerProgramIntentBindV1(c,a,(req.params as any).program_id,managerProgramIntentBindV1.parse(req.body));
    return saveProgram(req,c,a,current,addCheck,pending.input,pending.binding);
   }
   const input=managerProgramEditV1.parse(req.body);
   const check=input.manager_reported_sowing!==undefined?()=>{if(activeIntakeAllowed?.(a)!==true)throw new ProgramHoldV1(404,"SOWING_CORRECTION_NOT_ADMITTED");}:undefined;
   check?.();if(check)addCheck(check);
   return editManagerProgramV1(c,a,(req.params as any).program_id,input,current,limited,check);
 }));
 app.get(prefix+"/programs",(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",async(c,a,_current,addCheck)=>{
   let additional_field_plan_access:"DRAFTS_ONLY"|"READ_ONLY"|undefined;
   if(additionalDraft?.field(a.field_id)){
    additional_field_plan_access="READ_ONLY";
    const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
    if(token)try{
      const g=await authority.authorize(token,a.field_id,"WRITE_FIELD_PROGRAM");
      if(g.actor_id===a.actor_id&&g.credential_ref===a.credential_ref&&g.tenant_id===a.tenant_id&&g.project_id===a.project_id&&g.group_id===a.group_id){
        additionalDraft.assertWriteCurrent(g);additional_field_plan_access="DRAFTS_ONLY";
      }
    }catch(e){if(!(e instanceof ManagerAuthorityErrorV1&&e.status===403))throw e;}
   }
   // Informational capability only: never replaces the actual mutation authorization.
   // Anchor fields also need an explicit check; absence of additional-field mode is not a write grant.
   let programWriteAvailable=false;
   const programToken=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
   if(programToken&&additional_field_plan_access!=="READ_ONLY")try{
     const g=await authority.authorize(programToken,a.field_id,"WRITE_FIELD_PROGRAM");
     if(g.actor_id===a.actor_id&&g.credential_ref===a.credential_ref&&g.tenant_id===a.tenant_id&&g.project_id===a.project_id&&g.group_id===a.group_id&&g.field_id===a.field_id&&g.mapping_version===a.mapping_version){
       const check=()=>{authority.assertCurrent(g,a.field_id,"WRITE_FIELD_PROGRAM");if(additionalDraft?.field(a.field_id))additionalDraft.assertWriteCurrent(g);};
       check();addCheck(check);programWriteAvailable=true;
     }
   }catch(e){if(!(e instanceof ManagerAuthorityErrorV1&&e.status===403))throw e;}
   let basisCaptureAvailable=false;
   if(programToken)try{
     const g=await authority.authorize(programToken,a.field_id,"CAPTURE_DECISION_BASIS");
     if(g.actor_id===a.actor_id&&g.credential_ref===a.credential_ref&&g.tenant_id===a.tenant_id&&g.project_id===a.project_id&&g.group_id===a.group_id&&g.field_id===a.field_id&&g.mapping_version===a.mapping_version){
       const check=()=>authority.assertCurrent(g,a.field_id,"CAPTURE_DECISION_BASIS");
       check();addCheck(check);basisCaptureAvailable=true;
     }
   }catch(e){if(!(e instanceof ManagerAuthorityErrorV1&&e.status===403))throw e;}
   let firstSeasonAvailable=false;
   if(additional_field_plan_access==="DRAFTS_ONLY"&&additionalDraft?.assertFirstSeasonCurrent&&await additionalFieldFirstSeasonReadyV1(c,a)){
    try{const season=await firstSeasonAuthority(req,a);addCheck(season.check);firstSeasonAvailable=true;}
    catch(e){if(!(e instanceof ManagerAuthorityErrorV1&&e.status===403))throw e;}
   }
   let nextSeasonAvailable=false;
   if(additional_field_plan_access==="DRAFTS_ONLY"){
    const next=await nextSeasonAuthority(req,a);
    if(next&&await additionalFieldNextSeasonReadyV1(c,a,next.prior)){addCheck(next.check);nextSeasonAvailable=true;}
   }
   const catalog=await listManagerProgramInputsV1(c,a);
   const open=catalog.programs.filter(p=>catalog.seasons.some(s=>s.season_id===p.payload.season_id&&["PLANNED","ACTIVE"].includes(s.status)));
   const additionalSowingAvailable=additional_field_plan_access==="DRAFTS_ONLY"&&open.length===1&&open[0].payload.crop_code==="CORN"&&open[0].payload.status==="DRAFT"&&!!(await additionalDraft?.readSowingBatch?.(c,a,false));
   let activeIntakeAvailable=false;
   if(activeIntakeAllowed?.(a)===true&&(!additionalDraft?.field(a.field_id)||firstSeasonAvailable)){
    const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
    if(token)try{
     const [write,season]=await Promise.all([authority.authorize(token,a.field_id,"WRITE_FIELD_PROGRAM"),authority.authorize(token,a.field_id,"CREATE_PLANNED_SEASON")]);
     const same=(g:ManagerAuthorityV1)=>g.actor_id===a.actor_id&&g.credential_ref===a.credential_ref&&g.tenant_id===a.tenant_id&&g.project_id===a.project_id&&g.group_id===a.group_id&&g.field_id===a.field_id&&g.mapping_version===a.mapping_version;
     if(same(write)&&same(season)&&activeIntakeAllowed(write)===true){
      const check=()=>{authority.assertCurrent(write,a.field_id,"WRITE_FIELD_PROGRAM");authority.assertCurrent(season,a.field_id,"CREATE_PLANNED_SEASON");};
      check();addCheck(check);activeIntakeAvailable=true;
     }
    }catch(e){if(!(e instanceof ManagerAuthorityErrorV1&&e.status===403))throw e;}
   }

   let sowingCorrectionAvailable=false;
   if(activeIntakeAllowed?.(a)===true&&additional_field_plan_access!=="READ_ONLY"){
    const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
    if(token)try{
      const g=await authority.authorize(token,a.field_id,"WRITE_FIELD_PROGRAM");
      if(g.actor_id===a.actor_id&&g.credential_ref===a.credential_ref&&g.tenant_id===a.tenant_id&&g.project_id===a.project_id&&g.group_id===a.group_id&&g.field_id===a.field_id&&g.mapping_version===a.mapping_version&&activeIntakeAllowed(g)===true){
        const check=()=>{authority.assertCurrent(g,a.field_id,"WRITE_FIELD_PROGRAM");if(activeIntakeAllowed(g)!==true)throw new ProgramHoldV1(404,"SOWING_CORRECTION_NOT_ADMITTED");if(additionalDraft?.field(a.field_id))additionalDraft.assertWriteCurrent(g);};
        check();addCheck(check);sowingCorrectionAvailable=true;
      }
    }catch(e){if(!(e instanceof ManagerAuthorityErrorV1&&e.status===403))throw e;}
   }
   const declarations=activeIntakeAllowed?await listManagerActiveSeasonThermalDeclarationsV1(c,a):null;
   // Use the existing scoped plan catalog; no caller-selected source or
   // new route/permission. The optional port independently authorizes the
   // exact historical retained source; geometry access alone is insufficient.
   const thermal:Record<string,unknown>|null=declarations?Object.create(null):null;
   if(declarations&&thermal)for(const s of catalog.seasons.filter(s=>s.status==="ACTIVE"&&s.start_date&&s.end_date)){
     const programs=catalog.programs.filter(p=>p.payload.season_id===s.season_id&&p.payload.crop_code===s.crop);
     const p=programs.length===1?programs[0]:null;
     // A corrected declaration supersedes the intake value only on this exact current plan.
     if(p?.payload.manager_reported_sowing!==undefined){
       if(p.payload.manager_reported_sowing===null)delete declarations.sowing[s.season_id];
       else declarations.sowing[s.season_id]=p.payload.manager_reported_sowing;
     }
     thermal[s.season_id]=await readThermal(req,c,a,addCheck,s,p,declarations.sowing[s.season_id]??null);
   }
   return {...catalog,pending_intents:await listManagerPendingProgramIntentsV1(c,a),crop_catalog:(await managerCropSkillCatalogV1(c,a)).active,program_write_available:programWriteAvailable,basis_capture_available:basisCaptureAvailable,...(additionalSowingAvailable?{additional_sowing_available:true}:{}),...(firstSeasonAvailable?{additional_first_season_available:true}:{}),...(nextSeasonAvailable?{additional_next_season_available:true}:{}),...(additional_field_plan_access?{additional_field_plan_access}:{}),...(farmSetupAnchor===a.field_id?{farm_setup_available:true}:{}),...(declarations?{active_season_declarations:declarations.stages,active_season_sowing_dates:declarations.sowing,active_season_thermal_context:thermal,...(sowingCorrectionAvailable?{sowing_correction_available:true}:{}),...(activeIntakeAvailable?{active_season_intake_available:true}:{})}:{}),...(farmSowing?.mode==="TEST_ONLY"&&authority.readFarmOperationSources?{farm_sowing_available:true}:{}),...(sources?.w3ReferenceEnabled?.(a)===true?{w3_reference_available:true}:{})};
 }));
 // Calculation-only POST, existing read grant and read-only DB transaction; no persisted facts.
 app.post(prefix+"/programs/:program_id/water-reference",{bodyLimit:4096},(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",async(c,a)=>{
   if(sources?.w3ReferenceEnabled?.(a)!==true)throw new ManagerAuthorityErrorV1(403,"W3_REFERENCE_SCOPE_DENIED");
   if(Object.keys((req.query??{}) as object).length)throw new ProgramHoldV1(400,"QUERY_INVALID");
   const b=waterReference.parse(req.body),p=await readCurrentManagerProgramV1(c,a,(req.params as any).program_id);
   if(p.fact_id!==b.program_fact_id)throw new ProgramHoldV1(409,"PROGRAM_VERSION_CONFLICT");
   const area=p.payload.targets?.planned_area_ha;
   if(p.payload.status!=="DRAFT"||!["CORN","MAIZE"].includes(p.payload.crop_code.toUpperCase())||p.payload.targets?.yield_target_basis?.product_type!=="GRAIN_MAIZE"||typeof area!=="number"||!Number.isFinite(area)||area<=0)throw new ProgramHoldV1(409,"W3_REFERENCE_TARGET_UNAVAILABLE");
   // Server-owned research assumptions; manager selects an approved ETa scenario, not model coefficients.
   const seasonal=evaluateSeasonalMaizeWaterYieldReferenceV1({area_ha:area,ym_t_per_ha:12,etm_mm:600,eta_mm:b.eta_mm});
   const supply=calculateDeclaredWaterSupplyV1({flow_m3_per_h:b.flow_m3_per_h,operating_hours_per_day:b.operating_hours_per_day,covered_area_ha:area,source_label:"TEST_ONLY manager declared capacity"});
   return {field_id:a.field_id,program_id:p.payload.program_id,program_fact_id:p.fact_id,seasonal,supply,declared_target_kg_per_ha:p.payload.targets?.yield_kg_per_ha??null,comparison_semantics:"NUMERIC_REFERENCE_ONLY_MOISTURE_BASIS_NOT_COMPARABLE",test_only:true,production_eligible:false,action_authority:false};
 }));
 const sowingPath=prefix+"/programs/:program_id/versions/:version_id/sowing-note";
 const noteText=z.string().trim().min(1).max(1000).regex(/^[^\x00-\x09\x0b-\x1f\x7f]+$/);
 const sowingNote=(req:FastifyRequest,reply:FastifyReply,write:boolean)=>
  run(req,reply,write?"WRITE_FIELD_PROGRAM":"READ_FIELD_PROGRAM",async(c,a,current)=>{
   const {field_id,program_id,version_id}=req.params as Record<string,string>;
   z.object({}).strict().parse(req.query??{});
   const scope=[a.tenant_id,a.project_id,a.group_id,field_id];
   if(write){
    const locked=await c.query("SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE",scope);
    if(locked.rowCount!==1)throw new ProgramHoldV1(404,"NOT_FOUND");
    current();
   }
   const plan=await readCurrentManagerProgramV1(c,a,program_id);
   if(plan.fact_id!==version_id||plan.payload.status!=="DRAFT"||plan.source!=="manager/field-program/v1")
    throw new ProgramHoldV1(409,"SOWING_NOTE_VERSION_CONFLICT");
   const schema=z.object({field_id:z.literal(field_id),program_id:z.literal(program_id),program_fact_id:z.literal(plan.fact_id),
    season_id:z.literal(plan.payload.season_id),phase:z.literal("SOWING"),reason:noteText,next_step:noteText}).strict();
   const input=write?schema.parse(req.body):null;
   const source="manager/field-program/sowing-note/v1";
   const key="sowing_"+digest([source,...scope,program_id,version_id,plan.payload.season_id,"SOWING"]);
   const result=await c.query("SELECT record_json FROM public.facts WHERE fact_id=$1 AND source=$2",[key,source]);
   if(result.rows.length){
    const saved=result.rows[0].record_json?.payload;
    const parsed=schema.safeParse(saved?.note);
    if(!parsed.success||saved.tenant_id!==a.tenant_id||saved.project_id!==a.project_id||saved.group_id!==a.group_id||saved.field_id!==field_id)
     throw new ProgramHoldV1(409,"SOWING_NOTE_SCOPE_CONFLICT");
    if(input&&digest(input)!==digest(parsed.data))throw new ProgramHoldV1(409,"SOWING_NOTE_ALREADY_RECORDED");
    return parsed.data;
   }
   if(!input)return null;
   current();
   const payload={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id,program_id,
    actor_id:a.actor_id,grant_source_ref:a.grant_source_ref,note:input};
   await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),$2,$3::jsonb)",
    [key,source,JSON.stringify({type:"field_program_sowing_note_v1",payload})]);
   return input;
  });
 app.get(sowingPath,(req,reply)=>sowingNote(req,reply,false));
 app.post(sowingPath,{bodyLimit:16384},(req,reply)=>sowingNote(req,reply,true));
 app.get(prefix+"/programs/:program_id/versions/:version_id",(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",(c,a)=>
   readExactManagerProgramV1(c,a,(req.params as any).program_id,(req.params as any).version_id)));
 // O5 is an opt-in, current-version business read, not a new Planner or
 // historical Basis replay. Independent source authorization is checked before
 // reads and again at commit/response. No source bytes or actions are promoted.
 app.get(prefix+"/programs/:program_id",(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   const q=query.parse(req.query??{}),program=(req.params as any).program_id;
   if(!q.view)return q.fact_id?readExactManagerProgramV1(c,a,program,q.fact_id):readCurrentManagerProgramV1(c,a,program);
   const p=await readCurrentManagerProgramV1(c,a,program);
   if(p.fact_id!==q.fact_id||p.payload.status!=="DRAFT"||p.source!=="manager/field-program/v1")throw new ProgramHoldV1(409,"PRODUCTION_PLAN_VERSION_CONFLICT");
   const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1],field=a.field_id;
   if(!token||!field)throw new ManagerAuthorityErrorV1(403,"PRODUCTION_PLAN_SCOPE_DENIED");
   const grant=async(action:ManagerActionV1)=>{
     let g:ManagerAuthorityV1;
     try{g=await authority.authorize(token,field,action);}catch(e){if(e instanceof ManagerAuthorityErrorV1&&e.status===403)return null;throw e;}
     if(g.actor_id!==a.actor_id||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.field_id!==field||g.mapping_version!==a.mapping_version||g.credential_ref!==a.credential_ref)throw new ManagerAuthorityErrorV1(403,"PRODUCTION_PLAN_SCOPE_DENIED");
     const check=()=>authority.assertCurrent(g,field,action);check();addCheck(check);return g;
   };
   const catalog=await listManagerProgramInputsV1(c,a),season=catalog.seasons.find(x=>x.season_id===p.payload.season_id);
   if(!season||season.crop!==p.payload.crop_code)throw new ProgramHoldV1(409,"PROGRAM_SEASON_CROP_NOT_BOUND");
   const sg=await grant("READ_PRODUCTION_INPUTS");
   // Legacy programs can have no season period: report missing rather than
   // manufacturing dates or calling a reader that requires a valid period.
   const seasonal=sg&&season.start_date&&season.end_date?await readManagerSeasonProductionInputsV1(c,sg,p.payload.season_id):null;
   const v=seasonal?.current??null,i=v?.intent;
   const archiveRef=i?.long_term_archive_fact_id??null,ag=archiveRef?await grant("READ_FIELD_ASSET_ARCHIVE"):null;
   const archive=archiveRef&&ag?await readManagerSelectedArchiveV1(c,ag,archiveRef):null;
   const hId=q.history_season_id,hg=hId?await grant("READ_HISTORICAL_PRODUCTION"):null;
   let historic:Awaited<ReturnType<typeof readHistoricalProductionV1>>|null=null;
   let historyStatus=hId?"NOT_AUTHORIZED":"NOT_SELECTED";
   if(hId&&hg&&sources?.historicalProductionAllowed?.(hg,hId)===true){
     const prior=catalog.seasons.find(x=>x.season_id===hId);
     if(!prior||prior.status!=="CLOSED"||!prior.end_date||!season.start_date||prior.end_date>=season.start_date)throw new ProgramHoldV1(409,"PRODUCTION_PLAN_HISTORY_NOT_PRIOR");
     const check=()=>{if(sources?.historicalProductionAllowed?.(hg,hId)!==true)throw new ManagerAuthorityErrorV1(403,"HISTORICAL_PRODUCTION_SCOPE_DENIED");};check();addCheck(check);
     historic=await readHistoricalProductionV1(c,hg,hId);historyStatus=historic.current?"RECORDED_DECLARATION":"NO_RECORD";
   }
   let seasonClose:{expected_updated_ts_ms:string}|null=null;
   if((season.status==="PLANNED"||season.status==="ACTIVE")&&season.end_date&&season.end_date<new Date().toISOString().slice(0,10)&&
      typeof season.updated_ts_ms==="string"&&/^\d{1,19}$/.test(season.updated_ts_ms)&&catalog.programs.filter(x=>x.payload.season_id===season.season_id).length===1){
     const closing=await grant("CLOSE_PRODUCTION_SEASON");
     if(closing&&sources?.historicalProductionAllowed?.(closing,season.season_id)===true){
       const check=()=>{if(sources?.historicalProductionAllowed?.(closing,season.season_id)!==true)throw new ManagerAuthorityErrorV1(403,"SEASON_CLOSE_SCOPE_DENIED");};
       check();addCheck(check);seasonClose={expected_updated_ts_ms:season.updated_ts_ms};
     }
   }
   let operatingSummary:{fact_id:string;bound_program_fact_id:string;years:NonNullable<NonNullable<Awaited<ReturnType<typeof readHistoricalProductionV1>>["current"]>["operating_years"]>}|null=null;
   if(season.status==="CLOSED"&&season.end_date&&season.end_date<new Date().toISOString().slice(0,10)){
     const closed=hg??await grant("READ_HISTORICAL_PRODUCTION");
     if(closed&&sources?.historicalProductionAllowed?.(closed,season.season_id)===true){
       const check=()=>{if(sources?.historicalProductionAllowed?.(closed,season.season_id)!==true)throw new ManagerAuthorityErrorV1(403,"HISTORICAL_PRODUCTION_SCOPE_DENIED");};
       check();addCheck(check);
       const recorded=(await readHistoricalProductionV1(c,closed,season.season_id)).current;
       if(recorded?.record.operating?.program_id===p.payload.program_id)operatingSummary={fact_id:recorded.fact_id,
         bound_program_fact_id:recorded.record.operating.program_fact_id,years:recorded.operating_years??[]};
     }
   }
   const bg=await grant("READ_DECISION_BASIS"),sr=soilReader(req,c,a,addCheck),cfg=sourceConfig(req,c,addCheck);
   let referenceReadUntil=0,savedSourceScopeUnavailable=false;
   // A withheld exact source remains withheld (the individual Basis and
   // measure endpoints still fail closed), without hiding unrelated plan,
   // seasonal declarations, or operating records from the manager.
   const visible=async<T>(read:()=>Promise<T>,fallback:T):Promise<T>=>{
    try{return await read();}
    catch(e){if(e instanceof ManagerAuthorityErrorV1&&e.status===403){savedSourceScopeUnavailable=true;return fallback;}throw e;}
   };
   const basis=bg?await visible(()=>readLatestManagerProgramBasisV1(c,bg,program,p.fact_id,cfg,sr,until=>{referenceReadUntil=until;}),null):null;
   const work=bg&&!savedSourceScopeUnavailable?await visible(()=>readPreseasonSoilWorkV1(c,{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:field,actor_id:a.actor_id},program,{
     exact:(pr,fact)=>readExactManagerProgramV1(c,a,pr,fact),current:pr=>readCurrentManagerProgramV1(c,a,pr),
     basis:fact=>readManagerDecisionTimeBasisV1(c,bg,fact,cfg,sr),check:current
   }),[]):null;
   const seed=i?.seed&&seasonal?.seed_crop_current?{crop_code:i.seed.crop_code,variety_name:i.seed.variety_name,supplier:i.seed.supplier,lot_code:i.seed.lot_code,label_version:i.seed.label_version,maturity_system:i.seed.maturity_system,maturity_value:i.seed.maturity_value,provenance:i.seed.provenance,original_sha256:v?.original_sha256??null}:null;
   const land=i?.arable?(seasonal?.arable_boundary_current?{area_ha:i.arable.area_ha,provenance:i.arable.provenance,fact_id:v!.fact_id,source:"SEASON_DECLARATION"}:null):
      archive?.is_current&&archive.arable_boundary_current&&archive.arable?{area_ha:archive.arable.area_ha,provenance:archive.arable.provenance,fact_id:archive.fact_id,source:"SELECTED_ARCHIVE_DECLARATION"}:null;
   const planned=p.payload.targets?.planned_area_ha??null;
   const areaStatus=!land||planned===null?"UNKNOWN":planned>land.area_ha?"PLAN_EXCEEDS_DECLARED_ARABLE":"WITHIN_DECLARED_ARABLE";
   const w=i?.water,water=w?{facility_ref:w.facility_ref,water_source:w.water_source,provenance:w.provenance,valid_from:w.valid_from,valid_until:w.valid_until,declared_supply:seasonal?.water_supply??null,
     covers_season_period:!!season.start_date&&!!season.end_date&&w.valid_from<=season.start_date&&w.valid_until>=season.end_date,actual_available:null,required_m3_per_day:null,gap_m3_per_day:null}:null;
   const hv=historic?.current,r=hv?.record;
   // Only display annual amounts from the exact prior record already authorized
   // above. Do not return voucher lines, copy a budget, or attach this to work.
   const priorOperating=r?.operating?{
     bound_program_fact_id:r.operating.program_fact_id,
     years:(hv?.operating_years??[]).filter(y=>y.totals.length>0).map(({year,totals})=>({year,totals})),
   }:null;
   const historical=hv&&r?{fact_id:hv.fact_id,occurred_at:hv.occurred_at,season_id:historic!.season.season_id,crop_code:r.crop_code,variety_code:r.variety_code,product_label:r.product_label,planting_date:r.planting_date,harvest_date:r.harvest_date,planted_area_ha:r.planted_area_ha,harvested_area_ha:r.harvested_area_ha,harvested_mass:r.harvested_mass,mass_unit:r.mass_unit,moisture_pct:r.moisture_pct,source_kind:r.source_kind,source_ref:r.source_ref,source_date:r.source_date,original_sha256:hv.original_sha256,harvest_summary:hv.harvest_summary,operating_reference:priorOperating,target_comparability:"NOT_ESTABLISHED"}:null;
   // Selected closed season already passed independent historical scope. If
   // its same-plan seasonal ledger exists, read those vouchers as well without
   // requiring a manager to retype them into a harvest record.
   let priorOperatingReference:null|({season_id:string;sources:{kind:string;fact_id:string;program_fact_id:string}[]}&(NonNullable<ReturnType<typeof summarizePriorOperatingV1>>|{status:"SOURCE_UNAVAILABLE";years:[]}))=null;
   if(historic&&hId&&hg){
     const prior=catalog.seasons.find(x=>x.season_id===hId),plans=catalog.programs.filter(x=>x.payload.season_id===hId);
     const plan=r?.operating?plans.find(x=>x.payload.program_id===r.operating!.program_id):plans.length===1?plans[0]:undefined;
     let priorSeasonal:Awaited<ReturnType<typeof readSeasonOperatingV1>>|null=null,unavailable=false;
     if((farmSetupAnchor||standaloneCustomerOperating)&&prior?.start_date&&prior.end_date){
       if(plan)try{priorSeasonal=await readSeasonOperatingV1(c,a,plan.payload.program_id);}
       catch(e){if(!(e instanceof ProgramHoldV1)||!["OPERATING_SEASON_SCOPE_MISMATCH","OPERATING_HISTORY_LIMIT","OPERATING_HISTORY_INTEGRITY","NOT_FOUND"].includes(e.message))throw e;unavailable=true;}
       else if(plans.length>1&&!r?.operating)unavailable=true;
     }
     const recorded=priorSeasonal?.current??null,closed=r?.operating??null;
     const composed=unavailable?{status:"SOURCE_UNAVAILABLE" as const,years:[] as []}:summarizePriorOperatingV1(recorded?.records??null,closed);
     if(composed)priorOperatingReference={...composed,season_id:hId,sources:[
       ...(recorded?[{kind:"SEASONAL_OPERATING",fact_id:recorded.fact_id,program_fact_id:recorded.records.program_fact_id}]:[]),
       ...(hv&&closed?[{kind:"HISTORICAL_OPERATING",fact_id:hv.fact_id,program_fact_id:closed.program_fact_id}]:[])
     ]};
   }
   const retained=basis?.basis;
   const retainedHistory=retained?.manager_production_evidence?.result?.historical_records??[];
   // Viewing prior operating vouchers is not a selection of a historical crop
   // observation. Allow an ordinary new plan to use its available current
   // inputs while the prior reference remains read-only. A retained history pin
   // still requires the exact previous history selection; never drop it.
   const operatingOnlyHistory=historyStatus==="NO_RECORD"&&priorOperatingReference?.status==="RECORDED_LINES_ONLY"&&!retainedHistory.length;
   // Live candidate calculation uses the existing authorized source readers.
   // Missing data stays missing; no writes or external source grants on GET.
   const scienceCaptureAvailability=!bg||!sg?"INPUT_READ_NOT_AUTHORIZED":!seasonal?"SEASON_PERIOD_REQUIRED":
     await grant("CAPTURE_DECISION_BASIS")?"AVAILABLE":"CAPTURE_NOT_AUTHORIZED";
   let currentScience:Record<string,unknown>={status:"SOURCE_UNAVAILABLE",persisted:false,action_authority:false};
   if(bg&&sg&&seasonal){
     const historyReady=(!hId||!!historic?.current||operatingOnlyHistory)&&(!retainedHistory.length||retainedHistory.length===1&&retainedHistory[0].season_id===hId&&!!historic?.current);
     if(!historyReady)currentScience={...currentScience,status:"HISTORY_REVIEW_REQUIRED"};
     else{
       try{
         const soilGrant=await grant("READ_SOIL_DOCUMENT");
         const choices=soilGrant?await findCurrentManagerSoilReportSelectionsV1(c,soilGrant):[];
         const oldReport=retained?.manager_soil_report;
         // Follow only the already selected document's confirmed current revision.
         // A different document or ambiguous choice still requires the manager.
         const sameDocument=oldReport?choices.filter(x=>x.document_id===oldReport.document_id):[];
         const chosen=oldReport?sameDocument.length===1&&(sameDocument[0].revision>oldReport.revision||sameDocument[0].revision===oldReport.revision&&sameDocument[0].candidate_sha256===oldReport.candidate_sha256)?sameDocument[0]:undefined:choices.length===1?choices[0]:undefined;
         const soilStatus=oldReport&&!chosen||!oldReport&&choices.length>1?"SOIL_REVIEW_REQUIRED":chosen?oldReport&&chosen.revision>oldReport.revision?"CONFIRMED_REPORT_REVISION_UPDATED":"CURRENT_REPORT_SELECTED":"NO_SELECTED_REPORT";
         const selection={seasonal_fact_id:v?.fact_id??null,historical:hId&&historic?.current?[{season_id:hId,fact_id:historic.current.fact_id}]:[]};
         const preview=await previewManagerProductionScienceV1(c,bg,p,selection,cfg,chosen?{selection:chosen,read:soilReader(req,c,bg,addCheck,true)}:undefined);
         const waterOptions=preview.irrigation_method_comparison;
         const declaredDaily=seasonal.water_supply?.volume_m3_per_day??null;
         // Compare only this single reference day's depth with this exact plan.
         // Never treat either declared limit as water available or a dose.
         const planDailyLimit=p.payload.constraints?.max_irrigation_mm_per_day??null;
         currentScience={...preview,status:"CURRENT_REFERENCE_PREVIEW",soil_status:soilStatus,
           irrigation_method_comparison:waterOptions?{...waterOptions,plan_daily_limit_mm:planDailyLimit,options:waterOptions.options.map((option: {facility_ref:string;gross_upper_bound_mm:number;gross_upper_bound_m3:number})=>{
             const capacity=w&&option.facility_ref===w.facility_ref&&w.valid_from<=waterOptions.window_start.slice(0,10)&&
               w.valid_until>=waterOptions.review_before.slice(0,10)&&w.covered_area_ha!==null&&w.covered_area_ha>=waterOptions.area_ha?declaredDaily:null;
             return {...option,declared_capacity_m3:capacity,declared_capacity_gap_m3:capacity===null?null:Math.max(0,option.gross_upper_bound_m3-capacity),plan_daily_limit_gap_mm:planDailyLimit===null?null:Math.max(0,option.gross_upper_bound_mm-planDailyLimit),
               actual_available_m3:null};
           })}:null};
       }catch(e){
         if(e instanceof ManagerAuthorityErrorV1||e instanceof ProgramHoldV1||e instanceof SoilWorkHoldV1)currentScience={...currentScience,status:"SOURCE_RECHECK_REQUIRED"};
         else throw e;
       }
     }
   }
   const retainedScience=retained?.manager_production_science;
   const currentPreview=currentScience.status==="CURRENT_REFERENCE_PREVIEW"?currentScience as any:null;
   const savedScienceSelection=retainedScience?.selection??null;
   const currentScienceSelection=currentPreview?.science_selection??null;
   const savedEvidence=retained?.manager_production_evidence?.result;
   const currentEvidenceSelection=currentPreview?.selection;
   const sameEvidence=!!savedEvidence&&!!currentEvidenceSelection&&
     (currentEvidenceSelection.seasonal_fact_id??null)===(savedEvidence.seasonal_ref?.fact_id??null)&&
     digest((currentEvidenceSelection.historical??[]).map((x:any)=>({season_id:x.season_id,fact_id:x.fact_id})))===
       digest((savedEvidence.historical_records??[]).map((x:any)=>({season_id:x.season_id,fact_id:x.fact_id})));
   const savedSoil=retained?.manager_soil_report;
   const savedSoilSelection=savedSoil?{document_id:savedSoil.document_id,revision:savedSoil.revision,candidate_sha256:savedSoil.candidate_sha256}:null;
   const sameScience=Array.isArray(savedScienceSelection)&&savedScienceSelection.length>0&&Array.isArray(currentScienceSelection)&&
     digest(savedScienceSelection)===digest(currentScienceSelection)&&
     (currentPreview?.source_selection_identity??null)===(retained?.source_trace?.selection_identity??null);
   const sameSoil=digest(currentPreview?.soil_report??null)===digest(savedSoilSelection);
   const scienceState: "NO_RETAINED_SCIENCE"|"NOT_CHECKED"|"MATCHES_CURRENT"|"SOURCE_CHANGED_REASSESSMENT_REQUIRED" =
     retained?.manager_nmin_historical_only?"SOURCE_CHANGED_REASSESSMENT_REQUIRED":
     !Array.isArray(savedScienceSelection)||!savedScienceSelection.length?"NO_RETAINED_SCIENCE":
     !currentPreview?"NOT_CHECKED":sameEvidence&&sameScience&&sameSoil?"MATCHES_CURRENT":"SOURCE_CHANGED_REASSESSMENT_REQUIRED";
   const science=retained?{basis_fact_id:basis!.fact_id,decision_time:retained.decision_time,authority_state:retained.authority_state,missing_sources:retained.missing_sources,soil_report_confirmation_fact_id:retained.manager_soil_report?.confirmation_fact_id??null,soil_reference_status:retained.manager_soil_diagnosis?.result?.status??null,soil_reference_result_sha256:retained.manager_soil_diagnosis?.result_sha256??null,soil_reference_candidate_count:retained.manager_soil_diagnosis?.result?.candidate_work?.length??null,mcft_trace:!!retained.source_trace?.mcft,adr_trace:!!retained.source_trace?.adr,current_scientific_qualification:"NOT_ESTABLISHED"}:null;
   const soilGrant=bg&&work?.length?await grant("READ_SOIL_DOCUMENT"):null;
   const works=await Promise.all((work??[]).map(async x=>{
     const saved=soilGrant&&bg?await recordPreseasonSoilFeedbackV1(c,{program:a,basis:bg,soil:soilGrant,check:current},program,x.fact_id,undefined,cfg,false):null;
     const f=saved?.feedback;
     const feedback=f?{fact_id:saved!.fact_id,decision:f.decision,reason:f.reason,successor_program_fact_id:f.successor_program_fact_id,successor_basis_fact_id:f.successor_basis_fact_id,report_confirmation_fact_id:f.report.confirmation_fact_id,scientific_consumption:f.scientific_consumption,sampling_execution:f.sampling_execution,relation:f.successor_program_fact_id===p.fact_id?"CURRENT_SUCCESSOR":"RETAINED_SUCCESSOR",action_authority:false}:null;
     return {fact_id:x.fact_id,program_fact_id:x.draft.program_fact_id,basis_fact_id:x.draft.basis_fact_id,measure:x.draft.kind,reason:x.draft.reason,window:x.draft.declared_work_window??null,window_semantics:x.draft.work_window_semantics??null,resource_need:x.draft.declared_resource_need??null,resource_semantics:x.draft.resource_need_semantics??null,responsible_party:x.draft.responsible_party,expected_deliverable:x.draft.expected_deliverable,status:x.draft.program_fact_id===p.fact_id?"CURRENT_VERSION_DRAFT":"PREVIOUS_VERSION_DRAFT",effective_status:feedback?"MANAGER_FEEDBACK_RECORDED":soilGrant?"AWAITING_MANAGER_FEEDBACK":"FEEDBACK_READ_UNAVAILABLE",feedback,reference_candidate_binding:x.draft.reference_candidate_binding??null,actual_result:null};
   }));
   const measureScope={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:field,actor_id:a.actor_id};
   const replayedMeasureBases=new Map<string,Awaited<ReturnType<typeof readManagerDecisionTimeBasisV1>>>();
   const measurePorts={exact:(pr:string,fact:string)=>readExactManagerProgramV1(c,a,pr,fact),current:(pr:string)=>readCurrentManagerProgramV1(c,a,pr),basis:async(fact:string)=>{const read=await readManagerDecisionTimeBasisV1(c,bg!,fact,cfg,sr);replayedMeasureBases.set(fact,read);return read;},check:current};
   const measureRecords=bg&&!savedSourceScopeUnavailable?await visible(()=>readPreseasonSoilWorkV1(c,measureScope,program,measurePorts,"PRODUCTION"),[]):[];
   const resourceAnchor=q.resource_anchor_field_id??field;
   let sharedResources:Awaited<ReturnType<typeof readManagerPlanSharedResourcesV1>>|null=null;
   try{sharedResources=await readManagerPlanSharedResourcesV1(c,authority,token,a,resourceAnchor,addCheck);}
   catch(e){if(!(e instanceof ManagerAuthorityErrorV1)||e.status!==403)throw e;}
   // Same authoritative Asset comparison for saved work and unsaved scenarios.
   type SavedComparisonDraft=(typeof measureRecords)[number]["draft"];
   type ComparisonDraft=Pick<SavedComparisonDraft,"program_fact_id"|"production_measure"|"production_measure_summary"|"declared_work_window">&{
     production_source_binding?:Pick<NonNullable<SavedComparisonDraft["production_source_binding"]>,"seed"|"seasonal_fact_id">
   };
   const resourceComparison=(draft:ComparisonDraft)=>{
     const pool=sharedResources;
     if(!pool?.fact_id||draft.program_fact_id!==p.fact_id)return null;
     const m=draft.production_measure;if(!m)return null;
     const required=draft.production_measure_summary?.declared_quantity??null,window=draft.declared_work_window;
     const overlaps=(w:{start:string;end:string})=>!!window&&Date.parse(w.start)<Date.parse(window.end_date)+86400000&&Date.parse(w.end)>Date.parse(window.start_date);
     const candidates=pool.resources.flatMap(r=>{
       if(r.kind!=="PERSONNEL"&&r.kind!=="EQUIPMENT")return [];
       const conflict=r.declared_commitments?.filter(overlaps)??[];
       const measureFit=r.applicable_measures==null?"MEASURE_FIT_UNKNOWN":r.applicable_measures.includes(m.kind)?"DECLARED_MEASURE_MATCH":"DECLARED_MEASURE_MISMATCH";
       const notReady=r.kind==="EQUIPMENT"&&(r.condition==="MAINTENANCE"||r.condition==="UNAVAILABLE");
       // A time overlap never makes equipment ready or makes another task's
       // resources applicable to this measure. Preserve declared conflict evidence.
       const windowStatus=measureFit==="DECLARED_MEASURE_MISMATCH"?"DECLARED_MEASURE_MISMATCH":notReady?"DECLARED_EQUIPMENT_NOT_READY":
         conflict.length?"DECLARED_COMMITMENT_OVERLAP":compareDeclaredResourceWindowV1(window,r.availability);
       return [{resource_id:r.resource_id,kind:r.kind,name:r.name,window_status:windowStatus,measure_fit:measureFit,condition:r.kind==="EQUIPMENT"?r.condition:null,skills:r.kind==="PERSONNEL"?r.skills:null,assignment:"NOT_ESTABLISHED",declared_commitment_overlaps:conflict,applicable_measures:r.applicable_measures??null,declared_capacity:r.kind==="EQUIPMENT"?r.capacity:null}];
     });
     // Do not hide shared water declarations behind the seasonal single-facility
     // calculation. Compare each authorized resource independently in this
     // exact saved measure window; do not add quotas or infer water rights.
     const waterCandidates=m.kind==="IRRIGATION"?pool.resources.flatMap(r=>{
       if(r.kind!=="WATER")return [];
       const conflicts=r.declared_commitments?.filter(overlaps)??[];
       const quota=compareDeclaredWaterQuotaV1(r,window,draft.production_measure_summary?.quantity_unit==="M3_GROSS"?required:null);
       const windowStatus=quota.validity_status==="NOT_COVERED"?"DECLARED_WATER_VALIDITY_NOT_COVERED":conflicts.length?"DECLARED_COMMITMENT_OVERLAP":compareDeclaredResourceWindowV1(window,r.availability);
       return [{resource_id:r.resource_id,name:r.name,facility_ref:r.facility_ref,source_ref:r.source_ref,declared_flow_m3_per_h:r.flow_m3_per_h,
         window_status:windowStatus,declared_commitment_overlaps:conflicts,...quota}];
     }):[];
     const quantities=pool.implementation_inputs?.resources??[];
     const projected=(resourceId:string,unit:string)=>{const q=quantities.find(r=>r.resource_id===resourceId)?.declared_quantity;return q?.unit===unit?q.quantity:null;};
     const validForWindow=(validity:{from:string;until:string}|null|undefined)=>!validity||!!window&&validity.from<=window.start_date&&validity.until>=window.end_date;
     const fertilizer=m.kind==="BASE_FERTILIZATION"||m.kind==="TOP_DRESSING";
     const stocks=pool.resources.filter(r=>r.kind==="STOCK"&&fertilizer&&m.product_label!==null&&r.product_label===m.product_label&&(!r.implementation||r.implementation.product_kind==="FERTILIZER"));
     const stock=stocks.length===1?stocks[0]:null;
     const kg=stock?.kind==="STOCK"&&validForWindow(stock.implementation?.validity)&&(!stock.implementation?.applicable_measures||stock.implementation.applicable_measures.includes(m.kind))?projected(stock.resource_id,"kg"):null;
     const fertilizerProjection=stock?quantities.find(r=>r.resource_id===stock.resource_id):undefined;
      const fertilizerEvidence=fertilizerProjection?.fertilizer_evidence;
      const fertilizerWindowCovered=!!fertilizerEvidence&&!!window&&fertilizerEvidence.as_of<=window.start_date&&fertilizerEvidence.valid_until>=window.end_date;
      const fertilizerApplicable=stock?.kind==="STOCK"&&validForWindow(stock.implementation?.validity)&&(!stock.implementation?.applicable_measures||stock.implementation.applicable_measures.includes(m.kind));
      const availableKg=fertilizerWindowCovered&&fertilizerApplicable&&fertilizerProjection?.actual_available_quantity?.unit==="kg"?fertilizerProjection.actual_available_quantity.quantity:null;
      const sowing=m.kind==="SOWING";
     const seedIdentity=seed&&seed.lot_code&&seed.label_version?seed:null;
     const boundSeed=draft.production_source_binding?.seed;
     const seedCurrent=!!seedIdentity&&(!draft.production_source_binding||!!boundSeed&&draft.production_source_binding.seasonal_fact_id===v?.fact_id&&boundSeed.crop_code===seedIdentity.crop_code&&boundSeed.variety_name===seedIdentity.variety_name&&boundSeed.lot_code===seedIdentity.lot_code&&boundSeed.original_sha256===seedIdentity.original_sha256);
     const seedStocks=pool.resources.filter(r=>r.kind==="STOCK"&&sowing&&seedCurrent&&r.implementation?.product_kind==="SEED"&&r.implementation.crop_code===seedIdentity?.crop_code&&r.implementation.variety_name===seedIdentity?.variety_name&&r.lot_ref===seedIdentity?.lot_code&&r.implementation.label_version===seedIdentity?.label_version);
     const seedStock=seedStocks.length===1?seedStocks[0]:null;
     const seeds=seedStock?.kind==="STOCK"&&validForWindow(seedStock.implementation?.validity)&&(!seedStock.implementation?.applicable_measures||seedStock.implementation.applicable_measures.includes("SOWING"))?projected(seedStock.resource_id,"seed"):null;
     const balance=seedStock?quantities.find(r=>r.resource_id===seedStock.resource_id):undefined;
     const evidence=balance?.seed_evidence;
     const availabilityStatus=!evidence?"UNKNOWN":!balance?.actual_available_quantity?"EXPIRED":
       !window||evidence.as_of>window.start_date||evidence.valid_until<window.end_date?"WINDOW_NOT_COVERED":
       seedStock?.kind!=="STOCK"||!validForWindow(seedStock.implementation?.validity)||
       (seedStock.implementation?.applicable_measures&&!seedStock.implementation.applicable_measures.includes("SOWING"))?
       "NOT_APPLICABLE":"MANAGER_CONFIRMED_EXPORT";
     const available=availabilityStatus==="MANAGER_CONFIRMED_EXPORT"?balance?.actual_available_quantity?.quantity??null:null;
     const seedComparison=sowing?{status:!seedCurrent?"EXACT_CURRENT_SEED_IDENTITY_REQUIRED":seedStocks.length>1?"AMBIGUOUS_DECLARED_SEED_LOT":!seedStock?"NO_DECLARED_SEED_LOT_MATCH":seeds===null||required===null?"DECLARATION_INCOMPLETE":required>seeds?"EXCEEDS_DECLARED_COUNT":"WITHIN_DECLARED_COUNT_ONLY",seasonal_fact_id:seedCurrent?v?.fact_id??null:null,resource_id:seedStock?.resource_id??null,lot_ref:seedStock?.kind==="STOCK"?seedStock.lot_ref:null,required_seeds:required,declared_count_seeds:seeds,gap_seeds:seeds!==null&&required!==null?Math.max(0,required-seeds):null,actual_available_seeds:available,
       availability_status:availabilityStatus,actual_gap_seeds:available!==null&&required!==null?Math.max(0,required-available):null,
       inventory_evidence:evidence??null,reserved_seeds:balance?.reserved_quantity?.quantity??null,
       consumed_seeds:balance?.actual_consumed_quantity?.quantity??null,product_identity:"DECLARED_EXACT_MATCH_NOT_VERIFIED"}:null;
     return {source_fact_id:pool.fact_id,anchor_field_id:resourceAnchor,window_reference:"UTC_DATE_OVERLAP_NOT_FULL_WINDOW_OR_ASSIGNMENT",personnel_equipment_candidates:candidates,water_candidates:waterCandidates,stock_comparison:{status:!fertilizer?"NOT_COMPARABLE_WITHOUT_EXACT_PRODUCT_UNIT":stocks.length>1?"AMBIGUOUS_DECLARED_PRODUCT_LABEL":!stock?"NO_DECLARED_LABEL_MATCH":kg===null||required===null?"DECLARATION_INCOMPLETE":required>kg?"EXCEEDS_DECLARED_COUNT":"WITHIN_DECLARED_COUNT_ONLY",resource_id:stock?.resource_id??null,matching_label:stock?.kind==="STOCK"?stock.product_label:null,counted_on:stock?.kind==="STOCK"?stock.counted_on:null,required_kg:fertilizer?required:null,declared_count_kg:kg,gap_kg:kg!==null&&required!==null?Math.max(0,required-kg):null,declared_package_count:stock?.kind==="STOCK"?stock.quantity:null,package_unit:stock?.kind==="STOCK"?stock.unit:null,package_content:stock?.kind==="STOCK"?stock.implementation?.package_content??null:null,package_validity:stock?.kind==="STOCK"?stock.implementation?.validity??null:null,product_identity:"NOT_VERIFIED",actual_available_kg:availableKg,actual_gap_kg:availableKg!==null&&required!==null?Math.max(0,required-availableKg):null,availability_status:!fertilizerEvidence?"UNKNOWN":!fertilizerWindowCovered?"WINDOW_NOT_COVERED":!fertilizerApplicable?"NOT_APPLICABLE":availableKg===null?"EXPIRED":"MANAGER_CONFIRMED_EXPORT",inventory_evidence:!fertilizerEvidence?null:{source_ref:fertilizerEvidence.source_ref,version:fertilizerEvidence.version,as_of:fertilizerEvidence.as_of,valid_until:fertilizerEvidence.valid_until,reserved_kg:fertilizerEvidence.reserved,consumed_kg:fertilizerEvidence.consumed}},seed_comparison:seedComparison,semantics:"LIVE_DECLARED_RESOURCE_COMPARISON_NOT_BASIS_OR_ALLOCATION",action_authority:false};
   };
   // Only compare the exact current Asset declaration retained by the measure Basis.
   // Arithmetic is potential capacity, never confirmed allocation or availability.
   const capacityComparison=(draft:Pick<SavedComparisonDraft,"production_measure"|"production_measure_summary"|"declared_work_window"|"basis_fact_id">)=>{
     if(draft.production_measure?.kind!=="IRRIGATION")return null;
     const m=draft.production_measure,required=draft.production_measure_summary?.declared_quantity??null,window=draft.declared_work_window;
     const exact=!!basis&&draft.basis_fact_id===basis.fact_id&&!!v&&retained?.manager_production_evidence?.result?.seasonal_ref?.fact_id===v.fact_id;
     const cap=exact?seasonal?.water_supply?.volume_m3_per_day??null:null;
     const covers=!!(window&&w&&w.valid_from<=window.start_date&&w.valid_until>=window.end_date&&m.area_ha!==null&&w.covered_area_ha!==null&&m.area_ha<=w.covered_area_ha);
     const days=window?Math.round((Date.parse(window.end_date)-Date.parse(window.start_date))/86400000)+1:null;
     const potential=exact&&covers&&cap!==null&&days!==null?cap*days:null;
     return {status:!exact?"EXACT_CURRENT_SOURCE_NOT_BOUND":!covers?"WINDOW_OR_DECLARED_COVERAGE_UNRESOLVED":required===null||potential===null?"DECLARATION_INCOMPLETE":required>potential?"EXCEEDS_DECLARED_CAPACITY":"WITHIN_DECLARED_CAPACITY_ONLY",seasonal_fact_id:exact?v!.fact_id:null,required_gross_m3:required,declared_daily_capacity_m3:cap,declared_window_capacity_m3:potential,gap_m3:required!==null&&potential!==null?Math.max(0,required-potential):null,minimum_declared_capacity_days:required!==null&&cap!==null&&cap>0?Math.ceil(required/cap):null,semantics:"DECLARED_CAPACITY_ARITHMETIC_NOT_RESOURCE_ALLOCATION",actual_available_m3:null,action_authority:false};
   };
   const sourceBoundTemplates=basis&&retained?.manager_production_evidence&&scienceState==="MATCHES_CURRENT"&&!!sg&&!!seasonal&&(retained.manager_production_evidence.result?.seasonal_ref?.fact_id??null)===(v?.fact_id??null)?(["SOWING","BASE_FERTILIZATION","TOP_DRESSING","IRRIGATION"] as const).flatMap(kind=>{
     const sc=retained.manager_production_science;
     const selected=(sc?.result?.candidates??[]).filter((x:any)=>x.measure?.kind===kind);
     return selected.length?selected.map((x:any)=>prepareSourceBoundMeasureV1(p,basis,kind,x.candidate_id)):sc?.selection?[]:[prepareSourceBoundMeasureV1(p,basis,kind)];
   }):[];
   // Keep planning without doses separate from ADR candidates. Same verified Basis and work store.
   const planningOnly=basis&&scienceState==="MATCHES_CURRENT"&&sg&&seasonal&&retained?.manager_production_evidence&&
     retained.manager_production_science?.selection?.length&&Array.isArray(retained.manager_production_science?.result?.candidates)&&
     (retained.manager_production_evidence.result?.seasonal_ref?.fact_id??null)===(v?.fact_id??null)
     ?(["SOWING","BASE_FERTILIZATION","TOP_DRESSING","IRRIGATION"] as const)
       .filter(kind=>!retained.manager_production_science.result.candidates.some((candidate:any)=>candidate.measure?.kind===kind))
       .map(kind=>({...prepareSourceBoundMeasureV1(p,basis,kind,undefined,true),planning_only:true})): [];
   // Manager may compare an exact, already authorized scientific candidate in
   // a proposed work window BEFORE saving it. The same Asset arithmetic used
   // for saved work is reused, and no work, allocation or scientific input changes.
   const proposedScenario=()=> {
     if(!q.scenario_candidate_id||!q.scenario_basis_fact_id||!q.scenario_start||!q.scenario_end)return null;
     const matches=sourceBoundTemplates.filter(t=>t.binding.science_candidate_id===q.scenario_candidate_id&&t.binding.basis_fact_id===q.scenario_basis_fact_id);
     const candidate=matches.length===1?matches[0]:null;
     if(!candidate||savedSourceScopeUnavailable)return {status:"EXACT_CURRENT_CANDIDATE_REQUIRED",action_authority:false};
     const window={start_date:q.scenario_start,end_date:q.scenario_end};
     const draft={program_fact_id:p.fact_id,basis_fact_id:candidate.binding.basis_fact_id,production_measure:candidate.measure,
       production_measure_summary:summarizeProductionMeasureV1(candidate.measure,candidate.seed_requirement_seeds),
       production_source_binding:candidate.binding,declared_work_window:window};
     const comparison=resourceComparison(draft);
     return {status:comparison?"COMPARISON_ONLY":sharedResources?"NO_RECORD":"NOT_AUTHORIZED",
       program_fact_id:p.fact_id,basis_fact_id:candidate.binding.basis_fact_id,candidate_id:q.scenario_candidate_id,
       binding:candidate.binding,measure:candidate.measure,window,resource_anchor_field_id:resourceAnchor,resource_source_fact_id:sharedResources?.fact_id??null,
       comparison,capacity_comparison:capacityComparison(draft),semantics:"UNSAVED_MANAGER_WINDOW_RESOURCE_COMPARISON_ONLY",action_authority:false};
   };
   const resourceReview=(x:typeof measureRecords[number])=>{
     const savedAnchor=x.draft.resource_anchor_field_id??null,savedSource=x.draft.resource_source_fact_id??null;
     const status=!savedSource?"NOT_CAPTURED":!sharedResources?"NOT_AUTHORIZED":savedAnchor!==resourceAnchor?"RESOURCE_ANCHOR_CHANGED":!sharedResources.fact_id?"RESOURCE_SOURCE_MISSING":savedSource!==sharedResources.fact_id?"RESOURCE_SOURCE_CHANGED":"CURRENT_RESOURCE_VERSION";
     return {status,saved_anchor_field_id:savedAnchor,saved_source_fact_id:savedSource,current_anchor_field_id:resourceAnchor,current_source_fact_id:sharedResources?.fact_id??null};
   };
   // Compare an updated candidate at the saved work's dates, without writing
   // or replacing the original work. These dates do not establish feasibility.
   const currentSowingCandidateComparison=(x:typeof measureRecords[number])=>{
     const {draft}=x,window=draft.declared_work_window;
     const id=draft.production_source_binding?.science_candidate_id;
     if(!id||!window||draft.production_measure?.kind!=="SOWING"||draft.program_fact_id!==p.fact_id||draft.basis_fact_id===basis?.fact_id)return null;
     const candidate=sourceBoundTemplates.find(t=>t.measure.kind==="SOWING"&&t.binding.science_candidate_id===id);
     if(!candidate)return null;
     const comparison=resourceComparison({program_fact_id:p.fact_id,production_measure:candidate.measure,
       production_measure_summary:summarizeProductionMeasureV1(candidate.measure,candidate.seed_requirement_seeds),production_source_binding:candidate.binding,declared_work_window:window});
     if(!comparison?.seed_comparison)return null;
     return {basis_fact_id:candidate.binding.basis_fact_id,resource_source_fact_id:comparison.source_fact_id,
       window,window_semantics:"SAVED_WORK_DATES_SCENARIO_ONLY",seed_comparison:comparison.seed_comparison,action_authority:false};
   };
   const currentFertilizerCandidateComparison=(x:typeof measureRecords[number])=>{
     const {draft}=x,window=draft.declared_work_window,kind=draft.production_measure?.kind;
     const id=draft.production_source_binding?.science_candidate_id;
     if(!id||!window||(kind!=="BASE_FERTILIZATION"&&kind!=="TOP_DRESSING")||draft.program_fact_id!==p.fact_id||draft.basis_fact_id===basis?.fact_id)return null;
     const candidate=sourceBoundTemplates.find(t=>t.measure.kind===kind&&t.binding.science_candidate_id===id);
     if(!candidate)return null;
     const comparison=resourceComparison({program_fact_id:p.fact_id,production_measure:candidate.measure,
       production_measure_summary:summarizeProductionMeasureV1(candidate.measure),production_source_binding:candidate.binding,declared_work_window:window});
     if(!comparison)return null;
     const stock=comparison.stock_comparison;
     return {basis_fact_id:candidate.binding.basis_fact_id,resource_source_fact_id:comparison.source_fact_id,window,
       window_semantics:"SAVED_WORK_DATES_SCENARIO_ONLY",action_authority:false,required_kg:stock.required_kg,declared_count_kg:stock.declared_count_kg,gap_kg:stock.gap_kg,
       actual_available_kg:stock.actual_available_kg,actual_gap_kg:stock.actual_gap_kg};
   };
   const sowingWindowScope={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:field,season_id:p.payload.season_id};
   const currentSowingTimeWindows=currentSowingWindows(currentPreview?.sowing_window_reference,sowingWindowScope,p.fact_id,season.start_date,season.end_date,Date.now());
   const originalSowingSupport=new Map<string,boolean>();
   for(const x of measureRecords){
    const d=x.draft;
    if(d.program_fact_id!==p.fact_id||d.season_id!==p.payload.season_id||d.production_measure?.kind!=="SOWING"||d.production_source_binding?.science_candidate_id!=="SOWING_REFERENCE"||!d.declared_work_window)continue;
    // The exact original Basis was already replayed by decode, not the
    // latest Basis of another work. Historical reference only.
    const original=replayedMeasureBases.get(d.basis_fact_id);
    if(!original||original.fact_id!==d.basis_fact_id||original.basis.program_fact_id!==p.fact_id)continue;
    const raw=original.basis.manager_production_science?.result?.results?.sowing;
    const oldWindows=currentSowingWindows(raw,sowingWindowScope,p.fact_id,season.start_date,season.end_date,Date.parse(original.basis.decision_time));
    originalSowingSupport.set(x.fact_id,overlapsSowingWorkDateV1(d.declared_work_window,oldWindows));
   }
   const sowingTiming={original_support_by_work:originalSowingSupport,current_windows:currentSowingTimeWindows};
   const autonomousStates=await readAutonomousReferenceWorkStatesV1(c,a,p,measureRecords);
   const autonomousStatus=bg&&!savedSourceScopeUnavailable?(await readNativeAutonomousStatusV1(c,a,p)??(isolatedAutonomousModel?await readIsolatedAutonomousModelStatusV1(isolatedAutonomousModel,a,p):null)):null;
   const linkedReviews=measureRecords.length?await listMeasureReviewsV1(c,measureScope,program):new Map();
   const productionMeasures=await Promise.all(measureRecords.map(async x=>{
     const saved=await recordProductionMeasureFeedbackV1(c,measureScope,program,x.fact_id,undefined,measurePorts,false,measureRecords);
     // Only project the decision and exact successor already present in this
     // authorized plan read. No date is inferred from the most recent draft.
     const review=linkedReviews.get(x.fact_id);
     const latestDecision=review?.events.slice().reverse().find(e=>e.input.action!=="RECHECK");
     const successorId=latestDecision?.input.action==="REVISE"?latestDecision.input.successor_id:
       !review&&saved?.feedback.decision==="REVISE"?saved.feedback.successor_work_fact_id:null;
     const successor=successorId?measureRecords.find(n=>n.fact_id===successorId&&n.draft.season_id===x.draft.season_id&&
       n.draft.production_measure?.kind===x.draft.production_measure?.kind):undefined;
     const managerReviewSummary={decision_reason:latestDecision?.input.note??saved?.feedback.reason??null,
       successor:successor?{fact_id:successor.fact_id,window:successor.draft.declared_work_window??null}:null};
     return {fact_id:x.fact_id,manager_review_status:review?.state.status??null,manager_review_summary:managerReviewSummary,program_fact_id:x.draft.program_fact_id,basis_fact_id:x.draft.basis_fact_id,measure:x.draft.production_measure,summary:x.draft.production_measure_summary,source_binding:x.draft.production_source_binding??null,capacity_comparison:capacityComparison(x.draft),resource_comparison:resourceComparison(x.draft),current_sowing_candidate_comparison:saved?null:currentSowingCandidateComparison(x),current_fertilizer_candidate_comparison:saved?null:currentFertilizerCandidateComparison(x),resource_review:resourceReview(x),resource_anchor_field_id:x.draft.resource_anchor_field_id??null,resource_source_fact_id:x.draft.resource_source_fact_id??null,window:x.draft.declared_work_window??null,window_semantics:x.draft.work_window_semantics??null,resource_need:x.draft.declared_resource_need??null,resource_semantics:x.draft.resource_need_semantics??null,responsible_party:x.draft.responsible_party,reason:x.draft.reason,autonomous_reference:autonomousStates.get(x.fact_id)??null,...(x.draft.autonomous_creation?.manual_request?{manual_request:x.draft.autonomous_creation.manual_request,manual_request_window:x.draft.autonomous_creation.conditional_window,manual_request_resource_ref:x.draft.autonomous_creation.resource_source_ref,manual_request_semantics:'SYSTEM_REQUEST_FOR_HUMAN_EXECUTION_TEST_ONLY',actual_consumption:null}:{}),status:autonomousStates.has(x.fact_id)?"AUTONOMOUS_REFERENCE_"+autonomousStates.get(x.fact_id)!.state:saved?"MANAGER_FEEDBACK_RECORDED":x.draft.program_fact_id===p.fact_id?"CURRENT_VERSION_DRAFT":"PREVIOUS_VERSION_DRAFT",feedback:saved?{fact_id:saved.fact_id,...saved.feedback}:null,actual_result:null,action_authority:false};
   }));
   const retainedProduction=retained?.manager_production_evidence?.result;
   // Reuse the current preview's display-only projector, but only over the
   // exact retained science already replayed and authorized for this plan.
   const retainedReference=basis&&retainedProduction&&!retained?.manager_nmin_historical_only&&
     retainedScience?.result?.program_fact_id===p.fact_id&&retainedScience.result.results
      ?productionReferenceSummary(retainedScience.result.results,p.fact_id):null;
   const savedScienceReference=retainedReference&&Number.isSafeInteger(referenceReadUntil)&&referenceReadUntil>Date.now()?{basis_fact_id:basis!.fact_id,program_fact_id:p.fact_id,
     read_valid_until_ms:referenceReadUntil,
     decision_time:retained!.decision_time,reference_summary:retainedReference,
     test_only:true,production_eligible:false,action_authority:false}:null;
   const productionBasis=retainedProduction?{basis_fact_id:basis!.fact_id,input_sha256:retainedProduction.input_sha256,seasonal_fact_id:retainedProduction.seasonal_ref?.fact_id??null,historical_refs:retainedProduction.historical_records.map((h:any)=>({season_id:h.season_id,fact_id:h.fact_id})),seasonal_state:!sg?"NOT_CHECKED":(retainedProduction.seasonal_ref?.fact_id??null)===(v?.fact_id??null)?"MATCHES_CURRENT":"SOURCE_CHANGED_REEVALUATION_REQUIRED",history_state:!retainedProduction.historical_records.length?"NOT_SELECTED":!historical?"NOT_CHECKED":retainedProduction.historical_records.some((h:any)=>h.season_id===historical.season_id&&h.fact_id===historical.fact_id)?"SELECTED_SOURCE_MATCHES":"SELECTED_SOURCE_DIFFERS",science_state:scienceState,reassessment_required:scienceState!=="MATCHES_CURRENT",scientific_qualification:"NOT_ESTABLISHED"}:null;
   const refs=(...values:(string|null|undefined)[])=>values.filter((x):x is string=>!!x);
   const measure=(code:string,status:string,source_fact_ids:string[],resource_need:unknown=null)=>({code,status,source_fact_ids,resource_need,scientific_window:null,actual_result:null,action_authority:false});
   const candidateMeasures=(retained?.manager_soil_diagnosis?.result?.candidate_work??[]).filter((w:any)=>w.kind==="SOIL_LAB_FOLLOWUP"&&w.status==="CANDIDATE_ONLY"&&w.dispatch_authority===false).map((w:any)=>({...measure(w.kind,"SCIENTIFIC_REFERENCE_CANDIDATE_ONLY",refs(basis?.fact_id,w.source_confirmation_fact_id),{requested_tests:w.requested_tests}),sample_id:w.sample_id,row_number:w.row_number,reason_code:w.reason_code,requires_representative_sample_confirmation:w.requires_representative_sample_confirmation,reference_result_sha256:retained.manager_soil_diagnosis.result_sha256,reference_candidate:{reference_result_sha256:retained.manager_soil_diagnosis.result_sha256,sample_id:w.sample_id,row_number:w.row_number,source_confirmation_fact_id:w.source_confirmation_fact_id},linked_work_fact_ids:works.filter(x=>x.basis_fact_id===basis?.fact_id&&x.reference_candidate_binding!==null&&x.reference_candidate_binding.sample_id===w.sample_id&&x.reference_candidate_binding.row_number===w.row_number&&x.reference_candidate_binding.source_confirmation_fact_id===w.source_confirmation_fact_id&&x.reference_candidate_binding.reference_result_sha256===retained.manager_soil_diagnosis.result_sha256).map(x=>x.fact_id)}));
   const declaredMeasures=(phase:string)=>productionMeasures.filter(x=>!x.autonomous_reference&&x.summary?.phase===phase).map(x=>({...measure(x.measure!.kind,x.status,refs(x.fact_id,x.program_fact_id,x.basis_fact_id,x.feedback?.fact_id,x.feedback?.successor_work_fact_id),x.resource_need),declared_measure:x.measure,source_binding:x.source_binding,capacity_comparison:x.capacity_comparison,resource_comparison:x.resource_comparison,declared_quantity:x.summary?.declared_quantity??null,quantity_unit:x.summary?.quantity_unit??null,manager_declared_window:x.window,window_semantics:x.window_semantics,responsible_party:x.responsible_party,feedback:x.feedback}));
   // Trace authority alone is NOT display authority. Use the original native
   // display grant and service; disclose values only if it returns the exact
   // pair already selected by this Program Basis. Never use a new/latest pair.
   const trace=retained?.source_trace?.mcft;
   let mcftReference:Record<string,unknown>={status:trace?"INDEPENDENT_DISPLAY_UNAVAILABLE":"NO_EXACT_BASIS_PAIR",scientific_qualification:"NOT_ESTABLISHED",action_authority:false};
   if(trace&&nativeTwin){
     const geo=await grant("READ_FIELD_GEOMETRY");
     if(geo){
       try{
         const display=await readAuthorizedManagerNativeTwinV1(authority,geo,nativeTwin),n=display.native;
         const scope=n.request_scope as Record<string,unknown>|undefined,stateRecord=n.state_record as Record<string,unknown>|undefined,forecastRecord=n.forecast_record as Record<string,unknown>|undefined;
         const sameScope=(["tenant_id","project_id","group_id","field_id","season_id","zone_id"] as const).every(k=>scope?.[k]===trace.scope[k]);
         if(sameScope&&n.runtime_chain_id===trace.runtime_chain_id&&stateRecord?.object_ref===trace.state_record.object_ref&&stateRecord?.object_hash===trace.state_record.object_hash&&forecastRecord?.object_ref===trace.forecast_record.object_ref&&forecastRecord?.object_hash===trace.forecast_record.object_hash){
           const forecast=n.forecast as Record<string,unknown>|undefined,points=forecast?.points;
           const state=n.state as Record<string,unknown>|undefined;
           const decimal=(v:unknown)=>typeof v==="string"&&/^(0|[1-9][0-9]*)\.[0-9]{6}$/.test(v)?v:null;
           if(Array.isArray(points)&&points.length===72){
             const series=points.map((v:any)=>({horizon_hour:v.horizon_hour,target_time:v.target_time,storage_mean_mm:decimal(v.storage_mean_mm),depletion_from_field_capacity_mm:decimal(v.depletion_from_field_capacity_mm)}));
             if(series.every((v:any,i:number)=>v.horizon_hour===i+1&&typeof v.target_time==="string"&&v.storage_mean_mm!==null&&v.depletion_from_field_capacity_mm!==null)){
               await display.assertPolicyCurrent();addCheck(display.assertCurrent);
               mcftReference={status:"EXACT_TEST_ONLY_ZONE_FORECAST_REFERENCE",basis_fact_id:basis!.fact_id,scope:trace.scope,approval_ref:display.approval_ref,state_record:trace.state_record,forecast_record:trace.forecast_record,initial_storage_mm:decimal(state?.storage_mm),forecast_points:series,semantics:"SIMULATED_ZONE_REFERENCE_NOT_ACTUAL_FIELD_DEMAND",scientific_qualification:"NOT_ESTABLISHED",freshness:"NOT_ESTABLISHED",gross_irrigation_requirement_mm:null,action_authority:false};
             }
           }
         }else mcftReference={status:"DISPLAY_PAIR_DIFFERS_FROM_BASIS",scientific_qualification:"NOT_ESTABLISHED",action_authority:false};
       }catch(e){if(!(e instanceof ManagerAuthorityErrorV1))throw e;}
     }
   }
   // Read-only review tasks. Never reinterpret a previous work or manager note as a new plan.
   const review=(kind:string)=>{
    const templates=sourceBoundTemplates.filter(t=>t.measure.kind===kind&&t.binding.science_candidate_id);
    const active=productionMeasures.filter(x=>x.status==="CURRENT_VERSION_DRAFT"&&x.measure?.kind===kind);
    const changed=scienceState==="SOURCE_CHANGED_REASSESSMENT_REQUIRED"||productionBasis?.seasonal_state==="SOURCE_CHANGED_REEVALUATION_REQUIRED";
    const work=active.map(x=>{
     const seed=x.resource_comparison?.seed_comparison;
     const gap=seed?.actual_gap_seeds??null;
     const stock=x.resource_comparison?.stock_comparison;
     const reason=gap!==null&&gap>0?"SEED_SHORTFALL":
      x.capacity_comparison?.status==="EXCEEDS_DECLARED_CAPACITY"?"WATER_CAPACITY":
      stock?.status==="EXCEEDS_DECLARED_COUNT"?"DECLARED_STOCK_SHORTFALL":
      x.resource_review.status==="RESOURCE_SOURCE_CHANGED"||x.resource_review.status==="RESOURCE_ANCHOR_CHANGED"?"RESOURCE_CHANGED":
      kind==="SOWING"&&gap===null?"SEED_UNKNOWN":null;
     const resource_advisory=planResourceAdvisoryV1(x.resource_comparison,x.resource_review.status);
     return {work_fact_id:x.fact_id,window:x.window,reason,resource_advisory,actual_gap_seeds:gap,
      saved_resource:x.resource_review.saved_source_fact_id,current_resource:x.resource_review.current_source_fact_id,
      review_basis:x.basis_fact_id!==basis?.fact_id&&templates.length>0};
    });
    const sowingWindows=kind==="SOWING"&&!changed&&scienceState==="MATCHES_CURRENT"&&
     templates.some(t=>t.binding.science_candidate_id==="SOWING_REFERENCE")&&
     currentPreview?.candidates?.some((t:any)=>t.candidate_id==="SOWING_REFERENCE")&&
     currentPreview?.results?.sowing?.status==="REFERENCE_CANDIDATE"&&Array.isArray(currentPreview.results.sowing.reasons)&&!currentPreview.results.sowing.reasons.includes("NO_SUPPORTED_SOWING_WINDOW")
     ?currentSowingWindows(retainedScience?.result?.results?.sowing,{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:field,season_id:p.payload.season_id},p.fact_id,season.start_date,season.end_date,Date.now()):[];
    return {kind,program_fact_id:p.fact_id,basis_fact_id:basis?.fact_id??null,sowing_windows:sowingWindows,
     science:changed?"REASSESS":templates.length?"REVIEW_CANDIDATES":"UNASSESSED",
     candidates:changed?[]:templates.map(t=>t.binding.science_candidate_id),work,action_authority:false};
   };
   const stageDeclarations=season.status==="ACTIVE"&&season.start_date&&season.end_date?await listManagerActiveSeasonThermalDeclarationsV1(c,a):null;
   const stageContext=stageDeclarations&&catalog.programs.filter(x=>x.payload.season_id===p.payload.season_id).length===1
     ?await readThermal(req,c,a,addCheck,season,p,p.payload.manager_reported_sowing!==undefined?p.payload.manager_reported_sowing:stageDeclarations.sowing[season.season_id]??null):null;
   const stageReview=projectManagerFopStageReviewV1({context:stageContext,
     scope:{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:field,season_id:p.payload.season_id},
     program_fact_id:p.fact_id,basis_fact_id:basis?.fact_id??null,as_of:new Date().toISOString(),
     candidates:sourceBoundTemplates.flatMap(t=>t.binding.science_candidate_id?[{candidate_id:t.binding.science_candidate_id,kind:t.measure.kind}]:[]),
     work:productionMeasures.flatMap(x=>x.status==="CURRENT_VERSION_DRAFT"&&x.measure?[{work_fact_id:x.fact_id,kind:x.measure.kind}]:[])});
   const phases=[
     {phase:"PREPARATION",objective:"ESTABLISH_FIELD_AND_PRODUCTION_BASIS",measures:[measure("VERIFY_ARABLE_AREA",areaStatus,refs(p.fact_id,land?.fact_id)),measure("REVIEW_HISTORICAL_PRODUCTION",historyStatus,refs(historical?.fact_id)),measure("REVIEW_SOIL_AND_SCIENTIFIC_BASIS",science?"REFERENCE_ONLY":"AWAITING_BASIS",refs(science?.basis_fact_id)),...candidateMeasures,...works.map(x=>({...measure(x.measure,x.effective_status==="MANAGER_FEEDBACK_RECORDED"?x.effective_status:x.status,refs(x.fact_id,x.program_fact_id,x.basis_fact_id,x.feedback?.fact_id,x.feedback?.successor_basis_fact_id),x.resource_need),feedback:x.feedback,reference_candidate_binding:x.reference_candidate_binding,manager_declared_window:x.window,window_semantics:x.window_semantics,expected_deliverable:x.expected_deliverable,responsible_party:x.responsible_party}))]},
     {phase:"SOWING",reviews:[review("SOWING")],objective:"PREPARE_SEED_AND_ESTABLISH_SOWING_CONDITIONS",measures:[measure("VERIFY_SEED_AND_LOT",seed?"DECLARATION_AVAILABLE_NOT_QUALIFIED":"AWAITING_SEED",refs(seed?v?.fact_id:null)),measure("ASSESS_SOWING_CONDITIONS","AWAITING_APPLICABLE_SCIENCE",refs(science?.basis_fact_id)),...declaredMeasures("SOWING")]},
     {phase:"CROP_MANAGEMENT",reviews:["BASE_FERTILIZATION","TOP_DRESSING","IRRIGATION"].map(review),objective:"ASSESS_NUTRITION_WATER_AND_CROP_CONDITIONS",measures:[measure("ASSESS_NUTRITION","AWAITING_APPLICABLE_SCIENCE",refs(science?.basis_fact_id)),measure("ASSESS_IRRIGATION_AND_SUPPLY",water?.declared_supply?.status==="CALCULATED_DECLARED_CAPACITY"?"DECLARED_CAPACITY_ONLY":"AWAITING_SUPPLY",refs(water?v?.fact_id:null,science?.basis_fact_id),{declared_capacity:water?.declared_supply??null,required:null,actual_available:null}),...declaredMeasures("CROP_MANAGEMENT")]},
     {phase:"HARVEST",objective:"ESTABLISH_HARVEST_TARGET_AND_MEASUREMENT_BASIS",measures:[measure("REVIEW_TARGET_AND_HARVEST_MEASUREMENT","AWAITING_ACTUAL_HARVEST",refs(p.fact_id,historical?.fact_id))]}
   ];
   const measureWriteAvailable=await canMeasureWrite(token,a,addCheck);
   current();
   return {...p,production_plan:{...(additionalDraft?.field(a.field_id)?{measure_write_available:measureWriteAvailable}:{}),...(savedSourceScopeUnavailable?{saved_source_scope_unavailable:true}:{}),semantics:"CURRENT_DECLARATIONS_AND_EXACT_WORK_READBACK_NOT_SCIENTIFIC_PLAN",program_fact_id:p.fact_id,season_id:p.payload.season_id,season_period:{start_date:season.start_date??null,end_date:season.end_date??null,semantics:"REGISTERED_SEASON_PERIOD_NOT_ACTION_WINDOW"},targets:p.payload.targets??null,
     sources:{seasonal_status:!sg?"NOT_AUTHORIZED":!seasonal?"SEASON_PERIOD_UNKNOWN":v?"RECORDED_DECLARATION":"NO_RECORD",seasonal_fact_id:v?.fact_id??null,archive_status:!archiveRef?"NOT_SELECTED":!ag?"NOT_AUTHORIZED":archive?.is_current?"SELECTED_CURRENT_DECLARATION":"SELECTED_RETAINED_VERSION",archive:archive?{fact_id:archive.fact_id,occurred_at:archive.occurred_at,is_current:archive.is_current,arable_boundary_current:archive.arable_boundary_current,water_facilities:archive.water_facilities?.map(f=>({facility_ref:f.facility_ref,water_source:f.water_source,flow_m3_per_h:f.flow_m3_per_h,valid_from:f.valid_from,valid_until:f.valid_until}))??null,legal_entitlement:archive.legal_entitlement,shared_allocation:archive.shared_allocation}:null,history_status:historyStatus,history_operating_reference_only:operatingOnlyHistory,historical,prior_operating_reference:priorOperatingReference,operating_summary:operatingSummary,season_close:seasonClose,basis_status:!bg?"NOT_AUTHORIZED":basis?"EXACT_REFERENCE_ONLY":"NO_RECORD",work_status:!bg?"NOT_AUTHORIZED":"READ",science,production_basis:productionBasis,production_science:retained?.manager_nmin_historical_only?null:retained?.manager_production_science??null,current_science_preview:currentScience,seasonal_science_baseline:managerSeasonalScienceBaselineV1({program_fact_id:p.fact_id,season_id:p.payload.season_id,crop_code:p.payload.crop_code,planned_area_ha:planned,season_start:season.start_date??null,season_end:season.end_date??null,preview:currentScience}),science_capture_availability:scienceCaptureAvailability,saved_science_reference:savedScienceReference,mcft_reference:mcftReference,stage_review:stageReview},
     land:{planned_area_ha:planned,declared_arable:land,status:areaStatus},seed,water,works,production_measures:productionMeasures,...(autonomousStatus?{autonomous_status:autonomousStatus}:{}),affected_work_review:projectManagerAffectedWorkV1(p.fact_id,productionMeasures,currentPreview,sowingTiming),shared_resources:sharedResources?{...sharedResources,status:sharedResources.fact_id?"READABLE_CURRENT":"NO_RECORD"}:{anchor_field_id:resourceAnchor,fact_id:null,resources:[],implementation_inputs:null,status:"NOT_AUTHORIZED",allocation:"NOT_ESTABLISHED",action_authority:false},source_bound_measure_templates:sourceBoundTemplates,planning_only_drafts:planningOnly,...(q.scenario_candidate_id?{proposed_resource_scenario:proposedScenario()}:{}),...(retained?.manager_production_science&&!retained.manager_nmin_historical_only?{science_reference:retained.manager_production_science}:{}),phases,test_only:true,production_eligible:false,action_authority:false}};
 }));
 app.post(prefix+"/decision-bases",{bodyLimit:4096},(req,reply)=>run(req,reply,"CAPTURE_DECISION_BASIS",(c,a,current,addCheck)=>{
   const b=exact.parse(req.body);
   return captureManagerDecisionTimeBasisV1(c,a,b.program_id,b.program_fact_id,b.request_id,current,sourceConfig(req,c,addCheck),b.soil_report?{selection:b.soil_report,read:soilReader(req,c,a,addCheck)}:undefined,b.production_evidence);
 }));
 app.get(prefix+"/programs/:program_id/versions/:version_id/decision-bases",(req,reply)=>run(req,reply,"READ_DECISION_BASIS",(c,a,current,addCheck)=>
   readLatestManagerProgramBasisV1(c,a,(req.params as any).program_id,(req.params as any).version_id,sourceConfig(req,c,addCheck),soilReader(req,c,a,addCheck))));
 app.get(prefix+"/decision-bases/:fact_id",(req,reply)=>run(req,reply,"READ_DECISION_BASIS",(c,a,current,addCheck)=>
   readManagerDecisionTimeBasisV1(c,a,(req.params as any).fact_id,sourceConfig(req,c,addCheck),soilReader(req,c,a,addCheck))));
}
