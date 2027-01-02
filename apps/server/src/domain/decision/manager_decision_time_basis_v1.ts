import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { CanonicalFactVisibilityMetadataRepositoryV1 } from "../../repositories/field_twin_read_model/canonical_fact_visibility_metadata_repository_v1.js";
import { readCustomerNativeRuntimeSnapshotV1 } from "../../repositories/field_twin_read_model/postgres_customer_native_runtime_read_repository_v1.js";
import { canonicalUtcInstantV1 } from "../field_twin_read_model/cursor_contracts_v1.js";
import { loadManagerNativeReviewBasisV1, readManagerNativeReviewJournalV1 } from "../../routes/manager_native_review_v1.js";
import { projectRecordedScientificResultV1 } from "../../product_projection/customer/manager_scientific_result_v1.js";
import { digest } from "../field/soil_csv_p2_v1.js";
import { projectFieldProgramDeclaredContextV1 } from "../../context/field_program_context_projection_v1.js";
import { contextSnapshotV1Schema } from "../../contracts/canonical_context_v1.js";
import {evaluateProductionScienceV1,withDeclaredSoilScienceReaderV1,type ProductionScienceReaderV1} from "./manager_production_science_v1.js";
import {managerSoilReportSelectionV1,type ManagerSoilReportSelectionV1,type ManagerSoilReportReaderV1,type ManagerConfirmedSoilReportRowV1} from "../field/manager_confirmed_soil_report_v1.js";
import type { ManagerAuthorityV1 } from "../../auth/manager_authority_v1.js";
import {projectManagerWorkDependencyReferencesV1} from '../program/manager_autonomous_season_plan_v1.js';
import {reviewedSowingSeedDemandV1,type AutonomousWorkOriginV1} from "../program/preseason_soil_work_draft_v1.js";
import { ProgramHoldV1, readExactManagerProgramV1, readCurrentManagerProgramV1, type ProgramFactV1 } from "../program/manager_field_program_v1.js";

import type {ManagerThermalReadScopeV1,ManagerRetainedThermalSourceV1} from "../program/manager_season_thermal_progress_v1.js";

const source="manager/decision-time-basis/v1";
const missing=["MCFT_STATE","MCFT_FORECAST","MCFT_SCENARIO","ADR_APPLICABILITY","EVIDENCE_QUALIFICATION","POLICY","ACTION_WINDOW","RESOURCE_AVAILABILITY"] as const;
// A trusted composition selects existing native objects. No browser-supplied
// authority, no implicit display-to-decision permission, no scientific calculation.
const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const sha=z.string().regex(/^sha256:[a-f0-9]{64}$/);
const hex=z.string().regex(/^[a-f0-9]{64}$/);
const instant=z.string().datetime({offset:true});
const adrRef=z.object({kind:z.literal("ApplicabilityAssessment"),logical_id:z.string().min(1).max(256),version:z.string().min(1).max(256),semantic_hash:sha}).strict();
const rightsGrantRef=adrRef.extend({kind:z.literal("RightsGrant")});
const rightsProofSchema=z.object({checked_at:instant,rights_grant_refs:z.array(rightsGrantRef).min(1).max(256)}).strict();
export type ManagerAdrTraceRightsV1=z.infer<typeof rightsProofSchema>;
const selectionSchema=z.object({
 purpose:z.literal("TEST_ONLY_TRACE_CAPTURE_AND_READ"),approval_ref:id,actor_id:id,mapping_version:z.string().min(1),
 valid_from:instant,valid_until:instant,
 scope:z.object({tenant_id:id,project_id:id,group_id:id,field_id:id,season_id:id,zone_id:id}).strict(),
 mcft:z.object({runtime_chain_id:z.string().regex(/^test:[A-Za-z0-9_.:-]{8,160}$/),exact_pair:z.object({
 state_record_ref:z.string().regex(/^mcft_customer_state_[a-f0-9]{24}$/),state_record_hash:sha,
 forecast_record_ref:z.string().regex(/^mcft_customer_forecast_[a-f0-9]{24}$/),forecast_record_hash:sha}).strict()}).strict().optional(),
 adr:z.object({review_id:id,basis_sha256:hex,journal_sha256:hex,assessment_refs:z.array(adrRef).min(1).max(64)}).strict().optional(),
}).strict();
export type ManagerBasisSourceSelectionV1=z.infer<typeof selectionSchema>;
export const managerProductionEvidenceSelectionV1=z.object({
 seasonal_fact_id:id.nullable(),
 historical:z.array(z.object({season_id:id,fact_id:id}).strict()).max(8)
}).strict().refine(x=>new Set(x.historical.map(h=>h.season_id)).size===x.historical.length);
export type ManagerProductionEvidenceSelectionV1=z.infer<typeof managerProductionEvidenceSelectionV1>;
export type ManagerWeatherTraceV1={
 source:"OPEN_METEO_FORECAST_GRID"|"MET_NORWAY_LOCATION_FORECAST_GRID";semantics:"MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS";
 field_id:string;season_id:string;program_fact_id:string;boundary_version:string;boundary_sha256:string;
 retrieved_at:string;from_utc:string;until_utc:string;result_sha256:string;source_selection_sha256?:string;source_valid_until?:string;
 season_overlap:"OVERLAP"|"OUTSIDE"|"UNKNOWN";action_authority:false;
};
export type ManagerSatelliteTraceV1={
 source:"CDSE_SENTINEL_2_L2A";field_id:string;season_id:string;program_fact_id:string;
 boundary_version:string;boundary_sha256:string;receipt_sha256s:string[];source_selection_sha256?:string;
 rows:{scene_id:string;sensing_time_utc:string;status:string;statistics_sha256:string}[];
 season_overlap:"OVERLAP"|"OUTSIDE"|"UNKNOWN";scientific_qualification:"NOT_ESTABLISHED";action_authority:false;
};
export type ManagerBasisSourcesV1={
 // Separate trusted manual-report permission; old reference notes never
 // acquire this permission. Evidence remains manager-declared.
 manualWorkRequestCurrent?:(authorization:ManagerAuthorityV1,program:ProgramFactV1,work_id:string,origin:AutonomousWorkOriginV1)=>boolean;
 // Optional, retained-only MCFT source read through the existing trusted
 // composition. Never default-enable or infer access from Program read.
 seasonThermalHistory?:{
   read:(authorization:ManagerAuthorityV1,scope:ManagerThermalReadScopeV1)=>Promise<ManagerRetainedThermalSourceV1|null>;
   // Must be a synchronous exact true; a Promise is not a current
   // authorization proof during the transaction/commit recheck.
   assertCurrent:(authorization:ManagerAuthorityV1,scope:ManagerThermalReadScopeV1,source:ManagerRetainedThermalSourceV1)=>true;
 };
 satelliteTrace?:(a:ManagerAuthorityV1,p:ProgramFactV1)=>Promise<ManagerSatelliteTraceV1|null>;
 weatherTrace?:(a:ManagerAuthorityV1,p:ProgramFactV1)=>Promise<ManagerWeatherTraceV1|null>;
 // Existing trusted source composition only; absent means no qualified inputs.
 readProductionScienceInputs?:ProductionScienceReaderV1;
 // Scoped registry admission only for current calculation, never historical replay.
 cropScienceEnabled?:(a:ManagerAuthorityV1,p:ProgramFactV1)=>Promise<boolean>;
 // Request-scoped authorized source reader; never supplied by a browser or a default grant.
 readProductionEvidence?:(a:ManagerAuthorityV1,p:ProgramFactV1,cutoff:string,selection:ManagerProductionEvidenceSelectionV1,mode:"CAPTURE"|"REPLAY")=>Promise<unknown>;
 // W3 is a trusted isolated research target, not a new field grant.
 w3ReferenceEnabled?:(a:ManagerAuthorityV1)=>boolean;
 historicalProductionAllowed?:(a:ManagerAuthorityV1,season:string)=>boolean;
 select:(a:ManagerAuthorityV1,program:ProgramFactV1)=>Promise<unknown>|unknown;
 // Existing explicitly retained selections may authorize historical readback.
 retained?:(a:ManagerAuthorityV1,program:ProgramFactV1)=>Promise<unknown[]>|unknown[];
 // On the independent customer path require exact original crop-review/linked follow-up in the same saved program.
 requireAdrPlanLink?:true;
 // Must independently authorize retention AND read of these exact native ADR
 // refs, with current source rights. A08 display alone is not this permission.
 authorizeAdrTrace?:(a:ManagerAuthorityV1,selection:ManagerBasisSourceSelectionV1)=>Promise<ManagerAdrTraceRightsV1|null>|ManagerAdrTraceRightsV1|null;
 // Product composition calls the exact ADR W2 consumer for explicitly isolated test targets only; null otherwise.
 evaluateSoilAcidity?:(a:ManagerAuthorityV1,program:ProgramFactV1,report:ManagerConfirmedSoilReportRowV1)=>Promise<unknown>|unknown;
};
const scopeKeys=["tenant_id","project_id","group_id","field_id"] as const;
const nativeRecord=z.object({object_ref:id,object_hash:sha,source_fact_ref:id,logical_time:instant}).strict();
const mcftTraceSchema=z.object({scope:selectionSchema.shape.scope,runtime_chain_id:z.string(),state_record:nativeRecord,forecast_record:nativeRecord,
 visibility_epoch_id:id,semantics:z.literal("TEST_ONLY_NATIVE_PAIR_TRACE_NOT_DECISION_QUALIFIED"),freshness:z.literal("NOT_ESTABLISHED"),action_authority:z.literal(false)}).strict();
