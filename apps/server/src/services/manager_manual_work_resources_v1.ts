// Read-only Asset composition for the existing native FOP manual-request
// lane. The source ports must already independently possess current resource
// and human/ordinary-equipment capability evidence. No declarations become
// actual stock/person availability, no work is assigned, and this adapter
// does not qualify science or write a receipt, inventory or cost.
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {validManualWorkQualificationV1,type ManualWorkQualificationV1,type CurrentModeledSowingReferenceV1} from '../domain/program/manager_autonomous_reference_draft_writer_v1.js';
import type {AutonomousSeasonPlanReviewV1,AutonomousSimulatedResourceSnapshotV1} from '../domain/program/manager_autonomous_season_plan_v1.js';
import type {ManualWorkRequestPermitV1} from '../auth/manager_autonomous_draft_authority_v1.js';
import type {ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import type {ProgramFactV1} from '../domain/program/manager_field_program_v1.js';
import type {AutonomousWorkOriginV1} from '../domain/program/preseason_soil_work_draft_v1.js';

type Scope=ManualWorkRequestPermitV1['scope'];
type Window={start_ms:number;end_ms:number};
type Unit='SEEDS'|'KG_PRODUCT'|'M3_GROSS';
type Kind=ManualWorkQualificationV1['kind'];
type Flags={test_only:true;production_hold:true;physical_execution:false;action_authority:false};
type Source=Flags&{scope:Scope;owner_actor_id:string;status:'ACTIVE';approval_ref:string;source_ref:string;source_version:string;observed_at_ms:number;valid_until_ms:number;content_sha256:string};
export type ManualMaterialAvailabilityV1=Source&{
 // Already verified by an independently approved read provider. A manager
 // declaration/confirmed export without actual source qualification is not it.
 semantics:'INDEPENDENT_CURRENT_MODELED_MATERIAL_AVAILABILITY_NOT_DECLARATION';
 source_lane:'SIMULATED_DEV_ONLY';actual_quantity:null;
 rows:readonly {candidate_id:string;resource_ref:string;availability_ref:string;quantity_unit:Unit;available_quantity:number|null;windows:readonly Window[]}[];
};
export type ManualHumanAvailabilityV1=Source&{
 semantics:'INDEPENDENT_CURRENT_MODELED_HUMAN_AVAILABILITY_NOT_ASSIGNMENT';source_lane:'SIMULATED_DEV_ONLY';
 rows:readonly {kind:Kind;quantity_unit:Unit;human_capability_ref:string;team_ref:string;worker_count:number;throughput_quantity_per_hour:number;duration_ms:number;
 mechanism:'HUMAN_MANUAL'|'HUMAN_WITH_ORDINARY_EQUIPMENT';
 equipment:readonly {equipment_ref:string;capability_ref:string;availability_ref:string;status:'READY_FOR_MODEL_MANUAL_USE'}[];
 windows:readonly Window[];commitments:readonly Window[]}[];
};
// ADR/source owner supplies this independently. Asset only checks exact
// result/measure/current Plan provenance; it cannot issue this proof.
export type ManualScientificResourceQualificationV1=Source&{
 semantics:'INDEPENDENT_TEST_ONLY_SCIENTIFIC_REFERENCE_PROOF';real_method_qualification:false;
 candidate_id:string;plan_semantic_sha256:string;source_science_sha256:string;source_candidate_result_sha256:string;
 source_evidence_sha256:string;measure_sha256:string;
 current_sowing_reference_sha256?:string;
};
type CurrentReader<T>= {read: (scope:Scope)=>Promise<T|null>;assertCurrent:(record:T)=>boolean};
type ScienceReader={read:(scope:Scope,plan:AutonomousSeasonPlanReviewV1,candidate:string,preview:Record<string,unknown>)=>Promise<ManualScientificResourceQualificationV1|null>;
 assertCurrent:(source:ManualScientificResourceQualificationV1)=>boolean};
export type ManualWorkResourceAdapterConfigV1={
 mode:'TEST_ONLY';isolated_database:true;external_sources_disabled:true;production_hold:true;physical_execution:false;
 readCurrentPermit:()=>ManualWorkRequestPermitV1|null;
 material:CurrentReader<ManualMaterialAvailabilityV1>;human:CurrentReader<ManualHumanAvailabilityV1>;science:ScienceReader;clock?:()=>number;
};
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const ms=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0;
const number=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const same=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const kinds:Record<string,{kind:Kind;unit:Unit}>=Object.freeze({SOWING_REFERENCE:{kind:'SOWING',unit:'SEEDS'},N_BASE_REFERENCE:{kind:'BASE_FERTILIZATION',unit:'KG_PRODUCT'},N_TOP_REFERENCE:{kind:'TOP_DRESSING',unit:'KG_PRODUCT'},IRRIGATION_REVIEW:{kind:'IRRIGATION',unit:'M3_GROSS'}});
const window=(w:Window)=>!!w&&ms(w.start_ms)&&ms(w.end_ms)&&w.start_ms<w.end_ms;
const overlap=(a:Window,b:Window)=>a.start_ms<b.end_ms&&b.start_ms<a.end_ms;
const covers=(w:Window,inside:Window)=>w.start_ms<=inside.start_ms&&w.end_ms>=inside.end_ms;
const windows=(w:readonly Window[])=>Array.isArray(w)&&w.length<=64&&w.every(window)&&!w.some((x,i)=>w.slice(i+1).some(y=>overlap(x,y)));
const scopedPermit=(p:ManualWorkRequestPermitV1|null,scope:Scope,now:number):p is ManualWorkRequestPermitV1=>!!p&&p.purpose==='AUTONOMOUS_MANUAL_WORK_REQUEST_TEST_ONLY'&&p.status==='ACTIVE'&&p.test_only===true&&p.production_hold===true&&p.physical_execution===false&&p.action_authority===false&&same(p.scope,scope)&&id(p.approval_ref)&&id(p.owner_actor_id)&&ms(p.valid_until_ms)&&now<p.valid_until_ms&&
 Array.isArray(p.allowed_work)&&p.allowed_work.length>0&&p.allowed_work.length<=4&&new Set(p.allowed_work.map(x=>x.kind)).size===p.allowed_work.length&&p.allowed_work.every(x=>Object.values(kinds).some(k=>k.kind===x.kind&&k.unit===x.quantity_unit)&&number(x.max_quantity)&&x.max_quantity>0);
const currentSource=<T extends Source>(v:T|null,p:ManualWorkRequestPermitV1,now:number):v is T=>{
 try{if(!v)return false;const {content_sha256,...body}=v;
  return same(v.scope,p.scope)&&v.status==='ACTIVE'&&v.owner_actor_id===p.owner_actor_id&&[v.approval_ref,v.source_ref,v.source_version].every(id)&&v.approval_ref!==p.approval_ref&&
   ms(v.observed_at_ms)&&v.observed_at_ms<=now&&ms(v.valid_until_ms)&&v.valid_until_ms>now&&v.observed_at_ms<v.valid_until_ms&&
   v.test_only===true&&v.production_hold===true&&v.physical_execution===false&&v.action_authority===false&&hex(content_sha256)&&digest(body)===content_sha256;
 }catch{return false;}
};
type MatRow=ManualMaterialAvailabilityV1['rows'][number];type HumanRow=ManualHumanAvailabilityV1['rows'][number];
function validMaterials(x:ManualMaterialAvailabilityV1){
 return x.semantics==='INDEPENDENT_CURRENT_MODELED_MATERIAL_AVAILABILITY_NOT_DECLARATION'&&x.source_lane==='SIMULATED_DEV_ONLY'&&x.actual_quantity===null&&Array.isArray(x.rows)&&x.rows.length<=32&&x.rows.every(r=>!!r&&Object.hasOwn(kinds,r.candidate_id)&&r.quantity_unit===kinds[r.candidate_id].unit&&[r.resource_ref,r.availability_ref].every(id)&&
  (r.available_quantity===null||number(r.available_quantity)&&r.available_quantity>=0&&(r.quantity_unit!=='SEEDS'||Number.isSafeInteger(r.available_quantity)))&&windows(r.windows))&&
  !x.rows.some((r,i)=>x.rows.slice(i+1).some(s=>s.resource_ref===r.resource_ref&&(s.available_quantity!==r.available_quantity||s.quantity_unit!==r.quantity_unit)));
}
function validHumans(x:ManualHumanAvailabilityV1){
 return x.semantics==='INDEPENDENT_CURRENT_MODELED_HUMAN_AVAILABILITY_NOT_ASSIGNMENT'&&x.source_lane==='SIMULATED_DEV_ONLY'&&Array.isArray(x.rows)&&x.rows.length<=32&&x.rows.every(r=>!!r&&Object.values(kinds).some(k=>k.kind===r.kind&&k.unit===r.quantity_unit)&&[r.human_capability_ref,r.team_ref].every(id)&&
  ms(r.worker_count)&&r.worker_count<=1000&&number(r.throughput_quantity_per_hour)&&r.throughput_quantity_per_hour>0&&ms(r.duration_ms)&&r.duration_ms<=86400000&&windows(r.windows)&&windows(r.commitments)&&
  Array.isArray(r.equipment)&&r.equipment.length<=16&&new Set(r.equipment.map(e=>e.equipment_ref)).size===r.equipment.length&&r.equipment.every(e=>!!e&&[e.equipment_ref,e.capability_ref,e.availability_ref].every(id)&&e.status==='READY_FOR_MODEL_MANUAL_USE')&&
  (r.mechanism==='HUMAN_MANUAL'?r.equipment.length===0:r.mechanism==='HUMAN_WITH_ORDINARY_EQUIPMENT'&&r.equipment.length>0));
}
function intersect(m:MatRow,h:HumanRow,until:number,now:number,allowStarted=false):Window[]{
 // An independent actual occupied interval excludes it; no declared
 // commitment is silently overwritten or prioritized.
 const result:Window[]=[];
 for(const a of m.windows)for(const b of h.windows){
  let pieces=[{start_ms:Math.max(a.start_ms,b.start_ms),end_ms:Math.min(a.end_ms,b.end_ms,until)}].filter(w=>w.end_ms>now&&window(w));
  for(const busy of h.commitments)pieces=pieces.flatMap(w=>!overlap(w,busy)?[w]:[{start_ms:w.start_ms,end_ms:Math.min(w.end_ms,busy.start_ms)},{start_ms:Math.max(w.start_ms,busy.end_ms),end_ms:w.end_ms}].filter(window));
  result.push(...pieces.filter(w=>w.end_ms-Math.max(now,w.start_ms)>= (allowStarted?1:h.duration_ms)));
 }
 return result.sort((a,b)=>a.start_ms-b.start_ms||a.end_ms-b.end_ms);
}
export function createManagerManualWorkResourceAdapterV1(config:ManualWorkResourceAdapterConfigV1){
 if(config.mode!=='TEST_ONLY'||config.isolated_database!==true||config.external_sources_disabled!==true||config.production_hold!==true||config.physical_execution!==false||process.env.NODE_ENV==='production')throw Error('MANUAL_RESOURCE_ADAPTER_ISOLATION_REQUIRED');
 const clock=config.clock??Date.now;
 type Pin={permit:ManualWorkRequestPermitV1;material:ManualMaterialAvailabilityV1;human:ManualHumanAvailabilityV1;science:ManualScientificResourceQualificationV1;q:ManualWorkQualificationV1;planRevision:number;window:Window;reference?:CurrentModeledSowingReferenceV1};
 const issued=new Map<string,Pin>();let closed=false;
 const livePermit=(scope:Scope)=>{try{const p=structuredClone(config.readCurrentPermit());return !closed&&scopedPermit(p,scope,clock())?p:null;}catch{return null;}};
 const exactPermit=(p:ManualWorkRequestPermitV1)=>digest(livePermit(p.scope))===digest(p);
 const liveInputs=(p:ManualWorkRequestPermitV1,m:ManualMaterialAvailabilityV1,h:ManualHumanAvailabilityV1)=>exactPermit(p)&&currentSource(m,p,clock())&&currentSource(h,p,clock())&&config.material.assertCurrent(m)===true&&config.human.assertCurrent(h)===true;
 async function current(scope:Scope,allowStarted=false){
  try{
   const p=livePermit(scope);if(!p)return null;
   const m=structuredClone(await config.material.read(scope)),h=structuredClone(await config.human.read(scope)),now=clock();
   if(!currentSource(m,p,now)||!currentSource(h,p,now)||m.approval_ref===h.approval_ref||m.source_ref===h.source_ref||!validMaterials(m)||!validHumans(h)||!liveInputs(p,m,h))return null;
   const until=Math.min(p.valid_until_ms,m.valid_until_ms,h.valid_until_ms),entries=new Map<string,{m:MatRow;h:HumanRow;windows:Window[];effective_quantity:number}>();
   for(const [candidate,k] of Object.entries(kinds)){
    if(!p.allowed_work.some(x=>x.kind===k.kind&&x.quantity_unit===k.unit))continue;
    const mats=m.rows.filter(x=>x.candidate_id===candidate),people=h.rows.filter(x=>x.kind===k.kind&&x.quantity_unit===k.unit);
    if(mats.length!==1||!people.length||mats[0].available_quantity===null||
       new Set(people.map(r=>r.team_ref)).size!==people.length||new Set(people.map(r=>r.human_capability_ref)).size!==people.length||
       people.some((r,i)=>people.slice(i+1).some(v=>v.equipment.some(e=>r.equipment.some(z=>z.equipment_ref===e.equipment_ref)))))continue;
    // The existing source may describe more than one independent crew.
    // A completely occupied crew is not a competing available resource;
    // use the uniquely available crew, never an arbitrary tie-break or a
    // new assignment. Multiple available candidates remain unqualified.
    const available=people.flatMap(person=>{
     const w=intersect(mats[0],person,until,now,allowStarted);
     return w.length?[{person,w}]:[];
    });
    if(available.length!==1)continue;
    const {person,w}=available[0];
    // The original reference Plan consumes executable modeled resource
    // capacity, not merely material stock. A proven crew throughput and
    // original duration already bound the later qualification. Apply the
    // same bound before planning so a known shortfall does not look feasible.
    const crewCapacity=person.throughput_quantity_per_hour*person.duration_ms/3600000;
    if(!Number.isFinite(crewCapacity))continue;
    const capacity=k.unit==='SEEDS'?Math.floor(crewCapacity):crewCapacity;
    const effective_quantity=Math.min(mats[0].available_quantity!,capacity);
    entries.set(candidate,{m:mats[0],h:person,windows:w,effective_quantity});
   }
   // Source identity is stable for this exact independent retained proof,
   // regardless of candidate ordering or advancing time within its window.
   const source_ref='manual-resource-'+digest([scope,p.approval_ref,m.content_sha256,h.content_sha256]);
   return liveInputs(p,m,h)?{p,m,h,until,source_ref,entries}:null;
  }catch{return null;}
 }
 async function readSimulatedResources(request:{scope:Omit<Scope,'program_fact_id'>;program_fact_id:string;candidate_ids:string[]}):Promise<AutonomousSimulatedResourceSnapshotV1|null>{
  if(!Array.isArray(request.candidate_ids)||request.candidate_ids.length>128||!request.candidate_ids.every(id))return null;
  const {scope,program_fact_id}=request,full={...scope,program_fact_id},x=await current(full);
  if(!x)return null;
  const rows=[...x.entries].filter(([candidate])=>request.candidate_ids.includes(candidate)).map(([candidate_id,v])=>({candidate_id,resource_ref:v.m.resource_ref,quantity_unit:v.m.quantity_unit,available_quantity:v.effective_quantity,duration_ms:v.h.duration_ms,windows:v.windows}));
  if(!rows.length||!liveInputs(x.p,x.m,x.h))return null;
  return {scope,program_fact_id,source_ref:x.source_ref,observed_at_ms:Math.min(x.m.observed_at_ms,x.h.observed_at_ms),valid_until_ms:x.until,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows};
 }
 async function readCurrentQualifications(scope:Scope,plan:AutonomousSeasonPlanReviewV1,candidate_id:string,currentPreview:Record<string,unknown>):Promise<readonly ManualWorkQualificationV1[]>{
  try{
   const release=currentPreview.status==='RETAINED_ARRANGEMENT_WITH_CURRENT_OBSERVED_REFERENCE_TEST_ONLY';
   const x=await current(scope,release),line=plan.lines.filter(z=>z.candidate_id===candidate_id),l=line[0],entry=x?.entries.get(candidate_id),now=clock();
   if(!x||!entry||!Object.hasOwn(kinds,candidate_id)||!same({...plan.scope,program_fact_id:plan.program_fact_id},scope)||plan.resource_source_ref!==x.source_ref||line.length!==1||
    l.status!=='CONDITIONAL_SCHEDULE_REFERENCE'||l.engineering_qualification||l.measure.kind!==entry.h.kind||l.quantity_unit!==entry.m.quantity_unit||l.resource_ref!==entry.m.resource_ref||
    !number(l.required_quantity)||l.required_quantity<=0||l.resource_available_quantity!==entry.effective_quantity||entry.effective_quantity<l.required_quantity||entry.m.available_quantity!<l.required_quantity||
    !l.proposed_window||!window(l.proposed_window)||l.proposed_window.end_ms-l.proposed_window.start_ms!==entry.h.duration_ms||!entry.windows.some(w=>covers(w,l.proposed_window!))||
    l.required_quantity>entry.h.throughput_quantity_per_hour*entry.h.duration_ms/3600000||(!release&&currentPreview.status!=='CURRENT_REFERENCE_PREVIEW')||currentPreview.input_sha256!==plan.source_science_sha256||
    currentPreview.persisted!==release||currentPreview.test_only!==true||currentPreview.production_eligible!==false||currentPreview.action_authority!==false||!Array.isArray(currentPreview.candidates))return [];
   const lwindow=l.proposed_window;
   // For a retained slot, re-check the remaining actual modeled human
   // throughput instead of requiring a second full planning duration.
   // Never move/resize the original window or infer a new quantity.
   const ref=release?currentPreview.current_sowing_reference as CurrentModeledSowingReferenceV1:undefined;
   const remainingFits=()=>!release||(clock()>=lwindow.start_ms&&clock()<lwindow.end_ms&&
    Math.ceil(l.required_quantity!*3600000/entry.h.throughput_quantity_per_hour)<=lwindow.end_ms-clock());
   if(release){
    if(!ref||candidate_id!=='SOWING_REFERENCE'||!same(ref.scope,scope)||ref.candidate_id!==candidate_id||ref.kind!=='SOWING'||ref.quantity_unit!=='SEEDS'||ref.quantity!==l.required_quantity||
     digest(ref.measure)!==digest(l.measure)||digest(ref.original_arrangement_window)!==digest(lwindow)||ref.original_plan_semantic_sha256!==plan.semantic_sha256||!hex(currentPreview.original_science_result_sha256)||ref.original_science_sha256!==currentPreview.original_science_result_sha256||
     ![ref.original_candidate_result_sha256,ref.current_science_result_sha256,ref.current_source_sha256,ref.seed_quality_source_sha256,ref.reference_sha256].every(hex)||![ref.current_source_ref,ref.seed_quality_source_ref].every(id)||
     ref.test_only!==true||ref.production_hold!==true||ref.physical_execution!==false||ref.action_authority!==false||ref.real_method_qualification!==false||ref.scientific_qualification!=='NOT_ESTABLISHED'||
     !ms(ref.valid_until_ms)||ref.valid_until_ms!==lwindow.end_ms||ref.valid_until_ms>x.until||!remainingFits())return [];
    const {reference_sha256,...body}=ref;if(digest(body)!==reference_sha256)return [];
   }else if(currentPreview.current_sowing_reference!==undefined)return [];
   // No two overlapping current requests may assume the same independent
   // human/equipment slot. Shared material stays constrained by original Plan.
   for(const other of plan.lines){
    if(other===l||other.status!=='CONDITIONAL_SCHEDULE_REFERENCE'||!other.proposed_window||!overlap(lwindow,other.proposed_window))continue;
    const y=x.entries.get(other.candidate_id);if(!y)continue;
    if(y.h.team_ref===entry.h.team_ref||y.h.equipment.some(e=>entry.h.equipment.some(z=>z.equipment_ref===e.equipment_ref)))return [];
   }
   const candidates=currentPreview.candidates.filter(c=>c?.candidate_id===candidate_id),candidate=candidates[0];
   if(candidates.length!==1||candidate.action_authority!==false||!hex(candidate.source_result_sha256)||digest(candidate.measure)!==digest(l.measure)||(release&&candidate.source_result_sha256!==ref!.original_candidate_result_sha256))return [];
   const s=structuredClone(await config.science.read(scope,plan,candidate_id,currentPreview));
   if(!currentSource(s,x.p,clock())||s.approval_ref===x.m.approval_ref||s.approval_ref===x.h.approval_ref||s.source_ref===x.m.source_ref||s.source_ref===x.h.source_ref||s.semantics!=='INDEPENDENT_TEST_ONLY_SCIENTIFIC_REFERENCE_PROOF'||s.real_method_qualification!==false||
    s.candidate_id!==candidate_id||s.plan_semantic_sha256!==plan.semantic_sha256||s.source_science_sha256!==plan.source_science_sha256||s.source_candidate_result_sha256!==candidate.source_result_sha256||s.measure_sha256!==digest(l.measure)||!hex(s.source_evidence_sha256)||
    s.current_sowing_reference_sha256!==ref?.reference_sha256||config.science.assertCurrent(s)!==true||!liveInputs(x.p,x.m,x.h)||!remainingFits())return [];
   const w=entry.windows.find(z=>covers(z,lwindow))!;
   const body:Omit<ManualWorkQualificationV1,'qualification_sha256'>={scope,candidate_id,kind:entry.h.kind,
    qualification_ref:'manual-qualification-'+digest([scope,x.p.approval_ref,plan.semantic_sha256,candidate_id,x.source_ref,s.content_sha256]),source_ref:s.source_ref,source_version:s.source_version,
    source_evidence_sha256:s.source_evidence_sha256,source_candidate_result_sha256:s.source_candidate_result_sha256,
    human_capability_ref:entry.h.human_capability_ref,human_capability_sha256:digest([x.h.content_sha256,entry.h]),
    resource_source_ref:x.source_ref,plan_semantic_sha256:plan.semantic_sha256,source_science_sha256:plan.source_science_sha256!,owner_request_approval_ref:x.p.approval_ref,
    quantity:l.required_quantity,quantity_unit:entry.m.quantity_unit,window:release?lwindow:w,valid_until_ms:Math.min(x.until,s.valid_until_ms,ref?.valid_until_ms??Infinity),
    ...(ref?{current_sowing_reference_sha256:ref.reference_sha256}:{}),qualification:'INDEPENDENT_TEST_ONLY_MANUAL_REQUEST_QUALIFICATION',real_method_qualification:false,...flags};
   const q={...body,qualification_sha256:digest(body)};
   if(!validManualWorkQualificationV1(q,plan,candidate_id,x.p,clock())||!liveInputs(x.p,x.m,x.h)||config.science.assertCurrent(s)!==true||!remainingFits())return [];
   if(issued.size>=32&&!issued.has(q.qualification_sha256))issued.delete(issued.keys().next().value!);
   issued.set(q.qualification_sha256,{permit:x.p,material:x.m,human:x.h,science:s,q:structuredClone(q),planRevision:plan.revision,window:structuredClone(lwindow),...(ref?{reference:structuredClone(ref)}:{})});
   return [q];
  }catch{return [];}
 }
 // The existing manager feedback route asks synchronously. A positive
 // result requires real current synchronous SOURCE authority assertions,
 // not simply elapsed TTL or cached q. Without such a source this stays HOLD.
 function manualWorkRequestCurrent(a:ManagerAuthorityV1,program:ProgramFactV1,work_id:string,origin:AutonomousWorkOriginV1):boolean{
  try{
   const m=origin?.manual_request,pin=m&&issued.get(m.qualification_sha256),now=clock();
   if(!m||!pin||!id(work_id)||a.actor_id!==pin.permit.owner_actor_id||a.valid_until_ms<=now||!keys.slice(0,4).every(k=>a[k as keyof ManagerAuthorityV1]===pin.q.scope[k])||
    !same({...program.payload,program_fact_id:program.fact_id},pin.q.scope)||program.fact_id!==origin.program_fact_id||
    origin.approval_ref!==pin.permit.approval_ref||origin.service_subject!==pin.permit.service_subject||origin.service_issuer!==pin.permit.service_issuer||digest(origin.delegation_ref)!==digest(pin.permit.grant_source_ref)||
    origin.candidate_id!==pin.q.candidate_id||origin.plan_revision!==pin.planRevision||origin.plan_semantic_sha256!==pin.q.plan_semantic_sha256||origin.resource_source_ref!==pin.q.resource_source_ref||origin.source_science_sha256!==pin.q.source_science_sha256||
    digest(origin.conditional_window)!==digest(pin.window)||now>=pin.q.valid_until_ms||now>=pin.window.end_ms||!liveInputs(pin.permit,pin.material,pin.human)||!currentSource(pin.science,pin.permit,now)||config.science.assertCurrent(pin.science)!==true)return false;
   const r=pin.reference,release=m.release;
   if(r?(!release||release.semantics!=='CURRENT_OBSERVED_TEST_ONLY'||!ms(release.released_at_ms)||release.released_at_ms<pin.window.start_ms||release.released_at_ms>now||release.released_at_ms>=pin.window.end_ms||release.reference_sha256!==r.reference_sha256||release.current_source_ref!==r.current_source_ref||release.current_source_sha256!==r.current_source_sha256||release.current_science_result_sha256!==r.current_science_result_sha256||release.seed_quality_source_ref!==r.seed_quality_source_ref||release.seed_quality_source_sha256!==r.seed_quality_source_sha256):release!==undefined)return false;
   return m.semantics==='SYSTEM_REQUEST_FOR_HUMAN_EXECUTION_TEST_ONLY'&&m.qualification_ref===pin.q.qualification_ref&&m.human_capability_ref===pin.q.human_capability_ref&&m.source_ref===pin.q.source_ref&&m.requested_quantity===pin.q.quantity&&m.quantity_unit===pin.q.quantity_unit&&m.valid_until_ms===pin.q.valid_until_ms&&m.test_only===true&&m.physical_execution===false&&m.action_authority===false&&m.real_method_qualification===false;
  }catch{return false;}
 }
 return Object.freeze({planning:{mode:'TEST_ONLY' as const,readSimulatedResources},readCurrentQualifications,manualWorkRequestCurrent,close(){closed=true;issued.clear();}});
}
