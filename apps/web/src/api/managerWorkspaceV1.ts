// P6-E candidate. Formal manager transport is injected by the admitted session
// composition. Never reads legacy Commercial token or stores credentials.
export type ManagerTransport=(path:string,init:RequestInit)=>Promise<Response>;
export type Geometry={type:'Polygon';coordinates:number[][][]};
export type FieldDeviceResource={device_id:string;display_name:string;device_mode:string|null;bound_ts_ms:number;capabilities:string[]|null;capability_updated_ts_ms:number|null;source:'CURRENT_DEVICE_BINDING_PROJECTION';availability:null;installation:null};
export type ExternalFieldEquipment={field_id:string;provider:"JOHN_DEERE_OPERATIONS_CENTER";semantics:"AUTHORIZED_DIRECTORY_ONLY";retrieved_at_ms:number;valid_until_ms:number;source_version:string;equipment:{provider_equipment_id:string;display_name:string;category:"Machine"|"Implement";make:string|null;model:string|null;actual_available_quantity:null;actual_available_windows:null;action_authority:false}[];action_authority:false};
export type DeviceObservationDescriptor={metric:string;label:string;group:'weather'|'soil'|'water'|'other';unit:string;template_code:string|null;version:string;registration_fact_id:string|null;skill_refs:{skill_id:string;version:string;binding_fact_id:string}[]};
export type LocalDeviceObservations={field_id:string;status:'AVAILABLE'|'NO_RECORDS';approval_ref:string;valid_until:string;semantics:'LOCAL_POINT_OBSERVATION_NOT_FIELD_OR_FORECAST';action_authority:false;records:{device_id:string;metric:string;observed_at:string;value:number;unit:string;confidence:number;fact_id:string;quality:'PHYSICAL_QC_PASS';descriptor:DeviceObservationDescriptor}[]};
export type RegisteredDeviceDiscovery={field_id:string;purpose:'READ_ONLY_REGISTERED_DEVICE_DISCOVERY';test_only:true;production_hold:true;physical_execution:false;action_authority:false;binding_authority:false;status:'CURRENT_CANDIDATES'|'PARTIAL'|'SOURCE_UNAVAILABLE';unavailable_sources:number;issues:{provider_id:string;account_id:string;provider_device_id:string;display_name:string;reason:'FIELD_OR_IDENTITY_UNRESOLVED'|'IDENTITY_OR_ROLE_CONFLICT'|'NATIVE_REGISTRATION_OR_SKILL_UNRESOLVED'|'UNIT_OR_CAPABILITY_CONFLICT'}[];connection_proposal:null|{proposal_sha256:string;valid_until_ms:number;binding_authority:false;action_authority:false;devices:{provider_id:string;account_id:string;provider_device_id:string;device_id:string;display_name:string;role_ref:string;template_code:string;status:'AVAILABLE_TO_REVIEW'|'ALREADY_CONNECTED_READ_ONLY';actual_availability:null;provider_observation_status:'NOT_ESTABLISHED';action_authority:false}[]}};
export function checkedRegisteredDeviceDiscovery(x:RegisteredDeviceDiscovery|null|undefined,field:string,now:number):RegisteredDeviceDiscovery|null{
 const id=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
 const label=(v:unknown)=>typeof v==='string'&&v.trim().length>0&&v.length<=300;
 const item=(d:RegisteredDeviceDiscovery['issues'][number])=>d&&id(d.provider_id)&&id(d.account_id)&&id(d.provider_device_id)&&label(d.display_name);
 if(!x||x.field_id!==field||x.purpose!=='READ_ONLY_REGISTERED_DEVICE_DISCOVERY'||x.test_only!==true||x.production_hold!==true||x.physical_execution!==false||x.binding_authority!==false||x.action_authority!==false||!['CURRENT_CANDIDATES','PARTIAL','SOURCE_UNAVAILABLE'].includes(x.status)||!Number.isSafeInteger(x.unavailable_sources)||x.unavailable_sources<0||!Array.isArray(x.issues)||x.issues.length>1600||x.issues.some(d=>!item(d)||!['FIELD_OR_IDENTITY_UNRESOLVED','IDENTITY_OR_ROLE_CONFLICT','NATIVE_REGISTRATION_OR_SKILL_UNRESOLVED','UNIT_OR_CAPABILITY_CONFLICT'].includes(d.reason)))return null;
 const p=x.connection_proposal;
 if(p===null)return x;
 if(!p||x.status==='SOURCE_UNAVAILABLE'||p.binding_authority!==false||p.action_authority!==false||!Number.isSafeInteger(p.valid_until_ms)||p.valid_until_ms<=now||!/^[a-f0-9]{64}$/.test(p.proposal_sha256)||!Array.isArray(p.devices)||p.devices.length<1||p.devices.length>1600||new Set(p.devices.map(d=>d.device_id)).size!==p.devices.length||p.devices.some(d=>!d||!id(d.provider_id)||!id(d.account_id)||!id(d.provider_device_id)||!label(d.display_name)||!id(d.device_id)||!id(d.role_ref)||!id(d.template_code)||!['AVAILABLE_TO_REVIEW','ALREADY_CONNECTED_READ_ONLY'].includes(d.status)||d.actual_availability!==null||d.provider_observation_status!=='NOT_ESTABLISHED'||d.action_authority!==false))return null;
 return x;
}
export type FieldResources={field_id:string;devices:FieldDeviceResource[];personnel:null;water_resources:null;action_authority:false;external_equipment?:ExternalFieldEquipment|null;registered_device_discovery?:RegisteredDeviceDiscovery|null;local_observations?:LocalDeviceObservations|null};
export type ManagerDeviceConnectionCandidateV1={device_id:string;display_name:string;template_code:string;metrics:Pick<DeviceObservationDescriptor,'metric'|'label'|'unit'|'group'>[];source_lane:'SIMULATED_DEV_ONLY';observations:{metric:string;label:string;unit:string;value:number;observed_at:string}[];status:'AVAILABLE_TO_CONNECT'|'CONNECTED'};
export type ManagerDeviceConnectionProposalV1={field_id:string;proposal_sha256:string;device_ids:string[];devices:(Pick<ManagerDeviceConnectionCandidateV1,'device_id'|'display_name'|'template_code'|'metrics'>&{role:string;status:'AVAILABLE_TO_CONNECT'})[];purpose:'READ_ONLY_SIMULATED_DEVICE_CONNECTION';test_only:true;production_eligible:false;action_authority:false};
export type ManagerDeviceConnectionIssueV1={device_id:string;reason:'IDENTITY_OR_SCOPE_UNRESOLVED'|'ROLE_UNRESOLVED'|'ROLE_CONFLICT'};
export type ManagerDeviceConnectionsV1={ok:true;field_id:string;devices:ManagerDeviceConnectionCandidateV1[];connection_proposal?:ManagerDeviceConnectionProposalV1|null;connection_issues?:ManagerDeviceConnectionIssueV1[];test_only:true;production_eligible:false;action_authority:false};
export type ManagerDeviceConnectionBatchReceiptV1={ok:true;field_id:string;device_ids:string[];status:'CONNECTED';test_only:true;production_eligible:false;action_authority:false};
export type ManagerDeviceConnectionReceiptV1={ok:true;field_id:string;device_id:string;status:'CONNECTED';test_only:true;production_eligible:false;action_authority:false};
export type ManagedField={field_id:string;name:string;area_ha:number|null;field_updated_ts_ms:number};
export type S2SyncReference={last_status:string;last_checked_at:string|null;next_due_at:string;history_count:number;incremental_count:number;display_valid_until:string;schedule_verified:false};
export type RetainedS2Reference={scope:{tenant_id:string;project_id:string;group_id:string;field_id:string};source:'CDSE_SENTINEL_2_L2A';boundary_sha256:string;boundary_version:string;geometry_sha256:string;receipt_sha256s:string[];valid_until:string;sync?:S2SyncReference;grid:{bbox:number[];crs:'EPSG:4326';width:number;height:number;nominal_resolution_m:10;resolution_basis:'APPROXIMATE_WGS84_GRID'};rows:{scene_id:string;sensing_time_utc:string;status:'SCENE_REFERENCE_AVAILABLE'|'NO_VALID_PIXELS'|'NO_SCENE_STATISTICS';ndvi:number|null;valid_coverage:number|null;valid_pixels:number|null;geometry_pixels:number|null;statistics_sha256:string;rgb_sha256:string|null;rgb_base64:string|null}[];test_only:true;field_measurement:false;scientific_qualification:'NOT_ESTABLISHED';action_authority:false};
export type HistoricalCropComparisonExample={example_id:string;field_id:string;geometry_sha256:string;valid_until:string;source_url:string;source_label:string;source_version:string;license_url:string;currency:string;region:string;period:string;field_estimate:false;scientific_qualification:"NOT_ESTABLISHED";test_only:true;action_authority:false;candidates:{crop_code:string;product:string;low:number;high:number;cost:number;partial_cost_coverage_t_ha:[number,number];yield_reference:{text:string;source_url:string;source_label:string;source_version:string;limitation:string}}[]};
export type RetainedPublicContext={field_id:string;action_authority:false;historical_crop_comparison_example?:HistoricalCropComparisonExample;retained_s2_reference?:RetainedS2Reference;public_historical_crop?:{source_year:number;crop_label:string;crop_code:number;source_url:string;source_sha256:string;geometry_sha256:string;spatial_binding:'EXACT_RECORDED_POLYGON';current_crop_authority:false;valid_until:string};region_context?:{country_code:string;source:string;source_sha256:string;geometry_sha256:string;boundary_version:string;valid_until:string;scientific_qualification:'NOT_ESTABLISHED';action_authority:false};public_soil_reference?:{geometry_sha256?:string;boundary_version?:string;first_soil_name:string;soil_code:string;source_url:string;source_sha256:string;field_measurement:false;spatial_support:'PUBLIC_REFERENCE_POINT_LOOKUP_NOT_PARCEL_COVERAGE';valid_until:string};public_station_history?:{source:'KNMI_RETAINED_DAILY_STATION_HISTORY';source_url:string;source_artifact_id:string;geometry_sha256:string;scientific_qualification:'NOT_ESTABLISHED';spatial_transfer:'STATION_TO_FIELD_TRANSFER_NOT_ESTABLISHED';future_weather_prediction:false;action_authority:false;valid_until:string;stations:{station_id:string;name:string;period:{start:string;end:string};source_sha256:string;years:{year:string;expected_days:number;missing_by_variable:Record<string,number>;mean_daily_temperature_c:number|null;observed_air_frost_days:number;observed_precipitation_lower_bound_mm:number|null}[]}[]}};
export type BoundaryDerivedArea={area_m2:number;area_ha:number;algorithm:'GEOX_WGS84_AUTHALIC_SPHERE_POLYGON_AREA_V1';geometry_sha256:string;geometry_updated_ts_ms:number;semantics:'BOUNDARY_DERIVED_ESTIMATE_ONLY'};
export type Boundary={field_id:string;geometry:Geometry|null;geometry_updated_ts_ms:number|null;field_updated_ts_ms:number;derived_boundary_area?:BoundaryDerivedArea|null;additional_boundary_access?:"INITIAL_ONLY"|"READ_ONLY"};
export type SoilRow={row_number:number;sample_id:string;sampled_on:string;latitude_deg:number;longitude_deg:number;depth_top_cm:number;depth_bottom_cm:number;analyte:string;value:number;unit:string;method:string};
export type SoilDoc={document_id:string;revision:number;original_name:string;source_label:string;original_sha256:string;candidate_sha256:string;candidates:SoilRow[];latest_revision:boolean;current_context_eligible:boolean;status:string;boundary_sha256?:string;previous_original_sha256?:string|null;upload_fact_id?:string;uploaded_at?:string;confirmation_fact_id?:string|null;confirmed_at?:string|null};
export type DocumentRef=Pick<SoilDoc,'document_id'|'revision'|'candidate_sha256'>;
export type SoilUploadReceipt=DocumentRef&{original_name:string;original_sha256:string;source_label:string;upload_fact_id:string};
export type SoilConfirmationReceipt={candidate_sha256:string;confirmation_fact_id:string;confirmed_at:string};
export type CropEconomicDatum={value:number;source_ref:string;source_date:string};
export type CropEconomicCandidate={crop_code:string;product_basis:'FRESH_MASS'|'DRY_MASS'|'MARKETABLE_PRODUCT_MASS';marketable_yield_t_per_ha:CropEconomicDatum|null;sale_price_per_t:CropEconomicDatum|null;variable_cost_per_ha:CropEconomicDatum|null};
export type CropEconomicsInput={currency:string;candidates:CropEconomicCandidate[]};
export type CropEconomicsComparison={currency:string;candidates:(CropEconomicCandidate&{estimated_revenue_per_ha:number|null;estimated_contribution_margin_per_ha:number|null})[];status:'DECLARED_ESTIMATES_ONLY'|'INCOMPLETE';objective:'IMPROVE_PROFIT';source_authority:'MANAGER_DECLARATION_ONLY';scientific_qualification:'NOT_ESTABLISHED';profit_ranking:null;action_authority:false};
export type ReviewIntent={review_id:string;crop_codes:string[];target_start_date:string;target_end_date:string;documents:DocumentRef[];economics?:CropEconomicsInput};
export type CropEconomicsReadout={currency:string;semantics:"MANAGER_DECLARED_VARIABLE_COST_AND_CONTRIBUTION_ONLY";action_authority:false;candidates:{crop_code:string;variable_cost_coverage_yield_t_ha:number|null;variable_cost_coverage_price_per_t:number|null}[];contribution_margin_difference_per_ha:{first_crop_code:string;second_crop_code:string;value:number}|null};
export type Review={review_id:string;created_at:string;intent:ReviewIntent;status:string;action_authority:false;economics?:CropEconomicsComparison;economics_review?:CropEconomicsReadout};
export type NativeRef={kind:string;logical_id:string;version:string;semantic_hash:string};
export type Assessment={native_request_available?:boolean;native_request_scope?:'A01_A07_RETRIEVAL_ONLY'|'A01_A08_APPLICABILITY';bounded_async_max_execution_ms?:number;retrieval?:{authority_class:string;candidate_count:number;ref:NativeRef;runtime_profile_ref:NativeRef;knowledge_release_ref:NativeRef;deployment_ref:NativeRef}|null;attempt_id:string;status:string;error_code:string|null;assessment_refs:NativeRef[];receipts:{operation:string;ref:NativeRef;response_sha256:string}[];action_authority:false;scientific_result_content_display_authority:string};
export type AdrEvidenceItem={knowledge_ref:NativeRef;source_ref:NativeRef;artifact_ref:NativeRef;claim_ref:NativeRef;qualification_ref:NativeRef;artifact_sha256:string;crop_code:string;source_title:string;publication:Record<string,string>;summary:string;allowed_use:string;limitations:string[];conditions:string[];inspection_ref:NativeRef;rights_policy_ref:NativeRef;rights_grant_refs:NativeRef[];rights_checked_at:string};
export type AdrEvidence={crop_retrievals?:{crop_code:string;retrieval_ref:NativeRef;approval_ref:string;knowledge_refs:NativeRef[]}[];display_status:string;authority_class:'RETRIEVAL_EVIDENCE_NON_SCIENTIFIC';action_authority:false;applicability_authority:false;items:AdrEvidenceItem[];question_crops:string[];coverage_crops:string[];missing_crops:string[];approval_ref?:string;valid_until?:string;retrieval_ref?:NativeRef;knowledge_release_ref?:NativeRef};
export type ScientificAssessment={crop_code?:'CORN'|'SOYBEAN';knowledge_ref?:NativeRef;assessment_ref:NativeRef;response_sha256?:string;transport_status:string;scientific_use_status:string;decision_relevance?:string;runtime_use:string;conditions?:{semantic_id:string;status:string}[];missing_context_semantic_ids?:string[];required_calibration_codes:string[];unsupported_constraint_codes?:string[]};
export type ScientificResult={provenance?:'OWNER_NATIVE_HISTORICAL';valid_until?:string;status:string;display_status:string;semantics:string;action_authority:false;assessments:ScientificAssessment[]};
export type HistoricalObservation={fact_id:string;dataset_id:string;scope:{field_id?:string;season_id:string;zone_id:string};time:{observed_at:string};measurement:{value:number;unit:'fraction';measurement_depth_mm:number;spatial_support:string;direct_field_equivalence:false;direct_root_zone_equivalence:false};source_record_id:string;source_record_hash:string;quality:{status:string}};
export type ObservationPage={status:'AVAILABLE'|'UNAVAILABLE';items:HistoricalObservation[];next_cursor:string|null;limitation_reason_codes:string[];current_condition_effect:'NO_PROMOTION'};
export type ForecastPoint={horizon_hour:number;target_time:string;storage_mean_mm:string;storage_variance_mm2:string;available_water_fraction:string;determinism_hash:string};
export type HistoricalForecastResidual={residual_ref:{fact_id:string;object_id:string;determinism_hash:string};forecast_run_ref:string;forecast_target_time:string;forecast_horizon_hour:number;actual_observation_observed_at:string;actual_observation_quality:'PASS'|'LIMITED';predicted_observation_value:string;actual_observation_value:string;residual_value:string;residual_unit:'fraction';normalized_residual:string;projection_method_id:string;observation_operator_id:string;direct_state_equivalence:false;actual_observation_ref:string;actual_observation_hash:string};
export type HistoricalForecastRun={forecast_ref:{object_id:string;fact_id:string;determinism_hash:string};issued_at:string;status:'COMPLETED'|'BLOCKED';source_posterior_ref:string;reason_codes:string[];points:ForecastPoint[];residuals?:HistoricalForecastResidual[];scenarios:{options:{option_id:string;requested_irrigation_mm:string;execution_status:'NOT_EXECUTED';points:ForecastPoint[]}[]}|null};
export type HistoricalForecast={scope?:{field_id:string;season_id:string;zone_id:string};status:'AVAILABLE'|'UNAVAILABLE';runs:HistoricalForecastRun[];action_authority:false;current_condition_effect:'NO_PROMOTION'};
export type ClimateYear={year:string;expected_days:number;observed_days:Record<'TG'|'TN'|'TX'|'RH',number>;missing_by_variable:Record<'TG'|'TN'|'TX'|'RH',number>;mean_daily_temperature_c:number|null;minimum_daily_temperature_c:number|null;maximum_daily_temperature_c:number|null;observed_air_frost_days:number|null;trace_precipitation_days:number|null;observed_precipitation_lower_bound_mm:number|null};
export type ClimateContext={field_id:string;review_id:string;status:'RECORDED'|'NOT_RECORDED'|'CONTEXT_INCOMPLETE';manifest_ref:NativeRef|null;stations:{station_id:string;name:string;longitude:number;latitude:number;distance_km:number|null;period:{start:string;end:string};years:ClimateYear[];datum_ref:NativeRef;resolution_ref:NativeRef;source_sha256:string;source_ref:string}[];spatial_transfer:'STATION_TO_FIELD_TRANSFER_NOT_ESTABLISHED';scientific_qualification:'NOT_ESTABLISHED';action_authority:false};
export type Followup={followup_id:string;result:{baseline_review_id:string;successor_review_id:string;status:string;action_authority:false}};
const ident=(x:string)=>{if(!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x))throw new Error('INVALID_IDENTIFIER');return encodeURIComponent(x);};
export class ManagerApiError extends Error{constructor(readonly code:string,readonly status:number,readonly unknownWrite:boolean){super(code);}}
export function managerApi(transport:ManagerTransport){
 async function call<T>(method:string,path:string,body?:unknown,readOnlyCalculation=false):Promise<T>{
  const write=method!=='GET'&&!readOnlyCalculation;let response:Response;
  try{response=await transport(path,{method,cache:'no-store',redirect:'error',headers:{accept:'application/json',...(body!==undefined?{'content-type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});}catch{throw new ManagerApiError('TRANSPORT_UNAVAILABLE',0,write);}
  let x:any;try{x=await response.json();}catch{throw new ManagerApiError('RESPONSE_INVALID',response.status,write);}
  if(!response.ok||x?.ok!==true)throw new ManagerApiError(typeof x?.error==='string'?x.error:'REQUEST_REJECTED',response.status,write&&response.status>=500);
  return x as T;
 };
 const field=(id:string)=>'/api/v1/manager/fields/'+ident(id);
 const soil=(id:string)=>'/api/v1/fields/'+ident(id)+'/soil-documents';
 const reviews=(id:string)=>field(id)+'/crop-reviews';
 const review=(id:string,r:string)=>reviews(id)+'/'+ident(r);
 return {
  lands:()=>call<{fields:ManagedField[];workspace_name?:string;additional_registration_field_id?:string}>('GET','/api/v1/manager/fields'),
  create:(body:{field_id:string;name:string;area_ha?:number})=>call<{field_id:string;field_access_grant_issued:false}>('POST','/api/v1/manager/fields',body),
  resources:(id:string)=>call<FieldResources>('GET',field(id)+'/resources'),
  deviceConnections:(id:string)=>call<ManagerDeviceConnectionsV1>('GET',field(id)+'/resources/device-connections'),
  connectDevice:(id:string,device:string)=>call<ManagerDeviceConnectionReceiptV1>('POST',field(id)+'/resources/device-connections/'+ident(device),{}),
  connectDeviceBatch:(id:string,proposal:Pick<ManagerDeviceConnectionProposalV1,'proposal_sha256'|'device_ids'>)=>call<ManagerDeviceConnectionBatchReceiptV1>('POST',field(id)+'/resources/device-connections/batch',{proposal_sha256:proposal.proposal_sha256,device_ids:[...proposal.device_ids]}),
  boundary:(id:string)=>call<Boundary>('GET',field(id)+'/geometry'),
  recordedContext:(id:string)=>call<RetainedPublicContext>('GET',field(id)+'/recorded-context'),
  updateLandDetails:(id:string,body:{name:string;area_ha:number|null;expected_updated_ts_ms:number})=>call<{field_id:string;updated_ts_ms:number}>('PUT',field(id),body),
  updateBoundary:(id:string,geometry:Geometry,expected_updated_ts_ms:number)=>call<{updated_ts_ms:number}>('PUT',field(id),{polygon_geojson:geometry,expected_updated_ts_ms}),
  documents:(id:string)=>call<{field_id:string;authority_ceiling:string;scientific_qualification:string;documents:SoilDoc[]}>('GET',soil(id)),
  upload:(id:string,body:{document_id:string;original_name:string;source_label:string;original_base64:string;previous_revision:number;previous_original_sha256:string|null})=>call<SoilUploadReceipt>('POST',soil(id),body),
  confirm:(id:string,d:DocumentRef)=>call<SoilConfirmationReceipt>('POST',soil(id)+'/'+ident(d.document_id)+'/confirm',{revision:d.revision,candidate_sha256:d.candidate_sha256,confirm:true}),
  reviews:(id:string)=>call<{reviews:Review[];more_history_available:boolean}>('GET',reviews(id)),
  createReview:(id:string,body:ReviewIntent)=>call<unknown>('POST',reviews(id),body),
  assessment:(id:string,r:string)=>call<Assessment>('GET',review(id,r)+'/native-assessment'),
  assess:(id:string,r:string,maxExecutionMs?:number)=>call<Assessment>('POST',review(id,r)+'/native-assessment',maxExecutionMs===undefined?{}:{execution_mode:'BOUNDED_ASYNC',max_execution_ms:maxExecutionMs}),
  knowledgeEvidence:(id:string,r:string)=>call<AdrEvidence>('GET',review(id,r)+'/knowledge-evidence'),
  climateContext:(id:string,r:string)=>call<ClimateContext>('GET',review(id,r)+'/climate-context'),
  scientificResult:(id:string,r:string)=>call<ScientificResult>('GET',review(id,r)+'/scientific-result'),
  observations:(id:string,cursor?:string)=>call<ObservationPage>('GET',field(id)+'/observations?limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):'')),
  researchScenarios:async(id:string)=>{const x=await call<ManagerResearchResult>('GET',field(id)+'/research-scenarios');if(x.field_id!==id||x.mode!=='PRECOMPUTED_PRIVATE_RESEARCH_ONLY'||x.production!==false||x.action_authority!==false||x.observed_state!=='HOLD_OBSERVED_ROOT_ZONE_STATE'||x.point_count!==1296||x.results?.length!==6||x.results.some(r=>r.native.schema_version!=='mcft_pv03_research_scenario_set_v1'||r.native.scientific_config.scope.field_id!==id||r.native.action_authorized!==false||r.native.production_eligible!==false||r.native.formal_eligible!==false||r.native.options.length!==3||r.native.options.some(o=>o.points.length!==72)))throw new ManagerApiError('RESEARCH_RESPONSE_MISMATCH',409,false);return x;},
  customerNativeTwin:(id:string)=>call<CustomerNativeTwin>('GET',field(id)+'/customer-native-twin'),
  customerNativeScenarios:async(id:string,body:NativeScenarioRequest):Promise<NativeScenarioResult>=>{
   const result=await call<NativeScenarioResult>('POST',field(id)+'/customer-native-twin/scenarios',body,true);
   const n=result.native,e=body.exact_pair;
   if(result.action_authority!==false||n?.schema_version!=='mcft_pv03_persisted_prediction_scenarios_v1'||n.test_only!==true||n.formal_eligible!==false||n.production_eligible!==false||n.action_authorized!==false||
     n.scope?.field_id!==id||n.state_record?.object_ref!==e.state_record_ref||n.state_record?.object_hash!==e.state_record_hash||
     n.forecast_record?.object_ref!==e.forecast_record_ref||n.forecast_record?.object_hash!==e.forecast_record_hash||
     !Array.isArray(n.options)||n.options.length!==body.alternatives.length+1||
     n.options.some((o,i)=>o.scenario_id!==(i===0?'NO_IRRIGATION':body.alternatives[i-1].scenario_id)||!Array.isArray(o.points)||o.points.length!==72||o.points.some((p,j)=>p.horizon_hour!==j+1||typeof p.storage_mean_mm!=='string'||!/^\d+\.\d{6}$/.test(p.storage_mean_mm))))throw new ManagerApiError('NATIVE_SCENARIO_RESPONSE_MISMATCH',409,false);
   return result;
  },
  historicalForecast:(id:string)=>call<HistoricalForecast>('GET',field(id)+'/historical-forecast'),
  followups:(id:string,r:string)=>call<{followups:Followup[];more_history_available:boolean}>('GET',review(id,r)+'/followups'),
  linkFollowup:(id:string,r:string,body:{followup_id:string;successor_review_id:string})=>call<unknown>('POST',review(id,r)+'/followups',body)
 };
}
export type ManagerApi=ReturnType<typeof managerApi>;
export function parsePolygon(text:string):Geometry {
 const x=JSON.parse(text);
 if(x?.type!=='Polygon'||!Array.isArray(x.coordinates)||x.coordinates.length!==1||!Array.isArray(x.coordinates[0]))throw Error('POLYGON_REQUIRED');
 const ring=x.coordinates[0];if(ring.length<4||ring.length>5000||!ring.every((p:unknown)=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90)||JSON.stringify(ring[0])!==JSON.stringify(ring[ring.length-1]))throw Error('POLYGON_REQUIRED');
 return {type:'Polygon',coordinates:[ring]};
}
// GeoJSON without a CRS member is WGS84 longitude/latitude. This file
// intake must check explicit legacy CRS metadata before the existing polygon
// parser normalizes it away. Do not guess an EPSG axis order or reproject.
export function parseManagerBoundaryImportV1(text:string):Geometry {
 const raw=JSON.parse(text);
 const longitudeLatitudeCRS84=(crs:unknown):boolean=>{
  if(!crs||typeof crs!=='object'||Array.isArray(crs))return false;
  const c=crs as Record<string,unknown>,props=c.properties;
  if(c.type!=='name'||Object.keys(c).sort().join(',')!=='properties,type'||!props||typeof props!=='object'||Array.isArray(props)||Object.keys(props).join(',')!=='name')return false;
  const name=(props as Record<string,unknown>).name;
  return name==='OGC:CRS84'||name==='urn:ogc:def:crs:OGC:1.3:CRS84';
 };
 const check=(value:unknown)=>{
  if(value&&typeof value==='object'&&Object.prototype.hasOwnProperty.call(value,'crs')&&!longitudeLatitudeCRS84((value as Record<string,unknown>).crs))
   throw Error("边界文件坐标系不明确或不受支持，请导出 WGS84 经度/纬度 GeoJSON（CRS84）。");
 };
 check(raw);
 const geometry=raw?.type==='Feature'?raw.geometry:raw;
 check(geometry);
 return parsePolygon(JSON.stringify(geometry));
}
export function documentRef(d:SoilDoc):DocumentRef{return {document_id:d.document_id,revision:d.revision,candidate_sha256:d.candidate_sha256};}
export async function csvBase64(file:File):Promise<string>{if(!/\.csv$/i.test(file.name)||file.size===0||file.size>65536)throw Error('CSV_REQUIRED');const bytes=new Uint8Array(await file.arrayBuffer());let raw='';for(const b of bytes)raw+=String.fromCharCode(b);return btoa(raw);}

export type CustomerNativeTwin={ok:true;action_authority:false;approval_ref:string;native:{schema_version:'mcft_customer_native_runtime_read_v1';runtime_chain_id:string;request_scope?:{field_id:string;season_id:string;zone_id:string};test_only:true;formal_eligible:false;production_eligible:false;state_record:{object_ref:string;object_hash:string;source_fact_ref:string};forecast_record:{object_ref:string;object_hash:string;source_fact_ref:string};state:unknown;selected_evidence_refs:unknown;parameter_source_resolution:unknown;customer_native_content_hash:string;forecast:{points:({horizon_hour:number;target_time:string}&Record<string,string|number|null>)[]}&Record<string,unknown>}};

export type NativeScenarioRequest={exact_pair:{state_record_ref:string;state_record_hash:string;forecast_record_ref:string;forecast_record_hash:string};alternatives:{scenario_id:string;events:{application_time:string;effective_irrigation_mm:string;assumption_ref:string}[]}[]};
export type NativeScenarioResult={ok:true;approval_ref:string;action_authority:false;native:{schema_version:'mcft_pv03_persisted_prediction_scenarios_v1';test_only:true;formal_eligible:false;production_eligible:false;action_authorized:false;scope:{field_id:string};runtime_chain_id:string;state_record:{object_ref:string;object_hash:string};forecast_record:{object_ref:string;object_hash:string};issued_at:string;config_hash:string;forcing_hash:string;baseline_trajectory_hash:string;scenario_set_hash:string;options:{scenario_id:string;points:{horizon_hour:number;target_time:string;storage_mean_mm:string;[key:string]:unknown}[];delta_from_baseline:unknown;aggregates:unknown}[];limitations:unknown}};

export type ManagerResearchResult={ok:true;mode:'PRECOMPUTED_PRIVATE_RESEARCH_ONLY';field_id:string;archive_sha256:string;source_head:string;field_source_sha256:string;soil_source_sha256:string;geometry_hash:string;point_count:number;observed_state:'HOLD_OBSERVED_ROOT_ZONE_STATE';production:false;action_authority:false;history:{pdok_id:string;properties:Record<string,unknown>;soil_units:{code:string;field_fraction:number;intersection_m2:number}[];historical_borehole:string[]};inputs:{assumptions:Record<string,unknown>;report:Record<string,unknown>;staringreeks:Record<string,unknown>};results:{summary:{profile:string;cluster:number;definition:string;math_config:Record<string,string>};native:{schema_version:'mcft_pv03_research_scenario_set_v1';scientific_config:{scope:{field_id:string};logical_time:string;effective_until:string};config_hash:string;scenario_set_hash:string;action_authorized:false;production_eligible:false;formal_eligible:false;options:NativeScenarioResult['native']['options'];limitations:string[]}}[]};
