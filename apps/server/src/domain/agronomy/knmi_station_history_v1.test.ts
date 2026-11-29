import test from 'node:test';
import assert from 'node:assert/strict';
import {parseKnmiStationHistoryV1} from './knmi_station_history_v1.js';
const raw='# 340: 4.34 51.45 19.2 Woensdrecht\n# STN,YYYYMMDD,TG,TN,TX,RH\n340,20200228,40,-10,100,-1\n340,20200301,50,0,110,12\n';
const b=(s:string)=>Buffer.from(s).toString('base64');
test('station history preserves leap-day gap, trace and exact source',()=>{
 const x=parseKnmiStationHistoryV1(b(raw),'340','2020-02-28','2020-03-01');
 assert.equal(x.days.length,3);assert.equal(x.days[1].TG,null);assert.equal(x.days[0].RH,-1);assert.equal(x.years[0].trace_precipitation_days,1);assert.equal(x.years[0].observed_precipitation_lower_bound_mm,1.2);assert.equal(x.years[0].missing_by_variable.RH,1);assert.equal(x.years[0].observed_air_frost_days,1);assert.equal(x.future_weather_prediction,false);
 for(const s of [raw+raw.split('\n')[2]+'\n',raw.replace('340,20200301','350,20200301'),raw.replace(',-1\n',',-2\n')])assert.throws(()=>parseKnmiStationHistoryV1(b(s),'340','2020-02-28','2020-03-01'));
});
