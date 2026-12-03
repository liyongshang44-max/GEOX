'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {enforcePv02,plan,subjectFromPR,exactSuccessfulJobs,CENTRAL,MAIN_CI,RELEASE_LANE,PHASES}=require('./MCFT_PV02_REQUIRED_RELEASE_V1.cjs');
const {validateReceipt}=require('./VALIDATE_MCFT_PV02_NATIVE_RECEIPT_V1.cjs');
const {classifyW24Maintenance,W24_MAINTENANCE_PATHS}=require('./MCFT_PV02_PRODUCT_CI_APPLICABILITY_V1.cjs');
const w24Files=W24_MAINTENANCE_PATHS.map((filename,i)=>({filename,status:i>=4?'added':'modified'}));
const head='a'.repeat(40),base='b'.repeat(40),repository={id:1133526122,full_name:'fixture/GEOX',owner:{login:'author',id:12345,type:'User'}},other='c'.repeat(40);
const file={filename:'apps/server/src/runtime/twin_runtime/customer_soil_evidence_ingress_v1.ts',status:'added'};
const control='scripts/governance_acceptance/MCFT_PV02_REQUIRED_RELEASE_V1.cjs';
const i1='scripts/runtime_acceptance/ACCEPTANCE_MCFT_PV02_I1_NATIVE_MQTT.ts';
function authorization(mode='control-maintenance',overrides={}){
 return {id:700,user:{login:'author',id:12345,type:'User'},state:'COMMENTED',commit_id:head,submitted_at:'2026-11-29T08:00:00Z',author_association:'OWNER',body:'OWNER_RELEASE_AUTHORIZE_TEST_ONLY repository=fixture/GEOX pr=41 base='+base+' head='+head+' mode='+mode,...overrides};
}
function fixture(options={}){
 const files=options.files||[file],pr={number:41,state:'open',changed_files:files.length,head:{sha:head,ref:'feature',repo:repository},base:{sha:base,ref:'main',repo:repository},user:{login:'author'},body:'Candidate claims PASS'};
 const event={pull_request:pr,repository};
 const subject=subjectFromPR(pr,repository.full_name,repository.id);
 const identity={number:41,head:{sha:head,ref:'feature',repo:{id:repository.id}},base:{sha:base,ref:'main',repo:{id:repository.id}}};
 const makeRun=(path,id,wid)=>({id,run_attempt:1,head_sha:head,event:'pull_request',status:'completed',conclusion:'success',pull_requests:[identity],repository,head_repository:repository,workflow_id:wid,path});
 const central={...makeRun(CENTRAL,10,100),...options.run},main={...makeRun(MAIN_CI,20,200),...options.mainRun},release={...makeRun(RELEASE_LANE,30,300),...options.releaseRun};
 const bline=makeRun('.github/workflows/bline-protected-main-successor-baseline-v1.yml',40,400);
 const w3=makeRun('.github/workflows/bline-w3-decision-approval-authority.yml',50,500);
 const w24Specs=[
  ['.github/workflows/bline-w2-caller-read-write-boundary.yml',60,600,['bounded-closure','commercial-read-only-proof']],
  ['.github/workflows/bline-w4-execution-device-receipt-provenance.yml',70,700,['bounded-closure','commercial-provenance-proof']],
  ['.github/workflows/mcft-cap-09-ea5e2-runtime-dependency-graph.yml',80,800,['dependency-closure','scientific-core-requalification']]
 ];
 const w24Runs=w24Specs.map(([path,id,wid,names])=>({path,id,wid,names,run:{...makeRun(path,id,wid),...(options.w24Failed===id?{conclusion:'failure'}:{})}}));
 const obligation=plan(files),required=obligation?.required||[];
 const jobs=(r,names)=>names.map((name,i)=>({id:r.id*100+i,name,status:'completed',conclusion:'success',run_id:r.id,run_attempt:r.run_attempt,head_sha:head}));
 const centralJobs=jobs(central,required).map((j,i)=>i===0?{...j,...options.job}:j);
 const mainJobs=jobs(main,['build-test','acceptance']).map((j,i)=>i===0?{...j,...options.mainJob}:j);
 const releaseJobs=jobs(release,['mcft-release-lane-pr-selftest']).map((j,i)=>i===0?{...j,...options.releaseJob}:j);
 const blineJobs=jobs(bline,['baseline-evidence','current-main-w2-commercial-regression','b1-w3-commercial-regression']).map((j,i)=>i===2?{...j,...options.blineJob}:j);
 const w3Jobs=jobs(w3,['bounded-closure','commercial-authority-proof']).map((j,i)=>i===1?{...j,...options.w3Job}:j);
 let reads=0;
 const list=options.missing?[]:options.runs?options.runs(central):[central];
 const reviews=options.reviews??(options.approval?[authorization(obligation.mode)]:[]);
 let reviewReads=0;
 const get=async p=>{
  if(p.includes('/files?'))return files;
  for(const w of w24Runs){
    if(p==='/actions/workflows/'+w.path.split('/').pop())return {id:w.wid,path:w.path};
    if(p.includes('/workflows/'+w.wid+'/runs?'))return {total_count:options.w24Missing===w.id?0:1,workflow_runs:options.w24Missing===w.id?[]:[w.run]};
    if(p==='/actions/runs/'+w.id)return w.run;
    if(p.includes('/actions/runs/'+w.id+'/attempts/')){const j=jobs(w.run,w.names).map((j,i)=>i===1&&options.w24Skipped===w.id?{...j,conclusion:'skipped'}:j);return {total_count:j.length,jobs:j};}
  }
  if(p==='/contents/.github/workflows/bline-w3-decision-approval-authority.yml?ref='+base)return {type:'file',sha:options.w3OldBlob||'84d104c667b577734ac2e5892a15cafdb3a25a06'};
  if(p==='/contents/.github/workflows/bline-w3-decision-approval-authority.yml?ref='+head)return {type:'file',sha:options.w3NewBlob||'a2d3cf6dbaf585f5a252b93395f187496b2efcc0'};
  if(p==='/actions/workflows/bline-w3-decision-approval-authority.yml')return {id:500,path:'.github/workflows/bline-w3-decision-approval-authority.yml'};
  if(p.includes('/workflows/500/runs?'))return {total_count:options.missingW3?0:1,workflow_runs:options.missingW3?[]:[w3]};
  if(p==='/actions/runs/50')return w3;
  if(p.includes('/actions/runs/50/attempts/'))return {total_count:w3Jobs.length,jobs:w3Jobs};
  if(p.startsWith('/pulls/41/reviews?'))return options.laterReviews&&++reviewReads>1?options.laterReviews:reviews;
  if(p==='/actions/workflows/'+CENTRAL.split('/').pop())return {id:100,path:CENTRAL};
  if(p==='/actions/workflows/ci.yml')return {id:200,path:MAIN_CI};
  if(p==='/actions/workflows/'+RELEASE_LANE.split('/').pop())return {id:300,path:RELEASE_LANE};
  if(p==='/actions/workflows/bline-protected-main-successor-baseline-v1.yml')return {id:400,path:'.github/workflows/bline-protected-main-successor-baseline-v1.yml'};
  if(p.includes('/workflows/400/runs?'))return {total_count:options.missingBline?0:1,workflow_runs:options.missingBline?[]:[bline]};
  if(p==='/actions/runs/40')return bline;
  if(p.includes('/actions/runs/40/attempts/'))return {total_count:blineJobs.length,jobs:blineJobs};
  if(p.includes('/workflows/100/runs?')){reads++;const r=options.laterRuns&&reads>1?options.laterRuns(central):list;return {total_count:r.length,workflow_runs:r};}
  if(p.includes('/workflows/200/runs?'))return {total_count:1,workflow_runs:[main]};
  if(p.includes('/workflows/300/runs?'))return {total_count:1,workflow_runs:[release]};
  if(p==='/actions/runs/20')return main;
  if(p==='/actions/runs/30')return release;
  if(/^\/actions\/runs\/\d+$/.test(p)){const id=Number(p.split('/').pop());return [...(options.laterRuns&&reads>1?options.laterRuns(central):list),central].find(r=>r.id===id)||null;}
  if(p.includes('/actions/runs/20/attempts/'))return {total_count:mainJobs.length,jobs:mainJobs};
  if(p.includes('/actions/runs/30/attempts/'))return {total_count:releaseJobs.length,jobs:releaseJobs};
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
test('R1 candidate deletes trusted workflow',()=>assert.throws(()=>plan([{filename:CENTRAL,status:'removed'}]),/PV02_CONTROL_DIFF_UNSUPPORTED/));
test('R1 candidate renames gate',()=>assert.throws(()=>plan([{filename:'x.cjs',previous_filename:'scripts/governance_acceptance/ACCEPTANCE_MCFT_RELEASE_LANE_V1.cjs',status:'renamed'}]),/PV02_CONTROL_DIFF_UNSUPPORTED/));
test('R1 product and workflow control changes cannot be combined',()=>assert.throws(()=>plan([file,{filename:'.github/workflows/ci.yml',status:'modified'}]),/PV02_CONTROL_PRODUCT_MIXED/));
test('R1 main CI workflow has an Owner-authorized maintenance path',()=>{const p=plan([{filename:'.github/workflows/ci.yml',status:'modified'}]);assert.equal(p.mode,'control-maintenance');assert.equal(p.requireOwnerAuthorization,true);});
test('R1 unrelated product and historical registry preserve existing lane',async()=>{
 for(const filename of ['apps/web/src/manager.ts','docs/digital_twin/mcft/MCFT-CANDIDATE-AUTHORITY-REGISTRY-V1.json'])assert.equal((await enforcePv02(fixture({files:[{filename,status:'modified'}]}))).disposition,'NOT_PV02_EXISTING_LANE');
});
test('R1 phase obligation derives from actual diff including mixed paths',()=>{
 const r=plan([file,{filename:'unrelated.ts',status:'modified'}]);assert(r.required.includes(PHASES.ingress));assert(!r.required.includes(PHASES.math));
});
test('R1 protected control maintenance has a bounded Owner authorization path',()=>{
 const p=plan([{filename:control,status:'modified'}]);assert.equal(p.mode,'control-maintenance');assert.equal(p.requireOwnerAuthorization,true);assert.equal(p.requireReleaseLaneSelftest,true);
});
test('R1 approved exact control-only maintenance passes central, main and release selftest',async()=>{
 const r=await enforcePv02(fixture({files:[{filename:control,status:'modified'}],approval:true}));
 assert.equal(r.disposition,'PV02_CONTROL_MAINTENANCE_PASS');assert.equal(r.owner_release_authorization.owner_login,'author');assert.equal(r.owner_release_authorization.independent_human_approval,false);assert.equal(r.release_lane.run_id,30);
});
test('R1 central workflow can be repaired without requiring its own missing run',()=>{const p=plan([{filename:CENTRAL,status:'modified'}]);assert.equal(p.requireCentralRegression,false);assert.equal(p.requireReleaseLaneSelftest,true);});
test('R1 release workflow can be repaired without requiring its own candidate selftest',()=>{const p=plan([{filename:RELEASE_LANE,status:'modified'}]);assert.equal(p.requireCentralRegression,true);assert.equal(p.requireReleaseLaneSelftest,false);});
test('R1 both self-enforcing workflows cannot be changed together',()=>assert.throws(()=>plan([{filename:CENTRAL,status:'modified'},{filename:RELEASE_LANE,status:'modified'}]),/PV02_CONTROL_SELF_GATE_MIXED/));
test('R1 control maintenance without Owner authorization fails closed',()=>reject({files:[{filename:control,status:'modified'}]},/PV02_OWNER_RELEASE_AUTHORIZATION_REQUIRED/));
test('Owner policy: PR author who is not repository owner cannot authorize',()=>reject({files:[{filename:control,status:'modified'}],reviews:[authorization('control-maintenance',{user:{login:'author',id:999,type:'User'}})]},/PV02_OWNER_RELEASE_AUTHORIZATION_REQUIRED/));
test('Owner policy: stale HEAD rejected',()=>reject({files:[{filename:control,status:'modified'}],reviews:[authorization('control-maintenance',{commit_id:other})]},/PV02_OWNER_RELEASE_AUTHORIZATION_REQUIRED/));
test('Owner policy: latest Owner review revokes prior authorization',()=>reject({files:[{filename:control,status:'modified'}],reviews:[authorization(),authorization('control-maintenance',{id:701,body:'REVOKE',submitted_at:'2026-11-29T08:01:00Z'})]},/PV02_OWNER_RELEASE_AUTHORIZATION_REQUIRED/));
test('Owner policy: non-owner association rejected',()=>reject({files:[{filename:control,status:'modified'}],reviews:[authorization('control-maintenance',{author_association:'COLLABORATOR'})]},/PV02_OWNER_RELEASE_AUTHORIZATION_REQUIRED/));
test('Owner policy: unrelated account APPROVED cannot substitute Owner release',()=>reject({files:[{filename:control,status:'modified'}],reviews:[authorization('control-maintenance',{state:'APPROVED',user:{login:'other',id:999,type:'User'},author_association:'COLLABORATOR'})]},/PV02_OWNER_RELEASE_AUTHORIZATION_REQUIRED/));
test('Owner policy: wrong base or wrong scope or wrong PR or repo rejected',async()=>{
 for(const body of [authorization().body.replace('base='+base,'base='+other),authorization().body.replace('mode=control-maintenance','mode=product-shared-regression'),authorization().body.replace('pr=41','pr=42'),authorization().body.replace('fixture/GEOX','other/GEOX'),authorization().body.replace('TEST_ONLY','PRODUCTION')])
  await reject({files:[{filename:control,status:'modified'}],reviews:[authorization('control-maintenance',{body})]},/PV02_OWNER_RELEASE_AUTHORIZATION_REQUIRED/);
});
test('Owner policy: pending review, bot and ordinary review text rejected',async()=>{
 for(const override of [{state:'PENDING'},{user:{login:'author',id:12345,type:'Bot'}},{body:'PASS'}])
  await reject({files:[{filename:control,status:'modified'}],reviews:[authorization('control-maintenance',override)]},/PV02_OWNER_RELEASE_AUTHORIZATION_REQUIRED/);
});
test('Owner policy: authorization withdrawn during CI readback rejects release',()=>reject({files:[{filename:control,status:'modified'}],approval:true,laterReviews:[]},/PV02_OWNER_RELEASE_AUTHORIZATION_REQUIRED/));
test('Owner policy: actual central failure cannot be authorized away',()=>reject({files:[{filename:control,status:'modified'}],approval:true,run:{conclusion:'failure'}},/PV02_RUN_NOT_SUCCESS/));
test('R1 product and control changes cannot be combined',()=>assert.throws(()=>plan([{filename:control,status:'modified'},file]),/PV02_CONTROL_PRODUCT_MIXED/));
test('R1 first PV02 test-entrypoint addition remains possible but requires Owner authorization',async()=>{
 const files=[file,{filename:i1,status:'added'}],p=plan(files);assert.equal(p.mode,'product-shared-regression');assert.equal(p.requireOwnerAuthorization,true);assert(p.required.includes(PHASES.ingress));
 const r=await enforcePv02(fixture({files,approval:true}));assert.equal(r.disposition,'PV02_REQUIRED_REGRESSIONS_PASS');assert.equal(r.owner_release_authorization.head_sha,head);
});
test('R1 existing test-entrypoint modification requires Owner authorization',()=>reject({files:[{filename:i1,status:'modified'}]},/PV02_OWNER_RELEASE_AUTHORIZATION_REQUIRED/));
test('R1 test-entrypoint deletion or rename is rejected',()=>{
 assert.throws(()=>plan([{filename:i1,status:'removed'}]),/PV02_TEST_CONTROL_DIFF_UNSUPPORTED/);
 assert.throws(()=>plan([{filename:'new.ts',previous_filename:i1,status:'renamed'}]),/PV02_TEST_CONTROL_DIFF_UNSUPPORTED/);
});
test('R1 direct MQTT production dependencies trigger native ingress regression',()=>{
 for(const filename of ['apps/server/src/services/device_observation_service_v1.ts','apps/telemetry-ingest/src/mqtt_observation_input_v1.ts','apps/telemetry-ingest/src/mqtt_durable_raw_v1.ts']){
  const p=plan([{filename,status:'modified'}]);assert(p.required.includes(PHASES.ingress),filename);
 }
});
test('R1 explicit ingress test dependencies trigger ingress regression and Owner authorization',()=>{
 for(const filename of ['apps/telemetry-ingest/src/mqtt_observation_input_v1.test.ts','apps/telemetry-ingest/src/mqtt_durable_raw_v1.test.ts','apps/server/src/evidence/physical_qc_v1.test.ts','apps/server/src/evidence/stage1_physical_qc_consumption_guard_v1.test.ts']){
  const p=plan([{filename,status:'modified'}]);assert(p.required.includes(PHASES.ingress));assert.equal(p.requireOwnerAuthorization,true);
 }
});
test('R1 known CAP02-CAP04 regression scripts are test-controlled and reviewed',()=>{
 for(const filename of ['scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_02_DYNAMICS.ts','scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_02_DYNAMICS_NEGATIVE.ts','scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_03_OBSERVATION_ASSIMILATION.ts','scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_03_OBSERVATION_ASSIMILATION_NEGATIVE.ts','scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_04_PURE_FORECAST_MATH.ts','scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_04_PURE_FORECAST_MATH_NEGATIVE.ts']){
  const p=plan([{filename,status:'modified'}]);assert(p.required.includes(PHASES.math));assert.equal(p.requireOwnerAuthorization,true);
 }
});
test('R1 unknown PV02 test entrypoint fails closed until mapped',()=>assert.throws(()=>plan([{filename:'scripts/runtime_acceptance/ACCEPTANCE_MCFT_PV02_NEW_PHASE.ts',status:'added'}]),/PV02_TEST_CONTROL_UNMAPPED/));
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
  if(p.includes('/workflows/100/runs?')&&++lists===3){const x=await f.get(p),newer={...x.workflow_runs[0],id:99,conclusion:'failure'};return {total_count:2,workflow_runs:[...x.workflow_runs,newer]};}
  if(p==='/actions/runs/99'){const x=await f.get('/actions/runs/10');return {...x,id:99,conclusion:'failure'};}
  return f.get(p);
 };
 await assert.rejects(enforcePv02({...f,get}),/PV02_FINAL_RUN_MOVED/);
});
const nativeI1='MCFT_PV02_I1_NATIVE_MQTT_V1',nativeI2='MCFT_PV02_I2_CUSTOMER_SCALAR_V1',nativeI2E='MCFT_PV02_I2E_NATIVE_COMPOSITION_V1';
const nativeContext={checkoutHeadSha:head};
const isolated={test_only:true,formal_eligible:false};
function nativeForecast(ref){return {...isolated,scenario_eligible:false,schema_version:'mcft_customer_pure_72h_forecast_v1',source_state_ref:ref,points:Array.from({length:72},(_,i)=>({horizon_hour:i+1,mass_balance_error_mm:'0.000000',storage_mean_mm:'84.000000'})),forcing:Array.from({length:72},()=>({})),point_traces:Array.from({length:72},()=>({}))};}
function nativeComposition(ref,assimilation){return {...isolated,production:false,state:{...isolated,state_ref:ref},forecast:{...nativeForecast(ref),source_state_kind:assimilation?'SYNTHETIC_ROOT_ZONE_MEAN_ASSIMILATED':'PRIOR_DRIVEN_NO_ASSIMILATION'},assimilation};}
function nativeIngress(){const cases=['normal_first','hard_range','non_numeric','missing_value','wrong_unit','missing_support','normal_last'].map((label,i)=>({label,raw_fact_id:'raw-'+i,observation_fact_id:'obs-'+i})),refs=['obs-0','obs-6'];return {status:'PASS_CUSTOMER_MQTT_TO_NATIVE_EVIDENCE_INGRESS_TEST_ONLY',scope:{},binding:{scope:{},test_only:true},physical_started:false,root_zone_prediction:false,other_tenant_selected:0,cases,native_ingress:{records:refs.map(source_record_id=>({source_record_id,formal_eligible:false,is_simulated:true,canonical_payload:{direct_root_zone_equivalence:false}})),rejected:cases.slice(1,6),frozen:{selected:refs.map(evidence_ref=>({evidence_ref})),future_evidence_leakage:false}}};}
test('receipt validator accepts native I1 shape, not invented metadata-only success',()=>{
 const r=nativeIngress();assert.equal(validateReceipt(r,nativeI1,head,nativeContext).status,'PASS_NATIVE_RECEIPT');
 assert.throws(()=>validateReceipt({schema_version:nativeI1,status:'PASS',head_sha:head,test_only:true,production_authorized:false},nativeI1,head,nativeContext),/PV02_I1_STATUS/);
 assert.throws(()=>validateReceipt(r,nativeI1,head,{checkoutHeadSha:other}),/PV02_RECEIPT_HEAD_MISMATCH/);
 r.native_ingress.records.pop();assert.throws(()=>validateReceipt(r,nativeI1,head,nativeContext),/PV02_I1_RECORDS/);
});
test('receipt validator requires native I2 actual forecast and test-only boundaries',()=>{
 const r={status:'PASS',test_only:true,production:false,model:'CUSTOMER_SCALAR_V1',legacy_numerical_equivalence:true,negative_cases:5,forecast_negative_cases:3,results:[isolated,isolated],continuation:isolated,customer_assimilation:{point:{status:'NO_USABLE_OBSERVATION'},invalid:{status:'NO_USABLE_OBSERVATION'},update:{status:'APPLIED_SYNTHETIC_ROOT_ZONE_MEAN'}},customer_forecast:{predicted:nativeForecast('test:a'),open_loop:nativeForecast('test:b')}};
 assert.equal(validateReceipt(r,nativeI2,head,nativeContext).status,'PASS_NATIVE_RECEIPT');
 r.customer_forecast.predicted.points.pop();assert.throws(()=>validateReceipt(r,nativeI2,head,nativeContext),/PV02_FORECAST_72_points/);
});
test('receipt validator rejects composer receipt after persistence and checks predecessor',()=>{
 const r={status:'PASS_I2E_MQTT_NATIVE_COMPOSER_TEST_ONLY',a:nativeComposition('test:a',null),b:nativeComposition('test:b',{status:'APPLIED_SYNTHETIC_ROOT_ZONE_MEAN'}),continuation:{...nativeComposition('test:c',null),previous:{state_ref:'test:b'}}};
 assert.equal(validateReceipt(r,nativeI2E,head,{...nativeContext,stage:'composer'}).status,'PASS_NATIVE_RECEIPT');
 assert.throws(()=>validateReceipt(r,nativeI2E,head,{...nativeContext,stage:'persistence-read'}),/PV02_I2E_STATUS_FOR_INSTALLED_STAGE/);
 r.continuation.previous.state_ref='test:other';assert.throws(()=>validateReceipt(r,nativeI2E,head,{...nativeContext,stage:'composer'}),/PV02_CONTINUATION_PREDECESSOR/);
});

