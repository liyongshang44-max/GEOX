import type {Pool,PoolClient} from 'pg';
import type {FastifyInstance,FastifyReply,FastifyRequest} from 'fastify';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {ManagerAuthorityErrorV1,type ExternalRefV1,type ManagerAuthorizerV1,type ManagerAuthorityV1} from '../auth/manager_authority_v1.js';

import {listManagerProgramInputsV1,ProgramHoldV1,type ProgramFactV1} from '../domain/program/manager_field_program_v1.js';
import {managerOperatingSeasonReaderV1} from '../domain/program/manager_operating_season_reader_v1.js';
import {confirmedSeedBalanceV1,type OperatingSeasonV1} from '../domain/program/farm_confirmed_sowing_demand_v1.js';
import {sowingEffectiveDemandReaderV1,SowingAdoptionHoldV1} from '../domain/program/manager_sowing_adoption_v1.js';

const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const nullableRevision=id.nullable();
const relationInput=z.object({expected_revision:nullableRevision,second_read:z.boolean(),second_initial_write:z.boolean()}).strict()
 .refine(x=>!x.second_initial_write||x.second_read);
const stockInput=z.object({expected_revision:nullableRevision,farm_revision:id,warehouse_id:id,lot_id:id,
 net_available_seeds:z.number().int().safe().nonnegative()}).strict();
const quantity=z.number().int().safe().nonnegative();
const allocations=z.tuple([quantity,quantity]);
const allocationField=z.string().regex(/^field_customer_[a-f0-9]{32}$/);
const fieldPosition=z.string().regex(/^FIELD:field_customer_[a-f0-9]{32}$/);
const slot=z.union([z.enum(['UNALLOCATED','FIRST','SECOND']),fieldPosition]);
const extraAllocations=z.array(z.object({field_id:allocationField,seeds:quantity.positive()}).strict()).max(18)
 .refine(xs=>new Set(xs.map(x=>x.field_id)).size===xs.length);
const movement=z.object({expected_revision:id,farm_revision:id,plan_pin:id,warehouse_id:id,lot_id:id,
 from:slot,to:slot,seeds:quantity.positive()}).strict()
 .refine(x=>x.from!==x.to);
const externalRef=z.object({issuer:z.string().min(1).max(512),id,version:id}).strict();
const consumptionInput=z.object({expected_revision:id,farm_revision:id,voucher_ref:externalRef}).strict();
const usageVoucher=z.object({source_ref:externalRef,tenant_id:id,project_id:id,group_id:id,farm_id:id,
 field_id:id,program_id:id,program_fact_id:id,season_id:id,warehouse_id:id,lot_id:id,seeds:quantity.positive(),
 verified_by_actor_id:id,valid_until_ms:z.number().int().safe(),test_only:z.literal(true)}).strict();
type UsageVoucher=z.infer<typeof usageVoucher>;
const stockFact=stockInput.omit({expected_revision:true}).extend({allocated:allocations.optional(),additional_allocated:extraAllocations.optional(),movement:movement.optional(),consumption:usageVoucher.optional()})
 .refine(x=>{
  const sum=[...(x.allocated??[]),...(x.additional_allocated??[]).map(a=>a.seeds)].reduce((total,n)=>total+n,0);
  return Number.isSafeInteger(sum)&&sum<=x.net_available_seeds;
 });
const allocatedTotal=(x:Pick<Stock,'allocated'|'additional_allocated'>)=>
 (x.allocated??[]).reduce((sum,n)=>sum+n,0)+(x.additional_allocated??[]).reduce((sum,a)=>sum+a.seeds,0);
type Action='READ_SETUP'|'CONFIRM_FARM_DIRECTORY'|'REGISTER_SHARED_STOCK'|'READ_SHARED_SEED_STOCK'|'MOVE_SHARED_SEED_STOCK'|'POST_SHARED_SEED_CONSUMPTION';
export type FarmSetupCapabilityV1={action:Action;actor_id:string;tenant_id:string;farm_id:string;anchor:string;second:string;source_ref:ExternalRefV1;valid_until_ms:number};
type SeedCoveragePurposeV1='ALLOCATION'|'PLAN_GAP';
export type FarmPlanGapV1={field_count:number;season_start_date:string;season_end_date:string;crop:string;confirmed_required_seeds:number;net_available_seeds:number;gap_seeds:number};
export type FarmPlanGapReaderV1=(c:PoolClient,a:ManagerAuthorityV1,bearer:string,programId:string,programFactId:string)=>
 Promise<(FarmPlanGapV1&{valid_until_ms:number})|null>;
