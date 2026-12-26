import {reconstructManagerHistoricalNminReferenceV1} from '../src/domain/agronomy/manager-production-science-reference-v1.mjs';
import {currentSowingWindows} from '../src/routes/manager_decision_workbench_v1.js';
import {resolveGeoxProductionKnowledgeV2} from '../src/domain/agronomy/manager-production-science-source-catalog-v1.mjs';
import {createHash as scienceHash} from 'node:crypto';
import {evaluateMaizeIrrigationReferenceV1} from '../src/domain/agronomy/maize-irrigation-reference-v1.mjs';
import {evaluatePreseasonSoilAcidityV1} from '../src/domain/agronomy/preseason-soil-acidity-v1.mjs';
// Real native Commercial schema and CAP07 trigger; only identity/directory are injected test ports.
import assert from 'node:assert/strict';
import {createHash as assetPreviewHash} from 'node:crypto';
import {previewDeereOnlineFieldV1} from '../src/adapters/external_operations/john_deere/deere_online_field_preview_v1.js';
import {readFileSync as readAssetSample} from 'node:fs';
import {replayDeereSandboxSampleV1} from '../src/adapters/external_operations/john_deere/deere_sandbox_sample_replay_v1.js';
import Fastify from 'fastify';
import {Pool} from 'pg';
import {ManagerAuthorityErrorV1,createManagerAuthorizerV1,type FormalIdentityPortV1,type ManagerActionV1,type GeoxLandGrantV1} from '../src/auth/manager_authority_v1.js';
import {registerManagerPilotModuleV1,type ManagerPilotCompositionV1} from '../src/modules/product/registerManagerPilotModuleV1.js';
import type {AdrRefV1} from '../src/domain/agronomy/adr_review_consumer_v1.js';
import {loadManagerConfirmedSoilReportV1} from '../src/domain/field/manager_confirmed_soil_report_v1.js';
import {digest} from '../src/domain/field/soil_csv_p2_v1.js';
import {resolveCustomerNativeParameterSourcesV1} from '../src/runtime/twin_runtime/customer_native_parameter_source_resolver_v1.js';
import {calculateDeclaredWaterSupplyV1} from '../src/domain/field/declared_water_supply_v1.js';
import {registerSamplingV1Routes} from '../src/routes/v1/sampling.js';
import {requireAoActScopeV0} from '../src/auth/ao_act_authz_v0.js';
import {readSamplingReportLinkFromPgV1} from '../src/domain/sampling/sampling_report_link_pg_v1.js';
assert.equal(process.env.P6_TEST_ONLY,'1');
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
const adminUrl=new URL(String(process.env.P6_TEST_DATABASE_URL??''));
const runtimeUrl=new URL(String(process.env.P6_TEST_RUNTIME_URL??''));
assert.equal(adminUrl.hostname,'127.0.0.1');assert.equal(adminUrl.pathname,'/geox_p6_bc_native_test');assert.equal(adminUrl.username,'landos');
assert.equal(runtimeUrl.host,adminUrl.host);assert.equal(runtimeUrl.pathname,adminUrl.pathname);assert.equal(runtimeUrl.username,'geox_runtime_v1');
const admin=new Pool({connectionString:adminUrl.href,max:1});
const runtime=new Pool({connectionString:runtimeUrl.href,max:4});
const app=Fastify({logger:false});
const tenant={issuer:'https://directory.fixture.invalid',id:'canonical-t',version:'1'};
const member={...tenant,id:'member'}, issuer='https://idp.fixture.invalid';
const t='p6_native_t',p='p6_native_p',g='p6_native_g',f='p6_native_f';
const assetW2Field='asset-w2-independent-fixture';let assetW2Enabled=false;
const archiveField='asset-archive-no-season-fixture';let archiveEnabled=false;
const deereImportField='asset-deere-independent-fixture';let deereImportEnabled=false;
const issued=new WeakSet<object>();let active=true,allowCreate=false,wrongGroup=false;
const grants=new Set<ManagerActionV1>();
const firstField='v11-reserved-first-field-fixture';let firstFieldMode=false,firstReadAuthorized=false;
let inventoryMode:'normal'|'unavailable'|'stale'|'other-subject'|'duplicate'|'wrong-action'='normal';
const identity:FormalIdentityPortV1={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',
 async verify(token,requested){assert.deepEqual(requested,tenant);if(token!=='fixture-native'||!active)throw Error('deny');const ctx={};issued.add(ctx);return ctx;},
 authorize(ctx){assert.ok(issued.has(ctx as object));return {issuer,subject:'human-native',principal_kind:'HUMAN',canonical_tenant_ref:tenant,membership_ref:member,membership_status:'ACTIVE',mapping_version:'1',credential_ref:'3'.repeat(64),valid_until:new Date(Date.now()+30000).toISOString()};},
 authorizeResource(ctx){assert.ok(issued.has(ctx as object)&&allowCreate);return {};},
 invalidate(ctx){issued.delete(ctx as object);}
};
let sowingGrantExpired=false;
const authorityConfig:ManagerPilotCompositionV1={identity,issuer,canonicalTenantRef:tenant,async resolveLandGrant({field_id,action}){
 if(firstFieldMode&&action!=='CREATE_FIELD'){
  if(field_id!==firstField||action!=='READ_FIELD_GEOMETRY'||!firstReadAuthorized)return null;
  const present=await admin.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',[t,p,g,firstField]);if(present.rows.length!==1)return null;
 }else if(action==='CREATE_FIELD'?!allowCreate:(field_id!==f&&!(assetW2Enabled&&field_id===assetW2Field)&&!(archiveEnabled&&field_id===archiveField)&&!(deereImportEnabled&&field_id===deereImportField))||!grants.has(action))return null;
 const now=Date.now();return {status:'ACTIVE',issuer,subject:'human-native',canonical_tenant_ref:tenant,membership_ref:member,mapping_version:'1',source_ref:{...tenant,id:'grant'},actor_id:'p6_native_actor',tenant_id:t,project_id:p,group_id:wrongGroup?'other':g,field_id,action,checked_at:new Date(now).toISOString(),valid_until:new Date(sowingGrantExpired?now-1:now+30000).toISOString(),...(firstFieldMode&&action==='CREATE_FIELD'?{create_target_field_id:firstField}:{})} as GeoxLandGrantV1;
}};
authorityConfig.resolveLandInventory=async({assertion})=>{
 if(inventoryMode==='unavailable')throw Error('directory unavailable');
 const now=Date.now(),checked=inventoryMode==='stale'?now-70000:now;
 const grant=await authorityConfig.resolveLandGrant({assertion,field_id:firstFieldMode?firstField:f,action:'READ_FIELD_GEOMETRY'});
 const items=grant?[{...grant,action:inventoryMode==='wrong-action'?'UPDATE_FIELD' as const:grant.action}]:[];
 return {purpose:'LIST_MANAGED_FIELDS',status:'ACTIVE',issuer,subject:inventoryMode==='other-subject'?'other':'human-native',canonical_tenant_ref:tenant,membership_ref:member,mapping_version:'1',source_ref:{...tenant,id:'inventory'},checked_at:new Date(checked).toISOString(),valid_until:new Date(checked+30000).toISOString(),grants:inventoryMode==='duplicate'?[...items,...items]:items};
};
const base='/api/v1/manager/fields',soil='/api/v1/fields/'+f+'/soil-documents';
 // Explicit TEST_ONLY native wire transport fixture, not scientific qualification.
 // Real PostgreSQL and manager HTTP routes persist the orchestration journal.
 const authorityRef=(kind:string,logical_id:string)=>({kind,logical_id,version:'1',semantic_hash:'sha256:'+'8'.repeat(64)});
 const nativePath=base+'/'+f+'/crop-reviews/review-1/native-assessment';

