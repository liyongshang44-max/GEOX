import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createManagerAutonomousDraftAuthorityV1} from './manager_autonomous_draft_authority_v1.js';
import {materializeAutonomousReferenceDraftRevisionV1} from '../domain/program/manager_autonomous_reference_draft_writer_v1.js';
test('autonomous draft authority and original store bridge default deny before credentials or database access',async()=>{
 if(process.env.FOP_B10_NATIVE_AUTONOMOUS_DRAFT_TEST_ONLY==='1')throw Error('ORDINARY_UNIT_MUST_NOT_FAKE_PRIVATE_CI');
 assert.throws(()=>createManagerAutonomousDraftAuthorityV1({} as any),{status:403,message:'AUTONOMOUS_REFERENCE_DRAFT_DELEGATION_DENIED'});
 let touched=false;const db={query(){touched=true;throw Error('DATABASE_TOUCHED');}};
 await assert.rejects(materializeAutonomousReferenceDraftRevisionV1(db as any,{} as any),/PRIVATE_RUNTIME_REQUIRED/);
 assert.equal(touched,false);
});
