/**
 * Trusted, source-reviewed adapter definitions. Only code shipped by the
 * specialist maintainers enters this catalogue; Registry manifests can select
 * a definition but cannot install code or widen its scientific applicability.
 *
 * Add a reviewed adapter in its own specialist package and supply its
 * immutable metadata here (never in manager pages or the FOP plan schema).
 */
export type CropMethodKindV1 = "thermal_method_id" | "reviewed_sowing_adapter" | "production_science_adapter";
export type ReviewedCropMethodV1 = Readonly<{
  kind: CropMethodKindV1;
  id: string;
  crops: readonly string[];
  products?: readonly string[];
  default_for?: readonly string[];
  label: string;
  unit?: string;
}>;
export const CROP_THERMAL_METHOD_V1 = "CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1";
export const REVIEWED_CROP_METHODS_V1: readonly ReviewedCropMethodV1[] = Object.freeze([
  Object.freeze({kind:"thermal_method_id",id:CROP_THERMAL_METHOD_V1,crops:Object.freeze(["CORN"]),default_for:Object.freeze(["CORN"]),label:"玉米积温参考",unit:"GDU（°F·日，Base 50）"}),
  Object.freeze({kind:"reviewed_sowing_adapter",id:"NL_GRAIN_MAIZE_REVIEWED_SOWING_V1",crops:Object.freeze(["CORN"]),products:Object.freeze(["GRAIN_MAIZE"]),default_for:Object.freeze(["CORN"]),label:"荷兰籽粒玉米播种评价"}),
  Object.freeze({kind:"production_science_adapter",id:"EXISTING_PRODUCTION_SCIENCE_READER_V1",crops:Object.freeze(["CORN","SOYBEAN"]),default_for:Object.freeze(["CORN"]),label:"现有农业科学评价服务"}),
  Object.freeze({kind:"production_science_adapter",id:"SOYBEAN_ESTABLISHMENT_RETAINED_REFERENCE_V1",crops:Object.freeze(["SOYBEAN"]),products:Object.freeze(["SOYBEAN_GRAIN"]),default_for:Object.freeze(["SOYBEAN"]),label:"大豆独立已有科学参考"}),
] as const);
export const normalizeCropMethodCodeV1=(code:string)=>{const n=code.toUpperCase();return n==="MAIZE"?"CORN":n;};
export function resolveReviewedCropMethodV1(kind:CropMethodKindV1,id:unknown,crop:string,methods:readonly ReviewedCropMethodV1[]=REVIEWED_CROP_METHODS_V1){
  const code=normalizeCropMethodCodeV1(crop);
  const matches=methods.filter(m=>m.kind===kind&&m.id===id);
  if(matches.length!==1||!matches[0].crops.includes(code))return null;
  return matches[0];
}
export function defaultReviewedCropMethodV1(kind:CropMethodKindV1,crop:string,methods:readonly ReviewedCropMethodV1[]=REVIEWED_CROP_METHODS_V1){
  const code=normalizeCropMethodCodeV1(crop);
  const matches=methods.filter(m=>m.kind===kind&&m.default_for?.includes(code)&&m.crops.includes(code));
  return matches.length===1&&resolveReviewedCropMethodV1(kind,matches[0].id,code,methods)?matches[0].id:null;
}
export function reviewedCropProductMethodAllowedV1(kind:CropMethodKindV1,id:unknown,crop:string,product:string|null|undefined){
  const method=resolveReviewedCropMethodV1(kind,id,crop);
  return !!method&&(!method.products||!!product&&method.products.includes(product));
}
