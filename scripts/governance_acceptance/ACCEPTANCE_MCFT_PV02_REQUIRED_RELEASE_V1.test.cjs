'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {enforcePv02,plan,subjectFromPR,exactSuccessfulJobs,CENTRAL,MAIN_CI,PHASES}=require('./MCFT_PV02_REQUIRED_RELEASE_V1.cjs');
const head='a'.repeat(40),base='b'.repeat(40),repository={id:1133526122,full_name:'fixture/GEOX'},other='c'.repeat(40);
const file={filename:'apps/server/src/runtime/twin_runtime/customer_soil_evidence_ingress_v1.ts',status:'added'};
function fixture(options={}){
 const files=options.files||[file],pr={number:41,state:'open',changed_files:files.length,head:{sha:head,ref:'feature',repo:repository},base:{sha:base,ref:'main',repo:repository},body:'Candidate claims PASS'};
 const event={pull_request:pr,repository};
 const subject=subjectFromPR(pr,repository.full_name,repository.id);
 const identity={number:41,head:{sha:head,ref:'feature',repo:{id:repository.id}},base:{sha:base,ref:'main',repo:{id:repository.id}}};
 const makeRun=(path,id,wid)=>({id,run_attempt:1,head_sha:head,event:'pull_request',status:'completed',conclusion:'success',pull_requests:[identity],repository,head_repository:repository,workflow_id:wid,path});
 const central={...makeRun(CENTRAL,10,100),...options.run};
 const main={...makeRun(MAIN_CI,20,200),...options.mainRun};
 const required=options.files?[]:plan(files).required;
 const jobs=(r,names)=>names.map((name,i)=>({id:r.id*100+i,name,status:'completed',conclusion:'success',run_id:r.id,run_attempt:r.run_attempt,head_sha:head}));
 const centralJobs=jobs(central,required).map((j,i)=>i===0?{...j,...options.job}:j);
 const mainJobs=jobs(main,['build-test','acceptance']).map((j,i)=>i===0?{...j,...options.mainJob}:j);
 let reads=0;
 const list=options.missing?[]:options.runs?options.runs(central):[central];
 const get=async p=>{
  if(p.includes('/files?'))return files;
  if(p==='/actions/workflows/'+CENTRAL.split('/').pop())return {id:100,path:CENTRAL};
  if(p==='/actions/workflows/ci.yml')return {id:200,path:MAIN_CI};
  if(p.includes('/workflows/100/runs?')){reads++;const r=options.laterRuns&&reads>1?options.laterRuns(central):list;return {total_count:r.length,workflow_runs:r};}
  if(p.includes('/workflows/200/runs?'))return {total_count:1,workflow_runs:[main]};
  if(p==='/actions/runs/20')return main;
  if(/^\/actions\/runs\/\d+$/.test(p)){const id=Number(p.split('/').pop());return [...(options.laterRuns&&reads>1?options.laterRuns(central):list),central].find(r=>r.id===id)||null;}
  if(p.includes('/actions/runs/20/attempts/'))return {total_count:mainJobs.length,jobs:mainJobs};
  if(p.includes('/jobs?')){const j=options.emptyJobs?[]:centralJobs;return {total_count:j.length,jobs:j};}
  if(p==='/pulls/41')return pr;
  if(p==='/git/ref/heads/main')return {object:{sha:base}};
  throw Error('UNEXPECTED_API:'+p);
 };
 return {get,pr,event,subject,identity,checkedOutBase:base,wait:async()=>{},maxPolls:1};
}
const reject=(o,re)=>assert.rejects(enforcePv02(fixture(o)),re);
test('R1+R2 ordinary product succeeds only with both exact workflows and real jobs',async()=>{
 const r=await enforcePv02(fixture());assert.equal(r.disposition,'PV02_REQUIRED_REGRESSIONS_PASS');
 assert.equal(r.central.run_id,10);assert.equal(r.central.workflow_id,100);assert.equal(r.main.run_id,20);assert.equal(r.main.workflow_id,200);
 for(const x of [r.central,r.main]){assert.equal(x.pr_number,41);assert.equal(x.base_sha,base);assert.equal(x.head_sha,head);assert.equal(x.run_attempt,1);assert.equal(x.repository,repository.full_name);}
});
for(const conclusion of ['failure','skipped','cancelled'])test('R1 actual required job '+conclusion,()=>reject({job:{conclusion}},/PV02_JOB_NOT_SUCCESS/));
test('R1 missing actual run',()=>reject({missing:true},/PV02_REQUIRED_RUN_MISSING/));
test('R1 candidate body cannot replace actual jobs',()=>reject({emptyJobs:true},/PV02_REQUIRED_JOB_CARDINALITY/));
test('R1 actual central failure despite main CI success',()=>reject({run:{conclusion:'failure'}},/PV02_RUN_NOT_SUCCESS/));
test('R1 candidate deletes trusted workflow',()=>reject({files:[{filename:CENTRAL,status:'removed'}]},/PV02_CONTROL_CHANGE/));
test('R1 candidate renames gate',()=>reject({files:[{filename:'x.cjs',previous_filename:'scripts/governance_acceptance/ACCEPTANCE_MCFT_RELEASE_LANE_V1.cjs',status:'renamed'}]},/PV02_CONTROL_CHANGE/));
test('R1 mixed product cannot edit another workflow',()=>reject({files:[file,{filename:'.github/workflows/ci.yml',status:'modified'}]},/PV02_MIXED_CONTROL_DIFF/));
test('R1 unrelated product and historical registry preserve existing lane',async()=>{
 for(const filename of ['apps/web/src/manager.ts','docs/digital_twin/mcft/MCFT-CANDIDATE-AUTHORITY-REGISTRY-V1.json']){
  assert.equal((await enforcePv02(fixture({files:[{filename,status:'modified'}]}))).disposition,'NOT_PV02_EXISTING_LANE');
 }
});
test('R1 phase obligation derives from actual diff including mixed paths',()=>{
 const r=plan([file,{filename:'unrelated.ts',status:'modified'}]);assert(r.required.includes(PHASES.ingress));assert(!r.required.includes(PHASES.math));
});
test('R2 same head other PR rejected',()=>reject({runs:r=>[{...r,pull_requests:[{...r.pull_requests[0],number:42}]}]},/PV02_REQUIRED_RUN_MISSING/));
test('R2 same head other base rejected',()=>reject({runs:r=>[{...r,pull_requests:[{...r.pull_requests[0],base:{...r.pull_requests[0].base,sha:other}}]}]},/PV02_REQUIRED_RUN_MISSING/));
test('R2 same PR different HEAD rejected',()=>reject({run:{head_sha:other}},/PV02_REQUIRED_RUN_MISSING/));
test('R2 different workflow id rejected',()=>reject({run:{workflow_id:101}},/PV02_RUN_WORKFLOW_ID/));
test('R2 different workflow path rejected',()=>reject({run:{path:MAIN_CI}},/PV02_RUN_WORKFLOW_PATH/));
test('R2 same run different job attempt rejected',()=>reject({job:{run_attempt:2}},/PV02_JOB_RUN_ATTEMPT/));
test('R2 other run same-named job rejected',()=>reject({job:{run_id:99}},/PV02_JOB_RUN_ID/));
test('R2 old attempt successful, current attempt failed',()=>reject({run:{run_attempt:2,conclusion:'failure'}},/PV02_RUN_NOT_SUCCESS/));
test('R2 old run success newer failure',()=>reject({runs:r=>[r,{...r,id:11,conclusion:'failure'}]},/PV02_RUN_NOT_SUCCESS/));
test('R2 pending exact CI rejected',()=>reject({run:{status:'in_progress',conclusion:null}},/PV02_REQUIRED_RUN_MISSING/));
test('R2 cancelled CI rejected',()=>reject({run:{conclusion:'cancelled'}},/PV02_RUN_NOT_SUCCESS/));
test('R2 missing PR metadata rejected',()=>reject({run:{pull_requests:[]}},/PV02_RUN_PR_METADATA_MISSING/));
test('R2 other repository rejected',()=>reject({run:{repository:{id:99,full_name:'other/GEOX'}}},/PV02_RUN_REPOSITORY_ID/));
test('R2 merge group cannot substitute for PR',()=>reject({run:{event:'merge_group'}},/PV02_REQUIRED_RUN_MISSING/));
test('R2 new run during readback invalidates success',()=>reject({laterRuns:r=>[r,{...r,id:11,conclusion:'failure'}]},/PV02_RUN_MOVED_DURING_READBACK/));
test('R2 actual main CI failure invalidates successful central',()=>reject({mainRun:{conclusion:'failure'}},/PV02_RUN_NOT_SUCCESS/));
test('R2 actual main CI wrong job attempt invalidates successful central',()=>reject({mainJob:{run_attempt:2}},/PV02_JOB_RUN_ATTEMPT/));
test('R2 actual main CI same HEAD wrong PR is rejected by identical shared verifier',async()=>{
 const f=fixture({mainRun:{pull_requests:[{...fixture().identity,number:42}]}});
 await assert.rejects(exactSuccessfulJobs({get:f.get,subject:f.subject,path:MAIN_CI,required:['build-test','acceptance'],wait:f.wait,maxPolls:1}),/PV02_REQUIRED_RUN_MISSING/);
});

test('R2 newer run appearing after independent Main CI check invalidates gate',async()=>{
 const f=fixture();let lists=0;const get=async p=>{
  if(p.includes('/workflows/100/runs?')&&++lists===3){
   const x=await f.get(p),newer={...x.workflow_runs[0],id:99,conclusion:'failure'};
   return {total_count:2,workflow_runs:[...x.workflow_runs,newer]};
  }
  if(p==='/actions/runs/99'){const x=await f.get('/actions/runs/10');return {...x,id:99,conclusion:'failure'};}
  return f.get(p);
 };
 await assert.rejects(enforcePv02({...f,get}),/PV02_FINAL_RUN_MOVED/);
});
