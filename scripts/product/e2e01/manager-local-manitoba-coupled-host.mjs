// Narrow composition of the already independently admitted native seed and P
// resource adapters with the original current Manitoba science/Plan. Nothing
// here chooses a rate or opens a phase. Missing original custody is HOLD.
import {isDeepStrictEqual as eq} from 'node:util';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {validModeledSowingSourceProofV1,validJointPInPlanV1} from '../../../apps/server/src/services/manager_simulated_measure_receipt_v1.ts';
import {projectManagerCurrentModeledSowingReferenceV1} from '../../../apps/server/src/domain/agronomy/manager-current-modeled-sowing-reference-v1.mjs';
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false},safe={...flags,formal_eligible:false};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'];
const seal=b=>({...b,content_sha256:digest(b)}),same=(a,b,k=keys)=>k.every(v=>typeof a?.[v]==='string'&&a[v]===b?.[v]),ms=x=>Number.isSafeInteger(x)&&x>0,at=x=>new Date(x).getTime();
const cpSource='fop/autonomous/product-model/test-only/v1';
const effectSource='test-only/independent-modeled-spring-band-n-effect/v1';
const priorSource='test-only/independent-modeled-coupled-prior/v1',priorType='modeled_coupled_original_plan_science_v1';
// The pure coupled evaluator requires exactly one current seed and P row.
// Do not re-read expensive independently retained sources for an impossible
// partial resource snapshot. Recheck all existing authority and source
// conditions once both original resource rows are actually available.
export function hasCurrentCoupledResourceRowsV1(resources){
 const rows=resources?.rows;
 if(!Array.isArray(rows))return false;
 const seed=rows.filter(r=>r?.candidate_id==='SOWING_REFERENCE'),p=rows.filter(r=>r?.candidate_id==='P_BASE_REFERENCE');
 return seed.length===1&&p.length===1&&seed[0].quantity_unit==='SEEDS'&&p[0].quantity_unit==='KG_PRODUCT';
}
export async function readExactCoupledRetainedPinsV1(pool,pins){
 const ids=pins.map(p=>p.fact_id);if(new Set(ids).size!==ids.length)return false;
 const rows=(await pool.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows;
 if(rows.length!==pins.length)return false;
 return pins.every(p=>{const matches=rows.filter(r=>r.fact_id===p.fact_id);return matches.length===1&&eq({...matches[0],occurred_at:new Date(matches[0].occurred_at).toISOString()},p);});
}
export function createManagerLocalManitobaCoupledHostV1({pool,writerPool,installation,consent:c,current,serviceCurrent,readAdmission,resourceIdentity}){
 const full=c.scope,scope=Object.fromEntries(keys.slice(0,6).map(k=>[k,full[k]])),program_fact_id=full.program_fact_id;
 let source,seedAsset,band,pAsset,journal,priorPin,pPins,issuedRelease,issuedProof,lastReleaseHold;
 const observed=new Map();
 const live=()=>!!journal&&current()&&Date.now()<c.valid_until_ms;
 const devices=()=>readAdmission()?.sowing_devices;
 const readFact=async(db,id)=>{const rows=(await db.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[id])).rows;return rows.length===1?{...rows[0],occurred_at:new Date(rows[0].occurred_at).toISOString()}:null;};
 const releaseHold=(reason,{category,window,budget}={})=>{
  const now=Date.now(),key=reason+':'+(category??'');
  if(lastReleaseHold!==key){lastReleaseHold=key;console.log('LOCAL_COUPLED_SOWING_RELEASE_HOLD',JSON.stringify({reason,...(category?{category}:{}),checked_at_ms:now,...(window?{reference_window:window,remaining_ms:Math.max(0,window.end_ms-now)}:{}),...(Number.isSafeInteger(budget)?{minimum_execution_budget_ms:budget}:{}),test_only:true,action_authority:false}));}
  return null;
 };

 async function retain(src,type,payload,time,prefix){
  if(!live()||!ms(time)||time>Date.now()||!await serviceCurrent())return null;
  const record_json={type,payload},fact_id=prefix+digest(payload),occurred_at=new Date(time).toISOString();
  await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[fact_id,occurred_at,src,JSON.stringify(record_json)]);
  const row=await readFact(pool,fact_id);return live()&&row?.source===src&&row.occurred_at===occurred_at&&eq(row.record_json,record_json)?row:null;
 }
 function originalPrior(x){
  const z=x?.sowing,plan=x?.plan,n=x?.aggregate?.results?.nitrogen,s=x?.aggregate?.results?.sowing,l=plan?.lines?.filter(v=>v.candidate_id==='SOWING_REFERENCE');
  if(!z?.site||!z.seed_quality||z.conditions?.length!==1||!n||s?.sowing_readiness!=='CONDITIONAL_WINDOW_AVAILABLE'||l?.length!==1||l[0].status!=='CONDITIONAL_SCHEDULE_REFERENCE'||l[0].science_window_ref!==z.conditions[0].fact_id||z.conditions[0].evidence_kind==='CURRENT_OBSERVED_TEST_ONLY'||x.source_input_sha256!==plan.source_science_sha256)return null;
  return {...x,science:x.aggregate,site:z.site,condition:z.conditions[0],seed_quality:z.seed_quality};
 }
 // Keep exactly the business science consumed by the N-before-sowing Plan,
 // not the caller's broader evidence or a new decision/authority. A cold
 // process may only reopen it against the actual retained checkpoint.
 const priorId=plan=>'model-coupled-prior-'+digest([full,c.approval_ref,digest(plan)]);
 const recoveryPrior=x=>{
  const candidate=originalPrior(x),n=candidate?.plan?.lines?.filter(l=>l.candidate_id==='N_BASE_REFERENCE');
  if(!candidate||n?.length!==1||n[0].status!=='CONDITIONAL_SCHEDULE_REFERENCE'||!n[0].modeled_spring_band_n||!candidate.nitrogen||!same({...candidate.program?.payload,program_fact_id:candidate.program?.fact_id},full))return null;
  const {result_sha256,...body}=candidate.aggregate??{};
  if(typeof result_sha256!=='string'||result_sha256!==digest(body))return null;
  // The next normal science read binds the original seed intake fact. Keep
  // its exact minimal identity, not the rest of the evidence or a new intake.
  const seasonal=candidate.evidence?.seasonal_ref;
  const intake=typeof seasonal?.fact_id==='string'&&seasonal.fact_id&&typeof seasonal.original_sha256==='string'&&/^[a-f0-9]{64}$/.test(seasonal.original_sha256)?{evidence:{seasonal_ref:{fact_id:seasonal.fact_id,original_sha256:seasonal.original_sha256}}}:{};
  return structuredClone({program:candidate.program,plan:candidate.plan,source_input_sha256:candidate.source_input_sha256,aggregate:candidate.aggregate,nitrogen:candidate.nitrogen,sowing:candidate.sowing,...intake});
 };
 async function persistPrior(candidate){
  const prior=recoveryPrior(candidate);if(!prior||!writerPool||!live()||!await serviceCurrent())return;
  const fact_id=priorId(prior.plan),record_json={type:priorType,payload:seal({...safe,scope:full,consent_ref:c.approval_ref,plan_sha256:digest(prior.plan),prior})};
  // Every exact Plan has one immutable prior. Never overwrite it or refresh
  // its custody time. If it conflicts the cold reader will fail closed.
  let row=await readFact(pool,fact_id);
  if(!row){const now=Date.now();if(!live()||!await serviceCurrent())return;
   await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[fact_id,new Date(now).toISOString(),priorSource,JSON.stringify(record_json)]);
   row=await readFact(pool,fact_id);
  }
  return !!row&&row.source===priorSource&&eq(row.record_json,record_json)&&live();
 }
 async function readPersistedPrior(tx,cp,receipt){
  const row=await readFact(tx,priorId(cp.plan_review)),v=row?.record_json?.payload;
  if(!row||row.source!==priorSource||row.record_json.type!==priorType||!v||v.consent_ref!==c.approval_ref||!eq(v.scope,full)||v.plan_sha256!==digest(cp.plan_review)||!eq(v.prior?.plan,cp.plan_review)||!Object.entries(safe).every(([k,x])=>v[k]===x)||!ms(at(row.occurred_at))||at(row.occurred_at)>Date.now()||receipt&&(!ms(receipt.prepared?.prepared_at_ms)||at(row.occurred_at)>receipt.prepared.prepared_at_ms))return null;
  const {content_sha256,...body}=v,prior=recoveryPrior(v.prior);
  if(content_sha256!==digest(body)||!prior||!eq(prior,v.prior)||!await serviceCurrent()||!live())return null;
  return originalPrior(prior);
 }
 async function captureOriginalWorkScience(sc,p,_preview,_resources,exact){
  if(!live()||p!==program_fact_id||!eq(sc,scope)||!same({...exact?.program?.payload,program_fact_id:exact?.program?.fact_id},full))return;
  const candidate=originalPrior(exact);
  if(candidate){observed.set(candidate.plan.semantic_sha256,structuredClone(candidate));while(observed.size>128)observed.delete(observed.keys().next().value);try{await persistPrior(candidate);}catch{/* existing live Plan unaffected; recovery requires original custody */}}
  if(issuedRelease&&exact.plan.lines?.some(l=>l.candidate_id==='SOWING_REFERENCE'&&l.current_coupled_sowing_release?.reference_sha256===issuedRelease.result.coupled_reference.reference_sha256))issuedRelease.final=structuredClone(exact);
 }
 const checkpointCurrent=async pin=>{
  if(!pin||!live())return false;
  const cp=await journal.readRetainedCheckpoint(pin.revision,pin.checkpoint_sha256);
  if(!cp||!eq(cp.plan_review,pin.prior.plan)||digest(cp)!==pin.checkpoint_sha256||!live())return false;
  if(pin.reopened&&!eq(await readPersistedPrior(pool,cp,pin.receipt),pin.prior))return false;
  return live();
 };
 async function readPrior(tx,program,receipt=null){
  if(!live()||(program?!same({...program.payload,program_fact_id:program.fact_id},full):receipt?.prepared?.program_fact_id!==program_fact_id))return null;
  if(priorPin&&(!receipt||receipt.prepared.plan_semantic_sha256===priorPin.prior.plan.semantic_sha256&&(!receipt.prepared.science_sha256||receipt.prepared.science_sha256===priorPin.prior.plan.source_science_sha256))&&await checkpointCurrent(priorPin))return priorPin.prior;
  const state=await journal.readWorkReceiptState(),settled=receipt??state?.work_receipts?.find(v=>v.prepared?.candidate_id==='N_BASE_REFERENCE'),target=settled?.prepared?.plan_semantic_sha256??state?.checkpoint?.plan_review?.semantic_sha256,memory=observed.get(target);
  if(!target)return null;
  const rows=(await tx.query("SELECT record_json FROM public.facts WHERE source=$1 AND record_json#>>'{payload,program_fact_id}'=$2 AND record_json#>>'{payload,kind}'='CHECKPOINT' AND record_json#>>'{payload,body,event,checkpoint,plan_review,semantic_sha256}'=$3 ORDER BY occurred_at DESC LIMIT 32",[cpSource,program_fact_id,target])).rows;
  for(const row of rows){const cp=row.record_json?.payload?.body?.event?.checkpoint;if(!cp?.plan_review||cp.approval_ref!==c.approval_ref||!eq(cp.scope,scope)||settled?.prepared?.science_sha256&&settled.prepared.science_sha256!==cp.plan_review.source_science_sha256)continue;
   const reopened=!(memory&&eq(cp.plan_review,memory.plan)),prior=reopened?await readPersistedPrior(tx,cp,settled):memory;
   if(!prior||!eq(cp.plan_review,prior.plan))continue;
   const pin={prior,revision:cp.revision,checkpoint_sha256:digest(cp),...(reopened?{reopened:true,receipt:settled??null}:{})};if(await checkpointCurrent(pin)){priorPin=pin;return prior;}}
  return null;
 }
 async function readNReceiptAndEffect(receipt,expected,settling=false){
  if(!live()||!receipt||!band)return false;
  const rows=(await pool.query("SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE source=$1 AND record_json#>>'{payload,scope,program_fact_id}'=$2 AND record_json#>>'{payload,receipt_id}'=$3 LIMIT 2",[effectSource,program_fact_id,receipt.receipt_id])).rows;
  const state=await journal.readWorkReceiptState(),e=rows[0];
  return (!settling||state?.work_pending===false)&&rows.length===1&&e.record_json.type==='modeled_spring_band_n_effect_v1'&&e.record_json.payload.receipt_sha256===digest(receipt)&&state?.work_receipts?.filter(v=>v.prepared.candidate_id==='N_BASE_REFERENCE'&&eq(v,receipt)).length===1&&(!expected||e.fact_id===expected.fact_id&&eq(e.record_json,expected.record_json))&&await band.fieldWork.readModeledSpringBandNEffectCurrent(receipt)===true&&live()?{...e,occurred_at:new Date(e.occurred_at).toISOString()}:false;
 }
 async function verifyRetainedNRecovery(receipt){
  const effect=await readNReceiptAndEffect(receipt,undefined,true);
  if(!effect||!await readPrior(pool,null,receipt)||!priorPin)return false;
  if(!await checkpointCurrent(priorPin)||!await readNReceiptAndEffect(receipt,effect,true)||!live())return false;
  // Re-arm the existing ledger-only retry before the first future coupled
  // field source arrives. No write or device operation during admission.
  const hash=digest(receipt);if(pendingLedger&&pendingLedger.hash!==hash)return false;
  pendingLedger={hash};return true;
 }
 // A committed N effect can outlive a failed nutrient-ledger transaction.
 // Retain only a digest for the next normal poll. Never replay a device call.
 let pendingLedger=null,ledgerRead=null;
 async function settleN(receipt){
  if(!live()||receipt?.prepared?.candidate_id!=='N_BASE_REFERENCE')return false;
  const hash=digest(receipt);
  if(pendingLedger&&pendingLedger.hash!==hash)return false;
  const token=(pendingLedger??={hash});
  if(ledgerRead)return ledgerRead;
  ledgerRead=(async()=>{
   if(!await serviceCurrent()||!live()||pendingLedger!==token)return false;
   const ok=await retainN(receipt);
   if(ok&&pendingLedger===token)pendingLedger=null;
   return ok;
  })().finally(()=>{ledgerRead=null;});
  return ledgerRead;
 }
 async function retainN(receipt){
  const hold=reason=>{console.log('LOCAL_COUPLED_N_SETTLEMENT_HOLD',JSON.stringify({reason,test_only:true,action_authority:false}));return false;};
  const e=await readNReceiptAndEffect(receipt,undefined,true);if(!e||!source?.retainVerifiedNSettlement)return hold('EXACT_N_RECEIPT_EFFECT_OR_LEDGER_SOURCE_UNAVAILABLE');
  const prior=await readPrior(pool,observed.get(receipt.prepared.plan_semantic_sha256)?.program??null,receipt);
  if(!prior||!priorPin)return hold('EXACT_RETAINED_N_AND_FUTURE_SOWING_PLAN_UNAVAILABLE');
  const successor=await source.retainVerifiedNSettlement({prior,receipt,effect:e,assertPriorCurrent:async p=>eq(p,priorPin?.prior)&&await checkpointCurrent(priorPin),assertReceiptAndEffectCurrent:async(r,f)=>!!await readNReceiptAndEffect(r,f,true)});
  if(!successor)return hold('VERIFIED_N_LEDGER_SUCCESSOR_NOT_RETAINED');
  console.log('LOCAL_COUPLED_N_SETTLEMENT_RETAINED',JSON.stringify({status:'EXACT_N_LEDGER_RETAINED',test_only:true,action_authority:false}));return true;
 }
 const pinCurrent=()=>live()&&pPins?.context.assertCurrent()===true&&pPins.context.nutrition?.assertCurrent()===true&&Date.now()<pPins.admission.valid_until_ms;
 const readPAdmission=()=>pinCurrent()?pPins.admission:null;
 // Cheap exact in-memory pin only for an enclosing native read whose
 // independent full source checks bracket the native proof. No claim or
 // authority is rooted in this predicate.
 const assertPBandPinCurrent=a=>pinCurrent()&&eq(a,pPins.admission);
 const assertSeedPathPinCurrent=v=>pinCurrent()&&eq(v,pPins.path.record_json.payload);
 const compareP=async (a,currentRefreshInputs)=>{
  if(!pinCurrent()||!eq(a,pPins.admission))return false;
  const currentPins=pPins,d=devices();
  // Independent read-only checks share no write/claim; compare all exact
  // originals and recheck the same live pin after all reads complete.
  const stockIds=[d?.seed_drill_id,d?.side_band_p?.device_id];
  const readPair=async()=>{
   // Full common installation can bracket both original stock bindings
   // in the same native read. A denial is never retried via another path.
   // A legacy single-role-only installation retains its two original reads.
   if(typeof installation.readDeviceBindings==='function'){
    const pair=await installation.readDeviceBindings(stockIds);
    return Array.isArray(pair)&&pair.length===2&&pair.every((x,i)=>x?.device_id===stockIds[i])?pair:[null,null];
   }
   return Promise.all(stockIds.map(id=>installation.readDeviceBinding(id)));
  };
  const [v,[s,p],retained]=await Promise.all([source.readCurrentCoupledSources(),readPair(),readExactCoupledRetainedPinsV1(pool,[currentPins.lot,currentPins.path,currentPins.support])]);
  return !!v&&eq(v.condition,currentPins.context.condition)&&eq(v.syncRaw,currentPins.context.syncRaw)&&eq(v.lotRaw,currentPins.context.lotRaw)&&eq(s,currentPins.seedBinding)&&eq(p,currentPins.pBinding)&&retained&&pPins===currentPins&&pinCurrent()&&(!currentRefreshInputs||currentRefreshInputs(v,d))&&await serviceCurrent();
 };
 // The P comparator already rereads the same original coupled source in
 // its own repeatable-read snapshot. Use that exact event for the source
 // assertion rather than opening a second identical source transaction.
 // Recheck the actual event and its live pins after the service grant read.
 const assertPAndCoupledSourceCurrent=async(a,ref)=>{
  if(!ref||source?.latestObservationRef?.()!==ref)return false;
  let checked=null;
  const exact=v=>!!v&&v.source_event_ref===ref&&source.latestObservationRef()===ref&&v.assertCurrent()===true&&v.nutrition?.assertCurrent()===true;
  if(!await compareP(a,v=>{if(!exact(v))return false;checked=v;return true;}))return false;
  return pinCurrent()&&eq(a,pPins.admission)&&exact(checked);
 };
 const refreshInputs=(v,d)=>{
  const x=d?.side_band_p,a=v?.admission,s=a?.synchronized_model,lotGrant=a?.p_lot,lab=v?.nutrition?.inputs?.phosphorus_potassium?.p_fertilizer;
  if(!x||!v?.nutrition?.settled_n||!v.syncRaw||!v.lotRaw||!lab||!s||!lotGrant?.label||!d.seed||s.seed_device_id!==d.seed_drill_id||s.p_device_id!==x.device_id||s.seed_original_sha256!==d.seed.source_original_sha256||s.p_original_sha256!==x.source_original_sha256||lotGrant.label.product_label!==lab.product_label||!['n_mass_pct','p2o5_mass_pct','k2o_mass_pct','s_mass_pct'].every(k=>lotGrant.label[k]===lab[k]))return null;
  return {x,a,s,lotGrant,lab};
 };
 async function refreshP(){
  if(!live()||!source)return null;
  if(pendingLedger){
   const token=pendingLedger,state=await journal.readWorkReceiptState();
   const rows=state?.work_receipts?.filter(r=>r.prepared?.candidate_id==='N_BASE_REFERENCE');
   if(!live()||state?.work_pending!==false||rows?.length!==1||digest(rows[0])!==token.hash||
     pendingLedger!==token||!await settleN(rows[0])||!live())return null;
  }
  // A current installed pin can use the original final independent reader
  // for both same-call input checks, rather than scanning the same source
  // immediately before that reader. The final source, retained row, native
  // bindings and service grant are all re-read; no value is cached between
  // calls. On a miss, re-read before preparing any replacement.
  if(pPins&&await compareP(pPins.admission,(v,d)=>!!refreshInputs(v,d)&&eq(devices(),d)&&v.assertCurrent()===true&&v.nutrition.assertCurrent()===true))return pPins;
  let v=await source.readCurrentCoupledSources();
  // A restarted process has no pendingLedger pointer. If the original
  // independent receipt/effect already exists, reconcile that exact ledger
  // through the same retained Plan, never request another device operation.
  if(v?.nutrition&&!v.nutrition.settled_n){
   const state=await journal.readWorkReceiptState(),rows=state?.work_receipts?.filter(r=>r.prepared?.candidate_id==='N_BASE_REFERENCE');
   if(state?.work_pending===false&&rows?.length===1&&live()&&await band?.fieldWork?.readModeledSpringBandNEffectCurrent(rows[0])===true){
    if(!await settleN(rows[0])||!live())return null;
    v=await source.readCurrentCoupledSources();
   }
  }
  const d=devices(),inputs=refreshInputs(v,d);if(!inputs)return null;
  const {x,a,s,lotGrant,lab}=inputs;
  const seedBinding=await installation.readDeviceBinding(d.seed_drill_id),pBinding=await installation.readDeviceBinding(x.device_id),now=Date.now(),valid_until_ms=Math.min(a.valid_until_ms,s.valid_until_ms,lotGrant.valid_until_ms,c.valid_until_ms,d.valid_until_ms,s.window.end_ms,Date.parse(lab.valid_until),Date.parse(v.condition.valid_until));
  if(!seedBinding||!pBinding||seedBinding.device_id===pBinding.device_id||!ms(seedBinding.field_bound_ts_ms)||!ms(pBinding.field_bound_ts_ms)||now<=Math.max(seedBinding.field_bound_ts_ms,pBinding.field_bound_ts_ms)||now< s.window.start_ms||valid_until_ms<=now||!v.assertCurrent()||!v.nutrition.assertCurrent())return null;
  const lot=await retain('test-only/independent-modeled-fertilizer-lot/v1','modeled_fertilizer_lot_v1',{...safe,scope,program_fact_id,stock_role:'P_STOCK',lot_code:lotGrant.lot_code,approval_ref:lotGrant.approval_ref,source_ref:v.lotRaw.fact_id,source_evidence_sha256:v.lotRaw.content_sha256,source_original_sha256:lotGrant.original_sha256,science_fertilizer_ref:lab.fact_id,science_fertilizer_sha256:lab.content_sha256,product_label:lab.product_label,composition:Object.fromEntries(['n_mass_pct','p2o5_mass_pct','k2o_mass_pct','s_mass_pct'].map(k=>[k,lab[k]])),observed_at_ms:now,actual_retained_at_ms:now,valid_until_ms},now,'model-p-lot-');
  const pathBody={...safe,scope,program_fact_id,device_id:d.seed_drill_id,approval_ref:s.seed_path_approval_ref,row_spacing_cm:s.row_spacing_cm,seed_depth_cm:s.seed_depth_cm,source_ref:v.syncRaw.fact_id,source_evidence_sha256:v.syncRaw.content_sha256,observed_at_ms:now,valid_until_ms,semantics:'INDEPENDENT_MODELED_SEED_PATH_GEOMETRY_NOT_EXECUTION'};
  const path=await retain('test-only/independent-modeled-seed-path/v1','modeled_seed_path_geometry_test_only_v1',seal(pathBody),now,'model-seed-path-');
  const support=await retain('test-only/independent-modeled-synchronized-seed-p-support/v1','modeled_synchronized_seed_p_support_v1',{...safe,scope,program_fact_id,consent_ref:c.approval_ref,pair_operation_ref:s.pair_operation_ref,seed_device_id:d.seed_drill_id,seed_device_bound_at_ms:seedBinding.field_bound_ts_ms,p_device_id:x.device_id,p_device_bound_at_ms:pBinding.field_bound_ts_ms,synchronized_operation_supported:true,observed_at_ms:now,valid_until_ms,common_operation_window:{start_ms:s.window.start_ms,end_ms:valid_until_ms},source_approval_ref:s.approval_ref,source_ref:v.syncRaw.fact_id,source_evidence_sha256:v.syncRaw.content_sha256,execution_verification_reserve_ms:s.execution_verification_reserve_ms,execution_verification_reserve_semantics:s.execution_verification_reserve_semantics,semantics:'INDEPENDENT_MODEL_SYNCHRONIZED_SEED_P_SUPPORT_NOT_ACTUAL'},now,'model-pair-support-');
  if(!lot||!path||!support||!live()||!v.assertCurrent()||!v.nutrition.assertCurrent()||!eq(await installation.readDeviceBinding(d.seed_drill_id),seedBinding)||!eq(await installation.readDeviceBinding(x.device_id),pBinding))return null;
  const admission=seal({...safe,scope,program_fact_id,actor_id:c.actor_id,approval_ref:x.approval_ref,connection_approval_ref:d.approval_ref,status:'ACTIVE',device_id:x.device_id,candidate_id:'P_BASE_REFERENCE',resource_ref:'TEST_ONLY-stock-'+resourceIdentity(x.resource_approval_ref+'|P_STOCK').slice(0,24),source:'device_simulator_v1',source_original_sha256:x.source_original_sha256,product_lot_ref:lot.fact_id,product_lot_sha256:digest(lot.record_json),product_label:lab.product_label,seed_path_ref:path.fact_id,seed_path_sha256:digest(path.record_json),valid_until_ms,max_age_ms:x.max_age_ms,duration_ms:x.duration_ms,windows:[{start_ms:s.window.start_ms,end_ms:valid_until_ms}],semantics:'INDEPENDENT_MODELED_BAND_MECHANICAL_SOURCE_NOT_REAL_METHOD_QUALIFICATION'});
  pPins={context:v,lot,path,support,seedBinding,pBinding,admission};
  return pPins;
 }
 async function assertSeedPathCurrent(v){const a=readPAdmission();return !!a&&eq(v,pPins.path.record_json.payload)&&await compareP(a);}
 const assertPBandAndSeedPathCurrent=async(a,v)=>pinCurrent()&&eq(a,pPins.admission)&&eq(v,pPins.path.record_json.payload)&&await compareP(a)&&pinCurrent()&&eq(a,pPins.admission)&&eq(v,pPins.path.record_json.payload);
 const assertJointSourceCurrent=row=>pinCurrent()&&!!issuedRelease&&eq(row,issuedRelease.jointRow)&&issuedRelease.context.assertCurrent()&&issuedRelease.context.nutrition.assertCurrent()&&Date.now()<issuedRelease.jointRow.record_json.payload.valid_until_ms;
 async function readCurrentCoupledRelease(sc,p,preview,resources,exact){
  if(!live()||!source||!pAsset||!seedAsset||p!==program_fact_id||!eq(sc,scope)||exact.source_input_sha256!==preview.input_sha256||exact.plan.source_science_sha256!==preview.input_sha256||!await serviceCurrent())return null;
  if(!hasCurrentCoupledResourceRowsV1(resources))return releaseHold('COUPLED_CURRENT_REQUIRED_RESOURCE_ROWS_ABSENT');
  const v=await source.readCurrentCoupledSources(),a=v?.admission,x=devices()?.side_band_p,n=v?.nutrition?.settled_n;
  if(!v||!n||!x||!priorPin||!eq(v.prior,priorPin.prior)||!await checkpointCurrent(priorPin)||!await readNReceiptAndEffect(n.receipt,n.effect)||!v.assertCurrent()||!v.nutrition.assertCurrent()||!eq(v.nutrition.inputs.nitrogen,exact.nitrogen)||!eq(v.nutrition.inputs.phosphorus_potassium,exact.phosphorus_potassium)||!eq(v.condition,exact.sowing?.conditions?.[0])||v.decision_cutoff!==exact.evidence.decision_cutoff)return releaseHold('COUPLED_CURRENT_SOURCE_OR_PRIOR_EFFECT_NOT_CURRENT');
  const pins=pPins,[s,pEvidence]=await Promise.all([seedAsset.readCurrentSeedResourceEvidence(),pAsset.readCurrentBandSourceEvidence()]);
  if(!pins||!s||!pEvidence||!pinCurrent()||!eq(pEvidence.lot,pins.lot)||!eq(pEvidence.seed_path,pins.path)||!await compareP(pins.admission)||!await source.fieldSource.assertSeedLotCurrent(s.lot))return releaseHold('COUPLED_CURRENT_RESOURCE_EXACT_PINS_NOT_CURRENT');
  const ss=s.capability.record_json.payload,pc=pEvidence.capability.record_json.payload,prior=v.prior,nResult=exact.aggregate.results?.nitrogen,pResult=exact.aggregate.results?.phosphorus_potassium,sResult=exact.aggregate.results?.sowing,oldN=prior.aggregate.results?.nitrogen,oldCandidate=prior.aggregate.candidates?.find(z=>z.candidate_id==='N_BASE_REFERENCE'),sCandidate=exact.aggregate.candidates?.find(z=>z.candidate_id==='SOWING_REFERENCE'),pCandidate=exact.aggregate.candidates?.find(z=>z.candidate_id==='P_BASE_REFERENCE'),oldP=prior.aggregate.candidates?.find(z=>z.candidate_id==='P_BASE_REFERENCE'),sQty=sResult?.seed_requirements?.seeds,pQty=pCandidate?.measure?.area_ha*pCandidate?.measure?.product_rate_kg_per_ha;
  if(!oldN||!oldCandidate||!oldP||!sCandidate||!pCandidate||!nResult?.refs?.credits||!pResult||!Number.isSafeInteger(sQty)||sQty<=0||!Number.isFinite(pQty)||pQty<=0||ss.seed_lot_ref!==exact.evidence.seasonal_ref?.fact_id||ss.lot_code!==v.seed_quality.lot_code||ss.seed_quality_ref!==v.seed_quality.source_ref)return null;
  const seed_support=seal({...ss,capability_ref:s.capability.fact_id,capability_sha256:digest(s.capability.record_json),seed_label_sha256:exact.evidence.seed.original_sha256,science_seed_quality_ref:v.seed_quality.fact_id,science_seed_quality_sha256:v.seed_quality.content_sha256,seed_quality_source_ref:v.seed_quality.source_ref,seed_quality_source_sha256:ss.seed_quality_sha256});
  const oldLine=prior.plan.lines.find(z=>z.candidate_id==='N_BASE_REFERENCE'),settlement={scope:full,candidate_id:'N_BASE_REFERENCE',original_candidate_result_sha256:oldCandidate.source_result_sha256,receipt_ref:n.receipt.receipt_id,receipt_sha256:digest(n.receipt),quantity:oldLine?.required_quantity,quantity_unit:'KG_PRODUCT',placement:'SPRING_BANDED_REFERENCE_ONLY',current_credit_ref:nResult.refs.credits.fact_id,current_credit_sha256:nResult.refs.credits.content_sha256,status:'VERIFIED_RETAINED_MODELED_WORK_EFFECT',...flags};
  const prerequisiteBody={scope:full,science:exact.aggregate,valid_until_ms:Math.min(c.valid_until_ms,a.valid_until_ms,Date.parse(exact.nitrogen.credits.valid_until),Date.parse(exact.phosphorus_potassium.inputs.valid_until)),semantics:'INDEPENDENT_CURRENT_MODELED_PRE_SOWING_NUTRIENT_EVIDENCE_NOT_REAL_QUALIFICATION',source_ref:n.successor.fact_id,source_approval_ref:v.nutrition.source_approval_ref,receipts:[settlement],...flags,scientific_qualification:'NOT_ESTABLISHED'};
  const preconditions={...prerequisiteBody,proof_sha256:digest(prerequisiteBody)};
  const seedLimit=c.work_limits.find(z=>z.candidate_id==='SOWING_REFERENCE'),pLimit=c.work_limits.find(z=>z.candidate_id==='P_BASE_REFERENCE'),m=a.synchronized_model;
  const seedRun=seedAsset.readMinimumDeviceRunMs(sQty),pRun=Math.max(x.minimum_device_run_ms,Math.ceil(pQty*3600000/pc.modeled_throughput_kg_h));
  if(!ms(seedRun)||!ms(pRun)||!seedLimit||!pLimit||sQty>seedLimit.max_quantity||pQty>pLimit.max_quantity)return null;
  const minimum_joint_device_run_ms=Math.max(seedRun,pRun,m.minimum_joint_run_ms),minimum_joint_execution_budget_ms=minimum_joint_device_run_ms+m.execution_verification_reserve_ms,now=Date.now(),valid_until_ms=Math.min(c.valid_until_ms,m.valid_until_ms,pPins.admission.valid_until_ms,s.resource.valid_until_ms,resources.valid_until_ms,Date.parse(v.condition.valid_until));
  if(minimum_joint_execution_budget_ms<=minimum_joint_device_run_ms||now+minimum_joint_execution_budget_ms>valid_until_ms)return releaseHold('COUPLED_CURRENT_EFFECTIVE_BUDGET_NOT_CURRENT',{window:prior.plan.lines.find(z=>z.candidate_id==='SOWING_REFERENCE')?.proposed_window,budget:minimum_joint_execution_budget_ms});
  const work_admission=seal({...safe,scope,program_fact_id,consent_ref:c.approval_ref,model_joint_side_band_p_approval_ref:c.generic_joint_side_band_p_approval_ref,schema:'geox.local-owner-modeled-coupled-sowing-side-band-work.v1',status:'ACTIVE',semantics:'SEPARATE_TEST_ONLY_COUPLED_MODEL_WORK_AUTHORITY_NOT_REAL_METHOD',real_method_qualification:false,approved_at_ms:c.created_at_ms,valid_until_ms:c.valid_until_ms,max_seeds:seedLimit.max_quantity,max_p_product_kg:pLimit.max_quantity});
  const fingerprint=digest([v.condition.content_sha256,exact.aggregate.result_sha256,priorPin.checkpoint_sha256,s.capability.fact_id,pEvidence.capability.fact_id,pins.support.fact_id,resources.source_ref,valid_until_ms,minimum_joint_device_run_ms,minimum_joint_execution_budget_ms]);
  if(issuedRelease?.fingerprint===fingerprint&&assertJointSourceCurrent(issuedRelease.jointRow)&&now+issuedRelease.result.coupled_reference.minimum_joint_execution_budget_ms<=issuedRelease.result.coupled_reference.window.end_ms)return issuedRelease.value;
  const jointBody={...safe,scope,program_fact_id,semantics:'INDEPENDENT_MODEL_SYNCHRONIZED_SEED_P_DEVICE_ADMISSION_NOT_ACTUAL',synchronized_operation_supported:true,effect_contract:'ATOMIC_PAIRED_MODELED_SOWING_AND_SIDE_BAND_EFFECTS_REQUIRED',consent_ref:c.approval_ref,model_joint_side_band_p_approval_ref:c.generic_joint_side_band_p_approval_ref,source_event_ref:v.source_event_ref,source_approval_ref:x.joint_source_approval_ref,synchronization_support_ref:pins.support.fact_id,synchronization_support_sha256:digest(pins.support.record_json),source_evidence_sha256:v.syncRaw.content_sha256,seed_device_id:ss.device_id,seed_device_bound_at_ms:ss.device_bound_at_ms,p_device_id:pc.device_id,p_device_bound_at_ms:pEvidence.device_bound_at_ms,seed_lot_ref:ss.seed_lot_ref,seed_lot_sha256:ss.seed_lot_sha256,seed_path_ref:pins.path.fact_id,seed_path_sha256:digest(pins.path.record_json),seed_capability_ref:s.capability.fact_id,seed_capability_sha256:digest(s.capability.record_json),p_capability_ref:pEvidence.capability.fact_id,p_capability_sha256:digest(pEvidence.capability.record_json),p_product_label:pc.product_label??pEvidence.product_label,p_product_lot_ref:pins.lot.fact_id,p_product_lot_sha256:digest(pins.lot.record_json),native_p_resource_source_ref:pc.resource_source_ref,resource_source_ref:resources.source_ref,observed_at_ms:now,valid_until_ms,common_operation_window:{start_ms:m.window.start_ms,end_ms:valid_until_ms},minimum_joint_device_run_ms,minimum_joint_execution_budget_ms,execution_verification_reserve_ms:m.execution_verification_reserve_ms,execution_verification_reserve_semantics:m.execution_verification_reserve_semantics};
  const jointRow=await retain('test-only/independent-modeled-joint-side-band-p-source/v1','modeled_synchronized_seed_p_source_v1',jointBody,now,'model-sync-seed-p-source-');if(!jointRow)return null;
  const coupled_side_band={phosphorus_evidence:exact.evidence,phosphorus_inputs:exact.phosphorus_potassium,seed_support,p_capability:pEvidence.capability,p_lot:pins.lot,seed_path:pins.path,p_device_bound_at_ms:pEvidence.device_bound_at_ms,joint_source:jointRow,work_admission,resources};
  const result=projectManagerCurrentModeledSowingReferenceV1({prior,program:exact.program,evidence:exact.evidence,site:v.site,seed_quality:v.seed_quality,condition:v.condition,wall_now_ms:Date.now(),preconditions,coupled_side_band,assertPriorRetained:y=>live()&&eq(y,prior),assertObservedCurrent:v.assertObservedCurrent,assertPreconditionsCurrent:y=>live()&&eq(y,preconditions)&&v.nutrition.assertCurrent(),assertCoupledCurrent:y=>live()&&eq(y,coupled_side_band)&&pinCurrent()&&v.assertCurrent()});
  if(result.status!=='CURRENT_OBSERVED_COUPLED_SOWING_SIDE_BAND_REFERENCE_READY')return releaseHold(result.reason??'COUPLED_CURRENT_EVALUATOR_HOLD',{category:result.prerequisite_reference?.reason,window:prior.plan.lines.find(z=>z.candidate_id==='SOWING_REFERENCE')?.proposed_window,budget:minimum_joint_execution_budget_ms});
  if(!await checkpointCurrent(priorPin)||!await compareP(pins.admission)||!v.assertCurrent())return releaseHold('COUPLED_CURRENT_POST_EVALUATOR_SOURCE_NOT_CURRENT');
  const value={prior_checkpoint_revision:priorPin.revision,prior_checkpoint_sha256:priorPin.checkpoint_sha256,reference:result.coupled_reference,current_reference:result.current_reference};
  const retainedReference=await source.retainCurrentCoupledReference?.({...value,physical_reference:result.physical_reference,coupled_reference:result.coupled_reference,current_reference:result.current_reference});if(!retainedReference||!live()||!v.assertCurrent())return null;
  lastReleaseHold=null;issuedRelease={fingerprint,result,value,context:v,jointRow,retainedReference,seed:s,p:pEvidence,exact,final:null};
  return value;
 }
 async function readCurrentModeledSowingProof(input){
  const actual=input?.consent,seedLimit=c.work_limits.find(z=>z.candidate_id==='SOWING_REFERENCE'),pLimit=c.work_limits.find(z=>z.candidate_id==='P_BASE_REFERENCE');
  if(!live()||!actual||!eq(actual.scope,scope)||actual.program_fact_id!==program_fact_id||actual.approval_ref!==c.approval_ref||actual.candidate_id!=='SOWING_REFERENCE'||actual.kind!=='SOWING'||actual.quantity_unit!=='SEEDS'||actual.model_sowing_approval_ref!==c.generic_sowing_approval_ref||actual.model_joint_side_band_p_approval_ref!==c.generic_joint_side_band_p_approval_ref||actual.max_quantity!==seedLimit?.max_quantity||actual.joint_p_max_quantity!==pLimit?.max_quantity||actual.joint_p_max_cost!==pLimit?.max_cost||actual.joint_p_currency!==pLimit?.currency||actual.valid_until_ms!==c.valid_until_ms||actual.test_only!==true||actual.production_hold!==true||actual.physical_execution!==false||actual.action_authority!==false)return null;
  const z=issuedRelease,line=input.plan?.lines?.find(l=>l.candidate_id==='SOWING_REFERENCE'),pLine=input.plan?.lines?.find(l=>l.candidate_id==='P_BASE_REFERENCE'),dep=input.plan?.work_dependency_references?.find(l=>l.candidate_id==='P_BASE_REFERENCE'&&l.anchor_candidate_id==='SOWING_REFERENCE');
  if(!z?.final||!line||!pLine||!dep||input.plan.semantic_sha256!==z.final.plan.semantic_sha256||input.plan.source_science_sha256!==z.exact.source_input_sha256||input.source_event_ref!==z.context.source_event_ref||line.current_coupled_sowing_release?.reference_sha256!==z.result.coupled_reference.reference_sha256||!assertJointSourceCurrent(z.jointRow)||!await assertPAndCoupledSourceCurrent(pPins.admission,input.source_event_ref)||!assertJointSourceCurrent(z.jointRow))return null;
  if(issuedProof?.plan_sha256===input.plan.semantic_sha256&&assertSowingProofCurrent(issuedProof.proof))return issuedProof.proof;
  const r=z.result.coupled_reference,ss=z.seed.capability.record_json.payload,pc=z.p.capability.record_json.payload,now=Date.now();
  if(line.quantity_unit!=='SEEDS'||line.required_quantity!==r.sowing_quantity||pLine.quantity_unit!=='KG_PRODUCT'||pLine.required_quantity!==r.p_quantity||dep.relation!=='SAME_OPERATION'||dep.source_result_sha256!==r.p_source_result_sha256||digest(line.measure)!==digest(r.sowing_measure)||digest(pLine.measure)!==digest(r.p_measure)||line.resource_ref!==r.seed_resource_ref||pLine.resource_ref!==r.p_resource_ref||input.plan.resource_source_ref!==r.resource_source_ref||now+r.minimum_joint_execution_budget_ms>=r.window.end_ms)return null;
  const qBody={...flags,scope,program_fact_id,approval_ref:c.approval_ref,model_joint_side_band_p_approval_ref:c.generic_joint_side_band_p_approval_ref,candidate_id:'P_BASE_REFERENCE',source_event_ref:input.source_event_ref,source_science_sha256:input.plan.source_science_sha256,plan_semantic_sha256:input.plan.semantic_sha256,dependency_sha256:dep.content_sha256,p_measure_sha256:digest(pLine.measure),p_source_result_sha256:dep.source_result_sha256,p_quantity:r.p_quantity,quantity_unit:'KG_PRODUCT',p_resource_ref:r.p_resource_ref,resource_source_ref:r.resource_source_ref,native_p_resource_source_ref:r.native_p_resource_source_ref,seed_path_ref:r.seed_path_ref,seed_path_sha256:r.seed_path_sha256,seed_lot_ref:r.seed_lot_ref,seed_lot_sha256:r.seed_lot_sha256,p_product_label:pLine.measure.product_label,p_product_lot_ref:r.p_product_lot_ref,p_product_lot_sha256:r.p_product_lot_sha256,p_capability_ref:r.p_capability_ref,p_capability_sha256:r.p_capability_sha256,joint_source_ref:r.joint_source_ref,joint_source_sha256:r.joint_source_sha256,seed_device_id:r.seed_device_id,seed_device_bound_at_ms:r.seed_device_bound_at_ms,p_device_id:r.p_device_id,p_device_bound_at_ms:r.p_device_bound_at_ms,modeled_p_throughput_kg_h:pc.modeled_throughput_kg_h,band_depth_cm:r.band_depth_cm,band_width_cm:r.band_width_cm,band_spacing_cm:r.band_spacing_cm,side_offset_cm:r.side_offset_cm,seed_depth_cm:r.seed_depth_cm,seed_row_spacing_cm:r.row_spacing_cm,window:r.window,observed_at_ms:now,valid_until_ms:r.valid_until_ms,minimum_joint_device_run_ms:r.minimum_joint_device_run_ms,minimum_joint_execution_budget_ms:r.minimum_joint_execution_budget_ms,semantics:'INDEPENDENT_MODELED_SYNCHRONIZED_SOWING_SIDE_BAND_P_NOT_REAL_QUALIFICATION',real_method_qualification:false};
  const qHash=digest(qBody),q={...qBody,content_sha256:qHash,fact_id:'model-joint-side-band-p-qualification-'+qHash};
  const proofBody={...flags,scope,program_fact_id,approval_ref:c.approval_ref,model_sowing_approval_ref:c.generic_sowing_approval_ref,candidate_id:'SOWING_REFERENCE',source_event_ref:input.source_event_ref,science_sha256:input.plan.source_science_sha256,plan_semantic_sha256:input.plan.semantic_sha256,science_window_ref:line.science_window_ref,proposed_window:line.proposed_window,measure_sha256:digest(line.measure),quantity:line.required_quantity,quantity_unit:'SEEDS',resource_ref:line.resource_ref,resource_source_ref:input.plan.resource_source_ref,seed_lot_ref:ss.seed_lot_ref,seed_lot_sha256:ss.seed_lot_sha256,seed_quality_ref:ss.seed_quality_ref,seed_quality_sha256:ss.seed_quality_sha256,science_result_sha256:z.result.current_reference.result_sha256,science_source_ref:z.context.condition.source_ref,science_source_version:z.context.site.source_version,other_prerequisites:r.other_prerequisites,joint_side_band_p:q,observed_at_ms:now,valid_until_ms:r.valid_until_ms,minimum_execution_budget_ms:r.minimum_joint_execution_budget_ms,minimum_device_run_ms:r.minimum_joint_device_run_ms,semantics:'INDEPENDENT_MODELED_SOWING_SOURCE_NOT_ACTUAL_AGRONOMIC_QUALIFICATION',real_method_qualification:false};
  const proofHash=digest(proofBody),proof={...proofBody,content_sha256:proofHash,fact_id:'model-sowing-source-'+proofHash};
  if(!validJointPInPlanV1(q,input.plan,input.source_event_ref,Date.now())||!validModeledSowingSourceProofV1(proof,{scope,program_fact_id,approval_ref:c.approval_ref,candidate_id:line.candidate_id,source_event_ref:input.source_event_ref,science_sha256:input.plan.source_science_sha256,plan_semantic_sha256:input.plan.semantic_sha256,resource_ref:line.resource_ref,resource_source_ref:input.plan.resource_source_ref,quantity:line.required_quantity,quantity_unit:line.quantity_unit,science_window_ref:line.science_window_ref,proposed_window:line.proposed_window},Date.now(),c.generic_sowing_approval_ref))return null;
  for(const [src,type,body] of [['test-only/independent-modeled-joint-side-band-p-qualification/v1','modeled_joint_side_band_p_qualification_v1',q],['test-only/independent-modeled-sowing-source/v1','modeled_sowing_source_proof_v1',proof]]){
   await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[body.fact_id,new Date(now).toISOString(),src,JSON.stringify({type,payload:body})]);
   const row=await readFact(pool,body.fact_id);if(!row||row.source!==src||!eq(row.record_json,{type,payload:body})||at(row.occurred_at)!==now||!assertJointSourceCurrent(z.jointRow))return null;
  }
  issuedProof={proof,jointRow:z.jointRow,plan_sha256:input.plan.semantic_sha256};return assertSowingProofCurrent(proof)?proof:null;
 }
 const assertSowingProofCurrent=q=>pinCurrent()&&!!issuedProof&&eq(q,issuedProof.proof)&&assertJointSourceCurrent(issuedProof.jointRow)&&Date.now()<q.valid_until_ms;
 return {setSource(v){source=v;},setAssets(v){({seedAsset,band,pAsset}=v);},bindJournal(v){journal=v??null;if(!journal){pendingLedger=null;priorPin=null;issuedRelease=null;issuedProof=null;pPins=null;}},readPrior,captureOriginalWorkScience,verifyRetainedNRecovery,settleN,refreshP,readPAdmission,compareP,assertPAndCoupledSourceCurrent,assertPBandPinCurrent,assertSeedPathPinCurrent,assertSeedPathCurrent,assertPBandAndSeedPathCurrent,assertJointSourceCurrent,assertSowingProofCurrent,readCurrentCoupledRelease,readCurrentModeledSowingProof};
}
