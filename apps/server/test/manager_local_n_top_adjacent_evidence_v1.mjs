// Independent original PostgreSQL reader for localized NL N_TOP diagnosis.
// Does not provide any scheduler input, write, or grant; whole-season
// acceptance deliberately continues to use its unchanged full reader.
import assert from 'node:assert/strict';
import {lstat,readFile} from 'node:fs/promises';
import {Pool} from 'pg';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {validateSimulatedScenarioHistoryIntegrityV1} from '../src/services/manager_simulated_scenario_calendar_v1.ts';
import {validatePreparedSimulatedMeasureIntegrityV1,validateObservedSimulatedMeasureReceiptIntegrityV1} from '../src/services/manager_simulated_measure_receipt_v1.ts';
import {verifyManagerLocalI1ReaderPoolV1} from '../../../scripts/product/e2e01/manager-local-i1-retained-basis.mjs';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'];
const same=(a,b,ks=keys)=>ks.every(k=>typeof a?.[k]==='string'&&a[k]===b?.[k]);
const approx=(a,b)=>assert(Math.abs(a-b)<1e-6);
export async function readD30NTopAdjacentEvidenceV1({connectionFile,owner,program,verified,effects,top,stock,final,expectedTerminalReason="AUTHORITY_REVOKED"}){
 const st=await lstat(connectionFile);assert(st.isFile()&&!st.isSymbolicLink()&&(st.mode&0o077)===0&&st.size<4096);
 const cfg=JSON.parse(await readFile(connectionFile,'utf8')),role='geox_i1_isolated_reader_v1';
 assert.equal(cfg.schema,'geox.manager.local-isolated-i1-connection.v1');assert.equal(cfg.database,'geox_pv02_i1_test');assert.equal(cfg.host,'127.0.0.1');assert.equal(cfg.port,55480);
 assert(typeof cfg.secrets?.[role]==='string'&&/^[a-f0-9]{48}$/.test(cfg.secrets[role]));
 const pool=new Pool({host:cfg.host,port:cfg.port,database:cfg.database,user:role,password:cfg.secrets[role],max:1,application_name:'GEOX-D30-N_TOP-ADJACENCY-READ_ONLY'});
 try{
  assert.equal((await verifyManagerLocalI1ReaderPoolV1(pool)).status,'READER_ROLE_VERIFIED');
  const tx=await pool.connect();try{
   await tx.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   const q=async(sql,args)=>(await tx.query(sql,args)).rows;
   const readFact=async id=>{const r=await q('SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=$1',[id]);assert.equal(r.length,1);return r[0];};
   const scope={...Object.fromEntries(keys.slice(0,6).map(k=>[k,program.payload[k]])),program_fact_id:program.fact_id},w=owner.modeled_work,n=w.source.calendar.n_top;
   assert(w.n_top_work_approval_ref&&w.purpose==='LIMITED_SIMULATED_SEASON_TEST_ONLY'&&w.nutrition.world.site.region==='NL');
   const p=await readFact(program.fact_id);assert.equal(p.source,'manager/field-program/v1');assert(same({...p.record_json.payload,program_fact_id:p.fact_id},scope));assert(!p.record_json.payload.manager_reported_sowing);
   const consents=await q("SELECT fact_id,record_json FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,program_fact_id}'=$1 ORDER BY occurred_at,fact_id LIMIT 3",[program.fact_id]);
   const signed=consents.filter(r=>r.record_json.payload.event==='CONSENT'),terminal=consents.filter(r=>r.record_json.payload.event==='TERMINAL');
   assert.equal(signed.length,1);assert.equal(terminal.length,final?1:0);assert.equal(consents.length,signed.length+terminal.length);
   for(const r of consents)assert.equal(r.record_json.payload.body_sha256,digest(r.record_json.payload.body));
   const consent=signed[0].record_json.payload.body.consent;assert(same(consent.scope,scope));assert.equal(consent.owner_ref,owner.approval_ref);assert.equal(consent.n_top_work_approval_ref,w.n_top_work_approval_ref);
   assert.equal(consent.preseason_work_approval_ref,w.preseason_work_approval_ref);assert.equal(consent.season_work_approval_ref,w.season_work_approval_ref);assert.equal(digest(consent.work_limits),digest(w.work_limits));
   if(final){assert.equal(terminal[0].record_json.payload.body.reason,expectedTerminalReason);assert.equal(digest(terminal[0].record_json.payload.body.consent),digest(consent));}
   const rows=await q("SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,program_fact_id}'=$1 AND record_json#>>'{payload,approval_ref}'=$2 ORDER BY occurred_at,fact_id",[program.fact_id,consent.approval_ref]);
   for(const r of rows){const v=r.record_json.payload;assert.equal(v.body_sha256,digest(v.body));assert(same(v.body.scope,scope));}
   const list=k=>rows.filter(r=>r.record_json.payload.kind===k),event=r=>r.record_json.payload.body.event;
   const claims=list('WORK_CLAIM'),receipts=list('WORK_RECEIPT'),cps=list('CHECKPOINT').map(x=>event(x).checkpoint);assert.equal(claims.length,3);assert.equal(receipts.length,3);
   for(const k of ['CLAIM','RECEIPT','HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION'])assert.equal(list(k).length,0,'UNEXPECTED_ADJACENCY_'+k);
   const rs=receipts.map(r=>event(r).receipt);assert.deepEqual(rs.map(r=>r.prepared.kind),['BASE_FERTILIZATION','SOWING','TOP_DRESSING_SIMULATION']);
   const [base,sow,r]=rs;assert.equal(r.prepared.candidate_id,'TEST_ONLY_N_TOP_WORK');const qual=r.prepared.engineering_qualification;
   assert(qual&&qual.model_qualification==='MODEL_N_TOP_WINDOW'&&qual.real_method_qualification===false&&qual.action_authority===false&&qual.test_only===true&&qual.production_hold===true&&qual.physical_execution===false);
   assert.equal(qual.model_work_approval_ref,w.n_top_work_approval_ref);assert.equal(qual.source_pdf_sha256,w.n_top_modeled_work.source_pdf_sha256);assert.equal(qual.quantity,r.simulated_observed_quantity);
   assert(r.prepared.prepared_at_ms>=qual.window.start_ms&&r.simulated_observed_at_ms<=qual.window.end_ms&&r.prepared.proposed_window.end_ms<=qual.window.end_ms);
   assert(r.simulated_observed_quantity<=w.devices.n_top_application.throughput_kg_h*w.devices.n_top_application.duration_ms/3600000);
   assert(base.simulated_observed_at_ms<sow.simulated_observed_at_ms&&sow.simulated_observed_at_ms<r.simulated_observed_at_ms);
   for(const v of rs){
    assert(validatePreparedSimulatedMeasureIntegrityV1(v.prepared));assert(validateObservedSimulatedMeasureReceiptIntegrityV1(v));
    assert(same({...v.prepared.scope,program_fact_id:v.prepared.program_fact_id},scope));
    assert.equal(v.prepared.approval_ref,consent.approval_ref);assert.equal(claims.filter(c=>digest(event(c).prepared)===digest(v.prepared)).length,1);
    assert.equal(v.prepared.actual_quantity,null);assert.equal(v.actual_consumption,false);assert.equal(v.actual_cost,null);assert.equal(v.physical_execution,false);
    const raw=await Promise.all(v.simulated_receipt_refs.map(async ref=>{const [id,h]=ref.split(':');const f=await readFact(id),raw=f.record_json.payload;assert.equal(digest([raw.value,raw.unit,raw.ts_ms]),h);assert.equal(f.record_json.entity.device_id,v.prepared.device_id);return raw;}));
    assert(raw.some(x=>x.metric==='receipt_token'&&x.value===v.input_sha256));assert(raw.some(x=>x.metric==='receipt_quantity'&&x.value===v.simulated_observed_quantity));
   }
   assert.equal(verified.length,2);assert.equal(effects.length,2);assert.equal(top.length,1);
   for(const [i,v] of [base,sow].entries()){
    const m=effects[i],h=verified[i];assert.equal(m.receipt_id,v.receipt_id);assert.equal(h.receipt_id,v.receipt_id);assert.equal(m.normalized_receipt_ref,h.followup_ref);
    const e=await readFact(m.source_ref),body=e.record_json.payload;assert.equal(e.source,'test-only/independent-seedbed-effect/v1');assert.equal(body.receipt_sha256,digest(v));assert.equal(body.journal_fact_id,receipts[i].fact_id);assert(same(body.scope,scope));assert.equal(body.field_transition,i===0?'UNCHANGED_PRE_SOWING':'NOT_SOWN_TO_SIMULATED_SOWING_OBSERVED');
   }
   const h=top[0];assert.equal(h.receipt_id,r.receipt_id);assert.equal(h.actual_quantity,null);
   const follow=await readFact(h.followup_ref);assert.equal(follow.record_json.type,'device_observation_v1');assert.equal(follow.record_json.entity.device_id,r.prepared.device_id);assert.equal(follow.record_json.payload.value,r.simulated_observed_quantity);
   const post=cps.find(cp=>cp.source_event_ref===h.followup_ref&&cp.checked_at_ms>=r.simulated_observed_at_ms&&cp.next_check_at_ms>cp.checked_at_ms);
   if(!post&&!final){await tx.query('ROLLBACK');return null;}assert(post,'N_TOP_DURABLE_EFFECT_RECHECK_REQUIRED');
   const admissions=list('SCENARIO_DAY').map(event).sort((a,b)=>a.ordinal-b.ordinal).map(x=>x.admission),calendar=consent.scenario_calendar,calendarHash=digest(calendar),history={calendar_sha256:calendarHash,admissions,history_sha256:digest([calendarHash,admissions])};
   assert(validateSimulatedScenarioHistoryIntegrityV1(calendar,history));
   const sowEvent=admissions.filter(a=>a.kind==='SOWING_RECEIPT');assert.equal(sowEvent.length,1);assert.equal(sowEvent[0].sowing_receipt_id,sow.receipt_id);assert.equal(sowEvent[0].actual_sowing_day,null);
   const day=new Date(Date.parse(sowEvent[0].modeled_day)+n.modeled_day_offset*86400000).toISOString().slice(0,10);assert.equal(qual.modeled_day,day);assert.equal(qual.calendar_sha256,calendarHash);
   const weather=admissions.filter(a=>a.device_id===w.devices.weather_station_id&&a.primary_metric==='daily_min_temp_f'&&a.modeled_day<=day);
   assert(weather.length===n.modeled_day_offset);assert(weather.every(a=>a.wall_observed_at_ms>=sow.simulated_observed_at_ms));
   const thermal=list('SCENARIO_THERMAL').map(event).map(e=>e.result).find(v=>v.calendar.logical_as_of.slice(0,10)===day);
   assert(thermal&&thermal.actual_sowing_established===false&&thermal.observed_phenology===false);
   const forDay=admissions.filter(a=>a.kind==='OBSERVATION'&&a.modeled_day===day);
   for(const device of Object.values(n.devices)){
    const source=forDay.filter(a=>a.device_id===device);assert(source.length>=1);
    for(const a of source)for(const ref of a.raw_refs){
     const [id,hash]=ref.split(':'),f=await readFact(id),raw=f.record_json.payload;assert.equal(digest([raw.value,raw.unit,raw.ts_ms]),hash);assert.equal(raw.ts_ms,a.wall_observed_at_ms);assert.equal(f.record_json.entity.device_id,device);assert.equal(raw.is_simulated,true);assert.equal(raw.formal_eligible,false);
    }
   }
   const phs=await q("SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='test-only/independent-n-top-phenotype/v1' AND record_json#>>'{payload,scope,program_fact_id}'=$1 AND record_json#>>'{payload,proof_sha256}'=$2 LIMIT 2",[program.fact_id,qual.phenotype_proof_sha256]);assert.equal(phs.length,1);
   const ph=phs[0].record_json.payload,{proof_sha256,...body}=ph;assert.equal(digest(body),proof_sha256);assert(same(ph.scope,scope));assert.equal(ph.modeled_day,day);assert.equal(ph.calendar_sha256,calendarHash);assert.equal(ph.source_event_ref,qual.source_event_ref);assert.equal(ph.source_approval_ref,n.approval_ref);assert.equal(ph.source_lane,'SIMULATED_DEV_ONLY');assert.equal(ph.formal_eligible,false);assert.equal(ph.physical_execution,false);assert.equal(ph.action_authority,false);
   assert.equal(new Date(phs[0].occurred_at).getTime(),ph.actual_retained_at_ms);assert(ph.actual_observed_at_ms<=ph.actual_retained_at_ms&&ph.actual_retained_at_ms<=r.prepared.prepared_at_ms&&r.simulated_observed_at_ms<ph.next_change_not_before_ms&&r.simulated_observed_at_ms<ph.valid_until_ms);
   const short=list('SCENARIO_REVIEW_HOLD').find(x=>{const v=event(x).result;return v.review==='N_TOP'&&v.reason==='N_TOP_RESOURCE_SHORTFALL'&&v.modeled_day===day;});
   const review=list('SCENARIO_N_TOP_REVIEW').find(x=>{const v=event(x).result;return v.modeled_day===day&&v.review_sha256===qual.review_sha256;});
   assert(short&&review);assert.equal(event(review).result.status,'CONDITIONAL_REVIEW_SLOT');assert.equal(event(review).result.action_authority,false);assert.equal(event(review).result.application_schedule_established,false);
   const deliveries=forDay.filter(a=>a.device_id===w.devices.fertilizer_applicator_id&&a.primary_metric==='stock_delivery_quantity');assert.equal(deliveries.length,1);
   const delivery=await readFact(deliveries[0].primary_raw_fact_id);assert.equal(delivery.record_json.payload.value,w.devices.n_top_replenishment.delivery_kg);
   const afterDelivery=stock.find(m=>m.event==='D28_N_TOP_STOCK_AFTER_DELIVERY'&&m.delivery_source_ref===w.devices.n_top_replenishment.source_ref),afterTop=stock.find(m=>m.event==='D30_N_TOP_RESOURCE_EFFECT_RETAINED'&&m.receipt_id===r.receipt_id);assert(afterDelivery&&afterTop);
   const stockD=await readFact(afterDelivery.raw_stock_fact_id),stockT=await readFact(afterTop.raw_stock_fact_id),balance=w.devices.fertilizer.initial_stock-base.simulated_observed_quantity+w.devices.n_top_replenishment.delivery_kg;
   approx(stockD.record_json.payload.value,balance);approx(stockT.record_json.payload.value,balance-r.simulated_observed_quantity);approx(stockT.record_json.payload.value,afterTop.remaining_stock);
   assert(new Date(short.occurred_at).getTime()<=new Date(stockD.occurred_at).getTime()&&new Date(stockD.occurred_at).getTime()<=new Date(review.occurred_at).getTime()&&new Date(review.occurred_at).getTime()<=r.prepared.prepared_at_ms);
   await tx.query('COMMIT');
   return {consent_count:signed.length,terminal_count:terminal.length,work_claim_count:claims.length,work_receipt_count:receipts.length,program_fact_id:program.fact_id,base_quantity:base.simulated_observed_quantity,sowing_quantity:sow.simulated_observed_quantity,sowing_receipt_id:sow.receipt_id,modeled_sowing_day:sowEvent[0].modeled_day,actual_sowing_day:null,modeled_n_top_day:day,complete_temperature_days:weather.length,thermal_stage:thermal.stage.resolved_biological_stage,top_quantity:r.simulated_observed_quantity,top_receipt_id:r.receipt_id,top_qual_sha256:qual.contract_sha256,phenotype_proof_sha256:ph.proof_sha256,shortfall_fact_id:short.fact_id,review_fact_id:review.fact_id,delivery_fact_id:delivery.fact_id,stock_after_delivery:balance,stock_after_top:stockT.record_json.payload.value,postwork_checkpoint_revision:post.revision,terminal_reason:terminal[0]?.record_json.payload.body.reason??null,actual_business_complete:false,physical_execution:false,real_n_top_method_qualification:false};
  }catch(e){await tx.query('ROLLBACK');throw e;}finally{tx.release();}
 }finally{await pool.end();}
}