// Exact #3795 diff at 7553af50790984f4f5f725fb23eefbbd615bdae2.
// Ordinary product-specific workflow is not MCFT control maintenance.
const product3795=[
  {
    "filename": ".github/workflows/product-e2e02-climate-source.yml",
    "status": "added"
  },
  {
    "filename": "apps/server/src/domain/agronomy/adr_native_review_workflow_v1.test.ts",
    "status": "modified"
  },
  {
    "filename": "apps/server/src/domain/agronomy/adr_native_review_workflow_v1.ts",
    "status": "modified"
  },
  {
    "filename": "apps/server/src/domain/agronomy/knmi_station_history_v1.test.ts",
    "status": "added"
  },
  {
    "filename": "apps/server/src/domain/agronomy/knmi_station_history_v1.ts",
    "status": "added"
  },
  {
    "filename": "apps/server/src/modules/product/registerManagerPilotModuleV1.ts",
    "status": "modified"
  },
  {
    "filename": "apps/server/src/product_projection/customer/manager_climate_context_v1.ts",
    "status": "added"
  },
  {
    "filename": "apps/server/src/routes/manager_climate_context_v1.ts",
    "status": "added"
  },
  {
    "filename": "apps/server/test/manager_native_adr_host_v1.fixture.mjs",
    "status": "modified"
  },
  {
    "filename": "apps/web/src/api/managerWorkspaceV1.ts",
    "status": "modified"
  },
  {
    "filename": "apps/web/src/features/manager/ClimateContextPanelV1.tsx",
    "status": "added"
  },
  {
    "filename": "apps/web/src/features/manager/ManagerWorkspaceV1.tsx",
    "status": "modified"
  },
  {
    "filename": "scripts/product/e2e02/acquire_context.py",
    "status": "added"
  },
  {
    "filename": "scripts/product/e2e02/prepare_retained_context.py",
    "status": "added"
  },
  {
    "filename": "scripts/product/e2e02/test_acquire_context.py",
    "status": "added"
  }
];
test('scope: previously merged #3795 is historical; a future mixed diff touching the newly classified shared manager files must split workflow and product changes',()=>{
 // #3795 was accepted under its historical base; this is a forward-looking test of the new mapping, not requalification.
 assert.throws(()=>plan(product3795),/PV02_MIXED_CONTROL_DIFF/);
 const ordinary=product3795.filter(f=>!['apps/web/src/api/managerWorkspaceV1.ts','apps/web/src/features/manager/ManagerWorkspaceV1.tsx'].includes(f.filename));
 assert.equal(plan(ordinary),null);
});
test('PV03 manager and layer paths retain their existing native gates and test-change review',()=>{
 for(const filename of ['apps/server/src/routes/manager_customer_native_twin_v1.ts','apps/web/src/api/managerWorkspaceV1.ts','apps/web/src/features/manager/CustomerNativeScenarioPanelV1.tsx','apps/web/src/features/manager/ManagerWorkspaceV1.tsx']){
   const p=plan([{filename,status:'modified'}]);assert.equal(p.mode,'product-shared-regression');for(const job of [PHASES.ingress,PHASES.math,PHASES.runtime])assert(p.required.includes(job),filename);
 }
 for(const filename of ['apps/server/test/manager_customer_native_twin_v1.test.ts','apps/web/src/api/managerWorkspaceV1.test.ts','apps/web/src/features/manager/CustomerNativeScenarioBrowserV1.fixture.tsx','apps/web/src/features/manager/CustomerNativeScenarioPanelV1.test.tsx','apps/web/src/features/manager/CustomerNativeTwinBrowserV1.fixture.tsx','scripts/product/t14/native-joint.ts']){
   const p=plan([{filename,status:'modified'}]);assert.equal(p.requireOwnerAuthorization,true,filename);assert(p.required.includes(PHASES.runtime));assert.throws(()=>plan([{filename,status:'removed'}]),/PV02_TEST_CONTROL_DIFF_UNSUPPORTED/);
 }
 const science=plan([{filename:'apps/server/test/pv03_measured_layer_support_v1.test.ts',status:'added'}]);assert.equal(science.requireOwnerAuthorization,true);assert(science.required.includes(PHASES.math));
});
test('scope: unrelated workflow-only changes remain on existing lane',()=>{
 assert.equal(plan([{filename:'.github/workflows/product-e2e02-climate-source.yml',status:'modified'}]),null);
});
test('scope: MCFT workflow and main CI protections remain in force',()=>{
 for(const filename of ['.github/workflows/mcft-pv02-i1-native-mqtt.yml','.github/workflows/mcft-cap-09-s2-database-evidence-ingress.yml','.github/workflows/mcft-candidate-declaration-integrity-v2.yml','.github/workflows/ci.yml']){
  assert.throws(()=>plan([{filename,status:'modified'},file]),/PV02_CONTROL_PRODUCT_MIXED/);
  assert.equal(plan([{filename,status:'modified'}]).requireOwnerAuthorization,true);
 }
});
test('scope: a PV02 source plus other workflow still cannot bypass regression controls',()=>{
 assert.throws(()=>plan([file,{filename:'.github/workflows/product-e2e02-climate-source.yml',status:'added'}]),/PV02_MIXED_CONTROL_DIFF/);
});

