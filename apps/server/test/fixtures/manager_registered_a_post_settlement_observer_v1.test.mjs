import test from 'node:test';
import assert from 'node:assert/strict';
import {observedPostSettlementProgressV1 as project} from './manager_registered_a_post_settlement_observer_v1.mjs';
const plan='TEST_ONLY-plan',scope={program_fact_id:plan,tenant_id:'private-tenant'},H='2026-12-29T17:00:00.000Z',H2='2026-12-29T18:00:00.000Z',h=Date.parse(H),t='2026-12-29T16:58:00.000Z';
const thermal=(day,at=t,more={})=>({program_fact_id:plan,logical_day:day,actual_observed_at:at,actual_retained_at:at,test_only:true,actual_field_date:false,...more});
const climate=(more={})=>({program_fact_id:plan,logical_time:H,actual_retained_at:t,test_only:true,actual_weather_observed:false,...more});
const pre=(more={})=>({scope,logical:H,actual_observation:t,actual_observation_commit_ack:t,actual_source_commit_ack:t,cycle_ordinal:2,test_only:true,...more});
const pair=(more={})=>({scope,logical:H,actual_published_at:H,cycle_ordinal:2,test_only:true,...more});
const effect=(more={})=>({receipt:'sim-'+'a'.repeat(64),logical:H,actual_observed_at:H,cycle_ordinal:2,test_only:true,...more});
const status=(more={})=>({status:'HOLD',reason:'MCFT_I1_WAIT_FOR_ACTUAL_SAMPLE_WINDOW',at:t,logical:H,cycle_ordinal:2,...more});
const line=(marker,x)=>marker+' '+JSON.stringify({...x,source_ref:'PRIVATE-SOURCE-REF',raw_fact_ids:['PRIVATE-RAW'],source_hash:'PRIVATE_HASH',credential:'PRIVATE-TOKEN',native_pair:{body:'PRIVATE-BODY'}});
const kinds=['GENERIC_POST_SETTLEMENT_MODELED_THERMAL_DAY_RETAINED','GENERIC_STANDARD_MODEL_CLIMATE_REFERENCE_RETAINED','D23_NATIVE_SOURCE_PRECOMMITTED','D23_NORMAL_HOST_NATIVE_PAIR_RETAINED','D23_WORLD_SOURCE_STATUS','D23_SIMULATED_WORLD_EFFECT_RETAINED'];
const row=(idx,x)=>line(kinds[idx],x),view=rows=>project(rows.join('\n'),plan);
test('same-plan typed source markers project only date/time/count; pair actual closure and effects are diagnostic only',()=>{
 const x=view([row(0,thermal('2027-05-11')),row(0,thermal('2027-05-10')),row(0,thermal('2027-05-11')),row(1,climate()),row(2,pre()),row(3,pair()),row(4,status()),row(5,effect()),row(5,effect())]);
 assert.deepEqual(x.thermal,{distinct_logical_days:2,last_logical_day:'2027-05-11',last_marker_at_ms:Date.parse(t)});
 assert.deepEqual(x.climate,{distinct_hours:1,last_logical_hour_ms:h,last_marker_at_ms:Date.parse(t)});assert.deepEqual(x.rootzone_precommit,x.climate);
 assert.deepEqual(x.native_pair,{distinct_hours:1,last_logical_hour_ms:h,last_marker_at_ms:h});
 assert.equal(x.source_status_unscoped.scope_confirmed,false);assert.equal(x.source_status_unscoped.reason,'MCFT_I1_WAIT_FOR_ACTUAL_SAMPLE_WINDOW');
 assert.equal(x.water_effect_markers_in_scoped_hours,1);assert.equal(x.independent_fact_proof,false);assert.equal(x.conflicting_duplicate_marker,false);
 const text=JSON.stringify(x);for(const secret of ['PRIVATE','private-tenant',plan,'sim-'+'a'.repeat(64)])assert(!text.includes(secret),secret);
});
test('foreign plan, non-TEST_ONLY, malformed date/time, invalid original precommit/closure and arbitrary reason are ignored',()=>{
 const foreign={program_fact_id:'foreign-plan'};
 const x=view([row(0,thermal('2027-05-11',t,{program_fact_id:'foreign-plan'})),row(0,thermal('2027-02-30')),row(0,thermal('2027-05-11',t,{test_only:false})),row(0,thermal('2027-05-11',t,{actual_retained_at:'2026-12-29T16:55:00.000Z'})),row(1,climate({actual_retained_at:H})),row(1,climate({actual_weather_observed:true})),row(2,pre({scope:foreign})),row(2,pre({actual_source_commit_ack:H})),row(2,pre({actual_observation:'2026-12-29T16:54:59.000Z'})),row(3,pair({actual_published_at:t})),row(3,pair({scope:foreign})),row(4,status({reason:'PRIVATE_SOURCE_DENIED'})),row(4,status({logical:'2026-12-29T17:05:00.000Z'})),row(5,effect()),'D23_WORLD_SOURCE_STATUS SECRET',kinds[0]+' {bad json']);
 assert.equal(x.thermal.distinct_logical_days,0);assert.equal(x.climate.distinct_hours,0);assert.equal(x.rootzone_precommit.distinct_hours,0);assert.equal(x.native_pair.distinct_hours,0);assert.equal(x.source_status_unscoped,null);assert.equal(x.water_effect_markers_in_scoped_hours,0);
});
test('conflicting duplication flagged; unscoped effect cannot count without observed exact-plan pair at its hour',()=>{
 const x=view([row(0,thermal('2027-05-11')),row(0,thermal('2027-05-11',H)),row(3,pair()),row(5,effect({logical:H2,actual_observed_at:H2})),row(5,effect({receipt:'private-token'})),row(4,status()),row(4,status({status:'NATIVE_PAIR_RETAINED',reason:null,at:H})),row(4,status({reason:'MCFT_I1_SOURCE_REVOKED',at:t}))]);
 assert.equal(x.conflicting_duplicate_marker,true);assert.equal(x.thermal.distinct_logical_days,1);assert.equal(x.water_effect_markers_in_scoped_hours,0);
 assert.equal(x.source_status_unscoped.status,'NATIVE_PAIR_RETAINED');assert.equal(x.source_status_unscoped.scope_confirmed,false);
});

