// Internal, read-only adapter for the pinned ADR pilot-host checkpoint format.
// This is not a public manager endpoint or a permission to replay an ADR write.
// Missing or unverified cache evidence is UNKNOWN, never proof of no commit.
import {createHash} from 'node:crypto';
const sha=v=>createHash('sha256').update(v).digest('hex');
const toWire=x=>Array.isArray(x)?x.map(toWire):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k.replace(/[A-Z]/g,c=>'_'+c.toLowerCase()),toWire(v)])):x;
const coreRef=r=>({kind:r.kind,logicalId:r.logical_id,version:r.version,semanticHash:r.semantic_hash});
const identity=p=>JSON.stringify({principalId:p.principal_id,type:p.type,organizationId:p.organization_id,tenantId:p.tenant_id??null,programIds:[...(p.program_ids??[])].sort()});
export function createPersistedA08ReadbackV1({readCheckpoint,restoreCheckpoint,semanticHash,validateAssessment,digest,snapshotStore}){
 return async prepared=>{
  try{
   if(prepared.operation!=='createApplicabilityAssessment'||prepared.path!=='/v1/applicability-assessments'||typeof prepared.wire_body!=='string'||sha(prepared.wire_body)!==prepared.wire_body_sha256)return null;
   const body=JSON.parse(prepared.wire_body);
   if(body.resource?.contract_version!=='adr.applicability-assessment.v1'||digest(body.principal)!==digest(prepared.principal)||digest(body.authorization_decision_ref)!==digest(prepared.authorization_ref)||digest({operation:prepared.operation,request:{logical_id:body.logical_id,version:body.version,resource:body.resource,idempotency_key:prepared.idempotency_key}})!==prepared.request_sha256)return null;
   const bytes=await readCheckpoint();
   if(!Buffer.isBuffer(bytes))return null;
   const saved=JSON.parse(bytes.toString('utf8'));
   if(saved.schema_version!=='adr.pilot-host-state.v1')return null;
   const {ledger}=restoreCheckpoint(saved.checkpoint);
   const key=semanticHash('AdrPilotTransportIdempotency',{principal:identity(body.principal),operationId:prepared.operation,idempotencyKey:prepared.idempotency_key});
   const found=saved.metadata?.idempotency?.[key];
   const fingerprint=semanticHash('AdrPilotHttpRequest',{operationId:prepared.operation,path:prepared.path,body});
   if(!found||found.requestFingerprint!==fingerprint)return null;
   const response=found.response,r=response?.ref;
   if(r?.kind!=='ApplicabilityAssessment'||r.logical_id!==body.logical_id||r.version!==body.version)return null;
   const validated=validateAssessment({ledger,applicabilityAssessmentRef:coreRef(r),snapshotStore,allowHistorical:true});
   const record=validated.record;
   if(digest(toWire(record.ref))!==digest(r)||digest({...toWire(record.semanticPayload),semantic_hash:record.ref.semanticHash})!==digest(response.resource))return null;
   if(identity(toWire(validated.applicabilityPrincipal))!==identity(body.principal))return null;
   if(digest(toWire(ledger.resolve(coreRef(body.authorization_decision_ref)).ref))!==digest(body.authorization_decision_ref))return null;
   for(const k of ['knowledge_retrieval_result_ref','knowledge_ref','context_manifest_ref'])if(digest(response.resource[k])!==digest(body.resource[k]))return null;
   return {request_sha256:prepared.request_sha256,wire_body_sha256:prepared.wire_body_sha256,idempotency_key:prepared.idempotency_key,response_text:JSON.stringify(response),checkpoint_sha256:sha(bytes)};
  }catch{return null;}
 };
}
