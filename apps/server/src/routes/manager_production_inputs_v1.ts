// Bounded TEST_ONLY seasonal asset declarations. Reuses native field/season/facts;
// no updates to field area, Program, device registry, water rights or science.
import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import type {Pool,PoolClient} from 'pg';
import {z} from 'zod';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import {digest,sha256} from '../domain/field/soil_csv_p2_v1.js';
import {validManagerPolygonV1,managerBoundaryDerivedAreaM2V1} from '../domain/field/manager_polygon_v1.js';
import {calculateDeclaredWaterSupplyV1} from '../domain/field/declared_water_supply_v1.js';
import {previewLocalSeedLabelImageV1,MAX_SEED_LABEL_IMAGE_BYTES_V1,validateSeedLabelImageV1} from '../domain/field/manager_seed_label_preview_v1.js';
const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(x=>Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x);
const label=z.string().trim().min(1).max(300).refine(x=>!/[\x00-\x1f\x7f]/.test(x));
const hex=z.string().regex(/^[a-f0-9]{64}$/);
const amount=z.number().finite().min(0).max(1e9);
const provenance=z.object({source_kind:z.enum(['MANAGER_DECLARATION','MANAGER_TRANSCRIPTION','RETAINED_ORIGINAL']),source_ref:label,source_date:day}).strict();
const original=z.object({name:label,media_type:z.enum(['application/pdf','image/jpeg','image/png','text/plain']),base64:z.string().max(87384).refine(x=>{const b=Buffer.from(x,'base64');return b.length>0&&b.length<=65536&&b.toString('base64')===x;})}).strict();
// Large evidence is admitted only for seasonal seed photographs; every other document retains its former 64 KiB cap.
const seedOriginal=z.object({name:label,media_type:z.enum(['application/pdf','image/jpeg','image/png','text/plain']),base64:z.string().max(4*Math.ceil(MAX_SEED_LABEL_IMAGE_BYTES_V1/3)).refine(x=>{const b=Buffer.from(x,'base64');return b.length>0&&b.toString('base64')===x;})}).strict().superRefine((v,c)=>{
 const b=Buffer.from(v.base64,'base64');
 if(b.length<=65536)return;
 try{if(v.media_type!=='image/jpeg'&&v.media_type!=='image/png')throw Error();validateSeedLabelImageV1(b,v.media_type);}catch{c.addIssue({code:z.ZodIssueCode.custom,message:'SEED_PHOTO_ORIGINAL_INVALID'});}
});
const labelPreview=z.object({mode:z.literal('PREVIEW_SEED_LABEL'),original:seedOriginal.refine(x=>x.media_type==='image/png'||x.media_type==='image/jpeg')}).strict();
const arable=z.object({area_ha:amount.max(1000000),boundary_sha256:hex,provenance:provenance.extend({source_kind:z.enum(['MANAGER_DECLARATION','MANAGER_TRANSCRIPTION'])})}).strict();
const seed=z.object({crop_code:id,variety_name:label,supplier:label.nullable(),lot_code:label.nullable(),label_version:label.nullable(),maturity_system:label.nullable(),maturity_value:label.nullable(),provenance:provenance.extend({source_date:day.nullable()}),original:seedOriginal.nullable()}).strict().superRefine((v,c)=>{
 if((v.original!==null)!==(v.provenance.source_kind==='RETAINED_ORIGINAL')||(v.maturity_system===null)!==(v.maturity_value===null))c.addIssue({code:z.ZodIssueCode.custom,message:'SEED_SOURCE_OR_MATURITY_MISMATCH'});
 // Missing document date is admissible only for a real retained seed photograph.
 // Actual receipt/retention time is the existing server-recorded occurred_at;
 // never substitute it for the unknown date printed on the original.
 if(v.provenance.source_date===null){
  try{if(v.provenance.source_kind!=='RETAINED_ORIGINAL'||!v.original||!['image/jpeg','image/png'].includes(v.original.media_type))throw Error();validateSeedLabelImageV1(Buffer.from(v.original.base64,'base64'),v.original.media_type as 'image/jpeg'|'image/png');}
  catch{c.addIssue({code:z.ZodIssueCode.custom,message:'UNDATED_SEED_PHOTO_ORIGINAL_REQUIRED'});}
 }
});
const water=z.object({facility_ref:label.nullable(),water_source:label,flow_m3_per_h:amount.nullable(),operating_hours_per_day:z.number().finite().min(0).max(24).nullable(),covered_area_ha:amount.positive().nullable(),valid_from:day,valid_until:day,provenance:provenance.extend({source_kind:z.enum(['MANAGER_DECLARATION','MANAGER_TRANSCRIPTION']),source_ref:label.refine(x=>x.length<=200)})}).strict().refine(x=>x.valid_from<=x.valid_until);
const input=z.object({request_id:id,expected_fact_id:id.nullable(),correction_reason:label.nullable(),arable:arable.nullable(),seed:seed.nullable(),water:water.nullable(),long_term_archive_fact_id:id.nullable().optional()}).strict().superRefine((v,c)=>{
 if((v.expected_fact_id===null)!==(v.correction_reason===null)||v.expected_fact_id===null&&v.arable===null&&v.seed===null&&v.water===null&&!v.long_term_archive_fact_id)c.addIssue({code:z.ZodIssueCode.custom,message:'PRODUCTION_INPUT_REVISION_INVALID'});
});
type Input=z.infer<typeof input>;
const source='manager/production-inputs/v1',type='manager_production_inputs_v1';
const scope=(a:ManagerAuthorityV1)=>[a.tenant_id,a.project_id,a.group_id,a.field_id];
class Hold extends Error{constructor(readonly status:400|404|409,code:string){super(code);}}
function need(ok:unknown,code:string,status:400|404|409=409):asserts ok{if(!ok)throw new Hold(status,code);}
const originalHash=(v:Input)=>v.seed?.original?sha256(Buffer.from(v.seed.original.base64,'base64')):null;
const factId=(a:ManagerAuthorityV1,s:string,r:string)=>'asset_inputs_'+digest([...scope(a),s,r]);
async function bindLand(c:PoolClient,a:ManagerAuthorityV1,write:boolean){
 const f=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4'+(write?' FOR UPDATE':''),scope(a));
 need(f.rows.length===1,'NOT_FOUND',404);
 const p=await c.query('SELECT polygon_geojson_json FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2'+(write?' FOR SHARE':''),[a.tenant_id,a.field_id]);
 need(p.rows.length<=1,'PRODUCTION_INPUT_BOUNDARY_AMBIGUOUS');
 let geo=p.rows[0]?.polygon_geojson_json??null;if(typeof geo==='string')geo=JSON.parse(geo);
 need(geo===null||validManagerPolygonV1(geo),'PRODUCTION_INPUT_BOUNDARY_INVALID');
 const m2=geo===null?null:managerBoundaryDerivedAreaM2V1(geo);
 need(geo===null||m2!==null&&Number.isFinite(m2)&&m2>0,'PRODUCTION_INPUT_BOUNDARY_AREA_INVALID');
 return geo===null?null:{sha256:sha256(JSON.stringify({type:geo.type,coordinates:geo.coordinates})),estimated_area_ha:m2!/10000};
}
async function bind(c:PoolClient,a:ManagerAuthorityV1,s:string,write:boolean){
 const boundary=await bindLand(c,a,write);
 const q=await c.query('SELECT season_id,crop,start_date::text,end_date::text,status FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3'+(write?' FOR SHARE':''),[a.tenant_id,a.field_id,s]);
 need(q.rows.length===1,'NOT_FOUND',404);
 const season=q.rows[0];need(id.safeParse(season.crop).success&&day.safeParse(season.start_date).success&&day.safeParse(season.end_date).success&&season.start_date<=season.end_date&&['PLANNED','ACTIVE','CLOSED','COMPLETED'].includes(season.status),'PRODUCTION_INPUT_SEASON_INVALID');
 return {season,boundary};
}
function validate(v:Input,b:Awaited<ReturnType<typeof bind>>){
 const today=new Date().toISOString().slice(0,10);
 for(const x of [v.arable,v.seed,v.water])need(!x||x.provenance.source_date===null||x.provenance.source_date<=today,'PRODUCTION_INPUT_SOURCE_DATE_INVALID',400);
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

// Long-lived field declarations, independent of any season or Program.
// Documents support a declaration, not legal entitlement, surveyed accuracy,
// shared-farm allocation, measured water availability or execution authority.
const archiveSource='manager/field-asset-archive/v1',archiveType='manager_field_asset_archive_v1';
const documentary=z.object({provenance,original:original.nullable()}).strict().superRefine((v,c)=>{
 if((v.original!==null)!==(v.provenance.source_kind==='RETAINED_ORIGINAL'))c.addIssue({code:z.ZodIssueCode.custom,message:'ARCHIVE_DOCUMENT_SOURCE_MISMATCH'});
});
const tenure=z.object({use_kind:z.enum(['OWNED','LEASED','OTHER','UNKNOWN']),reference:label.nullable(),valid_from:day.nullable(),valid_until:day.nullable(),document:documentary}).strict().refine(x=>!x.valid_from||!x.valid_until||x.valid_from<=x.valid_until);
const survey=z.object({boundary_sha256:hex,method:z.enum(['GIS_IMPORT','CADASTRAL_RECORD','HAND_DRAWN','GNSS','RTK','OTHER','UNKNOWN']),survey_date:day.nullable(),reported_accuracy_m:amount.nullable(),document:documentary}).strict();
const waterFacility=z.object({facility_ref:id,water_source:label,flow_m3_per_h:amount.nullable(),permit_ref:label.nullable(),reported_quota_m3:amount.nullable(),quota_period_start:day.nullable(),quota_period_end:day.nullable(),valid_from:day.nullable(),valid_until:day.nullable(),document:documentary}).strict().superRefine((v,c)=>{
 if(v.valid_from&&v.valid_until&&v.valid_from>v.valid_until||v.reported_quota_m3!==null&&(!v.quota_period_start||!v.quota_period_end)||v.quota_period_start&&v.quota_period_end&&v.quota_period_start>v.quota_period_end||(v.quota_period_start===null)!==(v.quota_period_end===null))c.addIssue({code:z.ZodIssueCode.custom,message:'ARCHIVE_WATER_PERIOD_INVALID'});
});
const archiveInput=z.object({request_id:id,expected_fact_id:id.nullable(),correction_reason:label.nullable(),land_use:tenure.nullable(),boundary_survey:survey.nullable(),arable:arable.nullable(),water_facilities:z.array(waterFacility).max(8).nullable()}).strict().superRefine((v,c)=>{
 const docs=[v.land_use?.document,v.boundary_survey?.document,...(v.water_facilities??[]).map(x=>x.document)];
 const bytes=docs.reduce((n,d)=>n+(d?.original?Buffer.from(d.original.base64,'base64').length:0),0);
 if((v.expected_fact_id===null)!==(v.correction_reason===null)||v.expected_fact_id===null&&v.land_use===null&&v.boundary_survey===null&&v.arable===null&&v.water_facilities===null||bytes>65536||v.water_facilities&&new Set(v.water_facilities.map(x=>x.facility_ref)).size!==v.water_facilities.length)c.addIssue({code:z.ZodIssueCode.custom,message:'ARCHIVE_REVISION_INVALID'});
});
type ArchiveInput=z.infer<typeof archiveInput>;
const archiveFactId=(a:ManagerAuthorityV1,r:string)=>'asset_archive_'+digest([...scope(a),r]);
const archiveHashes=(v:ArchiveInput)=>({land_use:v.land_use?.document.original?sha256(Buffer.from(v.land_use.document.original.base64,'base64')):null,boundary_survey:v.boundary_survey?.document.original?sha256(Buffer.from(v.boundary_survey.document.original.base64,'base64')):null,water_facilities:v.water_facilities?.map(w=>({facility_ref:w.facility_ref,original_sha256:w.document.original?sha256(Buffer.from(w.document.original.base64,'base64')):null}))??null});
async function archiveHistory(c:PoolClient,a:ManagerAuthorityV1){
 const q=await c.query("SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND record_json#>>'{payload,tenant_id}'=$3 AND record_json#>>'{payload,project_id}'=$4 AND record_json#>>'{payload,group_id}'=$5 AND record_json#>>'{payload,field_id}'=$6 ORDER BY occurred_at,fact_id LIMIT 21",[archiveSource,archiveType,...scope(a)]);
 need(q.rows.length<=20,'ARCHIVE_HISTORY_LIMIT');
 let prev:string|null=null,prior=-Infinity;
 return q.rows.map(row=>{
  const p=row.record_json?.payload,v=archiveInput.safeParse(p?.intent),at=new Date(row.occurred_at).toISOString();
  need(p&&v.success&&id.safeParse(p.actor_id).success&&p.recorded_at===at&&Date.parse(at)>prior&&p.previous_fact_id===prev&&v.data.expected_fact_id===prev&&p.intent_sha256===digest(v.data)&&digest(p.original_hashes??null)===digest(archiveHashes(v.data))&&row.fact_id===archiveFactId(a,v.data.request_id)&&p.test_only===true&&p.action_authority===false&&p.production_eligible===false,'ARCHIVE_INTEGRITY');
  prior=Date.parse(at);prev=row.fact_id;
  return {fact_id:String(row.fact_id),occurred_at:at,actor_id:p.actor_id as string,previous_fact_id:p.previous_fact_id as string|null,intent:v.data,original_hashes:archiveHashes(v.data)};
 });
}
// Avoid exceeding the existing gateway response cap with 20 full document copies.
// Current version keeps bytes for a correction; history returns metadata and exact hashes.
function archiveVersionSummary(v:Awaited<ReturnType<typeof archiveHistory>>[number]){
 const doc=(d:z.infer<typeof documentary>)=>({...d,original:d.original?{name:d.original.name,media_type:d.original.media_type,bytes:Buffer.from(d.original.base64,'base64').length,sha256:sha256(Buffer.from(d.original.base64,'base64'))}:null});
 const i=v.intent;
 return {...v,intent:{...i,land_use:i.land_use?{...i.land_use,document:doc(i.land_use.document)}:null,boundary_survey:i.boundary_survey?{...i.boundary_survey,document:doc(i.boundary_survey.document)}:null,water_facilities:i.water_facilities?.map(w=>({...w,document:doc(w.document)}))??null}};
}
function checkArchive(v:ArchiveInput,b:Awaited<ReturnType<typeof bindLand>>){
 const today=new Date().toISOString().slice(0,10);
 for(const p of [v.land_use?.document.provenance,v.boundary_survey?.document.provenance,v.arable?.provenance,...(v.water_facilities??[]).map(w=>w.document.provenance)])need(!p||p.source_date<=today,'ARCHIVE_SOURCE_DATE_INVALID',400);
 need(!v.boundary_survey||b&&v.boundary_survey.boundary_sha256===b.sha256,'ARCHIVE_BOUNDARY_CHANGED');
 need(!v.boundary_survey?.survey_date||v.boundary_survey.survey_date<=today,'ARCHIVE_SURVEY_DATE_INVALID',400);
 need(!v.arable||b&&v.arable.boundary_sha256===b.sha256,'ARCHIVE_BOUNDARY_CHANGED');
}
function archiveSameGrant(a:ManagerAuthorityV1,b:ManagerAuthorityV1){
 return [...scope(a),a.actor_id,a.mapping_version,a.credential_ref].every((x,i)=>x===[...scope(b),b.actor_id,b.mapping_version,b.credential_ref][i]);
}
function registerArchive(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1){
 const path='/api/v1/manager/fields/:field_id/asset-archive';
 const run=async(req:FastifyRequest,reply:FastifyReply,write:boolean)=>{
  reply.header('cache-control','no-store');
  const p=req.params as {field_id:string};
  if(!id.safeParse(p.field_id).success||Object.keys((req.query??{}) as object).length)return reply.code(400).send({ok:false,error:'INVALID_INPUT'});
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  const action=write?'WRITE_FIELD_ASSET_ARCHIVE':'READ_FIELD_ASSET_ARCHIVE';
  let c:PoolClient|undefined;
  try{
   const a=await authority.authorize(token,p.field_id,action);
   const read=write?await authority.authorize(token,p.field_id,'READ_FIELD_ASSET_ARCHIVE'):a;
   const check=()=>{authority.assertCurrent(a,p.field_id,action);authority.assertCurrent(read,p.field_id,'READ_FIELD_ASSET_ARCHIVE');if(!archiveSameGrant(a,read))throw new ManagerAuthorityErrorV1(403,'ARCHIVE_GRANT_SCOPE_CHANGED');};check();
   c=await pool.connect();await c.query(write?'BEGIN':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL lock_timeout='5s'");await c.query("SET LOCAL statement_timeout='15s'");
   const b=await bindLand(c,a,write),versions=await archiveHistory(c,a),prev=versions.at(-1)??null;
   let result:unknown;
   if(write){
    const v=archiveInput.parse(req.body),fid=archiveFactId(a,v.request_id),old=versions.find(x=>x.fact_id===fid);
    if(old){need(old.actor_id===a.actor_id&&digest(old.intent)===digest(v),'ARCHIVE_REQUEST_CONFLICT');result={fact_id:fid,idempotent_replay:true};}
    else{
     checkArchive(v,b);need(versions.length<20,'ARCHIVE_HISTORY_LIMIT');need((prev?.fact_id??null)===v.expected_fact_id,'ARCHIVE_VERSION_CONFLICT');
     const now=new Date((await c.query('SELECT clock_timestamp() AS now')).rows[0].now).toISOString();need(!prev||Date.parse(now)>Date.parse(prev.occurred_at),'ARCHIVE_CLOCK_NOT_ADVANCING');
     const payload={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,actor_id:a.actor_id,grant_source_ref:a.grant_source_ref,recorded_at:now,previous_fact_id:v.expected_fact_id,intent:v,intent_sha256:digest(v),original_hashes:archiveHashes(v),semantics:'MANAGER_DECLARED_LONG_TERM_FIELD_ARCHIVE_ONLY',test_only:true,action_authority:false,production_eligible:false};
     check();const saved=await c.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[fid,now,archiveSource,JSON.stringify({type:archiveType,payload})]);need(saved.rowCount===1,'ARCHIVE_REQUEST_CONFLICT');result={fact_id:fid,idempotent_replay:false};
    }
   }else{
    result={field_id:a.field_id,boundary:b,current:prev,versions:versions.map(archiveVersionSummary),arable_boundary_current:prev?.intent.arable?prev.intent.arable.boundary_sha256===b?.sha256:null,survey_boundary_current:prev?.intent.boundary_survey?prev.intent.boundary_survey.boundary_sha256===b?.sha256:null,semantics:'MANAGER_DECLARED_LONG_TERM_FIELD_ARCHIVE_ONLY',legal_entitlement:'NOT_VERIFIED',shared_allocation:'NOT_ESTABLISHED',measured_water_availability:'NOT_ESTABLISHED',action_authority:false};
   }
   check();await c.query('COMMIT');if(!write)check();return reply.send({ok:true,test_only:true,production_eligible:false,item:result});
  }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});if(e instanceof ManagerAuthorityErrorV1||e instanceof Hold)return reply.code(e.status).send({ok:false,error:e.message});if(e instanceof z.ZodError)return reply.code(400).send({ok:false,error:'INVALID_INPUT'});req.log.error({sqlstate:(e as any)?.code??null},'field asset archive transaction failed');return reply.code(503).send({ok:false,error:'ARCHIVE_UNAVAILABLE'});}finally{c?.release();}
 };
 app.get(path,(req,reply)=>run(req,reply,false));
 app.post(path,{bodyLimit:150000},(req,reply)=>run(req,reply,true));
}

