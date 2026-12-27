import test from 'node:test';
import assert from 'node:assert/strict';
import {customerWorkspaceProfile,customerWorkspaceDirectory,customerWorkspaceStructuralRoute,customerWorkspaceLiveRoute,customerWorkspaceWeatherSelection,customerWeatherSourceForField,hash,issuer} from './contract.mjs';
import {createManagerAuthorizerV1} from '../../../apps/server/src/auth/manager_authority_v1.ts';
import {readFarmConfirmedSowingDemandV1} from '../../../apps/server/src/domain/program/farm_confirmed_sowing_demand_v1.ts';
const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', now=Date.parse('2026-12-19T20:00:00Z');
const expires='2026-12-19T21:00:00Z', actions=['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'];
const prefix='/api/v1/manager/fields/';
const key={warehouse_id:'warehouse-test',lot_id:'seed-batch-test'};
function setup(withAdditional=false){
 const base={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',
  subject,farm_name:'Example isolated farm',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:[...actions,'WRITE_FIELD_PROGRAM'],approval_ref:'owner-a',expires_at:expires};
 const one=customerWorkspaceProfile(base,subject),a=one.field_id;
 const b='field_customer_'+hash('geox.customer.secondary.v1|'+a.slice('field_customer_'.length)).slice(0,32);
 const c='field_customer_'+'c'.repeat(32), ids=new Set(withAdditional?[a,b,c]:[a,b]);
 let policy={...base,r2_farm_scope:{farm_id:'farm-test',revision:1,status:'ACTIVE',approval_ref:'owner-farm-relation',valid_until:expires,field_ids:[a,b],
  second_access:{status:'ACTIVE',actions,approval_ref:'owner-b-read',valid_until:expires}}};
 if(withAdditional)policy={...policy,farm_name:'GEOX Independent Test Farm',
  r2_independent_farm_setup:{mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'owner-test-setup',valid_until:expires,actions:['CONFIRM_FARM_DIRECTORY']},
  r2_additional_field_reads:[{field_id:c,farm_id:'farm-test',status:'ACTIVE',approval_ref:'owner-c-read',valid_until:expires}]};
 const readPolicy=()=>policy;
 const profile=customerWorkspaceProfile(policy,subject);
 const d=customerWorkspaceDirectory(readPolicy,profile,async fid=>ids.has(fid),()=>now,withAdditional?{async relation(){return {ref:{id:"test-registry",version:"1"},value:{second_read:true,second_initial_write:false}};},async hasOtherRegisteredField(){return Array.from(ids).some(fid=>fid!==a&&fid!==b);}}:null);
 const principal={issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,membership_status:'ACTIVE',
  mapping_version:'fdw-local-mapping-v1',valid_until:'2026-12-19T20:00:45Z',credential_ref:'a'.repeat(64)};
 let stockReads=0;
 const auth=createManagerAuthorizerV1({issuer,canonicalTenantRef:profile.tenantRef,clock:()=>now,
  identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(credential){assert.equal(credential,'fixture-manager');return principal;},
   authorize(p){return p;},authorizeResource(){throw Error('no creation');},invalidate(){}},
  resolveLandGrant:d.resolveLandGrant,resolveLandInventory:d.resolveLandInventory,
  farmOperationSources:{resolveFarmScope:d.resolveFarmScope,async resolveSharedSeedStock(input){
   stockReads++;return {...principal,status:'ACTIVE',purpose:'READ_SHARED_SEED_STOCK',farm_id:input.farm_id,tenant_id:profile.scope.tenant_id,
    checked_at:new Date(now).toISOString(),source_ref:{issuer:'fixture-seed-owner',id:'registry-batch',version:'STOCK-V1'},
    farm_source_ref:input.farm_source_ref,...key,unit:'SEED',allowed_field_ids:[a,b],net_available_seeds:2500000};
  }}
 });
 return {a,b,c,auth,ids,legacy:one,getPolicy:readPolicy,update(fn){policy=fn(policy);},stockReads:()=>stockReads,
  route:(method,path)=>customerWorkspaceStructuralRoute(method,path,a,b,withAdditional,profile.additional_field_ids)&&customerWorkspaceLiveRoute(method,path,profile,readPolicy,()=>now),
  read:()=>auth.readFarmOperationSources('fixture-manager',a,key),recheck:(previous)=>auth.recheckFarmOperationSources('fixture-manager',a,previous)};
}
test('actual customer directory and two ingress filters allow A/B plan reads but no C or B writes',async()=>{
 const t=setup(), bearer='fixture-manager';
 assert.deepEqual((await t.auth.listAuthorizedFields(bearer)).fields.map(f=>f.field_id),[t.a,t.b]);
 for(const f of [t.a,t.b]){assert.equal(t.route('GET',prefix+f+'/programs'),true);assert.equal((await t.auth.authorize(bearer,f,'READ_FIELD_PROGRAM')).field_id,f);}
 assert.equal(t.route('GET',prefix+t.c+'/programs'),false);
 assert.equal(t.route('POST',prefix+t.b+'/programs'),false);
 for(const [method,tail] of [['GET','/farm-sowing'],['POST','/farm-sowing/preview'],['POST','/farm-sowing']]){
  assert(t.route(method,prefix+t.a+'/programs/plan'+tail));
  assert(!t.route(method,prefix+t.b+'/programs/plan'+tail));
 }
 assert(!t.route('DELETE',prefix+t.a+'/programs/plan/farm-sowing'));
 assert(!t.route('GET',prefix+t.a+'/programs/plan/farm-sowing?field_id='+t.b));
 assert.equal(t.route('GET',prefix+t.b+'/programs/plan?view=production-plan&fact_id=F&resource_anchor_field_id='+t.a),false);
 assert.equal(customerWorkspaceStructuralRoute('GET',prefix+t.b+'/programs',t.legacy.field_id),false);
 for(const [f,act] of [[t.c,'READ_FIELD_PROGRAM'],[t.b,'WRITE_FIELD_PROGRAM']])await assert.rejects(t.auth.authorize(bearer,f,act),/AUTHORITY_DENIED/);
 const data=await t.read();assert.equal(data.coverage,'COMPLETE');assert.equal(data.stock.net_available_seeds,2500000);assert.equal(t.stockReads(),2);
 assert.equal(data.valid_until_ms,now+15000);
});
test('source version survives the product directory, and old server-side confirmation fails after directory changes',async()=>{
 const t=setup(),v1=await t.read();assert.equal((await t.recheck(v1)).scope_ref.version,v1.scope_ref.version);
 t.update(p=>({...p,r2_farm_scope:{...p.r2_farm_scope,revision:2}}));
 const v2=await t.read();assert.notEqual(v2.scope_ref.version,v1.scope_ref.version);assert.deepEqual(v2.stock,v1.stock);
 await assert.rejects(t.recheck(v1),/AUTHORITY_DENIED/);assert.deepEqual(await t.recheck(v2),v2);
 await assert.rejects(t.recheck({...v2,valid_until_ms:now}),/AUTHORITY_DENIED/);
});
test('removing B access without changing its farm membership removes its list/grant/route and never reads stock',async()=>{
 const t=setup();t.update(p=>({...p,r2_farm_scope:{...p.r2_farm_scope,second_access:{...p.r2_farm_scope.second_access,status:'REVOKED',actions:[]}}}));
 assert.deepEqual((await t.auth.listAuthorizedFields('fixture-manager')).fields.map(f=>f.field_id),[t.a]);
 assert(!t.route('GET',prefix+t.b+'/programs'));assert(t.route('GET',prefix+t.a+'/programs'));
 await assert.rejects(t.auth.authorize('fixture-manager',t.b,'READ_FIELD_PROGRAM'),/AUTHORITY_DENIED/);
 const view=await t.read();assert.equal(view.coverage,'PARTIAL');assert.deepEqual(view.fields.map(f=>f.field_id),[t.a]);assert.equal(view.stock,null);assert.equal(t.stockReads(),0);
});
test('absent B or contradictory owner policy never implies permission or full coverage',async()=>{
 const t=setup();t.ids.delete(t.b);assert.equal((await t.read()).coverage,'PARTIAL');assert.equal(t.stockReads(),0);
 t.update(p=>({...p,r2_farm_scope:{...p.r2_farm_scope,field_ids:[t.a,t.c]}}));
 assert.equal(t.route('GET',prefix+t.b+'/programs'),false);
 await assert.rejects(t.read(),/DIRECTORY_UNAVAILABLE/);
});
const choices=t=>[{field_id:t.a,season_id:'A-2041',program_id:'A-plan'},{field_id:t.b,season_id:'B-2041',program_id:'B-plan'}];
const confirmed=(query,id,required)=>({...query,state:'EFFECTIVE',decision:'MANAGER_ADOPTED_SOWING',unit:'SEED',
 required_seeds:required,program_fact_id:id+'-plan-fact',decision_ref:{issuer:'fixture-fop-decisions',id,version:'1'}});
