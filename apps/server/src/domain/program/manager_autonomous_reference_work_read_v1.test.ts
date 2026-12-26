import {test} from 'node:test';
import assert from 'node:assert/strict';
import {digest} from '../field/soil_csv_p2_v1.js';
import {readAutonomousReferenceWorkStatesV1} from './manager_autonomous_reference_draft_writer_v1.js';
const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr',program_fact_id:'pv'};
const program={fact_id:'pv',payload:scope} as any,grant={...scope,action:'READ_FIELD_PROGRAM',actor_id:'owner'} as any;
const ref={issuer:'test',id:'permit',version:'v1'},source='fop/autonomous/reference-work-revision/test-only/v1',type='fop_autonomous_reference_work_revision_test_only_v1';
const make=(rev:number,created:string[],removed:string[],withdrawn:string[],active:any[])=>{
 const body={scope,revision:rev,semantic_sha256:digest(['ref',rev]),basis_fact_id:'basis'+rev,active,created_work_ids:created,superseded_work_ids:removed,withdrawn_work_ids:withdrawn,source_science_sha256:digest(['science',rev]),service_subject:'service',delegation_ref:ref,approval_ref:'permit',test_only:true,production_hold:true,physical_execution:false,action_authority:false,actual_operating_fact_written:false};
 return {fact_id:'fop_auto_work_rev_'+digest([Object.values(scope),rev,body.semantic_sha256]),source,record_json:{type,payload:{...scope,body,body_sha256:digest(body)}}};
};
const link=(work_id:string,candidate_id:string,revision:number)=>({work_id,candidate_id,basis_fact_id:'basis'+revision,plan_revision:revision});
const work=(l:ReturnType<typeof link>,supersedes_work_id:string|null=null)=>({fact_id:l.work_id,draft:{program_fact_id:'pv',basis_fact_id:l.basis_fact_id,autonomous_creation:{program_fact_id:'pv',basis_fact_id:l.basis_fact_id,candidate_id:l.candidate_id,plan_revision:l.plan_revision,plan_semantic_sha256:digest(['ref',l.plan_revision]),source_science_sha256:digest(['science',l.plan_revision]),service_subject:'service',delegation_ref:ref,approval_ref:'permit',reference_status:'AWAIT_SCIENCE_WINDOW',conditional_window:null,supersedes_work_id}}}) as any;
const a=link('n1','N',1),b=link('n2','N',2),i=link('i2','I',2);
const rows=[make(1,['n1'],[],[],[a]),make(2,['n2','i2'],['n1'],[],[b,i]),make(3,[],[],['i2'],[b])],works=[work(a),work(b,'n1'),work(i)];
const db=(input:any[])=>({query:async(_sql:string,args:any[])=>{assert.deepEqual(args,[source,type,...Object.values(scope)]);return {rows:input,rowCount:input.length};}}) as any;
test('only latest retained reference is current, replaced and withdrawn references remain history',async()=>{
 const x=await readAutonomousReferenceWorkStatesV1(db([rows[2],rows[0],rows[1]]),grant,program,works);
 assert.deepEqual([...x].map(([k,v])=>[k,v.state]),[['n1','SUPERSEDED'],['n2','LATEST_RECORDED_REFERENCE'],['i2','WITHDRAWN']]);
 assert([...x.values()].every(v=>v.latest_recorded_revision===3&&!v.action_authority&&!v.physical_execution));
});
test('missing or corrupted revision cannot mark any reference current',async()=>{
 for(const r of [[],[rows[0],rows[2]],[rows[0],rows[1],rows[1],rows[2]],[rows[0],rows[1],{...rows[2],fact_id:'forged'}]]){
 const x=await readAutonomousReferenceWorkStatesV1(db(r),grant,program,works);
 assert([...x.values()].every(v=>v.state==='UNVERIFIED'));
 }
});
test('unlinked work, origin tampering and previous program remain nonactionable',async()=>{
 const altered=structuredClone(works);altered[1].draft.autonomous_creation.source_science_sha256='f'.repeat(64);
 const x=await readAutonomousReferenceWorkStatesV1(db(rows),grant,program,altered);assert([...x.values()].every(v=>v.state==='UNVERIFIED'));
 const prior={...works[0],fact_id:'old',draft:{...works[0].draft,program_fact_id:'prior'}};
 const y=await readAutonomousReferenceWorkStatesV1(db(rows),grant,program,[...works,prior]);assert.equal(y.get('old')?.state,'HISTORICAL_PROGRAM');
 await assert.rejects(readAutonomousReferenceWorkStatesV1(db(rows),{...grant,field_id:'other'},program,works),/SCOPE_MISMATCH/);
});
test('manager feedback cannot convert an autonomous reference into a reported execution or successor',async()=>{
 const {recordProductionMeasureFeedbackV1}=await import('./manager_production_measure_feedback_v1.js');
 const manual={fact_id:'manual',created_at:'2026-12-01T00:00:00Z',draft:{production_measure:{kind:'BASE_FERTILIZATION'},season_id:'s'}};
 const automatic={...work(b),created_at:'2026-12-02T00:00:00Z',draft:{...work(b).draft,production_measure:{kind:'BASE_FERTILIZATION'},season_id:'s'}};
 const queries:string[]=[];
 const conn={query:async(sql:string)=>{queries.push(sql);assert(!sql.startsWith('INSERT'));return {rows:[],rowCount:1};}} as any;
 for(const [old,next] of [[automatic,manual],[manual,automatic]]){
  await assert.rejects(recordProductionMeasureFeedbackV1(conn,grant,'pr',old.fact_id,{successor_work_fact_id:next.fact_id,decision:'REVISE',reason:'test',manager_reported_result:'test'}, {check:()=>{}} as any,true,[manual,automatic] as any),/AUTONOMOUS_REFERENCE_NOT_MANAGER_EXECUTION/);
 }
 assert.equal(queries.length,4);
});
