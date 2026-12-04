// Public archive sample only, never customer field coordinates or credentials.
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseKnmiDailyArchiveDisplayV1} from '../../../apps/server/src/services/knmi_historical_weather_display_v1.ts';
const f=process.argv[2];if(!f||statSync(f).size>8*1024*1024)throw Error('KNMI_FILE_INPUT');
const b=readFileSync(f),at=new Date().toISOString(),h=parseKnmiDailyArchiveDisplayV1(b,'sha256:'+createHash('sha256').update(b).digest('hex'),at);
console.log('KNMI_PUBLIC_DAILY_NATIVE='+JSON.stringify(h));
