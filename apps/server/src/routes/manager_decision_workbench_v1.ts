import type {FastifyInstance,FastifyRequest,FastifyReply} from "fastify";
import type {Pool,PoolClient} from "pg";
import {z} from "zod";
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type ManagerActionV1,type ManagerAuthorityV1} from "../auth/manager_authority_v1.js";
import {createManagerProgramV1,editManagerProgramV1,managerProgramCreateV1,managerProgramEditV1,readExactManagerProgramV1,readCurrentManagerProgramV1,listManagerProgramInputsV1,ProgramHoldV1} from "../domain/program/manager_field_program_v1.js";
import {captureManagerDecisionTimeBasisV1,readManagerDecisionTimeBasisV1,readLatestManagerProgramBasisV1,type ManagerBasisSourcesV1} from "../domain/decision/manager_decision_time_basis_v1.js";

import {savePreseasonSoilWorkV1,readPreseasonSoilWorkV1,SoilWorkHoldV1} from "../domain/program/preseason_soil_work_store_v1.js";

import {recordPreseasonSoilFeedbackV1} from "../domain/program/preseason_soil_feedback_v1.js";

import {managerSoilReportSelectionV1,loadManagerConfirmedSoilReportV1,managerSoilReportReaderV1,type ManagerSoilReportReaderV1} from "../domain/field/manager_confirmed_soil_report_v1.js";

import {evaluateSeasonalMaizeWaterYieldReferenceV1} from "../domain/soil_water/seasonal_maize_water_yield_reference_v1.js";
import {calculateDeclaredWaterSupplyV1} from "../domain/field/declared_water_supply_v1.js";

