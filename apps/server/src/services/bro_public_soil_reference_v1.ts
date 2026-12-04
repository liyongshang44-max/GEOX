// Official regional map reference only; never a field sample or model input.
import {sha256,insidePolygon} from '../domain/field/soil_csv_p2_v1.js';
import {validManagerPolygonV1} from '../domain/field/manager_polygon_v1.js';
export const BRO_MAP_URL='https://service.pdok.nl/tno/bro-bodemkaart/wms/v1_0?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=soilarea&QUERY_LAYERS=soilarea&STYLES=&CRS=CRS%3A84&BBOX=4.372915%2C51.491296%2C4.382915%2C51.501296&WIDTH=101&HEIGHT=101&I=50&J=50&FORMAT=image%2Fpng&INFO_FORMAT=application%2Fjson&FEATURE_COUNT=5';
export const BRO_CAP_URL='https://service.pdok.nl/tno/bro-bodemkaart/wms/v1_0?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetCapabilities';
export const BRO_POINT={longitude:4.377915,latitude:51.496296} as const;
export const BRO_ORIGINAL_HASHES={raw:'173280fb6fc575570afb5644318756adfba62f4302978880ab71f6b1743e1cbd',capabilities:'f8a4ced07429ea0ce9a51c2bf29aa1ecbc11027c63bb5e688b705b4ad32b6d69',receipt:'23497c367d42b51aab2a456d2135acb1c637f66218decbbc1e3ab4f571e535ec'};
const text=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=256&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);
export function parseBroPublicSoilReferenceV1(raw:Buffer,capabilities:Buffer,receiptRaw:Buffer,expected:{raw:string;capabilities:string;receipt:string}){
 for(const [bytes,hash,max] of [[raw,expected.raw,2000000],[capabilities,expected.capabilities,2000000],[receiptRaw,expected.receipt,16384]] as const){if(!bytes.length||bytes.length>max||!/^[a-f0-9]{64}$/.test(hash)||sha256(bytes)!==hash)throw Error('BRO_SOURCE_BYTES');}
 const decoder=new TextDecoder('utf-8',{fatal:true}),j=JSON.parse(decoder.decode(raw)),receipt=JSON.parse(decoder.decode(receiptRaw));
 const retrieved=Date.parse(receipt?.retrieved_at);
 if(receipt?.source!=='BRO Bodemkaart SGM / TNO / PDOK'||receipt.license!=='CC BY 4.0'||receipt.source_url!==BRO_MAP_URL||receipt.capabilities_url!==BRO_CAP_URL||receipt.raw_sha256!==expected.raw||receipt.capabilities_sha256!==expected.capabilities||receipt.content_type!=='application/json'||receipt.advertised_format!=='application/json'||receipt.layer!=='soilarea'||receipt.query_point?.longitude!==BRO_POINT.longitude||receipt.query_point?.latitude!==BRO_POINT.latitude||receipt.spatial_support!=='PUBLIC_REFERENCE_POINT_LOOKUP_NOT_PARCEL_COVERAGE'||receipt.field_measurement!==false||receipt.scientific_qualification!=='NOT_ESTABLISHED'||receipt.action_authority!==false||!Number.isFinite(retrieved)||retrieved>Date.now())throw Error('BRO_RECEIPT_MISMATCH');
 if(j?.type!=='FeatureCollection'||j.crs?.type!=='name'||j.crs?.properties?.name!=='urn:ogc:def:crs:OGC:1.3:CRS84'||!Array.isArray(j.features)||j.features.length!==1)throw Error('BRO_FEATURE_AMBIGUOUS');
 const f=j.features[0],p=f?.properties;
 if(f?.type!=='Feature'||!text(f.id)||!validManagerPolygonV1(f.geometry)||!insidePolygon(BRO_POINT.longitude,BRO_POINT.latitude,f.geometry)||!p||![p.soilcode,p.first_soilcode,p.first_soilname,p.normal_soilprofile_code,p.normal_soilprofile_name,p.maparea_id,p.maparea_collection,p.soilslope].every(text))throw Error('BRO_FEATURE_INVALID');
 return {source:'BRO_SGM_REGIONAL_SOIL_MAP' as const,source_url:BRO_MAP_URL,source_sha256:'sha256:'+expected.raw,capabilities_sha256:'sha256:'+expected.capabilities,receipt_sha256:'sha256:'+expected.receipt,retrieved_at:new Date(retrieved).toISOString(),license:'CC BY 4.0' as const,query_point:{...BRO_POINT},feature_id:f.id as string,maparea_id:p.maparea_id as string,soil_code:p.soilcode as string,first_soil_code:p.first_soilcode as string,first_soil_name:p.first_soilname as string,profile_code:p.normal_soilprofile_code as string,profile_name:p.normal_soilprofile_name as string,map_collection:p.maparea_collection as string,slope_record:p.soilslope as string,spatial_support:'PUBLIC_REFERENCE_POINT_LOOKUP_NOT_PARCEL_COVERAGE' as const,field_measurement:false as const,scientific_qualification:'NOT_ESTABLISHED' as const,action_authority:false as const};
}
export type BroPublicSoilReferenceV1=ReturnType<typeof parseBroPublicSoilReferenceV1>;
export function bindBroPublicSoilReferenceV1(archive:BroPublicSoilReferenceV1,geometry:unknown){
 return validManagerPolygonV1(geometry)&&insidePolygon(archive.query_point.longitude,archive.query_point.latitude,geometry)?archive:null;
}
