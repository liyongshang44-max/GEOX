'use strict';
const assert=require('node:assert/strict');
const {GROUPS,CONTROL_PATHS}=require('./MCFT_PV02_PRODUCT_CI_APPLICABILITY_V1.cjs');
const CENTRAL='.github/workflows/mcft-pv02-product-ci-applicability.yml';
const SHARED=['route-contract','frozen-math','PV02 S2 real PostgreSQL behavior','PV02 S6 simulator behavior','PV02 CAP07 Forecast Payload DB behavior','PV02 frozen Authority byte boundary','PV02 exact subject main CI readback','PV02 exact-subject regression enforcement'];
const PHASES={ingress:'i1-native / native-mqtt-to-evidence',math:'i2-math / customer-scalar',runtime:'i2e-runtime / native-mqtt-to-evidence'};
const PRODUCT=new Set(Object.values(GROUPS).flat().filter(p=>!p.startsWith('.github/')));
const PROTECTED=new Set(CONTROL_PATHS.filter(p=>!p.startsWith('docs/')));
function plan(files){
  assert(Array.isArray(files),'PV02_DIFF_REQUIRED');
  const paths=files.flatMap(f=>[f.filename,...(f.previous_filename?[f.previous_filename]:[])]);
  const control=paths.filter(p=>PROTECTED.has(p));
  if(control.length)throw Error('PV02_CONTROL_CHANGE_REQUIRES_INDEPENDENT_ADMISSION:'+control.join(','));
  const product=files.filter(f=>PRODUCT.has(f.filename)||PRODUCT.has(f.previous_filename));
  if(!product.length)return null;
  assert(product.every(f=>['added','modified'].includes(f.status)&&!f.previous_filename),'PV02_PRODUCT_DIFF_UNSUPPORTED');
  // Mixed PRs never evade the positive regression obligations.
  assert(!paths.some(p=>p.startsWith('.github/workflows/')||CONTROL_PATHS.includes(p)),'PV02_MIXED_CONTROL_DIFF');
  const has=g=>product.some(f=>GROUPS[g].includes(f.filename));
  const runtime=['composer','parameter_sources','persistence','read_api'].some(has);
  return {required:[...SHARED,...(has('ingress')||runtime?[PHASES.ingress]:[]),...(has('math')||runtime?[PHASES.math]:[]),...(runtime?[PHASES.runtime]:[])],
    phaseFlags:{ingress:has('ingress')||runtime,math:has('math')||runtime,runtime}};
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
async function enforcePv02({get,pr,event,checkedOutBase,wait}){
  if(pr.base.ref!=='main')return {disposition:'NON_MAIN_TARGET_EXISTING_LANE'};
  const obligation=plan(await readFiles(get,pr));
  if(!obligation)return {disposition:'NOT_PV02_EXISTING_LANE'};
  assert.equal(checkedOutBase,pr.base.sha,'PV02_TRUSTED_BASE_MISMATCH');
  assert.equal(event.pull_request.number,pr.number,'PV02_EVENT_PR_MISMATCH');
  assert.equal(event.pull_request.head.sha,pr.head.sha,'PV02_EVENT_HEAD_MISMATCH');
  assert.equal(event.pull_request.base.sha,pr.base.sha,'PV02_EVENT_BASE_MISMATCH');
  for(let i=0;i<180;i++){
    const data=await get('/actions/workflows/'+encodeURIComponent(CENTRAL.split('/').pop())+'/runs?head_sha='+pr.head.sha+'&event=pull_request&per_page=100');
    const run=data.workflow_runs.filter(r=>r.head_sha===pr.head.sha&&r.event==='pull_request'&&r.pull_requests?.some(p=>p.number===pr.number&&p.base.sha===pr.base.sha&&p.head.sha===pr.head.sha)).sort((a,b)=>b.id-a.id)[0];
    if(run&&run.status==='completed'){
      const jobs=await get('/actions/runs/'+run.id+'/attempts/'+run.run_attempt+'/jobs?per_page=100');
      requireJobs(run,jobs.jobs,obligation.required);
      const current=await get('/pulls/'+pr.number),base=await get('/git/ref/heads/main');
      assert(current.state==='open'&&current.head.sha===pr.head.sha&&current.base.sha===pr.base.sha&&base.object.sha===pr.base.sha,'PV02_SUBJECT_MOVED');
      return {disposition:'PV02_REQUIRED_REGRESSIONS_PASS',run_id:run.id,run_attempt:run.run_attempt,required_jobs:obligation.required,head_sha:pr.head.sha,base_sha:pr.base.sha};
    }
    await wait(10000);
  }
  throw Error('PV02_REQUIRED_RUN_MISSING_OR_NOT_TERMINAL');
}
module.exports={plan,requireJobs,readFiles,enforcePv02,CENTRAL,SHARED,PHASES};
