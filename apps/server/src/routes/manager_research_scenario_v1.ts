// Private research readback only. Trusted composition supplies immutable original bytes.
import type {FastifyInstance} from 'fastify';
import type {Pool} from 'pg';
import {createHash} from 'node:crypto';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import {semanticHashV1} from '../domain/twin_runtime/canonical_identity_v1.js';
const keys=['tenant_id','project_id','group_id','field_id'] as const;
type Scope=Record<typeof keys[number],string>;
type ArchiveInput={bytes:Buffer;sha256:string};
export type ManagerResearchConfigV1={scope:Scope;actor_id:string;mapping_version:string;archive:ArchiveInput;fieldSource:ArchiveInput;soilSource:ArchiveInput;private_research_only:true};
const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
const need=(v:unknown):void=>{if(!v)throw Error('RESEARCH_ARCHIVE_INTEGRITY');};
const digest=(v:unknown)=>typeof v==='string'&&/^sha256:[a-f0-9]{64}$/.test(v);
function parse(input:ArchiveInput){need(Buffer.isBuffer(input.bytes)&&input.bytes.length>0&&input.bytes.length<=8*1024*1024&&hash(input.bytes)===input.sha256);return JSON.parse(input.bytes.toString('utf8'));}
export function sealManagerResearchArchiveV1(config:ManagerResearchConfigV1){
 need(config.private_research_only===true&&keys.every(k=>typeof config.scope[k]==='string'&&config.scope[k].length>0)&&config.actor_id&&config.mapping_version);
 const a=parse(config.archive),f=parse(config.fieldSource),s=parse(config.soilSource);
 need(a.status==='PASS_NATIVE_RESEARCH_MATH_ONLY'&&a.field_id===config.scope.field_id&&a.inputs.field===a.field_id&&a.inputs.pdok===f.id&&s.field_id===a.field_id&&f.geometry?.type==='Polygon');
 need(a.production===false&&a.action_authority===false&&a.source_authority_verified===false&&a.native_db_context_bound===false&&a.persisted_state_forecast===false&&a.observed_state==='HOLD_OBSERVED_ROOT_ZONE_STATE');
 need(digest(a.input_digest)&&semanticHashV1(a.inputs)===a.input_digest&&semanticHashV1(a.inputs.assumptions)===a.assumption_digest);
 need(Array.isArray(a.results)&&a.results.length===6);
 const seen=new Set<string>();let points=0;
 for(const entry of a.results){
  const n=entry.native,c=n.scientific_config,summary=entry.summary,{scenario_set_hash,...body}=n;
  need(n.schema_version==='mcft_pv03_research_scenario_set_v1'&&n.test_only===true&&n.formal_eligible===false&&n.production_eligible===false&&n.action_authorized===false&&c.data_mode==='RESEARCH_SOURCE_CANDIDATE'&&c.scope.field_id===a.field_id);
  need(semanticHashV1(c)===n.config_hash&&semanticHashV1(n.forcing)===n.forcing_hash&&semanticHashV1(body)===scenario_set_hash&&summary.config_hash===n.config_hash&&summary.scenario_set_hash===scenario_set_hash);
  need(semanticHashV1(c.scope)===semanticHashV1(n.initial.scope)&&c.logical_time===n.initial.logical_time&&n.initial.source.source_class==='SENSITIVITY_ASSUMPTION'&&Array.isArray(n.forcing)&&n.forcing.length===72);
  need(!Object.hasOwn(n,'state_record')&&!Object.hasOwn(n,'forecast_record')&&Array.isArray(n.options)&&n.options.length===3);
  const key=summary.profile+':'+summary.definition;need(!seen.has(key));seen.add(key);
  for(const [i,o] of n.options.entries()){need(o.scenario_id===['NO_IRRIGATION','A','B'][i]&&o.execution_status==='NOT_EXECUTED'&&o.epistemic_status==='ASSUMED'&&Array.isArray(o.points)&&o.points.length===72&&o.points.every((p:any,j:number)=>p.horizon_hour===j+1&&p.target_time===n.forcing[j].target_time));points+=o.points.length;}
 }
 need(points===1296&&s.results.spatial.final_coverage===1);
 const units=s.results.spatial.units;need(Array.isArray(units)&&units.length===2&&Math.abs(units.reduce((v:number,u:any)=>v+u.field_fraction,0)-1)<1e-8);
 const geometryHash=semanticHashV1(f.geometry);
 const payload={ok:true as const,action_authority:false as const,mode:'PRECOMPUTED_PRIVATE_RESEARCH_ONLY' as const,field_id:a.field_id,archive_sha256:config.archive.sha256,source_head:a.source_head,field_source_sha256:config.fieldSource.sha256,soil_source_sha256:config.soilSource.sha256,geometry_hash:geometryHash,point_count:points,observed_state:a.observed_state,production:false as const,history:{pdok_id:f.id,properties:f.properties,soil_units:units.map((u:any)=>({code:u.properties.soilcode,field_fraction:u.field_fraction,intersection_m2:u.intersection_m2})),historical_borehole:s.results.boreholes.FIELD_BBOX.bro_ids},inputs:a.inputs,results:a.results};
 return {scope:structuredClone(config.scope),actor_id:config.actor_id,mapping_version:config.mapping_version,geometryHash,payload};
}
export function registerManagerResearchScenarioV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,config?:ManagerResearchConfigV1){
 const admitted=config?sealManagerResearchArchiveV1(config):null;
 app.get('/api/v1/manager/fields/:field_id/research-scenarios',async(req,reply)=>{
  reply.header('cache-control','no-store');
  const {field_id}=req.params as {field_id:string};
  if(!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(field_id))return reply.code(404).send({ok:false,error:'NOT_FOUND'});
  if(Object.keys((req.query??{}) as object).length)return reply.code(400).send({ok:false,error:'QUERY_INVALID'});
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  try{
   const a=await authority.authorize(token,field_id,'READ_FIELD_GEOMETRY');
   if(!admitted)return reply.code(503).send({ok:false,error:'RESEARCH_RESULT_UNAVAILABLE'});
   const matches=(x:ManagerAuthorityV1)=>keys.every(k=>x[k]===admitted.scope[k])&&x.actor_id===admitted.actor_id&&x.mapping_version===admitted.mapping_version;
   if(!matches(a))throw new ManagerAuthorityErrorV1(403,'RESEARCH_SCOPE_DENIED');
   const row=(await pool.query('SELECT p.polygon_geojson_json FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4',keys.map(k=>a[k]))).rows[0];
   if(!row)return reply.code(409).send({ok:false,error:'RESEARCH_BOUNDARY_MISMATCH'});
   const geometry=typeof row.polygon_geojson_json==='string'?JSON.parse(row.polygon_geojson_json):row.polygon_geojson_json;
   if(semanticHashV1(geometry)!==admitted.geometryHash)return reply.code(409).send({ok:false,error:'RESEARCH_BOUNDARY_MISMATCH'});
   authority.assertCurrent(a,field_id,'READ_FIELD_GEOMETRY');
   const current=await authority.authorize(token,field_id,'READ_FIELD_GEOMETRY');
   if(!matches(current)||current.credential_ref!==a.credential_ref)throw new ManagerAuthorityErrorV1(403,'RESEARCH_SCOPE_DENIED');
   authority.assertCurrent(current,field_id,'READ_FIELD_GEOMETRY');
   return reply.send(admitted.payload);
  }catch(e){if(e instanceof ManagerAuthorityErrorV1)return reply.code(e.status).send({ok:false,error:e.message});return reply.code(503).send({ok:false,error:'RESEARCH_RESULT_UNAVAILABLE'});}
 });
}
