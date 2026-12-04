// Public historical land reference only. No crop-season, ownership or scientific promotion.
import {sha256,digest} from '../domain/field/soil_csv_p2_v1.js';
import {validManagerPolygonV1} from '../domain/field/manager_polygon_v1.js';
export const PDOK_CROP_ID='25281db9-db71-5965-94f3-e591ada7c278';
export const PDOK_CROP_URL='https://api.pdok.nl/rvo/gewaspercelen/ogc/v1/collections/brpgewas/items/'+PDOK_CROP_ID;
type Scope={tenant_id:string;project_id:string;group_id:string;field_id:string};
const keys=['tenant_id','project_id','group_id','field_id'] as const;
export function parsePdokHistoricalCropReferenceV1(raw:Buffer,receiptRaw:Buffer,expectedSha:string){
 if(!raw.length||raw.length>1000000||!receiptRaw.length||receiptRaw.length>16384||!/^[a-f0-9]{64}$/.test(expectedSha)||sha256(raw)!==expectedSha)throw Error('PDOK_CROP_SOURCE_BYTES');
 const decoder=new TextDecoder('utf-8',{fatal:true}),f=JSON.parse(decoder.decode(raw)),receipt=JSON.parse(decoder.decode(receiptRaw)),p=f?.properties;
 if(f?.type!=='Feature'||f.id!==PDOK_CROP_ID||p?.category!=='Bouwland'||p.jaar!==2025||p.gewascode!==259||p.status!=='Definitief'||typeof p.gewas!=='string'||!p.gewas.trim()||p.gewas.length>100||/[\x00-\x1f\x7f]/.test(p.gewas)||!validManagerPolygonV1(f.geometry))throw Error('PDOK_CROP_SOURCE_IDENTITY');
 const geometrySha=sha256(JSON.stringify(f.geometry)),retrieved=Date.parse(receipt?.retrieved_at);
 if(receipt?.source!=='RVO BRP Gewaspercelen / PDOK'||receipt.source_url!==PDOK_CROP_URL||receipt.license!=='Public Domain Mark 1.0'||receipt.source_field_id!==f.id||receipt.source_year!==p.jaar||receipt.crop!==p.gewas||receipt.crop_code!==p.gewascode||receipt.source_status!==p.status||receipt.raw_sha256!==expectedSha||receipt.geometry_sha256!==geometrySha||receipt.binding_kind!=='LOCAL_PUBLIC_HISTORICAL_REFERENCE_FIELD_ONLY'||receipt.geox_field_id!=='field_geox_e2e01_001'||receipt.ownership_or_current_crop_claim!==false||!Number.isFinite(retrieved)||retrieved>Date.now())throw Error('PDOK_CROP_RECEIPT_MISMATCH');
 return {source:'PDOK_RVO_BRP_HISTORICAL_PARCEL' as const,source_url:PDOK_CROP_URL,source_field_id:f.id as string,source_year:p.jaar as number,crop_label:p.gewas as string,crop_code:p.gewascode as number,source_status:p.status as 'Definitief',license:'Public Domain Mark 1.0' as const,source_sha256:'sha256:'+expectedSha,geometry_sha256:'sha256:'+geometrySha,geometry_digest:digest({type:f.geometry.type,coordinates:f.geometry.coordinates}),retrieved_at:new Date(retrieved).toISOString(),current_crop_authority:false as const,ownership_authority:false as const,scientific_qualification:'NOT_ESTABLISHED' as const,action_authority:false as const};
}
export type PdokHistoricalCropReferenceV1=ReturnType<typeof parsePdokHistoricalCropReferenceV1>;
export type PdokHistoricalCropBindingV1={scope:Scope;archive:PdokHistoricalCropReferenceV1};
export function bindPdokHistoricalCropReferenceV1(binding:PdokHistoricalCropBindingV1,scope:Scope,geometry:unknown){
 if(!keys.every(k=>binding.scope[k]===scope[k])||!validManagerPolygonV1(geometry))return null;
 const g=geometry as {type:string;coordinates:unknown};
 if(digest({type:g.type,coordinates:g.coordinates})!==binding.archive.geometry_digest)return null;
 const {geometry_digest,...visible}=binding.archive;return {...visible,spatial_binding:'EXACT_RECORDED_POLYGON' as const};
}