const adrTraceSchema=z.object({review_id:id,basis_sha256:hex,journal_sha256:hex,assessment_refs:z.array(adrRef).min(1).max(64),recorded_at:instant,
 semantics:z.literal("HISTORICAL_RECORDED_APPLICABILITY_NOT_CURRENT_DECISION_QUALIFICATION"),rights_proof:rightsProofSchema,action_authority:z.literal(false)}).strict();
const traceSchema=z.object({approval_ref:id,selection_identity:hex,mcft:mcftTraceSchema.nullable(),adr:adrTraceSchema.nullable(),authority_state:z.literal("TRACE_ONLY"),action_authority:z.literal(false)}).strict();
function selectionIdentity(g:ManagerBasisSourceSelectionV1){const {valid_from,valid_until,...identity}=g;return digest(identity);}
async function selectionFor(a:ManagerAuthorityV1,p:ProgramFactV1,config?:ManagerBasisSourcesV1,retainedIdentity?:string){
 const raw=await config?.select(a,p);
 let g:ManagerBasisSourceSelectionV1|undefined;
 const candidates=[...(raw==null?[]:[raw]),...(retainedIdentity?await config?.retained?.(a,p)??[]:[])];
 if(candidates.length>100)throw new ProgramHoldV1(409,"DECISION_SOURCE_SELECTION_LIMIT");
 for(const candidate of candidates){
  const parsed=selectionSchema.safeParse(candidate);if(!parsed.success)throw new ProgramHoldV1(409,"DECISION_SOURCE_SELECTION_INVALID");
  if(!retainedIdentity||selectionIdentity(parsed.data)===retainedIdentity){g=parsed.data;break;}
 }
 if(!g)return null;
 const now=Date.now();
 if(!scopeKeys.every(k=>g.scope[k]===a[k])||g.scope.season_id!==p.payload.season_id||g.actor_id!==a.actor_id||g.mapping_version!==a.mapping_version||
 Date.parse(g.valid_from)>now||Date.parse(g.valid_until)<=now||a.valid_until_ms<=now||(!g.mcft&&!g.adr))throw new ProgramHoldV1(409,"DECISION_SOURCE_SCOPE_OR_GRANT_INVALID");
 let rights:ManagerAdrTraceRightsV1|null=null;
 if(g.adr){
  const proof=rightsProofSchema.safeParse(await config?.authorizeAdrTrace?.(a,g));
  const at=proof.success?Date.parse(proof.data.checked_at):NaN;
  if(!proof.success||!Number.isFinite(at)||at>Date.now()||Date.now()-at>60000||
   new Set(proof.data.rights_grant_refs.map(digest)).size!==proof.data.rights_grant_refs.length)
   throw new ProgramHoldV1(409,"DECISION_ADR_TRACE_RIGHTS_UNAVAILABLE");
  rights=proof.data;
 }
 return {g,rights};
}
// A82/P16: independent customer trace must relate to the selected original
// crop question of this exact plan, or its existing P4 follow-up chain.
// The link is historical evidence only, never an applicability/production grant.
export async function assertCustomerAdrTracePlanLinkV1(c:PoolClient,a:ManagerAuthorityV1,p:ProgramFactV1,g:ManagerBasisSourceSelectionV1,capture:boolean){
 const v=g.adr,chosen=p.payload.crop_selection;
 const reject=()=>{throw new ProgramHoldV1(409,"DECISION_ADR_PLAN_REVIEW_LINK_REQUIRED");};
 if(!v||!chosen||chosen.selected_crop_code!==p.payload.crop_code||!scopeKeys.every(k=>p.payload[k]===a[k]))return reject();
 const scope=scopeKeys.map(k=>String(a[k]));
 let review=v.review_id,basis=v.basis_sha256;
 const seen=new Set<string>();
 for(let i=0;i<=16;i++){
  if(seen.has(review))return reject();seen.add(review);
  const row=await loadManagerNativeReviewBasisV1(c,a,review,false),intent=row.basis.intent;
  if(row.actor_id!==a.actor_id||row.result.basis_sha256!==basis||!intent.crop_codes.includes(chosen.selected_crop_code)||
    intent.target_start_date!==chosen.target_start_date||intent.target_end_date!==chosen.target_end_date)return reject();
  if(i===0&&capture){
   const polygon=(await c.query("SELECT polygon_geojson_json,updated_ts_ms FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2",[a.tenant_id,a.field_id])).rows[0];
   if(!polygon||digest({geometry:polygon.polygon_geojson_json,updated_ts_ms:String(polygon.updated_ts_ms)})!==row.basis.boundary_sha256)return reject();
   // Latest confirmation and exact original required for current capture. Prior
   // versions are allowed only via authorized historical read, not new capture.
   for(const d of row.basis.documents){
    const current=(await c.query("SELECT revision,candidate_sha256,original_sha256,boundary_sha256 FROM geox_manager_v1.field_soil_document_revision_p2_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 AND document_id=$5 ORDER BY revision DESC LIMIT 1",[...scope,d.document_id])).rows[0];
    const confirmation=(await c.query("SELECT confirmation_fact_id,candidate_sha256 FROM geox_manager_v1.field_soil_document_confirmation_p2_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 AND document_id=$5 AND revision=$6",[...scope,d.document_id,d.revision])).rows[0];
    if(!current||current.revision!==d.revision||current.candidate_sha256!==d.candidate_sha256||current.original_sha256!==d.original_sha256||current.boundary_sha256!==d.boundary_sha256||confirmation?.confirmation_fact_id!==d.confirmation_fact_id||confirmation.candidate_sha256!==d.candidate_sha256)return reject();
   }
  }
  if(review===chosen.review_id){if(basis!==chosen.review_basis_sha256)return reject();return;}
  const links=(await c.query("SELECT followup_id,baseline_id,actor_id,result,result_sha256 FROM geox_manager_v1.field_context_followup_p4_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 AND result->>'successor_review_id'=$5 LIMIT 2",[...scope,review])).rows;
  const link=links[0],r=link?.result;
  if(links.length!==1||!r||digest(r)!==link.result_sha256||link.actor_id!==a.actor_id||r.actor_id!==a.actor_id||r.schema_version!=="geox.manager-context-followup.v1"||
    r.status!=="SUCCESSOR_CONTEXT_LINKED"||r.action_authority!==false||r.followup_id!==link.followup_id||r.baseline_analysis_id!==link.baseline_id||r.successor_review_id!==review||r.successor_basis_sha256!==basis||
    !id.safeParse(r.baseline_review_id).success||!hex.safeParse(r.baseline_basis_sha256).success)return reject();
  const ancestor=await readManagerNativeReviewJournalV1(c,scope,r.baseline_review_id,r.baseline_basis_sha256);
  const baseline=ancestor.events.at(-1);
  if(ancestor.prev!==r.baseline_result_sha256||baseline?.event!=="FINISHED"||baseline.details.status!==r.baseline_status||digest(baseline.details.assessment_refs)!==digest(r.baseline_assessment_refs))return reject();
  review=r.baseline_review_id;basis=r.baseline_basis_sha256;
 }
 return reject();
}
async function bindExactSources(c:PoolClient,a:ManagerAuthorityV1,p:ProgramFactV1,decisionTime:string,config?:ManagerBasisSourcesV1){
 const selected=await selectionFor(a,p,config);if(!selected)return null;
 const {g,rights}=selected;
 const cutoff=Date.parse(decisionTime);
 if(Date.parse(g.valid_from)>cutoff)throw new ProgramHoldV1(409,"DECISION_SOURCE_GRANT_AFTER_CUTOFF");
 let mcft:z.infer<typeof mcftTraceSchema>|null=null,adr:z.infer<typeof adrTraceSchema>|null=null;
 if(g.mcft){
  const visibility=new CanonicalFactVisibilityMetadataRepositoryV1();
  const epoch=await visibility.resolveActiveEpochId(c);
  const snapshot=await visibility.resolveCurrentVisibilitySnapshot(c,epoch);
  let n:Awaited<ReturnType<typeof readCustomerNativeRuntimeSnapshotV1>>;
  try{n=await readCustomerNativeRuntimeSnapshotV1({client:c,scope:g.scope,response_started_at:canonicalUtcInstantV1(decisionTime),canonical_visibility_snapshot:snapshot},g.mcft.runtime_chain_id,g.mcft.exact_pair);}
  catch(e){
   // A newly selected source pair may have committed after the manager's
   // repeatable-read transaction took its snapshot. Do not substitute other
   // evidence or hide unrelated production-plan data: recheck the exact pair
   // in a fresh transaction. Integrity/hash/scope errors are not masked.
   if(e instanceof Error&&e.message==="CUSTOMER_NATIVE_RUNTIME_NOT_FOUND")throw new ProgramHoldV1(409,"DECISION_MCFT_SOURCE_NOT_VISIBLE_IN_CURRENT_SNAPSHOT");
   throw e;
  }
  const before=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&Date.parse(v)<=cutoff;
  if(!before(n.state_record.logical_time)||!before(n.forecast_record.logical_time)||!Array.isArray(n.forecast.forcing)||
     n.forecast.forcing.length!==72||!n.forecast.forcing.every((x:any)=>before(x?.issued_at)&&before(x?.available_at)))
    throw new ProgramHoldV1(409,"DECISION_MCFT_SOURCE_AFTER_CUTOFF");
  // Native object hashes and exact fact identities, not a newly generated hash
  // presented as scientific authority. Zone support remains zone-specific.
  mcft=mcftTraceSchema.parse({scope:g.scope,runtime_chain_id:n.runtime_chain_id,state_record:n.state_record,forecast_record:n.forecast_record,
    visibility_epoch_id:epoch,semantics:"TEST_ONLY_NATIVE_PAIR_TRACE_NOT_DECISION_QUALIFIED",freshness:"NOT_ESTABLISHED",action_authority:false});
 }
 if(g.adr){
  if(config?.requireAdrPlanLink)await assertCustomerAdrTracePlanLinkV1(c,a,p,g,true);
  const v=g.adr,s=scopeKeys.map(k=>String(a[k]));
  const row=await loadManagerNativeReviewBasisV1(c,a,v.review_id,false);
  const j=await readManagerNativeReviewJournalV1(c,s,v.review_id,v.basis_sha256);
  if(row.result.basis_sha256!==v.basis_sha256||j.prev!==v.journal_sha256||new Date(row.created_at).getTime()>cutoff)throw new ProgramHoldV1(409,"DECISION_ADR_JOURNAL_MISMATCH");
  const times=await c.query("SELECT max(created_at) AS last_at FROM geox_manager_v1.field_native_assessment_p3p_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 AND review_id=$5",[...s,v.review_id]);
  const last=times.rows[0]?.last_at;
  if(!last||!Number.isFinite(Date.parse(String(last)))||new Date(last).getTime()>cutoff)throw new ProgramHoldV1(409,"DECISION_ADR_SOURCE_AFTER_CUTOFF");
  const result=projectRecordedScientificResultV1(j,v.review_id,v.basis_sha256);
  if(digest(result.assessment_refs)!==digest(v.assessment_refs))throw new ProgramHoldV1(409,"DECISION_ADR_ASSESSMENT_REFS_MISMATCH");
  // Only exact historical source references. No licensed content, no action
  // mapping or crop/zone applicability is inferred from the review.
  adr=adrTraceSchema.parse({review_id:v.review_id,basis_sha256:v.basis_sha256,journal_sha256:v.journal_sha256,assessment_refs:result.assessment_refs,
   recorded_at:new Date(last).toISOString(),semantics:"HISTORICAL_RECORDED_APPLICABILITY_NOT_CURRENT_DECISION_QUALIFICATION",rights_proof:rights,action_authority:false});
 }
 const current=await selectionFor(a,p,config);
 if(!current||selectionIdentity(current.g)!==selectionIdentity(g))throw new ProgramHoldV1(409,"DECISION_SOURCE_GRANT_CHANGED");
 return {approval_ref:g.approval_ref,selection_identity:selectionIdentity(g),mcft,adr,authority_state:"TRACE_ONLY",action_authority:false};
}
const soilDiagnosisRefKeys=["document_id","revision","original_sha256","candidate_sha256","boundary_sha256","upload_fact_id","confirmation_fact_id"] as const;
async function evaluateSoilDiagnosis(a:ManagerAuthorityV1,p:ProgramFactV1,report:ManagerConfirmedSoilReportRowV1,config?:ManagerBasisSourcesV1){
 const raw=await config?.evaluateSoilAcidity?.(a,p,report);
 if(raw==null)return undefined;
 const r=raw as Record<string,any>;
 const bad=()=>{throw new ProgramHoldV1(409,"DECISION_SOIL_DIAGNOSIS_INVALID");};
 if(typeof r!=="object"||Array.isArray(r)||r.test_only!==true||r.action_authority!==false||!Array.isArray(r.assessments)||!Array.isArray(r.candidate_work)||!r.rule||r.rule.id!=="UD-DE-MINERAL-GRAIN-CORN-WATER-PH"||r.rule.version!=="1")return bad();
 if(r.status==="REFERENCE_EVALUATED"){
  const {result_sha256,...payload}=r;
  const crop=p.payload.crop_code.toUpperCase();
  if(!hex.safeParse(result_sha256).success||digest(payload)!==result_sha256||!scopeKeys.every(k=>r.scope?.[k]===a[k])||
     !soilDiagnosisRefKeys.every(k=>r.report_ref?.[k]===report.metadata[k])||
     (crop!=="CORN"&&crop!=="MAIZE")||p.payload.targets?.yield_target_basis?.product_type!=="GRAIN_MAIZE"||
     r.evidence_mode!=="ISOLATED_FIXTURE"||r.scientific_qualification!=="NOT_ESTABLISHED"||r.lime_rate!==null||r.yield_prediction!==null||
     r.assessments.length<1||r.assessments.length>100||r.candidate_work.some((w:any)=>w?.dispatch_authority!==false||w?.status!=="CANDIDATE_ONLY"||w?.source_confirmation_fact_id!==report.metadata.confirmation_fact_id))return bad();
 }else if(r.status!=="NOT_EVALUATED"||typeof r.reason_code!=="string"||r.assessments.length!==0||r.candidate_work.length!==0)return bad();
 return {report_sha256:digest(report.metadata),result_sha256:digest(r),result:r};
}
function assertRegionalSoilContextTime(regional:Record<string,any>|undefined,decisionTime:string){
 if(!regional)return;
 const finalTime=Date.parse(decisionTime);
 if(!Number.isFinite(finalTime)||!Array.isArray(regional.records)||
    regional.records.some((r:any)=>!r||!Number.isFinite(Date.parse(r.retrieved_at))||Date.parse(r.retrieved_at)>finalTime)||
    !Number.isFinite(Date.parse(regional.source_display_valid_until))||Date.parse(regional.source_display_valid_until)<=finalTime)
   throw new ProgramHoldV1(409,"DECISION_SOILGRID_SOURCE_TIME_INVALID");
}
export async function assertManagerPlanSourcesCurrentV1(a:ManagerAuthorityV1,p:ProgramFactV1,config:ManagerBasisSourcesV1,expected?:string){
 const current=await selectionFor(a,p,config);
 if((current?selectionIdentity(current.g):null)!==(expected??null))throw new ProgramHoldV1(409,"DECISION_SOURCE_GRANT_CHANGED");
}
// Read-only presentation of existing scientific results. No new
// calculation, candidate, persisted identity, or execution authority.
export function productionReferenceSummary(result:Record<string,any>,programFactId:string){
 const valid=(r:any,status:string)=>r?.status===status&&r.program_fact_id===programFactId&&r.action_authority===false&&r.test_only===true&&(r.production_eligible===false||status==="REFERENCE_N_BUDGET"&&r.production_eligible===undefined);
 const number=(x:unknown)=>typeof x==="number"&&Number.isFinite(x)&&x>=0?x:null;
 const n=result.nitrogen,pk=result.phosphorus_potassium,ir=result.irrigation,sw=result.sowing;
 const seedRate=number(sw?.measure?.seed_rate_seeds_per_ha),depth=number(sw?.measure?.depth_cm);
 const pdfPage=typeof sw?.source?.locator==='string'?/^pdf-page:([1-9]\d?):([1-9]\d?)$/.exec(sw.source.locator):null;
 const sowing=valid(sw,'REFERENCE_CANDIDATE')&&sw.measure?.kind==='SOWING'&&seedRate!==null&&seedRate>0&&depth!==null&&depth>0?{
  seed_rate_seeds_per_ha:seedRate,depth_cm:depth,
  pdf_pages:pdfPage&&Number(pdfPage[1])<=80&&Number(pdfPage[2])<=80?{density:Number(pdfPage[1]),depth_cm:Number(pdfPage[2])}:null
 }:null;
 const population=valid(sw,'REFERENCE_EVALUATED')&&sw.population_reference?.semantics==='HISTORICAL_ADR_RECOMMENDATION_NOT_ACTUAL_PLANTING_OR_CURRENT_PRESCRIPTION'&&sw.population_reference?.action_authority===false&&sw.population_reference?.unit==='seed/acre'&&Number.isSafeInteger(sw.population_reference?.quantity)&&sw.population_reference.quantity>0?
  {quantity:sw.population_reference.quantity,unit:'seed/acre',method_id:sw.population_reference.method_id,semantics:sw.population_reference.semantics,
   source_use:sw.population_reference.source_use,reference_fact_id:sw.population_reference.reference_fact_id,reference_sha256:sw.population_reference.reference_sha256,action_authority:false as const}:null;
 const range=valid(n,"REFERENCE_N_BUDGET")?n.remaining_effective_n_kg_ha:null;
 const effective_n_range_kg_ha=Array.isArray(range)&&range.length===2&&range.every(x=>number(x)!==null)&&range[0]<=range[1]?[range[0],range[1]] as [number,number]:null;
 const phosphorus_potassium=valid(pk,"REFERENCE_EVALUATED")?{
   remaining_row_p2o5_kg_ha:number(pk.phosphorus?.remaining_row_kg_p2o5_ha),
   grain_removal_k2o_kg_ha:number(pk.potassium?.planned_grain_removal_kg_k2o_ha),
   grain_balance_gap_k2o_kg_ha:number(pk.potassium?.grain_removal_balance_gap_kg_k2o_ha),
   remaining_silage_reference_k2o_kg_ha:number(pk.potassium?.remaining_silage_kg_k2o_ha),
 }:null;
 const irrigation_days=valid(ir,"REFERENCE_EVALUATED")&&Array.isArray(ir.points)&&ir.points.length<=3?ir.points.flatMap((p:any)=>{
   const depletion_mm=number(p?.depletion_mm),raw_mm=number(p?.raw_mm);
   return typeof p?.day_end==="string"&&Number.isFinite(Date.parse(p.day_end))&&depletion_mm!==null&&raw_mm!==null&&
     (p.threshold_status==="AT_OR_ABOVE_RAW"||p.threshold_status==="BELOW_RAW")?
     [{day_end:p.day_end as string,depletion_mm,raw_mm,threshold_status:p.threshold_status as "AT_OR_ABOVE_RAW"|"BELOW_RAW"}]:[];
 }):[];
 return sowing||population||effective_n_range_kg_ha||phosphorus_potassium&&Object.values(phosphorus_potassium).some(x=>x!==null)||irrigation_days.length>0
  ?{...(sowing?{sowing}:{}),...(population?{sowing_population_reference:population}:{}),effective_n_range_kg_ha,phosphorus_potassium,irrigation_days}:null;
}

