import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,mkdir} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
async function runCase(t,active=false,reference=false,manualEmpty=false){
 const root=await mkdtemp(join(tmpdir(),'geox-test-only-normal-product-restart-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const now=Date.now();await writeFile(join(root,'input.json'),JSON.stringify({created:now,until:now+(manualEmpty?300000:175000),active_irrigation:active,reference_only:reference,manual_request_empty:manualEmpty,test_only:true,production_hold:true}));
 const child=phase=>{const p=spawn(process.execPath,['--import','tsx',fileURLToPath(new URL('./manager_autonomous_normal_product_restart_fixture.mjs',import.meta.url)),root,phase],{stdio:['ignore','pipe','pipe'],env:process.env});let log='';for(const s of [p.stdout,p.stderr])s.on('data',b=>log+=b);t.after(()=>{if(p.exitCode===null&&!p.signalCode)p.kill('SIGKILL');});return {p,log:()=>log,closed:once(p,'exit')};};
 const a=child('first'),ready=join(root,'first.json');let first;
 for(let i=0;i<140&&!first;i++){if(a.p.exitCode!==null)throw Error(a.log());try{first=JSON.parse(await readFile(ready,'utf8'));}catch{await new Promise(r=>setTimeout(r,250));}}assert(first,a.log());
 a.p.kill('SIGKILL');const stopped=await a.closed;assert.equal(stopped[1],'SIGKILL');
 const b=child('resume');const exit=await b.closed;assert.equal(exit[0],0,b.log());const final=JSON.parse(await readFile(join(root,'final.json'),'utf8'));assert.equal(final.status,reference?'PASS_NO_DEVICE_REFERENCE_SIGKILL_BOOT_RECOVERY_SAME_CONSENT_TEST_ONLY':active?'PASS_ACTIVE_PRODUCT_SIGKILL_REPLAY_AND_NEXT_INDEPENDENT_ACTION_TEST_ONLY':'PASS_NORMAL_PRODUCT_SIGKILL_BOOT_RECOVERY_SAME_CONSENT_TEST_ONLY');if(reference){assert.equal(final.modeled_receipts.length,0);assert.equal(final.device_bindings,0);assert.equal(final.raw_device_facts,0);assert.equal(final.manager_actions_during_background,0);assert.notEqual(final.first_weather_result_sha256,final.resumed_weather_result_sha256);}if(manualEmpty){assert.equal(final.manual_permit_present,true);assert.equal(final.manual_work_notes,0);assert.equal(final.unknown_prior_note_recovery_denied,true);assert.equal(final.prior_soil_note_recovery_denied,true);assert.equal(final.foreign_field_not_blocked,true);}if(active){assert.equal(final.modeled_receipts.length,2);assert.equal(final.modeled_effects.length,2);assert(final.modeled_outcomes.some(o=>o.status==='REPLAY'&&o.receipt_id===final.modeled_receipts[0].receipt_id));}assert.equal(final.user_authorizations,1);assert.equal(final.actual_process_restart,true);assert.equal(final.boot_recovery_route,true);assert.notEqual(final.first_pid,final.resumed_pid);assert.equal(final.terminal_state,'STOPPED');if(process.env.GEOX_TEST_PRODUCT_RESTART_OUTPUT){const output=manualEmpty?join(dirname(process.env.GEOX_TEST_PRODUCT_RESTART_OUTPUT),'TEST_ONLY-no-device-manual-empty-restart.json'):reference?join(dirname(process.env.GEOX_TEST_PRODUCT_RESTART_OUTPUT),'TEST_ONLY-no-device-reference-restart.json'):active?join(dirname(process.env.GEOX_TEST_PRODUCT_RESTART_OUTPUT),'TEST_ONLY-active-product-restart.json'):process.env.GEOX_TEST_PRODUCT_RESTART_OUTPUT;await mkdir(dirname(output),{recursive:true});await writeFile(output,JSON.stringify(final,null,2));}console.log(JSON.stringify(final));
}
test('normal product host recovers original durable consent after actual SIGKILL; no manager start and fresh independent observation', {skip:!pg,timeout:150000},async t=>runCase(t));
test('active product host replays persisted irrigation receipt once after actual SIGKILL and completes new independently triggered model action', {skip:!pg,timeout:150000},async t=>runCase(t,true));

test('no-device normal customer reference host recovers its existing consent and autonomously reads new weather after actual SIGKILL', {skip:!pg,timeout:150000},async t=>runCase(t,false,true));

test('no-device normal customer manual-eligible host with zero prior work recovers existing consent after actual SIGKILL; unknown prior note stays held', {skip:!pg,timeout:150000},async t=>runCase(t,false,true,true));
