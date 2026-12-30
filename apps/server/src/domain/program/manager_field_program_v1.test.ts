import assert from "node:assert/strict";
import {test} from "node:test";
import {pathToFileURL} from "node:url";
import type {PoolClient} from "pg";
import type {ManagerAuthorityV1} from "../../auth/manager_authority_v1.js";
import {managerProgramCreateV1,managerProgramEditV1,createManagerProgramV1,editManagerProgramV1,readExactManagerProgramV1,listManagerActiveSeasonThermalDeclarationsV1} from "./manager_field_program_v1.js";
import {captureManagerDecisionTimeBasisV1,readManagerDecisionTimeBasisV1} from "../decision/manager_decision_time_basis_v1.js";

const grant:ManagerAuthorityV1={actor_id:"manager-a",tenant_id:"tenant-a",project_id:"project-a",group_id:"group-a",field_id:"field-a",action:"WRITE_FIELD_PROGRAM",credential_ref:"a".repeat(64),grant_source_ref:{issuer:"test",id:"grant-a",version:"1"},mapping_version:"1",valid_until_ms:Date.now()+60000};
const input={request_id:"create-a",name:"Wheat",season_id:"season-a",crop_code:"wheat",goal_profile:{yield_priority:"high",quality_priority:"medium",residue_priority:"low",water_saving_priority:"high",cost_priority:"high"},targets:{yield_kg_per_ha:6500,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:{max_cost_total:null,currency:"USD"}};
function database(active=false){
 let seasonStatus=active?"ACTIVE":"PLANNED";
 const facts:any[]=[];let tick=Date.parse("2026-12-08T00:00:00.000Z");
 const c={query:async(sql:string,args:any[]=[]):Promise<any>=>{
  if(sql.includes("skill_definition_v1")&&sql.includes("skill_binding_v1"))return {rows:facts.filter(x=>["skill_definition_v1","skill_binding_v1"].includes(x.record_json.type)&&["tenant_id","project_id","group_id"].every((k,i)=>x.record_json.payload[k]===args[i]))};
  if(sql.includes("field_index_v1"))return {rows:args.join("/")===["tenant-a","project-a","group-a","field-a"].join("/")?[{field_id:"field-a"}]:[]};
  if(sql.includes("field_season_index_v1"))return {rows:(args[2]==="season-a"||active&&args.length===2)?[{season_id:"season-a",crop:"wheat",status:seasonStatus,start_date:"2026-09-01",end_date:"2027-03-01"}]:[]};
  if(sql.includes("SELECT DISTINCT record_json"))return {rows:[...new Set(facts.filter(x=>x.record_json.type==="field_program_v1").map(x=>x.record_json.payload.program_id))].map(program_id=>({program_id}))};
  if(sql.includes("clock_timestamp"))return {rows:[{now:new Date(++tick)}]};
  if(sql.includes("INSERT INTO")){if(facts.some(x=>x.fact_id===args[0]))return {rowCount:0,rows:[]};facts.push({fact_id:args[0],occurred_at:args[1],source:args[2],record_json:typeof args[3]==="string"?JSON.parse(args[3]):args[3]});return {rowCount:1,rows:[{fact_id:args[0]}]};}
  if(sql.includes("field_program_transition_v1"))return {rows:[]};
  if(sql.includes("context_snapshot_v1"))return {rows:facts.filter(x=>x.fact_id===args[0]&&x.source===args[1]&&["tenant_id","project_id","group_id","field_id"].every((k,i)=>x.record_json.payload.scope[k]===args[i+2]))};
  if(sql.includes("field_program_v1"))return {rows:facts.filter(x=>x.record_json.type==="field_program_v1"&&["tenant_id","project_id","group_id","field_id","program_id"].every((k,i)=>x.record_json.payload[k]===args[i])&&(args.length===5||x.fact_id===args[5])).reverse().slice(0,2)};
  throw Error("unexpected SQL");
 }} as unknown as PoolClient;
 return {c,facts,close:()=>{seasonStatus="CLOSED";}};
}
test("structured goal nulls, unit fields, explicit currency and no execution-policy injection",()=>{
 assert.equal(managerProgramCreateV1.parse(input).targets.seasonal_irrigation_mm,null);
 assert.equal(managerProgramCreateV1.safeParse({...input,targets:{...input.targets,yield_kg_per_ha:-1}}).success,false);
 assert.equal(managerProgramCreateV1.safeParse({...input,budget:{max_cost_total:0,currency:""}}).success,false);
 assert.equal(managerProgramCreateV1.safeParse({...input,execution_policy:{mode:"auto_allowed"}}).success,false);
});
test("append-only revisions, old exact version, stale version and cross-field rejection",async()=>{
 const {c,facts}=database();
 const original=await createManagerProgramV1(c,grant,managerProgramCreateV1.parse(input),()=>{});
 const {request_id,name,season_id,crop_code,...goals}=input;
 const body=managerProgramEditV1.parse({...goals,expected_fact_id:original.fact_id,revision_reason:'  Changed sowing readiness  ',targets:{yield_kg_per_ha:7000,seasonal_irrigation_mm:0}});
 const edited=await editManagerProgramV1(c,grant,original.payload.program_id,body,()=>{});
 assert.equal(edited.payload.revision?.previous_fact_id,original.fact_id);
 assert.equal(edited.payload.revision?.reason,'Changed sowing readiness');
 assert.equal((await readExactManagerProgramV1(c,grant,original.payload.program_id,edited.fact_id)).payload.revision?.reason,'Changed sowing readiness');
 assert.equal((await readExactManagerProgramV1(c,grant,original.payload.program_id,original.fact_id)).payload.revision?.reason,undefined);
 assert.equal(managerProgramEditV1.safeParse({...body,revision_reason:' '}).success,false);
 assert.equal(managerProgramEditV1.safeParse({...body,revision_reason:'x'.repeat(1001)}).success,false);
 assert.equal(managerProgramCreateV1.safeParse({...input,revision_reason:'unrelated'}).success,false);
 assert.equal(edited.payload.targets?.seasonal_irrigation_mm,0);
 assert.equal((await readExactManagerProgramV1(c,grant,original.payload.program_id,original.fact_id)).payload.targets?.yield_kg_per_ha,6500);
 await assert.rejects(()=>editManagerProgramV1(c,grant,original.payload.program_id,body,()=>{}),/PROGRAM_VERSION_CONFLICT/);
 await assert.rejects(()=>readExactManagerProgramV1(c,{...grant,field_id:"field-b"},original.payload.program_id,original.fact_id),/NOT_FOUND/);
 await assert.rejects(()=>createManagerProgramV1(c,grant,managerProgramCreateV1.parse(input),()=>{}),/PROGRAM_REQUEST_ALREADY_USED/);
 assert.equal(facts.length,2);
});
test("manager-declared variety code is optional, versioned, preserved when omitted, and explicitly clearable",async()=>{
 const {c,facts}=database();
 const original=await createManagerProgramV1(c,grant,managerProgramCreateV1.parse({...input,variety_code:"P9234"}),()=>{});
 assert.equal(original.payload.variety_code,"P9234");
 assert.equal(managerProgramCreateV1.safeParse({...input,variety_code:"P 9234"}).success,false);
 const {request_id,name,season_id,crop_code,...goals}=input;
 const edited=await editManagerProgramV1(c,grant,original.payload.program_id,managerProgramEditV1.parse({...goals,expected_fact_id:original.fact_id,targets:{...input.targets,yield_kg_per_ha:7000},variety_code:"P9234-H"}),()=>{});
 assert.equal(edited.payload.variety_code,"P9234-H");
 assert.equal((await readExactManagerProgramV1(c,grant,original.payload.program_id,original.fact_id)).payload.variety_code,"P9234");
 const preserved=await editManagerProgramV1(c,grant,original.payload.program_id,managerProgramEditV1.parse({...goals,expected_fact_id:edited.fact_id,targets:{...input.targets,yield_kg_per_ha:7200}}),()=>{});
 assert.equal(preserved.payload.variety_code,"P9234-H");
 const cleared=await editManagerProgramV1(c,grant,original.payload.program_id,managerProgramEditV1.parse({...goals,expected_fact_id:preserved.fact_id,targets:{...input.targets,yield_kg_per_ha:7300},variety_code:null}),()=>{});
 assert.equal(cleared.payload.variety_code,null);
 assert.equal(facts.length,4);
});

test("server-time basis is persisted as partial, frozen across edits and never invents scientific references",async()=>{
 const {c}=database();
 const original=await createManagerProgramV1(c,grant,managerProgramCreateV1.parse(input),()=>{});
 const captured=await captureManagerDecisionTimeBasisV1(c,grant,original.payload.program_id,original.fact_id,"capture-a",()=>{});
 await assert.rejects(()=>captureManagerDecisionTimeBasisV1(c,grant,original.payload.program_id,original.fact_id,"capture-a",()=>{}),/DECISION_BASIS_REQUEST_ALREADY_USED/);
 assert.equal(captured.basis.status,"PARTIAL");assert.equal(captured.basis.program_source_hash,null);
 assert.equal(captured.basis.manager_program_snapshot.semantics,"EXACT_SAVED_MANAGER_PROGRAM_FACT_NOT_CANONICAL_CONTEXT");
 assert.equal(captured.basis.manager_program_snapshot.program_fact_id,original.fact_id);
 assert.deepEqual(captured.basis.manager_program_snapshot.payload.targets,original.payload.targets);
 assert.equal(captured.basis.manager_program_snapshot_sha256.length,64);
 const goal=captured.snapshot.assertions.find((x:any)=>x.kind==="CUSTOMER_GOAL");
 assert.deepEqual(goal?.value,original.payload.goal_profile);assert.equal((goal?.value as any)?.targets,undefined);
 const area=original.payload.targets?.planned_area_ha ?? null,yieldKg=original.payload.targets?.yield_kg_per_ha ?? null;
 assert.equal(captured.basis.manager_program_snapshot.declared_target_total_kg,area!==null&&yieldKg!==null?area*yieldKg:null);
 assert.ok(captured.snapshot.assertions.length>0);
 assert.deepEqual(captured.basis.forecast_refs,[]);assert.equal(captured.basis.action_authority,false);
 const {request_id,name,season_id,crop_code,...goals}=input;
 await editManagerProgramV1(c,grant,original.payload.program_id,managerProgramEditV1.parse({...goals,expected_fact_id:original.fact_id,targets:{yield_kg_per_ha:8000,seasonal_irrigation_mm:50}}),()=>{});
 assert.deepEqual(await readManagerDecisionTimeBasisV1(c,grant,captured.fact_id),captured);
 await assert.rejects(()=>captureManagerDecisionTimeBasisV1(c,grant,original.payload.program_id,original.fact_id,"capture-a",()=>{}),/DECISION_PROGRAM_VERSION_CONFLICT/);
 await assert.rejects(()=>readManagerDecisionTimeBasisV1(c,{...grant,group_id:"group-b"},captured.fact_id),/NOT_FOUND/);
});

test("decision basis preserves declared total for complete targets and null for missing inputs",async()=>{
 for(const {targets,expected} of [
  {targets:{...input.targets,planned_area_ha:100,yield_kg_per_ha:10000},expected:1000000},
  {targets:{...input.targets},expected:null},
  {targets:{...input.targets,planned_area_ha:null},expected:null},
  {targets:{...input.targets,planned_area_ha:100,yield_kg_per_ha:null},expected:null},
 ]){
  const {c}=database();
  const original=await createManagerProgramV1(c,grant,managerProgramCreateV1.parse({...input,targets}),()=>{});
  const captured=await captureManagerDecisionTimeBasisV1(c,grant,original.payload.program_id,original.fact_id,"capture-target-total",()=>{});
  assert.deepEqual(captured.basis.manager_program_snapshot.payload.targets,original.payload.targets);
  assert.equal(captured.basis.manager_program_snapshot.declared_target_total_kg,expected);
  const goal=captured.snapshot.assertions.find(x=>x.kind==="CUSTOMER_GOAL");
  assert.deepEqual(goal?.value,original.payload.goal_profile);
  assert.deepEqual(await readManagerDecisionTimeBasisV1(c,grant,captured.fact_id),captured);
 }
});

test("production goal requires a positive target, explicit harvest basis and matching crop",async()=>{
 const basis={product_type:"SILAGE_MAIZE",moisture_pct:65,semantics:"MANAGER_DECLARED_PRODUCTION_TARGET"};
 const goal={...input,crop_code:"CORN",crop_review_id:"review-corn",selection_reason:"TEST_ONLY explicit manager target",business_objective:"ACHIEVE_PRODUCTION_TARGET",targets:{yield_kg_per_ha:45000,seasonal_irrigation_mm:null,yield_target_basis:basis},budget:null};
 assert.equal(managerProgramCreateV1.safeParse(goal).success,true);
 for(const targets of [{...goal.targets,yield_kg_per_ha:null},{...goal.targets,yield_kg_per_ha:0},{...goal.targets,yield_target_basis:{...basis,moisture_pct:100}},{...goal.targets,yield_target_basis:{...basis,moisture_pct:-1}},{...goal.targets,yield_target_basis:{...basis,semantics:"SCIENTIFIC_PREDICTION"}}])
  assert.equal(managerProgramCreateV1.safeParse({...goal,targets}).success,false);
 const {c,facts}=database();
 await assert.rejects(()=>createManagerProgramV1(c,grant,managerProgramCreateV1.parse({...goal,crop_code:"SOYBEAN"}),()=>{}),/PRODUCTION_TARGET_CROP_MISMATCH/);
 await assert.rejects(()=>createManagerProgramV1(c,grant,managerProgramCreateV1.parse({...goal,targets:{yield_kg_per_ha:45000,seasonal_irrigation_mm:null}}),()=>{}),/PRODUCTION_TARGET_BASIS_REQUIRED/);
 await assert.rejects(()=>createManagerProgramV1(c,grant,managerProgramCreateV1.parse({...goal,business_objective:"IMPROVE_PROFIT"}),()=>{}),/PRODUCTION_TARGET_OBJECTIVE_REQUIRED/);
 assert.equal(facts.length,0);
});


test("active season sowing correction uses an append-only exact current plan, reason, admission and bounded dates",async()=>{
 const {c,facts}=database(true);
 const original=await createManagerProgramV1(c,grant,managerProgramCreateV1.parse(input),()=>{});
 const {request_id,name,season_id,crop_code,...goals}=input;
 const correction={earliest_date:"2026-10-02",latest_date:"2026-10-03"};
 const body=managerProgramEditV1.parse({...goals,expected_fact_id:original.fact_id,revision_reason:"Correct actual planting record",manager_reported_sowing:correction});
 await assert.rejects(()=>editManagerProgramV1(c,grant,original.payload.program_id,body,()=>{}),/SOWING_CORRECTION_NOT_ADMITTED/);
 await assert.rejects(()=>editManagerProgramV1(c,grant,original.payload.program_id,{...body,revision_reason:undefined},()=>{},false,()=>{}),/REASON_REQUIRED/);
 await assert.rejects(()=>editManagerProgramV1(c,grant,original.payload.program_id,{...body,manager_reported_sowing:{earliest_date:"2027-01-01",latest_date:"2027-01-01"}},()=>{},false,()=>{}),/ACTUAL_PERIOD/);
 let checked=0;
 const v=await editManagerProgramV1(c,grant,original.payload.program_id,body,()=>{},false,()=>{checked++});
 assert.equal(checked,2);
 assert.equal(v.payload.program_id,original.payload.program_id);
 assert.deepEqual(v.payload.manager_reported_sowing,correction);
 assert.equal(v.payload.revision?.previous_fact_id,original.fact_id);
 assert.equal((await readExactManagerProgramV1(c,grant,original.payload.program_id,original.fact_id)).payload.manager_reported_sowing,undefined);
 await assert.rejects(()=>editManagerProgramV1(c,grant,original.payload.program_id,body,()=>{},false,()=>{}),/VERSION_CONFLICT/);
 const cleared=await editManagerProgramV1(c,grant,original.payload.program_id,{...body,expected_fact_id:v.fact_id,manager_reported_sowing:null},()=>{},false,()=>{});
 assert.equal(cleared.payload.manager_reported_sowing,null);
 assert.deepEqual((await readExactManagerProgramV1(c,grant,original.payload.program_id,v.fact_id)).payload.manager_reported_sowing,correction);
 assert.equal(facts.length,3);
});


test("closed season retains the exact original plan; ordinary create and edit cannot append",async()=>{
 const {c,facts,close}=database();
 const original=await createManagerProgramV1(c,grant,managerProgramCreateV1.parse(input),()=>{});
 close();const {request_id,name,season_id,crop_code,...goals}=input;
 const body=managerProgramEditV1.parse({...goals,expected_fact_id:original.fact_id,targets:{yield_kg_per_ha:7000,seasonal_irrigation_mm:0}});
 await assert.rejects(()=>editManagerProgramV1(c,grant,original.payload.program_id,body,()=>{}),/PROGRAM_SEASON_NOT_OPEN/);
 await assert.rejects(()=>createManagerProgramV1(c,grant,managerProgramCreateV1.parse({...input,request_id:"closed-extra"}),()=>{}),/PROGRAM_SEASON_NOT_OPEN/);
 assert.equal(facts.length,1);
 assert.deepEqual(await readExactManagerProgramV1(c,grant,original.payload.program_id,original.fact_id),original);
});

test("registered declarative crop descriptor is versioned, scoped, bound, consumed in exact Program/Basis; disable preserves history",async()=>{
 const {c,facts}=database();
 const {appendSkillDefinitionFact,appendSkillBindingFact,digestJson}=await import("../skill_registry/facts.js");
 const {managerCropSkillCatalogV1}=await import("./manager_crop_skill_v1.js");
 const scope={tenant_id:grant.tenant_id,project_id:grant.project_id,group_id:grant.group_id};
 const skill_id="test.crop.wheat",category="AGRONOMY" as const,trigger_stage="before_recommendation" as const,scope_type="TENANT" as const,rollout_mode="DIRECT" as const;
 const descriptor={crop_code:"WHEAT",label:"TEST_ONLY wheat descriptor",products:[{product_type:"WHEAT_GRAIN_TEST",label:"TEST_ONLY wheat grain"}]};
 const register=async(version:string,value=descriptor)=>{
  const definition=await appendSkillDefinitionFact(c,{...scope,skill_id,version,category,status:"ACTIVE",trigger_stage,scope_type,rollout_mode,display_name:value.label,crop_code:value.crop_code,input_schema_digest:digestJson("crop descriptor"),output_schema_digest:digestJson(value),enabled:true,capabilities:["MANAGER_CROP_DESCRIPTOR_V1"],binding_conditions:{manager_crop_descriptor_v1:value},binding_priority:0});
  const binding=await appendSkillBindingFact(c,{...scope,skill_id,version,category,status:"ACTIVE",trigger_stage,scope_type,rollout_mode,bind_target:scope.tenant_id,crop_code:value.crop_code,priority:0},{source:"test-only/skill-registry/v1",require_security_metadata:false});
  // Deterministic fixture ordering matches the existing read projector's SQL.
  for(const f of facts.filter(x=>[definition.fact_id,binding.fact_id].includes(x.fact_id)))f.occurred_at=new Date(Date.parse("2026-12-01T00:00:00.000Z")+facts.indexOf(f)).toISOString();
  return {definition,binding};
 };
 const v1=await register("1");
 const catalog=await managerCropSkillCatalogV1(c,grant);
 assert.equal(catalog.active.find(x=>x.crop_code==="WHEAT")?.binding_fact_id,v1.binding.fact_id);
 const goal={...input,targets:{...input.targets,planned_area_ha:20,yield_target_basis:{product_type:"WHEAT_GRAIN_TEST",moisture_pct:null,semantics:"MANAGER_DECLARED_PRODUCTION_TARGET"}}};
 const first=await createManagerProgramV1(c,grant,managerProgramCreateV1.parse(goal),()=>{});
 assert.equal(first.payload.crop_skill_snapshot?.definition_fact_id,v1.definition.fact_id);
 assert.equal(first.payload.crop_skill_snapshot?.thermal_method_id,null);
 const basis=await captureManagerDecisionTimeBasisV1(c,grant,first.payload.program_id,first.fact_id,"basis-v1",()=>{});
 assert.deepEqual(basis.basis.manager_program_snapshot.payload.crop_skill_snapshot,first.payload.crop_skill_snapshot);
 assert.equal(basis.basis.manager_program_snapshot.declared_target_total_kg,130000);
 assert.equal(basis.basis.status,"PARTIAL");
 const {name,season_id,crop_code,request_id,...editable}=goal;
 const v2=await register("2",{...descriptor,label:"TEST_ONLY upgraded wheat descriptor"});
 const second=await editManagerProgramV1(c,grant,first.payload.program_id,managerProgramEditV1.parse({...editable,expected_fact_id:first.fact_id,targets:{...goal.targets,yield_kg_per_ha:7000}}),()=>{});
 assert.equal(second.payload.crop_skill_snapshot?.version,"2");assert.equal(second.payload.crop_skill_snapshot?.binding_fact_id,v2.binding.fact_id);
 assert.deepEqual(await readManagerDecisionTimeBasisV1(c,grant,basis.fact_id),basis);
 const disable=await appendSkillBindingFact(c,{...scope,skill_id,version:"2",category,status:"DISABLED",trigger_stage,scope_type,rollout_mode,bind_target:scope.tenant_id,crop_code:descriptor.crop_code,priority:0},{source:"test-only/skill-registry/v1",require_security_metadata:false});
 facts.find(x=>x.fact_id===disable.fact_id).occurred_at=new Date(Date.parse("2026-12-01T00:00:00.000Z")+facts.length).toISOString();
 assert(!(await managerCropSkillCatalogV1(c,grant)).active.some(x=>x.crop_code==="WHEAT"));
 const third=await editManagerProgramV1(c,grant,first.payload.program_id,managerProgramEditV1.parse({...editable,expected_fact_id:second.fact_id,targets:{...goal.targets,yield_kg_per_ha:7100}}),()=>{});
 assert.equal(third.payload.crop_skill_snapshot?.version,"2");
 await assert.rejects(()=>createManagerProgramV1(c,grant,managerProgramCreateV1.parse({...goal,request_id:"after-disable"}),()=>{}),/PRODUCTION_TARGET_CROP_MISMATCH/);
 assert.deepEqual(await readManagerDecisionTimeBasisV1(c,grant,basis.fact_id),basis);
});


test("soybean independent scientific reader is not suppressed by absence of reviewed grain-maize sowing; novel descriptor remains unadapted",async()=>{
 const {c}=database();
 const {managerCropSkillCatalogV1,managerCropProductionScienceEnabledV1}=await import("./manager_crop_skill_v1.js");
 const {withDeclaredSoilScienceReaderV1}=await import("../decision/manager_production_science_v1.js");
 const catalog=await managerCropSkillCatalogV1(c,grant);
 const soybean=catalog.active.find(d=>d.crop_code==="SOYBEAN")!,wheat=catalog.active.find(d=>d.crop_code==="WHEAT")!;
 assert.equal(soybean.reviewed_sowing_adapter,null);assert.equal(soybean.production_science_adapter,"SOYBEAN_ESTABLISHMENT_RETAINED_REFERENCE_V1");
 assert.equal(wheat.production_science_adapter,null);
 const p=(crop_code:string,crop_skill_snapshot:unknown)=>({payload:{crop_code,crop_skill_snapshot}} as any);
 let calls=0;
 const reference={inputs:{},selection:[{role:"fixture.independently_qualified",ref:"fixture",sha256:"a".repeat(64)}],assertCurrent:()=>{}};
 const reader=withDeclaredSoilScienceReaderV1(async()=>{calls++;return reference;},undefined,(a,p)=>managerCropProductionScienceEnabledV1(c,a,p))!;
 assert.equal(await reader(grant,p("SOYBEAN",soybean),{},null,"CURRENT"),reference);
 assert.equal(calls,1);
 const priorSoybean={...soybean,version:"1",production_science_adapter:"EXISTING_PRODUCTION_SCIENCE_READER_V1"};
 assert.equal(await reader(grant,p("SOYBEAN",priorSoybean),{},null,"CURRENT"),null);
 assert.equal(calls,1);
 assert.equal(await reader(grant,p("SOYBEAN",priorSoybean),{},null,"REPLAY",reference.selection),reference);
 assert.equal(calls,2);
 assert.equal(await reader(grant,p("WHEAT",wheat),{},null,"CURRENT"),null);
 assert.equal(calls,2);
 assert.equal(await reader(grant,p("WHEAT",wheat),{},null,"REPLAY",reference.selection),reference);
 assert.equal(calls,3);
});

test("same-scope crop Skill equal-time ACTIVE and DISABLED facts are ambiguous in either order; later unique registrations restore without changing saved plan/Basis",async()=>{
 const {c,facts}=database();
 const {appendSkillDefinitionFact,appendSkillBindingFact,digestJson}=await import("../skill_registry/facts.js");
 const {managerCropSkillCatalogV1,managerCropProductionScienceEnabledV1}=await import("./manager_crop_skill_v1.js");
 const {computeSkillRegistryReadRowsV1}=await import("../../projections/skill_registry_read_v1.js");
 const scope={tenant_id:grant.tenant_id,project_id:grant.project_id,group_id:grant.group_id};
 const skill_id="test.crop.wheat-ties",category="AGRONOMY" as const,trigger_stage="before_recommendation" as const,scope_type="TENANT" as const,rollout_mode="DIRECT" as const;
 const version="1",crop_code="WHEAT";
 const descriptor={crop_code,label:"TEST_ONLY same-scope crop",products:[{product_type:"WHEAT_TIES_GRAIN",label:"TEST_ONLY grain"}]};
 const epoch=Date.parse("2026-12-01T00:00:00.000Z");
 const stamp=(id:string,seq:number)=>{facts.find(x=>x.fact_id===id).occurred_at=new Date(epoch+seq).toISOString();};
 const definition=async(status:"ACTIVE"|"DISABLED",seq:number,capability=true)=>{
  const x=await appendSkillDefinitionFact(c,{...scope,skill_id,version,category,status,trigger_stage,scope_type,rollout_mode,display_name:descriptor.label,crop_code,input_schema_digest:digestJson("crop descriptor"),output_schema_digest:digestJson(descriptor),enabled:status==="ACTIVE",capabilities:capability?["MANAGER_CROP_DESCRIPTOR_V1"]:[],binding_conditions:{manager_crop_descriptor_v1:descriptor},binding_priority:0});
  stamp(x.fact_id,seq);return x;
 };
 const binding=async(status:"ACTIVE"|"DISABLED",seq:number,sc=scope)=>{
  const x=await appendSkillBindingFact(c,{...sc,skill_id,version,category,status,trigger_stage,scope_type,rollout_mode,bind_target:sc.tenant_id,crop_code,priority:0},{source:"test-only/skill-registry/v1",require_security_metadata:false});
  stamp(x.fact_id,seq);return x;
 };
 const d1=await definition("ACTIVE",1),b1=await binding("ACTIVE",2);
 const goal={...input,targets:{...input.targets,planned_area_ha:10,yield_target_basis:{product_type:"WHEAT_TIES_GRAIN",moisture_pct:null,semantics:"MANAGER_DECLARED_PRODUCTION_TARGET"}}};
 const saved=await createManagerProgramV1(c,grant,managerProgramCreateV1.parse(goal),()=>{});
 const basis=await captureManagerDecisionTimeBasisV1(c,grant,saved.payload.program_id,saved.fact_id,"basis-tie-first",()=>{});
 assert.equal(saved.payload.crop_skill_snapshot?.definition_fact_id,d1.fact_id);
 assert.equal(saved.payload.crop_skill_snapshot?.binding_fact_id,b1.fact_id);
 const assertDisabled=async()=>{
  const current=await managerCropSkillCatalogV1(c,grant);
  assert(current.disabled.includes(crop_code));
  assert(!current.active.some(d=>d.crop_code===crop_code));
  assert.equal(await managerCropProductionScienceEnabledV1(c,grant,saved),false);
  await assert.rejects(()=>createManagerProgramV1(c,grant,managerProgramCreateV1.parse({...goal,request_id:"ambiguous-new"}),()=>{}),/PRODUCTION_TARGET_CROP_MISMATCH/);
  assert.deepEqual(await readManagerDecisionTimeBasisV1(c,grant,basis.fact_id),basis);
 };
 // Definition and binding projection used to break equal timestamps by
 // arbitrary fact_id sort. Check both append orders under identical times.
 const b2=await binding("DISABLED",2);
 await assertDisabled();
 const firstIndex=facts.findIndex(x=>x.fact_id===b1.fact_id),tieIndex=facts.findIndex(x=>x.fact_id===b2.fact_id);
 [facts[firstIndex],facts[tieIndex]]=[facts[tieIndex],facts[firstIndex]];
 await assertDisabled();
 const oldProjection=await computeSkillRegistryReadRowsV1(c,scope);
 const managerProjection=await computeSkillRegistryReadRowsV1(c,scope,{managerCropHistory:true});
 assert.equal(oldProjection.filter(r=>r.fact_type==="skill_binding_v1"&&r.skill_id===skill_id).length,1,"legacy projection unchanged");
 assert.equal(managerProjection.filter(r=>r.fact_type==="skill_binding_v1"&&r.skill_id===skill_id).length,2,"manager retains equal-time rows");
 const laterBinding=await binding("ACTIVE",3);
 // A later ambiguous registration in a different project is irrelevant.
 await binding("DISABLED",4,{...scope,project_id:"project-b"});
 assert.equal((await managerCropSkillCatalogV1(c,grant)).active.find(d=>d.crop_code===crop_code)?.binding_fact_id,laterBinding.fact_id);
 const d2=await definition("DISABLED",1,false);
 await assertDisabled();
 const di=facts.findIndex(x=>x.fact_id===d1.fact_id),dj=facts.findIndex(x=>x.fact_id===d2.fact_id);
 [facts[di],facts[dj]]=[facts[dj],facts[di]];
 await assertDisabled();
 const d3=await definition("ACTIVE",5);
 assert.equal((await managerCropSkillCatalogV1(c,grant)).active.find(d=>d.crop_code===crop_code)?.definition_fact_id,d3.fact_id);
 assert.equal((await managerCropSkillCatalogV1(c,grant)).active.find(d=>d.crop_code===crop_code)?.binding_fact_id,laterBinding.fact_id);
 const {name,season_id,request_id,crop_code:ignored,...editable}=goal;
 const next=await editManagerProgramV1(c,grant,saved.payload.program_id,managerProgramEditV1.parse({...editable,expected_fact_id:saved.fact_id,targets:{...goal.targets,yield_kg_per_ha:7000}}),()=>{});
 assert.equal(next.payload.program_id,saved.payload.program_id);
 assert.equal(next.payload.crop_skill_snapshot?.definition_fact_id,d3.fact_id);
 assert.equal(next.payload.crop_skill_snapshot?.binding_fact_id,laterBinding.fact_id);
 assert.deepEqual(await readManagerDecisionTimeBasisV1(c,grant,basis.fact_id),basis);
 // A unique newer definition removing its descriptor stays disabled rather
 // than falling back to the built-in wheat capability or earlier version.
 await definition("DISABLED",6,false);
 await assertDisabled();
});


test("optional manager priorities distinguish untouched, explicit medium, legacy and exact previous Basis",async()=>{
 const {c}=database();
 const unset={yield_priority:null,quality_priority:null,residue_priority:null,water_saving_priority:null,cost_priority:null,manager_intent:{yield_priority:"UNSET",quality_priority:"UNSET",residue_priority:"UNSET",water_saving_priority:"UNSET",cost_priority:"UNSET"}};
 const original=await createManagerProgramV1(c,grant,managerProgramCreateV1.parse({...input,goal_profile:unset}),()=>{});
 assert.deepEqual(original.payload.goal_profile,unset);
 const basis=await captureManagerDecisionTimeBasisV1(c,grant,original.payload.program_id,original.fact_id,"intent-before",()=>{});
 assert.deepEqual(basis.snapshot.assertions.find(x=>x.kind==="CUSTOMER_GOAL")?.value,unset);
 const {request_id,name,season_id,crop_code,...goals}=input;
 const explicit={...unset,quality_priority:"medium",manager_intent:{...unset.manager_intent,quality_priority:"DECLARED"}};
 const body=managerProgramEditV1.parse({...goals,goal_profile:explicit,expected_fact_id:original.fact_id});
 const edited=await editManagerProgramV1(c,grant,original.payload.program_id,body,()=>{});
 assert.deepEqual(edited.payload.goal_profile,explicit);
 assert.deepEqual((await readExactManagerProgramV1(c,grant,original.payload.program_id,original.fact_id)).payload.goal_profile,unset);
 const after=await captureManagerDecisionTimeBasisV1(c,grant,edited.payload.program_id,edited.fact_id,"intent-after",()=>{});
 assert.deepEqual(after.snapshot.assertions.find(x=>x.kind==="CUSTOMER_GOAL")?.value,explicit);
 assert.equal(managerProgramEditV1.safeParse({...body,goal_profile:{...explicit,quality_priority:null}}).success,false);
 assert.equal(managerProgramEditV1.safeParse({...body,goal_profile:{...explicit,quality_priority:"high",manager_intent:{...explicit.manager_intent,quality_priority:"UNSET"}}}).success,false);
 await assert.rejects(()=>editManagerProgramV1(c,grant,edited.payload.program_id,managerProgramEditV1.parse({...goals,expected_fact_id:edited.fact_id}),()=>{}),/PRIORITY_INTENT_REQUIRED/);
 await assert.rejects(()=>editManagerProgramV1(c,grant,edited.payload.program_id,managerProgramEditV1.parse({...goals,expected_fact_id:edited.fact_id,goal_profile:{...explicit,manager_intent:{...explicit.manager_intent,quality_priority:"LEGACY_UNKNOWN"}}}),()=>{}),/PRIORITY_LEGACY_VALUE_MISMATCH/);
 const cleared=await editManagerProgramV1(c,grant,edited.payload.program_id,managerProgramEditV1.parse({...goals,goal_profile:unset,expected_fact_id:edited.fact_id}),()=>{});
 assert.deepEqual(cleared.payload.goal_profile,unset);
});

test("legacy priority values remain historic unknown on ordinary edits, cannot invent a previous value",async()=>{
 const {c}=database();const original=await createManagerProgramV1(c,grant,managerProgramCreateV1.parse(input),()=>{});
 const {request_id,name,season_id,crop_code,...other}=input;
 const profile={...input.goal_profile,manager_intent:{yield_priority:"LEGACY_UNKNOWN",quality_priority:"LEGACY_UNKNOWN",residue_priority:"LEGACY_UNKNOWN",water_saving_priority:"LEGACY_UNKNOWN",cost_priority:"LEGACY_UNKNOWN"}};
 const edit=managerProgramEditV1.parse({...other,goal_profile:profile,expected_fact_id:original.fact_id});
 await assert.rejects(()=>editManagerProgramV1(c,grant,original.payload.program_id,{...edit,goal_profile:{...edit.goal_profile,quality_priority:"high"}},()=>{}),/PRIORITY_LEGACY_VALUE_MISMATCH/);
 const after=await editManagerProgramV1(c,grant,original.payload.program_id,edit,()=>{});
 assert.deepEqual(after.payload.goal_profile,profile);assert.deepEqual((await readExactManagerProgramV1(c,grant,original.payload.program_id,original.fact_id)).payload.goal_profile,input.goal_profile);
});

test("active intake permits no stage and keeps optional true sowing dates within recorded season",()=>{
 const period={start_date:"2026-09-01",end_date:"2027-03-01"};
 const sow={earliest_date:"2026-10-01",latest_date:"2026-10-10"};
 for(const stage of [undefined,"开花","暂不清楚"]){
  const active_season_intake={...period,...(stage===undefined?{}:{manager_reported_stage:stage}),manager_reported_sowing:sow};
  const item=managerProgramCreateV1.parse({...input,active_season_intake}).active_season_intake!;
  assert.equal(item.manager_reported_stage,stage);assert.deepEqual(item.manager_reported_sowing,sow);
 }
 const absent=managerProgramCreateV1.parse({...input,active_season_intake:period}).active_season_intake!;
 assert.equal(absent.manager_reported_stage,undefined);assert.equal(absent.manager_reported_sowing,undefined);
 for(const stage of ["", " ", "\u0001", null])assert.equal(managerProgramCreateV1.safeParse({...input,active_season_intake:{...period,manager_reported_stage:stage}}).success,false);
 assert.equal(managerProgramCreateV1.safeParse({...input,active_season_intake:{...period,manager_reported_sowing:{earliest_date:"2026-08-01",latest_date:"2026-10-10"}}}).success,false);
 assert.equal(managerProgramCreateV1.safeParse({...input,active_season_intake:{...period,start_date:"",end_date:""}}).success,false);
});

const stagePglite=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test("active intake actual SQL reads exact optional stage and independent sowing; duplicates, malformed and wrong scope remain excluded",{skip:!stagePglite},async()=>{
 const {PGlite}=await import(pathToFileURL(stagePglite!).href),db=new PGlite();
 try{
  await db.exec("CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,status text,crop text,start_date date,end_date date,updated_ts_ms bigint);CREATE TABLE public.facts(fact_id text,source text,record_json jsonb)");
  const sow={earliest_date:"2026-10-01",latest_date:"2026-10-10"};
  const add=async(sid:string,stage:unknown,rawSowing:unknown,project=grant.project_id,duplicates=false)=>{
    await db.query("INSERT INTO public.field_season_index_v1 VALUES ($1,$2,$3,'ACTIVE','wheat','2026-09-01','2027-03-01',5)",[grant.tenant_id,grant.field_id,sid]);
    const record={type:"field_season_upserted_v1",entity:{tenant_id:grant.tenant_id,field_id:grant.field_id,season_id:sid},payload:{project_id:project,group_id:grant.group_id,updated_ts_ms:5,crop:"wheat",status:"ACTIVE",start_date:"2026-09-01",end_date:"2027-03-01",intake_semantics:"TEST_ONLY_MANAGER_REPORTED_ACTIVE_SEASON",...(stage===undefined?{}:{manager_reported_stage:stage}),...(rawSowing===undefined?{}:{manager_reported_sowing:rawSowing})}};
    await db.query("INSERT INTO public.facts VALUES ($1,'control',$2::jsonb)",[sid,JSON.stringify(record)]);
    if(duplicates)await db.query("INSERT INTO public.facts VALUES ($1,'control',$2::jsonb)",[sid+"-duplicate",JSON.stringify(record)]);
  };
  await add("no-stage",undefined,sow);
  await add("known-stage","开花",sow);
  await add("no-history",undefined,undefined);
  await add("bad-stage"," ",sow);
  await add("bad-sowing","出苗",{earliest_date:"2026-08-01",latest_date:"2026-09-01"});
  await add("dupe",undefined,sow,grant.project_id,true);
  await add("foreign","开花",sow,"foreign-project");
  const result=await listManagerActiveSeasonThermalDeclarationsV1(db as unknown as PoolClient,grant);
  assert.deepEqual(result.stages,{"bad-sowing":"出苗","known-stage":"开花"});
  assert.deepEqual({...result.sowing},{"known-stage":sow,"no-stage":sow});
 }finally{await db.close();}
});
