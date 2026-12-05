// Actual API acquisition through existing transport and canonicalizer.
 // Isolated CI scratch only: no production DB, credentials, or scheduler.
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {AwdbHourlySoilDecoderV1,awdbHourlyRequestV1,createAwdbHourlyTransportV1,parseAwdbHourlyRowsV1,AWDB_BASE,AWDB_HOST} from '../../../apps/server/src/external_evidence/provider/usda_awdb_hourly_provider_v1.ts';
import {ControlledHttpsByteClientV1} from '../../../apps/server/src/external_evidence/provider/https_external_evidence_transport_v1.ts';
import {collectRetainDecodeCanonicalizeExternalEvidenceWithCompletionClockV1} from '../../../apps/server/src/external_evidence/mcft_cap09_external_collector_canonicalizer_v1.ts';
import {prepareExternalFormalEvidenceIngressV1} from '../../../apps/server/src/persistence/twin_runtime/postgres_external_formal_evidence_ingress_v1.ts';
const root=await mkdtemp(join(tmpdir(),'geox-awdb-test-'));
const binding={stationTriplet:'2198:WA:SCAN',offsetHours:-8,latitude:46.78373,longitude:-117.08008,depthInches:[2,4,8,20,40]};
const sha=b=>'sha256:'+createHash('sha256').update(b).digest('hex');
const now=()=>new Date().toISOString();
const client=new ControlledHttpsByteClientV1({user_agent:'GEOX-TEST-AWDB/1',max_raw_bytes:4000000,timeout_ms:30000});
const bytes=async(locator,host)=>client.requestBytes({locator,allowed_final_hosts:[host],expected_statuses:[200],expected_content_type_prefixes:['application/json','application/geo+json'],max_bytes:4000000,error_prefix:'PUBLIC_STATION'});
const transport=createAwdbHourlyTransportV1();
const retention={async retainRawEvidence(i){
 const path=join(root,i.raw_sha256.slice(7)+'.json');
 try{await writeFile(path,i.bytes,{flag:'wx',mode:0o600});}catch(e){if(e.code!=='EEXIST')throw e;}
 const read=await readFile(path);assert.equal(sha(read),i.raw_sha256);assert.equal(read.length,i.raw_bytes);
 return {retention_class:'PRIVATE_RESTRICTED_RAW_EVIDENCE',retention_ref:'test-local://'+i.raw_sha256,retained_sha256:sha(read),retained_bytes:read.length,retained_at:now(),externally_publishable:false};
}};
try{
 const station=await bytes(AWDB_BASE+'/stations?stationTriplets=2198%3AWA%3ASCAN',AWDB_HOST);
 const j=JSON.parse(Buffer.from(station.bytes));assert.equal(j.length,1);assert.equal(j[0].stationTriplet,binding.stationTriplet);assert.equal(j[0].dataTimeZone,binding.offsetHours);assert.equal(j[0].latitude,binding.latitude);assert.equal(j[0].longitude,binding.longitude);
 console.log('AWDB_STATION_METADATA_PASS',sha(station.bytes));
 const requested=now(),end=new Date(Date.parse(requested)-8*3600000).toISOString().slice(0,10),start=new Date(Date.parse(end+'T00:00:00Z')-3*86400000).toISOString().slice(0,10);
 const request=awdbHourlyRequestV1(binding,start,end,requested);
 // Provisional isolated test identity only, not an actual historical strip registration.
 const scope={tenant_id:'tenant_test_cook',project_id:'project_test_cook',group_id:'group_test_cook',field_id:'field_test_cook_station_context',season_id:'season_test_winter_wheat',zone_id:'zone_test_station_context'};
 const records=await collectRetainDecodeCanonicalizeExternalEvidenceWithCompletionClockV1({dataset_id:'usda_awdb_scan_2198_hourly_v1',scope,request},{transport,retention,decoder:new AwdbHourlySoilDecoderV1(binding)});
 const byDepth={};for(const x of records){const d=x.record.canonical_payload.measurement_depth_mm;(byDepth[d]??=[]).push(x.record.role_time.observed_at);}
 assert.deepEqual(Object.keys(byDepth).map(Number).sort((a,b)=>a-b),[50.8,101.6,203.2,508,1016]);
 assert.throws(()=>prepareExternalFormalEvidenceIngressV1(records[0]),/SCOPE_MISMATCH/);
 console.log('AWDB_NATIVE_CANONICALIZER_REAL_SOIL_PASS',JSON.stringify({count:records.length,raw_sha256:records[0].raw_provenance.raw_sha256,depths:Object.fromEntries(Object.entries(byDepth).map(([k,v])=>[k,{count:v.length,first:v[0],last:v.at(-1)}])),production_ingress_rejected:true}));
 const weatherReq=awdbHourlyRequestV1(binding,start,end,now(),'weather');
 const weather=await transport.fetchRawEvidence(weatherReq);
 const weatherRows=parseAwdbHourlyRowsV1(weather.bytes,binding,weather.retrieved_at);
 const channels={};for(const x of weatherRows){const k=x.element.elementCode+':'+x.element.storedUnitCode;channels[k]=(channels[k]??0)+1;}
 console.log('AWDB_REAL_WEATHER_RAW_PASS',JSON.stringify({count:weatherRows.length,channels,raw_sha256:sha(weather.bytes),science_qualification:'NOT_ESTABLISHED'}));
 const points=await bytes('https://api.weather.gov/points/46.7837,-117.0801','api.weather.gov');
 const props=JSON.parse(Buffer.from(points.bytes)).properties;assert.equal(props.gridId,'OTX');assert.equal(props.gridX,144);assert.equal(props.gridY,47);
 const forecast=await bytes('https://api.weather.gov/gridpoints/OTX/144,47/forecast/hourly','api.weather.gov');
 const f=JSON.parse(Buffer.from(forecast.bytes)).properties;
 assert.ok(Array.isArray(f.periods)&&f.periods.length>0&&f.periods.every(x=>Number.isFinite(Date.parse(x.startTime))&&Number.isFinite(Date.parse(x.endTime))));
 console.log('NOAA_REAL_HOURLY_FORECAST_PASS',JSON.stringify({periods:f.periods.length,first:f.periods[0].startTime,last:f.periods.at(-1).endTime,generatedAt:f.generatedAt,raw_sha256:sha(forecast.bytes),scientific_gfs_input:false}));
}finally{await rm(root,{recursive:true,force:true});}