export type ManagerCurrentNitrogenNativeSourceV1={program:ProgramFactV1;evidence:unknown;nitrogen:Parameters<NonNullable<Parameters<typeof evaluateProductionScienceV1>[8]>>[0];aggregate:Awaited<ReturnType<typeof evaluateProductionScienceV1>>['result'];source_input_sha256:string};
export type ManagerCurrentWorkNativeSourceV1=ManagerCurrentNitrogenNativeSourceV1&Parameters<NonNullable<Parameters<typeof evaluateProductionScienceV1>[9]>>[0];
// Read-only calculation over the current authorized sources. This shares the
// capture's exact source projection and ADR consumer but cannot append a Basis.
export async function previewManagerProductionScienceV1(c:PoolClient,a:ManagerAuthorityV1,program:ProgramFactV1,selection:ManagerProductionEvidenceSelectionV1,config:ManagerBasisSourcesV1,soil?:{selection:ManagerSoilReportSelectionV1;read:ManagerSoilReportReaderV1},internalReference?: (result:Awaited<ReturnType<typeof evaluateProductionScienceV1>>["result"])=>void,internalCurrentNitrogen?:(source:ManagerCurrentNitrogenNativeSourceV1)=>void,internalCurrentWork?:(source:ManagerCurrentWorkNativeSourceV1)=>void,cooperateCurrentHost?:()=>Promise<void>){
  if(a.action!=="READ_DECISION_BASIS"||!config.readProductionEvidence)throw new ProgramHoldV1(409,"DECISION_PRODUCTION_EVIDENCE_READ_UNAVAILABLE");
  const clock=await c.query("SELECT clock_timestamp() AS now");
  let decisionTime=new Date(clock.rows[0].now).toISOString();
  if(Date.parse(program.occurred_at)>Date.parse(decisionTime)||program.payload.updated_ts>Date.parse(decisionTime))throw new ProgramHoldV1(409,"DECISION_PROGRAM_FROM_FUTURE");
  const trace=await bindExactSources(c,a,program,decisionTime,config);
  const evidence=await config.readProductionEvidence(a,program,decisionTime,managerProductionEvidenceSelectionV1.parse(selection),"CAPTURE");
  let exactNitrogen:ManagerCurrentNitrogenNativeSourceV1['nitrogen'];
  let exactWork:Parameters<NonNullable<Parameters<typeof evaluateProductionScienceV1>[9]>>[0]|undefined;
  const result=await evaluateProductionScienceV1(a,program,evidence,trace,withDeclaredSoilScienceReaderV1(config.readProductionScienceInputs,soil,config.cropScienceEnabled),undefined,"CURRENT",undefined,internalCurrentNitrogen?i=>{exactNitrogen=i;}:undefined,internalCurrentWork?i=>{exactWork=i;}:undefined,cooperateCurrentHost);
  const completedClock=await c.query("SELECT clock_timestamp() AS now");
  decisionTime=new Date(completedClock.rows[0].now).toISOString();
  assertRegionalSoilContextTime(result.regional_soil_context,decisionTime);
  // Preserve the current bounded time-reference projection for FOP review.
  // The route independently checks exact scope, season, cutoff and intervals.
  const sowing=result.result.results.sowing;
  const sowing_window_reference=sowing&&typeof sowing==="object"?{
    status:sowing.status,sowing_readiness:sowing.sowing_readiness,test_only:sowing.test_only,
    action_authority:sowing.action_authority,production_eligible:sowing.production_eligible,
    program_fact_id:sowing.program_fact_id,season_id:sowing.season_id,scope:sowing.scope,
    decision_cutoff:sowing.decision_cutoff,candidate_windows:sowing.candidate_windows
  }:null;
  // Preserve the explicit *reference* timing only. An N budget alone
  // cannot establish a calendar window or an execution authorization.
  const n=result.result.results.nitrogen;
  const nutrient_timing_reference=n?.status==='REFERENCE_N_BUDGET'&&n.program_fact_id===program.fact_id&&n.season_id===program.payload.season_id&&n.test_only===true&&n.action_authority===false&&n.candidate?.kind==='BASE_FERTILIZATION'&&n.candidate?.timing==='AT_SOWING_BROADCAST_REFERENCE'?
    {program_fact_id:n.program_fact_id,season_id:n.season_id,scope:n.scope,decision_cutoff:n.decision_cutoff,status:n.status,timing:n.candidate.timing,candidate_id:'N_BASE_REFERENCE',test_only:true,production_eligible:false,action_authority:false}:null;
  // Only the private service reader receives the exact aggregate by callback.
  // It is never appended to the ordinary HTTP preview response.
  internalReference?.(structuredClone(result.result));
  if(internalCurrentNitrogen&&exactNitrogen)internalCurrentNitrogen(structuredClone({program,evidence,nitrogen:exactNitrogen,aggregate:result.result,source_input_sha256:result.input_sha256}));
  if(internalCurrentWork&&exactWork)internalCurrentWork(structuredClone({program,evidence,...exactWork,nitrogen:exactWork.nitrogen,aggregate:result.result,source_input_sha256:result.input_sha256}));
  // Preview cannot authorize work; capture independently reads current inputs.
  const workScope={tenant_id:program.payload.tenant_id,project_id:program.payload.project_id,group_id:program.payload.group_id,field_id:program.payload.field_id,season_id:program.payload.season_id,program_id:program.payload.program_id};
  const work_dependency_references=projectManagerWorkDependencyReferencesV1(result.result,workScope,program.fact_id,result.input_sha256,decisionTime);
  return {sowing_window_reference,nutrient_timing_reference,...(work_dependency_references.length?{work_dependency_references}:{}),decision_time:decisionTime,selection,input_sha256:result.input_sha256,science_selection:result.selection,source_selection_identity:trace?.selection_identity??null,
    soil_report:soil?.selection??null,source_catalog_version:result.result.source_catalog_version??null,source_catalog_sha256:result.result.source_catalog_sha256??null,source_artifact_status:result.result.source_artifact_status??null,source_routes:result.result.source_routes??null,candidates:result.result.candidates.map((x:any)=>{
      const seeds=reviewedSowingSeedDemandV1(x.measure,x.details,(result.result.results as Record<string,unknown>)[String(x.source)],{program,evidence,aggregate:result.result,candidate:x});
      return {candidate_id:x.candidate_id,measure:x.measure,...(seeds!==undefined?{seed_requirement_seeds:seeds}:{}),action_authority:false as const};
    }),
    irrigation_method_comparison:result.result.results.irrigation?.method_comparison??null,
    irrigation_single_facility_refill_bound:result.result.results.irrigation?.single_facility_refill_bound??null,
    reference_summary:productionReferenceSummary(result.result.results,program.fact_id),
    results:Object.fromEntries(Object.entries(result.result.results).map(([name,value]:[string,any])=>[name,{status:value?.status??"NOT_EVALUATED",reason:value?.reason??null,reasons:Array.isArray(value?.reasons)?value.reasons.filter((v:unknown)=>typeof v==="string"):[],missing_inputs:value?.missing_inputs??[]}])) ,
    test_only:true as const,production_eligible:false as const,action_authority:false as const,persisted:false as const};
}

