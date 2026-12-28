// Read-only evidence observer for the isolated normal product D24 acceptance.
// It receives only the dedicated SQL reader credential. No product/source/
// receipt mutation, no new grant, no administrator or writer connection.
import assert from 'node:assert/strict';
import {lstat,readFile} from 'node:fs/promises';
import {Pool} from 'pg';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {semanticHashV1} from '../src/domain/twin_runtime/canonical_identity_v1.ts';
import {verifyManagerLocalI1ReaderPoolV1} from '../../../scripts/product/e2e01/manager-local-i1-retained-basis.mjs';
const pkeys=['tenant_id','project_id','group_id','field_id','season_id','program_id'];
const same=(a,b,keys=pkeys)=>keys.every(k=>typeof a?.[k]==='string'&&a[k]===b?.[k]);
const positive=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
const millis=v=>new Date(v).getTime();
const approximately=(a,b)=>Math.abs(a-b)<=1e-6;
const sha=x=>typeof x==='string'&&/^(?:sha256:)?[a-f0-9]{64}$/.test(x);
export async function readD24NormalModeledWorkEvidenceV1({connectionFile,owner,program,observed,status,bound,replayProgramFactId,nativeMarker}){
 // Explicit post-terminal evidence replay is not a new product session or
 // authorization. Original live acceptance continues to require its actual
 // browser aggregate/status; only replay omits those already-observed values.
 const replay=replayProgramFactId!==undefined;
 if(replay){assert(!program&&observed===undefined&&status===undefined);assert(typeof replayProgramFactId==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(replayProgramFactId));assert.equal(bound?.program_fact_id,replayProgramFactId);}
 else assert(program&&observed&&status);
 const info=await lstat(connectionFile);assert(info.isFile()&&!info.isSymbolicLink()&&(info.mode&0o077)===0&&info.size<4096);
 const connection=JSON.parse(await readFile(connectionFile,'utf8')),role='geox_i1_isolated_reader_v1';
 assert.equal(connection.schema,'geox.manager.local-isolated-i1-connection.v1');assert.equal(connection.database,'geox_pv02_i1_test');assert.equal(connection.host,'127.0.0.1');assert(Number.isSafeInteger(connection.port)&&connection.port>1023&&connection.port<=65535);
 assert(typeof connection.secrets?.[role]==='string'&&/^[a-f0-9]{48}$/.test(connection.secrets[role]));
 const pool=new Pool({host:connection.host,port:connection.port,database:connection.database,user:role,password:connection.secrets[role],max:1,application_name:'GEOX-D24-READ_ONLY_ACCEPTANCE'});
 try{
  assert.equal((await verifyManagerLocalI1ReaderPoolV1(pool)).status,'READER_ROLE_VERIFIED');
  const c=await pool.connect();try{
   await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   const q=async(sql,args)=>(await c.query(sql,args)).rows;
   if(replay){
    const rows=await q("SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=$1 AND source='manager/field-program/v1' AND record_json->>'type'='field_program_v1'",[replayProgramFactId]);
    assert.equal(rows.length,1,'EXACT_RETAINED_PROGRAM_REQUIRED');
    const row=rows[0];program={fact_id:row.fact_id,source:row.source,occurred_at:row.occurred_at,payload:row.record_json.payload};
   }
   const scope={...Object.fromEntries(pkeys.map(k=>[k,program.payload[k]])),program_fact_id:program.fact_id};
   const combined=owner.modeled_work.purpose==='LIMITED_SIMULATED_SEASON_TEST_ONLY',rootSource=combined?owner.modeled_work.source.rootzone:owner.modeled_work.source,rootDevice=combined?owner.modeled_work.devices.rootzone_probe_id:owner.modeled_work.devices.soil_probe_id;
   const exact=Object.keys(scope);assert(same(bound.scope,scope,pkeys.slice(0,5)));
   const consentRows=await q(`SELECT fact_id,occurred_at,record_json FROM public.facts
    WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,program_fact_id}'=$1 ORDER BY occurred_at,fact_id LIMIT 3`,[program.fact_id]);
   assert.equal(consentRows.length,2,'EXACT_ONE_CONSENT_AND_TERMINAL_EXPECTED');
   const cons=consentRows.find(x=>x.record_json?.payload?.event==='CONSENT'),term=consentRows.find(x=>x.record_json?.payload?.event==='TERMINAL');
   const consent=cons?.record_json?.payload?.body?.consent,terminal=term?.record_json?.payload?.body;
   assert(consent&&terminal);assert(same(consent.scope,scope,exact));assert.equal(consent.owner_ref,owner.approval_ref);assert.equal(consent.max_model_operations,1);assert.equal(consent.max_model_water_m3,owner.modeled_work.max_model_water_m3);
   assert.equal(consent.test_only,true);assert.equal(consent.production_hold,true);assert.equal(consent.physical_execution,false);
   assert.equal(terminal.reason,'AUTHORITY_REVOKED');assert.equal(digest(consent),digest(terminal.consent));
   for(const row of [cons,term])assert.equal(row.record_json.payload.body_sha256,digest(row.record_json.payload.body));
   const records=await q(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1'
     AND record_json#>>'{payload,program_fact_id}'=$1 AND record_json#>>'{payload,approval_ref}'=$2
     AND record_json#>>'{payload,kind}' IN ('CLAIM','RECEIPT') ORDER BY occurred_at,fact_id LIMIT 3`,[program.fact_id,consent.approval_ref]);
   assert.equal(records.length,2,'EXACT_ONE_NATIVE_MODEL_CLAIM_AND_RECEIPT_REQUIRED');
   for(const row of records){const v=row.record_json.payload;assert.equal(v.body_sha256,digest(v.body));assert(same(v.body.scope,scope,exact));}
   const claim=records.find(x=>x.record_json.payload.kind==='CLAIM'),record=records.find(x=>x.record_json.payload.kind==='RECEIPT');
   assert(claim&&record);const ce=claim.record_json.payload.body.event,receipt=record.record_json.payload.body.event.receipt;
   assert.equal(ce.receipt_id,receipt.receipt_id);
   if(combined){
    assert(consent.scenario_calendar&&consent.season_work_approval_ref===owner.modeled_work.season_work_approval_ref&&consent.preseason_work_approval_ref===owner.modeled_work.preseason_work_approval_ref);
    assert(receipt.cycle_proof&&receipt.sowing_transition_proof);assert.equal(digest(ce.reservation.cycle_proof),digest(receipt.cycle_proof));assert.equal(digest(ce.reservation.sowing_transition_proof),digest(receipt.sowing_transition_proof));
    const proof=receipt.cycle_proof,src=await q('SELECT fact_id,occurred_at,record_json FROM public.facts WHERE fact_id=$1',[proof.source_ref]);
    assert.equal(src.length,1);const sv=src[0].record_json.payload;assert.equal(sv.scope.program_fact_id,program.fact_id);assert.equal(sv.observation_receipt.observation_fact_id,proof.source_event_ref);assert.equal(proof.source_event_ref,receipt.source_event_ref);assert(Date.parse(sv.actual_retained_at)<Date.parse(proof.logical_time));assert(Date.parse(proof.logical_time)<=millis(record.occurred_at));
    const pair={state_record_ref:proof.state_record_ref,state_record_hash:proof.state_record_hash,forecast_record_ref:proof.forecast_record_ref,forecast_record_hash:proof.forecast_record_hash};
    assert(nativeMarker&&nativeMarker.logical===proof.logical_time&&nativeMarker.scope?.program_fact_id===program.fact_id&&digest(nativeMarker.native_pair)===digest(pair));
    assert.equal(sv.content_sha256,semanticHashV1(Object.fromEntries(Object.entries(sv).filter(([k])=>k!=='content_sha256'))));
    const {PostgresFieldTwinSnapshotRepositoryV1}=await import('../src/repositories/field_twin_read_model/postgres_field_twin_snapshot_repository_v1.ts');
    const {readCustomerNativeRuntimeSnapshotV1}=await import('../src/repositories/field_twin_read_model/postgres_customer_native_runtime_read_repository_v1.ts');
    // Reuse the exact original native verifier and a separate connection from
    // the same reader role, never infer CAP07 custody from a producer log.
    const verifyPool=new Pool({host:connection.host,port:connection.port,database:connection.database,user:role,password:connection.secrets[role],max:1,application_name:'GEOX-D27-READ_ONLY_CAP07'});
    try{
     const repo=new PostgresFieldTwinSnapshotRepositoryV1(verifyPool),scope6={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,season_id:scope.season_id,zone_id:rootSource.zone_id};
     const snap=await repo.withReadOnlyRequestSnapshot(scope6,ctx=>readCustomerNativeRuntimeSnapshotV1(ctx,nativeMarker.runtime_chain_id,pair));
     assert.equal(snap.status,'TEST_ONLY_NOT_FOR_OPERATIONAL_USE');assert.equal(snap.state_record.logical_time,proof.logical_time);assert.equal(snap.forecast_record.logical_time,proof.logical_time);assert.equal(snap.state_record.object_hash,pair.state_record_hash);assert.equal(snap.forecast_record.object_hash,pair.forecast_record_hash);assert.equal(snap.forecast.points.length,72);
    }finally{await verifyPool.end();}
   }assert.equal(receipt.program_fact_id,program.fact_id);assert(same(receipt.scope,scope));assert.equal(receipt.approval_ref,consent.approval_ref);
   assert.equal(receipt.grant_ref,owner.modeled_work.devices.work_approval_ref);
   assert.equal(receipt.test_only,true);assert.equal(receipt.production_hold,true);assert.equal(receipt.physical_execution,false);assert.equal(receipt.formal_eligible,false);assert.equal(receipt.native_receipt,false);assert.equal(receipt.actual_consumption,false);
   const {cost,simulation}=receipt,m3=cost.modeled_water_m3,gross=simulation.approved_depth_mm;
   assert(positive(m3)&&positive(gross)&&m3<=consent.max_model_water_m3+1e-7);
   assert(gross<=program.payload.constraints.max_irrigation_mm_per_day+1e-7);
   assert(gross<=owner.modeled_work.devices.max_depth_mm+1e-7);
   assert(approximately(m3,gross*program.payload.targets.planned_area_ha*10));
   assert.equal(cost.actual_cost,null);assert.equal(simulation.actual_metered_volume_l,null);assert.equal(simulation.status,'SIMULATED_MODEL_RESULT_TEST_ONLY');assert.equal(cost.price_ref,owner.modeled_work.devices.price_ref);assert.equal(cost.currency,owner.modeled_work.devices.water_price_currency);assert.equal(cost.unit_price_per_m3,owner.modeled_work.devices.water_price_per_m3);
   assert.equal(cost.modeled_total,Math.round(m3*cost.unit_price_per_m3*100)/100);
   const choice=receipt.model_selection;
   assert(choice,'D24_BOUNDED_SINGLE_FACILITY_MODEL_SELECTION_CUSTODY_REQUIRED');
   assert.equal(choice.semantics,'BOUNDED_SINGLE_FACILITY_MODELED_OPERATION_NOT_PRESCRIPTION');assert.equal(choice.facility_ref,owner.modeled_work.devices.facility_ref);
   assert.equal(choice.efficiency_approval_ref,owner.modeled_work.devices.efficiency_approval_ref);
   assert.equal(choice.selected_gross_depth_mm,gross);assert.equal(choice.plan_daily_limit_mm,program.payload.constraints.max_irrigation_mm_per_day);
   assert(positive(choice.net_upper_bound_mm)&&positive(choice.gross_upper_bound_mm)&&gross<=choice.gross_upper_bound_mm+1e-7);
   assert.equal(choice.gross_upper_bound_mm,Math.round(choice.net_upper_bound_mm/owner.modeled_work.devices.efficiency*1000)/1000);
   assert.equal(choice.test_only,true);assert.equal(choice.production_hold,true);assert.equal(choice.physical_execution,false);assert.equal(choice.action_authority,false);
   for(const key of ['support_sha256','device_binding_sha256','source_science_sha256'])assert(sha(choice[key]));
   for(const key of ['support_ref','device_binding_ref','resource_source_ref'])assert(typeof choice[key]==='string'&&choice[key]);
   assert.equal(bound.facility_ref,choice.facility_ref);assert.equal(bound.approval_ref,choice.efficiency_approval_ref);assert.equal(bound.program_fact_id,program.fact_id);assert.equal(bound.area_ha,program.payload.targets.planned_area_ha);assert(millis(bound.valid_until)>=millis(record.occurred_at));assert.equal(bound.gross_upper_bound_mm,choice.gross_upper_bound_mm);assert.equal(bound.net_upper_bound_mm,choice.net_upper_bound_mm);
   for(const key of ['support_ref','support_sha256','device_binding_ref','device_binding_sha256'])assert.equal(bound[key],choice[key]);
   assert.equal(choice.support_ref,choice.device_binding_ref);
   const bindings=await q('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=$1',[choice.device_binding_ref]);
   assert.equal(bindings.length,1);assert.equal(bindings[0].source,'control');assert.equal(bindings[0].record_json.type,'device_bound_to_field_v1');
   const bindingEntity=bindings[0].record_json.entity;assert.equal(bindingEntity.tenant_id,scope.tenant_id);assert.equal(bindingEntity.field_id,scope.field_id);assert.equal(bindingEntity.device_id,owner.modeled_work.devices.reservoir_id);
   if(!replay){assert(approximately(m3,observed.water_m3));assert.equal(observed.actual_cost,null);if(status.model_receipt?.operation_count!==undefined)assert.equal(status.model_receipt.operation_count,1);}
   // Exact independent effect custody, not a model receipt presented as
   // actual water use. Verify one effect claim/result and next native raw
   // and normalized device observation belonging to the same selected plan.
   const effects=await q(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='test-only/independent-source-effect/v1'
    AND record_json#>>'{payload,scope,program_fact_id}'=$1 AND record_json#>>'{payload,receipt_id}'=$2 ORDER BY occurred_at,fact_id LIMIT 3`,[program.fact_id,receipt.receipt_id]);
   assert.equal(effects.length,2);const effectClaim=effects.find(x=>x.record_json.type==='simulated_environment_effect_claim_v1'),effectResult=effects.find(x=>x.record_json.type==='simulated_environment_effect_result_v1');
   assert(effectClaim&&effectResult);const effect=effectResult.record_json.payload,ob=effect.observation_receipt;
   assert(same(effect.scope,scope,exact));assert.equal(effect.receipt_fact_id,record.fact_id);assert.equal(effect.receipt_sha256,semanticHashV1(receipt));
   assert.equal(effect.synthetic_effect_semantics,'SIMULATED_EFFECTIVE_WATER_STORAGE_NOT_REAL_FIELD_RESPONSE');assert.equal(effect.test_only,true);assert.equal(effect.physical_execution,false);
   assert(effect.after_vwc_percent>effect.before_vwc_percent&&effect.after_vwc_percent<=rootSource.saturation_fraction*100+1e-7);
   assert.notEqual(ob.observation_fact_id,receipt.source_event_ref);assert(millis(ob.actual_commit_ack_at)>=millis(ob.observed_at)&&millis(ob.observed_at)>=millis(record.occurred_at));
   const rawRows=await q('SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[[ob.raw_fact_id,ob.observation_fact_id,receipt.source_event_ref]]);
   assert.equal(rawRows.length,3);
   const raw=rawRows.find(x=>x.fact_id===ob.raw_fact_id),normalized=rawRows.find(x=>x.fact_id===ob.observation_fact_id),prior=rawRows.find(x=>x.fact_id===receipt.source_event_ref);
   assert(raw&&normalized&&prior);assert.equal(raw.record_json.type,'raw_telemetry_v1');assert.equal(normalized.record_json.type,'device_observation_v1');
   const rp=raw.record_json.payload,np=normalized.record_json.payload;
   assert.equal(raw.record_json.entity.tenant_id,scope.tenant_id);assert.equal(raw.record_json.entity.device_id,rootDevice);assert(same(normalized.record_json.entity,scope,pkeys.slice(0,4)));
   assert.equal(normalized.record_json.entity.device_id,rootDevice);assert.equal(np.source_fact_id,raw.fact_id);assert.equal(np.metric,'soil_moisture');assert.equal(np.unit,'%VWC');assert.equal(rp.value,effect.after_vwc_percent);assert.equal(np.value,rp.value);
   for(const p of [rp,np]){assert.equal(p.source_lane,'SIMULATED_DEV_ONLY');assert.equal(p.is_simulated,true);assert.equal(p.formal_eligible,false);assert.equal(p.evidence_level,'DEBUG');}
   assert(millis(normalized.occurred_at)>millis(prior.occurred_at));
   const post=await q(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1'
    AND record_json#>>'{payload,program_fact_id}'=$1 AND record_json#>>'{payload,approval_ref}'=$2
    AND record_json#>>'{payload,kind}'='CHECKPOINT' AND record_json#>>'{payload,body,event,checkpoint,source_event_ref}'=$3
    AND record_json#>>'{payload,body,event,checkpoint,state}'<>'STOPPED' ORDER BY occurred_at DESC,fact_id DESC LIMIT 3`,[program.fact_id,consent.approval_ref,ob.observation_fact_id]);
   assert(post.length,'SAME_PLAN_FOLLOWUP_OBSERVATION_CHECKPOINT_REQUIRED');
   const next=post[0].record_json.payload.body.event.checkpoint;assert(same(next.scope,scope));assert.equal(next.program_fact_id,program.fact_id);
   assert(['WAIT','REVIEW_REQUIRED'].includes(next.state));assert(next.next_check_at_ms>next.checked_at_ms);assert(next.checked_at_ms>=millis(ob.observed_at));
   // Resource source is the original bound simulator; receipt lowers the
   // retained absolute modeled reservoir stock only once.
   const tank=await q(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE record_json->>'type'='raw_telemetry_v1'
    AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,metric}'='tank_volume'
    ORDER BY occurred_at DESC,fact_id DESC LIMIT 1`,[scope.tenant_id,owner.modeled_work.devices.reservoir_id]);
   assert.equal(tank.length,1);const tp=tank[0].record_json.payload;
   assert.equal(tp.source_lane,'SIMULATED_DEV_ONLY');assert.equal(tp.is_simulated,true);assert.equal(tp.unit,'m3');assert(approximately(tp.value,owner.modeled_work.devices.initial_water_m3-m3));assert(millis(tank[0].occurred_at)>=millis(record.occurred_at));
   await c.query('COMMIT');
   return {reader_role:role,read_only:true,...(replay?{replay_mode:'POST_TERMINAL_EVIDENCE_ONLY',browser_projection_comparison:'NOT_REPEATED_IN_READ_ONLY_REPLAY'}:{}),program_fact_id:program.fact_id,consent_count:1,terminal_count:1,claim_count:1,receipt_count:1,receipt_fact_id:record.fact_id,receipt_id:receipt.receipt_id,
    model_selection:receipt.model_selection??null,...(combined?{cycle_proof:receipt.cycle_proof,sowing_transition_proof:receipt.sowing_transition_proof}:{}),modeled_gross_depth_mm:gross,modeled_water_m3:m3,modeled_cost:cost.modeled_total,actual_cost:null,
    same_plan_followup:{checkpoint_fact_id:post[0].fact_id,revision:next.revision,state:next.state,reason:next.reason,next_check_at_ms:next.next_check_at_ms,source_event_ref:next.source_event_ref},
    effect:{effect_fact_id:effectResult.fact_id,raw_fact_id:raw.fact_id,observation_fact_id:normalized.fact_id,previous_observation_fact_id:prior.fact_id,before_vwc_percent:effect.before_vwc_percent,after_vwc_percent:effect.after_vwc_percent},
    reservoir:{raw_fact_id:tank[0].fact_id,modeled_initial_m3:owner.modeled_work.devices.initial_water_m3,modeled_remaining_m3:tp.value,actual_quantity:null},test_only:true,production_hold:true,physical_execution:false};
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
 }finally{await pool.end();}
}

// D25 keeps D24 evidence semantics but requires TWO separate actual hourly
// sources, original journals, effects and subsequent same-plan checks,
// under one explicit longer TEST_ONLY consent. No observation is generated.
export async function readD25NormalModeledWorkEvidenceV1({connectionFile,owner,program,observed,status,bound:cycles}){
 const generic=!!owner?.modeled_work?.generic_model_approval_ref,count=generic?cycles?.effects?.length:2;
 assert(program&&observed&&status&&Number.isSafeInteger(count)&&count>=2&&count<=(generic?owner.modeled_work.max_model_operations:2)&&cycles?.sources?.length===count&&cycles?.pairs?.length===count&&cycles?.effects?.length===count);
 const info=await lstat(connectionFile);assert(info.isFile()&&!info.isSymbolicLink()&&(info.mode&0o077)===0&&info.size<4096);
 const connection=JSON.parse(await readFile(connectionFile,'utf8')),role='geox_i1_isolated_reader_v1';
 assert.equal(connection.schema,'geox.manager.local-isolated-i1-connection.v1');assert.equal(connection.database,'geox_pv02_i1_test');assert.equal(connection.host,'127.0.0.1');assert(Number.isSafeInteger(connection.port)&&connection.port>1023&&connection.port<=65535);
 assert(typeof connection.secrets?.[role]==='string'&&/^[a-f0-9]{48}$/.test(connection.secrets[role]));
 const pool=new Pool({host:connection.host,port:connection.port,database:connection.database,user:role,password:connection.secrets[role],max:2,application_name:'GEOX-D25-READ_ONLY_ACCEPTANCE'});
 try{
  assert.equal((await verifyManagerLocalI1ReaderPoolV1(pool)).status,'READER_ROLE_VERIFIED');
  const {PostgresFieldTwinSnapshotRepositoryV1}=await import('../src/repositories/field_twin_read_model/postgres_field_twin_snapshot_repository_v1.ts');
  const {readCustomerNativeRuntimeSnapshotV1}=await import('../src/repositories/field_twin_read_model/postgres_customer_native_runtime_read_repository_v1.ts');
  const repo=new PostgresFieldTwinSnapshotRepositoryV1(pool),c=await pool.connect();
  try{
   await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   const q=async(sql,args)=>(await c.query(sql,args)).rows;
   const scope={...Object.fromEntries(pkeys.map(k=>[k,program.payload[k]])),program_fact_id:program.fact_id},exact=Object.keys(scope),w=owner.modeled_work,d=w.devices;
   const scope6={...Object.fromEntries(pkeys.slice(0,5).map(k=>[k,scope[k]])),zone_id:w.source.zone_id};
   const consentRows=await q(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1'
    AND record_json#>>'{payload,program_fact_id}'=$1 ORDER BY occurred_at,fact_id LIMIT 3`,[program.fact_id]);
   assert.equal(consentRows.length,2);const cons=consentRows.find(x=>x.record_json.payload.event==='CONSENT'),term=consentRows.find(x=>x.record_json.payload.event==='TERMINAL');
   assert(cons&&term);const consent=cons.record_json.payload.body.consent,terminal=term.record_json.payload.body;
   assert(same(consent.scope,scope,exact));assert.equal(consent.owner_ref,owner.approval_ref);assert.equal(consent.multi_cycle_approval_ref,w.multi_cycle_approval_ref);assert.equal(consent.max_model_operations,generic?w.max_model_operations:2);
   if(generic){assert.equal(consent.generic_model_approval_ref,w.generic_model_approval_ref);assert.deepEqual(consent.generic_model_allowed_kinds,['IRRIGATION']);assert.equal(consent.generic_model_max_cost,w.generic_model_max_cost);assert.equal(consent.generic_model_currency,w.generic_model_currency);assert.equal(consent.scenario_calendar,undefined);}assert.equal(consent.max_model_water_m3,w.max_model_water_m3);
   assert(consent.valid_until_ms-consent.created_at_ms>=2*3600000&&consent.valid_until_ms-consent.created_at_ms<=3*3600000);assert(consent.interval_ms>=5000);
   assert.equal(consent.test_only,true);assert.equal(consent.production_hold,true);assert.equal(consent.physical_execution,false);
   assert.equal(terminal.reason,'AUTHORITY_REVOKED');assert.equal(digest(consent),digest(terminal.consent));
   for(const row of [cons,term])assert.equal(row.record_json.payload.body_sha256,digest(row.record_json.payload.body));
   const rows=await q(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1'
    AND record_json#>>'{payload,program_fact_id}'=$1 AND record_json#>>'{payload,approval_ref}'=$2 AND record_json#>>'{payload,kind}' IN ('CLAIM','RECEIPT')
    ORDER BY occurred_at,fact_id LIMIT 65`,[program.fact_id,consent.approval_ref]);
   assert.equal(rows.length,2*count,'NO_UNMATCHED_OR_DUPLICATED_MODEL_CLAIM_OR_RECEIPT');
   for(const row of rows){const p=row.record_json.payload;assert.equal(p.body_sha256,digest(p.body));assert(same(p.body.scope,scope,exact));}
   const receipts=rows.filter(x=>x.record_json.payload.kind==='RECEIPT'),claims=rows.filter(x=>x.record_json.payload.kind==='CLAIM');
   assert.equal(receipts.length,count);assert.equal(claims.length,count);
   const seen=new Set(),result=[];let totalWater=0,totalDepth=0,totalCost=0;const dayDepth=new Map();
   for(let i=0;i<count;i++){
    const record=receipts[i],receipt=record.record_json.payload.body.event.receipt,proof=receipt.cycle_proof,choice=receipt.model_selection;
    assert(proof&&choice&&!seen.has(receipt.receipt_id));seen.add(receipt.receipt_id);
    const logical=cycles.sources[i].logical,sm=cycles.sources[i],pm=cycles.pairs[i],em=cycles.effects[i];
    assert.equal(proof.logical_time,logical);assert.equal(pm.logical,logical);if(i){if(generic)assert(Date.parse(logical)>Date.parse(result[i-1].logical_time));else assert.equal(Date.parse(logical)-Date.parse(result[0].logical_time),3600000);}
    assert.equal(receipt.program_fact_id,program.fact_id);assert(same(receipt.scope,scope));assert.equal(receipt.approval_ref,consent.approval_ref);assert.equal(receipt.grant_ref,d.work_approval_ref);
    assert.equal(receipt.test_only,true);assert.equal(receipt.production_hold,true);assert.equal(receipt.physical_execution,false);assert.equal(receipt.native_receipt,false);assert.equal(receipt.formal_eligible,false);assert.equal(receipt.actual_consumption,false);
    assert.equal(proof.source_event_ref,receipt.source_event_ref);assert.equal(proof.source_ref,sm.source);
    assert.equal(proof.previous_effect_receipt_id,i?result[i-1].receipt_id:null);assert.equal(em.receipt,receipt.receipt_id);
    const pair={state_record_ref:proof.state_record_ref,state_record_hash:proof.state_record_hash,forecast_record_ref:proof.forecast_record_ref,forecast_record_hash:proof.forecast_record_hash};
    assert.equal(digest(pair),digest(pm.native_pair));if(i){assert.notEqual(proof.source_event_ref,result[0].source_event_ref);assert.notEqual(pair.state_record_ref,result[0].pair.state_record_ref);assert.notEqual(pair.forecast_record_ref,result[0].pair.forecast_record_ref);}
    const claim=claims.find(x=>x.record_json.payload.body.event.receipt_id===receipt.receipt_id);assert(claim);
    const reservation=claim.record_json.payload.body.event.reservation;assert(reservation);assert.equal(digest(reservation.cycle_proof),digest(proof));assert.equal(digest(reservation.model_selection),digest(choice));
    if(generic){assert.equal(receipt.generic_model_approval_ref,consent.generic_model_approval_ref);assert.equal(reservation.generic_model_approval_ref,consent.generic_model_approval_ref);assert.deepEqual(reservation.generic_cost,{currency:receipt.cost.currency,modeled_total:receipt.cost.modeled_total,unit_price_per_m3:receipt.cost.unit_price_per_m3,price_ref:receipt.cost.price_ref});}
    assert.equal(reservation.source_event_ref,receipt.source_event_ref);assert(approximately(reservation.water_m3,receipt.cost.modeled_water_m3));
    // Existing native CAP07 verifier independently reads the two exact pairs
    // after terminal. New H2 may be an independent config-scoped assimilation,
    // not a claim of same-config numerical continuation.
    const snapshot=await repo.withReadOnlyRequestSnapshot(scope6,ctx=>readCustomerNativeRuntimeSnapshotV1(ctx,pm.runtime_chain_id,pair));
    assert.equal(snapshot.status,'TEST_ONLY_NOT_FOR_OPERATIONAL_USE');assert.equal(snapshot.state_record.logical_time,logical);assert.equal(snapshot.forecast_record.logical_time,logical);assert.equal(snapshot.state_record.object_hash,pair.state_record_hash);assert.equal(snapshot.forecast_record.object_hash,pair.forecast_record_hash);assert.equal(snapshot.forecast.points.length,72);
    const srcRows=await q('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=$1',[proof.source_ref]);assert.equal(srcRows.length,1);assert.equal(srcRows[0].source,'test-only/independent-source-admission/v1');
    const src=srcRows[0].record_json.payload,{content_sha256,...srcBody}=src;
    assert.equal(src.logical_time,logical);if(generic){assert.equal(src.generic_model_approval_ref,consent.generic_model_approval_ref);assert.equal(src.multi_cycle_approval_ref,undefined);assert(Number.isSafeInteger(src.cycle_ordinal)&&src.cycle_ordinal>=(i+1));if(i)assert(src.cycle_ordinal>result[i-1].source_ordinal);}else{assert.equal(src.cycle_ordinal,i+1);assert.equal(src.multi_cycle_approval_ref,consent.multi_cycle_approval_ref);}assert(same(src.scope,scope,exact));assert.equal(src.scope.zone_id,scope6.zone_id);assert.equal(content_sha256,semanticHashV1(srcBody));assert.equal(content_sha256,sm.source_hash);
    assert.equal(src.observation_receipt.observation_fact_id,receipt.source_event_ref);
    assert(millis(src.observation_receipt.actual_commit_ack_at)<millis(logical)&&millis(sm.actual_source_commit_ack)<millis(logical)&&millis(pm.actual_published_at)>=millis(logical));
    const obsBefore=await q('SELECT fact_id,occurred_at,record_json FROM public.facts WHERE fact_id=$1',[receipt.source_event_ref]);assert.equal(obsBefore.length,1);assert.equal(obsBefore[0].record_json.type,'device_observation_v1');
    if(!i)assert(src.previous_cycle==null);if(i){const prev=src.previous_cycle;assert(prev);assert.equal(prev.logical_time,result[i-1].logical_time);assert.equal(prev.source_fact_id,result[i-1].source_ref);assert.equal(prev.source_sha256,result[i-1].source_sha256);assert.equal(digest(prev.exact_pair),digest(result[i-1].pair));assert.equal(prev.effect.receipt_id,result[i-1].receipt_id);assert.equal(prev.effect.result_fact_id,result[i-1].effect.effect_fact_id);assert.equal(prev.effect.result_sha256,result[i-1].effect.result_sha256);assert.equal(prev.effect.receipt_fact_id,result[i-1].receipt_fact_id);assert.equal(prev.effect.observation_fact_id,result[i-1].effect.observation_fact_id);assert(millis(obsBefore[0].occurred_at)>result[i-1].effect.observed_at_ms);}
    const {cost,simulation}=receipt,m3=cost.modeled_water_m3,gross=simulation.approved_depth_mm;
    assert(positive(m3)&&positive(gross)&&approximately(m3,gross*program.payload.targets.planned_area_ha*10));assert(gross<=d.max_depth_mm+1e-7);
    assert.equal(cost.actual_cost,null);assert.equal(simulation.actual_metered_volume_l,null);assert.equal(simulation.status,'SIMULATED_MODEL_RESULT_TEST_ONLY');assert.equal(cost.currency,d.water_price_currency);assert.equal(cost.price_ref,d.price_ref);assert.equal(cost.unit_price_per_m3,d.water_price_per_m3);assert.equal(cost.modeled_total,Math.round(m3*cost.unit_price_per_m3*100)/100);
    assert.equal(choice.semantics,'BOUNDED_SINGLE_FACILITY_MODELED_OPERATION_NOT_PRESCRIPTION');assert.equal(choice.facility_ref,d.facility_ref);assert.equal(choice.efficiency_approval_ref,d.efficiency_approval_ref);assert.equal(choice.selected_gross_depth_mm,gross);assert.equal(choice.plan_daily_limit_mm,program.payload.constraints.max_irrigation_mm_per_day);
    assert(positive(choice.net_upper_bound_mm)&&positive(choice.gross_upper_bound_mm)&&gross<=choice.gross_upper_bound_mm+1e-7);
    assert.equal(choice.gross_upper_bound_mm,Math.round(choice.net_upper_bound_mm/d.efficiency*1000)/1000);
    assert.equal(choice.test_only,true);assert.equal(choice.production_hold,true);assert.equal(choice.physical_execution,false);assert.equal(choice.action_authority,false);
    for(const key of ['support_sha256','device_binding_sha256','source_science_sha256'])assert(sha(choice[key]));
    const pin=cycles.bounds.find(x=>x.logical_time===logical&&x.program_fact_id===program.fact_id&&x.bound.support_sha256===choice.support_sha256);assert(pin,'EXACT_CURRENT_HOUR_SINGLE_FACILITY_SUPPORT_REQUIRED');
    const b=pin.bound;assert.equal(b.approval_ref,choice.efficiency_approval_ref);assert.equal(b.facility_ref,choice.facility_ref);assert.equal(b.efficiency,d.efficiency);assert.equal(b.net_upper_bound_mm,choice.net_upper_bound_mm);assert.equal(b.gross_upper_bound_mm,choice.gross_upper_bound_mm);
    assert(millis(b.valid_until)>=millis(record.occurred_at));for(const k of ['support_ref','support_sha256','device_binding_ref','device_binding_sha256'])assert.equal(b[k],choice[k]);
    assert.equal(choice.support_ref,choice.device_binding_ref);
    const binding=await q('SELECT source,record_json FROM public.facts WHERE fact_id=$1',[choice.device_binding_ref]);assert.equal(binding.length,1);assert.equal(binding[0].source,'control');assert.equal(binding[0].record_json.type,'device_bound_to_field_v1');assert.equal(binding[0].record_json.entity.device_id,d.reservoir_id);assert.equal(binding[0].record_json.entity.field_id,scope.field_id);
    assert(cycles.resources.some(x=>x.logical_time===logical&&x.program_fact_id===program.fact_id&&x.rows.some(r=>r.candidate_id==='IRRIGATION_REVIEW'&&r.available_quantity>0)));
    totalWater+=m3;totalDepth+=gross;totalCost+=cost.modeled_total;
    const day=logical.slice(0,10);dayDepth.set(day,(dayDepth.get(day)??0)+gross);
    assert(totalWater<=consent.max_model_water_m3+1e-7&&(generic?dayDepth.get(day):totalDepth)<=program.payload.constraints.max_irrigation_mm_per_day+1e-7);
    if(generic){assert(totalCost<=consent.generic_model_max_cost+1e-7);assert.equal(cost.currency,consent.generic_model_currency);}
    const effects=await q(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='test-only/independent-source-effect/v1'
     AND record_json#>>'{payload,scope,program_fact_id}'=$1 AND record_json#>>'{payload,receipt_id}'=$2 ORDER BY occurred_at,fact_id LIMIT 3`,[program.fact_id,receipt.receipt_id]);
    assert.equal(effects.length,2);const ec=effects.find(x=>x.record_json.type==='simulated_environment_effect_claim_v1'),er=effects.find(x=>x.record_json.type==='simulated_environment_effect_result_v1');assert(ec&&er);
    const e=er.record_json.payload,ob=e.observation_receipt;assert(same(e.scope,scope,exact));assert.equal(e.receipt_fact_id,record.fact_id);assert.equal(e.receipt_sha256,semanticHashV1(receipt));assert.equal(e.test_only,true);assert.equal(e.physical_execution,false);
    assert(e.after_vwc_percent>e.before_vwc_percent&&e.after_vwc_percent<=w.source.saturation_fraction*100+1e-7);
    assert.equal(em.observation,ob.observation_fact_id);assert.notEqual(ob.observation_fact_id,receipt.source_event_ref);assert(millis(ob.observed_at)>=millis(record.occurred_at));
    const obs=await q('SELECT fact_id,occurred_at,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[[ob.raw_fact_id,ob.observation_fact_id]]);
    assert.equal(obs.length,2);const raw=obs.find(x=>x.fact_id===ob.raw_fact_id),norm=obs.find(x=>x.fact_id===ob.observation_fact_id);assert(raw&&norm);
    assert.equal(raw.record_json.type,'raw_telemetry_v1');assert.equal(norm.record_json.type,'device_observation_v1');const rp=raw.record_json.payload,np=norm.record_json.payload;
    assert(same(norm.record_json.entity,scope,pkeys.slice(0,4)));assert.equal(norm.record_json.entity.device_id,d.soil_probe_id);assert.equal(raw.record_json.entity.device_id,d.soil_probe_id);assert.equal(np.source_fact_id,raw.fact_id);assert.equal(np.metric,'soil_moisture');assert.equal(np.unit,'%VWC');assert.equal(rp.value,e.after_vwc_percent);assert.equal(np.value,rp.value);
    for(const p of [rp,np]){assert.equal(p.source_lane,'SIMULATED_DEV_ONLY');assert.equal(p.is_simulated,true);assert.equal(p.formal_eligible,false);assert.equal(p.evidence_level,'DEBUG');}
    const post=await q(`SELECT fact_id,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1'
     AND record_json#>>'{payload,program_fact_id}'=$1 AND record_json#>>'{payload,approval_ref}'=$2 AND record_json#>>'{payload,kind}'='CHECKPOINT'
     AND record_json#>>'{payload,body,event,checkpoint,source_event_ref}'=$3 AND record_json#>>'{payload,body,event,checkpoint,state}'<>'STOPPED'
     ORDER BY occurred_at DESC,fact_id DESC LIMIT 3`,[program.fact_id,consent.approval_ref,ob.observation_fact_id]);
    assert(post.length,'EACH_EFFECT_MUST_ENTER_SAME_PLAN_AUTONOMOUS_RECHECK');const next=post[0].record_json.payload.body.event.checkpoint;assert(same(next.scope,scope));assert.equal(next.program_fact_id,program.fact_id);assert(['WAIT','REVIEW_REQUIRED'].includes(next.state));assert(next.next_check_at_ms>next.checked_at_ms&&next.checked_at_ms>=millis(ob.observed_at));if(i)assert(next.revision>result[0].same_plan_followup.revision);
    const effectRes=cycles.reservoirEffects.find(x=>approximately(x.tank_volume_m3,d.initial_water_m3-totalWater)&&x.raw_timestamp_ms>=millis(record.occurred_at)&&x.raw_timestamp_ms<=millis(ob.observed_at));assert(effectRes,'EACH_RECEIPT_MUST_REDUCE_RETAINED_RESOURCE_ONCE');
    const tank=await q(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE record_json->>'type'='raw_telemetry_v1' AND record_json#>>'{entity,tenant_id}'=$1
     AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,metric}'='tank_volume' AND record_json#>>'{payload,ts_ms}'=$3 LIMIT 2`,[scope.tenant_id,d.reservoir_id,String(effectRes.raw_timestamp_ms)]);
    assert.equal(tank.length,1);const tp=tank[0].record_json.payload;assert.equal(tp.source_lane,'SIMULATED_DEV_ONLY');assert.equal(tp.is_simulated,true);assert.equal(tp.unit,'m3');assert(approximately(tp.value,d.initial_water_m3-totalWater));
    result.push({logical_time:logical,source_ordinal:src.cycle_ordinal,receipt_id:receipt.receipt_id,receipt_fact_id:record.fact_id,source_ref:proof.source_ref,source_sha256:content_sha256,source_event_ref:proof.source_event_ref,pair,runtime_chain_id:pm.runtime_chain_id,previous_native_state_ref:snapshot.previous_state_record_ref,source_config_hash:snapshot.state?.config_hash,
     modeled_water_m3:m3,modeled_gross_depth_mm:gross,modeled_cost:cost.modeled_total,model_selection:choice,
     effect:{effect_fact_id:er.fact_id,result_sha256:semanticHashV1(e),raw_fact_id:raw.fact_id,observation_fact_id:norm.fact_id,before_vwc_percent:e.before_vwc_percent,after_vwc_percent:e.after_vwc_percent,observed_at_ms:millis(ob.observed_at)},
     reservoir:{raw_fact_id:tank[0].fact_id,modeled_remaining_m3:tp.value,actual_quantity:null},same_plan_followup:{checkpoint_fact_id:post[0].fact_id,revision:next.revision,state:next.state,reason:next.reason,next_check_at_ms:next.next_check_at_ms,source_event_ref:next.source_event_ref}});
   }
   assert(approximately(observed.water_m3,totalWater));assert.equal(observed.estimated_cost,Math.round(totalCost*100)/100);assert.equal(observed.actual_cost,null);assert.equal(observed.native_receipt,false);if(status.model_receipt.operation_count!==undefined)assert.equal(status.model_receipt.operation_count,count);
   const latestTank=await q(`SELECT record_json FROM public.facts WHERE record_json->>'type'='raw_telemetry_v1' AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,metric}'='tank_volume' ORDER BY occurred_at DESC,fact_id DESC LIMIT 1`,[scope.tenant_id,d.reservoir_id]);
   assert.equal(latestTank.length,1);assert(approximately(latestTank[0].record_json.payload.value,d.initial_water_m3-totalWater));
   await c.query('COMMIT');return {reader_role:role,read_only:true,program_fact_id:program.fact_id,consent_count:1,terminal_count:1,claim_count:count,receipt_count:count,...(generic?{generic_model_cap:{max_operations:consent.max_model_operations,max_water_m3:consent.max_model_water_m3,max_cost:consent.generic_model_max_cost,currency:consent.generic_model_currency},actual_daily_model_depth_mm:Object.fromEntries(dayDepth),generic_cap_is_safety_limit:true}:{}),actual_closed_hours:result.map(x=>x.logical_time),modeled_water_m3:totalWater,modeled_cost:Math.round(totalCost*100)/100,actual_cost:null,cycles:result,test_only:true,production_hold:true,physical_execution:false};
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
 }finally{await pool.end();}
}
