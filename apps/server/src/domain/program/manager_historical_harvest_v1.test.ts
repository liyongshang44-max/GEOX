import assert from "node:assert/strict";
import test from "node:test";
import { summarizeHistoricalHarvestV1 as summarize } from "./manager_historical_production_v1.js";

const record={product_label:"TEST_ONLY recorded grain",moisture_pct:null,harvested_area_ha:2,harvested_mass:12000,mass_unit:"kg" as const};

test("equivalent kg and t records are expressed per actually harvested hectare",()=>{
 const kg=summarize(record),t=summarize({...record,harvested_mass:12,mass_unit:"t"});
 assert.deepEqual(kg,t);
 assert.equal(kg.yield_t_per_harvested_ha,6);
 assert.equal(kg.product_label,record.product_label);
 assert.equal(kg.moisture_pct,null);
 assert.equal(kg.target_comparability,"NOT_ESTABLISHED");
 assert.equal(kg.semantics,"MANAGER_DECLARED_AS_RECORDED_NOT_MOISTURE_NORMALIZED");
 assert.equal(summarize({...record,moisture_pct:15}).yield_t_per_harvested_ha,6);
});
test("a measured zero is not the same as unknown mass, unit or usable area",()=>{
 assert.equal(summarize({...record,harvested_mass:0}).yield_t_per_harvested_ha,0);
 for(const [variant,reason] of [
  [{harvested_mass:null,mass_unit:null},"HARVEST_MASS_UNKNOWN"],
  [{harvested_area_ha:null},"HARVESTED_AREA_UNKNOWN"],
  [{harvested_area_ha:0},"HARVESTED_AREA_NOT_POSITIVE"],
  [{harvested_area_ha:Number.MIN_VALUE},"YIELD_NOT_FINITE"],
 ] as const){
  const x=summarize({...record,...variant});
  assert.equal(x.status,"UNKNOWN");
  assert.equal(x.yield_t_per_harvested_ha,null);
  assert.equal(x.reason,reason);
 }
});
