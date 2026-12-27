// Independent isolated preseason reference source for the normal manager host.
// Existing KWS/CBGV reference evaluators own all agronomic calculations. This
// composition retains explicitly permitted simulated source facts only;
// never originates real field/lab evidence, a production permission or dose.
import {digest,sha256} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {customerWorkspaceProfile,customerAdrRouteFieldScopeV1} from './contract.mjs';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'],fieldKeys=keys.slice(0,4);
const txt=x=>typeof x==='string'&&x.length>0&&x.trim()===x;
const same=(a,b,ks=keys)=>ks.every(k=>txt(a?.[k])&&a[k]===b?.[k]);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const iso=x=>new Date(x).toISOString();
const instant=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&iso(Date.parse(x))===x;
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&instant(x+'T00:00:00.000Z');
const num=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
const safe=x=>Object.entries(flags).every(([k,v])=>x?.[k]===v);
const hold=reason=>({status:'HOLD',reason,...flags});
const pin=(role,ref,hash)=>({role,ref,sha256:hash});
const factPin=(role,f)=>pin(role,f.fact_id,f.content_sha256);
const seal=b=>({...b,content_sha256:digest(b)});
const hour=3600000;
const factType='simulated_preseason_science_world_source_v1',factSource='test-only/independent-preseason-adr-world/v1';
export function prepareManagerLocalPreseasonScientificSourceV1({writerPool,pool,profile,readPolicy,consent,current,scope:suppliedScope,readAdmission,readCurrentProgram,readCurrentThermalIdentity,readSeedbedPair,assertSeedbedPairCurrent}={}){
 const scope=structuredClone(suppliedScope),model=structuredClone(consent),actor_id='fdw_'+profile?.subject;
 if(process.env.NODE_ENV==='production'||process.env.MCFT_I1_TEST_ONLY!=='1'||!same(scope,scope)||!same(model?.scope,scope)||
  model.actor_id!==actor_id||model.reference_only===true||model.test_only!==true||model.production_hold!==true||model.physical_execution!==false||
  !writerPool||!pool||writerPool===pool||![readPolicy,current,readAdmission,readCurrentProgram,readCurrentThermalIdentity,readSeedbedPair,assertSeedbedPairCurrent].every(f=>typeof f==='function'))
  throw Error('PRESEASON_ISOLATED_SCIENCE_HOST_REQUIRED');
 const base=Object.fromEntries(fieldKeys.map(k=>[k,scope[k]]));
 let epoch=0,entry=null,busy=null;
 const clear=()=>{epoch++;entry=null;};
 function permit(){
  try{
   const raw=readAdmission(),p=structuredClone(raw?.preseason_science??raw),now=Date.now();
   const policy=readPolicy(),workspace=customerWorkspaceProfile(policy,profile.subject),access=customerAdrRouteFieldScopeV1(policy,workspace,scope.field_id,now);
   if(current()!==true||!access||!p||p.schema!=='geox.local-owner-preseason-synthetic-science.v1'||p.decision!=='AUTHORIZE_PRESEASON_SIMULATED_SCIENCE_REFERENCE_ONLY'||
    p.status!=='ACTIVE'||!same(p.scope,scope)||p.actor_id!==actor_id||!safe(p)||!txt(p.approval_ref)||!txt(p.source_approval_ref)||
    [model.approval_ref,model.owner_ref,p.source_approval_ref].includes(p.approval_ref)||p.source_approval_ref===model.approval_ref||
    !Number.isSafeInteger(p.approved_at_ms)||!Number.isSafeInteger(p.valid_until_ms)||p.approved_at_ms>now||p.valid_until_ms<=now||model.valid_until_ms<=now||
    !['READ_FIELD_PROGRAM','READ_PRODUCTION_INPUTS','READ_DECISION_BASIS'].every(k=>policy.field_grants.includes(k)))return null;
   const w=p.world;
   // Only the original isolated NL research lane and direct-record CBGV
   // historical format. No contemporary Nmin method/crosswalk claim.
   if(!w||!txt(w.source_ref)||!w.source_ref.startsWith('test:')||w.region!=='NL'||w.texture!=='HEAVY_CLAY_LOAM'||w.seed_depth_cm!==3.5||
    !num(w.prior_slurry_m3_ha_year,0,1000)||!num(w.nmin_kg_n_ha,0,1000)||w.depth_top_cm!==0||w.depth_bottom_cm!==30||
    !num(w.residual_n_kg_ha,0,1000)||!num(w.other_committed_effective_n_kg_ha,0,1000)||!txt(w.product_label)||
    w.form!=='MINERAL_SINGLE_N'||!num(w.n_mass_pct,.001,100)||w.p2o5_mass_pct!==0||w.k2o_mass_pct!==0||w.effective_n_fraction!==1||
    ['source_catalog_version','source_method_profiles','method','method_profile_id','method_profile_sha256'].some(k=>Object.hasOwn(w,k)))return null;
   return {p,hash:digest(p),until:Math.min(p.valid_until_ms,model.valid_until_ms,access.until)};
  }catch{return null;}
 }
 const permitted=h=>permit()?.hash===h;
 const pairCurrent=r=>{try{return assertSeedbedPairCurrent(structuredClone(r))===true;}catch{return false;}};
 async function writerOK(){
  const r=(await writerPool.query(`SELECT current_database() db,session_user::text session_role,current_user::text role,
    rolsuper,has_schema_privilege(current_user,'public','CREATE') schema_create,
    has_table_privilege(current_user,'public.facts','INSERT') facts_insert FROM pg_roles WHERE rolname=current_user`)).rows;
  return r.length===1&&r[0].db==='geox_pv02_i1_test'&&r[0].role==='geox_runtime_v1'&&r[0].session_role===r[0].role&&r[0].rolsuper===false&&r[0].schema_create===false&&r[0].facts_insert===true;
 }
 async function readRecord(id){const r=(await pool.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[id])).rows;return r.length===1?r[0]:null;}
 async function verifyObservation(o){
  if(!o||!txt(o.fact_id)||!txt(o.raw_ref)||!sha(o.raw_sha256)||!sha(o.content_sha256)||!Number.isSafeInteger(o.ts_ms)||!num(o.value,-30,60)||
   !instant(o.actual_commit_ack_at)||Date.parse(o.actual_commit_ack_at)<o.ts_ms||Date.parse(o.actual_commit_ack_at)>Date.now())return false;
  const [nr,rr]=await Promise.all([readRecord(o.fact_id),readRecord(o.raw_ref)]),n=nr?.record_json,r=rr?.record_json,np=n?.payload,rp=r?.payload;
  if(!n||!r||digest(n)!==o.content_sha256||digest(r)!==o.raw_sha256||n.type!=='device_observation_v1'||r.type!=='raw_telemetry_v1'||
   !same(n.entity,base,fieldKeys)||n.entity.device_id!==r.entity?.device_id||r.entity.tenant_id!==base.tenant_id||
   np.metric!=='soil_temperature'||np.unit!=='°C'||np.value!==o.value||np.observed_at_ts_ms!==o.ts_ms||np.source_fact_id!==o.raw_ref||
   !np.quality_flags?.includes('OK')||rp.metric!==np.metric||!['°C','C','celsius','℃'].includes(rp.unit)||rp.value!==o.value||rp.ts_ms!==o.ts_ms||
   np.source_lane!=='SIMULATED_DEV_ONLY'||rp.source_lane!==np.source_lane||np.is_simulated!==true||rp.is_simulated!==true||np.formal_eligible!==false||rp.formal_eligible!==false)return false;
  const token=sha256([scope.tenant_id,n.entity.device_id,np.metric,o.ts_ms].join('|'));
  return o.raw_ref==='raw_'+token&&rp.telemetry_id===token&&o.fact_id==='obs_'+sha256([scope.tenant_id,scope.field_id,n.entity.device_id,np.metric,o.ts_ms,o.raw_ref].join('|'));
 }
 async function retainedPair(r,grant){
  if(!r||!txt(r.source_ref)||!sha(r.source_sha256)||!same(r.scope,scope)||r.source_approval_ref!==grant.p.source_approval_ref||
   !safe(r)||r.formal_eligible!==false||r.source_lane!=='SIMULATED_DEV_ONLY'||!instant(r.actual_retained_at)||!instant(r.valid_until)||Date.parse(r.actual_retained_at)>Date.now()||
   Date.parse(r.actual_retained_at)<grant.p.approved_at_ms||Date.parse(r.valid_until)<=Date.now()||
   r.depth_cm!==grant.p.world.seed_depth_cm||!txt(r.source_support_ref)||!sha(r.source_support_sha256)||
   !r.current||!r.previous||r.current.ts_ms<=r.previous.ts_ms||r.current.ts_ms-r.previous.ts_ms>hour||Date.now()-r.current.ts_ms>=hour||
   r.current.actual_commit_ack_at>r.actual_retained_at||r.previous.actual_commit_ack_at>r.actual_retained_at||!pairCurrent(r))return null;
  const row=await readRecord(r.source_ref),b=row?.record_json?.payload;
  if(!row||row.source!=='test-only/independent-seedbed-source/v1'||row.record_json?.type!=='simulated_seedbed_source_admission_v1'||!b)return null;
  const {source_sha256,...body}=b;
  if(source_sha256!==r.source_sha256||digest(body)!==source_sha256||!same(b.scope,scope)||Object.keys(b).some(k=>digest(b[k])!==digest(r[k]))||
   iso(new Date(row.occurred_at).getTime())!==b.actual_retained_at)return null;
  const f=b.forecast,t=b.field;
  // Forecast and independent modeled inspection are distinct retained facts;
  // their independently verified source hashes ride in the canonical pair.
  if(!f||!t||t.sowing_observed!=='NOT_SOWN'||!txt(f.source_ref)||!sha(f.source_sha256)||!txt(t.source_ref)||!sha(t.source_sha256)||
   f.source_ref===t.source_ref||!instant(f.issued_at)||!instant(f.start)||!instant(f.end)||!instant(f.valid_until)||f.issued_at>b.actual_retained_at||
   f.start>=f.end||f.end>f.valid_until||Date.parse(f.end)<=Date.now()||f.depth_cm!==b.depth_cm||
   !num(f.soil_temperature_c,-30,60)||!num(f.previous_soil_temperature_c,-30,60)||
   ![t.seedbed_fine,t.trafficable,t.moist_seed_zone,f.no_frost_risk,f.no_rain_access_risk].every(x=>typeof x==='boolean'))return null;
  const [fr,tr,prev,cur]=await Promise.all([readRecord(f.source_ref),readRecord(t.source_ref),verifyObservation(b.previous),verifyObservation(b.current)]);
  const matches=(x,o)=>{const v=x?.record_json?.payload;if(!v)return false;const {source_sha256,...data}=v;
   return x.fact_id===o.source_ref&&source_sha256===o.source_sha256&&digest(data)===source_sha256&&digest(o)===digest(v)&&
    instant(v.actual_retained_at)&&v.actual_retained_at<=b.actual_retained_at&&iso(new Date(x.occurred_at).getTime())===v.actual_retained_at;};
  if(!prev||!cur||!matches(fr,f)||!matches(tr,t)||!permitted(grant.hash)||!pairCurrent(r))return null;
  return b;
 }
 async function worldRecord(grant,p,identity,pair){
  const key={scope,owner_permission_sha256:grant.hash,science_approval_ref:grant.p.approval_ref,pair_ref:pair.source_ref,pair_sha256:pair.source_sha256,identity};
  const id='test-preseason-adr-'+digest(key);
  const expected={...key,...flags,source_lane:'SIMULATED_DEV_ONLY',
   semantics:'EXPLICIT_INDEPENDENT_MODELED_SITE_AND_HISTORICAL_DIRECT_N_REFERENCE_NOT_REAL_LAB_OR_COMMERCIAL_QUALIFICATION',world:grant.p.world};
  const read=async()=>{const row=await readRecord(id);if(!row)return undefined;
   const b=row.record_json?.payload;if(row.source!==factSource||row.record_json?.type!==factType||!b)return null;
   const {content_sha256,actual_retained_at,...rest}=b;
   return sha(content_sha256)&&digest({...rest,actual_retained_at})===content_sha256&&digest(rest)===digest(expected)&&
    instant(actual_retained_at)&&iso(new Date(row.occurred_at).getTime())===actual_retained_at&&Date.parse(actual_retained_at)>=grant.p.approved_at_ms&&Date.parse(actual_retained_at)<=Date.now()?{fact_id:id,body:b}:null;};
  let record=await read();if(record!==undefined)return record;
  if(!await writerOK()||!permitted(grant.hash)||!pairCurrent(pair))return null;
  const now=(await writerPool.query('SELECT clock_timestamp() AS now')).rows[0]?.now,actual_retained_at=iso(new Date(now).getTime());
  const body=seal({...expected,actual_retained_at});
  await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',
   [id,actual_retained_at,factSource,JSON.stringify({type:factType,schema_version:1,entity:base,payload:body})]);
  return await read()??null;
 }
 async function prepare(){
  const seq=epoch,grant=permit();if(!grant)return hold('PRESEASON_SCIENCE_OWNER_PERMIT_NOT_CURRENT');
  const [p,id,r]=await Promise.all([readCurrentProgram(),readCurrentThermalIdentity(),readSeedbedPair()]);
  if(!p||p.fact_id!==scope.program_fact_id||p.source!=='manager/field-program/v1'||!same({...p.payload,program_fact_id:p.fact_id},scope)||
   p.payload.status!=='DRAFT'||p.payload.crop_code!=='CORN'||p.payload.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE'||p.payload.manager_reported_sowing||
   !id||id.program_fact_id!==p.fact_id||!same(id.scope,scope,keys.slice(0,6))||id.crop_code!=='CORN'||!txt(id.cultivar_id)||
   !day(id.season_start)||!day(id.season_end))return hold('PRESEASON_CURRENT_PROGRAM_OR_SEED_NOT_ESTABLISHED');
  const pair=await retainedPair(r,grant);
  if(!pair||!permitted(grant.hash)||seq!==epoch)return hold('PRESEASON_SCIENCE_SOURCE_NOT_CURRENT');
  const until=Math.min(grant.until,Date.parse(pair.valid_until),Date.parse(pair.forecast.end),pair.current.ts_ms+hour);
  if(until<=Date.now())return hold('PRESEASON_SCIENCE_EXPIRED');
  if(entry?.pair.source_sha256===pair.source_sha256&&entry.grant.hash===grant.hash&&digest(entry.id)===digest(id)&&active())return summary();
  const world=await worldRecord(grant,p,id,pair);
  if(!world||seq!==epoch||!permitted(grant.hash)||!pairCurrent(pair))return hold('PRESEASON_SCIENCE_WORLD_NOT_RETAINED');
  entry={seq,grant,p,id,pair,world,until,history:new Map()};
  return summary();
 }
 function active(){return !!entry&&entry.seq===epoch&&Date.now()<entry.until&&permitted(entry.grant.hash)&&pairCurrent(entry.pair);}
 function summary(){return {status:'PRESEASON_SCIENCE_CURRENT_REFERENCE_ONLY',source_ref:entry.pair.source_ref,source_sha256:entry.pair.source_sha256,
  world_source_ref:entry.world.fact_id,world_source_sha256:entry.world.body.content_sha256,program_fact_id:scope.program_fact_id,
  previous_value_c:entry.pair.previous.value,current_value_c:entry.pair.current.value,...flags};}
 function refresh(){if(!busy)busy=prepare().then(r=>{if(r.status==='HOLD')entry=null;return r;}).catch(()=>{entry=null;return hold('PRESEASON_SCIENCE_UNAVAILABLE');}).finally(()=>busy=null);return busy;}
 async function readProductionScienceInputs(a,p,e,_trace,mode,pins){
  if(!active()||!same(a,base,fieldKeys)||a.actor_id!==actor_id||a.mapping_version!=='fdw-local-mapping-v1'||
   p?.fact_id!==scope.program_fact_id||digest(p.payload)!==digest(entry.p.payload)||!same(e.scope,base,fieldKeys)||e.program_fact_id!==p.fact_id||
   e.season_id!==scope.season_id||!instant(e.decision_cutoff)||e.seed?.variety_name!==entry.id.cultivar_id||
   e.seed?.source_kind!=='RETAINED_ORIGINAL'||e.seed?.original_sha256!==e.seasonal_ref?.original_sha256||!sha(e.seed?.original_sha256)||
   !['CAPTURE','CURRENT','REPLAY'].includes(mode))return null;
  const cur=entry,verify=()=>{if(entry!==cur||!active())throw Error('PRESEASON_SCIENCE_SOURCE_NOT_CURRENT');};
  if(mode==='REPLAY'){
   const old=cur.history.get(digest(pins??[]));if(!old)return null;
   verify();return {...structuredClone(old),assertCurrent:verify};
  }
  const cutoff=e.decision_cutoff,{pair,world,id}=cur,w=world.body.world,issued_at=world.body.actual_retained_at;
  const start=[cutoff,pair.forecast.start].sort().at(-1),end=[pair.forecast.end,iso(cur.until)].sort()[0];
  if(issued_at>cutoff||pair.actual_retained_at>cutoff||start>=end||start.slice(0,10)<id.season_start||end.slice(0,10)>id.season_end)return null;
  const fact=(name,more)=>seal({scope:base,season_id:scope.season_id,program_fact_id:p.fact_id,fact_id:world.fact_id+':'+name,issued_at,...more});
  const site=fact('site',{region:w.region,reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date:id.season_start,season_end_date:id.season_end,texture:w.texture});
  // Clip existing independently retained forecast to the remaining interval;
  // no extrapolation, no measured-as-forecast substitution, and critically
  // no source-side temperature readiness threshold.
  const c=fact('condition:'+Date.parse(cutoff),{evidence_kind:'ISOLATED_FIXTURE',start,end,valid_until:end,depth_cm:pair.depth_cm,
   soil_temperature_c:pair.forecast.soil_temperature_c,previous_soil_temperature_c:pair.forecast.previous_soil_temperature_c,
   seedbed_fine:pair.field.seedbed_fine,trafficable:pair.field.trafficable,moist_seed_zone:pair.field.moist_seed_zone,
   no_frost_risk:pair.forecast.no_frost_risk,no_rain_access_risk:pair.forecast.no_rain_access_risk,
   raw_seed_depth_required:true,raw_seed_depth_observations:{semantics:'EXACT_SIMULATED_SEED_DEPTH_OBSERVATION_PAIR_TEST_ONLY',depth_cm:pair.depth_cm,
    source_support_ref:pair.source_support_ref,source_support_sha256:pair.source_support_sha256,current:pair.current,previous:pair.previous},
   retained_pair_ref:pair.source_ref,retained_pair_sha256:pair.source_sha256,forecast_ref:pair.forecast.source_ref,field_status_ref:pair.field.source_ref});
  // Historical direct-model reference shape intentionally carries no claim
  // of contemporary Nmin method equivalence or commercial permission.
  const nitrogen={
   site:fact('n-site',{region:w.region,reference_applicability:'MAIZE_BROADCAST_REFERENCE_CONFIRMED'}),
   stage:fact('n-stage',{phase:'PRE_SOWING',field_status_ref:pair.field.source_ref}),
   history:fact('n-history',{prior_slurry_m3_ha_year:w.prior_slurry_m3_ha_year,representative_history:true}),
   soil:fact('n-soil',{analyte:'NMIN_N',unit:'kg_N/ha',depth_top_cm:w.depth_top_cm,depth_bottom_cm:w.depth_bottom_cm,value:w.nmin_kg_n_ha,sampled_at:issued_at,timing_support:'SHORTLY_BEFORE_SOWING',representative:true}),
   credits:fact('n-credits',{basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA',excludes_sampled_n:true,complete:true,residual_n_kg_ha:w.residual_n_kg_ha,other_committed_effective_n_kg_ha:w.other_committed_effective_n_kg_ha}),
   fertilizer:fact('n-label',{product_label:w.product_label,form:w.form,n_mass_pct:w.n_mass_pct,p2o5_mass_pct:w.p2o5_mass_pct,k2o_mass_pct:w.k2o_mass_pct,effective_n_fraction:w.effective_n_fraction})};
  const result={inputs:{sowing:{site,conditions:[c]},nitrogen},selection:[
   factPin('sowing.site',site),factPin('sowing.conditions.0',c),pin('independent.preseason_adr_world',world.fact_id,world.body.content_sha256),
   pin('independent.seedbed_pair',pair.source_ref,pair.source_sha256),pin('independent.seed_depth_support',pair.source_support_ref,pair.source_support_sha256),
   pin('independent.seedbed_forecast',pair.forecast.source_ref,pair.forecast.source_sha256),pin('independent.seedbed_field_inspection',pair.field.source_ref,pair.field.source_sha256),
   pin('independent.seed_depth_raw_current',pair.current.raw_ref,pair.current.raw_sha256),pin('independent.seed_depth_current_observation',pair.current.fact_id,pair.current.content_sha256),
   pin('independent.seed_depth_raw_previous',pair.previous.raw_ref,pair.previous.raw_sha256),pin('independent.seed_depth_previous_observation',pair.previous.fact_id,pair.previous.content_sha256),
   ...Object.entries(nitrogen).map(([k,v])=>factPin('nitrogen.'+k,v))]};
  verify();if(cur.history.size>=128)cur.history.delete(cur.history.keys().next().value);cur.history.set(digest(result.selection),structuredClone(result));
  return {...result,assertCurrent:verify};
 }
 return Object.freeze({refresh,readProductionScienceInputs,clear});
}
