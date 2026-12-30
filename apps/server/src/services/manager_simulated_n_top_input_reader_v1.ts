// TEST_ONLY FOP input composition. Current admitted raw facts determine when
// the existing N reference can be evaluated; no fixture date or device name.
// This does not establish scientific qualification or an application schedule.
import type {PoolClient} from 'pg';
import {digest,sha256} from '../domain/field/soil_csv_p2_v1.js';
import type {ScenarioNTopEvidenceV1} from '../domain/program/manager_autonomous_native_checkpoint_store_v1.js';
import {simulatedScenarioCalendarDigestV1,validateSimulatedScenarioHistoryIntegrityV1,type SimulatedScenarioCalendarV1,type SimulatedScenarioHistoryV1,type SimulatedScenarioAdmissionV1} from './manager_simulated_scenario_calendar_v1.js';
import {validateObservedSimulatedMeasureReceiptIntegrityV1,type ObservedSimulatedMeasureReceiptV1} from './manager_simulated_measure_receipt_v1.js';
import type {ProductionScienceReaderV1} from '../domain/decision/manager_production_science_v1.js';

// Independent synthetic test context; a caller cannot infer regional method
// applicability, complete nutrient ledger or fertilizer label from raw Nmin.
export type SimulatedNTopReferenceContextV1={
 test_only:true;source_lane:'SIMULATED_DEV_ONLY';production_hold:true;physical_execution:false;action_authority:false;
 site:{region:'NL';reference_applicability:'MAIZE_BROADCAST_REFERENCE_CONFIRMED'};
 fertilizer:{product_label:string;form:'MINERAL_SINGLE_N';n_mass_pct:number;p2o5_mass_pct:0;k2o_mass_pct:0;effective_n_fraction:1};
 credit_history:{basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA';complete:true;excludes_sampled_n:true;residual_n_kg_ha:0;other_committed_effective_n_kg_ha:0};
 sample_support:{scope:SimulatedScenarioCalendarV1['scope'];program_fact_id:string;calendar_sha256:string;device_id:string;
  semantics:'INDEPENDENT_TEST_ONLY_N_SAMPLE_SUPPORT';test_only:true;source_lane:'SIMULATED_DEV_ONLY';production_hold:true;physical_execution:false;action_authority:false;
  representative:true;method:'DIRECT_MODELED_SOIL_SAMPLE';approved_at_ms:number;valid_until_ms:number;content_sha256:string};
};
type Input=NonNullable<Awaited<ReturnType<ProductionScienceReaderV1>>>;
type Ref={fact_id:string;content_sha256:string};
type Signed<T>=T&Ref;
type Ports={
 db:Pick<PoolClient,'query'>;calendar:SimulatedScenarioCalendarV1;history:SimulatedScenarioHistoryV1;previous_work:ObservedSimulatedMeasureReceiptV1[];
 planned_area_ha:number;wall_now_ms:number;valid_until_ms:number;reference_context:SimulatedNTopReferenceContextV1;
};
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,source_lane:'SIMULATED_DEV_ONLY'} as const;
const rawMetrics={
 stage:[['leaf_collar_count','count'],['exceptionally_cold_wet_spring','bool'],['low_mineralization_concern','bool']],
 sample:[['sample_nmin','kg_N/ha'],['sample_depth_top','cm'],['sample_depth_bottom','cm'],['sample_row_distance','cm']],
 access:[['n_top_trafficable','bool']],
 weather:[['n_top_weather_access','bool'],['n_top_window_start','epoch_ms'],['n_top_window_end','epoch_ms']]
} as const;
type Group=keyof typeof rawMetrics;
const number=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const ref=(r:Ref)=>({fact_id:r.fact_id,content_sha256:r.content_sha256});
const observationRef=(a:SimulatedScenarioAdmissionV1)=>({fact_id:a.source_event_ref,content_sha256:a.admission_sha256});
export async function readManagerSimulatedNTopInputsV1(i:Ports):Promise<{key:string;issued_at:string;inputs:Input['inputs'];selection:Input['selection'];evidence:ScenarioNTopEvidenceV1}|null>{
 const {calendar:c,history:h,reference_context:x,wall_now_ms:now,valid_until_ms:until}=i;
 if(c.crop_code!=='CORN'||!validateSimulatedScenarioHistoryIntegrityV1(c,h)||!h.admissions.some(a=>a.kind==='SOWING_RECEIPT')||
 !Number.isSafeInteger(now)||!Number.isSafeInteger(until)||now>=until||!number(i.planned_area_ha)||i.planned_area_ha<=0||
 x?.test_only!==true||x.source_lane!=='SIMULATED_DEV_ONLY'||x.production_hold!==true||x.physical_execution!==false||x.action_authority!==false||
 x.site?.region!=='NL'||x.site.reference_applicability!=='MAIZE_BROADCAST_REFERENCE_CONFIRMED'||
 x.sample_support?.representative!==true||x.sample_support.method!=='DIRECT_MODELED_SOIL_SAMPLE'||
 x.fertilizer?.form!=='MINERAL_SINGLE_N'||typeof x.fertilizer.product_label!=='string'||!x.fertilizer.product_label.trim()||!number(x.fertilizer.n_mass_pct)||x.fertilizer.n_mass_pct<=0||x.fertilizer.n_mass_pct>100||x.fertilizer.p2o5_mass_pct!==0||x.fertilizer.k2o_mass_pct!==0||x.fertilizer.effective_n_fraction!==1||
 x.credit_history?.basis!=='BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA'||x.credit_history.complete!==true||x.credit_history.excludes_sampled_n!==true||x.credit_history.residual_n_kg_ha!==0||x.credit_history.other_committed_effective_n_kg_ha!==0)return null;
 const support=x.sample_support,{content_sha256,...supportBody}=support;
 if(content_sha256!==digest(supportBody)||support.semantics!=='INDEPENDENT_TEST_ONLY_N_SAMPLE_SUPPORT'||digest(support.scope)!==digest(c.scope)||
 support.program_fact_id!==c.program_fact_id||support.calendar_sha256!==simulatedScenarioCalendarDigestV1(c)||support.test_only!==true||support.source_lane!=='SIMULATED_DEV_ONLY'||support.production_hold!==true||support.physical_execution!==false||support.action_authority!==false||
 !Number.isSafeInteger(support.approved_at_ms)||support.approved_at_ms>now||!Number.isSafeInteger(support.valid_until_ms)||support.valid_until_ms<=now||support.valid_until_ms>until)return null;
 const day=h.admissions.at(-1)?.modeled_day;if(!day)return null;
 const selected={} as Record<Group,{a:SimulatedScenarioAdmissionV1;values:Map<string,unknown>}>;
 for(const g of Object.keys(rawMetrics) as Group[]){
  const metrics=rawMetrics[g];
  const bindings=c.bindings.filter(b=>metrics.every(([m,u])=>b.observations.some(x=>x.metric===m&&x.unit===u)));
  // No guessing which device or support domain is representative.
  if(bindings.length!==1)return null;
  const b=bindings[0];
  const a=h.admissions.filter(a=>a.kind==='OBSERVATION'&&a.modeled_day===day&&a.device_id===b.device_id).at(-1);
  if(!a||a.primary_metric!==metrics[0][0]||a.wall_observed_at_ms>now||now-a.wall_observed_at_ms>=b.max_age_ms)return null;
  const bound=(await i.db.query('SELECT tenant_id,field_id,device_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2',[c.scope.tenant_id,b.device_id])).rows;
  if(bound.length!==1||bound[0].tenant_id!==c.scope.tenant_id||bound[0].device_id!==b.device_id||bound[0].field_id!==c.scope.field_id||Number(bound[0].bound_ts_ms)!==a.device_bound_at_ms)return null;
  const rows=(await i.db.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[a.raw_refs.map(r=>r.split(':')[0])])).rows;
  const values=new Map<string,unknown>();
  for(const [metric,unit] of metrics){
   const rr=rows.filter(r=>{const j=r.record_json,p=j?.payload,id=sha256([c.scope.tenant_id,b.device_id,metric,a.wall_observed_at_ms].join('|'));return r.fact_id==='raw_'+id&&r.source===b.source&&j?.type==='raw_telemetry_v1'&&j.schema_version===1&&j.entity?.tenant_id===c.scope.tenant_id&&j.entity?.device_id===b.device_id&&p?.source===b.source&&p.source_lane==='SIMULATED_DEV_ONLY'&&p.is_simulated===true&&p.formal_eligible===false&&p.evidence_level==='DEBUG'&&p.telemetry_id===id&&p.ts_ms===a.wall_observed_at_ms&&Date.parse(j.occurred_at)===p.ts_ms&&p.metric===metric&&p.unit===unit&&a.raw_refs.includes(r.fact_id+':'+digest([p.value,unit,a.wall_observed_at_ms]));});
   if(rr.length!==1||metric===metrics[0][0]&&rr[0].fact_id!==a.primary_raw_fact_id)return null;values.set(metric,rr[0].record_json.payload.value);
  }
  selected[g]={a,values};
 }
 const {stage:st,sample:lab,access:ac,weather:we}=selected;
 if(new Set(Object.values(selected).map(v=>v.a.source_event_ref)).size!==4||lab.a.device_id!==support.device_id||lab.a.wall_observed_at_ms<support.approved_at_ms)return null;
 const collars=st.values.get('leaf_collar_count'),n=lab.values.get('sample_nmin'),top=lab.values.get('sample_depth_top'),bottom=lab.values.get('sample_depth_bottom'),distance=lab.values.get('sample_row_distance');
 const start=we.values.get('n_top_window_start'),end=we.values.get('n_top_window_end');
 if(collars!==3&&collars!==4||st.values.get('exceptionally_cold_wet_spring')!==true||st.values.get('low_mineralization_concern')!==true||
 !number(n)||n<0||top!==0||bottom!==60||!number(distance)||distance<15||distance>20||
 ac.values.get('n_top_trafficable')!==true||we.values.get('n_top_weather_access')!==true||!number(start)||!number(end)||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=end||end<=now)return null;
 const bases=i.previous_work.filter(r=>r.prepared.kind==='BASE_FERTILIZATION');
 if(bases.length!==1)return null;
 const base=bases[0], prior=h.admissions.find(a=>a.device_id===base.prepared.device_id&&a.wall_observed_at_ms===base.simulated_observed_at_ms&&base.simulated_receipt_refs.every(r=>a.raw_refs.includes(r)));
 if(!validateObservedSimulatedMeasureReceiptIntegrityV1(base)||!prior||base.prepared.program_fact_id!==c.program_fact_id||base.simulated_observed_at_ms>=lab.a.wall_observed_at_ms||prior.modeled_day>day)return null;
 const [rawId,rawHash]=base.simulated_receipt_refs[0].split(':');
 const {tenant_id,project_id,group_id,field_id}=c.scope,fieldScope={tenant_id,project_id,group_id,field_id};
 const issued=Math.max(...Object.values(selected).map(v=>v.a.wall_observed_at_ms));
 const fact=<T extends Record<string,unknown>>(name:string,ts:number,more:T):Signed<T&{scope:typeof fieldScope;season_id:string;issued_at:string}>=>{
  const body={scope:fieldScope,season_id:c.scope.season_id,issued_at:new Date(ts).toISOString(),...more};
  const f={...body,fact_id:'fop-ntop-'+name+'-'+digest([c.program_fact_id,body]).slice(0,48)};
  return {...f,content_sha256:digest(f)};
 };
 const stage=fact('stage',st.a.wall_observed_at_ms,{phase:'V3_V4',exceptionally_cold_wet_spring:true,low_mineralization_concern:true,independent_raw_ref:st.a.primary_raw_fact_id});
 const soil=fact('soil',lab.a.wall_observed_at_ms,{analyte:'NMIN_N',unit:'kg_N/ha',depth_top_cm:0,depth_bottom_cm:60,value:n,sampled_at:new Date(lab.a.wall_observed_at_ms).toISOString(),timing_support:'V3_V4_15_20_CM_FROM_ROW',representative:true,independent_raw_ref:lab.a.primary_raw_fact_id,independent_sample_support_sha256:support.content_sha256});
 const credits=fact('credits',issued,{...x.credit_history,prior_base_receipt_id:base.receipt_id,soil_ref:soil.fact_id});
 const inputs={site:fact('site',issued,x.site),stage,soil,credits,fertilizer:fact('label',issued,x.fertilizer)};
 const selection=Object.entries(inputs).map(([name,r])=>({role:'nitrogen.'+name,ref:r.fact_id,sha256:r.content_sha256}));
 const scope=c.scope,pins={...flags,scope,program_fact_id:c.program_fact_id,crop_code:'CORN' as const,modeled_day:day,calendar_sha256:simulatedScenarioCalendarDigestV1(c),valid_until_ms:Math.min(until,support.valid_until_ms)};
 const evidence:ScenarioNTopEvidenceV1={
 stage:{...pins,ref:ref(stage),observed_at_ms:st.a.wall_observed_at_ms,method:'DIRECT_LEAF_COLLAR_COUNT',leaf_collars:collars,phase:'V3_V4',exceptionally_cold_wet_spring:true,low_mineralization_concern:true,independent_observation_ref:st.a.source_event_ref,observation_unit:'count'},
 sample:{...pins,ref:ref(soil),observed_at_ms:lab.a.wall_observed_at_ms,method:'DIRECT_MODELED_SOIL_SAMPLE',analyte:'NMIN_N',unit:'kg_N/ha',depth_top_cm:0,depth_bottom_cm:60,distance_from_row_cm:distance,representative:true,phase_at_sampling:'V3_V4',value:n,independent_observation_ref:lab.a.source_event_ref},
 credits:{...pins,ref:ref(credits),observed_at_ms:issued,...x.credit_history,soil_sample_ref:ref(soil),entries:[{source_ref:{fact_id:base.receipt_id,content_sha256:digest(base)},verification_ref:{fact_id:rawId,content_sha256:rawHash},modeled_day:prior.modeled_day,observed_at_ms:base.simulated_observed_at_ms,kind:'BASE_N',simulated_base_receipt_id:base.receipt_id,disposition:'IN_SAMPLE_EXCLUDED',effective_n_kg_ha:base.simulated_observed_quantity*x.fertilizer.n_mass_pct/100/i.planned_area_ha}]},
 access:{...pins,ref:{fact_id:we.a.primary_raw_fact_id,content_sha256:we.a.admission_sha256},observed_at_ms:we.a.wall_observed_at_ms,field_access:'ACCESS_REVIEW_AVAILABLE',weather_access:'WEATHER_REVIEW_AVAILABLE',operation:'N_TOP_REVIEW_ONLY',windows:[{start_ms:start,end_ms:end}],field_access_ref:observationRef(ac.a),weather_ref:observationRef(we.a)}
 };
 return {key:digest([selection,evidence]),issued_at:new Date(issued).toISOString(),inputs:{nitrogen:inputs},selection,evidence};
}
