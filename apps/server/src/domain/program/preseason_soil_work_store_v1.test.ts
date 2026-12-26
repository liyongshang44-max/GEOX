import assert from "node:assert/strict";
import {test} from "node:test";
import {savePreseasonSoilWorkV1,readPreseasonSoilWorkV1} from "./preseason_soil_work_store_v1.js";
const fixture=()=>{
 const a={tenant_id:"t",project_id:"p",group_id:"g",field_id:"f",actor_id:"manager"};
 const scope={tenant_id:"t",project_id:"p",group_id:"g",field_id:"f"};
 const p={fact_id:"p1",source:"manager/field-program/v1",payload:{...scope,program_id:"program",season_id:"season",status:"DRAFT"}};
 const b={fact_id:"b1",snapshot:{scope:{...scope,season_id:"season",zone_id:null}},basis:{program_id:"program",program_fact_id:"p1",status:"PARTIAL",authority_state:"TRACE_ONLY",test_only:true,action_authority:false,production_eligible:false}};
 const i={request_id:"req",expected_program_fact_id:"p1",basis_fact_id:"b1",reason:"Current soil report",responsible_party:null};
 const facts:any[]=[];let current="p1",allowed=true,seasonStatus="PLANNED";
 const ports={exact:async(program:string,fact:string)=>{if(program!=="program"||fact!=="p1")throw Error("NOT_FOUND");return p;},current:async()=>({...p,fact_id:current}),basis:async(fact:string)=>{if(fact!=="b1")throw Error("NOT_FOUND");return b;},check:()=>{if(!allowed)throw Error("DENIED");}};
 const db={query:async(sql:string,args:any[]=[])=>{
  if(sql.includes("FOR UPDATE"))return {rows:[{field_id:"f"}],rowCount:1};
  if(sql.includes("field_season_index_v1"))return {rows:[{status:seasonStatus}],rowCount:1};
  if(sql.includes("clock_timestamp"))return {rows:[{now:"2026-12-12T02:00:00.000Z"}],rowCount:1};
  if(sql.startsWith("INSERT")){if(facts.some(r=>r.fact_id===args[0]))return {rows:[],rowCount:0};facts.push({fact_id:args[0],occurred_at:args[1],source:args[2],record_json:JSON.parse(args[3])});return {rows:[{fact_id:args[0]}],rowCount:1};}
  if(sql.startsWith("SELECT fact_id")){const rows=facts.filter(r=>r.source===args[0]&&["tenant_id","project_id","group_id","field_id","program_id","author_id"].every((k,j)=>r.record_json.payload[k]===args[j+1])&&(args.length===7||r.fact_id===args[7]));return {rows:structuredClone(rows),rowCount:rows.length};}
  throw Error("UNEXPECTED_SQL");
 }};
 return {a,i,db,ports,facts,advance:()=>{current="p2";},deny:()=>{allowed=false;},close:()=>{seasonStatus="CLOSED";}};
};
test("append and exact replay preserve a single note, historical reads survive program revision",async()=>{
 const f=fixture(),saved=await savePreseasonSoilWorkV1(f.db,f.a,"program",f.i,f.ports);
 assert.equal(saved.draft.persisted,true);assert.equal(saved.draft.action_authority,false);assert.equal(saved.idempotent_replay,false);
 f.advance();const replay=await savePreseasonSoilWorkV1(f.db,f.a,"program",f.i,f.ports);assert.equal(replay.idempotent_replay,true);assert.equal(replay.fact_id,saved.fact_id);assert.equal(f.facts.length,1);
 const items=await readPreseasonSoilWorkV1(f.db,f.a,"program",f.ports);assert.deepEqual(items[0].draft,saved.draft);
});
test("request conflict and stale new draft are denied without another write",async()=>{
 const f=fixture();await savePreseasonSoilWorkV1(f.db,f.a,"program",f.i,f.ports);
 await assert.rejects(savePreseasonSoilWorkV1(f.db,f.a,"program",{...f.i,reason:"different"},f.ports),/WORK_REQUEST_CONFLICT/);
 f.advance();await assert.rejects(savePreseasonSoilWorkV1(f.db,f.a,"program",{...f.i,request_id:"new"},f.ports),/WORK_VERSION_CONFLICT/);assert.equal(f.facts.length,1);
});
test("cross-scope reads, foreign manager, revoked access, injected fields",async()=>{
 const f=fixture();await savePreseasonSoilWorkV1(f.db,f.a,"program",f.i,f.ports);
 for(const k of ["tenant_id","project_id","group_id","field_id","actor_id"] as const)assert.deepEqual(await readPreseasonSoilWorkV1(f.db,{...f.a,[k]:"other"},"program",f.ports),[]);
 await assert.rejects(savePreseasonSoilWorkV1(f.db,f.a,"program",{...f.i,executor_id:"fake"},f.ports),/WORK_INTENT_INVALID/);
 f.deny();await assert.rejects(readPreseasonSoilWorkV1(f.db,f.a,"program",f.ports),/DENIED/);assert.equal(f.facts.length,1);
});
test("tampered stored draft fails closed",async()=>{
 const f=fixture();await savePreseasonSoilWorkV1(f.db,f.a,"program",f.i,f.ports);f.facts[0].record_json.payload.work_draft.action_authority=true;
 await assert.rejects(readPreseasonSoilWorkV1(f.db,f.a,"program",f.ports),/WORK_STORED_INTEGRITY_INVALID/);
});


test("closed season denies new planning work while preserving exact replay and historical read",async()=>{
 const f=fixture(),saved=await savePreseasonSoilWorkV1(f.db,f.a,"program",f.i,f.ports);f.close();
 const replay=await savePreseasonSoilWorkV1(f.db,f.a,"program",f.i,f.ports);assert.equal(replay.idempotent_replay,true);assert.equal(replay.fact_id,saved.fact_id);
 await assert.rejects(savePreseasonSoilWorkV1(f.db,f.a,"program",{...f.i,request_id:"after-close"},f.ports),/WORK_SEASON_NOT_OPEN/);
 assert.equal(f.facts.length,1);const read=await readPreseasonSoilWorkV1(f.db,f.a,"program",f.ports);assert.equal(read[0].fact_id,saved.fact_id);
});
