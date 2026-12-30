/**
 * Declarative crop capabilities. These descriptors describe crop/product identity
 * and select existing, reviewed adapters. They are not executable plugins and
 * never confer scientific qualification or observation/actuation authority.
 */
export const CROP_SKILL_CAPABILITY_V1 = "MANAGER_CROP_DESCRIPTOR_V1";
import {CROP_THERMAL_METHOD_V1,REVIEWED_CROP_METHODS_V1,defaultReviewedCropMethodV1,resolveReviewedCropMethodV1,normalizeCropMethodCodeV1,type CropMethodKindV1,type ReviewedCropMethodV1} from "./reviewed-methods-v1.js";
export {CROP_THERMAL_METHOD_V1,REVIEWED_CROP_METHODS_V1,resolveReviewedCropMethodV1,reviewedCropProductMethodAllowedV1,type CropMethodKindV1,type ReviewedCropMethodV1} from "./reviewed-methods-v1.js";
export type CropHarvestProductV1 = { product_type:string; label:string };
export type CropSkillDescriptorV1 = {
  crop_code:string; label:string; products:CropHarvestProductV1[];
  thermal_method_id:string|null;
  reviewed_sowing_adapter:string|null;
  production_science_adapter:string|null;
};
// Reviewed implementation compatibility is independent of product/crop
// descriptors. A newly registered crop may select a method only if the
// method's own reviewed domain admits it. Credentials, source qualification,
// cultivar and product semantics remain in each specialist evaluator.
export function reviewedCropMethodAllowedV1(kind:CropMethodKindV1,method:unknown,crop:string){
  return !!resolveReviewedCropMethodV1(kind,method,crop);
}
export type CropSkillSnapshotV1 = CropSkillDescriptorV1 & {
  skill_id:string; version:string; definition_fact_id:string|null; binding_fact_id:string|null;
  semantics:"MANAGER_CROP_CAPABILITY_DESCRIPTOR_NOT_SCIENTIFIC_AUTHORITY";
};
const id=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const label=(v:unknown):v is string=>typeof v==="string"&&v.trim()===v&&v.length>0&&v.length<=100&&!/[\x00-\x1f\x7f]/u.test(v);
export const normalizeCropSkillCodeV1=normalizeCropMethodCodeV1;
export const BUILTIN_CROP_DESCRIPTORS_V1:readonly CropSkillSnapshotV1[]=[
  {crop_code:"CORN",label:"玉米",products:[{product_type:"GRAIN_MAIZE",label:"籽粒玉米"},{product_type:"SILAGE_MAIZE",label:"青贮玉米"}],thermal_method_id:CROP_THERMAL_METHOD_V1,reviewed_sowing_adapter:"NL_GRAIN_MAIZE_REVIEWED_SOWING_V1",production_science_adapter:"EXISTING_PRODUCTION_SCIENCE_READER_V1",skill_id:"geox.crop.corn",version:"1",definition_fact_id:null,binding_fact_id:null,semantics:"MANAGER_CROP_CAPABILITY_DESCRIPTOR_NOT_SCIENTIFIC_AUTHORITY"},
  {crop_code:"SOYBEAN",label:"大豆",products:[{product_type:"SOYBEAN_GRAIN",label:"大豆籽粒"}],thermal_method_id:null,reviewed_sowing_adapter:null,production_science_adapter:"SOYBEAN_ESTABLISHMENT_RETAINED_REFERENCE_V1",skill_id:"geox.crop.soybean",version:"2",definition_fact_id:null,binding_fact_id:null,semantics:"MANAGER_CROP_CAPABILITY_DESCRIPTOR_NOT_SCIENTIFIC_AUTHORITY"},
  {crop_code:"WHEAT",label:"小麦",products:[{product_type:"WHEAT_GRAIN",label:"小麦籽粒"}],thermal_method_id:null,reviewed_sowing_adapter:null,production_science_adapter:null,skill_id:"geox.crop.wheat",version:"1",definition_fact_id:null,binding_fact_id:null,semantics:"MANAGER_CROP_CAPABILITY_DESCRIPTOR_NOT_SCIENTIFIC_AUTHORITY"},
];
/** Seed label identity only: compare explicit OCR text with the existing
 * canonical crop-code aliases and descriptive labels, including registered
 * crop descriptors. Exact names only; collisions and unknowns fail closed.
 * This does not resolve a variety or grant scientific applicability. */
