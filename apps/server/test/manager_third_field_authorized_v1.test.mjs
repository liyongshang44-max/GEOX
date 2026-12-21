// TEST_ONLY: native Manager routes with an explicit, synthetic directory.
// This does not provision any customer grant or claim the local two-field host supports three.
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {createManagerAuthorizerV1} from '../src/auth/manager_authority_v1.ts';
import {registerManagerLandInventoryV1} from '../src/routes/manager_land_inventory_v1.ts';
import {registerManagerDecisionWorkbenchV1} from '../src/routes/manager_decision_workbench_v1.ts';

const modulePath=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('existing native directory and plan routes support an explicitly authorized third field; revocation removes both', {skip:!modulePath},async t=>{
 const {PGlite}=await import(pathToFileURL(modulePath).href),db=new PGlite(),app=Fastify();
 t.after(async()=>{await app.close();await db.close();});
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={query,connect:async()=>({query,release(){}})};
 await db.exec(`
 CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,status text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint);
 CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint);
 INSERT INTO field_index_v1 VALUES
 ('t','p','g','a','TEST_ONLY A',NULL,10,NULL,'ACTIVE',1),('t','p','g','b','TEST_ONLY B',NULL,10,NULL,'ACTIVE',1),
 ('t','p','g','c','TEST_ONLY C',NULL,10,NULL,'ACTIVE',1),('other','p','g','alien','TEST_ONLY ALIEN',NULL,1,NULL,'ACTIVE',1);
 INSERT INTO field_season_index_v1 VALUES('t','c','season-c','TEST_ONLY 玉米','CORN',CURRENT_DATE-1,CURRENT_DATE+30,'ACTIVE',1,1);
 `);
 const now=Date.now(),issuer='fixture-idp',ref=id=>({issuer,id,version:'v1'}),tenant=ref('tenant'),membership=ref('membership');
 const assertion={issuer,subject:'fixture-manager',principal_kind:'HUMAN',canonical_tenant_ref:tenant,membership_ref:membership,membership_status:'ACTIVE',mapping_version:'v1',credential_ref:'a'.repeat(64),valid_until:new Date(now+45000).toISOString()};
 const common={...assertion,status:'ACTIVE',source_ref:ref('directory'),checked_at:new Date(now).toISOString()};
 const approvals=new Map(['a','b','c'].map(f=>[f,new Set(['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM',...(f==='c'?['WRITE_FIELD_PROGRAM']:[])])]));
 const land=(f,action)=>({...common,source_ref:ref('grant-'+f),actor_id:'fixture-manager',tenant_id:'t',project_id:'p',group_id:'g',field_id:f,action});
 const authority=createManagerAuthorizerV1({
  issuer,canonicalTenantRef:tenant,clock:()=>now,identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){assert.equal(token,'TEST_ONLY');return assertion;},authorize(){return assertion;},authorizeResource(){throw Error('NOT_AUTHORIZED');},invalidate(){}},
  async resolveLandGrant({field_id,action}){return approvals.get(field_id)?.has(action)?land(field_id,action):null;},
  async resolveLandInventory(){return {...common,purpose:'LIST_MANAGED_FIELDS',grants:[...approvals].filter(([,a])=>a.has('READ_FIELD_GEOMETRY')).map(([f])=>land(f,'READ_FIELD_GEOMETRY'))};}
 });
 registerManagerLandInventoryV1(app,pool,authority);
 registerManagerDecisionWorkbenchV1(app,pool,authority);
 const base='/api/v1/manager/fields';
 const req=async(method,url,payload,status=200)=>{
  const r=await app.inject({method,url,headers:{authorization:'Bearer TEST_ONLY'},...(payload?{payload}:{})});
  assert.equal(r.statusCode,status,r.body);return r.json();
 };
 assert.deepEqual((await req('GET',base)).fields.map(f=>f.field_id).sort(),['a','b','c']);
 const draft={request_id:'p-third',season_id:'season-c',crop_code:'CORN',name:'TEST_ONLY 第三田原计划',goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},targets:{yield_kg_per_ha:null,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null};
 await req('GET',base+'/alien/programs',undefined,403);
 await req('POST',base+'/b/programs',draft,403);
 const saved=(await req('POST',base+'/c/programs',draft)).item;
 const programs=base+'/c/programs';
 assert.equal((await req('GET',programs)).item.programs[0].fact_id,saved.fact_id);
 approvals.delete('c');
 assert.deepEqual((await req('GET',base)).fields.map(f=>f.field_id).sort(),['a','b']);
 await req('GET',programs,undefined,403);
 await req('POST',programs,{...draft,request_id:'p-revoked'},403);
 assert.equal((await db.query("SELECT count(*)::int AS n FROM facts WHERE source='manager/field-program/v1'")).rows[0].n,1);
});

