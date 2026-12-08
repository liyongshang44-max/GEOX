// USDA AWDB hourly point observations; provider and decoder only.
// No production authority, scheduler, persistent fact writer or root-zone equivalence.
import type {ExternalEvidenceFetchRequestV1,ExternalEvidenceDecoderPortV1,ExternalEvidenceDecoderInputV1,GovernedDecodedEvidenceDraftV1} from '../mcft_cap09_external_collector_canonicalizer_v1.js';
import {HttpsExternalEvidenceTransportV1} from './https_external_evidence_transport_v1.js';

export const AWDB_HOST='wcc.sc.egov.usda.gov';
export const AWDB_BASE='https://'+AWDB_HOST+'/awdbRestApi/services/v1';
export const AWDB_SOURCE_POLICY='USDA_AWDB_PUBLIC_STATION_TEST_USE_V1';
export type AwdbStationBindingV1={stationTriplet:string;offsetHours:number;latitude:number;longitude:number;depthInches:readonly number[]};
const need=(ok:unknown,code:string)=>{if(!ok)throw Error(code);};
const iso=(s:string)=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const day=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
export function validateAwdbStationV1(b:AwdbStationBindingV1){
 need(/^\d+:[A-Z]{2}:SCAN$/.test(b.stationTriplet)&&Number.isInteger(b.offsetHours)&&b.offsetHours>=-12&&b.offsetHours<=14&&Number.isFinite(b.latitude)&&Math.abs(b.latitude)<=90&&Number.isFinite(b.longitude)&&Math.abs(b.longitude)<=180,'AWDB_STATION_BINDING');
 need(b.depthInches.length>0&&b.depthInches.length<=20&&b.depthInches.every(d=>Number.isFinite(d)&&d>0&&d<=100)&&new Set(b.depthInches).size===b.depthInches.length,'AWDB_DEPTH_BINDING');
}
export function awdbHourlyRequestV1(b:AwdbStationBindingV1,start:string,end:string,requestedAt:string,kind:'soil'|'weather'='soil'):ExternalEvidenceFetchRequestV1{
 validateAwdbStationV1(b);
 need(day(start)&&day(end)&&Date.parse(end)>=Date.parse(start)&&Date.parse(end)-Date.parse(start)<=7*86400000&&iso(requestedAt),'AWDB_BOUNDED_WINDOW');
 const u=new URL(AWDB_BASE+'/data');
 for(const [k,v] of Object.entries({stationTriplets:b.stationTriplet,elements:kind==='soil'?'SMS:*':'TAVG,TMAX,TMIN,PRCP,RHUM,SRADV,WSPDV,WDIRV,DPTP,STO:*',duration:'HOURLY',beginDate:start,endDate:end,returnFlags:'true'}))u.searchParams.set(k,v);
 return {request_id:'awdb:'+b.stationTriplet+':'+kind+':'+start+':'+end+':'+requestedAt,provider_id:'USDA_NRCS_AWDB',source_family:'SCAN_HOURLY_STATION',locator:u.toString(),allowed_final_hosts:[AWDB_HOST],use_policy_ref:AWDB_SOURCE_POLICY,requested_at:requestedAt,expected_content_type_prefixes:['application/json'],limitations:['TEST_ONLY_NO_PRODUCTION_AUTHORITY','STATION_POINT_NOT_FIELD_EQUIVALENCE']};
}
export function createAwdbHourlyTransportV1(fetch_impl?:typeof fetch,clock?:()=>Date){
 return new HttpsExternalEvidenceTransportV1({fetch_impl,clock,user_agent:'GEOX-TEST-AWDB/1',max_raw_bytes:4000000,timeout_ms:30000,require_final_path_match:true,error_prefix:'AWDB'});
}
export function awdbLocalHourToUtcV1(date:string,offsetHours:number):string{
 need(typeof date==='string'&&/^\d{4}-\d{2}-\d{2} \d{2}:00$/.test(date)&&Number.isInteger(offsetHours)&&offsetHours>=-12&&offsetHours<=14,'AWDB_LOCAL_HOUR');
 const t=Date.parse(date.replace(' ','T')+':00.000Z');
 need(Number.isFinite(t)&&new Date(t).toISOString().slice(0,16).replace('T',' ')===date,'AWDB_LOCAL_DATE');
 return new Date(t-offsetHours*3600000).toISOString();
}
type AwdbElementV1={elementCode:string;ordinal:number;heightDepth?:number;durationName:string;storedUnitCode:string;derivedData:boolean};
type AwdbValueV1={date:string;value?:number|null;qcFlag?:string|null;qaFlag?:string|null;origValue?:number|null;origQcFlag?:string|null};
export type AwdbHourlyRowV1={element:AwdbElementV1;raw:AwdbValueV1;observed_at:string};
export function parseAwdbHourlyRowsV1(bytes:Uint8Array,b:AwdbStationBindingV1,retrievedAt:string):AwdbHourlyRowV1[]{
 validateAwdbStationV1(b);need(iso(retrievedAt)&&bytes.byteLength>0&&bytes.byteLength<=4000000,'AWDB_RESPONSE_LIMIT');
 const j=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 need(Array.isArray(j)&&j.length===1&&j[0]?.stationTriplet===b.stationTriplet&&Array.isArray(j[0].data),'AWDB_STATION_IDENTITY');
 const rows:AwdbHourlyRowV1[]=[],seen=new Set<string>();
 for(const channel of j[0].data){
  const e=channel?.stationElement as AwdbElementV1;
  need(e&&typeof e.elementCode==='string'&&/^[A-Z0-9]{2,12}$/.test(e.elementCode)&&Number.isInteger(e.ordinal)&&e.ordinal>0&&e.durationName==='HOURLY'&&typeof e.storedUnitCode==='string'&&typeof e.derivedData==='boolean'&&Array.isArray(channel.values),'AWDB_ELEMENT_METADATA');
  for(const raw of channel.values as AwdbValueV1[]){
   const observed_at=awdbLocalHourToUtcV1(raw.date,b.offsetHours);
   const id=[e.elementCode,e.ordinal,e.heightDepth??'none',observed_at].join('|');
   need(!seen.has(id),'AWDB_DUPLICATE_HOUR_CHANNEL');seen.add(id);
   // Do not turn missing/sentinel/future values into observations.
   if(raw.value===null||raw.value===undefined||typeof raw.value!=='number'||!Number.isFinite(raw.value)||raw.value<=-9000||Date.parse(observed_at)>Date.parse(retrievedAt))continue;
   rows.push({element:e,raw,observed_at});
  }
 }
 return rows.sort((a,b)=>a.observed_at.localeCompare(b.observed_at)||a.element.elementCode.localeCompare(b.element.elementCode)||(a.element.heightDepth??0)-(b.element.heightDepth??0));
}
export class AwdbHourlySoilDecoderV1 implements ExternalEvidenceDecoderPortV1{
 readonly decoder_id='USDA_AWDB_SCAN_HOURLY_VWC_V1';
 readonly decoder_version='1';
 constructor(private readonly binding:AwdbStationBindingV1){validateAwdbStationV1(binding);}
 async decodeRetainedEvidence(input:ExternalEvidenceDecoderInputV1):Promise<readonly GovernedDecodedEvidenceDraftV1[]>{
  const p=input.provenance,b=this.binding;
  const u=new URL(p.final_locator);
  const live=u.origin==='https://'+AWDB_HOST&&u.pathname.endsWith('/awdbRestApi/services/v1/data')&&u.searchParams.get('stationTriplets')===b.stationTriplet&&u.searchParams.get('duration')==='HOURLY'&&u.searchParams.get('elements')==='SMS:*'&&u.searchParams.get('returnFlags')==='true';
  const archive=b.stationTriplet==='2198:WA:SCAN'&&b.offsetHours===-8&&b.latitude===46.78373&&b.longitude===-117.08008
    && JSON.stringify(b.depthInches)===JSON.stringify([2,4,8,20,40])
    && /^sha256:[0-9a-f]{64}$/.test(p.raw_sha256)&&p.final_locator==='urn:geox:local-awdb-archive:'+p.raw_sha256
    && p.source_locator===p.final_locator&&p.request_id==='cook-owner-archive:'+p.raw_sha256;
  need(p.provider_id==='USDA_NRCS_AWDB'&&p.source_family==='SCAN_HOURLY_STATION'&&p.use_policy_ref===AWDB_SOURCE_POLICY&&(live||archive),'AWDB_PROVENANCE');
  const rows=parseAwdbHourlyRowsV1(input.raw_bytes,b,p.retrieved_at),drafts:GovernedDecodedEvidenceDraftV1[]=[];
  for(const {element:e,raw,observed_at} of rows){
   need(e.elementCode==='SMS'&&e.storedUnitCode==='pct'&&e.derivedData===false&&typeof e.heightDepth==='number'&&b.depthInches.includes(-e.heightDepth),'AWDB_SOIL_CHANNEL_BINDING');
   const value=raw.value as number;
   if(value<0||value>100)continue;
   const depth=Math.round(-e.heightDepth!*254)/10;
   const source=[b.stationTriplet,'SMS',e.ordinal,depth].join(':');
   drafts.push({role:'SOIL_MOISTURE_OBSERVATION',source_record_id:source+':'+observed_at,binding_id:'awdb_scan_sms_'+depth+'mm_v1',origin_source_kind:'EXTERNAL_PUBLIC_RESEARCH_DATASET',origin_source_id:source,epistemic_class:'OBSERVED',available_to_runtime_at:p.retrieved_at,role_time:{observed_at,ingested_at:p.retrieved_at},quality:{status:'LIMITED',provider_qc_flag:raw.qcFlag??null,provider_qa_flag:raw.qaFlag??null,provider_flags_interpreted:false,scientific_qualification:'NOT_ESTABLISHED'},source_payload:{station_triplet:b.stationTriplet,source_version:'AWDB_REST_V1',use_policy_ref:p.use_policy_ref,station_latitude:b.latitude,station_longitude:b.longitude,source_local_time:raw.date,source_utc_offset_hours:b.offsetHours,element:e,raw_value:value,qc_flag:raw.qcFlag??null,qa_flag:raw.qaFlag??null,original_value:raw.origValue??null,original_qc_flag:raw.origQcFlag??null},canonical_payload:{quantity_kind:'VOLUMETRIC_WATER_CONTENT',unit:'fraction',value:value/100,measurement_depth_mm:depth,spatial_support:'NEAR_SITE_POINT_SUPPORT',direct_field_equivalence:false,direct_root_zone_equivalence:false,root_zone_representativeness:'PARTIAL'},source_unit:'pct',canonical_unit:'fraction',conversion_rule:{conversion_rule_id:'PERCENT_VWC_TO_FRACTION_AND_INCH_DEPTH_TO_MM_V1',conversion_rule_version:'1',authority_ref:'USDA_AWDB_STATION_ELEMENT_METADATA'},source_binding_version:1,limitations:['TEST_ONLY_NO_PRODUCTION_AUTHORITY','NEAR_SITE_POINT_SUPPORT','PROVIDER_QC_FLAGS_RETAINED_NOT_SCIENTIFICALLY_QUALIFIED','NO_DIRECT_FIELD_OR_ROOT_ZONE_EQUIVALENCE']});
  }
  return drafts;
 }
}

