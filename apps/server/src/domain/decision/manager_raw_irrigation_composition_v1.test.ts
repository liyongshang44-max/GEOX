import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {buildIngressPhysicalQcSnapshotV1} from '../../evidence/ingress_physical_qc_snapshot_v1.js';
import {semanticHashV1} from '../twin_runtime/canonical_identity_v1.js';
import {composeManagerRawIrrigationV1,resolveManagerRawRootZoneObservationV1,type ManagerRawIrrigationObservationEvidenceV1,type RawIrrigationInputV1} from './manager_raw_irrigation_composition_v1.js';

const scope={tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field',season_id:'season',zone_id:'zone'};
const device='arbitrary-root-zone-simulator',t=Date.parse('2026-06-15T10:05:00.000Z'),bound=t-10000;
const stamp=(x:number)=>new Date(x).toISOString();
const sha=(a:unknown[])=>createHash('sha256').update(a.join('|')).digest('hex');
const supportRef='test:rootzone';
const soil={scope,test_only:true,support:{kind:'SINGLE_EFFECTIVE_ROOT_ZONE',support_ref:supportRef},hydraulic:{root_depth_mm:{value:'600.000000'}}} as RawIrrigationInputV1['soil'];
// Independently declared synthetic installation support; the record itself
// contains neither effective root depth nor a model operator.
function evidence():ManagerRawIrrigationObservationEvidenceV1{
 const telemetry=sha([scope.tenant_id,device,'soil_moisture',t]),raw_fact_id='raw_'+telemetry;
 const flags={source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'};
 const raw_record={type:'raw_telemetry_v1',schema_version:1,occurred_at:stamp(t),entity:{tenant_id:scope.tenant_id,device_id:device},
  payload:{...flags,telemetry_id:telemetry,metric:'soil_moisture',unit:'%VWC',value:25,source:'simulator',ts_ms:t}};
 const observation_fact_id='obs_'+sha([scope.tenant_id,scope.field_id,device,'soil_moisture',t,raw_fact_id]);
 const observation_record={type:'device_observation_v1',entity:{...scope,device_id:device},payload:{...flags,source_fact_id:raw_fact_id,
  observed_at_ts_ms:t,metric:'soil_moisture',unit:'%VWC',value:25,quality_flags:['OK'],
  ingress_physical_qc:buildIngressPhysicalQcSnapshotV1({source_fact_id:raw_fact_id,metric:'soil_moisture',unit:'%VWC',value:25})}};
 const binding={scope,device_id:device,field_bound_ts_ms:bound,binding_id:'test:installation',test_only:true as const,
  support:{kind:'SYNTHETIC_ROOT_ZONE_MEAN' as const,root_zone_depth_mm:'600.000000',support_ref:supportRef},
  operator:{test_only:true as const,kind:'SYNTHETIC_ROOT_ZONE_MEAN_H1_V1' as const,binding_id:'test:installation',support_ref:supportRef,
   observation_variance:0.000025,variance_source_ref:'test:variance',effective_from:stamp(bound),effective_until:stamp(t+60000)}};
 return {raw_fact_id,raw_record,observation_fact_id,observation_record,current_binding:{device_id:device,field_id:scope.field_id,bound_ts_ms:bound},
  admitted_support:{...binding,ref:{ref:'test:binding',hash:semanticHashV1(binding)}}};
}
function reseal(e:ManagerRawIrrigationObservationEvidenceV1){
 const {ref,...b}=e.admitted_support;e.admitted_support.ref={...ref,hash:semanticHashV1(b)};return e;
}
test('exact existing source-QC + synthetic effective root-zone support resolves numeric fraction, source and support independently',()=>{
 const e=evidence(),o=resolveManagerRawRootZoneObservationV1(e,soil);
 assert(o);assert.equal(o.vwc_fraction,.25);assert.equal(o.vwc_stddev,.005);
 assert.deepEqual(o.support_binding_ref,e.admitted_support.ref);
 assert.equal(o.ref.hash,semanticHashV1(e.observation_record));assert.equal(o.raw_ref.hash,semanticHashV1(e.raw_record));
});
test('a point reading, regardless of plausible VWC/known depth and same location, cannot be an effective root-zone initial condition',()=>{
 const e=evidence();e.admitted_support.support={kind:'POINT_SUPPORT',measurement_depth_mm:200};
 assert.equal(resolveManagerRawRootZoneObservationV1(reseal(e),soil),null);
});
test('missing support, wrong depth, mismatched spatial support, missing operator and stale evidence are rejected',()=>{
 const mutations:Array<(e:ManagerRawIrrigationObservationEvidenceV1)=>void>=[
  e=>{delete (e.admitted_support as any).support;},
  e=>{(e.admitted_support.support as any).root_zone_depth_mm='200.000000';},
  e=>{(e.admitted_support.support as any).support_ref='test:other';e.admitted_support.operator!.support_ref='test:other';},
  e=>{e.admitted_support.operator=null;},
  e=>{e.admitted_support.operator!.effective_until=stamp(t);},
  e=>{e.admitted_support.operator!.effective_from=stamp(t+1);},
  e=>{e.admitted_support.operator!.variance_source_ref='';},
  e=>{e.admitted_support.operator!.observation_variance=0;},
 ];
 for(const m of mutations){const e=evidence();m(e);assert.equal(resolveManagerRawRootZoneObservationV1(reseal(e),soil),null);}
});
test('duplicate identifier, different raw bytes, bad QC, unqualified source unit, suspect observation and non-simulated source cannot be silently normalized',()=>{
 const mutations:Array<(e:ManagerRawIrrigationObservationEvidenceV1)=>void>=[
  e=>{e.raw_fact_id='raw_other';},
  e=>{e.raw_record.payload.value=26;},
  e=>{e.observation_record.payload.ingress_physical_qc.physical_qc.physical_validity='FAIL';},
  e=>{e.raw_record.payload.unit='percent';e.observation_record.payload.ingress_physical_qc=buildIngressPhysicalQcSnapshotV1({source_fact_id:e.raw_fact_id,metric:'soil_moisture',unit:'percent',value:25});},
  e=>{e.observation_record.payload.quality_flags=['OK','SUSPECT'];},
  e=>{e.observation_record.payload.formal_eligible=true;},
 ];
 for(const m of mutations){const e=evidence();m(e);assert.equal(resolveManagerRawRootZoneObservationV1(e,soil),null);}
});
test('rebind, wrong season/zone scope or tampered support config cannot be consumed',()=>{
 const cases:Array<(e:ManagerRawIrrigationObservationEvidenceV1)=>void>=[
  e=>{e.current_binding.bound_ts_ms++;},
  e=>{e.current_binding.device_id='other';},
  e=>{e.current_binding.field_id='other';},
  e=>{e.admitted_support.scope={...scope,season_id:'other'};reseal(e);},
  e=>{e.admitted_support.scope={...scope,zone_id:'other'};reseal(e);},
  e=>{e.admitted_support.operator!.observation_variance=.1;},
 ];
 for(const m of cases){const e=evidence();m(e);assert.equal(resolveManagerRawRootZoneObservationV1(e,soil),null);}
});
test('the old pre-normalized numeric/semantics-only observation cannot enter the composition',()=>{
 assert.equal(composeManagerRawIrrigationV1({soil,observation:{scope,vwc_fraction:.25,semantics:'ROOT_ZONE_EFFECTIVE_VWC_FRACTION',support_ref:supportRef}} as unknown as RawIrrigationInputV1),null);
});
