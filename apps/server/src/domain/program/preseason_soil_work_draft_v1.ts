import {createHash} from "node:crypto";

// Internal, side-effect-free adapter. Inputs are resolved by existing scoped
// Program/Basis readers, never deserialized directly from a customer request.
type Scope = {tenant_id:string;project_id:string;group_id:string;field_id:string};
type Program = {fact_id:string;source:string;payload:Scope & {program_id:string;season_id:string;status:string}};
type Basis = {fact_id:string;snapshot:{scope:{[K in keyof Scope]:string|null} & {season_id:string|null;zone_id:string|null}};
  basis:{program_id:string;program_fact_id:string;status:string;authority_state:string;test_only:boolean;action_authority:boolean;production_eligible:boolean}};
const keys=["tenant_id","project_id","group_id","field_id"] as const;
const id=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const label=(v:unknown,max:number):v is string=>typeof v==="string"&&v.length>0&&v.length<=max&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);

// Optional manager-declared preparation dates and resource needs; neither is a
// scientific window, reservation, assignment, or confirmation of availability.
export type DeclaredSoilWorkDetailsV1={declared_work_window?:{start_date:string;end_date:string};declared_resource_need?:string};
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
 return result;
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
  if(Object.keys(i).some(k=>!["request_id","expected_program_fact_id","basis_fact_id","reason","responsible_party","declared_work_window","declared_resource_need"].includes(k))||
    !id(i.request_id)||!id(i.expected_program_fact_id)||!id(i.basis_fact_id)||!label(i.reason,1000)||
    !(i.responsible_party===null||label(i.responsible_party,256)))
    throw Error("WORK_INTENT_INVALID");
  if(i.expected_program_fact_id!==p.fact_id||i.basis_fact_id!==b.fact_id)throw Error("WORK_VERSION_CONFLICT");
  const exactScope={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id};
  const work_id="fop_soil_"+hash([...keys.map(k=>scope[k]),scope.actor_id,i.request_id]);
  const provenance={program_id:p.payload.program_id,program_fact_id:p.fact_id,basis_fact_id:b.fact_id,season_id:p.payload.season_id};
  const details=parseDeclaredSoilWorkDetailsV1(i);
  const intent={reason:i.reason,responsible_party:i.responsible_party,...details};
  return {work_id,intent_sha256:hash([exactScope,scope.actor_id,provenance,intent]),scope:exactScope,...provenance,
    kind:"SOIL_SURVEY" as const,status:"DRAFT" as const,prepared_for_actor_id:scope.actor_id,
    need_source:"MANAGER_DECLARED_DATA_NEED" as const,...intent,
    ...(details.declared_work_window?{work_window_semantics:"MANAGER_DECLARED_NOT_SCIENTIFIC_WINDOW" as const}:{}),
    ...(details.declared_resource_need?{resource_need_semantics:"DECLARED_NOT_RESERVED_OR_CONFIRMED" as const}:{}),
    responsible_party_semantics:"DECLARED_NOT_ASSIGNED" as const,
    expected_deliverable:"SOIL_TEST_REPORT" as const,
    sampling_plan_fact_id:null,report_revision_ref:null,
    scientific_qualification:"NOT_ESTABLISHED" as const,
    persisted:false,action_authority:false,test_only:true,production_eligible:false};
}
