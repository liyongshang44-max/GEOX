import {PostgresMcftFieldTwinReadApiV1} from '../../../apps/server/src/services/mcft_field_twin_read_api_v1.ts';
import {admitCustomerMcftDisplayV1} from './customer-mcft-display.mjs';
import {createOwnerPolicyNativeTwinComposition} from '../t14/owner-policy-composition.mjs';
// Local-only composition. Never imported by Commercial Server, MCFT or a deployment entry.
import Fastify from 'fastify';
import {AsyncLocalStorage} from 'node:async_hooks';
import {diagnosticPorts} from './authority-diagnostic.mjs';
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createLocalFieldWeatherReaders,createLocalFieldWeatherRefreshWindows} from './customer-field-weather-readers.mjs';
import {createCustomerFieldS2Reader} from './customer-field-s2-reader.mjs';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {S3CompatiblePrivateEvidenceObjectClientV1} from '../../../apps/server/src/external_evidence/s3_compatible_private_evidence_object_client_v1.ts';
import {readRetainedS2FieldReferenceV1,readS2IncrementalFieldReferenceV1} from '../../../apps/server/src/services/retained_s2_field_reference_v1.ts';
import {retainedKnmiStationReferenceV1,RETAINED_E2E02_GEOMETRY_SHA256} from '../../../apps/server/src/domain/agronomy/knmi_station_history_v1.ts';
import {parsePdokHistoricalCropReferenceV1} from '../../../apps/server/src/services/pdok_historical_crop_reference_v1.ts';
import {resolveFieldRegionHintV1} from '../../../apps/server/src/services/field_region_hint_v1.ts';
import {readCurrentSoilGridsPublicReferenceV1} from '../../../apps/server/src/services/soilgrids_public_reference_v1.ts';
import {parseBroPublicSoilReferenceV1,readCurrentBroPublicSoilReferenceV1,BRO_ORIGINAL_HASHES} from '../../../apps/server/src/services/bro_public_soil_reference_v1.ts';
import {qualifyAcceptedAdapter} from './fdw-adapter-binding.mjs';
import {resolve,join,dirname} from 'node:path';
import {homedir} from 'node:os';
import {createMetRequestCadenceFileV1,createMetLocalRetentionFileV1} from '../../../apps/server/src/services/met_weather_forecast_v1.ts';
import {createOwnerNativeScienceComposition} from './owner-native-science.mjs';
import {pathToFileURL} from 'node:url';
import {createManagerReviewedSowingReaderV1} from '../../../apps/server/src/domain/decision/manager_reviewed_sowing_reader_v1.ts';
import {composeCustomerScienceReadersV1} from '../../../apps/server/src/domain/decision/manager_customer_science_composition_v1.ts';
import {prepareCustomerAdrManagerEntry,customerAdrLocalGatewayBinding} from './customer-adr-local-admission.mjs';
import {composeCustomerAdrBasisSelectionV1} from './customer-adr-basis-trace.mjs';
import {prepareCustomerAdrNativeReviewV1} from './customer-adr-native-review-admission.mjs';
import {isDeepStrictEqual} from 'node:util';
import {withReviewedPdfPhosphorusLabelV1} from '../../../apps/server/src/domain/decision/manager_reviewed_phosphorus_pdf_label_reader_v1.ts';
import {execFileSync} from 'node:child_process';
import {ManagerAuthorityErrorV1} from '../../../apps/server/src/auth/manager_authority_v1.ts';
import {ProgramHoldV1} from '../../../apps/server/src/domain/program/manager_field_program_v1.ts';
import {validManagerPolygonV1} from '../../../apps/server/src/domain/field/manager_polygon_v1.ts';
import {previewDeereOnlineFieldV1} from '../../../apps/server/src/adapters/external_operations/john_deere/deere_online_field_preview_v1.ts';
import {createDatabasePool} from '../../../apps/server/src/infra/database.ts';
import {registerManagerPilotModuleV1} from '../../../apps/server/src/modules/product/registerManagerPilotModuleV1.ts';
import {localCustomerRouteDenialV1,registerManagerLocalCustomerHostV1,composeLocalCustomerAutonomousTrialV1} from './manager-local-customer-host.mjs';
import {independentFarmSetupReaderV1} from '../../../apps/server/src/routes/manager_independent_farm_setup_v1.ts';
import {managerIndependentFarmSowingBrokerV1} from '../../../apps/server/src/domain/program/manager_independent_farm_sowing_broker_v1.ts';
import {managerRoute,createBodyAllowed,directory,validatePolicy,field,w123Field,deereField,w123ReferenceEnabled,historicalProductionAllowed,scope,tenant,issuer,hash,customerWorkspaceProfile,customerWorkspaceDirectory,customerWorkspaceLiveRoute,customerHistoricalProductionAllowed,customerWorkspaceCreateBodyAllowed,customerAdditionalRegistrationGrantCurrent,customerAdditionalBoundaryGrantCurrent,customerAdditionalFirstSeasonGrantCurrent,customerAdditionalNextSeasonGrantCurrent,customerAdditionalOperatingWriteCurrent,customerAdditionalMeasureWriteCurrent,customerActiveSeasonIntakeCurrent,customerAdditionalSeedParticipants,customerAdditionalSeedConsumption,customerAdditionalSeedConfirmation,customerWorkspaceWeatherAccess,customerWeatherSourceForField,customerWorkspacePublicEnvironmentSelection,createCustomerProductionScienceReader,customerLocalDeviceDisplay} from './contract.mjs';
import {evaluatePreseasonSoilAcidityV1} from '../../../apps/server/src/domain/agronomy/preseason-soil-acidity-v1.mjs';
const must=(v,c)=>{if(!v)throw Error(c)};
// Only a trusted native TEST_ONLY host can supply these ports. CLI config alone cannot enable them.
export async function startManagerLocal(options={}){
 const native=options.customerAdrNativeComposition;
 if(native){
  try{must(native.mode==='TEST_ONLY'&&typeof native.close==='function'&&typeof native.resolveVerifiedReviewedSowing==='function'&&typeof native.resolveVerifiedPhosphorusPdfLabel==='function'&&native.backend&&
   options.customerAdrBackend===undefined&&options.resolveVerifiedReviewedSowing===undefined&&options.resolveVerifiedPhosphorusPdfLabel===undefined,'CUSTOMER_ADR_NATIVE_COMPOSITION_REQUIRED');
  return await startManagerLocalInternal({...options,customerAdrBackend:native.backend,resolveVerifiedReviewedSowing:native.resolveVerifiedReviewedSowing,resolveVerifiedPhosphorusPdfLabel:native.resolveVerifiedPhosphorusPdfLabel});}
  catch(e){if(typeof native.close==='function')native.close();throw e;}
 }
 return startManagerLocalInternal(options);
}
async function startManagerLocalInternal({customerAdrBackend,resolveVerifiedReviewedSowing,resolveVerifiedPhosphorusPdfLabel,executionEvidenceReader,admittedIrrigation,customerAdrNativeComposition,deereEquipmentDirectory,registeredDeviceDiscovery,customerAdrReviewSource,mcftDisplay,seasonThermalHistory,autonomousProductTrial}={}){
const root=resolve(process.cwd());
const configPath=resolve(process.env.GEOX_E2E01_CONFIG);
const readConfig=()=>JSON.parse(readFileSync(configPath,'utf8'));
const cfg=readConfig();
const kit=resolve(cfg.fdwKit), policyPath=resolve(cfg.ownerPolicy);
const r2=cfg.r2DecisionWorkbench==='TEST_ONLY';
must(cfg.r2DecisionWorkbench===undefined||r2,'R2_MODE_INVALID');
const independent=cfg.customerWorkspace==='TEST_ONLY';
must(cfg.customerWorkspace===undefined||independent&&r2,'CUSTOMER_WORKSPACE_MODE_INVALID');
const readPolicy=()=>JSON.parse(readFileSync(policyPath,'utf8'));
const customer=independent?customerWorkspaceProfile(readPolicy(),cfg.subject):null;
if(customerAdrNativeComposition){
 const edge=customerAdrLocalGatewayBinding(cfg,customer,readPolicy()),b=customerAdrNativeComposition.binding;
 must(edge&&b?.mode==='TEST_ONLY'&&customerAdrNativeComposition.organizationId===customer?.organizationRef.id&&
  b.fieldId===edge.field_id&&b.approvalRef===edge.route_approval_ref&&b.validUntil===edge.valid_until&&
  isDeepStrictEqual(b.structuredSlots,edge.slots)&&isDeepStrictEqual(b.pdfSlots,edge.pdf_slots?.map(x=>x.slotId)??[])&&
  isDeepStrictEqual(b.sourceSelections,edge.pdf_registration_sources?.map(x=>x.selectionId)??[])&&
  (!b.pdfSlots.length||edge.pdf_draft_enabled===true),'CUSTOMER_ADR_NATIVE_ROUTE_BINDING_MISMATCH');
}
const customerAdr=prepareCustomerAdrManagerEntry({config:cfg,profile:customer,readConfig,readPolicy,backend:customerAdrBackend});
must(resolveVerifiedReviewedSowing===undefined||customerAdr.customerAdrSources&&typeof resolveVerifiedReviewedSowing==='function','CUSTOMER_ADR_REVIEWED_PROJECTION_REQUIRES_ADMITTED_ENTRY');
must(resolveVerifiedPhosphorusPdfLabel===undefined||customerAdr.customerAdrSources&&typeof resolveVerifiedPhosphorusPdfLabel==='function','CUSTOMER_ADR_PDF_LABEL_REQUIRES_ADMITTED_ENTRY');
must(executionEvidenceReader===undefined||customer&&cfg.r2ExecutionEvidence==='TEST_ONLY'&&
 typeof executionEvidenceReader.resolveDisplay==='function'&&typeof executionEvidenceReader.resolveExecutionCase==='function','F13_CUSTOMER_ADMISSION_REQUIRED');
must(cfg.r2ExecutionEvidence===undefined||cfg.r2ExecutionEvidence==='TEST_ONLY'&&executionEvidenceReader,'F13_TRUSTED_READER_REQUIRED');
// A trusted host may supply the existing exact native pair authorization
// and irrigation reader together. Neither CLI nor JSON policy can create it.
must(admittedIrrigation===undefined||independent&&admittedIrrigation?.testOnly===true&&
 typeof admittedIrrigation.select==='function'&&typeof admittedIrrigation.readInputs==='function'&&
 (admittedIrrigation.retained===undefined||typeof admittedIrrigation.retained==='function'),'CUSTOMER_IRRIGATION_TRUSTED_TEST_ONLY_COMPOSITION_REQUIRED');

// Independently authorized, retained read-only source port. No CLI or JSON
// option grants equipment access, and no legacy Sandbox fallback.
must(deereEquipmentDirectory===undefined||customer&&deereEquipmentDirectory?.mode==='TEST_ONLY'&&typeof deereEquipmentDirectory.read==='function','DEERE_EQUIPMENT_TRUSTED_TEST_ONLY_COMPOSITION_REQUIRED');
must(registeredDeviceDiscovery===undefined||customer&&r2&&autonomousProductTrial===undefined&&registeredDeviceDiscovery?.mode==='TEST_ONLY'&&typeof registeredDeviceDiscovery.read==='function','REGISTERED_DEVICE_DISCOVERY_TRUSTED_TEST_ONLY_COMPOSITION_REQUIRED');
must(mcftDisplay===undefined||customer,'MCFT_CUSTOMER_TRUSTED_TEST_ONLY_COMPOSITION_REQUIRED');
const mcftReadPorts=admitCustomerMcftDisplayV1(mcftDisplay);
// No environment toggle or customer policy alone can grant a simulation runtime.
must(autonomousProductTrial===undefined||customer&&r2&&autonomousProductTrial.mode==='TEST_ONLY'&&autonomousProductTrial.isolated_database===true&&autonomousProductTrial.external_sources_disabled===true,'AUTONOMOUS_PRODUCT_TRIAL_TRUSTED_ISOLATED_COMPOSITION_REQUIRED');
// Existing retained historical data must be independently authorized by a
// trusted TEST_ONLY reader; no CLI/JSON option can supply it.
must(seasonThermalHistory===undefined||customer&&seasonThermalHistory.mode==='TEST_ONLY'&&typeof seasonThermalHistory.read==='function'&&typeof seasonThermalHistory.assertCurrent==='function','CUSTOMER_THERMAL_HISTORY_TRUSTED_TEST_ONLY_COMPOSITION_REQUIRED');
const activeTenant=customer?.tenantRef??tenant, activeScope=customer?.scope??scope;
const fdw=JSON.parse(readFileSync(join(kit,'.local','runtime-config.json'),'utf8'));
const expected='526138b81d35688b28c9184d665b6e972899a0c0';
must(fdw.expectedHead===expected&&fdw.keycloakUserAndGroupsConfirmed===true&&fdw.revocationEvidenceConfirmed===true&&fdw.keycloakClientSecret,'FDW_CONFIG');
must(execFileSync('git',['-C',fdw.fdwCheckout,'rev-parse','HEAD'],{encoding:'utf8'}).trim()===expected,'FDW_SUBJECT');
must(execFileSync('git',['-C',fdw.fdwCheckout,'status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim()==='','FDW_TRACKED_DRIFT');
const sourceDigests=JSON.parse(readFileSync(new URL('./fdw-source-digests.json',import.meta.url),'utf8'));
must(qualifyAcceptedAdapter(readFileSync(join(kit,'keycloak-identity.mjs'),'utf8'),sourceDigests.identity),'FDW_ACCEPTED_ADAPTER_DIGEST');
console.log('FDW_PHASE4_ACCEPTED_ADAPTER_EXACT=PASS');
const {createIdentity}=await import(pathToFileURL(join(kit,'keycloak-identity.mjs')).href);
const identity=await createIdentity({formalIdentityModuleUrl:pathToFileURL(join(fdw.fdwCheckout,'src','formal-identity.mjs')).href,issuer,audience:'fdw-business',siteClientId:'fdw-site',siteClientSecret:fdw.keycloakClientSecret,providerConfigVersion:'fdw-local-mapping-v1',mode:'customer',tenants:{acceptance:{canonicalTenantRef:activeTenant,organizationRef:customer?.organizationRef??{issuer,id:'fdw-local-organization-a',version:'1'},requiredGroup:customer?.requiredGroup??'/fdw-manager-a',resourceGrants:[],capabilities:['CREATE_FIELD']}}});
const url=new URL(process.env.GEOX_E2E01_DATABASE_URL);
must(['postgres:','postgresql:'].includes(url.protocol)&&url.hostname==='127.0.0.1'&&url.port==='15435'&&url.pathname==='/landos'&&url.username==='geox_runtime_v1'&&url.password&&!url.search&&!url.hash,'DATABASE_BINDING');
const pool=createDatabasePool(url.toString());
autonomousProductTrial=composeLocalCustomerAutonomousTrialV1({customer,pool,readPolicy,autonomousProductTrial});
if(!independent)validatePolicy(readPolicy(),cfg.subject,r2);
const check=await pool.query("SELECT current_database() db,session_user::text AS session_id,current_user::text AS current_id, NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls) safe, NOT pg_has_role(rolname,'geox_product_migration_owner_v1','MEMBER') separated, NOT has_schema_privilege(rolname,'geox_manager_v1','CREATE') no_create FROM pg_roles WHERE rolname=current_user");
const c=check.rows[0];
must(c?.db==='landos'&&c.session_id==='geox_runtime_v1'&&c.current_id===c.session_id&&c.safe&&c.separated&&c.no_create,'DATABASE_ROLE');
const ledger=await pool.query("SELECT migration_id,source_sha256,physical_sha256,subject_commit FROM geox_manager_v1.migration_ledger_v1");
must(ledger.rowCount===1&&ledger.rows[0].migration_id==='geox.manager.p2-p4.persistence.v1'&&ledger.rows[0].source_sha256===cfg.migrationSource&&ledger.rows[0].physical_sha256===cfg.migrationPhysical&&ledger.rows[0].subject_commit===cfg.migrationSubject,'DATABASE_LEDGER');
const acl=await pool.query("SELECT c.relname, has_table_privilege(current_user,c.oid,'SELECT') r, has_table_privilege(current_user,c.oid,'INSERT') i, (has_table_privilege(current_user,c.oid,'UPDATE') OR has_any_column_privilege(current_user,c.oid,'UPDATE') OR has_table_privilege(current_user,c.oid,'DELETE') OR has_table_privilege(current_user,c.oid,'TRUNCATE') OR has_table_privilege(current_user,c.oid,'TRIGGER') OR has_any_column_privilege(current_user,c.oid,'REFERENCES')) forbidden FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='geox_manager_v1' AND c.relkind='r'");
must(acl.rowCount===6&&acl.rows.every(x=>x.r&&!x.forbidden&&x.i===(x.relname!=='migration_ledger_v1')),'DATABASE_ACL');
const exists=async(fid=field)=>{const r=await pool.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',[activeScope.tenant_id,activeScope.project_id,activeScope.group_id,fid]);return r.rowCount===1};

const setupSection=customer&&readPolicy().r2_independent_farm_setup;
const setupConfig=setupSection?{
 mode:'TEST_ONLY',workspace_name:customer.farm_name,farm_id:readPolicy().r2_farm_scope.farm_id,anchor:customer.field_id,second:customer.second_field_id,
 resolveAdditionalSeedParticipants(a,key,purpose){return customerAdditionalSeedParticipants(readPolicy(),customer,a,key,Date.now,purpose);},
 // No trusted receipt source is configured in this composition; this is a
 // scope check only and does not mount the stock-consumption route by itself.
 resolveAdditionalSeedConsumption(a,voucher){
  return cfg.writeAdmitted===true?customerAdditionalSeedConsumption(readPolicy(),customer,a,voucher):null;
 },
 async resolveCapability(a,action){
  const p=readPolicy(), fresh=customerWorkspaceProfile(p,cfg.subject), g=p.r2_independent_farm_setup, f=p.r2_farm_scope,now=Date.now();
  if(!g||g.status!=='ACTIVE'||p.status!=='ACTIVE'||f?.status!=='ACTIVE'||!g.actions.includes(action)||
     a.actor_id!=='fdw_'+cfg.subject||a.tenant_id!==fresh.scope.tenant_id||a.project_id!==fresh.scope.project_id||a.group_id!==fresh.scope.group_id||
     a.field_id!==customer.field_id||fresh.farm_name!==customer.farm_name||fresh.field_id!==customer.field_id||fresh.second_field_id!==customer.second_field_id||f.farm_id!==setupConfig.farm_id||
     Math.min(Date.parse(p.expires_at),Date.parse(g.valid_until),Date.parse(f.valid_until))<=now)return null;
  return {action,actor_id:a.actor_id,tenant_id:a.tenant_id,farm_id:f.farm_id,anchor:fresh.field_id,second:fresh.second_field_id,
   source_ref:{issuer:'urn:geox:independent-test-farm-owner',id:g.approval_ref,version:hash(JSON.stringify([g,p.revision]))},valid_until_ms:Math.min(now+10000,Date.parse(g.valid_until),Date.parse(p.expires_at),Date.parse(f.valid_until))};
 }
}:null;
// Existing explicit TEST_ONLY activation, now applied to the exact current
// independently granted field. Transactional program and season authorities
// are also rechecked by the original product route.
const activeSeasonIntakeAllowed=customer&&cfg.writeAdmitted===true&&process.env.GEOX_TEST_ONLY_ACTIVE_SEASON_INTAKE==='1'
 ?a=>customerActiveSeasonIntakeCurrent(readPolicy(),customer,a)
 :undefined;
const additionalDraft=customer?.additional_field_ids?.length?{
 field:fid=>customer.additional_field_ids.includes(fid),
 assertMeasureWriteCurrent(a){
  if(cfg.writeAdmitted!==true||!customerAdditionalMeasureWriteCurrent(readPolicy(),customer,a))
   throw new ManagerAuthorityErrorV1(403,'ADDITIONAL_FIELD_MEASURE_READ_ONLY');
 },
 assertOperatingWriteCurrent(a){
  if(cfg.writeAdmitted!==true||!customerAdditionalOperatingWriteCurrent(readPolicy(),customer,a))
   throw new ManagerAuthorityErrorV1(403,'ADDITIONAL_FIELD_OPERATING_READ_ONLY');
 },
 nextSeasonCurrent(a){
  return cfg.writeAdmitted===true?customerAdditionalNextSeasonGrantCurrent(readPolicy(),customer,a):null;
 },
 assertFirstSeasonCurrent(a){
  if(cfg.writeAdmitted!==true||!customerAdditionalFirstSeasonGrantCurrent(readPolicy(),customer,a))
   throw new ManagerAuthorityErrorV1(403,'ADDITIONAL_FIELD_FIRST_SEASON_WRITE_NOT_CURRENT');
 },
 ...(setupConfig?{async readSowingBatch(c,a,lock){
  if(cfg.writeAdmitted!==true)return null;
  if(lock){
   const rows=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=ANY($4::text[]) ORDER BY field_id FOR UPDATE',
    [a.tenant_id,a.project_id,a.group_id,[setupConfig.anchor,setupConfig.second]]);
   if(rows.rowCount!==2)return null;
  }
  const stock=await independentFarmSetupReaderV1(c,setupConfig).stock(a);
  if(!stock)return null;
  const permission=customerAdditionalSeedConfirmation(readPolicy(),customer,a,stock.value);
  return permission?{...permission,warehouse_id:stock.value.warehouse_id,lot_id:stock.value.lot_id,stock_ref:stock.ref}:null;
 }}:{}),
 assertWriteCurrent(a){
  const p=readPolicy(),now=Date.now();
  if(cfg.writeAdmitted!==true||a.action!=='WRITE_FIELD_PROGRAM'||a.actor_id!=='fdw_'+cfg.subject||
     !Object.entries(customer.scope).every(([k,v])=>a[k]===v)||
     !customerWorkspaceLiveRoute('POST','/api/v1/manager/fields/'+a.field_id+'/programs',customer,()=>p,()=>now)||
     a.grant_source_ref?.version!==String(p.revision)+':'+hash(JSON.stringify(p)))
     throw new ManagerAuthorityErrorV1(403,'ADDITIONAL_FIELD_DRAFT_WRITE_NOT_CURRENT');
 }
}:undefined;
const additionalRegistration=customer?.additional_registration_ids?.length&&setupConfig?{
 farmLockFields:[setupConfig.anchor,setupConfig.second],
 isAdditional:fid=>customer.additional_registration_ids.includes(fid),
 isCurrent:a=>{
  if(cfg.writeAdmitted!==true)return false;
  try{return customerAdditionalRegistrationGrantCurrent(readPolicy(),customer,a);}catch{return false;}
 }
}:undefined;
const additionalInitialBoundary=customer?.additional_field_ids?.length?{
 isAdditional:fid=>customer.additional_field_ids.includes(fid),
 isCurrent:a=>{
  if(cfg.writeAdmitted!==true)return false;
  try{return customerAdditionalBoundaryGrantCurrent(readPolicy(),customer,a);}catch{return false;}
 }
}:undefined;
const setupReader=setupConfig?independentFarmSetupReaderV1(pool,setupConfig):null;
const grants=customer?customerWorkspaceDirectory(readPolicy,customer,exists,Date.now,setupReader):directory(readPolicy,cfg.subject,exists,Date.now,r2);
const farmOperationSources=grants.resolveFarmScope?{
 resolveFarmScope:grants.resolveFarmScope,
 ...(setupReader?{async resolveSharedSeedStock({assertion,farm_id,farm_source_ref,warehouse_id,lot_id}){
  const live=await grants.resolveFarmScope({assertion,anchor_field_id:customer.field_id});
  if(!live||live.coverage!=='COMPLETE'||live.farm_id!==farm_id||JSON.stringify(live.source_ref)!==JSON.stringify(farm_source_ref))return null;
  const p=readPolicy(),g=p.r2_independent_farm_setup,now=Date.now();
  if(!g||g.status!=='ACTIVE'||!g.actions.includes('READ_SHARED_SEED_STOCK')||Date.parse(g.valid_until)<=now)return null;
  const stock=await setupReader.stock(customer.scope),after=await grants.resolveFarmScope({assertion,anchor_field_id:customer.field_id});
  const q=readPolicy(),final=q.r2_independent_farm_setup;
  if(!stock||stock.value.additional_allocated?.length||stock.value.warehouse_id!==warehouse_id||stock.value.lot_id!==lot_id||!after||after.coverage!=='COMPLETE'||JSON.stringify(after.source_ref)!==JSON.stringify(live.source_ref)||
     JSON.stringify(g)!==JSON.stringify(final)||Date.parse(final.valid_until)<=Date.now())return null;
  return {...after,purpose:'READ_SHARED_SEED_STOCK',farm_source_ref,
   source_ref:{...stock.ref,version:hash(JSON.stringify([stock.ref.version,g.approval_ref,g.valid_until]))},
   warehouse_id,lot_id,unit:'SEED',net_available_seeds:stock.value.net_available_seeds,allowed_field_ids:[customer.field_id,customer.second_field_id],
   valid_until:new Date(Math.min(Date.parse(after.valid_until),Date.parse(final.valid_until))).toISOString()};
 }}:{})
}:undefined;
must(cfg.writeAdmitted===false||cfg.writeAdmitted===true,'EXPLICIT_WRITE_ADMISSION_REQUIRED');
let authority,formal;
const reviewedScience=resolveVerifiedReviewedSowing===undefined?undefined:createManagerReviewedSowingReaderV1({
 testOnly:true,
 resolveVerified(key){
  const row=resolveVerifiedReviewedSowing(key);
  return row?.organization_id===customer.organizationRef.id?row:null;
 },
 assertFieldAuthority:(a,fieldId)=>authority.assertCurrent(a,fieldId,a.action)
});
const farmSowing=setupConfig&&setupReader&&farmOperationSources?managerIndependentFarmSowingBrokerV1({
 mode:'TEST_ONLY',workspaceName:customer.farm_name,anchor:setupConfig.anchor,second:setupConfig.second,registry:setupReader,authority:()=>authority,
 async assertWorkspaceCurrent({authorization:a,field}) {
  const p=readPolicy(),g=p.r2_independent_farm_setup;
  if(!g||g.status!=='ACTIVE'||p.status!=='ACTIVE'||Date.parse(p.expires_at)<=Date.now()||Date.parse(g.valid_until)<=Date.now()||
     a.actor_id!=='fdw_'+cfg.subject||a.tenant_id!==customer.scope.tenant_id||a.project_id!==customer.scope.project_id||a.group_id!==customer.scope.group_id||
     a.field_id!==field||!await setupReader.relation(a))throw new ManagerAuthorityErrorV1(403,'FARM_SOWING_TEST_SCOPE_REQUIRED');
 }
}):undefined;
const formalArgs=process.argv.slice(2);
must(formalArgs.length===0||['--formal-run','--formal-recover-readonly'].includes(formalArgs[0]),'FORMAL_MODE_INVALID');
must(!r2||formalArgs.length===0,'R2_FORMAL_RUN_EXCLUDED');
const app=Fastify({logger:false,bodyLimit:100000,exposeHeadRoutes:false});
app.addHook('onRequest',async(req,reply)=>{
 if(req.headers.host!=='127.0.0.1:14175')return reply.code(403).send({ok:false,error:'LOCAL_HOST_REQUIRED'});
 if(req.method!=='GET'&&req.raw.url?.endsWith('/autonomous-trial')&&!autonomousProductTrial)return reply.code(403).send({ok:false,error:'ISOLATED_PRODUCT_TRIAL_NOT_ADMITTED'});
 if(customer){const denial=localCustomerRouteDenialV1({method:req.method,path:req.raw.url,customer,readPolicy,trial:autonomousProductTrial,additionalAllowed:customerAdr.routeAllowed});if(denial)return reply.code(403).send({ok:false,error:denial});}
 else if(!managerRoute(req.method,req.raw.url,r2))return reply.code(403).send({ok:false,error:'E2E01_ROUTE_OR_SCOPE_DENIED'});
});
app.addHook('preHandler',async(req,reply)=>{
 if(formal){
  if(!await formal.current())return reply.code(503).send({ok:false,error:'FORMAL_RUN_APPROVAL_NOT_CURRENT'});
  if(req.method!=='GET'&&(formal.recovery||req.method!=='POST'||req.raw.url!=='/api/v1/manager/fields/field_geox_e2e01_001/crop-reviews/review_geox_e2e01_001/native-assessment'))return reply.code(403).send({ok:false,error:'FORMAL_WRITE_SCOPE_DENIED'});
 }
 if(req.method==='POST'&&req.raw.url==='/api/v1/manager/fields'&&!(customer?customerWorkspaceCreateBodyAllowed(req.body,customer):createBodyAllowed(req.body,r2,validatePolicy(readPolicy(),cfg.subject,r2))))return reply.code(403).send({ok:false,error:'E2E01_CREATE_TARGET_DENIED'});
 if(req.method!=='GET'&&(!cfg.writeAdmitted||!customer&&validatePolicy(readPolicy(),cfg.subject,r2).phase==='PREWRITE')){
  if(req.method==='POST'&&req.raw.url==='/api/v1/manager/fields'){
   const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
   if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
   return trace.run(req.id,async()=>{
    try{const a=await authority.authorize(token,null,'CREATE_FIELD');authority.assertCurrent(a,null,'CREATE_FIELD');console.log(JSON.stringify({event:'E2E01_AUTHORITY_TRACE',request:req.id,stage:'NATIVE_CREATE',result:'PASS'}));return reply.code(403).send({ok:false,error:'E2E01_PREWRITE_CREATE_AUTHORIZED_NO_WRITE'});}catch(e){console.log(JSON.stringify({event:'E2E01_AUTHORITY_TRACE',request:req.id,stage:'NATIVE_CREATE',result:'DENIED'}));return reply.code([401,403,503].includes(e.status)?e.status:503).send({ok:false,error:[401,403,503].includes(e.status)?e.message:'MANAGER_AUTHORITY_UNAVAILABLE'});}
   });
  }
  return reply.code(403).send({ok:false,error:'E2E01_WRITE_NOT_ADMITTED'});
 }
});
// Only the native host may forward an independently admitted review service.
let customerReview={};
try{
 must(customerAdrReviewSource===undefined||customerAdrNativeComposition&&customer,'CUSTOMER_ADR_REVIEW_TRUSTED_HOST_REQUIRED');
 if(customer)customerReview=prepareCustomerAdrNativeReviewV1({config:cfg,profile:customer,readConfig,readPolicy,pool,authority:()=>authority,source:customerAdrReviewSource});
}catch(e){await pool.end();throw e;}
const trace=new AsyncLocalStorage();
const ports=customer?{identity,grants}:diagnosticPorts(identity,grants,cfg.subject,readPolicy,record=>{const request=trace.getStore();if(request)console.log(JSON.stringify({event:'E2E01_AUTHORITY_TRACE',request,...record}));});
if(formalArgs.length){
 must(cfg.writeAdmitted===true&&cfg.subject==='2bb8822d-1b7f-4ad5-9cc7-9dd99aee2083','FORMAL_MANAGER_CONFIG');
 const {prepareFormalRuntime}=await import('./adr-formal-runtime.mjs');
 try{formal=await prepareFormalRuntime({pool,authority:()=>authority,policyPath,kit,geoxRoot:root,args:formalArgs});}catch(e){await pool.end();throw e;}
}
// Optional retained public context; no new grant, DB write, ADR authority or fetch.
const r2RecordedContext={
 resolveDisplay:async(a,kind)=>executionEvidenceReader&&kind==='plans'?await executionEvidenceReader.resolveDisplay(a,kind):null,
 ...(executionEvidenceReader?{resolveExecutionCase:x=>executionEvidenceReader.resolveExecutionCase(x)}:{})
};
if(r2&&customer){
 r2RecordedContext.resolveRegionHint=resolveFieldRegionHintV1;
 // Independently approved regional services, no field-coordinate config or
 // reuse of historical source bytes. Keep the two existing providers' bounded
 // cache/retry state separate so reading both cannot cause repeated egress.
 const providerState=new Map();
 const resolvePublicEnvironment=async(a,b,provider)=>{
  const select=()=>customerWorkspacePublicEnvironmentSelection(readPolicy(),cfg.subject,a,b,Date.now,provider);
  const s=select();if(!s||s.provider!==provider)return null;
  if(provider==='BRO_PUBLIC_REGIONAL_SOIL'&&resolveFieldRegionHintV1(b.geometry)?.country_code!=='NL')return null;
  let state=providerState.get(provider);
  if(!state){state={entry:null,inFlight:null,attemptKey:null,retryAt:0};providerState.set(provider,state);}
  const python=process.env.GEOX_R2_SOILGRIDS_PYTHON;
  if(provider==='ISRIC_SOILGRIDS_WCS'&&!python?.trim())return null;
  // Geometry and science readers use different enriched binding objects.
  // Share only the exact authorized field/version/hash, never a loose region key.
  const k=digest({scope:{...customer.scope,field_id:customer.field_id},selection:s});
  const current=async()=>{
   if(a.action==='READ_FIELD_GEOMETRY')authority.assertCurrent(a,customer.field_id,'READ_FIELD_GEOMETRY');
   else {authority.assertCurrent(a,customer.field_id,a.action);must(readPolicy().field_grants.includes('READ_FIELD_GEOMETRY'),'CUSTOMER_ENVIRONMENT_FIELD_READ_NOT_GRANTED');}
   const before=select();must(before&&digest(before)===digest(s),'CUSTOMER_ENVIRONMENT_SOURCE_CHANGED');
   const q=await pool.query('SELECT p.polygon_geojson_json,p.updated_ts_ms FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4',[b.tenant_id,b.project_id,b.group_id,b.field_id]);
   const row=q.rows[0],geometry=typeof row?.polygon_geojson_json==='string'?JSON.parse(row.polygon_geojson_json):row?.polygon_geojson_json,updated_ts_ms=String(row?.updated_ts_ms);
   const after=select();must(q.rows.length===1&&updated_ts_ms===b.updated_ts_ms&&digest({geometry,updated_ts_ms})===b.boundary_sha256&&after&&digest(after)===digest(s),'CUSTOMER_ENVIRONMENT_BOUNDARY_CHANGED');
   if(a.action==='READ_FIELD_GEOMETRY')authority.assertCurrent(a,customer.field_id,'READ_FIELD_GEOMETRY');
   else {authority.assertCurrent(a,customer.field_id,a.action);must(readPolicy().field_grants.includes('READ_FIELD_GEOMETRY'),'CUSTOMER_ENVIRONMENT_FIELD_READ_NOT_GRANTED');}
  };
  try{
   await current();
   if(state.entry?.k===k&&Date.now()<state.entry.until)return {...state.entry.data,source_display_valid_until:new Date(s.valid_until).toISOString()};
   if(state.inFlight&&state.attemptKey!==k)return null;
   if(!state.inFlight){
    if(state.attemptKey===k&&Date.now()<state.retryAt)return null;
    state.attemptKey=k;state.retryAt=Date.now()+60000;
    state.inFlight=(provider==='ISRIC_SOILGRIDS_WCS'?readCurrentSoilGridsPublicReferenceV1(b.geometry,current,python):readCurrentBroPublicSoilReferenceV1(b.geometry,current)).then(data=>{state.entry={k,data,until:Math.min(Date.now()+86400000,Date.parse(s.valid_until))};return data;}).finally(()=>{state.inFlight=null;});
   }
   const data=await state.inFlight;await current();
   return {...data,source_display_valid_until:new Date(s.valid_until).toISOString()};
  }catch(e){if(e instanceof ManagerAuthorityErrorV1)throw e;return null;}
 };
 r2RecordedContext.resolvePublicSoilReference=(a,b,region)=>region.country_code==='NL'?resolvePublicEnvironment(a,b,'BRO_PUBLIC_REGIONAL_SOIL'):null;
 r2RecordedContext.resolvePublicSoilGridReference=(a,b)=>resolvePublicEnvironment(a,b,'ISRIC_SOILGRIDS_WCS');
}
const sourceDirectory=customer?undefined:process.env.GEOX_R2_RETAINED_CONTEXT_DIRECTORY;
const pdokDirectory=customer?undefined:process.env.GEOX_R2_PDOK_SOURCE_DIRECTORY;
const broDirectory=customer?undefined:process.env.GEOX_R2_BRO_SOURCE_DIRECTORY;
const publicRead=(dir,name,max)=>{const path=join(resolve(dir),name),s=statSync(path);must(s.isFile()&&s.size>0&&s.size<=max,'R2_PUBLIC_SOURCE_SIZE');return readFileSync(path);};
const publicHash=b=>createHash('sha256').update(b).digest('hex');
const pdokHash='c0c90cffb60894fef08f2a72d0980f267736a2fc45686c46bda319ca76c5e133';
if(r2&&sourceDirectory){
 try{
  const receipt=publicRead(sourceDirectory,'RECEIPT.json',16384);
  must(publicHash(receipt)==='3254dd54ed1c2cd9839271b6eb502f4d73079d0e4b9de38d7006f66c9fc5663a','R2_RETAINED_RECEIPT');
  const raw=publicRead(sourceDirectory,'PDOK-ORIGINAL.geojson',1000000);
  must(publicHash(raw)===pdokHash,'R2_RETAINED_PDOK');
  const g=JSON.parse(raw.toString('utf8')).geometry;
  must(publicHash(JSON.stringify({type:g.type,coordinates:g.coordinates}))===RETAINED_E2E02_GEOMETRY_SHA256,'R2_RETAINED_GEOMETRY');
  const inputs=['340','323','350'].map(station_id=>({station_id,original_base64:publicRead(sourceDirectory,'KNMI-'+station_id+'.csv',2000000).toString('base64')}));
  r2RecordedContext.publicStationHistory={scope:{...scope,field_id:field},archive:retainedKnmiStationReferenceV1(inputs)};
  console.log('R2_RETAINED_KNMI_SOURCE_READY=PASS');
 }catch{console.warn('R2_RETAINED_KNMI_SOURCE_UNAVAILABLE');}
}
if(r2&&pdokDirectory){
 try{
  const archive=parsePdokHistoricalCropReferenceV1(publicRead(pdokDirectory,'PDOK-ORIGINAL.geojson',1000000),publicRead(pdokDirectory,'SOURCE-RECEIPT.json',16384),pdokHash);
  r2RecordedContext.publicHistoricalCrop={scope:{...scope,field_id:field},archive};
  console.log('R2_PUBLIC_PDOK_SOURCE_READY=PASS');
 }catch{console.warn('R2_PUBLIC_PDOK_SOURCE_UNAVAILABLE');}
}
if(r2&&broDirectory&&r2RecordedContext.publicHistoricalCrop){
 try{
  r2RecordedContext.publicSoilReference=parseBroPublicSoilReferenceV1(publicRead(broDirectory,'FEATURE-INFO.original',2000000),publicRead(broDirectory,'CAPABILITIES.xml',2000000),publicRead(broDirectory,'SOURCE-RECEIPT.json',16384),BRO_ORIGINAL_HASHES);
  console.log('R2_PUBLIC_BRO_SOURCE_READY=PASS');
 }catch{console.warn('R2_PUBLIC_BRO_SOURCE_UNAVAILABLE');}
}
// Owner-retained source files stay local. Existing explicit policy must select the
// exact receipt hashes for this Manager and field; no default display or online fetch.
if(r2&&!customer&&cfg.ownerS2Reference){
 try{
  const retained=readRetainedS2FieldReferenceV1(cfg.ownerS2Reference.receipts,{...scope,field_id:field});
  // Separately authorized, read-only private object identity supplied by the existing host.
  // Do not reuse the collector's write credentials or accept object keys from the browser.
  const selectIncremental=p=>{
   const s=p.r2_s2_incremental_display;
   return s?.status==='ACTIVE'&&s.field_id===field&&s.boundary_sha256===retained.boundary_sha256&&s.boundary_version===retained.boundary_version&&JSON.stringify(s.receipt_sha256s)===JSON.stringify(retained.receipt_sha256s)&&typeof s.valid_until==='string'&&Number.isFinite(Date.parse(s.valid_until))&&new Date(s.valid_until).toISOString()===s.valid_until&&Date.parse(s.valid_until)>Date.now()?s:null;
  };
  const historicAllowed=(p,a)=>{const sel=p.r2_s2_reference_display;return p.phase==='FIELD'&&sel?.status==='ACTIVE'&&sel.field_id===field&&a.actor_id==='fdw_'+cfg.subject&&a.mapping_version==='fdw-local-mapping-v1'&&Object.entries(retained.scope).every(([k,v])=>a[k]===v)&&Array.isArray(sel.receipt_sha256s)&&JSON.stringify(sel.receipt_sha256s)===JSON.stringify(retained.receipt_sha256s);};
  r2RecordedContext.resolveS2Reference=async a=>{
   const p=validatePolicy(readPolicy(),cfg.subject,r2);if(!historicAllowed(p,a))return null;
   const sel=selectIncremental(p),reader=cfg.ownerS2Reference.incrementalRead;
   if(!sel||reader?.test_only!==true||reader.bucket!=='geox-cook-test-raw'||!process.env.GEOX_R2_S2_READ_ACCESS_KEY_ID||!process.env.GEOX_R2_S2_READ_SECRET_ACCESS_KEY)return retained;
   try{
    const client=new S3CompatiblePrivateEvidenceObjectClientV1({endpoint:'http://127.0.0.1:9000',bucket:reader.bucket,region:'us-east-1',access_key_id:process.env.GEOX_R2_S2_READ_ACCESS_KEY_ID,secret_access_key:process.env.GEOX_R2_S2_READ_SECRET_ACCESS_KEY,allow_insecure_http_for_test:true});
    const assertDisplay=()=>{const current=validatePolicy(readPolicy(),cfg.subject,r2);if(!historicAllowed(current,a)||JSON.stringify(selectIncremental(current))!==JSON.stringify(sel)||Date.now()>=a.valid_until_ms)throw Error('S2_DISPLAY_REVOKED');};
    const data=await readS2IncrementalFieldReferenceV1(retained,{getObject:async(key,statuses)=>{assertDisplay();const result=await client.getObject(key,statuses);assertDisplay();return result;}},sel.valid_until);
    assertDisplay();return data;
   }catch{const latest=validatePolicy(readPolicy(),cfg.subject,r2);return historicAllowed(latest,a)?retained:null;}
  };
  console.log('R2_RETAINED_S2_SOURCE_READY=PASS');
 }catch{console.warn('R2_RETAINED_S2_SOURCE_UNAVAILABLE');}
}
// Independent sources only: historical pinned receipts OR explicitly selected
// unseeded incremental read. The private client is GET-only at this call site,
// with dedicated credentials and exact derived key prefix. No producer calls.
if(r2&&customer&&cfg.ownerS2Reference){
 r2RecordedContext.resolveS2Reference=createCustomerFieldS2Reader({
  customer,subject:cfg.subject,config:cfg.ownerS2Reference,readPolicy,
  assertAuthority:(a,fid,action)=>authority.assertCurrent(a,fid,action),
  assertLandCurrent:fid=>assertWeatherLandCurrent(fid),
  readBoundary:fid=>readSavedWeatherBoundary(fid),
  loadReadObjects:(fid,reader)=>{
   // Each non-anchor field uses its own explicitly configured private
   // GET-only identity. No fallback to first-field or writer credentials.
   const suffix=fid===customer.field_id?'':'_'+fid.slice('field_customer_'.length).toUpperCase();
   const access=process.env['GEOX_CUSTOMER_S2_READ_ACCESS_KEY_ID'+suffix],secret=process.env['GEOX_CUSTOMER_S2_READ_SECRET_ACCESS_KEY'+suffix];
   if(!access||!secret)return null;
   if(suffix&&[customer.field_id,customer.second_field_id,...(customer.additional_field_ids??[])].filter(x=>x&&x!==fid).some(other=>{
    const otherSuffix=other===customer.field_id?'':'_'+other.slice('field_customer_'.length).toUpperCase();
    return process.env['GEOX_CUSTOMER_S2_READ_ACCESS_KEY_ID'+otherSuffix]===access;
   }))return null;
   return new S3CompatiblePrivateEvidenceObjectClientV1({endpoint:'http://127.0.0.1:9000',bucket:reader.bucket,region:'us-east-1',access_key_id:access,secret_access_key:secret,allow_insecure_http_for_test:true});
  }
 });
}
// Explicit existing-owner source configuration only; never enabled by a Manager
// geometry grant or presence of an API key alone. The source selection is read
// again before every provider/cache use. No secret is written to a config file.
const weatherField=customer?.field_id??field;
const weatherScope=customer?.scope??scope;
const weatherSourceCurrent=b=>{
 const p=readPolicy();
 if(customer){
  const region=customerWeatherSourceForField(p,b?.field_id)?.provider==='KNMI_RETAINED_POINT_FORECAST'&&b?.geometry?resolveFieldRegionHintV1(b.geometry):null;
  const access=customerWorkspaceWeatherAccess(p,cfg.subject,b,r2&&cfg.ownerFieldWeather==='TEST_ONLY',Date.now,region);
  if(!access.selection)throw Error(access.reason);
  return access.selection;
 }
 validatePolicy(p,cfg.subject,r2);
 const s=p.r2_field_weather_source;
 must(r2&&cfg.ownerFieldWeather==='TEST_ONLY'&&p.phase==='FIELD'&&p.field_grants.includes('READ_FIELD_GEOMETRY')&&s?.status==='ACTIVE'&&['OPEN_METEO_CUSTOMER_GRID','KNMI_RETAINED_POINT_FORECAST'].includes(s.provider)&&s.field_id===weatherField&&b.field_id===weatherField&&Object.entries(weatherScope).every(([k,v])=>b[k]===v)&&s.boundary_sha256===b.boundary_sha256&&s.boundary_version===b.updated_ts_ms&&typeof s.valid_until==='string'&&Number.isFinite(Date.parse(s.valid_until))&&Date.parse(s.valid_until)>Date.now(),'FIELD_WEATHER_SOURCE_NOT_CURRENT');
 return s;
};
const readSavedWeatherBoundary=async(fid=weatherField)=>{
 const q=await pool.query('SELECT p.polygon_geojson_json,p.updated_ts_ms FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4',[weatherScope.tenant_id,weatherScope.project_id,weatherScope.group_id,fid]);
 if(q.rows.length!==1)return null;
 const row=q.rows[0],geometry=typeof row.polygon_geojson_json==='string'?JSON.parse(row.polygon_geojson_json):row.polygon_geojson_json;
 const updated_ts_ms=String(row.updated_ts_ms);
 if(!validManagerPolygonV1(geometry)||!/^\d+$/.test(updated_ts_ms))return null;
 return {...weatherScope,field_id:fid,geometry,updated_ts_ms,boundary_sha256:digest({geometry,updated_ts_ms})};
};
const {reader:managerWeatherReader,assertLandCurrent:assertWeatherLandCurrent}=createLocalFieldWeatherReaders({
 scope:weatherScope,anchor:weatherField,customer,subject:cfg.subject,readPolicy,
 readRelation:setupReader?()=>setupReader.relation(customer.scope):undefined,
 sourceCurrent:weatherSourceCurrent,readSavedBoundary:readSavedWeatherBoundary,
 loadApiKey:()=>customer?(process.env.GEOX_CUSTOMER_WEATHER_API_KEY??''):(process.env.WEATHER_API_KEY??''),
 loadMetContact:()=>{
  // A source grant by itself is not the Provider's human terms acceptance.
  // Must be separately configured by Owner; no contact guessed from identity.
  const t=cfg.ownerMetWeatherTerms;
  must(customer&&t&&Object.keys(t).length===3&&t.terms_url==='https://docs.api.met.no/doc/TermsOfService.html'&&t.accepted_by_owner===true&&typeof t.approval_ref==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(t.approval_ref),'FIELD_WEATHER_MET_TERMS_REQUIRED');
  return process.env.GEOX_MET_WEATHER_CONTACT??'';
 },metCadence:createMetRequestCadenceFileV1(join(homedir(),'GEOX-E2E01-LOCAL','met-weather-cadence-v1.json')),metLocalRetention:createMetLocalRetentionFileV1(join(homedir(),'GEOX-E2E01-LOCAL','met-weather-local-forecast-v1.json')),fetcher:fetch
});
const r2FieldWeather=r2&&(customer||cfg.ownerFieldWeather==='TEST_ONLY')?{boundWeatherGrid:async(b,a)=>{
 const fid=b.field_id;
 authority.assertCurrent(a,fid,'READ_FIELD_GEOMETRY');
 await assertWeatherLandCurrent(fid);
 const s=weatherSourceCurrent(b);must(a.actor_id==='fdw_'+cfg.subject&&Object.entries(weatherScope).every(([k,v])=>a[k]===v)&&a.field_id===fid,'FIELD_WEATHER_ACTOR');
 const selectionKey=digest(s);
 if(s.provider==='KNMI_RETAINED_POINT_FORECAST'){
  must(typeof cfg.ownerKnmiWeatherPair==='string'&&cfg.ownerKnmiWeatherPair.length>0&&typeof s.source_sha256==='string'&&/^[a-f0-9]{64}$/.test(s.source_sha256),'KNMI_RETAINED_SOURCE_REQUIRED');
  const file=resolve(cfg.ownerKnmiWeatherPair),st=statSync(file);must(st.isFile()&&st.size>0&&st.size<=128*1024,'KNMI_RETAINED_SOURCE_SIZE');
  const raw=readFileSync(file);must(raw.length===st.size&&createHash('sha256').update(raw).digest('hex')===s.source_sha256,'KNMI_RETAINED_SOURCE_DIGEST');
  authority.assertCurrent(a,fid,'READ_FIELD_GEOMETRY');must(digest(weatherSourceCurrent(b))===selectionKey,'FIELD_WEATHER_SOURCE_CHANGED');
  return {kind:'KNMI_RETAINED',raw,sha256:s.source_sha256,valid_until:s.valid_until};
 }
 const recheck=async()=>{await assertWeatherLandCurrent(fid);authority.assertCurrent(a,fid,'READ_FIELD_GEOMETRY');const current=weatherSourceCurrent(b);must(digest(current)===selectionKey,'FIELD_WEATHER_SOURCE_CHANGED');return current;};
 let result;try{result=await managerWeatherReader(b,s,selectionKey).read();}catch(error){await recheck();throw error;}const current=await recheck();return {...result,source_lease:{source_selection_sha256:selectionKey,valid_until:current.valid_until}};
}}:undefined;

// Optional operator configuration is an opt-in, not a grant. The original
// independent Owner policy must authorize this same ref/expiry and provider.
const weatherRefreshes=createLocalFieldWeatherRefreshWindows(cfg.ownerFieldWeatherRefresh,{
 customer,subject:cfg.subject,anchor:weatherField,enabled:cfg.ownerFieldWeather==='TEST_ONLY',readPolicy,readSavedBoundary:readSavedWeatherBoundary,
 host:{reader:managerWeatherReader,assertLandCurrent:assertWeatherLandCurrent}
}),weatherTimers=[];

// Explicit local configuration only. The recorded D2 checkpoint is not a live ADR service.
// Verify only the locally retained exact Owner-approved Deere capture, never a
// client-supplied path, token, or source assertion. No provider HTTP here.
const resolveDeereImport=(a,fid,action,body)=>{
 const policy=validatePolicy(readPolicy(),cfg.subject,r2), d=policy.r2_deere_test_field;
 const deny=()=>{throw new ManagerAuthorityErrorV1(403,'DEERE_IMPORT_SCOPE_OR_SOURCE_DENIED');};
 if(action==='CREATE_FIELD'&&!createBodyAllowed(body,r2,policy))deny();
 if(fid!==deereField)return undefined;
 if(!r2||d?.status!=='ACTIVE'||a.grant_source_ref?.version!==String(policy.revision)+':'+hash(JSON.stringify(policy))||a.actor_id!=='fdw_'+cfg.subject||!Object.entries(scope).every(([k,v])=>a[k]===v)||typeof cfg.ownerDeereImportDirectory!=='string')deny();
 if(action==='CREATE_FIELD'&&d.create_status!=='ACTIVE'||action==='UPDATE_FIELD'&&!d.field_grants.includes('UPDATE_FIELD'))deny();
 const dir=resolve(cfg.ownerDeereImportDirectory);
 let preview;
 try{preview=previewDeereOnlineFieldV1({receipt:readFileSync(join(dir,'RECEIPT.json')),field:readFileSync(join(dir,'field.json')),boundaries:readFileSync(join(dir,'boundaries.json')),fieldOperations:readFileSync(join(dir,'fieldOperations.json'))});}catch{deny();}
 const geom=preview.boundary.geometry,geoHash=hash(JSON.stringify(geom)),ext=preview.external_identity;
 if(preview.receipt_sha256!==d.receipt_sha256||geoHash!==d.geometry_sha256||'field_deere_sandbox_'+ext.organization_id+'_'+ext.field_id!==fid)deny();
 if(action==='UPDATE_FIELD'&&(Object.keys(body).sort().join(',')!=='expected_updated_ts_ms,polygon_geojson'||hash(JSON.stringify(body.polygon_geojson))!==geoHash))deny();
 return {provider:'JOHN_DEERE_OPERATIONS_CENTER',environment:'SANDBOX_ENDPOINT',external_organization_id:ext.organization_id,external_field_id:ext.field_id,external_boundary_id:ext.boundary_id,receipt_sha256:preview.receipt_sha256,field_sha256:preview.original_hashes.field,boundaries_sha256:preview.original_hashes.boundaries,geometry_sha256:geoHash,source_class:'OWNER_RETAINED_ONLINE_GET_RECEIPT'};
};
const w123Enabled=a=>w123ReferenceEnabled(validatePolicy(readPolicy(),cfg.subject,r2),a,cfg.subject);
const soilAcidity=(a,program,report)=>{
 if(!w123Enabled(a)||program.payload.field_id!==w123Field||!['CORN','MAIZE'].includes(program.payload.crop_code.toUpperCase())||program.payload.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE')return null;
 const targetScope={...scope,field_id:w123Field};
 return evaluatePreseasonSoilAcidityV1({target:{test_only:true,evidence_mode:'ISOLATED_FIXTURE',region:'US-DE',soil_class:'MINERAL',crop_code:'CORN',product_type:'GRAIN_MAIZE',scope:targetScope},report_scope:targetScope,expected_report:report.metadata,report});
};
const ownerNativeScientific=!customer&&r2&&cfg.ownerNativeScientific?createOwnerNativeScienceComposition({adrRepo:cfg.ownerNativeScientific.adrRepo,runDirectory:cfg.ownerNativeScientific.runDirectory,readPolicy:()=>validatePolicy(readPolicy(),cfg.subject,r2)}):undefined;
// The independent customer's approved scientific input file is consumed only
// by the existing Basis reader. Never load legacy W123/ADR historical sources.
// An absent source selection returns no scientific inputs, not a fixture.
const independentScience=customer?createCustomerProductionScienceReader({
 siteFromWorkbench:true,
 readPolicy,subject:cfg.subject,
 rejectSource:code=>{throw new ProgramHoldV1(409,typeof code==='string'?code:'CUSTOMER_PRODUCTION_SCIENCE_SOURCE_NOT_CURRENT');},
 readBundle:sha=>{try{return publicRead(join(dirname(policyPath),'production-science'),sha+'.json',262144);}catch{throw new ProgramHoldV1(409,'CUSTOMER_PRODUCTION_SCIENCE_SOURCE_UNAVAILABLE');}},
 readBoundary:async sc=>{
  const q=await pool.query('SELECT p.polygon_geojson_json,p.updated_ts_ms FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4',[sc.tenant_id,sc.project_id,sc.group_id,sc.field_id]);
  if(q.rows.length!==1)return null;
  const row=q.rows[0],geometry=typeof row.polygon_geojson_json==='string'?JSON.parse(row.polygon_geojson_json):row.polygon_geojson_json,updated_ts_ms=String(row.updated_ts_ms);
  if(!validManagerPolygonV1(geometry)||!/^\d+$/.test(updated_ts_ms))return null;
  return {...sc,geometry,updated_ts_ms,boundary_sha256:digest({geometry,updated_ts_ms}),boundary_version:updated_ts_ms,geometry_sha256:digest({type:geometry.type,coordinates:geometry.coordinates}),region_hint:resolveFieldRegionHintV1(geometry)};
 },
 readRegionalSoilGrid:async(a,p,b)=>{
  const selection=customerWorkspacePublicEnvironmentSelection(readPolicy(),cfg.subject,a,b,Date.now,'ISRIC_SOILGRIDS_WCS');
  if(!selection||!r2RecordedContext.resolvePublicSoilGridReference)return null;
  const data=await r2RecordedContext.resolvePublicSoilGridReference(a,b);
  if(!data)return null;
  return {...data,scope:{tenant_id:b.tenant_id,project_id:b.project_id,group_id:b.group_id,field_id:b.field_id,season_id:p.payload.season_id},
   season_id:p.payload.season_id,boundary_sha256:b.boundary_sha256,boundary_version:b.boundary_version,
   geometry_sha256:b.geometry_sha256,region_hint:b.region_hint??null,source_selection_sha256:digest(selection),
   admissibility:'REGIONAL_MODEL_CONTEXT_ONLY_NOT_DECISION_QUALIFIED',
   decision_use:'CONTEXT_ONLY_NO_PARAMETER_PROMOTION',spatial_support:'PUBLIC_MODEL_GRID_CELL_NOT_PARCEL_COVERAGE',
   field_measurement:false,root_zone_equivalence:false,calibrated_hydraulic_parameters:false,
   scientific_qualification:'NOT_ESTABLISHED',action_authority:false,
   hydraulic_parameter_mapping:'NOT_ESTABLISHED_PRESSURE_RETENTION_IS_NOT_ROOT_ZONE_FC_PWP',
   limitations:['REGIONAL_GRID_MODEL_ESTIMATE_NOT_FIELD_MEASUREMENT','GRID_CELL_SUPPORT_NOT_PARCEL_COVERAGE',
    'NOT_ROOT_ZONE_SOIL_WATER','NOT_CALIBRATED_HYDRAULIC_PARAMETERS','RAW_SOURCE_NOT_RETAINED']};
 },
 assertAuthority:a=>authority.assertCurrent(a,a.field_id,a.action)
}):undefined;
// Combine independently authorized lanes into one Basis. A revoked reviewed
// original never falls back to a bundle or loses independently qualified nutrients.
const baseScienceInputs=independentScience?composeCustomerScienceReadersV1(independentScience,reviewedScience,admittedIrrigation?.readInputs):undefined;
must(resolveVerifiedPhosphorusPdfLabel===undefined||baseScienceInputs,'CUSTOMER_ADR_PDF_LABEL_REQUIRES_EXISTING_SCIENCE');
const readProductionScienceInputs=resolveVerifiedPhosphorusPdfLabel&&baseScienceInputs?withReviewedPdfPhosphorusLabelV1(baseScienceInputs,{
 testOnly:true,resolveVerified(key){
  const row=resolveVerifiedPhosphorusPdfLabel(key);
  if(row&&row.organization_id!==customer.organizationRef.id)throw new ManagerAuthorityErrorV1(403,'PRIVATE_REVIEWED_PHOSPHORUS_PDF_LABEL_DENIED');
  return row;
 },assertFieldAuthority(a,id){authority.assertCurrent(a,id,a.action);}
}):baseScienceInputs;
let stopping=false,timer,poll,polling=false,resolveStopped,stopPromise;
const closed=new Promise(resolve=>{resolveStopped=resolve;});
function invokeShutdown(){void shutdown();}
function shutdown(){if(stopPromise)return stopPromise;stopping=true;
 stopPromise=(async()=>{let status='MANAGER_STOPPED';clearTimeout(timer);clearInterval(poll);for(const timer of weatherTimers)clearInterval(timer);for(const loop of weatherRefreshes)loop.stop();
 try{await app.close();if(formal)await formal.stop();customerAdrNativeComposition?.close();await pool.end();process.exitCode=0;}
 catch{try{customerAdrNativeComposition?.close();}catch{}await pool.end().catch(()=>{});console.error('HOLD_FORMAL_STOP_RECONCILIATION_REQUIRED');process.exitCode=2;status='HOLD_FORMAL_STOP_RECONCILIATION_REQUIRED';}
 finally{for(const sig of ['SIGINT','SIGTERM'])process.removeListener(sig,invokeShutdown);resolveStopped(Object.freeze({status}));}return Object.freeze({status});})();return stopPromise;}

try{
 authority=customer?registerManagerLocalCustomerHostV1(app,pool,{customer,readPolicy,subject:cfg.subject,identity:ports.identity,grants:ports.grants,autonomousProductTrial,productPorts:{...mcftReadPorts,farmOperationSources,farmSowing,...(setupConfig?{independentFarmSetup:setupConfig}:{}),deereEquipmentDirectory,registeredDeviceDiscovery,customerAdrSources:customerAdr.customerAdrSources,...customerReview,r2ActiveSeasonIntakeAllowed:activeSeasonIntakeAllowed,r2AdditionalFieldDraft:additionalDraft,r2AdditionalRegistration:additionalRegistration,r2AdditionalInitialBoundary:additionalInitialBoundary,r2FieldWeather,r2RecordedContext,r2BasisSources:{...composeCustomerAdrBasisSelectionV1({irrigation:admittedIrrigation,adr:customerReview.basisTrace}),readProductionScienceInputs,seasonThermalHistory,historicalProductionAllowed:(a,season)=>customerHistoricalProductionAllowed(readPolicy(),a,season,cfg.subject)}}}):registerManagerPilotModuleV1(app,pool,{identity:ports.identity,issuer,canonicalTenantRef:tenant,...ports.grants,...formal?.composition,...(r2?{r2DecisionWorkbench:'TEST_ONLY',r2PassiveFieldWork:'TEST_ONLY',r2FieldImport:resolveDeereImport,r2RecordedContext,r2FieldWeather,ownerNativeScientific,r2BasisSources:{select:a=>a.field_id!==field?null:validatePolicy(readPolicy(),cfg.subject,r2).r2_decision_basis_sources??null,retained:a=>a.field_id!==field?[]:validatePolicy(readPolicy(),cfg.subject,r2).r2_retained_basis_sources??[],evaluateSoilAcidity:soilAcidity,w3ReferenceEnabled:w123Enabled,historicalProductionAllowed:(a,season)=>historicalProductionAllowed(validatePolicy(readPolicy(),cfg.subject,r2),a,season,cfg.subject)}}:{}),customerNativeTwin:createOwnerPolicyNativeTwinComposition({readPolicy:()=>validatePolicy(readPolicy(),cfg.subject,r2),subject:cfg.subject,readApi:new PostgresMcftFieldTwinReadApiV1(pool)})});
 await app.listen({host:'127.0.0.1',port:14175});
 for(const loop of weatherRefreshes){
  const tick=async()=>{if(await loop.tick()==='STOPPED')clearInterval(timer);};
  const timer=setInterval(()=>void tick(),60000);weatherTimers.push(timer);timer.unref?.();void tick();
 }
 console.log('E2E01_MANAGER_LOCAL_READY / DB_ROLE_AND_LEDGER_ACL_PASS / '+(formal?'FORMAL_ADR_BOUND':customerAdr.customerAdrSources?'CUSTOMER_ADR_TEST_ONLY_BOUND':'ADR_NOT_CONFIGURED')+' / WRITE_ADMITTED='+cfg.writeAdmitted);
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,invokeShutdown);
 if(formal){timer=setTimeout(()=>void shutdown(),Math.max(1,formal.validUntilMs-Date.now()));timer.unref?.();poll=setInterval(async()=>{if(polling||stopping)return;polling=true;try{if(formal.stopRequested()||!await formal.current())await shutdown();}catch{await shutdown();}finally{polling=false;}},1000);poll.unref?.();}
}catch(e){await shutdown();throw e;}
return Object.freeze({stop:shutdown,closed});

}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [mode,admission,adapter,...extra]=process.argv.slice(2);
 if(mode==="--isolated-autonomy-test-only"){
  if(!admission||!adapter||extra.length)throw Error("ISOLATED_AUTONOMY_STARTUP_ARGUMENTS");
  const {startIsolatedManagerInfrastructureV1}=await import("./manager-local-isolated-infrastructure.mjs");
  await startIsolatedManagerInfrastructureV1({admissionPath:admission,pglitePath:adapter,root:process.cwd()});
 }else await startManagerLocal();
}
