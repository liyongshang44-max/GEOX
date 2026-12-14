// Official regional map reference only; never a field sample or model input.
import {sha256,insidePolygon} from '../domain/field/soil_csv_p2_v1.js';
import {validManagerPolygonV1} from '../domain/field/manager_polygon_v1.js';
import {computeGeometryCentroidV1} from './weather_provider_v1.js';
export const BRO_MAP_URL='https://service.pdok.nl/tno/bro-bodemkaart/wms/v1_0?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=soilarea&QUERY_LAYERS=soilarea&STYLES=&CRS=CRS%3A84&BBOX=4.372915%2C51.491296%2C4.382915%2C51.501296&WIDTH=101&HEIGHT=101&I=50&J=50&FORMAT=image%2Fpng&INFO_FORMAT=application%2Fjson&FEATURE_COUNT=5';
export const BRO_CAP_URL='https://service.pdok.nl/tno/bro-bodemkaart/wms/v1_0?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetCapabilities';
export const BRO_POINT={longitude:4.377915,latitude:51.496296} as const;
export const BRO_ORIGINAL_HASHES={raw:'173280fb6fc575570afb5644318756adfba62f4302978880ab71f6b1743e1cbd',capabilities:'f8a4ced07429ea0ce9a51c2bf29aa1ecbc11027c63bb5e688b705b4ad32b6d69',receipt:'23497c367d42b51aab2a456d2135acb1c637f66218decbbc1e3ab4f571e535ec'};
const text=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=256&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);
export function parseBroPublicSoilReferenceV1(raw:Buffer,capabilities:Buffer,receiptRaw:Buffer,expected:{raw:string;capabilities:string;receipt:string},query:{url:string;point:{longitude:number;latitude:number}}={url:BRO_MAP_URL,point:{...BRO_POINT}}){
 for(const [bytes,hash,max] of [[raw,expected.raw,2000000],[capabilities,expected.capabilities,2000000],[receiptRaw,expected.receipt,16384]] as const){if(!bytes.length||bytes.length>max||!/^[a-f0-9]{64}$/.test(hash)||sha256(bytes)!==hash)throw Error('BRO_SOURCE_BYTES');}
 const decoder=new TextDecoder('utf-8',{fatal:true}),j=JSON.parse(decoder.decode(raw)),receipt=JSON.parse(decoder.decode(receiptRaw));
 const retrieved=Date.parse(receipt?.retrieved_at);
 if(receipt?.source!=='BRO Bodemkaart SGM / TNO / PDOK'||receipt.license!=='CC BY 4.0'||receipt.source_url!==query.url||receipt.capabilities_url!==BRO_CAP_URL||receipt.raw_sha256!==expected.raw||receipt.capabilities_sha256!==expected.capabilities||receipt.content_type!=='application/json'||receipt.advertised_format!=='application/json'||receipt.layer!=='soilarea'||receipt.query_point?.longitude!==query.point.longitude||receipt.query_point?.latitude!==query.point.latitude||receipt.spatial_support!=='PUBLIC_REFERENCE_POINT_LOOKUP_NOT_PARCEL_COVERAGE'||receipt.field_measurement!==false||receipt.scientific_qualification!=='NOT_ESTABLISHED'||receipt.action_authority!==false||!Number.isFinite(retrieved)||retrieved>Date.now())throw Error('BRO_RECEIPT_MISMATCH');
 if(j?.type!=='FeatureCollection'||j.crs?.type!=='name'||j.crs?.properties?.name!=='urn:ogc:def:crs:OGC:1.3:CRS84'||!Array.isArray(j.features)||j.features.length!==1)throw Error('BRO_FEATURE_AMBIGUOUS');
 const f=j.features[0],p=f?.properties;
 if(f?.type!=='Feature'||!text(f.id)||!validManagerPolygonV1(f.geometry)||!insidePolygon(query.point.longitude,query.point.latitude,f.geometry)||!p||![p.soilcode,p.first_soilcode,p.first_soilname,p.normal_soilprofile_code,p.normal_soilprofile_name,p.maparea_id,p.maparea_collection,p.soilslope].every(text))throw Error('BRO_FEATURE_INVALID');
 return {source:'BRO_SGM_REGIONAL_SOIL_MAP' as const,source_url:query.url,source_sha256:'sha256:'+expected.raw,capabilities_sha256:'sha256:'+expected.capabilities,receipt_sha256:'sha256:'+expected.receipt,retrieved_at:new Date(retrieved).toISOString(),license:'CC BY 4.0' as const,query_point:{...query.point},feature_id:f.id as string,maparea_id:p.maparea_id as string,soil_code:p.soilcode as string,first_soil_code:p.first_soilcode as string,first_soil_name:p.first_soilname as string,profile_code:p.normal_soilprofile_code as string,profile_name:p.normal_soilprofile_name as string,map_collection:p.maparea_collection as string,slope_record:p.soilslope as string,spatial_support:'PUBLIC_REFERENCE_POINT_LOOKUP_NOT_PARCEL_COVERAGE' as const,field_measurement:false as const,scientific_qualification:'NOT_ESTABLISHED' as const,action_authority:false as const};
}
export type BroPublicSoilReferenceV1=ReturnType<typeof parseBroPublicSoilReferenceV1>;
export function bindBroPublicSoilReferenceV1(archive:BroPublicSoilReferenceV1,geometry:unknown){
 return validManagerPolygonV1(geometry)&&insidePolygon(archive.query_point.longitude,archive.query_point.latitude,geometry)?archive:null;
}

