import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, lstatSync } from "node:fs";
import { createRequire } from "node:module";
import { Pool } from "pg";
import { loadFieldMemoryContextForRecommendation } from "./field_memory_context_service.js";
import { buildRecommendationMemoryAdjustmentV1 } from "./recommendation_memory_adjustment_v1.js";
import { createFormalFieldMemoryFromAcceptanceV1, recordMemoryV1 } from "./field_memory_service.js";

const connection = process.env.GEOX_TEST_FIELD_MEMORY_TRUST_CONNECTION;
const require = createRequire(import.meta.url);
const migration = (name: string) => readFileSync(new URL("../../db/migrations/"+name, import.meta.url), "utf8");

// Isolated TEST_ONLY PostgreSQL only. The original controlled C8 fact
// fixture supplies the reviewed P26–P30 chain and the original producer
// materializes it; no real-world acceptance or customer records are made.
test("recommendation only consumes trusted same-field formal learning memory; legacy, simulated, excluded and foreign rows do not influence next-season", {skip:!connection,timeout:60000}, async t => {
  assert.equal(process.env.NODE_ENV,"test");
  assert.equal(process.env.MCFT_I1_TEST_ONLY,"1");
  const stat=lstatSync(connection!);
  assert(stat.isFile()&&!stat.isSymbolicLink()&&(stat.mode&0o077)===0);
  const cfg=JSON.parse(readFileSync(connection!,"utf8"));
  assert.deepEqual({mode:cfg.mode,host:cfg.host,port:cfg.port,database:cfg.database,isolated_database:cfg.isolated_database,production_hold:cfg.production_hold},{mode:"TEST_ONLY",host:"127.0.0.1",port:55491,database:"geox_field_memory_trust_test",isolated_database:true,production_hold:true});
  const pool=new Pool({host:cfg.host,port:cfg.port,database:cfg.database,user:cfg.user,password:cfg.password,max:1});
  t.after(()=>pool.end());
  const role=(await pool.query("SELECT current_database() db,inet_server_addr()::text addr")).rows[0];
  assert.deepEqual(role,{db:"geox_field_memory_trust_test",addr:"127.0.0.1/32"});
  assert.equal((await pool.query("SELECT to_regclass('public.field_memory_v1') AS existing")).rows[0].existing,null);
  await pool.query("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL)");
  const migrations=["2026_04_24_agronomy_rule_performance_compat.sql","2026_04_24_roi_ledger_v1.sql","2026_04_27_field_memory_v1.sql","2026_05_02_field_memory_v1.sql","2026_05_03_field_memory_v1_contract_alignment.sql","2026_05_04_field_memory_v1_created_at_fix.sql","2026_05_05_field_memory_scope_v1.sql","2026_05_06_field_memory_v1_full_contract.sql","2026_05_09_weather_interference_learning_exclusion_v1.sql"];
  for(const file of migrations)await pool.query(migration(file));

  const {buildC8FormalIrrigationFullChainDataset,C8_FORMAL_IRRIGATION_FULL_CHAIN_V1:ids}=require("../../../../scripts/demo_seed/datasets/C8_FORMAL_IRRIGATION_FULL_CHAIN_V1.cjs");
  const scope={tenant_id:"TEST_ONLY-memory-history",project_id:ids.project_id,group_id:ids.group_id,field_id:ids.field_id};
  const next={...scope,season_id:"TEST_ONLY-existing-next-reference",lookback_limit:10};
  // A row from before lane/trust migration. Its legacy acceptance_id alone
  // is deliberately not an independently accepted learning qualification.
  await pool.query("INSERT INTO field_memory_v1(memory_id,tenant_id,project_id,group_id,field_id,season_id,memory_type,metric_key,before_value,after_value,delta_value,confidence,source_type,source_id,acceptance_id,summary_text,occurred_at) VALUES('legacy-before-trust',$1,$2,$3,$4,'old','FIELD_RESPONSE_MEMORY','soil_moisture_response',0.20,0.21,0.01,0.4,'acceptance','legacy','legacy-acceptance','soil_moisture_delta_not_reached',clock_timestamp())",[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);
  for(const file of ["2026_05_14_field_memory_lane_v1.sql","2026_06_04_formal_roi_field_memory_trust_columns.sql","2026_06_05_field_memory_metric_key_default_v1.sql","2026_09_01_field_memory_confidence_nullable_v1.sql","2026_09_01_field_memory_scope_defaults_removed_v1.sql"])await pool.query(migration(file));
  const now=Date.now(),dataset=buildC8FormalIrrigationFullChainDataset({tenant:scope.tenant_id,profile:"c8-formal-chain",nowMs:now,nowIso:new Date(now).toISOString()});
  const record=dataset.facts.find((r:any)=>r.record_json.type==="field_memory_record_v1");
  const acceptance=dataset.facts.find((r:any)=>r.record_json.type==="acceptance_result_v1");
  assert(record&&acceptance);
  for(const f of dataset.facts)await pool.query("INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)",[f.fact_id,f.occurred_at,f.source,JSON.stringify(f.record_json)]);
  // The original producer must still reject altered controlled proof, not
  // treat a simulated Acceptance as formal. Restore only the test fixture.
  const input={operation_plan_id:ids.formal_operation_id,acceptance_id:ids.acceptance_id,field_memory_record_ref:record.fact_id};
  await pool.query("UPDATE facts SET record_json=jsonb_set(record_json,'{payload,is_simulated}','true'::jsonb) WHERE fact_id=$1",[acceptance.fact_id]);
  await assert.rejects(()=>createFormalFieldMemoryFromAcceptanceV1(pool,scope,input),/FIELD_MEMORY_ACCEPTANCE_SIMULATED_BLOCKED/);
  await pool.query("UPDATE facts SET record_json=$2::jsonb WHERE fact_id=$1",[acceptance.fact_id,JSON.stringify(acceptance.record_json)]);
  const produced=await createFormalFieldMemoryFromAcceptanceV1(pool,scope,input);
  assert.equal(produced.idempotent,false);
  const formalId=produced.field_memory.memory_id;
  const actualRow=(await pool.query("SELECT memory_lane,trust_level,source_lane,customer_visible_memory,learning_eligible,formal_acceptance_id,confidence,season_id FROM field_memory_v1 WHERE memory_id=$1",[formalId])).rows[0];
  const {confidence:producerConfidence,...trustIdentity}=actualRow;assert.deepEqual(trustIdentity,{memory_lane:"FORMAL_FIELD_MEMORY",trust_level:"FORMAL_ACCEPTED",source_lane:"FORMAL_OPERATION",customer_visible_memory:true,learning_eligible:true,formal_acceptance_id:ids.acceptance_id,season_id:null});
  const trusted=await loadFieldMemoryContextForRecommendation(pool,next);
  console.log("TEST_ONLY_C8_ORIGINAL_P30_PRODUCER_READ",{fact_count:dataset.facts.length,formal_id:formalId,producer_confidence:producerConfidence,field_memory_context:trusted});
  // Legitimate source lane casing and NULL season from original producer
  // remain compatible. Only its exact same-field current scoped read is used.
  await pool.query("UPDATE field_memory_v1 SET source_lane='formal_acceptance' WHERE memory_id=$1",[formalId]);
  const legacyFormal=await loadFieldMemoryContextForRecommendation(pool,next);
  // Numeric zero is an actual explicit value, unlike absent confidence.
  await pool.query("UPDATE field_memory_v1 SET confidence=0 WHERE memory_id=$1",[formalId]);
  const explicitZero=await loadFieldMemoryContextForRecommendation(pool,next);
  await pool.query("UPDATE field_memory_v1 SET confidence=NULL WHERE memory_id=$1",[formalId]);


  // The actual existing writer classifies these as non-learning, even if
  // the caller asks for eligibility. Populate enough recent rows to exercise
  // filtering before LIMIT (not only after scoring/ref collection).
  for(let i=0;i<12;i++)await recordMemoryV1(pool,scope.tenant_id,{...scope,type:"FIELD_RESPONSE_MEMORY",memory_id:"simulated-"+i,season_id:next.season_id,source_lane:"SIMULATED_DEV_ONLY",learning_eligible:true,customer_visible_memory:true,metrics:{before_soil_moisture:0.20,after_soil_moisture:0.21,soil_moisture_delta:0.01,confidence:0.4},summary:"soil_moisture_delta_not_reached simulated_dev_only"});
  await recordMemoryV1(pool,scope.tenant_id,{...scope,type:"execution_reliability",memory_id:"technical-execution",season_id:next.season_id,metrics:{confidence:0.3,success:false},summary:"offline"});
  await recordMemoryV1(pool,scope.tenant_id,{...scope,type:"skill_performance",memory_id:"technical-skill",season_id:next.season_id,metrics:{confidence:0.3},summary:"skill_failed"});
  await recordMemoryV1(pool,scope.tenant_id,{...scope,type:"FIELD_RESPONSE_MEMORY",memory_id:"unapproved-manual",season_id:next.season_id,source_lane:"MANUAL_IMPORT",learning_eligible:true,customer_visible_memory:true,metrics:{before_soil_moisture:0.20,after_soil_moisture:0.21,soil_moisture_delta:0.01},summary:"soil_moisture_delta_not_reached"});
  // Explicitly inconsistent trust/visibility/source identities are probe
  // rows only in the isolated test DB; they are not accepted formal chains.
  const clone=(id:string,patch:Record<string,unknown>)=>pool.query(
    "INSERT INTO field_memory_v1(memory_id,tenant_id,project_id,group_id,field_id,season_id,memory_type,metric_key,before_value,after_value,delta_value,confidence,source_type,source_id,summary_text,occurred_at,memory_lane,trust_level,formal_acceptance_id,source_lane,customer_visible_memory,learning_eligible,learning_excluded_reason,weather_interference_detected) SELECT $1,COALESCE($2,tenant_id),COALESCE($3,project_id),COALESCE($4,group_id),COALESCE($5,field_id),$6,memory_type,metric_key,0.20,0.21,0.01,0.4,source_type,source_id,'soil_moisture_delta_not_reached',clock_timestamp(),COALESCE($7,memory_lane),COALESCE($8,trust_level),CASE WHEN $9::boolean THEN NULL ELSE formal_acceptance_id END,CASE WHEN $10::boolean THEN NULL ELSE COALESCE($11,source_lane) END,COALESCE($12,customer_visible_memory),COALESCE($13,learning_eligible),$14,$15 FROM field_memory_v1 WHERE memory_id=$16",
    [id,patch.tenant_id??null,patch.project_id??null,patch.group_id??null,patch.field_id??null,next.season_id,patch.memory_lane??null,patch.trust_level??null,patch.missing_acceptance===true,patch.missing_source===true,patch.source_lane??null,patch.customer_visible_memory??null,patch.learning_eligible??null,patch.learning_excluded_reason??null,patch.weather_interference_detected??null,formalId]);
  for(const [id,patch] of Object.entries({"missing-acceptance":{missing_acceptance:true},"missing-source":{missing_source:true},"wrong-source":{source_lane:"SIMULATED_DEV_ONLY"},"wrong-lane":{memory_lane:"DIAGNOSTIC_NOTE"},"wrong-trust":{trust_level:"TECHNICAL_SIGNAL"},"no-learning":{learning_eligible:false},"no-customer":{customer_visible_memory:false},"learning-excluded":{learning_excluded_reason:"WEATHER_INTERFERENCE"},"weather-interference":{weather_interference_detected:true},"foreign-tenant":{tenant_id:"TEST_ONLY-foreign-tenant"},"foreign-project":{project_id:"foreign-project"},"foreign-group":{group_id:"foreign-group"},"foreign-field":{field_id:"foreign-field"}}))await clone(id,patch);
  const zeroTechnical=await recordMemoryV1(pool,scope.tenant_id,{...scope,type:"skill_performance",memory_id:"explicit-zero-signal",metrics:{confidence:0,before_value:0,after_value:0,delta_value:0}});
  assert.equal(zeroTechnical.confidence,0);
  const blankTechnical=await recordMemoryV1(pool,scope.tenant_id,{...scope,type:"skill_performance",memory_id:"blank-signal",metrics:{confidence:" ",before_value:null,after_value:"",delta_value:null}});
  assert.equal(blankTechnical.confidence,null);
  const priorCount=(await pool.query("SELECT count(*)::int n FROM field_memory_v1")).rows[0].n;
  const loaded=await loadFieldMemoryContextForRecommendation(pool,next);
  const adjustment=buildRecommendationMemoryAdjustmentV1(loaded);
  console.log("TEST_ONLY_ACTUAL_RECOMMENDATION_MEMORY_CONSUMER_PROBE",{before_count:priorCount,memory_context:loaded,adjustment});
  const actual=await loadFieldMemoryContextForRecommendation(pool,{...next,lookback_limit:200});
  const missingScope=await loadFieldMemoryContextForRecommendation(pool,{tenant_id:scope.tenant_id,field_id:scope.field_id,season_id:next.season_id});
  // No filtered history has changed confidence, review or memory refs.
  assert.deepEqual(trusted.memory_refs,[formalId]);
  assert.equal(producerConfidence,null,"original producer must retain unknown confidence as NULL");
  assert.equal(trusted.low_reliability_count,0,"NULL confidence must stay unknown, not zero");
  assert.deepEqual(legacyFormal,trusted);
  assert.equal(explicitZero.low_reliability_count,1);assert.deepEqual(explicitZero.memory_refs,[formalId]);
  assert.deepEqual(loaded,trusted);
  assert.deepEqual(actual,trusted);
  assert.deepEqual(adjustment,buildRecommendationMemoryAdjustmentV1(trusted));
  assert.deepEqual(missingScope.memory_refs,[]);
  assert.equal((await pool.query("SELECT count(*)::int n FROM field_memory_v1")).rows[0].n,priorCount,"source read must not delete diagnostic records or write memory");
});