// Shared readback of the already validated seasonal facts, for the original
// GET and the O5 current-plan consumer. Caller supplies independent read authority.
function seasonalReadback(a:ManagerAuthorityV1,b:Awaited<ReturnType<typeof bind>>,versions:Awaited<ReturnType<typeof history>>){
 const prev=versions.at(-1)??null,w=prev?.intent.water;
 return {field_id:a.field_id,season:b.season,boundary:b.boundary,current:prev,versions,arable_boundary_current:prev?.intent.arable?prev.intent.arable.boundary_sha256===b.boundary?.sha256:null,arable_exceeds_boundary_estimate:prev?.intent.arable&&b.boundary&&prev.intent.arable.boundary_sha256===b.boundary.sha256?prev.intent.arable.area_ha>b.boundary.estimated_area_ha:null,seed_crop_current:prev?.intent.seed?prev.intent.seed.crop_code===b.season.crop:null,water_supply:w?calculateDeclaredWaterSupplyV1({flow_m3_per_h:w.flow_m3_per_h,operating_hours_per_day:w.operating_hours_per_day,covered_area_ha:w.covered_area_ha,source_label:w.provenance.source_ref}):null,semantics:'MANAGER_DECLARED_SEASONAL_INPUTS_ONLY',scientific_qualification:'NOT_ESTABLISHED',action_authority:false};
}
export async function readManagerSeasonProductionInputsV1(c:PoolClient,a:ManagerAuthorityV1,season:string){
 return seasonalReadback(a,await bind(c,a,season,false),await history(c,a,season));
}
// Only an explicitly selected retained archive version; do not substitute latest.
export async function readManagerSelectedArchiveV1(c:PoolClient,a:ManagerAuthorityV1,fact:string){
 const boundary=await bindLand(c,a,false),versions=await archiveHistory(c,a),v=versions.find(x=>x.fact_id===fact);
 need(v,"ARCHIVE_REFERENCE_NOT_FOUND",404);
 const summary=archiveVersionSummary(v);
 return {fact_id:v.fact_id,occurred_at:v.occurred_at,is_current:versions.at(-1)?.fact_id===fact,
  arable_boundary_current:v.intent.arable?v.intent.arable.boundary_sha256===boundary?.sha256:null,
  arable:summary.intent.arable,land_use:summary.intent.land_use,water_facilities:summary.intent.water_facilities,
  legal_entitlement:"NOT_VERIFIED",shared_allocation:"NOT_ESTABLISHED",action_authority:false};
}

