import {createHash} from 'node:crypto';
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
// Call only from the existing authorized server composition with exact Program, #240 projection and verified source records. This function checks identities, not caller authority or instrument calibration.
export function evaluateNlGrainMaizeSowingV1({test_only,program,evidence,site=null,seed_quality=null,conditions=[],reviewed_reference}={}){
  const p=program?.payload,cutoff=evidence?.decision_cutoff;
  const reviewed=reviewed_reference!==undefined;
  const base={kind:'SOWING',source:structuredClone(SOURCE),source_parameters_sha256:digest(SOURCE),test_only:true,production_eligible:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
  const catalogSite=site?.source_catalog_version==='GEOX_PRODUCTION_KNOWLEDGE_CATALOG_V1';
  const stop=reason=>{const r={...base,...(reviewed?{source:null,source_parameters_sha256:null}:{}),...(catalogSite?{source_rights_status:site.source_rights_status??'NOT_ESTABLISHED'}:{}),status:'NOT_EVALUATED',reasons:[reason],measure:null,candidate_windows:[]};return {...r,result_sha256:digest(r)};};
  if(test_only!==true)return stop('TEST_ONLY_REQUIRED');
  if(!p||program.source!=='manager/field-program/v1'||p.status!=='DRAFT'||!keys.every(k=>text(p[k])&&evidence?.scope?.[k]===p[k])||!text(program.fact_id)||!text(p.program_id)||!text(p.season_id)||!time(program.occurred_at)||!time(cutoff)||program.occurred_at>cutoff||evidence.program_fact_id!==program.fact_id||evidence.program_id!==p.program_id||evidence.season_id!==p.season_id)return stop('PROGRAM_EVIDENCE_MISMATCH');
  const {input_sha256,...exact}=evidence;
  if(digest(exact)!==input_sha256||evidence.semantics!=='MANAGER_DECLARED_INPUT_TRACE_ONLY'||evidence.test_only!==true||evidence.action_authority!==false)return stop('INPUT_DIGEST_OR_SEMANTICS_INVALID');
  if(p.crop_code!=='CORN'||p.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE'||evidence.crop_code!==p.crop_code||evidence.product_type!=='GRAIN_MAIZE')return stop('CROP_OR_PRODUCT_OUTSIDE_REFERENCE');
  if(catalogSite&&site.source_rights_status!=='ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION')return stop(site.source_rights_status==='LOCAL_SOURCE_DISCOVERY_REQUIRED'?'LOCAL_SOWING_SOURCE_NOT_CATALOGUED':site.source_rights_status==='REGION_UNRESOLVED'?'REGION_UNRESOLVED':'SOURCE_RIGHTS_NOT_ESTABLISHED');
  if(!refOK(site,p,cutoff)||site.region!=='NL'||site.reference_applicability!=='REFERENCE_DOMAIN_MATCHED'||!day(site.season_start_date)||!day(site.season_end_date)||site.season_end_date<site.season_start_date)return stop('LOCAL_REFERENCE_DOMAIN_NOT_ESTABLISHED');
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
  if(!reviewed&&!band)missing.push('APPLICABLE_FAO_MATURITY_CLASS');
  // Source explicitly permits a 5,000 seeds/ha reduction for grain use. The lower-density option is a planning scenario, not a proven optimum or a second deduction for germination.
  const range=reviewed?reviewed_reference.density.range.slice():band?[band[2]-SOURCE.grain_reduction_option,band[3]-SOURCE.grain_reduction_option]:null;
  const rate=range?(range[0]+range[1])/2:null;
  const depthRange=reviewed?reviewed_reference.depth_cm.slice():site.texture==='HEAVY_CLAY_LOAM'?SOURCE.ordinary_depth_cm:site.texture==='LIGHT_SAND_LOESS'&&typeof site.high_drying_and_anchorage_risk==='boolean'?(site.high_drying_and_anchorage_risk?SOURCE.light_high_drying_risk_depth_cm:SOURCE.ordinary_depth_cm):null;
  if(!depthRange)missing.push('SOIL_TEXTURE_AND_DRYING_ANCHORAGE_RISK');
  const depth=depthRange?(depthRange[0]+depthRange[1])/2:null;
  const quantity=rate!==null&&num(area,0.0001,1e6)?Math.ceil(rate*area):null;
  const qualityOK=seedOK&&refOK(seed_quality,p,cutoff)&&seed_quality.lot_code===s.lot_code&&seed_quality.seed_label_sha256===s.original_sha256;
  const packageSize=qualityOK&&Number.isSafeInteger(seed_quality.seeds_per_package)&&seed_quality.seeds_per_package>0?seed_quality.seeds_per_package:null;
  const emergence=qualityOK&&num(seed_quality.field_emergence_fraction,0,1)?seed_quality.field_emergence_fraction:null;
  const tkw=qualityOK&&num(seed_quality.thousand_seed_mass_g,0.001,2000)?seed_quality.thousand_seed_mass_g:null;
  if(packageSize===null)missing.push('LOT_SEEDS_PER_PACKAGE');
  if(emergence===null)missing.push('LOT_FIELD_EMERGENCE_FRACTION');
  // A forecast window is admissible only within a provider's explicit valid interval with conditions at the selected depth. No seasonal extrapolation, no air-temperature substitution.
  const windows=[];const checks=[];
  if(!Array.isArray(conditions)||conditions.length>168)return stop('CONDITIONS_INVALID');
  for(const c of reviewed?[]:conditions){
    const r=[];
    if(!refOK(c,p,cutoff)||!['FIELD_FORECAST','ISOLATED_FIXTURE'].includes(c.evidence_kind)||!time(c.start)||!time(c.end)||c.start<cutoff||c.end<=c.start||!time(c.valid_until)||c.end>c.valid_until||Date.parse(c.end)-Date.parse(cutoff)>72*3600000||c.start.slice(0,10)<site.season_start_date||c.end.slice(0,10)>site.season_end_date){checks.push({fact_id:c?.fact_id??null,reasons:['CONDITION_SCOPE_OR_VALIDITY_INVALID']});continue;}
    if(depth===null||c.depth_cm!==depth||!num(c.soil_temperature_c,-30,60)||!num(c.previous_soil_temperature_c,-30,60))r.push('SEED_DEPTH_TEMPERATURE_OR_TREND_MISSING');
    else {if(c.soil_temperature_c<SOURCE.min_seed_depth_temperature_c)r.push('SOIL_TOO_COLD');if(c.soil_temperature_c<=c.previous_soil_temperature_c)r.push('SOIL_NOT_WARMING');}
    // Normal isolated seedbed source may add a retained actual raw pair as
    // a conservative veto. The original minimum-temperature and rising
    // rule is applied here, not by the simulator or source assembler.
    // Preserve historical forecast-only references byte-identically.
    if(c.raw_seed_depth_required===true||c.raw_seed_depth_observations!==undefined){
      const raw=c.raw_seed_depth_observations,cur=raw?.current,prev=raw?.previous;
      const observation=o=>o&&text(o.fact_id)&&text(o.raw_ref)&&sha(o.content_sha256)&&sha(o.raw_sha256)&&
        Number.isSafeInteger(o.ts_ms)&&o.ts_ms<=Date.parse(cutoff)&&num(o.value,-30,60);
      if(raw?.semantics!=='EXACT_SIMULATED_SEED_DEPTH_OBSERVATION_PAIR_TEST_ONLY'||
        !text(raw.source_support_ref)||!sha(raw.source_support_sha256)||raw.depth_cm!==depth||
        !observation(cur)||!observation(prev)||cur.fact_id===prev.fact_id||cur.raw_ref===prev.raw_ref||
        cur.ts_ms<=prev.ts_ms||cur.ts_ms-prev.ts_ms>3600000||Date.parse(cutoff)-cur.ts_ms>=3600000){
        r.push('CURRENT_SEED_DEPTH_OBSERVATIONS_NOT_ESTABLISHED');
      }else{
        if(cur.value<SOURCE.min_seed_depth_temperature_c)r.push('CURRENT_SOIL_TOO_COLD');
        if(cur.value<=prev.value)r.push('CURRENT_SOIL_NOT_WARMING');
      }
    }
    for(const [k,bad,unknown] of [['seedbed_fine','SEEDBED_UNSUITABLE','SEEDBED_UNKNOWN'],['trafficable','NOT_TRAFFICABLE','TRAFFICABILITY_UNKNOWN'],['moist_seed_zone','SEED_ZONE_NOT_MOIST','SEED_ZONE_MOISTURE_UNKNOWN'],['no_frost_risk','FROST_RISK','FROST_RISK_UNKNOWN'],['no_rain_access_risk','RAIN_ACCESS_RISK','RAIN_ACCESS_RISK_UNKNOWN']])if(c[k]!==true)r.push(c[k]===false?bad:unknown);
    checks.push({fact_id:c.fact_id,source_sha256:c.content_sha256,evidence_kind:c.evidence_kind,start:c.start,end:c.end,reasons:r});
    if(!r.length&&rate!==null&&depth!==null&&quantity!==null)windows.push({start:c.start,end:c.end,condition_fact_id:c.fact_id,evidence_kind:c.evidence_kind,status:'CONDITIONAL_REFERENCE_WINDOW'});
  }
  if(reviewed)missing.push('REVIEWED_SOWING_WINDOW_METHOD_NOT_ESTABLISHED');
  else if(!conditions.length)missing.push('VALID_FIELD_SOWING_CONDITION_FORECAST');
  if(!windows.length)reasons.push('NO_SUPPORTED_SOWING_WINDOW');
  const measure=rate!==null&&depth!==null&&quantity!==null?{kind:'SOWING',area_ha:area,seed_rate_seeds_per_ha:rate,depth_cm:depth}:null;
  const result={...base,status:measure?'REFERENCE_CANDIDATE':'PARTIAL_INPUT',sowing_readiness:windows.length?'CONDITIONAL_WINDOW_AVAILABLE':'WAIT_OR_CHECK',scope:evidence.scope,program_fact_id:program.fact_id,season_id:p.season_id,decision_cutoff:cutoff,input_sha256,site_ref:{fact_id:site.fact_id,content_sha256:site.content_sha256},seed_quality_ref:qualityOK?{fact_id:seed_quality.fact_id,content_sha256:seed_quality.content_sha256}:null,seed_fact_id:evidence.seasonal_ref?.fact_id??null,variety_name:seedOK?s.variety_name:null,fao_class:fao,source_seed_rate_range_seeds_per_ha:reviewed?range:band?band.slice(2):null,grain_option_range_seeds_per_ha:range,depth_range_cm:depthRange?.slice()??null,measure,seed_requirements:{seeds:quantity,packages:quantity!==null&&packageSize!==null?Math.ceil(quantity/packageSize):null,mass_kg:quantity!==null&&tkw!==null?quantity*tkw/1e6:null,expected_established_plants_per_ha:rate!==null&&emergence!==null?rate*emergence:null},candidate_windows:windows,condition_checks:checks,reasons,missing_inputs:missing,limitations:['SOURCE_REFERENCE_NOT_OPTIMIZED_FOR_FIELD_OR_YIELD_TARGET','MIDPOINT_IS_PLANNING_SCENARIO_NOT_SOURCE_OPTIMUM','FIELD_EMERGENCE_USED_ONCE_NOT_A_SECOND_SEED_RATE_CORRECTION','NO_AUTOMATIC_DISPATCH_OR_PURCHASE','CONDITIONS_REQUIRE_INDEPENDENT_SOURCE_VALIDATION','72H_MAX_AND_SEASON_PERIOD_ARE_ENGINEERING_BOUNDS_NOT_AGRONOMIC_THRESHOLDS']};
  return {...result,result_sha256:digest(result)};
}
