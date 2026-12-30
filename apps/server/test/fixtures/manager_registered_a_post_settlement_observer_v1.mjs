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
 'MCFT_I1_BOUNDARY_OR_WINDOW_UNAVAILABLE','MCFT_I1_CURRENT_MODELED_SEASON_PROOF_UNAVAILABLE',
 'MCFT_I1_CURRENT_POST_SETTLEMENT_RAW_OBSERVATION_UNAVAILABLE','MCFT_I1_SOURCE_COMMIT_NOT_BEFORE_CLOSE',
 'MCFT_I1_EFFECT_APPLICATION_PENDING','MCFT_I1_NEXT_ACTUAL_HOUR_NOT_AUTHORIZED','MCFT_I1_PRIOR_EFFECT_OR_NATIVE_PAIR_UNAVAILABLE',
 'MCFT_I1_NEXT_ACTUAL_HOUR_WINDOW_MISSED_OR_NOT_AUTHORIZED','MCFT_I1_ACTUAL_PRE_CLOSE_SOURCE_MISSING',
 'MCFT_I1_POST_WORK_NEW_CLOSED_HOUR_REQUIRED','MCFT_I1_HOURLY_SOURCE_EXPIRED','MCFT_I1_WORLD_SOURCE_UNAVAILABLE',
 // Existing exact native I1 publisher's explicit blocked reasons.
 'MCFT_I1_SOURCE_OR_ENV_UNAVAILABLE','MCFT_I1_DEDICATED_WRITER_REQUIRED','MCFT_I1_ACTUAL_CLOSED_HOUR_REQUIRED',
 'MCFT_I1_RETAINED_EXACT_SOURCE_UNAVAILABLE','MCFT_I1_GENERIC_SOURCE_ADMISSION_INVALID','MCFT_I1_GENERIC_LATEST_WORK_EFFECT_REQUIRED',
 'MCFT_I1_MULTI_CYCLE_SOURCE_ADMISSION_INVALID','MCFT_I1_PREDECESSOR_BUSINESS_EVIDENCE_INVALID','MCFT_I1_PREDECESSOR_SOURCE_NOT_RETAINED',
 'MCFT_I1_PREDECESSOR_NATIVE_PAIR_INVALID','MCFT_I1_PREDECESSOR_EFFECT_INVALID','MCFT_I1_PREDECESSOR_EFFECT_NOT_RETAINED',
 'MCFT_I1_INCOMPLETE_CHAIN','MCFT_I1_CLOSED_HOUR_SOURCE_CONFLICT','MCFT_I1_SOURCE_CHANGED','MCFT_I1_CONTINUATION_GAP',
 'MCFT_I1_PREDECESSOR_NATIVE_PAIR_CHANGED','MCFT_I1_NUMERICAL_SOURCE_UNAVAILABLE','MCFT_I1_PAIR_OR_SOURCE_NOT_CURRENT','MCFT_I1_NATIVE_COMPOSITION_UNAVAILABLE'
]);
const latest=m=>[...m.entries()].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0).at(-1)??null;
const summary=m=>{const x=latest(m);return {distinct_hours:m.size,last_logical_hour_ms:x?.[0]??null,last_marker_at_ms:x?.[1]??null};};
const pin=(m,k,v)=>{if(!m.has(k))m.set(k,v);else if(m.get(k)!==v)return false;return true;};
export function observedPostSettlementProgressV1(log,planId){
 if(typeof planId!=='string'||!planId.length)return null;
 const thermal=new Map(),climate=new Map(),precommit=new Map(),pairs=new Map(),effects=new Map();
 let sourceStatus=null,conflict=false;
 const mark=(m,k,v)=>{if(!pin(m,k,v))conflict=true;};
 for(const line of String(log??'').split('\n')){
  const i=line.indexOf(' ');if(i<1)continue;const marker=line.slice(0,i);
  if(!['GENERIC_POST_SETTLEMENT_MODELED_THERMAL_DAY_RETAINED','GENERIC_STANDARD_MODEL_CLIMATE_REFERENCE_RETAINED',
    'D23_NATIVE_SOURCE_PRECOMMITTED','D23_NORMAL_HOST_NATIVE_PAIR_RETAINED','D23_WORLD_SOURCE_STATUS','D23_SIMULATED_WORLD_EFFECT_RETAINED'].includes(marker))continue;
  try{
   const x=JSON.parse(line.slice(i+1));if(!x||typeof x!=='object'||Array.isArray(x))continue;
   if(marker==='GENERIC_POST_SETTLEMENT_MODELED_THERMAL_DAY_RETAINED'){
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
 const lastDay=latest(thermal),pairedEffects=[...effects.values()].filter(h=>pairs.has(h));
 return {test_only:true,production_hold:true,physical_execution:false,diagnostic_only:true,independent_fact_proof:false,conflicting_duplicate_marker:conflict,
  thermal:{distinct_logical_days:thermal.size,last_logical_day:lastDay?.[0]??null,last_marker_at_ms:lastDay?.[1]??null},
  climate:summary(climate),rootzone_precommit:summary(precommit),native_pair:summary(pairs),
  source_status_unscoped:sourceStatus,water_effect_markers_in_scoped_hours:pairedEffects.length};
}
