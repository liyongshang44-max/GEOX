import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const src=ts.createSourceFile('ManagerDecisionWorkbenchV1.tsx',readFileSync(new URL('./ManagerDecisionWorkbenchV1.tsx',import.meta.url),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const fn=(name)=>src.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name).getText(src);
const js=ts.transpileModule(fn('validManualWorkRead')+'\n'+fn('manualCompletionEvidence')+'\n'+fn('manualRequestDeliveryReadoutV1'),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const {validManualWorkRead,manualCompletionEvidence,manualRequestDeliveryReadoutV1}=new Function('id','isSha',js+'\nreturn {validManualWorkRead,manualCompletionEvidence,manualRequestDeliveryReadoutV1};')(s=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(s),s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s));
const now=Date.parse('2026-12-28T10:00:00Z'),window={start_ms:now-60000,end_ms:now+60000},day='2026-12-28',m={semantics:'SYSTEM_REQUEST_FOR_HUMAN_EXECUTION_TEST_ONLY',qualification_ref:'qualified',qualification_sha256:'a'.repeat(64),human_capability_ref:'human',source_ref:'independent-source',requested_quantity:10,quantity_unit:'KG_PRODUCT',valid_until_ms:now+120000,test_only:true,physical_execution:false,action_authority:false,real_method_qualification:false};
test('existing request read contract is strict and never treats a plain plan or unsafe flags as a request',()=>{
 assert.equal(validManualWorkRead(m,window,'resource'),true);
 for(const bad of [{...m,action_authority:true},{...m,physical_execution:true},{...m,real_method_qualification:true},{...m,qualification_ref:undefined},{...m,quantity_unit:'KG_N'},{...m,requested_quantity:0}])assert.equal(validManualWorkRead(bad,window,'resource'),false);
 assert.equal(validManualWorkRead(m,{...window,end_ms:m.valid_until_ms+1},'resource'),false);
 assert.equal(validManualWorkRead(m,window,''),false);
});
test('feedback uses explicit actual quantity, fixed unit and actual evidence, never defaults to prescribed quantity',()=>{
 assert.deepEqual(manualCompletionEvidence(m,window,day,'9','operator actual record',now),{actual_quantity:9,quantity_unit:'KG_PRODUCT',evidence_ref:'operator actual record'});
 for(const [date,q,evidence,t] of [[day,'','actual',now],[day,'11','actual',now],[day,'0','actual',now],[day,'9','',now],['2026-12-29','9','actual',now],['2026-11-28','9','actual',now],[day,'9','actual',m.valid_until_ms]])assert.equal(manualCompletionEvidence(m,window,date,q,evidence,t),null);
});

test('current observed release requires an explicit world-clock completion instant within the original window and not before release',()=>{
 const release={semantics:'CURRENT_OBSERVED_TEST_ONLY',released_at_ms:now-1000,reference_sha256:'b'.repeat(64),current_source_ref:'current-source',current_source_sha256:'c'.repeat(64),current_science_result_sha256:'d'.repeat(64),seed_quality_source_ref:'seed-source',seed_quality_source_sha256:'e'.repeat(64)},m2={...m,release};
 assert.equal(validManualWorkRead(m2,window,'resource'),true);
 assert.equal(validManualWorkRead({...m2,release:{...release,released_at_ms:window.end_ms}},window,'resource'),false);
 const completed_at=new Date(now).toISOString();
 assert.deepEqual(manualCompletionEvidence(m2,window,day,'9','record',now,completed_at),{actual_quantity:9,quantity_unit:'KG_PRODUCT',evidence_ref:'record',completed_at});
 for(const instant of [undefined,new Date(release.released_at_ms-1).toISOString(),new Date(now+1).toISOString(),new Date(window.end_ms).toISOString(),'2026-12-28T10:00:00'])assert.equal(manualCompletionEvidence(m2,window,day,'9','record',now,instant),null);
 assert.equal(manualCompletionEvidence(m,window,day,'9','record',now,completed_at),null);
});

test('an original human request never proves assignment, delivery or acceptance',()=>{
 assert.deepEqual(manualRequestDeliveryReadoutV1(null),{assignment:'待指派负责人',delivery:'送达未核实',acceptance:'接单未核实'});
 assert.deepEqual(manualRequestDeliveryReadoutV1('staff'),{assignment:'负责人已声明（未核实指派）',delivery:'送达未核实',acceptance:'接单未核实'});
 for(const unknown of [undefined,'',{},0])assert.deepEqual(manualRequestDeliveryReadoutV1(unknown),{assignment:'负责人未核实',delivery:'送达未核实',acceptance:'接单未核实'});
});
