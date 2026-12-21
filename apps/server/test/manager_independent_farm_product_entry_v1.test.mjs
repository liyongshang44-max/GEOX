import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {registerManagerPilotModuleV1} from '../src/modules/product/registerManagerPilotModuleV1.ts';
import {issuer,hash,customerWorkspaceProfile,customerWorkspaceDirectory,customerAdditionalSeedParticipants,customerAdditionalSeedConfirmation,customerAdditionalSeedConsumption,customerWorkspaceLiveRoute,customerWorkspaceStructuralRoute} from '../../../scripts/product/e2e01/contract.mjs';
import {registerManagerIndependentFarmSetupV1,independentFarmSetupReaderV1} from '../src/routes/manager_independent_farm_setup_v1.ts';
import {managerIndependentFarmSowingBrokerV1} from '../src/domain/program/manager_independent_farm_sowing_broker_v1.ts';
import {createManagerProgramV1,editManagerProgramV1} from '../src/domain/program/manager_field_program_v1.ts';
import {ManagerAuthorityErrorV1} from '../src/auth/manager_authority_v1.ts';
import {reviewedSowingFarmSourcesFixture} from './reviewed_sowing_farm_sources_fixture.mjs';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const native=process.env.GEOX_TEST_NATIVE_ALLOCATION==='1';
for(const scientific of (native?[false]:[false,true]))test('TEST_ONLY from empty schema: '+(scientific?'reviewed ADR outputs calculate two initial sowing confirmations and the next comparison (no quantity typed)':'ordinary API creates both fields and plans, registry, originals, adoption and revocation'), {skip:!pg&&!native&&'requires isolated PGlite or dedicated loopback PostgreSQL'},async t=>{
 const app=Fastify();
 let pool,init;
 if(native){
  const {Pool}=await import('pg');
  pool=new Pool({host:'127.0.0.1',port:55489,user:'geox_test',database:'geox_asset_test',application_name:'geox-asset-isolated-allocation-test'});
  t.after(async()=>{await app.close();await pool.end();});
  const target=(await pool.query("SELECT current_database() db,current_user u,current_setting('cluster_name') tag")).rows[0];
  assert.deepEqual(target,{db:'geox_asset_test',u:'geox_test',tag:'geox-asset-test-only'});
  init=sql=>pool.query(sql);
 }else{
  const {PGlite}=await import(pathToFileURL(pg).href),db=new PGlite();
  t.after(async()=>{await app.close();await db.close();});
  init=sql=>db.exec(sql);
  const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
  let turn=Promise.resolve();
  pool={query,connect:async()=>{const prior=turn;let release;turn=new Promise(ok=>{release=ok;});await prior;return {query,release};}};
 }
 await init(`
 CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,
 status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint);
  CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint,
 PRIMARY KEY(tenant_id,field_id,season_id));`);
 const query=(sql,values)=>pool.query(sql,values);
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',expires=new Date(Date.now()+3600000).toISOString();
 const testActions=['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','CREATE_PLANNED_SEASON'];
 const scienceActions=['READ_DECISION_BASIS','CAPTURE_DECISION_BASIS','READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS'];
 if(scientific)testActions.push(...scienceActions);
 const name='GEOX Independent Test Farm';
 const p={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',
  subject,farm_name:name,revision:1,status:'ACTIVE',create_status:'ACTIVE',field_grants:testActions,approval_ref:'farm-owner',expires_at:expires};
 const A=customerWorkspaceProfile(p,subject).field_id;
 const B='field_customer_'+hash('geox.customer.secondary.v1|'+A.slice('field_customer_'.length)).slice(0,32);
 const keeper=['READ_SETUP','CONFIRM_FARM_DIRECTORY','REGISTER_SHARED_STOCK','READ_SHARED_SEED_STOCK','MOVE_SHARED_SEED_STOCK','POST_SHARED_SEED_CONSUMPTION'];
 const outsideTwo='field_customer_'+'d'.repeat(32);
 let policy={...p,r2_farm_scope:{farm_id:'test-farm',revision:1,status:'ACTIVE',approval_ref:'farm-binding',
  valid_until:expires,field_ids:[A,B],second_access:{status:'ACTIVE',actions:[...testActions.slice(0,2),...(scientific?scienceActions:[])],approval_ref:'reserved-B',valid_until:expires}},
  r2_independent_farm_setup:{mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'farm-setup-test',valid_until:expires,actions:keeper}};
 const participation={status:'ACTIVE',approval_ref:'owner-stock-third',valid_until:expires,warehouse_id:'EXACT-WAREHOUSE',lot_id:'EXACT-LOT'};
 if(!scientific)policy.r2_additional_field_reads=[{field_id:outsideTwo,farm_id:'test-farm',status:'ACTIVE',approval_ref:'owner-field-third',valid_until:expires,plan_write:{status:'ACTIVE',approval_ref:'owner-plan-third',valid_until:expires},stock_participation:participation}];
 const read=()=>policy, profile=customerWorkspaceProfile(policy,subject);
 const changeThird=update=>{policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(f=>update(f))};};
 let keeperEnabled=true,stockRead=true,moveEnabled=true, auth, session='normal-manager-session';
 let sourceGeneration=1, stockVersionProbe=0;
 const vouchers=new Map();let voucherEnabled=false,postEnabled=false,revokeOnThirdReceiptRead=0;
 const config={mode:'TEST_ONLY',workspace_name:name,farm_id:'test-farm',anchor:A,second:B,
  resolveAdditionalSeedParticipants:(a,batch,purpose)=>customerAdditionalSeedParticipants(read(),profile,a,batch,Date.now,purpose),
  resolveAdditionalSeedConsumption:(a,voucher)=>customerAdditionalSeedConsumption(read(),profile,a,voucher),
  async resolveTrustedUsageVoucher(_a,ref){
   if(ref.id==='third-rollback'&&revokeOnThirdReceiptRead>0&&--revokeOnThirdReceiptRead===0)
    changeThird(f=>({...f,stock_participation:{...f.stock_participation,status:'REVOKED'}}));
   return voucherEnabled?vouchers.get(ref.id)??null:null;
  },
  async resolveCapability(a,action){if((!keeper.includes(action)||action==='POST_SHARED_SEED_CONSUMPTION'&&!postEnabled)||!keeperEnabled&&action==='REGISTER_SHARED_STOCK'||!stockRead&&action==='READ_SHARED_SEED_STOCK'||!moveEnabled&&action==='MOVE_SHARED_SEED_STOCK')return null;
   return {action,actor_id:a.actor_id,tenant_id:a.tenant_id,farm_id:'test-farm',anchor:A,second:B,source_ref:{id:'test-keeper',issuer:'fixture',version:'1'},valid_until_ms:Date.now()+30000};}};
 const store=independentFarmSetupReaderV1(pool,config);
 const exists=async f=>(await query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',
  [profile.scope.tenant_id,profile.scope.project_id,profile.scope.group_id,f])).rows.length===1;
 const d=customerWorkspaceDirectory(read,profile,exists,Date.now,store);
 const broker=managerIndependentFarmSowingBrokerV1({mode:'TEST_ONLY',workspaceName:name,anchor:A,second:B,registry:store,authority:()=>auth,
  assertWorkspaceCurrent:async ({authorization})=>{assert(await store.relation(authorization));}});
 app.addHook('onRequest',async(req,reply)=>{
  if(!customerWorkspaceStructuralRoute(req.method,req.raw.url,A,B,true,profile.additional_field_ids,profile.additional_plan_write_ids)||!customerWorkspaceLiveRoute(req.method,req.raw.url,profile,read))
   return reply.code(403).send({ok:false,error:'ROUTE_DENIED'});
 });
 auth=registerManagerPilotModuleV1(app,pool,{
  issuer,canonicalTenantRef:profile.tenantRef,customerWorkspaceName:name,r2DecisionWorkbench:'TEST_ONLY',
  identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){assert.equal(token,session);return token;},authorize(token){
   assert.equal(token,session);return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,
    membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:hash(token),valid_until:expires};
  },authorizeResource(){return {};},invalidate(){}},
  ...d,independentFarmSetup:config,farmSowing:broker,
  ...(scientific?{}:{r2AdditionalFieldDraft:{
   field:f=>f===outsideTwo,
   assertWriteCurrent(a){
    if(a.action!=='WRITE_FIELD_PROGRAM'||a.grant_source_ref.version!==policy.revision+':'+hash(JSON.stringify(policy)))throw new ManagerAuthorityErrorV1(403,'WRITE_REVOKED');
   },
   async readSowingBatch(c,a,lock){
    if(lock){
     const rows=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=ANY($4::text[]) ORDER BY field_id FOR UPDATE',
      [a.tenant_id,a.project_id,a.group_id,[A,B]]);
     if(rows.rowCount!==2)return null;
    }
    const stock=await independentFarmSetupReaderV1(c,config).stock(a);
    if(!stock)return null;
    const permit=customerAdditionalSeedConfirmation(read(),profile,a,stock.value);
    return permit?{...permit,warehouse_id:stock.value.warehouse_id,lot_id:stock.value.lot_id,stock_ref:stock.ref}:null;
   }
  }}),
  ...(scientific?{r2BasisSources:reviewedSowingFarmSourcesFixture({fields:[A,B],fieldScope:profile.scope,generation:()=>sourceGeneration})}:{}),
  farmOperationSources:{resolveFarmScope:d.resolveFarmScope,async resolveSharedSeedStock({assertion,farm_id,farm_source_ref,warehouse_id,lot_id}){
   const s=await d.resolveFarmScope({assertion,anchor_field_id:A});
   const stock=await store.stock(profile.scope);
   if(!s||s.farm_id!==farm_id||JSON.stringify(s.source_ref)!==JSON.stringify(farm_source_ref)||!stock||
    stock.value.warehouse_id!==warehouse_id||stock.value.lot_id!==lot_id)return null;
   const source_ref=stockVersionProbe?{...stock.ref,version:String(Math.floor((stockVersionProbe++-1)/2))}:stock.ref;
   return {...s,purpose:'READ_SHARED_SEED_STOCK',farm_source_ref,source_ref,warehouse_id,lot_id,unit:'SEED',
    net_available_seeds:stock.value.net_available_seeds,allowed_field_ids:[A,B]};
  }}
 });
 const base='/api/v1/manager/fields';
 const req=async(method,url,payload,status=200)=>{
  const r=await app.inject({method,url,headers:{authorization:'Bearer '+session},...(payload===undefined?{}:{payload})});
  assert.equal(r.statusCode,status,method+' '+url+' '+r.body);return r.json();
 };
 const setup=base+'/'+A+'/farm-setup';
 assert.equal((await req('POST',base,{name:'TEST_ONLY 田块 A',area_ha:20})).field_id,A);
 assert.equal((await req('POST',base,{name:'TEST_ONLY 田块 B',area_ha:10})).field_id,B);
 assert.equal((await req('GET',base)).fields.length,1);
 const registered=await req('POST',setup+'/directory',{expected_revision:null,second_read:true,second_initial_write:true});
 assert.equal((await req('GET',base)).fields.length,2);
 const stockArgs={expected_revision:null,farm_revision:registered.item.revision,warehouse_id:'GEOX-TEST-W',lot_id:'GEOX-TEST-SEEDS',net_available_seeds:2500000};
 keeperEnabled=false;await req('POST',setup+'/stock',stockArgs,403);
 keeperEnabled=true;const firstStock=(await req('POST',setup+'/stock',stockArgs)).item.revision;
 const save=async(f,season)=>req('POST',base+'/'+f+'/programs',{request_id:'plan-'+season,season_id:season,crop_code:'CORN',name:'TEST_ONLY 玉米 '+season,...(scientific?{variety_code:'TEST_ONLY_CULTIVAR'}:{}),
  create_planned_season:true,planned_season_period:{start_date:'2041-04-01',end_date:'2041-10-31'},
  goal_profile:{yield_priority:'high',quality_priority:'high',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},
  targets:scientific?{yield_kg_per_ha:10000,seasonal_irrigation_mm:null,planned_area_ha:f===A?20:10,yield_target_basis:{product_type:'GRAIN_MAIZE',moisture_pct:null,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'}}:{yield_kg_per_ha:null,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null});
 const aProgram=(await save(A,'A-2041')).item,bProgram=(await save(B,'B-2041')).item;const planA=aProgram.payload.program_id,planB=bProgram.payload.program_id;
 const a=base+'/'+A+'/programs/'+planA+'/farm-sowing',b=base+'/'+B+'/programs/'+planB+'/farm-sowing';
 const seasonal=new Map();
 async function capture(field,program){
  if(!seasonal.has(field)){
   const uri=base+'/'+field+'/seasons/'+program.payload.season_id+'/production-inputs';
   const stamp=new Date().toISOString().slice(0,10);
   const input=await req('POST',uri,{request_id:'seed-label',expected_fact_id:null,correction_reason:null,arable:null,water:null,
    seed:{crop_code:'CORN',variety_name:'TEST_ONLY_CULTIVAR',supplier:'TEST_ONLY seed supplier',lot_code:'GEOX-TEST-SEEDS',label_version:'1',
     maturity_system:null,maturity_value:null,original:{name:'test-label.txt',media_type:'text/plain',base64:Buffer.from('TEST_ONLY seed lot label, not a customer record').toString('base64')},provenance:{source_kind:'RETAINED_ORIGINAL',source_ref:'test-pack-label',source_date:stamp}}});
   seasonal.set(field,input.item.fact_id);
  }
  const result=(await req('POST',base+'/'+field+'/decision-bases',{program_id:program.payload.program_id,program_fact_id:program.fact_id,
   request_id:'science-v'+sourceGeneration,production_evidence:{seasonal_fact_id:seasonal.get(field),historical:[]}})).item;
  const sowing=result.basis.manager_production_science.result.candidates.find(c=>c.measure.kind==='SOWING');
  assert(sowing,JSON.stringify(result.basis.manager_production_science.result.results.sowing));
  assert.equal(sowing.details.seed_requirements.seeds,(sourceGeneration===1?87500:92500)*(field===A?20:10));
 }
 if(scientific){await capture(A,aProgram);await capture(B,bProgram);}
 const initial=(id,count)=>scientific?{request_id:id,source:'SCIENCE'}:{request_id:id,required_seeds:count};
 await req('POST',a+'/initial',initial('initial-A',1750000));
 assert.equal((await req('GET',a)).item.view.current_gap_seeds,null);
 await req('POST',b+'/initial',initial('initial-B',875000));
 assert.equal((await req('GET',a)).item.view.current_gap_seeds,125000);
 if(scientific){sourceGeneration=2;await capture(A,aProgram);await capture(B,bProgram);}
 else {await req('POST',a+'/candidate',{required_seeds:1850000});await req('POST',b+'/candidate',{required_seeds:925000});}
 stockVersionProbe=1;
 await req('GET',a,undefined,409); // Two internally stable reads disagree on the version, despite the same quantity.
 stockVersionProbe=0;
 const readOnly=(await req('POST',setup+'/directory',{expected_revision:registered.item.revision,second_read:true,second_initial_write:false})).item.revision;
 await req('POST',b+'/initial',{request_id:'second-B',required_seeds:999999},403);
 let comparison=(await req('POST',a+'/preview',{})).item.view;
 assert.equal(comparison.all_candidate_gap_seeds,275000);assert.equal(comparison.only_this_field_gap_seeds,225000);assert(comparison.comparison_id);
 if(scientific){assert.equal(comparison.candidate_source,'SCIENCE');assert.equal(comparison.scientific_seeds,1850000);}
 const retained=(await req('GET',a+'/preview/'+comparison.comparison_id)).item.view;
 assert.equal(retained.comparison_id,comparison.comparison_id);assert.equal(retained.all_candidate_gap_seeds,275000);
 if(scientific){
  sourceGeneration=3; // qualifying source moved while the stored Basis remained old
  await req('GET',a+'/preview/'+comparison.comparison_id,undefined,409);
  await req('POST',a,{request_id:'deny-stale-science',comparison_id:comparison.comparison_id},409);
  sourceGeneration=2;
 }
 const raised=(await req('POST',setup+'/stock',{...stockArgs,expected_revision:firstStock,farm_revision:readOnly,net_available_seeds:2600000})).item.revision;
 await req('GET',a+'/preview/'+comparison.comparison_id,undefined,409);
 await req('POST',a,{request_id:'deny-stale-stock',comparison_id:comparison.comparison_id},409);
 const auto=(await req('GET',a)).item.view;
 assert.equal(auto.current_gap_seeds,25000);assert.equal(auto.all_candidate_gap_seeds,175000);assert.equal(auto.only_this_field_gap_seeds,125000);
 const restored=(await req('POST',setup+'/stock',{...stockArgs,expected_revision:raised,farm_revision:readOnly})).item.revision;
 comparison=(await req('POST',a+'/preview',{})).item.view;

 await req('POST',a,{request_id:'only-A',comparison_id:comparison.comparison_id});
 session='new-manager-session';
 const after=(await req('GET',a)).item;
 assert.equal(after.view.known_subtotal_seeds,2725000);assert.equal(after.view.stock_seeds,2500000);assert.equal(after.view.current_gap_seeds,225000);
 assert.deepEqual(after.history.map(r=>r.required_seeds),[1750000,1850000]);
 assert.deepEqual((await req('GET',b)).item.history.map(r=>r.required_seeds),[875000]);
 // A new comparison after re-login must not allow a duplicate effective row.
 const again=(await req('POST',a+'/preview',{})).item.view;
 assert.equal(again.already_adopted,true);assert.equal(again.comparison_id,null);
 await req('POST',a,{request_id:'repeat-with-stale-quote',comparison_id:comparison.comparison_id},409);
 const corrected={...stockArgs,expected_revision:restored,farm_revision:readOnly,net_available_seeds:2600000};
 const correctedRef=(await req('POST',setup+'/stock',corrected)).item.revision;
 const refreshed=(await req('GET',a)).item, changed=refreshed.view;
 assert.equal(refreshed.history.at(-1).stock_basis?.net_available_seeds,2500000);
 assert.equal((await req('GET',b)).item.view.may_compare,false);
 assert.equal(changed.current_gap_seeds,125000);assert.equal(changed.stock_seeds,2600000);
 await req('GET',a+'/preview/'+comparison.comparison_id,undefined,409);
 assert.deepEqual((await req('GET',a)).item.history.map(r=>r.required_seeds),[1750000,1850000]);

 const replaced=(await req('POST',setup+'/stock',{...corrected,expected_revision:correctedRef,lot_id:'TEST-OTHER-BATCH'})).item.revision;
 const mismatched=(await req('GET',a)).item.view;
 assert.equal(mismatched.active_field_seeds,1850000);
 assert.equal(mismatched.stock_scope_status,'DIFFERENT_BATCH');
 assert.equal(mismatched.current_gap_seeds,null);assert.equal(mismatched.stock_seeds,null);
 assert.equal(mismatched.candidate_source,null);assert.equal(mismatched.may_register_initial,false);
 await req('POST',a+'/preview',{},409);
 await req('POST',setup+'/stock',{...corrected,expected_revision:replaced});
 if(!scientific){
  const readAllocation=async()=>(await req('GET',setup)).item.allocation;
  const move=(al,from,to,seeds)=>({expected_revision:al.revision,farm_revision:readOnly,plan_pin:al.plan_pin,warehouse_id:al.warehouse_id,lot_id:al.lot_id,from,to,seeds});
  const route=setup+'/allocation';
  let al=await readAllocation();assert.equal(al.unallocated,2600000);assert.deepEqual(al.required,[1850000,875000]);
  const stale=move(al,'UNALLOCATED','FIRST',1900000);
  stockRead=false;await req('POST',route,stale,403);
  stockRead=true;moveEnabled=false;await req('POST',route,stale,403);
  moveEnabled=true;await req('POST',route,{...stale,lot_id:'WRONG-LOT'},409);
  await req('POST',route,{...stale,plan_pin:'unknown-plan'},409);assert.equal((await readAllocation()).revision,al.revision);
  await req('POST',route,stale);
  al=await readAllocation();
  await req('POST',route,move(al,'UNALLOCATED','SECOND',700001),409);
  await req('POST',route,move(al,'UNALLOCATED','SECOND',700000));al=await readAllocation();
  assert.deepEqual(al.allocated,[1900000,700000]);
  await req('POST',route,move(al,'FIRST','SECOND',50001),409);
  await req('POST',setup+'/stock',{...stockArgs,expected_revision:al.revision,farm_revision:readOnly,net_available_seeds:2599999},409);
  await req('POST',setup+'/stock',{...stockArgs,expected_revision:al.revision,farm_revision:readOnly,lot_id:'REPLACEMENT'},409);
  assert.equal(al.allocation_scope,'TWO_FIELD_FARM');
  assert.deepEqual(al.eligible_additional_fields,[]);
  await query("INSERT INTO public.field_index_v1(tenant_id,project_id,group_id,field_id,name) VALUES($1,$2,$3,$4,$5)",
   [profile.scope.tenant_id,profile.scope.project_id,profile.scope.group_id,outsideTwo,'Registered third field']);
  let covered=await readAllocation();
  assert.equal(covered.allocation_scope,'EXISTING_COMMITMENTS_ONLY');
  assert.deepEqual(covered.eligible_additional_fields,[],'wrong warehouse and lot do not bind an approved third field');
  changeThird(f=>({...f,stock_participation:{...f.stock_participation,warehouse_id:al.warehouse_id,lot_id:covered.lot_id+'-wrong'}}));
  assert.deepEqual((await readAllocation()).eligible_additional_fields,[]);
  changeThird(f=>({...f,stock_participation:{...f.stock_participation,lot_id:al.lot_id}}));
  covered=await readAllocation();
  const unknownThird={field_id:outsideTwo,name:'Registered third field',confirmed_required_seeds:null,allocated_seeds:0,may_move:false};
  assert.deepEqual(covered.eligible_additional_fields,[unknownThird]);
  // The plan fixture uses the native writer; all sowing confirmations below go through the exact product route.
  const thirdScope={...profile.scope,field_id:outsideTwo,season_id:'C-2041'};
  const seasons='public.field_season_index_v1';
  await query(`INSERT INTO ${seasons}(tenant_id,field_id,season_id,name,crop,start_date,end_date,status,updated_ts_ms)
   VALUES($1,$2,$3,'Fixture third season','CORN','2041-04-01','2041-10-31','PLANNED',12)`,[thirdScope.tenant_id,outsideTwo,thirdScope.season_id]);
  const programInput={goal_profile:{yield_priority:'high',quality_priority:'high',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},
    targets:{yield_kg_per_ha:null,seasonal_irrigation_mm:null,planned_area_ha:7.5},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null};
  const writer=await auth.authorize(session,outsideTwo,'WRITE_FIELD_PROGRAM');
  const current=()=>auth.assertCurrent(writer,outsideTwo,'WRITE_FIELD_PROGRAM');
  const tx=async fn=>{const c=await pool.connect();try{await c.query('BEGIN');const out=await fn(c);await c.query('COMMIT');return out;}
   catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}};
  const program=await tx(c=>createManagerProgramV1(c,writer,{...programInput,request_id:'third-plan',season_id:thirdScope.season_id,crop_code:'CORN',name:'Fixture third program'},current));
  assert.deepEqual((await readAllocation()).eligible_additional_fields,[unknownThird],'draft is not a confirmation');
  const thirdRoute=base+'/'+outsideTwo+'/programs/'+program.payload.program_id+'/sowing-demand';
  await req('GET',thirdRoute,undefined,403); // read + plan scope + batch membership are not enough
  changeThird(f=>({...f,stock_participation:{...f.stock_participation,confirm_use:true}}));
  const meta=(await req('GET',thirdRoute)).item;
  assert.deepEqual([meta.warehouse_id,meta.lot_id,meta.required_seeds],[al.warehouse_id,al.lot_id,null]);
  const confirm={expected_program_fact_id:program.fact_id,expected_confirmation_fact_id:null,stock_revision:meta.stock_revision,required_seeds:320000,request_id:'third-confirm'};
  await req('POST',thirdRoute,{...confirm,stock_revision:'different-stock-fact'},409);
  await req('POST',thirdRoute,{...confirm,warehouse_id:'caller-provided-bin'},400);
  const first=(await req('POST',thirdRoute,confirm)).item;
  const replay=(await req('POST',thirdRoute,confirm)).item;
  assert.equal(replay.fact_id,first.fact_id);assert.equal(replay.idempotent_replay,true);
  const readBack=(await req('GET',thirdRoute)).item;
  assert.equal(readBack.required_seeds,320000);assert.equal(readBack.expected_confirmation_fact_id,first.fact_id);
  const unchanged=(await req('POST',thirdRoute,{...confirm,expected_confirmation_fact_id:first.fact_id,request_id:'new-click-same-use'})).item;
  assert.equal(unchanged.fact_id,first.fact_id);assert.equal(unchanged.idempotent_replay,true);
  assert.equal((await readAllocation()).revision,meta.stock_revision,'confirming use must not change the stock ledger');
  assert.deepEqual((await readAllocation()).eligible_additional_fields,[{...unknownThird,confirmed_required_seeds:320000}]);
  await query(`UPDATE ${seasons} SET end_date='2041-10-30' WHERE tenant_id=$1 AND field_id=$2`,[thirdScope.tenant_id,outsideTwo]);
  assert.deepEqual((await readAllocation()).eligible_additional_fields,[unknownThird],'different crop period is not included');
  await query(`UPDATE ${seasons} SET end_date='2041-10-31' WHERE tenant_id=$1 AND field_id=$2`,[thirdScope.tenant_id,outsideTwo]);
  const freshWriter=await auth.authorize(session,outsideTwo,'WRITE_FIELD_PROGRAM');
  const newPlan=await tx(c=>editManagerProgramV1(c,freshWriter,program.payload.program_id,{
    ...programInput,targets:{...programInput.targets,planned_area_ha:8},expected_fact_id:program.fact_id},()=>auth.assertCurrent(freshWriter,outsideTwo,'WRITE_FIELD_PROGRAM')));
  assert.notEqual(newPlan.fact_id,program.fact_id);
  assert.deepEqual((await readAllocation()).eligible_additional_fields,[unknownThird],'old confirmation must not survive a new plan fact');
  await req('POST',thirdRoute,{...confirm,request_id:'old-plan'},409);
  const editedMeta=(await req('GET',thirdRoute)).item;
  assert.equal(editedMeta.required_seeds,null);
  const second=(await req('POST',thirdRoute,{...confirm,expected_program_fact_id:newPlan.fact_id,
   expected_confirmation_fact_id:editedMeta.expected_confirmation_fact_id,required_seeds:330000,request_id:'third-confirm-revised'})).item;
  assert.notEqual(second.fact_id,first.fact_id);
  assert.deepEqual((await readAllocation()).eligible_additional_fields,[{...unknownThird,confirmed_required_seeds:330000}]);
  assert.equal(covered.allocation_scope,'EXISTING_COMMITMENTS_ONLY','a binding does not enable a new move');
  assert.equal((await readAllocation()).farm_plan_gap,null,'no whole-farm gap without explicit batch coverage');
  // No stock participation can authorize a hidden field, or be inferred from the read grant.
  changeThird(f=>({...f,status:'REVOKED'}));assert.deepEqual((await readAllocation()).eligible_additional_fields,[]);await req('GET',thirdRoute,undefined,403);
  changeThird(f=>({...f,status:'ACTIVE',stock_participation:{...f.stock_participation,status:'REVOKED'}}));
  assert.deepEqual((await readAllocation()).eligible_additional_fields,[]);
  changeThird(f=>({...f,stock_participation:{...f.stock_participation,status:'ACTIVE',valid_until:new Date(Date.now()-60000).toISOString()}}));
  assert.deepEqual((await readAllocation()).eligible_additional_fields,[]);
  assert.throws(()=>customerWorkspaceProfile({...policy,r2_additional_field_reads:policy.r2_additional_field_reads.map(f=>({...f,stock_participation:{...f.stock_participation,approval_ref:f.approval_ref}}))},subject),/STOCK_PARTICIPATION_INVALID/);
  await req('POST',route,move(al,'FIRST','UNALLOCATED',50000));al=await readAllocation();
  assert.equal(al.unallocated,50000);
  const held=await req('POST',route,move(al,'UNALLOCATED','SECOND',50000),409);
  assert.equal(held.error,'FARM_STOCK_ADDITIONAL_FIELDS_REQUIRE_COVERAGE');
  assert.equal((await readAllocation()).revision,al.revision);
  await query('DELETE FROM public.field_index_v1 WHERE tenant_id=$1 AND field_id=$2',[profile.scope.tenant_id,outsideTwo]);
  al=await readAllocation();assert.equal(al.allocation_scope,'TWO_FIELD_FARM');
  const blocker=native?await pool.connect():null;
  if(blocker){await blocker.query('BEGIN');await blocker.query('SELECT field_id FROM public.field_index_v1 ORDER BY field_id FOR UPDATE');}
  const requests=['FIRST','SECOND'].map(to=>app.inject({method:'POST',url:route,headers:{authorization:'Bearer '+session},payload:move(al,'UNALLOCATED',to,50000)}));
  if(blocker){
   let waiting=0;
   try{
    for(let i=0;i<60&&waiting<2;i++){
     waiting=Number((await pool.query("SELECT count(*) AS n FROM pg_stat_activity WHERE application_name='geox-asset-isolated-allocation-test' AND wait_event_type='Lock' AND query LIKE '%FOR UPDATE%'")).rows[0].n);
     if(waiting<2)await new Promise(resolve=>setTimeout(resolve,25));
    }
   }finally{await blocker.query('COMMIT');blocker.release();}
   assert.equal(waiting,2,'both requests must contend for a real PostgreSQL row lock before the blocker is released');
  }
  const results=await Promise.all(requests);
  if(native)console.log('NATIVE_PG_TWO_LOCK_WAITERS_ONE_COMMIT_ONE_CONFLICT');
  assert.deepEqual(results.map(x=>x.statusCode).sort(),[200,409]);
  al=await readAllocation();assert.equal(al.unallocated,0);
  if(al.allocated[0]===1900000){await req('POST',route,move(al,'FIRST','SECOND',50000));al=await readAllocation();}
  assert.deepEqual(al.allocated,[1850000,750000]);assert.equal(al.net,2600000);
  const retained=al.revision;
  await req('POST',route,stale,409);assert.equal((await readAllocation()).revision,retained);
  const events=await query("SELECT record_json#>>'{payload,previous}' AS previous FROM public.facts WHERE record_json#>'{payload,value,movement}' IS NOT NULL");
  assert(events.rows.length>=4&&events.rows.length<=5);assert.equal(events.rows.length,new Set(events.rows.map(x=>x.previous)).size);
  assert.equal((await req('GET',a)).item.view.current_gap_seeds,125000);
  const endpoint=setup+'/stock-consumption';
  const ref=id=>({issuer:'independently-verified-test-evidence',id,version:'1'});
  const voucher=(id,seeds)=>({source_ref:ref(id),...profile.scope,farm_id:'test-farm',field_id:A,
   program_id:planA,program_fact_id:aProgram.fact_id,season_id:'A-2041',warehouse_id:al.warehouse_id,lot_id:al.lot_id,
   seeds,verified_by_actor_id:'independent-fixture-verifier',valid_until_ms:Date.now()+30000,test_only:true});
  const request=id=>({expected_revision:al.revision,farm_revision:readOnly,voucher_ref:ref(id)});
  const usage=voucher('used-1',50000);
  vouchers.set('used-1',usage);
  await req('POST',endpoint,request('used-1'),403);
  postEnabled=true;
  await req('POST',endpoint,request('used-1'),403);
  voucherEnabled=true;
  const invalid=[{...usage,lot_id:'WRONG-BATCH',status:409},{...usage,program_fact_id:'other-plan',status:409},{...usage,field_id:'other-field',status:403}];
  for(const {status,...bad} of invalid){
   vouchers.set('used-1',bad);
   await req('POST',endpoint,request('used-1'),status);
  }
  vouchers.set('used-1',usage);
  const firstRequest=request('used-1');
  const posted=(await req('POST',endpoint,firstRequest)).item;
  assert.equal(posted.replayed,false);
  assert.equal((await req('POST',endpoint,firstRequest)).item.posted_revision,posted.revision);
  al=await readAllocation();assert.equal(al.net,2550000);assert.deepEqual(al.allocated,[1800000,750000]);
  vouchers.set('used-1',{...usage,source_ref:{...usage.source_ref,version:'2'}});
  await req('POST',endpoint,{...firstRequest,voucher_ref:{...usage.source_ref,version:'2'}},409);
  vouchers.set('used-1',usage);
  for(const id of ['contend-a','contend-b'])vouchers.set(id,voucher(id,1800000));
  const postBlocker=native?await pool.connect():null;
  if(postBlocker){await postBlocker.query('BEGIN');await postBlocker.query('SELECT field_id FROM public.field_index_v1 ORDER BY field_id FOR UPDATE');}
  const postings=['contend-a','contend-b'].map(id=>app.inject({method:'POST',url:endpoint,
   headers:{authorization:'Bearer '+session},payload:request(id)}));
  if(postBlocker){
   let waiting=0;
   try{
    for(let i=0;i<60&&waiting<2;i++){
     waiting=Number((await pool.query("SELECT count(*) AS n FROM pg_stat_activity WHERE application_name='geox-asset-isolated-allocation-test' AND wait_event_type='Lock' AND query LIKE '%FOR UPDATE%'")).rows[0].n);
     if(waiting<2)await new Promise(resolve=>setTimeout(resolve,25));
    }
   }finally{await postBlocker.query('COMMIT');postBlocker.release();}
   assert.equal(waiting,2,'both posting calls must wait on the farm lock');
   console.log('NATIVE_PG_TWO_POSTING_LOCK_WAITERS');
  }
  assert.deepEqual((await Promise.all(postings)).map(x=>x.statusCode).sort(),[200,409]);
  al=await readAllocation();assert.equal(al.net,750000);assert.deepEqual(al.allocated,[0,750000]);
  assert.equal((await req('POST',endpoint,firstRequest)).item.replayed,true);
  const postedFacts=await query("SELECT fact_id FROM public.facts WHERE record_json#>'{payload,value,consumption}' IS NOT NULL");
  assert.equal(postedFacts.rows.length,2);

  // Use the same ledger and native third-field decision made above.
  await query("INSERT INTO public.field_index_v1(tenant_id,project_id,group_id,field_id,name) VALUES($1,$2,$3,$4,$5)",
   [profile.scope.tenant_id,profile.scope.project_id,profile.scope.group_id,outsideTwo,'Registered third field']);
  changeThird(f=>({...f,status:'ACTIVE',stock_participation:{...f.stock_participation,status:'ACTIVE',valid_until:expires,allocate_use:true}}));
  const extraPos='FIELD:'+outsideTwo;
  al=await readAllocation();assert.equal(al.allocation_scope,'AUTHORIZED_MULTI_FIELD');
  assert.deepEqual(al.eligible_additional_fields,[{...unknownThird,confirmed_required_seeds:330000,may_move:true}]);
  assert.deepEqual(al.farm_plan_gap,{field_count:3,season_start_date:'2041-04-01',season_end_date:'2041-10-31',crop:'CORN',
   confirmed_required_seeds:3055000,net_available_seeds:750000,gap_seeds:2305000});
  moveEnabled=false;
  const managerGap=(await req('GET',a)).item.view;
  assert.equal(managerGap.farm_plan_gap.gap_seeds,2305000);
  assert.equal(managerGap.farm_plan_gap.field_count,3);
  assert.equal(managerGap.current_gap_seeds,null);
  assert.equal(managerGap.may_compare,false);
  assert.equal((await req('GET',setup)).item.allocation,null,'read does not grant allocation controls');
  stockRead=false;assert.equal((await req('GET',a)).item.view.farm_plan_gap,undefined);
  stockRead=true;moveEnabled=true;
  const bumped={...stockArgs,expected_revision:al.revision,farm_revision:readOnly,net_available_seeds:1250000};
  await req('POST',setup+'/stock',bumped);
  al=await readAllocation();
  const allocateThird=move(al,'UNALLOCATED',extraPos,400000);
  await req('POST',route,allocateThird);
  await req('POST',route,allocateThird,409); // stale stock revision cannot double allocate
  al=await readAllocation();assert.equal(al.net,1250000);assert.equal(al.unallocated,100000);
  assert.equal(al.eligible_additional_fields[0].allocated_seeds,400000);
  await req('POST',route,move(al,extraPos,'FIRST',70001),409);
  await req('POST',route,move(al,extraPos,'FIRST',50000));al=await readAllocation();
  assert.deepEqual(al.allocated,[50000,750000]);assert.equal(al.eligible_additional_fields[0].allocated_seeds,350000);
  await req('POST',route,move(al,extraPos,'UNALLOCATED',20000));al=await readAllocation();
  assert.equal(al.eligible_additional_fields[0].allocated_seeds,330000);
  assert.equal(al.unallocated,120000);assert.equal(al.net,1250000);
  assert.deepEqual(al.farm_plan_gap,{field_count:3,season_start_date:'2041-04-01',season_end_date:'2041-10-31',crop:'CORN',
   confirmed_required_seeds:3055000,net_available_seeds:1250000,gap_seeds:1805000},'reserves must not be deducted a second time');
  await req('POST',setup+'/stock',{...bumped,expected_revision:al.revision,net_available_seeds:1129999},409);
  await req('POST',setup+'/stock',{...bumped,expected_revision:al.revision,lot_id:'WRONG-LOT'},409);
  const issuerThird='urn:fixture:independent-seed-vouchers';
  const thirdUsage={...usage,field_id:outsideTwo,program_id:newPlan.payload.program_id,program_fact_id:newPlan.fact_id,
   season_id:thirdScope.season_id,seeds:30000,source_ref:{issuer:issuerThird,id:'third-actual',version:'1'}};
  const thirdRequest=(v,snap=al)=>({expected_revision:snap.revision,farm_revision:readOnly,voucher_ref:v.source_ref});
  const expectUnchanged=async expected=>assert.equal((await readAllocation()).revision,expected);
  const thirdBefore=al.revision;
  await req('POST',endpoint,thirdRequest(thirdUsage),403); // no trusted voucher
  vouchers.set('third-actual',thirdUsage);
  await req('POST',endpoint,thirdRequest(thirdUsage),403); // allocation permission is not posting permission for this issuer
  changeThird(f=>({...f,stock_participation:{...f.stock_participation,consumption_issuer:issuerThird}}));
  const bads=[
   {ref:thirdUsage.source_ref,data:{...thirdUsage,lot_id:'WRONG-LOT'},status:403},
   {ref:thirdUsage.source_ref,data:{...thirdUsage,verified_by_actor_id:writer.actor_id},status:403},
   {ref:thirdUsage.source_ref,data:{...thirdUsage,program_fact_id:program.fact_id},status:409},
   {ref:thirdUsage.source_ref,data:{...thirdUsage,seeds:330001},status:409}
  ];
  for(const bad of bads){
   vouchers.set(bad.ref.id,bad.data);
   await req('POST',endpoint,thirdRequest(bad.data),bad.status);
  }
  const wrongIssuer={...thirdUsage,source_ref:{...thirdUsage.source_ref,issuer:'urn:fixture:unapproved-issuer'}};
  vouchers.set('third-actual',wrongIssuer);
  await req('POST',endpoint,thirdRequest(wrongIssuer),403);
  await expectUnchanged(thirdBefore);
  vouchers.set('third-actual',thirdUsage);
  const postedThird=await Promise.all([req('POST',endpoint,thirdRequest(thirdUsage)),req('POST',endpoint,thirdRequest(thirdUsage))]);
  assert.equal(new Set(postedThird.map(x=>x.item.posted_revision)).size,1);
  assert.deepEqual(postedThird.map(x=>x.item.replayed).sort(),[false,true]);
  al=await readAllocation();
  assert.deepEqual(al.allocated,[50000,750000]);assert.equal(al.eligible_additional_fields[0].allocated_seeds,300000);
  assert.equal(al.net,1220000);assert.equal(al.unallocated,120000);
  const rollbackUsage={...thirdUsage,seeds:1000,source_ref:{...thirdUsage.source_ref,id:'third-rollback'}};
  vouchers.set('third-rollback',rollbackUsage);revokeOnThirdReceiptRead=3;
  await req('POST',endpoint,thirdRequest(rollbackUsage),403);
  assert.equal(revokeOnThirdReceiptRead,0,'withdraw after append, before final commit');
  await expectUnchanged(al.revision);
  assert.equal((await query("SELECT COUNT(*)::int AS n FROM public.facts WHERE record_json#>>'{payload,value,consumption,source_ref,id}'='third-rollback'")).rows[0].n,0);
  console.log('TEST_ONLY_THIRD_FIELD_VERIFIED_CONSUMPTION_ONCE_AND_REVOKE_ROLLBACK=PASS');
  const alreadyHeld=al.revision;
  changeThird(f=>({...f,stock_participation:{...f.stock_participation,status:'REVOKED'}}));
  al=await readAllocation();assert.equal(al.allocation_scope,'EXISTING_COMMITMENTS_ONLY');
  assert.equal(al.unallocated,120000);assert.equal(al.net,1220000);assert.equal(al.last_movement,null);assert.equal(al.farm_plan_gap,null);
  assert.deepEqual(al.eligible_additional_fields,[]);
  assert.equal((await req('GET',a)).item.view.farm_plan_gap,undefined);
  await req('POST',route,move(al,'UNALLOCATED','SECOND',1),409);
  await req('POST',route,move(al,extraPos,'UNALLOCATED',1),409);
  assert.equal((await readAllocation()).revision,alreadyHeld);
  console.log('TEST_ONLY_THIRD_FIELD_ALLOCATE_TRANSFER_RELEASE_AND_REVOKE=PASS');

 }
 await req('POST',setup+'/directory',{expected_revision:readOnly,second_read:false,second_initial_write:false});
 assert.deepEqual((await req('GET',base)).fields.map(x=>x.field_id).sort(),[A,...(!scientific?[outsideTwo]:[])].sort());
 assert.equal((await req('GET',setup)).item.allocation,null);
 await req('GET',b,undefined,403);
 const gated=(await req('GET',a)).item,partial=gated.view;
 assert.equal(gated.history.at(-1).stock_basis,undefined);
 assert.equal(partial.known_subtotal_seeds,1850000);assert.equal(partial.current_gap_seeds,null);assert.equal(partial.stock_seeds,null);
 const count=await query("SELECT record_json#>>'{payload,field_id}' AS field_id, count(*)::int AS n FROM public.facts WHERE record_json->>'type'='manager_sowing_adoption_v1' GROUP BY 1");
 assert.deepEqual(Object.fromEntries(count.rows.map(r=>[r.field_id,r.n])),{[A]:2,[B]:1,...(!scientific?{[outsideTwo]:2}:{})});
});
