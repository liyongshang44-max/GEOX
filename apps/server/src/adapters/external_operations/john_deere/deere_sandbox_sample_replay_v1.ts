// Reuse the byte-frozen #3346 sample and source-only adapter.
// No live OAuth, field binding, fact append, or customer display permission.
import {createHash} from 'node:crypto';
import {adaptDeereFieldOperationV1} from './deere_field_operation_adapter_v1.js';
const expected='b153849b8ec5fb4e7b62f4303476233c8c82d1123fd56e3e376134e2390f8f85';
export function replayDeereSandboxSampleV1(bytes:Buffer){
 if(!Buffer.isBuffer(bytes)||createHash('sha256').update(bytes).digest('hex')!==expected)throw new Error('DEERE_SANDBOX_SAMPLE_HASH_MISMATCH');
 const fixture:unknown=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
 return adaptDeereFieldOperationV1({fixture,source_fixture_sha256:expected,source_data_class:'JOHN_DEERE_OFFICIAL_SAMPLE_DATA',provider_environment:'SANDBOX'});
}
