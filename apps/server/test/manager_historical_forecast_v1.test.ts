import assert from 'node:assert/strict';
import test from 'node:test';
import Fastify from 'fastify';
import {registerManagerHistoricalForecastV1} from '../src/routes/manager_historical_forecast_v1.js';
import {ManagerAuthorityErrorV1} from '../src/auth/manager_authority_v1.js';
import {buildCap05ForecastResidualV1,buildCap05ForecastPointMemberRefV1} from '../src/domain/twin_runtime/forecast_observation_residual_v1.js';
import {projectHistoricalForecastResidualsV1,projectHistoricalForecastFactsV1} from '../src/product_projection/customer/manager_historical_forecast_v1.js';
import {computeMemberDeterminismHashV1} from '../src/domain/twin_runtime/canonical_identity_v1.js';
import {executeCap04PureThreeScenarioMathV1} from '../src/domain/twin_runtime/pure_three_scenario_math_v1.js';
import * as cap04Fixture from '../../../scripts/runtime_acceptance/mcft_cap_04_scenario_math_fixture_v1.js';
const buildCap04PureScenarioMathInputV1=cap04Fixture.buildCap04PureScenarioMathInputV1??(cap04Fixture as any).default.buildCap04PureScenarioMathInputV1;
const scope={tenant_id:'fixture-tenant',project_id:'fixture-project',group_id:'fixture-group',field_id:'fixture-field',season_id:'fixture-season',zone_id:'fixture-zone'};
function sample(){
 const input=buildCap04PureScenarioMathInputV1(),fp=input.source_forecast.math_result.forecast_payload,sp=executeCap04PureThreeScenarioMathV1(input).scenario_set_payload;
 const envelope=(id:string,kind:string,payload:unknown)=>({...scope,object_id:id,object_type:kind,lineage_id:'fixture-lineage',revision_id:'fixture-revision',logical_time:fp.issued_at,payload,determinism_hash:''});
 const f=envelope(input.source_forecast.ref,'twin_forecast_run_v1',fp);f.determinism_hash=computeMemberDeterminismHashV1(f);
 const scenario=structuredClone(sp);
 scenario.source_forecast_hash=f.determinism_hash;
 for(const o of scenario.options){o.source_forecast_hash=f.determinism_hash;o.assumption_basis.source_forecast_hash=f.determinism_hash;}
 const s=envelope('fixture-scenario','twin_scenario_set_v1',scenario);s.determinism_hash=computeMemberDeterminismHashV1(s);
 const ref=(x:typeof f)=>({fact_id:'fact_'+x.object_id,object_id:x.object_id,determinism_hash:x.determinism_hash});
 return {bindings:[{forecast:ref(f),scenario:ref(s)}],rows:[f,s].map(x=>({fact_id:'fact_'+x.object_id,source:'system',record_json:{type:x.object_type,payload:x}})),fp};
}
test('native forecast/scenario archive preserves 72 and 216 original fixture points',()=>{
 const x=sample(),r=projectHistoricalForecastFactsV1(scope,x.bindings,x.rows)[0];
 assert.equal(r.points.length,72);assert.equal(r.scenarios?.options.reduce((n,o)=>n+o.points.length,0),216);
 assert.equal(r.points[0].storage_mean_mm,x.fp.points[0].storage_mean_mm);
 assert.ok(r.scenarios?.options.every(o=>o.execution_status==='NOT_EXECUTED'));
});
test('missing fact, modified payload, wrong scope, incorrect grant all fail closed',()=>{
 const x=sample();
 assert.throws(()=>projectHistoricalForecastFactsV1(scope,x.bindings,x.rows.slice(0,1)));
 assert.throws(()=>projectHistoricalForecastFactsV1({...scope,field_id:'other'},x.bindings,x.rows));
 const corrupt=structuredClone(x.rows);(corrupt[0].record_json.payload.payload as any).points[0].storage_mean_mm='999.000000';
 assert.throws(()=>projectHistoricalForecastFactsV1(scope,x.bindings,corrupt));
 const wrong=structuredClone(x.bindings);wrong[0].forecast.determinism_hash='sha256:'+'f'.repeat(64);
 assert.throws(()=>projectHistoricalForecastFactsV1(scope,wrong,x.rows));
});