const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const exact=z.object({program_id:id,program_fact_id:id,request_id:id,soil_report:managerSoilReportSelectionV1.optional()}).strict();
const query=z.object({fact_id:id.optional()}).strict();
const waterReference=z.object({program_fact_id:id,eta_mm:z.union([z.literal(480),z.literal(520),z.literal(540)]),flow_m3_per_h:z.number().finite().min(0).max(1e9).nullable(),operating_hours_per_day:z.number().finite().min(0).max(24).nullable()}).strict();
const prefix="/api/v1/manager/fields/:field_id";
import {readHistoricalProductionV1,saveHistoricalProductionV1} from "../domain/program/manager_historical_production_v1.js";
const readActions=new Set<ManagerActionV1>(["READ_FIELD_PROGRAM","READ_DECISION_BASIS","READ_HISTORICAL_PRODUCTION"]);
export function registerManagerDecisionWorkbenchV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,sources?:ManagerBasisSourcesV1){
 const run=async(req:FastifyRequest,reply:FastifyReply,action:ManagerActionV1,fn:(c:PoolClient,a:ManagerAuthorityV1,current:()=>void,addCheck:(check:()=>void)=>void)=>Promise<unknown>)=>{
  reply.header("cache-control","no-store");
  const p=req.params as Record<string,unknown>;
  if(!p || !Object.values(p).every(x=>id.safeParse(x).success)||!id.safeParse(p.field_id).success)
    return reply.code(404).send({ok:false,error:"NOT_FOUND"});
  if((action!=="READ_FIELD_PROGRAM"||!p.program_id)&&Object.keys((req.query??{}) as object).length)
    return reply.code(400).send({ok:false,error:"QUERY_INVALID"});
  const field=p.field_id as string;
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:"MANAGER_CREDENTIAL_REQUIRED"});
  let c:PoolClient|undefined;
  try{
   const a=await authority.authorize(token,field,action);
   const checks:(()=>void)[]=[];
   const current=()=>{authority.assertCurrent(a,field,action);checks.forEach(check=>check());};
   current();
   c=await pool.connect();
   await c.query(readActions.has(action)?"BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY":
      action==="CAPTURE_DECISION_BASIS"?"BEGIN ISOLATION LEVEL REPEATABLE READ":"BEGIN");
   await c.query("SET LOCAL lock_timeout='5s'");
   await c.query("SET LOCAL statement_timeout='15s'");
   const result=await fn(c,a,current,check=>checks.push(check));
   current();
   await c.query("COMMIT");
   if(readActions.has(action))current();
   return reply.send({ok:true,test_only:true,production_eligible:false,action_authority:false,item:result});
  }catch(e){
   if(c)await c.query("ROLLBACK").catch(()=>{});
   if(e instanceof ManagerAuthorityErrorV1||e instanceof ProgramHoldV1||e instanceof SoilWorkHoldV1)return reply.code(e.status).send({ok:false,error:e.message});
   if(e instanceof z.ZodError)return reply.code(400).send({ok:false,error:"INVALID_INPUT"});
   req.log.error({sqlstate:(e as any)?.code??null},"R2 Manager transaction failed");
   return reply.code(503).send({ok:false,error:"R2_MANAGER_UNAVAILABLE"});
  }finally{c?.release();}
 };
 // Planning-only notes reuse the existing Program write/read and Basis read grants.
 // No Task, SamplingPlan, executor, new role or execution permission is created.
 // Report-bearing basis access requires a separately verified current soil read grant.
 const soilReader=(req:FastifyRequest,c:PoolClient,a:ManagerAuthorityV1,addCheck:(check:()=>void)=>void):ManagerSoilReportReaderV1=>managerSoilReportReaderV1(async(selection,requireCurrent)=>{
   const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
   if(!token||!a.field_id)throw new ProgramHoldV1(404,"NOT_FOUND");
   const field=a.field_id,g=await authority.authorize(token,field,"READ_SOIL_DOCUMENT");
   if(g.actor_id!==a.actor_id||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.field_id!==field||g.mapping_version!==a.mapping_version)throw new ProgramHoldV1(409,"WORK_READ_AUTHORITY_MISMATCH");
   const check=()=>authority.assertCurrent(g,field,"READ_SOIL_DOCUMENT");
   check();addCheck(check);
   const report=await loadManagerConfirmedSoilReportV1(c,g,selection,requireCurrent);
   check();return report;
 });
 const workPorts=async(req:FastifyRequest,c:PoolClient,a:ManagerAuthorityV1,current:()=>void,addCheck:(check:()=>void)=>void)=>{
   const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
   if(!token||!a.field_id||Object.keys((req.query??{}) as object).length)throw new ProgramHoldV1(400,"WORK_REQUEST_INVALID");
   const field=a.field_id;
   const grants=await Promise.all([authority.authorize(token,field,"READ_FIELD_PROGRAM"),authority.authorize(token,field,"READ_DECISION_BASIS")]);
   for(const g of grants)if(g.actor_id!==a.actor_id||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.field_id!==field||g.mapping_version!==a.mapping_version)throw new ProgramHoldV1(409,"WORK_READ_AUTHORITY_MISMATCH");
   const check=()=>{current();authority.assertCurrent(grants[0],field,"READ_FIELD_PROGRAM");authority.assertCurrent(grants[1],field,"READ_DECISION_BASIS");};
   check();
   return {scope:{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:field,actor_id:a.actor_id},ports:{
     exact:(program:string,fact:string)=>readExactManagerProgramV1(c,grants[0],program,fact),
     current:(program:string)=>readCurrentManagerProgramV1(c,grants[0],program),
     basis:(fact:string)=>readManagerDecisionTimeBasisV1(c,grants[1],fact,sources,soilReader(req,c,a,addCheck)),
     check,
   }};
 };
 const historical=(req:FastifyRequest,a:ManagerAuthorityV1,current:()=>void,addCheck:(check:()=>void)=>void)=>{
   const season=(req.params as {season_id:string}).season_id;
   const check=()=>{if(sources?.historicalProductionAllowed?.(a,season)!==true)throw new ManagerAuthorityErrorV1(403,"HISTORICAL_PRODUCTION_SCOPE_DENIED");};
   current();check();addCheck(check);return season;
 };
 app.get(prefix+"/historical-production/:season_id",(req,reply)=>run(req,reply,"READ_HISTORICAL_PRODUCTION",(c,a,current,addCheck)=>readHistoricalProductionV1(c,a,historical(req,a,current,addCheck))));
 app.post(prefix+"/historical-production/:season_id",{bodyLimit:100000},(req,reply)=>run(req,reply,"WRITE_HISTORICAL_PRODUCTION",async(c,a,current,addCheck)=>{
   const season=historical(req,a,current,addCheck),token=/^Bearer ([^\\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
   if(!token||!a.field_id)throw new ManagerAuthorityErrorV1(403,"HISTORICAL_PRODUCTION_SCOPE_DENIED");
   const g=await authority.authorize(token,a.field_id,"READ_HISTORICAL_PRODUCTION");
   const check=()=>{authority.assertCurrent(g,a.field_id,"READ_HISTORICAL_PRODUCTION");if(g.actor_id!==a.actor_id||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.field_id!==a.field_id||g.mapping_version!==a.mapping_version||sources?.historicalProductionAllowed?.(g,season)!==true)throw new ManagerAuthorityErrorV1(403,"HISTORICAL_PRODUCTION_SCOPE_DENIED");};
   check();addCheck(check);return saveHistoricalProductionV1(c,a,season,req.body,current);
 }));
 app.post(prefix+"/programs/:program_id/soil-work",{bodyLimit:4096},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   const w=await workPorts(req,c,a,current,addCheck);
   return savePreseasonSoilWorkV1(c,w.scope,(req.params as any).program_id,req.body,w.ports);
 }));
 app.get(prefix+"/programs/:program_id/soil-work",(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   const w=await workPorts(req,c,a,current,addCheck);
   return readPreseasonSoilWorkV1(c,w.scope,(req.params as any).program_id,w.ports);
 }));
 const soilFeedback=async(req:FastifyRequest,c:PoolClient,a:ManagerAuthorityV1,current:()=>void,write:boolean)=>{
   const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
   if(!token||!a.field_id||Object.keys((req.query??{}) as object).length)throw new ProgramHoldV1(400,"WORK_REQUEST_INVALID");
   const field=a.field_id;
   const actions=["READ_FIELD_PROGRAM","READ_DECISION_BASIS","READ_SOIL_DOCUMENT"] as const;
   const grants=await Promise.all(actions.map(action=>authority.authorize(token,field,action)));
   for(const g of grants)if(g.actor_id!==a.actor_id||g.tenant_id!==a.tenant_id||g.project_id!==a.project_id||g.group_id!==a.group_id||g.field_id!==field||g.mapping_version!==a.mapping_version)throw new ProgramHoldV1(409,"WORK_READ_AUTHORITY_MISMATCH");
   const check=()=>{current();grants.forEach((g,i)=>authority.assertCurrent(g,field,actions[i]));};
   const p=req.params as {program_id:string;work_id:string};
   return recordPreseasonSoilFeedbackV1(c,{program:grants[0],basis:grants[1],soil:grants[2],check},p.program_id,p.work_id,req.body,sources,write);
 };
 app.post(prefix+"/programs/:program_id/soil-work/:work_id/feedback",{bodyLimit:4096},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",(c,a,current)=>soilFeedback(req,c,a,current,true)));
 app.get(prefix+"/programs/:program_id/soil-work/:work_id/feedback",(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",(c,a,current)=>soilFeedback(req,c,a,current,false)));
 app.post(prefix+"/programs",{bodyLimit:32768},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",async(c,a,current,addCheck)=>{
   const input=managerProgramCreateV1.parse(req.body);
   if(!input.crop_review_id&&!input.create_planned_season)return createManagerProgramV1(c,a,input,current);
   const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??""))?.[1];
   if(!token||!a.field_id)throw new ProgramHoldV1(404,"NOT_FOUND");
   const review=input.crop_review_id?await authority.authorize(token,a.field_id,"READ_CROP_REVIEW"):null;
   if(review&&(review.actor_id!==a.actor_id||review.tenant_id!==a.tenant_id||review.project_id!==a.project_id||review.group_id!==a.group_id||review.field_id!==a.field_id||review.mapping_version!==a.mapping_version))
     throw new ProgramHoldV1(409,"CROP_REVIEW_AUTHORITY_MISMATCH");
   const check=review?()=>authority.assertCurrent(review,a.field_id,"READ_CROP_REVIEW"):undefined;
   check?.();if(check)addCheck(check);
   const planned=input.create_planned_season?await authority.authorize(token,a.field_id,"CREATE_PLANNED_SEASON"):null;
   if(planned&&(planned.actor_id!==a.actor_id||planned.tenant_id!==a.tenant_id||planned.project_id!==a.project_id||planned.group_id!==a.group_id||planned.field_id!==a.field_id||planned.mapping_version!==a.mapping_version))
     throw new ProgramHoldV1(409,"PLANNED_SEASON_AUTHORITY_MISMATCH");
   const checkSeason=planned?()=>authority.assertCurrent(planned,a.field_id,"CREATE_PLANNED_SEASON"):undefined;
   checkSeason?.();if(checkSeason)addCheck(checkSeason);
   const result=await createManagerProgramV1(c,a,input,current,check,checkSeason,planned?.grant_source_ref);
   check?.();checkSeason?.();
   return result;
 }));
 app.put(prefix+"/programs/:program_id",{bodyLimit:32768},(req,reply)=>run(req,reply,"WRITE_FIELD_PROGRAM",(c,a,current)=>
   editManagerProgramV1(c,a,(req.params as any).program_id,managerProgramEditV1.parse(req.body),current)));
 app.get(prefix+"/programs",(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",async(c,a)=>({...await listManagerProgramInputsV1(c,a),...(sources?.w3ReferenceEnabled?.(a)===true?{w3_reference_available:true}:{})})));
 // Calculation-only POST, existing read grant and read-only DB transaction; no persisted facts.
 app.post(prefix+"/programs/:program_id/water-reference",{bodyLimit:4096},(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",async(c,a)=>{
   if(sources?.w3ReferenceEnabled?.(a)!==true)throw new ManagerAuthorityErrorV1(403,"W3_REFERENCE_SCOPE_DENIED");
   if(Object.keys((req.query??{}) as object).length)throw new ProgramHoldV1(400,"QUERY_INVALID");
   const b=waterReference.parse(req.body),p=await readCurrentManagerProgramV1(c,a,(req.params as any).program_id);
   if(p.fact_id!==b.program_fact_id)throw new ProgramHoldV1(409,"PROGRAM_VERSION_CONFLICT");
   const area=p.payload.targets?.planned_area_ha;
   if(p.payload.status!=="DRAFT"||!["CORN","MAIZE"].includes(p.payload.crop_code.toUpperCase())||p.payload.targets?.yield_target_basis?.product_type!=="GRAIN_MAIZE"||typeof area!=="number"||!Number.isFinite(area)||area<=0)throw new ProgramHoldV1(409,"W3_REFERENCE_TARGET_UNAVAILABLE");
   // Server-owned research assumptions; manager selects an approved ETa scenario, not model coefficients.
   const seasonal=evaluateSeasonalMaizeWaterYieldReferenceV1({area_ha:area,ym_t_per_ha:12,etm_mm:600,eta_mm:b.eta_mm});
   const supply=calculateDeclaredWaterSupplyV1({flow_m3_per_h:b.flow_m3_per_h,operating_hours_per_day:b.operating_hours_per_day,covered_area_ha:area,source_label:"TEST_ONLY manager declared capacity"});
   return {field_id:a.field_id,program_id:p.payload.program_id,program_fact_id:p.fact_id,seasonal,supply,declared_target_kg_per_ha:p.payload.targets?.yield_kg_per_ha??null,comparison_semantics:"NUMERIC_REFERENCE_ONLY_MOISTURE_BASIS_NOT_COMPARABLE",test_only:true,production_eligible:false,action_authority:false};
 }));
 app.get(prefix+"/programs/:program_id/versions/:version_id",(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",(c,a)=>
   readExactManagerProgramV1(c,a,(req.params as any).program_id,(req.params as any).version_id)));
 app.get(prefix+"/programs/:program_id",(req,reply)=>run(req,reply,"READ_FIELD_PROGRAM",(c,a)=>{
   const q=query.parse(req.query??{}),program=(req.params as any).program_id;
   return q.fact_id?readExactManagerProgramV1(c,a,program,q.fact_id):readCurrentManagerProgramV1(c,a,program);
 }));
 app.post(prefix+"/decision-bases",{bodyLimit:4096},(req,reply)=>run(req,reply,"CAPTURE_DECISION_BASIS",(c,a,current,addCheck)=>{
   const b=exact.parse(req.body);
   return captureManagerDecisionTimeBasisV1(c,a,b.program_id,b.program_fact_id,b.request_id,current,sources,b.soil_report?{selection:b.soil_report,read:soilReader(req,c,a,addCheck)}:undefined);
 }));
 app.get(prefix+"/programs/:program_id/versions/:version_id/decision-bases",(req,reply)=>run(req,reply,"READ_DECISION_BASIS",(c,a,current,addCheck)=>
   readLatestManagerProgramBasisV1(c,a,(req.params as any).program_id,(req.params as any).version_id,sources,soilReader(req,c,a,addCheck))));
 app.get(prefix+"/decision-bases/:fact_id",(req,reply)=>run(req,reply,"READ_DECISION_BASIS",(c,a,current,addCheck)=>
   readManagerDecisionTimeBasisV1(c,a,(req.params as any).fact_id,sources,soilReader(req,c,a,addCheck))));
}
