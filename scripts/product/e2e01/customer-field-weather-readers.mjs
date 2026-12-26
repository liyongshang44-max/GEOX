// Common host composition for an exact, separately admitted field. No
// provider grants are created by this cache or by background polling.
import {createMetForecastCacheV1} from '../../../apps/server/src/services/met_weather_forecast_v1.ts';
import {computeGeometryCentroidV1} from '../../../apps/server/src/services/weather_provider_v1.ts';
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
 const reader=(b,s,selectionKey)=>{
  const binding={...scope,field_id:b.field_id,geometry:b.geometry,updated_ts_ms:b.updated_ts_ms,boundary_sha256:b.boundary_sha256};
  const key=digest({binding,selectionKey});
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
   const instance=s.provider==='MET_NORWAY_LOCATION_FORECAST'&&customer
    ?{read:()=>metRead(computeGeometryCentroidV1(binding.geometry),loadMetContact,()=>assertCurrent(binding),{bindingKey:key,validUntil:s.valid_until})}
    :createExactFieldWeatherRefreshV1(binding,{
      nonCommercialTestOnly:!!customer&&s.provider==='OPEN_METEO_FREE_NONCOMMERCIAL'&&s.purpose==='PERSONAL_NONCOMMERCIAL_TEST_ONLY',
      assertCurrent,loadApiKey,fetcher,clock
    });
   entry={key,reader:instance};readers.set(b.field_id,entry);
  }
  return entry.reader;
 };
 return {reader,assertLandCurrent};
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
