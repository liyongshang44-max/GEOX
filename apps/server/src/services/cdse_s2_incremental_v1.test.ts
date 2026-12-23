import {test,type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {deflateSync} from 'node:zlib';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {createCdseS2IncrementalV1} from './cdse_s2_incremental_v1.js';
import {readS2UnseededIncrementalFieldReferenceV1} from './retained_s2_field_reference_v1.js';
const start=Date.parse('2026-12-13T05:30:00.000Z'),day=86400000;
const old='S2A_MSIL2A_20261127T105321_N0513_R051_T31UET_20261127T172953.SAFE',fresh='S2B_MSIL2A_20261210T105349_N0513_R051_T31UET_20261210T125944.SAFE';
const geometry={type:'Polygon',coordinates:[[[4,51],[4.001,51],[4.001,51.001],[4,51.001],[4,51]]]};const updated_ts_ms='1795773340642';
const scope={tenant_id:'fixture',project_id:'fixture',group_id:'fixture',field_id:'fixture'},boundary={...scope,geometry,updated_ts_ms,boundary_sha256:digest({geometry,updated_ts_ms})};
function png(w:number,h:number,valid:number){const chunk=(type:string,data:Buffer)=>{const name=Buffer.from(type);let crc=0xffffffff;for(const x of Buffer.concat([name,data])){crc^=x;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}const out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length);name.copy(out,4);data.copy(out,8);out.writeUInt32BE((crc^0xffffffff)>>>0,8+data.length);return out;};const h0=Buffer.alloc(13);h0.writeUInt32BE(w);h0.writeUInt32BE(h,4);h0[8]=8;h0[9]=6;const raster=Buffer.alloc((4*w+1)*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)raster.set([40,80,20,y*w+x<valid?255:0],y*(4*w+1)+1+x*4);return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',h0),chunk('IDAT',deflateSync(raster)),chunk('IEND',Buffer.alloc(0))]);}
function fixture(dir:string){
 const calls:string[]=[];let revoked=false,lease=true,rate=false,zero=false,secretReads=0,failProcess=false;const files:string[]=[];
 const prior={scope,boundary_sha256:boundary.boundary_sha256,boundary_version:updated_ts_ms,receipt_sha256s:['a'.repeat(64)],test_only:true as const,rows:[{scene_id:old,sensing_time_utc:'2026-11-27T10:56:46.146Z',status:'SCENE_REFERENCE_AVAILABLE' as const,ndvi:0.65,valid_coverage:1,statistics_sha256:'b'.repeat(64),rgb_sha256:'c'.repeat(64)}]};
 const ports:Parameters<typeof createCdseS2IncrementalV1>[0]={objects:{async getObject(k){try{return {status:200,body:readFileSync(join(dir,k))};}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return {status:404,body:Buffer.alloc(0)};throw e;}},async putObject(x){const path=join(dir,x.key);mkdirSync(dirname(path),{recursive:true});writeFileSync(path,x.body);files.push(path);}},assertCurrent:()=>{if(revoked)throw Error('REVOKED');},assertExclusive:()=>{if(!lease)throw Error('LEASE');},loadRetained:async()=>prior,loadCredentials:async()=>{secretReads++;return {clientId:'fixture-id',clientSecret:'fixture-secret'};},fetch:async(url,init)=>{const u=String(url);calls.push(u);const json=(x:unknown,type='application/json')=>new Response(JSON.stringify(x),{headers:{'content-type':type}});if(u.endsWith('/token')){assert.equal(new URLSearchParams(String(init?.body)).get('grant_type'),'client_credentials');return json({access_token:'x'.repeat(60),token_type:'Bearer',expires_in:7200});}if(rate)return new Response('',{status:429,headers:{'retry-after':'7200'}});const body=JSON.parse(String(init?.body));if(u.endsWith('/search'))return json({type:'FeatureCollection',features:[{collection:'sentinel-2-l2a',id:old,properties:{datetime:prior.rows[0].sensing_time_utc}},{collection:'sentinel-2-l2a',id:fresh,properties:{datetime:'2026-12-10T10:56:43.753Z'}}]},'application/geo+json');if(u.endsWith('/statistics/v1')){assert.ok(body.aggregation.evalscript.includes(fresh.replace('.SAFE','')));const n=body.aggregation.width*body.aggregation.height;return json({status:'OK',geometryPixelCount:70,data:[{interval:body.aggregation.timeRange,outputs:{ndvi:{bands:{B0:{stats:{sampleCount:n,noDataCount:n-(zero?0:35),mean:zero?null:0.42}}}}}}]});}if(failProcess)return new Response('',{status:503});return new Response(png(body.output.width,body.output.height,35),{headers:{'content-type':'image/png'}});}};
 return {ports,calls,files,revoke:()=>{revoked=true;},loseLease:()=>{lease=false;},rate:()=>{rate=true;},unrate:()=>{rate=false;},zero:()=>{zero=true;},failProcess:()=>{failProcess=true;},secretReads:()=>secretReads};
}
function setup(t:TestContext){const dir=mkdtempSync(join(tmpdir(),'s2-cycle-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));let now=start;t.mock.method(Date,'now',()=>now);return {dir,advance:(ms:number)=>{now+=ms;}};}
test('old retained scene skipped, new originals persisted, fresh instance restores with no repeated processing',async t=>{const {dir,advance}=setup(t),f=fixture(dir);const first=await createCdseS2IncrementalV1(f.ports).cycle(boundary);assert.equal(first.status,'UPDATED');assert.equal(first.processed,1);assert.equal(first.last_valid?.scene_id,fresh);assert.equal(f.calls.length,4);assert.equal(new Set(f.files.filter(p=>p.includes('/raw/'))).size,3);const restored=createCdseS2IncrementalV1(f.ports);assert.equal((await restored.cycle(boundary)).status,'NOT_DUE');assert.equal(f.calls.length,4);advance(day);const next=await restored.cycle(boundary);assert.equal(next.status,'NO_NEW_SCENES');assert.equal(next.processed,0);assert.equal(f.calls.length,6);assert.equal(f.calls.filter(p=>p.endsWith('/statistics/v1')).length,1);assert.equal(f.calls.filter(p=>p.endsWith('/process/v1')).length,1);});
test('429 persists Retry-After across restart; no request or secret read while not due',async t=>{const {dir,advance}=setup(t),f=fixture(dir);f.rate();const first=await createCdseS2IncrementalV1(f.ports).cycle(boundary);assert.equal(first.status,'RATE_LIMITED');assert.equal(first.next_due_ms,start+7200000);assert.equal(first.last_valid?.scene_id,old);assert.equal(f.calls.length,2);advance(3600000);assert.equal((await createCdseS2IncrementalV1(f.ports).cycle(boundary)).status,'NOT_DUE');assert.equal(f.calls.length,2);assert.equal(f.secretReads(),1);});
test('no valid pixels persisted as unknown, latest valid retained, no Process',async t=>{const {dir}=setup(t),f=fixture(dir);f.zero();const r=await createCdseS2IncrementalV1(f.ports).cycle(boundary);assert.equal(r.processed,1);assert.equal(r.last_valid?.scene_id,old);assert.equal(f.calls.length,3);const state=JSON.parse(readFileSync(f.files.find(x=>x.endsWith('state.json'))!,'utf8'));assert.equal(state.rows[0].ndvi,null);assert.equal(state.rows[0].valid_coverage,0);assert.equal(state.rows[0].rgb_sha256,null);});
test('provider failure preserves last valid and cached token until expiry; revoked grant/lease stops all calls',async t=>{const {dir,advance}=setup(t),f=fixture(dir);f.failProcess();const service=createCdseS2IncrementalV1(f.ports);const r=await service.cycle(boundary);assert.equal(r.status,'S2_HTTP_503');assert.equal(r.last_valid?.scene_id,old);advance(3600000);await service.cycle(boundary);assert.equal(f.secretReads(),1);const n=f.calls.length;f.revoke();await assert.rejects(service.cycle(boundary),/AUTHORITY_OR_LEASE_LOST/);assert.equal(f.calls.length,n);const g=fixture(dir);g.loseLease();await assert.rejects(createCdseS2IncrementalV1(g.ports).cycle(boundary),/AUTHORITY_OR_LEASE_LOST/);assert.equal(g.calls.length,0);});
test('corrupted original blocks recovery before credential or provider calls',async t=>{const {dir}=setup(t),f=fixture(dir);await createCdseS2IncrementalV1(f.ports).cycle(boundary);writeFileSync(f.files.find(x=>x.includes('/raw/'))!,'tampered');const n=f.calls.length;await assert.rejects(createCdseS2IncrementalV1(f.ports).cycle(boundary),/RAW_MISSING_OR_CORRUPT/);assert.equal(f.calls.length,n);});

test('unseeded exact customer field: original incremental producer to existing product reader, no fabricated receipt',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'s2-unseeded-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const f=fixture(dir),b={...boundary,field_id:'independent-field-fixture'};
 const day0=new Date(Date.now()-86400000).toISOString().slice(0,10),stamp=day0.replaceAll('-','')+'T105309',id='S2B_MSIL2A_'+stamp+'_N0513_R051_T31UET_'+stamp+'.SAFE';
 const calls:string[]=[];
 const ports={...f.ports,loadRetained:async()=>null,fetch:(async(url:unknown,init?:RequestInit)=>{
  const u=String(url);calls.push(u);
  const json=(x:unknown,contentType='application/json')=>new Response(JSON.stringify(x),{headers:{'content-type':contentType}});
  if(u.endsWith('/token'))return json({access_token:'x'.repeat(60),token_type:'Bearer',expires_in:7200});
  const body=JSON.parse(String(init?.body));
  if(u.endsWith('/search')){assert.deepEqual(body.intersects,b.geometry);return json({type:'FeatureCollection',features:[{collection:'sentinel-2-l2a',id,properties:{datetime:day0+'T10:53:09Z'}}]},'application/geo+json');}
  if(u.endsWith('/statistics/v1')){const n=body.aggregation.width*body.aggregation.height;return json({status:'OK',geometryPixelCount:70,data:[{interval:body.aggregation.timeRange,outputs:{ndvi:{bands:{B0:{stats:{sampleCount:n,noDataCount:n-35,mean:0.42}}}}}}]});}
  return new Response(png(body.output.width,body.output.height,35),{headers:{'content-type':'image/png'}});
 }) as typeof fetch};
 const expires=new Date(Date.now()+3600000).toISOString(),cycle=await createCdseS2IncrementalV1(ports).cycle(b);
 assert.equal(cycle.status,'UPDATED');assert.equal(cycle.processed,1);assert.equal(calls.length,4);
 const before=f.files.length,view=await readS2UnseededIncrementalFieldReferenceV1(b,ports.objects,expires);
 assert.deepEqual(view.receipt_sha256s,[]);assert.equal(view.rows.length,1);assert.equal(view.rows[0].ndvi,0.42);assert.equal(view.rows[0].valid_coverage,0.5);assert.equal(view.rows[0].scene_id,id);assert.equal(view.sync?.incremental_count,1);assert.equal(view.action_authority,false);
 assert.equal(f.files.length,before);assert.equal(calls.length,4);
 assert.equal((await createCdseS2IncrementalV1(ports).cycle(b)).status,'NOT_DUE');assert.equal(calls.length,4);
 await assert.rejects(readS2UnseededIncrementalFieldReferenceV1({...b,field_id:'foreign'},ports.objects,expires));
 await assert.rejects(readS2UnseededIncrementalFieldReferenceV1({...b,boundary_sha256:'0'.repeat(64)},ports.objects,expires));
 await assert.rejects(readS2UnseededIncrementalFieldReferenceV1(b,ports.objects,new Date(Date.now()-1000).toISOString()));
 const stateFile=f.files.find(x=>x.endsWith('state.json'))!;const state=JSON.parse(readFileSync(stateFile,'utf8'));writeFileSync(stateFile,JSON.stringify({...state,seed_receipts:['a'.repeat(64)]}));
 await assert.rejects(readS2UnseededIncrementalFieldReferenceV1(b,ports.objects,expires));
 assert.equal(calls.length,4);
 console.log('PASS_S2_UNSEEDED_INCREMENTAL_PRODUCT_READBACK_TEST_ONLY');
});

test('explicit persisted due attempt budget survives service restart, failed request and read-only probes',async t=>{
 const {dir,advance}=setup(t),f=fixture(dir);f.failProcess();
 const attemptBudget={key:'a'.repeat(64),binding:'b'.repeat(64),max:2,authorized_at:new Date(start-1000).toISOString()};
 const ports={...f.ports,attemptBudget};
 const first=await createCdseS2IncrementalV1(ports).cycle(boundary);
 assert.equal(first.status,'S2_HTTP_503');
 const path=f.files.find(x=>x.endsWith('state.json'))!;const used=()=>JSON.parse(readFileSync(path,'utf8')).attempt_budgets[0].used;
 assert.equal(used(),1);const before=readFileSync(path),calls=f.calls.length,reads=f.secretReads();
 assert.equal((await createCdseS2IncrementalV1(ports).cycle(boundary)).status,'NOT_DUE');
 assert.deepEqual(readFileSync(path),before);assert.equal(f.calls.length,calls);assert.equal(f.secretReads(),reads);
 advance(day);
 await assert.rejects(createCdseS2IncrementalV1({...ports,attemptBudget:{...attemptBudget,binding:'c'.repeat(64)}}).cycle(boundary),/ATTEMPT_BUDGET_BINDING_CHANGED/);
 await assert.rejects(createCdseS2IncrementalV1(f.ports).cycle(boundary),/ATTEMPT_BUDGET_REQUIRED/);
 assert.equal(f.calls.length,calls);
 await createCdseS2IncrementalV1(ports).cycle(boundary);assert.equal(used(),2);advance(day);
 const after=f.calls.length;
 await assert.rejects(createCdseS2IncrementalV1(ports).cycle(boundary),/ATTEMPT_BUDGET_EXHAUSTED/);
 assert.equal(f.calls.length,after);assert.equal(used(),2);
});
test('reservation must persist and read back before provider, ambiguous legacy state cannot re-arm',async t=>{
 const {dir,advance}=setup(t),f=fixture(dir);
 const oldBudget={key:'a'.repeat(64),binding:'b'.repeat(64),max:1,authorized_at:null};
 const original=f.ports.objects;
 const badObjects={...original,putObject:async()=>{}};
 await assert.rejects(createCdseS2IncrementalV1({...f.ports,objects:badObjects,attemptBudget:oldBudget}).cycle(boundary),/STORE_READBACK/);
 assert.equal(f.calls.length,0);assert.equal(f.secretReads(),0);
 // A pre-upgrade state does not show whether this legacy approval was spent.
 await createCdseS2IncrementalV1(f.ports).cycle(boundary);advance(day);
 const previous=f.calls.length;await assert.rejects(createCdseS2IncrementalV1({...f.ports,attemptBudget:oldBudget}).cycle(boundary),/ATTEMPT_BUDGET_PRIOR_USE_UNKNOWN/);
 assert.equal(f.calls.length,previous);
 const previousChecked=Date.parse(JSON.parse(readFileSync(f.files.find(x=>x.endsWith('state.json'))!,'utf8')).last_checked_at);
 advance(Math.max(0,previousChecked+2000-Date.now()));
 const newBudget={key:'d'.repeat(64),binding:'e'.repeat(64),max:1,authorized_at:new Date(previousChecked+1000).toISOString()};
 await createCdseS2IncrementalV1({...f.ports,attemptBudget:newBudget}).cycle(boundary);
 const stateFile=f.files.find(x=>x.endsWith('state.json'))!,state=JSON.parse(readFileSync(stateFile,'utf8'));
 assert.equal(state.attempt_budgets[0].used,1);
 writeFileSync(stateFile,JSON.stringify({...state,attempt_budgets:[state.attempt_budgets[0],state.attempt_budgets[0]]}));
 const after=f.calls.length;await assert.rejects(createCdseS2IncrementalV1({...f.ports,attemptBudget:newBudget}).cycle(boundary),/ATTEMPT_BUDGET_STATE_INVALID/);
 assert.equal(f.calls.length,after);
});

test('legacy one-shot on a fresh state has one persisted attempt, reserved before credentials',async t=>{
 const {dir,advance}=setup(t),f=fixture(dir),attemptBudget={key:'1'.repeat(64),binding:'2'.repeat(64),max:1,authorized_at:null};
 const ports={...f.ports,attemptBudget,loadCredentials:async()=>{
  const file=f.files.find(x=>x.endsWith('state.json'))!;
  assert.equal(JSON.parse(readFileSync(file,'utf8')).attempt_budgets[0].used,1);
  return f.ports.loadCredentials();
 }};
 assert.equal((await createCdseS2IncrementalV1(ports).cycle(boundary)).status,'UPDATED');
 assert.equal((await createCdseS2IncrementalV1(ports).cycle(boundary)).status,'NOT_DUE');
 advance(day);const n=f.calls.length;
 await assert.rejects(createCdseS2IncrementalV1(ports).cycle(boundary),/ATTEMPT_BUDGET_EXHAUSTED/);
 assert.equal(f.calls.length,n);assert.equal(f.secretReads(),1);
});