const sameSeason=async q=>({...q,start_date:'2041-04-01',end_date:'2041-10-31',crop:'CORN',status:'PLANNED',version:'1'});
const readDemand=(t,reader,seasonReader=sameSeason,selections=choices(t))=>readFarmConfirmedSowingDemandV1(t.auth,'fixture-manager',t.a,selections,key,reader,()=>now,seasonReader);
test('only A changes its explicit FOP confirmation; B reads the existing one without Basis rights or a write',async()=>{
 const t=setup();
 await assert.rejects(t.auth.authorize('fixture-manager',t.b,'READ_DECISION_BASIS'),/AUTHORITY_DENIED/);
 await assert.rejects(t.auth.authorize('fixture-manager',t.b,'READ_PRODUCTION_INPUTS'),/AUTHORITY_DENIED/);
 await assert.rejects(t.auth.authorize('fixture-manager',t.b,'WRITE_FIELD_PROGRAM'),/AUTHORITY_DENIED/);
 let latestA='A-original';
 const reader=async q=>q.field_id===t.a?[confirmed(q,latestA,latestA==='A-original'?1750000:1850000)]:[confirmed(q,'B-existing-confirmation',875000)];
 const before=await readDemand(t,reader);
 assert.equal(before.farm_confirmed_total_seeds,2625000);assert.equal(before.current_gap_seeds,125000);
 latestA='A-adopted';
 const after=await readDemand(t,reader);
 assert.equal(after.known_subtotal_seeds,2725000);assert.equal(after.farm_confirmed_total_seeds,2725000);
 assert.equal(after.verified_stock_seeds,2500000);assert.equal(after.current_gap_seeds,225000);
 assert.deepEqual(after.known[1],before.known[1]);
});
test('missing, draft, stale season or ambiguous B cannot become 87.5万, zero or a whole-farm gap',async()=>{
 const t=setup();
 assert.equal((await readDemand(t,undefined)).current_gap_seeds,null);
 for(const bValue of [
  ()=>[],q=>[{...confirmed(q,'draft',875000),state:'DRAFT'}],
  q=>[{...confirmed(q,'B-previous-season',875000),season_id:'B-2040'}],
  q=>[confirmed(q,'B-existing',875000),confirmed(q,'B-conflicting',900000)],
  q=>[{...confirmed(q,'B-other-seed-batch',875000),lot_id:'different-batch'}],
 ]){
  const r=await readDemand(t,async q=>q.field_id===t.a?[confirmed(q,'A-adopted',1850000)]:bValue(q));
  assert.deepEqual(r.known.map(x=>x.field_id),[t.a]);assert.equal(r.state,'PARTIAL');assert.equal(r.known_subtotal_seeds,1850000);
  assert.equal(r.farm_confirmed_total_seeds,null);assert.equal(r.current_gap_seeds,null);assert.equal(r.verified_stock_seeds,null);
 }
});
test('revoked B plan-read preserves A subtotal without requesting any B fact',async()=>{
 const t=setup();
 t.update(p=>({...p,r2_farm_scope:{...p.r2_farm_scope,second_access:{...p.r2_farm_scope.second_access,actions:['READ_FIELD_GEOMETRY']}}}));
 const requested=[];
 const v=await readDemand(t,async q=>{requested.push(q.field_id);return [confirmed(q,'A-adopted',1850000)];});
 assert.deepEqual(requested,[t.a,t.a]);assert.equal(v.known_subtotal_seeds,1850000);
 assert.equal(v.current_gap_seeds,null);assert.equal(t.stockReads(),0);
});
test('effective decision or scope changes during the read cause reevaluation',async()=>{
 const t=setup();let aReads=0;
 await assert.rejects(()=>readDemand(t,async q=>{
  if(q.field_id===t.a)return [confirmed(q,'A-change-'+(++aReads),1850000)];
  return [confirmed(q,'B-existing',875000)];
 }),/FOP_FARM_DEMAND_REEVALUATION_REQUIRED/);
 let versionBumped=false;
 await assert.rejects(()=>readDemand(t,async q=>{
  if(!versionBumped){versionBumped=true;t.update(p=>({...p,r2_farm_scope:{...p.r2_farm_scope,revision:2}}));}
  return [confirmed(q,q.field_id===t.a?'A-adopted':'B-existing',q.field_id===t.a?1850000:875000)];
 }),/FOP_FARM_DEMAND_REEVALUATION_REQUIRED/);
});
test('A-2041 with B-2040 never reports 5万; distinct matching 2041 local IDs still give 22.5万',async()=>{
 const t=setup(),calls=[];
 const reader=async q=>{calls.push(q.season_id);return [confirmed(q,q.season_id,q.field_id===t.a?1850000:q.season_id==='B-2040'?700000:875000)];};
 const seasons=async q=>q.season_id==='B-2040'?{...await sameSeason(q),start_date:'2040-04-01',end_date:'2040-10-31',status:'PLANNED'}:sameSeason(q);
 const wrong=choices(t).map(p=>p.field_id===t.b?{...p,season_id:'B-2040'}:p);
 const stale=await readDemand(t,reader,seasons,wrong);
 assert.equal(stale.state,'PARTIAL');assert.equal(stale.known_subtotal_seeds,1850000);
 assert.equal(stale.current_gap_seeds,null);assert.equal(stale.verified_stock_seeds,null);
 assert.equal(stale.season_scope_ref,null);assert(!calls.includes('B-2040'));assert.equal(t.stockReads(),0);
 const correct=await readDemand(t,reader,seasons);
 assert.equal(correct.farm_confirmed_total_seeds,2725000);assert.equal(correct.current_gap_seeds,225000);
 assert.deepEqual(correct.season_pins.map(x=>x.season_id),['A-2041','B-2041']);assert(correct.season_scope_ref);
});
test('unverified or changing calendar records cannot certify a farm total',async()=>{
 const t=setup(),reader=async q=>[confirmed(q,q.season_id,q.field_id===t.a?1850000:875000)];
 const absent=await readDemand(t,reader,async q=>q.field_id===t.b?null:sameSeason(q));assert.equal(absent.current_gap_seeds,null);
 let sequence=0;
 await assert.rejects(readDemand(t,reader,async q=>({...await sameSeason(q),version:String(++sequence)})),/FOP_FARM_DEMAND_REEVALUATION_REQUIRED/);
});

