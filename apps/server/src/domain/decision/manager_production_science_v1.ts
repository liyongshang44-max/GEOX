// Consume ADR's byte-identical TEST_ONLY references. This module owns no
// field applicability, source permission, model calibration or dispatch.
import {legacyProductionAdapterV1,resolveManagerProductionScienceAdapterV1} from "./manager_reviewed_production_adapters_v1.js";
import {MANITOBA_GRAIN_NUTRIENT_PROFILE_SHA256_V1,MANITOBA_GRAIN_MICRONUTRIENT_DIAGNOSTIC_PROFILE_SHA256_V1} from "../agronomy/manitoba-grain-maize-nutrient-profile-v1.mjs";
import {MANITOBA_GRAIN_SOWING_SOURCE_DIGEST_V1} from "../agronomy/manitoba-grain-maize-sowing-source-v1.mjs";
import {resolveGeoxNminMethodProfileV1} from "../agronomy/nl-maize-n-method-profiles-v1.mjs";
import {digest} from "../field/soil_csv_p2_v1.js";
import {isIssuedReviewedPhosphorusPdfLabelV1,reviewedPhosphorusPdfLabelRole} from "./manager_reviewed_phosphorus_pdf_label_reader_v1.js";
import {isIssuedReviewedSowingProjectionV1,reviewedSowingProjectionRole} from "./manager_reviewed_sowing_reader_v1.js";
import type {ManagerSoilReportReaderV1,ManagerSoilReportSelectionV1,ManagerConfirmedSoilReportRowV1} from "../field/manager_confirmed_soil_report_v1.js";
import type {ManagerAuthorityV1} from "../../auth/manager_authority_v1.js";
import type {ProgramFactV1} from "../program/manager_field_program_v1.js";
import {ProgramHoldV1} from "../program/manager_field_program_v1.js";
type RecordValue=Record<string,any>;
export type ScienceSourceSelectionV1=ReadonlyArray<{role:string;ref:string;sha256:string}>;
type Inputs={sowing?:{site?:RecordValue|null;seed_quality?:RecordValue|null;conditions?:RecordValue[];reviewed_reference?:RecordValue;population_reference?:RecordValue};nitrogen?:{site?:RecordValue|null;history?:RecordValue|null;soil?:RecordValue|null;credits?:RecordValue|null;stage?:RecordValue|null;fertilizer?:RecordValue|null};phosphorus_potassium?:{site?:RecordValue|null;soil?:RecordValue|null;inputs?:RecordValue|null;grain_analysis?:RecordValue|null;p_fertilizer?:RecordValue|null};irrigation?:{scope?:RecordValue;context?:RecordValue|null}|null;regional_soil_context?:RecordValue};
// Only the existing trusted server composition can resolve original inputs.
// The reader MUST independently authorize each exact source, verify its
// semantics/content hash and return a current rights check; never browser data.
// REPLAY must return the original selection, not latest source versions.
export type ProductionScienceReaderV1=(a:ManagerAuthorityV1,p:ProgramFactV1,evidence:unknown,trace:unknown,mode:"CAPTURE"|"REPLAY"|"CURRENT",selection?:ScienceSourceSelectionV1)=>Promise<{inputs:Inputs;selection:ScienceSourceSelectionV1;assertCurrent:()=>void}|null>;
const sha=(x:unknown)=>typeof x==="string"&&/^(sha256:)?[a-f0-9]{64}$/.test(x);
const sameHash=(a:unknown,b:unknown)=>sha(a)&&sha(b)&&String(a).replace(/^sha256:/,"")===String(b).replace(/^sha256:/,"");
const time=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const scopeKeys=["tenant_id","project_id","group_id","field_id","season_id","zone_id"];
function fail():never{throw new ProgramHoldV1(409,"PRODUCTION_SCIENCE_SOURCE_IDENTITY_INVALID");}
function validateSelection(refs:ScienceSourceSelectionV1){
 if(!Array.isArray(refs)||refs.length<1||refs.length>256||refs.some(x=>!x||Object.keys(x).length!==3||typeof x.role!=="string"||x.role.length<1||x.role.length>128||typeof x.ref!=="string"||x.ref.length<1||x.ref.length>256||!sha(x.sha256))||new Set(refs.map(x=>x.role)).size!==refs.length)fail();
 return refs;
}
function selected(refs:ScienceSourceSelectionV1,role:string,x:any,identity:"fact"|"object"="fact"){
 if(x==null)return;
 const r=refs.find(y=>y.role===role);
 if(!r||r.ref!==(identity==="fact"?x.fact_id:x.ref)||!sameHash(r.sha256,identity==="fact"?x.content_sha256:x.hash))fail();
}
function verifyInputs(i:Inputs,refs:ScienceSourceSelectionV1,trace:any,p:ProgramFactV1,evidence:RecordValue){
 const grid=i.regional_soil_context,pin=refs.find(r=>r.role==="independent.public_soil_grid_reference");
 if(grid){
  const h=digest(grid),expected={tenant_id:p.payload.tenant_id,project_id:p.payload.project_id,group_id:p.payload.group_id,field_id:p.payload.field_id,season_id:p.payload.season_id};
  const records=grid.records;
  if(!pin||pin.ref!=="sha256:"+h||!sameHash(pin.sha256,h)||
     !grid.scope||Object.keys(grid.scope).length!==Object.keys(expected).length||
     !Object.entries(expected).every(([k,v])=>grid.scope[k]===v)||grid.season_id!==p.payload.season_id||
     grid.source!=="ISRIC_SOILGRIDS_WCS"||grid.license!=="CC BY 4.0"||
     !sha(grid.boundary_sha256)||typeof grid.boundary_version!=="string"||!grid.boundary_version||
     !sha(grid.geometry_sha256)||!sha(grid.source_selection_sha256)||
     grid.admissibility!=="REGIONAL_MODEL_CONTEXT_ONLY_NOT_DECISION_QUALIFIED"||
     grid.decision_use!=="CONTEXT_ONLY_NO_PARAMETER_PROMOTION"||
     grid.raw_retention!=="NOT_RETAINED_DISPLAY_ONLY"||
     grid.spatial_support!=="PUBLIC_MODEL_GRID_CELL_NOT_PARCEL_COVERAGE"||
     grid.field_measurement!==false||grid.root_zone_equivalence!==false||
     grid.calibrated_hydraulic_parameters!==false||grid.scientific_qualification!=="NOT_ESTABLISHED"||
     grid.action_authority!==false||
     grid.hydraulic_parameter_mapping!=="NOT_ESTABLISHED_PRESSURE_RETENTION_IS_NOT_ROOT_ZONE_FC_PWP"||
     !time(grid.source_display_valid_until)||
     Date.parse(grid.source_display_valid_until)<=Date.parse(evidence.decision_cutoff??"")||
     !Array.isArray(records)||records.length!==7||records.some((x:any)=>!x||x.source_class!=="MODEL_ESTIMATE"||
       !["phh2o","wv003","wv1500"].includes(x.property)||!sha(x.source_sha256)||
       !Number.isFinite(x.value)||typeof x.coverage_id!=="string"||typeof x.unit!=="string"||
       !Number.isFinite(x.depth_top_cm)||!Number.isFinite(x.depth_bottom_cm)))fail();
 }else if(pin)fail();
 for(const k of ["site","seed_quality"] as const)selected(refs,"sowing."+k,i.sowing?.[k]);
 const mbManifest=refs.filter(r=>r.role==="independent.manitoba_sowing_source_manifest");
 if(i.sowing?.site?.region==="CA-MB"){
  if(mbManifest.length!==1||mbManifest[0].ref!=="sha256:"+MANITOBA_GRAIN_SOWING_SOURCE_DIGEST_V1||!sameHash(mbManifest[0].sha256,MANITOBA_GRAIN_SOWING_SOURCE_DIGEST_V1)||i.sowing.site.source_manifest_sha256!==MANITOBA_GRAIN_SOWING_SOURCE_DIGEST_V1)fail();
 }else if(mbManifest.length)fail();

 const reviewed=i.sowing?.reviewed_reference;
 if(reviewed!==undefined){
  const proofRole=refs.some(r=>r.role===reviewedSowingProjectionRole)?reviewedSowingProjectionRole:"independent.source_bundle";
  const privateProof=refs.filter(r=>r.role===proofRole&&r.ref==="sha256:"+String(r.sha256).replace(/^sha256:/,""));
  if(!reviewed||privateProof.length!==1||privateProof[0].role===reviewedSowingProjectionRole&&!isIssuedReviewedSowingProjectionV1(reviewed,privateProof[0].sha256))fail();
  selected(refs,"sowing.reviewed_reference",reviewed);
 }else if(refs.some(r=>r.role==="sowing.reviewed_reference"||r.role===reviewedSowingProjectionRole))fail();
 const population=i.sowing?.population_reference;
 if(population!==undefined){
  const proof=refs.filter(r=>r.role==='independent.source_bundle'&&r.ref==='sha256:'+String(r.sha256).replace(/^sha256:/,''));
  if(proof.length!==1||p.payload.crop_code!=='SOYBEAN'||p.payload.crop_skill_snapshot?.production_science_adapter!=='SOYBEAN_ESTABLISHMENT_RETAINED_REFERENCE_V1'||reviewed!==undefined)fail();
  selected(refs,'sowing.population_reference',population);
 }else if(refs.some(r=>r.role==='sowing.population_reference'))fail();
 for(const [idx,c] of (i.sowing?.conditions??[]).entries())selected(refs,"sowing.conditions."+idx,c);
 for(const k of ["site","history","soil","credits","stage","fertilizer"] as const)selected(refs,"nitrogen."+k,i.nitrogen?.[k]);
 const mbNutrient=refs.filter(r=>r.role==="independent.manitoba_nutrient_source_manifest");
 const mbNutrientSites=[i.nitrogen?.site,i.phosphorus_potassium?.site].filter(s=>s?.region==="CA-MB");
 if(mbNutrientSites.length){
  if(mbNutrient.length!==1||mbNutrient[0].ref!=="sha256:"+MANITOBA_GRAIN_NUTRIENT_PROFILE_SHA256_V1||!sameHash(mbNutrient[0].sha256,MANITOBA_GRAIN_NUTRIENT_PROFILE_SHA256_V1)||mbNutrientSites.some(s=>s?.source_manifest_sha256!==MANITOBA_GRAIN_NUTRIENT_PROFILE_SHA256_V1))fail();
 }else if(mbNutrient.length)fail();
 const mbMicro=refs.filter(r=>r.role==="independent.manitoba_micronutrient_diagnostic_profile");
 const microSite=i.phosphorus_potassium?.site;
 if(microSite?.region==="CA-MB"&&microSite?.micronutrient_review_version!==undefined){
  if(microSite.micronutrient_review_version!=="MANITOBA_LIMITED_PRE_SOWING_PRECONDITIONS_V1"||microSite.micronutrient_profile_sha256!==MANITOBA_GRAIN_MICRONUTRIENT_DIAGNOSTIC_PROFILE_SHA256_V1||mbMicro.length!==1||mbMicro[0].ref!=="sha256:"+MANITOBA_GRAIN_MICRONUTRIENT_DIAGNOSTIC_PROFILE_SHA256_V1||!sameHash(mbMicro[0].sha256,MANITOBA_GRAIN_MICRONUTRIENT_DIAGNOSTIC_PROFILE_SHA256_V1))fail();
 }else if(mbMicro.length)fail();


 for(const k of ["site","soil","inputs","grain_analysis","p_fertilizer"] as const)selected(refs,"phosphorus_potassium."+k,i.phosphorus_potassium?.[k]);
 const pdfLabelPins=refs.filter(x=>x.role===reviewedPhosphorusPdfLabelRole);
 if(pdfLabelPins.length===1){const pin=pdfLabelPins[0],label=i.phosphorus_potassium?.p_fertilizer;if(!label||pin.ref!=='sha256:'+pin.sha256||!isIssuedReviewedPhosphorusPdfLabelV1(label,pin.sha256))fail();}else if(pdfLabelPins.length>1)fail();
 const c=i.irrigation?.context;
 if(!c)return;
 if(!scopeKeys.every(k=>i.irrigation?.scope?.[k]===c.scope?.[k]))fail();
 const m=trace?.mcft;
 if(!m||!scopeKeys.every(k=>c.scope?.[k]===m.scope?.[k])||c.state_ref?.ref!==m.state_record?.object_ref||!sameHash(c.state_ref?.hash,m.state_record?.object_hash)||c.forecast_ref?.ref!==m.forecast_record?.object_ref||!sameHash(c.forecast_ref?.hash,m.forecast_record?.object_hash))fail();
 for(const k of ["state_ref","forecast_ref","hydraulic_support_ref"])selected(refs,"irrigation."+k,c[k],"object");
 const method=c.method_comparison;
 if(method!==undefined){
  const {content_sha256,...payload}=method??{};
  if(!method||!sameHash(content_sha256,digest(payload)))fail();
  selected(refs,"irrigation.method_comparison",method);
 }else if(refs.some(r=>r.role==="irrigation.method_comparison"))fail();
 const single=c.single_facility_refill_support;
 if(single!==undefined){
  const {content_sha256,...payload}=single??{};
  if(!single||!sameHash(content_sha256,digest(payload)))fail();
  selected(refs,"irrigation.single_facility_refill_support",single);
 }else if(refs.some(r=>r.role==="irrigation.single_facility_refill_support"))fail();
 if(Array.isArray(c.daily_points))for(const [idx,day] of c.daily_points.entries())for(const k of ["stage_ref","kc_ref","et0_ref","depletion_ref"])selected(refs,"irrigation.daily."+idx+"."+k,day?.[k],"object");
}

