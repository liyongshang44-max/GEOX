// Bounded historical station conversion. Not a field observation or crop model.
import {sha256} from '../field/soil_csv_p2_v1.js';
const variables=['TG','TN','TX','RH'] as const;
type Variable=typeof variables[number];
type Day={day:string;TG:number|null;TN:number|null;TX:number|null;RH:number|null};
const fail=(c:string):never=>{throw Error(c);};
export function parseKnmiStationHistoryV1(originalBase64:string,stationId:string,start:string,end:string){
 if(typeof originalBase64!=='string'||originalBase64.length>2800000||!/^\d{3}$/.test(stationId))fail('KNMI_HISTORY_INPUT');
 const bytes=Buffer.from(originalBase64,'base64');
 if(!bytes.length||bytes.toString('base64')!==originalBase64)fail('KNMI_HISTORY_BYTES');
 const date=(s:string)=>{if(!/^\d{4}-\d\d-\d\d$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)fail('KNMI_HISTORY_DATE');return Date.parse(s);};
 const first=date(start),last=date(end),count=(last-first)/86400000+1;
 if(count<1||count>3660)fail('KNMI_HISTORY_PERIOD');
 let station:{station_id:string;longitude:number;latitude:number;altitude_m:number;name:string}|undefined;
 let header:string[]|undefined;
 const records=new Map<string,Day>();
 for(const line of new TextDecoder('utf-8',{fatal:true}).decode(bytes).split(/\r?\n/)){
  const s=line.trim();if(!s)continue;
  if(s.startsWith('#')){
   const m=/^#\s*(\d{3}):?\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(.+)$/.exec(s);
   if(m&&m[1]===stationId){if(station)fail('KNMI_HISTORY_STATION_DUPLICATE');station={station_id:m[1],longitude:Number(m[2]),latitude:Number(m[3]),altitude_m:Number(m[4]),name:m[5].trim()};}
   const parts=s.slice(1).split(',').map(v=>v.trim());
   if(parts[0]==='STN'&&parts[1]==='YYYYMMDD'){if(header||parts.length!==6||new Set(parts.slice(2)).size!==4||!variables.every(v=>parts.includes(v)))fail('KNMI_HISTORY_HEADER');header=parts;}
   continue;
  }
  const cols=s.split(',').map(v=>v.trim());
  if(!header||cols.length!==6||cols[0]!==stationId||!/^\d{8}$/.test(cols[1]))fail('KNMI_HISTORY_ROW');
  const day=cols[1].replace(/^(....)(..)(..)$/,'$1-$2-$3');const ms=date(day);
  if(ms<first||ms>last||records.has(day))fail('KNMI_HISTORY_ROW_DATE');
  const row:Day={day,TG:null,TN:null,TX:null,RH:null};
  for(const v of variables){const raw=cols[header!.indexOf(v)];if(raw==='')continue;if(!/^-?\d+$/.test(raw))fail('KNMI_HISTORY_VALUE');const n=Number(raw);if(!Number.isSafeInteger(n)||(v==='RH'?n< -1||n>10000:n< -500||n>600))fail('KNMI_HISTORY_RANGE');row[v]=n;}
  if(row.TN!==null&&row.TX!==null&&row.TN>row.TX)fail('KNMI_HISTORY_TEMPERATURE_ORDER');
  records.set(day,row);
 }
 if(!station||!header||!records.size||Math.abs(station.latitude)>90||Math.abs(station.longitude)>180)fail('KNMI_HISTORY_METADATA');
 const days:Day[]=[];
 for(let ms=first;ms<=last;ms+=86400000){const day=new Date(ms).toISOString().slice(0,10);days.push(records.get(day)??{day,TG:null,TN:null,TX:null,RH:null});}
 const years=[...new Set(days.map(d=>d.day.slice(0,4)))].map(year=>{
  const rows=days.filter(d=>d.day.startsWith(year));
  const values=(v:Variable)=>rows.flatMap(d=>d[v]===null?[]:[d[v]!]);
  const tg=values('TG'),tn=values('TN'),tx=values('TX'),rh=values('RH');
  return {year,expected_days:rows.length,missing_by_variable:Object.fromEntries(variables.map(v=>[v,rows.length-values(v).length])),mean_daily_temperature_c:tg.length?tg.reduce((a,b)=>a+b,0)/tg.length/10:null,minimum_daily_temperature_c:tn.length?Math.min(...tn)/10:null,maximum_daily_temperature_c:tx.length?Math.max(...tx)/10:null,observed_air_frost_days:tn.filter(n=>n<0).length,trace_precipitation_days:rh.filter(n=>n===-1).length,observed_precipitation_lower_bound_mm:rh.length?rh.reduce((a,b)=>a+Math.max(0,b),0)/10:null};
 });
 return {station,days,years,source_sha256:'sha256:'+sha256(bytes),period:{start,end},raw_units:{TG:'0.1 degC',TN:'0.1 degC',TX:'0.1 degC',RH:'0.1 mm; -1 denotes trace <0.05 mm'},representativeness:'STATION_TO_FIELD_TRANSFER_NOT_ESTABLISHED',future_weather_prediction:false};
}
