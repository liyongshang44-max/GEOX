// Adapter composition for the same native product lifecycle. The weather
// simulator emits independent raw hourly grids, never a decision or work order.
// No test runner/fixture is imported and no Program is manufactured.
import {createHash,generateKeyPairSync,randomUUID,sign,verify} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {createManagerManualWorkRequestAuthorityV1} from '../../../apps/server/src/auth/manager_autonomous_draft_authority_v1.ts';
import {createManagerAutonomousServiceAuthorityV1} from '../../../apps/server/src/auth/manager_autonomous_service_authority_v1.ts';
import {createManagerReferenceOnlyProductTrialCompositionV1} from '../../../apps/server/src/modules/product/manager_reference_only_product_trial_composition_v1.ts';
import {fieldWeatherLocationFromReaderV1} from '../../../apps/server/src/routes/manager_field_observe_context_v1.ts';
import {createLocalFieldWeatherReaders,createLocalFieldWeatherRefreshWindows} from './customer-field-weather-readers.mjs';
import {customerWorkspaceWeatherSelection} from './contract.mjs';
import {prepareManagerLocalObservationSourceV1} from './manager-local-observation-source.mjs';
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
 // The locally minted, immutable signed assertion has no action claim and
 // the authority's current delegation validator requires ALL three native
 // READ actions even when authorizing a single one. One such signed read
 // plus assertCurrent brackets the exact same provider boundary, without
 // reopening it separately for each identical action-less provider proof.
 // Generic external providers and individually requested actions keep the
 // original service authority behavior; no result survives this call.
 const localReaderAuthority=Object.freeze({...authority,async grantCurrent(credential){
  try{const grant=await authority.authorize(credential,scope.field_id,'READ_FIELD_PROGRAM');authority.assertCurrent(grant,scope.field_id,'READ_FIELD_PROGRAM');return true;}catch{return false;}
 }});
 // A separately admitted observation capability may use the SAME signed
 // service principal. No manager token or private signing key is exposed.
 function createObservationRequestAuthority({permit,readCurrentPermit,db}){
  if(!consent.manual_work_request_approval_ref||permit?.approval_ref!==consent.manual_work_request_approval_ref||permit.approval_ref===consent.owner_ref||permit.approval_ref===consent.approval_ref||
     !active||!current()||!Number.isSafeInteger(permit.valid_until_ms)||permit.valid_until_ms<=Date.now()||typeof permit.method_ref!=='string'||!permit.method_ref||typeof readCurrentPermit!=='function'||
     !(db?.db==='template1'&&db.principal==='postgres'&&/Emscripten/.test(db.engine??''))&&!(process.env.NODE_ENV==='test'&&process.env.GEOX_RUNTIME_ENV==='test'&&db?.db==='geox_pv02_i1_test'&&db.principal==='geox_i1_isolated_manager_v1'&&db.addr==='127.0.0.1'&&db.can_create===false))return reject();
  const pinned=structuredClone(permit),body={...delegation,purpose:'AUTONOMOUS_MANUAL_WORK_REQUEST_TEST_ONLY',approval_ref:permit.approval_ref,grant_source_ref:{issuer:'urn:geox:isolated-owner-observation',id:permit.approval_ref,version:consent.approval_ref},
   valid_until_ms:Math.min(permit.valid_until_ms,consent.valid_until_ms),max_drafts_per_revision:1,isolated_database_name:db.db,isolated_principal:db.principal,allowed_work:permit.manual_sowing_max_quantity!==undefined?[{kind:'SOWING',quantity_unit:'SEEDS',max_quantity:permit.manual_sowing_max_quantity}]:[],...(permit.manual_sowing_max_quantity===undefined?{allowed_observations:[{dependency_code:'SEEDBED_UNKNOWN',kind:'INSPECTION',method_ref:permit.method_ref}]}:{}),physical_execution:false,action_authority:false};delete body.actions;
  const readExactPermit=()=>active&&current()&&isDeepStrictEqual(readCurrentPermit(),pinned)?structuredClone(body):null;
  const issued=createManagerManualWorkRequestAuthorityV1({mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,permit:body,readCurrentPermit:readExactPermit,identity,readerAuthority:authority});
  return Object.freeze({...issued,readCurrentPermit:readExactPermit});
 }
 return {createObservationRequestAuthority,reader:{pool,authority:localReaderAuthority,getCredential:async()=>active&&current()?token:null,sources:{mode:'TEST_ONLY',retained_only:true,basis,assertCurrent(){if(!active||!current())return reject();return true;}}},close(){active=false;}};
}
export function prepareManagerLocalIsolatedAutonomyV1({pool,sourcePool=pool,profile,readPolicy,readAdmission,weatherSource,registeredReferenceProvider,registeredManualEffectProvider}){
 const actor_id='fdw_'+profile.subject,field_id=profile.field_id,wall=Date.now(),continuous_reference=readAdmission()?.continuous_reference===true,observation=!!readAdmission()?.observation_reference;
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
 // Ordinary generic source readers attach to the existing signed same-Plan
 // reference service. The trusted registry cannot add work ports, owner
 // authority or an alternate decision loop. No CLI JSON imports providers.
 const regional=registeredReferenceProvider;
 const regionalCurrent=()=>{try{return !!regional&&continuous_reference&&!observation&&regional.mode==='TEST_ONLY'&&regional.source_lane==='SIMULATED_DEV_ONLY'&&regional.production_hold===true&&regional.physical_execution===false&&typeof regional.prepareSources==='function'&&typeof regional.grantCurrent==='function'&&regional.grantCurrent({profile,admission:readAdmission()})===true;}catch{return false;}};
 let timer=null,busy=false,closed=false,liveObservationAdapter=null,liveRegionalAdapter=null;
 const referenceRuntime={mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,...(continuous_reference?{continuous_reference:true}:{}),
  readGrant(){const a=readAdmission();return a?{purpose:'CURRENT_FIELD_PLAN_REFERENCE_ONLY_TEST_ONLY',status:'ACTIVE',mode:'TEST_ONLY',production_hold:true,physical_execution:false,action_authority:false,
   scope:{...profile.scope,field_id},actor_id,owner_ref:a.approval_ref,...(a.continuous_reference===true?{continuous_reference:true}:{}),...(a.observation_reference?{manual_work_request_approval_ref:a.observation_reference.approval_ref}:{}),...(a.observation_reference?.manual_sowing?{manual_work_request_scope:{kind:'SOWING',quantity_unit:'SEEDS',max_quantity:a.observation_reference.manual_sowing.max_quantity,approval_ref:a.observation_reference.approval_ref,semantics:'TEST_ONLY_HUMAN_WORK_REQUEST_SCOPE_NOT_EXECUTION_AUTHORITY',physical_execution:false,action_authority:false,test_only:true,production_hold:true}}:{}),valid_until_ms:Math.min(Date.parse(a.expires_at),a.observation_reference?.valid_until_ms??Infinity),max_runtime_ms:a.max_runtime_ms,interval_ms:1000}:null;},
  onError(error){console.error('ISOLATED_PRODUCT_TRIAL_HOLD',error?.name??'Error');},
  async prepareReader(consent,current){
   const basis={select:()=>null,retained:()=>[]},reader=signedRetainedReader({pool,profile,consent,current,basis,actor_id,source_ref:consent.owner_ref});
   let adapter;const close=async()=>{try{await adapter?.close();}finally{if(liveObservationAdapter===adapter)liveObservationAdapter=null;if(liveRegionalAdapter===adapter)liveRegionalAdapter=null;reader.close();}};
   try{const {authority,getCredential}=reader.reader;if(host)basis.weatherTrace=host.createRetainedWeatherTrace({
    assertBasisCurrent(a,p){must(p.fact_id===consent.scope.program_fact_id,'ISOLATED_PROGRAM_SCOPE_CHANGED');authority.assertCurrent(a,field_id,'READ_DECISION_BASIS');},
    async authorizeGeometry(){return authority.authorize(await getCredential(),field_id,'READ_FIELD_GEOMETRY');},
    assertGeometryCurrent(g,fid,action){authority.assertCurrent(g,fid,action);},
    async readSeasonPeriod(a,p){const r=await pool.query('SELECT season_id,crop,start_date::text AS start_date,end_date::text AS end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3',[a.tenant_id,a.field_id,p.payload.season_id]);return r.rows.length===1?r.rows[0]:null;}
   });if(continuous_reference)reader.reader.planning={mode:'TEST_ONLY',readSimulatedResources:async()=>null};
    if(consent.manual_work_request_approval_ref){
      must(observation&&!liveObservationAdapter,'ISOLATED_OBSERVATION_ADAPTER_ALREADY_ACTIVE');
      adapter=await prepareManagerLocalObservationSourceV1({pool,sourcePool,profile,consent,current,readAdmission,signedReader:reader,registeredManualEffectProvider});
      reader.reader.manualRequest=adapter.manualRequest;if(adapter.planning)reader.reader.planning=adapter.planning;reader.reader.sources.readProductionScienceInputsInTransaction=adapter.readProductionScienceInputsInTransaction;reader.reader.sources.readRetainedDecisionCutoff=adapter.readRetainedDecisionCutoff;liveObservationAdapter=adapter;
    }
    else if(regionalCurrent()){
      must(!liveRegionalAdapter,'ISOLATED_REGIONAL_REFERENCE_ADAPTER_ALREADY_ACTIVE');
      adapter=await regional.prepareSources({pool,profile,readPolicy,consent,current:()=>current()&&regionalCurrent(),signedReader:reader});
      must(adapter&&typeof adapter.readProductionScienceInputsInTransaction==='function'&&typeof adapter.close==='function'&&
       (adapter.readCurrentSettledCropIdentity===undefined||typeof adapter.readCurrentSettledCropIdentity==='function')&&Object.keys(adapter).every(k=>['readProductionScienceInputsInTransaction','readCurrentSettledCropIdentity','close'].includes(k)),'ISOLATED_REGIONAL_REFERENCE_PORT_NOT_ADMITTED');
      reader.reader.sources.readProductionScienceInputsInTransaction=adapter.readProductionScienceInputsInTransaction;liveRegionalAdapter=adapter;
    }
    return {reader:reader.reader,close};}catch(error){await close();throw error;}
  }
 };
 // Old D21 reference-only permits remain weather-only. New generic fixture
 // supplies the trusted current read ports to the common customer host,
 // which owns the original autonomy composition rather than this adapter.
 const composition=continuous_reference?undefined:createManagerReferenceOnlyProductTrialCompositionV1({pool,...referenceRuntime});
 return Object.freeze({...(continuous_reference?{referenceRuntime}:{composition}),...(observation?{productPorts:{r2ObservationWorkCurrent:(a,q,tx)=>liveObservationAdapter?.observationCurrent(a,q,tx)??Promise.resolve(false),...(readAdmission()?.observation_reference?.manual_sowing?{r2BasisSources:{select:()=>null,retained:()=>[],readProductionScienceInputs:(...args)=>liveObservationAdapter?.managerScienceRead?.(...args)??Promise.resolve(null),manualWorkRequestCurrent:(...args)=>liveObservationAdapter?.manualWorkRequestCurrent?.(...args)===true}}:{})}}:{}),start(){if(timer||closed||!loop)return;const tick=async()=>{if(closed||busy)return;busy=true;try{if(await loop.tick()==='STOPPED')clearInterval(timer);}catch{console.error('ISOLATED_WEATHER_REFERENCE_UNAVAILABLE');}finally{busy=false;}};timer=setInterval(()=>void tick(),200);void tick();},
  async close(){closed=true;clearInterval(timer);loop?.stop();await liveObservationAdapter?.close();liveObservationAdapter=null;await liveRegionalAdapter?.close();liveRegionalAdapter=null;while(busy)await new Promise(ok=>setTimeout(ok,20));}});
}
