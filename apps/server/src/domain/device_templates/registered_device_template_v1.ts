import type {Pool,PoolClient} from 'pg';
import {computeSkillRegistryReadRowsV1,type SkillRegistryReadRow} from '../../projections/skill_registry_read_v1.js';
import {DEVICE_TEMPLATES_V1,DEVICE_TEMPLATE_CAPABILITY_V1,isNewDeviceTemplateCodeV1,parseRegisteredDeviceTemplateV1,materializeRegisteredDeviceTemplateV1,type ResolvedDeviceTemplateV1} from './device_templates_v1.js';

type Scope={tenant_id:string;project_id:string;group_id:string};
export const deviceTemplateSkillIdV1=(code:string)=>'geox.device-template.'+code;
export const isDeviceTemplatePackageSkillIdV1=(v:unknown)=>typeof v==='string'&&v.trim().toLowerCase().startsWith('geox.device-template.');
export class DeviceTemplatePackageErrorV1 extends Error {
 constructor(readonly status:400|403|404|409,message:string){super(message);}
}
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
export const latestDeviceTemplateFactV1=(rows:readonly SkillRegistryReadRow[])=>{
 if(!rows.length)return null;const at=Math.max(...rows.map(x=>x.updated_at_ts_ms));const matches=rows.filter(x=>x.updated_at_ts_ms===at);
 if(!Number.isFinite(at)||at<=0||matches.length!==1)throw new DeviceTemplatePackageErrorV1(409,'DEVICE_TEMPLATE_HISTORY_AMBIGUOUS');return matches[0];
};
export async function readRegisteredDeviceTemplateHistoryV1(db:Pool|PoolClient,scope:Scope,code:string){
 if(!isNewDeviceTemplateCodeV1(code))throw new DeviceTemplatePackageErrorV1(400,'DEVICE_TEMPLATE_CODE_INVALID_OR_BUILTIN');
 const skill_id=deviceTemplateSkillIdV1(code),rows=await computeSkillRegistryReadRowsV1(db,scope,{exactSkillHistory:skill_id});
 const definitions=rows.filter(x=>x.fact_type==='skill_definition_v1'),bindings=rows.filter(x=>x.fact_type==='skill_binding_v1');
 if(definitions.some(x=>x.category!=='device'||x.scope_type!=='TENANT'||x.rollout_mode!=='DIRECT'||x.trigger_stage!=='before_recommendation'||!Array.isArray(x.payload_json?.capabilities)||!x.payload_json.capabilities.includes(DEVICE_TEMPLATE_CAPABILITY_V1)||!parseRegisteredDeviceTemplateV1(x.payload_json?.binding_conditions?.manager_device_template_v1,code))||
 bindings.some(x=>x.category!=='device'||x.scope_type!=='TENANT'||x.rollout_mode!=='DIRECT'||x.trigger_stage!=='before_recommendation'||x.bind_target!==scope.tenant_id||!['ACTIVE','DISABLED'].includes(x.status??'')))throw new DeviceTemplatePackageErrorV1(409,'DEVICE_TEMPLATE_HISTORY_CONFLICT');
 return {skill_id,definitions,bindings,current:latestDeviceTemplateFactV1(bindings)};
}
// This is an observation descriptor, not a new executed Skill. Resolve from
// the old registry ledger, including disable and replacement; ambiguity is
// fail closed. Built-in templates and their legacy registration remain intact.
export async function resolveRegisteredDeviceTemplateV1(db:Pool|PoolClient,scope:Scope,code:string):Promise<ResolvedDeviceTemplateV1|null>{
 if(Object.hasOwn(DEVICE_TEMPLATES_V1,code))return DEVICE_TEMPLATES_V1[code];
 if(!isNewDeviceTemplateCodeV1(code))return null;
 const {skill_id,definitions,current}=await readRegisteredDeviceTemplateHistoryV1(db,scope,code);
 if(!current||current.status!=='ACTIVE'||!id(current.fact_id)||!id(current.version))return null;
 const matches=definitions.filter(x=>x.version===current.version);
 if(matches.length!==1)return null;const d=matches[0];
 if(d.status!=='ACTIVE'||d.payload_json?.enabled!==true||!id(d.fact_id))return null;
 const descriptor=parseRegisteredDeviceTemplateV1(d.payload_json.binding_conditions.manager_device_template_v1,code);
 if(!descriptor)return null;
 const active_since_ms=Math.max(d.updated_at_ts_ms,current.updated_at_ts_ms);
 if(!Number.isFinite(active_since_ms)||active_since_ms<=0||active_since_ms>Date.now())return null;
 return materializeRegisteredDeviceTemplateV1(descriptor,{skill_id,version:current.version,definition_fact_id:d.fact_id,binding_fact_id:current.fact_id,active_since_ms});
}

export const deviceTemplateRegistryLockKeyV1=(scope:Scope,code:string)=>JSON.stringify([scope.tenant_id,scope.project_id,scope.group_id,deviceTemplateSkillIdV1(code)]);
export async function lockDeviceTemplateForRegistrationV1(db:PoolClient,scope:Scope,code:string,mode:string){
 if(Object.hasOwn(DEVICE_TEMPLATES_V1,code)){
  const t=DEVICE_TEMPLATES_V1[code];
  if((t.simulated_resource_role||t.simulated_review_source)&&(mode!=='simulator'||process.env.NODE_ENV==='production'||process.env.GEOX_RUNTIME_ENV&&!['test','development'].includes(process.env.GEOX_RUNTIME_ENV)))throw new DeviceTemplatePackageErrorV1(400,'SIMULATED_RESOURCE_TEMPLATE_TEST_ONLY');
  return t as ResolvedDeviceTemplateV1;
 }
 if(!isNewDeviceTemplateCodeV1(code))throw new DeviceTemplatePackageErrorV1(400,'UNKNOWN_TEMPLATE_CODE:'+code);
 await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[deviceTemplateRegistryLockKeyV1(scope,code)]);
 const template=await resolveRegisteredDeviceTemplateV1(db,scope,code);
 if(!template)throw new DeviceTemplatePackageErrorV1(400,'UNKNOWN_OR_INACTIVE_TEMPLATE_CODE:'+code);
 if(mode!=='real')throw new DeviceTemplatePackageErrorV1(400,'REGISTERED_TEMPLATE_REAL_ONLY');
 return template;
}
