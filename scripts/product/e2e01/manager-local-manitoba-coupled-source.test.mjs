import test from 'node:test';import assert from 'node:assert/strict';import {setTimeout as delay} from 'node:timers/promises';import {createHash} from 'node:crypto';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {validManitobaCoupledSowingSourceV1,createManitobaCoupledSowingSourceV1} from './manager-local-manitoba-coupled-source.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false};
const id=x=>'TEST_ONLY-'+x,geom=digest('geom'),bound=digest('boundary'),calendar=digest('calendar');
function setup(){const now=Date.now(),start=now+250,end=now+10000,until=now+12000,scope=Object.fromEntries(['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'].map(x=>[x,id(x)])),regional={workspace_approval_ref:id('owner'),approval_ref:id('regional'),region_approval_ref:id('region'),lot_approval_ref:id('lot'),temperature_approval_ref:id('forecast'),calendar_approval_ref:id('calendar'),valid_until_ms:until,world:{geometry_sha256:geom,calendar:{modeled_day:'2027-05-10'},forecast:{start_at_ms:start,end_at_ms:end}}},consent={owner_ref:id('owner'),generic_sowing_approval_ref:id('sow-work'),generic_spring_band_n_approval_ref:id('n-work'),generic_joint_side_band_p_approval_ref:id('joint-work'),generic_capability_set_approval_ref:id('caps'),valid_until_ms:until};
const label={product_label:'isolated P lot',n_mass_pct:0,p2o5_mass_pct:40,k2o_mass_pct:0,s_mass_pct:0},bytes=Buffer.from(JSON.stringify({schema:'geox.independent-modeled-fertilizer-lot-original.v1',lot_code:'MODEL-LOT',label,test_only:true,actual_certification:false})),syncCore={pair_operation_ref:id('pair'),seed_device_id:id('seed-device'),p_device_id:id('p-device'),seed_original_sha256:digest('seed-model'),p_original_sha256:digest('p-model'),seed_depth_cm:4.445,row_spacing_cm:75,minimum_joint_run_ms:100,execution_verification_reserve_ms:100,execution_verification_reserve_semantics:'INDEPENDENT_MODEL_RUN_VERIFICATION_OVERHEAD_NOT_RESERVATION'},syncBytes=Buffer.from(JSON.stringify({schema:'geox.independent-modeled-synchronized-seed-p-support.v1',...syncCore,semantics:'INDEPENDENT_MODEL_SYNCHRONIZED_SEED_P_SUPPORT_NOT_ACTUAL',test_only:true,actual_certification:false}));
const permission=prefix=>({approval_ref:id(prefix+'-approval'),source_ref:id(prefix+'-source'),approved_at_ms:now,available_at_ms:start,valid_until_ms:until});
const admission={schema:'geox.local-owner-manitoba-coupled-sowing-model-sources.v1',status:'ACTIVE',workspace_approval_ref:consent.owner_ref,regional_source_approval_ref:regional.approval_ref,nutrient_approval_ref:id('nutrient'),model_work_approval_ref:consent.generic_joint_side_band_p_approval_ref,approval_ref:id('joint-source-admission'),valid_until_ms:until,...flags,current_field:{...permission('field'),temperature_approval_ref:id('current-temperature'),issue_approval_ref:id('issues'),region:'CA-MB',geometry_sha256:geom,modeled_day:regional.world.calendar.modeled_day,window:{start_ms:start,end_ms:end},temperature_depth_cm:10.16,observations:[{available_at_ms:start,value_c:12},{available_at_ms:start+350,value_c:13}],seed_depth_cm:4.445,seedbed_fine:true,trafficable:true,moist_seed_zone:true,no_frost_risk:true,no_rain_access_risk:true,known_issues:[]},p_lot:{...permission('p-lot'),lot_code:'MODEL-LOT',label,original_sha256:sha(bytes)},synchronized_model:{...permission('sync'),...syncCore,seed_path_approval_ref:id('path'),original_sha256:sha(syncBytes),window:{start_ms:start,end_ms:end}}};
let current=true,readP=bytes,retainAttempts=0,consumerReads=0;const records=new Map();
const retain=async(_tx,kind,extra,body)=>{retainAttempts++;const fact_id=kind+'-'+digest(extra),b={...body,kind,fact_id,actual_retained_at:new Date().toISOString()};const row={...b,content_sha256:digest(b)};if(records.has(fact_id))return records.get(fact_id);records.set(fact_id,row);return row;};
const readRecord=async(_tx,k)=>{consumerReads++;return records.get(k)??null;};
const adapter=createManitobaCoupledSowingSourceV1({readAdmission:()=>admission,readRetainedPOriginal:()=>readP,readRetainedSynchronizationOriginal:()=>syncBytes,regional,consent,scope,current:()=>current,retain,readRecord});
const program={geometry:{boundary_sha256:bound}},regionalEntry={site:{boundary_sha256:bound},calendar:{content_sha256:calendar}},prior={plan:{scope,program_fact_id:scope.program_fact_id,lines:[{candidate_id:'SOWING_REFERENCE',science_window_ref:'prior-condition',proposed_window:{start_ms:start,end_ms:end}}]},condition:{fact_id:'prior-condition',content_sha256:digest('prior'),modeled_day:regional.world.calendar.modeled_day},site:{boundary_sha256:bound,model_calendar_sha256:calendar},seed_quality:{}};
return {admission,regional,consent,scope,start,end,adapter,program,regionalEntry,prior,records,retainAttempts:()=>retainAttempts,consumerReads:()=>consumerReads,revoke(){current=false;},tamper(){readP=Buffer.from('changed');}};
}
test('independent current pair may not be future, backfilled, or granted by modified owner/source',async()=>{
 const t=setup();assert(validManitobaCoupledSowingSourceV1(t.admission,t.regional,t.consent));assert.equal(t.adapter.hasDueObservation(),false);assert.equal(await t.adapter.refresh(null,t.program,t.regionalEntry),null);
 const bad=structuredClone(t.admission);bad.current_field.observations[0].available_at_ms=t.start-1;assert.equal(validManitobaCoupledSowingSourceV1(bad,t.regional,t.consent),false);
 await delay(Math.max(0,t.start+10-Date.now()));assert.equal(t.adapter.hasDueObservation(),true);const first=await t.adapter.refresh(null,t.program,t.regionalEntry);assert.equal(first.index,0);assert(first.raw.observed_at_ms>=t.start);t.adapter.install(first);assert.equal(t.adapter.hasDueObservation(),false);assert.equal(t.adapter.latestObservationRef(),null);
 await delay(Math.max(0,t.start+360-Date.now()));assert.equal(t.adapter.hasDueObservation(),true);const second=await t.adapter.refresh(null,t.program,t.regionalEntry);assert.equal(second.index,1);t.adapter.install(second);
 const before=t.retainAttempts();for(let i=0;i<20;i++){assert.equal(t.adapter.hasDueObservation(),false);assert.equal(await t.adapter.refresh(null,t.program,t.regionalEntry),null);}
 assert.equal(t.retainAttempts()-before,0,'NO_REPEATED_PERSISTED_SUPPORT_LOOKUPS_FOR_ALREADY_INSTALLED_EVENT');
 const readBefore=t.consumerReads();const current=await t.adapter.read(null,t.prior);assert(t.consumerReads()>readBefore,'consumer must independently reread retained sources after idle producer');assert(current);assert.equal(current.condition.evidence_kind,'CURRENT_OBSERVED_TEST_ONLY');assert.equal(current.condition.previous_soil_temperature_c,12);assert.equal(current.condition.soil_temperature_c,13);assert.equal(current.condition.actual_retained_at,current.decision_cutoff);assert.equal(current.condition.prior_condition_fact_id,t.prior.condition.fact_id);assert(current.assertCurrent());assert.equal(current.condition.current_material_issue_support.known_issues.length,0);assert(t.records.size>=8);
 const rawKey=second.raw.fact_id,savedRaw=t.records.get(rawKey);
 t.records.set(rawKey,{...savedRaw,value_c:99});assert.equal(await t.adapter.read(null,t.prior),null);t.records.set(rawKey,savedRaw);assert(await t.adapter.read(null,t.prior));
 const expiry=t.admission.current_field.valid_until_ms;t.admission.current_field.valid_until_ms=Date.now()-1;
 assert.equal(t.adapter.hasDueObservation(),false);assert.equal(current.assertCurrent(),false);assert.equal(await t.adapter.read(null,t.prior),null);
 t.admission.current_field.valid_until_ms=expiry;assert(await t.adapter.read(null,t.prior));
 t.tamper();assert.equal(t.adapter.hasDueObservation(),false);assert.equal(current.assertCurrent(),false);assert.equal(await t.adapter.read(null,t.prior),null);t.revoke();assert.equal(t.adapter.hasDueObservation(),false);assert.equal(current.assertCurrent(),false);assert.equal(t.adapter.latestObservationRef(),null);
 const missed=setup();await delay(Math.max(0,missed.start+360-Date.now()));assert.equal(missed.adapter.hasDueObservation(),false);assert.equal(await missed.adapter.refresh(null,missed.program,missed.regionalEntry),null);assert.equal(missed.adapter.latestObservationRef(),null);
});

