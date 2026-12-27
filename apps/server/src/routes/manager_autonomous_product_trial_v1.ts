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
export function registerManagerAutonomousProductTrialV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,composition:ManagerAutonomousProductTrialCompositionV1){
 const trial=createManagerAutonomousProductTrialV1(pool,composition);
 const route='/api/v1/manager/fields/:field_id/programs/:program_id/autonomous-trial';
 const run=async(req:FastifyRequest,reply:FastifyReply)=>{
  reply.header('cache-control','no-store');
  const params=z.object({field_id:id,program_id:id}).strict().safeParse(req.params);
  if(!params.success||Object.keys((req.query??{}) as object).length)return reply.code(404).send({ok:false,error:'NOT_FOUND'});
  const {field_id,program_id}=params.data,token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  try{
   const read=await authority.authorize(token,field_id,'READ_FIELD_PROGRAM');
   const verifyRead=()=>authority.assertCurrent(read,field_id,'READ_FIELD_PROGRAM');
   verifyRead();const c=await pool.connect();let p;
   try{p=await readCurrentManagerProgramV1(c,read,program_id);verifyRead();}finally{c.release();}
   if(req.method==='POST'){
    const intent=command.parse(req.body);if(intent.program_fact_id!==p.fact_id)throw new ProgramHoldV1(409,'TRIAL_PROGRAM_VERSION_CHANGED');
    const write=await authority.authorize(token,field_id,'WRITE_FIELD_PROGRAM');
    if(write.actor_id!==read.actor_id||write.tenant_id!==read.tenant_id||write.project_id!==read.project_id||write.group_id!==read.group_id||write.credential_ref!==read.credential_ref||write.mapping_version!==read.mapping_version)throw new ManagerAuthorityErrorV1(403,'TRIAL_AUTHORITY_MISMATCH');
    const verify=()=>{verifyRead();authority.assertCurrent(write,field_id,'WRITE_FIELD_PROGRAM');};verify();
    if(intent.action==='START')await trial.start(write,p,verify);else await trial.revoke(write,p,verify);
   }
   verifyRead();const item=await trial.read(read,p);verifyRead();return reply.send({ok:true,item,test_only:true,production_eligible:false,action_authority:false});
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
 if(composition.recovery)app.addHook('onReady',async()=>{
  const started=Date.now();let working=false;
  const attempt=async()=>{if(working)return;working=true;try{await trial.recoverConfigured();}catch{app.log.warn('ISOLATED_PRODUCT_TRIAL_RECOVERY_HELD');}finally{working=false;}
   if(Date.now()-started>=65000&&recoveryTimer){clearInterval(recoveryTimer);recoveryTimer=undefined;}};
  await attempt();recoveryTimer=setInterval(()=>void attempt(),1000);recoveryTimer.unref?.();
 });
 app.addHook('onClose',async()=>{if(recoveryTimer)clearInterval(recoveryTimer);await trial.close();});

}
