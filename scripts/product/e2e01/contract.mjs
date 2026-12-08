import {createHash} from 'node:crypto';
export const field='field_geox_e2e01_001';
export const scope=Object.freeze({tenant_id:'tenant_geox_e2e01',project_id:'project_geox_e2e01',group_id:'group_geox_e2e01'});
export const issuer='https://auth.fdw.localhost:18443/realms/fdw-local';
export const tenant=Object.freeze({issuer,id:'fdw-local-tenant-a',version:'1'});
export const membership=Object.freeze({issuer,id:'group:/fdw-manager-a',version:'1'});
export const fieldActions=Object.freeze(['UPDATE_FIELD','READ_FIELD_GEOMETRY','READ_SOIL_DOCUMENT','UPLOAD_SOIL_DOCUMENT','CONFIRM_SOIL_DOCUMENT','REQUEST_CROP_REVIEW','READ_CROP_REVIEW']);
export const hash=x=>createHash('sha256').update(x).digest('hex');
const base='/api/v1/manager/fields', f=base+'/'+field, soil='/api/v1/fields/'+field+'/soil-documents', id='[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}';
// R2 is an explicit local integration mode, not an expansion of existing field grants.
export const r2FieldActions=Object.freeze(['READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','CAPTURE_DECISION_BASIS','READ_DECISION_BASIS']);
export function managerRoute(method,path,r2=false){
 if(typeof path!=='string'||path.includes('?')||path.includes('%')||path.includes('\\'))return false;
 if(r2===true){
  if(path===f+'/programs')return method==='GET'||method==='POST';
  if(new RegExp('^'+f+'/programs/'+id+'
 if(process.env.FOP_B1_NATIVE_TEST_ONLY==='1'&&process.env.GITHUB_REPOSITORY==='liyongshang44-max/farm-decision-workspace'&&process.env.GITHUB_HEAD_REF==='acceptance/fop01b-native-b1-private'){
  if(path===f+'/business-cases')return method==='GET'||method==='POST';
  if(new RegExp('^'+f+'/business-cases/'+id+'$').test(path))return method==='GET'||method==='PATCH';
  if(process.env.FOP_B5_NATIVE_READ_TEST_ONLY==='1'&&new RegExp('^'+f+'/business-cases/'+id+'/native-outcome$').test(path))return method==='GET';
  if(new RegExp('^'+f+'/business-cases/'+id+'/(workflow|alternatives|review|decision|followups)$').test(path))return method==='POST';
 }
 if(path===f)return method==='PUT';
 if(path===f+'/geometry'||path===f+'/customer-native-twin'||path===f+'/research-scenarios')return method==='GET';
 // Calculation only, independent native scenario authorization; retain exact field, CSRF and origin checks.
 if(path===f+'/customer-native-twin/scenarios')return method==='POST';
 if(path===soil)return method==='GET'||method==='POST';
 if(new RegExp('^'+soil+'/'+id+'/confirm$').test(path))return method==='POST';
 if(path===f+'/crop-reviews')return method==='GET'||method==='POST';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'$').test(path))return method==='GET';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/native-assessment$').test(path))return method==='GET'||method==='POST';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/scientific-result$').test(path))return method==='GET';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/climate-context$').test(path))return method==='GET';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/knowledge-evidence$').test(path))return method==='GET';
 // P4 native follow-up uses the existing READ/REQUEST_CROP_REVIEW grants.
 // Formal run preHandler independently denies all writes except the pinned A01/A07 route.
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/followups$').test(path))return method==='GET'||method==='POST';
 return false;
}
export function createBodyAllowed(body){
 return !!body&&typeof body==='object'&&!Array.isArray(body)&&body.field_id===field&&Object.keys(body).every(k=>['field_id','name','area_ha'].includes(k));
}
const same=(a,b)=>!!a&&a.issuer===b.issuer&&a.id===b.id&&a.version===b.version;
export function validatePolicy(p,subject,r2=false){
 if(!p||p.schema!=='geox.local-owner-land-grants.e2e01.v1'||p.decision!=='AUTHORIZE_BOUNDED_MANAGER_INTEGRATION'||p.subject!==subject||
 !['REVOKED','ACTIVE'].includes(p.create_status)||!Number.isSafeInteger(p.revision)||p.revision<1||
 !Array.isArray(p.field_grants)||new Set(p.field_grants).size!==p.field_grants.length||!p.field_grants.every(a=>fieldActions.includes(a)||(r2===true&&r2FieldActions.includes(a)))||
 !['PREWRITE','CREATE','FIELD'].includes(p.phase)||p.phase==='PREWRITE'&&p.field_grants.length||
 p.phase==='CREATE'&&(p.create_status!=='ACTIVE'||p.field_grants.length)||p.phase==='FIELD'&&p.create_status!=='REVOKED')throw Error('E2E01_OWNER_POLICY_INVALID');
 return p;
}
export function directory(readPolicy,subject,fieldExists,clock=Date.now,r2=false){
 if(!/^[a-f0-9-]{36}$/.test(subject))throw Error('E2E01_SUBJECT_REQUIRED');
 const load=a=>{
  if(a.issuer!==issuer||a.subject!==subject||a.principal_kind!=='HUMAN'||a.membership_status!=='ACTIVE'||a.mapping_version!=='fdw-local-mapping-v1'||!same(a.canonical_tenant_ref,tenant)||!same(a.membership_ref,membership))return null;
  const p=validatePolicy(readPolicy(),subject,r2), now=clock();
  return {p,common:{status:'ACTIVE',issuer,subject,canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:a.mapping_version,source_ref:{issuer:'urn:geox:local-owner:e2e01',id:'explicit-land-grants',version:String(p.revision)+':'+hash(JSON.stringify(p))},checked_at:new Date(now).toISOString(),valid_until:new Date(now+15000).toISOString()}};
 };
 const grant=(d,action,fid)=>({...d.common,...scope,actor_id:'fdw_'+subject,field_id:fid,action});
 return {
  async resolveLandGrant({assertion,field_id,action}){
   const d=load(assertion);if(!d)return null;
   if(action==='CREATE_FIELD')return field_id===null&&['PREWRITE','CREATE'].includes(d.p.phase)&&d.p.create_status==='ACTIVE'?grant(d,action,null):null;
   return field_id===field&&d.p.phase==='FIELD'&&d.p.field_grants.includes(action)&&await fieldExists()?grant(d,action,field):null;
  },
  async resolveLandInventory({assertion}){
   const d=load(assertion);if(!d)return null;
   const grants=d.p.phase==='FIELD'&&d.p.field_grants.includes('READ_FIELD_GEOMETRY')&&await fieldExists()?[grant(d,'READ_FIELD_GEOMETRY',field)]:[];
   return {...d.common,purpose:'LIST_MANAGED_FIELDS',grants};
  }
 };
}