test('next P refresh retries only an interrupted N ledger settlement with its original current proof',async()=>{
 const {createManagerLocalManitobaCoupledHostV1:create}=await import('./manager-local-manitoba-coupled-host.mjs');
 const scope=Object.fromEntries(['tenant_id','project_id','group_id','field_id','season_id','program_id'].map(k=>[k,id(k)]));
 const program_fact_id=id('program-fact'),full={...scope,program_fact_id},consent={scope:full,approval_ref:id('consent'),valid_until_ms:Date.now()+30000};
 const plan={semantic_sha256:digest('plan'),source_science_sha256:digest('science'),lines:[{candidate_id:'SOWING_REFERENCE',status:'CONDITIONAL_SCHEDULE_REFERENCE',science_window_ref:id('forecast')}]};
 const cp={scope,revision:1,approval_ref:consent.approval_ref,plan_review:plan};
 const receipt={receipt_id:id('receipt'),prepared:{candidate_id:'N_BASE_REFERENCE',plan_semantic_sha256:plan.semantic_sha256}};
 const effect={fact_id:id('effect'),occurred_at:new Date().toISOString(),record_json:{type:'modeled_spring_band_n_effect_v1',payload:{receipt_sha256:digest(receipt)}}};
 let live=true,valid=true,pending=false,receipts=[receipt],calls=0;
 const pool={query:async sql=>({rows:sql.includes('CHECKPOINT')?[{record_json:{payload:{body:{event:{checkpoint:cp}}}}}]:[effect]})};
 const host=create({pool,consent,current:()=>live,serviceCurrent:async()=>live,readAdmission:()=>null});
 host.bindJournal({readWorkReceiptState:async()=>({work_receipts:receipts,work_pending:pending}),readRetainedCheckpoint:async()=>cp});
 host.setAssets({band:{fieldWork:{readModeledSpringBandNEffectCurrent:async()=>valid}}});
 host.setSource({readCurrentCoupledSources:async()=>null,async retainVerifiedNSettlement(x){
  assert.deepEqual(x.receipt,receipt);assert(await x.assertPriorCurrent(x.prior));assert(await x.assertReceiptAndEffectCurrent(x.receipt,x.effect));
  calls++;return calls>1?{fact_id:id('successor')}:null;
 }});
 await host.captureOriginalWorkScience(scope,program_fact_id,null,null,{program:{fact_id:program_fact_id,payload:scope},plan,source_input_sha256:plan.source_science_sha256,aggregate:{results:{nitrogen:{},sowing:{sowing_readiness:'CONDITIONAL_WINDOW_AVAILABLE'}}},sowing:{site:{},seed_quality:{},conditions:[{fact_id:id('forecast')}]}});
 assert.equal(await host.settleN(receipt),false);assert.equal(calls,1);
 live=false;await host.refreshP();live=true;
 valid=false;await host.refreshP();valid=true;
 pending=true;await host.refreshP();pending=false;
 receipts=[{...receipt,receipt_id:'foreign'}];await host.refreshP();receipts=[receipt];
 assert.equal(calls,1);
 await Promise.all([host.refreshP(),host.refreshP()]);assert.equal(calls,2);
 await host.refreshP();assert.equal(calls,2);
});

