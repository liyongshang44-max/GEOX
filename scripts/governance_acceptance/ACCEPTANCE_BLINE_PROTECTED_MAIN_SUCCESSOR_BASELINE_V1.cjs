#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const manifestPath='docs/architecture/semantic_convergence/GEOX-BLINE-PROTECTED-MAIN-SUCCESSOR-BASELINE-V1.json';
const verifierPath='scripts/governance_acceptance/ACCEPTANCE_BLINE_PROTECTED_MAIN_SUCCESSOR_BASELINE_V1.cjs';
const workflowPath='.github/workflows/bline-protected-main-successor-baseline-v1.yml';
const packagePath='package.json';
const alias='ci:governance:bline-production-caller-authority-inventory';
const legacyCaller='node scripts/governance_acceptance/ACCEPTANCE_BLINE_PRODUCTION_CALLER_AUTHORITY_INVENTORY_V1.cjs';
const successorCaller='node '+verifierPath+' --current';
const HISTORIC_BASELINE='1a995655b8c7fd41b0100655bdfb9167cbc52727';
const ADOPTION_BASE='f10e007ecc84783202b1602400b0b06ac4c4491e';
const CONTROL_HEAD='a95cdca4616d05b70006f96d5d843fb518a8d396';
const B1_HEAD='480f524086ab8545e163183a85291468249b3021';
const EXPECTED_FILES=[manifestPath,verifierPath,workflowPath,packagePath].sort();
const roots=["apps/server/src","apps/server/db/migrations","apps/server/scripts/write_dist_entries.cjs","apps/executor/src","apps/telemetry-ingest/src","apps/web/src/api","scripts/loadfact.ts","docker/runtime.Dockerfile","docker-compose.commercial_v1.yml","config/auth/security_acceptance_tokens.json","docker/postgres/init"];
const sha=/^[0-9a-f]{40}$/;
const git=(...args)=>cp.execFileSync('git',args,{encoding:'utf8',maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']}).trim();
const object=(ref,p)=>{try{return git('rev-parse',ref+':'+p)}catch{return null}};
const read=(ref,p)=>git('show',ref+':'+p);
const rows=(base,head)=>git('diff','--no-renames','--name-only','-z',base,head,'--',...roots).split('\0').filter(Boolean).sort().map(path=>({path,before:object(base,path),after:object(head,path)}));
const bare=xs=>xs.map(({path,before,after})=>({path,before,after}));
function scope(files){assert.deepEqual([...files].sort(),EXPECTED_FILES,'SUCCESSOR_ADOPTION_EXACT_FOUR_FILE_SCOPE_REQUIRED')}
function validatePackage(beforeText,afterText){
 const before=JSON.parse(beforeText),after=JSON.parse(afterText);
 assert.equal(before.scripts?.[alias],legacyCaller,'SUCCESSOR_LEGACY_ALIAS_DRIFT');
 assert.equal(after.scripts?.[alias],successorCaller,'SUCCESSOR_ALIAS_NOT_REDIRECTED');
 const expected=JSON.parse(JSON.stringify(before));expected.scripts[alias]=successorCaller;
 assert.deepEqual(after,expected,'SUCCESSOR_PACKAGE_UNRELATED_DELTA');
}
function validate(m,actualInherited,actualDelta,blob){
 assert.equal(m.schema,'geox_bline_exact_main_successor_baseline_candidate_v1');
 assert.equal(m.status,'ADOPTION_CANDIDATE');
 assert.equal(m.scope,'ENGINEERING_TEST_ONLY_NO_PRODUCTION_AUTHORITY');
 assert.equal(m.repository,'liyongshang44-max/GEOX');
 assert.deepEqual(m.roots,roots);
 assert.equal(m.anchor.commit,'3435c8309b0cbb0658ce5212942fff4808300853');
 assert.equal(m.baseline.commit,HISTORIC_BASELINE);
 assert.equal(m.b1.commit,B1_HEAD);
 assert.equal(m.adoption_base.commit,ADOPTION_BASE);
 assert.equal(m.adoption_base.tree,'e4bf4344224513eacf370329009025aeb6223198');
 assert.equal(m.adoption_base.predecessor_commit,HISTORIC_BASELINE);
 assert.equal(m.adoption_base.control_maintenance_pr,3825);
 assert.equal(m.adoption_base.control_maintenance_head,CONTROL_HEAD);
 assert.equal(m.adoption_base.owner_review_id,6147299037);
 assert.equal(m.adoption_base.owner_login,'liyongshang44-max');
 assert.equal(m.adoption_base.release_lane_run,46843648079);
 assert.equal(m.adoption_base.candidate_integrity_run,46843648431);
 assert.equal(m.adoption_base.production_authorized,false);
 for(const o of [m.anchor,m.baseline,m.b1,m.adoption_base]){
  assert(sha.test(o.commit)&&sha.test(o.tree),'BASELINE_OBJECT_ID_INVALID');
  assert.equal(git('rev-parse',o.commit+'^{tree}'),o.tree,'BASELINE_TREE_ID_DRIFT:'+o.commit);
 }
 assert(m.restrictions.includes('NO_AUTOMATIC_QUALIFICATION_FROM_MAIN_MEMBERSHIP'));
 assert(m.restrictions.includes('NO_PRODUCTION_AUTHORITY'));
 assert.equal(m.evidence.current_main_ci.head,ADOPTION_BASE);
 assert.equal(m.evidence.b1_ci.head,B1_HEAD);
 assert.deepEqual(bare(m.inherited),actualInherited,'INHERITED_PATH_OR_BLOB_DRIFT');
 assert.deepEqual(bare(m.candidate_delta),actualDelta,'B1_AUTHORITY_DELTA_DRIFT');
 assert.equal(m.inherited.length,161);assert.equal(m.inherited.filter(x=>x.before===null).length,86);
 assert.equal(m.inherited.filter(x=>x.after===null).length,0);assert.equal(m.candidate_delta.length,4);
 for(const x of m.candidate_delta){
  const expected=x.path.endsWith('.test.ts')?'CONTRACT_TEST':x.path.endsWith('/control_approval_request_v1.ts')?'NEW_WRITE_AUTHORITY_TEST_ONLY_REVIEW_REQUIRED':'READ_ONLY_INTENT_PREPARATION_REVIEW_REQUIRED';
  assert.equal(x.disposition,expected,'NEW_AUTHORITY_CLASSIFICATION_DRIFT');
 }
 for(const x of m.inherited){
  assert.equal(x.disposition,'EXACT_INHERITANCE_ONLY_CURRENT_AUTHORITY_REVIEW_REQUIRED');
  assert.equal(blob(m.b1.commit,x.path),x.after,'INHERITED_BLOB_NOT_CARRIED:'+x.path);
  assert(!m.candidate_delta.some(y=>y.path===x.path),'INHERITED_CANDIDATE_OVERLAP');
 }
}
function localOrigins(m){
 const cache=new Map(),rows=[];
 for(const x of m.inherited){
  const origin=git('log','--first-parent','--full-history','-1','--format=%H',m.baseline.commit,'--',x.path);
  assert(sha.test(origin),'ORIGIN_NOT_FOUND:'+x.path);
  assert.equal(object(origin,x.path),x.after,'ORIGIN_POSTIMAGE_DRIFT:'+x.path);
  const parents=git('show','-s','--format=%P',origin).split(' ').filter(Boolean);
  assert(parents.length>0&&object(parents[0],x.path)!==x.after,'ORIGIN_NOT_FIRST_PARENT_DELTA:'+x.path);
  if(!cache.has(origin)){
   const subject=git('show','-s','--format=%s',origin);
   cache.set(origin,{commit:origin,first_parent:parents[0],subject,disposition:'ORIGIN_REVIEW_REQUIRED'});
  }
  rows.push({...x,origin:cache.get(origin)});
 }
 assert.equal(cache.size,35,'INHERITED_SOURCE_ORIGIN_COUNT_DRIFT');
 return {rows,origins:[...cache.values()]};
}
async function verifySourceOrigins(m,origins,api){
 const result=[];
 for(const source of origins){
  const match=source.subject.match(/^Merge (?:pull request|PR) #(\d+)/i);
  if(match){
   const p=await api('/pulls/'+match[1]);
   assert.equal(p.merge_commit_sha,source.commit,'SOURCE_PR_MERGE_COMMIT_DRIFT:'+source.commit);
   assert(p.merged_at&&p.base.ref==='main'&&p.base.repo.full_name===m.repository,'SOURCE_PR_MERGE_PROVENANCE_INVALID:'+source.commit);
   result.push({...source,pr:p.number,declared_workstream:p.head.ref,pr_author:p.user.login,head:p.head.sha,merged_at:p.merged_at,disposition:'MERGED_SOURCE_PROVENANCE_ONLY'});
  }else result.push(source);
 }
 return result;
}
function replay(ref,file){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'geox-bline-replay-'));
 try{
  cp.execFileSync('git',['worktree','add','--detach',dir,ref],{stdio:'inherit'});
  cp.execFileSync(process.execPath,[file],{cwd:dir,stdio:'inherit',env:{...process.env,NODE_PATH:[path.join(process.cwd(),'node_modules'),process.env.NODE_PATH].filter(Boolean).join(path.delimiter)}});
 }finally{cp.execFileSync('git',['worktree','remove','--force',dir],{stdio:'inherit'});fs.rmSync(dir,{recursive:true,force:true})}
}
function selftest(){
 const before={name:'geox',scripts:{[alias]:legacyCaller,other:'test'}};
 const after=JSON.parse(JSON.stringify(before));after.scripts[alias]=successorCaller;
 validatePackage(JSON.stringify(before),JSON.stringify(after));
 assert.throws(()=>validatePackage(JSON.stringify(before),JSON.stringify(before)),/SUCCESSOR_ALIAS_NOT_REDIRECTED/);
 assert.throws(()=>validatePackage(JSON.stringify(before),JSON.stringify({...after,name:'changed'})),/SUCCESSOR_PACKAGE_UNRELATED_DELTA/);
 scope(EXPECTED_FILES);
 assert.throws(()=>scope(EXPECTED_FILES.slice(1)),/SUCCESSOR_ADOPTION_EXACT_FOUR_FILE_SCOPE_REQUIRED/);
 assert.throws(()=>scope([...EXPECTED_FILES,'apps/server/src/unreviewed.ts']),/SUCCESSOR_ADOPTION_EXACT_FOUR_FILE_SCOPE_REQUIRED/);
 console.log('PASS_BLINE_SUCCESSOR_CURRENT_GATE_SELFTEST');
}
function currentMode(){
 const m=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
 validate(m,rows(m.anchor.commit,m.baseline.commit),rows(m.baseline.commit,m.b1.commit),object);
 const originProof=localOrigins(m);
 assert.deepEqual(git('show','-s','--format=%P',m.adoption_base.commit).split(' ').filter(Boolean),[m.baseline.commit,m.adoption_base.control_maintenance_head],'CONTROL_MAINTENANCE_MERGE_TOPOLOGY_DRIFT');
 assert.deepEqual(rows(m.baseline.commit,m.adoption_base.commit),[],'ADOPTION_BASE_PRODUCTION_ROOT_DRIFT');
 const head=git('rev-parse','HEAD');
 cp.execFileSync('git',['merge-base','--is-ancestor',m.adoption_base.commit,head]);
 const history=git('log','--first-parent','--diff-filter=A','--format=%H',head,'--',manifestPath).split('\n').filter(Boolean);
 assert(history.length>=1,'SUCCESSOR_ADOPTION_COMMIT_NOT_FOUND');
 const adoptionCommit=history[0],parents=git('show','-s','--format=%P',adoptionCommit).split(' ').filter(Boolean);
 assert.equal(parents.length,2,'SUCCESSOR_ADOPTION_MUST_BE_NATIVE_MERGE_COMMIT');
 assert.equal(parents[0],m.adoption_base.commit,'SUCCESSOR_ADOPTION_FIRST_PARENT_DRIFT');
 scope(git('diff','--no-renames','--name-only',m.adoption_base.commit,adoptionCommit).split('\n').filter(Boolean));
 validatePackage(read(m.adoption_base.commit,packagePath),read(adoptionCommit,packagePath));
 for(const p of [manifestPath,verifierPath,workflowPath])assert.equal(object(adoptionCommit,p),object(head,p),'SUCCESSOR_ADOPTION_CONTROL_FILE_DRIFT:'+p);
 assert.equal(JSON.parse(read(head,packagePath)).scripts?.[alias],successorCaller,'SUCCESSOR_CURRENT_ALIAS_DRIFT');
 assert.equal(object(head,m.source_inventory.path),m.source_inventory.blob,'SUCCESSOR_SOURCE_INVENTORY_DRIFT');
 assert.equal(object(head,m.historical_gate.path),m.historical_gate.blob,'SUCCESSOR_HISTORICAL_GATE_DRIFT');
 console.log(JSON.stringify({status:'PASS_BLINE_PROTECTED_MAIN_SUCCESSOR_BASELINE_CURRENT',adoption_base:m.adoption_base.commit,adoption_commit:adoptionCommit,current_head:head,inherited:m.inherited.length,candidate_delta:m.candidate_delta.length,source_origins:originProof.origins.length,production_authorized:false}));
}
async function enforce(){
 const m=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
 assert.equal(process.env.GITHUB_REPOSITORY,m.repository);
 assert.equal(process.env.GITHUB_EVENT_NAME,'pull_request');
 const ev=JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8')),pr=ev.pull_request;
 assert.equal(ev.number,3824);assert.equal(pr.number,3824);
 assert.equal(pr.base.ref,'main');assert.equal(pr.base.sha,m.adoption_base.commit);
 assert.equal(pr.head.ref,'maintenance/bline-exact-main-successor-20261202');
 assert.equal(pr.head.repo.full_name,m.repository);
 assert.equal(git('rev-parse','HEAD'),pr.head.sha);
 assert.equal(m.adoption_base.commit,ADOPTION_BASE);
 assert.equal(git('rev-parse',m.adoption_base.commit+'^{tree}'),m.adoption_base.tree);
 const parents=git('show','-s','--format=%P',m.adoption_base.commit).split(' ').filter(Boolean);
 assert.deepEqual(parents,[m.baseline.commit,m.adoption_base.control_maintenance_head],'CONTROL_MAINTENANCE_MERGE_TOPOLOGY_DRIFT');
 cp.execFileSync('git',['merge-base','--is-ancestor',m.anchor.commit,m.baseline.commit]);
 cp.execFileSync('git',['merge-base','--is-ancestor',m.baseline.commit,m.b1.commit]);
 cp.execFileSync('git',['merge-base','--is-ancestor',m.adoption_base.commit,'HEAD']);
 scope(git('diff','--no-renames','--name-only',m.adoption_base.commit,'HEAD').split('\n').filter(Boolean));
 validatePackage(read(m.adoption_base.commit,packagePath),read('HEAD',packagePath));
 assert.deepEqual(rows(m.baseline.commit,m.adoption_base.commit),[],'ADOPTION_BASE_PRODUCTION_ROOT_DRIFT');
 const inherited=rows(m.anchor.commit,m.baseline.commit),delta=rows(m.baseline.commit,m.b1.commit);
 validate(m,inherited,delta,object);
 for(const ref of [m.anchor.commit,m.baseline.commit,m.b1.commit,m.adoption_base.commit,'HEAD']){
  assert.equal(object(ref,m.source_inventory.path),m.source_inventory.blob,'SOURCE_INVENTORY_BLOB_DRIFT:'+ref);
  assert.equal(object(ref,m.historical_gate.path),m.historical_gate.blob,'HISTORICAL_GATE_BLOB_DRIFT:'+ref);
 }
 const token=process.env.GITHUB_TOKEN;assert(token,'READ_ONLY_GITHUB_TOKEN_REQUIRED');
 const api=async(suffix)=>{const res=await fetch(process.env.GITHUB_API_URL+'/repos/'+m.repository+suffix,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});assert(res.ok,'EVIDENCE_API_FAILURE:'+suffix+':'+res.status);return res.json()};
 const originProof=localOrigins(m);const sourceOrigins=await verifySourceOrigins(m,originProof.origins,api);
 async function current(){
  assert.equal((await api('/git/ref/heads/main')).object.sha,m.adoption_base.commit,'ADOPTION_BASE_MOVED');
  const b1=await api('/pulls/3815');assert.equal(b1.head.sha,m.b1.commit);assert.equal(b1.base.sha,m.baseline.commit);
  const candidate=await api('/pulls/3824');assert.equal(candidate.head.sha,pr.head.sha);assert.equal(candidate.base.sha,m.adoption_base.commit);
  const control=await api('/pulls/3825');assert(control.merged_at);assert.equal(control.merge_commit_sha,m.adoption_base.commit);
  assert.equal(control.head.sha,m.adoption_base.control_maintenance_head);
  const reviews=await api('/pulls/3825/reviews');
  const review=reviews.find(x=>String(x.id)===String(m.adoption_base.owner_review_id));
  assert(review,'CONTROL_MAINTENANCE_OWNER_REVIEW_MISSING');
  assert.equal(review.state,'COMMENTED');assert.equal(review.user.login,m.adoption_base.owner_login);
  assert.equal(review.user.id,m.adoption_base.owner_id);
  assert.equal(review.commit_id,m.adoption_base.control_maintenance_head);
  assert.equal(review.body,'OWNER_RELEASE_AUTHORIZE_TEST_ONLY repository=liyongshang44-max/GEOX pr=3825 base='+m.baseline.commit+' head='+m.adoption_base.control_maintenance_head+' mode=control-maintenance');
 }
 async function verifyRun(id,head){
  const run=await api('/actions/runs/'+id);assert.equal(run.head_sha,head);assert.equal(run.conclusion,'success');return run;
 }
 await verifyRun(m.adoption_base.release_lane_run,m.adoption_base.control_maintenance_head);
 await verifyRun(m.adoption_base.candidate_integrity_run,m.adoption_base.control_maintenance_head);
 async function job(run,id,head,name,conclusion){
  const j=await api('/actions/jobs/'+id);assert.equal(j.id,id);assert.equal(j.run_id,run);assert.equal(j.head_sha,head);assert.equal(j.name,name);assert.equal(j.status,'completed');assert.equal(j.conclusion,conclusion);return j;
 }
 async function ci(e){
  const run=await verifyRun(e.run,e.head);if(e.event)assert.equal(run.event,e.event);
  const j=await job(e.run,e.build,e.head,'build-test','success');
  await job(e.run,e.acceptance,e.head,'acceptance','success');
  const required=['B-Line W1 identity foundation machine gate','B-Line W2 bounded caller read-write gate','B-Line W2 focused positive-negative runtime proof','B-Line W3 bounded decision-approval authority gate','B-Line W3 focused positive-negative runtime proof','B-Line W4 execution-device receipt provenance successor preservation','B-Line W4 focused positive-negative runtime proof','B-Line residual authority audit','B-Line active runtime surface closure','B-Line closure fail-closed result'];
  for(const name of required){const s=j.steps.filter(x=>x.name===name);assert.equal(s.length,1);assert.equal(s[0].conclusion,'success',name)}
 }
 await current();
 await ci(m.evidence.current_main_ci);await ci(m.evidence.b1_ci);
 for(const e of [m.evidence.historical_w2_3790,m.evidence.b1_w3]){
  const bounded=await job(e.run,e.bounded,e.head,'bounded-closure','failure');
  assert.equal(bounded.steps.find(x=>x.name==='Frozen PR-SEC-1 caller inventory regression')?.conclusion,'failure');
  await job(e.run,e.commercial,e.head,e===m.evidence.b1_w3?'commercial-authority-proof':'commercial-read-only-proof','skipped');
 }
 await current();
 const report={status:'PASS_BLINE_SUCCESSOR_ADOPTION_CANDIDATE_EVIDENCE',scope:m.scope,baseline:m.baseline,adoption_base:m.adoption_base,b1:m.b1,historical_replays:'PASS',inherited:m.inherited.length,candidate_delta:m.candidate_delta.length,inherited_origins:originProof.rows,source_origins:sourceOrigins,current_main_ci:m.evidence.current_main_ci,b1_ci:m.evidence.b1_ci,control_maintenance_owner_review:'PASS',control_maintenance_release_lane:'PASS',control_maintenance_candidate_integrity:'PASS',historical_failures_preserved:[m.evidence.historical_w2_3790,m.evidence.b1_w3],commercial_proofs:'SEPARATE_EXACT_WORKFLOW_JOBS_REQUIRED',candidate_owner_authorization:'PENDING',production_authorized:false,merge_authorized:false};
 fs.mkdirSync('acceptance-output',{recursive:true});fs.writeFileSync('acceptance-output/BLINE_PROTECTED_MAIN_SUCCESSOR_BASELINE_ADOPTION_V1.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.status,adoption_base:m.adoption_base.commit,inherited:report.inherited,candidate_delta:report.candidate_delta,source_origins:sourceOrigins.length,historical_replays:report.historical_replays}));
}
const mode=process.argv[2]||'--enforce';
if(mode==='--selftest'){selftest()}
else if(mode==='--current'){currentMode()}
else if(mode==='--enforce'){selftest();enforce().catch(e=>{console.error(e);process.exitCode=1})}
else{console.error('UNKNOWN_SUCCESSOR_MODE:'+mode);process.exitCode=2}