test('bounded B-Line successor adoption: exact four paths, native Owner and actual regressions',()=>{
 const {BLINE_SUCCESSOR_ADOPTION_FILES,isBlineSuccessorAdoption}=require('./MCFT_PV02_REQUIRED_RELEASE_V1.cjs');
 const files=BLINE_SUCCESSOR_ADOPTION_FILES.map(filename=>({filename,status:filename==='package.json'?'modified':'added'}));
 const p=plan(files);
 assert.equal(p.mode,'control-maintenance');assert.equal(p.requireOwnerAuthorization,true);
 assert.equal(p.requireCentralRegression,true);assert.equal(p.requireReleaseLaneSelftest,true);
 assert.equal(p.requireBlineSuccessorProof,true);
 assert.throws(()=>plan(files.slice(0,-1)),/BLINE_SUCCESSOR_CONTROL_EXACT_SCOPE_REQUIRED/);
 assert.throws(()=>plan([...files,file]),/BLINE_SUCCESSOR_CONTROL_EXACT_SCOPE_REQUIRED/);
 assert.throws(()=>plan([...files,{filename:'scripts/governance_acceptance/ACCEPTANCE_BLINE_W3_DECISION_APPROVAL_AUTHORITY_V1.cjs',status:'modified'}]),/BLINE_SUCCESSOR_CONTROL_EXACT_SCOPE_REQUIRED/);
 assert.throws(()=>plan(files.map(x=>x.filename==='package.json'?{...x,status:'removed'}:x)),/BLINE_SUCCESSOR_CONTROL_STATUS_INVALID/);
 assert.equal(isBlineSuccessorAdoption([{filename:'package.json',status:'modified'}]),false);
 assert.equal(plan([{filename:'package.json',status:'modified'}]),null);
});
test('bounded B-Line successor adoption: only the legacy caller script alias changes',()=>{
 const {validateBlineSuccessorPackage}=require('./MCFT_PV02_REQUIRED_RELEASE_V1.cjs');
 const key='ci:governance:bline-production-caller-authority-inventory';
 const before={name:'geox',scripts:{[key]:'node scripts/governance_acceptance/ACCEPTANCE_BLINE_PRODUCTION_CALLER_AUTHORITY_INVENTORY_V1.cjs',other:'test'}};
 const after=JSON.parse(JSON.stringify(before));after.scripts[key]='node scripts/governance_acceptance/ACCEPTANCE_BLINE_PROTECTED_MAIN_SUCCESSOR_BASELINE_V1.cjs --current';
 validateBlineSuccessorPackage(before,after);
 assert.throws(()=>validateBlineSuccessorPackage(before,before),/BLINE_SUCCESSOR_ALIAS_REQUIRED/);
 assert.throws(()=>validateBlineSuccessorPackage(before,{...after,name:'other'}),/BLINE_SUCCESSOR_UNRELATED_PACKAGE_DELTA/);
 assert.throws(()=>validateBlineSuccessorPackage(before,{...after,scripts:{...after.scripts,other:'true'}}),/BLINE_SUCCESSOR_UNRELATED_PACKAGE_DELTA/);
});

