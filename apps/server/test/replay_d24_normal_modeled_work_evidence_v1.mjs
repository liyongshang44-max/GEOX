// Exact retained D24 evidence only. No host, database startup, manager
// session, admission renewal, device simulator or replay of model execution.
import assert from 'node:assert/strict';
import {readFile,lstat,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {readD24NormalModeledWorkEvidenceV1} from './manager_local_i1_modeled_work_evidence_v1.mjs';
const [mode,connectionFile,ownerFile,hostLog,testLog,output,...extra]=process.argv.slice(2);
assert.equal(mode,'--read-only-after-terminal');assert(connectionFile&&ownerFile&&hostLog&&testLog&&output&&!extra.length);
const readPrivate=async(file,max)=>{const s=await lstat(file);assert(s.isFile()&&!s.isSymbolicLink()&&(s.mode&0o077)===0&&s.size<=max);return readFile(file);};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const ownerBytes=await readPrivate(ownerFile,8192),owner=JSON.parse(ownerBytes);
assert(owner.mode==='TEST_ONLY'&&owner.isolated_database===true&&owner.external_sources_disabled===true&&owner.production_hold===true&&owner.physical_execution===false&&owner.reference_only===false);
// Read original historical owner input only. No live grant is created or
// reused, regardless of its current wall-clock expiry. Exact terminal and
// matching consent are required by the SQL verifier before reporting.
const host=await readPrivate(hostLog,16*1024*1024),failed=await readPrivate(testLog,16*1024*1024);
const markers=host.toString('utf8').split('\n').filter(l=>l.startsWith('D24_NORMAL_PLAN_SINGLE_FACILITY_BOUND '));
assert.equal(markers.length,1);const pin=JSON.parse(markers[0].slice('D24_NORMAL_PLAN_SINGLE_FACILITY_BOUND '.length));
assert.equal(pin.test_only,true);assert.equal(pin.action_authority,false);assert.equal(pin.program_fact_id,pin.bound?.program_fact_id);
const prior=failed.toString('utf8');assert(prior.includes('bind message supplies 3 parameters, but prepared statement')&&prior.includes('manager_local_i1_modeled_work_evidence_v1.mjs:83:'),'EXACT_HISTORICAL_OBSERVER_FAILURE_REQUIRED');
const result=await readD24NormalModeledWorkEvidenceV1({connectionFile,owner,bound:pin.bound,replayProgramFactId:pin.program_fact_id});
const report={status:'PASS_D24_POST_TERMINAL_READ_ONLY_RETAINED_EVIDENCE',source_owner_bytes_sha256:sha(ownerBytes),source_host_log_sha256:sha(host),prior_failed_observer_log_sha256:sha(failed),
 original_browser_observer:'ORIGINAL_RUN_REACHED_INDEPENDENT_SQL_PARAMETER_BIND_FAILURE_AFTER_UI_AND_STOP_ASSERTIONS',browser_reexecuted:false,model_reexecuted:false,old_authorization_reused:false,
 result,test_only:true,production_hold:true,physical_execution:false,actual_business_complete:false};
await writeFile(output,JSON.stringify(report,null,2),{flag:'wx',mode:0o600});
console.log(JSON.stringify({status:report.status,program_fact_id:result.program_fact_id,claim_count:result.claim_count,receipt_count:result.receipt_count,consent_count:result.consent_count,terminal_count:result.terminal_count,modeled_water_m3:result.modeled_water_m3,modeled_cost:result.modeled_cost,actual_cost:null,browser_reexecuted:false,model_reexecuted:false}));
