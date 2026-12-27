// Trusted specialist adapters for the existing normalized Basis inputs and
// measure-candidate result contract. The crop Registry selects an immutable
// method ID; it does not supply executable code, source rights or science.
import {computeManagerProductionScienceReferenceV1,computeManagerSoybeanEstablishmentReferenceV1,reconstructManagerHistoricalNminReferenceV1,resolveManagerTable36Pin} from "../agronomy/manager-production-science-reference-v1.mjs";
import {resolveReviewedCropMethodV1} from "../../../../../packages/crop-skills/src/index.js";
export const LEGACY_PRODUCTION_METHOD_V1="EXISTING_PRODUCTION_SCIENCE_READER_V1";
export type ManagerProductionScienceAdapterV1={
 compute:typeof computeManagerProductionScienceReferenceV1;
 publicationPin?:typeof resolveManagerTable36Pin;
 reconstructHistorical?:typeof reconstructManagerHistoricalNminReferenceV1;
};
export const legacyProductionAdapterV1:ManagerProductionScienceAdapterV1=Object.freeze({
 compute:computeManagerProductionScienceReferenceV1,publicationPin:resolveManagerTable36Pin,reconstructHistorical:reconstructManagerHistoricalNminReferenceV1,
});
export const managerReviewedProductionAdaptersV1:Readonly<Record<string,ManagerProductionScienceAdapterV1>>=Object.freeze({
 [LEGACY_PRODUCTION_METHOD_V1]:legacyProductionAdapterV1,
 "SOYBEAN_ESTABLISHMENT_RETAINED_REFERENCE_V1":Object.freeze({compute:computeManagerSoybeanEstablishmentReferenceV1}),
});
export function resolveManagerProductionScienceAdapterV1(crop:string,method:unknown){
 const definition=resolveReviewedCropMethodV1("production_science_adapter",method,crop);
 return definition&&Object.prototype.hasOwnProperty.call(managerReviewedProductionAdaptersV1,definition.id)?managerReviewedProductionAdaptersV1[definition.id]:null;
}
