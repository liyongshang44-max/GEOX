import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {registerManagerDecisionWorkbenchV1} from '../src/routes/manager_decision_workbench_v1.ts';
import {additionalFieldNextSeasonReadyV1} from '../src/domain/program/manager_field_program_v1.ts';
import {ManagerAuthorityErrorV1} from '../src/auth/manager_authority_v1.ts';
import {farmOperatingSubtotal} from '../../web/src/features/manager/ManagerOperatingRecordsV1.tsx';
const modulePath=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('manager records cost and consumption during an open season, reloads, and cannot write after close or revoke',{skip:!modulePath},async t=>{
 const {PGlite}=await import(pathToFileURL(modulePath).href),db=new PGlite(),app=Fastify();
 t.after(async()=>{await app.close();await db.close();});
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={connect:async()=>({query,release(){}})};
 const field='test-annual-A',scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:field};
 await db.exec(`
 CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,geojson_json jsonb,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint);
 CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint);
 INSERT INTO field_index_v1 VALUES('t','p','g','test-annual-A','{"type":"Polygon","coordinates":[[[1,1],[1.1,1],[1.1,1.1],[1,1.1],[1,1]]]}');
 INSERT INTO field_polygon_v1 SELECT tenant_id,field_id,geojson_json,1 FROM field_index_v1;
 INSERT INTO field_season_index_v1 VALUES('t','test-annual-A','s1','TEST_ONLY','CORN',CURRENT_DATE-7,CURRENT_DATE+7,'ACTIVE',1,1);`);
 let revoked=false,historyAllowed=true,restrict=false;
 const authority={async authorize(_token,f,action){if(revoked||f!==field||restrict&&!['READ_FIELD_PROGRAM','READ_HISTORICAL_PRODUCTION','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','CAPTURE_DECISION_BASIS','READ_FIELD_GEOMETRY'].includes(action))throw new ManagerAuthorityErrorV1(403,'DENIED');return {...scope,actor_id:'manager',action,grant_source_ref:{id:'lease',issuer:'fixture',version:'1'}};},
 assertCurrent(a,f,action){if(revoked||f!==field||a.action!==action)throw new ManagerAuthorityErrorV1(403,'DENIED');}};
 registerManagerDecisionWorkbenchV1(app,pool,authority,{select:()=>null,historicalProductionAllowed:()=>historyAllowed},undefined,undefined,undefined,field);
 const base='/api/v1/manager/fields/'+field;
 const req=async(method,url,payload,status=200)=>{
  const r=await app.inject({method,url,headers:{authorization:'Bearer TEST_ONLY'},...(payload?{payload}:{})});
  assert.equal(r.statusCode,status,r.body);return r.json();
 };
 const plan=(await req('POST',base+'/programs',{request_id:'p1',season_id:'s1',crop_code:'CORN',name:'TEST_ONLY',
 goal_profile:{yield_priority:'high',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},targets:{yield_kg_per_ha:null,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null})).item;
 assert.equal((await req('GET',base+'/programs')).item.program_write_available,true);assert.equal((await req('GET',base+'/programs')).item.basis_capture_available,true);
 const beforeRightsCheck=(await query('SELECT count(*)::int n FROM facts')).rows[0].n;
 restrict=true;assert.equal((await req('GET',base+'/programs')).item.program_write_available,false);assert.equal((await req('GET',base+'/programs')).item.basis_capture_available,true);
 assert.equal((await query('SELECT count(*)::int n FROM facts')).rows[0].n,beforeRightsCheck);restrict=false;
 const path=base+'/programs/'+plan.payload.program_id+'/operating-records',day=new Date(Date.now()-86400000).toISOString().slice(0,10);
 const line={source_ref:'test-invoice',line_ref:'one',item:'fertilizer',occurred_on:day};
 const rec={program_id:plan.payload.program_id,program_fact_id:plan.fact_id,lines:[{...line,kind:'CONSUMPTION',quantity:500,unit:'kg'},{...line,kind:'COST',amount_minor:12025,currency:'CNY'}]};
 const payload={request_id:'v1',expected_fact_id:null,records:rec};
 const a=await req('POST',path,payload);
 assert.equal((await req('POST',path,payload)).item.idempotent_replay,true);
 assert.equal((await req('POST',path,{...payload,request_id:'stale'},409)).error,'OPERATING_REVISION_CONFLICT');
 await req('POST',path,{...payload,request_id:'wrong',records:{...rec,program_id:'different'}},400);
 const get=async()=>(await req('GET',path)).item;
 const v=await get();assert.equal(v.current.fact_id,a.item.fact_id);
 assert.equal(v.years[0].consumption[0].quantity,500);assert.equal(v.years[0].totals[0].recorded_cost_minor,12025);
 assert.equal(v.years[0].totals[0].recorded_sales_minor,null);
 // The existing authenticated next-season write gate reads the real season
 // index. An independently retained TEST_ONLY operating voucher is not a
 // production close or a write grant. A date-ended ACTIVE season stays ACTIVE.
 const modelVoucher=['model-only-voucher','test-only/independent-season-operating-voucher/v1',JSON.stringify({type:'modeled_season_operating_voucher_v1',payload:{scope:{...scope,season_id:'s1',program_id:plan.payload.program_id,program_fact_id:plan.fact_id},records:{program_id:plan.payload.program_id,program_fact_id:plan.fact_id,lines:[{kind:'SALE',source_ref:'model-buyer-only',line_ref:'1',item:'grain',occurred_on:day,quantity:133,unit:'kg',amount_minor:13300,currency:'CNY'}]},test_only:true,physical_execution:false,action_authority:false}})];
 await query("INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)",modelVoucher);
 await db.exec("UPDATE field_season_index_v1 SET end_date=CURRENT_DATE-1");
 const countBeforeNextGuard=(await query('SELECT count(*)::int n FROM facts')).rows[0].n;
 const gateAuth={...scope,actor_id:'manager',action:'CREATE_PLANNED_SEASON'};
 assert.equal(await additionalFieldNextSeasonReadyV1({query},gateAuth,'s1'),null);
 assert.equal((await query("SELECT status FROM field_season_index_v1 WHERE season_id='s1'")).rows[0].status,'ACTIVE');
 assert.equal((await query('SELECT count(*)::int n FROM facts')).rows[0].n,countBeforeNextGuard);
 // This fixture explicitly closes the real season, unlike a model terminal.
 await db.exec("UPDATE field_season_index_v1 SET status='CLOSED'");
 assert.equal(await additionalFieldNextSeasonReadyV1({query},gateAuth,'s1'),day);
 await req('POST',path,{...payload,request_id:'closed',expected_fact_id:v.current.fact_id},409);
 assert.equal((await get()).current.fact_id,v.current.fact_id);
 // Same ordinary manager's next-season plan can reuse the prior season's
 // exact operating record even when no separate harvest record exists.
 await db.exec("INSERT INTO field_season_index_v1 VALUES('t','test-annual-A','s2','NEXT_TEST','CORN',CURRENT_DATE+1,CURRENT_DATE+120,'PLANNED',1,2)");
 const next=(await req('POST',base+'/programs',{request_id:'next1',season_id:'s2',crop_code:'CORN',name:'TEST_ONLY next',
 goal_profile:{yield_priority:'high',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},targets:{yield_kg_per_ha:null,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null})).item;
 restrict=true;
 const nextPath=base+'/programs/'+next.payload.program_id+'?view=production-plan&fact_id='+next.fact_id+'&history_season_id=s1';
 // Independent model-only voucher facts cannot become prior actual records
 // or a next-season science input, even while a real declared cost remains.
 // Existing actual history also rejects the same prior season when it is
 // ACTIVE, even for a read of an otherwise valid next draft. Fixture-only
 // status change to verify denial; no production close is performed on read.
 await db.exec("UPDATE field_season_index_v1 SET status='ACTIVE' WHERE season_id='s1'");
 assert.equal((await req('GET',nextPath,undefined,409)).error,'PRODUCTION_PLAN_HISTORY_NOT_PRIOR');
 await db.exec("UPDATE field_season_index_v1 SET status='CLOSED' WHERE season_id='s1'");
 const before=(await query("SELECT count(*)::int AS n FROM facts")).rows[0].n;
 const projection=(await req('GET',nextPath)).item.production_plan;
 assert.equal(projection.sources.history_status,'NO_RECORD');assert.equal(projection.sources.historical,null);
 assert.equal(projection.sources.history_operating_reference_only,true);
 assert.equal(projection.sources.current_science_preview.status,'CURRENT_REFERENCE_PREVIEW');
 assert.deepEqual(projection.sources.current_science_preview.selection.historical,[]);
 assert.equal(projection.sources.current_science_preview.action_authority,false);
 const reference=projection.sources.prior_operating_reference;
 assert.equal(reference.season_id,'s1');assert.equal(reference.status,'RECORDED_LINES_ONLY');
 assert.equal(reference.sources[0].fact_id,v.current.fact_id);
 assert.equal(reference.years[0].totals[0].recorded_cost_minor,12025);
 assert.equal(reference.years[0].totals[0].recorded_sales_minor,null);
 assert.equal((await query("SELECT count(*)::int AS n FROM facts")).rows[0].n,before);
 const captured=(await req('POST',base+'/decision-bases',{program_id:next.payload.program_id,program_fact_id:next.fact_id,request_id:'next-basis',production_evidence:{seasonal_fact_id:null,historical:[]}})).item;
 assert.deepEqual(captured.basis.manager_production_evidence.selection.historical,[]);
 const reopened=(await req('GET',base+'/decision-bases/'+captured.fact_id)).item;
 assert.deepEqual(reopened.basis.manager_production_evidence.selection.historical,[]);
 assert.equal(reopened.basis.manager_production_science.result.action_authority,false);
 // A corrupt prior operating receipt must be withheld without blocking the
 // unrelated new production plan; nothing is repaired or invented on read.
 const saved=(await query("SELECT record_json FROM facts WHERE fact_id=$1",[v.current.fact_id])).rows[0].record_json;
 await query("UPDATE facts SET record_json=jsonb_set(record_json,'{payload,intent_sha256}',to_jsonb('bad'::text)) WHERE fact_id=$1",[v.current.fact_id]);
 const corrupt=(await req('GET',nextPath)).item.production_plan.sources.prior_operating_reference;
 assert.equal(corrupt.status,'SOURCE_UNAVAILABLE');assert.deepEqual(corrupt.years,[]);
 await query("UPDATE facts SET record_json=$2::jsonb WHERE fact_id=$1",[v.current.fact_id,JSON.stringify(saved)]);
 historyAllowed=false;const denied=(await req('GET',nextPath)).item.production_plan;
 assert.equal(denied.sources.history_status,'NOT_AUTHORIZED');assert.equal(denied.sources.prior_operating_reference,null);assert.equal(denied.sources.history_operating_reference_only,false);assert.equal(denied.sources.current_science_preview.status,'HISTORY_REVIEW_REQUIRED');
 revoked=true;await req('GET',path,undefined,403);
});
test('farm annual voucher subtotal: overlaps at closure are not double counted, missing is not zero, separate currencies and years',()=>{
 const row=(year,costs=[],sales=[])=>({year,costs,sales});
 const cost={kind:'COST',currency:'CNY',amount_minor:150,source_ref:'src',line_ref:'1',item:'Cost',occurred_on:'2041-02-02'};
 const sale={kind:'SALE',currency:'CNY',amount_minor:500,source_ref:'src',line_ref:'2',item:'Sale',quantity:1,unit:'kg',occurred_on:'2041-03-03'};
 const result=farmOperatingSubtotal('2041',[[row('2041',[cost]),row('2041',[cost],[sale])],[row('2041',[{...cost,currency:'USD',amount_minor:0}])],[row('2042',[],[{...sale,occurred_on:'2042-01-01'}])]]);
 assert.deepEqual(result,{conflicted:0,suspectedDuplicates:[],totals:[{currency:'CNY',recorded_cost_minor:150,recorded_sales_minor:500,recorded_difference_minor:350},{currency:'USD',recorded_cost_minor:0,recorded_sales_minor:null,recorded_difference_minor:null}]});
 assert.deepEqual(farmOperatingSubtotal('2041',[[row('2041',[cost]),row('2041',[{...cost,amount_minor:300}])]]),{conflicted:1,suspectedDuplicates:[],totals:[]});
});

test('farm annual cross-field exact duplicate money lines are unverified, not double counted or silently deduplicated',()=>{
 const row=(year,costs=[],sales=[])=>({year,costs,sales});
 const cost={kind:'COST',currency:'CNY',amount_minor:120000,source_ref:'TEST_ONLY shipping voucher',line_ref:'1',item:'Shipping',occurred_on:'2041-02-02'};
 const other={...cost,source_ref:'TEST_ONLY another voucher',amount_minor:2000};
 const sale={kind:'SALE',currency:'CNY',amount_minor:400000,source_ref:'TEST_ONLY sale voucher',line_ref:'1',item:'Corn',quantity:1000,unit:'kg',occurred_on:'2041-05-01'};
 const groups=[[row('2041',[cost,other],[sale]),row('2041',[cost])],[row('2041',[cost],[sale])]];
 const snapshot=structuredClone(groups);
 const result=farmOperatingSubtotal('2041',groups);
 assert.equal(result.conflicted,0);
 assert.deepEqual(result.suspectedDuplicates,[{line:cost,groupIndexes:[0,1]},{line:sale,groupIndexes:[0,1]}]);
 assert.deepEqual(result.totals,[{currency:'CNY',recorded_cost_minor:2000,recorded_sales_minor:null,recorded_difference_minor:null}]);
 // Same fields/amounts reopened and re-read do not alter source records.
 assert.deepEqual(farmOperatingSubtotal('2041',groups),result);
 assert.deepEqual(groups,snapshot);
 assert.deepEqual(farmOperatingSubtotal('2041',[groups[0]]),{conflicted:0,suspectedDuplicates:[],totals:[
  {currency:'CNY',recorded_cost_minor:122000,recorded_sales_minor:400000,recorded_difference_minor:278000}
 ]});
 const repeatOnly=farmOperatingSubtotal('2041',[[row('2041',[cost])],[row('2041',[cost])]]);
 assert.deepEqual(repeatOnly.totals,[]);
 assert.equal(repeatOnly.suspectedDuplicates.length,1);
 // Different declared allocations remain registered amounts, not proof of a
 // verified total. Same reference used on a different documented date is
 // not automatically a duplicate.
 const split=farmOperatingSubtotal('2041',[[row('2041',[{...cost,amount_minor:73080}])],[row('2041',[{...cost,amount_minor:46920}])]]);
 assert.deepEqual(split,{conflicted:0,suspectedDuplicates:[],totals:[{currency:'CNY',recorded_cost_minor:120000,recorded_sales_minor:null,recorded_difference_minor:null}]});
 for(const distinct of [{...cost,source_ref:'different issuer same invoice number'},{...cost,occurred_on:'2041-03-02'},{...cost,item:'Other product'}]){
  const out=farmOperatingSubtotal('2041',[[row('2041',[cost])],[row('2041',[distinct])]]);
  assert.equal(out.suspectedDuplicates.length,0);
  assert.equal(out.totals[0].recorded_cost_minor,240000);
 }
 // Cross-season groups in the same field have the same accident risk; no
 // need to treat local field or season IDs as a source document identifier.
 const crossSeason=farmOperatingSubtotal('2041',[[row('2041',[cost])],[row('2041',[cost])],[row('2042',[{...cost,occurred_on:'2042-02-02'}])]]);
 assert.equal(crossSeason.suspectedDuplicates.length,1);
 assert.deepEqual(crossSeason.suspectedDuplicates[0].groupIndexes,[0,1]);
 // Equal allocations without explicit proof cannot distinguish themselves
 // from exact duplicate entries; preserve them as a review candidate.
 const equalAllocation={...cost,amount_minor:60000};
 assert.equal(farmOperatingSubtotal('2041',[[row('2041',[equalAllocation])],[row('2041',[equalAllocation])]]).suspectedDuplicates.length,1);
});

test('daily manager declaration has its own stable identity and does not reuse an external voucher',async()=>{
 const {dailyOperatingDraftV1,operatingRecords,sameVoucherLineDraftV1}=await import('../../web/src/features/manager/ManagerOperatingRecordsV1.tsx');
 const row=dailyOperatingDraftV1('12345678-abcd-4321-abcd-123456789012','2026-12-25');
 const records=operatingRecords({plan:'plan',fact:'version',rows:[{...row,item:'肥料',quantity:'12'}]});
 assert.equal(records.lines[0].source_ref,row.source_ref);assert.equal(records.lines[0].line_ref,'1');
 assert.equal(records.lines[0].quantity,12);assert.throws(()=>sameVoucherLineDraftV1(row));
 assert.notEqual(dailyOperatingDraftV1('12345678-abcd-4321-abcd-123456789013','2026-12-25').source_ref,row.source_ref);
 const real={...row,source_ref:'invoice-123',line_ref:'1'};assert.equal(sameVoucherLineDraftV1(real).source_ref,'invoice-123');
});