// Current regional map acquisition reuses the original BRO source and parser.
 // Caller owns current scope, region routing and independent source-use rights.
 // The response is only a regional map point reference. No persistent source
 // grant, raw-object writer, field sample or scientifically qualified site.
export async function readCurrentBroPublicSoilReferenceV1(geometry:unknown,assertCurrent:()=>Promise<void>|void,fetcher:typeof fetch=fetch){
 if(!validManagerPolygonV1(geometry))throw Error('BRO_CURRENT_BOUNDARY_REQUIRED');
 const p=computeGeometryCentroidV1(geometry),round=(n:number)=>Number(n.toFixed(6));
 if(!p)throw Error('BRO_CURRENT_POINT_REQUIRED');
 const point={longitude:round(p.longitude),latitude:round(p.latitude)};
 if(!insidePolygon(point.longitude,point.latitude,geometry))throw Error('BRO_CURRENT_POINT_OUTSIDE');
 const url=new URL(BRO_MAP_URL);
 url.searchParams.set('BBOX',[point.longitude-.005,point.latitude-.005,point.longitude+.005,point.latitude+.005].map(n=>n.toFixed(6)).join(','));
 const read=async(u:string,json:boolean)=>{
  await assertCurrent();
  const response=await fetcher(u,{redirect:'error',signal:AbortSignal.timeout(10000),headers:{accept:json?'application/json':'application/xml,text/xml'}});
  if(!response.ok||!response.body||!(json?/^application\/json(?:;|$)/i:/(?:xml|vnd\.ogc\.wms_xml)/i).test(response.headers.get('content-type')??''))throw Error('BRO_CURRENT_PROVIDER_UNAVAILABLE');
  const stream=response.body.getReader(),chunks:Buffer[]=[];let size=0;
  try{for(;;){const {done,value}=await stream.read();if(done)break;size+=value.byteLength;if(size>2_000_000)throw Error('BRO_CURRENT_RESPONSE_SIZE');chunks.push(Buffer.from(value));}}
  finally{await stream.cancel().catch(()=>{});}
  if(size<1)throw Error('BRO_CURRENT_RESPONSE_EMPTY');
  await assertCurrent();return Buffer.concat(chunks,size);
 };
 const cap=await read(BRO_CAP_URL,false),xml=new TextDecoder('utf-8',{fatal:true}).decode(cap);
 // The known regional layer must still advertise the fixed query format/CRS.
 if(!/<(?:[A-Za-z0-9_-]+:)?Name>\s*soilarea\s*<\//.test(xml)||!/<(?:[A-Za-z0-9_-]+:)?Format>\s*application\/json\s*<\//.test(xml)||!xml.includes('CRS:84'))throw Error('BRO_CURRENT_CAPABILITIES_CHANGED');
 const raw=await read(url.href,true),retrieved_at=new Date().toISOString();
 const raw_sha256=sha256(raw),capabilities_sha256=sha256(cap);
 const receipt=Buffer.from(JSON.stringify({source:'BRO Bodemkaart SGM / TNO / PDOK',license:'CC BY 4.0',source_url:url.href,capabilities_url:BRO_CAP_URL,raw_sha256,capabilities_sha256,content_type:'application/json',advertised_format:'application/json',layer:'soilarea',query_point:point,spatial_support:'PUBLIC_REFERENCE_POINT_LOOKUP_NOT_PARCEL_COVERAGE',field_measurement:false,scientific_qualification:'NOT_ESTABLISHED',action_authority:false,retrieved_at}));
 const result=parseBroPublicSoilReferenceV1(raw,cap,receipt,{raw:raw_sha256,capabilities:capabilities_sha256,receipt:sha256(receipt)},{url:url.href,point});
 await assertCurrent();return result;
}
