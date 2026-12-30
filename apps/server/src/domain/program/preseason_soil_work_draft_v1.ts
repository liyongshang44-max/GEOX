import {createHash} from "node:crypto";
import {z} from "zod";
import {digest} from "../field/soil_csv_p2_v1.js";

// Internal, side-effect-free adapter. Inputs are resolved by existing scoped
// Program/Basis readers, never deserialized directly from a customer request.
type Scope = {tenant_id:string;project_id:string;group_id:string;field_id:string};
type Program = {fact_id:string;source:string;payload:Scope & {program_id:string;season_id:string;status:string;targets?:{planned_area_ha?:number|null}|null}};
type Basis = {fact_id:string;snapshot:{scope:{[K in keyof Scope]:string|null} & {season_id:string|null;zone_id:string|null}};
  basis:{program_id:string;program_fact_id:string;status:string;authority_state:string;test_only:boolean;action_authority:boolean;production_eligible:boolean;manager_soil_diagnosis?:unknown;manager_soil_report?:unknown;manager_production_evidence?:unknown;manager_production_science?:unknown;source_trace?:unknown}};
const keys=["tenant_id","project_id","group_id","field_id"] as const;
const id=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const label=(v:unknown,max:number):v is string=>typeof v==="string"&&v.length>0&&v.length<=max&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);

