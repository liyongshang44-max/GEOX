'use strict';
const assert=require('node:assert/strict');
const {GROUPS,CONTROL_PATHS,isTestControlPath,classifyW24Maintenance,w24GitFiles}=require('./MCFT_PV02_PRODUCT_CI_APPLICABILITY_V1.cjs');
const CENTRAL='.github/workflows/mcft-pv02-product-ci-applicability.yml';
const SHARED=['route-contract','frozen-math','PV02 S2 real PostgreSQL behavior','PV02 S6 simulator behavior','PV02 CAP07 Forecast Payload DB behavior','PV02 frozen Authority byte boundary','PV02 exact subject main CI readback','PV02 exact-subject regression enforcement'];
const PHASES={ingress:'i1-native / native-mqtt-to-evidence',math:'i2-math / customer-scalar',runtime:'i2e-runtime / native-mqtt-to-evidence'};
const PRODUCT=new Set(Object.values(GROUPS).flat().filter(p=>!p.startsWith('.github/')));
const PROTECTED=new Set(CONTROL_PATHS.filter(p=>!p.startsWith('docs/')));
// One bounded governance-only successor adoption. Ordinary products and all
// other B-Line/MCFT authority files retain the original frozen-byte contract.
// Not a wildcard exemption; an exact native Owner review and actual jobs on
// the maintenance subject are required by both the trusted lane and byte gate.
const BLINE_SUCCESSOR_ADOPTION_FILES=Object.freeze(["docs/architecture/semantic_convergence/GEOX-BLINE-PROTECTED-MAIN-SUCCESSOR-BASELINE-V1.json","scripts/governance_acceptance/ACCEPTANCE_BLINE_PROTECTED_MAIN_SUCCESSOR_BASELINE_V1.cjs",".github/workflows/bline-protected-main-successor-baseline-v1.yml",'package.json'].sort());
const BLINE_SUCCESSOR_PROOF=".github/workflows/bline-protected-main-successor-baseline-v1.yml";
const BLINE_SUCCESSOR_MANIFEST="docs/architecture/semantic_convergence/GEOX-BLINE-PROTECTED-MAIN-SUCCESSOR-BASELINE-V1.json";
const BLINE_SUCCESSOR_VERIFIER="scripts/governance_acceptance/ACCEPTANCE_BLINE_PROTECTED_MAIN_SUCCESSOR_BASELINE_V1.cjs";
const CALLER_ALIAS='ci:governance:bline-production-caller-authority-inventory';
const LEGACY_CALLER='node scripts/governance_acceptance/ACCEPTANCE_BLINE_PRODUCTION_CALLER_AUTHORITY_INVENTORY_V1.cjs';
const SUCCESSOR_CALLER='node '+BLINE_SUCCESSOR_VERIFIER+' --current';
// Exact, single-use W3 TEST_ONLY fixture repair: only these reviewed old/new
// blob identities, no product co-diff, no arbitrary workflow maintenance.
const W3_FIXTURE_WORKFLOW='.github/workflows/bline-w3-decision-approval-authority.yml';
const W3_FIXTURE_OLD_BLOB='84d104c667b577734ac2e5892a15cafdb3a25a06';
const W3_FIXTURE_NEW_BLOB='a2d3cf6dbaf585f5a252b93395f187496b2efcc0';
const W3_FIXTURE_JOBS=Object.freeze(['bounded-closure','commercial-authority-proof']);
function isW3FixtureMaintenance(files){
  if(!files.some(f=>f.filename===W3_FIXTURE_WORKFLOW||f.previous_filename===W3_FIXTURE_WORKFLOW))return false;
  assert.equal(files.length,1,'W3_FIXTURE_EXACT_ONE_FILE_REQUIRED');
  const f=files[0];
  assert(f.filename===W3_FIXTURE_WORKFLOW&&f.status==='modified'&&!f.previous_filename,'W3_FIXTURE_MODIFICATION_ONLY');
  assert.equal(f.sha,W3_FIXTURE_NEW_BLOB,'W3_FIXTURE_REVIEWED_BLOB_REQUIRED');
  return true;
}
function validateW3FixtureBlobs(before,after){
  assert.equal(before,W3_FIXTURE_OLD_BLOB,'W3_FIXTURE_ORIGINAL_BLOB_REQUIRED');
  assert.equal(after,W3_FIXTURE_NEW_BLOB,'W3_FIXTURE_REVIEWED_BLOB_REQUIRED');
}
async function readW3FixtureBlobs(get,subject){
  const entry=async ref=>get('/contents/'+W3_FIXTURE_WORKFLOW+'?ref='+ref);
  const before=await entry(subject.baseSha),after=await entry(subject.headSha);
  assert(before?.type==='file'&&after?.type==='file','W3_FIXTURE_FILE_REQUIRED');
  validateW3FixtureBlobs(before.sha,after.sha);
}
function isBlineSuccessorAdoption(files){
  const governed=files.some(f=>BLINE_SUCCESSOR_ADOPTION_FILES.slice().filter(p=>p!=='package.json').includes(f.filename)||BLINE_SUCCESSOR_ADOPTION_FILES.slice().filter(p=>p!=='package.json').includes(f.previous_filename));
  if(!governed)return false;
  assert.deepEqual(files.map(f=>f.filename).sort(),BLINE_SUCCESSOR_ADOPTION_FILES,'BLINE_SUCCESSOR_CONTROL_EXACT_SCOPE_REQUIRED');
  assert(files.every(f=>!f.previous_filename&&f.status===(f.filename==='package.json'?'modified':'added')),'BLINE_SUCCESSOR_CONTROL_STATUS_INVALID');
  return true;
}
function validateBlineSuccessorPackage(before,after){
  assert.equal(before.scripts?.[CALLER_ALIAS],LEGACY_CALLER,'BLINE_SUCCESSOR_LEGACY_ALIAS_DRIFT');
  assert.equal(after.scripts?.[CALLER_ALIAS],SUCCESSOR_CALLER,'BLINE_SUCCESSOR_ALIAS_REQUIRED');
  const expected=JSON.parse(JSON.stringify(before));expected.scripts[CALLER_ALIAS]=SUCCESSOR_CALLER;
  assert.deepEqual(after,expected,'BLINE_SUCCESSOR_UNRELATED_PACKAGE_DELTA');
}

