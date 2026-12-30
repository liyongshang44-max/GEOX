import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {registerManagerDecisionWorkbenchV1} from '../src/routes/manager_decision_workbench_v1.ts';
import {sowingEffectiveDemandReaderV1} from '../src/domain/program/manager_sowing_adoption_v1.ts';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const scope={tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'A',season_id:'A-2041'};
const program_id='A-plan', program_fact_id='A-plan-fact';
const refs=id=>({id,issuer:'fixture',version:'1'});
const url='/api/v1/manager/fields/A/programs/A-plan/farm-sowing';
test('Manager workbench routes preview, accept exact comparison, and read back the adoption', {skip:!pg&&'requires isolated PGlite'},async t=>{
 const {PGlite}=await import(pathToFileURL(pg).href), db=new PGlite();
 const app=Fastify(),off=Fastify();
 t.after(async()=>{await app.close();await off.close();await db.close();});
 await db.exec(`CREATE TABLE public.facts(fact_id text PRIMARY KEY, occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,PRIMARY KEY(tenant_id,project_id,group_id,field_id));
 INSERT INTO public.field_index_v1 VALUES('tenant','project','group','A');`);
 await db.query("INSERT INTO public.facts VALUES ($1,clock_timestamp(),'manager/field-program/v1',$2::jsonb)",
  [program_fact_id,JSON.stringify({type:'field_program_v1',payload:{...scope,program_id,crop_code:'CORN',created_ts:1,updated_ts:1,
   goal_profile:{yield_priority:'high',quality_priority:'high',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'}}})]);
 const pool={connect:async()=>({query:(sql,p)=>db.query(sql,p),release(){}})};
 const authority={
  async authorize(bearer,field,action){
   assert.equal(bearer,'fixture-manager');assert.equal(field,'A');
   return {...scope,actor_id:'manager',action,credential_ref:'fixture',grant_source_ref:refs('field-grant'),mapping_version:'1'};
  },
  assertCurrent(a,f,act){assert.equal(a.field_id,f);assert.equal(a.action,act);},
  async readFarmOperationSources(){throw Error('The trusted fixture broker supplies its own composed verification');}
 };
 let receipt=null, permission=true;
 const view=async c=>{
  const confirmed=(await sowingEffectiveDemandReaderV1(c)({...scope,program_id,warehouse_id:'W',lot_id:'L'}))[0];
  const n=confirmed?.required_seeds??1750000,known_subtotal_seeds=n+875000;
  return {known_subtotal_seeds,current_gap_seeds:known_subtotal_seeds-2500000,stock_seeds:2500000,
    all_candidate_gap_seeds:275000,only_this_field_gap_seeds:225000,comparison_id:null,display_valid_until_ms:Date.now()+10000};
 };
 const broker={mode:'TEST_ONLY',
  async assertWorkspaceCurrent(){assert(permission);},
  async readView(input){return view(input.c);},
  async prepareComparison(input){
   receipt={...scope,id:'C1',program_id,program_fact_id,work_fact_id:'W1',actor_id:'manager',expected_previous_fact_id:null,
    scope_ref:refs('FARM'),season_scope_ref:refs('2041'),stock_ref:refs('stock'),warehouse_id:'W',lot_id:'L',required_seeds:1850000};
   return {...await view(input.c),comparison_id:receipt.id};
  },
  async loadAndRecheckComparison(_,key){return receipt?.id===key?receipt:null;}
 };
 registerManagerDecisionWorkbenchV1(app,pool,authority,undefined,undefined,undefined,broker);
 registerManagerDecisionWorkbenchV1(off,pool,authority);
 const auth={authorization:'Bearer fixture-manager'};
 assert.equal((await off.inject({method:'GET',url,headers:auth})).statusCode,404);
 assert.equal((await app.inject({method:'GET',url})).statusCode,401);
 const initial=await app.inject({method:'GET',url,headers:auth});assert.equal(initial.statusCode,200,initial.body);
 assert.equal(initial.json().item.view.current_gap_seeds,125000);assert.equal(initial.json().item.view.comparison_id,null);
 const prep=await app.inject({method:'POST',url:url+'/preview',headers:auth,payload:{}});assert.equal(prep.statusCode,200,prep.body);
 assert.equal(prep.json().item.view.all_candidate_gap_seeds,275000);assert.equal(prep.json().item.view.comparison_id,'C1');
 const fail=await app.inject({method:'POST',url,headers:auth,payload:{request_id:'bad',comparison_id:'fake',required_seeds:0}});
 assert.equal(fail.statusCode,400);
 const post=await app.inject({method:'POST',url,headers:auth,payload:{request_id:'choose-A',comparison_id:'C1'}});
 assert.equal(post.statusCode,200,post.body);assert.equal(post.json().item.required_seeds,1850000);
 const after=await app.inject({method:'GET',url,headers:auth});assert.equal(after.statusCode,200,after.body);
 assert.equal(after.json().item.view.current_gap_seeds,225000);
 assert.deepEqual(after.json().item.history.map(x=>x.required_seeds),[1850000]);
 permission=false;
 const rejected=await app.inject({method:'GET',url,headers:auth});assert.notEqual(rejected.statusCode,200);assert(!rejected.body.includes('225000'));
});
