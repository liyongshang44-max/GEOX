// Common host composition for an exact, separately admitted field. No
// provider grants are created by this cache or by background polling.
import {createMetForecastCacheV1} from '../../../apps/server/src/services/met_weather_forecast_v1.ts';
import {computeGeometryCentroidV1,fieldWeatherDisplayDeadlineV1,validExactFieldWeatherGridV1} from '../../../apps/server/src/services/weather_provider_v1.ts';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {createExactFieldWeatherRefreshV1,createLocalFieldWeatherRefreshLoopV1} from '../../../apps/server/src/services/weather_provider_v1.ts';
import {customerWorkspaceProfile,customerWeatherLandCurrent,customerWeatherSourceForField,customerWorkspaceWeatherSelection} from './contract.mjs';
const must=(v,c)=>{if(!v)throw Error(c);};

export function createLocalFieldWeatherReaders({scope,anchor,customer,subject,readPolicy,readRelation,sourceCurrent,readSavedBoundary,loadApiKey,loadMetContact=()=>{throw Error('FIELD_WEATHER_MET_CONTACT_REQUIRED');},metCadence,metLocalRetention,fetcher,clock=Date.now}){
 const assertLandCurrent=async fid=>{
  if(!customer||fid===anchor)return;
  const p=readPolicy(),fresh=customerWorkspaceProfile(p,subject);
  must(customerWeatherLandCurrent(p,fresh,fid,clock())&&[customer.second_field_id,...(customer.additional_field_ids??[])].includes(fid),'FIELD_WEATHER_SOURCE_NOT_CURRENT');
  if(readRelation){
   const relation=await readRelation();
   must(relation&&(fid!==customer.second_field_id||relation.value.second_read===true),'FIELD_WEATHER_SOURCE_NOT_CURRENT');
  }else if(fresh.setup_enabled)throw Error('FIELD_WEATHER_SOURCE_NOT_CURRENT');
  const q=readPolicy(),again=customerWorkspaceProfile(q,subject);
  must(digest(q)===digest(p)&&customerWeatherLandCurrent(q,again,fid,clock()),'FIELD_WEATHER_SOURCE_CHANGED');
 };
 const readers=new Map(),metRead=createMetForecastCacheV1(fetcher,clock,metCadence,metLocalRetention);
 const exactBinding=b=>({...scope,field_id:b.field_id,geometry:b.geometry,updated_ts_ms:b.updated_ts_ms,boundary_sha256:b.boundary_sha256});
 const reader=(b,s,selectionKey)=>{
  const binding=exactBinding(b),key=digest({binding,selectionKey});
  let entry=readers.get(b.field_id);
  if(entry?.key!==key){
   const assertCurrent=async binding=>{
     await assertLandCurrent(binding.field_id);
     must(digest(sourceCurrent(binding))===selectionKey,'FIELD_WEATHER_SOURCE_CHANGED');
     const latest=await readSavedBoundary(binding.field_id);
     must(latest&&latest.updated_ts_ms===binding.updated_ts_ms&&latest.boundary_sha256===binding.boundary_sha256&&latest.field_id===binding.field_id,'FIELD_WEATHER_BOUNDARY_CHANGED');
     await assertLandCurrent(binding.field_id);
     must(digest(sourceCurrent(binding))===selectionKey,'FIELD_WEATHER_SOURCE_CHANGED');
    };
   // MET's shared provider cache is not a source-use grant. Keep only
   // the last exact-field result returned under this very selection and
   // Owner terms/contact. Recheck that local proof at retained read, never
   // another field's shared cache or a provider request.
   let lastMet=null;
   const location=computeGeometryCentroidV1(binding.geometry);
   const sourceLease={source_selection_sha256:selectionKey,valid_until:s.valid_until};
   const instance=s.provider==='MET_NORWAY_LOCATION_FORECAST'&&customer
    ?{
      async read(){
       let contactHash;
       const load=async()=>{const contact=await loadMetContact();contactHash=digest(contact);return contact;};
       const grid=await metRead(location,load,()=>assertCurrent(binding),{bindingKey:key,validUntil:s.valid_until});
       await assertCurrent(binding);
       must(contactHash===digest(await loadMetContact()),'FIELD_WEATHER_SOURCE_CHANGED');
       await assertCurrent(binding);lastMet={grid:structuredClone(grid),contactHash};return grid;
      },
      async readRetained(){
       await assertCurrent(binding);const chosen=lastMet;
       if(!chosen||!validExactFieldWeatherGridV1(chosen.grid,location)||fieldWeatherDisplayDeadlineV1(chosen.grid,Date.parse(s.valid_until),sourceLease,clock())===null)return null;
       if(digest(await loadMetContact())!==chosen.contactHash)return null;
       await assertCurrent(binding);
       if(digest(await loadMetContact())!==chosen.contactHash)return null;
       await assertCurrent(binding);
       return chosen===lastMet&&fieldWeatherDisplayDeadlineV1(chosen.grid,Date.parse(s.valid_until),sourceLease,clock())!==null?structuredClone(chosen.grid):null;
      }
     }
    :createExactFieldWeatherRefreshV1(binding,{
      nonCommercialTestOnly:!!customer&&s.provider==='OPEN_METEO_FREE_NONCOMMERCIAL'&&s.purpose==='PERSONAL_NONCOMMERCIAL_TEST_ONLY',
      assertCurrent,loadApiKey,fetcher,clock
    });
   entry={key,reader:instance};readers.set(b.field_id,entry);
  }
  return entry.reader;
 };
 // Same-plan retained source port for the existing ManagerBasisSourcesV1
 // weatherTrace contract. This is a reference, not scientific forcing. The
 // caller supplies its existing independent basis/geometry authorities and
 // current PG season reader. No source grant, coordinates or service credential
 // can be provided by a client or inferred from the workbench alone.
 const createRetainedWeatherTrace=({assertBasisCurrent,authorizeGeometry,assertGeometryCurrent,readSeasonPeriod})=>{
  must([assertBasisCurrent,authorizeGeometry,assertGeometryCurrent,readSeasonPeriod].every(f=>typeof f==='function'),'FIELD_WEATHER_RETAINED_TRACE_PORT_REQUIRED');
  return async(a,p)=>{
   try{
    const field=a?.field_id,keys=['tenant_id','project_id','group_id','field_id'];
    if(!customer||!p?.payload||p.source!=='manager/field-program/v1'||!['DRAFT','ACTIVE'].includes(p.payload.status)||
       !['READ_DECISION_BASIS','CAPTURE_DECISION_BASIS'].includes(a?.action)||typeof field!=='string'||
       !keys.every(k=>typeof a[k]==='string'&&a[k]===p.payload[k])||!Object.entries(scope).every(([k,v])=>a[k]===v)||
       typeof p.fact_id!=='string'||!p.fact_id||typeof p.payload.season_id!=='string'||!p.payload.season_id||
       a.actor_id!=='fdw_'+subject||a.valid_until_ms<=clock())return null;
    await assertBasisCurrent(a,p);
    const g=await authorizeGeometry(a,p);
    if(!g||g.action!=='READ_FIELD_GEOMETRY'||!keys.every(k=>g[k]===a[k])||g.actor_id!==a.actor_id||
       g.credential_ref!==a.credential_ref||g.mapping_version!==a.mapping_version||!Number.isFinite(g.valid_until_ms)||g.valid_until_ms<=clock())return null;
    const check=async()=>{
     await assertBasisCurrent(a,p);await assertGeometryCurrent(g,field,'READ_FIELD_GEOMETRY');
     must(Number.isFinite(a.valid_until_ms)&&a.valid_until_ms>clock()&&g.valid_until_ms>clock(),'FIELD_WEATHER_SOURCE_NOT_CURRENT');
     await assertLandCurrent(field);
    };
    await check();
    const b=await readSavedBoundary(field);
    await check();
    if(!b||!keys.every(k=>b[k]===a[k]))return null;
    const s=sourceCurrent(b),selectionKey=digest(s);
    if(!['OPEN_METEO_CUSTOMER_GRID','OPEN_METEO_FREE_NONCOMMERCIAL','MET_NORWAY_LOCATION_FORECAST'].includes(s.provider))return null;
    const entry=readers.get(field),key=digest({binding:exactBinding(b),selectionKey});
    // Do not instantiate a reader, use another grant's cache, or refresh.
    if(!entry||entry.key!==key)return null;
    const grid=await entry.reader.readRetained();
    if(!grid)return null;
    const period=await readSeasonPeriod(a,p);
    await check();
    if(!period||period.season_id!==p.payload.season_id||period.crop!==p.payload.crop_code)return null;
    const latest=await readSavedBoundary(field);
    await check();
    if(!latest||!keys.every(k=>latest[k]===a[k])||latest.updated_ts_ms!==b.updated_ts_ms||latest.boundary_sha256!==b.boundary_sha256||
       digest(sourceCurrent(latest))!==selectionKey||readers.get(field)!==entry)return null;
    // A refresh concurrent with the read must never relabel the older bytes.
    const verified=await entry.reader.readRetained();
    if(!verified||digest(verified)!==digest(grid))return null;
    await check();
    const now=clock(),location=computeGeometryCentroidV1(latest.geometry),source_lease={source_selection_sha256:selectionKey,valid_until:s.valid_until};
    if(!location||!validExactFieldWeatherGridV1(grid,location)||fieldWeatherDisplayDeadlineV1(grid,Math.min(a.valid_until_ms,g.valid_until_ms),source_lease,now)===null||
       digest(sourceCurrent(latest))!==selectionKey||readers.get(field)!==entry)return null;
    const future=grid.source==='MET_NORWAY_LOCATION_FORECAST_GRID'?grid.future.filter(pt=>Date.parse(pt.time_utc)-3600000>=now):grid.future;
    if(!future.length)return null;
    const from=future[0].time_utc,until=future.at(-1).time_utc;
    return {source:grid.source,semantics:grid.semantics,field_id:field,season_id:p.payload.season_id,program_fact_id:p.fact_id,
     boundary_version:b.updated_ts_ms,boundary_sha256:b.boundary_sha256,retrieved_at:grid.retrieved_at,
     from_utc:from,until_utc:until,result_sha256:digest({...grid,source_lease}),source_selection_sha256:selectionKey,source_valid_until:s.valid_until,
     season_overlap:!period.start_date||!period.end_date?'UNKNOWN':until.slice(0,10)<period.start_date||from.slice(0,10)>period.end_date?'OUTSIDE':'OVERLAP',action_authority:false};
   }catch{return null;}
  };
 };
 return {reader,assertLandCurrent,createRetainedWeatherTrace};
}

