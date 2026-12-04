// Product display only; reuse native daily KNMI parser. No forecast or field observation.
import {createHash} from 'node:crypto';
import {parseKnmiStationHistoryV1} from '../domain/agronomy/knmi_station_history_v1.js';
import type {WeatherLocationV1} from './weather_provider_v1.js';
export const KNMI_STATION_ARCHIVE_URL='https://cdn.knmi.nl/knmi/map/page/klimatologie/gegevens/daggegevens/etmgeg_340.zip';
const vars=['TG','TN','TX','RH'] as const;
const hash=(b:Buffer)=>'sha256:'+createHash('sha256').update(b).digest('hex');
const dayMs=86400000;
const date=(s:string)=>{if(!/^\d{8}$/.test(s))throw Error('KNMI_ARCHIVE_DATE');const d=s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6);const n=Date.parse(d);if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==d)throw Error('KNMI_ARCHIVE_DATE');return n;};
const iso=(n:number)=>new Date(n).toISOString().slice(0,10);
export function parseKnmiDailyArchiveDisplayV1(bytes:Buffer,expectedSha:string,importedAt:string,now=Date.now()){
 if(bytes.length===0||bytes.length>8*1024*1024||hash(bytes)!==expectedSha)throw Error('KNMI_ARCHIVE_BYTES');
 const imported=Date.parse(importedAt);
 if(!Number.isFinite(now)||!Number.isFinite(imported)||new Date(imported).toISOString()!==importedAt||imported>now)throw Error('KNMI_IMPORT_TIME');
 const lines=new TextDecoder('utf-8',{fatal:true}).decode(bytes).split(/\r?\n/);
 let station:string|undefined,header:string[]|undefined;
 const records=new Map<number,string[]>();
 for(const line of lines){
  const s=line.trim();if(!s)continue;
  if(s.startsWith('#')){
   if(/^#\s*340:?\s+-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+/.test(s)){if(station)throw Error('KNMI_ARCHIVE_STATION_DUPLICATE');station=s;}
   const cols=s.slice(1).split(',').map(x=>x.trim());
   if(cols[0]==='STN'&&cols[1]==='YYYYMMDD'){if(header||new Set(cols).size!==cols.length||!vars.every(x=>cols.includes(x)))throw Error('KNMI_ARCHIVE_HEADER');header=cols;}
   continue;
  }
  const cols=s.split(',').map(x=>x.trim());
  if(!header||cols.length!==header.length||cols[0]!=='340')throw Error('KNMI_ARCHIVE_ROW');
  const d=date(cols[1]);if(d>=Math.floor(now/dayMs)*dayMs||records.has(d))throw Error('KNMI_ARCHIVE_DATE_RANGE');
  records.set(d,['340',cols[1],...vars.map(v=>cols[header!.indexOf(v)])]);
 }
 if(!station||!header||!records.size)throw Error('KNMI_ARCHIVE_METADATA');
 const last=Math.max(...records.keys()),first=last-29*dayMs;
 const selected=[...records].filter(([d])=>d>=first).sort((a,b)=>a[0]-b[0]).map(([,v])=>v.join(','));
 const projected=Buffer.from([station,'# STN,YYYYMMDD,TG,TN,TX,RH',...selected].join('\n')+'\n');
 const h=parseKnmiStationHistoryV1(projected.toString('base64'),'340',iso(first),iso(last));
 if(!h.days.some(d=>vars.some(v=>d[v]!==null)))throw Error('KNMI_ARCHIVE_NO_VALUES');
 return {source:'KNMI_DAILY_STATION_ARCHIVE' as const,source_url:KNMI_STATION_ARCHIVE_URL,source_sha256:expectedSha,selected_sha256:h.source_sha256,imported_at:importedAt,station:h.station,period:h.period,days:h.days.map(d=>({day:d.day,mean_c:d.TG===null?null:d.TG/10,min_c:d.TN===null?null:d.TN/10,max_c:d.TX===null?null:d.TX/10,precipitation_mm:d.RH===null||d.RH===-1?null:d.RH/10,precipitation_trace:d.RH===-1})),representativeness:h.representativeness,forecast_status:'UNAVAILABLE' as const,latest_live_observation_status:'UNAVAILABLE' as const};
}
export type KnmiDailyArchiveV1=ReturnType<typeof parseKnmiDailyArchiveDisplayV1>;
export function bindKnmiDailyArchiveToFieldV1<T extends {station:{latitude:number;longitude:number}}>(h:T,location:WeatherLocationV1){
 if(!Number.isFinite(location.latitude)||!Number.isFinite(location.longitude)||Math.abs(location.latitude)>90||Math.abs(location.longitude)>180)throw Error('KNMI_FIELD_LOCATION');
 const rad=Math.PI/180,a=(h.station.latitude-location.latitude)*rad,b=(h.station.longitude-location.longitude)*rad;
 const q=Math.sin(a/2)**2+Math.cos(location.latitude*rad)*Math.cos(h.station.latitude*rad)*Math.sin(b/2)**2;
 const km=6371*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,q))));
 // 30 km is a conservative product display radius, not a scientific transfer criterion.
 if(!Number.isFinite(km)||km>30)throw Error('KNMI_STATION_OUTSIDE_DISPLAY_RADIUS');
 return {...h,location:{...location},distance_km:Math.round(km*100)/100};
}
