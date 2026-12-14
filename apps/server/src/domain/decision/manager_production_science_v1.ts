// Consume ADR's byte-identical TEST_ONLY references. This module owns no
// field applicability, source permission, model calibration or dispatch.
import {evaluateNlGrainMaizeSowingV1} from "../agronomy/nl-grain-maize-sowing-v1.mjs";
import {evaluateNlMaizeNReferenceV1} from "../agronomy/nl-maize-n-reference-v1.mjs";
import {evaluateMaizeIrrigationReferenceV1} from "../agronomy/maize-irrigation-reference-v1.mjs";
import {digest} from "../field/soil_csv_p2_v1.js";
import type {ManagerAuthorityV1} from "../../auth/manager_authority_v1.js";
import type {ProgramFactV1} from "../program/manager_field_program_v1.js";
import {ProgramHoldV1} from "../program/manager_field_program_v1.js";
type RecordValue=Record<string,any>;
export type ScienceSourceSelectionV1=ReadonlyArray<{role:string;ref:string;sha256:string}>;
type Inputs={sowing?:{site?:RecordValue|null;seed_quality?:RecordValue|null;conditions?:RecordValue[]};nitrogen?:{site?:RecordValue|null;history?:RecordValue|null;soil?:RecordValue|null;credits?:RecordValue|null;stage?:RecordValue|null;fertilizer?:RecordValue|null};irrigation?:RecordValue|null};
// Only the existing trusted server composition can resolve original inputs.
// The reader MUST independently authorize each exact source, verify its
// semantics/content hash and return a current rights check; never browser data.
// REPLAY must return the original selection, not latest source versions.
export type ProductionScienceReaderV1=(a:ManagerAuthorityV1,p:ProgramFactV1,evidence:unknown,trace:unknown,mode:"CAPTURE"|"REPLAY",selection?:ScienceSourceSelectionV1)=>Promise<{inputs:Inputs;selection:ScienceSourceSelectionV1;assertCurrent:()=>void}|null>;
const sha=(x:unknown)=>typeof x==="string"&&/^(sha256:)?[a-f0-9]{64}$/.test(x);
const sameHash=(a:unknown,b:unknown)=>sha(a)&&sha(b)&&String(a).replace(/^sha256:/,"")===String(b).replace(/^sha256:/,"");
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
function verifyInputs(i:Inputs,refs:ScienceSourceSelectionV1,trace:any){
 for(const k of ["site","seed_quality"] as const)selected(refs,"sowing."+k,i.sowing?.[k]);
 for(const [idx,c] of (i.sowing?.conditions??[]).entries())selected(refs,"sowing.conditions."+idx,c);
 for(const k of ["site","history","soil","credits","stage","fertilizer"] as const)selected(refs,"nitrogen."+k,i.nitrogen?.[k]);
 const c=i.irrigation;
 if(!c)return;
 const m=trace?.mcft;
 if(!m||!scopeKeys.every(k=>c.scope?.[k]===m.scope?.[k])||c.state_ref?.ref!==m.state_record?.object_ref||!sameHash(c.state_ref?.hash,m.state_record?.object_hash)||c.forecast_ref?.ref!==m.forecast_record?.object_ref||!sameHash(c.forecast_ref?.hash,m.forecast_record?.object_hash))fail();
 for(const k of ["state_ref","forecast_ref","hydraulic_support_ref"])selected(refs,"irrigation."+k,c[k],"object");
 if(Array.isArray(c.daily_points))for(const [idx,day] of c.daily_points.entries())for(const k of ["stage_ref","kc_ref","et0_ref","depletion_ref"])selected(refs,"irrigation.daily."+idx+"."+k,day?.[k],"object");
}
export async function evaluateProductionScienceV1(a:ManagerAuthorityV1,p:ProgramFactV1,evidence:unknown,trace:unknown,reader?:ProductionScienceReaderV1,retained?:{selection:ScienceSourceSelectionV1|null;input_sha256:string}){
 // Never replace an old missing-source snapshot with a new source on replay.
 const resolved=retained?.selection===null?null:await reader?.(a,p,evidence,trace,retained?"REPLAY":"CAPTURE",retained?.selection??undefined)??null;
 if(retained?.selection&&!resolved)fail();
 const selection=resolved?validateSelection(resolved.selection):null;
 if(retained&&digest(selection)!==digest(retained.selection))fail();
 const inputs=resolved?.inputs??{};
 if(resolved){
  if(typeof resolved.assertCurrent!=="function")fail();
  resolved.assertCurrent();
  if(!inputs||typeof inputs!=="object"||Array.isArray(inputs)||Object.keys(inputs).some(k=>!["sowing","nitrogen","irrigation"].includes(k))||JSON.stringify(inputs).length>262144)fail();
  verifyInputs(inputs,selection!,trace);
 }
 const input_sha256=digest(inputs);
 if(retained&&input_sha256!==retained.input_sha256)fail();
 const e=evidence as RecordValue,mcft=(trace as any)?.mcft;
 const sowing=evaluateNlGrainMaizeSowingV1({test_only:true,program:p,evidence:e,site:inputs.sowing?.site??null,seed_quality:inputs.sowing?.seed_quality??null,conditions:inputs.sowing?.conditions??[]});
 const nitrogen=evaluateNlMaizeNReferenceV1({test_only:true,program:p,evidence:e,site:inputs.nitrogen?.site??null,history:inputs.nitrogen?.history??null,soil:inputs.nitrogen?.soil??null,credits:inputs.nitrogen?.credits??null,stage:inputs.nitrogen?.stage??null,fertilizer:inputs.nitrogen?.fertilizer??null});
 const irrigation=evaluateMaizeIrrigationReferenceV1({test_only:true,program:p,scope:mcft?.scope,decision_cutoff:e?.decision_cutoff,context:inputs.irrigation??null});
 const f=inputs.nitrogen?.fertilizer;
 // A scientific rate without an exact named mineral product is not a
 // commodity requirement. Compound allocation and gross irrigation stay null.
 const product_label=nitrogen.refs?.fertilizer&&typeof f?.product_label==="string"&&f.product_label.trim()===f.product_label&&f.product_label.length>0&&f.product_label.length<=256?f.product_label:null;
 const result={semantics:"EXACT_ADR_TEST_ONLY_REFERENCE_NOT_FIELD_PRESCRIPTION",program_fact_id:p.fact_id,evidence_sha256:e?.input_sha256??null,selection,input_sha256,sowing,nitrogen,irrigation,nitrogen_product_label:product_label,test_only:true,production_eligible:false,action_authority:false};
 resolved?.assertCurrent();
 return {...result,result_sha256:digest(result)};
}