// Optional independent windows: authorization and runtime enablement are
// both required. A window never renews a source or creates a land grant.
export function createLocalFieldWeatherRefreshWindows(config,{customer,subject,anchor,enabled,readPolicy,readSavedBoundary,host,clock=Date.now}){
 if(config===undefined)return [];
 const windows=Array.isArray(config)?config:[config],seen=new Set(),loops=[];
 must(customer&&enabled===true&&windows.length>0&&windows.length<=20,'CUSTOMER_WEATHER_REFRESH_CONFIG_INVALID');
 for(const window of windows){
  const fieldKey=window&&Object.hasOwn(window,'fieldId');
  const fid=fieldKey?window.fieldId:anchor;
  const keys=['mode','approvalRef','validUntil',...(fieldKey?['fieldId']:[])];
  const continuous=window?.mode==='CONTINUOUS_MET_TEST_ONLY';
  must((window?.mode==='TEST_ONLY'||continuous)&&Object.keys(window).length===keys.length&&keys.every(k=>Object.hasOwn(window,k))&&typeof fid==='string'&&
   [anchor,customer.second_field_id,...(customer.additional_field_ids??[])].includes(fid)&&!seen.has(fid)&&
   typeof window.approvalRef==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(window.approvalRef)&&
   typeof window.validUntil==='string'&&Number.isFinite(Date.parse(window.validUntil)),'CUSTOMER_WEATHER_REFRESH_CONFIG_INVALID');
  seen.add(fid);
  if(Date.parse(window.validUntil)<=clock())continue;
  loops.push(createLocalFieldWeatherRefreshLoopV1({approvalRef:window.approvalRef,validUntil:window.validUntil,...(continuous?{mode:'CONTINUOUS_MET_TEST_ONLY'}:{})},{clock,resolve:async(approvalRef,validUntil)=>{
   const p=readPolicy(),profile=customerWorkspaceProfile(p,subject),source=customerWeatherSourceForField(p,fid);
   const eligible=x=>['OPEN_METEO_CUSTOMER_GRID','OPEN_METEO_FREE_NONCOMMERCIAL','MET_NORWAY_LOCATION_FORECAST'].includes(x?.provider)&&x.status==='ACTIVE'&&x.approval_ref===approvalRef&&x.valid_until===validUntil&&(!continuous||x.provider==='MET_NORWAY_LOCATION_FORECAST'&&x.refresh_mode==='CONTINUOUS_MET_TEST_ONLY');
   if(!eligible(source)||!customerWeatherLandCurrent(p,profile,fid,clock()))return null;
   await host.assertLandCurrent(fid);
   const b=await readSavedBoundary(fid);
   if(!b)return source.boundary_mode==='CURRENT_SAVED_BOUNDARY'?'WAIT_FOR_SAVED_BOUNDARY':null;
   const selected=customerWorkspaceWeatherSelection(readPolicy(),subject,b,clock);if(!eligible(selected))return null;
   return ()=>host.reader(b,selected,digest(selected)).read();
  }}));
 }
 return loops;
}
