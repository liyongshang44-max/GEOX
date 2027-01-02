// Passive TEST_ONLY diagnostics from existing captured child stdout only.
// Never expose source identifiers, raw values, hashes, credentials or bodies.
// Log markers are NOT independent fact, qualification or work-outcome proof.
const iso=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(Date.parse(x)).toISOString()===x?Date.parse(x):null;
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&iso(x+'T00:00:00.000Z')!==null?x:null;
const hour=x=>{const t=iso(x);return t!==null&&t%3600000===0?t:null;};
const ordinal=x=>Number.isSafeInteger(x)&&x>0;
const scoped=(x,plan)=>x?.test_only===true&&x?.scope?.program_fact_id===plan;
const reasons=new Set([
 'MCFT_I1_WAIT_FOR_ACTUAL_CLOSED_HOUR','MCFT_I1_WAIT_FOR_ACTUAL_SAMPLE_WINDOW',
 'MCFT_I1_SOURCE_REVOKED','MCFT_I1_EXACT_PROGRAM_OR_INSTALLATION_UNAVAILABLE',
 'MCFT_I1_CURRENT_CALENDAR_OBSERVATION_UNAVAILABLE','MCFT_I1_CURRENT_POST_SETTLEMENT_SCIENTIFIC_METHOD_UNAVAILABLE',
 'MCFT_I1_CURRENT_CROP_STAGE_KC_UNAVAILABLE','MCFT_I1_ACTUAL_SAMPLE_WINDOW_MISSED','MCFT_I1_CURRENT_RAW_OBSERVATION_UNAVAILABLE',
 'MCFT_I1_BOUNDARY_OR_WINDOW_UNAVAILABLE','MCFT_I1_EXACT_BOUNDARY_UNAVAILABLE','MCFT_I1_SOURCE_CLOSED','MCFT_I1_SOURCE_AUTHORIZATION_WINDOW_ENDED','MCFT_I1_HOST_NOT_CURRENT','MCFT_I1_ROOT_SOURCE_NOT_CURRENT','MCFT_I1_CURRENT_MODELED_SEASON_PROOF_UNAVAILABLE',
 'MCFT_I1_CURRENT_POST_SETTLEMENT_RAW_OBSERVATION_UNAVAILABLE','MCFT_I1_SOURCE_COMMIT_NOT_BEFORE_CLOSE',
 'MCFT_I1_EFFECT_APPLICATION_PENDING','MCFT_I1_NEXT_ACTUAL_HOUR_NOT_AUTHORIZED','MCFT_I1_PRIOR_EFFECT_OR_NATIVE_PAIR_UNAVAILABLE',
 'MCFT_I1_NEXT_ACTUAL_HOUR_WINDOW_MISSED_OR_NOT_AUTHORIZED','MCFT_I1_ACTUAL_PRE_CLOSE_SOURCE_MISSING',
 'MCFT_I1_POST_WORK_NEW_CLOSED_HOUR_REQUIRED','MCFT_I1_HOURLY_SOURCE_EXPIRED','MCFT_I1_WORLD_SOURCE_UNAVAILABLE',
 // Existing exact native I1 publisher's explicit blocked reasons.
 'MCFT_I1_SOURCE_OR_ENV_UNAVAILABLE','MCFT_I1_DEDICATED_WRITER_REQUIRED','MCFT_I1_ACTUAL_CLOSED_HOUR_REQUIRED',
 'MCFT_I1_RETAINED_EXACT_SOURCE_UNAVAILABLE','MCFT_I1_GENERIC_SOURCE_ADMISSION_INVALID','MCFT_I1_GENERIC_LATEST_WORK_EFFECT_REQUIRED',
 'MCFT_I1_SOURCE_AUTHORIZATION_NOT_CURRENT','MCFT_I1_PROGRAM_NOT_CURRENT','MCFT_I1_FIELD_BOUNDARY_OR_SEASON_NOT_CURRENT','MCFT_I1_SETTLED_STAGE_OR_HISTORY_NOT_CURRENT','MCFT_I1_SETTLED_STAGE_OR_HISTORY_MISMATCH',
 'MCFT_I1_MULTI_CYCLE_SOURCE_ADMISSION_INVALID','MCFT_I1_PREDECESSOR_BUSINESS_EVIDENCE_INVALID','MCFT_I1_PREDECESSOR_SOURCE_NOT_RETAINED',
 'MCFT_I1_PREDECESSOR_NATIVE_PAIR_INVALID','MCFT_I1_PREDECESSOR_EFFECT_INVALID','MCFT_I1_PREDECESSOR_EFFECT_NOT_RETAINED',
 'MCFT_I1_INCOMPLETE_CHAIN','MCFT_I1_CLOSED_HOUR_SOURCE_CONFLICT','MCFT_I1_SOURCE_CHANGED','MCFT_I1_CONTINUATION_GAP',
 'MCFT_I1_PREDECESSOR_NATIVE_PAIR_CHANGED','MCFT_I1_NUMERICAL_SOURCE_UNAVAILABLE','MCFT_I1_PAIR_OR_SOURCE_NOT_CURRENT','MCFT_I1_NATIVE_COMPOSITION_UNAVAILABLE'
]);
// Source adapter's passive real-time attempt summaries only. The stage
// durations are monotonic and the wall timestamps are observational; none
// of these values can establish a raw/native pair, receipt, or authority.
const retainPhases=new Set(['program','binding','support','calendar_raw_emit','thermal_snapshot','stage_kc','settled_source_return','source_proof_pin','pre_emit_gate','root_observation_emit_ack','boundary','calendar_state','final_source_pin','source_body','source_commit_ack']);
const retainReasons=new Set(['MCFT_I1_SOURCE_REVOKED','MCFT_I1_EXACT_PROGRAM_OR_INSTALLATION_UNAVAILABLE','MCFT_I1_CURRENT_CALENDAR_OBSERVATION_UNAVAILABLE','MCFT_I1_CURRENT_POST_SETTLEMENT_SCIENTIFIC_METHOD_UNAVAILABLE','MCFT_I1_CURRENT_CROP_STAGE_KC_UNAVAILABLE','MCFT_I1_ACTUAL_SAMPLE_WINDOW_MISSED','MCFT_I1_CURRENT_RAW_OBSERVATION_UNAVAILABLE','MCFT_I1_BOUNDARY_OR_WINDOW_UNAVAILABLE','MCFT_I1_EXACT_BOUNDARY_UNAVAILABLE','MCFT_I1_SOURCE_CLOSED','MCFT_I1_SOURCE_AUTHORIZATION_WINDOW_ENDED','MCFT_I1_HOST_NOT_CURRENT','MCFT_I1_ROOT_SOURCE_NOT_CURRENT','MCFT_I1_CURRENT_MODELED_SEASON_PROOF_UNAVAILABLE','MCFT_I1_CURRENT_POST_SETTLEMENT_RAW_OBSERVATION_UNAVAILABLE','MCFT_I1_SOURCE_COMMIT_NOT_BEFORE_CLOSE']);
const ms=x=>Number.isSafeInteger(x)&&x>=0;
function retainTiming(x,plan){
 const h=hour(x.logical),start=x.started_at_ms,end=x.observed_at_ms,elapsed=x.elapsed_ms,phases=x.phases;
 if(x.program_fact_id!==plan||x.test_only!==true||!ordinal(x.cycle_ordinal)||h===null||!ms(start)||start<h-300000||start>=h||!ms(end)||end<start||!ms(elapsed)||elapsed>86400000||!ms(x.remaining_ms)||x.remaining_ms!==Math.max(0,h-end)||!phases||typeof phases!=='object'||Array.isArray(phases))return null;
 const entries=Object.entries(phases);if(entries.some(([k,v])=>!retainPhases.has(k)||!ms(v)||v>elapsed)||entries.reduce((a,[,v])=>a+v,0)>elapsed)return null;
 let root_ack=null;const r=x.root_ack,s=x.source_ack_at_ms;
 if(r!==null){if(!r||typeof r!=='object'||Array.isArray(r)||!ms(r.observed_at_ms)||!ms(r.commit_ack_at_ms)||r.observed_at_ms<h-300000||r.observed_at_ms>r.commit_ack_at_ms||r.commit_ack_at_ms>end||!Object.hasOwn(phases,'root_observation_emit_ack'))return null;root_ack={observed_at_ms:r.observed_at_ms,commit_ack_at_ms:r.commit_ack_at_ms};}
 if(s!==null&&(!ms(s)||s<start||s>end||!Object.hasOwn(phases,'source_commit_ack')||!root_ack||s<root_ack.commit_ack_at_ms))return null;
 if(!(x.outcome==='HOLD'&&retainReasons.has(x.reason)||x.outcome==='EXCEPTION'&&x.reason===null||x.outcome==='PRECOMMIT_RETURNED'&&x.reason==='MCFT_I1_WAIT_FOR_ACTUAL_CLOSED_HOUR'&&root_ack&&s!==null&&s<h&&root_ack.commit_ack_at_ms<h))return null;
 return {logical_hour_ms:h,cycle_ordinal:x.cycle_ordinal,started_at_ms:start,observed_at_ms:end,elapsed_ms:elapsed,remaining_ms:x.remaining_ms,phases:Object.fromEntries(entries),root_ack,source_ack_at_ms:s,outcome:x.outcome,reason:x.reason,diagnostic_only:true,independent_fact_proof:false};
}
const adrStagePhases=new Set(['permit','program','boundary','direct_read','direct_current','world_record','world_current','standard_reference','standard_current','resolver','final_current','result']);
const adrStageReasons=new Set(['I1_SCIENCE_CURRENT_SETTLED_STAGE_PROOF_NOT_CURRENT','I1_SCIENCE_WRONG_STAGE_SCOPE','I1_SCIENCE_STAGE_READ_IN_PROGRESS','I1_SCIENCE_SOURCE_CLEARED','I1_SCIENCE_STAGE_SOURCE_UNAVAILABLE','UNAVAILABLE','STAGE_KC_READY','I1_SCIENCE_OWNER_PERMIT_NOT_CURRENT','I1_SCIENCE_CURRENT_PROGRAM_OR_BOUNDARY_MISMATCH','I1_SCIENCE_DIRECT_MODELED_PHENOLOGY_NOT_CURRENT','I1_SCIENCE_DIRECT_RETAINED_WORLD_NOT_CURRENT','I1_SCIENCE_DIRECT_STANDARD_REFERENCE_NOT_CURRENT','I1_SCIENCE_DIRECT_STAGE_OR_REVIEWED_KC_UNRESOLVED']);
function adrTiming(x,plan,stage,whole=false){
 const h=hour(x.logical_time),t=x.observed_at_ms,e=x.elapsed_ms;
 if(!scoped(x,plan)||x.program_fact_id!==plan||x.action_authority!==false||h===null||!ms(t)||!ms(e)||e<1000||e>86400000)return null;
 const phases=stage?x.phases_ms:{parallel_thermal_phenotype:x.parallel_thermal_phenotype_ms,identity:x.identity_ms,final_current:x.final_current_ms};
 if(!phases||typeof phases!=='object'||Array.isArray(phases)||stage&&!adrStageReasons.has(x.status)||!stage&&typeof x.current!=='boolean')return null;
 const entries=Object.entries(phases),allowed=whole?new Set(['derive_read','final_proof']):stage?adrStagePhases:new Set(['parallel_thermal_phenotype','identity','final_current']);
 if(entries.some(([k,v])=>!allowed.has(k)||!ms(v)||v>e)||entries.reduce((a,[,v])=>a+v,0)>e)return null;
 return {logical_hour_ms:h,observed_at_ms:t,elapsed_ms:e,phases_ms:Object.fromEntries(entries),...(stage?{status:x.status}:{current:x.current}),diagnostic_only:true,independent_fact_proof:false};
}
const latest=m=>[...m.entries()].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0).at(-1)??null;
const summary=m=>{const x=latest(m);return {distinct_hours:m.size,last_logical_hour_ms:x?.[0]??null,last_marker_at_ms:x?.[1]??null};};
const pin=(m,k,v)=>{if(!m.has(k))m.set(k,v);else if(m.get(k)!==v)return false;return true;};
// Passive source/host wall start and monotonic completion. Pending is an
// observed unmatched START, not proof of a stalled call or physical work.
const thermalRunKeys=new Set(['roles','context','anchor','retained','publish_total','after']);
const thermalDayKeys=new Set(['claim','telemetry_0','telemetry_1','telemetry_2','telemetry_3','binding','day','reader']);
const thermalHostKeys=new Set(['historical_current','thermal_refresh','workers']);
function thermalTrace(x,plan,host,end){
 if(x.program_fact_id!==plan||x.test_only!==true||!ordinal(x.seq)||!ms(x.started_at_ms)||!host&&typeof x.publish!=='boolean')return null;
 const base={started_at_ms:x.started_at_ms,diagnostic_only:true,independent_fact_proof:false};
 if(!end)return base;
 if(!ms(x.observed_at_ms)||x.observed_at_ms<x.started_at_ms||!ms(x.elapsed_ms)||x.elapsed_ms>86400000||!x.phases||typeof x.phases!=='object'||Array.isArray(x.phases)||!(host?['HOLD','RETURNED']:['HOLD','CURRENT']).includes(x.result))return null;
 const entries=Object.entries(x.phases),allowed=host?thermalHostKeys:thermalRunKeys;
 if(entries.some(([k,v])=>!allowed.has(k)||!ms(v))||entries.reduce((a,[,v])=>a+v,0)>x.elapsed_ms)return null;
 const out={...base,observed_at_ms:x.observed_at_ms,elapsed_ms:x.elapsed_ms,phases:Object.fromEntries(entries),result:x.result};
 if(host)return out;
 if(![x.initial,x.final].every(n=>n===null||ms(n)&&n<=732)||((x.initial===null)!==(x.final===null))||x.initial!==null&&(x.final<x.initial||x.final-x.initial>8)||!x.day_phases||typeof x.day_phases!=='object'||Array.isArray(x.day_phases))return null;
 const {attempts=0,completed=0,...rest}=x.day_phases,day=Object.entries(rest);
 if(!ms(attempts)||attempts>8||!ms(completed)||completed>attempts||x.initial!==null&&x.final-x.initial!==completed||day.some(([k,v])=>!thermalDayKeys.has(k)||!ms(v))||day.reduce((a,[,v])=>a+v,0)>x.elapsed_ms)return null;
 return {...out,initial:x.initial,final:x.final,day_phases:{attempts,completed,...Object.fromEntries(day)}};
}
const contextStatuses=new Set(['I1_SCIENCE_CLOSED_HOUR_OR_OWNER_NOT_CURRENT','I1_SCIENCE_STAGE_READ_IN_PROGRESS',
 'I1_SCIENCE_EXACT_PUBLISHED_PAIR_REQUIRED','I1_SCIENCE_CLOSED_HOUR_SOURCE_NOT_APPROVED_WORLD',
 'I1_SCIENCE_OWNER_OR_SOURCE_EXPIRED','I1_SCIENCE_EXACT_PUBLISHED_PAIR_NOT_CURRENT',
 'I1_SCIENCE_SOURCE_CHANGED','I1_SCIENCE_CONTEXT_SOURCE_UNAVAILABLE','I1_SCIENCE_DIRECT_MODELED_PHENOLOGY_NOT_CURRENT',
 'I1_SCIENCE_DIRECT_STANDARD_REFERENCE_NOT_CURRENT','I1_SCIENCE_DIRECT_STAGE_OR_REVIEWED_KC_UNRESOLVED',
 'CONTEXT_READY','CONTEXT_RECHECK_FAILED','CONTEXT_OTHER_HOLD','CONTEXT_EXCEPTION']);