test('isolated B Basis read and boundary setup each require their exact grants, not mere plan access',()=>{
 const t=setup();
 const reference=prefix+t.b+'/programs/P/versions/F/decision-bases';
 const exact=prefix+t.b+'/decision-bases/saved-basis';
 const update=prefix+t.b;
 const route=(method,path,opts)=>{
  const p=t.getPolicy(),policy={...p,farm_name:'GEOX Independent Test Farm',field_grants:[...p.field_grants,'UPDATE_FIELD','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS'],
    r2_farm_scope:{...p.r2_farm_scope,second_access:{...p.r2_farm_scope.second_access,actions:[...actions,...opts]}},
    r2_independent_farm_setup:{mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'test-only-setup',valid_until:expires,actions:['READ_SETUP','CONFIRM_FARM_DIRECTORY']},
  };
  const x=customerWorkspaceProfile(policy,subject);
  return customerWorkspaceStructuralRoute(method,path,t.a,t.b,true)&&customerWorkspaceLiveRoute(method,path,x,()=>policy,()=>now);
 };
 assert(!t.route('GET',reference));assert(!t.route('PUT',update));
 assert(route('GET',reference,['READ_DECISION_BASIS']));
 assert(route('GET',exact,['READ_DECISION_BASIS']));
 assert(!route('GET',exact,['CAPTURE_DECISION_BASIS']));
 assert(!route('GET',exact,[]));
 assert(!route('POST',exact,['READ_DECISION_BASIS','CAPTURE_DECISION_BASIS']));

 assert(!route('GET',reference,['CAPTURE_DECISION_BASIS']));
 assert(!route('GET',reference,[]));
 assert(route('PUT',update,['UPDATE_FIELD']));
 assert(!route('PUT',update,['READ_DECISION_BASIS']));
 assert(!route('PUT',prefix+t.c,['UPDATE_FIELD']));
 assert(!route('POST',reference,['READ_DECISION_BASIS','UPDATE_FIELD']));
});

test('local customer exact per-field read reaches third field; no writes, source access or stock promotion',async()=>{
 const t=setup(true),bearer='fixture-manager',p=prefix+t.c+'/programs',v=t.getPolicy();
 assert.deepEqual((await t.auth.listAuthorizedFields(bearer)).fields.map(f=>f.field_id),[t.a,t.b,t.c]);
 for(const tail of ['/programs','/geometry','/programs/example','/programs/example?view=production-plan&fact_id=example'])assert(t.route('GET',prefix+t.c+tail));
 const third=await t.auth.authorize(bearer,t.c,'READ_FIELD_PROGRAM');
 assert.equal(third.grant_source_ref.id,'owner-c-read');
 for(const action of ['WRITE_FIELD_PROGRAM','READ_DECISION_BASIS','READ_HISTORICAL_PRODUCTION','UPDATE_FIELD'])await assert.rejects(t.auth.authorize(bearer,t.c,action),/AUTHORITY_DENIED/);
 assert(!t.route('POST',p));assert(!t.route('GET',p+'/plan?view=production-plan&fact_id=plan&resource_anchor_field_id='+t.c));
 assert(!t.route('GET',prefix+t.c+'/weather-context'));assert(!t.route('GET',prefix+t.c+'/historical-production/season'));
 assert.throws(()=>customerWorkspaceProfile({...v,r2_additional_field_reads:[{...v.r2_additional_field_reads[0],farm_id:'another-farm'}]},subject),/ADDITIONAL_FIELD_READ_INVALID/);
 assert.throws(()=>customerWorkspaceProfile({...v,r2_additional_field_reads:[{...v.r2_additional_field_reads[0],approval_ref:v.approval_ref}]},subject),/ADDITIONAL_FIELD_READ_INVALID/);
 assert.throws(()=>customerWorkspaceProfile(v,'cccccccc-cccc-cccc-cccc-cccccccccccc'),/WORKSPACE_POLICY_INVALID/);
 assert.equal((await t.read()).coverage,'PARTIAL');assert.equal(t.stockReads(),0);
 t.update(p=>({...p,revision:2,r2_additional_field_reads:p.r2_additional_field_reads.map(x=>({...x,valid_until:'2026-12-19T19:59:00Z'}))}));
 assert(!t.route('GET',p));await assert.rejects(t.auth.authorize(bearer,t.c,'READ_FIELD_PROGRAM'),/AUTHORITY_DENIED/);
 t.update(p=>({...p,revision:3,r2_additional_field_reads:p.r2_additional_field_reads.map(x=>({...x,valid_until:expires,status:'REVOKED'}))}));
 assert.deepEqual((await t.auth.listAuthorizedFields(bearer)).fields.map(f=>f.field_id),[t.a,t.b]);
 assert(!t.route('GET',p));assert(t.route('GET',prefix+t.a+'/programs'));
 const revoked=await t.read();assert.equal(revoked.coverage,'PARTIAL');assert.equal(revoked.stock,null);assert.equal(t.stockReads(),0);
 t.update(p=>{const {r2_additional_field_reads:_removed,...rest}=p;return {...rest,revision:4};});
 assert.equal((await t.read()).coverage,'PARTIAL');assert.equal(t.stockReads(),0);
 t.ids.delete(t.c);
 const onlyTwo=await t.read();assert.equal(onlyTwo.coverage,'COMPLETE');assert.equal(onlyTwo.stock.net_available_seeds,2500000);assert(t.stockReads()>0);
});

