import test from 'node:test';
import assert from 'node:assert/strict';
import {waitDisposableMinioS3ReadyV1} from './manager_disposable_minio_recovery_fixture.mjs';
const initializing=()=>Object.assign(Error('not initialized'),{name:'XMinioServerNotInitialized',$metadata:{httpStatusCode:503}});
test('ready HTTP, then authenticated S3 startup error, then actual readiness',async()=>{
 let calls=0,pauses=0;
 assert.equal(await waitDisposableMinioS3ReadyV1({running:()=>true,health:async()=>true,probe:async()=>{if(++calls<=2)throw initializing();},pause:async()=>{pauses++},attempts:3}),true);
 assert.equal(calls,3);assert.equal(pauses,2);
});
test('no health or exited process never establishes S3 readiness',async()=>{
 let calls=0;
 assert.equal(await waitDisposableMinioS3ReadyV1({running:()=>true,health:async()=>false,probe:async()=>{calls++},pause:async()=>{},attempts:2}),false);
 assert.equal(await waitDisposableMinioS3ReadyV1({running:()=>false,health:async()=>true,probe:async()=>{calls++},pause:async()=>{},attempts:2}),false);
 assert.equal(calls,0);
});
test('startup error times out exactly at bounded attempts; unexpected/authorization failures do not retry',async()=>{
 let calls=0;
 assert.equal(await waitDisposableMinioS3ReadyV1({running:()=>true,health:async()=>true,probe:async()=>{calls++;throw initializing()},pause:async()=>{},attempts:2}),false);
 assert.equal(calls,2);
 const denied=Object.assign(Error('access denied'),{name:'AccessDenied',$metadata:{httpStatusCode:403}});
 await assert.rejects(waitDisposableMinioS3ReadyV1({running:()=>true,health:async()=>true,probe:async()=>{calls++;throw denied},pause:async()=>{},attempts:100}),e=>e===denied);
 assert.equal(calls,3);
});
