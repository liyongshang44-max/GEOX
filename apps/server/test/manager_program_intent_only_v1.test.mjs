import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {createManagerAuthorizerV1} from '../src/auth/manager_authority_v1.ts';
import {registerManagerFieldCommandsV1} from '../src/routes/manager_field_commands_v1.ts';
import {registerManagerDecisionWorkbenchV1} from '../src/routes/manager_decision_workbench_v1.ts';
import {registerManagerAutonomousProductTrialV1} from '../src/routes/manager_autonomous_product_trial_v1.ts';
import {readCurrentManagerProgramV1,readExactManagerProgramV1,listManagerProgramInputsV1} from '../src/domain/program/manager_field_program_v1.ts';
import {customerWorkspaceProfile,customerWorkspaceDirectory,issuer,hash} from '../../../scripts/product/e2e01/contract.mjs';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('ordinary authorized manager persists intent without dates, actual season or authority, and binds same identity once to a real period',{skip:!pg},async t=>{
 const app=Fastify(),{PGlite}=await import(pathToFileURL(pg).href),db=new PGlite();
 t.after(async()=>{await app.close();await db.close();});
 await db.exec(`
 CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,geojson_json jsonb,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id,season_id));`);
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={query,connect:async()=>({query,release(){}})};
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',expires=new Date(Date.now()+3600000).toISOString();
 let policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'TEST_ONLY intent farm',revision:1,status:'ACTIVE',create_status:'ACTIVE',
 field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','UPDATE_FIELD','CREATE_PLANNED_SEASON','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS'],approval_ref:'intent-test-owner',expires_at:expires};
 const profile=customerWorkspaceProfile(policy,subject),field=profile.field_id,scope=Object.values(profile.scope);
 let wrongMembership=false;
 const dirs=customerWorkspaceDirectory(()=>policy,profile,async fid=>(await query('SELECT 1 FROM field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',[...scope,fid])).rows.length===1);
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){assert.equal(token,'TEST_ONLY');return {};},
 authorize:()=>({issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,membership_ref:wrongMembership?{...profile.membershipRef,id:'wrong'}:profile.membershipRef,membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:hash('intent-test'),valid_until:expires}),authorizeResource(){return {};},invalidate(){}};
 const authorizer=createManagerAuthorizerV1({issuer,canonicalTenantRef:profile.tenantRef,...dirs,identity});
 registerManagerFieldCommandsV1(app,pool,authorizer);
 registerManagerDecisionWorkbenchV1(app,pool,authorizer);
 registerManagerAutonomousProductTrialV1(app,pool,authorizer);
 const base='/api/v1/manager/fields',path=base+'/'+field+'/programs';
 const req=(method,url,payload)=>app.inject({method,url,...(payload===undefined?{}:{payload}),headers:{authorization:'Bearer TEST_ONLY'}});
 const code=async(method,url,payload,status)=>{const r=await req(method,url,payload);assert.equal(r.statusCode,status,r.body);return r.json();};
 await code('POST',base,{name:'TEST_ONLY new field'},200);
 const body={intent_only:true,request_id:'intent-test-request',name:'Production objective',crop_code:'CORN',
 goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},
 targets:{yield_kg_per_ha:null,seasonal_irrigation_mm:null,planned_area_ha:1},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null};
 const saved=(await code('POST',path,body,200)).item,p=saved.payload;
 assert.equal(p.status,'INTENT_ONLY');assert.equal(p.action_authority,false);assert.equal(p.production_eligible,false);assert.equal(p.field_id,field);assert.equal(Object.hasOwn(p,'season_id'),false);
 const actualPath=path+'/'+p.program_id;
 const count=async(type)=>(await query("SELECT count(*)::int n FROM facts WHERE record_json->>'type'=$1",[type])).rows[0].n;
 assert.equal(await count('field_program_intent_only_v1'),1);assert.equal(await count('field_program_v1'),0);assert.equal(await count('field_season_upserted_v1'),0);
 assert.equal((await query('SELECT count(*)::int n FROM field_season_index_v1')).rows[0].n,0);
 assert.deepEqual((await query("SELECT DISTINCT record_json->>'type' AS type FROM facts ORDER BY type")).rows.map(x=>x.type),["field_created_v1","field_program_intent_only_v1"]);
 const catalog=(await code('GET',path,undefined,200)).item;assert.deepEqual(catalog.pending_intents.map(x=>x.fact_id),[saved.fact_id]);assert.deepEqual(catalog.programs,[]);assert.deepEqual(catalog.seasons,[]);
 const a=await authorizer.authorize('TEST_ONLY',field,'READ_FIELD_PROGRAM');
 assert.deepEqual((await listManagerProgramInputsV1({query},a)).programs,[]);
 await assert.rejects(readCurrentManagerProgramV1({query},a,p.program_id),/NOT_FOUND/);await assert.rejects(readExactManagerProgramV1({query},a,p.program_id,saved.fact_id),/NOT_FOUND/);
 await code('GET',actualPath,undefined,404);await code('GET',actualPath+'?view=production-plan&fact_id='+saved.fact_id+'',undefined,404);
 await code('GET',actualPath+'/versions/'+saved.fact_id,undefined,404);
 await code('GET',actualPath+'/autonomous-trial',undefined,404);
 await code('POST',actualPath+'/autonomous-trial',{action:'START',program_fact_id:saved.fact_id,confirm_simulation:true},404);
 await code('POST',path,body,409);await code('POST',path,{...body,season_id:'fake'},400);
 await code('PUT',base+'/other-field/programs/'+p.program_id,{bind_intent:true,expected_fact_id:saved.fact_id,season_id:'s'},403);
 wrongMembership=true;await code('GET',path,undefined,403);wrongMembership=false;
 const binding={bind_intent:true,expected_fact_id:saved.fact_id,season_id:'test-real-season',create_planned_season:true,planned_season_period:{start_date:'2027-02-01',end_date:'2027-10-01'}};
 await code('PUT',actualPath,{...binding,expected_fact_id:'stale'},409);
 await code('PUT',actualPath,{...binding,planned_season_period:undefined},400);
 await code('PUT',actualPath,{...binding,create_planned_season:undefined,planned_season_period:undefined},409);
 const {intent_only,...normal}=body;
 await code('POST',path,{...normal,season_id:binding.season_id,create_planned_season:true,planned_season_period:binding.planned_season_period},409);
 assert.equal(await count('field_program_v1'),0);assert.equal(await count('field_season_upserted_v1'),0);assert.equal(await count('field_program_intent_only_v1'),1);
 const before=policy;policy={...before,revision:2,field_grants:before.field_grants.filter(x=>x!=='CREATE_PLANNED_SEASON')};
 await code('PUT',actualPath,binding,403);policy={...before,revision:3};
 const bound=(await code('PUT',actualPath,binding,200)).item;
 assert.equal(bound.payload.status,'DRAFT');assert.equal(bound.payload.program_id,p.program_id);assert.equal(bound.payload.intent_predecessor_fact_id,saved.fact_id);assert.equal(bound.payload.revision.previous_fact_id,null);
 assert.deepEqual(bound.payload.targets,p.targets);assert.deepEqual(bound.payload.execution_policy,{mode:'approval_required',auto_execute_allowed_task_types:[]});
 const final=(await code('GET',path,undefined,200)).item;assert.deepEqual(final.pending_intents,[]);assert.equal(final.programs[0].fact_id,bound.fact_id);assert.equal(final.seasons[0].season_id,binding.season_id);assert.equal(final.seasons[0].start_date,binding.planned_season_period.start_date);
 await code('PUT',actualPath,binding,409);assert.equal(await count('field_program_v1'),1);assert.equal(await count('field_season_upserted_v1'),1);assert.equal(await count('field_program_intent_only_v1'),1);
 await assert.rejects(readExactManagerProgramV1({query},a,p.program_id,saved.fact_id),/NOT_FOUND/);
 // Independent second pending intent proves an already registered same-crop real season can be used,
 // while the original already-managed field season cannot silently gain another plan.
 const second=(await code('POST',path,{...body,request_id:'second-intent'},200)).item;
 const secondPath=path+'/'+second.payload.program_id;
 const bindExisting={bind_intent:true,expected_fact_id:second.fact_id,season_id:binding.season_id};
 await code('PUT',secondPath,bindExisting,409);
 // A separately registered actual season with period, no program yet. Fixture models the existing
 // independently authorized import; production does not create or infer this row from an intent.
 const prior='independent-existing-season';
 await query("INSERT INTO field_season_index_v1(tenant_id,field_id,season_id,name,crop,start_date,end_date,status,created_ts_ms,updated_ts_ms) VALUES ($1,$2,$3,'Already registered','CORN','2028-02-01','2028-10-01','PLANNED',1,1)",[profile.scope.tenant_id,field,prior]);
 const priorFact={type:'field_season_upserted_v1',entity:{tenant_id:profile.scope.tenant_id,field_id:field,season_id:prior},payload:{name:'Already registered',crop:'CORN',start_date:'2028-02-01',end_date:'2028-10-01',status:'PLANNED',updated_ts_ms:1}};
 await query("INSERT INTO facts VALUES ('independent-season',now(),'control',$1::jsonb)",[JSON.stringify(priorFact)]);
 const secondBound=(await code('PUT',secondPath,{...bindExisting,season_id:prior},200)).item;
 assert.equal(secondBound.payload.intent_predecessor_fact_id,second.fact_id);assert.equal(secondBound.payload.program_id,second.payload.program_id);assert.equal(secondBound.payload.season_id,prior);
 assert.equal(await count('field_season_upserted_v1'),2);assert.equal(await count('field_program_v1'),2);
});
