'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {enforcePv02,plan}=require('./MCFT_PV02_REQUIRED_RELEASE_V1.cjs');
const head='a'.repeat(40),base='b'.repeat(40);
const file={filename:'apps/server/src/runtime/twin_runtime/customer_soil_evidence_ingress_v1.ts',status:'added'};
function fixture(options={}){
 const files=options.files||[file],pr={number:41,state:'open',changed_files:files.length,head:{sha:head},base:{sha:base,ref:'main'},body:'Candidate claims PASS'};
 const event={pull_request:pr};
 const run={id:10,run_attempt:1,head_sha:head,event:'pull_request',status:'completed',conclusion:'success',pull_requests:[{number:41,head:{sha:head},base:{sha:base}}],...options.run};
 let jobs=(options.files?[]:plan(files).required.map(name=>({name,status:'completed',conclusion:'success'})));
 if(options.job)jobs=jobs.map((j,i)=>i===0?{...j,...options.job}:j);
 const get=async p=>{
  if(p.includes('/files?'))return files;
  if(p.includes('/runs?'))return {workflow_runs:options.missing?[]:[run]};
  if(p.includes('/jobs?'))return {jobs:options.emptyJobs?[]:jobs};
  if(p==='/pulls/41')return pr;
  if(p==='/git/ref/heads/main')return {object:{sha:base}};
  throw Error('UNEXPECTED_API:'+p);
 };
 return {get,pr,event,checkedOutBase:base,wait:async()=>{}};
}
test('R1 ordinary product success uses actual jobs',async()=>assert.equal((await enforcePv02(fixture())).disposition,'PV02_REQUIRED_REGRESSIONS_PASS'));
for(const conclusion of ['failure','skipped','cancelled'])test('R1 actual job '+conclusion,async()=>await assert.rejects(enforcePv02(fixture({job:{conclusion}})),/PV02_JOB_NOT_SUCCESS/));
test('R1 missing actual run',async()=>await assert.rejects(enforcePv02(fixture({missing:true})),/PV02_REQUIRED_RUN_MISSING/));
test('R1 candidate body cannot replace actual jobs',async()=>await assert.rejects(enforcePv02(fixture({emptyJobs:true})),/PV02_REQUIRED_JOB_CARDINALITY/));
test('R1 other PR success cannot substitute',async()=>await assert.rejects(enforcePv02(fixture({run:{pull_requests:[{number:42,head:{sha:head},base:{sha:base}}]}})),/PV02_REQUIRED_RUN_MISSING/));
test('R1 candidate deletes trusted workflow',async()=>await assert.rejects(enforcePv02(fixture({files:[{filename:'.github/workflows/mcft-pv02-product-ci-applicability.yml',status:'removed'}]})),/PV02_CONTROL_CHANGE/));
test('R1 candidate renames gate',async()=>await assert.rejects(enforcePv02(fixture({files:[{filename:'x.cjs',previous_filename:'scripts/governance_acceptance/ACCEPTANCE_MCFT_RELEASE_LANE_V1.cjs',status:'renamed'}]})),/PV02_CONTROL_CHANGE/));
test('R1 unrelated product and historical registry preserve existing lane',async()=>{
 for(const filename of ['apps/web/src/manager.ts','docs/digital_twin/mcft/MCFT-CANDIDATE-AUTHORITY-REGISTRY-V1.json']){
  assert.equal((await enforcePv02(fixture({files:[{filename,status:'modified'}]}))).disposition,'NOT_PV02_EXISTING_LANE');
 }
});
