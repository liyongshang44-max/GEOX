// Independent read-only original journal, exact raw source and feedback.
// The manager never receives reader/writer credentials through the browser.
import assert from 'node:assert/strict';
import {lstat,readFile} from 'node:fs/promises';
import {Pool} from 'pg';
import {validateSimulatedScenarioHistoryIntegrityV1} from '../src/services/manager_simulated_scenario_calendar_v1.ts';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {validatePreparedSimulatedMeasureIntegrityV1,validateObservedSimulatedMeasureReceiptIntegrityV1} from '../src/services/manager_simulated_measure_receipt_v1.ts';
import {verifyManagerLocalI1ReaderPoolV1} from '../../../scripts/product/e2e01/manager-local-i1-retained-basis.mjs';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'];
const same=(a,b,k)=>k.every(x=>typeof a?.[x]==='string'&&a[x]===b?.[x]);
const qReadPhenotype=async(c,program,hash)=>(await c.query("SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='test-only/independent-n-top-phenotype/v1' AND record_json->>'type'='simulated_n_top_phenotype_interval_v1' AND record_json#>>'{payload,scope,program_fact_id}'=$1 AND record_json#>>'{payload,proof_sha256}'=$2 LIMIT 2",[program,hash])).rows;
export async function readD26PreseasonEvidenceV1({connectionFile,owner,program,observed,status,observations,pairs,effects,verified,stockEffects,seasonReview}){
 const info=await lstat(connectionFile);assert(info.isFile()&&!info.isSymbolicLink()&&(info.mode&0o077)===0&&info.size<4096);
 const cfg=JSON.parse(await readFile(connectionFile,'utf8')),role='geox_i1_isolated_reader_v1';
 assert.equal(cfg.schema,'geox.manager.local-isolated-i1-connection.v1');assert.equal(cfg.database,'geox_pv02_i1_test');assert.equal(cfg.host,'127.0.0.1');assert(Number.isSafeInteger(cfg.port)&&cfg.port>1023&&cfg.port<=65535);
 assert(typeof cfg.secrets?.[role]==='string'&&/^[a-f0-9]{48}$/.test(cfg.secrets[role]));
 const pool=new Pool({host:cfg.host,port:cfg.port,database:cfg.database,user:role,password:cfg.secrets[role],max:1,application_name:'GEOX-D26-READ_ONLY_ACCEPTANCE'});
 try{
  assert.equal((await verifyManagerLocalI1ReaderPoolV1(pool)).status,'READER_ROLE_VERIFIED');
  const c=await pool.connect();try{
   await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const q=async(sql,args)=>(await c.query(sql,args)).rows;
   const readFact=async(id)=>{const rows=await q('SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=$1',[id]);assert.equal(rows.length,1);return rows[0];};
   const scope={...Object.fromEntries(keys.map(k=>[k,program.payload[k]])),program_fact_id:program.fact_id},exact=Object.keys(scope),w=owner.modeled_work,combined=w.purpose==='LIMITED_SIMULATED_SEASON_TEST_ONLY',referenceReview=combined&&!!w.nutrition&&!!w.harvest,modeledNTop=referenceReview&&!!w.n_top_work_approval_ref;
   const expectedWork=modeledNTop?3:2;
   if(referenceReview)assert(seasonReview&&typeof seasonReview.waterApplied==='boolean');else assert(seasonReview===undefined);
   const pr=await readFact(program.fact_id);assert.equal(pr.source,'manager/field-program/v1');assert(!pr.record_json.payload.manager_reported_sowing);
   const consents=await q("SELECT fact_id,record_json FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,program_fact_id}'=$1 ORDER BY occurred_at,fact_id LIMIT 3",[program.fact_id]);assert.equal(consents.length,2);
   const consent=consents.find(r=>r.record_json.payload.event==='CONSENT')?.record_json.payload.body.consent,terminal=consents.find(r=>r.record_json.payload.event==='TERMINAL')?.record_json.payload.body;assert(consent&&terminal);
   for(const r of consents)assert.equal(r.record_json.payload.body_sha256,digest(r.record_json.payload.body));
   assert(same(consent.scope,scope,exact));assert.equal(consent.owner_ref,owner.approval_ref);assert.equal(consent.preseason_work_approval_ref,w.preseason_work_approval_ref);assert.equal(consent.max_model_operations,combined?1:0);assert.equal(consent.max_model_water_m3,combined?w.max_model_water_m3:0);if(combined){assert.equal(consent.season_work_approval_ref,w.season_work_approval_ref);assert(consent.scenario_calendar);}assert.equal(consent.n_top_work_approval_ref,w.n_top_work_approval_ref);assert.equal(digest(consent.work_limits),digest(w.work_limits));assert.equal(terminal.reason,'AUTHORITY_REVOKED');assert.equal(digest(terminal.consent),digest(consent));
   const rows=await q("SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,program_fact_id}'=$1 AND record_json#>>'{payload,approval_ref}'=$2 ORDER BY occurred_at,fact_id",[program.fact_id,consent.approval_ref]);
   for(const r of rows){const v=r.record_json.payload;assert.equal(v.body_sha256,digest(v.body));assert(same(v.body.scope,scope,exact));}
   const work=rows.filter(r=>['WORK_CLAIM','WORK_RECEIPT'].includes(r.record_json.payload.kind));assert.equal(work.length,2*expectedWork);
   assert.equal(rows.filter(r=>['HARVEST_OBSERVATION'].includes(r.record_json.payload.kind)).length,0);
   if(!combined)assert.equal(rows.filter(r=>['CLAIM','RECEIPT','SCENARIO_DAY'].includes(r.record_json.payload.kind)).length,0);
   else assert.equal(rows.filter(r=>['CLAIM','RECEIPT'].includes(r.record_json.payload.kind)).length,referenceReview&&!seasonReview.waterApplied?0:2,'NO_UNRESOLVED_OR_DUPLICATED_WATER_CLAIM');
   const claims=work.filter(r=>r.record_json.payload.kind==='WORK_CLAIM'),receipts=work.filter(r=>r.record_json.payload.kind==='WORK_RECEIPT');assert.equal(claims.length,expectedWork);assert.equal(receipts.length,expectedWork);
   const cps=rows.filter(r=>r.record_json.payload.kind==='CHECKPOINT').map(r=>r.record_json.payload.body.event.checkpoint);
   const rs=receipts.map(r=>r.record_json.payload.body.event.receipt);assert.deepEqual(rs.map(r=>r.prepared.kind),['BASE_FERTILIZATION','SOWING',...(modeledNTop?['TOP_DRESSING_SIMULATION']:[])]);
   const warm=observations.find(r=>r.value_c===12),cold=observations.find(r=>r.value_c===9);assert(warm&&cold);
   for(const o of observations){const raw=await readFact(o.raw_fact_id),obs=await readFact(o.observation_fact_id);assert.equal(raw.record_json.type,'raw_telemetry_v1');assert.equal(obs.record_json.type,'device_observation_v1');assert.equal(raw.record_json.entity.device_id,w.devices.soil_probe_id);assert(same(obs.record_json.entity,scope,keys.slice(0,4)));assert.equal(obs.record_json.payload.source_fact_id,raw.fact_id);assert.equal(raw.record_json.payload.value,o.value_c);assert.equal(obs.record_json.payload.value,o.value_c);assert.equal(obs.record_json.payload.metric,'soil_temperature');assert.equal(obs.record_json.payload.is_simulated,true);}
   assert(cps.some(cp=>cp.checked_at_ms<Date.parse(warm.actual_observed_at)&&cp.plan_review?.lines.some(l=>l.candidate_id==='SOWING_REFERENCE'&&l.status==='AWAIT_SCIENCE_WINDOW')),'COLD_SOWING_WAIT_MUST_BE_DURABLE');
   for(const pair of pairs){const f=await readFact(pair.source_ref),p=f.record_json.payload;assert.equal(f.source,'test-only/independent-seedbed-source/v1');assert.equal(p.source_sha256,pair.source_sha256);assert(same(p.scope,scope,exact));const {source_sha256,...body}=p;assert.equal(source_sha256,digest(body));}
   const result=[];
   for(const [i,r] of rs.entries()){
    const p=r.prepared,lim=w.work_limits.find(l=>l.candidate_id===p.candidate_id),seed=p.kind==='SOWING',device=seed?w.devices.seed_drill_id:w.devices.fertilizer_applicator_id,spec=seed?w.devices.seed:w.devices.fertilizer;
    assert(validatePreparedSimulatedMeasureIntegrityV1(p));assert(validateObservedSimulatedMeasureReceiptIntegrityV1(r));assert(claims.some(c=>digest(c.record_json.payload.body.event.prepared)===digest(r.prepared)));
    const v=p;
    assert(same(v.scope,scope,keys));assert.equal(v.program_fact_id,program.fact_id);assert.equal(v.approval_ref,consent.approval_ref);assert.equal(v.device_id,device);
    assert(lim&&r.simulated_observed_quantity<=lim.max_quantity&&r.modeled_cost<=lim.max_cost);assert.equal(r.currency,lim.currency);assert(r.simulated_observed_at_ms>=Date.parse(warm.actual_observed_at));
    const browser=observed.find(x=>x.candidate_id===v.candidate_id);assert(browser&&browser.quantity===r.simulated_observed_quantity&&browser.modeled_cost===r.modeled_cost);
    const tokenQty=await Promise.all(r.simulated_receipt_refs.map(async ref=>{const [id,sha]=ref.split(':');const f=await readFact(id),raw=f.record_json.payload;assert.equal(f.record_json.type,'raw_telemetry_v1');assert.equal(f.record_json.entity.device_id,device);assert.equal(raw.ts_ms,r.simulated_observed_at_ms);assert.equal(digest([raw.value,raw.unit,raw.ts_ms]),sha);return raw;}));
    assert(tokenQty.some(x=>x.metric==='receipt_token'&&x.value===r.input_sha256));assert(tokenQty.some(x=>x.metric==='receipt_quantity'&&x.value===r.simulated_observed_quantity));
    if(modeledNTop&&p.kind==='TOP_DRESSING_SIMULATION'){
     const q=p.engineering_qualification;assert(q&&q.model_qualification==='MODEL_N_TOP_WINDOW'&&q.real_method_qualification===false&&q.action_authority===false&&q.test_only===true&&q.production_hold===true&&q.physical_execution===false);
     assert.equal(p.candidate_id,'TEST_ONLY_N_TOP_WORK');assert.equal(p.scientific_timing_established,false);assert.equal(q.model_work_approval_ref,w.n_top_work_approval_ref);assert.equal(q.source_ref,w.n_top_modeled_work.engineering_source_ref);assert.equal(q.source_pdf_sha256,w.n_top_modeled_work.source_pdf_sha256);
     assert.equal(q.quantity,r.simulated_observed_quantity);assert(p.prepared_at_ms>=q.window.start_ms&&r.simulated_observed_at_ms<=q.window.end_ms);
     assert(p.proposed_window.end_ms<=q.window.end_ms);assert(r.simulated_observed_quantity<=w.devices.n_top_application.throughput_kg_h*w.devices.n_top_application.duration_ms/3600000);
     const proofRows=await qReadPhenotype(c,program.fact_id,q.phenotype_proof_sha256);
     assert.equal(proofRows.length,1);const proofRow=proofRows[0],ph=proofRow.record_json.payload,{proof_sha256,...body}=ph;
     assert.equal(proof_sha256,q.phenotype_proof_sha256);assert.equal(digest(body),proof_sha256);assert(same(ph.scope,scope,exact));assert.equal(ph.calendar_sha256,q.calendar_sha256);assert.equal(ph.modeled_day,q.modeled_day);assert.equal(ph.source_event_ref,q.source_event_ref);
     assert.equal(ph.source_approval_ref,w.source.calendar.n_top.approval_ref);assert.equal(ph.stage_device_id,w.source.calendar.n_top.devices.stage);assert.equal(ph.source_lane,'SIMULATED_DEV_ONLY');assert.equal(ph.formal_eligible,false);assert.equal(ph.physical_execution,false);assert.equal(ph.action_authority,false);
     assert.equal(new Date(proofRow.occurred_at).getTime(),ph.actual_retained_at_ms);assert(ph.actual_observed_at_ms<=ph.actual_retained_at_ms&&ph.actual_retained_at_ms<=p.prepared_at_ms&&r.simulated_observed_at_ms<ph.next_change_not_before_ms&&r.simulated_observed_at_ms<ph.valid_until_ms);
     assert(Array.isArray(ph.raw_refs)&&ph.raw_refs.length===5);for(const ref of ph.raw_refs){const [id,sha]=ref.split(':');const f=await readFact(id),raw=f.record_json.payload;assert.equal(digest([raw.value,raw.unit,raw.ts_ms]),sha);assert.equal(raw.ts_ms,ph.actual_observed_at_ms);assert.equal(f.record_json.entity.device_id,ph.stage_device_id);assert.equal(raw.source_lane,'SIMULATED_DEV_ONLY');assert.equal(raw.is_simulated,true);assert.equal(raw.formal_eligible,false);}
     assert(ph.raw_fact_ids.includes(ph.primary_raw_fact_id));const stage=await readFact(ph.primary_raw_fact_id);assert.equal(stage.record_json.payload.metric,'leaf_collar_count');assert.equal(stage.record_json.payload.value,ph.leaf_collar_count);
     const application=w.devices.n_top_application;
     const appRows=await c.query("SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='device_simulator_v1' AND record_json->>'type'='raw_telemetry_v1' AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,metric}' IN ('application_throughput','application_duration') AND occurred_at <= $3 ORDER BY occurred_at DESC,fact_id DESC",[scope.tenant_id,device,new Date(p.prepared_at_ms).toISOString()]);
     const aThrough=appRows.rows.find(f=>f.record_json.payload.metric==='application_throughput'),aDuration=appRows.rows.find(f=>f.record_json.payload.metric==='application_duration');
     assert(aThrough&&aDuration);assert.equal(aThrough.record_json.payload.value,application.throughput_kg_h);assert.equal(aThrough.record_json.payload.unit,'kg/h');assert.equal(aDuration.record_json.payload.value,application.duration_ms);assert.equal(aDuration.record_json.payload.unit,'ms');assert.equal(aDuration.record_json.payload.ts_ms,aThrough.record_json.payload.ts_ms);
     assert(aThrough.record_json.payload.ts_ms<=p.prepared_at_ms&&aThrough.record_json.payload.ts_ms>=p.prepared_at_ms-w.devices.fertilizer.max_age_ms);
     assert([aThrough,aDuration].every(f=>f.record_json.payload.is_simulated===true&&f.record_json.payload.formal_eligible===false&&f.record_json.payload.source_lane==='SIMULATED_DEV_ONLY'));

     const h=seasonReview.nTopEffects.find(x=>x.receipt_id===r.receipt_id);assert(h&&h.actual_quantity===null&&h.physical_execution===false&&h.program_fact_id===program.fact_id);
     const follow=await readFact(h.followup_ref);assert.equal(follow.record_json.type,'device_observation_v1');assert.equal(follow.record_json.entity.device_id,device);assert.equal(follow.record_json.payload.value,r.simulated_observed_quantity);
     const stock=stockEffects.find(x=>x.receipt_id===r.receipt_id);assert(stock);const stockFact=await readFact(stock.raw_stock_fact_id);
     const expected=w.devices.fertilizer.initial_stock-rs[0].simulated_observed_quantity+w.devices.n_top_replenishment.delivery_kg-r.simulated_observed_quantity;
     assert.equal(stockFact.record_json.entity.device_id,device);assert.equal(stockFact.record_json.payload.metric,'stock_quantity');assert.equal(stockFact.record_json.payload.unit,'kg');assert(Math.abs(stock.remaining_stock-expected)<1e-6);assert.equal(stockFact.record_json.payload.value,stock.remaining_stock);
     assert(cps.some(cp=>cp.source_event_ref===h.followup_ref&&cp.next_check_at_ms>cp.checked_at_ms),'MODELED_N_TOP_POSTWORK_SOURCE_RECHECK_REQUIRED');
     result.push({receipt_id:r.receipt_id,kind:v.kind,quantity:r.simulated_observed_quantity,quantity_unit:r.quantity_unit,modeled_cost:r.modeled_cost,actual_cost:null,actual_quantity:null,stock_fact_id:stockFact.fact_id,remaining_stock:stock.remaining_stock,normalized_receipt_ref:h.followup_ref,model_qualification:q.model_qualification,real_method_qualification:false,contract_sha256:q.contract_sha256,review_sha256:q.review_sha256,phenotype_proof_sha256:q.phenotype_proof_sha256,phenotype_source_fact_id:proofRow.fact_id,application_throughput_fact_id:aThrough.fact_id,application_duration_fact_id:aDuration.fact_id});
     continue;
    }
    const m=effects[i],h=verified[i];assert.equal(m.receipt_id,r.receipt_id);assert.equal(h.receipt_id,r.receipt_id);assert.equal(h.followup_ref,m.normalized_receipt_ref);
    const ef=await readFact(m.source_ref),e=ef.record_json.payload;assert.equal(ef.source,'test-only/independent-seedbed-effect/v1');assert.equal(e.receipt_id,r.receipt_id);assert.equal(e.receipt_sha256,digest(r));assert.equal(e.journal_fact_id,receipts[i].fact_id);assert.equal(e.field_transition,m.field_transition);assert.equal(e.origin_observation_ref,warm.observation_fact_id);assert(same(e.scope,scope,exact));
    const follow=await readFact(m.normalized_receipt_ref);assert.equal(follow.record_json.type,'device_observation_v1');assert.equal(follow.record_json.entity.device_id,device);assert.equal(follow.record_json.payload.value,r.simulated_observed_quantity);assert.equal(digest(follow.record_json),e.normalized_receipt_sha256);
    const stock=stockEffects.find(x=>x.receipt_id===r.receipt_id);assert(stock);const stockFact=await readFact(stock.raw_stock_fact_id);assert.equal(stockFact.record_json.entity.device_id,device);assert.equal(stockFact.record_json.payload.metric,'stock_quantity');assert.equal(stockFact.record_json.payload.unit,seed?'seed':'kg');assert(Math.abs(stock.remaining_stock-(spec.initial_stock-r.simulated_observed_quantity))<1e-6);assert.equal(stockFact.record_json.payload.value,stock.remaining_stock);
    assert(cps.some(cp=>cp.source_event_ref===m.normalized_receipt_ref&&cp.next_check_at_ms>cp.checked_at_ms),'POSTWORK_SOURCE_RECHECK_REQUIRED');
    result.push({receipt_id:r.receipt_id,kind:v.kind,quantity:r.simulated_observed_quantity,quantity_unit:r.quantity_unit,modeled_cost:r.modeled_cost,actual_cost:null,actual_quantity:null,stock_fact_id:stockFact.fact_id,remaining_stock:stock.remaining_stock,effect_fact_id:ef.fact_id,normalized_receipt_ref:m.normalized_receipt_ref,field_transition:m.field_transition});
   }
   assert(status.next_check_at_ms>status.checked_at_ms);
   let season=null;
   if(combined){
    const e=rows.filter(r=>r.record_json.payload.kind==='SCENARIO_DAY').map(r=>r.record_json.payload.body.event).sort((a,b)=>a.ordinal-b.ordinal),admissions=e.map(x=>x.admission);
    const thermal=rows.filter(r=>r.record_json.payload.kind==='SCENARIO_THERMAL').map(r=>r.record_json.payload.body.event.result);
    const cal=consent.scenario_calendar,calendar_sha256=digest(cal),h={calendar_sha256,admissions,history_sha256:digest([calendar_sha256,admissions])};
    assert(validateSimulatedScenarioHistoryIntegrityV1(cal,h));
    const sow=admissions.filter(x=>x.kind==='SOWING_RECEIPT');assert.equal(sow.length,1);assert.equal(sow[0].sowing_receipt_id,rs[1].receipt_id);assert.equal(sow[0].actual_sowing_day,null);
    const weather=admissions.filter(x=>x.device_id===w.devices.weather_station_id&&x.primary_metric==='daily_min_temp_f');
    assert.equal(weather.length,w.source.calendar.daily_extrema.length);
    for(let i=0;i<weather.length;i++){
     const a=weather[i],d=w.source.calendar.daily_extrema[i];assert(a.wall_observed_at_ms>=rs[1].simulated_observed_at_ms);assert(a.modeled_day>sow[0].modeled_day);
     const raw=await Promise.all(a.raw_refs.map(async ref=>{const [id,sha]=ref.split(':');const r=await readFact(id),p=r.record_json.payload;assert.equal(digest([p.value,p.unit,p.ts_ms]),sha);assert.equal(p.ts_ms,a.wall_observed_at_ms);assert.equal(r.record_json.entity.device_id,w.devices.weather_station_id);return p;}));
     assert(raw.some(p=>p.metric==='daily_min_temp_f'&&p.value===d.min_temp_f)&&raw.some(p=>p.metric==='daily_max_temp_f'&&p.value===d.max_temp_f));
    }
    const model=thermal.at(-1);assert(model&&model.actual_sowing_established===false&&model.observed_phenology===false);
    assert(model.calendar.logical_as_of.slice(0,10)===weather.at(-1).modeled_day);
    const water=rows.find(r=>r.record_json.payload.kind==='RECEIPT')?.record_json.payload.body.event.receipt??null;
    if(!referenceReview||seasonReview.waterApplied){
     assert.equal(water?.sowing_transition_proof?.sowing_receipt_id,rs[1].receipt_id);assert.equal(water.sowing_transition_proof.sowing_effect_ref,effects[1].source_ref);
     assert.equal(water.sowing_transition_proof.sowing_effect_sha256,(await readFact(effects[1].source_ref)).record_json.payload.source_sha256);
     assert.equal(water.cycle_proof?.previous_effect_receipt_id,null);assert(water.cycle_proof?.logical_time);
     if(referenceReview){
      const schedule=w.source.calendar.wall_schedule,waterH=Date.parse(water.cycle_proof.logical_time);
      assert(waterH>=weather[schedule.pause_after_day_offset-1].wall_observed_at_ms);
      assert(weather[schedule.pause_after_day_offset].wall_observed_at_ms>=schedule.resume_at_ms&&schedule.resume_at_ms>waterH);
     }else assert(Date.parse(water.cycle_proof.logical_time)>=weather.at(-1).wall_observed_at_ms);
    }else assert.equal(water,null);
    season={calendar_sha256,history_sha256:h.history_sha256,modeled_sowing_day:sow[0].modeled_day,actual_sowing_day:null,complete_temperature_days:weather.length,modeled_thermal:model,water_sowing_transition_proof:water?.sowing_transition_proof??null,actual_water_hour:water?.cycle_proof.logical_time??null};
    if(referenceReview){
     const schedule=w.source.calendar.wall_schedule,n=w.source.calendar.n_top,hv=w.source.calendar.harvest,dayAt=o=>new Date(Date.parse(sow[0].modeled_day)+o*86400000).toISOString().slice(0,10);
     assert(weather[schedule.pause_after_day_offset-1].wall_observed_at_ms<schedule.resume_at_ms&&weather[schedule.pause_after_day_offset].wall_observed_at_ms>=schedule.resume_at_ms);
     const expected=[{day:dayAt(n.modeled_day_offset),devices:Object.values(n.devices)},...hv.observations.map(x=>({day:dayAt(x.modeled_day_offset),devices:Object.values(hv.devices)}))];
     const rawResult=[];
     for(const group of expected)for(const device of group.devices){
      const actual=admissions.filter(a=>a.modeled_day===group.day&&a.device_id===device&&a.kind==='OBSERVATION');assert(actual.length>=1);
      for(const a of actual){
       const marker=seasonReview.rawMarkers.find(m=>m.device_id===device&&m.modeled_day===group.day&&Date.parse(m.actual_wall_observed_at)===a.wall_observed_at_ms);assert(marker&&marker.actual_field_date===false);
       const raw=await Promise.all(a.raw_refs.map(async ref=>{const [id,sha]=ref.split(':');const f=await readFact(id),p=f.record_json.payload;assert.equal(f.record_json.entity.device_id,device);assert.equal(p.ts_ms,a.wall_observed_at_ms);assert.equal(digest([p.value,p.unit,p.ts_ms]),sha);assert.equal(p.is_simulated,true);assert.equal(p.formal_eligible,false);return {fact_id:f.fact_id,metric:p.metric,value:p.value,unit:p.unit};}));
       assert(marker.raw_fact_ids.every(id=>raw.some(x=>x.fact_id===id)));rawResult.push({device_id:device,modeled_day:group.day,wall_observed_at_ms:a.wall_observed_at_ms,source_event_ref:a.source_event_ref,raw});
      }
     }
     const nday=dayAt(n.modeled_day_offset),reviews=rows.filter(r=>['SCENARIO_N_TOP_REVIEW','SCENARIO_REVIEW_HOLD','SCENARIO_HARVEST_REVIEW'].includes(r.record_json.payload.kind)).map(r=>({fact_id:r.fact_id,at:new Date(r.occurred_at).getTime(),event:r.record_json.payload.body.event}));
     const short=reviews.find(r=>r.event.kind==='SCENARIO_REVIEW_HOLD'&&r.event.result.review==='N_TOP'&&r.event.result.reason==='N_TOP_RESOURCE_SHORTFALL'&&r.event.result.modeled_day===nday);
     const usedReview=modeledNTop?rs[2].prepared.engineering_qualification.review_sha256:seasonReview.progress.topdressing_review_reference?.review_sha256;
     const ref=reviews.find(r=>r.event.kind==='SCENARIO_N_TOP_REVIEW'&&r.event.result.modeled_day===nday&&r.event.result.review_sha256===usedReview&&(!short||r.at>=short.at));assert(short&&ref);
     assert.equal(ref.event.result.status,'CONDITIONAL_REVIEW_SLOT');assert.equal(ref.event.result.action_authority,false);assert.equal(ref.event.result.application_schedule_established,false);
     assert.equal(ref.event.result.review_sha256,usedReview);
     const deliveries=admissions.filter(a=>a.device_id===w.devices.fertilizer_applicator_id&&a.primary_metric==='stock_delivery_quantity');assert.equal(deliveries.length,1,'INDEPENDENT_MODELED_DELIVERY_EXACTLY_ONCE');
     const d=deliveries[0],delivery=w.devices.n_top_replenishment,deliveryFact=await readFact(d.primary_raw_fact_id);assert.equal(d.modeled_day,nday);assert.equal(deliveryFact.record_json.payload.value,delivery.delivery_kg);assert.equal(deliveryFact.record_json.payload.unit,'kg');
     assert(d.wall_observed_at_ms>=Math.min(...admissions.filter(a=>a.modeled_day===nday).map(a=>a.wall_observed_at_ms))+delivery.delay_ms);
     const retainedDelivery=seasonReview.stockMarkers.find(m=>m.event==='D28_N_TOP_INDEPENDENT_DELIVERY_RETAINED'&&m.raw_quantity_fact_id===deliveryFact.fact_id);assert(retainedDelivery&&retainedDelivery.actual_quantity===null);
     const retainedStock=seasonReview.stockMarkers.find(m=>m.event==='D28_N_TOP_STOCK_AFTER_DELIVERY'&&m.delivery_source_ref===delivery.source_ref&&Math.abs(m.remaining_stock_kg-(w.devices.fertilizer.initial_stock-rs[0].simulated_observed_quantity+delivery.delivery_kg))<1e-6);assert(retainedStock&&retainedStock.actual_quantity===null);
     const stockFact=await readFact(retainedStock.raw_stock_fact_id),stock=stockFact.record_json.payload;assert.equal(stock.metric,'stock_quantity');assert.equal(stock.unit,'kg');assert(Math.abs(stock.value-(w.devices.fertilizer.initial_stock-rs[0].simulated_observed_quantity+delivery.delivery_kg))<1e-6);
     assert(short.at<=new Date(stockFact.occurred_at).getTime()&&ref.at>=new Date(stockFact.occurred_at).getTime());
     assert.equal(reviews.filter(r=>r.event.kind==='SCENARIO_HARVEST_REVIEW').length,0,'UNKNOWN_SOURCE_RIGHTS_CANNOT_PRODUCE_POSITIVE_TECHNICAL_REFERENCE');
     const harvestHolds=reviews.filter(r=>r.event.kind==='SCENARIO_REVIEW_HOLD'&&r.event.result.review==='HARVEST');
     const held=harvestHolds.find(r=>r.event.result.reason==='HARVEST_SOURCE_ORIGINAL_OR_RIGHTS_NOT_ESTABLISHED'&&r.event.result.modeled_day===dayAt(hv.observations.at(-1).modeled_day_offset));
     assert(held&&held.event.result.harvest_decision&&!held.event.result.action_authority);const hd=held.event.result.harvest_decision;
     assert.equal(hd.status,'HOLD');assert.equal(hd.technical_review_sha256,null);assert.equal(hd.scientific_qualification,'NOT_ESTABLISHED');assert.equal(hd.harvest_schedule_established,false);assert.equal(hd.modeled_harvest_effect_established,false);assert.equal(hd.modeled_harvest_mass_kg,null);assert.equal(hd.actual_harvest_mass_kg,null);
     assert(held.event.result.next_check_at_ms>held.event.result.checked_at_ms);
     assert.equal(model.stage.resolved_biological_stage,'R6_OR_LATER_MODEL_ESTIMATE');assert.equal(w.harvest.world.source_original_ref,null);assert.equal(w.harvest.world.rights_evidence_ref,null);
     season.reviews={raw_roles:rawResult,independent_delivery:{fact_id:deliveryFact.fact_id,stock_fact_id:stockFact.fact_id,modeled_delivery_kg:delivery.delivery_kg,actual_quantity:null},nutrient_shortfall:{fact_id:short.fact_id,result:short.event.result},nutrient_reference:{fact_id:ref.fact_id,result:ref.event.result},harvest_hold:{fact_id:held.fact_id,result:held.event.result},harvest_schedule_established:false,modeled_harvest_mass_kg:null,actual_harvest_mass_kg:null};
    }
   }
   await c.query('COMMIT');return {consent_count:1,work_claim_count:expectedWork,work_receipt_count:expectedWork,cold_wait:true,source_observations:observations,modeled_results:result,...(season?{season}:{}),terminal_reason:terminal.reason,test_only:true,physical_execution:false,actual_business_complete:false};
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }finally{await pool.end();}
}