test('native exact-source publisher HOLD enum is retained without unknown reason or private source data',()=>{const x=view([row(4,status({reason:'MCFT_I1_PAIR_OR_SOURCE_NOT_CURRENT'})),row(4,status({reason:'PRIVATE-UNSUPPORTED',at:H})),row(4,status({status:'NATIVE_PAIR_RETAINED',reason:undefined,at:H}))]);assert.equal(x.source_status_unscoped.reason,'MCFT_I1_PAIR_OR_SOURCE_NOT_CURRENT');assert.equal(x.source_status_unscoped.scope_confirmed,false);assert(!JSON.stringify(x).includes('PRIVATE'));});

const timing=(more={})=>({program_fact_id:plan,logical:H,cycle_ordinal:2,started_at_ms:h-120000,observed_at_ms:h+1000,elapsed_ms:121000,remaining_ms:0,phases:{program:200,binding:500,support:500,thermal_snapshot:40000,stage_kc:70000,settled_source_return:1000,source_proof_pin:1000,pre_emit_gate:1000},root_ack:null,source_ack_at_ms:null,outcome:'HOLD',reason:'MCFT_I1_ACTUAL_SAMPLE_WINDOW_MISSED',test_only:true,...more});
const retain=x=>line('D23_ROOTZONE_RETAIN_TIMING',x);
test('scoped root retain timing distinguishes pre-emit HOLD from diagnostic precommit return without inventing facts',()=>{
 const late=timing(),passed=timing({started_at_ms:h-260000,observed_at_ms:h-180000,elapsed_ms:80000,remaining_ms:180000,phases:{program:500,binding:500,support:500,thermal_snapshot:25000,stage_kc:30000,settled_source_return:1000,source_proof_pin:1000,pre_emit_gate:100,root_observation_emit_ack:3000,boundary:200,final_source_pin:1000,source_body:1000,source_commit_ack:500},root_ack:{observed_at_ms:h-200000,commit_ack_at_ms:h-197000,credential:'PRIVATE-NESTED'},source_ack_at_ms:h-182000,outcome:'PRECOMMIT_RETURNED',reason:'MCFT_I1_WAIT_FOR_ACTUAL_CLOSED_HOUR'});
 const x=view([retain(passed),retain(late),retain(late)]);assert.equal(x.rootzone_retain_timing.attempt_count,2);const last=x.rootzone_retain_timing.latest;assert.equal(last.reason,'MCFT_I1_ACTUAL_SAMPLE_WINDOW_MISSED');assert.equal(last.remaining_ms,0);assert.equal(last.phases.stage_kc,70000);assert.equal(last.root_ack,null);assert.equal(last.independent_fact_proof,false);assert.equal(x.rootzone_precommit.distinct_hours,0);assert.equal(x.native_pair.distinct_hours,0);
 const y=view([retain(passed)]);assert.equal(y.rootzone_retain_timing.latest.outcome,'PRECOMMIT_RETURNED');assert.deepEqual(y.rootzone_retain_timing.latest.root_ack,{observed_at_ms:h-200000,commit_ack_at_ms:h-197000});assert.equal(y.rootzone_precommit.distinct_hours,0);assert(!JSON.stringify(y).includes('PRIVATE'));assert(!JSON.stringify(y).includes(plan));
});
test('exact boundary/host/source precommit hold remains scoped in the existing evidence field',()=>{
 for(const reason of ['MCFT_I1_EXACT_BOUNDARY_UNAVAILABLE','MCFT_I1_SOURCE_CLOSED','MCFT_I1_SOURCE_AUTHORIZATION_WINDOW_ENDED','MCFT_I1_HOST_NOT_CURRENT','MCFT_I1_ROOT_SOURCE_NOT_CURRENT']){
  const x=view([row(4,status({reason})),retain(timing({reason}))]);
  assert.equal(x.rootzone_retain_timing.latest.reason,reason);
  assert.equal(x.source_status_unscoped.reason,reason);
  assert.equal(x.rootzone_precommit.distinct_hours,0);
  assert.equal(x.rootzone_retain_timing.latest.independent_fact_proof,false);
 }
});
test('root retain timing excludes foreign scope, illegal phases/reasons/windows and malformed acknowledgment, dedups/conflict flags',()=>{
 const bad=[timing({program_fact_id:'foreign'}),timing({test_only:false}),timing({logical:'PRIVATE-INVALID'}),timing({started_at_ms:h-300001}),timing({started_at_ms:h}),timing({remaining_ms:33}),timing({phases:{SECRET:10}}),timing({phases:{program:-1}}),timing({phases:{program:120999,binding:20}}),timing({elapsed_ms:Infinity}),timing({reason:'MCFT_I1_PRIVATE_REASON'}),timing({root_ack:{observed_at_ms:h-10,commit_ack_at_ms:h+2000}}),timing({source_ack_at_ms:h}),timing({outcome:'PRECOMMIT_RETURNED',reason:'MCFT_I1_WAIT_FOR_ACTUAL_CLOSED_HOUR'})];
 const x=view(bad.map(retain));assert.deepEqual(x.rootzone_retain_timing,{attempt_count:0,latest:null});assert.equal(x.rootzone_precommit.distinct_hours,0);
 const y=view([retain(timing()),retain(timing({phases:{program:5}}))]);assert.equal(y.rootzone_retain_timing.attempt_count,1);assert.equal(y.conflicting_duplicate_marker,true);assert(!JSON.stringify(y).includes('PRIVATE'));
});
test('ADR phase markers retain only bounded timings and statuses for the exact scoped plan',()=>{
 const b={scope:{program_fact_id:'plan-fact',tenant_id:'PRIVATE'},program_fact_id:'plan-fact',logical_time:'2026-12-29T17:00:00.000Z',observed_at_ms:1798556401000,elapsed_ms:3000,test_only:true,action_authority:false};
 const s={...b,status:'I1_SCIENCE_DIRECT_STANDARD_REFERENCE_NOT_CURRENT',phases_ms:{direct_read:1250,standard_reference:1700}},e={...b,current:false,parallel_thermal_phenotype_ms:1000,identity_ms:1000,final_current_ms:500};
 const line=(m,v)=>m+' '+JSON.stringify(v);
 const x=project([line('LOCAL_ADR_DIRECT_STAGE_TIMING',s),line('LOCAL_ADR_DIRECT_EVIDENCE_TIMING',e),line('LOCAL_ADR_SETTLED_STAGE_READ_TIMING',{...b,status:'I1_SCIENCE_CURRENT_SETTLED_STAGE_PROOF_NOT_CURRENT',phases_ms:{derive_read:2000,final_proof:900}}),line('LOCAL_ADR_DIRECT_STAGE_TIMING',{...s,scope:{program_fact_id:'foreign'},observed_at_ms:b.observed_at_ms+1}),line('LOCAL_ADR_DIRECT_STAGE_TIMING',{...s,status:'PRIVATE',observed_at_ms:b.observed_at_ms+2}),line('LOCAL_ADR_DIRECT_STAGE_TIMING',{...s,phases_ms:{direct_read:4000}})].join('\n'),'plan-fact');
 assert.equal(x.adr_settled_stage_read_timing.status,'I1_SCIENCE_CURRENT_SETTLED_STAGE_PROOF_NOT_CURRENT');assert.equal(x.adr_direct_stage_timing.status,s.status);assert.equal(x.adr_direct_evidence_timing.current,false);assert.equal(x.adr_direct_stage_timing.phases_ms.direct_read,1250);assert.equal(x.adr_direct_stage_timing.independent_fact_proof,false);assert(!JSON.stringify(x).includes('PRIVATE'));assert(!JSON.stringify(x).includes('plan-fact'));
});