const req=(method:'GET'|'POST'|'PUT',url:string,body?:unknown,token='fixture-native')=>app.inject({method,url,headers:token?{authorization:'Bearer '+token}:{},...(body===undefined?{}:{payload:body as any})});
const proof=(x:string)=>console.log('PASS '+x);
const cnt=async()=> (await admin.query("SELECT (SELECT count(*)::int FROM public.field_index_v1 WHERE tenant_id=$1) AS fields,(SELECT count(*)::int FROM public.facts WHERE record_json->'entity'->>'tenant_id'=$1) AS facts,(SELECT count(*)::int FROM geox_manager_v1.field_soil_document_revision_p2_v1 WHERE tenant_id=$1) AS revisions,(SELECT count(*)::int FROM geox_manager_v1.field_soil_document_confirmation_p2_v1 WHERE tenant_id=$1) AS confirmations",[t])).rows[0];
const nativeDigest=async()=> (await admin.query("SELECT encode(sha256(convert_to(coalesce((SELECT jsonb_agg(to_jsonb(f) ORDER BY fact_id)::text FROM public.facts f WHERE record_json->'entity'->>'tenant_id' IS DISTINCT FROM $1),'[]') || '|' || coalesce((SELECT jsonb_agg(to_jsonb(f) ORDER BY tenant_id,field_id)::text FROM public.field_index_v1 f WHERE tenant_id<>$1),'[]'),'UTF8')),'hex') AS digest",[t])).rows[0].digest;
try{
 const u=(await runtime.query("SELECT current_user::text AS u,current_database() AS d")).rows[0];assert.deepEqual(u,{u:'geox_runtime_v1',d:'geox_p6_bc_native_test'});
 const coverage=(await admin.query("SELECT to_regclass('public.twin_fact_visibility_index_v1') IS NOT NULL AS cap07,to_regclass('geox_manager_v1.migration_ledger_v1') IS NOT NULL AS product")).rows[0];assert.deepEqual(coverage,{cap07:true,product:true});
 const before=await nativeDigest();assert.deepEqual(await cnt(),{fields:0,facts:0,revisions:0,confirmations:0});

 let historicalEnabled=true;
 let scienceEnabled=false,scienceRights=true,scienceEpoch=0,scienceReadEnabled=true,includeUnmatchedIrrigation=false;
 let wrongScienceSeason=false;
let regionalBoundarySnapshot:{geometry:any;updated_ts_ms:string}|null=null;
 const scienceSnapshots=new Map<string,any>();
 const sampleTimeByEpoch=new Map<number,string>();
 const sh=(x:unknown)=>scienceHash('sha256').update(JSON.stringify(x)).digest('hex');
 const selectionKey=(selection:readonly {role:string;ref:string;sha256:string}[])=>JSON.stringify(selection.map(x=>[x.role,x.ref,x.sha256]));
 let nativeCalls=0,planEnabled=false;
 let pauseNextNative:Promise<void>|null=null;
 const target={organization_id:'fixture-adr-org',tenant_id:'fixture-adr-tenant',field_id:'fixture-adr-field'};
 const deployment=authorityRef('Deployment','fixture-deployment'),release=authorityRef('KnowledgeRelease','fixture-release'),profile=authorityRef('RuntimeProfile','fixture-profile'),candidate=authorityRef('QualifiedKnowledge','fixture-knowledge');
 let problemRef:AdrRefV1|null=null;
 authorityConfig.adrNativeReview={
  async resolvePlan(x){
   if(!planEnabled)return null;
   return {basis_sha256:x.basis_sha256,target_binding_ref:'fixture-target',decision_mapping_ref:'fixture-decision',target_ref:target,deployment_ref:deployment,runtime_profile_ref:profile,knowledge_release_ref:release,decision_type:'FIXTURE_REVIEW',objective_code:'FIXTURE',use_purpose:'FIXTURE',use_class:'FIXTURE',decision_authority_mode:'EXTERNAL_POLICY',decision_horizon:{duration:'P1Y'},decision_deadline:new Date(Date.now()+86400000).toISOString(),crop_action_bindings:x.basis.intent.crop_codes.map((crop_code:string)=>({crop_code,action_code:crop_code})),datum_bindings:x.basis.documents.flatMap((d:any)=>d.candidates.map((row:any)=>({document_id:d.document_id,revision:d.revision,row_number:row.row_number,mapping_ref:'fixture-mapping',semantic_id:'fixture.soil.ph',geometry_ref:'fixture-point',sample_day_start:row.sampled_on+'T00:00:00Z',sample_day_end:row.sampled_on+'T23:59:59.999Z'})))};
  },
  consumer:{baseUrl:'https://adr.fixture.invalid/',async resolveBinding(x){
   const a=x.manager;
   return {request_sha256:x.request_sha256,authority_scope:{actor_id:a.actor_id,tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id!,mapping_version:a.mapping_version,credential_ref:a.credential_ref},principal:{principal_id:'fixture-adr-principal',type:'SERVICE_ACCOUNT',organization_id:target.organization_id,tenant_id:target.tenant_id,program_ids:['fixture-program']},authorization_ref:authorityRef('AuthorizationDecisionAudit','fixture-auth'),credential_ref:'fixture-credential',valid_until_ms:a.valid_until_ms};
  },async getCredential(){return 'fixture-only-adr-secret';},async transport(url,init){
   nativeCalls++;const b=JSON.parse(String(init?.body)),res=b.resource,path=new URL(String(url)).pathname;
   const attempt=b.logical_id.split(':')[0];
   const journal=(await admin.query("SELECT result FROM geox_manager_v1.field_native_assessment_p3p_v1 WHERE tenant_id=$1 AND left(analysis_id,$2)=$3 ORDER BY analysis_id",[t,attempt.length+1,attempt+':'])).rows;
   assert.equal(journal[0].result.event,'STARTED');const bounded=journal[0].result.details.execution_mode==='BOUNDED_ASYNC';const intent=journal.at(bounded?-2:-1)?.result;assert.equal(intent.event,'WRITE_INTENT');assert.equal(intent.details.request.logical_id,b.logical_id);if(bounded){const prepared=journal.at(-1)?.result;assert.equal(prepared.event,'WRITE_PREPARED');assert.equal(prepared.details.prepared.wire_body,String(init?.body));}else assert.equal(journal.length%2,0); // current intent and bounded wire binding committed before native call.
   const pause=pauseNextNative;pauseNextNative=null;if(pause)await pause;
   let kind:string;
   if(path==='/v1/decision-problems'){kind='DecisionProblem';problemRef=authorityRef(kind,b.logical_id);}
   else if(path==='/v1/context-data')kind='ContextDatum';
   else if(path==='/v1/context-manifests'){kind='ContextManifest';const d=res.decision_problem_ref;res.decision_problem_ref={kind:d.kind,logicalId:d.logical_id,version:d.version,semanticHash:d.semantic_hash};res.target_ref=target;res.datum_refs=res.datum_refs.map((d:AdrRefV1)=>({datum_id:d.logical_id,semantic_hash:d.semantic_hash}));res.resolved_reference_receipts=[];}
   else if(path==='/v1/knowledge-retrieval-results'){kind='KnowledgeRetrievalResult';res.knowledge_release_ref=release;res.runtime_profile_ref=profile;res.authority_class='RETRIEVAL_EVIDENCE_NON_SCIENTIFIC';res.query_semantics={decision_type:'FIXTURE_REVIEW',use_purpose:'FIXTURE',use_class:'FIXTURE',decision_authority_mode:'EXTERNAL_POLICY',objective_code:'FIXTURE'};res.candidate_refs=[candidate];res.miss_diagnostics=[];}
   else {assert.equal(path,'/v1/applicability-assessments');kind='ApplicabilityAssessment';res.decision_problem_ref=problemRef;res.authority_class='SOURCE_TARGET_TRANSPORT_AUTHORITY';res.transport_status='UNRESOLVED';res.scientific_use_status='UNQUALIFIED';}
   return new Response(JSON.stringify({ref:authorityRef(kind,b.logical_id),resource:res}),{status:201});
  }}
 };

 let evidenceActive=true;
 authorityConfig.resolveAdrCustomerEvidence=async(request,a,principal)=>{
  assert.equal(process.env.P6_TEST_ONLY,'1');assert.equal(a.tenant_id,t);assert.equal(principal.principal_id,'fixture-adr-principal');
  if(!evidenceActive||request.review_id!=='review-no-soil')return null;
  const now=Date.now();
  return {contract_version:'geox.adr-a07-customer-evidence.v1',authority_class:'RETRIEVAL_EVIDENCE_NON_SCIENTIFIC',display_status:'AUTHORIZED_RECORDED_EVIDENCE',approval_ref:'TEST_ONLY_FIXTURE_DISPLAY',valid_until:new Date(now+30000).toISOString(),request,items:[{knowledge_ref:candidate,source_ref:authorityRef('Source','fixture-source'),artifact_ref:authorityRef('SourceArtifact','fixture-artifact'),claim_ref:authorityRef('Claim','fixture-claim'),qualification_ref:authorityRef('ScientificQualificationDecision','fixture-qualification'),artifact_sha256:'sha256:'+'a'.repeat(64),crop_code:'SOYBEAN',source_title:'TEST_ONLY soybean source',publication:{year:'2024',citation:'TEST_ONLY synthetic knowledge'},summary:'TEST_ONLY bounded source assertion',allowed_use:'FIXTURE',limitations:['TEST_ONLY regional model limitation'],conditions:['TEST_ONLY target conditions not verified'],inspection_ref:authorityRef('AuthorizationDecisionAudit','fixture-inspection'),rights_policy_ref:authorityRef('RightsPolicy','fixture-policy'),rights_grant_refs:[authorityRef('RightsGrant','fixture-rights')],rights_checked_at:new Date(now).toISOString()}],coverage_crops:['SOYBEAN'],action_authority:false,applicability_authority:false};
 };
 authorityConfig.r2DecisionWorkbench='TEST_ONLY';
 authorityConfig.r2PassiveFieldWork='TEST_ONLY';
 // The actual ADR consumer is enabled only for this explicitly isolated, server-owned target.
 authorityConfig.r2BasisSources={select:()=>null,historicalProductionAllowed:(a,season)=>historicalEnabled&&a.tenant_id===t&&a.project_id===p&&a.group_id===g&&a.field_id===f&&a.actor_id==='p6_native_actor'&&season==='historical-2024-fixture',evaluateSoilAcidity:(a,program,report)=>{
  if(!assetW2Enabled||a.tenant_id!==t||a.project_id!==p||a.group_id!==g||a.field_id!==assetW2Field||program.payload.field_id!==assetW2Field||program.payload.crop_code!=='CORN'||program.payload.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE')return null;
  const scope={tenant_id:t,project_id:p,group_id:g,field_id:assetW2Field};
  return evaluatePreseasonSoilAcidityV1({target:{test_only:true,evidence_mode:'ISOLATED_FIXTURE',region:'US-DE',soil_class:'MINERAL',crop_code:'CORN',product_type:'GRAIN_MAIZE',scope},report_scope:scope,expected_report:report.metadata,report});
 }};
 const importSource={provider:'JOHN_DEERE_OPERATIONS_CENTER',environment:'SANDBOX_ENDPOINT',external_organization_id:'123',external_field_id:'synthetic-external-field',external_boundary_id:'synthetic-boundary',receipt_sha256:'a'.repeat(64),field_sha256:'b'.repeat(64),boundaries_sha256:'c'.repeat(64),geometry_sha256:'d'.repeat(64),source_class:'OWNER_RETAINED_ONLINE_GET_RECEIPT'} as const;
 authorityConfig.r2FieldImport=(_a,fid)=>fid===deereImportField?importSource:undefined;
 // Explicit isolated source resolver: never installed for a real customer.
 authorityConfig.r2BasisSources!.readProductionScienceInputs=async(a,program,evidence,trace,mode,selection)=>{
   // Disabling new synthetic captures must not erase retained independent source snapshots.
   if(program.payload.season_id==='w1-single-season'&&(scienceEpoch||mode==='REPLAY')){
      const assertCurrent=()=>{if(!scienceReadEnabled||!active||wrongGroup||a.tenant_id!==t||a.project_id!==p||a.group_id!==g||a.field_id!==f||a.actor_id!=='p6_native_actor'||!grants.has('READ_SOIL_DOCUMENT')||!grants.has('READ_FIELD_GEOMETRY'))throw new ManagerAuthorityErrorV1(403,'TEST_ONLY_SCIENCE_SOURCE_REVOKED');};
      assertCurrent();
      if(mode==='REPLAY')return selection?scienceSnapshots.get(selectionKey(selection))??null:null;
      const cutoff=(evidence as any).decision_cutoff;
  const scope={tenant_id:t,project_id:p,group_id:g,field_id:f},season_id=program.payload.season_id;
  const mk=(id:string,body:Record<string,unknown>)=>({scope,season_id,fact_id:'science-'+scienceEpoch+'-'+id,issued_at:cutoff,content_sha256:sh([scienceEpoch,id,body]),...body});
  if(scienceEpoch===71||scienceEpoch===72){
   const site=mk('fractional-sowing-site',{issued_at:program.occurred_at,region:'NL',reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date:'2028-04-01',season_end_date:'2028-10-01',texture:'HEAVY_CLAY_LOAM'});
   if(scienceEpoch===71){
    const refs=[{role:'sowing.site',ref:site.fact_id,sha256:site.content_sha256}];
    const chosen={inputs:{sowing:{site,conditions:[]}},selection:refs,assertCurrent};
    if(mode==='CAPTURE')scienceSnapshots.set(selectionKey(refs),chosen);
    return chosen;
   }
   const document={schema:'GEOX_REVIEWED_CUSTOMER_SOWING_V1',scope,season_id,fact_id:'science-reviewed-sowing-1',
    issued_at:program.occurred_at,review_ref:'synthetic-admin-review',original_sha256:sh('TEST_ONLY retained fractional agronomy rules'),source_id:'TEST_ONLY fractional sowing',source_version:'v1',source_locator:'page 1',
    region:'NL',crop_code:'CORN',product_type:'GRAIN_MAIZE',variety_name:'TEST_ONLY cultivar',season_start_date:'2028-04-01',season_end_date:'2028-10-01',soil_texture:'HEAVY_CLAY_LOAM',
    high_drying_and_anchorage_risk:null,density:{basis:'SOWN_SEEDS_PER_HA',range:[82000,83000]},depth_cm:[3,4]};
   const reviewed_reference={...document,content_sha256:digest(document)};
   const bundle=digest({source_fixture:reviewed_reference.content_sha256});
   const refs=[{role:'independent.source_bundle',ref:'sha256:'+bundle,sha256:bundle},
    {role:'sowing.site',ref:site.fact_id,sha256:site.content_sha256},
    {role:'sowing.reviewed_reference',ref:reviewed_reference.fact_id,sha256:reviewed_reference.content_sha256}];
   const chosen={inputs:{sowing:{site,reviewed_reference,conditions:[]}},selection:refs,assertCurrent};
   if(mode==='CAPTURE')scienceSnapshots.set(selectionKey(refs),chosen);
   return chosen;
  }
  if(scienceEpoch===3){
   // Partial independent source: the original authorized P2 report reader
   // must contribute missing nutrient roles without replacing this input.
   const site=mk('partial-sowing-site',{region:'NL',reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date:'2028-04-01',season_end_date:'2028-10-01'});
   const polygonRows=await admin.query<{polygon_geojson_json:unknown;updated_ts_ms:string|number}>(
    `SELECT p.polygon_geojson_json,p.updated_ts_ms FROM public.field_index_v1 f
      JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id
     WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4 AND upper(f.status)='ACTIVE'`,
    [t,p,g,f]);
   assert.equal(polygonRows.rows.length,1,'TEST_ONLY native field polygon required for SoilGrids binding');
   const geometry=typeof polygonRows.rows[0].polygon_geojson_json==='string'
    ?JSON.parse(String(polygonRows.rows[0].polygon_geojson_json)):polygonRows.rows[0].polygon_geojson_json as any;
   const updated=String(polygonRows.rows[0].updated_ts_ms);regionalBoundarySnapshot={geometry,updated_ts_ms:updated};
   const boundarySha=digest({geometry,updated_ts_ms:updated}),geometrySha=digest({type:geometry.type,coordinates:geometry.coordinates});
   const displayUntil=new Date(Date.parse(cutoff)+75*3600000).toISOString();
   const sourceSelection={status:'ACTIVE',provider:'ISRIC_SOILGRIDS_WCS',approval_ref:'p6-native-fixture-regional-source',
    valid_until:displayUntil,boundary_sha256:boundarySha,boundary_version:updated};
   const layers=[['phh2o',0,5,'pH',10],['wv003',0,5,'m3/m3',1000],['wv003',5,15,'m3/m3',1000],
    ['wv003',15,30,'m3/m3',1000],['wv1500',0,5,'m3/m3',1000],['wv1500',5,15,'m3/m3',1000],
    ['wv1500',15,30,'m3/m3',1000]] as const;
   // Isolated source completion during this request, not a backdated observation.
   await new Promise(r=>setTimeout(r,10));
   const retrievedAt=new Date((await admin.query("SELECT clock_timestamp() AS now")).rows[0].now).toISOString();
   assert.ok(retrievedAt>cutoff);
   const regionalContext={
    source:'ISRIC_SOILGRIDS_WCS',license:'CC BY 4.0',attribution:'ISRIC World Soil Information / SoilGrids',
    documentation_url:'https://docs.isric.org/globaldata/soilgrids/wcs.html',query_point:{longitude:0,latitude:0},
    native_crs:'http://www.opengis.net/def/crs/EPSG/0/152160',
    scope:{tenant_id:t,project_id:p,group_id:g,field_id:f,season_id:program.payload.season_id},
    season_id:program.payload.season_id,boundary_sha256:boundarySha,boundary_version:updated,geometry_sha256:geometrySha,
    region_hint:null,source_selection_sha256:digest(sourceSelection),source_display_valid_until:displayUntil,
    admissibility:'REGIONAL_MODEL_CONTEXT_ONLY_NOT_DECISION_QUALIFIED',decision_use:'CONTEXT_ONLY_NO_PARAMETER_PROMOTION',
    spatial_support:'PUBLIC_MODEL_GRID_CELL_NOT_PARCEL_COVERAGE',field_measurement:false,root_zone_equivalence:false,
    calibrated_hydraulic_parameters:false,scientific_qualification:'NOT_ESTABLISHED',action_authority:false,
    hydraulic_parameter_mapping:'NOT_ESTABLISHED_PRESSURE_RETENTION_IS_NOT_ROOT_ZONE_FC_PWP',
    raw_retention:'NOT_RETAINED_DISPLAY_ONLY',uncertainty:'NOT_QUANTIFIED_MEAN_ONLY',
    limitations:['REGIONAL_GRID_MODEL_ESTIMATE_NOT_FIELD_MEASUREMENT','GRID_CELL_SUPPORT_NOT_PARCEL_COVERAGE',
     'NOT_ROOT_ZONE_SOIL_WATER','NOT_CALIBRATED_HYDRAULIC_PARAMETERS','RAW_SOURCE_NOT_RETAINED'],
    records:layers.map(([property,top,bottom,unit,divisor],i)=>({coverage_id:property+'_'+top+'-'+bottom+'cm_mean',
     property,depth_top_cm:top,depth_bottom_cm:bottom,statistic:'MEAN',original_value:property==='phh2o'?65:250,
     conversion_divisor:divisor,value:(property==='phh2o'?65:250)/divisor,unit,
     source_url:'https://maps.isric.org/mapserv?COVERAGEID='+property+'_'+top+'-'+bottom+'cm_mean',
     source_sha256:'sha256:'+scienceHash('sha256').update('soilgrids-p6-'+i).digest('hex'),
     retrieved_at:retrievedAt,cell_bounds_native_m:[0,0,250,250],source_class:'MODEL_ESTIMATE',
     vertical_support:{kind:'INTERVAL',top_mm:top*10,bottom_mm:bottom*10}}))};
   const regionalHash=digest(regionalContext);
   const refs=[{role:'sowing.site',ref:site.fact_id,sha256:site.content_sha256},
    {role:'independent.public_soil_grid_reference',ref:'sha256:'+regionalHash,sha256:regionalHash}];
   const chosen={inputs:{sowing:{site},regional_soil_context:regionalContext},selection:refs,assertCurrent};
   if(mode==='CAPTURE')scienceSnapshots.set(selectionKey(refs),chosen);
   return chosen;
  }
  // An unchanged laboratory sample has a fixed collection time across preview, capture and work checks.
  if(!sampleTimeByEpoch.has(scienceEpoch))sampleTimeByEpoch.set(scienceEpoch,cutoff);
  const sampled_at=sampleTimeByEpoch.get(scienceEpoch)!;
  const irScope={...scope,season_id,zone_id:'science-fixture-zone'},ref=(id:string)=>({ref:'science-'+scienceEpoch+'-'+id,hash:sh([scienceEpoch,id])});
  const end=new Date(Date.parse(cutoff)+86400000).toISOString(),support=ref('hydraulic');
  // Epoch 1 retains the earlier unpinned reader. Epoch 2 uses the real
  // publisher catalog with isolated, independently scoped synthetic inputs.
  const pkCatalog=resolveGeoxProductionKnowledgeV2({country_code:'NL',crop_code:'CORN',product_type:'GRAIN_MAIZE'});
  const pkRoute=pkCatalog.routes.phosphorus_potassium;
  const pkSource=scienceEpoch===2?{source_catalog_version:pkCatalog.catalog_version,source_id:pkRoute.source_id,
   source_version:pkRoute.source_version,source_rights_status:pkRoute.source_rights,
   source_attribution:pkRoute.source_attribution,source_manifest_sha256:pkRoute.source_manifest_sha256}:{};
  const inputs={
    sowing:{site:mk('sowing-site',{region:'NL',reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date:wrongScienceSeason?'2027-04-01':'2028-04-01',season_end_date:wrongScienceSeason?'2027-10-01':'2028-10-01',texture:'HEAVY_CLAY_LOAM'}),conditions:[]},
    nitrogen:{site:mk('n-site',{region:'NL',reference_applicability:'MAIZE_BROADCAST_REFERENCE_CONFIRMED',...(scienceEpoch>=4?{source_catalog_version:'UNKNOWN'}:{})}),stage:mk('n-stage',{phase:'PRE_SOWING'}),history:mk('n-history',{prior_slurry_m3_ha_year:50,representative_history:true}),soil:mk('n-soil',{analyte:'NMIN_N',unit:'kg_N/ha',depth_top_cm:0,depth_bottom_cm:30,value:scienceEpoch===1?40:60,sampled_at,timing_support:'SHORTLY_BEFORE_SOWING',representative:true}),credits:mk('n-credits',{basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA',excludes_sampled_n:true,complete:true,residual_n_kg_ha:10,other_committed_effective_n_kg_ha:20}),fertilizer:mk('n-label',{product_label:'TEST_ONLY 27% N',form:'MINERAL_SINGLE_N',n_mass_pct:27,p2o5_mass_pct:0,k2o_mass_pct:0,effective_n_fraction:1})},
    phosphorus_potassium:{site:mk('pk-site',{...pkSource,region:'NL',reference_applicability:'NL_MAIZE_PK_METHOD_CONFIRMED'}),soil:mk('pk-soil',{representative:true,depth_top_cm:0,depth_bottom_cm:10,sampled_at,p_al:{method:'P_AL',unit:'mg_P2O5/100g_dry_soil',value:scienceEpoch===1?30:25},p_cacl2:{method:'P_CACL2',unit:'mg_P/kg_dry_soil',value:scienceEpoch===1?1:4},k_cacl2:{method:'K_CACL2',unit:'mg_K/kg_dry_soil',value:60}}),inputs:mk('pk-inputs',{complete:true,broadcast_p2o5_kg_ha:0,row_p2o5_kg_ha:5,total_row_n_kg_ha:20,committed_k2o_kg_ha:10}),p_fertilizer:mk('p-label',{product_label:'TEST_ONLY 46% P2O5',p2o5_mass_pct:46,n_mass_pct:0,k2o_mass_pct:0})},
    // Synthetic separate root-zone reference scenario, not a real stage or forecast for this future plan.
    irrigation:{scope:irScope,context:{scope:irScope,program_fact_id:program.fact_id,science_reference_applicability:'FAO56_STANDARD_REFERENCE_MATCHED',evidence_kind:'ISOLATED_FIXTURE',state_ref:ref('state'),forecast_ref:ref('forecast'),hydraulic_support_ref:support,issued_at:cutoff,valid_until:end,depletion_semantics:'DEPLETION_FROM_FIELD_CAPACITY_MM',capacity_semantics:'FC_MINUS_PWP_TOTAL_AVAILABLE_WATER_MM',taw_mm:120,root_depth_cm:100,daily_points:[{scope:irScope,day_start:cutoff,day_end:end,hydraulic_support_hash:support.hash,stage_ref:ref('stage-mid'),kc_ref:ref('kc-mid'),et0_ref:ref('et0-day'),depletion_ref:ref('depletion-day'),stage_status:'RESOLVED',stage_code:'MID_SEASON',stage_valid_from:cutoff,stage_valid_until:end,et0_semantics:'FAO56_GRASS_PM_DAILY_MM',kc_semantics:'RESOLVED_STAGE_SINGLE_CROP_COEFFICIENT',depletion_time_role:'END_OF_DAY_NO_ACTION_FORECAST',et0_mm_day:5,kc:1.2,depletion_mm:scienceEpoch===1?70:50}]}}
  };

      // Preserve ADR's isolated numerical scenario assertions, but an
      // unrelated synthetic state/forecast must never be persisted as native Basis.
      const ir=evaluateMaizeIrrigationReferenceV1({test_only:true,program,scope:inputs.irrigation.scope,decision_cutoff:cutoff,context:inputs.irrigation.context});
      assert.equal(ir.candidate_work.length,scienceEpoch===1?1:0);assert.equal(ir.gross_depth_mm,null);
      const refs=Object.entries(inputs).filter(([k])=>k!=='irrigation').flatMap(([lane,values])=>Object.entries(values).filter(([k])=>k!=='conditions').map(([role,x])=>({role:lane+'.'+role,ref:(x as any).fact_id,sha256:(x as any).content_sha256})));
      const chosen={inputs:{sowing:inputs.sowing,nitrogen:inputs.nitrogen,phosphorus_potassium:inputs.phosphorus_potassium,...(includeUnmatchedIrrigation?{irrigation:inputs.irrigation}:{})},selection:refs,assertCurrent};
      if(mode==='CAPTURE')scienceSnapshots.set(selectionKey(refs),chosen);
      return chosen;
   }
   if(mode==='REPLAY'&&!selection?.length)return null; // A later fixture activation cannot supply an earlier automatic-only capture.
   if(!scienceEnabled||a.actor_id!=='p6_native_actor'||a.tenant_id!==t||a.project_id!==p||a.group_id!==g||a.field_id!==assetW2Field||program.payload.field_id!==assetW2Field)return null;
   const assertCurrent=()=>{if(!scienceRights)throw new ManagerAuthorityErrorV1(403,'TEST_ONLY_SCIENCE_SOURCE_REVOKED');};
   assertCurrent();
   const e=evidence as any,ref=(name:string)=>({scope:{tenant_id:t,project_id:p,group_id:g,field_id:assetW2Field},season_id:program.payload.season_id,fact_id:'fixture-science-'+name,content_sha256:'a'.repeat(64),issued_at:e.decision_cutoff});
   const sowing={site:{...ref('sowing-site'),region:'NL',reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date:'2028-04-01',season_end_date:'2028-10-01',texture:'HEAVY_CLAY_LOAM'},seed_quality:{...ref('seed-quality'),lot_code:e.seed.lot_code,seed_label_sha256:e.seed.original_sha256,seeds_per_package:50000,field_emergence_fraction:0.9,thousand_seed_mass_g:300},conditions:[]};
   const nitrogen={site:{...ref('n-site'),region:'NL',reference_applicability:'MAIZE_BROADCAST_REFERENCE_CONFIRMED'},history:{...ref('n-history'),prior_slurry_m3_ha_year:50,representative_history:true},soil:{...ref('n-soil'),analyte:'NMIN_N',unit:'kg_N/ha',depth_top_cm:0,depth_bottom_cm:30,value:40,sampled_at:e.decision_cutoff,timing_support:'SHORTLY_BEFORE_SOWING',representative:true},credits:{...ref('n-credits'),basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA',excludes_sampled_n:true,complete:true,residual_n_kg_ha:10,other_committed_effective_n_kg_ha:20},stage:{...ref('n-stage'),phase:'PRE_SOWING'},fertilizer:{...ref('n-label'),form:'MINERAL_SINGLE_N',product_label:'TEST_ONLY 27% N',n_mass_pct:27,p2o5_mass_pct:0,k2o_mass_pct:0,effective_n_fraction:1}};
   const refs=[...Object.entries(sowing).filter(([k])=>k!=='conditions').map(([k,x])=>({role:'sowing.'+k,ref:(x as any).fact_id,sha256:(x as any).content_sha256})),...Object.entries(nitrogen).map(([k,x])=>({role:'nitrogen.'+k,ref:x.fact_id,sha256:x.content_sha256}))];
   return {inputs:{sowing,nitrogen},selection:refs,assertCurrent};
 };
 registerManagerPilotModuleV1(app,runtime,authorityConfig);await app.ready();
 const create={field_id:f,name:'native fixture land',area_ha:2};
 assert.equal((await req('POST',base,create,'')).statusCode,401);
 assert.equal((await req('POST',base,create)).statusCode,403);
 allowCreate=true;
 const made=await req('POST',base,create);assert.equal(made.statusCode,200,made.body);assert.equal(made.json().field_access_grant_issued,false);
 const repeat=await req('POST',base,create);assert.equal(repeat.statusCode,200,repeat.body);assert.equal(repeat.json().idempotent_replay,true);
 assert.equal((await req('POST',base,{...create,name:'different intent'})).statusCode,409);
 wrongGroup=true;assert.equal((await req('POST',base,create)).statusCode,404);wrongGroup=false;
 assert.deepEqual(await cnt(),{fields:1,facts:1,revisions:0,confirmations:0});
 proof('CREATE_NEW_FIELD_WITH_INDEPENDENT_GRANT_AND_EXACT_REPLAY');
 assert.equal((await req('GET',base,undefined,'')).statusCode,401);
 assert.equal((await req('GET',base+'?tenant_id=other')).statusCode,400);
 assert.deepEqual((await req('GET',base)).json(),{ok:true,fields:[]}); // create does not grant enumeration
 grants.add('READ_FIELD_GEOMETRY');
 const listed=await req('GET',base);assert.equal(listed.statusCode,200,listed.body);
 assert.deepEqual(listed.json().fields.map((x:any)=>[x.field_id,x.name,x.area_ha]),[[f,'native fixture land',2]]);
 assert.deepEqual(Object.keys(listed.json().fields[0]).sort(),['area_ha','field_id','field_updated_ts_ms','name']);
 wrongGroup=true;assert.equal((await req('GET',base)).statusCode,503);wrongGroup=false;
 for(const mode of ['stale','other-subject','duplicate','wrong-action'] as const){inventoryMode=mode;assert.equal((await req('GET',base)).statusCode,403);}
 inventoryMode='unavailable';assert.equal((await req('GET',base)).statusCode,503);inventoryMode='normal';
 active=false;assert.equal((await req('GET',base)).statusCode,403);active=true;
 grants.delete('READ_FIELD_GEOMETRY');assert.deepEqual((await req('GET',base)).json(),{ok:true,fields:[]});
 assert.deepEqual(await cnt(),{fields:1,facts:1,revisions:0,confirmations:0});
 proof('MANAGER_LAND_INVENTORY_EXACT_DIRECTORY_GRANTS_NO_IMPLICIT_ACCESS');
 const field=(await admin.query('SELECT tenant_id,project_id,group_id,updated_ts_ms FROM public.field_index_v1 WHERE tenant_id=$1 AND field_id=$2',[t,f])).rows[0];assert.equal(field.project_id,p);assert.equal(field.group_id,g);
 const geo={type:'Polygon',coordinates:[[[0,0],[2,0],[2,2],[0,2],[0,0]]]};
 assert.equal((await req('GET',base+'/'+f+'/geometry')).statusCode,403);
 grants.add('READ_FIELD_GEOMETRY');
 const emptyBoundary=await req('GET',base+'/'+f+'/geometry');assert.equal(emptyBoundary.statusCode,200,emptyBoundary.body);
 assert.equal(emptyBoundary.json().geometry,null);assert.equal(emptyBoundary.json().geometry_updated_ts_ms,null);
 assert.equal(emptyBoundary.json().field_updated_ts_ms,Number(field.updated_ts_ms));
 grants.delete('READ_FIELD_GEOMETRY');
 const update={name:'updated native fixture',area_ha:3,polygon_geojson:geo,expected_updated_ts_ms:emptyBoundary.json().field_updated_ts_ms};
 assert.equal((await req('PUT',base+'/'+f,update)).statusCode,403);
 grants.add('UPDATE_FIELD');wrongGroup=true;assert.equal((await req('PUT',base+'/'+f,update)).statusCode,404);wrongGroup=false;
 const updated=await req('PUT',base+'/'+f,update);assert.equal(updated.statusCode,200,updated.body);
 assert.equal((await req('PUT',base+'/'+f,update)).statusCode,409);
 assert.equal((await req('GET',base+'/'+f+'/geometry')).statusCode,403);
 grants.add('READ_FIELD_GEOMETRY');
 const read=await req('GET',base+'/'+f+'/geometry');assert.equal(read.statusCode,200,read.body);assert.deepEqual(read.json().geometry,geo);
 proof('FIELD_UPDATE_VERSION_AND_GEOMETRY_EXACT_SCOPE');
 const csv='sample_id,sampled_on,latitude_deg,longitude_deg,depth_top_cm,depth_bottom_cm,analyte,value,unit,method\ns1,2026-01-01,1,1,0,10,ph_water,6.4,pH,water_1_1\n';
 const upload={document_id:'doc',original_name:'soil.csv',source_label:'TEST_ONLY',original_base64:Buffer.from(csv).toString('base64'),previous_original_sha256:null,previous_revision:0};
 assert.equal((await req('POST',soil,upload)).statusCode,403);
 grants.add('UPLOAD_SOIL_DOCUMENT');
 const uploaded=await req('POST',soil,upload);assert.equal(uploaded.statusCode,200,uploaded.body);
 const doc=uploaded.json(),confirm={revision:1,candidate_sha256:doc.candidate_sha256,confirm:true};
 assert.equal((await req('POST',soil+'/doc/confirm',confirm)).statusCode,403);
 grants.add('CONFIRM_SOIL_DOCUMENT');const confirmed=await req('POST',soil+'/doc/confirm',confirm);assert.equal(confirmed.statusCode,200,confirmed.body);
 grants.add('READ_SOIL_DOCUMENT');const list=await req('GET',soil);assert.equal(list.statusCode,200,list.body);assert.equal(list.json().documents[0].current_context_eligible,true);
 const original=await req('GET',soil+'/doc/1/original');assert.equal(original.statusCode,200,original.body);assert.equal(original.json().original_base64,upload.original_base64);
 proof('P1_P2_NATIVE_HTTP_CHAIN');
 const reviewPath=base+'/'+f+'/crop-reviews';
 const intent={review_id:'review-1',crop_codes:['CORN','SOYBEAN'],target_start_date:'2027-04-01',target_end_date:'2027-10-01',documents:[{document_id:'doc',revision:1,candidate_sha256:doc.candidate_sha256}]};
 const reviewCount=async()=>Number((await admin.query('SELECT count(*) FROM geox_manager_v1.field_crop_review_p3_v1 WHERE tenant_id=$1',[t])).rows[0].count);
 assert.equal((await req('POST',reviewPath,intent,'')).statusCode,401);
 assert.equal((await req('POST',reviewPath,intent)).statusCode,403);
 grants.add('REQUEST_CROP_REVIEW');
 wrongGroup=true;assert.equal((await req('POST',reviewPath,intent)).statusCode,404);wrongGroup=false;
 assert.equal((await req('POST',reviewPath,{...intent,documents:[{...intent.documents[0],candidate_sha256:'0'.repeat(64)}]})).statusCode,409);
 assert.equal(await reviewCount(),0);
 const asked=await req('POST',reviewPath,intent);assert.equal(asked.statusCode,200,asked.body);const saved=asked.json();
 assert.equal(saved.result.status,'PENDING_NATIVE_ASSESSMENT');assert.equal(saved.result.action_authority,false);assert.equal(saved.basis.documents[0].candidates[0].epistemic_class,'ASSERTION');
 assert.equal(saved.basis.documents[0].confirmation_fact_id,confirmed.json().confirmation_fact_id);
 assert.match(saved.result.basis_sha256,/^[a-f0-9]{64}$/);assert.equal(saved.basis.audit.credential_ref,undefined);assert.equal(saved.result.qualification_gaps_not_evaluated,true);
 const repeated=await req('POST',reviewPath,{...intent,crop_codes:['SOYBEAN','CORN']});assert.equal(repeated.statusCode,200,repeated.body);assert.equal(repeated.json().idempotent_replay,true);
 const beforeAlias=await reviewCount();
 const maizeAlias=await req('POST',reviewPath,{...intent,crop_codes:['MAIZE','SOYBEAN']});
 assert.equal(maizeAlias.statusCode,200,maizeAlias.body);assert.equal(maizeAlias.json().idempotent_replay,true);
 assert.deepEqual(maizeAlias.json().basis.intent.crop_codes,['CORN','SOYBEAN']);
 const aliasCollision=await req('POST',reviewPath,{...intent,review_id:'alias-collision',crop_codes:['CORN','MAIZE']});
 assert.equal(aliasCollision.statusCode,400,aliasCollision.body);assert.equal(aliasCollision.json().error,'CROP_REVIEW_CROP_ALIAS_DUPLICATE');
 assert.equal(await reviewCount(),beforeAlias);
 proof('T11_CORN_MAIZE_SAME_REVIEW_REPLAY_AND_CROSS_ALIAS_DUPLICATE_DENIED');
 assert.equal((await req('POST',reviewPath,{...intent,target_end_date:'2027-11-01'})).statusCode,409);
 assert.equal((await req('GET',reviewPath)).statusCode,403);
 grants.add('READ_CROP_REVIEW');
 const history=await req('GET',reviewPath+'/review-1');assert.equal(history.statusCode,200,history.body);assert.deepEqual(history.json().basis,saved.basis);
 const listReview=await req('GET',reviewPath);assert.equal(listReview.statusCode,200,listReview.body);assert.equal(listReview.json().reviews.length,1);
 assert.equal(await reviewCount(),1);
 proof('P3_NATIVE_DURABLE_INTENT_WITH_EXACT_CONFIRMED_BASIS');

 const initialNative=await req('GET',nativePath);assert.equal(initialNative.statusCode,200,initialNative.body);assert.equal(initialNative.json().status,'NOT_REQUESTED');
 const unready=await req('POST',nativePath,{});assert.equal(unready.statusCode,409,unready.body);assert.equal(unready.json().error,'ADR_FORMAL_PLAN_REQUIRED');assert.equal(nativeCalls,0);
 assert.equal((await req('POST',nativePath,{authorization_ref:'fake'})).statusCode,400);
 planEnabled=true;
 const executed=await req('POST',nativePath,{});assert.equal(executed.statusCode,200,executed.body);
 assert.equal(executed.json().status,'NATIVE_ASSESSMENTS_RECORDED');assert.equal(executed.json().assessment_refs.length,1);assert.equal(executed.json().receipts.length,5);assert.equal(executed.json().action_authority,false);assert.equal(executed.json().scientific_result_content_display_authority,'NOT_ESTABLISHED');
 assert.equal(nativeCalls,5);
 const nativeAgain=await req('POST',nativePath,{});assert.deepEqual(nativeAgain.json(),executed.json());assert.equal(nativeCalls,5);
 const nativeRead=await req('GET',nativePath);assert.deepEqual(nativeRead.json(),executed.json());
 const journal=await admin.query("SELECT analysis_id,result FROM geox_manager_v1.field_native_assessment_p3p_v1 WHERE tenant_id=$1 ORDER BY analysis_id",[t]);
 assert.equal(journal.rowCount,12);assert.equal(journal.rows[0].result.event,'STARTED');assert.equal(journal.rows.at(-1)?.result.event,'FINISHED');
 assert.ok(!JSON.stringify(journal.rows).includes('fixture-only-adr-secret'));
 proof('P3P_DURABLE_NATIVE_WIRE_ORCHESTRATION_FIXTURE_NO_SCIENTIFIC_AUTHORITY');
 const sci=reviewPath+'/review-1/scientific-result';
 const hidden=await req('GET',sci);assert.equal(hidden.statusCode,200,hidden.body);assert.equal(hidden.json().display_status,'DISPLAY_PERMISSION_NOT_ESTABLISHED');assert.deepEqual(hidden.json().assessments,[]);
 grants.delete('READ_CROP_REVIEW');assert.equal((await req('GET',sci)).statusCode,403);grants.add('READ_CROP_REVIEW');
 const obsPath=base+'/'+f+'/observations';
 const unavailable=await req('GET',obsPath);assert.equal(unavailable.statusCode,200,unavailable.body);assert.equal(unavailable.json().status,'UNAVAILABLE');assert.deepEqual(unavailable.json().items,[]);
 assert.equal((await req('GET',obsPath+'?tenant_id=other')).statusCode,400);
 grants.delete('READ_FIELD_GEOMETRY');assert.equal((await req('GET',obsPath)).statusCode,403);grants.add('READ_FIELD_GEOMETRY');
 assert.equal(nativeCalls,5);
 proof('SCIENTIFIC_AND_HISTORICAL_PRODUCT_READS_FAIL_CLOSED_WITHOUT_OWNER_DISPLAY_GRANT');

 // P4 links a confirmed supplemental document to a completed native baseline.
 const followPath=reviewPath+'/review-1/followups';
 assert.equal((await req('POST',followPath,{followup_id:'follow-1',successor_review_id:'review-2'},'')).statusCode,401);
 const unlinked=await req('POST',reviewPath,{...intent,review_id:'review-same'});assert.equal(unlinked.statusCode,200,unlinked.body);
 assert.equal((await req('POST',followPath,{followup_id:'same',successor_review_id:'review-same'})).json().error,'FOLLOWUP_NEW_CONFIRMED_EVIDENCE_REQUIRED');
 const supplement=await req('POST',soil,{...upload,document_id:'supplement',original_name:'supplement.csv',original_base64:Buffer.from(csv.replace('6.4','6.7')).toString('base64')});assert.equal(supplement.statusCode,200,supplement.body);
 const extra=supplement.json();
 const extraConfirm=await req('POST',soil+'/supplement/confirm',{revision:1,candidate_sha256:extra.candidate_sha256,confirm:true});assert.equal(extraConfirm.statusCode,200,extraConfirm.body);
 const successorIntent={...intent,review_id:'review-2',documents:[...intent.documents,{document_id:'supplement',revision:1,candidate_sha256:extra.candidate_sha256}]};
 const successor=await req('POST',reviewPath,successorIntent);assert.equal(successor.statusCode,200,successor.body);
 const link={followup_id:'follow-1',successor_review_id:'review-2'};
 grants.delete('REQUEST_CROP_REVIEW');assert.equal((await req('POST',followPath,link)).statusCode,403);grants.add('REQUEST_CROP_REVIEW');
 wrongGroup=true;assert.equal((await req('POST',followPath,link)).statusCode,404);wrongGroup=false;
 const linked=await req('POST',followPath,link);assert.equal(linked.statusCode,200,linked.body);
 assert.equal(linked.json().result.status,'SUCCESSOR_CONTEXT_LINKED');assert.equal(linked.json().result.action_authority,false);
 assert.equal(linked.json().result.evidence_delta[0].document_id,'supplement');assert.equal(linked.json().result.baseline_result_sha256.length,64);
 assert.equal((await req('POST',followPath,link)).json().idempotent_replay,true);
 assert.equal((await req('POST',followPath,{...link,followup_id:'follow-2'})).json().error,'FOLLOWUP_SUCCESSOR_ALREADY_LINKED');
 assert.equal((await req('POST',followPath,{...link,successor_review_id:'review-same'})).json().error,'FOLLOWUP_INTENT_CONFLICT');
 const followRead=await req('GET',followPath);assert.equal(followRead.statusCode,200,followRead.body);assert.equal(followRead.json().followups.length,1);
 assert.equal(nativeCalls,5); // Linking itself must not invoke ADR.
 assert.equal(await reviewCount(),3);
 proof('P4_EXACT_BASELINE_SUPPLEMENTAL_CONTEXT_LINK_NO_IMPLICIT_ADR_WRITE');
 const successorNative=reviewPath+'/review-2/native-assessment';
 const successorEvaluation=await req('POST',successorNative,{});assert.equal(successorEvaluation.statusCode,200,successorEvaluation.body);
 assert.equal(successorEvaluation.json().status,'NATIVE_ASSESSMENTS_RECORDED');assert.equal(successorEvaluation.json().receipts.length,6);
 assert.equal(nativeCalls,11);assert.notEqual(successorEvaluation.json().attempt_id,executed.json().attempt_id);
 assert.deepEqual((await req('GET',nativePath)).json(),executed.json());
 assert.deepEqual((await req('POST',successorNative,{})).json(),successorEvaluation.json());assert.equal(nativeCalls,11);
 proof('P4_SUCCESSOR_REASSESSMENT_REUSES_NATIVE_CHAIN_AND_PRESERVES_BASELINE_TEST_ONLY');
 const noSoilPath=reviewPath+'/review-no-soil/native-assessment';
 // Browser creates the no-document question, invokes native orchestration, logs out,
 // and reads the exact persisted receipt under a fresh isolated fixture session.
 const {exerciseManagerBrowserRecovery}=await import('./manager_browser_recovery_v1.fixture.mjs');
 await exerciseManagerBrowserRecovery(app, f, noSoilPath);
 const evidencePath=noSoilPath.replace('/native-assessment','/knowledge-evidence');
 const evidenceResult=await req('GET',evidencePath);assert.equal(evidenceResult.statusCode,200,evidenceResult.body);assert.equal(evidenceResult.json().display_status,'AUTHORIZED_RECORDED_EVIDENCE');assert.deepEqual(evidenceResult.json().missing_crops,['CORN']);
 evidenceActive=false;const revoked=await req('GET',evidencePath);assert.equal(revoked.statusCode,200);assert.equal(revoked.json().display_status,'DISPLAY_PERMISSION_NOT_ESTABLISHED');assert.deepEqual(revoked.json().items,[]);assert.ok(!revoked.body.includes('TEST_ONLY soybean source'));
 grants.delete('READ_CROP_REVIEW');assert.equal((await req('GET',evidencePath)).statusCode,403);grants.add('READ_CROP_REVIEW');
 wrongGroup=true;assert.equal((await req('GET',evidencePath)).statusCode,404);wrongGroup=false;
 proof('A07_CUSTOMER_EVIDENCE_PERMISSION_REVOKED_AND_SCOPE_DENIED_TEST_ONLY');
 const noSoilResult=await req('GET',noSoilPath);assert.equal(noSoilResult.statusCode,200,noSoilResult.body);
 const nr=noSoilResult.json();assert.equal(nr.status,'NATIVE_RETRIEVAL_RECORDED_CONTEXT_REQUIRED');assert.deepEqual(nr.assessment_refs,[]);assert.equal(nr.action_authority,false);
 assert.deepEqual(nr.receipts.map((v:any)=>v.operation),['createDecisionProblem','executeKnowledgeRetrieval']);
 assert.equal(nr.retrieval.candidate_count,1);assert.equal(nr.retrieval.authority_class,'RETRIEVAL_EVIDENCE_NON_SCIENTIFIC');
 assert.equal(nativeCalls,13);assert.deepEqual((await req('POST',noSoilPath,{})).json(),nr);assert.equal(nativeCalls,13);
 grants.delete('READ_CROP_REVIEW');assert.equal((await req('GET',noSoilPath)).statusCode,403);grants.add('READ_CROP_REVIEW');
 assert.deepEqual((await req('GET',noSoilPath)).json(),nr);
 proof('P3P_NO_SOIL_DURABLE_A01_A07_REPLAY_AND_READ_AUTH_TEST_ONLY');
 // Retrieval-only completion must permit real supplemental context linking,
 // without claiming an assessment or invoking a native operation.
 const missingFollowPath=reviewPath+'/review-no-soil/followups';
 const noSoilIntent=(await req('GET',reviewPath+'/review-no-soil')).json().basis.intent;
 const noSoilSuccessor=await req('POST',reviewPath,{crop_codes:noSoilIntent.crop_codes,target_start_date:noSoilIntent.target_start_date,target_end_date:noSoilIntent.target_end_date,review_id:'review-no-soil-supplemented',documents:[{document_id:'supplement',revision:1,candidate_sha256:extra.candidate_sha256}]});
 assert.equal(noSoilSuccessor.statusCode,200,noSoilSuccessor.body);
 const evidenceLink={followup_id:'follow-no-soil',successor_review_id:'review-no-soil-supplemented'};
 const noSoilLinked=await req('POST',missingFollowPath,evidenceLink);
 assert.equal(noSoilLinked.statusCode,200,noSoilLinked.body);assert.equal(noSoilLinked.json().result.baseline_status,'NATIVE_RETRIEVAL_RECORDED_CONTEXT_REQUIRED');assert.deepEqual(noSoilLinked.json().result.baseline_assessment_refs,[]);assert.equal(noSoilLinked.json().result.scientific_qualification,'NOT_ESTABLISHED');assert.equal(noSoilLinked.json().result.action_authority,false);
 assert.equal((await req('POST',missingFollowPath,evidenceLink)).json().idempotent_replay,true);
 assert.equal((await req('GET',missingFollowPath)).json().followups.length,1);
 assert.deepEqual((await req('GET',noSoilPath)).json(),nr);assert.equal(nativeCalls,13);
 proof('P4_RETRIEVAL_ONLY_BASELINE_SUPPLEMENTAL_LINK_NO_ASSESSMENT_NO_NATIVE_WRITE_TEST_ONLY');
 // Separate browser path with completed A08 fixture baseline (never retrieval-only).
 const browserSuccessor=await exerciseManagerBrowserRecovery(app,f,nativePath,undefined,{baselineId:'review-1',successorId:'review-browser-successor',documentId:'browser-supplement',filename:'browser-supplement.csv',csv:csv.replace('6.4','6.8'),start:intent.target_start_date,end:intent.target_end_date,followupId:'follow-browser'});
 assert.ok(browserSuccessor);
 assert.deepEqual(browserSuccessor.baselineBefore,executed.json());
 assert.equal(nativeCalls,19);
 const browserRead=await req('GET',reviewPath+'/review-browser-successor');
 assert.deepEqual(browserRead.json().basis,browserSuccessor.saved.basis);
 assert.deepEqual((await req('GET',reviewPath+'/review-browser-successor/native-assessment')).json(),browserSuccessor.successor);
 const browserRows=await admin.query("SELECT result FROM geox_manager_v1.field_context_followup_p4_v1 WHERE tenant_id=$1 AND followup_id='follow-browser'",[t]);
 assert.equal(browserRows.rowCount,1);assert.deepEqual(browserRows.rows[0].result,browserSuccessor.link);
 assert.deepEqual((await req('POST',reviewPath+'/review-browser-successor/native-assessment',{})).json(),browserSuccessor.successor);assert.equal(nativeCalls,19);
 proof('T12_BROWSER_SUCCESSOR_POSTGRES_LINEAGE_AND_NO_DUPLICATE_ADR_WRITE_TEST_ONLY');



 // Bounded async uses the real HTTP route and PostgreSQL journal, not an in-memory reservation.
 authorityConfig.adrNativeReview!.boundedAsyncMaxExecutionMs=120000;
 const asyncBody={execution_mode:'BOUNDED_ASYNC',max_execution_ms:120000};
 const waitFor=async(path:string,pending:string)=>{
  for(let i=0;i<200;i++){const r=await req('GET',path);assert.equal(r.statusCode,200,r.body);if(r.json().status!==pending)return r.json();await new Promise(r=>setTimeout(r,25));}
  throw Error('async review did not reach terminal state');
 };
 for(const revoke of [false,true]){
  const review_id=revoke?'review-async-revoked':'review-async-complete';
  const path=reviewPath+'/'+review_id+'/native-assessment';
  const created=await req('POST',reviewPath,{...intent,review_id});assert.equal(created.statusCode,200,created.body);
  const offer=await req('GET',path);assert.equal(offer.statusCode,200,offer.body);assert.equal(offer.json().status,'NOT_REQUESTED');assert.equal(offer.json().bounded_async_max_execution_ms,120000);
  const beforeCalls=nativeCalls;
  let release!:()=>void;pauseNextNative=new Promise<void>(r=>{release=r;});
  try{
   const responses=await Promise.all([req('POST',path,asyncBody),req('POST',path,asyncBody)]);
   assert.ok(responses.some(r=>r.statusCode===202));
   for(const r of responses){assert.ok([200,202].includes(r.statusCode),r.body);assert.equal(r.json().status,'NATIVE_EXECUTION_ACCEPTED');assert.equal(r.json().attempt_id,responses[0].json().attempt_id);}
   for(let i=0;i<200&&nativeCalls===beforeCalls;i++)await new Promise(r=>setTimeout(r,25));
   assert.equal(nativeCalls,beforeCalls+1);
   const pending=await req('GET',path);assert.equal(pending.statusCode,200,pending.body);assert.equal(pending.json().status,'NATIVE_EXECUTION_ACCEPTED');assert.deepEqual(pending.json().assessment_refs,[]);assert.equal(pending.json().bounded_async_max_execution_ms,undefined);
   const saved=await admin.query("SELECT result FROM geox_manager_v1.field_native_assessment_p3p_v1 WHERE tenant_id=$1 AND review_id=$2 ORDER BY analysis_id",[t,review_id]);
   assert.equal(saved.rowCount,3);assert.equal(saved.rows[0].result.details.execution_mode,'BOUNDED_ASYNC');assert.equal(saved.rows[1].result.event,'WRITE_INTENT');assert.equal(saved.rows[2].result.event,'WRITE_PREPARED');
   assert.equal(saved.rows[0].result.details.execution_owner_id,saved.rows[1].result.details.execution_owner_id);
   assert.ok(!JSON.stringify(saved.rows).includes('fixture-native'));
   const duplicate=await req('POST',path,asyncBody);assert.equal(duplicate.statusCode,200,duplicate.body);assert.equal(duplicate.json().attempt_id,pending.json().attempt_id);
   assert.equal(nativeCalls,beforeCalls+1);
   if(revoke)grants.delete('REQUEST_CROP_REVIEW');
  }finally{release();}
  const terminal=await waitFor(path,'NATIVE_EXECUTION_ACCEPTED');
  assert.equal(terminal.status,revoke?'OUTCOME_RECONCILIATION_REQUIRED':'NATIVE_ASSESSMENTS_RECORDED');assert.equal(terminal.action_authority,false);
  assert.equal(terminal.receipts.length,revoke?1:5);assert.equal(terminal.assessment_refs.length,revoke?0:1);
  assert.equal(nativeCalls,beforeCalls+(revoke?1:5));
  const after=await admin.query("SELECT result FROM geox_manager_v1.field_native_assessment_p3p_v1 WHERE tenant_id=$1 AND review_id=$2 ORDER BY analysis_id",[t,review_id]);
  assert.equal(after.rows.at(-1)?.result.event,'FINISHED');
  const owner=after.rows[0].result.details.execution_owner_id;
  assert.ok(after.rows.every(row=>row.result.details.execution_owner_id===owner));
  assert.ok(!JSON.stringify(after.rows).includes('fixture-only-adr-secret'));
  grants.add('REQUEST_CROP_REVIEW');
  assert.deepEqual((await req('POST',path,asyncBody)).json(),terminal);
  assert.equal(nativeCalls,beforeCalls+(revoke?1:5));
 }
 proof('T13_ASYNC_POSTGRES_202_UNIQUE_CLAIM_INFLIGHT_RECEIPT_REVOCATION_NO_DUPLICATE_TEST_ONLY');
 const later=await req('PUT',base+'/'+f,{polygon_geojson:{type:'Polygon',coordinates:[[[0,0],[3,0],[3,3],[0,3],[0,0]]]},expected_updated_ts_ms:updated.json().updated_ts_ms});assert.equal(later.statusCode,200,later.body);
 const stale=await req('GET',soil);assert.equal(stale.statusCode,200,stale.body);assert.equal(stale.json().documents[0].current_context_eligible,false);
 assert.equal((await req('POST',soil+'/doc/confirm',confirm)).statusCode,409);
 assert.equal((await req('POST',reviewPath,{...intent,review_id:'new-after-boundary-change'})).statusCode,409);
 const oldReview=await req('GET',reviewPath+'/review-1');assert.equal(oldReview.statusCode,200,oldReview.body);assert.deepEqual(oldReview.json().basis,saved.basis);
 assert.equal(await reviewCount(),8);
 proof('P3_CHANGED_BOUNDARY_REJECTS_NEW_BASIS_PRESERVES_HISTORY');
 const oldNative=await req('GET',nativePath);assert.equal(oldNative.statusCode,200,oldNative.body);assert.deepEqual(oldNative.json(),executed.json());assert.equal(nativeCalls,25);
 const historicalFollow=await req('GET',followPath);assert.equal(historicalFollow.json().followups.length,2);assert.deepEqual(historicalFollow.json().followups.find((v:any)=>v.followup_id==='follow-1'),followRead.json().followups[0]);
 active=false;assert.equal((await req('GET',soil)).statusCode,403);assert.equal((await req('GET',followPath)).statusCode,403);
 assert.deepEqual(await cnt(),{fields:1,facts:9,revisions:3,confirmations:3});
 const audit=await admin.query("SELECT f.record_json, (SELECT count(*)::int FROM public.twin_fact_visibility_index_v1 v WHERE v.fact_id=f.fact_id) AS visibility FROM public.facts f WHERE f.record_json->'entity'->>'tenant_id'=$1",[t]);
 assert.equal(audit.rowCount,9);assert.ok(audit.rows.every(x=>x.visibility===1&&x.record_json.payload.credential_ref==='3'.repeat(64)&&!JSON.stringify(x).includes('fixture-native')));
 assert.equal(await nativeDigest(),before);
 proof('NATIVE_CAP07_VISIBILITY_AND_UNRELATED_DATA_PRESERVED');
 console.log('P6_NATIVE_P1_P2_HTTP=PASS');
 // R2: this existing isolated fixture exercises real PostgreSQL, not production
 // or a real OIDC session. The earlier native regression assertions remain unchanged.
 active=true;
 const r2Path=base+'/'+f;
 const r2Season='r2-pg-season';
 const ts=Date.now();
 await admin.query("INSERT INTO public.field_season_index_v1(tenant_id,field_id,season_id,name,crop,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,$4,$5,$6,$7,$7)",[t,f,r2Season,'TEST_ONLY R2 Season','wheat','ACTIVE',ts]);
 const r2Input={request_id:'r2-pg-create',name:'TEST_ONLY R2 Program',season_id:r2Season,crop_code:'wheat',goal_profile:{yield_priority:'high',quality_priority:'medium',residue_priority:'low',water_saving_priority:'high',cost_priority:'medium'},targets:{yield_kg_per_ha:6500,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:{max_cost_total:null,currency:'USD'}};
 const r2Count=async()=>Number((await admin.query("SELECT count(*) AS n FROM public.facts WHERE source IN ('manager/field-program/v1','manager/decision-time-basis/v1')")).rows[0].n);
 const r2Before=await r2Count();
 assert.equal((await req('POST',r2Path+'/programs',r2Input,'')).statusCode,401);
 assert.equal((await req('POST',r2Path+'/programs',r2Input)).statusCode,403);
 grants.add('READ_FIELD_PROGRAM');
 const r2List=await req('GET',r2Path+'/programs');assert.equal(r2List.statusCode,200,r2List.body);
 assert.ok(r2List.json().item.seasons.some((s:any)=>s.season_id===r2Season&&s.crop==='wheat'));
 assert.equal((await req('POST',r2Path+'/programs',r2Input)).statusCode,403);
 grants.add('WRITE_FIELD_PROGRAM');
 assert.equal((await req('POST',r2Path+'/programs',{...r2Input,crop_code:'corn'})).statusCode,409);
 assert.equal((await req('POST',r2Path+'/programs',{...r2Input,tenant_id:'foreign'})).statusCode,400);
 const r2Create=await req('POST',r2Path+'/programs',r2Input);assert.equal(r2Create.statusCode,200,r2Create.body);
 const r2Original=r2Create.json().item,r2ProgramPath=r2Path+'/programs/'+r2Original.payload.program_id;
 assert.equal(r2Original.payload.targets.seasonal_irrigation_mm,null);
 assert.equal(r2Original.payload.revision.edited_by,'p6_native_actor');
 assert.equal(r2Original.payload.revision.reason,undefined);
 assert.equal((await req('POST',r2Path+'/programs',r2Input)).statusCode,409);
 assert.equal((await req('POST',r2Path+'/decision-bases',{program_id:r2Original.payload.program_id,program_fact_id:r2Original.fact_id,request_id:'r2-pg-basis'})).statusCode,403);
 grants.add('CAPTURE_DECISION_BASIS');grants.add('READ_DECISION_BASIS');
 const r2Capture=await req('POST',r2Path+'/decision-bases',{program_id:r2Original.payload.program_id,program_fact_id:r2Original.fact_id,request_id:'r2-pg-basis'});
 assert.equal(r2Capture.statusCode,200,r2Capture.body);
 const r2Basis=r2Capture.json().item;
 assert.equal(r2Basis.basis.status,'PARTIAL');assert.equal(r2Basis.basis.action_authority,false);
 const workPath=r2ProgramPath+'/soil-work';
 const workIntent={request_id:'fop-pg-soil-work',expected_program_fact_id:r2Original.fact_id,basis_fact_id:r2Basis.fact_id,reason:'TEST_ONLY obtain current soil report',responsible_party:null};
 const workCount=async()=>Number((await admin.query("SELECT count(*) AS n FROM public.facts WHERE source='manager/field-program/soil-work/v1'")).rows[0].n);
 const workBefore=await workCount();
 assert.equal((await req('POST',workPath,workIntent,'')).statusCode,401);
 grants.delete('WRITE_FIELD_PROGRAM');assert.equal((await req('POST',workPath,workIntent)).statusCode,403);grants.add('WRITE_FIELD_PROGRAM');
 grants.delete('READ_DECISION_BASIS');assert.equal((await req('POST',workPath,workIntent)).statusCode,403);grants.add('READ_DECISION_BASIS');
 assert.equal((await req('POST',workPath,{...workIntent,executor_id:'fake'})).statusCode,400);
 const workRace=await Promise.all([req('POST',workPath,workIntent),req('POST',workPath,workIntent)]);
 assert.deepEqual(workRace.map(x=>x.statusCode),[200,200],workRace.map(x=>x.body).join('\n'));
 const workItems=workRace.map(x=>x.json().item);assert.equal(workItems[0].fact_id,workItems[1].fact_id);
 assert.deepEqual(workItems.map(x=>x.idempotent_replay).sort(),[false,true]);
 const savedWork=workItems[0];assert.equal(savedWork.draft.status,'DRAFT');assert.equal(savedWork.draft.persisted,true);assert.equal(savedWork.draft.action_authority,false);
 assert.equal(await workCount(),workBefore+1);
 const workList=await req('GET',workPath);assert.equal(workList.statusCode,200,workList.body);assert.equal(workList.json().item.length,1);
 assert.deepEqual(workList.json().item[0].draft,savedWork.draft);
 assert.equal((await req('POST',workPath,{...workIntent,reason:'changed intent'})).statusCode,409);


 // Upload and confirm an isolated report after the work draft, through the existing P2 route.
 grants.add('UPLOAD_SOIL_DOCUMENT');grants.add('CONFIRM_SOIL_DOCUMENT');grants.add('READ_SOIL_DOCUMENT');
 const feedbackPath=workPath+'/'+savedWork.fact_id+'/feedback';
 const newReportRes=await req('POST',soil,{...upload,document_id:'fop-report',original_name:'fop-report.csv',original_base64:Buffer.from(csv.replace('6.4','6.8')).toString('base64')});
 assert.equal(newReportRes.statusCode,200,newReportRes.body);const newReport=newReportRes.json();
 const newReportConfirm=await req('POST',soil+'/fop-report/confirm',{revision:1,candidate_sha256:newReport.candidate_sha256,confirm:true});
 assert.equal(newReportConfirm.statusCode,200,newReportConfirm.body);
 const pendingReportRes=await req('POST',soil,{...upload,document_id:'fop-pending',original_name:'pending.csv',original_base64:Buffer.from(csv.replace('6.4','6.9')).toString('base64')});
 assert.equal(pendingReportRes.statusCode,200,pendingReportRes.body);
 const {request_id,name,season_id,crop_code,...r2Editable}=r2Input;
 const revisionReason='TEST_ONLY: revise the target after reviewing the updated report';
 const r2Edit={...r2Editable,expected_fact_id:r2Original.fact_id,targets:{yield_kg_per_ha:7000,seasonal_irrigation_mm:0},revision_reason:`  ${revisionReason}  `};
 const beforeInvalidEdit=await r2Count();
 assert.equal((await req('PUT',r2ProgramPath,{...r2Edit,revision_reason:'   '})).statusCode,400);
 assert.equal(await r2Count(),beforeInvalidEdit);
 const r2Race=await Promise.all([req('PUT',r2ProgramPath,r2Edit),req('PUT',r2ProgramPath,r2Edit)]);
 assert.deepEqual(r2Race.map(x=>x.statusCode).sort(),[200,409],r2Race.map(x=>x.body).join('\n'));
 const r2Version=r2Race.find(x=>x.statusCode===200)!.json().item;
 assert.equal(r2Version.payload.revision.previous_fact_id,r2Original.fact_id);
 assert.equal(r2Version.payload.revision.reason,revisionReason);
 assert.equal(r2Version.payload.targets.seasonal_irrigation_mm,0);
 assert.deepEqual((await req('GET',r2ProgramPath+'/versions/'+r2Original.fact_id)).json().item,r2Original);
 assert.deepEqual((await req('GET',r2ProgramPath)).json().item,r2Version);
 const r2ReadRevised=await req('GET',r2ProgramPath+'/versions/'+r2Version.fact_id);
 assert.equal(r2ReadRevised.statusCode,200,r2ReadRevised.body);
 assert.deepEqual(r2ReadRevised.json().item,r2Version);
 proof('R2_NATIVE_PG_PLAN_REVISION_REASON_AND_OLD_VERSION_READBACK_TEST_ONLY');

 const workHistorical=await req('GET',workPath);assert.equal(workHistorical.statusCode,200,workHistorical.body);
 assert.deepEqual(workHistorical.json().item[0].draft,savedWork.draft);
 const workReplay=await req('POST',workPath,workIntent);assert.equal(workReplay.statusCode,200,workReplay.body);assert.equal(workReplay.json().item.idempotent_replay,true);
 assert.equal((await req('POST',workPath,{...workIntent,request_id:'new-stale-work'})).statusCode,409);
 wrongGroup=true;const foreignWork=await req('GET',workPath);assert.equal(foreignWork.statusCode,200,foreignWork.body);assert.deepEqual(foreignWork.json().item,[]);wrongGroup=false;
 grants.delete('READ_DECISION_BASIS');assert.equal((await req('GET',workPath)).statusCode,403);grants.add('READ_DECISION_BASIS');
 assert.equal(await workCount(),workBefore+1);
 proof('FOP_NATIVE_PG_SOIL_WORK_DRAFT_IDEMPOTENT_HISTORY_AND_SCOPE_TEST_ONLY');

 const captureInput={program_id:r2Original.payload.program_id,program_fact_id:r2Version.fact_id,request_id:'fop-pg-successor-basis',soil_report:{document_id:'fop-report',revision:1,candidate_sha256:newReport.candidate_sha256}};
 grants.delete('READ_SOIL_DOCUMENT');assert.equal((await req('POST',r2Path+'/decision-bases',captureInput)).statusCode,403);grants.add('READ_SOIL_DOCUMENT');
 assert.equal((await req('POST',r2Path+'/decision-bases',{...captureInput,soil_report:{...captureInput.soil_report,candidate_sha256:'0'.repeat(64)}})).statusCode,409);
 assert.equal((await req('POST',r2Path+'/decision-bases',{...captureInput,soil_report:{document_id:'fop-pending',revision:1,candidate_sha256:pendingReportRes.json().candidate_sha256}})).statusCode,409);
 const successorCapture=await req('POST',r2Path+'/decision-bases',captureInput);
 assert.equal(successorCapture.statusCode,200,successorCapture.body);const successorBasis=successorCapture.json().item;
 assert.equal(successorBasis.basis.manager_soil_report.confirmation_fact_id,newReportConfirm.json().confirmation_fact_id);
 assert.equal(successorBasis.basis.manager_soil_report.original_sha256,newReport.original_sha256);
 assert.equal(successorBasis.basis.manager_soil_report.authority_ceiling,'MANAGER_CONFIRMED_REPORT_ASSERTION_ONLY');
 assert.equal(successorBasis.basis.manager_soil_report.original_bytes,undefined);assert.equal(successorBasis.basis.manager_soil_report.candidates,undefined);
 assert.equal(successorBasis.basis.status,'PARTIAL');assert.equal(successorBasis.basis.action_authority,false);
 assert.deepEqual((await req('GET',r2Path+'/decision-bases/'+successorBasis.fact_id)).json().item,successorBasis);
 grants.delete('READ_SOIL_DOCUMENT');assert.equal((await req('GET',r2Path+'/decision-bases/'+successorBasis.fact_id)).statusCode,403);grants.add('READ_SOIL_DOCUMENT');
 const feedbackIntent={document_id:'fop-report',revision:1,candidate_sha256:newReport.candidate_sha256,successor_program_fact_id:r2Version.fact_id,successor_basis_fact_id:successorBasis.fact_id,decision:'REVISE',reason:'TEST_ONLY manager revised target after reviewing soil report'};
 assert.equal((await req('GET',feedbackPath)).json().item,null);
 grants.delete('READ_SOIL_DOCUMENT');assert.equal((await req('POST',feedbackPath,feedbackIntent)).statusCode,403);grants.add('READ_SOIL_DOCUMENT');
 assert.equal((await req('POST',feedbackPath,{...feedbackIntent,decision:'MAINTAIN'})).statusCode,409);
 assert.equal((await req('POST',feedbackPath,{...feedbackIntent,candidate_sha256:'0'.repeat(64)})).statusCode,409);
 assert.equal((await req('POST',feedbackPath,{...feedbackIntent,document_id:'fop-pending',candidate_sha256:pendingReportRes.json().candidate_sha256})).statusCode,409);
 assert.equal((await req('POST',feedbackPath,{...feedbackIntent,successor_basis_fact_id:r2Basis.fact_id})).statusCode,409);
 assert.equal((await req('POST',feedbackPath,{...feedbackIntent,document_id:'doc',candidate_sha256:doc.candidate_sha256})).statusCode,409);
 const plainSuccessor=await req('POST',r2Path+'/decision-bases',{program_id:r2Original.payload.program_id,program_fact_id:r2Version.fact_id,request_id:'fop-pg-successor-no-report'});
 assert.equal(plainSuccessor.statusCode,200,plainSuccessor.body);assert.equal(plainSuccessor.json().item.basis.manager_soil_report,undefined);
 const missingBinding=await req('POST',feedbackPath,{...feedbackIntent,successor_basis_fact_id:plainSuccessor.json().item.fact_id});
 assert.equal(missingBinding.statusCode,409,missingBinding.body);assert.equal(missingBinding.json().error,'WORK_FEEDBACK_REPORT_NOT_IN_SUCCESSOR_BASIS');
 const feedbackResult=await req('POST',feedbackPath,feedbackIntent);assert.equal(feedbackResult.statusCode,200,feedbackResult.body);
 const fb=feedbackResult.json().item;
 assert.equal(fb.feedback.report.confirmation_fact_id,newReportConfirm.json().confirmation_fact_id);
 assert.equal(fb.feedback.baseline_basis_fact_id,r2Basis.fact_id);assert.equal(fb.feedback.successor_basis_fact_id,successorBasis.fact_id);
 assert.equal(fb.feedback.sampling_execution,'NOT_ESTABLISHED');assert.equal(fb.feedback.scientific_consumption,'NOT_ESTABLISHED');assert.equal(fb.feedback.action_authority,false);
 const fbReplay=await req('POST',feedbackPath,feedbackIntent);assert.equal(fbReplay.statusCode,200,fbReplay.body);assert.equal(fbReplay.json().item.idempotent_replay,true);
 assert.equal((await req('POST',feedbackPath,{...feedbackIntent,reason:'changed'})).statusCode,409);
 const fbRead=await req('GET',feedbackPath);assert.equal(fbRead.statusCode,200,fbRead.body);assert.deepEqual(fbRead.json().item.feedback,fb.feedback);
 wrongGroup=true;assert.equal((await req('GET',feedbackPath)).statusCode,404);wrongGroup=false;
 grants.delete('READ_SOIL_DOCUMENT');assert.equal((await req('GET',feedbackPath)).statusCode,403);grants.add('READ_SOIL_DOCUMENT');
 assert.equal(Number((await admin.query("SELECT count(*) AS n FROM public.facts WHERE source='manager/field-program/soil-work-feedback/v1'")).rows[0].n),1);
 proof('FOP_NATIVE_PG_CONFIRMED_REPORT_AND_MANAGER_REVISION_FEEDBACK_TEST_ONLY');
 proof('FOP_NATIVE_PG_SUCCESSOR_BASIS_EXACT_CONFIRMED_REPORT_AND_REVOKED_READ_TEST_ONLY');
 const r2BasisPath=r2Path+'/decision-bases/'+r2Basis.fact_id;
 assert.deepEqual((await req('GET',r2BasisPath)).json().item,r2Basis);
 assert.equal((await req('POST',r2Path+'/decision-bases',{program_id:r2Original.payload.program_id,program_fact_id:r2Original.fact_id,request_id:'r2-pg-stale'})).statusCode,409);
 wrongGroup=true;assert.equal((await req('GET',r2ProgramPath)).statusCode,404);assert.equal((await req('GET',r2BasisPath)).statusCode,404);wrongGroup=false;
 grants.delete('READ_DECISION_BASIS');assert.equal((await req('GET',r2BasisPath)).statusCode,403);
 active=false;assert.equal((await req('GET',r2ProgramPath)).statusCode,403);
 const r2Rows=await admin.query("SELECT fact_id,record_json FROM public.facts WHERE fact_id=ANY($1::text[])",[[r2Original.fact_id,r2Version.fact_id,r2Basis.fact_id]]);
 assert.equal(r2Rows.rowCount,3);assert.equal(await r2Count(),r2Before+5);
 assert.ok(r2Rows.rows.every(x=>!JSON.stringify(x).includes('fixture-native')));
 proof('R2_NATIVE_PG_PROGRAM_VERSION_RACE_EXACT_HISTORY_PARTIAL_BASIS_AND_REVOKED_GRANT_TEST_ONLY');
 // W1: independent TEST_ONLY single-crop plan, no crop-review requirement.
 active=true;grants.add('READ_DECISION_BASIS');grants.add('CAPTURE_DECISION_BASIS');
 const single={...r2Input,request_id:'w1-single-corn',name:'TEST_ONLY 100 ha corn target',season_id:'w1-single-season',crop_code:'CORN',create_planned_season:true,planned_season_period:{start_date:'2028-04-01',end_date:'2028-10-01'},targets:{yield_kg_per_ha:10000,seasonal_irrigation_mm:null,planned_area_ha:100,yield_target_basis:{product_type:'GRAIN_MAIZE',moisture_pct:null,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'}},budget:null};
 grants.delete('READ_CROP_REVIEW');grants.delete('CREATE_PLANNED_SEASON');
 assert.equal((await req('POST',r2Path+'/programs',single)).statusCode,403);
 grants.add('CREATE_PLANNED_SEASON');
 assert.equal((await req('POST',r2Path+'/programs',{...single,planned_season_period:{start_date:'2028-02-30',end_date:'2028-10-01'}})).statusCode,400);
 assert.equal((await req('POST',r2Path+'/programs',{...single,crop_review_id:'forged'})).statusCode,403);
 await admin.query("UPDATE public.field_season_index_v1 SET status='COMPLETED' WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3",[t,f,r2Season]);
 const singleResponse=await req('POST',r2Path+'/programs',single);assert.equal(singleResponse.statusCode,200,singleResponse.body);
 const singlePlan=singleResponse.json().item,singlePath=r2Path+'/programs/'+singlePlan.payload.program_id;
 assert.equal(singlePlan.payload.status,'DRAFT');assert.equal(singlePlan.payload.crop_selection,undefined);assert.equal(singlePlan.payload.targets.planned_area_ha,100);assert.equal(singlePlan.payload.targets.yield_target_basis.moisture_pct,null);
 const seasonRead=await req('GET',r2Path+'/programs');assert.equal(seasonRead.statusCode,200,seasonRead.body);assert.ok(seasonRead.json().item.seasons.some((s:any)=>s.season_id===single.season_id&&s.crop==='CORN'&&s.status==='PLANNED'));
 assert.equal((await req('POST',r2Path+'/programs',single)).statusCode,409);
 assert.equal((await req('POST',r2Path+'/programs',{...single,request_id:'w1-overlap',season_id:'w1-overlap'})).statusCode,409);
 const singleBasisResponse=await req('POST',r2Path+'/decision-bases',{program_id:singlePlan.payload.program_id,program_fact_id:singlePlan.fact_id,request_id:'w1-single-basis'});
 assert.equal(singleBasisResponse.statusCode,200,singleBasisResponse.body);
 const sb=singleBasisResponse.json().item;const goal=sb.snapshot.assertions.find((x:any)=>x.kind==='CUSTOMER_GOAL');
 assert.deepEqual(goal.value,single.goal_profile);assert.equal(goal.value.targets,undefined);assert.equal(goal.value.declared_target_total_kg,undefined);
 const managerBasis=sb.basis.manager_program_snapshot;
 assert.equal(managerBasis.payload.targets.planned_area_ha,100);assert.equal(managerBasis.payload.targets.yield_kg_per_ha,10000);
 assert.equal(managerBasis.declared_target_total_kg,1000000);assert.equal(managerBasis.payload.targets.yield_target_basis.moisture_pct,null);
 assert.equal(sb.basis.status,'PARTIAL');assert.equal(sb.basis.action_authority,false);
 const singleEdit={goal_profile:single.goal_profile,targets:{...single.targets,yield_target_basis:{...single.targets.yield_target_basis,moisture_pct:15}},constraints:single.constraints,budget:null,expected_fact_id:singlePlan.fact_id};
 const editSingle=await req('PUT',singlePath,singleEdit);assert.equal(editSingle.statusCode,200,editSingle.body);
 assert.equal(editSingle.json().item.payload.targets.yield_target_basis.moisture_pct,15);
 assert.deepEqual((await req('GET',singlePath+'/versions/'+singlePlan.fact_id)).json().item,singlePlan);
 assert.deepEqual((await req('GET',r2Path+'/decision-bases/'+sb.fact_id)).json().item,sb);
 assert.equal((await req('PUT',singlePath,singleEdit)).statusCode,409);
 proof('FOP_W1_NATIVE_PG_SINGLE_CROP_PLANNED_SEASON_100HA_1000T_UNKNOWN_MOISTURE_TEST_ONLY');


 // Asset Line: existing native Sampling routes + P2 report + FOP successor report loader.
 // Both identities below are explicitly isolated fixtures, never a real Manager credential.
 active=true;grants.add('READ_SOIL_DOCUMENT');
 const samplingApp=Fastify({logger:false});
 const oldTokens=process.env.GEOX_TOKENS_JSON;
 const samplingActor='p6_native_actor',samplingToken='fixture-asset-native-read',collectorToken='fixture-asset-native-collector';
 const nativeScope={tenant_id:t,project_id:p,group_id:g,field_id:f};
 const records=[
  {token:samplingToken,token_id:'fixture-asset-read',actor_id:samplingActor,tenant_id:t,project_id:p,group_id:g,role:'operator',scopes:['fields.read'],allowed_field_ids:[f],revoked:false},
  {token:collectorToken,token_id:'fixture-asset-collector',actor_id:'fixture-collector',tenant_id:t,project_id:p,group_id:g,role:'operator',scopes:['telemetry.write','acceptance.evaluate'],allowed_field_ids:[f],revoked:false}
 ];
 const installTokens=()=>{process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens:records});};
 installTokens();
 try{
  registerSamplingV1Routes(samplingApp,runtime);
  const manager=createManagerAuthorizerV1(authorityConfig);
  // This harness-only route exercises the internal reader with two independent,
  // genuinely checked fixture identities. No production/customer route is added.
  samplingApp.post('/fixture-asset-link',async(request,reply)=>{
   const initial=requireAoActScopeV0(request,reply,'fields.read');if(!initial)return reply;
   let grant;
   try{grant=await manager.authorize('fixture-native',f,'READ_SOIL_DOCUMENT');}catch{return reply.code(403).send({error:'REPORT_AUTHORITY_DENIED'});}
   const c=await runtime.connect();
   try{
    await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    const b=request.body as {selection:Parameters<typeof readSamplingReportLinkFromPgV1>[4];refs:Parameters<typeof readSamplingReportLinkFromPgV1>[5]};
    const result=await readSamplingReportLinkFromPgV1(c,manager,grant,()=>requireAoActScopeV0(request,reply,'fields.read'),b.selection,b.refs);
    await c.query('COMMIT');return reply.send(result);
   }catch(e){await c.query('ROLLBACK');if(reply.sent)return reply;return reply.code(409).send({error:e instanceof Error?e.message:'ASSET_LINK_FAILED'});}
   finally{c.release();}
  });
  await samplingApp.ready();
  const sreq=(url:string,payload:unknown,token=collectorToken)=>samplingApp.inject({method:'POST',url,headers:{authorization:'Bearer '+token},payload:payload as any});
  const planRes=await sreq('/api/v1/sampling/plan',{...nativeScope,reason:'MANUAL_REQUEST',sample_type:'SOIL',required_points:1,required_depth_cm:10,evidence_refs:[{kind:'fact_id',ref_id:savedWork.fact_id}]});
  assert.equal(planRes.statusCode,200,planRes.body);const plan=planRes.json();
  const collected=Date.now(),sample='asset-native-fixture-s1';
  const receiptRes=await sreq('/api/v1/sampling/receipt',{...nativeScope,plan_id:plan.plan_id,plan_fact_id:plan.fact_id,sample_id:sample,collected_at_ts:collected,collector_actor_id:'fixture-collector',sample_type:'SOIL',depth_cm:10,location_ref:'TEST_ONLY_fixture_point',barcode:'TEST_ONLY_fixture_barcode',chain_of_custody_status:'RECORDED',evidence_refs:[{kind:'fact_id',ref_id:plan.fact_id}]});
  assert.equal(receiptRes.statusCode,200,receiptRes.body);const receipt=receiptRes.json();
  const assetCsv=csv.replace('s1,2026-01-01',sample+','+new Date(collected).toISOString().slice(0,10));
  const up=await req('POST',soil,{...upload,document_id:'asset-native-report',original_name:'asset-native-report.csv',original_base64:Buffer.from(assetCsv).toString('base64')});
  assert.equal(up.statusCode,200,up.body);const doc=up.json();
  const cn=await req('POST',soil+'/asset-native-report/confirm',{revision:1,candidate_sha256:doc.candidate_sha256,confirm:true});
  assert.equal(cn.statusCode,200,cn.body);
  const labRes=await sreq('/api/v1/sampling/lab-result',{sample_id:sample,receipt_fact_id:receipt.fact_id,imported_at_ts:Date.now(),lab_name:'TEST_ONLY fixture laboratory',metrics:{ph_water:6.4},units:{ph_water:'pH'},evidence_refs:[{kind:'fact_id',ref_id:doc.upload_fact_id}],quality_status:'PASS'});
  assert.equal(labRes.statusCode,200,labRes.body);const lab=labRes.json();
  const accRes=await sreq('/api/v1/sampling/acceptance/evaluate',{plan_id:plan.plan_id,plan_fact_id:plan.fact_id,sample_id:sample,receipt_fact_id:receipt.fact_id,import_id:lab.import_id,lab_fact_id:lab.fact_id});
  assert.equal(accRes.statusCode,200,accRes.body);const acc=accRes.json();assert.equal(acc.verdict,'PASS');
  const selection={document_id:'asset-native-report',revision:1,candidate_sha256:doc.candidate_sha256};
  const refs=[{sample_id:sample,plan_fact_id:plan.fact_id,receipt_fact_id:receipt.fact_id,lab_fact_id:lab.fact_id,acceptance_fact_id:acc.fact_id}];
  const linkInput={selection,refs};
  const link=()=>sreq('/fixture-asset-link',linkInput,samplingToken);
  const badLabRes=await sreq('/api/v1/sampling/lab-result',{sample_id:sample,receipt_fact_id:receipt.fact_id,imported_at_ts:Date.now(),lab_name:'TEST_ONLY rejected laboratory result',metrics:{ph_water:6.4},units:{ph_water:'pH'},evidence_refs:[{kind:'fact_id',ref_id:doc.upload_fact_id}],quality_status:'INVALID'});
  assert.equal(badLabRes.statusCode,200,badLabRes.body);const badLab=badLabRes.json();
  const badAccRes=await sreq('/api/v1/sampling/acceptance/evaluate',{plan_id:plan.plan_id,plan_fact_id:plan.fact_id,sample_id:sample,receipt_fact_id:receipt.fact_id,import_id:badLab.import_id,lab_fact_id:badLab.fact_id});
  assert.equal(badAccRes.statusCode,200,badAccRes.body);const badAcc=badAccRes.json();assert.equal(badAcc.verdict,'FAIL');
  const badLink=await sreq('/fixture-asset-link',{selection,refs:[{...refs[0],lab_fact_id:badLab.fact_id,acceptance_fact_id:badAcc.fact_id}]},samplingToken);
  assert.equal(badLink.statusCode,409,badLink.body);assert.equal(badLink.json().error,'SAMPLING_LINK_QUALITY');
  const beforeLink=(await admin.query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n;
  const linked=await link();assert.equal(linked.statusCode,200,linked.body);const association=linked.json();
  assert.equal(association.status,'EXACT_SAMPLING_REPORT_ASSOCIATION');
  assert.equal(association.upload_fact_id,doc.upload_fact_id);assert.equal(association.confirmation_fact_id,cn.json().confirmation_fact_id);
  assert.equal(association.links[0].acceptance_fact_id,acc.fact_id);
  assert.equal(association.scientific_qualification,'NOT_ESTABLISHED');assert.equal(association.action_authority,false);
  assert.deepEqual((await link()).json(),association);
  assert.equal((await sreq('/fixture-asset-link',{selection,refs:[]},samplingToken)).statusCode,409);
  assert.equal((await sreq('/fixture-asset-link',{selection,refs:[{...refs[0],lab_fact_id:'missing-fixture-fact'}]},samplingToken)).statusCode,409);
  assert.equal((await sreq('/fixture-asset-link',linkInput,collectorToken)).statusCode,403);
  grants.delete('READ_SOIL_DOCUMENT');assert.equal((await link()).statusCode,403);grants.add('READ_SOIL_DOCUMENT');
  records[0].allowed_field_ids=['foreign-field'];installTokens();assert.equal((await link()).statusCode,409);
  records[0].allowed_field_ids=[f];records[0].group_id='foreign';installTokens();assert.equal((await link()).statusCode,409);
  records[0].group_id=g;records[0].actor_id='foreign-actor';installTokens();assert.equal((await link()).statusCode,409);
  records[0].actor_id=samplingActor;records[0].revoked=true;installTokens();assert.equal((await link()).statusCode,403);
  assert.equal((await admin.query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n,beforeLink);
  proof('ASSET_NATIVE_PG_SAMPLING_REPORT_EXACT_ASSOCIATION_AND_DUAL_READ_AUTH_TEST_ONLY');
 }finally{await samplingApp.close();if(oldTokens===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=oldTokens;}



 // W1/W2: separate synthetic field, no change to any existing field or real customer.
 active=true;allowCreate=true;
 const w2Path=base+'/'+assetW2Field,w2Soil='/api/v1/fields/'+assetW2Field+'/soil-documents';
 const w2Created=await req('POST',base,{field_id:assetW2Field,name:'TEST_ONLY independent corn acidity scenario',area_ha:null});
 assert.equal(w2Created.statusCode,200,w2Created.body);assert.equal(w2Created.json().field_access_grant_issued,false);
 grants.add('READ_FIELD_GEOMETRY');
 assert.equal((await req('GET',w2Path+'/geometry')).statusCode,403);
 assetW2Enabled=true;grants.add('UPDATE_FIELD');grants.add('UPLOAD_SOIL_DOCUMENT');grants.add('CONFIRM_SOIL_DOCUMENT');grants.add('READ_SOIL_DOCUMENT');
 const emptyW2=await req('GET',w2Path+'/geometry');assert.equal(emptyW2.statusCode,200,emptyW2.body);
 const w2Geo={type:'Polygon',coordinates:[[[-75.5,39],[-75.4895,39],[-75.4895,39.0105],[-75.5,39.0105],[-75.5,39]]]};
 const setW2=await req('PUT',w2Path,{polygon_geojson:w2Geo,expected_updated_ts_ms:emptyW2.json().field_updated_ts_ms});
 assert.equal(setW2.statusCode,200,setW2.body);
 const w2Boundary=await req('GET',w2Path+'/geometry');assert.equal(w2Boundary.statusCode,200,w2Boundary.body);
 const w2Area=w2Boundary.json().derived_boundary_area;
 assert.equal(w2Area.semantics,'BOUNDARY_DERIVED_ESTIMATE_ONLY');assert.ok(w2Area.area_ha>100);
 const registered=(await runtime.query("SELECT area_ha FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4",[t,p,g,assetW2Field])).rows[0];
 assert.equal(registered.area_ha,null);
 console.log('ASSET_W1_AREA_INPUT_TEST_ONLY '+JSON.stringify({field_id:assetW2Field,boundary:w2Area,registered_area_ha:null,confirmed_arable_area_ha:null,planned_area_ha:100,planned_area_source:'DECLARED_SCENARIO_NOT_PERSISTED_PROGRAM'}));
 const w2Id='asset-w2-corn-ph-correction';
 const w2Csv=(ph:number)=>'sample_id,sampled_on,latitude_deg,longitude_deg,depth_top_cm,depth_bottom_cm,analyte,value,unit,method\nasset-w2-s1,2026-01-01,39.005,-75.495,0,20,ph_water,'+ph+',pH,water_1_1\n';
 const uploadW2=async(ph:number,previous:any)=>{
  const original_base64=Buffer.from(w2Csv(ph)).toString('base64');
  const response=await req('POST',w2Soil,{document_id:w2Id,original_name:'test-only-corn-ph.csv',source_label:'TEST_ONLY synthetic correction; not measured soil or field improvement',original_base64,previous_original_sha256:previous?.original_sha256??null,previous_revision:previous?.revision??0});
  assert.equal(response.statusCode,200,response.body);const d=response.json();
  const confirmation=await req('POST',w2Soil+'/'+w2Id+'/confirm',{revision:d.revision,candidate_sha256:d.candidate_sha256,confirm:true});assert.equal(confirmation.statusCode,200,confirmation.body);
  return {...d,confirmation_fact_id:confirmation.json().confirmation_fact_id,original_base64};
 };
 const w2ProgramResponse=await req('POST',w2Path+'/programs',{...single,request_id:'w2-single-corn',season_id:'w2-isolated-season'});
 assert.equal(w2ProgramResponse.statusCode,200,w2ProgramResponse.body);const w2Program=w2ProgramResponse.json().item;
 const w2ProgramPath=w2Path+'/programs/'+w2Program.payload.program_id;
 {
  const path=w2ProgramPath+'/versions/'+w2Program.fact_id+'/sowing-note';
  const note={field_id:assetW2Field,program_id:w2Program.payload.program_id,program_fact_id:w2Program.fact_id,season_id:w2Program.payload.season_id,phase:'SOWING',reason:'批次未核',next_step:'核对标签和可用库存'};
  const empty=await req('GET',path);assert.equal(empty.statusCode,200,empty.body);assert.equal(empty.json().item,null);
  for(const method of ['GET','POST'] as const){
   const body=method==='POST'?note:undefined;
   assert.equal((await req(method,path.replace(assetW2Field,'ungranted-field'),body)).statusCode,403);
   sowingGrantExpired=true;
   try{assert.equal((await req(method,path,body)).statusCode,403);}finally{sowingGrantExpired=false;}
  }
  for(const patch of [{field_id:f},{season_id:'other'},{program_id:'other'},{program_fact_id:'other'},{phase:'OTHER'},{reason:' '},{next_step:''}]){
   assert.equal((await req('POST',path,{...note,...patch})).statusCode,400);
  }
  for(let i=0;i<2;i++){
   const saved=await req('POST',path,note);assert.equal(saved.statusCode,200,saved.body);
   const read=await req('GET',path);assert.equal(read.statusCode,200,read.body);assert.deepEqual(read.json().item,note);
  }
  assert.equal((await req('POST',path,{...note,reason:'changed'})).statusCode,409);
  assert.equal((await req('GET',w2ProgramPath)).json().item.fact_id,w2Program.fact_id);
  console.log('SOWING_NOTE_PG_READBACK_SCOPE_EXPIRY_PASS');
 }
 const captureW2=async(version:any,request_id:string,report?:any)=>{
  const x=await req('POST',w2Path+'/decision-bases',{program_id:w2Program.payload.program_id,program_fact_id:version.fact_id,request_id,...(report?{soil_report:{document_id:w2Id,revision:report.revision,candidate_sha256:report.candidate_sha256}}:{})});
  assert.equal(x.statusCode,200,x.body);return x.json().item;
 };
 const draftW2=async(version:any,basis:any,request_id:string,reason:string)=>{
  const x=await req('POST',w2ProgramPath+'/soil-work',{request_id,expected_program_fact_id:version.fact_id,basis_fact_id:basis.fact_id,reason,responsible_party:null});
  assert.equal(x.statusCode,200,x.body);return x.json().item;
 };
 const w2Baseline=await captureW2(w2Program,'w2-base');
 const w2FirstWork=await draftW2(w2Program,w2Baseline,'w2-report-need','TEST_ONLY obtain current pH report');
 const low=await uploadW2(5.2,null);
 const w2Manager=createManagerAuthorizerV1(authorityConfig);
 const loadW2=async(d:typeof low,current:boolean)=>{
  const grant=await w2Manager.authorize('fixture-native',assetW2Field,'READ_SOIL_DOCUMENT');
  const c=await runtime.connect();
  try{await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
   const loaded=await loadManagerConfirmedSoilReportV1(c,grant,{document_id:w2Id,revision:d.revision,candidate_sha256:d.candidate_sha256},current);
   w2Manager.assertCurrent(grant,assetW2Field,'READ_SOIL_DOCUMENT');await c.query('COMMIT');return loaded;
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 };
 const w2Scope={tenant_id:t,project_id:p,group_id:g,field_id:assetW2Field};
 const w2Target={test_only:true,evidence_mode:'ISOLATED_FIXTURE',region:'US-DE',soil_class:'MINERAL',crop_code:'CORN',product_type:'GRAIN_MAIZE',scope:w2Scope};
 const evaluate=(report:Awaited<ReturnType<typeof loadW2>>)=>evaluatePreseasonSoilAcidityV1({target:w2Target,report_scope:w2Scope,expected_report:report.metadata,report});
 const lo=await loadW2(low,true),lowDiagnosis=evaluate(lo);
 assert.equal(lowDiagnosis.status,'REFERENCE_EVALUATED');assert.equal(lowDiagnosis.assessments[0].diagnosis,'LOW_PH_RISK');assert.equal(lowDiagnosis.candidate_work.length,1);
 assert.equal(lowDiagnosis.report_ref.confirmation_fact_id,low.confirmation_fact_id);
 const editW2=async(version:any,targets:any,variety_code?:string|null)=>{
  const x=await req('PUT',w2ProgramPath,{goal_profile:version.payload.goal_profile,targets,constraints:version.payload.constraints,budget:version.payload.budget,expected_fact_id:version.fact_id,...(variety_code===undefined?{}:{variety_code})});
  assert.equal(x.statusCode,200,x.body);return x.json().item;
 };
 // Variety-only revision: unchanged targets/constraints must not classify as MAINTAIN.
 const w2LowVersion=await editW2(w2Program,w2Program.payload.targets,'TEST_ONLY_DECLARED_VARIETY_A');
 for(const method of ['GET','POST'] as const)assert.equal((await req(method,w2ProgramPath+'/versions/'+w2Program.fact_id+'/sowing-note',method==='POST'?{}:undefined)).statusCode,409);
 assert.equal(w2LowVersion.payload.variety_code,'TEST_ONLY_DECLARED_VARIETY_A');assert.deepEqual(w2LowVersion.payload.targets,w2Program.payload.targets);assert.deepEqual(w2LowVersion.payload.constraints,w2Program.payload.constraints);
 const w2LowBasis=await captureW2(w2LowVersion,'w2-low-basis',low);
 assert.deepEqual(w2LowBasis.basis.manager_soil_diagnosis.result,lowDiagnosis);
 assert.equal(w2LowBasis.basis.manager_soil_diagnosis.report_sha256,w2LowBasis.basis.manager_soil_report_sha256);
 const feedbackW2=async(work:any,version:any,basis:any,report:any,decision:'REVISE'|'MAINTAIN',reason:string)=>{
  const path=w2ProgramPath+'/soil-work/'+work.fact_id+'/feedback';
  const x=await req('POST',path,{document_id:w2Id,revision:report.revision,candidate_sha256:report.candidate_sha256,successor_program_fact_id:version.fact_id,successor_basis_fact_id:basis.fact_id,decision,reason});
  assert.equal(x.statusCode,200,x.body);return {path,item:x.json().item};
 };
 const varietyOnlyWrong=await req('POST',w2ProgramPath+'/soil-work/'+w2FirstWork.fact_id+'/feedback',{document_id:w2Id,revision:low.revision,candidate_sha256:low.candidate_sha256,successor_program_fact_id:w2LowVersion.fact_id,successor_basis_fact_id:w2LowBasis.fact_id,decision:'MAINTAIN',reason:'TEST_ONLY incorrect unchanged plan'});
 assert.equal(varietyOnlyWrong.statusCode,409,varietyOnlyWrong.body);assert.equal(varietyOnlyWrong.json().error,'WORK_FEEDBACK_DECISION_MISMATCH');
 const w2LowFeedback=await feedbackW2(w2FirstWork,w2LowVersion,w2LowBasis,low,'REVISE','TEST_ONLY manager changed declared variety; this is not a scientific variety recommendation');
 assert.equal(w2LowFeedback.item.feedback.decision_fields_version,'DECLARED_PROGRAM_INPUTS_WITH_VARIETY_V1');
 assert.equal(w2LowFeedback.item.feedback.soil_diagnosis.result_sha256,lowDiagnosis.result_sha256);
 assert.equal(w2LowFeedback.item.feedback.soil_diagnosis.candidate_work.length,1);
 assert.equal(w2LowFeedback.item.feedback.scientific_consumption,'TEST_ONLY_REFERENCE_EVALUATED');
 const lowO5Read=await req('GET',w2ProgramPath+'?view=production-plan&fact_id='+w2LowVersion.fact_id);
 assert.equal(lowO5Read.statusCode,200,lowO5Read.body);
 const lowO5=lowO5Read.json().item.production_plan,lowMeasure=lowO5.phases[0].measures.find((m:any)=>m.code==='SOIL_LAB_FOLLOWUP');
 assert.equal(lowMeasure.status,'SCIENTIFIC_REFERENCE_CANDIDATE_ONLY');assert.equal(lowMeasure.action_authority,false);assert.equal(lowMeasure.scientific_window,null);
 assert.equal(lowMeasure.sample_id,lowDiagnosis.candidate_work[0].sample_id);assert.equal(lowMeasure.reference_result_sha256,w2LowBasis.basis.manager_soil_diagnosis.result_sha256);
 assert.ok(lowMeasure.source_fact_ids.includes(low.confirmation_fact_id));assert.deepEqual(lowMeasure.resource_need.requested_tests,['BUFFER_PH_OR_LIME_REQUIREMENT']);
 assert.equal(lowO5.works.find((x:any)=>x.fact_id===w2FirstWork.fact_id).feedback.decision,'REVISE');
 const w2Window={start_date:'2027-02-01',end_date:'2027-02-05'};
 const w2DeclaredIntent={request_id:'w2-check-correction',expected_program_fact_id:w2LowVersion.fact_id,basis_fact_id:w2LowBasis.fact_id,reason:'TEST_ONLY review corrected report following low pH reference candidate',responsible_party:null,declared_work_window:w2Window,declared_resource_need:'TEST_ONLY request laboratory quotation',reference_candidate:lowMeasure.reference_candidate};
 const w2WorkResponse=await req('POST',w2ProgramPath+'/soil-work',w2DeclaredIntent);assert.equal(w2WorkResponse.statusCode,200,w2WorkResponse.body);
 const w2SecondWork=w2WorkResponse.json().item;
 assert.deepEqual(w2SecondWork.draft.reference_candidate,lowMeasure.reference_candidate);
 assert.deepEqual(w2SecondWork.draft.reference_candidate_binding.requested_tests,['BUFFER_PH_OR_LIME_REQUIREMENT']);
 assert.equal(w2SecondWork.draft.reference_candidate_binding.action_authority,false);
 const linkedO5=await req('GET',w2ProgramPath+'?view=production-plan&fact_id='+w2LowVersion.fact_id);
 assert.equal(linkedO5.statusCode,200,linkedO5.body);
 assert.deepEqual(linkedO5.json().item.production_plan.phases[0].measures.find((m:any)=>m.code==='SOIL_LAB_FOLLOWUP').linked_work_fact_ids,[w2SecondWork.fact_id]);
 assert.equal((await req('POST',w2ProgramPath+'/soil-work',{...w2DeclaredIntent,request_id:'w2-forged-candidate',reference_candidate:{...lowMeasure.reference_candidate,sample_id:'forged'}})).statusCode,409);
 assert.equal((await req('POST',w2ProgramPath+'/soil-work',{...w2DeclaredIntent,request_id:'w2-injected-candidate',reference_candidate:{...lowMeasure.reference_candidate,requested_tests:['forged']}})).statusCode,400);
 assert.deepEqual(w2SecondWork.draft.declared_work_window,w2Window);assert.equal(w2SecondWork.draft.declared_resource_need,w2DeclaredIntent.declared_resource_need);
 assert.equal(w2SecondWork.draft.work_window_semantics,'MANAGER_DECLARED_NOT_SCIENTIFIC_WINDOW');assert.equal(w2SecondWork.draft.resource_need_semantics,'DECLARED_NOT_RESERVED_OR_CONFIRMED');
 assert.equal(w2SecondWork.draft.action_authority,false);assert.equal(w2SecondWork.draft.status,'DRAFT');
 const w2Replay=await req('POST',w2ProgramPath+'/soil-work',w2DeclaredIntent);assert.equal(w2Replay.statusCode,200,w2Replay.body);assert.equal(w2Replay.json().item.idempotent_replay,true);
 assert.equal((await req('POST',w2ProgramPath+'/soil-work',{...w2DeclaredIntent,declared_resource_need:'different need'})).statusCode,409);
 assert.equal((await req('POST',w2ProgramPath+'/soil-work',{...w2DeclaredIntent,declared_work_window:{start_date:'2027-02-30',end_date:'2027-03-01'}})).statusCode,400);

 const corrected=await uploadW2(6.2,low);
 // New work cannot consume a corrected-away report; the old idempotent receipt remains readable.
 assert.equal((await req('POST',w2ProgramPath+'/soil-work',{...w2DeclaredIntent,request_id:'w2-stale-candidate'})).statusCode,409);
 const oldCandidateReplay=await req('POST',w2ProgramPath+'/soil-work',w2DeclaredIntent);
 assert.equal(oldCandidateReplay.statusCode,200,oldCandidateReplay.body);assert.equal(oldCandidateReplay.json().item.idempotent_replay,true);
 assert.deepEqual(oldCandidateReplay.json().item.draft,w2SecondWork.draft);
 assert.equal(low.revision,1);assert.equal(corrected.revision,2);assert.equal(corrected.previous_original_sha256,low.original_sha256);
 assert.notEqual(low.original_sha256,corrected.original_sha256);assert.notEqual(low.candidate_sha256,corrected.candidate_sha256);assert.equal(low.boundary_sha256,corrected.boundary_sha256);
 const hi=await loadW2(corrected,true),highDiagnosis=evaluate(hi);
 assert.equal(highDiagnosis.status,'REFERENCE_EVALUATED');assert.equal(highDiagnosis.assessments[0].diagnosis,'AT_OR_ABOVE_TARGET_PH');assert.equal(highDiagnosis.candidate_work.length,0);
 assert.equal(highDiagnosis.report_ref.confirmation_fact_id,corrected.confirmation_fact_id);
 assert.notEqual(lowDiagnosis.result_sha256,highDiagnosis.result_sha256);
 const w2HighVersion=await editW2(w2LowVersion,w2LowVersion.payload.targets);
 assert.equal(w2HighVersion.payload.variety_code,w2LowVersion.payload.variety_code);
 const w2HighBasis=await captureW2(w2HighVersion,'w2-high-basis',corrected);
 assert.deepEqual(w2HighBasis.basis.manager_soil_diagnosis.result,highDiagnosis);
 assert.equal(w2HighBasis.basis.manager_soil_diagnosis.result.candidate_work.length,0);
 const w2HighFeedback=await feedbackW2(w2SecondWork,w2HighVersion,w2HighBasis,corrected,'MAINTAIN','TEST_ONLY corrected report does not trigger this reference candidate; maintain plan');
 assert.equal(w2HighFeedback.item.feedback.soil_diagnosis.result_sha256,highDiagnosis.result_sha256);
 assert.equal(w2HighFeedback.item.feedback.soil_diagnosis.candidate_work.length,0);
 for(const [version,basis,feedback] of [[w2LowVersion,w2LowBasis,w2LowFeedback],[w2HighVersion,w2HighBasis,w2HighFeedback]] as const){
  const readBasis=await req('GET',w2Path+'/decision-bases/'+basis.fact_id);assert.equal(readBasis.statusCode,200,readBasis.body);assert.deepEqual(readBasis.json().item,basis);
  const readFeedback=await req('GET',feedback.path);assert.equal(readFeedback.statusCode,200,readFeedback.body);assert.deepEqual(readFeedback.json().item.feedback,feedback.item.feedback);
  assert.deepEqual((await req('GET',w2ProgramPath+'/versions/'+version.fact_id)).json().item,version);
 }
 grants.delete('READ_SOIL_DOCUMENT');
 assert.equal((await req('GET',w2Path+'/decision-bases/'+w2LowBasis.fact_id)).statusCode,403);
 assert.equal((await req('GET',w2HighFeedback.path)).statusCode,403);
 grants.add('READ_SOIL_DOCUMENT');
 proof('FOP_W2_NATIVE_PG_ACTUAL_ADR_RESULT_SUCCESSOR_BASIS_FEEDBACK_AND_HISTORY_TEST_ONLY');
 const w2WorkRead=await req('GET',w2ProgramPath+'/soil-work');assert.equal(w2WorkRead.statusCode,200,w2WorkRead.body);
 const w2Items=w2WorkRead.json().item;
 assert.deepEqual(w2Items.find((x:any)=>x.fact_id===w2SecondWork.fact_id).draft,w2SecondWork.draft);
 assert.deepEqual(w2Items.find((x:any)=>x.fact_id===w2FirstWork.fact_id).draft,w2FirstWork.draft);
 assert.equal(Object.hasOwn(w2FirstWork.draft,'declared_work_window'),false);
 proof('FOP_NATIVE_PG_DECLARED_WORK_WINDOW_RESOURCE_NEED_LEGACY_FEEDBACK_TEST_ONLY');
 proof('FOP_NATIVE_PG_VARIETY_ONLY_REVISE_MAINTAIN_REJECTED_AND_HISTORY_TEST_ONLY');
 assert.deepEqual(evaluate(await loadW2(low,false)),lowDiagnosis);
 assert.equal(evaluatePreseasonSoilAcidityV1({target:{...w2Target,scope:{...w2Scope,field_id:'wrong-field'}},report_scope:w2Scope,expected_report:hi.metadata,report:hi}).status,'NOT_EVALUATED');
 assert.equal(evaluatePreseasonSoilAcidityV1({target:w2Target,report_scope:w2Scope,expected_report:lo.metadata,report:hi}).status,'NOT_EVALUATED');
 assert.equal(highDiagnosis.action_authority,false);assert.equal(highDiagnosis.lime_rate,null);assert.equal(highDiagnosis.yield_prediction,null);
 console.log('PRODUCT_W2_ADR_PG_DIAGNOSES_TEST_ONLY '+JSON.stringify({low:lowDiagnosis,corrected:highDiagnosis}));
 proof('PRODUCT_W2_ADR_EXACT_PG_REPORT_RECOMPUTE_AND_HISTORY_TEST_ONLY');
 assert.equal(lo.original_bytes.toString('base64'),low.original_base64);assert.equal(hi.original_bytes.toString('base64'),corrected.original_base64);
 assert.equal(lo.metadata.confirmation_fact_id,low.confirmation_fact_id);assert.equal(hi.metadata.confirmation_fact_id,corrected.confirmation_fact_id);
 assert.equal(lo.candidates[0].value,5.2);assert.equal(hi.candidates[0].value,6.2);
 assert.deepEqual({...lo.candidates[0],value:6.2},hi.candidates[0]);
 await assert.rejects(loadW2(low,true),/WORK_REPORT_BASIS_CHANGED/);
 grants.delete('READ_SOIL_DOCUMENT');await assert.rejects(loadW2(corrected,true));grants.add('READ_SOIL_DOCUMENT');
 for(const [d,loaded] of [[low,lo],[corrected,hi]] as const){
  const readOriginal=await req('GET',w2Soil+'/'+w2Id+'/'+d.revision+'/original');assert.equal(readOriginal.statusCode,200,readOriginal.body);assert.equal(readOriginal.json().original_base64,d.original_base64);
  console.log('ASSET_W2_EXACT_P2_REPORT_TEST_ONLY '+JSON.stringify({scope:{tenant_id:t,project_id:p,group_id:g,field_id:assetW2Field},...loaded.metadata,candidates:loaded.candidates,source_label:d.source_label,original_base64:d.original_base64,previous_original_sha256:d.previous_original_sha256}));
 }
 proof('ASSET_W2_NATIVE_PG_CORRECTED_PH_REPORT_EXACT_HISTORY_AND_READ_AUTH_TEST_ONLY');
 // W3: purely declared supply, not a water-ledger observation or an ET/irrigation calculation.
 const supplyInput={flow_m3_per_h:200,operating_hours_per_day:10,covered_area_ha:100,source_label:'TEST_ONLY declared scenario; no measured pump capacity or water right'};
 const supply=calculateDeclaredWaterSupplyV1(supplyInput);
 assert.equal(supply.volume_m3_per_day,2000);assert.equal(supply.equivalent_depth_mm_per_day,2);
 assert.equal(supply.water_demand_mm_per_day,null);assert.equal(supply.actual_et_mm_per_day,null);assert.equal(supply.execution_authority,false);
 assert.equal(calculateDeclaredWaterSupplyV1({...supplyInput,flow_m3_per_h:null}).volume_m3_per_day,null);
 assert.equal(calculateDeclaredWaterSupplyV1({...supplyInput,covered_area_ha:null}).equivalent_depth_mm_per_day,null);
 assert.equal(calculateDeclaredWaterSupplyV1({...supplyInput,operating_hours_per_day:0}).equivalent_depth_mm_per_day,0);
 assert.throws(()=>calculateDeclaredWaterSupplyV1({...supplyInput,operating_hours_per_day:25}),/INPUT_INVALID/);
 assert.throws(()=>calculateDeclaredWaterSupplyV1({...supplyInput,covered_area_ha:0}),/INPUT_INVALID/);
 console.log('ASSET_W3_DECLARED_WATER_SUPPLY_TEST_ONLY '+JSON.stringify(supply));
 proof('ASSET_W3_DECLARED_SUPPLY_ARITHMETIC_AND_UNKNOWN_SEMANTICS_TEST_ONLY');


 // Restore the original #3346 byte-frozen vendor sample in the existing test lane.
 // This is not a live connection or a customer-authorized field assignment.
 const deereBytes=readAssetSample(new URL('../../../fixtures/external_operations/john_deere/single_product_rx_v1.json',import.meta.url));
 const deereBefore=(await runtime.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n;
 const deere=replayDeereSandboxSampleV1(deereBytes);
 assert.equal(deere.authority_state,'SOURCE_EVIDENCE_ONLY');
 assert.equal(deere.provider.provider_id,'JOHN_DEERE_OPERATIONS_CENTER');
 assert.equal(deere.provider.environment,'SANDBOX');
 assert.equal(deere.external_identity.external_operation_id,'fa05d132-67f2-4587-aa84-e91bc981edc5');
 assert.equal(deere.external_identity.canonical_field_id,null);
 assert.equal(deere.provenance.source_fact_id,null);
 assert.equal(deere.provenance.retrieved_at,null);
 assert.equal(deere.provenance.available_to_runtime_at,null);
 assert.equal(deere.measurements.length,2);
 const deereTarget=deere.measurements.find(x=>x.role==='TARGET')!;
 const deereResult=deere.measurements.find(x=>x.role==='RESULT')!;
 assert.equal(deereTarget.quantities.find(x=>x.quantity_kind==='TOTAL_MATERIAL')?.value,582.7427610445322);
 assert.equal(deereResult.quantities.find(x=>x.quantity_kind==='TOTAL_MATERIAL')?.value,590.9000000000001);
 assert.equal(deereResult.quantities.find(x=>x.quantity_kind==='APPLIED_AREA')?.unit,'ha');
 assert.ok(Object.values(deere.semantic_boundaries).every(x=>x===false));
 assert.throws(()=>replayDeereSandboxSampleV1(Buffer.concat([deereBytes,Buffer.from(' ')])),/HASH_MISMATCH/);
 assert.equal((await runtime.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n,deereBefore);
 console.log('ASSET_DEERE_SANDBOX_SOURCE_REPLAY_TEST_ONLY '+JSON.stringify(deere));
 proof('ASSET_DEERE_EXACT_SOURCE_REPLAY_NO_AUTHORITY_PROMOTION_TEST_ONLY');


 // Explicit TEST_ONLY resource permission; the seeded rows are not customer assets.
 active=true;wrongGroup=false;assetW2Enabled=true;grants.add('READ_FIELD_GEOMETRY');grants.delete('READ_FIELD_RESOURCES');
 const resources=base+'/'+f+'/resources',otherResources=base+'/'+assetW2Field+'/resources';
 assert.equal((await req('GET',resources,undefined,'')).statusCode,401);
 assert.equal((await req('GET',resources)).statusCode,403); // geometry does not grant devices
 grants.add('READ_FIELD_RESOURCES');
 const boundAt=Date.now()-1000;
 const dev='asset-resource-device',uncap='asset-resource-no-capability',otherDev='asset-resource-other-field';
 for(const [tenantId,deviceId,label,fieldId] of [[t,dev,'TEST_ONLY sprayer',f],[t,uncap,'TEST_ONLY unverified device',f],[t,otherDev,'TEST_ONLY other field',assetW2Field],['asset-resource-other-tenant',dev,'TEST_ONLY foreign tenant',f]]){
  await admin.query('INSERT INTO public.device_index_v1(tenant_id,device_id,display_name,created_ts_ms,last_credential_id,last_credential_status) VALUES($1,$2,$3,$4,$5,$6)',[tenantId,deviceId,label,boundAt,'SECRET_NOT_RETURNED_FIXTURE','ACTIVE']);
  await admin.query('INSERT INTO public.device_binding_index_v1(tenant_id,device_id,field_id,bound_ts_ms) VALUES($1,$2,$3,$4)',[tenantId,deviceId,fieldId,boundAt]);
 }
 await admin.query('INSERT INTO public.device_capability(tenant_id,device_id,capabilities,updated_ts_ms) VALUES($1,$2,$3::jsonb,$4)',[t,dev,JSON.stringify(['SPRAY']),boundAt]);
 const resourceSnapshot=async()=> (await admin.query("SELECT jsonb_build_object('facts',(SELECT count(*) FROM public.facts),'devices',(SELECT jsonb_agg(to_jsonb(d) ORDER BY tenant_id,device_id) FROM public.device_index_v1 d),'bindings',(SELECT jsonb_agg(to_jsonb(b) ORDER BY tenant_id,device_id,field_id) FROM public.device_binding_index_v1 b),'capabilities',(SELECT jsonb_agg(to_jsonb(c) ORDER BY tenant_id,device_id) FROM public.device_capability c)) AS snap")).rows[0].snap;
 const beforeResources=await resourceSnapshot();
 const gotResources=await req('GET',resources);assert.equal(gotResources.statusCode,200,gotResources.body);
 const resourceBody=gotResources.json();
 assert.deepEqual(resourceBody,{ok:true,field_id:f,devices:[{device_id:dev,display_name:'TEST_ONLY sprayer',device_mode:null,bound_ts_ms:boundAt,capabilities:['SPRAY'],capability_updated_ts_ms:boundAt,source:'CURRENT_DEVICE_BINDING_PROJECTION',availability:null,installation:null},{device_id:uncap,display_name:'TEST_ONLY unverified device',device_mode:null,bound_ts_ms:boundAt,capabilities:null,capability_updated_ts_ms:null,source:'CURRENT_DEVICE_BINDING_PROJECTION',availability:null,installation:null}],personnel:null,water_resources:null,action_authority:false});
 assert.equal(gotResources.headers['cache-control'],'no-store');
 assert.ok(!gotResources.body.includes('SECRET_NOT_RETURNED_FIXTURE'));
 assert.deepEqual((await req('GET',resources)).json(),resourceBody);
 assert.equal((await req('GET',resources+'?tenant_id=other')).statusCode,400);
 assert.equal((await req('GET',resources+'?device_id='+otherDev)).statusCode,400);
 assert.deepEqual((await req('GET',otherResources)).json().devices.map((x:any)=>x.device_id),[otherDev]);
 assetW2Enabled=false;assert.equal((await req('GET',otherResources)).statusCode,403);assetW2Enabled=true;
 wrongGroup=true;assert.equal((await req('GET',resources)).statusCode,404);wrongGroup=false;
 active=false;assert.equal((await req('GET',resources)).statusCode,403);active=true;
 grants.delete('READ_FIELD_RESOURCES');assert.equal((await req('GET',resources)).statusCode,403);grants.add('READ_FIELD_RESOURCES');
 assert.deepEqual(await resourceSnapshot(),beforeResources);
 // Native schema permits multiple bindings by tenant/device/field, so ambiguity must fail closed.
 let duplicateInserted=false;
 try{await admin.query('INSERT INTO public.device_binding_index_v1(tenant_id,device_id,field_id,bound_ts_ms) VALUES($1,$2,$3,$4)',[t,dev,assetW2Field,boundAt]);duplicateInserted=true;}catch(e){assert.equal((e as {code?:string}).code,'23505');}
 if(duplicateInserted){assert.equal((await req('GET',resources)).statusCode,503);assert.equal((await req('GET',otherResources)).statusCode,503);await admin.query('DELETE FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 AND field_id=$3',[t,dev,assetW2Field]);}
 await admin.query('DELETE FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 AND field_id=$3',[t,otherDev,assetW2Field]);
 const emptyResources=await req('GET',otherResources);assert.equal(emptyResources.statusCode,200,emptyResources.body);assert.deepEqual(emptyResources.json().devices,[]);
 console.log('ASSET_MANAGER_FIELD_RESOURCES_TEST_ONLY '+JSON.stringify(resourceBody));
 proof('ASSET_MANAGER_NATIVE_PG_FIELD_DEVICE_RESOURCES_EXACT_SCOPE_REVOKE_READ_ONLY_TEST_ONLY');

 // Isolated historical declaration only; not a real harvested field or execution receipt.
 const hs='historical-2024-fixture',historyPath=base+'/'+f+'/historical-production/'+hs;
 await admin.query("INSERT INTO public.field_season_index_v1(tenant_id,field_id,season_id,name,crop,start_date,end_date,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,'TEST_ONLY historical season','CORN','2024-04-01','2024-10-31','CLOSED',$4,$4)",[t,f,hs,Date.now()]);
 const hRecord={crop_code:'CORN',variety_code:null,product_label:'TEST_ONLY grain maize',planting_date:'2024-04-15',harvest_date:'2024-10-10',planted_area_ha:2,harvested_area_ha:1.8,harvested_mass:12,mass_unit:'t',moisture_pct:null,source_kind:'RETAINED_ORIGINAL',source_ref:'TEST_ONLY historical fixture',source_date:'2024-10-11',original_name:'fixture.txt',original_base64:Buffer.from('TEST_ONLY synthetic historical declaration').toString('base64')};
 const hInput={request_id:'historical-request-1',expected_fact_id:null,correction_reason:null,record:hRecord};
 assert.equal((await req('GET',historyPath,undefined,'')).statusCode,401);
 assert.equal((await req('GET',historyPath)).statusCode,403);
 grants.add('WRITE_HISTORICAL_PRODUCTION');
 assert.equal((await req('POST',historyPath,hInput)).statusCode,403);
 grants.add('READ_HISTORICAL_PRODUCTION');
 assert.equal((await req('GET',historyPath)).json().item.current,null);
 assert.equal((await req('POST',historyPath,{...hInput,record:{...hRecord,harvested_area_ha:3}})).statusCode,400);
 assert.equal((await req('POST',historyPath,{...hInput,record:{...hRecord,harvest_date:'2025-01-01'}})).statusCode,400);
 assert.equal((await req('POST',base+'/'+assetW2Field+'/historical-production/'+hs,hInput)).statusCode,403);
 assert.equal((await req('GET',base+'/'+f+'/historical-production/not-selected')).statusCode,403);
 const h1=await req('POST',historyPath,hInput);assert.equal(h1.statusCode,200,h1.body);const hf=h1.json().item.fact_id;
 assert.equal((await req('POST',historyPath,hInput)).json().item.idempotent_replay,true);
 assert.equal((await req('POST',historyPath,{...hInput,record:{...hRecord,harvested_mass:13}})).statusCode,409);
 const h2Input={request_id:'historical-request-2',expected_fact_id:hf,correction_reason:'TEST_ONLY corrected transcribed weight',record:{...hRecord,harvested_mass:11.5,moisture_pct:15}};
 const h2=await req('POST',historyPath,h2Input);assert.equal(h2.statusCode,200,h2.body);
 assert.equal((await req('POST',historyPath,{...h2Input,request_id:'historical-stale'})).statusCode,409);
 const hr=await req('GET',historyPath);assert.equal(hr.statusCode,200,hr.body);
 assert.equal(hr.json().item.versions.length,2);assert.equal(hr.json().item.versions[0].record.harvested_mass,12);assert.equal(hr.json().item.versions[0].record.moisture_pct,null);
 assert.equal(hr.json().item.current.record.harvested_mass,11.5);assert.equal(hr.json().item.current.record.moisture_pct,15);assert.equal(hr.json().item.current.previous_fact_id,hf);
 assert.equal(hr.json().item.current.original_sha256,hr.json().item.versions[0].original_sha256);
 const originalSummary=hr.json().item.versions[0].harvest_summary,correctedSummary=hr.json().item.current.harvest_summary;
 assert.equal(originalSummary.yield_t_per_harvested_ha,12/1.8);assert.equal(originalSummary.moisture_pct,null);
 assert.equal(correctedSummary.yield_t_per_harvested_ha,11.5/1.8);assert.equal(correctedSummary.moisture_pct,15);
 for(const summary of [originalSummary,correctedSummary]){
  assert.equal(summary.product_label,hRecord.product_label);assert.equal(summary.status,'CALCULATED_AS_RECORDED');
  assert.equal(summary.semantics,'MANAGER_DECLARED_AS_RECORDED_NOT_MOISTURE_NORMALIZED');assert.equal(summary.target_comparability,'NOT_ESTABLISHED');
 }
 const {summarizeHistoricalHarvestV1}=await import('../src/domain/program/manager_historical_production_v1.js');
 const summaryBase={product_label:'TEST_ONLY grain maize',moisture_pct:null,harvested_area_ha:2,harvested_mass:12000,mass_unit:'kg' as const};
 assert.equal(summarizeHistoricalHarvestV1(summaryBase).yield_t_per_harvested_ha,6);
 assert.equal(summarizeHistoricalHarvestV1({...summaryBase,harvested_mass:0}).yield_t_per_harvested_ha,0);
 assert.equal(summarizeHistoricalHarvestV1({...summaryBase,harvested_area_ha:0}).reason,'HARVESTED_AREA_NOT_POSITIVE');
 assert.equal(summarizeHistoricalHarvestV1({...summaryBase,harvested_area_ha:null}).yield_t_per_harvested_ha,null);
 assert.equal(summarizeHistoricalHarvestV1({...summaryBase,harvested_mass:null,mass_unit:null}).reason,'HARVEST_MASS_UNKNOWN');
 assert.equal(summarizeHistoricalHarvestV1({...summaryBase,harvested_area_ha:Number.MIN_VALUE}).reason,'YIELD_NOT_FINITE');
 proof('FOP_NATIVE_PG_HISTORICAL_HARVEST_AS_RECORDED_YIELD_TEST_ONLY');
 assert.equal(hr.json().item.execution_authority,false);assert.equal(hr.json().action_authority,false);
 // Existing exact Program GET, opt-in O5 view; no writes or source rights promotion.
 const currentSingle=(await req('GET',singlePath)).json().item;
 const o5historyPath=singlePath+'?view=production-plan&fact_id='+currentSingle.fact_id+'&history_season_id='+hs;
 const o5history=await req('GET',o5historyPath);assert.equal(o5history.statusCode,200,o5history.body);
 const o5h=o5history.json().item.production_plan;assert.equal(o5h.sources.historical.fact_id,h2.json().item.fact_id);assert.equal(o5h.sources.historical.harvested_mass,11.5);assert.equal(o5h.sources.historical.moisture_pct,15);
 assert.equal(o5h.sources.historical.original_base64,undefined);assert.equal(o5h.sources.historical.target_comparability,'NOT_ESTABLISHED');
 assert.equal(o5h.phases.find((x:any)=>x.phase==='PREPARATION').measures.find((x:any)=>x.code==='REVIEW_HISTORICAL_PRODUCTION').status,'RECORDED_DECLARATION');
 assert.equal((await req('GET',singlePath+'?view=production-plan&fact_id='+singlePlan.fact_id)).statusCode,409);
 historicalEnabled=false;const noHistory=await req('GET',o5historyPath);assert.equal(noHistory.statusCode,200,noHistory.body);assert.equal(noHistory.json().item.production_plan.sources.historical,null);assert.equal(noHistory.json().item.production_plan.sources.history_status,'NOT_AUTHORIZED');historicalEnabled=true;
 {
 const cmd={program_id:currentSingle.payload.program_id,program_fact_id:currentSingle.fact_id,request_id:'o5-historical-production-basis',production_evidence:{seasonal_fact_id:null,historical:[{season_id:hs,fact_id:h2.json().item.fact_id}]}};
 grants.add('READ_PRODUCTION_INPUTS');
 const deniedPrior=await req('POST',r2Path+'/decision-bases',{...cmd,request_id:'o5-prior-stale',production_evidence:{...cmd.production_evidence,historical:[{season_id:hs,fact_id:hf}]}});
 assert.equal(deniedPrior.statusCode,409,deniedPrior.body);
 const captured=await req('POST',r2Path+'/decision-bases',cmd);assert.equal(captured.statusCode,200,captured.body);
 const retained=captured.json().item,projection=retained.basis.manager_production_evidence.result;
 assert.ok(Date.parse(projection.decision_cutoff)<=Date.parse(retained.basis.decision_time));
 assert.equal(projection.historical_records[0].fact_id,h2.json().item.fact_id);assert.equal(projection.historical_records[0].harvested_mass,11.5);
 assert.equal(projection.historical_records[0].original_base64,undefined);assert.equal(projection.action_authority,false);
 historicalEnabled=false;assert.equal((await req('GET',r2Path+'/decision-bases/'+retained.fact_id)).statusCode,403);historicalEnabled=true;
 const restoredHistoricalBasis=await req('GET',r2Path+'/decision-bases/'+retained.fact_id);
 assert.equal(restoredHistoricalBasis.statusCode,200,restoredHistoricalBasis.body);
 assert.deepEqual(restoredHistoricalBasis.json().item,retained);
 grants.delete('READ_PRODUCTION_INPUTS');
 }
 const historicCount=async()=>Number((await admin.query("SELECT count(*) FROM public.facts WHERE source='manager/historical-production/v1'")).rows[0].count);
 assert.equal(await historicCount(),2);
 historicalEnabled=false;assert.equal((await req('GET',historyPath)).statusCode,403);assert.equal((await req('POST',historyPath,h2Input)).statusCode,403);historicalEnabled=true;
 grants.delete('READ_HISTORICAL_PRODUCTION');assert.equal((await req('GET',historyPath)).statusCode,403);assert.equal((await req('POST',historyPath,h2Input)).statusCode,403);
 assert.equal(await historicCount(),2);
 proof('FOP_NATIVE_PG_HISTORICAL_PRODUCTION_DECLARATION_CORRECTION_REPLAY_SCOPE_TEST_ONLY');


 // Asset P0: real PG under existing isolated identity, not a real customer declaration.
 active=true;wrongGroup=false;assetW2Enabled=true;
 const inputs=w2Path+'/seasons/w2-isolated-season/production-inputs';
 grants.delete('READ_PRODUCTION_INPUTS');grants.delete('WRITE_PRODUCTION_INPUTS');
 assert.equal((await req('GET',inputs)).statusCode,403);
 grants.add('READ_PRODUCTION_INPUTS');
 const firstInputs=await req('GET',inputs);assert.equal(firstInputs.statusCode,200,firstInputs.body);
 const emptyInputs=firstInputs.json().item;assert.equal(emptyInputs.current,null);
 const prov={source_kind:'MANAGER_DECLARATION',source_ref:'TEST_ONLY fixture declaration',source_date:'2026-01-01'};
 const labelBytes=Buffer.from('TEST_ONLY synthetic maize seed label; not a real supplier product');
 const intake={request_id:'asset-inputs-first',expected_fact_id:null,correction_reason:null,arable:{area_ha:99,boundary_sha256:emptyInputs.boundary.sha256,provenance:prov},seed:{crop_code:'CORN',variety_name:'TEST_ONLY cultivar',supplier:'TEST_ONLY supplier',lot_code:'fixture-lot',label_version:'fixture-v1',maturity_system:null,maturity_value:null,provenance:{...prov,source_kind:'RETAINED_ORIGINAL'},original:{name:'fixture-label.txt',media_type:'text/plain',base64:labelBytes.toString('base64')}},water:{facility_ref:null,water_source:'TEST_ONLY declared supply',flow_m3_per_h:200,operating_hours_per_day:10,covered_area_ha:100,valid_from:'2028-04-01',valid_until:'2028-10-01',provenance:prov}};
 assert.equal((await req('POST',inputs,intake)).statusCode,403);
 grants.add('WRITE_PRODUCTION_INPUTS');
 const createdInputs=await req('POST',inputs,intake);assert.equal(createdInputs.statusCode,200,createdInputs.body);
 const inputId=createdInputs.json().item.fact_id;
 assert.deepEqual((await req('POST',inputs,intake)).json().item,{fact_id:inputId,idempotent_replay:true});
 const changedInputs={...intake,request_id:'asset-inputs-correct',expected_fact_id:inputId,correction_reason:'TEST_ONLY corrected declaration',arable:{...intake.arable,area_ha:98},water:{...intake.water,flow_m3_per_h:150}};
 const savedInputs=await req('POST',inputs,changedInputs);assert.equal(savedInputs.statusCode,200,savedInputs.body);
 const stored=await req('GET',inputs);assert.equal(stored.statusCode,200,stored.body);const item=stored.json().item;
 assert.equal(item.versions.length,2);assert.equal(item.versions[0].fact_id,inputId);
 assert.equal(item.current.intent.arable.area_ha,98);assert.equal(item.versions[0].intent.arable.area_ha,99);
 assert.equal(item.current.intent.seed.original.base64,labelBytes.toString('base64'));assert.match(item.current.original_sha256,/^[a-f0-9]{64}$/);
 assert.equal(item.water_supply.volume_m3_per_day,1500);assert.equal(item.water_supply.equivalent_depth_mm_per_day,1.5);
 assert.equal(item.arable_boundary_current,true);assert.equal(item.arable_exceeds_boundary_estimate,false);assert.equal(item.action_authority,false);
 assert.equal((await req('POST',inputs,{...changedInputs,request_id:'asset-stale'})).statusCode,409);
 assert.equal((await req('POST',inputs,{...changedInputs,request_id:'asset-bad',expected_fact_id:item.current.fact_id,water:{...intake.water,operating_hours_per_day:25}})).statusCode,400);
 assert.equal((await req('GET',inputs.replace('w2-isolated-season','missing-season'))).statusCode,404);
 wrongGroup=true;assert.equal((await req('GET',inputs)).statusCode,404);wrongGroup=false;
 grants.delete('READ_PRODUCTION_INPUTS');assert.equal((await req('GET',inputs)).statusCode,403);grants.add('READ_PRODUCTION_INPUTS');
 grants.delete('WRITE_PRODUCTION_INPUTS');assert.equal((await req('POST',inputs,changedInputs)).statusCode,403);
 assert.equal((await admin.query("SELECT count(*)::int AS n FROM public.facts WHERE source='manager/production-inputs/v1'")).rows[0].n,2);
 console.log('ASSET_P0_PRODUCTION_INPUTS_TEST_ONLY '+JSON.stringify({versions:item.versions.map((x:any)=>({fact_id:x.fact_id,previous_fact_id:x.previous_fact_id,original_sha256:x.original_sha256})),arable:item.current.intent.arable.area_ha,water:item.water_supply.volume_m3_per_day}));
 proof('ASSET_P0_NATIVE_PG_SEASON_INPUTS_SAVE_CORRECT_READ_SCOPE_TEST_ONLY');

 { // Keep all new fixture locals scoped independently of earlier acceptance lanes.
 // Long-lived declaration before a production season exists; reuse original native field and facts.
 archiveEnabled=true;allowCreate=true;const archivePath=base+'/'+archiveField+'/asset-archive';
 const registered=await req('POST',base,{field_id:archiveField,name:'TEST_ONLY long-lived archive',area_ha:null});assert.equal(registered.statusCode,200,registered.body);allowCreate=false;
 const noSeason=async()=>Number((await admin.query('SELECT count(*) FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2',[t,archiveField])).rows[0].count);
 assert.equal(await noSeason(),0);
 // V1.1 S3: passive work on the already authorized fixture field, without a season.
 const workPath=base+'/'+archiveField+'/work-records';
 const firstWork={work_id:'inspection-1',request_id:'inspection-plan',expected_fact_id:null,correction_reason:null,title:'TEST_ONLY field inspection',kind:'INSPECTION',status:'PLANNED',planned_on:'2026-01-02',actual_on:null,responsible_label:'fixture manager',result:null};
 assert.equal((await req('GET',workPath,undefined,'')).statusCode,401);
 assert.equal((await req('GET',workPath)).statusCode,403);
 grants.add('WRITE_FIELD_WORK_RECORD');assert.equal((await req('POST',workPath,firstWork)).statusCode,403);
 grants.add('READ_FIELD_WORK_RECORD');assert.deepEqual((await req('GET',workPath)).json().item.current,[]);
 const wp=await req('POST',workPath,firstWork);assert.equal(wp.statusCode,200,wp.body);const workFact=wp.json().item.fact_id;
 assert.equal((await req('POST',workPath,firstWork)).json().item.idempotent_replay,true);
 assert.equal((await req('POST',workPath,{...firstWork,title:'different'})).statusCode,409);
 assert.equal((await req('POST',workPath,{...firstWork,request_id:'forbidden',dispatch:true})).statusCode,400);
 const completedWork={...firstWork,request_id:'inspection-result',expected_fact_id:workFact,correction_reason:'actual inspection recorded',status:'COMPLETED',actual_on:'2026-01-02',result:'TEST_ONLY manager declared observation'};
 const wc=await req('POST',workPath,completedWork);assert.equal(wc.statusCode,200,wc.body);
 const wr=await req('GET',workPath);assert.equal(wr.statusCode,200,wr.body);assert.equal(wr.json().item.current[0].intent.status,'COMPLETED');assert.equal(wr.json().item.versions.length,2);assert.equal(wr.json().item.action_authority,false);
 assert.equal((await req('POST',workPath,{...completedWork,request_id:'stale'})).statusCode,409);
 wrongGroup=true;assert.equal((await req('GET',workPath)).statusCode,404);wrongGroup=false;
 grants.delete('WRITE_FIELD_WORK_RECORD');assert.equal((await req('POST',workPath,completedWork)).statusCode,403);
 grants.delete('READ_FIELD_WORK_RECORD');assert.equal((await req('GET',workPath)).statusCode,403);
 assert.equal(await noSeason(),0);
 proof('V11_PASSIVE_FIELD_WORK_WITHOUT_SEASON_EXACT_SCOPE_REPLAY_REVISION_REVOKE_TEST_ONLY');
 const archiveDoc={provenance:{...prov,source_kind:'RETAINED_ORIGINAL'},original:{name:'synthetic-lease.txt',media_type:'text/plain',base64:Buffer.from('TEST_ONLY synthetic document, not a legal permit').toString('base64')}};
 const longInput={request_id:'archive-first',expected_fact_id:null,correction_reason:null,land_use:{use_kind:'LEASED',reference:'synthetic lease',valid_from:'2026-01-01',valid_until:null,document:archiveDoc},boundary_survey:null,arable:null,water_facilities:[{facility_ref:'fixture-facility',water_source:'TEST_ONLY well declaration',flow_m3_per_h:200,permit_ref:null,reported_quota_m3:null,quota_period_start:null,quota_period_end:null,valid_from:null,valid_until:null,document:{provenance:prov,original:null}}]};
 assert.equal((await req('GET',archivePath,undefined,'')).statusCode,401);
 assert.equal((await req('GET',archivePath)).statusCode,403);
 grants.add('WRITE_FIELD_ASSET_ARCHIVE');assert.equal((await req('POST',archivePath,longInput)).statusCode,403);
 grants.add('READ_FIELD_ASSET_ARCHIVE');assert.equal((await req('GET',archivePath)).json().item.current,null);
 const ar1=await req('POST',archivePath,longInput);assert.equal(ar1.statusCode,200,ar1.body);const archiveId=ar1.json().item.fact_id;
 assert.deepEqual((await req('POST',archivePath,longInput)).json().item,{fact_id:archiveId,idempotent_replay:true});
 const longCorrection={...longInput,request_id:'archive-correct',expected_fact_id:archiveId,correction_reason:'TEST_ONLY corrected declared pump capacity',water_facilities:[{...longInput.water_facilities[0],flow_m3_per_h:150}]};
 const ar2=await req('POST',archivePath,longCorrection);assert.equal(ar2.statusCode,200,ar2.body);
 const rr=await req('GET',archivePath);assert.equal(rr.statusCode,200,rr.body);
 const ar=rr.json().item;assert.equal(ar.versions.length,2);assert.equal(ar.current.intent.water_facilities[0].flow_m3_per_h,150);assert.equal(ar.versions[0].intent.water_facilities[0].flow_m3_per_h,200);
 assert.equal(ar.current.original_hashes.land_use,ar.versions[0].original_hashes.land_use);assert.equal(ar.versions[0].intent.land_use.document.original.base64,undefined);assert.equal(ar.versions[0].intent.land_use.document.original.sha256,ar.current.original_hashes.land_use);assert.equal(ar.current.intent.land_use.document.original.base64,archiveDoc.original.base64);
 assert.equal(ar.legal_entitlement,'NOT_VERIFIED');assert.equal(ar.shared_allocation,'NOT_ESTABLISHED');assert.equal(ar.action_authority,false);
 assert.equal(await noSeason(),0);assert.equal((await req('POST',archivePath,{...longCorrection,request_id:'archive-stale'})).statusCode,409);
 wrongGroup=true;assert.equal((await req('GET',archivePath)).statusCode,404);wrongGroup=false;
 archiveEnabled=false;assert.equal((await req('GET',archivePath)).statusCode,403);archiveEnabled=true;
 // Existing season can reference only a current archive of the same field and separately authorized reader.
 grants.add('WRITE_PRODUCTION_INPUTS');grants.add('READ_PRODUCTION_INPUTS');
 const refCandidate={...changedInputs,request_id:'archive-cross-field-ref',expected_fact_id:item.current.fact_id,long_term_archive_fact_id:ar.current.fact_id};
 assert.equal((await req('POST',inputs,refCandidate)).statusCode,409);
 const otherArchive=base+'/'+assetW2Field+'/asset-archive';
 const other1=await req('POST',otherArchive,{...longInput,request_id:'archive-w2-ref'});assert.equal(other1.statusCode,200,other1.body);
 const validRef={...refCandidate,request_id:'archive-valid-ref',long_term_archive_fact_id:other1.json().item.fact_id};
 grants.delete('READ_FIELD_ASSET_ARCHIVE');assert.equal((await req('POST',inputs,validRef)).statusCode,403);
 grants.add('READ_FIELD_ASSET_ARCHIVE');const linked=await req('POST',inputs,validRef);assert.equal(linked.statusCode,200,linked.body);
 assert.equal((await req('GET',inputs)).json().item.current.intent.long_term_archive_fact_id,validRef.long_term_archive_fact_id);
 const o5Current=(await req('GET',w2ProgramPath)).json().item;
 const o5path=w2ProgramPath+'?view=production-plan&fact_id='+o5Current.fact_id;
 const o5Before=(await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n;
 const o5r=await req('GET',o5path);assert.equal(o5r.statusCode,200,o5r.body);const o5=o5r.json().item.production_plan;
 assert.equal(o5.program_fact_id,o5Current.fact_id);assert.equal(o5.sources.seasonal_fact_id,linked.json().item.fact_id);
 assert.equal(o5.land.declared_arable.area_ha,98);assert.equal(o5.seed.variety_name,'TEST_ONLY cultivar');assert.equal(o5.seed.original,undefined);
 assert.equal(o5.water.declared_supply.volume_m3_per_day,1500);assert.equal(o5.water.actual_available,null);
 assert.equal(o5.sources.archive.fact_id,validRef.long_term_archive_fact_id);assert.equal(o5.sources.archive.water_facilities[0].flow_m3_per_h,200);
 assert.equal(o5.sources.science.basis_fact_id,w2HighBasis.fact_id);
 const priorWork=o5.works.find((x:any)=>x.fact_id===w2SecondWork.fact_id);assert.deepEqual(priorWork.window,w2Window);assert.equal(priorWork.status,'PREVIOUS_VERSION_DRAFT');
 assert.equal(priorWork.effective_status,'MANAGER_FEEDBACK_RECORDED');assert.equal(priorWork.feedback.decision,'MAINTAIN');assert.equal(priorWork.feedback.successor_program_fact_id,o5Current.fact_id);assert.equal(priorWork.feedback.successor_basis_fact_id,w2HighBasis.fact_id);assert.equal(priorWork.feedback.sampling_execution,'NOT_ESTABLISHED');
 assert.ok(o5.phases[0].measures.some((m:any)=>m.status==='MANAGER_FEEDBACK_RECORDED'&&m.feedback?.successor_basis_fact_id===w2HighBasis.fact_id));
 assert.ok(!o5.phases[0].measures.some((m:any)=>m.code==='SOIL_LAB_FOLLOWUP'));
 assert.ok(o5.phases.every((phase:any)=>phase.measures.every((m:any)=>m.scientific_window===null&&m.action_authority===false)));
 grants.delete('READ_PRODUCTION_INPUTS');const noSeasonal=await req('GET',o5path);assert.equal(noSeasonal.statusCode,200,noSeasonal.body);assert.equal(noSeasonal.json().item.production_plan.seed,null);assert.equal(noSeasonal.json().item.production_plan.water,null);assert.equal(noSeasonal.json().item.production_plan.sources.seasonal_status,'NOT_AUTHORIZED');grants.add('READ_PRODUCTION_INPUTS');
 grants.delete('READ_FIELD_ASSET_ARCHIVE');const noArchive=await req('GET',o5path);assert.equal(noArchive.statusCode,200,noArchive.body);assert.equal(noArchive.json().item.production_plan.sources.archive,null);grants.add('READ_FIELD_ASSET_ARCHIVE');
 grants.delete('READ_DECISION_BASIS');const noBasis=await req('GET',o5path);assert.equal(noBasis.statusCode,200,noBasis.body);assert.equal(noBasis.json().item.production_plan.sources.science,null);assert.deepEqual(noBasis.json().item.production_plan.works,[]);grants.add('READ_DECISION_BASIS');
 assert.equal((await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n,o5Before);
 proof('FOP_NATIVE_PG_O5_CURRENT_PLAN_SOURCE_WORK_CONSUMPTION_READ_ONLY_TEST_ONLY');
 { // Capture exact current source, correct it, then replay the retained original.
 const cmd={program_id:o5Current.payload.program_id,program_fact_id:o5Current.fact_id,request_id:'o5-exact-seed-basis',production_evidence:{seasonal_fact_id:linked.json().item.fact_id,historical:[]},soil_report:{document_id:w2Id,revision:corrected.revision,candidate_sha256:corrected.candidate_sha256}};
 const captured=await req('POST',w2Path+'/decision-bases',cmd);assert.equal(captured.statusCode,200,captured.body);
 const exactBasis=captured.json().item,ev=exactBasis.basis.manager_production_evidence.result;
 assert.equal(ev.seasonal_ref.fact_id,linked.json().item.fact_id);assert.equal(ev.seed.lot_code,'fixture-lot');assert.equal(ev.seed.original_base64,undefined);assert.match(ev.input_sha256,/^[a-f0-9]{64}$/);
 const read=()=>req('GET',w2Path+'/decision-bases/'+exactBasis.fact_id);
 assert.deepEqual((await read()).json().item,exactBasis);
 const newInput={...validRef,request_id:'o5-seed-correction',expected_fact_id:linked.json().item.fact_id,correction_reason:'TEST_ONLY seed correction',seed:{...validRef.seed,lot_code:'fixture-lot-corrected'}};
 const newSave=await req('POST',inputs,newInput);assert.equal(newSave.statusCode,200,newSave.body);
 assert.deepEqual((await read()).json().item,exactBasis);
 const stalePlan=await req('GET',o5path);assert.equal(stalePlan.statusCode,200,stalePlan.body);assert.equal(stalePlan.json().item.production_plan.sources.production_basis.seasonal_state,'SOURCE_CHANGED_REEVALUATION_REQUIRED');
 assert.equal((await req('POST',w2Path+'/decision-bases',{...cmd,request_id:'o5-reject-stale-basis'})).statusCode,409);
 const successor=await req('POST',w2Path+'/decision-bases',{...cmd,request_id:'o5-new-basis',production_evidence:{seasonal_fact_id:newSave.json().item.fact_id,historical:[]}});
 assert.equal(successor.statusCode,200,successor.body);assert.equal(successor.json().item.basis.manager_production_evidence.result.seed.lot_code,'fixture-lot-corrected');assert.notEqual(successor.json().item.basis.manager_production_evidence.result.input_sha256,ev.input_sha256);
 const nextBasis=successor.json().item,measurePath=w2ProgramPath+'/production-measures';
 const sourceDraft={expected_program_fact_id:o5Current.fact_id,basis_fact_id:nextBasis.fact_id,reason:'TEST_ONLY manager chooses source-bound measure',responsible_party:null};
 const deniedScience=await req('POST',measurePath,{...sourceDraft,request_id:'o5-no-science',production_measure_template:'SOWING'});
 assert.equal(deniedScience.statusCode,409);assert.match(deniedScience.body,/WORK_NO_APPLICABLE_SCIENCE_CANDIDATE/);
 const auto=await req('POST',measurePath,{...sourceDraft,request_id:'o5-source-bound-sowing',production_measure_template:'SOWING',planning_only:true});
 assert.equal(auto.statusCode,200,auto.body);
 const autoWork=auto.json().item;assert.equal(autoWork.draft.production_measure.area_ha,o5Current.payload.targets.planned_area_ha);
 assert.equal(autoWork.draft.production_measure.seed_rate_seeds_per_ha,null);
 assert.equal(autoWork.draft.production_source_binding.seed.lot_code,'fixture-lot-corrected');
 assert.equal(autoWork.draft.production_source_binding.seasonal_fact_id,newSave.json().item.fact_id);
 assert.equal(autoWork.draft.production_source_binding.soil_report_confirmation_fact_id,corrected.confirmation_fact_id);
 assert.equal(autoWork.draft.production_source_binding.action_authority,false);
 assert.deepEqual((await req('GET',measurePath)).json().item.find((x:any)=>x.fact_id===autoWork.fact_id).draft,autoWork.draft);
 const irrigation=await req('POST',measurePath,{...sourceDraft,request_id:'o5-bound-water-capacity',production_measure:{kind:'IRRIGATION',area_ha:98,gross_depth_mm:10,condition:'TEST_ONLY declaration'},declared_work_window:{start_date:'2028-04-01',end_date:'2028-04-02'}});
 assert.equal(irrigation.statusCode,200,irrigation.body);
 const connected=await req('GET',o5path);assert.equal(connected.statusCode,200,connected.body);
 const cp=connected.json().item.production_plan;
 // Boundary and catalog pins are present even when no applicable science exists.
 assert.equal(cp.source_bound_measure_templates.length,0);
 const roles=nextBasis.basis.manager_production_science.selection.map((x:any)=>x.role);
 assert.ok(roles.includes('independent.field_boundary')&&roles.includes('independent.knowledge_catalog'));
 assert.equal(cp.sources.production_basis.science_state,'MATCHES_CURRENT');
 assert.equal(cp.planning_only_drafts.length,4);
 assert.ok(cp.planning_only_drafts.every((x:any)=>x.planning_only===true&&!x.binding.science_candidate_id&&x.binding.action_authority===false));
 assert.equal(autoWork.draft.need_source,'MANAGER_DECLARED_PRODUCTION_MEASURE');
 assert.equal(cp.production_measures.find((x:any)=>x.fact_id===autoWork.fact_id).measure.seed_rate_seeds_per_ha,null);
 const savedWater=cp.production_measures.find((x:any)=>x.fact_id===irrigation.json().item.fact_id);
 assert.equal(savedWater.capacity_comparison.status,'EXCEEDS_DECLARED_CAPACITY');assert.equal(savedWater.capacity_comparison.required_gross_m3,9800);assert.equal(savedWater.capacity_comparison.declared_window_capacity_m3,3000);assert.equal(savedWater.capacity_comparison.gap_m3,6800);assert.equal(savedWater.capacity_comparison.actual_available_m3,null);
 assert.equal((await req('POST',measurePath,{...sourceDraft,request_id:'o5-forged-template',production_measure_template:'SOWING',production_measure:{kind:'SOWING',area_ha:1,condition:'fake',seed_rate_seeds_per_ha:1,depth_cm:1}})).statusCode,400);
 proof('FOP_NATIVE_PG_O5_SOURCE_BOUND_MEASURE_AND_ASSET_CAPACITY_COMPARISON_TEST_ONLY');
 // Existing seed reader, Program, Basis and work persistence; synthetic
 // scientific source resolver is isolated to this explicitly enabled fixture.
 assert.equal(nextBasis.basis.manager_production_science.result.results.sowing.status,'NOT_EVALUATED');
 const scienceSeed=await req('POST',inputs,{...newInput,request_id:'o5-science-seed',expected_fact_id:newSave.json().item.fact_id,seed:{...newInput.seed,maturity_system:'FAO',maturity_value:'220'}});
 assert.equal(scienceSeed.statusCode,200,scienceSeed.body);scienceEnabled=true;
 const evaluated=await req('POST',w2Path+'/decision-bases',{...cmd,request_id:'o5-adr-three-reference',production_evidence:{seasonal_fact_id:scienceSeed.json().item.fact_id,historical:[]}});
 assert.equal(evaluated.statusCode,200,evaluated.body);const sb=evaluated.json().item,sc=sb.basis.manager_production_science;
 assert.equal(sc.result.results.sowing.measure.seed_rate_seeds_per_ha,87500);assert.equal(sc.result.results.sowing.measure.depth_cm,3.5);assert.equal(sc.result.results.sowing.candidate_windows.length,0);
 {
  // Synthetic ADR response for the projection only. The saved basis remains unchanged.
  const base=sc.result.results.sowing,scope={...base.scope,season_id:base.season_id};
  const now=Date.parse('2028-04-10T00:00:00.000Z');
  const early={start:'2028-04-10T08:00:00.000Z',end:'2028-04-10T12:00:00.000Z',condition_fact_id:'test-1',evidence_kind:'FIELD_FORECAST',status:'CONDITIONAL_REFERENCE_WINDOW'};
  const later={...early,start:'2028-04-11T08:00:00.000Z',end:'2028-04-11T12:00:00.000Z',condition_fact_id:'test-2'};
  const project=(windows:unknown[],at=now,patch={})=>currentSowingWindows({...base,decision_cutoff:new Date(now).toISOString(),sowing_readiness:'CONDITIONAL_WINDOW_AVAILABLE',candidate_windows:windows,...patch},scope,base.program_fact_id,'2028-04-01','2028-10-01',at);
  assert.deepEqual(project([later,early]),[early,later]);
  assert.deepEqual(project([later]),[later]);
  assert.deepEqual(project([early,later],Date.parse(early.end)),[later]);
  assert.deepEqual(project([early],now,{scope:{...scope,field_id:'other'}}),[]);
  assert.deepEqual(project([early],now,{program_fact_id:'old'}),[]);
  assert.deepEqual(project([early],now,{season_id:'other'}),[]);
  assert.deepEqual(project([{...early,evidence_kind:'ISOLATED_FIXTURE'}]),[]);
  assert.deepEqual(project([{...early,end:'2028-04-15T12:00:00.000Z'}]),[]);
  assert.deepEqual(project([]),[]);
  proof('FOP_CONDITIONAL_WINDOW_PROJECTION_SCOPE_EXPIRY_TEST_ONLY');
 }
 assert.equal(sc.result.results.nitrogen.candidate.effective_n_kg_ha,110);assert.equal(sc.result.results.nitrogen.candidate.product_rate_kg_ha,407.407407);assert.equal(sc.result.results.nitrogen.phosphorus,null);assert.equal(sc.result.results.irrigation.status,'NOT_EVALUATED');assert.equal(sc.result.results.irrigation.gross_depth_mm,null);
 const scientificPlan=await req('GET',o5path);assert.equal(scientificPlan.statusCode,200,scientificPlan.body);
 assert.equal(scientificPlan.json().item.production_plan.sources.production_science.result_sha256,sc.result_sha256);
 for(const [kind,rate] of [['SOWING',87500],['BASE_FERTILIZATION',407.407407]] as const){
   const chosen=await req('POST',measurePath,{...sourceDraft,request_id:'o5-science-'+kind,basis_fact_id:sb.fact_id,production_measure_template:kind});
   assert.equal(chosen.statusCode,200,chosen.body);const draft=chosen.json().item.draft;
   assert.equal(kind==='SOWING'?draft.production_measure.seed_rate_seeds_per_ha:kind==='BASE_FERTILIZATION'?draft.production_measure.product_rate_kg_per_ha:draft.production_measure.gross_depth_mm,rate);
   assert.equal(draft.production_source_binding.scientific_reference.result_sha256,sc.result_sha256);assert.equal(draft.action_authority,false);
 }
 assert.equal((await req('POST',measurePath,{...sourceDraft,request_id:'o5-science-no-irrigation',basis_fact_id:sb.fact_id,production_measure_template:'IRRIGATION'})).statusCode,409);
 assert.deepEqual((await req('GET',w2Path+'/decision-bases/'+sb.fact_id)).json().item,sb);
 scienceRights=false;assert.equal((await req('GET',w2Path+'/decision-bases/'+sb.fact_id)).statusCode,403);scienceRights=true;
 assert.deepEqual((await req('GET',w2Path+'/decision-bases/'+sb.fact_id)).json().item,sb);
 proof('FOP_NATIVE_PG_O5_ADR_SOWING_N_REFERENCE_TO_EXACT_MEASURES_TEST_ONLY');

 grants.delete('READ_PRODUCTION_INPUTS');assert.equal((await read()).statusCode,403);grants.add('READ_PRODUCTION_INPUTS');
 proof('FOP_NATIVE_PG_ADR240_EXACT_PRODUCTION_BASIS_CAPTURE_REPLAY_REVOKE_TEST_ONLY');
 }
 assert.equal(priorWork.reference_candidate_binding.source_confirmation_fact_id,low.confirmation_fact_id);
 assert.equal(priorWork.reference_candidate_binding.reference_result_sha256,lowMeasure.reference_result_sha256);
 proof('FOP_NATIVE_PG_O5_EXACT_REFERENCE_CANDIDATE_TO_MANAGER_WORK_FEEDBACK_TEST_ONLY');
 proof('FOP_NATIVE_PG_O5_FEEDBACK_SUCCESSOR_AND_REFERENCE_CANDIDATE_READBACK_TEST_ONLY');
 grants.delete('READ_FIELD_ASSET_ARCHIVE');assert.equal((await req('POST',inputs,validRef)).statusCode,403);grants.add('READ_FIELD_ASSET_ARCHIVE');
 grants.delete('WRITE_FIELD_ASSET_ARCHIVE');assert.equal((await req('POST',archivePath,longCorrection)).statusCode,403);
 assert.equal((await admin.query("SELECT count(*)::int AS n FROM public.facts WHERE source='manager/field-asset-archive/v1'")).rows[0].n,3);
 proof('ASSET_P0_NATIVE_PG_LONG_TERM_ARCHIVE_WITHOUT_SEASON_AND_EXACT_SEASON_REFERENCE_TEST_ONLY');
 }

 // ADR #240 integration: exact same Program, two independently authorized real PG source records.
 // These are existing isolated TEST_ONLY Manager fixture inputs, not customer data or scientific calculations.
 {
  active=true;wrongGroup=false;historicalEnabled=true;
  grants.add('READ_PRODUCTION_INPUTS');grants.add('WRITE_PRODUCTION_INPUTS');
  grants.add('READ_HISTORICAL_PRODUCTION');grants.add('WRITE_HISTORICAL_PRODUCTION');
  const path=r2Path+'/seasons/'+single.season_id+'/production-inputs';
  const seed1={request_id:'adr-basis-seed-first',expected_fact_id:null,correction_reason:null,arable:null,water:null,seed:intake.seed};
  const first=await req('POST',path,seed1);assert.equal(first.statusCode,200,first.body);
  const seedId=first.json().item.fact_id;
  const current=(await req('GET',singlePath)).json().item;
  const selection={seasonal_fact_id:seedId,historical:[{season_id:hs,fact_id:h2.json().item.fact_id}]};
  const body={program_id:current.payload.program_id,program_fact_id:current.fact_id,request_id:'adr-exact-production-basis-first',production_evidence:selection};
  const basisPath=r2Path+'/decision-bases';
  grants.delete('READ_PRODUCTION_INPUTS');assert.equal((await req('POST',basisPath,body)).statusCode,403);grants.add('READ_PRODUCTION_INPUTS');
  grants.delete('READ_HISTORICAL_PRODUCTION');assert.equal((await req('POST',basisPath,body)).statusCode,403);grants.add('READ_HISTORICAL_PRODUCTION');
  historicalEnabled=false;assert.equal((await req('POST',basisPath,body)).statusCode,403);historicalEnabled=true;
  assert.equal((await req('POST',basisPath,{...body,production_evidence:{...selection,seed:{variety_name:'forged'}}})).statusCode,400);
  const saved=await req('POST',basisPath,body);assert.equal(saved.statusCode,200,saved.body);
  const old=saved.json().item,ev=old.basis.manager_production_evidence;
  assert.deepEqual(ev.selection,selection);assert.equal(ev.result.program_fact_id,current.fact_id);
  assert.equal(ev.result.seasonal_ref.fact_id,seedId);assert.equal(ev.result.seed.variety_name,intake.seed.variety_name);
  assert.equal(ev.result.seed.maturity_value,null);assert.equal(ev.result.historical_records[0].harvested_mass,11.5);
  assert.equal(ev.result.historical_records[0].fact_id,selection.historical[0].fact_id);
  assert.equal(ev.result.scientific_qualification,'NOT_ESTABLISHED');assert.equal(ev.result.action_authority,false);
  assert.equal(old.basis.status,'PARTIAL');assert.equal(old.basis.action_authority,false);
  assert.ok(!JSON.stringify(ev).includes(intake.seed.original.base64));assert.ok(!JSON.stringify(ev).includes(hRecord.original_base64));
  const oldPath=basisPath+'/'+old.fact_id;
  assert.deepEqual((await req('GET',oldPath)).json().item,old);
  const seed2={...seed1,request_id:'adr-basis-seed-corrected',expected_fact_id:seedId,correction_reason:'TEST_ONLY maturity correction',seed:{...seed1.seed,maturity_system:'TEST_ONLY original system',maturity_value:'TEST_ONLY original class'}};
  const second=await req('POST',path,seed2);assert.equal(second.statusCode,200,second.body);
  assert.equal((await req('POST',basisPath,{...body,request_id:'adr-stale-source-capture'})).statusCode,409);
  const h3=await req('POST',historyPath,{...h2Input,request_id:'adr-history-correction',expected_fact_id:h2.json().item.fact_id,correction_reason:'TEST_ONLY corrected historical weight',record:{...h2Input.record,harvested_mass:10.5}});
  assert.equal(h3.statusCode,200,h3.body);
  const newSelection={seasonal_fact_id:second.json().item.fact_id,historical:[{season_id:hs,fact_id:h3.json().item.fact_id}]};
  const next=await req('POST',basisPath,{...body,request_id:'adr-exact-production-basis-second',production_evidence:newSelection});assert.equal(next.statusCode,200,next.body);
  const n=next.json().item,ne=n.basis.manager_production_evidence;
  assert.notEqual(ne.result.input_sha256,ev.result.input_sha256);
  assert.equal(ne.result.seed.maturity_value,'TEST_ONLY original class');
  assert.equal(ne.result.historical_records[0].harvested_mass,10.5);
  assert.equal(ne.result.scientific_qualification,'NOT_ESTABLISHED');
  assert.deepEqual((await req('GET',oldPath)).json().item,old);
  assert.deepEqual((await req('GET',basisPath+'/'+n.fact_id)).json().item,n);
  assert.deepEqual((await req('GET',singlePath+'/versions/'+current.fact_id+'/decision-bases')).json().item,n);
  const work=await req('POST',singlePath+'/soil-work',{request_id:'adr-input-basis-soil-work',expected_program_fact_id:current.fact_id,basis_fact_id:n.fact_id,reason:'TEST_ONLY acquire mineral N report',responsible_party:null});
  assert.equal(work.statusCode,200,work.body);assert.equal(work.json().item.draft.basis_fact_id,n.fact_id);
  assert.equal((await req('GET',singlePath+'/soil-work')).statusCode,200);
  grants.delete('READ_PRODUCTION_INPUTS');assert.equal((await req('GET',oldPath)).statusCode,403);assert.equal((await req('GET',singlePath+'/soil-work')).statusCode,403);grants.add('READ_PRODUCTION_INPUTS');
  historicalEnabled=false;assert.equal((await req('GET',oldPath)).statusCode,403);historicalEnabled=true;
  grants.delete('READ_HISTORICAL_PRODUCTION');assert.equal((await req('GET',oldPath)).statusCode,403);grants.add('READ_HISTORICAL_PRODUCTION');
  assert.deepEqual((await req('GET',r2Path+'/decision-bases/'+sb.fact_id)).json().item,sb);
  proof('ADR_NATIVE_PG_EXACT_PRODUCTION_EVIDENCE_BASIS_CAPTURE_REPLAY_AND_SOURCE_REVOKE_TEST_ONLY');
  const mp=singlePath+'/production-measures';
  const draftBase={expected_program_fact_id:current.fact_id,basis_fact_id:n.fact_id,reason:'TEST_ONLY manager proposal',responsible_party:'TEST_ONLY manager',declared_resource_need:'TEST_ONLY verify stock and availability'};
  const cases=[
    {kind:'SOWING',area_ha:100,condition:'TEST_ONLY confirm soil temperature and seed lot',seed_rate_seeds_per_ha:70000,depth_cm:null},
    {kind:'BASE_FERTILIZATION',area_ha:100,condition:'TEST_ONLY obtain local nutrient basis',product_label:'TEST_ONLY product',product_rate_kg_per_ha:50},
    {kind:'TOP_DRESSING',area_ha:100,condition:'TEST_ONLY verify crop stage and nutrient status',product_label:null,product_rate_kg_per_ha:null},
    {kind:'IRRIGATION',area_ha:100,condition:'TEST_ONLY verify root zone and available water',gross_depth_mm:10}
  ];
  const totals=[7000000,5000,null,10000],originals:any[]=[];
  const season=(await req('GET',r2Path+'/programs')).json().item.seasons.find((x:any)=>x.season_id===single.season_id);
  const window={start_date:season.start_date,end_date:season.end_date};
  for(let k=0;k<cases.length;k++){
    const intent={...draftBase,request_id:'o5-measure-'+k,production_measure:cases[k],declared_work_window:window};
    const saved=await req('POST',mp,intent);assert.equal(saved.statusCode,200,saved.body);
    const item=saved.json().item;originals.push(item);assert.equal(item.draft.production_measure_summary.declared_quantity,totals[k]);assert.equal(item.draft.action_authority,false);
    assert.equal(item.draft.production_measure_summary.scientific_window,null);assert.equal(item.draft.production_measure_summary.availability,'NOT_ESTABLISHED');
    assert.equal((await req('POST',mp,intent)).json().item.idempotent_replay,true);
  }
  assert.equal((await req('POST',mp,{...draftBase,request_id:'o5-measure-forged',production_measure:{...cases[0],action_authority:true}})).statusCode,400);
  assert.equal((await req('POST',mp,{...draftBase,request_id:'o5-measure-area',production_measure:{...cases[0],area_ha:101}})).statusCode,409);
  assert.equal((await req('POST',singlePath+'/soil-work',{...draftBase,request_id:'o5-measure-wrong-lane',production_measure:cases[0]})).statusCode,400);
  const initial=await req('GET',singlePath+'?view=production-plan&fact_id='+current.fact_id+'&history_season_id='+hs);
  assert.equal(initial.statusCode,200,initial.body);const initialPlan=initial.json().item.production_plan;
  assert.equal(initialPlan.production_measures.length,4);assert.equal(initialPlan.phases.find((x:any)=>x.phase==='SOWING').measures.filter((m:any)=>m.declared_measure).length,2);
  assert.equal(initialPlan.phases.find((x:any)=>x.phase==='CROP_MANAGEMENT').measures.filter((m:any)=>m.declared_measure).length,2);
  const revised=await req('PUT',singlePath,{goal_profile:current.payload.goal_profile,targets:current.payload.targets,constraints:current.payload.constraints,budget:current.payload.budget,expected_fact_id:current.fact_id});
  assert.equal(revised.statusCode,200,revised.body);const rev=revised.json().item;
  const rb=await req('POST',basisPath,{...body,program_fact_id:rev.fact_id,request_id:'o5-measure-successor-basis',production_evidence:newSelection});
  assert.equal(rb.statusCode,200,rb.body);const newBasis=rb.json().item;
  for(let k=0;k<cases.length;k++){
    const nextCase=k===3?{...cases[k],gross_depth_mm:5}:cases[k];
    const successor=await req('POST',mp,{...draftBase,request_id:'o5-measure-next-'+k,expected_program_fact_id:rev.fact_id,basis_fact_id:newBasis.fact_id,production_measure:nextCase,declared_work_window:window});
    assert.equal(successor.statusCode,200,successor.body);
    const feedbackPath=mp+'/'+originals[k].fact_id+'/feedback',intent={successor_work_fact_id:successor.json().item.fact_id,decision:k===3?'REVISE':'MAINTAIN',reason:'TEST_ONLY manager review',manager_reported_result:'TEST_ONLY declaration; execution not verified'};
    const wrong=await req('POST',feedbackPath,{...intent,decision:k===3?'MAINTAIN':'REVISE'});assert.equal(wrong.statusCode,409,wrong.body);
    const f=await req('POST',feedbackPath,intent);assert.equal(f.statusCode,200,f.body);assert.equal(f.json().item.feedback.execution,'NOT_ESTABLISHED');assert.equal(f.json().item.feedback.successor_program_fact_id,rev.fact_id);
    assert.deepEqual((await req('GET',feedbackPath)).json().item.feedback,f.json().item.feedback);
  }
  const finalPlan=await req('GET',singlePath+'?view=production-plan&fact_id='+rev.fact_id+'&history_season_id='+hs);assert.equal(finalPlan.statusCode,200,finalPlan.body);
  const pm=finalPlan.json().item.production_plan.production_measures;assert.equal(pm.length,8);assert.equal(pm.filter((m:any)=>m.feedback).length,4);
  assert.equal(pm.find((m:any)=>m.fact_id===originals[3].fact_id).feedback.decision,'REVISE');
  assert.equal(pm.find((m:any)=>m.fact_id===originals[3].fact_id).summary.declared_quantity,10000);
  assert.equal(pm.find((m:any)=>m.fact_id===pm.find((x:any)=>x.fact_id===originals[3].fact_id).feedback.successor_work_fact_id).summary.declared_quantity,5000);
  grants.delete('READ_DECISION_BASIS');assert.equal((await req('GET',mp)).statusCode,403);grants.add('READ_DECISION_BASIS');
  assert.ok((await req('GET',singlePath+'/soil-work')).json().item.every((x:any)=>x.draft.kind==='SOIL_SURVEY'));
  proof('FOP_NATIVE_PG_O5_SOWING_NUTRITION_IRRIGATION_MEASURE_SAVE_FEEDBACK_REVISION_TEST_ONLY');
 }

 { // Separate fixture scope; no actual customer records.
 const shared=base+'/'+f+'/shared-resources';
 active=true;wrongGroup=false;assetW2Enabled=true;grants.add('READ_FIELD_GEOMETRY');
 grants.delete('READ_SHARED_RESOURCES');grants.delete('WRITE_SHARED_RESOURCES');
 const common={source_kind:'MANAGER_DECLARATION',source_ref:'TEST_ONLY synthetic count/schedule',source_date:'2026-01-01',field_refs:[f,assetW2Field],availability:null};
 const sharedBody={request_id:'shared-first',expected_fact_id:null,correction_reason:null,resources:[
 {...common,resource_id:'person-1',name:'Synthetic contractor',kind:'PERSONNEL',personnel_kind:'CONTRACTOR',existing_executor_ref:null,skills:['sampling'],availability:[{start:'2028-04-01T08:00:00Z',end:'2028-04-01T16:00:00Z',status:'AVAILABLE'}]},
 {...common,resource_id:'stock-1',name:'Synthetic seed stock',kind:'STOCK',product_label:'fixture seed',lot_ref:'lot-1',location:null,quantity:0,unit:'kg',counted_on:'2026-01-01'},
 {...common,resource_id:'water-1',name:'Synthetic water source',kind:'WATER',facility_ref:'facility-1',flow_m3_per_h:null,reported_quota_m3:null,quota_period_start:null,quota_period_end:null,permit_ref:null},
 {...common,resource_id:'equipment-1',name:'Synthetic tractor',kind:'EQUIPMENT',existing_device_ref:null,condition:'MAINTENANCE',capacity:null}]};
 assert.equal((await req('GET',shared)).statusCode,403);grants.add('WRITE_SHARED_RESOURCES');assert.equal((await req('POST',shared,sharedBody)).statusCode,403);
 grants.add('READ_SHARED_RESOURCES');
 assert.equal((await req('POST',shared,{...sharedBody,resources:[...sharedBody.resources,sharedBody.resources[0]]})).statusCode,400);
 assetW2Enabled=false;assert.equal((await req('POST',shared,sharedBody)).statusCode,403);assetW2Enabled=true;
 const first=await req('POST',shared,sharedBody);assert.equal(first.statusCode,200,first.body);const sid=first.json().item.fact_id;
 assert.equal((await req('POST',shared,sharedBody)).json().item.idempotent_replay,true);
 const secondBody={...sharedBody,request_id:'shared-second',expected_fact_id:sid,correction_reason:'TEST_ONLY corrected count',resources:sharedBody.resources.map(x=>x.kind==='STOCK'?{...x,quantity:12}:x)};
 const second=await req('POST',shared,secondBody);assert.equal(second.statusCode,200,second.body);
 const got=await req('GET',shared);assert.equal(got.statusCode,200,got.body);
 assert.equal(got.json().item.current.intent.resources.length,4);assert.equal(got.json().item.current.intent.resources[1].quantity,12);assert.deepEqual(got.json().item.current.intent.resources[1].field_refs,[f,assetW2Field]);
 assert.equal(got.json().item.allocation,'NOT_ESTABLISHED');assert.equal(got.json().item.versions.length,2);
 assert.equal((await req('POST',shared,{...secondBody,request_id:'shared-stale'})).statusCode,409);
 assetW2Enabled=false;assert.equal((await req('GET',shared)).statusCode,403);assetW2Enabled=true;
 grants.delete('WRITE_SHARED_RESOURCES');assert.equal((await req('POST',shared,secondBody)).statusCode,403);
 assert.equal((await admin.query("SELECT count(*)::int AS n FROM public.facts WHERE source='manager/shared-resource-inputs/v1'")).rows[0].n,2);
 proof('ASSET_P0_NATIVE_PG_SHARED_PERSONNEL_STOCK_EQUIPMENT_WATER_INPUTS_TEST_ONLY');
 // Existing four-measure plan, exact current resource read and no new facts.
 const catalog=(await req('GET',base+'/'+f+'/programs')).json().item;
 const selected=catalog.programs.find((x:any)=>x.payload.season_id==='w1-single-season');
 assert.ok(selected);
 const sharedPlanPath=base+'/'+f+'/programs/'+selected.payload.program_id;
 const plan=(await req('GET',sharedPlanPath)).json().item;
 const planUrl=sharedPlanPath+'?view=production-plan&fact_id='+plan.fact_id;
 const beforeCount=(await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n;
 const withResources=await req('GET',planUrl);assert.equal(withResources.statusCode,200,withResources.body);
 const rp=withResources.json().item.production_plan;
 assert.equal(rp.shared_resources.fact_id,second.json().item.fact_id);
 assert.equal(rp.shared_resources.resources.length,4);
 const measure=rp.production_measures.find((m:any)=>m.program_fact_id===plan.fact_id&&m.measure.kind==='BASE_FERTILIZATION');
 assert.equal(measure.resource_comparison.source_fact_id,rp.shared_resources.fact_id);
 assert.equal(measure.resource_comparison.personnel_equipment_candidates.find((r:any)=>r.kind==='EQUIPMENT').condition,'MAINTENANCE');
 assert.equal(measure.resource_comparison.stock_comparison.status,'NO_DECLARED_LABEL_MATCH');
 assert.equal(measure.resource_comparison.stock_comparison.actual_available_kg,null);
 assert.equal((await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n,beforeCount);
 // A declared stock count is compared only for a unique exact label with a
 // compatible mass unit; the original plan and Basis remain unchanged.
 grants.add('WRITE_SHARED_RESOURCES');
 const fertilizer={...common,resource_id:'fertilizer-1',name:'Synthetic fertilizer stock',kind:'STOCK',product_label:'TEST_ONLY product',lot_ref:'fert-lot-1',location:null,quantity:2,unit:'t',counted_on:'2026-01-01'};
 const thirdBody={...secondBody,request_id:'shared-third',expected_fact_id:second.json().item.fact_id,resources:[...secondBody.resources,fertilizer]};
 const third=await req('POST',shared,thirdBody);assert.equal(third.statusCode,200,third.body);
 const currentStock=await req('GET',planUrl);assert.equal(currentStock.statusCode,200,currentStock.body);
 const currentPlan=currentStock.json().item.production_plan;
 const compared=currentPlan.production_measures.find((m:any)=>m.fact_id===measure.fact_id);
 assert.equal(compared.basis_fact_id,measure.basis_fact_id);assert.equal(compared.resource_comparison.source_fact_id,third.json().item.fact_id);
 assert.equal(compared.resource_comparison.stock_comparison.status,'EXCEEDS_DECLARED_COUNT');
 assert.equal(compared.resource_comparison.stock_comparison.required_kg,5000);assert.equal(compared.resource_comparison.stock_comparison.declared_count_kg,2000);assert.equal(compared.resource_comparison.stock_comparison.gap_kg,3000);
 assert.equal(compared.resource_comparison.stock_comparison.actual_available_kg,null);
 assert.ok(currentPlan.production_measures.filter((m:any)=>m.program_fact_id!==plan.fact_id).every((m:any)=>m.resource_comparison===null));
 const fourth=await req('POST',shared,{...thirdBody,request_id:'shared-fourth',expected_fact_id:third.json().item.fact_id,resources:[...thirdBody.resources,{...fertilizer,resource_id:'fertilizer-2',lot_ref:'fert-lot-2'}]});assert.equal(fourth.statusCode,200,fourth.body);
 const ambiguous=await req('GET',planUrl);assert.equal(ambiguous.statusCode,200,ambiguous.body);
 const count=ambiguous.json().item.production_plan.production_measures.find((m:any)=>m.fact_id===measure.fact_id).resource_comparison.stock_comparison;
 assert.equal(count.status,'AMBIGUOUS_DECLARED_PRODUCT_LABEL');assert.equal(count.declared_count_kg,null);assert.equal(count.gap_kg,null);
 grants.delete('WRITE_SHARED_RESOURCES');
 assetW2Enabled=false;const revoked=await req('GET',planUrl);assert.equal(revoked.statusCode,200,revoked.body);assert.equal(revoked.json().item.production_plan.shared_resources.fact_id,null);assetW2Enabled=true;
 grants.delete('READ_SHARED_RESOURCES');const noResources=await req('GET',planUrl);assert.equal(noResources.statusCode,200,noResources.body);assert.equal(noResources.json().item.production_plan.shared_resources.fact_id,null);
 proof('FOP_NATIVE_PG_O5_SHARED_RESOURCE_SOURCE_AND_REVOKE_TEST_ONLY');
 grants.add('READ_SHARED_RESOURCES');grants.add('WRITE_SHARED_RESOURCES');
 const rich={...secondBody,request_id:'shared-implementation',expected_fact_id:fourth.json().item.fact_id,correction_reason:'TEST_ONLY implementation details',resources:[
 {...common,resource_id:'seed-pack',name:'Synthetic seed bag',kind:'STOCK',product_label:'TEST_ONLY seed label',lot_ref:'seed-lot',location:null,quantity:4,unit:'bag',counted_on:'2026-01-01',implementation:{product_kind:'SEED',crop_code:'CORN',variety_name:'TEST_ONLY cultivar',label_version:'label-1',label_composition:'TEST_ONLY label',package_content:{quantity:50000,unit:'seed'},count_basis:null,nutrient_mass_pct:null,validity:{from:'2026-01-01',until:'2028-04-30'},applicable_measures:['SOWING']}},
 {...common,resource_id:'fertilizer-pack',name:'Synthetic fertilizer',kind:'STOCK',product_label:'TEST_ONLY fertilizer',lot_ref:'fertilizer-lot',location:null,quantity:2,unit:'t',counted_on:'2026-01-01',implementation:{product_kind:'FERTILIZER',crop_code:null,variety_name:null,label_version:'label-2',label_composition:'TEST_ONLY NPK label',package_content:null,count_basis:null,nutrient_mass_pct:{n:20,p2o5:10,k2o:null},validity:null,applicable_measures:['BASE_FERTILIZATION']}},
 {...sharedBody.resources[0],applicable_measures:['SOWING'],declared_commitments:[{start:'2028-04-01T08:00:00Z',end:'2028-04-01T12:00:00Z',kind:'WORK',source_ref:'TEST_ONLY work declaration'}]},
 {...sharedBody.resources[2],water_source:'TEST_ONLY well',validity:{from:'2028-04-01',until:'2028-04-30'},declared_irrigation_efficiency:0.8},
 {...sharedBody.resources[3],equipment_type:'TEST_ONLY seeder',applicable_measures:['SOWING'],declared_commitments:null}
 ]};
 const invalidRich={...rich,resources:rich.resources.map(x=>x.resource_id==='seed-pack'?{...x,quantity:1.5}:x)};
 assert.equal((await req('POST',shared,invalidRich)).statusCode,400);
 const storedRich=await req('POST',shared,rich);assert.equal(storedRich.statusCode,200,storedRich.body);
 const readRich=await req('GET',shared);assert.equal(readRich.statusCode,200,readRich.body);
 const projection=readRich.json().item.implementation_inputs;assert.equal(projection.source_fact_id,storedRich.json().item.fact_id);
 assert.deepEqual(projection.resources[0].declared_quantity,{quantity:200000,unit:'seed'});assert.deepEqual(projection.resources[1].declared_quantity,{quantity:2000,unit:'kg'});
 assert.deepEqual(projection.resources[1].declared_nutrient_kg,{n:400,p2o5:200,k2o:null});
 assert.ok(projection.resources.every((x:any)=>x.actual_available_quantity===null&&x.reserved_quantity===null&&x.actual_consumed_quantity===null&&x.action_authority===false));
 assert.equal(readRich.json().item.current.intent.resources[3].declared_irrigation_efficiency,0.8);
 assert.equal(readRich.json().item.versions.length,5);
 const planRead=await req('GET',planUrl);assert.equal(planRead.statusCode,200,planRead.body);
 const scopedInputs=planRead.json().item.production_plan.shared_resources.implementation_inputs;
 assert.equal(scopedInputs.source_fact_id,storedRich.json().item.fact_id);
 assert.deepEqual(scopedInputs.resources[0].declared_quantity,{quantity:200000,unit:'seed'});
 assert.equal(scopedInputs.resources[0].field_refs,undefined);
 assert.equal(scopedInputs.resources[1].actual_available_quantity,null);
 // Reuse the same saved O5 plan and exact Asset fact; no duplicate entry.
 const livePlan=planRead.json().item.production_plan,seedSource=livePlan.seed;
 assert.ok(seedSource?.lot_code&&seedSource?.label_version);
 const sowingMeasure=livePlan.production_measures.find((m:any)=>m.program_fact_id===plan.fact_id&&m.measure.kind==="SOWING");
 assert.ok(sowingMeasure);assert.equal(sowingMeasure.resource_comparison.seed_comparison.status,"NO_DECLARED_SEED_LOT_MATCH");
 const matching={...rich,request_id:"shared-exact-consumption",expected_fact_id:storedRich.json().item.fact_id,resources:rich.resources.map(x=>x.kind==="STOCK"&&"implementation" in x&&x.implementation&&x.resource_id==="seed-pack"?{...x,lot_ref:seedSource.lot_code,implementation:{...x.implementation,crop_code:seedSource.crop_code,variety_name:seedSource.variety_name,label_version:seedSource.label_version,validity:null}}:x.kind==="STOCK"&&"implementation" in x&&x.implementation&&x.resource_id==="fertilizer-pack"?{...x,product_label:"TEST_ONLY product",quantity:4,unit:"bag",implementation:{...x.implementation,package_content:{quantity:500,unit:"kg"}}}:x)};
 const matched=await req("POST",shared,matching);assert.equal(matched.statusCode,200,matched.body);
 const priorFacts=(await admin.query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n;
 const consumed=await req("GET",planUrl);assert.equal(consumed.statusCode,200,consumed.body);
 const cm=consumed.json().item.production_plan.production_measures;
 const sow=cm.find((m:any)=>m.fact_id===sowingMeasure.fact_id).resource_comparison;
 assert.equal(sow.source_fact_id,matched.json().item.fact_id);assert.equal(sow.seed_comparison.status,"EXCEEDS_DECLARED_COUNT");
 assert.equal(sow.seed_comparison.required_seeds,7000000);assert.equal(sow.seed_comparison.declared_count_seeds,200000);assert.equal(sow.seed_comparison.gap_seeds,6800000);assert.equal(sow.seed_comparison.actual_available_seeds,null);
 const fertil=cm.find((m:any)=>m.fact_id===measure.fact_id).resource_comparison;
 assert.equal(fertil.stock_comparison.declared_count_kg,2000);assert.equal(fertil.stock_comparison.gap_kg,3000);
 assert.equal(fertil.stock_comparison.declared_package_count,4);assert.equal(fertil.stock_comparison.package_unit,"bag");assert.deepEqual(fertil.stock_comparison.package_content,{quantity:500,unit:"kg"});
 assert.equal(sow.personnel_equipment_candidates.find((r:any)=>r.kind==="PERSONNEL").window_status,"DECLARED_COMMITMENT_OVERLAP");
 assert.equal((await admin.query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n,priorFacts);
 const pinned=await req('POST',sharedPlanPath+'/production-measures',{request_id:'fop-resource-pinned',expected_program_fact_id:plan.fact_id,basis_fact_id:sowingMeasure.basis_fact_id,reason:'TEST_ONLY pin current shared resource version',responsible_party:null,production_measure:sowingMeasure.measure,declared_work_window:{start_date:'2028-04-01',end_date:'2028-10-01'},resource_anchor_field_id:f,resource_source_fact_id:matched.json().item.fact_id});assert.equal(pinned.statusCode,200,pinned.body);
 assert.equal(pinned.json().item.draft.resource_anchor_field_id,f);assert.equal(pinned.json().item.draft.resource_source_fact_id,matched.json().item.fact_id);
 const exportBalance={confirmed:true,source_ref:'TEST_ONLY stock export',version:'v1',as_of:'2026-01-01',valid_until:'2028-10-01',
  lot_ref:seedSource.lot_code,crop_code:seedSource.crop_code,variety_name:seedSource.variety_name,label_version:seedSource.label_version,
  basis:'OPENING',unit:'bag',seeds_per_bag:50000,quantity:5,reserved:1,consumed:1,unavailable:1};
 const withBalance=(b:unknown)=>matching.resources.map((x:any)=>x.resource_id==='seed-pack'?{...x,quantity:3,seed_balance:b}:x);
 for(const bad of [{confirmed:false},{reserved:null},{lot_ref:'wrong-lot'},{reserved:6},{unit:'kg'},{seeds_per_bag:1}]){
  const invalid=await req('POST',shared,{...matching,request_id:'invalid-balance',expected_fact_id:matched.json().item.fact_id,resources:withBalance({...exportBalance,...bad})});
  assert.equal(invalid.statusCode,400,invalid.body);
 }
 const changedAsset=await req('POST',shared,{...matching,request_id:'shared-resource-change-after-work',expected_fact_id:matched.json().item.fact_id,correction_reason:'TEST_ONLY inventory count correction',resources:withBalance(exportBalance)});assert.equal(changedAsset.statusCode,200,changedAsset.body);
 const changedPlan=await req('GET',planUrl);assert.equal(changedPlan.statusCode,200,changedPlan.body);
 const staleSourceAttempt=await req('POST',sharedPlanPath+'/production-measures',{request_id:'fop-resource-stale-source',expected_program_fact_id:plan.fact_id,basis_fact_id:sowingMeasure.basis_fact_id,reason:'TEST_ONLY stale Asset reference rejected',responsible_party:null,production_measure:sowingMeasure.measure,declared_work_window:{start_date:'2028-04-01',end_date:'2028-10-01'},resource_anchor_field_id:f,resource_source_fact_id:matched.json().item.fact_id});assert.equal(staleSourceAttempt.statusCode,409);assert.match(staleSourceAttempt.body,/WORK_RESOURCE_SOURCE_CHANGED/);
 const changedMeasures=changedPlan.json().item.production_plan.production_measures;
 const pinnedRead=changedMeasures.find((x:any)=>x.fact_id===pinned.json().item.fact_id);assert.equal(pinnedRead.resource_review.status,'RESOURCE_SOURCE_CHANGED');assert.equal(pinnedRead.resource_comparison.seed_comparison.declared_count_seeds,150000);
 const seedReview=(v:any)=>v.phases.find((ph:any)=>ph.phase==='SOWING').reviews[0];
 const beforeSeed=seedReview(consumed.json().item.production_plan);
 const afterSeed=seedReview(changedPlan.json().item.production_plan);
 assert.equal(beforeSeed.program_fact_id,afterSeed.program_fact_id);
 const unknownSeed=beforeSeed.work.find((w:any)=>w.work_fact_id===sowingMeasure.fact_id);
 assert.equal(unknownSeed.reason,'SEED_UNKNOWN');
 assert.equal(unknownSeed.resource_advisory,'RESOURCE_WINDOW_REVIEW');
 const affected=afterSeed.work.find((w:any)=>w.work_fact_id===pinnedRead.fact_id);
 assert.equal(affected.reason,'SEED_SHORTFALL');assert.equal(affected.actual_gap_seeds,6900000);
 assert.equal(affected.resource_advisory,'RESOURCE_WINDOW_REVIEW');
 assert.equal(affected.saved_resource,matched.json().item.fact_id);assert.equal(affected.current_resource,changedAsset.json().item.fact_id);
 console.log('FOP_RESOURCE_REVIEW_SAME_PLAN_PASS');
 const netComparison=pinnedRead.resource_comparison.seed_comparison;
 assert.equal(netComparison.actual_available_seeds,100000);
 assert.equal(netComparison.actual_gap_seeds,6900000);
 assert.equal(netComparison.consumed_seeds,50000);
 assert.equal(netComparison.reserved_seeds,50000);
 assert.equal(netComparison.inventory_evidence.version,'v1');
 assert.equal(pinnedRead.resource_comparison.source_fact_id,changedAsset.json().item.fact_id);
 const reused=await req('POST',shared,{...matching,request_id:'reused-balance',expected_fact_id:changedAsset.json().item.fact_id,resources:withBalance({...exportBalance,consumed:2})});
 assert.equal(reused.statusCode,409,reused.body);
 const currentBalanceRead=await req('GET',shared);
 assert.equal(currentBalanceRead.statusCode,200,currentBalanceRead.body);
 const currentBalanceRow=currentBalanceRead.json().item.implementation_inputs.resources.find((r:any)=>r.resource_id==='seed-pack');
 assert.equal(currentBalanceRow.seed_evidence.sha256,netComparison.inventory_evidence.sha256);
 assert.equal(currentBalanceRow.availability_verification,'MANAGER_CONFIRMED_EXPORT');
 assert.deepEqual(currentBalanceRow.actual_available_quantity,{quantity:100000,unit:'seed'});
 const nextPinned=await req('POST',sharedPlanPath+'/production-measures',{request_id:'fop-resource-successor',expected_program_fact_id:plan.fact_id,basis_fact_id:sowingMeasure.basis_fact_id,reason:'TEST_ONLY replan against current Asset version',responsible_party:null,production_measure:sowingMeasure.measure,declared_work_window:{start_date:'2028-04-01',end_date:'2028-10-01'},resource_anchor_field_id:f,resource_source_fact_id:changedAsset.json().item.fact_id});assert.equal(nextPinned.statusCode,200,nextPinned.body);
 const resourceFeedback=await req('POST',sharedPlanPath+'/production-measures/'+pinned.json().item.fact_id+'/feedback',{successor_work_fact_id:nextPinned.json().item.fact_id,decision:'REVISE',reason:'TEST_ONLY resource source version changed',manager_reported_result:'Recompared current declared seed stock; actual availability not verified.'});assert.equal(resourceFeedback.statusCode,200,resourceFeedback.body);
 assert.equal(resourceFeedback.json().item.feedback.resource_source_fact_id,changedAsset.json().item.fact_id);
 const resourceFeedbackRead=await req('GET',sharedPlanPath+'/production-measures/'+pinned.json().item.fact_id+'/feedback');assert.equal(resourceFeedbackRead.json().item.feedback.resource_source_fact_id,changedAsset.json().item.fact_id);
 const finalPlan=await req('GET',planUrl);assert.equal(finalPlan.statusCode,200);const finalMeasures=finalPlan.json().item.production_plan.production_measures;
 assert.equal(finalMeasures.find((x:any)=>x.fact_id===nextPinned.json().item.fact_id).resource_review.status,'CURRENT_RESOURCE_VERSION');
 assert.equal((await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n,priorFacts+4);
 proof('FOP_NATIVE_PG_O5_RESOURCE_VERSION_CHANGE_SUCCESSOR_FEEDBACK_TEST_ONLY');
 // Advance two exact stock versions on the same non-sowing work and plan.
 const fertilizerBalance={confirmed:true,source_ref:'TEST_ONLY fertilizer export',version:'v1',as_of:'2026-01-01',valid_until:'2030-01-01',
  lot_ref:'fertilizer-lot',product_label:'TEST_ONLY product',label_version:'label-2',basis:'ON_HAND',unit:'kg',
  quantity:2300,reserved:200,consumed:1000,unavailable:100};
 const fertilizerResources=(b:unknown)=>withBalance(exportBalance).map((r:any)=>r.resource_id==='fertilizer-pack'?{...r,fertilizer_balance:b}:r);
 const beforeFertilizer=(await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n;
 for(const corrupt of [{confirmed:false},{reserved:2500},{lot_ref:'wrong-lot'},{product_label:'wrong-label'},{label_version:'wrong-version'},{unit:'L'}]){
  const denied=await req('POST',shared,{...matching,request_id:'fertilizer-invalid',expected_fact_id:changedAsset.json().item.fact_id,
   resources:fertilizerResources({...fertilizerBalance,...corrupt})});assert.equal(denied.statusCode,400,denied.body);
 }
 assert.equal((await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n,beforeFertilizer);
 const fertRevision=await req('POST',shared,{...matching,request_id:'fertilizer-confirmed-v1',expected_fact_id:changedAsset.json().item.fact_id,
  resources:fertilizerResources(fertilizerBalance)});assert.equal(fertRevision.statusCode,200,fertRevision.body);
 const opened=await req('GET',planUrl);assert.equal(opened.statusCode,200,opened.body);
 const originalFertilizer=opened.json().item.production_plan.production_measures.find((x:any)=>x.fact_id===measure.fact_id);
 assert.equal(originalFertilizer.program_fact_id,plan.fact_id);assert.equal(originalFertilizer.basis_fact_id,measure.basis_fact_id);
 const fertilizerComparison=originalFertilizer.resource_comparison;
 assert.deepEqual([fertilizerComparison.stock_comparison.declared_count_kg,fertilizerComparison.stock_comparison.actual_available_kg,
  fertilizerComparison.stock_comparison.actual_gap_kg],[2000,2000,3000]);
 assert.equal(fertilizerComparison.stock_comparison.inventory_evidence.version,'v1');
 const fertilizerPerson=fertilizerComparison.personnel_equipment_candidates.find((x:any)=>x.kind==='PERSONNEL');
 // This person was declared for sowing only. A time conflict must remain
 // observable, but it cannot make an inapplicable person fit fertilization.
 assert.equal(fertilizerPerson.measure_fit,'DECLARED_MEASURE_MISMATCH');
 assert.equal(fertilizerPerson.window_status,'DECLARED_MEASURE_MISMATCH');
 assert.deepEqual(fertilizerPerson.declared_commitment_overlaps,[{start:'2028-04-01T08:00:00Z',end:'2028-04-01T12:00:00Z',kind:'WORK',source_ref:'TEST_ONLY work declaration'}]);
 assert.equal(fertilizerComparison.action_authority,false);
 const nextFertilizer=await req('POST',shared,{...matching,request_id:'fertilizer-confirmed-v2',expected_fact_id:fertRevision.json().item.fact_id,
  resources:fertilizerResources({...fertilizerBalance,version:'v2',quantity:5500})});assert.equal(nextFertilizer.statusCode,200,nextFertilizer.body);
 const reread=await req('GET',planUrl);assert.equal(reread.statusCode,200,reread.body);
 const latestFertilizer=reread.json().item.production_plan.production_measures.find((x:any)=>x.fact_id===measure.fact_id);
 assert.equal(latestFertilizer.basis_fact_id,measure.basis_fact_id);
 assert.equal(latestFertilizer.resource_comparison.source_fact_id,nextFertilizer.json().item.fact_id);
 assert.equal(latestFertilizer.resource_comparison.stock_comparison.actual_available_kg,5200);
 assert.equal(latestFertilizer.resource_comparison.stock_comparison.actual_gap_kg,0);
 const rollbackFertilizer=await req('POST',shared,{...matching,request_id:'fertilizer-old-version',expected_fact_id:nextFertilizer.json().item.fact_id,
  resources:fertilizerResources(fertilizerBalance)});assert.equal(rollbackFertilizer.statusCode,409,rollbackFertilizer.body);
 const fertilityPath=sharedPlanPath+'/production-measures';
 const adjustedWindow={start_date:'2028-04-03',end_date:'2028-04-03'};
 const adjusted={request_id:'fertilizer-shift-work',expected_program_fact_id:plan.fact_id,basis_fact_id:measure.basis_fact_id,reason:'TEST_ONLY move fertilizer work after personnel commitment',responsible_party:null,production_measure:measure.measure,declared_work_window:adjustedWindow,resource_anchor_field_id:f,resource_source_fact_id:nextFertilizer.json().item.fact_id};
 const successor=await req('POST',fertilityPath,adjusted);assert.equal(successor.statusCode,200,successor.body);
 const adjustedWork=successor.json().item;
 const noted=await req('POST',fertilityPath+'/'+measure.fact_id+'/feedback',{successor_work_fact_id:adjustedWork.fact_id,decision:'REVISE',reason:'TEST_ONLY compare new stock and move after staffing commitment',manager_reported_result:'Resource and date plan revised; no execution recorded.'});assert.equal(noted.statusCode,200,noted.body);
 const reopenedResponse=await req('GET',planUrl);assert.equal(reopenedResponse.statusCode,200,reopenedResponse.body);
 const reopened=reopenedResponse.json().item.production_plan.production_measures;
 const recent=reopened.find((x:any)=>x.fact_id===adjustedWork.fact_id),old=reopened.find((x:any)=>x.fact_id===measure.fact_id);
 assert.equal(recent.program_fact_id,plan.fact_id);assert.deepEqual(recent.window,adjustedWindow);
 assert.equal(recent.resource_comparison.stock_comparison.actual_gap_kg,0);
 const rescheduledPerson=recent.resource_comparison.personnel_equipment_candidates.find((x:any)=>x.kind==='PERSONNEL');
 assert.equal(rescheduledPerson.declared_commitment_overlaps.length,0);
 assert.equal(rescheduledPerson.measure_fit,'DECLARED_MEASURE_MISMATCH');
 assert.equal(rescheduledPerson.window_status,'DECLARED_MEASURE_MISMATCH');
 assert.equal(old.feedback.successor_work_fact_id,adjustedWork.fact_id);
 assert.deepEqual(old.window,originalFertilizer.window);
 assert.equal((await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n,beforeFertilizer+4);
 proof('FOP_NATIVE_PG_BASE_FERTILIZER_EXACT_NET_KG_COMMITMENT_SAME_PLAN_TEST_ONLY');
 assetW2Enabled=false;assert.equal((await req('GET',shared)).statusCode,403);assetW2Enabled=true;
 grants.delete('WRITE_SHARED_RESOURCES');grants.delete('READ_SHARED_RESOURCES');
 proof('ASSET_NATIVE_PG_FOP_IMPLEMENTATION_INPUTS_EXACT_VERSION_UNITS_AND_UNKNOWN_ACTUALS_TEST_ONLY');
 }
 { // Deere isolated fixture locals.
 active=true;wrongGroup=false;
 // Synthetic schema-only fixture; actual owner originals stay outside GitHub.
 const previewOrg='123',previewField='00000000-0000-0000-0000-000000000001',previewBoundary='00000000-0000-0000-0000-000000000002';
 const previewRoot='/organizations/'+previewOrg+'/fields/'+previewField,previewHost='https://sandboxapi.deere.com/platform',previewUri=previewHost+previewRoot,previewOrgUri=previewHost+'/organizations/'+previewOrg;
 const previewAt='2026-01-01T00:00:00.000Z';
 const pl=(rel:string,uri:string)=>({rel,uri});
 const pb=(x:unknown)=>Buffer.from(JSON.stringify(x));
 const previewF=pb({'@type':'Field',id:previewField,name:'Synthetic fixture',archived:false,lastModifiedTime:previewAt,links:[pl('self',previewUri),pl('owningOrganization',previewOrgUri),pl('boundaries',previewUri+'/boundaries'),pl('fieldOperation',previewUri+'/fieldOperations'),pl('activeBoundary',previewUri+'/boundaries/'+previewBoundary)]});
 const previewB=pb({total:1,links:[pl('self',previewUri+'/boundaries')],values:[{'@type':'Boundary',id:previewBoundary,active:true,archived:false,createdTime:previewAt,modifiedTime:previewAt,sourceType:'HandDrawn',irrigated:false,area:{unit:'ha',valueAsDouble:1},workableArea:{unit:'ha',valueAsDouble:1},links:[pl('self',previewUri+'/boundaries/'+previewBoundary),pl('field',previewUri),pl('owningOrganization',previewOrgUri)],multipolygons:[{rings:[{type:'exterior',points:[{lon:1,lat:1},{lon:1.001,lat:1},{lon:1.001,lat:1.001},{lon:1,lat:1.001},{lon:1,lat:1}]}]}]}]});
 const previewO=pb({total:0,values:[],links:[pl('self',previewUri+'/fieldOperations')]});
 const previewReq=(name:string,path:string,original_file:string|null,bytes:Buffer)=>({name,path,original_file,method:'GET',http_status:200,started_utc:previewAt,received_utc:previewAt,bytes:bytes.length,response_sha256:assetPreviewHash('sha256').update(bytes).digest('hex')});
 const previewR={schema:'geox.asset.deere.online-read.v1',environment:'SANDBOX_ENDPOINT',result:'ONLINE_FIELD_READ_PASS',error_code:null,test_only:true,production_hold:true,originals_retained:true,geox_db_written:false,canonical_field_binding:null,org_id:previewOrg,field_id:previewField,started_utc:previewAt,finished_utc:previewAt,boundary_page_count:1,operations_page_count:0,operations_reported_total:0,operations_next_page_present:false,requests:[previewReq('organizations','/organizations',null,pb({})),previewReq('field',previewRoot,'field.json',previewF),previewReq('boundaries',previewRoot+'/boundaries','boundaries.json',previewB),previewReq('fieldOperations',previewRoot+'/fieldOperations','fieldOperations.json',previewO)]};
 const previewArgs={receipt:pb(previewR),field:previewF,boundaries:previewB,fieldOperations:previewO};
 const preview=previewDeereOnlineFieldV1(previewArgs);
 assert.equal(preview.external_identity.field_id,previewField);assert.equal(preview.boundary.geometry.coordinates[0][1][0],1.001);assert.ok(preview.boundary.derived_area_ha>0);assert.equal(preview.operations.returned_total,0);assert.equal(preview.canonical_field_binding,null);assert.equal(preview.action_authority,false);
 assert.throws(()=>previewDeereOnlineFieldV1({...previewArgs,field:Buffer.concat([previewF,Buffer.from(' ')])}),/DEERE_PREVIEW_HASH/);
 assert.throws(()=>previewDeereOnlineFieldV1({...previewArgs,receipt:pb({...previewR,field_id:previewBoundary})}),/DEERE_PREVIEW_REQUEST/);
 assert.throws(()=>previewDeereOnlineFieldV1({...previewArgs,receipt:pb({...previewR,canonical_field_binding:'forged'})}),/DEERE_PREVIEW_RECEIPT/);
 proof('ASSET_DEERE_ONLINE_RETAINED_FIELD_PREVIEW_TEST_ONLY');
 const preserved=(await admin.query("SELECT to_jsonb(x) AS row FROM public.field_index_v1 x WHERE tenant_id=$1 AND field_id<>$2 ORDER BY field_id",[t,deereImportField])).rows;
 deereImportEnabled=true;allowCreate=true;
 const imported=await req('POST',base,{field_id:deereImportField,name:'Synthetic Deere import',area_ha:null});assert.equal(imported.statusCode,200,imported.body);assert.equal(imported.json().field_access_grant_issued,false);
 const again=await req('POST',base,{field_id:deereImportField,name:'Synthetic Deere import',area_ha:null});assert.equal(again.statusCode,200,again.body);assert.equal(again.json().idempotent_replay,true);
 grants.add('READ_FIELD_GEOMETRY');grants.add('UPDATE_FIELD');
 const importedBefore=await req('GET',base+'/'+deereImportField+'/geometry');assert.equal(importedBefore.statusCode,200,importedBefore.body);assert.equal(importedBefore.json().geometry,null);
 const importedBody={polygon_geojson:preview.boundary.geometry,expected_updated_ts_ms:importedBefore.json().field_updated_ts_ms};
 const importedUpdate=await req('PUT',base+'/'+deereImportField,importedBody);assert.equal(importedUpdate.statusCode,200,importedUpdate.body);
 const importedAfter=await req('GET',base+'/'+deereImportField+'/geometry');assert.deepEqual(importedAfter.json().geometry,preview.boundary.geometry);
 assert.equal((await req('PUT',base+'/'+deereImportField,{...importedBody,expected_updated_ts_ms:importedAfter.json().field_updated_ts_ms})).statusCode,409);
 const importFacts=(await admin.query("SELECT record_json FROM public.facts WHERE record_json->'entity'->>'tenant_id'=$1 AND record_json->'entity'->>'field_id'=$2 ORDER BY occurred_at",[t,deereImportField])).rows;assert.equal(importFacts.length,2);assert.ok(importFacts.every(x=>JSON.stringify(x.record_json.payload.external_source)===JSON.stringify(importSource)||Object.entries(importSource).every(([k,v])=>x.record_json.payload.external_source[k]===v)));
 assert.deepEqual((await admin.query("SELECT to_jsonb(x) AS row FROM public.field_index_v1 x WHERE tenant_id=$1 AND field_id<>$2 ORDER BY field_id",[t,deereImportField])).rows,preserved);
 allowCreate=false;grants.delete('UPDATE_FIELD');assert.equal((await req('PUT',base+'/'+deereImportField,importedBody)).statusCode,403);
 proof('ASSET_DEERE_NATIVE_P1_IMPORT_SOURCE_AND_OLD_FIELDS_PRESERVED_TEST_ONLY');
 { // Injected transport only; no real network, no secret, no Windows DPAPI claim.
 const {syncDeereOnceV1,target}=await import('../../../scripts/product/e2e01/deere-sync-v1.mjs');
 let clock=Date.parse('2026-12-13T10:00:00Z'),state:any=null,rotations=0,calls=0;
 let grant={...target,active:true,test_only:true,production_hold:true,expires_at:'2026-12-14T10:00:00Z'};
 let credential={client_id:'fixture-client',client_secret:'fixture-secret',refresh_token:'fixture-refresh'};
 const objects=new Map<string,Buffer>();
 const root='https://sandboxapi.deere.com/platform/organizations/'+target.org_id+'/fields/'+target.field_id;
 const org='https://sandboxapi.deere.com/platform/organizations/'+target.org_id, boundary='fixture-boundary';
 const port={clock:()=>clock,readGrant:()=>grant,readState:()=>state,readCredentials:()=>credential,saveCredentials:(x:any)=>{rotations++;credential=x;},saveState:(x:any)=>{state=x;},putObject:(h:string,b:Buffer)=>{if(objects.has(h))return false;objects.set(h,b);return true;},request:async(url:string,init:any)=>{
  calls++;let body:any;
  if(init.method==='POST'){const form=new URLSearchParams(init.body);assert.equal(form.get('refresh_token'),credential.refresh_token);assert.equal(form.get('redirect_uri'),'https://oauth.pstmn.io/v1/callback');assert.equal(form.get('scope'),'ag1 ag2 eq1 offline_access');assert.equal(form.get('grant_type'),'refresh_token');body={access_token:'fixture-access',token_type:'Bearer',expires_in:3600,refresh_token:'fixture-next'};}
  else if(url===root)body={'@type':'Field',id:target.field_id,archived:false,links:[pl('self',root),pl('owningOrganization',org),pl('activeBoundary',root+'/boundaries/'+boundary)]};
  else if(url===root+'/boundaries')body={total:1,links:[pl('self',url)],values:[{id:boundary,active:true,archived:false,links:[pl('self',root+'/boundaries/'+boundary),pl('field',root),pl('owningOrganization',org)]}]};
  else{assert.equal(url,root+'/fieldOperations');body={total:0,values:[],links:[pl('self',url)]};}
  return {status:200,bytes:Buffer.from(JSON.stringify(body))};
 }};
 const first=await syncDeereOnceV1(port);assert.equal(first.status,'UPDATED');assert.equal(first.counts.new_objects,3);assert.equal(rotations,1);assert.equal(calls,4);
 const early=await syncDeereOnceV1(port);assert.equal(early.status,'NOT_DUE');assert.equal(calls,4);
 clock+=3600001;const second=await syncDeereOnceV1(port);assert.equal(second.status,'UNCHANGED');assert.equal(second.counts.new_objects,0);assert.equal(calls,8);
 clock+=3600001;const prior=state;const denied=await syncDeereOnceV1({...port,request:async()=>({status:401,bytes:Buffer.from('{}')})});assert.equal(denied.status,'REAUTH_REQUIRED');assert.equal(denied.oauth_error,'UNCLASSIFIED');assert.equal(state,prior);
 const badGrant=await syncDeereOnceV1({...port,request:async()=>({status:400,bytes:Buffer.from(JSON.stringify({error:'invalid_grant',error_description:'fixture secret must not appear'}))})});assert.equal(badGrant.status,'REAUTH_REQUIRED');assert.equal(badGrant.oauth_error,'invalid_grant');assert.equal(badGrant.counts.oauth,1);assert.equal(badGrant.counts.get,0);assert.equal(state,prior);assert.ok(!JSON.stringify(badGrant).includes('fixture secret'));
 // A second page must stay on the exact field operations endpoint.
 const beforeBadPage=state;const badPage=await syncDeereOnceV1({...port,request:async(url:string,init:any)=>{
  if(url===root+'/fieldOperations')return {status:200,bytes:Buffer.from(JSON.stringify({total:1,values:[],links:[pl('self',url),pl('next','https://untrusted.invalid/fieldOperations?page=2')]}))};
  return port.request(url,init);
 }});assert.equal(badPage.status,'OPERATION_PAGE_SCOPE');assert.equal(state,beforeBadPage);
 const beforeRevoke=calls;
 grant={...grant,active:false};const revoked=await syncDeereOnceV1(port);assert.equal(revoked.status,'SOURCE_GRANT_INACTIVE');assert.equal(calls,beforeRevoke);
 proof('ASSET_DEERE_BOUNDED_SYNC_REFRESH_ROTATION_INCREMENTAL_RECOVERY_TEST_ONLY');
 }



 }
 { // Actual existing PG Program/Basis/work/feedback, synthetic isolated source provider only.
 active=true;wrongGroup=false;historicalEnabled=true;scienceReadEnabled=true;
 grants.add('READ_FIELD_GEOMETRY');grants.add('READ_SOIL_DOCUMENT');grants.add('READ_PRODUCTION_INPUTS');grants.add('WRITE_PRODUCTION_INPUTS');grants.add('READ_HISTORICAL_PRODUCTION');grants.add('READ_DECISION_BASIS');grants.add('CAPTURE_DECISION_BASIS');grants.add('READ_FIELD_PROGRAM');grants.add('WRITE_FIELD_PROGRAM');
 const plan=(await req('GET',singlePath)).json().item;
 const pp=r2Path+'/seasons/'+single.season_id+'/production-inputs',bp=r2Path+'/decision-bases',mp=singlePath+'/production-measures';
 const previous=(await req('GET',pp)).json().item.current;
 const reviseSeed=async(request_id:string,expected_fact_id:string,fao:string)=>{
   const original={...intake.seed.original,base64:Buffer.from('TEST_ONLY synthetic label FAO '+fao).toString('base64')};
   const response=await req('POST',pp,{request_id,expected_fact_id,correction_reason:'TEST_ONLY corrected label',arable:null,water:null,seed:{...intake.seed,maturity_system:'FAO',maturity_value:fao,original}});assert.equal(response.statusCode,200,response.body);return response.json().item.fact_id;
 };
 const seedA=await reviseSeed('science-seed-v1',previous.fact_id,'220');
 const planViewUrl=singlePath+'?view=production-plan&fact_id='+plan.fact_id;
 const previewUrl=planViewUrl+'&history_season_id='+hs;
 const capture=async(request_id:string,seasonal_fact_id:string)=>{
  const current=await req('GET',previewUrl);
  assert.equal(current.statusCode,200,current.body);
  const preview=current.json().item.production_plan.sources.current_science_preview;
  assert.equal(preview.status,'CURRENT_REFERENCE_PREVIEW');
  assert.equal(preview.selection.seasonal_fact_id,seasonal_fact_id);
  assert.equal(preview.selection.historical.length,1);
  assert.equal(preview.selection.historical[0].season_id,hs);
  assert.ok(preview.selection.historical[0].fact_id);
  const response=await req('POST',bp,{program_id:plan.payload.program_id,program_fact_id:plan.fact_id,request_id,...(preview.soil_report?{soil_report:preview.soil_report}:{}),production_evidence:preview.selection});assert.equal(response.statusCode,200,response.body);return response.json().item;
 };
 grants.add('READ_SHARED_RESOURCES');assetW2Enabled=true;
 const scienceResources=await req('GET',base+'/'+f+'/shared-resources');
 assert.equal(scienceResources.statusCode,200,scienceResources.body);
 const scienceResourceFact=scienceResources.json().item.current.fact_id;
 assert.ok(scienceResourceFact);
 const save=async(b:any,kind:string,science_candidate_id:string,request_id:string)=>{
   const response=await req('POST',mp,{request_id,expected_program_fact_id:plan.fact_id,basis_fact_id:b.fact_id,reason:'TEST_ONLY select server-calculated reference',responsible_party:'TEST_ONLY manager',declared_work_window:{start_date:'2028-04-01',end_date:'2028-04-02'},production_measure_template:kind,science_candidate_id,resource_anchor_field_id:f,resource_source_fact_id:scienceResourceFact});assert.equal(response.statusCode,200,response.body);const saved=response.json().item;
   assert.equal(saved.draft.resource_source_fact_id,scienceResourceFact);
   assert.equal(saved.draft.resource_anchor_field_id,f);
   assert.equal(saved.draft.basis_fact_id,b.fact_id);
   assert.equal(saved.draft.responsible_party,'TEST_ONLY manager');
   return saved;
 };
 scienceEpoch=1;
 includeUnmatchedIrrigation=true;
 const wrongIrrigation=await req('POST',bp,{program_id:plan.payload.program_id,program_fact_id:plan.fact_id,request_id:'science-reject-unmatched-native-pair',production_evidence:{seasonal_fact_id:seedA,historical:[]}});
 assert.equal(wrongIrrigation.statusCode,409,wrongIrrigation.body);
 includeUnmatchedIrrigation=false;
 // This block uses the w1-single-season scienceEpoch branch above, not the assetW2Field provider.
 wrongScienceSeason=true;
 const beforeWrongSeason=(await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n;
 const badSeason=await req('POST',bp,{program_id:plan.payload.program_id,program_fact_id:plan.fact_id,request_id:'science-reject-wrong-season-period',production_evidence:{seasonal_fact_id:seedA,historical:[]}});
 assert.equal(badSeason.statusCode,409,badSeason.body);assert.match(badSeason.body,/PRODUCTION_SCIENCE_SOWING_SEASON_CHANGED/);
 const badPreview=await req('GET',previewUrl);
 assert.equal(badPreview.statusCode,200,badPreview.body);
 assert.equal(badPreview.json().item.production_plan.sources.current_science_preview.status,'SOURCE_RECHECK_REQUIRED');
 assert.equal((await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n,beforeWrongSeason);
 wrongScienceSeason=false;
 // The prior O5 scenario saved this same Program with selected history. Not selecting that season must keep the review guard.
 const missingHistoryPreview=await req('GET',planViewUrl);
 assert.equal(missingHistoryPreview.statusCode,200,missingHistoryPreview.body);
 assert.equal(missingHistoryPreview.json().item.production_plan.sources.current_science_preview.status,'HISTORY_REVIEW_REQUIRED');
 const a=await capture('science-basis-v1',seedA),science=a.basis.manager_production_science.result;
 const beforePreview=(await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n;
 const initialPreview=await req('GET',previewUrl);assert.equal(initialPreview.statusCode,200,initialPreview.body);
 const automatic=initialPreview.json().item.production_plan.sources.current_science_preview;
 assert.equal(automatic.status,'CURRENT_REFERENCE_PREVIEW');assert.equal(automatic.persisted,false);assert.equal(automatic.action_authority,false);
 assert.ok(automatic.candidates.some((x:any)=>x.candidate_id==='SOWING_REFERENCE'&&x.measure.seed_rate_seeds_per_ha===87500));
 assert.equal((await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n,beforePreview);
 assert.equal(science.results.sowing.measure.seed_rate_seeds_per_ha,87500);
 assert.equal(science.results.nitrogen.candidate.product_rate_kg_ha,407.407407);
 assert.equal(science.results.phosphorus_potassium.phosphorus.candidate.product_rate_kg_ha,43.478261);
 assert.equal(science.results.irrigation.status,'NOT_EVALUATED');assert.equal(science.results.irrigation.candidate_work.length,0);
 const sa=await save(a,'SOWING','SOWING_REFERENCE','science-sowing-a');
 assert.equal((await req('POST',mp,{request_id:'science-ambiguous-base',expected_program_fact_id:plan.fact_id,basis_fact_id:a.fact_id,reason:'TEST_ONLY no candidate ID',responsible_party:null,production_measure_template:'BASE_FERTILIZATION'})).statusCode,409);
 const na=await save(a,'BASE_FERTILIZATION','N_BASE_REFERENCE','science-n-a');
 const pa=await save(a,'BASE_FERTILIZATION','P_BASE_REFERENCE','science-p-a');
 assert.equal((await req('POST',mp,{request_id:'science-irrigation-a',expected_program_fact_id:plan.fact_id,basis_fact_id:a.fact_id,reason:'TEST_ONLY unmatched native pair',responsible_party:null,production_measure_template:'IRRIGATION',science_candidate_id:'IRRIGATION_REVIEW'})).statusCode,409);
 assert.equal(sa.draft.production_measure.seed_rate_seeds_per_ha,87500);assert.equal(na.draft.production_measure.product_rate_kg_per_ha,407.407407);assert.equal(pa.draft.production_measure.product_rate_kg_per_ha,43.478261);assert.equal(science.results.irrigation.gross_depth_mm,null);assert.equal(sa.draft.action_authority,false);
 const oldPath=bp+'/'+a.fact_id;assert.deepEqual((await req('GET',oldPath)).json().item,a);
 scienceReadEnabled=false;assert.equal((await req('GET',oldPath)).statusCode,403);scienceReadEnabled=true;
 scienceEpoch=2;
 const stale=await req('POST',mp,{request_id:'science-stale',expected_program_fact_id:plan.fact_id,basis_fact_id:a.fact_id,reason:'TEST_ONLY stale source',responsible_party:null,production_measure_template:'SOWING',science_candidate_id:'SOWING_REFERENCE'});assert.equal(stale.statusCode,409,stale.body);
 const seedB=await reviseSeed('science-seed-v2',seedA,'250');
 const beforeUpdatePreview=(await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n;
 const nextPreview=await req('GET',previewUrl);assert.equal(nextPreview.statusCode,200,nextPreview.body);
 const updated=nextPreview.json().item.production_plan.sources.current_science_preview;assert.equal(updated.status,'CURRENT_REFERENCE_PREVIEW');
 assert.ok(updated.candidates.some((x:any)=>x.candidate_id==='SOWING_REFERENCE'&&x.measure.seed_rate_seeds_per_ha===82500));
 assert.equal((await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n,beforeUpdatePreview);
 assert.deepEqual((await req('GET',oldPath)).json().item,a);
 const b=await capture('science-basis-v2',seedB),changed=b.basis.manager_production_science.result;
 assert.equal(changed.results.sowing.measure.seed_rate_seeds_per_ha,82500);assert.equal(changed.results.nitrogen.candidate.product_rate_kg_ha,333.333333);assert.equal(changed.results.phosphorus_potassium.phosphorus.candidate.product_rate_kg_ha,19.565217);assert.equal(changed.results.irrigation.candidate_work.length,0);
 const publication=b.basis.manager_production_science.selection.find((x:any)=>x.role==='adr.cbgv.table36');
 assert.equal(publication.ref,'CBGV-MAIZE-PK-2024@2024-table36-r1');
 assert.equal(a.basis.manager_production_science.selection.some((x:any)=>x.role==='adr.cbgv.table36'),false);
 const pkResult=changed.results.phosphorus_potassium;
 assert.match(pkResult.source.attribution,/Commissie Bemesting/);
 assert.equal(pkResult.source.table_sha256,pkResult.source_parameters_sha256);
 assert.equal(pkResult.phosphorus.row_reference_no_broadcast_kg_p2o5_ha,14);
 assert.equal(pkResult.phosphorus.candidate.p2o5_kg_ha,9);
 assert.notEqual(changed.result_sha256,science.result_sha256);assert.deepEqual((await req('GET',oldPath)).json().item,a);
 // A new Basis must compare its own seed demand before a successor exists.
 const beforeCandidateCompare=(await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n;
 const withCandidateCompare=await req('GET',previewUrl);
 assert.equal(withCandidateCompare.statusCode,200,withCandidateCompare.body);
 const workBeforeSuccessor=withCandidateCompare.json().item.production_plan.production_measures;
 const oldSowing=workBeforeSuccessor.find((work:any)=>work.fact_id===sa.fact_id);
 assert.equal(oldSowing.basis_fact_id,a.fact_id);
 assert.equal(oldSowing.summary.declared_quantity,8750000);
 assert.equal(oldSowing.feedback,null);
 assert.equal(workBeforeSuccessor.some((work:any)=>work.basis_fact_id===b.fact_id),false);
 const candidateCompare=oldSowing.current_sowing_candidate_comparison;
 assert.equal(candidateCompare.basis_fact_id,b.fact_id);
 assert.equal(candidateCompare.resource_source_fact_id,scienceResourceFact);
 assert.deepEqual(candidateCompare.window,sa.draft.declared_work_window);
 assert.equal(candidateCompare.window_semantics,'SAVED_WORK_DATES_SCENARIO_ONLY');
 assert.equal(candidateCompare.action_authority,false);
 assert.equal(candidateCompare.seed_comparison.seasonal_fact_id,seedB);
 assert.equal(candidateCompare.seed_comparison.required_seeds,8250000);
 assert.equal(candidateCompare.seed_comparison.actual_available_seeds,100000);
 assert.equal(candidateCompare.seed_comparison.actual_gap_seeds,8150000);
 grants.delete('READ_SHARED_RESOURCES');
 try{
  const stockRevoked=await req('GET',previewUrl);assert.equal(stockRevoked.statusCode,200,stockRevoked.body);
  assert.equal(stockRevoked.json().item.production_plan.production_measures.find((work:any)=>work.fact_id===sa.fact_id).current_sowing_candidate_comparison,null);
 } finally {grants.add('READ_SHARED_RESOURCES');}
 assert.equal((await admin.query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n,beforeCandidateCompare);
 console.log('FOP_CURRENT_SOWING_CANDIDATE_EXACT_STOCK_PRE_SAVE_READ_ONLY_TEST_ONLY');
 const sb=await save(b,'SOWING','SOWING_REFERENCE','science-sowing-b'),nb=await save(b,'BASE_FERTILIZATION','N_BASE_REFERENCE','science-n-b'),pb=await save(b,'BASE_FERTILIZATION','P_BASE_REFERENCE','science-p-b');
 for(const [before,after] of [[sa,sb],[na,nb],[pa,pb]]){
   const fp=mp+'/'+before.fact_id+'/feedback';
   const response=await req('POST',fp,{successor_work_fact_id:after.fact_id,decision:'REVISE',reason:'TEST_ONLY source correction changed calculated rate',manager_reported_result:'TEST_ONLY manager declaration only'});assert.equal(response.statusCode,200,response.body);
   assert.equal((await req('GET',fp)).statusCode,200);
 }
 assert.deepEqual((await req('GET',bp+'/'+b.fact_id)).json().item,b);
 assert.deepEqual((await req('GET',oldPath)).json().item,a);
 assert.equal(pb.draft.production_measure.product_rate_kg_per_ha,19.565217);
 const currentPlan=await req('GET',previewUrl);assert.equal(currentPlan.statusCode,200,currentPlan.body);
 const view=currentPlan.json().item.production_plan;assert.equal(view.science_reference.result.result_sha256,changed.result_sha256);
 assert.deepEqual(view.sources.current_science_preview.science_selection,b.basis.manager_production_science.selection);
 assert.equal(view.sources.production_basis.science_state,'MATCHES_CURRENT');
 const decisions=view.phases.flatMap((ph:any)=>ph.reviews??[]);
 assert.deepEqual(decisions.find((d:any)=>d.kind==='SOWING').candidates,['SOWING_REFERENCE']);
 assert.equal(decisions.find((d:any)=>d.kind==='BASE_FERTILIZATION').candidates.length,2);
 assert.equal(decisions.find((d:any)=>d.kind==='IRRIGATION').science,'UNASSESSED');
 assert.ok(decisions.every((d:any)=>d.program_fact_id===plan.fact_id&&!d.action_authority));
 console.log('FOP_SCIENCE_REVIEW_SAME_PLAN_PASS');
 assert.equal(view.source_bound_measure_templates.length,3);
 // Qualified sowing and base-fertilization may not be downgraded to an
 // unqualified planning draft; other phases still need a usable, undosed
 // draft when their own scientific inputs are absent.
 assert.deepEqual(view.planning_only_drafts.map((d:any)=>d.measure.kind).sort(),['IRRIGATION','TOP_DRESSING']);
 for(const draft of view.planning_only_drafts){
  assert.equal(draft.planning_only,true);assert.equal(draft.binding.program_fact_id,plan.fact_id);
  assert.equal(draft.binding.basis_fact_id,b.fact_id);assert.equal(draft.binding.action_authority,false);
  assert.equal(draft.binding.scientific_qualification,'NOT_ESTABLISHED');assert.ok(draft.binding.missing_scientific_inputs.length>0);
  if(draft.measure.kind==='IRRIGATION')assert.equal(draft.measure.gross_depth_mm,null);
  else{assert.equal(draft.measure.product_label,null);assert.equal(draft.measure.product_rate_kg_per_ha,null);}
 }
 assert.equal((await req('POST',mp,{request_id:'science-reject-planning-bypass',expected_program_fact_id:plan.fact_id,basis_fact_id:view.sources.production_basis.basis_fact_id,reason:'TEST_ONLY forbid downgrade',responsible_party:null,production_measure_template:'SOWING',planning_only:true})).statusCode,409);
 assert.ok(view.source_bound_measure_templates.some((x:any)=>x.binding.science_candidate_id==='SOWING_REFERENCE'&&x.measure.seed_rate_seeds_per_ha===82500));
 assert.ok(view.source_bound_measure_templates.some((x:any)=>x.binding.science_candidate_id==='N_BASE_REFERENCE'&&x.measure.product_rate_kg_per_ha===333.333333));
 assert.ok(view.source_bound_measure_templates.some((x:any)=>x.binding.science_candidate_id==='P_BASE_REFERENCE'&&x.measure.product_rate_kg_per_ha===19.565217));
 assert.ok(!view.science_reference.result.candidates.some((x:any)=>x.candidate_id==='IRRIGATION_REVIEW'));
 assert.ok(!view.source_bound_measure_templates.some((x:any)=>x.measure.kind==='IRRIGATION'));
 for(const [before,after] of [[sa,sb],[na,nb],[pa,pb]]){
   const prior=view.production_measures.find((x:any)=>x.fact_id===before.fact_id);
   const current=view.production_measures.find((x:any)=>x.fact_id===after.fact_id);
   assert.equal(prior.feedback.successor_work_fact_id,after.fact_id);
   assert.equal(prior.feedback.successor_basis_fact_id,b.fact_id);
   assert.equal(prior.current_sowing_candidate_comparison,null);
   assert.equal(prior.feedback.resource_source_fact_id,scienceResourceFact);
   assert.equal(current.resource_review.status,'CURRENT_RESOURCE_VERSION');
   assert.equal(current.resource_comparison.source_fact_id,scienceResourceFact);
   assert.equal(current.resource_comparison.action_authority,false);
   assert.equal(current.resource_comparison.stock_comparison.actual_available_kg,null);
   assert.equal(current.basis_fact_id,b.fact_id);
   assert.equal(current.actual_result,null);
 }
 // Upgrade replay: construct the exact old envelope from authorized isolated
 // inputs and insert it into the native test database as an append-only row.
 // This simulates previously persisted bytes; no real-customer or live policy.
 scienceEpoch=4;
 const strict=await capture('science-nmin-strict-capture',seedB);
 const strictScience=strict.basis.manager_production_science;
 assert.equal(strictScience.result.results.nitrogen.reason,'NMIN_CATALOG_VERSION_REQUIRED');
 assert.equal(strictScience.result.candidates.some((x:any)=>x.source==='nitrogen'),false);
 const selected= scienceSnapshots.get(selectionKey(strictScience.selection));
 assert.ok(selected);
 const old= reconstructManagerHistoricalNminReferenceV1(plan,strict.basis.manager_production_evidence.result,{...selected.inputs,irrigation:{context:null}});
 assert.equal(old.results.nitrogen.status,'REFERENCE_N_BUDGET');
 assert.ok(old.candidates.some((x:any)=>x.candidate_id==='N_BASE_REFERENCE'));
 const older=await admin.query("SELECT source,occurred_at,record_json FROM public.facts WHERE fact_id=$1",[strict.fact_id]);
 assert.equal(older.rowCount,1);
 const row=older.rows[0],legacyId='zz_synthetic_nmin_legacy_replay';
 const carried=structuredClone(row.record_json);
 carried.basis.manager_production_science={...strictScience,result:old,result_sha256:digest(old)};
 if(typeof carried.payload.snapshot_id==='string')carried.payload.snapshot_id=carried.payload.snapshot_id.replace(strict.fact_id,legacyId);
 await admin.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb)",[legacyId,row.occurred_at,row.source,JSON.stringify(carried)]);
 const byId=await req('GET',bp+'/'+legacyId);
 assert.equal(byId.statusCode,200,byId.body);
 const history=byId.json().item;
 assert.equal(history.basis.manager_nmin_historical_only,true);
 assert.deepEqual(history.basis.manager_production_science,carried.basis.manager_production_science);
 const latest=await req('GET',singlePath+'/versions/'+plan.fact_id+'/decision-bases');
 assert.equal(latest.statusCode,200,latest.body);
 assert.equal(latest.json().item.fact_id,legacyId);
 const reviewed=await req('GET',previewUrl);
 assert.equal(reviewed.statusCode,200,reviewed.body);
 const safe=reviewed.json().item.production_plan;
 assert.equal(safe.sources.production_basis.science_state,'SOURCE_CHANGED_REASSESSMENT_REQUIRED');
 assert.equal(safe.sources.production_science,null);
 assert.equal(safe.science_reference,undefined);
 assert.equal(safe.sources.current_science_preview.results.nitrogen.reason,'NMIN_CATALOG_VERSION_REQUIRED');
 assert.ok(!safe.source_bound_measure_templates.some((x:any)=>x.binding.science_candidate_id==='N_BASE_REFERENCE'));
 const rowCount=(await admin.query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n;
 const denied=await req('POST',mp,{request_id:'science-deny-historical-nmin-fop',expected_program_fact_id:plan.fact_id,basis_fact_id:legacyId,reason:'TEST_ONLY historic nitrogen cannot become current work',responsible_party:null,production_measure_template:'BASE_FERTILIZATION',science_candidate_id:'N_BASE_REFERENCE'});
 assert.equal(denied.statusCode,409,denied.body);
 assert.match(denied.body,/WORK_SCIENCE_SOURCE_CHANGED/);
 assert.equal((await admin.query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n,rowCount);
 scienceReadEnabled=false;
 assert.equal((await req('GET',bp+'/'+legacyId)).statusCode,403);
 scienceReadEnabled=true;
 // A new capture is a new source epoch; the in-memory test resolver must not
 // overwrite the exact historical source refs with a newer issued_at time.
 scienceEpoch=5;
 const afterUpgrade=await capture('science-nmin-strict-after-history',seedB);
 assert.equal(afterUpgrade.basis.manager_production_science.result.results.nitrogen.reason,'NMIN_CATALOG_VERSION_REQUIRED');
 assert.equal(afterUpgrade.basis.manager_nmin_historical_only,undefined);
 const reopenedLegacy=await req('GET',bp+'/'+legacyId);
 assert.equal(reopenedLegacy.statusCode,200,reopenedLegacy.body);
 assert.deepEqual(reopenedLegacy.json().item,history);
 proof('ADR_NMIN_NATIVE_PG_RETAINED_OLD_RESULT_CURRENT_FOP_DENIED_REVOKE_TEST_ONLY');
 grants.delete('READ_SHARED_RESOURCES');
 proof('ADR_FOP_NATIVE_PG_SCIENCE_REFERENCE_AUTO_CALC_CAPTURE_MEASURE_REVISION_TEST_ONLY');
 }

 { // Actual PG report reader; no injected scientific provider for this scenario.
 active=true;wrongGroup=false;scienceEnabled=false;scienceEpoch=0;
 for(const action of ['READ_FIELD_GEOMETRY','READ_SOIL_DOCUMENT','UPLOAD_SOIL_DOCUMENT','CONFIRM_SOIL_DOCUMENT','READ_PRODUCTION_INPUTS','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM'] as const)grants.add(action);
 const plan=(await req('GET',singlePath)).json().item;
 const pp=r2Path+'/seasons/'+single.season_id+'/production-inputs',bp=r2Path+'/decision-bases';
 const seed=(await req('GET',pp)).json().item.current.fact_id;
 const reportCsv=(n:number,pc:number)=>[
  csv.split('\n')[0],
  'n1,2026-01-01,1,1,0,30,nmin_n,'+n+',kg_N/ha,NMIN_CACL2_0_01M',
  'pk1,2026-01-01,1,1,0,10,p_al,30,mg_P2O5/100g_dry_soil,P_AL',
  'pk1,2026-01-01,1,1,0,10,p_cacl2,'+pc+',mg_P/kg_dry_soil,P_CACL2',
  'pk1,2026-01-01,1,1,0,10,k_cacl2,60,mg_K/kg_dry_soil,K_CACL2',''
 ].join('\n');
 const uploadReport=async(n:number,pc:number,previous?:any)=>{
  const r=await req('POST',soil,{...upload,document_id:'science-nutrient-report',original_name:'science-nutrients.csv',source_label:'TEST_ONLY report declarations',original_base64:Buffer.from(reportCsv(n,pc)).toString('base64'),previous_revision:previous?.revision??0,previous_original_sha256:previous?.original_sha256??null});
  assert.equal(r.statusCode,200,r.body);const d=r.json();
  const q=await req('POST',soil+'/science-nutrient-report/confirm',{revision:d.revision,candidate_sha256:d.candidate_sha256,confirm:true});assert.equal(q.statusCode,200,q.body);
  return {...d,confirmation_fact_id:q.json().confirmation_fact_id};
 };
 const body=(d:any,request_id:string)=>({program_id:plan.payload.program_id,program_fact_id:plan.fact_id,request_id,production_evidence:{seasonal_fact_id:seed,historical:[]},soil_report:{document_id:'science-nutrient-report',revision:d.revision,candidate_sha256:d.candidate_sha256}});
 const capture=async(d:any,request_id:string)=>{
   const x=await req('POST',bp,body(d,request_id));assert.equal(x.statusCode,200,x.body);return x.json().item;
 };
 const a=await uploadReport(40,1);
 const one=await capture(a,'adr-native-report-science-a'),s1=one.basis.manager_production_science;
 const checkReportPins=(pins:any[],doc:any)=>{
  const report=pins.slice(-3);
  assert.deepEqual(report.map((r:any)=>r.role),['manager_report.declared_support','nitrogen.soil','phosphorus_potassium.soil']);
  assert.ok(report.every((r:any)=>r.ref===doc.confirmation_fact_id&&r.sha256===doc.candidate_sha256));
  assert.deepEqual(pins.slice(0,-3).map((r:any)=>r.role),['independent.field_boundary','independent.knowledge_catalog','sowing.site']);
  assert.deepEqual(pins.slice(0,-3),s1.selection.slice(0,-3));
 };
 checkReportPins(s1.selection,a);
 assert.equal(s1.result.results.nitrogen.status,'NOT_EVALUATED');assert.equal(s1.result.results.phosphorus_potassium.status,'NOT_EVALUATED');
 assert.equal(s1.result.candidates.length,0);assert.equal(s1.result.action_authority,false);
 const oldPath=bp+'/'+one.fact_id;
 assert.deepEqual((await req('GET',oldPath)).json().item,one);
 const b=await uploadReport(60,3,a);
 assert.equal((await req('POST',bp,body(a,'adr-native-report-stale'))).statusCode,409);
 // A confirmed correction of the selected document automatically enters the
 // current read-only science preview, without replacing the retained Basis.
 const beforeCorrectionPreview=await cnt();
 const correctedPreview=await req('GET',singlePath+'?view=production-plan&fact_id='+plan.fact_id);
 assert.equal(correctedPreview.statusCode,200,correctedPreview.body);
 const correctedPlan=correctedPreview.json().item.production_plan;
 const corrected=correctedPlan.sources.current_science_preview;
 assert.equal(corrected.status,'CURRENT_REFERENCE_PREVIEW');
 assert.equal(corrected.soil_status,'CONFIRMED_REPORT_REVISION_UPDATED');
 assert.deepEqual(corrected.soil_report,{document_id:'science-nutrient-report',revision:b.revision,candidate_sha256:b.candidate_sha256});
 checkReportPins(corrected.science_selection,b);
 assert.equal(correctedPlan.sources.production_basis.basis_fact_id,one.fact_id);
 assert.deepEqual((await req('GET',oldPath)).json().item,one);
 assert.deepEqual(await cnt(),beforeCorrectionPreview);
 const two=await capture(b,'adr-native-report-science-b'),s2=two.basis.manager_production_science;
 checkReportPins(s2.selection,b);
 assert.notEqual(s1.input_sha256,s2.input_sha256);assert.notEqual(s1.result_sha256,s2.result_sha256);
 assert.equal(s2.result.candidates.length,0);assert.equal(s2.result.results.nitrogen.status,'NOT_EVALUATED');
 assert.equal(s2.result.results.phosphorus_potassium.status,'NOT_EVALUATED');
 assert.deepEqual((await req('GET',oldPath)).json().item,one);
 const beforeReads=await cnt();
 assert.deepEqual((await req('GET',bp+'/'+two.fact_id)).json().item,two);
 grants.delete('READ_SOIL_DOCUMENT');assert.equal((await req('GET',oldPath)).statusCode,403);
 assert.equal((await req('GET',bp+'/'+two.fact_id)).statusCode,403);
 assert.equal((await req('POST',bp,body(b,'adr-native-report-denied'))).statusCode,403);
 grants.add('READ_SOIL_DOCUMENT');assert.deepEqual(await cnt(),beforeReads);
 const o5=await req('GET',singlePath+'?view=production-plan&fact_id='+plan.fact_id);assert.equal(o5.statusCode,200,o5.body);
 assert.equal(o5.json().item.production_plan.science_reference.result.results.nitrogen.status,'NOT_EVALUATED');
 assert.ok(!o5.json().item.production_plan.source_bound_measure_templates.some((x:any)=>x.binding.science_candidate_id==='N_BASE_REFERENCE'||x.binding.science_candidate_id==='P_BASE_REFERENCE'));
 scienceEpoch=3;
 const mixed=await capture(b,'adr-native-report-science-mixed'),mixedScience=mixed.basis.manager_production_science;
 assert.deepEqual(mixedScience.selection.map((r:any)=>r.role),['sowing.site','independent.public_soil_grid_reference','manager_report.declared_support','nitrogen.soil','phosphorus_potassium.soil']);
 assert.equal(mixedScience.selection[0].ref,'science-3-partial-sowing-site');
 assert.ok(mixedScience.selection[1].ref.startsWith('sha256:'));
 assert.ok(mixedScience.selection.slice(2).every((r:any)=>r.ref===b.confirmation_fact_id&&r.sha256===b.candidate_sha256));
 assert.equal(mixedScience.regional_soil_context_sha256,digest(mixedScience.regional_soil_context));
 const scientificCutoff=mixed.basis.manager_production_evidence.result.decision_cutoff;
 assert.ok(mixedScience.regional_soil_context.records.every((r:any)=>r.retrieved_at>scientificCutoff&&r.retrieved_at<=mixed.basis.decision_time));
 assert.equal(mixedScience.result.results.nitrogen.status,'NOT_EVALUATED');
 assert.equal(mixedScience.result.results.phosphorus_potassium.status,'NOT_EVALUATED');
 const mixedPath=bp+'/'+mixed.fact_id,afterMixed=await cnt();
 assert.deepEqual((await req('GET',mixedPath)).json().item,mixed);
 assert.deepEqual((await req('GET',oldPath)).json().item,one);
 const regionalScope={tenant_id:t,project_id:p,group_id:g,field_id:f,season_id:'w1-single-season',zone_id:'science-fixture-zone'};
 const nativeRegional=await resolveCustomerNativeParameterSourcesV1({pool:runtime,scope:regionalScope,
  logical_time:mixed.basis.decision_time,bindings:[]});
 assert.equal(nativeRegional.regional_soil_context.status,'MODEL_ESTIMATE_CONTEXT_ONLY');
 assert.equal(nativeRegional.regional_soil_context.source,'ISRIC_SOILGRIDS_WCS');
 assert.equal(nativeRegional.regional_soil_context.license,'CC BY 4.0');
 assert.equal(nativeRegional.regional_soil_context.attribution,'ISRIC World Soil Information / SoilGrids');
 assert.equal(nativeRegional.regional_soil_context.documentation_url,'https://docs.isric.org/globaldata/soilgrids/wcs.html');
 assert.equal(nativeRegional.regional_soil_context.source_display_valid_until,
  (mixed.basis as any).manager_production_science.regional_soil_context.source_display_valid_until);
 assert.equal(nativeRegional.regional_soil_context.source_basis_fact_ref,mixed.fact_id);
 assert.equal(nativeRegional.regional_soil_context.records.length,7);
 assert.equal(nativeRegional.regional_soil_context.root_zone_equivalence,false);
 assert.equal(nativeRegional.regional_soil_context.action_authority,false);
 assert.ok(regionalBoundarySnapshot);
 await admin.query('UPDATE public.field_polygon_v1 SET updated_ts_ms=$3 WHERE tenant_id=$1 AND field_id=$2',
  [t,f,Number(regionalBoundarySnapshot.updated_ts_ms)+1]);
 const staleRegional=await resolveCustomerNativeParameterSourcesV1({pool:runtime,scope:regionalScope,
  logical_time:mixed.basis.decision_time,bindings:[]});
 assert.equal(staleRegional.regional_soil_context.status,'STALE_BOUNDARY');
 await admin.query('UPDATE public.field_polygon_v1 SET updated_ts_ms=$3 WHERE tenant_id=$1 AND field_id=$2',
  [t,f,Number(regionalBoundarySnapshot.updated_ts_ms)]);
 grants.delete('READ_SOIL_DOCUMENT');assert.equal((await req('GET',mixedPath)).statusCode,403);
 grants.add('READ_SOIL_DOCUMENT');assert.deepEqual(await cnt(),afterMixed);
 scienceEpoch=0;
 proof('ADR_FOP_NATIVE_PG_CONFIRMED_NPK_REPORT_SOURCE_READ_CORRECTION_REPLAY_REVOKE_TEST_ONLY');
 }


 { // Fractional-area rounding compares and persists one authoritative count.
  active=true;wrongGroup=false;historicalEnabled=true;scienceReadEnabled=true;assetW2Enabled=true;
  for(const grant of ['READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS','READ_FIELD_GEOMETRY','READ_PRODUCTION_INPUTS','READ_HISTORICAL_PRODUCTION','READ_SOIL_DOCUMENT','READ_SHARED_RESOURCES'] as const)grants.add(grant);
  const latest=(await req('GET',singlePath)).json().item;
  const edit=await req('PUT',singlePath,{...singleEdit,expected_fact_id:latest.fact_id,targets:{...latest.payload.targets,planned_area_ha:100.00001}});
  assert.equal(edit.statusCode,200,edit.body);
  const pfrac=edit.json().item,pv=singlePath+'?view=production-plan&fact_id='+pfrac.fact_id+'&history_season_id='+hs;
  const bp=r2Path+'/decision-bases',mp=singlePath+'/production-measures';
  const stock=await req('GET',r2Path+'/shared-resources');assert.equal(stock.statusCode,200,stock.body);
  const stockFact=stock.json().item.current.fact_id;
  const getPlan=async()=>{const r=await req('GET',pv);assert.equal(r.statusCode,200,r.body);assert.equal(r.json().item.fact_id,pfrac.fact_id);return r.json().item.production_plan;};
  const capture=async(request_id:string)=>{
   const preview=(await getPlan()).sources.current_science_preview;
   assert.equal(preview.status,'CURRENT_REFERENCE_PREVIEW');
   const c=await req('POST',bp,{program_id:pfrac.payload.program_id,program_fact_id:pfrac.fact_id,request_id,production_evidence:preview.selection,...(preview.soil_report?{soil_report:preview.soil_report}:{})});
   assert.equal(c.statusCode,200,c.body);
   return c.json().item;
  };
  const save=async(request_id:string,b:any)=>{const r=await req('POST',mp,{request_id,expected_program_fact_id:pfrac.fact_id,basis_fact_id:b.fact_id,
   production_measure_template:'SOWING',science_candidate_id:'SOWING_REFERENCE',responsible_party:null,reason:'TEST_ONLY fractional seed demand comparison',
   declared_work_window:{start_date:'2028-04-01',end_date:'2028-04-02'},resource_anchor_field_id:f,resource_source_fact_id:stockFact});
   assert.equal(r.statusCode,200,r.body);return r.json().item;};
  scienceEpoch=71;
  const oldBasis=await capture('fractional-legacy-basis'),old=await save('fractional-legacy-work',oldBasis);
  const oldDemand=old.draft.production_measure_summary.declared_quantity;
  assert.equal(old.draft.production_measure.seed_rate_seeds_per_ha,82500);
  assert.equal(oldDemand,100.00001*82500);
  assert.ok(oldDemand>8250000&&oldDemand<8250001);
  scienceEpoch=72;
  const freshBasis=await capture('fractional-reviewed-basis');
  const exact=freshBasis.basis.manager_production_science.result.candidates.find((x:any)=>x.candidate_id==='SOWING_REFERENCE');
  assert.equal(exact.details.seed_requirements.seeds,8250001);
  const beforeRead=await cnt(),proposal=await getPlan();
  assert.equal(proposal.sources.current_science_preview.candidates.find((x:any)=>x.candidate_id==='SOWING_REFERENCE').seed_requirement_seeds,8250001);
  assert.equal(proposal.source_bound_measure_templates.find((x:any)=>x.binding.science_candidate_id==='SOWING_REFERENCE').seed_requirement_seeds,8250001);
  const oldView=proposal.production_measures.find((x:any)=>x.fact_id===old.fact_id);
  assert.equal(oldView.summary.declared_quantity,oldDemand);
  const cmp=oldView.current_sowing_candidate_comparison;
  assert.equal(cmp.basis_fact_id,freshBasis.fact_id);
  assert.equal(cmp.resource_source_fact_id,stockFact);
  assert.deepEqual([cmp.seed_comparison.required_seeds,cmp.seed_comparison.actual_available_seeds,cmp.seed_comparison.actual_gap_seeds],[8250001,100000,8150001]);
  assert.deepEqual(await cnt(),beforeRead);
  const next=await save('fractional-reviewed-work',freshBasis);
  assert.equal(next.draft.production_measure_summary.declared_quantity,8250001);
  const pair=await getPlan();
  assert.equal(pair.production_measures.find((x:any)=>x.fact_id===old.fact_id).summary.declared_quantity,oldDemand);
  assert.equal(pair.production_measures.find((x:any)=>x.fact_id===next.fact_id).resource_comparison.seed_comparison.actual_gap_seeds,8150001);
  assert.deepEqual((await req('GET',bp+'/'+oldBasis.fact_id)).json().item,oldBasis);
  assert.equal(next.draft.action_authority,false);
  scienceEpoch=0;
  console.log('FOP_REVIEWED_SOWING_WHOLE_SEED_ACCOUNTING_EXACT_CANDIDATE_AND_SAVED_WORK_TEST_ONLY');
 }

 // V1.1 S1: first field reservation uses pre-authorized directory rights, never an automatic grant.
 firstFieldMode=true;firstReadAuthorized=true;active=true;allowCreate=true;wrongGroup=false;inventoryMode='normal';
 assert.deepEqual((await req('GET',base)).json(),{ok:true,fields:[]});
 assert.equal((await req('POST',base,{field_id:'unreserved-target',name:'not reserved'})).statusCode,403);
 const beforeFirst=await admin.query('SELECT count(*)::int AS n FROM public.field_index_v1 WHERE tenant_id=$1 AND field_id=$2',[t,firstField]);assert.equal(beforeFirst.rows[0].n,0);
 const firstBody={name:'TEST_ONLY first farm field',area_ha:null};
 const firstCreate=await req('POST',base,firstBody);assert.equal(firstCreate.statusCode,200,firstCreate.body);assert.equal(firstCreate.json().field_id,firstField);assert.equal(firstCreate.json().field_access_grant_issued,false);
 const firstReplay=await req('POST',base,firstBody);assert.equal(firstReplay.statusCode,200,firstReplay.body);assert.equal(firstReplay.json().idempotent_replay,true);
 allowCreate=false;
 const firstList=await req('GET',base);assert.equal(firstList.statusCode,200,firstList.body);assert.deepEqual(firstList.json().fields.map((x:any)=>x.field_id),[firstField]);
 const firstGeometry=await req('GET',base+'/'+firstField+'/geometry');assert.equal(firstGeometry.statusCode,200,firstGeometry.body);assert.equal(firstGeometry.json().geometry,null);
 assert.equal((await req('GET',base+'/'+f+'/geometry')).statusCode,403);
 assert.equal((await req('POST',base,{name:'second attempt'})).statusCode,403);
 firstReadAuthorized=false;assert.equal((await req('GET',base+'/'+firstField+'/geometry')).statusCode,403);assert.deepEqual((await req('GET',base)).json(),{ok:true,fields:[]});
 proof('V11_FIRST_FIELD_RESERVED_ID_INDEPENDENT_DIRECTORY_READ_REVOKE_TEST_ONLY');
 }finally{await app.close();await runtime.end();await admin.end();}
