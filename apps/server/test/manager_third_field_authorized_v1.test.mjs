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