test('B-Line adoption cannot replace a native Owner review or an actual Commercial proof',async()=>{
 const {BLINE_SUCCESSOR_ADOPTION_FILES}=require('./MCFT_PV02_REQUIRED_RELEASE_V1.cjs');
 const files=BLINE_SUCCESSOR_ADOPTION_FILES.map(filename=>({filename,status:filename==='package.json'?'modified':'added'}));
 await reject({files},/PV02_OWNER_RELEASE_AUTHORIZATION_REQUIRED/);
 await reject({files,approval:true,missingBline:true},/PV02_REQUIRED_RUN_MISSING/);
 for(const conclusion of ['failure','skipped','cancelled'])await reject({files,approval:true,blineJob:{conclusion}},/PV02_JOB_NOT_SUCCESS/);
 const result=await enforcePv02(fixture({files,approval:true}));
 assert.equal(result.bline_successor.run_id,40);
 assert.equal(result.bline_successor.jobs.length,3);
 assert.equal(result.owner_release_authorization.head_sha,head);
});

test('W3 fixture admission: exact reviewed modification only; reject any mixed, renamed, or changed bytes',()=>{
 const {W3_FIXTURE_WORKFLOW,W3_FIXTURE_NEW_BLOB,validateW3FixtureBlobs,W3_FIXTURE_OLD_BLOB}=require('./MCFT_PV02_REQUIRED_RELEASE_V1.cjs');
 const f={filename:W3_FIXTURE_WORKFLOW,status:'modified',sha:W3_FIXTURE_NEW_BLOB};
 const p=plan([f]);assert.equal(p.mode,'control-maintenance');assert.equal(p.requireOwnerAuthorization,true);assert.equal(p.requireCentralRegression,true);assert.equal(p.requireReleaseLaneSelftest,true);assert.equal(p.requireW3FixtureProof,true);
 assert.throws(()=>plan([f,file]),/W3_FIXTURE_EXACT_ONE_FILE_REQUIRED/);
 assert.throws(()=>plan([{...f,sha:other}]),/W3_FIXTURE_REVIEWED_BLOB_REQUIRED/);
 assert.throws(()=>plan([{...f,status:'added'}]),/W3_FIXTURE_MODIFICATION_ONLY/);
 assert.throws(()=>plan([{...f,status:'renamed',filename:'other.yml',previous_filename:W3_FIXTURE_WORKFLOW}]),/W3_FIXTURE_MODIFICATION_ONLY/);
 validateW3FixtureBlobs(W3_FIXTURE_OLD_BLOB,W3_FIXTURE_NEW_BLOB);
 assert.throws(()=>validateW3FixtureBlobs(W3_FIXTURE_NEW_BLOB,W3_FIXTURE_NEW_BLOB),/W3_FIXTURE_ORIGINAL_BLOB_REQUIRED/);
});
test('W3 fixture admission requires fresh Owner, exact old/new bytes, both actual native jobs and all existing gates',async()=>{
 const {W3_FIXTURE_WORKFLOW,W3_FIXTURE_NEW_BLOB}=require('./MCFT_PV02_REQUIRED_RELEASE_V1.cjs');
 const files=[{filename:W3_FIXTURE_WORKFLOW,status:'modified',sha:W3_FIXTURE_NEW_BLOB}];
 await reject({files},/PV02_OWNER_RELEASE_AUTHORIZATION_REQUIRED/);
 await reject({files,approval:true,w3OldBlob:other},/W3_FIXTURE_ORIGINAL_BLOB_REQUIRED/);
 await reject({files,approval:true,w3NewBlob:other},/W3_FIXTURE_REVIEWED_BLOB_REQUIRED/);
 await reject({files,approval:true,missingW3:true},/PV02_REQUIRED_RUN_MISSING/);
 for(const conclusion of ['failure','skipped','cancelled'])await reject({files,approval:true,w3Job:{conclusion}},/PV02_JOB_NOT_SUCCESS/);
 await reject({files,approval:true,run:{conclusion:'failure'}},/PV02_RUN_NOT_SUCCESS/);
 const r=await enforcePv02(fixture({files,approval:true}));
 assert.equal(r.disposition,'PV02_CONTROL_MAINTENANCE_PASS');assert.equal(r.w3_fixture.run_id,50);
 assert.deepEqual(r.w3_fixture.jobs.map(j=>j.name),['bounded-closure','commercial-authority-proof']);
 assert.equal(r.owner_release_authorization.production_authorized,false);
});