const callbackStatuses=new Set(['READY_BINDING_REJECTED','READY_OBSERVATION_UNAVAILABLE',
 'READY_CALLBACK_INVOKED','READY_UNCHANGED','READY_CALLBACK_UNAVAILABLE']);
export function observedPostSettlementProgressV1(log,planId){
 if(typeof planId!=='string'||!planId.length)return null;
 const handoff=[];
 const thermal=new Map(),climate=new Map(),precommit=new Map(),pairs=new Map(),effects=new Map(),retainAttempts=new Map();
 const activity={writer:{start:null,end:null},reader:{start:null,end:null},host:{start:null,end:null}};
 let sourceStatus=null,conflict=false,adrStage=null,adrEvidence=null,adrWhole=null,harvestNegativeCount=0;
 const mark=(m,k,v)=>{if(!pin(m,k,v))conflict=true;};
 for(const line of String(log??'').split('\n')){
  const i=line.indexOf(' ');if(i<1)continue;const marker=line.slice(0,i);
  if(!['LOCAL_I1_CONTEXT_RESULT','GENERIC_POST_SETTLEMENT_MODELED_THERMAL_DAY_RETAINED','GENERIC_STANDARD_MODEL_CLIMATE_REFERENCE_RETAINED',
    'D23_NATIVE_SOURCE_PRECOMMITTED','D23_NORMAL_HOST_NATIVE_PAIR_RETAINED','D23_WORLD_SOURCE_STATUS','D23_SIMULATED_WORLD_EFFECT_RETAINED','D23_ROOTZONE_RETAIN_TIMING','LOCAL_ADR_DIRECT_STAGE_TIMING','LOCAL_ADR_DIRECT_EVIDENCE_TIMING','LOCAL_ADR_SETTLED_STAGE_READ_TIMING','LOCAL_A_HARVEST_QUALIFICATION_DIAGNOSTIC','LOCAL_MCFT_THERMAL_SOURCE_START','LOCAL_MCFT_THERMAL_SOURCE_END','LOCAL_MCFT_THERMAL_HOST_START','LOCAL_MCFT_THERMAL_HOST_END'].includes(marker))continue;
  try{
   const x=JSON.parse(line.slice(i+1));if(!x||typeof x!=='object'||Array.isArray(x))continue;
   if(marker==='LOCAL_I1_CONTEXT_RESULT'){
    const h=hour(x.logical_time);
    if(x.program_fact_id!==planId||x.test_only!==true||x.action_authority!==false||h===null||
       !ms(x.observed_at_ms)||x.observed_at_ms<h||
       !(typeof x.fresh==='boolean'?contextStatuses.has(x.status):x.fresh===null&&callbackStatuses.has(x.status)))continue;
    // Preserve the first handoff and the most recent events without exposing IDs or payloads.
    if(handoff.length===16)handoff.splice(4,1);
    handoff.push({logical_hour_ms:h,observed_at_ms:x.observed_at_ms,status:x.status,fresh:x.fresh,diagnostic_only:true});
   }else if(marker.startsWith('LOCAL_MCFT_THERMAL_')){
    const host=marker.includes('_HOST_'),end=marker.endsWith('_END'),v=thermalTrace(x,planId,host,end),lane=activity[host?'host':x.publish?'writer':'reader'],key=end?'end':'start';
    if(v&&(!lane[key]||v.started_at_ms>lane[key].view.started_at_ms||v.started_at_ms===lane[key].view.started_at_ms&&x.seq>=lane[key].seq))lane[key]={seq:x.seq,view:v};
   }else if(marker==='LOCAL_A_HARVEST_QUALIFICATION_DIAGNOSTIC'){
    // Only a bounded unscoped diagnostic count; no new qualification or fact.
    if(x.reason==='CURRENT_INDEPENDENT_PHENOLOGY_EXPLICITLY_FALSE'&&x.current_independent_phenology_false===true&&x.no_pin_or_refresh===true&&x.test_only===true&&x.diagnostic_only===true&&x.independent_work_outcome_proof===false)harvestNegativeCount=Math.min(10000,harvestNegativeCount+1);
   }else if(marker==='LOCAL_ADR_DIRECT_STAGE_TIMING'||marker==='LOCAL_ADR_DIRECT_EVIDENCE_TIMING'||marker==='LOCAL_ADR_SETTLED_STAGE_READ_TIMING'){const whole=marker==='LOCAL_ADR_SETTLED_STAGE_READ_TIMING',stage=marker==='LOCAL_ADR_DIRECT_STAGE_TIMING'||whole,v=adrTiming(x,planId,stage,whole);if(v){if(whole){if(!adrWhole||v.observed_at_ms>=adrWhole.observed_at_ms)adrWhole=v;}else if(stage&&(!adrStage||v.observed_at_ms>=adrStage.observed_at_ms))adrStage=v;else if(!stage&&(!adrEvidence||v.observed_at_ms>=adrEvidence.observed_at_ms))adrEvidence=v;}}else if(marker==='D23_ROOTZONE_RETAIN_TIMING'){
    const v=retainTiming(x,planId);if(v){const k=[v.logical_hour_ms,v.cycle_ordinal,v.started_at_ms].join(':');const prior=retainAttempts.get(k);if(!prior)retainAttempts.set(k,v);else if(JSON.stringify(prior)!==JSON.stringify(v))conflict=true;}
   }else if(marker==='GENERIC_POST_SETTLEMENT_MODELED_THERMAL_DAY_RETAINED'){
    const d=day(x.logical_day),observed=iso(x.actual_observed_at),retained=iso(x.actual_retained_at);
    if(x.program_fact_id===planId&&x.test_only===true&&x.actual_field_date===false&&d!==null&&observed!==null&&retained!==null&&retained>=observed)mark(thermal,d,retained);
   }else if(marker==='GENERIC_STANDARD_MODEL_CLIMATE_REFERENCE_RETAINED'){
    const h=hour(x.logical_time),retained=iso(x.actual_retained_at);
    if(x.program_fact_id===planId&&x.test_only===true&&x.actual_weather_observed===false&&h!==null&&retained!==null&&retained<h)mark(climate,h,retained);
   }else if(marker==='D23_NATIVE_SOURCE_PRECOMMITTED'){
    const h=hour(x.logical),observed=iso(x.actual_observation),ack=iso(x.actual_observation_commit_ack),retained=iso(x.actual_source_commit_ack);
    if(scoped(x,planId)&&ordinal(x.cycle_ordinal)&&h!==null&&observed!==null&&ack!==null&&retained!==null&&observed>=h-300000&&observed<=ack&&ack<=retained&&retained<h)mark(precommit,h,retained);
   }else if(marker==='D23_NORMAL_HOST_NATIVE_PAIR_RETAINED'){
    const h=hour(x.logical),published=iso(x.actual_published_at);
    if(scoped(x,planId)&&ordinal(x.cycle_ordinal)&&h!==null&&published!==null&&published>=h)mark(pairs,h,published);
   }else if(marker==='D23_WORLD_SOURCE_STATUS'){
    const h=hour(x.logical),t=iso(x.at);
    // Existing status marker is process-local and lacks a plan identity.
    // Expose only known reason enums, not arbitrary status strings.
    if(h!==null&&t!==null&&ordinal(x.cycle_ordinal)&&(x.status==='HOLD'&&reasons.has(x.reason)||x.status==='NATIVE_PAIR_RETAINED'&&x.reason===null)&&(!sourceStatus||t>=sourceStatus.observed_at_ms))
     sourceStatus={status:x.status,reason:x.reason??null,observed_at_ms:t,logical_hour_ms:h,cycle_ordinal:x.cycle_ordinal,scope_confirmed:false};
   }else{
    const h=hour(x.logical),t=iso(x.actual_observed_at);
    // Existing effect marker also has no plan ID. Count only markers in an
    // already observed exact-plan closed hour; never emit receipt identity.
    if(x.test_only===true&&ordinal(x.cycle_ordinal)&&h!==null&&t!==null&&t>=h&&typeof x.receipt==='string'&&/^sim-[a-f0-9]{64}$/.test(x.receipt))mark(effects,x.receipt,h);
   }
  }catch{/* malformed/private payloads never echoed */}
 }
 const lastAttempt=[...retainAttempts.values()].sort((a,b)=>a.observed_at_ms-b.observed_at_ms).at(-1)??null;
 const thermalActivity=Object.fromEntries(Object.entries(activity).map(([k,v])=>[k,{latest_start:v.start?.view??null,latest_end:v.end?.view??null,pending:!!v.start&&(!v.end||v.start.view.started_at_ms>v.end.view.started_at_ms||v.start.view.started_at_ms===v.end.view.started_at_ms&&v.start.seq!==v.end.seq),diagnostic_only:true}]));
 const lastDay=latest(thermal),pairedEffects=[...effects.values()].filter(h=>pairs.has(h));
 return {test_only:true,production_hold:true,physical_execution:false,diagnostic_only:true,independent_fact_proof:false,conflicting_duplicate_marker:conflict,
  thermal:{distinct_logical_days:thermal.size,last_logical_day:lastDay?.[0]??null,last_marker_at_ms:lastDay?.[1]??null},
  climate:summary(climate),rootzone_precommit:summary(precommit),native_pair:summary(pairs),
  ...(handoff.length?{science_handoff:handoff}:{}),thermal_activity:thermalActivity,rootzone_retain_timing:{attempt_count:retainAttempts.size,latest:lastAttempt},adr_direct_stage_timing:adrStage,adr_direct_evidence_timing:adrEvidence,adr_settled_stage_read_timing:adrWhole,harvest_negative_qualification_unscoped:{observed_count_capped:harvestNegativeCount,scope_confirmed:false,diagnostic_only:true,independent_work_outcome_proof:false},source_status_unscoped:sourceStatus,water_effect_markers_in_scoped_hours:pairedEffects.length};
}