test('harvest negative enumeration marker is bounded and unscoped, never credited as a fact',()=>{
 const v={reason:'CURRENT_INDEPENDENT_PHENOLOGY_EXPLICITLY_FALSE',current_independent_phenology_false:true,no_pin_or_refresh:true,test_only:true,diagnostic_only:true,independent_work_outcome_proof:false};
 const h=x=>line('LOCAL_A_HARVEST_QUALIFICATION_DIAGNOSTIC',x);
 const x=view([h(v),h({...v,no_pin_or_refresh:false}),h({...v,independent_work_outcome_proof:true}),h({...v,reason:'PRIVATE'}),row(0,thermal('2027-05-11'))]);
 assert.deepEqual(x.harvest_negative_qualification_unscoped,{observed_count_capped:1,scope_confirmed:false,diagnostic_only:true,independent_work_outcome_proof:false});
 assert.equal(x.thermal.distinct_logical_days,1);assert.equal(x.water_effect_markers_in_scoped_hours,0);assert(!JSON.stringify(x).includes('PRIVATE'));
 assert.equal(view(Array(10001).fill(h(v))).harvest_negative_qualification_unscoped.observed_count_capped,10000);
});

test('thermal activity projects scoped starts, bounded completion phases and pending without IDs or evidence claims',()=>{
 const b={program_fact_id:plan,seq:1,started_at_ms:h-10000,publish:true,test_only:true};
 const end={...b,observed_at_ms:h-9000,elapsed_ms:1000,phases:{roles:3,context:200,retained:5,publish_total:700},initial:0,final:8,day_phases:{attempts:8,completed:8,binding:100,telemetry_0:50,telemetry_1:50,telemetry_2:50,telemetry_3:50},result:'HOLD'};
 const x=view([line('LOCAL_MCFT_THERMAL_SOURCE_START',b),line('LOCAL_MCFT_THERMAL_SOURCE_END',end),line('LOCAL_MCFT_THERMAL_SOURCE_START',{...b,seq:2,started_at_ms:h-8000}),line('LOCAL_MCFT_THERMAL_HOST_START',b),line('LOCAL_MCFT_THERMAL_HOST_END',{...end,phases:{historical_current:20,thermal_refresh:700,workers:100},result:'RETURNED'})]);
 assert.equal(x.thermal_activity.writer.pending,true);assert.equal(x.thermal_activity.writer.latest_end.day_phases.completed,8);assert.equal(x.thermal_activity.host.pending,false);assert(!JSON.stringify(x).includes(plan));assert(!JSON.stringify(x).includes('PRIVATE'));
 const y=view([line('LOCAL_MCFT_THERMAL_SOURCE_END',{...end,program_fact_id:'foreign'}),line('LOCAL_MCFT_THERMAL_SOURCE_END',{...end,day_phases:{attempts:9}}),line('LOCAL_MCFT_THERMAL_SOURCE_END',{...end,phases:{PRIVATE:1}}),line('LOCAL_MCFT_THERMAL_SOURCE_END',{...end,day_phases:{attempts:8,completed:8,binding:2000}})]);
 assert.equal(y.thermal_activity.writer.latest_end,null);
});