// A confirmed report is a Manager declaration, not an independent lab or
// spatial-representativeness proof. Read the exact already-authorized P2 source
// when no independent science reader supplies a qualified source bundle.
// Never invent a sampling instant, crop stage, local method applicability,
// effective nutrient credit, or representative sample.
const reportRole="manager_report.declared_support";
function declaredNutrientInputs(p:ProgramFactV1,report:ManagerConfirmedSoilReportRowV1,cutoff:unknown){
 const metadata=report.metadata;
 if(typeof cutoff!=="string"||metadata.confirmed_at>cutoff||metadata.authority_ceiling!=="MANAGER_CONFIRMED_REPORT_ASSERTION_ONLY"||digest(report.candidates)!==metadata.candidate_sha256)fail();
 const scope={tenant_id:p.payload.tenant_id,project_id:p.payload.project_id,group_id:p.payload.group_id,field_id:p.payload.field_id};
 const n=report.candidates.filter(r=>r.analyte==="nmin_n"&&r.unit==="kg_N/ha"&&resolveGeoxNminMethodProfileV1(r.method)!==null);
 const pk=report.candidates.filter(r=>r.analyte==="p_al"&&r.unit==="mg_P2O5/100g_dry_soil"&&r.method==="P_AL"||
 r.analyte==="p_cacl2"&&r.unit==="mg_P/kg_dry_soil"&&r.method==="P_CACL2"||
 r.analyte==="k_cacl2"&&r.unit==="mg_K/kg_dry_soil"&&r.method==="K_CACL2");
 if(!n.length&&!pk.length)return null;
 const common={scope,season_id:p.payload.season_id,fact_id:metadata.confirmation_fact_id,content_sha256:metadata.candidate_sha256,issued_at:metadata.confirmed_at,
  document_id:metadata.document_id,revision:metadata.revision,original_sha256:metadata.original_sha256,authority_ceiling:metadata.authority_ceiling,
  representative:false,laboratory_identity_verified:false,sampled_at:null,spatial_support:"REPRESENTATIVENESS_NOT_ESTABLISHED",timing_support:null};
 const support=(r:typeof n[number])=>({sample_id:r.sample_id,sampled_on:r.sampled_on,depth_top_cm:r.depth_top_cm,depth_bottom_cm:r.depth_bottom_cm});
 const oneN=n.length===1&&n[0].depth_top_cm===0&&[30,60].includes(n[0].depth_bottom_cm)?n[0]:null;
  const oneNProfile=oneN?resolveGeoxNminMethodProfileV1(oneN.method):null;
 // Never combine P/K values across sample supports or select one of several.
 const onePK=pk.length&&new Set(pk.map(r=>r.sample_id)).size===1&&pk.every(r=>r.depth_top_cm===0&&r.depth_bottom_cm===10&&digest(support(r))===digest(support(pk[0])))?pk[0]:null;
 const pkValue=(analyte:string)=>{const r=pk.find(x=>x.analyte===analyte);return onePK&&r?{method:r.method,unit:r.unit,value:r.value}:null;};
 const inputs:Inputs={};
 const selection:{role:string;ref:string;sha256:string}[]=[{role:reportRole,ref:metadata.confirmation_fact_id,sha256:metadata.candidate_sha256}];
 const add=(role:string)=>selection.push({role,ref:metadata.confirmation_fact_id,sha256:metadata.candidate_sha256});
 if(n.length){
  inputs.nitrogen={soil:{...common,declared_rows:n,...(oneN&&oneNProfile?{...support(oneN),analyte:"NMIN_N",unit:oneN.unit,value:oneN.value,method:oneN.method,method_profile_id:oneNProfile.id,method_profile_sha256:oneNProfile.profile_sha256}:{})}};
  add("nitrogen.soil");
 }
 if(pk.length){
  inputs.phosphorus_potassium={soil:{...common,declared_rows:pk,...(onePK?support(onePK):{}),p_al:pkValue("p_al"),p_cacl2:pkValue("p_cacl2"),k_cacl2:pkValue("k_cacl2")}};
  add("phosphorus_potassium.soil");
 }
 return {inputs,selection};
}
// Combine only independently read, missing roles from a confirmed report.
// The manager declaration cannot overwrite an independent source, qualify a
// sample, or promote a regional map estimate to laboratory evidence.
export function withDeclaredSoilScienceReaderV1(reader:ProductionScienceReaderV1|undefined,soil?:{selection:ManagerSoilReportSelectionV1;read:ManagerSoilReportReaderV1},cropScienceEnabled?:(a:ManagerAuthorityV1,p:ProgramFactV1)=>Promise<boolean>):ProductionScienceReaderV1|undefined{
 if(!soil?.read.load||!soil.read.assertCurrent)return reader&&cropScienceEnabled?async(a,p,e,t,mode,selection)=>mode==="REPLAY"||await cropScienceEnabled(a,p)?reader(a,p,e,t,mode,selection):null:reader;
 const load=soil.read.load,assertCurrent=soil.read.assertCurrent,reportSelection=soil.selection;
 const lanes=["nitrogen","phosphorus_potassium"] as const;
 const isSoilRole=(role:string)=>lanes.some(k=>role===k+".soil");
 const sameRef=(a:{ref:string;sha256:string},b:{ref:string;sha256:string})=>a.ref===b.ref&&sameHash(a.sha256,b.sha256);
 return async(a,p,evidence,trace,mode,selection)=>{
  if(mode!=="REPLAY"&&cropScienceEnabled&&!await cropScienceEnabled(a,p))return null;
  const pin=mode==="REPLAY"?selection?.find(r=>r.role===reportRole):undefined;
  if(mode==="REPLAY"&&!pin)return await reader?.(a,p,evidence,trace,mode,selection)??null;
  let supplied:Awaited<ReturnType<ProductionScienceReaderV1>>=null;
  if(!pin){
   supplied=await reader?.(a,p,evidence,trace,mode,selection)??null;
   if(supplied&&lanes.every(k=>supplied!.inputs[k]?.soil!=null))return supplied;
  }
  if(p.payload.crop_code!=="CORN"){if(pin)fail();return supplied;}
  if(!scopeKeys.slice(0,4).every(k=>(p.payload as any)[k]===(a as any)[k]))fail();
  const report=await load(reportSelection,mode!=="REPLAY");
  assertCurrent();
  const declared=declaredNutrientInputs(p,report,(evidence as RecordValue)?.decision_cutoff);
  if(!declared){if(pin)fail();return supplied;}
  const reportRef=declared.selection[0];
  if(pin){
   if(!sameRef(pin,reportRef))fail();
   const original=(selection??[]).filter(r=>r.role!==reportRole&&!(isSoilRole(r.role)&&sameRef(r,pin)));
   if(original.length){
    supplied=await reader?.(a,p,evidence,trace,mode,original)??null;
    if(!supplied||digest(supplied.selection)!==digest(original))fail();
   }
  }
  if(!supplied)return {...declared,assertCurrent};
  // Do not let an ambiguous independent source masquerade as a report role
  // during exact replay. Existing fully independent snapshots are unchanged.
  if(supplied.selection.some(r=>r.role===reportRole||isSoilRole(r.role)&&sameRef(r,reportRef)))fail();
  const inputs:Inputs={...supplied.inputs};
  const refs=[...supplied.selection];
  const additions:typeof refs=[];
  for(const k of lanes){
   const value=declared.inputs[k]?.soil;
   if(inputs[k]?.soil!=null||value==null)continue;
   const ref=declared.selection.find(r=>r.role===k+".soil");
   if(!ref||refs.some(r=>r.role===ref.role))fail();
   inputs[k]={...inputs[k],soil:value};
   additions.push(ref);
  }
  if(!additions.length){if(pin)fail();return supplied;}
  const verify=()=>{supplied!.assertCurrent();assertCurrent();};
  verify();
  return {inputs,selection:[...refs,reportRef,...additions],assertCurrent:verify};
 };
}