// Cook station observation is a single explicit TEST_ONLY land context, not a
// new tenant router. FDW assertion and Owner land/display permissions stay separate.
export const cookField='field_test_cook_station_context';
export const cookScope=Object.freeze({tenant_id:'tenant_test_cook',project_id:'project_test_cook',group_id:'group_test_cook',field_id:cookField});
const cookDataset='usda_awdb_scan_2198_hourly_v1',cookUsePolicy='USDA_AWDB_PUBLIC_STATION_TEST_USE_V1';
const cookRef=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
const cookExpiry=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v)&&Number.isFinite(Date.parse(v));
const exactKeys=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function validateCookObservePolicy(p,subject){
 if(!exactKeys(p,['schema','decision','subject','revision','scope','land','observation_display'])||p.schema!=='geox.local-owner-cook-observe.v1'||p.decision!=='AUTHORIZE_COOK_STATION_OBSERVE_TEST_ONLY'||! /^[a-f0-9-]{36}$/.test(subject)||p.subject!==subject||!Number.isSafeInteger(p.revision)||p.revision<1||
 !exactKeys(p.scope,Object.keys(cookScope))||!Object.entries(cookScope).every(([k,v])=>p.scope[k]===v)||
 !exactKeys(p.land,['status','action','approval_ref','expires_at'])||!['ACTIVE','REVOKED'].includes(p.land.status)||p.land.action!=='READ_FIELD_GEOMETRY'||!cookRef(p.land.approval_ref)||!cookExpiry(p.land.expires_at)||
 !exactKeys(p.observation_display,['status','dataset_id','source_use_policy_ref','permission','approval_ref','expires_at'])||!['ACTIVE','REVOKED'].includes(p.observation_display.status)||p.observation_display.dataset_id!==cookDataset||p.observation_display.source_use_policy_ref!==cookUsePolicy||p.observation_display.permission!=='CANONICAL_OBSERVATION_DISPLAY'||!cookRef(p.observation_display.approval_ref)||!cookExpiry(p.observation_display.expires_at))throw Error('COOK_OWNER_POLICY_INVALID');
 return p;
}
export function cookObserveDirectory(readPolicy,subject,fieldExists,clock=Date.now){
 if(!/^[a-f0-9-]{36}$/.test(subject))throw Error('E2E01_SUBJECT_REQUIRED');
 const load=()=>validateCookObservePolicy(readPolicy(),subject);
 const refFor=p=>({issuer:'urn:geox:local-owner:cook-observe',id:p.land.approval_ref,version:String(p.revision)+':'+hash(JSON.stringify(p))});
 const active=(p,now)=>p.land.status==='ACTIVE'&&Date.parse(p.land.expires_at)>now;
 const assertionOk=a=>a.issuer===issuer&&a.subject===subject&&a.principal_kind==='HUMAN'&&a.membership_status==='ACTIVE'&&a.mapping_version==='fdw-local-mapping-v1'&&same(a.canonical_tenant_ref,tenant)&&same(a.membership_ref,membership);
 const common=(a,p,now)=>({status:'ACTIVE',issuer,subject,canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:a.mapping_version,source_ref:refFor(p),checked_at:new Date(now).toISOString(),valid_until:new Date(Math.min(now+15000,Date.parse(p.land.expires_at))).toISOString()});
 const grant=(c)=>({...c,...cookScope,actor_id:'fdw_'+subject,action:'READ_FIELD_GEOMETRY'});
 const bind=async a=>{
  if(!assertionOk(a))return null;
  const p=load(),now=clock();if(!active(p,now))return null;
  const exists=await fieldExists();const after=load(),at=clock();
  if(!exists||!same(refFor(p),refFor(after))||!active(after,at))return null;
  return common(a,after,at);
 };
 return {
  async resolveLandGrant({assertion,field_id,action}){if(field_id!==cookField||action!=='READ_FIELD_GEOMETRY')return null;const c=await bind(assertion);return c?grant(c):null;},
  async resolveLandInventory({assertion}){const c=await bind(assertion);return c?{...c,purpose:'LIST_MANAGED_FIELDS',grants:[grant(c)]}:null;},
  async resolveDisplayGrants(a){
   const p=load(),now=clock(),d=p.observation_display;
   if(!a||!Object.entries(cookScope).every(([k,v])=>a[k]===v)||a.actor_id!=='fdw_'+subject||a.action!=='READ_FIELD_GEOMETRY'||a.mapping_version!=='fdw-local-mapping-v1'||a.valid_until_ms<=now||!same(a.grant_source_ref,refFor(p))||!active(p,now)||d.status!=='ACTIVE'||Date.parse(d.expires_at)<=now)return [];
   return [{...cookScope,dataset_id:d.dataset_id,source_use_policy_ref:d.source_use_policy_ref,approval_ref:d.approval_ref,customer_visible:true,permission:d.permission,expires_at:new Date(Math.min(Date.parse(p.land.expires_at),Date.parse(d.expires_at))).toISOString()}];
  }
 };
}
).test(path))return method==='GET'||method==='PUT';
  if(new RegExp('^'+f+'/programs/'+id+'/versions/'+id+'
 if(process.env.FOP_B1_NATIVE_TEST_ONLY==='1'&&process.env.GITHUB_REPOSITORY==='liyongshang44-max/farm-decision-workspace'&&process.env.GITHUB_HEAD_REF==='acceptance/fop01b-native-b1-private'){
  if(path===f+'/business-cases')return method==='GET'||method==='POST';
  if(new RegExp('^'+f+'/business-cases/'+id+'$').test(path))return method==='GET'||method==='PATCH';
  if(process.env.FOP_B5_NATIVE_READ_TEST_ONLY==='1'&&new RegExp('^'+f+'/business-cases/'+id+'/native-outcome$').test(path))return method==='GET';
  if(new RegExp('^'+f+'/business-cases/'+id+'/(workflow|alternatives|review|decision|followups)$').test(path))return method==='POST';
 }
 if(path===f)return method==='PUT';
 if(path===f+'/geometry'||path===f+'/customer-native-twin'||path===f+'/research-scenarios')return method==='GET';
 // Calculation only, independent native scenario authorization; retain exact field, CSRF and origin checks.
 if(path===f+'/customer-native-twin/scenarios')return method==='POST';
 if(path===soil)return method==='GET'||method==='POST';
 if(new RegExp('^'+soil+'/'+id+'/confirm$').test(path))return method==='POST';
 if(path===f+'/crop-reviews')return method==='GET'||method==='POST';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'$').test(path))return method==='GET';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/native-assessment$').test(path))return method==='GET'||method==='POST';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/scientific-result$').test(path))return method==='GET';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/climate-context$').test(path))return method==='GET';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/knowledge-evidence$').test(path))return method==='GET';
 // P4 native follow-up uses the existing READ/REQUEST_CROP_REVIEW grants.
 // Formal run preHandler independently denies all writes except the pinned A01/A07 route.
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/followups$').test(path))return method==='GET'||method==='POST';
 return false;
}
export function createBodyAllowed(body){
 return !!body&&typeof body==='object'&&!Array.isArray(body)&&body.field_id===field&&Object.keys(body).every(k=>['field_id','name','area_ha'].includes(k));
}
const same=(a,b)=>!!a&&a.issuer===b.issuer&&a.id===b.id&&a.version===b.version;
export function validatePolicy(p,subject){
 if(!p||p.schema!=='geox.local-owner-land-grants.e2e01.v1'||p.decision!=='AUTHORIZE_BOUNDED_MANAGER_INTEGRATION'||p.subject!==subject||
 !['REVOKED','ACTIVE'].includes(p.create_status)||!Number.isSafeInteger(p.revision)||p.revision<1||
 !Array.isArray(p.field_grants)||new Set(p.field_grants).size!==p.field_grants.length||!p.field_grants.every(a=>fieldActions.includes(a))||
 !['PREWRITE','CREATE','FIELD'].includes(p.phase)||p.phase==='PREWRITE'&&p.field_grants.length||
 p.phase==='CREATE'&&(p.create_status!=='ACTIVE'||p.field_grants.length)||p.phase==='FIELD'&&p.create_status!=='REVOKED')throw Error('E2E01_OWNER_POLICY_INVALID');
 return p;
}
export function directory(readPolicy,subject,fieldExists,clock=Date.now){
 if(!/^[a-f0-9-]{36}$/.test(subject))throw Error('E2E01_SUBJECT_REQUIRED');
 const load=a=>{
  if(a.issuer!==issuer||a.subject!==subject||a.principal_kind!=='HUMAN'||a.membership_status!=='ACTIVE'||a.mapping_version!=='fdw-local-mapping-v1'||!same(a.canonical_tenant_ref,tenant)||!same(a.membership_ref,membership))return null;
  const p=validatePolicy(readPolicy(),subject), now=clock();
  return {p,common:{status:'ACTIVE',issuer,subject,canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:a.mapping_version,source_ref:{issuer:'urn:geox:local-owner:e2e01',id:'explicit-land-grants',version:String(p.revision)+':'+hash(JSON.stringify(p))},checked_at:new Date(now).toISOString(),valid_until:new Date(now+15000).toISOString()}};
 };
 const grant=(d,action,fid)=>({...d.common,...scope,actor_id:'fdw_'+subject,field_id:fid,action});
 return {
  async resolveLandGrant({assertion,field_id,action}){
   const d=load(assertion);if(!d)return null;
   if(action==='CREATE_FIELD')return field_id===null&&['PREWRITE','CREATE'].includes(d.p.phase)&&d.p.create_status==='ACTIVE'?grant(d,action,null):null;
   return field_id===field&&d.p.phase==='FIELD'&&d.p.field_grants.includes(action)&&await fieldExists()?grant(d,action,field):null;
  },
  async resolveLandInventory({assertion}){
   const d=load(assertion);if(!d)return null;
   const grants=d.p.phase==='FIELD'&&d.p.field_grants.includes('READ_FIELD_GEOMETRY')&&await fieldExists()?[grant(d,'READ_FIELD_GEOMETRY',field)]:[];
   return {...d.common,purpose:'LIST_MANAGED_FIELDS',grants};
  }
 };
}