test('weather source use requires each field approval and does not inherit from primary or land grants',async()=>{
 const t=setup(true),p=t.getPolicy(),profile=customerWorkspaceProfile(p,subject);
 const source=(field_id,approval_ref)=>({field_id,approval_ref,status:'ACTIVE',provider:'OPEN_METEO_FREE_NONCOMMERCIAL',purpose:'PERSONAL_NONCOMMERCIAL_TEST_ONLY',boundary_mode:'CURRENT_SAVED_BOUNDARY',valid_until:expires});
 const anchor=source(t.a,'weather-a'),second=source(t.b,'weather-b'),third=source(t.c,'weather-c');
 const bound=fid=>({...profile.scope,field_id:fid,updated_ts_ms:'100',boundary_sha256:'a'.repeat(64)});
 const select=fid=>customerWorkspaceWeatherSelection(t.getPolicy(),subject,bound(fid),()=>now);
 const route=fid=>t.route('GET',prefix+fid+'/weather-context');
 t.update(p=>({...p,r2_field_weather_source:anchor}));
 assert.equal(select(t.b),null);assert.equal(select(t.c),null);assert(!route(t.b));assert(!route(t.c));
 t.update(p=>({...p,r2_additional_field_weather_sources:[second,third]}));
 for(const [fid,ref] of [[t.a,'weather-a'],[t.b,'weather-b'],[t.c,'weather-c']]){
  assert.equal(select(fid).approval_ref,ref);assert(route(fid));
  assert.equal((await t.auth.authorize('fixture-manager',fid,'READ_FIELD_GEOMETRY')).field_id,fid);
  assert(!t.route('POST',prefix+fid+'/weather-context'));assert(!t.route('GET',prefix+fid+'/weather-context?field_id='+t.a));
 }
 const invalid=[{...third,approval_ref:second.approval_ref},{...third,approval_ref:'owner-c-read'},{...third,field_id:'field_customer_'+'d'.repeat(32)},{...third,field_id:t.a},{...third,valid_until:'2026-12-20T00:00:00Z'}];
 for(const bad of invalid)assert.throws(()=>customerWorkspaceProfile({...t.getPolicy(),r2_additional_field_weather_sources:[second,bad]},subject),/ADDITIONAL_WEATHER_SOURCE_INVALID/);
 t.update(p=>({...p,r2_additional_field_weather_sources:[{...second,status:'REVOKED'},third]}));
 assert.equal(select(t.b),null);assert(!route(t.b));assert.equal(select(t.c).approval_ref,'weather-c');
 t.update(p=>({...p,r2_additional_field_reads:p.r2_additional_field_reads.map(x=>({...x,status:'REVOKED'}))}));
 assert.equal(select(t.c),null);assert(!route(t.c));assert.equal(select(t.a).approval_ref,'weather-a');
 assert.equal(customerWeatherSourceForField(t.getPolicy(),t.c).approval_ref,'weather-c');
});

test('same host composition caches three separately approved fields then stops only revoked field',async()=>{
 const {createLocalFieldWeatherReaders,createLocalFieldWeatherRefreshWindows}=await import('./customer-field-weather-readers.mjs');
 const {digest}=await import('../../../apps/server/src/domain/field/soil_csv_p2_v1.ts');
 const t=setup(true),profile=customerWorkspaceProfile(t.getPolicy(),subject);
 const g=(fid,ref)=>({field_id:fid,approval_ref:ref,status:'ACTIVE',provider:'OPEN_METEO_FREE_NONCOMMERCIAL',purpose:'PERSONAL_NONCOMMERCIAL_TEST_ONLY',boundary_mode:'CURRENT_SAVED_BOUNDARY',valid_until:expires});
 t.update(p=>({...p,r2_field_weather_source:g(t.a,'wx-a'),r2_additional_field_weather_sources:[g(t.b,'wx-b'),g(t.c,'wx-c')]}));
 const bindings=new Map([t.a,t.b,t.c].map((fid,i)=>{
  const x=100+i,geometry={type:'Polygon',coordinates:[[[x,30],[x+.01,30],[x+.01,30.01],[x,30.01],[x,30]]]},updated_ts_ms='100';
  return [fid,{...profile.scope,field_id:fid,geometry,updated_ts_ms,boundary_sha256:digest({geometry,updated_ts_ms})}];
 }));
 let nowMs=now,calls=0,relation=true;
 const current=b=>{const result=customerWorkspaceWeatherSelection(t.getPolicy(),subject,b,()=>nowMs);if(!result)throw Error('FIELD_WEATHER_SOURCE_NOT_CURRENT');return result;};
 const service=createLocalFieldWeatherReaders({scope:profile.scope,anchor:t.a,customer:profile,subject,readPolicy:t.getPolicy,
  readRelation:async()=>({value:{second_read:relation}}),sourceCurrent:current,readSavedBoundary:async fid=>bindings.get(fid),clock:()=>nowMs,
  loadApiKey:()=>assert.fail('test transport has no real provider key'),async fetcher(input){
   const u=new URL(input);assert.equal(u.hostname,'api.open-meteo.com');assert.equal(u.searchParams.has('apikey'),false);
   const lon=Number(u.searchParams.get('longitude')),marker=12+(++calls);
   assert(lon>100&&lon<103);
   const start=Date.parse(new Date(nowMs).toISOString().slice(0,10)+'T00:00:00Z')-24*3600_000;
   const time=Array.from({length:96},(_,i)=>new Date(start+i*3600_000).toISOString().slice(0,16));
   return new Response(JSON.stringify({utc_offset_seconds:0,hourly_units:{temperature_2m:'°C',precipitation:'mm',et0_fao_evapotranspiration:'mm'},hourly:{time,temperature_2m:time.map(()=>marker),precipitation:time.map(()=>0),et0_fao_evapotranspiration:time.map(()=>null)}}));
  }});
 const make=fid=>{const b=bindings.get(fid),s=current(b);return service.reader(b,s,digest(s));};
 const a=make(t.a),b=make(t.b),c=make(t.c);
 const values=await Promise.all([a.read(),b.read(),c.read()]);assert.equal(calls,3);
 assert.equal(new Set(values.map(v=>v.location.longitude)).size,3);
 assert.equal(new Set(values.map(v=>v.future[0].temperature_c)).size,3);
 await Promise.all([a.read(),b.read(),c.read()]);assert.equal(calls,3);
 relation=false;await assert.rejects(b.read(),/FIELD_WEATHER_SOURCE_NOT_CURRENT/);assert.equal(calls,3);
 relation=true;t.update(p=>({...p,r2_additional_field_weather_sources:p.r2_additional_field_weather_sources.map(row=>row.field_id===t.b?{...row,status:'REVOKED'}:row)}));
 await assert.rejects(b.read(),/FIELD_WEATHER_SOURCE_NOT_CURRENT/);await a.read();await c.read();assert.equal(calls,3);
 const opts={customer:profile,subject,anchor:t.a,enabled:true,readPolicy:t.getPolicy,readSavedBoundary:async fid=>bindings.get(fid),host:service,clock:()=>nowMs};
 const windows=[t.a,t.b,t.c].map((fid,i)=>({mode:'TEST_ONLY',fieldId:fid,approvalRef:['wx-a','wx-b','wx-c'][i],validUntil:expires}));
 assert.throws(()=>createLocalFieldWeatherRefreshWindows([windows[0],windows[0]],opts),/REFRESH_CONFIG_INVALID/);
 assert.throws(()=>createLocalFieldWeatherRefreshWindows([{...windows[1],fieldId:null}],opts),/REFRESH_CONFIG_INVALID/);
 const loops=createLocalFieldWeatherRefreshWindows(windows,opts);
 nowMs+=300001;
 assert.deepEqual(await Promise.all(loops.map(x=>x.tick())),['REFRESHED','STOPPED','REFRESHED']);assert.equal(calls,5);
 await Promise.all([a.read(),c.read()]);assert.equal(calls,5);
});

