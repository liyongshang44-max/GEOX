// Internal composition only: no Manager-to-AO-ACT credential conversion or public route.
import type {PoolClient} from 'pg';
import type {ManagerAuthorizerV1,ManagerAuthorityV1} from '../../auth/manager_authority_v1.js';
import type {AoActAuthContextV0} from '../../auth/ao_act_authz_v0.js';
import {isScopeAllowedForRoleV1} from '../auth/roles.js';
import {loadManagerConfirmedSoilReportV1,type ManagerSoilReportSelectionV1} from '../field/manager_confirmed_soil_report_v1.js';
import {readSamplingReportLinkV1} from './sampling_report_link_v1.js';

type Refs=Parameters<typeof readSamplingReportLinkV1>[2];
const keys=['tenant_id','project_id','group_id'] as const;
function need(ok:unknown,code:string):asserts ok{if(!ok)throw new Error(code);}

// c is the caller's existing transaction. The report loader uses FOR SHARE;
// do not start a new transaction here. Both authorities must be current before
// and after reading. readSamplingAuthority must re-authorize the actual native
// caller (not a Manager grant translated into an AO-ACT context).
export async function readSamplingReportLinkFromPgV1(c:PoolClient,authority:ManagerAuthorizerV1,soil:ManagerAuthorityV1,readSamplingAuthority:()=>AoActAuthContextV0|null,selection:ManagerSoilReportSelectionV1,refs:Refs){
 const field=soil.field_id??'';
 need(field&&soil.action==='READ_SOIL_DOCUMENT','SAMPLING_LINK_REPORT_AUTHORITY');
 let nativeIdentity:string|undefined;
 function check(){
  authority.assertCurrent(soil,field,'READ_SOIL_DOCUMENT');
  const native=readSamplingAuthority();
  need(native&&native.role!=='admin'&&native.scopes.includes('fields.read')&&isScopeAllowedForRoleV1(native.role,'fields.read')&&native.allowed_field_ids.includes(field)&&native.actor_id===soil.actor_id&&keys.every(k=>native[k]===soil[k]),'SAMPLING_LINK_NATIVE_READ_AUTHORITY');
  need(typeof native.token_id==='string'&&native.token_id.length>0,'SAMPLING_LINK_NATIVE_READ_AUTHORITY');
  if(nativeIdentity===undefined)nativeIdentity=native.token_id;
  else need(nativeIdentity===native.token_id,'SAMPLING_LINK_NATIVE_READ_AUTHORITY');
 }
 check();
 const scope={tenant_id:soil.tenant_id,project_id:soil.project_id,group_id:soil.group_id,field_id:field};
 const report=await loadManagerConfirmedSoilReportV1(c,soil,selection,true);
 const result=await readSamplingReportLinkV1(scope,{...report.metadata,original_bytes:report.original_bytes,candidates:report.candidates},refs,async(id,type)=>{
  check();
  // A lab has no direct scope: resolve its exact receipt, never a business-key/latest join.
  let condition:string;
  if(type==='field_soil_document_uploaded_p2_v1'||type==='field_soil_document_confirmed_p2_v1'){
   condition="f.record_json#>>'{entity,tenant_id}'=$3 AND f.record_json#>>'{entity,project_id}'=$4 AND f.record_json#>>'{entity,group_id}'=$5 AND f.record_json#>>'{entity,field_id}'=$6";
  }else if(type==='sampling_plan_v1'||type==='sample_receipt_v1'){
   condition="f.record_json->>'tenant_id'=$3 AND f.record_json->>'project_id'=$4 AND f.record_json->>'group_id'=$5 AND f.record_json->>'field_id'=$6";
  }else if(type==='lab_result_import_v1'||type==='sampling_acceptance_v1'){
   condition="EXISTS (SELECT 1 FROM public.facts r WHERE r.fact_id=f.record_json->>'receipt_fact_id' AND r.record_json->>'type'='sample_receipt_v1' AND r.source='api_v1_sampling' AND r.record_json->>'tenant_id'=$3 AND r.record_json->>'project_id'=$4 AND r.record_json->>'group_id'=$5 AND r.record_json->>'field_id'=$6)";
  }else throw new Error('SAMPLING_LINK_FACT_TYPE');
  const rows=(await c.query("SELECT f.fact_id,f.source,f.record_json FROM public.facts f WHERE f.fact_id=$1 AND f.record_json->>'type'=$2 AND "+condition+" LIMIT 2",[id,type,scope.tenant_id,scope.project_id,scope.group_id,scope.field_id])).rows;
  return rows.length===1?rows[0]:null;
 });
 check();
 return result;
}
