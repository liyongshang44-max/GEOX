// Independent model-climate assumptions, not sensor readings, actual weather,
// derived deficit, crop stage, coefficient selection, or work authority.
// Original FAO reference facts and separately approved owner model assumptions
// enter as authorized immutable originals; this adapter never fetches or
// embeds publication bytes, infers humidity from a point, or assumes wind.
import {createHash} from 'node:crypto';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'],zoneKeys=[...keys,'zone_id'];
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,source_lane:'SIMULATED_DEV_ONLY'};
const semantics='INDEPENDENT_TEST_ONLY_FAO56_STANDARD_MODEL_CLIMATE_NOT_ACTUAL_WEATHER',method='FAO56-GRAIN-MAIZE-ROOT-ZONE-REFERENCE',rights='EXISTING_TEST_ONLY_REFERENCE_NOT_COMMERCIAL_CLEARANCE';
const source='test-only/independent-standard-model-climate/v1',supportType='standard_model_climate_source_support_v1',referenceType='standard_model_climate_reference_v1';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),same=(a,b,ks=keys)=>ks.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const whole=x=>Number.isSafeInteger(x)&&x>=0,number=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
const iso=t=>new Date(t).toISOString(),instant=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&iso(Date.parse(x))===x,ms=x=>x instanceof Date?x.getTime():instant(x)?Date.parse(x):NaN;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),seal=x=>({...x,content_sha256:digest(x)});
const checked=x=>{if(!x||!hex(x.content_sha256))return false;const {content_sha256,...body}=x;return digest(body)===content_sha256;};
const safe=x=>!!x&&Object.entries(flags).every(([k,v])=>x[k]===v);
const chapter='https://www.fao.org/4/X0490E/x0490e0b.htm',front='https://www.fao.org/4/X0490E/x0490e00.htm';
const observedChapterHash='cad0afe7873296b2a91c1a70b0d1fdf4cb37b5ee94a892521a478b2b1a4a2e3c',observedRightsHash='b1d40d80cdc2e95ad5f4761b7708a42f353283251e942efda92a5af236a049d7';
// Separately reviewed 2025 Rev.1 publisher original. This is not a license
// upgrade for the old 1998 HTML or an equivalence claim for other chapters.
export const fao56Rev2025StandardMaizeReferenceV1=Object.freeze({source_version:'2025.rev1.table6.2.table8.2.eq8.5.v1',source_original_sha256:'85c5657fa6b8519e2111ea8cdb1b39cbe440bd710a9cd154aed7dd57edc5e64d',source_doi:'10.4060/cd6621en',rights_status:'CC_BY_4_0_FAO_2025_ORIGINAL_THIRD_PARTY_EXCLUDED_NOT_PRODUCTION_QUALIFICATION',source_attribution:'Pereira, L.S., Allen, R.G., Paredes, P., López-Urrea, R., Raes, D., Smith, M., Kilic, A. & Salman, M. 2025. Crop evapotranspiration – Guidelines for computing crop water requirements. Second edition, revised 2025. FAO Irrigation and Drainage Paper, No.56 Rev.1. Rome, FAO. https://doi.org/10.4060/cd6621en',table_p_at_5_mm_day:0.50,kc_mid:1.20});
export const fao56Rev2025PublisherDocumentV1=Object.freeze({document_url:'https://openknowledge.fao.org/server/api/core/bitstreams/adb9d711-428b-42da-a47f-db6f8b804848/content',document_bytes:22364666,license_url:'https://creativecommons.org/licenses/by/4.0/legalcode.en',reference_use:'ATTRIBUTED_FAO_CC_BY_4_0_TEST_ONLY_REFERENCE',third_party_material_reproduced:false,fao_endorsement_claimed:false,fao_logo_used:false,adaptation_disclaimer:'This adaptation was not created by the Food and Agriculture Organization of the United Nations (FAO). FAO is not responsible for the content or accuracy of this adaptation. The original English edition shall be the authoritative edition.'});
const revised2025=r=>r?.source_version===fao56Rev2025StandardMaizeReferenceV1.source_version;
const referencePins=r=>revised2025(r)?{...fao56Rev2025StandardMaizeReferenceV1}:{rights_status:rights,kc_mid:r.kc_mid};
const worldKeys=['scope','approval_ref','approved_at_ms','valid_until_ms','mode','semantics','original_ref','original_sha256','rh_min_pct','wind_speed_m_s','standard_model_support_from_ms','standard_model_support_until_ms',...Object.keys(flags)];
const admissible=(w,s,c,now)=>w&&Object.keys(w).every(k=>worldKeys.includes(k))&&same(w.scope,s,zoneKeys)&&safe(w)&&w.mode==='TEST_ONLY'&&w.semantics===semantics&&
 id(w.approval_ref)&&![c.approval_ref,c.owner_ref,c.generic_capability_set_approval_ref,c.generic_sowing_approval_ref,c.generic_spring_band_n_approval_ref,c.generic_model_approval_ref].includes(w.approval_ref)&&
 id(w.original_ref)&&hex(w.original_sha256)&&whole(w.approved_at_ms)&&w.approved_at_ms<=now&&whole(w.valid_until_ms)&&w.valid_until_ms>now&&number(w.rh_min_pct,0,100)&&number(w.wind_speed_m_s,0,100)&&
 whole(w.standard_model_support_from_ms)&&whole(w.standard_model_support_until_ms)&&w.standard_model_support_from_ms<w.standard_model_support_until_ms;