// One explicitly authorized resource pool anchored to an existing land context.
// References are declared service coverage, never a new farm, allocation or task grant.
const instant=z.string().datetime({offset:true});
const windowSchema=z.object({start:instant,end:instant,status:z.enum(['AVAILABLE','UNAVAILABLE','UNKNOWN'])}).strict().refine(x=>Date.parse(x.start)<Date.parse(x.end));
const commonResource={resource_id:id,name:label,source_ref:label,source_date:day,source_kind:z.enum(['MANAGER_DECLARATION','MANAGER_TRANSCRIPTION']),field_refs:z.array(id).min(1).max(8),availability:z.array(windowSchema).max(24).nullable()};
// Optional implementation-specific declarations. No defaults: old fact hashes remain exact.
const measureKind=z.enum(['SOWING','BASE_FERTILIZATION','TOP_DRESSING','IRRIGATION']);
const validity=z.object({from:day,until:day}).strict().refine(x=>x.from<=x.until);
const commitment=z.object({start:instant,end:instant,kind:z.enum(['WORK','MAINTENANCE','SHARED_USE']),source_ref:label}).strict().refine(x=>Date.parse(x.start)<Date.parse(x.end));
const commitments=z.array(commitment).max(24).nullable().optional();
// A manager-confirmed stock-system export, independent of the declaration.
const seedBalance=z.object({
 confirmed:z.literal(true),
 source_ref:label,version:id,as_of:day,valid_until:day,lot_ref:label,crop_code:id,variety_name:label,label_version:label,
 basis:z.enum(['OPENING','ON_HAND']),unit:z.enum(['seed','bag']),seeds_per_bag:amount.int().positive().nullable(),
 quantity:amount.int(),reserved:amount.int(),consumed:amount.int(),unavailable:amount.int()
}).strict();
function seedNet(b:z.infer<typeof seedBalance>){
 const factor=b.unit==='bag'?b.seeds_per_bag:1;
 if(!factor||(b.unit==='seed'&&b.seeds_per_bag!==null))return null;
 // ON_HAND already excludes consumption. Reservations are outstanding only.
 const net=b.quantity-(b.basis==='OPENING'?b.consumed:0)-b.reserved-b.unavailable;
 if(net<0||![b.quantity,b.reserved,b.consumed,b.unavailable].every(n=>Number.isSafeInteger(n*factor)))return null;
 return {available:net*factor,reserved:b.reserved*factor,consumed:b.consumed*factor};
}
const fertilizerBalance=z.object({
 confirmed:z.literal(true),source_ref:label,version:id,as_of:day,valid_until:day,
 lot_ref:label,product_label:label,label_version:label,basis:z.literal('ON_HAND'),unit:z.literal('kg'),
 quantity:amount.int().safe(),reserved:amount.int().safe(),consumed:amount.int().safe(),unavailable:amount.int().safe()
}).strict();
const fertilizerNet=(b:z.infer<typeof fertilizerBalance>)=>b.quantity-b.reserved-b.unavailable;
const stockDetail=z.object({
 product_kind:z.enum(['SEED','FERTILIZER','OTHER']),crop_code:id.nullable(),variety_name:label.nullable(),label_version:label.nullable(),
 label_composition:label.nullable(),package_content:z.object({quantity:amount.positive(),unit:z.enum(['kg','L','seed'])}).strict().nullable(),
 count_basis:z.enum(['SEED','ITEM']).nullable(),nutrient_mass_pct:z.object({n:amount.max(100).nullable(),p2o5:amount.max(100).nullable(),k2o:amount.max(100).nullable()}).strict().nullable(),
 validity:validity.nullable(),applicable_measures:z.array(measureKind).max(4).nullable()
}).strict().refine(x=>x.product_kind==='SEED'||x.count_basis!=='SEED'&&x.package_content?.unit!=='seed'&&x.variety_name===null)
.refine(x=>x.product_kind==='FERTILIZER'||x.nutrient_mass_pct===null)
.refine(x=>!x.nutrient_mass_pct||Object.values(x.nutrient_mass_pct).reduce<number>((sum,n)=>sum+(n??0),0)<=100)
.refine(x=>!x.applicable_measures||new Set(x.applicable_measures).size===x.applicable_measures.length);
const resource=z.discriminatedUnion('kind',[
 z.object({...commonResource,kind:z.literal('PERSONNEL'),personnel_kind:z.enum(['EMPLOYEE','CONTRACTOR','OTHER','UNKNOWN']),existing_executor_ref:id.nullable(),skills:z.array(label).max(12).nullable(),applicable_measures:z.array(measureKind).max(4).nullable().optional(),declared_commitments:commitments}).strict(),
 z.object({...commonResource,kind:z.literal('EQUIPMENT'),existing_device_ref:id.nullable(),condition:z.enum(['READY','MAINTENANCE','UNAVAILABLE','UNKNOWN']),capacity:z.object({quantity:amount,unit:label}).strict().nullable(),equipment_type:label.nullable().optional(),applicable_measures:z.array(measureKind).max(4).nullable().optional(),declared_commitments:commitments}).strict(),
 z.object({...commonResource,kind:z.literal('STOCK'),product_label:label,seed_balance:seedBalance.optional(),fertilizer_balance:fertilizerBalance.optional(),lot_ref:label.nullable(),location:label.nullable(),quantity:amount.nullable(),unit:z.enum(['kg','L','t','m3','count','bag']).nullable(),counted_on:day.nullable(),implementation:stockDetail.nullable().optional()}).strict(),
 z.object({...commonResource,kind:z.literal('WATER'),facility_ref:id,flow_m3_per_h:amount.nullable(),reported_quota_m3:amount.nullable(),quota_period_start:day.nullable(),quota_period_end:day.nullable(),permit_ref:label.nullable(),water_source:label.nullable().optional(),validity:validity.nullable().optional(),declared_irrigation_efficiency:z.number().finite().positive().max(1).nullable().optional(),declared_commitments:commitments}).strict()
]);
const sharedInput=z.object({request_id:id,expected_fact_id:id.nullable(),correction_reason:label.nullable(),resources:z.array(resource).max(20)}).strict().superRefine((v,c)=>{
 const today=new Date().toISOString().slice(0,10);
 const refs=v.resources.flatMap(x=>x.kind==='PERSONNEL'&&x.existing_executor_ref?['person:'+x.existing_executor_ref]:x.kind==='EQUIPMENT'&&x.existing_device_ref?['device:'+x.existing_device_ref]:x.kind==='WATER'?['water:'+x.facility_ref]:[]);
 const invalid=new Set(refs).size!==refs.length||(v.expected_fact_id===null)!==(v.correction_reason===null)||new Set(v.resources.map(x=>x.resource_id)).size!==v.resources.length||v.resources.some(x=>{
  if(x.kind==='STOCK'&&x.fertilizer_balance){
   const b=x.fertilizer_balance,d=x.implementation;
   if(d?.product_kind!=='FERTILIZER'||b.product_label!==x.product_label||b.lot_ref!==x.lot_ref||b.label_version!==d.label_version||
     b.as_of>today||b.as_of>b.valid_until||fertilizerNet(b)<0)return true;
  }
  if(x.kind==='STOCK'&&x.seed_balance){
   const b=x.seed_balance,d=x.implementation;
   if(d?.product_kind!=='SEED'||b.lot_ref!==x.lot_ref||b.crop_code!==d.crop_code||b.variety_name!==d.variety_name||
      b.label_version!==d.label_version||b.as_of>today||b.as_of>b.valid_until||!seedNet(b)||
      (b.unit==='bag'&&d.package_content&&(d.package_content.unit!=='seed'||b.seeds_per_bag!==d.package_content.quantity)))return true;
  }
  const windows=x.availability??[];
  return x.source_date>today||new Set(x.field_refs).size!==x.field_refs.length||windows.some((w,i)=>windows.slice(i+1).some(y=>Date.parse(w.start)<Date.parse(y.end)&&Date.parse(y.start)<Date.parse(w.end)))||
   x.kind==='STOCK'&&((x.quantity===null)!==(x.unit===null)||(x.quantity===null)!==(x.counted_on===null)||!!x.counted_on&&x.counted_on>today||x.availability!==null)||
   x.kind==='STOCK'&&!!x.implementation&&((x.implementation.package_content!==null&&x.unit!=='bag')||(x.implementation.count_basis!==null&&x.unit!=='count')||(x.unit==='bag'&&x.quantity!==null&&!Number.isInteger(x.quantity))||(x.implementation.package_content?.unit==='seed'&&!Number.isInteger(x.implementation.package_content.quantity))||(x.implementation.count_basis==='SEED'&&x.quantity!==null&&!Number.isInteger(x.quantity)))||
   x.kind==='WATER'&&((x.quota_period_start===null)!==(x.quota_period_end===null)||x.reported_quota_m3!==null&&!x.quota_period_start||!!x.quota_period_start&&!!x.quota_period_end&&x.quota_period_start>x.quota_period_end);
 });
 if(invalid)c.addIssue({code:z.ZodIssueCode.custom,message:'SHARED_RESOURCE_INVALID'});
});
type SharedInput=z.infer<typeof sharedInput>;
// Read-only projection of declared count. Never infer availability, reservations or usage.
export function managerSharedResourceImplementationV1(r:SharedInput['resources'][number]){
 let declared_quantity:{quantity:number;unit:string}|null=null;
 if(r.kind==='STOCK'&&r.quantity!==null&&r.unit!==null){
  const d=r.implementation;
  if(r.unit==='t')declared_quantity={quantity:r.quantity*1000,unit:'kg'};
  else if(r.unit==='bag'&&d?.package_content)declared_quantity={quantity:r.quantity*d.package_content.quantity,unit:d.package_content.unit};
  else if(r.unit==='count'&&d?.count_basis==='SEED')declared_quantity={quantity:r.quantity,unit:'seed'};
  else if(r.unit!=='bag'&&r.unit!=='count')declared_quantity={quantity:r.quantity,unit:r.unit};
 }
 if(declared_quantity?.unit==='seed'&&!Number.isSafeInteger(declared_quantity.quantity))declared_quantity=null;
 const b=r.kind==='STOCK'?r.seed_balance:undefined;
 const net=b?seedNet(b):null;
 const evidence=b&&net?{...b,sha256:digest(b),net_seeds:net.available,confirmation:'MANAGER_CONFIRMED_EXPORT'}:null;
 const f=r.kind==='STOCK'?r.fertilizer_balance:undefined;
 const fertilizerEvidence=f?{...f,sha256:digest(f),net_kg:fertilizerNet(f),confirmation:'MANAGER_CONFIRMED_EXPORT'}:null;
 const nutrients=r.kind==='STOCK'&&r.implementation?.nutrient_mass_pct&&declared_quantity?.unit==='kg'?Object.fromEntries(Object.entries(r.implementation.nutrient_mass_pct).map(([k,v])=>[k,v===null?null:declared_quantity!.quantity*v/100])):null;
 return {resource_id:r.resource_id,kind:r.kind,source_kind:r.source_kind,source_ref:r.source_ref,source_date:r.source_date,
  field_refs:r.field_refs,declared_quantity,declared_nutrient_kg:nutrients,
  seed_evidence:evidence,...(fertilizerEvidence?{fertilizer_evidence:fertilizerEvidence}:{}),
  actual_available_quantity:net&&b&&b.valid_until>=new Date().toISOString().slice(0,10)?{quantity:net.available,unit:'seed'}:fertilizerEvidence&&fertilizerEvidence.valid_until>=new Date().toISOString().slice(0,10)?{quantity:fertilizerEvidence.net_kg,unit:'kg'}:null,
  reserved_quantity:net?{quantity:net.reserved,unit:'seed'}:fertilizerEvidence?{quantity:fertilizerEvidence.reserved,unit:'kg'}:null,
  actual_consumed_quantity:net?{quantity:net.consumed,unit:'seed'}:fertilizerEvidence?{quantity:fertilizerEvidence.consumed,unit:'kg'}:null,
  availability_verification:evidence||fertilizerEvidence?'MANAGER_CONFIRMED_EXPORT':'NOT_ESTABLISHED',allocation:'NOT_ESTABLISHED',action_authority:false};
}
const sharedSource='manager/shared-resource-inputs/v1',sharedType='manager_shared_resource_inputs_v1';
const sharedFactId=(a:ManagerAuthorityV1,r:string)=>'asset_shared_'+digest([...scope(a),r]);
async function sharedHistory(c:PoolClient,a:ManagerAuthorityV1){
 const q=await c.query("SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND record_json#>>'{payload,tenant_id}'=$3 AND record_json#>>'{payload,project_id}'=$4 AND record_json#>>'{payload,group_id}'=$5 AND record_json#>>'{payload,field_id}'=$6 ORDER BY occurred_at,fact_id LIMIT 21",[sharedSource,sharedType,...scope(a)]);
 need(q.rows.length<=20,'SHARED_RESOURCE_HISTORY_LIMIT');
 let prev:string|null=null,prior=-Infinity;
 return q.rows.map(row=>{
  const p=row.record_json?.payload,v=sharedInput.safeParse(p?.intent),at=new Date(row.occurred_at).toISOString();
  need(p&&v.success&&id.safeParse(p.actor_id).success&&p.recorded_at===at&&Date.parse(at)>prior&&p.previous_fact_id===prev&&v.data.expected_fact_id===prev&&p.intent_sha256===digest(v.data)&&row.fact_id===sharedFactId(a,v.data.request_id)&&p.test_only===true&&p.action_authority===false&&p.production_eligible===false,'SHARED_RESOURCE_INTEGRITY');
  prior=Date.parse(at);prev=row.fact_id;
  return {fact_id:String(row.fact_id),occurred_at:at,actor_id:p.actor_id as string,previous_fact_id:p.previous_fact_id as string|null,intent:v.data};
 });
}
async function authorizeSharedResourceReferences(c:PoolClient,authority:ManagerAuthorizerV1,token:string,a:ManagerAuthorityV1,resources:SharedInput["resources"],references:Map<string,ManagerAuthorityV1>){
 const fields=new Set(resources.flatMap(x=>x.field_refs));need(fields.size<=8,'SHARED_RESOURCE_SCOPE_LIMIT',400);
 for(const field of fields){
  const g=await authority.authorize(token,field,'READ_SHARED_RESOURCES');
  if(g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.actor_id!==a.actor_id||g.credential_ref!==a.credential_ref||g.mapping_version!==a.mapping_version)throw new ManagerAuthorityErrorV1(403,'SHARED_RESOURCE_REFERENCE_SCOPE');
  await bindLand(c,g,false);references.set(field,g);
 }
}
// Read current declared source in the caller's existing read-only transaction.
// Explicit anchor; never discover resources by tenant or silently aggregate pools.
export async function readManagerPlanSharedResourcesV1(c:PoolClient,authority:ManagerAuthorizerV1,token:string,a:ManagerAuthorityV1,anchor:string,addCheck:(check:()=>void)=>void){
 const g=await authority.authorize(token,anchor,'READ_SHARED_RESOURCES');
 const target=anchor===a.field_id?g:await authority.authorize(token,a.field_id!,'READ_SHARED_RESOURCES');
 const matches=(x:ManagerAuthorityV1)=>x.tenant_id===a.tenant_id&&x.project_id===a.project_id&&x.group_id===a.group_id&&x.actor_id===a.actor_id&&x.credential_ref===a.credential_ref&&x.mapping_version===a.mapping_version;
 if(!matches(g)||!matches(target))throw new ManagerAuthorityErrorV1(403,'SHARED_RESOURCE_REFERENCE_SCOPE');
 const references=new Map<string,ManagerAuthorityV1>();
 const check=()=>{authority.assertCurrent(g,anchor,'READ_SHARED_RESOURCES');authority.assertCurrent(target,a.field_id!,'READ_SHARED_RESOURCES');for(const [field,ref] of references)authority.assertCurrent(ref,field,'READ_SHARED_RESOURCES');};
 check();await bindLand(c,g,false);await bindLand(c,target,false);
 const versions=await sharedHistory(c,g);
 await authorizeSharedResourceReferences(c,authority,token,g,versions.flatMap(x=>x.intent.resources),references);
 check();addCheck(check);
 const current=versions.at(-1)??null;
 const scoped=current?.intent.resources.filter(x=>x.field_refs.includes(a.field_id!))??[];
 return {anchor_field_id:anchor,fact_id:current?.fact_id??null,occurred_at:current?.occurred_at??null,resources:scoped.map(({field_refs,...r})=>r),implementation_inputs:current?{source_fact_id:current.fact_id,occurred_at:current.occurred_at,resources:scoped.map(x=>{const {field_refs,...v}=managerSharedResourceImplementationV1(x);return v;})}:null,semantics:"CURRENT_DECLARED_RESOURCE_REFERENCE_NOT_ALLOCATION",availability_verification:"NOT_ESTABLISHED",allocation:"NOT_ESTABLISHED",action_authority:false};
}
function registerSharedResources(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1){
 const path='/api/v1/manager/fields/:field_id/shared-resources';
 const run=async(req:FastifyRequest,reply:FastifyReply,write:boolean)=>{
  reply.header('cache-control','no-store');
  const p=req.params as {field_id:string};
  if(!id.safeParse(p.field_id).success||Object.keys((req.query??{}) as object).length)return reply.code(400).send({ok:false,error:'INVALID_INPUT'});
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  const action=write?'WRITE_SHARED_RESOURCES':'READ_SHARED_RESOURCES';
  let c:PoolClient|undefined;
  try{
   const a=await authority.authorize(token,p.field_id,action),read=write?await authority.authorize(token,p.field_id,'READ_SHARED_RESOURCES'):a;
   const references=new Map<string,ManagerAuthorityV1>();
   const check=()=>{authority.assertCurrent(a,p.field_id,action);authority.assertCurrent(read,p.field_id,'READ_SHARED_RESOURCES');if(!archiveSameGrant(a,read))throw new ManagerAuthorityErrorV1(403,'SHARED_RESOURCE_GRANT_CHANGED');for(const [field,g] of references)authority.assertCurrent(g,field,'READ_SHARED_RESOURCES');};
   check();c=await pool.connect();await c.query(write?'BEGIN':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL lock_timeout='5s'");await c.query("SET LOCAL statement_timeout='15s'");
   await bindLand(c,a,write);const versions=await sharedHistory(c,a),prev=versions.at(-1)??null;
   const v=write?sharedInput.parse(req.body):null;
   // Verify all visible references, including history; a revoked referenced field fails closed.
   await authorizeSharedResourceReferences(c,authority,token,a,[...(v?.resources??[]),...versions.flatMap(x=>x.intent.resources)],references);
   let result:unknown;
   if(v){
    const fid=sharedFactId(a,v.request_id),old=versions.find(x=>x.fact_id===fid);
    if(old){need(old.actor_id===a.actor_id&&digest(old.intent)===digest(v),'SHARED_RESOURCE_REQUEST_CONFLICT');result={fact_id:fid,idempotent_replay:true};}
    else{
     need(versions.length<20,'SHARED_RESOURCE_HISTORY_LIMIT');need((prev?.fact_id??null)===v.expected_fact_id,'SHARED_RESOURCE_VERSION_CONFLICT');
     for(const row of v.resources){
      if(row.kind!=='STOCK')continue;
      const fb=row.fertilizer_balance;
      if(fb){
       const last=prev?.intent.resources.find(x=>x.resource_id===row.resource_id);
       for(const past of versions)for(const prior of past.intent.resources){
        if(prior.kind!=='STOCK'||!prior.fertilizer_balance||prior.resource_id!==row.resource_id)continue;
        const old=prior.fertilizer_balance;
        need(fb.as_of>=old.as_of,'FERTILIZER_BALANCE_STALE');
        if(fb.source_ref===old.source_ref&&fb.version===old.version)
         need(digest(fb)===digest(old)&&last?.kind==='STOCK'&&last.fertilizer_balance&&digest(last.fertilizer_balance)===digest(fb),'FERTILIZER_BALANCE_VERSION_CONFLICT');
       }
      }
      if(!row.seed_balance)continue;
      const b=row.seed_balance;
      const last=prev?.intent.resources.find(x=>x.resource_id===row.resource_id);
      for(const past of versions)for(const prior of past.intent.resources){
       if(prior.kind!=='STOCK'||!prior.seed_balance||prior.resource_id!==row.resource_id)continue;
       const oldBalance=prior.seed_balance;
       need(b.as_of>=oldBalance.as_of,'SEED_BALANCE_STALE');
       if(b.source_ref===oldBalance.source_ref&&b.version===oldBalance.version)
        need(digest(b)===digest(oldBalance)&&last?.kind==='STOCK'&&last.seed_balance&&digest(last.seed_balance)===digest(b),'SEED_BALANCE_VERSION_CONFLICT');
      }
     }
     const now=new Date((await c.query('SELECT clock_timestamp() AS now')).rows[0].now).toISOString();need(!prev||Date.parse(now)>Date.parse(prev.occurred_at),'SHARED_RESOURCE_CLOCK_NOT_ADVANCING');
     const payload={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,actor_id:a.actor_id,grant_source_ref:a.grant_source_ref,recorded_at:now,previous_fact_id:v.expected_fact_id,intent:v,intent_sha256:digest(v),semantics:'DECLARED_SHARED_RESOURCE_INPUTS_ONLY',test_only:true,action_authority:false,production_eligible:false};
     check();const saved=await c.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[fid,now,sharedSource,JSON.stringify({type:sharedType,payload})]);need(saved.rowCount===1,'SHARED_RESOURCE_REQUEST_CONFLICT');result={fact_id:fid,idempotent_replay:false};
    }
   }else result={anchor_field_id:a.field_id,current:prev,implementation_inputs:prev?{source_fact_id:prev.fact_id,occurred_at:prev.occurred_at,resources:prev.intent.resources.map(managerSharedResourceImplementationV1)}:null,versions:versions.map(({intent,...x})=>({...x,request_id:intent.request_id,correction_reason:intent.correction_reason,resource_count:intent.resources.length,intent_sha256:digest(intent)})),semantics:'DECLARED_SHARED_RESOURCE_INPUTS_ONLY',farm_identity:'NOT_ESTABLISHED',availability_verification:'NOT_ESTABLISHED',allocation:'NOT_ESTABLISHED',action_authority:false};
   check();await c.query('COMMIT');if(!write)check();return reply.send({ok:true,test_only:true,production_eligible:false,item:result});
  }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});if(e instanceof ManagerAuthorityErrorV1||e instanceof Hold)return reply.code(e.status).send({ok:false,error:e.message});if(e instanceof z.ZodError)return reply.code(400).send({ok:false,error:'INVALID_INPUT'});req.log.error({sqlstate:(e as any)?.code??null},'shared resource transaction failed');return reply.code(503).send({ok:false,error:'SHARED_RESOURCE_UNAVAILABLE'});}finally{c?.release();}
 };
 app.get(path,(req,reply)=>run(req,reply,false));
 app.post(path,{bodyLimit:160000},(req,reply)=>run(req,reply,true));
}