test('local customer gateway predicates and live leased directory read an existing third-field plan without admitting writes',{skip:!modulePath},async t=>{
 const {customerWorkspaceProfile,customerWorkspaceDirectory,customerWorkspaceLiveRoute,customerWorkspaceStructuralRoute,issuer,hash}=await import('../../../scripts/product/e2e01/contract.mjs');
 const {createManagerProgramV1}=await import('../src/domain/program/manager_field_program_v1.ts');
 const {PGlite}=await import(pathToFileURL(modulePath).href),db=new PGlite(),app=Fastify();
 t.after(async()=>{await app.close();await db.close();});
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={query,connect:async()=>({query,release(){}})};
 const now=Date.now(),expires=new Date(now+3600000).toISOString();
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', actions=['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM'];
 const basePolicy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,
  farm_name:'GEOX Independent Test Farm',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:actions,approval_ref:'fixture-owner',expires_at:expires};
 const a=customerWorkspaceProfile(basePolicy,subject).field_id;
 const b='field_customer_'+hash('geox.customer.secondary.v1|'+a.slice('field_customer_'.length)).slice(0,32);
 const c='field_customer_'+'c'.repeat(32);
 let policy={...basePolicy,r2_farm_scope:{farm_id:'fixture-farm',revision:1,status:'ACTIVE',approval_ref:'fixture-farm-grant',valid_until:expires,field_ids:[a,b],
  second_access:{status:'ACTIVE',actions:actions.slice(0,2),approval_ref:'fixture-b-grant',valid_until:expires}},
  r2_independent_farm_setup:{mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'fixture-setup-grant',valid_until:expires,actions:['CONFIRM_FARM_DIRECTORY']},
  r2_additional_field_reads:[{field_id:c,farm_id:'fixture-farm',status:'ACTIVE',approval_ref:'fixture-c-grant',valid_until:expires}]};
 const profile=customerWorkspaceProfile(policy,subject),gsc=profile.scope,scope=[gsc.tenant_id,gsc.project_id,gsc.group_id];
 await db.exec(`
 CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,status text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint);
 CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint);`);
 for(const fid of [a,b,c])await query("INSERT INTO field_index_v1 VALUES($1,$2,$3,$4,$4,NULL,10,NULL,'ACTIVE',1)",[...scope,fid]);
 await query("INSERT INTO field_season_index_v1 VALUES($1,$2,'existing','TEST_ONLY','CORN',CURRENT_DATE-1,CURRENT_DATE+10,'ACTIVE',1,1)",[gsc.tenant_id,c]);
 // Seed an already registered, correctly scoped plan via the native fact writer;
 // the TEST_ONLY manager under test never receives the fixture writer's grant.
 const seed=await createManagerProgramV1({query},{...gsc,field_id:c,actor_id:'fixture-plan-writer',grant_source_ref:{issuer:'fixture',id:'fixture-plan-writer',version:'1'}},{
  request_id:'seed-existing',season_id:'existing',name:'TEST_ONLY 第三田已有计划',crop_code:'CORN',
  goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},
  targets:{yield_kg_per_ha:null,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null},()=>{});
 const registry={async relation(){return {ref:{id:'fixture-registry',version:'1'},value:{second_read:true,second_initial_write:false}};}};
 const read=()=>policy;
 const directory=customerWorkspaceDirectory(read,profile,async fid=>(await query("SELECT 1 FROM field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4",[...scope,fid])).rows.length===1,()=>now,registry);
 let unrelated=false;
 const assertion=()=>({issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,membership_ref:unrelated?{...profile.membershipRef,id:'other-member'}:profile.membershipRef,membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:hash('fixture-token'),valid_until:expires});
 const authority=createManagerAuthorizerV1({issuer,canonicalTenantRef:profile.tenantRef,clock:()=>now,...directory,identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){assert.equal(token,'TEST_ONLY');return {};},authorize:assertion,authorizeResource(){throw Error('NOT_AUTHORIZED');},invalidate(){}}});
 app.addHook('onRequest',async(req,reply)=>{
  if(!customerWorkspaceStructuralRoute(req.method,req.raw.url,a,b,true,profile.additional_field_ids)||!customerWorkspaceLiveRoute(req.method,req.raw.url,profile,read,()=>now))return reply.code(403).send({ok:false});
 });
 registerManagerLandInventoryV1(app,pool,authority);
 registerManagerDecisionWorkbenchV1(app,pool,authority);
 const base='/api/v1/manager/fields',url=base+'/'+c+'/programs';
 const get=(pathname,method='GET')=>app.inject({url:pathname,method,headers:{authorization:'Bearer TEST_ONLY'}});
 assert.deepEqual((await get(base)).json().fields.map(f=>f.field_id).sort(),[a,b,c].sort());
 let r=await get(url);assert.equal(r.statusCode,200,r.body);assert.equal(r.json().item.programs[0].fact_id,seed.fact_id);
 assert.equal((await get(url,'POST')).statusCode,403);
 unrelated=true;assert.equal((await get(url)).statusCode,403);unrelated=false;
 policy={...policy,revision:2,r2_additional_field_reads:policy.r2_additional_field_reads.map(x=>({...x,status:'REVOKED'}))};
 assert.deepEqual((await get(base)).json().fields.map(f=>f.field_id).sort(),[a,b].sort());
 assert.equal((await get(url)).statusCode,403);
 assert.equal((await get(base+'/'+a+'/programs')).statusCode,200);
});
