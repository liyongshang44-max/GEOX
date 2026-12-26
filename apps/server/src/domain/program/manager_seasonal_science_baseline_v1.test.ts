import assert from "node:assert/strict";
import test from "node:test";
import {managerSeasonalScienceBaselineV1} from "./manager_seasonal_science_baseline_v1.js";
const measure=(candidate_id:string,measure:Record<string,unknown>,seed_requirement_seeds?:number)=>({candidate_id,measure:{area_ha:10,condition:"TEST_ONLY scientific reference",...measure},action_authority:false,...(seed_requirement_seeds===undefined?{}:{seed_requirement_seeds})});
const candidates=[
 measure("SOWING_REFERENCE",{kind:"SOWING",seed_rate_seeds_per_ha:87500,depth_cm:3.5},875000),
 measure("N_BASE_REFERENCE",{kind:"BASE_FERTILIZATION",product_label:"TEST N",product_rate_kg_per_ha:407.4}),
 measure("P_BASE_REFERENCE",{kind:"BASE_FERTILIZATION",product_label:"TEST P",product_rate_kg_per_ha:10}),
 measure("IRRIGATION_REFERENCE",{kind:"IRRIGATION",gross_depth_mm:5}),
];
const preview={status:"CURRENT_REFERENCE_PREVIEW",persisted:false,test_only:true,production_eligible:false,action_authority:false,input_sha256:"b".repeat(64),decision_time:"2026-12-24T08:00:00Z",candidates};
const input={program_fact_id:"p1",season_id:"s1",crop_code:"CORN",planned_area_ha:10,season_start:"2027-04-01",season_end:"2027-10-31",preview};
test("season demand before inventory: exact, separate candidate totals, not a full-season prescription",()=>{
 const v=managerSeasonalScienceBaselineV1(input);
 assert.equal(v.status,"PARTIAL_REFERENCE");assert.equal(v.reference_candidate_count,4);
 assert.deepEqual(v.phases.map(p=>p.phase),["PREPARATION","SOWING","CROP_MANAGEMENT","HARVEST"]);
 const steps=v.phases.flatMap(p=>p.steps),sowing=steps.find(s=>s.kind==="SOWING")!,base=steps.find(s=>s.kind==="BASE_FERTILIZATION")!,water=steps.find(s=>s.kind==="IRRIGATION")!;
 assert.equal(sowing.candidates[0].total_reference_quantity,875000);
 assert.deepEqual(base.candidates.map(c=>c.total_reference_quantity),[4074,100]);
 assert.equal(water.candidates[0].total_reference_quantity,500);
 assert.equal(steps.find(s=>s.kind==="TOP_DRESSING")?.status,"AWAITING_APPLICABLE_SCIENCE");
 assert.equal(steps.find(s=>s.kind==="PLANT_PROTECTION")?.status,"SCIENCE_NOT_IMPLEMENTED");
 assert.equal(steps.find(s=>s.kind==="HARVEST")?.status,"SCIENCE_NOT_IMPLEMENTED");
 assert.equal(v.season_total,null);assert.equal(v.selected_optimum,null);assert.equal(v.action_authority,false);
 assert.equal(v.optimization_status,"NO_COMPARABLE_SCIENTIFIC_YIELD_COST_OUTCOMES");
});
test("source recheck, denial and forged candidate produce no current numerical output",()=>{
 for(const mutation of [
  {status:"SOURCE_RECHECK_REQUIRED"}, {action_authority:true}, {test_only:false}, {input_sha256:"bad"},
  {candidates:[...candidates,{...candidates[0]}]}, {candidates:[{...candidates[0],seed_requirement_seeds:123}]},
  {candidates:[{...candidates[0],measure:{...candidates[0].measure,area_ha:11}}]},
  {candidates:[{...candidates[0],action_authority:true}]},
 ]) {
  const v=managerSeasonalScienceBaselineV1({...input,preview:{...preview,...mutation}});
  assert.equal(v.status,"SOURCE_NOT_CURRENT");assert.equal(v.reference_candidate_count,0);
  assert.equal(v.input_sha256,null);assert.ok(v.phases.flatMap(p=>p.steps).every(s=>s.candidates.length===0));
 }
});
test("unknown area leaves demand total unknown, zero candidates does not imply zero need",()=>{
 const v=managerSeasonalScienceBaselineV1({...input,planned_area_ha:null,preview:{...preview,candidates:[{...candidates[1],measure:{...candidates[1].measure,area_ha:null}}]}});
 assert.equal(v.phases[1].steps[1].candidates[0].total_reference_quantity,null);
 const no=managerSeasonalScienceBaselineV1({...input,preview:{...preview,candidates:[]}});
 assert.equal(no.status,"AWAITING_APPLICABLE_SCIENCE");assert.equal(no.season_total,null);
});