export function registerManagerProductionInputsV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1){
 registerArchive(app,pool,authority);
 registerSharedResources(app,pool,authority);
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
   let archiveRead:ManagerAuthorityV1|undefined;
   const check=()=>{authority.assertCurrent(a,p.field_id,action);if(archiveRead){authority.assertCurrent(archiveRead,p.field_id,'READ_FIELD_ASSET_ARCHIVE');if(!archiveSameGrant(a,archiveRead))throw new ManagerAuthorityErrorV1(403,'ARCHIVE_GRANT_SCOPE_CHANGED');}};check();
   // A photo-preview request is confined to the already granted seasonal
   // production-input entry. It runs in a read-only transaction and never
   // saves a declaration, changes a plan, or grants scientific eligibility.
   const preview=write&&(req.body as any)?.mode==='PREVIEW_SEED_LABEL'?labelPreview.parse(req.body):null;
   c=await pool.connect();await c.query(write&&!preview?'BEGIN':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL lock_timeout='5s'");await c.query("SET LOCAL statement_timeout='15s'");
   const b=await bind(c,a,p.season_id,write&&!preview),versions=await history(c,a,p.season_id),prev=versions.at(-1)??null;
   let result:unknown;
   if(preview){
    check();
    const languages=process.env.GEOX_SEED_LABEL_OCR_LANG==='eng+chi_sim'?'eng+chi_sim':'eng';
    try{
     result=await previewLocalSeedLabelImageV1(Buffer.from(preview.original.base64,'base64'),preview.original.media_type as 'image/png'|'image/jpeg',{executable:process.env.GEOX_SEED_LABEL_OCR_PATH??'/usr/bin/tesseract',languages});
    }catch(error){const code=(error as Error)?.message;await c.query('ROLLBACK');check();return reply.code(code==='SEED_LABEL_IMAGE_SIGNATURE'||code==='SEED_LABEL_IMAGE_DIMENSIONS'||code==='SEED_LABEL_IMAGE_SIZE'?400:503).send({ok:false,error:typeof code==='string'&&/^SEED_LABEL_[A-Z_]+$/.test(code)?code:'SEED_LABEL_OCR_UNAVAILABLE'});}
    check();result={...(result as object),field_id:p.field_id,season_id:p.season_id,crop_code:b.season.crop,expected_fact_id:prev?.fact_id??null};
   }else if(write){
    const v=input.parse(req.body),fid=factId(a,p.season_id,v.request_id),old=versions.find(x=>x.fact_id===fid);
    if(v.long_term_archive_fact_id){archiveRead=await authority.authorize(token,p.field_id,'READ_FIELD_ASSET_ARCHIVE');check();}
    if(old){need(old.actor_id===a.actor_id&&digest(old.intent)===digest(v),'PRODUCTION_INPUT_REQUEST_CONFLICT');result={fact_id:fid,idempotent_replay:true};}
    else{
     if(v.long_term_archive_fact_id){const selected=(await archiveHistory(c,a)).at(-1);need(selected?.fact_id===v.long_term_archive_fact_id,'ARCHIVE_REFERENCE_NOT_CURRENT');}
     validate(v,b);need(versions.length<20,'PRODUCTION_INPUT_HISTORY_LIMIT');need((prev?.fact_id??null)===v.expected_fact_id,'PRODUCTION_INPUT_VERSION_CONFLICT');
     const now=new Date((await c.query('SELECT clock_timestamp() AS now')).rows[0].now).toISOString();need(!prev||Date.parse(now)>Date.parse(prev.occurred_at),'PRODUCTION_INPUT_CLOCK_NOT_ADVANCING');
     const payload={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,season_id:p.season_id,actor_id:a.actor_id,grant_source_ref:a.grant_source_ref,recorded_at:now,previous_fact_id:v.expected_fact_id,intent:v,intent_sha256:digest(v),original_sha256:originalHash(v),semantics:'MANAGER_DECLARED_SEASONAL_INPUTS_ONLY',test_only:true,action_authority:false,production_eligible:false};
     check();const saved=await c.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[fid,now,source,JSON.stringify({type,payload})]);need(saved.rowCount===1,'PRODUCTION_INPUT_REQUEST_CONFLICT');result={fact_id:fid,idempotent_replay:false};
    }
   }else{
    const readback=seasonalReadback(a,b,versions);
    // Full bytes stay in the immutable original fact and current version (for
    // correction). History carries hash and metadata, not twenty large photos.
    result={...readback,versions:readback.versions.map(v=>{
     const o=v.intent.seed?.original;
     if(!o)return v;
     return {...v,intent:{...v.intent,seed:{...v.intent.seed!,original:{name:o.name,media_type:o.media_type,bytes:Buffer.from(o.base64,'base64').length,sha256:v.original_sha256}}}};
    })};
   }
   check();await c.query('COMMIT');if(!write||preview)check();return reply.send({ok:true,test_only:true,production_eligible:false,item:result});
  }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});if(e instanceof ManagerAuthorityErrorV1||e instanceof Hold)return reply.code(e.status).send({ok:false,error:e.message});if(e instanceof z.ZodError)return reply.code(400).send({ok:false,error:'INVALID_INPUT'});req.log.error({sqlstate:(e as any)?.code??null},'production inputs transaction failed');return reply.code(503).send({ok:false,error:'PRODUCTION_INPUT_UNAVAILABLE'});}finally{c?.release();}
 };
 app.get(path,(req,reply)=>run(req,reply,false));
 app.post(path,{bodyLimit:5_700_000},(req,reply)=>run(req,reply,true));
}
