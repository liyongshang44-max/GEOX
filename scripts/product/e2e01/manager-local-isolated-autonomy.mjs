// Adapter composition for the same native product lifecycle. The weather
// simulator emits independent raw hourly grids, never a decision or work order.
// No test runner/fixture is imported and no Program is manufactured.
import {createHash,generateKeyPairSync,randomUUID,sign,verify} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {createManagerAutonomousServiceAuthorityV1} from '../../../apps/server/src/auth/manager_autonomous_service_authority_v1.ts';
import {createManagerReferenceOnlyProductTrialCompositionV1} from '../../../apps/server/src/modules/product/manager_reference_only_product_trial_composition_v1.ts';
import {fieldWeatherLocationFromReaderV1} from '../../../apps/server/src/routes/manager_field_observe_context_v1.ts';
import {createLocalFieldWeatherReaders,createLocalFieldWeatherRefreshWindows} from './customer-field-weather-readers.mjs';
import {customerWorkspaceWeatherSelection} from './contract.mjs';
const must=(v,c)=>{if(!v)throw Error(c);};
const READ_ACTIONS=['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY'];
const reject=()=>{throw Error('ISOLATED_SERVICE_IDENTITY_DENIED');};
export function signedRetainedReader({pool,profile,consent,current,basis,actor_id,source_ref}){
 const {privateKey,publicKey}=generateKeyPairSync('ed25519'),scope=consent.scope;
 const service_subject='TEST_ONLY-service-'+randomUUID(),membership_ref={issuer:profile.tenantRef.issuer,id:service_subject,version:'1'};
 const delegation={purpose:'AUTONOMOUS_REFERENCE_READ_TEST_ONLY',status:'ACTIVE',test_only:true,production_hold:true,scope,owner_actor_id:actor_id,
  service_subject,service_issuer:profile.tenantRef.issuer,principal_kind:'SERVICE_ACCOUNT',canonical_tenant_ref:profile.tenantRef,membership_ref,
  mapping_version:'fdw-local-mapping-v1',approval_ref:consent.approval_ref,grant_source_ref:{issuer:'urn:geox:isolated-owner-admission',id:source_ref,version:consent.approval_ref},
  valid_until_ms:consent.valid_until_ms,actions:READ_ACTIONS};
 const assertion={issuer:delegation.service_issuer,subject:service_subject,principal_kind:'SERVICE_ACCOUNT',canonical_tenant_ref:profile.tenantRef,membership_ref,
  membership_status:'ACTIVE',mapping_version:delegation.mapping_version,valid_until:new Date(consent.valid_until_ms).toISOString(),nonce:randomUUID()};
 const body=Buffer.from(JSON.stringify(assertion)),token=body.toString('base64url')+'.'+sign(null,body,privateKey).toString('base64url');let active=true;
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(credential,tenant){
  if(!active||!current()||!isDeepStrictEqual(tenant,profile.tenantRef)||typeof credential!=='string')return reject();
  const parts=credential.split('.');if(parts.length!==2)return reject();const content=Buffer.from(parts[0],'base64url');
  if(!verify(null,content,publicKey,Buffer.from(parts[1],'base64url')))return reject();
  return {...JSON.parse(content.toString('utf8')),credential_ref:createHash('sha256').update(credential).digest('hex')};
 },authorize(ctx){return structuredClone(ctx);},authorizeResource:reject,invalidate(){}};
 const authority=createManagerAutonomousServiceAuthorityV1({delegation,identity,readCurrentDelegation:()=>active&&current()?structuredClone(delegation):null});
 return {reader:{pool,authority,getCredential:async()=>active&&current()?token:null,sources:{mode:'TEST_ONLY',retained_only:true,basis,assertCurrent(){if(!active||!current())return reject();return true;}}},close(){active=false;}};
}
export function prepareManagerLocalIsolatedAutonomyV1({pool,profile,readPolicy,readAdmission,weatherSource}){
 const actor_id='fdw_'+profile.subject,field_id=profile.field_id,wall=Date.now(),continuous_reference=readAdmission()?.continuous_reference===true;
 // This is the independent simulator's raw source availability, never a
 // Plan/stage/work trigger. A test can model provider startup outage; it
 // grants no source and has no effect outside this isolated provider.
 const warmup=continuous_reference&&weatherSource?Number(process.env.GEOX_TEST_SIMULATED_WEATHER_WARMUP_MS??0):0;
 must(Number.isSafeInteger(warmup)&&warmup>=0&&warmup<=120000,'ISOLATED_SIMULATED_PROVIDER_WARMUP_INVALID');
 // The independent simulated environment advances bounded synthetic provider
 // time, never the real service/consent clock. After catch-up it runs normally.
 const providerClock=()=>Math.min(Date.now()-1000,wall-20*60000+(Date.now()-wall)*40);
 const saved=async id=>(await fieldWeatherLocationFromReaderV1(pool,{...profile.scope,field_id:id},id)).binding;
 const selected=b=>{const selection=customerWorkspaceWeatherSelection(readPolicy(),profile.subject,b,providerClock);must(selection,'ISOLATED_WEATHER_SOURCE_NOT_CURRENT');return selection;};
 const host=weatherSource?createLocalFieldWeatherReaders({scope:profile.scope,anchor:field_id,customer:profile,subject:profile.subject,readPolicy,sourceCurrent:selected,readSavedBoundary:saved,clock:providerClock,
  loadApiKey(){throw Error('ISOLATED_NO_REAL_PROVIDER');},async fetcher(input){
   const u=new URL(input);must(u.protocol==='https:'&&u.hostname==='api.open-meteo.com'&&!u.searchParams.has('apikey'),'ISOLATED_WEATHER_ADAPTER_DENIED');
   must(readAdmission(),'ISOLATED_ADMISSION_REVOKED');
   if(Date.now()<wall+warmup)return new Response(null,{status:503});
   const now=providerClock(),temperature=12+(Math.floor(now/300000)%7),base=Date.parse(new Date(now).toISOString().slice(0,10)+'T00:00:00Z')-86400000;
   const time=Array.from({length:96},(_,i)=>new Date(base+i*3600000).toISOString().slice(0,16));
   return new Response(JSON.stringify({utc_offset_seconds:0,hourly_units:{temperature_2m:'°C',precipitation:'mm',et0_fao_evapotranspiration:'mm'},hourly:{time,temperature_2m:time.map(()=>temperature),precipitation:time.map(()=>0),et0_fao_evapotranspiration:time.map(()=>null)}}));
  }}):null;
 const [loop]=weatherSource?createLocalFieldWeatherRefreshWindows({mode:'TEST_ONLY',approvalRef:weatherSource.approval_ref,validUntil:weatherSource.valid_until},{customer:profile,subject:profile.subject,anchor:field_id,enabled:true,readPolicy,readSavedBoundary:saved,host,clock:providerClock}):[];
 let timer=null,busy=false,closed=false;
 const referenceRuntime={mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,...(continuous_reference?{continuous_reference:true}:{}),
  readGrant(){const a=readAdmission();return a?{purpose:'CURRENT_FIELD_PLAN_REFERENCE_ONLY_TEST_ONLY',status:'ACTIVE',mode:'TEST_ONLY',production_hold:true,physical_execution:false,action_authority:false,
   scope:{...profile.scope,field_id},actor_id,owner_ref:a.approval_ref,...(a.continuous_reference===true?{continuous_reference:true}:{}),valid_until_ms:Date.parse(a.expires_at),max_runtime_ms:a.max_runtime_ms,interval_ms:1000}:null;},
  onError(error){console.error('ISOLATED_PRODUCT_TRIAL_HOLD',error?.name??'Error');},
  async prepareReader(consent,current){
   const basis={select:()=>null,retained:()=>[]},reader=signedRetainedReader({pool,profile,consent,current,basis,actor_id,source_ref:consent.owner_ref});
   try{const {authority,getCredential}=reader.reader;if(host)basis.weatherTrace=host.createRetainedWeatherTrace({
    assertBasisCurrent(a,p){must(p.fact_id===consent.scope.program_fact_id,'ISOLATED_PROGRAM_SCOPE_CHANGED');authority.assertCurrent(a,field_id,'READ_DECISION_BASIS');},
    async authorizeGeometry(){return authority.authorize(await getCredential(),field_id,'READ_FIELD_GEOMETRY');},
    assertGeometryCurrent(g,fid,action){authority.assertCurrent(g,fid,action);},
    async readSeasonPeriod(a,p){const r=await pool.query('SELECT season_id,crop,start_date::text AS start_date,end_date::text AS end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3',[a.tenant_id,a.field_id,p.payload.season_id]);return r.rows.length===1?r.rows[0]:null;}
   });if(continuous_reference)reader.reader.planning={mode:'TEST_ONLY',readSimulatedResources:async()=>null};return reader;}catch(error){reader.close();throw error;}
  }
 };
 // Old D21 reference-only permits remain weather-only. New generic fixture
 // supplies the trusted current read ports to the common customer host,
 // which owns the original autonomy composition rather than this adapter.
 const composition=continuous_reference?undefined:createManagerReferenceOnlyProductTrialCompositionV1({pool,...referenceRuntime});
 return Object.freeze({...(continuous_reference?{referenceRuntime}:{composition}),start(){if(timer||closed||!loop)return;const tick=async()=>{if(closed||busy)return;busy=true;try{if(await loop.tick()==='STOPPED')clearInterval(timer);}catch{console.error('ISOLATED_WEATHER_REFERENCE_UNAVAILABLE');}finally{busy=false;}};timer=setInterval(()=>void tick(),200);void tick();},
  async close(){closed=true;clearInterval(timer);loop?.stop();while(busy)await new Promise(ok=>setTimeout(ok,20));}});
}
