import assert from 'node:assert/strict';
import test from 'node:test';
import {createMetForecastCacheV1,validMetForecastGridV1} from './met_weather_forecast_v1.js';
import {validExactFieldWeatherGridV1,fieldWeatherDisplayDeadlineV1} from './weather_provider_v1.js';
const H=3600000,base=Date.parse('2026-12-22T12:10:00Z'),floor=Math.floor(base/H)*H;
const location={latitude:12.123456,longitude:101.654321};
const publicExample=()=>({type:'Feature',geometry:{type:'Point',coordinates:[101.6543,12.1235,20]},properties:{meta:{updated_at:'2026-12-22T12:00:00Z',units:{air_temperature:'celsius',precipitation_amount:'mm'}},timeseries:Array.from({length:27},(_,i)=>({time:new Date(floor+i*H).toISOString(),data:{instant:{details:{air_temperature:i}},next_1_hours:{details:{precipitation_amount:i/10}},next_6_hours:{details:{precipitation_amount:12}}}}))}});
const response=(v:unknown=publicExample(),expires=base+4*H)=>new Response(JSON.stringify(v),{status:200,headers:{Expires:new Date(expires).toUTCString()}});
test('MET exact forward-hour precipitation is aligned to end timestamp, never fabricates history or ET0',async()=>{
 let time=base,calls=0;
 const read=createMetForecastCacheV1(async(u,opts)=>{calls++;const url=new URL(String(u));assert.equal(url.hostname,'api.met.no');assert.equal(url.searchParams.get('lat'),'12.1235');assert.equal(url.searchParams.get('lon'),'101.6543');assert.equal(url.searchParams.has('apikey'),false);assert.equal(new Headers(opts?.headers).get('user-agent'),'GEOX/1.0 developer@example.invalid');return response();},()=>time);
 const w=await read(location,()=> 'developer@example.invalid',()=>{});
 assert.equal(calls,1);assert.equal(w.source,'MET_NORWAY_LOCATION_FORECAST_GRID');assert.deepEqual(w.past,[]);assert.equal(w.provider_issue_time,null);assert.equal(w.provider_updated_at,'2026-12-22T12:00:00.000Z');
 assert.deepEqual(w.future[0],{time_utc:'2026-12-22T14:00:00.000Z',temperature_c:2,precipitation_mm:.1,et0_mm:null});assert.equal(w.future.length,24);assert(validMetForecastGridV1(w,location));assert(validExactFieldWeatherGridV1(w,location));
 time+=H;const other={latitude:12.123457,longitude:101.654322};const v=await read(other,()=> 'developer@example.invalid',()=>{});assert.equal(calls,1);assert.equal(v.retrieved_at,w.retrieved_at);assert.deepEqual(v.location,other);assert(!validMetForecastGridV1(v,location));
 assert.equal(fieldWeatherDisplayDeadlineV1(w,base+4*H,{source_selection_sha256:'a'.repeat(64),valid_until:new Date(base+2*H).toISOString()},time),base+2*H);
 await assert.rejects(read(other,()=> 'developer@example.invalid',()=>{throw Error('REVOKED')}),/REVOKED/);assert.equal(calls,1);
});
test('missing terms/contact, wrong provider location/units, or missing one-hour precipitation fail closed',async()=>{
 let calls=0;const bads=[()=>{const v=publicExample();v.geometry.coordinates[0]=0;return v},()=>{const v=publicExample();v.properties.meta.units.precipitation_amount='cm';return v},()=>{const v=publicExample();delete (v.properties.timeseries[1].data as any).next_1_hours;return v}];
 const guarded=createMetForecastCacheV1(async()=>{calls++;return response()},()=>base);
 await assert.rejects(guarded(location,()=>{throw Error('FIELD_WEATHER_MET_TERMS_REQUIRED')},()=>{}),/TERMS_REQUIRED/);
 await assert.rejects(guarded(location,()=>'',()=>{}),/CONTACT_REQUIRED/);assert.equal(calls,0);
 for(const build of bads){const read=createMetForecastCacheV1(async()=>{calls++;return response(build())},()=>base);
 await assert.rejects(read(location,()=> 'developer@example.invalid',()=>{}),/PROVIDER_CONTRACT|WINDOW_INCOMPLETE/);}
 assert.equal(calls,3);
});
test('expiry or 429 never serves stale and does not retry sooner than the service minimum',async()=>{
 let time=base,calls=0;const read=createMetForecastCacheV1(async()=>{calls++;return calls===1?response(publicExample(),base+H):new Response('',{status:429,headers:{'retry-after':'14400'}})},()=>time);
 await read(location,()=> 'developer@example.invalid',()=>{});time+=H;
 await assert.rejects(read(location,()=> 'developer@example.invalid',()=>{}),/COOLDOWN/);assert.equal(calls,1);
 time=base+3*H;await assert.rejects(read(location,()=> 'developer@example.invalid',()=>{}),/UNAVAILABLE/);assert.equal(calls,2);
 time+=3*H;await assert.rejects(read(location,()=> 'developer@example.invalid',()=>{}),/COOLDOWN/);assert.equal(calls,2);
});

test('private cadence survives host restart without storing contact or coordinate text',async()=>{
 const fs=await import('node:fs'),os=await import('node:os'),path=await import('node:path');
 const {createMetRequestCadenceFileV1}=await import('./met_weather_forecast_v1.js');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'met-cadence-')),file=path.join(dir,'cadence.json');
 try{
  let time=base,calls=0;const fetcher:typeof fetch=async()=>{calls++;return response(publicExample(),base+4*H)};
  const make=()=>createMetForecastCacheV1(fetcher,()=>time,createMetRequestCadenceFileV1(file));
  await make()(location,()=> 'developer@example.invalid',()=>{});
  const raw=fs.readFileSync(file,'utf8');assert(!raw.includes('example.invalid')&&!raw.includes('12.1235')&&!raw.includes('101.6543'));
  time+=H;await assert.rejects(make()(location,()=> 'developer@example.invalid',()=>{}),/COOLDOWN/);assert.equal(calls,1);
  fs.writeFileSync(file,'invalid json');await assert.rejects(make()(location,()=> 'developer@example.invalid',()=>{}),/CADENCE_REQUIRED/);assert.equal(calls,1);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
