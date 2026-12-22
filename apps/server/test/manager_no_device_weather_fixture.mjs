import assert from 'node:assert/strict';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {createLocalFieldWeatherRefreshLoopV1} from '../src/services/weather_provider_v1.ts';
import {createLocalFieldWeatherReaders} from '../../../scripts/product/e2e01/customer-field-weather-readers.mjs';
import {fieldWeatherLocationFromReaderV1} from '../src/routes/manager_field_observe_context_v1.ts';
import {customerWorkspaceWeatherAccess,customerWorkspaceWeatherSelection} from '../../../scripts/product/e2e01/contract.mjs';

// Product service + exact product policy/PG selector with an entirely
// synthetic provider transport. No real source, outside IO, or authorization.
export function noDeviceWeatherFixture({pool,A,additional=[],readRelation,profile,subject,policy,authority}){
 const start=Date.now(),validUntil=new Date(start+25*60_000).toISOString();
 const approvalRef='isolated-farm-weather-source';
 const grant={field_id:A,provider:'OPEN_METEO_FREE_NONCOMMERCIAL',purpose:'PERSONAL_NONCOMMERCIAL_TEST_ONLY',
  boundary_mode:'CURRENT_SAVED_BOUNDARY',status:'ACTIVE',approval_ref:approvalRef,valid_until:validUntil};
 policy.r2_field_weather_source=grant;
 const extra=additional.map(fid=>({...grant,field_id:fid,approval_ref:'isolated-weather-'+fid}));
 if(extra.length)policy.r2_additional_field_weather_sources=extra;

 const selection=b=>customerWorkspaceWeatherSelection(policy,subject,b);
 const saved=async(fid=A)=> (await fieldWeatherLocationFromReaderV1(pool,{...profile.scope,field_id:fid},fid)).binding;
 let calls=0;
 const host=createLocalFieldWeatherReaders({scope:profile.scope,anchor:A,customer:profile,subject,readPolicy:()=>policy,readRelation,
  sourceCurrent:b=>{const s=selection(b);if(!s)throw Error('CUSTOMER_WEATHER_SOURCE_NOT_CURRENT');return s;},
  readSavedBoundary:async fid=>{assert([A,...additional].includes(fid));return saved(fid);},
  loadApiKey:()=>assert.fail('No provider credentials in fixture'),
  async fetcher(input){
   const url=new URL(input);assert.equal(url.hostname,'api.open-meteo.com');
   assert.equal(url.searchParams.has('apikey'),false);
   const base=Date.parse(new Date().toISOString().slice(0,10)+'T00:00:00Z')-24*3600_000;
   const hours=Array.from({length:72},(_,i)=>new Date(base+i*3600_000).toISOString().slice(0,16));
   const marker=12+(++calls);
   return new Response(JSON.stringify({utc_offset_seconds:0,hourly_units:{temperature_2m:'°C',precipitation:'mm',et0_fao_evapotranspiration:'mm'},
    hourly:{time:hours,temperature_2m:hours.map(()=>marker),precipitation:hours.map(()=>0),et0_fao_evapotranspiration:hours.map(()=>null)}}));
  }});
 const get=(binding,s)=>host.reader(binding,s,digest(s));
 const loop=createLocalFieldWeatherRefreshLoopV1({approvalRef,validUntil},{resolve:async(ref,until)=>{
  assert.equal(ref,approvalRef);assert.equal(until,validUntil);
  if(grant.status!=='ACTIVE')return null;
  const b=await saved();if(!b)return 'WAIT_FOR_SAVED_BOUNDARY';
  const s=selection(b);return s?()=>get(b,s).read():null;
 }});
 return {loop,count:()=>calls,revoke(fid=A){const x=[grant,...extra].find(x=>x.field_id===fid);assert(x);x.status='REVOKED';policy.revision++;},
  weather:{async boundWeatherGrid(binding,a){
   authority().assertCurrent(a,binding.field_id,'READ_FIELD_GEOMETRY');
   const access=customerWorkspaceWeatherAccess(policy,subject,binding,true);
   const s=access.selection;if(!s)throw Error(access.reason);
   const value=await get(binding,s).read();
   authority().assertCurrent(a,binding.field_id,'READ_FIELD_GEOMETRY');
   if(digest(selection(binding))!==digest(s))throw Error('FIELD_WEATHER_SOURCE_CHANGED');
   return {...value,source_lease:{source_selection_sha256:digest(s),valid_until:validUntil}};
  }}};
}
