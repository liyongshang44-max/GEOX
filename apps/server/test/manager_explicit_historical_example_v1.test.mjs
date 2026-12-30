import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {sha256} from '../src/domain/field/soil_csv_p2_v1.ts';
import {ManagerAuthorityErrorV1} from '../src/auth/manager_authority_v1.ts';
import {registerManagerRecordedFieldContextV1} from '../src/routes/manager_recorded_field_context_v1.ts';
import {HISTORICAL_CROP_EXAMPLE_V1} from '../src/domain/crop/crop_planning_v1.ts';

test('historical examples require explicit configuration, exact authorized station scope and current program read',async t=>{
 const app=Fastify();t.after(()=>app.close());
 const scope={tenant_id:'test-t',project_id:'test-p',group_id:'test-g',field_id:'arbitrary-field'};
 const geometry={type:'Polygon',coordinates:[[[4,51],[4.01,51],[4.01,51.01],[4,51.01],[4,51]]]};
 let actual=geometry,program=true,queries=[];
 const authority={async authorize(_token,field,action){
  if(action==='READ_FIELD_PROGRAM'&&!program)throw new ManagerAuthorityErrorV1(403,'TEST_SCOPE_DENIED');
  return {...scope,field_id:field,action,actor_id:'manager-test',credential_ref:'credential-test',mapping_version:'1',valid_until_ms:Date.now()+60000};
 },assertCurrent(a,_field,action){if(action==='READ_FIELD_PROGRAM'&&!program)throw new ManagerAuthorityErrorV1(403,'TEST_SCOPE_DENIED');}};
 const query=async(sql)=>{queries.push(sql);return {rows:sql.includes('polygon_geojson_json')?[{polygon_geojson_json:actual}]:[],rowCount:1};};
 const pool={query,async connect(){return {query,release(){}};}};
 // The test exercises the real route; no network, external data or actual farm.
 const archive={source:'KNMI_RETAINED_DAILY_STATION_HISTORY',geometry_sha256:sha256(JSON.stringify(geometry)),stations:[],action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
 const config={resolveDisplay:async()=>null,publicStationHistory:{scope,archive}};
 registerManagerRecordedFieldContextV1(app,pool,authority,config);
 const read=async(field=scope.field_id)=>{const r=await app.inject({url:'/api/v1/manager/fields/'+field+'/recorded-context',headers:{authorization:'Bearer fixture'}});assert.equal(r.statusCode,200,r.body);return r.json();};
 assert.equal((await read()).historical_crop_comparison_example,undefined);
 config.historicalCropComparisonExample={scope,example_id:HISTORICAL_CROP_EXAMPLE_V1};
 const exact=(await read()).historical_crop_comparison_example;
 assert.equal(exact.field_id,'arbitrary-field');assert.equal(exact.field_estimate,false);assert.equal(exact.action_authority,false);
 assert.equal(exact.candidates[0].partial_cost_coverage_t_ha[0],452/190);
 assert.equal(exact.candidates[1].partial_cost_coverage_t_ha[1],522/350);
 assert.equal((await read('field-other')).historical_crop_comparison_example,undefined);
 program=false;assert.equal((await read()).historical_crop_comparison_example,undefined);program=true;
 actual={...geometry,coordinates:[[[5,51],[5.01,51],[5.01,51.01],[5,51.01],[5,51]]]};
 assert.equal((await read()).historical_crop_comparison_example,undefined);actual=geometry;
 config.historicalCropComparisonExample={scope,example_id:'unrecognized-reference'};
 assert.equal((await read()).historical_crop_comparison_example,undefined);
 assert.equal(queries.some(sql=>/INSERT|UPDATE|DELETE/.test(sql)),false);
});

import {compareDeclaredCropEconomicsV1,projectDeclaredEconomicsReviewV1} from '../src/domain/crop/crop_planning_v1.ts';
test('readout derives declared economics without mutating the stored result or filling unknowns',()=>{
 const v=value=>({value,source_ref:'TEST_ONLY manager declaration',source_date:'2026-12-01'});
 const input={currency:'EUR',candidates:[
  {crop_code:'CORN',product_basis:'MARKETABLE_PRODUCT_MASS',marketable_yield_t_per_ha:v(40),sale_price_per_t:v(45),variable_cost_per_ha:v(1250)},
  {crop_code:'SOYBEAN',product_basis:'MARKETABLE_PRODUCT_MASS',marketable_yield_t_per_ha:v(3),sale_price_per_t:v(480),variable_cost_per_ha:null}
 ]};
 const saved=compareDeclaredCropEconomicsV1(input,['CORN','SOYBEAN'],'2026-12-02'),before=JSON.stringify(saved);
 const projected=projectDeclaredEconomicsReviewV1(saved);
 assert.deepEqual(projected.candidates,[{crop_code:'CORN',variable_cost_coverage_yield_t_ha:1250/45,variable_cost_coverage_price_per_t:1250/40},
  {crop_code:'SOYBEAN',variable_cost_coverage_yield_t_ha:null,variable_cost_coverage_price_per_t:null}]);
 assert.equal(projected.contribution_margin_difference_per_ha,null);
 assert.equal(JSON.stringify(saved),before);
 input.candidates[1].variable_cost_per_ha=v(1500);
 const complete=projectDeclaredEconomicsReviewV1(compareDeclaredCropEconomicsV1(input,['CORN','SOYBEAN'],'2026-12-02'));
 assert.deepEqual(complete.contribution_margin_difference_per_ha,{first_crop_code:'CORN',second_crop_code:'SOYBEAN',value:610});
 input.candidates[1].sale_price_per_t=v(0);
 assert.equal(projectDeclaredEconomicsReviewV1(compareDeclaredCropEconomicsV1(input,['CORN','SOYBEAN'],'2026-12-02')).candidates[1].variable_cost_coverage_yield_t_ha,null);
});
