import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {startManagerLocal} from './manager-local.mjs';

test('execution evidence opt-in requires a trusted read port; plain configuration grants nothing',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'geox-f13-launcher-'));
 const old=process.env.GEOX_E2E01_CONFIG,file=join(dir,'config.json'),ownerPolicy=join(dir,'owner.json');
 const expires=new Date(Date.now()+60000).toISOString(),subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
 const native={resolveDisplay:()=>null,resolveExecutionCase:()=>null};
 const launch={fdwKit:join(dir,'empty-fdw-kit'),ownerPolicy,subject,r2DecisionWorkbench:'TEST_ONLY',customerWorkspace:'TEST_ONLY'};
 process.env.GEOX_E2E01_CONFIG=file;
 try{
  await writeFile(ownerPolicy,JSON.stringify({schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,
   farm_name:'TEST_ONLY F13',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'],approval_ref:'geox-fixture-land',expires_at:expires}));
  await writeFile(file,JSON.stringify(launch));
  await assert.rejects(startManagerLocal({executionEvidenceReader:native}),/F13_CUSTOMER_ADMISSION_REQUIRED/);
  await writeFile(file,JSON.stringify({...launch,r2ExecutionEvidence:'TEST_ONLY'}));
  await assert.rejects(startManagerLocal(),/F13_TRUSTED_READER_REQUIRED/);
  await assert.rejects(startManagerLocal({executionEvidenceReader:{resolveDisplay:()=>null}}),/F13_CUSTOMER_ADMISSION_REQUIRED/);
  await assert.rejects(startManagerLocal({executionEvidenceReader:native}),e=>e.code==='ENOENT'&&e.path.endsWith('/.local/runtime-config.json'));
 }finally{
  if(old===undefined)delete process.env.GEOX_E2E01_CONFIG;else process.env.GEOX_E2E01_CONFIG=old;
  await rm(dir,{recursive:true,force:true});
 }
});