// Shared exact current-science check for an existing source-bound production
// draft, whether ordinary manager-selected or privately delegated reference
// planning. No execution authority or extra scientific inference.
export async function assertManagerProductionReferenceCurrentV1(a:ManagerAuthorityV1,program:ProgramFactV1,latest:Awaited<ReturnType<typeof readManagerDecisionTimeBasisV1>>,cfg:ManagerBasisSourcesV1,sr:ManagerSoilReportReaderV1,check:()=>void){
 check();
 await assertManagerPlanSourcesCurrentV1(a,program,cfg,latest.basis.source_trace?.selection_identity);
 if(latest.basis.manager_nmin_historical_only)throw new ProgramHoldV1(409,"WORK_SCIENCE_SOURCE_CHANGED");
 const saved=latest.basis.manager_production_evidence;
 if(saved){
  const evidenceCutoff=saved.result?.decision_cutoff;
  if(typeof evidenceCutoff!=="string"||!Number.isFinite(Date.parse(evidenceCutoff))||Date.parse(evidenceCutoff)>Date.parse(latest.basis.decision_time)||!cfg.readProductionEvidence)
   throw new ProgramHoldV1(409,"WORK_SCIENCE_SOURCE_CHANGED");
  const evidence=await cfg.readProductionEvidence(a,program,evidenceCutoff,saved.selection,"CAPTURE");
  const sc=latest.basis.manager_production_science;
  if(sc){
   const selection=managerSoilReportSelectionV1.safeParse({document_id:latest.basis.manager_soil_report?.document_id,revision:latest.basis.manager_soil_report?.revision,candidate_sha256:latest.basis.manager_soil_report?.candidate_sha256});
   const reader=withDeclaredSoilScienceReaderV1(cfg.readProductionScienceInputs,selection.success?{selection:selection.data,read:sr}:undefined,cfg.cropScienceEnabled);
   const currentScience=await evaluateProductionScienceV1(a,program,evidence,latest.basis.source_trace??null,reader,sc,"CURRENT");
   if(currentScience.result_sha256!==sc.result_sha256)throw new ProgramHoldV1(409,"WORK_SCIENCE_SOURCE_CHANGED");
  }
 }
 check();
}
export async function captureManagerDecisionTimeBasisV1(c:PoolClient,a:ManagerAuthorityV1,programId:string,programFactId:string,requestId:string,assertCurrent:()=>void,config?:ManagerBasisSourcesV1,soil?:{selection:ManagerSoilReportSelectionV1;read:ManagerSoilReportReaderV1},productionSelection?:ManagerProductionEvidenceSelectionV1) {
  // Caller supplies an exact program reference, never a decision time or authority ref.
  // REPEATABLE READ transaction required by the owning command route.
  const program=await readExactManagerProgramV1(c,a,programId,programFactId);
  const current=await readCurrentManagerProgramV1(c,a,programId);
  if(current.fact_id!==program.fact_id)throw new ProgramHoldV1(409,"DECISION_PROGRAM_VERSION_CONFLICT");
  const clock=await c.query("SELECT clock_timestamp() AS now");
  let decisionTime=new Date(clock.rows[0].now).toISOString();
  if(Date.parse(program.occurred_at)>Date.parse(decisionTime) || program.payload.updated_ts>Date.parse(decisionTime))
    throw new ProgramHoldV1(409,"DECISION_PROGRAM_FROM_FUTURE");
  const fact_id="r2_basis_"+createHash("sha256").update(JSON.stringify([a.tenant_id,a.project_id,a.group_id,a.field_id,a.actor_id,requestId])).digest("hex");
  const trace=await bindExactSources(c,a,program,decisionTime,config);
  let productionEvidence:{selection:ManagerProductionEvidenceSelectionV1;result:unknown;result_sha256:string}|undefined;
  if(productionSelection!==undefined){
    const selection=managerProductionEvidenceSelectionV1.parse(productionSelection);
    if(!config?.readProductionEvidence)throw new ProgramHoldV1(409,"DECISION_PRODUCTION_EVIDENCE_READ_UNAVAILABLE");
    const result=await config.readProductionEvidence(a,program,decisionTime,selection,"CAPTURE");
    productionEvidence={selection,result,result_sha256:digest(result)};
  }
  const productionScience=productionEvidence?await evaluateProductionScienceV1(a,program,productionEvidence.result,trace,withDeclaredSoilScienceReaderV1(config?.readProductionScienceInputs,soil,config?.cropScienceEnabled)):undefined;
  const loaded=soil&&config?.evaluateSoilAcidity&&soil.read.load?await soil.read.load(soil.selection,true):undefined;
  const soilReport=loaded?.metadata??(soil?await soil.read(soil.selection,true):undefined);
  const soilDiagnosis=loaded?await evaluateSoilDiagnosis(a,program,loaded,config):undefined;
  const weather=await config?.weatherTrace?.(a,program);
  const satellite=await config?.satelliteTrace?.(a,program);
  const completedClock=await c.query("SELECT clock_timestamp() AS now");
  decisionTime=new Date(completedClock.rows[0].now).toISOString();
  assertRegionalSoilContextTime(productionScience?.regional_soil_context,decisionTime);
  if(soilReport&&Date.parse(soilReport.confirmed_at)>Date.parse(decisionTime))throw new ProgramHoldV1(409,"DECISION_SOIL_REPORT_FROM_FUTURE");
  // Reuse the sole registered Canonical Context projector. Keep its output
  // unchanged; manager-specific declarations and trace metadata stay in basis.
  const projected=projectFieldProgramDeclaredContextV1({
    field_program:{type:"field_program_v1",payload:program.payload},
    decision_time:decisionTime,
    source_ref:"field_program_fact_v1:"+program.fact_id,
    snapshot_id:"context_snapshot:field_program_fact:"+program.fact_id+":"+fact_id,
  });
  const snapshot=projected.snapshot;
  const plannedArea=program.payload.targets?.planned_area_ha??null;
  const targetYield=program.payload.targets?.yield_kg_per_ha??null;
  const managerProgramSnapshot={
    scope:{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,season_id:program.payload.season_id,zone_id:null},
    decision_time:decisionTime,
    program_fact_id:program.fact_id,
    program_fact_occurred_at:program.occurred_at,
    source_ref:"field_program_fact_v1:"+program.fact_id,
    payload:program.payload,
    declared_target_total_kg:plannedArea!==null&&targetYield!==null?plannedArea*targetYield:null,
    semantics:"EXACT_SAVED_MANAGER_PROGRAM_FACT_NOT_CANONICAL_CONTEXT" as const,
  };
  const hasCurrentWeatherLease=(w:ManagerWeatherTraceV1)=>!w.source_valid_until||Date.parse(w.source_valid_until)>Date.parse(decisionTime);
  const sourceMarkers=[
    ...(trace?["EXACT_SOURCE_TRACE_PARTIAL_NOT_DECISION_QUALIFIED"]:[]),
    ...(soilReport?["MANAGER_CONFIRMED_SOIL_REPORT_TRACE_ONLY"]:[]),
    ...(soilDiagnosis?["TEST_ONLY_SOIL_REFERENCE_RESULT_RETAINED"]:[]),
    ...(productionEvidence?["MANAGER_PRODUCTION_EVIDENCE_TRACE_ONLY"]:[]),
    ...(productionScience?["TEST_ONLY_PRODUCTION_SCIENCE_REFERENCE_RETAINED"]:[]),
    "NO_HISTORICAL_REPLAY","NO_ACTION_AUTHORITY",
  ];
  const basis={
    ...(satellite?{satellite_reference:satellite}:{}),
    ...(weather&&Date.parse(weather.retrieved_at)<=Date.parse(decisionTime)&&Date.parse(weather.until_utc)>Date.parse(decisionTime)&&hasCurrentWeatherLease(weather)?{weather_reference:weather}:{}),
    status:"PARTIAL" as const, decision_time:decisionTime,evidence_cutoff:decisionTime,
    program_id:program.payload.program_id,program_fact_id:program.fact_id,program_fact_occurred_at:program.occurred_at,
    program_source_hash:null,program_revision:program.payload.revision??null,
    manager_program_snapshot:managerProgramSnapshot,manager_program_snapshot_sha256:digest(managerProgramSnapshot),source_markers:sourceMarkers,
    source_binding:"EXACT_PROGRAM_FACT_VISIBLE_AT_CAPTURE" as const,
    authority_state:"TRACE_ONLY" as const,
    captured_by:a.actor_id,grant_source_ref:a.grant_source_ref,
    missing_sources:missing.filter(x=>!(trace?.mcft&&["MCFT_STATE","MCFT_FORECAST"].includes(x))),
    state_refs:trace?.mcft?[trace.mcft!.state_record.object_ref]:[],forecast_refs:trace?.mcft?[trace.mcft!.forecast_record.object_ref]:[],
    scenario_refs:[],knowledge_claim_refs:[],...(trace?{source_trace:trace}:{}),...(soilReport?{manager_soil_report:soilReport,manager_soil_report_sha256:digest(soilReport)}:{}),...(soilDiagnosis?{manager_soil_diagnosis:soilDiagnosis}:{}),...(productionEvidence?{manager_production_evidence:productionEvidence}:{}),...(productionScience?{manager_production_science:productionScience}:{}),
    policy_refs:[],permission_refs:trace?.adr?.rights_proof.rights_grant_refs??[],action_window_refs:[],
    uncertainty:"UNKNOWN",freshness:"NOT_ESTABLISHED",
    test_only:true,production_eligible:false,action_authority:false,
  };
  assertCurrent();
  const q=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",
    [fact_id,decisionTime,source,JSON.stringify({type:"context_snapshot_v1",payload:snapshot,basis})]);
  if(q.rowCount!==1)throw new ProgramHoldV1(409,"DECISION_BASIS_REQUEST_ALREADY_USED");
  return {fact_id,snapshot,basis};
}
// Customer history lookup is scoped to the exact saved program version.
export async function readLatestManagerProgramBasisV1(c:PoolClient,a:ManagerAuthorityV1,programId:string,versionId:string,config?:ManagerBasisSourcesV1,soilRead?:ManagerSoilReportReaderV1,onReadDeadline?:(untilMs:number)=>void){
  await readExactManagerProgramV1(c,a,programId,versionId);
  const q=await c.query(`SELECT fact_id FROM public.facts
    WHERE source=$1 AND record_json->>'type'='context_snapshot_v1'
      AND record_json#>>'{payload,scope,tenant_id}'=$2 AND record_json#>>'{payload,scope,project_id}'=$3
      AND record_json#>>'{payload,scope,group_id}'=$4 AND record_json#>>'{payload,scope,field_id}'=$5
      AND record_json#>>'{basis,program_id}'=$6 AND record_json#>>'{basis,program_fact_id}'=$7
    ORDER BY occurred_at DESC,fact_id DESC LIMIT 1`,
    [source,a.tenant_id,a.project_id,a.group_id,a.field_id,programId,versionId]);
  if(!q.rows.length)return null;
  // Never fall back to an older or unqualified snapshot when rights are revoked.
  return readManagerDecisionTimeBasisV1(c,a,String(q.rows[0].fact_id),config,soilRead,onReadDeadline);
}
export async function readManagerDecisionTimeBasisV1(c:PoolClient,a:ManagerAuthorityV1,factId:string,config?:ManagerBasisSourcesV1,soilRead?:ManagerSoilReportReaderV1,onReadDeadline?:(untilMs:number)=>void) {
  const q=await c.query(`SELECT fact_id,occurred_at,record_json FROM public.facts
    WHERE fact_id=$1 AND source=$2 AND record_json->>'type'='context_snapshot_v1'
      AND record_json#>>'{payload,scope,tenant_id}'=$3 AND record_json#>>'{payload,scope,project_id}'=$4
      AND record_json#>>'{payload,scope,group_id}'=$5 AND record_json#>>'{payload,scope,field_id}'=$6 LIMIT 2`,
    [factId,source,a.tenant_id,a.project_id,a.group_id,a.field_id]);
  if(q.rows.length!==1)throw new ProgramHoldV1(404,"NOT_FOUND");
  const row=q.rows[0],record=row.record_json,basis=record.basis;
  const parsedSnapshot=contextSnapshotV1Schema.safeParse(record.payload);
  if(!basis || !parsedSnapshot.success || !id.safeParse(basis.program_id).success || !id.safeParse(basis.program_fact_id).success)
    throw new ProgramHoldV1(409,"DECISION_BASIS_IDENTITY_INVALID");
  const snapshot=parsedSnapshot.data;
  const exactProgram=await readExactManagerProgramV1(c,a,basis.program_id,basis.program_fact_id);
  const exactArea=exactProgram.payload.targets?.planned_area_ha??null;
  const exactYield=exactProgram.payload.targets?.yield_kg_per_ha??null;
  const expectedTargetTotalKg=exactArea!==null&&exactYield!==null?exactArea*exactYield:null;
  const managerProgramSnapshot=basis.manager_program_snapshot??{
    scope:snapshot.scope,
    decision_time:snapshot.decision_time,
    program_fact_id:basis.program_fact_id,
    program_fact_occurred_at:basis.program_fact_occurred_at,
    source_ref:"field_program_fact_v1:"+basis.program_fact_id,
    payload:exactProgram.payload,
    declared_target_total_kg:expectedTargetTotalKg,
    semantics:"LEGACY_MANAGER_BASIS_REPLAY_FROM_EXACT_PROGRAM_FACT_NOT_CANONICAL_CONTEXT",
  };
  const sourceMarkers=Array.isArray(basis.source_markers)?basis.source_markers:
    (Array.isArray(snapshot.limitations)?snapshot.limitations.filter((x:string)=>[
      "EXACT_SOURCE_TRACE_PARTIAL_NOT_DECISION_QUALIFIED","MANAGER_CONFIRMED_SOIL_REPORT_TRACE_ONLY",
      "TEST_ONLY_SOIL_REFERENCE_RESULT_RETAINED","MANAGER_PRODUCTION_EVIDENCE_TRACE_ONLY",
      "TEST_ONLY_PRODUCTION_SCIENCE_REFERENCE_RETAINED","NO_HISTORICAL_REPLAY","NO_ACTION_AUTHORITY",
    ].includes(x)):[]);
  if(!Array.isArray(sourceMarkers) || !sourceMarkers.includes("NO_HISTORICAL_REPLAY") ||
    !sourceMarkers.includes("NO_ACTION_AUTHORITY") ||
    managerProgramSnapshot.semantics!==(basis.manager_program_snapshot?"EXACT_SAVED_MANAGER_PROGRAM_FACT_NOT_CANONICAL_CONTEXT":"LEGACY_MANAGER_BASIS_REPLAY_FROM_EXACT_PROGRAM_FACT_NOT_CANONICAL_CONTEXT") ||
    snapshot.decision_time!==basis.decision_time || managerProgramSnapshot.decision_time!==basis.decision_time ||
    basis.decision_time!==basis.evidence_cutoff || new Date(row.occurred_at).toISOString()!==basis.decision_time ||
    basis.status!=="PARTIAL" || basis.authority_state!=="TRACE_ONLY" || basis.test_only!==true ||
    basis.production_eligible!==false || basis.action_authority!==false ||
    snapshot.scope.zone_id!==null || managerProgramSnapshot.scope?.zone_id!==null ||
    !scopeKeys.every(k=>snapshot.scope[k]===a[k]&&managerProgramSnapshot.scope?.[k]===a[k]) ||
    managerProgramSnapshot.scope?.season_id!==exactProgram.payload.season_id ||
    managerProgramSnapshot.program_fact_id!==basis.program_fact_id ||
    managerProgramSnapshot.program_fact_occurred_at!==basis.program_fact_occurred_at ||
    managerProgramSnapshot.source_ref!=="field_program_fact_v1:"+basis.program_fact_id ||
    managerProgramSnapshot.payload?.program_id!==basis.program_id ||
    digest(managerProgramSnapshot.payload)!==digest(exactProgram.payload) ||
    managerProgramSnapshot.declared_target_total_kg!==expectedTargetTotalKg ||
    exactProgram.occurred_at!==basis.program_fact_occurred_at ||
    (basis.manager_program_snapshot&&basis.manager_program_snapshot_sha256!==digest(managerProgramSnapshot)) ||
    !snapshot.assertions.every(x=>x.source_ref==="field_program_fact_v1:"+basis.program_fact_id)
  )throw new ProgramHoldV1(409,"DECISION_BASIS_IDENTITY_INVALID");
  const hasProduction=sourceMarkers.includes("MANAGER_PRODUCTION_EVIDENCE_TRACE_ONLY");
  let verifiedProductionEvidence:unknown;
  if(hasProduction!==(basis.manager_production_evidence!==undefined))throw new ProgramHoldV1(409,"DECISION_PRODUCTION_EVIDENCE_IDENTITY_INVALID");
  if(hasProduction){
    const saved=basis.manager_production_evidence;
    const selection=managerProductionEvidenceSelectionV1.safeParse(saved?.selection);
    if(!config?.readProductionEvidence||!selection.success||!saved.result||digest(saved.result)!==saved.result_sha256)
      throw new ProgramHoldV1(409,"DECISION_PRODUCTION_EVIDENCE_READ_UNAVAILABLE");
    const p=exactProgram;
    const evidenceCutoff=saved.result.decision_cutoff;
    if(typeof evidenceCutoff!=="string"||!Number.isFinite(Date.parse(evidenceCutoff))||
       Date.parse(evidenceCutoff)>Date.parse(basis.decision_time))
      throw new ProgramHoldV1(409,"DECISION_PRODUCTION_EVIDENCE_IDENTITY_INVALID");
    const verified=await config.readProductionEvidence(a,p,evidenceCutoff,selection.data,"REPLAY");
    if(digest(verified)!==saved.result_sha256)throw new ProgramHoldV1(409,"DECISION_PRODUCTION_EVIDENCE_IDENTITY_INVALID");
    // Preserve request-local authorization and season binding on the verified projection.
    verifiedProductionEvidence=verified;
  }
  const hasSoil=sourceMarkers.includes("MANAGER_CONFIRMED_SOIL_REPORT_TRACE_ONLY");
  if(hasSoil!==(basis.manager_soil_report!==undefined)||hasSoil!==(basis.manager_soil_report_sha256!==undefined))throw new ProgramHoldV1(409,"DECISION_SOIL_REPORT_IDENTITY_INVALID");
  const hasDiagnosis=sourceMarkers.includes("TEST_ONLY_SOIL_REFERENCE_RESULT_RETAINED");
  if(hasDiagnosis!==(basis.manager_soil_diagnosis!==undefined)||(hasDiagnosis&&!hasSoil))throw new ProgramHoldV1(409,"DECISION_SOIL_DIAGNOSIS_IDENTITY_INVALID");
  if(hasSoil){
    const r=basis.manager_soil_report;
    const selection=managerSoilReportSelectionV1.safeParse({document_id:r?.document_id,revision:r?.revision,candidate_sha256:r?.candidate_sha256});
    if(!soilRead||!selection.success||digest(r)!==basis.manager_soil_report_sha256)throw new ProgramHoldV1(409,"DECISION_SOIL_REPORT_READ_UNAVAILABLE");
    const loaded=hasDiagnosis&&soilRead.load?await soilRead.load(selection.data,false):undefined;
    const current=loaded?.metadata??await soilRead(selection.data,false);
    if(digest(current)!==basis.manager_soil_report_sha256||Date.parse(current.confirmed_at)>Date.parse(basis.decision_time))throw new ProgramHoldV1(409,"DECISION_SOIL_REPORT_IDENTITY_INVALID");
    if(hasDiagnosis){
      if(!loaded||!config?.evaluateSoilAcidity)throw new ProgramHoldV1(409,"DECISION_SOIL_DIAGNOSIS_READ_UNAVAILABLE");
      const p=exactProgram;
      const verified=await evaluateSoilDiagnosis(a,p,loaded,config);
      if(!verified||digest(verified)!==digest(basis.manager_soil_diagnosis))throw new ProgramHoldV1(409,"DECISION_SOIL_DIAGNOSIS_IDENTITY_INVALID");
    }
  }
  let retainedReferenceReadUntil=a.valid_until_ms;
  if(basis.source_trace){
    const parsedTrace=traceSchema.safeParse(basis.source_trace);
    if(!parsedTrace.success)throw new ProgramHoldV1(409,"DECISION_SOURCE_TRACE_INVALID");
    const trace=parsedTrace.data;
    // Reauthorize the retained references, never replace them with new ones.
    // Current source rights loss denies the source-bearing read.
    const declared=snapshot.assertions.find(x=>x.kind==="DECLARED_FIELD_PROGRAM")?.value as {program_id?:string}|undefined;
    if(!id.safeParse(basis.program_id).success||declared?.program_id!==basis.program_id||managerProgramSnapshot.payload.program_id!==basis.program_id)throw new ProgramHoldV1(409,"DECISION_PROGRAM_IDENTITY_INVALID");
    const p=exactProgram;
    const selected=await selectionFor(a,p,config,trace.selection_identity);
    const g=selected?.g;
    if(g)retainedReferenceReadUntil=Math.min(retainedReferenceReadUntil,Date.parse(g.valid_until));
    if(!g||selectionIdentity(g)!==trace.selection_identity||trace.approval_ref!==g.approval_ref||
      digest(basis.permission_refs??[])!==digest(trace.adr?.rights_proof.rights_grant_refs??[])||
      digest(basis.state_refs)!==digest(trace.mcft?[trace.mcft.state_record.object_ref]:[])||
      digest(basis.forecast_refs)!==digest(trace.mcft?[trace.mcft.forecast_record.object_ref]:[])||
      trace.authority_state!=="TRACE_ONLY"||trace.action_authority!==false||
      Boolean(trace.mcft)!==Boolean(g.mcft)||Boolean(trace.adr)!==Boolean(g.adr)||
      (g.mcft&&(digest(trace.mcft!.scope)!==digest(g.scope)||trace.mcft!.runtime_chain_id!==g.mcft.runtime_chain_id||
       trace.mcft!.state_record.object_ref!==g.mcft.exact_pair.state_record_ref||trace.mcft!.state_record.object_hash!==g.mcft.exact_pair.state_record_hash||
       trace.mcft!.forecast_record.object_ref!==g.mcft.exact_pair.forecast_record_ref||trace.mcft!.forecast_record.object_hash!==g.mcft.exact_pair.forecast_record_hash))||
      (g.adr&&(trace.adr!.review_id!==g.adr.review_id||trace.adr!.basis_sha256!==g.adr.basis_sha256||trace.adr!.journal_sha256!==g.adr.journal_sha256||digest(trace.adr!.assessment_refs)!==digest(g.adr.assessment_refs))))
      throw new ProgramHoldV1(409,"DECISION_SOURCE_TRACE_READ_UNAVAILABLE");
    if(config?.requireAdrPlanLink&&g.adr)await assertCustomerAdrTracePlanLinkV1(c,a,p,g,false);
  }
  const hasScience=sourceMarkers.includes("TEST_ONLY_PRODUCTION_SCIENCE_REFERENCE_RETAINED");
  if(hasScience!==(basis.manager_production_science!==undefined)||(hasScience&&!hasProduction))throw new ProgramHoldV1(409,"PRODUCTION_SCIENCE_BASIS_IDENTITY_INVALID");
  let nminHistoricalOnly=false;
  if(hasScience){
    const saved=basis.manager_production_science;
    assertRegionalSoilContextTime(saved?.regional_soil_context,basis.decision_time);
    const p=exactProgram;
    const selection=managerSoilReportSelectionV1.safeParse({document_id:basis.manager_soil_report?.document_id,revision:basis.manager_soil_report?.revision,candidate_sha256:basis.manager_soil_report?.candidate_sha256});
    const reader=withDeclaredSoilScienceReaderV1(config?.readProductionScienceInputs,hasSoil&&selection.success&&soilRead?{selection:selection.data,read:soilRead}:undefined);
    const verified=await evaluateProductionScienceV1(a,p,verifiedProductionEvidence,basis.source_trace??null,reader,saved,"REPLAY",()=>{nminHistoricalOnly=true;});
    if(digest(verified)!==digest(saved))throw new ProgramHoldV1(409,"PRODUCTION_SCIENCE_BASIS_IDENTITY_INVALID");
  }
  // Read the persisted snapshot itself, not a current Program/State/Forecast.
  // Never replace a captured reference with a different or newly available forecast.
  const {weather_reference:priorWeather,satellite_reference:priorSatellite,...stored}=basis;
  const liveWeather=priorWeather?await config?.weatherTrace?.(a,exactProgram):null;
  const weatherReadback=!priorWeather?{}:liveWeather&&digest(priorWeather)===digest(liveWeather)&&Date.parse(liveWeather.retrieved_at)<=Date.parse(basis.decision_time)&&(!liveWeather.source_valid_until||Date.parse(liveWeather.source_valid_until)>Date.now())
    ?{weather_reference:liveWeather}:{weather_reference_status:"UNAVAILABLE_OR_CHANGED"};
  const liveSatellite=priorSatellite?await config?.satelliteTrace?.(a,exactProgram):null;
  const satelliteReadback=!priorSatellite?{}:liveSatellite&&digest(priorSatellite)===digest(liveSatellite)?{satellite_reference:liveSatellite}:{satellite_reference_status:"UNAVAILABLE_OR_CHANGED"};
  onReadDeadline?.(retainedReferenceReadUntil);
  return {fact_id:String(row.fact_id),snapshot,basis:{...stored,...weatherReadback,...satelliteReadback,manager_program_snapshot:managerProgramSnapshot,...(nminHistoricalOnly?{manager_nmin_historical_only:true as const}:{})}};
}
