import test from 'node:test';
import assert from 'node:assert/strict';
import {createNoaaStationHourlyDisplayReaderV1,type StationWeatherContextV1} from '../../services/awdb_station_observation_store_v1.js';
import {AwdbHourlySoilDecoderV1,awdbHourlyRequestV1,awdbLocalHourToUtcV1,parseAwdbHourlyRowsV1,standardizeAwdbWeatherRowV1,AWDB_SOURCE_POLICY} from './usda_awdb_hourly_provider_v1.js';
const binding={stationTriplet:'2198:WA:SCAN',offsetHours:-8,latitude:46.78373,longitude:-117.08008,depthInches:[2,4,8,20,40]};
const retrieved='2026-12-05T04:00:00.000Z';
const req=awdbHourlyRequestV1(binding,'2026-12-01','2026-12-04',retrieved);
const fixture=(depths=binding.depthInches,station=binding.stationTriplet)=>Buffer.from(JSON.stringify([{stationTriplet:station,data:depths.map(d=>({stationElement:{elementCode:'SMS',ordinal:1,heightDepth:-d,durationName:'HOURLY',storedUnitCode:'pct',derivedData:false},values:[{date:'2026-12-01 00:00',value:38.1,qcFlag:'N',qaFlag:'R'},{date:'2026-12-01 01:00',value:null}]}))}]));
const provenance={request_id:req.request_id,provider_id:req.provider_id,source_family:req.source_family,source_locator:req.locator,final_locator:req.locator,content_type:'application/json',retrieved_at:retrieved,available_at:retrieved,raw_sha256:'sha256:'+'a'.repeat(64),raw_bytes:100,retention_ref:'test-local://fixture',retained_at:retrieved,use_policy_ref:AWDB_SOURCE_POLICY};
test('fixed station standard time, all five depths, percentage units and raw flags remain distinct',async()=>{
 const r=await new AwdbHourlySoilDecoderV1(binding).decodeRetainedEvidence({raw_bytes:fixture(),provenance});
 assert.equal(r.length,5);assert.deepEqual(r.map(x=>x.canonical_payload.measurement_depth_mm).sort((a,b)=>Number(a)-Number(b)),[50.8,101.6,203.2,508,1016]);
 assert.equal(new Set(r.map(x=>x.origin_source_id)).size,5);assert.equal(new Set(r.map(x=>x.source_record_id)).size,5);
 for(const x of r){assert.equal(x.role_time.observed_at,'2026-12-01T08:00:00.000Z');assert.equal(x.canonical_payload.value,0.381);assert.equal(x.quality.provider_qc_flag,'N');assert.equal(x.quality.status,'LIMITED');assert.equal(x.canonical_payload.direct_root_zone_equivalence,false);}
});
test('invalid time, mismatched station and unbound depth fail; window limited',async()=>{
 assert.throws(()=>awdbLocalHourToUtcV1('2026-02-30 00:00',-8));
 assert.throws(()=>awdbHourlyRequestV1(binding,'2026-12-01','2026-12-31',retrieved));
 assert.throws(()=>parseAwdbHourlyRowsV1(fixture([2],'9999:WA:SCAN'),binding,retrieved));
 await assert.rejects(()=>new AwdbHourlySoilDecoderV1(binding).decodeRetainedEvidence({raw_bytes:fixture([3]),provenance}));
});

test('station weather unit conversion preserves reported time and separate temperature channels',()=>{
 const e={elementCode:'STO',ordinal:2,heightDepth:-4,durationName:'HOURLY',storedUnitCode:'degF',derivedData:false};
 const raw={date:'2026-12-01 00:00',value:50,qcFlag:'N',qaFlag:'R'};
 const row={element:e,raw,observed_at:'2026-12-01T08:00:00.000Z'};
 const v=standardizeAwdbWeatherRowV1(row);
 assert.equal(v.value,10);assert.equal(v.unit,'degC');assert.equal(v.ordinal,2);assert.equal(v.depth_mm,101.6);
 assert.equal(v.provider_qa_flag,'R');assert.equal(v.scientific_qualification,'NOT_ESTABLISHED');
 const rain=standardizeAwdbWeatherRowV1({...row,element:{...e,elementCode:'PRCP',storedUnitCode:'in'},raw:{...raw,value:1}});
 assert.equal(rain.value,25.4);assert.equal(rain.unit,'mm');assert.equal(rain.depth_mm,null);
});