test('W24 bounded maintenance is distinct from historical successor adoption',()=>{
 const p=plan(w24Files);
 assert.equal(p.mode,'control-maintenance');assert.equal(p.requireW24Proof,true);
 assert.equal(p.requireBlineSuccessorProof,undefined);assert.equal(p.requireOwnerAuthorization,true);
 assert.equal(p.requireCentralRegression,true);assert.equal(p.requireReleaseLaneSelftest,true);
 assert.equal(classifyW24Maintenance([{filename:'apps/server/src/routes/control_ao_act.ts',status:'modified'}]),false);
});
test('W24 rejects unrelated product, science, arbitrary workflow, rename and delete',()=>{
 for(const f of [file,{filename:'package.json',status:'modified'},{filename:'.github/workflows/other.yml',status:'modified'},{filename:'renamed.ts',previous_filename:w24Files[4].filename,status:'renamed'}])
   assert.throws(()=>plan([...w24Files,f]),/W24_MAINTENANCE_SCOPE_INVALID/);
 assert.throws(()=>plan(w24Files.map((f,i)=>i===0?{...f,status:'removed'}:f)),/W24_MAINTENANCE_SCOPE_INVALID/);
});
test('W24 requires exact Owner and all native W2 W4 EA5E2 actual jobs',async()=>{
 const r=await enforcePv02(fixture({files:w24Files,approval:true}));
 assert.equal(r.disposition,'PV02_CONTROL_MAINTENANCE_PASS');
 assert.deepEqual(r.w24_maintenance.map(p=>p.run_id),[60,70,80]);
 await reject({files:w24Files},/PV02_OWNER_RELEASE_AUTHORIZATION_REQUIRED/);
 for(const id of [60,70,80]){
   await reject({files:w24Files,approval:true,w24Failed:id},/PV02_RUN_NOT_SUCCESS/);
   await reject({files:w24Files,approval:true,w24Missing:id},/PV02_REQUIRED_RUN_MISSING/);
   await reject({files:w24Files,approval:true,w24Skipped:id},/PV02_JOB_NOT_SUCCESS/);
 }
});