export function seedLabelCropIdentityMatchesV1(hints:readonly string[],crop:string,descriptors:readonly Pick<CropSkillDescriptorV1,"crop_code"|"label">[]=[]):boolean{
  const expected=normalizeCropSkillCodeV1(crop.trim());
  const key=(v:string)=>{
    const t=v.trim().normalize("NFC");
    return /^[\p{Script=Han}\s]+$/u.test(t)?t.replace(/\s+/g,""):t.toUpperCase();
  };
  const catalog=[...BUILTIN_CROP_DESCRIPTORS_V1,...descriptors];
  return hints.length>0&&hints.every(hint=>{
    if(typeof hint!=="string"||!hint.trim())return false;
    const normalized=normalizeCropSkillCodeV1(hint.trim());
    const codes=new Set<string>();
    // An unregistered, explicitly chosen custom crop code remains comparable.
    if(normalized===expected)codes.add(expected);
    for(const d of catalog){
      const code=normalizeCropSkillCodeV1(d.crop_code);
      if(code===normalized||key(d.label)===key(hint))codes.add(code);
    }
    return codes.size===1&&codes.has(expected);
  });
}

export const builtinCropSkillV1=(code:string)=>BUILTIN_CROP_DESCRIPTORS_V1.find(d=>d.crop_code===normalizeCropSkillCodeV1(code))??null;
export function cropThermalReferencesChangedV1(active:CropSkillSnapshotV1|null|undefined,saved:{thermal_method_id:string|null}|undefined,crop:string):boolean{
  const original=saved??builtinCropSkillV1(crop);
  return !!active?.definition_fact_id&&(!original||active.thermal_method_id!==original.thermal_method_id);
}
export function cropScienceReferencesChangedV1(active:CropSkillSnapshotV1|null|undefined,saved:CropSkillSnapshotV1|undefined,crop:string):boolean{
  const original=saved??builtinCropSkillV1(crop);
  return !!active?.definition_fact_id&&(!original||active.production_science_adapter!==original.production_science_adapter||active.reviewed_sowing_adapter!==original.reviewed_sowing_adapter);
}

// A manifest stored in an existing skill_definition_v1 binding_conditions
// namespace is data only. Registered products cannot reuse a different crop's
// legacy scientific commodity identities. Scientific adapters are independently
// pinned to reviewed code and exact commodity eligibility; no user data can
// add an implementation or claim a new qualified scientific method.
export function parseRegisteredCropDescriptorV1(input:unknown,crop:string,reviewedMethods:readonly ReviewedCropMethodV1[]=REVIEWED_CROP_METHODS_V1):CropSkillDescriptorV1|null{
  if(!input||typeof input!=="object"||Array.isArray(input))return null;
  const v=input as Record<string,unknown>,code=normalizeCropSkillCodeV1(crop);
  if(!id(v.crop_code)||normalizeCropSkillCodeV1(v.crop_code)!==code||!label(v.label)||!Array.isArray(v.products)||v.products.length<1||v.products.length>16||Object.keys(v).some(k=>!["crop_code","label","products","methods"].includes(k)))return null;
  const reserved=new Map(BUILTIN_CROP_DESCRIPTORS_V1.flatMap(d=>d.products.map(p=>[p.product_type,d.crop_code] as const)));
  const products:CropHarvestProductV1[]=[];
  for(const p of v.products){
    if(!p||typeof p!=="object"||Array.isArray(p)||Object.keys(p).some(k=>!["product_type","label"].includes(k))||!id(p.product_type)||!label(p.label)||products.some(x=>x.product_type===p.product_type)||reserved.has(p.product_type)&&reserved.get(p.product_type)!==code)return null;
    products.push({product_type:p.product_type,label:p.label});
  }
  // This is the reviewed implementation catalogue, not a manifest-provided
  // algorithm. Explicit selection can narrow it, never extend eligibility.
  const keys:readonly CropMethodKindV1[]=["thermal_method_id","reviewed_sowing_adapter","production_science_adapter"];
  const selected={thermal_method_id:null,reviewed_sowing_adapter:null,production_science_adapter:null} as Pick<CropSkillDescriptorV1,CropMethodKindV1>;
  for(const k of keys)selected[k]=defaultReviewedCropMethodV1(k,code,reviewedMethods);
  if(v.methods!==undefined){
    if(!v.methods||typeof v.methods!=="object"||Array.isArray(v.methods))return null;
    const methods=v.methods as Record<string,unknown>;
    if(Object.keys(methods).length!==keys.length||keys.some(k=>!(k in methods)||methods[k]!==null&&!resolveReviewedCropMethodV1(k,methods[k],code,reviewedMethods)))return null;
    for(const k of keys)selected[k]=methods[k] as string|null;
    if(selected.reviewed_sowing_adapter&&!selected.production_science_adapter)return null;
  }
  return {crop_code:code,label:v.label,products,...selected};
}