import {createHash} from 'node:crypto';
import {retainDecodeCookAwdbOwnerArchiveV1} from '../mcft_cap09_external_collector_canonicalizer_v1.js';
import {prepareExternalFormalEvidenceIngressV1} from '../../persistence/twin_runtime/postgres_external_formal_evidence_ingress_v1.js';
const hash=(b:Uint8Array)=>'sha256:'+createHash('sha256').update(b).digest('hex');
const metadata=Buffer.from(JSON.stringify([{stationTriplet:binding.stationTriplet,latitude:binding.latitude,longitude:binding.longitude,dataTimeZone:binding.offsetHours,stationElements:JSON.parse(fixture().toString())[0].data.map((x:any)=>x.stationElement)}]));
test('owner local archive retains exact station and observation bytes, never pretends HTTP or historical availability',async()=>{
 const data=fixture(),calls:string[]=[];
 const input={observation_bytes:data,observation_sha256:hash(data),station_bytes:metadata,station_sha256:hash(metadata),local_read_at:retrieved};
 const ports={decoder:new AwdbHourlySoilDecoderV1(binding),retention:{async retainRawEvidence(i:any){calls.push(i.source_family);assert.equal(i.final_locator,'urn:geox:local-awdb-archive:'+hash(i.bytes));return {retention_class:'PRIVATE_RESTRICTED_RAW_EVIDENCE' as const,retention_ref:'s3-private://cook-test/'+i.raw_sha256,retained_sha256:i.raw_sha256,retained_bytes:i.raw_bytes,retained_at:retrieved,externally_publishable:false as const};}}};
 const out=await retainDecodeCookAwdbOwnerArchiveV1(input,ports,()=>retrieved);
 assert.deepEqual(calls,['SCAN_STATION_METADATA','SCAN_HOURLY_STATION']);assert.equal(out.length,5);
 for(const x of out){assert.equal(x.record.quality.original_http_receipt,'NOT_ESTABLISHED');assert.equal(x.record.available_to_runtime_at,retrieved);assert.equal(x.record.role_time.observed_at,'2026-12-01T08:00:00.000Z');assert.equal(x.record.quality.archive_station_metadata_sha256,hash(metadata));assert.ok(x.record.limitations.includes('HISTORICAL_AVAILABILITY_NOT_ESTABLISHED'));assert.throws(()=>prepareExternalFormalEvidenceIngressV1(x),/SCOPE_MISMATCH/);}
 calls.length=0;
 await assert.rejects(()=>retainDecodeCookAwdbOwnerArchiveV1({...input,observation_sha256:hash(metadata)},ports,()=>retrieved),/COOK_ARCHIVE_DIGEST/);assert.equal(calls.length,0);
 const wrong=Buffer.from(JSON.stringify([{...JSON.parse(metadata.toString())[0],dataTimeZone:-7}]));
 await assert.rejects(()=>retainDecodeCookAwdbOwnerArchiveV1({...input,station_bytes:wrong,station_sha256:hash(wrong)},ports,()=>retrieved),/COOK_ARCHIVE_STATION_METADATA/);assert.equal(calls.length,0);
});

test('optional NOAA display refresh is nonblocking, coalesced, bounded by freshness and retried after failure',async()=>{
 type Forecast=StationWeatherContextV1['forecast'];
 let now=Date.parse('2026-12-06T04:00:00.000Z'),calls=0;
 let complete!:(value:Forecast)=>void,fail!:(error:Error)=>void;
 const load=()=>{calls++;return new Promise<Forecast>((resolve,reject)=>{complete=resolve;fail=reject;});};
 const read=createNoaaStationHourlyDisplayReaderV1(load,()=>now);
 const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));
 assert.deepEqual(await read(),{status:'UNAVAILABLE'});
 assert.deepEqual(await read(),{status:'UNAVAILABLE'});
 assert.equal(calls,1);
 const forecast:Forecast={status:'AVAILABLE',source:'NOAA_NWS_HOURLY',generated_at:new Date(now-60000).toISOString(),retrieved_at:new Date(now).toISOString(),periods:[
  {start_utc:new Date(now-3600000).toISOString(),end_utc:new Date(now).toISOString(),temperature_c:3,precipitation_probability_pct:10,short_forecast:'Past'},
  {start_utc:new Date(now).toISOString(),end_utc:new Date(now+3600000).toISOString(),temperature_c:4,precipitation_probability_pct:20,short_forecast:'Cloudy'},
 ]};
 complete(forecast);await tick();
 const available=await read();assert.equal(available.status,'AVAILABLE');
 if(available.status!=='AVAILABLE')throw Error('FORECAST_CACHE_EXPECTED');
 assert.equal(available.periods.length,1);assert.equal(available.periods[0].temperature_c,4);
 assert.equal(available.retrieved_at,forecast.retrieved_at);assert.equal(calls,1);
 now+=300001;
 assert.deepEqual(await read(),{status:'UNAVAILABLE'});assert.equal(calls,2);
 fail(Error('NOAA_TIMEOUT_FIXTURE'));await tick();
 assert.deepEqual(await read(),{status:'UNAVAILABLE'});assert.equal(calls,2);
 now+=60000;
 assert.deepEqual(await read(),{status:'UNAVAILABLE'});assert.equal(calls,3);
 complete({status:'UNAVAILABLE'});await tick();
});