const W24_NATIVE_WORKFLOWS=Object.freeze([
  {path:'.github/workflows/bline-w2-caller-read-write-boundary.yml',required:['bounded-closure','commercial-read-only-proof']},
  {path:'.github/workflows/bline-w4-execution-device-receipt-provenance.yml',required:['bounded-closure','commercial-provenance-proof']},
  {path:'.github/workflows/mcft-cap-09-ea5e2-runtime-dependency-graph.yml',required:['dependency-closure','scientific-core-requalification']},
]);
async function readW24Proofs(get,subject,wait,maxPolls){
  return Promise.all(W24_NATIVE_WORKFLOWS.map(({path,required})=>exactSuccessfulJobs({get,subject,path,required,wait,maxPolls})));
}
function isControlPath(path){
  return PROTECTED.has(path)||path.startsWith('.github/workflows/mcft-')||
    path.startsWith('scripts/governance_acceptance/MCFT_PV02_')||
    path.startsWith('scripts/governance_acceptance/ACCEPTANCE_MCFT_PV02_')||
    path.startsWith('scripts/governance_acceptance/VALIDATE_MCFT_PV02_');
}
function plan(files){
  assert(Array.isArray(files),'PV02_DIFF_REQUIRED');
  if(isW3FixtureMaintenance(files))return {mode:'control-maintenance',required:[...SHARED],
    requireOwnerAuthorization:true,requireCentralRegression:true,requireReleaseLaneSelftest:true,
    controlPaths:[W3_FIXTURE_WORKFLOW],requireW3FixtureProof:true};
  if(isBlineSuccessorAdoption(files))return {mode:'control-maintenance',required:[...SHARED],
    requireOwnerAuthorization:true,requireCentralRegression:true,requireReleaseLaneSelftest:true,
    controlPaths:[...BLINE_SUCCESSOR_ADOPTION_FILES],requireBlineSuccessorProof:true};
  if(classifyW24Maintenance(files))return {mode:'control-maintenance',required:[...SHARED],
    requireOwnerAuthorization:true,requireCentralRegression:true,requireReleaseLaneSelftest:true,
    controlPaths:files.map(f=>f.filename).sort(),requireW24Proof:true};
  const paths=files.flatMap(f=>[f.filename,...(f.previous_filename?[f.previous_filename]:[])]);
  const controlChanges=files.filter(f=>isControlPath(f.filename)||(f.previous_filename&&isControlPath(f.previous_filename)));
  if(controlChanges.length){
    assert.equal(controlChanges.length,files.length,'PV02_CONTROL_PRODUCT_MIXED');
    assert(controlChanges.every(f=>['added','modified'].includes(f.status)&&!f.previous_filename),'PV02_CONTROL_DIFF_UNSUPPORTED');
    const touchesCentral=controlChanges.some(f=>f.filename===CENTRAL);
    const touchesReleaseLane=controlChanges.some(f=>f.filename===RELEASE_LANE);
    assert(!(touchesCentral&&touchesReleaseLane),'PV02_CONTROL_SELF_GATE_MIXED');
    return {mode:'control-maintenance',required:[...SHARED],requireOwnerAuthorization:true,
      requireCentralRegression:!touchesCentral,requireReleaseLaneSelftest:!touchesReleaseLane,controlPaths:controlChanges.map(f=>f.filename).sort()};
  }
  const testChanges=files.filter(f=>isTestControlPath(f.filename)||(f.previous_filename&&isTestControlPath(f.previous_filename)));
  for(const f of testChanges){
    assert(['added','modified'].includes(f.status)&&!f.previous_filename,'PV02_TEST_CONTROL_DIFF_UNSUPPORTED');
    assert(PRODUCT.has(f.filename),'PV02_TEST_CONTROL_UNMAPPED:'+f.filename);
  }
  const product=files.filter(f=>PRODUCT.has(f.filename)||PRODUCT.has(f.previous_filename));
  if(!product.length)return null;
  assert(product.every(f=>['added','modified'].includes(f.status)&&!f.previous_filename),'PV02_PRODUCT_DIFF_UNSUPPORTED');
  // Mixed product PRs keep positive regression obligations; workflow/control edits do not.
  assert(!paths.some(p=>p.startsWith('.github/workflows/')||isControlPath(p)),'PV02_MIXED_CONTROL_DIFF');
  const has=group=>product.some(f=>GROUPS[group].includes(f.filename));
  const runtime=['composer','parameter_sources','persistence','read_api'].some(has);
  return {mode:'product-shared-regression',required:[...SHARED,...(has('ingress')||runtime?[PHASES.ingress]:[]),...(has('math')||runtime?[PHASES.math]:[]),...(runtime?[PHASES.runtime]:[])],
    phaseFlags:{ingress:has('ingress')||runtime,math:has('math')||runtime,runtime},
    requireOwnerAuthorization:testChanges.length>0,requireReleaseLaneSelftest:false,testControlPaths:testChanges.map(f=>f.filename).sort()};
}
// SINGLE_OWNER_DEVELOPMENT_GOVERNANCE: only PV02 TEST_ONLY engineering release.
// A native COMMENTED review is an explicit account-level Owner authorization,
// not a GitHub APPROVED review or independent-human audit. Delegated use of the
// same Owner credentials cannot be distinguished from direct human use.
function ownerAuthorizationBody(pr,mode){
  assert(['control-maintenance','product-shared-regression'].includes(mode),'PV02_OWNER_MODE_INVALID');
  return 'OWNER_RELEASE_AUTHORIZE_TEST_ONLY repository='+pr.base.repo.full_name+' pr='+pr.number+' base='+pr.base.sha+' head='+pr.head.sha+' mode='+mode;
}
async function readOwnerAuthorization(get,pr,mode){
  assert(Number.isSafeInteger(pr.number)&&pr.number>0,'PV02_REVIEW_PR_REQUIRED');
  const owner=pr.base.repo.owner;
  assert(owner?.type==='User'&&Number.isSafeInteger(owner.id)&&owner.id>0&&typeof owner.login==='string'&&owner.login.length>0,'PV02_PERSONAL_REPOSITORY_OWNER_REQUIRED');
  const expected=ownerAuthorizationBody(pr,mode);
  const reviews=[];
  for(let page=1;page<=20;page++){
    const batch=await get('/pulls/'+pr.number+'/reviews?per_page=100&page='+page);
    assert(Array.isArray(batch),'PV02_REVIEW_LIST_INVALID');
    reviews.push(...batch);
    if(batch.length<100)break;
    if(page===20)throw Error('PV02_REVIEW_LIST_INCOMPLETE');
  }
  const decisions=reviews.filter(review=>review.user?.id===owner.id&&review.submitted_at);
  for(const review of decisions){
    assert(Number.isSafeInteger(review.id)&&review.id>0&&Number.isFinite(Date.parse(review.submitted_at)),'PV02_REVIEW_IDENTITY_INVALID');
  }
  decisions.sort((a,b)=>Date.parse(b.submitted_at)-Date.parse(a.submitted_at)||b.id-a.id);
  const review=decisions[0];
  // The newest submitted Owner review controls, so a later comment/revocation
  // cannot silently inherit an earlier authorization. Ordinary PR comments,
  // candidate files, approval by another account and PR body never qualify.
  assert(review&&review.user.login===owner.login&&review.user.type==='User'&&
    review.author_association==='OWNER'&&review.state==='COMMENTED'&&
    review.commit_id===pr.head.sha&&typeof review.body==='string'&&review.body.trim()===expected,
    'PV02_OWNER_RELEASE_AUTHORIZATION_REQUIRED');
  return {authorization_type:'SINGLE_OWNER_DEVELOPMENT_GOVERNANCE',review_id:review.id,
    owner_login:owner.login,owner_id:owner.id,repository:pr.base.repo.full_name,pr_number:pr.number,
    base_sha:pr.base.sha,head_sha:pr.head.sha,mode,submitted_at:review.submitted_at,
    test_only:true,production_authorized:false,independent_human_approval:false};
}
function requireJobs(run,jobs,required){
  assert.equal(run.status,'completed','PV02_RUN_NOT_TERMINAL');
  assert.equal(run.conclusion,'success','PV02_RUN_NOT_SUCCESS');
  for(const name of required){
    const found=jobs.filter(j=>j.name===name);
    assert.equal(found.length,1,'PV02_REQUIRED_JOB_CARDINALITY:'+name);
    assert.equal(found[0].status,'completed','PV02_JOB_NOT_TERMINAL:'+name);
    assert.equal(found[0].conclusion,'success','PV02_JOB_NOT_SUCCESS:'+name);
  }
}
async function readFiles(get,pr){
  const files=[];
  for(let page=1;page<=30;page++){
    const batch=await get('/pulls/'+pr.number+'/files?per_page=100&page='+page);
    assert(Array.isArray(batch),'PV02_DIFF_UNAVAILABLE');files.push(...batch);
    if(batch.length<100||files.length===pr.changed_files)break;
  }
  assert(Number.isInteger(pr.changed_files)&&pr.changed_files===files.length&&new Set(files.map(f=>f.filename)).size===files.length,'PV02_DIFF_INCOMPLETE');
  return files;
}
const MAIN_CI='.github/workflows/ci.yml';
const RELEASE_LANE='.github/workflows/mcft-release-lane-v1.yml';
const RELEASE_SELFTEST='mcft-release-lane-pr-selftest';
const SHA=/^[0-9a-f]{40}$/;
function subjectFromPR(pr,repository,repositoryId){
  assert(typeof repository==='string'&&repository.includes('/')&&Number.isSafeInteger(repositoryId)&&repositoryId>0,'PV02_REPOSITORY_IDENTITY_REQUIRED');
  assert(Number.isSafeInteger(pr.number)&&pr.number>0&&SHA.test(pr.head?.sha)&&SHA.test(pr.base?.sha),'PV02_PR_IDENTITY_REQUIRED');
  assert.equal(pr.base.ref,'main','PV02_MAIN_BASE_REQUIRED');
  assert.equal(pr.base.repo?.id,repositoryId,'PV02_BASE_REPOSITORY_MISMATCH');
  assert.equal(pr.base.repo?.full_name,repository,'PV02_BASE_REPOSITORY_NAME_MISMATCH');
  assert(Number.isSafeInteger(pr.head.repo?.id)&&typeof pr.head.ref==='string'&&pr.head.ref.length>0,'PV02_HEAD_REPOSITORY_REQUIRED');
  return {repository,repositoryId,prNumber:pr.number,baseRef:pr.base.ref,baseSha:pr.base.sha,headSha:pr.head.sha,headRef:pr.head.ref,headRepoId:pr.head.repo.id,event:'pull_request'};
}
function runIdentity(run,subject,workflow){
  if(!run||run.head_sha!==subject.headSha||run.event!==subject.event)return false;
  if(!Array.isArray(run.pull_requests)||run.pull_requests.length===0)throw Error('PV02_RUN_PR_METADATA_MISSING');
  const matching=run.pull_requests.filter(p=>p.number===subject.prNumber);
  if(matching.length===0)return false;
  assert.equal(matching.length,1,'PV02_RUN_PR_AMBIGUOUS');
  const p=matching[0];
  assert(p.base?.ref&&SHA.test(p.base.sha)&&p.head?.ref&&SHA.test(p.head.sha)&&Number.isSafeInteger(p.base.repo?.id)&&Number.isSafeInteger(p.head.repo?.id),'PV02_RUN_PR_METADATA_INCOMPLETE');
  if(p.base.ref!==subject.baseRef||p.base.sha!==subject.baseSha||p.head.sha!==subject.headSha||p.head.ref!==subject.headRef)return false;
  assert.equal(p.base.repo.id,subject.repositoryId,'PV02_RUN_PR_BASE_REPOSITORY');
  assert.equal(p.head.repo.id,subject.headRepoId,'PV02_RUN_PR_HEAD_REPOSITORY');
  assert.equal(run.repository?.id,subject.repositoryId,'PV02_RUN_REPOSITORY_ID');
  assert.equal(run.repository?.full_name,subject.repository,'PV02_RUN_REPOSITORY_NAME');
  assert.equal(run.head_repository?.id,subject.headRepoId,'PV02_RUN_HEAD_REPOSITORY');
  assert.equal(run.workflow_id,workflow.id,'PV02_RUN_WORKFLOW_ID');
  assert.equal(run.path,workflow.path,'PV02_RUN_WORKFLOW_PATH');
  assert(Number.isSafeInteger(run.id)&&run.id>0&&Number.isSafeInteger(run.run_attempt)&&run.run_attempt>0,'PV02_RUN_ATTEMPT_IDENTITY_REQUIRED');
  return true;
}
async function currentExactRun(get,subject,path){
  const workflow=await get('/actions/workflows/'+encodeURIComponent(path.split('/').pop()));
  assert(Number.isSafeInteger(workflow.id)&&workflow.id>0&&workflow.path===path,'PV02_WORKFLOW_IDENTITY_REQUIRED');
  const data=await get('/actions/workflows/'+workflow.id+'/runs?head_sha='+subject.headSha+'&event='+subject.event+'&per_page=100');
  assert(Array.isArray(data.workflow_runs)&&Number.isInteger(data.total_count)&&data.total_count===data.workflow_runs.length,'PV02_RUN_LIST_INCOMPLETE');
  const matches=data.workflow_runs.filter(r=>runIdentity(r,subject,workflow)).sort((a,b)=>b.id-a.id);
  if(!matches.length)return null;
  const chosen=matches[0];
  const current=await get('/actions/runs/'+chosen.id);
  assert(runIdentity(current,subject,workflow)&&current.id===chosen.id,'PV02_RUN_DETAIL_IDENTITY_MISMATCH');
  assert.equal(current.run_attempt,chosen.run_attempt,'PV02_RUN_ATTEMPT_MOVED');
  return {run:current,workflow};
}
async function exactSuccessfulJobs({get,subject,path,required,wait,maxPolls=180}){
  for(let i=0;i<maxPolls;i++){
    const selected=await currentExactRun(get,subject,path);
    if(selected&&selected.run.status==='completed'){
      const {run,workflow}=selected;
      assert.equal(run.conclusion,'success','PV02_RUN_NOT_SUCCESS:'+run.id);
      const response=await get('/actions/runs/'+run.id+'/attempts/'+run.run_attempt+'/jobs?per_page=100');
      assert(Array.isArray(response.jobs)&&Number.isInteger(response.total_count)&&response.total_count===response.jobs.length,'PV02_JOB_LIST_INCOMPLETE');
      for(const j of response.jobs){
        assert.equal(j.run_id,run.id,'PV02_JOB_RUN_ID');
        assert.equal(j.run_attempt,run.run_attempt,'PV02_JOB_RUN_ATTEMPT');
        assert.equal(j.head_sha,subject.headSha,'PV02_JOB_HEAD_SHA');
      }
      requireJobs(run,response.jobs,required);
      // Re-read newest exact run after jobs. A rerun or new exact run may not inherit success.
      const after=await currentExactRun(get,subject,path);
      assert(after&&after.run.id===run.id&&after.run.run_attempt===run.run_attempt&&after.run.status==='completed'&&after.run.conclusion==='success','PV02_RUN_MOVED_DURING_READBACK');
      return {repository:subject.repository,pr_number:subject.prNumber,base_ref:subject.baseRef,base_sha:subject.baseSha,head_sha:subject.headSha,event:subject.event,workflow_id:workflow.id,workflow_path:path,run_id:run.id,run_attempt:run.run_attempt,jobs:required.map(name=>{const j=response.jobs.find(x=>x.name===name);return {id:j.id,name,conclusion:j.conclusion};})};
    }
    if(i+1<maxPolls)await wait(10000);
  }
  throw Error('PV02_REQUIRED_RUN_MISSING_OR_NOT_TERMINAL:'+path);
}
async function enforcePv02({get,pr,event,checkedOutBase,wait,maxPolls=180}){
  if(pr.base.ref!=='main')return {disposition:'NON_MAIN_TARGET_EXISTING_LANE'};
  const obligation=plan(await readFiles(get,pr));
  if(!obligation)return {disposition:'NOT_PV02_EXISTING_LANE'};
  assert.equal(checkedOutBase,pr.base.sha,'PV02_TRUSTED_BASE_MISMATCH');
  assert.equal(event.pull_request.number,pr.number,'PV02_EVENT_PR_MISMATCH');
  assert.equal(event.pull_request.head.sha,pr.head.sha,'PV02_EVENT_HEAD_MISMATCH');
  assert.equal(event.pull_request.base.sha,pr.base.sha,'PV02_EVENT_BASE_MISMATCH');
  assert.equal(event.repository?.full_name,pr.base.repo?.full_name,'PV02_EVENT_REPOSITORY');
  const subject=subjectFromPR(pr,event.repository.full_name,event.repository.id);
  const eventSubject=subjectFromPR(event.pull_request,event.repository.full_name,event.repository.id);
  assert.deepEqual(subject,eventSubject,'PV02_EVENT_SUBJECT_MISMATCH');
  if(obligation.requireW3FixtureProof)await readW3FixtureBlobs(get,subject);
  const ownerAuthorization=obligation.requireOwnerAuthorization?await readOwnerAuthorization(get,pr,obligation.mode):null;
  const central=obligation.requireCentralRegression===false?null:await exactSuccessfulJobs({get,subject,path:CENTRAL,required:obligation.required,wait,maxPolls});
  // Do not accept a candidate-generated main-CI receipt. Read the actual main CI independently.
  const main=await exactSuccessfulJobs({get,subject,path:MAIN_CI,required:['build-test','acceptance'],wait,maxPolls});
  const releaseLane=obligation.requireReleaseLaneSelftest?await exactSuccessfulJobs({get,subject,path:RELEASE_LANE,required:[RELEASE_SELFTEST],wait,maxPolls}):null;
  const blineSuccessor=obligation.requireBlineSuccessorProof?await exactSuccessfulJobs({get,subject,path:BLINE_SUCCESSOR_PROOF,required:['baseline-evidence','current-main-w2-commercial-regression','b1-w3-commercial-regression'],wait,maxPolls}):null;
  const w3Fixture=obligation.requireW3FixtureProof?await exactSuccessfulJobs({get,subject,path:W3_FIXTURE_WORKFLOW,required:W3_FIXTURE_JOBS,wait,maxPolls}):null;
  const w24=obligation.requireW24Proof?await readW24Proofs(get,subject,wait,maxPolls):[];
  // Every applicable workflow must still be the latest exact run/attempt at gate decision time.
  for(const receipt of [central,main,releaseLane,blineSuccessor,w3Fixture,...w24].filter(Boolean)){
    const latest=await currentExactRun(get,subject,receipt.workflow_path);
    assert(latest&&latest.run.id===receipt.run_id&&latest.run.run_attempt===receipt.run_attempt&&latest.run.status==='completed'&&latest.run.conclusion==='success','PV02_FINAL_RUN_MOVED');
  }
  const current=await get('/pulls/'+pr.number),base=await get('/git/ref/heads/main');
  assert(current.state==='open'&&base.object.sha===subject.baseSha,'PV02_SUBJECT_MOVED');
  assert.deepEqual(subjectFromPR(current,subject.repository,subject.repositoryId),subject,'PV02_SUBJECT_MOVED');
  if(ownerAuthorization){
    assert.deepEqual(await readOwnerAuthorization(get,current,obligation.mode),ownerAuthorization,'PV02_OWNER_AUTHORIZATION_MOVED');
  }
  return {disposition:obligation.mode==='control-maintenance'?'PV02_CONTROL_MAINTENANCE_PASS':'PV02_REQUIRED_REGRESSIONS_PASS',central,main,release_lane:releaseLane,bline_successor:blineSuccessor,...(w3Fixture?{w3_fixture:w3Fixture}:{}),...(w24.length?{w24_maintenance:w24}:{}),owner_release_authorization:ownerAuthorization,required_jobs:obligation.required,head_sha:subject.headSha,base_sha:subject.baseSha};
}

