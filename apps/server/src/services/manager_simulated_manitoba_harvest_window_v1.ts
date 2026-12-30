// Independent regional technical reference provider. No plan, action, physical
// effects, commercial agronomy or blanket source permission is created here.
import {createHash} from 'node:crypto';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {projectExternalObservedManagerThermalSourceV1} from '../domain/program/manager_season_thermal_progress_v1.js';
import {localDate} from '../domain/program/manager_corn_thermal_adapter_v1.js';
import {SIMULATED_PREHARVEST_RAW_ROLE_METRICS_V1 as PREHARVEST} from './manager_simulated_harvest_raw_binding_v1.js';
import {admitSimulatedScenarioObservationV1,validateSimulatedScenarioHistoryIntegrityV1,type SimulatedScenarioCalendarV1,type SimulatedScenarioHistoryV1,type SimulatedScenarioRawRowV1,type SimulatedScenarioWallWindowV1} from './manager_simulated_scenario_calendar_v1.js';

export const MANITOBA_GRAIN_HARVEST_SOURCE_V1=Object.freeze({
 source_id:'MANITOBA-AGRICULTURE-GRAIN-CORN-HARVEST-STORAGE',retrieved_utc_day:'2026-12-28',
 source_url:'https://gov.mb.ca/agriculture/crops/crop-management/grain-corn/corn-harvesting-and-storage.html',
 source_sha256:'944d090e02ca175481e3e7690b193b6233eea4be0d156660fe6fe1211e634002',
 copyright_url:'https://gov.mb.ca/legal/copyright.html',copyright_sha256:'bce75d2d4fb17083a77615b102c23881adfc0dd080071a6b3bee93277dc00902',
 rights_url:'https://www.gov.mb.ca/asset_library/en/legal/OpenMB-Information-Data-Use-Licence.pdf',rights_sha256:'50ca4d7aa0ff9d2a8eebfe6acd1fb4faaca4c4225c78ff3c0a7dbfcd159f5bae',
 rights:'OPENMB_1_0_PROVINCIAL_GUIDANCE_ONLY_THIRD_PARTY_EXCLUDED',
 attribution:'Contains information from the Government of Manitoba, licensed under the OpenMB Information and Data Use License (Manitoba.ca/OpenMB)',
 region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',mechanical_moisture_upper_exclusive_pct:30,
 storage_reference_upper_pct:15,source_scope:'MECHANICAL_THRESHING_AND_POSTHARVEST_DRY_STORAGE_REFERENCE_NOT_OPTIMUM_OR_FARM_PRESCRIPTION'
} as const);
export const MANITOBA_GRAIN_HARVEST_SOURCE_DIGEST_V1=digest(MANITOBA_GRAIN_HARVEST_SOURCE_V1);
type OriginalBytes={source:Uint8Array;copyright:Uint8Array;rights:Uint8Array};
export const MANITOBA_DIRECT_MATURITY_ORIGINAL_SHA256_V1='d97f99709fa5db8c6b2b49f1420c9b8d57de4af9aed677576b61ba84edaa99e2';
export function verifyManitobaDirectMaturityOriginalV1(b:Uint8Array):boolean{
 try{return b.byteLength>0&&createHash('sha256').update(b).digest('hex')===MANITOBA_DIRECT_MATURITY_ORIGINAL_SHA256_V1;}catch{return false;}
}
// A reader must retain/re-read exact authorized original bytes, not a digest
// claimed by an Owner fixture. Unit tests can inject that trusted read seam.
export function verifyManitobaHarvestOriginalsV1(b:OriginalBytes):boolean{
 try{const hash=(x:Uint8Array)=>createHash('sha256').update(x).digest('hex');
 return b.source.byteLength>0&&b.copyright.byteLength>0&&b.rights.byteLength>0&&hash(b.source)===MANITOBA_GRAIN_HARVEST_SOURCE_V1.source_sha256&&hash(b.copyright)===MANITOBA_GRAIN_HARVEST_SOURCE_V1.copyright_sha256&&hash(b.rights)===MANITOBA_GRAIN_HARVEST_SOURCE_V1.rights_sha256;
 }catch{return false;}
}
// These extra independent measurements are engineering preconditions, not
// additional scientific thresholds claimed to be prescribed by the guide.
export const MANITOBA_HARVEST_RAW_ROLE_METRICS_V1={
 ...PREHARVEST,
 risk:[['harvest_stalk_lodging_clear','bool'],['harvest_ear_drop_clear','bool'],['harvest_stalk_rot_clear','bool'],['harvest_quality_risk_clear','bool']],
 calibration:[['harvest_combine_calibrated','bool'],['harvest_calibrated_combine_id','id']],
 transport:[['harvest_transport_available_kg','kg']],
 reception:[['harvest_wet_receiving_available_kg','kg']],
 drying:[['harvest_dryer_accept_available_kg','kg'],['harvest_dryer_safe_route_ready','bool'],['harvest_dryer_target_moisture_pct','percent']],
 storage:[['harvest_dry_storage_available_kg','kg'],['harvest_dry_storage_safe_ready','bool']]
} as const;
// A-only direct maturity observations. The existing B metric set and
// legacy technical reference are unchanged.
export const MANITOBA_A_HARVEST_RAW_ROLE_METRICS_V1={...MANITOBA_HARVEST_RAW_ROLE_METRICS_V1,
 phenology:[...PREHARVEST.phenology,['preharvest_no_premature_frost','bool'],['preharvest_no_premature_disease','bool'],['preharvest_no_premature_death','bool']]
} as const;
type Role=keyof typeof MANITOBA_HARVEST_RAW_ROLE_METRICS_V1;
type Scope=SimulatedScenarioCalendarV1['scope'];
type Binding={tenant_id:string;field_id:string;device_id:string;bound_at_ms:number};
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,scientific_qualification:'NOT_ESTABLISHED',harvest_schedule_established:false} as const;
const hold=(reason:string)=>({...flags,status:'HOLD' as const,reason});
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const same=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const ms=(x:unknown):x is number=>Number.isSafeInteger(x)&&Number(x)>=0;
const num=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const pct=(x:unknown):x is number=>num(x)&&x<=100;
const instant=(x:unknown):x is string=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
type Permit=typeof flags&{scope:Scope;program_fact_id:string;region:'CA-MB';crop_code:'CORN';product_type:'GRAIN_MAIZE';cultivar_id:string;boundary_sha256:string;calendar_sha256:string;
 approval_ref:string;independent_review_ref:string;source_digest:string;valid_from_ms:number;valid_until_ms:number;
 qualification:'TEST_ONLY_BOUNDED_TECHNICAL_OPERATION_MODEL';kernel_support:'INDEPENDENT_REPRESENTATIVE_WET_BASIS_PREHARVEST';phenology_support:'INDEPENDENT_REPRESENTATIVE_BLACK_LAYER_PREHARVEST';
 devices:Record<Role,string>;content_sha256:string};