test('cold coupled host reopens original retained N science and retries only the exact completed ledger',{skip:!process.env.GEOX_TEST_SOWING_PGLITE_MODULE},async t=>{
 const {PGlite}=await import(process.env.GEOX_TEST_SOWING_PGLITE_MODULE),db=new PGlite();t.after(()=>db.close());
 await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL)");
 const pool={query:(a,b)=>db.query(a,b)},writerPool={query:(a,b)=>db.query(a,b)};
 const scope=Object.fromEntries(['tenant_id','project_id','group_id','field_id','season_id','program_id'].map(k=>[k,id(k)])),program_fact_id=id('program-fact'),full={...scope,program_fact_id},consent={scope:full,approval_ref:id('consent'),valid_until_ms:Date.now()+30000};
 const plan={scope,program_fact_id,semantic_sha256:digest('plan'),source_science_sha256:digest('science'),lines:[{candidate_id:'SOWING_REFERENCE',status:'CONDITIONAL_SCHEDULE_REFERENCE',science_window_ref:id('forecast')},{candidate_id:'N_BASE_REFERENCE',status:'CONDITIONAL_SCHEDULE_REFERENCE',modeled_spring_band_n:{content_sha256:digest('qual')}}]};
 const cp={scope,revision:1,approval_ref:consent.approval_ref,plan_review:plan};
 const cpRow={payload:{program_fact_id,kind:'CHECKPOINT',body:{event:{checkpoint:cp}}}};
 await db.query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',[id('cp'),'fop/autonomous/product-model/test-only/v1',JSON.stringify(cpRow)]);
 const {createManagerLocalManitobaCoupledHostV1:create}=await import('./manager-local-manitoba-coupled-host.mjs');
 const program={fact_id:program_fact_id,payload:scope},aggregateBody={results:{nitrogen:{},sowing:{sowing_readiness:'CONDITIONAL_WINDOW_AVAILABLE'}},candidates:[]},aggregate={...aggregateBody,result_sha256:digest(aggregateBody)};
 const prior={program,plan,source_input_sha256:plan.source_science_sha256,aggregate,nitrogen:{credits:{},fertilizer:{}},sowing:{site:{},seed_quality:{},conditions:[{fact_id:id('forecast')}]},evidence:{seasonal_ref:{fact_id:id('seed-intake'),original_sha256:digest('seed-photo')},not_needed_for_recovery:'do not persist'}};
 let live=true,valid=true,pending=false,receipts=[],calls=0,settled=false,coupledReady=true;
 let retainedCheckpoint=cp;
 const journal={readWorkReceiptState:async()=>({work_receipts:receipts,work_pending:pending}),readRetainedCheckpoint:async(revision,sha)=>revision===retainedCheckpoint.revision&&sha===digest(retainedCheckpoint)?retainedCheckpoint:null};
 function make(c=consent){const host=create({pool,writerPool,consent:c,current:()=>live,serviceCurrent:async()=>live,readAdmission:()=>null});host.bindJournal(journal);host.setAssets({band:{fieldWork:{readModeledSpringBandNEffectCurrent:async()=>valid}}});host.setSource({readCurrentCoupledSources:async()=>coupledReady?({nutrition:{settled_n:settled?{receipt:receipts[0]}:null}}):null,async retainVerifiedNSettlement(x){assert.deepEqual(x.receipt,receipts[0]);assert(await x.assertPriorCurrent(x.prior));assert(await x.assertReceiptAndEffectCurrent(x.receipt,x.effect));assert.equal(x.prior.source_input_sha256,plan.source_science_sha256);calls++;settled=true;return {fact_id:id('successor')};}});return host;}
 const original=make();await original.captureOriginalWorkScience(scope,program_fact_id,null,null,prior);
 const receipt={receipt_id:id('receipt'),prepared:{candidate_id:'N_BASE_REFERENCE',program_fact_id,science_sha256:plan.source_science_sha256,plan_semantic_sha256:plan.semantic_sha256,prepared_at_ms:Date.now()+10}};
 receipts=[receipt];
 const effect={type:'modeled_spring_band_n_effect_v1',payload:{scope:full,receipt_id:receipt.receipt_id,receipt_sha256:digest(receipt)}};
 await db.query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',[id('effect'),'test-only/independent-modeled-spring-band-n-effect/v1',JSON.stringify(effect)]);
 coupledReady=false;const cold=make();assert.equal(await cold.verifyRetainedNRecovery(receipt),true);assert.deepEqual((await cold.readPrior(pool,program,receipt)).evidence?.seasonal_ref,prior.evidence.seasonal_ref,'current coupled sowing consumer needs the exact original saved seed intake after restart');assert.equal(calls,0,'pre-scheduler restoration check must not write a ledger or dispatch');await cold.refreshP();assert.equal(calls,1,'cold host must restore original N ledger before the first current coupled observation, without redispatch');
 coupledReady=true;await cold.refreshP();assert.equal(calls,1);
 const rows=(await db.query("SELECT fact_id,record_json FROM public.facts WHERE source='test-only/independent-modeled-coupled-prior/v1'")).rows;assert.equal(rows.length,1);assert.deepEqual(rows[0].record_json.payload.prior.evidence,{seasonal_ref:prior.evidence.seasonal_ref});
 settled=false;valid=false;assert.equal(await make().verifyRetainedNRecovery(receipt),false);await make().refreshP();valid=true;
 pending=true;assert.equal(await make().verifyRetainedNRecovery(receipt),false);await make().refreshP();pending=false;
 live=false;await make().refreshP();live=true;
 retainedCheckpoint={...cp,plan_review:{...plan,source_science_sha256:digest('foreign')}};await make().refreshP();retainedCheckpoint=cp;
 await make({...consent,approval_ref:id('foreign-consent')}).refreshP();
 const tampered=structuredClone(rows[0].record_json);tampered.payload.prior.source_input_sha256=digest('tampered');
 await db.query('UPDATE public.facts SET record_json=$2::jsonb WHERE fact_id=$1',[rows[0].fact_id,JSON.stringify(tampered)]);await make().refreshP();await cold.refreshP();
 assert.equal(calls,1,'no reconciliation on unknown, revoked, changed or tampered original evidence');
 await db.query('UPDATE public.facts SET record_json=$2::jsonb WHERE fact_id=$1',[rows[0].fact_id,JSON.stringify(rows[0].record_json)]);
 await make().refreshP();assert.equal(calls,2,'same original retained proof may restore a lost in-memory ledger pointer');
});

