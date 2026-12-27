// Trusted TEST_ONLY composition between current native planning and the existing
// modeled irrigation executor. Device/Skill/connection admission is independent;
// a resource or scientific reference never grants authority. This file neither
// registers a device nor selects a production stage, nor writes actual facts.
import {createHash} from 'node:crypto';
import type {Pool} from 'pg';
import type {ProductTrialConsentV1 as Consent,ManagerAutonomousProductTrialCompositionV1 as Composition} from './manager_autonomous_product_trial_v1.js';
import type {createManagerAutonomousNativeReaderV1} from './manager_autonomous_native_reader_v1.js';
import type {AutonomousReferenceCheckpointV1 as Checkpoint} from './manager_autonomous_reference_loop_v1.js';
import type {runAutonomousVirtualIrrigationV1,AutonomousVirtualIrrigationReceiptV1 as Receipt} from './manager_autonomous_virtual_irrigation_v1.js';
import {createManagerConnectedSimulatedResourcePlanningPortV1,type SimulatedResourceDiscoveryAdmissionV1} from './manager_simulated_device_resource_reader_v1.js';
import type {SimulatedDeviceConnectionGrantV1} from '../routes/manager_simulated_device_connection_v1.js';
type Prepared=Awaited<ReturnType<Composition['prepare']>>;
type Snapshot=Awaited<ReturnType<ReturnType<typeof createManagerAutonomousNativeReaderV1>['readSnapshot']>>;
type Grant=Parameters<typeof runAutonomousVirtualIrrigationV1>[2];
type Bound=Parameters<typeof runAutonomousVirtualIrrigationV1>[1];
type MaybePromise<T>=T|Promise<T>;
type FieldScope=Pick<Consent['scope'],'tenant_id'|'project_id'|'group_id'|'field_id'>;
const fieldKeys=['tenant_id','project_id','group_id','field_id'] as const;
const keys=[...fieldKeys,'season_id','program_id'] as const;
const sha=(v:string)=>createHash('sha256').update(v).digest('hex');
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0;
const nonnegative=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const ms=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const same=(a:Checkpoint['scope'],b:Checkpoint['scope'])=>keys.every(k=>id(a[k])&&a[k]===b[k]);
export type FieldSimulatedIrrigationPolicyV1={
 purpose:'FIELD_SIMULATED_IRRIGATION_TEST_ONLY';status:'ACTIVE';scope:FieldScope;actor_id:string;owner_ref:string;
 grant_ref:string;valid_until_ms:number;device_id:string;resource_ref:string;binding_ref:string;valve_id:string;
 facility_ref:string;max_area_m2:number;max_depth_mm:number;efficiency:number;
 water_price_currency:'EUR'|'CNY';water_price_per_m3:number;price_ref:string;
 test_only:true;production_hold:true;physical_execution:false;action_authority:false;
};
export type LocalSimulatedAssetConfigV1={
 pool:Pick<Pool,'query'>;consent:Consent;current:()=>boolean;serviceCurrent:()=>MaybePromise<boolean>;
 // These ports are from separate local owner/device/source admission; never
 // synthesized from START, a manager request, display or telemetry.
 readConnectionGrant:()=>MaybePromise<SimulatedDeviceConnectionGrantV1|null>;
 readResourceAdmission:()=>MaybePromise<{actor_id:string;admission:SimulatedResourceDiscoveryAdmissionV1}|null>;
 readPolicy:()=>MaybePromise<FieldSimulatedIrrigationPolicyV1|null>;
 // Exact existing native reader; preview and current normalized observation
 // must refer to the current saved Program and the same event.
 readSnapshot:()=>Promise<Snapshot>;latestObservationRef:()=>MaybePromise<string|null>;
 // The independently admitted virtual world owns raw resource publication,
 // and replays durable model effects by receipt id. Not a real resource
 // controller. Both consumers must be idempotent across restart.
 refreshResourceState?:()=>Promise<void>;
 applyResourceEffect:(receipt:Receipt)=>Promise<boolean>;
 applyWaterEffect:(receipt:Receipt)=>Promise<string|null>;
 subscribeRaw?:(notify:(ref:string)=>void)=>()=>void;
 onOutcome?:Prepared['ports']['onOutcome'];onError?:Prepared['ports']['onError'];clock?:()=>number;
};
export function prepareManagerLocalSimulatedAssetV1(cfg:LocalSimulatedAssetConfigV1){
 const c=structuredClone(cfg.consent),clock=cfg.clock??Date.now,{program_fact_id,...scope}=c.scope;
 let closed=false;
 let issued:{checkpoint:Checkpoint;grant:Grant;bound:Bound;resourceSource:string;policyPin:string}|null=null;
 const applied=new Map<string,string|null>();
 const inFlight=new Set<string>();
 const live=async()=>!closed&&cfg.current()&&ms(clock())&&clock()<c.valid_until_ms&&await cfg.serviceCurrent();
 if(process.env.NODE_ENV==='production'||c.test_only!==true||c.production_hold!==true||c.physical_execution!==false||c.reference_only===true||
    !keys.every(k=>id(scope[k]))||!id(program_fact_id)||![c.actor_id,c.owner_ref,c.approval_ref].every(id)||!ms(c.valid_until_ms)||
    !positive(c.max_model_water_m3)||!Number.isSafeInteger(c.max_model_operations??1)||(c.max_model_operations??1)<1)throw Error('LOCAL_SIMULATED_ASSET_CONSENT_INVALID');
 const readPolicy=async()=>{
  if(!await live())return null;
  const p=structuredClone(await cfg.readPolicy());
  if(!p||p.purpose!=='FIELD_SIMULATED_IRRIGATION_TEST_ONLY'||p.status!=='ACTIVE'||!fieldKeys.every(k=>p.scope[k]===scope[k])||
     p.actor_id!==c.actor_id||p.owner_ref!==c.owner_ref||p.test_only!==true||p.production_hold!==true||p.physical_execution!==false||p.action_authority!==false||
     ![p.device_id,p.grant_ref,p.resource_ref,p.binding_ref,p.valve_id,p.facility_ref,p.price_ref].every(id)||!ms(p.valid_until_ms)||p.valid_until_ms<=clock()||
     p.binding_ref!=='bind_'+sha(['device_bound_to_field_v1',scope.tenant_id,p.device_id,scope.field_id].join('|'))||
     !positive(p.max_area_m2)||!positive(p.max_depth_mm)||!positive(p.efficiency)||p.efficiency>1||
     !['EUR','CNY'].includes(p.water_price_currency)||!nonnegative(p.water_price_per_m3)||!await live())return null;
  return p;
 };
 const planning=createManagerConnectedSimulatedResourcePlanningPortV1({
  db:{query:async(sql,values)=>cfg.pool.query(sql,values)},scope,program_fact_id:program_fact_id,actor_id:c.actor_id,
  consent_valid_until_ms:c.valid_until_ms,grantCurrent:live,readConnectionGrant:cfg.readConnectionGrant,now_ms:clock,
  async readResourceAdmission(){
   const p=await readPolicy(),r=await cfg.readResourceAdmission();
   if(!p||!r||r.actor_id!==c.actor_id||!r.admission.roles.WATER_RESERVOIR||
      r.admission.roles.WATER_RESERVOIR.resource_ref!==p.resource_ref)return null;
   // This adapter enables only an independent single reservoir. Other
   // admitted connections may exist, but a duplicate resource role is not
   // resolved by selecting an arbitrary device or inventing a supply.
   const readIds=r.admission.readCurrentDeviceIds,initial=await readIds();
   if(!Array.isArray(initial)||initial.length!==1||initial[0]!==p.device_id)return null;
   return {actor_id:r.actor_id,admission:{...r.admission,valid_until_ms:Math.min(p.valid_until_ms,r.admission.valid_until_ms),
    async readCurrentDeviceIds(){const a=await readPolicy(),ids=await readIds();return a&&JSON.stringify(a)===JSON.stringify(p)&&ids?.length===1&&ids[0]===p.device_id?ids:null;}}};
  }
 });
 const isReference=(q:Checkpoint)=>same(scope,q.scope)&&q.program_fact_id===program_fact_id&&q.approval_ref===c.approval_ref&&
  q.test_only===true&&q.production_hold===true&&q.physical_execution===false&&q.action_authority===false&&
  q.state==='REVIEW_REQUIRED'&&q.reason==='IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED'&&q.candidate_ids.length===1&&q.candidate_ids[0]==='IRRIGATION_REVIEW'&&id(q.source_event_ref);
 async function select(q:Checkpoint){
  if(!isReference(q)||!await live()||q.source_event_ref!==await cfg.latestObservationRef())return null;
  const p=await readPolicy();if(!p)return null;
  const snap=await cfg.readSnapshot(),plan=snap.production_plan,preview=plan?.sources?.current_science_preview as any;
  if(!same(scope,snap.scope)||snap.program_fact_id!==program_fact_id||!['DRAFT','ACTIVE'].includes(snap.program_status)||
     snap.test_only!==true||snap.action_authority!==false||plan.program_fact_id!==program_fact_id||plan.season_id!==scope.season_id||
     preview?.status!=='CURRENT_REFERENCE_PREVIEW'||preview.test_only!==true||preview.production_eligible!==false||preview.action_authority!==false||
     preview.persisted!==false||!Array.isArray(preview.candidates)||preview.candidates.filter((x:any)=>x?.candidate_id==='IRRIGATION_REVIEW'&&x.action_authority===false).length!==1)return null;
  const area=Number(plan.context.planned_area_ha)*10000;
  const comparison=preview.irrigation_method_comparison,options=Array.isArray(comparison?.options)?comparison.options.filter((x:any)=>x.facility_ref===p.facility_ref&&x.efficiency===p.efficiency):[];
  const upper=options[0]?.gross_upper_bound_mm,daily=comparison?.plan_daily_limit_mm;
  if(!positive(plan.context.planned_area_ha)||!positive(area)||area>p.max_area_m2||options.length!==1||!positive(upper)||!positive(daily))return null;
  const r=await planning.readSimulatedResources({scope,program_fact_id:program_fact_id,candidate_ids:['IRRIGATION_REVIEW']});
  const water=r?.rows.filter(x=>x.candidate_id==='IRRIGATION_REVIEW'&&x.quantity_unit==='M3_GROSS'&&x.resource_ref===p.resource_ref);
  if(!r||water?.length!==1||!positive(water[0].available_quantity)||!positive(water[0].simulated_flow_m3_h))return null;
  const now=clock(),window=water[0].windows.find(x=>x.start_ms<=now&&x.end_ms>now);
  if(!window)return null;
  const expiry=Math.min(c.valid_until_ms,p.valid_until_ms,r.valid_until_ms,window.end_ms);
  // Only contiguous current capacity counts. A small time reserve prevents
  // selecting an operation that fits only if validation takes zero time.
  const deliverable=Math.min(water[0].available_quantity,water[0].simulated_flow_m3_h*Math.max(0,expiry-now-1000)/3600000);
  const depth=Math.min(p.max_depth_mm,upper,daily,deliverable*1000/area,c.max_model_water_m3*1000/area);
  if(!positive(depth)||!await live()||q.source_event_ref!==await cfg.latestObservationRef()||JSON.stringify(await readPolicy())!==JSON.stringify(p))return null;
  const bound:Bound={program_fact_id:program_fact_id,candidate_id:'IRRIGATION_REVIEW',action_authority:false,test_only:true,
   gross_upper_bound_mm:upper,plan_daily_limit_mm:daily,facility_ref:p.facility_ref};
  const grant:Grant={scope,approval_ref:c.approval_ref,grant_ref:p.grant_ref,valid_until_ms:expiry,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',
   production_hold:true,physical_execution:false,allowed_gross_depth_mm:depth,area_m2:area,flow_lpm:water[0].simulated_flow_m3_h*1000/60,efficiency:p.efficiency,
   available_water_m3:water[0].available_quantity,water_price_currency:p.water_price_currency,water_price_per_m3:p.water_price_per_m3,price_ref:p.price_ref,
   resource_ref:p.resource_ref,binding_ref:p.binding_ref,device_id:p.device_id,valve_id:p.valve_id};
  return {checkpoint:structuredClone(q),grant,bound,resourceSource:r.source_ref,policyPin:JSON.stringify(p)};
 }
 const resolveVirtualInputs:Prepared['ports']['resolveVirtualInputs']=async q=>{
  issued=await select(q);
  return issued?{bound:structuredClone(issued.bound),grant:structuredClone(issued.grant)}:null;
 };
 // The existing host may lower the quantity for cumulative/day limits.
 // No other field of the issued grant may change. Re-read current native
 // preview, exact independent resource/connection and same source event.
 const grantCurrent=async(g:Grant)=>{
  const i=issued;if(!i||!positive(g.allowed_gross_depth_mm)||g.allowed_gross_depth_mm>i.grant.allowed_gross_depth_mm||g.modeled_window_duration_ms!==undefined||
    JSON.stringify({...g,allowed_gross_depth_mm:i.grant.allowed_gross_depth_mm})!==JSON.stringify(i.grant)||clock()>=g.valid_until_ms)return false;
  const next=await select(i.checkpoint);
  return !!next&&next.resourceSource===i.resourceSource&&next.policyPin===i.policyPin&&JSON.stringify(next.bound)===JSON.stringify(i.bound)&&
   g.allowed_gross_depth_mm<=next.bound.gross_upper_bound_mm&&g.allowed_gross_depth_mm<=next.bound.plan_daily_limit_mm&&
   g.area_m2===next.grant.area_m2&&g.flow_lpm===next.grant.flow_lpm&&g.available_water_m3===next.grant.available_water_m3&&
   g.allowed_gross_depth_mm*g.area_m2/1000<=next.grant.available_water_m3&&
   clock()+Math.ceil(g.allowed_gross_depth_mm*g.area_m2/g.flow_lpm*60000)<=Math.min(g.valid_until_ms,next.grant.valid_until_ms)&&await live();
 };
 const refreshResourceState=async()=>{if(await readPolicy()&&await live())await cfg.refreshResourceState?.();};
 const applyModeledReceipt=async(r:Receipt)=>{
  // Existing product journal has already persisted the modeled result.
  // The downstream effects are independent environment-only ports. If the
  // first effect became uncertain, do not consume again; retry requires
  // their durable keyed reconciliation (not a second modeled work).
  const i=issued,p=await readPolicy();
  if(!i||!p||!await live()||i.policyPin!==JSON.stringify(p)||!id(r.receipt_id)||!same(scope,r.scope)||r.program_fact_id!==program_fact_id||
     r.receipt_id!=='sim-'+sha(JSON.stringify([keys.map(k=>scope[k]),c.approval_ref,p.grant_ref,program_fact_id,i.checkpoint.source_event_ref]))||
     r.approval_ref!==c.approval_ref||r.grant_ref!==p.grant_ref||r.resource_ref!==p.resource_ref||r.source_event_ref!==i.checkpoint.source_event_ref||
     r.test_only!==true||r.production_hold!==true||r.physical_execution!==false||r.formal_eligible!==false||r.native_receipt!==false||r.actual_consumption!==false||
     r.cost.actual_cost!==null||!positive(r.cost.modeled_water_m3)||r.cost.modeled_water_m3>i.grant.available_water_m3||
     r.simulation.status!=='SIMULATED_MODEL_RESULT_TEST_ONLY'||!positive(r.simulation.approved_depth_mm)||r.simulation.approved_depth_mm>i.grant.allowed_gross_depth_mm||
     Math.abs(r.cost.modeled_water_m3-r.simulation.approved_depth_mm*i.grant.area_m2/1000)>1e-7||
     Math.abs(r.remaining_virtual_water_m3-(i.grant.available_water_m3-r.cost.modeled_water_m3))>1e-7||
     Math.abs(r.cost.modeled_water_m3-r.simulation.simulated_calculated_volume_l/1000)>1e-7||
     r.cost.currency!==p.water_price_currency||r.cost.unit_price_per_m3!==p.water_price_per_m3||r.cost.price_ref!==p.price_ref)return null;
  if(applied.has(r.receipt_id))return applied.get(r.receipt_id)??null;
  if(inFlight.has(r.receipt_id))return null;
  inFlight.add(r.receipt_id);
  try{
   if(!await cfg.applyResourceEffect(structuredClone(r))||!await live()||JSON.stringify(await readPolicy())!==JSON.stringify(p))return null;
   const ref=await cfg.applyWaterEffect(structuredClone(r));
   if(ref!==null&&!id(ref))throw Error('LOCAL_SIMULATED_ASSET_EFFECT_REF_INVALID');
   if(ref!==null&&await live())applied.set(r.receipt_id,ref);
   return await live()?ref:null;
  }finally{inFlight.delete(r.receipt_id);}
 };
 const ports:Prepared['ports']={clock,virtual:{clock,grantCurrent},resolveVirtualInputs,applyModeledReceipt,
  subscribe(fn){return cfg.subscribeRaw?.(fn)??(()=>{});},onOutcome:cfg.onOutcome??(()=>{}),onError:cfg.onError??(()=>{})};
 return {planning,ports,refreshResourceState,close(){closed=true;issued=null;}};
}