test('three independent satellite displays read producer originals through the same exact manager adapter',async ctx=>{
 ctx.mock.timers.enable({apis:['Date'],now:new Date(now)});
 const {createCustomerFieldS2Reader,fieldS2ReadPrefix}=await import('./customer-field-s2-reader.mjs');
 const {createCdseS2IncrementalV1}=await import('../../../apps/server/src/services/cdse_s2_incremental_v1.ts');
 const {digest}=await import('../../../apps/server/src/domain/field/soil_csv_p2_v1.ts');
 const t=setup(true),profile=customerWorkspaceProfile(t.getPolicy(),subject),day=new Date(now-86400000).toISOString().slice(0,10);
 const bindings=new Map([t.a,t.b,t.c].map((fid,i)=>{
  const x=4+i*.01,geometry={type:'Polygon',coordinates:[[[x,51],[x+.001,51],[x+.001,51.001],[x,51.001],[x,51]]]},updated_ts_ms='100';
  return [fid,{...profile.scope,field_id:fid,geometry,updated_ts_ms,boundary_sha256:digest({geometry,updated_ts_ms})}];
 }));
 const storage=new Map(),grants=[],configs=[];
 for(const [fid,b] of bindings){
  const scope={...profile.scope,field_id:fid},prefix=fieldS2ReadPrefix(scope,b.boundary_sha256),approval_ref='sat-'+fid;
  const stamp=day.replaceAll('-','')+'T105309',scene='S2B_MSIL2A_'+stamp+'_N0513_R051_T31UET_'+stamp+'.SAFE';
  const map=new Map();storage.set(fid,map);
  const producer=createCdseS2IncrementalV1({objects:{async getObject(k){assert(k.startsWith(prefix+'/'));return map.has(k)?{status:200,body:map.get(k)}:{status:404,body:Buffer.alloc(0)};},
   async putObject(x){assert(x.key.startsWith(prefix+'/'));map.set(x.key,x.body);}},assertCurrent(){},assertExclusive(){},loadRetained:async()=>null,
   loadCredentials:async()=>({clientId:'fixture-only',clientSecret:'fixture-only'}),
   async fetch(url,init){
    const u=String(url),json=(x,type='application/json')=>new Response(JSON.stringify(x),{headers:{'content-type':type}});
    if(u.endsWith('/token'))return json({access_token:'x'.repeat(60),token_type:'Bearer',expires_in:7200});
    const request=JSON.parse(String(init.body));
    if(u.endsWith('/search')){assert.deepEqual(request.intersects,b.geometry);return json({type:'FeatureCollection',features:[{id:scene,collection:'sentinel-2-l2a',properties:{datetime:day+'T10:53:09Z'}}]},'application/geo+json');}
    if(u.endsWith('/statistics/v1')){const n=request.aggregation.width*request.aggregation.height;return json({status:'OK',geometryPixelCount:70,data:[{interval:request.aggregation.timeRange,outputs:{ndvi:{bands:{B0:{stats:{sampleCount:n,noDataCount:n,mean:null}}}}}}]});}
    throw Error('NO_VALID_PIXELS must not request RGB');
   }});
  const result=await producer.cycle(b);assert.equal(result.status,'UPDATED');
  grants.push({status:'ACTIVE',field_id:fid,boundary_sha256:b.boundary_sha256,boundary_version:b.updated_ts_ms,approval_ref,valid_until:expires,provider:'CDSE_S2_UNSEEDED_INCREMENTAL'});
  configs.push({field_id:fid,test_only:true,bucket:'geox-cook-test-raw',prefix,approval_ref});
 }
 t.update(p=>({...p,r2_s2_incremental_display:grants[0],r2_additional_s2_incremental_displays:grants.slice(1)}));
 const config={incrementalRead:configs[0],additionalIncrementalReads:configs.slice(1)};
 let reads=[],relation=true;
 const port=createCustomerFieldS2Reader({customer:profile,subject,config,readPolicy:t.getPolicy,
  assertAuthority:(a,fid,action)=>t.auth.assertCurrent(a,fid,action),
  assertLandCurrent:async fid=>{if(fid===t.b&&!relation)throw Error('revoked relation');},
  readBoundary:async fid=>bindings.get(fid),
  loadReadObjects:async(fid,reader)=>({async getObject(key){
   assert(key.startsWith(reader.prefix+'/'));reads.push({fid,key});const bytes=storage.get(fid).get(key);return bytes?{status:200,body:bytes}:{status:404,body:Buffer.alloc(0)};
  }})});
 const read=async fid=>port(await t.auth.authorize('fixture-manager',fid,'READ_FIELD_GEOMETRY'));
 for(const [fid,b] of bindings){
  assert(t.route('GET',prefix+fid+'/recorded-context'));
  const result=await read(fid);assert(result);assert.equal(result.scope.field_id,fid);assert.equal(result.boundary_sha256,b.boundary_sha256);
  assert.equal(result.rows.length,1);assert.equal(result.rows[0].status,'NO_VALID_PIXELS');assert.equal(result.rows[0].ndvi,null);
  assert.equal(result.action_authority,false);
 }
 assert.equal(new Set(reads.map(r=>r.fid)).size,3);
 const before=reads.length;relation=false;assert.equal(await read(t.b),null);assert.equal(reads.length,before);
 relation=true;
 // Do not substitute A's storage configuration when B is missing a credential/prefix.
 const saved=config.additionalIncrementalReads;config.additionalIncrementalReads=[{...configs[1],prefix:configs[0].prefix},configs[2]];
 assert.equal(await read(t.b),null);assert.equal(reads.length,before);config.additionalIncrementalReads=saved;
 const malformed={...grants[1],approval_ref:grants[0].approval_ref};
 assert.throws(()=>customerWorkspaceProfile({...t.getPolicy(),r2_additional_s2_incremental_displays:[malformed]},subject),/ADDITIONAL_S2_DISPLAY_INVALID/);
 t.update(p=>({...p,r2_additional_s2_incremental_displays:[{...grants[1],status:'REVOKED'},grants[2]]}));
 assert(!t.route('GET',prefix+t.b+'/recorded-context'));assert.equal(await read(t.b),null);assert.equal(reads.length,before);
 assert(await read(t.a));assert(await read(t.c));
});