function residualSample(){
 const x=sample(),r=x.bindings[0].forecast,point=x.fp.points[0],at=point.target_time;
 const v=buildCap05ForecastResidualV1({scope,forecast_run_ref:r.object_id,forecast_run_hash:r.determinism_hash,forecast_issued_at:x.fp.issued_at,forecast_point_ref:buildCap05ForecastPointMemberRefV1(r.object_id,1),forecast_point:point,root_zone_geometry_ref:'fixture-root-zone',root_zone_geometry_hash:'sha256:'+'a'.repeat(64),root_zone_depth_mm:'400.000000',actual_observation_ref:'fixture-observation',actual_observation_hash:'sha256:'+'b'.repeat(64),actual_observation_observed_at:at,actual_observation_quality:'PASS',actual_observation_value:'0.224000',actual_observation_variance:'0.000008000000',representativeness_variance:'0.000004000000',runtime_config_ref:'fixture-runtime-config',runtime_config_hash:'sha256:'+'c'.repeat(64),context_lineage_ref:'fixture-lineage',context_revision_ref:'fixture-revision',observation_available_to_runtime_at:at,created_at:at});
 const ref={fact_id:'fact_'+v.object_id,object_id:v.object_id,determinism_hash:v.determinism_hash};
 const row={fact_id:ref.fact_id,source:'system',record_json:{type:v.object_type,payload:v}};
 return {x,v,ref,row};
}
test('exact canonical residual keeps projected/actual fraction, rejects other season or mismatched run',()=>{
 const {x,v,ref,row}=residualSample(),runs=projectHistoricalForecastFactsV1(scope,x.bindings,x.rows);
 const [r]=projectHistoricalForecastResidualsV1(scope,[ref],[row],runs);
 assert.equal(r.residual_value,v.payload.residual_value);assert.equal(r.actual_observation_value,'0.224000');assert.equal(r.direct_state_equivalence,false);
 assert.throws(()=>projectHistoricalForecastResidualsV1({...scope,season_id:'another'},[ref],[row],runs));
 assert.throws(()=>projectHistoricalForecastResidualsV1(scope,[ref],[row],runs.map(r=>({...r,forecast_ref:{...r.forecast_ref,object_id:'different'}}))));
});
test('manager route reads exact independently permitted forecast and residual; withdrawn and wrong-scope rights cannot disclose',async()=>{
 const {x,ref,row}=residualSample(),app=Fastify(),a={...scope,actor_id:'fixture-manager',mapping_version:'fixture-mapping',valid_until_ms:Date.now()+60000};
 let revoked=false,wrongSeason=false,denyResidual=false,revokedAfterQuery=false,queryCount=0;
 const expiry=()=>({checked_at:new Date().toISOString(),valid_until:new Date(Date.now()+15000).toISOString()});
 const pool={connect:async()=>({release(){},query:async(sql:string,args?:string[][])=>{
  assert(!/^\s*(INSERT|UPDATE|DELETE|TRUNCATE)/i.test(sql));
  if(sql.includes('current_database()'))return {rows:[{db:'fixture',role:'fixture-reader',ro:'on',rolsuper:false,rolcreaterole:false,rolcreatedb:false,rolbypassrls:false,rolreplication:false,write_access:false}]};
  if(sql.includes('twin_forecast_residual_v1')){queryCount++;assert.deepEqual(args,[[ref.fact_id]]);if(revokedAfterQuery)revoked=true;return {rows:[row]};}
  if(sql.includes('WHERE fact_id=ANY')){queryCount++;assert.deepEqual(args,[x.rows.map(r=>r.fact_id)]);return {rows:x.rows};}
  return {rows:[]};
 }})};
 registerManagerHistoricalForecastV1(app,{authorize:async(_token:string,fid:string)=>{if(fid!==scope.field_id)throw new ManagerAuthorityErrorV1(403,'DENIED');return a;},assertCurrent(){}} as any,{sourceId:'fixture-source',expectedDatabase:'fixture',expectedRole:'fixture-reader',sourcePool:pool as any,
  resolveGrant:async(req)=>revoked?null:{permission:'HISTORICAL_MCFT_FORECAST_SCENARIO_DISPLAY',request_sha256:req.request_sha256,approval_ref:'fixture-forecast-grant',...expiry(),scope,runs:x.bindings},
  resolveResidualGrant:async(req)=>denyResidual?null:{permission:'HISTORICAL_MCFT_FORECAST_RESIDUAL_DISPLAY',request_sha256:req.request_sha256,forecast_approval_ref:req.forecast_approval_ref,approval_ref:'fixture-residual-grant',scope:wrongSeason?{...scope,season_id:'other'}:scope,...expiry(),refs:[ref]}
 });
 try{
  const path='/api/v1/manager/fields/'+scope.field_id+'/historical-forecast',headers={authorization:'Bearer fixture'};
  assert.equal((await app.inject({method:'GET',url:path})).statusCode,401);
  assert.equal((await app.inject({method:'GET',url:path.replace(scope.field_id,'another'),headers})).statusCode,403);
  assert.equal((await app.inject({method:'GET',url:path+'?season_id=other',headers})).statusCode,400);
  let r=await app.inject({method:'GET',url:path,headers});assert.equal(r.statusCode,200);assert.equal(r.json().runs[0].residuals.length,1);assert.equal(queryCount,2);
  denyResidual=true;r=await app.inject({method:'GET',url:path,headers});assert.equal(r.json().runs[0].residuals.length,0);assert.equal(queryCount,3);
  denyResidual=false;wrongSeason=true;r=await app.inject({method:'GET',url:path,headers});assert.equal(r.json().runs[0].residuals.length,0);assert.equal(queryCount,4);
  wrongSeason=false;revokedAfterQuery=true;r=await app.inject({method:'GET',url:path,headers});assert.equal(r.statusCode,503);assert.equal(r.json().runs,undefined);
  r=await app.inject({method:'GET',url:path,headers});assert.equal(r.json().status,'UNAVAILABLE');assert.equal(r.json().runs.length,0);
 }finally{await app.close();}
});
