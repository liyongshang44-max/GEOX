const fs=require('node:fs'),assert=require('node:assert/strict');
const p=JSON.parse(fs.readFileSync('acceptance-output/T14_NATIVE_MANAGER_COMPOSITION.json','utf8'));
assert.equal(p.head_sha,process.env.EXPECTED_HEAD_SHA);
assert.equal(p.test_only,true);assert.equal(p.production_authorized,false);
assert.equal(p.manager_read_api.identity_proof,'ISOLATED_FIXTURE_NOT_KEYCLOAK');
for(const key of ['initial','final']){
 const m=p.manager_read_api[key],n=p.read_api[key];assert.equal(m.ok,true);
 assert.deepEqual(m.native.forecast,n.forecast);assert.deepEqual(m.native.state_record,n.state_record);assert.deepEqual(m.native.forecast_record,n.forecast_record);
 assert.equal(m.native.forecast.points.length,72);assert.equal(m.action_authority,false);
}
console.log('PASS_T14_REAL_MQTT_POSTGRES_MANAGER_READ_TEST_ONLY');