// Retain original weather values and units; no assumption that a station
// timestamp supplies a qualified rainfall interval or calculated ET0.
export function standardizeAwdbWeatherRowV1(row:AwdbHourlyRowV1){
 const {element:e,raw,observed_at}=row,v=raw.value as number;
 let value:number,unit:string;
 switch(e.elementCode){
 case 'TAVG':case 'TMAX':case 'TMIN':case 'DPTP':case 'STO':need(e.storedUnitCode==='degF','AWDB_WEATHER_UNIT');value=(v-32)*5/9;unit='degC';break;
 case 'PRCP':need(e.storedUnitCode==='in'&&v>=0,'AWDB_WEATHER_UNIT');value=v*25.4;unit='mm';break;
 case 'WSPDV':need(e.storedUnitCode==='mph'&&v>=0,'AWDB_WEATHER_UNIT');value=v*0.44704;unit='m/s';break;
 case 'WDIRV':need(e.storedUnitCode==='degree'&&v>=0&&v<=360,'AWDB_WEATHER_UNIT');value=v;unit='degree';break;
 case 'RHUM':need(e.storedUnitCode==='pct'&&v>=0&&v<=100,'AWDB_WEATHER_UNIT');value=v;unit='pct';break;
 case 'SRADV':need(e.storedUnitCode==='watt/m2'&&v>=0,'AWDB_WEATHER_UNIT');value=v;unit='W/m2';break;
 default:throw Error('AWDB_WEATHER_CHANNEL_UNSUPPORTED');
 }
 return {observed_at,element_code:e.elementCode,ordinal:e.ordinal,depth_mm:e.elementCode==='STO'&&typeof e.heightDepth==='number'?Math.round(-e.heightDepth*254)/10:null,source_value:v,source_unit:e.storedUnitCode,value,unit,provider_qc_flag:raw.qcFlag??null,provider_qa_flag:raw.qaFlag??null,semantics:'STATION_REPORTED_HOURLY_VALUE_NOT_FIELD_MEASUREMENT',scientific_qualification:'NOT_ESTABLISHED'};
}
