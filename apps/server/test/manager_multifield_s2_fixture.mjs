import assert from 'node:assert/strict';
import {createCdseS2IncrementalV1} from '../src/services/cdse_s2_incremental_v1.ts';
import {fieldWeatherLocationFromReaderV1} from '../src/routes/manager_field_observe_context_v1.ts';
import {createCustomerFieldS2Reader,fieldS2ReadPrefix} from '../../../scripts/product/e2e01/customer-field-s2-reader.mjs';

// Synthetic transport only: the existing producer writes real content-
// addressed bytes to disposable object maps, or to explicitly selected isolated
// native object storage; the original reader verifies the same bytes.
export function multiFieldSatelliteFixture({pool,profile,subject,policy,authority,readRelation,realObjects}){
 const config={additionalIncrementalReads:[]},objects=new Map(),valid_until=new Date(Date.now()+25*60_000).toISOString();
 const readBoundary=async fid=>(await fieldWeatherLocationFromReaderV1(pool,{...profile.scope,field_id:fid},fid)).binding;
 const prepare=async fid=>{
  const b=await readBoundary(fid);assert(b);const scope={...profile.scope,field_id:fid};
  const prefix=fieldS2ReadPrefix(scope,b.boundary_sha256),approval_ref='isolated-s2-'+fid;
  const day=new Date(Date.now()-86400000).toISOString().slice(0,10),stamp=day.replaceAll('-','')+'T105309';
  const scene='S2B_MSIL2A_'+stamp+'_N0513_R051_T31UET_'+stamp+'.SAFE',map=new Map();objects.set(fid,map);
  const producer=createCdseS2IncrementalV1({objects:{async getObject(k,statuses){assert(k.startsWith(prefix+'/'));if(realObjects)return realObjects.getObject(k,statuses);return map.has(k)?{status:200,body:map.get(k)}:{status:404,body:Buffer.alloc(0)};},
   async putObject(x){assert(x.key.startsWith(prefix+'/'));if(realObjects)return realObjects.putObject(x);map.set(x.key,x.body);}},assertCurrent(){},assertExclusive(){},loadRetained:async()=>null,
   loadCredentials:async()=>({clientId:'fixture-only',clientSecret:'fixture-only'}),
   async fetch(url,init){
    const u=String(url),json=(x,type='application/json')=>new Response(JSON.stringify(x),{headers:{'content-type':type}});
    if(u.endsWith('/token'))return json({access_token:'x'.repeat(60),token_type:'Bearer',expires_in:7200});
    const request=JSON.parse(String(init.body));
    if(u.endsWith('/search')){assert.deepEqual(request.intersects,b.geometry);return json({type:'FeatureCollection',features:[{id:scene,collection:'sentinel-2-l2a',properties:{datetime:day+'T10:53:09Z'}}]},'application/geo+json');}
    if(u.endsWith('/statistics/v1')){const n=request.aggregation.width*request.aggregation.height;return json({status:'OK',geometryPixelCount:70,data:[{interval:request.aggregation.timeRange,outputs:{ndvi:{bands:{B0:{stats:{sampleCount:n,noDataCount:n,mean:null}}}}}}]});}
    throw Error('NO_VALID_PIXELS must not request RGB');
   }});
  assert.equal((await producer.cycle(b)).status,'UPDATED');
  const grant={status:'ACTIVE',field_id:fid,boundary_sha256:b.boundary_sha256,boundary_version:b.updated_ts_ms,approval_ref,valid_until,provider:'CDSE_S2_UNSEEDED_INCREMENTAL'};
  const reader={field_id:fid,test_only:true,bucket:'geox-cook-test-raw',prefix,approval_ref};
  if(fid===profile.field_id){policy.r2_s2_incremental_display=grant;config.incrementalRead=reader;}
  else{(policy.r2_additional_s2_incremental_displays??=[]).push(grant);config.additionalIncrementalReads.push(reader);}
  policy.revision++;
 };
 const resolveS2Reference=createCustomerFieldS2Reader({customer:profile,subject,config,readPolicy:()=>policy,
  assertAuthority:(a,fid,action)=>authority().assertCurrent(a,fid,action),
  assertLandCurrent:async fid=>{if(fid!==profile.field_id){const r=await readRelation();assert(r&&r.value.second_read);}},
  readBoundary,loadReadObjects:async(fid,reader)=>({async getObject(key,statuses){assert(key.startsWith(reader.prefix+'/'));if(realObjects)return realObjects.getObject(key,statuses);const b=objects.get(fid)?.get(key);return b?{status:200,body:b}:{status:404,body:Buffer.alloc(0)};}})});
 return {prepare,resolveS2Reference};
}