module.exports={isW3FixtureMaintenance,validateW3FixtureBlobs,W3_FIXTURE_WORKFLOW,W3_FIXTURE_OLD_BLOB,W3_FIXTURE_NEW_BLOB,isBlineSuccessorAdoption,validateBlineSuccessorPackage,BLINE_SUCCESSOR_ADOPTION_FILES,plan,requireJobs,readFiles,enforcePv02,subjectFromPR,runIdentity,currentExactRun,exactSuccessfulJobs,readOwnerAuthorization,ownerAuthorizationBody,CENTRAL,MAIN_CI,RELEASE_LANE,SHARED,PHASES};

if(require.main===module){
  const fs=require('node:fs'),{setTimeout:wait}=require('node:timers/promises');
  (async()=>{
    assert(['--main-ci','--bline-successor-maintenance'].includes(process.argv[2]),'PV02_UNKNOWN_MODE');
    assert.equal(process.env.GITHUB_EVENT_NAME,'pull_request','PV02_MERGE_GROUP_NOT_SUPPORTED_BY_MAIN_CI');
    const event=JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
    const subject=subjectFromPR(event.pull_request,process.env.GITHUB_REPOSITORY,event.repository.id);
    assert.equal(event.repository.full_name,subject.repository,'PV02_EVENT_REPOSITORY');
    const token=process.env.GH_TOKEN;assert(token,'PV02_ACTIONS_TOKEN_REQUIRED');
    const get=async p=>{
      const r=await fetch('https://api.github.com/repos/'+subject.repository+p,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(30000)});
      if(!r.ok)throw Error('PV02_GITHUB_API_HTTP_'+r.status+':'+p);
      return r.json();
    };
    if(process.argv[2]==='--bline-successor-maintenance'){
      const cp=require('node:child_process');
      const git=(...a)=>cp.execFileSync('git',a,{encoding:'utf8',maxBuffer:32*1024*1024}).trim();
      const read=(ref,path)=>JSON.parse(git('show',ref+':'+path));
      assert.equal(git('rev-parse','HEAD'),subject.headSha,'BLINE_SUCCESSOR_CHECKOUT_HEAD');
      const pr=await get('/pulls/'+subject.prNumber);
      assert.deepEqual(subjectFromPR(pr,subject.repository,subject.repositoryId),subject);
      assert.equal((await get('/git/ref/heads/main')).object.sha,subject.baseSha);
      const files=await readFiles(get,pr);
      if(isW3FixtureMaintenance(files)){
        assert.deepEqual(git('diff','--no-renames','--name-only',subject.baseSha,subject.headSha).split('\n').filter(Boolean),[W3_FIXTURE_WORKFLOW],'W3_FIXTURE_GIT_SCOPE_DRIFT');
        validateW3FixtureBlobs(git('rev-parse',subject.baseSha+':'+W3_FIXTURE_WORKFLOW),git('rev-parse',subject.headSha+':'+W3_FIXTURE_WORKFLOW));
        const owner=await readOwnerAuthorization(get,pr,'control-maintenance');
        const proof=await exactSuccessfulJobs({get,subject,path:W3_FIXTURE_WORKFLOW,required:W3_FIXTURE_JOBS,wait,maxPolls:175});
        const live=await get('/pulls/'+subject.prNumber);
        assert.deepEqual(subjectFromPR(live,subject.repository,subject.repositoryId),subject);
        assert.equal((await get('/git/ref/heads/main')).object.sha,subject.baseSha);
        assert.deepEqual(await readOwnerAuthorization(get,live,'control-maintenance'),owner);
        console.log(JSON.stringify({status:'PASS_W3_EXACT_CI_FIXTURE_MAINTENANCE',subject,owner,proof,production_authorized:false}));
        return;
      }
      if(classifyW24Maintenance(files)){
        const actual=w24GitFiles(subject.baseSha,subject.headSha,git);
        assert(actual,'W24_GIT_SCOPE_REQUIRED');
        const rows=xs=>xs.map(f=>[f.filename,f.status]).sort((a,b)=>a[0].localeCompare(b[0]));
        assert.deepEqual(rows(actual),rows(files),'W24_GIT_API_SCOPE_DRIFT');
        for(const f of files)assert.equal(git('rev-parse',subject.headSha+':'+f.filename),f.sha,'W24_GIT_API_BLOB_DRIFT');
        // Native jobs only; no claim that history is byte-identical. The trusted
        // release lane separately requires exact Owner authorization, avoiding
        // a circular wait on this technical gate.
        const proof=await readW24Proofs(get,subject,wait,175);
        const live=await get('/pulls/'+subject.prNumber);
        assert.deepEqual(subjectFromPR(live,subject.repository,subject.repositoryId),subject);
        assert.equal((await get('/git/ref/heads/main')).object.sha,subject.baseSha);
        for(const p of proof){
          const latest=await currentExactRun(get,subject,p.workflow_path);
          assert(latest&&latest.run.id===p.run_id&&latest.run.run_attempt===p.run_attempt&&latest.run.conclusion==='success','W24_NATIVE_RUN_MOVED');
        }
        console.log(JSON.stringify({status:'PASS_BOUNDED_W24_CURRENT_MAINTENANCE_TECHNICAL_PROOF',subject,proof,owner_authorization_required_at_trusted_release:true,production_authorized:false,historical_qualification_claimed:false}));
        return;
      }
      assert(isBlineSuccessorAdoption(files),'BLINE_SUCCESSOR_CONTROL_EXACT_SCOPE_REQUIRED');
      assert.deepEqual(git('diff','--no-renames','--name-only',subject.baseSha,subject.headSha).split('\n').filter(Boolean).sort(),BLINE_SUCCESSOR_ADOPTION_FILES,'BLINE_SUCCESSOR_GIT_SCOPE_DRIFT');
      validateBlineSuccessorPackage(read(subject.baseSha,'package.json'),read(subject.headSha,'package.json'));
      const m=read(subject.headSha,BLINE_SUCCESSOR_MANIFEST);
      assert.equal(m.schema,'geox_bline_exact_main_successor_baseline_candidate_v1');
      assert.equal(m.status,'ADOPTION_CANDIDATE','BLINE_SUCCESSOR_PROPOSAL_IS_NOT_ADOPTION');
      assert.equal(m.scope,'ENGINEERING_TEST_ONLY_NO_PRODUCTION_AUTHORITY');
      assert.equal(m.repository,subject.repository);
      assert.equal(m.adoption_base?.commit,subject.baseSha);
      assert.equal(m.adoption_base?.tree,git('rev-parse',subject.baseSha+'^{tree}'));
      assert.equal(m.baseline.commit,'1a995655b8c7fd41b0100655bdfb9167cbc52727');
      assert.equal(m.baseline.tree,git('rev-parse',m.baseline.commit+'^{tree}'));
      // Pin the original evidence boundary; only an explicitly reviewed
      // governance-only base advancement may carry this proposal forward.
      const roots=['apps/server/src','apps/server/db/migrations','apps/server/scripts/write_dist_entries.cjs','apps/executor/src','apps/telemetry-ingest/src','apps/web/src/api','scripts/loadfact.ts','docker/runtime.Dockerfile','docker-compose.commercial_v1.yml','config/auth/security_acceptance_tokens.json','docker/postgres/init'];
      assert.deepEqual(m.roots,roots);
      assert.equal(git('diff','--name-only',m.baseline.commit,subject.baseSha,'--',...roots),'','BLINE_SUCCESSOR_BASE_PRODUCTION_DRIFT');
      for(const [p,b] of [['docs/architecture/semantic_convergence/GEOX-BLINE-PRODUCTION-CALLER-AUTHORITY-INVENTORY-V1.json','29794eab2c7ff4732a84dc410dd0b55fb4afff15'],['scripts/governance_acceptance/ACCEPTANCE_BLINE_PRODUCTION_CALLER_AUTHORITY_INVENTORY_V1.cjs','bc429aa295abeba7f2c8a8b0b10c7815cf8fa88a']]){
        assert.equal(git('rev-parse',subject.baseSha+':'+p),b);
        assert.equal(git('rev-parse',subject.headSha+':'+p),b);
      }
      const owner=await readOwnerAuthorization(get,pr,'control-maintenance');
      const proof=await exactSuccessfulJobs({get,subject,path:BLINE_SUCCESSOR_PROOF,required:['baseline-evidence','current-main-w2-commercial-regression','b1-w3-commercial-regression'],wait,maxPolls:175});
      const live=await get('/pulls/'+subject.prNumber);
      assert.deepEqual(subjectFromPR(live,subject.repository,subject.repositoryId),subject);
      assert.equal((await get('/git/ref/heads/main')).object.sha,subject.baseSha);
      assert.deepEqual(await readOwnerAuthorization(get,live,'control-maintenance'),owner);
      console.log(JSON.stringify({status:'PASS_BLINE_SUCCESSOR_CONTROL_MAINTENANCE_EXACT_SUBJECT',subject,owner,proof,production_authorized:false}));
      return;
    }
    const receipt=await exactSuccessfulJobs({get,subject,path:MAIN_CI,required:['build-test','acceptance'],wait,maxPolls:175});
    console.log(JSON.stringify({status:'PASS_EXACT_MAIN_CI_JOBS',...receipt}));
  })().catch(e=>{console.error(e);process.exitCode=1});
}
