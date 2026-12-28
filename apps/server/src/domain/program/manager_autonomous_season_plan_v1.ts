// Autonomous TEST_ONLY reference arrangement for the ORIGINAL field Program.
// Reuse the existing science baseline and declared candidate quantities first;
// compare independently observed simulated resources second. No second
// Program, new agronomy model, real resource reservation or execution grant.
import {managerSeasonalScienceBaselineV1} from './manager_seasonal_science_baseline_v1.js';
import {digest} from '../field/soil_csv_p2_v1.js';
type Scope={tenant_id:string;project_id:string;group_id:string;field_id:string;season_id:string;program_id:string};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const same=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
type Unit='SEEDS'|'M3_GROSS'|'KG_PRODUCT'|'KG_HARVEST_CAPACITY';
type Window={start_ms:number;end_ms:number};
type ResourceRow={candidate_id:string;resource_ref:string;available_quantity:number|null;quantity_unit:Unit;duration_ms:number|null;simulated_throughput_kg_h?:number;windows:Window[]};
export type AutonomousSimulatedResourceSnapshotV1={
 scope:Scope;program_fact_id:string;source_ref:string;observed_at_ms:number;valid_until_ms:number;
 evidence_class:'TEST_ONLY';source_lane:'SIMULATED_DEV_ONLY';actual_quantity:null;physical_execution:false;action_authority:false;
 rows:ResourceRow[];
};
const validWindow=(w:Window)=>Number.isSafeInteger(w?.start_ms)&&Number.isSafeInteger(w?.end_ms)&&w.end_ms>w.start_ms;
const sane=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const positive=(x:unknown):x is number=>sane(x)&&x>0;
const instant=(x:unknown)=>typeof x==='string'&&Number.isFinite(Date.parse(x))?Date.parse(x):null;
type Baseline=ReturnType<typeof managerSeasonalScienceBaselineV1>;
type Candidate=Baseline['phases'][number]['steps'][number]['candidates'][number];
type Line={
 candidate_id:string;phase:string;measure:Candidate['measure']|{kind:EngineeringWorkKindV1;area_ha:null;condition:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC'};engineering_qualification?:EngineeringWorkQualificationV1;required_quantity:number|null;quantity_unit:Unit;resource_ref:string|null;resource_available_quantity:number|null;shortfall_quantity:number|null;
 status:'NO_WORK_NEEDED'|'AWAIT_QUANTITY'|'AWAIT_RESOURCE'|'HOLD_SHORTFALL'|'HOLD_SHARED_RESOURCE_CONFLICT'|'AWAIT_SCIENCE_WINDOW'|'HOLD_RESOURCE_WINDOW'|'CONDITIONAL_SCHEDULE_REFERENCE';
 reason:string;proposed_window:Window|null;science_window_ref:string|null;action_authority:false;
};
// Independently admitted engineering interface fixture only. These IDs and
// measures cannot be mistaken for ADR's N_TOP or technical harvest reference.
export type EngineeringWorkKindV1='TOP_DRESSING_SIMULATION'|'HARVEST_SIMULATION';
export type EngineeringWorkCandidateV1='TEST_ONLY_N_TOP_WORK'|'TEST_ONLY_HARVEST_WORK';
export type EngineeringWorkQualificationV1={
 scope:Scope;program_fact_id:string;candidate_id:EngineeringWorkCandidateV1;kind:EngineeringWorkKindV1;
 quantity:number;quantity_unit:'KG_PRODUCT'|'KG_HARVEST_CAPACITY';source_ref:string;source_version:string;review_ref:string;evidence_sha256:string;
 approved_at_ms:number;valid_until_ms:number;window:Window;contract_sha256:string;
 qualification:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC';model_qualification?:'MODEL_N_TOP_WINDOW'|'MODEL_HARVEST_WINDOW';real_method_qualification?:false;source_event_ref?:string;review_sha256?:string;modeled_day?:string;calendar_sha256?:string;phenotype_proof_sha256?:string;source_pdf_sha256?:string;model_work_approval_ref?:string;harvest_window_sha256?:string;harvest_state_sha256?:string;harvest_world_ref?:string;test_only:true;production_hold:true;physical_execution:false;action_authority:false
};
export function validModeledNTopQualificationV1(q:EngineeringWorkQualificationV1|undefined):boolean{
 return !!q&&q.kind==='TOP_DRESSING_SIMULATION'&&q.candidate_id==='TEST_ONLY_N_TOP_WORK'&&q.model_qualification==='MODEL_N_TOP_WINDOW'&&q.real_method_qualification===false&&id(q.source_event_ref)&&id(q.model_work_approval_ref)&&typeof q.modeled_day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(q.modeled_day)&&[q.review_sha256,q.calendar_sha256,q.phenotype_proof_sha256,q.source_pdf_sha256].every(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v))&&q.harvest_window_sha256===undefined&&q.harvest_state_sha256===undefined&&q.harvest_world_ref===undefined;
}
// A typed independently admitted capacity ceiling. It is not wet grain
// mass, agronomic scheduling, an old engineering capacity receipt or a grant.
export function validModeledHarvestQualificationV1(q:EngineeringWorkQualificationV1|undefined):boolean{
 return !!q&&q.kind==='HARVEST_SIMULATION'&&q.candidate_id==='TEST_ONLY_HARVEST_WORK'&&q.quantity_unit==='KG_HARVEST_CAPACITY'&&q.model_qualification==='MODEL_HARVEST_WINDOW'&&q.real_method_qualification===false&&id(q.source_event_ref)&&id(q.model_work_approval_ref)&&id(q.harvest_world_ref)&&[q.harvest_window_sha256,q.harvest_state_sha256].every(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v))&&q.review_sha256===undefined&&q.modeled_day===undefined&&q.calendar_sha256===undefined&&q.phenotype_proof_sha256===undefined&&q.source_pdf_sha256===undefined;
}
export const engineeringWorkKindV1=(k:unknown):k is EngineeringWorkKindV1=>k==='TOP_DRESSING_SIMULATION'||k==='HARVEST_SIMULATION';
export const engineeringWorkCandidateV1=(k:EngineeringWorkKindV1)=>k==='TOP_DRESSING_SIMULATION'?'TEST_ONLY_N_TOP_WORK':'TEST_ONLY_HARVEST_WORK';
export const engineeringWorkUnitV1=(k:EngineeringWorkKindV1)=>k==='TOP_DRESSING_SIMULATION'?'KG_PRODUCT':'KG_HARVEST_CAPACITY';
export function validEngineeringWorkQualificationV1(q:EngineeringWorkQualificationV1,scope:Scope,program:string,now:number):boolean{
 try{const {contract_sha256,...body}=q;return same(q.scope,scope)&&q.program_fact_id===program&&engineeringWorkKindV1(q.kind)&&q.candidate_id===engineeringWorkCandidateV1(q.kind)&&
 q.quantity_unit===engineeringWorkUnitV1(q.kind)&&positive(q.quantity)&&[q.source_ref,q.source_version,q.review_ref].every(id)&&/^[a-f0-9]{64}$/.test(q.evidence_sha256)&&contract_sha256===digest(body)&&
 Number.isSafeInteger(q.approved_at_ms)&&q.approved_at_ms<=now&&Number.isSafeInteger(q.valid_until_ms)&&now<q.valid_until_ms&&validWindow(q.window)&&q.window.end_ms<=q.valid_until_ms&&q.window.end_ms>now&&
 (q.model_qualification===undefined?q.real_method_qualification===undefined&&q.source_event_ref===undefined&&q.review_sha256===undefined&&q.harvest_window_sha256===undefined&&q.harvest_state_sha256===undefined&&q.harvest_world_ref===undefined:validModeledNTopQualificationV1(q)||validModeledHarvestQualificationV1(q))&&q.qualification==='ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC'&&q.test_only===true&&q.production_hold===true&&q.physical_execution===false&&q.action_authority===false;}catch{return false;}
}
// Independent model stock exhaustion is not an engineering work proposal,
// agronomic no-work decision, real yield, or actual season closure.
export type ModeledHarvestExhaustionV1={
 scope:Scope;program_fact_id:string;consent_ref:string;model_work_approval_ref:string;world_ref:string;source_event_ref:string;resource_source_ref:string;
 last_harvest_state_sha256:string;state_revision:number;remaining_standing_wet_kg:0;observed_at_ms:number;valid_until_ms:number;
 semantics:'INDEPENDENT_MODELED_HARVEST_STOCK_EXHAUSTED_NOT_AGRONOMIC';test_only:true;production_hold:true;physical_execution:false;action_authority:false;content_sha256:string
};
export function validModeledHarvestExhaustionV1(r:ModeledHarvestExhaustionV1|undefined|null,scope:Scope,program:string,now:number):r is ModeledHarvestExhaustionV1{
 try{if(!r)return false;const {content_sha256,...body}=r;
  return same(r.scope,scope)&&r.program_fact_id===program&&[r.consent_ref,r.model_work_approval_ref,r.world_ref,r.source_event_ref,r.resource_source_ref].every(id)&&/^[a-f0-9]{64}$/.test(r.last_harvest_state_sha256)&&content_sha256===digest(body)&&Number.isSafeInteger(r.state_revision)&&r.state_revision>0&&r.remaining_standing_wet_kg===0&&Number.isSafeInteger(r.observed_at_ms)&&r.observed_at_ms<=now&&Number.isSafeInteger(r.valid_until_ms)&&now<r.valid_until_ms&&r.semantics==='INDEPENDENT_MODELED_HARVEST_STOCK_EXHAUSTED_NOT_AGRONOMIC'&&r.test_only===true&&r.production_hold===true&&r.physical_execution===false&&r.action_authority===false;
 }catch{return false;}
}
type Input={scope:Scope;program_fact_id:string;crop_code:string;planned_area_ha:number|null;season_start:string|null;season_end:string|null;preview:Record<string,unknown>;resources:AutonomousSimulatedResourceSnapshotV1|null;engineering_qualifications?:readonly EngineeringWorkQualificationV1[];harvest_exhaustion?:ModeledHarvestExhaustionV1|null;settled_candidate_ids?:readonly string[];now_ms:number};
export type AutonomousSeasonPlanReviewV1={
 scope:Scope;program_fact_id:string;status:'REFERENCE_ARRANGEMENT'|'SCIENCE_NOT_CURRENT'|'AWAITING_APPLICABLE_SCIENCE';revision:number;semantic_sha256:string;
 settled_candidate_ids?:string[];harvest_exhaustion?:ModeledHarvestExhaustionV1;source_science_sha256:string|null;resource_source_ref:string|null;lines:Line[];changes:{candidate_id:string;kind:'ADDED'|'UPDATED'|'REMOVED'}[];
 resource_status:'SIMULATED_RESOURCE_REFERENCE_CURRENT'|'RESOURCE_UNKNOWN';optimization_status:'NO_COMPARABLE_SCIENTIFIC_YIELD_COST_OUTCOMES';test_only:true;production_hold:true;physical_execution:false;action_authority:false;
};
function currentResources(x:Input,ids:Map<string,Unit>){
 const r=x.resources,n=x.now_ms;
 if(!r||r.evidence_class!=='TEST_ONLY'||r.source_lane!=='SIMULATED_DEV_ONLY'||r.actual_quantity!==null||r.physical_execution!==false||r.action_authority!==false||
   !same(x.scope,r.scope)||r.program_fact_id!==x.program_fact_id||!id(r.source_ref)||!Number.isSafeInteger(r.observed_at_ms)||!Number.isSafeInteger(r.valid_until_ms)||r.observed_at_ms>n||r.valid_until_ms<=n||
   !Array.isArray(r.rows)||r.rows.length>128||new Set(r.rows.map(z=>z.candidate_id)).size!==r.rows.length)return null;
 if(!r.rows.every(z=>ids.get(z.candidate_id)===z.quantity_unit&&id(z.resource_ref)&&['SEEDS','M3_GROSS','KG_PRODUCT','KG_HARVEST_CAPACITY'].includes(z.quantity_unit)&&
   (z.available_quantity===null||sane(z.available_quantity))&&(z.duration_ms===null||Number.isSafeInteger(z.duration_ms)&&z.duration_ms>0)&&Array.isArray(z.windows)&&z.windows.length<=64&&z.windows.every(validWindow)))return null;
 for(const z of r.rows)if(r.rows.some(y=>y.resource_ref===z.resource_ref&&(y.quantity_unit!==z.quantity_unit||y.available_quantity!==z.available_quantity)))return null;
 return r;
}
function sowingWindows(x:Input):Array<Window&{ref:string}>{
 const r=x.preview.sowing_window_reference as Record<string,any>|null,from=instant(x.season_start),to=instant(x.season_end);
 if(!r||r.status!=='REFERENCE_CANDIDATE'||r.sowing_readiness!=='CONDITIONAL_WINDOW_AVAILABLE'||r.test_only!==true||r.production_eligible!==false||r.action_authority!==false||
  r.program_fact_id!==x.program_fact_id||r.season_id!==x.scope.season_id||!keys.slice(0,4).every(k=>r.scope?.[k]===x.scope[k])||from===null||to===null||
  !Array.isArray(r.candidate_windows)||r.candidate_windows.length>64)return [];
 return r.candidate_windows.flatMap((w:any)=>{
  const a=instant(w?.start),b=instant(w?.end);
  return a!==null&&b!==null&&a>=from&&b<=to+86400000&&a<b&&b>x.now_ms&&w.status==='CONDITIONAL_REFERENCE_WINDOW'&&id(w.condition_fact_id)?
   [{start_ms:a,end_ms:b,ref:w.condition_fact_id}]:[];
 }).sort((a,b)=>a.start_ms-b.start_ms||a.end_ms-b.end_ms||a.ref.localeCompare(b.ref));
}
// A changed reading which leaves requirement, constraint and arrangement
// identical updates provenance/display, not the proposed plan revision.
const semanticLine=(l:Line)=>({...l,science_window_ref:null,resource_available_quantity:null});
export function projectManagerAutonomousSeasonPlanV1(x:Input,previous?:AutonomousSeasonPlanReviewV1|null):AutonomousSeasonPlanReviewV1{
 if(!same(x.scope,x.scope)||!id(x.program_fact_id)||!id(x.crop_code)||!Number.isSafeInteger(x.now_ms))throw Error('AUTONOMOUS_SEASON_PLAN_SCOPE_INVALID');
 const previewTime=instant(x.preview.decision_time);
 const baseline=managerSeasonalScienceBaselineV1({program_fact_id:x.program_fact_id,season_id:x.scope.season_id,crop_code:x.crop_code,planned_area_ha:x.planned_area_ha,season_start:x.season_start,season_end:x.season_end,preview:previewTime!==null&&previewTime<=x.now_ms?x.preview:{...x.preview,status:'SOURCE_NOT_CURRENT'}});
 const candidates=baseline.phases.flatMap(p=>p.steps.flatMap(s=>s.candidates.map(c=>({phase:p.phase,c}))));
 const supplied=x.engineering_qualifications??[];
 const engineering=supplied.filter(q=>q&&supplied.filter(a=>a?.candidate_id===q.candidate_id).length===1&&validEngineeringWorkQualificationV1(q,x.scope,x.program_fact_id,x.now_ms));
 const modeledTop=engineering.some(validModeledNTopQualificationV1);
 const settled=modeledTop?['N_BASE_REFERENCE','SOWING_REFERENCE'].filter(id=>x.settled_candidate_ids?.includes(id)):[];
 const displayOnly=(id:string)=>settled.includes(id)||modeledTop&&id==='N_TOP_REFERENCE';
 const ids=new Map<string,Unit>(candidates.map(z=>[z.c.candidate_id,z.c.quantity_unit]));
 for(const q of engineering)ids.set(q.candidate_id,q.quantity_unit);
 const exhaustion=validModeledHarvestExhaustionV1(x.harvest_exhaustion,x.scope,x.program_fact_id,x.now_ms)&&!supplied.some(q=>q?.candidate_id==='TEST_ONLY_HARVEST_WORK')?x.harvest_exhaustion:null;
 if(exhaustion)ids.set('TEST_ONLY_HARVEST_WORK','KG_HARVEST_CAPACITY');
 const refs=currentResources(x,ids),rows=refs?.rows??[];
 const exhaustedRow=exhaustion&&refs?.source_ref===exhaustion.resource_source_ref&&refs.valid_until_ms<=exhaustion.valid_until_ms?rows.find(r=>r.candidate_id==='TEST_ONLY_HARVEST_WORK'&&r.resource_ref===exhaustion.world_ref&&r.available_quantity===0&&r.duration_ms===null&&!r.windows.length):null;
 const exhausted=exhaustedRow?exhaustion:null;
 const prior=previous&&same(previous.scope,x.scope)&&previous.program_fact_id===x.program_fact_id&&previous.test_only&&previous.action_authority===false&&previous.production_hold===true&&previous.physical_execution===false&&Number.isSafeInteger(previous.revision)&&previous.revision>0&&Array.isArray(previous.lines)?previous:null;
 const sw=sowingWindows(x);
 const nr=x.preview.nutrient_timing_reference as Record<string,any>|null;
 const nutrientCutoff=instant(nr?.decision_cutoff);
 const preSowingN=nr?.status==='REFERENCE_N_BUDGET'&&nr.candidate_id==='N_BASE_REFERENCE'&&nr.timing==='AT_SOWING_BROADCAST_REFERENCE'&&nr.test_only===true&&nr.production_eligible===false&&nr.action_authority===false&&nr.program_fact_id===x.program_fact_id&&nr.season_id===x.scope.season_id&&keys.slice(0,4).every(k=>nr.scope?.[k]===x.scope[k])&&nutrientCutoff!==null&&nutrientCutoff<=x.now_ms;

 // Resource sharing is NOT an automatic priority decision. If the same
 // stock cannot cover all distinct scientific reference measures, defer all
 // relevant conflicting measures; never count the same stock for each.
 const conflicting=new Set<string>();
 for(const row of rows){
  if(row.available_quantity===null)continue;
  const peers=rows.filter(z=>z.resource_ref===row.resource_ref&&!displayOnly(z.candidate_id));
  const q=peers.map(z=>candidates.find(k=>k.c.candidate_id===z.candidate_id)?.c.total_reference_quantity??engineering.find(k=>k.candidate_id===z.candidate_id)?.quantity);
  if(peers.length>1&&(q.some(v=>v===null||v===undefined||!sane(v))||(q as number[]).reduce((a,b)=>a+b,0)>row.available_quantity))
    for(const z of peers)conflicting.add(z.candidate_id);
 }
 const lines=candidates.map(({phase,c}):Line=>{
  const row=rows.find(z=>z.candidate_id===c.candidate_id&&z.quantity_unit===c.quantity_unit),q=c.total_reference_quantity;
  const available=row?.available_quantity??null;
  const shortage=q!==null&&available!==null?Math.max(0,q-available):null;
  const l={candidate_id:c.candidate_id,phase,measure:c.measure,required_quantity:q,quantity_unit:c.quantity_unit,resource_ref:row?.resource_ref??null,resource_available_quantity:available,shortfall_quantity:shortage,proposed_window:null as Window|null,science_window_ref:null as string|null,action_authority:false as const};
  const result=(status:Line['status'],reason:string):Line=>({...l,status,reason});
  if(q===0)return result('NO_WORK_NEEDED','ZERO_REFERENCE_QUANTITY_NO_WORK');
  if(!positive(q))return result('AWAIT_QUANTITY','EXACT_SCIENTIFIC_MEASURE_QUANTITY_NOT_ESTABLISHED');
  if(!row||available===null)return result('AWAIT_RESOURCE','CURRENT_SCOPED_RESOURCE_QUANTITY_NOT_ESTABLISHED');
  if(shortage!==null&&shortage>0)return result('HOLD_SHORTFALL','SIMULATED_RESOURCE_INSUFFICIENT');
  if(conflicting.has(c.candidate_id))return result('HOLD_SHARED_RESOURCE_CONFLICT','SHARED_SIMULATED_RESOURCE_REQUIRES_ALLOCATION');
  // Only sowing currently exposes independently supported, scoped dated
  // candidate windows. A phase label, review deadline or null dose does not
  // authorize inventing the timing of a fertilization or irrigation task.
  // A base N timing reference may share the *current scientific
  // sowing window*, never a generic phase label or invented date.
  const timed=(c.measure.kind==='SOWING'||c.candidate_id==='N_BASE_REFERENCE'&&c.measure.kind==='BASE_FERTILIZATION'&&preSowingN);
  if(!timed||!sw.length||row.duration_ms===null)return result('AWAIT_SCIENCE_WINDOW','APPLICABLE_WORK_WINDOW_OR_DURATION_NOT_ESTABLISHED');
  const old=prior?.lines.find(z=>z.candidate_id===c.candidate_id),oldw=old?.proposed_window;
  if(oldw&&oldw.end_ms>x.now_ms&&oldw.end_ms-oldw.start_ms===row.duration_ms&&oldw.end_ms<=refs!.valid_until_ms&&row.windows.some(w=>w.start_ms<=oldw.start_ms&&oldw.end_ms<=w.end_ms)){const source=sw.find(w=>w.start_ms<=oldw.start_ms&&oldw.end_ms<=w.end_ms);if(source)return {...l,status:'CONDITIONAL_SCHEDULE_REFERENCE',reason:'EARLIEST_SUPPORTED_CONDITIONAL_WINDOW_NOT_RESERVATION',proposed_window:oldw,science_window_ref:source.ref};}
  const feasible=sw.flatMap(s=>row.windows.flatMap(w=>{
   const start=Math.max(s.start_ms,w.start_ms,x.now_ms),end=Math.min(s.end_ms,w.end_ms,refs!.valid_until_ms);
   return end-start>=row.duration_ms!?[{start_ms:start,end_ms:start+row.duration_ms!,ref:s.ref}]:[];
  })).sort((a,b)=>a.start_ms-b.start_ms||a.ref.localeCompare(b.ref));
  if(!feasible.length)return result('HOLD_RESOURCE_WINDOW','NO_OVERLAP_IN_CURRENT_SCIENCE_AND_SIMULATED_RESOURCE_WINDOW');
  const first=feasible[0];return {...l,status:'CONDITIONAL_SCHEDULE_REFERENCE',reason:'EARLIEST_SUPPORTED_CONDITIONAL_WINDOW_NOT_RESERVATION',proposed_window:{start_ms:first.start_ms,end_ms:first.end_ms},science_window_ref:first.ref};
 });
 // Keep missing/withdrawn qualification absent. No change to any ordinary
 // agricultural candidate and no native work draft for this engineering lane.
 for(const q of engineering){
  const row=rows.find(r=>r.candidate_id===q.candidate_id),available=row?.available_quantity??null;
  const line:Line={candidate_id:q.candidate_id,phase:q.kind==='HARVEST_SIMULATION'?'HARVEST':'CROP_MANAGEMENT',measure:{kind:q.kind,area_ha:null,condition:q.qualification},engineering_qualification:structuredClone(q),required_quantity:q.quantity,quantity_unit:q.quantity_unit,resource_ref:row?.resource_ref??null,resource_available_quantity:available,shortfall_quantity:available===null?null:Math.max(0,q.quantity-available),status:'AWAIT_RESOURCE',reason:'CURRENT_SCOPED_RESOURCE_QUANTITY_NOT_ESTABLISHED',proposed_window:null,science_window_ref:null,action_authority:false};
  if(row&&available!==null){
   if(validModeledNTopQualificationV1(q)&&(!positive(row.simulated_throughput_kg_h)||row.duration_ms===null||q.quantity>row.simulated_throughput_kg_h*row.duration_ms/3600000)){line.status='HOLD_RESOURCE_WINDOW';line.reason='MODELED_N_TOP_THROUGHPUT_NOT_ESTABLISHED';}
   else if(available<q.quantity){line.status='HOLD_SHORTFALL';line.reason='SIMULATED_RESOURCE_INSUFFICIENT';}
   else if(conflicting.has(q.candidate_id)){line.status='HOLD_SHARED_RESOURCE_CONFLICT';line.reason='SHARED_SIMULATED_RESOURCE_REQUIRES_ALLOCATION';}
   else{
    const w=row.duration_ms===null?undefined:row.windows.map(w=>({start_ms:Math.max(x.now_ms,w.start_ms,q.window.start_ms),end_ms:Math.min(w.end_ms,q.window.end_ms,q.valid_until_ms,refs!.valid_until_ms)})).filter(w=>w.end_ms-w.start_ms>=row.duration_ms!).sort((a,b)=>a.start_ms-b.start_ms)[0];
    if(w){line.status='CONDITIONAL_SCHEDULE_REFERENCE';line.reason='ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC';line.proposed_window={start_ms:w.start_ms,end_ms:w.start_ms+row.duration_ms!};line.science_window_ref=q.contract_sha256;}
    else{line.status='HOLD_RESOURCE_WINDOW';line.reason='NO_OVERLAP_IN_CURRENT_ENGINEERING_AND_SIMULATED_RESOURCE_WINDOW';}
   }
  }
  lines.push(line);
 }
 if(exhausted&&exhaustedRow)lines.push({candidate_id:'TEST_ONLY_HARVEST_WORK',phase:'HARVEST',measure:{kind:'HARVEST_SIMULATION',area_ha:null,condition:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC'},required_quantity:0,quantity_unit:'KG_HARVEST_CAPACITY',resource_ref:exhaustedRow.resource_ref,resource_available_quantity:0,shortfall_quantity:0,status:'NO_WORK_NEEDED',reason:'INDEPENDENT_MODELED_HARVEST_STOCK_EXHAUSTED_NOT_AGRONOMIC',proposed_window:null,science_window_ref:null,action_authority:false});
 const status=engineering.length||exhausted?'REFERENCE_ARRANGEMENT':baseline.status==='SOURCE_NOT_CURRENT'?'SCIENCE_NOT_CURRENT':!lines.length?'AWAITING_APPLICABLE_SCIENCE':'REFERENCE_ARRANGEMENT';
 const resource_status=refs?'SIMULATED_RESOURCE_REFERENCE_CURRENT':'RESOURCE_UNKNOWN';
 const fingerprint=digest({scope:x.scope,program_fact_id:x.program_fact_id,status,resource_status,...(exhausted?{harvest_exhaustion_sha256:exhausted.content_sha256}:{}),...(settled.length?{settled_candidate_ids:settled}:{}),lines:lines.map(semanticLine)});
 const changes:AutonomousSeasonPlanReviewV1['changes']=[];
 for(const l of lines){const old=prior?.lines.find(v=>v.candidate_id===l.candidate_id);
  if(!old)changes.push({candidate_id:l.candidate_id,kind:'ADDED'});
  else if(digest(semanticLine(old))!==digest(semanticLine(l)))changes.push({candidate_id:l.candidate_id,kind:'UPDATED'});}
 for(const l of prior?.lines??[])if(!lines.some(x=>x.candidate_id===l.candidate_id))changes.push({candidate_id:l.candidate_id,kind:'REMOVED'});
 return {scope:structuredClone(x.scope),program_fact_id:x.program_fact_id,status,revision:prior?prior.revision+(prior.semantic_sha256===fingerprint?0:1):1,semantic_sha256:fingerprint,...(exhausted?{harvest_exhaustion:exhausted}:{}),...(settled.length?{settled_candidate_ids:settled}:{}),source_science_sha256:engineering.length||exhausted?digest({reference:baseline.input_sha256,engineering:engineering.map(q=>q.contract_sha256),...(exhausted?{model_exhaustion:exhausted.content_sha256}:{})}):baseline.input_sha256,resource_source_ref:refs?.source_ref??null,lines,changes,resource_status,optimization_status:'NO_COMPARABLE_SCIENTIFIC_YIELD_COST_OUTCOMES',test_only:true,production_hold:true,physical_execution:false,action_authority:false};
}
