// TEST_ONLY resource arithmetic; not irrigation demand, actual supply, water rights or ETa.
// FDW water ledger keeps observations/unknowns separate; pump flow_lpm is a command capability, not measured capacity.
export type DeclaredWaterSupplyInputV1={
 flow_m3_per_h:number|null;
 operating_hours_per_day:number|null;
 covered_area_ha:number|null;
 source_label:string;
};
export function calculateDeclaredWaterSupplyV1(input:DeclaredWaterSupplyInputV1){
 const {flow_m3_per_h:flow,operating_hours_per_day:hours,covered_area_ha:area,source_label:source}=input;
 if(typeof source!=='string'||!source.trim()||source!==source.trim()||source.length>200)throw new Error('WATER_SUPPLY_SOURCE_REQUIRED');
 if((flow!==null&&(!Number.isFinite(flow)||flow<0))||(hours!==null&&(!Number.isFinite(hours)||hours<0||hours>24))||(area!==null&&(!Number.isFinite(area)||area<=0)))throw new Error('WATER_SUPPLY_INPUT_INVALID');
 const volume=flow===null||hours===null?null:flow*hours;
 const depth=volume===null||area===null?null:volume/area/10;
 if((volume!==null&&!Number.isFinite(volume))||(depth!==null&&!Number.isFinite(depth)))throw new Error('WATER_SUPPLY_RESULT_INVALID');
 return {inputs:{flow_m3_per_h:flow,operating_hours_per_day:hours,covered_area_ha:area,source_label:source},
  input_semantics:'MANAGER_DECLARED_TEST_SCENARIO' as const,volume_m3_per_day:volume,equivalent_depth_mm_per_day:depth,
  status:depth===null?'INCOMPLETE_DECLARATION' as const:'CALCULATED_DECLARED_CAPACITY' as const,
  water_demand_mm_per_day:null,water_deficit_mm_per_day:null,actual_supply_m3_per_day:null,actual_et_mm_per_day:null,
  water_rights:'UNKNOWN' as const,execution_authority:false,scientific_qualification:'NOT_ESTABLISHED' as const,test_only:true as const};
}

// Existing shared-resource declaration: the reported quota is the entire
// period's stated ceiling, never its remaining or allocated balance.
export function compareDeclaredWaterQuotaV1(input:{
 reported_quota_m3:number|null;
 quota_period_start:string|null;
 quota_period_end:string|null;
 validity?:{from:string;until:string}|null;
},window:{start_date:string;end_date:string}|undefined,requiredGrossM3:number|null){
 const validityStatus=!window||!input.validity?"UNKNOWN":input.validity.from<=window.start_date&&input.validity.until>=window.end_date?"COVERS_WINDOW":"NOT_COVERED";
 const covers=!!window&&!!input.quota_period_start&&!!input.quota_period_end&&input.quota_period_start<=window.start_date&&input.quota_period_end>=window.end_date;
 const quota=input.reported_quota_m3;
 const status=validityStatus!=="COVERS_WINDOW"?"VALIDITY_UNCONFIRMED":quota===null?"QUOTA_UNKNOWN":!covers?"QUOTA_WINDOW_NOT_COVERED":requiredGrossM3===null?"DEMAND_UNKNOWN":requiredGrossM3>quota?"EXCEEDS_DECLARED_TOTAL_QUOTA":"WITHIN_DECLARED_TOTAL_QUOTA_ONLY";
 const comparable=validityStatus==="COVERS_WINDOW"&&covers&&quota!==null&&requiredGrossM3!==null;
 return {validity_status:validityStatus,quota_status:status,required_gross_m3:requiredGrossM3,reported_quota_m3:quota,
   quota_period_start:input.quota_period_start,quota_period_end:input.quota_period_end,
   quota_excess_m3:comparable?Math.max(0,requiredGrossM3!-quota!):null,
   actual_available_m3:null,allocation:"NOT_ESTABLISHED",action_authority:false} as const;
}
