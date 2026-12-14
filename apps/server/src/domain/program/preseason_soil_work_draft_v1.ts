import {createHash} from "node:crypto";

// Internal, side-effect-free adapter. Inputs are resolved by existing scoped
// Program/Basis readers, never deserialized directly from a customer request.
type Scope = {tenant_id:string;project_id:string;group_id:string;field_id:string};
type Program = {fact_id:string;source:string;payload:Scope & {program_id:string;season_id:string;status:string}};
type Basis = {fact_id:string;snapshot:{scope:{[K in keyof Scope]:string|null} & {season_id:string|null;zone_id:string|null}};
  basis:{program_id:string;program_fact_id:string;status:string;authority_state:string;test_only:boolean;action_authority:boolean;production_eligible:boolean;manager_soil_diagnosis?:unknown;manager_soil_report?:unknown}};
const keys=["tenant_id","project_id","group_id","field_id"] as const;
const id=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const label=(v:unknown,max:number):v is string=>typeof v==="string"&&v.length>0&&v.length<=max&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);

// Optional manager-declared preparation dates and resource needs; neither is a
// scientific window, reservation, assignment, or confirmation of availability.
type ReferenceCandidateSelectionV1={reference_result_sha256:string;sample_id:string;row_number:number;source_confirmation_fact_id:string};
export type DeclaredSoilWorkDetailsV1={declared_work_window?:{start_date:string;end_date:string};declared_resource_need?:string;reference_candidate?:ReferenceCandidateSelectionV1};
const hex=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const day=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function parseDeclaredSoilWorkDetailsV1(i:Record<string,unknown>):DeclaredSoilWorkDetailsV1{
 const result:DeclaredSoilWorkDetailsV1={};
 if(Object.hasOwn(i,"declared_work_window")){
  const w=i.declared_work_window;
  if(!w||typeof w!=="object"||Array.isArray(w))throw Error("WORK_INTENT_INVALID");
  const x=w as Record<string,unknown>;
  if(Object.keys(x).length!==2||!day(x.start_date)||!day(x.end_date)||x.start_date>x.end_date)throw Error("WORK_INTENT_INVALID");
  result.declared_work_window={start_date:x.start_date,end_date:x.end_date};
 }
 if(Object.hasOwn(i,"declared_resource_need")){
  if(!label(i.declared_resource_need,500))throw Error("WORK_INTENT_INVALID");
  result.declared_resource_need=i.declared_resource_need;
 }
 if(Object.hasOwn(i,"reference_candidate")){
  const v=i.reference_candidate;
  if(!v||typeof v!=="object"||Array.isArray(v))throw Error("WORK_INTENT_INVALID");
  const x=v as Record<string,unknown>;
  if(Object.keys(x).length!==4||!hex(x.reference_result_sha256)||!id(x.sample_id)||typeof x.row_number!=="number"||!Number.isSafeInteger(x.row_number)||x.row_number<2||!id(x.source_confirmation_fact_id))throw Error("WORK_INTENT_INVALID");
  result.reference_candidate={reference_result_sha256:x.reference_result_sha256,sample_id:x.sample_id,row_number:x.row_number,source_confirmation_fact_id:x.source_confirmation_fact_id};
 }
 return result;
}
// Exact selection from the server-resolved, verified retained Basis.
// The manager supplies identifiers only, never requested tests or authority.
function bindReferenceCandidate(b:Basis,selection:ReferenceCandidateSelectionV1){
 const diagnosis=b.basis.manager_soil_diagnosis as any,report=b.basis.manager_soil_report as any,result=diagnosis?.result;
 const fail=()=>{throw Error("WORK_REFERENCE_CANDIDATE_MISMATCH");};
 if(diagnosis?.result_sha256!==selection.reference_result_sha256||result?.status!=="REFERENCE_EVALUATED"||result.test_only!==true||result.action_authority!==false||result.scientific_qualification!=="NOT_ESTABLISHED"||
 report?.confirmation_fact_id!==selection.source_confirmation_fact_id||result.report_ref?.confirmation_fact_id!==selection.source_confirmation_fact_id||!Array.isArray(result.candidate_work))return fail();
 const found=result.candidate_work.filter((w:any)=>w?.sample_id===selection.sample_id&&w.row_number===selection.row_number&&w.source_confirmation_fact_id===selection.source_confirmation_fact_id);
 const w=found[0];
 if(found.length!==1||w.kind!=="SOIL_LAB_FOLLOWUP"||w.status!=="CANDIDATE_ONLY"||w.dispatch_authority!==false||w.requires_representative_sample_confirmation!==true||
 !Array.isArray(w.requested_tests)||w.requested_tests.length!==1||w.requested_tests[0]!=="BUFFER_PH_OR_LIME_REQUIREMENT"||!label(w.reason_code,128))return fail();
 return {...selection,kind:"SOIL_LAB_FOLLOWUP" as const,requested_tests:[...w.requested_tests] as string[],reason_code:w.reason_code as string,requires_representative_sample_confirmation:true as const,semantics:"MANAGER_SELECTED_REFERENCE_CANDIDATE_NOT_DISPATCH" as const,action_authority:false as const};
}

