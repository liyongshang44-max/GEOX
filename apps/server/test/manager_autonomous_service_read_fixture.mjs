// TEST_ONLY in-process read fixture, never registered on a listening server.
// Explicit isolated owner delegation, not FDW identity issuance or HUMAN
// impersonation. The manager's session is not accepted by this private port.
import Fastify from 'fastify';
import {randomUUID,createHash} from 'node:crypto';
import {ManagerAuthorityErrorV1} from '../src/auth/manager_authority_v1.ts';
import {registerManagerDecisionWorkbenchV1} from '../src/routes/manager_decision_workbench_v1.ts';

const actions=new Set(['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY','READ_FIELD_ASSET_ARCHIVE','READ_FIELD_RESOURCES','READ_SOIL_DOCUMENT','READ_CROP_REVIEW','READ_FIELD_WORK_RECORD']);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const denied=()=>new ManagerAuthorityErrorV1(403,'ISOLATED_AUTONOMOUS_GRANT_DENIED');
export function createIsolatedAutonomousPlanReadFixture({pool,scope,programFactId,delegation,readOwner,sources,clock=Date.now}){
 const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'];
 if(!keys.every(k=>id(scope[k]))||!id(programFactId)||delegation.test_only!==true||delegation.production_hold!==true||
    delegation.principal_kind!=='SERVICE'||!id(delegation.service_id)||!id(delegation.delegated_actor_id)||!id(delegation.approval_ref)||
    !Number.isSafeInteger(delegation.valid_until_ms)||delegation.valid_until_ms<=clock()||delegation.valid_until_ms-clock()>24*3600000||
    !keys.every(k=>delegation.scope?.[k]===scope[k])||!Array.isArray(delegation.actions)||!delegation.actions.every(a=>actions.has(a)))throw denied();
 const config=structuredClone(delegation), exactScope=structuredClone(scope);
 const issued=new WeakSet(), secret=randomUUID()+randomUUID(),ref=createHash('sha256').update(secret).digest('hex');
 let closed=false;
 const current=(action)=>{
  const owner=readOwner();
  if(closed||clock()>=config.valid_until_ms||!owner||owner.status!=='ACTIVE'||!Number.isFinite(Date.parse(owner.expires_at))||Date.parse(owner.expires_at)<=clock()||
     owner.subject!==config.owner_subject||owner.autonomous_service_grant?.approval_ref!==config.approval_ref||
     owner.autonomous_service_grant?.status!=='ACTIVE'||owner.autonomous_service_grant?.service_id!==config.service_id||
     owner.autonomous_service_grant?.principal_kind!=='SERVICE'||owner.autonomous_service_grant?.owner_subject!==config.owner_subject||owner.autonomous_service_grant?.delegated_actor_id!==config.delegated_actor_id||owner.autonomous_service_grant?.mapping_version!==config.mapping_version||owner.autonomous_service_grant?.test_only!==true||owner.autonomous_service_grant?.production_hold!==true||
     !Number.isSafeInteger(owner.autonomous_service_grant.valid_until_ms)||clock()>=owner.autonomous_service_grant.valid_until_ms||
     owner.autonomous_service_grant.valid_until_ms>config.valid_until_ms||
     !keys.every(k=>owner.autonomous_service_grant.scope?.[k]===exactScope[k])||
     !config.actions.includes(action)||!owner.autonomous_service_grant.actions?.includes(action)||!owner.field_grants.includes(action))throw denied();
  return owner;
 };
 const authority={
  async authorize(credential,field,action){
   if(credential!==secret||field!==exactScope.field_id||!actions.has(action))throw denied();
   const owner=current(action),g=Object.freeze({actor_id:config.delegated_actor_id,tenant_id:exactScope.tenant_id,project_id:exactScope.project_id,
    group_id:exactScope.group_id,field_id:field,action,credential_ref:ref,grant_source_ref:Object.freeze({issuer:'isolated-test-delegation',id:config.approval_ref,version:String(owner.revision)}),
    mapping_version:config.mapping_version,valid_until_ms:Math.min(config.valid_until_ms,owner.autonomous_service_grant.valid_until_ms,Date.parse(owner.expires_at)),service_id:config.service_id,principal_kind:'SERVICE',test_only:true});
   issued.add(g);return g;
  },
  assertCurrent(g,field,action){
   if(!issued.has(g)||g.field_id!==field||field!==exactScope.field_id||g.action!==action||g.credential_ref!==ref||clock()>=g.valid_until_ms)throw denied();
   const owner=current(action);if(String(owner.revision)!==g.grant_source_ref.version)throw denied();
  }
 };
 const app=Fastify();
 const exactPath='/api/v1/manager/fields/'+exactScope.field_id+'/programs/'+exactScope.program_id+'?view=production-plan&fact_id='+programFactId;
 // Even possession of the isolated credential cannot use other routes,
 // historical or cross-field reads, query substitutions, or writes.
 app.addHook('onRequest',async(req,reply)=>{
  if(req.method!=='GET'||req.raw.url!==exactPath||req.headers.authorization!=='Bearer '+secret)return reply.code(403).send({ok:false,error:'ISOLATED_AUTONOMOUS_SCOPE_DENIED'});
 });
 registerManagerDecisionWorkbenchV1(app,pool,authority,sources);
 const inject=(method,url,credential=secret)=>app.inject({method,url,headers:{authorization:'Bearer '+credential}});
 return {
  exactPath,inject,credentialRef:ref,
  async grantCurrent(){try{await authority.authorize(secret,exactScope.field_id,'READ_DECISION_BASIS');await authority.authorize(secret,exactScope.field_id,'READ_FIELD_PROGRAM');return true;}catch{return false;}},
  async readSnapshot(){
   const r=await inject('GET',exactPath);
   if(r.statusCode!==200)throw Error('ISOLATED_PLAN_READ_'+r.statusCode);
   const x=r.json().item;
   if(x.fact_id!==programFactId||x.payload.season_id!==exactScope.season_id||x.payload.program_id!==exactScope.program_id)throw Error('ISOLATED_PLAN_SCOPE_INVALID');
   return {scope:structuredClone(exactScope),program_fact_id:x.fact_id,program_status:x.payload.status,production_plan:x.production_plan,test_only:true,action_authority:false};
  },
  async close(){closed=true;await app.close();}
 };
}
