import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';

const warning='CUSTOMER_ADR_LAUNCHER_NATIVE_ORG_BACKEND_REQUIRED';
const script=name=>fileURLToPath(new URL('./'+name,import.meta.url));
test('actual Manager and FDW preparation refuse partial ADR enablement before service bootstrap',()=>{
 const dir=mkdtempSync(join(tmpdir(),'geox-adr-opt-in-'));
 try{
  const file=join(dir,'workspace.json');
  const baseline={fdwKit:dir,ownerPolicy:join(dir,'missing-owner-policy.json'),
   r2DecisionWorkbench:'TEST_ONLY',customerWorkspace:'TEST_ONLY'};
  const invoke=(entry,args=[])=>{
   const run=spawnSync(process.execPath,['--import','tsx',script(entry),...args],{encoding:'utf8',
    env:{...process.env,GEOX_E2E01_CONFIG:file,GEOX_E2E01_DATABASE_URL:''}});
   assert.equal(run.status,1,run.stderr);return run.stderr;
  };
  writeFileSync(file,JSON.stringify(baseline));
  const gatewayArgs=[dir,'--r2-decide','--customer-config='+file];
  // Default-off enters the existing bootstrap and stops at the deliberately
  // absent local ownership file, before any application service.
  assert.match(invoke('manager-local.mjs'),/missing-owner-policy\.json/);
  assert.match(invoke('prepare-gateway.mjs',gatewayArgs),/missing-owner-policy\.json/);
  for(const edge of [null,{mode:'TEST_ONLY'},{mode:'PRODUCTION'}]){
   writeFileSync(file,JSON.stringify({...baseline,r2CustomerAdrSourceGateway:edge}));
   for(const [entry,args] of [['manager-local.mjs',[]],['prepare-gateway.mjs',gatewayArgs]]){
    const stderr=invoke(entry,args);
    assert.ok(stderr.includes(warning),stderr);
    assert.doesNotMatch(stderr,/ENOENT/);
   }
  }
  assert.deepEqual(readdirSync(dir),['workspace.json']);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