export async function evaluateProductionScienceV1(a:ManagerAuthorityV1,p:ProgramFactV1,evidence:unknown,trace:unknown,reader?:ProductionScienceReaderV1,retained?:{selection:ScienceSourceSelectionV1|null;input_sha256:string;regional_soil_context?:RecordValue;regional_soil_context_sha256?:string;result_sha256?:string},mode:"CAPTURE"|"REPLAY"|"CURRENT"=retained?"REPLAY":"CAPTURE",onHistoricalNmin?:()=>void,onCurrentNitrogenInputs?:(inputs:Inputs['nitrogen'])=>void,onCurrentWorkInputs?:(inputs:Pick<Inputs,'nitrogen'|'sowing'|'phosphorus_potassium'>)=>void,cooperateCurrentHost?:()=>Promise<void>){
 // Never replace an old missing-source snapshot with a new source on replay.
 // A publication pin belongs to Basis, not to the external field-data reader.
 const publicationRole="adr.cbgv.table36";
 const selectedMethod=p.payload.crop_skill_snapshot?.production_science_adapter;
 const adapter=selectedMethod==null?legacyProductionAdapterV1:resolveManagerProductionScienceAdapterV1(p.payload.crop_code,selectedMethod);
 // A missing compiled implementation must never fall through to another
 // crop's science or request its sources. Historical replay fails closed.
 if(!adapter&&mode==="REPLAY")fail();
 const effectiveAdapter=adapter??legacyProductionAdapterV1;

 const replaySelection=mode==="REPLAY"?retained?.selection?.filter(x=>x.role!==publicationRole):undefined;
 const resolved=!adapter||mode==="REPLAY"&&retained?.selection===null?null:await reader?.(a,p,evidence,trace,mode,replaySelection)??null;
 // Only current TEST_ONLY MCFT reads. Allow pending host timers and I/O
 // to run between the synchronous proof phases. No lease or grant is
 // issued here. The original live assertions still run AFTER each turn.
 const yieldForIrrigation=mode==='CURRENT'&&resolved?.inputs?.irrigation?.context?.evidence_kind==='MCFT_AUTHORIZED_TEST_ONLY';
 if(yieldForIrrigation){if(cooperateCurrentHost)await cooperateCurrentHost();else await new Promise<void>(resume=>setImmediate(resume));}
 if(retained?.selection&&!resolved)fail();
 if(resolved?.selection.some(r=>r.role===publicationRole))fail();
 const pkSite=resolved?.inputs?.phosphorus_potassium?.site;
 const replayLegacy=mode==="REPLAY"&&!retained?.selection?.some(x=>x.role===publicationRole);
 const tablePin=replayLegacy?null:effectiveAdapter.publicationPin?.(pkSite,p.payload.crop_code,(evidence as RecordValue)?.product_type)??null;
 if(!replayLegacy&&pkSite?.source_catalog_version==="GEOX_PRODUCTION_KNOWLEDGE_CATALOG_V2"&&
    pkSite.reference_applicability==="NL_MAIZE_PK_METHOD_CONFIRMED"&&!tablePin)fail();
 const selection=resolved?validateSelection(tablePin?[...resolved.selection,tablePin]:resolved.selection):null;
 if(retained&&digest(selection)!==digest(retained.selection))fail();
 const inputs:Inputs={...(resolved?.inputs??{})};
 if(mode==="REPLAY"&&retained?.regional_soil_context&&!retained.selection)fail();
 if(mode==="REPLAY"&&retained?.regional_soil_context){
  if(retained.regional_soil_context_sha256!==digest(retained.regional_soil_context))fail();
  inputs.regional_soil_context=retained.regional_soil_context;
 }else if(mode==="REPLAY"&&(retained?.regional_soil_context_sha256||selection?.some(r=>r.role==="independent.public_soil_grid_reference")))fail();
 if(resolved){
  if(typeof resolved.assertCurrent!=="function")fail();
  resolved.assertCurrent();
  if(!inputs||typeof inputs!=="object"||Array.isArray(inputs)||Object.keys(inputs).some(k=>!["sowing","nitrogen","phosphorus_potassium","irrigation","regional_soil_context"].includes(k))||JSON.stringify(inputs).length>262144)fail();
  verifyInputs(inputs,selection!,trace,p,evidence as RecordValue);
 }
 const input_sha256=digest(inputs);
 if(retained&&input_sha256!==retained.input_sha256)fail();
 const e=evidence as RecordValue,mcft=(trace as any)?.mcft;
 // The existing ADR composition owns all candidate construction. The regional
 // SoilGrids object is persisted as a model-only context, never as an input
 // parameter or a substitute for measured root-zone support.
 const {regional_soil_context:regionalSoilContext,...agronomyInputs}=inputs;
 const exactAgronomyInputs={...agronomyInputs,irrigation:agronomyInputs.irrigation??{scope:mcft?.scope,context:null}};
 let result=effectiveAdapter.compute(p,e,exactAgronomyInputs,tablePin);
 // New specialist methods consume the same exact source validation and
 // candidate contract. No scientific or action authority can be injected.
 if((!adapter||!resolved)&&result.candidates.length)fail();
 if(result.program_fact_id!==p.fact_id||result.season_id!==p.payload.season_id||result.production_evidence_sha256!==e.input_sha256||result.test_only!==true||result.action_authority!==false||result.production_eligible!==false||result.scientific_qualification!=="NOT_ESTABLISHED"||!Array.isArray(result.candidates)||result.candidates.some((candidate:any)=>!candidate||candidate.action_authority!==false||typeof candidate.candidate_id!=="string"||typeof candidate.source!=="string"||!Object.prototype.hasOwnProperty.call(result.results,candidate.source)||candidate.source_result_sha256!==digest((result.results as Record<string,unknown>)[candidate.source]))||new Set(result.candidates.map((candidate:any)=>candidate.candidate_id)).size!==result.candidates.length)fail();
 const {result_sha256:adapterResultHash,...adapterResultBody}=result;
 if(adapterResultHash!==digest(adapterResultBody))fail();
 // All source, scope, selection and original input digest checks above already
 // passed. Only read-only Basis replay may try the pinned previous Nmin evaluator.
 if(mode==="REPLAY"&&onHistoricalNmin&&effectiveAdapter.reconstructHistorical&&typeof retained?.result_sha256==="string"&&digest(result)!==retained.result_sha256){
  const historical=effectiveAdapter.reconstructHistorical(p,e,exactAgronomyInputs,tablePin);
  if(digest(historical)===retained.result_sha256&&digest(historical.results.nitrogen)!==digest(result.results.nitrogen)){
   result=historical;onHistoricalNmin();
  }
 }
 const saved={selection,input_sha256,result,result_sha256:digest(result),
  ...(regionalSoilContext?{regional_soil_context:regionalSoilContext,regional_soil_context_sha256:digest(regionalSoilContext)}:{})};
 if(yieldForIrrigation){if(cooperateCurrentHost)await cooperateCurrentHost();else await new Promise<void>(resume=>setImmediate(resume));}
 resolved?.assertCurrent();
 // Private current service callback only. Never append raw source inputs to
 // the returned/persisted Basis or ordinary manager preview.
 if(mode==='CURRENT'&&onCurrentNitrogenInputs&&resolved)onCurrentNitrogenInputs(structuredClone(inputs.nitrogen));
 if(mode==='CURRENT'&&onCurrentWorkInputs&&resolved)onCurrentWorkInputs(structuredClone({nitrogen:inputs.nitrogen,sowing:inputs.sowing,phosphorus_potassium:inputs.phosphorus_potassium}));
 return saved;
}
