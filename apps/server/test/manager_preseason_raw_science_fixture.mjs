import assert from 'node:assert/strict';
import {digest,sha256} from '../src/domain/field/soil_csv_p2_v1.ts';

// Isolation fixture only. No device sends a stage, sowing window, Nmin result,
// or dose. The test's provider/lab/site lane supplies independent synthetic
// evidence; raw probes supply only timestamped observations.
// A reviewed density/depth-only PDF cannot grant a timing method.
export function createPreseasonRawScienceFixture({A,profile,query,expires,restoredTestState=null}){
 const scope={tenant_id:profile.scope.tenant_id,project_id:profile.scope.project_id,group_id:profile.scope.group_id,field_id:A};
 const keys=Object.keys(scope),device='TEST_ONLY-seedbed-scenario-probe',history=new Map();let latest=null;
 const now=()=>Date.now(), hour=3600000;
 const exactScope=x=>keys.every(k=>x?.[k]===scope[k]);
 const time=x=>typeof x==='string'&&new Date(x).toISOString()===x;
 const pin=(role,x)=>({role,ref:x.fact_id,sha256:x.content_sha256});
 function readRecord(id){return query('SELECT record_json FROM public.facts WHERE fact_id=$1',[id]).then(r=>{assert.equal(r.rows.length,1);return r.rows[0].record_json;});}
 async function observation({fact_id,ts_ms}){
  assert(Number.isSafeInteger(ts_ms)&&ts_ms<=now());
  const r=await readRecord(fact_id),o=r.payload;
  assert.equal(r.type,'device_observation_v1');assert(exactScope(r.entity));
  assert.equal(r.entity.device_id,device);assert.equal(o.metric,'soil_temperature');assert.equal(o.unit,'°C');
  assert.equal(o.source_lane,'SIMULATED_DEV_ONLY');assert.equal(o.is_simulated,true);assert.equal(o.formal_eligible,false);assert.equal(o.observed_at_ts_ms,ts_ms);
  assert(Number.isFinite(o.value)&&o.value>=-30&&o.value<=60&&o.quality_flags.includes('OK'));
  const raw=await readRecord(o.source_fact_id),rp=raw.payload,telem=sha256([scope.tenant_id,device,o.metric,ts_ms].join('|'));
  assert.equal(raw.type,'raw_telemetry_v1');assert.equal(raw.entity.tenant_id,scope.tenant_id);assert.equal(raw.entity.device_id,device);
  assert.equal(rp.metric,o.metric);assert(['°C','C','celsius','℃'].includes(rp.unit));assert.equal(rp.value,o.value);assert.equal(rp.ts_ms,ts_ms);assert.equal(rp.telemetry_id,telem);
  assert.equal(rp.source_lane,'SIMULATED_DEV_ONLY');assert.equal(rp.is_simulated,true);assert.equal(rp.formal_eligible,false);
  assert.equal(o.source_fact_id,'raw_'+telem);assert.equal(fact_id,'obs_'+sha256([scope.tenant_id,A,device,o.metric,ts_ms,o.source_fact_id].join('|')));
  const b=(await query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2',[scope.tenant_id,device])).rows;
  assert(b.length===1&&b[0].field_id===A&&Number(b[0].bound_ts_ms)<=ts_ms);
  return {fact_id,ts_ms,value:o.value,content_sha256:digest(r),raw_ref:o.source_fact_id,raw_sha256:digest(raw)};
 }
 async function activateRaw(program,{current,previous}){
  const p=program.payload;
  assert(exactScope(p)&&p.crop_code==='CORN'&&p.status==='DRAFT'&&!p.manager_reported_sowing);
  assert(time(expires)&&Date.parse(expires)>now());
  const [c,prev]=await Promise.all([observation(current),observation(previous)]);
  assert(prev.ts_ms<c.ts_ms&&c.ts_ms-prev.ts_ms<=hour&&now()-c.ts_ms<hour);
  const period=(await query('SELECT start_date::text AS start_date,end_date::text AS end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3',[scope.tenant_id,A,p.season_id])).rows[0];
  assert(period&&new Date(c.ts_ms).toISOString().slice(0,10)>=period.start_date);
  const issued_at=new Date(c.ts_ms).toISOString(), start=new Date(c.ts_ms+15000).toISOString(),end=new Date(c.ts_ms+60*60000).toISOString();
  assert(Date.parse(end)<=Date.parse(expires)&&end.slice(0,10)<=period.end_date);
  const fact=(name,more)=>{const b={scope,season_id:p.season_id,fact_id:'test-preseason-'+p.season_id+'-'+name+'-'+c.ts_ms,issued_at,...more};return {...b,content_sha256:digest(b)};};
  // Independent fixture-only forecast is a separate retained observation lane.
  // Do not substitute the measured soil temperature for a future forecast.
  // The current temperature/trend are an additional conservative readiness
  // veto; the existing evaluator still validates independently forecast values.
  const support=fact('probe-support',{depth_cm:3.5,semantics:'TEST_ONLY_VIRTUAL_SEED_DEPTH',source:'SIMULATED_SETUP_NOT_SENSOR_OUTPUT'});
  const field=fact('field-status',{sowing_observed:'NOT_SOWN',seedbed_fine:true,trafficable:true,moist_seed_zone:true,source:'TEST_ONLY_INDEPENDENT_FIELD_INSPECTION'});
  const forecast=fact('forecast',{evidence_kind:'ISOLATED_FIXTURE',start,end,valid_until:end,depth_cm:3.5,soil_temperature_c:13,previous_soil_temperature_c:12,no_frost_risk:true,no_rain_access_risk:true});
  const site=fact('site',{region:'NL',reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date:period.start_date,season_end_date:period.end_date,texture:'HEAVY_CLAY_LOAM'});
  const qualified=c.value>=10&&c.value>prev.value;
  const condition=qualified?fact('condition',{evidence_kind:'ISOLATED_FIXTURE',start,end,valid_until:end,depth_cm:support.depth_cm,soil_temperature_c:forecast.soil_temperature_c,previous_soil_temperature_c:forecast.previous_soil_temperature_c,seedbed_fine:field.seedbed_fine,trafficable:field.trafficable,moist_seed_zone:field.moist_seed_zone,no_frost_risk:forecast.no_frost_risk,no_rain_access_risk:forecast.no_rain_access_risk,raw_current:pin('current',c),raw_previous:pin('previous',prev),forecast_ref:forecast.fact_id,field_status_ref:field.fact_id}):null;
  // This is the historical independent direct reference shape supported by the
  // existing evaluator. No contemporary lab-method equivalence is implied.
  const nitrogen={
   site:fact('n-site',{region:'NL',reference_applicability:'MAIZE_BROADCAST_REFERENCE_CONFIRMED'}),
   stage:fact('n-stage',{phase:field.sowing_observed==='NOT_SOWN'&&!p.manager_reported_sowing?'PRE_SOWING':null,field_status_ref:field.fact_id}),
   history:fact('n-history',{prior_slurry_m3_ha_year:50,representative_history:true}),
   soil:fact('n-soil-lab',{analyte:'NMIN_N',unit:'kg_N/ha',depth_top_cm:0,depth_bottom_cm:30,value:40,sampled_at:issued_at,timing_support:'SHORTLY_BEFORE_SOWING',representative:true}),
   credits:fact('n-credits',{basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA',excludes_sampled_n:true,complete:true,residual_n_kg_ha:10,other_committed_effective_n_kg_ha:20}),
   fertilizer:fact('n-label',{product_label:'TEST_ONLY 27% N',form:'MINERAL_SINGLE_N',n_mass_pct:27,p2o5_mass_pct:0,k2o_mass_pct:0,effective_n_fraction:1})
  };
  const selection=[pin('sowing.site',site),...(condition?[pin('sowing.conditions.0',condition)]:[]),pin('independent.seed_depth_support',support),pin('independent.seedbed_field_inspection',field),pin('independent.seedbed_forecast',forecast),pin('independent.seed_depth_raw_current',c),pin('independent.seed_depth_raw_previous',prev),...Object.entries(nitrogen).map(([k,v])=>pin('nitrogen.'+k,v))];
  const entry={scope,program_ref:program.fact_id,season_id:p.season_id,issued_at,start,end,expires,inputs:{sowing:{site,conditions:condition?[condition]:[]},nitrogen},selection,trace:{previous:prev,current:c,temperature_veto:qualified?[]:[...(c.value<10?['SOIL_TOO_COLD']:[]),...(c.value<=prev.value?['SOIL_NOT_WARMING']:[])],forecast_ref:pin('forecast',forecast),field_status_ref:pin('field_status',field),support_ref:pin('support',support),test_only:true}};
  latest=digest(selection);history.set(latest,entry);
  return structuredClone(entry.trace);
 }
 if(restoredTestState){assert.equal(restoredTestState.test_only,true);assert(exactScope(restoredTestState.scope));for(const [k,v] of restoredTestState.entries){assert.equal(k,digest(v.selection));assert(exactScope(v.scope));history.set(k,v);}latest=restoredTestState.latest;assert(latest===null||history.has(latest));}
 async function readProductionScienceInputs(a,p,e,_t,mode,pins){
  if(!exactScope(a)||!exactScope(p.payload))return null;
  const baseKey=latest,k=mode==='REPLAY'?digest(pins??[]):baseKey,r=history.get(k);
  if(!r||r.program_ref!==p.fact_id||r.season_id!==p.payload.season_id||p.payload.manager_reported_sowing||e.decision_cutoff<r.issued_at)return null;
  if(mode!=='REPLAY'&&(e.decision_cutoff>=r.end||now()>=Date.parse(expires)))return null;
  let resolved=r;
  // The independently retained forecast covers the entire original window.
  // At each current read take ONLY the remaining subinterval, preserving
  // the original condition hash and source; never extend validity or make
  // a fresh forecast from old sensor inputs. Exact capture/replay pins the
  // narrower derived record separately from the raw provider record.
  if(mode!=='REPLAY'&&e.decision_cutoff>r.start&&r.inputs.sowing.conditions.length===1){
   const original=r.inputs.sowing.conditions[0],{content_sha256,...body}=original;
   assert(e.decision_cutoff<original.end&&e.decision_cutoff>=original.start);
   const clip={...body,fact_id:original.fact_id+'-remaining-'+Date.parse(e.decision_cutoff),start:e.decision_cutoff,retained_condition_ref:original.fact_id,retained_condition_sha256:content_sha256};
   const condition={...clip,content_sha256:digest(clip)};
   const selection=r.selection.map(x=>x.role==='sowing.conditions.0'?pin('sowing.conditions.0',condition):x);
   resolved={...r,inputs:{...r.inputs,sowing:{...r.inputs.sowing,conditions:[condition]}},selection};
   history.set(digest(selection),resolved);
  }
  const verify=()=>{assert.equal(history.get(k),r);if(mode!=='REPLAY')assert(latest===baseKey&&now()<Date.parse(expires)&&now()<Date.parse(r.end));};
  return {inputs:structuredClone(resolved.inputs),selection:structuredClone(resolved.selection),assertCurrent:verify};
 }
 return {activateRaw,readProductionScienceInputs,exportTestState(){return {test_only:true,scope,entries:[...history],latest};}};
}