// Optional manager-declared preparation dates and resource needs; neither is a
// scientific window, reservation, assignment, or confirmation of availability.
// Manager-declared production measures; quantities are not prescriptions.
const area=z.number().finite().positive().max(1e8).nullable();
const qty=z.number().finite().nonnegative().max(1e9).nullable();
const textLabel=z.string().min(1).max(256).refine(v=>label(v,256));
const condition=z.string().min(1).max(1000).refine(v=>label(v,1000));
const common={area_ha:area,condition};
export const productionMeasureIntentV1=z.discriminatedUnion("kind",[
 z.object({...common,kind:z.literal("SOWING"),seed_rate_seeds_per_ha:qty,depth_cm:qty}).strict(),
 z.object({...common,kind:z.literal("BASE_FERTILIZATION"),product_label:textLabel.nullable(),product_rate_kg_per_ha:qty}).strict(),
 z.object({...common,kind:z.literal("TOP_DRESSING"),product_label:textLabel.nullable(),product_rate_kg_per_ha:qty}).strict(),
 z.object({...common,kind:z.literal("IRRIGATION"),gross_depth_mm:qty}).strict()
]);
export type ProductionMeasureIntentV1=z.infer<typeof productionMeasureIntentV1>;
export type ManagerWorkLaneV1="SOIL"|"PRODUCTION";
// Internal source provenance for a delegated autonomous reference WORK DRAFT.
// Not accepted from any manager HTTP request. The isolated writer verifies
// the independent service and owner permit before the store sees this value.
const originId=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/);
const originHash=z.string().regex(/^[a-f0-9]{64}$/);
const originRef=z.object({issuer:z.string().min(1).max(512),id:z.string().min(1).max(512),version:z.string().min(1).max(512)}).strict();
export const manualWorkRequestOriginV1=z.object({
 semantics:z.literal('SYSTEM_REQUEST_FOR_HUMAN_EXECUTION_TEST_ONLY'),qualification_ref:originId,qualification_sha256:originHash,human_capability_ref:originId,source_ref:originId,
 release:z.object({semantics:z.literal('CURRENT_OBSERVED_TEST_ONLY'),released_at_ms:z.number().int().positive(),reference_sha256:originHash,current_source_ref:originId,current_source_sha256:originHash,current_science_result_sha256:originHash,seed_quality_source_ref:originId,seed_quality_source_sha256:originHash}).strict().optional(),
 requested_quantity:z.number().finite().positive(),quantity_unit:z.enum(['SEEDS','KG_PRODUCT','M3_GROSS']),valid_until_ms:z.number().int().positive(),
 test_only:z.literal(true),physical_execution:z.literal(false),action_authority:z.literal(false),real_method_qualification:z.literal(false)
}).strict();
export type ManualWorkRequestOriginV1=z.infer<typeof manualWorkRequestOriginV1>;
export const autonomousWorkOriginV1=z.object({
 principal_kind:z.literal("SERVICE_ACCOUNT"),service_subject:originId,service_issuer:z.string().min(1).max(512),delegation_ref:originRef,approval_ref:originId,
 program_fact_id:originId,basis_fact_id:originId,candidate_id:originId,plan_revision:z.number().int().positive().max(100000),plan_semantic_sha256:originHash,source_science_sha256:originHash,
 resource_source_ref:originId.nullable(),reference_status:z.enum(["NO_WORK_NEEDED","AWAIT_QUANTITY","AWAIT_RESOURCE","HOLD_SHORTFALL","HOLD_SHARED_RESOURCE_CONFLICT","AWAIT_SCIENCE_WINDOW","HOLD_RESOURCE_WINDOW","CONDITIONAL_SCHEDULE_REFERENCE"]),
 conditional_window:z.object({start_ms:z.number().int().positive(),end_ms:z.number().int().positive()}).strict().refine(w=>w.start_ms<w.end_ms).nullable(),
 supersedes_work_id:originId.nullable(),manual_request:manualWorkRequestOriginV1.optional(),test_only:z.literal(true),production_hold:z.literal(true),action_authority:z.literal(false),physical_execution:z.literal(false)
}).strict().superRefine((o,c)=>{if((o.conditional_window!==null)!==(o.reference_status==="CONDITIONAL_SCHEDULE_REFERENCE"))c.addIssue({code:z.ZodIssueCode.custom,message:"AUTONOMOUS_WORK_WINDOW_MISMATCH"});if(o.manual_request&&(!o.resource_source_ref||!o.conditional_window||o.reference_status!=='CONDITIONAL_SCHEDULE_REFERENCE'||o.conditional_window.end_ms>o.manual_request.valid_until_ms||o.supersedes_work_id!==null||o.manual_request.release&&(o.manual_request.release.released_at_ms<o.conditional_window.start_ms||o.manual_request.release.released_at_ms>=o.conditional_window.end_ms)))c.addIssue({code:z.ZodIssueCode.custom,message:'MANUAL_REQUEST_ORIGIN_INVALID'});});
export type AutonomousWorkOriginV1=z.infer<typeof autonomousWorkOriginV1>;
const templateKind=z.enum(["SOWING","BASE_FERTILIZATION","TOP_DRESSING","IRRIGATION"]);
type TemplateKind=z.infer<typeof templateKind>;
// Consume the exact server-verified ADR #240 projection. No browser facts,
// inferred rates, effective water demand, or action dates.
export function prepareSourceBoundMeasureV1(p:Program,b:Basis,kind:TemplateKind,scienceCandidateId?:string,planningOnly=false){
 const saved=b.basis.manager_production_evidence as any,r=saved?.result;
 if(!r||r.program_fact_id!==p.fact_id||r.program_id!==p.payload.program_id||r.season_id!==p.payload.season_id||
 r.scientific_qualification!=="NOT_ESTABLISHED"||r.action_authority!==false||!Array.isArray(r.historical_records)||
 typeof r.input_sha256!=="string"||!keys.every(k=>r.scope?.[k]===p.payload[k]))throw Error("WORK_SOURCE_BOUND_BASIS_REQUIRED");
 const trace=b.basis.source_trace as any,report=b.basis.manager_soil_report as any,diagnosis=b.basis.manager_soil_diagnosis as any;
 const missing=kind==="SOWING"?["LOCALLY_APPLICABLE_SEED_RATE_AND_DEPTH","SOWING_DEPTH_SOIL_TEMPERATURE","SEEDBED_TRAFFICABILITY","APPLICABLE_WEATHER_WINDOW"]:kind==="IRRIGATION"?["QUALIFIED_ROOT_ZONE_WATER_DEMAND","APPLICABLE_WEATHER_WINDOW","ACTUAL_WATER_AVAILABILITY_AND_EFFICIENCY"]:["LOCALLY_CALIBRATED_NUTRIENT_REQUIREMENT","MINERAL_N_AND_PREVIOUS_INPUTS","FERTILIZER_PRODUCT_AND_STOCK"];
 const common={area_ha:p.payload.targets?.planned_area_ha??null,condition:"AWAITING_APPLICABLE_SCIENCE_AND_FIELD_CONDITIONS"};
 const defaultMeasure=productionMeasureIntentV1.parse(kind==="SOWING"?{...common,kind,seed_rate_seeds_per_ha:null,depth_cm:null}:kind==="IRRIGATION"?{...common,kind,gross_depth_mm:null}:{...common,kind,product_label:null,product_rate_kg_per_ha:null});
 const science=b.basis.manager_production_science as any;
 const candidates=Array.isArray(science?.result?.candidates)?science.result.candidates.filter((x:any)=>x.measure?.kind===kind&&x.action_authority===false):[];
 if(science&&(science.result?.production_evidence_sha256!==r.input_sha256||science.result?.program_fact_id!==p.fact_id||science.result?.action_authority!==false))throw Error("WORK_SCIENCE_BASIS_INVALID");
 const selected=scienceCandidateId?candidates.find((x:any)=>x.candidate_id===scienceCandidateId):candidates.length===1?candidates[0]:undefined;
 if(scienceCandidateId&&!selected)throw Error("WORK_SCIENCE_CANDIDATE_MISMATCH");
 // Evaluate absence by measure, not by the entire season bundle. A sowing
 // candidate is not evidence of irrigation readiness or a reason to hide planning.
 if(planningOnly&&(!science?.selection?.length||scienceCandidateId||!Array.isArray(science.result?.candidates)||candidates.length!==0))throw Error("WORK_PLANNING_ONLY_INVALID");
 if(!planningOnly&&science?.selection&&!selected)throw Error(candidates.length>1?"WORK_SCIENCE_CANDIDATE_SELECTION_REQUIRED":"WORK_NO_APPLICABLE_SCIENCE_CANDIDATE");
 const m=selected?productionMeasureIntentV1.parse(selected.measure):defaultMeasure;
 const seed=r.seed?{crop_code:r.seed.crop_code,variety_name:r.seed.variety_name,lot_code:r.seed.lot_code,maturity_system:r.seed.maturity_system,maturity_value:r.seed.maturity_value,original_sha256:r.seed.original_sha256}:null;
 const binding={program_fact_id:p.fact_id,basis_fact_id:b.fact_id,production_evidence_sha256:r.input_sha256,seasonal_fact_id:r.seasonal_ref?.fact_id??null,
 area_source:m.area_ha===null?"UNKNOWN":"DECLARED_PROGRAM_TARGET",seed,history_refs:r.historical_records.map((h:any)=>({season_id:h.season_id,fact_id:h.fact_id})),
 soil_report_confirmation_fact_id:report?.confirmation_fact_id??null,soil_reference_result_sha256:diagnosis?.result_sha256??null,
 mcft_trace:trace?.mcft?{scope:trace.mcft.scope,state_record:trace.mcft.state_record,forecast_record:trace.mcft.forecast_record,semantics:trace.mcft.semantics}:null,
 adr_trace:trace?.adr?{review_id:trace.adr.review_id,assessment_refs:trace.adr.assessment_refs,semantics:trace.adr.semantics}:null,
 ...(selected?{science_candidate_id:selected.candidate_id,science_result_sha256:selected.source_result_sha256,science_bundle_sha256:science.result_sha256,science_details:selected.details,scientific_reference:{basis_fact_id:b.fact_id,result_sha256:science.result_sha256,result:science.result.results[selected.source],source_selection:science.selection,semantics:science.result.semantics}}:{}),missing_scientific_inputs:selected?(selected.details?.missing_inputs??[]):missing,scientific_qualification:"NOT_ESTABLISHED",action_authority:false};
 const seedRequirement=reviewedSowingSeedDemandV1(m,selected?.details,selected?science.result.results[selected.source]:null,selected?{program:p,evidence:r,aggregate:science.result,candidate:selected}:undefined);
 return {measure:m,binding,...(seedRequirement!==undefined?{seed_requirement_seeds:seedRequirement}:{})};
}
type WholeSeedReferenceContextV1={program:Program;evidence:unknown;aggregate:unknown;candidate:unknown};
const sha=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
function boundWholeSeedReference(m:ProductionMeasureIntentV1,details:unknown,result:any,context:WholeSeedReferenceContextV1|undefined):number{
 const marker=result.whole_seed_requirement_reference;
 const p=context?.program,e=context?.evidence as any,a=context?.aggregate as any,c=context?.candidate as any;
 const {result_sha256:resultHash,...resultBody}=result,{result_sha256:aggregateHash,...aggregateBody}=a??{},{input_sha256:evidenceHash,...evidenceBody}=e??{};
 const q=(details as any)?.seed_requirements?.seeds;
 // Candidate is the original server-verified aggregate member, not an
 // arbitrary manager amount. Preserve original agronomy rate and use the
 // original authoritative whole-count output only when exact evidence holds.
 if(!p||!e||!a||!c||marker?.semantics!=='WHOLE_SEED_REQUIREMENT_CEIL_ONCE_REFERENCE_NOT_ACTUAL'||marker.quantity_unit!=='SEEDS'||
  !sha(resultHash)||resultHash!==digest(resultBody)||!sha(aggregateHash)||aggregateHash!==digest(aggregateBody)||!sha(evidenceHash)||evidenceHash!==digest(evidenceBody)||
  !result.source||!sha(result.source_parameters_sha256)||result.source_parameters_sha256!==digest(result.source)||
  result.kind!=='SOWING'||result.status!=='REFERENCE_CANDIDATE'||result.test_only!==true||result.production_eligible!==false||result.action_authority!==false||result.scientific_qualification!=='NOT_ESTABLISHED'||
  result.program_fact_id!==p.fact_id||result.season_id!==p.payload.season_id||!keys.every(k=>result.scope?.[k]===p.payload[k])||
  e.program_fact_id!==p.fact_id||e.program_id!==p.payload.program_id||e.season_id!==p.payload.season_id||!keys.every(k=>e.scope?.[k]===p.payload[k])||e.test_only!==true||e.action_authority!==false||
  e.seed?.source_kind!=='RETAINED_ORIGINAL'||!label(e.seed?.lot_code,256)||!sha(e.seed?.original_sha256)||!id(e.seasonal_ref?.fact_id)||e.seasonal_ref.original_sha256!==e.seed.original_sha256||
  marker.seed_fact_id!==e.seasonal_ref.fact_id||marker.seed_fact_id!==result.seed_fact_id||marker.seed_label_sha256!==e.seed.original_sha256||marker.lot_code!==e.seed.lot_code||
  !id(marker.seed_quality_ref?.fact_id)||!sha(marker.seed_quality_ref?.content_sha256)||digest(marker.seed_quality_ref)!==digest(result.seed_quality_ref)||result.variety_name!==e.seed.variety_name||
  a.program_fact_id!==p.fact_id||a.season_id!==p.payload.season_id||a.production_evidence_sha256!==evidenceHash||a.test_only!==true||a.production_eligible!==false||a.action_authority!==false||a.scientific_qualification!=='NOT_ESTABLISHED'||
  digest(a.results?.sowing)!==digest(result)||!Array.isArray(a.candidates)||a.candidates.filter((x:any)=>x.candidate_id==='SOWING_REFERENCE').length!==1||!a.candidates.some((x:any)=>digest(x)===digest(c))||c.candidate_id!=='SOWING_REFERENCE'||c.source!=='sowing'||c.action_authority!==false||c.source_result_sha256!==digest(result)||
  digest(c.details)!==digest(details)||digest(c.measure)!==digest(m)||!Array.isArray(result.candidate_windows)||digest({...result.measure,condition:result.candidate_windows.length?'REFERENCE_WINDOW_REVIEW_REQUIRED':'REFERENCE_RATE_ONLY_WAIT_OR_CHECK_CONDITIONS'})!==digest(m)||
  m.kind!=='SOWING'||m.area_ha===null||m.area_ha!==p.payload.targets?.planned_area_ha||m.seed_rate_seeds_per_ha===null||typeof q!=='number'||!Number.isSafeInteger(q)||q<1||q!==result.seed_requirements?.seeds||q!==Math.ceil(m.area_ha*m.seed_rate_seeds_per_ha))throw Error('WORK_REVIEWED_SEED_REQUIREMENT_INVALID');
 return q;
}
export function reviewedSowingSeedDemandV1(m:ProductionMeasureIntentV1,details:unknown,result:unknown,context?:WholeSeedReferenceContextV1):number|undefined{
 const science=result as any;
 // Keep the original independently admitted reviewed NL result semantics.
 if(science?.source?.definition==="GEOX_REVIEWED_CUSTOMER_SOWING_V1"){
  const count=(details as {seed_requirements?:{seeds?:unknown}}|null|undefined)?.seed_requirements?.seeds;
  if(science.source.use_ceiling!=="CUSTOMER_INTERNAL_TEST_ONLY_SOWING_REFERENCE"||m.kind!=="SOWING"||
    m.area_ha===null||m.seed_rate_seeds_per_ha===null||typeof count!=="number"||!Number.isSafeInteger(count)||count<1||
    count!==science.seed_requirements?.seeds||count!==Math.ceil(m.area_ha*m.seed_rate_seeds_per_ha))
    throw Error("WORK_REVIEWED_SEED_REQUIREMENT_INVALID");
  return count;
 }
 if(science?.whole_seed_requirement_reference===undefined)return undefined;
 return boundWholeSeedReference(m,details,science,context);
}
export function summarizeProductionMeasureV1(m:ProductionMeasureIntentV1,reviewedWholeSeeds?:number){
 const rate=m.kind==="SOWING"?m.seed_rate_seeds_per_ha:m.kind==="IRRIGATION"?m.gross_depth_mm:m.product_rate_kg_per_ha;
 const total=reviewedWholeSeeds??(m.area_ha===null||rate===null?null:m.area_ha*rate*(m.kind==="IRRIGATION"?10:1));
 if(total!==null&&!Number.isFinite(total))throw Error("WORK_INTENT_INVALID");
 return {phase:m.kind==="SOWING"||m.kind==="BASE_FERTILIZATION"?"SOWING":"CROP_MANAGEMENT",declared_quantity:total,quantity_unit:m.kind==="SOWING"?"SEEDS":m.kind==="IRRIGATION"?"M3_GROSS":"KG_PRODUCT",semantics:"MANAGER_DECLARED_ARITHMETIC_NOT_RECOMMENDATION",availability:"NOT_ESTABLISHED",scientific_window:null,action_authority:false} as const;
}
type ReferenceCandidateSelectionV1={reference_result_sha256:string;sample_id:string;row_number:number;source_confirmation_fact_id:string};
export type DeclaredSoilWorkDetailsV1={declared_work_window?:{start_date:string;end_date:string};declared_resource_need?:string;reference_candidate?:ReferenceCandidateSelectionV1;production_measure?:ProductionMeasureIntentV1;production_measure_template?:TemplateKind;planning_only?:true;science_candidate_id?:string;resource_anchor_field_id?:string;resource_source_fact_id?:string};
const hex=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const day=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function parseDeclaredSoilWorkDetailsV1(i:Record<string,unknown>):DeclaredSoilWorkDetailsV1{
 const result:DeclaredSoilWorkDetailsV1={};
 if(Object.hasOwn(i,"declared_work_window")){
  const w=i.declared_work_window;
  if(!w||typeof w!=="object"||Array.isArray(w))throw Error("WORK_INTENT_INVALID");
  const x=w as Record<string,unknown>;
  if(Object.keys(x).length!==2||!day(x.start_date)||!day(x.end_date)||x.start_date>x.end_date)throw Error("WORK_INTENT_INVALID");
  result.declared_work_window={start_date:x.start_date,end_date:x.end_date};
 }
 if(Object.hasOwn(i,"declared_resource_need")){
  if(!label(i.declared_resource_need,500))throw Error("WORK_INTENT_INVALID");
  result.declared_resource_need=i.declared_resource_need;
 }
 if(Object.hasOwn(i,"reference_candidate")){
  const v=i.reference_candidate;
  if(!v||typeof v!=="object"||Array.isArray(v))throw Error("WORK_INTENT_INVALID");
  const x=v as Record<string,unknown>;
  if(Object.keys(x).length!==4||!hex(x.reference_result_sha256)||!id(x.sample_id)||typeof x.row_number!=="number"||!Number.isSafeInteger(x.row_number)||x.row_number<2||!id(x.source_confirmation_fact_id))throw Error("WORK_INTENT_INVALID");
  result.reference_candidate={reference_result_sha256:x.reference_result_sha256,sample_id:x.sample_id,row_number:x.row_number,source_confirmation_fact_id:x.source_confirmation_fact_id};
 }
 if(Object.hasOwn(i,"production_measure")){
  const parsed=productionMeasureIntentV1.safeParse(i.production_measure);
  if(!parsed.success||result.reference_candidate)throw Error("WORK_INTENT_INVALID");
  result.production_measure=parsed.data;
 }
 if(Object.hasOwn(i,"production_measure_template")){
  const parsed=templateKind.safeParse(i.production_measure_template);
  if(!parsed.success||result.production_measure||result.reference_candidate)throw Error("WORK_INTENT_INVALID");
  result.production_measure_template=parsed.data;
 }
 if(Object.hasOwn(i,"planning_only")){
  if(i.planning_only!==true||!result.production_measure_template||Object.hasOwn(i,"science_candidate_id"))throw Error("WORK_PLANNING_ONLY_INVALID");
  result.planning_only=true;
 }
 if(Object.hasOwn(i,"science_candidate_id")){if(!result.production_measure_template||!id(i.science_candidate_id))throw Error("WORK_INTENT_INVALID");result.science_candidate_id=i.science_candidate_id;}
 if(Object.hasOwn(i,"resource_anchor_field_id")||Object.hasOwn(i,"resource_source_fact_id")){
  if(!id(i.resource_anchor_field_id)||!id(i.resource_source_fact_id)||(!result.production_measure_template&&!result.production_measure))throw Error("WORK_RESOURCE_SOURCE_REFERENCE_INVALID");
  result.resource_anchor_field_id=i.resource_anchor_field_id;result.resource_source_fact_id=i.resource_source_fact_id;
 }
 return result;
}
// Exact selection from the server-resolved, verified retained Basis.
// The manager supplies identifiers only, never requested tests or authority.
function bindReferenceCandidate(b:Basis,selection:ReferenceCandidateSelectionV1){
 const diagnosis=b.basis.manager_soil_diagnosis as any,report=b.basis.manager_soil_report as any,result=diagnosis?.result;
 const fail=()=>{throw Error("WORK_REFERENCE_CANDIDATE_MISMATCH");};
 if(diagnosis?.result_sha256!==selection.reference_result_sha256||result?.status!=="REFERENCE_EVALUATED"||result.test_only!==true||result.action_authority!==false||result.scientific_qualification!=="NOT_ESTABLISHED"||
 report?.confirmation_fact_id!==selection.source_confirmation_fact_id||result.report_ref?.confirmation_fact_id!==selection.source_confirmation_fact_id||!Array.isArray(result.candidate_work))return fail();
 const found=result.candidate_work.filter((w:any)=>w?.sample_id===selection.sample_id&&w.row_number===selection.row_number&&w.source_confirmation_fact_id===selection.source_confirmation_fact_id);
 const w=found[0];
 if(found.length!==1||w.kind!=="SOIL_LAB_FOLLOWUP"||w.status!=="CANDIDATE_ONLY"||w.dispatch_authority!==false||w.requires_representative_sample_confirmation!==true||
 !Array.isArray(w.requested_tests)||w.requested_tests.length!==1||w.requested_tests[0]!=="BUFFER_PH_OR_LIME_REQUIREMENT"||!label(w.reason_code,128))return fail();
 return {...selection,kind:"SOIL_LAB_FOLLOWUP" as const,requested_tests:[...w.requested_tests] as string[],reason_code:w.reason_code as string,requires_representative_sample_confirmation:true as const,semantics:"MANAGER_SELECTED_REFERENCE_CANDIDATE_NOT_DISPATCH" as const,action_authority:false as const};
}

