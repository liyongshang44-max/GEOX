// KNMI historical hourly station format; no field observation or forecast.
import {createHash} from 'node:crypto';
const H=3600000;
const fields=['T','RH','U','FH','Q','SQ'] as const;
type Variable=typeof fields[number];
const bounds:Record<Variable,[number,number]>={T:[-500,600],RH:[-1,10000],U:[0,100],FH:[0,1000],Q:[0,1000],SQ:[-1,10]};
function day(s:string){if(!/^\d{8}$/.test(s))throw Error('KNMI_HOUR_DATE');const v=s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6);const n=Date.parse(v);if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==v)throw Error('KNMI_HOUR_DATE');return n;}
export const KNMI_HOURLY_SOURCE_URL='https://daggegevens.knmi.nl/klimatologie/uurgegevens';
export function parseKnmiStationHourlyHistoryV1(bytes:Buffer,expectedSha:string,importedAt:string,now=Date.now()){
 const sha='sha256:'+createHash('sha256').update(bytes).digest('hex'),at=Date.parse(importedAt);
 if(!bytes.length||bytes.length>2*1024*1024||sha!==expectedSha)throw Error('KNMI_HOUR_BYTES');
 if(!Number.isFinite(now)||!Number.isFinite(at)||new Date(at).toISOString()!==importedAt||at>now)throw Error('KNMI_HOUR_IMPORT_TIME');
 let station:{station_id:string;longitude:number;latitude:number;altitude_m:number;name:string}|undefined,header:string[]|undefined,official=false;
 type Point={observation_day:string;hour_ending:number;interval_start_utc:string;time_utc:string;temperature_c:number|null;precipitation_mm:number|null;precipitation_trace:boolean;relative_humidity_percent:number|null;wind_mean_m_s:number|null;solar_radiation_j_cm2:number|null;sunshine_duration_hours:number|null;sunshine_trace:boolean};
 const hours:Point[]=[],seen=new Set<number>(),rawRows:Record<Variable,number|null>[]=[];
 for(const line of new TextDecoder('utf-8',{fatal:true}).decode(bytes).split(/\r?\n/)){
  const s=line.trim();if(!s)continue;
  if(s.startsWith('#')){
   if(s==='# SOURCE: ROYAL NETHERLANDS METEOROLOGICAL INSTITUTE (KNMI)')official=true;
   const m=/^#\s*340:?\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(.+)$/.exec(s);
   if(m){if(station)throw Error('KNMI_HOUR_STATION_DUPLICATE');station={station_id:'340',longitude:Number(m[1]),latitude:Number(m[2]),altitude_m:Number(m[3]),name:m[4].trim()};}
   const cols=s.slice(1).split(',').map(x=>x.trim());if(cols[0]==='STN'&&cols[1]==='YYYYMMDD'&&cols[2]==='HH'){if(header||new Set(cols).size!==cols.length||!fields.every(k=>cols.includes(k)))throw Error('KNMI_HOUR_HEADER');header=cols;}
   continue;
  }
  const cols=s.split(',').map(x=>x.trim());if(!header||cols.length!==header.length||cols[0]!=='340'||!/^(?:[1-9]|1[0-9]|2[0-4])$/.test(cols[2]))throw Error('KNMI_HOUR_ROW');
  const d=day(cols[1]),h=Number(cols[2]),end=d+h*H;
  if(end>at||seen.has(end)||hours.length>=744||(hours.length>0&&end-Date.parse(hours[hours.length-1].time_utc)!==H))throw Error('KNMI_HOUR_SEQUENCE');
  const raw={} as Record<Variable,number|null>;
  for(const k of fields){const v=cols[header.indexOf(k)];if(v===''){raw[k]=null;continue;}if(!/^-?\d+$/.test(v))throw Error('KNMI_HOUR_VALUE');const x=Number(v),[lo,hi]=bounds[k];if(!Number.isSafeInteger(x)||x<lo||x>hi)throw Error('KNMI_HOUR_RANGE');raw[k]=x;}
  const tenth=(v:number|null)=>v===null?null:v/10;
  hours.push({observation_day:new Date(d).toISOString().slice(0,10),hour_ending:h,interval_start_utc:new Date(end-H).toISOString(),time_utc:new Date(end).toISOString(),temperature_c:tenth(raw.T),precipitation_mm:raw.RH===-1?null:tenth(raw.RH),precipitation_trace:raw.RH===-1,relative_humidity_percent:raw.U,wind_mean_m_s:tenth(raw.FH),solar_radiation_j_cm2:raw.Q,sunshine_duration_hours:raw.SQ===-1?null:tenth(raw.SQ),sunshine_trace:raw.SQ===-1});seen.add(end);rawRows.push(raw);
 }
 if(!official||!header||!station||station.longitude!==4.342||station.latitude!==51.449||station.altitude_m!==19.2||station.name!=='Woensdrecht Airport'||!hours.length||hours[0].hour_ending!==1||hours[hours.length-1].hour_ending!==24||hours.length%24!==0)throw Error('KNMI_HOUR_METADATA_OR_DAY_WINDOW');
 const days=Array.from({length:hours.length/24},(_,i)=>{
  const p=hours.slice(i*24,i*24+24),v=rawRows.slice(i*24,i*24+24),rain=v.filter(x=>x.RH!==null&&x.RH>=0);
  return {day:p[0].observation_day,hour_count:p.length,precipitation_quantified_mm:rain.length?rain.reduce((sum,x)=>sum+x.RH!,0)/10:null,precipitation_trace_hours:v.filter(x=>x.RH===-1).length,precipitation_missing_hours:v.filter(x=>x.RH===null).length};
 });
 const quantified=rawRows.filter(x=>x.RH!==null&&x.RH>=0);
 return {source:'KNMI_HOURLY_STATION_ARCHIVE' as const,source_url:KNMI_HOURLY_SOURCE_URL,source_sha256:sha,imported_at:importedAt,station,period:{start:hours[0].observation_day,end:hours[hours.length-1].observation_day},hours,days,quality:{hour_count:hours.length,missing_by_variable:Object.fromEntries(fields.map(k=>[k,rawRows.filter(x=>x[k]===null).length])) as Record<Variable,number>,precipitation_trace_hours:rawRows.filter(x=>x.RH===-1).length,precipitation_quantified_mm:quantified.length?quantified.reduce((sum,x)=>sum+x.RH!,0)/10:null},representativeness:'STATION_TO_FIELD_TRANSFER_NOT_ESTABLISHED' as const,forecast_status:'UNAVAILABLE' as const,latest_live_observation_status:'UNAVAILABLE' as const,time_semantics:'UTC_HOUR_ENDING_24_BELONGS_TO_SOURCE_DAY' as const};
}
export type KnmiHourlyArchiveV1=ReturnType<typeof parseKnmiStationHourlyHistoryV1>;
