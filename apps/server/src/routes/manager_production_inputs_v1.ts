// Bounded TEST_ONLY seasonal asset declarations. Reuses native field/season/facts;
// no updates to field area, Program, device registry, water rights or science.
import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import type {Pool,PoolClient} from 'pg';
import {z} from 'zod';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import {digest,sha256} from '../domain/field/soil_csv_p2_v1.js';
import {validManagerPolygonV1,managerBoundaryDerivedAreaM2V1} from '../domain/field/manager_polygon_v1.js';
import {calculateDeclaredWaterSupplyV1} from '../domain/field/declared_water_supply_v1.js';
const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(x=>Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x);
const label=z.string().trim().min(1).max(300).refine(x=>!/[\x00-\x1f\x7f]/.test(x));
const hex=z.string().regex(/^[a-f0-9]{64}$/);
const amount=z.number().finite().min(0).max(1e9);
const provenance=z.object({source_kind:z.enum(['MANAGER_DECLARATION','MANAGER_TRANSCRIPTION','RETAINED_ORIGINAL']),source_ref:label,source_date:day}).strict();
const original=z.object({name:label,media_type:z.enum(['application/pdf','image/jpeg','image/png','text/plain']),base64:z.string().max(87384).refine(x=>{const b=Buffer.from(x,'base64');return b.length>0&&b.length<=65536&&b.toString('base64')===x;})}).strict();
const arable=z.object({area_ha:amount.max(1000000),boundary_sha256:hex,provenance:provenance.extend({source_kind:z.enum(['MANAGER_DECLARATION','MANAGER_TRANSCRIPTION'])})}).strict();
const seed=z.object({crop_code:id,variety_name:label,supplier:label.nullable(),lot_code:label.nullable(),label_version:label.nullable(),maturity_system:label.nullable(),maturity_value:label.nullable(),provenance,original:original.nullable()}).strict().superRefine((v,c)=>{
 if((v.original!==null)!==(v.provenance.source_kind==='RETAINED_ORIGINAL')||(v.maturity_system===null)!==(v.maturity_value===null))c.addIssue({code:z.ZodIssueCode.custom,message:'SEED_SOURCE_OR_MATURITY_MISMATCH'});
});
const water=z.object({facility_ref:label.nullable(),water_source:label,flow_m3_per_h:amount.nullable(),operating_hours_per_day:z.number().finite().min(0).max(24).nullable(),covered_area_ha:amount.positive().nullable(),valid_from:day,valid_until:day,provenance:provenance.extend({source_kind:z.enum(['MANAGER_DECLARATION','MANAGER_TRANSCRIPTION']),source_ref:label.refine(x=>x.length<=200)})}).strict().refine(x=>x.valid_from<=x.valid_until);
const input=z.object({request_id:id,expected_fact_id:id.nullable(),correction_reason:label.nullable(),arable:arable.nullable(),seed:seed.nullable(),water:water.nullable()}).strict().superRefine((v,c)=>{
 if((v.expected_fact_id===null)!==(v.correction_reason===null)||v.expected_fact_id===null&&v.arable===null&&v.seed===null&&v.water===null)c.addIssue({code:z.ZodIssueCode.custom,message:'PRODUCTION_INPUT_REVISION_INVALID'});
});
type Input=z.infer<typeof input>;
const source='manager/production-inputs/v1',type='manager_production_inputs_v1';
const scope=(a:ManagerAuthorityV1)=>[a.tenant_id,a.project_id,a.group_id,a.field_id];
class Hold extends Error{constructor(readonly status:400|404|409,code:string){super(code);}}
function need(ok:unknown,code:string,status:400|404|409=409):asserts ok{if(!ok)throw new Hold(status,code);}
const originalHash=(v:Input)=>v.seed?.original?sha256(Buffer.from(v.seed.original.base64,'base64')):null;
const factId=(a:ManagerAuthorityV1,s:string,r:string)=>'asset_inputs_'+digest([...scope(a),s,r]);
async function bind(c:PoolClient,a:ManagerAuthorityV1,s:string,write:boolean){
 const f=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4'+(write?' FOR UPDATE':''),scope(a));
 need(f.rows.length===1,'NOT_FOUND',404);
 const q=await c.query('SELECT season_id,crop,start_date::text,end_date::text,status FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3'+(write?' FOR SHARE':''),[a.tenant_id,a.field_id,s]);
 need(q.rows.length===1,'NOT_FOUND',404);
 const season=q.rows[0];need(id.safeParse(season.crop).success&&day.safeParse(season.start_date).success&&day.safeParse(season.end_date).success&&season.start_date<=season.end_date&&['PLANNED','ACTIVE','CLOSED','COMPLETED'].includes(season.status),'PRODUCTION_INPUT_SEASON_INVALID');
 const p=await c.query('SELECT polygon_geojson_json FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2'+(write?' FOR SHARE':''),[a.tenant_id,a.field_id]);
 need(p.rows.length<=1,'PRODUCTION_INPUT_BOUNDARY_AMBIGUOUS');
 let geo=p.rows[0]?.polygon_geojson_json??null;if(typeof geo==='string')geo=JSON.parse(geo);
 need(geo===null||validManagerPolygonV1(geo),'PRODUCTION_INPUT_BOUNDARY_INVALID');
 const m2=geo===null?null:managerBoundaryDerivedAreaM2V1(geo);
 need(geo===null||m2!==null&&Number.isFinite(m2)&&m2>0,'PRODUCTION_INPUT_BOUNDARY_AREA_INVALID');
 const boundary=geo===null?null:{sha256:sha256(JSON.stringify({type:geo.type,coordinates:geo.coordinates})),estimated_area_ha:m2!/10000};
 return {season,boundary};
}
function validate(v:Input,b:Awaited<ReturnType<typeof bind>>){
 const today=new Date().toISOString().slice(0,10);
 for(const x of [v.arable,v.seed,v.water])need(!x||x.provenance.source_date<=today,'PRODUCTION_INPUT_SOURCE_DATE_INVALID',400);
 need(!v.seed||v.seed.crop_code===b.season.crop,'PRODUCTION_INPUT_CROP_MISMATCH',400);
 need(!v.arable||b.boundary&&v.arable.boundary_sha256===b.boundary.sha256,'PRODUCTION_INPUT_BOUNDARY_CHANGED');
 // A geometric estimate is not an authoritative upper bound on manager-reported arable area.
 if(v.water)need(v.water.valid_from<=b.season.end_date&&v.water.valid_until>=b.season.start_date,'PRODUCTION_INPUT_WATER_PERIOD_OUTSIDE_SEASON',400);
}
async function history(c:PoolClient,a:ManagerAuthorityV1,s:string){
 const q=await c.query("SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND record_json#>>'{payload,tenant_id}'=$3 AND record_json#>>'{payload,project_id}'=$4 AND record_json#>>'{payload,group_id}'=$5 AND record_json#>>'{payload,field_id}'=$6 AND record_json#>>'{payload,season_id}'=$7 ORDER BY occurred_at,fact_id LIMIT 21",[source,type,...scope(a),s]);
 need(q.rows.length<=20,'PRODUCTION_INPUT_HISTORY_LIMIT');
 let prev:string|null=null,prior=-Infinity;
 return q.rows.map(row=>{
  const p=row.record_json?.payload,v=input.safeParse(p?.intent),at=new Date(row.occurred_at).toISOString();
  need(p&&v.success&&id.safeParse(p.actor_id).success&&p.recorded_at===at&&Date.parse(at)>prior&&p.previous_fact_id===prev&&v.data.expected_fact_id===prev&&p.intent_sha256===digest(v.data)&&p.original_sha256===originalHash(v.data)&&row.fact_id===factId(a,s,v.data.request_id)&&p.test_only===true&&p.action_authority===false&&p.production_eligible===false,'PRODUCTION_INPUT_INTEGRITY');
  prior=Date.parse(at);prev=row.fact_id;
  return {fact_id:String(row.fact_id),occurred_at:at,actor_id:p.actor_id as string,previous_fact_id:p.previous_fact_id as string|null,intent:v.data,original_sha256:p.original_sha256 as string|null};
 });
}
export function registerManagerProductionInputsV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1){
 const path='/api/v1/manager/fields/:field_id/seasons/:season_id/production-inputs';
 const run=async(req:FastifyRequest,reply:FastifyReply,write:boolean)=>{
  reply.header('cache-control','no-store');
  const p=req.params as {field_id:string;season_id:string};
  if(!id.safeParse(p.field_id).success||!id.safeParse(p.season_id).success||Object.keys((req.query??{}) as object).length)return reply.code(400).send({ok:false,error:'INVALID_INPUT'});
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  const action=write?'WRITE_PRODUCTION_INPUTS':'READ_PRODUCTION_INPUTS';
  let c:PoolClient|undefined;
  try{
   const a=await authority.authorize(token,p.field_id,action);
   const check=()=>authority.assertCurrent(a,p.field_id,action);check();
   c=await pool.connect();await c.query(write?'BEGIN':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL lock_timeout='5s'");await c.query("SET LOCAL statement_timeout='15s'");
   const b=await bind(c,a,p.season_id,write),versions=await history(c,a,p.season_id),prev=versions.at(-1)??null;
   let result:unknown;
   if(write){
    const v=input.parse(req.body),fid=factId(a,p.season_id,v.request_id),old=versions.find(x=>x.fact_id===fid);
    if(old){need(old.actor_id===a.actor_id&&digest(old.intent)===digest(v),'PRODUCTION_INPUT_REQUEST_CONFLICT');result={fact_id:fid,idempotent_replay:true};}
    else{
     validate(v,b);need(versions.length<20,'PRODUCTION_INPUT_HISTORY_LIMIT');need((prev?.fact_id??null)===v.expected_fact_id,'PRODUCTION_INPUT_VERSION_CONFLICT');
     const now=new Date((await c.query('SELECT clock_timestamp() AS now')).rows[0].now).toISOString();need(!prev||Date.parse(now)>Date.parse(prev.occurred_at),'PRODUCTION_INPUT_CLOCK_NOT_ADVANCING');
     const payload={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,season_id:p.season_id,actor_id:a.actor_id,grant_source_ref:a.grant_source_ref,recorded_at:now,previous_fact_id:v.expected_fact_id,intent:v,intent_sha256:digest(v),original_sha256:originalHash(v),semantics:'MANAGER_DECLARED_SEASONAL_INPUTS_ONLY',test_only:true,action_authority:false,production_eligible:false};
     check();const saved=await c.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[fid,now,source,JSON.stringify({type,payload})]);need(saved.rowCount===1,'PRODUCTION_INPUT_REQUEST_CONFLICT');result={fact_id:fid,idempotent_replay:false};
    }
   }else{
    const w=prev?.intent.water;
    result={field_id:a.field_id,season:b.season,boundary:b.boundary,current:prev,versions,arable_boundary_current:prev?.intent.arable?prev.intent.arable.boundary_sha256===b.boundary?.sha256:null,arable_exceeds_boundary_estimate:prev?.intent.arable&&b.boundary&&prev.intent.arable.boundary_sha256===b.boundary.sha256?prev.intent.arable.area_ha>b.boundary.estimated_area_ha:null,seed_crop_current:prev?.intent.seed?prev.intent.seed.crop_code===b.season.crop:null,water_supply:w?calculateDeclaredWaterSupplyV1({flow_m3_per_h:w.flow_m3_per_h,operating_hours_per_day:w.operating_hours_per_day,covered_area_ha:w.covered_area_ha,source_label:w.provenance.source_ref}):null,semantics:'MANAGER_DECLARED_SEASONAL_INPUTS_ONLY',scientific_qualification:'NOT_ESTABLISHED',action_authority:false};
   }
   check();await c.query('COMMIT');if(!write)check();return reply.send({ok:true,test_only:true,production_eligible:false,item:result});
  }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});if(e instanceof ManagerAuthorityErrorV1||e instanceof Hold)return reply.code(e.status).send({ok:false,error:e.message});if(e instanceof z.ZodError)return reply.code(400).send({ok:false,error:'INVALID_INPUT'});req.log.error({sqlstate:(e as any)?.code??null},'production inputs transaction failed');return reply.code(503).send({ok:false,error:'PRODUCTION_INPUT_UNAVAILABLE'});}finally{c?.release();}
 };
 app.get(path,(req,reply)=>run(req,reply,false));
 app.post(path,{bodyLimit:100000},(req,reply)=>run(req,reply,true));
}