// Cook station observation is a single explicit TEST_ONLY land context, not a
// new tenant router. FDW assertion and Owner land/display permissions stay separate.
export const cookField='field_test_cook_station_context';
export const cookScope=Object.freeze({tenant_id:'tenant_test_cook',project_id:'project_test_cook',group_id:'group_test_cook',field_id:cookField});
const cookDataset='usda_awdb_scan_2198_hourly_v1',cookUsePolicy='USDA_AWDB_PUBLIC_STATION_TEST_USE_V1';
const cookRef=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
const cookExpiry=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v)&&Number.isFinite(Date.parse(v));
const exactKeys=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function validateCookObservePolicy(p,subject){
 if(!exactKeys(p,['schema','decision','subject','revision','scope','land','observation_display'])||p.schema!=='geox.local-owner-cook-observe.v1'||p.decision!=='AUTHORIZE_COOK_STATION_OBSERVE_TEST_ONLY'||! /^[a-f0-9-]{36}$/.test(subject)||p.subject!==subject||!Number.isSafeInteger(p.revision)||p.revision<1||
 !exactKeys(p.scope,Object.keys(cookScope))||!Object.entries(cookScope).every(([k,v])=>p.scope[k]===v)||
 !exactKeys(p.land,['status','action','approval_ref','expires_at'])||!['ACTIVE','REVOKED'].includes(p.land.status)||p.land.action!=='READ_FIELD_GEOMETRY'||!cookRef(p.land.approval_ref)||!cookExpiry(p.land.expires_at)||
 !exactKeys(p.observation_display,['status','dataset_id','source_use_policy_ref','permission','approval_ref','expires_at'])||!['ACTIVE','REVOKED'].includes(p.observation_display.status)||p.observation_display.dataset_id!==cookDataset||p.observation_display.source_use_policy_ref!==cookUsePolicy||p.observation_display.permission!=='CANONICAL_OBSERVATION_DISPLAY'||!cookRef(p.observation_display.approval_ref)||!cookExpiry(p.observation_display.expires_at))throw Error('COOK_OWNER_POLICY_INVALID');
 return p;
}
export function cookObserveDirectory(readPolicy,subject,fieldExists,clock=Date.now){
 if(!/^[a-f0-9-]{36}$/.test(subject))throw Error('E2E01_SUBJECT_REQUIRED');
 const load=()=>validateCookObservePolicy(readPolicy(),subject);
 const refFor=p=>({issuer:'urn:geox:local-owner:cook-observe',id:p.land.approval_ref,version:String(p.revision)+':'+hash(JSON.stringify(p))});
 const active=(p,now)=>p.land.status==='ACTIVE'&&Date.parse(p.land.expires_at)>now;
 const assertionOk=a=>a.issuer===issuer&&a.subject===subject&&a.principal_kind==='HUMAN'&&a.membership_status==='ACTIVE'&&a.mapping_version==='fdw-local-mapping-v1'&&same(a.canonical_tenant_ref,tenant)&&same(a.membership_ref,membership);
 const common=(a,p,now)=>({status:'ACTIVE',issuer,subject,canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:a.mapping_version,source_ref:refFor(p),checked_at:new Date(now).toISOString(),valid_until:new Date(Math.min(now+15000,Date.parse(p.land.expires_at))).toISOString()});
 const grant=(c)=>({...c,...cookScope,actor_id:'fdw_'+subject,action:'READ_FIELD_GEOMETRY'});
 const bind=async a=>{
  if(!assertionOk(a))return null;
  const p=load(),now=clock();if(!active(p,now))return null;
  const exists=await fieldExists();const after=load(),at=clock();
  if(!exists||!same(refFor(p),refFor(after))||!active(after,at))return null;
  return common(a,after,at);
 };
 return {
  async resolveLandGrant({assertion,field_id,action}){if(field_id!==cookField||action!=='READ_FIELD_GEOMETRY')return null;const c=await bind(assertion);return c?grant(c):null;},
  async resolveLandInventory({assertion}){const c=await bind(assertion);return c?{...c,purpose:'LIST_MANAGED_FIELDS',grants:[grant(c)]}:null;},
  async resolveDisplayGrants(a){
   const p=load(),now=clock(),d=p.observation_display;
   if(!a||!Object.entries(cookScope).every(([k,v])=>a[k]===v)||a.actor_id!=='fdw_'+subject||a.action!=='READ_FIELD_GEOMETRY'||a.mapping_version!=='fdw-local-mapping-v1'||a.valid_until_ms<=now||!same(a.grant_source_ref,refFor(p))||!active(p,now)||d.status!=='ACTIVE'||Date.parse(d.expires_at)<=now)return [];
   return [{...cookScope,dataset_id:d.dataset_id,source_use_policy_ref:d.source_use_policy_ref,approval_ref:d.approval_ref,customer_visible:true,permission:d.permission,expires_at:new Date(Math.min(Date.parse(p.land.expires_at),Date.parse(d.expires_at))).toISOString()}];
  }
 };
}
).test(path))return method==='GET';
  if(path===f+'/decision-bases')return method==='POST';
  if(new RegExp('^'+f+'/decision-bases/'+id+'
 if(process.env.FOP_B1_NATIVE_TEST_ONLY==='1'&&process.env.GITHUB_REPOSITORY==='liyongshang44-max/farm-decision-workspace'&&process.env.GITHUB_HEAD_REF==='acceptance/fop01b-native-b1-private'){
  if(path===f+'/business-cases')return method==='GET'||method==='POST';
  if(new RegExp('^'+f+'/business-cases/'+id+'$').test(path))return method==='GET'||method==='PATCH';
  if(process.env.FOP_B5_NATIVE_READ_TEST_ONLY==='1'&&new RegExp('^'+f+'/business-cases/'+id+'/native-outcome$').test(path))return method==='GET';
  if(new RegExp('^'+f+'/business-cases/'+id+'/(workflow|alternatives|review|decision|followups)$').test(path))return method==='POST';
 }
 if(path===f)return method==='PUT';
 if(path===f+'/geometry'||path===f+'/customer-native-twin'||path===f+'/research-scenarios')return method==='GET';
 // Calculation only, independent native scenario authorization; retain exact field, CSRF and origin checks.
 if(path===f+'/customer-native-twin/scenarios')return method==='POST';
 if(path===soil)return method==='GET'||method==='POST';
 if(new RegExp('^'+soil+'/'+id+'/confirm$').test(path))return method==='POST';
 if(path===f+'/crop-reviews')return method==='GET'||method==='POST';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'$').test(path))return method==='GET';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/native-assessment$').test(path))return method==='GET'||method==='POST';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/scientific-result$').test(path))return method==='GET';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/climate-context$').test(path))return method==='GET';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/knowledge-evidence$').test(path))return method==='GET';
 // P4 native follow-up uses the existing READ/REQUEST_CROP_REVIEW grants.
 // Formal run preHandler independently denies all writes except the pinned A01/A07 route.
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/followups$').test(path))return method==='GET'||method==='POST';
 return false;
}
export function createBodyAllowed(body){
 return !!body&&typeof body==='object'&&!Array.isArray(body)&&body.field_id===field&&Object.keys(body).every(k=>['field_id','name','area_ha'].includes(k));
}
const same=(a,b)=>!!a&&a.issuer===b.issuer&&a.id===b.id&&a.version===b.version;
export function validatePolicy(p,subject){
 if(!p||p.schema!=='geox.local-owner-land-grants.e2e01.v1'||p.decision!=='AUTHORIZE_BOUNDED_MANAGER_INTEGRATION'||p.subject!==subject||
 !['REVOKED','ACTIVE'].includes(p.create_status)||!Number.isSafeInteger(p.revision)||p.revision<1||
 !Array.isArray(p.field_grants)||new Set(p.field_grants).size!==p.field_grants.length||!p.field_grants.every(a=>fieldActions.includes(a))||
 !['PREWRITE','CREATE','FIELD'].includes(p.phase)||p.phase==='PREWRITE'&&p.field_grants.length||
 p.phase==='CREATE'&&(p.create_status!=='ACTIVE'||p.field_grants.length)||p.phase==='FIELD'&&p.create_status!=='REVOKED')throw Error('E2E01_OWNER_POLICY_INVALID');
 return p;
}
export function directory(readPolicy,subject,fieldExists,clock=Date.now){
 if(!/^[a-f0-9-]{36}$/.test(subject))throw Error('E2E01_SUBJECT_REQUIRED');
 const load=a=>{
  if(a.issuer!==issuer||a.subject!==subject||a.principal_kind!=='HUMAN'||a.membership_status!=='ACTIVE'||a.mapping_version!=='fdw-local-mapping-v1'||!same(a.canonical_tenant_ref,tenant)||!same(a.membership_ref,membership))return null;
  const p=validatePolicy(readPolicy(),subject), now=clock();
  return {p,common:{status:'ACTIVE',issuer,subject,canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:a.mapping_version,source_ref:{issuer:'urn:geox:local-owner:e2e01',id:'explicit-land-grants',version:String(p.revision)+':'+hash(JSON.stringify(p))},checked_at:new Date(now).toISOString(),valid_until:new Date(now+15000).toISOString()}};
 };
 const grant=(d,action,fid)=>({...d.common,...scope,actor_id:'fdw_'+subject,field_id:fid,action});
 return {
  async resolveLandGrant({assertion,field_id,action}){
   const d=load(assertion);if(!d)return null;
   if(action==='CREATE_FIELD')return field_id===null&&['PREWRITE','CREATE'].includes(d.p.phase)&&d.p.create_status==='ACTIVE'?grant(d,action,null):null;
   return field_id===field&&d.p.phase==='FIELD'&&d.p.field_grants.includes(action)&&await fieldExists()?grant(d,action,field):null;
  },
  async resolveLandInventory({assertion}){
   const d=load(assertion);if(!d)return null;
   const grants=d.p.phase==='FIELD'&&d.p.field_grants.includes('READ_FIELD_GEOMETRY')&&await fieldExists()?[grant(d,'READ_FIELD_GEOMETRY',field)]:[];
   return {...d.common,purpose:'LIST_MANAGED_FIELDS',grants};
  }
 };
}

