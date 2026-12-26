// MET Norway Locationforecast is a forecast-only source. No synthetic history,
// ET0, observed rainfall, or scientific/action authority. Source consent is
// established by the existing independent customer host, never by this reader.
import {lstatSync,readFileSync,writeFileSync,renameSync,openSync,closeSync,unlinkSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {isAbsolute,dirname} from 'node:path';
import {sha256} from '../domain/field/soil_csv_p2_v1.js';
import type {FieldWeatherGridPointV1,WeatherLocationV1} from './weather_provider_v1.js';
const H=3600000;
export const MET_TERMS_URL='https://docs.api.met.no/doc/TermsOfService.html';
export type MetForecastGridV1={
 source:'MET_NORWAY_LOCATION_FORECAST_GRID';semantics:'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS';
 location:WeatherLocationV1;query_location:WeatherLocationV1;retrieved_at:string;
 provider_issue_time:null;provider_updated_at:string;display_expires_at:string;
 source_response_sha256:string;past:[];future:FieldWeatherGridPointV1[];
};
const instant=(x:unknown):x is string=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(Date.parse(x)).toISOString()===x;
const round=(n:number)=>Number(n.toFixed(4));
const locationValid=(x:WeatherLocationV1)=>x&&Number.isFinite(x.latitude)&&Number.isFinite(x.longitude)&&Math.abs(x.latitude)<=90&&Math.abs(x.longitude)<=180;
const query=(l:WeatherLocationV1)=>({latitude:round(l.latitude),longitude:round(l.longitude)});
export function validMetForecastGridV1(w:MetForecastGridV1,location:WeatherLocationV1):boolean{
 if(!w||w.source!=='MET_NORWAY_LOCATION_FORECAST_GRID'||w.semantics!=='MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS'||w.provider_issue_time!==null||
   !locationValid(location)||w.location?.latitude!==location.latitude||w.location?.longitude!==location.longitude||w.query_location?.latitude!==round(location.latitude)||w.query_location?.longitude!==round(location.longitude)||
   !instant(w.retrieved_at)||!instant(w.provider_updated_at)||Date.parse(w.provider_updated_at)>Date.parse(w.retrieved_at)||!instant(w.display_expires_at)||Date.parse(w.display_expires_at)<=Date.parse(w.retrieved_at)||
   !/^[a-f0-9]{64}$/.test(w.source_response_sha256)||!Array.isArray(w.past)||w.past.length!==0||!Array.isArray(w.future)||w.future.length!==24)return false;
 const first=(Math.floor(Date.parse(w.retrieved_at)/H)+2)*H;
 return w.future.every((p,i)=>!!p&&instant(p.time_utc)&&Date.parse(p.time_utc)===first+i*H&&Number.isFinite(p.temperature_c)&&Number.isFinite(p.precipitation_mm)&&p.precipitation_mm>=0&&p.et0_mm===null);
}
// Existing host supplies this header only after its explicit source-use and
// Owner terms authorization have been checked. No default identity.
function metUserAgent(contact:string):string{
 if(typeof contact!=='string'||contact.length>200||!(/^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(contact)))throw Error('FIELD_WEATHER_MET_CONTACT_REQUIRED');
 return 'GEOX/1.0 '+contact;
}
type Retained=Omit<MetForecastGridV1,'location'>;
function parseMet(raw:string,q:WeatherLocationV1,now:number,expiry:number):Retained{
 const fail=()=>{throw Error('FIELD_WEATHER_PROVIDER_CONTRACT')};
 const d=JSON.parse(raw),meta=d?.properties?.meta,series=d?.properties?.timeseries,coords=d?.geometry?.coordinates;
 if(d?.type!=='Feature'||d?.geometry?.type!=='Point'||!Array.isArray(coords)||coords[0]!==q.longitude||coords[1]!==q.latitude||
 !instantOrOffset(meta?.updated_at)||Date.parse(meta.updated_at)>now||meta?.units?.air_temperature!=='celsius'||meta?.units?.precipitation_amount!=='mm'||!Array.isArray(series)||series.length>500)fail();
 const by=new Map<number,any>();
 for(const row of series){const at=Date.parse(row?.time);if(!instantOrOffset(row?.time)||at%H!==0||by.has(at))fail();by.set(at,row?.data);}
 const first=(Math.floor(now/H)+2)*H;
 const future=Array.from({length:24},(_,i)=>{
  const end=first+i*H,temp=by.get(end)?.instant?.details?.air_temperature,rain=by.get(end-H)?.next_1_hours?.details?.precipitation_amount;
  // Normalize forward published one-hour accumulations to the preceding-hour
  // end timestamp shared by the existing UI. Never divide six-hour totals.
  if(typeof temp!=='number'||!Number.isFinite(temp)||typeof rain!=='number'||!Number.isFinite(rain)||rain<0)throw Error('FIELD_WEATHER_WINDOW_INCOMPLETE');
  return {time_utc:new Date(end).toISOString(),temperature_c:temp,precipitation_mm:rain,et0_mm:null};
 });
 return {source:'MET_NORWAY_LOCATION_FORECAST_GRID',semantics:'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS',query_location:q,
 retrieved_at:new Date(now).toISOString(),provider_issue_time:null,provider_updated_at:new Date(meta.updated_at).toISOString(),
 display_expires_at:new Date(Math.min(expiry,now+6*H)).toISOString(),source_response_sha256:sha256(Buffer.from(raw,'utf8')),past:[],future};
}
function instantOrOffset(x:unknown):x is string{return typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(x)&&Number.isFinite(Date.parse(x));}
export type MetRequestCadenceV1={claim:(key:string,now:number,until:number)=>boolean;extend:(key:string,now:number,until:number)=>void};
// Persist only opaque request-key digests and not-before times in the existing
// private local host directory. No coordinates/contact/source data in plaintext.
// Exclusive lock + atomic replacement: corrupt/locked/unavailable state fails closed.
export function createMetRequestCadenceFileV1(file:string):MetRequestCadenceV1{
 if(!isAbsolute(file))throw Error('FIELD_WEATHER_MET_CADENCE_REQUIRED');
 function mutate(key:string,now:number,until:number,claim:boolean){
  if(!/^[a-f0-9]{64}$/.test(key)||!Number.isSafeInteger(now)||!Number.isSafeInteger(until)||until<now)throw Error('FIELD_WEATHER_MET_CADENCE_REQUIRED');
  const lock=file+'.lock',tmp=file+'.'+randomBytes(8).toString('hex')+'.tmp';let fd:number|undefined;
  try{
   if(!lstatSync(dirname(file)).isDirectory())throw Error('FIELD_WEATHER_MET_CADENCE_REQUIRED');
   fd=openSync(lock,'wx',0o600);let rows:Record<string,number>={};
   try{const st=lstatSync(file);if(!st.isFile()||st.size>65536)throw Error('FIELD_WEATHER_MET_CADENCE_REQUIRED');
    const raw=JSON.parse(readFileSync(file,'utf8'));if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.entries(raw).some(([k,v])=>!/^[a-f0-9]{64}$/.test(k)||!Number.isSafeInteger(v)))throw Error('FIELD_WEATHER_MET_CADENCE_REQUIRED');
    rows=Object.fromEntries(Object.entries(raw).filter(([,v])=>(v as number)>now)) as Record<string,number>;
   }catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
   if(claim&&(rows[key]??0)>now)return false;
   if(Object.keys(rows).length>=256&&!Object.hasOwn(rows,key))throw Error('FIELD_WEATHER_MET_CADENCE_REQUIRED');
   rows[key]=Math.max(rows[key]??0,until);writeFileSync(tmp,JSON.stringify(rows)+'\n',{flag:'wx',mode:0o600});renameSync(tmp,file);return true;
  }catch{throw Error('FIELD_WEATHER_MET_CADENCE_REQUIRED');}
  finally{if(fd!==undefined){closeSync(fd);unlinkSync(lock);}try{unlinkSync(tmp);}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw Error('FIELD_WEATHER_MET_CADENCE_REQUIRED');}}
 }
 return {claim:(key,now,until)=>mutate(key,now,until,true),extend:(key,now,until)=>{mutate(key,now,until,false);}};
}
// Local short-lived normalized forecast cache, separate from the cadence file.
// The key includes the exact field/boundary/source grant digest and provider
// query/contact digest. Never persist coordinates, contact, raw body or grants.
// Store the original retrieval/expiry and response digest, never invent freshness.
type LocalValue=Omit<Retained,'query_location'>;
type CacheRecord={lease_until:number;body:LocalValue;body_sha256:string};
export type MetExpiredForecastMetadataV1={source:'MET_NORWAY_LOCATION_FORECAST_GRID';retrieved_at:string;provider_updated_at:string;display_expires_at:string};
// Carry timing only; never a stale forecast payload or a scientific input.
export class MetForecastCooldownV1 extends Error{constructor(readonly lastForecast:MetExpiredForecastMetadataV1|null){super('FIELD_WEATHER_REFRESH_COOLDOWN');}}
export type MetLocalRetentionV1={expiredMetadata?:(key:string,q:WeatherLocationV1,now:number,leaseUntil:number)=>MetExpiredForecastMetadataV1|null;read:(key:string,q:WeatherLocationV1,now:number,leaseUntil:number)=>Retained|null;write:(key:string,value:Retained,now:number,leaseUntil:number)=>void};
const hex64=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const normalized=(v:Retained):LocalValue=>{const {query_location,...body}=v;return body;};
const digestLocal=(x:unknown)=>sha256(Buffer.from(JSON.stringify(x),'utf8'));
const exactObject=(x:unknown,keys:string[]):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const localBodyKeys=['source','semantics','retrieved_at','provider_issue_time','provider_updated_at','display_expires_at','source_response_sha256','past','future'];
function validatedLocalBody(body:unknown,q:WeatherLocationV1):body is LocalValue{
 if(!exactObject(body,localBodyKeys)||!Array.isArray(body.future)||body.future.some(p=>!exactObject(p,['time_utc','temperature_c','precipitation_mm','et0_mm'])))return false;
 const value={...body,query_location:q,location:q} as MetForecastGridV1;
 return validMetForecastGridV1(value,q)&&Date.parse(value.display_expires_at)<=Date.parse(value.retrieved_at)+6*H;
}
export function createMetLocalRetentionFileV1(file:string):MetLocalRetentionV1{
 const fail=()=>{throw Error('FIELD_WEATHER_MET_LOCAL_CACHE_REQUIRED');};
 if(!isAbsolute(file))fail();
 function rows():Record<string,CacheRecord>{
  try{
   const st=lstatSync(file);if(!st.isFile()||st.size>1_000_000)fail();
   const all=JSON.parse(readFileSync(file,'utf8')) as Record<string,CacheRecord>;
   if(!all||typeof all!=='object'||Array.isArray(all)||Object.keys(all).length>64)fail();
   for(const [k,r] of Object.entries(all)){
    if(!hex64(k)||!exactObject(r,['lease_until','body','body_sha256'])||!Number.isSafeInteger(r.lease_until)||!hex64(r.body_sha256)||
      digestLocal(r.body)!==r.body_sha256||!validatedLocalBody(r.body,{latitude:0,longitude:0}))fail();
   }
   return all;
  }catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return {};return fail();}
 }
 function check(key:string,now:number,leaseUntil:number){if(!hex64(key)||!Number.isSafeInteger(now)||!Number.isSafeInteger(leaseUntil)||leaseUntil<=now)fail();}
 function live(r:CacheRecord,now:number){return r.lease_until>now&&Date.parse(r.body.display_expires_at)>now&&Date.parse(r.body.retrieved_at)<=now;}
 return {
  expiredMetadata(key,q,now,leaseUntil){
   check(key,now,leaseUntil);const r=rows()[key];if(!r||r.lease_until!==leaseUntil||!validatedLocalBody(r.body,q)||Date.parse(r.body.retrieved_at)>now||Date.parse(r.body.display_expires_at)>now)return null;
   const {source,retrieved_at,provider_updated_at,display_expires_at}=r.body;return {source,retrieved_at,provider_updated_at,display_expires_at};
  },
  read(key,q,now,leaseUntil){
   check(key,now,leaseUntil);const r=rows()[key];if(!r||!live(r,now))return null;
   if(r.lease_until!==leaseUntil||!validatedLocalBody(r.body,q))return fail();
   return {...structuredClone(r.body),query_location:{...q}};
  },
  write(key,value,now,leaseUntil){
   check(key,now,leaseUntil);const body=normalized(value);
   if(!validatedLocalBody(body,value.query_location)||Date.parse(body.retrieved_at)>now||Date.parse(body.display_expires_at)<=now)return fail();
   const tmp=file+'.'+randomBytes(8).toString('hex')+'.tmp',lock=file+'.lock';let fd:number|undefined;
   try{
    if(!lstatSync(dirname(file)).isDirectory())fail();
    fd=openSync(lock,'wx',0o600);const all=Object.fromEntries(Object.entries(rows()).filter(([,r])=>live(r,now))) as Record<string,CacheRecord>;
    const prev=all[key];if(prev&&prev.lease_until!==leaseUntil)fail();
    if(prev&&Date.parse(prev.body.retrieved_at)>Date.parse(body.retrieved_at))return;
    const next={lease_until:leaseUntil,body,body_sha256:digestLocal(body)};
    if(prev&&prev.body_sha256===next.body_sha256)return;
    if(Object.keys(all).length>=64&&!Object.hasOwn(all,key))fail();
    all[key]=next;writeFileSync(tmp,JSON.stringify(all)+'\n',{flag:'wx',mode:0o600});renameSync(tmp,file);
   }catch{return fail();}
   finally{if(fd!==undefined){closeSync(fd);unlinkSync(lock);}try{unlinkSync(tmp);}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')fail();}}
  }
 };
}
type Cache={value?:Retained;nextRequest:number;pending?:Promise<Retained>};
// Shared only within this existing local host, per rounded public forecast
// query and contact. Always recheck exact customer boundary/grant on each read.
// A rejected/expired response is never relabelled as a new forecast.
export function createMetForecastCacheV1(fetcher:typeof fetch,clock:()=>number=Date.now,cadence?:MetRequestCadenceV1,localRetention?:MetLocalRetentionV1){
 const entries=new Map<string,Cache>();let last=-Infinity;
 const now=()=>{const t=clock();if(!Number.isSafeInteger(t)||t<last)throw Error('FIELD_WEATHER_REFRESH_CLOCK_INVALID');last=t;return t;};
 return async(location:WeatherLocationV1,loadContact:()=>string|Promise<string>,assertCurrent:()=>void|Promise<void>,lease?:{bindingKey:string;validUntil:string}):Promise<MetForecastGridV1>=>{
  await assertCurrent();if(!locationValid(location))throw Error('FIELD_WEATHER_EXACT_LOCATION_REQUIRED');
  const ua=metUserAgent(await loadContact());await assertCurrent();const q=query(location),key=sha256(Buffer.from(JSON.stringify([q,ua]),'utf8'));const t=now();
  let e=entries.get(key);if(!e){if(entries.size>=64)throw Error('FIELD_WEATHER_REFRESH_COOLDOWN');e={nextRequest:0};entries.set(key,e);}
  // Persistence is deliberately per grant. A new/revoked grant cannot use a
  // previous grant's disk entry, even for the same rounded provider point.
  let retained:Retained|null=null,persistentKey:string|undefined,leaseUntil:number|undefined;
  if(localRetention){
   if(!lease||!hex64(lease.bindingKey)||!instantOrOffset(lease.validUntil)||Date.parse(lease.validUntil)<=t)throw Error('FIELD_WEATHER_MET_LOCAL_CACHE_REQUIRED');
   leaseUntil=Date.parse(lease.validUntil);persistentKey=digestLocal([key,lease.bindingKey]);
   retained=localRetention.read(persistentKey,q,t,leaseUntil);
   if(retained&&(!e.value||Date.parse(e.value.display_expires_at)<=t||Date.parse(retained.retrieved_at)>Date.parse(e.value.retrieved_at))){
    // A restored disk entry is never promoted to the shared in-memory
    // provider cache, which might be consumed by a separately approved field.
    await assertCurrent();const restoredAt=now();
    if(restoredAt>=Date.parse(retained.display_expires_at)||restoredAt>=leaseUntil)throw Error('FIELD_WEATHER_REFRESH_EXPIRED');
    const grid={...structuredClone(retained),location:{...location}};
    if(!validMetForecastGridV1(grid,location))throw Error('FIELD_WEATHER_PROVIDER_CONTRACT');
    return grid;
   }
  }
  const waitForPermittedRefresh=async()=>{
   const at=now(),last=persistentKey!==undefined&&leaseUntil!==undefined&&at<leaseUntil?localRetention?.expiredMetadata?.(persistentKey,q,at,leaseUntil)??null:null;
   await assertCurrent();
   // The metadata must belong to this exact active grant, not the shared provider cache.
   throw new MetForecastCooldownV1(leaseUntil!==undefined&&now()<leaseUntil?last:null);
  };
  if(!e.value||Date.parse(e.value.display_expires_at)<=t){
   e.value=undefined;
   if(!e.pending){
    if(t<e.nextRequest)return await waitForPermittedRefresh();
    e.nextRequest=t+3*H;
    const target=e;
    e.pending=(async()=>{
     await assertCurrent();
     const requestAt=now();target.nextRequest=requestAt+3*H;
     if(cadence&&!cadence.claim(key,requestAt,target.nextRequest)){
      // A denied disk claim is not a provider request. Avoid extending
      // the process-local deadline by three hours each time it restarts.
      // The durable cadence guard still gates every later provider request.
      target.nextRequest=requestAt+5*60_000;throw Error('FIELD_WEATHER_REFRESH_COOLDOWN');
     }
     const u=new URL('https://api.met.no/weatherapi/locationforecast/2.0/compact');u.searchParams.set('lat',String(q.latitude));u.searchParams.set('lon',String(q.longitude));
     const r=await fetcher(u,{headers:{'User-Agent':ua,accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});
     await assertCurrent();
     const acquired=now(),retry=r.headers.get('retry-after');
     if(retry){const retryMs=/^\d+$/.test(retry)?acquired+Number(retry)*1000:Date.parse(retry);if(Number.isFinite(retryMs)){target.nextRequest=Math.max(target.nextRequest,retryMs);cadence?.extend(key,acquired,target.nextRequest);}}
     if(r.status!==200)throw Error('FIELD_WEATHER_PROVIDER_UNAVAILABLE');
     const expiry=Date.parse(r.headers.get('expires')??'');if(!Number.isFinite(expiry)||expiry<=acquired)throw Error('FIELD_WEATHER_PROVIDER_CONTRACT');
     target.nextRequest=Math.max(target.nextRequest,expiry);cadence?.extend(key,acquired,target.nextRequest);
     const length=Number(r.headers.get('content-length')??'0');if(length>1_000_000)throw Error('FIELD_WEATHER_PROVIDER_CONTRACT');
     const body=r.body;if(!body)throw Error('FIELD_WEATHER_PROVIDER_CONTRACT');
     const reader=body.getReader(),chunks:Uint8Array[]=[];let bytes=0;
     try{for(;;){const x=await reader.read();if(x.done)break;bytes+=x.value.byteLength;if(bytes>1_000_000){await reader.cancel();throw Error('FIELD_WEATHER_PROVIDER_CONTRACT');}chunks.push(x.value);}}finally{reader.releaseLock();}
     const raw=Buffer.concat(chunks).toString('utf8');const value=parseMet(raw,q,acquired,expiry);
     await assertCurrent();target.value=value;return value;
    })().finally(()=>{target.pending=undefined;});
   }
   try{await e.pending;}catch(error){if(error instanceof Error&&error.message==='FIELD_WEATHER_REFRESH_COOLDOWN')return await waitForPermittedRefresh();throw error;}
  }
  await assertCurrent();const value=e.value;if(!value||now()>=Date.parse(value.display_expires_at))throw Error('FIELD_WEATHER_REFRESH_EXPIRED');
  const grid={...structuredClone(value),location:{...location}};
  if(!validMetForecastGridV1(grid,location))throw Error('FIELD_WEATHER_PROVIDER_CONTRACT');
  if(localRetention&&persistentKey!==undefined&&leaseUntil!==undefined&&(!retained||retained.source_response_sha256!==value.source_response_sha256||retained.retrieved_at!==value.retrieved_at)){
   await assertCurrent();localRetention.write(persistentKey,value,now(),leaseUntil);
  }
  await assertCurrent();
  const finished=now();if(finished>=Date.parse(value.display_expires_at)||leaseUntil!==undefined&&finished>=leaseUntil)throw Error('FIELD_WEATHER_REFRESH_EXPIRED');
  return grid;
 };
}
