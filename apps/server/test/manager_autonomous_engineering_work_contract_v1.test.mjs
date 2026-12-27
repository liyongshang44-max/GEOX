// Normal product START/STOP, signed reader, isolated raw device and independent engineering contract.
// No ADR qualification, action authority, real harvest, or actual resource write.
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {customerWorkspaceProfile,customerWorkspaceWeatherSelection} from '../../../scripts/product/e2e01/contract.mjs';
import {registerManagerAutonomousProductTrialV1} from '../src/routes/manager_autonomous_product_trial_v1.ts';
import {createNativeAutonomousReaderFixture} from './manager_autonomous_native_authority_fixture.mjs';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('normal isolated work host consumes independently permitted engineering windows, not ADR references', {skip:!pg,timeout:60000}, async t=>{
 const {PGlite}=await import(pg),db=new PGlite(),app=Fastify();
 t.after(async()=>{await app.close();await db.close();});
 const wall=Date.now(),start=wall-20*60000,expiry=wall+35*60000;
 let hostError=null,preparations=0,modelInputs=0,modelEffects=0;
 const query=async(sql,args)=>{const q=await db.query(sql,args);return {...q,rowCount:q.rows.length||q.affectedRows||0};};
 let queue=Promise.resolve();const pool={query,connect:async()=>{const before=queue;let release;queue=new Promise(ok=>release=ok);await before;return {query,release};}};
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',owner={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'TEST_ONLY engineering interface farm',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'TEST_ONLY-engineering-work-owner',expires_at:new Date(expiry).toISOString(),field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS']};
 const profile=customerWorkspaceProfile(owner,subject),A=profile.field_id,scope={...profile.scope,field_id:A,season_id:'TEST_ONLY-season',program_id:'TEST_ONLY-program'},program_fact_id='TEST_ONLY-engineering-work-program-fact',exact={...scope,program_fact_id},actor='fdw_'+subject;
 const p={fact_id:program_fact_id,occurred_at:new Date(start).toISOString(),source:'manager/field-program/v1',payload:{...scope,crop_code:'CORN',status:'DRAFT',name:'TEST_ONLY engineering interface saved target',created_ts:start,updated_ts:start,goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},targets:{yield_kg_per_ha:10000,seasonal_irrigation_mm:null,planned_area_ha:10,yield_target_basis:{product_type:'GRAIN_MAIZE',moisture_pct:null,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'}},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null}};
 await db.exec(`CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.twin_fact_visibility_epoch_v1(visibility_epoch_id text PRIMARY KEY,status text); INSERT INTO public.twin_fact_visibility_epoch_v1 VALUES('visibility-epoch-testing','ACTIVE'); CREATE TABLE public.twin_fact_visibility_index_v1(fact_id text PRIMARY KEY,visibility_epoch_id text,visibility_anchor_xid8 xid8); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,geojson_json jsonb,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id)); CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id)); CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id,season_id));`);
 await query("INSERT INTO public.field_index_v1(tenant_id,project_id,group_id,field_id,area_ha,area_m2,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,$4,10,100000,'ACTIVE',$5,$5)",[scope.tenant_id,scope.project_id,scope.group_id,A,start]);
 await query("INSERT INTO public.field_season_index_v1(tenant_id,field_id,season_id,crop,start_date,end_date,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,'CORN','2025-01-01','2035-12-31','PLANNED',$4,$4)",[scope.tenant_id,A,scope.season_id,start]);
 await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[p.fact_id,p.occurred_at,p.source,JSON.stringify({type:'field_program_v1',payload:p.payload})]);
 await db.exec(await readFile(new URL('../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
 await db.exec('CREATE TABLE IF NOT EXISTS device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id)); CREATE TABLE IF NOT EXISTS device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint)');

 const source='TEST_ONLY-engineering-fixture-device',sourceRef='TEST_ONLY-independent-engineering-qualification';
 const specs=[{candidate_id:'TEST_ONLY_N_TOP_WORK',kind:'TOP_DRESSING_SIMULATION',quantity_unit:'KG_PRODUCT',quantity:100,device_id:'TEST_ONLY-applicator',resource_ref:'TEST_ONLY-fertilizer-stock'},
  {candidate_id:'TEST_ONLY_HARVEST_WORK',kind:'HARVEST_SIMULATION',quantity_unit:'KG_HARVEST_CAPACITY',quantity:200,device_id:'TEST_ONLY-combine-capacity',resource_ref:'TEST_ONLY-harvest-capacity'}];
 const limits=specs.map(({candidate_id,kind,quantity_unit,quantity})=>({candidate_id,kind,quantity_unit,max_quantity:quantity,currency:'EUR',max_cost:quantity,engineering_source_ref:sourceRef}));
 for(const spec of specs)await query('INSERT INTO public.device_binding_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,spec.device_id,A,start]);
 const ctx={source,...profile.scope,field_id:A,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'};
 let last=0,latestEvent=null;const time=()=>last=Math.max(Date.now(),last+1);
 const emit=async(device_id,metric,value,unit,ts_ms=time())=>ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id,metric,value,unit,ts_ms},ctx);
 const updateQuantity=async(spec,value)=>{const r=await emit(spec.device_id,'capacity_quantity',value,'kg');latestEvent=r.observation.fact_id;return r;};
 for(const spec of specs){await emit(spec.device_id,'ready',1,'bool');await emit(spec.device_id,'price',0.5,'EUR/kg');await updateQuantity(spec,0);}
 const q=(spec,overrides={})=>{const body={scope,program_fact_id,candidate_id:spec.candidate_id,kind:spec.kind,quantity:spec.quantity,quantity_unit:spec.quantity_unit,source_ref:sourceRef,source_version:'v1',review_ref:'TEST_ONLY-independent-interface-contract-reviewed',evidence_sha256:digest(['ENGINEERING_PORT_CONTRACT_FIXTURE',spec.kind]),approved_at_ms:wall-1000,valid_until_ms:wall+120000,window:{start_ms:wall-1000,end_ms:wall+120000},qualification:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC',test_only:true,production_hold:true,physical_execution:false,action_authority:false,...overrides};return {...body,contract_sha256:digest(body)};};
 // A separate fixture source record (not a scientific result, manager payload,
 // or simulator receipt) is retained and read afresh by the approved port.
 let version=0;
 const publish=async contracts=>{const doc={type:'TEST_ONLY_engineering_contract_fixture_v1',payload:{scope,program_fact_id,version:++version,contracts}};
  await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',['TEST_ONLY-engineering-source-'+version,new Date().toISOString(),sourceRef,JSON.stringify(doc)]);};
 const readQualifications=async(s,p)=>{assert.deepEqual(s,scope);assert.equal(p,program_fact_id);const rows=(await query("SELECT record_json FROM public.facts WHERE source=$1 ORDER BY (record_json#>>'{payload,version}')::int DESC LIMIT 1",[sourceRef])).rows;return rows[0]?.record_json.payload.contracts??[];};
 // Two same-candidate documents (one invalid) must HOLD; old scientific
 // N_TOP/harvest references aren't this source contract.
 await publish([q(specs[0]),q(specs[0],{scope:{...scope,field_id:'FOREIGN'}}),q(specs[1],{valid_until_ms:wall-1,window:{start_ms:wall-1000,end_ms:wall-1}})]);
 const readResources=async req=>{
  assert.deepEqual(req.scope,scope);assert.equal(req.program_fact_id,program_fact_id);
  const rows=[];let refs=[];
  for(const spec of specs.filter(s=>req.candidate_ids.includes(s.candidate_id))){
   const results=(await query("SELECT fact_id,record_json FROM public.facts WHERE source=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,metric}'='capacity_quantity' ORDER BY occurred_at DESC LIMIT 1",[source,spec.device_id])).rows;
   const r=results[0];if(!r)continue;refs.push(r.fact_id);
   rows.push({candidate_id:spec.candidate_id,resource_ref:spec.resource_ref,available_quantity:r.record_json.payload.value,quantity_unit:spec.quantity_unit,duration_ms:30000,windows:[{start_ms:wall-1000,end_ms:wall+120000}]});
  }
  return {scope,program_fact_id,source_ref:'engineering-resources-'+digest(refs),observed_at_ms:wall,valid_until_ms:wall+120000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows};
 };
 const bindings=specs.map(s=>({scope,program_fact_id,candidate_id:s.candidate_id,kind:s.kind,resource_ref:s.resource_ref,device_id:s.device_id,source,max_age_ms:120000,capability_metric:'ready',price_metric:'price',currency:'EUR',receipt_token_metric:'receipt_token',receipt_quantity_metric:'receipt_quantity'}));
 let service=null,emitCount=0,notify=null;
 const composition={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,
  resolve(s,a){if(digest(s)!==digest(exact)||a!==actor)return null;return {scope:exact,actor_id:actor,owner_ref:owner.approval_ref,valid_until_ms:expiry,max_runtime_ms:120000,interval_ms:1000,max_model_water_m3:0,max_model_operations:0,work_limits:limits,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};},
  async prepare(consent,current){
   preparations++;
   const delegation={scope,approval_ref:consent.approval_ref,principal_kind:'SERVICE',service_id:'TEST_ONLY-engineering-work-scheduler',delegated_actor_id:actor,owner_subject:subject,mapping_version:'fdw-local-mapping-v1',test_only:true,production_hold:true,status:'ACTIVE',valid_until_ms:consent.valid_until_ms,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
   service=createNativeAutonomousReaderFixture({pool,scope,programFactId:program_fact_id,delegation,readOwner:()=>({...owner,autonomous_service_grant:{...delegation,status:current()?'ACTIVE':'REVOKED'}}),sources:{select:()=>null,retained:()=>[]},profile});
   return {reader:{...service.readerConfig,planning:{mode:'TEST_ONLY',readSimulatedResources:readResources}},
    fieldWork:{ports:{db:{query},bindings,readResources,readEngineeringQualifications:readQualifications},assertSourceCurrent:async ref=>current()&&ref===latestEvent,
     async emitModeledDeviceReceipt(work){emitCount++;assert(current());assert.equal(work.scientific_timing_established,false);assert.equal(work.engineering_qualification.qualification,'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC');const ts=time();
      try{await emit(work.device_id,'receipt_token',work.input_sha256,'sha256',ts);throw Error('TOKEN_UNEXPECTED_NUMERIC_PROJECTION');}catch(e){if(e.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw e;}
      const r=await emit(work.device_id,'receipt_quantity',work.quantity,'kg',ts);latestEvent=r.observation.fact_id;return latestEvent;}},
    close:()=>service.close(),ports:{clock:Date.now,virtual:{clock:Date.now,grantCurrent:async()=>false},async resolveVirtualInputs(){modelInputs++;return null;},async applyModeledReceipt(){modelEffects++;throw Error('NO_WATER_MODEL_ACTION_ADMITTED');},
     subscribe(fn){notify=fn;fn(latestEvent);return ()=>{notify=null;};},onOutcome(){},onError(e){hostError=e;}
    }};
  }};
 const manager={...profile.scope,field_id:A,actor_id:actor,credential_ref:'TEST_ONLY-engineering-work-manager',mapping_version:'fdw-local-mapping-v1'},credential='TEST_ONLY-engineering-work-manager-session';
 const managerAuth={async authorize(token,field,action){assert.equal(token,credential);assert.equal(field,A);assert(['READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM'].includes(action));return {...manager,action};},
  assertCurrent(g,field,action){assert.equal(g.actor_id,actor);assert.equal(g.credential_ref,manager.credential_ref);assert.equal(field,A);assert.equal(g.action,action);assert.equal(owner.status,'ACTIVE');}};
 registerManagerAutonomousProductTrialV1(app,pool,managerAuth,composition);await app.ready();
 const url='/api/v1/manager/fields/'+A+'/programs/'+p.payload.program_id+'/autonomous-trial';
 const call=async(method,payload)=>{const r=await app.inject({method,url,headers:{authorization:'Bearer '+credential},...(payload?{payload}:{})});assert.equal(r.statusCode,200,r.body);return r.json().item;};
 const started=await call('POST',{action:'START',program_fact_id,confirm_simulation:true});assert.equal(started.state,'RUNNING');assert.equal(started.engineering_contract_only,true);assert(started.work_limits.every(w=>w.scientific_qualification==='NOT_ESTABLISHED'));
 const history=async()=>{const rows=(await query("SELECT record_json#>'{payload,body,event}' AS event FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' ORDER BY occurred_at,fact_id")).rows;return rows.map(r=>r.event);};
 const wait=async predicate=>{for(let i=0;i<150;i++){if(hostError)throw hostError;const h=await history();const cp=h.filter(e=>e.kind==='CHECKPOINT').map(e=>e.checkpoint).sort((a,b)=>b.revision-a.revision)[0];if(cp&&predicate(cp,h))return {cp,h};await new Promise(ok=>setTimeout(ok,100));}throw Error('ENGINEERING_BACKGROUND_TIMEOUT '+JSON.stringify(await history()));};
 const initial=await wait(cp=>cp.plan_review&&cp.plan_review.lines.every(l=>!l.engineering_qualification));assert.equal(emitCount,0);
 // Independently published current top-dress contract, zero resources => HOLD.
 await publish([q(specs[0]),q(specs[1],{scope:{...scope,field_id:'FOREIGN'}})]);
 await wait(cp=>cp.plan_review?.lines.some(l=>l.candidate_id===specs[0].candidate_id&&l.status==='HOLD_SHORTFALL'));assert.equal(emitCount,0);
 await updateQuantity(specs[0],100);notify(latestEvent);
 const first=await wait((cp,h)=>h.some(e=>e.kind==='WORK_RECEIPT'&&e.receipt.prepared.candidate_id===specs[0].candidate_id));assert.equal(emitCount,1);
 // Harvest window now enters this same plan, but disappears independently
 // before any capacity becomes available.
 await publish([q(specs[0]),q(specs[1])]);
 await wait(cp=>cp.plan_review?.lines.some(l=>l.candidate_id===specs[1].candidate_id&&l.status==='HOLD_SHORTFALL'));
 await publish([q(specs[0])]);await updateQuantity(specs[1],200);notify(latestEvent);
 await wait(cp=>cp.plan_review?.changes.some(v=>v.candidate_id===specs[1].candidate_id&&v.kind==='REMOVED'));assert.equal(emitCount,1);
 await publish([q(specs[0]),q(specs[1],{source_version:'v2'})]);
 const second=await wait((cp,h)=>h.filter(e=>e.kind==='WORK_RECEIPT').length===2);assert.equal(emitCount,2);
 await wait(cp=>cp.revision>second.cp.revision);assert.equal(emitCount,2);
 const final=await call('GET');assert.equal(final.work_results.length,2);assert.deepEqual(final.work_results.map(r=>r.candidate_id).sort(),specs.map(s=>s.candidate_id).sort());
 assert(final.work_results.every(r=>r.scientific_timing_established===false&&r.qualification==='ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC'&&r.actual_quantity===null&&r.actual_cost===null&&r.native_receipt===false));assert(final.work_results.every(r=>r.scientific_qualification==='NOT_ESTABLISHED'&&r.actual_harvest_mass_kg===null));assert.equal(final.work_results.find(r=>r.kind==='HARVEST_SIMULATION').quantity_semantics,'SIMULATED_CAPACITY_NOT_HARVEST_MASS');assert.deepEqual(final.harvest_results,[]);assert.equal(preparations,1);assert.equal(modelEffects,0);
 let stopped=await call('POST',{action:'STOP',program_fact_id});
 for(let i=0;i<100&&stopped.state!=='STOPPED';i++){await new Promise(ok=>setTimeout(ok,100));stopped=await call('GET');}assert.equal(stopped.state,'STOPPED');
 const proof={status:'PASS_NORMAL_PRODUCT_ENGINEERING_WORK_CONTRACT_ONLY',scope:exact,authorizations:1,background_manager_actions:0,model_work_receipts:final.work_results,old_reference_promoted:false,actual_harvest:false,actual_execution:false,physical_execution:false,test_only:true,production_hold:true,modelEffects,emitted:emitCount,terminal:stopped.state,checkpoints:(await history()).filter(e=>e.kind==='CHECKPOINT').length};
 console.log(JSON.stringify(proof));if(process.env.GEOX_TEST_ENGINEERING_WORK_OUTPUT)await writeFile(process.env.GEOX_TEST_ENGINEERING_WORK_OUTPUT,JSON.stringify(proof,null,2));
});