// Cook station observation is a single explicit TEST_ONLY land context, not a
// new tenant router. FDW assertion and Owner land/display permissions stay separate.
export const cookField='field_test_cook_station_context';
export const cookScope=Object.freeze({tenant_id:'tenant_test_cook',project_id:'project_test_cook',group_id:'group_test_cook',field_id:cookField});
const cookDataset='usda_awdb_scan_2198_hourly_v1',cookUsePolicy='USDA_AWDB_PUBLIC_STATION_TEST_USE_V1';
const cookRef=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
const cookExpiry=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v)&&Number.isFinite(Date.parse(v));
const exactKeys=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function validateCookObservePolicy(p,subject){
 if(!exactKeys(p,['schema','decision','subject','revision','scope','land','observation_display'])||p.schema!=='geox.local-owner-cook-observe.v1'||p.decision!=='AUTHORIZE_COOK_STATION_OBSERVE_TEST_ONLY'||! /^[a-f0-9-]{36}$/.test(subject)||p.subject!==subject||!Number.isSafeInteger(p.revision)||p.revision<1||
 !exactKeys(p.scope,Object.keys(cookScope))||!Object.entries(cookScope).every(([k,v])=>p.scope[k]===v)||
 !exactKeys(p.land,['status','action','approval_ref','expires_at'])||!['ACTIVE','REVOKED'].includes(p.land.status)||p.land.action!=='READ_FIELD_GEOMETRY'||!cookRef(p.land.approval_ref)||!cookExpiry(p.land.expires_at)||
 !exactKeys(p.observation_display,['status','dataset_id','source_use_policy_ref','permission','approval_ref','expires_at'])||!['ACTIVE','REVOKED'].includes(p.observation_display.status)||p.observation_display.dataset_id!==cookDataset||p.observation_display.source_use_policy_ref!==cookUsePolicy||p.observation_display.permission!=='CANONICAL_OBSERVATION_DISPLAY'||!cookRef(p.observation_display.approval_ref)||!cookExpiry(p.observation_display.expires_at))throw Error('COOK_OWNER_POLICY_INVALID');
 return p;
}
export function cookObserveDirectory(readPolicy,subject,fieldExists,clock=Date.now){
 if(!/^[a-f0-9-]{36}$/.test(subject))throw Error('E2E01_SUBJECT_REQUIRED');
 const load=()=>validateCookObservePolicy(readPolicy(),subject);
 const refFor=p=>({issuer:'urn:geox:local-owner:cook-observe',id:p.land.approval_ref,version:String(p.revision)+':'+hash(JSON.stringify(p))});
 const active=(p,now)=>p.land.status==='ACTIVE'&&Date.parse(p.land.expires_at)>now;
 const assertionOk=a=>a.issuer===issuer&&a.subject===subject&&a.principal_kind==='HUMAN'&&a.membership_status==='ACTIVE'&&a.mapping_version==='fdw-local-mapping-v1'&&same(a.canonical_tenant_ref,tenant)&&same(a.membership_ref,membership);
 const common=(a,p,now)=>({status:'ACTIVE',issuer,subject,canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:a.mapping_version,source_ref:refFor(p),checked_at:new Date(now).toISOString(),valid_until:new Date(Math.min(now+15000,Date.parse(p.land.expires_at))).toISOString()});
 const grant=(c)=>({...c,...cookScope,actor_id:'fdw_'+subject,action:'READ_FIELD_GEOMETRY'});
 const bind=async a=>{
  if(!assertionOk(a))return null;
  const p=load(),now=clock();if(!active(p,now))return null;
  const exists=await fieldExists();const after=load(),at=clock();
  if(!exists||!same(refFor(p),refFor(after))||!active(after,at))return null;
  return common(a,after,at);
 };
 return {
  async resolveLandGrant({assertion,field_id,action}){if(field_id!==cookField||action!=='READ_FIELD_GEOMETRY')return null;const c=await bind(assertion);return c?grant(c):null;},
  async resolveLandInventory({assertion}){const c=await bind(assertion);return c?{...c,purpose:'LIST_MANAGED_FIELDS',grants:[grant(c)]}:null;},
  async resolveDisplayGrants(a){
   const p=load(),now=clock(),d=p.observation_display;
   if(!a||!Object.entries(cookScope).every(([k,v])=>a[k]===v)||a.actor_id!=='fdw_'+subject||a.action!=='READ_FIELD_GEOMETRY'||a.mapping_version!=='fdw-local-mapping-v1'||a.valid_until_ms<=now||!same(a.grant_source_ref,refFor(p))||!active(p,now)||d.status!=='ACTIVE'||Date.parse(d.expires_at)<=now)return [];
   return [{...cookScope,dataset_id:d.dataset_id,source_use_policy_ref:d.source_use_policy_ref,approval_ref:d.approval_ref,customer_visible:true,permission:d.permission,expires_at:new Date(Math.min(Date.parse(p.land.expires_at),Date.parse(d.expires_at))).toISOString()}];
  }
 };
}
).test(path))return method==='GET';
 }
 if(path===base)return method==='GET'||method==='POST';
 if(process.env.FOP_B1_NATIVE_TEST_ONLY==='1'&&process.env.GITHUB_REPOSITORY==='liyongshang44-max/farm-decision-workspace'&&process.env.GITHUB_HEAD_REF==='acceptance/fop01b-native-b1-private'){
  if(path===f+'/business-cases')return method==='GET'||method==='POST';
  if(new RegExp('^'+f+'/business-cases/'+id+'$').test(path))return method==='GET'||method==='PATCH';
  if(process.env.FOP_B5_NATIVE_READ_TEST_ONLY==='1'&&new RegExp('^'+f+'/business-cases/'+id+'/native-outcome$').test(path))return method==='GET';
  if(new RegExp('^'+f+'/business-cases/'+id+'/(workflow|alternatives|review|decision|followups)$').test(path))return method==='POST';
 }
 if(path===f)return method==='PUT';
 if(path===f+'/geometry'||path===f+'/customer-native-twin'||path===f+'/research-scenarios')return method==='GET';
 // Calculation only, independent native scenario authorization; retain exact field, CSRF and origin checks.
 if(path===f+'/customer-native-twin/scenarios')return method==='POST';
 if(path===soil)return method==='GET'||method==='POST';
 if(new RegExp('^'+soil+'/'+id+'/confirm$').test(path))return method==='POST';
 if(path===f+'/crop-reviews')return method==='GET'||method==='POST';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'$').test(path))return method==='GET';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/native-assessment$').test(path))return method==='GET'||method==='POST';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/scientific-result$').test(path))return method==='GET';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/climate-context$').test(path))return method==='GET';
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/knowledge-evidence$').test(path))return method==='GET';
 // P4 native follow-up uses the existing READ/REQUEST_CROP_REVIEW grants.
 // Formal run preHandler independently denies all writes except the pinned A01/A07 route.
 if(new RegExp('^'+f+'/crop-reviews/'+id+'/followups$').test(path))return method==='GET'||method==='POST';
 return false;
}
export function createBodyAllowed(body){
 return !!body&&typeof body==='object'&&!Array.isArray(body)&&body.field_id===field&&Object.keys(body).every(k=>['field_id','name','area_ha'].includes(k));
}
const same=(a,b)=>!!a&&a.issuer===b.issuer&&a.id===b.id&&a.version===b.version;
export function validatePolicy(p,subject){
 if(!p||p.schema!=='geox.local-owner-land-grants.e2e01.v1'||p.decision!=='AUTHORIZE_BOUNDED_MANAGER_INTEGRATION'||p.subject!==subject||
 !['REVOKED','ACTIVE'].includes(p.create_status)||!Number.isSafeInteger(p.revision)||p.revision<1||
 !Array.isArray(p.field_grants)||new Set(p.field_grants).size!==p.field_grants.length||!p.field_grants.every(a=>fieldActions.includes(a))||
 !['PREWRITE','CREATE','FIELD'].includes(p.phase)||p.phase==='PREWRITE'&&p.field_grants.length||
 p.phase==='CREATE'&&(p.create_status!=='ACTIVE'||p.field_grants.length)||p.phase==='FIELD'&&p.create_status!=='REVOKED')throw Error('E2E01_OWNER_POLICY_INVALID');
 return p;
}
export function directory(readPolicy,subject,fieldExists,clock=Date.now){
 if(!/^[a-f0-9-]{36}$/.test(subject))throw Error('E2E01_SUBJECT_REQUIRED');
 const load=a=>{
  if(a.issuer!==issuer||a.subject!==subject||a.principal_kind!=='HUMAN'||a.membership_status!=='ACTIVE'||a.mapping_version!=='fdw-local-mapping-v1'||!same(a.canonical_tenant_ref,tenant)||!same(a.membership_ref,membership))return null;
  const p=validatePolicy(readPolicy(),subject), now=clock();
  return {p,common:{status:'ACTIVE',issuer,subject,canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:a.mapping_version,source_ref:{issuer:'urn:geox:local-owner:e2e01',id:'explicit-land-grants',version:String(p.revision)+':'+hash(JSON.stringify(p))},checked_at:new Date(now).toISOString(),valid_until:new Date(now+15000).toISOString()}};
 };
 const grant=(d,action,fid)=>({...d.common,...scope,actor_id:'fdw_'+subject,field_id:fid,action});
 return {
  async resolveLandGrant({assertion,field_id,action}){
   const d=load(assertion);if(!d)return null;
   if(action==='CREATE_FIELD')return field_id===null&&['PREWRITE','CREATE'].includes(d.p.phase)&&d.p.create_status==='ACTIVE'?grant(d,action,null):null;
   return field_id===field&&d.p.phase==='FIELD'&&d.p.field_grants.includes(action)&&await fieldExists()?grant(d,action,field):null;
  },
  async resolveLandInventory({assertion}){
   const d=load(assertion);if(!d)return null;
   const grants=d.p.phase==='FIELD'&&d.p.field_grants.includes('READ_FIELD_GEOMETRY')&&await fieldExists()?[grant(d,'READ_FIELD_GEOMETRY',field)]:[];
   return {...d.common,purpose:'LIST_MANAGED_FIELDS',grants};
  }
 };
}

