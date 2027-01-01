import assert from 'node:assert/strict';
import test from 'node:test';
import {createManagerLocalRegisteredSettledThermalV1 as registered} from './manager-local-registered-settled-thermal.mjs';
const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'p1',program_fact_id:'pf1'},now=Date.now();
const consent={scope,generic_capability_set_approval_ref:'combined',generic_sowing_approval_ref:'sow',generic_harvest_approval_ref:'harvest',generic_joint_side_band_p_approval_ref:'joint-p',approval_ref:'consent',valid_until_ms:now+300000};
test('registration permits independently admitted harvest-only raw source; missing permission or settlement opens no source',async()=>{
 let live=true,sourceReads=0,settlement=null,proof=null,pEffect=false,sourceDay=null;
 const reg=registered({supportsIndependentPolicy:()=>live,readWorldAdmission:()=>{sourceReads++;return {scope,model_start_day:'2035-01-01'};},assertWorldAdmissionCurrent:()=>true,readOriginalModeledSowingDay:()=>sourceDay,readCurrentTransactionContext:()=>null});
 const profile={scope,subject:'owner'},base={profile,consent,current:()=>true,serviceCurrent:()=>true,readAdmission:()=>({modeled_work:consent}),installation:{readDeviceBinding:()=>null},readCurrentSowingReceipt:()=>settlement,readModeledSowingEffectProof:()=>proof,readModeledJointPEffectCurrent:()=>pEffect,readCurrentThermalIdentity:()=>null};
 assert.equal(reg.supportsPolicy({profile,policy:consent}),true);assert.equal(reg.supportsPolicy({profile,policy:{...consent,generic_harvest_approval_ref:undefined}}),false);
 assert.equal(await reg.prepareSource(base),null);assert.equal(sourceReads,1);settlement={receipt_id:'r'};proof={sowing_effect_ref:'effect'};
 assert.equal(await reg.prepareSource(base),null);pEffect=true;sourceDay='2035-01-02';assert.equal(await reg.prepareSource(base),null);
 live=false;assert.equal(await reg.prepareSource(base),null);assert.equal(sourceReads,3);
});

test('registered thermal joins receipt and proof from one fresh settlement without legacy fallback',async()=>{
 let pair=null,pairReads=0,legacyReads=0,dateReads=0,pCurrent=true,live=true;
 const reg=registered({supportsIndependentPolicy:()=>live,readWorldAdmission:()=>({scope,model_start_day:'2035-01-01'}),assertWorldAdmissionCurrent:()=>true,readOriginalModeledSowingDay:()=>{dateReads++;return null;},readCurrentTransactionContext:()=>null});
 const r={receipt_id:'r'},proof={sowing_receipt_id:'r',sowing_effect_ref:'effect'};
 const base={profile:{scope,subject:'owner'},consent,current:()=>live,serviceCurrent:()=>live,readAdmission:()=>({modeled_work:consent}),installation:{readDeviceBinding:()=>null},readCurrentSowingReceipt:()=>{legacyReads++;return r;},readModeledSowingEffectProof:()=>{legacyReads++;return proof;},readCurrentSowingSettlement:()=>{pairReads++;return pair;},readModeledJointPEffectCurrent:()=>pCurrent,readCurrentThermalIdentity:()=>null};
 assert.equal(await reg.prepareSource(base),null);assert.equal(legacyReads,0);assert.equal(pairReads,1);assert.equal(dateReads,0);
 pair={receipt:r,proof:{...proof,sowing_receipt_id:'foreign'}};assert.equal(await reg.prepareSource(base),null);assert.equal(dateReads,0);
 pair={receipt:r,proof};pCurrent=false;assert.equal(await reg.prepareSource(base),null);assert.equal(dateReads,0);pCurrent=true;
 assert.equal(await reg.prepareSource(base),null);assert.equal(dateReads,1);assert.equal(legacyReads,0);assert.equal(pairReads,4);
 live=false;assert.equal(await reg.prepareSource(base),null);assert.equal(pairReads,4);
});
