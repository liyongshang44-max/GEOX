import {pendingManagerCropV1} from "./managerPendingCropV1";
import ManagerNextStepV1,{selectManagerNextStepV1} from "./ManagerNextStepV1";
import {BUILTIN_CROP_DESCRIPTORS_V1,cropScienceReferencesChangedV1,cropThermalReferencesChangedV1,seedLabelCropIdentityMatchesV1,type CropSkillSnapshotV1} from "../../../../../packages/crop-skills/src/index";
import {ManagerFieldNavigation,ManagerProductNavigation,autoOpenManagerProgramV1,type FieldPanel} from "./ManagerFieldNavigationV1";
export {uniqueCurrentManagerProgramV1} from "./ManagerFieldNavigationV1";
import {productionReferenceChangesV1,type ProductionReferenceSummary} from './managerReferenceChangesV1';
import {AdrCurrentScienceReferenceV1,ProductionReferenceReadout} from './ManagerScienceReferenceReadoutV1';
import ManagerLocalObservationV1 from './ManagerLocalObservationV1';
import ManagerDeviceConnectionV1 from './ManagerDeviceConnectionV1';
import ManagerAutonomousWeatherReferenceV1,{currentAutonomousWeatherTraceV1,type AutonomousWeatherReferenceV1} from './ManagerAutonomousWeatherReferenceV1';
import {ManagerSeasonThermalProgressV1,ManagerSowingCorrectionV1,ManagerFopStageReviewV1,type ManagerSeasonThermalContextV1} from "./ManagerSeasonThermalProgressV1";
import ManagerAgronomyPdfPreviewV1 from './ManagerAgronomyPdfPreviewV1';
import {harvestCsvDraftV1,harvestCsvHeaderV1} from "./managerHarvestCsvV1";
import {fertilizerCsvDraftV1,fertilizerCsvHeaderV1} from "./managerFertilizerCsvV1";
import {seedCsvDraftV1,seedCsvHeaderV1} from "./managerSeedCsvV1";
import ManagerPlanExecutionEvidenceV1 from "./ManagerPlanExecutionEvidenceV1";
import {OperatingRecordEditor,OperatingYearSummary,OperatingVersionHistory,PriorSeasonOperatingReference,farmOperatingSubtotal,operatingDraft,operatingRecords,emptyOperatingDraft,type OperatingRecords,type OperatingYear} from "./ManagerOperatingRecordsV1";
import React from "react";
import {managerApi,checkedRegisteredDeviceDiscovery,type FieldResources,type ManagedField,type ManagerTransport,type Review,type Boundary,type RetainedPublicContext,type RetainedS2Reference,type SoilDoc,type ClimateContext,type ScientificResult,type Assessment,ManagerApiError} from "../../api/managerWorkspaceV1";
import ManagerWorkspaceV1 from "./ManagerWorkspaceV1";
import ManagerMcftHistoryV1 from './ManagerMcftHistoryV1';
import FieldGisMap from "../../components/FieldGisMap";
import ManagedFieldBasemapV1,{FirstFieldMapV1,estimateDrawnAreaHaV1} from "../customer/pages/ManagedFieldBasemapV1";
import type {BasemapGeometryV1} from "../customer/pages/leafletRuntimeV1";
import {parsePolygon,parseManagerBoundaryImportV1,type Geometry} from "../../api/managerWorkspaceV1";
import './manager-decision-workbench.css';
import {ProductPageShell,ProductPageHeader,ProductSectionCard} from "../../design-system/product";

type Priority="low"|"medium"|"high";
const keys=["yield_priority","quality_priority","residue_priority","water_saving_priority","cost_priority"] as const;
type GoalKey=typeof keys[number];
type PriorityIntent="DECLARED"|"UNSET"|"LEGACY_UNKNOWN";
type GoalProfile=Record<GoalKey,Priority|null>&{manager_intent?:Record<GoalKey,PriorityIntent>};
const priorityText:Record<Priority,string>={low:"低",medium:"中",high:"高"};
const draftPriorities=(p:GoalProfile):Record<GoalKey,string>=>Object.fromEntries(keys.map(k=>[k,p[k]===null?"":p.manager_intent?.[k]==="DECLARED"?p[k]:`legacy:${p[k]}`])) as Record<GoalKey,string>;
const serializePriorities=(draft:Record<GoalKey,string>):GoalProfile=>{
 const values={} as Record<GoalKey,Priority|null>,manager_intent={} as Record<GoalKey,PriorityIntent>;
 for(const k of keys){const v=draft[k];if(v===""){values[k]=null;manager_intent[k]="UNSET";continue;}
  const legacy=v?.startsWith("legacy:"),p=legacy?v.slice(7):v;if(!["low","medium","high"].includes(p))throw Error("经营优先级无效");
  values[k]=p as Priority;manager_intent[k]=legacy?"LEGACY_UNKNOWN":"DECLARED";
 }
 return {...values,manager_intent};
};
const labels:Record<GoalKey,string>={yield_priority:"产量",quality_priority:"品质",residue_priority:"残留控制",water_saving_priority:"节水",cost_priority:"成本"};
type HarvestProduct=string;
type YieldBasis={product_type:HarvestProduct;moisture_pct:number|null;semantics:"MANAGER_DECLARED_PRODUCTION_TARGET"};
type TargetDraft={product:HarvestProduct|"";moisture:string;tonnes:string};
const blankTarget=():TargetDraft=>({product:"",moisture:"",tonnes:""});
const productLabels:Record<HarvestProduct,string>={SILAGE_MAIZE:"青贮玉米",GRAIN_MAIZE:"籽粒玉米",SOYBEAN_GRAIN:"大豆籽粒"};
type Editable={variety_code?:string|null;goal_profile:GoalProfile;targets:{yield_kg_per_ha:number|null;seasonal_irrigation_mm:number|null;planned_area_ha?:number|null;yield_target_basis?:YieldBasis};constraints:{forbid_pesticide_classes:string[];forbid_fertilizer_types:string[];max_irrigation_mm_per_day:number|null;manual_approval_required_for:string[];allow_night_irrigation:boolean};budget:{max_cost_total:number|null;currency:string}|null};
type Program={fact_id:string;occurred_at:string;source:string;payload:Editable&{crop_skill_snapshot?:CropSkillSnapshotV1;program_id:string;field_id:string;season_id:string;crop_code:string;name?:string|null;status:string;intent_predecessor_fact_id?:string;crop_selection?:{review_id:string;review_basis_sha256:string;selected_crop_code:string;target_start_date:string;target_end_date:string;semantics:string;business_objective?:'IMPROVE_PROFIT'|'ACHIEVE_PRODUCTION_TARGET';selection_reason?:string};revision?:{previous_fact_id:string|null;edited_by:string;edited_at:string;reason?:string}|null}};
type PendingProgramIntent={fact_id:string;occurred_at:string;source:"manager/field-program-intent/v1";payload:Editable&{program_id:string;field_id:string;crop_code:string;name:string;status:"INTENT_ONLY";test_only:true;production_eligible:false;action_authority:false;crop_skill_snapshot?:CropSkillSnapshotV1}};
type Season={season_id:string;crop:string;start_date:string|null;end_date:string|null;status:string};
type Inputs={pending_intents?:PendingProgramIntent[];crop_catalog?:CropSkillSnapshotV1[];program_write_available?:boolean;basis_capture_available?:boolean;additional_sowing_available?:true;additional_first_season_available?:true;additional_next_season_available?:true;additional_field_plan_access?:"DRAFTS_ONLY"|"READ_ONLY";active_season_intake_available?:true;sowing_correction_available?:true;active_season_declarations?:Record<string,string>;active_season_sowing_dates?:Record<string,{earliest_date:string;latest_date:string}>;active_season_thermal_context?:Record<string,ManagerSeasonThermalContextV1>;field_id:string;seasons:Season[];programs:Program[];w3_reference_available?:true;farm_sowing_available?:true;farm_setup_available?:true};

type ReportRef={document_id:string;revision:number;candidate_sha256:string};
type ReportEvidence=ReportRef&{original_sha256:string;boundary_sha256:string;uploaded_at:string;confirmed_at:string;authority_ceiling:"MANAGER_CONFIRMED_REPORT_ASSERTION_ONLY"};
type SoilWork={fact_id:string;created_at:string;draft:{work_id:string;scope:{field_id:string};program_id:string;program_fact_id:string;basis_fact_id:string;season_id:string;kind:"SOIL_SURVEY";status:"DRAFT";reason:string;responsible_party:string|null;responsible_party_semantics:"DECLARED_NOT_ASSIGNED";declared_work_window?:{start_date:string;end_date:string};work_window_semantics?:"MANAGER_DECLARED_NOT_SCIENTIFIC_WINDOW";declared_resource_need?:string;resource_need_semantics?:"DECLARED_NOT_RESERVED_OR_CONFIRMED";expected_deliverable:"SOIL_TEST_REPORT";persisted:true;action_authority:false;test_only:true;production_eligible:false}};
type SoilCandidate={kind:"SOIL_LAB_FOLLOWUP";status:"CANDIDATE_ONLY";sample_id:string;row_number:number;requested_tests:string[];reason_code:string;source_confirmation_fact_id:string;dispatch_authority:false};
type SoilDiagnosisResult={status:"REFERENCE_EVALUATED"|"NOT_EVALUATED";reason_code?:string;rule:{id:string;version:string;critical_ph:number;target_ph:number;source_url:string};test_only:true;action_authority:false;scope?:{field_id:string};report_ref?:ReportRef;result_sha256?:string;assessments:{sample_id:string;row_number:number;value:number;unit:string;method:string;diagnosis:string}[];candidate_work:SoilCandidate[]};
type SoilDiagnosis={report_sha256:string;result_sha256:string;result:SoilDiagnosisResult};
type FeedbackDiagnosis={basis_fact_id:string;report_sha256:string;result_sha256:string|null;retained_result_sha256:string;rule_id:string;rule_version:string;status:SoilDiagnosisResult["status"];candidate_work:SoilCandidate[]};
const isSha=(x:unknown)=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
const candidateValid=(w:SoilCandidate)=>w?.kind==="SOIL_LAB_FOLLOWUP"&&w.status==="CANDIDATE_ONLY"&&w.dispatch_authority===false&&typeof w.sample_id==="string"&&Array.isArray(w.requested_tests)&&w.requested_tests.includes("BUFFER_PH_OR_LIME_REQUIREMENT");
const soilDiagnosisNames:Record<string,string>={LOW_PH_RISK:"低 pH 风险",AT_CRITICAL_PH:"达到临界 pH",BELOW_TARGET_PH:"低于目标 pH",AT_OR_ABOVE_TARGET_PH:"达到或高于参考目标 pH"};
function SoilDiagnosisView({diagnosis,onCandidate}:{diagnosis:SoilDiagnosis;onCandidate?:(w:SoilCandidate)=>void}){
 const r=diagnosis.result;
 const names=soilDiagnosisNames;
 return <section aria-label="土壤酸度参考诊断"><h3>土壤酸度参考诊断（隔离测试）</h3><p>美国特拉华州矿质土籽粒玉米参考；非本田适用性或石灰处方。</p>{r.status==="NOT_EVALUATED"?<p>未评价：{r.reason_code}</p>:<><p>报告版本：{r.report_ref?.revision}；临界 pH {r.rule.critical_ph}，目标 pH {r.rule.target_ph}。</p><ul>{r.assessments.map(a=><li key={a.row_number}>样本 {a.sample_id}：pH {a.value}（{a.method}） · {names[a.diagnosis]??a.diagnosis}</li>)}</ul>{r.candidate_work.length===0?<p>此参考规则未触发补充检测候选；不代表土壤全部适宜。</p>:r.candidate_work.map(w=><div key={w.row_number}><p>候选工作：样本 {w.sample_id} 补测缓冲 pH 或石灰需求；需确认样本代表性。</p>{onCandidate&&<button type="button" className="customerButton" onClick={()=>onCandidate(w)}>采用此资料需求</button>}</div>)}</>}<p>科学资格未建立；不产生石灰用量、产量预测或作业权限。<a href="https://www.udel.edu/academics/colleges/canr/cooperative-extension/fact-sheets/measurement-management-pH/" target="_blank" rel="noreferrer">参考来源</a></p><details><summary>精确科学结果引用</summary><p>报告摘要：{diagnosis.report_sha256}</p><p>保留结果摘要：{diagnosis.result_sha256}</p></details></section>;
}
type SoilFeedback={fact_id:string;feedback:{work_id:string;program_id:string;baseline_program_fact_id:string;baseline_basis_fact_id:string;successor_program_fact_id:string;successor_basis_fact_id:string;report:ReportEvidence;decision:"REVISE"|"MAINTAIN";reason:string;status:"MANAGER_FEEDBACK_RECORDED";sampling_execution:"NOT_ESTABLISHED";scientific_consumption:"NOT_ESTABLISHED"|"TEST_ONLY_REFERENCE_EVALUATED";soil_diagnosis?:FeedbackDiagnosis;action_authority:false;test_only:true;production_eligible:false}};
const reportKey=(d:ReportRef)=>d.document_id+":"+d.revision+":"+d.candidate_sha256;
// Preserve the chosen document across a confirmed correction, never silently
// replace it with another report. Server capture still verifies exact current bytes.
function currentPlanReport<T extends ReportRef>(choices:T[],prior?:ReportRef):T|undefined{
 if(!prior)return choices.length===1?choices[0]:undefined;
 const same=choices.filter(r=>r.document_id===prior.document_id);
 return same.length===1&&(same[0].revision>prior.revision||same[0].revision===prior.revision&&same[0].candidate_sha256===prior.candidate_sha256)?same[0]:undefined;
}
// The plan has its own live report read; an unavailable catalog must not be
// interpreted as permission to replace an explicitly selected report.
async function readPlanReportDocuments(transport:ManagerTransport,field:string):Promise<SoilDoc[]|null>{
 try{
  const x=await managerApi(transport).documents(field);
  if(x.field_id!==field||!Array.isArray(x.documents))throw Error("报告范围不符");
  return x.documents;
 }catch(e){if(e instanceof ManagerApiError&&e.status===403)return null;throw e;}
}
type ManagerProgramSnapshot={scope:{field_id:string;season_id:string};decision_time:string;program_fact_id:string;program_fact_occurred_at:string;source_ref:string;payload:Program["payload"];declared_target_total_kg:number|null;semantics:string};
type Basis={fact_id:string;snapshot:{scope:{field_id:string;season_id:string};decision_time:string;assertions:{kind:string;value:unknown;source_ref:string;limitations:string[]}[]};basis:{weather_reference?:{source?:string;retrieved_at:string;from_utc:string;until_utc:string;season_overlap:"OVERLAP"|"OUTSIDE"|"UNKNOWN";boundary_version:string;result_sha256:string};weather_reference_status?:string;satellite_reference?:{rows:{scene_id:string;sensing_time_utc:string;status:string}[];season_overlap:"OVERLAP"|"OUTSIDE"|"UNKNOWN";boundary_version:string};satellite_reference_status?:string;manager_program_snapshot?:ManagerProgramSnapshot;manager_program_snapshot_sha256?:string;source_markers?:string[];manager_soil_report?:ReportEvidence;manager_soil_report_sha256?:string;manager_soil_diagnosis?:SoilDiagnosis;status:string;decision_time:string;evidence_cutoff:string;program_fact_id:string;missing_sources:string[];state_refs:string[];forecast_refs:string[];knowledge_claim_refs:string[];freshness:string;uncertainty:string;action_authority:false;production_eligible:false;source_trace?:{approval_ref:string;authority_state:'TRACE_ONLY';mcft:{scope:{season_id:string;zone_id:string};state_record:{object_ref:string;object_hash:string;logical_time:string};forecast_record:{object_ref:string;object_hash:string;logical_time:string};semantics:string}|null;adr:{review_id:string;journal_sha256:string;assessment_refs:{logical_id:string;version:string;semantic_hash:string}[];recorded_at:string;semantics:string}|null}}};

const defaultCropName=(x:string)=>({CORN:'玉米',MAIZE:'玉米',SOYBEAN:'大豆',WHEAT:'小麦'} as Record<string,string>)[x.toUpperCase()]??x;
const cropName=defaultCropName;
const cropCode=(x:string)=>x.toUpperCase()==='MAIZE'?'CORN':x.toUpperCase();
const matchesSeason=(s:Season,r:Review,crop:string)=>cropCode(s.crop??'')===cropCode(crop)&&s.start_date===r.intent.target_start_date&&s.end_date===r.intent.target_end_date&&['PLANNED','ACTIVE'].includes(s.status);
const scienceLabel=(s:string)=>({DIRECTLY_APPLICABLE:'直接适用',APPLICABLE_WITH_GOVERNED_TRANSFORM:'需受控转换',CALIBRATION_REQUIRED:'需要当地校准',BOUNDED_EXTRAPOLATION:'有界外推',UNRESOLVED:'未解决',CONFLICT:'存在冲突',NOT_RELEVANT:'与本问题无关',CONTEXT_REQUIRED:'需补充条件',NOT_APPLICABLE:'不适用'} as Record<string,string>)[s]??'待核对原生评价';
// A blocked knowledge member with only crop.code=MISMATCH is an excluded other-crop source,
// not a finding that this field has a scientific production conflict.
const otherCropExcluded=(a:ScientificResult['assessments'][number])=>a.transport_status==='CONFLICT'&&a.runtime_use==='BLOCKED'&&a.conditions?.length===1&&a.conditions[0].semantic_id==='crop.code'&&a.conditions[0].status==='MISMATCH';
const recordedScienceLabel=(a:ScientificResult['assessments'][number])=>otherCropExcluded(a)?'其他作物知识已排除':scienceLabel(a.transport_status);
const scienceConditionLabel=(semantic:string,status:string)=>({MATCH:'符合',MISMATCH:'不符合',MISSING:'缺少资料',UNKNOWN:'待核对'} as Record<string,string>)[status]??status;
const scienceConditionName=(semantic:string)=>semantic==='crop.code'?'作物类型':semantic;
const valueText=(v:number|null|undefined,suffix:string)=>v==null?'未知':v.toLocaleString('zh-CN',{maximumFractionDigits:2})+suffix;
const id=(x:string)=>/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const part=(x:string)=>{if(!id(x))throw Error("标识无效");return encodeURIComponent(x);};
const scalar=(v:string)=>{if(v.trim()==="")return null;const n=Number(v);if(!Number.isFinite(n)||n<0)throw Error("数值必须为非负有限数");return n;};
const list=(v:string)=>v.split(/[,，]/).map(x=>x.trim()).filter(Boolean);
type Form={name:string;season:string;revisionReason:string;priorityIntentVersion:1;priorities:Record<GoalKey,string>;yieldTarget:string;yieldBasis:YieldBasis|null;varietyCode:string;varietyTouched:boolean;area:string;areaTouched:boolean;irrigation:string;daily:string;currency:string;cost:string;pesticides:string;fertilizers:string;approval:string;night:boolean};
const empty=():Form=>({name:"",season:"",revisionReason:"",priorityIntentVersion:1,priorities:{yield_priority:"",quality_priority:"",residue_priority:"",water_saving_priority:"",cost_priority:""},yieldTarget:"",yieldBasis:null,varietyCode:"",varietyTouched:false,area:"",areaTouched:false,irrigation:"",daily:"",currency:"",cost:"",pesticides:"",fertilizers:"",approval:"",night:false});
// Keep only manager-entered TEST_ONLY new-season draft inputs in the current browser tab.
type PendingPlan={crop:string;seasonId:string;requestId:string;start:string;end:string;form:Form};
const pendingKey=(field:string)=>"geox-r2-test-plan-pending:"+field;
function readPending(field:string):PendingPlan|null{
 try{const raw=sessionStorage.getItem(pendingKey(field));if(!raw)return null;const p=JSON.parse(raw) as PendingPlan;const crop=pendingManagerCropV1(p);
 if(typeof p.seasonId!=="string"||typeof p.requestId!=="string"||!id(p.seasonId)||!id(p.requestId)||!/^\d{4}-\d{2}-\d{2}$/.test(p.start)||!/^\d{4}-\d{2}-\d{2}$/.test(p.end)||p.start>p.end||typeof p.form?.name!=="string"||!p.form.name.trim()||!crop)return null;
 const form:Form={...p.form,priorityIntentVersion:1,priorities:p.form.priorityIntentVersion===1?p.form.priorities:Object.fromEntries(keys.map(k=>[k,p.form.priorities[k]?`legacy:${p.form.priorities[k]}`:""])) as Form["priorities"],revisionReason:"",varietyCode:typeof p.form.varietyCode==="string"?p.form.varietyCode:"",varietyTouched:p.form.varietyTouched===true};editable(form);return {...p,crop,form};
 }catch{return null;}
}
function rememberPending(field:string,p:PendingPlan|null){try{if(p)sessionStorage.setItem(pendingKey(field),JSON.stringify(p));else sessionStorage.removeItem(pendingKey(field));}catch{/* No browser storage: never automatically replay a write. */}}
const asText=(v:number|null|undefined)=>v==null?"":String(v);
const tonnesInput=(kg:number|null|undefined)=>kg==null?"":String(kg/1000);
function formOf(p:{payload:Editable&{name?:string|null;season_id?:string}}):Form{const v=p.payload;return {name:v.name??"",season:v.season_id??"",revisionReason:"",priorityIntentVersion:1,priorities:draftPriorities(v.goal_profile),yieldTarget:tonnesInput(v.targets?.yield_kg_per_ha),yieldBasis:v.targets?.yield_target_basis??null,varietyCode:v.variety_code??"",varietyTouched:false,area:asText(v.targets?.planned_area_ha),areaTouched:Object.prototype.hasOwnProperty.call(v.targets,"planned_area_ha"),irrigation:asText(v.targets?.seasonal_irrigation_mm),daily:asText(v.constraints.max_irrigation_mm_per_day),currency:v.budget?.currency??"",cost:asText(v.budget?.max_cost_total),pesticides:v.constraints.forbid_pesticide_classes.join(","),fertilizers:v.constraints.forbid_fertilizer_types.join(","),approval:v.constraints.manual_approval_required_for.join(","),night:v.constraints.allow_night_irrigation};}
function editable(v:Form):Editable{
 const area=scalar(v.area);if(area!==null&&(area<=0||area>1e9))throw Error("计划面积必须为正数且不超过系统数值上限");
 if(v.yieldBasis?.moisture_pct!=null&&(!Number.isFinite(v.yieldBasis.moisture_pct)||v.yieldBasis.moisture_pct<0||v.yieldBasis.moisture_pct>=100))throw Error("含水率必须在0至不足100%之间，未知可留空");
 const cost=scalar(v.cost),currency=v.currency.trim().toUpperCase(),yieldTonnes=scalar(v.yieldTarget),yieldKg=yieldTonnes===null?null:yieldTonnes*1000;
 if(yieldKg!==null&&!Number.isFinite(yieldKg))throw Error("目标产量超出数值范围");
 if(v.yieldBasis&&(yieldKg===null||yieldKg<=0||yieldKg>1e9))throw Error("生产目标必须为正数且不超过系统数值上限");
 if((cost!==null||currency)&&!/^[A-Z]{3}$/.test(currency))throw Error("预算必须指定三位币种代码");
 const varietyCode=v.varietyCode.trim();if(varietyCode&&!id(varietyCode))throw Error("品种代码需使用种子标签或正式目录中的代码，且不得包含空格");
 return { ...(varietyCode||v.varietyTouched?{variety_code:varietyCode||null}:{}),goal_profile:serializePriorities(v.priorities),targets:{yield_kg_per_ha:yieldKg,seasonal_irrigation_mm:scalar(v.irrigation),...(area!==null||v.areaTouched?{planned_area_ha:area}:{}),...(v.yieldBasis?{yield_target_basis:v.yieldBasis}:{})},constraints:{max_irrigation_mm_per_day:scalar(v.daily),forbid_pesticide_classes:list(v.pesticides),forbid_fertilizer_types:list(v.fertilizers),manual_approval_required_for:list(v.approval),allow_night_irrigation:v.night},budget:currency?{currency,max_cost_total:cost}:null};
}
// Use existing declared Program targets and constraints; no inferred field demand.
const declaredVolume=(mm:number|null|undefined,area:number|null|undefined)=>mm==null||area==null||!Number.isFinite(mm)||!Number.isFinite(area)||area<=0||mm<0||!Number.isFinite(mm*area*10)?null:mm*area*10;
function WaterPlanEditor({program,disabled,save,dirty}:{dirty:React.MutableRefObject<boolean>;program:Program;disabled:boolean;save:(seasonal:number|null,daily:number|null)=>Promise<void>}){
 const savedSeason=program.payload.targets.seasonal_irrigation_mm,savedDaily=program.payload.constraints.max_irrigation_mm_per_day,area=program.payload.targets.planned_area_ha;
 const [seasonal,setSeasonal]=React.useState(asText(savedSeason)),[daily,setDaily]=React.useState(asText(savedDaily));
 const valid=(v:string)=>v.trim()===""||Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=1e9;
 const s=valid(seasonal)?scalar(seasonal):null,d=valid(daily)?scalar(daily):null;
 const changed=s!==savedSeason||d!==savedDaily;
 React.useLayoutEffect(()=>{dirty.current=seasonal!==asText(savedSeason)||daily!==asText(savedDaily);return()=>{dirty.current=false;};},[dirty,savedSeason,savedDaily,seasonal,daily]);
 return <section aria-label="本季用水计划"><h3>本季用水计划</h3><p>按当前计划面积 {valueText(area," ha")} 换算经营声明；实际需水、可用水及许可仍须核实。</p>
 <div className="r2FormGrid"><label>计划季灌溉目标 mm<input aria-label="计划季灌溉目标 mm" type="number" min="0" step="any" value={seasonal} disabled={disabled} onChange={e=>setSeasonal(e.target.value)}/></label><label>计划每日灌溉上限 mm<input aria-label="计划每日灌溉上限 mm" type="number" min="0" step="any" value={daily} disabled={disabled} onChange={e=>setDaily(e.target.value)}/></label></div>
 <p>拟声明季节水量：{valueText(declaredVolume(s,area)," m³/season")}；拟声明每日上限：{valueText(declaredVolume(d,area)," m³/day")}。</p>
 <p>已保存季节水量：{valueText(declaredVolume(savedSeason,area)," m³/season")}；已保存每日上限：{valueText(declaredVolume(savedDaily,area)," m³/day")}。</p>
 <p>空值为未知，0为明确零值；修改仅保存计划约束的新版本，不代表灌溉方案或执行授权。已有有效报告引用将重新核对并关联。</p>
 <button className="customerButton" type="button" disabled={disabled||!valid(seasonal)||!valid(daily)||!changed} onClick={()=>void save(s,d)}>保存本季用水计划</button>
 </section>;
}
type WaterReferenceInput={program_fact_id:string;eta_mm:480|520|540;flow_m3_per_h:number|null;operating_hours_per_day:number|null};
type WaterReference={field_id:string;program_id:string;program_fact_id:string;test_only:true;production_eligible:false;action_authority:false;declared_target_kg_per_ha:number|null;comparison_semantics:"NUMERIC_REFERENCE_ONLY_MOISTURE_BASIS_NOT_COMPARABLE";seasonal:{model:string;input:{area_ha:number;ym_t_per_ha:number;etm_mm:number;eta_mm:number};ky:number;source_url:string;source_locator:string;ya_t_per_ha:number;total_yield_t:number;test_only:true;field_forecast:false;production_eligible:false;action_authority:false;moisture_basis:"NOT_DECLARED";field_calibration:"NOT_ESTABLISHED";limitations:string[]};supply:{inputs:{flow_m3_per_h:number|null;operating_hours_per_day:number|null;covered_area_ha:number;source_label:string};volume_m3_per_day:number|null;equivalent_depth_mm_per_day:number|null;status:string;actual_supply_m3_per_day:null;water_demand_mm_per_day:null;water_deficit_mm_per_day:null;actual_et_mm_per_day:null;water_rights:"UNKNOWN";execution_authority:false;test_only:true}};
function WaterReferenceView({program,disabled,calculate}:{program:Program;disabled:boolean;calculate:(i:WaterReferenceInput,accept:(x:WaterReference)=>void)=>void}){
 const [eta,setEta]=React.useState<480|520|540>(520),[flow,setFlow]=React.useState(""),[hours,setHours]=React.useState(""),[result,setResult]=React.useState<WaterReference|null>(null),[showSeason,setShowSeason]=React.useState(false);
 const alive=React.useRef(true);React.useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const area=program.payload.targets.planned_area_ha!;
 const target=program.payload.targets.yield_kg_per_ha;
 const finite=(v:number|null)=>v===null||Number.isFinite(v)&&v>=0;
 const ready=(flow.trim()===""||Number.isFinite(Number(flow))&&Number(flow)>=0&&Number(flow)<=1e9)&&(hours.trim()===""||Number.isFinite(Number(hours))&&Number(hours)>=0&&Number(hours)<=24);
 const submit=(research:boolean)=>{
  setResult(null);setShowSeason(research);const input:WaterReferenceInput={program_fact_id:program.fact_id,eta_mm:research?eta:520,flow_m3_per_h:scalar(flow),operating_hours_per_day:scalar(hours)};
  calculate(input,x=>{
   const m=x?.seasonal,w=x?.supply;
   if(!m||!w||x.field_id!==program.payload.field_id||x.program_id!==program.payload.program_id||x.program_fact_id!==program.fact_id||x.test_only!==true||x.production_eligible!==false||x.action_authority!==false||x.comparison_semantics!=="NUMERIC_REFERENCE_ONLY_MOISTURE_BASIS_NOT_COMPARABLE"||x.declared_target_kg_per_ha!==target||m.model!=="FAO56_EQ90_TABLE24_SEASONAL_MAIZE_REFERENCE_V1"||m.test_only!==true||m.field_forecast!==false||m.production_eligible!==false||m.action_authority!==false||m.moisture_basis!=="NOT_DECLARED"||m.field_calibration!=="NOT_ESTABLISHED"||m.input?.area_ha!==area||m.input.eta_mm!==input.eta_mm||!Number.isFinite(m.ya_t_per_ha)||!Number.isFinite(m.total_yield_t)||w.test_only!==true||w.execution_authority!==false||w.water_rights!=="UNKNOWN"||w.inputs?.covered_area_ha!==area||w.inputs.flow_m3_per_h!==input.flow_m3_per_h||w.inputs.operating_hours_per_day!==input.operating_hours_per_day||w.actual_supply_m3_per_day!==null||w.water_demand_mm_per_day!==null||w.water_deficit_mm_per_day!==null||w.actual_et_mm_per_day!==null||!finite(w.volume_m3_per_day)||!finite(w.equivalent_depth_mm_per_day))throw Error("水分参考回执范围或语义不符");
   if(alive.current)setResult(x);
  });
 };
 return <ProductSectionCard title="供水资源声明"><section aria-label="季节水分与供水资源参考">
  <p>按已保存计划面积 {valueText(area," ha")} 计算声明设施供水容量，不代表实际供水、水权或灌溉需求；本次输入尚不持久化。</p>
  <div className="r2FormGrid">  <label>声明供水流量 m³/h<input aria-label="声明供水流量 m³/h" type="number" min="0" step="any" value={flow} disabled={disabled} onChange={e=>{setFlow(e.target.value);setResult(null);}}/></label>
  <label>声明每日可供水小时<input aria-label="声明每日可供水小时" type="number" min="0" max="24" step="any" value={hours} disabled={disabled} onChange={e=>{setHours(e.target.value);setResult(null);}}/></label></div>
  <p>供水输入可留空，未知不会变为零；按声明容量计算，不视为实供水或水权。</p>
  <button className="customerButton" type="button" disabled={disabled||!ready} onClick={()=>submit(false)}>计算声明供水容量</button>
  {result&&<div aria-label="供水计算结果"><h3>声明供水容量</h3><p>每日理论供水：{valueText(result.supply.volume_m3_per_day," m³/day")}</p><p>计划面积等效水深：{valueText(result.supply.equivalent_depth_mm_per_day," mm/day")}</p><p>实际供应、实际蒸散、需水、缺水和水权：未知。供水容量不等于 ETa，不外推短期预测。</p>{program.payload.constraints.max_irrigation_mm_per_day!=null&&result.supply.equivalent_depth_mm_per_day!=null&&<p>按设施声明和已保存每日上限取较小值：{valueText(Math.min(program.payload.constraints.max_irrigation_mm_per_day,result.supply.equivalent_depth_mm_per_day)," mm/day")}（仅理论上界，非实际可用量或科学需水）。</p>}</div>}
  <details className="r2Research"><summary>独立研究情景 · TEST_ONLY（非经理生产参数）</summary><p>研究参考不代表本田预测、需水或执行建议。</p><label>季节蒸散参考情景<select aria-label="季节蒸散参考情景" value={eta} disabled={disabled} onChange={e=>{setEta(Number(e.target.value) as 480|520|540);setResult(null);}}><option value={480}>较低季节蒸散 · 480 mm</option><option value={520}>中间季节蒸散 · 520 mm</option><option value={540}>较高季节蒸散 · 540 mm</option></select></label>
  <button className="customerButton" type="button" disabled={disabled||!ready} onClick={()=>submit(true)}>计算水分与供水参考</button>
  {result&&showSeason&&<div aria-label="水分与供水计算结果"><h3>季节产量参考</h3><p>情景产量：{valueText(result.seasonal.ya_t_per_ha," t/ha")} · {valueText(result.seasonal.total_yield_t," t")}</p><p>已保存目标：{valueText(target==null?null:target/1000," t/ha")}；含水率口径未建立，不据此判定目标可实现性。</p><p>参考参数：Ym {result.seasonal.input.ym_t_per_ha} t/ha、ETm {result.seasonal.input.etm_mm} mm、ETa {result.seasonal.input.eta_mm} mm、Ky {result.seasonal.ky}。</p><p><a href="https://www.fao.org/4/x0490e/x0490e0e.htm" target="_blank" rel="noreferrer">FAO-56 第8章式90 / 表24</a>；当地品种、生育阶段及其他胁迫未校准。</p>
  <p>计算仅供研究，未写入计划、资料或执行任务；调整输入后需重新计算。</p></div>}</details>
 </section></ProductSectionCard>;
}
class ReadError extends Error{constructor(message:string,readonly status:number,readonly unknownWrite:boolean){super(message);}}
// Retain exact status/unknown-write behavior for the business code; only the
// manager-facing message changes for denied read/write permissions.
function planErrorText(e:unknown,fallback="暂不可读取或保存"){
 if(e instanceof ReadError||e instanceof ManagerApiError){
  if(e.status===401)return "登录已失效，请重新登录后核对原记录。";
  if(e.status===403)return "当前账号没有此项资料或操作的权限，请联系农场管理员核对授权。";
 }
 return e instanceof Error?e.message:fallback;
}
type SowingScope={field_id:string;season_id:string;program_id:string;program_fact_id:string;phase:"SOWING"};
type SowingNote=SowingScope&{reason:string;next_step:string};
export type SowingNotes={
 read:(scope:SowingScope)=>Promise<SowingNote|null>;
 save:(note:SowingNote)=>Promise<void>;
};
const NotesContext=React.createContext<SowingNotes|undefined>(undefined);
function SowingEntry({scope,disabled,editing,setEditing}:{scope:SowingScope;disabled:boolean;editing:boolean;setEditing:(v:boolean)=>void}){
 const api=React.useContext(NotesContext);
 const [reason,setReason]=React.useState(""),[next,setNext]=React.useState("");
 const [saved,setSaved]=React.useState<SowingNote|null>(null);
 const [status,setStatus]=React.useState<"reading"|"ready"|"saving"|"unknown">("reading");
 const [retry,reload]=React.useReducer((n:number)=>n+1,0);
 const [denied,setDenied]=React.useState(false);
 const awaitingRead=React.useRef(false);
 const key=JSON.stringify(scope);
 React.useEffect(()=>{
  if(!api)return;
  let active=true;
  setStatus("reading");
  void (async()=>{
   try{
    const note=await api.read(scope);
    if(!active)return;
    if(note!==null&&(!Object.entries(scope).every(([k,v])=>note[k as keyof SowingScope]===v)||!note.reason.trim()||!note.next_step.trim()))throw Error();
    if(awaitingRead.current&&(!note||note.reason!==reason.trim()||note.next_step!==next.trim()))throw Error();
    awaitingRead.current=false;
    setSaved(note);
    if(note)setEditing(false);
    setStatus("ready");
   }catch{if(active)setStatus("unknown");}
  })();
  return()=>{active=false;};
 },[api,key,retry,setEditing]);
 async function submit(){
  if(!api||disabled||status!=="ready"||saved||!reason.trim()||!next.trim())return;
  setStatus("saving");
  try{await api.save({...scope,reason:reason.trim(),next_step:next.trim()});awaitingRead.current=true;reload();}
  catch(e){if(e instanceof ManagerApiError&&[401,403,409].includes(e.status))setDenied(true);else setStatus("unknown");}
 }
 if(denied)return <div role="alert">保存未获授权或计划版本已变化，请重新打开当前计划核对。</div>;
 if(api&&status==="unknown")return <div role="alert">暂缓记录未能核实，请先重新读取。<button type="button" onClick={reload}>重新读取暂缓记录</button></div>;
 if(api&&status==="reading")return <p role="status">正在核对播种暂缓记录</p>;
 if(api&&saved)return <section aria-label="播种暂缓记录"><strong>暂缓确认播种</strong><p>理由：{saved.reason}</p><p>下一步：{saved.next_step}</p></section>;
 if(!editing)return <button type="button" className="customerButton" disabled={disabled} onClick={()=>setEditing(true)}>记录暂缓</button>;
 return <fieldset disabled={status==="saving"}><legend>暂缓确认播种</legend>
  <p>只记录本版计划的经理决定，不确认库存或派发作业。</p>
  {!api&&<p role="status">当前无法保存暂缓记录。</p>}
  <label>暂缓理由<textarea maxLength={1000} disabled={!api} value={reason} onChange={e=>setReason(e.target.value)}/></label>
  <label>下一步<textarea maxLength={1000} disabled={!api} value={next} onChange={e=>setNext(e.target.value)}/></label>
  <button type="button" className="customerButton" disabled={!api||disabled||!reason.trim()||!next.trim()} onClick={()=>void submit()}>{status==="saving"?"正在保存":"保存暂缓记录"}</button>
  <button type="button" onClick={()=>{setReason("");setNext("");setEditing(false);}}>取消</button>
 </fieldset>;
}
function managerSowingNotes(transport:ManagerTransport):SowingNotes{
 const path=(s:SowingScope)=>"/api/v1/manager/fields/"+part(s.field_id)+"/programs/"+part(s.program_id)+"/versions/"+part(s.program_fact_id)+"/sowing-note";
 return {
  read:scope=>readIntakeRequest<SowingNote|null>(transport,"GET",path(scope)),
  save:async note=>{
   const item=await readIntakeRequest<SowingNote>(transport,"POST",path(note),note);
   if(!item||!Object.entries(note).every(([k,v])=>item[k as keyof SowingNote]===v))throw Error("暂缓记录回执不一致");
  }
 };
}
export default function ManagerDecisionWorkbenchV1({sessionKey,transport}:{sessionKey:string;transport:ManagerTransport}){
 const notes=React.useMemo(()=>managerSowingNotes(transport),[transport,sessionKey]);
 return <NotesContext.Provider value={notes}><LandSelection key={sessionKey} transport={transport}/></NotesContext.Provider>;}
type FieldEntry={panel:FieldPanel;program?:string;focus?: "operating";measureFact?:string;autoOpenUnique?:boolean};
// Reuse the existing per-field Program reader; no tenant-wide resource endpoint or derived authority.
type FarmSavedWork={fact_id:string;created_at:string;draft:{work_id:string;scope:{field_id:string};program_id:string;program_fact_id:string;season_id:string;reason:string;responsible_party:string|null;declared_work_window?:{start_date:string;end_date:string};declared_resource_need?:string;production_measure?:{kind:string};autonomous_creation?:{principal_kind:"SERVICE_ACCOUNT";manual_request?:ManualWorkRequest};persisted:true;action_authority:false;test_only:true;production_eligible:false}};
type FieldWeatherPoint={time_utc:string;temperature_c:number;rainfall_mm:number};
type ExpiredFieldWeatherMetadata={retrieved_at:string;provider_updated_at:string;display_expires_at:string};
type FieldWeatherDisplay={source:string;issue:string|null;read:string;points:FieldWeatherPoint[];label:string};
type PlanWindows={field:string;version:string;rows:{kind:O5Kind;start_date:string;end_date:string}[]};
// Read-only presentation of exactly the currently admitted future points.
// Browser timezone is explicit; enrolled work dates retain their existing UTC comparison.
function FieldWeatherTimeline({points,windows,chosen,setChosen}:{points:FieldWeatherPoint[];windows?:PlanWindows;chosen:string|null;setChosen:(time:string)=>void}){
 const selected=Math.max(0,points.findIndex(p=>p.time_utc===chosen)),point=points[selected];
 if(!point)return null;
 const local=new Intl.DateTimeFormat("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
 const tz=Intl.DateTimeFormat().resolvedOptions().timeZone;
 const label=(t:string)=>local.format(new Date(t));
 const start=Date.parse(points[0].time_utc),end=Date.parse(points[points.length-1].time_utc);
 const left=66,right=690,width=right-left,x=(p:FieldWeatherPoint)=>start===end?(left+right)/2:left+(Date.parse(p.time_utc)-start)/(end-start)*width;
 const low=Math.floor(Math.min(...points.map(p=>p.temperature_c))-1),high=Math.ceil(Math.max(...points.map(p=>p.temperature_c))+1);
 const rainMax=Math.max(1,Math.ceil(Math.max(...points.map(p=>p.rainfall_mm))));
 const ty=(v:number)=>109-(v-low)/(high-low)*79,ry=(v:number)=>193-v/rainMax*53;
 const barWidth=Math.min(22,width/Math.max(1,points.length)*0.63);
 const overlaps=(p:FieldWeatherPoint)=>(windows?.rows??[]).filter(w=>{const day=p.time_utc.slice(0,10);return day>=w.start_date&&day<=w.end_date;});
 const labels=Array.from(new Set([0,...Array.from({length:4},(_,i)=>Math.round((points.length-1)*(i+1)/4))]));
 return <section aria-label="逐小时天气时间线" style={{margin:"16px 0",border:"1px solid #dce7e0",borderRadius:12,padding:12,background:"#fff"}}>
  <h3 style={{margin:"0 0 6px"}}>逐小时天气趋势</h3><p style={{margin:"0 0 8px",fontSize:13,color:"#526358"}}>浏览器当地时间（{tz}） · 现在 {label(new Date().toISOString())} · 预报从 {label(points[0].time_utc)} 至 {label(points[points.length-1].time_utc)} · {points.length} 个有效预报时点，不延伸至未覆盖时段</p>
  <div style={{overflowX:"auto"}}><svg viewBox="0 0 730 238" style={{display:"block",width:"100%",minWidth:480}} aria-hidden="true">
   {[30,69.5,109,140,166.5,193].map(y=><line key={y} x1={left} x2={right} y1={y} y2={y} stroke="#e1e9e3" strokeDasharray="3 3"/>)}
   <text x={left} y={16} fontSize="12" fontWeight="600" fill="#9c4b24">气温 · °C</text><text x={left-8} y={34} textAnchor="end" fontSize="11" fill="#526358">{high}</text><text x={left-8} y={113} textAnchor="end" fontSize="11" fill="#526358">{low}</text>
   <text x={left} y={128} fontSize="12" fontWeight="600" fill="#176a8c">降水 · mm</text><text x={left-8} y={144} textAnchor="end" fontSize="11" fill="#526358">{rainMax}</text><text x={left-8} y={197} textAnchor="end" fontSize="11" fill="#526358">0</text>
   {points.map(p=>overlaps(p).length>0?<rect key={"w"+p.time_utc} x={x(p)-barWidth/2} y={201} width={barWidth} height={4} rx={2} fill="#39825d"/>:null)}
   {points.map(p=>p.rainfall_mm>0?<rect key={"r"+p.time_utc} x={x(p)-barWidth/2} y={ry(p.rainfall_mm)} width={barWidth} height={193-ry(p.rainfall_mm)} rx={2} fill="#287fa1"/>:<line key={"r"+p.time_utc} x1={x(p)-barWidth/2} x2={x(p)+barWidth/2} y1={193} y2={193} stroke="#287fa1" strokeWidth={1}/>)}
   {points.length>1&&<polyline points={points.map(p=>x(p)+","+ty(p.temperature_c)).join(" ")} fill="none" stroke="#be5a27" strokeWidth="2.5" strokeLinejoin="round"/>}
   <line x1={x(point)} x2={x(point)} y1={27} y2={196} stroke="#344d43" strokeDasharray="4 4"/>
   <circle cx={x(point)} cy={ty(point.temperature_c)} r={4.5} fill="#be5a27" stroke="#fff" strokeWidth={1.5}/>
   {labels.map(i=><text key={i} x={x(points[i])} y={223} fontSize="11" textAnchor={i===0?"start":i===points.length-1?"end":"middle"} fill="#526358">{label(points[i].time_utc)}</text>)}
   {points.map((p,i)=><rect key={"hit"+p.time_utc} x={Math.max(left-10,x(p)-width/Math.max(2,points.length)/2)} y={24} width={Math.max(12,width/Math.max(1,points.length))} height={175} fill="transparent" onClick={()=>setChosen(points[i].time_utc)} style={{cursor:"pointer"}}/>)}
  </svg></div>
  <label style={{display:"block",fontSize:13,color:"#314b3e"}}>选择预报时点<input aria-label="天气时间线时点" type="range" min={0} max={points.length-1} step={1} value={selected} disabled={points.length===1} onChange={e=>setChosen(points[Number(e.target.value)].time_utc)} style={{display:"block",width:"100%",accentColor:"#247449"}}/></label>
  <div role="status" aria-label="选中天气时点" style={{display:"flex",flexWrap:"wrap",gap:16,alignItems:"center",padding:"10px 12px",borderRadius:8,background:"#eff5f0"}}><strong>{label(point.time_utc)}（当地浏览器）</strong><span style={{color:"#9c4b24"}}>气温 {point.temperature_c.toFixed(1)} °C</span><span style={{color:"#176a8c"}}>降水 {point.rainfall_mm.toFixed(2)} mm</span></div>
  {windows&&<p style={{fontSize:12,color:"#526358"}}>绿色短线：已登记作业日期覆盖的预报时点（按 UTC 日期比对）；选中时点：{overlaps(point).length?overlaps(point).map(w=>o5KindLabels[w.kind]).join("、"):"未覆盖已登记日期"}。不代表科学适宜或自动调整作业。</p>}
 </section>;
}
function FieldWeatherReadView({field,boundary,transport,windows,compactLabel}:{windows?:PlanWindows;field:string;boundary:Boundary|null;transport:ManagerTransport;compactLabel?:string}){
 const cardRef=React.useRef<HTMLElement>(null);
 const [pendingHeight,setPendingHeight]=React.useState<number|null>(null),[detailsOpen,setDetailsOpen]=React.useState(false);
 const cardLayout:React.CSSProperties={boxSizing:"border-box",minHeight:pendingHeight??undefined,overflowAnchor:"none"};
 const [lastForecast,setLastForecast]=React.useState<ExpiredFieldWeatherMetadata|null>(null);
 const [observationSource,setObservationSource]=React.useState<"auto"|"public"|"local">("auto");
 const [view,setView]=React.useState<FieldWeatherDisplay|null>(null),[status,setStatus]=React.useState("正在核对田块天气"),[refresh,setRefresh]=React.useState(0);
 // Store only the chosen UTC instant, not forecast content. A same-scope
 // authorized reread may unmount the chart without losing the manager's selection.
 const scopeKey=JSON.stringify([field,boundary?.geometry_updated_ts_ms,boundary?.field_updated_ts_ms]);
 const [selection,setSelection]=React.useState<{scope:string;source:string;time:string}|null>(null);
 React.useEffect(()=>{
  let live=true,seq=0,timer:ReturnType<typeof setTimeout>|undefined;
  const read=async()=>{let refreshAfter=60000;const n=++seq;
    // Hide values until this scope is reauthorized, but reserve the existing
    // card space so background reads cannot repeatedly move the manager’s scroll position.
    const height=cardRef.current?.getBoundingClientRect().height;
    setPendingHeight(document.visibilityState!=="hidden"&&height&&height>0?height:null);
    setView(null);setLastForecast(null);if(document.visibilityState==="hidden")return;
   if(!boundary?.geometry||boundary.field_id!==field||boundary.geometry_updated_ts_ms==null){setPendingHeight(null);setSelection(null);setStatus("登记有效边界后才能读取田块天气。");return;}
   setStatus("正在核对田块天气");
   try{
    const response=await transport("/api/v1/manager/fields/"+part(field)+"/weather-context",{method:"GET",cache:"no-store",redirect:"error",headers:{accept:"application/json"}});
    if(!response.ok)throw new ManagerApiError("FIELD_WEATHER_READ",response.status,false);
    const x=await response.json(),w=x.weather;
    if(x.ok!==true||x.field_id!==field||x.action_authority!==false)throw Error("天气读取范围不符");
    if(!live||n!==seq||String(document.visibilityState)==="hidden")return;
    if(x.status==="UNAVAILABLE"){
     setSelection(null);
     switch(x.reason_code){
      case "WEATHER_BOUNDARY_CHANGED":setStatus("田块边界已变化，请重新打开田块。");break;
      case "FIELD_BOUNDARY_VERSION_REQUIRED":setStatus("田块缺少边界版本，请确认边界已保存。");break;
      case "WEATHER_SOURCE_NOT_BOUND":
      case "WEATHER_SOURCE_NOT_BOUND_FOR_FIELD":setStatus("这块田尚未接入天气来源。可继续管理田块和生产计划。");break;
      case "WEATHER_CONNECTION_NOT_ENABLED":setStatus("这块田的天气连接尚未启用，请联系农场管理员。");break;
      case "WEATHER_SOURCE_UNAVAILABLE_OR_CHANGED":setStatus("这块田的天气来源已撤销或变更，请联系农场管理员核对。");break;
      case "WEATHER_SOURCE_APPROVAL_EXPIRED":setStatus("这块田的天气来源授权已到期，请联系农场管理员续办。");break;
      case "WEATHER_SOURCE_BOUNDARY_BINDING_CHANGED":setStatus("已批准的天气来源未覆盖当前边界，请联系农场管理员核对。");break;
      case "WEATHER_SOURCE_REGION_NOT_APPLICABLE":setStatus("当前天气来源不适用于这块田的地区，请核对当地可用来源。");break;
      case "WEATHER_CONNECTION_CREDENTIAL_REQUIRED":setStatus("天气连接需要管理员完成服务配置；不用在田块页面填写密钥。");break;
      case "WEATHER_RETAINED_SOURCE_UNAVAILABLE":
      case "KNMI_RETAINED_SOURCE_INVALID_OR_EXPIRED":setStatus("已留存天气资料不能读取，请联系农场管理员更新来源。");break;
      case "WEATHER_WINDOW_EXPIRED":setStatus("预报或来源授权已失效，请刷新天气资料。");break;
      case "KNMI_RETAINED_SOURCE_EXPIRED":setStatus("天气来源已过期，请更新来源后刷新。");break;
      case "WEATHER_REFRESH_WAIT":{
       const old=x.last_forecast,rt=Date.parse(old?.retrieved_at??""),pt=Date.parse(old?.provider_updated_at??""),et=Date.parse(old?.display_expires_at??"");
       if(old?.source==="MET_NORWAY_LOCATION_FORECAST_GRID"&&x.saved_boundary?.version===String(boundary.geometry_updated_ts_ms)&&/^[a-f0-9]{64}$/.test(x.saved_boundary?.sha256??"")&&[rt,pt,et].every(Number.isFinite)&&pt<=rt&&rt<et&&et<=Date.now())setLastForecast({retrieved_at:old.retrieved_at,provider_updated_at:old.provider_updated_at,display_expires_at:old.display_expires_at});
       setStatus("暂无有效天气预报，等待允许再次获取。旧预报不能作为当前依据，原安排不会自动修改。");break;
      }
      case "WEATHER_SERVICE_TEMPORARILY_UNAVAILABLE":setStatus("天气服务暂不可用，请稍后刷新。");break;
      case "WEATHER_DATA_INCOMPLETE":setStatus("天气资料不完整，请稍后刷新。");break;
      default:setStatus("当前田块天气来源未授权、未配置、过期或暂不可用。");
     }
     return;
    }
    if(x.status!=="AVAILABLE"||!w||w.semantics!=="MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS")throw Error("尚无可展示的当前田块网格预报。");
    const expires=Date.parse(x.display_valid_until??"");
    if(!Number.isFinite(expires)||expires<=Date.now()){setSelection(null);setStatus("预报或来源授权已失效，请刷新天气资料。");return;}
    refreshAfter=Math.min(refreshAfter,Math.max(0,expires-Date.now()));
    const knmi=w.source==="KNMI_UWCW_RETAINED_POINT_FORECAST",met=w.source==="MET_NORWAY_LOCATION_FORECAST_GRID";
    if(knmi&&(w.scope?.field_id!==field||String(w.boundary_version)!==String(boundary.geometry_updated_ts_ms)||w.test_only!==true||w.production_authorized!==false||w.action_authority!==false||w.source_latest_status!=="NOT_ESTABLISHED"||w.scientific_qualification!=="NOT_ESTABLISHED"||!Array.isArray(w.forecast_points)||w.forecast_points.length!==60||!Array.isArray(w.remaining_forecast_points)))throw Error("天气来源或边界版本不符");
    if(!knmi&&((w.source!=="OPEN_METEO_FORECAST_GRID"&&!met)||x.saved_boundary?.version!==String(boundary.geometry_updated_ts_ms)||!/^[a-f0-9]{64}$/.test(x.saved_boundary?.sha256??"")))throw Error("天气来源或边界版本不符。");
    if(met&&(!Array.isArray(w.past)||w.past.length!==0||!Number.isFinite(Date.parse(w.provider_updated_at))||!Number.isFinite(Date.parse(w.display_expires_at))||Date.parse(w.display_expires_at)<=Date.now()))throw Error("天气时效不符。");
    const raw=knmi?w.remaining_forecast_points:w.future;
    const retrieved=knmi?w.read_at:w.retrieved_at;
    if(!Array.isArray(raw)||raw.length>60||!Number.isFinite(Date.parse(retrieved))||knmi&&!Number.isFinite(Date.parse(w.provider_issue_time)))throw Error("天气时间范围不符");
    const points:FieldWeatherPoint[]=raw.map((p:any,i:number)=>{const rain=knmi?p.rainfall_mm:p.precipitation_mm;if(!Number.isFinite(Date.parse(p.time_utc))||!Number.isFinite(p.temperature_c)||!Number.isFinite(rain)||rain<0||i>0&&Date.parse(p.time_utc)-Date.parse(raw[i-1].time_utc)!==3600000)throw Error("天气预报点不完整");return {time_utc:p.time_utc,temperature_c:p.temperature_c,rainfall_mm:rain};}).filter(p=>Date.parse(p.time_utc)>Date.now());
    if(!points.length){setSelection(null);setStatus("已有来源未包含尚未到期的预报。");return;}
    const source=knmi?"KNMI UWCW ha43":met?"MET Norway":"Open-Meteo";
    setSelection(previous=>previous?.scope===scopeKey&&previous.source===source&&points.some(p=>p.time_utc===previous.time)?previous:null);
    setView({source,issue:w.provider_issue_time??null,read:retrieved,points,label:knmi?"模型液态降雨；原一小时累计区间端点未核实，非实测降雨。":met?"MET Norway 模型预报；前一小时累计降水，历史天气及 ET0 未提供；非实测降雨。":"模型网格降水估算，非实测降雨。"});
    setStatus("已读取当前田块适用的网格预报；尚未证明为最新发布。");
   }catch(e){if(live&&n===seq){setView(null);setSelection(null);setStatus(e instanceof ManagerApiError&&e.status===403?"当前无田块天气读取权限":e instanceof ManagerApiError&&e.status===401?"登录已失效":e instanceof ManagerApiError&&e.status===404?"当前服务尚未配置田块天气入口。":"田块天气暂不可读取或来源不匹配。");}}
   finally{if(live&&n===seq){setPendingHeight(null);if(String(document.visibilityState)!=="hidden")timer=setTimeout(()=>void read(),refreshAfter);}}
  };
  const visible=()=>{++seq;if(timer!==undefined)clearTimeout(timer);setView(null);setLastForecast(null);setSelection(null);setPendingHeight(null);setStatus("返回后重新核对天气权限及来源");if(document.visibilityState!=="hidden")void read();};
  document.addEventListener("visibilitychange",visible);void read();return()=>{live=false;++seq;if(timer!==undefined)clearTimeout(timer);document.removeEventListener("visibilitychange",visible);};
 },[field,boundary?.geometry_updated_ts_ms,boundary?.field_updated_ts_ms,transport,refresh]);
 const priorTiming=lastForecast&&<p>上次 MET Norway 获取：{new Date(lastForecast.retrieved_at).toLocaleString()}；来源更新时间：{new Date(lastForecast.provider_updated_at).toLocaleString()}；有效期截止：{new Date(lastForecast.display_expires_at).toLocaleString()}（本地时间，已过期；仅时点，不显示旧预报值）。</p>;
 if(compactLabel)return <section ref={cardRef} style={cardLayout} aria-label={"农场天气："+compactLabel} className="r2WorkSummary"><h4>{compactLabel}</h4><p role="status">{status}</p>{priorTiming}
 {view&&<><p>未来首个小时气温：<strong>{view.points[0].temperature_c.toFixed(1)} °C</strong> · {view.points[0].time_utc}</p><p>{view.points.slice(0,24).some(p=>p.rainfall_mm>0)?"未来已覆盖时点预报有降水，建议复核原工作安排。":"未来已覆盖时点未报降水，不能推断全日适宜作业。"} {view.label}</p><p>来源：{view.source}{view.source==="Open-Meteo"&&<> · <a href="https://open-meteo.com/" referrerPolicy="no-referrer">数据来源</a> · <a href="https://creativecommons.org/licenses/by/4.0/" referrerPolicy="no-referrer">CC BY 4.0</a>（已筛选时段）</>}{view.source==="MET Norway"&&<> · <a href="https://api.met.no/" referrerPolicy="no-referrer">数据来源</a> · <a href="https://creativecommons.org/licenses/by/4.0/" referrerPolicy="no-referrer">CC BY 4.0</a>（GEOX 已筛选时段）</>} · 读取时间：{view.read}</p></>}
 <button type="button" className="customerButton" onClick={()=>setRefresh(n=>n+1)}>刷新此田天气</button></section>;
 return <section ref={cardRef} style={cardLayout} aria-label="田块天气预报"><h3>田块天气</h3><label>天气观测来源<select aria-label="天气观测来源" value={observationSource} onChange={e=>setObservationSource(e.target.value as "auto"|"public"|"local")}><option value="auto">自动（有本地观测时并列）</option><option value="public">公共天气</option><option value="local">本地气象站</option></select></label><ManagerLocalObservationV1 key={field+":"+observationSource} field={field} transport={transport} mode={observationSource} filter="weather"/><h4>未来天气预报（公共模型）</h4><p>本地气象站观测不等于未来预报；没有合格本地预测来源时保留公共预报。</p><p role="status">{status}</p>{priorTiming}<button type="button" className="customerButton" onClick={()=>setRefresh(n=>n+1)}>刷新天气资料</button>
 {view&&windows?.field===field&&windows.rows.map((w,i)=>{
 const points=view.points.filter(pt=>{const d=new Date(pt.time_utc).toISOString().slice(0,10);return d>=w.start_date&&d<=w.end_date;});
 const wet=points.filter(pt=>pt.rainfall_mm>0);
 return <p key={i}>{o5KindLabels[w.kind]} · {w.start_date} 至 {w.end_date}（按 UTC 日期比对）：{!points.length?"当前预报未覆盖该窗口。":wet.length?"有 "+wet.length+" 个预报时点显示降水，请复核作业时间。":"重叠时点未报降水，不能推断全窗口适宜。"}经理登记日期不自动更改。</p>;
 })}
 {view&&<><p>来源：{view.source}{view.source==="Open-Meteo"&&<> · <a href="https://open-meteo.com/" referrerPolicy="no-referrer">数据来源</a> · <a href="https://creativecommons.org/licenses/by/4.0/" referrerPolicy="no-referrer">CC BY 4.0</a>（已筛选时段并汇总）</>}{view.source==="MET Norway"&&<> · <a href="https://api.met.no/" referrerPolicy="no-referrer">数据来源</a> · <a href="https://creativecommons.org/licenses/by/4.0/" referrerPolicy="no-referrer">CC BY 4.0</a>（GEOX 已筛选时段并汇总）</>} · 发布时点（UTC）：{view.issue??"未知"} · 读取时间：{view.read}</p><div className="r2Metrics"><div><span>未来首个小时气温</span><strong>{view.points[0].temperature_c.toFixed(1)} °C</strong></div><div><span>未来预报前24个时点气温范围</span><strong>{Math.min(...view.points.slice(0,24).map(p=>p.temperature_c)).toFixed(1)} — {Math.max(...view.points.slice(0,24).map(p=>p.temperature_c)).toFixed(1)} °C</strong></div></div><p>{view.label} 预报不代表全田实测、土温、有效降雨或科学作业窗口。</p><FieldWeatherTimeline points={view.points} windows={windows?.field===field?windows:undefined} chosen={selection?.scope===scopeKey&&selection.source===view.source?selection.time:null} setChosen={time=>setSelection({scope:scopeKey,source:view.source,time})}/><details open={detailsOpen} onToggle={event=>setDetailsOpen(event.currentTarget.open)}><summary>逐小时预报（UTC，剩余 {view.points.length} 点）</summary><table><thead><tr><th>预报时点</th><th>气温 °C</th><th>降雨/降水 mm</th></tr></thead><tbody>{view.points.map(p=><tr key={p.time_utc}><td>{p.time_utc}</td><td>{p.temperature_c.toFixed(1)}</td><td>{p.rainfall_mm.toFixed(2)}</td></tr>)}</tbody></table></details></>}
 </section>;
}


type ObservationDeclaration={observed_at:string;seedbed_fine:boolean;unit:"BOOLEAN";evidence_ref:string};
type ObservationRequest={scope:{field_id:string;season_id:string;program_id:string;program_fact_id:string};dependency_code:"SEEDBED_UNKNOWN";kind:"INSPECTION";valid_from_ms:number;valid_until_ms:number;qualification_sha256:string;condition_fact_id:string;condition_source_sha256:string;science_result_sha256:string;test_only:true;production_hold:true;physical_execution:false;action_authority:false};
type PassiveFieldWorkIntent={observation_declaration?:ObservationDeclaration;work_id:string;request_id:string;expected_fact_id:string|null;correction_reason:string|null;title:string;kind:"INSPECTION"|"SAMPLING"|"MAINTENANCE"|"OTHER";status:"PLANNED"|"COMPLETED"|"CANCELLED";planned_on:string|null;actual_on:string|null;responsible_label:string|null;result:string|null};
type PassiveFieldWorkRow={fact_id:string;occurred_at:string;actor_id:string;intent:PassiveFieldWorkIntent;observation_request?:ObservationRequest;observation_status?:"REQUEST_CURRENT"|"REQUEST_NO_LONGER_CURRENT"|"MANAGER_DECLARED_UNVERIFIED"};
type PassiveFieldWorkRead={field_id:string;current:PassiveFieldWorkRow[];versions:PassiveFieldWorkRow[];semantics:"MANAGER_DECLARED_PASSIVE_FIELD_WORK_ONLY";action_authority:false};
const passiveKinds={INSPECTION:"巡田检查",SAMPLING:"取样",MAINTENANCE:"维护",OTHER:"其他工作"} as const;
const passiveStates={PLANNED:"待完成",COMPLETED:"已记录完成",CANCELLED:"已取消"} as const;
const emptyPassive=()=>({title:"",kind:"INSPECTION" as PassiveFieldWorkIntent["kind"],status:"PLANNED" as PassiveFieldWorkIntent["status"],planned_on:"",actual_on:"",responsible_label:"",result:"",correction_reason:""});
function PassiveFieldWorkView({field,transport,summary=false,farmLabel,onOpen,onReturnToReview,onOpenOperating,dirty,locked}:{field:string;transport:ManagerTransport;summary?:boolean;farmLabel?:string;onOpen?:()=>void;onReturnToReview?:()=>void;onOpenOperating?:()=>void;dirty?:React.MutableRefObject<boolean>;locked?:React.MutableRefObject<boolean>}){
 const path="/api/v1/manager/fields/"+part(field)+"/work-records",key="geox-field-work-pending:"+field;
 const [view,setView]=React.useState<PassiveFieldWorkRead|null>(null),[status,setStatus]=React.useState("正在核对日常工作"),[editing,setEditing]=React.useState(false),[busy,setBusy]=React.useState(false),[base,setBase]=React.useState<PassiveFieldWorkRow|null>(null),[form,setForm]=React.useState(emptyPassive);
 const [pending,setPending]=React.useState(()=>{try{return sessionStorage.getItem(key)??"";}catch{return "";}});
 const pendingRef=React.useRef(pending),live=React.useRef(false),generation=React.useRef(0),writing=React.useRef(false);
 React.useLayoutEffect(()=>{if(dirty)dirty.current=editing;if(locked)locked.current=busy;return()=>{if(dirty)dirty.current=false;if(locked)locked.current=false;};},[dirty,locked,editing,busy]);
 const mark=(v:string)=>{pendingRef.current=v;if(live.current)setPending(v);try{if(v)sessionStorage.setItem(key,v);else sessionStorage.removeItem(key);}catch{/* Never auto-replay. */}};
 const observationValid=(r:PassiveFieldWorkRow)=>!r.observation_request?(!r.observation_status&&!r.intent.observation_declaration):r.observation_request.scope?.field_id===field&&id(r.observation_request.scope.program_id)&&id(r.observation_request.scope.program_fact_id)&&id(r.observation_request.scope.season_id)&&
  r.observation_request.kind==="INSPECTION"&&r.observation_request.dependency_code==="SEEDBED_UNKNOWN"&&r.observation_request.test_only===true&&r.observation_request.production_hold===true&&r.observation_request.physical_execution===false&&r.observation_request.action_authority===false&&
  Number.isSafeInteger(r.observation_request.valid_from_ms)&&Number.isSafeInteger(r.observation_request.valid_until_ms)&&r.observation_request.valid_from_ms<r.observation_request.valid_until_ms&&/^[a-f0-9]{64}$/.test(r.observation_request.qualification_sha256);
 const get=async()=>{const x=await readIntakeRequest<PassiveFieldWorkRead>(transport,"GET",path);
  if(x.field_id!==field||x.semantics!=="MANAGER_DECLARED_PASSIVE_FIELD_WORK_ONLY"||x.action_authority!==false||!Array.isArray(x.current)||!Array.isArray(x.versions)||[...x.current,...x.versions].some(r=>!observationValid(r)||!id(r.fact_id)||!id(r.intent?.work_id)||!id(r.intent.request_id)||typeof r.intent.title!=="string"||!Object.prototype.hasOwnProperty.call(passiveKinds,r.intent.kind)||!Object.prototype.hasOwnProperty.call(passiveStates,r.intent.status))||x.current.some(r=>!x.versions.some(v=>v.fact_id===r.fact_id))||new Set(x.current.map(r=>r.intent.work_id)).size!==x.current.length)throw Error("工作记录范围或版本不符");
  return x;};
 const read=async()=>{const g=++generation.current;try{const x=await get();if(!live.current||g!==generation.current||document.visibilityState==="hidden")return;setView(x);
  if(pendingRef.current){if(x.versions.some(r=>r.intent.request_id===pendingRef.current)){mark("");setEditing(false);setStatus("工作已保存并回读确认");}else setStatus("上次保存结果尚未确认，请勿重复登记。");}
  else setStatus(x.current.length?"已读取日常工作":"授权范围内尚无日常工作记录");
 }catch(e){if(live.current&&g===generation.current){setView(null);setStatus(e instanceof ManagerApiError&&e.status===404?"当前服务尚未接通日常工作入口。":e instanceof ManagerApiError&&e.status===403?"当前无日常工作读取权限。":intakeError(e));if(e instanceof ManagerApiError&&(e.status===401||e.status===403))setEditing(false);}}};
 React.useEffect(()=>{live.current=true;void read();const visible=()=>{++generation.current;setView(null);setStatus("返回后重新核对日常工作权限");if(document.visibilityState!=="hidden"&&!writing.current)void read();};document.addEventListener("visibilitychange",visible);const timer=setInterval(()=>{if(document.visibilityState!=="hidden"&&!writing.current)void read();},10000);return()=>{live.current=false;++generation.current;clearInterval(timer);document.removeEventListener("visibilitychange",visible);};},[field,transport]);
 const edit=(r:PassiveFieldWorkRow|null)=>{setQuickMode(null);setBase(r);setForm(r?{title:r.intent.title,kind:r.intent.kind,status:r.intent.status,planned_on:r.intent.planned_on??"",actual_on:r.intent.actual_on??"",responsible_label:r.intent.responsible_label??"",result:r.intent.result??"",correction_reason:""}:emptyPassive());setEditing(true);};
 const [quickMode,setQuickMode]=React.useState<"complete"|"partial"|"observation"|null>(null);
 const [observationChoice,setObservationChoice]=React.useState<boolean|null>(null),[observedAt,setObservedAt]=React.useState(""),[observationEvidence,setObservationEvidence]=React.useState("");
 const observe=(r:PassiveFieldWorkRow)=>{if(r.observation_status!=="REQUEST_CURRENT"||r.observation_request?.dependency_code!=="SEEDBED_UNKNOWN")return;edit(r);setQuickMode("observation");setObservationChoice(null);setObservedAt("");setObservationEvidence("");setForm(old=>({...old,status:"COMPLETED",result:"",actual_on:"",correction_reason:"经理提交本次现场观察声明"}));};
 const selectObservation=(value:boolean)=>{const when=new Date().toISOString();setObservationChoice(value);setObservedAt(when);setForm(old=>({...old,status:"COMPLETED",actual_on:when.slice(0,10),result:value?"经理声明本次苗床细碎":"经理声明本次苗床不细碎"}));};
 const complete=(r:PassiveFieldWorkRow)=>{edit(r);setQuickMode("complete");setForm(old=>({...old,status:"COMPLETED",actual_on:farmManagerLocalDay(new Date()),result:"",correction_reason:"经理确认完成原工作"}));};
 const ready=!!form.title.trim()&&(!base||!!form.correction_reason.trim())&&(form.status!=="COMPLETED"||!!form.actual_on&&!!form.result.trim())&&(quickMode!=="partial"||!!form.result.trim())&&(quickMode!=="observation"||!!base?.observation_request&&observationChoice!==null&&!!observedAt&&Date.parse(observedAt)>=base.observation_request.valid_from_ms&&Date.parse(observedAt)<base.observation_request.valid_until_ms&&!!observationEvidence.trim());
 const save=async()=>{if(!view||!ready||writing.current||pendingRef.current)return;writing.current=true;setBusy(true);++generation.current;
  let request="",ack=false;try{const fresh=await get();if(!live.current||document.visibilityState==="hidden")return;
   if(base&&fresh.current.find(r=>r.intent.work_id===base.intent.work_id)?.fact_id!==base.fact_id){setView(fresh);throw Error("工作版本已变化，请重新核对后修改。");}
   if(quickMode==="observation"&&fresh.current.find(r=>r.fact_id===base?.fact_id)?.observation_status!=="REQUEST_CURRENT"){setView(fresh);throw Error("当前现场观察请求已变化或过期，请等待系统重新核对。");}

   if(fresh.versions.length>=200)throw Error("当前工作档案已达到既有测试容量限制。");
   request=crypto.randomUUID();const work_id=base?.intent.work_id??crypto.randomUUID();
   const body:PassiveFieldWorkIntent={work_id,request_id:request,expected_fact_id:base?.fact_id??null,correction_reason:base?form.correction_reason.trim():null,title:form.title.trim(),kind:form.kind,status:form.status,planned_on:form.planned_on||null,actual_on:form.status==="COMPLETED"?form.actual_on:null,responsible_label:form.responsible_label.trim()||null,result:form.result.trim()||null,...(quickMode==="observation"&&observationChoice!==null?{observation_declaration:{observed_at:observedAt,seedbed_fine:observationChoice,unit:"BOOLEAN",evidence_ref:observationEvidence.trim()}}:{})};
   mark(request);const receipt=await readIntakeRequest<{fact_id:string}>(transport,"POST",path,body);ack=true;const confirmed=await get();
   if(!id(receipt.fact_id)||!confirmed.versions.some(r=>r.fact_id===receipt.fact_id&&r.intent.request_id===request&&r.intent.work_id===work_id&&r.intent.status===body.status)||!confirmed.current.some(r=>r.intent.work_id===work_id)||quickMode==="observation"&&!confirmed.current.some(r=>r.fact_id===receipt.fact_id&&r.observation_status==="MANAGER_DECLARED_UNVERIFIED"&&r.intent.observation_declaration?.observed_at===observedAt&&r.intent.observation_declaration.seedbed_fine===observationChoice))throw Error("未取得匹配保存回执。");
   mark("");if(live.current){setView(String(document.visibilityState)==="hidden"?null:confirmed);setEditing(false);setBase(null);setStatus("工作已保存并回读确认");}
  }catch(e){if(request&&!ack&&e instanceof ManagerApiError&&[400,403,404,409].includes(e.status)&&!e.unknownWrite)mark("");if(live.current){if(e instanceof ManagerApiError&&(e.status===401||e.status===403)){setView(null);setEditing(false);}setStatus(pendingRef.current?"保存结果尚未确认，请重新读取，不要重复登记。":intakeError(e));}}
  finally{writing.current=false;if(live.current)setBusy(false);}
 };
 const change=<K extends keyof typeof form>(k:K,v:(typeof form)[K])=>setForm(old=>({...old,[k]:v}));
 const today=farmManagerLocalDay(new Date());
 const timing=(r:PassiveFieldWorkRow)=>r.intent.status==="PLANNED"&&r.intent.planned_on===today?"今日待完成":r.intent.status==="PLANNED"&&r.intent.planned_on&&r.intent.planned_on<today?"已逾计划日期，待经理核对":r.intent.status==="COMPLETED"&&r.intent.actual_on===today?"今日经理记录完成":"";
 // A current independent observation request is a proven missing fact that
 // requires a person, not an ordinary planned-work sorting hint. Do not hide
 // it behind three unrelated work records or promote expired/declared results.
 const currentObservation=(r:PassiveFieldWorkRow)=>r.intent.status==="PLANNED"&&r.observation_status==="REQUEST_CURRENT"&&r.observation_request?.dependency_code==="SEEDBED_UNKNOWN"&&r.observation_request.valid_from_ms<=Date.now()&&Date.now()<r.observation_request.valid_until_ms;
 const rank=(r:PassiveFieldWorkRow)=>currentObservation(r)?-1:timing(r)==="今日待完成"?0:timing(r)==="已逾计划日期，待经理核对"?1:timing(r)==="今日经理记录完成"?2:3;
 const summaryLimit=summary?Math.max(3,view?.current.filter(currentObservation).length??0):200;
 return <section aria-label={farmLabel?"农场日常工作："+farmLabel:summary?"田块独立日常工作摘要":"田块独立日常工作"}><h3>{farmLabel?"日常工作与待处理事项":"田块日常工作"}</h3><p role="status">{status}</p><p>巡田、采样、维护及其他经理记录，不依赖生产季；不派发任务，不代表独立核验的执行证据。</p>
 {onReturnToReview&&<button type="button" className="customerButton" disabled={busy||editing||!!pending} onClick={onReturnToReview}>返回原措施复核</button>}
 {onOpenOperating&&view&&<button type="button" className="customerButton" disabled={busy||editing||!!pending} onClick={onOpenOperating}>查看本计划季内经营</button>}
 {view&&[...view.current].sort((a,b)=>(farmLabel?rank(a)-rank(b):0)||b.occurred_at.localeCompare(a.occurred_at)).slice(0,summaryLimit).map(r=><article className="r2WorkSummary" key={r.fact_id}><strong>{r.observation_request?.dependency_code==="SEEDBED_UNKNOWN"?"系统请求：观察苗床是否细碎":r.intent.title}</strong>{r.observation_request&&<p>{currentObservation(r)?"当前需要实际观察：原独立参考资料无法确认苗床状态。请只报告已有真实观察；不能观察时系统继续等待。":r.observation_status==="MANAGER_DECLARED_UNVERIFIED"?"经理观察已声明，尚未独立核验；不代表科学条件已满足或作业完成。":"原观察请求不再有效，系统重新核对，不需补填旧结果。"}</p>}{farmLabel&&timing(r)&&<p>{timing(r)}</p>}<p>{passiveKinds[r.intent.kind]} · {passiveStates[r.intent.status]} · 计划日期 {r.intent.planned_on??"待确定"} · 负责人 {r.intent.responsible_label??"未指定"}</p>{r.intent.actual_on&&<p>经理记录完成：{r.intent.actual_on} · {r.intent.result}</p>}{r.intent.status==="PLANNED"&&r.intent.result&&<p>经理记录进度（仍待完成）：{r.intent.result}</p>}{!summary&&<>{r.observation_request?<>{currentObservation(r)&&<button type="button" className="customerButton gxPrimaryAction" disabled={busy||!!pending||editing} onClick={()=>observe(r)}>报告实际苗床观察</button>}</>:<>{r.intent.status==="PLANNED"&&<button type="button" className="customerButton gxPrimaryAction" disabled={busy||!!pending||editing} onClick={()=>complete(r)}>记录完成</button>}<button type="button" className="customerButton" disabled={busy||!!pending||editing} onClick={()=>edit(r)}>更新工作记录</button></>}<details><summary>历史版本</summary>{view.versions.filter(v=>v.intent.work_id===r.intent.work_id).map(v=><p key={v.fact_id}>{v.occurred_at} · {passiveStates[v.intent.status]} · {v.intent.correction_reason??"首次登记"}{v.intent.result?" · "+v.intent.result:""}{v.intent.actual_on?" · 实际完成 "+v.intent.actual_on:""}</p>)}</details></>}</article>)}
 {summary?<>{view&&view.current.length>summaryLimit&&<p>还有 {view.current.length-summaryLimit} 条记录。</p>}<button type="button" className="customerButton" onClick={onOpen}>查看或登记日常工作</button></>:<><button type="button" className="customerButton" disabled={busy} onClick={()=>void read()}>刷新日常工作</button>{view&&!editing&&<button type="button" className="customerButton" disabled={busy||!!pending} onClick={()=>edit(null)}>登记日常工作</button>}
 {view&&editing&&<section aria-label="日常工作登记">{quickMode==="observation"&&base?<><h4>报告实际苗床观察</h4><p>仅记录本次现在实际看到的情况及现场记录来源。如目前无法观察，请取消，系统会等待独立资料；不需要填写专家参数或制定作业。</p><div className="gxActionRow"><button type="button" className="customerButton" disabled={busy} aria-pressed={observationChoice===true} onClick={()=>selectObservation(true)}>现在观察到苗床细碎</button><button type="button" className="customerButton" disabled={busy} aria-pressed={observationChoice===false} onClick={()=>selectObservation(false)}>现在观察到苗床不细碎</button></div><label>观测证据来源或实际记录<input aria-label="苗床观察证据来源" value={observationEvidence} maxLength={256} disabled={busy} onChange={e=>setObservationEvidence(e.target.value)}/></label><p>本次声明时间：{observedAt?new Date(observedAt).toLocaleString("zh-CN"):"尚未声明"}。系统仍须独立核实，不把经理声明当作传感器实测、科学或实际生产回执。</p></>:quickMode&&base?<><h4>{quickMode==="complete"?"记录完成":"记录部分完成"} · {base.intent.title}</h4><p>原负责人：{base.intent.responsible_label??"未指定"} · 计划日期：{base.intent.planned_on??"待确定"}</p>{quickMode==="complete"&&<label>实际完成日期<input aria-label="日常工作完成日期" type="date" value={form.actual_on} disabled={busy} onChange={e=>change("actual_on",e.target.value)}/></label>}<div className="gxActionRow">{quickMode==="complete"&&base.intent.kind==="INSPECTION"&&<button type="button" className="customerButton" disabled={busy} onClick={()=>change("result","经理确认已巡田，未见异常")}>已巡完，未见异常</button>}<button type="button" className="customerButton" disabled={busy} onClick={()=>{setQuickMode(null);setForm(old=>({...old,status:"PLANNED",actual_on:"",result:"",correction_reason:""}));}}>有异常、部分完成或需要更正</button>{quickMode==="complete"&&<button type="button" className="customerButton" disabled={busy} onClick={()=>{setQuickMode("partial");setForm(old=>({...old,status:"PLANNED",actual_on:"",result:"",correction_reason:"经理记录部分完成，剩余工作仍待完成"}));}}>仅部分完成</button>}</div><label>{quickMode==="partial"?"已完成范围与剩余工作":"本次实际结果"}<textarea aria-label="日常工作结果" maxLength={1000} value={form.result} disabled={busy} onChange={e=>change("result",e.target.value)}/></label><p>{quickMode==="partial"?"保存后原任务仍待完成，不记录虚假的完整完成日期。":"确认后沿用原工作及责任人，保留原版本；仅为经理记录，不代表执行核验。"}</p></>:<><label>工作名称<input aria-label="工作名称" maxLength={1000} value={form.title} disabled={busy} onChange={e=>change("title",e.target.value)}/></label><label>工作类型<select aria-label="工作类型" value={form.kind} disabled={busy} onChange={e=>change("kind",e.target.value as PassiveFieldWorkIntent["kind"])}>{Object.entries(passiveKinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>工作状态<select aria-label="工作状态" value={form.status} disabled={busy} onChange={e=>change("status",e.target.value as PassiveFieldWorkIntent["status"])}>{Object.entries(passiveStates).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>计划日期<input aria-label="日常工作计划日期" type="date" value={form.planned_on} disabled={busy} onChange={e=>change("planned_on",e.target.value)}/></label><label>负责人<input aria-label="日常工作负责人" maxLength={1000} value={form.responsible_label} disabled={busy} onChange={e=>change("responsible_label",e.target.value)}/></label>{form.status==="COMPLETED"&&<label>实际完成日期<input aria-label="日常工作完成日期" type="date" value={form.actual_on} disabled={busy} onChange={e=>change("actual_on",e.target.value)}/></label>}<label>经理记录说明或结果<textarea aria-label="日常工作结果" maxLength={1000} value={form.result} disabled={busy} onChange={e=>change("result",e.target.value)}/></label>{base&&<label>更正或更新原因<input aria-label="日常工作更新原因" maxLength={1000} value={form.correction_reason} disabled={busy} onChange={e=>change("correction_reason",e.target.value)}/></label>}</>}<p>服务端独立验证写入权限及版本，保存不构成派发或执行授权。</p><button type="button" className="customerButton" disabled={busy||!!pending||!ready} onClick={()=>void save()}>确认保存日常工作</button><button type="button" className="customerButton" disabled={busy||!!pending} onClick={()=>setEditing(false)}>取消编辑</button></section>}</>}
 </section>;
}

function farmManagerLocalDay(now:Date){
 return String(now.getFullYear()).padStart(4,"0")+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");
}
function farmSavedWorkTiming(w:FarmSavedWork,currentFact:string,today:string){
 if(w.draft.program_fact_id!==currentFact)return "HISTORY";
 const start=w.draft.declared_work_window?.start_date,end=w.draft.declared_work_window?.end_date;
 const valid=(d:string|undefined)=>!!d&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 if(!start||!end||!valid(start)||!valid(end)||start>end)return "UNKNOWN";
 return start<=today&&today<=end?"TODAY":"OUTSIDE_TODAY";
}
type FarmWorkReview="NO_FEEDBACK"|"REVIEWED"|"SUPERSEDED"|"MANAGEMENT_HOLD";
function farmSavedWorkDisplay(w:FarmSavedWork,currentFact:string,today:string,review?:FarmWorkReview){
 const timing=farmSavedWorkTiming(w,currentFact,today);
 if(timing!=="TODAY")return timing;
 if(review==="SUPERSEDED"||review==="REVIEWED"||review==="MANAGEMENT_HOLD")return review;
 return review==="NO_FEEDBACK"?"TODAY":"TODAY_UNVERIFIED";
}
function FarmSavedWorkList({land,program,transport,onOpen}:{land:ManagedField;program:Program;transport:ManagerTransport;onOpen:(work:boolean,measureFact?:string)=>void}){
 const [lanes,setLanes]=React.useState<{kind:"soil-work"|"production-measures";status:string;rows:FarmSavedWork[]}[]>([]);
 const [review,setReview]=React.useState<{day:string;rows:Map<string,FarmWorkReview>;measures:Map<string,O5Saved>}|null>(null);
 React.useEffect(()=>{
  let live=true,seq=0;
  const read=async()=>{const n=++seq;if(document.visibilityState==="hidden")return;
   const next:typeof lanes=[];
   for(const kind of ["soil-work","production-measures"] as const){
    if(!live||n!==seq)return;
    try{const rows=await readIntakeRequest<FarmSavedWork[]>(transport,"GET","/api/v1/manager/fields/"+part(land.field_id)+"/programs/"+part(program.payload.program_id)+"/"+kind);
     if(!Array.isArray(rows)||rows.some(w=>!id(w.fact_id)||w.draft?.work_id!==w.fact_id||w.draft.scope?.field_id!==land.field_id||w.draft.program_id!==program.payload.program_id||w.draft.season_id!==program.payload.season_id||!id(w.draft.program_fact_id)||w.draft.persisted!==true||w.draft.action_authority!==false||w.draft.test_only!==true||w.draft.production_eligible!==false||typeof w.draft.reason!=="string"||kind==="production-measures"&&!Object.prototype.hasOwnProperty.call(o5KindLabels,w.draft.production_measure?.kind??"")))throw Error("工作记录范围不符");
     next.push({kind,status:rows.length?"已保存草案":"授权范围内无此类草案",rows});
    }catch(e){if(e instanceof ManagerApiError&&e.status===401){if(live&&n===seq)setLanes([]);return;}next.push({kind,status:intakeError(e),rows:[]});}
   }
   if(!live||n!==seq||String(document.visibilityState)==="hidden")return;
   const day=farmManagerLocalDay(new Date());
   const visibleMeasures=(next.find(l=>l.kind==="production-measures")?.rows??[]).filter(w=>!w.draft.autonomous_creation);
   const reviewed=new Map<string,FarmWorkReview>(),measures=new Map<string,O5Saved>();
   if(visibleMeasures.length){
    try{
     const path="/api/v1/manager/fields/"+part(land.field_id)+"/programs/"+part(program.payload.program_id)+"?view=production-plan&fact_id="+part(program.fact_id);
     const p=await readIntakeRequest<Program&{production_plan:O5Plan}>(transport,"GET",path),plan=p.production_plan;
     if(p.fact_id!==program.fact_id||p.payload?.field_id!==land.field_id||p.payload.program_id!==program.payload.program_id||p.payload?.season_id!==program.payload.season_id||!plan||plan.program_fact_id!==program.fact_id||plan.season_id!==program.payload.season_id||plan.action_authority!==false||plan.test_only!==true||plan.production_eligible!==false||plan.semantics!=="CURRENT_DECLARATIONS_AND_EXACT_WORK_READBACK_NOT_SCIENTIFIC_PLAN"||!Array.isArray(plan.production_measures))throw Error("反馈核对范围不符");
     for(const w of visibleMeasures){
      const linked=plan.production_measures.filter(m=>m.fact_id===w.fact_id&&m.program_fact_id===w.draft.program_fact_id&&m.action_authority===false);
      if(linked.length!==1)continue;
      measures.set(w.fact_id,linked[0]);
      const f=linked[0].feedback;
      if(linked[0].manager_review_status&&linked[0].manager_review_status!=="OPEN")reviewed.set(w.fact_id,"MANAGEMENT_HOLD");
      else if(f===null)reviewed.set(w.fact_id,"NO_FEEDBACK");
      else if(f&&id(f.fact_id)&&id(f.successor_work_fact_id)&&(f.decision==="REVISE"||f.decision==="MAINTAIN"))reviewed.set(w.fact_id,f.decision==="REVISE"&&f.successor_work_fact_id!==w.fact_id?"SUPERSEDED":"REVIEWED");
     }
    }catch(e){if(e instanceof ManagerApiError&&e.status===401){if(live&&n===seq){setLanes([]);setReview(null);}return;}}
   }
   if(live&&n===seq&&String(document.visibilityState)!=="hidden"){setReview({day,rows:reviewed,measures});setLanes(next);}
  };
  const visible=()=>{++seq;setLanes([]);setReview(null);if(document.visibilityState!=="hidden")void read();};
  document.addEventListener("visibilitychange",visible);void read();const timer=setInterval(()=>void read(),10000);
  return()=>{live=false;++seq;clearInterval(timer);document.removeEventListener("visibilitychange",visible);};
 },[land.field_id,program.payload.program_id,program.fact_id,transport]);
 const today=farmManagerLocalDay(new Date());
 const rank={TODAY:0,TODAY_UNVERIFIED:1,OUTSIDE_TODAY:2,UNKNOWN:3,REVIEWED:4,SUPERSEDED:5,MANAGEMENT_HOLD:5,HISTORY:6} as const;
 const labels={TODAY:"今日安排（草案）",TODAY_UNVERIFIED:"日期在今天，反馈待核对",OUTSIDE_TODAY:"不在今日安排",UNKNOWN:"日期待核对",HISTORY:"历史安排",SUPERSEDED:"已有后继安排",REVIEWED:"已记录经理反馈",MANAGEMENT_HOLD:"待重评、已暂缓或已处理；打开原措施核对"} as const;
 return <section aria-label="已保存计划工作"><h4>已保存工作记录</h4><p>按当前浏览器日期 {today} 核对。标为「今日安排」的仅是当前计划版本、日期覆盖今天且未查到经理反馈的生产草案，仍不代表派发、完成或执行授权。反馈无法核对时请打开原记录。</p>{!lanes.length&&<p>正在核对授权工作记录，或会话需恢复。</p>}{lanes.map(l=>{const manual=l.rows.filter(w=>!!w.draft.autonomous_creation?.manual_request);const ordinary=l.rows.filter(w=>!w.draft.autonomous_creation);const autonomousCount=l.rows.length-ordinary.length-manual.length;const sorted=ordinary.map(w=>({w,timing:farmSavedWorkDisplay(w,program.fact_id,today,review?.day===today?review.rows.get(w.fact_id):undefined),
  measure:review?.day===today?review.measures.get(w.fact_id):undefined})).sort((a,b)=>(a.measure?describeArrangement(a.measure,program.fact_id,today).rank:rank[a.timing])-(b.measure?describeArrangement(b.measure,program.fact_id,today).rank:rank[b.timing]));return <section key={l.kind}><p>{l.kind==="soil-work"?"资料工作":"生产措施"}：{l.status}</p>{manual.map(w=><article className="r2WorkSummary" key={w.fact_id}><strong>系统请求人工执行：{o5KindLabels[w.draft.production_measure!.kind as O5Kind]}（隔离测试）</strong><p>{Object.values(manualRequestDeliveryReadoutV1(w.draft.responsible_party)).join(" · ")}。此处仅有系统请求记录，不代表任务已发给执行者。</p><p>打开原请求核对当前权限、地点、条件时段及数量。仅报告实际执行或异常，不重新安排生产。</p><button type="button" className="customerButton" onClick={()=>onOpen(false,w.fact_id)}>查看系统人工执行请求</button></article>)}{sorted.slice(0,5).map(({w,timing,measure})=><article className="r2WorkSummary" key={w.fact_id}><strong>{l.kind==="soil-work"?"土壤调查与检测":o5KindLabels[w.draft.production_measure!.kind as O5Kind]}</strong><p>{w.draft.reason} · {w.draft.program_fact_id===program.fact_id?"当前计划版本":"历史计划版本"}</p><p>{measure?(describeArrangement(measure,program.fact_id,today).label==="已替代"?"已替代 · 已有后继安排":describeArrangement(measure,program.fact_id,today).label):labels[timing]}{timing!=="UNKNOWN"&&w.draft.declared_work_window?" · "+w.draft.declared_work_window.start_date+" — "+w.draft.declared_work_window.end_date:""} · 负责人 {w.draft.responsible_party??"待确定"}</p>{w.draft.declared_resource_need&&<p>资源安排：{w.draft.declared_resource_need}</p>}<p>已保存草案；实际执行与反馈状态请打开原记录核对。</p><button type="button" className="customerButton" onClick={()=>onOpen(l.kind==="soil-work",l.kind==="production-measures"?w.fact_id:undefined)}>{l.kind==="soil-work"?"打开工作清单":"打开生产方案"}</button></article>)}{ordinary.length>5&&<p>另有 {ordinary.length-5} 条已保存记录（可能包含历史），打开原计划查看。</p>}{autonomousCount>0&&<p>另有系统自动生成的参考记录，含历史版本及撤回记录。<button type="button" className="customerButton" onClick={()=>onOpen(false)}>查看生产方案中的系统参考</button></p>}</section>})}</section>;
}

type SeasonOperatingView={field_id:string;season_id:string;season_status:string;program_id:string;program_fact_id:string;
 current:{fact_id:string;records:OperatingRecords}|null;
 versions:{fact_id:string;previous_fact_id:string|null;recorded_at:string;request_id:string;records:OperatingRecords;allocation_id?:string}[];
 years:OperatingYear[];semantics:"MANAGER_DECLARED_OPERATING_LINES_ONLY";write_available?:boolean};
const seasonOperatingPath=(field:string,program:string)=>"/api/v1/manager/fields/"+part(field)+"/programs/"+part(program)+"/operating-records";
async function readSeasonOperating(transport:ManagerTransport,field:string,program:string,season:string){
 const v=await readIntakeRequest<SeasonOperatingView>(transport,"GET",seasonOperatingPath(field,program));
 if(v.field_id!==field||v.program_id!==program||v.season_id!==season||v.semantics!=="MANAGER_DECLARED_OPERATING_LINES_ONLY"||!Array.isArray(v.years)||!Array.isArray(v.versions)||v.versions.some(x=>!id(x.fact_id)||x.records?.program_id!==program||!id(x.records?.program_fact_id)||!Array.isArray(x.records.lines))||v.current&&(!id(v.current.fact_id)||v.current.records.program_id!==program||!v.versions.some(x=>x.fact_id===v.current?.fact_id)))throw Error("季内经营来源范围不符");
 return v;
}
function SeasonOperatingPanel({transport,field,plan,readOnly=false,dirty,locked}:{transport:ManagerTransport;field:string;plan:Program;readOnly?:boolean;dirty?:React.MutableRefObject<boolean>;locked?:React.MutableRefObject<boolean>}){
 const p=plan.payload, [v,setV]=React.useState<SeasonOperatingView|null>(null),[status,setStatus]=React.useState(""),
  [draft,setDraft]=React.useState<ReturnType<typeof operatingDraft>|null>(null),[busy,setBusy]=React.useState(false);
 const [draftBase,setDraftBase]=React.useState<string|null>(null);
 // Persist only the opaque pending request, scoped to the already-authorized
 // field/season/program. Never persist a voucher body or replay a POST.
 const pendingKey="geox-operating-pending:"+JSON.stringify([field,p.season_id,p.program_id]);
 const [pendingId,setPendingId]=React.useState<string|null>(()=>{try{const v=sessionStorage.getItem(pendingKey);return v&&id(v)?v:null;}catch{return null;}});
 const pending=React.useRef<string|null>(pendingId),live=React.useRef(true);
 const markPending=(value:string|null)=>{pending.current=value;if(live.current)setPendingId(value);try{if(value)sessionStorage.setItem(pendingKey,value);else sessionStorage.removeItem(pendingKey);}catch{/* Still never replay from browser. */}};
 React.useLayoutEffect(()=>{if(dirty)dirty.current=!!draft;if(locked)locked.current=busy;return()=>{if(dirty)dirty.current=false;if(locked)locked.current=false;};},[dirty,locked,draft,busy]);
 const gen=React.useRef(0),writing=React.useRef(false);
 const read=async()=>{
  const token=++gen.current,x=await readSeasonOperating(transport,field,p.program_id,p.season_id);
  if(live.current&&token===gen.current&&document.visibilityState!=="hidden"){
   setV(x);
   if(readOnly&&x.write_available!==true){setDraft(null);setDraftBase(null);}
   if(pending.current&&x.versions.some(k=>k.request_id===pending.current)){
    markPending(null);setDraft(null);setStatus("已重新核实该次登记。");
   }
  }
  return x;
 };
 React.useEffect(()=>{
  live.current=true;let checking=false;
  const refresh=async()=>{
   if(checking||writing.current||document.visibilityState==="hidden")return;
   checking=true;const n=gen.current+1;
   try{await read();}catch(e){if(live.current&&n===gen.current){setV(null);if(e instanceof ManagerApiError&&(e.status===401||e.status===403))setDraft(null);setStatus(intakeError(e));}}finally{checking=false;}
  };
  const visibility=()=>{if(document.visibilityState==="hidden"){gen.current++;setV(null);}else void refresh();};
  document.addEventListener("visibilitychange",visibility);const slot=window.setInterval(()=>void refresh(),5000);void refresh();
  return()=>{live.current=false;gen.current++;window.clearInterval(slot);document.removeEventListener("visibilitychange",visibility);};
 },[transport,field,plan.fact_id]);
 const bound={program_id:p.program_id,program_fact_id:plan.fact_id,lines:v?.current?.records.lines??[]};
 const currentOpen=!!v&&v.program_fact_id===plan.fact_id&&(v.season_status==="ACTIVE"||v.season_status==="PLANNED");
 const allowWrite=!readOnly||v?.write_available===true;
 const editorStale=!!draft&&!!v&&(!currentOpen||(v.current?.fact_id??null)!==draftBase);
 const save=async()=>{
  if(!allowWrite||!draft||!v||busy||writing.current||pending.current||!currentOpen||editorStale)return;
  setBusy(true);writing.current=true;
  try{
   const records=operatingRecords(draft);if(!records)throw Error("请先填写凭证明细");
   const request_id=globalThis.crypto.randomUUID();
   markPending(request_id);
   const result=await readIntakeRequest<{fact_id:string}>(transport,"POST",seasonOperatingPath(field,p.program_id),{request_id,expected_fact_id:draftBase,records});
   const checked=await read();
   if(checked.current?.fact_id!==result.fact_id)throw Error("保存回执与读回版本不一致");
   markPending(null);if(live.current){setDraft(null);setStatus("已保存并核对季内经营记录。");}
  }catch(e){
   if(e instanceof ManagerApiError&&[400,401,403,404,409].includes(e.status)&&!e.unknownWrite)markPending(null);
   if(live.current){if(e instanceof ManagerApiError&&(e.status===401||e.status===403)){setV(null);setDraft(null);}
    setStatus(pending.current?"保存结果尚未确认；先重新读取，不要重复登记。":intakeError(e));}
  }finally{writing.current=false;if(live.current)setBusy(false);}
 };
 return <section aria-label="生产季内经营记录">
  <p>{!allowWrite?"仅回读本田原计划已登记的消耗与成本。当前田块授权不包含经营登记，不显示其他田的凭证。":"记录本计划已经发生的消耗与成本。经理登记不是作业回执，不会扣库存。"}</p>
  {pendingId&&<p role="alert">此浏览器上一次本计划的经营登记尚待核对。只读取原凭证版本，不会自动重发；未核实前不新增登记。</p>}{status&&<p role="status">{status}</p>}{v&&<><OperatingYearSummary rows={v.years}/>{!!v.versions.length&&<OperatingVersionHistory versions={v.versions} current={v.current?.fact_id??null}/>}</>}
  {allowWrite&&currentOpen&&v&&!draft&&!pending.current&&<button type="button" onClick={()=>{setDraftBase(v.current?.fact_id??null);setDraft({...operatingDraft(bound),plan:p.program_id,fact:plan.fact_id});}}>登记季内经营</button>}
  {editorStale&&<p role="alert">经营记录、计划版本或作物季状态已变化。为保留最新凭证，请取消本次编辑，核对后重新登记。</p>}
  {allowWrite&&draft&&v&&<><OperatingRecordEditor value={draft} onChange={setDraft} plans={[{id:p.program_id,fact:plan.fact_id,name:p.name??"原计划"}]} bound={bound} disabled={busy||!!pending.current||editorStale} seasonOpen lockedCosts={v.years.flatMap(y=>(y.costs??[]).filter(x=>!!x.allocation))}/>
   <button type="button" disabled={busy||!!pending.current||editorStale} onClick={()=>void save()}>保存季内经营</button>
   <button type="button" disabled={busy} onClick={()=>setDraft(null)}>取消编辑</button></>}
  <button type="button" disabled={busy} onClick={()=>void read().then(()=>setStatus(pending.current?"已重新读取，请先核对是否已有该凭证。":"已重新读取。"),e=>{setV(null);setDraft(null);setStatus(intakeError(e));})}>重新读取季内经营</button>
 </section>;
}
function FarmAnnualOperatingView({field,seasons,year,transport}:{field:string;seasons:Season[];year:string;transport:ManagerTransport}){
 const [selected,setSelected]=React.useState("");
 const [data,setData]=React.useState<{fact_id:string;years:OperatingYear[]}|null>(null),[status,setStatus]=React.useState("");
 const legal=seasons.filter(s=>s.status==="CLOSED"&&!!s.end_date&&s.end_date<new Date().toISOString().slice(0,10));
 React.useEffect(()=>{
  setData(null);setStatus("");if(!selected||!/^[0-9]{4}$/.test(year))return;
  let live=true,seq=0;
  const read=async()=>{
   const request=++seq;
   try{
    const x=await readIntakeRequest<{field_id:string;season_id:string;fact_id:string|null;program_id:string|null;program_fact_id:string|null;years:OperatingYear[];semantics:string;action_authority:false}>(transport,"GET","/api/v1/manager/fields/"+part(field)+"/historical-production/"+part(selected)+"/operating-summary");
    if(!live||request!==seq||document.visibilityState==="hidden")return;
    if(x.field_id!==field||x.season_id!==selected||x.semantics!=="RECORDED_LINES_ONLY_NOT_NET_PROFIT"||x.action_authority!==false||!Array.isArray(x.years)||x.years.some(y=>y.semantics!==x.semantics))throw Error("年度经营来源范围不符");
    if(!x.fact_id||!id(x.fact_id)||!x.program_id||!id(x.program_id)||!x.program_fact_id||!id(x.program_fact_id)){setData(null);setStatus("授权范围内尚无已保存经营明细。");return;}
    const filtered=x.years.filter(r=>r.year===year);
    setData(filtered.length?{fact_id:x.fact_id,years:filtered}:null);setStatus(filtered.length?"":"本作物季未登记该年度的经营明细。");
   }catch(e){if(live&&request===seq){setData(null);setStatus(intakeError(e));}}
  };
  const visible=()=>{if(document.visibilityState==="hidden"){seq++;setData(null);}else void read();};
  void read();const t=window.setInterval(()=>{if(document.visibilityState==="visible")void read();},5000);
  document.addEventListener("visibilitychange",visible);
  return()=>{live=false;window.clearInterval(t);document.removeEventListener("visibilitychange",visible);};
 },[field,selected,year,transport]);
 if(!legal.length)return null;
 return <section aria-label="田块年度经营总结"><h4>年度经营总结 · {year}</h4><p>按凭证发生年度展示所选已关闭作物季，不代表全年全场已核算。</p>
  <label>核对经营记录作物季<select value={selected} onChange={e=>{setData(null);setSelected(e.target.value);}}><option value="">请选择授权作物季</option>{legal.map(s=><option key={s.season_id} value={s.season_id}>{cropName(s.crop)} · {s.start_date??"未知"} — {s.end_date}</option>)}</select></label>
  {status&&<p role="status">{status}</p>}{data&&<OperatingYearSummary rows={data.years}/>}</section>;
}
function FarmAnnualVoucherView({rows,year,transport}:{rows:{land:ManagedField;data:Inputs|null;status:string}[];year:string;transport:ManagerTransport}){
 const [result,setResult]=React.useState<ReturnType<typeof farmOperatingSubtotal>&{covered:number;incomplete:number;empty:number;groups:{field:string;season:string;label:string}[]}|null>(null);
 const [status,setStatus]=React.useState("");
 React.useEffect(()=>{
  let alive=true,busy=false,serial=0;
  const read=async()=>{
   if(busy||document.visibilityState==="hidden"||!/^\d{4}$/.test(year))return;
   busy=true;const token=++serial;
   try{
    const live=async()=>new Set((await managerApi(transport).lands()).fields.map(f=>f.field_id));
    const initial=await live();let incomplete=0,empty=0,scanned=0;
    const grouped:{field:string;season:string;label:string;years:OperatingYear[];incomplete:boolean}[]=[];
    const seen=new Set<string>();
    for(const {land,data} of rows){
     if(!alive||token!==serial)return;
     if(!initial.has(land.field_id)||!data){incomplete++;continue;}
     for(const season of data.seasons){
      const key=JSON.stringify([land.field_id,season.season_id]);
      if(seen.has(key))continue;seen.add(key);
      const plans=data.programs.filter(p=>p.payload.season_id===season.season_id);
      if(plans.length!==1||scanned>=50){incomplete++;continue;}
      scanned++;
      const program=plans[0].payload.program_id,f=land.field_id,s=season.season_id;
      const years:OperatingYear[]=[];let partial=false,verified=false;
      try{const v=await readSeasonOperating(transport,f,program,s);years.push(...v.years);verified=true;}
      catch(e){if(e instanceof ManagerApiError&&e.status===401)throw e;partial=true;}
      if(season.status==="CLOSED"){
       try{
        const v=await readIntakeRequest<{field_id:string;season_id:string;program_id:string|null;years:OperatingYear[];semantics:string;action_authority:false}>(transport,"GET","/api/v1/manager/fields/"+part(f)+"/historical-production/"+part(s)+"/operating-summary");
        if(v.field_id!==f||v.season_id!==s||v.program_id!==null&&v.program_id!==program||v.action_authority!==false||v.semantics!=="RECORDED_LINES_ONLY_NOT_NET_PROFIT"||!Array.isArray(v.years))throw Error("闭季经营来源不符");
        years.push(...v.years);verified=true;
       }catch(e){if(e instanceof ManagerApiError&&e.status===401)throw e;partial=true;}
      }
      if(verified)grouped.push({field:f,season:s,label:land.name+" · "+cropName(season.crop)+" · "+(season.start_date??"日期待确认")+" — "+(season.end_date??"日期待确认"),years,incomplete:partial});else incomplete++;
     }
    }
    const final=await live(),allowed=grouped.filter(g=>final.has(g.field));
    incomplete+=grouped.length-allowed.length+allowed.filter(g=>g.incomplete).length;
    empty=allowed.filter(g=>!g.years.some(y=>y.year===year)).length;
    if(alive&&token===serial&&String(document.visibilityState)!=="hidden"){setResult({...farmOperatingSubtotal(year,allowed.map(g=>g.years)),covered:allowed.length,incomplete,empty,groups:allowed.map(({field,season,label})=>({field,season,label}))});setStatus("");}
   }catch(e){if(alive&&token===serial){setResult(null);setStatus(intakeError(e));}}finally{busy=false;}
  };
  const seen=()=>{if(document.visibilityState==="hidden"){serial++;setResult(null);}else void read();};
  setResult(null);setStatus("");void read();
  const timer=window.setInterval(()=>void read(),5000);document.addEventListener("visibilitychange",seen);
  return()=>{alive=false;window.clearInterval(timer);document.removeEventListener("visibilitychange",seen);};
 },[rows,year,transport]);
 return <section aria-label="农场年度经营凭证汇总"><h4>农场年度经营凭证汇总 · {year}</h4>
  <p>按凭证发生年度及币种列登记小计，计划和估算不纳入。仅显示本次可读取范围，不是农场净利润。跨田季重复金额及分摊来源冲突列为待核疑点，不纳入小计。通过同一原单据的统一分摊确认，可分别计入已授权田块的份额；一般不同金额仍只按登记值汇总。</p>
  {status&&<p role="status">{status}</p>}{result&&<><p>核对 {result.covered} 个田块作物季；{result.empty} 个未见该年明细；{result.incomplete} 项未覆盖或部分可读；{result.conflicted} 个田季凭证明细存在冲突，未纳入。</p>
   {!!result.suspectedDuplicates.length&&<section aria-label="跨田季凭证待核对"><p role="alert">{result.suspectedDuplicates.length} 组相同金额明细可能重复登记，也可能是等额分摊、同号异单或分摊来源冲突。所有疑点暂不计入小计，请核对原件及分摊依据；原记录未改变。</p>
    <ul>{result.suspectedDuplicates.map(({line,groupIndexes})=><li key={JSON.stringify(line)}>{line.kind==="COST"?"支出":"销售"} · {line.item} · {(line.amount_minor/100).toLocaleString("zh-CN",{minimumFractionDigits:2,maximumFractionDigits:2})} {line.currency} · {line.occurred_on} · {line.source_ref}/{line.line_ref}
     <ul>{groupIndexes.map(i=><li key={JSON.stringify([result.groups[i].field,result.groups[i].season])}>{result.groups[i].label}</li>)}</ul></li>)}</ul></section>}
   <OperatingYearSummary rows={result.totals.length?[{year,totals:result.totals,consumption:[],sales:[],harvest_in_year:false,semantics:"RECORDED_LINES_ONLY_NOT_NET_PROFIT"}]:[]}/></>}
 </section>;
}
// A single original cost line, split only across explicitly selected open
// plans. Preflight and reconciliation use existing per-plan authorized reads.
// The only write is the atomic server transaction, never a loop of POSTs.
type CostAllocationTarget={field_id:string;season_id:string;program_id:string;program_fact_id:string;label:string;start:string;end:string};
type AllocationPin=Omit<CostAllocationTarget,"label"|"start"|"end"|"program_fact_id">;
type AllocationPending={request_id:string;targets:AllocationPin[]};
type CostAllocationPart=AllocationPin&{program_fact_id:string;expected_fact_id:string|null;amount_minor:number};
type CostAllocationRequest={request_id:string;source_ref:string;line_ref:string;item:string;occurred_on:string;currency:string;total_minor:number;parts:CostAllocationPart[]};
const ALLOCATION_PENDING_KEY="geox-manager-cost-allocation-pending-v1";
const allocationChoiceKey=(t:AllocationPin)=>JSON.stringify([t.field_id,t.season_id,t.program_id]);
const minor=(v:string)=>{if(!/^\d+(?:\.\d{1,2})?$/.test(v))return null;const [a,b=""]=v.split("."),n=Number(a)*100+Number(b.padEnd(2,"0"));return Number.isSafeInteger(n)&&n>0&&n<=1e12?n:null;};
const allocationDay=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
function loadAllocationPending():AllocationPending|null{
 try{const raw=sessionStorage.getItem(ALLOCATION_PENDING_KEY);if(!raw)return null;const x=JSON.parse(raw);return id(x?.request_id)&&Array.isArray(x.targets)&&x.targets.length>=2&&x.targets.length<=20&&x.targets.every((t:any)=>id(t?.field_id)&&id(t?.season_id)&&id(t?.program_id)&&Object.keys(t).length===3)&&new Set(x.targets.map((t:any)=>t.field_id)).size===x.targets.length?x:null;}catch{return null;}
}
function FarmCostAllocationView({rows,transport}:{rows:{land:ManagedField;data:Inputs|null;status:string}[];transport:ManagerTransport}){
 const targets:CostAllocationTarget[]=rows.flatMap(({land,data})=>data?data.programs.flatMap(p=>{
  const s=data.seasons.find(s=>s.season_id===p.payload.season_id);
  return p.payload.field_id===land.field_id&&s&&["ACTIVE","PLANNED"].includes(s.status)&&s.start_date&&s.end_date?[{field_id:land.field_id,season_id:s.season_id,program_id:p.payload.program_id,program_fact_id:p.fact_id,label:land.name+" · "+(p.payload.name??cropName(s.crop))+" · "+s.start_date+" 至 "+s.end_date,start:s.start_date,end:s.end_date}]:[];
 }):[]);
 const [expanded,setExpanded]=React.useState(false),[header,setHeader]=React.useState({source_ref:"",line_ref:"",item:"",occurred_on:"",total:"",currency:"CNY"});
 const [parts,setParts]=React.useState([{key:"",amount:""},{key:"",amount:""}]);
 const [review,setReview]=React.useState<CostAllocationRequest|null>(null),[pending,setPending]=React.useState<AllocationPending|null>(loadAllocationPending),[busy,setBusy]=React.useState(false),[status,setStatus]=React.useState("");
 const alive=React.useRef(true),locked=React.useRef(false);
 React.useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const total=minor(header.total),sum=parts.reduce((n,p)=>n+(minor(p.amount)??0),0);
 const validHeader=[header.source_ref,header.line_ref,header.item].every(s=>s.trim().length>0&&s.trim().length<=160&&!/[\x00-\x1f\x7f]/.test(s));
 const chosen=parts.map(p=>({target:targets.find(t=>allocationChoiceKey(t)===p.key),amount:minor(p.amount)}));
 const valid=validHeader&&allocationDay(header.occurred_on)&&header.occurred_on<=new Date().toISOString().slice(0,10)&&total!==null&&sum===total&&parts.length>=2&&chosen.every(p=>p.target&&p.amount!==null&&p.target.start<=header.occurred_on&&header.occurred_on<=p.target.end)&&new Set(chosen.map(p=>p.target?.field_id)).size===parts.length;
 const directory=async(pins:readonly AllocationPin[])=>{
  const {fields}=await managerApi(transport).lands();
  if(!Array.isArray(fields)||pins.some(p=>!fields.some(f=>f.field_id===p.field_id)))throw Error("所选田块授权已变化，请重新核对。");
 };
 const readChecked=async(target:AllocationPin)=>readSeasonOperating(transport,target.field_id,target.program_id,target.season_id);
 const checkCurrent=async(x:CostAllocationPart)=>{
  const v=await readChecked(x);
  if(v.program_fact_id!==x.program_fact_id||!["ACTIVE","PLANNED"].includes(v.season_status)||v.write_available===false||(v.current?.fact_id??null)!==x.expected_fact_id)throw Error("计划、经营版本或写入权限已变化，请取消预览重新核对。");
  return v;
 };
 const reconcile=async(p:AllocationPending)=>{
  await directory(p.targets);
  const ids:string[]=[];
  for(const target of p.targets){
   const v=await readChecked(target);
   const versions=v.versions.filter(x=>x.request_id===p.request_id);
   if(versions.length!==1||!/^fop_cost_allocation_[a-f0-9]{64}$/.test(versions[0].allocation_id??""))throw Error("尚未核实全部分摊回执，不自动再次提交。");
   ids.push(versions[0].allocation_id!);
  }
  if(new Set(ids).size!==1)throw Error("分摊回执的原单身份不一致，需重新核对。");
  await directory(p.targets);
 };
 const clearPending=()=>{try{sessionStorage.removeItem(ALLOCATION_PENDING_KEY);}catch{}if(alive.current)setPending(null);};
 const recover=async(p:AllocationPending)=>{
  if(locked.current)return;locked.current=true;setBusy(true);
  try{await reconcile(p);clearPending();if(alive.current){setReview(null);setParts([{key:"",amount:""},{key:"",amount:""}]);setStatus("已核对原凭证全部分摊回执，没有重发。");}}catch(e){if(alive.current)setStatus(e instanceof Error?e.message:"尚待核对原凭证。");}
  finally{locked.current=false;if(alive.current)setBusy(false);}
 };
 React.useEffect(()=>{if(pending)void recover(pending);},[]);
 const prepare=async()=>{
  if(!valid||locked.current||pending)return;
  locked.current=true;setBusy(true);setStatus("");
  try{
   const selected=chosen.map(x=>({target:x.target!,amount:x.amount!})),pins=selected.map(x=>x.target);
   await directory(pins);const items:CostAllocationPart[]=[];
   for(const {target,amount} of selected){
    const v=await readChecked(target);
    if(v.program_fact_id!==target.program_fact_id||v.write_available===false||!["ACTIVE","PLANNED"].includes(v.season_status))throw Error("计划或写入权限不符合，请重新选择。");
    if((v.current?.records.lines??[]).some(l=>l.kind==="COST"&&l.source_ref===header.source_ref.trim()&&l.line_ref===header.line_ref.trim()))throw Error("所选计划已登记相同原凭证行，请核对旧记录，不重复分摊。");
    items.push({field_id:target.field_id,season_id:target.season_id,program_id:target.program_id,program_fact_id:target.program_fact_id,expected_fact_id:v.current?.fact_id??null,amount_minor:amount});
   }
   await directory(items);if(alive.current&&document.visibilityState!=="hidden")setReview({request_id:crypto.randomUUID(),source_ref:header.source_ref.trim(),line_ref:header.line_ref.trim(),item:header.item.trim(),occurred_on:header.occurred_on,currency:header.currency,total_minor:total!,parts:items});
  }catch(e){if(alive.current)setStatus(e instanceof ManagerApiError?intakeError(e):e instanceof Error?e.message:"暂不可预览。");}
  finally{locked.current=false;if(alive.current)setBusy(false);}
 };
 const confirm=async()=>{
  if(!review||pending||locked.current)return;
  locked.current=true;setBusy(true);setStatus("");let sent=false,ack=false;
  const pins=review.parts.map(({field_id,season_id,program_id})=>({field_id,season_id,program_id}));
  const p={request_id:review.request_id,targets:pins};
  try{
   await directory(pins);for(const item of review.parts)await checkCurrent(item);await directory(pins);
   if(!alive.current||document.visibilityState==="hidden")return;
   // If a receipt is lost, a reload can reconcile all scoped request IDs.
   // Do not persist any voucher header, descriptions, identities or amounts.
   try{sessionStorage.setItem(ALLOCATION_PENDING_KEY,JSON.stringify(p));}catch{throw Error("浏览器无法保留回执核对状态，本次暂不提交。");}
   setPending(p);sent=true;
   const anchor=review.parts[0],path="/api/v1/manager/fields/"+part(anchor.field_id)+"/programs/"+part(anchor.program_id)+"/operating-allocations";
   const r=await readIntakeRequest<{allocation_id:string;parts:(AllocationPin&{fact_id:string})[]}>(transport,"POST",path,review);ack=true;
   if(!/^fop_cost_allocation_[a-f0-9]{64}$/.test(r.allocation_id)||!Array.isArray(r.parts)||r.parts.length!==pins.length||pins.some(t=>!r.parts.some(s=>allocationChoiceKey(s)===allocationChoiceKey(t)&&id(s.fact_id))))throw Error("分摊提交回执不完整，请只读回核对。");
   await reconcile(p);clearPending();if(alive.current){setReview(null);setStatus("原凭证已统一分摊，全部田块回执已核对。");setHeader({source_ref:"",line_ref:"",item:"",occurred_on:"",total:"",currency:"CNY"});setParts([{key:"",amount:""},{key:"",amount:""}]);}
  }catch(e){
   const rejected=sent&&!ack&&e instanceof ManagerApiError&&[400,401,403,404,409].includes(e.status)&&!e.unknownWrite;
   if(rejected)clearPending();
   if(alive.current)setStatus(rejected?"本次分摊未获准，请返回核对版本和授权。":sent?"未能确认全部回执，请重新读取，不主动重复提交。":e instanceof ManagerApiError?intakeError(e):e instanceof Error?e.message:"暂不可提交。");
  }finally{locked.current=false;if(alive.current)setBusy(false);}
 };
 const set=(k:keyof typeof header,v:string)=>setHeader(h=>({...h,[k]:v}));
 if(new Set(targets.map(t=>t.field_id)).size<2&&!pending&&!expanded)return null;
 return <section aria-label="跨田原凭证费用分摊" className="r2DevicePanel"><h4>一张凭证 · 跨田费用分摊</h4><p>只登记已经发生的支出；同一原始凭证行和原金额仅填一次。每一份额绑定独立获准的作物季计划，统一确认后全部写入或全部拒绝。不扣库存，不派发工作。</p>
 {status&&<p role="status">{status}</p>}{pending?<><p role="alert">上次分摊待核对；未确认全部回执前不重复提交。</p><button type="button" className="customerButton" disabled={busy} onClick={()=>void recover(pending)}>重新读取全部分摊回执</button></>:!expanded?<button className="customerButton" type="button" onClick={()=>setExpanded(true)}>登记跨田分摊费用</button>:<>
 <fieldset disabled={busy||!!review}><legend>原凭证</legend><div className="r2FormGrid">
 <label>原凭证编号（含来源）<input aria-label="原凭证编号" maxLength={160} value={header.source_ref} onChange={e=>set("source_ref",e.target.value)}/></label>
 <label>原凭证行号<input aria-label="原凭证行号" maxLength={160} value={header.line_ref} onChange={e=>set("line_ref",e.target.value)}/></label>
 <label>业务日期<input aria-label="分摊业务日期" type="date" value={header.occurred_on} onChange={e=>set("occurred_on",e.target.value)}/></label>
 <label>项目或费用<input aria-label="分摊项目" maxLength={160} value={header.item} onChange={e=>set("item",e.target.value)}/></label>
 <label>原行总金额<input aria-label="原行总金额" inputMode="decimal" value={header.total} onChange={e=>set("total",e.target.value)}/></label>
 <label>币种<select aria-label="分摊币种" value={header.currency} onChange={e=>set("currency",e.target.value)}>{["CNY","USD","EUR","GBP"].map(c=><option key={c}>{c}</option>)}</select></label>
 </div><h4>实际归属</h4>{parts.map((x,i)=><div key={i} className="r2FormGrid"><label>田块及原计划 {i+1}<select aria-label={"分摊计划 "+(i+1)} value={x.key} onChange={e=>setParts(v=>v.map((p,j)=>i===j?{...p,key:e.target.value}:p))}><option value="">选择授权计划</option>{targets.filter(t=>!header.occurred_on||t.start<=header.occurred_on&&header.occurred_on<=t.end).map(t=><option key={allocationChoiceKey(t)} value={allocationChoiceKey(t)}>{t.label}</option>)}</select></label><label>分摊金额 {i+1}<input aria-label={"分摊金额 "+(i+1)} inputMode="decimal" value={x.amount} onChange={e=>setParts(v=>v.map((p,j)=>i===j?{...p,amount:e.target.value}:p))}/></label>{parts.length>2&&<button type="button" className="customerButton" onClick={()=>setParts(v=>v.filter((_,j)=>j!==i))}>移除第 {i+1} 份</button>}</div>)}
 <button type="button" className="customerButton" disabled={parts.length>=Math.min(20,new Set(targets.map(t=>t.field_id)).size)} onClick={()=>setParts(v=>[...v,{key:"",amount:""}])}>增加田块份额</button>
 <p role="status">已分摊 {(sum/100).toFixed(2)} {header.currency}；{total===null?"原总额待填写":sum===total?"金额合计一致":"合计与原金额不一致"}。</p></fieldset>
 {!review?<><button type="button" className="customerButton gxPrimaryAction" disabled={!valid||busy} onClick={()=>void prepare()}>核对原凭证及分摊</button><button type="button" className="customerButton" disabled={busy} onClick={()=>setExpanded(false)}>关闭</button></>:<div className="r2Notice"><h4>确认一次分摊</h4><p>{review.source_ref} / {review.line_ref} · {review.occurred_on} · {review.item} · {(review.total_minor/100).toFixed(2)} {review.currency}</p><ul>{review.parts.map(p=><li key={allocationChoiceKey(p)}>{targets.find(t=>allocationChoiceKey(t)===allocationChoiceKey(p))?.label??"当前计划需重新核对"} · {(p.amount_minor/100).toFixed(2)} {review.currency}</li>)}</ul><p>服务端将逐田重验权限与原计划版本。已确认分摊的份额不可从单田孤立修改。</p><button type="button" className="customerButton gxPrimaryAction" disabled={busy} onClick={()=>void confirm()}>统一确认分摊</button><button type="button" className="customerButton" disabled={busy} onClick={()=>setReview(null)}>返回核对</button></div>}</>}
 </section>;
}
function farmRuntimeReadoutV1(x:ProductTrialLifecycle,now:number){
 if(!x||!["NOT_ADMITTED","NOT_STARTED","STARTING","RUNNING","STOPPING","STOPPED","HOLD"].includes(x.state)||typeof x.eligible!=="boolean"||!Number.isSafeInteger(now)||x.valid_until_ms!==null&&(!Number.isSafeInteger(x.valid_until_ms)||x.valid_until_ms<=0))return null;
 const cp=x.checkpoint;
 const currentRecord=!!cp&&cp.test_only===true&&cp.action_authority===false&&cp.physical_execution===false&&cp.freshness==="LAST_RECORDED"&&Number.isSafeInteger(cp.checked_at_ms)&&cp.checked_at_ms>0&&cp.checked_at_ms<=now&&Number.isSafeInteger(cp.next_check_at_ms)&&cp.next_check_at_ms!>=cp.checked_at_ms&&now<=cp.next_check_at_ms!+5000&&["WAIT","REVIEW_REQUIRED","AWAITING_AUTHORIZATION"].includes(cp.state);
 const consentCurrent=x.eligible&&x.state==="RUNNING"&&x.valid_until_ms!==null&&x.valid_until_ms>now;
 const status=x.state==="NOT_ADMITTED"?"暂未获得自主运行资格":x.state==="NOT_STARTED"?"尚未启动":x.state==="STOPPED"?"已停止":x.state==="STOPPING"?"正在停止（尚待回读）":x.state==="STARTING"?"启动待回读":x.state==="HOLD"?"当前条件阻断／等待复核":consentCurrent&&currentRecord?"最近后台检查已回读":"后台当前状态待核对";
 const authorization=x.state==="NOT_STARTED"&&x.eligible?"具备申请条件，尚未授权":x.state==="STOPPED"?"原运行已停止，不能沿用历史授权":consentCurrent?"当前隔离运行许可至 "+new Date(x.valid_until_ms!).toLocaleString("zh-CN"):x.valid_until_ms!==null&&x.valid_until_ms<=now?"保留授权时段已结束":x.state==="NOT_ADMITTED"?"尚无独立运行许可":"当前授权有效性待核对";
 const next=consentCurrent&&currentRecord?cp!.next_check_at_ms:null;
 const suggested=x.readiness_only===true&&x.background_running===false&&Number.isSafeInteger(x.next_suggested_check_at_ms)&&x.next_suggested_check_at_ms!>now?x.next_suggested_check_at_ms!:null;
 const models=(Array.isArray(x.work_results)?x.work_results:[]).filter(r=>r?.test_only===true&&r.actual_cost===null&&r.actual_quantity===null&&r.native_receipt===false&&Number.isFinite(r.quantity)&&r.quantity>=0&&Number.isFinite(r.modeled_cost)&&({SOWING:"SEEDS",BASE_FERTILIZATION:"KG_PRODUCT",TOP_DRESSING_SIMULATION:"KG_PRODUCT",HARVEST_SIMULATION:"KG_HARVEST_CAPACITY"} as Record<string,string>)[r.kind]===r.quantity_unit);
 const observed=(Array.isArray(x.harvest_results)?x.harvest_results:[]).filter(r=>r?.test_only===true&&r.action_authority===false&&r.actual_harvest_kg===null&&r.actual_revenue===null&&Number.isFinite(r.mass_kg)&&r.mass_kg>=0);
 return {status,authorization,currentRecord,consentCurrent,next,suggested,models,observed,systemReview:x.work_pending===true?"模拟工作回执待独立核对，不重复执行":x.state==="NOT_ADMITTED"?"等待独立运行资格；无需经理填写技术参数":null,needsHuman:consentCurrent&&currentRecord&&cp!.state==="AWAITING_AUTHORIZATION"&&x.reference_only!==true&&!x.work_pending?"当前需核对必要授权；不表示必须增加真实控制权限":null};
}
function farmDeviceReadoutV1(x:FieldResources,field:string,now:number){
 if(!x||x.field_id!==field||x.action_authority!==false||!Array.isArray(x.devices)||x.devices.some(d=>!d||typeof d.device_id!=="string"||!d.device_id||d.source!=="CURRENT_DEVICE_BINDING_PROJECTION"||d.availability!==null||d.installation!==null||!Number.isSafeInteger(d.bound_ts_ms)||d.bound_ts_ms<=0||d.bound_ts_ms>now)||new Set(x.devices.map(d=>d.device_id)).size!==x.devices.length)return null;
 const o=x.local_observations,observed=new Set<string>();
 if(o?.field_id===field&&o.status==="AVAILABLE"&&o.semantics==="LOCAL_POINT_OBSERVATION_NOT_FIELD_OR_FORECAST"&&o.action_authority===false&&Date.parse(o.valid_until)>now&&Array.isArray(o.records))for(const r of o.records)if(r?.quality==="PHYSICAL_QC_PASS"&&Number.isFinite(r.value)&&Number.isFinite(Date.parse(r.observed_at))&&Date.parse(r.observed_at)<=now&&Date.parse(r.observed_at)>0&&x.devices.some(d=>d.device_id===r.device_id))observed.add(r.device_id);
 return {bound:x.devices.length,currentObservationDevices:observed.size,online:null};
}
function FarmDevicesOverview({land,transport}:{land:ManagedField;transport:ManagerTransport}){
 const [value,setValue]=React.useState<ReturnType<typeof farmDeviceReadoutV1>>(null);
 React.useEffect(()=>{let live=true,seq=0,reading=false;const read=async()=>{if(!live||document.hidden||reading)return;reading=true;const n=++seq;try{const x=await managerApi(transport).resources(land.field_id);if(live&&n===seq&&!document.hidden)setValue(farmDeviceReadoutV1(x,land.field_id,Date.now()));}catch{if(live&&n===seq)setValue(null);}finally{reading=false;}};
 const visibility=()=>{++seq;setValue(null);if(!document.hidden)void read();};document.addEventListener("visibilitychange",visibility);void read();const timer=setInterval(()=>void read(),10000);return()=>{live=false;++seq;clearInterval(timer);document.removeEventListener("visibilitychange",visibility);};
 },[land.field_id,transport]);
 return <p aria-label="设备当前状态">{value?<>已关联设备 {value.bound} 台；获准读取当前本地观测的设备 {value.currentObservationDevices} 台；在线／实际可用状态未建立。</>:"设备与本地观测资料暂不可核对；关联数及在线状态未知。"}</p>;
}
function FarmRuntimeOverview({land,program,transport}:{land:ManagedField;program:Program;transport:ManagerTransport}){
 const [state,setState]=React.useState<ProductTrialLifecycle|null>(null),[now,setNow]=React.useState(Date.now);
 React.useEffect(()=>{let live=true,seq=0,reading=false;const read=async()=>{if(!live||document.hidden||reading)return;reading=true;const n=++seq;try{const x=await readIntakeRequest<ProductTrialLifecycle>(transport,"GET","/api/v1/manager/fields/"+part(land.field_id)+"/programs/"+part(program.payload.program_id)+"/autonomous-trial");if(live&&n===seq&&!document.hidden){setState(checkedProductTrialV1(x,program));setNow(Date.now());}}catch{if(live&&n===seq)setState(null);}finally{reading=false;}};
 const visibility=()=>{++seq;setState(null);if(!document.hidden)void read();};document.addEventListener("visibilitychange",visibility);void read();const timer=setInterval(()=>{setNow(Date.now());void read();},10000);return()=>{live=false;++seq;clearInterval(timer);document.removeEventListener("visibilitychange",visibility);};
 },[land.field_id,program.fact_id,program.payload.program_id,transport]);
 const v=program.payload,t=v.targets,summary=state?farmRuntimeReadoutV1(state,now):null,weather=state&&summary?.consentCurrent?currentAutonomousWeatherTraceV1(state.checkpoint??undefined,{field_id:land.field_id,season_id:v.season_id,program_fact_id:program.fact_id},now,state.continuous_reference===true):null;
 return <section aria-label="同田季自主运营摘要" className="gxAutonomousStatusSummary"><h4>{v.name??cropName(v.crop_code)} · 当前生产目标</h4><p>{cropName(v.crop_code)}；计划面积 {valueText(t.planned_area_ha," ha")}；目标单产 {valueText(t.yield_kg_per_ha==null?null:t.yield_kg_per_ha/1000," t/ha")}（经营目标而非实际结果）。</p>{summary&&state?<><p><strong>{summary.status}</strong> · {summary.authorization}。隔离测试，无真实生产授权。</p>
 {summary.systemReview&&<p>系统核验／条件限制：{summary.systemReview}。</p>}{summary.needsHuman&&<p>待处理：{summary.needsHuman}。</p>}{summary.currentRecord&&summary.consentCurrent?<AutonomousStatusSummary status={state.checkpoint??undefined} referenceOnly={state.reference_only===true}/>:<p>当前科学与环境状态尚不可核对；历史记录不代表运行在线。</p>}
 {weather&&<p>当前获准天气网格参考（隔离运行），资料时间 {new Date(weather.retrieved_at).toLocaleString("zh-CN")}；不是田间实测。</p>}
 {summary.currentRecord&&summary.consentCurrent&&state.scenario_progress?.test_only===true&&state.scenario_progress.physical_execution===false&&state.scenario_progress.thermal_reference&&<p>模拟积温阶段参考：{state.scenario_progress.thermal_reference.stage??"未知"}，非实际成熟或科学生产资格。</p>}
 {summary.currentRecord&&summary.consentCurrent&&state.simulated_environment?.observations?.length?<TrialEnvironmentSummary environment={state.simulated_environment}/>:null}
 {summary.suggested!==null&&<p>建议复查 {new Date(summary.suggested).toLocaleString("zh-CN")}（未启动后台）。</p>}
 {summary.models.length>0||summary.observed.length>0?<p>原试运行回读：{summary.models.length} 项模拟工作，{summary.observed.length} 项模拟收获观测。{summary.consentCurrent?"仅保留已验证模型记录；":"历史记录；"}真实产量、成本和消耗未知。</p>:<p>尚无已核实的系统工作结果；未知不计为零。</p>}
 {summary.models.slice(-3).map(r=><p key={r.candidate_id}>{r.kind==="SOWING"?"模拟播种":r.kind==="BASE_FERTILIZATION"?"模拟基肥":r.kind==="TOP_DRESSING_SIMULATION"?"模拟追肥":"工程模拟收获容量（非产量）"}：{valueText(r.quantity,r.quantity_unit==="SEEDS"?" 粒":r.quantity_unit==="KG_HARVEST_CAPACITY"?" kg 模拟容量":" kg 肥料")}。原已核模型回执，非真实消耗。</p>)}</>:<p>自主运行、授权和当前科学状态未知；暂不可读取，不使用旧状态。</p>}</section>;
}
function FarmPlanReadView({lands,transport,mode,onOpen}:{lands:ManagedField[];transport:ManagerTransport;mode:"annual"|"resources"|"summary";onOpen:(field:string,program:string,work?:boolean,focus?:FieldEntry["focus"],measureFact?:string)=>void}){
 const [year,setYear]=React.useState(String(new Date().getFullYear()));
 const [rows,setRows]=React.useState<{land:ManagedField;data:Inputs|null;status:string}[]|null>(null);
 const [busy,setBusy]=React.useState(false);
 const [refresh,setRefresh]=React.useState(0),[scopeStatus,setScopeStatus]=React.useState("");
 React.useEffect(()=>{
  let live=true,serial=0;
  const read=async()=>{
   const n=++serial;setRows(null);setScopeStatus("");
   if(document.hidden){setBusy(false);return;}
   setBusy(true);
   const current=()=>live&&serial===n&&!document.hidden;
   const next:NonNullable<typeof rows>=[];
   try{
    // Each plan read checks its own grant. Re-read the directory again
    // before rendering a batch in case access changed during the reads.
    const inventory=async()=>{
     const {fields}=await managerApi(transport).lands();
     if(!Array.isArray(fields)||fields.some(f=>!id(f.field_id))||new Set(fields.map(f=>f.field_id)).size!==fields.length)throw Error("授权田块清单不符");
     return fields;
    };
    const requested=new Set(lands.map(l=>l.field_id));
    const allowed=(await inventory()).filter(l=>requested.has(l.field_id));
    for(const land of allowed.slice(0,20)){
     if(!current())return;
     try{
      const response=await transport("/api/v1/manager/fields/"+part(land.field_id)+"/programs",{method:"GET",cache:"no-store",redirect:"error",headers:{accept:"application/json"}});
      if(response.status===401)throw new ManagerApiError("FIELD_PLAN_READ",401,false);
      if(!response.ok){next.push({land,data:null,status:response.status===403?"当前无计划读取权限":"暂不可读取"});continue;}
      const x=await response.json(),d=x.item as Inputs;
      if(x.ok!==true||x.test_only!==true||x.production_eligible!==false||x.action_authority!==false||!d||d.field_id!==land.field_id||!Array.isArray(d.seasons)||!Array.isArray(d.programs)||d.programs.some(p=>p.payload.field_id!==land.field_id||!id(p.payload.program_id)||!id(p.fact_id))||d.pending_intents!==undefined&&(!Array.isArray(d.pending_intents)||d.pending_intents.some(p=>!p?.payload||!id(p.fact_id)||!id(p.payload.program_id)||p.payload.field_id!==land.field_id||p.source!=="manager/field-program-intent/v1"||p.payload.status!=="INTENT_ONLY"||p.payload.test_only!==true||p.payload.production_eligible!==false||p.payload.action_authority!==false||"season_id" in p.payload)))throw Error("范围或回执不符");
      next.push({land,data:d,status:"已读取"});
     }catch(e){
      if(e instanceof ManagerApiError&&e.status===401)throw e;
      next.push({land,data:null,status:"暂不可读取"});
     }
    }
    if(!current())return;
    const final=new Map((await inventory()).filter(l=>requested.has(l.field_id)).map(l=>[l.field_id,l]));
    if(!current())return;
    setRows(next.flatMap(row=>{const land=final.get(row.land.field_id);return land?[{...row,land}]:[];}));
    if(!final.size)setScopeStatus("当前无可核对的授权田块计划。");
    else if(allowed.length!==requested.size||final.size!==allowed.length||allowed.some(l=>!final.has(l.field_id)))setScopeStatus("田块授权范围已变化，仅显示本次仍获准读取的计划。");
   }catch(e){if(current()){setRows([]);setScopeStatus(e instanceof ManagerApiError&&e.status===401?"登录已失效，未显示任何计划。":"授权清单暂不可核对，未显示任何计划。");}}
   finally{if(current())setBusy(false);}
  };
  const visible=()=>void read();
  document.addEventListener("visibilitychange",visible);void read();
  return()=>{live=false;serial++;document.removeEventListener("visibilitychange",visible);};
 },[lands,transport,refresh]);
 const refreshButton=<button type="button" className="customerButton" disabled={busy||!lands.length} onClick={()=>setRefresh(n=>n+1)}>{busy?"正在读取计划…":"刷新计划"}</button>;
 const matches=(season:Season|undefined)=>{if(!season?.start_date||!season.end_date)return null;return season.start_date<=year+"-12-31"&&season.end_date>=year+"-01-01";};
 if(mode==="summary")return <div className="gxQueue" aria-live="polite">{refreshButton}{scopeStatus&&<p role="status">{scopeStatus}</p>}{rows?.map(({land,data,status})=><article key={land.field_id}><strong>{land.name}</strong><FarmDevicesOverview land={land} transport={transport}/>{data?.pending_intents?.filter(x=>x.source==="manager/field-program-intent/v1"&&x.payload.status==="INTENT_ONLY"&&x.payload.field_id===land.field_id&&x.payload.test_only===true&&x.payload.action_authority===false&&x.payload.production_eligible===false&&!("season_id" in x.payload)).map(x=><p key={x.fact_id}>已保存目标：{cropName(x.payload.crop_code)} · {valueText(x.payload.targets.yield_kg_per_ha==null?null:x.payload.targets.yield_kg_per_ha/1000," t/ha")}；经营日期未定，不存在实际作物季或自主授权。</p>)}{!data?<p>{status}</p>:!data.programs.length?<button type="button" onClick={()=>onOpen(land.field_id,"")}>{data.pending_intents?.length?"继续已保存生产目标 ›":"暂无已保存计划 · 制定计划 ›"}</button>:[...data.programs].sort((a,b)=>Number(!["DRAFT","ACTIVE"].includes(a.payload.status))-Number(!["DRAFT","ACTIVE"].includes(b.payload.status))).map((p,i)=><div key={p.payload.program_id}>{i<3&&["DRAFT","ACTIVE"].includes(p.payload.status)&&<FarmRuntimeOverview land={land} program={p} transport={transport}/>}<div className="gxPlanLinks"><button type="button" onClick={()=>onOpen(land.field_id,p.payload.program_id)}>{p.payload.name||cropName(p.payload.crop_code)} · {p.payload.status==="DRAFT"?"草案":"查看计划"} ›</button><button type="button" onClick={()=>onOpen(land.field_id,p.payload.program_id,true)}>查看工作 ›</button></div>{i<3?<FarmSavedWorkList key={p.fact_id} land={land} program={p} transport={transport} onOpen={(work,measureFact)=>onOpen(land.field_id,p.payload.program_id,work,undefined,measureFact)}/>:<p>打开计划查看已保存工作。</p>}</div>)}<PassiveFieldWorkView field={land.field_id} transport={transport} summary farmLabel={land.name} onOpen={()=>onOpen(land.field_id,"",true)}/></article>)}{lands.length>20&&<p>仅核对前 20 块，其余请从目录打开。</p>}</div>;
 return <section aria-label={mode==="annual"?"授权田块年度计划清单":"已保存资源声明清单"}>
  <h3>{mode==="annual"?"已保存的年度生产计划":"预算与用水计划"}</h3><details><summary>统计范围与限制</summary><p>按当前授权逐田块读取，最多20块；只列实际记录，不汇总不同商品、币种或重叠作物季。{mode==="resources"?"预算与用水目标是经理声明，不是库存、可用水量或执行授权。":""}</p></details>
  {mode==="annual"&&<label>计划年度<input aria-label="计划年度" type="number" min="1900" max="9999" value={year} onChange={e=>setYear(e.target.value)}/></label>}
  {mode==="annual"&&rows&&<><FarmCostAllocationView rows={rows} transport={transport}/><FarmAnnualVoucherView rows={rows} year={year} transport={transport}/></>}
  {refreshButton}{scopeStatus&&<p role="status">{scopeStatus}</p>}
  {lands.length>20&&<p>仅显示前20块，另外 {lands.length-20} 块未在此批读取；可单独选择田块。</p>}
  {!rows&&!busy&&<p>尚未读取本次清单。</p>}
  {rows?.map(({land,data,status})=><article className="r2WorkSummary" key={land.field_id}>{mode==="annual"&&<h3>{land.name}</h3>}{!data&&<p>{status}</p>}{data&&<>
   {mode==="annual"&&!/^\d{4}$/.test(year)?<p>请输入四位年度。</p>:<>
    {mode==="annual"&&<FarmAnnualOperatingView field={land.field_id} seasons={data.seasons} year={year} transport={transport}/>}
    {mode==="annual"&&data.seasons.filter(season=>matches(season)!==false).map(season=><p key={season.season_id}>{cropName(season.crop)} · {season.start_date??"开始日期待确认"} — {season.end_date??"结束日期待确认"} · {season.status}{matches(season)===null?" · 年度归属待确认":""}</p>)}
    {data.programs.filter(p=>mode==="resources"||matches(data.seasons.find(v=>v.season_id===p.payload.season_id))!==false).map(p=>{
     const v=p.payload,season=data.seasons.find(x=>x.season_id===v.season_id),area=v.targets.planned_area_ha,yieldKg=v.targets.yield_kg_per_ha;
     return <section aria-label="已保存田块计划" key={v.program_id}><h4>{v.name??cropName(v.crop_code)}</h4><p>{cropName(v.crop_code)} · {v.status==="DRAFT"?"草案":v.status} · {season?.start_date??"开始日期待确认"} — {season?.end_date??"结束日期待确认"}</p>
      {mode==="annual"?<dl><dt>计划面积</dt><dd>{valueText(area," ha")}</dd><dt>目标单产</dt><dd>{valueText(yieldKg==null?null:yieldKg/1000," t/ha")}</dd><dt>目标总产量（声明）</dt><dd>{valueText(area!=null&&yieldKg!=null&&Number.isFinite(area*yieldKg)?area*yieldKg/1000:null," t")}</dd><dt>商品及计量口径</dt><dd>{v.targets.yield_target_basis?productLabels[v.targets.yield_target_basis.product_type]+" · 含水率 "+(v.targets.yield_target_basis.moisture_pct==null?"待确认":v.targets.yield_target_basis.moisture_pct+"%"):"待确认"}</dd></dl>:<dl><dt>预算上限</dt><dd>{valueText(v.budget?.max_cost_total," "+(v.budget?.currency??""))}</dd><dt>季节灌溉目标</dt><dd>{valueText(v.targets.seasonal_irrigation_mm," mm")}</dd><dt>每日灌溉上限</dt><dd>{valueText(v.constraints.max_irrigation_mm_per_day," mm")}</dd><dt>禁止投入品</dt><dd>农药：{v.constraints.forbid_pesticide_classes.join("、")||"未声明"}；肥料：{v.constraints.forbid_fertilizer_types.join("、")||"未声明"}</dd></dl>}
      <div className="gxActionRow"><button type="button" className="customerButton" onClick={()=>onOpen(land.field_id,v.program_id)}>{mode==="annual"?"打开此田块计划":"查看此计划的资源约束"}</button>{mode==="annual"&&<button type="button" className="customerButton" onClick={()=>onOpen(land.field_id,v.program_id,false,"operating")}>查看该计划经营记录</button>}</div></section>;
    })}
    {data.programs.filter(p=>mode==="resources"||matches(data.seasons.find(v=>v.season_id===p.payload.season_id))!==false).length===0&&<p>本次读取未返回{mode==="annual"?"该年度或日期待确认的":""}计划。</p>}
   </>}</>}</article>)}
 </section>;
}

type FarmResourceWindow={start:string;end:string;status:string};
type FarmResourceCommitment={start:string;end:string;kind:string;source_ref:string};
type FarmResourceValidity={from:string;until:string};
type FarmResourceStockDetail={product_kind:string;crop_code:string|null;variety_name:string|null;label_version:string|null;label_composition:string|null;package_content:{quantity:number;unit:string}|null;count_basis:string|null;nutrient_mass_pct:{n:number|null;p2o5:number|null;k2o:number|null}|null;validity:FarmResourceValidity|null;applicable_measures:string[]|null};
type FarmResourceRow={resource_id:string;kind:"PERSONNEL"|"EQUIPMENT"|"STOCK"|"WATER";name:string;source_ref:string;source_date:string;source_kind:string;field_refs:string[];availability?:FarmResourceWindow[]|null;declared_commitments?:FarmResourceCommitment[]|null;skills?:string[]|null;applicable_measures?:string[]|null;capacity?:{quantity:number;unit:string}|null;equipment_type?:string|null;lot_ref?:string|null;location?:string|null;counted_on?:string|null;implementation?:FarmResourceStockDetail|null;reported_quota_m3?:number|null;quota_period_start?:string|null;quota_period_end?:string|null;permit_ref?:string|null;validity?:FarmResourceValidity|null;declared_irrigation_efficiency?:number|null;quantity?:number|null;unit?:string|null;product_label?:string;condition?:string;water_source?:string|null;flow_m3_per_h?:number|null;personnel_kind?:string;[key:string]:unknown};
type StockAmount={quantity:number;unit:"seed"|"kg"};
const validStockAmount=(x:StockAmount|null)=>x===null||(x?.unit==="seed"||x?.unit==="kg")&&Number.isSafeInteger(x.quantity)&&x.quantity>=0;
type FarmResourceRead={anchor_field_id:string;current:{fact_id:string;intent:{request_id:string;resources:FarmResourceRow[]}}|null;versions:{fact_id:string;request_id:string;occurred_at?:string;correction_reason?:string|null}[];implementation_inputs:{source_fact_id:string;resources:{resource_id:string;declared_quantity:{quantity:number;unit:string}|null;actual_available_quantity:StockAmount|null;reserved_quantity:StockAmount|null;actual_consumed_quantity:StockAmount|null;seed_evidence?:{source_ref:string;version:string;as_of:string;valid_until:string}|null;fertilizer_evidence?:{source_ref:string;version:string;as_of:string;valid_until:string}|null;action_authority:false}[]}|null;semantics:string;farm_identity:string;availability_verification:string;allocation:string;action_authority:false};
const farmResourceNames={PERSONNEL:"人员",EQUIPMENT:"设备",STOCK:"库存",WATER:"供水"} as const;
// This is an edit of the existing declaration, never a new resource identity.
type FarmResourceForm={kind:FarmResourceRow["kind"];name:string;source:string;date:string;detail:string;quantity:string;unit:string;draft:Record<string,string>};
const farmTimeKey=(key:string,i:number)=>i===0?key:key+"_"+i;
const farmLocalTime=(value:string)=>{const d=new Date(value);if(!Number.isFinite(d.getTime()))return "";return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,23);};
function farmResourceFormFromRow(r:FarmResourceRow):FarmResourceForm{
 const draft:Record<string,string>={},put=(k:string,v:unknown)=>{if(v!==null&&v!==undefined)draft[k]=String(v);};
 put("personnel_kind",r.personnel_kind);put("skills",r.skills?.join("、"));put("condition",r.condition);put("capacity",r.capacity?.quantity);put("capacity_unit",r.capacity?.unit);
 put("lot_ref",r.lot_ref);put("location",r.location);put("counted_on",r.counted_on);const st=r.implementation;
 if(st){put("product_kind",st.product_kind);put("crop_code",st.crop_code);put("variety_name",st.variety_name);put("label_version",st.label_version);put("label_composition",st.label_composition);put("package_quantity",st.package_content?.quantity);put("package_unit",st.package_content?.unit);put("count_basis",st.count_basis);put("n",st.nutrient_mass_pct?.n);put("p2o5",st.nutrient_mass_pct?.p2o5);put("k2o",st.nutrient_mass_pct?.k2o);put("validity_from",st.validity?.from);put("validity_until",st.validity?.until);}
 put("quota",r.reported_quota_m3);put("quota_start",r.quota_period_start);put("quota_end",r.quota_period_end);put("permit_ref",r.permit_ref);if(r.kind==="WATER"){put("validity_from",r.validity?.from);put("validity_until",r.validity?.until);put("efficiency",r.declared_irrigation_efficiency);}
 for(const m of st?.applicable_measures??r.applicable_measures??[])draft["measure_"+m]="1";
 for(const [i,w] of (r.availability??[]).entries()){put(farmTimeKey("available_start",i),farmLocalTime(w.start));put(farmTimeKey("available_end",i),farmLocalTime(w.end));put(farmTimeKey("availability_status",i),w.status);}
 for(const [i,w] of (r.declared_commitments??[]).entries()){put(farmTimeKey("commitment_start",i),farmLocalTime(w.start));put(farmTimeKey("commitment_end",i),farmLocalTime(w.end));put(farmTimeKey("commitment_kind",i),w.kind);put(farmTimeKey("commitment_source",i),w.source_ref);}
 put("availability_rows",Math.max(1,r.availability?.length??0));put("commitment_rows",Math.max(1,r.declared_commitments?.length??0));
 return {kind:r.kind,name:r.name,source:r.source_ref,date:r.source_date,detail:r.kind==="STOCK"?r.product_label??"":r.kind==="EQUIPMENT"?r.equipment_type??"":r.kind==="WATER"?r.water_source??"":"",quantity:String((r.kind==="STOCK"?r.quantity:r.kind==="WATER"?r.flow_m3_per_h:null)??""),unit:r.unit??"kg",draft};
}
// Keep optional declarations absent/unknown unless the manager provides supporting facts.
function farmResourceDetails(kind:FarmResourceRow["kind"],draft:Record<string,string>,quantity:number|null,unit:string,prior:FarmResourceRow|null=null){
 const val=(key:string)=>draft[key]?.trim()||null;
 const num=(key:string,max=1e9,positive=false)=>{const raw=val(key);if(raw===null)return null;const n=Number(raw);if(!Number.isFinite(n)||n<0||n>max||(positive&&n===0))throw Error("请核对资源数值及单位。");return n;};
 const range=(start:string,end:string,local:boolean)=>{const a=val(start),b=val(end);if(a===null&&b===null)return null;if(!a||!b)throw Error("请同时填写开始和结束时间。");if(!local){if(a>b)throw Error("请核对起止日期。");return {start:a,end:b};}const x=new Date(a),y=new Date(b);if(!Number.isFinite(x.getTime())||!Number.isFinite(y.getTime())||x>=y)throw Error("请核对起止时间。");return {start:x.toISOString(),end:y.toISOString()};};
 const measures=["SOWING","BASE_FERTILIZATION","TOP_DRESSING","IRRIGATION"].filter(k=>draft["measure_"+k]==="1");
 const rows=(key:string)=>Math.min(24,Math.max(1,Number(draft[key]??1)||1));
 const available:FarmResourceWindow[]=[],committed:FarmResourceCommitment[]=[];
 if(kind!=="STOCK"){
  for(let i=0;i<rows("availability_rows");i++){const a=farmTimeKey("available_start",i),b=farmTimeKey("available_end",i),w=range(a,b,true),old=prior?.availability?.[i];if(w)available.push({start:old&&val(a)===farmLocalTime(old.start)?old.start:w.start,end:old&&val(b)===farmLocalTime(old.end)?old.end:w.end,status:val(farmTimeKey("availability_status",i))??"UNKNOWN"});}
  for(let i=0;i<rows("commitment_rows");i++){const a=farmTimeKey("commitment_start",i),b=farmTimeKey("commitment_end",i),w=range(a,b,true),old=prior?.declared_commitments?.[i];const source=val(farmTimeKey("commitment_source",i));if(w&&!source)throw Error("请填写已有时间承诺的来源。");if(w&&source)committed.push({start:old&&val(a)===farmLocalTime(old.start)?old.start:w.start,end:old&&val(b)===farmLocalTime(old.end)?old.end:w.end,kind:val(farmTimeKey("commitment_kind",i))??"WORK",source_ref:source});}
  if(available.some((w,i)=>available.slice(i+1).some(y=>Date.parse(w.start)<Date.parse(y.end)&&Date.parse(y.start)<Date.parse(w.end))))throw Error("可用时间不能相互重叠。");
 }
 const availability=available.length?available:null,declared_commitments=committed.length?committed:null;
 const applicable_measures=measures.length?measures:null;
 const skills=prior?.skills&&val("skills")===prior.skills.join("、")?prior.skills:val("skills")?.split(/[、,，]/).map(x=>x.trim()).filter(Boolean)??null;
 if(kind==="PERSONNEL"&&(skills?.length??0)>12)throw Error("技能最多登记12项。");
 if(kind==="PERSONNEL")return {availability,declared_commitments,applicable_measures,personnel_kind:val("personnel_kind")??"UNKNOWN",skills};
 if(kind==="EQUIPMENT"){
  const q=num("capacity"),u=val("capacity_unit");if((q===null)!==(u===null))throw Error("设备能力需要同时填写数量和单位。");
  return {availability,declared_commitments,applicable_measures,condition:val("condition")??"UNKNOWN",capacity:q===null?null:{quantity:q,unit:u}};
 }
 if(kind==="WATER"){
  const period=range("quota_start","quota_end",false),quota=num("quota");
  if(quota!==null&&!period)throw Error("供水额度需要对应的有效日期。");
  const validity=range("validity_from","validity_until",false),efficiency=num("efficiency",1,true);
  return {availability,declared_commitments,reported_quota_m3:quota,quota_period_start:period?.start??null,quota_period_end:period?.end??null,permit_ref:val("permit_ref"),validity:validity?{from:validity.start,until:validity.end}:null,declared_irrigation_efficiency:efficiency};
 }
 const product_kind=val("product_kind"),pack=num("package_quantity",1e9,true),packUnit=val("package_unit"),countBasis=val("count_basis"),validity=range("validity_from","validity_until",false);
 if(pack!==null&&(quantity===null||unit!=="bag"||!product_kind||!packUnit))throw Error("请核对实际包装数量、商品类别和每包单位。");
 if(quantity!==null&&unit==="bag"&&!Number.isInteger(quantity))throw Error("包装库存数量必须为整数。");
 if(packUnit==="seed"&&pack!==null&&(product_kind!=="SEED"||!Number.isInteger(pack)))throw Error("每包粒数必须为整数，并属于种子。");
 if(countBasis&&quantity!==null&&unit==="count"&&countBasis==="SEED"&&!Number.isInteger(quantity))throw Error("种子粒数必须为整数。");
 const nutrient=product_kind==="FERTILIZER"?{n:num("n",100),p2o5:num("p2o5",100),k2o:num("k2o",100)}:null;
 if(nutrient&&(nutrient.n??0)+(nutrient.p2o5??0)+(nutrient.k2o??0)>100)throw Error("肥料标签养分质量百分比之和不能超过100。");
 return {availability:null,lot_ref:val("lot_ref"),location:val("location"),implementation:product_kind?{product_kind,crop_code:val("crop_code"),variety_name:product_kind==="SEED"?val("variety_name"):null,label_version:val("label_version"),label_composition:val("label_composition"),package_content:pack!==null?{quantity:pack,unit:packUnit}:null,count_basis:quantity!==null&&unit==="count"?countBasis:null,nutrient_mass_pct:nutrient&&Object.values(nutrient).some(x=>x!==null)?nutrient:null,validity:validity?{from:validity.start,until:validity.end}:null,applicable_measures}:null};
}
function farmResourceFormRow(form:FarmResourceForm,field:string,resource_id:string,prior:FarmResourceRow|null):FarmResourceRow{
 const {kind,name,source,date,detail,quantity,unit,draft}=form;
 const q=quantity.trim()===""?null:Number(quantity);if(q!==null&&(!Number.isFinite(q)||q<0||q>1e9))throw Error("请核对数量。");
 const common={resource_id,name:name.trim(),source_ref:source.trim(),source_date:date,source_kind:prior?.source_kind??"MANAGER_DECLARATION",field_refs:prior?.field_refs??[field],availability:null};
 let row:FarmResourceRow;
 if(kind==="PERSONNEL")row={...common,kind,personnel_kind:"UNKNOWN",existing_executor_ref:prior?.existing_executor_ref??null,skills:null};
 else if(kind==="EQUIPMENT")row={...common,kind,existing_device_ref:prior?.existing_device_ref??null,condition:"UNKNOWN",capacity:null,equipment_type:detail.trim()||null};
 else if(kind==="STOCK"){if(!detail.trim())throw Error("请填写实际商品名称。");row={...common,kind,product_label:detail.trim(),lot_ref:null,location:null,quantity:q,unit:q===null?null:unit,counted_on:q===null?null:(draft.counted_on||date)};}
 else row={...common,kind,facility_ref:prior?.facility_ref??resource_id,flow_m3_per_h:q,reported_quota_m3:null,quota_period_start:null,quota_period_end:null,permit_ref:null,water_source:detail.trim()||null};
 return {...row,...farmResourceDetails(kind,draft,q,unit,prior)} as FarmResourceRow;
}
// Compare the form's projections rather than overwriting existing optional fields.
// Unchanged values retain original bytes, including richer external declarations.
function farmResourceMergeCorrection(original:FarmResourceRow,baseline:FarmResourceRow,proposed:FarmResourceRow):FarmResourceRow{
 const row={...original};
 for(const k of Object.keys(proposed))if(sourceJson(proposed[k])!==sourceJson(baseline[k]))row[k]=proposed[k];
 return row;
}
function FarmResourceRegister({field,transport,landChoices=[],dirty,locked}:{field:string;transport:ManagerTransport;landChoices?:ManagedField[];dirty?:React.MutableRefObject<boolean>;locked?:React.MutableRefObject<boolean>}){
 const path="/api/v1/manager/fields/"+part(field)+"/shared-resources",key="geox-manager-shared-resource-pending:"+field;
 const [view,setView]=React.useState<FarmResourceRead|null>(null),[status,setStatus]=React.useState("正在读取资源档案"),[editing,setEditing]=React.useState(false),[busy,setBusy]=React.useState(false);
 const [kind,setKind]=React.useState<FarmResourceRow["kind"]>("PERSONNEL"),[name,setName]=React.useState(""),[source,setSource]=React.useState(""),[date,setDate]=React.useState(""),[detail,setDetail]=React.useState(""),[quantity,setQuantity]=React.useState(""),[unit,setUnit]=React.useState("kg");
 const autoProvenance=React.useRef({source:false,date:false});
 const [draft,setDraft]=React.useState<Record<string,string>>({}),[editBase,setEditBase]=React.useState<{fact_id:string|null;row:FarmResourceRow|null;baseline:FarmResourceRow|null}|null>(null),[reason,setReason]=React.useState("");
 React.useLayoutEffect(()=>{if(dirty)dirty.current=editing;if(locked)locked.current=busy;return()=>{if(dirty)dirty.current=false;if(locked)locked.current=false;};},[dirty,locked,editing,busy]);
 const [fieldRefs,setFieldRefs]=React.useState<string[]>([field]),[shareChoices,setShareChoices]=React.useState<ManagedField[]>([]),[checkingShare,setCheckingShare]=React.useState(false);
 const scopeRun=React.useRef(0);
 const checkShareScope=async()=>{const n=++scopeRun.current;setCheckingShare(true);setShareChoices([]);
  const candidates=landChoices.filter(f=>f.field_id!==field).slice(0,20);
  try{const verified=await Promise.all(candidates.map(async f=>{try{const v=await readIntakeRequest<FarmResourceRead>(transport,"GET","/api/v1/manager/fields/"+part(f.field_id)+"/shared-resources");return v.anchor_field_id===f.field_id&&v.semantics==="DECLARED_SHARED_RESOURCE_INPUTS_ONLY"&&v.action_authority===false?f:null;}catch{return null;}}));
   if(alive.current&&scopeRun.current===n&&document.visibilityState!=="hidden"){setShareChoices(verified.filter((f):f is ManagedField=>f!==null));setStatus("已核对当前可读取的共享田块，请主动选择适用范围。");}
  }finally{if(alive.current&&scopeRun.current===n)setCheckingShare(false);}
 };
 const staleEdit=!!editBase&&(view?.current?.fact_id??null)!==editBase.fact_id;
 const closeEdit=()=>{++scopeRun.current;setCheckingShare(false);setShareChoices([]);setEditing(false);setEditBase(null);setReason("");};
 const openEdit=(row:FarmResourceRow|null)=>{if(!view||busy||pending)return;try{
  autoProvenance.current={source:!row,date:!row};
  if(row){const f=farmResourceFormFromRow(row);const baseline=farmResourceFormRow(f,field,row.resource_id,row);setKind(f.kind);setName(f.name);setSource(f.source);setDate(f.date);setDetail(f.detail);setQuantity(f.quantity);setUnit(f.unit);setDraft(f.draft);setEditBase({fact_id:view.current?.fact_id??null,row,baseline});}
  else{setName("");setDetail("");setQuantity("");setSource("经理登记声明");setDate(new Date().toISOString().slice(0,10));setUnit("kg");setDraft({});setEditBase({fact_id:view.current?.fact_id??null,row:null,baseline:null});}
  setFieldRefs(row?[...row.field_refs]:[field]);setShareChoices([]);setReason("");setEditing(true);
 }catch(e){setStatus(intakeError(e));}};
 const option=(key:string,value:string)=>setDraft(d=>key==="product_kind"?{...d,product_kind:value,balance_file:"",confirm_balance:"",remove_balance:"",fert_file:"",confirm_fert:"",remove_fert:"",package_quantity:"",package_unit:"",count_basis:"",crop_code:"",variety_name:"",n:"",p2o5:"",k2o:""}:{...d,[key]:value});
 const adoptStockExport=(raw:string,seed:boolean)=>{
  try{
   const b=JSON.parse(raw),pairs:Record<string,string>={lot_ref:b.lot_ref,label_version:b.label_version,...(seed?{crop_code:b.crop_code,variety_name:b.variety_name}:{})};
   const val=(v:unknown)=>typeof v==="string"&&v.trim()===v&&v.length>0&&v.length<=300&&!/[\x00-\x1f\x7f]/.test(v);
   if(![b.source_ref,b.as_of,...Object.values(pairs),...(seed?[]:[b.product_label])].every(val)||!/^\d{4}-\d{2}-\d{2}$/.test(b.as_of)||!Number.isFinite(Date.parse(b.as_of))||new Date(b.as_of).toISOString().slice(0,10)!==b.as_of)throw Error("原记录资料不完整，请按实际原件核对。");
   if(Object.entries(pairs).some(([k,v])=>!!draft[k]?.trim()&&draft[k].trim()!==v)||!autoProvenance.current.source&&source.trim()&&source.trim()!==b.source_ref||!autoProvenance.current.date&&date&&date!==b.as_of||!seed&&detail.trim()&&detail.trim()!==b.product_label)throw Error("原来填入的资料与导出记录不同。请核对差异，不自动覆盖。");
   autoProvenance.current={source:false,date:false};setSource(b.source_ref);setDate(b.as_of);if(!seed)setDetail(b.product_label);
   setDraft(d=>({...d,...pairs,[seed?"confirm_balance":"confirm_fert"]:""}));setStatus("已带出原导出记录的批次、来源及日期；请核对后确认。库存声明和实际可用量保持分别处理。");
  }catch(e){setStatus(e instanceof Error?e.message:"无法采用导出记录。");}
 };
 const fieldInput=(key:string,title:string,type="text")=><label>{title}<input aria-label={title} type={type} step={type==="number"||type==="datetime-local"?"any":undefined} value={draft[key]??""} maxLength={300} disabled={busy} onChange={e=>option(key,e.target.value)}/></label>;
 const fieldSelect=(key:string,title:string,values:[string,string][],defaultValue="")=><label>{title}<select aria-label={title} value={draft[key]??defaultValue} disabled={busy} onChange={e=>option(key,e.target.value)}>{values.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>;
 const [pending,setPending]=React.useState(()=>{try{return sessionStorage.getItem(key)??"";}catch{return "";}});
 const pendingRef=React.useRef(pending),alive=React.useRef(false),serial=React.useRef(0),writing=React.useRef(false);
 const mark=(v:string)=>{pendingRef.current=v;setPending(v);try{if(v)sessionStorage.setItem(key,v);else sessionStorage.removeItem(key);}catch{/* No automatic replay. */}};
 const get=async()=>{const x=await readIntakeRequest<FarmResourceRead>(transport,"GET",path);
  if(x.anchor_field_id!==field||x.semantics!=="DECLARED_SHARED_RESOURCE_INPUTS_ONLY"||x.farm_identity!=="NOT_ESTABLISHED"||x.availability_verification!=="NOT_ESTABLISHED"||x.allocation!=="NOT_ESTABLISHED"||x.action_authority!==false||!Array.isArray(x.versions)||(x.current?.fact_id??null)!==(x.versions.at(-1)?.fact_id??null)||x.versions.some(v=>!id(v.fact_id)||!id(v.request_id))||x.current&&(!Array.isArray(x.current.intent.resources)||x.current.intent.resources.some(v=>!id(v.resource_id)||!Object.prototype.hasOwnProperty.call(farmResourceNames,v.kind)||!Array.isArray(v.field_refs)||typeof v.name!=="string"))||x.implementation_inputs&&(x.implementation_inputs.source_fact_id!==x.current?.fact_id||!Array.isArray(x.implementation_inputs.resources)||x.implementation_inputs.resources.some(v=>v.action_authority!==false||![v.actual_available_quantity,v.reserved_quantity,v.actual_consumed_quantity].every(validStockAmount))))throw Error("资源范围或版本不一致");
  return x;
 };
 const read=async()=>{const n=++serial.current;try{const x=await get();if(!alive.current||n!==serial.current||document.visibilityState==="hidden")return;setView(x);
  if(pendingRef.current){if(x.versions.some(v=>v.request_id===pendingRef.current)){mark("");closeEdit();setStatus("资源登记已保存并回读确认");}else setStatus("上次保存结果尚未确认，请勿重复登记。");}
  else setStatus(x.current?"已读取资源声明":"授权范围内尚无资源登记");
 }catch(e){if(alive.current&&n===serial.current){setView(null);setStatus(intakeError(e));if(e instanceof ManagerApiError&&(e.status===401||e.status===403))closeEdit();}}};
 React.useEffect(()=>{alive.current=true;void read();const visible=()=>{if(document.visibilityState==="hidden"){++serial.current;setView(null);setStatus("返回后重新核对资源权限");}else if(!writing.current)void read();};document.addEventListener("visibilitychange",visible);const timer=setInterval(()=>{if(!writing.current&&document.visibilityState!=="hidden")void read();},10000);return()=>{alive.current=false;++serial.current;clearInterval(timer);document.removeEventListener("visibilitychange",visible);};},[field,transport]);
 const save=async()=>{if(!view||!editBase||staleEdit||writing.current||pendingRef.current||!name.trim()||!source.trim()||!date||editBase.row&&!reason.trim())return;writing.current=true;setBusy(true);++serial.current;
  let acknowledged=false,request="";
  try{const fresh=await get();if(!alive.current||document.visibilityState==="hidden")return;
   if((fresh.current?.fact_id??null)!==editBase.fact_id){setView(fresh);throw Error("资源版本已变化，请取消编辑并重新核对当前登记。");}
   const old=fresh.current?.intent.resources??[],prior=editBase.row;
   if(fresh.versions.length>=20||!prior&&old.length>=20)throw Error("当前资源档案已达到既有容量限制。");
   if(prior&&!old.some(r=>r.resource_id===prior.resource_id&&sourceJson(r)===sourceJson(prior)))throw Error("原资源版本不一致，请重新核对。");
   const resource_id=prior?.resource_id??crypto.randomUUID(),proposed=farmResourceFormRow({kind,name,source,date,detail,quantity,unit,draft},field,resource_id,prior);
   if(!fieldRefs.length||fieldRefs.length>8||fieldRefs.some(f=>f!==field&&!prior?.field_refs.includes(f)&&!shareChoices.some(c=>c.field_id===f)))throw Error("请核对资源适用田块。");
   proposed.field_refs=[...fieldRefs];
   const row=prior&&editBase.baseline?farmResourceMergeCorrection(prior,editBase.baseline,proposed):proposed;
   if(kind==="STOCK"&&draft.product_kind==="SEED"&&draft.balance_file){
    if(draft.confirm_balance!=="yes")throw Error("请核对并确认库存快照后再保存。");
    row.seed_balance={...JSON.parse(draft.balance_file),confirmed:true};
   }else if(kind==="STOCK"&&(draft.remove_balance==="yes"||draft.product_kind!=="SEED"))delete row.seed_balance;
   if(kind==="STOCK"&&draft.product_kind==="FERTILIZER"&&draft.fert_file){
    if(draft.confirm_fert!=="yes")throw Error("请核对并确认肥料库存快照后再保存。");
    row.fertilizer_balance={...JSON.parse(draft.fert_file),confirmed:true};
   }else if(kind==="STOCK"&&(draft.remove_fert==="yes"||draft.product_kind!=="FERTILIZER"))delete row.fertilizer_balance;
   if(prior&&sourceJson(row)===sourceJson(prior))throw Error("资源声明未改变，不需要生成新版本。");
   const resources=prior?old.map(r=>r.resource_id===resource_id?row:r):[...old,row];
   request=crypto.randomUUID();mark(request);
   const receipt=await readIntakeRequest<{fact_id:string}>(transport,"POST",path,{request_id:request,expected_fact_id:editBase.fact_id,correction_reason:prior?reason.trim():fresh.current?"经理新增资源声明":null,resources});
   acknowledged=true;const confirmed=await get();if(!id(receipt.fact_id)||!confirmed.versions.some(v=>v.fact_id===receipt.fact_id&&v.request_id===request))throw Error("未取得精确资源保存回执。");
   if(confirmed.current?.fact_id===receipt.fact_id&&sourceJson(confirmed.current.intent.resources)!==sourceJson(resources))throw Error("回读资源声明与提交不一致。");
   if(alive.current){mark("");setView(String(document.visibilityState)==="hidden"?null:confirmed);closeEdit();setName("");setDetail("");setQuantity("");setDraft({});setStatus(confirmed.current?.fact_id!==receipt.fact_id?"保存回执已确认，资源已有后继版本，请核对最新登记。":prior?"资源更正已保存并回读确认":"资源登记已保存并回读确认");}
  }catch(e){if(alive.current){if(request&&!acknowledged&&e instanceof ManagerApiError&&[400,403,404,409].includes(e.status)&&!e.unknownWrite)mark("");if(e instanceof ManagerApiError&&(e.status===401||e.status===403)){setView(null);closeEdit();}setStatus(pendingRef.current?"保存结果尚未确认，请重新读取，不要重复登记。":intakeError(e));}}
  finally{writing.current=false;if(alive.current)setBusy(false);}
 };
 return <section aria-label="人员设备库存供水档案" className="r2DevicePanel"><h3>人员、设备、库存与供水</h3><p role="status">{status}</p><p>当前田块登记范围；不要求先建立生产季。资源声明不等于实际可用、预约或消耗。</p>
 <button type="button" className="customerButton" disabled={busy} onClick={()=>void read()}>刷新资源档案</button>
 {view&&<>{view.current&&<p>资源档案版本 {view.versions.length}；更正保留同一资源及既往版本。</p>}{view.versions.length>1&&<details><summary>资源版本记录</summary>{view.versions.map((v,i)=><p key={v.fact_id}>版本 {i+1} · {v.occurred_at??"时间未知"} · {v.correction_reason??"首次登记"}</p>)}</details>}{(view.current?.intent.resources??[]).map(r=>{const projection=view.implementation_inputs?.resources.find(v=>v.resource_id===r.resource_id);const snapshot=projection?.seed_evidence??projection?.fertilizer_evidence;return <article className="r2WorkSummary" key={r.resource_id}><h4>{r.name}</h4><p>适用范围：{r.field_refs.length} 个田块（共享声明，非分配）</p><p>{farmResourceNames[r.kind]}{r.kind==="STOCK"?" · "+(r.product_label??"")+" · "+valueText(r.quantity,r.unit?" "+r.unit:""):r.kind==="WATER"?" · "+valueText(r.flow_m3_per_h," m³/h"):""}</p>{projection?.declared_quantity&&<p>声明换算量：{projection.declared_quantity.quantity} {projection.declared_quantity.unit}</p>}<p>实际可用量：{projection?.actual_available_quantity?projection.actual_available_quantity.quantity+(projection.actual_available_quantity.unit==="kg"?" kg":" 粒")+"（经理确认的库存快照）":"未知"}。声明来源：{r.source_ref} · {r.source_date}</p>{snapshot&&<p>库存快照：{snapshot.source_ref} · {snapshot.version}（{snapshot.as_of} 至 {snapshot.valid_until}）；快照预留 {valueText(projection?.reserved_quantity?.quantity,projection?.reserved_quantity?.unit==="seed"?" 粒":" kg")}、已消耗 {valueText(projection?.actual_consumed_quantity?.quantity,projection?.actual_consumed_quantity?.unit==="seed"?" 粒":" kg")}。{!projection?.actual_available_quantity?"当前可用量待重新核对。":""}这些是库存系统记录，不代表本田实际作业用量或再次扣减。</p>}<button type="button" className="customerButton" disabled={busy||!!pending||editing} onClick={()=>openEdit(r)}>更正资源</button></article>;})}
 {!editing?<button type="button" className="customerButton" disabled={busy||!!pending} onClick={()=>openEdit(null)}>登记资源</button>:<section aria-label={editBase?.row?"更正资源声明":"新增资源声明"}>{staleEdit&&<p role="status">资源版本已变化，请取消编辑并重新核对当前登记。</p>}<label>资源类型<select aria-label="资源类型" value={kind} disabled={busy||!!editBase?.row} onChange={e=>{setKind(e.target.value as FarmResourceRow["kind"]);setDetail("");setQuantity("");setDraft({});}}>{Object.entries(farmResourceNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label>资源名称<input aria-label="资源名称" value={name} maxLength={300} disabled={busy} onChange={e=>setName(e.target.value)}/></label>
 {kind!=="PERSONNEL"&&<label>{kind==="STOCK"?"商品名称":kind==="EQUIPMENT"?"设备类型":"供水来源"}<input aria-label="资源具体说明" value={detail} maxLength={300} disabled={busy} onChange={e=>setDetail(e.target.value)}/></label>}
 {(kind==="STOCK"||kind==="WATER")&&<label>{kind==="STOCK"?"声明库存数量（未知可留空）":"声明流量 m³/h（未知可留空）"}<input aria-label="声明资源数量" type="number" min="0" max="1000000000" step="any" value={quantity} disabled={busy} onChange={e=>setQuantity(e.target.value)}/></label>}
 {kind==="STOCK"&&<><label>库存单位<select aria-label="库存单位" value={unit} disabled={busy} onChange={e=>{setUnit(e.target.value);setDraft(d=>({...d,package_quantity:"",package_unit:"",count_basis:""}));}}>{["kg","L","t","m3","count","bag"].map(u=><option key={u}>{u}</option>)}</select></label></>}
 <label>资料来源<input aria-label="资源资料来源" maxLength={300} value={source} disabled={busy} onChange={e=>{autoProvenance.current.source=false;setSource(e.target.value);}}/></label><label>资料或盘点日期<input aria-label="资源资料日期" type="date" value={date} disabled={busy} onChange={e=>{autoProvenance.current.date=false;setDate(e.target.value);}}/></label>
 <fieldset disabled={busy||checkingShare}><legend>资源适用田块</legend><p>一次登记，按所选田块引用同一资源。不表示每块田独占库存、已分配或已预约。</p>{fieldRefs.includes(field)&&<p>当前登记田块（已选）</p>}{fieldRefs.filter(f=>f!==field&&!shareChoices.some(c=>c.field_id===f)).length>0&&<p>已保留原登记的其他适用田块；核对共享范围后可调整。</p>}{landChoices.some(f=>f.field_id!==field)&&<button type="button" className="customerButton" onClick={()=>void checkShareScope()}>核对可共享田块</button>}{shareChoices.map(f=><label key={f.field_id}><input type="checkbox" aria-label={"共享至 "+f.name} checked={fieldRefs.includes(f.field_id)} disabled={!fieldRefs.includes(f.field_id)&&fieldRefs.length>=8} onChange={e=>setFieldRefs(old=>e.target.checked?[...old,f.field_id]:old.filter(x=>x!==f.field_id))}/>{f.name}</label>)}</fieldset>
 <p>{kind==="STOCK"?"有种子或肥料库存表格？展开下方补充资料直接导入。":"没有额外技术资料，可直接确认保存；实际可用性仍为未知。"}</p><details><summary>补充资源资料（可选）</summary><p>{kind==="STOCK"?"可导入已有库存表格，核对批次、标签及数量口径。没有原件可先登记商品。":kind==="WATER"?"有供水证明、额度或排班时再补充。":kind==="PERSONNEL"?"有技能或工作时间安排时再补充。":"有设备能力、状态或使用时段时再补充。"}</p><p>以下生产条件按实际资料填写，可留空；生产计划不要求先完成资源登记。</p>
 {kind==="PERSONNEL"&&<>{fieldSelect("personnel_kind","人员类别",[["UNKNOWN","未知"],["EMPLOYEE","雇员"],["CONTRACTOR","承包人员"],["OTHER","其他"]],"UNKNOWN")}{fieldInput("skills","技能（逗号分隔）")}</>}
 {kind==="EQUIPMENT"&&<>{fieldSelect("condition","设备声明状态",[["UNKNOWN","未知"],["READY","就绪"],["MAINTENANCE","维护"],["UNAVAILABLE","不可用"]],"UNKNOWN")}{fieldInput("capacity","设备能力数量","number")}{fieldInput("capacity_unit","设备能力单位（如 ha/h）")}</>}
 {kind==="STOCK"&&<>{fieldInput("counted_on","实际盘点日期（默认资料日期）","date")}{fieldSelect("product_kind","库存商品类别",[["","未知"],["SEED","种子"],["FERTILIZER","肥料"],["OTHER","其他"]])}{fieldInput("lot_ref","批次号")}{fieldInput("location","存放位置")}{draft.product_kind==="SEED"&&<>{fieldInput("crop_code","作物代码（与生产季一致）")}{fieldInput("variety_name","品种名称")}</>}{!!draft.product_kind&&<>{fieldInput("label_version","商品标签版本")}{fieldInput("label_composition","商品标签成分")}{fieldInput("validity_from","库存有效开始日期","date")}{fieldInput("validity_until","库存有效结束日期","date")}</>}
 {draft.product_kind==="SEED"&&<fieldset disabled={busy}><legend>库存系统快照（可选）</legend>
 <p>导入库存系统的本批次表格（CSV 或原 JSON）。期初量扣除消耗，在库量已扣除消耗；两者均再扣未释放预留与其他不可用量。没有原记录时可略过。</p>
 <details><summary>导入字段说明</summary><p>source_ref 来源，version 版本，as_of 盘点日，valid_until 有效截止日（日期均为 YYYY-MM-DD），lot_ref 批次，crop_code 作物，variety_name 品种，label_version 标签版本。basis 为期初 OPENING 或在库 ON_HAND。unit 为粒 seed 或袋 bag，seeds_per_bag 按袋填每袋粒数，按粒填 null。quantity 数量、reserved 尚在预留、consumed 已消耗、unavailable 其他不可用均按同一单位填整数。缺凭据可不导入。CSV 按粒时每袋粒数留空。</p><a download="GEOX-种子库存字段.csv" href={"data:text/csv;charset=utf-8,"+encodeURIComponent("\uFEFF"+seedCsvHeaderV1+"\r\n")}>查看 CSV 字段模板</a></details>
 {editBase?.row?.seed_balance!=null&&<label><input type="checkbox" checked={draft.remove_balance==="yes"} onChange={e=>setDraft({...draft,remove_balance:e.target.checked?"yes":"",balance_file:"",confirm_balance:""})}/>撤销原快照，恢复未知</label>}
 {draft.remove_balance!=="yes"&&<><input aria-label="导入种子库存快照" type="file" accept=".csv,text/csv,.json,application/json" onChange={async e=>{
  const input=e.currentTarget,file=input.files?.[0];setDraft(d=>({...d,balance_file:"",confirm_balance:""}));
  if(!file)return;
  try{
   if(file.size>8192)throw Error();
   const text=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
   const b=/\.csv$/i.test(file.name)?seedCsvDraftV1(text):JSON.parse(text);
   if(!input.isConnected||input.files?.[0]!==file)return;
   if(!b?.source_ref||!b.version||!b.lot_ref||!["OPENING","ON_HAND"].includes(b.basis)||!["seed","bag"].includes(b.unit))throw Error();
   setDraft(d=>({...d,balance_file:JSON.stringify(b),confirm_balance:""}));
  }catch{setStatus("请核对种子库存导出格式、字段和大小（CSV 或 JSON，最多 8 KiB）。");}
 }}/>
 {draft.balance_file&&<><dl>{Object.entries(JSON.parse(draft.balance_file)).filter(([k])=>k!=="confirmed").map(([k,v])=><React.Fragment key={k}><dt>{({source_ref:"来源",version:"版本",as_of:"盘点日",valid_until:"有效截止日",lot_ref:"批次",crop_code:"作物",variety_name:"品种",label_version:"标签版本",basis:"数量口径",unit:"单位",seeds_per_bag:"每袋粒数",quantity:"总数量",reserved:"未释放预留",consumed:"已消耗",unavailable:"其他不可用"} as Record<string,string>)[k]??"未识别字段"}</dt><dd>{v==null?"不适用":String(v)}</dd></React.Fragment> )}</dl><button type="button" className="customerButton" disabled={busy} onClick={()=>adoptStockExport(draft.balance_file,true)}>采用表中已有批次资料</button><label><input type="checkbox" checked={draft.confirm_balance==="yes"} onChange={e=>setDraft({...draft,confirm_balance:e.target.checked?"yes":""})}/>已核实来源、批次、数量口径及有效期</label></>}</>}
 </fieldset>}
 {draft.product_kind==="FERTILIZER"&&<fieldset disabled={busy}><legend>肥料库存系统快照（可选）</legend>
  <p>导入现有库存系统的同商品、批次和标签版本的一条在库千克记录（CSV 或原 JSON）。已扣除的消耗不重复扣；另扣未释放预留及其他不可用量。没有库存系统凭据可不导入，保留实际可用量未知。</p>
  <details><summary>肥料快照字段说明</summary><p>来源、版本、盘点日、有效截止日、批次、商品、标签版本、数量口径 ON_HAND、单位 kg，以及在库量、未释放预留、已消耗和其他不可用量（整数千克）。只整理原系统已有导出字段，不自行编造快照。</p><a download="GEOX-肥料库存字段.csv" href={"data:text/csv;charset=utf-8,"+encodeURIComponent("\uFEFF"+fertilizerCsvHeaderV1+"\r\n")}>查看 CSV 字段模板</a></details>
  {editBase?.row?.fertilizer_balance!=null&&<label><input type="checkbox" checked={draft.remove_fert==="yes"} onChange={e=>setDraft({...draft,remove_fert:e.target.checked?"yes":"",fert_file:"",confirm_fert:""})}/>撤销肥料快照，恢复未知</label>}
  {draft.remove_fert!=="yes"&&<><input aria-label="导入肥料库存快照" type="file" accept=".csv,text/csv,.json,application/json" onChange={async e=>{
   const input=e.currentTarget,file=input.files?.[0];setDraft(d=>({...d,fert_file:"",confirm_fert:""}));
   if(!file)return;
   try{
    if(file.size>8192)throw Error();
    const text=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
    const b=/\.csv$/i.test(file.name)?fertilizerCsvDraftV1(text):JSON.parse(text);
    if(!input.isConnected||input.files?.[0]!==file)return;
    if(!b?.source_ref||!b.version||!b.lot_ref||b.basis!=="ON_HAND"||b.unit!=="kg")throw Error();
    setDraft(d=>({...d,fert_file:JSON.stringify(b),confirm_fert:""}));
   }catch{setStatus("请核对肥料库存导出格式、字段和大小（CSV 或 JSON，最多 8 KiB）。");}
  }}/>
  {draft.fert_file&&<><dl>{Object.entries(JSON.parse(draft.fert_file)).filter(([k])=>k!=="confirmed").map(([k,v])=><React.Fragment key={k}><dt>{({source_ref:"来源",version:"版本",as_of:"盘点日",valid_until:"有效截止日",lot_ref:"批次",product_label:"商品",label_version:"标签版本",basis:"数量口径",unit:"单位",quantity:"在库量",reserved:"未释放预留",consumed:"已消耗",unavailable:"其他不可用"} as Record<string,string>)[k]??"未识别字段"}</dt><dd>{String(v)}</dd></React.Fragment> )}</dl><button type="button" className="customerButton" disabled={busy} onClick={()=>adoptStockExport(draft.fert_file,false)}>采用表中已有批次资料</button><label><input type="checkbox" checked={draft.confirm_fert==="yes"} onChange={e=>setDraft({...draft,confirm_fert:e.target.checked?"yes":""})}/>已核实肥料快照来源、批次、数量口径及有效期</label></>}</>}
  </fieldset>}
  {unit==="bag"&&!!draft.product_kind&&<>{fieldInput("package_quantity","每包实际数量","number")}{fieldSelect("package_unit","每包数量单位",[["","未知"],["kg","千克"],["L","升"],...(draft.product_kind==="SEED"?[["seed","粒"] as [string,string]]:[])])}</>}
 {unit==="count"&&!!draft.product_kind&&fieldSelect("count_basis","计数依据",[["","未知"],["ITEM","件"],...(draft.product_kind==="SEED"?[["SEED","种子粒数"] as [string,string]]:[])])}
 {draft.product_kind==="FERTILIZER"&&<>{fieldInput("n","标签 N 质量百分比","number")}{fieldInput("p2o5","标签 P₂O₅ 质量百分比","number")}{fieldInput("k2o","标签 K₂O 质量百分比","number")}</>}</>}
 {kind==="WATER"&&<>{fieldInput("quota","声明供水额度 m³","number")}{fieldInput("quota_start","额度起始日期","date")}{fieldInput("quota_end","额度结束日期","date")}{fieldInput("permit_ref","供水许可或证明编号")}{fieldInput("validity_from","供水有效开始日期","date")}{fieldInput("validity_until","供水有效结束日期","date")}{fieldInput("efficiency","声明灌溉效率（0至1）","number")}</>}
 {(kind==="PERSONNEL"||kind==="EQUIPMENT"||kind==="STOCK"&&!!draft.product_kind)&&<fieldset><legend>适用生产措施（按实际资料选择）</legend>{[["SOWING","播种"],["BASE_FERTILIZATION","基肥"],["TOP_DRESSING","追肥"],["IRRIGATION","灌溉"]].map(([k,l])=><label key={k}><input type="checkbox" checked={draft["measure_"+k]==="1"} disabled={busy} onChange={e=>option("measure_"+k,e.target.checked?"1":"")}/>{l}</label>)}</fieldset>}
 {kind!=="STOCK"&&<fieldset><legend>可用时间及已有安排（当地时间）</legend>
 {Array.from({length:Number(draft.availability_rows??1)},(_,i)=><div key={"a"+i}>{fieldInput(farmTimeKey("available_start",i),"可用性开始时间"+(i?" "+(i+1):""),"datetime-local")}{fieldInput(farmTimeKey("available_end",i),"可用性结束时间"+(i?" "+(i+1):""),"datetime-local")}{fieldSelect(farmTimeKey("availability_status",i),"时间可用性"+(i?" "+(i+1):""),[["UNKNOWN","未知"],["AVAILABLE","声明可用"],["UNAVAILABLE","声明不可用"]],"UNKNOWN")}<button type="button" className="customerButton" disabled={busy} onClick={()=>setDraft(d=>({...d,[farmTimeKey("available_start",i)]:"",[farmTimeKey("available_end",i)]:"",[farmTimeKey("availability_status",i)]:"UNKNOWN"}))}>清除该可用时段</button></div>)}
 <button type="button" className="customerButton" disabled={busy||Number(draft.availability_rows??1)>=24} onClick={()=>option("availability_rows",String(Number(draft.availability_rows??1)+1))}>增加可用时段</button>
 {Array.from({length:Number(draft.commitment_rows??1)},(_,i)=><div key={"c"+i}>{fieldInput(farmTimeKey("commitment_start",i),"已有承诺开始时间"+(i?" "+(i+1):""),"datetime-local")}{fieldInput(farmTimeKey("commitment_end",i),"已有承诺结束时间"+(i?" "+(i+1):""),"datetime-local")}{fieldSelect(farmTimeKey("commitment_kind",i),"已有承诺类别"+(i?" "+(i+1):""),[["WORK","工作"],["MAINTENANCE","维护"],["SHARED_USE","共享使用"]],"WORK")}{fieldInput(farmTimeKey("commitment_source",i),"已有承诺资料来源"+(i?" "+(i+1):""))}<button type="button" className="customerButton" disabled={busy} onClick={()=>setDraft(d=>({...d,[farmTimeKey("commitment_start",i)]:"",[farmTimeKey("commitment_end",i)]:"",[farmTimeKey("commitment_source",i)]:""}))}>清除该承诺时段</button></div>)}
 <button type="button" className="customerButton" disabled={busy||Number(draft.commitment_rows??1)>=24} onClick={()=>option("commitment_rows",String(Number(draft.commitment_rows??1)+1))}>增加承诺时段</button></fieldset>}
 </details>
 <p>保存前核对当前记录；服务端独立校验登记权限。未知数量不填写，不自动建立人员执行身份或设备连接。</p>{editBase?.row&&<><label>本次资源更正原因<input aria-label="本次资源更正原因" maxLength={300} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}/></label><p>保存后，引用此档案的同一生产计划将重新读取并比较资源；不覆盖原工作或自动批准执行。</p></>}<button type="button" className="customerButton" disabled={busy||checkingShare||!fieldRefs.length||!!pending||staleEdit||!editBase||!name.trim()||!source.trim()||!date||kind==="STOCK"&&!detail.trim()||!!editBase?.row&&!reason.trim()} onClick={()=>void save()}>确认保存资源</button><button type="button" className="customerButton" disabled={busy||!!pending} onClick={closeEdit}>取消登记</button></section>}</>}
 </section>;
}

// A field-keyed read-only view: never infer resource permission from geometry.
function FieldDeviceReadView({field,transport}:{field:string;transport:ManagerTransport}){
 const [state,setState]=React.useState<{status:string;data?:FieldResources}>({status:"尚未读取设备档案"});
 const [request,setRequest]=React.useState(1);
 const refresh=React.useCallback(()=>{setState({status:"正在核对设备档案"});setRequest(n=>n+1);},[]);
 React.useEffect(()=>{
  if(!request)return;
  let alive=true,serial=0,timer:ReturnType<typeof setTimeout>|undefined;
  const read=async()=>{
   const g=++serial;if(timer!==undefined)clearTimeout(timer);
   setState({status:"正在核对设备档案"});
   try{
    const x=await managerApi(transport).resources(field);
    const validTs=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0&&v<=8640000000000000;
    if(x.field_id!==field||x.action_authority!==false||x.personnel!==null||x.water_resources!==null||!Array.isArray(x.devices)||x.devices.length>200||new Set(x.devices.map(d=>d.device_id)).size!==x.devices.length||x.devices.some(d=>!id(d.device_id)||typeof d.display_name!=="string"||!(d.device_mode===null||typeof d.device_mode==="string")||!validTs(d.bound_ts_ms)||d.source!=="CURRENT_DEVICE_BINDING_PROJECTION"||d.availability!==null||d.installation!==null||!(d.capabilities===null&&d.capability_updated_ts_ms===null||Array.isArray(d.capabilities)&&d.capabilities.every(c=>typeof c==="string")&&validTs(d.capability_updated_ts_ms))))throw Error("RESOURCE_RESPONSE_MISMATCH");
    const e=x.external_equipment;
    if(e&&(e.field_id!==field||e.provider!=="JOHN_DEERE_OPERATIONS_CENTER"||e.semantics!=="AUTHORIZED_DIRECTORY_ONLY"||e.action_authority!==false||!validTs(e.retrieved_at_ms)||!validTs(e.valid_until_ms)||e.retrieved_at_ms> Date.now()||e.valid_until_ms<=Date.now()||!/^[a-f0-9]{64}$/.test(e.source_version)||!Array.isArray(e.equipment)||e.equipment.length>200||new Set(e.equipment.map(r=>r.provider_equipment_id)).size!==e.equipment.length||e.equipment.some(r=>!/^\d{1,20}$/.test(r.provider_equipment_id)||typeof r.display_name!=="string"||!["Machine","Implement"].includes(r.category)||!(r.make===null||typeof r.make==="string")||!(r.model===null||typeof r.model==="string")||r.actual_available_quantity!==null||r.actual_available_windows!==null||r.action_authority!==false)))x.external_equipment=null;
    if(x.registered_device_discovery!==undefined)x.registered_device_discovery=checkedRegisteredDeviceDiscovery(x.registered_device_discovery,field,Date.now());
    if(alive&&g===serial&&document.visibilityState!=="hidden"){setState({status:"已读取设备档案",data:x});timer=setTimeout(()=>void read(),Math.max(0,Math.min(10000,(x.external_equipment?.valid_until_ms??(Date.now()+10000))-Date.now(),(x.registered_device_discovery?.connection_proposal?.valid_until_ms??(Date.now()+10000))-Date.now())));}
   }catch(e){if(alive&&g===serial)setState({status:e instanceof ManagerApiError&&e.status===403?"当前无设备档案读取权限":e instanceof ManagerApiError&&e.status===401?"登录已失效":"设备档案暂不可读取（含绑定歧义）"});}
  };
  const visibility=()=>{++serial;if(timer!==undefined)clearTimeout(timer);setState({status:"设备档案需重新核对"});if(document.visibilityState!=="hidden")void read();};
  document.addEventListener("visibilitychange",visibility);void read();
  return()=>{alive=false;++serial;if(timer!==undefined)clearTimeout(timer);document.removeEventListener("visibilitychange",visibility);};
 },[field,transport,request]);
 return <section aria-label="田块设备档案" className="r2DevicePanel">
  <div className="r2DeviceHeader"><h3>绑定设备</h3><button type="button" className="customerButton" onClick={refresh}>刷新设备档案</button></div>
  <p role="status">{state.data?state.data.devices.length?("已读取 "+state.data.devices.length+" 台设备，在线与可用状态未知。"):"授权范围内未返回当前绑定设备。":state.status}</p>
  <ManagerDeviceConnectionV1 key={field} field={field} transport={transport} onConnected={refresh} refreshVersion={request}/>
  <ManagerLocalObservationV1 key={field+":"+request} field={field} transport={transport}/><details><summary>读取范围与限制</summary><p>仅读取当前田块获准查看的唯一绑定设备，不代表设备在线或可用。不提供安装位置或控制权。切换田块或重新读取时清除旧清单。</p></details>{state.data&&<>{state.data.devices.map(d=><article className="r2WorkSummary" key={d.device_id} aria-label="已绑定设备"><h4>{d.display_name||d.device_id}</h4><dl><dt>设备标识</dt><dd>{d.device_id}</dd><dt>类型</dt><dd>{d.device_mode??"未知"}</dd><dt>设备能力记录</dt><dd>{d.capabilities===null?"未返回设备能力记录":d.capabilities.join("、")||"未登记能力"}</dd><dt>绑定时间</dt><dd>{new Date(d.bound_ts_ms).toISOString()}</dd><dt>能力更新时间</dt><dd>{d.capability_updated_ts_ms===null?"未知":new Date(d.capability_updated_ts_ms).toISOString()}</dd></dl><p>来源：当前设备绑定记录；安装及实际可用性未知。</p></article>)}
  {state.data.registered_device_discovery!==undefined&&<section aria-label="已登记设备来源核对"><h4>已登记设备来源核对（测试只读）</h4>{state.data.registered_device_discovery?<><p>仅核对独立来源证实的身份与现有设备能力；不代表设备可用、连接授权或执行权限。</p>{state.data.registered_device_discovery.status==='SOURCE_UNAVAILABLE'&&<p>当前没有可核对的独立授权来源。</p>}{state.data.registered_device_discovery.connection_proposal&&state.data.registered_device_discovery.connection_proposal.valid_until_ms>Date.now()&&state.data.registered_device_discovery.connection_proposal.devices.map(d=><p key={d.device_id}>{d.display_name} · {d.status==='ALREADY_CONNECTED_READ_ONLY'?'已绑定（仅读）':'可核对（尚未绑定）'}</p>)}{state.data.registered_device_discovery.issues.map((d,i)=><p key={i}>{d.display_name} · {({FIELD_OR_IDENTITY_UNRESOLVED:'缺少独立田块或设备身份对应',IDENTITY_OR_ROLE_CONFLICT:'身份或角色冲突',NATIVE_REGISTRATION_OR_SKILL_UNRESOLVED:'现有登记或能力未核实',UNIT_OR_CAPABILITY_CONFLICT:'单位或能力冲突'})[d.reason]}，不进行连接。</p>)}</>:<p>来源核对已失效或暂不可读取。</p>}</section>}
  {state.data.external_equipment&&state.data.external_equipment.valid_until_ms>Date.now()&&<section aria-label="已授权第三方设备目录"><h4>第三方设备目录</h4><p>John Deere · 仅获准关联本田的目录身份；实际可用量、时段、预约和执行均未知。</p><p>资料时间：{new Date(state.data.external_equipment.retrieved_at_ms).toISOString()}；授权有效至 {new Date(state.data.external_equipment.valid_until_ms).toISOString()}。</p>{state.data.external_equipment.equipment.map(e=><article key={e.provider_equipment_id} className="r2WorkSummary"><strong>{e.display_name}</strong><p>{e.category==="Machine"?"农机":"农具"} · {e.make??"厂家未知"} · {e.model??"型号未知"}</p><p>待经理核对实际设备能力及可用窗口，再在资源登记中确认生产条件。</p></article>)}</section>}</>}</section>;
}
function checkedSatellite(field:string,boundary:Boundary|null,recorded:RetainedPublicContext|null){
 if(!boundary?.geometry||boundary.field_id!==field||recorded?.field_id!==field||recorded.action_authority!==false)return null;
 const derived=boundary?.derived_boundary_area;
 const boundaryArea=derived&&derived.semantics==='BOUNDARY_DERIVED_ESTIMATE_ONLY'&&derived.geometry_updated_ts_ms===boundary?.geometry_updated_ts_ms&&Number.isFinite(derived.area_ha)&&derived.area_ha>0?derived:null;
 const s2Ref=recorded?.retained_s2_reference;
 const satellite=s2Ref?.source==="CDSE_SENTINEL_2_L2A"&&s2Ref.scope?.field_id===field&&s2Ref.action_authority===false&&s2Ref.test_only===true&&s2Ref.field_measurement===false&&s2Ref.scientific_qualification==="NOT_ESTABLISHED"&&s2Ref.geometry_sha256===boundaryArea?.geometry_sha256&&s2Ref.boundary_version===String(boundary?.geometry_updated_ts_ms)&&Date.parse(s2Ref.valid_until)>Date.now()&&Array.isArray(s2Ref.rows)&&(s2Ref.rows.length>0||!!s2Ref.sync)&&s2Ref.rows.length<=12&&(!s2Ref.sync||s2Ref.sync.schedule_verified===false&&Date.parse(s2Ref.sync.display_valid_until)>Date.now())?s2Ref:null;
 return satellite;
}
function satelliteStatus(sync:RetainedS2Reference["sync"]){
 return sync?({UPDATED:'已取得新场景',NO_NEW_SCENES:'本次检查无新场景',MORE_NEW_SCENES:'本次已处理部分场景，仍有待处理',RATE_LIMITED:'来源限流',SOURCE_OR_STORAGE_FAILURE:'来源或存储异常',NOT_RUN:'尚无完成检查'} as Record<string,string>)[sync.last_status]??'来源请求异常':'自动结果未连接或当前不可读取';
}
function SatelliteConnection({field,transport,onOpen}:{field:string;transport:ManagerTransport;onOpen:()=>void}){
 const [summary,setSummary]=React.useState("正在读取…");
 const [refresh,setRefresh]=React.useState(0);
 React.useEffect(()=>{
  let generation=0,timer:number|undefined;
  const read=async()=>{
   const ticket=++generation;
   window.clearTimeout(timer);
   setSummary("正在读取…");
   if(document.hidden)return;
   try{
    const api=managerApi(transport);
    const [boundary,recorded]=await Promise.all([api.boundary(field),api.recordedContext(field)]);
    if(ticket!==generation)return;
    const data=checkedSatellite(field,boundary,recorded);
    if(!data){setSummary("暂无可展示的当前田块影像");return;}
    const valid=[...data.rows].reverse().find(r=>r.status==="SCENE_REFERENCE_AVAILABLE");
    const sync=data.sync;
    const until=Math.min(Date.parse(data.valid_until),sync?Date.parse(sync.display_valid_until):Infinity);
    setSummary((data.rows.length?"历史影像可读":"尚无已记录场景")+" · "+satelliteStatus(sync)+"。最近检查："+(sync?.last_checked_at??"未知")+"。最近有效影像："+(valid?.sensing_time_utc??"暂无")+"。持续自动同步尚未验证。");
    timer=window.setTimeout(()=>setSummary("展示期限已到，请刷新"),Math.min(2147483647,Math.max(0,until-Date.now())));
   }catch(e){if(ticket===generation)setSummary(e instanceof ManagerApiError&&e.status===403?"当前无读取权限":e instanceof ManagerApiError&&e.status===401?"登录已失效":"暂不可读取，请刷新");}
  };
  document.addEventListener("visibilitychange",read);void read();
  return()=>{++generation;window.clearTimeout(timer);document.removeEventListener("visibilitychange",read);};
 },[field,transport,refresh]);
 return <section aria-label="卫星数据连接"><strong>Sentinel-2 卫星影像</strong><p role="status">{summary}</p>
 <button type="button" className="customerButton" onClick={onOpen}>查看田块监测</button>
 <button type="button" className="customerButton" onClick={()=>setRefresh(n=>n+1)}>刷新卫星状态</button>
 <details><summary>影像来源与时间</summary>Copernicus Data Space · 仅查询已留存资料。时间为协调世界时，检查时间不代表成功下载，最近成功下载时间未知。无设备控制权限。</details></section>;
}
function SatelliteFieldReference({data,geometry}:{data:RetainedS2Reference;geometry:Geometry}){
 const [selected,setSelected]=React.useState("");
 const row=data.rows.find(r=>r.scene_id===selected)??[...data.rows].reverse().find(r=>r.status==="SCENE_REFERENCE_AVAILABLE")??data.rows[data.rows.length-1];
 const canvas=React.useRef<HTMLCanvasElement>(null),[drawn,setDrawn]=React.useState("");
 const imageKey=row?.rgb_sha256??"";
 const sync=data.sync;
 const latestValid=[...data.rows].reverse().find(r=>r.status==='SCENE_REFERENCE_AVAILABLE');
 const syncLabel=satelliteStatus(sync);
 React.useEffect(()=>{
  let active=true;setDrawn("");const el=canvas.current;
  if(!el||!row?.rgb_base64||!imageKey)return;
  const ctx=el.getContext("2d");if(!ctx)return;ctx.clearRect(0,0,el.width,el.height);
  void (async()=>{let bitmap:ImageBitmap|undefined;try{
   const bytes=Uint8Array.from(atob(row.rgb_base64!),c=>c.charCodeAt(0));
   bitmap=await createImageBitmap(new Blob([bytes],{type:"image/png"}));
   if(!active||bitmap.width!==data.grid.width||bitmap.height!==data.grid.height)return;
   const scale=Math.max(1,Math.floor(320/Math.max(bitmap.width,bitmap.height)));
   el.width=bitmap.width*scale;el.height=bitmap.height*scale;ctx.imageSmoothingEnabled=false;ctx.drawImage(bitmap,0,0,el.width,el.height);
   const [west,south,east,north]=data.grid.bbox;
   ctx.beginPath();geometry.coordinates[0].forEach(([lon,lat],i)=>{const x=(lon-west)/(east-west)*el.width,y=(north-lat)/(north-south)*el.height;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});ctx.closePath();ctx.lineWidth=3;ctx.strokeStyle="#111";ctx.stroke();ctx.lineWidth=1;ctx.strokeStyle="#fff";ctx.stroke();setDrawn(imageKey);
  }catch{if(active)setDrawn("");}finally{bitmap?.close();}})();
  return()=>{active=false;ctx.clearRect(0,0,el.width,el.height);};
 },[imageKey,row?.rgb_base64,data.grid.width,data.grid.height,data.grid.bbox.join(","),geometry]);
 return <section aria-label="Sentinel-2 历史卫星参考"><h3>Sentinel-2 历史卫星参考</h3><div className="gxObservation">最近有效影像 · {latestValid?.sensing_time_utc.slice(0,10)??"暂无"}　{syncLabel}</div><details><summary>同步状态与来源</summary><p>Copernicus Data Space · L2A · 原始观测日期（UTC），非实时监测或科学诊断。有效覆盖率针对本田边界，不等于瓦片无云率。</p><p>同步状态：{syncLabel}。最近完成目录检查：{sync?.last_checked_at??"未知"}；下次允许检查时间：{sync?.next_due_at??"未知"}（不代表已配置调度）。持续自动同步：尚未验证。</p><p>最近有效影像：{latestValid?.sensing_time_utc??"无有效观测"}；最新已展示场景采集时间：{data.rows.at(-1)?.sensing_time_utc??"未知"}。采集日期不等于同步时间。</p>{sync&&<p>已记录 {sync.history_count} 个场景，自动增量 {sync.incremental_count} 个；当前展示 {data.rows.length} 个（保留原历史地图及最近增量）。</p>}<p>有效日期 {data.rows.filter(r=>r.status==="SCENE_REFERENCE_AVAILABLE").length} / 已核对日期 {data.rows.length}</p></details>{data.rows.length===0?<p>当前没有可展示的观测场景。检查状态不代表取得有效影像。</p>:<><label>卫星观测日期<select aria-label="卫星观测日期" value={row?.scene_id??""} onChange={e=>setSelected(e.target.value)}>{data.rows.map(r=><option key={r.scene_id} value={r.scene_id}>{r.sensing_time_utc.slice(0,10)} · {r.status==="SCENE_REFERENCE_AVAILABLE"?"有效地图":"无有效观测"}</option>)}</select></label><details><summary>历史 NDVI 与有效覆盖率</summary><table><thead><tr><th>采集时间（UTC）</th><th>NDVI</th><th>有效覆盖率</th></tr></thead><tbody>{data.rows.map(r=><tr key={r.scene_id}><td>{r.sensing_time_utc}</td><td>{r.ndvi===null?"无有效观测":r.ndvi.toFixed(4)}</td><td>{r.valid_coverage===null?"未知":(r.valid_coverage*100).toFixed(1)+"%"}</td></tr>)}</tbody></table></details>{row&&<><p>观测日期：{row.sensing_time_utc.slice(0,10)}</p><p>NDVI：{row.ndvi===null?"无有效观测":row.ndvi.toFixed(4)}；有效覆盖率：{row.valid_coverage===null?"未知":(row.valid_coverage*100).toFixed(1)+"%"}{row.geometry_pixels!==null?"（"+row.valid_pixels+"/"+row.geometry_pixels+" 像元）":""}</p>{row.rgb_base64?<><canvas key={imageKey} ref={canvas} aria-label="Sentinel-2 RGB 田块地图" style={{maxWidth:"100%",display:"block",background:"#e3e5e7"}}/>{drawn===imageKey?<p role="status">原始 RGB 地图已解码，白线为同一 WGS84 边界。</p>:<p>地图正在解码或暂不可读取。</p>}<p>{data.grid.width} × {data.grid.height} 像元，约 10 m 网格；透明区域不代表作物缺失。</p></>:<p>该日期无可显示的有效地图，不用其他日期替代。</p>}<details><summary>原始来源与范围</summary><p>采集时间：{row.sensing_time_utc}</p><p>产品：{row.scene_id}</p><p>统计 SHA256：{row.statistics_sha256}</p><p>RGB SHA256：{row.rgb_sha256??"无"}</p><p>边界版本：{data.boundary_version}</p></details></>}</>}<p>不据此推断作物生育期、土壤水分、产量或执行建议。</p></section>;
}
// Session-only display preference: no coordinates, field IDs or credentials
// are stored. A new session defaults to the authorized street map.
function useOutlinePreference(surface:"farm"|"field"){
 const key="geox-manager-map-outline-only:"+surface;
 const [onlyOutline,setOnlyOutline]=React.useState(()=>{try{return sessionStorage.getItem(key)==="1";}catch{return false;}});
 const choose=(v:boolean)=>{setOnlyOutline(v);try{sessionStorage.setItem(key,v?"1":"0");}catch{/* Current view still works without session storage. */}};
 return [onlyOutline,choose] as const;
}
function FarmOutline({fields,transport,open}:{fields:ManagedField[];transport:ManagerTransport;open:(id:string)=>void}){
 type Shape={land:ManagedField;ring:number[][];version:number};
 const [shapes,setShapes]=React.useState<Shape[]>([]);
 const [status,setStatus]=React.useState("正在读取田块边界…");
 const [mapped,setMapped]=React.useState<{geometry:BasemapGeometryV1;shapes:Shape[]}|null>(null),[mapLoading,setMapLoading]=React.useState(false),[mapNotice,setMapNotice]=React.useState("");
 const mapAttempt=React.useRef(0);
 const [onlyOutline,setOnlyOutline]=useOutlinePreference("farm");
 // Default public street map only after a fresh authorized directory and
 // native boundary read. The outline alone cannot authorize a tile read.
 const readShapes=React.useCallback(async(lands:ManagedField[],limited=lands.length>20)=>{
  const next:Shape[]=[];let missing=0,denied=0,failed=0;
  for(const land of lands.slice(0,20)){
   try{
    const b=await managerApi(transport).boundary(land.field_id);
    if(b.field_id!==land.field_id||b.field_updated_ts_ms!==land.field_updated_ts_ms)throw Error("范围或版本不符");
    if(!b.geometry){missing++;continue;}
    if(b.geometry_updated_ts_ms===null)throw Error("边界版本缺失");
    next.push({land,ring:parsePolygon(JSON.stringify(b.geometry)).coordinates[0],version:b.geometry_updated_ts_ms});
   }catch(e){
    if(e instanceof ManagerApiError&&e.status===401)throw e;
    if(e instanceof ManagerApiError&&e.status===403)denied++;else failed++;
   }
  }
  return {shapes:next,status:[next.length+" 块已显示",missing?"未登记 "+missing+" 块":"",denied?"无权限 "+denied+" 块":"",failed?"暂不可读 "+failed+" 块":"",limited?"仅核对前 20 块":""].filter(Boolean).join(" · "),denied,failed};
 },[transport]);
 React.useEffect(()=>{
  let live=true;
  ++mapAttempt.current;setMapped(null);setMapLoading(false);setMapNotice("");setShapes([]);setStatus("正在读取田块边界…");
  if(!onlyOutline&&document.visibilityState!=="hidden")void openMap();
  else void currentShapes().then(x=>{if(live){setShapes(x.shapes);setStatus(x.status);}}).catch(()=>{if(live){setShapes([]);setStatus("田块读取权限未确认。");}});
  return()=>{live=false;++mapAttempt.current;};
 },[fields,readShapes,onlyOutline]);
 const sameShapes=(a:Shape[],b:Shape[])=>JSON.stringify(a.map(x=>[x.land.field_id,x.land.field_updated_ts_ms,x.version,x.ring]))===JSON.stringify(b.map(x=>[x.land.field_id,x.land.field_updated_ts_ms,x.version,x.ring]));
 const currentShapes=()=>managerApi(transport).lands().then(({fields:granted})=>{if(!Array.isArray(granted)||granted.some(f=>!id(f.field_id))||new Set(granted.map(f=>f.field_id)).size!==granted.length)throw Error("土地清单不符");const visible=new Set(fields.slice(0,20).map(x=>x.field_id));return readShapes(granted.filter(x=>visible.has(x.field_id)),fields.length>20);});
 const openMap=async()=>{
  const ticket=++mapAttempt.current;setMapLoading(true);setMapNotice("");
  try{
   const x=await currentShapes();
   if(ticket!==mapAttempt.current||document.visibilityState==="hidden")return;
   setShapes(x.shapes);setStatus(x.status);
   if(x.denied||x.failed||!x.shapes.length){setMapNotice("当前边界或部分读取权限未确认，未打开地理底图。");return;}
   const geometry:BasemapGeometryV1=x.shapes.length===1?{type:"Polygon",coordinates:[x.shapes[0].ring]}:{type:"MultiPolygon",coordinates:x.shapes.map(s=>[s.ring])};
   setMapped({geometry,shapes:x.shapes});
  }catch{if(ticket===mapAttempt.current){setShapes([]);setMapNotice("当前田块授权未确认，未打开地理底图。");}}
  finally{if(ticket===mapAttempt.current)setMapLoading(false);}
 };
 React.useEffect(()=>{
  if(!mapped)return;
  let alive=true,busy=false;
  const close=()=>{++mapAttempt.current;setMapped(null);setMapLoading(false);setShapes([]);setMapNotice("地图已关闭，请重新核对授权及边界。");};
  const verify=async()=>{if(busy||!alive)return;busy=true;try{const x=await currentShapes();if(alive&&(x.denied||x.failed||!sameShapes(mapped.shapes,x.shapes)))close();}catch{if(alive)close();}finally{busy=false;}};
  const visibility=()=>{if(document.visibilityState==="hidden")close();};
  const timer=window.setInterval(()=>void verify(),30000);document.addEventListener("visibilitychange",visibility);
  return()=>{alive=false;window.clearInterval(timer);document.removeEventListener("visibilitychange",visibility);};
 },[mapped,fields,readShapes]);
 let west=Infinity,east=-Infinity,north=-Infinity,south=Infinity;
 for(const s of shapes)for(const [x,y] of s.ring){west=Math.min(x,west);east=Math.max(east,x);north=Math.max(y,north);south=Math.min(y,south)}
 const ratio=Math.cos((north+south)*Math.PI/360),scale=Math.min(530/Math.max((east-west)*ratio,1e-10),245/Math.max(north-south,1e-10));
 const mappedCurrent=mapped&&mapped.shapes.every(({land})=>fields.some(f=>f.field_id===land.field_id&&f.field_updated_ts_ms===land.field_updated_ts_ms))?mapped:null;
 const outline=shapes.length>0?<svg className="gxOutlineSvg" viewBox="0 0 600 300" aria-label="授权田块边界图" role="group">
 {shapes.map(({land,ring},i)=>{
  const points=ring.map(([x,y])=>[300+(x-(west+east)/2)*ratio*scale,150+((north+south)/2-y)*scale]);
  const x=points.map(p=>p[0]),y=points.map(p=>p[1]);
  return <g key={land.field_id} role="button" aria-label={"打开"+land.name+"的田块总览"} tabIndex={0} onClick={()=>open(land.field_id)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open(land.field_id)}}}>
  <title>{land.name}</title><polygon points={points.map(p=>p.join(",")).join(" ")} fill={["#66a275","#d6ac52","#529689","#9bb680"][i%4]} stroke="white" strokeWidth="3"/>
  <text x={(Math.min(...x)+Math.max(...x))/2} y={(Math.min(...y)+Math.max(...y))/2} textAnchor="middle" dominantBaseline="middle" fontWeight="bold" fontSize="16" stroke="white" strokeWidth="5" paintOrder="stroke" fill="#163e30">{shapes.length===1&&land.name.length<22?land.name:i+1}</text></g>
 })}</svg>:<p>可从下方目录直接进入田块。</p>;
 return <section className="gxCard gxMap" aria-label="田块分布"><h2>田块分布</h2>
 <div className="gxActionRow">{onlyOutline?<button type="button" className="customerButton" onClick={()=>setOnlyOutline(false)}>显示农场地图</button>:<><button type="button" className="customerButton" onClick={()=>{++mapAttempt.current;setMapped(null);setOnlyOutline(true);}}>仅显示农场边界</button>{!mapped&&!mapLoading&&<button type="button" className="customerButton" onClick={()=>void openMap()}>重新核对并显示地图</button>}</>}</div>
 <p>地理底图仅供位置参考；默认普通地图的公共瓦片服务会收到当前视图位置及浏览器来源，不发送田块编号、完整边界或 GEOX 凭据。可选择仅显示边界。</p>
 {mapNotice&&<p role="status">{mapNotice}</p>}
 {!onlyOutline&&mappedCurrent?<><ManagedFieldBasemapV1 geometry={mappedCurrent.geometry} fallback={<><p>登记边界示意（非地图底图）</p>{outline}</>}/><div className="gxActionRow">{mappedCurrent.shapes.map(({land})=><button key={land.field_id} type="button" className="customerButton" onClick={()=>open(land.field_id)}>打开{land.name}的田块总览</button>)}</div></>:outline}
 <p role="status">{status}{mapped?" · 已登记原生边界":" · 登记边界示意"}</p></section>
}
// Saved-boundary archive is read-only. A cached outline cannot authorize
// tile requests; require the currently granted directory and exact geometry.
function ArchiveBoundaryMap({field,boundary,transport,visible}:{field:string;boundary:Boundary;transport:ManagerTransport;visible:boolean}){
 const [onlyOutline,setOnlyOutline]=useOutlinePreference("field");
 const [admitted,setAdmitted]=React.useState<string|null>(null),[notice,setNotice]=React.useState("正在核对田块边界…"),[retry,setRetry]=React.useState(0);
 const geom=boundary.geometry,wireKey=JSON.stringify([field,boundary.field_updated_ts_ms,boundary.geometry_updated_ts_ms,geom,onlyOutline,visible,retry]);
 const current=admitted===wireKey;
 React.useEffect(()=>{
  let live=true,busy=false;setAdmitted(null);setNotice("正在核对田块边界…");
  if(!visible||!geom||boundary.geometry_updated_ts_ms===null)return;
  const verify=async()=>{
   if(busy||!live||document.visibilityState==="hidden")return;
   busy=true;
   try{
    const api=managerApi(transport),{fields}=await api.lands();
    if(!Array.isArray(fields)||fields.filter(x=>x.field_id===field&&x.field_updated_ts_ms===boundary.field_updated_ts_ms).length!==1)throw Error("BOUNDARY_DIRECTORY_CHANGED");
    const fresh=await api.boundary(field);
    if(fresh.field_id!==field||fresh.field_updated_ts_ms!==boundary.field_updated_ts_ms||fresh.geometry_updated_ts_ms!==boundary.geometry_updated_ts_ms||!fresh.geometry||JSON.stringify(parsePolygon(JSON.stringify(fresh.geometry)))!==JSON.stringify(parsePolygon(JSON.stringify(geom))))throw Error("BOUNDARY_CHANGED");
    if(live&&String(document.visibilityState)!=="hidden"){setAdmitted(wireKey);setNotice("");}
   }catch{if(live){setAdmitted(null);setNotice("当前田块边界或读取权限未确认，请重新读取田块档案。");}}
   finally{busy=false;}
  };
  const onVisibility=()=>{if(document.visibilityState==="hidden")setAdmitted(null);else void verify();};
  document.addEventListener("visibilitychange",onVisibility);void verify();
  const timer=window.setInterval(()=>void verify(),30000);
  return()=>{live=false;window.clearInterval(timer);document.removeEventListener("visibilitychange",onVisibility);};
 },[field,boundary,geom,transport,visible,retry,wireKey]);
 const outline=geom?<><p>原生边界轮廓（非地图底图或精确测绘）</p><FieldGisMap polygonGeoJson={geom} heatGeoJson={null} markers={[]} trajectorySegments={[]}/></>:null;
 return <><div className="gxActionRow"><button type="button" className="customerButton" onClick={()=>setOnlyOutline(!onlyOutline)}>{onlyOutline?"显示田块地图":"仅显示田块边界"}</button>{!current&&<button type="button" className="customerButton" onClick={()=>setRetry(v=>v+1)}>重新核对地图授权</button>}</div>
 <p>默认普通地图仅供位置参考；公共瓦片服务会收到当前视图位置及浏览器来源，不发送田块编号、完整边界或 GEOX 凭据。可选择仅显示边界。</p>
 {notice&&<p role="status">{notice}</p>}
 {visible&&current&&geom?(onlyOutline?outline:<ManagedFieldBasemapV1 key={field+":"+boundary.geometry_updated_ts_ms} geometry={geom} fallback={outline}/>):null}</>;
}
// Homepage uses the same exact per-field weather reader as the plan/field.
// No separate forecast provider, farm-wide weather estimate, or work authority.
function FarmWeatherOverview({fields,transport,open}:{fields:ManagedField[];transport:ManagerTransport;open:(field:string,entry?:FieldEntry)=>void}){
 const [rows,setRows]=React.useState<{land:ManagedField;boundary:Boundary|null;error?:string}[]|null>(null);
 const [refresh,setRefresh]=React.useState(0),[status,setStatus]=React.useState("");
 React.useEffect(()=>{
  let live=true,seq=0;
  const read=async()=>{
   const n=++seq;setRows(null);setStatus("");if(document.hidden)return;
   const current=()=>live&&n===seq&&!document.hidden;
   const wanted=new Set(fields.slice(0,20).map(x=>x.field_id));
   const inventory=async()=>{
    const {fields:granted}=await managerApi(transport).lands();
    if(!Array.isArray(granted)||granted.some(x=>!id(x.field_id))||new Set(granted.map(x=>x.field_id)).size!==granted.length)throw Error("授权田块清单不符");
    return granted.filter(x=>wanted.has(x.field_id));
   };
   try{
    const allowed=await inventory();const next:NonNullable<typeof rows>=[];
    for(const land of allowed){
     if(!current())return;
     try{
      const boundary=await managerApi(transport).boundary(land.field_id);
      if(boundary.field_id!==land.field_id||boundary.field_updated_ts_ms!==land.field_updated_ts_ms)throw Error("边界版本不符");
      next.push({land,boundary});
     }catch(e){
      if(e instanceof ManagerApiError&&e.status===401)throw e;
      next.push({land,boundary:null,error:e instanceof ManagerApiError&&e.status===403?"当前无边界读取权限。":"田块边界暂不可核对。"});
     }
    }
    const final=new Map((await inventory()).map(x=>[x.field_id,x]));
    if(!current())return;
    setRows(next.flatMap(row=>{
     const land=final.get(row.land.field_id);
     return !land?[]:land.field_updated_ts_ms!==row.land.field_updated_ts_ms?[{land,boundary:null,error:"田块版本已变化，请刷新。"}]:[{...row,land}];
    }));
    if(!final.size)setStatus("当前没有可核对的授权田块天气。");
    else if(final.size!==allowed.length||allowed.length!==wanted.size)setStatus("田块授权范围已变化，仅核对本次仍获准的资料。");
   }catch{if(current()){setRows([]);setStatus("授权田块暂不可核对，不显示旧天气。");}}
  };
  const visible=()=>void read();document.addEventListener("visibilitychange",visible);void read();
  return()=>{live=false;seq++;document.removeEventListener("visibilitychange",visible);};
 },[fields,transport,refresh]);
 return <section className="gxCard gxFarmWeatherOverview" aria-label="农场天气与待核对事项"><h2>天气与待核对事项</h2><p>逐田使用原已授权天气，不以其他田块或过期数据代替；天气缺失不阻断人工管理。</p>
 <button type="button" className="customerButton" onClick={()=>setRefresh(n=>n+1)}>重新核对农场天气</button>
 {!rows&&<p role="status">正在读取授权田块边界…</p>}{status&&<p role="status">{status}</p>}
 {fields.length>20&&<p>本次最多核对前20块授权田块，其余请进入单田核对。</p>}
 {rows?.map(({land,boundary,error})=><article key={land.field_id}>
 {error?<p>{land.name} · {error}</p>:<FieldWeatherReadView key={land.field_id+":"+(boundary?.geometry_updated_ts_ms??"unknown")} field={land.field_id} boundary={boundary} transport={transport} compactLabel={land.name}/>}
 <button type="button" className="customerButton" onClick={()=>open(land.field_id,{panel:"monitor"})}>查看{land.name}的田块监测</button> <button type="button" className="customerButton" onClick={()=>open(land.field_id,{panel:"plan"})}>查看{land.name}的原生产计划与依据</button></article>)}</section>;
}
function FarmSummary({fields,transport,open,view}:{fields:ManagedField[];transport:ManagerTransport;open:(field:string,entry?:FieldEntry)=>void;view:"fields"|"overview"}){
 const registered=fields.filter(l=>l.area_ha!=null&&Number.isFinite(l.area_ha)&&l.area_ha>=0);
 const area=registered.reduce((n,l)=>n+(l.area_ha??0),0);
 return <section aria-label={view==="overview"?"农场总览":"田块清单"} className="gxSummary">
 {view==="overview"&&<div className="gxStats">{[["登记面积合计",registered.length===fields.length&&fields.length?area.toLocaleString("zh-CN",{maximumFractionDigits:3})+" 公顷":"待核实"],["授权田块",fields.length+" 块"],["已登记面积",registered.length+" 块"],["面积待核实",(fields.length-registered.length)+" 块"]].map(([label,value],i)=><div key={label}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={["M3 9l9-5 9 5-9 5zM3 14l9 5 9-5","M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15","M4 21L16 9M6 19C-2 6 15 6 21 3Q22 22 6 19","M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2"][i]}/></svg><div>{label}<strong>{value}</strong></div></div>)}</div>}
 {view==="overview"&&!!fields.length&&<div className="gxSplit gxHomeWorkFirst"><section className="gxCard gxHomeWork" aria-label="农场今日工作与计划"><h2>农场运营状态</h2><p>先看已保存目标、系统当前运行与授权、待处理事项和已核实工作；未取得资料不等于零或已完成。</p><FarmPlanReadView mode="summary" lands={fields} transport={transport} onOpen={(fid,program,work,_focus,measureFact)=>open(fid,{panel:work?"work":"plan",program:program||undefined,...(!work&&measureFact?{measureFact}:{})})}/></section><FarmOutline fields={fields} transport={transport} open={open}/></div>}
 {view==="overview"&&!!fields.length&&<FarmWeatherOverview fields={fields} transport={transport} open={open}/>}
 <section className="gxCard" aria-label="田块目录"><h2>田块目录</h2>{!fields.length&&<p>当前没有获准读取的田块。</p>}
 {fields.map((land,i)=><div className="gxRow" key={land.field_id}><button type="button" className="gxName" onClick={()=>open(land.field_id)}><span>{i+1}</span>{land.name}</button><span>{valueText(land.area_ha," 公顷")}</span><button type="button" className="customerButton" onClick={()=>open(land.field_id,{panel:"plan"})}>生产季计划</button><button type="button" className="customerButton" onClick={()=>open(land.field_id,{panel:"work"})}>工作安排</button>{view==="fields"&&<><button type="button" className="customerButton" onClick={()=>open(land.field_id,{panel:"land"})}>边界与土地资料</button><button type="button" className="customerButton" onClick={()=>open(land.field_id,{panel:"data"})}>导入生产资料</button></>}</div>)}</section></section>
}
// Store only the last selected opaque field reference for this browser tab.
 // A preference is never a grant: resolve it against the freshly authorized directory.
export const MANAGER_LAST_FIELD_KEY_V1="geox-manager-last-authorized-field-v1";
function lastManagerFieldV1(){try{const f=sessionStorage.getItem(MANAGER_LAST_FIELD_KEY_V1);return f!==null&&id(f)?f:"";}catch{return "";}}
function rememberManagerFieldV1(f:string){try{if(id(f))sessionStorage.setItem(MANAGER_LAST_FIELD_KEY_V1,f);else sessionStorage.removeItem(MANAGER_LAST_FIELD_KEY_V1);}catch{/* navigation works without storage */}}
// A name is only a directory label, not the physical field identity or area.
 // Reuse the exact authorized workspace name instead of forcing a re-entry.
 function firstManagerFieldLabelV1(workspace:unknown):string{
  if(typeof workspace!=="string"||!workspace||workspace.trim()!==workspace||/[\x00-\x1f\x7f]/.test(workspace))return "";
  const name=workspace+" · 田块 1";
  return name.length<=256?name:"";
 }
function LandSelection({transport}:{transport:ManagerTransport}){
 const [retainedLands,setLands]=React.useState<ManagedField[]|null>(null),[field,setField]=React.useState(""),[error,setError]=React.useState(""),[workspaceName,setWorkspaceName]=React.useState("");
 const [directoryChecking,setDirectoryChecking]=React.useState(false);
 const selectField=(next:string)=>{if(next&& !lands?.some(x=>x.field_id===next))return;setField(next);rememberManagerFieldV1(next);};
 // Keep an unsaved workbench mounted and hidden during an authoritative directory
 // refresh, without allowing the prior land listing to be used for navigation.
 const lands=directoryChecking?null:retainedLands;
 const [farmView,setFarmView]=React.useState<"overview"|"fields"|"resources"|"annual">("overview");
 const [activeField,setActiveField]=React.useState(""),[inField,setInField]=React.useState(false);
 const guard=React.useRef<(discard:boolean)=>boolean>(()=>true);
 const exitState=React.useRef<()=>{blocked:boolean;retain:boolean;program:string|null}>(()=>({blocked:false,retain:false,program:null}));
 const rememberedProgram=React.useRef<{field:string;program:string}|null>(null);
 const [navigationBusy,setNavigationBusy]=React.useState(false);
 const [entry,setEntry]=React.useState<FieldEntry>({panel:"overview"});
 const [registrationField,setRegistrationField]=React.useState("");
 const [firstFieldReady,setFirstFieldReady]=React.useState("");
 const [extraName,setExtraName]=React.useState(""),[extraArea,setExtraArea]=React.useState("");
 const [firstNameDraft,setFirstName]=React.useState<string|null>(null),[firstArea,setFirstArea]=React.useState(""),[firstStatus,setFirstStatus]=React.useState(""),[firstBusy,setFirstBusy]=React.useState(false);
 // Distinguish an untouched suggestion from an explicit cleared/edited label.
 const firstNameSuggestion=lands?.length===0?firstManagerFieldLabelV1(workspaceName):"",firstName=firstNameDraft??firstNameSuggestion;
 const firstKey="geox-first-field-create-unconfirmed";const [firstPending,setFirstPending]=React.useState(()=>{try{return sessionStorage.getItem(firstKey)??"";}catch{return "";}});
 const firstWriting=React.useRef(false),firstReceipt=React.useRef(firstPending);
 const markFirst=(v:string)=>{firstReceipt.current=v;setFirstPending(v);try{if(v)sessionStorage.setItem(firstKey,v);else sessionStorage.removeItem(firstKey);}catch{/* Never replay automatically. */}};
 const alive=React.useRef(true);
 const clearWorkbench=()=>{guard.current=()=>true;exitState.current=()=>({blocked:false,retain:false,program:null});setNavigationBusy(false);setActiveField("");};
 const load=async(preferred="",retainField="")=>{
  setDirectoryChecking(true);if(!retainField)setLands(null);setRegistrationField("");setField("");setError("");setWorkspaceName("");
  try{
   const x=await managerApi(transport).lands();
   if(!Array.isArray(x.fields)||x.fields.some(f=>!id(f.field_id))||new Set(x.fields.map(f=>f.field_id)).size!==x.fields.length)throw Error("土地清单不符");
   if(!alive.current)return;
   setWorkspaceName(typeof x.workspace_name==="string"?x.workspace_name:"");
   setRegistrationField(typeof x.additional_registration_field_id==="string"&&id(x.additional_registration_field_id)?x.additional_registration_field_id:"");
   if(retainField&&!x.fields.some(f=>f.field_id===retainField))clearWorkbench();
   if(rememberedProgram.current&&!x.fields.some(f=>f.field_id===rememberedProgram.current?.field))rememberedProgram.current=null;
   setLands(x.fields);
   const remembered=preferred||lastManagerFieldV1();
   if(remembered&&x.fields.some(f=>f.field_id===remembered))setField(remembered);
   else{if(remembered)rememberManagerFieldV1("");if(x.fields.length===1)setField(x.fields[0].field_id);}
   const pending=firstReceipt.current,first=pending.startsWith("confirmed-first:");
   const match=/^(?:confirmed-first|confirmed):(.+)$/.exec(pending);
   const saved=match&&x.fields.find(f=>f.field_id===match[1]);
   if(saved){
    markFirst("");setField(saved.field_id);rememberManagerFieldV1(saved.field_id);
    if(first){setFirstFieldReady(saved.field_id);setFirstName(null);setFirstArea("");}
    setFirstStatus("田块已登记且独立读取权限已核验。");
   }
  }catch{if(alive.current){setLands(null);rememberedProgram.current=null;if(retainField)clearWorkbench();setError("土地清单暂不可读取，请重试。");}}
  finally{if(alive.current)setDirectoryChecking(false);}
 };
 React.useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;};},[]);
 const saveField=async(target="")=>{
  const extra=!!target,name=(extra?extraName:firstName).trim(),input=extra?extraArea:firstArea;
  if(firstWriting.current||firstPending||!lands||(!extra&&lands.length!==0)||(extra&&registrationField!==target)||!name)return;
  const area=input.trim()===""?null:Number(input);
  if(area!==null&&(!Number.isFinite(area)||area<=0||area>1000000))return;
  firstWriting.current=true;setFirstBusy(true);setFirstStatus("正在核对田块登记授权");
  let sent=false,receipt=false;try{
   const fresh=await managerApi(transport).lands();if(!alive.current)return;
   if(!Array.isArray(fresh.fields)||(!extra&&(fresh.fields.length!==0||firstNameDraft===null&&firstManagerFieldLabelV1(fresh.workspace_name)!==name))||(extra&&(fresh.additional_registration_field_id!==target||fresh.fields.some(f=>f.field_id===target)))){
    await load();if(alive.current)setFirstStatus("登记授权或目录已变化，请先核对，不会提交到其他田块。");return;
   }
   if(document.visibilityState==="hidden")return;markFirst("unknown");sent=true;
   const response=await transport("/api/v1/manager/fields",{method:"POST",cache:"no-store",redirect:"error",headers:{accept:"application/json","content-type":"application/json"},body:JSON.stringify({name,...(extra?{field_id:target}:{}),...(area===null?{}:{area_ha:area})})});
   let x:any;try{x=await response.json();}catch{throw Error("田块登记回执尚未确认");}
   if(!response.ok||x?.ok!==true){if([400,403,404,409].includes(response.status)){markFirst("");sent=false;}throw Error(response.status===403?"当前没有该田块的登记授权，请联系工作空间管理员。":"田块登记未获确认，请核对授权及录入内容。");}
   if(!id(x.field_id)||extra&&x.field_id!==target||!id(x.creation_fact_id)||x.field_access_grant_issued!==false)throw Error("田块登记回执范围不符");
   receipt=true;markFirst((extra?"confirmed:":"confirmed-first:")+x.field_id);
   const current=await managerApi(transport).lands();
   if(!Array.isArray(current.fields)||current.fields.some(f=>!id(f.field_id))||new Set(current.fields.map(f=>f.field_id)).size!==current.fields.length)throw Error("授权目录回读不符");
   if(alive.current)setRegistrationField(typeof current.additional_registration_field_id==="string"&&id(current.additional_registration_field_id)?current.additional_registration_field_id:"");
   const saved=current.fields.find(f=>f.field_id===x.field_id);
   if(!saved){if(alive.current){setLands(current.fields);setFirstStatus("田块登记已回执，尚未取得独立读取权限；请管理员核对，不重复登记。");}return;}
   if(alive.current){setLands(current.fields);setField(saved.field_id);rememberManagerFieldV1(saved.field_id);
    setFirstStatus(extra?"追加田块已登记并回读；边界修改仍需独立权限。":"田块已登记，独立读取权限已核验。");
    if(extra){setExtraName("");setExtraArea("");}else{setFirstName(null);setFirstArea("");setFirstFieldReady(saved.field_id);}}
   markFirst("");
  }catch(e){if(alive.current)setFirstStatus(receipt?"田块登记已回执，读取尚未确认；请重新核验目录。":sent?"登记结果尚未确认，请联系管理员核对，不要重复提交。":e instanceof Error?e.message:"暂不可登记");}
  finally{firstWriting.current=false;if(alive.current)setFirstBusy(false);}
 };
 const selectFarm=(view:typeof farmView)=>setFarmView(view);
 const enter=(next:string,requested?:FieldEntry)=>{if(!lands?.some(f=>f.field_id===next))return;if(activeField&&(next!==activeField||requested)&&!guard.current(next!==activeField||!!requested?.program))return;selectField(next);
  if(next!==activeField){
   const previous=rememberedProgram.current;
   const target=requested??{panel:"overview" as FieldPanel};
   // Reopen the previously selected saved plan through its normal authorized
   // reader after a clean workbench was unmounted. Never restore another field.
   setActiveField(next);setEntry(!target.program&&previous?.field===next?{...target,program:previous.program}:target);
   if(previous?.field!==next)rememberedProgram.current=null;
  }else if(requested)setEntry(requested);setInField(true);window.scrollTo(0,0);};
 const returnFarm=()=>{
  // Returning to the farm is not a field/plan change: preserve a local unsaved
  // draft without saving or asking the manager to discard it. If no draft is
  // retained, unmount the prior workbench and reset its guard as before.
  const state=exitState.current();
  if(activeField&&state.blocked){setError("请先完成当前操作，再返回农场。");return;}
  const preferred=activeField||field,retainField=activeField&&state.retain?activeField:"";
  if(activeField)rememberedProgram.current=state.program?{field:activeField,program:state.program}:null;
  if(!retainField)clearWorkbench();
  selectFarm("overview");setInField(false);window.scrollTo(0,0);void load(preferred,retainField);
 };
 return <div className="r2CustomerApp">{!inField&&<section className="r2FarmShell" aria-label="农场工作区"><header><h1 aria-label="农场工作区">{{overview:"农场总览",fields:"田块",resources:"资源资产",annual:"年度计划"}[farmView]}</h1>{farmView==="overview"&&<button type="button" className="customerButton" onClick={()=>selectFarm("fields")}>选择田块</button>}</header>
 <nav className="gxRail" aria-label="农场导航"><strong><svg viewBox="0 0 36 36" fill="currentColor" aria-hidden="true"><path d="M2 16Q3 3 17 2H34Q21 5 2 16M2 20Q16 10 34 7V13Q14 17 3 27ZM6 30Q17 20 34 17V23Q23 24 13 34ZM20 34Q26 28 34 27L34 34Z"/></svg>GEOX</strong><span>{workspaceName||"农场经理"} · 测试环境</span>{([["overview","农场总览"],["fields","田块"],["resources","资源资产"],["annual","年度计划"]] as const).map(([key,label])=><button type="button" key={key} className="customerButton" aria-pressed={farmView===key} onClick={()=>selectFarm(key)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={{overview:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",fields:"M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15",resources:"M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10",annual:"M4 5h16v16H4zM8 3v4M16 3v4M4 10h16M8 15l3 3 5-5"}[key]}/></svg>{label}</button>)}</nav>
 {(farmView==="resources"||farmView==="fields"&&(!lands||lands.length>0))&&<div className="customerFilterRow"><label>已授权土地<select aria-label="已授权土地" value={field} onChange={e=>selectField(e.target.value)} disabled={!lands}><option value="">请选择土地</option>{lands?.map(f=><option key={f.field_id} value={f.field_id}>{f.name}</option>)}</select></label>{farmView==="fields"&&<button type="button" className="customerButton" disabled={!field||!lands} onClick={()=>enter(field)}>打开所选田块</button>}<button type="button" className="customerButton" onClick={()=>{if(activeField&&!guard.current(true))return;clearWorkbench();void load();}}>重新核验土地清单</button>{error&&<p role="alert">{error}</p>}</div>}
 {!lands&&farmView!=="fields"&&farmView!=="resources"&&(error?<p role="alert">{error} <button type="button" className="customerButton" onClick={()=>void load()}>重试</button></p>:<p>正在读取授权田块…</p>)}
 {lands&&lands.length>0&&farmView==="overview"&&<section className="gxCard gxProductStart" aria-label="按产品开始工作"><h2>选择一个产品</h2><p>五个产品共享同一农场、田块及生产计划，资料无需重复录入。</p>{lands.length>1&&<label>本次管理的田块<select aria-label="本次管理的田块" value={field} onChange={e=>selectField(e.target.value)}><option value="">选择已授权田块</option>{lands.map(f=><option key={f.field_id} value={f.field_id}>{f.name}</option>)}</select></label>}<ManagerProductNavigation disabled={!field||navigationBusy||firstBusy||!!firstPending} onOpen={panel=>enter(field,{panel,autoOpenUnique:true})}/></section>}
 {lands&&(farmView==="overview"||farmView==="fields")&&<FarmSummary fields={lands} transport={transport} open={enter} view={farmView}/>} 
 {lands&&lands.length===0&&(farmView==="overview"||farmView==="fields")&&<section className="gxCard gxFirstFieldForm" aria-label="登记第一块田"><h2>登记第一块田</h2><p>{firstNameSuggestion?"根据当前授权农场名称提供一个应用内田块名称，可直接确认或修改。":"为田块取一个应用内名称。"}登记后需核对真实田块边界或导入测绘资料；名称不代表实际范围、面积或权属。</p><div className="gxFirstFieldInputs"><label>第一块田名称<input aria-label="第一块田名称" value={firstName} maxLength={256} disabled={firstBusy||!!firstPending} onChange={e=>setFirstName(e.target.value)}/></label><details><summary>已有文档面积（可选）</summary><label>登记面积（ha，可留空）<input aria-label="首次田块登记面积" type="number" min="0.000001" max="1000000" step="any" value={firstArea} disabled={firstBusy||!!firstPending} onChange={e=>setFirstArea(e.target.value)}/></label></details></div><div className="gxActionRow"><button type="button" className="customerButton gxPrimaryAction" disabled={firstBusy||!!firstPending||!firstName.trim()||firstArea.trim()!==""&&(!Number.isFinite(Number(firstArea))||Number(firstArea)<=0||Number(firstArea)>1000000)} onClick={()=>void saveField()}>确认登记第一块田</button><button type="button" className="customerButton" disabled={firstBusy} onClick={()=>void load()}>核验登记及访问权限</button></div>{firstPending&&<p>已有未核实登记回执，禁止重复提交。</p>}<details><summary>登记与权限说明</summary><p>首次登记须已有工作空间及预留田块；登记后独立核验访问权限。</p></details></section>}
 {lands&&lands.length>0&&registrationField&&(farmView==="overview"||farmView==="fields")&&
  <section className="gxCard gxFirstFieldForm" aria-label="登记获准的追加田块"><h2>登记获准的追加田块</h2>
   <p>此入口只登记当前已获单独批准的田块，不证明土地权属，也不授予修改边界、库存或科学资料的权限。</p>
   <div className="gxFirstFieldInputs"><label>追加田块名称<input maxLength={256} value={extraName} disabled={firstBusy||!!firstPending} onChange={e=>setExtraName(e.target.value)}/></label>
   <details><summary>已有文档面积（可选）</summary><label>追加田块登记面积（ha，可留空）<input type="number" min="0.000001" max="1000000" step="any" value={extraArea} disabled={firstBusy||!!firstPending} onChange={e=>setExtraArea(e.target.value)}/></label></details></div>
   <button type="button" className="customerButton gxPrimaryAction" disabled={firstBusy||!!firstPending||!extraName.trim()||extraArea.trim()!==""&&(!Number.isFinite(Number(extraArea))||Number(extraArea)<=0||Number(extraArea)>1000000)} onClick={()=>void saveField(registrationField)}>确认登记追加田块</button>
  </section>}
 {firstPending&&lands&&lands.length>0&&<p>上次登记尚未核实，先核对已授权土地，不要重复提交。 <button type="button" className="customerButton" disabled={firstBusy} onClick={()=>void load()}>核验登记及访问权限</button></p>}
 {firstStatus&&<p role="status">{firstStatus}</p>}
 {firstFieldReady&&!firstBusy&&!firstPending&&lands?.some(f=>f.field_id===firstFieldReady)&&(farmView==="overview"||farmView==="fields")&&
  <section className="gxCard" aria-label="首块田登记后的下一步"><h2>接下来，登记田块边界</h2>
   <p>可在原田块档案绘制或导入边界。保存后，已授权的天气和空间资料才能按这块田读取；没有边界也可以先安排人工巡田。</p>
   <button type="button" className="customerButton gxPrimaryAction" onClick={()=>enter(firstFieldReady,{panel:"land"})}>打开首块田边界</button>
  </section>}
 {farmView==="fields"&&<section><details><summary>田块管理说明</summary><p>已授权田块可查看地图及登记边界；有独立更新权限时可绘制或导入边界文件。首次登记须管理员预留，登记后独立核验访问权限，不重复登记已存在田块。</p></details></section>}
 {farmView==="resources"&&<section aria-label="农场资源资产"><h2>田块资源</h2>{field&&lands?.some(f=>f.field_id===field)&&<><FarmResourceRegister key={"shared:"+field} field={field} transport={transport} landChoices={lands}/><FieldDeviceReadView key={field} field={field} transport={transport}/></>}<section className="r2Connections" aria-label="连接与数据来源"><h3>连接与数据来源</h3>{field&&<SatelliteConnection key={field} field={field} transport={transport} onOpen={()=>{enter(field,{panel:"overview"});requestAnimationFrame(()=>document.getElementById("field-monitor")?.scrollIntoView({block:"start"}));}}/>}<section aria-label="John Deere 数据连接"><strong>John Deere Operations Center</strong><p>未连接 · 最近成功时间未知</p><details><summary>连接说明</summary><p>历史 Sandbox 样本转换已纳入测试候选；未建立当前客户在线连接、田块绑定或事实写入。历史样本不属于所选田块。</p><p>实际连接需取得客户合法 OAuth 及读取范围、外部田块与现有授权田块的精确绑定，以及当前数据使用和展示权限。当前未开放在线连接操作或历史样本客户读面。</p></details></section><button type="button" className="customerButton" disabled={!field} onClick={()=>enter(field,{panel:"data"})}>打开所选田块的资料来源</button>{!field&&<p>请先选择田块。</p>}</section><details><summary>资源范围说明</summary><p>按已授权田块维护资源声明及查看现有计划中的水量约束和预算。农场统一资源归属尚未建立；设备绑定及声明分开。</p></details><details><summary>其他资源与接入情况</summary><div className="r2FormGrid">{[["水源及灌溉","声明档案见上方；实际可用水量未知"],["农机","当前绑定设备档案见上方；实际可用时间未知"],["人员与承包商","人员声明见上方；实际可用时间未知"],["种子、肥料、农药","库存声明见上方；批次与实际可用日期待核对"],["预算及用水约束","已有生产计划可读取和编辑声明"]].map(([name,state])=><div className="r2WorkSummary" key={name}><strong>{name}</strong><p>{state}</p></div>)}</div></details></section>}
 {farmView==="annual"&&<section aria-label="年度生产计划"><h2>年度生产与经营</h2><p>按年度查看各田块已保存的作物季、计划及实际经营记录。未登记的金额不计为零。</p></section>}
 {(farmView==="annual"||farmView==="resources"&&field)&&lands&&<FarmPlanReadView key={farmView+":"+field+":"+lands.map(l=>l.field_id).join(",")} lands={farmView==="resources"?lands.filter(l=>l.field_id===field):lands} transport={transport} mode={farmView} onOpen={(field,program,_work,focus)=>enter(field,{panel:farmView==="resources"?"resources":"plan",program,...(farmView==="annual"&&focus==="operating"?{focus}:{})})}/>}
 </section>}
 {inField&&error&&<p role="status">{error}</p>}
 {inField&&<nav className="r2Breadcrumb" aria-label="当前位置"><button type="button" className="customerButton" title="回到农场总览" disabled={navigationBusy} onClick={returnFarm}>返回农场</button><span aria-hidden="true">/</span><strong>{lands?.find(f=>f.field_id===activeField)?.name}</strong></nav>}
 {activeField&&retainedLands?.some(f=>f.field_id===activeField)&&<div hidden={!inField||directoryChecking}><Workbench key={activeField} visible={inField&&!directoryChecking} land={retainedLands.find(f=>f.field_id===activeField)!} landChoices={retainedLands} transport={transport} entry={entry} navigationGuard={guard} exitState={exitState} onNavigationBusy={setNavigationBusy} onLandRead={next=>setLands(old=>old?.map(row=>row.field_id===next.field_id?next:row)??null)}/></div>}</div>;
}

type IntakeSource={source_kind:"MANAGER_DECLARATION"|"MANAGER_TRANSCRIPTION"|"RETAINED_ORIGINAL";source_ref:string;source_date:string};
type IntakeOriginal={name:string;media_type:"application/pdf"|"image/jpeg"|"image/png"|"text/plain";base64:string};
type SeasonalIntent={request_id:string;expected_fact_id:string|null;correction_reason:string|null;long_term_archive_fact_id?:string|null;arable:{area_ha:number;boundary_sha256:string;provenance:IntakeSource}|null;seed:{crop_code:string;variety_name:string;supplier:string|null;lot_code:string|null;label_version:string|null;maturity_system:string|null;maturity_value:string|null;provenance:Omit<IntakeSource,"source_date">&{source_date:string|null};original:IntakeOriginal|null}|null;water:{facility_ref:string|null;water_source:string;flow_m3_per_h:number|null;operating_hours_per_day:number|null;covered_area_ha:number|null;valid_from:string;valid_until:string;provenance:IntakeSource}|null};
type HistoryRecord={operating?:OperatingRecords;crop_code:string;variety_code:string|null;product_label:string|null;planting_date:string|null;harvest_date:string|null;planted_area_ha:number|null;harvested_area_ha:number|null;harvested_mass:number|null;mass_unit:"kg"|"t"|null;moisture_pct:number|null;source_kind:"MANAGER_TRANSCRIPTION"|"RETAINED_ORIGINAL";source_ref:string;source_date:string;original_name:string|null;original_base64:string|null};
type RecordedHarvest={product_label:string|null;moisture_pct:number|null;yield_t_per_harvested_ha:number|null;status:"CALCULATED_AS_RECORDED"|"UNKNOWN";reason:string|null;semantics:"MANAGER_DECLARED_AS_RECORDED_NOT_MOISTURE_NORMALIZED";target_comparability:"NOT_ESTABLISHED"};
const recordedHarvestLabel=(v:RecordedHarvest|undefined)=>{
 const base="实收单产（按原记录，未折算含水率）：";
 if(v?.semantics!=="MANAGER_DECLARED_AS_RECORDED_NOT_MOISTURE_NORMALIZED"||v.target_comparability!=="NOT_ESTABLISHED")return base+"待核对。";
 const y=v.yield_t_per_harvested_ha;
 if(v.status==="CALCULATED_AS_RECORDED"&&y!==null&&Number.isFinite(y)&&y>=0)return base+y.toLocaleString("zh-CN",{maximumSignificantDigits:5})+" t/ha。";
 const reasons:Record<string,string>={HARVEST_MASS_UNKNOWN:"未录入收获重量",HARVESTED_AREA_UNKNOWN:"未录入实收面积",HARVESTED_AREA_NOT_POSITIVE:"实收面积必须大于零"};
 return base+"待核对"+(v.reason&&Object.prototype.hasOwnProperty.call(reasons,v.reason)?"（"+reasons[v.reason]+"）":"")+"。";
};
type IntakeVersion={fact_id:string;occurred_at:string;previous_fact_id:string|null;original_sha256:string|null;request_id?:string;correction_reason?:string|null;record?:HistoryRecord;harvest_summary?:RecordedHarvest;operating_years?:OperatingYear[];intent?:SeasonalIntent};
type IntakeRead={field_id:string;season:Season;current:IntakeVersion|null;versions:IntakeVersion[];semantics:string;scientific_qualification:string;action_authority?:false;execution_authority?:false;boundary?:{sha256:string;estimated_area_ha:number}|null;arable_boundary_current?:boolean|null;arable_exceeds_boundary_estimate?:boolean|null;seed_crop_current?:boolean|null;water_supply?:{volume_m3_per_day:number|null;equivalent_depth_mm_per_day:number|null}|null};
type IntakeKind="arable"|"seed"|"water"|"history";
const intakeNames:Record<IntakeKind,string>={arable:"实际可耕面积",seed:"种子资料",water:"实际供水资料",history:"历史生产实绩"};
const readIntakeRequest=async<T,>(transport:ManagerTransport,method:"GET"|"POST",path:string,body?:unknown):Promise<T>=>{
 let response:Response;try{response=await transport(path,{method,cache:"no-store",redirect:"error",headers:{accept:"application/json",...(method==="POST"?{"content-type":"application/json"}:{})},...(method==="POST"?{body:JSON.stringify(body)}:{})});}catch{throw new ManagerApiError("通信中断",0,method==="POST");}
 let x:any;try{x=await response.json();}catch{throw new ManagerApiError("回执无法解析",response.status,method==="POST");}
 if(!response.ok||x?.ok!==true)throw new ManagerApiError(String(x?.error??"请求未完成"),response.status,method==="POST"&&response.status>=500);
 if(x.test_only!==true||x.production_eligible!==false||(x.action_authority!==undefined&&x.action_authority!==false))throw new ManagerApiError("返回范围不符",409,method==="POST");
 return x.item as T;
};
type StockPosition="UNALLOCATED"|"FIRST"|"SECOND"|`FIELD:${string}`;
type FarmPlanGap={field_count:number;season_start_date:string;season_end_date:string;crop:string;confirmed_required_seeds:number;net_available_seeds:number;gap_seeds:number};
type IndependentAllocationRead={farm_plan_gap?:FarmPlanGap|null;revision:string;plan_pin:string;warehouse_id:string;lot_id:string;net:number;valid_until_ms:number;
 required:[number,number];allocated:[number,number];unallocated:number;allocation_scope:"TWO_FIELD_FARM"|"AUTHORIZED_MULTI_FIELD"|"EXISTING_COMMITMENTS_ONLY";eligible_additional_fields?:{field_id:string;name:string;confirmed_required_seeds:number|null;allocated_seeds:number;may_move:boolean}[];last_movement:{from:StockPosition;to:StockPosition;seeds:number}|null};
type IndependentSetupRead={allocation:IndependentAllocationRead|null;workspace:string;fields:(string|null)[];relation:{revision:string;second_read:boolean;second_initial_write:boolean}|null;
 stock:{revision:string;warehouse_id:string;lot_id:string;net_available_seeds:number;current:boolean}|null;can_manage_fields:boolean;can_register_stock:boolean};
function IndependentFarmSetupCard({field,transport,onChanged}:{field:string;transport:ManagerTransport;onChanged:()=>void}){
 const path="/api/v1/manager/fields/"+part(field)+"/farm-setup";
 const [snapshot,setSnapshot]=React.useState<IndependentSetupRead|null>(null),[busy,setBusy]=React.useState(false),[notice,setNotice]=React.useState("");
 const [newField,setNewField]=React.useState("");
 const [from,setFrom]=React.useState<StockPosition>("UNALLOCATED"),[to,setTo]=React.useState<StockPosition>("FIRST"),[moveSeeds,setMoveSeeds]=React.useState("");
 const positions:Record<string,string>={UNALLOCATED:"未分配库存",FIRST:"第一块田",SECOND:"第二块田",
  ...Object.fromEntries((snapshot?.allocation?.eligible_additional_fields??[]).filter(x=>x.may_move).map(x=>["FIELD:"+x.field_id,x.name]))};
 const positionLabel=(s:StockPosition)=>positions[s]??snapshot?.allocation?.eligible_additional_fields?.find(r=>"FIELD:"+r.field_id===s)?.name??"获准田块";
 const poolHeld=snapshot?.allocation?.allocation_scope==="EXISTING_COMMITMENTS_ONLY";
 const moveAllowed=Object.prototype.hasOwnProperty.call(positions,from)&&Object.prototype.hasOwnProperty.call(positions,to)&&!(from==="UNALLOCATED"&&poolHeld);
 const [readB,setReadB]=React.useState(false),[writeB,setWriteB]=React.useState(false),[warehouse,setWarehouse]=React.useState(""),[lot,setLot]=React.useState(""),[seeds,setSeeds]=React.useState("");
 const ready=React.useRef(false),setupRead=React.useRef(0);
 const load=React.useCallback(async()=>{
  const read=++setupRead.current;
  const x=await readIntakeRequest<IndependentSetupRead>(transport,"GET",path);
  if(!ready.current||read!==setupRead.current)return null;
  setSnapshot(x);setReadB(x.relation?.second_read??false);setWriteB(x.relation?.second_initial_write??false);
  setWarehouse(x.stock?.warehouse_id??"");setLot(x.stock?.lot_id??"");setSeeds(x.stock?String(x.stock.net_available_seeds):"");
  return x;
 },[path,transport]);
 React.useEffect(()=>{ready.current=true;const initial=setupRead.current+1;void load().catch(()=>{if(ready.current&&setupRead.current===initial){setSnapshot(null);setNotice("暂不能读取测试农场设置。");}});return()=>{ready.current=false;++setupRead.current;};},[load]);
 const reloadSetup=async()=>{
  if(busy)return;
  // Keep form values and the revision they belong to frozen until the
  // requested snapshot arrives; an old read must not erase the new draft.
  setBusy(true);setNotice("正在读取最新农场设置。");
  try{if(await load())setNotice("");}
  catch{if(ready.current){setSnapshot(null);setNotice("暂不能读取测试农场设置。");}}
  finally{if(ready.current)setBusy(false);}
 };
 const allocationRevision=snapshot?.allocation?.revision, allocationPin=snapshot?.allocation?.plan_pin;
 const allocationUntil=snapshot?.allocation?.valid_until_ms;
 React.useEffect(()=>{
  if(!allocationRevision||!allocationPin||!allocationUntil||busy)return;
  let active=true;
  const expire=window.setTimeout(()=>{if(active)setSnapshot(s=>s?{...s,allocation:null}:s);},Math.max(0,allocationUntil-Date.now()));
  const verify=()=>{
   if(document.visibilityState!=="visible")return;
   void readIntakeRequest<IndependentSetupRead>(transport,"GET",path).then(x=>{
    if(!active)return;
    if(x.allocation?.revision!==allocationRevision||x.allocation?.plan_pin!==allocationPin)setMoveSeeds("");
    setSnapshot(s=>s?{...s,relation:x.relation,allocation:x.allocation}:s);
   }).catch(()=>{if(active)setSnapshot(s=>s?{...s,allocation:null}:s);});
  };
  const poll=window.setInterval(verify,3000);
  document.addEventListener("visibilitychange",verify);
  return()=>{active=false;window.clearInterval(poll);window.clearTimeout(expire);document.removeEventListener("visibilitychange",verify);};
 },[allocationRevision,allocationPin,allocationUntil,busy,path,transport]);
 const allocate=async()=>{
  const a=snapshot?.allocation,land=snapshot?.relation,qty=Number(moveSeeds);
  if(busy||!a||!land||a.valid_until_ms<=Date.now()||!moveAllowed||from===to||!/^\d+$/.test(moveSeeds)||!Number.isSafeInteger(qty)||qty<=0)return;
  setBusy(true);
  try{
   await readIntakeRequest(transport,"POST",path+"/allocation",{expected_revision:a.revision,farm_revision:land.revision,plan_pin:a.plan_pin,
    warehouse_id:a.warehouse_id,lot_id:a.lot_id,from,to,seeds:qty});
   await load();
   if(ready.current){setMoveSeeds("");onChanged();setNotice("共享种子分配已保存。批次实物数量未改变。");}
  }catch(e){
   if(!ready.current)return;
   setSnapshot(null);
   await load().catch(()=>{});
   if(ready.current)setNotice(e instanceof ManagerApiError&&e.message==="FARM_STOCK_AVAILABLE_BALANCE_CHANGED"?
    "数量超过未分配库存或田块可释放的余量，未保存。":e instanceof ManagerApiError&&e.message==="FARM_STOCK_ADDITIONAL_FIELDS_REQUIRE_COVERAGE"?"新增田块尚未纳入此批次分配范围，不能再从未分配库存划出。":"未能确认操作，请核对最新分配、计划与权限。");
  }finally{if(ready.current)setBusy(false);}
 };
 const submit=async(kind:"directory"|"stock")=>{
  if(busy||!snapshot)return;
  const body=kind==="directory"?{expected_revision:snapshot.relation?.revision??null,second_read:readB,second_initial_write:readB&&writeB}:
   {expected_revision:snapshot.stock?.revision??null,farm_revision:snapshot.relation?.revision,warehouse_id:warehouse.trim(),lot_id:lot.trim(),net_available_seeds:Number(seeds)};
  setBusy(true);
  let acknowledged=false;
  try{
   const receipt=await readIntakeRequest<{revision:string}>(transport,"POST",path+"/"+kind,body);
   acknowledged=true;
   const current=await load();
   if(!ready.current)return;
   if(kind==="stock"&&(!current?.stock||!receipt?.revision||current.stock.revision!==receipt.revision||
     current.stock.warehouse_id!==body.warehouse_id||current.stock.lot_id!==body.lot_id||
     current.stock.net_available_seeds!==body.net_available_seeds)){
    setNotice("库存保存已有回执，但当前批次未能按本次提交核对。请重新读取，不要重复提交。");return;
   }
   onChanged();setNotice(kind==="directory"?"归属与田块权限已保存。":"共享种子台账已保存，未扣减库存。");
  }
  catch{if(ready.current)setNotice(acknowledged?"保存已有回执，但当前设置未能读回。请重新读取，不要重复提交。":"无法保存，可能授权或版本已变化。请重新读取后再提交。");}
  finally{if(ready.current)setBusy(false);}
 };
 return <ProductSectionCard title="隔离农场设置"><section aria-label="隔离农场设置"><p>仅用于测试，不改变生产权限或实际库存。</p><p role="status">{notice}</p>
  <button type="button" className="customerButton" disabled={busy} onClick={()=>void reloadSetup()}>重新读取农场设置</button>
  {snapshot&&<><p>{snapshot.workspace}</p><p>第一块田：{snapshot.fields[0]??"尚未登记"}；第二块田：{snapshot.fields[1]??"尚未登记"}</p>
   {snapshot.can_manage_fields&&snapshot.fields[0]&&!snapshot.fields[1]&&<><label>第二块田名称<input value={newField} maxLength={128} onChange={e=>setNewField(e.target.value)}/></label><button type="button" className="customerButton" disabled={busy||!newField.trim()} onClick={async()=>{
     setBusy(true);
     try{
      const r=await transport("/api/v1/manager/fields",{method:"POST",cache:"no-store",redirect:"error",headers:{"content-type":"application/json",accept:"application/json"},body:JSON.stringify({name:newField.trim()})});
      const result=await r.json();if(!r.ok||result?.ok!==true)throw Error("FIELD_CREATE_REJECTED");
      await load();if(ready.current){setNewField("");setNotice("第二块田已登记；请再确认归属和经理权限。");}
     }catch{if(ready.current)setNotice("登记未确认，请先重新读取农场设置。");}
     finally{if(ready.current)setBusy(false);}
    }}>登记第二块田</button></>}
   {snapshot.can_manage_fields&&<fieldset disabled={busy||!snapshot.fields.every(Boolean)}><legend>确认田块归属及经理权限</legend>
    <label><input type="checkbox" checked={readB} onChange={e=>{setReadB(e.target.checked);if(!e.target.checked)setWriteB(false);}}/>允许经理读取第二块田和计划</label>
    <label><input type="checkbox" checked={writeB} disabled={!readB} onChange={e=>setWriteB(e.target.checked)}/>允许登记第二块田的初始确认</label>
    <button type="button" className="customerButton" onClick={()=>void submit("directory")}>确认农场归属与权限</button></fieldset>}
   {snapshot.can_register_stock&&<fieldset disabled={busy||!snapshot.relation}><legend>登记共享种子批次</legend>
    <label>仓库编号<input value={warehouse} maxLength={128} onChange={e=>setWarehouse(e.target.value)}/></label>
    <label>批次号<input value={lot} maxLength={128} onChange={e=>setLot(e.target.value)}/></label>
    <label>净可用量（粒）<input value={seeds} inputMode="numeric" onChange={e=>setSeeds(e.target.value)}/></label>
    <button type="button" className="customerButton" disabled={!warehouse.trim()||!lot.trim()||!/^\d+$/.test(seeds)||!Number.isSafeInteger(Number(seeds))} onClick={()=>void submit("stock")}>保存共享种子批次</button>
    </fieldset>}
   {snapshot.allocation&&<fieldset disabled={busy}><legend>分配共享种子</legend>
    <p>批次 {snapshot.allocation.lot_id}；库存 {snapshot.allocation.net} 粒；未分配 {snapshot.allocation.unallocated} 粒。</p>
    {snapshot.allocation.farm_plan_gap?<section aria-label="整场同批次计划缺口">
     <h4>整场同批次计划缺口</h4>
     <p>{snapshot.allocation.farm_plan_gap.field_count} 块田 · {cropName(snapshot.allocation.farm_plan_gap.crop)} · {snapshot.allocation.farm_plan_gap.season_start_date} 至 {snapshot.allocation.farm_plan_gap.season_end_date}</p>
     <p>已确认需求 {snapshot.allocation.farm_plan_gap.confirmed_required_seeds} 粒；台账净库存 {snapshot.allocation.farm_plan_gap.net_available_seeds} 粒；计划缺口 {snapshot.allocation.farm_plan_gap.gap_seeds} 粒。</p>
     <p>按确认的计划总量与台账净库存对比。不再扣一次预留，不代表实际消耗或尚未播种的用量。</p>
    </section>:<p>批次覆盖或确认用量不齐，暂不显示整场缺口。</p>}
    {snapshot.allocation.allocation_scope==="EXISTING_COMMITMENTS_ONLY"&&<p>此批次只显示前两块田的既有分配。新增田块尚未纳入，不能把未分配库存继续划给田块。可以释放或调整原有分配。</p>}
    {!!snapshot.allocation.eligible_additional_fields?.length&&<div aria-label="批次已核准田块"><p>下列新增田块已核对批次许可。仅在所有登记田块都获准且用量已确认时开放多田分配。</p>
     <ul>{snapshot.allocation.eligible_additional_fields.map(f=><li key={f.field_id}>{f.name}：{Number.isSafeInteger(f.confirmed_required_seeds)?"同季同批次已确认 "+f.confirmed_required_seeds+" 粒":"同季同批次用量待确认"}；已分配 {f.allocated_seeds} 粒</li>)}</ul></div>}
    {snapshot.allocation.allocated.map((q,i)=><p key={i}>{snapshot.fields[i]}：已分配 {q} 粒，现行需求 {snapshot.allocation!.required[i]} 粒，可释放 {Math.max(0,q-snapshot.allocation!.required[i])} 粒。</p>)}
    {snapshot.allocation.last_movement&&<p>最近一次分配变更：{positionLabel(snapshot.allocation.last_movement.from)} → {positionLabel(snapshot.allocation.last_movement.to)}，{snapshot.allocation.last_movement.seeds} 粒。</p>}
    <label>从<select aria-label="库存调出位置" value={from} onChange={e=>setFrom(e.target.value as StockPosition)}>{Object.entries(positions).map(([k,n])=><option key={k} value={k} disabled={k==="UNALLOCATED"&&poolHeld}>{n}</option>)}</select></label>
    <label>到<select aria-label="库存调入位置" value={to} onChange={e=>setTo(e.target.value as StockPosition)}>{Object.entries(positions).map(([k,n])=><option key={k} value={k}>{n}</option>)}</select></label>
    <label>分配数量（粒）<input value={moveSeeds} inputMode="numeric" onChange={e=>setMoveSeeds(e.target.value)}/></label>
    <button type="button" className="customerButton" disabled={from===to||!moveAllowed||!/^\d+$/.test(moveSeeds)||!Number.isSafeInteger(Number(moveSeeds))||Number(moveSeeds)<=0} onClick={()=>void allocate()}>保存种子分配</button>
   </fieldset>}
  </>}</section></ProductSectionCard>;
}
type FarmSowingExplanation={basis_fact_id:string;source_name:string;source_version:string;source_locator:string|null;
 source_range:[number,number];planning_range:[number,number];scenario_rate:number;area_ha:number;condition:"WAIT_OR_CHECK"|"CONDITIONAL_WINDOW_AVAILABLE"};
function FarmSowingExplanationView({value:x,required}:{value:FarmSowingExplanation;required:number}){
 const fmt=(n:number)=>new Intl.NumberFormat("zh-CN",{maximumFractionDigits:8}).format(n);
 const range=(r:[number,number])=>fmt(r[0])+"–"+fmt(r[1])+" 粒/公顷";
 return <div><p>来源：{x.source_name} · 版本 {x.source_version}{x.source_locator?" · "+x.source_locator:""}</p>
 <p>资料原始范围：{range(x.source_range)}。</p>
 {(x.source_range[0]!==x.planning_range[0]||x.source_range[1]!==x.planning_range[1])&&<p>项目采用的规划区间：{range(x.planning_range)}。</p>}
 <p>取规划区间的中点，便于比较各方案的资源需求，不代表来源推荐的最优用量。</p>
 <p>{fmt(x.area_ha)} 公顷 × {fmt(x.scenario_rate)} 粒/公顷 = {fmt(required)} 粒（按整粒向上取整）。</p>
 <p>{x.condition==="WAIT_OR_CHECK"?"目前没有已核实的适播窗口，仍需核对现场条件。":"已有条件性参考窗口，仍须核对现场条件。"}</p>
 <p>已保存依据版本：{x.basis_fact_id}</p></div>;
}
type FarmSowingView={farm_plan_gap?:(FarmPlanGap&{valid_until_ms:number});active_field_seeds?:number|null;stock_scope_status?:"VERIFIED"|"DIFFERENT_BATCH"|"INCOMPLETE";may_compare?:boolean;known_subtotal_seeds:number;current_gap_seeds:number|null;stock_seeds:number|null;all_candidate_gap_seeds:number|null;
 only_this_field_gap_seeds:number|null;comparison_id:string|null;display_valid_until_ms:number;may_register_initial?:boolean;may_save_candidate?:boolean;already_adopted?:boolean;scientific_seeds?:number|null;science_explanation?:FarmSowingExplanation|null;candidate_source?:"SCIENCE"|"MANAGER_DECLARED"|null};
type FarmSowingHistory={fact_id:string;required_seeds:number;adopted_at:string;science_explanation?:FarmSowingExplanation;stock_basis?:{warehouse_id:string;lot_id:string;net_available_seeds:number}};
type AdditionalSowingRead={program_fact_id:string;stock_revision:string;warehouse_id:string;lot_id:string;expected_confirmation_fact_id:string|null;required_seeds:number|null;valid_until_ms:number};
function AdditionalSowingConfirmation({field,program,fact,transport}:{field:string;program:string;fact:string;transport:ManagerTransport}){
 const path="/api/v1/manager/fields/"+part(field)+"/programs/"+part(program)+"/sowing-demand";
 const [view,setView]=React.useState<AdditionalSowingRead|null>(null),[qty,setQty]=React.useState(""),[busy,setBusy]=React.useState(false);
 const [notice,setNotice]=React.useState("");
 const refresh=React.useCallback(async()=>{
  const x=await readIntakeRequest<AdditionalSowingRead>(transport,"GET",path);
  if(x.program_fact_id!==fact||x.valid_until_ms<=Date.now())throw Error("STALE");
  setView(x);return x;
 },[transport,path,fact]);
 React.useEffect(()=>{void refresh().catch(()=>{setView(null);setNotice("当前批次或确认权限不可用。");});},[refresh]);
 const save=async()=>{
  const n=Number(qty);
  if(!view||busy||!/^\d+$/.test(qty)||!Number.isSafeInteger(n)||n<=0)return;
  setBusy(true);setNotice("");
  try{
   // Re-read before posting, but never silently accept a different plan, batch or prior decision.
   const live=await refresh();
   if(live.stock_revision!==view.stock_revision||live.expected_confirmation_fact_id!==view.expected_confirmation_fact_id)throw Error("STALE");
   const r=await readIntakeRequest<{fact_id:string}>(transport,"POST",path,{expected_program_fact_id:fact,stock_revision:live.stock_revision,
    expected_confirmation_fact_id:live.expected_confirmation_fact_id,required_seeds:n,request_id:crypto.randomUUID()});
   const checked=await refresh();
   if(checked.expected_confirmation_fact_id!==r.fact_id||checked.required_seeds!==n)throw Error("READBACK");
   setQty("");setNotice("本计划的同批次用量已确认。库存未分配、未扣减。");
  }catch{await refresh().catch(()=>setView(null));setNotice("未能核对确认回执，请先查看当前记录，不要重复提交。");}
  finally{setBusy(false);}
 };
 return <ProductSectionCard title="确认本田种子用量"><section aria-label="确认本田种子用量">
  <p>这是经理确认的计划需求，不是科学推荐、实耗或库存分配。</p>
  {view&&<fieldset disabled={busy}><legend>仓库 {view.warehouse_id} · 批次 {view.lot_id}</legend>
   <p>{view.required_seeds===null?"当前计划用量待确认":"已确认 "+view.required_seeds+" 粒"}</p>
   <label>计划用量（粒）<input value={qty} inputMode="numeric" onChange={e=>setQty(e.target.value)}/></label>
   <button type="button" className="customerButton" disabled={!/^\d+$/.test(qty)||!Number.isSafeInteger(Number(qty))||Number(qty)<=0} onClick={()=>void save()}>确认同批次用量</button>
  </fieldset>}
  {!view&&<button type="button" className="customerButton" onClick={()=>void refresh().catch(()=>setNotice("当前批次或确认权限不可用。"))}>重新核对确认权限</button>}
  <p role="status">{notice}</p>
 </section></ProductSectionCard>;
}
function FarmSowingDecisionCard({field,program,transport}:{field:string;program:string;transport:ManagerTransport}){
 const path="/api/v1/manager/fields/"+part(field)+"/programs/"+part(program)+"/farm-sowing";
 const [view,show]=React.useState<FarmSowingView|null>(null),[preview,select]=React.useState<FarmSowingView|null>(null);
 const [history,setHistory]=React.useState<FarmSowingHistory[]>([]),[message,status]=React.useState("正在核对经营资料");
 const [busy,setBusy]=React.useState(false),[tick,clock]=React.useState(Date.now());
 const [enteredSeeds,setEnteredSeeds]=React.useState("");
 const active=React.useRef(false),nonce=React.useRef(0),pending=React.useRef(false);
 const eventRequest=React.useRef<{comparison_id:string;request_id:string}|null>(null);
 const activeQuote=React.useRef<string|null>(null), reviewNotice=React.useRef(false), reviewAdopted=React.useRef(false);
 const clear=()=>{show(null);select(null);setHistory([]);};
 const refresh=React.useCallback(async()=>{
  if(pending.current||document.visibilityState==="hidden")return;
  const n=++nonce.current;
  try{
   const quote=activeQuote.current;
   let x:{view:FarmSowingView;history:FarmSowingHistory[]}|undefined,retained=false;
   if(quote){
    try{
     x=await readIntakeRequest(transport,"GET",path+"/preview/"+part(quote));
     retained=x?.view.comparison_id===quote;
     if(!retained)throw new ManagerApiError("比较依据已变化",409,false);
    }catch(e){
     if(!active.current||n!==nonce.current)return;
     if(e instanceof ManagerApiError&&[403,404,409].includes(e.status)){activeQuote.current=null;reviewNotice.current=true;select(null);x=undefined;}
     else throw e;
    }
   }
   x??=await readIntakeRequest<NonNullable<typeof x>>(transport,"GET",path);
   if(!active.current||n!==nonce.current)return;
   show(x.view);setHistory(x.history);
   if(retained||reviewAdopted.current&&x.view.already_adopted)select(x.view);else{reviewAdopted.current=false;select(null);}
   status(x.view.farm_plan_gap?"已核对同季、同批的整场确认需求。":reviewNotice.current?"库存、权限或方案依据已变化，请重新比较。":retained?"比较依据仍有效，可以继续核对后决定。":x.view.stock_scope_status==="DIFFERENT_BATCH"?"当前仓储批次与本田确认不一致，原决定保留；不计算全场缺口。":x.view.current_gap_seeds===null?"有田块或库存待核对，仅显示已核小计。":x.view.already_adopted?"本田已采用此方案，无需重复确认。":"已读取当前已确认方案和共享种子。");
  }catch(e){if(active.current&&n===nonce.current){clear();status(e instanceof ManagerApiError&&e.status===401?"登录已失效，请重新登录。":e instanceof ManagerApiError&&e.status===403?"当前没有同批共享种子的读取权限；可先继续生产目标和科学评估。":e instanceof ManagerApiError&&[404,409].includes(e.status)?"尚无同季、同批可核对的已确认用种和共享库存；若使用共享种子，可在资源资产维护批次后再比较。":"共享种子经营资料暂不可读取；可继续其他管理，稍后重新核对。");}}
 },[transport,path]);
 React.useEffect(()=>{
  active.current=true;const visible=()=>{if(document.visibilityState==="hidden"){nonce.current++;clear();}else void refresh();};
  void refresh();
  const slot=window.setInterval(()=>void refresh(),4000),display=window.setInterval(()=>clock(Date.now()),500);
  document.addEventListener("visibilitychange",visible);window.addEventListener("focus",visible);
  return()=>{active.current=false;nonce.current++;window.clearInterval(slot);window.clearInterval(display);document.removeEventListener("visibilitychange",visible);window.removeEventListener("focus",visible);};
 },[refresh]);
 const run=async(adopt:boolean)=>{
  if(pending.current||!view||view.display_valid_until_ms<=Date.now()||view.current_gap_seeds===null)return;
  const choice=preview?.comparison_id;
  if(adopt&&(!choice||!preview||preview.display_valid_until_ms<=Date.now())){void refresh();return;}
  const n=++nonce.current;
  pending.current=true;setBusy(true);
  try{
   if(adopt){
    if(!eventRequest.current||eventRequest.current.comparison_id!==choice)eventRequest.current={comparison_id:choice!,request_id:crypto.randomUUID()};
    await readIntakeRequest(transport,"POST",path,eventRequest.current);
    if(active.current&&n===nonce.current){activeQuote.current=null;reviewNotice.current=false;select(null);status("已保存本田采用，正在回读。");}
   }else{
    const x=await readIntakeRequest<{view:FarmSowingView}>(transport,"POST",path+"/preview",{});
    if(active.current&&n===nonce.current){activeQuote.current=x.view.comparison_id;reviewNotice.current=false;reviewAdopted.current=x.view.already_adopted===true;show(x.view);select(x.view.comparison_id||x.view.already_adopted?x.view:null);status(x.view.already_adopted?"本田已采用此方案，无需重复确认。":x.view.comparison_id?"请核对比较后决定。":"资料变化，请重新比较。");}
   }
  }catch{if(active.current&&n===nonce.current){clear();status("保存未确认或资料已变化，正在回读，请勿重复操作。");}}
  finally{pending.current=false;if(active.current){setBusy(false);if(adopt||n!==nonce.current)void refresh();}}
 };

 const recordEntered=async(kind:"initial"|"candidate",sourceBacked=false)=>{
  if(pending.current||!sourceBacked&&(!/^\d+$/.test(enteredSeeds)||!Number.isSafeInteger(Number(enteredSeeds))||Number(enteredSeeds)<=0))return;
  pending.current=true;const n=++nonce.current;setBusy(true);
  try{
   await readIntakeRequest(transport,"POST",path+"/"+kind,{...(sourceBacked?{source:"SCIENCE"}:{required_seeds:Number(enteredSeeds)}),
    ...(kind==="initial"?{request_id:crypto.randomUUID()}: {})});
   if(active.current&&n===nonce.current){setEnteredSeeds("");activeQuote.current=null;reviewNotice.current=false;select(null);status(kind==="initial"?"初始确认已保存。":"候选用量已保存，尚未采用。");}
  }catch{if(active.current&&n===nonce.current){select(null);status("暂未确认保存，请先重新核对。");}}
  finally{pending.current=false;if(active.current){setBusy(false);void refresh();}}
 };
 const valid=view!==null&&view.display_valid_until_ms>tick&&view.display_valid_until_ms>Date.now();
 const farmGap=valid&&view.farm_plan_gap&&view.farm_plan_gap.valid_until_ms>Math.max(tick,Date.now())?view.farm_plan_gap:null;
 const ready=valid&&!farmGap&&view.current_gap_seeds!==null;
 const comparing=ready&&preview!==null&&preview.display_valid_until_ms>tick&&preview.display_valid_until_ms>Date.now()&&(preview.comparison_id!==null||preview.already_adopted===true);
 const seeds=(value:number)=>new Intl.NumberFormat("zh-CN").format(value)+" 粒";
 return <ProductSectionCard title="农场种子计划"><section aria-label="农场种子计划"><p role="status">{valid?message:activeQuote.current?"正在重新核验比较依据，暂不显示未核准的结果。":message==="正在核对经营资料"?message:view?"共享种子资料有效期已过；正在重新核对，不影响基础生产管理。":message}</p>
  {valid&&view.candidate_source==="SCIENCE"&&view.scientific_seeds!=null&&<p>本田科学候选自动计算用种：<strong>{seeds(view.scientific_seeds)}</strong>，无需重复录入。科学参考不等于作业批准。</p>}
  {valid&&view.science_explanation&&view.scientific_seeds!=null&&<details><summary>查看科学范围与用种计算</summary><FarmSowingExplanationView value={view.science_explanation} required={view.scientific_seeds}/></details>}
  {valid&&view.candidate_source==="MANAGER_DECLARED"&&<p>当前候选来自经理声明，不是科学计算结果。</p>}
  {valid&&<dl>{view.active_field_seeds!=null&&<><dt>本田已确认用量</dt><dd>{seeds(view.active_field_seeds)}</dd></>}
   {farmGap?<><dt>整场已确认用量（{farmGap.field_count} 块田）</dt><dd>{seeds(farmGap.confirmed_required_seeds)}</dd>
    <dt>同批次台账净库存</dt><dd>{seeds(farmGap.net_available_seeds)}</dd><dt>整场同批次计划缺口</dt><dd>{seeds(farmGap.gap_seeds)}</dd></>:
    view.stock_scope_status!=="DIFFERENT_BATCH"&&<><dt>已核实确认用量</dt><dd>{seeds(view.known_subtotal_seeds)}</dd></>}
   {ready&&view.stock_seeds!==null&&<><dt>共享仓可用量</dt><dd>{seeds(view.stock_seeds)}</dd><dt>当前缺口</dt><dd>{seeds(view.current_gap_seeds!)}</dd></>}
   {comparing&&preview.all_candidate_gap_seeds!==null&&<><dt>全部采用的候选缺口</dt><dd>{seeds(preview.all_candidate_gap_seeds)}</dd></>}
   {comparing&&preview.only_this_field_gap_seeds!==null&&<><dt>仅本田采用后的候选缺口</dt><dd>{seeds(preview.only_this_field_gap_seeds)}</dd></>}
  </dl>}
 {farmGap&&<p>按同一生产季、同一批次的当前计划用量对比，不再扣一次预留，不代表实际消耗。</p>}
 {valid&&!farmGap&&(view.may_register_initial||view.may_save_candidate)&&<fieldset disabled={busy}>
    <legend>登记本田的测试播种用量</legend><label>需用种子（粒）<input inputMode="numeric" value={enteredSeeds} onChange={e=>setEnteredSeeds(e.target.value)}/></label>
    {view.may_register_initial&&view.candidate_source==="SCIENCE"&&<button type="button" className="customerButton" onClick={()=>void recordEntered("initial",true)}>以科学用量建立本田初始确认</button>}
    {view.may_register_initial&&<button type="button" className="customerButton" onClick={()=>void recordEntered("initial")}>确认本田初始播种用量</button>}
    {view.may_save_candidate&&<button type="button" className="customerButton" onClick={()=>void recordEntered("candidate")}>保存本田候选用量</button>}
  </fieldset>}
  {ready&&view?.may_compare!==false&&<><p>此处比较同季共享种子批次的确认需求和净库存，不是整季生产方案比较。</p><button type="button" className="customerButton" disabled={busy} onClick={()=>void run(false)}>比较方案</button></>}{!ready&&!farmGap&&<p>无需为建立生产计划先登记种子库存；仅在实际有共享批次时进行库存缺口比较。</p>}
  {comparing&&preview.comparison_id&&<button type="button" className="customerButton gxPrimaryAction" disabled={busy} onClick={()=>void run(true)}>仅采用本田方案</button>}
  {valid&&history.length>0&&<details><summary>本田的确认历史</summary><ul>{history.map(h=><li key={h.fact_id}>{seeds(h.required_seeds)} · {new Date(h.adopted_at).toLocaleString("zh-CN")}{ready&&h.stock_basis&&<p>确认时共享仓净量：{seeds(h.stock_basis.net_available_seeds)}（{h.stock_basis.warehouse_id} · {h.stock_basis.lot_id}；不是当前库存）</p>}{h.science_explanation&&<details><summary>查看本次确认的依据</summary><FarmSowingExplanationView value={h.science_explanation} required={h.required_seeds}/></details>}</li>)}</ul></details>}
  </section></ProductSectionCard>;
}

const intakeError=(e:unknown)=>e instanceof ManagerApiError?e.status===401?"登录已失效":e.status===403?"当前没有此项资料的授权":e.status===404?"未找到合法作物季或资料入口":e.status===409?"版本或业务条件冲突，请重新读取核对":e.status===400?"请核对录入内容、日期及来源":"暂不可读取或保存":e instanceof Error?e.message:"暂不可读取或保存";
async function getSeasonIntake(transport:ManagerTransport,field:string,season:Season,historical:boolean){
 const path="/api/v1/manager/fields/"+part(field)+(historical?"/historical-production/"+part(season.season_id):"/seasons/"+part(season.season_id)+"/production-inputs");
  const x=await readIntakeRequest<IntakeRead>(transport,"GET",path);
  if(x.field_id!==field||x.season?.season_id!==season.season_id||x.season.crop!==season.crop||x.scientific_qualification!=="NOT_ESTABLISHED"||x.semantics!==(historical?"MANAGER_DECLARED_HISTORICAL_PRODUCTION_ONLY":"MANAGER_DECLARED_SEASONAL_INPUTS_ONLY")||(historical?x.execution_authority!==false:x.action_authority!==false)||!Array.isArray(x.versions)||x.versions.some((v,i)=>!id(v.fact_id)||v.previous_fact_id!==(i?x.versions[i-1].fact_id:null)||(historical?!v.record:!v.intent))||((x.current?.fact_id??null)!==(x.versions.at(-1)?.fact_id??null)))throw Error("资料范围或版本不一致");
  return x;
}
type O5Work={fact_id:string;program_fact_id:string;basis_fact_id:string;measure:string;reason:string;window:{start_date:string;end_date:string}|null;resource_need:string|null;responsible_party:string|null;expected_deliverable:string;status:"CURRENT_VERSION_DRAFT"|"PREVIOUS_VERSION_DRAFT";actual_result:null};
type O5Kind="SOWING"|"BASE_FERTILIZATION"|"TOP_DRESSING"|"IRRIGATION";
type O5ReferenceCandidate={reference_result_sha256:string;sample_id:string;row_number:number;source_confirmation_fact_id:string};
type O5Binding={program_fact_id:string;basis_fact_id:string;production_evidence_sha256:string;seasonal_fact_id:string|null;history_refs?:{season_id:string;fact_id:string}[];soil_report_confirmation_fact_id?:string|null;soil_reference_result_sha256?:string|null;mcft_trace?:{scope:{field_id:string;season_id:string;zone_id:string};state_record:{object_ref:string;object_hash:string;logical_time:string};forecast_record:{object_ref:string;object_hash:string;logical_time:string};semantics:string}|null;adr_trace?:{review_id:string;assessment_refs:{logical_id:string;version:string;semantic_hash:string}[];semantics:string}|null;missing_scientific_inputs:string[];scientific_qualification:string;science_candidate_id?:string;science_result_sha256?:string;science_bundle_sha256?:string;scientific_reference?:{basis_fact_id:string;result_sha256:string;source_selection:{role:string;ref:string;sha256:string}[]|null;semantics:string;result:unknown};action_authority:false};
 // The source projection comes from the existing server Basis, not current
 // map/provider data. Keep historical references distinct from the latest view.
const sourceJson=(v:unknown):string=>v===null||typeof v!=="object"?JSON.stringify(v)??"undefined":Array.isArray(v)?"["+v.map(sourceJson).join(",")+"]":"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+sourceJson((v as Record<string,unknown>)[k])).join(",")+"}";
function exactO5Binding(a:O5Binding|undefined|null,b:O5Binding){
 if(!a||a.action_authority!==false||b.action_authority!==false||!isSha(b.production_evidence_sha256))return false;
 const keys=["program_fact_id","basis_fact_id","production_evidence_sha256","seasonal_fact_id","history_refs","soil_report_confirmation_fact_id","soil_reference_result_sha256","mcft_trace","adr_trace","science_candidate_id","science_result_sha256","science_bundle_sha256","scientific_reference","missing_scientific_inputs","scientific_qualification"] as const;
 return keys.every(k=>sourceJson(a[k]??null)===sourceJson(b[k]??null));
}
function O5SourceDetails({binding}:{binding:O5Binding}){
 return <details><summary>精确措施依据与来源</summary><p>计划版本：{binding.program_fact_id}</p><p>依据版本：{binding.basis_fact_id}；生产资料摘要：{binding.production_evidence_sha256}</p><p>本季资料版本：{binding.seasonal_fact_id??"未绑定"}</p>{binding.history_refs?.map(h=><p key={h.season_id}>历史季：{h.season_id} · {h.fact_id}</p>)}<p>土检确认版本：{binding.soil_report_confirmation_fact_id??"未绑定"}；诊断摘要：{binding.soil_reference_result_sha256??"未绑定"}</p>{binding.mcft_trace?<><p>模型精确支持域：{binding.mcft_trace.scope.field_id} / {binding.mcft_trace.scope.season_id} / {binding.mcft_trace.scope.zone_id}（分区模拟，不是整田实测）</p><p>状态：{binding.mcft_trace.state_record.object_ref} · {binding.mcft_trace.state_record.object_hash}</p><p>预报：{binding.mcft_trace.forecast_record.object_ref} · {binding.mcft_trace.forecast_record.object_hash} · {binding.mcft_trace.forecast_record.logical_time}</p></>:<p>尚未绑定精确模型来源。</p>}{binding.adr_trace&&<p>ADR 原评价引用：{binding.adr_trace.review_id} · {binding.adr_trace.assessment_refs.map(x=>x.logical_id+"@"+x.version+" · "+x.semantic_hash).join("；")}</p>}{binding.science_candidate_id&&<><p>科学参考候选：{binding.science_candidate_id} · {binding.science_result_sha256??"未知"}；结果组合：{binding.science_bundle_sha256??"未知"}</p>{binding.scientific_reference?.source_selection?.length?<ul>{binding.scientific_reference.source_selection.map(x=><li key={x.role}>{x.role} · {x.ref} · {x.sha256}</li>)}</ul>:<p>未提供可追溯的科学输入选择。</p>}</>}<p>当前地图、天气或卫星展示不是这条措施的已保存科学输入；未绑定的当前资料不得替代上述来源。</p></details>;
}
type O5Template={planning_only?:true;seed_requirement_seeds?:number;measure:{kind:O5Kind;area_ha:number|null;condition:string;seed_rate_seeds_per_ha?:number|null;depth_cm?:number|null;product_label?:string|null;product_rate_kg_per_ha?:number|null;gross_depth_mm?:number|null};binding:O5Binding};
type O5Feedback={fact_id:string;successor_work_fact_id:string;successor_program_fact_id:string;successor_basis_fact_id:string;resource_anchor_field_id?:string|null;resource_source_fact_id?:string|null;decision:"REVISE"|"MAINTAIN";reason:string;manager_reported_result:string;result_semantics:string};
type O5AutonomousReference={state:"LATEST_RECORDED_REFERENCE"|"SUPERSEDED"|"WITHDRAWN"|"HISTORICAL_PROGRAM"|"UNVERIFIED";candidate_id:string;plan_revision:number;latest_recorded_revision:number|null;reference_status:string;conditional_window:{start_ms:number;end_ms:number}|null;test_only:true;action_authority:false;physical_execution:false};
const autonomousReferenceLabels:Record<O5AutonomousReference["state"],string>={LATEST_RECORDED_REFERENCE:"最近记录的系统参考",SUPERSEDED:"已由新参考替代",WITHDRAWN:"系统已撤回",HISTORICAL_PROGRAM:"历史计划版本",UNVERIFIED:"参考版本待核实"};
const autonomousReferenceReasons:Record<string,string>={NO_WORK_NEEDED:"无需作业",AWAIT_QUANTITY:"等待可靠剂量",AWAIT_RESOURCE:"等待资源状态",HOLD_SHORTFALL:"资源不足，暂缓",HOLD_SHARED_RESOURCE_CONFLICT:"共享资源冲突，暂缓",AWAIT_SCIENCE_WINDOW:"等待适用科学时窗",HOLD_RESOURCE_WINDOW:"资源时窗不满足，暂缓",CONDITIONAL_SCHEDULE_REFERENCE:"有条件时窗参考"};
function validAutonomousRef(r:O5AutonomousReference){return Object.prototype.hasOwnProperty.call(autonomousReferenceLabels,r.state)&&Object.prototype.hasOwnProperty.call(autonomousReferenceReasons,r.reference_status)&&id(r.candidate_id)&&Number.isSafeInteger(r.plan_revision)&&r.plan_revision>0&&r.test_only===true&&r.action_authority===false&&r.physical_execution===false&&(r.latest_recorded_revision===null||Number.isSafeInteger(r.latest_recorded_revision)&&r.latest_recorded_revision>=r.plan_revision)&&(r.conditional_window===null||Number.isSafeInteger(r.conditional_window.start_ms)&&Number.isSafeInteger(r.conditional_window.end_ms)&&r.conditional_window.start_ms<r.conditional_window.end_ms);}
function AutonomousPlanReferences({measures,compact}:{measures:O5Saved[];compact:boolean}){
 const rows=measures.filter(w=>w.autonomous_reference),latest=rows.filter(w=>w.autonomous_reference!.state==="LATEST_RECORDED_REFERENCE"),history=rows.filter(w=>w.autonomous_reference!.state!=="LATEST_RECORDED_REFERENCE");
 if(!rows.length)return null;
 const card=(w:O5Saved)=>{const r=w.autonomous_reference!;return <article key={w.fact_id} id={compact?undefined:arrangementAnchor(w.fact_id)} tabIndex={-1} className="r2WorkSummary"><strong>{o5KindLabels[w.measure.kind]} · {autonomousReferenceLabels[r.state]}</strong><p>{autonomousReferenceReasons[r.reference_status]} · 系统参考第 {r.plan_revision} 版</p><p>参考总量：{valueText(w.summary?.declared_quantity,({SEEDS:" 粒",M3_GROSS:" m³",KG_PRODUCT:" kg"} as Record<string,string>)[w.summary?.quantity_unit??""]??"")}；不代表实际施用量。</p>{r.state==="LATEST_RECORDED_REFERENCE"&&r.conditional_window&&<p>条件时窗：{new Date(r.conditional_window.start_ms).toLocaleString("zh-CN")} 至 {new Date(r.conditional_window.end_ms).toLocaleString("zh-CN")}（非预约）</p>}{!compact&&w.source_binding&&<O5SourceDetails binding={w.source_binding}/>}<p>非实际作业、非执行授权。</p></article>;};
 return <section aria-label="系统自动形成的生产参考"><h3>系统自动形成的生产参考</h3><p>读取最近保留的系统参考；不代表服务当前在线、授权有效或工作已安排。</p>{latest.length?latest.map(card):<p>暂无可核实的最近参考。</p>}{!compact&&history.length>0&&<details><summary>历史、替代与撤回记录（{history.length}）</summary>{history.map(card)}</details>}</section>;
}
type ManualWorkRelease={semantics:"CURRENT_OBSERVED_TEST_ONLY";released_at_ms:number;reference_sha256:string;current_source_ref:string;current_source_sha256:string;current_science_result_sha256:string;seed_quality_source_ref:string;seed_quality_source_sha256:string};
type ManualWorkRequest={release?:ManualWorkRelease;semantics:"SYSTEM_REQUEST_FOR_HUMAN_EXECUTION_TEST_ONLY";qualification_ref:string;qualification_sha256:string;human_capability_ref:string;source_ref:string;requested_quantity:number;quantity_unit:"SEEDS"|"KG_PRODUCT"|"M3_GROSS";valid_until_ms:number;test_only:true;physical_execution:false;action_authority:false;real_method_qualification:false};
type ManualRequestWindow={start_ms:number;end_ms:number};
function validManualWorkRead(m:ManualWorkRequest,window:ManualRequestWindow|null|undefined,resource:string|null|undefined){
 const ref=(v:unknown)=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
 return m?.semantics==="SYSTEM_REQUEST_FOR_HUMAN_EXECUTION_TEST_ONLY"&&m.test_only===true&&m.physical_execution===false&&m.action_authority===false&&m.real_method_qualification===false&&ref(m.qualification_ref)&&isSha(m.qualification_sha256)&&ref(m.human_capability_ref)&&ref(m.source_ref)&&ref(resource)&&Number.isFinite(m.requested_quantity)&&m.requested_quantity>0&&["SEEDS","KG_PRODUCT","M3_GROSS"].includes(m.quantity_unit)&&Number.isSafeInteger(m.valid_until_ms)&&!!window&&Number.isSafeInteger(window.start_ms)&&Number.isSafeInteger(window.end_ms)&&window.start_ms<window.end_ms&&window.end_ms<=m.valid_until_ms&&(!m.release||m.release.semantics==="CURRENT_OBSERVED_TEST_ONLY"&&Number.isSafeInteger(m.release.released_at_ms)&&m.release.released_at_ms>=window.start_ms&&m.release.released_at_ms<window.end_ms&&isSha(m.release.reference_sha256)&&ref(m.release.current_source_ref)&&isSha(m.release.current_source_sha256)&&isSha(m.release.current_science_result_sha256)&&ref(m.release.seed_quality_source_ref)&&isSha(m.release.seed_quality_source_sha256));
}
function manualCompletionEvidence(m:ManualWorkRequest,window:ManualRequestWindow,date:string,quantity:string,evidence:string,now:number,completedAt?:string){
 const n=Number(quantity),day=new Date(now).toISOString().slice(0,10);
 if(!quantity.trim()||!Number.isFinite(n)||n<=0||n>m.requested_quantity||!evidence.trim()||evidence.trim().length>1000||/[\x00-\x1f\x7f]/.test(evidence)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||now>=m.valid_until_ms||date<new Date(window.start_ms).toISOString().slice(0,10)||date>new Date(window.end_ms-1).toISOString().slice(0,10)||date>day)return null;
 if(m.release){
  const t=Date.parse(completedAt??"");
  if(!completedAt||!Number.isFinite(t)||new Date(t).toISOString()!==completedAt||completedAt.slice(0,10)!==date||t<m.release.released_at_ms||t<window.start_ms||t>=window.end_ms||t>now)return null;
 }else if(completedAt!==undefined)return null;
 return {actual_quantity:n,quantity_unit:m.quantity_unit,evidence_ref:evidence.trim(),...(m.release?{completed_at:completedAt}:{})};
}
const manualUnitLabels={SEEDS:"粒",KG_PRODUCT:"kg 肥料商品",M3_GROSS:"m³ 供水"};
// A retained field-work draft is not a native assignment, delivery receipt or
// acceptance. This existing reference lane has no such verified source.
function manualRequestDeliveryReadoutV1(party:unknown){
 return {assignment:party===null?"待指派负责人":typeof party==="string"&&party.trim()?"负责人已声明（未核实指派）":"负责人未核实",delivery:"送达未核实",acceptance:"接单未核实"};
}

type O5Saved={fact_id:string;manual_request?:ManualWorkRequest;manual_request_window?:ManualRequestWindow|null;manual_request_resource_ref?:string|null;manual_request_semantics?:"SYSTEM_REQUEST_FOR_HUMAN_EXECUTION_TEST_ONLY";actual_consumption?:null;autonomous_reference?:O5AutonomousReference|null;manager_review_status?:MeasureReviewStatus|null;
 manager_review_summary?:{decision_reason:string|null;successor:{fact_id:string;window:{start_date:string;end_date:string}|null}|null};program_fact_id:string;basis_fact_id:string;measure:O5Template["measure"];summary:{declared_quantity:number|null;quantity_unit:string}|null;source_binding:O5Template["binding"]|null;capacity_comparison:{status:string;required_gross_m3:number|null;declared_daily_capacity_m3:number|null;declared_window_capacity_m3:number|null;gap_m3:number|null;actual_available_m3:null}|null;resource_review:{status:string;saved_anchor_field_id:string|null;saved_source_fact_id:string|null;current_anchor_field_id:string;current_source_fact_id:string|null};resource_anchor_field_id:string|null;resource_source_fact_id:string|null;resource_comparison:{source_fact_id:string;anchor_field_id:string;water_candidates?:{resource_id:string;name:string;facility_ref:string;source_ref:string;declared_flow_m3_per_h:number|null;window_status:string;validity_status:string;quota_status:string;required_gross_m3:number|null;reported_quota_m3:number|null;quota_period_start:string|null;quota_period_end:string|null;quota_excess_m3:number|null;actual_available_m3:null;declared_commitment_overlaps:{start:string;end:string;kind:string;source_ref:string}[]}[];stock_comparison:{status:string;required_kg:number|null;declared_count_kg:number|null;gap_kg:number|null;declared_package_count:number|null;package_unit:string|null;package_content:{quantity:number;unit:string}|null;actual_available_kg:number|null;actual_gap_kg:number|null;availability_status:string;inventory_evidence:{source_ref:string;version:string;as_of:string;valid_until:string;reserved_kg?:number;consumed_kg?:number}|null;product_identity:string};seed_comparison:{status:string;seasonal_fact_id:string|null;resource_id:string|null;lot_ref:string|null;required_seeds:number|null;declared_count_seeds:number|null;gap_seeds:number|null;actual_available_seeds:number|null;actual_gap_seeds:number|null;availability_status:string;inventory_evidence:{source_ref:string;version:string;as_of:string;valid_until:string}|null;reserved_seeds:number|null;consumed_seeds:number|null;product_identity:string}|null;personnel_equipment_candidates:{resource_id:string;name:string;kind:string;window_status:string;measure_fit?:"MEASURE_FIT_UNKNOWN"|"DECLARED_MEASURE_MATCH"|"DECLARED_MEASURE_MISMATCH";condition:string|null;skills:string[]|null;assignment:string;declared_commitment_overlaps:{start:string;end:string;kind:string;source_ref:string}[];applicable_measures:string[]|null;declared_capacity:{quantity:number;unit:string}|null}[]}|null;window:{start_date:string;end_date:string}|null;resource_need:string|null;responsible_party:string|null;reason:string;status:string;feedback:O5Feedback|null;current_sowing_candidate_comparison?:O5CurrentSowingComparison|null;current_fertilizer_candidate_comparison?:{basis_fact_id:string;resource_source_fact_id:string;window_semantics:"SAVED_WORK_DATES_SCENARIO_ONLY";action_authority:false;window:{start_date:string;end_date:string};required_kg:number|null;declared_count_kg:number|null;gap_kg:number|null;actual_available_kg:number|null;actual_gap_kg:number|null}|null;actual_result:null;action_authority:false};
type O5CurrentSowingComparison={basis_fact_id:string;resource_source_fact_id:string;window:NonNullable<O5Saved["window"]>;window_semantics:"SAVED_WORK_DATES_SCENARIO_ONLY";seed_comparison:NonNullable<NonNullable<O5Saved["resource_comparison"]>["seed_comparison"]>;action_authority:false};
type O5ProductionBasis={basis_fact_id:string;input_sha256:string;seasonal_fact_id:string|null;historical_refs:{season_id:string;fact_id:string}[];seasonal_state:string;history_state:string;science_state?:string;reassessment_required?:boolean;scientific_qualification:string};
type O5MCFT={status:string;basis_fact_id?:string;initial_storage_mm?:string|null;forecast_points?:{horizon_hour:number;target_time:string;storage_mean_mm:string;depletion_from_field_capacity_mm:string}[];semantics?:string;scientific_qualification:string;action_authority:false};
type O5Measure={code:string;status:string;source_fact_ids:string[];scientific_window:null;actual_result:null;action_authority:false;reference_candidate?:O5ReferenceCandidate;linked_work_fact_ids?:string[];sample_id?:string;feedback?:{decision:string;reason:string}|null};
type O5Selection={seasonal_fact_id:string|null;historical:{season_id:string;fact_id:string}[]};
type O5Schedule={responsible_party:string|null;declared_work_window?:{start_date:string;end_date:string};declared_resource_need?:string;resource_anchor_field_id?:string;resource_source_fact_id?:string};
const o5KindLabels:Record<O5Kind,string>={SOWING:"播种方案",BASE_FERTILIZATION:"基肥方案",TOP_DRESSING:"追肥方案",IRRIGATION:"灌溉方案"};
const o5Gaps:Record<string,[string,string]>={LOCALLY_APPLICABLE_SEED_RATE_AND_DEPTH:["适宜播种密度与深度","由当地品种、土壤及群体建立评价计算；不要求经理填写推荐值。"],SOWING_DEPTH_SOIL_TEMPERATURE:["播深土温","读取现场土温传感器或指定播深实测；用于播种条件判断。"],SEEDBED_TRAFFICABILITY:["整地与通行条件","现场核对土壤含水、压实及机械通行性；用于确定能否作业。"],APPLICABLE_WEATHER_WINDOW:["适用天气窗口","等待授权天气预报与田块时空绑定；用于确定实施时间。"],LOCALLY_CALIBRATED_NUTRIENT_REQUIREMENT:["当地适用营养需求","科学模型需当地校准、产量目标和土检；不由经理填推荐剂量。"],MINERAL_N_AND_PREVIOUS_INPUTS:["矿质氮及前期投入","已有报告和历史作业自动读取；若缺，补充实际检测及投入记录。"],FERTILIZER_PRODUCT_AND_STOCK:["肥料商品及库存","读取已登记商品、规格与盘点；仅在缺少实际库存时补充。"],QUALIFIED_ROOT_ZONE_WATER_DEMAND:["合格根区水分需求","需要适用田块状态、天气与根区水量平衡；模拟参考不能直接换算灌溉量。"],ACTUAL_WATER_AVAILABILITY_AND_EFFICIENCY:["实际供水与灌溉效率","核对已登记设施、实际供水及系统效率；声明容量不是实际可供水。"]};

// Map the existing ADR/MCFT result codes to real business inputs, without calculating or qualifying science in the UI.
const o5ScienceGaps:Record<string,{text:string;intake?:IntakeKind;panel?:FieldPanel}>={
 EXACT_PLANNED_AREA_HA:{text:"核对计划种植面积",panel:"plan"},
 EXACT_SEED_LABEL_LOT_AND_SUPPLIER:{text:"核对实际种子标签、批次和供应商",intake:"seed"},
 APPLICABLE_FAO_MATURITY_CLASS:{text:"核对原有种子熟期标识，科学适用性由系统评价",intake:"seed"},
 LOT_SEEDS_PER_PACKAGE:{text:"核对包装实际粒数"},
 LOT_FIELD_EMERGENCE_FRACTION:{text:"缺少适用的出苗率证据，不要求经理估算推荐参数"},
 SOIL_TEXTURE_AND_DRYING_ANCHORAGE_RISK:{text:"缺少适用土壤质地及播种条件评价"},
 VALID_FIELD_SOWING_CONDITION_FORECAST:{text:"系统尚缺合法、同田同季的播种环境预报"},
 LOCAL_MAIZE_METHOD_APPLICABILITY:{text:"系统尚未建立当地玉米科学方法适用性"},
 CURRENT_STAGE:{text:"当前作物生育阶段尚无合格证据"},
 NMIN_METHOD_PROFILE:{text:"核对原报告的矿质氮检测方法",panel:"data"},
 SOIL_REPORT_METHOD_PROFILE:{text:"核对原报告与检测方法标识",panel:"data"},
 SOURCE_METHOD_PROFILE:{text:"系统尚未绑定适用检测方法来源"},
 NMIN_METHOD_CROSSWALK_TO_CBGV_NMIN:{text:"科学组尚需验证原报告取样深度、萃取方法及报告单位与当地氮肥建议的等价关系；不能仅因均称矿质氮而套用。",panel:"data"},
 NMIN_0_30_CM_KG_N_HA:{text:"需要适用的0–30厘米矿质氮报告",panel:"data"},
 NMIN_0_60_CM_KG_N_HA:{text:"需要适用的0–60厘米矿质氮报告",panel:"data"},
 PREVIOUS_CROP_RESIDUE_AND_MANURE_EFFECTIVE_N:{text:"核对前茬及有机肥实际投入记录"},
 SEASON_N_INPUT_LEDGER:{text:"核对本季已有养分投入记录"},
 PRIOR_YEARS_SLURRY_M3_HA_YEAR:{text:"核对往年液态粪肥实际投入记录"},
 SINGLE_N_FERTILIZER_LABEL:{text:"核对实际氮肥商品、标签及已认可的有效氮折算依据。浓度不等于有效比例，无需经理估算折算参数。",panel:"resources"},
 SINGLE_P_FERTILIZER_LABEL:{text:"需要实际磷肥商品及标签记录",panel:"resources"},
 PAIRED_P_AL_AND_P_CACL2_0_10CM:{text:"需要适用的0–10厘米成对磷检测报告",panel:"data"},
 K_CACL2_0_10CM:{text:"需要适用的0–10厘米钾检测报告",panel:"data"},
 LOCAL_P_AL_AND_P_CACL2:{text:"需要当地适用磷检测报告",panel:"data"},
 LOCAL_K_TEST_AND_CALIBRATION:{text:"需要当地适用钾检测及科学校准",panel:"data"},
 COMPLETE_PLACEMENT_SPECIFIC_NUTRIENT_LEDGER:{text:"核对实际养分投入及施用位置记录"},
 REGION_UNRESOLVED:{text:"系统尚未取得适用地区识别结果"},
 LOCAL_SOWING_SOURCE_NOT_CATALOGUED:{text:"系统尚未匹配当地播种知识来源"},
 SOURCE_RIGHTS_NOT_ESTABLISHED:{text:"系统尚未核实知识来源使用权"},
 LOCAL_REFERENCE_DOMAIN_NOT_ESTABLISHED:{text:"当地参考方法适用性尚未确认"},
 REFERENCE_SCOPE_NOT_ESTABLISHED:{text:"当前地区、作物用途或方法尚未满足参考范围"},
 CROP_OR_PRODUCT_OUTSIDE_REFERENCE:{text:"当前作物或用途不在已支持的科学参考范围"},
 EXACT_MCFT_REFERENCE_UNAVAILABLE:{text:"尚缺同田同季根区状态、72小时预报及水力支持。核对田块、作物季和已有环境资料；天气网格或卫星影像不能替代根区水分。",panel:"land"},
 ROOT_ZONE_SUPPORT_NOT_COMPARABLE:{text:"需要可溯源的根区水分、实际根深及适用田间持水量/萎蔫点依据。区域土壤估算不能直接当作实测参数。",panel:"data"},
 VALID_DAILY_MCFT_POINTS_REQUIRED:{text:"尚缺合格逐日水量平衡输入"},
 STAGE_ET0_OR_DEPLETION_NOT_COMPARABLE:{text:"生育期、参考蒸散或根区亏缺证据尚未满足计算条件"},
 DAILY_TIME_SUPPORT_INVALID:{text:"可用水量平衡资料的日期或有效期与当前计划不匹配；请先核对田块和作物季",panel:"data"}
};
type O5CurrentScience={status:string;input_sha256?:string;reference_summary?:ProductionReferenceSummary|null;irrigation_method_comparison?:{review_before:string;plan_daily_limit_mm:number|null;options:{method:string;facility_ref:string;gross_upper_bound_mm:number;gross_upper_bound_m3:number;declared_capacity_m3:number|null;declared_capacity_gap_m3:number|null;plan_daily_limit_gap_mm:number|null}[]}|null;persisted:false;action_authority:false;production_eligible?:false;test_only?:true;decision_time?:string;selection?:O5Selection;science_selection?:{role:string;ref:string;sha256:string}[]|null;soil_report?:ReportRef|null;soil_status?:string;source_catalog_version?:string|null;source_catalog_sha256?:string|null;source_artifact_status?:string|null;source_routes?:Record<string,{status:string;source_id:string|null;source_url:string|null;source_locator:string|null;source_rights:string;source_rights_basis:string|null;source_rights_locator?:string|null;source_attribution:string|null;consumer_scope?:{nitrogen?:string[];phosphorus?:string[];potassium?:string[];grain_potassium?:string}|null;method_crosswalk_status?:string|null;method_crosswalk_required?:string|null;method_profiles?:{id:string;lab:string;extractant:string;sample_condition?:string;soil_solution_ratio?:string;analytes:string;output:string;source_url:string;source_locator:string;license:string;evidence_scope:string}[];scientific_applicability:string;production_eligible:boolean}>|null;candidates?:{candidate_id:string;measure:O5Template["measure"];seed_requirement_seeds?:number;action_authority:false}[];results?:Record<string,{status:string;reason:string|null;reasons?:string[];missing_inputs:string[]}>};
type SeasonalBaseline={semantics:"SEASONAL_SCIENCE_BASELINE_REFERENCE_ONLY";program_fact_id:string;season_id:string;crop_code:string;planned_area_ha:number|null;season_start:string|null;season_end:string|null;decision_time:string|null;input_sha256:string|null;status:string;reference_candidate_count:number;optimization_status:"NO_COMPARABLE_SCIENTIFIC_YIELD_COST_OUTCOMES";resource_comparison:"SEPARATE_NOT_A_PRECONDITION";selected_optimum:null;season_total:null;test_only:true;production_eligible:false;action_authority:false;phases:{phase:string;steps:{kind:string;status:string;candidates:{candidate_id:string;measure:O5Template["measure"];total_reference_quantity:number|null;quantity_unit:"SEEDS"|"KG_PRODUCT"|"M3_GROSS";quantity_scope:"REFERENCE_MEASURE_ONLY_NOT_SEASON_TOTAL";action_authority:false}[]}[]}[]};
function SeasonalScienceBaselineView({baseline,preview,previewCandidates,program,period,compact=false}:{compact?:boolean;baseline:SeasonalBaseline|undefined;preview:O5CurrentScience|undefined;previewCandidates:O5CurrentScience["candidates"]|null;program:Program;period:O5Plan["season_period"]}){
 const labels:Record<string,string>={PREPARATION:"整地与资料",SOWING:"播种与基肥",CROP_MANAGEMENT:"田间管理",HARVEST:"收获",BASE_FERTILIZATION:"基肥",TOP_DRESSING:"追肥",IRRIGATION:"灌溉",PLANT_PROTECTION:"植保"};
 const stepLabel=(kind:string)=>kind==="SOWING"?"播种":labels[kind]??"待评价环节";
 const phaseKeys=["PREPARATION","SOWING","CROP_MANAGEMENT","HARVEST"];
 const expectedSteps=[[],["SOWING","BASE_FERTILIZATION"],["TOP_DRESSING","IRRIGATION","PLANT_PROTECTION"],["HARVEST"]];
 const valid=!!baseline&&baseline.semantics==="SEASONAL_SCIENCE_BASELINE_REFERENCE_ONLY"&&baseline.program_fact_id===program.fact_id&&baseline.season_id===program.payload.season_id&&baseline.crop_code===program.payload.crop_code&&baseline.season_start===period.start_date&&baseline.season_end===period.end_date&&baseline.planned_area_ha===(program.payload.targets?.planned_area_ha??null)&&baseline.test_only===true&&baseline.production_eligible===false&&baseline.action_authority===false&&baseline.selected_optimum===null&&baseline.season_total===null&&baseline.optimization_status==="NO_COMPARABLE_SCIENTIFIC_YIELD_COST_OUTCOMES"&&baseline.resource_comparison==="SEPARATE_NOT_A_PRECONDITION"&&Array.isArray(baseline.phases)&&baseline.phases.length===phaseKeys.length&&baseline.phases.every((p,i)=>p.phase===phaseKeys[i]&&Array.isArray(p.steps)&&sourceJson(p.steps.map(s=>s.kind))===sourceJson(expectedSteps[i])&&p.steps.every(s=>Array.isArray(s.candidates)&&s.candidates.every(c=>c.action_authority===false&&c.measure.kind===s.kind&&c.quantity_scope==="REFERENCE_MEASURE_ONLY_NOT_SEASON_TOTAL"&&["SEEDS","KG_PRODUCT","M3_GROSS"].includes(c.quantity_unit)&&(c.total_reference_quantity===null||typeof c.total_reference_quantity==="number"&&Number.isFinite(c.total_reference_quantity)&&c.total_reference_quantity>=0))));
 const rows=valid?baseline!.phases.flatMap(p=>p.steps.flatMap(s=>s.candidates)):[];
 const current=valid&&!!previewCandidates&&!!preview&&baseline!.input_sha256===preview.input_sha256&&baseline!.decision_time===preview.decision_time&&rows.length===baseline!.reference_candidate_count&&rows.length===previewCandidates.length&&new Set(rows.map(c=>c.candidate_id)).size===rows.length&&rows.every(c=>previewCandidates.some(p=>p.candidate_id===c.candidate_id&&p.action_authority===false&&sourceJson(p.measure)===sourceJson(c.measure)));
 const qLabel={SEEDS:" 粒",KG_PRODUCT:" kg 商品",M3_GROSS:" m³ 毛水量"};
 const phaseCards=valid&&baseline!.phases.map(ph=><article key={ph.phase}><h4>{labels[ph.phase]}</h4>{ph.phase==="PREPARATION"&&<p>依据当前田块、作物季、计划目标与获准科学资料进行评价；无需先登记库存。</p>}
 {ph.steps.map(st=><div key={st.kind}><strong>{stepLabel(st.kind)}</strong>{current&&st.candidates.length?st.candidates.map(c=><div key={c.candidate_id}><p>{c.candidate_id==="N_BASE_REFERENCE"?"氮素参考":c.candidate_id==="P_BASE_REFERENCE"?"磷素参考":"科学参考"}：{valueText(c.total_reference_quantity,qLabel[c.quantity_unit])}（单项需求参考）</p>
 {c.measure.kind==="SOWING"?<p>密度 {valueText(c.measure.seed_rate_seeds_per_ha," 粒/ha")}；深度 {valueText(c.measure.depth_cm," cm")}</p>:c.measure.kind==="IRRIGATION"?<p>本次参考深度 {valueText(c.measure.gross_depth_mm," mm")}</p>:<p>商品 {c.measure.product_label??"待匹配"}；用量 {valueText(c.measure.product_rate_kg_per_ha," kg/ha")}</p>}</div>):<p>{st.kind==="HARVEST"||st.kind==="PLANT_PROTECTION"?"尚无适用的科学计算入口，保持待评价。":"当前缺少适用科学候选或依据待重新核对。"}</p>}</div>)}</article>);
 return <section aria-label="第一层：整季科学基准方案" className="r2WorkSummary"><h3>第一层：整季科学基准方案</h3>
 <p>先确定生产需求，再比较库存、人机、供水和预算。这里不受已有资源登记限制，也不批准作业。</p>
 {!compact&&<p>作物：{cropName(program.payload.crop_code)}；计划面积 {valueText(program.payload.targets?.planned_area_ha??null," ha")}；生产季 {period.start_date??"待定"} 至 {period.end_date??"待定"}。</p>}
 {!compact&&<p>经理生产目标：{program.payload.crop_selection?.business_objective==="IMPROVE_PROFIT"?"改善经营收益":program.payload.crop_selection?.business_objective==="ACHIEVE_PRODUCTION_TARGET"?"实现生产目标":"按现有生产目标"}；目标单产 {valueText(program.payload.targets?.yield_kg_per_ha??null," kg/ha")}（声明目标，不是预测）。</p>}
 {current&&preview?.reference_summary?.effective_n_range_kg_ha&&<p>科学有效氮需求参考 {valueText(preview.reference_summary.effective_n_range_kg_ha[0],"")}–{valueText(preview.reference_summary.effective_n_range_kg_ha[1]," kg N/ha")}；不依赖已有肥料库存。</p>}
 {current&&preview?.reference_summary?.phosphorus_potassium?.remaining_row_p2o5_kg_ha!=null&&<p>科学行施磷参考 {valueText(preview.reference_summary.phosphorus_potassium.remaining_row_p2o5_kg_ha," kg P₂O₅/ha")}，并非全季施肥总量。</p>}
 {current&&baseline!.decision_time&&<p>科学依据计算时点：{new Date(baseline!.decision_time).toLocaleString("zh-CN")}；原计划决策时点需经理明确保存。</p>}
 <p role="status">{current&&rows.length?("已有 "+rows.length+" 项科学参考候选，尚未形成完整整季最优方案。"):"当前暂无可核对的科学基准候选，需求保留待评价。"}</p>
 <p>收益最优暂未评价：缺少可比较、可信的产量收益和成本预测。不同候选及不同养分不能直接相加；单项灌溉参考量不等于全季需水量。</p>
 {compact&&valid?<details className="gxBaselineDetails"><summary>按阶段查看科学需求（{baseline!.phases.length} 个阶段）</summary><div className="gxBaselinePhases">{phaseCards}</div></details>:phaseCards}
 <p>下一步：对照后面的科学依据，保存当前决策时点并选择候选；第二层的实际资源比较独立进行。</p></section>;
}
type O5AutonomousStatus={environment_reference?:AutonomousWeatherReferenceV1;lane?:"NATIVE_SIMULATION_TEST_ONLY"|"ISOLATED_MODEL_TEST_ONLY";model_receipt?:{operation_count?:number;water_m3:number;estimated_cost:number;currency:"EUR"|"CNY";actual_cost:null;native_receipt:false};state:"WAIT"|"REVIEW_REQUIRED"|"AWAITING_AUTHORIZATION"|"STOPPED";reason:string;checked_at_ms:number;next_check_at_ms:number|null;recorded_revision:number;freshness:"LAST_RECORDED"|"CHECK_OVERDUE"|"AUTHORIZATION_WINDOW_ENDED"|"STOPPED";test_only:true;action_authority:false;physical_execution:false};
function AutonomousStatusSummary({status,referenceOnly=false}:{status:O5AutonomousStatus|undefined;referenceOnly?:boolean}){
 const [now,setNow]=React.useState(Date.now);React.useEffect(()=>{if(!status)return;setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),5000);return()=>clearInterval(timer);},[status]);
 if(!status||status.test_only!==true||status.action_authority!==false||status.physical_execution!==false||!Number.isSafeInteger(status.checked_at_ms)||status.checked_at_ms<=0||!Number.isSafeInteger(status.recorded_revision)||status.recorded_revision<1)return null;
 const labels:Record<O5AutonomousStatus["state"],string>={WAIT:"等待下次检查",REVIEW_REQUIRED:"系统正在核对生产条件",AWAITING_AUTHORIZATION:"等待必要授权",STOPPED:"自主运行已停止"};
 const freshness:Record<O5AutonomousStatus["freshness"],string>={LAST_RECORDED:"最近记录",CHECK_OVERDUE:"检查已逾期，尚未确认运行",AUTHORIZATION_WINDOW_ENDED:"授权时段已结束",STOPPED:"已经停止"};
 const reasons:Record<string,string>={PUBLIC_ENVIRONMENT_REFERENCE_ONLY_RECHECK:"已取得公共资料参考，系统持续复查",PUBLIC_ENVIRONMENT_UNAVAILABLE_RECHECK:"公共天气资料待核，系统自动复查",BELOW_REFERENCE_THRESHOLD_RECHECK:"按上次有效判断，水分亏缺未达到灌溉阈值，暂不需要灌溉",NO_APPLICABLE_CURRENT_IRRIGATION_REFERENCE:"尚无适用的灌溉依据，暂不能判断是否需要灌溉",IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED:"已有灌溉参考，建议用量仍待核实",CURRENT_SCIENCE_UNAVAILABLE:"适用科学来源暂不可用，系统等待并自动复查",CURRENT_PLAN_REFERENCE_UNAVAILABLE:"当前计划参考尚不可用，系统自动复查",NO_APPLICABLE_CURRENT_REFERENCE_RECHECK:"尚无适用的当前生产参考，继续复查",CURRENT_REFERENCES_NO_WORK_NEEDED_RECHECK:"当前参考无需安排工作，继续复查",CURRENT_REFERENCE_WINDOW_NOT_OPEN:"当前参考时段未开放，继续等待",CURRENT_REFERENCE_CONDITIONS_UNESTABLISHED:"科学或资源参考条件尚未齐备，继续复查",CURRENT_REFERENCE_CANDIDATES_READ_ONLY:"已取得当前生产参考候选，仅供复查，不安排作业",SOURCE_OR_CONNECTION_UNAVAILABLE:"数据或设备连接不可用",AMBIGUOUS_IRRIGATION_REFERENCE:"存在冲突参考",REQUIRES_VERIFIED_RESOURCE_AND_EXECUTION_AUTHORITY:"需要核实资源和执行授权",APPROVAL_EXPIRED:"授权已到期",AUTHORITY_REVOKED:"授权已撤回",AUTHORITY_REVOKED_OR_WINDOW_ENDED:"授权撤回或到期",PROGRAM_NOT_OPEN:"原生产计划未开放"};
 if(!Object.prototype.hasOwnProperty.call(labels,status.state)||!Object.prototype.hasOwnProperty.call(freshness,status.freshness))return null;
 const next=Number.isSafeInteger(status.next_check_at_ms)&&status.next_check_at_ms!>=status.checked_at_ms?status.next_check_at_ms:null;
 const displayFreshness=status.freshness==="LAST_RECORDED"&&next!==null&&now>next+5000?"CHECK_OVERDUE":status.freshness;
 return <section className="gxAutonomousStatusSummary" aria-label="系统自主运行状态"><h3>系统自主运行</h3><p><strong>{freshness[displayFreshness]}：{labels[status.state]}</strong></p><p>{reasons[status.reason]??"请核对当前条件"}；上次检查 {new Date(status.checked_at_ms).toLocaleString("zh-CN")}。</p>{next!==null&&displayFreshness==="LAST_RECORDED"&&<p>计划下次检查 {new Date(next).toLocaleString("zh-CN")}</p>}<p>{referenceOnly||status.environment_reference?"隔离公共环境资料复查（无作业授权）":status.lane==="ISOLATED_MODEL_TEST_ONLY"?"隔离设备模型（无原生回执）":"隔离原生运行记录"}，非实际执行授权或实时在线证明。</p>{!referenceOnly&&!status.environment_reference&&status.lane==="ISOLATED_MODEL_TEST_ONLY"&&status.model_receipt?.actual_cost===null&&status.model_receipt.native_receipt===false&&Number.isFinite(status.model_receipt.water_m3)&&Number.isFinite(status.model_receipt.estimated_cost)&&["EUR","CNY"].includes(status.model_receipt.currency)&&<p aria-label="模拟作业结果">{status.model_receipt.operation_count!==undefined?`累计 ${status.model_receipt.operation_count} 次模拟作业；`:""}模拟作业用水 {valueText(status.model_receipt.water_m3," m³")}，情景估算成本 {valueText(status.model_receipt.estimated_cost," "+status.model_receipt.currency)}；实际用水、实际费用均未取得。</p>}</section>;
}
type SimulatedEnvironment={status:string;source_lane:"SIMULATED_DEV_ONLY";test_only:true;production_hold:true;physical_execution:false;action_authority:false;observations:{metric:string;unit:string;value:number;modeled_day:string;observed_at_ms:number;source_fact_ref:string;source_fact_sha256:string;admission_sha256:string}[]};
function TrialEnvironmentSummary({environment,monitor=false}:{environment?:SimulatedEnvironment|null;monitor?:boolean}){
 const allowed:Record<string,{name:string;unit:string;show:(x:number)=>string}>={daily_min_temp_f:{name:"日最低气温",unit:"degF",show:x=>((x-32)*5/9).toFixed(1)+" °C"},daily_max_temp_f:{name:"日最高气温",unit:"degF",show:x=>((x-32)*5/9).toFixed(1)+" °C"},soil_temperature:{name:"土壤温度",unit:"celsius",show:x=>x.toFixed(1)+" °C"},soil_moisture:{name:"土壤含水率",unit:"%VWC",show:x=>x.toFixed(1)+" %"}};
 const rows=environment?.test_only===true&&environment.source_lane==="SIMULATED_DEV_ONLY"&&environment.physical_execution===false&&environment.action_authority===false&&Array.isArray(environment.observations)?environment.observations.filter(x=>(allowed[x.metric]?.unit===x.unit||x.metric==="soil_moisture"&&x.unit==="percent")&&Number.isFinite(x.value)&&/^raw_[a-f0-9]{64}$/.test(x.source_fact_ref)&&/^[a-f0-9]{64}$/.test(x.source_fact_sha256)):[];
 const latest=Object.keys(allowed).flatMap(metric=>rows.filter(x=>x.metric===metric).slice(0,1));
 const days=[...new Set(rows.filter(x=>x.metric.startsWith("daily_")).map(x=>x.modeled_day))].sort().reverse();
 return <section aria-label="模拟设备观测" className="gxTrialEnvironment"><h4>模拟设备观测</h4><p>数据来自同一自主试运行已核验的模拟设备，不是真实田间实测或公开预报。</p>{latest.length?<div className="r2Metrics gxTrialMetrics">{latest.map(x=><div key={x.metric}><span>{allowed[x.metric].name} · {x.modeled_day}</span><strong>{allowed[x.metric].show(x.value)}</strong></div>)}</div>:<p>尚未取得设备回执；授权启动后系统自行采集。</p>}{monitor&&days.length>0&&<details><summary>最近 {days.length} 个模拟气象日期</summary><table><thead><tr><th>日期</th><th>日最低</th><th>日最高</th></tr></thead><tbody>{days.map(day=><tr key={day}><td>{day}</td>{["daily_min_temp_f","daily_max_temp_f"].map(metric=>{const row=rows.find(x=>x.metric===metric&&x.modeled_day===day);return <td key={metric}>{row?allowed[metric].show(row.value):"未知"}</td>})}</tr>)}</tbody></table></details>}{monitor&&<p>此模拟场景没有卫星影像和公共天气预报；不将模型日温冒充真实来源。</p>}</section>;
}
type ProductTrialLifecycle={
 simulated_environment?:SimulatedEnvironment|null;reference_only?:boolean;generic_modeled_irrigation?:boolean;generic_modeled_sowing?:boolean;generic_capability_kinds?:string[]|null;generic_modeled_harvest?:boolean;generic_model_combined?:boolean;generic_harvest_max_operations?:number|null;generic_harvest_max_total_kg?:number|null;generic_harvest_cost_semantics?:"UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY"|null;generic_model_max_cost?:number|null;generic_model_currency?:"EUR"|"CNY"|null;continuous_reference?:boolean;manual_work_request?:boolean;manual_work_request_scope?:{kind:"SOWING";quantity_unit:"SEEDS";max_quantity:number;approval_ref:string;semantics:"TEST_ONLY_HUMAN_WORK_REQUEST_SCOPE_NOT_EXECUTION_AUTHORITY";physical_execution:false;action_authority:false;test_only:true;production_hold:true}|null;manual_request_review?:{semantics:"RECORDED_CHECKPOINT_NOT_EXECUTION_AUTHORITY";status:"MANUAL_WORK_REQUESTS_RECHECKED"|"REFERENCE_DRAFT_HELD";checkpoint_revision:number;checked_at_ms:number;next_check_at_ms:number|null;retained_sowing_arrangement:{basis_fact_id:string;plan_semantic_sha256:string}|null;work_ids:string[];holds:{candidate_id:string|null;reason:string}[];verified_modeled_effects?:{status:"MODELED_EFFECT_VERIFIED_NOT_ACTUAL";semantics:"INDEPENDENT_MODELED_MANUAL_WORK_EFFECT_NOT_ACTUAL_OPERATING_FACT";work_id:string;worker_receipt?:{receipt_fact_id:string;assignment_id:string;worker_actor_id:string;proof_sha256:string};modeled_quantity:number;quantity_unit:"SEEDS";operation_completed_at_ms:number;actual_quantity:null;actual_cost:null;actual_operating_fact_written:false;test_only:true;production_hold:true;physical_execution:false;action_authority:false}[];actual_consumption:null;actual_operating_result:null;test_only:true;production_hold:true;physical_execution:false;action_authority:false}|null;readiness_only?:boolean;background_running?:false;readiness_checked_at_ms?:number;next_suggested_check_at_ms?:number;engineering_contract_only?:boolean;
 program_fact_id:string;state:"NOT_ADMITTED"|"NOT_STARTED"|"STARTING"|"RUNNING"|"STOPPING"|"STOPPED"|"HOLD";reason:string|null;
 eligible:boolean;max_runtime_ms:number|null;max_model_water_m3:number|null;max_model_operations?:number|null;valid_until_ms:number|null;checkpoint:O5AutonomousStatus|null;
 work_limits?:{candidate_id:"SOWING_REFERENCE"|"N_BASE_REFERENCE"|"P_BASE_REFERENCE"|"TEST_ONLY_N_TOP_WORK"|"TEST_ONLY_HARVEST_WORK";kind:"SOWING"|"BASE_FERTILIZATION"|"TOP_DRESSING_SIMULATION"|"HARVEST_SIMULATION";quantity_unit:"SEEDS"|"KG_PRODUCT"|"KG_HARVEST_CAPACITY";engineering_source_ref?:string;model_qualification?:"MODEL_N_TOP_WINDOW"|"MODEL_SOWING_SOURCE";real_method_qualification?:false;qualification?:"ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC";scientific_qualification?:"NOT_ESTABLISHED";quantity_semantics?:"SIMULATED_CAPACITY_NOT_HARVEST_MASS"|"SIMULATED_CONTRACT_QUANTITY_NOT_ACTUAL_CONSUMPTION";max_quantity:number;currency:"EUR"|"CNY";max_cost:number}[]|null;
 harvest_observation_limit?:number|null;
 scenario_progress?:{calendar_sha256:string;completed_events:number;modeled_day:string|null;modeled_sowing_day:string|null;actual_sowing_day:null;thermal_reference:{stage:string|null;accumulated_lower_gdu:number;accumulated_upper_gdu:number;logical_as_of:string;result_sha256:string}|null;review_holds?:{review:"N_TOP"|"HARVEST";modeled_day:string;reason:string;resolved_by_later_reference:boolean;action_authority:false}[];topdressing_schedule_established:false;topdressing_review_reference?:{status:"CONDITIONAL_REVIEW_SLOT";modeled_day:string;reference_quantity:number;quantity_unit:"KG_PRODUCT";review_sha256:string;application_schedule_established:false;action_authority:false}|null;harvest_schedule_established:false;harvest_technical_reference?:{status:"TECHNICAL_HARVEST_REVIEW";logical_day:string;moisture_upper_bound_pct:number;technical_review_interval:{start:string;end:string};result_sha256:string;harvest_schedule_established:false;action_authority:false}|null;test_only:true;physical_execution:false}|null;
 harvest_results?:{receipt_id:string;batch_ref:string;mass_kg:number;moisture_pct:number;modeled_revenue:{currency:"EUR"|"CNY";modeled_total:number}|null;actual_harvest_kg:null;actual_revenue:null;maturity_established:false;harvest_schedule_established:false;action_authority:false;test_only:true}[];
 work_results?:{candidate_id:string;kind:"SOWING"|"BASE_FERTILIZATION"|"TOP_DRESSING_SIMULATION"|"HARVEST_SIMULATION";quantity:number;quantity_unit:"SEEDS"|"KG_PRODUCT"|"KG_HARVEST_CAPACITY";qualification?:"ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC";model_qualification?:"MODEL_N_TOP_WINDOW"|"MODEL_SOWING_SOURCE"|"MODEL_SYNCHRONIZED_SOWING_SIDE_BAND_P";real_method_qualification?:false;engineering_contract_sha256?:string;scientific_timing_established?:false;scientific_qualification?:"NOT_ESTABLISHED";quantity_semantics?:"SIMULATED_CAPACITY_NOT_HARVEST_MASS"|"SIMULATED_CONTRACT_QUANTITY_NOT_ACTUAL_CONSUMPTION";actual_harvest_mass_kg?:null;modeled_cost:number;currency:"EUR"|"CNY";actual_cost:null;actual_quantity:null;native_receipt:false;test_only:true;joint_side_band_p?:{candidate_id:"P_BASE_REFERENCE";quantity:number;quantity_unit:"KG_PRODUCT";modeled_cost:number;currency:"EUR"|"CNY";actual_cost:null;actual_quantity:null;actual_consumption:false;synchronized_operation:true}}[];
 work_pending?:boolean;
 references:{candidate_id:string;phase:string;status:string;required_quantity:number|null;quantity_unit:string|null;shortfall_quantity:number|null;action_authority:false;qualification?:"ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC";scientific_qualification?:"NOT_ESTABLISHED";scientific_timing_established?:false;quantity_semantics?:"SIMULATED_CAPACITY_NOT_HARVEST_MASS"|"SIMULATED_CONTRACT_QUANTITY_NOT_ACTUAL_CONSUMPTION"}[];outcome:{status:string;reason:string|null}|null;
 test_only:true;production_hold:true;physical_execution:false;action_authority:false;
};
function validSowingLimits(x:ProductTrialLifecycle){
 const kinds=x.generic_capability_kinds??[],limits=x.work_limits??[],joint=kinds.includes("P_SIDE_BAND_SYNC"),band=kinds.includes("SPRING_BAND_N"),water=x.generic_modeled_irrigation===true,harvest=x.generic_modeled_harvest===true;
 const expected=["SOWING",...(band?["SPRING_BAND_N"]:[]),...(joint?["P_SIDE_BAND_SYNC"]:[]),...(water?["IRRIGATION"]:[]),...(harvest?["HARVEST"]:[])];
 if(kinds.length>0&&expected.length<2||(kinds.length===0?(joint||band||water||harvest):kinds.length!==expected.length||new Set(kinds).size!==kinds.length||!expected.every(k=>kinds.includes(k))))return false;
 if(limits.length!==1+Number(band)+Number(joint))return false;
 const sow=limits.find(w=>w.candidate_id==="SOWING_REFERENCE"),n=limits.find(w=>w.candidate_id==="N_BASE_REFERENCE"),p=limits.find(w=>w.candidate_id==="P_BASE_REFERENCE");
 return !!sow&&sow.kind==="SOWING"&&sow.quantity_unit==="SEEDS"&&sow.model_qualification==="MODEL_SOWING_SOURCE"&&sow.real_method_qualification===false&&Number.isSafeInteger(sow.max_quantity)&&sow.max_quantity>0&&(!band||!!n&&n.kind==="BASE_FERTILIZATION"&&n.quantity_unit==="KG_PRODUCT"&&Number.isFinite(n.max_quantity)&&n.max_quantity>0)&&(!joint||!!p&&p.kind==="BASE_FERTILIZATION"&&p.quantity_unit==="KG_PRODUCT"&&Number.isFinite(p.max_quantity)&&p.max_quantity>0);
}
function checkedProductTrialV1(x:ProductTrialLifecycle,program:Program){if(x.program_fact_id!==program.fact_id||x.test_only!==true||x.production_hold!==true||x.physical_execution!==false||x.action_authority!==false)throw Error("当前计划自主运行范围不符");
  const sow=x.generic_modeled_sowing===true,water=x.generic_modeled_irrigation===true,harvest=x.generic_modeled_harvest===true,mixedSowing=sow&&(water||harvest),partition=x.generic_model_combined===true;
  if(mixedSowing&&x.eligible&&(!x.generic_capability_kinds?.includes("SOWING")||water&&harvest&&!partition))throw Error("组合模拟能力授权范围不符");
  if(x.reference_only===true&&(x.eligible&&(x.max_model_operations!==0||x.max_model_water_m3!==0||!!x.work_limits?.length||(x.harvest_observation_limit??0)!==0)||!!x.work_results?.length||!!x.harvest_results?.length||!!x.scenario_progress||!!x.simulated_environment||!!x.checkpoint?.model_receipt||(!x.continuous_reference&&!!x.references?.length)||x.references?.some(r=>r.action_authority!==false)||x.work_pending))throw Error("资料参考范围不符");
  if(x.generic_modeled_irrigation===true&&(x.reference_only===true||x.continuous_reference===true||x.eligible&&(!Number.isFinite(x.generic_model_max_cost)||x.generic_model_max_cost!<0||!["EUR","CNY"].includes(x.generic_model_currency??"")||!Number.isFinite(x.max_model_water_m3)||x.max_model_water_m3!<=0||!Number.isSafeInteger(x.max_model_operations)||x.max_model_operations!<1||x.max_model_operations!>32)||!sow&&!!x.work_limits?.length||!harvest&&(x.harvest_observation_limit??0)!==0||harvest&&!partition))throw Error("通用模拟能力授权范围不符");
  if(sow&&(x.reference_only===true||x.manual_work_request===true||!water&&!!x.checkpoint?.model_receipt||
   x.eligible&&(!water&&(x.max_model_water_m3!==0||x.max_model_operations!==0)||!validSowingLimits(x))))throw Error("独立模拟播种许可范围不符");
  if(x.work_results?.some(r=>r.joint_side_band_p?!(r.candidate_id==="SOWING_REFERENCE"&&r.kind==="SOWING"&&r.model_qualification==="MODEL_SYNCHRONIZED_SOWING_SIDE_BAND_P"&&r.real_method_qualification===false&&r.joint_side_band_p.candidate_id==="P_BASE_REFERENCE"&&r.joint_side_band_p.quantity_unit==="KG_PRODUCT"&&Number.isFinite(r.joint_side_band_p.quantity)&&r.joint_side_band_p.quantity>0&&Number.isFinite(r.joint_side_band_p.modeled_cost)&&r.joint_side_band_p.modeled_cost>=0&&r.joint_side_band_p.actual_cost===null&&r.joint_side_band_p.actual_quantity===null&&r.joint_side_band_p.actual_consumption===false&&r.joint_side_band_p.synchronized_operation===true):r.model_qualification==="MODEL_SYNCHRONIZED_SOWING_SIDE_BAND_P"||r.candidate_id==="P_BASE_REFERENCE"))throw Error("同期模拟播种施磷回执范围不符");
  if(harvest&&(water&&!partition||x.reference_only===true||x.continuous_reference===true||x.manual_work_request===true||!sow&&(!!x.work_limits?.length||!!x.work_results?.length)||!water&&!!x.checkpoint?.model_receipt||
   x.eligible&&(!water&&(x.max_model_operations!==0||x.max_model_water_m3!==0)||!Number.isSafeInteger(x.generic_harvest_max_operations)||x.generic_harvest_max_operations!<1||x.generic_harvest_max_operations!>16||!Number.isSafeInteger(x.generic_harvest_max_total_kg)||x.generic_harvest_max_total_kg!<=0||x.generic_harvest_max_total_kg!>1e9||x.generic_harvest_cost_semantics!=="UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY"||!Number.isSafeInteger(x.harvest_observation_limit)||x.harvest_observation_limit!<x.generic_harvest_max_operations!)))throw Error("独立模拟收获授权范围不符");
  if(x.continuous_reference===true&&x.reference_only!==true)throw Error("连续参考不得授权作业");
  if(x.manual_work_request===true&&(x.reference_only!==true||x.continuous_reference!==true||x.eligible&&(x.max_model_operations!==0||x.max_model_water_m3!==0)))throw Error("独立人工请求仅能在零自动作业参考入口运行");
  const scope=x.manual_work_request_scope,review=x.manual_request_review;
  if(scope&&(x.manual_work_request!==true||scope.kind!=="SOWING"||scope.quantity_unit!=="SEEDS"||!Number.isSafeInteger(scope.max_quantity)||scope.max_quantity<=0||typeof scope.approval_ref!=="string"||!id(scope.approval_ref)||scope.semantics!=="TEST_ONLY_HUMAN_WORK_REQUEST_SCOPE_NOT_EXECUTION_AUTHORITY"||scope.test_only!==true||scope.production_hold!==true||scope.physical_execution!==false||scope.action_authority!==false))throw Error("独立人工作业请求范围不符");
  if(review&&(x.manual_work_request!==true||x.state!=="RUNNING"||review.semantics!=="RECORDED_CHECKPOINT_NOT_EXECUTION_AUTHORITY"||review.test_only!==true||review.production_hold!==true||review.physical_execution!==false||review.action_authority!==false||review.actual_consumption!==null||review.actual_operating_result!==null||review.checkpoint_revision!==x.checkpoint?.recorded_revision||!Array.isArray(review.work_ids)||!Array.isArray(review.holds)||review.holds.some(h=>!h||typeof h.reason!=="string")))throw Error("人工请求复查范围不符");
  if(x.readiness_only===true&&(x.eligible||x.background_running!==false||x.state!=="NOT_ADMITTED"||x.reference_only!==true||x.continuous_reference===true||x.checkpoint!==null||x.valid_until_ms!==null||x.max_model_operations!==0||x.max_model_water_m3!==0||!Number.isSafeInteger(x.readiness_checked_at_ms)||!Number.isSafeInteger(x.next_suggested_check_at_ms)||x.next_suggested_check_at_ms!<=x.readiness_checked_at_ms!))throw Error("自主运行准备状态不符");
  return x;}
function AutonomousProductTrialPanel({field,program,transport,disabled,resultsOnly=false,workOnly=false,monitorOnly=false,hideNotAdmitted=false,existingStatus,onActiveChange,onOpenScience,onOpenRun,onTrialPresence}:{field:string;program:Program;transport:ManagerTransport;disabled:boolean;resultsOnly?:boolean;workOnly?:boolean;monitorOnly?:boolean;hideNotAdmitted?:boolean;onOpenRun?:()=>void;onTrialPresence?:(present:boolean)=>void;existingStatus?:O5AutonomousStatus;onActiveChange?:(active:boolean)=>void;onOpenScience?:()=>void}){
 const path="/api/v1/manager/fields/"+encodeURIComponent(field)+"/programs/"+encodeURIComponent(program.payload.program_id)+"/autonomous-trial";
 const [state,setState]=React.useState<ProductTrialLifecycle|null>(null),[unavailable,setUnavailable]=React.useState(false),[busy,setBusy]=React.useState(false),[message,setMessage]=React.useState("");
 const [retryRead,setRetryRead]=React.useState(false),[lastTrialPresent,setLastTrialPresent]=React.useState(false);
 const lock=React.useRef(false),epoch=React.useRef(0),alive=React.useRef(false),readSequence=React.useRef(0),statusReadInFlight=React.useRef<number|null>(null),statusAbort=React.useRef<AbortController|null>(null);
 const checked=(x:ProductTrialLifecycle)=>checkedProductTrialV1(x,program);
 // Read-only transport timeout releases an actually stuck request so the
 // original automatic retry remains available. It does not retry a write.
 const readStatus=async()=>{const controller=new AbortController();statusAbort.current=controller;
  const timeout=window.setTimeout(()=>controller.abort(),15000);
  try{return checked(await readIntakeRequest<ProductTrialLifecycle>((p,i)=>transport(p,{...i,signal:controller.signal}),"GET",path));}
  catch(e){if(controller.signal.aborted)throw new ManagerApiError("运行状态读取超时或取消",0,false);throw e;}
  finally{window.clearTimeout(timeout);if(statusAbort.current===controller)statusAbort.current=null;}
 };
 const received=(x:ProductTrialLifecycle)=>{setState(x);setUnavailable(false);setRetryRead(false);setLastTrialPresent(x.eligible||x.state!=="NOT_ADMITTED");};
 // A temporarily unavailable status read is not an authorization change, a
 // stopped process, or a request for new manager input. Never retain stale
 // controls; retry only GET. Permission denial/not-found hides the trial.
 const failedRead=(e:unknown)=>{const retry=e instanceof ManagerApiError&&(e.status===0||e.status===429||e.status>=500);setState(null);setUnavailable(true);setRetryRead(retry);if(!retry)setLastTrialPresent(false);};
 const uncertainReadText="自主运行状态暂无法核实，系统会自动重新读取；请勿重复授权。";
 React.useEffect(()=>{
  alive.current=true;const n=++epoch.current;
  setState(null);setUnavailable(false);setRetryRead(false);setLastTrialPresent(false);setMessage("");setBusy(false);lock.current=false;statusReadInFlight.current=null;
  // Initial, visibility and periodic requests share one in-flight GET for this
  // mounted plan. A slow response is not superseded by another identical
  // read. This holds no result cache and does not bypass a POST readback.
  const read=async()=>{if(!alive.current||n!==epoch.current||document.hidden||lock.current||statusReadInFlight.current!==null)return;const sequence=++readSequence.current;statusReadInFlight.current=sequence;
   const current=()=>alive.current&&n===epoch.current&&sequence===readSequence.current&&!lock.current;
   try{const x=await readStatus();if(current())received(x);}
   catch(e){if(current())failedRead(e);}finally{if(statusReadInFlight.current===sequence)statusReadInFlight.current=null;}
  };
  void read();const visibility=()=>{if(!document.hidden)void read();};
  document.addEventListener("visibilitychange",visibility);
  return()=>{alive.current=false;++epoch.current;statusAbort.current?.abort();document.removeEventListener("visibilitychange",visibility);};
 },[field,program.fact_id,program.payload.program_id,transport]);
 const send=async (action:"START"|"STOP")=>{
  if(disabled||lock.current||!state)return;lock.current=true;++readSequence.current;statusAbort.current?.abort();setBusy(true);setMessage("");const n=epoch.current;
  const current=()=>alive.current&&n===epoch.current;
  try{const x=checked(await readIntakeRequest<ProductTrialLifecycle>(transport,"POST",path,{action,program_fact_id:program.fact_id,...(action==="START"?{confirm_simulation:true}:{})}));
   if(current()){received(x);setMessage(action==="START"?"授权请求已核对，后台按下方状态运行。":x.reference_only?"撤权已提交，停止公共资料自动复查。":"撤权已提交，不再允许新模拟作业。");}
  }catch(e){if(current()){setMessage("授权结果暂未确认，正在重新核对状态，不要重复提交。");try{const x=checked(await readIntakeRequest<ProductTrialLifecycle>(transport,"GET",path));if(current())received(x);}catch(readError){if(current())failedRead(readError);}}}
  finally{if(current()){lock.current=false;setBusy(false);}}
 };
 // This explicitly isolated route can become admitted after the plan first
 // renders (e.g. while the scenario is being prepared). Observe that transition
 // without changing the plan, reloading the page or granting consent.
 // The page only reads; a NOT_ADMITTED response can never start computation.
 React.useEffect(()=>{if(!retryRead&&(!state||!["NOT_ADMITTED","STARTING","RUNNING","STOPPING"].includes(state.state)&&!(state.state==="HOLD"&&state.valid_until_ms!==null&&state.valid_until_ms>Date.now())))return;let stopped=false;const poll=async()=>{if(stopped||document.hidden||lock.current||statusReadInFlight.current!==null)return;const n=epoch.current,sequence=++readSequence.current;statusReadInFlight.current=sequence;
  const current=()=>!stopped&&alive.current&&n===epoch.current&&sequence===readSequence.current&&!lock.current;
  try{const x=await readStatus();if(current())received(x);}catch(e){if(current())failedRead(e);}finally{if(statusReadInFlight.current===sequence)statusReadInFlight.current=null;}};
  const timer=setInterval(()=>void poll(),2000);return()=>{stopped=true;clearInterval(timer);};
 },[retryRead,state?.state,state?.valid_until_ms,program.fact_id,path,transport]);
 const referenceOnly=state?.reference_only===true,continuousReference=referenceOnly&&state?.continuous_reference===true;
 const checkpoint=retryRead&&!state?undefined:referenceOnly?state?.checkpoint??undefined:state?.checkpoint??existingStatus;
 const weatherReference=state&&referenceOnly?<ManagerAutonomousWeatherReferenceV1 checkpoint={state.checkpoint??undefined} scope={{field_id:field,season_id:program.payload.season_id,program_fact_id:program.fact_id}} trialState={state.state} continuousReference={continuousReference}/>:null;
 const trialPresent=state?state.eligible||state.state!=="NOT_ADMITTED":retryRead&&lastTrialPresent;
 const activeOrUnknown=retryRead&&lastTrialPresent||!!state&&(["STARTING","RUNNING","STOPPING"].includes(state.state)||state.state==="HOLD"&&state.valid_until_ms!==null&&state.valid_until_ms>Date.now());
 React.useEffect(()=>{onActiveChange?.(activeOrUnknown);return()=>onActiveChange?.(false);},[activeOrUnknown,onActiveChange]);
 const presenceForParent=trialPresent&&(!monitorOnly||!referenceOnly);
 React.useEffect(()=>{onTrialPresence?.(presenceForParent);return()=>onTrialPresence?.(false);},[presenceForParent,onTrialPresence]);
 const labels:Record<ProductTrialLifecycle["state"],string>={NOT_ADMITTED:"尚未获准试运行",NOT_STARTED:"等待一次授权",STARTING:"正在启动后台",RUNNING:"后台已启动",STOPPING:referenceOnly?"正在停止公共资料复查":"正在停止，禁止新作业",STOPPED:"已停止",HOLD:"需要处理异常"};
 const reasons:Record<string,string>={TRIAL_SERVICE_NOT_READY:"独立服务或模拟数据尚未就绪",TRIAL_INTERRUPTED_REAUTHORIZE:"上一次后台中断，需重新核对授权",TRIAL_RESTART_WAITING_FOR_FENCE:"后台正在等待原宿主租约结束，符合条件将自动恢复原授权",TRIAL_RECOVERY_RECONCILIATION_REQUIRED:"上一笔作业或人工请求结果未核实，系统暂停恢复以免重复安排",TRIAL_RUNTIME_UNAVAILABLE:"后台运行异常",TRIAL_TERMINAL_JOURNAL_UNAVAILABLE:"停止记录待核对",AUTHORITY_REVOKED:"授权已撤回",APPROVAL_EXPIRED:"授权已到期",USER_STOP:"已停止"};
 if(monitorOnly)return trialPresent?<section className="gxAutonomousStatusSummary" aria-label={referenceOnly?"同田同季公共环境参考":"同田同季模拟监测"}>{retryRead&&!state?<p role="status">{uncertainReadText}</p>:referenceOnly?weatherReference:<TrialEnvironmentSummary environment={state?.simulated_environment} monitor/>}{onOpenRun&&<button type="button" className="customerButton gxPrimaryAction" onClick={onOpenRun}>查看自主运行</button>}</section>:null;
 if(state?.readiness_only===true&&!trialPresent)return resultsOnly||workOnly?null:<section className="gxAutonomousStatusSummary" aria-label="自主运行准备状态"><h3>自主运行准备状态</h3><p role="status">{state.reason==="PROGRAM_NOT_OPEN"?"当前生产计划未开放，无法启动后台复查。":"当前计划尚缺独立服务委托与合格运行范围；尚未启动后台。"}</p><p>仍可继续基础生产管理和读取已获准资料；系统不会将经理的普通读写权限转作模拟或实际作业授权，无需填写科学或设备技术参数。</p><p>下次建议核对 {new Date(state.next_suggested_check_at_ms!).toLocaleString("zh-CN")}（不是已安排的后台任务）。</p></section>;
 if(hideNotAdmitted&&!trialPresent)return <section className="gxAutonomousStatusSummary" aria-label="自主运行准备状态"><p>{state?.state==="NOT_ADMITTED"?"当前计划尚未取得独立试运行批准，可继续基础生产管理。":unavailable?"当前工作区尚未开放自主试运行，基础生产管理可继续。":"正在核对当前计划的自主运行准入。"}</p><p>取得权限和范围准入后，系统才会提供一次运行授权。不需要填写专家参数。</p></section>;
 if((resultsOnly||workOnly)&&!state&&!checkpoint&&!trialPresent){
  // A first or transiently unavailable read must not look like zero activity.
  // Denied/not-admitted data stays hidden and no stale result is displayed.
  if(unavailable&&!retryRead)return null;
  return <section className="gxAutonomousStatusSummary" aria-label={resultsOnly?"自主试运行经营结果":"自主运行参考工作与异常"}><p role="status">{retryRead?uncertainReadText:resultsOnly?"正在读取本季经营结果…":"正在读取当前工作与异常…"}</p></section>;
 }
 return <section className="gxAutonomousStatusSummary" aria-label={resultsOnly?"自主试运行经营结果":workOnly?"自主运行参考工作与异常":"自主试运行授权与状态"}><h3>{referenceOnly?continuousReference?resultsOnly?"连续参考与经营状态":workOnly?"连续参考与异常":"自主试运行（连续资料与生产参考）":resultsOnly?"公共资料参考与经营状态":workOnly?"公共资料自动复查与异常":"自主试运行（仅公共资料参考）":resultsOnly?"自动归集的模拟经营结果":workOnly?"系统自动组织的工作与异常":"自主试运行"}</h3>
 {state?<>{state.engineering_contract_only===true&&<p>隔离工程接口试运行（非农艺资格，无实际作业）；模拟收获容量不等于产量。</p>}<p><strong>{labels[state.state]}</strong>{state.reason?" · "+(reasons[state.reason]??"请核对运行条件"):""}</p>{state.valid_until_ms!==null&&["STARTING","RUNNING","STOPPING"].includes(state.state)&&<p>本次授权有效至 {new Date(state.valid_until_ms).toLocaleString("zh-CN")}。</p>}
 {!resultsOnly&&!workOnly&&<><p>{referenceOnly?continuousReference?"系统持续读取同田同季已获准资料及现行生产参考；无设备或科学来源不足时等待复查。不授权模拟或实际作业，不控制设备、扣库存或记实际账。":"仅后台核对已获准公共资料，无需智能设备；不授权模拟或实际作业，不控制设备、扣库存或记实际账。":"仅运行隔离模拟设备与已获准资料；不会控制真实设备、扣库存或产生实际账。"}关闭浏览器后后台继续，结束或撤权即停止。</p>{state.manual_work_request_scope?<p aria-label="本次人工工作请求范围">{state.eligible?"本次可授权系统根据当前独立科学、模型资源与时段发布人工播种请求":"独立人工播种请求许可范围（当前不可启动）"}，上限 {valueText(state.manual_work_request_scope.max_quantity," 粒")}（安全上限，不是给定剂量）。系统不会自动控制设备或派发真实作业；仅当当前条件实际核对成立，才显示独立请求。人负责模型执行事实声明，不必再次制定计划，效果仍须独立核验。</p>:state.manual_work_request===true&&<p>独立授权允许系统在确有必要且来源适用时提出现场观察请求。请在日常工作查看系统请求；无需安排作业，经理声明仍待系统独立核验。</p>}
 {state.generic_modeled_sowing===true&&(state.generic_modeled_irrigation===true||state.generic_modeled_harvest===true)&&<p>同一计划的独立模型作业能力：{state.generic_modeled_irrigation===true?<>灌溉累计水量上限 {valueText(state.max_model_water_m3," m³")}、最多 {valueText(state.max_model_operations," 次")}、模拟成本上限 {valueText(state.generic_model_max_cost," "+(state.generic_model_currency??""))}；</>:null}{state.generic_modeled_harvest===true?<>收获模型最多 {valueText(state.generic_harvest_max_operations," 批")}，模型累计粮重上限 {valueText(state.generic_harvest_max_total_kg," kg")}；非真实产量/成本；</>:null}每项独立核对当前来源、科学、资源与安全条件，缺项等待，不授权真实作业。</p>}{state.generic_modeled_sowing===true&&state.generic_capability_kinds?.includes("P_SIDE_BAND_SYNC")&&<p>独立模拟播种与同期侧条施磷：只允许同一次设备模型运行、双原始回执及双独立效果核验，不许可单独施磷。实际必要的前置营养工作及当前科学先决条件未核实前持续等待；没有N资格不能视为无需N。所有数量均由原当前方案决定，不是真实生产或实际施肥。</p>}{state.generic_modeled_sowing===true&&state.generic_capability_kinds?.includes("SPRING_BAND_N")&&<p>独立通用模拟春季条施氮与播种许可：各自受独立当前科学、资源、批次、设备及上限约束。播种先决条件未确认时等待；不允许单独施磷，不授权真实农机或真实农艺；灌溉、收获模型仅以各自独立许可为准。</p>}{state.generic_modeled_sowing===true&&state.work_limits?.length===1&&<p>独立通用模拟播种许可：最多一次，整粒种子上限 {valueText(state.work_limits[0].max_quantity," 粒")}，模拟成本上限 {valueText(state.work_limits[0].max_cost," "+state.work_limits[0].currency)}（安全上限，不是给定播种量）。系统须先核对本地独立科学来源、全部先决条件、当前种批、库存与已获准模拟设备；缺项持续等待。无真实农艺、农机或经营支出授权；其他模型能力须各自独立许可。</p>}
 {state.generic_modeled_harvest===true&&Number.isSafeInteger(state.generic_harvest_max_operations)&&Number.isSafeInteger(state.generic_harvest_max_total_kg)&&<p>独立模拟收获许可：最多 {state.generic_harvest_max_operations} 次，累计模拟粮食量上限 {valueText(state.generic_harvest_max_total_kg," kg")}（安全上限，不是产量预设或目标）。系统只在同一计划的独立科学时机、原作物证据、当前资源及权限都成立时判断；缺项继续等待。不授权实际农机、实际收获、灌溉或经营支出。成本及真实产量仍未知。</p>}
 {state.generic_modeled_irrigation===true&&Number.isFinite(state.generic_model_max_cost)&&Number.isSafeInteger(state.max_model_operations)&&Number.isFinite(state.max_model_water_m3)&&<p>独立通用模拟灌溉许可：本次累计用水上限 {valueText(state.max_model_water_m3," m³")}，累计模拟成本上限 {valueText(state.generic_model_max_cost," "+state.generic_model_currency)}，最多 {state.max_model_operations} 次（安全上限，并非要求达到该次数）。系统仅在当前科学、资源与授权范围共同满足时决定，来源或能力不足则持续复查。不会控制实际设备。</p>}
 {state.eligible&&!["STARTING","RUNNING","STOPPING"].includes(state.state)&&!(state.state==="HOLD"&&state.valid_until_ms!==null&&state.valid_until_ms>Date.now())&&<><p>本次最长 {Math.ceil((state.max_runtime_ms??0)/60000)} 分钟，{referenceOnly?continuousReference?state.manual_work_request_scope?"本次全部自动作业额度为零；仅允许上述独立受限人工播种请求与自动复查":"本次仅授权连续资料和生产参考自动复查，全部作业额度为零":"本次仅授权公共资料自动复查，全部作业额度为零":state.generic_modeled_sowing===true?state.generic_modeled_irrigation===true||state.generic_modeled_harvest===true?"本次仅允许上述独立有界模拟能力；未建立资格的工作等待，禁止真实执行":state.generic_capability_kinds?.includes("SPRING_BAND_N")?state.generic_capability_kinds?.includes("P_SIDE_BAND_SYNC")?"本次仅允许上述独立有界春季条施氮、播种同期侧条施磷模型；零灌溉、零收获授权":"本次仅允许上述独立有界模拟春季条施氮及播种；零灌溉、零收获授权":"本次仅允许上述独立有界模拟播种；零灌溉、零收获授权":state.generic_modeled_harvest===true?"本次仅允许上述独立有界收获模型；零灌溉授权":state.max_model_operations===0?"本次不授权模拟灌溉":<>最多 {state.max_model_operations??1} 项模拟灌溉，累计模拟用水上限 {valueText(state.max_model_water_m3," m³")}</>}。由系统自行判断，不确定条件保留待核。</p>{state.harvest_observation_limit!=null&&<p>最多自动读取 {state.harvest_observation_limit} 个模拟收获批次；{state.generic_modeled_harvest===true?"不控制真实收获设备，独立模型窗口不是实际收获时机或产量。":"不授权收获设备或确定收获时机。"}</p>}{state.work_limits?.some(w=>w.model_qualification==="MODEL_N_TOP_WINDOW"&&w.real_method_qualification===false)&&<p>本次还允许系统在独立模型追肥窗口内判断一次有限模拟追肥；不建立实际田间氮检测方法等价、科学处方或真实设备执行权限。</p>}{state.work_limits?.some(w=>(w.kind==="TOP_DRESSING_SIMULATION"&&w.model_qualification!=="MODEL_N_TOP_WINDOW")||w.kind==="HARVEST_SIMULATION")&&<p>隔离工程接口试运行（非农艺资格，无实际作业）；不建立追肥或收获科学时机。</p>}{state.work_limits?.map(w=><p key={w.candidate_id}>{w.kind==="SOWING"?"模拟播种":w.kind==="TOP_DRESSING_SIMULATION"?(w.model_qualification==="MODEL_N_TOP_WINDOW"&&w.real_method_qualification===false?"限定窗口模拟追肥":"工程模拟追肥"):w.kind==="HARVEST_SIMULATION"?"工程模拟收获容量":w.candidate_id==="P_BASE_REFERENCE"?"播种同期模拟侧条施磷（禁止独立派发）":"模拟基肥氮"}最多一次，数量上限 {valueText(w.max_quantity,w.quantity_unit==="SEEDS"?" 粒":w.quantity_unit==="KG_HARVEST_CAPACITY"?" kg 模拟容量（非产量）":" kg")}，模拟成本上限 {valueText(w.max_cost," "+w.currency)}。</p>)}<button type="button" className="customerButton gxPrimaryAction" disabled={disabled||busy} onClick={()=>void send("START")}>批准并开始自主试运行</button></>}
 {(["STARTING","RUNNING","STOPPING"].includes(state.state)||state.state==="HOLD"&&state.valid_until_ms!==null&&state.valid_until_ms>Date.now())&&<button type="button" className="customerButton" disabled={disabled||busy||state.state==="STOPPING"} onClick={()=>void send("STOP")}>撤回自主运行授权</button>}
 {state.state==="HOLD"&&!state.eligible&&<p>当前缺少合格独立试运行权限或资源，不会自动启动。</p>}</>}
 {!resultsOnly&&state.references?.length>0&&<section aria-label="系统自动组织的参考工作"><h4>系统自动组织的参考工作</h4>{state.references.filter(r=>r.action_authority===false).map(r=><p key={r.candidate_id}>{({N_BASE_REFERENCE:"基肥氮素",N_TOP_REFERENCE:"追肥氮素",P_BASE_REFERENCE:"基肥磷素",IRRIGATION_REVIEW:"灌溉复核",SOWING_REFERENCE:"播种参考",TEST_ONLY_N_TOP_WORK:"工程模拟追肥",TEST_ONLY_HARVEST_WORK:"工程模拟收获容量（非产量）"} as Record<string,string>)[r.candidate_id]??"待核对参考"}：{({HOLD_SHORTFALL:"资源不足，等待变化",AWAIT_QUANTITY:"科学剂量尚不明确",AWAIT_WINDOW:"等待适用时段",READY_REFERENCE:"参考安排已形成",SIMULATED_COMPLETED:"模拟回执已核对",SIMULATED_EFFECT_VERIFIED:"模拟回执及独立效果已核对",SIMULATED_RECEIPT_AWAITING_EFFECT:"模拟回执已取得，等待独立效果核对"} as Record<string,string>)[r.status]??"待核对使用条件"}{r.shortfall_quantity!==null&&r.shortfall_quantity>0?"，缺口 "+valueText(r.shortfall_quantity," "+(({KG_PRODUCT:"kg 肥料",M3_GROSS:"m³ 水",SEED:"粒种子",KG_N:"kg 氮",KG_HARVEST_CAPACITY:"kg 模拟容量（非产量）"} as Record<string,string>)[r.quantity_unit??""]??"（参考量）")):""}{r.qualification==="ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC"&&"。仅工程接口参考；科学资格尚未建立。"}</p>)}</section>}
 {!resultsOnly&&state.outcome?.status==="HOLD"&&<p role="status">系统自动等待：{state.outcome.reason==="MODELED_SOWING_SOURCE_OR_PREREQUISITE_NOT_CURRENT"?"播种先决科学条件或独立模型来源尚未核实，继续等待，不产生作业。":state.outcome.reason==="SIMULATED_WATER_SHORTFALL"?"模拟可用水不足，系统等待资源变化。":state.outcome.reason==="SIMULATED_OPERATION_LIMIT_REACHED"||state.outcome.reason==="SIMULATED_CUMULATIVE_WATER_LIMIT_REACHED"||state.outcome.reason==="SIMULATED_DAILY_LIMIT_REACHED"?"已达到本次授权累计上限，不再新增模拟作业。":"当前条件尚不允许模拟作业，系统继续核对。"}</p>}
 {workOnly&&<p>{referenceOnly?state.manual_work_request===true?"系统按当前独立资料形成获准的人工作业请求并复查；请求记录不代表已指派、送达或接单。不要求填写专家参数。":"系统仅自主复查现有公共资料，不安排作业；不要求填写专家参数。":"这些是系统根据当前科学依据和模拟资源自动组织的参考工作，不是实际派发。必要资料由科学评估说明，人工表单仅作备用。"}{!referenceOnly&&onOpenScience&&<button type="button" className="customerButton" onClick={onOpenScience}>查看需要补充的科学资料</button>}</p>}{resultsOnly&&!checkpoint?.model_receipt&&!state.work_results?.length&&!state.harvest_results?.length&&<p>{referenceOnly?"本次仅公共资料参考，不产生作业或经营凭证，真实用量和成本未知。":"暂未取得当前试运行的模拟作业回执；未知不计为零。"}</p>}</>:retryRead&&trialPresent?<p role="status">{uncertainReadText}</p>:!resultsOnly&&<p>{unavailable?"当前工作区未开放自主试运行；只有取得独立隔离授权后才能启动。":"正在核对自主运行条件。"}</p>}
 {!resultsOnly&&!workOnly&&state&&trialPresent&&(referenceOnly?weatherReference:<TrialEnvironmentSummary environment={state.simulated_environment}/>)}
 {state?.manual_request_review&&<section aria-label="系统人工请求复查"><h4>人工请求复查（非实际工作验收）</h4>{state.manual_request_review.verified_modeled_effects?.filter(e=>e.status==="MODELED_EFFECT_VERIFIED_NOT_ACTUAL"&&e.semantics==="INDEPENDENT_MODELED_MANUAL_WORK_EFFECT_NOT_ACTUAL_OPERATING_FACT"&&e.test_only===true&&e.production_hold===true&&e.physical_execution===false&&e.action_authority===false&&e.actual_quantity===null&&e.actual_cost===null&&e.actual_operating_fact_written===false&&Number.isSafeInteger(e.modeled_quantity)&&e.modeled_quantity>0&&e.quantity_unit==="SEEDS"&&Number.isSafeInteger(e.operation_completed_at_ms)).map(e=><p key={e.work_id}>独立模型效果已核对：{valueText(e.modeled_quantity," 粒")}，模型完成时间 {new Date(e.operation_completed_at_ms).toLocaleString("zh-CN")}。{e.worker_receipt?<span>执行者本人原回执已核对，经理无需代录。</span>:null}真实播种、实际消耗与费用仍未知；系统继续同一计划复查，不重复请求。</p>)}{state.manual_request_review.retained_sowing_arrangement&&<p>已保留原计划与未来条件参考，尚未依据预测发布实际人工工作。</p>}{state.manual_request_review.work_ids.length>0&&<p>已核对原系统请求 {state.manual_request_review.work_ids.length} 项，请在原工作安排查看。</p>}{state.manual_request_review.holds.map((h,i)=><p key={h.reason+i}>{h.reason==="MANUAL_REQUEST_COMPLETION_REPORTED_EFFECT_UNVERIFIED"?"执行反馈已收到，独立效果尚未验证；系统不会重复请求，也不登记实际消耗或经营结果。":h.reason==="MANUAL_REQUEST_MODELED_EFFECT_VERIFIED_NOT_ACTUAL"?"独立模型效果与本次反馈一致；真实生产效果仍未建立。":h.reason==="MANUAL_REQUEST_DECLARED_EFFECT_CONFLICT"||h.reason==="MANUAL_REQUEST_INDEPENDENT_EFFECT_CONFLICT"?"反馈与独立效果证据不一致，系统继续复核，不重复请求或登记实际消耗。":h.reason==="MANUAL_REQUEST_CURRENT_OBSERVATION_NOT_ESTABLISHED"?"等待独立当前观测，尚未发布人工作业。":h.reason==="MANUAL_REQUEST_QUALIFICATION_NOT_CURRENT"?"当前能力或作业条件尚未核实，继续等待。":"原请求或来源待复核；未授权实际作业。"}</p>)}</section>}
 {state?.work_pending&&<p role="status">模拟作业回执尚未核实，系统暂停新增作业；不会重复执行。</p>}
 {state?.work_results?.some(r=>r.test_only&&r.actual_cost===null&&r.actual_quantity===null&&r.native_receipt===false)&&<section aria-label="模拟播种营养经营结果"><h4>自动归集的模拟作业</h4>{state.work_results.filter(r=>r.test_only&&r.actual_cost===null&&r.actual_quantity===null&&r.native_receipt===false&&Number.isFinite(r.quantity)&&Number.isFinite(r.modeled_cost)).map(r=><p key={r.candidate_id}>{r.kind==="SOWING"?"模拟播种":r.kind==="TOP_DRESSING_SIMULATION"?(r.model_qualification==="MODEL_N_TOP_WINDOW"&&r.real_method_qualification===false?"限定窗口模拟追肥":"工程模拟追肥"):r.kind==="HARVEST_SIMULATION"?"工程模拟收获容量":"模拟基肥氮"}：{valueText(r.quantity,r.quantity_unit==="SEEDS"?" 粒":r.quantity_unit==="KG_HARVEST_CAPACITY"?" kg 模拟容量（非产量）":" kg")}，情景估算成本 {valueText(r.modeled_cost," "+r.currency)}；实际数量、费用均未取得。{r.joint_side_band_p&&<> 同一次模拟作业的同期侧条施磷：{valueText(r.joint_side_band_p.quantity," kg")}，模拟成本 {valueText(r.joint_side_band_p.modeled_cost," "+r.joint_side_band_p.currency)}；双料同一模型回执，实际用量与成本未取得。</>}{r.model_qualification==="MODEL_N_TOP_WINDOW"&&r.real_method_qualification===false?"已核对独立模型窗口与模拟库存反馈；实际方法和农艺资格尚未建立。":r.qualification==="ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC"?"仅隔离工程接口回执，非农艺资格或实际作业。 ":""}</p>)}</section>}
 {state?.scenario_progress?.test_only===true&&state.scenario_progress.physical_execution===false&&state.scenario_progress.actual_sowing_day===null&&<section aria-label="同一计划模拟生产季"><h4>同一计划 · 模拟农时</h4><p>模拟日期 {state.scenario_progress.modeled_day??"等待观测"}；模拟播种 {state.scenario_progress.modeled_sowing_day??"尚未取得回执"}；已核验 {state.scenario_progress.completed_events} 项模拟事件。不是实际播种日期。</p>{state.scenario_progress.thermal_reference&&<p>积温模型范围 {valueText(state.scenario_progress.thermal_reference.accumulated_lower_gdu,"")}–{valueText(state.scenario_progress.thermal_reference.accumulated_upper_gdu," GDU")}；{state.scenario_progress.thermal_reference.stage?.startsWith("R6")?"R6 或更晚模型估计（非实际成熟观测）":state.scenario_progress.thermal_reference.stage?.startsWith("R5")?"R5 模型估计":"生育阶段尚未确定"}。</p>}{state.scenario_progress.harvest_technical_reference?.status==="TECHNICAL_HARVEST_REVIEW"&&state.scenario_progress.harvest_technical_reference.action_authority===false?<section aria-label="模拟收获前技术复核"><h5>模拟收获前技术复核（非最佳收获时机）</h5><p>情景日期 {state.scenario_progress.harvest_technical_reference.logical_day}；代表性籽粒含水率保守上限 {valueText(state.scenario_progress.harvest_technical_reference.moisture_upper_bound_pct,"%")}，满足荷兰籽粒玉米技术参考的严格低于35%条件；独立模拟成熟、田间通行和设备窗口已核。仅非商业模拟参考，不是收获安排。</p></section>:<p>收获前技术条件尚未核实。</p>}{state.scenario_progress.topdressing_review_reference?.status==="CONDITIONAL_REVIEW_SLOT"&&state.scenario_progress.topdressing_review_reference.action_authority===false?<section aria-label="模拟追肥条件复核"><h5>模拟追肥条件复核</h5><p>情景日期 {state.scenario_progress.topdressing_review_reference.modeled_day}；原科学参考产品量 {valueText(state.scenario_progress.topdressing_review_reference.reference_quantity," kg")}，已核对土样、先前基肥、资源与参考时段；不是施肥安排或实际消耗。</p></section>:<p>追肥条件尚未核实。</p>}{state.scenario_progress.review_holds?.filter(h=>h.action_authority===false).map(h=><p role="status" key={h.review+h.modeled_day+h.reason}>{h.resolved_by_later_reference?"已自动复核解除："+(h.review==="N_TOP"?"追肥条件变化":"收获前测量变化"):h.reason==="N_TOP_RESOURCE_SHORTFALL"?"模拟追肥所需资源不足，系统等待资源变化。":h.reason==="KERNEL_MOISTURE_REFERENCE_NOT_MET"?"模拟籽粒含水率过高，系统等待新的收获前测量。":h.reason==="HARVEST_SOURCE_ORIGINAL_OR_RIGHTS_NOT_ESTABLISHED"?"收获前参考暂缓：缺少已核实的科学来源原件或使用权利；尚未安排收获，模拟产量与实际产量未知。":h.reason==="HARVEST_SCHEDULE_SCIENTIFIC_QUALIFICATION_NOT_ESTABLISHED"?"即使技术参考成立，仍未建立收获时机的科学资格或独立物理收获模型；不安排收获，产量未知。":h.reason==="N_TOP_REFERENCE_SOURCE_ADMISSION_REQUIRED"||h.reason==="N_TOP_SOURCE_PERMISSION_NOT_CURRENT"?"追肥参考缺少独立科学来源或当前读取许可，系统继续等待复核，未安排施肥。":"模拟科学或资源条件待核，未安排作业。"}</p>)}<p>最佳收获时机尚未建立；不授权模拟或实际收获安排。</p></section>}
 {state?.harvest_results?.some(r=>r.test_only&&r.actual_harvest_kg===null&&r.actual_revenue===null&&r.action_authority===false)&&<section aria-label="模拟收获观测"><h4>自动取得的模拟收获观测</h4>{state.harvest_results.filter(r=>r.test_only&&r.actual_harvest_kg===null&&r.actual_revenue===null&&r.action_authority===false&&Number.isFinite(r.mass_kg)&&Number.isFinite(r.moisture_pct)).map(r=><p key={r.receipt_id}>批次 {r.batch_ref}：{valueText(r.mass_kg," kg")}，含水率 {valueText(r.moisture_pct,"%")}；{r.modeled_revenue?"情景估算收入 "+valueText(r.modeled_revenue.modeled_total," "+r.modeled_revenue.currency):"价格未知，收入未估算"}。非真实收获、非销售；未建立收获时机。</p>)}</section>}
 {message&&<p role="status">{message}</p>}
 <AutonomousStatusSummary status={checkpoint} referenceOnly={referenceOnly}/></section>;
}
type O5Plan={autonomous_status?:O5AutonomousStatus;saved_source_scope_unavailable?:boolean;measure_write_available?:boolean;semantics:string;program_fact_id:string;season_id:string;season_period:{start_date:string|null;end_date:string|null;semantics:string};sources:{stage_review?:ManagerFopStageReviewV1;seasonal_science_baseline?:SeasonalBaseline;seasonal_status:string;seasonal_fact_id:string|null;archive_status:string;history_status:string;history_operating_reference_only?:boolean;historical:{fact_id:string;season_id:string;product_label:string|null;harvested_mass:number|null;mass_unit:string|null;harvested_area_ha:number|null;moisture_pct:number|null;harvest_summary?:RecordedHarvest;operating_reference?:{bound_program_fact_id:string;years:Pick<OperatingYear,"year"|"totals">[]}|null;source_ref:string;source_date:string}|null;prior_operating_reference?:{season_id:string;status:"RECORDED_LINES_ONLY"|"CONFLICTED_PLAN"|"CONFLICTED_RECEIPT"|"SOURCE_UNAVAILABLE";years:Pick<OperatingYear,"year"|"totals">[];sources:{kind:string;fact_id:string;program_fact_id:string}[]}|null;operating_summary?:{fact_id:string;bound_program_fact_id:string;years:OperatingYear[]}|null;season_close?:{expected_updated_ts_ms:string}|null;basis_status:string;work_status:string;science:{basis_fact_id:string;decision_time:string;soil_reference_status:string|null;current_scientific_qualification:string}|null;production_basis:O5ProductionBasis|null;current_science_preview?:O5CurrentScience;science_capture_availability?:"AVAILABLE"|"CAPTURE_NOT_AUTHORIZED"|"INPUT_READ_NOT_AUTHORIZED"|"SEASON_PERIOD_REQUIRED";saved_science_reference?:{basis_fact_id:string;program_fact_id:string;decision_time:string;read_valid_until_ms:number;reference_summary:ProductionReferenceSummary;test_only:true;production_eligible:false;action_authority:false}|null;mcft_reference:O5MCFT};land:{planned_area_ha:number|null;declared_arable:{area_ha:number;source:string}|null;status:string};seed:{variety_name:string;lot_code:string|null;maturity_system:string|null;maturity_value:string|null}|null;water:{water_source:string;declared_supply:{volume_m3_per_day:number|null}|null;covers_season_period:boolean;actual_available:null;required_m3_per_day:null;gap_m3_per_day:null}|null;works:O5Work[];production_measures:O5Saved[];source_bound_measure_templates:O5Template[];planning_only_drafts?:O5Template[];shared_resources:{anchor_field_id:string;fact_id:string|null;resources:{resource_id:string;kind:string;name:string;product_label?:string;lot_ref?:string|null;quantity?:number|null;unit?:string|null;counted_on?:string|null;condition?:string;skills?:string[]|null;applicable_measures?:string[]|null;capacity?:{quantity:number;unit:string}|null;declared_commitments?:{start:string;end:string;kind:string;source_ref:string}[]|null;facility_ref?:string;flow_m3_per_h?:number|null;reported_quota_m3?:number|null;quota_period_start?:string|null;quota_period_end?:string|null;water_source?:string|null;validity?:{from:string;until:string}|null;declared_irrigation_efficiency?:number|null}[];implementation_inputs?:{source_fact_id:string;resources:{resource_id:string;declared_quantity:{quantity:number;unit:string}|null;declared_nutrient_kg?:Record<string,number|null>|null;actual_available_quantity:StockAmount|null;reserved_quantity:StockAmount|null;actual_consumed_quantity:StockAmount|null;availability_verification:string;allocation:string;action_authority:false}[]}|null;status:"NOT_AUTHORIZED"|"NO_RECORD"|"READABLE_CURRENT";allocation:string;action_authority:false};phases:{phase:string;reviews?:{kind:O5Kind;sowing_windows?:{start:string;end:string;condition_fact_id:string}[];science:string;candidates:string[];work:{work_fact_id:string;reason:string|null;resource_advisory?:"RESOURCE_RECHECK_REQUIRED"|"WATER_QUOTA_REVIEW"|"RESOURCE_WINDOW_REVIEW"|null;review_basis:boolean;actual_gap_seeds:number|null;window:{start_date:string;end_date:string}|null}[]}[];objective:string;measures:O5Measure[]}[];test_only:true;production_eligible:false;action_authority:false};
const o5PhaseLabels:Record<string,string>={PREPARATION:"耕种前准备",SOWING:"整地播种",CROP_MANAGEMENT:"生育期管理",HARVEST:"成熟与收获"};
const o5MeasureLabels:Record<string,string>={VERIFY_ARABLE_AREA:"核对实际可耕面积",REVIEW_HISTORICAL_PRODUCTION:"核对历史生产实绩",REVIEW_SOIL_AND_SCIENTIFIC_BASIS:"土壤检测",SOIL_SURVEY:"土壤调查与检测",VERIFY_SEED_AND_LOT:"核对种子和熟期",ASSESS_SOWING_CONDITIONS:"评价播种条件",ASSESS_NUTRITION:"评价营养条件",ASSESS_IRRIGATION_AND_SUPPLY:"评价需水与供水条件",REVIEW_TARGET_AND_HARVEST_MEASUREMENT:"核对收获目标与计量口径"};
const o5Status:Record<string,string>={UNKNOWN:"待核对",PLAN_EXCEEDS_DECLARED_ARABLE:"计划面积超过声明可耕面积",WITHIN_DECLARED_ARABLE:"计划面积未超过声明可耕面积",NOT_SELECTED:"尚未选择",NOT_AUTHORIZED:"当前无读取权限",NO_RECORD:"授权范围内无记录",RECORDED_DECLARATION:"已有经理声明",REFERENCE_ONLY:"已有参考依据，非科学资格",AWAITING_BASIS:"待取得评价依据",DECLARATION_AVAILABLE_NOT_QUALIFIED:"已有声明，科学适宜性未建立",AWAITING_SEED:"待补种子资料",AWAITING_APPLICABLE_SCIENCE:"待适用科学评价",DECLARED_CAPACITY_ONLY:"仅声明供水容量",AWAITING_SUPPLY:"待核对供水资料",AWAITING_ACTUAL_HARVEST:"待实际收获",CURRENT_VERSION_DRAFT:"当前计划版本草案",PREVIOUS_VERSION_DRAFT:"历史计划版本草案",SELECTED_CURRENT_DECLARATION:"当前档案引用",SELECTED_RETAINED_VERSION:"历史档案引用",SEASON_PERIOD_UNKNOWN:"作物季期间未知"};
const arrangementAnchor=(fact:string)=>"geox-measure-arrangement-"+fact;
// Read-only comparison of an exact saved work record with the already
// validated current preview. No change to either the schedule or the Basis.
function ScienceWorkComparison({work,candidates,reference}:{work:O5Saved;candidates:NonNullable<O5CurrentScience["candidates"]>;reference:ProductionReferenceSummary|null|undefined}){
 const binding=work.source_binding;
 if(!binding?.science_candidate_id||binding.action_authority!==false||binding.basis_fact_id!==work.basis_fact_id||binding.program_fact_id!==work.program_fact_id)return null;
 const matches=candidates.filter(c=>c.candidate_id===binding.science_candidate_id&&c.measure.kind===work.measure.kind&&c.action_authority===false);
 if(matches.length>1)return null;
 const current=matches[0]?.measure;
 if(binding.science_candidate_id==="IRRIGATION_REVIEW"&&work.measure.kind==="IRRIGATION"&&!current){
  const days=reference?.irrigation_days??[];
  if(!days.length||!days.every(d=>d.threshold_status==="BELOW_RAW"&&Number.isFinite(d.depletion_mm)&&Number.isFinite(d.raw_mm)&&d.depletion_mm<d.raw_mm))return null;
  return <section aria-label="灌溉安排与当前科学参考"><h4>原灌溉安排需要复核</h4>
   <p>原安排依据当时的根区水分参考。当前可比日末参考都低于阈值，未形成新的灌溉复核候选。这不等于无需灌溉。</p>
   <p>原安排及日期没有自动取消或修改，仍由经理核对田间情况后决定。</p>
  </section>;
 }
 if(!current||!["N_BASE_REFERENCE","N_TOP_REFERENCE","P_BASE_REFERENCE"].includes(binding.science_candidate_id)||
   (work.measure.kind!=="BASE_FERTILIZATION"&&work.measure.kind!=="TOP_DRESSING"))return null;
 const old=work.measure,valid=(v:number|null|undefined)=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
 const oldRate=old.product_rate_kg_per_ha,newRate=current.product_rate_kg_per_ha;
 if(!old.product_label||!current.product_label||!valid(oldRate)||!valid(newRate)||
   (old.product_label===current.product_label&&oldRate===newRate&&old.area_ha===current.area_ha))return null;
 return <section aria-label="原肥料安排与当前科学参考"><h4>当前参考与原安排不同</h4>
  <p>原安排：{old.product_label} · {valueText(oldRate," kg/ha")} · 计划面积 {valueText(old.area_ha," ha")}。</p>
  <p>当前参考：{current.product_label} · {valueText(newRate," kg/ha")} · 计划面积 {valueText(current.area_ha," ha")}。</p>
  {old.product_label!==current.product_label&&<p>商品不同，用量不能直接替换。</p>}
  <p>这是同一计划的参考比较，未改原用量、日期或库存。核对并保存新依据后，由经理决定是否采用后继安排。</p>
 </section>;
}
function arrangementDates(window:O5Saved["window"]){
 if(!window)return "日期待确定";
 return window.start_date===window.end_date?window.start_date:window.start_date+" 至 "+window.end_date;
}
function describeArrangement(w:O5Saved,currentFact:string,today:string){
 const state=w.manager_review_status;
 if(w.autonomous_reference)return {label:autonomousReferenceLabels[w.autonomous_reference.state],rank:5};
 if(state==="COMPLETED_REPORTED")return {label:"经理已声明完成",rank:5};
 if(state==="CANCELLED")return {label:"已取消",rank:5};
 if(state==="SUPERSEDED"||w.feedback?.decision==="REVISE")return {label:"已替代",rank:5};
 if(state==="DEFERRED")return {label:"已暂缓",rank:3};
 if(w.program_fact_id!==currentFact)return {label:"历史计划版本",rank:5};
 if(state==="REVIEW_REQUIRED")return {label:"待重评",rank:2};
 if(w.feedback?.decision==="MAINTAIN")return {label:"已记录经理维持",rank:4};
 const awaiting=w.measure.kind==="IRRIGATION"?w.measure.gross_depth_mm==null:
  w.measure.kind==="SOWING"?w.measure.seed_rate_seeds_per_ha==null:w.measure.product_rate_kg_per_ha==null;
 const isToday=!!w.window&&w.window.start_date<=today&&today<=w.window.end_date;
 return {label:awaiting?(isToday?"今日待核 · 待评价安排":"现行 · 待评价安排"):
   (isToday?"今日安排（草案）":"现行安排（草案）"),rank:isToday?0:1};
}
const measureReviewStatus={OPEN:"原安排待执行",REVIEW_REQUIRED:"待重评",DEFERRED:"已暂缓",SUPERSEDED:"已有后继安排",CANCELLED:"已取消",COMPLETED_REPORTED:"经理已记录完成"} as const;
type MeasureReviewStatus=keyof typeof measureReviewStatus;
const reviewActions={OBSERVE:"记录现场事实",DEFER:"暂缓该措施",RECHECK:"登记本次暂缓复查",RESUME:"恢复原安排",KEEP:"维持原安排",REVISE:"采用同类后继草案",CANCEL:"取消安排",COMPLETE:"记录经理确认完成"} as const;
type ReviewAction=keyof typeof reviewActions;
type ReviewInspectionChoice={id:string;title:string;actual_on:string;recorded_at:string};
type ReviewNavigation={workId:string;onOpenFieldWork:(workId:string)=>void;onArrived:()=>void};
type MeasureReviewView={program_id:string;program_fact_id:string;season_id:string;work_id:string;editable:boolean;action_authority:false;
 worker_assignment_status?:"ASSIGNED"|"ACCEPTED"|"ARRIVED"|"SUBMITTED"|"CANCELLED"|"EXPIRED"|"UNCONFIRMED";manual_request?:ManualWorkRequest;manual_request_window?:ManualRequestWindow|null;manual_request_resource_ref?:string|null;feedback_semantics?:string;allowed_actions?:ReviewAction[];actual_consumption?:null;actual_operating_result?:null;
 state:{status:MeasureReviewStatus;last_id:string|null;pause_id:string|null;recheck_id:string|null;observation_on:string|null};
 inspections:ReviewInspectionChoice[];recheck_inspections:ReviewInspectionChoice[];successors:{id:string;date:string|null}[];
 events:{id:string;at:string;input:{action:ReviewAction;note:string;actual_on?:string;successor_id?:string;manual_execution_evidence?:{actual_quantity:number;quantity_unit:ManualWorkRequest["quantity_unit"];evidence_ref:string;completed_at?:string}};inspection:{id:string;actual_on:string}|null}[]};
function MeasureReviewCard({field,program,work,transport,onChanged,openOnReturn,onArrived,onOpenFieldWork}:{field:string;program:Program;work:O5Saved;transport:ManagerTransport;onChanged:()=>void;openOnReturn:boolean;onArrived:()=>void;onOpenFieldWork:(workId:string)=>void}){
 const path="/api/v1/manager/fields/"+part(field)+"/programs/"+part(program.payload.program_id)+"/production-measures/"+part(work.fact_id)+"/review";
 const [view,setView]=React.useState<MeasureReviewView|null>(null),[error,setError]=React.useState(""),[action,setAction]=React.useState<ReviewAction>("OBSERVE");
 const [note,setNote]=React.useState(""),[date,setDate]=React.useState(""),[selected,pick]=React.useState(""),[successor,pickSuccessor]=React.useState("");
 const [quantity,setQuantity]=React.useState(""),[executionEvidence,setExecutionEvidence]=React.useState(""),[completedLocal,setCompletedLocal]=React.useState("");
 const [busy,setBusy]=React.useState(false);
 const pending=React.useRef<{fingerprint:string;request_id:string}|null>(null),generation=React.useRef(0),expanded=React.useRef(false);
 const detailsRef=React.useRef<HTMLDetailsElement>(null),summaryRef=React.useRef<HTMLElement>(null);
 React.useEffect(()=>{
  if(!openOnReturn||!detailsRef.current)return;
  detailsRef.current.open=true;
  summaryRef.current?.focus({preventScroll:true});
  summaryRef.current?.scrollIntoView({block:"start"});
  onArrived();
 },[openOnReturn,onArrived]);
 const latest=async()=>{
  const x=await readIntakeRequest<MeasureReviewView>(transport,"GET",path);
  if(x.program_id!==program.payload.program_id||x.season_id!==program.payload.season_id||x.work_id!==work.fact_id||
     x.program_fact_id!==work.program_fact_id||x.action_authority!==false||!Array.isArray(x.events)||!Array.isArray(x.inspections)||!Array.isArray(x.recheck_inspections)||!Array.isArray(x.successors)||
     !Object.prototype.hasOwnProperty.call(measureReviewStatus,x.state?.status)||!!x.manual_request!==!!work.manual_request||(x.worker_assignment_status!==undefined&&(!x.manual_request||x.editable!==false||!["ASSIGNED","ACCEPTED","ARRIVED","SUBMITTED","CANCELLED","EXPIRED","UNCONFIRMED"].includes(x.worker_assignment_status)))||x.manual_request&&(!validManualWorkRead(x.manual_request,x.manual_request_window,x.manual_request_resource_ref)||sourceJson(x.manual_request)!==sourceJson(work.manual_request)||sourceJson(x.manual_request_window)!==sourceJson(work.manual_request_window)||x.manual_request_resource_ref!==work.manual_request_resource_ref||x.feedback_semantics!=="MANAGER_DECLARATION_NOT_EXECUTION_ACCEPTANCE"||sourceJson(x.allowed_actions)!==sourceJson(["OBSERVE","CANCEL","COMPLETE"])||x.actual_consumption!==null||x.actual_operating_result!==null||x.successors.length!==0))throw Error("复核范围不符");
  return x;
 };
 const read=async()=>{const seq=++generation.current;setError("");setView(null);try{const x=await latest();if(seq===generation.current){
  setView(x);setAction(x.manual_request?"COMPLETE":x.state.status==="DEFERRED"?(x.state.recheck_id?"RESUME":"RECHECK"):x.state.status==="REVIEW_REQUIRED"?"DEFER":"OBSERVE");
 }}catch(e){if(seq===generation.current)setError(intakeError(e));}};
 React.useEffect(()=>{const f=()=>{if(document.visibilityState==="hidden"){++generation.current;setView(null);}else if(expanded.current)void read();};
 document.addEventListener("visibilitychange",f);return()=>{++generation.current;document.removeEventListener("visibilitychange",f);};},[path]);
 const st=view?.state;
 const options:ReviewAction[]=!view?.editable||!st||["SUPERSEDED","CANCELLED","COMPLETED_REPORTED"].includes(st.status)?[]:
  view.manual_request?view.allowed_actions!.filter(a=>a==="COMPLETE"||a==="OBSERVE"||a==="CANCEL"):st.status==="DEFERRED"?["RECHECK",...(st.recheck_id?["RESUME" as const,...(view.successors.length?["REVISE" as const]:[])]:[]),"CANCEL"]:
  st.status==="REVIEW_REQUIRED"?["OBSERVE","DEFER","KEEP",...(view.successors.length?["REVISE" as const]:[]),"CANCEL","COMPLETE"]:["OBSERVE","CANCEL","COMPLETE"];
 const eligibleInspections=(action==="RECHECK"?view?.recheck_inspections:view?.inspections)??[];
 const choice=eligibleInspections.find(x=>x.id===selected);
 const manual=view?.manual_request,completionMs=Date.parse(completedLocal),completedAt=manual?.release&&Number.isFinite(completionMs)?new Date(completionMs).toISOString():undefined,actualDate=manual?.release&&action==="COMPLETE"?(completedAt?.slice(0,10)??""):date;
 const execution=manual&&view?.manual_request_window?manualCompletionEvidence(manual,view.manual_request_window,actualDate,quantity,executionEvidence,Date.now(),completedAt):null;
 // The exact saved same-field inspection already records the factual
 // observation; linking it is a manager decision, not a second fact claim.
 const linkedObservation=!manual&&action==="OBSERVE"&&!!choice;
 const ready=!!st&&options.includes(action)&&(!!note.trim()||linkedObservation||!!manual&&action==="COMPLETE")&&(!manual||manual.valid_until_ms>Date.now())&&(!manual||action!=="COMPLETE"||!!execution)&&(action!=="OBSERVE"||!!choice||!!date)&&
  (action!=="COMPLETE"||!!actualDate)&&(action!=="RECHECK"||!!choice)&&(action!=="REVISE"||!!successor);
 const write=async()=>{
  if(!ready||!st||busy)return;
  const seq=generation.current;setBusy(true);setError("");
  const intent={action,note:manual&&action==="COMPLETE"?(note.trim()||"经理声明实际执行数量及证据，未独立验收"):linkedObservation?(note.trim()||"引用已完成巡田记录"):note.trim(),expected_event_id:st.last_id,
   ...(action==="OBSERVE"?{inspection_id:choice?.id??null,actual_on:choice?.actual_on??date}:{}),
   ...(action==="COMPLETE"?{actual_on:actualDate,...(manual&&execution?{manual_execution_evidence:execution}:{})}:{}),
   ...(action==="RECHECK"?{pause_id:st.pause_id,inspection_id:choice?.id}:{}),
   ...(action==="RESUME"?{pause_id:st.pause_id,recheck_id:st.recheck_id}:{}),
   ...(action==="REVISE"?{successor_id:successor,...(st.status==="DEFERRED"?{pause_id:st.pause_id,recheck_id:st.recheck_id}:{})}:{})};
  const fingerprint=JSON.stringify(intent);
  if(pending.current?.fingerprint!==fingerprint)pending.current={fingerprint,request_id:crypto.randomUUID()};
  try{
   const ack=await readIntakeRequest<{id:string}>(transport,"POST",path,{...intent,request_id:pending.current.request_id});
   const x=await latest();
   if(!x.events.some(e=>e.id===ack.id))throw Error("复核结果尚未读回，请重新核对。");
   pending.current=null;
   if(seq===generation.current){pick("");pickSuccessor("");setNote("");setDate("");setQuantity("");setExecutionEvidence("");setCompletedLocal("");await read();onChanged();}
  }catch(e){if(seq===generation.current){if(e instanceof ManagerApiError&&[401,403].includes(e.status))setView(null);setError(intakeError(e));}}
  finally{setBusy(false);}
 };
 return <details ref={detailsRef} onToggle={e=>{expanded.current=e.currentTarget.open;if(expanded.current)void read();else ++generation.current;}}>
  <summary ref={summaryRef}>{work.manual_request?(view?.worker_assignment_status?"人工任务状态":"报告人工执行或异常"):"现场事实与本措施复核"}</summary>
  <section aria-label="现场事实与措施复核">
   {work.manual_request?<p>仅提交已发生的人工执行事实或异常；系统保留原请求并独立复核。不代表实际消耗、成本、效果或执行验收。</p>:<p>先记录事实，再决定。此处只管理计划草案，不构成作业授权或执行验收。</p>}
   {error&&<p role="alert">{error}</p>}
   {work.manual_request&&view?.worker_assignment_status&&<p role="status">原人工任务：{({ASSIGNED:"已指派，待本人接单",ACCEPTED:"执行者本人已接单",ARRIVED:"执行者已开始",SUBMITTED:"执行者本人已提交回执，效果由系统独立核对",CANCELLED:"已取消，等待系统复核",EXPIRED:"已超时，等待系统复核",UNCONFIRMED:"任务关联待核验"}[view.worker_assignment_status])}。经理无需代录；不代表实际消耗或现场效果已确认。</p>}
   {work.manual_request&&view&&!view.editable&&!view.worker_assignment_status&&<p role="status">当前请求只读或不再有反馈权限，请等待系统重新核对，不补填旧结果。</p>}
   <button type="button" className="customerButton" disabled={busy} onClick={()=>void read()}>重新读取措施复核</button>
   {st&&view&&<><p role="status">措施状态：{measureReviewStatus[st.status]}</p>
    {st.status==="DEFERRED"&&!st.recheck_id&&<p>先在田块日常工作保存本次暂缓后的新巡田，再登记复查。以往复查不能恢复本次安排。</p>}
    {st.status==="DEFERRED"&&view.editable&&!st.recheck_id&&<>
     {view.recheck_inspections.length===0&&<p>还没有符合本次暂缓的巡田记录。</p>}
     <button type="button" className="customerButton" disabled={busy} onClick={()=>onOpenFieldWork(work.fact_id)}>前往田块日常工作</button>
    </>}
    {!manual&&(st.status==="REVIEW_REQUIRED"||st.status==="DEFERRED"&&st.recheck_id)&&<p>只处理本措施。改期前可先保存同类后继草案，再在此采用，不覆盖原记录。</p>}
    {view.events.length>0&&<ul>{view.events.map(e=><li key={e.id}>{reviewActions[e.input.action]}：{e.input.note}{e.inspection?" · 巡田日期 "+e.inspection.actual_on:""}{e.input.actual_on&&!e.inspection?" · 发生日期 "+e.input.actual_on:""}{e.input.successor_id?" · 后继 "+e.input.successor_id:""}{e.input.manual_execution_evidence&&<> · 声明数量 {e.input.manual_execution_evidence.actual_quantity} {manualUnitLabels[e.input.manual_execution_evidence.quantity_unit]} · 证据 {e.input.manual_execution_evidence.evidence_ref}（未验证）{e.input.manual_execution_evidence.completed_at?<> · 完成时点 {new Date(e.input.manual_execution_evidence.completed_at).toLocaleString("zh-CN")}</>:null}</>}</li>)}</ul>}
    {options.length>0&&<fieldset disabled={busy}>
     <label>复核操作<select aria-label="复核操作" value={action} onChange={e=>{setAction(e.target.value as ReviewAction);pick("");pickSuccessor("");setDate("");setCompletedLocal("");}}>{options.map(k=><option key={k} value={k}>{reviewActions[k]}</option>)}</select></label>
     {(action==="RECHECK"||action==="OBSERVE")&&<label>关联已完成巡田<select aria-label="关联已完成巡田" value={choice?.id??""} onChange={e=>pick(e.target.value)}><option value="">{action==="OBSERVE"?"直接记录实际情况":"选择本次暂缓后的巡田"}</option>{eligibleInspections.map(x=><option key={x.id} value={x.id}>{x.actual_on} · {x.title}</option>)}</select></label>}
     {(action==="COMPLETE"&&!manual?.release||action==="OBSERVE"&&!choice)&&<label>事实发生日期<input aria-label="事实发生日期" type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>}
     {action==="REVISE"&&<label>复核后继草案<select aria-label="复核后继草案" value={successor} onChange={e=>pickSuccessor(e.target.value)}><option value="">选择同类后继草案</option>{view.successors.map(x=><option key={x.id} value={x.id}>{x.date??"日期待核对"}</option>)}</select></label>}
     {manual&&action==="COMPLETE"&&<>{manual.release&&<><label>实际执行完成时间（当地时间）<input aria-label="实际执行完成时间" type="datetime-local" step="1" value={completedLocal} onChange={e=>setCompletedLocal(e.target.value)}/></label><p>核验用 UTC 时间：{completedAt??"尚未声明"}；必须在原请求发布后及允许时段内。</p></>}<label>实际执行数量（{manualUnitLabels[manual.quantity_unit]}）<input aria-label="实际执行数量" type="number" min="0" max={manual.requested_quantity} step="any" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label><label>实际执行证据来源<input aria-label="实际执行证据来源" maxLength={1000} value={executionEvidence} onChange={e=>setExecutionEvidence(e.target.value)}/></label></>}
     {linkedObservation&&<p>已关联原巡田记录，日期和原事实无需重复填写；这不是独立验收或作业执行确认。</p>}
     <label>{manual&&action==="COMPLETE"||linkedObservation?"补充说明（可选）":manual?"实际异常或未执行原因":"事实或决定理由"}<input aria-label="事实或决定理由" maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/></label>
     <button type="button" className="customerButton" disabled={!ready} onClick={()=>void write()}>保存本次复核</button>
    </fieldset>}
   </>}
  </section>
 </details>;
}
type ProposedResourceScenario={status:string;program_fact_id?:string;basis_fact_id?:string;candidate_id?:string;binding?:O5Binding;measure?:O5Template["measure"];window?:{start_date:string;end_date:string};resource_anchor_field_id?:string;resource_source_fact_id?:string|null;comparison?:(NonNullable<O5Saved["resource_comparison"]>&{action_authority:false})|null;capacity_comparison?:(NonNullable<O5Saved["capacity_comparison"]>&{action_authority:false})|null;semantics?:string;action_authority:false};
function ProposedCandidateResourceReview({field,program,transport,template,window,anchor,resourceFact,historySeason,disabled,label,onAdoptWindow}:{field:string;program:Program;transport:ManagerTransport;template:O5Template;window:{start_date:string;end_date:string};anchor:string;resourceFact:string|null;historySeason:string;disabled:boolean;label:(s:string)=>string;onAdoptWindow:(window:{start_date:string;end_date:string})=>void}){
 const [result,setResult]=React.useState<ProposedResourceScenario|null>(null),[alternative,setAlternative]=React.useState<ProposedResourceScenario|null>(null),[other,setOther]=React.useState({start_date:"",end_date:""}),[busy,setBusy]=React.useState(false),[error,setError]=React.useState("");
 const live=React.useRef(true);React.useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 const id=template.binding.science_candidate_id;
 const valid=!!id&&!!window.start_date&&!!window.end_date&&window.start_date<=window.end_date;
 const readScenario=async(requested:{start_date:string;end_date:string})=>{

   const path="/api/v1/manager/fields/"+part(field)+"/programs/"+part(program.payload.program_id)+"?view=production-plan&fact_id="+part(program.fact_id)+(historySeason?"&history_season_id="+part(historySeason):"")+(anchor!==field?"&resource_anchor_field_id="+part(anchor):"")+"&scenario_candidate_id="+part(id!)+"&scenario_basis_fact_id="+part(template.binding.basis_fact_id)+"&scenario_start="+part(requested.start_date)+"&scenario_end="+part(requested.end_date);
   const p=await readIntakeRequest<Program&{production_plan:O5Plan&{proposed_resource_scenario:ProposedResourceScenario}}>(transport,"GET",path),x=p.production_plan?.proposed_resource_scenario;
   if(p.fact_id!==program.fact_id||p.payload.field_id!==field||p.payload.season_id!==program.payload.season_id||!x||x.action_authority!==false||x.semantics!=="UNSAVED_MANAGER_WINDOW_RESOURCE_COMPARISON_ONLY"||
    x.program_fact_id!==program.fact_id||x.basis_fact_id!==template.binding.basis_fact_id||x.candidate_id!==id||!exactO5Binding(x.binding,template.binding)||sourceJson(x.measure)!==sourceJson(template.measure)||sourceJson(x.window)!==sourceJson(requested)||
    x.resource_anchor_field_id!==anchor||x.resource_source_fact_id!==resourceFact||!["COMPARISON_ONLY","NO_RECORD","NOT_AUTHORIZED"].includes(x.status)||
    (x.status==="COMPARISON_ONLY"?(!x.comparison||x.comparison.source_fact_id!==resourceFact||x.comparison.anchor_field_id!==anchor||x.comparison.action_authority!==false):x.comparison!==null)||!!x.capacity_comparison&&x.capacity_comparison.action_authority!==false)throw Error("changed");
   return x;
 };
 const otherValid=!!other.start_date&&!!other.end_date&&other.start_date<=other.end_date&&sourceJson(other)!==sourceJson(window);
 const run=async(compareTwo=false)=>{if(!valid||busy||disabled||compareTwo&&!otherValid)return;setBusy(true);setError("");setResult(null);setAlternative(null);
  try{
   // Both reads have identical version, candidate and resource binding, differing only by manager-entered dates.
   const first=await readScenario(window);const second=compareTwo?await readScenario(other):null;
   if(live.current){setResult(first);setAlternative(second);}
  }catch{if(live.current)setError("当前科学依据或资源版本已变化、不可读取；请刷新原计划后重新比较。");}
  finally{if(live.current)setBusy(false);}
 };
 const cells=(r:ProposedResourceScenario)=>{const c=r.comparison,seed=c?.seed_comparison,stock=c?.stock_comparison;
  const amount=(n:number|null|undefined,unit:string)=>valueText(n,unit);
  return {need:seed?amount(seed.required_seeds," 粒"):template.measure.kind==="BASE_FERTILIZATION"||template.measure.kind==="TOP_DRESSING"?amount(stock?.required_kg," kg"):amount(r.capacity_comparison?.required_gross_m3," m³"),
   available:seed?amount(seed.actual_available_seeds," 粒"):template.measure.kind==="BASE_FERTILIZATION"||template.measure.kind==="TOP_DRESSING"?amount(stock?.actual_available_kg," kg"):"实际供水未知",
   gap:seed?amount(seed.actual_gap_seeds," 粒"):template.measure.kind==="BASE_FERTILIZATION"||template.measure.kind==="TOP_DRESSING"?amount(stock?.actual_gap_kg," kg"):"实际供水缺口未知",
   declaredWater:amount(r.capacity_comparison?.declared_window_capacity_m3," m³"),
   personnel:(c?.personnel_equipment_candidates??[]).map(x=>x.name+"："+label(x.window_status)).join("；")||"未知",
   water:(c?.water_candidates??[]).map(x=>x.name+"："+label(x.window_status)).join("；")||"未知"};
 };

 const c=result?.comparison,seed=c?.seed_comparison,stock=c?.stock_comparison;
 return <section aria-label="第二层：保存前资源比较"><h4>第二层：保存前资源比较</h4>
 <p>先保留科学需求，再核对这个日期情景的资源。日期可调整；不自动改变播种密度、施肥或灌溉科学量。</p>
 <button type="button" className="customerButton" disabled={!valid||disabled||busy} onClick={()=>void run()}>{busy?"正在比较资源":"核对候选资源条件"}</button>
 {!valid&&<p>填写拟安排的起止日期即可比较，仍可不填日期保存草案。</p>}
 {valid&&<details><summary>比较另一个作业时间（可选）</summary><label>备选开始日期<input aria-label="备选开始日期" type="date" value={other.start_date} disabled={busy||disabled} onChange={e=>{setOther(v=>({...v,start_date:e.target.value}));setAlternative(null);}}/></label><label>备选结束日期<input aria-label="备选结束日期" type="date" value={other.end_date} disabled={busy||disabled} onChange={e=>{setOther(v=>({...v,end_date:e.target.value}));setAlternative(null);}}/></label>
 <button type="button" className="customerButton" disabled={!otherValid||busy||disabled} onClick={()=>void run(true)}>比较两个作业时间</button>
 {result&&alternative&&(()=>{const a=cells(result),b=cells(alternative);const rows=[["科学需求（不改变）",a.need,b.need],["实际可用量",a.available,b.available],["实际缺口",a.gap,b.gap],...(template.measure.kind==="IRRIGATION"?[["供水声明容量",a.declaredWater,b.declaredWater],["供水时段/条件",a.water,b.water]]:[]),["人员、设备时间",a.personnel,b.personnel]];
 return <section aria-label="两个工作时间资源对照"><p>同一科学候选、同一资源版本，仅比较拟定时间。成本、产量与科学作业窗口没有可靠依据时仍待评价，不排序。</p><table><thead><tr><th>条件</th><th>{window.start_date} — {window.end_date}</th><th>{other.start_date} — {other.end_date}</th></tr></thead><tbody>{rows.map(([name,a,b])=><tr key={name}><th>{name}</th><td>{a}</td><td>{b}</td></tr>)}</tbody></table><button type="button" className="customerButton" disabled={disabled||busy} onClick={()=>onAdoptWindow(other)}>采用备选日期（仅草案）</button></section>;})()}</details>}
 {error&&<p role="status">{error}</p>}
 {result&&<><p role="status">{result.status==="COMPARISON_ONLY"?"已按当前版本比较，尚未保存、分配或执行。":result.status==="NOT_AUTHORIZED"?"没有资源读取权限，实际可用量未知。":"尚无共享资源记录，实际可用量未知。"}</p>
 {seed&&<p>种子需求 {valueText(seed.required_seeds," 粒")}；实际可用 {valueText(seed.actual_available_seeds," 粒")}；实际缺口 {valueText(seed.actual_gap_seeds," 粒")}。{label(seed.status)}</p>}
 {stock&&(template.measure.kind==="BASE_FERTILIZATION"||template.measure.kind==="TOP_DRESSING")&&<p>肥料需求 {valueText(stock.required_kg," kg")}；申报库存 {valueText(stock.declared_count_kg," kg")}；申报缺口 {valueText(stock.gap_kg," kg")}；实际可用 {valueText(stock.actual_available_kg," kg")}；实际缺口 {valueText(stock.actual_gap_kg," kg")}。</p>}
 {c?.personnel_equipment_candidates.map(r=><p key={r.resource_id}>{r.name}：{label(r.window_status)}；未分配。</p>)}
 {result.capacity_comparison&&<p>供水声明窗口容量 {valueText(result.capacity_comparison.declared_window_capacity_m3," m³")}；需求 {valueText(result.capacity_comparison.required_gross_m3," m³")}；声明差额 {valueText(result.capacity_comparison.gap_m3," m³")}。实际可用量未知。</p>}
 {c?.water_candidates?.map(r=><p key={r.resource_id}>{r.name}：{label(r.window_status)}；配额差额 {valueText(r.quota_excess_m3," m³")}；实时可用水量未知。</p>)}
 <p>资源不足时可调整工作日期、补充或调配资源，或暂缓确认；缺乏可比较的成本和产量证据时不自动推荐降低科学需求。</p></>}
 </section>;
}
type AffectedWorkReview={work_fact_id:string;program_fact_id:string;basis_fact_id:string;kind:O5Kind;window:O5Saved["window"];reasons:string[];action_authority:false};
const affectedWorkReasonLabels:Record<string,string>={
 RESOURCE_RECHECK_REQUIRED:"原资源资料当前不可核对",
 RESOURCE_WINDOW_REVIEW:"资源可用时段或设备状态需复核",
 WATER_QUOTA_REVIEW:"用水需求超过登记额度",
 WATER_CAPACITY:"需求超过登记供水能力",
 SEED_SHORTFALL:"已核实种子数量有缺口",
 DECLARED_STOCK_SHORTFALL:"申报肥料库存不足",
 SCIENCE_SUPPORT_RECHECK:"原科学依据当前不可完整核对",
 IRRIGATION_THRESHOLD_RECHECK:"当前水分参考低于阈值；不等于无需灌溉",
 FERTILIZER_REFERENCE_CHANGED:"当前肥料参考与原安排不同",
 SOWING_REFERENCE_CHANGED:"当前播种参考与原安排不同",
 SOWING_WINDOW_RECHECK:"原安排日期已无当前可核对的条件播种时段，请复核时间与田间条件；原安排未自动修改"
};
// Only read the existing authorized, exact-plan projection. The service
// determines whether an arrangement needs review; the UI does not infer it
// from dates, a device reading or the existence of a new fact.
function AffectedWorkReviewView({field,program,transport,disabled,onOpen}:{field:string;program:Program;transport:ManagerTransport;disabled:boolean;onOpen:(work:string)=>void}){
 const [rows,setRows]=React.useState<AffectedWorkReview[]|null>(null),[status,setStatus]=React.useState("正在核对原工作");
 React.useEffect(()=>{
  let live=true,serial=0,timer:ReturnType<typeof setTimeout>|undefined;
  const clear=()=>{++serial;clearTimeout(timer);setRows(null);};
  const read=async()=>{if(document.visibilityState==="hidden")return;const seq=++serial;
   try{
    const path="/api/v1/manager/fields/"+part(field)+"/programs/"+part(program.payload.program_id)+"?view=production-plan&fact_id="+part(program.fact_id);
    const p=await readIntakeRequest<Program&{production_plan:O5Plan&{affected_work_review?:AffectedWorkReview[]}}>(transport,"GET",path),v=p.production_plan,x=v?.affected_work_review;
    if(!live||serial!==seq||String(document.visibilityState)==="hidden")return;
    if(p.fact_id!==program.fact_id||p.payload?.field_id!==field||p.payload.program_id!==program.payload.program_id||p.payload.season_id!==program.payload.season_id||!v||v.program_fact_id!==p.fact_id||v.season_id!==p.payload.season_id||v.semantics!=="CURRENT_DECLARATIONS_AND_EXACT_WORK_READBACK_NOT_SCIENTIFIC_PLAN"||v.action_authority!==false||v.test_only!==true||v.production_eligible!==false||v.saved_source_scope_unavailable===true||v.sources.work_status!=="READ"||!Array.isArray(x)||!Array.isArray(v.production_measures)||new Set(x.map(r=>r.work_fact_id)).size!==x.length||x.some(r=>r.program_fact_id!==p.fact_id||r.action_authority!==false||!id(r.work_fact_id)||!id(r.basis_fact_id)||!Object.prototype.hasOwnProperty.call(o5KindLabels,r.kind)||!Array.isArray(r.reasons)||!r.reasons.length||r.reasons.some(code=>!Object.prototype.hasOwnProperty.call(affectedWorkReasonLabels,code))||v.production_measures.filter(w=>w.fact_id===r.work_fact_id&&w.program_fact_id===r.program_fact_id&&w.basis_fact_id===r.basis_fact_id&&w.measure.kind===r.kind&&w.action_authority===false&&sourceJson(w.window??null)===sourceJson(r.window)).length!==1))throw Error("原工作核对范围不符");
    setRows(x);setStatus("已核对当前可读取的工作");
   }catch(e){if(live&&serial===seq){setRows(null);setStatus("当前工作影响暂不可核对");}}
   finally{if(live&&serial===seq)timer=setTimeout(()=>void read(),10000);}
  };
  const visible=()=>{clear();if(document.visibilityState!=="hidden")void read();};document.addEventListener("visibilitychange",visible);void read();
  return()=>{live=false;++serial;clearTimeout(timer);document.removeEventListener("visibilitychange",visible);};
 },[field,program.fact_id,transport]);
 return <section aria-label="需要核对的原工作"><h3>需要核对的原工作</h3><p role="status">{status}</p>
 {rows?.length?rows.map(row=><article key={row.work_fact_id} className="r2WorkSummary"><strong>{o5KindLabels[row.kind]}</strong><p>{arrangementDates(row.window)}</p>{row.reasons.map(code=><p key={code}>{affectedWorkReasonLabels[code]}</p>)}<button type="button" className="customerButton" disabled={disabled} onClick={()=>onOpen(row.work_fact_id)}>查看并核对原安排</button></article>):rows?<p>当前可读取的工作未发现上述复核事项；不代表全部条件已满足。</p>:null}
 {rows&&rows.length>0&&<p>仅提出复核，原安排、库存和执行状态均未自动修改。</p>}
 </section>;
}
function AdrPlanScienceOverview({field,program,transport,onIntake,onPanel,onSoil}:{field:string;program:Program;transport:ManagerTransport;onIntake:(kind:IntakeKind)=>void;onPanel:(p:FieldPanel)=>void;onSoil:()=>void}){
 const [view,setView]=React.useState<O5Plan|null>(null),[status,setStatus]=React.useState("正在核对本季科学结果"),[reload,setReload]=React.useState(0);
 React.useEffect(()=>{
  let live=true,serial=0,timer:ReturnType<typeof setTimeout>|undefined;
  const clear=()=>{++serial;clearTimeout(timer);setView(null);};
  const read=async()=>{clear();if(document.visibilityState==="hidden")return;const seq=serial;
   try{
    const path="/api/v1/manager/fields/"+part(field)+"/programs/"+part(program.payload.program_id)+"?view=production-plan&fact_id="+part(program.fact_id);
    const p=await readIntakeRequest<Program&{production_plan:O5Plan}>(transport,"GET",path),v=p.production_plan;
    if(!live||serial!==seq)return;
    if(p.fact_id!==program.fact_id||p.payload.field_id!==field||p.payload.program_id!==program.payload.program_id||p.payload.season_id!==program.payload.season_id||v?.program_fact_id!==p.fact_id||v.season_id!==p.payload.season_id||v.semantics!=="CURRENT_DECLARATIONS_AND_EXACT_WORK_READBACK_NOT_SCIENTIFIC_PLAN")throw Error("计划依据不可核对");
    setView(v);setStatus("已核对本季可用科学结果");
   }catch{if(live&&serial===seq)setStatus("当前科学结果暂不可核对");}
   finally{if(live&&serial===seq)timer=setTimeout(()=>void read(),10000);}
  };
  const visible=()=>{if(document.visibilityState==="hidden")clear();else void read();};document.addEventListener("visibilitychange",visible);void read();
  return()=>{live=false;++serial;clearTimeout(timer);document.removeEventListener("visibilitychange",visible);};
 },[field,program.fact_id,transport,reload]);
 const x=view?.sources.current_science_preview,valid=!!x&&x.status==="CURRENT_REFERENCE_PREVIEW"&&x.persisted===false&&x.action_authority===false&&x.test_only===true&&x.production_eligible===false&&!!x.selection&&x.selection.seasonal_fact_id===view?.sources.seasonal_fact_id&&Array.isArray(x.selection.historical)&&x.selection.historical.length===0&&Array.isArray(x.candidates)&&x.candidates.every(c=>c.action_authority===false);
 const missing=valid?[...new Set(Object.values(x.results??{}).flatMap(r=>[...(r.missing_inputs??[]),...(r.reasons??[]),...(r.reason?[r.reason]:[])]))]:[];
 const selected=missing.flatMap(code=>o5ScienceGaps[code]?[{code,...o5ScienceGaps[code]}]:[]);
 return <section aria-label="本季科学结论与下一步" className="r2WorkSummary"><h3>本季科学结论与下一步</h3><p role="status">{status}</p>
 <AdrCurrentScienceReferenceV1 valid={valid} candidateCount={valid?x.candidates!.length:0} summary={valid?x.reference_summary:null}/>
 {selected.length>0&&<><h4>影响当前结论的资料</h4>{selected.map(g=><p key={g.code}>{g.text}{g.intake&&<button type="button" className="customerButton" onClick={()=>onIntake(g.intake!)}>补充种子或生产资料</button>}{g.panel&&<button type="button" className="customerButton" onClick={()=>g.panel==="data"?onSoil():onPanel(g.panel!)}>{g.panel==="data"?"补充土检或现有资料":"核对相应条件"}</button>}</p>)}</>}
 <div className="gxActionRow"><button type="button" className="customerButton" onClick={onSoil}>补充或核对土壤检测报告</button><button type="button" className="customerButton" onClick={()=>onIntake("seed")}>补充种子品种资料</button><button type="button" className="customerButton" onClick={()=>setReload(n=>n+1)}>重新评价当前资料</button><button type="button" className="customerButton gxPrimaryAction" onClick={()=>onPanel("plan")}>查看生产方案与资源比较</button></div>
 {missing.length>selected.length&&<details><summary>其他需要专业组核实的条件</summary><p>仍有未满足的方法、时空或应用条件，不由经理直接填写。</p></details>}
 </section>;
}
function O5PlanView({summaryOnly=false,windowOnly=false,productTrialPresent=false,ongoingSeason,onWindows,onSeasonClosed,field,program,seasons,transport,diagnosis,basisId,disabled,onPanel,onIntake,onWork,feedback,onCapture,onTemplate,onDeclaredSowingRevision,onDeclaredFertilizer,onCandidate,onFeedback,landChoices,priorReport,dirty,reviewNavigation,measureNavigation}:{summaryOnly?:boolean;windowOnly?:boolean;productTrialPresent?:boolean;reviewNavigation:ReviewNavigation;measureNavigation:{fact:string;onArrived:(found:boolean)=>void};ongoingSeason:boolean;onWindows:(x:PlanWindows|null)=>void;onSeasonClosed:(season:string)=>Promise<boolean>;field:string;program:Program;seasons:Season[];transport:ManagerTransport;diagnosis:string|null;basisId:string|null;disabled:boolean;onPanel:(p:FieldPanel)=>void;onIntake:(kind:IntakeKind)=>void;onWork:(fact:string)=>void;feedback:(fact:string)=>string;onCapture:(selection:O5Selection,report?:ReportRef)=>Promise<void>;onTemplate:(template:O5Template,schedule:O5Schedule)=>Promise<boolean>;onDeclaredSowingRevision:(work:O5Saved,schedule:O5Schedule)=>Promise<boolean>;onDeclaredFertilizer:(basis:string,measure:O5Template["measure"],schedule:O5Schedule)=>Promise<boolean>;onCandidate:(candidate:O5ReferenceCandidate,basis:string)=>Promise<void>;onFeedback:(work:O5Saved,next:O5Saved,decision:"REVISE"|"MAINTAIN",reason:string,result:string)=>Promise<boolean>;landChoices:{field_id:string;name:string}[];priorReport?:ReportRef;dirty:React.MutableRefObject<boolean>}){
 const [reportChoice,setReportChoice]=React.useState<ReportRef|undefined>(),[reportCatalog,setReportCatalog]=React.useState<SoilDoc[]|undefined>(),[resourceAnchor,setResourceAnchor]=React.useState(field),[scheduleKind,setScheduleKind]=React.useState<string|null>(null),[scheduleTemplate,setScheduleTemplate]=React.useState<O5Template|null>(null),[scheduleResource,setScheduleResource]=React.useState<{anchor:string;fact:string|null;status:string}|null>(null),[schedule,setSchedule]=React.useState({person:"",start:"",end:"",resources:""}),[feedbackId,setFeedbackId]=React.useState(""),[feedbackDraft,setFeedbackDraft]=React.useState({next:"",decision:"MAINTAIN" as "MAINTAIN"|"REVISE",reason:"",result:""});
 const [fert,setFert]=React.useState({open:false,label:"",rate:"",date:"",person:""});
 const [closeReason,setCloseReason]=React.useState(""),[closeBusy,setCloseBusy]=React.useState(false),[closeStatus,setCloseStatus]=React.useState(""),[closeUnknown,setCloseUnknown]=React.useState(false);
 const closeLock=React.useRef(false);

 const [editingNote,setEditingNote]=React.useState(false);
 const [declaredRevision,setDeclaredRevision]=React.useState<{work:string;basis:string;anchor:string;stock:string;start:string;end:string}|null>(null);
 React.useLayoutEffect(()=>{dirty.current=fert.open||editingNote||!!scheduleKind||!!feedbackId||!!declaredRevision||!!closeReason;return()=>{dirty.current=false;};},[scheduleKind,feedbackId,dirty,editingNote,declaredRevision,fert.open,closeReason]);
 const [view,setView]=React.useState<O5Plan|null>(null),[status,setStatus]=React.useState("正在读取当前生产方案"),[historySeason,setHistorySeason]=React.useState(""),[refresh,setRefresh]=React.useState(0);
 const measureDisabled=disabled||view?.measure_write_available===false||view?.saved_source_scope_unavailable===true;
 const measurePlanningDisabled=measureDisabled||!seasons.some(s=>s.season_id===program.payload.season_id&&["ACTIVE","PLANNED"].includes(s.status));
 React.useEffect(()=>{
  if(!measureNavigation.fact||!view||view.program_fact_id!==program.fact_id)return;
  const matched=view.production_measures.some(w=>w.fact_id===measureNavigation.fact);
  const anchor=matched?document.getElementById(arrangementAnchor(measureNavigation.fact)):null;
  if(anchor){anchor.focus({preventScroll:true});anchor.scrollIntoView({block:"start"});}
  measureNavigation.onArrived(Boolean(anchor));
 },[view,program.fact_id,measureNavigation.fact,measureNavigation.onArrived]);

 React.useEffect(()=>{if(view?.measure_write_available===false){setScheduleKind(null);setScheduleTemplate(null);setScheduleResource(null);setFert(f=>({...f,open:false}));setDeclaredRevision(null);setFeedbackId("");}},[view?.measure_write_available]);

 React.useEffect(()=>{
  onWindows(view?{field,version:program.fact_id,rows:view.phases.flatMap(ph=>(ph.reviews??[]).flatMap(r=>r.work.flatMap(w=>w.window?[{kind:r.kind,...w.window}]:[])))}:null);
  return ()=>onWindows(null);
 },[view,field,program.fact_id,onWindows]);
 const historyChoiceExplicit=React.useRef(false);
 const season=seasons.find(s=>s.season_id===program.payload.season_id);
 const previous=seasons.filter(s=>s.status==="CLOSED"&&!!s.end_date&&!!season?.start_date&&s.end_date<season.start_date);
 const closeSeason=async()=>{
  if(closeLock.current||closeUnknown||disabled||!view?.sources.season_close||!season||!closeReason.trim())return;
  closeLock.current=true;setCloseBusy(true);setCloseStatus("正在关闭这一已结束作物季");
  let acknowledged=false;
  try{
   const receipt=await readIntakeRequest<{season_id:string;fact_id:string;status:string}>(transport,"POST","/api/v1/manager/fields/"+part(field)+"/historical-production/"+part(season.season_id)+"/close",
    {program_id:program.payload.program_id,program_fact_id:program.fact_id,expected_updated_ts_ms:view.sources.season_close.expected_updated_ts_ms,request_id:crypto.randomUUID(),reason:closeReason.trim()});
   acknowledged=true;
   if(!id(receipt.fact_id)||receipt.season_id!==season.season_id||receipt.status!=="CLOSED"||!await onSeasonClosed(season.season_id))throw Error("关闭回执尚不可核对");
   setCloseReason("");setCloseStatus("作物季已关闭并回读确认。原计划未修改。");setRefresh(n=>n+1);
  }catch(e){
   const unknown=acknowledged||e instanceof ManagerApiError&&e.unknownWrite;
   setCloseUnknown(unknown);setCloseStatus(unknown?"关闭结果未确认，请先重新读取作物季，不要重复提交。":intakeError(e));setRefresh(n=>n+1);
  }finally{closeLock.current=false;setCloseBusy(false);}
 };

 React.useEffect(()=>{
  let live=true,seq=0,timer:ReturnType<typeof setTimeout>|undefined;
  const read=async()=>{const n=++seq;
   try{
    const path="/api/v1/manager/fields/"+part(field)+"/programs/"+part(program.payload.program_id)+"?view=production-plan&fact_id="+part(program.fact_id)+(historySeason?"&history_season_id="+part(historySeason):"")+(resourceAnchor!==field?"&resource_anchor_field_id="+part(resourceAnchor):"");
    const [p,catalog]=await Promise.all([readIntakeRequest<Program&{production_plan:O5Plan}>(transport,"GET",path),readPlanReportDocuments(transport,field).then(d=>(d??[]).filter(r=>r.latest_revision&&r.current_context_eligible),()=>undefined)]),x=p.production_plan;
    if(p.fact_id!==program.fact_id||p.payload.field_id!==field||p.payload.program_id!==program.payload.program_id||p.payload.season_id!==program.payload.season_id||!x||x.program_fact_id!==p.fact_id||x.season_id!==p.payload.season_id||x.semantics!=="CURRENT_DECLARATIONS_AND_EXACT_WORK_READBACK_NOT_SCIENTIFIC_PLAN"||x.test_only!==true||x.action_authority!==false||x.production_eligible!==false||x.season_period?.semantics!=="REGISTERED_SEASON_PERIOD_NOT_ACTION_WINDOW"||!Array.isArray(x.phases)||!Array.isArray(x.works)||!Array.isArray(x.source_bound_measure_templates)||!Array.isArray(x.production_measures)||!x.shared_resources||x.shared_resources.action_authority!==false||x.shared_resources.anchor_field_id!==resourceAnchor||!Array.isArray(x.shared_resources.resources)||!["NOT_AUTHORIZED","NO_RECORD","READABLE_CURRENT"].includes(x.shared_resources.status)||[...x.source_bound_measure_templates,...(x.planning_only_drafts??[])].some(t=>!Object.prototype.hasOwnProperty.call(o5KindLabels,t.measure.kind)||t.binding.program_fact_id!==p.fact_id||t.binding.basis_fact_id!==x.sources.production_basis?.basis_fact_id||!isSha(t.binding.production_evidence_sha256)||t.binding.production_evidence_sha256!==x.sources.production_basis?.input_sha256||t.binding.seasonal_fact_id!==x.sources.production_basis?.seasonal_fact_id||!!t.binding.mcft_trace&&(t.binding.mcft_trace.scope.field_id!==field||t.binding.mcft_trace.scope.season_id!==p.payload.season_id)||!!t.binding.scientific_reference&&(t.binding.scientific_reference.basis_fact_id!==t.binding.basis_fact_id||t.binding.scientific_reference.result_sha256!==t.binding.science_bundle_sha256)||sourceJson(t.binding.history_refs??[])!==sourceJson(x.sources.production_basis?.historical_refs??[])||t.binding.action_authority!==false||!Array.isArray(t.binding.missing_scientific_inputs))||x.production_measures.some(m=>!id(m.fact_id)||m.action_authority!==false||m.actual_result!==null||m.autonomous_reference&&!validAutonomousRef(m.autonomous_reference)||m.manual_request&&(!validManualWorkRead(m.manual_request,m.manual_request_window,m.manual_request_resource_ref)||m.manual_request_semantics!=="SYSTEM_REQUEST_FOR_HUMAN_EXECUTION_TEST_ONLY"||m.actual_consumption!==null||!!m.autonomous_reference)||m.status?.startsWith("AUTONOMOUS_REFERENCE_")&&!m.autonomous_reference)||x.phases.some(ph=>!o5PhaseLabels[ph.phase]||!Array.isArray(ph.measures)||ph.measures.some(m=>m.action_authority!==false||m.scientific_window!==null||m.actual_result!==null||!Array.isArray(m.source_fact_ids)))||x.works.some(w=>!id(w.fact_id)||w.actual_result!==null||!["CURRENT_VERSION_DRAFT","PREVIOUS_VERSION_DRAFT"].includes(w.status)))throw Error("生产方案范围或版本不一致");
    if(live&&n===seq&&document.visibilityState!=="hidden"){setView(x);setReportCatalog(catalog);setStatus("已读取当前计划及已授权来源");}
   }catch(e){if(live&&n===seq){setView(null);setReportCatalog(undefined);setStatus(intakeError(e));}}
   if(live&&n===seq&&document.visibilityState!=="hidden")timer=setTimeout(()=>void read(),10000);
  };
  const visibility=()=>{++seq;if(timer!==undefined)clearTimeout(timer);setView(null);setReportCatalog(undefined);setStatus("返回页面后重新核对生产方案");if(document.visibilityState!=="hidden")void read();};
  document.addEventListener("visibilitychange",visibility);void read();return()=>{live=false;++seq;if(timer!==undefined)clearTimeout(timer);document.removeEventListener("visibilitychange",visibility);};
 },[field,program.fact_id,program.payload.program_id,program.payload.season_id,historySeason,resourceAnchor,transport,refresh]);
 const route=(code:string)=>{if(code==="VERIFY_ARABLE_AREA")onIntake("arable");else if(code==="VERIFY_SEED_AND_LOT")onIntake("seed");else if(code==="REVIEW_HISTORICAL_PRODUCTION")onIntake("history");else if(code==="ASSESS_IRRIGATION_AND_SUPPLY")onPanel("resources");else if(code==="REVIEW_TARGET_AND_HARVEST_MEASUREMENT")onPanel("data");else onPanel("science");};
 const label=(s:string)=>o5Status[s]??({MANAGER_FEEDBACK_RECORDED:"已记录经理反馈",SCIENTIFIC_REFERENCE_CANDIDATE_ONLY:"科学参考候选",EXCEEDS_DECLARED_COUNT:"超过声明库存",WITHIN_DECLARED_COUNT_ONLY:"未超过声明库存",EXCEEDS_DECLARED_CAPACITY:"超过声明供水容量",WITHIN_DECLARED_CAPACITY_ONLY:"未超过声明容量",SOURCE_CHANGED_REEVALUATION_REQUIRED:"资料变化，需要重新评价",SOURCE_CHANGED_REASSESSMENT_REQUIRED:"科学来源或真实资料变化，需要重新评价",NO_RETAINED_SCIENCE:"尚未保存科学来源依据",NOT_CHECKED:"尚未完成当前来源核对",MATCHES_CURRENT:"与当前资料一致",SOURCE_RIGHTS_NOT_ESTABLISHED:"来源使用权未确认",REUSE_RIGHTS_NOT_ESTABLISHED_FOR_COMMERCIAL_USE:"商业复用权未确认",ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION:"允许复用建议，需注明来源",PRIOR_WRITTEN_PERMISSION_REQUIRED:"需要事先书面许可",LOCAL_SOURCE_DISCOVERY_REQUIRED:"尚无已匹配的当地来源",REGION_UNRESOLVED:"田块地区尚未识别",EXISTING_METHOD_DOMAIN_CANDIDATE_ONLY:"已匹配方法候选，尚未完成适用性确认",METHOD_CROSSWALK_REQUIRED:"Nmin检测方法与CBGV建议尚未建立等价关系",NMIN_METHOD_CROSSWALK_NOT_ESTABLISHED:"Nmin检测方法等价性尚未验证",PRODUCT_SCOPE_NOT_SUPPORTED:"当前作物用途不在该参考范围",EXACT_MCFT_STATE_FORECAST_HYDRAULIC_AND_DAILY_SUPPORT_REQUIRED:"等待精确MCFT科学输入",SELECTED_SOURCE_DIFFERS:"选定历史资料变化",SELECTED_SOURCE_MATCHES:"历史资料一致",DECLARED_AVAILABLE_OVERLAP_ONLY:"声明时段有重叠",DECLARED_UNAVAILABLE_OVERLAP:"声明不可用时段重叠",NO_DECLARED_AVAILABLE_OVERLAP:"登记可用时段未覆盖计划日期",DECLARED_PARTIAL_AVAILABILITY:"登记可用时段仅覆盖部分计划日期，请核对具体作业时间",INDEPENDENT_DISPLAY_UNAVAILABLE:"模型独立显示权限或资料不可用",DISPLAY_PAIR_DIFFERS_FROM_BASIS:"当前模型版本与依据不同",NO_EXACT_BASIS_PAIR:"尚无精确模型依据",DECLARATION_INCOMPLETE:"声明资料不完整",EXACT_CURRENT_SEED_IDENTITY_REQUIRED:"需要核对当前季种子身份",NO_DECLARED_SEED_LOT_MATCH:"没有精确匹配的种子批次",AMBIGUOUS_DECLARED_SEED_LOT:"种子批次匹配不唯一",DECLARED_COMMITMENT_OVERLAP:"已有工作承诺时间重叠",DECLARED_MEASURE_MISMATCH:"登记用途不适用于本措施",DECLARED_EQUIPMENT_NOT_READY:"设备登记状态不可投入本措施",READY:"登记为可用",MAINTENANCE:"维护中",UNAVAILABLE:"不可用",NOT_CAPTURED:"此措施尚未绑定资源版本",RESOURCE_ANCHOR_CHANGED:"资源登记田块已切换",RESOURCE_SOURCE_CHANGED:"资源资料版本已变化",RESOURCE_SOURCE_MISSING:"原资源资料版本已不存在",CURRENT_RESOURCE_VERSION:"已绑定当前资源资料版本",READABLE_CURRENT:"已读取当前资源资料"} as Record<string,string>)[s]??"待核对";
 const refreshAfter=async<T,>(fn:()=>Promise<T>)=>{const result=await fn();setRefresh(n=>n+1);return result;};
 const retained=view?.sources.production_basis,selectedHistory=view?.sources.historical,historyRefs=retained?.historical_refs??[];
 const retainedHistorySeason=historyRefs.length===1?historyRefs[0].season_id:null;
 // Restore only the already saved exact history selection. Never choose a new season automatically.
 React.useEffect(()=>{if(!historyChoiceExplicit.current&&!historySeason&&retainedHistorySeason&&previous.some(s=>s.season_id===retainedHistorySeason)){setView(null);setStatus("正在回读已保存的历史资料");setHistorySeason(retainedHistorySeason);}},[historySeason,retainedHistorySeason,previous]);
 const reportChoices=reportCatalog??[];
 const reportAnchor=reportChoice??priorReport;
 const chosenReport=currentPlanReport(reportChoices,reportAnchor);
 // Advance an explicit selection monotonically, including across temporary
 // unavailability. A different document, duplicate or rollback never matches.
 React.useEffect(()=>{if(reportChoice&&chosenReport&&chosenReport.revision>reportChoice.revision)setReportChoice(old=>old&&reportKey(old)===reportKey(reportChoice)?{document_id:chosenReport.document_id,revision:chosenReport.revision,candidate_sha256:chosenReport.candidate_sha256}:old);},[reportChoice,chosenReport]);
 const captureAvailability=view?.sources.science_capture_availability;
 const operatingOnlyHistory=!!(historySeason&&view?.sources.history_operating_reference_only===true&&view.sources.history_status==="NO_RECORD"&&view.sources.prior_operating_reference?.season_id===historySeason&&view.sources.prior_operating_reference.status==="RECORDED_LINES_ONLY"&&!historyRefs.length);
 const historyNeedsReview=!!((historySeason&&view?.sources.history_status!=="RECORDED_DECLARATION"&&!operatingOnlyHistory)||
  (historyRefs.length&&!(historyRefs.length===1&&selectedHistory?.season_id===historyRefs[0].season_id)));
 const captureIssues=[
  ...(captureAvailability==="INPUT_READ_NOT_AUTHORIZED"?["当前账号无权读取本季生产资料或科学依据，请联系农场管理员核对权限。"]:[]),
  ...(captureAvailability==="CAPTURE_NOT_AUTHORIZED"?["当前账号可查看科学预览，但无权生成或更新候选方案。"]:[]),
  ...(captureAvailability==="SEASON_PERIOD_REQUIRED"?["原作物季缺少可用的起止日期。请核对这一季的登记，不要重新开季。"]:[]),
  ...(view&&!["RECORDED_DECLARATION","NO_RECORD"].includes(view.sources.seasonal_status)&&!captureAvailability?["本季生产资料暂不可读取。"]:[]),
  ...(historyNeedsReview?["请核对计划原来引用的历史季，更新时不会自动丢弃这项资料。"]:[]),
  ...(reportCatalog===undefined?["土检报告目录尚未核对，请刷新生产方案。"]:
    (reportAnchor||reportChoices.length>1)&&!chosenReport?["请确认本计划要使用的土检报告；系统不会自动替换原报告。"]:[])
 ];
 const captureReady=!!view&&captureIssues.length===0;
 const hasSeedBalance=view?.production_measures.some(w=>w.program_fact_id===view.program_fact_id&&
  w.resource_comparison?.source_fact_id===view.shared_resources.fact_id&&w.resource_comparison?.seed_comparison?.actual_available_seeds!=null);
 const preview=view?.sources.current_science_preview;
 const savedReference=view?.sources.saved_science_reference;
 const [expiredReference,setExpiredReference]=React.useState<typeof savedReference>(null);
 React.useEffect(()=>{
  if(!savedReference||!Number.isSafeInteger(savedReference.read_valid_until_ms))return;
  const timer=setTimeout(()=>setExpiredReference(savedReference),Math.max(0,savedReference.read_valid_until_ms-Date.now()));
  return ()=>clearTimeout(timer);
 },[savedReference]);
 const savedReferenceCurrentView=savedReference?.basis_fact_id===retained?.basis_fact_id&&
  savedReference?.program_fact_id===program.fact_id&&savedReference?.test_only===true&&
  savedReference.production_eligible===false&&savedReference.action_authority===false&&savedReference!==expiredReference&&
  Number.isSafeInteger(savedReference.read_valid_until_ms)&&savedReference.read_valid_until_ms>Date.now()?savedReference:null;
 const previewCandidates=preview?.status==="CURRENT_REFERENCE_PREVIEW"&&preview.persisted===false&&preview.action_authority===false&&preview.test_only===true&&preview.production_eligible===false&&!!preview.selection&&preview.selection.seasonal_fact_id===view?.sources.seasonal_fact_id&&sourceJson(preview.selection.historical)===sourceJson(selectedHistory?[{season_id:selectedHistory.season_id,fact_id:selectedHistory.fact_id}]:[])&&sourceJson(preview.soil_report??null)===sourceJson(chosenReport?{document_id:chosenReport.document_id,revision:chosenReport.revision,candidate_sha256:chosenReport.candidate_sha256}:null)&&Array.isArray(preview.candidates)&&preview.candidates.every(c=>c.action_authority===false&&Object.prototype.hasOwnProperty.call(o5KindLabels,c.measure.kind))?preview.candidates:null;
 const currentTemplates=[...(view?.source_bound_measure_templates??[]),...(view?.planning_only_drafts??[])];
 const canRearrangeDeclaredSowing=(w:O5Saved)=>!!view&&view.shared_resources.status==="READABLE_CURRENT"&&!!view.shared_resources.fact_id&&
  !w.feedback&&!!w.resource_source_fact_id&&!w.source_binding&&w.measure.kind==="SOWING"&&w.program_fact_id===program.fact_id&&w.basis_fact_id===basisId&&
  w.basis_fact_id===retained?.basis_fact_id&&retained.seasonal_state==="MATCHES_CURRENT"&&w.resource_review.status==="RESOURCE_SOURCE_CHANGED"&&
  w.resource_comparison?.source_fact_id===view.shared_resources.fact_id&&w.resource_comparison.seed_comparison?.actual_gap_seeds===0&&
  !view.source_bound_measure_templates.some(t=>t.measure.kind==="SOWING");
 const templateKey=(t:O5Template)=>t.binding.science_candidate_id??t.measure.kind;
 const templateName=(t:O5Template)=>o5KindLabels[t.measure.kind]+(t.planning_only?" · 待评价":"")+(t.binding.science_candidate_id==="N_BASE_REFERENCE"?" · 氮素参考":t.binding.science_candidate_id==="P_BASE_REFERENCE"?" · 磷素参考":t.binding.science_candidate_id?" · 科学参考":"");
 const templateCurrent=!!retained&&basisId===retained.basis_fact_id&&retained.seasonal_state==="MATCHES_CURRENT"&&retained.science_state==="MATCHES_CURRENT"&&(!historySeason||retained.history_state==="SELECTED_SOURCE_MATCHES");
 const scheduleMatches=(t:O5Template)=>!!scheduleTemplate&&exactO5Binding(t.binding,scheduleTemplate.binding)&&sourceJson(t.measure)===sourceJson(scheduleTemplate.measure);
 const resourceMatches=!!view&&!!scheduleResource&&scheduleResource.anchor===view.shared_resources.anchor_field_id&&scheduleResource.fact===view.shared_resources.fact_id&&scheduleResource.status===view.shared_resources.status;
 const openSchedule=(t:O5Template,prior?:O5Saved)=>{if(!view||!templateCurrent||measurePlanningDisabled||scheduleKind)return;setScheduleTemplate(t);setScheduleResource({anchor:view.shared_resources.anchor_field_id,fact:view.shared_resources.fact_id,status:view.shared_resources.status});setScheduleKind(templateKey(t));setSchedule({person:prior?.responsible_party??"",start:prior?.window?.start_date??"",end:prior?.window?.end_date??"",resources:prior?.resource_need??""});};
 const closeSchedule=()=>{setScheduleKind(null);setScheduleTemplate(null);setScheduleResource(null);};
 const saveSchedule=(t:O5Template)=>{if(measurePlanningDisabled||!view||!scheduleResource||!resourceMatches||!templateCurrent||!scheduleMatches(t)||t.binding.basis_fact_id!==view.sources.production_basis?.basis_fact_id)return;const {person,start,end,resources}=schedule;if((start||end)&&(!start||!end||start>end))return;void refreshAfter(()=>onTemplate(t,{responsible_party:person.trim()||null,...(start&&end?{declared_work_window:{start_date:start,end_date:end}}:{}),...(resources.trim()?{declared_resource_need:resources.trim()}: {}),...(scheduleResource.fact?{resource_anchor_field_id:scheduleResource.anchor,resource_source_fact_id:scheduleResource.fact}:{})})).then(ok=>{if(ok)closeSchedule();});};
 const mcft=view?.sources.mcft_reference,points=mcft?.forecast_points,arrangementDay=farmManagerLocalDay(new Date());
 if(windowOnly)return null;
 return <section aria-label={ongoingSeason?"在产计划与阶段安排":"耕种前准备计划"} className={summaryOnly?"r2Stage gxTwoLayerSummary":"r2Stage"}><h3>生产方案与阶段安排</h3><p role="status">{status}</p><p>{summaryOnly?"只显示同一原计划的已获权参考；详细候选、依据和安排在完整方案中。":"根据当前计划版本及授权资料读取。措施状态不是作业批准；科学窗口、剂量、实际资源及结果尚未建立时保留未知。"}</p>
 {!summaryOnly&&previous.length>0&&<label>选择参考历史作物季（可选）<select aria-label="选择参考历史作物季" value={historySeason} disabled={disabled} onChange={e=>{historyChoiceExplicit.current=true;setView(null);setStatus("正在读取生产方案");setHistorySeason(e.target.value);}}><option value="">不选择历史季</option>{previous.map(s=><option key={s.season_id} value={s.season_id}>{cropName(s.crop)} · {s.start_date??"未知"} — {s.end_date}</option>)}</select></label>}
 <button type="button" className="customerButton" disabled={disabled} onClick={()=>{setView(null);setStatus("正在读取生产方案");setRefresh(x=>x+1);}}>刷新生产方案</button>
 {view&&<>
 {(!summaryOnly||!productTrialPresent)&&<AutonomousStatusSummary status={view.autonomous_status}/> }
 <AutonomousPlanReferences measures={view.production_measures} compact={summaryOnly}/>
 <SeasonalScienceBaselineView compact={summaryOnly} baseline={view.sources.seasonal_science_baseline} preview={preview} previewCandidates={previewCandidates} program={program} period={view.season_period}/>
 {ongoingSeason&&<ManagerFopStageReviewV1 review={view.sources.stage_review} plan={program.fact_id} basis={basisId} kindLabels={o5KindLabels}/>}
 {summaryOnly?<section className="gxResourceDecisionSummary" aria-label="第二层：实施条件"><h3>第二层：实施条件</h3><p>{view.shared_resources.status==="NOT_AUTHORIZED"?"当前无资源读取权限，实施条件未知。":view.shared_resources.resources.length?"已有获权资源资料，实际可用量及缺口以原措施的资源比较为准。":"尚无已返回资源资料，不代表零库存。可先查看科学基准。"} </p><p>已返回经理生产措施 {view.production_measures.filter(w=>!w.autonomous_reference&&!w.manual_request).length} 项、系统人工执行请求 {view.production_measures.filter(w=>!!w.manual_request).length} 项（当前读取范围）；未见回执不代表没有实施。尚未建立全局最优或自动分配结论。</p><div className="gxActionRow"><button type="button" className="customerButton gxPrimaryAction" disabled={disabled} onClick={()=>onPanel("plan")}>打开完整生产方案</button><button type="button" className="customerButton" disabled={disabled} onClick={()=>onPanel("resources")}>核对资源与缺口</button><button type="button" className="customerButton" disabled={disabled} onClick={()=>onPanel("work")}>查看工作与反馈</button></div></section>:<>
 <section id="current-plan-saved-measures" tabIndex={-1} aria-label="已保存生产措施与反馈"><h3>已保存生产措施与反馈</h3>
 {!view.production_measures.some(w=>!w.autonomous_reference)?<p>尚无已保存经理生产措施，或无权读取。</p>:view.production_measures.filter(w=>!w.autonomous_reference).sort((l,r)=>
    describeArrangement(l,program.fact_id,arrangementDay).rank-describeArrangement(r,program.fact_id,arrangementDay).rank||
    (l.window?.start_date??"9999").localeCompare(r.window?.start_date??"9999")||l.fact_id.localeCompare(r.fact_id)
  ).map(w=>{
   const state=describeArrangement(w,program.fact_id,arrangementDay),next=w.manager_review_summary?.successor;
   if(w.manual_request){const m=w.manual_request,window=w.manual_request_window;return <article key={w.fact_id} id={arrangementAnchor(w.fact_id)} tabIndex={-1} className="r2WorkSummary r2ArrangementCard" aria-label="系统请求人工执行"><strong>系统请求人工执行：{o5KindLabels[w.measure.kind]}（隔离测试）</strong><p>位置：当前田块 {field}；计划面积 {valueText(w.measure.area_ha," ha")}。{w.measure.kind==="BASE_FERTILIZATION"||w.measure.kind==="TOP_DRESSING"?<>肥料商品 {w.measure.product_label??"待核对"}。</>:null}计划版本 {w.program_fact_id===program.fact_id?"当前":"历史"}。</p><p>系统确定请求量 {m.requested_quantity} {manualUnitLabels[m.quantity_unit]}；{window?<>条件时段 {new Date(window.start_ms).toLocaleString("zh-CN")} 至 {new Date(window.end_ms).toLocaleString("zh-CN")}。</>:null}尚须实时核验。</p>{m.release&&<p>系统已在 {new Date(m.release.released_at_ms).toLocaleString("zh-CN")} 根据独立当前模型观测发布此人工请求，而非根据先前预测自行安排实际作业。当前源 {m.release.current_source_ref}；种批核验来源 {m.release.seed_quality_source_ref}。</p>}<p>授权资源依据 {w.manual_request_resource_ref}；人工能力依据 {m.human_capability_ref}；独立参考 {m.source_ref}。未建立真实生产方法资格、不自动派发。</p><p aria-label="人工任务送达状态">{Object.values(manualRequestDeliveryReadoutV1(w.responsible_party)).join(" · ")}。完成反馈须单独核实。</p>{w.manager_review_status==="COMPLETED_REPORTED"&&<p>经理声明已执行，实际消耗、成本与效果未独立验证。</p>}<MeasureReviewCard key={w.fact_id} field={field} program={program} work={w} transport={transport} onChanged={()=>setRefresh(n=>n+1)} openOnReturn={reviewNavigation.workId===w.fact_id} onArrived={reviewNavigation.onArrived} onOpenFieldWork={reviewNavigation.onOpenFieldWork}/></article>;}
   const successorAnchor=next&&id(next.fact_id)&&view.production_measures.some(x=>x.fact_id===next.fact_id&&x.fact_id!==w.fact_id)?arrangementAnchor(next.fact_id):null;
   return <article key={w.fact_id} id={arrangementAnchor(w.fact_id)} tabIndex={-1} className="r2WorkSummary r2ArrangementCard">
   <strong>{o5KindLabels[w.measure.kind]}</strong>
   <p aria-label="工作业务状态"><strong>{state.label}</strong></p>
   {w.program_fact_id!==program.fact_id&&<p>来源：历史计划版本</p>}
   <p>经理安排：<span aria-label="经理安排日期">{arrangementDates(w.window)}</span>；负责人 {w.responsible_party??"待确定"}；资源 {w.resource_need??"待核对"}。未派发。</p>
   {w.manager_review_summary?.decision_reason?<p aria-label={w.manager_review_status==="REVIEW_REQUIRED"?"现场事实":"决定原因"}>{w.manager_review_status==="REVIEW_REQUIRED"?"现场事实":"决定原因"}：{w.manager_review_summary.decision_reason}</p>:<p>安排依据：{w.reason}</p>}
   {state.label==="已替代"&&<p>后继日期：<span aria-label="后继安排日期">{next?arrangementDates(next.window):"暂不可核对"}</span>
    {successorAnchor&&<> · <a href={"#"+successorAnchor} onClick={e=>{const el=document.getElementById(successorAnchor);if(el){e.preventDefault();el.focus({preventScroll:true});el.scrollIntoView({block:"nearest"});}}}>定位后继安排</a></>}</p>}
   {w.manager_review_status==="COMPLETED_REPORTED"&&<p>经理声明，不是执行验收。</p>}
   {state.rank<5&&w.program_fact_id===program.fact_id&&previewCandidates&&<ScienceWorkComparison work={w} candidates={previewCandidates} reference={preview?.reference_summary}/>}
 {w.source_binding?<O5SourceDetails binding={w.source_binding}/>:<p>该措施未保存自动来源绑定，不能作为精确科学来源。</p>}<p>面积 {valueText(w.measure.area_ha," ha")}；声明总量 {valueText(w.summary?.declared_quantity,w.summary?.quantity_unit?" "+w.summary.quantity_unit:"")}（非科学推荐）。</p>
 <p>资源版本核对：{label(w.resource_review.status)}。{w.resource_review.status==="RESOURCE_SOURCE_CHANGED"?"保存措施时引用的资源资料已变化；系统已用当前版本重新比较，原措施仍保留。":w.resource_review.status==="NOT_CAPTURED"&&view.shared_resources.fact_id?"当前资源已登记；比较不等于原措施已绑定该版本。":""}</p>
 {view.shared_resources.fact_id&&!w.feedback&&w.program_fact_id===program.fact_id&&["RESOURCE_SOURCE_CHANGED","RESOURCE_ANCHOR_CHANGED","NOT_CAPTURED"].includes(w.resource_review.status)&&(()=>{const candidates=currentTemplates.filter(t=>t.measure.kind===w.measure.kind&&(t.binding.science_candidate_id??null)===(w.source_binding?.science_candidate_id??null));return candidates.length===1?<><button type="button" className="customerButton" disabled={measurePlanningDisabled||!templateCurrent||!!scheduleKind} onClick={()=>openSchedule(candidates[0],w)}>按当前资源创建后继工作草案</button>{scheduleKind===templateKey(candidates[0])&&<p>已打开上方工作草案，核对资源与原安排后确认保存。</p>}</>:<p>当前尚无唯一适用候选措施；可先更新科学依据，原计划和工作记录不变。</p>;})()}
 {canRearrangeDeclaredSowing(w)&&!declaredRevision&&<button type="button" className="customerButton" disabled={measurePlanningDisabled||!!scheduleKind||!!feedbackId} onClick={()=>setDeclaredRevision({work:w.fact_id,basis:w.basis_fact_id,anchor:view.shared_resources.anchor_field_id,stock:view.shared_resources.fact_id!,start:w.window?.start_date??"",end:w.window?.end_date??""})}>按已确认库存调整原播种工作</button>}
 {declaredRevision?.work===w.fact_id&&<section aria-label="调整原播种工作"><p>沿用原经理声明的播种量，只调整工作日期并绑定当前库存。不是科学建议，不会分配库存、扣减或执行作业。</p>
 <label>调整后开始日期<input aria-label="调整后开始日期" type="date" value={declaredRevision.start} disabled={disabled} onChange={e=>setDeclaredRevision({...declaredRevision,start:e.target.value})}/></label>
 <label>调整后结束日期<input aria-label="调整后结束日期" type="date" value={declaredRevision.end} disabled={disabled} onChange={e=>setDeclaredRevision({...declaredRevision,end:e.target.value})}/></label>
 {(!canRearrangeDeclaredSowing(w)||declaredRevision.basis!==w.basis_fact_id||declaredRevision.anchor!==view.shared_resources.anchor_field_id||declaredRevision.stock!==view.shared_resources.fact_id)&&<p role="status">库存、权限或依据已变化，取消后重新核对。</p>}
 <button type="button" className="customerButton" disabled={measurePlanningDisabled||!canRearrangeDeclaredSowing(w)||declaredRevision.basis!==w.basis_fact_id||declaredRevision.anchor!==view.shared_resources.anchor_field_id||declaredRevision.stock!==view.shared_resources.fact_id||!declaredRevision.start||!declaredRevision.end||declaredRevision.start>declaredRevision.end||(declaredRevision.start===w.window?.start_date&&declaredRevision.end===w.window?.end_date)}
 onClick={()=>void refreshAfter(()=>onDeclaredSowingRevision(w,{responsible_party:w.responsible_party,declared_work_window:{start_date:declaredRevision.start,end_date:declaredRevision.end},...(w.resource_need?{declared_resource_need:w.resource_need}:{}),resource_anchor_field_id:declaredRevision.anchor,resource_source_fact_id:declaredRevision.stock})).then(ok=>{if(ok)setDeclaredRevision(null);})}>保存调整后的工作草案</button>
 <button type="button" className="customerButton" disabled={disabled} onClick={()=>setDeclaredRevision(null)}>取消工作调整</button></section>}
 {w.capacity_comparison&&<p>本季供水声明容量：{label(w.capacity_comparison.status)}；窗口容量 {valueText(w.capacity_comparison.declared_window_capacity_m3," m³")}；声明差额 {valueText(w.capacity_comparison.gap_m3," m³")}。实际可用量未知。</p>}
 {w.resource_comparison&&<>{(w.measure.kind==="BASE_FERTILIZATION"||w.measure.kind==="TOP_DRESSING")&&<p>肥料库存比较：{label(w.resource_comparison.stock_comparison.status)}；需求 {valueText(w.resource_comparison.stock_comparison.required_kg," kg")}；申报库存 {valueText(w.resource_comparison.stock_comparison.declared_count_kg," kg")}；差额 {valueText(w.resource_comparison.stock_comparison.gap_kg," kg")}。{w.resource_comparison.stock_comparison.declared_package_count!==null&&w.resource_comparison.stock_comparison.package_content&&<>包装换算：{valueText(w.resource_comparison.stock_comparison.declared_package_count,"")} {w.resource_comparison.stock_comparison.package_unit??"包"} × {valueText(w.resource_comparison.stock_comparison.package_content.quantity,"")} {w.resource_comparison.stock_comparison.package_content.unit}/包。</>}（包装数量仅为申报换算。）实际可用量：{w.resource_comparison.stock_comparison.actual_available_kg==null?"未知":valueText(w.resource_comparison.stock_comparison.actual_available_kg," kg")}；实际差额：{w.resource_comparison.stock_comparison.actual_gap_kg==null?"未知":valueText(w.resource_comparison.stock_comparison.actual_gap_kg," kg")}。{w.resource_comparison.stock_comparison.inventory_evidence&&<>经理确认的肥料快照 {w.resource_comparison.stock_comparison.inventory_evidence.source_ref} · {w.resource_comparison.stock_comparison.inventory_evidence.version}（{w.resource_comparison.stock_comparison.inventory_evidence.as_of} 至 {w.resource_comparison.stock_comparison.inventory_evidence.valid_until}），快照预留 {valueText(w.resource_comparison.stock_comparison.inventory_evidence.reserved_kg," kg")}、已消耗 {valueText(w.resource_comparison.stock_comparison.inventory_evidence.consumed_kg," kg")}。{w.resource_comparison.stock_comparison.actual_available_kg===null?"快照未覆盖当前作业条件或有效期。":""}不是本田实耗、实际扣减或作业批准。</>}</p>}{w.resource_comparison.seed_comparison&&<p>种子批次比较：{label(w.resource_comparison.seed_comparison.status)}；当前季版本 {w.resource_comparison.seed_comparison.seasonal_fact_id??"未绑定"}；批次 {w.resource_comparison.seed_comparison.lot_ref??"未匹配"}；需求 {valueText(w.resource_comparison.seed_comparison.required_seeds," 粒")}；申报数量 {valueText(w.resource_comparison.seed_comparison.declared_count_seeds," 粒")}；差额 {valueText(w.resource_comparison.seed_comparison.gap_seeds," 粒")}。实际可用量：{w.resource_comparison.seed_comparison.actual_available_seeds==null?"未知":valueText(w.resource_comparison.seed_comparison.actual_available_seeds," 粒")}。
 {w.resource_comparison.seed_comparison.inventory_evidence&&<>经理确认的库存快照 {w.resource_comparison.seed_comparison.inventory_evidence.source_ref} · {w.resource_comparison.seed_comparison.inventory_evidence.version}（{w.resource_comparison.seed_comparison.inventory_evidence.as_of} 至 {w.resource_comparison.seed_comparison.inventory_evidence.valid_until}），快照预留 {valueText(w.resource_comparison.seed_comparison.reserved_seeds," 粒")}、已消耗 {valueText(w.resource_comparison.seed_comparison.consumed_seeds," 粒")}。{w.resource_comparison.seed_comparison.actual_available_seeds==null?"快照过期或未覆盖本次作业条件。":w.resource_comparison.seed_comparison.actual_gap_seeds!=null?"实际缺口 "+w.resource_comparison.seed_comparison.actual_gap_seeds+" 粒。":""}</>}本计划未分配、未扣减。</p>}{w.resource_comparison.personnel_equipment_candidates.map((r,i)=><div key={i}><p>{r.name}（{r.kind==="PERSONNEL"?"人员":"设备"}）：{label(r.window_status)}；{r.measure_fit==="MEASURE_FIT_UNKNOWN"?"适用用途尚未核对；":r.measure_fit==="DECLARED_MEASURE_MATCH"?"登记用途匹配；":null}{r.condition&&<>设备状态 {label(r.condition)}；</>}未分配。</p>{r.declared_commitment_overlaps.map((c,j)=><p key={j}>已声明时间冲突：{c.kind} · {c.start} — {c.end} · {c.source_ref}。此为登记承诺重叠，不代表实时占用或实际作业。</p>)}</div>)}{w.resource_comparison.water_candidates?.map(r=><section key={r.resource_id} aria-label={"共享供水比较："+r.name}><p>{r.name}：{r.window_status==="DECLARED_WATER_VALIDITY_NOT_COVERED"?"声明有效期未覆盖工作窗口":label(r.window_status)}；声明流量 {valueText(r.declared_flow_m3_per_h," m³/h")}；本措施需求 {valueText(r.required_gross_m3," m³")}。</p><p>申报期间总额度 {valueText(r.reported_quota_m3," m³")}（{r.quota_period_start??"未知"} — {r.quota_period_end??"未知"}）；{({VALIDITY_UNCONFIRMED:"供水有效期未覆盖或尚待核对",QUOTA_UNKNOWN:"额度未知",QUOTA_WINDOW_NOT_COVERED:"额度期间不覆盖工作窗口",DEMAND_UNKNOWN:"需求未评价，不计算额度差额",EXCEEDS_DECLARED_TOTAL_QUOTA:"需求超过申报总额度 "+valueText(r.quota_excess_m3," m³"),WITHIN_DECLARED_TOTAL_QUOTA_ONLY:"需求未超过申报总额度"} as Record<string,string>)[r.quota_status]??"待核对"}。实际可用水量、剩余额度及分配未知。</p>{r.declared_commitment_overlaps.map((c,i)=><p key={i}>已声明供水时间冲突：{c.kind} · {c.start} — {c.end} · {c.source_ref}。非实际占用或作业回执。</p>)}</section>)}<details><summary>资源比较版本与边界</summary><p>资源事实版本：{w.resource_comparison.source_fact_id}；登记田块：{w.resource_comparison.anchor_field_id}。</p><p>所有结果均为声明资料比较，不代表实际可用量、资源分配或作业授权。</p></details></>}
 {state.rank<5&&templateCurrent&&w.current_fertilizer_candidate_comparison&&(()=>{const c=w.current_fertilizer_candidate_comparison;if(c.basis_fact_id!==retained?.basis_fact_id||c.resource_source_fact_id!==view.shared_resources.fact_id||c.window_semantics!=="SAVED_WORK_DATES_SCENARIO_ONLY"||c.action_authority!==false)return null;return <p aria-label="新肥料候选库存比较">新候选按原工作日期 {c.window.start_date} — {c.window.end_date} 比较：需求 {valueText(c.required_kg," kg")}；申报库存 {valueText(c.declared_count_kg," kg")}；申报缺口 {valueText(c.gap_kg," kg")}；实际可用 {valueText(c.actual_available_kg," kg")}；实际缺口 {valueText(c.actual_gap_kg," kg")}。仅供修订核对，未修改原工作、未扣减库存，也不代表新日期或作业获准。</p>;})()}
 {(()=>{const comparison=w.current_sowing_candidate_comparison;
  if(!comparison||comparison.action_authority!==false||comparison.window_semantics!=="SAVED_WORK_DATES_SCENARIO_ONLY"||
   comparison.basis_fact_id!==retained?.basis_fact_id||comparison.resource_source_fact_id!==view.shared_resources.fact_id)return null;
  const seed=comparison.seed_comparison;
  return <p aria-label="新播种候选库存比较">新候选按原工作日期 {comparison.window.start_date} — {comparison.window.end_date} 比较：需求 {valueText(seed.required_seeds," 粒")}；实际可用 {valueText(seed.actual_available_seeds," 粒")}；实际缺口 {valueText(seed.actual_gap_seeds," 粒")}。{seed.actual_available_seeds==null?"库存量未知或快照不适用。":null}只供修订前核对，未修改原工作，也不代表新日期或作业获准。</p>;
 })()}
 {!w.feedback&&<MeasureReviewCard key={w.fact_id} field={field} program={program} work={w} transport={transport} onChanged={()=>setRefresh(n=>n+1)} openOnReturn={reviewNavigation.workId===w.fact_id} onArrived={reviewNavigation.onArrived} onOpenFieldWork={reviewNavigation.onOpenFieldWork}/>}
 {w.feedback?<p>经理{w.feedback.decision==="REVISE"?"修订":"维持"}：{w.feedback.reason}；声明结果：{w.feedback.manager_reported_result}。后继工作版本：{w.feedback.successor_work_fact_id}；后继依据：{w.feedback.successor_basis_fact_id}。{w.feedback.resource_source_fact_id?"反馈采用资源资料版本："+w.feedback.resource_source_fact_id+"。":""}非执行验收。</p>:w.manager_review_status?null:<><button type="button" className="customerButton" disabled={measureDisabled} onClick={()=>{setFeedbackId(w.fact_id);setFeedbackDraft({next:"",decision:"MAINTAIN",reason:"",result:""});}}>记录经理反馈与后继措施</button>{feedbackId===w.fact_id&&<section><p>先保存同类后继工作草案，再选择对应记录。系统校验后继计划和依据，不覆盖旧版本。</p><label>后继措施<select aria-label="后继生产措施" value={feedbackDraft.next} onChange={e=>setFeedbackDraft(d=>({...d,next:e.target.value}))}><option value="">请选择</option>{view.production_measures.filter(n=>!n.autonomous_reference&&!n.manual_request&&n.fact_id!==w.fact_id&&n.measure.kind===w.measure.kind&&n.program_fact_id===program.fact_id&&n.basis_fact_id===retained?.basis_fact_id).map((n,i)=><option key={n.fact_id} value={n.fact_id}>后继草案 {i+1} · {n.window?n.window.start_date:"日期待定"} · {n.responsible_party??"负责人待定"}</option>)}</select></label><label>反馈处理方式<select aria-label="反馈处理方式" value={feedbackDraft.decision} onChange={e=>setFeedbackDraft(d=>({...d,decision:e.target.value as "MAINTAIN"|"REVISE"}))}><option value="MAINTAIN">维持</option><option value="REVISE">修订</option></select></label><label>修订或维持原因<input aria-label="修订或维持原因" value={feedbackDraft.reason} maxLength={1000} onChange={e=>setFeedbackDraft(d=>({...d,reason:e.target.value}))}/></label><label>经理实际反馈<input aria-label="经理实际反馈" value={feedbackDraft.result} maxLength={1000} onChange={e=>setFeedbackDraft(d=>({...d,result:e.target.value}))}/></label><button type="button" className="customerButton" disabled={measureDisabled||!feedbackDraft.next||!feedbackDraft.reason.trim()||!feedbackDraft.result.trim()} onClick={()=>{const next=view.production_measures.find(n=>!n.autonomous_reference&&n.fact_id===feedbackDraft.next&&n.program_fact_id===program.fact_id&&n.basis_fact_id===retained?.basis_fact_id);if(!next)return;void refreshAfter(()=>onFeedback(w,next,feedbackDraft.decision,feedbackDraft.reason.trim(),feedbackDraft.result.trim())).then(ok=>{if(ok)setFeedbackId("");});}}>保存反馈</button><button type="button" className="customerButton" disabled={disabled} onClick={()=>setFeedbackId("")}>取消反馈编辑</button></section>}</>}
 </article>;})}</section>
 <section aria-label="自动生成生产候选方案"><h3>生成与更新生产候选方案</h3><p>已自动读取当前计划及授权来源。系统使用精确资料版本生成候选，不要求重复录入已取得的数值；没有科学依据的参数保持未知。</p>
 {operatingOnlyHistory&&<p>该往季只有已登记经营凭证，没有已确认的历史收获记录。本次仅作为经营参考，不填入科学依据；仍可使用本季资料生成候选。</p>}
 <p>当前资料：{label(view.sources.seasonal_status)}；{retained?"已保存科学输入依据 · "+label(retained.seasonal_state):"尚未绑定本季生产资料到决策依据"}。</p>
 {retained&&<p>历史资料：{label(retained.history_state)}。已有依据保留；更新将生成新的决策时点。</p>}{retained?.science_state==="SOURCE_CHANGED_REASSESSMENT_REQUIRED"&&<p role="status">当前地区知识来源、土检报告或生产资料与已保存 Basis 不同。旧措施候选已冻结；点击“更新候选生产方案”，系统将自动读取当前资料、重新评价并生成新的决策依据，保留旧版本。</p>}{retained?.science_state==="NO_RETAINED_SCIENCE"&&<p role="status">已有 Basis 尚未保存科学来源选择。更新候选生产方案即可自动绑定系统匹配的地区知识及现有真实资料。</p>}{retained&&basisId!==retained.basis_fact_id&&<p role="status">当前候选依据与已回读计划依据不同，请核对计划或更新候选方案后再保存措施。</p>}
 {(reportChoices.length>1||reportChoices.length===1&&!chosenReport)&&<label>选择已有确认土壤报告<select aria-label="候选生产方案使用的土壤报告" value={chosenReport?reportKey(chosenReport):""} disabled={disabled} onChange={e=>{const r=reportChoices.find(d=>reportKey(d)===e.target.value);if(r)setReportChoice({document_id:r.document_id,revision:r.revision,candidate_sha256:r.candidate_sha256});}}><option value="">请选择已保存报告</option>{reportChoices.map(r=><option key={reportKey(r)} value={reportKey(r)}>{r.original_name} · 版本 {r.revision}</option>)}</select></label>}{chosenReport&&<p>科学评价引用现有报告：{chosenReport.original_name} · 版本 {chosenReport.revision}。{priorReport&&chosenReport.document_id===priorReport.document_id&&chosenReport.revision>priorReport.revision?"已读取同一报告的确认更正；保存新依据不会覆盖旧版本。":""}</p>}
 {captureIssues.length>0&&<section aria-label="生成候选方案前需核对"><ul>{captureIssues.map(issue=><li key={issue}>{issue}</li>)}</ul></section>}
 <button type="button" className="customerButton gxPrimaryAction" disabled={disabled||!captureReady} onClick={()=>void refreshAfter(()=>onCapture({seasonal_fact_id:view.sources.seasonal_fact_id,historical:selectedHistory?[{season_id:selectedHistory.season_id,fact_id:selectedHistory.fact_id}]:[]},chosenReport?{document_id:chosenReport.document_id,revision:chosenReport.revision,candidate_sha256:chosenReport.candidate_sha256}:undefined))}>{retained?"更新候选生产方案":"生成候选生产方案"}</button>
 {previewCandidates!==null?<section aria-label="当前科学评价预览"><p>系统已按当前可读取资料自动计算（{preview?.decision_time??"时间待核对"}）。以下尚未保存，不会修改已有工作或自动派发。</p><ProductionReferenceReadout summary={preview?.reference_summary}/>{preview?.soil_status==="SOIL_REVIEW_REQUIRED"&&<p>存在待确认的土检资料选择，未自动选取其他报告。</p>}{previewCandidates.length===0?<p>当前资料尚不足以计算具体科学措施。</p>:previewCandidates.map(c=><article key={c.candidate_id}><strong>{o5KindLabels[c.measure.kind]}{c.candidate_id==="N_BASE_REFERENCE"?" · 氮素":c.candidate_id==="P_BASE_REFERENCE"?" · 磷素":""}</strong><p>{c.measure.kind==="SOWING"?"密度 "+valueText(c.measure.seed_rate_seeds_per_ha," 粒/ha")+"；计划用种 "+valueText(c.seed_requirement_seeds??(c.measure.area_ha!==null&&c.measure.seed_rate_seeds_per_ha!=null?c.measure.area_ha*c.measure.seed_rate_seeds_per_ha:null)," 粒")+"；深度 "+valueText(c.measure.depth_cm," cm"):c.measure.kind==="IRRIGATION"?"科学灌溉需求 "+valueText(c.measure.gross_depth_mm," mm"): (c.measure.product_label??"商品未知")+" · "+valueText(c.measure.product_rate_kg_per_ha," kg/ha")}（科学参考，非执行批准）</p></article>)}{preview?.irrigation_method_comparison&&<section aria-label="灌溉方式用水比较"><h4>灌溉方式用水比较</h4><p>基于同田同季的单日参考估算补水上限。不是推荐剂量，不代表水已可用或已分配。</p>
<p>本计划每日灌溉上限：{preview.irrigation_method_comparison.plan_daily_limit_mm==null?"未设置":valueText(preview.irrigation_method_comparison.plan_daily_limit_mm," mm")}。设施声明容量另行比较。</p>
{preview.irrigation_method_comparison.options.map(o=><p key={o.method}>{o.method}：补水上限 {valueText(o.gross_upper_bound_mm," mm")}（{valueText(o.gross_upper_bound_m3," m³")}）；{o.declared_capacity_m3===null?"供水条件待核":o.declared_capacity_gap_m3===0?"未超过声明容量":"超出声明容量 "+valueText(o.declared_capacity_gap_m3," m³")}；{o.plan_daily_limit_gap_mm==null?"未核对计划每日上限":o.plan_daily_limit_gap_mm===0?"未超过计划每日上限":"超出计划每日上限 "+valueText(o.plan_daily_limit_gap_mm," mm")}。</p>)}
<p>两项均未超过也不代表具备实施条件；仍需核对当天已用水量、实际可用水及作业许可。</p></section>}<section aria-label="当前评价缺失条件"><h4>当前评价缺失条件</h4>{Object.entries(preview?.results??{}).map(([name,result])=>{const gaps=[...new Set([...(result.missing_inputs??[]),...(result.reasons??[]),...(result.reason?[result.reason]:[])])];return <article key={name}><strong>{({sowing:"播种",nitrogen:"氮素",phosphorus_potassium:"磷钾",irrigation:"灌溉"} as Record<string,string>)[name]??name}：{({NOT_EVALUATED:"尚未评价",PARTIAL_INPUT:"资料部分具备",REFERENCE_CANDIDATE:"已有参考候选",REFERENCE_N_BUDGET:"已有氮素参考",REFERENCE_EVALUATED:"已有参考评价"} as Record<string,string>)[result.status]??"待核对"}</strong>{gaps.length?gaps.map(code=>{const gap=code==="PROGRAM_SCOPE_INVALID"&&name==="irrigation"?{text:"当前计划尚未取得可绑定的同田同季水量平衡输入或有效分区。可继续人工管理；请核对田块及作物季，不必自行填写科学模型参数。",panel:"land" as const}:o5ScienceGaps[code];return <p key={code}>{gap?.text??o5Gaps[code]?.[0]??"专业评价条件待核对"}{gap?.intake&&<button type="button" className="customerButton" disabled={disabled} onClick={()=>onIntake(gap.intake!)}>查看现有资料</button>}{gap?.panel&&<button type="button" className="customerButton" disabled={disabled} onClick={()=>onPanel(gap.panel!)}>查看现有资料</button>}</p>}):<p>未列出缺项，不代表资料齐备。</p>}<details><summary>原始评价状态与缺项代码</summary><p>{result.status}；{gaps.join("、")||"无"}</p></details></article>})}<p>系统负责来源匹配及科学计算。仅在缺少实际业务记录时补充资料，不要求经理填入推荐密度、剂量或模型参数。</p></section>{preview?.source_routes&&<details><summary>地区农业知识来源与使用权</summary>{Object.entries(preview.source_routes).map(([name,route])=><p key={name}>{({sowing:"播种",nitrogen:"氮素",phosphorus_potassium:"磷钾",irrigation:"灌溉"} as Record<string,string>)[name]??name}：{label(route.status)}；{label(route.source_rights)}；{route.source_locator??"无已确认方法定位"}；{route.source_rights_basis??"未提供权利依据"}（{route.source_rights_locator??"无权利定位"}）；{route.consumer_scope?`适用用途：P ${route.consumer_scope.phosphorus?.join("、")??"—"}；K ${route.consumer_scope.potassium?.join("、")??"—"}；N ${route.consumer_scope.nitrogen?.join("、")??"—"}`:""}；{route.method_crosswalk_required?`检测方法交叉验证：${route.method_crosswalk_required}`:""}；{route.method_profiles?.map(profile=>`方法证据：${profile.lab}，${profile.extractant}${profile.sample_condition?`，${profile.sample_condition}`:""}${profile.soil_solution_ratio?`，${profile.soil_solution_ratio}`:""}，${profile.analytes}；${profile.evidence_scope}；${profile.license}`).join("；")??""}；{route.method_profiles?.[0]?.source_url?<a href={route.method_profiles[0].source_url} target="_blank" rel="noreferrer">查看Nmin方法证据</a>:""}；{route.source_url?<a href={route.source_url} target="_blank" rel="noreferrer">查看来源</a>:"尚无可用来源"}</p>)}<p>来源状态：{preview.source_artifact_status??"未提供"}。来源定位不等于原始文件已归档，也不等于该田块科学适用性已确认。</p></details>}<p>确认保存时重新读取来源；实际保存参数以新依据为准。经理另选报告后须重新计算。</p></section>:preview&&<p>当前科学预览：{preview.status==="HISTORY_REVIEW_REQUIRED"?"请核对原历史资料":preview.status==="CURRENT_REFERENCE_PREVIEW"?"所选土检报告与预览依据不同，请核对本次选择":preview.status==="SOURCE_RECHECK_REQUIRED"?"已取得的来源未能与当前田块、作物季或版本对应。请刷新生产方案；仍无法核对时，联系农场管理员。":"当前未能生成科学预览"}。</p>}
 {savedReferenceCurrentView&&previewCandidates!==null&&preview?.reference_summary&&<section aria-label="资料更新前后对照"><h4>原计划资料更新前后对照</h4><p>原保存依据与本次重新评价的同口径参考数值；不自动修改原工作。未知不是零，无法比较的项目保留待核对。</p>{(()=>{const rows=productionReferenceChangesV1(savedReferenceCurrentView.reference_summary,preview.reference_summary!);return rows.length?<table><thead><tr><th>项目</th><th>原依据</th><th>当前参考</th><th>变化</th></tr></thead><tbody>{rows.map(r=><tr key={r.label}><td>{r.label}</td><td>{valueText(r.before," "+r.unit)}</td><td>{valueText(r.after," "+r.unit)}</td><td>{r.before===null||r.after===null?"待评价":valueText(r.after-r.before," "+r.unit)}</td></tr>)}</tbody></table>:<p>暂无同口径可比较的科学参数。</p>;})()}<p>先核对候选措施和现有资源比较，有依据的变更才保存后继工作；现有确认作业不自动改变。</p></section>}
 {savedReferenceCurrentView&&<section aria-label="已保存的科学参考"><h4>已保存的科学参考</h4>
  <p>保存时点 {savedReferenceCurrentView.decision_time}；依据 {savedReferenceCurrentView.basis_fact_id}。这不是当前重新计算的结果，不会自动替换草案或触发作业。</p>
  {retained?.science_state!=="MATCHES_CURRENT"&&<p>当前资料已变化或尚未核实，请先重新评价，不能把已保存参考当作当前建议。</p>}
  <ProductionReferenceReadout summary={savedReferenceCurrentView.reference_summary}/>
 </section>}
 <p>待计算的播种密度、施肥剂量和科学灌溉需求不会由经理手工补成推荐值。</p>
 {templateCurrent&&retained&&!currentTemplates.some(t=>t.measure.kind==="BASE_FERTILIZATION"&&t.binding.science_candidate_id)&&program.payload.targets?.planned_area_ha!=null&&<section aria-label="声明底肥工作">
 <p>缺少适用科学建议时，经理可安排自有底肥方案。登记的产品和用量仅供资源比较，不是系统推荐，也不会分配人员、扣减库存或执行作业。</p>
 {!fert.open?<button type="button" className="customerButton" disabled={measurePlanningDisabled||!!scheduleKind||!!feedbackId||!!declaredRevision} onClick={()=>setFert({...fert,open:true})}>登记声明底肥工作</button>:<>
 <label>底肥商品标签<input value={fert.label} maxLength={256} onChange={e=>setFert({...fert,label:e.target.value})}/></label>
 <label>经理声明用量 kg/ha<input type="number" min="0" step="any" value={fert.rate} onChange={e=>setFert({...fert,rate:e.target.value})}/></label>
 <label>底肥工作日期<input type="date" value={fert.date} onChange={e=>setFert({...fert,date:e.target.value})}/></label>
 <label>底肥负责人（可选）<input value={fert.person} maxLength={256} onChange={e=>setFert({...fert,person:e.target.value})}/></label>
 <button type="button" className="customerButton" disabled={measurePlanningDisabled||!fert.label.trim()||!fert.rate.trim()||!Number.isFinite(Number(fert.rate))||Number(fert.rate)<=0||Number(fert.rate)>1e9||!fert.date} onClick={()=>void refreshAfter(()=>onDeclaredFertilizer(retained.basis_fact_id,{kind:"BASE_FERTILIZATION",area_ha:program.payload.targets?.planned_area_ha??null,condition:"MANAGER_DECLARED_PENDING_APPLICABLE_NUTRITION_SCIENCE",product_label:fert.label.trim(),product_rate_kg_per_ha:Number(fert.rate)},{responsible_party:fert.person.trim()||null,declared_work_window:{start_date:fert.date,end_date:fert.date},...(view.shared_resources.fact_id?{resource_anchor_field_id:view.shared_resources.anchor_field_id,resource_source_fact_id:view.shared_resources.fact_id}:{})})).then(ok=>{if(ok)setFert({...fert,open:false});})}>保存声明底肥草案</button>
 <button type="button" className="customerButton" onClick={()=>setFert({...fert,open:false})}>取消底肥编辑</button></>}
 </section>}

 {scheduleKind&&!currentTemplates.some(t=>templateKey(t)===scheduleKind)&&<section role="status"><p>原候选措施当前不可读取，工作草案尚未提交。请重新核对候选；不能把原安排自动转移到其他措施。</p><button type="button" className="customerButton" disabled={disabled} onClick={closeSchedule}>取消原工作草案</button></section>}
 {view.saved_source_scope_unavailable&&<p role="status">部分已保存科学依据或关联措施当前无读取权限，不能视为没有记录；仍可读取原计划与获准资源、人工工作及经营。</p>}{view.measure_write_available===false&&<p role="status">当前田块的生产措施为只读；可核对原计划和科学资料。</p>}{view.planning_only_drafts?.length?<p>标为「待评价」的措施暂无适用科学建议。可记录工作草案，但对应的用量及作业条件仍未确定。</p>:null}
 {currentTemplates.length>0&&<div className="r2StageRows">{currentTemplates.map(t=><article key={templateKey(t)}><div><strong>{templateName(t)}</strong><p>计划面积 {valueText(t.measure.area_ha," ha")}；{t.binding.science_candidate_id?"来源绑定的科学参考，实际适用性与实施条件待核对。":"科学参数、实施窗口待适用评价。"}</p>
 {t.measure.kind==="SOWING"?<p>播种密度 {valueText(t.measure.seed_rate_seeds_per_ha," 粒/ha")}；计划用种 {valueText(t.seed_requirement_seeds??(t.measure.area_ha!==null&&t.measure.seed_rate_seeds_per_ha!=null?t.measure.area_ha*t.measure.seed_rate_seeds_per_ha:null)," 粒")}；深度 {valueText(t.measure.depth_cm," cm")}。</p>:t.measure.kind==="IRRIGATION"?<p>科学灌溉需求 {valueText(t.measure.gross_depth_mm," mm")}。</p>:<p>肥料商品 {t.measure.product_label??"未知"}；用量 {valueText(t.measure.product_rate_kg_per_ha," kg/ha")}。</p>}
 <O5SourceDetails binding={t.binding}/><details><summary>影响决策的缺失信息</summary>{t.binding.missing_scientific_inputs.map(g=><p key={g}><strong>{o5Gaps[g]?.[0]??"尚待核对的科学条件"}</strong>：{o5Gaps[g]?.[1]??"由对应专业评价确定；不得猜测。"}</p>)}</details>
 <button type="button" className="customerButton" disabled={measurePlanningDisabled||!templateCurrent||!!scheduleKind} onClick={()=>openSchedule(t)}>{view.production_measures.some(w=>!w.autonomous_reference&&!w.manual_request&&w.measure.kind===t.measure.kind&&(w.source_binding?.science_candidate_id??null)===(t.binding.science_candidate_id??null)&&w.program_fact_id===program.fact_id)?"确认新的后继工作草案":"确认候选工作草案"}</button>
 {scheduleKind===templateKey(t)&&<section aria-label="经理工作安排">{!scheduleMatches(t)&&<p role="status">候选依据或措施参数已变化，原工作草案不能提交。请取消原草案并核对新的候选方案。</p>}{!resourceMatches&&<p role="status">资源版本或读取状态已变化，比较已刷新；请取消原工作草案并核对当前资源后再确认。</p>}<p>仅保存待评价的工作草案，不确认科学参数或作业可执行性。负责人、时间及资源为经理经营安排，可暂不填。{scheduleResource?.fact?"本次绑定打开草案时核对的资源版本；版本变化后须重新比较并创建后继措施。":"打开草案时没有可引用的共享资源版本；不会推定资源已落实。"}</p><label>负责人（可选）<input value={schedule.person} maxLength={256} onChange={e=>setSchedule(s=>({...s,person:e.target.value}))}/></label><label>经理安排开始日期<input type="date" value={schedule.start} onChange={e=>setSchedule(s=>({...s,start:e.target.value}))}/></label><label>经理安排结束日期<input type="date" value={schedule.end} onChange={e=>setSchedule(s=>({...s,end:e.target.value}))}/></label>{t.binding.science_candidate_id&&<ProposedCandidateResourceReview key={sourceJson([t.binding,t.measure,schedule.start,schedule.end,view.shared_resources.anchor_field_id,view.shared_resources.fact_id,view.shared_resources.status,historySeason])} field={field} program={program} transport={transport} template={t} window={{start_date:schedule.start,end_date:schedule.end}} anchor={view.shared_resources.anchor_field_id} resourceFact={view.shared_resources.fact_id} historySeason={historySeason} disabled={measurePlanningDisabled||!templateCurrent||!scheduleMatches(t)||!resourceMatches} label={label} onAdoptWindow={w=>setSchedule(v=>({...v,start:w.start_date,end:w.end_date}))}/>}<label>资源安排说明（可选）<input value={schedule.resources} maxLength={1000} onChange={e=>setSchedule(s=>({...s,resources:e.target.value}))}/></label><button type="button" className="customerButton" disabled={measurePlanningDisabled||!templateCurrent||!scheduleMatches(t)||!resourceMatches||!!(schedule.start||schedule.end)&&(!schedule.start||!schedule.end||schedule.start>schedule.end)} onClick={()=>saveSchedule(t)}>保存候选工作草案</button><button type="button" className="customerButton" disabled={disabled} onClick={closeSchedule}>取消</button></section>}</div></article>)}</div>}
 </section>
 <section aria-label="模型与资源依据"><h3>模型、资源与可执行性</h3>
 <p>模型状态：{mcft?.status==="EXACT_TEST_ONLY_ZONE_FORECAST_REFERENCE"?"已读取精确版本的72小时隔离模拟":label(mcft?.status??"UNKNOWN")}。实际田块需水、灌溉剂量与时效资格未建立。</p>
 {mcft?.status==="EXACT_TEST_ONLY_ZONE_FORECAST_REFERENCE"&&points?.length===72&&<><p>初始模拟储水 {mcft.initial_storage_mm??"未知"} mm；72小时储水 {points[71].storage_mean_mm} mm；亏缺 {points[71].depletion_from_field_capacity_mm} mm。非田块实测或灌溉需求。</p><details><summary>模拟参考序列</summary>{points.map(p=><p key={p.horizon_hour}>{p.target_time} · 储水 {p.storage_mean_mm} mm · 亏缺 {p.depletion_from_field_capacity_mm} mm</p>)}</details></>}
 <label>共享资源登记田块<select aria-label="共享资源登记田块" value={resourceAnchor} disabled={disabled} onChange={e=>{setView(null);setResourceAnchor(e.target.value);}}><option value={field}>当前田块</option>{landChoices.filter(l=>l.field_id!==field).map(l=><option key={l.field_id} value={l.field_id}>{l.name}</option>)}</select></label>
 <p>{label(view.shared_resources.status)}。共享资源比较只消费当前授权田块引用的最新事实，不自动合并不同资源池；仅有声明时，实际可用、预留、消耗和分配仍未知。种子快照按各播种措施的作业窗口分别比较。</p>
 {view.shared_resources.resources.map((r,i)=>{const normalized=view.shared_resources.implementation_inputs?.resources.find(x=>x.resource_id===r.resource_id)?.declared_quantity;return <p key={r.resource_id}>{r.name} · {r.kind==="STOCK"?"库存 "+(r.product_label??"商品未知")+" · 声明数量 "+valueText(r.quantity,r.unit?" "+r.unit:"")+(normalized?" · 规格换算 "+valueText(normalized.quantity," "+normalized.unit):""):r.kind==="PERSONNEL"?"人员声明 · 技能 "+(r.skills?.join("、")??"未知"):r.kind==="EQUIPMENT"?"设备声明 · "+(r.condition??"状态未知")+" · 能力 "+(r.capacity?valueText(r.capacity.quantity," "+r.capacity.unit):"未知"):"供水资源声明 · 流量 "+valueText(r.flow_m3_per_h," m³/h")+" · 配额 "+valueText(r.reported_quota_m3," m³")}</p>;})}
 </section>

 <p>本计划登记作物季：{view.season_period.start_date??"开始日期未知"} — {view.season_period.end_date??"结束日期未知"}（非科学作业窗口）。</p><p>长期档案：{label(view.sources.archive_status)}；历史实绩：{label(view.sources.history_status)}。</p>
 <p>可先保存生产计划及工作草案。缺失资源条件不视作零库存，不代表可实施，也不会自动分配或扣减。</p>
 {view.shared_resources.status!=="NOT_AUTHORIZED"&&<ul aria-label="缺失资源条件">{[
 ["种子库存",view.shared_resources.resources.some(r=>r.kind==="STOCK"&&(r as typeof r & {implementation?:{product_kind?:string}|null}).implementation?.product_kind==="SEED"&&r.quantity!=null)],
 ["肥料库存",view.shared_resources.resources.some(r=>r.kind==="STOCK"&&(r as typeof r & {implementation?:{product_kind?:string}|null}).implementation?.product_kind==="FERTILIZER"&&r.quantity!=null)],
 ["人员可用时间",view.shared_resources.resources.some(r=>r.kind==="PERSONNEL"&&((r as typeof r & {availability?:unknown[]|null}).availability?.length??0)>0)],
 ["设备能力",view.shared_resources.resources.some(r=>r.kind==="EQUIPMENT"&&(r as typeof r & {capacity?:unknown}).capacity!=null)],
 ["设备可用时间",view.shared_resources.resources.some(r=>r.kind==="EQUIPMENT"&&((r as typeof r & {availability?:unknown[]|null}).availability?.length??0)>0)],
 ["供水流量",view.shared_resources.resources.some(r=>r.kind==="WATER"&&(r as typeof r & {flow_m3_per_h?:number|null}).flow_m3_per_h!=null)],
 ].map(([name,present])=><li key={String(name)}>{name}：{name==="种子库存"&&hasSeedBalance?"已按播种窗口比较，见对应措施":present?"已有声明，实际可用性待核对":"缺少登记资料，实施条件待评价"}</li>)}</ul>}
 {view.sources.historical&&<p>选定历史季：{view.sources.historical.product_label??"商品未知"} · 收获重量 {valueText(view.sources.historical.harvested_mass,view.sources.historical.mass_unit?" "+view.sources.historical.mass_unit:"")} · 实收面积 {valueText(view.sources.historical.harvested_area_ha," ha")} · 含水率 {valueText(view.sources.historical.moisture_pct,"%")} · {view.sources.historical.source_ref} · {view.sources.historical.source_date}；未建立目标可比性。{recordedHarvestLabel(view.sources.historical.harvest_summary)}</p>}
 {view.sources.prior_operating_reference?.season_id===historySeason?
  <PriorSeasonOperatingReference rows={view.sources.prior_operating_reference.years} status={view.sources.prior_operating_reference.status} sourceCount={view.sources.prior_operating_reference.sources.length}/>:
  view.sources.historical?.season_id===historySeason&&view.sources.historical.operating_reference&&
  <PriorSeasonOperatingReference rows={view.sources.historical.operating_reference.years}/>}
 {closeStatus&&<p role="status">{closeStatus}</p>}
 {view.sources.season_close&&season?.status!=="CLOSED"&&<section aria-label="关闭已结束作物季"><h3>关闭已结束作物季</h3>
  <p>这是作物季的行政结转。不会标记工作已执行、核定收获、扣减库存或改写原计划。</p>
  <label>作物季关闭原因<input maxLength={500} value={closeReason} disabled={closeBusy||closeUnknown} onChange={e=>setCloseReason(e.target.value)}/></label>
  <button type="button" className="customerButton" disabled={disabled||closeBusy||closeUnknown||!closeReason.trim()} onClick={()=>void closeSeason()}>确认关闭作物季</button></section>}
 {view.sources.operating_summary&&<section aria-label="原计划经营记录"><h3>原计划经营记录</h3><p>{view.sources.operating_summary.bound_program_fact_id===program.fact_id?"绑定本计划此版本。":"来自同一计划的历史版本；未重绑至当前版本。"}</p><OperatingYearSummary rows={view.sources.operating_summary.years}/></section>}
 {view.phases.map(ph=><section key={ph.phase} aria-label={o5PhaseLabels[ph.phase]}><h3>{o5PhaseLabels[ph.phase]}</h3>
 {ph.reviews?.map(r=><article key={r.kind}><strong>{o5KindLabels[r.kind]}</strong>
 <p>{r.science==="REASSESS"?"依据已变化，请重新评价后再确认措施。":r.candidates.length?"当前有 "+r.candidates.length+" 项科学参考候选，请核对参数。":"暂无适用科学候选。"}</p>
 {r.kind==="SOWING"&&<div>{r.sowing_windows?.some(t=>Date.parse(t.start)>Date.now())?r.sowing_windows.filter(t=>Date.parse(t.start)>Date.now()).map(t=><p key={t.condition_fact_id+t.start}>条件播种参考时段（UTC）{t.start} 至 {t.end}。请复核播深土温、地表通行条件和资源后决定，原安排未改动。</p>):<p>暂无有效的条件播种时段。需核对播深土温及趋势、田间通行条件和预报有效期。</p>}</div>}
 {r.work.map(w=><p key={w.work_fact_id}>{w.window?w.window.start_date+" 至 "+w.window.end_date+" · ":"日期待定 · "}
 {w.reason==="SEED_SHORTFALL"?"可用种子缺 "+w.actual_gap_seeds+" 粒，补足或调整安排后再确认。":w.reason==="WATER_CAPACITY"?"需求超过申报供水能力，请复核供水时段。":w.reason==="DECLARED_STOCK_SHORTFALL"?"申报肥料不足，请核实可用库存。":w.reason==="RESOURCE_CHANGED"?"资源版本已变化，请重新核对安排。":w.reason==="SEED_UNKNOWN"?"种子净量或需求未核，缺口未知。":w.resource_advisory?null:"需核实实施条件。"}
 {w.resource_advisory==="RESOURCE_RECHECK_REQUIRED"?" 原资源资料已不可读取，请核对来源及安排。":w.resource_advisory==="WATER_QUOTA_REVIEW"?" 有共享供水设施超过申报总额度，请核对设施及安排。":w.resource_advisory==="RESOURCE_WINDOW_REVIEW"?" 登记资源时段存在冲突、覆盖不足或条件受限，请核对具体作业时间。":null}
 {w.review_basis&&"本项依据与当前候选不同，请比较后决定是否修订。"}</p>)}</article>)}<div className="r2StageRows">{ph.measures.map((m,i)=>{const work=m.code==="SOIL_SURVEY"?view.works.find(w=>m.source_fact_ids.includes(w.fact_id)):undefined;return <article key={m.code+":"+i} className="r2WorkSummary"><div><strong>{o5MeasureLabels[m.code]??o5KindLabels[m.code as O5Kind]??(m.code==="SOIL_LAB_FOLLOWUP"?"补充土壤检测":"待核对措施")}</strong><p>{m.status==="AWAITING_APPLICABLE_SCIENCE"&&ph.reviews?.some(r=>r.candidates.length&&(m.code==="ASSESS_SOWING_CONDITIONS"?r.kind==="SOWING":m.code==="ASSESS_NUTRITION"&&["BASE_FERTILIZATION","TOP_DRESSING"].includes(r.kind)))?"已有适用参考候选，待经理核对":label(m.status)}</p>
 {m.code==="VERIFY_ARABLE_AREA"&&<p>计划面积 {valueText(view.land.planned_area_ha," ha")}；声明可耕面积 {valueText(view.land.declared_arable?.area_ha," ha")}。非现场适宜性确认。</p>}
 {m.code==="REVIEW_SOIL_AND_SCIENTIFIC_BASIS"&&<p>{view.sources.science&&view.sources.science.basis_fact_id===basisId&&diagnosis?diagnosis:view.sources.science?"已读当前计划参考依据；科学资格未建立。":"科学依据未取得或无权读取。"}</p>}
 {m.code==="VERIFY_SEED_AND_LOT"&&<p>{!view.seed?.lot_code?"种子批次待核对。":"请核对批次标签。"}{hasSeedBalance?"实际可用量按播种窗口列于对应措施，不能跨措施累加。":"实际可用量未知。请核对带日期的库存凭证、单位和库存版本，按袋登记时确认每袋粒数，扣除预留及不可用量后再确认可调拨数量。"}{view.land.planned_area_ha==null?"计划面积未知，暂不计算总需求和缺口。":""}</p>}
 {m.code==="VERIFY_SEED_AND_LOT"&&view.seed&&<p>{view.seed.variety_name} · {view.seed.lot_code??"批次未知"} · {view.seed.maturity_system??"熟期体系未知"} {view.seed.maturity_value??""}</p>}
 {m.code==="ASSESS_IRRIGATION_AND_SUPPLY"&&view.water&&<p>{view.water.water_source} · 声明容量 {valueText(view.water.declared_supply?.volume_m3_per_day," m³/day")} · {view.water.covers_season_period?"声明期间覆盖作物季":"声明期间不覆盖全部作物季"}；实际供水及需求未知。</p>}
 {m.reference_candidate&&<><p>样本 {m.sample_id??"待核对"}：参考诊断触发补充检测，不是施肥剂量。</p>{m.linked_work_fact_ids?.length?<p>已关联资料工作。</p>:<button type="button" className="customerButton" disabled={disabled||!view.sources.science} onClick={()=>void refreshAfter(()=>onCandidate(m.reference_candidate!,view.sources.science!.basis_fact_id))}>确认科学候选检测工作</button>}</>}
 {work&&<><p>{work.reason}</p><p>已保存草案 · 未派发 · 负责人：{work.responsible_party??"待确定"}（声明） · 期望时间：{work.window?work.window.start_date+" — "+work.window.end_date:"待确定"}（经理安排）</p>{work.resource_need&&<p>资源需求：{work.resource_need}（未预约、未确认可用）</p>}<p>交付物：土壤检测报告；现场采样执行未建立。</p><p>{feedback(work.fact_id)}</p></>}
 {program.payload.status==="DRAFT"&&ph.phase==="SOWING"&&m.code==="VERIFY_SEED_AND_LOT"&&program.payload.field_id===field&&view.program_fact_id===program.fact_id&&view.season_id===program.payload.season_id&&<SowingEntry scope={{field_id:field,season_id:view.season_id,program_id:program.payload.program_id,program_fact_id:program.fact_id,phase:"SOWING"}} disabled={disabled} editing={editingNote} setEditing={setEditingNote}/>}
 <p>科学窗口：未建立；实际结果：未知。</p></div><button type="button" className="customerButton" disabled={disabled} onClick={()=>work?onWork(work.fact_id):route(m.code)}>{work?"查看工作及反馈":"核对所需资料"}</button></article>;})}</div></section>)}</>}</>}
 </section>;
}
function SeasonInputSummary({field,season,program,transport,onOpen}:{field:string;season:Season;program:Program;transport:ManagerTransport;onOpen:(kind:IntakeKind)=>void}){
 const [view,setView]=React.useState<IntakeRead|null>(null),[status,setStatus]=React.useState("正在读取本季资料"),[refresh,setRefresh]=React.useState(0),[linked,setLinked]=React.useState<FieldArchiveRead|null>(null),[linkStatus,setLinkStatus]=React.useState("");
 React.useEffect(()=>{
  let live=true,serial=0,timer:ReturnType<typeof setTimeout>|undefined;
  const read=async()=>{const n=++serial;try{
   const x=await getSeasonIntake(transport,field,season,false);if(!live||serial!==n||document.visibilityState==="hidden")return;
   setView(x);setStatus(x.current?"已读取本季保存资料":"本季尚无保存资料");setLinked(null);setLinkStatus("");
   if(x.current?.intent?.long_term_archive_fact_id){try{const archive=await readFieldArchive(transport,field);if(live&&serial===n&&String(document.visibilityState)!=="hidden"){setLinked(archive);setLinkStatus("");}}catch(e){if(live&&serial===n)setLinkStatus(intakeError(e));}}
  }catch(e){if(live&&serial===n){setView(null);setLinked(null);setLinkStatus("");setStatus(intakeError(e));}}
  if(live&&serial===n&&document.visibilityState!=="hidden")timer=setTimeout(()=>void read(),10000);};
  const visibility=()=>{++serial;if(timer!==undefined)clearTimeout(timer);setView(null);setLinked(null);setLinkStatus("");setStatus("待重新核对本季资料");if(document.visibilityState!=="hidden")void read();};
  document.addEventListener("visibilitychange",visibility);void read();
  return()=>{live=false;++serial;if(timer!==undefined)clearTimeout(timer);document.removeEventListener("visibilitychange",visibility);};
 },[field,season.season_id,season.crop,transport,refresh]);
 const a=view?.current?.intent,area=a?.arable,seed=a?.seed,water=a?.water,planned=program.payload.targets.planned_area_ha;
 const reference=a?.long_term_archive_fact_id?linked?.versions.find(v=>v.fact_id===a.long_term_archive_fact_id):undefined;
 const referenceCurrent=!!reference&&reference.fact_id===linked?.current?.fact_id;
 const referenceArea=reference?.intent.arable,referenceBoundary=!!referenceArea&&referenceArea.boundary_sha256===view?.boundary?.sha256;
 const validArea=area&&view?.arable_boundary_current===true;
 const validSeed=seed&&view?.seed_crop_current===true;
 return <section aria-label="当前计划的实际生产资料" className="gxCard">
 <h3>本季生产条件与资源</h3><p role="status">{status}</p>
 {view&&<><div className="r2StageRows">
 <article><div><strong>实际可耕面积</strong><p>{area?valueText(area.area_ha," ha")+"（经理声明）":"未登记"}{area&&!validArea?"；边界已变化或待核对":""}。计划面积：{valueText(planned," ha")}。{validArea&&planned!=null?planned>area.area_ha?"计划面积超过已声明可耕面积，请核对或修订计划。":"计划面积未超过已声明可耕面积，不代表现场适宜性已确认。":""}</p></div><button className="customerButton" type="button" onClick={()=>onOpen("arable")}>核对可耕面积</button></article>
 <article><div><strong>种子及熟期</strong><p>{seed?seed.variety_name+" · "+(seed.lot_code??"批次未知")+" · "+(seed.maturity_system??"熟期体系未知")+" "+(seed.maturity_value??""):"未登记"}{seed&&!validSeed?"；作物绑定待核对":""}。当地熟期适宜性未建立。</p></div><button className="customerButton" type="button" onClick={()=>onOpen("seed")}>核对种子资料</button></article>
 <article><div><strong>供水资源</strong><p>{water?water.water_source+" · "+valueText(view.water_supply?.volume_m3_per_day," m³/day")+"（声明容量） · "+water.valid_from+" — "+water.valid_until:"未登记"}。实际供水量、需求、水权及缺口尚未建立，未知不计为零。</p></div><button className="customerButton" type="button" onClick={()=>onOpen("water")}>核对供水资料</button></article>
 </div>{a?.long_term_archive_fact_id&&<section aria-label="本季引用的长期生产资料"><h4>本季引用的长期档案</h4>{reference?<><p>版本保存日期：{new Date(reference.occurred_at).toLocaleDateString()} · {referenceCurrent?"与当前档案一致":"历史版本，当前档案已有变化，请核对后明确更新"}</p>{referenceArea&&<p>档案可耕面积：{valueText(referenceArea.area_ha," ha")} · {referenceArea.provenance.source_ref} · {referenceArea.provenance.source_date} · {referenceBoundary?"边界一致":"边界待核对"}。{!area&&referenceCurrent&&referenceBoundary&&planned!=null?(planned>referenceArea.area_ha?"计划面积超过档案声明，请核对。":"计划面积未超过档案声明。"):""}</p>}{reference.intent.land_use&&<p>土地使用：{reference.intent.land_use.reference??"凭证未知"} · {reference.intent.land_use.document.provenance.source_ref} · {reference.intent.land_use.valid_from??"未知"} — {reference.intent.land_use.valid_until??"未知"}；权属未核验。</p>}{reference.intent.boundary_survey&&<p>测绘资料：{reference.intent.boundary_survey.survey_date??"日期未知"} · {reference.intent.boundary_survey.document.provenance.source_ref} · {reference.intent.boundary_survey.boundary_sha256===view.boundary?.sha256?"边界一致":"边界待核对"}</p>}{reference.intent.water_facilities?.map(w=><p key={w.facility_ref}>供水设施：{w.water_source} · {valueText(w.flow_m3_per_h," m³/h")}（声明） · {w.document.provenance.source_ref} · {w.valid_from??"未知"} — {w.valid_until??"未知"}；实际供水未确认。</p>)}</>:<p>{linkStatus||"正在核对精确档案版本；未读取或未找到时不可使用。"}</p>}<button className="customerButton" type="button" onClick={()=>onOpen("arable")}>核对本季档案引用</button></section>}{view.current&&<details><summary>资料版本与来源</summary><p>资料版本：{view.current.fact_id}；保存时间：{new Date(view.current.occurred_at).toLocaleString()}</p>{[area?.provenance,seed?.provenance,water?.provenance].filter(Boolean).map((p,i)=><p key={i}>{p!.source_ref} · {p!.source_date??"原件日期未知"}</p>)}</details>}<p>这里读取的是本季当前声明，不会自动修改已保存计划、科学评价或历史依据。</p></>}
 <button className="customerButton" type="button" onClick={()=>{setView(null);setLinked(null);setLinkStatus("");setStatus("正在读取本季资料");setRefresh(x=>x+1);}}>重新核对本季资料</button>
 </section>;
}
function SeasonIntakeEditor({field,fieldName,season,kind,programs,cropCatalog,transport,dirty,locked,onReturn,openSeedPhoto}:{field:string;fieldName:string;season:Season;programs:Program[];cropCatalog:readonly CropSkillSnapshotV1[];kind:IntakeKind;transport:ManagerTransport;dirty:React.MutableRefObject<boolean>;locked:React.MutableRefObject<boolean>;onReturn?:()=>void;openSeedPhoto?:boolean}){
 const historical=kind==="history",path="/api/v1/manager/fields/"+part(field)+(historical?"/historical-production/"+part(season.season_id):"/seasons/"+part(season.season_id)+"/production-inputs");
 const [view,setView]=React.useState<IntakeRead|null>(null),[status,setStatus]=React.useState("正在读取已保存资料"),[editing,setEditing]=React.useState(false),[busy,setBusy]=React.useState(false),[saved,setSaved]=React.useState(false);
 const [draft,setDraft]=React.useState<Record<string,string>>({}),[original,setOriginal]=React.useState<IntakeOriginal|null>(null),[historicalOriginal,setHistoricalOriginal]=React.useState<{name:string;base64:string}|null>(null);
 const [pending,setPending]=React.useState<string|null>(null);
 const [operating,setOperating]=React.useState(emptyOperatingDraft);
 const [importing,setImporting]=React.useState(false),csvSerial=React.useRef(0);
 const [harvestPreview,setHarvestPreview]=React.useState<{row:ReturnType<typeof harvestCsvDraftV1>;sourceRef:string;original:{name:string;base64:string}|null;field:string;seasonId:string;fieldName:string;start:string|null;end:string|null}|null>(null);
 const clearHarvestPreview=()=>{++csvSerial.current;setImporting(false);setHarvestPreview(null);};
 const [archiveChoice,setArchiveChoice]=React.useState<string|null|undefined>(undefined),[archiveStatus,setArchiveStatus]=React.useState(""),[archiveLoading,setArchiveLoading]=React.useState(false),[archiveView,setArchiveView]=React.useState<FieldArchiveRead|null>(null);
 const archiveSeq=React.useRef(0);
 const resetArchiveChoice=()=>{++archiveSeq.current;setArchiveChoice(undefined);setArchiveView(null);setArchiveStatus("");setArchiveLoading(false);};
 const alive=React.useRef(true),active=React.useRef(false),readSeq=React.useRef(0),pendingRef=React.useRef<string|null>(null),base=React.useRef<string|null>(null);
 const updatePending=(v:string|null)=>{pendingRef.current=v;locked.current=active.current||v!==null;setPending(v);};
 const get=()=>getSeasonIntake(transport,field,season,historical);
 const reconcile=async()=>{
  if(active.current)return;const n=++readSeq.current;setStatus("正在读取已保存资料");
  try{const x=await get();if(!alive.current||n!==readSeq.current||document.visibilityState==="hidden")return;setView(x);if(historical&&x.current)clearHarvestPreview();
   if(pendingRef.current){const v=x.versions.find(v=>(historical?v.request_id:v.intent?.request_id)===pendingRef.current);if(v){updatePending(null);setEditing(false);setSaved(true);setStatus("已保存并回读确认");}else setStatus("上次保存结果尚未确认；未再次提交。");}
   else setStatus(x.current?"已读取已保存资料":"当前授权范围内尚无保存记录");
  }catch(e){if(alive.current&&n===readSeq.current){setView(null);setStatus(intakeError(e));if(e instanceof ManagerApiError&&(e.status===401||e.status===403)){setEditing(false);setDraft({});setOriginal(null);setHistoricalOriginal(null);clearHarvestPreview();resetArchiveChoice();}}}
 };
 React.useEffect(()=>{alive.current=true;void reconcile();const visible=()=>{if(document.visibilityState==="visible")void reconcile();else{++readSeq.current;clearHarvestPreview();resetArchiveChoice();setView(null);setStatus("返回页面后重新核对资料权限");}};document.addEventListener("visibilitychange",visible);return()=>{alive.current=false;++readSeq.current;++csvSerial.current;++archiveSeq.current;document.removeEventListener("visibilitychange",visible);};},[path,transport]);
 React.useLayoutEffect(()=>{dirty.current=editing||!!pending;return()=>{dirty.current=false;};},[editing,pending,dirty]);
 const existing=view?.current,asset=existing?.intent,record=existing?.record,selected=historical?record:asset?.[kind as "arable"|"seed"|"water"];
 const begin=()=>{
  if(!view||pending||busy)return;
  resetArchiveChoice();clearHarvestPreview();
  setOperating(operatingDraft(record?.operating));
  const row=(selected??{}) as unknown as Record<string,unknown>,p=(row.provenance??row) as Record<string,unknown>;
  const x:Record<string,string>={};for(const [k,v] of Object.entries(row))if(typeof v==="string"||typeof v==="number")x[k]=String(v);
  x.source_ref=String(p.source_ref??"");x.source_date=String(p.source_date??"");x.reason="";x.source_kind=historical?"MANAGER_TRANSCRIPTION":String(p.source_kind??"MANAGER_DECLARATION");
  if(historical&&record?.original_name&&record.original_base64){setHistoricalOriginal({name:record.original_name,base64:record.original_base64});x.source_kind="RETAINED_ORIGINAL";}else setHistoricalOriginal(null);
  setOriginal(kind==="seed"?asset?.seed?.original??null:null);base.current=existing?.fact_id??null;setDraft(x);setSaved(false);setEditing(true);
 };
 // The explicit photo action already expresses intent to add a label. Open
 // the same unsaved editor only after the exact current season is read; an
 // existing label, correction, denied/mismatched read or ordinary entry
 // still uses its existing explicit edit path. No preview/POST is triggered.
 const photoEntryConsumed=React.useRef(false);
 React.useEffect(()=>{
  if(!openSeedPhoto||kind!=="seed"||photoEntryConsumed.current||!view||busy||pending||document.hidden)return;
  photoEntryConsumed.current=true;
  if(!selected&&!editing)begin();
 },[openSeedPhoto,kind,view,busy,pending,selected,editing]);
 const selectArchive=async()=>{
  if(historical||!editing||busy||pending||archiveLoading)return;
  const n=++archiveSeq.current;setArchiveLoading(true);setArchiveStatus("正在核对当前长期档案");setArchiveChoice(undefined);setArchiveView(null);
  try{const x=await readFieldArchive(transport,field);if(!alive.current||n!==archiveSeq.current||document.visibilityState==="hidden")return;
   if(!x.current){setArchiveStatus("尚无已保存的长期档案；未建立引用。");return;}
   setArchiveView(x);setArchiveChoice(x.current.fact_id);setArchiveStatus("已选择当前长期档案版本；保存本次资料后才建立引用。");
  }catch(e){if(alive.current&&n===archiveSeq.current){setArchiveChoice(undefined);setArchiveView(null);setArchiveStatus(intakeError(e));}}
  finally{if(alive.current&&n===archiveSeq.current)setArchiveLoading(false);}
 };
 const fieldInput=(key:string,label:string,type="text",required=false)=><label key={key}>{label}<input type={type} step={type==="number"?"any":undefined} min={type==="number"?0:undefined} required={required} value={draft[key]??""} disabled={busy||!!pending} onChange={e=>setDraft(old=>({...old,[key]:e.target.value}))}/></label>;
 const val=(k:string)=>draft[k]?.trim()||null;
 const required=(k:string)=>{const x=val(k);if(!x)throw Error("请补齐必填资料");return x;};
 const num=(k:string)=>scalar(draft[k]??"");
 const attach=async(file:File|undefined)=>{
  if(!file||active.current)return;
  const seedPhoto=!historical&&kind==="seed"&&["image/jpeg","image/png"].includes(file.type);
  if(file.size===0||file.size>(seedPhoto?4*1024*1024:65536)||!["application/pdf","image/jpeg","image/png","text/plain"].includes(file.type)){setStatus(seedPhoto?"种子照片须不超过 4 MiB，请选择原始 JPEG 或 PNG。":"PDF、文本及其他原件须不超过 64 KiB。");return;}
  try{
   const bytes=new Uint8Array(await file.arrayBuffer());let raw="";for(let i=0;i<bytes.length;i+=32768)raw+=String.fromCharCode(...bytes.subarray(i,i+32768));if(!alive.current)return;
   const o={name:file.name,media_type:file.type as IntakeOriginal["media_type"],base64:btoa(raw)};
   if(historical){
    setHistoricalOriginal({name:o.name,base64:o.base64});
    // This is the already supplied original's file name, not a newly
    // inferred provider, voucher number, source date or production fact.
    const name=o.name.trim(),validName=!!name&&name.length<=500&&!/[\x00-\x1f\x7f]/.test(name);
    setDraft(d=>({...d,source_kind:"RETAINED_ORIGINAL",...(!d.source_ref?.trim()&&validName?{source_ref:name}:{})}));return;
   }
   setOriginal(o);
   if(kind!=="seed"||!["image/jpeg","image/png"].includes(o.media_type)){setDraft(d=>({...d,source_kind:"RETAINED_ORIGINAL"}));return;}
   const prior=base.current,n=++readSeq.current;
   active.current=true;locked.current=true;setBusy(true);setStatus("正在识别种子标签中的可读信息");
   const fields=["variety_name","supplier","lot_code","label_version","maturity_system","maturity_value","source_date"] as const;
   // A new photograph cannot silently inherit an old label's identity.
   setDraft(d=>({...d,...Object.fromEntries(fields.map(k=>[k,""])),source_kind:"RETAINED_ORIGINAL",source_ref:o.name}));
   try{
    const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).map(b=>b.toString(16).padStart(2,"0")).join("");
    const x=await readIntakeRequest<{field_id:string;season_id:string;crop_code:string;expected_fact_id:string|null;original_sha256:string;status:string;fields:Record<string,string|null>;crop_hint:string|null;crop_hints?:string[];ambiguous:string[];test_only:true;action_authority:false}>(transport,"POST",path,{mode:"PREVIEW_SEED_LABEL",original:o});
    if(!alive.current||n!==readSeq.current||document.hidden)return;
    if(x.field_id!==field||x.season_id!==season.season_id||x.crop_code!==season.crop||x.expected_fact_id!==prior||x.original_sha256!==sha||x.test_only!==true||x.action_authority!==false||!["REVIEW_REQUIRED","PARTIAL","UNREADABLE"].includes(x.status)||!x.fields)throw Error("标签识别范围不符");
    const hints=Array.isArray(x.crop_hints)?x.crop_hints:x.crop_hint?[x.crop_hint]:[];
    const descriptors=[...cropCatalog,...programs.flatMap(p=>p.payload.season_id===season.season_id&&p.payload.crop_skill_snapshot?[p.payload.crop_skill_snapshot]:[])];
    if((hints.length&&!seedLabelCropIdentityMatchesV1(hints,season.crop,descriptors))||(!hints.length&&x.ambiguous?.includes("crop_hint"))){setOriginal(null);setDraft(d=>({...d,source_ref:"",source_kind:"MANAGER_DECLARATION"}));setStatus("照片注明的作物与当前作物季代码不一致，请核对并选择对应标签。");return;}
    const values=Object.fromEntries(fields.map(k=>[k,typeof x.fields[k]==="string"&&x.fields[k]!.length<=300?x.fields[k]:""]));
    setDraft(d=>({...d,...values,source_ref:o.name,source_kind:"RETAINED_ORIGINAL"}));
    setStatus(x.status==="REVIEW_REQUIRED"?(hints.length?"标签内容已识别，请一次核对后保存。":"标签内容已识别，未读到明确作物，请核对本季作物后保存。"):x.status==="PARTIAL"&&values.variety_name&&values.supplier&&values.lot_code&&!values.source_date&&!x.ambiguous.some(k=>k!=="source_date")?"标签日期未识别，保留未知；核对后保存。":x.status==="PARTIAL"?"已填入可识别字段，请仅补充必要缺项后保存。":"暂未识别出明确字段，可留存原件并手动补充必要信息。");
   }catch(e){if(alive.current&&n===readSeq.current){if(e instanceof ManagerApiError&&(e.status===401||e.status===403)){setOriginal(null);setEditing(false);setDraft({});setView(null);setStatus(intakeError(e));}else setStatus("本地标签识别暂不可用，原件已选中；可补必要信息，不会自动保存。");}}
   finally{active.current=false;locked.current=!!pendingRef.current;if(alive.current)setBusy(false);}
  }catch{setStatus("无法读取原件");}
 };
 const prepareHarvestCsv=async(file:File|undefined)=>{
  if(!file||!historical||base.current!==null||!view||view.current||busy||pending||importing)return;
  const ticket=++csvSerial.current;setImporting(true);setHarvestPreview(null);
  try{
   if(!/\.csv$/i.test(file.name)||!file.size||file.size>65536||file.name.length>500||/[\x00-\x1f\x7f]/.test(file.name))throw Error("请选择不超过 64 KiB 的 UTF-8 CSV。");
   const bytes=new Uint8Array(await file.arrayBuffer());
   if(!alive.current||document.hidden||ticket!==csvSerial.current)return;
   const row=harvestCsvDraftV1(new TextDecoder("utf-8",{fatal:true}).decode(bytes),{name:fieldName,start:season.start_date,end:season.end_date,today:new Date().toISOString().slice(0,10)});
   let sourceRef=file.name,csvOriginal:{name:string;base64:string}|null=null;
   if(row.onlyRecord){let raw="";for(const byte of bytes)raw+=String.fromCharCode(byte);csvOriginal={name:file.name,base64:btoa(raw)};}
   else{
    // Do not copy other fields or seasons into this season's retained evidence.
    const suffix=" · CSV 第 "+row.rowNumber+" 行";
    if(sourceRef.length+suffix.length>500)throw Error("CSV 文件名过长，请缩短后重试。");
    sourceRef+=suffix;
   }
   setHarvestPreview({row,sourceRef,original:csvOriginal,field,seasonId:season.season_id,fieldName,start:season.start_date,end:season.end_date});
   setStatus("CSV 已读取，未改动现有草稿。");
  }catch(e){if(alive.current&&ticket===csvSerial.current)setStatus(e instanceof TypeError?"CSV 不是有效的 UTF-8 文本。":intakeError(e));}
  finally{if(alive.current&&ticket===csvSerial.current)setImporting(false);}
 };
 const applyHarvestCsv=()=>{
  const p=harvestPreview;
  if(!p||document.hidden||!editing||busy||pending||importing||!view||view.current||base.current!==null)return;
  if(p.field!==field||p.fieldName!==fieldName||p.seasonId!==season.season_id||p.start!==season.start_date||p.end!==season.end_date){
   clearHarvestPreview();setStatus("田块或作物季已变化，请重新选择 CSV。");return;
  }
  setHistoricalOriginal(p.original);
  setDraft(d=>({...d,...p.row.values,source_ref:p.sourceRef,source_kind:p.original?"RETAINED_ORIGINAL":"MANAGER_TRANSCRIPTION"}));
  clearHarvestPreview();setStatus("已采用 CSV 第 "+p.row.rowNumber+" 行，尚未保存。");
 };
 const save=async()=>{
  if(active.current||locked.current||pending||archiveLoading||importing||harvestPreview||!view||!editing)return;active.current=true;locked.current=true;setBusy(true);++readSeq.current;setStatus("正在核对原版本");
  let request:string|null=null,acknowledged=false;
  try{
   const fresh=await get();if((fresh.current?.fact_id??null)!==base.current){setView(fresh);setEditing(false);throw Error("已保存资料发生变化，请核对最新版本后重新编辑。");}
   request=crypto.randomUUID();
   // A new manager declaration is itself a dated source. Never invent a date for
   // an existing document, a transcription, a retained original or a correction.
   const directlyDeclared=!historical&&!selected&&!original&&draft.source_kind==="MANAGER_DECLARATION"&&!val("source_ref")&&!val("source_date");
   const addedKindReason=!historical&&!selected?({arable:"补录实际可耕面积",seed:"补录种子资料",water:"补录供水资料"} as const)[kind as "arable"|"seed"|"water"]:null;
   const reason=base.current?(val("reason")??addedKindReason??required("reason")):null;
   const undatedSeedPhoto=!historical&&kind==="seed"&&!!original&&["image/jpeg","image/png"].includes(original.media_type);
   const source_ref=directlyDeclared?"经理本次声明":required("source_ref"),source_date=directlyDeclared?new Date().toISOString().slice(0,10):undatedSeedPhoto?val("source_date"):required("source_date");
   let body:unknown;
   if(historical){
    const mass=num("harvested_mass"),unit=val("mass_unit");if(mass!==null&&unit!=="kg"&&unit!=="t")throw Error("请为收获重量选择单位");
    const rec:HistoryRecord={crop_code:season.crop,variety_code:val("variety_code"),product_label:val("product_label"),planting_date:val("planting_date"),harvest_date:val("harvest_date"),planted_area_ha:num("planted_area_ha"),harvested_area_ha:num("harvested_area_ha"),harvested_mass:mass,mass_unit:mass===null?null:unit as "kg"|"t",moisture_pct:num("moisture_pct"),source_kind:historicalOriginal?"RETAINED_ORIGINAL":"MANAGER_TRANSCRIPTION",source_ref,source_date:source_date!,original_name:historicalOriginal?.name??null,original_base64:historicalOriginal?.base64??null};
    const accounting=operatingRecords(operating);if(accounting)rec.operating=accounting;
    body={request_id:request,expected_fact_id:base.current,correction_reason:reason,record:rec};
   }else{
    const prior=fresh.current?.intent;const next:SeasonalIntent={request_id:request,expected_fact_id:base.current,correction_reason:reason,arable:prior?.arable??null,seed:prior?.seed??null,water:prior?.water??null,...(prior&&Object.prototype.hasOwnProperty.call(prior,'long_term_archive_fact_id')?{long_term_archive_fact_id:prior.long_term_archive_fact_id}: {})};
    if(archiveChoice!==undefined)next.long_term_archive_fact_id=archiveChoice;
    const provenance:Omit<IntakeSource,"source_date">&{source_date:string|null}={source_kind:kind==="seed"&&original?"RETAINED_ORIGINAL":draft.source_kind==="MANAGER_TRANSCRIPTION"?"MANAGER_TRANSCRIPTION":"MANAGER_DECLARATION",source_ref,source_date};
    if(kind==="arable"){const area=num("area_ha");if(area===null||!fresh.boundary||!isSha(fresh.boundary.sha256)||fresh.boundary.sha256!==view.boundary?.sha256)throw Error("请先核对当前田块边界及实际可耕面积");next.arable={area_ha:area,boundary_sha256:fresh.boundary.sha256,provenance:{...provenance,source_date:source_date!}};}
    if(kind==="seed")next.seed={crop_code:season.crop,variety_name:required("variety_name"),supplier:val("supplier"),lot_code:val("lot_code"),label_version:val("label_version"),maturity_system:val("maturity_system"),maturity_value:val("maturity_value"),provenance,original};
    if(kind==="water")next.water={facility_ref:val("facility_ref"),water_source:required("water_source"),flow_m3_per_h:num("flow_m3_per_h"),operating_hours_per_day:num("operating_hours_per_day"),covered_area_ha:num("covered_area_ha"),valid_from:required("valid_from"),valid_until:required("valid_until"),provenance:{...provenance,source_date:source_date!}};
    body=next;
   }
   updatePending(request);setStatus("正在保存资料");const ack=await readIntakeRequest<{fact_id:string;idempotent_replay:boolean}>(transport,"POST",path,body);
   acknowledged=true;if(!id(ack.fact_id))throw Error("保存回执不完整");
   const result=await get();if(!result.versions.some(v=>v.fact_id===ack.fact_id&&(historical?v.request_id:v.intent?.request_id)===request))throw Error("保存回执尚未在历史中确认");
   if(alive.current){setView(result);updatePending(null);setEditing(false);setSaved(true);setStatus("已保存并回读确认");}
  }catch(e){if(alive.current){if(!acknowledged&&e instanceof ManagerApiError&&[400,403,404,409].includes(e.status)&&!e.unknownWrite){updatePending(null);if(e.status===403){setView(null);setEditing(false);}}setStatus(pendingRef.current?"保存结果尚未确认。请重新读取，不要再次提交。":intakeError(e));}}
  finally{active.current=false;locked.current=!!pendingRef.current;if(alive.current)setBusy(false);}
 };
 const summary=(v:IntakeVersion)=>{const a=v.intent,r=v.record;return historical&&r?["实际播种 "+(r.planting_date??"未知")+" · "+valueText(r.planted_area_ha," ha"),"实际收获 "+(r.harvest_date??"未知")+" · "+valueText(r.harvested_area_ha," ha"),"收获重量 "+valueText(r.harvested_mass,r.mass_unit?" "+r.mass_unit:"")+" · 含水率 "+valueText(r.moisture_pct,"%"),recordedHarvestLabel(v.harvest_summary),"此为经理声明，未建立与计划目标的同口径比较。","来源："+r.source_ref+" · "+r.source_date]:kind==="arable"&&a?.arable?["实际可耕面积："+valueText(a.arable.area_ha," ha"),"来源："+a.arable.provenance.source_ref+" · "+a.arable.provenance.source_date]:kind==="seed"&&a?.seed?["品种："+a.seed.variety_name,"供应商："+(a.seed.supplier??"未知")+" · 批次："+(a.seed.lot_code??"未知"),"熟期："+(a.seed.maturity_system??"未知")+" "+(a.seed.maturity_value??""),"来源："+a.seed.provenance.source_ref+" · 标签日期："+(a.seed.provenance.source_date??"未知")+" · 系统留存："+new Date(v.occurred_at).toLocaleString()]:kind==="water"&&a?.water?["供水来源："+a.water.water_source,"流量 "+valueText(a.water.flow_m3_per_h," m³/h")+" · 每日 "+valueText(a.water.operating_hours_per_day," h"),"覆盖 "+valueText(a.water.covered_area_ha," ha")+" · "+a.water.valid_from+" — "+a.water.valid_until,"来源："+a.water.provenance.source_ref+" · "+a.water.provenance.source_date]:["此版本尚未登记该项"];
 };
 return <section aria-label={intakeNames[kind]} className="gxCard"><h3>{intakeNames[kind]}</h3><p>{cropName(season.crop)} · {season.start_date??"未知"} — {season.end_date??"未知"}</p><p role="status">{status}</p>
 {view&&<>{existing&&<section aria-label="当前保存资料">{summary(existing).map((s,i)=><p key={i}>{s}</p>)}{historical&&existing.operating_years&&<OperatingYearSummary rows={existing.operating_years}/>}</section>}{kind==="arable"&&view.arable_boundary_current===false&&<p role="alert">原面积声明的边界已变化，需重新核对。</p>}{kind==="arable"&&view.arable_exceeds_boundary_estimate===true&&<p>声明超过边界估算，请核对；估算不是实际可耕面积。</p>}{kind==="water"&&view.water_supply&&<p>声明供水量：{valueText(view.water_supply.volume_m3_per_day," m³/day")}；不是实际供水测量或水权。</p>}{existing&&<details><summary>资料版本与更正历史</summary>{view.versions.map(v=><article key={v.fact_id}><p>{new Date(v.occurred_at).toLocaleString()} · {v.correction_reason??v.intent?.correction_reason??"首次登记"}</p>{summary(v).map((s,i)=><p key={i}>{s}</p>)}{historical&&v.operating_years&&<OperatingYearSummary rows={v.operating_years}/>} {v.original_sha256&&<p>原件已留存 · {v.original_sha256}</p>}</article>)}</details>}</>}
 <div className="gxActionRow"><button type="button" className="customerButton" disabled={busy} onClick={()=>void reconcile()}>重新读取资料</button>{view&&!editing&&!pending&&<button type="button" className="customerButton gxPrimaryAction" onClick={begin}>{selected?"更正资料":"录入资料"}</button>}{saved&&onReturn&&<button type="button" className="customerButton" onClick={onReturn}>返回当前生产计划</button>}</div>
 {editing&&view&&<form onSubmit={e=>{e.preventDefault();void save();}}>{kind==="seed"&&<section aria-label="扫描种子标签"><h4>拍照或上传种子标签</h4><p>系统在本机尝试识别标签，核对可读结果后确认一次。无法识别的字段保持未知，不会自行猜测。</p><label>种子标签照片（JPEG/PNG 最大4 MiB，其他原件最大64 KiB）<input aria-label="原始凭证（种子照片最大4 MiB）" type="file" accept="application/pdf,image/jpeg,image/png,text/plain" disabled={busy||!!pending} onChange={e=>void attach(e.target.files?.[0])}/><span>{original?.name}</span></label></section>}<p>空白数值表示未知，不代表 0。保存仅为经理声明，不产生科学结论或作业权限。</p><div className="r2FormGrid">
 {kind==="arable"&&fieldInput("area_ha","实际可耕面积 ha","number",true)}
 {kind==="seed"&&<>{fieldInput("variety_name","品种正式名称","text",true)}{fieldInput("supplier","供应商")}{fieldInput("lot_code","种子批次")}{fieldInput("label_version","标签版本")}{fieldInput("maturity_system","熟期体系")}{fieldInput("maturity_value","熟期值")}</>}
 {kind==="water"&&<>{fieldInput("facility_ref","供水设施名称或原始编号")}{fieldInput("water_source","供水来源","text",true)}{fieldInput("flow_m3_per_h","供水流量 m³/h","number")}{fieldInput("operating_hours_per_day","每日可供水小时","number")}{fieldInput("covered_area_ha","覆盖面积 ha","number")}{fieldInput("valid_from","可供水开始日期","date",true)}{fieldInput("valid_until","可供水结束日期","date",true)}</>}
 {historical&&base.current===null&&!existing&&<section aria-label="迁入既有收获记录">
  <h4>从 CSV 填入收获资料</h4><p>表中可含多个田块或作物季。系统只填入与当前田块「{fieldName}」及当前已结束作物季唯一匹配的一行；须核对并保存，不覆盖已有记录。多行表只记录文件名和行号，不保存整表。</p>
  <a download="GEOX-历史收获模板.csv" href={"data:text/csv;charset=utf-8,"+encodeURIComponent("\uFEFF"+harvestCsvHeaderV1+"\r\n")}>下载历史收获 CSV 模板</a>
  <label>既有收获 CSV<input type="file" aria-label="既有收获 CSV" accept=".csv,text/csv" disabled={busy||!!pending||importing} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";void prepareHarvestCsv(file);}}/></label>
  {harvestPreview&&<section aria-label="CSV 收获记录预览">
   <p>第 {harvestPreview.row.rowNumber} 行 · {harvestPreview.fieldName} · {harvestPreview.start} — {harvestPreview.end}</p>
   <p>{harvestPreview.row.values.product_label} · {harvestPreview.row.values.harvest_date} · {harvestPreview.row.values.harvested_area_ha} ha · {harvestPreview.row.values.harvested_mass} {harvestPreview.row.values.mass_unit}</p>
   <p>含水率：{harvestPreview.row.values.moisture_pct?harvestPreview.row.values.moisture_pct+"%":"未知"} · 资料日期：{harvestPreview.row.values.source_date}</p>
   <p>采用后将替换草稿中的收获数值及来源，不会直接保存。{harvestPreview.row.onlyRecord?"单行表随保存留存为原件。":"多行表不会整份保存。"}</p>
   <div className="gxActionRow"><button type="button" className="customerButton" onClick={applyHarvestCsv}>采用这一行到草稿</button><button type="button" className="customerButton" onClick={()=>{clearHarvestPreview();setStatus("已取消 CSV 预览，草稿未改动。");}}>保留原草稿</button></div>
  </section>}
 </section>}
 {historical&&<>{fieldInput("variety_code","历史品种代码")}{fieldInput("product_label","实际收获商品")}{fieldInput("planting_date","实际播种日期","date")}{fieldInput("harvest_date","实际收获日期","date")}{fieldInput("planted_area_ha","实际播种面积 ha","number")}{fieldInput("harvested_area_ha","实际收获面积 ha","number")}{fieldInput("harvested_mass","实际收获重量","number")}<label>重量单位<select aria-label="重量单位" value={draft.mass_unit??""} disabled={busy||!!pending} onChange={e=>setDraft(d=>({...d,mass_unit:e.target.value}))}><option value="">未知</option><option value="kg">kg</option><option value="t">t</option></select></label>{fieldInput("moisture_pct","收获含水率 %","number")}</>}
 {historical&&<OperatingRecordEditor value={operating} onChange={setOperating} bound={record?.operating} disabled={busy||!!pending}
  plans={programs.filter(p=>p.payload.season_id===season.season_id).map(p=>({id:p.payload.program_id,fact:p.fact_id,name:p.payload.name??cropName(p.payload.crop_code)}))}/>}
 {!historical&&!selected&&!original&&draft.source_kind==="MANAGER_DECLARATION"&&<p>如果只是登记你当前知道的情况，可不填资料来源和日期，系统会记录本次经理声明及日期。如果引用已有资料或上传原件，请填写真实来源和资料日期。</p>}
 {fieldInput("source_ref","资料来源或凭证名称","text",historical||!!selected||!!original||!!val("source_date")||draft.source_kind!=="MANAGER_DECLARATION")}{fieldInput("source_date","资料日期","date",!(kind==="seed"&&!historical&&original&&["image/jpeg","image/png"].includes(original.media_type))&&(historical||!!selected||!!original||!!val("source_ref")||draft.source_kind!=="MANAGER_DECLARATION"))}{kind==="seed"&&!historical&&original&&["image/jpeg","image/png"].includes(original.media_type)&&<p>标签未注明日期可留空；系统记录真实保存时间，不猜测包装或播种日期。</p>}
 {!historical&&<section aria-label="本季长期档案引用"><p>{archiveChoice===null?"本次保存将移除当前季的档案引用，旧版本保留。":archiveChoice?"已选择长期档案，尚未保存。":asset?.long_term_archive_fact_id?"当前季已有历史档案引用；可明确更新或移除。":"尚未引用长期档案（可选）。"}</p><p>选择档案只建立版本引用。可以主动采用适用的已登记声明，或填写本季差异；不确认实际供水、水权或法律权属。</p><button type="button" className="customerButton" disabled={busy||!!pending||archiveLoading} onClick={()=>void selectArchive()}>引用当前长期档案</button>{(asset?.long_term_archive_fact_id||archiveChoice)&&<button type="button" className="customerButton" disabled={busy||!!pending||archiveLoading} onClick={()=>{resetArchiveChoice();setArchiveChoice(null);}}>移除本季档案引用</button>}{archiveStatus&&<p role="status">{archiveStatus}</p>}{archiveView?.current&&archiveChoice===archiveView.current.fact_id&&<section aria-label="选定长期档案资料"><p>档案保存于 {new Date(archiveView.current.occurred_at).toLocaleDateString()}；当前边界核对：{archiveView.arable_boundary_current===true?"一致":"待核对"}。</p>{archiveView.current.intent.arable&&<><p>长期可耕面积：{valueText(archiveView.current.intent.arable.area_ha," ha")} · {archiveView.current.intent.arable.provenance.source_ref} · {archiveView.current.intent.arable.provenance.source_date}</p>{kind==="arable"&&archiveView.arable_boundary_current===true&&<button type="button" className="customerButton" disabled={busy||!!pending} onClick={()=>{const a=archiveView.current!.intent.arable!;setDraft(d=>({...d,area_ha:String(a.area_ha),source_ref:a.provenance.source_ref,source_date:a.provenance.source_date,source_kind:a.provenance.source_kind}));}}>采用档案可耕面积</button>}</>}{archiveView.current.intent.land_use&&<p>土地使用声明：{archiveView.current.intent.land_use.reference??"凭证未知"} · {archiveView.current.intent.land_use.valid_from??"开始未知"} — {archiveView.current.intent.land_use.valid_until??"结束未知"} · {archiveView.current.intent.land_use.document.provenance.source_ref}</p>}{archiveView.current.intent.boundary_survey&&<p>测绘：{archiveView.current.intent.boundary_survey.survey_date??"日期未知"} · {archiveView.current.intent.boundary_survey.document.provenance.source_ref} · {archiveView.survey_boundary_current===true?"当前边界一致":"边界待核对"}</p>}{archiveView.current.intent.water_facilities?.map(w=><article key={w.facility_ref}><p>{w.water_source} · 声明流量 {valueText(w.flow_m3_per_h," m³/h")} · {w.document.provenance.source_ref} · {w.document.provenance.source_date}</p>{kind==="water"&&<button type="button" className="customerButton" disabled={busy||!!pending||w.document.provenance.source_ref.length>200} onClick={()=>setDraft(d=>({...d,facility_ref:w.facility_ref,water_source:w.water_source,flow_m3_per_h:w.flow_m3_per_h==null?"":String(w.flow_m3_per_h),source_ref:w.document.provenance.source_ref,source_date:w.document.provenance.source_date,source_kind:"MANAGER_TRANSCRIPTION",operating_hours_per_day:"",covered_area_ha:"",valid_from:"",valid_until:""}))}>采用设施声明作为本季录入起点</button>}</article>)}</section>}</section>}
 {historical&&<><label>原始凭证（可选，最大64 KiB）<input type="file" accept="application/pdf,image/jpeg,image/png,text/plain" disabled={busy||!!pending} onChange={e=>void attach(e.target.files?.[0])}/><span>{historicalOriginal?.name}</span></label>{historicalOriginal&&<p>资料来源留空时沿用已上传文件名称（可编辑）；文件名不是核验后的外部凭证号，资料日期仍需按原件确认。</p>}</>}
 {base.current&&fieldInput("reason","本次更正原因","text",historical||!!selected)}
 </div><div className="gxActionRow"><button type="submit" className="customerButton gxPrimaryAction" disabled={busy||!!pending||archiveLoading||importing||!!harvestPreview||kind==="arable"&&!view.boundary}>保存资料</button><button type="button" className="customerButton" disabled={busy||!!pending} onClick={()=>{clearHarvestPreview();resetArchiveChoice();setEditing(false);}}>取消编辑</button></div></form>}
 </section>;
}

type FieldArchiveDocument={provenance:IntakeSource;original:IntakeOriginal|null};
type FieldArchiveIntent={request_id:string;expected_fact_id:string|null;correction_reason:string|null;land_use:{use_kind:string;reference:string|null;valid_from:string|null;valid_until:string|null;document:FieldArchiveDocument}|null;boundary_survey:{boundary_sha256:string;method:string;survey_date:string|null;reported_accuracy_m:number|null;document:FieldArchiveDocument}|null;arable:SeasonalIntent["arable"];water_facilities:{facility_ref:string;water_source:string;flow_m3_per_h:number|null;permit_ref:string|null;reported_quota_m3:number|null;quota_period_start:string|null;quota_period_end:string|null;valid_from:string|null;valid_until:string|null;document:FieldArchiveDocument}[]|null};
type FieldArchiveVersion={fact_id:string;occurred_at:string;previous_fact_id:string|null;intent:FieldArchiveIntent;original_hashes:unknown};
type FieldArchiveRead={field_id:string;boundary:{sha256:string;estimated_area_ha:number}|null;current:FieldArchiveVersion|null;versions:FieldArchiveVersion[];arable_boundary_current:boolean|null;survey_boundary_current:boolean|null;semantics:string;legal_entitlement:string;shared_allocation:string;measured_water_availability:string;action_authority:false};
async function readFieldArchive(transport:ManagerTransport,field:string){
 const x=await readIntakeRequest<FieldArchiveRead>(transport,"GET","/api/v1/manager/fields/"+part(field)+"/asset-archive");
 if(x.field_id!==field||x.semantics!=="MANAGER_DECLARED_LONG_TERM_FIELD_ARCHIVE_ONLY"||x.legal_entitlement!=="NOT_VERIFIED"||x.shared_allocation!=="NOT_ESTABLISHED"||x.measured_water_availability!=="NOT_ESTABLISHED"||x.action_authority!==false||!Array.isArray(x.versions)||x.versions.some((v,i)=>!id(v.fact_id)||!v.intent||v.previous_fact_id!==(i?x.versions[i-1].fact_id:null))||(x.current?.fact_id??null)!==(x.versions.at(-1)?.fact_id??null)||x.boundary!==null&&(!isSha(x.boundary.sha256)||!Number.isFinite(x.boundary.estimated_area_ha)))throw Error("长期档案范围或版本不一致");
 return x;
}
function FieldArchiveAreaEditor({field,transport,dirty,locked,mode="survey"}:{field:string;transport:ManagerTransport;dirty:React.MutableRefObject<boolean>;locked:React.MutableRefObject<boolean>;mode?:"survey"|"water"}){
 const [view,setView]=React.useState<FieldArchiveRead|null>(null),[status,setStatus]=React.useState("正在读取长期档案"),[editing,setEditing]=React.useState(false),[busy,setBusy]=React.useState(false),[pending,setPending]=React.useState(false);
 const [draft,setDraft]=React.useState<Record<string,string>>({area:"",source:"",date:"",reason:""}),[kind,setKind]=React.useState<"arable"|"land"|"survey"|"facility">("arable"),[attachment,setAttachment]=React.useState<IntakeOriginal|null>(null),[attachmentBusy,setAttachmentBusy]=React.useState(false);
 const attachmentSeq=React.useRef(0);
 const resetDraft=()=>{++attachmentSeq.current;setDraft({});setAttachment(null);setAttachmentBusy(false);};
 const alive=React.useRef(true),active=React.useRef(false),serial=React.useRef(0),request=React.useRef<string|null>(null),baseline=React.useRef<{fact:string|null;boundary:string|null;sourceKind:IntakeSource["source_kind"];facility:string|null}|null>(null);
 const setRequest=(v:string|null)=>{request.current=v;locked.current=active.current||v!==null;setPending(v!==null);};
 const read=async()=>{
  if(active.current)return;const n=++serial.current;
  try{const x=await readFieldArchive(transport,field);if(!alive.current||n!==serial.current||document.visibilityState==="hidden")return;
   setView(x);if(request.current){if(x.versions.some(v=>v.intent.request_id===request.current)){setRequest(null);setEditing(false);setStatus("长期档案已保存并回读确认");}else setStatus("上次保存结果尚未确认，请重新读取，不要再次提交。");}
   else setStatus(x.current?"已读取长期档案":"当前授权范围内尚无长期档案");
  }catch(e){if(alive.current&&n===serial.current){setView(null);setStatus(intakeError(e));if(e instanceof ManagerApiError&&(e.status===401||e.status===403)){setEditing(false);resetDraft();}}}
 };
 React.useEffect(()=>{alive.current=true;void read();const visible=()=>{if(document.visibilityState==="hidden"){++serial.current;setView(null);setStatus("返回页面后重新核对权限");}else void read();};document.addEventListener("visibilitychange",visible);const timer=setInterval(()=>{if(document.visibilityState!=="hidden")void read();},10000);return()=>{alive.current=false;++serial.current;++attachmentSeq.current;clearInterval(timer);document.removeEventListener("visibilitychange",visible);};},[field,transport]);
 React.useLayoutEffect(()=>{dirty.current=editing||pending;return()=>{dirty.current=false;};},[editing,pending,dirty]);
 const begin=(k:typeof kind,facility:string|null=null)=>{
  if(!view||pending||busy||((k==="arable"||k==="survey")&&!view.boundary))return;
  resetDraft();const a=view.current?.intent;
  const row=k==="arable"?a?.arable:k==="land"?a?.land_use:k==="survey"?a?.boundary_survey:a?.water_facilities?.find(w=>w.facility_ref===facility);
  const r=(row??{}) as unknown as Record<string,unknown>,doc=k==="arable"?null:(r.document as FieldArchiveDocument|undefined)??null;
  const source=k==="arable"?a?.arable?.provenance:doc?.provenance;
  const values:Record<string,string>={};for(const [key,value] of Object.entries(r))if(typeof value==="string"||typeof value==="number")values[key]=String(value);
  baseline.current={fact:view.current?.fact_id??null,boundary:view.boundary?.sha256??null,sourceKind:source?.source_kind??"MANAGER_DECLARATION",facility};
  setDraft({...values,area:a?.arable?String(a.arable.area_ha):"",source:source?.source_ref??"",date:source?.source_date??"",reason:""});setAttachment(doc?.original??null);setKind(k);setEditing(true);
 };
 const input=(key:string,label:string,type="text",required=false)=><label key={key}>{label}<input aria-label={label} type={type} required={required} min={type==="number"?0:undefined} step={type==="number"?"any":undefined} maxLength={type==="text"?300:undefined} value={draft[key]??""} disabled={busy||pending} onChange={e=>setDraft(d=>({...d,[key]:e.target.value}))}/></label>;
 const select=(key:string,label:string,options:[string,string][])=><label>{label}<select aria-label={label} required value={draft[key]??""} disabled={busy||pending} onChange={e=>setDraft(d=>({...d,[key]:e.target.value}))}><option value="">请选择</option>{options.map(([value,name])=><option key={value} value={value}>{name}</option>)}</select></label>;
 const attach=async(file:File|undefined)=>{if(!file||busy||pending)return;const n=++attachmentSeq.current;setAttachmentBusy(true);
  try{if(file.size===0||file.size>65536||!["application/pdf","image/jpeg","image/png","text/plain"].includes(file.type)||file.name.length>300)throw Error("原件须为 PDF、JPEG、PNG 或文本，最大64 KiB。");let raw="";for(const byte of new Uint8Array(await file.arrayBuffer()))raw+=String.fromCharCode(byte);if(alive.current&&n===attachmentSeq.current)setAttachment({name:file.name,media_type:file.type as IntakeOriginal["media_type"],base64:btoa(raw)});}
  catch(e){if(alive.current&&n===attachmentSeq.current)setStatus(intakeError(e));}finally{if(alive.current&&n===attachmentSeq.current)setAttachmentBusy(false);}
 };
 const save=async()=>{
  if(active.current||locked.current||attachmentBusy||!editing||!baseline.current||!view)return;active.current=true;locked.current=true;setBusy(true);++serial.current;
  let acknowledged=false;
  try{
   const b=baseline.current,fresh=await readFieldArchive(transport,field);
   if((fresh.current?.fact_id??null)!==b.fact||(fresh.boundary?.sha256??null)!==b.boundary){setView(fresh);setEditing(false);throw Error("档案或边界已变化，请重新核对后编辑。");}
   const val=(k:string)=>draft[k]?.trim()||null,req=(k:string)=>{const x=val(k);if(!x)throw Error("请填写必填资料。");return x;},num=(k:string)=>{const v=val(k);if(v===null)return null;const n=scalar(v);if(n===null||n>1e9)throw Error("请核对数值范围。");return n;};
   const source=req("source"),date=req("date"),reason=b.fact?req("reason"):null;
   const prov:IntakeSource={source_kind:attachment?"RETAINED_ORIGINAL":b.sourceKind==="MANAGER_TRANSCRIPTION"?"MANAGER_TRANSCRIPTION":"MANAGER_DECLARATION",source_ref:source,source_date:date};
   const document:FieldArchiveDocument={provenance:prov,original:attachment};
   const rid=crypto.randomUUID(),prev=fresh.current?.intent,body:FieldArchiveIntent={request_id:rid,expected_fact_id:b.fact,correction_reason:reason,land_use:prev?.land_use??null,boundary_survey:prev?.boundary_survey??null,water_facilities:prev?.water_facilities??null,arable:prev?.arable??null};
   if(kind==="arable"){const area=num("area");if(area===null||area>1000000||!fresh.boundary)throw Error("请填写实际可耕面积并核对当前边界。");body.arable={area_ha:area,boundary_sha256:fresh.boundary.sha256,provenance:prov};}
   if(kind==="land")body.land_use={use_kind:req("use_kind"),reference:val("reference"),valid_from:val("valid_from"),valid_until:val("valid_until"),document};
   if(kind==="survey"){if(!fresh.boundary)throw Error("请先登记当前田块边界。");body.boundary_survey={boundary_sha256:fresh.boundary.sha256,method:req("method"),survey_date:val("survey_date"),reported_accuracy_m:num("reported_accuracy_m"),document};}
   if(kind==="facility"){const facilities=[...(body.water_facilities??[])],row={facility_ref:b.facility??crypto.randomUUID(),water_source:req("water_source"),flow_m3_per_h:num("flow_m3_per_h"),permit_ref:val("permit_ref"),reported_quota_m3:num("reported_quota_m3"),quota_period_start:val("quota_period_start"),quota_period_end:val("quota_period_end"),valid_from:val("valid_from"),valid_until:val("valid_until"),document};const i=facilities.findIndex(w=>w.facility_ref===b.facility);if(b.facility&&i<0)throw Error("设施已变化，请重新读取。");if(i<0){if(facilities.length>=8)throw Error("当前档案最多保存8项供水设施。");facilities.push(row);}else facilities[i]=row;body.water_facilities=facilities;}
   const originals=[body.land_use?.document.original,body.boundary_survey?.document.original,...(body.water_facilities??[]).map(w=>w.document.original)];
   if(originals.reduce((n,o)=>n+(o?atob(o.base64).length:0),0)>65536)throw Error("当前档案原件合计超过64 KiB；未保存。");
   setRequest(rid);setStatus("正在保存长期档案");const ack=await readIntakeRequest<{fact_id:string}>(transport,"POST","/api/v1/manager/fields/"+part(field)+"/asset-archive",body);acknowledged=true;
   const confirmed=await readFieldArchive(transport,field);if(!id(ack.fact_id)||!confirmed.versions.some(v=>v.fact_id===ack.fact_id&&v.intent.request_id===rid))throw Error("长期档案回执尚未确认");
   if(alive.current){setView(confirmed);setRequest(null);setEditing(false);setStatus("长期档案已保存并回读确认");}
  }catch(e){if(alive.current){if(!acknowledged&&e instanceof ManagerApiError&&[400,403,404,409].includes(e.status)&&!e.unknownWrite)setRequest(null);if(e instanceof ManagerApiError&&(e.status===401||e.status===403)){setView(null);setEditing(false);resetDraft();}setStatus(request.current?"保存结果尚未确认，请重新读取，不要再次提交。":intakeError(e));}}
  finally{active.current=false;locked.current=request.current!==null;if(alive.current)setBusy(false);}
 };
 const a=view?.current?.intent;
 return <section aria-label={mode==="survey"?"长期田块档案":"供水设施"}><h3>{mode==="survey"?"测绘资料（有现成资料时补充）":"供水设施资料"}</h3><p role="status">{status}</p>
 {view&&<><section aria-label={mode==="survey"?"当前长期档案":"当前供水设施"}>{mode==="survey"?<>{a?.boundary_survey?<p>{a.boundary_survey.method} · {a.boundary_survey.survey_date??"日期未知"} · {a.boundary_survey.document.provenance.source_ref}；{view.survey_boundary_current===true?"当前边界一致":"边界已变化或待核对"}。</p>:<p>暂无测绘档案。可直接使用上方地图绘制或导入边界，不需要另填面积。</p>}{a?.arable&&<details><summary>已有可耕面积声明</summary><p>实际可耕面积：{valueText(a.arable.area_ha," ha")}</p><p>{a.arable.provenance.source_ref} · {a.arable.provenance.source_date}{view.arable_boundary_current!==true?"（原边界已变化或待核对）":""}</p></details>}</>:<>{a?.water_facilities?.length?a.water_facilities.map(f=><article key={f.facility_ref}><strong>{f.water_source}</strong><p>声明流量：{valueText(f.flow_m3_per_h," m³/h")}；来源：{f.document.provenance.source_ref} · {f.document.provenance.source_date}。实际可供水量待确认。</p></article>):<p>尚无供水设施声明。没有设施不影响创建生产计划。</p>}</>}</section>
 {view.versions.length>0&&<details><summary>长期档案版本与更正历史</summary>{view.versions.map(v=><article key={v.fact_id}><p>{new Date(v.occurred_at).toLocaleString()} · {v.intent.correction_reason??"首次登记"}</p><p>实际可耕面积：{v.intent.arable?valueText(v.intent.arable.area_ha," ha"):"未登记"}</p>{v.intent.land_use&&<p>土地使用：{v.intent.land_use.reference??"凭证未知"} · {v.intent.land_use.document.provenance.source_ref}</p>}{v.intent.boundary_survey&&<p>测绘：{v.intent.boundary_survey.survey_date??"未知"} · {v.intent.boundary_survey.document.provenance.source_ref}</p>}{v.intent.water_facilities?.map(w=><p key={w.facility_ref}>{w.water_source} · {valueText(w.flow_m3_per_h," m³/h")} · 配额 {valueText(w.reported_quota_m3," m³")}</p>)}</article>)}</details>}
 {!editing&&!pending&&<div className="gxActionRow">{mode==="survey"?<><button type="button" className="customerButton" disabled={!view.boundary||busy} onClick={()=>begin("survey")}>{a?.boundary_survey?"更正测绘资料":"录入测绘资料"}</button><details><summary>历史文档维护（不参与本季默认计划）</summary><p>仅处理已经持有的历史文档，不要求登记土地权属。</p><button type="button" className="customerButton" disabled={!view.boundary||busy} onClick={()=>begin("arable")}>{a?.arable?"更正长期可耕面积":"录入长期可耕面积"}</button><button type="button" className="customerButton" disabled={busy} onClick={()=>begin("land")}>{a?.land_use?"更正土地使用资料":"录入土地使用资料"}</button></details></>:<><button type="button" className="customerButton" disabled={busy||(a?.water_facilities?.length??0)>=8} onClick={()=>begin("facility")}>录入供水设施</button>{a?.water_facilities?.map((w,i)=><button key={w.facility_ref} type="button" className="customerButton" disabled={busy} onClick={()=>begin("facility",w.facility_ref)}>更正供水设施 {i+1} · {w.water_source}</button>)}</>}</div>}</>}
 <button type="button" className="customerButton" disabled={busy} onClick={()=>void read()}>重新读取长期档案</button>
 {view&&editing&&<form onSubmit={e=>{e.preventDefault();void save();}}><h4>{kind==="arable"?"长期可耕面积":kind==="land"?"土地使用资料":kind==="survey"?"测绘资料":"供水设施资料"}</h4><div className="r2FormGrid">
 {kind==="arable"&&input("area","长期实际可耕面积 ha","number",true)}
 {kind==="land"&&<>{select("use_kind","土地使用类型",[["OWNED","自有声明"],["LEASED","租赁声明"],["OTHER","其他"],["UNKNOWN","未知"]])}{input("reference","土地使用凭证名称或编号")}{input("valid_from","土地使用开始日期","date")}{input("valid_until","土地使用结束日期","date")}</>}
 {kind==="survey"&&<>{select("method","测绘方式",[["GIS_IMPORT","GIS文件导入"],["CADASTRAL_RECORD","地籍资料"],["HAND_DRAWN","手绘"],["GNSS","GNSS"],["RTK","RTK"],["OTHER","其他"],["UNKNOWN","未知"]])}{input("survey_date","测绘日期","date")}{input("reported_accuracy_m","声明测绘精度 m","number")}<p>绑定当前已登记边界，不修改几何形状。</p></>}
 {kind==="facility"&&<>{input("water_source","设施供水来源或名称","text",true)}{input("flow_m3_per_h","设施声明流量 m³/h","number")}{input("permit_ref","供水许可凭证")}{input("reported_quota_m3","声明配额 m³","number")}{input("quota_period_start","配额开始日期","date")}{input("quota_period_end","配额结束日期","date")}{input("valid_from","设施资料开始日期","date")}{input("valid_until","设施资料结束日期","date")}<p>配额需填写对应期间；不表示实际可供水量或合法水权。</p></>}
 {input("source",kind==="arable"?"长期面积资料来源":"长期资料来源","text",true)}{input("date",kind==="arable"?"长期面积资料日期":"长期资料日期","date",true)}
 {kind!=="arable"&&<label>原件（可选；当前档案合计64 KiB）<input aria-label="长期资料原件" type="file" accept="application/pdf,image/jpeg,image/png,text/plain" disabled={busy||pending||attachmentBusy} onChange={e=>void attach(e.target.files?.[0])}/><span>{attachment?.name}</span></label>}
 {baseline.current?.fact&&input("reason","长期档案更正原因","text",true)}</div><div className="gxActionRow"><button type="submit" className="customerButton gxPrimaryAction" disabled={busy||pending||attachmentBusy}>保存长期档案</button><button type="button" className="customerButton" disabled={busy||pending} onClick={()=>{resetDraft();setEditing(false);}}>取消编辑</button></div></form>}
 </section>;
}

function ProductionIntake({field,fieldName,seasons,programs,cropCatalog,planSeason,transport,dirty,locked,onReturn,initialKind,initialSeedPhoto}:{field:string;fieldName:string;seasons:Season[];programs:Program[];cropCatalog:readonly CropSkillSnapshotV1[];planSeason?:string;transport:ManagerTransport;dirty:React.MutableRefObject<boolean>;locked:React.MutableRefObject<boolean>;onReturn?:()=>void;initialKind:IntakeKind;initialSeedPhoto:boolean}){
 const [kind,setKind]=React.useState<IntakeKind>(initialKind),[selected,setSelected]=React.useState(planSeason??""),[photoEntry,setPhotoEntry]=React.useState(initialSeedPhoto);
 const legal=seasons.filter(s=>kind==="history"?s.status==="CLOSED"&&!!s.end_date&&s.end_date<new Date().toISOString().slice(0,10):["PLANNED","ACTIVE","CLOSED","COMPLETED"].includes(s.status));
 const active=legal.find(s=>s.season_id===selected);
 const inherited=kind!=="history"&&!!planSeason&&active?.season_id===planSeason;
 const change=(k:IntakeKind,s:string)=>{if(locked.current||dirty.current&&!window.confirm("切换会离开未保存资料，是否继续？"))return;setPhotoEntry(false);setKind(k);setSelected(s);};
 return <section aria-label="生产资料录入"><p>补充当前生产季使用的真实资料。历年实收另选已结束的作物季。</p><div className="gxActionRow">{(["arable","seed","water","history"] as IntakeKind[]).map(k=><button key={k} type="button" className="customerButton" aria-pressed={kind===k} onClick={()=>change(k,k==="history"?"":planSeason??selected)}>{intakeNames[k]}</button>)}</div>{inherited?<p>本季：{cropName(active!.crop)} · {active!.start_date??"日期未知"} — {active!.end_date??"日期未知"}</p>:<label>资料所属作物季<select aria-label="资料所属作物季" value={active?.season_id??""} onChange={e=>change(kind,e.target.value)}><option value="">请选择作物季</option>{legal.map(s=><option key={s.season_id} value={s.season_id}>{cropName(s.crop)} · {s.start_date??"未知"} — {s.end_date??"未知"}</option>)}</select></label>}{active?<SeasonIntakeEditor key={kind+":"+active.season_id} field={field} fieldName={fieldName} season={active} kind={kind} programs={programs} cropCatalog={cropCatalog} transport={transport} dirty={dirty} locked={locked} onReturn={onReturn} openSeedPhoto={photoEntry&&inherited&&kind==="seed"}/>:<p>{legal.length?"选择已有作物季后读取资料。":kind==="history"?"没有已登记且已结束的合法历史作物季，不能录入虚构实绩。":"尚无可选作物季；长期可耕面积可在田块档案录入。"}</p>}</section>;
}

function Workbench({transport,land,landChoices,entry,onLandRead,navigationGuard,exitState,onNavigationBusy,visible}:{visible:boolean;transport:ManagerTransport;land:ManagedField;landChoices:ManagedField[];entry:FieldEntry;onLandRead:(land:ManagedField)=>void;navigationGuard:React.MutableRefObject<(discard:boolean)=>boolean>;exitState:React.MutableRefObject<()=>{blocked:boolean;retain:boolean;program:string|null}>;onNavigationBusy:(busy:boolean)=>void}){
 const [panel,showPanel]=React.useState<FieldPanel>(entry.panel);
 const [intakeEntry,setIntakeEntry]=React.useState<IntakeKind>("arable"),[seedPhotoEntry,setSeedPhotoEntry]=React.useState(false);
 const [workTrialActive,setWorkTrialActive]=React.useState(false);
 const [trialPresent,setTrialPresent]=React.useState(false),[monitorTrial,setMonitorTrial]=React.useState(false);
 const waterDraft=React.useRef(false),soilDraft=React.useRef(false),intakeDraft=React.useRef(false),intakeLock=React.useRef(false),o5Draft=React.useRef(false);
 const resourceDraft=React.useRef(false),resourceLock=React.useRef(false),passiveDraft=React.useRef(false),passiveLock=React.useRef(false),operatingFormDraft=React.useRef(false),operatingFormLock=React.useRef(false);
 const hasPanelDraft=()=>waterDraft.current||soilDraft.current||intakeDraft.current||o5Draft.current||resourceDraft.current||passiveDraft.current||operatingFormDraft.current;
 const setPanel=(next:FieldPanel)=>{
  if(intakeLock.current||resourceLock.current||passiveLock.current||operatingFormLock.current)return false;
  if(next!==panel&&hasPanelDraft()&&!window.confirm(waterDraft.current?"离开此页会放弃未保存的用水计划。继续吗？":soilDraft.current?"离开此页会放弃未保存的土检资料。继续吗？":"离开此页会放弃未保存的生产资料。继续吗？"))return false;
  if(next!=="data")setSeedPhotoEntry(false);
  showPanel(next);if(next==="planHome"&&next!==panel)window.scrollTo({top:0,behavior:"instant"});return true;
 };
 React.useLayoutEffect(()=>{setSeedPhotoEntry(false);showPanel(entry.panel);},[entry]);
 const field=land.field_id;
 const [editing,setEditing]=React.useState(false);
 const [varietyEdit,setVarietyEdit]=React.useState(false);
 const [pending,setPending]=React.useState<PendingPlan|null>(null);
 const [recoveryState,setRecoveryState]=React.useState<"idle"|"unconfirmed"|"restored"|"conflict"|"found">("idle");
 const pendingRef=React.useRef<PendingPlan|null>(null);
 const setPendingPlan=(p:PendingPlan|null)=>{pendingRef.current=p;setPending(p);rememberPending(field,p);};
 const api=React.useMemo(()=>managerApi(transport),[transport]);
 const root="/api/v1/manager/fields/"+part(field);
 const [inputs,setInputs]=React.useState<Inputs|null>(null),[form,setForm]=React.useState<Form>(empty),[current,setCurrent]=React.useState<Program|null>(null),[history,setHistory]=React.useState<Program|null>(null),[basis,setBasis]=React.useState<Basis|null>(null),[historyBasis,setHistoryBasis]=React.useState<Basis|null>(null),[error,setError]=React.useState(""),[busy,setBusy]=React.useState(false),[unknown,setUnknown]=React.useState(false);
 const [showReview,setShowReview]=React.useState(false),[selectedReview,setSelectedReview]=React.useState<Review|null>(null),[newSeason,setNewSeason]=React.useState(false),[seasonId,setSeasonId]=React.useState(''),[chosenCrop,setChosenCrop]=React.useState(''),[periodStart,setPeriodStart]=React.useState(''),[periodEnd,setPeriodEnd]=React.useState('');
 const cropCatalog=inputs?.crop_catalog??BUILTIN_CROP_DESCRIPTORS_V1;
 const cropDescriptor=(code:string)=>cropCatalog.find(d=>d.crop_code===cropCode(code));
 const cropName=(code:string)=>cropDescriptor(code)?.label??inputs?.programs.find(v=>v.payload.crop_skill_snapshot?.crop_code===cropCode(code))?.payload.crop_skill_snapshot?.label??defaultCropName(code);
 const [customCrop,setCustomCrop]=React.useState(false);
 const [planSaveState,setPlanSaveState]=React.useState<"idle"|"pending"|"saved"|"error">("idle");
 const [planSaveError,setPlanSaveError]=React.useState("");
 const planSaveRef=React.useRef<HTMLDivElement>(null);
 const [activeIntake,setActiveIntake]=React.useState(false),[reportedStage,setReportedStage]=React.useState("");
 const [bindingIntent,setBindingIntent]=React.useState<PendingProgramIntent|null>(null);
 const [reportedSowingStart,setReportedSowingStart]=React.useState(""),[reportedSowingEnd,setReportedSowingEnd]=React.useState("");
 const additionalMode=inputs?.additional_field_plan_access;
 const canEditDraft=inputs?.program_write_available!==false&&additionalMode!=="READ_ONLY";
 const canStartAdditionalSeason=additionalMode==="DRAFTS_ONLY"&&(inputs?.additional_first_season_available===true||inputs?.additional_next_season_available===true);
 const draftSeasons=(inputs?.seasons??[]).filter(season=>(season.status==="PLANNED"||season.status==="ACTIVE")&&(!additionalMode||!inputs?.programs.some(p=>p.payload.season_id===season.season_id)));
 const [reviews,setReviews]=React.useState<Review[]|null>(null),[viewReviewId,setViewReviewId]=React.useState(''),[boundary,setBoundary]=React.useState<Boundary|null>(null),[docs,setDocs]=React.useState<SoilDoc[]|null>(null),[contextLoading,setContextLoading]=React.useState(true),[reviewLoading,setReviewLoading]=React.useState(false),[assessmentUnknown,setAssessmentUnknown]=React.useState<string[]>([]);
 const canSaveBoundary=boundary?.additional_boundary_access!=="READ_ONLY";
 const canEditLandDetails=!boundary?.additional_boundary_access;
 const [recorded,setRecorded]=React.useState<RetainedPublicContext|null>(null);
 const [boundaryDraft,setBoundaryDraft]=React.useState<{geometry:Geometry;version:number;filename:string}|null>(null);
 const [boundaryNotice,setBoundaryNotice]=React.useState("");
 const [drawing,setDrawing]=React.useState<{version:number;points:Array<[number,number]>}|null>(null);
 const [firstMapReady,setFirstMapReady]=React.useState(false);
 const [landDraft,setLandDraft]=React.useState<{name:string;area:string;version:number}|null>(null);
 const [landNotice,setLandNotice]=React.useState("");
 const [landUncertain,setLandUncertain]=React.useState(false);
 const [boundaryUncertain,setBoundaryUncertain]=React.useState(false);
 const [contextRead,setContextRead]=React.useState({boundary:"尚未核对",docs:"尚未核对",reviews:"尚未核对",reference:"尚未核对"});
 const readStatus=(x:PromiseSettledResult<unknown>,valid:boolean)=>x.status==="fulfilled"&&valid?"已读取":x.status==="rejected"&&x.reason instanceof ManagerApiError&&x.reason.status===403?"当前无读取权限":x.status==="rejected"&&x.reason instanceof ManagerApiError&&x.reason.status===401?"登录已失效":"暂不可读取";
 // Drafts are isolated per review and crop; nothing is persisted until manager selects and saves a Program.
 const [targetDrafts,setTargetDrafts]=React.useState<Record<string,TargetDraft>>({});
 const targetKey=(r:Review,crop:string)=>JSON.stringify([r.review_id,cropCode(crop)]);
 const targetOf=(r:Review,crop:string)=>targetDrafts[targetKey(r,crop)]??blankTarget();
 const updateTarget=(r:Review,crop:string,delta:Partial<TargetDraft>)=>setTargetDrafts(old=>({...old,[targetKey(r,crop)]:{...(old[targetKey(r,crop)]??blankTarget()),...delta}}));
 const [reviewDetail,setReviewDetail]=React.useState<{id:string;climate:ClimateContext|null;scientific:ScientificResult|null;assessment:Assessment|null}|null>(null);
 const [selectionReason,setSelectionReason]=React.useState(''),[planOpen,setPlanOpen]=React.useState(false),[basisState,setBasisState]=React.useState<'idle'|'checking'|'missing'|'saving'|'saved'|'unavailable'|'unknown'>('idle');
 const readGeneration=React.useRef(0),reviewGeneration=React.useRef(0);
 const lock=React.useRef(false),alive=React.useRef(true);
 const [workList,setWorkList]=React.useState<{program:string;items:SoilWork[]}|null>(null),[workId,setWorkId]=React.useState(""),[workReason,setWorkReason]=React.useState(""),[responsible,setResponsible]=React.useState(""),[workStart,setWorkStart]=React.useState(""),[workEnd,setWorkEnd]=React.useState(""),[workResource,setWorkResource]=React.useState(""),[reportId,setReportId]=React.useState(""),[feedbackDecision,setFeedbackDecision]=React.useState<"REVISE"|"MAINTAIN">("REVISE"),[feedbackReason,setFeedbackReason]=React.useState("");
 const workRequest=React.useRef<{intent:string;id:string}|null>(null);
 const [feedbackReads,setFeedbackReads]=React.useState<Record<string,{status:"saved"|"missing"|"unavailable"|"denied";value?:SoilFeedback}>>({});
 const workProgram=current?.payload.program_id??"";
 const resetWork=()=>{setWorkList(null);setWorkId("");setWorkReason("");setResponsible("");setWorkStart("");setWorkEnd("");setWorkResource("");setReportId("");setFeedbackDecision("REVISE");setFeedbackReason("");setFeedbackReads({});workRequest.current=null;};
 React.useEffect(()=>{resetWork();},[workProgram]);
 const workItems=workList?.program===workProgram?workList.items:null;
 const selectedWork=workItems?.find(w=>w.fact_id===workId)??null;
 const workFeedback=selectedWork?feedbackReads[selectedWork.fact_id]?.value??null:null;
 const viewReview=reviews?.find(r=>r.review_id===viewReviewId)??null;
 const refreshOverview=async()=>{
  const gen=++readGeneration.current;setContextLoading(true);setContextRead({boundary:"读取中",docs:"读取中",reviews:"读取中",reference:"读取中"});setReviews(null);setBoundary(null);setDocs(null);setRecorded(null);setReviewDetail(null);
  const [b,d,r,ref]=await Promise.allSettled([api.boundary(field),api.documents(field),api.reviews(field),api.recordedContext(field)]);
  if(!alive.current||gen!==readGeneration.current)return;
  setContextRead({boundary:readStatus(b,b.status==="fulfilled"&&b.value.field_id===field),docs:readStatus(d,d.status==="fulfilled"&&d.value.field_id===field),reviews:readStatus(r,r.status==="fulfilled"),reference:readStatus(ref,ref.status==="fulfilled"&&ref.value.field_id===field&&ref.value.action_authority===false)});
  setBoundary(b.status==='fulfilled'&&b.value.field_id===field?b.value:null);
  setDocs(d.status==='fulfilled'&&d.value.field_id===field?d.value.documents:null);
  setRecorded(ref.status==='fulfilled'&&ref.value.field_id===field&&ref.value.action_authority===false?ref.value:null);
  const available=r.status==='fulfilled'?r.value.reviews:null;
  setReviews(available);if(!available)setSelectedReview(null);setViewReviewId(old=>available?.some(x=>x.review_id===old)?old:available?.length===1?available[0].review_id:'');
  setContextLoading(false);
 };
 React.useEffect(()=>{
  const gen=++reviewGeneration.current;setReviewDetail(null);setReviewLoading(false);
  if(!viewReview||contextLoading)return;
  setReviewLoading(true);const rid=viewReview.review_id;
  let cancelled=false,timer:ReturnType<typeof setTimeout>|undefined,renewTimer:ReturnType<typeof setTimeout>|undefined;
  const current=()=>!cancelled&&alive.current&&gen===reviewGeneration.current;
  const climateRead=Promise.allSettled([api.climateContext(field,rid)]).then(([c])=>c.status==='fulfilled'&&c.value.field_id===field&&c.value.review_id===rid?c.value:null);
  const load=async(previous?:Assessment)=>{
   const [climate,[a]]=await Promise.all([climateRead,Promise.allSettled([api.assessment(field,rid)])]);
   if(!current())return;
   const assessment=a.status==='fulfilled'&&(!previous||a.value.attempt_id===previous.attempt_id)?a.value:null;
   // Poll only the same recorded attempt, never POST automatically or use results from another review.
   if(assessment?.status==='NATIVE_EXECUTION_ACCEPTED'){
    setReviewDetail({id:rid,climate,scientific:null,assessment});setReviewLoading(false);
    timer=setTimeout(()=>void load(assessment),1000);return;
   }
   let scientific:ScientificResult|null=null;
   if(assessment&&['NOT_REQUESTED','NATIVE_ASSESSMENTS_RECORDED','NATIVE_PER_CROP_EVALUATIONS_RECORDED'].includes(assessment.status)){
    try{const s=await api.scientificResult(field,rid);if(s.action_authority===false&&((s.display_status==='AUTHORIZED_RECORDED_RESULT'&&s.status===assessment.status)||(assessment.status==='NOT_REQUESTED'&&s.status==='OWNER_NATIVE_EVALUATIONS_RECORDED'&&s.provenance==='OWNER_NATIVE_HISTORICAL'&&['AUTHORIZED_RECORDED_RESULT','DISPLAY_PERMISSION_NOT_ESTABLISHED'].includes(s.display_status))))scientific=s;}catch{/* No current display result: fail closed. */}
   }
   if(!current())return;
   if(scientific&&(scientific.provenance==='OWNER_NATIVE_HISTORICAL'||scientific.status==='NATIVE_PER_CROP_EVALUATIONS_RECORDED')){
    // The current response only grants a short read window. Revalidate via the
    // same GET; never extend locally or POST another native evaluation.
    type Historical=ScientificResult&{review_id?:string;basis_sha256?:string;checkpoint_sha256?:string;receipt_sha256?:string};
    const denied=(s:ScientificResult):ScientificResult=>({...s,display_status:'DISPLAY_PERMISSION_NOT_ESTABLISHED',assessments:[]});
    const identity=(s:Historical)=>JSON.stringify([s.review_id,s.basis_sha256,s.checkpoint_sha256,s.receipt_sha256,s.assessments.map(a=>[a.crop_code,a.assessment_ref.kind,a.assessment_ref.logical_id,a.assessment_ref.version,a.assessment_ref.semantic_hash])]);
    const valid=(s:Historical)=>((s.provenance==='OWNER_NATIVE_HISTORICAL'&&s.status==='OWNER_NATIVE_EVALUATIONS_RECORDED'&&!!s.checkpoint_sha256&&!!s.receipt_sha256&&s.assessments.length===2&&s.assessments[0].crop_code==='CORN'&&s.assessments[1].crop_code==='SOYBEAN')||(!s.provenance&&s.status==='NATIVE_PER_CROP_EVALUATIONS_RECORDED'&&s.assessments.length>0))&&s.display_status==='AUTHORIZED_RECORDED_RESULT'&&s.action_authority===false&&s.review_id===rid&&!!s.basis_sha256&&Number.isFinite(Date.parse(s.valid_until??''))&&Date.parse(s.valid_until??'')>Date.now();
    const publish=(s:ScientificResult)=>{if(current())setReviewDetail(old=>old?.id===rid&&old.scientific?.status===s.status&&old.scientific?.provenance===s.provenance?{...old,scientific:s}:old);};
    const arm=(s:Historical)=>{
     const end=Date.parse(s.valid_until!),remaining=end-Date.now();let active=true;
     const hide=()=>{if(!active)return;active=false;if(timer!==undefined)clearTimeout(timer);if(renewTimer!==undefined)clearTimeout(renewTimer);publish(denied(s));};
     timer=setTimeout(hide,Math.max(0,remaining));
     renewTimer=setTimeout(async()=>{
      if(!current()||!active)return;
      if(Date.now()>=end){hide();return;}
      try{
       const fresh:Historical=await api.scientificResult(field,rid);
       if(!current()||!active)return;
       if(Date.now()>=end||!valid(fresh)||Date.parse(fresh.valid_until!)<=end||identity(fresh)!==identity(s)){hide();return;}
       active=false;if(timer!==undefined)clearTimeout(timer);publish(fresh);arm(fresh);
      }catch{if(current())hide();}
     },Math.max(0,remaining-Math.min(2000,remaining/2)));
    };
    if(valid(scientific))arm(scientific);else scientific=denied(scientific);
   }
   setReviewDetail({id:rid,climate,scientific,assessment});setReviewLoading(false);
  };
  void load();return()=>{cancelled=true;if(timer!==undefined)clearTimeout(timer);if(renewTimer!==undefined)clearTimeout(renewTimer);};
 },[viewReviewId,contextLoading, reviews]);
 const choose=(r:Review,crop:string)=>{
  const existing=inputs?.seasons.filter(s=>matchesSeason(s,r,crop))??[];
  const draft=targetOf(r,crop);const hasTarget=!!(draft.product||draft.tonnes||draft.moisture);
  if(!hasTarget&&!r.economics&&["CORN","SOYBEAN"].includes(cropCode(crop))){setError("请先明确该候选的生产目标与商品；含水率和销售价格可暂未知。");return;}
  const kg=Number(draft.tonnes)*1000,moisture=draft.moisture.trim()?Number(draft.moisture):null;
  if(draft.product&&((cropCode(crop)==="CORN"&&draft.product==="SOYBEAN_GRAIN")||(cropCode(crop)==="SOYBEAN"&&draft.product!=="SOYBEAN_GRAIN"))){setError("收获商品与候选作物不符");return;}
  if(hasTarget&&(!draft.product||!draft.tonnes.trim()||!Number.isFinite(kg)||kg<=0||kg>1e9||(moisture!==null&&(!Number.isFinite(moisture)||moisture<0||moisture>=100)))){setError("请确认商品类型、正数目标产量；含水率未知可留空");return;}
  const yieldBasis:YieldBasis|null=hasTarget&&draft.product?{product_type:draft.product,moisture_pct:moisture,semantics:"MANAGER_DECLARED_PRODUCTION_TARGET"}:null;
  setActiveIntake(false);setSelectedReview(r);setChosenCrop(crop);setNewSeason(existing.length!==1);setSeasonId('season-'+crypto.randomUUID());setSelectionReason('');setCurrent(null);setHistory(null);setHistoryBasis(null);setBasis(null);setBasisState('idle');setForm(v=>({...empty(),yieldTarget:yieldBasis?draft.tonnes:"",yieldBasis,currency:v.currency,cost:v.cost,season:existing.length===1?existing[0].season_id:'',name:r.intent.target_start_date.slice(0,4)+'年'+cropName(crop)+'种植计划'}));setPlanOpen(true);setShowReview(false);setPanel('plan');
 };
 React.useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 async function call<T>(method:string,path:string,body?:unknown,calculationOnly=false):Promise<T>{
  const write=method!=="GET",mutation=write&&!calculationOnly;
  let response:Response;try{response=await transport(root+path,{method,cache:"no-store",redirect:"error",headers:{accept:"application/json",...(write?{"content-type":"application/json"}:{})},...(write?{body:JSON.stringify(body)}:{})});}catch{throw new ReadError("通信中断",0,mutation);}
  let x:any;try{x=await response.json();}catch{throw new ReadError("回执无法解析",response.status,mutation);}
  if(!response.ok||x?.ok!==true)throw new ReadError(String(x?.error??"请求未完成"),response.status,mutation&&response.status>=500);
  if(x.test_only!==true||x.production_eligible!==false||x.action_authority!==false)throw new ReadError("服务端资格边界不符",409,mutation);
  return x.item as T;
 }
 const clear=()=>{setBindingIntent(null);resetWork();setTargetDrafts({});setInputs(null);setCurrent(null);setHistory(null);setHistoryBasis(null);setBasis(null);setForm(empty());setSelectedReview(null);setShowReview(false);setNewSeason(false);setSeasonId('');setChosenCrop('');setPlanOpen(false);setEditing(false);showPanel('overview');setSelectionReason('');setBasisState('idle');setReviews(null);setBoundary(null);setDocs(null);setRecorded(null);setReviewDetail(null);setContextLoading(false);setReviewLoading(false);++readGeneration.current;++reviewGeneration.current;};
 const run=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError("");try{await fn();}catch(e){if(alive.current){if(e instanceof ReadError||e instanceof ManagerApiError){if(e.status===401||e.status===403)clear();if(e.unknownWrite)setUnknown(true);setError(e.unknownWrite?"写入结果不确定。请回读服务端记录，不要重复提交。":e.status===409?"版本或业务约束冲突："+e.message:planErrorText(e));}else setError(e instanceof Error?e.message:"未知错误");}}finally{lock.current=false;if(alive.current)setBusy(false);}};
 const load=async()=>{const x=await call<Inputs>("GET","/programs");if(x.field_id!==field||!Array.isArray(x.seasons)||!Array.isArray(x.programs)||x.programs.some(p=>p.payload.field_id!==field)||x.pending_intents!==undefined&&(!Array.isArray(x.pending_intents)||x.pending_intents.some(p=>!id(p.fact_id)||!id(p.payload.program_id)||p.payload.field_id!==field||p.source!=="manager/field-program-intent/v1"||p.payload.status!=="INTENT_ONLY"||p.payload.test_only!==true||p.payload.production_eligible!==false||p.payload.action_authority!==false||"season_id" in p.payload)))throw Error("田块范围不符");if(alive.current)setInputs(x);return x;};
 const accept=(p:Program)=>{setBindingIntent(null);setVarietyEdit(false);if(p.payload.field_id!==field||!id(p.fact_id)||!id(p.payload.program_id))throw Error("Program回执范围不符");if(alive.current){setCurrent(p);setForm(formOf(p));setHistory(null);setHistoryBasis(null);setBasis(null);setSelectedReview(null);setNewSeason(false);setSeasonId('');setChosenCrop('');setSelectionReason('');setPlanOpen(true);setBasisState('idle');}};
 const verifyBasis=(p:Program,x:Basis)=>{
  const ps=x.basis.manager_program_snapshot;
  if(!ps)throw Error("决策依据不符");
  const area=p.payload.targets.planned_area_ha??null,yieldKg=p.payload.targets.yield_kg_per_ha??null;
  const total=area!==null&&yieldKg!==null?area*yieldKg:null;
  const goal=x.snapshot.assertions.find(a=>a.kind==="CUSTOMER_GOAL"),goalValue=goal?.value as Record<string,unknown>|undefined;
  if(x.basis.program_fact_id!==p.fact_id||x.snapshot.scope.field_id!==field||x.snapshot.scope.season_id!==p.payload.season_id||
    x.snapshot.decision_time!==x.basis.decision_time||!x.snapshot.assertions.every(a=>a.source_ref==="field_program_fact_v1:"+p.fact_id)||
    !goalValue||goalValue.targets!==undefined||goalValue.declared_target_total_kg!==undefined||
    ps.program_fact_id!==p.fact_id||ps.program_fact_occurred_at!==p.occurred_at||
    ps.source_ref!=="field_program_fact_v1:"+p.fact_id||ps.scope.field_id!==field||ps.scope.season_id!==p.payload.season_id||
    ps.payload.program_id!==p.payload.program_id||ps.payload.field_id!==field||ps.payload.season_id!==p.payload.season_id||
    ps.payload.targets.planned_area_ha!==p.payload.targets.planned_area_ha||ps.payload.targets.yield_kg_per_ha!==p.payload.targets.yield_kg_per_ha||
    ps.payload.targets.yield_target_basis?.moisture_pct!==p.payload.targets.yield_target_basis?.moisture_pct||
    JSON.stringify(ps.payload.crop_selection??null)!==JSON.stringify(p.payload.crop_selection??null)||
    ps.declared_target_total_kg!==total||!id(x.fact_id))
    throw Error("决策依据不符");
  const d=x.basis.manager_soil_diagnosis;if(d){const r=d.result,report=x.basis.manager_soil_report;if(!report||!isSha(d.report_sha256)||d.report_sha256!==x.basis.manager_soil_report_sha256||!isSha(d.result_sha256)||!r||r.test_only!==true||r.action_authority!==false||r.rule?.id!=="UD-DE-MINERAL-GRAIN-CORN-WATER-PH"||r.rule.version!=="1"||!Array.isArray(r.assessments)||!Array.isArray(r.candidate_work)||!r.candidate_work.every(candidateValid)||!(r.status==="REFERENCE_EVALUATED"&&r.scope?.field_id===field&&r.report_ref&&reportKey(r.report_ref)===reportKey(report)&&isSha(r.result_sha256)||r.status==="NOT_EVALUATED"&&r.assessments.length===0&&r.candidate_work.length===0))throw Error("土壤参考诊断依据不符");}
 };
 const lookupBasis=async(p:Program)=>{
  setBasis(null);setBasisState('checking');
  try{const x=await call<Basis|null>("GET","/programs/"+part(p.payload.program_id)+"/versions/"+part(p.fact_id)+"/decision-bases");
   if(x){verifyBasis(p,x);if(alive.current){setBasis(x);setBasisState('saved');}}else if(alive.current)setBasisState('missing');
   return x;
  }catch(e){if(alive.current){setBasisState('unavailable');setError(planErrorText(e,'依据暂不可读取'));}throw e;}
 };
 const captureFor=async(p:Program,soilReport?:ReportRef)=>{
  if(!alive.current)return;
  try{
   const currentRead=await call<Program>('GET','/programs/'+part(p.payload.program_id));
   if(currentRead.fact_id!==p.fact_id)throw Error('计划已变化，请重新读取当前版本');
   const matches=(b:Basis)=>!soilReport||!!b.basis.manager_soil_report&&reportKey(b.basis.manager_soil_report)===reportKey(soilReport);
   const existing=await lookupBasis(p);if(existing){if(!matches(existing))throw Error('当前版本已有不同报告依据');return;}
   if(!alive.current)return;
   // Preserve retained Basis reads, but do not attempt a known-denied write.
   // Unknown/available permissions still go through the actual server guard.
   if(inputs?.basis_capture_available===false){setBasisState('missing');return;}
   setBasisState('saving');
   const x=await call<Basis>("POST","/decision-bases",{program_id:p.payload.program_id,program_fact_id:p.fact_id,request_id:'auto-'+p.fact_id,...(soilReport?{soil_report:soilReport}:{})});
   verifyBasis(p,x);
   // Re-read through the independent retained-source read permission.
   const saved=await lookupBasis(p);if(!saved||!matches(saved))throw Error('依据写入已回执，但尚未取得精确回读');
  }catch(e){
   if(!alive.current)return;
   setBasis(null);setBasisState(e instanceof ReadError&&e.unknownWrite?'unknown':'unavailable');
   if(e instanceof ReadError&&(e.status===401||e.status===403)){try{await call<Program>('GET','/programs/'+part(p.payload.program_id));}catch(check){if(check instanceof ReadError&&(check.status===401||check.status===403))clear();}}
   setError("经营计划已保存；决策资料未确认："+planErrorText(e)+"。只核对或补存当前版本，不重复创建计划。补存按实际采集时点记录，不回填原决定时间。");
  }
 };
 const open=async(program:string,focus?:FieldEntry["focus"],measureFact?:string,destination?:FieldPanel)=>{const p=await call<Program>("GET","/programs/"+part(program));const known=inputs?.programs.find(x=>x.payload.program_id===program);if(p.payload.program_id!==program||known&&p.payload.season_id!==known.payload.season_id)throw Error("计划或作物季回执不符");if(alive.current)resetWork();accept(p);setEditing(false);if(destination)showPanel(destination);else setPanel(focus==="operating"?"operating":"plan");try{await lookupBasis(p);}catch{/* Independent basis access may be denied. */}try{await readWorkStatuses(p);}catch{/* Work read is separately authorized; unknown, never zero. */}if(alive.current&&focus==="operating")setOperatingFocus(p.fact_id);if(alive.current&&measureFact&&id(measureFact))setMeasureFocus({programFact:p.fact_id,workFact:measureFact});};
 const workPath=(p:Program)=>"/programs/"+part(p.payload.program_id)+"/soil-work";
 const validWork=(p:Program,w:SoilWork)=>!!w&&id(w.fact_id)&&w.draft?.work_id===w.fact_id&&w.draft.scope?.field_id===field&&w.draft.program_id===p.payload.program_id&&w.draft.season_id===p.payload.season_id&&id(w.draft.program_fact_id)&&id(w.draft.basis_fact_id)&&w.draft.kind==="SOIL_SURVEY"&&w.draft.status==="DRAFT"&&w.draft.persisted===true&&w.draft.test_only===true&&w.draft.action_authority===false&&w.draft.production_eligible===false&&w.draft.responsible_party_semantics==="DECLARED_NOT_ASSIGNED"&&(!w.draft.declared_work_window?w.draft.work_window_semantics===undefined:w.draft.work_window_semantics==="MANAGER_DECLARED_NOT_SCIENTIFIC_WINDOW"&&typeof w.draft.declared_work_window.start_date==="string"&&typeof w.draft.declared_work_window.end_date==="string"&&w.draft.declared_work_window.start_date<=w.draft.declared_work_window.end_date)&&(!w.draft.declared_resource_need?w.draft.resource_need_semantics===undefined:w.draft.resource_need_semantics==="DECLARED_NOT_RESERVED_OR_CONFIRMED");
 const loadWork=async(p:Program)=>{setWorkList(null);setFeedbackReads({});const rows=await call<SoilWork[]>("GET",workPath(p));if(!Array.isArray(rows)||rows.some(w=>!validWork(p,w)))throw Error("资料工作范围或状态不符");if(alive.current){setWorkList({program:p.payload.program_id,items:rows});setWorkId(old=>rows.some(w=>w.fact_id===old)?old:"");}return rows;};
 const saveWork=async(p:Program,b:Basis)=>{
  verifyBasis(p,b);const reason=workReason.trim(),responsible_party=responsible.trim()||null;
  if(!reason||reason.length>1000||responsible_party&&responsible_party.length>256)throw Error("请填写资料需求原因及可选责任人");
  const day=(x:string)=>/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
  if((workStart||workEnd)&&(!day(workStart)||!day(workEnd)||workStart>workEnd))throw Error("请填写有效且顺序正确的工作起止日期");
  const resource=workResource.trim();if(resource.length>500)throw Error("资源需求不能超过500字");
  const declared_work_window=workStart?{start_date:workStart,end_date:workEnd}:undefined;
  const intent={expected_program_fact_id:p.fact_id,basis_fact_id:b.fact_id,reason,responsible_party,...(declared_work_window?{declared_work_window}:{}),...(resource?{declared_resource_need:resource}:{})};
  const identity=JSON.stringify(intent);if(workRequest.current&&workRequest.current.intent!==identity)throw Error("前一次草案尚未核对，不能变更重提");
  if(!workRequest.current)workRequest.current={intent:identity,id:crypto.randomUUID()};
  const w=await call<SoilWork>("POST",workPath(p),{...intent,request_id:workRequest.current.id});
  if(!validWork(p,w)||w.draft.program_fact_id!==p.fact_id||w.draft.basis_fact_id!==b.fact_id||w.draft.reason!==reason||w.draft.responsible_party!==responsible_party||JSON.stringify(w.draft.declared_work_window??null)!==JSON.stringify(declared_work_window??null)||(w.draft.declared_resource_need??"")!==resource)throw Error("资料工作回执不符");
  if(!((await readWorkStatuses(p)).some(x=>x.fact_id===w.fact_id)))throw Error("草案已回执但未取得精确回读，请先核对，不重复创建");
  if(alive.current){setWorkId(w.fact_id);setWorkReason("");setResponsible("");setWorkStart("");setWorkEnd("");setWorkResource("");workRequest.current=null;}
 };
 const readFeedback=async(p:Program,w:SoilWork)=>{
  setFeedbackReads(old=>{const next={...old};delete next[w.fact_id];return next;});const x=await call<SoilFeedback|null>("GET",workPath(p)+"/"+part(w.fact_id)+"/feedback");
  if(x){const f=x.feedback;if(!id(x.fact_id)||f?.work_id!==w.fact_id||f.program_id!==p.payload.program_id||f.baseline_program_fact_id!==w.draft.program_fact_id||f.baseline_basis_fact_id!==w.draft.basis_fact_id||f.status!=="MANAGER_FEEDBACK_RECORDED"||f.action_authority!==false||f.production_eligible!==false||f.test_only!==true||f.sampling_execution!=="NOT_ESTABLISHED"||!(f.scientific_consumption==="NOT_ESTABLISHED"||f.scientific_consumption==="TEST_ONLY_REFERENCE_EVALUATED"))throw Error("反馈回执范围不符");const d=f.soil_diagnosis;if(d){if(d.basis_fact_id!==f.successor_basis_fact_id||!isSha(d.report_sha256)||!isSha(d.retained_result_sha256)||d.rule_id!=="UD-DE-MINERAL-GRAIN-CORN-WATER-PH"||d.rule_version!=="1"||!Array.isArray(d.candidate_work)||!d.candidate_work.every(candidateValid)||!(d.status==="REFERENCE_EVALUATED"&&f.scientific_consumption==="TEST_ONLY_REFERENCE_EVALUATED"&&isSha(d.result_sha256)||d.status==="NOT_EVALUATED"&&f.scientific_consumption==="NOT_ESTABLISHED"&&d.result_sha256===null&&d.candidate_work.length===0))throw Error("科学反馈引用不符");}else if(f.scientific_consumption!=="NOT_ESTABLISHED")throw Error("缺少科学反馈引用");}
  if(alive.current){setFeedbackReads(old=>({...old,[w.fact_id]:x?{status:"saved",value:x}:{status:"missing"}}));}return x;
 };
 const readWorkStatuses=async(p:Program)=>{
  const rows=await loadWork(p);
  for(const w of rows.slice(0,20)){if(!alive.current)return rows;try{await readFeedback(p,w);}catch(e){if(e instanceof ReadError&&e.status===401)throw e;setFeedbackReads(old=>({...old,[w.fact_id]:{status:e instanceof ReadError&&e.status===403?"denied":"unavailable"}}));}}
  return rows;
 };
 const captureReportBasis=async(p:Program,w:SoilWork,d:SoilDoc)=>{
  if(p.payload.revision?.previous_fact_id!==w.draft.program_fact_id)throw Error("请先从该工作对应计划保存直接后继版本");
  if(await readFeedback(p,w))throw Error("该工作已有经理反馈，请查看已保存记录，不重复关联");
  if(!d.current_context_eligible||!d.latest_revision)throw Error("请选择当前有效的确认报告");
  const selection:ReportRef={document_id:d.document_id,revision:d.revision,candidate_sha256:d.candidate_sha256};
  setBasis(null);setBasisState("saving");
  try{const x=await call<Basis>("POST","/decision-bases",{program_id:p.payload.program_id,program_fact_id:p.fact_id,request_id:crypto.randomUUID(),soil_report:selection});verifyBasis(p,x);
   const saved=await call<Basis>("GET","/decision-bases/"+part(x.fact_id));verifyBasis(p,saved);
   if(saved.fact_id!==x.fact_id||!saved.basis.manager_soil_report||reportKey(saved.basis.manager_soil_report)!==reportKey(selection)||saved.basis.manager_soil_report.authority_ceiling!=="MANAGER_CONFIRMED_REPORT_ASSERTION_ONLY"||saved.basis.status!=="PARTIAL")throw Error("报告尚未进入精确后继依据");
   if(alive.current){setBasis(saved);setBasisState("saved");}
  }catch(e){if(alive.current)setBasisState(e instanceof ReadError&&e.unknownWrite?"unknown":"unavailable");throw e;}
 };
 const saveFeedback=async(p:Program,w:SoilWork,b:Basis)=>{
  verifyBasis(p,b);const d=b.basis.manager_soil_report;
  if(!d||d.authority_ceiling!=="MANAGER_CONFIRMED_REPORT_ASSERTION_ONLY"||p.payload.revision?.previous_fact_id!==w.draft.program_fact_id||!feedbackReason.trim())throw Error("请先确认报告依据及修订或维持理由");
  if(await readFeedback(p,w))return;
  if(!reportOptions.some(r=>reportKey(r)===reportKey(d)))throw Error("报告已不对应当前有效版本，请核对资料");
  const result=await call<SoilFeedback>("POST",workPath(p)+"/"+part(w.fact_id)+"/feedback",{document_id:d.document_id,revision:d.revision,candidate_sha256:d.candidate_sha256,successor_program_fact_id:p.fact_id,successor_basis_fact_id:b.fact_id,decision:feedbackDecision,reason:feedbackReason.trim()});
  const confirmed=await readFeedback(p,w);if(!confirmed||confirmed.fact_id!==result.fact_id||confirmed.feedback.successor_program_fact_id!==p.fact_id||confirmed.feedback.successor_basis_fact_id!==b.fact_id||reportKey(confirmed.feedback.report)!==reportKey(d)||confirmed.feedback.decision!==feedbackDecision)throw Error("反馈尚未取得精确回读");
 };
 // Do not advance a direct-successor work while its feedback remains open.
 const saveWaterPlan=async(p:Program,seasonal:number|null,daily:number|null)=>{
  if(unknown||p.payload.status!=="DRAFT"||basisState!=="saved"||!basis)throw Error("请先核对当前计划及依据");
  verifyBasis(p,basis);
  const latest=await call<Program>("GET","/programs/"+part(p.payload.program_id));
  if(latest.fact_id!==p.fact_id)throw Error("计划已变化，请重新读取当前版本");
  const previous=await call<Basis|null>("GET","/programs/"+part(p.payload.program_id)+"/versions/"+part(p.fact_id)+"/decision-bases");
  if(!previous||previous.fact_id!==basis.fact_id)throw Error("当前决策资料已变化，请重新核对");
  verifyBasis(p,previous);
  const works=await loadWork(p);
  if(works.length>20)throw Error("工作反馈清单超过本次核对范围，请先完成工作核对");
  for(const work of works){if(!await readFeedback(p,work))throw Error("请先完成已有资料工作的反馈，再修订用水计划");}
  const report=previous.basis.manager_soil_report;
  let selection:ReportRef|undefined;
  if(report){
   const fresh=await api.documents(field);
   if(fresh.field_id!==field||!fresh.documents.some(d=>d.latest_revision&&d.current_context_eligible&&reportKey(d)===reportKey(report)))throw Error("当前报告已不再有效，请先核对报告关联");
   selection={document_id:report.document_id,revision:report.revision,candidate_sha256:report.candidate_sha256};
  }
  if(seasonal===p.payload.targets.seasonal_irrigation_mm&&daily===p.payload.constraints.max_irrigation_mm_per_day)return;
  const data=editable({...formOf(p),irrigation:asText(seasonal),daily:asText(daily)});
  const next=await call<Program>("PUT","/programs/"+part(p.payload.program_id),{...data,expected_fact_id:p.fact_id});
  let saved:Program;try{saved=await call<Program>("GET","/programs/"+part(p.payload.program_id));}catch{throw new ReadError("用水计划已提交，回读未确认",0,true);}
  if(saved.fact_id!==next.fact_id||saved.payload.revision?.previous_fact_id!==p.fact_id||saved.payload.targets.seasonal_irrigation_mm!==seasonal||saved.payload.constraints.max_irrigation_mm_per_day!==daily||saved.payload.targets.yield_kg_per_ha!==p.payload.targets.yield_kg_per_ha||saved.payload.targets.planned_area_ha!==p.payload.targets.planned_area_ha){setUnknown(true);throw Error("用水计划已提交但回读不符，请核对当前版本，不重复提交");}
  accept(saved);await captureFor(saved,selection);await load();
 };
 const recoverBasis=async(p:Program)=>{
  if(await lookupBasis(p))return;
  const previousId=p.payload.revision?.previous_fact_id;
  if(!previousId){await captureFor(p);return;}
  const prior=await call<Program>("GET","/programs/"+part(p.payload.program_id)+"/versions/"+part(previousId));
  if(prior.fact_id!==previousId||prior.payload.program_id!==p.payload.program_id||prior.payload.field_id!==field||p.payload.field_id!==field||prior.payload.season_id!==p.payload.season_id)throw Error("上一计划版本不符");
  const oldBasis=await call<Basis|null>("GET","/programs/"+part(p.payload.program_id)+"/versions/"+part(previousId)+"/decision-bases");
  if(oldBasis)verifyBasis(prior,oldBasis);
  const r=oldBasis?.basis.manager_soil_report;
  if(r){const fresh=await api.documents(field);if(fresh.field_id!==field||!fresh.documents.some(d=>d.latest_revision&&d.current_context_eligible&&reportKey(d)===reportKey(r)))throw Error("上一版本报告已不是当前有效报告，请通过工作安排明确关联新报告");}
  await captureFor(p,r?{document_id:r.document_id,revision:r.revision,candidate_sha256:r.candidate_sha256}:undefined);
 };
 const startExistingSeason=(preferred="",destination:FieldPanel="plan")=>{setBindingIntent(null);setCustomCrop(false);setPlanSaveState("idle");setPlanSaveError("");setActiveIntake(false);setReportedStage("");setReportedSowingStart("");setReportedSowingEnd("");resetWork();setEditing(false);setSelectedReview(null);setNewSeason(false);setChosenCrop("");setSeasonId("");setSelectionReason("");setCurrent(null);setBasis(null);setHistory(null);setHistoryBasis(null);setBasisState("idle");setForm({...empty(),season:preferred});showPanel(destination);setPlanOpen(true);};
 // A multi-use crop or a seed label alone cannot determine harvest intent.
 const basisForCrop=(code:string,productCode?:string):YieldBasis|null=>{const products=cropDescriptor(code)?.products??[];const product=productCode?products.find(p=>p.product_type===productCode):products.length===1?products[0]:undefined;return product?{product_type:product.product_type,moisture_pct:null,semantics:"MANAGER_DECLARED_PRODUCTION_TARGET"}:null;};
 const startSingleCrop=(crop:string,productCode?:string)=>{startExistingSeason();setNewSeason(true);setChosenCrop(crop);setCustomCrop(!crop);setSeasonId("season-"+crypto.randomUUID());setPeriodStart("");setPeriodEnd("");setForm({...empty(),yieldBasis:basisForCrop(crop,productCode)});};
 // One explicit product goal selects its scoped crop and commodity together.
 // No save, science qualification, dates or area is inferred from this choice.
 const directProductGoals=(d:CropSkillSnapshotV1,entry:"overview"|"plan")=>d.products.length>1?d.products.map(product=><button key={product.product_type} type="button" className="customerButton" disabled={busy||unknown||!!pending} onClick={()=>{if(confirmPlanChange())startSingleCrop(d.crop_code,product.product_type);}}>{entry==="overview"?"制定"+product.label+"生产计划":inputs?.additional_next_season_available?"制定下一季"+product.label+"生产计划":"已确定"+product.label+" · 新建计划季"}</button>):null;
 const startActiveIntake=()=>{startExistingSeason();setActiveIntake(true);setNewSeason(true);setChosenCrop(cropCatalog[0]?.crop_code??"");setCustomCrop(!cropCatalog.length);setSeasonId("season-"+crypto.randomUUID());setPeriodStart("");setPeriodEnd("");setForm(empty());};
 // Continue from retained target, not a new plan or a guessed date.
 const continueIntent=(intent:PendingProgramIntent)=>{
  const matching=draftSeasons.filter(x=>cropCode(x.crop)===cropCode(intent.payload.crop_code)&&x.start_date&&x.end_date);
  if(matching.length){startExistingSeason(matching.length===1?matching[0].season_id:"");setForm({...formOf(intent),season:matching.length===1?matching[0].season_id:""});}
  else{startSingleCrop(intent.payload.crop_code);setForm(formOf(intent));}
  setBindingIntent(intent);
 };


 const planNameSeason=inputs?.seasons.find(x=>x.season_id===form.season);
 const planNameCrop=chosenCrop||planNameSeason?.crop||"";
 const planNameStart=periodStart&&newSeason?periodStart:planNameSeason?.start_date;
 const suggestedPlanName=planNameCrop?((planNameStart?.slice(0,4)?planNameStart.slice(0,4)+"年 ":"")+cropName(planNameCrop)+(activeIntake?"在产计划":"生产计划")+" · "+land.name).slice(0,256):"";
 const effectivePlanName=form.name.trim()||(current?"":suggestedPlanName);
 const patch=(k:keyof Form,value:Form[keyof Form])=>setForm(v=>({...v,[k]:value}));
 const planSubmit=(label:string,fn:()=>Promise<void>,disabled=false)=><button className="customerButton" type="button" disabled={busy||disabled} onClick={()=>{setPlanSaveState("pending");setPlanSaveError("");void run(async()=>{try{await fn();if(alive.current)setPlanSaveState("saved");}catch(e){if(alive.current){setPlanSaveState("error");setPlanSaveError(e instanceof ReadError&&e.unknownWrite?"保存结果尚未确认，请读取已有计划，不要重复提交。":e instanceof Error?e.message:"保存失败");requestAnimationFrame(()=>{const root=planSaveRef.current;if(!root)return;const message=e instanceof Error?e.message:"";const label=message.includes("币种")?"预算币种（如 USD）":message.includes("面积")?"计划种植面积 ha":message.includes("含水率")?"计划计量含水率 %":message.includes("产量")?"目标产量 t/ha":"";const input=label?document.querySelector<HTMLElement>('[aria-label="'+label+'"]'):null;const details=input?.closest("details");if(details)details.open=true;(input??root).focus();});}throw e;}});}}>{planSaveState==="pending"&&busy?"正在保存…":label}</button>;
 const textInput=(label:string,k:keyof Form,type="text")=><label>{label}<input aria-label={label} type={type} value={String(form[k])} onChange={e=>patch(k,e.target.value)} disabled={busy}/></label>;
 const readLand=async()=>{
  const list=await api.lands();const matches=list.fields.filter(item=>item.field_id===field);
  if(matches.length!==1||!Number.isSafeInteger(matches[0].field_updated_ts_ms)||typeof matches[0].name!=="string"||matches[0].area_ha!==null&&!Number.isFinite(matches[0].area_ha))throw Error("当前授权田块档案不可核对");
  if(alive.current)onLandRead(matches[0]);return matches[0];
 };
 const beginLandEdit=async()=>{
  if(landUncertain||boundaryUncertain||unknown||!inputs||inputs.programs.length||contextLoading)throw Error("当前田块不开放档案编辑");
  const observed=await readLand();
  setDrawing(null);setBoundaryDraft(null);setLandNotice("");setLandDraft({name:observed.name,area:observed.area_ha==null?"":String(observed.area_ha),version:observed.field_updated_ts_ms});
 };
 const saveLandDetails=async()=>{
  const draft=landDraft;
  if(!draft||landUncertain||boundaryUncertain||unknown||!inputs||inputs.programs.length||contextLoading)throw Error("当前田块不开放档案编辑");
  const name=draft.name.trim(),area_ha=draft.area.trim()===""?null:Number(draft.area);
  if(!name||name.length>256||/[\x00-\x1f\x7f]/.test(name)||area_ha!==null&&(!Number.isFinite(area_ha)||area_ha<=0||area_ha>1000000))throw Error("请填写有效田块名称与登记面积，未知面积留空");
  const latest=await load();if(latest.programs.length){setLandDraft(null);throw Error("已有经营计划，请停止档案修改");}
  const observed=await readLand(),geo=await api.boundary(field);
  if(geo.field_id!==field||geo.field_updated_ts_ms!==observed.field_updated_ts_ms||observed.field_updated_ts_ms!==draft.version){setLandDraft(null);await refreshOverview();throw Error("田块版本变化，请重新读取后编辑");}
  if(observed.name===name&&observed.area_ha===area_ha){setLandDraft(null);setLandNotice("档案无变化，未提交更新。");return;}
  let committed=false;
  try{
   const receipt=await api.updateLandDetails(field,{name,area_ha,expected_updated_ts_ms:draft.version});committed=true;setLandDraft(null);
   const saved=await readLand(),boundaryRead=await api.boundary(field);
   if(receipt.field_id!==field||saved.field_updated_ts_ms!==receipt.updated_ts_ms||saved.name!==name||saved.area_ha!==area_ha||boundaryRead.field_id!==field||boundaryRead.field_updated_ts_ms!==receipt.updated_ts_ms||boundaryRead.geometry_updated_ts_ms!==geo.geometry_updated_ts_ms||JSON.stringify(boundaryRead.geometry)!==JSON.stringify(geo.geometry))throw Error("档案回读与保存回执不一致");
   await refreshOverview();if(alive.current)setLandNotice("田块名称及登记面积已保存并完成原生回读，边界未改变。");
  }catch(e){
   if(!committed&&e instanceof ManagerApiError&&!e.unknownWrite&&[400,403,409].includes(e.status)){setLandDraft(null);await refreshOverview();setLandNotice(e.status===403?"当前没有独立田块更新权限。":e.status===409?"档案版本冲突，请重新核对。":"档案未通过原生校验，请重新核对。");return;}
   setLandDraft(null);setLandUncertain(true);await refreshOverview();if(committed)throw Error("档案更新已获回执但回读未确认，请勿重复提交");throw e;
  }
 };
 const importBoundary=async(file:File)=>{
  setBoundaryDraft(null);setDrawing(null);setBoundaryNotice("");
  if(!boundary||contextLoading||unknown||boundaryUncertain||landUncertain||landDraft||!inputs||inputs.programs.length)throw Error("当前不能编辑边界");
  if(!/\.(geojson|json)$/i.test(file.name)||file.size===0||file.size>65536)throw Error("请选择不超过64 KiB的GeoJSON文件");
  const geometry=parseManagerBoundaryImportV1(await file.text());
  if(geometry.coordinates[0].length>501)throw Error("当前仅支持最多500个顶点的单环边界");
  if(alive.current)setBoundaryDraft({geometry,version:boundary.field_updated_ts_ms,filename:file.name});
 };
 const previewDrawing=async()=>{
  if(!drawing||!boundary||!boundary.geometry&&!firstMapReady||drawing.version!==boundary.field_updated_ts_ms||drawing.points.length<3||drawing.points.length>500)throw Error("请核对边界版本及至少三个顶点");
  const geometry=parsePolygon(JSON.stringify({type:"Polygon",coordinates:[[...drawing.points,drawing.points[0]]]}));
  setBoundaryDraft({geometry,version:drawing.version,filename:"地图绘制草案"});setDrawing(null);
 };
 const confirmBoundary=async()=>{
  const draft=boundaryDraft;
  if(!draft||!boundary||draft.version!==boundary.field_updated_ts_ms||contextLoading||unknown||boundaryUncertain||landUncertain||landDraft||!inputs||inputs.programs.length)throw Error("边界或计划状态已变化，请重新核对");
  setBoundaryNotice("");
  // Check the latest program read before a write; the server remains the authority.
  const latest=await load();if(latest.programs.length){setBoundaryDraft(null);throw Error("已有经营计划，请停止边界修改");}
  const observed=await api.boundary(field);if(observed.field_id!==field||observed.field_updated_ts_ms!==draft.version||observed.additional_boundary_access==="READ_ONLY"){setBoundaryDraft(null);await refreshOverview();throw Error("边界版本变化，请重新导入或绘制");}
  // A write receipt is not a successful readback. Keep phases separate.
  let committed=false;
  try{
   const result=await api.updateBoundary(field,draft.geometry,draft.version);committed=true;
   setBoundaryDraft(null);
   const read=await api.boundary(field);
   if(read.field_id!==field||read.field_updated_ts_ms!==result.updated_ts_ms||JSON.stringify(read.geometry?.coordinates)!==JSON.stringify(draft.geometry.coordinates)){setBoundaryUncertain(true);throw Error("已收到更新回执，但未取得精确边界回读；不要重复提交");}
   await refreshOverview();
   // The first boundary can make an independently authorized first plan available.
   if(additionalMode)try{await load();}catch{/* A plan read failure does not undo confirmed boundary readback. */}
   if(alive.current)setBoundaryNotice("边界已保存并完成原生回读。登记面积不随边界自动改写。");
  }catch(e){
   if(!committed&&e instanceof ManagerApiError&&e.status===403&&!e.unknownWrite){setBoundaryDraft(null);setBoundaryNotice("当前没有独立田块更新权限，边界未获更新授权。");return;}
   if(!committed&&e instanceof ManagerApiError&&e.status===409&&!e.unknownWrite){setBoundaryDraft(null);await refreshOverview();setBoundaryNotice("边界版本冲突，已重新读取，请核对后重新导入。");return;}
   if(!committed&&e instanceof ManagerApiError&&e.status===400&&!e.unknownWrite){setBoundaryNotice("边界未通过原生校验，请调整或重新导入；未获得保存回执。");return;}
   setBoundaryUncertain(true);setBoundaryDraft(null);await refreshOverview();if(committed)throw Error("边界更新已获回执，但回读未确认；请勿重复提交");throw e;
  }
 };
 const button=(label:string,fn:()=>Promise<void>,disabled=false)=><button className="customerButton" type="button" onClick={()=>void run(fn)} disabled={busy||disabled}>{label}</button>;
 const reconcilePending=async(x:Inputs)=>{
  // The current authorized test scope, not browser storage, decides whether recovery is available.
  if(x.w3_reference_available!==true)return;
  const p=readPending(field);if(!p)return;
  pendingRef.current=p;setPending(p);
  const found=x.programs.filter(v=>v.payload.season_id===p.seasonId);
  if(found.length===1&&cropCode(found[0].payload.crop_code)===p.crop&&x.seasons.some(v=>v.season_id===p.seasonId&&v.start_date===p.start&&v.end_date===p.end&&cropCode(v.crop)===p.crop)){
   await open(found[0].payload.program_id);if(alive.current){setPendingPlan(null);setRecoveryState("found");setUnknown(false);}return;
  }
  if(found.length||x.seasons.some(v=>v.season_id===p.seasonId)){setRecoveryState("conflict");return;}
  setRecoveryState("unconfirmed");
 };
 React.useEffect(()=>{void run(async()=>{const x=await load();await reconcilePending(x);});void refreshOverview();},[]);
 const formCrop=current?.payload.crop_code??(newSeason?chosenCrop:draftSeasons.find(x=>x.season_id===form.season)?.crop??"");
 const formProducts=current?.payload.crop_skill_snapshot?.products??cropDescriptor(formCrop)?.products??[];
 const selectableProducts=cropDescriptor(formCrop)?.products??[];
 const canSetDeclaredYieldBasis=!!(current?current.payload.status==="DRAFT"&&!current.payload.crop_selection&&!current.payload.targets?.yield_target_basis:!selectedReview)&&selectableProducts.length>0&&!form.yieldBasis;
 const productLabel=(code:string)=>formProducts.find(p=>p.product_type===code)?.label??productLabels[code]??code;
 const cropOptions=<>{cropCatalog.map(d=><option key={d.crop_code} value={d.crop_code}>{d.label}</option>)}<option value="__OTHER__">其他作物（基础管理）</option></>;
 const changeCrop=(code:string)=>{const custom=code==="__OTHER__";setCustomCrop(custom);setChosenCrop(custom?"":code);setForm(v=>({...v,yieldBasis:activeIntake?null:basisForCrop(custom?"":code)}));};
 const planDirty=current?JSON.stringify(form)!==JSON.stringify(formOf(current)):planOpen;
 const confirmPlanChange=()=>!intakeLock.current&&!resourceLock.current&&!passiveLock.current&&!operatingFormLock.current&&(!(hasPanelDraft()||planDirty||workReason.trim()||responsible.trim()||workStart||workEnd||workResource.trim()||(!workFeedback&&feedbackReason.trim()))||window.confirm("切换计划会放弃未保存的计划或工作内容。继续吗？"));
 const chooseWork=(next:string)=>{
  if(next===workId)return true;
  if(!workFeedback&&feedbackReason.trim()&&!window.confirm("切换工作会放弃未保存的反馈。继续吗？"))return false;
  setWorkId(next);setReportId("");setFeedbackReason("");setFeedbackDecision("REVISE");return true;
 };
 const hasRetainableDraft=()=>!!(planDirty||workReason.trim()||responsible.trim()||workStart||workEnd||workResource.trim()||(!workFeedback&&feedbackReason.trim())||!!landDraft||!!boundaryDraft||!!drawing||!!pending||showReview);
 const navigationBlocked=()=>!!(lock.current||intakeLock.current||resourceLock.current||passiveLock.current||operatingFormLock.current||busy);
 exitState.current=()=>({blocked:navigationBlocked(),retain:hasPanelDraft()||hasRetainableDraft(),program:current?.payload.program_id??null});
 navigationGuard.current=(discard)=>!navigationBlocked()&&(!(hasPanelDraft()||discard&&hasRetainableDraft())||window.confirm("切换田块或计划可能离开未保存的内容，是否继续？"));
 React.useLayoutEffect(()=>{onNavigationBusy(busy);return()=>onNavigationBusy(false);},[busy,onNavigationBusy]);
 const openedEntry=React.useRef<typeof entry|null>(null);
 React.useEffect(()=>{if(busy||unknown||!inputs||openedEntry.current===entry)return;const requested=entry.program??(entry.autoOpenUnique&&!current&&!planOpen?autoOpenManagerProgramV1(inputs,entry.panel):undefined);openedEntry.current=entry;if(!requested)return;if(!inputs.programs.some(p=>p.payload.program_id===requested)){setError("该计划已不在当前授权清单，请重新核对。");return;}void run(async()=>{await open(requested,entry.focus,entry.measureFact,entry.focus==="operating"?"operating":entry.panel);});},[entry,inputs,busy,unknown]);
 const restoreDraft=()=>{const p=pendingRef.current;if(!p||recoveryState!=="unconfirmed")return;startExistingSeason();setNewSeason(true);setChosenCrop(p.crop);setCustomCrop(!cropDescriptor(p.crop));setSeasonId(p.seasonId);setPeriodStart(p.start);setPeriodEnd(p.end);setForm(p.form);setRecoveryState("restored");setUnknown(false);};
 const activeDetail=reviewDetail?.id===viewReviewId?reviewDetail:null;
 const candidates=viewReview?.intent.crop_codes??[];
 const comparison=viewReview?.economics;
 const eReadout=viewReview?.economics_review;
 const comparisonReadout=eReadout?.semantics==="MANAGER_DECLARED_VARIABLE_COST_AND_CONTRIBUTION_ONLY"&&eReadout.action_authority===false&&eReadout.currency===comparison?.currency&&Array.isArray(eReadout.candidates)?eReadout:null;
 // Pre-season feasibility is a statement about missing evidence, not a water forecast or an execution grant.

 // Renew the existing read authority, never extend a received validity window.
 React.useEffect(()=>{
  if(!recorded)return;
  const deadline=(value:RetainedPublicContext)=>{const dates=[value.public_historical_crop,value.public_soil_reference,value.public_station_history,value.retained_s2_reference,value.historical_crop_comparison_example].filter(x=>!!x).map(x=>Date.parse(x!.valid_until));return dates.length?Math.min(...dates):NaN;};
  const end=deadline(recorded);
  const remaining=end-Date.now();
  if(!Number.isFinite(end)){
   // Authorized empty read: allow the visible monitoring page to discover newly
   // retained sources, without a provider call, plan write or clearing other drafts.
   if(recorded.public_historical_crop||recorded.public_soil_reference||recorded.public_station_history||recorded.retained_s2_reference||recorded.historical_crop_comparison_example){setRecorded(null);return;}
   if(!["overview","plan","monitor"].includes(panel)||!boundary?.geometry||boundary.field_id!==field||boundary.geometry_updated_ts_ms==null)return;
   const generation=readGeneration.current;let active=true,pending=false,timer:number|undefined;
   const current=()=>active&&alive.current&&generation===readGeneration.current;
   const read=async()=>{if(!current()||pending||document.visibilityState==="hidden")return;pending=true;
    try{const v=await api.recordedContext(field);if(current())setRecorded(v.field_id===field&&v.action_authority===false?v:null);}
    catch{if(current())setRecorded(null);}finally{pending=false;}
   };
   const schedule=()=>{if(timer!==undefined)window.clearTimeout(timer);if(current()&&document.visibilityState!=="hidden")timer=window.setTimeout(()=>void read(),60000);};
   const visible=()=>schedule();document.addEventListener("visibilitychange",visible);schedule();
   return()=>{active=false;if(timer!==undefined)window.clearTimeout(timer);document.removeEventListener("visibilitychange",visible);};
  }
  if(remaining<=0){setRecorded(null);return;}
  const generation=readGeneration.current;
  let active=true;
  const current=()=>active&&alive.current&&generation===readGeneration.current;
  const expire=window.setTimeout(()=>{if(current()){active=false;setRecorded(null);}},remaining);
  // Re-read retained context while the manager is looking at this field. A
  // completed catalogue check or a new covered scene can arrive before the
  // display grant is renewed; neither a page reload nor a provider call is needed.
  const visibleMonitor=["overview","plan","land","monitor"].includes(panel)&&!!boundary?.geometry&&boundary.field_id===field&&boundary.geometry_updated_ts_ms!=null&&document.visibilityState!=="hidden";
  const renewDelay=Math.max(0,remaining-Math.min(2000,remaining/2));
  // The endpoint can bind references to a short, rolling Manager authority.
  // Poll before that current window ends, not after a fixed minute, while
  // reserving time for a strict renewal if this read did not extend the grant.
  const refreshDelay=Math.min(60000,remaining-5000);
  const periodic=visibleMonitor&&refreshDelay>=5000&&refreshDelay<renewDelay;
  const read=window.setTimeout(()=>{
   if(!current()||Date.now()>=end||periodic&&document.visibilityState==="hidden")return;
   void api.recordedContext(field).then(value=>{
    if(!current()||Date.now()>=end)return;
    if(value.field_id!==field||value.action_authority!==false){setRecorded(null);return;}
    const nextEnd=deadline(value);
    const empty=!value.public_historical_crop&&!value.public_soil_reference&&!value.public_station_history&&!value.retained_s2_reference&&!value.historical_crop_comparison_example;
    // Periodic reads can replace or remove a reference within the same grant.
    // Near expiry, only a strictly later, server-proven grant can retain data.
    setRecorded(periodic&&empty||Number.isFinite(nextEnd)&&nextEnd>Date.now()&&(periodic||nextEnd>end)?value:null);
   },()=>{if(current())setRecorded(null);});
  },periodic?refreshDelay:renewDelay);
  // Re-establish the timers when visibility changes, so a tab hidden before its
  // poll resumes normal checks after it is shown without leaving it permanently idle.
  const visible=()=>{if(current()&&document.visibilityState!=="hidden"&&Date.now()<end)setRecorded({...recorded});};
  document.addEventListener("visibilitychange",visible);
  return()=>{active=false;window.clearTimeout(expire);window.clearTimeout(read);document.removeEventListener("visibilitychange",visible);};
 },[recorded,api,field,panel,boundary?.geometry_updated_ts_ms]);
 const eligible=docs?.filter(d=>d.current_context_eligible);
 const reportOptions=eligible?.filter(d=>d.latest_revision)??[];
 const workReports=selectedWork?reportOptions.filter(d=>!!d.uploaded_at&&Date.parse(d.uploaded_at)>Date.parse(selectedWork.created_at)):[];
 const selectedReport=workReports.find(d=>reportKey(d)===reportId);
 const successor=!!selectedWork&&current?.payload.revision?.previous_fact_id===selectedWork.draft.program_fact_id;
 const exactReportBasis=!!basis?.basis.manager_soil_report&&!!current&&basis.basis.program_fact_id===current.fact_id&&basis.basis.status==="PARTIAL"&&workReports.some(d=>reportKey(d)===reportKey(basis.basis.manager_soil_report!));
 const derived=boundary?.derived_boundary_area;
 const boundaryArea=derived&&derived.semantics==='BOUNDARY_DERIVED_ESTIMATE_ONLY'&&derived.geometry_updated_ts_ms===boundary?.geometry_updated_ts_ms&&Number.isFinite(derived.area_ha)&&derived.area_ha>0?derived:null;
 const publicCrop=recorded?.public_historical_crop?.spatial_binding==='EXACT_RECORDED_POLYGON'&&recorded.public_historical_crop.current_crop_authority===false&&!!boundaryArea&&recorded.public_historical_crop.geometry_sha256==='sha256:'+boundaryArea.geometry_sha256&&Date.parse(recorded.public_historical_crop.valid_until)>Date.now()?recorded.public_historical_crop:null;
 const publicSoil=(publicCrop||!!boundaryArea&&recorded?.public_soil_reference?.geometry_sha256===boundaryArea.geometry_sha256&&recorded.public_soil_reference.boundary_version===String(boundaryArea.geometry_updated_ts_ms))&&recorded?.public_soil_reference?.field_measurement===false&&recorded.public_soil_reference.spatial_support==='PUBLIC_REFERENCE_POINT_LOOKUP_NOT_PARCEL_COVERAGE'&&Date.parse(recorded.public_soil_reference.valid_until)>Date.now()?recorded.public_soil_reference:null;
 const satellite=checkedSatellite(field,boundary,recorded);
 const stationRef=recorded?.public_station_history;
 const stations=stationRef?.source==='KNMI_RETAINED_DAILY_STATION_HISTORY'&&stationRef.action_authority===false&&stationRef.future_weather_prediction===false&&stationRef.scientific_qualification==='NOT_ESTABLISHED'&&stationRef.spatial_transfer==='STATION_TO_FIELD_TRANSFER_NOT_ESTABLISHED'&&stationRef.geometry_sha256===boundaryArea?.geometry_sha256&&Date.parse(stationRef.valid_until)>Date.now()?stationRef:null;
 const example=recorded?.historical_crop_comparison_example;
 const historicalExample=example&&stations&&example.field_id===field&&example.geometry_sha256===boundaryArea?.geometry_sha256&&example.test_only===true&&example.field_estimate===false&&example.scientific_qualification==="NOT_ESTABLISHED"&&example.action_authority===false&&Date.parse(example.valid_until)>Date.now()&&Array.isArray(example.candidates)&&example.candidates.length>0&&new Set(example.candidates.map(c=>c.crop_code)).size===example.candidates.length?example:null;

 const nearestRecordedStation=stations?.stations.find(s=>s.station_id==='340');
 const precipitationMissingDays=nearestRecordedStation?.years.reduce((sum,y)=>sum+(y.missing_by_variable.RH??0),0);
 const resourceLimits='未取得田块可用水量、灌溉设施、农机及人员能力；不能确认资源可行性。'+(stations?'站点历史降水不能直接换算田块灌溉需求。':'');
 const currentDiagnosis=!!basis?.basis.manager_soil_report&&reportOptions.some(d=>reportKey(d)===reportKey(basis.basis.manager_soil_report!))?basis.basis.manager_soil_diagnosis:null;
 const candidateWorks=currentDiagnosis?.result.status==="REFERENCE_EVALUATED"?currentDiagnosis.result.candidate_work:[];
 const feedbackStatus=(w:SoilWork)=>{const r=feedbackReads[w.fact_id];return r?.status==="saved"?"已记录经理反馈 · 未证明现场执行":r?.status==="missing"?"尚无经理反馈":r?.status==="denied"?"反馈无读取权限":r?.status==="unavailable"?"反馈暂不可读取":"反馈尚未核对";};
 const candidateWorkFor=(w:SoilCandidate)=>workItems?.find(item=>item.draft.basis_fact_id===basis?.fact_id&&item.draft.reason.startsWith("样本 "+w.sample_id+"：补测缓冲 pH 或石灰需求"));
 const newCandidates=candidateWorks.filter(w=>!candidateWorkFor(w));
 const activeIntakeSeason=inputs?.seasons.find(s=>s.season_id===current?.payload.season_id);
 const openIntake=(kind:IntakeKind,photo=false)=>{if(busy||unknown||intakeLock.current||!setPanel("data"))return;setIntakeEntry(kind);setSeedPhotoEntry(photo&&kind==="seed");};
 const seasonInputSummary=current&&activeIntakeSeason?<SeasonInputSummary key={field+":"+activeIntakeSeason.season_id+":"+current.fact_id} field={field} season={activeIntakeSeason} program={current} transport={transport} onOpen={openIntake}/>:null;
 const pendingFeedback=workItems?.find(w=>feedbackReads[w.fact_id]?.status==="missing"&&!!current&&current.payload.revision?.previous_fact_id===w.draft.program_fact_id&&!!basis?.basis.manager_soil_report&&basis.basis.program_fact_id===current.fact_id&&reportOptions.some(d=>reportKey(d)===reportKey(basis.basis.manager_soil_report!)&&!!d.uploaded_at&&Date.parse(d.uploaded_at)>Date.parse(w.created_at)));
 const actionableReportWorks=workItems?.filter(w=>feedbackReads[w.fact_id]?.status==="missing"&&!!current&&(current.fact_id===w.draft.program_fact_id||current.payload.revision?.previous_fact_id===w.draft.program_fact_id)&&reportOptions.some(d=>!!d.uploaded_at&&Date.parse(d.uploaded_at)>Date.parse(w.created_at)))??[];
 const currentSeason=current&&inputs?.seasons.find(s=>s.season_id===current.payload.season_id);
 const currentProgramOpen=!!currentSeason&&["PLANNED","ACTIVE"].includes(currentSeason.status);
 const canEditCurrentProgram=canEditDraft&&currentProgramOpen&&current?.payload.status==="DRAFT";
 const managerDay=farmManagerLocalDay(new Date());
 const isOngoingSeason=(s:Season|null|undefined)=>s?.status==="ACTIVE"&&!!s.start_date&&!!s.end_date&&s.start_date<=managerDay&&managerDay<=s.end_date;
 const ongoingSeason=isOngoingSeason(currentSeason);
 const registeredOngoingSeasons=draftSeasons.filter(isOngoingSeason);
 // On an explicit existing-season action only, reuse the one current
 // complete retained season. A choice between seasons, unknown period or an
 // already bound plan is never replaced by a new inferred season.
 const soleUnboundActiveSeason=draftSeasons.length===1&&registeredOngoingSeasons.length===1&&inputs?.seasons.filter(s=>s.status==="ACTIVE"||s.status==="PLANNED").length===1&&!inputs.programs.some(p=>p.payload.season_id===registeredOngoingSeasons[0].season_id)?registeredOngoingSeasons[0].season_id:"";
 const activeSeasons=inputs?.seasons.filter(s=>s.status==="ACTIVE")??[];
 const eligibleSeasons=activeSeasons.length?activeSeasons:(inputs?.seasons.filter(s=>s.status==="PLANNED")??[]);
 const missingEligibleSeasons=eligibleSeasons.filter(s=>!inputs?.programs.some(p=>p.payload.season_id===s.season_id));
 const [focusDailyWork,setFocusDailyWork]=React.useState(false);
 const [operatingFocus,setOperatingFocus]=React.useState<string|null>(null);
 const [measureFocus,setMeasureFocus]=React.useState<{programFact:string;workFact:string}|null>(null);
 const measureArrived=React.useCallback((found:boolean)=>{setMeasureFocus(null);if(!found)setError("该工作记录当前不可读取，请在原计划核对记录及授权。");},[]);

 const operatingTarget=React.useRef<HTMLDivElement>(null);
 const openCurrentOperating=()=>{
  if(!current||busy||unknown||!setPanel("operating"))return;
  setOperatingFocus(current.fact_id);
 };
 React.useEffect(()=>{
  if(panel!=="operating"||!operatingFocus)return;
  if(operatingFocus===current?.fact_id){
   operatingTarget.current?.focus({preventScroll:true});
   operatingTarget.current?.scrollIntoView({block:"start"});
  }
  setOperatingFocus(null);
 },[panel,operatingFocus,current?.fact_id]);
 const [basisFocus,setBasisFocus]=React.useState<{fact:string;trace:boolean}|null>(null);
 const basisTrace=React.useRef<HTMLDetailsElement>(null);
 const basisTarget=React.useRef<HTMLElement>(null);
 const openCurrentBasis=(trace=false)=>{
  if(!current||busy||!setPanel("science"))return;
  setBasisFocus({fact:current.fact_id,trace});
 };
 React.useEffect(()=>{
  if(panel!=="science"||!basisFocus)return;
  if(basisFocus.fact===current?.fact_id){
   if(basisFocus.trace&&basisTrace.current){
    basisTrace.current.open=true;
    basisTrace.current.querySelector("summary")?.focus({preventScroll:true});
    basisTrace.current.scrollIntoView({block:"start"});
   }else{
    basisTarget.current?.focus({preventScroll:true});
    basisTarget.current?.scrollIntoView({block:"start"});
   }
  }
  setBasisFocus(null);
 },[panel,basisFocus,current?.fact_id]);
 const [reviewReturn,setReviewReturn]=React.useState<{programFact:string;workId:string}|null>(null);
 const [reviewFocus,setReviewFocus]=React.useState<{programFact:string;workId:string}|null>(null);
 const openFieldWorkForReview=(workId:string)=>{
  if(!current||!setPanel("work"))return;
  setReviewReturn({programFact:current.fact_id,workId});setFocusDailyWork(true);
 };
 const returnToReview=()=>{
  if(!reviewReturn||reviewReturn.programFact!==current?.fact_id||!setPanel("plan"))return;
  setReviewFocus(reviewReturn);setReviewReturn(null);
 };
 const reviewArrived=React.useCallback(()=>setReviewFocus(null),[]);

 React.useEffect(()=>{
  if(panel!=="work"||!focusDailyWork)return;
  const heading=document.getElementById("current-field-daily-work");
  heading?.focus({preventScroll:true});
  heading?.scrollIntoView({block:"start"});
  setFocusDailyWork(false);
 },[panel,focusDailyWork]);
 const nextStep=()=>selectManagerNextStepV1({boundaryKnown:!!boundary,boundarySaved:!!boundary?.geometry,hasPlan:!!current,trialPresent,closed:!!current&&!!currentSeason&&!currentProgramOpen,ongoing:!!ongoingSeason,basisSaved:basisState==="saved",pendingFeedback:!!pendingFeedback,actionableReport:actionableReportWorks.length>0,scienceCandidate:newCandidates.length>0,needsReport:candidateWorks.length>0&&!reportOptions.length,hasWork:!!workItems?.length,busy:contextLoading});
 const followNext=()=>{const next=nextStep();if("dailyWork" in next&&next.dailyWork){setFocusDailyWork(true);setPanel("work");return;}if(!current&&next.panel==="plan"){setPanel("plan");return;}if(next.panel==="work"){if(!workReason.trim()&&!workItems?.length)setWorkReason(reportOptions.length?"核对已确认土检报告及生产条件":"取得土壤检测报告，确认采样代表性及生产条件");const target=pendingFeedback??(actionableReportWorks.length===1?actionableReportWorks[0]:actionableReportWorks.length===0&&workItems?.length===1?workItems[0]:undefined);if(target){if(!chooseWork(target.fact_id))return;const matches=reportOptions.filter(d=>!!d.uploaded_at&&Date.parse(d.uploaded_at)>Date.parse(target.created_at));if(matches.length===1)setReportId(reportKey(matches[0]));}else if(!chooseWork(""))return;}setPanel(next.panel);};
 const openFeedbackHistory=async(p:Program,w:SoilWork)=>{
  setHistory(null);setHistoryBasis(null);const record=await readFeedback(p,w);if(!record)throw Error("该工作尚无已保存反馈");
  const f=record.feedback;
  const historical=await call<Program>("GET","/programs/"+part(p.payload.program_id)+"/versions/"+part(f.successor_program_fact_id));
  if(historical.fact_id!==f.successor_program_fact_id||historical.payload.program_id!==p.payload.program_id||historical.payload.field_id!==field||historical.payload.season_id!==p.payload.season_id||historical.payload.revision?.previous_fact_id!==w.draft.program_fact_id)throw Error("工作关联计划版本不符");
  const evidence=await call<Basis>("GET","/decision-bases/"+part(f.successor_basis_fact_id));verifyBasis(historical,evidence);
  if(evidence.fact_id!==f.successor_basis_fact_id||!evidence.basis.manager_soil_report||reportKey(evidence.basis.manager_soil_report)!==reportKey(f.report)||f.soil_diagnosis&&evidence.basis.manager_soil_diagnosis?.result_sha256!==f.soil_diagnosis.retained_result_sha256)throw Error("工作关联决策资料不符");
  if(alive.current){setHistory(historical);setHistoryBasis(evidence);setEditing(false);setPanel("plan");}
 };
 const journey=current&&<section aria-label="生产资料与决策进度"><h3>生产资料与决策进度</h3><p>同一生产计划的资料工作、报告、科学影响与经理修订记录。未核对不等于未完成；现场执行独立。</p>
 {workItems===null?<p>工作清单待核对。</p>:workItems.length===0?<p>尚无已保存资料工作。</p>:workItems.map(w=>{
  const record=feedbackReads[w.fact_id]?.value;const f=record?.feedback;
  const available=reportOptions.filter(d=>!!d.uploaded_at&&Date.parse(d.uploaded_at)>Date.parse(w.created_at));
  const report=f?docs?.find(d=>reportKey(d)===reportKey(f.report)):undefined;
  return <article className="r2WorkSummary" key={w.fact_id}><strong>{w.draft.reason}</strong><p>{feedbackStatus(w)}</p>
  <p>{f?"关联资料："+(report?.original_name??"已记录报告")+" · V"+f.report.revision+(docs===null?"（有效性待核对）":report?.current_context_eligible?"（当前有效）":"（历史或当前不可用）"):docs===null?"资料待核对":available.length?"有 "+available.length+" 份工作创建后上传的有效报告，尚未确认关联":"待取得工作创建后的有效报告"}</p>
  {f&&<><p>决策影响：{f.scientific_consumption==="TEST_ONLY_REFERENCE_EVALUATED"?"隔离参考诊断，候选 "+(f.soil_diagnosis?.candidate_work.length??0)+" 项":"科学消费尚未建立"}；经理选择{f.decision==="REVISE"?"修订":"维持"}，理由：{f.reason}</p>{button("查看关联计划与决策依据",()=>openFeedbackHistory(current,w))}</>}
  <button type="button" className="customerButton" disabled={busy} onClick={()=>{if(chooseWork(w.fact_id))setPanel("work");}}>进入此资料工作</button></article>;
 })}
 {button("刷新资料工作进度",()=>readWorkStatuses(current).then(()=>{}))}</section>;
 const captureO5=async(selection:O5Selection,selected?:ReportRef)=>{if(!current||busy||unknown)return;await run(async()=>{const p=current,old=basis;const report=old?.basis.manager_soil_report;const fresh=await readPlanReportDocuments(transport,field);if(!alive.current)return;setDocs(fresh);const currentReports=(fresh??[]).filter(d=>d.latest_revision&&d.current_context_eligible);const chosen=selected?currentPlanReport(currentReports,selected):currentPlanReport(currentReports,report);if(selected&&(!chosen||reportKey(chosen)!==reportKey(selected)))throw Error("选定报告已变化，请核对现有报告。");if(report&&!chosen)throw Error("原土壤报告已变化，请先核对当前确认报告。");if(!chosen&&currentReports.length>1)throw Error("已有多份确认报告，请先在科学评估选择本计划适用报告，不重复录入。");setBasisState("saving");try{const x=await call<Basis>("POST","/decision-bases",{program_id:p.payload.program_id,program_fact_id:p.fact_id,request_id:crypto.randomUUID(),production_evidence:selection,...(chosen?{soil_report:{document_id:chosen.document_id,revision:chosen.revision,candidate_sha256:chosen.candidate_sha256}}:{})});verifyBasis(p,x);const saved=await call<Basis>("GET","/decision-bases/"+part(x.fact_id));verifyBasis(p,saved);if(saved.fact_id!==x.fact_id)throw new ReadError("已回执但新依据未确认，请重新读取。",409,true);if(alive.current){setBasis(saved);setBasisState("saved");}try{await readWorkStatuses(p);}catch(e){if(!(e instanceof ReadError&&e.status===403))throw e;}}catch(e){if(alive.current)setBasisState("unavailable");throw e;}});};
 const saveO5Template=async(t:O5Template,schedule:O5Schedule)=>{if(!current||busy||unknown)return false;let confirmed=false;await run(async()=>{const p=current;const path="/programs/"+part(p.payload.program_id)+"/production-measures";const x=await call<{fact_id:string}>("POST",path,{request_id:crypto.randomUUID(),expected_program_fact_id:p.fact_id,basis_fact_id:t.binding.basis_fact_id,production_measure_template:t.measure.kind,...(t.planning_only?{planning_only:true}:{}),...(t.binding.science_candidate_id?{science_candidate_id:t.binding.science_candidate_id}:{}),reason:t.planning_only?"经理声明待评价工作安排，未形成科学建议":"经理确认服务器来源候选工作草案；科学评价与实际可执行性待建立",...schedule});try{const rows=await call<{fact_id:string;draft:{program_fact_id:string;basis_fact_id:string;production_measure:{kind:string};production_source_binding?:O5Binding;planning_only?:true;resource_anchor_field_id?:string;resource_source_fact_id?:string}}[]>("GET",path);if(!id(x.fact_id)||!rows.some(r=>r.fact_id===x.fact_id&&r.draft.program_fact_id===p.fact_id&&r.draft.basis_fact_id===t.binding.basis_fact_id&&r.draft.production_measure.kind===t.measure.kind&&r.draft.planning_only===t.planning_only&&sourceJson(r.draft.production_measure)===sourceJson(t.measure)&&exactO5Binding(r.draft.production_source_binding,t.binding)&&r.draft.resource_anchor_field_id===schedule.resource_anchor_field_id&&r.draft.resource_source_fact_id===schedule.resource_source_fact_id))throw Error("未取得匹配回执");confirmed=true;}catch(e){throw new ReadError("候选措施已回执但未确认，请刷新生产方案，不要重复提交。",e instanceof ReadError?e.status:409,true);}});return confirmed;};
 const saveO5DeclaredSowingRevision=async(w:O5Saved,schedule:O5Schedule)=>{
  if(!current||busy||unknown||w.measure.kind!=="SOWING"||w.source_binding||w.program_fact_id!==current.fact_id||w.basis_fact_id!==basis?.fact_id||!schedule.declared_work_window||!schedule.resource_anchor_field_id||!schedule.resource_source_fact_id||!w.resource_source_fact_id||schedule.resource_source_fact_id===w.resource_source_fact_id)return false;
  let confirmed=false;
  await run(async()=>{
   const path="/programs/"+part(current.payload.program_id)+"/production-measures";
   const x=await call<{fact_id:string}>("POST",path,{request_id:crypto.randomUUID(),expected_program_fact_id:current.fact_id,basis_fact_id:w.basis_fact_id,production_measure:w.measure,reason:"经理核对新库存后调整原声明播种工作日期；非科学建议或执行批准",...schedule});
   try{
    type Row={fact_id:string;draft:{program_fact_id:string;basis_fact_id:string;production_measure:O5Template["measure"];resource_source_fact_id?:string;resource_anchor_field_id?:string;declared_work_window?:O5Schedule["declared_work_window"];action_authority:false}};
    const rows=await call<Row[]>("GET",path);
    if(!id(x.fact_id)||x.fact_id===w.fact_id||!rows.some(r=>r.fact_id===x.fact_id&&r.draft.program_fact_id===w.program_fact_id&&r.draft.basis_fact_id===w.basis_fact_id&&sourceJson(r.draft.production_measure)===sourceJson(w.measure)&&sourceJson(r.draft.declared_work_window)===sourceJson(schedule.declared_work_window)&&r.draft.resource_source_fact_id===schedule.resource_source_fact_id&&r.draft.resource_anchor_field_id===schedule.resource_anchor_field_id&&r.draft.action_authority===false))throw Error("未取得匹配回执");
    confirmed=true;
   }catch(e){throw new ReadError("工作调整已回执但未确认，请刷新生产方案，不要重复提交。",e instanceof ReadError?e.status:409,true);}
  });
  return confirmed;
 };
 const saveO5DeclaredFertilizer=async(basisFact:string,measure:O5Template["measure"],schedule:O5Schedule)=>{
  if(!current||busy||unknown||basis?.fact_id!==basisFact||measure.kind!=="BASE_FERTILIZATION")return false;
  let confirmed=false;const p=current;
  await run(async()=>{const path="/programs/"+part(p.payload.program_id)+"/production-measures";
   const x=await call<{fact_id:string}>("POST",path,{request_id:crypto.randomUUID(),expected_program_fact_id:p.fact_id,basis_fact_id:basisFact,production_measure:measure,reason:"经理声明底肥工作，待适用科学评价",...schedule});
   try{const rows=await call<{fact_id:string;draft:{program_fact_id:string;basis_fact_id:string;production_measure:O5Template["measure"];declared_work_window:O5Schedule["declared_work_window"];resource_source_fact_id?:string;action_authority:false}}[]>("GET",path);
    if(!id(x.fact_id)||!rows.some(r=>r.fact_id===x.fact_id&&r.draft.program_fact_id===p.fact_id&&r.draft.basis_fact_id===basisFact&&sourceJson(r.draft.production_measure)===sourceJson(measure)&&sourceJson(r.draft.declared_work_window)===sourceJson(schedule.declared_work_window)&&r.draft.resource_source_fact_id===schedule.resource_source_fact_id&&r.draft.action_authority===false))throw Error("未取得匹配回执");confirmed=true;
   }catch(e){throw new ReadError("底肥工作已回执但未确认，请刷新生产方案，不要重复提交。",e instanceof ReadError?e.status:409,true);}
  });return confirmed;
 };
 const saveO5Candidate=async(candidate:O5ReferenceCandidate,basisFact:string)=>{if(!current||busy||unknown)return;await run(async()=>{const p=current;const x=await call<{fact_id:string}>("POST","/programs/"+part(p.payload.program_id)+"/soil-work",{request_id:crypto.randomUUID(),expected_program_fact_id:p.fact_id,basis_fact_id:basisFact,reference_candidate:candidate,reason:"经理确认科学参考候选：补充检测",responsible_party:null});const rows=await readWorkStatuses(p);if(!id(x.fact_id)||!rows.some(w=>w.fact_id===x.fact_id))throw new ReadError("候选检测工作未确认，请重新读取。",409,true);});};
 const saveO5Feedback=async(w:O5Saved,next:O5Saved,decision:"REVISE"|"MAINTAIN",reason:string,result:string)=>{if(!current||busy||unknown)return false;let confirmed=false;await run(async()=>{const path="/programs/"+part(current.payload.program_id)+"/production-measures/"+part(w.fact_id)+"/feedback";const x=await call<{fact_id:string}>("POST",path,{successor_work_fact_id:next.fact_id,decision,reason,manager_reported_result:result});try{const r=await call<{fact_id:string;feedback:Omit<O5Feedback,"fact_id">&{work_id:string;baseline_program_fact_id:string;baseline_basis_fact_id:string;action_authority:false;execution:string}}>("GET",path);if(!id(x.fact_id)||r.fact_id!==x.fact_id||r.feedback.work_id!==w.fact_id||
 r.feedback.baseline_program_fact_id!==w.program_fact_id||r.feedback.baseline_basis_fact_id!==w.basis_fact_id||
 r.feedback.successor_work_fact_id!==next.fact_id||r.feedback.successor_program_fact_id!==next.program_fact_id||r.feedback.successor_basis_fact_id!==next.basis_fact_id||
 (r.feedback.resource_anchor_field_id??null)!==next.resource_anchor_field_id||(r.feedback.resource_source_fact_id??null)!==next.resource_source_fact_id||
 r.feedback.reason!==reason||r.feedback.manager_reported_result!==result||r.feedback.action_authority!==false||r.feedback.execution!=="NOT_ESTABLISHED"||r.feedback.decision!==decision)throw Error("未取得匹配回执");confirmed=true;}catch(e){throw new ReadError("反馈已回执但未确认，请重新读取，不要重复提交。",e instanceof ReadError?e.status:409,true);}});return confirmed;};
 const [planWindows,setPlanWindows]=React.useState<PlanWindows|null>(null);
 const stageView=current&&<O5PlanView summaryOnly={panel==="planHome"} windowOnly={panel==="monitor"} productTrialPresent={trialPresent} ongoingSeason={ongoingSeason} measureNavigation={{fact:panel==="plan"&&measureFocus?.programFact===current.fact_id?measureFocus.workFact:"",onArrived:measureArrived}} reviewNavigation={{workId:panel==="plan"&&reviewFocus?.programFact===current.fact_id?reviewFocus.workId:"",onOpenFieldWork:openFieldWorkForReview,onArrived:reviewArrived}} onWindows={setPlanWindows} onSeasonClosed={async id=>(await load()).seasons.some(s=>s.season_id===id&&s.status==="CLOSED")} key={field+":"+current.fact_id} field={field} program={current} seasons={inputs?.seasons??[]} transport={transport} diagnosis={currentDiagnosis?.result.status==="REFERENCE_EVALUATED"?"隔离参考诊断："+currentDiagnosis.result.assessments.map(a=>"样本 "+a.sample_id+" pH "+a.value+" · "+(soilDiagnosisNames[a.diagnosis]??"结果待核对")).join("；")+"。非本田科学资格。":null} basisId={basis?.fact_id??null} disabled={busy||unknown} onCapture={captureO5} onTemplate={saveO5Template} onDeclaredSowingRevision={saveO5DeclaredSowingRevision} onDeclaredFertilizer={saveO5DeclaredFertilizer} onCandidate={saveO5Candidate} onFeedback={saveO5Feedback} landChoices={landChoices} priorReport={basis?.basis.manager_soil_report} dirty={o5Draft} onPanel={setPanel} onIntake={openIntake} onWork={fact=>{if(chooseWork(fact)){setPanel("work");if(current)void run(()=>readWorkStatuses(current).then(()=>{}));}}} feedback={fact=>{const w=workItems?.find(x=>x.fact_id===fact);return w?feedbackStatus(w):"反馈尚未核对";}}/>;
 const openCustomerPlan=(program:string,destination:FieldPanel="plan")=>{if(busy||unknown||!!pending)return;if(current?.payload.program_id===program){setPanel(destination);return;}if(!confirmPlanChange())return;void run(async()=>{await open(program,undefined,undefined,destination);});};
 const facts=[['边界面积（估算）',contextLoading?'读取中':valueText(boundaryArea?.area_ha,' ha')],['土地边界',contextLoading?'读取中':boundary?.geometry?'已有边界':boundary?'未登记':'暂不可读取'],['土壤资料',contextLoading?'读取中':eligible?reportOptions.length+' 份可用确认报告':'暂不可读取'],['历史作物',publicCrop?publicCrop.source_year+' · '+(publicCrop.crop_code===259?'青贮玉米':publicCrop.crop_label)+'（历史登记）':'未知'],['区域土壤背景',publicSoil?publicSoil.first_soil_name+'（地图参考）':'未知'],['气候与种植窗口',reviewLoading?'读取中':activeDetail?.climate?.status==='RECORDED'?'已有原生站点历史（非田块预测）':stations?'已有十年站点参考；种植窗口待评价':'待评价'],['可用水资源','未知'],['农机及人员','待确认'],['经营预算',form.cost.trim()&&form.currency?form.cost+' '+form.currency:'未设置']];
 return <ProductPageShell surface="customer" width="wide" className="gxFieldPageShell" ariaLabel="农场经理决策工作台" top={<ProductPageHeader className="gxFieldPageHeader" eyebrow="GEOX · 测试环境" title={land.name} nonclaim="仅经营规划，不批准或执行作业。"/>}>
 <div className="gxFieldWorkspace">
 <ManagerFieldNavigation panel={panel} disabled={busy||!!pending} onOpen={next=>{const requested=!current&&!planOpen&&inputs?autoOpenManagerProgramV1(inputs,next):undefined;if(requested)openCustomerPlan(requested,next);else setPanel(next);}}/>
 <div className="r2DecisionFlow" data-view={panel}>
 {panel==="overview"&&<section className="gxCard gxManagerStart" aria-label="现在可以做什么"><h2>{current?"继续当前生产计划":"开始管理这块田"}</h2>
 {current?<>{planSaveState==="saved"&&<p role="status">生产计划已保存。{trialPresent?" 查看自主运行状态及必要授权。":" 可继续核对科学需求和资源约束。"}</p>}{planSaveState==="error"&&<p role="alert">{planSaveError}</p>}<p><strong>{current.payload.name??cropName(current.payload.crop_code)+"生产计划"}</strong> · {current.payload.status==="DRAFT"?"草案":current.payload.status}</p><div className="gxActionRow"><ManagerNextStepV1 step={nextStep()} disabled={busy||unknown} onFollow={followNext}/><button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("plan")}>打开当前计划</button><button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("work")}>查看工作与反馈</button></div></>:inputs===null?<p role="status">正在读取已有生产计划，或暂不可读取。请先核对已有资料。</p>:inputs.programs.length>0?<><p>这块田已经有生产计划。请选择要继续管理的计划，不必重新创建。</p>{inputs.programs.map(p=><article key={p.payload.program_id} className="gxPlanChoice"><strong>{p.payload.name??cropName(p.payload.crop_code)+"生产计划"}</strong><span>{p.payload.status==="DRAFT"?"草案":p.payload.status} · {valueText(p.payload.targets.planned_area_ha," ha")}</span><button type="button" className="customerButton gxPrimaryAction" disabled={busy||unknown||!!pending} onClick={()=>openCustomerPlan(p.payload.program_id)}>继续此计划</button></article>)}</>:additionalMode?<><p>{canStartAdditionalSeason?(inputs.active_season_intake_available?"边界已保存，可制定首个计划，或登记正在生产的作物季后接续管理。":"边界已保存，可以建立首个作物季及生产计划草案。"):canEditDraft?"可为已经登记的未闭季保存计划草案；不授予边界、科学或库存写入。":"此田只有查看权限，可读取已保存的生产计划。"}</p>{canStartAdditionalSeason&&cropCatalog.map((d,i)=><React.Fragment key={d.crop_code}><button className={"customerButton"+(i===0?" gxPrimaryAction":"")} type="button" disabled={busy||unknown||!!pending} onClick={()=>{if(confirmPlanChange())startSingleCrop(d.crop_code);}}>制定{d.label}生产计划</button>{directProductGoals(d,"overview")}</React.Fragment>)}{canStartAdditionalSeason&&<button className="customerButton" type="button" disabled={busy||unknown||!!pending} onClick={()=>{if(confirmPlanChange())startSingleCrop("");}}>其他作物生产计划</button>}{inputs.active_season_intake_available&&<button className="customerButton" type="button" disabled={busy||unknown||!!pending} onClick={()=>{if(confirmPlanChange())startActiveIntake();}}>登记在产作物季</button>}{canEditDraft&&draftSeasons.length>0&&<button className="customerButton gxPrimaryAction" type="button" disabled={busy||unknown} onClick={()=>{if(confirmPlanChange())startExistingSeason(soleUnboundActiveSeason);}}>使用已登记作物季</button>}</>:boundary&&!boundary.geometry?<><p>先在地图上找到土地并登记边界，之后可核对天气、土地资料和生产计划。</p><button type="button" className="customerButton gxPrimaryAction" disabled={busy||contextLoading} onClick={()=>setPanel("land")}>登记田块边界</button></> :registeredOngoingSeasons.length>0?<><p>这块田已有在产作物季，尚无已保存的生产计划。使用原作物季，不必重新登记或安排播种。</p><button className="customerButton gxPrimaryAction" type="button" disabled={busy||unknown||!!pending} onClick={()=>{if(confirmPlanChange())startExistingSeason(registeredOngoingSeasons.length===1?registeredOngoingSeasons[0].season_id:"");}}>使用已登记的在产作物季</button></>:<><p>先选择作物、生产季日期。知道时可填写目标产量与面积，未知可以留空。系统保存同一季计划后核对可用的科学依据，再比较实际库存与资源，不需要先登记种子。</p><div className="gxActionRow">{cropCatalog.map((d,i)=><React.Fragment key={d.crop_code}><button type="button" className={"customerButton"+(i===0?" gxPrimaryAction":"")} disabled={busy||unknown||!!pending} onClick={()=>{if(planOpen){setPanel("plan");return;}if(confirmPlanChange())startSingleCrop(d.crop_code);}}>制定{d.label}生产计划</button>{directProductGoals(d,"overview")}</React.Fragment>)}<button type="button" className="customerButton" disabled={busy||unknown||!!pending} onClick={()=>{if(confirmPlanChange())startSingleCrop("");}}>其他作物生产计划</button>{inputs.active_season_intake_available&&<button className="customerButton" type="button" disabled={busy||unknown||!!pending} onClick={()=>{if(confirmPlanChange())startActiveIntake();}}>登记在产作物季</button>}{inputs.seasons.length>0&&<button type="button" className="customerButton" disabled={busy||unknown||!!pending} onClick={()=>{if(confirmPlanChange())startExistingSeason(soleUnboundActiveSeason);}}>使用已登记作物季</button>}<button type="button" className="customerButton" disabled={busy||unknown||!!pending} onClick={()=>{if(!confirmPlanChange())return;startExistingSeason("","compare");setPlanOpen(false);}}>比较作物方案</button></div><p className="gxHelp">选择作物与生产目标即可开始；无需先登记库存。尚无适用科学能力的作物也可建立计划、记录工作与经营，科学评价将如实显示未评价。</p><div className="gxActionRow"><button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("data")}>先整理生产资料</button></div></>}
 </section>}
 {<section className="gxPlanContext gxSharedPlanContext" aria-label="当前生产计划"><div className="gxPlanContextIdentity"><strong>{current?current.payload.name??cropName(current.payload.crop_code)+"生产计划":"尚未选择生产计划"}</strong>{currentSeason&&<span>{cropName(currentSeason.crop)} · {currentSeason.start_date??"日期未知"} — {currentSeason.end_date??"日期未知"}</span>}{currentSeason&&!currentProgramOpen&&<span>已结束的生产季 · 原计划只供回看；历史实绩和经营记录仍可按权限维护。</span>}{inputs&&<label>已有经营计划<select aria-label="已有经营计划" value={current?.payload.program_id??''} disabled={busy||unknown||!!pending} onChange={e=>{const v=e.target.value;if(!confirmPlanChange())return;if(v)void run(async()=>{await open(v,undefined,undefined,panel==="overview"?"plan":panel);});else{startExistingSeason("","overview");setPlanOpen(false);}}}><option value="">选择已有计划或新建</option>{inputs.programs.map(p=><option key={p.payload.program_id} value={p.payload.program_id}>{p.payload.name??cropName(p.payload.crop_code)} · {inputs.seasons.find(s=>s.season_id===p.payload.season_id)?.start_date??"日期未知"} · {({ACTIVE:"在产",PLANNED:"计划季",CLOSED:"已结束"} as Record<string,string>)[inputs.seasons.find(s=>s.season_id===p.payload.season_id)?.status??""]??"季状态未核对"} · {p.payload.status==="DRAFT"?"草案":p.payload.status}</option>)}</select></label>}</div>{!current&&!planOpen&&inputs&&eligibleSeasons.length>0&&(missingEligibleSeasons.length>0||eligibleSeasons.length>1)&&<section className="gxPlanSeasonChoice" aria-label={activeSeasons.length?"选择在产作物季":"选择计划作物季"}><p>{activeSeasons.length?(eligibleSeasons.length>1?"此田有多个登记在产季，请明确选择，不自动选用其他季节计划。":"当前登记的在产季尚无生产计划；不会自动打开其他季节的计划。"):(eligibleSeasons.length>1?"此田有多个计划季，请明确选择，不自动选用其他季节计划。":"下一个计划季尚无生产计划；不会自动打开已结束季的历史计划。")}</p>{missingEligibleSeasons.map(s=><article key={s.season_id}><span>{cropName(s.crop)} · {s.start_date??"日期未知"} — {s.end_date??"日期未知"}（{s.status==="ACTIVE"?"在产登记":"计划季"}，尚无计划）</span>{canEditDraft&&draftSeasons.some(x=>x.season_id===s.season_id)&&!(panel==="overview"&&!inputs.programs.length&&registeredOngoingSeasons.includes(s))&&<button type="button" className="customerButton" disabled={busy||unknown||!!pending} onClick={()=>{if(confirmPlanChange())startExistingSeason(s.season_id);}}>{s.status==="ACTIVE"?"为该在产季制定计划":"为该计划季制定计划"}</button>}</article>)}</section>}{current&&panel!=="planHome"&&panel!=="overview"&&<div className="gxActionRow"><button type="button" className="customerButton gxPrimaryAction" disabled={busy} onClick={()=>setPanel("planHome")}>自主运行概览</button>{panel!=="plan"&&<button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("plan")}>返回当前计划</button>}{panel!=="data"&&<button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("data")}>查看计划所需资料</button>}{panel!=="work"&&<button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("work")}>查看计划工作</button>}<button type="button" className="customerButton" disabled={busy} onClick={()=>openCurrentBasis(true)}>查看决策依据与技术追溯</button></div>}</section>}

 {current&&["planHome","plan","overview"].includes(panel)&&<button type="button" className="customerButton" disabled={busy||unknown} onClick={()=>openIntake("seed",true)}>拍照补充种子标签</button>}
 {current&&["planHome","plan","overview"].includes(panel)&&<AutonomousProductTrialPanel key={"trial-primary:"+current.fact_id} field={field} program={current} transport={transport} disabled={busy||unknown} hideNotAdmitted onTrialPresence={setTrialPresent}/>}
 {panel==="planHome"&&<ProductSectionCard title="生产方案概览">{current?<><div className="r2Metrics gxOverviewTargets"><div><span>计划种植面积</span><strong>{valueText(current.payload.targets.planned_area_ha," ha")}</strong></div><div><span>目标单产</span><strong>{valueText(current.payload.targets.yield_kg_per_ha==null?null:current.payload.targets.yield_kg_per_ha/1000," t/ha")}</strong></div><div><span>目标总产量（经理声明）</span><strong>{valueText(current.payload.targets.planned_area_ha==null||current.payload.targets.yield_kg_per_ha==null?null:current.payload.targets.planned_area_ha*current.payload.targets.yield_kg_per_ha/1000," t")}</strong></div></div><p>目标可实现性未完整建立；目标不是科学预测。先查看科学基准及实施条件。</p></>:<p>尚未选择生产计划；可以先选择已保存计划，或建立新计划草案，不用先登记库存。</p>}<button type="button" className="customerButton" disabled={busy||unknown} onClick={()=>setPanel("plan")}>{current?"查看或编辑原生产目标":"进入生产季计划"}</button>{current&&<button type="button" className="customerButton" disabled={busy} onClick={openCurrentOperating}>查看本季经营记录</button>}</ProductSectionCard>}
 {panel==="planHome"&&current&&<ProductSectionCard title="科学依据与实施条件">{trialPresent?<details><summary>展开两层生产决策（详细参考）</summary>{stageView}</details>:stageView}</ProductSectionCard>}
 {panel==="plan"&&current&&<section className="gxCard gxPlanActionHub" aria-label="当前计划下一步"><div><h2>继续当前计划</h2><p>{nextStep().description}</p></div><div className="gxActionRow"><button type="button" className="customerButton gxPrimaryAction" disabled={busy||unknown} onClick={followNext}>{nextStep().label==="核对当前生产资料"?"核对实际生产资料":nextStep().label}</button><button type="button" className="customerButton" disabled={busy||unknown} onClick={()=>{const target=document.getElementById("current-plan-saved-measures")??document.getElementById("current-plan-stage-start");target?.focus({preventScroll:true});target?.scrollIntoView({block:"start"});}}>查看已保存措施与反馈</button>{nextStep().label!=="核对当前生产资料"&&<button type="button" className="customerButton" disabled={busy||unknown} onClick={()=>setPanel("data")}>核对实际生产资料</button>}<button type="button" className="customerButton" disabled={busy||unknown} onClick={openCurrentOperating}>查看本季经营记录</button></div></section>}
 {panel==="overview"&&<div className="r2Metrics gxFacts">{facts.slice(0,4).map(([k,v])=><div key={k}><span>{k}</span><strong>{v}</strong></div>)}</div>}
 {panel==="overview"&&<ProductSectionCard title="田块监测"><section aria-label="田块监测摘要"><p>{boundary?.geometry?"已登记田块边界。":"尚未登记田块边界。"} {satellite?"已有留存卫星参考，详细日期和有效性请查看监测页。":"暂无可展示卫星参考，不能据此判断当前状况。"}</p><button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("monitor")}>查看天气、卫星和历史观测</button></section></ProductSectionCard>}
 {panel==="overview"&&<ProductSectionCard title="土地与资料"><section aria-label="田块日常资料"><p>历史作物：{publicCrop?publicCrop.source_year+" · "+publicCrop.crop_label+"（历史登记）":"未知"}；区域土壤：{publicSoil?publicSoil.first_soil_name+"（地图参考）":"未知"}。公共参考不代表当前种植或田块实测。</p><div className="gxActionRow"><button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("land")}>查看地图及土地档案</button><button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("data")}>核对及导入生产资料</button></div></section></ProductSectionCard>}
 {panel==="overview"&&<ProductSectionCard title="日常工作"><section aria-label="田块日常工作摘要"><PassiveFieldWorkView key={field} field={field} transport={transport} summary onOpen={()=>setPanel("work")}/>{inputs===null?<p>已有计划与工作暂未核对。</p>:inputs.programs.length===0?<p>尚无已保存生产计划的工作记录。独立日常工作入口以实际授权为准。</p>:inputs.programs.slice(0,3).map(p=><section key={p.fact_id}><h3>{p.payload.name??cropName(p.payload.crop_code)}</h3><FarmSavedWorkList land={land} program={p} transport={transport} onOpen={work=>void openCustomerPlan(p.payload.program_id,work?"work":"plan")}/></section>)}<button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("work")}>打开工作安排</button></section></ProductSectionCard>}
 <div className={panel==="overview"&&current?"gxLeftStack":"gxContents"}>
 {(panel==="plan"||panel==="compare"||panel==="overview"||!!pending)&&<ProductSectionCard title={current?current.payload.name??cropName(current.payload.crop_code)+"生产计划":"生产计划"}>
 {pending&&recoveryState!=="restored"&&<section aria-label="上次计划保存核对" className="r2Notice"><p>{recoveryState==="conflict"?"上次保存涉及的作物季已存在或计划不唯一，请核对已有计划，不可重复创建。":recoveryState==="unconfirmed"?"已读取当前田块计划；上次提交未找到对应计划。可恢复本次浏览器的测试草案并核对，系统不会自动再次提交。":"上次保存尚未取得完整回读。请重新读取已有计划，不要重复提交。"}</p>{recoveryState==="idle"&&button("核对上次保存结果",async()=>{const x=await load();await reconcilePending(x);})}{recoveryState==="unconfirmed"&&<button className="customerButton" type="button" disabled={busy} onClick={restoreDraft}>恢复上次草案</button>}</section>}
 {recoveryState==="found"&&<p role="status">已找到上次保存的计划，未重复创建。</p>}
 {inputs&&(panel==="plan"||panel==="compare")&&<div className="r2PlanPicker">
 {(canEditDraft&&(!additionalMode||canStartAdditionalSeason))&&cropCatalog.map(d=><React.Fragment key={d.crop_code}><button className="customerButton" type="button" disabled={busy||unknown||!!pending} onClick={()=>{if(confirmPlanChange())startSingleCrop(d.crop_code);}}>{inputs.additional_next_season_available?"制定下一季"+d.label+"生产计划":"已确定"+d.label+" · 新建计划季"}</button>{directProductGoals(d,"plan")}</React.Fragment>)}{(canEditDraft&&(!additionalMode||canStartAdditionalSeason))&&<button className="customerButton" type="button" disabled={busy||unknown||!!pending} onClick={()=>{if(confirmPlanChange())startSingleCrop("");}}>其他作物 · 新建计划季</button>}{inputs.active_season_intake_available&&<button className="customerButton" type="button" disabled={busy||unknown||!!pending} onClick={()=>{if(confirmPlanChange())startActiveIntake();}}>登记在产作物季</button>}{canEditDraft&&draftSeasons.length>0&&<button className="customerButton" type="button" disabled={busy||unknown||!!pending} onClick={()=>{if(confirmPlanChange())startExistingSeason(soleUnboundActiveSeason);}}>为已有作物季制定计划</button>}
 {!additionalMode&&canEditDraft&&<button className="customerButton" type="button" disabled={busy||unknown||!!pending} onClick={()=>{if(!confirmPlanChange())return;startExistingSeason("","compare");setPlanOpen(false);}}>需要比较作物</button>}{!canEditDraft&&<><p>当前计划只读，可查看资料和已有工作。</p>{button("重新核对计划权限",async()=>{await load();})}</>}</div>}
 {(!current&&(panel==="overview"||panel==="plan")&&(inputs?.pending_intents?.length??0)>0)&&<section aria-label="已保存待确定作物季的生产目标">
  {inputs?.pending_intents?.map(intent=><div key={intent.fact_id}><strong>{intent.payload.name}</strong><p>{cropName(intent.payload.crop_code)} · 目标单产 {valueText(intent.payload.targets.yield_kg_per_ha==null?null:intent.payload.targets.yield_kg_per_ha/1000," t/ha")} · 尚未确定经营周期；没有实际作物季、作业或执行授权。</p>{canEditDraft&&<button type="button" className="customerButton" disabled={busy||unknown||bindingIntent?.fact_id===intent.fact_id} onClick={()=>{if(confirmPlanChange())continueIntent(intent);}}>继续这份生产目标</button>}</div>)}
 </section>}
 {current?<>{(panel==="overview"||panel==="plan")&&<p>{current.payload.crop_skill_snapshot?<>已绑定作物能力：{current.payload.crop_skill_snapshot.label} · v{current.payload.crop_skill_snapshot.version}（原计划版本记录）。{!cropDescriptor(current.payload.crop_code)?"当前作物能力已停用；历史仍可追溯，基础管理可继续。":!cropDescriptor(current.payload.crop_code)?.thermal_method_id?"当前没有经过适用性验证的积温或生育阶段模型，尚未评价。":""}</>:!cropDescriptor(current.payload.crop_code)?"当前无适用作物能力；科学建议尚未评价，仍可开展基础生产管理。":null}</p>}{(panel==="overview"||panel==="plan"||panel==="science")&&(cropScienceReferencesChangedV1(cropDescriptor(current.payload.crop_code),current.payload.crop_skill_snapshot,current.payload.crop_code)||cropThermalReferencesChangedV1(cropDescriptor(current.payload.crop_code),current.payload.crop_skill_snapshot,current.payload.crop_code))&&<div role="status"><p>作物的科学方法已经更新。历史计划保留原来的依据；保存当前计划的新版本后再评价，无需重新建季。</p>{canEditCurrentProgram&&<button type="button" className="customerButton" disabled={busy||unknown} onClick={()=>{setEditing(true);setPanel("plan");}}>更新原计划依据</button>}</div>}{(panel==="overview"||panel==="plan")&&typeof inputs?.active_season_declarations?.[current.payload.season_id]==="string"&&<p>经理自报生育阶段：{inputs.active_season_declarations[current.payload.season_id]}。仅作交接记录，不是科学确认。</p>}{(panel==="overview"||panel==="plan")&&activeIntakeSeason?.status==="ACTIVE"&&inputs?.programs.some(p=>p.fact_id===current.fact_id)&&<ManagerSeasonThermalProgressV1 declared={inputs?.active_season_sowing_dates?.[current.payload.season_id]} context={inputs?.active_season_thermal_context?.[current.payload.season_id]}/>}{(panel==="overview"||panel==="plan")&&activeIntakeSeason?.status==="ACTIVE"&&current.payload.status==="DRAFT"&&inputs?.sowing_correction_available===true&&inputs.programs.some(p=>p.fact_id===current.fact_id)&&inputs.programs.filter(p=>p.payload.season_id===current.payload.season_id).length===1&&<ManagerSowingCorrectionV1 key={current.fact_id} declared={inputs.active_season_sowing_dates?.[current.payload.season_id]} disabled={busy||unknown||editing} save={(value,reason)=>void run(async()=>{const p=await call<Program>("PUT","/programs/"+part(current.payload.program_id),{...editable(formOf(current)),expected_fact_id:current.fact_id,manager_reported_sowing:value,revision_reason:reason});accept(p);await load();if(!additionalMode)await captureFor(p);await load();})}/> }{(panel==="overview"||panel==="plan")&&<section className="r2Metrics r2PlanSummary" aria-label="已保存生产目标"><div><span>计划种植面积</span><strong>{valueText(current.payload.targets.planned_area_ha," ha")}</strong></div><div><span>目标单产</span><strong>{valueText(current.payload.targets.yield_kg_per_ha==null?null:current.payload.targets.yield_kg_per_ha/1000," t/ha")}</strong></div><div><span>目标总产量</span><strong>{valueText(current.payload.targets.planned_area_ha!=null&&current.payload.targets.yield_kg_per_ha!=null?current.payload.targets.planned_area_ha*current.payload.targets.yield_kg_per_ha/1000:null," t")}</strong></div></section>}<p>{cropName(current.payload.crop_code)} · 品种代码 {current.payload.variety_code??"未录入"}（经理声明） · {inputs?.seasons.find(x=>x.season_id===current.payload.season_id)?.start_date??"日期待核对"} — {inputs?.seasons.find(x=>x.season_id===current.payload.season_id)?.end_date??"日期待核对"} · {current.payload.status==="DRAFT"?"计划草案":current.payload.status}；生产阶段需依据实际记录核对。目标可实现性尚未建立；已保存目标不是产量预测。</p>{panel==="plan"&&<><p>先核对已有适用科学措施，再比较实施资源。{!current.payload.variety_code?" 已确定品种后可补充种子资料。":""}{docs!==null&&reportOptions.length===0?" 暂无可用确认土检报告，有现成报告时直接提交。":""}</p><div className="gxActionRow"><button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("science")}>查看科学依据</button><button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("data")}>补充农业资料</button></div></>}<p>{basisState==='saved'?'已保存计划及当前版本的决策资料。科学或资源依据可能仍不完整。':basisState==='saving'||basisState==='checking'?'正在保存或核对决策资料…':basisState==='unknown'?'经营计划已保存，资料写入结果不确定。先核对原版本。':basisState==='missing'&&inputs?.basis_capture_available===false?'经营计划已保存；当前未获准新增决策时点，尚无已保存评价依据。基础管理可继续。':'经营计划已保存，决策资料尚未确认。'}</p></>:<p>{inputs===null?"计划尚未读回。":inputs.programs.length?"已有 "+inputs.programs.length+" 份计划，可继续管理。":"尚无已保存生产计划。"}{inputs&&!inputs.seasons.length?" 当前无已登记作物季。":""}</p>}{panel==="overview"&&!current&&<button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("data")}>查看生产资料</button>}
 </ProductSectionCard>}

 </div>

 {panel==="overview"&&current&&<ProductSectionCard title="生产条件与下一步">
 <><p>{ongoingSeason?"本季已登记在产。继续使用原计划和田间记录；登记状态不是科学确认。":currentSeason?.status==="CLOSED"?"本季已闭季。可回看原计划、工作和经营记录。":"按已保存的作物季核对生产条件。实际生育阶段未获科学确认。"}</p><button type="button" className="customerButton gxPrimaryAction" disabled={busy} onClick={()=>setPanel("plan")}>查看整季生产方案</button></>
 {current&&<button className="customerButton" type="button" disabled={busy} onClick={()=>setPanel("data")}>查看生产资料</button>}
 </ProductSectionCard>}


 {panel==="overview"&&inputs?.farm_setup_available===true&&<details><summary>隔离测试农场设置（按需展开）</summary><IndependentFarmSetupCard key={field} field={field} transport={transport} onChanged={()=>void load()}/></details>}
 {panel==="plan"&&current&&cropCode(current.payload.crop_code)==="CORN"&&inputs?.additional_sowing_available===true&&<AdditionalSowingConfirmation key={field+"-"+current.fact_id} field={field} program={current.payload.program_id} fact={current.fact_id} transport={transport}/>}
 {(panel==="plan"||panel==="compare")&&current&&cropCode(current.payload.crop_code)==="CORN"&&!additionalMode&&inputs?.farm_sowing_available===true&&<FarmSowingDecisionCard key={field+"-"+current.fact_id} field={field} program={current.payload.program_id} transport={transport}/>}

 {panel==="plan"&&current&&<ProductSectionCard title="当前方案所依据的资料"><section aria-label="当前方案所依据的资料"><p>同一田块、同一生产季。地图边界 {valueText(boundaryArea?.area_ha," ha")}（估算）；当前科学依据 {basisState==="saved"&&basis?"已保存":"待核对"}。</p><div className="gxActionRow"><button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("monitor")}>查看天气、卫星与历史观测</button><button type="button" className="customerButton" disabled={busy} onClick={()=>openCurrentBasis()}>查看或更新计划决策依据</button></div></section></ProductSectionCard>}
 {panel==="plan"&&current&&<ProductSectionCard title="生产计划 · 阶段与工作"><div id="current-plan-stage-start" tabIndex={-1}/>{seasonInputSummary}{stageView}{canEditCurrentProgram&&<button className="customerButton" type="button" disabled={busy||unknown} onClick={()=>setEditing(v=>!v)}>{editing?"收起生产目标编辑":"编辑生产目标"}</button>}</ProductSectionCard>}
 {panel==="operating"&&!current&&<ProductSectionCard title="季内经营"><p>请选择本田块已有的生产计划，再读取该季经营记录。</p></ProductSectionCard>}
 {panel==="operating"&&current&&<ProductSectionCard title="季内经营"><AutonomousProductTrialPanel key={"trial-results:"+current.fact_id} field={field} program={current} transport={transport} disabled={true} resultsOnly/><div ref={operatingTarget} tabIndex={-1} role="region" aria-label="当前计划季内经营入口"><SeasonOperatingPanel key={field+":"+current.fact_id+":"+(additionalMode??"normal")} field={field} plan={current} transport={transport} readOnly={!!additionalMode} dirty={operatingFormDraft} locked={operatingFormLock}/></div></ProductSectionCard>}
 {panel==="execution"&&<ProductSectionCard title="B-Line · 可信执行与证据"><p>只核对获准读取的原有作业和回执；经理声明、实际执行证据与授权分别保留。此入口不派发作业、不增加执行权限。</p>{!current&&<p>先选择同一田块已有生产计划，再核对其作业证据。</p>}{current&&<button type="button" className="customerButton" disabled={busy} onClick={()=>openCurrentBasis(true)}>查看原计划依据与技术追溯</button>}</ProductSectionCard>}
 {panel==="execution"&&current&&<ProductSectionCard title="生产计划 · 实际作业核对"><ManagerPlanExecutionEvidenceV1 key={field+":"+current.payload.program_id+":"+current.payload.season_id} field={field} program={current.payload.program_id} season={current.payload.season_id} transport={transport}/></ProductSectionCard>}
 {panel==="plan"&&current&&<ProductSectionCard title="版本与历史">  {current&&<><p>当前版本 · {current.occurred_at.slice(0,10)} · {cropName(current.payload.crop_code)} · {valueText(current.payload.targets.yield_kg_per_ha==null?null:current.payload.targets.yield_kg_per_ha/1000," 吨/公顷")}</p><details><summary>计划版本与历史</summary><p>当前版本：{current.fact_id}</p>{current.payload.targets?.yield_target_basis&&<p>已保存生产目标：{productLabels[current.payload.targets.yield_target_basis.product_type]} · {valueText(current.payload.targets.yield_kg_per_ha==null?null:current.payload.targets.yield_kg_per_ha/1000," t/ha")} · 含水率 {current.payload.targets.yield_target_basis.moisture_pct===null?"待确认":current.payload.targets.yield_target_basis.moisture_pct+"%"} · 经理声明</p>}<p>时间：{current.occurred_at}</p><p>编辑者：{current.payload.revision?.edited_by??"未知"}</p>{current.payload.revision?.reason&&<p>修订理由：{current.payload.revision.reason}</p>}{current.payload.crop_selection&&<p>作物选择问题：{current.payload.crop_selection.review_id} · {current.payload.crop_selection.selected_crop_code}（经理声明，仅追溯）</p>}{current.payload.crop_selection?.selection_reason&&<p>选择理由：{current.payload.crop_selection.selection_reason}</p>}{button("重新读取当前版本",()=>open(current.payload.program_id))}{current.payload.revision?.previous_fact_id&&button("回读上一版本",async()=>{const p=await call<Program>("GET","/programs/"+part(current.payload.program_id)+"/versions/"+part(current.payload.revision!.previous_fact_id!));if(p.fact_id!==current.payload.revision!.previous_fact_id)throw Error("历史版本不符");if(alive.current){setHistory(p);setHistoryBasis(null);}})}</details></>}
  {history&&<details open><summary>{history.fact_id===current?.payload.revision?.previous_fact_id?"上一版本":"工作关联版本"}（{history.occurred_at}）</summary>{history.payload.revision?.reason&&<p>该版本修订理由：{history.payload.revision.reason}</p>}<p>上一版本品种代码（经理声明）：{history.payload.variety_code??"未录入"}</p><p>历史目标：{valueText(history.payload.targets.planned_area_ha," ha")} · {valueText(history.payload.targets.yield_kg_per_ha==null?null:history.payload.targets.yield_kg_per_ha/1000," t/ha")}</p><details><summary>历史经营约束与精确字段</summary><pre>{JSON.stringify({variety_code:history.payload.variety_code??null,goals:history.payload.goal_profile,targets:history.payload.targets,budget:history.payload.budget,constraints:history.payload.constraints},null,2)}</pre></details>{button("查看上一版本决策资料",async()=>{setHistoryBasis(null);const x=await call<Basis|null>("GET","/programs/"+part(history.payload.program_id)+"/versions/"+part(history.fact_id)+"/decision-bases");if(x){verifyBasis(history,x);if(alive.current)setHistoryBasis(x);}else setError("该历史版本尚未保存决策资料。");})}{historyBasis&&<><p>历史决策时间：{historyBasis.basis.decision_time}</p><p>计划版本：{historyBasis.basis.program_fact_id}</p><p>缺失来源：{historyBasis.basis.missing_sources.join("、")}</p><details><summary>历史经理声明及目标（独立 Basis 元数据）</summary><p>计划面积：{valueText(historyBasis.basis.manager_program_snapshot?.payload.targets.planned_area_ha??null," ha")} · 目标单产：{valueText(historyBasis.basis.manager_program_snapshot?.payload.targets.yield_kg_per_ha==null?null:historyBasis.basis.manager_program_snapshot.payload.targets.yield_kg_per_ha/1000," t/ha")} · 声明总产量：{valueText(historyBasis.basis.manager_program_snapshot?.declared_target_total_kg==null?null:historyBasis.basis.manager_program_snapshot.declared_target_total_kg/1000," t")} · 含水率：{historyBasis.basis.manager_program_snapshot?.payload.targets.yield_target_basis?.moisture_pct==null?"待确认":historyBasis.basis.manager_program_snapshot.payload.targets.yield_target_basis.moisture_pct+"%"}</p><pre>{JSON.stringify(historyBasis.basis.manager_program_snapshot,null,2)}</pre></details><details><summary>历史 Canonical Context 投影（只读）</summary><pre>{JSON.stringify(historyBasis.snapshot.assertions,null,2)}</pre></details>{historyBasis.basis.manager_soil_diagnosis&&<SoilDiagnosisView diagnosis={historyBasis.basis.manager_soil_diagnosis}/>}</>}</details>}</ProductSectionCard>}
 {panel==="plan"&&canEditDraft&&planOpen&&(!current||editing&&canEditCurrentProgram)&&<> {selectedReview&&!current&&<ProductSectionCard title="确认选择">
  {selectedReview&&!current&&planOpen?<><p>已选：<strong>{cropName(chosenCrop)}</strong> · {selectedReview.intent.target_start_date} – {selectedReview.intent.target_end_date}</p><p>这是经理的计划选择，不是科学推荐或已种植事实。</p>{form.yieldBasis?<p>已选生产目标：{productLabel(form.yieldBasis.product_type)}，含水率 {form.yieldBasis.moisture_pct===null?"待确认":form.yieldBasis.moisture_pct+"%"}，{valueText(form.yieldTarget.trim()&&Number.isFinite(Number(form.yieldTarget))&&Number(form.yieldTarget)>0?Number(form.yieldTarget):null," t/ha")}；可实现性未建立。</p>:<p>本次未设置有商品口径的生产目标；沿用旧计划流程，目标仍待确认。</p>}<label>作物季安排<select aria-label="作物季安排" disabled={busy} value={newSeason?'new':form.season} onChange={e=>{setNewSeason(e.target.value==='new');patch('season',e.target.value==='new'?'':e.target.value);}}><option value="new">登记新计划作物季</option>{inputs?.seasons.filter(s=>matchesSeason(s,selectedReview,chosenCrop)).map(s=><option key={s.season_id} value={s.season_id}>使用已有{cropName(s.crop)}季 · {s.start_date} – {s.end_date}</option>)}</select></label><label>选择理由<textarea aria-label="选择理由" maxLength={1000} value={selectionReason} disabled={busy} onChange={e=>setSelectionReason(e.target.value)}/></label><button className="customerButton" type="button" disabled={busy} onClick={()=>{setSelectedReview(null);setPlanOpen(false);setNewSeason(false);setChosenCrop('');setSeasonId('');setSelectionReason('');setPanel('compare');}}>重新比较方案</button></>:null}
 </ProductSectionCard>}
 <ProductSectionCard title={current?"计划目标与修订":"新建生产计划"}>
  {inputs&&<>
  {planOpen&&<div className="r2PlanForm">
  {bindingIntent&&<div role="status"><p>继续已保存的目标：{bindingIntent.payload.name}。目标不需要重复录入。只有真实经营周期或合法已登记作物季才会使它进入正常计划。</p>
  <button type="button" className="customerButton" disabled={busy} onClick={()=>{setNewSeason(!newSeason);setActiveIntake(false);setPeriodStart("");setPeriodEnd("");setSeasonId(newSeason?"":"season-"+crypto.randomUUID());setChosenCrop(bindingIntent.payload.crop_code);setForm({...formOf(bindingIntent),season:""});}}>{newSeason?"使用已登记作物季":"登记真实经营周期"}</button>{inputs.active_season_intake_available===true&&!activeIntake&&<button type="button" className="customerButton" disabled={busy} onClick={()=>{setNewSeason(true);setActiveIntake(true);setPeriodStart("");setPeriodEnd("");setReportedStage("");setReportedSowingStart("");setReportedSowingEnd("");setSeasonId("season-"+crypto.randomUUID());setChosenCrop(bindingIntent.payload.crop_code);setForm(formOf(bindingIntent));}}>登记真实在产作物季</button>}</div>}
  <label>计划名称<input aria-label="计划名称" value={form.name||(!current?suggestedPlanName:"")} maxLength={256} onChange={e=>patch("name",e.target.value)} disabled={busy||!!current}/></label>{!current&&<p>系统根据当前田块、作物和季节建议名称，可直接采用或修改。</p>}
  {activeIntake&&newSeason&&!selectedReview&&!current&&<div className="r2FormGrid"><p>登记已经在生产的作物季，并为同一季保存一份原生生产计划。生育阶段仅作为经理交接记录。</p><label>在产作物<select aria-label="在产作物" value={customCrop?"__OTHER__":chosenCrop} onChange={e=>changeCrop(e.target.value)} disabled={busy||!!bindingIntent}>{cropOptions}</select></label>{customCrop&&<label>作物代码<input aria-label="作物代码" value={chosenCrop} maxLength={128} placeholder="例如 WHEAT" disabled={busy} onChange={e=>setChosenCrop(e.target.value.trim().toUpperCase())}/></label>}<label>实际作物季开始日期<input type="date" value={periodStart} disabled={busy} onChange={e=>setPeriodStart(e.target.value)}/></label><label>预计作物季结束日期<input type="date" value={periodEnd} disabled={busy} onChange={e=>setPeriodEnd(e.target.value)}/></label><div className="gxStageChoices"><span>当前看起来处于什么阶段？</span><div className="gxActionRow">{["出苗","营养生长","开花","结实或灌浆","接近成熟","暂不清楚"].map(stage=><button key={stage} type="button" className="customerButton" aria-pressed={reportedStage===stage} disabled={busy} onClick={()=>setReportedStage(stage)}>{stage}</button>)}</div><small>仅为经理交接声明，不是科学评价；不清楚可留空，无需确认。</small></div><label>经理自报生育阶段<input value={reportedStage} maxLength={80} disabled={busy} onChange={e=>setReportedStage(e.target.value)}/></label><label>实际播种日（不清楚可留空）<input aria-label="实际播种日" type="date" value={reportedSowingStart} disabled={busy} onChange={e=>{setReportedSowingStart(e.target.value);if(!e.target.value)setReportedSowingEnd("");}}/></label><label>若仅知道约略范围，补充最晚播种日<input aria-label="最晚播种日（选填）" type="date" value={reportedSowingEnd} disabled={busy||!reportedSowingStart} onChange={e=>setReportedSowingEnd(e.target.value)}/></label><p>作物季开始日不等于播种日。留空仍可保存；经理声明与科学估算分别展示。</p></div>}
  {newSeason&&!activeIntake&&!selectedReview&&!current&&<div className="r2FormGrid"><label>作物<select aria-label="计划作物" value={customCrop?"__OTHER__":chosenCrop} disabled={busy||!!bindingIntent} onChange={e=>changeCrop(e.target.value)}>{cropOptions}</select></label>{customCrop&&<label>作物代码<input aria-label="作物代码" value={chosenCrop} disabled={busy} maxLength={128} placeholder="例如 WHEAT" onChange={e=>setChosenCrop(e.target.value.trim().toUpperCase())}/></label>}{!cropDescriptor(chosenCrop)&&<p>无适用作物能力时仍可保存基础计划，科学建议尚未评价。</p>}<label>经营周期开始日期<input aria-label="计划开始日期" type="date" value={periodStart} disabled={busy} onChange={e=>setPeriodStart(e.target.value)}/></label><label>经营周期结束日期<input aria-label="计划结束日期" type="date" value={periodEnd} disabled={busy} onChange={e=>setPeriodEnd(e.target.value)}/></label></div>}{!newSeason&&!selectedReview&&<label>实际作物季<select aria-label="实际作物季" value={form.season} onChange={e=>{patch("season",e.target.value);if(!current)setForm(v=>({...v,yieldBasis:null}));}} disabled={busy||!!current||newSeason}><option value="">选择现有作物季</option>{(current?inputs.seasons:draftSeasons).filter(s=>!bindingIntent||cropCode(s.crop)===cropCode(bindingIntent.payload.crop_code)).map(s=><option key={s.season_id} value={s.season_id}>{cropName(s.crop||"作物未知")} · {s.start_date??"起始未知"} 至 {s.end_date??"结束未知"}</option>)}</select></label>}
  {!inputs.seasons.length&&<p>当前无已登记作物季。新季登记沿用现有独立权限，不以虚构候选代替单作物登记。</p>}
  {!current&&newSeason&&(!periodStart||!periodEnd)&&<p role="status">经营周期未确定时可保存生产目标，不登记作物季、也不安排作业。不要填写猜测日期；科学播种或收获时机由后续适用资料评价。</p>}
  {!current&&boundary&&!boundary.geometry&&<section className="r2Notice" aria-label="边界尚未登记"><p>当前尚无已登记边界。天气和空间资料需要边界；先保存正式计划可能限制以后改界。建议先登记范围，也可先做独立巡田。</p><button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("land")}>先登记田块边界</button><button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("work")}>先记录日常工作</button></section>}
  {!bindingIntent&&<><details data-manager-optional-plan-inputs open={!!current||!!selectedReview||!!form.area||!!form.yieldTarget||!!form.varietyCode}><summary>补充生产目标与品种（选填）</summary><h3>生产目标</h3>{newSeason&&!selectedReview&&!current&&<p>计划面积和目标单产可留空，先保存草案；未填写单产时不保存产量计量口径。</p>}{canSetDeclaredYieldBasis&&<label>收获商品<select aria-label="计划收获商品" value={form.yieldBasis?.product_type??""} disabled={busy} onChange={e=>{const value=e.target.value;setForm(v=>({...v,yieldBasis:selectableProducts.some(p=>p.product_type===value)?{product_type:value,moisture_pct:null,semantics:"MANAGER_DECLARED_PRODUCTION_TARGET"}:null}));}}><option value="">暂不设置产量计量口径</option>{selectableProducts.map(p=><option key={p.product_type} value={p.product_type}>{p.label}</option>)}</select></label>}{form.yieldBasis&&<div className="r2FormGrid">{!canSetDeclaredYieldBasis&&<label>收获商品<select aria-label="计划收获商品" value={form.yieldBasis.product_type} disabled={busy||!!selectedReview||!!current} onChange={e=>setForm(v=>({...v,yieldBasis:v.yieldBasis&&e.target.value?{...v.yieldBasis,product_type:e.target.value as HarvestProduct}:null}))}>{!current&&!selectedReview&&<option value="">暂不设置产量计量口径</option>}{(formProducts.length?formProducts:[{product_type:form.yieldBasis.product_type,label:productLabel(form.yieldBasis.product_type)}]).map(x=><option key={x.product_type} value={x.product_type}>{x.label}</option>)}</select></label>}<label>计量含水率 %（可暂未知）<input aria-label="计划计量含水率 %" type="number" min="0" max="99.99" step="any" disabled={busy} value={form.yieldBasis.moisture_pct??""} onChange={e=>setForm(v=>({...v,yieldBasis:v.yieldBasis?{...v.yieldBasis,moisture_pct:e.target.value===""?null:Number(e.target.value)}:null}))}/></label></div>}<label>计划种植面积 ha<input aria-label="计划种植面积 ha" type="number" min="0" step="any" value={form.area} disabled={busy} onChange={e=>setForm(v=>({...v,area:e.target.value,areaTouched:true}))}/></label>{boundaryArea&&boundaryArea.area_ha>0&&<button type="button" className="customerButton" disabled={busy} onClick={()=>setForm(v=>({...v,area:String(boundaryArea.area_ha),areaTouched:true}))}>采用地图估算面积 {valueText(boundaryArea.area_ha," ha")}</button>}<h3>品种资料（可选）</h3><label>种子标签品种代码<input aria-label="种子标签品种代码" maxLength={128} value={form.varietyCode} disabled={busy} onChange={e=>setForm(v=>({...v,varietyCode:e.target.value,varietyTouched:true}))}/></label><p>仅在需要核对品种适用性或播种参考时填写：从种子标签或正式目录抄录品种代码，系统用于匹配适用的品种、熟期及科学资料。未知可留空，不妨碍保存生产计划；种子标签、批次和正式来源可之后补充。仅凭代码不能生成科学资格。</p>{textInput("目标产量 t/ha","yieldTarget","number")}<p>目标总产量：{form.area.trim()&&form.yieldTarget.trim()&&Number(form.area)>0&&Number(form.yieldTarget)>0&&Number.isFinite(Number(form.area)*Number(form.yieldTarget))?valueText(Number(form.area)*Number(form.yieldTarget)," t"):"待确定"}（经理声明目标，非科学预测）</p>{form.yieldBasis?.moisture_pct===null&&<p>计量含水率待确认：仅草案目标，不进行同口径产量比较。</p>}</details><details><summary>作物目标与经营约束（可选）</summary>  <h3>经营优先级（选填）</h3><p>未选择表示尚未表达偏好，不会当作中等优先级。历史记录仅保留当时值，来源不明时可直接确认或清除。</p><div className="r2FormGrid">{keys.map(k=><label key={k}>{labels[k]}<select aria-label={labels[k]} value={form.priorities[k]} disabled={busy} onChange={e=>setForm(v=>({...v,priorities:{...v.priorities,[k]:e.target.value}}))}><option value="">未选择</option>{form.priorities[k]?.startsWith("legacy:")&&<option value={form.priorities[k]}>历史值：{priorityText[form.priorities[k].slice(7) as Priority]}（来源不明）</option>}<option value="low">低</option><option value="medium">中</option><option value="high">高</option></select></label>)}</div>
<p>经营偏好可全部留空，只有明确选择才表示经理偏好；不代表科学权重。</p><h3>预算及约束</h3>{form.yieldBasis&&<p>生产目标口径：{productLabel(form.yieldBasis.product_type)} · 含水率 {form.yieldBasis.moisture_pct===null?"待确认":form.yieldBasis.moisture_pct+"%"}（经理声明；修改产量沿用该口径）。</p>}<p>空值为未知；0 是明确的零值。优先级不是数值优化权重。</p>
  <div className="r2FormGrid"><label>预算币种<select aria-label="预算币种（如 USD）" value={form.currency} onChange={e=>patch("currency",e.target.value)} disabled={busy}><option value="">暂不设预算</option>{Array.from(new Set(["CNY","USD","EUR","GBP","JPY","AUD","CAD",...((Intl as any).supportedValuesOf?.("currency")??[]),...(form.currency&&/^[A-Z]{3}$/.test(form.currency)?[form.currency]:[])])).map(code=><option key={code} value={code}>{({CNY:"人民币",USD:"美元",EUR:"欧元",GBP:"英镑",JPY:"日元",AUD:"澳元",CAD:"加元"} as Record<string,string>)[code]??code} · {code}</option>)}</select></label><label>预算总上限<input aria-label="预算总上限" type="number" min="0" step="any" disabled={busy} value={form.cost} onChange={e=>setForm(v=>({...v,cost:e.target.value,currency:e.target.value&&!v.currency?"CNY":v.currency}))}/></label>{textInput("季节灌溉目标 mm","irrigation","number")}{textInput("每日灌溉上限 mm","daily","number")}{textInput("禁止农药类别（逗号分隔）","pesticides")}{textInput("禁止肥料类别（逗号分隔）","fertilizers")}{textInput("须人工审批动作（逗号分隔）","approval")}
  <label><input type="checkbox" checked={form.night} disabled={busy} onChange={e=>patch("night",e.target.checked)}/>允许夜间灌溉（声明约束，不代表执行授权）</label></div></details></>}
  {current&&<label>修订理由（选填）<textarea aria-label="修订理由" maxLength={1000} value={form.revisionReason} disabled={busy} onChange={e=>patch("revisionReason",e.target.value)}/></label>}
  {!current&&!bindingIntent&&newSeason&&!selectedReview&&(!periodStart||!periodEnd)&&planSubmit("先保存生产目标（日期待定）",async()=>{
    if(!id(chosenCrop)||!id(seasonId)||!effectivePlanName)throw Error("请选择作物及生产目标");
    const target=editable(!form.yieldTarget.trim()?{...form,yieldBasis:null}:form);
    const p=await call<PendingProgramIntent>("POST","/programs",{...target,intent_only:true,request_id:"intent-"+seasonId,crop_code:chosenCrop,name:effectivePlanName});
    if(p.source!=="manager/field-program-intent/v1"||p.payload.field_id!==field||p.payload.status!=="INTENT_ONLY"||"season_id" in p.payload||p.payload.action_authority!==false||p.payload.production_eligible!==false||p.payload.test_only!==true||!id(p.fact_id)||!id(p.payload.program_id))throw Error("目标保存结果尚未确认");
    const retained=await load();const retainedIntent=retained.pending_intents?.find(x=>x.fact_id===p.fact_id&&x.payload.program_id===p.payload.program_id);
    if(!retainedIntent)throw Error("已提交生产目标，缺少精确回读");
    // Keep this just-saved target open when no actual existing season can be
    // selected. Never infer dates, choose another season or submit a binding.
    const matchingSeason=retained.seasons.some(x=>(x.status==="PLANNED"||x.status==="ACTIVE")&&cropCode(x.crop)===cropCode(retainedIntent.payload.crop_code));
    if(!activeIntake&&retained.program_write_available!==false&&!matchingSeason){
     setForm(formOf(retainedIntent));setBindingIntent(retainedIntent);setPlanOpen(true);
    }else{setPlanOpen(false);setBindingIntent(null);}
  },unknown||contextLoading||!!pending||!chosenCrop||!effectivePlanName)}
  {!current?planSubmit("保存种植方案",async()=>{const s=newSeason?{season_id:seasonId,crop:chosenCrop}:draftSeasons.find(x=>x.season_id===form.season);if(!s?.crop||!id(s.crop)||!id(s.season_id)||!effectivePlanName||(selectedReview&&(!selectedReview.intent.crop_codes.some(c=>cropCode(c)===cropCode(s.crop))||!selectionReason.trim()||contextLoading||!reviews?.some(r=>r.review_id===selectedReview.review_id)))||(newSeason&&!selectedReview&&(!periodStart||!periodEnd||periodStart>periodEnd)))throw Error("请选择有效作物季及作物，并填写名称、日期或选择理由");if(activeIntake&&reportedSowingStart&&(reportedSowingStart<periodStart||reportedSowingStart>(reportedSowingEnd||reportedSowingStart)||(reportedSowingEnd||reportedSowingStart)>periodEnd))throw Error("请核对实际播种日或日期范围，应在本作物季内");if(bindingIntent){
 if(cropCode(s.crop)!==cropCode(bindingIntent.payload.crop_code))throw Error("请选择同一作物的真实作物季");
 const p=await call<Program>("PUT","/programs/"+part(bindingIntent.payload.program_id),{bind_intent:true,expected_fact_id:bindingIntent.fact_id,season_id:s.season_id,...(activeIntake?{active_season_intake:{start_date:periodStart,end_date:periodEnd,...(reportedStage.trim()?{manager_reported_stage:reportedStage.trim()}:{}),...(reportedSowingStart?{manager_reported_sowing:{earliest_date:reportedSowingStart,latest_date:reportedSowingEnd||reportedSowingStart}}:{})}}:newSeason?{create_planned_season:true,planned_season_period:{start_date:periodStart,end_date:periodEnd}}:{})});
 if(p.payload.program_id!==bindingIntent.payload.program_id||p.payload.status!=="DRAFT"||p.payload.season_id!==s.season_id||p.payload.intent_predecessor_fact_id!==bindingIntent.fact_id)throw Error("原目标绑定回执不符");
 accept(p);await load();if(!additionalMode)await captureFor(p);await load();return;
 }const withoutYieldTarget=newSeason&&!selectedReview&&!form.yieldTarget.trim();const edited=editable(withoutYieldTarget?{...form,yieldBasis:null}:form);const recoverable=inputs.w3_reference_available===true&&newSeason&&!activeIntake&&!selectedReview;const requestId=recoverable&&pendingRef.current?.seasonId===s.season_id?pendingRef.current.requestId:crypto.randomUUID();if(recoverable){setPendingPlan({crop:cropCode(s.crop),seasonId:s.season_id,requestId,start:periodStart,end:periodEnd,form:{...form,yieldBasis:withoutYieldTarget?null:form.yieldBasis,name:effectivePlanName}});setRecoveryState("idle");}const p=await call<Program>("POST","/programs",{...edited,request_id:requestId,season_id:s.season_id,crop_code:s.crop,name:effectivePlanName,...(selectedReview?{crop_review_id:selectedReview.review_id}:{}),...(activeIntake?{active_season_intake:{start_date:periodStart,end_date:periodEnd,...(reportedStage.trim()?{manager_reported_stage:reportedStage.trim()}:{}),...(reportedSowingStart?{manager_reported_sowing:{earliest_date:reportedSowingStart,latest_date:reportedSowingEnd||reportedSowingStart}}:{})}}:newSeason?{create_planned_season:true,...(!selectedReview?{planned_season_period:{start_date:periodStart,end_date:periodEnd}}:{})}:{}),...(selectedReview&&selectionReason.trim()?{selection_reason:selectionReason.trim(),...(form.yieldBasis?{business_objective:"ACHIEVE_PRODUCTION_TARGET"}:{})}: {})});setNewSeason(false);setActiveIntake(false);setSeasonId("");setChosenCrop("");accept(p);setEditing(false);setPanel("overview");if(!additionalMode)await captureFor(p);const confirmed=await load();if(recoverable&&confirmed.programs.some(v=>v.payload.program_id===p.payload.program_id&&v.fact_id===p.fact_id)){setPendingPlan(null);setRecoveryState("idle");}if(!additionalMode)try{await loadWork(p);}catch{/* Independent work read. */}},unknown||contextLoading||(!!pending&&recoveryState!=="restored")||(!inputs.seasons.length&&!newSeason)||(newSeason&&!selectedReview&&(!periodStart||!periodEnd||periodStart>periodEnd))||(!!selectedReview&&!selectionReason.trim())):planSubmit("保存新版本",async()=>{const p=await call<Program>("PUT","/programs/"+part(current.payload.program_id),{...editable(form),expected_fact_id:current.fact_id,...(form.revisionReason.trim()?{revision_reason:form.revisionReason.trim()}:{})});accept(p);if(!additionalMode){try{await recoverBasis(p);}catch(e){setBasis(null);setBasisState("unavailable");setError("经营计划已保存；决策资料未确认："+planErrorText(e));}}await load();},unknown||!canEditCurrentProgram)}<div tabIndex={-1} ref={planSaveRef}>{planSaveState==="pending"&&<p role="status">正在保存并核对服务端回执，请勿重复提交。</p>}{planSaveState==="saved"&&<p role="status">{bindingIntent?"生产目标已保存；经营周期待明确。":"生产计划已保存。"}</p>}{planSaveState==="error"&&<p role="alert">{planSaveError}</p>}</div>

  </div>}</>}
 </ProductSectionCard>
</>}
 {panel==="compare"&&<> <ProductSectionCard title="候选种植方案">
  {contextLoading?<p role="status">正在读取已有种植方案…</p>:reviews===null?<p>方案资料暂不可读取。</p>:reviews.length===0?<p>尚无已保存的候选方案，请先确定候选作物及目标周期。</p>:<label>比较周期<select aria-label="比较周期" value={viewReviewId} disabled={busy} onChange={e=>{setViewReviewId(e.target.value);setSelectedReview(null);setChosenCrop('');setNewSeason(false);setPlanOpen(false);setSelectionReason('');setCurrent(null);setHistory(null);setHistoryBasis(null);setBasis(null);setBasisState('idle');}}><option value="">选择已有方案</option>{reviews.map(r=><option key={r.review_id} value={r.review_id}>{r.intent.target_start_date} – {r.intent.target_end_date} · {r.intent.crop_codes.map(cropName).join(' / ')} · {r.created_at.slice(0,10)}</option>)}</select></label>}
  {viewReview&&<>
   <p>计划种植窗口：{viewReview.intent.target_start_date} – {viewReview.intent.target_end_date}</p>
   <div className="r2Candidates">{candidates.map(code=>{const e=comparison?.candidates.find(x=>x.crop_code===code),science=activeDetail?.scientific?.assessments.filter(x=>x.crop_code===code)??[];const external=historicalExample?.candidates.find(row=>row.crop_code===code)??null;const readout=comparisonReadout?.candidates.find(row=>row.crop_code===code);const declaredBreakEven=readout?.variable_cost_coverage_yield_t_ha??null,declaredBreakEvenPrice=readout?.variable_cost_coverage_price_per_t??null;const draft=targetOf(viewReview,code),products:HarvestProduct[]=cropDescriptor(code)?.products.map(p=>p.product_type)??[];return <article key={code} className="r2Candidate">
     <h3>{cropName(code)}</h3>{products.length>0&&<><p>经理生产目标（非科学预测）</p><label>收获商品<select aria-label={cropName(code)+" 收获商品"} value={draft.product} disabled={busy} onChange={ev=>updateTarget(viewReview,code,{product:ev.target.value as HarvestProduct|"",moisture:"",tonnes:""})}><option value="">请选择</option>{products.map(product=><option key={product} value={product}>{cropDescriptor(code)?.products.find(p=>p.product_type===product)?.label??productLabels[product]??product}</option>)}</select></label><label>目标含水率 %<input type="number" min="0" max="99.99" step="any" aria-label={cropName(code)+" 目标含水率 %"} disabled={busy} value={draft.moisture} onChange={ev=>updateTarget(viewReview,code,{moisture:ev.target.value})}/></label><label>候选目标产量 t/ha<input type="number" min="0" step="any" aria-label={cropName(code)+" 候选目标产量 t/ha"} disabled={busy} value={draft.tonnes} onChange={ev=>updateTarget(viewReview,code,{tonnes:ev.target.value})}/></label><p>计划种植面积尚未确认，目标总量待确定。登记面积和边界面积不自动作为计划面积。</p><p>目标可实现性：未建立。历史产量、经理目标与实际收获分别记录。</p>{external&&historicalExample&&<p>{external.yield_reference.text}<a href={external.yield_reference.source_url} target="_blank" rel="noreferrer">{external.yield_reference.source_label}</a>；{external.yield_reference.limitation}</p>}</>}{comparison&&<><p>预计贡献毛利（非净利润；后续经营参考）</p><small>{e?'经理声明 · '+({FRESH_MASS:'鲜重',DRY_MASS:'干重',MARKETABLE_PRODUCT_MASS:'可销售商品重量'}[e.product_basis]):'尚无经营估算'}</small><strong className="r2Money">{valueText(e?.estimated_contribution_margin_per_ha,comparison?' '+comparison.currency+'/ha':'')}</strong>{(declaredBreakEven!=null||declaredBreakEvenPrice!=null)&&comparison&&<small>按本次经理声明，仅覆盖可变成本：{declaredBreakEven!=null?valueText(declaredBreakEven,' t/ha')+' 销量':''}{declaredBreakEven!=null&&declaredBreakEvenPrice!=null?'；':''}{declaredBreakEvenPrice!=null?valueText(declaredBreakEvenPrice,' '+comparison.currency+'/t')+' 售价':''}。不含固定成本。</small>}</>}
     <dl><dt>科学适用性</dt><dd>{reviewLoading?'读取中':science.length?[...new Set(science.map(recordedScienceLabel))].join(' / ')+(activeDetail?.scientific?.provenance==='OWNER_NATIVE_HISTORICAL'?'（Owner 原生历史评价，非经理发起）':''):activeDetail?.scientific?.status==='OWNER_NATIVE_EVALUATIONS_RECORDED'?'Owner 原生评价已记录，当前结果展示未授权':activeDetail?.assessment?.status==='NATIVE_EXECUTION_ACCEPTED'?'原生评价处理中':activeDetail?.assessment?.status==='OUTCOME_RECONCILIATION_REQUIRED'?'评价结果待核对，不重复申请':activeDetail?.assessment&&['NATIVE_ASSESSMENTS_RECORDED','NATIVE_PER_CROP_EVALUATIONS_RECORDED'].includes(activeDetail.assessment.status)?'原生评价已记录，当前无可读取的授权结果':activeDetail?.assessment?.native_request_available===false?'当前问题尚未取得独立原生科学评价接入许可，仍可继续经营方案比较':activeDetail?.assessment?.status==='NATIVE_RETRIEVAL_RECORDED_CONTEXT_REQUIRED'?'已取得原生知识检索回执，尚未执行科学适用性评价':activeDetail?.assessment?.error_code==='ADR_FORMAL_PROVIDER_NOT_CONFIGURED'?'原生评价服务未接通':viewReview.intent.documents.length===0?'尚无原生评价结果；本次问题未选择已确认土壤报告':activeDetail?.assessment?.status==='NOT_REQUESTED'?'尚未申请原生评价':'尚无可读取的原生评价结果'}</dd>{comparison&&<><dt>预计商品产量</dt><dd>{valueText(e?.marketable_yield_t_per_ha?.value,' t/ha')}</dd><dt>销售价格</dt><dd>{valueText(e?.sale_price_per_t?.value,comparison?' '+comparison.currency+'/t':'')}{!e?.sale_price_per_t&&external&&<span>；外部历史：{external.low}–{external.high} {historicalExample?.currency}/t（{external.product}）</span>}</dd><dt>预计销售收入</dt><dd>{valueText(e?.estimated_revenue_per_ha,comparison?' '+comparison.currency+'/ha':'')}</dd><dt>可变生产成本</dt><dd>{valueText(e?.variable_cost_per_ha?.value,comparison?' '+comparison.currency+'/ha':'')}{!e?.variable_cost_per_ha&&external&&<span>；外部历史部分成本：{external.cost} {historicalExample?.currency}/ha（不含氮肥）</span>}</dd><dt>预算约束</dt><dd>{e?.variable_cost_per_ha!=null&&land.area_ha!=null&&form.cost.trim()&&comparison?.currency===form.currency.trim().toUpperCase()&&Number.isFinite(Number(form.cost))&&Number(form.cost)>=0?e.variable_cost_per_ha.value*land.area_ha>Number(form.cost)?'仅可变成本已超预算':'可变成本未超预算；总成本未知':'待核对'}</dd></>}<dt>用水需求、资源可行性</dt><dd>{resourceLimits}</dd><dt>主要风险</dt><dd>{science.some(x=>x.transport_status==='CONFLICT'&&!otherCropExcluded(x))?'已有科学冲突，须核对；':''}{viewReview.intent.documents.length===0?'本次问题无已确认土壤报告；':''}{comparison&&(!e||e.marketable_yield_t_per_ha==null||e.sale_price_per_t==null||e.variable_cost_per_ha==null)?'后续经营估算依据不完整；':''}水资源与作业能力尚未确认。{precipitationMissingDays!=null&&precipitationMissingDays>0?'KNMI 340站历史降水缺测 '+precipitationMissingDays+' 日；不能视为零降水。':''}{publicSoil?'BRO 为地图点参考，尚缺本田水力参数。':''}</dd></dl>
     <details><summary>来源与限制</summary>{e?<pre>{JSON.stringify(e,null,2)}</pre>:<p>尚无本田经营估算来源。</p>}{external&&historicalExample&&<p>外部历史价格敏感性（{historicalExample.region}，{historicalExample.period}）：按来源中的商品计价吨，覆盖表4部分成本所需销量约 {valueText(external.partial_cost_coverage_t_ha[0],'')}–{valueText(external.partial_cost_coverage_t_ha[1],'')} t/ha。未计氮肥等未核对成本，非完整盈亏平衡、非本田报价或预测。来源：Marraccini 等，{historicalExample.source_version}，<a href={historicalExample.source_url} target="_blank" rel="noreferrer">{historicalExample.source_label}</a>，<a href={historicalExample.license_url} target="_blank" rel="noreferrer">CC BY 4.0</a>（GEOX 中文摘录与除法换算；含水率/商品结算口径须确认后方可代入本田估算）。</p>}{(stations||publicCrop)&&code==='CORN'&&<section aria-label="荷兰玉米历史产量参考"><p>荷兰全国历史收获总产量（吨/公顷，非本田可销售产量）：青贮玉米 2024年 40.3、2025年 47.3（标准含水率65%）；籽粒玉米 2024年 11.2、2025年 11.4（标准含水率35%）。</p><p>来源：Statistics Netherlands (CBS)，StatLine 85636ENG，2026-10-30 版本，<a href="https://www.cbs.nl/en-gb/figures/detail/85636ENG" target="_blank" rel="noreferrer">原始统计</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>。GEOX 摘录并译为中文；不代表 CBS 认可本产品。两种商品口径不可混用；不自动代入收益计算。</p></section>}{(stations||publicCrop)&&code==='SOYBEAN'&&<section aria-label="荷兰大豆历史试验来源"><p><a href="https://eu-cap-network.ec.europa.eu/projects/practice-abstracts/variety-choice-soybean-netherlands_en" target="_blank" rel="noreferrer">EU CAP Network · 荷兰大豆品种试验（2017–2021 LEGVALUE项目）</a>。试验来源仅供核对，尚无可直接比较的本田商品产量或销售价格。</p></section>}{(stations||publicCrop)&&<p>经营数据来源入口：<a href="https://ec.europa.eu/eurostat/databrowser/view/apri_ap_crpouta/default/table" target="_blank" rel="noreferrer">Eurostat 历史农产品销售价格</a> · <a href="https://www.cbs.nl/nl-nl/cijfers/detail/86337NED" target="_blank" rel="noreferrer">CBS 农业投入价格</a>。未核实对应商品、田块实际报价和用量，尚不代入计算。</p>}{science.map(x=><div key={x.assessment_ref.logical_id}><p>{recordedScienceLabel(x)} · {x.runtime_use==='CONDITIONAL'?'条件适用':x.runtime_use==='BLOCKED'?'禁止使用':x.runtime_use} · {x.scientific_use_status}</p>{activeDetail?.scientific?.provenance==='OWNER_NATIVE_HISTORICAL'?<p>仅授权展示评价状态及校准要求，其他科学条件未展示。</p>:<p>缺失上下文：{x.missing_context_semantic_ids?.join('、')||'本记录未列出缺失语义，不代表农业资料齐备'}</p>}{activeDetail?.scientific?.provenance!=='OWNER_NATIVE_HISTORICAL'&&!!x.conditions?.length&&<p>已核评价条件：{x.conditions.map(c=>scienceConditionName(c.semantic_id)+' · '+scienceConditionLabel(c.semantic_id,c.status)).join('；')}</p>}{x.required_calibration_codes.length>0&&<p>当地校准要求：{x.required_calibration_codes.join('、')}</p>}{(x.unsupported_constraint_codes?.length??0)>0&&<p>未支持条件：{x.unsupported_constraint_codes?.join('、')}</p>}</div>)}</details>
     <button className="customerButton" type="button" disabled={busy||unknown||contextLoading||reviewLoading} onClick={()=>choose(viewReview,code)}>选择{cropName(code)}方案</button>
   </article>})}</div>
   <p className="r2Notice">不同商品重量不可直接按吨数排名。目标可实现性尚未建立；生产计划无需销售价格。{comparison&&<>当前不能确定净利润最高的作物。{comparison?.status==='DECLARED_ESTIMATES_ONLY'?'已有经理声明的贡献毛利情景，仍需总成本、风险与资源依据。':'缺少完整的产量、价格或成本依据。'}{comparisonReadout?.contribution_margin_difference_per_ha&&<>本次两方案声明贡献毛利差（{cropName(comparisonReadout.contribution_margin_difference_per_ha.first_crop_code)}减{cropName(comparisonReadout.contribution_margin_difference_per_ha.second_crop_code)}）：{valueText(comparisonReadout.contribution_margin_difference_per_ha.value,' '+comparison.currency+'/ha')}。仅在各自商品结算口径和成本范围一致、假设成立时有意义；不代表作物推荐。</>}科学评价不等于收益预测。</>}</p>
   {activeDetail?.assessment?.status==='NOT_REQUESTED'&&activeDetail.assessment.native_request_available===true&&activeDetail.assessment.native_request_scope==='A01_A07_RETRIEVAL_ONLY'&&<p role="status">当前许可仅支持原生知识检索，尚不允许科学适用性评价或生产建议。</p>}
   {activeDetail?.assessment?.status==='NOT_REQUESTED'&&activeDetail.assessment.native_request_available===true&&activeDetail.assessment.native_request_scope==='A01_A08_APPLICABILITY'&&<p role="status">本次科学评价仅比较适用条件，不自动推荐、计算投入量或执行作业；仍由经理选择生产方案。</p>}
   {button(activeDetail?.assessment?.native_request_scope==='A01_A07_RETRIEVAL_ONLY'?'申请原生知识检索':'申请科学评价',async()=>{const rid=viewReview.review_id;try{await api.assess(field,rid,activeDetail?.assessment?.bounded_async_max_execution_ms);}catch(e){if(e instanceof ManagerApiError){if(e.code==='ADR_FORMAL_PROVIDER_NOT_CONFIGURED'){setError('科学评价服务尚未接通，仍可继续经营方案比较。');}else if(e.code==='CUSTOMER_ADR_NATIVE_REVIEW_ADMISSION_REQUIRED'){setError('当前问题尚未取得独立原生科学评价接入许可，仍可继续经营方案比较。');}else{if(e.unknownWrite)setAssessmentUnknown(old=>[...old,rid]);setError(e.unknownWrite?'科学评价结果不确定，请核对已有记录；经营功能仍可使用。':'科学评价暂不可用：'+e.code);}if(e.status===401)clear();}else setError('科学评价暂不可用。');}finally{if(alive.current)await refreshOverview();}},contextLoading||reviewLoading||unknown||assessmentUnknown.includes(viewReview.review_id)||activeDetail?.scientific?.status==='OWNER_NATIVE_EVALUATIONS_RECORDED'||activeDetail?.assessment?.status!=='NOT_REQUESTED'||activeDetail?.assessment?.native_request_available===false)}
  </>}
  <button className="customerButton" type="button" disabled={busy||unknown} onClick={()=>setShowReview(v=>!v)}>{showReview?'收起资料与候选输入':'补充资料 / 新建候选比较'}</button>
  {showReview&&<div className="r2Support"><ManagerWorkspaceV1 key={field} sessionKey={field} language="zh" transport={transport} cropSelectionField={field} onReviewChanged={()=>void refreshOverview()} onCropReview={r=>{setViewReviewId(r.review_id);setShowReview(false);setSelectedReview(null);setPlanOpen(false);setCurrent(null);setHistory(null);setHistoryBasis(null);setBasis(null);setBasisState('idle');void refreshOverview();}}/></div>}
 </ProductSectionCard>
</>}
 {panel==="land"&&<ProductSectionCard title="田块档案"><section aria-label="田块档案"><h3>{land.name}</h3><div className="r2Metrics"><div><span>地图边界面积（估算）</span><strong>{contextLoading?"读取中":valueText(boundaryArea?.area_ha," ha")}</strong></div><div><span>当前计划种植面积</span><strong>{current?valueText(current.payload.targets.planned_area_ha," ha"):"尚未选择计划"}</strong></div></div><p>边界：{contextLoading?"读取中":boundary?.geometry?"已有登记边界":boundary?"待登记边界":contextRead.boundary}。请在地图上绘制田块范围，或导入已有测绘边界。系统自动估算面积；实际种植面积可在计划中按本季情况调整。</p>{button("重新读取田块档案",async()=>{await refreshOverview();await readLand();},contextLoading)}{canEditLandDetails&&inputs?.programs.length===0&&boundary&&!unknown&&!boundaryUncertain&&!landUncertain&&<section aria-label="维护田块基本信息"><h4>田块名称</h4>{!landDraft?button("编辑田块基本信息",beginLandEdit,contextLoading):<><label>田块名称<input aria-label="田块名称" value={landDraft.name} maxLength={256} disabled={busy} onChange={e=>setLandDraft(old=>old?{...old,name:e.target.value}:old)}/></label><details><summary>已有文档面积（可选）</summary><label>登记面积（ha，可留空）<input aria-label="登记面积（ha，可留空）" type="number" min="0.000001" max="1000000" step="any" disabled={busy} value={landDraft.area} onChange={e=>setLandDraft(old=>old?{...old,area:e.target.value}:old)}/></label><p>仅用于保留已有文件记录，不改变地图或计划面积。</p></details>{button("确认保存田块基本信息",saveLandDetails,contextLoading)}<button type="button" className="customerButton" disabled={busy} onClick={()=>setLandDraft(null)}>取消编辑基本信息</button></>}</section>}{landNotice&&<p role="status">{landNotice}</p>}{landUncertain&&<p role="alert">档案更新结果未确认，本会话不再提交田块修改，请核对原生记录。</p>}{canSaveBoundary&&boundary&&!boundary.geometry&&inputs?.programs.length===0&&!unknown&&!boundaryUncertain&&!landUncertain&&!landDraft&&<section aria-label="首次地图登记"><h4>在地图上登记田块边界</h4><button type="button" className="customerButton" disabled={busy} onClick={()=>document.getElementById("manager-boundary-import")?.scrollIntoView({behavior:"smooth",block:"start"})}>已有测绘文件？直接导入</button>{!drawing?<button type="button" className="customerButton gxPrimaryAction" disabled={busy||contextLoading} onClick={()=>{setBoundaryDraft(null);setBoundaryNotice("");setFirstMapReady(false);setDrawing({version:boundary.field_updated_ts_ms,points:[]});}}>打开地图并绘制边界</button>:<><FirstFieldMapV1 onImportBoundary={()=>document.getElementById("manager-boundary-import")?.scrollIntoView({behavior:"smooth",block:"start"})} points={drawing.points} disabled={busy||contextLoading||drawing.version!==boundary.field_updated_ts_ms} onReady={setFirstMapReady} onPoints={points=>setDrawing(old=>old?{...old,points}:old)}/><p role="status">已绘制 {drawing.points.length} 个顶点 · 边界估算 {valueText(estimateDrawnAreaHaV1(drawing.points)," ha")}（非测绘）</p><button type="button" className="customerButton" disabled={busy||drawing.points.length===0} onClick={()=>setDrawing(old=>old?{...old,points:old.points.slice(0,-1)}:old)}>撤销顶点</button><button type="button" className="customerButton" disabled={busy||!drawing.points.length} onClick={()=>setDrawing(old=>old?{...old,points:[]}:old)}>重新绘制</button>{button("完成绘制并预览",previewDrawing,!firstMapReady||drawing.points.length<3||estimateDrawnAreaHaV1(drawing.points)===null||drawing.version!==boundary.field_updated_ts_ms||contextLoading)}<button type="button" className="customerButton" disabled={busy} onClick={()=>{setDrawing(null);setFirstMapReady(false);}}>取消绘制</button></>}</section>}{boundary?.geometry&&<section aria-label="已登记边界预览"><h4>田块地图与原生边界</h4>{!drawing&&boundary.geometry_updated_ts_ms!==null&&<><ArchiveBoundaryMap field={field} boundary={boundary} transport={transport} visible={visible&&!contextLoading}/>{!boundaryUncertain&&<p><a className="customerButton" href="#field-archive-monitor" onClick={e=>{e.preventDefault();setPanel("monitor");}}>查看本田最新留存卫星影像与天气</a></p>}</>} {(drawing||boundary.geometry_updated_ts_ms===null)&&<><p>原生边界轮廓（非地图底图或精确测绘）</p><FieldGisMap polygonGeoJson={boundary.geometry} heatGeoJson={null} markers={[]} trajectorySegments={[]} boundaryDrawing={drawing&&!busy&&!contextLoading&&drawing.version===boundary.field_updated_ts_ms&&inputs?.programs.length===0&&!unknown&&!boundaryUncertain&&!landUncertain&&!landDraft?{points:drawing.points,onPoint:point=>setDrawing(old=>old&&old.points.length<500&&!old.points.some(p=>p[0]===point[0]&&p[1]===point[1])?{...old,points:[...old.points,point]}:old)}:undefined}/></>}{canSaveBoundary&&inputs?.programs.length===0&&!unknown&&!boundaryUncertain&&!landUncertain&&!landDraft&&<><p>绘制仅在当前原生边界附近进行，不是卫星定位或测量。草案不写入，须另行确认。</p>{!drawing?<button type="button" className="customerButton" disabled={busy||contextLoading} onClick={()=>{setBoundaryDraft(null);setBoundaryNotice("");setDrawing({version:boundary.field_updated_ts_ms,points:[]});}}>绘制边界草案</button>:<><p role="status">已绘制 {drawing.points.length} 个顶点</p><button type="button" className="customerButton" disabled={busy||drawing.points.length===0} onClick={()=>setDrawing(old=>old?{...old,points:old.points.slice(0,-1)}:old)}>撤销顶点</button>{button("完成绘制并预览",previewDrawing,drawing.points.length<3||drawing.version!==boundary.field_updated_ts_ms)}<button type="button" className="customerButton" disabled={busy} onClick={()=>setDrawing(null)}>取消绘制</button></>}</>}</section>}
 {canSaveBoundary&&boundary&&inputs&&inputs.programs.length===0&&!boundaryUncertain&&!unknown&&!landUncertain&&!landDraft&&<section id="manager-boundary-import" aria-label="导入田块边界"><h4>导入边界文件（可选）</h4><p>仅支持WGS84单环Polygon或包含该Polygon的单个Feature。上传预览不会写入，确认后由服务端校验形状、更新权限及版本。</p><label>选择边界文件<input aria-label="选择边界文件" type="file" accept=".geojson,.json,application/geo+json,application/json" disabled={busy||contextLoading} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void run(()=>importBoundary(file));}}/></label>{boundaryDraft&&<><p>待确认：{boundaryDraft.filename} · {boundaryDraft.geometry.coordinates[0].length-1} 个顶点</p><p>边界面积预估：{valueText(estimateDrawnAreaHaV1(boundaryDraft.geometry.coordinates[0].slice(0,-1).map(p=>[p[0],p[1]]))," ha")}（最终以保存后的原生估算为准）</p><section aria-label="待确认边界预览"><FieldGisMap polygonGeoJson={boundaryDraft.geometry} heatGeoJson={null} markers={[]} trajectorySegments={[]}/></section>{button("确认保存边界",confirmBoundary,boundaryDraft.version!==boundary.field_updated_ts_ms||contextLoading)}<button type="button" className="customerButton" disabled={busy} onClick={()=>setBoundaryDraft(null)}>取消导入</button></>}</section>}
 {boundary?.additional_boundary_access==="READ_ONLY"&&<p>{boundary.geometry?"此田边界为只读；首次登记入口不能覆盖已有边界。":"当前不能登记首次边界。请核对田块的登记权限、既有边界及生产计划。"}</p>}{inputs&&inputs.programs.length>0&&<p>已有经营计划；本轮不开放可能使现有科学与计划依据失效的边界修改。</p>}{boundaryUncertain&&<p role="alert">边界提交或回读尚未确认，本会话不再提交边界更新；请核对服务端记录。</p>}{boundaryNotice&&<p role="status">{boundaryNotice}</p>}{boundaryArea&&<details><summary>边界来源与版本</summary><p>边界面积 {valueText(boundaryArea.area_m2," m²")} · 版本 {boundaryArea.geometry_updated_ts_ms}</p></details>}<FieldArchiveAreaEditor key={field} field={field} transport={transport} dirty={intakeDraft} locked={intakeLock} mode="survey"/></section></ProductSectionCard>}
 {panel==="monitor"&&current&&<AutonomousProductTrialPanel key={"trial-monitor:"+current.fact_id} field={field} program={current} transport={transport} disabled={true} monitorOnly onTrialPresence={setMonitorTrial} onOpenRun={()=>setPanel("planHome")}/>}
 {panel==="monitor"&&<ProductSectionCard title="田块监测"><section id="field-archive-monitor" aria-label="田块天气和卫星监测">{current&&stageView}<details open={!monitorTrial}><summary>{monitorTrial?"真实来源（本隔离试运行未配置）":"天气、卫星及土壤监测"}</summary><FieldWeatherReadView windows={current&&planWindows?.version===current.fact_id?planWindows:undefined} key={"weather:"+field+":"+(boundary?.geometry_updated_ts_ms??"unknown")} field={field} boundary={boundary} transport={transport}/>{!boundary?.geometry&&<button type="button" className="customerButton" disabled={busy||contextLoading} onClick={()=>setPanel("land")}>登记或核对田块边界</button>}<h3>最新留存卫星影像与植被变化</h3><p>下方是该田块实际留存的 Sentinel-2 观测，与位置参考底图不同；不需创建或保存生产计划。</p>{boundary?.geometry&&!boundaryUncertain&&satellite&&!contextLoading&&contextRead.reference==="已读取"?<SatelliteFieldReference key={field+":"+satellite.boundary_version+":"+satellite.receipt_sha256s.join(",")} data={satellite} geometry={boundary.geometry}/>:<p>Sentinel-2：{contextLoading?"读取中":contextRead.reference!=="已读取"?contextRead.reference:"尚无可展示的当前边界参考（来源、权限或边界待核对）"}。</p>}{button("重新核对监测资料",refreshOverview,contextLoading)}<ManagerMcftHistoryV1 key={"history:"+field+":"+(boundary?.geometry_updated_ts_ms??"unknown")} field={field} transport={transport}/></details></section></ProductSectionCard>}

 {panel==="monitor"&&current&&<ProductSectionCard title="当前计划引用的空间资料"><section aria-label="当前计划空间资料"><p>系统读取同一田块当前资料，不要求重复录入。当前参考与已保存决策依据分开；新观测不会自动改写历史计划、科学参数或已确认措施。</p><dl><dt>当前土地边界</dt><dd>{contextLoading?"读取中":boundary?.geometry?"已登记":"未取得"}</dd><dt>地区来源匹配</dt><dd>{boundaryArea&&recorded?.region_context?.geometry_sha256===boundaryArea.geometry_sha256&&recorded.region_context.boundary_version===String(boundaryArea.geometry_updated_ts_ms)&&Date.parse(recorded.region_context.valid_until)>Date.now()?recorded.region_context.country_code+"（区域服务候选，非当地科学适用性确认）":"待取得可用地区来源"}</dd><dt>边界面积（估算）</dt><dd>{valueText(boundaryArea?.area_ha," ha")}</dd><dt>计划种植面积</dt><dd>{valueText(current.payload.targets.planned_area_ha," ha")}{boundaryArea&&typeof current.payload.targets.planned_area_ha==="number"&&current.payload.targets.planned_area_ha>boundaryArea.area_ha?<p role="status">计划面积大于当前地图估算，请核对边界及实际可耕面积；不自动修改目标。</p>:null}</dd><dt>历史作物</dt><dd>{publicCrop?publicCrop.source_year+" · "+publicCrop.crop_label+"（公共历史登记）":"未取得当前边界适用参考"}</dd><dt>区域土壤</dt><dd>{publicSoil?publicSoil.first_soil_name+"（区域地图参考）":"未取得当前边界适用参考"}</dd><dt>确认土壤报告</dt><dd>{eligible?eligible.length+" 份可用资料":"尚未核对"}</dd><dt>卫星</dt><dd>{satellite?satelliteStatus(satellite.sync)+" · 最近有效影像："+([...satellite.rows].reverse().find(r=>r.status==="SCENE_REFERENCE_AVAILABLE")?.sensing_time_utc??"暂无"):"未取得当前边界参考"}</dd></dl>
 {boundaryArea&&<details><summary>当前边界版本与资料来源</summary><p>边界版本：{boundaryArea.geometry_updated_ts_ms} · 摘要：{boundaryArea.geometry_sha256}</p>{publicCrop&&<p>历史作物：<a href={publicCrop.source_url} target="_blank" rel="noreferrer">原始来源</a> · {publicCrop.source_sha256}</p>}{publicSoil&&<p>区域土壤：<a href={publicSoil.source_url} target="_blank" rel="noreferrer">原始来源</a> · {publicSoil.source_sha256}</p>}{satellite&&<p>Sentinel-2 边界版本：{satellite.boundary_version} · 最近完成检查：{satellite.sync?.last_checked_at??"未知"}</p>}</details>}
 
 <p>已保存依据：{basisState==="saved"&&basis?basis.basis.decision_time+" · "+basis.basis.program_fact_id:"尚未核对"}。当前天气及卫星参考不等于已捕获的科学决策依据。</p><div className="gxActionRow">{button("核对当前空间资料",refreshOverview,contextLoading)}<button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("data")}>查看生产资料及确认报告</button><button type="button" className="customerButton" disabled={busy} onClick={()=>openCurrentBasis()}>查看或更新计划决策依据</button></div></section></ProductSectionCard>}
 {panel==="plan"&&!current&&!planOpen&&<ProductSectionCard title="生产季与年度计划"><p>{inputs===null?"作物季与计划暂未核对。":inputs.seasons.length?"已读取作物季，可继续已有计划或新建计划。":"尚无已登记作物季。"}</p>{inputs?.seasons.map(s=><p key={s.season_id}>{cropName(s.crop)} · {s.start_date??"开始日期待确认"} — {s.end_date??"结束日期待确认"} · {s.status}</p>)}<p>品种正式档案与熟期选择尚待接入；无需补齐科学参数或预算才能建立草案。</p></ProductSectionCard>}
 {panel==="data"&&<><ProductSectionCard title="本季农业资料与科学评价"><section aria-label="本季农业资料与科学评价">
 <p>{current?<strong>{cropName(current.payload.crop_code)} · {current.payload.name??"当前生产计划"}</strong>:"选择一个已有生产计划后，将自动继承其作物与生产季。"}</p>
 {current&&<p>目标单产：{valueText(current.payload.targets.yield_kg_per_ha==null?null:current.payload.targets.yield_kg_per_ha/1000," t/ha")} · 品种：{current.payload.variety_code??"待补充"}</p>}
 <p>{currentDiagnosis?.result.status==="REFERENCE_EVALUATED"?"已有当前报告的参考诊断，可查看科学结果。":reportOptions.length?"已有可用确认报告，尚需核对当前计划评价。":docs===null?"土检报告暂不可读取。":"暂无可用确认报告，已有报告时可直接在下方提交。"}</p>
 {current&&<button type="button" className="customerButton gxPrimaryAction" disabled={busy} onClick={()=>setPanel("science")}>查看当前科学结果与措施依据</button>}
 <h3>已掌握的田块条件</h3>
 {boundaryArea&&<p>地图边界面积：{valueText(boundaryArea.area_ha," ha")}（估算）</p>}{publicCrop&&<p>历史作物：{publicCrop.source_year} · {publicCrop.crop_code===259?'青贮玉米':publicCrop.crop_label}（PDOK 最终登记，不是当前种植）。<a href={publicCrop.source_url} target="_blank" rel="noreferrer">原始来源</a></p>}{publicSoil&&<p>区域土壤：{publicSoil.first_soil_name} · {publicSoil.soil_code}（仅地图点查询，不是田块土检或实测参数）。<a href={publicSoil.source_url} target="_blank" rel="noreferrer">BRO 原始来源</a></p>}{stations&&<section aria-label="历史站点气候参考"><p>KNMI 2016–2025 十年站点资料（历史参考，非田块预测，空间迁移未建立，非 ADR 已记录评价依据）。<a href={stations.source_url} target="_blank" rel="noreferrer">原始来源</a></p>{stations.stations.map(st=><details key={st.station_id}><summary>{st.name} · {st.station_id} · {st.period.start} – {st.period.end}</summary><p>来源摘要：{st.source_sha256}</p><table><thead><tr><th>年份</th><th>日均温 °C</th><th>霜冻日（已观测）</th><th>降水下界 mm</th><th>降水缺测日</th></tr></thead><tbody>{st.years.map(y=><tr key={y.year}><td>{y.year}</td><td>{valueText(y.mean_daily_temperature_c,'')}</td><td>{y.expected_days===y.missing_by_variable.TN?'未知':y.observed_air_frost_days}</td><td>{valueText(y.observed_precipitation_lower_bound_mm,'')}</td><td>{y.missing_by_variable.RH}/{y.expected_days}</td></tr>)}</tbody></table></details>)}</section>}{eligible?.map(d=><p key={d.document_id+':'+d.revision}>{d.original_name} · {d.source_label} · {d.candidates.length} 项记录</p>)}{activeDetail?.climate?.stations.map(st=><p key={st.station_id}>{st.name} · {st.period.start} – {st.period.end}（站点资料，田块空间迁移未建立）</p>)}{!boundaryArea&&!publicCrop&&!publicSoil&&!stations&&<p>当前没有可显示的田块条件资料。</p>}
 {button("更新现有资料",refreshOverview,contextLoading)}
 </section></ProductSectionCard>
 <ProductSectionCard title="补充本季资料"><section aria-label="作物季档案与历史生产资料">
 {button("重新读取作物季档案",async()=>{if(!confirmPlanChange())return;setInputs(null);await load();})}
 <details><summary>查看已登记作物季与历史计划</summary><p>以下是经理保存的季节和生产目标，不代表实际收成；历史实收可在下方按原作物季补录。</p>{inputs===null?<p>作物季资料暂不可读取。</p>:inputs.seasons.length===0?<p>尚无已登记作物季。</p>:inputs.seasons.map(s=><article key={s.season_id} aria-label="已登记作物季"><strong>{cropName(s.crop)}</strong><p>{s.start_date??"开始日期待确认"} — {s.end_date??"结束日期待确认"} · {s.status}</p>{inputs.programs.filter(p=>p.payload.season_id===s.season_id).map(p=><section key={p.fact_id} aria-label="已保存季节生产目标"><h4>{p.payload.name??cropName(p.payload.crop_code)}</h4><p>计划面积 {valueText(p.payload.targets.planned_area_ha," ha")} · 目标单产 {valueText(p.payload.targets.yield_kg_per_ha==null?null:p.payload.targets.yield_kg_per_ha/1000," t/ha")} · 品种代码 {p.payload.variety_code??"未录入"}（经理声明）</p><button className="customerButton" type="button" disabled={busy||unknown||!!pending} onClick={()=>openCustomerPlan(p.payload.program_id)}>打开已保存计划</button></section>)}</article>)}</details></section>{inputs?<ProductionIntake key={field+":"+(current?.payload.season_id??"none")+":"+intakeEntry} initialKind={intakeEntry} initialSeedPhoto={seedPhotoEntry} field={field} fieldName={land.name} seasons={inputs.seasons} programs={inputs.programs} cropCatalog={cropCatalog} planSeason={current?.payload.season_id} transport={transport} dirty={intakeDraft} locked={intakeLock} onReturn={current?()=>setPanel("plan"):undefined}/>:<p>作物季资料暂不可读取。</p>}</ProductSectionCard>
 <details className="gxCard"><summary>高级：更正原计划已有的品种代码</summary><section aria-label="种子品种资料"><p>当前计划品种代码（经理声明）：{current?.payload.variety_code??"未录入"}</p><p>正常使用请在上方种子资料上传标签并核对一次，生产方案会读取同季标签事实，无须在这里重复录入。这里只保留对既有计划声明代码的明确更正。声明代码不是科学适用性证明。</p>{current&&<button type="button" className="customerButton" disabled={busy||unknown||!canEditCurrentProgram||varietyEdit} onClick={()=>{if(!confirmPlanChange())return;setForm(formOf(current));setVarietyEdit(true);}}>录入或修改品种代码</button>}{current&&varietyEdit&&canEditCurrentProgram&&<section aria-label="在当前计划中更正品种"><label>种子标签品种代码<input aria-label="当前计划品种" maxLength={128} value={form.varietyCode} disabled={busy||unknown} onChange={e=>setForm(v=>({...v,varietyCode:e.target.value,varietyTouched:true}))}/></label>{button("保存品种并更新计划依据",async()=>{if(!canEditCurrentProgram)throw Error("当前计划不可编辑");const old=current;const latest=await call<Program>("GET","/programs/"+part(old.payload.program_id));if(latest.fact_id!==old.fact_id)throw Error("计划版本已变化，请重新核对");const next=await call<Program>("PUT","/programs/"+part(old.payload.program_id),{...editable({...formOf(old),varietyCode:form.varietyCode,varietyTouched:true}),expected_fact_id:old.fact_id,revision_reason:"经理更正品种"});if(next.payload.program_id!==old.payload.program_id||next.payload.season_id!==old.payload.season_id)throw Error("计划回执范围不符");accept(next);if(!additionalMode)await captureFor(next);await load();},unknown||!canEditCurrentProgram||form.varietyCode.trim()===(current.payload.variety_code??""))}<button type="button" className="customerButton" disabled={busy} onClick={()=>{setForm(formOf(current));setVarietyEdit(false);}}>取消</button></section>}</section></details><ProductSectionCard title="土壤检测报告"><div id="adr-soil-report"/><p>{docs===null?"报告暂不可读取。":reportOptions.length?reportOptions.length+" 份当前可用确认报告。":"暂无可用确认报告。"} 上传已有土检报告或录入真实检测结果，确认后可用于本季科学评价。</p><section aria-label="生产计划报告引用"><h3>当前生产计划的报告引用</h3>{!current?<p>尚未选择生产计划；报告可独立登记和确认。</p>:basisState!=="saved"||!basis?<p>当前计划依据尚未核对。</p>:!basis.basis.manager_soil_report?<p>当前计划尚未关联确认报告；确认报告不自动改写计划。</p>:docs===null?<p>报告引用的当前有效性尚未核对。</p>:<><p>已保存依据引用：{docs.find(d=>reportKey(d)===reportKey(basis.basis.manager_soil_report!))?.original_name??"报告记录"} · 版本 {basis.basis.manager_soil_report.revision}</p><p>{reportOptions.some(d=>reportKey(d)===reportKey(basis.basis.manager_soil_report!))?"引用仍对应当前有效报告":"引用为历史或当前不可用报告；需核对后继依据"}</p></>}{current&&<button type="button" className="customerButton" disabled={busy||unknown} onClick={()=>setPanel("work")}>打开报告关联与计划修订</button>}</section><ManagerWorkspaceV1 key={field+"-soil"} sessionKey={field+"-soil"} language="zh" transport={transport} cropSelectionField={field} soilOnly soilDraft={soilDraft} onReviewChanged={()=>void refreshOverview()}/></ProductSectionCard>{!current&&<button className="customerButton" type="button" onClick={()=>setPanel("overview")}>返回生产计划</button>}</>}
 {panel==="resources"&&<><ProductSectionCard title="Asset Line · 生产资源"><p>先形成科学需求，再比较实际可用资源。未登记或未授权不代表零，不阻止建立生产计划草案。</p><FarmResourceRegister key={"field-resources:"+field} field={field} transport={transport} landChoices={landChoices} dirty={resourceDraft} locked={resourceLock}/><button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("devices")}>查看设备与供水设施</button></ProductSectionCard><ProductSectionCard title="资源约束">{seasonInputSummary}<section aria-label="资源约束"><p>实际可用水量、水权、供水许可、灌溉系统、人员、库存尚待核对；当前绑定设备档案可在农场资源资产入口独立授权读取，不代表实际可用性。</p><p>预算、每日灌溉上限、季节目标与投入品限制可在已保存生产计划的可选约束中编辑；声明不等于执行授权。</p>{current?<button className="customerButton" type="button" disabled={busy||unknown} onClick={()=>{setEditing(true);setPanel("plan");}}>查看计划约束</button>:<p>尚未选择已保存计划；有界供水计算需要精确计划面积和获准测试情景。</p>}{current&&<WaterPlanEditor dirty={waterDraft} key={current.fact_id} program={current} disabled={busy||unknown||basisState!=="saved"||current.payload.status!=="DRAFT"} save={(seasonal,daily)=>run(()=>saveWaterPlan(current,seasonal,daily))}/>}{current&&<dl><dt>已保存预算</dt><dd>{current.payload.budget?.max_cost_total==null?"未设置":valueText(current.payload.budget.max_cost_total," "+current.payload.budget.currency)}</dd><dt>季节灌溉目标（经理声明）</dt><dd>{valueText(current.payload.targets.seasonal_irrigation_mm," mm")}</dd><dt>每日灌溉上限（经理声明）</dt><dd>{valueText(current.payload.constraints.max_irrigation_mm_per_day," mm")}</dd></dl>}{current&&inputs?.w3_reference_available!==true&&<p>当前计划未开放供水参考计算入口。</p>}{current&&inputs?.w3_reference_available===true&&!(current.payload.status==="DRAFT"&&cropCode(current.payload.crop_code)==="CORN"&&current.payload.targets.yield_target_basis?.product_type==="GRAIN_MAIZE"&&typeof current.payload.targets.planned_area_ha==="number"&&current.payload.targets.planned_area_ha>0)&&<p>本有界供水/季节参考情景不适用于当前计划状态、作物、商品口径或缺少明确正计划面积。</p>}</section></ProductSectionCard>{current&&inputs?.w3_reference_available===true&&current.payload.status==="DRAFT"&&cropCode(current.payload.crop_code)==="CORN"&&current.payload.targets.yield_target_basis?.product_type==="GRAIN_MAIZE"&&typeof current.payload.targets.planned_area_ha==="number"&&current.payload.targets.planned_area_ha>0&&<details><summary>高级参考：供水情景计算（选用）</summary><WaterReferenceView key={current.fact_id} program={current} disabled={busy||unknown} calculate={(input,accept)=>void run(async()=>{const x=await call<WaterReference>("POST","/programs/"+part(current.payload.program_id)+"/water-reference",input,true);if(alive.current)accept(x);})}/></details>}</>}
 {panel==="devices"&&<ProductSectionCard title="设备与供水"><p>设备能力、现场观测与灌溉设施在此统一核对。已绑定、已申报与实际可用量分别记录。</p><FieldDeviceReadView key={"field-devices:"+field} field={field} transport={transport}/><FieldArchiveAreaEditor key={"field-water:"+field} field={field} transport={transport} dirty={intakeDraft} locked={intakeLock} mode="water"/></ProductSectionCard>}
 {panel==="science"&&!current&&<ProductSectionCard title="科学评估"><p>尚未选择生产计划，不能关联当前决策依据。已有土壤报告可在生产资料中读取；全季田块预测、目标可实现性及自动推荐尚未建立。</p><button type="button" className="customerButton" onClick={()=>setPanel("data")}>查看生产资料</button><button type="button" className="customerButton" onClick={()=>setPanel("plan")}>选择或制定生产计划</button></ProductSectionCard>}
 {panel==="science"&&<>{current&&<ProductSectionCard title="科学评价与资料依据"><AdrPlanScienceOverview key={current.fact_id} field={field} program={current} transport={transport} onIntake={openIntake} onPanel={setPanel} onSoil={()=>{if(setPanel("data"))requestAnimationFrame(()=>requestAnimationFrame(()=>document.getElementById("adr-soil-report")?.scrollIntoView({block:"start"})));}}/>
  {!pending&&<p role="status">{basisState==='saved'?'已保存计划及当前版本的决策资料。科学或资源依据可能仍不完整。':basisState==='saving'||basisState==='checking'?'正在保存或核对决策资料…':basisState==='unknown'?'经营计划已保存，资料写入结果不确定。先核对原版本。':basisState==='missing'&&inputs?.basis_capture_available===false?'经营计划已保存；当前未获准新增决策时点，尚无已保存评价依据。基础管理可继续。':'经营计划已保存，决策资料尚未确认。'}</p>}
  {seasonInputSummary}<section aria-label="生产条件评估摘要"><h3>当前计划的生产条件</h3><p>计划目标：{valueText(current.payload.targets.yield_kg_per_ha==null?null:current.payload.targets.yield_kg_per_ha/1000," t/ha")}；全季产量可实现性尚未建立。</p><div className="r2StageRows">{[{name:"土地",state:contextLoading?"读取中":boundary?.geometry?"已有登记边界，实际可耕面积待确认":boundary?"待补边界":"边界暂不可读取",next:"land" as const},{name:"土壤",state:docs===null?"报告有效性待核对":currentDiagnosis?.result.status==="REFERENCE_EVALUATED"?"已取得当前报告的隔离参考诊断":reportOptions.length?"已有确认报告，待关联或更新诊断":"待补有效确认报告",next:"data" as const},{name:"气候",state:stations?"已有站点历史；非田块预测":"田块气候评价待建立",next:"data" as const},{name:"作物",state:cropName(current.payload.crop_code)+"为经理计划选择；品种代码 "+(current.payload.variety_code??"未录入")+"（经理声明），正式资料与适宜窗口待确认",next:"plan" as const},{name:"水分",state:"本田需水及实际蒸散未知；有界研究参考独立展示",next:"resources" as const},{name:"资源",state:"实际可用量、权利、农机及人员待核对",next:"resources" as const}].map(row=><article key={row.name}><div><strong>{row.name}</strong><p>{row.state}</p></div><button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel(row.next)}>查看资料</button></article>)}</div><p>待处理补测候选：{currentDiagnosis?.result.status==="REFERENCE_EVALUATED"?newCandidates.length+" 项（非执行任务）":"尚未取得当前诊断，不能认定为零"}。</p>{button("查看准备工作及反馈",async()=>{setPanel("work");await readWorkStatuses(current);},unknown)}</section>
  {inputs?.basis_capture_available===false&&<><p>当前可读取原计划依据，不能另存决策时点。</p>{button("重新核对决策资料权限",async()=>{await load();})}</>}
  {basisState!=='saved'&&<>{button("核对已保存资料",async()=>{try{await lookupBasis(current);}catch{}},unknown)}{button("补存当前决策资料",()=>recoverBasis(current),unknown||inputs?.basis_capture_available===false)}</>}
  {basis?.basis.manager_soil_diagnosis&&!currentDiagnosis&&<p>已有历史诊断，但当前报告版本尚未核对或已变化；需要更新评价。</p>}{basis?.basis.manager_soil_diagnosis&&<SoilDiagnosisView diagnosis={basis.basis.manager_soil_diagnosis} onCandidate={!!currentDiagnosis&&!busy&&!unknown&&current.payload.status==="DRAFT"?(w=>{const existing=candidateWorkFor(w);if(existing){if(!chooseWork(existing.fact_id))return;}else if(chooseWork(""))setWorkReason("样本 "+w.sample_id+"：补测缓冲 pH 或石灰需求，确认代表性；基于隔离测试参考诊断");setPanel("work");}):undefined}/>}
  <section ref={basisTarget} tabIndex={-1} aria-label="当前计划决策依据"><h3>当前计划的天气与卫星依据</h3><p>这里是已保存时点的参考，不等于今天的天气或最新卫星影像。资料更新后，可保存新的决策时点，历史依据和生产计划版本均保留。</p><button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("monitor")}>查看田块当前天气与卫星影像</button>
  {button("保存新的决策时点",async()=>{if(!current||inputs?.basis_capture_available===false)return;setBasis(null);setBasisState('saving');const x=await call<Basis>("POST","/decision-bases",{program_id:current.payload.program_id,program_fact_id:current.fact_id,request_id:crypto.randomUUID()});verifyBasis(current,x);await lookupBasis(current);},unknown||inputs?.basis_capture_available===false)}
  {basis?<section aria-label="决策时天气参考"><h3>决策时天气参考</h3>
 {basis.basis.weather_reference?<><p>已获取 {basis.basis.weather_reference.source==="MET_NORWAY_LOCATION_FORECAST_GRID"?"MET Norway":"Open-Meteo"} 网格预报 · {basis.basis.weather_reference.from_utc} 至 {basis.basis.weather_reference.until_utc}（UTC）</p>
 <p>{basis.basis.weather_reference.season_overlap==="OUTSIDE"?"不适用：预报不在本生产季内。":basis.basis.weather_reference.season_overlap==="OVERLAP"?"预报与本季时间重叠，农艺适用性尚未评价。":"生产季时段待确认。"}网格预报不能代替田间实测或灌溉评价。</p>
 <details><summary>查看天气来源版本</summary>获取时间 {basis.basis.weather_reference.retrieved_at} · 边界版本 {basis.basis.weather_reference.boundary_version} · 结果摘要 {basis.basis.weather_reference.result_sha256}</details></>:<p>{basis.basis.weather_reference_status==="UNAVAILABLE_OR_CHANGED"?"原天气来源已变化或当前无法核实，未替换原依据。":"本次依据未取得可绑定的网格预报。"}</p>}
 {basis.basis.satellite_reference?<><p>同计划卫星参考 · {basis.basis.satellite_reference.rows.length} 个已留存场景 · 边界版本 {basis.basis.satellite_reference.boundary_version}。</p><p>{basis.basis.satellite_reference.season_overlap==="OVERLAP"?"部分场景落在本季。":basis.basis.satellite_reference.season_overlap==="OUTSIDE"?"场景不在本生产季。":"生产季时段待确认。"} 不是根区水分或灌溉科学依据。</p></>:basis.basis.satellite_reference_status==="UNAVAILABLE_OR_CHANGED"?<p>原卫星来源已变化或当前无法核实，未替换原依据。</p>:null}
 </section>:<p>尚未取得已保存的决策资料。</p>}
  </section>
  <details ref={basisTrace}><summary>技术追溯与历史资料</summary><p>科学证据未绑定时保持 PARTIAL，所有来源在读取时重新核权。</p>
  {basis&&<p>已保存资料编号：{basis.fact_id}</p>}
  {basis&&<><p>状态：{basis.basis.status} · {basis.basis.decision_time}</p><p>证据截止：{basis.basis.evidence_cutoff}</p><p>计划版本：{basis.basis.program_fact_id}</p><p>缺失来源：{basis.basis.missing_sources.join("、")||"无"}</p><p>新鲜度：{basis.basis.freshness}；不确定性：{basis.basis.uncertainty}</p>{basis.basis.source_trace&&<section aria-label="精确来源引用"><h3>精确来源引用（仅追溯）</h3><p>以下为原生对象身份及历史依据，不代表当前根区观测、科学资格或行动建议。</p>{basis.basis.source_trace.mcft&&<><p>MCFT 模型状态 · 作物季 {basis.basis.source_trace.mcft.scope.season_id} · 区域 {basis.basis.source_trace.mcft.scope.zone_id}</p><p>状态 {basis.basis.source_trace.mcft.state_record.object_ref} · {basis.basis.source_trace.mcft.state_record.logical_time}</p><p>预测 {basis.basis.source_trace.mcft.forecast_record.object_ref} · {basis.basis.source_trace.mcft.forecast_record.logical_time}</p></>}{basis.basis.source_trace.adr&&<><p>ADR 历史适用性评价 · {basis.basis.source_trace.adr.review_id} · {basis.basis.source_trace.adr.recorded_at}</p><p>原生评价引用数：{basis.basis.source_trace.adr.assessment_refs.length}；未证明适用于本决策动作。</p></>}<details><summary>对象 hash 与时点</summary><pre>{JSON.stringify(basis.basis.source_trace,null,2)}</pre></details></section>}<details><summary>经理声明及目标（独立 Basis 元数据）</summary><p>计划面积：{valueText(basis.basis.manager_program_snapshot?.payload.targets.planned_area_ha??null," ha")} · 目标单产：{valueText(basis.basis.manager_program_snapshot?.payload.targets.yield_kg_per_ha==null?null:basis.basis.manager_program_snapshot.payload.targets.yield_kg_per_ha/1000," t/ha")} · 声明总产量：{valueText(basis.basis.manager_program_snapshot?.declared_target_total_kg==null?null:basis.basis.manager_program_snapshot.declared_target_total_kg/1000," t")} · 含水率：{basis.basis.manager_program_snapshot?.payload.targets.yield_target_basis?.moisture_pct==null?"待确认":basis.basis.manager_program_snapshot.payload.targets.yield_target_basis.moisture_pct+"%"}</p><pre>{JSON.stringify(basis.basis.manager_program_snapshot,null,2)}</pre></details><details><summary>既有 Canonical Context 投影（只读）</summary><pre>{JSON.stringify(basis.snapshot.assertions,null,2)}</pre></details></>}
 </details></ProductSectionCard>}</>}
 {panel==="science"&&current&&<ProductSectionCard title="农技资料"><ManagerAgronomyPdfPreviewV1 scientificPreview={current.payload.crop_code==="CORN"} key={field+":"+current.fact_id} field={field} transport={transport} targetCountry={boundaryArea&&recorded?.region_context?.geometry_sha256===boundaryArea.geometry_sha256&&recorded.region_context.boundary_version===String(boundaryArea.geometry_updated_ts_ms)&&Date.parse(recorded.region_context.valid_until)>Date.now()?recorded.region_context.country_code:null}/></ProductSectionCard>}
 {current&&workItems&&workItems.length>0&&(panel==="plan"||panel==="science"||panel==="data")&&<details key={panel}><summary>资料工作与修订记录</summary>{journey}</details>}
 {panel==="work"&&<ProductSectionCard title="日常工作记录">{current&&<AutonomousProductTrialPanel key={"trial-work:"+current.fact_id} field={field} program={current} transport={transport} disabled={true} workOnly onActiveChange={setWorkTrialActive} onOpenScience={()=>setPanel("science")}/>}<div id="current-field-daily-work" tabIndex={-1}>{!!current&&currentProgramOpen&&<AffectedWorkReviewView key={field+":"+current.fact_id} field={field} program={current} transport={transport} disabled={busy||unknown} onOpen={work=>{if(setPanel("plan"))setMeasureFocus({programFact:current.fact_id,workFact:work});}}/>}{!!current&&!!ongoingSeason&&newCandidates.length>0&&<section className="r2Notice" aria-label="科学资料待核对"><p>当前计划有 {newCandidates.length} 项科学参考提出的补充检测候选尚未关联工作。查看其依据与影响，再决定是否调整安排；不自动改变当前工作。</p><button type="button" className="customerButton" disabled={busy} onClick={()=>setPanel("science")}>查看科学参考与补充检测</button></section>}<PassiveFieldWorkView key={field} field={field} transport={transport} dirty={passiveDraft} locked={passiveLock} onOpenOperating={current?openCurrentOperating:undefined} onReturnToReview={reviewReturn&&reviewReturn.programFact===current?.fact_id?returnToReview:undefined}/></div></ProductSectionCard>}
 {panel==="work"&&!current&&<ProductSectionCard title="工作安排"><p>尚未选择已保存的生产计划，不能查询该计划的准备工作；不能认定没有工作。</p><p>现场任务安排、移动采样回执和执行结果入口尚待接入。当前支持计划下的资料工作草案和报告反馈，不派发。</p><button type="button" className="customerButton" onClick={()=>setPanel("plan")}>选择或制定生产计划</button></ProductSectionCard>}
 {panel==="work"&&<> {current&&<ProductSectionCard title="生产准备工作与修订反馈">
  {!selectedWork&&<><p>确认需要取得的资料，保存工作草案，取得新报告后修订或维持计划。此流程不派发采样、不建立科学资格，也不代表实际现场作业完成。</p>
  {button("刷新工作与反馈",async()=>{await readWorkStatuses(current);})}
   {workItems&&workItems.length>0&&<section aria-label="准备工作反馈清单"><h3>工作与经理反馈</h3><details><summary>反馈范围</summary>最多核对前20项。未读取不代表未完成，现场执行状态需另行确认。</details>{workItems.map(w=><article className="r2WorkSummary" key={w.fact_id}><strong>{w.draft.reason}</strong><p>{feedbackStatus(w)}</p><button type="button" className="customerButton" disabled={busy} onClick={()=>chooseWork(w.fact_id)}>查看详情</button>{feedbackReads[w.fact_id]?.value&&<p>报告版本 {feedbackReads[w.fact_id].value!.feedback.report.revision} · {feedbackReads[w.fact_id].value!.feedback.decision==="REVISE"?"修订计划":"维持计划"}</p>}</article>)}</section>}
  </>}
  {workItems===null?<p>尚未核对当前计划的资料工作。</p>:workItems.length===0?<p>当前没有已保存的资料工作。</p>:<label>已保存资料工作<select aria-label="已保存资料工作" value={selectedWork?.fact_id??""} disabled={busy} onChange={e=>{chooseWork(e.target.value);}}><option value="">选择工作</option>{workItems.map(w=><option key={w.fact_id} value={w.fact_id}>{w.draft.reason} · {w.created_at.slice(0,10)}</option>)}</select></label>}
  {!selectedWork&&<details open={!workTrialActive}><summary>人工补录土壤调查与检测需求（备用）</summary><h3>确认土壤调查与检测需求</h3>
  <label>资料需求原因<input aria-label="资料需求原因" maxLength={1000} value={workReason} disabled={busy||unknown} onChange={e=>setWorkReason(e.target.value)}/></label>
  <label>责任人（声明，可选）<input aria-label="责任人（声明，可选）" maxLength={256} value={responsible} disabled={busy||unknown} onChange={e=>setResponsible(e.target.value)}/></label>
  <div className="r2FormGrid"><label>预计开始日期<input type="date" value={workStart} disabled={busy||unknown} onChange={e=>setWorkStart(e.target.value)}/></label><label>预计完成日期<input type="date" value={workEnd} disabled={busy||unknown} onChange={e=>setWorkEnd(e.target.value)}/></label><label>所需资源（可选）<input maxLength={500} value={workResource} disabled={busy||unknown} onChange={e=>setWorkResource(e.target.value)}/></label></div><p>预期交付物：土壤检测报告。日期为经理安排，非科学适宜窗口；责任人与资源需求不构成指派、预约或可用性确认。</p>
  {button("确认并保存资料工作草案",async()=>{if(!basis)throw Error("请先保存当前计划依据");await saveWork(current,basis);},unknown||!currentProgramOpen||current.payload.status!=="DRAFT"||basisState!=="saved"||!basis||basis.basis.program_fact_id!==current.fact_id||basis.basis.status!=="PARTIAL"||!workReason.trim())}
  </details>}
  {selectedWork&&<section aria-label="资料工作与报告"><nav aria-label="工作路径" className="r2Breadcrumb"><button type="button" className="customerButton" disabled={busy} onClick={()=>chooseWork("")}>返回工作清单</button><span aria-hidden="true">/</span><strong>土壤调查与检测</strong></nav>
   <h3>工作详情 · 土壤调查与检测</h3><p>工作状态：已保存草案（未派发）</p><p>{feedbackStatus(selectedWork)}</p><p>预期结果：土壤检测报告；现场采样记录与实际执行结果尚未接入此客户入口。</p><p>需求：{selectedWork.draft.reason}；责任人：{selectedWork.draft.responsible_party??"未指定"}</p>
   <p>预计工作日期：{selectedWork.draft.declared_work_window?`${selectedWork.draft.declared_work_window.start_date} — ${selectedWork.draft.declared_work_window.end_date}`:"待确定"}（经理安排）</p><p>资源需求：{selectedWork.draft.declared_resource_need??"待确定"}（未预约、未确认可用）</p><details><summary>工作技术追溯</summary><p>原计划版本：{selectedWork.draft.program_fact_id}；原决策依据：{selectedWork.draft.basis_fact_id}</p></details>
   {button("回读修订记录",()=>readFeedback(current,selectedWork).then(()=>{}))}
   {workFeedback&&workFeedback.feedback.work_id===selectedWork.fact_id?<><p role="status">已保存并回读经理反馈。</p><p>经理反馈：{workFeedback.feedback.decision==="REVISE"?"修订计划":"维持计划"}；{workFeedback.feedback.reason}</p><button type="button" className="customerButton gxPrimaryAction" disabled={busy} onClick={()=>setPanel("plan")}>完成核对，返回生产计划</button><p>报告版本：{workFeedback.feedback.report.document_id} / {workFeedback.feedback.report.revision}</p><details><summary>反馈版本追溯</summary><p>后继计划：{workFeedback.feedback.successor_program_fact_id}；后继依据：{workFeedback.feedback.successor_basis_fact_id}</p></details>{workFeedback.feedback.scientific_consumption==="TEST_ONLY_REFERENCE_EVALUATED"?<p>已记录隔离测试参考诊断；候选检测工作 {workFeedback.feedback.soil_diagnosis?.candidate_work.length} 项。采样执行及科学资格尚未建立。</p>:<p>科学消费与采样执行：尚未建立。</p>}{workFeedback.feedback.soil_diagnosis&&<details><summary>反馈科学结果引用</summary><p>{workFeedback.feedback.soil_diagnosis.retained_result_sha256}</p></details>}</>:<>
    <h3>已取得资料及影响</h3><p>仅可关联已确认、当前有效的土检报告。取得报告后，可直接按当前已保存目标更新科学依据，或先在计划分区修改目标再关联报告。</p>
    {button("刷新已确认报告",async()=>{setDocs(null);setReportId("");const x=await api.documents(field);if(x.field_id!==field)throw Error("报告范围不符");if(alive.current)setDocs(x.documents);})}
    {docs===null?<p>报告尚未核对。</p>:workReports.length===0?<p>没有此工作创建后上传且当前有效的已确认报告；资料缺口仍存在。</p>:<label>选择已确认报告<select aria-label="选择已确认报告" value={reportId} disabled={busy||unknown} onChange={e=>setReportId(e.target.value)}><option value="">请选择</option>{workReports.map(d=><option key={reportKey(d)} value={reportKey(d)}>{d.original_name} · 版本 {d.revision}</option>)}</select></label>}
    {successor?<p>已读取直接后继计划版本。</p>:<p>尚未取得该草案对应的直接后继计划版本。</p>}
    {button("补充或确认土检资料",async()=>{setPanel("data");})}{canEditCurrentProgram&&button("编辑生产计划",async()=>{setEditing(true);setPanel("plan");})}{canEditCurrentProgram&&current.fact_id===selectedWork.draft.program_fact_id&&button("采用报告并更新计划依据",async()=>{if(!selectedReport)throw Error("请选择报告");if(await readFeedback(current,selectedWork))throw Error("该工作已有经理反馈，不重复修订");const next=await call<Program>("PUT","/programs/"+part(current.payload.program_id),{...editable(formOf(current)),expected_fact_id:current.fact_id});accept(next);await load();await captureReportBasis(next,selectedWork,selectedReport);setPanel("science");},unknown||!selectedReport||current.payload.status!=="DRAFT")}{button("保存报告对应的后继依据",async()=>{if(!selectedReport)throw Error("请选择报告");await captureReportBasis(current,selectedWork,selectedReport);},unknown||!successor||!selectedReport)}
    {exactReportBasis&&<p>已保存报告依据：{reportOptions.find(d=>reportKey(d)===reportKey(basis!.basis.manager_soil_report!))?.original_name??"已确认报告"} / {basis!.basis.manager_soil_report!.revision}；{basis!.basis.manager_soil_diagnosis?.result.status==="REFERENCE_EVALUATED"?"已取得隔离测试参考诊断，可在科学分区查看。":"仅经理确认声明，科学消费未建立。"}</p>}
    {exactReportBasis&&button("查看本次科学结果",async()=>{setPanel("science");})}<p>品种代码、生产目标、经营约束或预算发生变更时选择修订计划；资料更新但声明的计划内容不变时选择维持计划。服务端核对原版本与直接后继版本。</p><label>计划处理方式<select aria-label="计划处理方式" value={feedbackDecision} disabled={busy||unknown} onChange={e=>setFeedbackDecision(e.target.value as "REVISE"|"MAINTAIN")}><option value="REVISE">修订计划</option><option value="MAINTAIN">维持计划</option></select></label>
    <label>修订或维持理由（必填）<input required aria-label="修订或维持理由" maxLength={1000} value={feedbackReason} disabled={busy||unknown} onChange={e=>setFeedbackReason(e.target.value)}/></label>
    {!feedbackReason.trim()&&<p>填写修订或维持理由后才能保存反馈。</p>}{button("确认并保存计划反馈",async()=>{if(!basis)throw Error("请先保存后继依据");await saveFeedback(current,selectedWork,basis);},unknown||!successor||!exactReportBasis||!feedbackReason.trim())}
   </>}
  </section>}
 </ProductSectionCard>} </>}
 </div>
 </div>
 {busy&&<p role="status">等待服务端回执，勿重复操作。</p>}{error&&<p role="alert">{error}</p>}{unknown&&<p role="alert">未知写入结果：本会话禁止再次写入，请先核对持久化记录。</p>}
 </ProductPageShell>;
}