// Cook station observation is a single explicit TEST_ONLY land context, not a
// new tenant router. FDW assertion and Owner land/display permissions stay separate.
export const cookField='field_test_cook_station_context';
export const cookScope=Object.freeze({tenant_id:'tenant_test_cook',project_id:'project_test_cook',group_id:'group_test_cook',field_id:cookField});
const cookDataset='usda_awdb_scan_2198_hourly_v1',cookUsePolicy='USDA_AWDB_PUBLIC_STATION_TEST_USE_V1';
const cookRef=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
const cookExpiry=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v)&&Number.isFinite(Date.parse(v));
const exactKeys=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function validateCookObservePolicy(p,subject){
 if(!exactKeys(p,['schema','decision','subject','revision','scope','land','observation_display'])||p.schema!=='geox.local-owner-cook-observe.v1'||p.decision!=='AUTHORIZE_COOK_STATION_OBSERVE_TEST_ONLY'||! /^[a-f0-9-]{36}$/.test(subject)||p.subject!==subject||!Number.isSafeInteger(p.revision)||p.revision<1||
 !exactKeys(p.scope,Object.keys(cookScope))||!Object.entries(cookScope).every(([k,v])=>p.scope[k]===v)||
 !exactKeys(p.land,['status','action','approval_ref','expires_at'])||!['ACTIVE','REVOKED'].includes(p.land.status)||p.land.action!=='READ_FIELD_GEOMETRY'||!cookRef(p.land.approval_ref)||!cookExpiry(p.land.expires_at)||
 !exactKeys(p.observation_display,['status','dataset_id','source_use_policy_ref','permission','approval_ref','expires_at'])||!['ACTIVE','REVOKED'].includes(p.observation_display.status)||p.observation_display.dataset_id!==cookDataset||p.observation_display.source_use_policy_ref!==cookUsePolicy||p.observation_display.permission!=='CANONICAL_OBSERVATION_DISPLAY'||!cookRef(p.observation_display.approval_ref)||!cookExpiry(p.observation_display.expires_at))throw Error('COOK_OWNER_POLICY_INVALID');
 return p;
}
export function cookObserveDirectory(readPolicy,subject,fieldExists,clock=Date.now){
 if(!/^[a-f0-9-]{36}$/.test(subject))throw Error('E2E01_SUBJECT_REQUIRED');
 const load=()=>validateCookObservePolicy(readPolicy(),subject);
 const refFor=p=>({issuer:'urn:geox:local-owner:cook-observe',id:p.land.approval_ref,version:String(p.revision)+':'+hash(JSON.stringify(p))});
 const active=(p,now)=>p.land.status==='ACTIVE'&&Date.parse(p.land.expires_at)>now;
 const assertionOk=a=>a.issuer===issuer&&a.subject===subject&&a.principal_kind==='HUMAN'&&a.membership_status==='ACTIVE'&&a.mapping_version==='fdw-local-mapping-v1'&&same(a.canonical_tenant_ref,tenant)&&same(a.membership_ref,membership);
 const common=(a,p,now)=>({status:'ACTIVE',issuer,subject,canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:a.mapping_version,source_ref:refFor(p),checked_at:new Date(now).toISOString(),valid_until:new Date(Math.min(now+15000,Date.parse(p.land.expires_at))).toISOString()});
 const grant=(c)=>({...c,...cookScope,actor_id:'fdw_'+subject,action:'READ_FIELD_GEOMETRY'});
 const bind=async a=>{
  if(!assertionOk(a))return null;
  const p=load(),now=clock();if(!active(p,now))return null;
  const exists=await fieldExists();const after=load(),at=clock();
  if(!exists||!same(refFor(p),refFor(after))||!active(after,at))return null;
  return common(a,after,at);
 };
 return {
  async resolveLandGrant({assertion,field_id,action}){if(field_id!==cookField||action!=='READ_FIELD_GEOMETRY')return null;const c=await bind(assertion);return c?grant(c):null;},
  async resolveLandInventory({assertion}){const c=await bind(assertion);return c?{...c,purpose:'LIST_MANAGED_FIELDS',grants:[grant(c)]}:null;},
  async resolveDisplayGrants(a){
   const p=load(),now=clock(),d=p.observation_display;
   if(!a||!Object.entries(cookScope).every(([k,v])=>a[k]===v)||a.actor_id!=='fdw_'+subject||a.action!=='READ_FIELD_GEOMETRY'||a.mapping_version!=='fdw-local-mapping-v1'||a.valid_until_ms<=now||!same(a.grant_source_ref,refFor(p))||!active(p,now)||d.status!=='ACTIVE'||Date.parse(d.expires_at)<=now)return [];
   return [{...cookScope,dataset_id:d.dataset_id,source_use_policy_ref:d.source_use_policy_ref,approval_ref:d.approval_ref,customer_visible:true,permission:d.permission,expires_at:new Date(Math.min(Date.parse(p.land.expires_at),Date.parse(d.expires_at))).toISOString()}];
  }
 };
}
