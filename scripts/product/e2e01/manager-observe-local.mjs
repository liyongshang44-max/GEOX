// Isolated composition only: existing FDW identity, existing owner land policy,
// native R1 read app. Never provisions a role, grants data rights or starts a writer.
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {PostgresMcftFieldTwinReadApiV1} from '../../../apps/server/src/services/mcft_field_twin_read_api_v1.ts';
import {parseBroPublicSoilReferenceV1,BRO_ORIGINAL_HASHES} from '../../../apps/server/src/services/bro_public_soil_reference_v1.ts';
import {parsePdokHistoricalCropReferenceV1} from '../../../apps/server/src/services/pdok_historical_crop_reference_v1.ts';
import {parseKnmiStationHourlyHistoryV1} from '../../../apps/server/src/domain/agronomy/knmi_station_hourly_history_v1.ts';
import {parseKnmiDailyArchiveDisplayV1} from '../../../apps/server/src/services/knmi_historical_weather_display_v1.ts';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {Pool} from 'pg';
import {readAwdbStationWeatherTestV1,createNoaaStationHourlyDisplayReaderV1} from '../../../apps/server/src/services/awdb_station_observation_store_v1.ts';
import {readExactFieldWeatherGridV1} from '../../../apps/server/src/services/weather_provider_v1.ts';
import {createManagerObserveReadOnlyAppV1} from '../../../apps/server/src/modules/product/manager_observe_readonly_app_v1.ts';
import {directory,validatePolicy,field,scope,tenant,issuer,cookField,cookScope,validateCookObservePolicy,cookObserveDirectory} from './contract.mjs';
import {COOK_AWDB_TEST_SCOPE_V1,COOK_AWDB_TEST_DB_V1} from '../../../apps/server/src/domain/twin_runtime/cook_awdb_test_station_binding_v1.ts';
import {qualifyAcceptedAdapter} from './fdw-adapter-binding.mjs';
import {isManagerObserveRead} from './gateway-derive.mjs';
const must=(v,c)=>{if(!v)throw Error(c)};
const expected='526138b81d35688b28c9184d665b6e972899a0c0';
const git=(cwd,...args)=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8'}).trim();
const readJson=p=>JSON.parse(readFileSync(p,'utf8'));
async function run(){
 must(process.argv.length===2&&process.env.GEOX_E2E01_CONFIG&&process.env.GEOX_R1_OBSERVE_DATABASE_URL&&process.env.GEOX_R1_OBSERVE_EXPECTED_ROLE,'R1_EXPLICIT_INPUT_REQUIRED');
 const cfg=readJson(process.env.GEOX_E2E01_CONFIG),kit=resolve(cfg.fdwKit),policyPath=resolve(cfg.ownerPolicy);
 const cook=cfg.profile==='COOK_STATION_TEST_ONLY';
 must(cfg.profile===undefined||cook,'R1_PROFILE_INVALID');
 must(!cook||process.env.GEOX_COOK_TEST_ONLY==='YES'&&Object.entries(cookScope).every(([k,v])=>COOK_AWDB_TEST_SCOPE_V1[k]===v),'COOK_TEST_ONLY_REQUIRED');
 const readScope=cook?cookScope:scope,readField=cook?cookField:field,readDb=cook?COOK_AWDB_TEST_DB_V1:'landos';
 const cursorSecret=process.env.GEOX_COOK_TEST_OBSERVATION_CURSOR_SECRET;
 must(!cook||typeof cursorSecret==='string'&&cursorSecret.length>=32&&cursorSecret.length<=512,'COOK_OBSERVATION_CURSOR_SECRET_REQUIRED');
 const fdw=readJson(join(kit,'.local','runtime-config.json'));
 must(fdw.expectedHead===expected&&fdw.keycloakUserAndGroupsConfirmed===true&&fdw.revocationEvidenceConfirmed===true&&fdw.keycloakClientSecret,'FDW_CONFIG');
 must(git(fdw.fdwCheckout,'rev-parse','HEAD')===expected&&git(fdw.fdwCheckout,'status','--porcelain','--untracked-files=no')==='','FDW_SUBJECT');
 const digests=readJson(new URL('./fdw-source-digests.json',import.meta.url));
 must(qualifyAcceptedAdapter(readFileSync(join(kit,'keycloak-identity.mjs'),'utf8'),digests.identity),'FDW_ACCEPTED_ADAPTER_DIGEST');
 const readPolicy=()=>cook?validateCookObservePolicy(readJson(policyPath),cfg.subject):validatePolicy(readJson(policyPath),cfg.subject);
 readPolicy();
 const u=new URL(process.env.GEOX_R1_OBSERVE_DATABASE_URL),role=process.env.GEOX_R1_OBSERVE_EXPECTED_ROLE;
 must(/^[a-z][a-z0-9_]{0,62}$/.test(role)&&role!=='geox_runtime_v1'&&['postgres:','postgresql:'].includes(u.protocol)&&u.hostname==='127.0.0.1'&&(cook?u.port!==''&&role==='geox_cook_test_reader':u.port==='15435')&&u.pathname==='/'+readDb&&u.username===role&&u.password&&!u.search&&!u.hash,'R1_DATABASE_BINDING');
 const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8'}).trim();
 must(/^[a-f0-9]{64}$/.test(cfg.pgContainerId),'R1_DATABASE_CONTAINER_IDENTITY');
 if(cook){
  must(docker('inspect','--format','{{.Id}} {{.State.Status}}',cfg.pgContainerId)===cfg.pgContainerId+' running'&&docker('port',cfg.pgContainerId,'5432/tcp')==='127.0.0.1:'+u.port,'COOK_DATABASE_CONTAINER_IDENTITY');
 }else must(docker('inspect','--format','{{.Id}} {{.State.Status}}','geox-product-e2e01-postgres')===cfg.pgContainerId+' running'&&docker('port','geox-product-e2e01-postgres','5432/tcp')==='127.0.0.1:15435'&&docker('inspect','--format','{{.State.Status}}','geox-v1-postgres')==='exited','R1_DATABASE_CONTAINER_IDENTITY');
 const pool=new Pool({connectionString:u.toString(),max:2,connectionTimeoutMillis:5000,options:'-c default_transaction_read_only=on -c statement_timeout=15000'});
 let app;
 try{
  const c=(await pool.query("SELECT current_database() db,session_user::text session_id,current_user::text current_id,current_setting('transaction_read_only') ro,NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls) safe,NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid) no_membership,NOT has_database_privilege(current_user,current_database(),'CREATE') no_db_create FROM pg_roles WHERE rolname=current_user")).rows[0];
  must(c?.db===readDb&&c.session_id===role&&c.current_id===role&&c.ro==='on'&&c.safe&&c.no_membership&&c.no_db_create,'R1_DATABASE_READONLY_ROLE_REQUIRED');
  const schemas=(await pool.query("SELECT count(*)::int n FROM pg_namespace WHERE nspname NOT LIKE 'pg_%' AND nspname<>'information_schema' AND (nspowner=(SELECT oid FROM pg_roles WHERE rolname=current_user) OR has_schema_privilege(current_user,oid,'CREATE'))")).rows[0];
  must(schemas.n===0,'R1_DATABASE_SCHEMA_CREATE_DENIED');
  const acl=(await pool.query("SELECT count(*)::int n FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname<>'information_schema' AND (c.relowner=(SELECT oid FROM pg_roles WHERE rolname=current_user) OR CASE WHEN c.relkind IN ('r','p','v','m','f') THEN has_table_privilege(current_user,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES') OR has_any_column_privilege(current_user,c.oid,'INSERT,UPDATE,REFERENCES') WHEN c.relkind='S' THEN has_sequence_privilege(current_user,c.oid,'USAGE,UPDATE') ELSE false END)")).rows[0];
  must(acl.n===0,'R1_DATABASE_WRITE_ACL_DENIED');
  const definer=(await pool.query("SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname<>'information_schema' AND (p.proowner=(SELECT oid FROM pg_roles WHERE rolname=current_user) OR (p.prosecdef AND has_schema_privilege(current_user,n.oid,'USAGE') AND has_function_privilege(current_user,p.oid,'EXECUTE')))")).rows[0];
  must(definer.n===0,'R1_DATABASE_PRIVILEGED_FUNCTION_DENIED');
  if(cook){
   // Verify the native inventory, geometry and fact columns with the actual read-only principal. No DDL or synthetic polygon.
   const row=(await pool.query('SELECT COALESCE(field_name,name) AS name,area_ha,updated_ts_ms FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',[readScope.tenant_id,readScope.project_id,readScope.group_id,readField])).rows;
   must(row.length===1&&typeof row[0].name==='string'&&row[0].name.trim()&&row[0].area_ha===null&&row[0].updated_ts_ms!==null&&Number.isSafeInteger(Number(row[0].updated_ts_ms))&&Number(row[0].updated_ts_ms)>=0,'COOK_NATIVE_STATION_INDEX_REQUIRED');
   await pool.query('SELECT polygon_geojson_json,updated_ts_ms FROM public.field_polygon_v1 LIMIT 0');
   await pool.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts LIMIT 0');
  }else{
   const ledger=await pool.query('SELECT migration_id,source_sha256,physical_sha256,subject_commit FROM geox_manager_v1.migration_ledger_v1');
   must(ledger.rowCount===1&&ledger.rows[0].migration_id==='geox.manager.p2-p4.persistence.v1'&&ledger.rows[0].source_sha256===cfg.migrationSource&&ledger.rows[0].physical_sha256===cfg.migrationPhysical&&ledger.rows[0].subject_commit===cfg.migrationSubject,'R1_DATABASE_LEDGER');
  }
  const {createIdentity}=await import(pathToFileURL(join(kit,'keycloak-identity.mjs')).href);
  const identity=await createIdentity({formalIdentityModuleUrl:pathToFileURL(join(fdw.fdwCheckout,'src','formal-identity.mjs')).href,issuer,audience:'fdw-business',siteClientId:'fdw-site',siteClientSecret:fdw.keycloakClientSecret,providerConfigVersion:'fdw-local-mapping-v1',mode:'customer',tenants:{acceptance:{canonicalTenantRef:tenant,organizationRef:{issuer,id:'fdw-local-organization-a',version:'1'},requiredGroup:'/fdw-manager-a',resourceGrants:[],capabilities:[]}}});
  const exists=async()=>{const r=await pool.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',[readScope.tenant_id,readScope.project_id,readScope.group_id,readField]);return r.rowCount===1;};
  const grants=cook?cookObserveDirectory(readPolicy,cfg.subject,exists):directory(readPolicy,cfg.subject,exists);
  const weatherSource=process.env.GEOX_R1_OBSERVE_WEATHER_SOURCE;
  must(!cook||!weatherSource&&!process.env.GEOX_R1_PDOK_HISTORICAL_DIRECTORY&&!process.env.GEOX_R1_BRO_SOIL_DIRECTORY,'COOK_CROSS_SCENE_SOURCE_DENIED');
  must(!weatherSource||['OPEN_METEO_CUSTOMER_GRID','KNMI_DAILY_STATION_ARCHIVE','KNMI_HOURLY_STATION_ARCHIVE'].includes(weatherSource),'R1_WEATHER_SOURCE_INVALID');
  const weatherKey=process.env.WEATHER_API_KEY;
  must(weatherSource!=='OPEN_METEO_CUSTOMER_GRID'||typeof weatherKey==='string'&&weatherKey.length>0&&weatherKey.length<=512&&!/\s/.test(weatherKey),'R1_WEATHER_LICENSED_API_KEY_REQUIRED');
  let knmiDailyArchive;
  if(weatherSource==='KNMI_DAILY_STATION_ARCHIVE'){
   const file=process.env.GEOX_R1_KNMI_DAILY_FILE,sha=process.env.GEOX_R1_KNMI_DAILY_SHA256,at=process.env.GEOX_R1_KNMI_DAILY_IMPORTED_AT;
   must(file&&sha&&at&&statSync(file).isFile()&&statSync(file).size<=8*1024*1024,'R1_KNMI_ARCHIVE_INPUT');
   knmiDailyArchive=parseKnmiDailyArchiveDisplayV1(readFileSync(file),sha,at);
  }
  let knmiHourlyArchive;
  if(weatherSource==='KNMI_HOURLY_STATION_ARCHIVE'){
   const file=process.env.GEOX_R1_KNMI_HOURLY_FILE,sha=process.env.GEOX_R1_KNMI_HOURLY_SHA256,at=process.env.GEOX_R1_KNMI_HOURLY_IMPORTED_AT;
   must(file&&sha&&at&&statSync(file).isFile()&&statSync(file).size<=2*1024*1024,'R1_KNMI_HOURLY_INPUT');
   knmiHourlyArchive=parseKnmiStationHourlyHistoryV1(readFileSync(file),sha,at);
  }
  let publicHistoricalCrop;
  if(process.env.GEOX_R1_PDOK_HISTORICAL_DIRECTORY){
   const root=resolve(process.env.GEOX_R1_PDOK_HISTORICAL_DIRECTORY),raw=join(root,'PDOK-ORIGINAL.geojson'),receipt=join(root,'SOURCE-RECEIPT.json');
   must(statSync(raw).isFile()&&statSync(raw).size<=1000000&&statSync(receipt).isFile()&&statSync(receipt).size<=16384,'R1_PDOK_HISTORICAL_INPUT');
   const archive=parsePdokHistoricalCropReferenceV1(readFileSync(raw),readFileSync(receipt),'c0c90cffb60894fef08f2a72d0980f267736a2fc45686c46bda319ca76c5e133');
   publicHistoricalCrop={scope:{...scope,field_id:field},archive};
  }
  let publicSoilReference;
  if(process.env.GEOX_R1_BRO_SOIL_DIRECTORY){
   must(publicHistoricalCrop,'R1_BRO_REQUIRES_EXACT_PUBLIC_PARCEL');
   const root=resolve(process.env.GEOX_R1_BRO_SOIL_DIRECTORY);
   const read=(name,max)=>{const file=join(root,name),s=statSync(file);must(s.isFile()&&s.size>0&&s.size<=max,'R1_BRO_ARCHIVE_INPUT');return readFileSync(file);};
   publicSoilReference=parseBroPublicSoilReferenceV1(read('FEATURE-INFO.original',2000000),read('CAPABILITIES.xml',2000000),read('SOURCE-RECEIPT.json',16384),BRO_ORIGINAL_HASHES);
  }
  // Separate owner display grant: optional, revocable and never derived from land
  // or observation permission. The file is not generated by this reader.
  let nativeTwinRead;
  const nativePolicyPath=process.env.GEOX_COOK_NATIVE_TWIN_DISPLAY_POLICY;
  if(nativePolicyPath){
   must(cook,'COOK_NATIVE_DISPLAY_PROFILE_REQUIRED');
   const chain='test:cook-r1-native-gfs-v1';
   const scope=COOK_AWDB_TEST_SCOPE_V1;
   const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
   const policy=()=>{
    const file=resolve(nativePolicyPath);
    must(statSync(file).isFile()&&statSync(file).size<=8192,'COOK_NATIVE_DISPLAY_POLICY_FILE');
    const p=readJson(file),k=['schema','decision','subject','scope','runtime_chain_id','permission','approval_ref','status','expires_at'];
    must(p&&Object.keys(p).length===k.length&&k.every(x=>Object.hasOwn(p,x))&&p.schema==='geox.local-owner-cook-native-twin.v1'&&p.decision==='AUTHORIZE_COOK_NATIVE_TWIN_DISPLAY_TEST_ONLY'&&p.subject===cfg.subject&&p.runtime_chain_id===chain&&p.permission==='TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY'&&['ACTIVE','REVOKED'].includes(p.status)&&typeof p.approval_ref==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(p.approval_ref)&&Number.isFinite(Date.parse(p.expires_at))&&new Date(p.expires_at).toISOString()===p.expires_at&&Object.keys(p.scope??{}).length===6&&Object.entries(scope).every(([k,v])=>p.scope[k]===v),'COOK_NATIVE_DISPLAY_POLICY_INVALID');
    return p;
   };
   policy();
   const current=()=>{
    const p=policy(),land=readPolicy(),now=Date.now();
    if(p.status!=='ACTIVE'||land.land.status!=='ACTIVE'||Date.parse(p.expires_at)<=now||Date.parse(land.land.expires_at)<=now)return null;
    return {p,land,now,sha:hash({p,land}),until:Math.min(now+15000,Date.parse(p.expires_at),Date.parse(land.land.expires_at))};
   };
   const nativeApi=new PostgresMcftFieldTwinReadApiV1(pool);
   nativeTwinRead={
    readApi:nativeApi,
    async resolveGrant({authority:a,request_sha256}){
     const c=current();
     if(!c||a.actor_id!=='fdw_'+cfg.subject||a.action!=='READ_FIELD_GEOMETRY'||a.mapping_version!=='fdw-local-mapping-v1'||a.valid_until_ms<=c.now||!Object.entries(cookScope).every(([k,v])=>a[k]===v))return null;
     const expectedRef={issuer:'urn:geox:local-owner:cook-observe',id:c.land.land.approval_ref,version:String(c.land.revision)+':'+hash(c.land)};
     if(hash(a.grant_source_ref)!==hash(expectedRef))return null;
     return {permission:'TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY',request_sha256,approval_ref:c.p.approval_ref,checked_at:new Date(c.now).toISOString(),valid_until:new Date(Math.min(c.until,a.valid_until_ms)).toISOString(),scope,runtime_chain_id:chain,policy_sha256:c.sha};
    },
    async isCurrent(g){const c=current();return !!c&&c.sha===g.policy_sha256&&c.p.approval_ref===g.approval_ref&&g.runtime_chain_id===chain&&Date.parse(g.valid_until)>c.now;}
   };
  }
  const readCookForecast=createNoaaStationHourlyDisplayReaderV1();
  app=createManagerObserveReadOnlyAppV1(pool,{nativeTwinRead,observationHistory:cook?{cursorSecret,resolveDisplayGrants:grants.resolveDisplayGrants}:undefined,recordedContext:publicHistoricalCrop?{resolveDisplay:async()=>null,publicHistoricalCrop,publicSoilReference}:undefined,fieldContext:cook?{stationWeather:{scope:cookScope,read:()=>readAwdbStationWeatherTestV1(pool,readCookForecast)}}:weatherSource==='OPEN_METEO_CUSTOMER_GRID'?{weatherGrid:location=>readExactFieldWeatherGridV1(location,weatherKey)}:knmiHourlyArchive?{knmiHourlyArchive}:knmiDailyArchive?{knmiDailyArchive}:undefined,identity,issuer,canonicalTenantRef:tenant,resolveLandInventory:grants.resolveLandInventory,resolveLandGrant:async x=>['READ_FIELD_GEOMETRY','READ_SOIL_DOCUMENT','READ_CROP_REVIEW'].includes(x.action)?grants.resolveLandGrant(x):null});
  // Reuse existing READ_CROP_REVIEW grant. A07/A08 still require the original
  // independent display resolver ports; absent live approval, content is unavailable.
  app.addHook('onRequest',async(req,reply)=>{
   if(req.headers.host!=='127.0.0.1:14176'||!isManagerObserveRead(req.method,req.raw.url))return reply.code(403).send({ok:false,error:'R1_LOCAL_READ_SCOPE_DENIED'});
  });
  await app.listen({host:'127.0.0.1',port:14176});
  console.log(cook?'R1_COOK_OBSERVE_LOCAL_READY / EXPLICIT_OWNER_POLICY / TEST_ONLY / WEATHER_PERSISTED_READ / NOAA_ON_DEMAND_NONBLOCKING':'R1_OBSERVE_LOCAL_READY / EXISTING_LAND_POLICY / OBSERVATION_DISPLAY_GRANT_NOT_BOUND');
  let stopping=false;
  for(const sig of ['SIGINT','SIGTERM'])process.once(sig,async()=>{if(stopping)return;stopping=true;try{await app.close();await pool.end();}catch{process.exitCode=2;}});
 }catch(e){await app?.close().catch(()=>{});await pool.end().catch(()=>{});throw e;}
}
run().catch(e=>{const code=typeof e?.message==='string'&&/^[A-Z][A-Z0-9_]+$/.test(e.message)?e.message:'R1_LOCAL_START_FAILED';console.error(code);process.exitCode=1;});
