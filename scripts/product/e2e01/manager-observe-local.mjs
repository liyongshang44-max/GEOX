// Isolated composition only: existing FDW identity, existing owner land policy,
// native R1 read app. Never provisions a role, grants data rights or starts a writer.
import {readFileSync,statSync} from 'node:fs';
import {parseBroPublicSoilReferenceV1,BRO_ORIGINAL_HASHES} from '../../../apps/server/src/services/bro_public_soil_reference_v1.ts';
import {parsePdokHistoricalCropReferenceV1} from '../../../apps/server/src/services/pdok_historical_crop_reference_v1.ts';
import {parseKnmiStationHourlyHistoryV1} from '../../../apps/server/src/domain/agronomy/knmi_station_hourly_history_v1.ts';
import {parseKnmiDailyArchiveDisplayV1} from '../../../apps/server/src/services/knmi_historical_weather_display_v1.ts';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {Pool} from 'pg';
import {readExactFieldWeatherGridV1} from '../../../apps/server/src/services/weather_provider_v1.ts';
import {createManagerObserveReadOnlyAppV1} from '../../../apps/server/src/modules/product/manager_observe_readonly_app_v1.ts';
import {directory,validatePolicy,field,scope,tenant,issuer} from './contract.mjs';
import {qualifyAcceptedAdapter} from './fdw-adapter-binding.mjs';
import {isManagerObserveRead} from './gateway-derive.mjs';
const must=(v,c)=>{if(!v)throw Error(c)};
const expected='526138b81d35688b28c9184d665b6e972899a0c0';
const git=(cwd,...args)=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8'}).trim();
const readJson=p=>JSON.parse(readFileSync(p,'utf8'));
async function run(){
 must(process.argv.length===2&&process.env.GEOX_E2E01_CONFIG&&process.env.GEOX_R1_OBSERVE_DATABASE_URL&&process.env.GEOX_R1_OBSERVE_EXPECTED_ROLE,'R1_EXPLICIT_INPUT_REQUIRED');
 const cfg=readJson(process.env.GEOX_E2E01_CONFIG),kit=resolve(cfg.fdwKit),policyPath=resolve(cfg.ownerPolicy);
 const fdw=readJson(join(kit,'.local','runtime-config.json'));
 must(fdw.expectedHead===expected&&fdw.keycloakUserAndGroupsConfirmed===true&&fdw.revocationEvidenceConfirmed===true&&fdw.keycloakClientSecret,'FDW_CONFIG');
 must(git(fdw.fdwCheckout,'rev-parse','HEAD')===expected&&git(fdw.fdwCheckout,'status','--porcelain','--untracked-files=no')==='','FDW_SUBJECT');
 const digests=readJson(new URL('./fdw-source-digests.json',import.meta.url));
 must(qualifyAcceptedAdapter(readFileSync(join(kit,'keycloak-identity.mjs'),'utf8'),digests.identity),'FDW_ACCEPTED_ADAPTER_DIGEST');
 const readPolicy=()=>validatePolicy(readJson(policyPath),cfg.subject);
 readPolicy();
 const u=new URL(process.env.GEOX_R1_OBSERVE_DATABASE_URL),role=process.env.GEOX_R1_OBSERVE_EXPECTED_ROLE;
 must(/^[a-z][a-z0-9_]{0,62}$/.test(role)&&role!=='geox_runtime_v1'&&['postgres:','postgresql:'].includes(u.protocol)&&u.hostname==='127.0.0.1'&&u.port==='15435'&&u.pathname==='/landos'&&u.username===role&&u.password&&!u.search&&!u.hash,'R1_DATABASE_BINDING');
 const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8'}).trim();
 must(/^[a-f0-9]{64}$/.test(cfg.pgContainerId)&&docker('inspect','--format','{{.Id}} {{.State.Status}}','geox-product-e2e01-postgres')===cfg.pgContainerId+' running'&&docker('port','geox-product-e2e01-postgres','5432/tcp')==='127.0.0.1:15435'&&docker('inspect','--format','{{.State.Status}}','geox-v1-postgres')==='exited','R1_DATABASE_CONTAINER_IDENTITY');
 const pool=new Pool({connectionString:u.toString(),max:2,connectionTimeoutMillis:5000,options:'-c default_transaction_read_only=on -c statement_timeout=15000'});
 let app;
 try{
  const c=(await pool.query("SELECT current_database() db,session_user::text session_id,current_user::text current_id,current_setting('transaction_read_only') ro,NOT(rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls) safe,NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid) no_membership,NOT has_database_privilege(current_user,current_database(),'CREATE') no_db_create FROM pg_roles WHERE rolname=current_user")).rows[0];
  must(c?.db==='landos'&&c.session_id===role&&c.current_id===role&&c.ro==='on'&&c.safe&&c.no_membership&&c.no_db_create,'R1_DATABASE_READONLY_ROLE_REQUIRED');
  const schemas=(await pool.query("SELECT count(*)::int n FROM pg_namespace WHERE nspname NOT LIKE 'pg_%' AND nspname<>'information_schema' AND (nspowner=(SELECT oid FROM pg_roles WHERE rolname=current_user) OR has_schema_privilege(current_user,oid,'CREATE'))")).rows[0];
  must(schemas.n===0,'R1_DATABASE_SCHEMA_CREATE_DENIED');
  const acl=(await pool.query("SELECT count(*)::int n FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname<>'information_schema' AND (c.relowner=(SELECT oid FROM pg_roles WHERE rolname=current_user) OR CASE WHEN c.relkind IN ('r','p','v','m','f') THEN has_table_privilege(current_user,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES') OR has_any_column_privilege(current_user,c.oid,'INSERT,UPDATE,REFERENCES') WHEN c.relkind='S' THEN has_sequence_privilege(current_user,c.oid,'USAGE,UPDATE') ELSE false END)")).rows[0];
  must(acl.n===0,'R1_DATABASE_WRITE_ACL_DENIED');
  const definer=(await pool.query("SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname<>'information_schema' AND (p.proowner=(SELECT oid FROM pg_roles WHERE rolname=current_user) OR (p.prosecdef AND has_schema_privilege(current_user,n.oid,'USAGE') AND has_function_privilege(current_user,p.oid,'EXECUTE')))")).rows[0];
  must(definer.n===0,'R1_DATABASE_PRIVILEGED_FUNCTION_DENIED');
  const ledger=await pool.query('SELECT migration_id,source_sha256,physical_sha256,subject_commit FROM geox_manager_v1.migration_ledger_v1');
  must(ledger.rowCount===1&&ledger.rows[0].migration_id==='geox.manager.p2-p4.persistence.v1'&&ledger.rows[0].source_sha256===cfg.migrationSource&&ledger.rows[0].physical_sha256===cfg.migrationPhysical&&ledger.rows[0].subject_commit===cfg.migrationSubject,'R1_DATABASE_LEDGER');
  const {createIdentity}=await import(pathToFileURL(join(kit,'keycloak-identity.mjs')).href);
  const identity=await createIdentity({formalIdentityModuleUrl:pathToFileURL(join(fdw.fdwCheckout,'src','formal-identity.mjs')).href,issuer,audience:'fdw-business',siteClientId:'fdw-site',siteClientSecret:fdw.keycloakClientSecret,providerConfigVersion:'fdw-local-mapping-v1',mode:'customer',tenants:{acceptance:{canonicalTenantRef:tenant,organizationRef:{issuer,id:'fdw-local-organization-a',version:'1'},requiredGroup:'/fdw-manager-a',resourceGrants:[],capabilities:[]}}});
  const exists=async()=>{const r=await pool.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',[scope.tenant_id,scope.project_id,scope.group_id,field]);return r.rowCount===1;};
  const grants=directory(readPolicy,cfg.subject,exists);
  const weatherSource=process.env.GEOX_R1_OBSERVE_WEATHER_SOURCE;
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
  app=createManagerObserveReadOnlyAppV1(pool,{recordedContext:publicHistoricalCrop?{resolveDisplay:async()=>null,publicHistoricalCrop,publicSoilReference}:undefined,fieldContext:weatherSource==='OPEN_METEO_CUSTOMER_GRID'?{weatherGrid:location=>readExactFieldWeatherGridV1(location,weatherKey),weatherScope:{...scope,field_id:field}}:knmiHourlyArchive?{knmiHourlyArchive,weatherScope:{...scope,field_id:field}}:knmiDailyArchive?{knmiDailyArchive,weatherScope:{...scope,field_id:field}}:undefined,identity,issuer,canonicalTenantRef:tenant,resolveLandInventory:grants.resolveLandInventory,resolveLandGrant:async x=>['READ_FIELD_GEOMETRY','READ_SOIL_DOCUMENT','READ_CROP_REVIEW'].includes(x.action)?grants.resolveLandGrant(x):null});
  // Reuse existing READ_CROP_REVIEW grant. A07/A08 still require the original
  // independent display resolver ports; absent live approval, content is unavailable.
  app.addHook('onRequest',async(req,reply)=>{
   if(req.headers.host!=='127.0.0.1:14176'||!isManagerObserveRead(req.method,req.raw.url))return reply.code(403).send({ok:false,error:'R1_LOCAL_READ_SCOPE_DENIED'});
  });
  await app.listen({host:'127.0.0.1',port:14176});
  console.log('R1_OBSERVE_LOCAL_READY / EXISTING_LAND_POLICY / OBSERVATION_DISPLAY_GRANT_NOT_BOUND');
  let stopping=false;
  for(const sig of ['SIGINT','SIGTERM'])process.once(sig,async()=>{if(stopping)return;stopping=true;try{await app.close();await pool.end();}catch{process.exitCode=2;}});
 }catch(e){await app?.close().catch(()=>{});await pool.end().catch(()=>{});throw e;}
}
run().catch(e=>{const code=typeof e?.message==='string'&&/^[A-Z][A-Z0-9_]+$/.test(e.message)?e.message:'R1_LOCAL_START_FAILED';console.error(code);process.exitCode=1;});
