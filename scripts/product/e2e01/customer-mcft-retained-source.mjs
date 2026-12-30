// Composition of existing retained MCFT readers from the fixed native
// launcher's independently verified source bindings. No policy creation,
// provider acquisition, model execution, SQL writer, or new manager route.
import {isDeepStrictEqual} from 'node:util';
import {customerWorkspaceProfile,hash} from './contract.mjs';
import {admitCustomerMcftDisplayV1} from './customer-mcft-display.mjs';
import {PostgresMcftFieldTwinReadApiV1} from '../../../apps/server/src/services/mcft_field_twin_read_api_v1.ts';
const keys=['tenant_id','project_id','group_id','field_id'];
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const fn=v=>typeof v==='function';
const sameScope=(a,b)=>!!a&&!!b&&keys.every(k=>a[k]===b[k]);
const require=v=>{if(!v)throw Error('CUSTOMER_NATIVE_MCFT_RETAINED_SOURCE_REQUIRED');};

export function createCustomerRetainedMcftDisplayV1({testOnly,config,profile,readConfig,readPolicy,source,clock=Date.now}={}){
 if(source===undefined)return undefined;
 require(testOnly===true&&config?.customerWorkspace==='TEST_ONLY'&&config.r2DecisionWorkbench==='TEST_ONLY'&&config.subject===profile?.subject&&
  fn(readConfig)&&fn(readPolicy)&&fn(clock)&&source?.mode==='TEST_ONLY'&&Object.keys(source).every(k=>['mode','observationHistory','historicalForecast','customerNativeTwin'].includes(k)));
 const {observationHistory:o,historicalForecast:f,customerNativeTwin:n}=source;
 require(o!==undefined||f!==undefined||n!==undefined);
 const initial={subject:config.subject,ownerPolicy:config.ownerPolicy,fdwKit:config.fdwKit,customerWorkspace:config.customerWorkspace,r2DecisionWorkbench:config.r2DecisionWorkbench};
 const expected={...profile.scope,field_id:profile.field_id};
 const live=()=>{
  try{
   const c=readConfig(),p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock(),until=Date.parse(p.expires_at);
   if(!Object.entries(initial).every(([k,v])=>c?.[k]===v)||!isDeepStrictEqual(fresh.scope,profile.scope)||fresh.field_id!==profile.field_id||
    fresh.farm_name!==profile.farm_name||!isDeepStrictEqual(fresh.organizationRef,profile.organizationRef)||p.status!=='ACTIVE'||
    !p.field_grants.includes('READ_FIELD_GEOMETRY')||!Number.isFinite(now)||!Number.isFinite(until)||until<=now)return null;
   return {p,now,until,version:String(p.revision)+':'+hash(JSON.stringify(p))};
  }catch{return null;}
 };
 const bound=a=>{
  const c=live();
  return c&&sameScope(a,expected)&&a.action==='READ_FIELD_GEOMETRY'&&a.actor_id==='fdw_'+profile.subject&&a.mapping_version==='fdw-local-mapping-v1'&&
   a.grant_source_ref?.issuer==='urn:geox:local-owner:customer-workspace'&&a.grant_source_ref.id===c.p.approval_ref&&a.grant_source_ref.version===c.version&&
   Number.isFinite(a.valid_until_ms)&&a.valid_until_ms>c.now?c:null;
 };
 const scoped=g=>sameScope(g,expected)&&id(g.season_id)&&id(g.zone_id);
 const separate=(g,c)=>id(g.approval_ref)&&g.approval_ref!==c.p.approval_ref;
 // Independent source permission may have a different expiry from the land
 // lease; a read is permitted only while BOTH remain live. Do not amend either.
 const expiry=(v,c)=>Number.isFinite(Date.parse(v))&&Math.min(Date.parse(v),c.until)>c.now;
 const guarded=async(a,resolve,valid,missing)=>{
  const before=bound(a);if(!before)return missing;
  // Source errors propagate to the original safe unavailable HTTP path;
  // a failed source lookup is not reliable evidence of an absent grant.
  const grant=structuredClone(await resolve()),after=bound(a);
  return after&&before.version===after.version?valid(grant,after):missing;
 };
 const result={mode:'TEST_ONLY'};
 if(o!==undefined){
  require(typeof o?.cursorSecret==='string'&&o.cursorSecret.length>=32&&fn(o.resolveDisplayGrants));
  result.observationHistory={cursorSecret:o.cursorSecret,resolveDisplayGrants:a=>guarded(a,()=>o.resolveDisplayGrants(a),(g,c)=>{
   if(!Array.isArray(g)||g.length>100)return [];
   return g.filter(v=>scoped(v)&&v.permission==='CANONICAL_OBSERVATION_DISPLAY'&&v.customer_visible===true&&separate(v,c)&&expiry(v.expires_at,c));
  },[])};
 }
 if(f!==undefined){
  require(id(f?.sourceId)&&id(f.expectedDatabase)&&id(f.expectedRole)&&fn(f.sourcePool?.connect)&&fn(f.resolveGrant)&&
   (f.resolveResidualGrant===undefined||fn(f.resolveResidualGrant)));
  const matchingRequest=(q,a)=>q?.source_id===f.sourceId&&sameScope(q.scope,a)&&q.scope.actor_id===a.actor_id&&q.scope.mapping_version===a.mapping_version;
  const accept=(g,c,q,permission)=>g&&g.permission===permission&&g.request_sha256===q.request_sha256&&scoped(g.scope)&&separate(g,c)&&expiry(g.valid_until,c)?g:null;
  result.historicalForecast={sourceId:f.sourceId,expectedDatabase:f.expectedDatabase,expectedRole:f.expectedRole,sourcePool:f.sourcePool,
   resolveGrant:(q,a)=>matchingRequest(q,a)?guarded(a,()=>f.resolveGrant(q,a),(g,c)=>accept(g,c,q,'HISTORICAL_MCFT_FORECAST_SCENARIO_DISPLAY'),null):null,
   ...(f.resolveResidualGrant===undefined?{}:{resolveResidualGrant:(q,a)=>matchingRequest(q,a)&&id(q.forecast_approval_ref)?guarded(a,()=>f.resolveResidualGrant(q,a),(g,c)=>{
    const accepted=accept(g,c,q,'HISTORICAL_MCFT_FORECAST_RESIDUAL_DISPLAY');
    return accepted&&accepted.forecast_approval_ref===q.forecast_approval_ref&&accepted.approval_ref!==q.forecast_approval_ref?accepted:null;
   },null):null})};
 }
 if(n!==undefined){
  // The caller supplies an independently admitted retained PG pool and native
  // display authority, not a replacement read implementation. Reuse CAP-07's
  // exact six-key, repeatable-read read-only snapshot and canonical fact checks.
  require(fn(n?.sourcePool?.connect)&&fn(n.resolveGrant)&&fn(n.isCurrent)&&n.readApi===undefined&&n.scenarioAccess===undefined);
  const native=new PostgresMcftFieldTwinReadApiV1(n.sourcePool);
  result.customerNativeTwin={
   readApi:{readCustomerNative:r=>native.readCustomerNative(r)},
   resolveGrant:q=>guarded(q.authority,async()=>{const g=await n.resolveGrant(q);return g&&await n.isCurrent(g)===true?g:null;},(g,c)=>g&&g.permission==='TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY'&&g.request_sha256===q.request_sha256&&
    scoped(g.scope)&&separate(g,c)&&expiry(g.valid_until,c)&&!Object.hasOwn(g,'workspace_policy_version')?{...g,workspace_policy_version:c.version}:null,null),
   async isCurrent(g){
    try{
     const {workspace_policy_version,...original}=g??{},before=live();
     if(!before||workspace_policy_version!==before.version||!scoped(original.scope)||!separate(original,before)||!expiry(original.valid_until,before))return false;
     if(await n.isCurrent(original)!==true)return false;
     const after=live();return !!after&&after.version===workspace_policy_version&&expiry(original.valid_until,after);
    }catch{return false;}
   }
  };
 }
 // Validate the same narrowed config that manager-local consumes. Do not
 // activate any reader at startup or obtain authority from a config value.
 admitCustomerMcftDisplayV1(result);
 return Object.freeze(result);
}
