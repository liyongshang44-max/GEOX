// Real ordinary Manager host / native read authority with no autonomous
// runtime composition. Dedicated disposable in-process test DB; no PG,
// actual source, service identity or simulator job created by this test.
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {createHash} from 'node:crypto';
import {customerWorkspaceProfile,customerWorkspaceDirectory,issuer} from '../../../scripts/product/e2e01/contract.mjs';
import {localCustomerRouteDenialV1,registerManagerLocalCustomerHostV1,composeLocalCustomerAutonomousTrialV1} from '../../../scripts/product/e2e01/manager-local-customer-host.mjs';
import {ManagerAuthorityErrorV1} from '../src/auth/manager_authority_v1.ts';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('ordinary current Plan readiness can be read; no independent runtime means every START/STOP is denied without journals', {skip:!pg,timeout:45000},async t=>{
 const {PGlite}=await import(pg),db=new PGlite(),app=Fastify();
 t.after(async()=>{await app.close();await db.close();});
 const now=Date.now(),subject='55555555-5555-5555-5555-555555555555',token='TEST_ONLY-normal-manager-current-read';
 let owner={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'TEST_ONLY ordinary readiness',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'TEST_ONLY-readiness-owner',expires_at:new Date(now+600000).toISOString(),field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM']};
 const readPolicy=()=>owner,customer=customerWorkspaceProfile(owner,subject),field_id=customer.field_id,program_id='TEST_ONLY-readiness-plan',program_fact_id='TEST_ONLY-readiness-plan-version',scope={...customer.scope,field_id};
 await db.exec('CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);');
 await db.query('INSERT INTO public.field_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,scope.project_id,scope.group_id,field_id]);
 await db.query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',[program_fact_id,new Date(now-1000).toISOString(),'manager/field-program/v1',JSON.stringify({type:'field_program_v1',payload:{...scope,program_id,season_id:'TEST_ONLY-readiness-season',crop_code:'SOYBEAN',status:'DRAFT',created_ts:now-1000,updated_ts:now-1000,goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'}}})]);
 const query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={query,connect:async()=>({query,release(){}})};
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(credential,tenant){if(credential!==token||JSON.stringify(tenant)!==JSON.stringify(customer.tenantRef))throw new ManagerAuthorityErrorV1(401,'MANAGER_CREDENTIAL_REQUIRED');return credential;},
  authorize(){return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:customer.tenantRef,membership_ref:customer.membershipRef,membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:createHash('sha256').update(token).digest('hex'),valid_until:new Date(now+300000).toISOString()};},
  authorizeResource(){throw Error('unexpected create');},invalidate(){}};
 const grants=customerWorkspaceDirectory(readPolicy,customer,async f=>(await query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',[scope.tenant_id,scope.project_id,scope.group_id,f])).rows.length===1);
 const trial=composeLocalCustomerAutonomousTrialV1({customer,pool});assert.equal(trial,undefined);
 app.addHook('onRequest',async(req,reply)=>{const denial=localCustomerRouteDenialV1({method:req.method,path:req.raw.url,customer,readPolicy,trial});if(denial)return reply.code(403).send({ok:false,error:denial});});
 registerManagerLocalCustomerHostV1(app,pool,{customer,readPolicy,subject,identity,grants,autonomousProductTrial:trial});await app.ready();
 const uri='/api/v1/manager/fields/'+field_id+'/programs/'+program_id+'/autonomous-trial';
 const call=(method,url=uri,payload,auth=token)=>app.inject({method,url,headers:auth?{authorization:'Bearer '+auth}:{},...(payload?{payload}:{})});
 const response=await call('GET');assert.equal(response.statusCode,200,response.body);
 const p=response.json().item;assert.equal(p.program_fact_id,program_fact_id);assert.equal(p.state,'NOT_ADMITTED');assert.equal(p.reason,'INDEPENDENT_REFERENCE_SERVICE_DELEGATION_REQUIRED');
 assert.equal(p.readiness_only,true);assert.equal(p.background_running,false);assert.equal(p.eligible,false);assert.equal(p.checkpoint,null);assert.equal(p.valid_until_ms,null);assert.equal(p.max_model_operations,0);assert.equal(p.max_model_water_m3,0);assert.equal(p.physical_execution,false);assert.equal(p.action_authority,false);assert(p.next_suggested_check_at_ms>p.readiness_checked_at_ms);
 for(const intent of [{action:'START',program_fact_id,confirm_simulation:true},{action:'STOP',program_fact_id}])assert.equal((await call('POST',uri,intent)).statusCode,403);
 assert([401,403].includes((await call('GET',uri,undefined,'')).statusCode));assert.equal((await call('GET',uri.replace(field_id,'foreign-field'))).statusCode,403);
 owner={...owner,revision:2,field_grants:['READ_FIELD_GEOMETRY']};assert.equal((await call('GET')).statusCode,403);
 assert.deepEqual((await db.query('SELECT fact_id FROM public.facts')).rows,[{fact_id:program_fact_id}]);
 assert.equal((await db.query("SELECT count(*)::int n FROM public.facts WHERE source LIKE 'fop/%'")).rows[0].n,0);
});