test('existing source HOLD status retains precise program and settled-source currentness without extra payload',()=>{for(const reason of ['MCFT_I1_SOURCE_AUTHORIZATION_NOT_CURRENT','MCFT_I1_PROGRAM_NOT_CURRENT','MCFT_I1_FIELD_BOUNDARY_OR_SEASON_NOT_CURRENT','MCFT_I1_SETTLED_STAGE_OR_HISTORY_NOT_CURRENT','MCFT_I1_SETTLED_STAGE_OR_HISTORY_MISMATCH']){const x=view([row(4,status({reason}))]);assert.equal(x.source_status_unscoped.reason,reason);assert.equal(x.source_status_unscoped.scope_confirmed,false);}});

test('science handoff distinguishes final hour check from ADR failure, is scoped, bounded and sanitized',async t=>{
 const {refreshCurrentSettledI1ContextV1:refresh}=await import('../../../../scripts/product/e2e01/manager-local-registered-settled-i1-environment.mjs');
 const logs=[],log=t.mock.method(console,'log',(...args)=>logs.push(args.join(' ')));
 let current=H,reason='I1_SCIENCE_EXACT_PUBLISHED_PAIR_REQUIRED',clears=0;
 const args={program_fact_id:plan,live:()=>true,source:{readCurrentLogicalHour:()=>current},
  science:{refresh:async()=>{if(reason==='change')current=H2;return reason&&reason!=='change'?{status:'HOLD',reason}:{status:'SCIENTIFIC_CONTEXT_CURRENT_REFERENCE_ONLY'};},
  clearContext(){clears++;}}};
 for(const r of [reason,'PRIVATE-TOKEN','change',null]){
  current=H;reason=r;const value=await refresh(args);assert.equal(!!value,!r);
 }
 log.mock.restore();assert.equal(clears,3);
 const mark=(extra={})=>line('LOCAL_I1_CONTEXT_RESULT',{program_fact_id:plan,logical_time:H,status:'READY_CALLBACK_INVOKED',fresh:null,observed_at_ms:h+1,test_only:true,action_authority:false,...extra});
 const safe=view([...logs,mark(),mark({program_fact_id:'other'}),mark({status:'PRIVATE-RAW'}),mark({action_authority:true}),mark({fresh:true})]);
 assert.deepEqual(safe.science_handoff.map(x=>x.status),['I1_SCIENCE_EXACT_PUBLISHED_PAIR_REQUIRED','CONTEXT_OTHER_HOLD','CONTEXT_RECHECK_FAILED','CONTEXT_READY','READY_CALLBACK_INVOKED']);
 assert(!JSON.stringify(safe).includes('PRIVATE'));assert.equal(safe.independent_fact_proof,false);
 const many=view([...logs,...Array.from({length:25},()=>mark())]).science_handoff;
 assert.equal(many.length,16);assert.deepEqual(many.slice(0,4),safe.science_handoff.slice(0,4));
});
