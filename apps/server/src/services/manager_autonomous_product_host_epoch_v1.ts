// Finite, append-only TEST_ONLY host fencing. The real wall-clock lease is
// separate from simulated crop time. No consent is issued or extended here.
// All lease changes use the original field row lock; model journal writes can
// validate the same epoch inside that very lock. No actual action authority.
import {randomUUID} from 'node:crypto';
import {AsyncLocalStorage} from 'node:async_hooks';
import type {Pool,PoolClient} from 'pg';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {validModeledSeasonOperatingReferenceV1} from '../domain/program/manager_modeled_operating_reference_v1.js';
import type {AutonomousNativeScopeV1 as Scope} from '../auth/manager_autonomous_service_authority_v1.js';
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'] as const;
const same=(a:Scope,b:Scope)=>keys.every(k=>a?.[k]===b?.[k]&&typeof a?.[k]==='string'&&a[k].length>0);
const source='fop/autonomous/product-host-epoch/test-only/v1',type='fop_autonomous_product_host_epoch_test_only_v1';
// A private, per-live-consent local queue avoids our own original field
// lock acquisitions competing with each other. The durable field lock,
// transaction, epoch, lease and external-process checks remain mandatory.
export type ProductFieldWriteTurnV1={run:<T>(fn:()=>Promise<T>)=>Promise<T>};
export function createProductFieldWriteTurnV1():ProductFieldWriteTurnV1{
 let tail:Promise<void>=Promise.resolve();
 const context=new AsyncLocalStorage<{active:boolean}>();
 return Object.freeze({run<T>(fn:()=>Promise<T>){
  // A callback already in this turn must use its supplied transaction
  // and current epoch assertion; a nested renewal would self-deadlock.
  if(context.getStore()?.active)return Promise.reject(Error('PRODUCT_FIELD_WRITE_TURN_REENTRANT'));
  const next=tail.then(()=>{const token={active:true};return context.run(token,async()=>{try{return await fn();}finally{token.active=false;}});});
  tail=next.then(()=>{},()=>{});return next;
 }});
}
type Config={pool:Pool;scope:Scope;approval_ref:string;actor_id:string;valid_until_ms:number;lease_duration_ms:number;clock:()=>number;fieldWriteTurn?:ProductFieldWriteTurnV1;mode:'TEST_ONLY';source_lane:'SIMULATED_DEV_ONLY';isolated_database:true;external_sources_disabled:true;production_hold:true};
export type ProductHostEpochV1=typeof flags&{scope:Scope;approval_ref:string;actor_id:string;host_epoch_id:string;ordinal:number;acquired_at_ms:number;renewed_at_ms:number;lease_until_ms:number;valid_until_ms:number};
const need=(v:unknown,reason:string)=>{if(!v)throw Error(reason);};
const id=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const ms=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
// A terminal model economic reference, if present, uses the original
// product-consent readback integrity conditions. It is never authority.
export function validProductTrialModelCompletionReferenceV1(b:any,scope:Scope){
 const v=b?.model_completion_reference;
 return v===undefined||!!v&&b.event==='TERMINAL'&&b.reason==='MODEL_SEASON_COMPLETION_REFERENCE'&&!!b.consent.generic_harvest_approval_ref&&v.status==='MODEL_SEASON_COMPLETION_REFERENCE'&&/^([a-f0-9]{64})$/.test(v.modeled_completion_evidence_sha256??'')&&v.actual_harvest_kg===null&&v.actual_cost===null&&v.actual_revenue===null&&v.current_season_close_authority===false&&v.next_check_at_ms===null&&v.test_only===true&&v.physical_execution===false&&v.action_authority===false&&(v.modeled_operating_reference===undefined||validModeledSeasonOperatingReferenceV1(v.modeled_operating_reference,scope,v.modeled_completion_evidence_sha256,v.modeled_stored_dry_grain_kg));
}
const terminalReasons=['USER_STOP','PROGRAM_NOT_OPEN','APPROVAL_EXPIRED','AUTHORITY_REVOKED','AUTHORITY_REVOKED_OR_WINDOW_ENDED','VIRTUAL_SOURCE_EVENT_INVALID','VIRTUAL_EVENT_BACKLOG_LIMIT','VIRTUAL_RUNTIME_FAULT','TRIAL_RUNTIME_UNAVAILABLE','TRIAL_SERVICE_NOT_READY','TRIAL_HOST_CLOSED','MODEL_SEASON_COMPLETION_REFERENCE'];
type ConsentReadInput={scope:Scope;approval_ref:string;actor_id:string;valid_until_ms:number;now_ms:number};
// Recovery enumeration may distinguish an explicitly ended older grant;
// a missing/corrupt/ambiguous record must never be treated as ended.
// The same two deterministic original fact IDs are read atomically.
export async function readDurableProductConsentStateV1(c:Pick<PoolClient,'query'>,input:ConsentReadInput){
 const {scope,approval_ref:approval,actor_id,valid_until_ms:until,now_ms:now}=input,source='fop/autonomous/product-consent/test-only/v1',type='fop_autonomous_product_consent_test_only_v1';
 const consentId='fop_product_trial_'+digest([scope,approval,'CONSENT']),terminalId='fop_product_trial_'+digest([scope,approval,'TERMINAL']);
 const rows=(await c.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[[consentId,terminalId]])).rows;
 const consentRows=rows.filter(r=>r.fact_id===consentId),terminals=rows.filter(r=>r.fact_id===terminalId);
 need(consentRows.length===1&&terminals.length<=1&&rows.length===consentRows.length+terminals.length,'PRODUCT_DURABLE_CONSENT_NOT_CURRENT');
 const r=consentRows[0],p=r.record_json?.payload,b=p?.body,v=b?.consent;
 need(r.source===source&&r.record_json?.type===type&&b?.event==='CONSENT'&&p.event==='CONSENT'&&p.body_sha256===digest(b)&&p.approval_ref===approval&&v?.approval_ref===approval&&v.actor_id===actor_id&&same(v.scope,scope)&&keys.every(k=>p[k]===scope[k])&&v.test_only===true&&v.production_hold===true&&v.physical_execution===false&&v.valid_until_ms===until&&ms(now)&&now>=v.created_at_ms&&now<until,'PRODUCT_DURABLE_CONSENT_NOT_CURRENT');
 if(!terminals.length)return {status:'ACTIVE' as const,consent:v};
 const t=terminals[0],q=t.record_json?.payload,e=q?.body;
 need(b.reason===null&&b.model_completion_reference===undefined&&Number.isFinite(new Date(r.occurred_at).getTime())&&new Date(t.occurred_at).getTime()>=new Date(r.occurred_at).getTime()&&t.source===source&&t.record_json?.type===type&&q.event==='TERMINAL'&&e?.event==='TERMINAL'&&q.body_sha256===digest(e)&&q.approval_ref===approval&&keys.every(k=>q[k]===scope[k])&&digest(e.consent)===digest(v)&&terminalReasons.includes(e.reason)&&validProductTrialModelCompletionReferenceV1(e,scope),'PRODUCT_DURABLE_CONSENT_NOT_CURRENT');
 return {status:'TERMINAL' as const,consent:v};
}
export async function assertDurableProductConsentV1(c:Pick<PoolClient,'query'>,input:ConsentReadInput){
 const v=await readDurableProductConsentStateV1(c,input);
 need(v.status==='ACTIVE','PRODUCT_DURABLE_CONSENT_NOT_CURRENT');
 return v.consent;
}
export function createProductHostEpochV1(cfg:Config){
 need(cfg.mode==='TEST_ONLY'&&cfg.source_lane==='SIMULATED_DEV_ONLY'&&cfg.isolated_database===true&&cfg.external_sources_disabled===true&&cfg.production_hold===true&&process.env.NODE_ENV!=='production'&&same(cfg.scope,cfg.scope)&&id(cfg.approval_ref)&&id(cfg.actor_id)&&ms(cfg.valid_until_ms)&&ms(cfg.lease_duration_ms)&&cfg.lease_duration_ms>=3000&&cfg.lease_duration_ms<=60000,'PRODUCT_HOST_EPOCH_ISOLATION_REQUIRED');
 const scope=structuredClone(cfg.scope),approval=cfg.approval_ref,host_epoch_id='host-'+randomUUID(),until=cfg.valid_until_ms;
 const factId=(b:ProductHostEpochV1)=>'fop_product_host_epoch_'+digest([scope,approval,b.ordinal]);
 const qbase="source=$1 AND record_json->>'type'=$2 AND "+keys.map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+3)).join(' AND ')+" AND record_json#>>'{payload,approval_ref}'=$10",qp=[source,type,...keys.map(k=>scope[k]),approval];
 const consent=(c:Pick<PoolClient,'query'>)=>assertDurableProductConsentV1(c,{scope,approval_ref:approval,actor_id:cfg.actor_id,valid_until_ms:until,now_ms:cfg.clock()});
 const valid=(r:any):ProductHostEpochV1=>{const p=r?.record_json?.payload,b=p?.body as ProductHostEpochV1|undefined;if(!b||r.source!==source||r.record_json.type!==type||p.body_sha256!==digest(b)||r.fact_id!==factId(b)||!same(b.scope,scope)||!keys.every(k=>p[k]===scope[k])||p.approval_ref!==approval||b.approval_ref!==approval||b.actor_id!==cfg.actor_id||b.valid_until_ms!==until||!id(b.host_epoch_id)||!ms(b.ordinal)||b.ordinal<1||!ms(b.acquired_at_ms)||!ms(b.renewed_at_ms)||!ms(b.lease_until_ms)||b.acquired_at_ms>b.renewed_at_ms||b.renewed_at_ms>=b.lease_until_ms||b.lease_until_ms>until||b.test_only!==true||b.production_hold!==true||b.physical_execution!==false||b.action_authority!==false)throw Error('PRODUCT_HOST_EPOCH_INTEGRITY');return b;};
 const latest=async(c:Pick<PoolClient,'query'>)=>{const rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+qbase+" ORDER BY (record_json#>>'{payload,body,ordinal}')::int DESC LIMIT 2",qp)).rows;if(!rows.length)return null;const b=valid(rows[0]);if(rows.length===2){const a=valid(rows[1]);need(b.ordinal===a.ordinal+1&&b.renewed_at_ms>=a.renewed_at_ms&&(b.host_epoch_id===a.host_epoch_id?b.acquired_at_ms===a.acquired_at_ms&&b.lease_until_ms>=a.lease_until_ms:b.acquired_at_ms>=a.lease_until_ms),'PRODUCT_HOST_EPOCH_SEQUENCE');}return b;};
 const locked=<T>(fn:(c:PoolClient)=>Promise<T>)=>{const operation=async()=>{const c=await cfg.pool.connect();try{await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='5s'");const r=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE',keys.slice(0,4).map(k=>scope[k]));need(r.rows.length===1,'PRODUCT_HOST_EPOCH_FIELD_LOCK');const result=await fn(c);await c.query('COMMIT');return result;}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}};return cfg.fieldWriteTurn?cfg.fieldWriteTurn.run(operation):operation();};
 const append=async(c:PoolClient,b:ProductHostEpochV1)=>{const record={type,payload:{...scope,approval_ref:approval,body:b,body_sha256:digest(b)}};const result=await c.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),$2,$3::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[factId(b),source,JSON.stringify(record)]);need(result.rowCount===1,'PRODUCT_HOST_EPOCH_CAS');return b;};
 const currentIn=async(c:Pick<PoolClient,'query'>)=>{await consent(c);const v=await latest(c),now=cfg.clock();return !!v&&v.host_epoch_id===host_epoch_id&&v.renewed_at_ms<=now&&now<v.lease_until_ms;};
 return Object.freeze({host_epoch_id,
  claim:()=>locked(async c=>{await consent(c);const p=await latest(c),now=cfg.clock();if(!ms(now)||now>=until||p&&p.lease_until_ms>now)return null;return append(c,{...flags,scope,approval_ref:approval,actor_id:cfg.actor_id,host_epoch_id,ordinal:(p?.ordinal??0)+1,acquired_at_ms:now,renewed_at_ms:now,lease_until_ms:Math.min(until,now+cfg.lease_duration_ms),valid_until_ms:until});}),
  renew:(ownerCurrent?:()=>boolean,onDenied?:(code:string)=>void)=>locked(async c=>{
   // Diagnostics only. Never turn a failed renewal into an acquisition or retry.
   const denied=(code:string)=>{try{onDenied?.(code);}catch{/* no authority */}return false;};
   const own=()=>!ownerCurrent||ownerCurrent()===true;
   if(!own())return denied('HOST_OWNER_NOT_CURRENT_BEFORE_READ');
   await consent(c);
   // All changes to this epoch and consent share the original field lock.
   // Read the exact latest epoch once; recheck its finite lease immediately
   // before renewal, rather than assuming an earlier validity check holds
   // across a second potentially slow database read.
   const p=await latest(c);
   if(!own())return denied('HOST_OWNER_NOT_CURRENT_AFTER_READ');
   const now=cfg.clock();
   if(!p)return denied('HOST_EPOCH_MISSING');
   if(p.host_epoch_id!==host_epoch_id)return denied('HOST_EPOCH_REPLACED');
   if(!ms(now))return denied('HOST_CLOCK_INVALID');
   if(p.renewed_at_ms>now)return denied('HOST_CLOCK_BEFORE_RENEWAL');
   if(now>=p.lease_until_ms)return denied('HOST_LEASE_ELAPSED');
   const end=Math.min(until,now+cfg.lease_duration_ms);
   if(end<=p.lease_until_ms||p.lease_until_ms-now>cfg.lease_duration_ms/2)return true;
   await append(c,{...p,ordinal:p.ordinal+1,renewed_at_ms:now,lease_until_ms:end});
   need(own(),'PRODUCT_HOST_EPOCH_OWNER_REVOKED');
   need(cfg.clock()<p.lease_until_ms,'PRODUCT_HOST_EPOCH_EXPIRED_DURING_RENEWAL');
   return true;
  }),
  assertCurrent:async(c:Pick<PoolClient,'query'>)=>{if(!await currentIn(c))throw Error('PRODUCT_HOST_EPOCH_NOT_CURRENT');},
  assertOwner:async(c:Pick<PoolClient,'query'>)=>{const p=await latest(c);if(!p||p.host_epoch_id!==host_epoch_id)throw Error('PRODUCT_HOST_EPOCH_NOT_OWNER');},
  // Read-only results may continue after a lease expires or consent stops.
  readLatest:async()=>{const c=await cfg.pool.connect();try{return await latest(c);}finally{c.release();}}
 });
}


