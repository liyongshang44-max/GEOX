// TEST_ONLY human-model source. The product only reads an independently
// accepted original request; it does not dispatch a real worker or machine.
// No manager declaration is read to produce these source facts.
import {isDeepStrictEqual} from 'node:util';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {manualModeledEffectFactIdV1} from '../../../apps/server/src/domain/program/manager_manual_modeled_effect_v1.ts';
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false},keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'];
const same=(a,b,ks=keys)=>ks.every(k=>typeof a?.[k]==='string'&&a[k]===b?.[k]),id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x),testId=x=>id(x)&&x.startsWith('TEST_ONLY-'),hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),ms=x=>Number.isSafeInteger(x)&&x>0,qty=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e9,exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
const source='test-only/independent-manual-modeled-effect/v1',type='independent_manual_modeled_effect_observation_v1',iso=x=>new Date(x).toISOString();
export function validIndependentManualEffectAdmissionV1(a,consent,m,now=Date.now()){
 try{const refs=[consent.owner_ref,consent.approval_ref,consent.manual_work_request_approval_ref,m.science_approval_ref,m.current_environment.approval_ref,m.seed_quality.approval_ref,m.material.approval_ref,m.human.approval_ref,a.effect_approval_ref];
 return exact(a,['schema','status','workspace_approval_ref','manual_request_approval_ref','effect_approval_ref','source_ref','source_version','operation_ref','material_approval_ref','human_approval_ref','seed_quality_approval_ref','approved_at_ms','valid_until_ms',...Object.keys(flags)])&&a.schema==='geox.local-owner-independent-manual-effect-model.v1'&&a.status==='ACTIVE'&&a.workspace_approval_ref===consent.owner_ref&&a.manual_request_approval_ref===consent.manual_work_request_approval_ref&&testId(a.effect_approval_ref)&&new Set(refs).size===refs.length&&testId(a.source_ref)&&id(a.source_version)&&testId(a.operation_ref)&&a.material_approval_ref===m.material.approval_ref&&a.human_approval_ref===m.human.approval_ref&&a.seed_quality_approval_ref===m.seed_quality.approval_ref&&ms(a.approved_at_ms)&&a.approved_at_ms<=now&&ms(a.valid_until_ms)&&a.valid_until_ms>now&&a.valid_until_ms<=consent.valid_until_ms&&Object.entries(flags).every(([k,v])=>a[k]===v);
 }catch{return false;}
}
export function createManagerLocalIndependentManualEffectProviderV1({readIndependentEffectAdmission,readIndependentAcceptance,retainIndependentCompletion,readIndependentCompletion}){
 if(typeof readIndependentEffectAdmission!=='function'||typeof readIndependentAcceptance!=='function'||(retainIndependentCompletion!==undefined||readIndependentCompletion!==undefined)&&(typeof retainIndependentCompletion!=='function'||typeof readIndependentCompletion!=='function'))throw Error('INDEPENDENT_MANUAL_EFFECT_SOURCE_REQUIRED');
 async function prepare({pool,consent,scope,actor,m,live,readGrant,currentProgram,readCurrentPermit,readMaterial,readHuman,readSeed,assertRequestCurrent}){
  if(process.env.NODE_ENV==='production'||consent.reference_only!==true||consent.continuous_reference!==true||consent.max_model_operations!==0||consent.max_model_water_m3!==0||consent.test_only!==true||consent.physical_execution!==false||!same(scope,consent.scope)||actor!==consent.actor_id)throw Error('MANUAL_MODEL_EFFECT_SCOPE_NOT_ADMITTED');
  const db=(await pool.query("SELECT current_database() db,current_user principal,version() engine,host(inet_server_addr()) addr,pg_catalog.has_schema_privilege(current_user,'public','CREATE') can_create")).rows[0];
  if(!(db?.db==='template1'&&db.principal==='postgres'&&/Emscripten/.test(db.engine??''))&&!(db?.db==='geox_pv02_i1_test'&&db.principal==='geox_runtime_v1'&&db.addr==='127.0.0.1'&&db.can_create===false&&process.env.NODE_ENV==='test'&&process.env.GEOX_RUNTIME_ENV==='test'))throw Error('MANUAL_MODEL_EFFECT_DATABASE_NOT_ISOLATED');
  let run=null,closed=false;
  const grant=()=>{try{const a=structuredClone(readIndependentEffectAdmission());return !closed&&live()&&validIndependentManualEffectAdmissionV1(a,consent,m)?a:null;}catch{return null;}};
  const acceptance=a=>{try{const x=structuredClone(readIndependentAcceptance());return exact(x,['schema','approval_ref','operation_ref','program_fact_id','work_id','request_qualification_sha256','accepted_at_ms',...Object.keys(flags)])&&x.schema==='geox.independent-modeled-human-acceptance.v1'&&x.approval_ref===a.effect_approval_ref&&x.operation_ref===a.operation_ref&&x.program_fact_id===scope.program_fact_id&&id(x.work_id)&&hash(x.request_qualification_sha256)&&ms(x.accepted_at_ms)&&x.accepted_at_ms>=a.approved_at_ms&&x.accepted_at_ms<=Date.now()&&Object.entries(flags).every(([k,v])=>x[k]===v)?x:null;}catch{return null;}};
  const current=(a,x)=>isDeepStrictEqual(grant(),a)&&isDeepStrictEqual(acceptance(a),x)&&!!readCurrentPermit();
  async function retain(tx,identity,kind,quantity,observed_at_ms,completed){
   const retained_at_ms=new Date((await tx.query('SELECT clock_timestamp() AS now')).rows[0].now).getTime(),body={...identity,kind,unit:'SEEDS',quantity,observed_at_ms,retained_at_ms,operation_completed_at_ms:completed,semantics:'INDEPENDENT_MODEL_ONLY_EXACT_WORK_TRANSFER_NO_OTHER_MOVEMENTS',actual_quantity:null,...flags};
   if(!qty(quantity)||!ms(observed_at_ms)||observed_at_ms>retained_at_ms)throw Error('MANUAL_MODEL_EFFECT_CLOCK');
   const record={...body,content_sha256:digest(body)},fact_id=manualModeledEffectFactIdV1(record);
   const r=await tx.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[fact_id,iso(retained_at_ms),source,JSON.stringify({type,payload:record})]);if(r.rowCount!==1)throw Error('MANUAL_MODEL_EFFECT_CONFLICT');
   const row=(await tx.query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[fact_id])).rows[0];if(row?.source!==source||row.record_json?.type!==type||!isDeepStrictEqual(row.record_json.payload,record)||new Date(row.occurred_at).getTime()!==retained_at_ms)throw Error('MANUAL_MODEL_EFFECT_RETENTION_MISMATCH');return record;
  }
  async function readOriginalWork(tx,x,p,g){
   const rows=(await tx.query("SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='manager/field-program/production-measure/v1' AND record_json->>'type'='field_program_note_v1' AND fact_id=$1",[x.work_id])).rows,y=rows[0]?.record_json?.payload,d=y?.work_draft,o=d?.autonomous_creation,mr=o?.manual_request,r=mr?.release,w=o?.conditional_window;
   if(rows.length!==1||!same(y,scope,keys.slice(0,4))||y.program_id!==scope.program_id||y.season_id!==scope.season_id||y.author_id!==actor||y.note_id!==x.work_id||new Date(rows[0].occurred_at).getTime()!==y.created_ts||d.work_id!==x.work_id||d.program_fact_id!==scope.program_fact_id||d.production_measure?.kind!=='SOWING'||d.action_authority!==false||!isDeepStrictEqual(y.autonomous_creation,o)||o.approval_ref!==consent.manual_work_request_approval_ref||mr.qualification_sha256!==x.request_qualification_sha256||mr.quantity_unit!=='SEEDS'||!qty(mr.requested_quantity)||mr.requested_quantity===0||!r||!w||!ms(r.released_at_ms)||x.accepted_at_ms<r.released_at_ms||x.accepted_at_ms<w.start_ms||x.accepted_at_ms>=w.end_ms||!assertRequestCurrent(g,p,x.work_id,o))return null;
   return {o,mr,r,w};
  }
  async function tick(){
   const a=grant(),x=a&&acceptance(a);if(!a||!x||run?.finished)return;
   const g=await readGrant('READ_FIELD_PROGRAM'),tx=await pool.connect();
   try{
    await tx.query('BEGIN');const prog=await currentProgram(tx,g);if(!prog||!current(a,x)){await tx.query('ROLLBACK');return;}
    const work=await readOriginalWork(tx,x,prog.p,g),material=await readMaterial(tx),human=await readHuman(tx),seed=await readSeed(tx);
    if(!work||!material||!human||!seed||!current(a,x)){await tx.query('ROLLBACK');return;}
    const {o,mr,r,w}=work,stock=material.rows.find(z=>z.candidate_id==='SOWING_REFERENCE'&&z.quantity_unit==='SEEDS'),capacity=human.rows.find(z=>z.kind==='SOWING'&&z.quantity_unit==='SEEDS');
    if(!stock||!capacity||!qty(stock.available_quantity)||stock.available_quantity<mr.requested_quantity||!Number.isFinite(capacity.throughput_quantity_per_hour)||capacity.throughput_quantity_per_hour<=0){await tx.query('ROLLBACK');return;}
    const end=Math.min(w.end_ms,mr.valid_until_ms,a.valid_until_ms,consent.valid_until_ms),needed=Math.ceil(mr.requested_quantity/capacity.throughput_quantity_per_hour*3600000),identity={scope,owner_actor_id:actor,work_id:x.work_id,request_qualification_sha256:x.request_qualification_sha256,manual_request_approval_ref:a.manual_request_approval_ref,effect_approval_ref:a.effect_approval_ref,source_ref:a.source_ref,source_version:a.source_version,operation_ref:a.operation_ref,resource_source_ref:o.resource_source_ref,seed_lot_code:seed.lot_code,seed_label_sha256:seed.original_sha256,seed_quality_source_sha256:r.seed_quality_source_sha256};
    if(!run){
     const now=Date.now();if(now<r.released_at_ms||now<w.start_ms||now+needed+2000>=end||needed>capacity.duration_ms){await tx.query('ROLLBACK');return;}
     // Durable before-observation is the execution fence: no restart or duplicate
     // operation can re-use this identity after uncertain progress.
     const prior=(await tx.query("SELECT fact_id FROM public.facts WHERE source=$1 AND record_json#>>'{payload,scope,tenant_id}'=$2 AND (record_json#>>'{payload,operation_ref}'=$3 OR record_json#>>'{payload,work_id}'=$4) LIMIT 4",[source,scope.tenant_id,a.operation_ref,x.work_id])).rows;
     if(prior.length){await tx.query('ROLLBACK');return;}
     const before=await retain(tx,identity,'STOCK_BEFORE',stock.available_quantity,now,null);
     if(!current(a,x))throw Error('MANUAL_MODEL_EFFECT_REVOKED');await tx.query('COMMIT');
     run={a,x,identity,before,quantity:mr.requested_quantity,started_at_ms:Date.now(),needed,end,finished:false};console.log('C_INDEPENDENT_MODELED_HUMAN_STARTED',JSON.stringify({work_id:x.work_id,program_fact_id:scope.program_fact_id,started_at_ms:run.started_at_ms,minimum_elapsed_ms:needed,stock_before:before.quantity,test_only:true,physical_execution:false}));return;
    }
    if(!isDeepStrictEqual(run.a,a)||!isDeepStrictEqual(run.x,x)||!isDeepStrictEqual(run.identity,identity)||run.quantity!==mr.requested_quantity||run.before.quantity!==stock.available_quantity||Date.now()>=run.end||!current(a,x)){await tx.query('ROLLBACK');return;}
    // Native observation has exact whole-second completion precision used by
    // the current manager input. Never record a second before real duration.
    const completed=Math.floor(Date.now()/1000)*1000;if(completed-run.started_at_ms<run.needed){await tx.query('ROLLBACK');return;}
    const observed=Date.now(),after=await retain(tx,identity,'STOCK_AFTER',stock.available_quantity-run.quantity,observed,completed),placed=await retain(tx,identity,'FIELD_SEED_PLACEMENT',run.quantity,Date.now(),completed);
    if(!current(a,x)||Date.now()>=run.end)throw Error('MANUAL_MODEL_EFFECT_REVOKED');await tx.query('COMMIT');
    run={...run,finished:true,completed,observations:[run.before,after,placed]};
    // The independent source may retain its own completed observation outside
    // the product process. Never reconstruct the source's custody from DB
    // rows after interruption. A missing/partial receipt remains unknown.
    if(retainIndependentCompletion)await retainIndependentCompletion(structuredClone(run));
    console.log('C_INDEPENDENT_MODELED_HUMAN_EFFECT_RETAINED',JSON.stringify({work_id:x.work_id,program_fact_id:scope.program_fact_id,operation_ref:a.operation_ref,completed_at:iso(completed),started_at_ms:run.started_at_ms,minimum_elapsed_ms:run.needed,stock_before:run.before.quantity,stock_after:after.quantity,placed_seeds:placed.quantity,source_facts:run.observations.map(z=>({kind:z.kind,fact_id:manualModeledEffectFactIdV1(z),sha256:z.content_sha256,retained_at_ms:z.retained_at_ms})),actual_quantity:null,test_only:true,physical_execution:false,action_authority:false}));
   }catch{await tx.query('ROLLBACK').catch(()=>{});}finally{tx.release();}
  }
  // Custody is independently re-read, not restored from the product database.
  // This only re-verifies a completed operation; tick's original durable
  // STOCK_BEFORE fence still prohibits executing anything again.
  const completedSource=()=>{
   try{
    const saved=readIndependentCompletion?structuredClone(readIndependentCompletion()):run;
    if(!saved?.finished||!current(saved.a,saved.x)||!same(saved.identity?.scope,scope)||saved.identity.owner_actor_id!==actor||
     saved.identity.work_id!==saved.x.work_id||saved.identity.request_qualification_sha256!==saved.x.request_qualification_sha256||
     saved.identity.manual_request_approval_ref!==saved.a.manual_request_approval_ref||saved.identity.effect_approval_ref!==saved.a.effect_approval_ref||
     saved.identity.source_ref!==saved.a.source_ref||saved.identity.source_version!==saved.a.source_version||saved.identity.operation_ref!==saved.a.operation_ref||
     !Array.isArray(saved.observations)||saved.observations.length!==3||!ms(saved.completed)||!ms(saved.started_at_ms)||!ms(saved.end)||
     !qty(saved.quantity)||saved.quantity===0||!ms(saved.needed)||saved.started_at_ms<saved.x.accepted_at_ms||saved.completed-saved.started_at_ms<saved.needed||saved.completed>=saved.end||
     saved.end>saved.a.valid_until_ms||saved.completed>Date.now())return null;
    const kinds=['STOCK_BEFORE','STOCK_AFTER','FIELD_SEED_PLACEMENT'];
    for(const k of kinds){
     const matches=saved.observations.filter(x=>x.kind===k),o=matches[0];if(matches.length!==1)return null;
     const {content_sha256,...body}=o;
     if(!hash(content_sha256)||digest(body)!==content_sha256||!isDeepStrictEqual(body,{...saved.identity,kind:k,unit:'SEEDS',quantity:o.quantity,observed_at_ms:o.observed_at_ms,retained_at_ms:o.retained_at_ms,operation_completed_at_ms:k==='STOCK_BEFORE'?null:saved.completed,semantics:'INDEPENDENT_MODEL_ONLY_EXACT_WORK_TRANSFER_NO_OTHER_MOVEMENTS',actual_quantity:null,...flags})||
       !qty(o.quantity)||!ms(o.observed_at_ms)||!ms(o.retained_at_ms)||o.observed_at_ms>o.retained_at_ms||o.retained_at_ms>Date.now())return null;
    }
    const [before,after,placed]=kinds.map(k=>saved.observations.find(o=>o.kind===k));
    if(!isDeepStrictEqual(saved.before,before)||before.quantity-after.quantity!==saved.quantity||placed.quantity!==saved.quantity||
       before.observed_at_ms<saved.x.accepted_at_ms||before.retained_at_ms>saved.completed||after.observed_at_ms<saved.completed||placed.observed_at_ms<saved.completed)return null;
    return saved;
   }catch{return null;}
  };
  const readCurrentPermitForEffect=async(_tx,s,work_id)=>{
   const saved=completedSource();if(!saved||!same(s,scope)||work_id!==saved.x.work_id)return null;
   return {...saved.identity,purpose:'READ_INDEPENDENT_MANUAL_MODELED_EFFECT_TEST_ONLY',status:'ACTIVE',valid_until_ms:Math.min(saved.a.valid_until_ms,consent.valid_until_ms,readCurrentPermit().valid_until_ms),...flags};
  };
  return {tick,ports:{readCurrentPermit:readCurrentPermitForEffect,async assertCurrent(tx,permit,rows){const saved=completedSource();if(!saved||!isDeepStrictEqual(await readCurrentPermitForEffect(tx,scope,permit.work_id),permit)||rows.length!==3||!saved.observations.every(x=>rows.some(y=>isDeepStrictEqual(x,y))))return false;for(const x of saved.observations){const row=(await tx.query('SELECT source,occurred_at,record_json FROM public.facts WHERE fact_id=$1',[manualModeledEffectFactIdV1(x)])).rows[0];if(row?.source!==source||row.record_json?.type!==type||!isDeepStrictEqual(row.record_json.payload,x)||new Date(row.occurred_at).getTime()!==x.retained_at_ms)return false;}return isDeepStrictEqual(completedSource(),saved);}},close(){closed=true;}};
 }
 return Object.freeze({mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,action_authority:false,prepare});
}