type SeedParticipantV1={allocation_admitted?:boolean;field_id:string;warehouse_id:string;lot_id:string;source_ref:ExternalRefV1;valid_until_ms:number};
export type ManagerIndependentFarmSetupV1={
 mode:'TEST_ONLY';workspace_name:string;
 farm_id:string;anchor:string;second:string;
 // Explicit per-action grant from local Owner governance; a land grant does not confer these actions.
 resolveCapability(a:ManagerAuthorityV1,action:Action):Promise<FarmSetupCapabilityV1|null>;
 resolveAdditionalSeedParticipants?(a:ManagerAuthorityV1,key:{warehouse_id:string;lot_id:string},purpose:SeedCoveragePurposeV1):SeedParticipantV1[];
 // Injected only by an independently authorized TEST_ONLY custody composition.
 // Never read voucher amounts, plan bindings, or trust flags from an HTTP body.
 resolveTrustedUsageVoucher?(a:ManagerAuthorityV1,ref:ExternalRefV1):Promise<unknown>;
 resolveAdditionalSeedConsumption?(a:ManagerAuthorityV1,voucher:Readonly<UsageVoucher>):{source_ref:ExternalRefV1;valid_until_ms:number}|null;
};
type Ownership={second_read:boolean;second_initial_write:boolean};
type Stock=z.infer<typeof stockFact>;
type Fact<T> ={ref:ExternalRefV1;value:T;written_at:string};
type Scope=Pick<ManagerAuthorityV1,'tenant_id'|'project_id'|'group_id'>;
const source='manager/independent-test-farm/setup/v1';
const key=(v:unknown)=>id.safeParse(v).success;
const hash=(xs:unknown)=>createHash('sha256').update(JSON.stringify(xs)).digest('hex');
const refSame=(a:ExternalRefV1,b:ExternalRefV1)=>a?.issuer===b?.issuer&&a?.id===b?.id&&a?.version===b?.version;
const scoped=(a:Scope,cfg:ManagerIndependentFarmSetupV1)=>[a.tenant_id,a.project_id,a.group_id,cfg.farm_id,cfg.anchor,cfg.second];
const denied=()=>new ManagerAuthorityErrorV1(403,'FARM_SETUP_AUTHORITY_DENIED');
class Hold extends Error {constructor(readonly status:400|409|404,code:string){super(code);}}
function validateConfig(cfg:ManagerIndependentFarmSetupV1){
 if(cfg.mode!=='TEST_ONLY'||typeof cfg.workspace_name!=='string'||!cfg.workspace_name.trim()||cfg.workspace_name.trim()!==cfg.workspace_name||cfg.workspace_name.length>128||/[\x00-\x1f]/.test(cfg.workspace_name)||![cfg.farm_id,cfg.anchor,cfg.second].every(key)||
   cfg.anchor===cfg.second)throw Error('FARM_SETUP_TEST_WORKSPACE_REQUIRED');
}
async function find<T>(pool:Pick<PoolClient,'query'>|Pick<Pool,'query'>,a:Scope,cfg:ManagerIndependentFarmSetupV1,kind:'RELATION'|'STOCK'):Promise<Fact<T>|null>{
 const ids=scoped(a,cfg);
 const q=await pool.query(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'='manager_independent_farm_setup_v1'
 AND record_json#>>'{payload,tenant_id}'=$2 AND record_json#>>'{payload,project_id}'=$3 AND record_json#>>'{payload,group_id}'=$4
 AND record_json#>>'{payload,farm_id}'=$5 AND record_json#>>'{payload,anchor}'=$6 AND record_json#>>'{payload,second}'=$7
 AND record_json#>>'{payload,kind}'=$8 ORDER BY occurred_at DESC,fact_id DESC LIMIT 2`,[source,...ids,kind]);
 if(!q.rows.length)return null;
 const [r,past]=q.rows, p=r.record_json?.payload;
 const ts=new Date(r.occurred_at).toISOString();
 const ok=kind==='RELATION'?typeof p?.value?.second_read==='boolean'&&typeof p?.value?.second_initial_write==='boolean'&&
   (!p.value.second_initial_write||p.value.second_read):stockFact.safeParse(p?.value).success&&
   !(p.value.additional_allocated??[]).some((x:{field_id:string})=>[cfg.anchor,cfg.second].includes(x.field_id));
 if(!ok||p.fact_id!==r.fact_id||p.written_at!==ts||p.previous!== (past?.fact_id??null)||
   past&&new Date(past.occurred_at).toISOString()>=ts)throw new Hold(409,'FARM_SETUP_FACT_CHAIN_CONFLICT');
 return {ref:{issuer:source,id:r.fact_id,version:r.fact_id},value:p.value as T,written_at:ts};
}
// Access revocation does not remove a registered field from the farm.
async function hasOtherRegisteredField(db:Pick<Pool,'query'>|Pick<PoolClient,'query'>,a:Scope,cfg:ManagerIndependentFarmSetupV1){
 const q=await db.query(`SELECT EXISTS(SELECT 1 FROM public.field_index_v1
  WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id NOT IN ($4,$5)) AS present`,
  [a.tenant_id,a.project_id,a.group_id,cfg.anchor,cfg.second]);
 if(q.rows.length!==1||typeof q.rows[0].present!=='boolean')throw new Error('FARM_REGISTERED_FIELD_COVERAGE_UNAVAILABLE');
 return q.rows[0].present as boolean;
}
export function independentFarmSetupReaderV1(pool:Pick<Pool,'query'>,cfg:ManagerIndependentFarmSetupV1){
 validateConfig(cfg);
 return {
  relation:(a:Scope)=>find<Ownership>(pool,a,cfg,'RELATION'),
  hasOtherRegisteredField:(a:Scope)=>hasOtherRegisteredField(pool,a,cfg),
  stock:async(a:Scope)=>{
   const land=await find<Ownership>(pool,a,cfg,'RELATION'),stock=await find<Stock>(pool,a,cfg,'STOCK');
   if(!land||!stock)return null; // the same fixed farm and two field IDs are still bound; permission revisions are independent
   return stock;
  }
 };
}
export function registerManagerIndependentFarmSetupV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,cfg:ManagerIndependentFarmSetupV1){
 validateConfig(cfg);
 const path='/api/v1/manager/fields/'+cfg.anchor+'/farm-setup';
 const gate=async(a:ManagerAuthorityV1,action:Action)=>{
  const g=await cfg.resolveCapability(a,action);
  if(!g||g.action!==action||g.actor_id!==a.actor_id||g.tenant_id!==a.tenant_id||g.farm_id!==cfg.farm_id||g.anchor!==cfg.anchor||g.second!==cfg.second||
     !g.source_ref?.issuer||!g.source_ref.id||!g.source_ref.version||!Number.isSafeInteger(g.valid_until_ms)||g.valid_until_ms<=Date.now())throw denied();
  return g;
 };
 const invoke=async(req:FastifyRequest,reply:FastifyReply,action:Action,fn:(c:PoolClient,a:ManagerAuthorityV1,check:()=>Promise<void>,bearer:string,setFinalCheck:(f:()=>Promise<void>)=>void)=>Promise<unknown>)=>{
  reply.header('cache-control','no-store');
  if(Object.keys((req.query??{}) as object).length)return reply.code(400).send({ok:false,error:'QUERY_INVALID'});
  const bearer=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
  if(!bearer)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  let c:PoolClient|undefined;
  try{
   const a=await authority.authorize(bearer,cfg.anchor,'READ_FIELD_GEOMETRY');
   const original=await gate(a,action);
   const check=async()=>{
    authority.assertCurrent(a,cfg.anchor,'READ_FIELD_GEOMETRY');
    const next=await authority.authorize(bearer,cfg.anchor,'READ_FIELD_GEOMETRY');
    if(next.actor_id!==a.actor_id||next.credential_ref!==a.credential_ref||next.tenant_id!==a.tenant_id||next.project_id!==a.project_id||next.group_id!==a.group_id||
     !refSame(original.source_ref,(await gate(next,action)).source_ref))throw denied();
   };
   c=await pool.connect();
   await c.query(action==='READ_SETUP'?'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY':'BEGIN');
   let finalMoveCheck:(()=>Promise<void>)|undefined;
   const item=await fn(c,a,check,bearer,f=>{finalMoveCheck=f;});await check();
   if(action==='MOVE_SHARED_SEED_STOCK'||action==='POST_SHARED_SEED_CONSUMPTION')await finalMoveCheck?.();
   await c.query('COMMIT');
   return reply.send({ok:true,test_only:true,production_eligible:false,action_authority:false,item});
  }catch(e){
   if(c)await c.query('ROLLBACK').catch(()=>{});
   if(e instanceof ManagerAuthorityErrorV1||e instanceof Hold||e instanceof ProgramHoldV1)return reply.code(e.status).send({ok:false,error:e.message});
   if(e instanceof z.ZodError)return reply.code(400).send({ok:false,error:'FARM_SETUP_INVALID'});
   return reply.code(503).send({ok:false,error:'FARM_SETUP_UNAVAILABLE'});
  }finally{c?.release();}
 };
 const lockFarm=async(c:PoolClient,a:Scope)=>{
  const f=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=ANY($4::text[]) ORDER BY field_id FOR UPDATE',
   [a.tenant_id,a.project_id,a.group_id,[cfg.anchor,cfg.second]]);
  if(f.rows.length!==2)throw new Hold(409,'FARM_SETUP_BOTH_FIELDS_REQUIRED');
 };
 const save=async(c:PoolClient,a:ManagerAuthorityV1,kind:'RELATION'|'STOCK',expected:string|null,value:Ownership|Stock,check:()=>Promise<void>)=>{
  const old=await find(c,a,cfg,kind);
  if((old?.ref.version??null)!==expected)throw new Hold(409,'FARM_SETUP_RELOAD_REQUIRED');
  const row=(await c.query('SELECT clock_timestamp() AS now')).rows[0];
  const ts=Math.max(new Date(row.now).getTime(),old?Date.parse(old.written_at)+1:0),written_at=new Date(ts).toISOString();
  const fact_id='farm_setup_'+hash([scoped(a,cfg),kind,expected,value,a.actor_id]);
  const payload={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,farm_id:cfg.farm_id,anchor:cfg.anchor,second:cfg.second,
   fact_id,previous:expected,kind,value,written_at,actor_id:a.actor_id};
  await check();
  const committed=await c.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',
   [fact_id,written_at,source,JSON.stringify({type:'manager_independent_farm_setup_v1',payload})]);
  if(committed.rows.length!==1)throw new Hold(409,'FARM_SETUP_RELOAD_REQUIRED');
  return {revision:fact_id};
 };
 // Read only confirmed, current program versions and one matching active/planned
 // operating period per field. A missing decision never means zero demand.
 const planGuard=async(bearer:string,a:ManagerAuthorityV1)=>{
  const grants=await Promise.all([cfg.anchor,cfg.second].map(field=>authority.authorize(bearer,field,'READ_FIELD_PROGRAM')));
  for(const g of grants){
   if(g.actor_id!==a.actor_id||g.credential_ref!==a.credential_ref||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id)throw denied();
   authority.assertCurrent(g,g.field_id!,'READ_FIELD_PROGRAM');
  }
  return grants;
 };
 const samePeriod=(a:OperatingSeasonV1,b:OperatingSeasonV1)=>
  a.crop===b.crop&&a.start_date===b.start_date&&a.end_date===b.end_date;
 const confirmedDemand=async(c:PoolClient,g:ManagerAuthorityV1,stock:Stock)=>{
   const {programs}=await listManagerProgramInputsV1(c,g);const rows:{p:ProgramFactV1;season:OperatingSeasonV1}[]=[];
   for(const p of programs){
    const season=await managerOperatingSeasonReaderV1(c)({...g,field_id:g.field_id!,season_id:p.payload.season_id});
    if(!season||!['ACTIVE','PLANNED'].includes(season.status))continue;
    rows.push({p,season});
   }
   if(rows.length!==1)return null;
   const {p,season}=rows[0], [current]=await sowingEffectiveDemandReaderV1(c)({...season,program_id:p.payload.program_id,warehouse_id:stock.warehouse_id,lot_id:stock.lot_id});
   if(!current||current.program_fact_id!==p.fact_id||current.warehouse_id!==stock.warehouse_id||current.lot_id!==stock.lot_id)return null;
   return {season,decision:current.decision_ref,count:current.required_seeds,program_id:p.payload.program_id,program_fact_id:p.fact_id};
 };
 type AdditionalDemandRead={field_id:string;name:string;confirmed_required_seeds:number|null;allocated_seeds:number};
 type EligibleAllocation={field_id:string;proof:NonNullable<Awaited<ReturnType<typeof confirmedDemand>>>;source_ref:ExternalRefV1;land_refs:ExternalRefV1[]};
 const participants=async(c:PoolClient,a:ManagerAuthorityV1,bearer:string,stock:Stock,period:OperatingSeasonV1,purpose:SeedCoveragePurposeV1)=>{
  const resolve=cfg.resolveAdditionalSeedParticipants;
  if(!resolve)return {rows:[],eligible:[],until:Infinity};
  const batch={warehouse_id:stock.warehouse_id,lot_id:stock.lot_id},potential=resolve(a,batch,purpose);
  if(!Array.isArray(potential)||potential.length>18||new Set(potential.map(x=>x.field_id)).size!==potential.length)throw denied();
  const rows:AdditionalDemandRead[]=[],eligible:EligibleAllocation[]=[];let until=Infinity;
  for(const p of potential){
   if(!key(p.field_id)||[cfg.anchor,cfg.second].includes(p.field_id)||!externalRef.safeParse(p.source_ref).success||
      p.warehouse_id!==batch.warehouse_id||p.lot_id!==batch.lot_id||!Number.isSafeInteger(p.valid_until_ms)||p.valid_until_ms<=Date.now())throw denied();
   try{
    const gs=await Promise.all((['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'] as const).map(action=>authority.authorize(bearer,p.field_id,action)));
    for(const g of gs){
     if(g.field_id!==p.field_id||g.actor_id!==a.actor_id||g.credential_ref!==a.credential_ref||g.mapping_version!==a.mapping_version||
        g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id)throw denied();
     authority.assertCurrent(g,g.field_id,g.action);
    }
    const local=await c.query('SELECT COALESCE(field_name,name) AS name FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',
     [a.tenant_id,a.project_id,a.group_id,p.field_id]);
    if(local.rows.length!==1||typeof local.rows[0].name!=='string')continue;
    // Not a projection of draft targets. Period, program fact and seed lot must all match.
    const d=await confirmedDemand(c,gs[1],stock).catch(e=>{
     if(e instanceof SowingAdoptionHoldV1||e instanceof ProgramHoldV1)return null;
     throw e;
    });
    const matched=d&&samePeriod(d.season,period)?d:null;
    rows.push({field_id:p.field_id,name:local.rows[0].name,confirmed_required_seeds:matched?.count??null,
     allocated_seeds:stock.additional_allocated?.find(x=>x.field_id===p.field_id)?.seeds??0});
    if(p.allocation_admitted===true&&matched)eligible.push({field_id:p.field_id,proof:matched,source_ref:p.source_ref,land_refs:gs.map(g=>g.grant_source_ref)});
    until=Math.min(until,p.valid_until_ms,...gs.map(g=>g.valid_until_ms));
   }catch(e){if(!(e instanceof ManagerAuthorityErrorV1&&e.status===403))throw e;}
  }
  if(hash(resolve(a,batch,purpose))!==hash(potential))throw denied();
  return {rows,eligible:eligible.sort((a,b)=>a.field_id.localeCompare(b.field_id)),until};
 };
 const demand=async(c:PoolClient,grants:ManagerAuthorityV1[],stock:Stock)=>{
  const result=await Promise.all(grants.map(g=>confirmedDemand(c,g,stock)));
  const [first,second]=result;
  if(!first||!second||!samePeriod(first.season,second.season))return null;
  return {plan_pin:hash([first,second].map(({season,decision,count})=>({season,decision,count}))),
   required:[first.count,second.count] as [number,number],period:first.season,anchor: first};
 };
 const coverage=async(c:PoolClient,a:ManagerAuthorityV1,bearer:string,stock:Stock,pins:NonNullable<Awaited<ReturnType<typeof demand>>>,lock=false,purpose:SeedCoveragePurposeV1='ALLOCATION')=>{
  // Registered membership cannot be inferred from the keeper's visible directory.
  // Lock the extra rows in the same transaction after locking the two original farm rows.
  const q=await c.query(`SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3
   AND field_id NOT IN ($4,$5) ORDER BY field_id LIMIT 19`+(lock?' FOR UPDATE':''),
   [a.tenant_id,a.project_id,a.group_id,cfg.anchor,cfg.second]);
  const all:string[]=q.rows.map(r=>r.field_id);
  const supplied=await participants(c,a,bearer,stock,pins.period,purpose);
  const covered=all.length<=18&&all.length===supplied.eligible.length&&all.every(f=>supplied.eligible.some(p=>p.field_id===f))&&
   (stock.additional_allocated??[]).every(r=>all.includes(r.field_id));
  const allocation_scope:'TWO_FIELD_FARM'|'AUTHORIZED_MULTI_FIELD'|'EXISTING_COMMITMENTS_ONLY'=covered?(all.length?'AUTHORIZED_MULTI_FIELD':'TWO_FIELD_FARM'):'EXISTING_COMMITMENTS_ONLY';
  return {...supplied,allocation_scope,plan_pin:covered&&all.length?hash([pins.plan_pin,supplied.eligible]):pins.plan_pin,
   movable:covered?supplied.eligible.map(f=>f.field_id):[]};
 };
 const toFarmPlanGap=(pins:NonNullable<Awaited<ReturnType<typeof demand>>>,range:Awaited<ReturnType<typeof coverage>>,stock:Stock):FarmPlanGapV1|null=>{
  const balance=range.allocation_scope==='EXISTING_COMMITMENTS_ONLY'?null:
   confirmedSeedBalanceV1([...pins.required,...range.eligible.map(f=>f.proof.count)].reduce((sum,n)=>sum+n,0),stock.net_available_seeds);
  return balance?{...balance,field_count:pins.required.length+range.eligible.length,
   season_start_date:pins.period.start_date,season_end_date:pins.period.end_date,crop:pins.period.crop}:null;
 };
 // No management/stock-write permission is needed to read an independently
 // approved batch. The same coverage and balance projection serves the keeper.
 const readConfirmedFarmPlanGap:FarmPlanGapReaderV1=async(c,plan,bearer,programId,programFactId)=>{
  if(plan.action!=='READ_FIELD_PROGRAM'||plan.field_id!==cfg.anchor)return null;
  const land=await authority.authorize(bearer,cfg.anchor,'READ_FIELD_GEOMETRY');
  if(land.actor_id!==plan.actor_id||land.credential_ref!==plan.credential_ref||land.mapping_version!==plan.mapping_version||
     land.tenant_id!==plan.tenant_id||land.project_id!==plan.project_id||land.group_id!==plan.group_id)throw denied();
  const read=await gate(land,'READ_SHARED_SEED_STOCK');
  const relation=await find<Ownership>(c,land,cfg,'RELATION'),stock=await find<Stock>(c,land,cfg,'STOCK');
  if(!relation?.value.second_read||!stock)return null;
  const grants=await planGuard(bearer,land),pins=await demand(c,grants,stock.value);
  if(!pins||pins.anchor.program_id!==programId||pins.anchor.program_fact_id!==programFactId)return null;
  const range=await coverage(c,land,bearer,stock.value,pins,false,'PLAN_GAP');
  if(range.allocation_scope!=='AUTHORIZED_MULTI_FIELD')return null;
  const summary=toFarmPlanGap(pins,range,stock.value);
  const fresh=await authority.authorize(bearer,cfg.anchor,'READ_FIELD_GEOMETRY');
  if(fresh.actor_id!==land.actor_id||fresh.credential_ref!==land.credential_ref||!refSame(fresh.grant_source_ref,land.grant_source_ref)||
     !refSame((await gate(fresh,'READ_SHARED_SEED_STOCK')).source_ref,read.source_ref))throw denied();
  authority.assertCurrent(plan,plan.field_id,plan.action);
  const valid_until_ms=Math.min(Date.now()+10000,plan.valid_until_ms,land.valid_until_ms,fresh.valid_until_ms,read.valid_until_ms,range.until,...grants.map(x=>x.valid_until_ms));
  return summary&&valid_until_ms>Date.now()?{...summary,valid_until_ms}:null;
 };
 app.get(path,(req,reply)=>invoke(req,reply,'READ_SETUP',async(c,a,_check,bearer)=>{
  const relation=await find<Ownership>(c,a,cfg,'RELATION');
  const stock=await find<Stock>(c,a,cfg,'STOCK');
  const rows=await c.query('SELECT field_id,COALESCE(field_name,name) name FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=ANY($4::text[])',
    [a.tenant_id,a.project_id,a.group_id,[cfg.anchor,cfg.second]]);
  const perm=async(action:Action)=>gate(a,action).then(()=>true,()=>false);
  const can_manage_fields=await perm('CONFIRM_FARM_DIRECTORY'), can_register_stock=await perm('REGISTER_SHARED_STOCK');
  let allocation:{farm_plan_gap:FarmPlanGapV1|null;plan_pin:string;required:[number,number];revision:string;warehouse_id:string;lot_id:string;allocated:[number,number];unallocated:number;net:number;valid_until_ms:number;allocation_scope:'TWO_FIELD_FARM'|'AUTHORIZED_MULTI_FIELD'|'EXISTING_COMMITMENTS_ONLY';eligible_additional_fields:(AdditionalDemandRead&{may_move:boolean})[];last_movement:Pick<z.infer<typeof movement>,'from'|'to'|'seeds'>|null}|null=null;
  if(relation?.value.second_read&&stock){
   try{
    const read=await gate(a,'READ_SHARED_SEED_STOCK'),write=await gate(a,'MOVE_SHARED_SEED_STOCK');
    const pins=await demand(c,await planGuard(bearer,a),stock.value);
    if(pins&&refSame(read.source_ref,(await gate(a,'READ_SHARED_SEED_STOCK')).source_ref)&&refSame(write.source_ref,(await gate(a,'MOVE_SHARED_SEED_STOCK')).source_ref)){
     const current=await planGuard(bearer,a);
     const eligible=await coverage(c,a,bearer,stock.value,pins);
     const valid_until_ms=Math.min(Date.now()+10000,a.valid_until_ms,read.valid_until_ms,write.valid_until_ms,eligible.until,...current.map(x=>x.valid_until_ms));
     const allocated=stock.value.allocated??[0,0];
     const last=stock.value.movement;
     const mayShow=(s:string)=>!s.startsWith('FIELD:')||eligible.rows.some(r=>'FIELD:'+r.field_id===s);
     const farm_plan_gap=toFarmPlanGap(pins,eligible,stock.value);
     if(valid_until_ms>Date.now())allocation={farm_plan_gap,plan_pin:eligible.plan_pin,required:pins.required,
      eligible_additional_fields:eligible.rows.map(r=>({...r,may_move:eligible.movable.includes(r.field_id)})),
      allocation_scope:eligible.allocation_scope,valid_until_ms,revision:stock.ref.version,warehouse_id:stock.value.warehouse_id,lot_id:stock.value.lot_id,allocated,
      unallocated:stock.value.net_available_seeds-allocatedTotal(stock.value),net:stock.value.net_available_seeds,last_movement:last&&mayShow(last.from)&&mayShow(last.to)?{from:last.from,to:last.to,seeds:last.seeds}:null};
    }
   }catch(e){if(!(e instanceof ManagerAuthorityErrorV1||e instanceof ProgramHoldV1))throw e;}
  }
  return {allocation,fields:[cfg.anchor,cfg.second].map(id=>rows.rows.find(r=>r.field_id===id)?.name??null),workspace:cfg.workspace_name,
   relation:relation?{revision:relation.ref.version,...relation.value}:null,
   stock:can_register_stock&&stock?{revision:stock.ref.version,warehouse_id:stock.value.warehouse_id,lot_id:stock.value.lot_id,net_available_seeds:stock.value.net_available_seeds,current:relation!==null}:null,
   can_manage_fields,can_register_stock};
 }));
 app.post(path+'/directory',{bodyLimit:2048},(req,reply)=>invoke(req,reply,'CONFIRM_FARM_DIRECTORY',async(c,a,check)=>{
  const b=relationInput.parse(req.body);await lockFarm(c,a);
  return save(c,a,'RELATION',b.expected_revision,{second_read:b.second_read,second_initial_write:b.second_initial_write},check);
 }));
 app.post(path+'/stock',{bodyLimit:4096},(req,reply)=>invoke(req,reply,'REGISTER_SHARED_STOCK',async(c,a,check)=>{
  const b=stockInput.parse(req.body);await lockFarm(c,a);
  const land=await find<Ownership>(c,a,cfg,'RELATION');
  if(land?.ref.version!==b.farm_revision)throw new Hold(409,'FARM_SETUP_RELOAD_REQUIRED');
  const old=await find<Stock>(c,a,cfg,'STOCK'),allocated=old?.value.allocated??[0,0] as [number,number];
  const additional=old?.value.additional_allocated??[],reserved=old?allocatedTotal(old.value):0;
  if(reserved>b.net_available_seeds||
     reserved>0&&(old?.value.warehouse_id!==b.warehouse_id||old?.value.lot_id!==b.lot_id))throw new Hold(409,'FARM_STOCK_ALLOCATIONS_MUST_BE_RECONCILED');
  return save(c,a,'STOCK',b.expected_revision,{warehouse_id:b.warehouse_id,lot_id:b.lot_id,net_available_seeds:b.net_available_seeds,farm_revision:b.farm_revision,allocated,...(additional.length?{additional_allocated:additional}:{})},check);
 }));
 app.post(path+'/allocation',{bodyLimit:2048},(req,reply)=>invoke(req,reply,'MOVE_SHARED_SEED_STOCK',async(c,a,check,bearer,setFinalCheck)=>{
  const b=movement.parse(req.body);
  const r=await gate(a,'READ_SETUP'),s=await gate(a,'READ_SHARED_SEED_STOCK');
  const guards=await planGuard(bearer,a);
  await lockFarm(c,a);
  const relation=await find<Ownership>(c,a,cfg,'RELATION'),stock=await find<Stock>(c,a,cfg,'STOCK');
  if(!relation?.value.second_read||!stock||relation.ref.version!==b.farm_revision||stock.ref.version!==b.expected_revision||
     stock.value.warehouse_id!==b.warehouse_id||stock.value.lot_id!==b.lot_id)throw new Hold(409,'FARM_STOCK_RELOAD_REQUIRED');
  const validateMove=async(g:ManagerAuthorityV1[],lock=false)=>{
   const pins=await demand(c,g,stock.value);
   if(!pins)throw new Hold(409,'FARM_STOCK_DEMAND_RECHECK_REQUIRED');
   const range=await coverage(c,a,bearer,stock.value,pins,lock);
   const extra=[b.from,b.to].filter(p=>p.startsWith('FIELD:')).map(p=>p.slice(6));
   if(range.allocation_scope==='EXISTING_COMMITMENTS_ONLY'&&(b.from==='UNALLOCATED'||extra.length))
    throw new Hold(409,'FARM_STOCK_ADDITIONAL_FIELDS_REQUIRE_COVERAGE');
   if(extra.some(f=>!range.movable.includes(f))||range.until<=Date.now())throw denied();
   if(range.plan_pin!==b.plan_pin)throw new Hold(409,'FARM_STOCK_DEMAND_RECHECK_REQUIRED');
   return {pins,range};
  };
  const {pins,range}=await validateMove(guards,true);
  const amount:[number,number]=[...(stock.value.allocated??[0,0])];
  const extra=new Map((stock.value.additional_allocated??[]).map(x=>[x.field_id,x.seeds]));
  const free=stock.value.net_available_seeds-allocatedTotal(stock.value);
  const position=(p:string):[number,number]=>p==='FIRST'?[amount[0],pins.required[0]]:p==='SECOND'?[amount[1],pins.required[1]]:
   [extra.get(p.slice(6))??0,range.eligible.find(x=>x.field_id===p.slice(6))?.proof.count??0];
  const [balance,required]=position(b.from);
  const releasable=b.from==='UNALLOCATED'?free:Math.max(0,balance-required);
  if(b.seeds>releasable)throw new Hold(409,'FARM_STOCK_AVAILABLE_BALANCE_CHANGED');
  const revise=(p:string,delta:number)=>{
   if(p==='FIRST')amount[0]+=delta;
   else if(p==='SECOND')amount[1]+=delta;
   else if(p.startsWith('FIELD:'))extra.set(p.slice(6),(extra.get(p.slice(6))??0)+delta);
  };
  revise(b.from,-b.seeds);revise(b.to,b.seeds);
  const additional_allocated=[...extra].filter(([,seeds])=>seeds>0).sort(([a],[b])=>a.localeCompare(b)).map(([field_id,seeds])=>({field_id,seeds}));
  const recheck=async()=>{
   await check();
   if(!refSame(r.source_ref,(await gate(a,'READ_SETUP')).source_ref)||!refSame(s.source_ref,(await gate(a,'READ_SHARED_SEED_STOCK')).source_ref))throw denied();
   const live=await planGuard(bearer,a);
   if(!live.every((g,i)=>refSame(g.grant_source_ref,guards[i].grant_source_ref)))throw denied();
   await validateMove(live);
  };
  setFinalCheck(recheck);
  const {consumption:_consumption,...previous}=stock.value;
  return save(c,a,'STOCK',b.expected_revision,{...previous,farm_revision:b.farm_revision,allocated:amount,additional_allocated,movement:b},recheck);
 }));
 if(cfg.resolveTrustedUsageVoucher)app.post(path+'/stock-consumption',{bodyLimit:2048},(req,reply)=>invoke(req,reply,'POST_SHARED_SEED_CONSUMPTION',async(c,a,check,bearer,setFinalCheck)=>{
  const b=consumptionInput.parse(req.body);
  await lockFarm(c,a);
  const readVoucher=async()=>{
   const v=usageVoucher.safeParse(await cfg.resolveTrustedUsageVoucher!(a,b.voucher_ref));
   if(!v.success)throw denied();
   const x=v.data;
   if(!refSame(x.source_ref,b.voucher_ref)||x.valid_until_ms<=Date.now()||x.verified_by_actor_id===a.actor_id||
     x.tenant_id!==a.tenant_id||x.project_id!==a.project_id||x.group_id!==a.group_id||
     x.farm_id!==cfg.farm_id)throw denied();
   return x;
  };
  const voucher=await readVoucher(),isAdditional=![cfg.anchor,cfg.second].includes(voucher.field_id);
  const thirdPermit=()=>{
   const p=cfg.resolveAdditionalSeedConsumption?.(a,structuredClone(voucher));
   if(!p||!externalRef.safeParse(p.source_ref).success||!Number.isSafeInteger(p.valid_until_ms)||p.valid_until_ms<=Date.now())throw denied();
   return p;
  };
  const permission=isAdditional?thirdPermit():null;
  if(isAdditional){
   const rows=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE',
    [a.tenant_id,a.project_id,a.group_id,voucher.field_id]);
   if(rows.rows.length!==1)throw denied();
  }
  const relation=await find<Ownership>(c,a,cfg,'RELATION'),stock=await find<Stock>(c,a,cfg,'STOCK');
  if(!relation?.value.second_read||!stock||relation.ref.version!==b.farm_revision)throw new Hold(409,'FARM_STOCK_RELOAD_REQUIRED');
  const checkPlan=async()=>{
   const g=await authority.authorize(bearer,voucher.field_id,'READ_FIELD_PROGRAM');
   authority.assertCurrent(g,voucher.field_id,'READ_FIELD_PROGRAM');
   if(g.field_id!==voucher.field_id||g.actor_id!==a.actor_id||g.credential_ref!==a.credential_ref||
      g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id)throw denied();
   const {programs}=await listManagerProgramInputsV1(c,g);
   if(!programs.some(p=>p.fact_id===voucher.program_fact_id&&p.payload.program_id===voucher.program_id&&p.payload.season_id===voucher.season_id))
    throw new Hold(409,'FARM_STOCK_VOUCHER_PLAN_CHANGED');
   return g.grant_source_ref;
  };
  const planGrant=await checkPlan();
  const recheck=async()=>{
   await check();
   if(hash(await readVoucher())!==hash(voucher)||!refSame(planGrant,await checkPlan()))throw denied();
   if(permission&&!refSame(permission.source_ref,thirdPermit().source_ref))throw denied();
  };
  setFinalCheck(recheck);
  const past=await c.query(`SELECT fact_id,record_json#>'{payload,value,consumption}' AS voucher
   FROM public.facts WHERE source=$1 AND record_json->>'type'='manager_independent_farm_setup_v1'
   AND record_json#>>'{payload,tenant_id}'=$2 AND record_json#>>'{payload,project_id}'=$3 AND record_json#>>'{payload,group_id}'=$4
   AND record_json#>>'{payload,farm_id}'=$5 AND record_json#>>'{payload,anchor}'=$6 AND record_json#>>'{payload,second}'=$7
   AND record_json#>>'{payload,kind}'='STOCK'
   AND record_json#>>'{payload,value,consumption,source_ref,issuer}'=$8
   AND record_json#>>'{payload,value,consumption,source_ref,id}'=$9 LIMIT 2`,[source,...scoped(a,cfg),voucher.source_ref.issuer,voucher.source_ref.id]);
  if(past.rows.length){
   if(isAdditional&&(stock.value.warehouse_id!==voucher.warehouse_id||stock.value.lot_id!==voucher.lot_id))
    throw new Hold(409,'FARM_STOCK_RELOAD_REQUIRED');
   if(past.rows.length!==1||hash(usageVoucher.parse(past.rows[0].voucher))!==hash(voucher))
    throw new Hold(409,'FARM_STOCK_VOUCHER_CONFLICT');
   return {revision:stock.ref.version,posted_revision:past.rows[0].fact_id,replayed:true};
  }
  if(stock.ref.version!==b.expected_revision||stock.value.warehouse_id!==voucher.warehouse_id||stock.value.lot_id!==voucher.lot_id)
   throw new Hold(409,'FARM_STOCK_RELOAD_REQUIRED');
  const allocated:[number,number]=[...(stock.value.allocated??[0,0])];
  const index=voucher.field_id===cfg.anchor?0:1;
  let additional_allocated=stock.value.additional_allocated??[];
  const reserved=isAdditional?additional_allocated.find(x=>x.field_id===voucher.field_id)?.seeds??0:allocated[index];
  if(voucher.seeds>reserved||voucher.seeds>stock.value.net_available_seeds)
   throw new Hold(409,'FARM_STOCK_AVAILABLE_BALANCE_CHANGED');
  if(isAdditional)additional_allocated=additional_allocated.map(x=>x.field_id===voucher.field_id?{...x,seeds:x.seeds-voucher.seeds}:x).filter(x=>x.seeds>0);
  else allocated[index]-=voucher.seeds;
  const {movement:_movement,consumption:_consumption,...previous}=stock.value;
  const out=await save(c,a,'STOCK',b.expected_revision,{...previous,allocated,additional_allocated,farm_revision:b.farm_revision,
   net_available_seeds:stock.value.net_available_seeds-voucher.seeds,consumption:voucher},recheck);
  return {...out,posted_revision:out.revision,replayed:false};
 }));
 return readConfirmedFarmPlanGap;
}
