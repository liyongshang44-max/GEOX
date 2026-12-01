import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { registerProductV1Routes } from "./product_v1.js";
import type { FopReadSourcesV0 } from "../product_projection/customer/irrigation_outcome_case_v1.js";

function tokens() {
  return JSON.stringify({ version:"ao_act_tokens_v0",tokens:[{
    token:"fop-read-token",token_id:"fop-read",actor_id:"actor-read",tenant_id:"t",
    project_id:"p",group_id:"g",role:"client",scopes:[],revoked:false,allowed_field_ids:["field-a"]
  }] });
}
function sources(): FopReadSourcesV0 {
  const scope={tenant_id:"t",project_id:"p",group_id:"g",field_id:"field-a"};
  return {scope,case_record:{scope,ref:{kind:"CASE",id:"case-a",version:1,content_hash:"sha256:case"},current:true,decision:"DEFER"},
    link_candidates:[],facts:[],observations:[],costs:[]};
}
test("FOP GET is unavailable without the independently authorized FDW source; no writes ever registered",async()=>{
 const prior=process.env.GEOX_TOKENS_JSON, priorEnv=process.env.GEOX_RUNTIME_ENV;
 process.env.GEOX_TOKENS_JSON=tokens();process.env.GEOX_RUNTIME_ENV="test";
 try{
  const app=Fastify();registerProductV1Routes(app,{} as never);
  await app.ready();const path="/api/product/v1/fields/field-a/irrigation-events/case-a";
  assert.equal((await app.inject({method:"GET",url:path})).statusCode,401);
  const r=await app.inject({method:"GET",url:path,headers:{authorization:"Bearer fop-read-token"}});
  assert.equal(r.statusCode,503);assert.equal(r.json().error,"FOP_CASE_SOURCE_AUTHORITY_UNAVAILABLE");
  for(const method of ["POST","PUT","PATCH","DELETE"] as const)
    assert.equal((await app.inject({method,url:path,headers:{authorization:"Bearer fop-read-token"}})).statusCode,404);
  await app.close();
 }finally{if(prior===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=prior;
 if(priorEnv===undefined)delete process.env.GEOX_RUNTIME_ENV;else process.env.GEOX_RUNTIME_ENV=priorEnv;}
});
test("FOP injected trusted source: exact field, current case, no inferred execution, no cache",async()=>{
 const prior=process.env.GEOX_TOKENS_JSON,priorEnv=process.env.GEOX_RUNTIME_ENV;
 process.env.GEOX_TOKENS_JSON=tokens();process.env.GEOX_RUNTIME_ENV="test";
 try{
  let calls=0;
  const app=Fastify();registerProductV1Routes(app,{} as never,{
    irrigationEventReader:async()=>{calls++;return sources();},
  });await app.ready();
  const path="/api/product/v1/fields/field-a/irrigation-events/case-a";
  const r=await app.inject({method:"GET",url:path,headers:{authorization:"Bearer fop-read-token"}});
  assert.equal(r.statusCode,200,r.body);assert.equal(r.headers["cache-control"],"no-store");
  const p=r.json().projection;assert.equal(p.business_decision.kind,"DEFER");
  assert.equal(p.case_link.status,"UNLINKED");assert.equal(p.execution.status,"NOT_STARTED");
  assert.equal(p.cost.total_actual_cost,null);assert.equal(p.outcome.agronomic_causal_effect,"NOT_ESTABLISHED");
  assert.equal((await app.inject({method:"GET",url:"/api/product/v1/fields/field-b/irrigation-events/case-a",
    headers:{authorization:"Bearer fop-read-token"}})).statusCode,404);
  assert.equal((await app.inject({method:"GET",url:"/api/product/v1/fields/field-a/irrigation-events/another",
    headers:{authorization:"Bearer fop-read-token"}})).statusCode,404);
  assert.equal(calls,2,"out of scope must be blocked before provider call");
  await app.close();
 }finally{if(prior===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=prior;
 if(priorEnv===undefined)delete process.env.GEOX_RUNTIME_ENV;else process.env.GEOX_RUNTIME_ENV=priorEnv;}
});
test("FOP does not leak a provider response for the wrong tenant or field",async()=>{
 const old=process.env.GEOX_TOKENS_JSON, oldEnv=process.env.GEOX_RUNTIME_ENV;
 process.env.GEOX_TOKENS_JSON=tokens();process.env.GEOX_RUNTIME_ENV="test";
 try {const app=Fastify();registerProductV1Routes(app,{} as never,{irrigationEventReader:async()=>{
  const v=sources();v.scope.tenant_id="other";v.case_record.scope.tenant_id="other";return v;
 }});await app.ready();
 const r=await app.inject({method:"GET",url:"/api/product/v1/fields/field-a/irrigation-events/case-a",headers:{authorization:"Bearer fop-read-token"}});
 assert.equal(r.statusCode,404);assert.ok(!r.body.includes("sha256:case"));
 await app.close();}
 finally{if(old===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=old;
 if(oldEnv===undefined)delete process.env.GEOX_RUNTIME_ENV;else process.env.GEOX_RUNTIME_ENV=oldEnv;}
});
