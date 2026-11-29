// Private-runner TEST_ONLY integration. Real FDW/Keycloak identity, native Manager
// authority and PostgreSQL readers; controlled inputs are not customer science.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import type {Pool} from 'pg';
import type {FastifyInstance} from 'fastify';
import {composeCustomerNativeRuntimeV1} from '../src/runtime/twin_runtime/customer_native_runtime_composer_v1.js';
import {persistCustomerNativeRuntimeTestOnlyV1} from '../src/persistence/twin_runtime/postgres_customer_native_runtime_repository_v1.js';
import {PostgresMcftFieldTwinReadApiV1} from '../src/services/mcft_field_twin_read_api_v1.js';
import type {CustomerScalarRuntimeConfigV1} from '../src/domain/twin_runtime/customer_scalar_runtime_config_v1.js';
import {createOwnerPolicyNativeTwinComposition} from '../../../scripts/product/t14/owner-policy-composition.mjs';
import {validatePolicy} from '../../../scripts/product/e2e01/contract.mjs';
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export async function prepareT14RealIdentityJoint(input:{app:FastifyInstance;pool:Pool;scope:{tenant_id:string;project_id:string;group_id:string;field_id:string};subject:string;actorId:string;mappingVersion:string;directory:string;realManager:any;adrStatePath:string}){
 assert.equal(process.env.GITHUB_REPOSITORY,'liyongshang44-max/farm-decision-workspace');
 assert.equal(process.env.GEOX_REAL_MANAGER_INTEGRATION,'1');assert.equal(process.env.P6_TEST_ONLY,'1');
 const {app,pool,realManager}=input;
 const scope={...input.scope,season_id:'test_identity_season',zone_id:'test_identity_zone'};
 const chain='test:real-identity-'+randomUUID().replaceAll('-','');
 const url='/api/v1/manager/fields/'+scope.field_id+'/customer-native-twin';
 const policyPath=join(input.directory,'t14-isolated-owner-policy.json');
 const start=new Date(Math.ceil(Date.now()/3600000)*3600000).toISOString();
 const begin=new Date(Date.parse(start)-3600000).toISOString();
 const end=new Date(Date.parse(start)+75*3600000).toISOString();
 const param=(value:string,definition:string)=>({value,definition,source_ref:'test:identity-'+definition});
 const config:CustomerScalarRuntimeConfigV1={schema_version:'mcft_customer_scalar_runtime_config_v1',test_only:true,scope,effective_from:begin,effective_until:end,crop_stage_code:'TEST_STAGE',crop_context_ref:'test:identity-crop',kc_decimal:'1.000000',support:{kind:'SINGLE_EFFECTIVE_ROOT_ZONE',soil_type:'synthetic-homogeneous',support_ref:'test:identity-root'},hydraulic:{root_depth_mm:param('400.000000','root-depth'),field_capacity_fraction:param('0.280000','fc'),wilting_point_fraction:param('0.100000','pwp'),saturation_fraction:param('0.440000','sat')},dynamics:{runoff_fraction:'0.100000',drainage_coefficient_per_hour:'0.200000',structural_process_stddev_mm_per_hour:'0.100000',rainfall_relative_stddev:'0.100000',crop_et_relative_stddev:'0.100000',executed_irrigation_relative_stddev:'0.100000'},dynamics_source_ref:'test:identity-dynamics',parameter_uncertainty:'UNKNOWN_NOT_PROPAGATED'};
 // Explicit isolated Owner grant under CTO identity-integration authorization.
 // This is not a signed customer license, production grant or scientific permit.
 const grant={decision:'AUTHORIZE_TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY',status:'ACTIVE',test_only:true,production_authorized:false,approval_ref:'test:cto-t14-identity-integration',actor_id:input.actorId,mapping_version:input.mappingVersion,scope,runtime_chain_id:chain,valid_from:new Date().toISOString(),valid_until:new Date(Date.now()+600000).toISOString()};
 const policy={schema:'geox.local-owner-land-grants.e2e01.v1',decision:'AUTHORIZE_BOUNDED_MANAGER_INTEGRATION',subject:input.subject,revision:1,phase:'FIELD',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY'],customer_native_twin_display:grant};
 await writeFile(policyPath,JSON.stringify(policy),{mode:0o600,flag:'wx'});
 const readPolicy=()=>validatePolicy(JSON.parse(requireRead(policyPath,'utf8')),input.subject);
 const readApi=new PostgresMcftFieldTwinReadApiV1(pool);
 const composition=createOwnerPolicyNativeTwinComposition({readPolicy,readApi,subject:input.subject});
 let originalToken:string|undefined,initial:any,final:any,initialRef:any,finalRef:any,businessSnapshot:string|undefined;
 // Keep the real JWT only in memory, solely for an actual expiry-denial probe.
 app.addHook('onRequest',async req=>{if(req.url===url&&!originalToken){const t=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];if(t)originalToken=t;}});
 async function snapshot(){
  const facts=(await pool.query('SELECT fact_id,record_json FROM public.facts ORDER BY fact_id')).rows;
  const journal=(await pool.query('SELECT * FROM geox_manager_v1.field_native_assessment_p3p_v1 ORDER BY analysis_id')).rows;
  return hash({facts,journal,adr:hash(await readFile(input.adrStatePath,'utf8'))});
 }
 async function produce(previous:any,previousRef:any,issue:string){
  const from=new Date(Date.parse(issue)-3600000).toISOString();
  const forcing=Array.from({length:72},(_,i)=>({horizon_hour:i+1,interval_start:new Date(Date.parse(issue)+i*3600000).toISOString(),interval_end:new Date(Date.parse(issue)+(i+1)*3600000).toISOString(),target_time:new Date(Date.parse(issue)+(i+1)*3600000).toISOString(),precipitation_assumption_mm:'0.000000',et0_assumption_mm:'0.100000',crop_stage_code:config.crop_stage_code,kc:config.kc_decimal,weather_source_ref:'test:identity-rain-'+i,et0_source_ref:'test:identity-et0-'+i,issued_at:issue,available_at:issue}));
  const run=await composeCustomerNativeRuntimeV1({pool,boundary:{scope,slot_id:'O00',logical_time:issue,scheduler_wall_clock_observed_at:issue,interval_seconds:3600},bindings:[],customer_config:config,initialization:previous?{kind:'CONTINUATION',previous}:{kind:'WEAK_BOOTSTRAP'},historical:{interval_start:from,interval_end:issue,available_at:issue,rainfall_mm:'0.000000',et0_mm:'1.000000',rainfall_source_ref:'test:identity-historical-rain',et0_source_ref:'test:identity-historical-et0',irrigation_zero_source_ref:'test:identity-zero-irrigation'},future:forcing});
  const old=process.env.MCFT_I1_TEST_ONLY;process.env.MCFT_I1_TEST_ONLY='1';
  try{return await persistCustomerNativeRuntimeTestOnlyV1({pool,scope,runtime_chain_id:chain,state:run.state,forecast:run.forecast,parameter_sources:run.parameter_source_resolution,selected_evidence_refs:run.selected_evidence_refs,previous_state_record_ref:previousRef?.object_ref??null,previous_state_record_hash:previousRef?.object_hash??null});}finally{if(old===undefined)delete process.env.MCFT_I1_TEST_ONLY;else process.env.MCFT_I1_TEST_ONLY=old;}
 }
 async function read(){const r=await realManager.request('GET',url);assert.equal(r.statusCode,200,r.body);return r.json();}
 async function show(page:any,expected:any,phase:string){
  await page.getByRole('button',{name:'历史观测',exact:true}).click();
  const wait=page.waitForResponse((r:any)=>r.url()===realManager.origin+url&&r.request().method()==='GET');
  await page.getByRole('button',{name:'读取原生72小时水分预测',exact:true}).click();const response=await wait;assert.equal(response.status(),200,await response.text());
  const x=await response.json();assert.deepEqual(x.native.forecast,expected.native.forecast);assert.deepEqual(x.native.state_record,expected.native.state_record);assert.deepEqual(x.native.forecast_record,expected.native.forecast_record);
  assert.equal(await page.getByRole('img',{name:'72小时根区储水量预测及原生上下界，单位毫米'}).count(),1);
  assert.equal(await page.locator('svg path').count(),3);
  await mkdir('acceptance-output',{recursive:true});await page.screenshot({path:'acceptance-output/T14_REAL_MANAGER_'+phase+'.png',fullPage:true});
 }
 async function beforeRestart(page:any){
  initialRef=await produce(null,null,start);const before=await snapshot();initial=await read();const source=await readApi.readCustomerNative({scope,runtime_chain_id:chain});
  assert.deepEqual(initial.native.forecast,source.forecast);assert.deepEqual(initial.native.state_record,source.state_record);await show(page,initial,'INITIAL');assert.equal(await snapshot(),before);
  for(const change of [{status:'REVOKED'},{actor_id:'other'},{scope:{...scope,tenant_id:'other'}},{valid_until:new Date(0).toISOString()}]){await writeFile(policyPath,JSON.stringify({...policy,customer_native_twin_display:{...grant,...change}}));assert.equal((await realManager.request('GET',url)).statusCode,403);}
  for(const change of [{scope:{...scope,season_id:'wrong-season'}},{scope:{...scope,zone_id:'wrong-zone'}},{runtime_chain_id:'test:wrong-identity-chain'}]){await writeFile(policyPath,JSON.stringify({...policy,customer_native_twin_display:{...grant,...change}}));assert.equal((await realManager.request('GET',url)).statusCode,404);}
  await writeFile(policyPath,JSON.stringify(policy));
  assert.ok([403,404].includes((await realManager.request('GET',url.replace(scope.field_id,'unauthorized-field'))).statusCode));
  assert.equal(await snapshot(),before);
  finalRef=await produce(initial.native.state,initial.native.state_record,new Date(Date.parse(start)+3600000).toISOString());
  final=await read();const next=await readApi.readCustomerNative({scope,runtime_chain_id:chain});assert.deepEqual(final.native.forecast,next.forecast);assert.deepEqual(final.native.forecast_record,next.forecast_record);assert.equal(final.native.previous_state_record_ref,initial.native.state_record.object_ref);
  await show(page,final,'CONTINUATION');businessSnapshot=await snapshot();
 }
 async function afterRestart(page:any){
  const before=businessSnapshot;await show(page,final,'AFTER_KEYCLOAK_RESTART');assert.deepEqual((await read()).native.forecast,final.native.forecast);assert.equal(await snapshot(),before);
  assert.ok(originalToken);const claims=JSON.parse(Buffer.from(originalToken.split('.')[1],'base64url').toString());
  const wait=claims.exp*1000-Date.now()+1500;assert.ok(Number.isFinite(wait)&&wait<90000,'SHORT_LIVED_REAL_IDENTITY_REQUIRED');
  if(wait>0)await new Promise(ok=>setTimeout(ok,wait));
  const expired=await app.inject({url,headers:{authorization:'Bearer '+originalToken}});assert.ok([401,403].includes(expired.statusCode),'EXPIRED_REAL_KEYCLOAK_IDENTITY_NOT_DENIED');originalToken=undefined;
  assert.equal(await snapshot(),before);
  const receipt={schema_version:'T14_REAL_IDENTITY_JOINT_V1',status:'PASS_T10_T14_REAL_KEYCLOAK_FDW_MANAGER_RESTART_TEST_ONLY',geox_head:processHead(),fdw_core_head:'526138b81d35688b28c9184d665b6e972899a0c0',adr_head:'a7a058a6d4b6cce97727af3553cc21d9d79d572b',identity_proof:'REAL_KEYCLOAK_OIDC_JWT_INTROSPECTION_FDW_GATEWAY_AND_ADAPTER',initial_state_ref:initialRef.state_record,continuation_state_ref:finalRef.state_record,initial:initial.native,continuation:final.native,expired_identity_status:expired.statusCode,owner_policy_sha256:hash(policy),business_snapshot_sha256:before,restart_readback_unchanged:true,test_only:true,production_authorized:false};
  await writeFile('acceptance-output/T14_REAL_IDENTITY_JOINT.json',JSON.stringify(receipt,null,2));console.log('PASS T14_REAL_KEYCLOAK_FDW_NATIVE_FORECAST_AND_RESTART_TEST_ONLY');
 }
 return {composition,beforeRestart,afterRestart};
}
import {readFileSync as requireRead} from 'node:fs';
import {execFileSync} from 'node:child_process';
const processHead=()=>execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
