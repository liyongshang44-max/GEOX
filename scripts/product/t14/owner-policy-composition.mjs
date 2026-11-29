// Runtime composition from the already admitted local Owner policy. No env switch,
// credential minting, default scope or permission creation. The policy is reread.
import {createHash} from 'node:crypto';
const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const keys=['tenant_id','project_id','group_id','field_id','season_id','zone_id'];
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
export function createOwnerPolicyNativeTwinComposition({readPolicy,readApi,subject,clock=Date.now}){
 if(typeof readPolicy!=='function'||typeof readApi?.readCustomerNative!=='function'||!subject)throw Error('T14_TRUSTED_COMPOSITION_REQUIRED');
 return {readApi,isCurrent(g){return g.policy_sha256===sha(readPolicy());},async resolveGrant({authority:a,request_sha256}){
  const p=readPolicy(),g=p.customer_native_twin_display,now=clock();
  // Existing Owner policy validation and subject binding are prerequisites in
  // manager-local. This distinct explicit entry never inherits land permission.
  if(p.subject!==subject||p.decision!=='AUTHORIZE_BOUNDED_MANAGER_INTEGRATION'||p.phase!=='FIELD'||!g||g.decision!=='AUTHORIZE_TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY'||g.status!=='ACTIVE'||g.test_only!==true||g.production_authorized!==false)return null;
  if(!id(g.approval_ref)||!keys.every(k=>id(g.scope?.[k]))||!['tenant_id','project_id','group_id','field_id'].every(k=>g.scope[k]===a[k])||g.actor_id!==a.actor_id||g.mapping_version!==a.mapping_version||!/^test:[A-Za-z0-9_.:-]{8,160}$/.test(g.runtime_chain_id))return null;
  const start=Date.parse(g.valid_from),end=Date.parse(g.valid_until);
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>now||end<=now||a.valid_until_ms<=now)return null;
  return {permission:'TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY',request_sha256,approval_ref:g.approval_ref,scope:structuredClone(g.scope),runtime_chain_id:g.runtime_chain_id,checked_at:new Date(now).toISOString(),valid_until:new Date(Math.min(now+15000,end,a.valid_until_ms)).toISOString(),policy_sha256:sha(p)};
 }};
}