test('standalone customer operating records follow exact current plan grants without test farm setup',()=>{
 const basic={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',
   subject,farm_name:'TEST_ONLY stand-alone',revision:1,status:'ACTIVE',create_status:'ACTIVE',
   field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM'],approval_ref:'owner-standalone',expires_at:expires};
 const profile=customerWorkspaceProfile(basic,subject),field=profile.field_id;
 let policy=basic;
 const path=prefix+field+'/programs/plan/operating-records';
 const permitted=(method,url=path,at=now)=>customerWorkspaceStructuralRoute(method,url,field)&&customerWorkspaceLiveRoute(method,url,profile,()=>policy,()=>at);
 const allocation=path.replace('/operating-records','/operating-allocations');
 assert(permitted('GET'));assert(permitted('POST'));assert(permitted('POST',allocation));assert(!permitted('GET',allocation));assert(!permitted('DELETE',allocation));
 assert(!permitted('POST',allocation.replace(field,'field_customer_'+'c'.repeat(32))));assert(!permitted('POST',allocation,Date.parse(expires)));
 assert(!permitted('POST',path.replace(field,'field_customer_'+'c'.repeat(32))));
 assert(!permitted('POST',path,Date.parse(expires)));
 assert(!permitted('DELETE'));
 policy={...basic,revision:2,field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM']};
 assert(permitted('GET'));assert(!permitted('POST'));assert(!permitted('POST',allocation));
 policy={...basic,revision:3,status:'REVOKED',create_status:'REVOKED',field_grants:[]};
 assert(!permitted('GET'));assert(!permitted('POST'));assert(!permitted('POST',allocation));
});
test('standalone operating form does not revive a revoked setup-bound route',()=>{
 const t=setup(true),path=prefix+t.a+'/programs/plan/operating-records';
 const split=path.replace('/operating-records','/operating-allocations');
 assert(t.route('GET',path));assert(t.route('POST',path));assert(t.route('POST',split));assert(!t.route('POST',split.replace(t.a,t.b)));assert(!t.route('GET',split));
 t.update(p=>({...p,revision:p.revision+1,r2_independent_farm_setup:{...p.r2_independent_farm_setup,status:'REVOKED'}}));
 assert(!t.route('GET',path));assert(!t.route('POST',path));assert(!t.route('POST',split));
});

test('MET source is a separately approved current-boundary forecast for each authorized manager field',async()=>{
 const {createLocalFieldWeatherReaders}=await import('./customer-field-weather-readers.mjs');
 const {digest}=await import('../../../apps/server/src/domain/field/soil_csv_p2_v1.ts');
 const t=setup(true),profile=customerWorkspaceProfile(t.getPolicy(),subject);
 const grant=(fid,approval_ref)=>({field_id:fid,approval_ref,status:'ACTIVE',provider:'MET_NORWAY_LOCATION_FORECAST',boundary_mode:'CURRENT_SAVED_BOUNDARY',valid_until:expires});
 const geometry={type:'Polygon',coordinates:[[[100,30],[100.01,30],[100.01,30.01],[100,30.01],[100,30]]]},updated_ts_ms='100';
 const binding=fid=>({...profile.scope,field_id:fid,geometry,updated_ts_ms,boundary_sha256:digest({geometry,updated_ts_ms})});
 const selected=fid=>customerWorkspaceWeatherSelection(t.getPolicy(),subject,binding(fid),()=>now);
 assert.equal(selected(t.a),null);
 t.update(p=>({...p,r2_field_weather_source:grant(t.a,'met-a')}));
 assert.equal(selected(t.a).provider,'MET_NORWAY_LOCATION_FORECAST');assert.equal(selected(t.b),null);
 assert.throws(()=>customerWorkspaceProfile({...t.getPolicy(),r2_field_weather_source:{...grant(t.a,'met-a'),purpose:'PERSONAL_NONCOMMERCIAL_TEST_ONLY'}},subject),/WEATHER_SOURCE_INVALID/);
 t.update(p=>({...p,r2_additional_field_weather_sources:[grant(t.b,'met-b')]}));
 assert(selected(t.b));assert.equal(selected(t.c),null);
 let calls=0,consent=false,contact='fixture@example.invalid';
 const host=createLocalFieldWeatherReaders({scope:profile.scope,anchor:t.a,customer:profile,subject,readPolicy:t.getPolicy,readRelation:async()=>({value:{second_read:true}}),
  sourceCurrent:b=>{const s=customerWorkspaceWeatherSelection(t.getPolicy(),subject,b,()=>now);if(!s)throw Error('FIELD_WEATHER_SOURCE_NOT_CURRENT');return s;},readSavedBoundary:async fid=>binding(fid),
  loadApiKey:()=>assert.fail('MET must not use Open-Meteo key'),loadMetContact:()=>{if(!consent)throw Error('FIELD_WEATHER_MET_TERMS_REQUIRED');return contact;},clock:()=>now,
  fetcher:async(input,opts)=>{calls++;const u=new URL(input);assert.equal(u.hostname,'api.met.no');assert.equal(new Headers(opts.headers).get('user-agent'),'GEOX/1.0 fixture@example.invalid');
   const qs=[Number(u.searchParams.get('lon')),Number(u.searchParams.get('lat')),0],h=Math.floor(now/3600000)*3600000;
   return new Response(JSON.stringify({type:'Feature',geometry:{type:'Point',coordinates:qs},properties:{meta:{updated_at:new Date(h).toISOString(),units:{air_temperature:'celsius',precipitation_amount:'mm'}},timeseries:Array.from({length:27},(_,i)=>({time:new Date(h+i*3600000).toISOString(),data:{instant:{details:{air_temperature:10}},next_1_hours:{details:{precipitation_amount:0}}}}))}}),{headers:{expires:new Date(now+3600000).toUTCString()}});
  }});
 const reader=fid=>{const b=binding(fid),s=selected(fid);return host.reader(b,s,digest(s));};
 const a=reader(t.a),b=reader(t.b);
 await assert.rejects(a.read(),/MET_TERMS_REQUIRED/);assert.equal(calls,0);
 consent=true;const x=await a.read();assert.equal(x.source,'MET_NORWAY_LOCATION_FORECAST_GRID');assert.deepEqual(x.past,[]);assert.equal(calls,1);
 // An unread independent grant cannot borrow the shared rounded cache.
 assert.equal(await b.readRetained(),null);assert.deepEqual(await a.readRetained(),x);
 consent=false;await assert.rejects(a.readRetained(),/MET_TERMS_REQUIRED/);assert.equal(calls,1);consent=true;
 contact='new-fixture@example.invalid';assert.equal(await a.readRetained(),null);assert.equal(calls,1);contact='fixture@example.invalid';
 await b.read();assert.equal(calls,1); // same rounded public query, independently authorized source, one shared transport
 assert(await b.readRetained());assert.equal(calls,1);
 t.update(p=>({...p,r2_additional_field_weather_sources:[{...grant(t.b,'met-b'),status:'REVOKED'}]}));
 await assert.rejects(b.read(),/FIELD_WEATHER_SOURCE_NOT_CURRENT/);await assert.rejects(b.readRetained(),/FIELD_WEATHER_SOURCE_NOT_CURRENT/);await a.read();assert.equal(calls,1);
});

test('explicit MET continuous source grant survives a long authorized window without converting one-time grants',async()=>{
 const {createLocalFieldWeatherReaders,createLocalFieldWeatherRefreshWindows}=await import('./customer-field-weather-readers.mjs');
 const {digest}=await import('../../../apps/server/src/domain/field/soil_csv_p2_v1.ts');
 const {createMetRequestCadenceFileV1,createMetLocalRetentionFileV1}=await import('../../../apps/server/src/services/met_weather_forecast_v1.ts');
 const {mkdtempSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const t=setup(true),H=3600000,long=new Date(now+24*H).toISOString(),source={field_id:t.a,approval_ref:'met-continuous-test-only',status:'ACTIVE',provider:'MET_NORWAY_LOCATION_FORECAST',boundary_mode:'CURRENT_SAVED_BOUNDARY',valid_until:long};
 t.update(p=>({...p,expires_at:long,r2_field_weather_source:source}));
 const profile=customerWorkspaceProfile(t.getPolicy(),subject),geometry={type:'Polygon',coordinates:[[[4,51],[4.01,51],[4.01,51.01],[4,51.01],[4,51]]]},updated_ts_ms='100';
 const bound={...profile.scope,field_id:t.a,geometry,updated_ts_ms,boundary_sha256:digest({geometry,updated_ts_ms})};
 let currentTime=now,calls=0;const clock=()=>currentTime;
 const dir=mkdtempSync(join(tmpdir(),'geox-met-continuous-'));
 try{
  const sourceCurrent=b=>{const s=customerWorkspaceWeatherSelection(t.getPolicy(),subject,b,clock);if(!s)throw Error('FIELD_WEATHER_SOURCE_NOT_CURRENT');return s;};
  const host=()=>createLocalFieldWeatherReaders({scope:profile.scope,anchor:t.a,customer:profile,subject,readPolicy:t.getPolicy,readSavedBoundary:async()=>bound,sourceCurrent,clock,
   loadMetContact:()=> 'isolated-test@example.invalid',loadApiKey:()=>assert.fail('no real provider credential'),metCadence:createMetRequestCadenceFileV1(join(dir,'cadence.json')),metLocalRetention:createMetLocalRetentionFileV1(join(dir,'retained.json')),
   fetcher:async(input)=>{const u=new URL(input),h=Math.floor(currentTime/H)*H;assert.equal(u.hostname,'api.met.no');calls++;
    return new Response(JSON.stringify({type:'Feature',geometry:{type:'Point',coordinates:[Number(u.searchParams.get('lon')),Number(u.searchParams.get('lat')),0]},properties:{meta:{updated_at:new Date(h).toISOString(),units:{air_temperature:'celsius',precipitation_amount:'mm'}},timeseries:Array.from({length:27},(_,i)=>({time:new Date(h+(i+1)*H).toISOString(),data:{instant:{details:{air_temperature:10+calls}},next_1_hours:{details:{precipitation_amount:0}}}}))}}),{headers:{Expires:new Date(currentTime+6*H).toUTCString()}});
   }});
  const window={mode:'CONTINUOUS_MET_TEST_ONLY',fieldId:t.a,approvalRef:source.approval_ref,validUntil:long};
  const make=service=>createLocalFieldWeatherRefreshWindows(window,{customer:profile,subject,anchor:t.a,enabled:true,readPolicy:t.getPolicy,readSavedBoundary:async()=>bound,host:service,clock})[0];
  assert.equal(await make(host()).tick(),'STOPPED');assert.equal(calls,0); // ordinary one-time grant never becomes continuous
  assert.throws(()=>createLocalFieldWeatherRefreshWindows({...window,mode:'TEST_ONLY'},{customer:profile,subject,anchor:t.a,enabled:true,readPolicy:t.getPolicy,readSavedBoundary:async()=>bound,host:host(),clock}),/REFRESH_WINDOW_INVALID/);
  t.update(p=>({...p,r2_field_weather_source:{...source,refresh_mode:'CONTINUOUS_MET_TEST_ONLY'}}));
  const firstHost=host(),first=make(firstHost);assert.equal(await first.tick(),'REFRESHED');assert.equal(calls,1);
  currentTime+=5*60000;assert.equal(await first.tick(),'REFRESHED');assert.equal(calls,1);
  const restarted=host(),second=make(restarted);assert.equal(await second.tick(),'REFRESHED');assert.equal(calls,1);
  currentTime=now+7*H;assert.equal(await second.tick(),'REFRESHED');assert.equal(calls,2);
  const expected=sourceCurrent(bound),value=await restarted.reader(bound,expected,digest(expected)).read();assert.equal(value.future[0].temperature_c,12);assert.equal(calls,2);
  t.update(p=>({...p,r2_field_weather_source:{...p.r2_field_weather_source,status:'REVOKED'}}));currentTime+=5*60000;
  assert.equal(await second.tick(),'STOPPED');assert.equal(calls,2);
  await assert.rejects(restarted.reader(bound,expected,digest(expected)).read(),/FIELD_WEATHER_SOURCE_NOT_CURRENT/);assert.equal(calls,2);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

// The same native plan can read current independently granted weather without
// a browser or provider call; public model grid stays a reference, not forcing.
// All external transport is synthetic and injected under existing TEST_ONLY policy.
test('no-device retained weather trace follows automatic saved-boundary refresh and fails closed without acquisition',async()=>{
 const {createLocalFieldWeatherReaders,createLocalFieldWeatherRefreshWindows}=await import('./customer-field-weather-readers.mjs');
 const {digest}=await import('../../../apps/server/src/domain/field/soil_csv_p2_v1.ts');
 const t=setup(true),profile=customerWorkspaceProfile(t.getPolicy(),subject);
 const source={field_id:t.a,approval_ref:'weather-no-device-a',status:'ACTIVE',provider:'OPEN_METEO_FREE_NONCOMMERCIAL',purpose:'PERSONAL_NONCOMMERCIAL_TEST_ONLY',boundary_mode:'CURRENT_SAVED_BOUNDARY',valid_until:expires};
 t.update(p=>({...p,r2_field_weather_source:source}));
 const field=t.a,geometry=x=>({type:'Polygon',coordinates:[[[x,30],[x+.01,30],[x+.01,30.01],[x,30.01],[x,30]]]}),bind=(x,version)=>{
  const g=geometry(x);return {...profile.scope,field_id:field,geometry:g,updated_ts_ms:version,boundary_sha256:digest({geometry:g,updated_ts_ms:version})};
 };
 let b=null,nowMs=now,calls=0,fail=false,geometryCurrent=true,basisCurrent=true;
 const sourceCurrent=b=>{const picked=customerWorkspaceWeatherSelection(t.getPolicy(),subject,b,()=>nowMs);if(!picked)throw Error('FIELD_WEATHER_SOURCE_NOT_CURRENT');return picked;};
 const saved=async fid=>fid===field?b:null;
 const host=createLocalFieldWeatherReaders({scope:profile.scope,anchor:field,customer:profile,subject,readPolicy:t.getPolicy,readRelation:async()=>({value:{second_read:true}}),
  sourceCurrent,readSavedBoundary:saved,clock:()=>nowMs,loadApiKey:()=>assert.fail('no provider credential'),async fetcher(input){
   const u=new URL(input);assert.equal(u.hostname,'api.open-meteo.com');assert.equal(u.searchParams.has('apikey'),false);assert(Number(u.searchParams.get('longitude'))>99);
   const marker=12+(++calls);if(fail)return new Response(null,{status:503});
   const start=Date.parse(new Date(nowMs).toISOString().slice(0,10)+'T00:00:00Z')-24*3600_000;
   const time=Array.from({length:96},(_,i)=>new Date(start+i*3600_000).toISOString().slice(0,16));
   return new Response(JSON.stringify({utc_offset_seconds:0,hourly_units:{temperature_2m:'°C',precipitation:'mm',et0_fao_evapotranspiration:'mm'},hourly:{time,temperature_2m:time.map(()=>marker),precipitation:time.map(()=>0),et0_fao_evapotranspiration:time.map(()=>null)}}));
  }});
 const plan={fact_id:'same-plan-fact',source:'manager/field-program/v1',payload:{...profile.scope,field_id:field,program_id:'same-program',season_id:'this-season',crop_code:'CORN',status:'ACTIVE'}};
 const basisAuthority=()=>({...profile.scope,field_id:field,action:'READ_DECISION_BASIS',actor_id:'fdw_'+subject,mapping_version:'fdw-local-mapping-v1',credential_ref:'isolated-service',valid_until_ms:nowMs+60_000});
 const trace=host.createRetainedWeatherTrace({
  assertBasisCurrent:(a,p)=>{assert(basisCurrent);assert.equal(a.action,'READ_DECISION_BASIS');assert.equal(p.fact_id,plan.fact_id);},
  authorizeGeometry:a=>geometryCurrent?{...a,action:'READ_FIELD_GEOMETRY'}:null,
  assertGeometryCurrent:(a,fid,action)=>{assert(geometryCurrent);assert.equal(fid,field);assert.equal(a.action,action);},
  readSeasonPeriod:async(a,p)=>({season_id:'this-season',crop:'CORN',start_date:'2026-12-01',end_date:'2026-12-31'})
 });
 const read=()=>trace(basisAuthority(),plan);
 const [loop]=createLocalFieldWeatherRefreshWindows({mode:'TEST_ONLY',approvalRef:source.approval_ref,validUntil:expires},
  {customer:profile,subject,anchor:field,enabled:true,readPolicy:t.getPolicy,readSavedBoundary:saved,host,clock:()=>nowMs});
 assert.equal(await loop.tick(),'WAIT_FOR_SAVED_BOUNDARY');assert.equal(calls,0);assert.equal(await read(),null);
 // Saved manager-drawn boundary, no manual coordinate/protocol configuration.
 b=bind(100,'100');assert.equal(await read(),null);assert.equal(calls,0);
 nowMs+=300000;assert.equal(await loop.tick(),'REFRESHED');assert.equal(calls,1);
 const first=await read();assert(first);assert.equal(first.boundary_sha256,b.boundary_sha256);assert.equal(first.boundary_version,'100');
 assert.equal(first.program_fact_id,plan.fact_id);assert.equal(first.season_id,plan.payload.season_id);assert.equal(first.season_overlap,'OVERLAP');
 assert.equal(first.semantics,'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS');assert.equal(first.action_authority,false);
 assert.equal(first.source_valid_until,expires);assert.equal(calls,1);assert.deepEqual(await read(),first);
 assert.equal(await trace(basisAuthority(),{...plan,payload:{...plan.payload,field_id:t.b}}),null);
 assert.equal(await trace(basisAuthority(),{...plan,payload:{...plan.payload,season_id:'other-season'}}),null);
 geometryCurrent=false;assert.equal(await read(),null);geometryCurrent=true;basisCurrent=false;assert.equal(await read(),null);basisCurrent=true;
 // Boundary change invalidates the old reading immediately; next cadence
 // refreshes only the newly saved version, keeping original plan/season.
 b=bind(102,'101');assert.equal(await read(),null);assert.equal(calls,1);
 nowMs+=300000;assert.equal(await loop.tick(),'REFRESHED');assert.equal(calls,2);
 const changed=await read();assert(changed);assert.equal(changed.boundary_version,'101');assert.equal(changed.program_fact_id,first.program_fact_id);
 assert.notEqual(changed.result_sha256,first.result_sha256);assert.notEqual(changed.source_selection_sha256,first.source_selection_sha256);
 // Transport failure never yields old cache, and read() never retries source.
 nowMs+=300000;fail=true;assert.equal(await loop.tick(),'UNAVAILABLE');assert.equal(calls,3);
 assert.equal(await read(),null);assert.equal(await read(),null);assert.equal(calls,3);
 fail=false;nowMs+=300000;assert.equal(await loop.tick(),'REFRESHED');assert(await read());assert.equal(calls,4);
 t.update(p=>({...p,r2_field_weather_source:{...source,status:'REVOKED'}}));assert.equal(await read(),null);
 assert.equal(calls,4);nowMs+=300000;assert.equal(await loop.tick(),'STOPPED');assert.equal(calls,4);
});
