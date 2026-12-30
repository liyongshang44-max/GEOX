import test from 'node:test';
import assert from 'node:assert/strict';
import {bindNativeSimulatedOperatingProgramV1,recordNativeSimulatedOperatingV1} from './manager_native_simulated_operating_v1.js';
import type {Pool} from 'pg';
import type {ManagerAuthorityV1} from '../../auth/manager_authority_v1.js';
import type {NativeSimulatedOperatingPermitV1} from './manager_native_simulated_operating_v1.js';
// Ordinary local/standard runner never impersonates the designated private
// CI environment. A missing gate must prevent even a database connection.
test('native simulated operating association cannot run outside native private acceptance',async t=>{
 if(process.env.FOP_B6_SIMULATED_OPERATING_TEST_ONLY==='1'){t.skip('private B6 uses actual native fixture, not simulated environment');return;}
 let calls=0;
 const pool={async connect(){calls++;throw Error('DATABASE_MUST_NOT_BE_TOUCHED');}} as unknown as Pool;
 const a={} as ManagerAuthorityV1,permit={} as NativeSimulatedOperatingPermitV1;
 const ports={readCurrentPermit(){throw Error('NO_SOURCE');},assertCurrentAuthority(){throw Error('NO_SOURCE');},async readAuthorizedCase(){throw Error('NO_SOURCE');}};
 await assert.rejects(bindNativeSimulatedOperatingProgramV1(pool,a,permit,ports),/PRIVATE_RUNTIME_ONLY/);
 await assert.rejects(recordNativeSimulatedOperatingV1(pool,a,permit,ports),/PRIVATE_RUNTIME_ONLY/);
 assert.equal(calls,0);
});
