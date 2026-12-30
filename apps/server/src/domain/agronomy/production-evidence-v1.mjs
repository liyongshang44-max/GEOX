import { createHash } from 'node:crypto';
import {validateSeedLabelImageV1,MAX_SEED_LABEL_IMAGE_BYTES_V1} from '../field/manager_seed_label_image_validation_v1.mjs';

// Consume only server-resolved records from the existing authorized Manager readers.
// This projection is not an authorizer, an ADR evaluation, or a new persistence layer.
// Caller must check both source read grants (including the historical season selection),
// source-reader integrity, and current authority before capture and again before replay.
const keys = ['tenant_id','project_id','group_id','field_id'];
const id = v => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const sha = v => createHash('sha256').update(v).digest('hex');
const canonical = v => v === null || typeof v !== 'object' ? JSON.stringify(v) : Array.isArray(v) ? '['+v.map(canonical).join(',')+']' : '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
const digest = v => sha(canonical(v)); // GEOX soil_csv_p2_v1.ts canonical digest.
const instant = v => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const day = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
const label = v => typeof v === 'string' && v.length>0 && v.trim()===v;
const nullableLabel = v => v===null || label(v);
const number = v => v===null || typeof v==='number' && Number.isFinite(v) && v>=0;
function need(ok, code){ if(!ok) throw new Error(code); }
function pickVersion(src, scope, cutoff, mode, prefix, seasonId){
  const item=src?.item;
  need(keys.every(k=>src?.scope?.[k]===scope[k]) && item?.field_id===scope.field_id && item.season?.season_id===seasonId,'SOURCE_SCOPE_MISMATCH');
  need(Array.isArray(item.versions) && id(src.fact_id),'SOURCE_SELECTION_REQUIRED');
  const matches=item.versions.filter(v=>v.fact_id===src.fact_id);
  need(matches.length===1,'EXACT_SOURCE_VERSION_MISSING');
  const v=matches[0], requestId=prefix==='asset_inputs_'?v.intent?.request_id:v.request_id;
  need(id(requestId) && v.fact_id===prefix+digest([...keys.map(k=>scope[k]),seasonId,requestId]),'SOURCE_FACT_ID_MISMATCH');
  need(instant(v.occurred_at) && v.occurred_at<=cutoff,'SOURCE_AFTER_CUTOFF');
  if(mode==='CAPTURE')need(item.current?.fact_id===v.fact_id,'SOURCE_VERSION_CHANGED');
  return v;
}
function checkOriginal(base64, hash, seedMediaType=null){
  if(base64===null){need(hash===null,'ORIGINAL_HASH_MISMATCH');return;}
  const photo=['image/jpeg','image/png'].includes(seedMediaType);
  const maxBytes=photo?MAX_SEED_LABEL_IMAGE_BYTES_V1:65536;
  need(typeof base64==='string' && base64.length<=4*Math.ceil(maxBytes/3),'ORIGINAL_INVALID');
  const raw=Buffer.from(base64,'base64');
  need(raw.length>0 && raw.length<=maxBytes && raw.toString('base64')===base64 && sha(raw)===hash,'ORIGINAL_HASH_MISMATCH');
  if(photo&&raw.length>65536)validateSeedLabelImageV1(raw,seedMediaType);
}
export function projectGeoxProductionEvidenceV1({program, decision_cutoff, mode='CAPTURE', seasonal=null, historical=[]}={}){
  const p=program?.payload;
  need(p && keys.every(k=>id(p[k])) && id(p.season_id) && id(p.program_id) && id(program.fact_id) && id(p.crop_code) && program.source==='manager/field-program/v1' && p.status==='DRAFT','PROGRAM_SCOPE_INVALID');
  need(instant(decision_cutoff) && instant(program.occurred_at) && program.occurred_at<=decision_cutoff && ['CAPTURE','REPLAY'].includes(mode),'DECISION_TIME_INVALID');
  const scope=Object.fromEntries(keys.map(k=>[k,p[k]]));
  let seed=null, seasonal_ref=null;
  if(seasonal!==null){
    const item=seasonal.item;
    need(keys.every(k=>seasonal.scope?.[k]===scope[k]) && item?.field_id===scope.field_id && item.season?.season_id===p.season_id,'SOURCE_SCOPE_MISMATCH');
    need(item.semantics==='MANAGER_DECLARED_SEASONAL_INPUTS_ONLY' && item.scientific_qualification==='NOT_ESTABLISHED' && item.action_authority===false && item.season.crop===p.crop_code,'SEASONAL_SOURCE_MISMATCH');
    if(seasonal.fact_id===null){
      need(Array.isArray(item.versions) && item.versions.every(v=>instant(v.occurred_at) && v.occurred_at>decision_cutoff) && (mode==='REPLAY'||item.current===null),'SOURCE_VERSION_CHANGED');
    }else{
      const v=pickVersion(seasonal,scope,decision_cutoff,mode,'asset_inputs_',p.season_id);
      const s=v.intent?.seed;
      need(s===null || s && s.crop_code===p.crop_code && label(s.variety_name) && ['supplier','lot_code','label_version','maturity_system','maturity_value'].every(k=>nullableLabel(s[k])) && (s.maturity_system===null)===(s.maturity_value===null),'SEED_INPUT_INVALID');
      const base64=s?.original?.base64??null;
      checkOriginal(base64,v.original_sha256,s?.original?.media_type??null);
      if(s){
        const q=s.provenance;
        need(q && ['MANAGER_DECLARATION','MANAGER_TRANSCRIPTION','RETAINED_ORIGINAL'].includes(q.source_kind) && label(q.source_ref) && (base64!==null)===(q.source_kind==='RETAINED_ORIGINAL'),'SEED_PROVENANCE_INVALID');
        const undatedPhoto=q.source_date===null&&q.source_kind==='RETAINED_ORIGINAL'&&base64!==null&&['image/jpeg','image/png'].includes(s.original?.media_type);
        need(undatedPhoto||day(q.source_date)&&q.source_date<=decision_cutoff.slice(0,10),'SEED_PROVENANCE_INVALID');
        if(undatedPhoto)validateSeedLabelImageV1(Buffer.from(base64,'base64'),s.original.media_type);
        seed={crop_code:s.crop_code,variety_name:s.variety_name,supplier:s.supplier,lot_code:s.lot_code,label_version:s.label_version,maturity_system:s.maturity_system,maturity_value:s.maturity_value,source_kind:q.source_kind,source_ref:q.source_ref,source_date:q.source_date,original_sha256:v.original_sha256,...(undatedPhoto?{source_date_status:'UNKNOWN_LABEL_DATE',source_received_at:v.occurred_at}: {})};
      }
      seasonal_ref={fact_id:v.fact_id,occurred_at:v.occurred_at,season_id:p.season_id,original_sha256:v.original_sha256};
    }
  }
  need(Array.isArray(historical),'HISTORICAL_SELECTION_INVALID');
  // No inferred predecessor or conversion to nutrient/phenology parameters.
  // Only explicit, authorized records from a CLOSED, earlier season.
  const records=historical.map(src=>{
    const s=src?.item?.season, plan=seasonal?.item?.season;
    need(s && id(s.season_id) && s.season_id!==p.season_id && s.status==='CLOSED' && day(s.end_date) && plan && day(plan.start_date) && s.end_date<plan.start_date,'HISTORICAL_SEASON_NOT_PRIOR');
    const v=pickVersion(src,scope,decision_cutoff,mode,'fop_history_',s.season_id), r=v.record;
    need(src.item.semantics==='MANAGER_DECLARED_HISTORICAL_PRODUCTION_ONLY' && src.item.scientific_qualification==='NOT_ESTABLISHED' && src.item.execution_authority===false && v.semantics==='MANAGER_DECLARED_HISTORICAL_PRODUCTION_ONLY' && r?.crop_code===s.crop,'HISTORICAL_SOURCE_MISMATCH');
    need(['MANAGER_TRANSCRIPTION','RETAINED_ORIGINAL'].includes(r.source_kind) && label(r.source_ref) && day(r.source_date) && r.source_date<=decision_cutoff.slice(0,10),'HISTORICAL_PROVENANCE_INVALID');
    checkOriginal(r.original_base64,v.original_sha256);
    need((r.original_base64!==null)===(r.source_kind==='RETAINED_ORIGINAL') && ['planted_area_ha','harvested_area_ha','harvested_mass','moisture_pct'].every(k=>number(r[k])) && (r.harvested_mass===null?r.mass_unit===null:['kg','t'].includes(r.mass_unit)),'HISTORICAL_RECORD_INVALID');
    return {fact_id:v.fact_id,occurred_at:v.occurred_at,season_id:s.season_id,crop_code:r.crop_code,variety_code:r.variety_code,product_label:r.product_label,planting_date:r.planting_date,harvest_date:r.harvest_date,planted_area_ha:r.planted_area_ha,harvested_area_ha:r.harvested_area_ha,harvested_mass:r.harvested_mass,mass_unit:r.mass_unit,moisture_pct:r.moisture_pct,source_kind:r.source_kind,source_ref:r.source_ref,source_date:r.source_date,original_sha256:v.original_sha256};
  }).sort((a,b)=>a.season_id<b.season_id?-1:a.season_id>b.season_id?1:0);
  need(new Set(records.map(r=>r.season_id)).size===records.length,'HISTORICAL_SELECTION_DUPLICATE');
  const result={scope,program_id:p.program_id,program_fact_id:program.fact_id,season_id:p.season_id,decision_cutoff,crop_code:p.crop_code,product_type:p.targets?.yield_target_basis?.product_type??null,seasonal_ref,seed,historical_records:records,semantics:'MANAGER_DECLARED_INPUT_TRACE_ONLY',scientific_qualification:'NOT_ESTABLISHED',action_authority:false,test_only:true};
  return {...result,input_sha256:digest(result)};
}