// The original is supplied by a separately authorized model-world owner.
// The source does not mint the original, derive it from point humidity or
// relabel an observed measurement as a mean daily minimum / 2m wind source.
export function validateIndependentStandardClimateOriginalV1({world,bytes}){
 try{
  if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>65536||sha(bytes)!==world.original_sha256)return null;
  const p=JSON.parse(bytes.toString('utf8')),b={schema:'geox.independent-model-climate-assumption.v1',scope:world.scope,source_approval_ref:world.approval_ref,original_ref:world.original_ref,semantics,
   rh_min_pct:world.rh_min_pct,rh_semantics:'MODELED_MEAN_DAILY_MINIMUM_RELATIVE_HUMIDITY_PCT',wind_speed_m_s:world.wind_speed_m_s,wind_semantics:'MODELED_MEAN_DAILY_WIND_2M_OVER_GRASS_M_S',
   standard_model_support_from_ms:world.standard_model_support_from_ms,standard_model_support_until_ms:world.standard_model_support_until_ms,actual_weather_observed:false,...flags};
  return digest(p)===digest(b)?structuredClone(p):null;
 }catch{return null;}
}
// Exact independent reviewed reference admission, not authorization inferred
// from public availability. Copyright original bytes are not copied to facts.
export function validateStandardClimateReferenceOriginalsV1({reference:r,originals,scope,now,assertCurrent}){
 try{
  if(!checked(r)||!safe(r)||!same(r.scope,scope,zoneKeys)||r.source_method_id!==method||r.publisher!=='FAO'||!id(r.approval_ref)||!id(r.rights_evidence_ref)||!hex(r.rights_evidence_sha256)||!id(r.source_ref)||!hex(r.source_evidence_sha256)||!whole(r.approved_at_ms)||r.approved_at_ms>now||!whole(r.valid_until_ms)||r.valid_until_ms<=now||typeof assertCurrent!=='function'||assertCurrent(r)!==true)return null;
  if(revised2025(r)){
   const descriptor=fao56Rev2025StandardMaizeReferenceV1,publisher=fao56Rev2025PublisherDocumentV1;
   if(!Object.entries({...descriptor,...publisher}).every(([k,v])=>r[k]===v)||r.rights_evidence_sha256!==descriptor.source_original_sha256||r.source_evidence_sha256!==descriptor.source_original_sha256||!Buffer.isBuffer(originals?.document)||originals.document.length!==publisher.document_bytes||sha(originals.document)!==descriptor.source_original_sha256)return null;
   return structuredClone(r);
  }
  if(r.source_version!==undefined||r.source_original_sha256!==undefined||r.source_doi!==undefined||r.table_p_at_5_mm_day!==undefined||r.rights_status!==rights||r.chapter_url!==chapter||r.rights_url!==front||
   r.chapter_original_sha256!==observedChapterHash||r.rights_original_sha256!==observedRightsHash||!id(r.approval_ref)||!id(r.rights_evidence_ref)||!hex(r.rights_evidence_sha256)||!id(r.source_ref)||!hex(r.source_evidence_sha256)||
   r.reference_use!=='AUTHORIZED_NON_REPRODUCING_TEST_ONLY_REFERENCE' || !whole(r.approved_at_ms)||r.approved_at_ms>now||!whole(r.valid_until_ms)||r.valid_until_ms<=now||
   !number(r.kc_mid,0.01,2)||!Buffer.isBuffer(originals?.chapter)||!Buffer.isBuffer(originals?.front)||originals.chapter.length!==235891||originals.front.length!==24480||sha(originals.chapter)!==r.chapter_original_sha256||sha(originals.front)!==r.rights_original_sha256||
   typeof assertCurrent!=='function'||assertCurrent(r)!==true)return null;
  return structuredClone(r);
 }catch{return null;}
}
const refId=(kind,x)=>'test:standard-model-climate-'+kind+'-'+digest(x).slice(0,48);
// Pure time/source binding: actual preclose custody, fixed independent model
// support span vs current owner permission; no renewal by re-evaluation.
export function standardClimateSupportWindowV1({world,logical_time,wall_now_ms,source_retained_at_ms,consent_until_ms,reference_until_ms,phenotype_until_ms,settled_until_ms}){
 if(!instant(logical_time)||!logical_time.endsWith(':00:00.000Z')||![wall_now_ms,source_retained_at_ms,consent_until_ms,reference_until_ms,phenotype_until_ms,settled_until_ms,world?.valid_until_ms,world?.standard_model_support_from_ms,world?.standard_model_support_until_ms].every(whole))return null;
 const h=Date.parse(logical_time),horizon=h+72*3600000,until=Math.min(world.valid_until_ms,consent_until_ms,reference_until_ms,phenotype_until_ms,settled_until_ms);
 if(source_retained_at_ms>=h||source_retained_at_ms>wall_now_ms||world.standard_model_support_from_ms>h||world.standard_model_support_until_ms<horizon||until<=Math.max(h,wall_now_ms))return null;
 return {valid_until_ms:until,standard_model_support_until_ms:world.standard_model_support_until_ms};
}
export function prepareManagerLocalStandardModelClimateSourceV1({writerPool,readerPool,scope,consent,current,sourceCurrent,readIndependentModelClimateOriginal,readReviewedFAOReferenceAdmission,readFAOReferenceOriginals,assertFAOReferenceAdmissionCurrent,settledThermalSource,phenotypeSource,readCurrentCropIdentity,assertCurrentCropIdentity,assertWaterUseSourceCurrent,worldAdmission}){
 const s=structuredClone(scope),c=structuredClone(consent),w=structuredClone(worldAdmission);
 if(!writerPool||!readerPool||writerPool===readerPool||!same(s,c.scope)||!id(s.zone_id)||!id(c.approval_ref)||!id(c.generic_capability_set_approval_ref)||!id(c.generic_sowing_approval_ref)||!id(c.generic_model_approval_ref)||c.test_only!==true||c.production_hold!==true||c.physical_execution!==false||!whole(c.valid_until_ms)||!admissible(w,s,c,Date.now())||
 ![current,sourceCurrent,readIndependentModelClimateOriginal,readReviewedFAOReferenceAdmission,readFAOReferenceOriginals,assertFAOReferenceAdmissionCurrent,settledThermalSource?.readCurrentSettledThermalHistory,settledThermalSource?.assertCurrentSettledThermalHistory,phenotypeSource?.readCurrentPhenotype,phenotypeSource?.assertPhenotypeCurrent,readCurrentCropIdentity,assertCurrentCropIdentity,assertWaterUseSourceCurrent].every(fn=>typeof fn==='function'))throw Error('STANDARD_MODEL_CLIMATE_INDEPENDENT_SOURCE_ADMISSION_REQUIRED');
 let closed=false,active=null,cached=null;
 const live=()=>!closed&&Date.now()<Math.min(c.valid_until_ms,w.valid_until_ms)&&current()===true&&sourceCurrent(structuredClone(w),digest(w))===true;
 async function roles(){
  const query="SELECT current_database() db,session_user::text sr,current_user::text cr,rolsuper,has_schema_privilege(current_user,'public','CREATE') ddl,has_table_privilege(current_user,'public.facts','INSERT') writing FROM pg_roles WHERE rolname=current_user";
  const [wr,rr]=await Promise.all([writerPool.query(query),readerPool.query(query)]),a=wr.rows[0],b=rr.rows[0];
  return process.env.NODE_ENV!=='production'&&process.env.MCFT_I1_TEST_ONLY==='1'&&wr.rows.length===1&&rr.rows.length===1&&a.db==='geox_pv02_i1_test'&&a.sr==='geox_runtime_v1'&&a.cr===a.sr&&a.rolsuper===false&&a.ddl===false&&a.writing===true&&b.db===a.db&&b.sr==='geox_i1_isolated_reader_v1'&&b.cr===b.sr&&b.rolsuper===false&&b.ddl===false&&b.writing===false;
 }
 async function ctx(request,allowCurrentPair=false){
  if(!live()||!instant(request?.logical_time)||!request.logical_time.endsWith(':00:00.000Z')||!same(request.scope,s,zoneKeys))return null;
  const H=request.logical_time,h=Date.parse(H),u=request.waterUse;
  if(!u||!same(u.scope,s,['tenant_id','project_id','group_id','field_id','season_id','zone_id'])||!id(u.ref?.ref)||!/^sha256:[0-9a-f]{64}$/.test(u.ref?.hash)||!instant(u.available_at)||!instant(u.valid_until)||u.available_at>H||Date.parse(u.valid_until)<h+72*3600000||assertWaterUseSourceCurrent(u)!==true)return null;
  // The registered native phenotype reader rechecks its exact thermal
  // snapshot after asynchronous role admission. Consume the same pair,
  // rather than independently launching a thermal read that can finish
  // against a different snapshot. All current and request pins below remain.
  // The immediately preceding direct ADR read can supply its exact
  // already verified thermal/phenotype pair. It is an initial hint only:
  // the original live provider assertions must still succeed now and
  // after the other independent inputs. The final after-SQL context
  // never takes this shortcut and independently re-reads the full pair.
  const offered=allowCurrentPair?request.settledSnapshot:null;
  const useOffered=checked(offered)&&checked(request.phenotype)&&request.phenotype.settled_source_snapshot_sha256===offered.content_sha256&&settledThermalSource.assertCurrentSettledThermalHistory(offered)===true&&phenotypeSource.assertPhenotypeCurrent(request.phenotype,offered)===true;
  const [pair,i,orig,review]=await Promise.all([
   useOffered?{settledSnapshot:offered,phenotype:request.phenotype}:typeof phenotypeSource.readCurrentPhenotypeWithSnapshot==='function'?phenotypeSource.readCurrentPhenotypeWithSnapshot():Promise.all([settledThermalSource.readCurrentSettledThermalHistory(),phenotypeSource.readCurrentPhenotype()]).then(([settledSnapshot,phenotype])=>({settledSnapshot,phenotype})),
   readCurrentCropIdentity(),readIndependentModelClimateOriginal(),readReviewedFAOReferenceAdmission()]);
  const snap=pair?.settledSnapshot,p=pair?.phenotype;
  // The current actual native ambient source is already read and verified
  // by the settled source. Climate assumptions remain independent of it.
  if(!checked(snap)||!checked(p)||!safe(snap)||!safe(p)||!same(snap.anchor?.scope,s)||snap.anchor?.consent_ref!==c.approval_ref||!same(p.scope,s,zoneKeys)||p.settled_source_snapshot_sha256!==snap.content_sha256||digest(p)!==digest(request.phenotype)||!same(i?.scope,s)||i.cultivar_id!==p.cultivar_id||i.cultivar_id!==snap.identity?.cultivar_id||
   !id(i.seed_fact_id)||!hex(i.seed_label_sha256)||i.seed_fact_id!==p.seed_fact_id||i.seed_label_sha256!==p.seed_label_sha256||i.maturity_system!==p.maturity_system||i.maturity_value!==p.maturity_value||digest(i)!==digest(request.cropIdentity)||
   p.region!=='CA-MB'||p.crop_code!=='CORN'||p.product_type!=='GRAIN_MAIZE'||p.source_approval_ref===w.approval_ref||snap.anchor.source_approval_ref===w.approval_ref||!phenotypeSource.assertPhenotypeCurrent(p,snap)||!settledThermalSource.assertCurrentSettledThermalHistory(snap)||assertCurrentCropIdentity(i)!==true||!live())return null;
  const raw=validateIndependentStandardClimateOriginalV1({world:w,bytes:orig});
  if(!raw||!review||[w.approval_ref,p.source_approval_ref,snap.anchor.source_approval_ref,c.approval_ref,c.owner_ref,c.generic_model_approval_ref].includes(review.approval_ref))return null;
  const reference=validateStandardClimateReferenceOriginalsV1({reference:review,originals:await readFAOReferenceOriginals(review),scope:s,now:Date.now(),assertCurrent:assertFAOReferenceAdmissionCurrent});
  if(!reference||!live())return null;
  return {H,h,u,snap,p,i,raw,reference,pin:digest({scope:s,logical_time:H,owner_world_sha256:digest(w),climate_original_sha256:w.original_sha256,review_sha256:reference.content_sha256,settled_snapshot_sha256:snap.content_sha256,phenotype_sha256:p.content_sha256,crop_identity:i,water_use:u})};
 }
 const supportRef=()=>refId('support',[s,c.approval_ref,w.approval_ref]);
 const supportBody=(x,t)=>({scope:s,program_fact_id:s.program_fact_id,consent_ref:c.approval_ref,source_approval_ref:w.approval_ref,source_ref:supportRef(),source_method_id:method,...(revised2025(x.reference)?referencePins(x.reference):{rights_status:rights}),climate_original_ref:w.original_ref,climate_original_sha256:w.original_sha256,owner_world_sha256:digest(w),
  assumptions:x.raw,reviewed_reference_ref:x.reference.source_ref,reviewed_reference_approval_ref:x.reference.approval_ref,reviewed_reference_sha256:x.reference.content_sha256,
  reference_original_sha256:revised2025(x.reference)?x.reference.source_original_sha256:x.reference.chapter_original_sha256,rights_original_sha256:revised2025(x.reference)?x.reference.source_original_sha256:x.reference.rights_original_sha256,rights_evidence_ref:x.reference.rights_evidence_ref,rights_evidence_sha256:x.reference.rights_evidence_sha256,
  actual_retained_at_ms:t,semantics,...flags});
 async function read(ref,type){
  const a=(await readerPool.query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[ref])).rows,r=a[0],p=r?.record_json?.payload;
  if(!a.length)return undefined;
  return a.length===1&&r.source===source&&r.record_json.type===type&&checked(p)&&ms(r.occurred_at)===p.actual_retained_at_ms&&p.actual_retained_at_ms<=Date.now()?p:null;
 }
 async function put(ref,type,body,t){return (await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[ref,iso(t),source,JSON.stringify({type,payload:seal(body)})])).rowCount===1;}
 async function support(x,publish){
  const ref=supportRef();let p=await read(ref,supportType);
  if(p===undefined&&publish&&live()){
   const t=Date.now();if(t>=x.h||t<w.approved_at_ms||!await put(ref,supportType,supportBody(x,t),t))return null;
   p=await read(ref,supportType);
  }
  return p&&digest(p)===digest(seal(supportBody(x,p.actual_retained_at_ms)))?p:null;
 }
 function pinCurrent(x){return live()&&settledThermalSource.assertCurrentSettledThermalHistory(x.snap)===true&&phenotypeSource.assertPhenotypeCurrent(x.p,x.snap)===true&&assertCurrentCropIdentity(x.i)===true&&assertWaterUseSourceCurrent(x.u)===true&&assertFAOReferenceAdmissionCurrent(x.reference)===true;}
 function referenceBody(x,model,ref,t){
    const time=standardClimateSupportWindowV1({world:w,logical_time:x.H,wall_now_ms:Date.now(),source_retained_at_ms:t,consent_until_ms:c.valid_until_ms,reference_until_ms:x.reference.valid_until_ms,phenotype_until_ms:x.p.valid_until_ms,settled_until_ms:x.snap.valid_until_ms});
    if(!time||model.actual_retained_at_ms>t||x.p.actual_retained_at_ms>t||!pinCurrent(x))return null;
    return {scope:s,program_fact_id:s.program_fact_id,region:x.p.region,cultivar_id:x.i.cultivar_id,phenotype_sha256:x.p.content_sha256,source_ref:ref,source_approval_ref:w.approval_ref,source_evidence_sha256:model.content_sha256,source_support_ref:model.source_ref,settled_source_snapshot_sha256:x.snap.content_sha256,
     semantics,source_method_id:method,...referencePins(x.reference),rh_min_pct:x.raw.rh_min_pct,wind_speed_m_s:x.raw.wind_speed_m_s,
     actual_retained_at_ms:t,...time,water_use_ref:x.u.ref.ref,water_use_sha256:x.u.ref.hash.slice(7),...flags};
 }
 // Candidate address only, never a current proof. The original same-call
 // scoped water-use assertion and fresh reviewed original remain mandatory.
 // No retained candidate can authorize a write or survive the complete
 // independent ctx() acquired AFTER its last SQL read.
 async function lookupRetained(request){
  if(!live()||!instant(request?.logical_time)||!request.logical_time.endsWith(':00:00.000Z')||!same(request.scope,s,zoneKeys))return null;
  const H=request.logical_time,h=Date.parse(H),u=request.waterUse,p=request.phenotype,i=request.cropIdentity;
  if(!u||!same(u.scope,s,['tenant_id','project_id','group_id','field_id','season_id','zone_id'])||!id(u.ref?.ref)||!/^sha256:[0-9a-f]{64}$/.test(u.ref?.hash)||!instant(u.available_at)||!instant(u.valid_until)||u.available_at>H||Date.parse(u.valid_until)<h+72*3600000||assertWaterUseSourceCurrent(u)!==true||
   !checked(p)||!safe(p)||!same(p.scope,s,zoneKeys)||!hex(p.settled_source_snapshot_sha256)||!same(i?.scope,s)||!live())return null;
  const review=await readReviewedFAOReferenceAdmission();
  if(!review||!live())return null;
  const reference=validateStandardClimateReferenceOriginalsV1({reference:review,originals:await readFAOReferenceOriginals(review),scope:s,now:Date.now(),assertCurrent:assertFAOReferenceAdmissionCurrent});
  if(!reference||!live()||assertWaterUseSourceCurrent(u)!==true)return null;
  const pin=digest({scope:s,logical_time:H,owner_world_sha256:digest(w),climate_original_sha256:w.original_sha256,review_sha256:reference.content_sha256,settled_snapshot_sha256:p.settled_source_snapshot_sha256,phenotype_sha256:p.content_sha256,crop_identity:i,water_use:u});
  const ref=refId('reference',pin),[model,row]=await Promise.all([read(supportRef(),supportType),read(ref,referenceType)]);
  if(model===null||row===null)return null;
  if(model===undefined||row===undefined)return undefined; // original creation/read path
  // Last current source read is the complete original independent check.
  const x=await ctx(request);
  if(!x||x.pin!==pin||!pinCurrent(x)||digest(model)!==digest(seal(supportBody(x,model.actual_retained_at_ms))))return null;
  const b=referenceBody(x,model,ref,row.actual_retained_at_ms);
  return b&&digest(row)===digest(seal(b))&&pinCurrent(x)?{p:row,x}:null;
 }
 function finish(p,x,publish){cached={p,x};
  if(publish)console.log('GENERIC_STANDARD_MODEL_CLIMATE_REFERENCE_RETAINED',JSON.stringify({program_fact_id:s.program_fact_id,source_ref:p.source_ref,source_evidence_sha256:p.source_evidence_sha256,content_sha256:p.content_sha256,logical_time:x.H,actual_retained_at:iso(p.actual_retained_at_ms),test_only:true,actual_weather_observed:false}));
  return structuredClone(p);
 }
 async function run(request,publish){
  cached=null;
  try{
   if(!live()||!await roles())return null;
   const retained=await lookupRetained(request);
   if(retained!==undefined)return retained?finish(retained.p,retained.x,publish):null;
   // Original creation path retains both independent before/after contexts.
   const x=await ctx(request,true);if(!x||!pinCurrent(x))return null;
   const model=await support(x,publish);if(!model||!pinCurrent(x))return null;
   const ref=refId('reference',x.pin),body=t=>referenceBody(x,model,ref,t);
   let p=await read(ref,referenceType);
   if(p===undefined&&publish){const t=Date.now(),b=body(t);if(!b||!await put(ref,referenceType,b,t))return null;p=await read(ref,referenceType);}
   if(!p||!body(p.actual_retained_at_ms)||digest(p)!==digest(seal(body(p.actual_retained_at_ms)))||!pinCurrent(x))return null;
   const after=await ctx(request);if(!after||after.pin!==x.pin||!pinCurrent(x))return null;
   return finish(p,x,publish);
  }catch{return null;}
 }
 function launch(r,publish){if(active)return active.then(()=>null);active=run(structuredClone(r),publish).finally(()=>active=null);return active;}
 return Object.freeze({prepareCurrentStandardReference:r=>launch(r,true),readCurrentStandardReference:r=>launch(r,false),
  assertStandardModelClimateCurrent(p,u){try{return !!cached&&checked(p)&&digest(p)===digest(cached.p)&&digest(u)===digest(cached.x.u)&&Date.now()<p.valid_until_ms&&pinCurrent(cached.x);}catch{return false;}},
  close(){closed=true;cached=null;}});
}