export function preparePreseasonSoilWorkDraftV1(input:{
  scope:Scope & {actor_id:string}; currentProgram:Program; basis:Basis; intent:unknown;lane?:ManagerWorkLaneV1;autonomous_origin?:AutonomousWorkOriginV1;
}){
  const {scope,currentProgram:p,basis:b}=input;
  if(!keys.every(k=>id(scope[k])&&p.payload[k]===scope[k]&&b.snapshot.scope[k]===scope[k])||!id(scope.actor_id))
    throw Error("WORK_SCOPE_MISMATCH");
  if(!id(p.fact_id)||!id(p.payload.program_id)||!id(p.payload.season_id)||p.source!=="manager/field-program/v1"||p.payload.status!=="DRAFT")
    throw Error("WORK_PROGRAM_NOT_DRAFT");
  if(!id(b.fact_id)||b.basis.program_id!==p.payload.program_id||b.basis.program_fact_id!==p.fact_id||
    b.snapshot.scope.season_id!==p.payload.season_id||b.snapshot.scope.zone_id!==null||
    b.basis.status!=="PARTIAL"||b.basis.authority_state!=="TRACE_ONLY"||
    b.basis.test_only!==true||b.basis.action_authority!==false||b.basis.production_eligible!==false)
    throw Error("WORK_BASIS_MISMATCH");
  const raw=input.intent;
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("WORK_INTENT_INVALID");
  const i=raw as Record<string,unknown>;
  if(Object.keys(i).some(k=>!["request_id","expected_program_fact_id","basis_fact_id","reason","responsible_party","declared_work_window","declared_resource_need","reference_candidate","production_measure","production_measure_template","planning_only","science_candidate_id","resource_anchor_field_id","resource_source_fact_id"].includes(k))||
    !id(i.request_id)||!id(i.expected_program_fact_id)||!id(i.basis_fact_id)||!label(i.reason,1000)||
    !(i.responsible_party===null||label(i.responsible_party,256)))
    throw Error("WORK_INTENT_INVALID");
  if(i.expected_program_fact_id!==p.fact_id||i.basis_fact_id!==b.fact_id)throw Error("WORK_VERSION_CONFLICT");
  const exactScope={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id};
  const work_id=(input.lane==="PRODUCTION"?"fop_measure_":"fop_soil_")+hash([...keys.map(k=>scope[k]),scope.actor_id,i.request_id]);
  const provenance={program_id:p.payload.program_id,program_fact_id:p.fact_id,basis_fact_id:b.fact_id,season_id:p.payload.season_id};
  const details=parseDeclaredSoilWorkDetailsV1(i);
  const template=details.production_measure_template?prepareSourceBoundMeasureV1(p,b,details.production_measure_template,details.science_candidate_id,details.planning_only):null;
  const autonomous=input.autonomous_origin===undefined?undefined:autonomousWorkOriginV1.parse(input.autonomous_origin);
  if(autonomous&&(input.lane!=="PRODUCTION"||!template?.binding.science_candidate_id||template.binding.science_candidate_id!==autonomous.candidate_id||
    autonomous.program_fact_id!==p.fact_id||autonomous.basis_fact_id!==b.fact_id||i.responsible_party!==null||details.declared_work_window||details.declared_resource_need||
    details.resource_anchor_field_id||details.resource_source_fact_id||details.planning_only||details.production_measure||autonomous.supersedes_work_id===work_id||
    autonomous.reference_status==="NO_WORK_NEEDED"))throw Error("AUTONOMOUS_REFERENCE_DRAFT_SCOPE_INVALID");
  const m=template?.measure??details.production_measure;
  if(autonomous?.manual_request){
   if(!m)throw Error('MANUAL_REQUEST_MEASURE_MISSING');
   const summary=summarizeProductionMeasureV1(m,template?.seed_requirement_seeds);
   if(summary.declared_quantity!==autonomous.manual_request.requested_quantity||summary.quantity_unit!==autonomous.manual_request.quantity_unit)throw Error('MANUAL_REQUEST_MEASURE_QUANTITY_CHANGED');
  }
  if(Boolean(m)!==(input.lane==="PRODUCTION")||(m&&details.reference_candidate))throw Error("WORK_INTENT_INVALID");
  if(m&&m.area_ha!==null&&p.payload.targets?.planned_area_ha!=null&&m.area_ha>p.payload.targets.planned_area_ha)throw Error("WORK_MEASURE_AREA_EXCEEDS_PLAN");
  const intent={reason:i.reason,responsible_party:i.responsible_party,...details};
  const referenceBinding=details.reference_candidate?bindReferenceCandidate(b,details.reference_candidate):undefined;
  return {work_id,intent_sha256:hash(autonomous?[exactScope,scope.actor_id,provenance,intent,autonomous]:[exactScope,scope.actor_id,provenance,intent]),scope:exactScope,...provenance,
    kind:m?.kind??"SOIL_SURVEY",status:"DRAFT" as const,prepared_for_actor_id:scope.actor_id,
    need_source:autonomous?(autonomous.manual_request?"SYSTEM_MANUAL_WORK_REQUEST_TEST_ONLY" as const:"SCIENTIFIC_REFERENCE_CANDIDATE_AUTONOMOUS_DELEGATED" as const):template?.binding.science_candidate_id?"SCIENTIFIC_REFERENCE_CANDIDATE_MANAGER_SELECTED" as const:m?"MANAGER_DECLARED_PRODUCTION_MEASURE" as const:"MANAGER_DECLARED_DATA_NEED" as const,...intent,
    ...(m?{production_measure_summary:summarizeProductionMeasureV1(m,template?.seed_requirement_seeds)}:{}),
    ...(template?{production_measure:template.measure,production_source_binding:template.binding}:{}),
    ...(referenceBinding?{reference_candidate_binding:referenceBinding}:{}),
    ...(autonomous?{autonomous_creation:autonomous}:{}),
    ...(details.declared_work_window?{work_window_semantics:"MANAGER_DECLARED_NOT_SCIENTIFIC_WINDOW" as const}:{}),
    ...(details.declared_resource_need?{resource_need_semantics:"DECLARED_NOT_RESERVED_OR_CONFIRMED" as const}:{}),
    responsible_party_semantics:"DECLARED_NOT_ASSIGNED" as const,
    expected_deliverable:m?"MANAGER_MEASURE_REPORT" as const:"SOIL_TEST_REPORT" as const,
    sampling_plan_fact_id:null,report_revision_ref:null,
    scientific_qualification:"NOT_ESTABLISHED" as const,
    persisted:false,action_authority:false,test_only:true,production_eligible:false};
}
