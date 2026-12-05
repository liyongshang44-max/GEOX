import test from 'node:test';
import assert from 'node:assert/strict';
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