test('cold seed lot read uses only the exact retained intake plus newly current coupled observation',{skip:!process.env.GEOX_TEST_SOWING_PGLITE_MODULE},async t=>{
 const {PGlite}=await import(process.env.GEOX_TEST_SOWING_PGLITE_MODULE),db=new PGlite();t.after(()=>db.close());
 await db.exec('CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL)');
 const {readManagerLocalRegionalSourceRecordsV1:read,selectRetainedRegionalSeedLotSupportV1:select}=await import('./manager-local-manitoba-sowing-reference.mjs');
 const scope=Object.fromEntries(['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'].map(k=>[k,id(k)])),admissionHash=digest('original admission'),lot={lot_code:id('lot'),original_sha256:digest('label')},approval_ref=id('lot-approval'),fact_id=id('lot-support'),actual_retained_at=new Date().toISOString();
 const body={kind:'SEED_LOT_SUPPORT',fact_id,scope,admission_sha256:admissionHash,approval_ref,lot,semantics:'INDEPENDENT_CURRENT_MODELED_SEED_LOT_QUALITY_NOT_REAL_CERTIFICATION',actual_retained_at};const saved={...body,content_sha256:digest(body)};
 await db.query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[fact_id,actual_retained_at,'test-only/independent-regional-sowing-reference/v1',JSON.stringify({type:'simulated_regional_sowing_source_fact_v1',payload:saved})]);
 const readBack=()=>read(db,scope,admissionHash,[fact_id]);const currentSaved=(await readBack()).get(fact_id);assert.deepEqual(currentSaved,saved);
 let live=true;const seedIntake={fact_id:id('original-seed-intake'),original_sha256:lot.original_sha256},coupled={prior:{evidence:{seasonal_ref:seedIntake}},seed_quality:{source_ref:fact_id,seed_label_sha256:lot.original_sha256,lot_code:lot.lot_code,source_approval_ref:approval_ref},assertCurrent:()=>live};
 const input={saved:currentSaved,entry:null,observationCurrent:false,coupled,seedIntake,lot,approval_ref,now:Date.now()};assert.deepEqual(select(input),saved,'cold process needs no in-memory forecast entry');
 assert.deepEqual(select({...input,entry:{lot:saved},observationCurrent:true,coupled:null}),saved,'original live forecast retained');
 assert.equal(select({...input,coupled:null}),null);assert.equal(select({...input,seedIntake:{...seedIntake,fact_id:id('replacement-intake')}}),null);assert.equal(select({...input,coupled:{...coupled,seed_quality:{...coupled.seed_quality,source_ref:id('foreign-support')}}}),null);assert.equal(select({...input,saved:{...saved,approval_ref:id('wrong')}}),null);assert.equal(select({...input,now:Date.parse(actual_retained_at)-1}),null);
 live=false;assert.equal(select(input),null);live=true;assert.equal(await read(db,{...scope,field_id:id('wrong-field')},admissionHash,[fact_id]),null);assert.equal(await read(db,scope,digest('wrong-admission'),[fact_id]),null);
 const changed={...saved,lot:{...lot,lot_code:'changed'}};await db.query('UPDATE facts SET record_json=$2::jsonb WHERE fact_id=$1',[fact_id,JSON.stringify({type:'simulated_regional_sowing_source_fact_v1',payload:changed})]);assert.equal(await readBack(),null,'tampered actual retained bytes cannot restore stock');assert.equal((await db.query('SELECT count(*)::int n FROM facts')).rows[0].n,1);
});