type CurrentIdentity={scope:Scope;program_fact_id:string;region:string;crop_code:string;product_type:string;cultivar_id:string;boundary_sha256:string};
export type ManitobaExternalHarvestOriginV1={semantics:'EXTERNAL_OBSERVED_B_ORIGIN_TEST_ONLY';thermal_input:Parameters<typeof projectExternalObservedManagerThermalSourceV1>[0]};
export type ManitobaSettledHarvestOriginV1={semantics:'ORIGINAL_SETTLED_A_MODEL_CHRONOLOGY_TEST_ONLY_NOT_ACTUAL';scope:Scope&{program_fact_id:string};consent_ref:string;region:'CA-MB';crop_code:'CORN';product_type:'GRAIN_MAIZE';cultivar_id:string;boundary_sha256:string;sowing_receipt_id:string;sowing_receipt_sha256:string;seed_effect_sha256:string;p_effect_sha256:string;settlement_sha256:string;model_sowing_day:string;model_calendar_sha256:string;retained_sowing_source_ref:string;retained_sowing_source_sha256:string;source_context_sha256:string;thermal_history_sha256:string;logical_as_of:string;settlement_retained_at_ms:number;latest_thermal_retained_at_ms:number;valid_until_ms:number;test_only:true;production_hold:true;physical_execution:false;action_authority:false;formal_eligible:false;actual_sowing_established:false;modeled_maturity_established:false;harvest_decision_established:false;content_sha256:string};
export type ManitobaHarvestWindowInputV1={
 calendar:SimulatedScenarioCalendarV1;history:SimulatedScenarioHistoryV1;window:SimulatedScenarioWallWindowV1;
 permit:Permit;current_identity:CurrentIdentity;logical_as_of:string;now_ms:number;
 rows:SimulatedScenarioRawRowV1[];bindings:Binding[];external_origin?:ManitobaExternalHarvestOriginV1;settled_origin?:ManitobaSettledHarvestOriginV1;
};
type Ports={
 // Caller binds these to independently admitted rights and exact current
 // scientific/engineering policy, current program/boundary and raw custody.
 verifyDirectMaturityOriginals?:()=>boolean;settledOriginCurrent?:(origin:ManitobaSettledHarvestOriginV1)=>boolean;externalOriginCurrent?:(origin:ManitobaExternalHarvestOriginV1)=>boolean;verifyOriginals:()=>boolean;permitCurrent:(p:Permit)=>boolean;identityCurrent:(i:CurrentIdentity)=>boolean;grantCurrent:()=>boolean;rawCurrent:(history_sha256:string)=>boolean;
};
export function projectManitobaSimulatedHarvestWindowV1(i:ManitobaHarvestWindowInputV1,p:Ports){
 try{
  const {calendar:c,history:h,window:w,permit:q,current_identity:s,now_ms:now,logical_as_of:logical}=i;
  if(![p.verifyOriginals,p.grantCurrent].every(f=>typeof f==='function')||p.verifyOriginals()!==true)return hold('MANITOBA_HARVEST_ORIGINALS_OR_RIGHTS_NOT_VERIFIED');
  if(p.grantCurrent()!==true||p.permitCurrent(q)!==true||p.identityCurrent(s)!==true||p.rawCurrent(h.history_sha256)!==true||!ms(now)||!instant(logical)||!validateSimulatedScenarioHistoryIntegrityV1(c,h)||h.admissions.at(-1)?.modeled_day!==logical.slice(0,10))return hold('MANITOBA_HARVEST_CURRENT_EVIDENCE_REQUIRED');
  const {content_sha256,...body}=q;
  if(!hex(content_sha256)||digest(body)!==content_sha256||!Object.entries(flags).every(([k,v])=>q[k as keyof Permit]===v)||
   q.qualification!=='TEST_ONLY_BOUNDED_TECHNICAL_OPERATION_MODEL'||q.region!=='CA-MB'||q.crop_code!=='CORN'||q.product_type!=='GRAIN_MAIZE'||c.crop_code!=='CORN'||
   q.source_digest!==MANITOBA_GRAIN_HARVEST_SOURCE_DIGEST_V1||!same(q.scope,c.scope)||!same(s.scope,c.scope)||!same(w.scope,c.scope)||
   [q.program_fact_id,s.program_fact_id,w.program_fact_id].some(v=>v!==c.program_fact_id)||
   [q.region,q.crop_code,q.product_type,q.cultivar_id,q.boundary_sha256].some((v,j)=>v!==[s.region,s.crop_code,s.product_type,s.cultivar_id,s.boundary_sha256][j])||!id(q.cultivar_id)||!hex(q.boundary_sha256)||
   !id(q.approval_ref)||!id(q.independent_review_ref)||q.approval_ref===w.approval_ref||q.independent_review_ref===q.approval_ref||
   q.calendar_sha256!==h.calendar_sha256||!ms(q.valid_from_ms)||!ms(q.valid_until_ms)||now<q.valid_from_ms||now>=Math.min(q.valid_until_ms,w.valid_until_ms)||
   q.kernel_support!=='INDEPENDENT_REPRESENTATIVE_WET_BASIS_PREHARVEST'||q.phenology_support!=='INDEPENDENT_REPRESENTATIVE_BLACK_LAYER_PREHARVEST')return hold('MANITOBA_HARVEST_SCOPE_METHOD_ADMISSION_INVALID');
  const originalSow=h.admissions.find(a=>a.kind==='SOWING_RECEIPT');
  let externalOriginReference:{semantics:'EXTERNAL_OBSERVED_B_ORIGIN_TEST_ONLY';source_data_class:'VIRTUAL_EXTERNAL_DEVICE_TEST_ONLY';event_id:string;proof_sha256:string;thermal_result_sha256:string;source_context_sha256:string;modeled_stage:'R6_OR_LATER_MODEL_ESTIMATE';sowing_receipt_id:null;actual_sowing_established:false;valid_until_ms:number}|null=null;
  const settled=i.settled_origin;
  if(settled!==undefined){
   const {content_sha256,...originBody}=settled;
   // A actual retained placement and independent chronological evidence;
   // not an externally observed B event or a fabricated scenario SOW receipt.
   if(i.external_origin!==undefined||originalSow||p.verifyDirectMaturityOriginals?.()!==true||p.settledOriginCurrent?.(settled)!==true||!hex(content_sha256)||digest(originBody)!==content_sha256||
    settled.semantics!=='ORIGINAL_SETTLED_A_MODEL_CHRONOLOGY_TEST_ONLY_NOT_ACTUAL'||settled.test_only!==true||settled.production_hold!==true||settled.physical_execution!==false||settled.action_authority!==false||settled.formal_eligible!==false||settled.actual_sowing_established!==false||settled.modeled_maturity_established!==false||settled.harvest_decision_established!==false||
    !same(settled.scope,c.scope)||settled.scope.program_fact_id!==c.program_fact_id||settled.region!==s.region||settled.crop_code!==s.crop_code||settled.product_type!==s.product_type||settled.cultivar_id!==s.cultivar_id||settled.boundary_sha256!==s.boundary_sha256||
    !id(settled.consent_ref)||!id(settled.sowing_receipt_id)||!id(settled.retained_sowing_source_ref)||![settled.sowing_receipt_sha256,settled.seed_effect_sha256,settled.p_effect_sha256,settled.settlement_sha256,settled.model_calendar_sha256,settled.retained_sowing_source_sha256,settled.source_context_sha256,settled.thermal_history_sha256].every(hex)||
    settled.logical_as_of!==logical||!/^\d{4}-\d{2}-\d{2}$/.test(settled.model_sowing_day)||settled.model_sowing_day< c.start_day||settled.model_sowing_day>=logical.slice(0,10)||!ms(settled.settlement_retained_at_ms)||!ms(settled.latest_thermal_retained_at_ms)||settled.latest_thermal_retained_at_ms<=settled.settlement_retained_at_ms||settled.latest_thermal_retained_at_ms>now||
    !ms(settled.valid_until_ms)||now>=settled.valid_until_ms||w.not_before_ms<settled.latest_thermal_retained_at_ms)return hold('MANITOBA_A_SETTLED_ORIGIN_NOT_CURRENT');
  }else if(i.external_origin!==undefined){
   const o=i.external_origin,t=o.thermal_input,proof=t?.source?.external_observed_sowing;
   if(originalSow||o.semantics!=='EXTERNAL_OBSERVED_B_ORIGIN_TEST_ONLY'||p.externalOriginCurrent?.(o)!==true||!proof||proof.source_data_class!=='VIRTUAL_EXTERNAL_DEVICE_TEST_ONLY'||proof.region_id!=='CA-MB'||proof.crop_code!==s.crop_code||proof.cultivar_id!==s.cultivar_id||proof.scope.boundary_sha256!==s.boundary_sha256||!same(proof.scope,c.scope)||proof.scope.program_fact_id!==c.program_fact_id||!keys.filter(k=>k!=='program_id').every(k=>t.scope[k as keyof typeof t.scope]===c.scope[k])||t.scope.program_fact_id!==c.program_fact_id||t.crop_code!==s.crop_code||t.cultivar_id!==s.cultivar_id||t.scope.boundary_sha256!==s.boundary_sha256||!instant(t.as_of)||Date.parse(t.as_of)!==now||localDate(Date.parse(t.as_of),proof.local_time_zone)!==logical.slice(0,10)||localDate(Date.parse(logical),proof.local_time_zone)!==logical.slice(0,10)||proof.latest_date>=logical.slice(0,10)||t.season_start!==c.start_day||t.season_end!==c.end_day||Date.parse(proof.valid_until)<=now)return hold('MANITOBA_EXTERNAL_SOWING_ORIGIN_NOT_CURRENT');
   // The thermal source is a verified independent B reference, NOT an old
   // original work receipt. GDU alone cannot replace the separate maturity
   // evidence required by this bounded B model; the exact current model
   // singleton and independent black-layer raw observation are both needed.
   const thermal=projectExternalObservedManagerThermalSourceV1(t),stage='stage_authority' in thermal?thermal.stage_authority:null;
   if(thermal.status!=='THERMAL_REFERENCE_ONLY'||!stage||stage.resolved_biological_stage!=='R6_OR_LATER_MODEL_ESTIMATE'||stage.candidate_biological_stages.length!==1||stage.epistemic_class!=='THERMAL_MODEL_DERIVED'||stage.observed_biological_stage_claimed!==false||thermal.science_authority!==false||thermal.action_authority!==false||thermal.production_eligible!==false||!('external_observed_sowing_reference' in thermal)||thermal.external_observed_sowing_reference?.proof_sha256!==proof.proof_sha256||!hex(t.source.admitted_context_sha256)||!('display_valid_until' in thermal)||!instant(thermal.display_valid_until)||Date.parse(thermal.display_valid_until)<=now)return hold('MANITOBA_EXTERNAL_MATURITY_MODEL_NOT_QUALIFIED');
   externalOriginReference={semantics:o.semantics,source_data_class:proof.source_data_class,event_id:proof.event_id,proof_sha256:proof.proof_sha256,thermal_result_sha256:digest(thermal),source_context_sha256:t.source.admitted_context_sha256,modeled_stage:'R6_OR_LATER_MODEL_ESTIMATE',sowing_receipt_id:null,actual_sowing_established:false,valid_until_ms:Math.min(Date.parse(proof.valid_until),Date.parse(thermal.display_valid_until))};
  }else if(!originalSow||originalSow.modeled_day>=logical.slice(0,10))return hold('MANITOBA_HARVEST_SOWING_NOT_ADMITTED');
  const metricsByRole=settled?MANITOBA_A_HARVEST_RAW_ROLE_METRICS_V1:MANITOBA_HARVEST_RAW_ROLE_METRICS_V1;
  const names=Object.keys(metricsByRole) as Role[],devices=names.map(n=>q.devices?.[n]);
  if(!devices.every(id)||new Set(devices).size!==names.length)return hold('MANITOBA_HARVEST_DISTINCT_DEVICE_SUPPORT_REQUIRED');
  const rows=new Map(i.rows.map(r=>[r.fact_id,r]));if(rows.size!==i.rows.length)return hold('MANITOBA_HARVEST_RAW_ROWS_AMBIGUOUS');
  const values={} as Record<Role,Record<string,unknown>[]>,refs:string[]=[];let until=Math.min(q.valid_until_ms,w.valid_until_ms,externalOriginReference?.valid_until_ms??Infinity,settled?.valid_until_ms??Infinity);
  for(const n of names){
   const metrics=metricsByRole[n],bs=c.bindings.filter(b=>metrics.every(([metric,unit])=>b.observations.some(x=>x.metric===metric&&x.unit===unit)));
   if(bs.length!==1||bs[0].device_id!==q.devices[n])return hold('MANITOBA_HARVEST_DEVICE_CAPABILITY_MISMATCH');
   const b=bs[0],bindings=i.bindings.filter(x=>x.device_id===b.device_id);
   if(bindings.length!==1)return hold('MANITOBA_HARVEST_DEVICE_BINDING_UNKNOWN');
   const a=h.admissions.filter(x=>x.kind==='OBSERVATION'&&x.device_id===b.device_id&&x.modeled_day===logical.slice(0,10)&&x.primary_metric===metrics[0][0]);
   const selected=n==='kernel'?a:a.slice(-1);values[n]=[];
   if(!selected.length||selected.length>256)return hold('MANITOBA_HARVEST_CURRENT_RAW_ROLE_REQUIRED');
   for(const event of selected){
    if(event.approval_ref!==w.approval_ref||event.wall_observed_at_ms<q.valid_from_ms||settled&&event.wall_observed_at_ms<=settled.latest_thermal_retained_at_ms||now-event.wall_observed_at_ms>=b.max_age_ms)return hold('MANITOBA_HARVEST_RAW_ROLE_STALE');
    const raw=event.raw_refs.map(r=>rows.get(r.split(':')[0]));
    if(raw.some(r=>!r))return hold('MANITOBA_HARVEST_RAW_ROLE_BYTES_REQUIRED');
    const prefix=h.admissions.slice(0,h.admissions.indexOf(event)),prior={calendar_sha256:h.calendar_sha256,admissions:prefix,history_sha256:digest([h.calendar_sha256,prefix])};
    // Reuse original exact admission validation for current retained bytes,
    // current binding, raw token identity, calendar metadata and source lane.
    const check=admitSimulatedScenarioObservationV1({calendar:c,expected_calendar_sha256:h.calendar_sha256,window:w,wall_now_ms:now,grant_current:true,as_of_modeled_day:event.modeled_day,prior,
      event:{device_id:event.device_id,source_event_ref:event.source_event_ref,primary_raw_fact_id:event.primary_raw_fact_id,modeled_day:event.modeled_day,wall_observed_at_ms:event.wall_observed_at_ms,binding:bindings[0],rows:raw as SimulatedScenarioRawRowV1[],kind:'OBSERVATION'}});
    if(check.status!=='ADMITTED'||check.history.admissions.at(-1)?.admission_sha256!==event.admission_sha256)return hold('MANITOBA_HARVEST_RAW_REVALIDATION_FAILED');
    const v:Record<string,unknown>={};
    for(const [metric,unit] of metrics){
     const rr=raw.filter(r=>{const x=(r?.record_json as {payload?:{metric?:string;unit?:string}})?.payload;return x?.metric===metric&&x.unit===unit;});
     if(rr.length!==1)return hold('MANITOBA_HARVEST_RAW_METRIC_MISSING');
     v[metric]=(rr[0]!.record_json as {payload:{value:unknown}}).payload.value;
    }
    if(n==='kernel'&&!id(v.preharvest_kernel_sample_id))return hold('MANITOBA_HARVEST_KERNEL_SAMPLE_INVALID');
    values[n].push(v);refs.push(event.admission_sha256);until=Math.min(until,event.wall_observed_at_ms+b.max_age_ms);
   }
  }
  const kernel=values.kernel;
  if(new Set(kernel.map(x=>x.preharvest_kernel_sample_id)).size!==kernel.length||kernel.some(x=>!pct(x.preharvest_kernel_moisture)||!pct(x.preharvest_kernel_uncertainty)))return hold('MANITOBA_HARVEST_KERNEL_SAMPLE_INVALID');
  const upper=Math.max(...kernel.map(x=>Number(x.preharvest_kernel_moisture)+Number(x.preharvest_kernel_uncertainty)));
  if(upper>=30)return hold('MANITOBA_HARVEST_MOISTURE_UPPER_NOT_BELOW_30');
  if(values.phenology[0].preharvest_black_layer!==true||settled&&['preharvest_no_premature_frost','preharvest_no_premature_disease','preharvest_no_premature_death'].some(k=>values.phenology[0][k]!==true))return hold('MANITOBA_HARVEST_INDEPENDENT_MATURITY_REQUIRED');
  if(values.access[0].harvest_field_trafficable!==true||values.weather[0].harvest_weather_access!==true||values.equipment[0].harvest_combine_ready!==true||values.calibration[0].harvest_combine_calibrated!==true||values.calibration[0].harvest_calibrated_combine_id!==q.devices.equipment||Object.values(values.risk[0]).some(v=>v!==true))return hold('MANITOBA_HARVEST_ACCESS_EQUIPMENT_OR_RISK_NOT_READY');
  const wx=values.weather[0],eq=values.equipment[0],starts=[wx.harvest_weather_start,eq.harvest_combine_start],ends=[wx.harvest_weather_end,eq.harvest_combine_end];
  const dayEnd=new Date(Date.parse(logical.slice(0,10)+'T00:00:00.000Z')+86400000).toISOString();
  if(!starts.every(instant)||!ends.every(instant)||starts.some((v,j)=>v<logical||v>=ends[j])||ends.some(v=>v>dayEnd))return hold('MANITOBA_HARVEST_LOGICAL_WINDOWS_NOT_CURRENT');
  const start=starts.sort()[1] as string,end=ends.sort()[0] as string;
  if(start>=end)return hold('MANITOBA_HARVEST_NO_COMMON_WINDOW');
  const quantities=[values.transport[0].harvest_transport_available_kg,values.reception[0].harvest_wet_receiving_available_kg,values.drying[0].harvest_dryer_accept_available_kg,values.storage[0].harvest_dry_storage_available_kg];
  const target=values.drying[0].harvest_dryer_target_moisture_pct;
  if(!quantities.every(x=>num(x)&&x>0)||!pct(target)||target>15||values.drying[0].harvest_dryer_safe_route_ready!==true||values.storage[0].harvest_dry_storage_safe_ready!==true)return hold('MANITOBA_HARVEST_WET_GRAIN_ROUTE_NOT_READY');
  if(now>=until||p.grantCurrent()!==true||p.permitCurrent(q)!==true||p.identityCurrent(s)!==true||p.rawCurrent(h.history_sha256)!==true||i.external_origin&&p.externalOriginCurrent?.(i.external_origin)!==true||settled&&p.settledOriginCurrent?.(settled)!==true)return hold('MANITOBA_HARVEST_EVIDENCE_CHANGED');
  const result={...flags,status:'TEST_ONLY_CONDITIONAL_HARVEST_WINDOW' as const,qualification:q.qualification,scope:structuredClone(c.scope),program_fact_id:c.program_fact_id,region:q.region,crop_code:q.crop_code,product_type:q.product_type,cultivar_id:q.cultivar_id,boundary_sha256:q.boundary_sha256,calendar_sha256:h.calendar_sha256,history_sha256:h.history_sha256,source_digest:q.source_digest,permit_sha256:q.content_sha256,
    ...(externalOriginReference?{external_observed_origin:externalOriginReference}:{}),...(settled?{original_settled_origin_sha256:settled.content_sha256,original_sowing_receipt_id:settled.sowing_receipt_id,direct_maturity_source_sha256:MANITOBA_DIRECT_MATURITY_ORIGINAL_SHA256_V1,independent_direct_maturity_semantics:'REPRESENTATIVE_BLACK_LAYER_WITH_NO_PREMATURE_TERMINATION_TEST_ONLY'}:{}),moisture_upper_bound_pct:upper,logical_window:{start,end},logical_as_of:logical,wall_as_of_ms:now,valid_until_ms:until,admission_sha256_refs:refs,
    equipment_device_id:q.devices.equipment,transport_device_id:q.devices.transport,wet_receiving_device_id:q.devices.reception,dryer_device_id:q.devices.drying,dry_storage_device_id:q.devices.storage,
    transport_capacity_kg:quantities[0] as number,wet_receiving_capacity_kg:quantities[1] as number,dryer_capacity_kg:quantities[2] as number,dry_storage_capacity_kg:quantities[3] as number,
    wet_route_capacity_kg:Math.min(...quantities as number[]),modeled_harvest_mass_kg:null,actual_harvest_mass_kg:null,modeled_harvest_effect_established:false,optimal_harvest_timing_established:false};
  return {...result,result_sha256:digest(result)};
 }catch{return hold('MANITOBA_HARVEST_REFERENCE_INVALID');}
}