export function preparePreseasonSoilWorkDraftV1(input:{
  scope:Scope & {actor_id:string}; currentProgram:Program; basis:Basis; intent:unknown;
}){
  const {scope,currentProgram:p,basis:b}=input;
  if(!keys.every(k=>id(scope[k])&&p.payload[k]===scope[k]&&b.snapshot.scope[k]===scope[k])||!id(scope.actor_id))
    throw Error("WORK_SCOPE_MISMATCH");
  if(!id(p.fact_id)||!id(p.payload.program_id)||!id(p.payload.season_id)||p.source!=="manager/field-program/v1"||p.payload.status!=="DRAFT")
    throw Error("WORK_PROGRAM_NOT_DRAFT");
  if(!id(b.fact_id)||b.basis.program_id!==p.payload.program_id||b.basis.program_fact_id!==p.fact_id||
    b.snapshot.scope.season_id!==p.payload.season_id||b.snapshot.scope.zone_id!==null||
    b.basis.status!=="PARTIAL"||b.basis.authority_state!=="TRACE_ONLY"||
    b.basis.test_only!==true||b.basis.action_authority!==false||b.basis.production_eligible!==false)
    throw Error("WORK_BASIS_MISMATCH");
  const raw=input.intent;
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("WORK_INTENT_INVALID");
  const i=raw as Record<string,unknown>;
  if(Object.keys(i).some(k=>!["request_id","expected_program_fact_id","basis_fact_id","reason","responsible_party","declared_work_window","declared_resource_need","reference_candidate"].includes(k))||
    !id(i.request_id)||!id(i.expected_program_fact_id)||!id(i.basis_fact_id)||!label(i.reason,1000)||
    !(i.responsible_party===null||label(i.responsible_party,256)))
    throw Error("WORK_INTENT_INVALID");
  if(i.expected_program_fact_id!==p.fact_id||i.basis_fact_id!==b.fact_id)throw Error("WORK_VERSION_CONFLICT");
  const exactScope={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id};
  const work_id="fop_soil_"+hash([...keys.map(k=>scope[k]),scope.actor_id,i.request_id]);
  const provenance={program_id:p.payload.program_id,program_fact_id:p.fact_id,basis_fact_id:b.fact_id,season_id:p.payload.season_id};
  const details=parseDeclaredSoilWorkDetailsV1(i);
  const intent={reason:i.reason,responsible_party:i.responsible_party,...details};
  const referenceBinding=details.reference_candidate?bindReferenceCandidate(b,details.reference_candidate):undefined;
  return {work_id,intent_sha256:hash([exactScope,scope.actor_id,provenance,intent]),scope:exactScope,...provenance,
    kind:"SOIL_SURVEY" as const,status:"DRAFT" as const,prepared_for_actor_id:scope.actor_id,
    need_source:"MANAGER_DECLARED_DATA_NEED" as const,...intent,
    ...(referenceBinding?{reference_candidate_binding:referenceBinding}:{}),
    ...(details.declared_work_window?{work_window_semantics:"MANAGER_DECLARED_NOT_SCIENTIFIC_WINDOW" as const}:{}),
    ...(details.declared_resource_need?{resource_need_semantics:"DECLARED_NOT_RESERVED_OR_CONFIRMED" as const}:{}),
    responsible_party_semantics:"DECLARED_NOT_ASSIGNED" as const,
    expected_deliverable:"SOIL_TEST_REPORT" as const,
    sampling_plan_fact_id:null,report_revision_ref:null,
    scientific_qualification:"NOT_ESTABLISHED" as const,
    persisted:false,action_authority:false,test_only:true,production_eligible:false};
}
