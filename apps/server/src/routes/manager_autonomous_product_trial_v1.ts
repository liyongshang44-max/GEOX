import {isDeepStrictEqual} from 'node:util';
import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import type {Pool} from 'pg';
import {z} from 'zod';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1} from '../auth/manager_authority_v1.js';
import {readCurrentManagerProgramV1,ProgramHoldV1} from '../domain/program/manager_field_program_v1.js';
import {createManagerAutonomousProductTrialV1,type ManagerAutonomousProductTrialCompositionV1} from '../services/manager_autonomous_product_trial_v1.js';
const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const command=z.discriminatedUnion('action',[
 z.object({action:z.literal('START'),program_fact_id:id,confirm_simulation:z.literal(true)}).strict(),
 z.object({action:z.literal('STOP'),program_fact_id:id}).strict()
]);
export function registerManagerAutonomousProductTrialV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,composition?:ManagerAutonomousProductTrialCompositionV1){
 // An ordinary customer without an independently admitted service/runtime
 // may read its current Plan's readiness. Never create a test journal or
 // service principal merely because ordinary manager read/write exists.
 const trial=composition?createManagerAutonomousProductTrialV1(pool,composition):null;
 const route='/api/v1/manager/fields/:field_id/programs/:program_id/autonomous-trial';
 const run=async(req:FastifyRequest,reply:FastifyReply)=>{
  reply.header('cache-control','no-store');
  const params=z.object({field_id:id,program_id:id}).strict().safeParse(req.params);
  if(!params.success||Object.keys((req.query??{}) as object).length)return reply.code(404).send({ok:false,error:'NOT_FOUND'});
  const {field_id,program_id}=params.data,token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  try{
   let read=await authority.authorize(token,field_id,'READ_FIELD_PROGRAM');
   const verifyRead=()=>authority.assertCurrent(read,field_id,'READ_FIELD_PROGRAM');
   verifyRead();const c=await pool.connect();let p;
   try{p=await readCurrentManagerProgramV1(c,read,program_id);verifyRead();}finally{c.release();}
   if(req.method==='POST'){
    if(!trial)throw new ManagerAuthorityErrorV1(403,'ISOLATED_PRODUCT_TRIAL_NOT_ADMITTED');
    const intent=command.parse(req.body);if(intent.program_fact_id!==p.fact_id)throw new ProgramHoldV1(409,'TRIAL_PROGRAM_VERSION_CHANGED');
    const write=await authority.authorize(token,field_id,'WRITE_FIELD_PROGRAM');
    if(write.actor_id!==read.actor_id||write.tenant_id!==read.tenant_id||write.project_id!==read.project_id||write.group_id!==read.group_id||write.credential_ref!==read.credential_ref||write.mapping_version!==read.mapping_version)throw new ManagerAuthorityErrorV1(403,'TRIAL_AUTHORITY_MISMATCH');
    const verify=()=>{verifyRead();authority.assertCurrent(write,field_id,'WRITE_FIELD_PROGRAM');};verify();
    if(intent.action==='START')await trial.start(write,p,verify);else await trial.revoke(write,p,verify);
    // The original short manager WRITE lease is consumed and checked only
    // by the command, before its durable commit. Launch/reconcile can outlast
    // that lease. Never replay the mutation or extend its write authority;
    // obtain a fresh independent READ lease for response construction.
    const previous=read,fresh=await authority.authorize(token,field_id,'READ_FIELD_PROGRAM');
    if(fresh.actor_id!==previous.actor_id||fresh.tenant_id!==previous.tenant_id||fresh.project_id!==previous.project_id||fresh.group_id!==previous.group_id||fresh.field_id!==previous.field_id||fresh.credential_ref!==previous.credential_ref||fresh.mapping_version!==previous.mapping_version||!isDeepStrictEqual(fresh.grant_source_ref,previous.grant_source_ref))
     throw new ManagerAuthorityErrorV1(403,'TRIAL_RESPONSE_READ_AUTHORITY_CHANGED');
    read=fresh;verifyRead();
    const responseRead=await pool.connect();
    try{const retained=await readCurrentManagerProgramV1(responseRead,read,program_id);verifyRead();if(retained.fact_id!==p.fact_id||retained.payload.program_id!==p.payload.program_id||retained.payload.season_id!==p.payload.season_id)throw new ProgramHoldV1(409,'TRIAL_PROGRAM_VERSION_CHANGED');p=retained;}finally{responseRead.release();}

   }
   verifyRead();
   const checked_at_ms=Date.now();
   const item=trial?await trial.read(read,p):{
    program_fact_id:p.fact_id,state:'NOT_ADMITTED',reason:['DRAFT','ACTIVE'].includes(p.payload.status)?'INDEPENDENT_REFERENCE_SERVICE_DELEGATION_REQUIRED':'PROGRAM_NOT_OPEN',
    eligible:false,readiness_only:true,reference_only:true,continuous_reference:false,background_running:false,
    readiness_checked_at_ms:checked_at_ms,next_suggested_check_at_ms:checked_at_ms+60000,
    max_runtime_ms:null,max_model_water_m3:0,max_model_operations:0,work_limits:null,harvest_observation_limit:null,
    simulated_environment:null,scenario_progress:null,work_results:[],harvest_results:[],references:[],work_pending:false,checkpoint:null,outcome:null,valid_until_ms:null,
    test_only:true,production_hold:true,physical_execution:false,action_authority:false};
   verifyRead();return reply.send({ok:true,item,test_only:true,production_eligible:false,action_authority:false});
  }catch(e){
   if(e instanceof z.ZodError)return reply.code(400).send({ok:false,error:'INVALID_INPUT'});
   if(e instanceof ProgramHoldV1||e instanceof ManagerAuthorityErrorV1)return reply.code(e.status).send({ok:false,error:e.message});
   return reply.code(503).send({ok:false,error:'ISOLATED_PRODUCT_TRIAL_UNAVAILABLE'});
  }
 };
 app.get(route,run);app.post(route,run);
 // No customer request triggers restart. Only the explicit isolated owner
 // composition may restore the original consent during server startup.
 let recoveryTimer:ReturnType<typeof setInterval>|undefined;
 if(trial&&composition?.recovery)app.addHook('onReady',async()=>{
  const started=Date.now();let working=false;
  const attempt=async()=>{if(working)return;working=true;try{await trial.recoverConfigured();}catch{app.log.warn('ISOLATED_PRODUCT_TRIAL_RECOVERY_HELD');}finally{working=false;}
   if(Date.now()-started>=65000&&recoveryTimer){clearInterval(recoveryTimer);recoveryTimer=undefined;}};
  await attempt();recoveryTimer=setInterval(()=>void attempt(),1000);recoveryTimer.unref?.();
 });
 app.addHook('onClose',async()=>{if(recoveryTimer)clearInterval(recoveryTimer);await trial?.close();});

}
