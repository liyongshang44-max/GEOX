import {createHash} from 'node:crypto';
import {MANITOBA_GRAIN_SOWING_SOURCE_V1 as MB,MANITOBA_GRAIN_SOWING_SOURCE_DIGEST_V1 as MB_HASH} from './manitoba-grain-maize-sowing-source-v1.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
const stable=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
const digest=v=>hash(stable(v));
const keys=['tenant_id','project_id','group_id','field_id'];
const text=v=>typeof v==='string'&&v.trim()===v&&v.length>0;
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const time=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const num=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const refOK=(v,p,cutoff)=>v&&keys.every(k=>v.scope?.[k]===p[k])&&v.season_id===p.season_id&&text(v.fact_id)&&sha(v.content_sha256)&&time(v.issued_at)&&v.issued_at<=cutoff;
// Research reference parameters, not a field-calibrated prescription. Snapshot version of extracted numerical rules, not a publisher edition or document hash.
const SOURCE={id:'KWS-NL-MAIZE-SOWING-REFERENCE',version:'2026-12-14.v1',retrieved_on:'2026-12-14',density_depth_url:'https://www.kws.com/nl/nl/verhalen-evenementen/verhalen/nieuws-mais/controleer-de-juiste-zaaidiepte-en-zaaiafstand-tijdens-de-zaai-van-uw-maiszaad/',temperature_url:'https://www.kws.com/nl/nl/digitale-diensten/mykws/bodemtemperatuur/',timing_url:'https://www.kws.com/nl/nl/advies/zaaien/zaaitijd/mais/',bands:[[170,190,95000,100000],[200,230,90000,95000],[235,265,85000,90000]],grain_reduction_option:5000,ordinary_depth_cm:[3,4],light_high_drying_risk_depth_cm:[5,6],min_seed_depth_temperature_c:10};
const reviewedKeys=['schema','scope','season_id','fact_id','content_sha256','issued_at','review_ref','original_sha256','source_id','source_version','source_locator','region','crop_code','product_type','variety_name','season_start_date','season_end_date','soil_texture','high_drying_and_anchorage_risk','density','depth_cm'];
const exact=(o,allowed)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===allowed.length&&allowed.every(k=>Object.hasOwn(o,k));
const short=(v,limit)=>text(v)&&v.length<=limit;
const rangeOK=(v,min,max)=>Array.isArray(v)&&v.length===2&&num(v[0],min,max)&&num(v[1],v[0],max);
function validateReviewedCustomerSource(r,p,cutoff,site){
 if(!exact(r,reviewedKeys)||!exact(r.scope,keys)||!refOK(r,p,cutoff)||
  r.schema!=='GEOX_REVIEWED_CUSTOMER_SOWING_V1'||r.region!=='NL'||r.crop_code!=='CORN'||r.product_type!=='GRAIN_MAIZE'||
  r.season_start_date!==site.season_start_date||r.season_end_date!==site.season_end_date||
  !short(r.source_id,128)||!short(r.source_version,128)||!short(r.source_locator,256)||!short(r.review_ref,128)||!short(r.variety_name,256)||!sha(r.original_sha256)||
  !['HEAVY_CLAY_LOAM','LIGHT_SAND_LOESS'].includes(r.soil_texture)||r.soil_texture!==site.texture||
  !(r.soil_texture==='HEAVY_CLAY_LOAM'?r.high_drying_and_anchorage_risk===null:typeof r.high_drying_and_anchorage_risk==='boolean'&&r.high_drying_and_anchorage_risk===site.high_drying_and_anchorage_risk)||
  !exact(r.density,['basis','range'])||!['SOWN_SEEDS_PER_HA','ESTABLISHED_PLANTS_PER_HA'].includes(r.density.basis)||!rangeOK(r.density.range,1,1000000)||!r.density.range.every(Number.isSafeInteger)||!rangeOK(r.depth_cm,0.1,30))return false;
 const {content_sha256,...rest}=r;
 return digest(rest)===content_sha256;
}
// Current actual wall-clock retention in an independently authorized model
// is not a forecast or a real instrument qualification. Caller must verify
// source custody separately; this additional shape cannot authorize work.
function validCurrentModeledSowingCondition(c,p,programFact,cutoff,mb=false){
 const {content_sha256,...body}=c;
 const raw=mb?c.raw_temperature_depth_observations:c.raw_seed_depth_observations,cur=raw?.current,prev=raw?.previous;
 return c.semantics===(mb?'INDEPENDENT_CURRENT_MODELED_MB_FOUR_INCH_SEEDBED_OBSERVATION_NOT_REAL_MEASUREMENT':'INDEPENDENT_CURRENT_MODELED_SEEDBED_OBSERVATION_NOT_REAL_MEASUREMENT')&&c.test_only===true&&c.production_hold===true&&c.physical_execution===false&&c.action_authority===false&&c.program_fact_id===programFact&&
  c.program_id===p.program_id&&text(c.source_ref)&&text(c.source_approval_ref)&&text(c.prior_condition_fact_id)&&sha(c.prior_condition_sha256)&&sha(c.source_evidence_sha256)&&digest(body)===content_sha256&&
  time(c.start)&&time(c.end)&&time(c.valid_until)&&time(c.actual_observed_at)&&time(c.actual_retained_at)&&c.issued_at===c.actual_retained_at&&c.start<=cutoff&&cutoff<c.end&&c.actual_observed_at>=c.start&&c.actual_observed_at<=c.actual_retained_at&&c.actual_retained_at<=cutoff&&
  Date.parse(cutoff)-Date.parse(c.actual_observed_at)<3600000&&(mb?c.raw_temperature_depth_required===true&&c.raw_seed_depth_required===undefined&&c.raw_seed_depth_observations===undefined&&
  c.observed_condition_semantics==='CURRENT_INDEPENDENT_MODELED_FIELD_STATE_NOT_FORECAST'&&text(c.field_support_ref)&&sha(c.field_support_sha256)&&time(c.field_observed_at)&&c.field_observed_at>=c.start&&c.field_observed_at<=c.actual_retained_at&&Date.parse(cutoff)-Date.parse(c.field_observed_at)<3600000:
  c.raw_seed_depth_required===true)&&cur?.ts_ms===Date.parse(c.actual_observed_at)&&cur?.value===c.soil_temperature_c&&prev?.value===c.previous_soil_temperature_c;
}
// Call only from the existing authorized server composition with exact Program, #240 projection and verified source records. This function checks identities, not caller authority or instrument calibration.
export function evaluateNlGrainMaizeSowingV1({test_only,program,evidence,site=null,seed_quality=null,conditions=[],reviewed_reference}={}){
  const p=program?.payload,cutoff=evidence?.decision_cutoff;
  const reviewed=reviewed_reference!==undefined,mb=site?.region==='CA-MB';
  const base={kind:'SOWING',source:structuredClone(mb?MB:SOURCE),source_parameters_sha256:mb?MB_HASH:digest(SOURCE),test_only:true,production_eligible:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
  const catalogSite=site?.source_catalog_version==='GEOX_PRODUCTION_KNOWLEDGE_CATALOG_V1';
  const stop=reason=>{const r={...base,...(reviewed?{source:null,source_parameters_sha256:null}:{}),...(catalogSite?{source_rights_status:site.source_rights_status??'NOT_ESTABLISHED'}:{}),status:'NOT_EVALUATED',reasons:[reason],measure:null,candidate_windows:[]};return {...r,result_sha256:digest(r)};};
  if(test_only!==true)return stop('TEST_ONLY_REQUIRED');
  if(!p||program.source!=='manager/field-program/v1'||p.status!=='DRAFT'||!keys.every(k=>text(p[k])&&evidence?.scope?.[k]===p[k])||!text(program.fact_id)||!text(p.program_id)||!text(p.season_id)||!time(program.occurred_at)||!time(cutoff)||program.occurred_at>cutoff||evidence.program_fact_id!==program.fact_id||evidence.program_id!==p.program_id||evidence.season_id!==p.season_id)return stop('PROGRAM_EVIDENCE_MISMATCH');
  const {input_sha256,...exact}=evidence;
  if(digest(exact)!==input_sha256||evidence.semantics!=='MANAGER_DECLARED_INPUT_TRACE_ONLY'||evidence.test_only!==true||evidence.action_authority!==false)return stop('INPUT_DIGEST_OR_SEMANTICS_INVALID');
  if(p.crop_code!=='CORN'||p.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE'||evidence.crop_code!==p.crop_code||evidence.product_type!=='GRAIN_MAIZE')return stop('CROP_OR_PRODUCT_OUTSIDE_REFERENCE');
  if(catalogSite&&site.source_rights_status!=='ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION')return stop(site.source_rights_status==='LOCAL_SOURCE_DISCOVERY_REQUIRED'?'LOCAL_SOWING_SOURCE_NOT_CATALOGUED':site.source_rights_status==='REGION_UNRESOLVED'?'REGION_UNRESOLVED':'SOURCE_RIGHTS_NOT_ESTABLISHED');
  if(!refOK(site,p,cutoff)||(!mb&&site.region!=='NL')||site.reference_applicability!=='REFERENCE_DOMAIN_MATCHED'||!day(site.season_start_date)||!day(site.season_end_date)||site.season_end_date<site.season_start_date)return stop('LOCAL_REFERENCE_DOMAIN_NOT_ESTABLISHED');
  if(mb){
    // The version opt-in is part of the exact retained site fact. Historical
    // Manitoba site facts without it must reproduce the original hash.
    if(site.whole_seed_requirement_version!==undefined&&site.whole_seed_requirement_version!=='WHOLE_SEED_REQUIREMENT_V1')return stop('MANITOBA_WHOLE_SEED_REQUIREMENT_VERSION_UNSUPPORTED');
    const {content_sha256,...siteBody}=site;
    if(reviewed||catalogSite||digest(siteBody)!==content_sha256||site.program_fact_id!==program.fact_id||site.program_id!==p.program_id||
      site.source_manifest_sha256!==MB_HASH||site.source_content_sha256!==MB.source_sha256||site.source_version!==MB.version||site.source_rights_status!==MB.rights||site.source_attribution!==MB.attribution||site.source_bytes_retained!==true||
      site.source_lane!=='INDEPENDENT_SIMULATED_DEV_ONLY'||site.scientific_qualification!=='NOT_ESTABLISHED'||site.test_only!==true||site.action_authority!==false||site.physical_execution!==false||!text(site.source_approval_ref)||
      !text(site.boundary_ref)||!sha(site.boundary_sha256)||!text(site.region_support_ref)||!sha(site.region_support_sha256)||!text(site.model_calendar_ref)||!sha(site.model_calendar_sha256)||
      !text(site.applicability_support_ref)||!sha(site.applicability_support_sha256)||site.applicability_semantics!=='INDEPENDENT_LOCAL_HYBRID_ENVIRONMENT_ORDINARY_GRAIN_MODEL_SUPPORT'||
      site.ordinary_conditions!==true||site.well_drained!==true||site.fertility_suitable!==true||site.seed_zone_moisture_suitable!==true||site.texture!=='ORDINARY_LOAM'||!num(site.target_established_plants_per_acre,MB.ordinary_population_range[0],MB.ordinary_population_range[1])||
      !time(site.valid_until)||site.valid_until<=cutoff)return stop('MANITOBA_SOWING_SOURCE_OR_LOCAL_APPLICABILITY_NOT_ESTABLISHED');
  }
  // Only the separately admitted modeled calendar can bind a logical
  // production season to current wall-clock evidence. Historic references
  // without an explicit marker retain their original wall-date checking.
  const logical=mb&&site.production_hold===true&&site.model_season_clock==='INDEPENDENT_LOGICAL_MODEL_SEASON_NOT_WALL_CLOCK_V1';
  if(site.model_season_clock!==undefined&&(!logical||!day(site.model_season_day)||site.model_season_day<site.season_start_date||site.model_season_day>site.season_end_date))return stop('MODELED_SEASON_CALENDAR_NOT_ESTABLISHED');
  const seasonContains=c=>logical?c.production_hold===true&&c.modeled_day===site.model_season_day&&c.model_calendar_sha256===site.model_calendar_sha256:c.start.slice(0,10)>=site.season_start_date&&c.end.slice(0,10)<=site.season_end_date;
  // An explicit private selection never falls back to unrelated public or legacy density figures.
  if(reviewed&&!validateReviewedCustomerSource(reviewed_reference,p,cutoff,site))return stop('REVIEWED_CUSTOMER_SOWING_REFERENCE_INVALID');
  if(reviewed&&reviewed_reference.density.basis!=='SOWN_SEEDS_PER_HA')return stop('REVIEWED_REFERENCE_NOT_A_SOWN_SEED_RATE');
  if(reviewed){
    const r=reviewed_reference;
    base.source={id:r.source_id,version:r.source_version,definition:r.schema,reference_fact_id:r.fact_id,reference_sha256:r.content_sha256,original_sha256:r.original_sha256,locator:r.source_locator,use_ceiling:'CUSTOMER_INTERNAL_TEST_ONLY_SOWING_REFERENCE'};
    base.source_parameters_sha256=digest({density:r.density,depth_cm:r.depth_cm});
  }
  const s=evidence.seed,area=p.targets?.planned_area_ha;
  const reasons=[],missing=[];
  if(!num(area,0.0001,1e6))missing.push('EXACT_PLANNED_AREA_HA');
  const seedOK=s&&s.crop_code===p.crop_code&&text(s.variety_name)&&text(s.lot_code)&&text(s.supplier)&&s.source_kind==='RETAINED_ORIGINAL'&&sha(s.original_sha256)&&s.original_sha256===evidence.seasonal_ref?.original_sha256&&text(evidence.seasonal_ref?.fact_id);
  if(!seedOK)missing.push('EXACT_SEED_LABEL_LOT_AND_SUPPLIER');
  if(reviewed&&(!seedOK||s.variety_name!==reviewed_reference.variety_name))return stop('REVIEWED_CUSTOMER_SOWING_VARIETY_UNMATCHED');
  const fao=seedOK&&s.maturity_system==='FAO'&&/^[0-9]{3}$/.test(s.maturity_value??'')?Number(s.maturity_value):null;
  const band=SOURCE.bands.find(b=>fao!==null&&fao>=b[0]&&fao<=b[1]);
  if(!mb&&!reviewed&&!band)missing.push('APPLICABLE_FAO_MATURITY_CLASS');
  if(mb&&(!seedOK||s.variety_name!==site.cultivar_name||s.maturity_system!==site.cultivar_maturity_system||s.maturity_value!==site.cultivar_maturity_value||!text(site.cultivar_maturity_system)||!text(site.cultivar_maturity_value)))return stop('MANITOBA_LOCAL_HYBRID_IDENTITY_NOT_ESTABLISHED');
  // Source explicitly permits a 5,000 seeds/ha reduction for grain use. The lower-density option is a planning scenario, not a proven optimum or a second deduction for germination.
  let range=mb?null:reviewed?reviewed_reference.density.range.slice():band?[band[2]-SOURCE.grain_reduction_option,band[3]-SOURCE.grain_reduction_option]:null;
  let rate=range?(range[0]+range[1])/2:null;
  const depthRange=mb?MB.ordinary_seed_depth_cm.slice():reviewed?reviewed_reference.depth_cm.slice():site.texture==='HEAVY_CLAY_LOAM'?SOURCE.ordinary_depth_cm:site.texture==='LIGHT_SAND_LOESS'&&typeof site.high_drying_and_anchorage_risk==='boolean'?(site.high_drying_and_anchorage_risk?SOURCE.light_high_drying_risk_depth_cm:SOURCE.ordinary_depth_cm):null;
  if(!depthRange)missing.push('SOIL_TEXTURE_AND_DRYING_ANCHORAGE_RISK');
  const depth=depthRange?(depthRange[0]+depthRange[1])/2:null;
  let quantity=rate!==null&&num(area,0.0001,1e6)?Math.ceil(rate*area):null;
  const qualityOK=seedOK&&refOK(seed_quality,p,cutoff)&&seed_quality.lot_code===s.lot_code&&seed_quality.seed_label_sha256===s.original_sha256&&(!mb||(
    seed_quality.program_fact_id===program.fact_id&&seed_quality.program_id===p.program_id&&seed_quality.variety_name===s.variety_name&&seed_quality.semantics==='INDEPENDENT_CURRENT_MODELED_SEED_LOT_QUALITY_NOT_REAL_CERTIFICATION'&&
    seed_quality.test_only===true&&seed_quality.action_authority===false&&seed_quality.physical_execution===false&&text(seed_quality.source_ref)&&text(seed_quality.source_approval_ref)&&seed_quality.source_approval_ref!==site.source_approval_ref&&time(seed_quality.valid_until)&&seed_quality.valid_until>cutoff&&
    digest(Object.fromEntries(Object.entries(seed_quality).filter(([k])=>k!=='content_sha256')))===seed_quality.content_sha256));
  const packageSize=qualityOK&&Number.isSafeInteger(seed_quality.seeds_per_package)&&seed_quality.seeds_per_package>0?seed_quality.seeds_per_package:null;
  const emergence=qualityOK&&num(seed_quality.field_emergence_fraction,0,1)?seed_quality.field_emergence_fraction:null;
  const tkw=qualityOK&&num(seed_quality.thousand_seed_mass_g,0.001,2000)?seed_quality.thousand_seed_mass_g:null;
  if(packageSize===null)missing.push('LOT_SEEDS_PER_PACKAGE');
  if(emergence===null)missing.push('LOT_FIELD_EMERGENCE_FRACTION');
  if(mb){
    if(!qualityOK||packageSize===null||emergence===null||emergence<=0)return stop('MANITOBA_CURRENT_LOT_SURVIVAL_AND_PACKAGE_SUPPORT_REQUIRED');
    // Provincial RATE uses target final plants and independently expected
    // survival. Convert source acre units once, not NL maturity bands or its
    // grain reduction. The existing quantity/package path remains unchanged.
    rate=site.target_established_plants_per_acre/MB.acre_to_ha/emergence;
    range=MB.ordinary_population_range.map(n=>n/MB.acre_to_ha/emergence);
    quantity=Number.isFinite(rate)&&num(area,0.0001,1e6)&&Number.isSafeInteger(Math.ceil(rate*area))?Math.ceil(rate*area):null;
  }
  // A forecast window is admissible only within a provider's explicit valid interval with conditions at the selected depth. No seasonal extrapolation, no air-temperature substitution.
  const windows=[];const checks=[];const observedWindows=[];const hasObserved=Array.isArray(conditions)&&conditions.some(c=>c?.evidence_kind==='CURRENT_OBSERVED_TEST_ONLY');
  if(!Array.isArray(conditions)||conditions.length>168)return stop('CONDITIONS_INVALID');
  for(const c of reviewed?[]:conditions){
    const r=[];
    const observed=c?.evidence_kind==='CURRENT_OBSERVED_TEST_ONLY';
    const observedTimes=observed&&validCurrentModeledSowingCondition(c,p,program.fact_id,cutoff,mb);
    if(!refOK(c,p,cutoff)||(!observed&&!['FIELD_FORECAST','ISOLATED_FIXTURE'].includes(c.evidence_kind))||!time(c.start)||!time(c.end)||(!observed&&c.start<cutoff)||(observed&&!observedTimes)||c.end<=c.start||!time(c.valid_until)||c.end>c.valid_until||Date.parse(c.end)-Date.parse(cutoff)>72*3600000||!seasonContains(c)){checks.push({fact_id:c?.fact_id??null,reasons:['CONDITION_SCOPE_OR_VALIDITY_INVALID']});continue;}
    if(mb){
      const {content_sha256,...cb}=c;
      if(digest(cb)!==content_sha256||c.program_fact_id!==program.fact_id||c.program_id!==p.program_id||c.test_only!==true||c.physical_execution!==false||c.action_authority!==false||
        c.temperature_support_semantics!=='INDEPENDENT_MODELED_TEMPERATURE_AT_4_INCHES_NOT_SEED_DEPTH'||c.temperature_support_depth_cm!==MB.temperature_support_depth_cm||c.depth_cm!==depth||
        c.model_calendar_sha256!==site.model_calendar_sha256||!day(c.modeled_day)||c.modeled_day.slice(5)<MB.ordinary_ideal_sowing_month_day[0]||c.modeled_day.slice(5)>MB.ordinary_ideal_sowing_month_day[1]||
        !text(c.source_ref)||!text(c.source_approval_ref)||c.end>site.valid_until||c.end>seed_quality.valid_until)r.push('MANITOBA_MODELED_DATE_TEMPERATURE_SUPPORT_OR_CURRENT_SOURCE_NOT_ESTABLISHED');
      if(!num(c.soil_temperature_c,...MB.ordinary_optimum_temperature_c))r.push('MANITOBA_ORDINARY_FOUR_INCH_OPTIMUM_NOT_ESTABLISHED');
    }else if(depth===null||c.depth_cm!==depth||!num(c.soil_temperature_c,-30,60)||!num(c.previous_soil_temperature_c,-30,60))r.push('SEED_DEPTH_TEMPERATURE_OR_TREND_MISSING');
    else {if(c.soil_temperature_c<SOURCE.min_seed_depth_temperature_c)r.push('SOIL_TOO_COLD');if(c.soil_temperature_c<=c.previous_soil_temperature_c)r.push('SOIL_NOT_WARMING');}
    // Normal isolated seedbed source may add a retained actual raw pair as
    // a conservative veto. The original minimum-temperature and rising
    // rule is applied here, not by the simulator or source assembler.
    // Preserve historical forecast-only references byte-identically.
    if(mb||observed||c.raw_seed_depth_required===true||c.raw_seed_depth_observations!==undefined){
      const raw=mb?c.raw_temperature_depth_observations:c.raw_seed_depth_observations,cur=raw?.current,prev=raw?.previous;
      const observation=o=>o&&text(o.fact_id)&&text(o.raw_ref)&&sha(o.content_sha256)&&sha(o.raw_sha256)&&
        Number.isSafeInteger(o.ts_ms)&&o.ts_ms<=Date.parse(cutoff)&&num(o.value,-30,60);
      if(raw?.semantics!==(mb?'EXACT_SIMULATED_MB_FOUR_INCH_TEMPERATURE_OBSERVATION_PAIR_TEST_ONLY':'EXACT_SIMULATED_SEED_DEPTH_OBSERVATION_PAIR_TEST_ONLY')||
        !text(raw.source_support_ref)||!sha(raw.source_support_sha256)||raw.depth_cm!==(mb?MB.temperature_support_depth_cm:depth)||
        !observation(cur)||!observation(prev)||cur.fact_id===prev.fact_id||cur.raw_ref===prev.raw_ref||
        cur.ts_ms<=prev.ts_ms||cur.ts_ms-prev.ts_ms>3600000||Date.parse(cutoff)-cur.ts_ms>=3600000){
        r.push('CURRENT_SEED_DEPTH_OBSERVATIONS_NOT_ESTABLISHED');
      }else{
        if(mb){if(!num(cur.value,...MB.ordinary_optimum_temperature_c))r.push('MANITOBA_CURRENT_FOUR_INCH_OPTIMUM_NOT_ESTABLISHED');}
        else{if(cur.value<SOURCE.min_seed_depth_temperature_c)r.push('CURRENT_SOIL_TOO_COLD');if(cur.value<=prev.value)r.push('CURRENT_SOIL_NOT_WARMING');}
      }
    }
    for(const [k,bad,unknown] of [['seedbed_fine','SEEDBED_UNSUITABLE','SEEDBED_UNKNOWN'],['trafficable','NOT_TRAFFICABLE','TRAFFICABILITY_UNKNOWN'],['moist_seed_zone','SEED_ZONE_NOT_MOIST','SEED_ZONE_MOISTURE_UNKNOWN'],['no_frost_risk','FROST_RISK','FROST_RISK_UNKNOWN'],['no_rain_access_risk','RAIN_ACCESS_RISK','RAIN_ACCESS_RISK_UNKNOWN']])if(c[k]!==true)r.push(c[k]===false?bad:unknown);
    checks.push({fact_id:c.fact_id,source_sha256:c.content_sha256,evidence_kind:c.evidence_kind,start:c.start,end:c.end,reasons:r});
    if(!r.length&&rate!==null&&depth!==null&&quantity!==null){
      if(observed){
        if(mb&&site.whole_seed_requirement_version!=='WHOLE_SEED_REQUIREMENT_V1')r.push('MANITOBA_CURRENT_WHOLE_SEED_REFERENCE_NOT_ESTABLISHED');
        else if(!qualityOK||packageSize===null||emergence===null||emergence<=0)r.push('CURRENT_SEED_LOT_QUALITY_NOT_ESTABLISHED');
        else observedWindows.push({start:c.start,end:c.end,condition_fact_id:c.fact_id,condition_source_sha256:c.content_sha256,source_ref:c.source_ref,source_approval_ref:c.source_approval_ref,actual_observed_at:c.actual_observed_at,actual_retained_at:c.actual_retained_at,prior_condition_fact_id:c.prior_condition_fact_id,status:'CURRENT_OBSERVED_REFERENCE_ONLY'});
      }else windows.push({start:c.start,end:c.end,condition_fact_id:c.fact_id,evidence_kind:c.evidence_kind,status:'CONDITIONAL_REFERENCE_WINDOW',...(logical?{model_calendar_reference:{semantics:site.model_season_clock,modeled_day:site.model_season_day,model_calendar_sha256:site.model_calendar_sha256,season_start_date:site.season_start_date,season_end_date:site.season_end_date,test_only:true,production_hold:true,action_authority:false,physical_execution:false}}:{})});
    }
  }
  if(reviewed)missing.push('REVIEWED_SOWING_WINDOW_METHOD_NOT_ESTABLISHED');
  else if(!conditions.length)missing.push('VALID_FIELD_SOWING_CONDITION_FORECAST');
  if(!windows.length)reasons.push('NO_SUPPORTED_SOWING_WINDOW');
  const measure=rate!==null&&depth!==null&&quantity!==null?{kind:'SOWING',area_ha:area,seed_rate_seeds_per_ha:rate,depth_cm:depth}:null;
  const result={...base,status:measure?'REFERENCE_CANDIDATE':'PARTIAL_INPUT',sowing_readiness:windows.length?'CONDITIONAL_WINDOW_AVAILABLE':'WAIT_OR_CHECK',scope:evidence.scope,program_fact_id:program.fact_id,season_id:p.season_id,decision_cutoff:cutoff,input_sha256,site_ref:{fact_id:site.fact_id,content_sha256:site.content_sha256},seed_quality_ref:qualityOK?{fact_id:seed_quality.fact_id,content_sha256:seed_quality.content_sha256}:null,seed_fact_id:evidence.seasonal_ref?.fact_id??null,variety_name:seedOK?s.variety_name:null,fao_class:mb?null:fao,...(mb?{regional_method:'MANITOBA_GRAIN_ORDINARY_TARGET_STAND_REFERENCE_V1',target_established_plants_per_acre:site.target_established_plants_per_acre,seed_rate_basis:'LOT_SURVIVAL_ADJUSTED_ESTABLISHED_PLANTS_PER_ACRE',source_manifest_sha256:MB_HASH}:{}),source_seed_rate_range_seeds_per_ha:mb?range:reviewed?range:band?band.slice(2):null,grain_option_range_seeds_per_ha:range,depth_range_cm:depthRange?.slice()??null,measure,...(mb&&site.whole_seed_requirement_version==='WHOLE_SEED_REQUIREMENT_V1'&&Number.isSafeInteger(quantity)&&quantity>0&&qualityOK?{whole_seed_requirement_reference:{semantics:'WHOLE_SEED_REQUIREMENT_CEIL_ONCE_REFERENCE_NOT_ACTUAL',quantity_unit:'SEEDS',seed_fact_id:evidence.seasonal_ref.fact_id,seed_label_sha256:s.original_sha256,lot_code:s.lot_code,seed_quality_ref:{fact_id:seed_quality.fact_id,content_sha256:seed_quality.content_sha256}}}:{}),seed_requirements:{seeds:quantity,packages:quantity!==null&&packageSize!==null?Math.ceil(quantity/packageSize):null,mass_kg:quantity!==null&&tkw!==null?quantity*tkw/1e6:null,expected_established_plants_per_ha:rate!==null&&emergence!==null?rate*emergence:null},candidate_windows:windows,...(hasObserved?{current_observed_readiness:observedWindows.length===1?'CURRENT_OBSERVED_REFERENCE_READY':'CURRENT_OBSERVED_REFERENCE_HOLD',current_observed_windows:observedWindows}:{}),condition_checks:checks,reasons,missing_inputs:missing,limitations:[...(mb?['MANITOBA_ORDINARY_MODEL_SUBDOMAIN_ONLY_NOT_ALL_SOWING_DATES_OR_HYBRIDS','FOUR_INCH_TEMPERATURE_NOT_SEED_DEPTH','ACTUAL_MODEL_DATE_DISTINCT_FROM_WALL_CLOCK','TARGET_STAND_AND_LOT_SURVIVAL_INDEPENDENTLY_SUPPORTED_NO_DEFAULT_85_PERCENT']:[]),'SOURCE_REFERENCE_NOT_OPTIMIZED_FOR_FIELD_OR_YIELD_TARGET',...(mb?['TARGET_STAND_NOT_OPTIMIZED_BY_THIS_REFERENCE']:['MIDPOINT_IS_PLANNING_SCENARIO_NOT_SOURCE_OPTIMUM']),'FIELD_EMERGENCE_USED_ONCE_NOT_A_SECOND_SEED_RATE_CORRECTION','NO_AUTOMATIC_DISPATCH_OR_PURCHASE','CONDITIONS_REQUIRE_INDEPENDENT_SOURCE_VALIDATION','72H_MAX_AND_SEASON_PERIOD_ARE_ENGINEERING_BOUNDS_NOT_AGRONOMIC_THRESHOLDS']};
  return {...result,result_sha256:digest(result)};
}
