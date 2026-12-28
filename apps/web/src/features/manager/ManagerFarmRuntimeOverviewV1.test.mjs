import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const src=ts.createSourceFile('ManagerDecisionWorkbenchV1.tsx',readFileSync(new URL('./ManagerDecisionWorkbenchV1.tsx',import.meta.url),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const fn=name=>src.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name).getText(src);
const js=ts.transpileModule(fn('farmRuntimeReadoutV1')+'\n'+fn('farmDeviceReadoutV1'),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const {farmRuntimeReadoutV1,farmDeviceReadoutV1}=new Function(js+'\nreturn {farmRuntimeReadoutV1,farmDeviceReadoutV1};')();
const now=Date.parse('2026-12-28T12:00:00Z'),flags={test_only:true,physical_execution:false,action_authority:false},cp={...flags,state:'WAIT',freshness:'LAST_RECORDED',checked_at_ms:now-1000,next_check_at_ms:now+1000},running={...flags,state:'RUNNING',eligible:true,valid_until_ms:now+60000,checkpoint:cp};
test('current lifecycle uses recorded checks and lease; stale/expired/denied cannot masquerade as running',()=>{
 assert.equal(farmRuntimeReadoutV1(running,now).currentRecord,true);
 assert.equal(farmRuntimeReadoutV1(running,now).next,cp.next_check_at_ms);
 assert.equal(farmRuntimeReadoutV1(running,now+7000).currentRecord,false);
 assert.equal(farmRuntimeReadoutV1(running,now+60000).consentCurrent,false);
 assert.equal(farmRuntimeReadoutV1({...running,state:'STOPPED'},now).next,null);
 const denied=farmRuntimeReadoutV1({...running,state:'NOT_ADMITTED',eligible:false,valid_until_ms:null,checkpoint:null,readiness_only:true,background_running:false,next_suggested_check_at_ms:now+5000},now);
 assert.equal(denied.next,null);assert.equal(denied.suggested,now+5000);assert.equal(denied.consentCurrent,false);
});
test('unknown result is not a measured zero, and historical receipts retain simulation-only flags',()=>{
 const row={kind:'SOWING',quantity_unit:'SEEDS',quantity:200,modeled_cost:10,actual_cost:null,actual_quantity:null,native_receipt:false,test_only:true};
 const r=farmRuntimeReadoutV1({...running,state:'STOPPED',work_results:[row,{...row,actual_cost:10}],harvest_results:[]},now);
 assert.equal(r.models.length,1);assert.equal(r.consentCurrent,false);
});
test('device binding and current observation are distinct from unproven online status',()=>{
 const d={device_id:'d',source:'CURRENT_DEVICE_BINDING_PROJECTION',bound_ts_ms:now-100,availability:null,installation:null};
 const x={field_id:'f',action_authority:false,devices:[d],local_observations:{field_id:'f',status:'AVAILABLE',semantics:'LOCAL_POINT_OBSERVATION_NOT_FIELD_OR_FORECAST',action_authority:false,valid_until:new Date(now+1000).toISOString(),records:[{device_id:'d',value:12,quality:'PHYSICAL_QC_PASS',observed_at:new Date(now-1000).toISOString()}]}};
 assert.deepEqual(farmDeviceReadoutV1(x,'f',now),{bound:1,currentObservationDevices:1,online:null});
 assert.deepEqual(farmDeviceReadoutV1(x,'f',now+2000),{bound:1,currentObservationDevices:0,online:null});
 assert.equal(farmDeviceReadoutV1(x,'foreign',now),null);
 assert.equal(farmDeviceReadoutV1({...x,devices:[{...d,availability:'ONLINE'}]},'f',now),null);
});