// Maintain the ORIGINAL finite durable epoch through long independent
// provider reads. No new owner, lease duration, clock or consent is issued.
// Stop waits for an already-running original renewal before terminal cleanup.
export function createProductHostEpochMaintenanceV1(input:{interval_ms:number;renewCurrent:()=>Promise<boolean>;onLost:()=>void}){
 if(!Number.isSafeInteger(input.interval_ms)||input.interval_ms<1000||input.interval_ms>10000)throw Error('PRODUCT_HOST_EPOCH_MAINTENANCE_INTERVAL_INVALID');
 let timer:ReturnType<typeof setInterval>|undefined,stopped=false,started=false,inFlight:Promise<boolean>|null=null,lastStarted=0;
 const halt=()=>{stopped=true;if(timer)clearInterval(timer);timer=undefined;};
 const pulse=():Promise<boolean>=>{
  if(stopped)return Promise.resolve(false);
  if(inFlight)return inFlight;
  lastStarted=performance.now();
  inFlight=(async()=>{
   let ok=false;try{ok=await input.renewCurrent();}catch{/* fail closed */}
   if(!ok&&!stopped){halt();input.onLost();}
   return ok&&!stopped;
  })().finally(()=>{inFlight=null;});
  return inFlight;
 };
 return {start(){if(started||stopped)throw Error('PRODUCT_HOST_EPOCH_MAINTENANCE_ALREADY_STARTED');started=true;lastStarted=performance.now();timer=setInterval(()=>void pulse(),input.interval_ms);timer.unref?.();},pulse,async cooperate(){if(stopped||!started)return false;if(inFlight)return inFlight;if(performance.now()-lastStarted>=input.interval_ms)return pulse();return true;},async stop(){halt();await inFlight?.catch(()=>false);}};
}