// Normal-host provider seam. The caller supplies existing scoped readers,
// not a regional workflow or manager form. A product may call this for any
// region: a foreign/inapplicable identity never selects the Manitoba method.
export async function readManitobaSimulatedHarvestWindowV1(request:CurrentIdentity,ports:Omit<Ports,'verifyOriginals'>&{
 clock:()=>number;readCurrentInput:(identity:CurrentIdentity)=>Promise<ManitobaHarvestWindowInputV1|null>;
 readRetainedOriginals:()=>Promise<OriginalBytes|null>;
}){
 try{
  if(request.region!=='CA-MB'||request.crop_code!=='CORN'||request.product_type!=='GRAIN_MAIZE')return hold('MANITOBA_HARVEST_METHOD_NOT_APPLICABLE');
  if(ports.grantCurrent()!==true||ports.identityCurrent(request)!==true)return hold('MANITOBA_HARVEST_CURRENT_EVIDENCE_REQUIRED');
  const original=await ports.readRetainedOriginals();
  if(!original||!verifyManitobaHarvestOriginalsV1(original))return hold('MANITOBA_HARVEST_ORIGINALS_OR_RIGHTS_NOT_VERIFIED');
  const i=await ports.readCurrentInput(structuredClone(request));
  if(!i||digest(i.current_identity)!==digest(request)||!ports.identityCurrent(request))return hold('MANITOBA_HARVEST_CURRENT_EVIDENCE_REQUIRED');
  // All asynchronous acquisition precedes the last actual wall clock read.
  return projectManitobaSimulatedHarvestWindowV1({...i,now_ms:ports.clock()},{...ports,verifyOriginals:()=>verifyManitobaHarvestOriginalsV1(original)});
 }catch{return hold('MANITOBA_HARVEST_CURRENT_EVIDENCE_REQUIRED');}
}
