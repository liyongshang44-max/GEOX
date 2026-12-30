import {buildGeoxProductionScienceSiteContextV1,replayGeoxProductionScienceSiteContextV1} from '../../../apps/server/src/domain/agronomy/manager-production-science-source-catalog-v1.mjs';
import {createHash} from 'node:crypto';
export const field='field_geox_e2e01_001';
export const w123Field='field_test_w123_corn_100ha';
export const deereField='field_deere_sandbox_9593400_6f6c9453-a32c-432c-a285-71a7ec4099bb';
export const deereName='GEOXFIELD';
const deereReceipt='f91ad21780db8efb2be6be7dcf1fb1f26f76111232da5f11721793f05d1fe33b';
const deerePolicy=p=>p?.r2_deere_test_field;
const deereActive=p=>p?.phase==='FIELD'&&deerePolicy(p)?.status==='ACTIVE';
const deereActions=['READ_FIELD_GEOMETRY','UPDATE_FIELD'];

export const scope=Object.freeze({tenant_id:'tenant_geox_e2e01',project_id:'project_geox_e2e01',group_id:'group_geox_e2e01'});
export const issuer='https://auth.fdw.localhost:18443/realms/fdw-local';
export const tenant=Object.freeze({issuer,id:'fdw-local-tenant-a',version:'1'});
export const membership=Object.freeze({issuer,id:'group:/fdw-manager-a',version:'1'});
export const fieldActions=Object.freeze(['UPDATE_FIELD','READ_FIELD_GEOMETRY','READ_SOIL_DOCUMENT','UPLOAD_SOIL_DOCUMENT','CONFIRM_SOIL_DOCUMENT','REQUEST_CROP_REVIEW','READ_CROP_REVIEW']);
export const hash=x=>createHash('sha256').update(x).digest('hex');
const stable=v=>{if(v===null||typeof v!=='object')return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(stable).join(',')+']';const o=v;return '{'+Object.keys(o).sort().map(k=>JSON.stringify(k)+':'+stable(o[k])).join(',')+'}';};
export const digest=v=>hash(stable(v));
const base='/api/v1/manager/fields', f=base+'/'+field, soil='/api/v1/fields/'+field+'/soil-documents', id='[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}';
// R2 is an explicit local integration mode, not an expansion of existing field grants.
export const r2FieldActions=Object.freeze(['READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','CAPTURE_DECISION_BASIS','READ_DECISION_BASIS','CREATE_PLANNED_SEASON','READ_FIELD_RESOURCES','READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS','READ_FIELD_ASSET_ARCHIVE','WRITE_FIELD_ASSET_ARCHIVE','READ_SHARED_RESOURCES','WRITE_SHARED_RESOURCES']);
// Separate explicit Owner grants, never included in existing default grant arrays.
const passiveWorkActions=Object.freeze(['READ_FIELD_WORK_RECORD','WRITE_FIELD_WORK_RECORD']);
const w123Actions=Object.freeze(['READ_FIELD_GEOMETRY','UPDATE_FIELD','READ_SOIL_DOCUMENT','UPLOAD_SOIL_DOCUMENT','CONFIRM_SOIL_DOCUMENT','READ_CROP_REVIEW',...r2FieldActions.filter(x=>!['READ_FIELD_RESOURCES','READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS','READ_FIELD_ASSET_ARCHIVE','WRITE_FIELD_ASSET_ARCHIVE','READ_SHARED_RESOURCES','WRITE_SHARED_RESOURCES'].includes(x))]);
const historyActions=Object.freeze(['READ_HISTORICAL_PRODUCTION','WRITE_HISTORICAL_PRODUCTION','CLOSE_PRODUCTION_SEASON']);
const historyPolicy=p=>p?.r2_historical_production;
const historyActive=(p,now)=>p.phase==='FIELD'&&historyPolicy(p)?.status==='ACTIVE'&&Date.parse(historyPolicy(p).expires_at)>now;
export function historicalProductionAllowed(p,a,season,subject,now=Date.now()){
 const h=historyPolicy(p);return historyActive(p,now)&&h.season_id===season&&h.actions.includes(a?.action)&&a?.field_id===field&&a.actor_id==='fdw_'+subject&&a.mapping_version==='fdw-local-mapping-v1'&&Object.entries(scope).every(([k,v])=>a[k]===v)&&a.valid_until_ms>now&&a.grant_source_ref?.version===String(p.revision)+':'+hash(JSON.stringify(p));
}
const w123Policy=p=>p?.r2_w123_test_field;
const w123Active=p=>p.phase==='FIELD'&&w123Policy(p)?.status==='ACTIVE';
export function w123ReferenceEnabled(p,a,subject){
 return w123Active(p)&&a?.field_id===w123Field&&a.actor_id==='fdw_'+subject&&a.mapping_version==='fdw-local-mapping-v1'&&Object.entries(scope).every(([k,v])=>a[k]===v);
}
export function managerRoute(method,path,r2=false){
 if(typeof path!=='string'||path.includes('?')||path.includes('%')||path.includes('\\'))return false;
 if(r2===true){
  const w=base+'/'+w123Field,ws='/api/v1/fields/'+w123Field+'/soil-documents';
  if(path===base+'/'+deereField)return method==='PUT';
  if(path===base+'/'+deereField+'/geometry')return method==='GET';
  if(path===f+'/work-records')return method==='GET'||method==='POST';
  if(path===f+'/asset-archive'||path===f+'/shared-resources')return method==='GET'||method==='POST';
  if(path===f+'/resources')return method==='GET';
  if(new RegExp('^'+f+'/seasons/'+id+'/production-inputs$').test(path))return method==='GET'||method==='POST';
  if(new RegExp('^'+f+'/historical-production/'+id+'/close$').test(path))return method==='POST';
  if(new RegExp('^'+f+'/historical-production/'+id+'/operating-summary$').test(path))return method==='GET';
  if(new RegExp('^'+f+'/historical-production/'+id+'$').test(path))return method==='GET'||method==='POST';
  if(path===w)return method==='PUT';
  if(path===w+'/geometry'||path===w+'/recorded-context'||path===w+'/crop-reviews')return method==='GET';
  if(path===ws)return method==='GET'||method==='POST';
  if(new RegExp('^'+ws+'/'+id+'/confirm$').test(path))return method==='POST';
  if(path===w+'/programs'||new RegExp('^'+w+'/programs/'+id+'/(?:soil-work|production-measures)(?:/'+id+'/feedback)?$').test(path))return method==='GET'||method==='POST';
  if(new RegExp('^'+w+'/programs/'+id+'$').test(path))return method==='GET'||method==='PUT';
  if(new RegExp('^'+w+'/programs/'+id+'/water-reference$').test(path))return method==='POST';
  if(new RegExp('^'+w+'/programs/'+id+'/versions/'+id+'(?:/decision-bases)?$').test(path))return method==='GET';
  if(path===w+'/decision-bases')return method==='POST';
  if(new RegExp('^'+w+'/decision-bases/'+id+'$').test(path))return method==='GET';
  if(path===f+'/recorded-context'||path===f+'/weather-context')return method==='GET';
  if([f,w].some(x=>new RegExp('^'+x+'/programs/'+id+'/production-measures/'+id+'/review$').test(path)))return method==='GET'||method==='POST';
  if(path===f+'/programs')return method==='GET'||method==='POST';
  if(new RegExp('^'+f+'/programs/'+id+'/water-reference$').test(path))return method==='POST';
  if(new RegExp('^'+f+'/programs/'+id+'$').test(path))return method==='GET'||method==='PUT';
  if(new RegExp('^'+f+'/programs/'+id+'/operating-records$').test(path))return method==='GET'||method==='POST';
  if(new RegExp('^'+f+'/programs/'+id+'/operating-allocations$').test(path))return method==='POST';
  if(new RegExp('^'+f+'/programs/'+id+'/(?:soil-work|production-measures)$').test(path))return method==='GET'||method==='POST';
  if(new RegExp('^'+f+'/programs/'+id+'/(?:soil-work|production-measures)/'+id+'/feedback$').test(path))return method==='GET'||method==='POST';
  if(new RegExp('^'+f+'/programs/'+id+'/versions/'+id+'$').test(path))return method==='GET';
  if(new RegExp('^'+f+'/programs/'+id+'/versions/'+id+'/decision-bases$').test(path))return method==='GET';
  if(path===f+'/decision-bases')return method==='POST';
  if(new RegExp('^'+f+'/decision-bases/'+id+'$').test(path))return method==='GET';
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
export function createBodyAllowed(body,r2=false,policy=null){
 const target=r2===true&&deereActive(policy)&&deerePolicy(policy).create_status==='ACTIVE'?deereField:r2===true&&policy&&w123Active(policy)&&w123Policy(policy).create_status==='ACTIVE'?w123Field:field;
 return !!body&&typeof body==='object'&&!Array.isArray(body)&&(body.field_id===target||r2===true&&target===field&&policy?.phase==='CREATE'&&policy.create_status==='ACTIVE'&&!Object.hasOwn(body,'field_id'))&&Object.keys(body).every(k=>['field_id','name','area_ha'].includes(k))&&(target!==w123Field||body.area_ha==null&&body.name==='TEST_ONLY 100 ha corn scenario')&&(target!==deereField||body.area_ha==null&&body.name===deereName);
}
const same=(a,b)=>!!a&&a.issuer===b.issuer&&a.id===b.id&&a.version===b.version;
export function validatePolicy(p,subject,r2=false){
 if(!p||p.schema!=='geox.local-owner-land-grants.e2e01.v1'||p.decision!=='AUTHORIZE_BOUNDED_MANAGER_INTEGRATION'||p.subject!==subject||
 !['REVOKED','ACTIVE'].includes(p.create_status)||!Number.isSafeInteger(p.revision)||p.revision<1||
 !Array.isArray(p.field_grants)||new Set(p.field_grants).size!==p.field_grants.length||!p.field_grants.every(a=>fieldActions.includes(a)||(r2===true&&(r2FieldActions.includes(a)||passiveWorkActions.includes(a))))||
 !['PREWRITE','CREATE','FIELD'].includes(p.phase)||p.phase==='PREWRITE'&&p.field_grants.length||
 p.phase==='CREATE'&&(p.create_status!=='ACTIVE'||p.field_grants.length)||p.phase==='FIELD'&&p.create_status!=='REVOKED')throw Error('E2E01_OWNER_POLICY_INVALID');
 const h=historyPolicy(p);
 if(h!==undefined&&(r2!==true||p.phase!=='FIELD'||!h||typeof h!=='object'||Array.isArray(h)||Object.keys(h).length!==5||h.field_id!==field||typeof h.season_id!=='string'||!new RegExp('^'+id+'$').test(h.season_id)||!['ACTIVE','REVOKED'].includes(h.status)||typeof h.expires_at!=='string'||!Number.isFinite(Date.parse(h.expires_at))||!Array.isArray(h.actions)||new Set(h.actions).size!==h.actions.length||!h.actions.every(x=>historyActions.includes(x))||(h.actions.includes('WRITE_HISTORICAL_PRODUCTION')||h.actions.includes('CLOSE_PRODUCTION_SEASON'))&&!h.actions.includes('READ_HISTORICAL_PRODUCTION')||h.status==='REVOKED'&&h.actions.length))throw Error('E2E01_HISTORICAL_PRODUCTION_POLICY_INVALID');
 const w=w123Policy(p);
 if(w!==undefined&&(r2!==true||p.phase!=='FIELD'||p.create_status!=='REVOKED'||!w||typeof w!=='object'||Array.isArray(w)||Object.keys(w).length!==4||w.field_id!==w123Field||!['ACTIVE','REVOKED'].includes(w.status)||!['ACTIVE','REVOKED'].includes(w.create_status)||!Array.isArray(w.field_grants)||new Set(w.field_grants).size!==w.field_grants.length||!w.field_grants.every(x=>w123Actions.includes(x))||w.status==='REVOKED'&&(w.create_status!=='REVOKED'||w.field_grants.length)))throw Error('E2E01_W123_TEST_POLICY_INVALID');
 const d=deerePolicy(p);
 if(d!==undefined&&(r2!==true||p.phase!=='FIELD'||p.create_status!=='REVOKED'||!exactKeys(d,['field_id','status','create_status','field_grants','receipt_sha256','geometry_sha256'])||d.field_id!==deereField||!['ACTIVE','REVOKED'].includes(d.status)||!['ACTIVE','REVOKED'].includes(d.create_status)||d.receipt_sha256!==deereReceipt||typeof d.geometry_sha256!=='string'||! /^[a-f0-9]{64}$/.test(d.geometry_sha256)||!Array.isArray(d.field_grants)||new Set(d.field_grants).size!==d.field_grants.length||!d.field_grants.every(x=>deereActions.includes(x))||d.status==='REVOKED'&&(d.create_status!=='REVOKED'||d.field_grants.length)||d.create_status==='ACTIVE'&&w123Active(p)&&w123Policy(p).create_status==='ACTIVE'))throw Error('E2E01_DEERE_TEST_POLICY_INVALID');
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
 const current=(d,assertion)=>{const next=load(assertion);return next&&next.common.source_ref.version===d.common.source_ref.version?next:null;};
 return {
  async resolveLandGrant({assertion,field_id,action}){
   const d=load(assertion);if(!d)return null;
   if(action==='CREATE_FIELD'){
    if(field_id!==null)return null;
    if(['PREWRITE','CREATE'].includes(d.p.phase)&&d.p.create_status==='ACTIVE'){
     const g=grant(d,action,null);return r2===true&&d.p.phase==='CREATE'?{...g,create_target_field_id:field}:g;
    }
    return r2===true&&((w123Active(d.p)&&w123Policy(d.p).create_status==='ACTIVE')||(deereActive(d.p)&&deerePolicy(d.p).create_status==='ACTIVE'))?grant(d,action,null):null;
   }
   if(passiveWorkActions.includes(action)){
    if(r2!==true||field_id!==field||d.p.phase!=='FIELD'||!d.p.field_grants.includes(action)||!await fieldExists(field))return null;
    const next=load(assertion);return next&&next.common.source_ref.version===d.common.source_ref.version&&next.p.phase==='FIELD'&&next.p.field_grants.includes(action)?grant(next,action,field):null;
   }
   if(field_id===deereField&&r2===true&&deereActive(d.p)){
    if(!deerePolicy(d.p).field_grants.includes(action)||!await fieldExists(deereField))return null;
    const next=load(assertion);return next&&next.common.source_ref.version===d.common.source_ref.version&&deereActive(next.p)?grant(next,action,deereField):null;
   }
   if(field_id===w123Field&&r2===true&&w123Active(d.p)){
    if(!w123Policy(d.p).field_grants.includes(action)||!await fieldExists(w123Field))return null;
    const next=current(d,assertion);return next&&w123Active(next.p)&&w123Policy(next.p).field_grants.includes(action)?grant(next,action,w123Field):null;
   }
   if(historyActions.includes(action)){
    if(field_id!==field||!historyActive(d.p,clock())||!historyPolicy(d.p).actions.includes(action)||!await fieldExists(field))return null;
    const next=load(assertion);if(!next||next.common.source_ref.version!==d.common.source_ref.version||!historyActive(next.p,clock()))return null;
    const g=grant(next,action,field);return {...g,valid_until:new Date(Math.min(Date.parse(g.valid_until),Date.parse(historyPolicy(next.p).expires_at))).toISOString()};
   }
   if(field_id!==field||d.p.phase!=='FIELD'||!d.p.field_grants.includes(action)||!await fieldExists(field))return null;
   const next=current(d,assertion);return next&&next.p.phase==='FIELD'&&next.p.field_grants.includes(action)?grant(next,action,field):null;
  },
  async resolveLandInventory({assertion}){
   const d=load(assertion);if(!d)return null;
   const fields=[];
   if(d.p.phase==='FIELD'&&d.p.field_grants.includes('READ_FIELD_GEOMETRY')&&await fieldExists(field))fields.push(field);
   if(r2===true&&w123Active(d.p)&&w123Policy(d.p).field_grants.includes('READ_FIELD_GEOMETRY')&&await fieldExists(w123Field))fields.push(w123Field);
   if(r2===true&&deereActive(d.p)&&deerePolicy(d.p).field_grants.includes('READ_FIELD_GEOMETRY')&&await fieldExists(deereField))fields.push(deereField);
   // A single revision must cover the entire inventory, including empty results.
   const next=current(d,assertion);if(!next)return null;
   return {...next.common,purpose:'LIST_MANAGED_FIELDS',grants:fields.map(fid=>grant(next,'READ_FIELD_GEOMETRY',fid))};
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

// Owner-opened independent customer, explicitly local TEST_ONLY. The existing
// IdP owns account creation; no caller-supplied subject, tenant or field id.
const customerUuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const customerWorkspaceActions=Object.freeze(['READ_FIELD_GEOMETRY','UPDATE_FIELD','READ_SOIL_DOCUMENT','UPLOAD_SOIL_DOCUMENT','CONFIRM_SOIL_DOCUMENT','READ_CROP_REVIEW','REQUEST_CROP_REVIEW',...r2FieldActions,...passiveWorkActions]);
// Backward-compatible representation of the same independent source approvals.
// A list grants nothing by itself: each existing approval is checked separately.
const publicEnvironmentSources=p=>Array.isArray(p?.r2_public_environment_source)?p.r2_public_environment_source:p?.r2_public_environment_source==null?[]:[p.r2_public_environment_source];
const customerFieldPattern=/^field_customer_[a-f0-9]{32}$/;
const farmReadActions=new Set(['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','READ_DECISION_BASIS']);
const testFarmScienceActions=new Set(['READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS','CAPTURE_DECISION_BASIS','UPDATE_FIELD']);
const customerRef=v=>typeof v==='string'&&new RegExp('^'+id+'$').test(v);
function validateCustomerFarmScope(section,anchor,second,policy){
 const row=section?.second_access;
 if(!exactKeys(section,['farm_id','revision','status','approval_ref','valid_until','field_ids','second_access'])||
    !customerRef(section.farm_id)||!customerRef(section.approval_ref)||section.approval_ref===policy.approval_ref||
    !Number.isSafeInteger(section.revision)||section.revision<1||!['ACTIVE','REVOKED'].includes(section.status)||
    !cookExpiry(section.valid_until)||Date.parse(section.valid_until)>Date.parse(policy.expires_at)||
    !Array.isArray(section.field_ids)||section.field_ids.length!==2||section.field_ids[0]!==anchor||section.field_ids[1]!==second||
    !exactKeys(row,['status','actions','approval_ref','valid_until'])||!['ACTIVE','REVOKED'].includes(row.status)||
    !customerRef(row.approval_ref)||[policy.approval_ref,section.approval_ref].includes(row.approval_ref)||
    !cookExpiry(row.valid_until)||Date.parse(row.valid_until)>Date.parse(section.valid_until)||
    !Array.isArray(row.actions)||new Set(row.actions).size!==row.actions.length||
    !row.actions.every(x=>farmReadActions.has(x)||!!policy.r2_independent_farm_setup&&testFarmScienceActions.has(x))||row.actions.includes('READ_FIELD_PROGRAM')&&!row.actions.includes('READ_FIELD_GEOMETRY')||
    row.status==='REVOKED'&&row.actions.length)throw Error('CUSTOMER_FARM_SCOPE_INVALID');
}
// Additional routes are strictly reads, never a second-field write or
// external scientific/stock provider permission.
export function customerWorkspaceSecondaryReadRoute(method,path,fid){
 if(method!=='GET'||typeof path!=='string'||typeof fid!=='string'||!customerFieldPattern.test(fid)||/[\x00-\x20#%\\]/.test(path))return false;
 const m=base+'/'+fid;
 return path===m+'/geometry'||path===m+'/weather-context'||path===m+'/recorded-context'||path===m+'/programs'||
   new RegExp('^'+m+'/programs/'+id+'$').test(path)||customerProductionPlanRead(method,path,fid);
}
// Supplemental entries are read-only and cannot use the fixed farm anchor's
// inventory, source-use, historical or administrative routes.
export function customerAdditionalFieldReadRoute(method,path,fid){
 // READ_FIELD_PROGRAM covers this field's own saved operating facts. Keep
 // operating writes, historical sources and other resource anchors excluded.
 return method==='GET'&&testFarmOperatingRoute(method,path,fid)||
  customerWorkspaceSecondaryReadRoute(method,path,fid)&&!/[?&](?:resource_anchor_field_id|history_season_id)=/.test(path);
}
// Same existing history/close permission, pinned to one authorized field
// and season. Structural admission alone never confers customer access.
const additionalHistoryRoute=(method,path,fid)=>{
 if(typeof path!=='string'||!customerFieldPattern.test(fid))return null;
 const m=new RegExp('^'+base+'/'+fid+'/historical-production/('+id+')(?:/(operating-summary|close))?$').exec(path);
 if(m&&((method==='GET'&&m[2]!=='close')||(method==='POST'&&m[2]!=='operating-summary')))return {season:m[1],action:method==='GET'?'READ_HISTORICAL_PRODUCTION':m[2]==='close'?'CLOSE_PRODUCTION_SEASON':'WRITE_HISTORICAL_PRODUCTION'};
 if(customerProductionPlanRead(method,path,fid)&&!/[?&]resource_anchor_field_id=/.test(path)){
  const history=new URLSearchParams(path.split('?')[1]).get('history_season_id');
  if(history)return {season:history,action:'READ_HISTORICAL_PRODUCTION'};
 }
 return null;
};
const additionalHistoryCurrent=(p,row,now)=>{
 const h=row?.history_access;
 return p.status==='ACTIVE'&&row?.status==='ACTIVE'&&h?.status==='ACTIVE'&&Number.isFinite(now)&&now<Math.min(Date.parse(p.expires_at),Date.parse(row.valid_until),Date.parse(h.expires_at))&&['READ_FIELD_PROGRAM','READ_FIELD_GEOMETRY'].every(x=>p.field_grants.includes(x))?h:null;
};
const additionalSoilActions=['READ_SOIL_DOCUMENT','UPLOAD_SOIL_DOCUMENT','CONFIRM_SOIL_DOCUMENT'];
const additionalSoilRoute=(method,path,fid)=>{
 if(typeof path!=='string'||!customerFieldPattern.test(fid))return false;
 const stem='/api/v1/fields/'+fid+'/soil-documents';
 return path===stem&&['GET','POST'].includes(method)||method==='POST'&&new RegExp('^'+stem+'/'+id+'/confirm$').test(path)||
  method==='GET'&&new RegExp('^'+stem+'/'+id+'/[1-9]\\d{0,8}/original$').test(path);
};
const additionalSoilCurrent=(p,row,now)=>row?.soil_access?.status==='ACTIVE'&&Number.isFinite(now)&&now<Date.parse(row.soil_access.valid_until)&&additionalSoilActions.every(action=>p.field_grants.includes(action));
const additionalOperatingWriteRoute=(method,path,fid)=>method==='POST'&&testFarmOperatingRoute(method,path,fid);
const additionalOperatingWriteCurrent=(p,row,now)=>row?.operating_write?.status==='ACTIVE'&&Number.isFinite(now)&&now<Date.parse(row.operating_write.valid_until)&&additionalPlanWriteCurrent(p,row,now);
export function customerAdditionalOperatingWriteCurrent(p,profile,a,clock=Date.now){
 const now=clock(),fresh=customerWorkspaceProfile(p,profile.subject),fid=a?.field_id;
 if(a?.action!=='WRITE_FIELD_PROGRAM'||a.actor_id!=='fdw_'+profile.subject||
    !Object.entries(profile.scope).every(([k,v])=>a[k]===v)||!profile.additional_operating_write_ids?.includes(fid)||
    !Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||a.grant_source_ref?.version!==String(p.revision)+':'+hash(JSON.stringify(p)))return false;
 const row=liveAdditionalFieldRows(p,fresh,now).find(x=>x.field_id===fid);
 return additionalOperatingWriteCurrent(p,row,now)&&a.grant_source_ref?.id===row.plan_write.approval_ref;
}
const additionalScienceActions=['READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS'];
const extraProductionMeasureRoute=(method,path,fid)=>customerFieldPattern.test(fid)&&['GET','POST'].includes(method)&&new RegExp('^'+base+'/'+fid+'/programs/'+id+'/production-measures(?:/'+id+'/(?:review|feedback))?$').test(path);
const additionalMeasureWriteCurrent=(p,row,now)=>row?.measure_write?.status==='ACTIVE'&&Number.isFinite(now)&&now<Date.parse(row.measure_write.valid_until)&&additionalPlanWriteCurrent(p,row,now)&&additionalScienceCurrent(p,row,now);
export function customerAdditionalMeasureWriteCurrent(p,profile,a,clock=Date.now){
 const now=clock(),fresh=customerWorkspaceProfile(p,profile.subject),fid=a?.field_id;
 if(a?.action!=='WRITE_FIELD_PROGRAM'||a.actor_id!=='fdw_'+profile.subject||
    !Object.entries(profile.scope).every(([k,v])=>a[k]===v)||!profile.additional_measure_write_ids?.includes(fid)||
    !Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||a.grant_source_ref?.version!==String(p.revision)+':'+hash(JSON.stringify(p)))return false;
 const row=liveAdditionalFieldRows(p,fresh,now).find(x=>x.field_id===fid);
 return additionalMeasureWriteCurrent(p,row,now)&&a.grant_source_ref?.id===row.plan_write.approval_ref;
}
const additionalScienceRoute=(method,path,fid)=>method==='GET'&&extraProductionMeasureRoute(method,path,fid)||testFarmScienceWorkRoute(method,path,fid)||method==='GET'&&customerFieldPattern.test(fid)&&new RegExp('^'+base+'/'+fid+'/decision-bases/'+id+'$').test(path);
const additionalScienceCurrent=(p,row,now)=>row?.science_access?.status==='ACTIVE'&&Number.isFinite(now)&&now<Date.parse(row.science_access.valid_until)&&
 additionalScienceActions.every(action=>p.field_grants.includes(action));
// Declaration access only: exact field, existing scoped resource actions, no
// warehouse custody grant, actual allocation or third-party authority.
const additionalResourceActions=['READ_SHARED_RESOURCES','WRITE_SHARED_RESOURCES'];
const additionalResourceRoute=(method,path,fid)=>customerFieldPattern.test(fid)&&['GET','POST'].includes(method)&&path===base+'/'+fid+'/shared-resources';
const additionalResourceCurrent=(p,row,now)=>row?.resource_access?.status==='ACTIVE'&&Number.isFinite(now)&&now<Date.parse(row.resource_access.valid_until)&&additionalResourceActions.every(action=>p.field_grants.includes(action));
const additionalWorkRoute=(method,path,fid)=>customerFieldPattern.test(fid)&&['GET','POST'].includes(method)&&path===base+'/'+fid+'/work-records';
const additionalWorkCurrent=(p,row,now)=>row?.work_access?.status==='ACTIVE'&&Number.isFinite(now)&&now<Date.parse(row.work_access.valid_until)&&
 ['READ_FIELD_WORK_RECORD','WRITE_FIELD_WORK_RECORD'].every(action=>p.field_grants.includes(action));
const additionalSeedConfirmationRoute=(method,path,fid)=>customerFieldPattern.test(fid)&&['GET','POST'].includes(method)&&
 new RegExp('^'+base+'/'+fid+'/programs/'+id+'/sowing-demand$').test(path);
export function customerAdditionalFieldPlanWriteRoute(method,path,fid){
 if(typeof path!=='string'||!customerFieldPattern.test(fid))return false;
 const stem=base+'/'+fid+'/programs';
 return method==='POST'&&path===stem||method==='PUT'&&new RegExp('^'+stem+'/'+id+'$').test(path);
}
export function customerAdditionalFieldBoundaryWriteRoute(method,path,fid){
 return method==='PUT'&&customerFieldPattern.test(fid)&&path===base+'/'+fid;
}
const additionalBoundaryWriteCurrent=(p,row,now)=>p.field_grants.includes('UPDATE_FIELD')&&
 row?.boundary_write?.status==='ACTIVE'&&now<Date.parse(row.boundary_write.valid_until);
export function customerAdditionalBoundaryGrantCurrent(p,profile,a,clock=Date.now){
 const now=clock(),fresh=customerWorkspaceProfile(p,profile.subject),fid=a?.field_id;
 if(a?.action!=='UPDATE_FIELD'||a.actor_id!=='fdw_'+profile.subject||
    !Object.entries(profile.scope).every(([k,v])=>a[k]===v)||
    !profile.additional_boundary_write_ids?.includes(fid)||!Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||
    a.grant_source_ref?.version!==String(p.revision)+':'+hash(JSON.stringify(p)))return false;
 const row=liveAdditionalFieldRows(p,fresh,now).find(x=>x.field_id===fid);
 return additionalBoundaryWriteCurrent(p,row,now)&&a.grant_source_ref?.id===row.boundary_write.approval_ref;
}
const additionalPlanWriteCurrent=(p,row,now)=>p.field_grants.includes('WRITE_FIELD_PROGRAM')&&
 row?.plan_write?.status==='ACTIVE'&&now<Date.parse(row.plan_write.valid_until);
const additionalNextSeasonCurrent=(p,row,now)=>additionalPlanWriteCurrent(p,row,now)&&p.field_grants.includes('CREATE_PLANNED_SEASON')&&
 row?.next_season_write?.status==='ACTIVE'&&now<Date.parse(row.next_season_write.valid_until)&&
 additionalHistoryCurrent(p,row,now)?.season_id===row.next_season_write.prior_season_id&&additionalHistoryCurrent(p,row,now)?.actions.includes('READ_HISTORICAL_PRODUCTION');
export function customerAdditionalNextSeasonGrantCurrent(p,profile,a,clock=Date.now){
 const now=clock(),fresh=customerWorkspaceProfile(p,profile.subject),fid=a?.field_id;
 if(a?.action!=='CREATE_PLANNED_SEASON'||a.actor_id!=='fdw_'+profile.subject||
    !Object.entries(profile.scope).every(([k,v])=>a[k]===v)||!profile.additional_field_ids?.includes(fid)||!Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||
    a.grant_source_ref?.version!==String(p.revision)+':'+hash(JSON.stringify(p)))return null;
 const row=liveAdditionalFieldRows(p,fresh,now).find(x=>x.field_id===fid);
 return additionalNextSeasonCurrent(p,row,now)&&a.grant_source_ref?.id===row.next_season_write.approval_ref?row.next_season_write.prior_season_id:null;
}
const additionalFirstSeasonCurrent=(p,row,now)=>additionalPlanWriteCurrent(p,row,now)&&
 p.field_grants.includes('CREATE_PLANNED_SEASON')&&row?.first_season_write?.status==='ACTIVE'&&now<Date.parse(row.first_season_write.valid_until);
// The existing active-season opt-in and field program/season grants remain
// prerequisites. A setup name, READ-only field, or ordinary plan draft grant
// alone does not create permission to register a season.
export function customerActiveSeasonIntakeCurrent(p,profile,a,clock=Date.now){
 const now=clock(),fresh=customerWorkspaceProfile(p,profile.subject),fid=a?.field_id;
 if(!a||!['READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM'].includes(a.action)||a.actor_id!=='fdw_'+profile.subject||
    !Object.entries(fresh.scope).every(([k,v])=>a[k]===v)||!Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||
    p.status!=='ACTIVE'||Date.parse(p.expires_at)<=now||!['WRITE_FIELD_PROGRAM','CREATE_PLANNED_SEASON'].every(x=>p.field_grants.includes(x)))return false;
 const f=p.r2_farm_scope,g=p.r2_independent_farm_setup;
 if(fid===fresh.field_id&&fid===profile.field_id)
  return !g||g.status==='ACTIVE'&&f?.status==='ACTIVE'&&now<Math.min(Date.parse(g.valid_until),Date.parse(f.valid_until));
 if(fid===fresh.second_field_id&&fid===profile.second_field_id)
  return g?.status==='ACTIVE'&&f?.status==='ACTIVE'&&f.second_access?.status==='ACTIVE'&&f.second_access.actions.includes('READ_FIELD_PROGRAM')&&
    now<Math.min(Date.parse(g.valid_until),Date.parse(f.valid_until),Date.parse(f.second_access.valid_until));
 if(!profile.additional_first_season_ids?.includes(fid))return false;
 return additionalFirstSeasonCurrent(p,liveAdditionalFieldRows(p,fresh,now).find(x=>x.field_id===fid),now);
}
export function customerAdditionalFirstSeasonGrantCurrent(p,profile,a,clock=Date.now){
 const now=clock(),fresh=customerWorkspaceProfile(p,profile.subject),fid=a?.field_id;
 if(a?.action!=='CREATE_PLANNED_SEASON'||a.actor_id!=='fdw_'+profile.subject||
    !Object.entries(profile.scope).every(([k,v])=>a[k]===v)||
    !profile.additional_first_season_ids?.includes(fid)||!Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||
    a.grant_source_ref?.version!==String(p.revision)+':'+hash(JSON.stringify(p)))return false;
 const row=liveAdditionalFieldRows(p,fresh,now).find(x=>x.field_id===fid);
 return additionalFirstSeasonCurrent(p,row,now)&&a.grant_source_ref?.id===row.first_season_write.approval_ref;
}
const additionalSeedConfirmationCurrent=(p,row,now)=>additionalPlanWriteCurrent(p,row,now)&&p.r2_independent_farm_setup?.actions.includes('READ_SHARED_SEED_STOCK')&&
 row?.stock_participation?.status==='ACTIVE'&&row.stock_participation.confirm_use===true&&Date.parse(row.stock_participation.valid_until)>now;
export function customerAdditionalSeedConfirmation(p,profile,a,batch,clock=Date.now){
 const now=clock(),fresh=customerWorkspaceProfile(p,profile.subject);
 if(!['READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM'].includes(a?.action)||a.actor_id!=='fdw_'+profile.subject||
    !Object.entries(profile.scope).every(([k,v])=>a[k]===v)||!profile.additional_plan_write_ids?.includes(a.field_id)||
    !Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||a.grant_source_ref?.version!==String(p.revision)+':'+hash(JSON.stringify(p)))return null;
 const row=liveAdditionalFieldRows(p,fresh,now).find(r=>r.field_id===a.field_id);
 if(!additionalSeedConfirmationCurrent(p,row,now)||row.stock_participation.warehouse_id!==batch.warehouse_id||row.stock_participation.lot_id!==batch.lot_id)return null;
 return {source_ref:{issuer:'urn:geox:local-owner:customer-workspace',id:row.stock_participation.approval_ref,version:a.grant_source_ref.version},
  valid_until_ms:Math.min(a.valid_until_ms,Date.parse(row.stock_participation.valid_until),Date.parse(row.plan_write.valid_until))};
}
function liveAdditionalFieldRows(p,profile,now){
 const fs=p.r2_farm_scope,g=p.r2_independent_farm_setup;
 if(!Number.isFinite(now)||p.status!=='ACTIVE'||fs?.status!=='ACTIVE'||g?.status!=='ACTIVE'||
    now>=Math.min(Date.parse(p.expires_at),Date.parse(fs.valid_until),Date.parse(g.valid_until))||
    !['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'].every(x=>p.field_grants.includes(x)))return [];
 return (p.r2_additional_field_reads??[]).filter(x=>x.status==='ACTIVE'&&now<Date.parse(x.valid_until)&&profile.additional_field_ids?.includes(x.field_id));
}
// A field's directory entry or plan permission is not permission to use a batch.
export function customerAdditionalSeedParticipants(p,profile,a,key,clock=Date.now,purpose='ALLOCATION'){
 const now=clock(),fresh=customerWorkspaceProfile(p,profile.subject),setup=p.r2_independent_farm_setup;
 if(a?.action!=='READ_FIELD_GEOMETRY'||a.field_id!==profile.field_id||a.actor_id!=='fdw_'+profile.subject||
    !Object.entries(profile.scope).every(([k,v])=>a[k]===v)||
    !Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||
    a.grant_source_ref?.version!==String(p.revision)+':'+hash(JSON.stringify(p))||
    !setup?.actions.includes('READ_SHARED_SEED_STOCK')||!['ALLOCATION','PLAN_GAP'].includes(purpose)||purpose==='ALLOCATION'&&!setup.actions.includes('MOVE_SHARED_SEED_STOCK'))return [];
 return liveAdditionalFieldRows(p,fresh,now).filter(r=>profile.additional_seed_participant_ids?.includes(r.field_id)&&
   r.stock_participation?.status==='ACTIVE'&&Date.parse(r.stock_participation.valid_until)>now&&
   r.stock_participation.warehouse_id===key.warehouse_id&&r.stock_participation.lot_id===key.lot_id).map(r=>({
     field_id:r.field_id,warehouse_id:key.warehouse_id,lot_id:key.lot_id,allocation_admitted:r.stock_participation.allocate_use===true,
     source_ref:{issuer:'urn:geox:local-owner:customer-workspace',id:r.stock_participation.approval_ref,version:a.grant_source_ref.version},
     valid_until_ms:Math.min(a.valid_until_ms,Date.parse(r.valid_until),Date.parse(r.stock_participation.valid_until),Date.parse(setup.valid_until))
   }));
}
// A keeper's posting permission and a third field's allocation permission do not
// authorize an issuer. Bind an independently verified voucher to the exact scope.
export function customerAdditionalSeedConsumption(p,profile,a,voucher,clock=Date.now){
 const now=clock(),fresh=customerWorkspaceProfile(p,profile.subject),setup=p.r2_independent_farm_setup;
 if(a?.action!=='READ_FIELD_GEOMETRY'||a.field_id!==profile.field_id||a.actor_id!=='fdw_'+profile.subject||
    !Object.entries(profile.scope).every(([k,v])=>a[k]===v&&voucher[k]===v)||
    !Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||
    a.grant_source_ref?.version!==String(p.revision)+':'+hash(JSON.stringify(p))||
    !setup?.actions.includes('POST_SHARED_SEED_CONSUMPTION')||
    !profile.additional_seed_participant_ids?.includes(voucher.field_id))return null;
 const row=liveAdditionalFieldRows(p,fresh,now).find(r=>r.field_id===voucher.field_id),grant=row?.stock_participation;
 if(!grant||grant.status!=='ACTIVE'||Date.parse(grant.valid_until)<=now||
    grant.warehouse_id!==voucher.warehouse_id||grant.lot_id!==voucher.lot_id||
    !grant.consumption_issuer||grant.consumption_issuer!==voucher.source_ref?.issuer)return null;
 return {source_ref:{issuer:'urn:geox:local-owner:customer-workspace',id:grant.approval_ref,version:a.grant_source_ref.version},
  valid_until_ms:Math.min(a.valid_until_ms,Date.parse(grant.valid_until),Date.parse(row.valid_until),Date.parse(setup.valid_until))};
}
const additionalRegistrationCurrent=(p,row,now)=>p.create_status==='ACTIVE'&&
 row?.registration?.status==='ACTIVE'&&now<Date.parse(row.registration.valid_until);
export function customerAdditionalRegistrationGrantCurrent(p,profile,a,clock=Date.now){
 const now=clock(),fresh=customerWorkspaceProfile(p,profile.subject);
 const fid=a?.create_target_field_id;
 if(a?.action!=='CREATE_FIELD'||a.field_id!==null||a.actor_id!=='fdw_'+profile.subject||
    !Object.entries(profile.scope).every(([k,v])=>a[k]===v)||
    !profile.additional_registration_ids?.includes(fid)||!Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||
    a.grant_source_ref?.version!==String(p.revision)+':'+hash(JSON.stringify(p)))return false;
 const r=liveAdditionalFieldRows(p,fresh,now).find(row=>row.field_id===fid);
 return additionalRegistrationCurrent(p,r,now)&&a.grant_source_ref?.id===r.registration.approval_ref;
}
function customerFarmSetupRoute(method,path,primary){
 const target=base+'/'+primary+'/farm-setup';
 return method==='GET'&&path===target||method==='POST'&&(path===target+'/directory'||path===target+'/stock'||path===target+'/allocation'||path===target+'/stock-consumption');
}
function customerFarmSowingRoute(method,path,primary){
 if(typeof path!=='string'||!customerFieldPattern.test(primary))return false;
 const p=base+'/'+primary+'/programs/'+id+'/farm-sowing';
 return (method==='GET'||method==='POST')&&new RegExp('^'+p+'$').test(path)||
   method==='POST'&&new RegExp('^'+p+'/preview$').test(path)||method==='GET'&&new RegExp('^'+p+'/preview/'+id+'$').test(path);
}
function testFarmScienceWorkRoute(method,path,fid){
 if(typeof path!=='string'||!customerFieldPattern.test(fid))return false;
 const stem=base+'/'+fid;
 return method==='GET'&&new RegExp('^'+stem+'/programs/'+id+'/versions/'+id+'/decision-bases$').test(path)||
   method==='GET'&&new RegExp('^'+stem+'/decision-bases/'+id+'$').test(path)||
   method==='POST'&&path===stem+'/decision-bases'||
   (method==='GET'||method==='POST')&&new RegExp('^'+stem+'/seasons/'+id+'/production-inputs$').test(path);
}
function testFarmOperatingRoute(method,path,fid){return customerFieldPattern.test(fid)&&(method==='POST'&&new RegExp('^'+base+'/'+fid+'/programs/'+id+'/operating-allocations$').test(path)||['GET','POST'].includes(method)&&new RegExp('^'+base+'/'+fid+'/programs/'+id+'/operating-records$').test(path));}
function testFarmBoundaryRoute(method,path,fid){
 return method==='PUT'&&customerFieldPattern.test(fid)&&path===base+'/'+fid;
}
function testFarmSowingInputRoute(method,path,fid){
 if(typeof path!=='string'||!customerFieldPattern.test(fid))return false;
 const stem=base+'/'+fid+'/programs/'+id+'/farm-sowing';
 return method==='GET'&&new RegExp('^'+stem+'$').test(path)||
  method==='POST'&&new RegExp('^'+stem+'/(?:initial|candidate)$').test(path);
}
export function customerWorkspaceStructuralRoute(method,path,primary,secondary=null,setup=false,additional=[],additionalPlanWrites=[],additionalBoundaryWrites=[],additionalWorkFields=[],additionalOperatingWrites=[],additionalScienceFields=[],additionalResourceFields=[],additionalMeasureWrites=[]){
 return customerWorkspaceRoute(method,path,primary)||additional.some(fid=>customerAdditionalFieldReadRoute(method,path,fid)||!!additionalHistoryRoute(method,path,fid)||additionalSoilRoute(method,path,fid))||additionalWorkFields.some(fid=>additional.includes(fid)&&additionalWorkRoute(method,path,fid))||additionalOperatingWrites.some(fid=>additional.includes(fid)&&additionalOperatingWriteRoute(method,path,fid))||additionalScienceFields.some(fid=>additional.includes(fid)&&additionalScienceRoute(method,path,fid))||additionalResourceFields.some(fid=>additional.includes(fid)&&additionalResourceRoute(method,path,fid))||additionalMeasureWrites.some(fid=>additional.includes(fid)&&method==='POST'&&extraProductionMeasureRoute(method,path,fid))||additionalPlanWrites.some(fid=>additional.includes(fid)&&(customerAdditionalFieldPlanWriteRoute(method,path,fid)||additionalSeedConfirmationRoute(method,path,fid)))||additionalBoundaryWrites.some(fid=>additional.includes(fid)&&customerAdditionalFieldBoundaryWriteRoute(method,path,fid))||secondary!==null&&secondary!==primary&&customerFieldPattern.test(secondary)&&
    (customerWorkspaceSecondaryReadRoute(method,path,secondary)||customerFarmSowingRoute(method,path,primary)||
      setup&&(customerFarmSetupRoute(method,path,primary)||testFarmSowingInputRoute(method,path,primary)||testFarmSowingInputRoute(method,path,secondary)||
       method==='POST'&&path===base+'/'+secondary+'/programs'||testFarmScienceWorkRoute(method,path,secondary)||testFarmOperatingRoute(method,path,secondary)||testFarmBoundaryRoute(method,path,secondary)));
}
export function customerWorkspaceLiveRoute(method,path,profile,readPolicy,clock=Date.now){
 if(customerMcftReadRoute(method,path,profile.field_id)){
  try{const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock();
   return fresh.field_id===profile.field_id&&p.status==='ACTIVE'&&now<Date.parse(p.expires_at)&&p.field_grants.includes('READ_FIELD_GEOMETRY');
  }catch{return false;}
 }
 const satelliteField=[profile.second_field_id,...(profile.additional_field_ids??[])].find(fid=>fid&&method==='GET'&&path===base+'/'+fid+'/recorded-context');
 if(satelliteField){
  try{const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock(),source=p.r2_additional_s2_incremental_displays?.find(x=>x.field_id===satelliteField);
   return customerWeatherLandCurrent(p,fresh,satelliteField,now)&&source?.status==='ACTIVE'&&now<Date.parse(source.valid_until);
  }catch{return false;}
 }
 const weatherField=[profile.second_field_id,...(profile.additional_field_ids??[])].find(fid=>fid&&method==='GET'&&path===base+'/'+fid+'/weather-context');
 if(weatherField){
  try{const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock(),source=customerWeatherSourceForField(p,weatherField);
   return customerWeatherLandCurrent(p,fresh,weatherField,now)&&source?.status==='ACTIVE'&&now<Date.parse(source.valid_until);
  }catch{return false;}
 }
 if(method==='POST'&&profile.additional_measure_write_ids?.some(fid=>extraProductionMeasureRoute(method,path,fid))){
  try{const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock();
   return liveAdditionalFieldRows(p,fresh,now).some(row=>profile.additional_measure_write_ids.includes(row.field_id)&&extraProductionMeasureRoute(method,path,row.field_id)&&additionalMeasureWriteCurrent(p,row,now));}
  catch{return false;}
 }
 if(profile.additional_resource_ids?.some(fid=>additionalResourceRoute(method,path,fid))){
  try{const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock();
   return liveAdditionalFieldRows(p,fresh,now).some(row=>profile.additional_resource_ids.includes(row.field_id)&&additionalResourceRoute(method,path,row.field_id)&&additionalResourceCurrent(p,row,now));}
  catch{return false;}
 }
 if(profile.additional_science_ids?.some(fid=>additionalScienceRoute(method,path,fid))){
  try{const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock();
   return liveAdditionalFieldRows(p,fresh,now).some(row=>profile.additional_science_ids.includes(row.field_id)&&additionalScienceRoute(method,path,row.field_id)&&additionalScienceCurrent(p,row,now));}
  catch{return false;}
 }
 if(profile.additional_operating_write_ids?.some(fid=>additionalOperatingWriteRoute(method,path,fid))){
  try{const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock();
   return liveAdditionalFieldRows(p,fresh,now).some(row=>profile.additional_operating_write_ids.includes(row.field_id)&&additionalOperatingWriteRoute(method,path,row.field_id)&&additionalOperatingWriteCurrent(p,row,now));}
  catch{return false;}
 }
 if(profile.additional_work_ids?.some(fid=>additionalWorkRoute(method,path,fid))){
  try{const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock();
   return liveAdditionalFieldRows(p,fresh,now).some(row=>profile.additional_work_ids.includes(row.field_id)&&additionalWorkRoute(method,path,row.field_id)&&additionalWorkCurrent(p,row,now));}
  catch{return false;}
 }
 if(profile.additional_plan_write_ids?.some(fid=>additionalSeedConfirmationRoute(method,path,fid))){
  try{const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock();
   return liveAdditionalFieldRows(p,fresh,now).some(x=>profile.additional_plan_write_ids.includes(x.field_id)&&
     additionalSeedConfirmationRoute(method,path,x.field_id)&&additionalSeedConfirmationCurrent(p,x,now));}
  catch{return false;}
 }
 if(profile.additional_boundary_write_ids?.some(fid=>customerAdditionalFieldBoundaryWriteRoute(method,path,fid))){
  try{const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock();
   return liveAdditionalFieldRows(p,fresh,now).some(x=>profile.additional_boundary_write_ids.includes(x.field_id)&&
     customerAdditionalFieldBoundaryWriteRoute(method,path,x.field_id)&&additionalBoundaryWriteCurrent(p,x,now));}
  catch{return false;}
 }
 if(profile.additional_plan_write_ids?.some(fid=>customerAdditionalFieldPlanWriteRoute(method,path,fid))){
  try{const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock();
   return liveAdditionalFieldRows(p,fresh,now).some(x=>profile.additional_plan_write_ids.includes(x.field_id)&&
     customerAdditionalFieldPlanWriteRoute(method,path,x.field_id)&&additionalPlanWriteCurrent(p,x,now));}
  catch{return false;}
 }
 if(profile.additional_field_ids?.some(fid=>additionalSoilRoute(method,path,fid))){
  try{const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock();
   return liveAdditionalFieldRows(p,fresh,now).some(row=>profile.additional_field_ids.includes(row.field_id)&&additionalSoilRoute(method,path,row.field_id)&&additionalSoilCurrent(p,row,now));}
  catch{return false;}
 }
 if(profile.additional_field_ids?.some(fid=>additionalHistoryRoute(method,path,fid))){
  try{const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock();
   return liveAdditionalFieldRows(p,fresh,now).some(row=>{
    const route=profile.additional_field_ids.includes(row.field_id)&&additionalHistoryRoute(method,path,row.field_id),h=additionalHistoryCurrent(p,row,now);
    return !!route&&!!h&&route.season===h.season_id&&h.actions.includes(route.action);
   });}catch{return false;}
 }
 if(profile.additional_field_ids?.some(fid=>customerAdditionalFieldReadRoute(method,path,fid))){
  try{const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject);
   return liveAdditionalFieldRows(p,fresh,clock()).some(x=>profile.additional_field_ids.includes(x.field_id)&&customerAdditionalFieldReadRoute(method,path,x.field_id));}
  catch{return false;}
 }
 const historyPath=new RegExp('^'+base+'/'+profile.field_id+'/historical-production/('+id+')(?:/(operating-summary|close))?$').exec(path);
 if(historyPath){
  try{const p=readPolicy();customerWorkspaceProfile(p,profile.subject);const h=customerHistoryCurrent(p,clock());
   return customerWorkspaceRoute(method,path,profile.field_id)&&!!h&&h.season_id===historyPath[1]&&h.actions.includes(method==='GET'?'READ_HISTORICAL_PRODUCTION':historyPath[2]==='close'?'CLOSE_PRODUCTION_SEASON':'WRITE_HISTORICAL_PRODUCTION');}
  catch{return false;}
 }
 if(testFarmOperatingRoute(method,path,profile.field_id)){
  try{const p=readPolicy(),f=customerWorkspaceProfile(p,profile.subject),g=p.r2_independent_farm_setup,s=p.r2_farm_scope;
   const at=clock(),permitted=f.field_id===profile.field_id&&p.status==='ACTIVE'&&Number.isFinite(at)&&at<Date.parse(p.expires_at)&&
    p.field_grants.includes(method==='GET'?'READ_FIELD_PROGRAM':'WRITE_FIELD_PROGRAM');
   // A standalone newly opened customer's original field does not need
   // the isolated dual-field farm setup to record its own operating costs.
   // Keep the existing setup-dependent path exact, including withdrawal.
   if(!profile.setup_enabled&&!f.setup_enabled&&!profile.second_field_id&&!f.second_field_id)return permitted;
   return permitted&&profile.setup_enabled&&f.setup_enabled&&g?.status==='ACTIVE'&&s?.status==='ACTIVE'&&
    at<Math.min(Date.parse(g.valid_until),Date.parse(s.valid_until));}catch{return false;}
 }
 if(customerWorkspaceRoute(method,path,profile.field_id))return true; // retain old semantics and server auth
 if(!profile.second_field_id)return false;
 if(profile.setup_enabled&&(testFarmScienceWorkRoute(method,path,profile.second_field_id)||testFarmOperatingRoute(method,path,profile.second_field_id)||testFarmBoundaryRoute(method,path,profile.second_field_id))){
  try{
   const p=readPolicy(),f=customerWorkspaceProfile(p,profile.subject),g=p.r2_independent_farm_setup,s=p.r2_farm_scope,row=s?.second_access;
   const action=testFarmOperatingRoute(method,path,profile.second_field_id)?(method==='GET'?'READ_FIELD_PROGRAM':'WRITE_FIELD_PROGRAM'):testFarmBoundaryRoute(method,path,profile.second_field_id)?'UPDATE_FIELD':path.endsWith('/production-inputs')?(method==='GET'?'READ_PRODUCTION_INPUTS':'WRITE_PRODUCTION_INPUTS'):
    (method==='GET'?'READ_DECISION_BASIS':'CAPTURE_DECISION_BASIS');
   return f.second_field_id===profile.second_field_id&&p.status==='ACTIVE'&&g?.status==='ACTIVE'&&s?.status==='ACTIVE'&&row?.status==='ACTIVE'&&
    row.actions.includes('READ_FIELD_PROGRAM')&&row.actions.includes(action)&&
    clock()<Math.min(Date.parse(p.expires_at),Date.parse(g.valid_until),Date.parse(s.valid_until),Date.parse(row.valid_until));
  }catch{return false;}
 }
 if(profile.setup_enabled&&(customerFarmSetupRoute(method,path,profile.field_id)||testFarmSowingInputRoute(method,path,profile.field_id)||
    testFarmSowingInputRoute(method,path,profile.second_field_id)||method==='POST'&&path===base+'/'+profile.second_field_id+'/programs')){
  try{
   const p=readPolicy(),g=p.r2_independent_farm_setup,fs=p.r2_farm_scope;
   return p.status==='ACTIVE'&&g?.status==='ACTIVE'&&fs?.status==='ACTIVE'&&
    clock()<Math.min(Date.parse(p.expires_at),Date.parse(g.valid_until),Date.parse(fs.valid_until)); // exact live grants still checked by all endpoints
  }catch{return false;}
 }

 if(customerFarmSowingRoute(method,path,profile.field_id)){
  try{
   const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),fs=p.r2_farm_scope;
   return fresh.second_field_id===profile.second_field_id&&p.status==='ACTIVE'&&fs?.status==='ACTIVE'&&
    p.field_grants.includes(method==='GET'?'READ_FIELD_PROGRAM':'WRITE_FIELD_PROGRAM')&&clock()<Math.min(Date.parse(p.expires_at),Date.parse(fs.valid_until));
  }catch{return false;}
 }
 if(!customerWorkspaceSecondaryReadRoute(method,path,profile.second_field_id))return false;
 try{
  const p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),s=p.r2_farm_scope,row=s?.second_access,now=clock();
  const act=[base+'/'+profile.second_field_id+'/geometry',base+'/'+profile.second_field_id+'/weather-context'].includes(path)?'READ_FIELD_GEOMETRY':'READ_FIELD_PROGRAM';
  return fresh.second_field_id===profile.second_field_id&&p.status==='ACTIVE'&&s?.status==='ACTIVE'&&row?.status==='ACTIVE'&&
   row.actions.includes(act)&&now<Math.min(Date.parse(p.expires_at),Date.parse(s.valid_until),Date.parse(row.valid_until));
 }catch{return false;}
}
function customerHistoryCurrent(p,now){
 const h=p?.r2_historical_production;
 return p?.status==='ACTIVE'&&h?.status==='ACTIVE'&&Date.parse(p.expires_at)>now&&Date.parse(h.expires_at)>now&&p.field_grants.includes('READ_FIELD_GEOMETRY')&&p.field_grants.includes('READ_FIELD_PROGRAM')?h:null;
}
export function customerHistoricalProductionAllowed(p,a,season,subject,now=Date.now()){
 const b=customerWorkspaceProfile(p,subject),fid=a?.field_id;
 const extra=b.additional_field_ids?.includes(fid)?liveAdditionalFieldRows(p,b,now).find(x=>x.field_id===fid):null;
 const h=fid===b.field_id?customerHistoryCurrent(p,now):additionalHistoryCurrent(p,extra,now);
 return !!h&&h.season_id===season&&h.actions.includes(a?.action)&&a.actor_id==='fdw_'+subject&&
  a.mapping_version==='fdw-local-mapping-v1'&&Object.entries(b.scope).every(([k,v])=>a[k]===v)&&a.valid_until_ms>now&&
  a.grant_source_ref?.id===h.approval_ref&&a.grant_source_ref?.version===String(p.revision)+':'+hash(JSON.stringify(p));
}
export function customerWorkspaceProfile(p,subject){
 const keys=['schema','decision','subject','farm_name','revision','status','create_status','field_grants','approval_ref','expires_at'];
 if(p&&Object.hasOwn(p,'r2_farm_scope'))keys.push('r2_farm_scope');
 if(p&&Object.hasOwn(p,'r2_additional_field_reads'))keys.push('r2_additional_field_reads');
 if(p&&Object.hasOwn(p,'r2_historical_production'))keys.push('r2_historical_production');
 if(p&&Object.hasOwn(p,'r2_independent_farm_setup'))keys.push('r2_independent_farm_setup');
 if(p&&Object.hasOwn(p,'r2_field_weather_source'))keys.push('r2_field_weather_source');
 if(p&&Object.hasOwn(p,'r2_additional_field_weather_sources'))keys.push('r2_additional_field_weather_sources');
 if(p&&Object.hasOwn(p,'r2_s2_reference_display'))keys.push('r2_s2_reference_display');
 if(p&&Object.hasOwn(p,'r2_s2_incremental_display'))keys.push('r2_s2_incremental_display');
 if(p&&Object.hasOwn(p,'r2_additional_s2_incremental_displays'))keys.push('r2_additional_s2_incremental_displays');
 if(p&&Object.hasOwn(p,'r2_production_science_sources'))keys.push('r2_production_science_sources');
 if(p&&Object.hasOwn(p,'r2_public_environment_source'))keys.push('r2_public_environment_source');
 if(p&&Object.hasOwn(p,'r2_local_device_display'))keys.push('r2_local_device_display');
 if(!exactKeys(p,keys)||
 p.schema!=='geox.local-owner-customer-workspace.v1'||p.decision!=='AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY'||
 typeof subject!=='string'||!customerUuid.test(subject)||p.subject!==subject||
 typeof p.farm_name!=='string'||!p.farm_name.trim()||p.farm_name.trim()!==p.farm_name||p.farm_name.length>128||/[\x00-\x1f]/.test(p.farm_name)||
 !Number.isSafeInteger(p.revision)||p.revision<1||!['ACTIVE','REVOKED'].includes(p.status)||!['ACTIVE','REVOKED'].includes(p.create_status)||
 !Array.isArray(p.field_grants)||new Set(p.field_grants).size!==p.field_grants.length||!p.field_grants.every(x=>customerWorkspaceActions.includes(x))||
 p.field_grants.some(x=>x!=='READ_FIELD_GEOMETRY')&&!p.field_grants.includes('READ_FIELD_GEOMETRY')||
 p.status==='REVOKED'&&(p.create_status!=='REVOKED'||p.field_grants.length)||
 typeof p.approval_ref!=='string'||!new RegExp('^'+id+'$').test(p.approval_ref)||!cookExpiry(p.expires_at))throw Error('CUSTOMER_WORKSPACE_POLICY_INVALID');
 const key=hash('geox.customer.workspace.v1|'+issuer+'|'+subject).slice(0,32);
 const h=p.r2_historical_production;
 if(Object.hasOwn(p,'r2_historical_production')&&(!exactKeys(h,['field_id','season_id','status','approval_ref','expires_at','actions'])||
  h.field_id!=='field_customer_'+key||!customerRef(h.season_id)||!customerRef(h.approval_ref)||h.approval_ref===p.approval_ref||
  !['ACTIVE','REVOKED'].includes(h.status)||!cookExpiry(h.expires_at)||Date.parse(h.expires_at)>Date.parse(p.expires_at)||
  !Array.isArray(h.actions)||new Set(h.actions).size!==h.actions.length||!h.actions.every(x=>historyActions.includes(x))||
  (h.actions.includes('WRITE_HISTORICAL_PRODUCTION')||h.actions.includes('CLOSE_PRODUCTION_SEASON'))&&!h.actions.includes('READ_HISTORICAL_PRODUCTION')||
  h.status==='ACTIVE'&&!customerHistoryCurrent(p,Math.min(Date.parse(p.expires_at),Date.parse(h.expires_at))-1)||
  h.status==='REVOKED'&&h.actions.length))throw Error('CUSTOMER_HISTORICAL_PRODUCTION_POLICY_INVALID');
 const requiredGroup='/fdw-customer-'+subject;
 const second='field_customer_'+hash('geox.customer.secondary.v1|'+key).slice(0,32);
 if(Object.hasOwn(p,'r2_farm_scope'))validateCustomerFarmScope(p.r2_farm_scope,'field_customer_'+key,second,p);
 if(Object.hasOwn(p,'r2_independent_farm_setup')){
  const setup=p.r2_independent_farm_setup, allowed=['READ_SETUP','CONFIRM_FARM_DIRECTORY','REGISTER_SHARED_STOCK','READ_SHARED_SEED_STOCK','MOVE_SHARED_SEED_STOCK','POST_SHARED_SEED_CONSUMPTION'];
  if(!p.r2_farm_scope||
   !exactKeys(setup,['mode','status','approval_ref','valid_until','actions'])||setup.mode!=='TEST_ONLY'||
   !['ACTIVE','REVOKED'].includes(setup.status)||!customerRef(setup.approval_ref)||
   [p.approval_ref,p.r2_farm_scope.approval_ref,p.r2_farm_scope.second_access.approval_ref].includes(setup.approval_ref)||
   !cookExpiry(setup.valid_until)||Date.parse(setup.valid_until)>Date.parse(p.expires_at)||!Array.isArray(setup.actions)||
   new Set(setup.actions).size!==setup.actions.length||!setup.actions.every(x=>allowed.includes(x)))throw Error('CUSTOMER_FARM_SETUP_POLICY_INVALID');
 }

 const w=p.r2_field_weather_source;
 const weatherKeys=['status','provider','field_id','boundary_sha256','boundary_version','valid_until'];
 const hex64=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 const sourceCommon=w=>['ACTIVE','REVOKED'].includes(w.status)&&w.field_id==='field_customer_'+key&&hex64(w.boundary_sha256)&&typeof w.boundary_version==='string'&&/^\d+$/.test(w.boundary_version)&&cookExpiry(w.valid_until)&&Date.parse(w.valid_until)<=Date.parse(p.expires_at)&&(w.status!=='ACTIVE'||p.status==='ACTIVE'&&p.field_grants.includes('READ_FIELD_GEOMETRY'));
 const approved=v=>typeof v==='string'&&new RegExp('^'+id+'$').test(v);
 // Explicit independent source-use approval may cover the currently saved
 // boundary of this authorized field, without an engineer pinning every revision.
 // It is not implied by land READ, a provider key, or legacy exact approval.
 const autoKeys=['status','provider','field_id','boundary_mode','approval_ref','valid_until'];
 const automaticWeather=w&&(
  ['OPEN_METEO_CUSTOMER_GRID','MET_NORWAY_LOCATION_FORECAST'].includes(w.provider)&&exactKeys(w,autoKeys)||
  w.provider==='MET_NORWAY_LOCATION_FORECAST'&&w.refresh_mode==='CONTINUOUS_MET_TEST_ONLY'&&exactKeys(w,[...autoKeys,'refresh_mode'])||
  w.provider==='OPEN_METEO_FREE_NONCOMMERCIAL'&&exactKeys(w,[...autoKeys,'purpose'])&&w.purpose==='PERSONAL_NONCOMMERCIAL_TEST_ONLY'
 )&&w.boundary_mode==='CURRENT_SAVED_BOUNDARY'&&['ACTIVE','REVOKED'].includes(w.status)&&w.field_id==='field_customer_'+key&&approved(w.approval_ref)&&w.approval_ref!==p.approval_ref&&cookExpiry(w.valid_until)&&Date.parse(w.valid_until)<=Date.parse(p.expires_at)&&(w.status!=='ACTIVE'||p.status==='ACTIVE'&&p.field_grants.includes('READ_FIELD_GEOMETRY'));
 if(Object.hasOwn(p,'r2_field_weather_source')&&(!w||!(automaticWeather||sourceCommon(w)&&(w.provider==='KNMI_RETAINED_POINT_FORECAST'&&exactKeys(w,[...weatherKeys,'source_sha256'])&&hex64(w.source_sha256)||w.provider==='OPEN_METEO_CUSTOMER_GRID'&&exactKeys(w,[...weatherKeys,'approval_ref'])&&approved(w.approval_ref)))))throw Error('CUSTOMER_WEATHER_SOURCE_INVALID');
 const local=p.r2_local_device_display;
 if(Object.hasOwn(p,'r2_local_device_display')&&(!exactKeys(local,['status','mode','field_id','device_ids','approval_ref','valid_until'])||local.mode!=='TEST_ONLY'||local.field_id!=='field_customer_'+key||!['ACTIVE','REVOKED'].includes(local.status)||!Array.isArray(local.device_ids)||local.device_ids.length<1||local.device_ids.length>32||!local.device_ids.every(customerRef)||new Set(local.device_ids).size!==local.device_ids.length||!approved(local.approval_ref)||[p.approval_ref,w?.approval_ref,p.r2_s2_reference_display?.approval_ref,p.r2_s2_incremental_display?.approval_ref].includes(local.approval_ref)||!cookExpiry(local.valid_until)||Date.parse(local.valid_until)>Date.parse(p.expires_at)||local.status==='ACTIVE'&&(p.status!=='ACTIVE'||!p.field_grants.includes('READ_FIELD_RESOURCES'))))throw Error('CUSTOMER_LOCAL_DEVICE_DISPLAY_INVALID');
 const s2=p.r2_s2_reference_display;
 if(Object.hasOwn(p,'r2_s2_reference_display')&&(!exactKeys(s2,['status','field_id','boundary_sha256','boundary_version','receipt_sha256s','approval_ref','valid_until'])||!sourceCommon(s2)||!approved(s2.approval_ref)||!Array.isArray(s2.receipt_sha256s)||s2.receipt_sha256s.length<1||s2.receipt_sha256s.length>2||!s2.receipt_sha256s.every(hex64)||new Set(s2.receipt_sha256s).size!==s2.receipt_sha256s.length))throw Error('CUSTOMER_S2_SOURCE_INVALID');
 const incremental=p.r2_s2_incremental_display;
 if(Object.hasOwn(p,'r2_s2_incremental_display')&&(Object.hasOwn(p,'r2_s2_reference_display')||!exactKeys(incremental,['status','field_id','boundary_sha256','boundary_version','approval_ref','valid_until','provider'])||incremental.provider!=='CDSE_S2_UNSEEDED_INCREMENTAL'||!sourceCommon(incremental)||!approved(incremental.approval_ref)))throw Error('CUSTOMER_S2_INCREMENTAL_SOURCE_INVALID');
 // Existing provider-specific approvals can coexist. Never infer one
 // provider's authority from another, or from the customer's land access.
 const envs=publicEnvironmentSources(p),envApprovalRefs=new Set(),envProviders=new Set();
 if(Object.hasOwn(p,'r2_public_environment_source')){
  if(!envs.length||envs.length>2)throw Error('CUSTOMER_PUBLIC_ENVIRONMENT_SOURCE_INVALID');
  for(const env of envs){
   if(!exactKeys(env,['status','provider','approval_ref','valid_until'])||!['BRO_PUBLIC_REGIONAL_SOIL','ISRIC_SOILGRIDS_WCS'].includes(env.provider)||!['ACTIVE','REVOKED'].includes(env.status)||!approved(env.approval_ref)||[p.approval_ref,w?.approval_ref,s2?.approval_ref,incremental?.approval_ref].includes(env.approval_ref)||envApprovalRefs.has(env.approval_ref)||envProviders.has(env.provider)||!cookExpiry(env.valid_until)||Date.parse(env.valid_until)>Date.parse(p.expires_at)||env.status==='ACTIVE'&&(p.status!=='ACTIVE'||!p.field_grants.includes('READ_FIELD_GEOMETRY')))throw Error('CUSTOMER_PUBLIC_ENVIRONMENT_SOURCE_INVALID');
   envApprovalRefs.add(env.approval_ref);envProviders.add(env.provider);
  }
 }
 // Existing Owner policy, separately approved retained scientific inputs. A land,
 // weather or display approval is not a scientific source-use approval.
 if(Object.hasOwn(p,'r2_production_science_sources')){
  const rows=p.r2_production_science_sources,seen=new Set(),current=new Set();
  if(!Array.isArray(rows)||rows.length>32)throw Error('CUSTOMER_PRODUCTION_SCIENCE_SOURCE_INVALID');
  for(const g of rows){
   const review=g?.sowing_review;
   const secondField=g?.field_id===second&&!!p.r2_independent_farm_setup&&p.r2_farm_scope?.field_ids[1]===second;
   const secondGrants=p.r2_farm_scope?.second_access;
   const qualifies=['READ_FIELD_PROGRAM','READ_PRODUCTION_INPUTS','READ_DECISION_BASIS'];
   const boundSecond=secondField&&review&&['ACTIVE','REVOKED'].includes(g.status)&&hex64(g.boundary_sha256)&&
    typeof g.boundary_version==='string'&&/^\d+$/.test(g.boundary_version)&&cookExpiry(g.valid_until)&&
    Date.parse(g.valid_until)<=Math.min(Date.parse(p.expires_at),Date.parse(p.r2_farm_scope.valid_until),Date.parse(secondGrants.valid_until))&&
    (g.status!=='ACTIVE'||p.status==='ACTIVE'&&p.r2_farm_scope.status==='ACTIVE'&&secondGrants.status==='ACTIVE'&&
     secondGrants.actions.includes('READ_FIELD_GEOMETRY')&&qualifies.every(x=>secondGrants.actions.includes(x)&&p.field_grants.includes(x)));
   const extraRow=Array.isArray(p.r2_additional_field_reads)?p.r2_additional_field_reads.find(x=>x?.field_id===g?.field_id):null;
   const boundExtra=!!extraRow&&!!extraRow.science_access&&!!p.r2_independent_farm_setup&&
    ['ACTIVE','REVOKED'].includes(g.status)&&hex64(g.boundary_sha256)&&typeof g.boundary_version==='string'&&/^\d+$/.test(g.boundary_version)&&cookExpiry(g.valid_until)&&
    Date.parse(g.valid_until)<=Math.min(Date.parse(p.expires_at),Date.parse(extraRow.valid_until),Date.parse(extraRow.science_access.valid_until))&&
    (g.status!=='ACTIVE'||p.status==='ACTIVE'&&extraRow.status==='ACTIVE'&&extraRow.science_access.status==='ACTIVE'&&
      p.r2_farm_scope?.status==='ACTIVE'&&p.r2_independent_farm_setup.status==='ACTIVE'&&additionalScienceActions.every(x=>p.field_grants.includes(x)));
   const seasonKey=g?.field_id+':'+g?.season_id;

   const gKeys=['status','mode','field_id','season_id','boundary_sha256','boundary_version','source_sha256','approval_ref','valid_until'];
   if(g&&Object.hasOwn(g,'sowing_review'))gKeys.push('sowing_review');
   if(!exactKeys(g,gKeys)||
      !(sourceCommon(g)||boundSecond||boundExtra)||!['CURRENT','RETAINED'].includes(g.mode)||!approved(g.season_id)||!hex64(g.source_sha256)||!approved(g.approval_ref)||
      [p.approval_ref,w?.approval_ref,s2?.approval_ref,incremental?.approval_ref].includes(g.approval_ref)||envApprovalRefs.has(g.approval_ref)||
      gKeys.includes('sowing_review')&&(!exactKeys(review,['status','review_ref','usage','reviewed_reference_sha256','original_sha256','valid_until'])||
        !['ACTIVE','REVOKED'].includes(review.status)||review.usage!=='CUSTOMER_INTERNAL_TEST_ONLY_SOWING_REFERENCE'||
        !approved(review.review_ref)||[g.approval_ref,p.approval_ref,w?.approval_ref,s2?.approval_ref,incremental?.approval_ref].includes(review.review_ref)||envApprovalRefs.has(review.review_ref)||
        !hex64(review.reviewed_reference_sha256)||!hex64(review.original_sha256)||!cookExpiry(review.valid_until)||Date.parse(review.valid_until)>Date.parse(g.valid_until))||
      g.status==='ACTIVE'&&!['READ_FIELD_PROGRAM','READ_PRODUCTION_INPUTS','READ_DECISION_BASIS'].every(x=>p.field_grants.includes(x))||
      seen.has(seasonKey+':'+g.source_sha256)||g.status==='ACTIVE'&&g.mode==='CURRENT'&&current.has(seasonKey))throw Error('CUSTOMER_PRODUCTION_SCIENCE_SOURCE_INVALID');
   seen.add(seasonKey+':'+g.source_sha256);if(g.status==='ACTIVE'&&g.mode==='CURRENT')current.add(seasonKey);
  }
 }
 const extra=p.r2_additional_field_reads;
 if(Object.hasOwn(p,'r2_additional_field_reads')){
  const f=p.r2_farm_scope,g=p.r2_independent_farm_setup;
  const seen=new Set(['field_customer_'+key,second]),refs=new Set([p.approval_ref,f?.approval_ref,f?.second_access?.approval_ref,g?.approval_ref,h?.approval_ref,w?.approval_ref,s2?.approval_ref,incremental?.approval_ref,...envApprovalRefs,...(p.r2_production_science_sources??[]).flatMap(x=>[x.approval_ref,x.sowing_review?.review_ref])]);
  if(g?.mode!=='TEST_ONLY'||!f||!Array.isArray(extra)||extra.length<1||extra.length>18)throw Error('CUSTOMER_ADDITIONAL_FIELD_READ_INVALID');
  for(const x of extra){
   const keys=['field_id','farm_id','status','approval_ref','valid_until'];
   const hasWrite=x&&Object.hasOwn(x,'plan_write');
   const hasRegistration=x&&Object.hasOwn(x,'registration');
   const hasBoundaryWrite=x&&Object.hasOwn(x,'boundary_write');
   const hasFirstSeason=x&&Object.hasOwn(x,'first_season_write');
   const hasStockParticipation=x&&Object.hasOwn(x,'stock_participation');
   const hasWork=x&&Object.hasOwn(x,'work_access');
   const hasOperating=x&&Object.hasOwn(x,'operating_write');
   const hasScience=x&&Object.hasOwn(x,'science_access');
   const hasResource=x&&Object.hasOwn(x,'resource_access');
   const hasMeasure=x&&Object.hasOwn(x,'measure_write');
   const hasHistory=x&&Object.hasOwn(x,'history_access');
   const hasNext=x&&Object.hasOwn(x,'next_season_write');
   const hasSoil=x&&Object.hasOwn(x,'soil_access');
   if(!exactKeys(x,[...keys,...(hasWrite?['plan_write']:[]),...(hasRegistration?['registration']:[]),...(hasBoundaryWrite?['boundary_write']:[]),...(hasFirstSeason?['first_season_write']:[]),...(hasStockParticipation?['stock_participation']:[]),...(hasWork?['work_access']:[]),...(hasOperating?['operating_write']:[]),...(hasScience?['science_access']:[]),...(hasResource?['resource_access']:[]),...(hasMeasure?['measure_write']:[]),...(hasHistory?['history_access']:[]),...(hasNext?['next_season_write']:[]),...(hasSoil?['soil_access']:[])])||typeof x.field_id!=='string'||!customerFieldPattern.test(x.field_id)||seen.has(x.field_id)||x.farm_id!==f.farm_id||
      !['ACTIVE','REVOKED'].includes(x.status)||!customerRef(x.approval_ref)||refs.has(x.approval_ref)||!cookExpiry(x.valid_until)||
      Date.parse(x.valid_until)>Math.min(Date.parse(p.expires_at),Date.parse(f.valid_until),Date.parse(g.valid_until)))throw Error('CUSTOMER_ADDITIONAL_FIELD_READ_INVALID');
   seen.add(x.field_id);refs.add(x.approval_ref);
   if(hasWrite){
    const w=x.plan_write;
    if(!exactKeys(w,['status','approval_ref','valid_until'])||!['ACTIVE','REVOKED'].includes(w.status)||
       !customerRef(w.approval_ref)||refs.has(w.approval_ref)||!cookExpiry(w.valid_until)||
       Date.parse(w.valid_until)>Date.parse(x.valid_until))throw Error('CUSTOMER_ADDITIONAL_FIELD_PLAN_WRITE_INVALID');
    refs.add(w.approval_ref);
   }
   if(hasSoil){
    const w=x.soil_access;
    if(!exactKeys(w,['status','approval_ref','valid_until'])||!['ACTIVE','REVOKED'].includes(w.status)||
       !customerRef(w.approval_ref)||refs.has(w.approval_ref)||!cookExpiry(w.valid_until)||
       Date.parse(w.valid_until)>Date.parse(x.valid_until))throw Error('CUSTOMER_ADDITIONAL_FIELD_SOIL_ACCESS_INVALID');
    refs.add(w.approval_ref);
   }
   if(hasNext){
    const n=x.next_season_write;
    if(!hasWrite||!hasHistory||!exactKeys(n,['prior_season_id','status','approval_ref','valid_until'])||n.prior_season_id!==x.history_access?.season_id||
       !['ACTIVE','REVOKED'].includes(n.status)||!customerRef(n.approval_ref)||refs.has(n.approval_ref)||!cookExpiry(n.valid_until)||
       Date.parse(n.valid_until)>Math.min(Date.parse(x.plan_write.valid_until),Date.parse(x.history_access.expires_at)))throw Error('CUSTOMER_ADDITIONAL_FIELD_NEXT_SEASON_INVALID');
    refs.add(n.approval_ref);
   }
   if(hasHistory){
    const h=x.history_access;
    if(!exactKeys(h,['season_id','status','approval_ref','expires_at','actions'])||!customerRef(h.season_id)||
       !['ACTIVE','REVOKED'].includes(h.status)||!customerRef(h.approval_ref)||refs.has(h.approval_ref)||!cookExpiry(h.expires_at)||
       Date.parse(h.expires_at)>Date.parse(x.valid_until)||!Array.isArray(h.actions)||new Set(h.actions).size!==h.actions.length||
       !h.actions.every(v=>historyActions.includes(v))||
       (h.actions.includes('WRITE_HISTORICAL_PRODUCTION')||h.actions.includes('CLOSE_PRODUCTION_SEASON'))&&!h.actions.includes('READ_HISTORICAL_PRODUCTION')||
       h.status==='REVOKED'&&h.actions.length)throw Error('CUSTOMER_ADDITIONAL_FIELD_HISTORY_ACCESS_INVALID');
    refs.add(h.approval_ref);
   }
   if(hasMeasure){
    // Existing plan and scientific-scope permissions are prerequisites, not
    // a grant for actual execution or an independent scientific approval.
    const w=x.measure_write;
    if(!hasWrite||!hasScience||!exactKeys(w,['status','approval_ref','valid_until'])||!['ACTIVE','REVOKED'].includes(w.status)||
       !customerRef(w.approval_ref)||refs.has(w.approval_ref)||!cookExpiry(w.valid_until)||
       Date.parse(w.valid_until)>Math.min(Date.parse(x.plan_write.valid_until),Date.parse(x.science_access.valid_until)))throw Error('CUSTOMER_ADDITIONAL_FIELD_MEASURE_WRITE_INVALID');
    refs.add(w.approval_ref);
   }
   if(hasResource){
    const w=x.resource_access;
    if(!exactKeys(w,['status','approval_ref','valid_until'])||!['ACTIVE','REVOKED'].includes(w.status)||
       !customerRef(w.approval_ref)||refs.has(w.approval_ref)||!cookExpiry(w.valid_until)||
       Date.parse(w.valid_until)>Date.parse(x.valid_until))throw Error('CUSTOMER_ADDITIONAL_FIELD_RESOURCE_ACCESS_INVALID');
    refs.add(w.approval_ref);
   }
   if(hasScience){
    // Existing input and Basis actions only. No permission to a scientific
    // source, no qualification, no dosage or execution authority is issued.
    const w=x.science_access;
    if(!exactKeys(w,['status','approval_ref','valid_until'])||!['ACTIVE','REVOKED'].includes(w.status)||
       !customerRef(w.approval_ref)||refs.has(w.approval_ref)||!cookExpiry(w.valid_until)||
       Date.parse(w.valid_until)>Date.parse(x.valid_until))throw Error('CUSTOMER_ADDITIONAL_FIELD_SCIENCE_ACCESS_INVALID');
    refs.add(w.approval_ref);
   }
   if(hasOperating){
    // Reuse the existing exact WRITE_FIELD_PROGRAM action but require an
    // independent explicit operating-write decision, never infer it from drafts.
    const w=x.operating_write;
    if(!hasWrite||!exactKeys(w,['status','approval_ref','valid_until'])||!['ACTIVE','REVOKED'].includes(w.status)||
       !customerRef(w.approval_ref)||refs.has(w.approval_ref)||!cookExpiry(w.valid_until)||
       Date.parse(w.valid_until)>Date.parse(x.plan_write.valid_until))throw Error('CUSTOMER_ADDITIONAL_FIELD_OPERATING_WRITE_INVALID');
    refs.add(w.approval_ref);
   }
   if(hasWork){
    // Existing Manager work-record actions only. A draft write or parent
    // farm relation never authorizes passive work on an additional field.
    const w=x.work_access;
    if(!exactKeys(w,['status','approval_ref','valid_until'])||!['ACTIVE','REVOKED'].includes(w.status)||
       !customerRef(w.approval_ref)||refs.has(w.approval_ref)||!cookExpiry(w.valid_until)||
       Date.parse(w.valid_until)>Date.parse(x.valid_until))throw Error('CUSTOMER_ADDITIONAL_FIELD_WORK_ACCESS_INVALID');
    refs.add(w.approval_ref);
   }
   if(hasStockParticipation){
    const w=x.stock_participation;
    if(!exactKeys(w,['status','approval_ref','valid_until','warehouse_id','lot_id',...(w&&Object.hasOwn(w,'confirm_use')?['confirm_use']:[]),...(w&&Object.hasOwn(w,'allocate_use')?['allocate_use']:[]),...(w&&Object.hasOwn(w,'consumption_issuer')?['consumption_issuer']:[])])||
       (w.confirm_use!==undefined&&(w.confirm_use!==true||!hasWrite))||(w.allocate_use!==undefined&&w.allocate_use!==true)||(w.consumption_issuer!==undefined&&(typeof w.consumption_issuer!=='string'||w.consumption_issuer.length>256||!/^[a-zA-Z][a-zA-Z0-9+.-]*:[^\s]+$/.test(w.consumption_issuer)))||!['ACTIVE','REVOKED'].includes(w.status)||
       !customerRef(w.approval_ref)||refs.has(w.approval_ref)||!cookExpiry(w.valid_until)||
       ![w.warehouse_id,w.lot_id].every(v=>typeof v==='string'&&new RegExp('^'+id+'$').test(v))||
       Date.parse(w.valid_until)>Date.parse(x.valid_until))throw Error('CUSTOMER_ADDITIONAL_FIELD_STOCK_PARTICIPATION_INVALID');
    refs.add(w.approval_ref);
   }
   if(hasFirstSeason){
    const w=x.first_season_write;
    if(!hasWrite||!exactKeys(w,['status','approval_ref','valid_until'])||!['ACTIVE','REVOKED'].includes(w.status)||
       !customerRef(w.approval_ref)||refs.has(w.approval_ref)||!cookExpiry(w.valid_until)||
       Date.parse(w.valid_until)>Date.parse(x.plan_write.valid_until))throw Error('CUSTOMER_ADDITIONAL_FIELD_FIRST_SEASON_WRITE_INVALID');
    refs.add(w.approval_ref);
   }
   if(hasRegistration){
    const r=x.registration;
    if(!exactKeys(r,['status','approval_ref','valid_until'])||!['ACTIVE','REVOKED'].includes(r.status)||
       !customerRef(r.approval_ref)||refs.has(r.approval_ref)||!cookExpiry(r.valid_until)||
       Date.parse(r.valid_until)>Date.parse(x.valid_until))throw Error('CUSTOMER_ADDITIONAL_FIELD_REGISTRATION_INVALID');
    refs.add(r.approval_ref);
   }
   if(hasBoundaryWrite){
    const w=x.boundary_write;
    if(!exactKeys(w,['status','approval_ref','valid_until'])||!['ACTIVE','REVOKED'].includes(w.status)||
       !customerRef(w.approval_ref)||refs.has(w.approval_ref)||!cookExpiry(w.valid_until)||
       Date.parse(w.valid_until)>Date.parse(x.valid_until))throw Error('CUSTOMER_ADDITIONAL_FIELD_BOUNDARY_WRITE_INVALID');
    refs.add(w.approval_ref);
   }
  }
 }
 // Each non-anchor forecast needs its own existing-style source-use
 // approval. Neither a farm relationship nor an anchor approval suffices.
 if(Object.hasOwn(p,'r2_additional_field_weather_sources')){
  const rows=p.r2_additional_field_weather_sources,fs=p.r2_farm_scope,g=p.r2_independent_farm_setup;
  if(!fs||!Array.isArray(rows)||!rows.length||rows.length>19)throw Error('CUSTOMER_ADDITIONAL_WEATHER_SOURCE_INVALID');
  const refs=new Set([p.approval_ref,fs.approval_ref,fs.second_access.approval_ref,g?.approval_ref,h?.approval_ref,w?.approval_ref,s2?.approval_ref,incremental?.approval_ref,...envApprovalRefs,
   ...(p.r2_production_science_sources??[]).flatMap(x=>[x.approval_ref,x.sowing_review?.review_ref]),
   ...(extra??[]).flatMap(x=>[x.approval_ref,x.registration?.approval_ref,x.boundary_write?.approval_ref,x.plan_write?.approval_ref,x.first_season_write?.approval_ref,x.stock_participation?.approval_ref,x.work_access?.approval_ref,x.operating_write?.approval_ref,x.science_access?.approval_ref,x.resource_access?.approval_ref,x.measure_write?.approval_ref,x.history_access?.approval_ref,x.next_season_write?.approval_ref,x.soil_access?.approval_ref])]);
  const seen=new Set();
  for(const row of rows){
   const target=row?.field_id===second?fs.second_access:(extra??[]).find(x=>x.field_id===row?.field_id);
   const auto=row?.boundary_mode==='CURRENT_SAVED_BOUNDARY',free=row?.provider==='OPEN_METEO_FREE_NONCOMMERCIAL',met=row?.provider==='MET_NORWAY_LOCATION_FORECAST';
   const continuous=met&&row.refresh_mode==='CONTINUOUS_MET_TEST_ONLY';
   const keys=auto?['status','provider','field_id','boundary_mode','approval_ref','valid_until',...(free?['purpose']:[]),...(continuous?['refresh_mode']:[])]:[...weatherKeys,'approval_ref'];
   if(!target||seen.has(row.field_id)||!exactKeys(row,keys)||!['ACTIVE','REVOKED'].includes(row.status)||
    !['OPEN_METEO_CUSTOMER_GRID','OPEN_METEO_FREE_NONCOMMERCIAL','MET_NORWAY_LOCATION_FORECAST'].includes(row.provider)||met&&!auto||
    free&&(!auto||row.purpose!=='PERSONAL_NONCOMMERCIAL_TEST_ONLY')||
    !auto&&(!hex64(row.boundary_sha256)||typeof row.boundary_version!=='string'||!/^\d+$/.test(row.boundary_version))||
    !approved(row.approval_ref)||refs.has(row.approval_ref)||!cookExpiry(row.valid_until)||
    Date.parse(row.valid_until)>Math.min(Date.parse(p.expires_at),Date.parse(fs.valid_until),Date.parse(target.valid_until),g?Date.parse(g.valid_until):Infinity))throw Error('CUSTOMER_ADDITIONAL_WEATHER_SOURCE_INVALID');
   refs.add(row.approval_ref);seen.add(row.field_id);
  }
 }
 // Additional fields only consume explicitly approved unseeded retained
 // imagery. No reuse of the first field's private storage or source grant.
 if(Object.hasOwn(p,'r2_additional_s2_incremental_displays')){
  const rows=p.r2_additional_s2_incremental_displays,fs=p.r2_farm_scope,g=p.r2_independent_farm_setup;
  if(!fs||!Array.isArray(rows)||!rows.length||rows.length>19)throw Error('CUSTOMER_ADDITIONAL_S2_DISPLAY_INVALID');
  const refs=new Set([p.approval_ref,fs.approval_ref,fs.second_access.approval_ref,g?.approval_ref,h?.approval_ref,w?.approval_ref,s2?.approval_ref,incremental?.approval_ref,...envApprovalRefs,
   ...(p.r2_additional_field_weather_sources??[]).map(x=>x.approval_ref),
   ...(p.r2_production_science_sources??[]).flatMap(x=>[x.approval_ref,x.sowing_review?.review_ref]),
   ...(extra??[]).flatMap(x=>[x.approval_ref,x.registration?.approval_ref,x.boundary_write?.approval_ref,x.plan_write?.approval_ref,x.first_season_write?.approval_ref,x.stock_participation?.approval_ref,x.work_access?.approval_ref,x.operating_write?.approval_ref,x.science_access?.approval_ref,x.resource_access?.approval_ref,x.measure_write?.approval_ref,x.history_access?.approval_ref,x.next_season_write?.approval_ref,x.soil_access?.approval_ref])]);
  const seen=new Set();
  for(const row of rows){
   const target=row?.field_id===second?fs.second_access:(extra??[]).find(x=>x.field_id===row?.field_id);
   if(!target||seen.has(row.field_id)||!exactKeys(row,['status','field_id','boundary_sha256','boundary_version','approval_ref','valid_until','provider'])||
      row.provider!=='CDSE_S2_UNSEEDED_INCREMENTAL'||!['ACTIVE','REVOKED'].includes(row.status)||!hex64(row.boundary_sha256)||typeof row.boundary_version!=='string'||!/^\d+$/.test(row.boundary_version)||
      !approved(row.approval_ref)||refs.has(row.approval_ref)||!cookExpiry(row.valid_until)||
      Date.parse(row.valid_until)>Math.min(Date.parse(p.expires_at),Date.parse(fs.valid_until),Date.parse(target.valid_until),g?Date.parse(g.valid_until):Infinity))throw Error('CUSTOMER_ADDITIONAL_S2_DISPLAY_INVALID');
   seen.add(row.field_id);refs.add(row.approval_ref);
  }
 }
 const makeRef=x=>Object.freeze({issuer,id:x,version:'1'});
 return Object.freeze({subject,farm_name:p.farm_name,requiredGroup,tenantRef:makeRef('fdw-local-customer-'+key),organizationRef:makeRef('fdw-local-customer-org-'+key),membershipRef:makeRef('group:'+requiredGroup),scope:Object.freeze({tenant_id:'tenant_customer_'+key,project_id:'farm_customer_'+key,group_id:'group_customer_'+key}),field_id:'field_customer_'+key,...(p.r2_farm_scope?{second_field_id:second}:{}),...(p.r2_independent_farm_setup?{setup_enabled:true}:{}),...(extra?{additional_field_ids:Object.freeze(extra.map(x=>x.field_id)),...(extra.some(x=>x.measure_write)?{additional_measure_write_ids:Object.freeze(extra.filter(x=>x.measure_write).map(x=>x.field_id))}:{}),...(extra.some(x=>x.resource_access)?{additional_resource_ids:Object.freeze(extra.filter(x=>x.resource_access).map(x=>x.field_id))}:{}),...(extra.some(x=>x.science_access)?{additional_science_ids:Object.freeze(extra.filter(x=>x.science_access).map(x=>x.field_id))}:{}),...(extra.some(x=>x.operating_write)?{additional_operating_write_ids:Object.freeze(extra.filter(x=>x.operating_write).map(x=>x.field_id))}:{}),...(extra.some(x=>x.work_access)?{additional_work_ids:Object.freeze(extra.filter(x=>x.work_access).map(x=>x.field_id))}:{}),...(extra.some(x=>x.stock_participation)?{additional_seed_participant_ids:Object.freeze(extra.filter(x=>x.stock_participation).map(x=>x.field_id))}:{}),...(extra.some(x=>x.first_season_write)?{additional_first_season_ids:Object.freeze(extra.filter(x=>x.first_season_write).map(x=>x.field_id))}:{}),...(extra.some(x=>x.plan_write)?{additional_plan_write_ids:Object.freeze(extra.filter(x=>x.plan_write).map(x=>x.field_id))}:{}),...(extra.some(x=>x.registration)?{additional_registration_ids:Object.freeze(extra.filter(x=>x.registration).map(x=>x.field_id))}:{}),...(extra.some(x=>x.boundary_write)?{additional_boundary_write_ids:Object.freeze(extra.filter(x=>x.boundary_write).map(x=>x.field_id))}:{})}:{})});
}
// Separate owner authority for local point observations. No existing policy gains access automatically.
export function customerLocalDeviceDisplay(p,subject,a,clock=Date.now){
 try{const profile=customerWorkspaceProfile(p,subject),g=p.r2_local_device_display,now=clock();
  if(!g||p.status!=='ACTIVE'||g.status!=='ACTIVE'||a?.action!=='READ_FIELD_RESOURCES'||a.field_id!==g.field_id||a.field_id!==profile.field_id||!Object.entries(profile.scope).every(([k,v])=>a[k]===v)||!p.field_grants.includes('READ_FIELD_RESOURCES')||Date.parse(g.valid_until)<=now||Date.parse(p.expires_at)<=now||a.valid_until_ms<=now)return null;
  return {field_id:g.field_id,device_ids:[...g.device_ids],approval_ref:g.approval_ref,valid_until:g.valid_until};
 }catch{return null;}
}
export function customerWeatherSourceForField(p,fid){
 if(p.r2_field_weather_source?.field_id===fid)return p.r2_field_weather_source;
 return (p.r2_additional_field_weather_sources??[]).find(row=>row.field_id===fid);
}
export function customerWeatherLandCurrent(p,profile,fid,now){
 if(!Number.isFinite(now)||p.status!=='ACTIVE'||Date.parse(p.expires_at)<=now)return false;
 if(fid===profile.field_id)return p.field_grants.includes('READ_FIELD_GEOMETRY');
 const f=p.r2_farm_scope,g=p.r2_independent_farm_setup;
 if(fid===profile.second_field_id)return f?.status==='ACTIVE'&&f.second_access?.status==='ACTIVE'&&f.second_access.actions.includes('READ_FIELD_GEOMETRY')&&
  now<Math.min(Date.parse(f.valid_until),Date.parse(f.second_access.valid_until))&&(!g||g.status==='ACTIVE'&&now<Date.parse(g.valid_until));
 return liveAdditionalFieldRows(p,profile,now).some(row=>row.field_id===fid);
}
// A customer-native ADR source route may target one explicitly selected
// field, not necessarily the workspace's first field. The ordinary science
// actions and exact field lease remain separate from source-use permission.
export function customerAdrRouteFieldScopeV1(p,profile,fid,now){
 try{
  const fresh=customerWorkspaceProfile(p,profile.subject),expiry=Date.parse(p.expires_at);
  if(!Number.isFinite(now)||p.status!=='ACTIVE'||!Number.isFinite(expiry)||expiry<=now||fresh.field_id!==profile.field_id)return null;
  if(fid===fresh.field_id)return {until:expiry,refs:[p.approval_ref]};
  const farm=p.r2_farm_scope,setup=p.r2_independent_farm_setup;
  if(!customerWeatherLandCurrent(p,fresh,fid,now)||!fresh.setup_enabled||farm?.status!=='ACTIVE'||setup?.status!=='ACTIVE')return null;
  const deadlines=[expiry,Date.parse(farm.valid_until),Date.parse(setup.valid_until)];
  const refs=[p.approval_ref,farm.approval_ref,setup.approval_ref];
  if(fid===fresh.second_field_id){
   const access=farm.second_access;
   if(access?.status!=='ACTIVE'||!['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM',...additionalScienceActions].every(action=>access.actions.includes(action)&&p.field_grants.includes(action)))return null;
   deadlines.push(Date.parse(access.valid_until));refs.push(access.approval_ref);
  }else{
   const row=liveAdditionalFieldRows(p,fresh,now).find(x=>x.field_id===fid);
   if(!fresh.additional_science_ids?.includes(fid)||!additionalScienceCurrent(p,row,now))return null;
   deadlines.push(Date.parse(row.valid_until),Date.parse(row.science_access.valid_until));refs.push(row.approval_ref,row.science_access.approval_ref);
  }
  const until=Math.min(...deadlines);
  return Number.isFinite(until)&&until>now?{until,refs}:null;
 }catch{return null;}
}
// Existing independently selected sources only. Land READ is not external source-use permission.
export function customerWorkspaceWeatherSelection(p,subject,b,clock=Date.now,regionHint=null){
 const profile=customerWorkspaceProfile(p,subject),s=customerWeatherSourceForField(p,b?.field_id),now=clock();
 if(!Number.isFinite(now)||p.status!=='ACTIVE'||Date.parse(p.expires_at)<=now||!customerWeatherLandCurrent(p,profile,b?.field_id,now)||s?.status!=='ACTIVE'||Date.parse(s.valid_until)<=now||!b||!Object.entries(profile.scope).every(([k,v])=>b[k]===v))return null;
 // A retained KNMI point pair is a Netherlands service, not an automatic
 // substitute for any authorized field outside its supported region.
 if(s.provider==='KNMI_RETAINED_POINT_FORECAST'&&(regionHint?.country_code!=='NL'||regionHint.semantics!=='COARSE_REGION_ROUTING_HINT_NOT_JURISDICTION_OR_AGRONOMIC_APPLICABILITY'||regionHint.scientific_qualification!=='NOT_ESTABLISHED'||regionHint.action_authority!==false||typeof regionHint.source_sha256!=='string'||!(/^[a-f0-9]{64}$/).test(regionHint.source_sha256)))return null;
 if(s.boundary_mode==='CURRENT_SAVED_BOUNDARY'){
  if(typeof b.updated_ts_ms!=='string'||!/^\d+$/.test(b.updated_ts_ms)||typeof b.boundary_sha256!=='string'||!(/^[a-f0-9]{64}$/).test(b.boundary_sha256))return null;
  // Only trusted server PG binding is passed to this selector. Bind the
  // runtime selection to that exact version; never persist a new grant here.
  return {...s,boundary_sha256:b.boundary_sha256,boundary_version:b.updated_ts_ms};
 }
 if(s.boundary_sha256!==b.boundary_sha256||s.boundary_version!==b.updated_ts_ms)return null;
 return s;
}
// Explain only why the already-authorized field cannot use its existing
// selection. An explanation is never a source grant or a fallback provider.
export function customerWorkspaceWeatherAccess(p,subject,b,enabled,clock=Date.now,regionHint=null){
 const profile=customerWorkspaceProfile(p,subject),now=clock();
 if(!b||![profile.field_id,profile.second_field_id,...(profile.additional_field_ids??[])].includes(b.field_id)||!Object.entries(profile.scope).every(([k,v])=>b[k]===v))return {reason:'FIELD_WEATHER_SOURCE_NOT_BOUND'};
 if(!Number.isFinite(now)||p.status!=='ACTIVE'||Date.parse(p.expires_at)<=now||!customerWeatherLandCurrent(p,profile,b.field_id,now))return {reason:'FIELD_WEATHER_SOURCE_NOT_CURRENT'};
 if(!enabled)return {reason:'FIELD_WEATHER_SOURCE_DISABLED'};
 const selection=customerWorkspaceWeatherSelection(p,subject,b,()=>now,regionHint);
 if(selection)return {selection};
 const source=customerWeatherSourceForField(p,b.field_id);
 if(!source)return {reason:'FIELD_WEATHER_SOURCE_NOT_BOUND'};
 if(source.status==='REVOKED')return {reason:'FIELD_WEATHER_SOURCE_REVOKED'};
 if(Date.parse(source.valid_until)<=now)return {reason:'FIELD_WEATHER_SOURCE_APPROVAL_EXPIRED'};
 if(source.boundary_mode!=='CURRENT_SAVED_BOUNDARY'&&
   (source.boundary_sha256!==b.boundary_sha256||source.boundary_version!==b.updated_ts_ms))return {reason:'FIELD_WEATHER_SOURCE_BOUNDARY_BINDING_CHANGED'};
 if(source.provider==='KNMI_RETAINED_POINT_FORECAST')return {reason:'FIELD_WEATHER_SOURCE_REGION_NOT_APPLICABLE'};
 return {reason:'FIELD_WEATHER_SOURCE_NOT_CURRENT'};
}
export function customerWorkspacePublicEnvironmentSelection(p,subject,a,b,clock=Date.now,provider){
 const profile=customerWorkspaceProfile(p,subject),sources=publicEnvironmentSources(p),now=clock();
 // Legacy single-source callers retain exact semantics; a multi-source
 // policy is never resolved by array order or a different provider's grant.
 const s=provider===undefined&&sources.length===1?sources[0]:sources.find(x=>x.provider===provider);
 const allowedAction=a?.action==='READ_FIELD_GEOMETRY'||['CAPTURE_DECISION_BASIS','READ_DECISION_BASIS'].includes(a?.action);
 if(!Number.isFinite(now)||p.status!=='ACTIVE'||Date.parse(p.expires_at)<=now||!p.field_grants.includes('READ_FIELD_GEOMETRY')||s?.status!=='ACTIVE'||Date.parse(s.valid_until)<=now||!a||!allowedAction||a.actor_id!=='fdw_'+subject||a.mapping_version!=='fdw-local-mapping-v1'||a.field_id!==profile.field_id||!b||b.field_id!==profile.field_id||!Object.entries(profile.scope).every(([k,v])=>a[k]===v&&b[k]===v)||!Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||typeof b.updated_ts_ms!=='string'||!/^\d+$/.test(b.updated_ts_ms)||typeof b.boundary_sha256!=='string'||!(/^[a-f0-9]{64}$/).test(b.boundary_sha256))return null;
 return {...s,boundary_version:b.updated_ts_ms,boundary_sha256:b.boundary_sha256};
}
export function customerWorkspaceS2Selection(p,subject,a,clock=Date.now){
 const profile=customerWorkspaceProfile(p,subject),now=clock();
 const s=a?.field_id===profile.field_id?p.r2_s2_incremental_display??p.r2_s2_reference_display:
  p.r2_additional_s2_incremental_displays?.find(row=>row.field_id===a?.field_id);
 if(!a||!customerWeatherLandCurrent(p,profile,a.field_id,now)||s?.status!=='ACTIVE'||Date.parse(s.valid_until)<=now||
  a.actor_id!=='fdw_'+subject||a.mapping_version!=='fdw-local-mapping-v1'||!Object.entries(profile.scope).every(([k,v])=>a[k]===v)||
  !Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||a.action!==undefined&&a.action!=='READ_FIELD_GEOMETRY')return null;
 return s;
}
// Resolve the existing ProductionScienceReaderV1 port using independently
// approved retained source records. This is a local source adapter, not a
// source producer, calibration authority or approval issuer.
export function createCustomerProductionScienceReader({siteFromWorkbench=false,readPolicy,subject,readBundle,readBoundary,readRegionalSoilGrid,assertAuthority,clock=Date.now,rejectSource=()=>{throw Error('CUSTOMER_PRODUCTION_SCIENCE_SOURCE_NOT_CURRENT');}}){
 const bundleRole='independent.source_bundle',boundaryRole='independent.field_boundary';
 const deny=(code='CUSTOMER_PRODUCTION_SCIENCE_SOURCE_NOT_CURRENT')=>rejectSource(code);
 const regionRole='independent.region_hint',soilGridRole='independent.public_soil_grid_reference';
 const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 const time=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
 const isRecord=v=>v&&typeof v==='object'&&!Array.isArray(v);
 const pick=(a,p,mode,selection)=>{
  const policy=readPolicy(),profile=customerWorkspaceProfile(policy,subject),now=clock();
  const second=a?.field_id===profile.second_field_id&&!!profile.second_field_id;
  const two=policy.r2_farm_scope, gate=policy.r2_independent_farm_setup, access=two?.second_access;
  if(second&&(!profile.setup_enabled||gate?.status!=='ACTIVE'||two?.status!=='ACTIVE'||access?.status!=='ACTIVE'||
     Math.min(Date.parse(gate.valid_until),Date.parse(two.valid_until),Date.parse(access.valid_until))<=now||
     !['READ_FIELD_PROGRAM','READ_PRODUCTION_INPUTS','READ_DECISION_BASIS',a.action].every(x=>access.actions.includes(x))))deny();
  const extra=profile.additional_science_ids?.includes(a?.field_id);
  if(extra){
   const exact=liveAdditionalFieldRows(policy,profile,now).find(row=>row.field_id===a.field_id);
   if(!additionalScienceCurrent(policy,exact,now))deny();
  }
  const sc={...profile.scope,field_id:extra?a.field_id:second?profile.second_field_id:profile.field_id};
  if(!Number.isFinite(now)||policy.status!=='ACTIVE'||Date.parse(policy.expires_at)<=now||
     !a||a.actor_id!=='fdw_'+subject||a.mapping_version!=='fdw-local-mapping-v1'||!Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||
     !['CAPTURE_DECISION_BASIS','READ_DECISION_BASIS'].includes(a.action)||!policy.field_grants.includes(a.action)||
     !p?.payload||!Object.entries(sc).every(([k,v])=>a[k]===v&&p.payload[k]===v))deny();
  const rows=(policy.r2_production_science_sources??[]).filter(g=>g.status==='ACTIVE'&&Date.parse(g.valid_until)>now&&g.field_id===sc.field_id&&g.season_id===p.payload.season_id);
  const pin=mode==='REPLAY'?selection?.find(x=>x.role===bundleRole):null;
  const g=mode==='REPLAY'?rows.find(x=>pin?.ref==='sha256:'+x.source_sha256&&pin.sha256===x.source_sha256):rows.find(x=>x.mode==='CURRENT');
  return {g,sc};
 };
 const publicSourceConfigured=()=>{
  return publicEnvironmentSources(readPolicy()).some(source=>source?.status==='ACTIVE'&&source.provider==='ISRIC_SOILGRIDS_WCS');
 };
 const publicSelectionFor=(a,b)=>{
  if(!b)return null;
  return customerWorkspacePublicEnvironmentSelection(readPolicy(),subject,a,b,clock,'ISRIC_SOILGRIDS_WCS');
 };
 const validateRegionalSoilContext=(ctx,sc,p,evidence,b,publicSelection)=>{
  const expectedScope={...sc,season_id:p.payload.season_id},records=ctx?.records;
  // Regional display context may be fetched during this read, after the
  // immutable agronomic evidence cutoff. Its actual retrieval time is
  // bounded by the current clock here and the final DB decision time at capture.
  const observedAt=clock();
  if(!Number.isFinite(observedAt)||observedAt<Date.parse(evidence.decision_cutoff)||
     !isRecord(ctx)||ctx.source!=='ISRIC_SOILGRIDS_WCS'||ctx.license!=='CC BY 4.0'||
     ctx.admissibility!=='REGIONAL_MODEL_CONTEXT_ONLY_NOT_DECISION_QUALIFIED'||
     ctx.decision_use!=='CONTEXT_ONLY_NO_PARAMETER_PROMOTION'||
     !exactKeys(ctx.scope,Object.keys(expectedScope))||!Object.entries(expectedScope).every(([k,v])=>ctx.scope[k]===v)||
     ctx.season_id!==p.payload.season_id||ctx.boundary_sha256!==b?.boundary_sha256||
     ctx.boundary_version!==b?.boundary_version||ctx.geometry_sha256!==b?.geometry_sha256||
     digest(ctx.region_hint??null)!==digest(b?.region_hint??null)||
     ctx.source_selection_sha256!==digest(publicSelection)||
     ctx.raw_retention!=='NOT_RETAINED_DISPLAY_ONLY'||
     ctx.spatial_support!=='PUBLIC_MODEL_GRID_CELL_NOT_PARCEL_COVERAGE'||
     ctx.field_measurement!==false||ctx.root_zone_equivalence!==false||
     ctx.calibrated_hydraulic_parameters!==false||ctx.scientific_qualification!=='NOT_ESTABLISHED'||
     ctx.action_authority!==false||
     ctx.hydraulic_parameter_mapping!=='NOT_ESTABLISHED_PRESSURE_RETENTION_IS_NOT_ROOT_ZONE_FC_PWP'||
     ctx.uncertainty!=='NOT_QUANTIFIED_MEAN_ONLY'||
     !sha(ctx.boundary_sha256)||!sha(ctx.geometry_sha256)||!sha(ctx.source_selection_sha256)||
     !isRecord(ctx.query_point)||!Number.isFinite(ctx.query_point.longitude)||!Number.isFinite(ctx.query_point.latitude)||
     ctx.native_crs!=='http://www.opengis.net/def/crs/EPSG/0/152160'||
     !time(ctx.source_display_valid_until)||ctx.source_display_valid_until!==new Date(Date.parse(publicSelection.valid_until)).toISOString()||
     Date.parse(ctx.source_display_valid_until)<=observedAt||
     !Array.isArray(records)||records.length!==7||records.some(x=>!isRecord(x)||x.source_class!=='MODEL_ESTIMATE'||
       !['phh2o','wv003','wv1500'].includes(x.property)||!sha(String(x.source_sha256??'').replace(/^sha256:/,''))||
       !Number.isFinite(x.value)||typeof x.coverage_id!=='string'||typeof x.unit!=='string'||
       !Number.isFinite(x.depth_top_cm)||!Number.isFinite(x.depth_bottom_cm)||
       typeof x.source_url!=='string'||!x.source_url.startsWith('https://maps.isric.org/mapserv?')||
       !time(x.retrieved_at)||Date.parse(x.retrieved_at)>observedAt))
    deny('CUSTOMER_PRODUCTION_SCIENCE_SOILGRID_CONTEXT_INVALID');
  const h=digest(ctx);
  return {role:soilGridRole,ref:'sha256:'+h,sha256:h};
 };
 return async(a,p,evidence,trace,mode,selection)=>{
  if(!['CAPTURE','CURRENT','REPLAY'].includes(mode))deny();
  const {g,sc}=pick(a,p,mode,selection);
  if(!time(evidence?.decision_cutoff)||evidence.program_fact_id!==p.fact_id||evidence.season_id!==p.payload.season_id||
     !exactKeys(evidence.scope,Object.keys(sc))||!Object.entries(sc).every(([k,v])=>evidence.scope[k]===v))deny();
  // Resolve globally reusable regional knowledge from the saved boundary.
  // A per-field private science bundle is optional, not a prerequisite.
  if(!g){
   if(typeof readBoundary!=='function')return null;
   if(mode==='REPLAY'){
    // A retained private bundle must not fall back to automatic routing when revoked.
    if((selection??[]).some(x=>x?.role===bundleRole))return null;
    const autoRoles=(selection??[]).filter(x=>[boundaryRole,regionRole,'sowing.site','nitrogen.site','phosphorus_potassium.site'].includes(x?.role)||String(x?.role??'').startsWith('independent.knowledge_source.'));
    if(autoRoles.length){
     const auto=replayGeoxProductionScienceSiteContextV1({scope:sc,season_id:p.payload.season_id,crop_code:p.payload.crop_code,product_type:evidence.product_type,evidence,selection:autoRoles});
     const pins=(selection??[]).filter(x=>x?.role===soilGridRole);
     if(pins.length>1)deny('CUSTOMER_PRODUCTION_SCIENCE_SOILGRID_SELECTION_INVALID');
     let boundary=null,publicSelection=null;
     if(pins.length){
      if(!sha(pins[0].sha256)||pins[0].ref!=='sha256:'+pins[0].sha256)deny('CUSTOMER_PRODUCTION_SCIENCE_SOILGRID_SELECTION_INVALID');
      if(!publicSourceConfigured())return null;
      boundary=await readBoundary(sc);publicSelection=publicSelectionFor(a,boundary);if(!publicSelection)return null;
     }
     // The retained Basis supplies and verifies the original regional context.
     // Replay checks the current independent grant; it never refetches a grid cell.
     const resolvedSelection=[...auto.selection,...pins];
     if(digest(resolvedSelection)!==digest(selection))deny('CUSTOMER_PRODUCTION_SCIENCE_REPLAY_SELECTION_CHANGED');
     const assertCurrent=()=>{assertAuthority(a);if(pick(a,p,mode,selection).g)deny();if(publicSelection){const current=publicSelectionFor(a,boundary);if(!current||digest(current)!==digest(publicSelection))deny();}};
     assertCurrent();
     return {inputs:auto.inputs,selection:resolvedSelection,assertCurrent};
    }
    // Legacy regional SoilGrids-only Basis replay remains unchanged.
    const pins=(selection??[]).filter(x=>x?.role===soilGridRole);
    if(!pins.length)return null;
    if(pins.length!==1||selection.length!==1||!sha(pins[0].sha256)||pins[0].ref!=='sha256:'+pins[0].sha256)deny('CUSTOMER_PRODUCTION_SCIENCE_SOILGRID_SELECTION_INVALID');
    if(!publicSourceConfigured())return null;
    const boundary=await readBoundary(sc),publicSelection=publicSelectionFor(a,boundary);if(!publicSelection)return null;
    const assertCurrent=()=>{assertAuthority(a);const current=publicSelectionFor(a,boundary);if(!current||digest(current)!==digest(publicSelection))deny();};
    assertCurrent();return {inputs:{},selection:[pins[0]],assertCurrent};
   }
   const boundary=await readBoundary(sc);if(!boundary)return null;
   // In the integrated workbench the authorized PG reader owns the site overlay.
   // Keep the independent public soil grant and the boundary recheck here.
   const auto=siteFromWorkbench?{inputs:{},selection:[]}:buildGeoxProductionScienceSiteContextV1({scope:sc,season_id:p.payload.season_id,crop_code:p.payload.crop_code,product_type:evidence.product_type,boundary,issued_at:evidence.decision_cutoff});
   let regionalSoilContext=null,soilGridPin=null,publicSelection=null;
   if(publicSourceConfigured()&&readRegionalSoilGrid){
    publicSelection=publicSelectionFor(a,boundary);
    if(publicSelection){regionalSoilContext=await readRegionalSoilGrid(a,p,boundary);if(regionalSoilContext)soilGridPin=validateRegionalSoilContext(regionalSoilContext,sc,p,evidence,boundary,publicSelection);}
   }
   const latestBoundary=await readBoundary(sc);
   if(!latestBoundary||latestBoundary.boundary_version!==boundary.boundary_version||latestBoundary.boundary_sha256!==boundary.boundary_sha256||latestBoundary.geometry_sha256!==boundary.geometry_sha256||digest(latestBoundary.region_hint??null)!==digest(boundary.region_hint??null))deny(publicSelection?'CUSTOMER_PRODUCTION_SCIENCE_SOILGRID_BOUNDARY_CHANGED':'CUSTOMER_PRODUCTION_SCIENCE_BOUNDARY_CHANGED');
   if(publicSelection){const latestSelection=publicSelectionFor(a,latestBoundary);if(!latestSelection||digest(latestSelection)!==digest(publicSelection))deny('CUSTOMER_PRODUCTION_SCIENCE_SOILGRID_BOUNDARY_CHANGED');}
   if(siteFromWorkbench&&!soilGridPin){assertAuthority(a);if(pick(a,p,mode,selection).g)deny();return null;}
   const resolvedSelection=[...auto.selection,...(soilGridPin?[soilGridPin]:[])];
   const assertCurrent=()=>{assertAuthority(a);if(pick(a,p,mode,selection).g)deny();};
   assertCurrent();
   return {inputs:{...auto.inputs,...(regionalSoilContext?{regional_soil_context:regionalSoilContext}:{})},selection:resolvedSelection,assertCurrent};
  }
  const checkBoundary=async()=>{
   if(mode==='REPLAY')return null;
   const b=await readBoundary(sc);
   if(!b||b.boundary_sha256!==g.boundary_sha256||b.boundary_version!==g.boundary_version)deny();
   return b;
  };
  let regionalPublicSelection=null,regionalPublicBoundary=null,regionalPublicRequired=false;
  let soilGridPin=null,regionalSoilContext=null;
  const assertCurrent=()=>{
   assertAuthority(a);
   const current=pick(a,p,mode,selection).g;
   if(!current||JSON.stringify(current)!==JSON.stringify(g))deny();
   if(current.sowing_review&&(current.sowing_review.status!=='ACTIVE'||Date.parse(current.sowing_review.valid_until)<=clock()))deny('CUSTOMER_PRODUCTION_SCIENCE_REVIEW_USE_DENIED');
   const bytes=readBundle(g.source_sha256);
   if(!bytes||bytes.length<1||bytes.length>262144||hash(bytes)!==g.source_sha256)deny();
   if(regionalPublicRequired){
    const currentPublic=publicSelectionFor(a,regionalPublicBoundary);
    if(!currentPublic||digest(currentPublic)!==digest(regionalPublicSelection))deny();
   }
  };
  const boundary=await checkBoundary();assertCurrent();
  const bytes=readBundle(g.source_sha256);
  if(!bytes||hash(bytes)!==g.source_sha256)deny();
  let bundle;try{bundle=JSON.parse(bytes.toString('utf8'));}catch{deny();}
  if(!exactKeys(bundle,['scope','season_id','boundary_sha256','boundary_version','inputs','selection'])||!exactKeys(bundle.scope,Object.keys(sc))||!Object.entries(sc).every(([k,v])=>bundle.scope[k]===v)||bundle.season_id!==p.payload.season_id||bundle.boundary_sha256!==g.boundary_sha256||bundle.boundary_version!==g.boundary_version||!isRecord(bundle.inputs)||!Array.isArray(bundle.selection)||
     Object.keys(bundle.inputs).some(k=>!['sowing','nitrogen','phosphorus_potassium'].includes(k))||
     JSON.stringify(bundle.inputs).includes('ISOLATED_FIXTURE'))deny();
  // Irrigation remains on the existing exact MCFT-pair path; no aggregate
  // forecast, satellite mean, historical fixture or weather display substitutes.
  const refs=[];
  const add=(role,x)=>{
   if(x==null)return;
   if(!isRecord(x)||!exactKeys(x.scope,Object.keys(sc))||!Object.entries(sc).every(([k,v])=>x.scope[k]===v)||
      x.season_id!==p.payload.season_id||typeof x.fact_id!=='string'||!new RegExp('^'+id+'$').test(x.fact_id??'')||!sha(x.content_sha256)||
      !time(x.issued_at)||x.issued_at>evidence.decision_cutoff)deny();
   refs.push({role,ref:x.fact_id,sha256:x.content_sha256});
  };
  if(g.sowing_review&&!isRecord(bundle.inputs.sowing))deny('CUSTOMER_PRODUCTION_SCIENCE_REVIEW_USE_DENIED');
  const groups={sowing:['site','seed_quality','conditions','reviewed_reference','population_reference'],nitrogen:['site','history','soil','credits','stage','fertilizer'],phosphorus_potassium:['site','soil','inputs','grain_analysis','p_fertilizer']};
  for(const [group,keys] of Object.entries(groups)){
   const value=bundle.inputs[group];if(value===undefined)continue;
   if(!isRecord(value)||Object.keys(value).some(k=>!keys.includes(k)))deny();
   // The independent retained TEST_ONLY bundle can carry a second-crop
   // reference without a grain-maize PDF review grant. This is an exact
   // retained benchmark reference, not a new source-use or action grant.
   if(group==='sowing'&&Object.hasOwn(value,'population_reference')){
    const r=value.population_reference;
    if(g.sowing_review||Object.hasOwn(value,'reviewed_reference')||p.payload.crop_code!=='SOYBEAN'||
     p.payload.crop_skill_snapshot?.production_science_adapter!=='SOYBEAN_ESTABLISHMENT_RETAINED_REFERENCE_V1'||
     !isRecord(r)||r.schema!=='GEOX_RETAINED_SOYBEAN_ESTABLISHMENT_REFERENCE_V1'||r.source_use!=='INTERNAL_TEST_ONLY_RETAINED_RESEARCH_REFERENCE_NOT_COMMERCIAL'||
     r.test_only!==true||r.production_eligible!==false||r.action_authority!==false)deny('CUSTOMER_PRODUCTION_SCIENCE_SOYBEAN_REFERENCE_USE_DENIED');
    const {content_sha256,...entry}=r;if(digest(entry)!==content_sha256)deny('CUSTOMER_PRODUCTION_SCIENCE_SOYBEAN_REFERENCE_USE_DENIED');
   }
   // Only the exact independently approved retained bundle can supply this input.
   if(group==='sowing'&&(Object.hasOwn(value,'reviewed_reference')||g.sowing_review)){
    const r=value.reviewed_reference,q=g.sowing_review;
    if(!q||q.status!=='ACTIVE'||Date.parse(q.valid_until)<=clock())deny('CUSTOMER_PRODUCTION_SCIENCE_REVIEW_USE_DENIED');
    if(!isRecord(r)||r.schema!=='GEOX_REVIEWED_CUSTOMER_SOWING_V1'||r.review_ref!==q.review_ref||
       r.original_sha256!==q.original_sha256||r.content_sha256!==q.reviewed_reference_sha256||
       !isRecord(value.site)||value.site.source_catalog_version!=null||
       r.season_start_date!==value.site.season_start_date||r.season_end_date!==value.site.season_end_date)deny();
    const {content_sha256,...entry}=r;if(digest(entry)!==content_sha256)deny();
   }
   for(const k of keys){
    if(k==='conditions'){
     const rows=value[k]??[];if(!Array.isArray(rows)||rows.length>72||rows.some(x=>!x||x.evidence_kind!=='FIELD_FORECAST'))deny();
     rows.forEach((x,i)=>add(group+'.conditions.'+i,x));
    }else add(group+'.'+k,value[k]);
   }
  }
  if(!refs.length||bundle.selection.length!==refs.length||refs.some(r=>bundle.selection.filter(x=>exactKeys(x,['role','ref','sha256'])&&x.role===r.role&&x.ref===r.ref&&x.sha256===r.sha256).length!==1))deny();
  const siteRegions=Object.entries(bundle.inputs).flatMap(([group,value])=>{
   if(!isRecord(value)||value.site==null)return [];
   if(!isRecord(value.site)||typeof value.site.region!=='string'||!value.site.region.trim())deny('CUSTOMER_PRODUCTION_SCIENCE_REGION_UNRESOLVED');
   return [value.site.region];
  });
  let regionPin=null;
  if(mode==='REPLAY'){
   const pins=(selection??[]).filter(x=>x?.role===regionRole);
   if(pins.length>1)deny('CUSTOMER_PRODUCTION_SCIENCE_REGION_SELECTION_INVALID');
   if(pins.length===1){
    const country=/^country:([A-Z]{2})$/.exec(String(pins[0].ref??''))?.[1];
    if(!country||!sha(pins[0].sha256)||siteRegions.some(r=>r!==country))deny('CUSTOMER_PRODUCTION_SCIENCE_REGION_MISMATCH');
    regionPin=pins[0];
   }
   // Legacy Basis replay without a region pin remains byte-for-byte replayable;
   // new captures below always pin country-level applicability.
  }else if(siteRegions.length){
   const hint=boundary?.region_hint;
   if(!isRecord(hint)||! /^[A-Z]{2}$/.test(hint.country_code??'')||!sha(hint.source_sha256)||
      hint.semantics!=='COARSE_REGION_ROUTING_HINT_NOT_JURISDICTION_OR_AGRONOMIC_APPLICABILITY'||
      hint.scientific_qualification!=='NOT_ESTABLISHED'||hint.action_authority!==false)
    deny('CUSTOMER_PRODUCTION_SCIENCE_REGION_UNRESOLVED');
   if(siteRegions.some(r=>! /^[A-Z]{2}$/.test(r)))deny('CUSTOMER_PRODUCTION_SCIENCE_SUBNATIONAL_REGION_NOT_VERIFIED');
   if(siteRegions.some(r=>r!==hint.country_code))deny('CUSTOMER_PRODUCTION_SCIENCE_REGION_MISMATCH');
   regionPin={role:regionRole,ref:'country:'+hint.country_code,sha256:hint.source_sha256};
  }
  if(mode==='REPLAY'){
   const pins=(selection??[]).filter(x=>x?.role===soilGridRole);
   if(pins.length>1)deny('CUSTOMER_PRODUCTION_SCIENCE_SOILGRID_SELECTION_INVALID');
   if(pins.length===1){
    if(!sha(pins[0].sha256)||pins[0].ref!=='sha256:'+pins[0].sha256)deny('CUSTOMER_PRODUCTION_SCIENCE_SOILGRID_SELECTION_INVALID');
    soilGridPin=pins[0];
    if(!publicSourceConfigured()||typeof readBoundary!=='function')deny();
    regionalPublicBoundary=await readBoundary(sc);
    regionalPublicSelection=publicSelectionFor(a,regionalPublicBoundary);
    if(!regionalPublicSelection)deny();
    regionalPublicRequired=true;
   }
  }else if(readRegionalSoilGrid&&boundary&&publicSourceConfigured()){
   regionalPublicBoundary=boundary;
   regionalPublicSelection=publicSelectionFor(a,boundary);
   if(regionalPublicSelection){
    regionalPublicRequired=true;
    regionalSoilContext=await readRegionalSoilGrid(a,p,boundary);
    if(regionalSoilContext)soilGridPin=validateRegionalSoilContext(regionalSoilContext,sc,p,evidence,boundary,regionalPublicSelection);
   }
  }
  const resolvedSelection=[{role:bundleRole,ref:'sha256:'+g.source_sha256,sha256:g.source_sha256},
   {role:boundaryRole,ref:'boundary:'+g.boundary_version,sha256:g.boundary_sha256},
   ...(regionPin?[regionPin]:[]),...(soilGridPin?[soilGridPin]:[]),...refs];
  if(mode==='REPLAY'&&digest(resolvedSelection)!==digest(selection))deny();
  const latestBoundary=await checkBoundary();
  if(mode!=='REPLAY'&&regionPin&&(!latestBoundary?.region_hint||
     latestBoundary.region_hint.country_code!==regionPin.ref.slice('country:'.length)||
     latestBoundary.region_hint.source_sha256!==regionPin.sha256))deny('CUSTOMER_PRODUCTION_SCIENCE_REGION_CHANGED');
  if(mode!=='REPLAY'&&soilGridPin&&(!regionalSoilContext||
     regionalSoilContext.boundary_sha256!==latestBoundary?.boundary_sha256||
     regionalSoilContext.boundary_version!==latestBoundary?.boundary_version))deny('CUSTOMER_PRODUCTION_SCIENCE_SOILGRID_BOUNDARY_CHANGED');
  assertCurrent();
  return {inputs:{...bundle.inputs,...(regionalSoilContext?{regional_soil_context:regionalSoilContext}:{})},selection:resolvedSelection,assertCurrent};
 };
}
export function customerWorkspaceDirectory(readPolicy,profile,fieldExists,clock=Date.now,setup=null){
 const load=async a=>{
  if(!a||a.issuer!==issuer||a.subject!==profile.subject||a.principal_kind!=='HUMAN'||a.membership_status!=='ACTIVE'||a.mapping_version!=='fdw-local-mapping-v1'||!same(a.canonical_tenant_ref,profile.tenantRef)||!same(a.membership_ref,profile.membershipRef))return null;
  const p=readPolicy(),binding=customerWorkspaceProfile(p,profile.subject),now=clock();
  if(binding.farm_name!==profile.farm_name||binding.second_field_id!==profile.second_field_id||p.status!=='ACTIVE'||Date.parse(p.expires_at)<=now)return null;
  const common={status:'ACTIVE',issuer,subject:profile.subject,canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,mapping_version:a.mapping_version,source_ref:{issuer:'urn:geox:local-owner:customer-workspace',id:p.approval_ref,version:String(p.revision)+':'+hash(JSON.stringify(p))},checked_at:new Date(now).toISOString(),valid_until:new Date(Math.min(now+15000,Date.parse(p.expires_at))).toISOString()};

  const fs=p.r2_farm_scope;
  const active=fs?.status==='ACTIVE'&&Date.parse(fs.valid_until)>now;
  const registered=active&&setup?await setup.relation(profile.scope):null;
  return {p,common,farm:active&&(!setup||registered)?fs:null,registered,additional:registered?liveAdditionalFieldRows(p,binding,now).filter(x=>profile.additional_field_ids?.includes(x.field_id)):[]};
 };
 const current=async(a,d)=>{const n=await load(a);return n&&same(n.common.source_ref,d.common.source_ref)&&n.registered?.ref.version===d.registered?.ref.version?n:null;};
 const allowed=(d,fid,action)=>{
  if(fid===profile.field_id)return historyActions.includes(action)?!!customerHistoryCurrent(d.p,clock())?.actions.includes(action):d.p.field_grants.includes(action);
  const extra=d.additional.find(x=>x.field_id===fid);
  if(extra)return clock()<Date.parse(extra.valid_until)&&(action==='READ_FIELD_GEOMETRY'||action==='READ_FIELD_PROGRAM'||
    action==='WRITE_FIELD_PROGRAM'&&profile.additional_plan_write_ids?.includes(fid)&&additionalPlanWriteCurrent(d.p,extra,clock())||
    action==='CREATE_PLANNED_SEASON'&&(profile.additional_first_season_ids?.includes(fid)&&additionalFirstSeasonCurrent(d.p,extra,clock())||additionalNextSeasonCurrent(d.p,extra,clock()))||
    action==='UPDATE_FIELD'&&profile.additional_boundary_write_ids?.includes(fid)&&additionalBoundaryWriteCurrent(d.p,extra,clock())||
    ['READ_FIELD_WORK_RECORD','WRITE_FIELD_WORK_RECORD'].includes(action)&&profile.additional_work_ids?.includes(fid)&&additionalWorkCurrent(d.p,extra,clock())||
    additionalScienceActions.includes(action)&&profile.additional_science_ids?.includes(fid)&&additionalScienceCurrent(d.p,extra,clock())||
    additionalResourceActions.includes(action)&&profile.additional_resource_ids?.includes(fid)&&additionalResourceCurrent(d.p,extra,clock())||
    historyActions.includes(action)&&additionalHistoryCurrent(d.p,extra,clock())?.actions.includes(action)||
    additionalSoilActions.includes(action)&&additionalSoilCurrent(d.p,extra,clock()));
  const row=d.farm?.second_access;
  if(fid!==profile.second_field_id||row?.status!=='ACTIVE'||Date.parse(row.valid_until)<=clock())return false;
  if(!setup)return row.actions.includes(action);
  if(!d.registered?.value.second_read||!row.actions.includes('READ_FIELD_GEOMETRY'))return false;
  if(action==='READ_FIELD_GEOMETRY'||action==='READ_FIELD_PROGRAM'||action==='READ_DECISION_BASIS')return row.actions.includes(action);
  if(testFarmScienceActions.has(action))return row.actions.includes(action)&&d.p.field_grants.includes(action)&&
    (action==='READ_PRODUCTION_INPUTS'||d.registered.value.second_initial_write===true);

  return d.registered.value.second_initial_write===true&&['WRITE_FIELD_PROGRAM','CREATE_PLANNED_SEASON'].includes(action)&&d.p.field_grants.includes(action);
 };
 const grant=(d,action,field_id)=>{
  const baseGrant={...d.common,...profile.scope,actor_id:'fdw_'+profile.subject,field_id,action};
  const h=field_id===profile.field_id&&historyActions.includes(action)?customerHistoryCurrent(d.p,clock()):null;
  if(h)return {...baseGrant,source_ref:{...d.common.source_ref,id:h.approval_ref},
   valid_until:new Date(Math.min(Date.parse(baseGrant.valid_until),Date.parse(h.expires_at))).toISOString()};
  const extra=d.additional.find(x=>x.field_id===field_id);
  if(extra&&historyActions.includes(action)){
   const h=additionalHistoryCurrent(d.p,extra,clock());
   if(!h||!h.actions.includes(action))throw Error('CUSTOMER_ADDITIONAL_FIELD_HISTORY_ACCESS_INVALID');
   return {...baseGrant,source_ref:{...d.common.source_ref,id:h.approval_ref},valid_until:new Date(Math.min(Date.parse(baseGrant.valid_until),Date.parse(extra.valid_until),Date.parse(h.expires_at),Date.parse(d.p.r2_farm_scope.valid_until),Date.parse(d.p.r2_independent_farm_setup.valid_until))).toISOString()};
  }
  if(extra){const write=action==='WRITE_FIELD_PROGRAM'?extra.plan_write:action==='UPDATE_FIELD'?extra.boundary_write:action==='CREATE_PLANNED_SEASON'?(additionalNextSeasonCurrent(d.p,extra,clock())?extra.next_season_write:extra.first_season_write):['READ_FIELD_WORK_RECORD','WRITE_FIELD_WORK_RECORD'].includes(action)?extra.work_access:additionalScienceActions.includes(action)?extra.science_access:additionalResourceActions.includes(action)?extra.resource_access:additionalSoilActions.includes(action)?extra.soil_access:null;
   return {...baseGrant,source_ref:{...d.common.source_ref,id:write?.approval_ref??extra.approval_ref},
    valid_until:new Date(Math.min(Date.parse(baseGrant.valid_until),Date.parse(extra.valid_until),
     Date.parse(d.p.r2_farm_scope.valid_until),Date.parse(d.p.r2_independent_farm_setup.valid_until),write?Date.parse(write.valid_until):Infinity)).toISOString()};}
  const row=profile.second_field_id&&field_id===profile.second_field_id&&d.farm?.second_access;
  return !row?baseGrant:{...baseGrant,source_ref:{...d.common.source_ref,id:row.approval_ref,version:d.common.source_ref.version+(d.registered?':'+d.registered.ref.version:'')},
    valid_until:new Date(Math.min(Date.parse(baseGrant.valid_until),Date.parse(row.valid_until),Date.parse(d.farm.valid_until))).toISOString()};
 };
 const listCandidates=d=>[profile.field_id,...(d.farm&&profile.second_field_id?[profile.second_field_id]:[]),...d.additional.map(x=>x.field_id)];
 return {
  async resolveLandGrant({assertion,field_id,action}){
   const d=await load(assertion);if(!d)return null;
   if(action==='CREATE_FIELD'){
    if(field_id!==null||d.p.create_status!=='ACTIVE')return null;
    let target=profile.field_id;
    if(await fieldExists(target)){
     const policy=d.p.r2_independent_farm_setup;
     if(!setup||!profile.second_field_id||policy?.status!=='ACTIVE'||Date.parse(policy.valid_until)<=clock()||
        !policy.actions.includes('CONFIRM_FARM_DIRECTORY'))return null;
     if(!await fieldExists(profile.second_field_id))target=profile.second_field_id;
     else{
      if(!d.registered)return null;
      const slots=d.additional.filter(row=>profile.additional_registration_ids?.includes(row.field_id)&&additionalRegistrationCurrent(d.p,row,clock()));
      target=null;
      for(const row of slots)if(!await fieldExists(row.field_id)){target=row.field_id;break;}
      if(!target)return null;
     }
    }
    const n=await current(assertion,d);
    if(!n||n.p.create_status!=='ACTIVE')return null;
    const g={...grant(n,action,null),create_target_field_id:target};
    if(target===profile.field_id||target===profile.second_field_id)return g;
    const row=n.additional.find(x=>x.field_id===target);
    if(!n.registered||!additionalRegistrationCurrent(n.p,row,clock()))return null;
    return {...g,source_ref:{...g.source_ref,id:row.registration.approval_ref},
     valid_until:new Date(Math.min(Date.parse(g.valid_until),Date.parse(row.registration.valid_until),Date.parse(row.valid_until),
       Date.parse(n.p.r2_farm_scope.valid_until),Date.parse(n.p.r2_independent_farm_setup.valid_until))).toISOString()};
   }
   if(!allowed(d,field_id,action)||!await fieldExists(field_id))return null;
   const n=await current(assertion,d);return n&&allowed(n,field_id,action)?grant(n,action,field_id):null;
  },
  async resolveLandInventory({assertion}){
   const d=await load(assertion);if(!d)return null;
   const geometries=listCandidates(d).filter(fid=>allowed(d,fid,'READ_FIELD_GEOMETRY'));
   const visible=(await Promise.all(geometries.map(async fid=>await fieldExists(fid)?fid:null))).filter(Boolean);
   const n=await current(assertion,d);if(!n)return null;
   return {...n.common,purpose:'LIST_MANAGED_FIELDS',grants:visible.filter(fid=>allowed(n,fid,'READ_FIELD_GEOMETRY')).map(fid=>grant(n,'READ_FIELD_GEOMETRY',fid))};
  },
  ...(profile.second_field_id?{async resolveFarmScope({assertion,anchor_field_id}){
   const d=await load(assertion);if(!d?.farm||!d.farm.field_ids.includes(anchor_field_id)||!allowed(d,anchor_field_id,'READ_FIELD_GEOMETRY'))return null;
   const ids=(await Promise.all(d.farm.field_ids.map(async fid=>await fieldExists(fid)?fid:null))).filter(Boolean);
   // The fixed two-field stock source is not authoritative over any other registered field,
   // even if the field is not visible to this manager or its former grant was removed.
   const extraRegistered=setup?.hasOtherRegisteredField?
     await setup.hasOtherRegisteredField(profile.scope):
     (await Promise.all((profile.additional_field_ids??[]).map(fid=>fieldExists(fid)))).some(Boolean);
   const n=await current(assertion,d);if(!n?.farm||!ids.includes(anchor_field_id)||!allowed(n,anchor_field_id,'READ_FIELD_GEOMETRY'))return null;
   return {...n.common,purpose:'MANAGER_FARM_SCOPE',farm_id:n.farm.farm_id,tenant_id:profile.scope.tenant_id,
    source_ref:{issuer:n.common.source_ref.issuer,id:n.registered?.ref.id??n.farm.approval_ref,version:n.farm.revision+':'+digest([n.farm,n.registered?.ref.version??null])},
    valid_until:new Date(Math.min(Date.parse(n.common.valid_until),Date.parse(n.farm.valid_until))).toISOString(),
    coverage:ids.length===n.farm.field_ids.length&&!extraRegistered?'COMPLETE':'PARTIAL',fields:ids.map(field_id=>({...profile.scope,field_id}))};
  }}:{})
 };
}
export function customerWorkspaceCreateBodyAllowed(body,profile){
 return !!body&&typeof body==='object'&&!Array.isArray(body)&&Object.keys(body).every(k=>['field_id','name','area_ha'].includes(k))&&(!Object.hasOwn(body,'field_id')||body.field_id===profile.field_id||profile.additional_registration_ids?.includes(body.field_id)===true);
}
// The independent manager's O5 GET carries its saved fact in the query.
// Recognize that one business read without enabling queries on other routes.
function customerProductionPlanRead(method,path,fid){
 if(method!=='GET'||path.length>640)return false;
 const [pathname,query,...rest]=path.split('?');
 const prefix=base+'/'+fid+'/programs/';
 const identifier=new RegExp('^'+id+'$');
 if(rest.length||!query||!pathname.startsWith(prefix)||!identifier.test(pathname.slice(prefix.length)))return false;
 const params=new Map();
 for(const entry of query.split('&')){
  const [key,value,...extra]=entry.split('=');
  if(extra.length||!value||params.has(key))return false;
  if(key==='view'){if(value!=='production-plan')return false;}
  else if(key==='resource_anchor_field_id'){if(value!==fid)return false;}
  else if(key==='fact_id'||key==='history_season_id'||key==='scenario_candidate_id'||key==='scenario_basis_fact_id'){if(!identifier.test(value))return false;}
  else if(key==='scenario_start'||key==='scenario_end'){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)return false;
  }
  else return false;
  params.set(key,value);
 }
 const scenarioKeys=['scenario_candidate_id','scenario_basis_fact_id','scenario_start','scenario_end'];
 if(scenarioKeys.some(k=>params.has(k))&&(!scenarioKeys.every(k=>params.has(k))||params.get('scenario_start')>params.get('scenario_end')))return false;
 return params.has('view')&&params.has('fact_id');
}
// Customer MCFT reads admit only the current route's exact field and bounded
// pagination syntax. This is routing, not authority: the existing server
// reads independently require valid source/display grants.
export function customerMcftReadRoute(method,path,fid){
 if(method!=='GET'||typeof path!=='string'||!customerFieldPattern.test(fid)||path.length>4400||/[\x00-\x20#%\\]/.test(path))return false;
 const stem=base+'/'+fid;
 if(path===stem+'/historical-forecast'||path===stem+'/customer-native-twin')return true;
 if(path===stem+'/observations')return true;
 const q=path.startsWith(stem+'/observations?')?path.slice((stem+'/observations?').length):null;
 return q!==null&&/^limit=(?:[1-9]|[1-9][0-9]|100)(?:&cursor=[A-Za-z0-9_-]{1,4000}\.[A-Za-z0-9_-]{43})?$/.test(q);
}
export function customerWorkspaceRoute(method,path,fid){
 if(typeof path!=='string'||!/^field_customer_[a-f0-9]{32}$/.test(fid)||/[\x00-\x20#%\\]/.test(path))return false;
 if(customerMcftReadRoute(method,path,fid))return true;
 if(path.includes('?'))return customerProductionPlanRead(method,path,fid);
 if(path===base)return method==='GET'||method==='POST';
 const m=base+'/'+fid,soilPath='/api/v1/fields/'+fid+'/soil-documents';
 if(path===m)return method==='PUT';
 const suffix=path.startsWith(m+'/')?path.slice(m.length+1):null;
 if(suffix!==null&&new RegExp('^programs/'+id+'/autonomous-trial$').test(suffix))return method==='GET'||method==='POST';
 if(suffix!==null&&new RegExp('^programs/'+id+'/versions/'+id+'/sowing-note$').test(suffix))return method==='GET'||method==='POST';
 if(suffix!==null&&/^(?:geometry|resources|recorded-context|weather-context|work-records|asset-archive|shared-resources|programs|decision-bases|crop-reviews)(?:\/|$)/.test(suffix))return managerRoute(method,base+'/'+field+'/'+suffix,true);
 if(path===soilPath||path.startsWith(soilPath+'/'))return managerRoute(method,'/api/v1/fields/'+field+'/soil-documents'+path.slice(soilPath.length),true);
 if(path.startsWith(m+'/historical-production/'))return managerRoute(method,base+'/'+field+path.slice(m.length),true);
 if(path.startsWith(m+'/seasons/'))return managerRoute(method,base+'/'+field+path.slice(m.length),true);
 return false;
}
