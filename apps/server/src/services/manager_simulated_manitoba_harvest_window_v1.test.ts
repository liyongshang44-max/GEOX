import {createManagerAutonomousReferenceLoopV1} from './manager_autonomous_reference_loop_v1.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createIsolatedAutonomousProductJournalV1,type ModeledSeasonCompletionEvidenceV1} from '../domain/program/manager_autonomous_native_checkpoint_store_v1.js';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {prepareManagerSimulatedMeasureV1,verifyManagerSimulatedMeasureReceiptV1,type SimulatedMeasureConsentV1,type SimulatedMeasurePrepareInputV1,type SimulatedMeasurePortsV1,type SimulatedMeasureBindingV1,type ObservedSimulatedMeasureReceiptV1} from './manager_simulated_measure_receipt_v1.js';
import {admitSimulatedScenarioObservationV1 as admit,simulatedScenarioCalendarDigestV1 as cd,type SimulatedScenarioCalendarV1,type SimulatedScenarioHistoryV1} from './manager_simulated_scenario_calendar_v1.js';
import {projectManitobaSimulatedHarvestWindowV1 as project,readManitobaSimulatedHarvestWindowV1 as readWindow,verifyManitobaHarvestOriginalsV1,verifyManitobaDirectMaturityOriginalV1,MANITOBA_DIRECT_MATURITY_ORIGINAL_SHA256_V1,MANITOBA_HARVEST_RAW_ROLE_METRICS_V1 as roles,MANITOBA_A_HARVEST_RAW_ROLE_METRICS_V1 as aRoles,MANITOBA_GRAIN_HARVEST_SOURCE_DIGEST_V1 as source,type ManitobaHarvestWindowInputV1} from './manager_simulated_manitoba_harvest_window_v1.js';
import {prepareSimulatedHarvestDeviceEffectV1 as move,consumeCommittedSimulatedHarvestEffectV1 as consume,projectCommittedHarvestDeviceRawV1 as raw,validateSimulatedHarvestDeviceEffectV1,type SimulatedHarvestDeviceStateV1,type SimulatedHarvestDeviceClaimV1,type SimulatedHarvestDeviceRunV1,type SimulatedHarvestDeviceEffectV1} from './manager_simulated_harvest_device_effect_v1.js';
import {readManagerSimulatedHarvestObservationV1,validateSimulatedHarvestObservationIntegrityV1} from './manager_simulated_harvest_observation_v1.js';

const scope={tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field',season_id:'season',program_id:'program'},flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const,day='2030-08-01',program_fact_id='program-fact';
const signed=<T extends object>(body:T)=>({...body,content_sha256:digest(body)});
const revise=<T extends {content_sha256:string}>(r:T,delta:object)=>{const {content_sha256,...body}=r;return signed({...body,...delta}) as T;};
const entries=Object.entries(roles) as [keyof typeof roles,readonly (readonly [string,string])[]][];
const devices=Object.fromEntries(entries.map(([n])=>[n,'dev-'+n])) as Record<keyof typeof roles,string>;
const config=(device_id:string,metrics:readonly (readonly [string,string])[])=>({device_id,source:'sim',max_age_ms:7200000,modeled_day_metric:'day',calendar_sha256_metric:'calendar',observations:metrics.map(([metric,unit])=>({metric,unit}))});
async function fixture(moisture=24.8,uncertainty=.2,options:{risk?:boolean;drying?:boolean;mature?:boolean;extraSample?:boolean;harvestWallOffset?:number}={}){
 const calendar:SimulatedScenarioCalendarV1={...flags,scope,program_fact_id,crop_code:'CORN',scenario_ref:'sim',start_day:'2030-04-01',end_day:day,bindings:[config('seeder',[['ready','bool'],['receipt_token','sha256'],['receipt_quantity','seed']]),...entries.map(([n,metrics])=>config(devices[n],metrics))]};
 const hash=cd(calendar),window={...flags,scope,program_fact_id,approval_ref:'approval',not_before_ms:100,valid_until_ms:7200000};
 let h:SimulatedScenarioHistoryV1|null=null,t=200;const evaluationWall=1000+(options.harvestWallOffset??0);const all:any[]=[],bindings:any[]=[];
 const row=(d:string,metric:string,unit:string,value:unknown)=>{const x=createHash('sha256').update([scope.tenant_id,d,metric,t].join('|')).digest('hex');return {fact_id:'raw_'+x,source:'sim',record_json:{type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(t).toISOString(),entity:{tenant_id:scope.tenant_id,device_id:d},payload:{source:'sim',source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',telemetry_id:x,metric,unit,value,ts_ms:t}}};};
 const event=(d:string,values:readonly (readonly [readonly [string,string],unknown])[],receipt?:ObservedSimulatedMeasureReceiptV1,increment=true,modelDay=d==='seeder'?'2030-04-01':day)=>{if(increment)t+=10;const rows=values.map(([m,v])=>row(d,...m,v)),p=rows[0],binding={tenant_id:scope.tenant_id,field_id:scope.field_id,device_id:d,bound_at_ms:100};rows.push(row(d,'day','ISO_DATE',modelDay),row(d,'calendar','sha256',hash));const r=admit({calendar,expected_calendar_sha256:hash,window,wall_now_ms:evaluationWall,grant_current:true,as_of_modeled_day:modelDay,prior:h,event:{source_event_ref:p.fact_id,primary_raw_fact_id:p.fact_id,device_id:d,modeled_day:modelDay,wall_observed_at_ms:t,binding,rows,kind:receipt?'SOWING_RECEIPT':'OBSERVATION'},...(receipt?{sowing_receipt:receipt}:{})});if(r.status!=='ADMITTED')throw Error(JSON.stringify(r));h=r.history;all.push(...rows);if(!bindings.some(b=>b.device_id===d))bindings.push(binding);return {id:p.fact_id,hash:digest([p.record_json.payload.value,p.record_json.payload.unit,t])};};
  const ready=event('seeder',[[['ready','bool'],true]]);
  const consent:SimulatedMeasureConsentV1={scope,program_fact_id,candidate_id:'SOWING_REFERENCE',kind:'SOWING',approval_ref:'approval',grant_ref:'grant',max_quantity:100,quantity_unit:'SEEDS',valid_until_ms:10000,...flags};
  const binding:SimulatedMeasureBindingV1={scope,program_fact_id,candidate_id:'SOWING_REFERENCE',kind:'SOWING',resource_ref:'stock',device_id:'seeder',source:'sim',max_age_ms:1000,capability_metric:'ready',price_metric:'price',currency:'EUR',receipt_token_metric:'receipt_token',receipt_quantity_metric:'receipt_quantity'};
  const measure={kind:'SOWING',area_ha:1,depth_cm:3.5,seed_rate_seeds_per_ha:100,condition:'TEST_ONLY'};
  const line={candidate_id:'SOWING_REFERENCE',phase:'SOWING',measure,required_quantity:100,quantity_unit:'SEEDS',resource_ref:'stock',resource_available_quantity:100,shortfall_quantity:0,status:'CONDITIONAL_SCHEDULE_REFERENCE',reason:'EARLIEST_SUPPORTED_CONDITIONAL_WINDOW_NOT_RESERVATION',proposed_window:{start_ms:200,end_ms:10000},science_window_ref:'science',action_authority:false};
  const plan={scope,program_fact_id,status:'REFERENCE_ARRANGEMENT',revision:1,semantic_sha256:'a'.repeat(64),source_science_sha256:'b'.repeat(64),resource_source_ref:'resource-snapshot',lines:[line],changes:[],resource_status:'SIMULATED_RESOURCE_REFERENCE_CURRENT',optimization_status:'NO_COMPARABLE_SCIENTIFIC_YIELD_COST_OUTCOMES',...flags} as SimulatedMeasurePrepareInputV1['plan'];
  const rows=[row('seeder','ready','bool',true),row('seeder','price','EUR/seed',.1)];
  const resource={scope,program_fact_id,source_ref:'resource-snapshot',observed_at_ms:t,valid_until_ms:10000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:'SOWING_REFERENCE',resource_ref:'stock',available_quantity:100,quantity_unit:'SEEDS',duration_ms:9800,windows:[{start_ms:200,end_ms:10000}]}]} as const;
  const sowPorts:SimulatedMeasurePortsV1={clock:()=>t,bindings:[binding],grantCurrent:async()=>true,readResources:async()=>({...resource,rows:resource.rows.map(r=>({...r,windows:[...r.windows]}))}),db:{async query(sql,v){assert.match(sql,/^SELECT/);if(sql.includes('device_binding_index'))return {rows:[{field_id:scope.field_id,bound_ts_ms:100}]};return {rows:rows.filter(r=>r.record_json.payload.metric===v[2])};}}};
  const prepared=await prepareManagerSimulatedMeasureV1({plan,candidate_id:'SOWING_REFERENCE',source_event_ref:ready.id,consent},sowPorts);
  if(prepared.status!=='PREPARED')throw Error(prepared.reason);
  t+=10;const values=[[['receipt_quantity','seed'],100],[['receipt_token','sha256'],prepared.prepared.input_sha256]] as const;
  rows.push(...values.map(([m,v])=>row('seeder',m[0],m[1],v)));
  const receipt=await verifyManagerSimulatedMeasureReceiptV1(prepared.prepared,consent,sowPorts);
  if(receipt.status!=='SIMULATED_OBSERVED')throw Error(receipt.reason);
  event('seeder',values,receipt.receipt,false,'2030-04-01');
 t+=options.harvestWallOffset??0;
 const start=day+'T13:00:00.000Z',end=day+'T16:00:00.000Z';
 const vals:Record<keyof typeof roles,unknown[]>={kernel:[moisture,uncertainty,'sample-a'],phenology:[options.mature??true],access:[true],weather:[true,start,end],equipment:[true,start,end],risk:[options.risk??true,true,true,true],calibration:[true,devices.equipment],transport:[700],reception:[650],drying:[500,options.drying??true,15],storage:[600,true]};
 for(const [n,metrics] of entries)event(devices[n],metrics.map((m,j)=>[m,vals[n][j]]));
 if(options.extraSample)event(devices.kernel,roles.kernel.map((m,j)=>[m,[31,.1,'sample-b'][j]]));
 const q=signed({...flags,formal_eligible:false,scientific_qualification:'NOT_ESTABLISHED',harvest_schedule_established:false,scope,program_fact_id,region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:'test-cultivar',boundary_sha256:'b'.repeat(64),calendar_sha256:hash,approval_ref:'independent-permit',independent_review_ref:'independent-review',source_digest:source,valid_from_ms:100,valid_until_ms:7200000,qualification:'TEST_ONLY_BOUNDED_TECHNICAL_OPERATION_MODEL',kernel_support:'INDEPENDENT_REPRESENTATIVE_WET_BASIS_PREHARVEST',phenology_support:'INDEPENDENT_REPRESENTATIVE_BLACK_LAYER_PREHARVEST',devices} as const);
 const current_identity={scope,program_fact_id,region:q.region,crop_code:q.crop_code,product_type:q.product_type,cultivar_id:q.cultivar_id,boundary_sha256:q.boundary_sha256};
 const input:ManitobaHarvestWindowInputV1={calendar,history:h!,window,permit:q,current_identity,logical_as_of:day+'T12:00:00.000Z',now_ms:evaluationWall,rows:all,bindings};
 // Trust-port unit proof only. Actual source bytes are separately tested below.
 const path=process.env.GEOX_MANITOBA_RESEARCH_ORIGINALS;
 const ports={verifyOriginals:()=>path?verifyManitobaHarvestOriginalsV1({source:readFileSync(path+'/manitoba-harvest.html'),copyright:readFileSync(path+'/manitoba-copyright.html'),rights:readFileSync(path+'/OpenMB-Information-Data-Use-Licence.pdf')}):true,permitCurrent:()=>true,identityCurrent:()=>true,grantCurrent:()=>true,rawCurrent:()=>true};
 return {input,ports,sowReceipt:receipt.receipt,sowPlan:plan};
}
const reasonOf=(r:ReturnType<typeof project>)=>r.status==='HOLD'?r.reason:null;
// Unit seam for the independent A origin reader + the original retained raw
// admission validator. The actual native dual placement receipt/effect
// integration is separately proven in the original Asset PGlite test.
test('A settled original chronology requires independently admitted direct maturity exclusions and no B or legacy planting origin',async()=>{
 const f=await fixture();
 const {input:old,ports}=f;
 const chronology=signed({semantics:'ORIGINAL_SETTLED_A_MODEL_CHRONOLOGY_TEST_ONLY_NOT_ACTUAL',scope:{...scope,program_fact_id},consent_ref:'a-consent',region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:old.current_identity.cultivar_id,boundary_sha256:old.current_identity.boundary_sha256,sowing_receipt_id:'a-original-receipt',sowing_receipt_sha256:'a'.repeat(64),seed_effect_sha256:'b'.repeat(64),p_effect_sha256:'c'.repeat(64),settlement_sha256:'d'.repeat(64),model_sowing_day:old.calendar.start_day,model_calendar_sha256:'e'.repeat(64),retained_sowing_source_ref:'regional-original',retained_sowing_source_sha256:'f'.repeat(64),source_context_sha256:'1'.repeat(64),thermal_history_sha256:'2'.repeat(64),logical_as_of:old.logical_as_of,settlement_retained_at_ms:150,latest_thermal_retained_at_ms:215,valid_until_ms:7200000,test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,actual_sowing_established:false,modeled_maturity_established:false,harvest_decision_established:false} as const);
 function aInput(exclusions:readonly (boolean|undefined)[]=[true,true,true]){
  const calendar={...old.calendar,scenario_ref:'A-independent-current-raw-binder',bindings:Object.entries(aRoles).map(([role,m])=>config(devices[role as keyof typeof roles],m))};
  const hash=cd(calendar),window={...old.window,not_before_ms:chronology.latest_thermal_retained_at_ms},permit=revise(old.permit,{calendar_sha256:hash});
  let history:SimulatedScenarioHistoryV1|null=null;const rows:any[]=[];
  for(const original of old.history.admissions.filter(a=>a.device_id!=='seeder')){
   const ts=original.wall_observed_at_ms,raw=original.raw_refs.map(x=>structuredClone(old.rows.find(r=>r.fact_id===x.split(':')[0])!));
   const calRow=raw.find(r=>(r.record_json as any).payload.metric==='calendar')!;(calRow.record_json as any).payload.value=hash;
   if(original.device_id===devices.phenology)for(const [j,metric] of ['preharvest_no_premature_frost','preharvest_no_premature_disease','preharvest_no_premature_death'].entries()){
    if(exclusions[j]===undefined)continue;const q=structuredClone(raw.find(r=>(r.record_json as any).payload.metric==='preharvest_black_layer')!),body=q.record_json as any;
    const sha=createHash('sha256').update([scope.tenant_id,original.device_id,metric,ts].join('|')).digest('hex');
    q.fact_id='raw_'+sha;Object.assign(body.payload,{metric,telemetry_id:sha,value:exclusions[j]});raw.push(q);
   }
   const binding=old.bindings.find(b=>b.device_id===original.device_id)!;
   const r=admit({calendar,expected_calendar_sha256:hash,window,wall_now_ms:old.now_ms,grant_current:true,as_of_modeled_day:day,prior:history,event:{source_event_ref:original.source_event_ref,primary_raw_fact_id:original.primary_raw_fact_id,device_id:original.device_id,modeled_day:day,wall_observed_at_ms:ts,binding,rows:raw,kind:'OBSERVATION'}});
   if(r.status!=='ADMITTED')return null;history=r.history;rows.push(...raw);
  }
  return {...old,calendar,history:history!,rows,window,permit,settled_origin:chronology};
 }
 const i=aInput();assert(i);const growth=process.env.GEOX_MANITOBA_GROWTH_ORIGINAL;const yes={...ports,verifyDirectMaturityOriginals:()=>growth?verifyManitobaDirectMaturityOriginalV1(readFileSync(growth)):true,settledOriginCurrent:o=>digest(o)===digest(chronology)};
 const r=project(i,yes);if(r.status!=='TEST_ONLY_CONDITIONAL_HARVEST_WINDOW')throw Error(r.reason);
 assert.equal(r.modeled_harvest_mass_kg,null);assert.equal(r.action_authority,false);assert.equal(r.original_settled_origin_sha256,chronology.content_sha256);assert.equal(r.original_sowing_receipt_id,chronology.sowing_receipt_id);
 assert.equal(project(i,ports).status,'HOLD');assert.equal(project(i,{...yes,verifyDirectMaturityOriginals:()=>false}).status,'HOLD');assert.equal(project({...i,settled_origin:undefined},yes).status,'HOLD');
 assert.equal(project({...old,settled_origin:chronology},yes).status,'HOLD');
 const no=aInput([true,false,true]);assert(no);assert.equal(reasonOf(project(no,yes)),'MANITOBA_HARVEST_INDEPENDENT_MATURITY_REQUIRED');
 const missing=aInput([true,true,undefined]);assert(!missing||project(missing,yes).status==='HOLD');
 const stale=revise(chronology,{valid_until_ms:i.now_ms});assert.equal(project({...i,settled_origin:stale},{...yes,settledOriginCurrent:()=>true}).status,'HOLD');
 assert.equal(project({...i,current_identity:{...i.current_identity,region:'NL'}},yes).status,'HOLD');
 // Independent test source fixture retains all typed current raw facts into
 // the actual SQL facts table. No historical SOW record is inserted.
 const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
 if(pg){const {PGlite}=await import(pg),db=new PGlite();try{
  const {buildManagerSettledAHarvestRawBinderV1:build,readManagerSettledAHarvestEvidenceV1:read}=await import('../../../../scripts/product/e2e01/manager-local-modeled-harvest-reference.mjs');
  await db.exec('CREATE TABLE public.facts(fact_id text PRIMARY KEY,source text,record_json jsonb)');
  const consent={scope:{...scope,program_fact_id},approval_ref:'a-consent',owner_ref:'a-owner',actor_id:'a-actor',generic_harvest_approval_ref:'a-work',generic_harvest_observation_approval_ref:'a-observation',generic_harvest_world_ref:'a-world',valid_until_ms:7200000};
  const role_values=Object.fromEntries(Object.entries(aRoles).map(([role,metrics])=>[role,(metrics as readonly (readonly [string,string])[]).map(([metric,unit])=>(i.rows.find(r=>(r.record_json as any).payload.metric===metric&&(r.record_json as any).payload.unit===unit)?.record_json as any)?.payload?.value)]));
  const bytes=Buffer.from(JSON.stringify({test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,native_receipt:false,schema:'geox.independent-virtual-A-current-harvest-observations.v1',semantics:'INDEPENDENT_MODEL_DEVICE_RAW_OBSERVATIONS_NOT_ACTION_DECISION',scope:consent.scope,actor_id:consent.actor_id,consent_ref:consent.approval_ref,world_ref:consent.generic_harvest_world_ref,region:chronology.region,crop_code:chronology.crop_code,product_type:chronology.product_type,cultivar_id:chronology.cultivar_id,boundary_sha256:chronology.boundary_sha256,observations:[{modeled_day:day,role_values,phenology_representative_sample:{semantics:'INDEPENDENT_REPRESENTATIVE_MODELED_KERNEL_SAMPLE_NOT_ACTUAL',sample_count:20,black_layer_count:20,premature_frost_count:0,premature_disease_count:0,premature_death_count:0}}]})),originalSha=createHash('sha256').update(bytes).digest('hex');
  const a=signed({test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,status:'ACTIVE',purpose:'INDEPENDENT_A_CURRENT_HARVEST_RAW_SOURCE_TEST_ONLY',scope:consent.scope,actor_id:consent.actor_id,consent_ref:consent.approval_ref,world_ref:consent.generic_harvest_world_ref,boundary_sha256:chronology.boundary_sha256,cultivar_id:chronology.cultivar_id,source_digest:source,direct_maturity_source_sha256:MANITOBA_DIRECT_MATURITY_ORIGINAL_SHA256_V1,source_original_sha256:originalSha,approval_ref:'a-source',raw_approval_ref:'a-raw',method_approval_ref:'a-method',review_approval_ref:'a-review',approved_at_ms:100,valid_until_ms:7200000,max_age_ms:7200000,kernel_support:'INDEPENDENT_REPRESENTATIVE_WET_BASIS_PREHARVEST',phenology_support:'INDEPENDENT_REPRESENTATIVE_BLACK_LAYER_PREHARVEST',devices});
  const independent={admission:a,chronology_sha256:chronology.content_sha256,logical_day:day,events:i.history.admissions.map(ev=>({role:Object.keys(devices).find(n=>devices[n as keyof typeof roles]===ev.device_id),device_id:ev.device_id,wall_observed_at_ms:ev.wall_observed_at_ms,primary_raw_fact_id:ev.primary_raw_fact_id,raw_fact_ids:ev.raw_refs.map(r=>r.split(':')[0])}))};
  const binder=build({consent,chronology,identity:i.current_identity,source:independent,clock:()=>i.now_ms});assert(binder);
  const sourceRows=i.rows.map(r=>{const q=structuredClone(r),b=q.record_json as any;b.payload.source='device_simulator_v1';q.source='device_simulator_v1';if(b.payload.metric==='day')b.payload.metric='scenario_modeled_day';if(b.payload.metric==='calendar'){b.payload.metric='scenario_calendar_sha256';b.payload.value=binder.calendar_sha256;}return q;});
  const remap=new Map<string,string>();
  for(const q of sourceRows){const p=(q.record_json as any).payload,e=(q.record_json as any).entity,old=q.fact_id;const x=createHash('sha256').update([e.tenant_id,e.device_id,p.metric,p.ts_ms].join('|')).digest('hex');q.fact_id='raw_'+x;p.telemetry_id=x;remap.set(old,q.fact_id);await db.query('INSERT INTO public.facts VALUES($1,$2,$3::jsonb)',[q.fact_id,q.source,JSON.stringify(q.record_json)]);}
  independent.events=independent.events.map(e=>({...e,primary_raw_fact_id:remap.get(e.primary_raw_fact_id)!,raw_fact_ids:e.raw_fact_ids.map(r=>remap.get(r)!)}));
  let live=true;const bs=Object.entries(devices).map(([role,device_id])=>({device_id,role:role==='phenology'?'HARVEST_PHENOLOGY_A':'HARVEST_'+role.toUpperCase(),native_binding_sha256:'a'.repeat(64),field_bound_ts_ms:100,admitted_since_ms:100}));
  const opts={consent,chronology,identity:i.current_identity,readCurrentIndependentSource:async()=>structuredClone(independent),assertIndependentSourceCurrent:async()=>live,readIndependentSourceOriginal:async()=>bytes,readDeviceBindings:async()=>structuredClone(bs),clock:()=>i.now_ms};
  const result=await read(db,opts);assert(result);assert.equal(result.origin_mode,'ORIGINAL_SETTLED_A');assert.equal(result.history.admissions.length,11);assert(result.history.admissions.every(a=>a.kind==='OBSERVATION'));
  assert.equal(await read(db,{...opts,readIndependentSourceOriginal:async()=>Buffer.from('changed')}),null);
  assert.equal(await read(db,{...opts,readDeviceBindings:async()=>bs.map(b=>b.role==='HARVEST_PHENOLOGY_A'?{...b,role:'HARVEST_PHENOLOGY'}:b)}),null);
  live=false;assert.equal(await read(db,opts),null);live=true;
  const missingId=independent.events.find(e=>e.role==='phenology')!.raw_fact_ids.at(-1)!;await db.query('DELETE FROM public.facts WHERE fact_id=$1',[missingId]);assert.equal(await read(db,opts),null);
  console.log('A_NATIVE_SQL_RAW_CURRENT_READBACK',{observation_roles:11,prior_sow_fact_count:0,actual_scope:consent.scope.program_fact_id,test_only:true});
 }finally{await db.close();}}
});
// Actual SQL + native telemetry ingress for the newly shared A model-source
// ports. Prior planting proof here is the trusted unit seam; D70 actual
// original joint placement PGlite test independently checks real receipt
// and seed/P effects, and A source cannot issue a work claim itself.
const aWorldTestOptions={skip:!process.env.GEOX_TEST_SOWING_PGLITE_MODULE||!process.env.GEOX_MANITOBA_RESEARCH_ORIGINALS||!process.env.GEOX_MANITOBA_GROWTH_ORIGINAL,timeout:60000};
test('A independent native raw publisher and world source retain exact current initial stock, reject unknown original claim and changed admission',aWorldTestOptions,()=>runAWorldNative());
test('A route attempt persisted but result unknown: recreated provider cannot replay route or change stock',aWorldTestOptions,()=>runAWorldNative(true));
async function runAWorldNative(interruptRoute=false){
 const {PGlite}=await import(process.env.GEOX_TEST_SOWING_PGLITE_MODULE!),db=new PGlite(),path=process.env.GEOX_MANITOBA_RESEARCH_ORIGINALS!,growth=process.env.GEOX_MANITOBA_GROWTH_ORIGINAL!;
 try{
  const mod=await import('../../../../scripts/product/e2e01/manager-local-modeled-harvest-reference.mjs'),now=Date.now(),until=now+120000,scope7={...scope,program_fact_id},flags7={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false};
  await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);CREATE TABLE public.device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);");
  let interruptAtRouteStart=false,routeServiceConnected=true;
  const query=async(sql:string,args:any[]=[])=>{const r=await db.query(sql,args);if(interruptAtRouteStart&&args[2]==='test-only/independent-A-harvest-route-start/v1'&&sql.startsWith('INSERT INTO public.facts')&&r.rows.length===1){interruptAtRouteStart=false;routeServiceConnected=false;}return {...r,rowCount:r.rows.length||r.affectedRows||0};};
  const rolePool=writer=>({connect:async()=>({query,release(){}}),query:async(sql:string,args:any[]=[])=>{if(sql.startsWith('SELECT current_database() db')){const principal=writer?'geox_runtime_v1':'geox_i1_isolated_reader_v1';return {rows:[{db:'geox_pv02_i1_test',sr:principal,cr:principal,rolsuper:false,ddl:false,writing:writer}]};}return query(sql,args);}}),pool=rolePool(false),writerPool=rolePool(true);
  await db.exec(readFileSync(new URL('../../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
  await db.exec('CREATE TABLE IF NOT EXISTS device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id))');
  await query('INSERT INTO public.field_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);
  for(const d of Object.values(devices))await query('INSERT INTO public.device_binding_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,d,scope.field_id,now-1000]);
  const consent={...flags7,scope:scope7,owner_ref:'A-owner',actor_id:'A-actor',approval_ref:'A-consent',generic_harvest_approval_ref:'A-work',generic_harvest_observation_approval_ref:'A-obs',generic_harvest_world_ref:'A-world',generic_harvest_max_operations:4,generic_harvest_max_total_kg:200,valid_until_ms:until,created_at_ms:now,interval_ms:5000,max_model_operations:0,max_model_water_m3:0,harvest_observation_limit:4,harvest_crop_code:'CORN',generic_harvest_cost_semantics:'UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY' as const};
  const nativeReceipt={receipt_id:'original-test-seam',prepared:{approval_ref:consent.approval_ref,scope,program_fact_id}};
  const identity={scope,program_fact_id,region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:'A-CHU-model',boundary_sha256:'b'.repeat(64)};
  const chronology=signed({...flags7,scope:scope7,consent_ref:consent.approval_ref,semantics:'ORIGINAL_SETTLED_A_MODEL_CHRONOLOGY_TEST_ONLY_NOT_ACTUAL',region:identity.region,crop_code:identity.crop_code,product_type:identity.product_type,cultivar_id:identity.cultivar_id,boundary_sha256:identity.boundary_sha256,sowing_receipt_id:'original-test-seam',sowing_receipt_sha256:digest(nativeReceipt),seed_effect_sha256:'c'.repeat(64),p_effect_sha256:'d'.repeat(64),settlement_sha256:'e'.repeat(64),model_sowing_day:'2030-04-01',model_calendar_sha256:'1'.repeat(64),retained_sowing_source_ref:'original-regional-test-seam',retained_sowing_source_sha256:'2'.repeat(64),source_context_sha256:'3'.repeat(64),thermal_history_sha256:'4'.repeat(64),settlement_retained_at_ms:now-2000,latest_thermal_retained_at_ms:now-1000,logical_as_of:day+'T12:00:00.000Z',valid_until_ms:until,actual_sowing_established:false,modeled_maturity_established:false,harvest_decision_established:false});
  const sf={...flags7,native_receipt:false},common={...sf,scope:scope7,actor_id:consent.actor_id,consent_ref:consent.approval_ref,world_ref:consent.generic_harvest_world_ref};
  const role_values={kernel:[24.8,.2,'source-sample'],phenology:[true,true,true,true],access:[true],weather:[true,day+'T13:00:00.000Z',day+'T16:00:00.000Z'],equipment:[true,day+'T13:00:00.000Z',day+'T16:00:00.000Z'],risk:[true,true,true,true],calibration:[true,devices.equipment],transport:[700],reception:[650],drying:[500,true,15],storage:[600,true]};
  const rawByte=Buffer.from(JSON.stringify({...common,schema:'geox.independent-virtual-A-current-harvest-observations.v1',semantics:'INDEPENDENT_MODEL_DEVICE_RAW_OBSERVATIONS_NOT_ACTION_DECISION',region:identity.region,crop_code:identity.crop_code,product_type:identity.product_type,cultivar_id:identity.cultivar_id,boundary_sha256:identity.boundary_sha256,observations:[{modeled_day:day,role_values,phenology_representative_sample:{semantics:'INDEPENDENT_REPRESENTATIVE_MODELED_KERNEL_SAMPLE_NOT_ACTUAL',sample_count:20,black_layer_count:20,premature_frost_count:0,premature_disease_count:0,premature_death_count:0}}]})),rawSha=createHash('sha256').update(rawByte).digest('hex');
  // A fresh explicit TEST_ONLY dynamic-model buyer source has no expected
  // batch count or sale quantity. The independent price and cost contract
  // are already fixed before the harvest device begins any original claim.
  const operatingContract={semantics:'INDEPENDENT_PREAPPROVED_MODELED_BUYER_CONTRACT_NOT_ACTUAL',buyer_source_ref:'A-buyer-contract-document',price_minor_per_kg:100,currency:'USD',sale_start_day:day,sale_end_day:day,costs:[{kind:'COST',source_ref:'A-dryer-voucher',line_ref:'1',item:'modeled drying',occurred_on:day,amount_minor:900,currency:'USD'}]};
  const worldByte=Buffer.from(JSON.stringify({...common,schema:'geox.independent-virtual-A-harvest-world.v1',semantics:'INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST',initial_state:{recoverable_standing_wet_kg:53,simulated_grain_moisture_pct:24.8,simulated_moisture_uncertainty_pct:.2,combine_throughput_kg_per_hour:360000,combine_ready:true,transport_free_kg:700,transport_loaded_kg:0,wet_receiving_unreserved_kg:650,dryer_unreserved_kg:500,dry_storage_unreserved_kg:600,downstream_reserved_kg:0},device_run_ms:350,operating_contract:operatingContract,completion_scope:{approval_ref:'A-completion-owner',semantics:'INDEPENDENT_MODEL_GRAIN_CROP_PRESENCE_BY_COMPLETE_STANDING_HARVEST_AND_ROUTE_TEST_ONLY',model_scope:'CURRENT_GRAIN_PRODUCTION_MODEL_ONLY',modeled_crop_presence_before_completion:'ACTIVE_MODELED_GRAIN_CROP',modeled_crop_presence_after_verified_completion:'NO_ACTIVE_MODELED_GRAIN_CROP_REMAINS',coverage:'COMPLETE_MODEL_STANDING_GRAIN_STOCK_NOT_ACTUAL_FIELD_CENSUS'},route_model:{semantics:'INDEPENDENT_VIRTUAL_REMAINING_HARVEST_ROUTE_MODEL_TEST_ONLY',target_moisture_pct:15,durations_ms:{TRANSPORT_RECEIVED:100,DRYING_FINISHED:100,STORAGE_RECEIVED:100}}})),worldSha=createHash('sha256').update(worldByte).digest('hex');
  // Independent TEST_ONLY buyer contract pinned before any harvest work.
  const buyerFixture=await import('../../test/fixtures/manager_registered_a_harvest_model_sources_v1.mjs');
  const buyerContract=buyerFixture.sealIndependentABuyerFixtureContractV1({scope:scope7,actor_id:consent.actor_id,consent_ref:consent.approval_ref,world_ref:consent.generic_harvest_world_ref,approval_ref:'A-independent-buyer-contract',route_approval_ref:'A-route-owner',endpoint_approval_ref:'A-completion-owner',storage_device_id:devices.storage,buyer_source_ref:'A-other-independent-buyer-document',source_original_sha256:worldSha,approved_at_ms:now,valid_until_ms:until,logical_day:day,price_minor_per_kg:111,currency:'USD',costs:[{kind:'COST',source_ref:'A-independent-flat-service',line_ref:'1',item:'modeled independent service',occurred_on:day,amount_minor:700,currency:'USD'}]});
  let currentBuyerContract=buyerContract,buyerApprovalCurrent=true;
  const admission={...flags7,status:'ACTIVE',scope:scope7,actor_id:consent.actor_id,consent_ref:consent.approval_ref,world_ref:consent.generic_harvest_world_ref,devices,approved_at_ms:now-1000,valid_until_ms:until};
  const rawAdmission=signed({...admission,purpose:'INDEPENDENT_A_CURRENT_HARVEST_RAW_SOURCE_TEST_ONLY',approval_ref:'A-raw-owner',raw_approval_ref:'A-raw',method_approval_ref:'A-method',review_approval_ref:'A-review',source_original_sha256:rawSha,source_digest:source,direct_maturity_source_sha256:MANITOBA_DIRECT_MATURITY_ORIGINAL_SHA256_V1,boundary_sha256:identity.boundary_sha256,cultivar_id:identity.cultivar_id,max_age_ms:60000,kernel_support:'INDEPENDENT_REPRESENTATIVE_WET_BASIS_PREHARVEST',phenology_support:'INDEPENDENT_REPRESENTATIVE_BLACK_LAYER_PREHARVEST'});
  const worldAdmission=signed({...admission,purpose:'INDEPENDENT_A_HARVEST_WORLD_TEST_ONLY',approval_ref:'A-world-owner',route_approval_ref:'A-route-owner',completion_scope_approval_ref:'A-completion-owner',operating_approval_ref:'A-operating-owner',source_original_sha256:worldSha});
  let live=true,prior=true;const nativePrior=()=>prior?{prior_operations_verified:true,prior_operations_sha256:'f'.repeat(64),modeled_seed_placement_effect_verified:true,modeled_p_placement_effect_verified:true,test_only:true,physical_execution:false,receipt:nativeReceipt,sowing_effect_sha256:chronology.seed_effect_sha256}:null;const readSourceOriginal=h=>h===rawSha?rawByte:h===worldSha?worldByte:null;
  const readDeviceBindings=async(ids:string[])=>ids.map(d=>({device_id:d,role:d===devices.phenology?'HARVEST_PHENOLOGY_A':'HARVEST_'+Object.entries(devices).find(([,x])=>x===d)?.[0].toUpperCase(),template_code:'simulated_review_source',field_bound_ts_ms:now-1000,admitted_since_ms:now-1000,native_binding_sha256:digest(d)}));
  assert(mod.readRegisteredAHarvestRawModelV1({consent,readRawAdmission:()=>rawAdmission,readSourceOriginal}));
  const conflicting=JSON.parse(rawByte.toString('utf8'));conflicting.observations[0].phenology_representative_sample.black_layer_count=19;const conflictBytes=Buffer.from(JSON.stringify(conflicting)),conflictSha=createHash('sha256').update(conflictBytes).digest('hex');
  assert.equal(mod.readRegisteredAHarvestRawModelV1({consent,readRawAdmission:()=>revise(rawAdmission,{source_original_sha256:conflictSha}),readSourceOriginal:()=>conflictBytes}),null);
  const readWorld=(a:unknown=worldAdmission,bytes=worldByte)=>mod.readRegisteredAHarvestWorldSourceV1({consent,readWorldAdmission:()=>a,readSourceOriginal:()=>bytes});
  assert.equal(readWorld()?.a.source_approvals.operating,'A-operating-owner');
  for(const bad of [{...worldAdmission,operating_approval_ref:'A-route-owner'},{...worldAdmission,operating_approval_ref:undefined},{...worldAdmission,status:'REVOKED'}]){
   const {content_sha256,...body}=bad;assert.equal(readWorld(signed(body)),null);
  }
  const wrong=structuredClone(operatingContract);wrong.price_minor_per_kg=-1;const wrongWorld=Buffer.from(JSON.stringify({...JSON.parse(worldByte.toString()),operating_contract:wrong}));
  assert.equal(readWorld(revise(worldAdmission,{source_original_sha256:createHash('sha256').update(wrongWorld).digest('hex')}),wrongWorld),null);
  const raw=mod.createManagerLocalAIndependentHarvestRawSourceV1({readerPool:pool,writerPool,consent,current:()=>live,readRawAdmission:()=>rawAdmission,readSourceOriginal,readDeviceBindings});assert(raw);
  const p=await raw.publish(chronology,identity);assert(p);assert.equal(p.events.length,11);assert(p.events.every(x=>x.wall_observed_at_ms>=now));assert.equal(digest(await raw.publish(chronology,identity)),digest(p));
  const readEvidence=db=>mod.readManagerSettledAHarvestEvidenceV1(db,{consent,chronology,identity,...raw,readDeviceBindings});const evidence=await readEvidence(pool);assert(evidence);
  const trace=async(reader,patch={},alterRows=(rows:any[])=>rows)=>{
   let rawSelects=0,totalSelects=0;
   const traced={query:async(sql:string,args:any[]=[])=>{totalSelects++;const result=await pool.query(sql,args);if(sql==='SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])'){rawSelects++;return {...result,rows:alterRows(result.rows)};}return result;}};
   const t=performance.now(),v=await reader(traced,{consent,chronology,identity,...raw,readDeviceBindings,...patch});
   return {value:v,rawSelects,totalSelects,elapsed_ms:performance.now()-t};
  };
  const newProof=await trace(mod.readManagerSettledAHarvestEvidenceV1);
  assert.equal(digest(evidence),digest(newProof.value));assert.equal(newProof.rawSelects,1);assert.equal(newProof.totalSelects,4);
  console.log('A_HARVEST_BATCH_RAW_QUERY_PROFILE',{rawSelects:newProof.rawSelects,totalSelects:newProof.totalSelects,elapsedMs:newProof.elapsed_ms,sameEvidence:true});
  const freshSource=await raw.readCurrentIndependentSource(pool,{chronology,identity});
  const dup=structuredClone(freshSource);dup.events[1].raw_fact_ids[0]=dup.events[0].raw_fact_ids[0];
  const wrongRole=structuredClone(freshSource);wrongRole.events[0].role='invalid';
  const stale=structuredClone(freshSource);stale.events[0].wall_observed_at_ms=chronology.latest_thermal_retained_at_ms;
  const mixed=structuredClone(freshSource);mixed.events[0].device_id='foreign-device';
  for(const modified of [dup,wrongRole,stale,mixed]){
   // Untrusted malformed source seam: even with a positive outer assertion,
   // exact per-role/per-event validation must independently deny.
   const patch={readCurrentIndependentSource:async()=>modified,assertIndependentSourceCurrent:async()=>true};
   for(const reader of [mod.readManagerSettledAHarvestEvidenceV1])assert.equal((await trace(reader,patch)).value,null);
  }
  for(const reader of [mod.readManagerSettledAHarvestEvidenceV1]){
   for(const alter of [r=>r.slice(1),r=>[...r,r[0]],r=>r.map(x=>x.record_json?.payload?.metric!=='scenario_calendar_sha256'?x:{...x,record_json:{...x.record_json,payload:{...x.record_json.payload,value:'wrong'}}}),r=>r.map((x,j)=>j?x:{...x,record_json:{...x.record_json,entity:{...x.record_json.entity,tenant_id:'foreign'}}})])assert.equal((await trace(reader,{},alter)).value,null);
   assert.equal((await trace(reader,{readDeviceBindings:async ids=>(await readDeviceBindings(ids)).map((b,j)=>j?b:{...b,role:'WRONG'})})).value,null);
   assert.equal((await trace(reader,{assertIndependentSourceCurrent:async()=>false})).value,null);
   assert.equal((await trace(reader,{clock:()=>until})).value,null);
  }
  console.log('A_HARVEST_BATCH_RAW_NEGATIVES',{duplicate_ref:true,wrong_role:true,stale:true,foreign_device:true,missing_raw:true,duplicate_raw:true,calendar_hash_changed:true,cross_tenant_raw:true,binding_revoked:true,source_revoked:true,expired:true});
  const readRetainedOriginals=async()=>({source:readFileSync(path+'/manitoba-harvest.html'),copyright:readFileSync(path+'/manitoba-copyright.html'),rights:readFileSync(path+'/OpenMB-Information-Data-Use-Licence.pdf'),growth:readFileSync(growth)});
  let nativeZero:any=null;
  const openWorld=()=>mod.prepareManagerLocalSettledAHarvestWorldPortsV1({readerPool:pool,writerPool,consent,current:()=>live&&routeServiceConnected,readWorldAdmission:()=>worldAdmission,readSourceOriginal,readCurrentEvidence:readEvidence,assertSourceCurrent:async(db,e)=>digest(await readEvidence(db))===digest(e),readDeviceBindings,readCurrentPriorOperations:async()=>nativePrior(),readCurrentCompositeResourceSnapshot:async()=>nativeZero,assertCompleteCurrentScope:async()=>live&&prior,emitStorageObservation:raw.emitStorageObservation,retainStorageObservation:raw.retainStorageObservation,readRetainedOriginals});
   let w=await openWorld();
  try{const state=await w.refresh();assert(state,'independent initial state missing');assert.equal(state.recoverable_standing_wet_kg,53);assert.equal(state.simulated_grain_moisture_pct,24.8);assert.equal(digest(await w.refresh()),digest(state));assert.equal(digest(await w.readWorldState(pool)),digest(state));
   assert.equal(await w.runDevice(signed({...flags7,scope,program_fact_id,approval_ref:consent.approval_ref,world_ref:consent.generic_harvest_world_ref,device_id:devices.equipment,claim_ref:'no-original-claim',window_sha256:'a'.repeat(64),before_state_sha256:state.content_sha256,max_transfer_kg:50,started_at_ms:Date.now(),latest_finish_ms:Date.now()+10000})),null);
   assert.equal(await w.readCurrentModeledCropEndpoint(),null);
   prior=false;assert.equal(await w.readWorldState(pool),null);prior=true;
   const counts=(await query("SELECT source,count(*)::int n FROM facts WHERE source IN ('test-only/independent-A-harvest-world-initial/v1','test-only/independent-A-harvest-current-raw/v1','test-only/independent-harvest-run/v1') GROUP BY source")).rows;assert.equal(counts.length,2);assert(counts.every(r=>r.n===1));console.log('A_INDEPENDENT_NATIVE_SOURCE_WORLD_READBACK',{roles:p.events.length,initial_stock_kg:state.recoverable_standing_wet_kg,retained_initial:1,retained_source:1,run_without_claim:0,test_only:true});
   const {createProductHostEpochV1}=await import('./manager_autonomous_product_host_epoch_v1.js'),{projectManagerAutonomousSeasonPlanV1}=await import('../domain/program/manager_autonomous_season_plan_v1.js');
   const isoFlags={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true} as const,cb={consent,event:'CONSENT',reason:null};
   await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([scope7,consent.approval_ref,'CONSENT']),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...scope7,approval_ref:consent.approval_ref,event:'CONSENT',body:cb,body_sha256:digest(cb)}})]);
   const epoch=createProductHostEpochV1({pool:writerPool as any,scope:scope7,actor_id:consent.actor_id,approval_ref:consent.approval_ref,valid_until_ms:until,lease_duration_ms:60000,clock:Date.now,...isoFlags});assert(await epoch.claim());
   const j=createIsolatedAutonomousProductJournalV1({pool:writerPool as any,scope:scope7,actor_id:consent.actor_id,approval_ref:consent.approval_ref,valid_until_ms:until,max_model_water_m3:0,max_model_operations:0,harvest_observation_limit:4,harvest_crop_code:'CORN',generic_harvest_approval_ref:consent.generic_harvest_approval_ref,generic_harvest_observation_approval_ref:consent.generic_harvest_observation_approval_ref,generic_harvest_world_ref:consent.generic_harvest_world_ref,generic_harvest_max_operations:4,generic_harvest_max_total_kg:200,generic_harvest_cost_semantics:consent.generic_harvest_cost_semantics,scenario_not_before_ms:consent.created_at_ms,interval_ms:5000,require_product_consent_journal:true,host_epoch:epoch,seasonCompletionEvidence:w.seasonCompletionEvidence,grantCurrent:()=>live,clock:Date.now,...isoFlags});
   let negativeFixture=true,missingBundle=false,bundleReads=0,negativeReads=0;
   const openAdapter=()=>mod.prepareManagerLocalGenericHarvestProviderV1({readerPool:pool,writerPool,consent,current:()=>live,readCurrentIdentity:async()=>identity,readCurrentEvidence:readEvidence,readCurrentSourceBundle:async db=>{bundleReads++;if(missingBundle)return null;const e=await readEvidence(db);return e?{identity,evidence:e}:null;},readRetainedOriginals,assertSourceCurrent:async(db,e)=>digest(await readEvidence(db))===digest(e),readSettledHarvestOrigin:async()=>chronology,readIndependentAImmaturity:async()=>{negativeReads++;return negativeFixture;},...w});
   let adapter=await openAdapter();
   adapter.harvestModel.bindCurrentSettledSowingOriginReader(async()=>nativePrior());
   // Routing-only injected negative seam; real independent proof is tested in
   // the immutable original fixture. No false physical/season evidence.
   assert.deepEqual(await adapter.harvestModel.readCurrentQualifications(scope,program_fact_id),[]);assert.equal(bundleReads,0);assert.equal(negativeReads,1);
   assert.deepEqual(await adapter.harvestModel.readCurrentQualifications({...scope,field_id:'foreign'},program_fact_id),[]);assert.equal(negativeReads,1);
   negativeFixture=false;missingBundle=true;
   assert.deepEqual(await adapter.harvestModel.readCurrentQualifications(scope,program_fact_id),[]);assert.equal(bundleReads,1);assert.equal(negativeReads,2);
   const unknownReads=bundleReads;missingBundle=false;
   assert.equal((await adapter.harvestModel.readCurrentQualifications(scope,program_fact_id)).length,1);assert(bundleReads>unknownReads);assert.equal(negativeReads,3);
   const previousBundleReads=bundleReads;negativeFixture=true;
   assert.equal((await adapter.harvestModel.readCurrentQualifications(scope,program_fact_id)).length,1,'existing pin always rechecked; negative seam cannot replace it');assert(bundleReads>previousBundleReads);assert.equal(negativeReads,3);negativeFixture=false;
   console.log('A_NEW_QUALIFICATION_NEGATIVE_ROUTE',{empty_bundle_reads:0,unknown_bundle_reads:unknownReads,positive_bundle_reads:previousBundleReads-unknownReads,existing_pin_bundle_reads:bundleReads-previousBundleReads,existing_pin_rechecks:true});
   const amounts:number[]=[],effects:SimulatedHarvestDeviceEffectV1[]=[];let retained=state;
   const checkHeldRestart=async()=>{
    const count=async()=>(await query('SELECT count(*)::int n FROM facts')).rows[0].n;
    const before=await count(),probe=await openWorld();
    try{
     assert.equal(await probe.refresh(),null);
     assert.equal(await probe.readWorldState(pool),null);
     assert.equal(await count(),before);
    }finally{await probe.close();}
   };
   while(retained.recoverable_standing_wet_kg>0){
    assert(amounts.length<consent.generic_harvest_max_operations);const selected=await adapter.refresh();assert(selected,'A independent current harvest selection absent');
    const request={scope,program_fact_id,candidate_ids:['TEST_ONLY_HARVEST_WORK']};const q=await adapter.harvestModel.readCurrentQualifications(scope,program_fact_id),resources=await adapter.planning.readSimulatedResources(request);
    const plan=projectManagerAutonomousSeasonPlanV1({scope,program_fact_id,crop_code:'CORN',planned_area_ha:1,season_start:'2030-04-01',season_end:day,preview:{status:'CURRENT_REFERENCE_PREVIEW',decision_time:new Date(now).toISOString(),input_sha256:'a'.repeat(64),test_only:true,action_authority:false,production_eligible:false,persisted:false,candidates:[]},resources,engineering_qualifications:q,now_ms:Date.now()});
    const cp={scope,program_fact_id,approval_ref:consent.approval_ref,revision:amounts.length+1,source_event_ref:selected.source_event_ref,state:'WAIT' as const,reason:'CURRENT_REFERENCE_RECHECK',checked_at_ms:Date.now(),next_check_at_ms:Date.now()+5000,candidate_ids:[],plan_review:plan,...flags};
    await j.checkpoint.persist(amounts.length,cp);const selection=await adapter.harvestModel.readCurrentSelection(cp);assert(selection);const claimed=await j.claimHarvest(selection,adapter.harvestModel.current);assert.equal(claimed.status,'CLAIMED',JSON.stringify(claimed));assert.equal(await w.readCurrentModeledCropEndpoint(),null);
    if(!amounts.length)await checkHeldRestart();
    const run=await adapter.harvestModel.runClaim(claimed.claim);assert(run);const effect=await j.commitHarvestEffect(claimed.claim.claim_ref,run,adapter.harvestModel.current);assert.equal(effect.status,'EFFECT_RECORDED',JSON.stringify(effect));
    const durable=await j.readHarvestModelState({scope:scope7,actor_id:consent.actor_id}),rp={grantCurrent:()=>live,readCommittedEffect:()=>durable?.effect??null,assertAfterStateCurrent:(s:SimulatedHarvestDeviceStateV1)=>digest(s)===digest(durable?.after_state)};
    const rawPlan=(await import('./manager_simulated_harvest_device_effect_v1.js')).projectCommittedHarvestDeviceRawV1(effect.effect,rp);assert.equal(rawPlan.status,'SIMULATED_HARVEST_RAW_READY');assert(await adapter.harvestModel.emitCommittedRaw(rawPlan));
    const observed=await consume({scope,program_fact_id,crop_code:'CORN',approval_ref:consent.approval_ref,claim:claimed.claim,effect:effect.effect},{...rp,observationGrantCurrent:adapter.harvestModel.observationCurrent,claimCurrent:c=>digest(c)===digest(claimed.claim),observation:{...adapter.harvestModel.observation,clock:Date.now},recordHarvest:(receipt,current)=>j.recordHarvest(receipt,{claim_ref:claimed.claim.claim_ref,binding:adapter.harvestModel.observation.bindings[0],current,observationCurrent:adapter.harvestModel.observationCurrent})});assert.equal(observed.status,'SIMULATED_HARVEST_OBSERVATION_RECORDED');
    if(!amounts.length){
     const routeCounts=async()=>(await query("SELECT source,count(*)::int n FROM facts WHERE source IN ('test-only/independent-A-harvest-route-start/v1','test-only/independent-harvest-route-observation/v1','test-only/independent-harvest-run/v1') GROUP BY source ORDER BY source")).rows;
     const runsBefore=await routeCounts();assert.deepEqual(runsBefore,[{source:'test-only/independent-harvest-run/v1',n:1}]);
     if(interruptRoute){
      interruptAtRouteStart=true;assert.equal(await w.refresh(),null);assert.equal(interruptAtRouteStart,false);assert.equal(routeServiceConnected,false);
      const startOnly=await routeCounts();assert.deepEqual(startOnly,[{source:'test-only/independent-A-harvest-route-start/v1',n:1},{source:'test-only/independent-harvest-run/v1',n:1}]);
      const nBefore=(await query('SELECT count(*)::int n FROM facts')).rows[0].n;
      adapter.close();await w.close();routeServiceConnected=true;w=await openWorld();
      assert.equal(await w.refresh(),null);assert.equal(await w.readWorldState(pool),null);assert.deepEqual(await routeCounts(),startOnly);assert.equal((await query('SELECT count(*)::int n FROM facts')).rows[0].n,nBefore);
      console.log('A_ROUTE_UNKNOWN_NO_REPLAY',{harvest_runs:1,route_start:1,route_completions:0,new_facts_after_reconnect:0,test_only:true});return;
     }
     adapter.close();await w.close();
     // Legacy state predates durable route fencing; absence of a marker
     // must never be reinterpreted as a previously unstarted route.
     const initial=(await query("SELECT fact_id,record_json FROM facts WHERE source='test-only/independent-A-harvest-world-initial/v1'")).rows[0];assert(initial);
     const originalInitial=initial.record_json;
     await query('UPDATE facts SET record_json=$2::jsonb WHERE fact_id=$1',[initial.fact_id,JSON.stringify({type:'modeled_A_harvest_initial_state_v1',payload:originalInitial.payload})]);
     try{await checkHeldRestart();}finally{await query('UPDATE facts SET record_json=$2::jsonb WHERE fact_id=$1',[initial.fact_id,JSON.stringify(originalInitial)]);}
     assert.deepEqual(await routeCounts(),runsBefore);
     w=await openWorld();
     const resumed=await w.refresh();assert(resumed,'known committed harvest before unstarted route must resume without a second harvest');
     assert.deepEqual(resumed,effect.effect.after_state);
     assert.deepEqual(await routeCounts(),[{source:'test-only/independent-A-harvest-route-start/v1',n:1},{source:'test-only/independent-harvest-route-observation/v1',n:3},{source:'test-only/independent-harvest-run/v1',n:1}]);
     console.log('A_KNOWN_HARVEST_RESUME_ROUTE',{wet_kg:effect.effect.simulated_grain_mass_kg,harvest_runs:1,route_start:1,route_completions:3,test_only:true});
     adapter=await openAdapter();adapter.harvestModel.bindCurrentSettledSowingOriginReader(async()=>nativePrior());
    }
    effects.push(effect.effect);amounts.push(effect.effect.simulated_grain_mass_kg);retained=await w.refresh();assert(retained);
    if(amounts.length===1){
     assert(retained.recoverable_standing_wet_kg>0);
     adapter.close();await w.close();
     const priorCount=(await query('SELECT count(*)::int n FROM facts')).rows[0].n;
     prior=false;await checkHeldRestart();prior=true;
     w=await openWorld();
     assert.deepEqual(await w.refresh(),retained,'restart must recover the exact nonzero routed state');
     assert.equal((await query('SELECT count(*)::int n FROM facts')).rows[0].n,priorCount);
     adapter=await openAdapter();adapter.harvestModel.bindCurrentSettledSowingOriginReader(async()=>nativePrior());
    }
   }
   const endpoint=await w.readCurrentModeledCropEndpoint();assert(endpoint,'actual independent modeled endpoint not retained');assert.equal(endpoint.evidence.remaining_standing_wet_kg,0);assert.equal(endpoint.evidence.crop_presence,'NO_ACTIVE_MODELED_GRAIN_CROP_REMAINS');assert.equal(endpoint.evidence.water_no_work_established,false);assert.equal(endpoint.evidence.route_source_refs.length,amounts.length*3);assert.equal(amounts.reduce((a,b)=>a+b,0),53);
   nativeZero=await adapter.planning.readSimulatedResources({scope,program_fact_id,candidate_ids:['TEST_ONLY_HARVEST_WORK']});assert(nativeZero);assert.equal(digest(nativeZero),endpoint.evidence.native_harvest_resource_snapshot_sha256);
   // Actual A grain-route evidence now permits only the current no-work
   // reference. The scope-completeness predicate is a local approved seam;
   // this does not claim the whole A season or full production readiness.
   const exhausted=await w.readCurrentHarvestCompletionState(scope,program_fact_id);assert(exhausted);
   const noWork=projectManagerAutonomousSeasonPlanV1({scope,program_fact_id,crop_code:'CORN',planned_area_ha:1,season_start:'2030-04-01',season_end:day,preview:{status:'CURRENT_REFERENCE_PREVIEW',decision_time:new Date(now).toISOString(),input_sha256:'a'.repeat(64),test_only:true,action_authority:false,production_eligible:false,persisted:false,candidates:[]},resources:nativeZero,harvest_exhaustion:exhausted,now_ms:Date.now()});
   assert.equal(noWork.lines[0]?.status,'NO_WORK_NEEDED');
   const finalCheckpoint={scope,program_fact_id,approval_ref:consent.approval_ref,revision:amounts.length+1,source_event_ref:exhausted.source_event_ref,state:'WAIT' as const,reason:'CURRENT_REFERENCE_RECHECK',checked_at_ms:Date.now(),next_check_at_ms:Date.now()+5000,candidate_ids:[],plan_review:noWork,...flags};await j.checkpoint.persist(amounts.length,finalCheckpoint);
   await w.refresh();
   const completed=await w.seasonCompletionEvidence.readCurrent(pool,scope7,consent.approval_ref);assert(completed,'A completion evidence missing');
   assert.equal(completed.evidence.batches.length,2);assert.deepEqual(completed.evidence.batches.map(b=>b.dry_mass_kg),[30,15]);
   const vp=w.seasonCompletionEvidence.operatingVoucher;assert(vp,'A original voucher port not propagated');
   const v=await vp.readCurrent(pool,scope7,consent.approval_ref,completed.evidence.content_sha256);assert(v,'A independently retained operating voucher missing');
   assert.match(v.evidence.buyer_source_document_sha256,/^[a-f0-9]{64}$/);
   assert.equal(v.evidence.sale_allocations.reduce((n,x)=>n+x.quantity_kg,0),45);
   assert.deepEqual(v.evidence.records.lines.filter(x=>x.kind==='SALE').map(x=>[x.quantity,x.amount_minor]),[[30,3000],[15,1500]]);
   assert.equal(await vp.readCurrent(pool,{...scope7,season_id:'foreign'},consent.approval_ref,completed.evidence.content_sha256),null);
   assert.equal(await vp.readCurrent(pool,scope7,consent.approval_ref,'0'.repeat(64)),null);
   assert.equal((await query("SELECT count(*)::int n FROM facts WHERE source='test-only/independent-season-operating-voucher/v1'")).rows[0].n,1);
   const journalRead=await j.readPort.read({scope:scope7,actor_id:consent.actor_id});const review=journalRead?.season_completion_review;
   // This short fixture has no actual A full-capability prior-work chain:
   // journal correctly holds. The original exact completion validator can
   // independently verify the local A scoped proof and operating projection.
   assert.equal(review?.status,'HOLD');assert(journalRead?.harvest_observations);
   const {readModeledSeasonCompletionEvidenceV1}=await import('../domain/program/manager_autonomous_native_checkpoint_store_v1.js');
   const args={scope:scope7,actor_id:consent.actor_id,consent_ref:consent.approval_ref,world_ref:consent.generic_harvest_world_ref,checkpoint:finalCheckpoint,clock:Date.now,grantCurrent:()=>live,effects,observations:journalRead.harvest_observations,expected_prior_operations_sha256:nativePrior()!.prior_operations_sha256};
   const localProjection=await readModeledSeasonCompletionEvidenceV1(pool as any,w.seasonCompletionEvidence,args);assert(localProjection);assert.equal(localProjection.stored_dry_kg,45);
   assert.equal(await readModeledSeasonCompletionEvidenceV1(pool as any,w.seasonCompletionEvidence,{...args,expected_prior_operations_sha256:'0'.repeat(64)}),null);
   const op=localProjection.modeledOperatingReference;assert.equal(op?.modeled_sold_dry_kg,45);assert.deepEqual(op?.years,[{year:day.slice(0,4),totals:[{currency:'USD',modeled_cost_minor:900,modeled_sales_minor:4500,modeled_difference_minor:3600}]}]);assert.equal(op?.actual_cost,null);assert.equal(op?.actual_revenue,null);assert.equal(review?.current_season_close_authority,false);
   assert.equal((await query("SELECT count(*)::int n FROM facts WHERE source IN ('manager/season-operating/v1','manager/historical-production/v1')")).rows[0].n,0);
   await w.refresh();assert.equal((await query("SELECT count(*)::int n FROM facts WHERE source='test-only/independent-season-operating-voucher/v1'")).rows[0].n,1);
   console.log('A_DYNAMIC_BUYER_ORIGINAL_OPERATING_VOUCHER_READBACK',{wet_kg:53,dry_kg:45,modeled_sold_kg:45,modeled_cost_minor:900,modeled_sales_minor:4500,actual_cost:null,actual_revenue:null,close_authority:false});
   // Buyer fixture reads only retained independently signed storage rows.
   // Separate contract pricing (111 cents/kg) differs from the previously
   // approved fixed documentary source. This is never a production write.
   const buyerArgs={db:pool,readContract:()=>currentBuyerContract,expected_contract_sha256:buyerContract.content_sha256,assertContractCurrent:()=>buyerApprovalCurrent,readCurrentEndpoint:()=>w.readCurrentModeledCropEndpoint(),clock:Date.now};
   const beforeBuyer=(await query('SELECT count(*)::int n FROM facts')).rows[0].n;
   const buyer=await buyerFixture.readIndependentABuyerStorageDocumentsFixtureV1(buyerArgs);assert(buyer);
   assert.deepEqual(buyer.operating_documents.sales.map(x=>[x.quantity,x.amount_minor]),[[30,3330],[15,1665]]);
   assert.equal(buyer.operating_documents.costs[0].amount_minor,700);assert.equal(buyer.storage_source_refs.length,2);
   assert.equal(digest(await buyerFixture.readIndependentABuyerStorageDocumentsFixtureV1(buyerArgs)),digest(buyer));
   buyerApprovalCurrent=false;assert.equal(await buyerFixture.readIndependentABuyerStorageDocumentsFixtureV1(buyerArgs),null);buyerApprovalCurrent=true;
   const {content_sha256:bhash,...bc}=buyerContract;currentBuyerContract=buyerFixture.sealIndependentABuyerFixtureContractV1({...bc,price_minor_per_kg:999});
   assert.equal(await buyerFixture.readIndependentABuyerStorageDocumentsFixtureV1(buyerArgs),null);currentBuyerContract=buyerContract;
   assert.equal(await buyerFixture.readIndependentABuyerStorageDocumentsFixtureV1({...buyerArgs,db:{query:async(sql:string,args:any[])=>{const r=await query(sql,args);return {...r,rows:r.rows.filter(x=>x.fact_id!==buyer.storage_source_refs[0].fact_id)};}}}),null);
   assert.equal((await query('SELECT count(*)::int n FROM facts')).rows[0].n,beforeBuyer);
   console.log('A_INDEPENDENT_BUYER_STORAGE_FIXTURE_READBACK',{stored_kg:45,price_minor_per_kg:111,sales_minor:4995,cost_minor:700,model_only:true,writes:0});

   assert.equal(digest(await w.readCurrentModeledCropEndpoint()),digest(endpoint));assert.equal((await query("SELECT count(*)::int n FROM facts WHERE source='test-only/independent-A-modeled-grain-crop-endpoint/v1'")).rows[0].n,1);
   // A conflicting duplicate and a correctly resealed wrong quantity may
   // not produce even a dynamic modeled completion reference.
   await query("INSERT INTO facts(fact_id,occurred_at,source,record_json) SELECT 'duplicate-buyer-voucher',occurred_at,source,record_json FROM facts WHERE fact_id=$1",[v.fact_id]);
   assert.equal(await w.seasonCompletionEvidence.readCurrent(pool,scope7,consent.approval_ref),null);await query('DELETE FROM facts WHERE fact_id=$1',['duplicate-buyer-voucher']);
   const retainedVoucher=(await query('SELECT record_json FROM facts WHERE fact_id=$1',[v.fact_id])).rows[0].record_json;
   const {content_sha256:oldVoucherHash,...wrongVoucherBody}=structuredClone(retainedVoucher.payload);wrongVoucherBody.records.lines.find(x=>x.kind==='SALE').quantity++;
   await query('UPDATE facts SET record_json=$2::jsonb WHERE fact_id=$1',[v.fact_id,JSON.stringify({...retainedVoucher,payload:signed(wrongVoucherBody)})]);
   assert.equal(await w.seasonCompletionEvidence.readCurrent(pool,scope7,consent.approval_ref),null);await query('UPDATE facts SET record_json=$2::jsonb WHERE fact_id=$1',[v.fact_id,JSON.stringify(retainedVoucher)]);
   prior=false;assert.equal(await w.readCurrentModeledCropEndpoint(),null);assert.equal(await vp.readCurrent(pool,scope7,consent.approval_ref,completed.evidence.content_sha256),null);prior=true;live=false;assert.equal(await w.refresh(),null);assert.equal(await raw.publish(chronology,identity),null);assert.equal(await w.readCurrentModeledCropEndpoint(),null);live=true;
   // Original retained route custody cannot be replaced by standing=0,
   // even when the exact endpoint fact remains present.
   await query('DELETE FROM public.facts WHERE fact_id=$1',[endpoint.evidence.route_source_refs.at(-1)]);assert.equal(await w.readCurrentModeledCropEndpoint(),null);
   await checkHeldRestart();
   adapter.close();console.log('A_ACTUAL_MODELED_GRAIN_ENDPOINT_READBACK',{amounts,standing:0,routes:endpoint.evidence.route_source_refs.length,water_no_work_established:false,actual_crop_termination_established:false,test_only:true});
  }finally{await w.close();raw.close();}
 }finally{await db.close();}
}
test('same-region window uses existing admitted raw roles, legal source trust seam, explicit risk and wet grain route; no mass or production schedule',async()=>{
 const f=await fixture(),r=project(f.input,f.ports);if(r.status!=='TEST_ONLY_CONDITIONAL_HARVEST_WINDOW')throw Error(r.reason);
 assert.equal(r.moisture_upper_bound_pct,25);assert.equal(r.wet_route_capacity_kg,500);assert.equal(r.modeled_harvest_mass_kg,null);assert.equal(r.harvest_schedule_established,false);assert.equal(r.action_authority,false);
 for(const [v,u] of [[29.9,.1],[30,0],[31,.1]]){const n=await fixture(v,u);assert.equal(reasonOf(project(n.input,n.ports)),'MANITOBA_HARVEST_MOISTURE_UPPER_NOT_BELOW_30');}
 const wet=await fixture(24,.1,{extraSample:true});assert.equal(reasonOf(project(wet.input,wet.ports)),'MANITOBA_HARVEST_MOISTURE_UPPER_NOT_BELOW_30');
 for(const [options,reason] of [[{risk:false},'MANITOBA_HARVEST_ACCESS_EQUIPMENT_OR_RISK_NOT_READY'],[{drying:false},'MANITOBA_HARVEST_WET_GRAIN_ROUTE_NOT_READY'],[{mature:false},'MANITOBA_HARVEST_INDEPENDENT_MATURITY_REQUIRED']] as const){const n=await fixture(24,.1,options);assert.equal(reasonOf(project(n.input,n.ports)),reason);}
 assert.equal(project({...f.input,current_identity:{...f.input.current_identity,region:'NL'}},f.ports).status,'HOLD');
 assert.equal(project({...f.input,permit:revise(f.input.permit,{source_digest:'a'.repeat(64)})},f.ports).status,'HOLD');
 assert.equal(project(f.input,{...f.ports,verifyOriginals:()=>false}).status,'HOLD');assert.equal(project(f.input,{...f.ports,grantCurrent:()=>false}).status,'HOLD');assert.equal(project(f.input,{...f.ports,rawCurrent:()=>false}).status,'HOLD');
 const tampered=structuredClone(f.input);(tampered.rows.find(r=>(r.record_json as any).payload.metric==='preharvest_kernel_moisture')!.record_json as any).payload.value=1;assert.equal(project(tampered,f.ports).status,'HOLD');
});
test('original byte verification rejects fabricated originals; optional actual original evidence checked when available',()=>{
 assert.equal(verifyManitobaHarvestOriginalsV1({source:Buffer.from('fake'),copyright:Buffer.from('fake'),rights:Buffer.from('fake')}),false);
 const path=process.env.GEOX_MANITOBA_RESEARCH_ORIGINALS;
 if(path)assert(verifyManitobaHarvestOriginalsV1({source:readFileSync(path+'/manitoba-harvest.html'),copyright:readFileSync(path+'/manitoba-copyright.html'),rights:readFileSync(path+'/OpenMB-Information-Data-Use-Licence.pdf')}));
});
test('independent physical stock transfer only after exact claim, capacity and elapsed time; existing observation reader consumes committed device raw metrics',async()=>{
 const f=await fixture(),w=project(f.input,f.ports);if(w.status!=='TEST_ONLY_CONDITIONAL_HARVEST_WINDOW')throw Error(w.reason);
 const s:SimulatedHarvestDeviceStateV1=signed({...flags,formal_eligible:false,scope,program_fact_id,world_ref:'independent-world',world_initial_source_sha256:'c'.repeat(64),device_id:devices.equipment,transport_id:devices.transport,wet_receiving_id:devices.reception,dryer_id:devices.drying,dry_storage_id:devices.storage,semantics:'INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST',revision:0,observed_at_ms:1000,valid_until_ms:7200000,recoverable_standing_wet_kg:900,simulated_grain_moisture_pct:24.8,simulated_moisture_uncertainty_pct:.2,combine_throughput_kg_per_hour:3600,combine_ready:true,transport_free_kg:700,transport_loaded_kg:0,wet_receiving_unreserved_kg:650,dryer_unreserved_kg:500,dry_storage_unreserved_kg:600,downstream_reserved_kg:0} as const);
 const c:SimulatedHarvestDeviceClaimV1=signed({...flags,formal_eligible:false,scope,program_fact_id,approval_ref:'bounded-consent',claim_ref:'claim-1',world_ref:s.world_ref,device_id:s.device_id,window_sha256:w.result_sha256,before_state_sha256:s.content_sha256,max_transfer_kg:1000,started_at_ms:1000,latest_finish_ms:7200000} as const);
 let committed:SimulatedHarvestDeviceEffectV1|null=null,grant=true,current=s;
 const p={grantCurrent:()=>grant,windowCurrent:()=>true,claimCurrent:()=>true,stateCurrent:(v:SimulatedHarvestDeviceStateV1)=>v.content_sha256===current.content_sha256,runCurrent:()=>true,readCommittedEffect:()=>committed};
 const run:SimulatedHarvestDeviceRunV1=signed({...flags,formal_eligible:false,scope,program_fact_id,claim_sha256:c.content_sha256,device_id:c.device_id,device_run_ref:'virtual-run-1',started_at_ms:1000,completed_at_ms:121000,logical_completed_at:day+'T14:00:00.000Z'} as const);
 const i={state:s,claim:c,window:w,run};
 assert.equal(move(i,{...p,runCurrent:()=>false}).status,'HOLD');
 assert.equal(move({...i,run:revise(run,{completed_at_ms:7200000})},p).status,'HOLD');
 const a=move(i,p);if(a.status!=='SIMULATED_HARVEST_EFFECT_PREPARED')throw Error(a.status==='HOLD'?a.reason:a.status);
 assert.equal(a.effect.simulated_grain_mass_kg,120);assert.equal(a.effect.after_state.recoverable_standing_wet_kg,780);assert.equal(a.effect.after_state.transport_loaded_kg,120);assert.equal(a.effect.after_state.downstream_reserved_kg,120);assert.equal(a.effect.harvest_loss_kg,null);
 const pp={grantCurrent:()=>grant,readCommittedEffect:()=>committed,assertAfterStateCurrent:(v:SimulatedHarvestDeviceStateV1)=>v.content_sha256===current.content_sha256};
 assert.equal(raw(a.effect,pp).status,'HOLD');committed=a.effect;current=a.effect.after_state;
 assert(validateSimulatedHarvestDeviceEffectV1(a.effect));assert(!validateSimulatedHarvestDeviceEffectV1(revise(a.effect,{after_state:revise(a.effect.after_state,{recoverable_standing_wet_kg:799})})));assert.equal(move({...i,state:current},p).status,'REPLAY_COMMITTED_EFFECT');
 const r=raw(a.effect,pp);if(r.status!=='SIMULATED_HARVEST_RAW_READY')throw Error(r.reason);
 const rows=r.metrics.map(x=>{const id=createHash('sha256').update([scope.tenant_id,r.device_id,x.metric,r.observed_at_ms].join('|')).digest('hex');return {fact_id:'raw_'+id,source:'sim',record_json:{type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(r.observed_at_ms).toISOString(),entity:{tenant_id:scope.tenant_id,device_id:r.device_id},payload:{...x,source:'sim',source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',ts_ms:r.observed_at_ms,telemetry_id:id}}};});
 const obsPorts={clock:()=>121001,grantCurrent:async()=>true,bindings:[{scope,program_fact_id,crop_code:'CORN',device_id:r.device_id,source:'sim',max_age_ms:1000,mass_metric:'grain_mass',moisture_metric:'grain_moisture',batch_token_metric:'batch_token'}],db:{async query(sql:string,v:any[]){return sql.includes('device_binding_index')?{rows:[{field_id:scope.field_id,bound_ts_ms:100}]}:{rows:rows.filter(x=>x.record_json.payload.metric===v[2])};}}};
 const observation=await readManagerSimulatedHarvestObservationV1({scope,program_fact_id,crop_code:'CORN',batch_ref:r.batch_ref},obsPorts);
 if(observation.status!=='SIMULATED_OBSERVED')throw Error(observation.reason);
 assert(validateSimulatedHarvestObservationIntegrityV1(observation.receipt));assert.equal(observation.receipt.simulated_grain_mass_kg,120);assert.equal(observation.receipt.actual_harvest_kg,null);
 // Original harvest journal seam must see exact verified observation only.
 let allowObservation=true,retained=new Map<string,string>();
 const consumeInput={scope,program_fact_id,crop_code:'CORN',approval_ref:c.approval_ref,claim:c,effect:a.effect};
 const cp:Parameters<typeof consume>[1]={...pp,observationGrantCurrent:()=>allowObservation,claimCurrent:p.claimCurrent,observation:obsPorts,async recordHarvest(receipt,stillCurrent){
  assert(stillCurrent());assert.equal(receipt.observation_sha256,observation.receipt.observation_sha256);
  retained.set(receipt.receipt_id,receipt.observation_sha256);return {status:'RECORDED'};
 }};
 assert.equal((await consume(consumeInput,{...cp,readCommittedEffect:()=>null})).status,'HOLD');
 assert.equal((await consume({...consumeInput,approval_ref:'wrong'},cp)).status,'HOLD');
 assert.equal((await consume({...consumeInput,scope:{...scope,field_id:'foreign'}},cp)).status,'HOLD');
 allowObservation=false;assert.equal((await consume(consumeInput,cp)).status,'HOLD');allowObservation=true;
 assert.equal((await consume(consumeInput,{...cp,recordHarvest:async()=>({status:'HOLD'})})).status,'HOLD');
 const massRow=rows.find(x=>x.record_json.payload.metric==='grain_mass')!,priorValue=massRow.record_json.payload.value;
 massRow.record_json.payload.value=999;assert.equal((await consume(consumeInput,cp)).status,'HOLD');massRow.record_json.payload.value=priorValue;
 const saved=await consume(consumeInput,cp);assert.equal(saved.status,'SIMULATED_HARVEST_OBSERVATION_RECORDED');
 if(saved.status!=='SIMULATED_HARVEST_OBSERVATION_RECORDED')throw Error('not recorded');
 assert.equal(saved.receipt.simulated_grain_mass_kg,120);assert.equal(saved.receipt.modeled_revenue,null);assert.equal(saved.grain_quality,null);
 assert.equal((await consume(consumeInput,cp)).status,'SIMULATED_HARVEST_OBSERVATION_RECORDED');assert.equal(retained.size,1);
 // Actual original journal and persisted business readback in an isolated
 // PGlite database; the grant closure includes the bridge's exact fence.
 const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
 if(pg){
  const {PGlite}=await import(pg);const db=new PGlite();try{
   await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text); CREATE TABLE public.device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);");
   const query=async(sql:string,args:any[])=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
   await query('INSERT INTO public.field_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);
   await query('INSERT INTO public.device_binding_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,r.device_id,scope.field_id,100]);
   for(const row of rows)await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[row.fact_id,row.record_json.occurred_at,row.source,JSON.stringify(row.record_json)]);
   let fence:()=>boolean=()=>grant; const journal=createIsolatedAutonomousProductJournalV1({pool:{connect:async()=>({query,release(){}})} as any,scope:{...scope,program_fact_id},actor_id:'manager',approval_ref:c.approval_ref,valid_until_ms:7200000,max_model_water_m3:0,max_model_operations:0,work_limits:[],harvest_observation_limit:1,harvest_crop_code:'CORN',grantCurrent:()=>fence(),clock:obsPorts.clock,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true});
   await journal.checkpoint.persist(0,{scope,approval_ref:c.approval_ref,revision:1,source_event_ref:'harvest-observe',program_fact_id,state:'WAIT',reason:'TEST_ONLY_WAIT',checked_at_ms:121001,next_check_at_ms:122001,candidate_ids:[],...flags});
   const livePorts:Parameters<typeof consume>[1]={...cp,observation:{...obsPorts,db:{query}},async recordHarvest(receipt,current){fence=current;return journal.recordHarvest(receipt);}};
   assert.equal((await consume(consumeInput,livePorts)).status,'SIMULATED_HARVEST_OBSERVATION_RECORDED');
   assert.equal((await consume(consumeInput,livePorts)).status,'SIMULATED_HARVEST_OBSERVATION_RECORDED');
   const persisted=await journal.readPort.read({scope:{...scope,program_fact_id},actor_id:'manager'});assert.equal(persisted?.harvest_observations?.length,1);assert.equal(persisted?.harvest_observations?.[0].simulated_grain_mass_kg,120);assert.equal(persisted?.harvest_observations?.[0].actual_revenue,null);
   allowObservation=false;assert.equal((await consume(consumeInput,livePorts)).status,'HOLD');allowObservation=true;
   const n=await query("SELECT count(*) AS count FROM public.facts WHERE record_json#>>'{payload,kind}'='HARVEST_OBSERVATION'",[]);assert.equal(Number(n.rows[0].count),1);
  }finally{await db.close();}
 }

 grant=false;assert.equal(move({...i,state:current},p).status,'HOLD');assert.equal(raw(a.effect,pp).status,'HOLD');assert.equal((await consume(consumeInput,cp)).status,'HOLD');
});

test('normal regional provider reads retained original bytes and live scoped inputs; foreign region and changed source hold',async()=>{
 const f=await fixture(),path=process.env.GEOX_MANITOBA_RESEARCH_ORIGINALS;
 const readRetainedOriginals=async()=>path?{source:readFileSync(path+'/manitoba-harvest.html'),copyright:readFileSync(path+'/manitoba-copyright.html'),rights:readFileSync(path+'/OpenMB-Information-Data-Use-Licence.pdf')}:null;
 const p={...f.ports,clock:()=>1000,readRetainedOriginals,readCurrentInput:async()=>f.input};
 const identity=f.input.current_identity;
 assert.equal((await readWindow({...identity,region:'NL'},p)).status,'HOLD');
 assert.equal((await readWindow(identity,{...p,readRetainedOriginals:async()=>null})).status,'HOLD');
 if(path){const r=await readWindow(identity,p);assert.equal(r.status,'TEST_ONLY_CONDITIONAL_HARVEST_WINDOW');
 assert.equal((await readWindow(identity,{...p,clock:()=>7200000})).status,'HOLD');
 assert.equal((await readWindow(identity,{...p,readCurrentInput:async()=>({...f.input,current_identity:{...identity,cultivar_id:'wrong'}})})).status,'HOLD');}
});

for(const initialStanding of [900,200])test('original generic harvest-only product journal atomically fences stock CAS, exact effect and original grain observation; season completion '+initialStanding,{skip:!process.env.GEOX_TEST_SOWING_PGLITE_MODULE,timeout:60000},async()=>{
 const {PGlite}=await import(process.env.GEOX_TEST_SOWING_PGLITE_MODULE!),db=new PGlite();
 const {createProductHostEpochV1,createProductFieldWriteTurnV1}=await import('./manager_autonomous_product_host_epoch_v1.js');
 const {projectManagerAutonomousSeasonPlanV1}=await import('../domain/program/manager_autonomous_season_plan_v1.js');
 try{
  await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);CREATE TABLE public.device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);");
  const query=async(sql:string,args?:any[])=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
  const pool={connect:async()=>({query,release(){}})} as any;
  const f=await fixture(),w=project(f.input,f.ports);if(w.status!=='TEST_ONLY_CONDITIONAL_HARVEST_WINDOW')throw Error(w.reason);
  await query('INSERT INTO public.field_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);
  for(const b of f.input.bindings)await query('INSERT INTO public.device_binding_index_v1 VALUES($1,$2,$3,$4)',[b.tenant_id,b.device_id,b.field_id,b.bound_at_ms]);
  for(const r of f.input.rows)await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[r.fact_id,(r.record_json as any).occurred_at,r.source,JSON.stringify(r.record_json)]);
  const fullScope={...scope,program_fact_id},approval_ref='harvest-trial',actor_id='actor',until=3600000;
  let now=1000,grant=true,observationAllowed=true,sourceCurrent=true;let completion:any=null,completionCurrent=true,operatingVoucherCurrent=true,operatingScopeAdmitted=true;const clock=()=>now;
  const voucherSource='test-only/independent-season-operating-voucher/v1';
  const operatingVoucher={readCurrent:async(tx:any,sc:any,ref:string,completionHash:string)=>{const r=(await tx.query("SELECT fact_id,record_json FROM public.facts WHERE source=$1 AND record_json#>>'{payload,consent_ref}'=$2 AND record_json#>>'{payload,model_completion_sha256}'=$3 LIMIT 2",[voucherSource,ref,completionHash])).rows;return operatingVoucherCurrent&&digest(sc)===digest(fullScope)&&r.length===1?{fact_id:r[0].fact_id,evidence:r[0].record_json.payload}:null;},assertCurrent:async(tx:any,id:string,evidence:any)=>{const r=(await tx.query('SELECT source,record_json FROM public.facts WHERE fact_id=$1',[id])).rows;return operatingVoucherCurrent&&r.length===1&&r[0].source===voucherSource&&digest(r[0].record_json.payload)===digest(evidence);}};
  const policy={generic_harvest_approval_ref:'independent-harvest-operation',generic_harvest_observation_approval_ref:'independent-harvest-observation',generic_harvest_world_ref:'independent-world',generic_harvest_max_operations:2,generic_harvest_max_total_kg:200,generic_harvest_cost_semantics:'UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY'} as const;
  const consent={scope:fullScope,actor_id,owner_ref:'owner',approval_ref,created_at_ms:900,valid_until_ms:until,interval_ms:5000,max_model_operations:0,max_model_water_m3:0,harvest_observation_limit:2,harvest_crop_code:'CORN',...policy,...flags};
  const consentFact=async(event:'CONSENT'|'TERMINAL')=>{const b={consent,event,reason:event==='TERMINAL'?'AUTHORITY_REVOKED':null};await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([fullScope,approval_ref,event]),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...fullScope,approval_ref,event,body:b,body_sha256:digest(b)}})]);};
  await consentFact('CONSENT');
  const isoFlags={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true} as const;
  const fieldWriteTurn=createProductFieldWriteTurnV1();const epoch=createProductHostEpochV1({pool,fieldWriteTurn,scope:fullScope,actor_id,approval_ref,valid_until_ms:until,lease_duration_ms:60000,clock,...isoFlags});assert(await epoch.claim());
  const journal=createIsolatedAutonomousProductJournalV1({pool,fieldWriteTurn,scope:fullScope,actor_id,approval_ref,valid_until_ms:until,max_model_water_m3:0,max_model_operations:0,harvest_observation_limit:2,harvest_crop_code:'CORN',interval_ms:5000,scenario_not_before_ms:900,require_product_consent_journal:true,host_epoch:epoch,grantCurrent:()=>grant,seasonCompletionEvidence:{readCurrent:async()=>completion,assertCurrent:async()=>completionCurrent,get operatingVoucher(){return operatingScopeAdmitted?operatingVoucher:undefined;}},clock,...policy,...isoFlags});
  const state:SimulatedHarvestDeviceStateV1=signed({...flags,formal_eligible:false,scope,program_fact_id,world_ref:policy.generic_harvest_world_ref,world_initial_source_sha256:'c'.repeat(64),device_id:devices.equipment,transport_id:devices.transport,wet_receiving_id:devices.reception,dryer_id:devices.drying,dry_storage_id:devices.storage,semantics:'INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST',revision:0,observed_at_ms:1000,valid_until_ms:until,recoverable_standing_wet_kg:initialStanding,simulated_grain_moisture_pct:24.8,simulated_moisture_uncertainty_pct:.2,combine_throughput_kg_per_hour:360000,combine_ready:true,transport_free_kg:700,transport_loaded_kg:0,wet_receiving_unreserved_kg:650,dryer_unreserved_kg:500,dry_storage_unreserved_kg:600,downstream_reserved_kg:0} as const);
  await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['world-initial','test-only/independent-harvest-state/v1',JSON.stringify({payload:state})]);
  const binding={scope,program_fact_id,crop_code:'CORN',device_id:devices.equipment,source:'sim',max_age_ms:10000,mass_metric:'grain_mass',moisture_metric:'grain_moisture',batch_token_metric:'batch_token'};
  const ports={
   grantCurrent:()=>grant&&sourceCurrent,
   async windowCurrent(tx:any,input:typeof w){const rows=(await tx.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[f.input.rows.map(r=>r.fact_id)])).rows;const actual=project({...f.input,rows},f.ports);return sourceCurrent&&now<w.valid_until_ms&&digest(actual)===digest(input);},
   async stateCurrent(tx:any,s:SimulatedHarvestDeviceStateV1){if(!sourceCurrent)return false;if(s.revision===0){const r=(await tx.query("SELECT record_json FROM public.facts WHERE fact_id='world-initial'")).rows[0];return digest(r?.record_json?.payload)===digest(s);}
    const rs=(await tx.query("SELECT record_json FROM public.facts WHERE record_json#>>'{payload,kind}'='HARVEST_MODEL_EFFECT'")).rows;return rs.some((r:any)=>digest(r.record_json?.payload?.body?.event?.effect?.after_state)===digest(s));},
   async runCurrent(tx:any,r:SimulatedHarvestDeviceRunV1){const row=(await tx.query('SELECT record_json FROM public.facts WHERE fact_id=$1',[r.device_run_ref])).rows[0];return sourceCurrent&&digest(row?.record_json?.payload)===digest(r);}
  };
  const preview={status:'CURRENT_REFERENCE_PREVIEW',decision_time:new Date(900).toISOString(),input_sha256:'a'.repeat(64),test_only:true,action_authority:false,production_eligible:false,persisted:false,candidates:[]};
  let revision=0,previous:any=null;
  let projectedPlan:ReturnType<typeof projectManagerAutonomousSeasonPlanV1>|null=null;
  const loop=createManagerAutonomousReferenceLoopV1({scope,approval_ref,valid_until_ms:until,interval_ms:5000,generic_harvest_reference:{approval_ref:policy.generic_harvest_approval_ref,world_ref:policy.generic_harvest_world_ref,max_total_kg:policy.generic_harvest_max_total_kg,irrigation_also_admitted:false},test_only:true,production_hold:true},{clock,grantCurrent:async()=>grant,readSnapshot:async()=>({scope,program_fact_id,program_status:'DRAFT',test_only:true,action_authority:false,production_plan:{program_fact_id,season_id:scope.season_id,sources:{current_science_preview:preview}}}),projectSeasonPlan:async()=>projectedPlan,readCheckpoint:journal.checkpoint.readCheckpoint,persist:journal.checkpoint.persist});
  const checkpoint=async(s:SimulatedHarvestDeviceStateV1,source_event_ref:string)=>{
   const quantity=Math.min(200,s.recoverable_standing_wet_kg,s.transport_free_kg,s.wet_receiving_unreserved_kg,s.dryer_unreserved_kg,s.dry_storage_unreserved_kg,w.wet_route_capacity_kg);
   const qbody={...flags,scope,program_fact_id,candidate_id:'TEST_ONLY_HARVEST_WORK',kind:'HARVEST_SIMULATION',quantity,quantity_unit:'KG_HARVEST_CAPACITY',source_ref:'independent-window',source_version:'v1',review_ref:'independent-review',evidence_sha256:w.result_sha256,approved_at_ms:now,valid_until_ms:Math.min(s.valid_until_ms,w.valid_until_ms),window:{start_ms:now,end_ms:Math.min(s.valid_until_ms,w.valid_until_ms)},qualification:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC',model_qualification:'MODEL_HARVEST_WINDOW',real_method_qualification:false,source_event_ref,model_work_approval_ref:policy.generic_harvest_approval_ref,harvest_window_sha256:w.result_sha256,harvest_state_sha256:s.content_sha256,harvest_world_ref:s.world_ref} as const;
   const q={...qbody,contract_sha256:digest(qbody)},resources={scope,program_fact_id,source_ref:'stock-'+s.content_sha256,observed_at_ms:now,valid_until_ms:s.valid_until_ms,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:'TEST_ONLY_HARVEST_WORK',resource_ref:'independent-stock-route',available_quantity:quantity,quantity_unit:'KG_HARVEST_CAPACITY',duration_ms:10000,windows:[{start_ms:now,end_ms:now+10000}]}]} as any;
   const plan=projectManagerAutonomousSeasonPlanV1({scope,program_fact_id,crop_code:'CORN',planned_area_ha:1,season_start:'2030-04-01',season_end:day,preview,resources,engineering_qualifications:[q],now_ms:now},previous);previous=plan;
   assert.equal(plan.lines.find(x=>x.candidate_id===q.candidate_id)?.status,'CONDITIONAL_SCHEDULE_REFERENCE');
   projectedPlan=plan;
   // First tick intentionally has NO external notification yet (the original
   // source was discovered while evaluating). A typed current qualification
   // itself pins the exact source without a fake irrigation reference.
   const cp=await loop.tick(revision===0?undefined:'queued-other-source-'+revision);
   assert(cp);assert.equal(cp.state,'REVIEW_REQUIRED');assert.equal(cp.reason,'HARVEST_MODEL_CURRENT_REFERENCE_REVIEW');assert.deepEqual(cp.candidate_ids,['TEST_ONLY_HARVEST_WORK']);assert.equal(cp.source_event_ref,source_event_ref);assert.equal(cp.revision,revision+1);revision++;
  };
  const trigger=f.input.history.admissions.at(-1)!.source_event_ref;
  await checkpoint(state,trigger);
  assert.equal((await journal.claimHarvest({source_event_ref:trigger,window:w,before_state:revise(state,{scope:{...scope,field_id:'foreign'}})},ports)).status,'UNKNOWN');
  sourceCurrent=false;assert.equal((await journal.claimHarvest({source_event_ref:trigger,window:w,before_state:state},ports)).status,'UNKNOWN');sourceCurrent=true;
  const claimCount=async()=>Number((await query("SELECT count(*)::int n FROM public.facts WHERE record_json#>>'{payload,kind}'='HARVEST_MODEL_CLAIM'")).rows[0].n);
  const deniedBudget=await journal.claimHarvest({source_event_ref:trigger,window:w,before_state:state},{...ports,minimumExecutionBudgetMs:async()=>until});
  assert.equal(deniedBudget.status,'UNKNOWN');assert.equal(deniedBudget.reason,'HARVEST_MODEL_EXECUTION_BUDGET_NOT_CURRENT');assert.equal(await claimCount(),0);
  let budgetReads=0;
  const spentBudget=await journal.claimHarvest({source_event_ref:trigger,window:w,before_state:state},{...ports,minimumExecutionBudgetMs:async()=>++budgetReads===1?1:until});assert.equal(spentBudget.status,'UNKNOWN');assert.equal(spentBudget.reason,'HARVEST_MODEL_CLAIM_EXECUTION_BUDGET_EXHAUSTED');
  assert.equal(await claimCount(),0);assert.equal(budgetReads,2);

  let enterClaim!:()=>void,releaseClaim!:()=>void;const enteredClaim=new Promise<void>(r=>{enterClaim=r;}),claimGate=new Promise<void>(r=>{releaseClaim=r;});let firstCheck=true;
  const claiming=journal.claimHarvest({source_event_ref:trigger,window:w,before_state:state},{...ports,async windowCurrent(tx,input){if(firstCheck){firstCheck=false;enterClaim();await claimGate;}return ports.windowCurrent(tx,input);}});
  await enteredClaim;let epochEnded=false;const heartbeat=epoch.renew(()=>grant).then(r=>{epochEnded=true;return r;});await new Promise(r=>setTimeout(r,25));assert.equal(epochEnded,false,'renew must wait behind actual original claim field write');
  releaseClaim();const c=await claiming;if(c.status!=='CLAIMED')throw Error(JSON.stringify(c));assert(await heartbeat);
  assert.equal(c.claim.max_transfer_kg,200);assert.equal((await journal.claimHarvest({source_event_ref:trigger,window:w,before_state:state},ports)).status,'UNKNOWN');
  async function runEffect(claim:SimulatedHarvestDeviceClaimV1,elapsed:number){
   now=claim.started_at_ms+elapsed;
   const run:SimulatedHarvestDeviceRunV1=signed({...flags,formal_eligible:false,scope,program_fact_id,claim_sha256:claim.content_sha256,device_id:claim.device_id,device_run_ref:'run-'+claim.claim_ref,started_at_ms:claim.started_at_ms,completed_at_ms:now,logical_completed_at:day+'T14:00:00.000Z'} as const);
   await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',[run.device_run_ref,'test-only/independent-harvest-run/v1',JSON.stringify({payload:run})]);
   assert.equal((await journal.commitHarvestEffect(claim.claim_ref,revise(run,{completed_at_ms:now+1}),ports)).status,'HOLD');
   grant=false;assert.equal((await journal.commitHarvestEffect(claim.claim_ref,run,ports)).status,'HOLD');grant=true;
   const e=await journal.commitHarvestEffect(claim.claim_ref,run,ports);if(e.status!=='EFFECT_RECORDED')throw Error(JSON.stringify(e));
   assert.equal((await journal.commitHarvestEffect(claim.claim_ref,run,ports)).status,'EFFECT_RECORDED');
   const retained=await journal.readHarvestModelState({scope:fullScope,actor_id});assert.equal(retained?.effect?.content_sha256,e.effect.content_sha256);
   assert.equal((await journal.readPort.read({scope:fullScope,actor_id}))?.model_pending,true);
   return e.effect;
  }
  const e=await runEffect(c.claim,1200);assert.equal(e.simulated_grain_mass_kg,120);assert.equal(e.after_state.recoverable_standing_wet_kg,initialStanding-120);
  assert.equal((await journal.claimHarvest({source_event_ref:trigger,window:w,before_state:state},ports)).status,'UNKNOWN');
  const record=async(claim:SimulatedHarvestDeviceClaimV1,effect:SimulatedHarvestDeviceEffectV1)=>{
   const projected=raw(effect,{grantCurrent:()=>grant,readCommittedEffect:()=>effect,assertAfterStateCurrent:s=>digest(s)===digest(effect.after_state)});if(projected.status!=='SIMULATED_HARVEST_RAW_READY')throw Error(projected.reason);
   // Only after durable exact effect; original raw telemetry schema/IDs.
   for(const m of projected.metrics){const token=createHash('sha256').update([scope.tenant_id,projected.device_id,m.metric,projected.observed_at_ms].join('|')).digest('hex'),record={type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(projected.observed_at_ms).toISOString(),entity:{tenant_id:scope.tenant_id,device_id:projected.device_id},payload:{...m,source:'sim',source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',ts_ms:projected.observed_at_ms,telemetry_id:token}};await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',['raw_'+token,record.occurred_at,'sim',JSON.stringify(record)]);}
   now++;
   const p={clock,bindings:[binding],db:{query},grantCurrent:async()=>true},r=await readManagerSimulatedHarvestObservationV1({scope,program_fact_id,crop_code:'CORN',batch_ref:effect.batch_ref},p);if(r.status!=='SIMULATED_OBSERVED')throw Error(r.reason);
   const options={claim_ref:claim.claim_ref,binding,current:()=>grant,observationCurrent:()=>observationAllowed};
   assert.equal((await journal.recordHarvest(r.receipt)).status,'HOLD');
   observationAllowed=false;assert.equal((await journal.recordHarvest(r.receipt,options)).status,'HOLD');observationAllowed=true;
   assert.equal((await journal.recordHarvest(r.receipt,{...options,claim_ref:'wrong'})).status,'HOLD');
   assert.equal((await journal.recordHarvest(r.receipt,options)).status,'RECORDED');assert.equal((await journal.recordHarvest(r.receipt,options)).status,'RECORDED');
   return r.receipt;
  };
  const receipt=await record(c.claim,e);assert.equal(receipt.actual_harvest_kg,null);assert.equal(receipt.modeled_revenue,null);
  assert.equal((await journal.readPort.read({scope:fullScope,actor_id}))?.model_pending,false);
  const nextRef=receipt.simulated_harvest_fact_refs.batch.split(':')[0];await checkpoint(e.after_state,nextRef);
  const c2=await journal.claimHarvest({source_event_ref:nextRef,window:w,before_state:e.after_state},ports);if(c2.status!=='CLAIMED')throw Error(JSON.stringify(c2));
  assert.equal(c2.claim.max_transfer_kg,80);const e2=await runEffect(c2.claim,1200);assert.equal(e2.simulated_grain_mass_kg,80);assert.equal(e2.after_state.recoverable_standing_wet_kg,initialStanding-200);const receipt2=await record(c2.claim,e2);
  const final=await journal.readPort.read({scope:fullScope,actor_id});assert.equal(final?.harvest_observations?.length,2);assert.equal(final?.harvest_observations?.reduce((sum,r)=>sum+r.simulated_grain_mass_kg,0),200);assert.equal(final?.model_pending,false);
  const close=final?.season_completion_review;assert.equal(close?.status,'HOLD');assert.equal(close?.completed_modeled_batches,2);assert.equal(close?.observed_modeled_wet_grain_kg,200);assert.equal(close?.last_retained_standing_wet_kg,initialStanding-200);assert.equal(close?.last_retained_transport_loaded_kg,200);assert(close?.reasons.includes('MODELED_TRANSPORT_DRYING_STORAGE_NOT_COMPLETED'));assert.equal(close?.reasons.includes('MODELED_STANDING_STOCK_REMAINS'),initialStanding>200);assert.equal(close?.actual_harvest_kg,null);assert.equal(close?.actual_cost,null);assert.equal(close?.actual_revenue,null);assert.equal(close?.current_season_close_authority,false);
  if(initialStanding===200){
   // Ordinary exact projector's independently supported zero-work current
   // reference; independent complete model scope and route are still required.
   const proof=signed({scope,program_fact_id,consent_ref:approval_ref,model_work_approval_ref:policy.generic_harvest_approval_ref,world_ref:policy.generic_harvest_world_ref,source_event_ref:receipt2.simulated_harvest_fact_refs.batch.split(':')[0],resource_source_ref:'independent-final-model-resources',last_harvest_state_sha256:e2.after_state.content_sha256,state_revision:e2.after_state.revision,remaining_standing_wet_kg:0,observed_at_ms:now,valid_until_ms:until,semantics:'INDEPENDENT_MODELED_HARVEST_STOCK_EXHAUSTED_NOT_AGRONOMIC',...flags} as const);
   const noWorkInput={scope,program_fact_id,crop_code:'CORN',planned_area_ha:1,season_start:'2030-04-01',season_end:day,preview:{...preview,decision_time:new Date(now).toISOString()},resources:{scope,program_fact_id,source_ref:proof.resource_source_ref,observed_at_ms:now,valid_until_ms:until,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:'TEST_ONLY_HARVEST_WORK',resource_ref:proof.world_ref,available_quantity:0,quantity_unit:'KG_HARVEST_CAPACITY',duration_ms:null,windows:[]}]} as any,harvest_exhaustion:proof,now_ms:now};
   const noWork=projectManagerAutonomousSeasonPlanV1(noWorkInput,previous);
   for(const bad of [{...noWorkInput,harvest_exhaustion:{...proof,content_sha256:'0'.repeat(64)}},{...noWorkInput,harvest_exhaustion:revise(proof,{scope:{...scope,field_id:'foreign'}})},{...noWorkInput,resources:{...noWorkInput.resources,source_ref:'unrelated-source'}},{...noWorkInput,resources:{...noWorkInput.resources,rows:[{...noWorkInput.resources.rows[0],available_quantity:1}]}}])
    assert.equal(projectManagerAutonomousSeasonPlanV1(bad,previous).lines.some(l=>l.status==='NO_WORK_NEEDED'),false);
   assert.equal(noWork.harvest_exhaustion?.content_sha256,proof.content_sha256);assert.equal(noWork.lines[0].candidate_id,'TEST_ONLY_HARVEST_WORK');
   assert.equal(noWork.lines[0].status,'NO_WORK_NEEDED');assert.equal(noWork.resource_status,'SIMULATED_RESOURCE_REFERENCE_CURRENT');
   projectedPlan=noWork;const exhaustedCheckpoint=await loop.tick(proof.source_event_ref);
   assert(exhaustedCheckpoint);assert.equal(exhaustedCheckpoint.revision,++revision);assert.equal(exhaustedCheckpoint.state,'WAIT');assert.equal(exhaustedCheckpoint.reason,'HARVEST_MODEL_STOCK_EXHAUSTED_RECHECK_ROUTE');assert.deepEqual(exhaustedCheckpoint.candidate_ids,[]);

   const unexpectedTerminal=async()=>{throw Error('MUST_NOT_END_UNVERIFIED');};assert.equal(await journal.finalizeModelSeasonReference(revision,unexpectedTerminal),null);
   const completionFactId='independent-completed-model',approval='independent-route-approval';
   const batches:Array<ModeledSeasonCompletionEvidenceV1['batches'][number]>=[];
   for(const [effect,batchReceipt] of [[e,receipt],[e2,receipt2]] as const){
    const wet=effect.simulated_grain_mass_kg,dry=wet-wet/10,t=now+10, refs=['transport-'+effect.batch_ref,'dryer-'+effect.batch_ref,'storage-'+effect.batch_ref] as const;
    const stages=[['TRANSPORT_RECEIVED',effect.after_state.transport_id,t,wet],['DRYING_FINISHED',effect.after_state.dryer_id,t+10,dry],['STORAGE_RECEIVED',effect.after_state.dry_storage_id,t+20,dry]];
    for(const [i,[kind,device_id,observed_at_ms,mass_kg]] of stages.entries())await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[refs[i],new Date(Number(observed_at_ms)).toISOString(),'test-only/independent-harvest-route-observation/v1',JSON.stringify({type:'modeled_harvest_route_observation_v1',payload:{scope:fullScope,consent_ref:approval_ref,approval_ref:approval,world_ref:policy.generic_harvest_world_ref,batch_ref:effect.batch_ref,kind,device_id,observed_at_ms,mass_kg,...flags}})]);
    now=t+20;
    batches.push({batch_ref:effect.batch_ref,receipt_id:batchReceipt.receipt_id,effect_sha256:effect.content_sha256,wet_mass_kg:wet,transport_received_at_ms:t,drying_finished_at_ms:t+10,stored_at_ms:t+20,dry_mass_kg:dry,water_removed_kg:wet-dry,route_source_refs:refs});
   }
   const evidence=signed({scope:fullScope,actor_id,consent_ref:approval_ref,approval_ref:approval,world_ref:policy.generic_harvest_world_ref,checkpoint_revision:revision,plan_semantic_sha256:noWork.semantic_sha256,science_sha256:noWork.source_science_sha256,resource_source_ref:noWork.resource_source_ref,last_harvest_state_sha256:e2.after_state.content_sha256,remaining_work_status:'NO_REMAINING_SUPPORTED_WORK_IN_COMPLETE_MODEL_SCOPE',observed_at_ms:now,valid_until_ms:until,semantics:'INDEPENDENT_MODELED_SEASON_COMPLETION_EVIDENCE_NOT_ACTUAL',batches,...flags});
   await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[completionFactId,new Date(now).toISOString(),'test-only/independent-season-completion/v1',JSON.stringify({type:'modeled_season_completion_evidence_v1',payload:evidence})]);
   completion={fact_id:completionFactId,evidence};
   const good=(await journal.readPort.read({scope:fullScope,actor_id}))?.season_completion_review;assert.equal(good?.status,'MODEL_SEASON_COMPLETION_REFERENCE');assert.equal(good?.modeled_stored_dry_grain_kg,180);assert.equal(good?.actual_revenue,null);assert.equal(good?.current_season_close_authority,false);
   assert.equal(good?.modeled_operating_reference,undefined,'no independent voucher is not zero revenue');
   assert(good?.reasons.includes('INDEPENDENT_COST_VOUCHER_NOT_ESTABLISHED'));assert(good?.reasons.includes('INDEPENDENT_SALE_COVERAGE_INCOMPLETE'));
   assert.equal(await journal.finalizeModelSeasonReference(revision,unexpectedTerminal),null,'admitted but absent operating source must not terminate operation');
   // The original harvest-only, non-financial scope still reaches the
   // existing physical terminal callback. Deliberately roll that probe
   // back, then continue with the admitted operating scope.
   operatingScopeAdmitted=false;let physicalOnlyTerminal=0;
   await assert.rejects(journal.finalizeModelSeasonReference(revision,async()=>{physicalOnlyTerminal++;throw Error('PHYSICAL_ONLY_TERMINAL_ROLLBACK');}),/PHYSICAL_ONLY_TERMINAL_ROLLBACK/);
   assert.equal(physicalOnlyTerminal,1);operatingScopeAdmitted=true;
   const originalLedgerCount=Number((await query("SELECT count(*)::int AS n FROM public.facts WHERE source IN ('manager/season-operating/v1','manager/historical-production/v1','control')")).rows[0].n);
   // Independent virtual weighbridge + transaction observations, not FOP
   // extrapolations from yield targets, price assumptions or manager inputs.
   const retainOperating=async(completionProof:typeof evidence,id:string,overrides:any={})=>{
    const voucher=signed({scope:fullScope,actor_id,consent_ref:approval_ref,world_ref:policy.generic_harvest_world_ref,approval_ref:'independent-financial-voucher-source',source_original_sha256:'a'.repeat(64),source_admission_sha256:'b'.repeat(64),model_completion_sha256:completionProof.content_sha256,observed_at_ms:now,valid_until_ms:until,records:{program_id:scope.program_id,program_fact_id,lines:[
     {kind:'COST',source_ref:'independent-dryer-voucher',line_ref:'1',occurred_on:'2030-10-10',item:'drying',amount_minor:5000,currency:'USD'},
     {kind:'SALE',source_ref:'independent-buyer-voucher',line_ref:'1',occurred_on:'2030-10-10',item:'grain',quantity:108,unit:'kg',amount_minor:10800,currency:'USD'},
     {kind:'SALE',source_ref:'independent-buyer-voucher',line_ref:'2',occurred_on:'2030-10-10',item:'grain',quantity:72,unit:'kg',amount_minor:7200,currency:'USD'}
    ]},sale_allocations:[{source_ref:'independent-buyer-voucher',line_ref:'1',batch_ref:batches[0].batch_ref,quantity_kg:108},{source_ref:'independent-buyer-voucher',line_ref:'2',batch_ref:batches[1].batch_ref,quantity_kg:72}],semantics:'INDEPENDENT_MODELED_OPERATING_VOUCHER_NOT_ACTUAL',...flags,...overrides});
    await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[id,new Date(voucher.observed_at_ms).toISOString(),voucherSource,JSON.stringify({type:'modeled_season_operating_voucher_v1',payload:voucher})]);return voucher;
   };
   const currentOperating=async()=> (await journal.readPort.read({scope:fullScope,actor_id}))?.season_completion_review?.modeled_operating_reference;
   const invalid=await retainOperating(evidence,'bad-voucher',{approval_ref:approval});
   assert.equal(await currentOperating(),undefined,'route authorization cannot substitute for independent voucher admission');assert.equal(await journal.finalizeModelSeasonReference(revision,unexpectedTerminal),null);
   await query("DELETE FROM public.facts WHERE fact_id='bad-voucher'");
   // Independent vouchers record two deliveries from a batch at different
   // observed prices; another batch has only a partial verified delivery.
   const lines=[
    {kind:'COST',source_ref:'independent-dryer-voucher',line_ref:'1',occurred_on:'2030-10-10',item:'drying',amount_minor:5000,currency:'USD'},
    {kind:'SALE',source_ref:'independent-buyer-voucher',line_ref:'1',occurred_on:'2030-10-10',item:'grain',quantity:40,unit:'kg',amount_minor:4000,currency:'USD'},
    {kind:'SALE',source_ref:'independent-buyer-voucher',line_ref:'2',occurred_on:'2030-10-11',item:'grain',quantity:68,unit:'kg',amount_minor:7480,currency:'USD'},
    {kind:'SALE',source_ref:'independent-buyer-voucher',line_ref:'3',occurred_on:'2030-10-12',item:'grain',quantity:20,unit:'kg',amount_minor:1900,currency:'USD'}
   ];
   const allocations=lines.slice(1).map((v,i)=>({source_ref:v.source_ref,line_ref:v.line_ref,batch_ref:batches[i===2?1:0].batch_ref,quantity_kg:v.quantity!}));
   await retainOperating(evidence,'partial-voucher',{records:{program_id:scope.program_id,program_fact_id,lines},sale_allocations:allocations});
   const partial=await currentOperating();assert(partial&&partial.status==='MODEL_OPERATING_PENDING_REFERENCE');
   assert.equal(partial.modeled_stored_dry_kg,180);assert.equal(partial.modeled_sold_dry_kg,128);
   assert.equal(partial.modeled_unsettled_dry_kg,52);assert.equal(partial.modeled_remaining_unsold_kg,null);
   assert.deepEqual(partial.pending_reasons,['INDEPENDENT_SALE_COVERAGE_INCOMPLETE']);
   assert.deepEqual(partial.years,[{year:'2030',totals:[{currency:'USD',modeled_cost_minor:5000,modeled_sales_minor:13380,modeled_difference_minor:8380}]}]);
   assert.equal(partial.actual_cost,null);assert.equal(partial.actual_revenue,null);assert.equal(partial.current_season_close_authority,false);
   assert.deepEqual(await currentOperating(),partial);
   assert.equal(await journal.finalizeModelSeasonReference(revision,unexpectedTerminal),null,'independently evidenced partial sale must remain under the original operating review; the remaining 52 kg is unsettled, not complete');
   assert.equal((await journal.checkpoint.readCheckpoint())?.revision,revision);
   await query("INSERT INTO public.facts SELECT 'competing-partial-voucher',occurred_at,source,record_json FROM public.facts WHERE fact_id='partial-voucher'");
   assert.equal(await currentOperating(),undefined);assert.equal(await journal.finalizeModelSeasonReference(revision,unexpectedTerminal),null);
   await query("DELETE FROM public.facts WHERE fact_id IN ('competing-partial-voucher','partial-voucher')");
   await retainOperating(evidence,'cost-only-voucher',{records:{program_id:scope.program_id,program_fact_id,lines:[lines[0]]},sale_allocations:[]});
   const costOnly=await currentOperating();assert(costOnly&&costOnly.status==='MODEL_OPERATING_PENDING_REFERENCE');
   assert.equal(costOnly.modeled_sold_dry_kg,null);assert.equal(costOnly.modeled_unsettled_dry_kg,180);assert.equal(costOnly.years[0].totals[0].modeled_sales_minor,null);
   assert.equal(await journal.finalizeModelSeasonReference(revision,unexpectedTerminal),null);
   await query("DELETE FROM public.facts WHERE fact_id='cost-only-voucher'");
   await retainOperating(evidence,'sale-only-voucher',{records:{program_id:scope.program_id,program_fact_id,lines:lines.slice(1)},sale_allocations:allocations});
   const noCost=await currentOperating();assert(noCost&&noCost.status==='MODEL_OPERATING_PENDING_REFERENCE');assert.equal(noCost.years[0].totals[0].modeled_cost_minor,null);assert(noCost.pending_reasons.includes('INDEPENDENT_COST_VOUCHER_NOT_ESTABLISHED'));
   assert.equal(await journal.finalizeModelSeasonReference(revision,unexpectedTerminal),null);
   await query("DELETE FROM public.facts WHERE fact_id='sale-only-voucher'");
   console.log('PARTIAL_INDEPENDENT_OPERATING_VOUCHER_REFERENCE',{stored_kg:180,verified_sale_kg:128,unsettled_kg:52,recorded_cost_minor:5000,recorded_sales_minor:13380,operation_not_terminated:true,missing_conflict_and_withdrawal_denied:true,physical_only_prior_behavior:true,actual_revenue:null,close_authority:false});
   const voucher=await retainOperating(evidence,'independent-sale-cost-voucher');
   const observedOperating=await currentOperating();assert(observedOperating);assert.equal(observedOperating.modeled_stored_dry_kg,180);assert.equal(observedOperating.modeled_sold_dry_kg,180);assert.equal(observedOperating.modeled_remaining_unsold_kg,0);
   assert.deepEqual(observedOperating.years,[{year:'2030',totals:[{currency:'USD',modeled_cost_minor:5000,modeled_sales_minor:18000,modeled_difference_minor:13000}]}]);
   assert.equal(observedOperating.actual_revenue,null);assert.equal(observedOperating.current_season_close_authority,false);
   // Read, reread, revoked source, competing duplicate and changed batch or
   // exact mass. No manager ledger or administrative close writes.
   assert.deepEqual(await currentOperating(),observedOperating);operatingVoucherCurrent=false;assert.equal(await currentOperating(),undefined);assert.equal(await journal.finalizeModelSeasonReference(revision,unexpectedTerminal),null);operatingVoucherCurrent=true;
   await query("INSERT INTO public.facts SELECT 'competing-voucher',occurred_at,source,record_json FROM public.facts WHERE fact_id='independent-sale-cost-voucher'");
   assert.equal(await currentOperating(),undefined);assert.equal(await journal.finalizeModelSeasonReference(revision,unexpectedTerminal),null);await query("DELETE FROM public.facts WHERE fact_id='competing-voucher'");
   await query("DELETE FROM public.facts WHERE fact_id='independent-sale-cost-voucher'");
   for(const [i,bad] of [{scope:{...fullScope,season_id:'foreign'}},{sale_allocations:[...voucher.sale_allocations.slice(0,1),{...voucher.sale_allocations[1],batch_ref:batches[0].batch_ref}]},{sale_allocations:[...voucher.sale_allocations.slice(0,1),{...voucher.sale_allocations[1],quantity_kg:73}]}].entries()){
    await retainOperating(evidence,'bad-voucher-'+i,bad);assert.equal(await currentOperating(),undefined);await query('DELETE FROM public.facts WHERE fact_id=$1',['bad-voucher-'+i]);
   }
   assert.equal(Number((await query("SELECT count(*)::int AS n FROM public.facts WHERE source IN ('manager/season-operating/v1','manager/historical-production/v1','control')")).rows[0].n),originalLedgerCount);

   // An independent current native zero snapshot and the whole composite
   // are distinct identities. Exercise the exact original closure reader
   // with actual retained route observations, not a synthetic terminal.
   const {readModeledSeasonCompletionEvidenceV1}=await import('../domain/program/manager_autonomous_native_checkpoint_store_v1.js');
   const zeroN={candidate_id:'N_BASE_REFERENCE',measure:{kind:'BASE_FERTILIZATION',area_ha:1,product_label:'N',product_rate_kg_per_ha:0,condition:'INDEPENDENT_TEST_ONLY_ZERO_REFERENCE'},action_authority:false};
   const nRow={candidate_id:'N_BASE_REFERENCE',resource_ref:'separate-n-stock',available_quantity:5,quantity_unit:'KG_PRODUCT',duration_ms:null,windows:[]};
   const dualResource={...noWorkInput.resources,source_ref:'actual-composite-native-and-n',rows:[...noWorkInput.resources.rows,nRow],native_harvest_resource_snapshot:structuredClone(noWorkInput.resources)};
   const dualInput={...noWorkInput,preview:{...noWorkInput.preview,candidates:[zeroN]},resources:dualResource};
   const dual=projectManagerAutonomousSeasonPlanV1(dualInput,noWork),ids=dual.harvest_exhaustion_resource_identity;
   assert(ids);assert.equal(ids.resource_source_ref,dualResource.source_ref);assert.equal(ids.native_harvest_resource_source_ref,proof.resource_source_ref);assert.equal(ids.native_harvest_resource_snapshot_sha256,digest(dualResource.native_harvest_resource_snapshot));assert(dual.lines.every(l=>l.status==='NO_WORK_NEEDED'));
   assert.equal(projectManagerAutonomousSeasonPlanV1({...dualInput,resources:{...dualResource,native_harvest_resource_snapshot:undefined}},noWork).harvest_exhaustion,undefined);
   assert.equal(projectManagerAutonomousSeasonPlanV1({...dualInput,resources:{...dualResource,source_ref:proof.resource_source_ref,native_harvest_resource_snapshot:undefined}},noWork).harvest_exhaustion,undefined);
   assert(dual.source_science_sha256&&dual.resource_source_ref);const dualEvidence=revise(evidence,{plan_semantic_sha256:dual.semantic_sha256,science_sha256:dual.source_science_sha256,resource_source_ref:dual.resource_source_ref,native_harvest_resource_source_ref:ids.native_harvest_resource_source_ref,native_harvest_resource_snapshot_sha256:ids.native_harvest_resource_snapshot_sha256}) as ModeledSeasonCompletionEvidenceV1;
   const dualId='independent-completed-composite',resourceFact='independent-concurrent-resource-view';
   await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[dualId,new Date(now).toISOString(),'test-only/independent-season-completion/v1',JSON.stringify({type:'modeled_season_completion_evidence_v1',payload:dualEvidence})]);
   await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[resourceFact,new Date(now).toISOString(),'test-only/independent-composite-resource-view/v1',JSON.stringify({type:'modeled_composite_resource_view_v1',payload:dualResource})]);
   const dualPorts={readCurrent:async()=>({fact_id:dualId,evidence:dualEvidence}),assertCurrent:async()=>completionCurrent,readCurrentCompositeResourceSnapshot:async(tx:any)=>{const r=(await tx.query('SELECT source,record_json FROM public.facts WHERE fact_id=$1 LIMIT 2',[resourceFact])).rows;return r.length===1&&r[0].source==='test-only/independent-composite-resource-view/v1'?r[0].record_json.payload:null;}};
   const dualArgs={scope:fullScope,actor_id,consent_ref:approval_ref,world_ref:policy.generic_harvest_world_ref,checkpoint:{...exhaustedCheckpoint,plan_review:dual},clock,grantCurrent:()=>grant,effects:[e,e2],observations:[receipt,receipt2]};
   assert.equal((await readModeledSeasonCompletionEvidenceV1({query} as any,dualPorts,dualArgs))?.stored_dry_kg,180);
   assert.equal(await readModeledSeasonCompletionEvidenceV1({query} as any,{...dualPorts,readCurrentCompositeResourceSnapshot:undefined},dualArgs),null);
   assert.equal(await readModeledSeasonCompletionEvidenceV1({query} as any,dualPorts,{...dualArgs,expected_prior_operations_sha256:'a'.repeat(64)}),null);
   assert.equal(await readModeledSeasonCompletionEvidenceV1({query} as any,{...dualPorts,readCurrentCompositeResourceSnapshot:async()=>({...dualResource,source_ref:'wrong-composite'})},dualArgs),null);
   assert.equal(await readModeledSeasonCompletionEvidenceV1({query} as any,{...dualPorts,readCurrentCompositeResourceSnapshot:async()=>({...dualResource,native_harvest_resource_snapshot:{...dualResource.native_harvest_resource_snapshot,source_ref:'foreign-native'}})},dualArgs),null);
   const stillWork=projectManagerAutonomousSeasonPlanV1({...dualInput,preview:{...dualInput.preview,candidates:[{...zeroN,measure:{...zeroN.measure,product_rate_kg_per_ha:1}}]}},dual);
   assert(stillWork.harvest_exhaustion);assert(stillWork.lines.some(l=>l.candidate_id==='N_BASE_REFERENCE'&&l.status!=='NO_WORK_NEEDED'));
   assert.equal(await readModeledSeasonCompletionEvidenceV1({query} as any,dualPorts,{...dualArgs,checkpoint:{...dualArgs.checkpoint,plan_review:stillWork}}),null);
   completionCurrent=false;assert.equal((await journal.readPort.read({scope:fullScope,actor_id}))?.season_completion_review?.status,'HOLD');completionCurrent=true;
   const old=completion;completion={...completion,evidence:revise(evidence,{scope:{...fullScope,season_id:'other'}})};assert.equal((await journal.readPort.read({scope:fullScope,actor_id}))?.season_completion_review?.status,'HOLD');completion=old;
   // Never silently count an additional conflicting/duplicate route fact.
   await query("INSERT INTO public.facts SELECT 'conflicting-route',occurred_at,source,record_json FROM public.facts WHERE fact_id=$1",[batches[0].route_source_refs[2]]);
   assert.equal((await journal.readPort.read({scope:fullScope,actor_id}))?.season_completion_review?.status,'HOLD');
   await query("DELETE FROM public.facts WHERE fact_id='conflicting-route'");
   // A prior activity under another Plan version/consent is not summed into
   // this ledger nor silently discarded when claiming season completion.
   await query("INSERT INTO public.facts SELECT 'unreconciled-other-consent',occurred_at,source,jsonb_set(jsonb_set(record_json,'{payload,approval_ref}','\"older-consent\"'::jsonb),'{payload,program_fact_id}','\"older-program-version\"'::jsonb) FROM public.facts WHERE record_json#>>'{payload,kind}'='HARVEST_MODEL_CLAIM' LIMIT 1");
   const prior=(await journal.readPort.read({scope:fullScope,actor_id}))?.season_completion_review;assert.equal(prior?.status,'HOLD');assert.equal(prior?.prior_plan_or_consent_activity_unreconciled,true);assert.equal(prior?.observed_modeled_wet_grain_kg,200);
   await query("DELETE FROM public.facts WHERE fact_id='unreconciled-other-consent'");
   const storage=(await query('SELECT * FROM public.facts WHERE fact_id=$1',[batches[0].route_source_refs[2]])).rows[0];
   await query('DELETE FROM public.facts WHERE fact_id=$1',[batches[0].route_source_refs[2]]);
   assert.equal((await journal.readPort.read({scope:fullScope,actor_id}))?.season_completion_review?.status,'HOLD');
   assert.equal(await journal.finalizeModelSeasonReference(revision,unexpectedTerminal),null);
   await query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',[storage.fact_id,storage.occurred_at,storage.source,JSON.stringify(storage.record_json)]);
   assert.equal(await journal.finalizeModelSeasonReference(revision-1,unexpectedTerminal),null);
   completionCurrent=false;assert.equal(await journal.finalizeModelSeasonReference(revision,unexpectedTerminal),null);completionCurrent=true;
   const {createManagerAutonomousVirtualRuntimeV1}=await import('./manager_autonomous_virtual_runtime_v1.js');
   let terminal:any=null,stopped:string|null=null,error:unknown=null,preAttempts=0,projections=0;
   const writeTerminal:Parameters<typeof journal.finalizeModelSeasonReference>[1]=async(tx,review)=>{
    const body={consent,event:'TERMINAL',reason:'MODEL_SEASON_COMPLETION_REFERENCE',model_completion_reference:review};
    const r=await tx.query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb) RETURNING fact_id',['fop_product_trial_'+digest([fullScope,approval_ref,'TERMINAL']),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...fullScope,approval_ref,event:'TERMINAL',body,body_sha256:digest(body)}})]);return r.rowCount===1;
   };
   const failWork=async()=>{throw Error('MUST_NOT_EXECUTE_DURING_COMPLETION');};
   const makeDriver=(notifyFirst?:string)=>createManagerAutonomousVirtualRuntimeV1({scope,approval_ref,valid_until_ms:until,interval_ms:5000,generic_harvest_reference:{approval_ref:policy.generic_harvest_approval_ref,world_ref:policy.generic_harvest_world_ref,max_total_kg:policy.generic_harvest_max_total_kg,irrigation_also_admitted:false},test_only:true,production_hold:true},{reference:{clock,grantCurrent:async()=>grant,readSnapshot:async()=>{projections++;return {scope,program_fact_id,program_status:'DRAFT',test_only:true,action_authority:false,production_plan:{program_fact_id,season_id:scope.season_id,sources:{current_science_preview:preview}}};},projectSeasonPlan:async()=>projectedPlan,...journal.checkpoint},virtual:{clock,grantCurrent:failWork,claim:failWork,finish:failWork},resolveVirtualInputs:failWork,applyModeledReceipt:failWork,subscribe:notify=>{if(notifyFirst)notify(notifyFirst);return()=>{};},onOutcome:()=>{throw Error('MUST_NOT_EXECUTE_DURING_COMPLETION');},onError:e=>{error=e;},onStopped:reason=>{stopped=reason;},processScheduledWork:async(cp,_open,mode)=>{if(mode==='FINALIZATION_ONLY'){preAttempts++;assert.equal(cp.plan_review?.harvest_exhaustion?.content_sha256,proof.content_sha256);}const r=await journal.finalizeModelSeasonReference(cp.revision,writeTerminal);if(r){terminal=r;return {handled:true,followup:null,terminal_reason:'MODEL_SEASON_COMPLETION_REFERENCE'};}return {handled:true,followup:null};}});
   // Source permission changes after producer retained the exact proof. The
   // real journal finalizer must reject, not invoke either action adapter.
   completionCurrent=false;const denied=makeDriver();denied.start();await denied.settled();denied.stop();assert.equal(preAttempts,1);assert.equal(terminal,null);assert.equal(error,null);assert.equal((await journal.checkpoint.readCheckpoint())?.revision,revision);completionCurrent=true;
   // A distinct new source takes priority over existing completion proof.
   // On loss of the current exhaustion source, the original loop advances
   // the checkpoint and does not consume the previously retained proof.
   projectedPlan=null;const changed=makeDriver('new-source-observation');changed.start();await changed.settled();changed.stop();assert.equal(error,null);assert.equal(terminal,null);assert.equal(preAttempts,1);const changedCp=await journal.checkpoint.readCheckpoint();assert.equal(changedCp?.revision,++revision);assert.equal(changedCp?.source_event_ref,'new-source-observation');assert.equal(await journal.finalizeModelSeasonReference(revision,unexpectedTerminal),null);
   // An independent source really recovers and generates a NEW exact proof;
   // the old proof cannot be rebound to the successor checkpoint.
   projectedPlan=noWork;const restored=await loop.tick(proof.source_event_ref);assert(restored);assert.equal(restored.revision,++revision);assert.equal(await journal.finalizeModelSeasonReference(revision,unexpectedTerminal),null);
   const recoveredEvidence=revise(evidence,{checkpoint_revision:revision,observed_at_ms:++now}),recoveredId=completionFactId+'-successor';await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[recoveredId,new Date(now).toISOString(),'test-only/independent-season-completion/v1',JSON.stringify({type:'modeled_season_completion_evidence_v1',payload:recoveredEvidence})]);completion={fact_id:recoveredId,evidence:recoveredEvidence};await retainOperating(recoveredEvidence,'independent-settlement-successor');
   // The producer's successful proof arrives after the original checkpoint.
   // At the next due check, old behavior would persist revision+1 and miss it.
   const previousProjections=projections;now=restored.next_check_at_ms!+1;const due=makeDriver();due.start();await due.settled();due.stop();assert.equal(error,null);assert.equal(stopped,'MODEL_SEASON_COMPLETION_REFERENCE');assert.equal(preAttempts,2);assert.equal(projections,previousProjections);assert.equal((await journal.checkpoint.readCheckpoint())?.revision,revision);const retainedTerminal=terminal as Awaited<ReturnType<typeof journal.finalizeModelSeasonReference>>;assert.equal(retainedTerminal?.status,'MODEL_SEASON_COMPLETION_REFERENCE');assert.equal(retainedTerminal?.next_check_at_ms,null);assert.equal(retainedTerminal?.modeled_operating_reference?.modeled_sold_dry_kg,180);
   assert.equal(await journal.finalizeModelSeasonReference(revision,unexpectedTerminal),null);
   assert.equal((await journal.claimHarvest({source_event_ref:'fresh-after-completion',window:w,before_state:e2.after_state},ports)).status,'UNKNOWN');
  }
  assert.equal((await journal.readHarvestModelState({scope:{...fullScope,field_id:'foreign'},actor_id})),null);
  if(initialStanding!==200)await consentFact('TERMINAL');await assert.rejects(journal.checkpoint.persist(revision,{scope,program_fact_id,approval_ref,revision:revision+1,source_event_ref:'late',state:'WAIT',reason:'CURRENT_REFERENCE_RECHECK',checked_at_ms:now,next_check_at_ms:now+5000,candidate_ids:[],...flags}),/PRODUCT_DURABLE_CONSENT_NOT_CURRENT/);
  const counts=(await query("SELECT record_json#>>'{payload,kind}' kind,count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' GROUP BY kind")).rows;assert.equal(counts.find((x:any)=>x.kind==='HARVEST_MODEL_CLAIM').n,2);assert.equal(counts.find((x:any)=>x.kind==='HARVEST_MODEL_EFFECT').n,2);assert.equal(counts.find((x:any)=>x.kind==='HARVEST_OBSERVATION').n,2);
  // Existing ordinary product readback of the ended consent does not need a
  // live epoch and must not recast the wet-grain transfer as sale/completion.
  const {createManagerAutonomousProductTrialV1}=await import('./manager_autonomous_product_trial_v1.js');
  const runtime=createManagerAutonomousProductTrialV1(pool,{...isoFlags,resolve:()=>null,prepare:async()=>{throw Error('MUST_NOT_START');}},clock);
  const result=await runtime.read({tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,actor_id,action:'READ_FIELD_PROGRAM'} as any,{fact_id:program_fact_id,payload:{...scope,crop_code:'CORN',status:'DRAFT'}} as any);
  assert.equal(result.state,'STOPPED');if(initialStanding===200){assert.equal(result.reason,'MODEL_SEASON_COMPLETION_REFERENCE');assert.equal(result.season_completion_review?.status,'MODEL_SEASON_COMPLETION_REFERENCE');assert.equal(result.season_completion_review?.next_check_at_ms,null);assert.equal(result.season_completion_review?.actual_revenue,null);assert.equal(result.season_completion_review?.modeled_operating_reference?.modeled_sold_dry_kg,180);assert.equal(result.season_completion_review?.modeled_operating_reference?.actual_revenue,null);}assert.equal(result.harvest_results.length,2);assert.equal(result.harvest_results[0].actual_harvest_kg,null);assert.equal(result.harvest_results[0].modeled_revenue,null);assert.equal(result.harvest_model_pending,false);assert.equal(result.generic_modeled_harvest,true);assert.equal(result.eligible,false);assert.equal(result.generic_harvest_max_operations,null);assert.equal(result.generic_harvest_max_total_kg,null);assert.equal(result.generic_harvest_cost_semantics,null);await runtime.close();
  // A second consent may not start a fresh world from the same still-retained
  // standing stock. No cross-consent reset or replay even after observed mass.
  const otherApproval='harvest-reconsent',otherConsent={...consent,approval_ref:otherApproval,created_at_ms:now};
  const otherBody={consent:otherConsent,event:'CONSENT',reason:null};
  await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([fullScope,otherApproval,'CONSENT']),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...fullScope,approval_ref:otherApproval,event:'CONSENT',body:otherBody,body_sha256:digest(otherBody)}})]);
  const otherEpoch=createProductHostEpochV1({pool,scope:fullScope,actor_id,approval_ref:otherApproval,valid_until_ms:until,lease_duration_ms:60000,clock,...isoFlags});assert(await otherEpoch.claim());
  const again=createIsolatedAutonomousProductJournalV1({pool,scope:fullScope,actor_id,approval_ref:otherApproval,valid_until_ms:until,max_model_water_m3:0,max_model_operations:0,harvest_observation_limit:2,harvest_crop_code:'CORN',interval_ms:5000,scenario_not_before_ms:now,require_product_consent_journal:true,host_epoch:otherEpoch,grantCurrent:()=>grant,clock,...policy,...isoFlags});
  assert.equal((await again.claimHarvest({source_event_ref:trigger,window:w,before_state:state},ports)).reason,'HARVEST_MODEL_PRIOR_CONSENT_RECONCILIATION_REQUIRED');
 }finally{await db.close();}
});

test('generic normal host adapter reads actual prior same-plan sowing journal and current raw DB roles; produces only current engineering capacity',{skip:!process.env.GEOX_TEST_SOWING_PGLITE_MODULE||!process.env.GEOX_MANITOBA_RESEARCH_ORIGINALS,timeout:60000},async()=>{
 const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE,path=process.env.GEOX_MANITOBA_RESEARCH_ORIGINALS;if(!pg||!path)throw Error('D38 isolated retained source test requires actual originals and PGlite');
 const {PGlite}=await import(pg),db=new PGlite();try{
  const {prepareManagerLocalGenericHarvestProviderV1}=await import('../../../../scripts/product/e2e01/manager-local-modeled-harvest-reference.mjs');
  const f=await fixture(),sr=f.sowReceipt,sp=f.sowPlan;
  await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text); CREATE TABLE public.device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);");
  const query=async(sql:string,args:any[])=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
  await query('INSERT INTO public.field_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);
  for(const b of f.input.bindings)await query('INSERT INTO public.device_binding_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,b.device_id,b.field_id,b.bound_at_ms]);
  for(const row of f.input.rows)await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[row.fact_id,(row.record_json as any).occurred_at,row.source,JSON.stringify(row.record_json)]);
  let now=sr.prepared.prepared_at_ms,live=true;
  const scope7={...scope,program_fact_id},journal=createIsolatedAutonomousProductJournalV1({pool:{connect:async()=>({query,release(){}})} as any,scope:scope7,actor_id:'manager',approval_ref:sr.prepared.approval_ref,valid_until_ms:10000,max_model_water_m3:0,max_model_operations:0,work_limits:[{candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:100,currency:'EUR',max_cost:10}],grantCurrent:()=>live,clock:()=>now,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true});
  await journal.checkpoint.persist(0,{scope,approval_ref:sr.prepared.approval_ref,revision:1,source_event_ref:sr.prepared.source_event_ref,program_fact_id,state:'WAIT',reason:'TEST_ONLY_WAIT',checked_at_ms:now,next_check_at_ms:now+1000,candidate_ids:[],plan_review:sp,...flags});
  assert.equal((await journal.claimWork(sr.prepared)).status,'CLAIMED');now=sr.simulated_observed_at_ms;await journal.finishWork(sr);now=1000;
  // Dedicated role handshake is an explicit unit seam; actual retained facts,
  // SQL lookups, source journal and binding queries below use PGlite.
  const pool=(writer:boolean)=>({connect:async()=>({query,release(){}}),async query(sql:string,args:any[]=[]){if(sql.startsWith('SELECT current_database() db')){const principal=writer?'geox_runtime_v1':'geox_i1_isolated_reader_v1';return {rows:[{db:'geox_pv02_i1_test',sr:principal,cr:principal,rolsuper:false,ddl:false,writing:writer}]};}return query(sql,args);}});
  const initialWorld={...flags,scope,program_fact_id,world_ref:'independent-world',source_semantics:'INDEPENDENT_TEST_ONLY_STANDING_STOCK_AND_DEVICE_FACTS',standing_wet_kg:900,moisture_pct:24.8,throughput_kg_per_hour:360000};
  const world=signed({...flags,formal_eligible:false,scope,program_fact_id,world_ref:initialWorld.world_ref,world_initial_source_sha256:digest(initialWorld),device_id:devices.equipment,transport_id:devices.transport,wet_receiving_id:devices.reception,dryer_id:devices.drying,dry_storage_id:devices.storage,semantics:'INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST',revision:0,observed_at_ms:1000,valid_until_ms:7200000,recoverable_standing_wet_kg:initialWorld.standing_wet_kg,simulated_grain_moisture_pct:initialWorld.moisture_pct,simulated_moisture_uncertainty_pct:.2,combine_throughput_kg_per_hour:initialWorld.throughput_kg_per_hour,combine_ready:true,transport_free_kg:700,transport_loaded_kg:0,wet_receiving_unreserved_kg:650,dryer_unreserved_kg:500,dry_storage_unreserved_kg:600,downstream_reserved_kg:0} as const);
  const consent={scope:scope7,actor_id:'manager',owner_ref:'owner',approval_ref:'separate-consent',generic_harvest_approval_ref:'work',generic_harvest_observation_approval_ref:'observe',generic_harvest_world_ref:world.world_ref,generic_harvest_max_total_kg:200,generic_harvest_max_operations:1,generic_harvest_cost_semantics:'UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY' as const,max_model_operations:0,max_model_water_m3:0,harvest_observation_limit:1,harvest_crop_code:'CORN',created_at_ms:500,valid_until_ms:300000,interval_ms:5000,...flags};
  const observation={...flags,formal_eligible:false,scope:scope7,actor_id:'manager',status:'ACTIVE',purpose:'GENERIC_MODELED_HARVEST_OBSERVATION_TEST_ONLY',approval_ref:'observe',world_ref:world.world_ref,device_id:world.device_id,source:'sim',max_age_ms:10000,approved_at_ms:500,valid_until_ms:7200000};
  let sourceCurrent=true,identity={...f.input.current_identity};
  const readRetainedOriginals=async()=>({source:readFileSync(path+'/manitoba-harvest.html'),copyright:readFileSync(path+'/manitoba-copyright.html'),rights:readFileSync(path+'/OpenMB-Information-Data-Use-Licence.pdf')});
  await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['world-initial-source','test-only/independent-harvest-source/v1',JSON.stringify({payload:initialWorld})]);
  await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['world-initial','test-only/independent-harvest-state/v1',JSON.stringify({payload:world})]);
  await db.exec(readFileSync(new URL('../../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
  await db.exec('CREATE TABLE IF NOT EXISTS device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id))');
  const readCurrentRun=async(tx:any,_:any,claimSha:string)=>{const rs=(await tx.query("SELECT record_json FROM public.facts WHERE source='test-only/independent-harvest-run/v1' AND record_json#>>'{payload,claim_sha256}'=$1 LIMIT 2",[claimSha])).rows;return rs.length===1?rs[0].record_json.payload:null;};
  const cfg={readerPool:pool(false),writerPool:pool(true),consent,current:()=>live,clock:()=>now,readCurrentIdentity:async()=>identity,readCurrentEvidence:async()=>f.input,readRetainedOriginals,readWorldState:async(tx:any)=>{const rs=(await tx.query("SELECT record_json FROM public.facts WHERE fact_id='world-initial'",[])).rows;const v=rs[0]?.record_json?.payload,orig=(await tx.query("SELECT record_json FROM public.facts WHERE fact_id='world-initial-source'",[])).rows[0]?.record_json?.payload;return v&&orig&&digest(orig)===v.world_initial_source_sha256?v:null;},readObservationPermit:()=>observation,async runDevice(claim:any){
   // Independently timed device cycle, no quantity parameter or grain result.
   const start=performance.now();await new Promise(resolve=>setTimeout(resolve,120));const elapsed=Math.floor(performance.now()-start);now=claim.started_at_ms+elapsed;
   const run=signed({...flags,formal_eligible:false,scope,program_fact_id,claim_sha256:claim.content_sha256,device_id:claim.device_id,device_run_ref:'run-'+claim.claim_ref,started_at_ms:claim.started_at_ms,completed_at_ms:now,logical_completed_at:day+'T14:00:00.000Z'} as const);
   await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',[run.device_run_ref,'test-only/independent-harvest-run/v1',JSON.stringify({payload:run})]);return run;
  },readCurrentRun,assertSourceCurrent:async()=>sourceCurrent};
  const adapter=await prepareManagerLocalGenericHarvestProviderV1(cfg);
  try{
   const result=await adapter.refresh();assert(result);assert.equal(result.q.quantity,200);assert.equal(result.q.quantity_unit,'KG_HARVEST_CAPACITY');assert.equal(result.window.modeled_harvest_mass_kg,null);
   const qualified=await adapter.harvestModel.readCurrentQualifications(scope,program_fact_id);assert.equal(qualified.length,1);
   const resources=await adapter.planning.readSimulatedResources({scope,program_fact_id,candidate_ids:['TEST_ONLY_HARVEST_WORK']});assert.equal(resources.rows[0].available_quantity,200);assert.equal(resources.actual_quantity,null);
   const cp={scope,program_fact_id,approval_ref:consent.approval_ref,source_event_ref:result.source_event_ref,plan_review:{lines:[{candidate_id:'TEST_ONLY_HARVEST_WORK',engineering_qualification:result.q}]}};
   assert(await adapter.harvestModel.readCurrentSelection(cp));assert(await adapter.harvestModel.current.windowCurrent(pool(false),result.window));assert(await adapter.harvestModel.current.stateCurrent(pool(false),world));
   assert.equal(await adapter.harvestModel.readCurrentSelection({...cp,source_event_ref:'foreign'}),null);
   identity={...identity,region:'NL' as any};assert.equal(await adapter.refresh(),null);identity=f.input.current_identity;assert(await adapter.refresh());
   sourceCurrent=false;assert.equal(await adapter.refresh(),null);sourceCurrent=true;assert(await adapter.refresh());
   // Actual D38 typed journal claim + exact independent run + committed
   // effect readback + the production telemetry ingress + original harvest journal.
   const a=await adapter.refresh();assert(a); const {createProductHostEpochV1}=await import('./manager_autonomous_product_host_epoch_v1.js');
   const {projectManagerAutonomousSeasonPlanV1}=await import('../domain/program/manager_autonomous_season_plan_v1.js');
   const isoFlags={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true} as const;
   const cb={consent,event:'CONSENT',reason:null};await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([scope7,consent.approval_ref,'CONSENT']),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...scope7,approval_ref:consent.approval_ref,event:'CONSENT',body:cb,body_sha256:digest(cb)}})]);
   const p=pool(true) as any,epoch=createProductHostEpochV1({pool:p,scope:scope7,actor_id:consent.actor_id,approval_ref:consent.approval_ref,valid_until_ms:consent.valid_until_ms,lease_duration_ms:60000,clock:()=>now,...isoFlags});assert(await epoch.claim());
   const h=createIsolatedAutonomousProductJournalV1({pool:p,scope:scope7,actor_id:consent.actor_id,approval_ref:consent.approval_ref,valid_until_ms:consent.valid_until_ms,max_model_water_m3:0,max_model_operations:0,harvest_observation_limit:1,harvest_crop_code:'CORN',generic_harvest_approval_ref:consent.generic_harvest_approval_ref,generic_harvest_observation_approval_ref:consent.generic_harvest_observation_approval_ref,generic_harvest_world_ref:consent.generic_harvest_world_ref,generic_harvest_max_operations:1,generic_harvest_max_total_kg:200,generic_harvest_cost_semantics:consent.generic_harvest_cost_semantics,scenario_not_before_ms:consent.created_at_ms,interval_ms:5000,require_product_consent_journal:true,host_epoch:epoch,grantCurrent:()=>live,clock:()=>now,...isoFlags});
   const plan=projectManagerAutonomousSeasonPlanV1({scope,program_fact_id,crop_code:'CORN',planned_area_ha:1,season_start:'2030-04-01',season_end:day,preview:{status:'CURRENT_REFERENCE_PREVIEW',decision_time:new Date(900).toISOString(),input_sha256:'a'.repeat(64),test_only:true,action_authority:false,production_eligible:false,persisted:false,candidates:[]},resources:await adapter.planning.readSimulatedResources({scope,program_fact_id,candidate_ids:['TEST_ONLY_HARVEST_WORK']}),engineering_qualifications:await adapter.harvestModel.readCurrentQualifications(scope,program_fact_id),now_ms:now});
   const checkpoint={scope,program_fact_id,approval_ref:consent.approval_ref,revision:1,source_event_ref:a.source_event_ref,state:'WAIT' as const,reason:'CURRENT_REFERENCE_RECHECK',checked_at_ms:now,next_check_at_ms:now+5000,candidate_ids:[],plan_review:plan,...flags};
   assert.equal(plan.lines.find(x=>x.candidate_id==='TEST_ONLY_HARVEST_WORK')?.status,'CONDITIONAL_SCHEDULE_REFERENCE');await h.checkpoint.persist(0,checkpoint);
   const selection=await adapter.harvestModel.readCurrentSelection(checkpoint);assert(selection);const claim=await h.claimHarvest(selection,adapter.harvestModel.current);if(claim.status!=='CLAIMED')throw Error(JSON.stringify(claim));
   const run=await adapter.harvestModel.runClaim(claim.claim);assert(run);const effectResult=await h.commitHarvestEffect(claim.claim.claim_ref,run,adapter.harvestModel.current);if(effectResult.status!=='EFFECT_RECORDED')throw Error(JSON.stringify(effectResult));
   const e=effectResult.effect,expected=Math.floor(Math.min(claim.claim.max_transfer_kg,world.combine_throughput_kg_per_hour*(run.completed_at_ms-run.started_at_ms)/3600000));assert.equal(e.simulated_grain_mass_kg,expected);assert(expected>0);assert.equal(e.after_state.recoverable_standing_wet_kg,900-expected);
   const durable=await h.readHarvestModelState({scope:scope7,actor_id:consent.actor_id});assert.equal(durable?.effect?.content_sha256,e.content_sha256);
   const rawPorts={grantCurrent:()=>live,readCommittedEffect:()=>durable?.effect??null,assertAfterStateCurrent:(state:SimulatedHarvestDeviceStateV1)=>digest(state)===digest(durable?.after_state)};
   const projected=raw(e,rawPorts);if(projected.status!=='SIMULATED_HARVEST_RAW_READY')throw Error(projected.reason);
   assert.equal(await adapter.harvestModel.emitCommittedRaw({...projected,effect_sha256:'1'.repeat(64)}),null);
   const emitted=await adapter.harvestModel.emitCommittedRaw(projected);assert(emitted);now++;
   const original=await consume({scope,program_fact_id,crop_code:'CORN',approval_ref:consent.approval_ref,claim:claim.claim,effect:e},{...rawPorts,observationGrantCurrent:adapter.harvestModel.observationCurrent,claimCurrent:c=>digest(c)===digest(claim.claim),observation:{...adapter.harvestModel.observation,clock:()=>now},recordHarvest:(receipt,current)=>h.recordHarvest(receipt,{claim_ref:claim.claim.claim_ref,binding:adapter.harvestModel.observation.bindings[0],current,observationCurrent:adapter.harvestModel.observationCurrent})});
   assert.equal(original.status,'SIMULATED_HARVEST_OBSERVATION_RECORDED');const retained=await h.readPort.read({scope:scope7,actor_id:consent.actor_id});assert.equal(retained?.harvest_observations?.[0].simulated_grain_mass_kg,expected);assert.equal(retained?.harvest_observations?.length,1);assert.equal(retained?.harvest_observations?.[0].actual_revenue,null);
   console.log('D38_GENERIC_HARVEST_ADAPTER_PROOF',JSON.stringify({test_only:true,production_hold:true,source_region:'CA-MB',prior_same_plan_sowing_receipt:sr.receipt_id,engineering_capacity_kg:a.q.quantity,elapsed_device_ms:run.completed_at_ms-run.started_at_ms,throughput_kg_per_hour:world.combine_throughput_kg_per_hour,modeled_wet_grain_kg:expected,before_standing_wet_kg:world.recoverable_standing_wet_kg,after_standing_wet_kg:e.after_state.recoverable_standing_wet_kg,original_harvest_observations:retained?.harvest_observations?.length,actual_harvest_kg:null,actual_revenue:null}));
   await query("DELETE FROM public.facts WHERE fact_id='world-initial-source'",[]);assert.equal(await adapter.refresh(),null);
   await query("DELETE FROM public.facts WHERE record_json#>>'{payload,kind}'='WORK_RECEIPT'",[]);assert.equal(await adapter.refresh(),null);
   live=false;assert.equal(await adapter.harvestModel.observationCurrent(),false);
  }finally{adapter.close();}
 }finally{await db.close();}
});

test('ordinary current harvest-only grant readback is exact; denied/missing provider and historical owner changes never advertise execution',{skip:!process.env.GEOX_TEST_SOWING_PGLITE_MODULE,timeout:30000},async()=>{
 const {PGlite}=await import(process.env.GEOX_TEST_SOWING_PGLITE_MODULE!),db=new PGlite();const {createManagerAutonomousProductTrialV1}=await import('./manager_autonomous_product_trial_v1.js');
 let trial:any;
 try{
  await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,status text,start_date date,end_date date);");
  const query=async(sql:string,args?:any[])=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
  const pool={connect:async()=>({query,release(){}})} as any,now=Date.now(),clock=()=>now,actor_id='readback-manager',full={...scope,program_fact_id};
  await query('INSERT INTO public.field_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);
  await query("INSERT INTO public.field_season_index_v1 VALUES($1,$2,$3,'ACTIVE','2026-01-01','2028-01-01')",[scope.tenant_id,scope.field_id,scope.season_id]);
  const payload={...scope,status:'DRAFT',crop_code:'CORN',created_ts:now,updated_ts:now,goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'}};
  const p={fact_id:program_fact_id,source:'manager/field-program/v1',occurred_at:new Date(now).toISOString(),payload} as any;
  await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[p.fact_id,p.occurred_at,p.source,JSON.stringify({type:'field_program_v1',payload})]);
  const common={scope:full,actor_id,owner_ref:'current-owner',valid_until_ms:now+120000,max_runtime_ms:120000,interval_ms:5000,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false} as const;
  const harvest={...common,generic_harvest_approval_ref:'independent-harvest',generic_harvest_observation_approval_ref:'independent-observation',generic_harvest_world_ref:'independent-world',generic_harvest_max_operations:3,generic_harvest_max_total_kg:240,generic_harvest_cost_semantics:'UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY',harvest_observation_limit:3,harvest_crop_code:'CORN',max_model_operations:0,max_model_water_m3:0} as const;
  const irrigation={...common,generic_model_approval_ref:'independent-irrigation',generic_model_allowed_kinds:['IRRIGATION'] as const,generic_model_currency:'EUR',generic_model_max_cost:30,max_model_operations:2,max_model_water_m3:100} as const;
  const reference={...common,reference_only:true,continuous_reference:true,max_model_operations:0,max_model_water_m3:0} as const;
  let owner:any=null,prepareCalls=0;
  trial=createManagerAutonomousProductTrialV1(pool,{mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,resolve:(s,actor)=>actor===actor_id&&digest(s)===digest(full)?owner:null,prepare:async()=>{prepareCalls++;throw Error('INDEPENDENT_PROVIDER_NOT_ADMITTED');}},clock);
  const manager={...scope,actor_id,action:'READ_FIELD_PROGRAM'} as any;
  const read=()=>trial.read(manager,p);
  let a=await read();assert.equal(a.state,'NOT_ADMITTED');assert.equal(a.eligible,false);assert.equal(a.generic_modeled_harvest,false);assert.equal(a.generic_harvest_max_total_kg,null);
  owner=irrigation;a=await read();assert.equal(a.generic_modeled_irrigation,true);assert.equal(a.generic_modeled_harvest,false);assert.equal(a.generic_harvest_max_operations,null);assert.equal(a.max_model_water_m3,100);
  owner=reference;a=await read();assert.equal(a.reference_only,true);assert.equal(a.generic_modeled_harvest,false);assert.equal(a.generic_harvest_cost_semantics,null);
  owner={...harvest,generic_harvest_approval_ref:harvest.owner_ref};a=await read();assert.equal(a.state,'NOT_ADMITTED');assert.equal(a.generic_harvest_max_total_kg,null);
  owner=harvest;a=await read();assert.equal(a.state,'NOT_STARTED');assert.equal(a.eligible,true);assert.equal(a.generic_modeled_harvest,true);assert.equal(a.generic_modeled_irrigation,false);assert.equal(a.reference_only,false);assert.equal(a.max_model_water_m3,0);assert.equal(a.max_model_operations,0);assert.equal(a.generic_harvest_max_operations,3);assert.equal(a.generic_harvest_max_total_kg,240);assert.equal(a.generic_harvest_cost_semantics,'UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY');assert.equal(a.harvest_observation_limit,3);
  const outsider=await trial.read({...manager,actor_id:'other-manager'},p);assert.equal(outsider.eligible,false);assert.equal(outsider.generic_harvest_max_operations,null);
  // The same current Plan may have a separately completed earlier capability.
  // Its old checkpoint/history cannot be shown as current harvest work.
  const earlier={scope:full,actor_id,approval_ref:'prior-reference-consent',owner_ref:'prior-owner',created_at_ms:now-5000,valid_until_ms:now+5000,interval_ms:1000,max_model_water_m3:0,max_model_operations:0,reference_only:true as const,...flags};
  const consentEvent=async(consent:any,event:'CONSENT'|'TERMINAL')=>{const body={consent,event,reason:event==='TERMINAL'?'USER_STOP':null};await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([full,consent.approval_ref,event]),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...full,approval_ref:consent.approval_ref,event,body,body_sha256:digest(body)}})]);};
  await consentEvent(earlier,'CONSENT');
  const pastReference=createIsolatedAutonomousProductJournalV1({pool,scope:full,actor_id,approval_ref:earlier.approval_ref,valid_until_ms:earlier.valid_until_ms,max_model_water_m3:0,max_model_operations:0,reference_only:true,require_product_consent_journal:true,grantCurrent:()=>true,clock,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true});
  await pastReference.checkpoint.persist(0,{scope,program_fact_id,approval_ref:earlier.approval_ref,revision:1,source_event_ref:'prior-reference-event',state:'WAIT',reason:'CURRENT_REFERENCE_RECHECK',candidate_ids:[],checked_at_ms:now,next_check_at_ms:now+1000,...flags});
  await consentEvent(earlier,'TERMINAL');
  a=await read();assert.equal(a.state,'NOT_STARTED');assert.equal(a.eligible,true);assert.equal(a.generic_modeled_harvest,true);assert.equal(a.reference_only,false);assert.equal(a.checkpoint,null);assert.deepEqual(a.work_results,[]);assert.deepEqual(a.harvest_results,[]);
  assert.equal(a.previous_trial.consent_ref,earlier.approval_ref);assert.equal(a.previous_trial.reference_only,true);assert.equal(a.previous_trial.checkpoint.recorded_revision,1);assert.equal(a.previous_trial.action_authority,false);
  const foreign=await trial.read({...manager,actor_id:'other-manager'},p);assert.equal(foreign.previous_trial,undefined);assert.equal(foreign.eligible,false);
  await trial.start({...manager,action:'WRITE_FIELD_PROGRAM'},p,()=>{});assert.equal(prepareCalls,1);
  a=await read();assert.equal(a.state,'HOLD');assert.equal(a.reason,'TRIAL_SERVICE_NOT_READY');assert.equal(a.eligible,false);assert.equal(a.generic_harvest_max_total_kg,240);assert.equal(a.harvest_results.length,0);
  owner={...harvest,generic_harvest_max_total_kg:500};a=await read();assert.equal(a.eligible,false);assert.equal(a.generic_harvest_max_total_kg,null);assert.equal(a.generic_modeled_harvest,true);
  owner=irrigation;a=await read();assert.equal(a.eligible,false);assert.equal(a.generic_modeled_harvest,true);assert.equal(a.generic_modeled_irrigation,false);assert.equal(a.generic_harvest_max_total_kg,null);
  owner=reference;a=await read();assert.equal(a.eligible,false);assert.equal(a.reference_only,false);assert.equal(a.generic_harvest_max_operations,null);
  owner=null;a=await read();assert.equal(a.eligible,false);assert.equal(a.generic_harvest_cost_semantics,null);
  assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,approval_ref}'<>$1",[earlier.approval_ref])).rows[0].n,0);
  // An ended OLD capability with an unresolved model claim is different:
  // the new independent harvest grant must stay unavailable and existing
  // original START must not create a second consent.
  await trial.close();
  const unresolved={scope:full,actor_id,approval_ref:'prior-unknown-irrigation-consent',owner_ref:'prior-owner',created_at_ms:now-5000,valid_until_ms:now+5000,interval_ms:1000,max_model_water_m3:100,max_model_operations:1,...flags};
  await consentEvent(unresolved,'CONSENT');
  const unknown=createIsolatedAutonomousProductJournalV1({pool,scope:full,actor_id,approval_ref:unresolved.approval_ref,valid_until_ms:unresolved.valid_until_ms,max_model_water_m3:100,max_model_operations:1,require_product_consent_journal:true,grantCurrent:()=>true,clock,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true});
  await unknown.checkpoint.persist(0,{scope,program_fact_id,approval_ref:unresolved.approval_ref,revision:1,source_event_ref:'prior-unknown-event',state:'WAIT',reason:'CURRENT_REFERENCE_RECHECK',candidate_ids:[],checked_at_ms:now,next_check_at_ms:now+1000,...flags});
  assert.equal((await unknown.claim('unknown-prior-water')).status,'CLAIMED');await consentEvent(unresolved,'TERMINAL');
  owner=harvest;
  trial=createManagerAutonomousProductTrialV1(pool,{mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,resolve:(s,actor)=>actor===actor_id&&digest(s)===digest(full)?owner:null,prepare:async()=>{throw Error('MUST_NOT_START');}},clock);
  a=await read();assert.equal(a.eligible,false);assert.equal(a.generic_harvest_max_total_kg,null);assert.equal(a.previous_trial,undefined);
  await assert.rejects(trial.start({...manager,action:'WRITE_FIELD_PROGRAM'},p,()=>{}),/TRIAL_PREVIOUS_RECEIPT_UNRESOLVED/);
 }finally{await trial?.close();await db.close();}
});

test('separately authorized irrigation and harvest share one original Plan/journal without resetting either budget or crossing an unknown effect',{skip:!process.env.GEOX_TEST_SOWING_PGLITE_MODULE||!process.env.GEOX_MANITOBA_RESEARCH_ORIGINALS,timeout:60000},async()=>{
 const {PGlite}=await import(process.env.GEOX_TEST_SOWING_PGLITE_MODULE!),db=new PGlite();
 const {createProductHostEpochV1}=await import('./manager_autonomous_product_host_epoch_v1.js');
 const {projectManagerAutonomousSeasonPlanV1}=await import('../domain/program/manager_autonomous_season_plan_v1.js');
 const {runAutonomousVirtualIrrigationV1,selectBoundedVirtualIrrigationV1}=await import('./manager_autonomous_virtual_irrigation_v1.js');
 const {semanticHashV1:hash}=await import('../domain/twin_runtime/canonical_identity_v1.js');
 const {sha256}=await import('../domain/field/soil_csv_p2_v1.js');
 const {genericCapabilityPartitionFactIdV1}=await import('../domain/program/manager_autonomous_native_checkpoint_store_v1.js');
 try{
  await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);CREATE TABLE public.device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);");
  const query=async(sql:string,args?:any[])=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};},pool={connect:async()=>({query,release(){}})} as any;
  const fullScope={...scope,program_fact_id},target={...fullScope,zone_id:'zone'},approval_ref='combined-trial',actor_id='manager',until=3600000,interval_ms=5000;
  let now=1000,grant=true,observationAllowed=true;const clock=()=>now;
  const ir={generic_model_approval_ref:'independent-irrigation',generic_model_allowed_kinds:['IRRIGATION'] as const,generic_model_max_cost:1,generic_model_currency:'EUR' as const},hv={generic_harvest_approval_ref:'independent-harvest',generic_harvest_observation_approval_ref:'independent-observation',generic_harvest_world_ref:'world-harvest',generic_harvest_max_operations:2,generic_harvest_max_total_kg:120,generic_harvest_cost_semantics:'UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY' as const},combo={generic_model_combination_approval_ref:'independent-combination',generic_model_combination_resource_policy:'SERIAL_EXACT_CURRENT_RESOURCE_PARTITION_TEST_ONLY' as const};
  const policy={...ir,...hv,...combo},isoFlags={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true} as const;
  const consent={scope:fullScope,actor_id,approval_ref,owner_ref:'owner',created_at_ms:0,valid_until_ms:until,interval_ms,max_model_water_m3:.5,max_model_operations:2,harvest_observation_limit:2,harvest_crop_code:'CORN',...policy,...flags};
  const put=async(event:'CONSENT'|'TERMINAL')=>{const body={consent,event,reason:event==='TERMINAL'?'AUTHORITY_REVOKED':null};await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([fullScope,approval_ref,event]),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...fullScope,approval_ref,event,body,body_sha256:digest(body)}})]);};
  await query('INSERT INTO public.field_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);
  for(const device of ['pump','soil-probe',...Object.values(devices),'seeder'])await query('INSERT INTO public.device_binding_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,device,scope.field_id,100]);
  await put('CONSENT');const epoch=createProductHostEpochV1({pool,scope:fullScope,actor_id,approval_ref,valid_until_ms:until,lease_duration_ms:60000,clock,...isoFlags});assert(await epoch.claim());
  const config={pool,scope:fullScope,actor_id,approval_ref,valid_until_ms:until,max_model_water_m3:.5,max_model_operations:2,harvest_observation_limit:2,harvest_crop_code:'CORN',interval_ms,scenario_not_before_ms:0,require_product_consent_journal:true as const,host_epoch:epoch,grantCurrent:()=>grant,clock,...policy,...isoFlags};
  assert.throws(()=>createIsolatedAutonomousProductJournalV1({...config,generic_model_combination_approval_ref:undefined}),/COMBINATION_ADMISSION_REQUIRED/);
  const journal=createIsolatedAutonomousProductJournalV1(config);
  const modelFlags={...flags,formal_eligible:false} as const;
  const rawSource=async(device:string,metric:string,unit:string,value:unknown,t:number,src='device_simulator_v1')=>{const telemetry_id=sha256([scope.tenant_id,device,metric,t].join('|')),fact_id='raw_'+telemetry_id,j={type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(t).toISOString(),entity:{tenant_id:scope.tenant_id,device_id:device},payload:{telemetry_id,metric,unit,value,source:src,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',ts_ms:t}};
   await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[fact_id,j.occurred_at,src,JSON.stringify(j)]);return fact_id;};
  const harvestDevices=[devices.equipment,devices.transport,devices.reception,devices.drying,devices.storage],waterFootprint={resource_ref:'water-stock',facility_ref:'water-facility',device_binding_ref:'water-binding',device_id:'pump',valve_id:'valve',device_bound_at_ms:100};
  const harvestFootprint={resource_ref:'wet-grain-stock-route',world_ref:hv.generic_harvest_world_ref,device_bindings:harvestDevices.map(device_id=>({device_id,bound_at_ms:100}))};
  const partition=async(cp:any,sourceObserved:number,lastWater:string|null=null,lastHarvest:string|null=null,overlap=false)=>{
   const body={scope:fullScope,actor_id,consent_ref:approval_ref,combination_approval_ref:combo.generic_model_combination_approval_ref,checkpoint_revision:cp.revision,source_event_ref:cp.source_event_ref,source_observed_at_ms:sourceObserved,plan_semantic_sha256:cp.plan_review.semantic_sha256,source_science_sha256:cp.plan_review.source_science_sha256,resource_source_ref:cp.plan_review.resource_source_ref,observed_at_ms:now,valid_until_ms:now+60000,last_irrigation_receipt_id:lastWater,last_harvest_receipt_id:lastHarvest,irrigation:waterFootprint,harvest:overlap?{...harvestFootprint,resource_ref:waterFootprint.resource_ref}:harvestFootprint,semantics:'INDEPENDENT_CURRENT_CAPABILITY_RESOURCE_PARTITION_TEST_ONLY',...flags} as const;
   const proof={...body,content_sha256:digest(body)},fact_id=genericCapabilityPartitionFactIdV1(proof);
   await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT DO NOTHING',[fact_id,new Date(now).toISOString(),'test-only/independent-capability-resource-partition/v1',JSON.stringify({type:'simulated_capability_resource_partition_v1',payload:proof})]);return {fact_id,content_sha256:proof.content_sha256};
  };
  let rev=0,previous:any=null;
  const context={scope,program_fact_id,crop_code:'CORN',planned_area_ha:1,season_start:'2030-04-01',season_end:day};
  const preview=(water:boolean)=>({status:'CURRENT_REFERENCE_PREVIEW',decision_time:new Date(now).toISOString(),input_sha256:digest(['current-model-science',now,water]),test_only:true,production_eligible:false,persisted:false,action_authority:false,candidates:water?[{candidate_id:'IRRIGATION_REVIEW',measure:{kind:'IRRIGATION',area_ha:1,gross_depth_mm:null,condition:'INDEPENDENT_TEST_ONLY_WATER_REFERENCE'},action_authority:false}]:[]});
  const rawWater=await rawSource('soil-probe','soil_moisture','%VWC',20,now);
  const waterResources={scope,program_fact_id,source_ref:'water-resource-current',observed_at_ms:now,valid_until_ms:now+60000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:'IRRIGATION_REVIEW',resource_ref:waterFootprint.resource_ref,available_quantity:1,quantity_unit:'M3_GROSS',duration_ms:10000,windows:[{start_ms:now,end_ms:now+60000}]}]} as any;
  const initialPlan=projectManagerAutonomousSeasonPlanV1({...context,preview:preview(true),resources:waterResources,now_ms:now},previous);previous=initialPlan;assert.equal(initialPlan.resource_status,'SIMULATED_RESOURCE_REFERENCE_CURRENT');assert.equal(initialPlan.lines.length,1);
  const waterCp={scope,program_fact_id,approval_ref,revision:++rev,source_event_ref:rawWater,state:'REVIEW_REQUIRED' as const,reason:'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED',candidate_ids:['IRRIGATION_REVIEW'],checked_at_ms:now,next_check_at_ms:now+5000,plan_review:initialPlan,...flags};
  await journal.checkpoint.persist(rev-1,waterCp);
  const cycle={logical_time:new Date(0).toISOString(),source_event_ref:rawWater,source_ref:'independent-native-pair',state_record_ref:'state-i1',state_record_hash:'sha256:'+'a'.repeat(64),forecast_record_ref:'forecast-i1',forecast_record_hash:'b'.repeat(64),previous_effect_receipt_id:null};
  const irrigation={bound:{program_fact_id,candidate_id:'IRRIGATION_REVIEW',action_authority:false as const,test_only:true as const,gross_upper_bound_mm:10,plan_daily_limit_mm:8,facility_ref:waterFootprint.facility_ref,source_event_ref:rawWater,source_science_sha256:initialPlan.source_science_sha256!,resource_source_ref:initialPlan.resource_source_ref!,generic_model_approval_ref:ir.generic_model_approval_ref,cycle_proof:cycle,single_facility_refill_bound:{semantics:'SINGLE_FACILITY_MODEL_GROSS_REFILL_UPPER_BOUND_NOT_PRESCRIPTION' as const,scope:target,program_fact_id,support_ref:'independent-efficiency',support_sha256:'d'.repeat(64),approval_ref:'efficiency-owner',facility_ref:waterFootprint.facility_ref,device_binding_ref:waterFootprint.device_binding_ref,device_binding_sha256:'e'.repeat(64),efficiency:.8,window_start:new Date(now+86400000).toISOString(),review_before:new Date(now+172800000).toISOString(),valid_until:new Date(now+600000).toISOString(),net_upper_bound_mm:8,gross_upper_bound_mm:10,gross_upper_bound_m3:100,area_ha:1,...flags}},grant:{scope,approval_ref,grant_ref:'water-work',valid_until_ms:now+600000,evidence_class:'TEST_ONLY' as const,source_lane:'SIMULATED_DEV_ONLY' as const,physical_execution:false as const,production_hold:true as const,allowed_gross_depth_mm:.05,area_m2:10000,flow_lpm:1000,efficiency:.8,available_water_m3:1,water_price_currency:'EUR' as const,water_price_per_m3:2,resource_ref:waterFootprint.resource_ref,price_ref:'price',binding_ref:waterFootprint.device_binding_ref,device_id:waterFootprint.device_id,valve_id:waterFootprint.valve_id}};
  const waterPorts={clock,grantCurrent:async()=>grant,claim:journal.claim,finish:journal.finish};
  assert.equal((await runAutonomousVirtualIrrigationV1(waterCp,irrigation.bound,irrigation.grant,waterPorts)).status,'HOLD');
  const collision=await partition(waterCp,now,null,null,true);
  assert.equal((await runAutonomousVirtualIrrigationV1(waterCp,{...irrigation.bound,combination_evidence:collision},irrigation.grant,waterPorts)).status,'HOLD');
  const part1=await partition(waterCp,now),selected=selectBoundedVirtualIrrigationV1(waterCp,{...irrigation,bound:{...irrigation.bound,combination_evidence:part1}},[],.5,now,{approval_ref:ir.generic_model_approval_ref,max_cost:1,currency:'EUR'});assert(selected);
  const a=await runAutonomousVirtualIrrigationV1(waterCp,selected.bound,selected.grant,waterPorts);if(a.status!=='SIMULATED')throw Error(JSON.stringify(a));assert.equal(a.receipt.cost.modeled_water_m3,.5);assert.equal(a.receipt.cost.modeled_total,1);
  assert.equal((await journal.readPort.read({scope:fullScope,actor_id}))?.model_pending,true);
  assert.equal((await journal.readPort.read({scope:fullScope,actor_id}))?.harvest_observations?.length,0);
  // The completed water calculation is not the independent next soil observation.
  // A later, otherwise qualified harvest source cannot pass while that effect is unknown.
  const setHarvest=async(offset:number)=>{
   const f=await fixture(24.8,.2,{harvestWallOffset:offset}),w=project(f.input,f.ports);if(w.status!=='TEST_ONLY_CONDITIONAL_HARVEST_WINDOW')throw Error(w.reason);
   for(const r of f.input.rows)await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT DO NOTHING',[r.fact_id,(r.record_json as any).occurred_at,r.source,JSON.stringify(r.record_json)]);
   now=w.wall_as_of_ms;const ref=f.input.history.admissions.at(-1)!.source_event_ref,refTime=f.input.history.admissions.at(-1)!.wall_observed_at_ms;
   const state:SimulatedHarvestDeviceStateV1=signed({...modelFlags,scope,program_fact_id,world_ref:hv.generic_harvest_world_ref,world_initial_source_sha256:'c'.repeat(64),device_id:devices.equipment,transport_id:devices.transport,wet_receiving_id:devices.reception,dryer_id:devices.drying,dry_storage_id:devices.storage,semantics:'INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST',revision:0,observed_at_ms:now,valid_until_ms:until,recoverable_standing_wet_kg:900,simulated_grain_moisture_pct:24.8,simulated_moisture_uncertainty_pct:.2,combine_throughput_kg_per_hour:360000,combine_ready:true,transport_free_kg:700,transport_loaded_kg:0,wet_receiving_unreserved_kg:650,dryer_unreserved_kg:500,dry_storage_unreserved_kg:600,downstream_reserved_kg:0} as const);
   const qbody={...flags,scope,program_fact_id,candidate_id:'TEST_ONLY_HARVEST_WORK',kind:'HARVEST_SIMULATION',quantity:120,quantity_unit:'KG_HARVEST_CAPACITY',source_ref:'current-harvest-window',source_version:'v1',review_ref:'review',evidence_sha256:w.result_sha256,approved_at_ms:now,valid_until_ms:now+10000,window:{start_ms:now,end_ms:now+10000},qualification:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC',model_qualification:'MODEL_HARVEST_WINDOW',real_method_qualification:false,source_event_ref:ref,model_work_approval_ref:hv.generic_harvest_approval_ref,harvest_window_sha256:w.result_sha256,harvest_state_sha256:state.content_sha256,harvest_world_ref:state.world_ref} as const;
   const q={...qbody,contract_sha256:digest(qbody)},resources={scope,program_fact_id,source_ref:'harvest-resource-'+offset,observed_at_ms:now,valid_until_ms:now+10000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:'TEST_ONLY_HARVEST_WORK',resource_ref:harvestFootprint.resource_ref,available_quantity:120,quantity_unit:'KG_HARVEST_CAPACITY',duration_ms:10000,windows:[{start_ms:now,end_ms:now+10000}]}]} as any;
   const plan=projectManagerAutonomousSeasonPlanV1({...context,preview:preview(false),resources,engineering_qualifications:[q],now_ms:now},previous);previous=plan;
   assert.equal(plan.lines.find(x=>x.candidate_id===q.candidate_id)?.status,'CONDITIONAL_SCHEDULE_REFERENCE');
   const cp={scope,program_fact_id,approval_ref,revision:++rev,source_event_ref:ref,state:'WAIT' as const,reason:'CURRENT_REFERENCE_RECHECK',checked_at_ms:now,next_check_at_ms:now+5000,candidate_ids:[],plan_review:plan,...flags};await journal.checkpoint.persist(rev-1,cp);
   const part=await partition(cp,refTime,a.receipt.receipt_id);return {f,w,state,cp,part};
  };
  const early=await setHarvest(3000);
  const earlyPorts={grantCurrent:()=>grant,windowCurrent:async()=>true,stateCurrent:async()=>true,runCurrent:async()=>true};
  assert.equal((await journal.claimHarvest({source_event_ref:early.cp.source_event_ref,window:early.w,before_state:early.state,combination_evidence:early.part},earlyPorts)).status,'UNKNOWN');
  // Actual independently retained model effect rows + original normalized
  // soil observation, strictly after the previous attempted harvest source.
  now+=100;
  const efid=(await query("SELECT fact_id FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,body,event,receipt,receipt_id}'=$1",[a.receipt.receipt_id])).rows[0].fact_id;
  const effectId='test-effect-'+hash({scope:target,receipt:a.receipt.receipt_id}).slice(7,39),rawId=await rawSource('soil-probe','soil_moisture','%VWC',25,now),obsId='obs_'+sha256([scope.tenant_id,scope.field_id,'soil-probe','soil_moisture',now,rawId].join('|')),at=new Date(now).toISOString();
  const payload={scope:target,receipt_id:a.receipt.receipt_id,receipt_fact_id:efid,receipt_sha256:hash(a.receipt),before_vwc_percent:20,after_vwc_percent:25,synthetic_effect_semantics:'SIMULATED_EFFECTIVE_WATER_STORAGE_NOT_REAL_FIELD_RESPONSE',test_only:true,production_hold:true,physical_execution:false};
  for(const [id,src,j] of [[effectId,'test-only/independent-source-effect/v1',{type:'simulated_environment_effect_claim_v1',payload}],[effectId+'-result','test-only/independent-source-effect/v1',{type:'simulated_environment_effect_result_v1',payload:{...payload,observation_receipt:{observation_fact_id:obsId,raw_fact_id:rawId,actual_commit_ack_at:at,observed_at:at}}}],[obsId,'simulator',{type:'device_observation_v1',entity:{tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,device_id:'soil-probe'},payload:{source_fact_id:rawId,metric:'soil_moisture',observed_at_ts_ms:now,unit:'%VWC',value:25,dev_source:'DEVICE_SIMULATOR_V1',is_simulated:true,formal_eligible:false}}]] as const)await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[id,at,src,JSON.stringify(j)]);
  assert.equal((await journal.readPort.read({scope:fullScope,actor_id}))?.model_pending,false);
  // The previous pre-effect qualified window cannot be revived; independent
  // later raw harvest source/window/state is retained from the same Plan.
  assert.equal((await journal.claimHarvest({source_event_ref:early.cp.source_event_ref,window:early.w,before_state:early.state,combination_evidence:early.part},earlyPorts)).status,'UNKNOWN');
  const current=await setHarvest(6000);
  await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['current-world','test-only/independent-harvest-state/v1',JSON.stringify({payload:current.state})]);
  const ports={grantCurrent:()=>grant,async windowCurrent(tx:any,w:any){const rows=(await tx.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[current.f.input.rows.map(r=>r.fact_id)])).rows;return digest(project({...current.f.input,rows},current.f.ports))===digest(w);},async stateCurrent(tx:any,s:any){const r=(await tx.query("SELECT record_json FROM public.facts WHERE fact_id='current-world'")).rows[0];return digest(r?.record_json?.payload)===digest(s);},async runCurrent(tx:any,r:any){const a=(await tx.query('SELECT record_json FROM public.facts WHERE fact_id=$1',[r.device_run_ref])).rows[0];return digest(a?.record_json?.payload)===digest(r);}};
  const c=await journal.claimHarvest({source_event_ref:current.cp.source_event_ref,window:current.w,before_state:current.state,combination_evidence:current.part},ports);if(c.status!=='CLAIMED')throw Error(JSON.stringify(c));
  // A claimed, not yet observed harvest is a global pending outcome; no
  // second water claim may be created. Neither capability's budget resets.
  assert.equal((await journal.readPort.read({scope:fullScope,actor_id}))?.model_pending,true);
  assert.equal((await journal.claim('unexpected-water',{water_m3:.1,source_event_ref:'unproven-next'})).status,'UNKNOWN');
  now=c.claim.started_at_ms+1200;
  const run:SimulatedHarvestDeviceRunV1=signed({...modelFlags,scope,program_fact_id,claim_sha256:c.claim.content_sha256,device_id:c.claim.device_id,device_run_ref:'independent-harvest-run',started_at_ms:c.claim.started_at_ms,completed_at_ms:now,logical_completed_at:day+'T14:00:00.000Z'} as const);
  await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',[run.device_run_ref,'test-only/independent-harvest-run/v1',JSON.stringify({payload:run})]);
  const effect=await journal.commitHarvestEffect(c.claim.claim_ref,run,ports);if(effect.status!=='EFFECT_RECORDED')throw Error(JSON.stringify(effect));
  assert.equal(effect.effect.simulated_grain_mass_kg,120);assert.equal(effect.effect.after_state.recoverable_standing_wet_kg,780);assert.equal((await journal.readPort.read({scope:fullScope,actor_id}))?.model_pending,true);
  const binding={scope,program_fact_id,crop_code:'CORN',device_id:effect.effect.device_id,source:'sim',max_age_ms:10000,mass_metric:'grain_mass',moisture_metric:'grain_moisture',batch_token_metric:'batch_token'};
  const emitted=raw(effect.effect,{grantCurrent:()=>grant,readCommittedEffect:()=>effect.effect,assertAfterStateCurrent:()=>true});if(emitted.status!=='SIMULATED_HARVEST_RAW_READY')throw Error(emitted.reason);
  for(const m of emitted.metrics){await rawSource(emitted.device_id,m.metric,m.unit,m.value,emitted.observed_at_ms,'sim');}
  now++;
  const r=await readManagerSimulatedHarvestObservationV1({scope,program_fact_id,crop_code:'CORN',batch_ref:effect.effect.batch_ref},{db:{query},clock,bindings:[binding],grantCurrent:async()=>true});if(r.status!=='SIMULATED_OBSERVED')throw Error(r.reason);
  const options={claim_ref:c.claim.claim_ref,binding,current:()=>grant,observationCurrent:()=>observationAllowed};
  observationAllowed=false;assert.equal((await journal.recordHarvest(r.receipt,options)).status,'HOLD');observationAllowed=true;
  assert.equal((await journal.recordHarvest(r.receipt,options)).status,'RECORDED');
  const final=await journal.readPort.read({scope:fullScope,actor_id});assert.equal(final?.model_pending,false);assert.equal(final?.receipts?.length,1);assert.equal(final?.receipts?.[0].cost.modeled_water_m3,.5);assert.equal(final?.receipts?.[0].cost.modeled_total,1);assert.equal(final?.harvest_observations?.length,1);assert.equal(final?.harvest_observations?.[0].simulated_grain_mass_kg,120);assert.equal(final?.harvest_observations?.[0].modeled_revenue,null);assert.equal(final?.harvest_observations?.[0].actual_cost,null);
  assert.equal((await journal.claimHarvest({source_event_ref:current.cp.source_event_ref,window:current.w,before_state:current.state,combination_evidence:current.part},ports)).status,'RECORDED');
  const counts=(await query("SELECT record_json#>>'{payload,kind}' kind,count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' GROUP BY kind")).rows;for(const kind of ['CLAIM','RECEIPT','HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION'])assert.equal(counts.find((r:any)=>r.kind===kind).n,1);
  await put('TERMINAL');grant=false;assert.equal((await journal.claim('revoked',{water_m3:.1,source_event_ref:'revoked'})).status,'UNKNOWN');
 }finally{await db.close();}
});

test('B external observed season origin, current Manitoba source and original harvest journal/ingest with multi-batch route completion and zero previous GEOX work',{skip:!process.env.GEOX_TEST_SOWING_PGLITE_MODULE||!process.env.GEOX_MANITOBA_RESEARCH_ORIGINALS,timeout:60000},async()=>{
 const {PGlite}=await import(process.env.GEOX_TEST_SOWING_PGLITE_MODULE!),db=new PGlite(),path=process.env.GEOX_MANITOBA_RESEARCH_ORIGINALS!;
 const {prepareManagerLocalGenericHarvestProviderV1,readRegisteredBHarvestJournalV1,retainRegisteredBHarvestRouteBatchV1,advanceRegisteredBHarvestWorldObservationV1,createManagerLocalIndependentHarvestDevicePortsV1}=await import('../../../../scripts/product/e2e01/manager-local-modeled-harvest-reference.mjs');
 const {createCustomerAdmittedThermalHistoryV1}=await import('../../../../scripts/product/e2e01/customer-admitted-thermal-history.mjs');
 const {customerWorkspaceProfile}=await import('../../../../scripts/product/e2e01/contract.mjs');
 const {localDate,dateValue}=await import('../domain/program/manager_corn_thermal_adapter_v1.js');
 const {createProductHostEpochV1}=await import('./manager_autonomous_product_host_epoch_v1.js');
 const {projectManagerAutonomousSeasonPlanV1}=await import('../domain/program/manager_autonomous_season_plan_v1.js');
 const {ingestTelemetryV1}=await import('./telemetry_ingest_service_v1.js');
 const {mkdtempSync,writeFileSync,rmSync}=await import('node:fs'),{tmpdir}=await import('node:os'),{join}=await import('node:path'),dir=mkdtempSync(join(tmpdir(),'geox-B-originals-'));
 try{
  const clock=Date.now,now=clock(),until=now+300000,iso=(n:number)=>new Date(n).toISOString(),zone='America/Winnipeg',modelDay=localDate(now,zone),seasonStart=new Date(dateValue(modelDay)-122*86400000).toISOString().slice(0,10),seasonEnd=modelDay;
  const subject='90cfa68e-fda1-4eb9-82d1-2128595dba57',ownerPolicy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'Independent virtual B source',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'],approval_ref:'B-owner',expires_at:iso(until)};
  const profile=customerWorkspaceProfile(ownerPolicy,subject),sc={...profile.scope,field_id:profile.field_id,season_id:'B-existing-season',program_id:'B-program'},program='B-current-program-fact',sc7={...sc,program_fact_id:program},actor='fdw_'+subject,boundary_sha256=digest({semantics:'INDEPENDENT_TEST_ONLY_MODEL_BOUNDARY',version:'1',vertices:[[0,0],[0,1],[1,1],[0,0]]});
  const thermalScope={tenant_id:sc.tenant_id,project_id:sc.project_id,group_id:sc.group_id,field_id:sc.field_id,season_id:sc.season_id,program_fact_id:program,boundary_version:'1',boundary_sha256},sourceScope={...thermalScope,program_id:sc.program_id};
  const identity={scope:sc,program_fact_id:program,region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:'B-independent-model-cultivar',boundary_sha256};
  const fullFlags={...flags,formal_eligible:false,native_receipt:false},sourceCommon={...fullFlags,semantics:'EXTERNAL_OBSERVED',source_data_class:'VIRTUAL_EXTERNAL_DEVICE_TEST_ONLY',scope:sourceScope,crop_code:'CORN',cultivar_id:identity.cultivar_id,region_id:'CA-MB',local_time_zone:zone,source_lane:'SIMULATED_DEV_ONLY'};
  // Independent external virtual device historical event in MODEL time.
  // Original bytes are emitted/retained in this test, with current actual
  // custody; not a historic physical operation or fabricated GEOX receipt.
  const independentEvent={...sourceCommon,schema:'geox.virtual-external-sowing-event.v1',provider_id:'external-virtual-seeder',source_approval_ref:'B-external-sow-source',event_id:'B-external-observed-sow',operation_kind:'SOWING',result_status:'COMPLETED',coverage_semantics:'VIRTUAL_DEVICE_OBSERVED_CURRENT_BOUNDARY_COMPLETION',event_time_semantics:'SIMULATED_MODEL_LOGICAL_TIME_NOT_ACTUAL_FIELD_TIME',execution_start:seasonStart+'T15:00:00.000Z',execution_end:seasonStart+'T16:00:00.000Z',observed_at:iso(clock()),available_at:iso(clock())};
  const days=Array.from({length:122},(_,i)=>({local_date:new Date(dateValue(seasonStart)+i*86400000).toISOString().slice(0,10),coverage:'COMPLETE',max_temp_f:80,min_temp_f:60}));
  const archive={...sourceCommon,schema:'geox.virtual-external-daily-extrema.v1',provider_id:'external-virtual-weather',source_approval_ref:'B-external-weather-source',sowing_event_id:independentEvent.event_id,history_semantics:'FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F',days,observed_at:iso(clock()),available_at:iso(clock())};
  const retain=(source_ref:string,obj:any)=>{const bytes=Buffer.from(JSON.stringify(obj)),h=createHash('sha256').update(bytes).digest('hex');writeFileSync(join(dir,h),bytes,{mode:0o600});return {source_ref,source_sha256:'sha256:'+h};};
  const observation_ref=retain('B-event-original',independentEvent),archive_ref=retain('B-weather-original',archive),externalAdmission={...fullFlags,schema:'geox.external-observed-sowing-admission.v1',semantics:'EXTERNAL_OBSERVED',source_data_class:'VIRTUAL_EXTERNAL_DEVICE_TEST_ONLY',scope:sourceScope,provider_id:independentEvent.provider_id,source_approval_ref:independentEvent.source_approval_ref,archive_provider_id:archive.provider_id,archive_approval_ref:archive.source_approval_ref,observation_ref,archive_ref,valid_from:iso(now),valid_until:iso(until)};
  const ref=(id:string)=>retain(id,{semantics:'SYNTHETIC_TEST_ONLY_MODEL_POLICY_OR_IDENTITY',id});
  const src={scope:thermalScope,approval_ref:'B-thermal-context-approval',available_at:iso(clock()),valid_until:iso(until),history_semantics:archive.history_semantics,history_ref:archive_ref,local_time_zone:zone,days,external_observed_sowing_admission:externalAdmission,cultivar_stage_policy:{cultivar_id:identity.cultivar_id,policy:{maturity_gdu:1600,conservative_r5_reference_min_remaining_gdu:200},...ref('B-virtual-policy')},stage_qualification:{semantics:'EXACT_FIELD_REGION_CULTIVAR_THERMAL_POLICY',zone_id:'B-zone',region_id:'CA-MB',crop_code:'CORN',cultivar_id:identity.cultivar_id,boundary_sha256,method_id:'CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1',stage_system:'CORN_RESIDUAL_TO_MATURITY_MODEL_V1',region_ref:ref('B-region'),cultivar_identity_ref:ref('B-cultivar'),method_ref:ref('B-method'),uncertainty_ref:ref('B-uncertainty'),available_at:iso(clock()),valid_from:iso(now),valid_until:iso(until)}};
  const rowFor=(source:any)=>({scope:thermalScope,mode:'TEST_ONLY',actor_id:actor,mapping_version:'fdw-local-mapping-v1',approval_ref:src.approval_ref,context_sha256:retain('B-context',source).source_sha256.slice(7),valid_from:iso(now),valid_until:iso(until)});
  let thermalRow=rowFor(src),originCurrent=true,live=true,rawCurrent=true;
  const auth={...profile.scope,field_id:profile.field_id,actor_id:actor,mapping_version:'fdw-local-mapping-v1',action:'READ_FIELD_GEOMETRY',valid_until_ms:until};
  const thermalPort=createCustomerAdmittedThermalHistoryV1({testOnly:true,subject,readPolicy:()=>ownerPolicy,readAdmissions:()=>[thermalRow],readContext:(h:string)=>{try{return readFileSync(join(dir,h));}catch{return null;}},assertAuthority:()=>live,assertCurrentAdmission:()=>originCurrent,assertExternalObservedSowingCurrent:(a:any,scope:any,ad:any,event:any,ar:any)=>originCurrent&&a.actor_id===actor&&digest(scope)===digest(thermalScope)&&digest(ad.scope)===digest(sourceScope)&&event.region_id==='CA-MB'&&event.cultivar_id===identity.cultivar_id&&event.source_approval_ref===independentEvent.source_approval_ref&&ar.source_approval_ref===archive.source_approval_ref,clock});
  const thermalInput=async()=>{const source=await thermalPort.read(auth,thermalScope);return source?{scope:thermalScope,crop_code:'CORN',cultivar_id:identity.cultivar_id,season_start:seasonStart,season_end:seasonEnd,manager_sowing:null,source,as_of:iso(clock())}:null;};
  const ti=await thermalInput();assert(ti?.source?.external_observed_sowing);assert.equal(ti.source.external_observed_sowing.native_receipt,false);
  await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text); CREATE TABLE public.device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);");
  const query=async(sql:string,args:any[]=[])=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
  const pool=(writer:boolean)=>({connect:async()=>({query,release(){}}),async query(sql:string,args:any[]=[]){if(sql.startsWith('SELECT current_database() db')){const principal=writer?'geox_runtime_v1':'geox_i1_isolated_reader_v1';return {rows:[{db:'geox_pv02_i1_test',sr:principal,cr:principal,rolsuper:false,ddl:false,writing:writer}]};}return query(sql,args);}});
  const p=pool(true) as any;
  await db.exec(readFileSync(new URL('../../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
  await db.exec('CREATE TABLE IF NOT EXISTS device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id))');
  await query('INSERT INTO public.field_index_v1 VALUES($1,$2,$3,$4)',[sc.tenant_id,sc.project_id,sc.group_id,sc.field_id]);
  const modelCalendar:SimulatedScenarioCalendarV1={...flags,scope:sc,program_fact_id:program,crop_code:'CORN',scenario_ref:'B-current-model-observations',start_day:seasonStart,end_day:seasonEnd,bindings:entries.map(([n,metrics])=>config(devices[n],metrics))};
  const calendar_sha256=cd(modelCalendar),window={...flags,scope:sc,program_fact_id:program,approval_ref:'B-current-observations-permit',not_before_ms:now-1000,valid_until_ms:until};
  let history:SimulatedScenarioHistoryV1|null=null;
  const start=modelDay+'T13:00:00.000Z',end=modelDay+'T16:00:00.000Z',vals:Record<keyof typeof roles,unknown[]>={kernel:[24.8,.2,'B-sample'],phenology:[true],access:[true],weather:[true,start,end],equipment:[true,start,end],risk:[true,true,true,true],calibration:[true,devices.equipment],transport:[700],reception:[650],drying:[500,true,15],storage:[600,true]};
  // Original ingress retains only current independent preharvest observations;
  // absolutely no synthetic past SOWING_RECEIPT/calendar event is added.
  for(const [role,metrics] of entries){
   const device_id=devices[role],bound=now-1000;await query('INSERT INTO public.device_binding_index_v1 VALUES($1,$2,$3,$4)',[sc.tenant_id,device_id,sc.field_id,bound]);const ts=clock(),pairs=[...metrics.map(([metric,unit],j)=>({metric,unit,value:vals[role][j]})),{metric:'day',unit:'ISO_DATE',value:modelDay},{metric:'calendar',unit:'sha256',value:calendar_sha256}],rawIds=[] as string[];
   for(const m of pairs){try{await ingestTelemetryV1(p,{tenant_id:sc.tenant_id,device_id,...m as any,ts_ms:ts},{source:'sim',project_id:sc.project_id,group_id:sc.group_id,field_id:sc.field_id,quality_flags:['OK'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});}catch(e){if((e as Error).message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw e;}rawIds.push('raw_'+createHash('sha256').update([sc.tenant_id,device_id,m.metric,ts].join('|')).digest('hex'));}
   const rows=(await query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[rawIds])).rows,a=admit({calendar:modelCalendar,expected_calendar_sha256:calendar_sha256,window,wall_now_ms:clock(),grant_current:true,as_of_modeled_day:modelDay,prior:history,event:{source_event_ref:rawIds[0],primary_raw_fact_id:rawIds[0],device_id,modeled_day:modelDay,wall_observed_at_ms:ts,binding:{tenant_id:sc.tenant_id,field_id:sc.field_id,device_id,bound_at_ms:bound},rows,kind:'OBSERVATION'}});
   if(a.status!=='ADMITTED')throw Error(a.status==='HOLD'?a.reason:a.status);history=a.history;
  }
  assert.equal(history!.admissions.length,11);assert(history!.admissions.every(a=>a.kind==='OBSERVATION'&&a.sowing_receipt_id===null));
  const permit=signed({...flags,formal_eligible:false,scientific_qualification:'NOT_ESTABLISHED',harvest_schedule_established:false,scope:sc,program_fact_id:program,region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:identity.cultivar_id,boundary_sha256,calendar_sha256,approval_ref:'B-independent-method',independent_review_ref:'B-independent-review',source_digest:source,valid_from_ms:now-1000,valid_until_ms:until,qualification:'TEST_ONLY_BOUNDED_TECHNICAL_OPERATION_MODEL',kernel_support:'INDEPENDENT_REPRESENTATIVE_WET_BASIS_PREHARVEST',phenology_support:'INDEPENDENT_REPRESENTATIVE_BLACK_LAYER_PREHARVEST',devices} as const);
  let evidence={origin_mode:'EXTERNAL_OBSERVED_B',calendar:modelCalendar,history,window,permit,logical_as_of:modelDay+'T12:00:00.000Z'};
  let mode=evidence.origin_mode;
  const initial={...flags,scope:sc,program_fact_id:program,world_ref:'B-independent-world',source_semantics:'INDEPENDENT_TEST_ONLY_STANDING_STOCK_AND_DEVICE_FACTS',standing_wet_kg:53,moisture_pct:24.8,throughput_kg_per_hour:360000,route_model:{semantics:'INDEPENDENT_VIRTUAL_REMAINING_HARVEST_ROUTE_MODEL_TEST_ONLY',target_moisture_pct:15,durations_ms:{TRANSPORT_RECEIVED:100,DRYING_FINISHED:100,STORAGE_RECEIVED:100}}};
  const world=signed({...flags,formal_eligible:false,scope:sc,program_fact_id:program,world_ref:initial.world_ref,world_initial_source_sha256:digest(initial),device_id:devices.equipment,transport_id:devices.transport,wet_receiving_id:devices.reception,dryer_id:devices.drying,dry_storage_id:devices.storage,semantics:'INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST',revision:0,observed_at_ms:clock(),valid_until_ms:until,recoverable_standing_wet_kg:initial.standing_wet_kg,simulated_grain_moisture_pct:initial.moisture_pct,simulated_moisture_uncertainty_pct:.2,combine_throughput_kg_per_hour:initial.throughput_kg_per_hour,combine_ready:true,transport_free_kg:700,transport_loaded_kg:0,wet_receiving_unreserved_kg:650,dryer_unreserved_kg:500,dry_storage_unreserved_kg:600,downstream_reserved_kg:0} as const);
  await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['B-world-initial','test-only/independent-harvest-source/v1',JSON.stringify({payload:initial})]);await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['B-world-state','test-only/independent-harvest-state/v1',JSON.stringify({payload:world})]);
  const consent={scope:sc7,actor_id:actor,owner_ref:'B-owner',approval_ref:'B-new-harvest-consent',generic_harvest_approval_ref:'B-work',generic_harvest_observation_approval_ref:'B-observe',generic_harvest_world_ref:world.world_ref,generic_harvest_max_total_kg:200,generic_harvest_max_operations:4,generic_harvest_cost_semantics:'UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY' as const,max_model_operations:0,max_model_water_m3:0,harvest_observation_limit:4,harvest_crop_code:'CORN',created_at_ms:now,valid_until_ms:until,interval_ms:5000,...flags};
  const observation={...fullFlags,scope:sc7,actor_id:actor,status:'ACTIVE',purpose:'GENERIC_MODELED_HARVEST_OBSERVATION_TEST_ONLY',approval_ref:consent.generic_harvest_observation_approval_ref,world_ref:world.world_ref,device_id:world.device_id,source:'sim',max_age_ms:60000,approved_at_ms:now,valid_until_ms:until};
  const readRetainedOriginals=async()=>({source:readFileSync(path+'/manitoba-harvest.html'),copyright:readFileSync(path+'/manitoba-copyright.html'),rights:readFileSync(path+'/OpenMB-Information-Data-Use-Licence.pdf')});
  const readRun=async(tx:any,_:any,hash:string)=>{const rows=(await tx.query("SELECT record_json FROM public.facts WHERE source='test-only/independent-harvest-run/v1' AND record_json#>>'{payload,claim_sha256}'=$1 LIMIT 2",[hash])).rows;return rows.length===1?rows[0].record_json.payload:null;};
  const cfg={readerPool:pool(false),writerPool:pool(true),consent,current:()=>live,clock,readCurrentIdentity:async()=>identity,readCurrentEvidence:async()=>({...evidence,origin_mode:mode||undefined}),readRetainedOriginals,readWorldState:async(tx:any)=>{const st=(await tx.query("SELECT record_json FROM public.facts WHERE fact_id='B-world-state'",[])).rows[0]?.record_json?.payload,init=(await tx.query("SELECT record_json FROM public.facts WHERE fact_id='B-world-initial'",[])).rows[0]?.record_json?.payload;return st&&init&&digest(init)===st.world_initial_source_sha256?st:null;},readObservationPermit:()=>observation,async runDevice(claim:any){await new Promise(resolve=>setTimeout(resolve,200));const device_started_at_ms=clock();await new Promise(resolve=>setTimeout(resolve,350));const run=signed({...flags,formal_eligible:false,scope:sc,program_fact_id:program,claim_sha256:claim.content_sha256,device_id:claim.device_id,device_run_ref:'B-run-'+claim.claim_ref,started_at_ms:claim.started_at_ms,device_started_at_ms,completed_at_ms:clock(),logical_completed_at:modelDay+'T14:00:00.000Z'} as const);await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',[run.device_run_ref,'test-only/independent-harvest-run/v1',JSON.stringify({payload:run})]);return run;},readCurrentRun:readRun,assertSourceCurrent:async()=>rawCurrent,readExternalObservedThermal:thermalInput,assertExternalObservedThermalCurrent:async(_db:any,input:any)=>{try{return originCurrent&&thermalPort.assertCurrent(auth,thermalScope,input.source);}catch{return false;}}};
  let bundleChecks=0,sourceChecks=0,independentRunMs=350;
  const originalAssert=cfg.assertSourceCurrent,readChain=(db:any)=>readRegisteredBHarvestJournalV1(db,{scope:sc7,consent,initial_state:world,clock});
  const nativeBindings=async(db:any)=>{const rows=(await db.query('SELECT device_id,field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1',[sc.tenant_id])).rows;return entries.map(([role])=>{const d=devices[role],row=rows.find((x:any)=>x.device_id===d);return row?.field_id===sc.field_id?{device_id:d,role:'HARVEST_'+role.toUpperCase(),template_code:'simulated_review_source',field_bound_ts_ms:Number(row.bound_ts_ms),admitted_since_ms:Number(row.bound_ts_ms),native_binding_sha256:digest(row)}:null;}).filter(Boolean);};
  // The PGlite test uses the existing native-bound-role read seam; Asset's
  // actual native installer/credential/Skill batch tests separately verify it.
  const bindings=await nativeBindings(pool(false));(evidence as any).binding_pin=digest(bindings);
  const routeApproval='B-independent-route-source',routeAttempts=new Set(),m={world_ref:world.world_ref,logical_day:modelDay,raw_role_values:vals,route_model:initial.route_model,initial_state:world},a0={source_approvals:{route:routeApproval}},r={source_sha256:digest(initial)};
  let retainedWorld:SimulatedHarvestDeviceStateV1=world;
  const routeReview=async(db:any,ch:any)=>{const {readManagerModeledHarvestRouteResourceV1}=await import('./manager_simulated_harvest_route_resources_v1.js');return readManagerModeledHarvestRouteResourceV1(db,{scope:sc7,actor_id:actor,consent_ref:consent.approval_ref,world_ref:world.world_ref,approval_ref:routeApproval,source_original_sha256:r.source_sha256,effects:ch.batches.map((b:any)=>b.effect),observations:ch.batches.map((b:any)=>b.receipt),valid_until_ms:until,durations_ms:initial.route_model.durations_ms,clock,grantCurrent:()=>live,readDeviceBindings:async(ids,db)=>{const b=await nativeBindings(db),found=ids.map(d=>b.find((x:any)=>x.device_id===d)).filter((x):x is NonNullable<typeof x>=>!!x);return found.length===ids.length?found:null;}});};
  const routeCfg={m,a:a0,r,consent,devices,readChain,resolveBindings:nativeBindings,assertRouteCurrent:async()=>live&&rawCurrent,bindingPin:digest(bindings),readerPool:pool(false),writerPool:p,clock,live:()=>live,until,routeAttempts};
  const sharedDevice=createManagerLocalIndependentHarvestDevicePortsV1({readerPool:pool(false),writerPool:p,scope:sc,program_fact_id:program,consent,m:{world_ref:world.world_ref,device_run_ms:350},devices,clock,live:()=>live&&rawCurrent&&originCurrent,readPrepared:()=>evidence,readWorld:()=>retainedWorld,assertSourceCurrent:async()=>rawCurrent&&originCurrent,readEquipmentWindow:()=>[vals.equipment[1],vals.equipment[2]],origin:'B'});
  const adapter=await prepareManagerLocalGenericHarvestProviderV1({...cfg,...sharedDevice,readWorldState:async()=>retainedWorld,readCurrentHarvestAllowance:async(tx:any,v:any)=>{const ch=await readChain(tx);return ch&&!ch.pending&&digest(ch.state)===digest(v)?{remaining_kg:consent.generic_harvest_max_total_kg-ch.used_kg,remaining_ops:consent.generic_harvest_max_operations-ch.operation_count}:null;},readIndependentRunDurationMs:()=>independentRunMs,assertSourceCurrent:async()=>{sourceChecks++;return originalAssert();},readCurrentSourceBundle:async()=>{bundleChecks++;return mode==='EXTERNAL_OBSERVED_B'&&rawCurrent&&originCurrent&&live&&thermalPort.assertCurrent(auth,thermalScope,ti!.source)?{identity,evidence,thermal:ti}:null;}});
  try{
   mode='';assert.equal(await adapter.refresh(),null);mode='EXTERNAL_OBSERVED_B';
   originCurrent=false;assert.equal(await adapter.refresh(),null);originCurrent=true;
   thermalRow=rowFor({...src,cultivar_stage_policy:undefined,stage_qualification:undefined});assert.equal(await adapter.refresh(),null);thermalRow=rowFor(src);
   rawCurrent=false;assert.equal(await adapter.refresh(),null);rawCurrent=true;
   const n0=bundleChecks,a=await adapter.refresh();assert(a);assert.equal(bundleChecks-n0,2);assert.equal(sourceChecks,0);
   // Retained exact proof is not a cache of above-current raw evidence: later
   // native raw or binding changes must keep the original window HOLD.
   const role=entries[0],device=devices[role[0]],metric=role[1][0][0],newId='B-later-raw-conflict';
   await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',[newId,'sim',JSON.stringify({type:'raw_telemetry_v1',entity:{tenant_id:sc.tenant_id,device_id:device},payload:{metric,ts_ms:clock()+1000}})]);
   assert.equal(await adapter.harvestModel.current.windowCurrent(pool(false),a.window),false);await query('DELETE FROM public.facts WHERE fact_id=$1',[newId]);
   await query('UPDATE public.device_binding_index_v1 SET field_id=$1 WHERE device_id=$2',['wrong-field',device]);assert.equal(await adapter.harvestModel.current.windowCurrent(pool(false),a.window),false);await query('UPDATE public.device_binding_index_v1 SET field_id=$1 WHERE device_id=$2',[sc.field_id,device]);
   assert.equal(a.window.external_observed_origin.semantics,'EXTERNAL_OBSERVED_B_ORIGIN_TEST_ONLY');assert.equal(a.window.external_observed_origin.sowing_receipt_id,null);assert.equal(a.window.external_observed_origin.modeled_stage,'R6_OR_LATER_MODEL_ESTIMATE');assert.equal(a.window.modeled_harvest_mass_kg,null);
   originCurrent=false;assert.equal(await adapter.harvestModel.current.windowCurrent(pool(false),a.window),false);originCurrent=true;
   const isoFlags={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true} as const,cb={consent,event:'CONSENT',reason:null};await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',['fop_product_trial_'+digest([sc7,consent.approval_ref,'CONSENT']),'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...sc7,approval_ref:consent.approval_ref,event:'CONSENT',body:cb,body_sha256:digest(cb)}})]);
   const epoch=createProductHostEpochV1({pool:p,scope:sc7,actor_id:actor,approval_ref:consent.approval_ref,valid_until_ms:until,lease_duration_ms:60000,clock,...isoFlags});assert(await epoch.claim());
   const h=createIsolatedAutonomousProductJournalV1({pool:p,scope:sc7,actor_id:actor,approval_ref:consent.approval_ref,valid_until_ms:until,max_model_water_m3:0,max_model_operations:0,harvest_observation_limit:4,harvest_crop_code:'CORN',generic_harvest_approval_ref:consent.generic_harvest_approval_ref,generic_harvest_observation_approval_ref:consent.generic_harvest_observation_approval_ref,generic_harvest_world_ref:consent.generic_harvest_world_ref,generic_harvest_max_operations:4,generic_harvest_max_total_kg:200,generic_harvest_cost_semantics:consent.generic_harvest_cost_semantics,scenario_not_before_ms:consent.created_at_ms,interval_ms:5000,require_product_consent_journal:true,host_epoch:epoch,grantCurrent:()=>live,clock,...isoFlags});
   const request={scope:sc,program_fact_id:program,candidate_ids:['TEST_ONLY_HARVEST_WORK']};
   const b=await adapter.harvestModel.current.minimumExecutionBudgetMs(pool(false),a.window,a.before_state);assert(b>independentRunMs+5000);
   independentRunMs=until-now;assert.equal(await adapter.planning.readSimulatedResources(request),null);assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE record_json#>>'{payload,kind}'='HARVEST_MODEL_CLAIM'")).rows[0].n,0);
   independentRunMs=350;
   const amounts:number[]=[],sourceRefs:string[]=[];
   while(retainedWorld.recoverable_standing_wet_kg>0){
    assert(amounts.length<consent.generic_harvest_max_operations);const selected=await adapter.refresh();assert(selected);sourceRefs.push(selected.source_event_ref);
    const q=await adapter.harvestModel.readCurrentQualifications(sc,program),resources=await adapter.planning.readSimulatedResources(request),plan=projectManagerAutonomousSeasonPlanV1({scope:sc,program_fact_id:program,crop_code:'CORN',planned_area_ha:1,season_start:seasonStart,season_end:seasonEnd,preview:{status:'CURRENT_REFERENCE_PREVIEW',decision_time:iso(now),input_sha256:'a'.repeat(64),test_only:true,action_authority:false,production_eligible:false,persisted:false,candidates:[]},resources,engineering_qualifications:q,now_ms:clock()});
    const checkpoint={scope:sc,program_fact_id:program,approval_ref:consent.approval_ref,revision:amounts.length+1,source_event_ref:selected.source_event_ref,state:'WAIT' as const,reason:'CURRENT_REFERENCE_RECHECK',checked_at_ms:clock(),next_check_at_ms:clock()+5000,candidate_ids:[],plan_review:plan,...flags};assert.equal(plan.lines.find(x=>x.candidate_id==='TEST_ONLY_HARVEST_WORK')?.status,'CONDITIONAL_SCHEDULE_REFERENCE');await h.checkpoint.persist(amounts.length,checkpoint);
    const selection=await adapter.harvestModel.readCurrentSelection(checkpoint);assert(selection);const claim=await h.claimHarvest(selection,adapter.harvestModel.current);if(claim.status!=='CLAIMED')throw Error(JSON.stringify(claim));
    const pending=await readChain(pool(false));assert(pending?.pending);assert.equal(pending.state.revision,amounts.length);
    const run=await adapter.harvestModel.runClaim(claim.claim);assert(run);const effectResult=await h.commitHarvestEffect(claim.claim.claim_ref,run,adapter.harvestModel.current);if(effectResult.status!=='EFFECT_RECORDED')throw Error(JSON.stringify(effectResult));
    const e=effectResult.effect,expected=Math.floor(Math.min(claim.claim.max_transfer_kg,world.combine_throughput_kg_per_hour*(run.completed_at_ms-run.device_started_at_ms)/3600000));assert.equal(e.simulated_grain_mass_kg,expected);assert(expected>0);assert.equal(e.after_state.recoverable_standing_wet_kg,retainedWorld.recoverable_standing_wet_kg-expected);
    const durable=await h.readHarvestModelState({scope:sc7,actor_id:actor}),rp={grantCurrent:()=>live,readCommittedEffect:()=>durable?.effect??null,assertAfterStateCurrent:(state:SimulatedHarvestDeviceStateV1)=>digest(state)===digest(durable?.after_state)},projected=raw(e,rp);if(projected.status!=='SIMULATED_HARVEST_RAW_READY')throw Error(projected.reason);assert(await adapter.harvestModel.emitCommittedRaw(projected));
    const result=await consume({scope:sc,program_fact_id:program,crop_code:'CORN',approval_ref:consent.approval_ref,claim:claim.claim,effect:e},{...rp,observationGrantCurrent:adapter.harvestModel.observationCurrent,claimCurrent:c=>digest(c)===digest(claim.claim),observation:{...adapter.harvestModel.observation,clock},recordHarvest:(receipt,current)=>h.recordHarvest(receipt,{claim_ref:claim.claim.claim_ref,binding:adapter.harvestModel.observation.bindings[0],current,observationCurrent:adapter.harvestModel.observationCurrent})});assert.equal(result.status,'SIMULATED_HARVEST_OBSERVATION_RECORDED');
    const chain=await readChain(pool(false));assert(chain&&!chain.pending);assert.equal(chain.batches.length,amounts.length+1);const batch=chain.batches.at(-1);
    live=false;assert.equal(await retainRegisteredBHarvestRouteBatchV1(batch,routeCfg),false);live=true;
    assert(await retainRegisteredBHarvestRouteBatchV1(batch,routeCfg));assert(await retainRegisteredBHarvestRouteBatchV1(batch,routeCfg)); // retained exact stage replay, not second run
    const rr=await routeReview(pool(false),chain);assert(rr?.complete);assert.equal(rr.custody.length,chain.batches.length);
    const emit=async(device_id:string,metric:string,unit:string,value:any,ts_ms:number)=>{try{await ingestTelemetryV1(p,{tenant_id:sc.tenant_id,device_id,metric,unit,value,ts_ms},{source:'sim',project_id:sc.project_id,group_id:sc.group_id,field_id:sc.field_id,quality_flags:['OK'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});}catch(e){if((e as Error).message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw e;}return 'raw_'+createHash('sha256').update([sc.tenant_id,device_id,metric,ts_ms].join('|')).digest('hex');};
    const obsConfig={worldState:retainedWorld,prepared:evidence,devices,m,readerPool:pool(false),resolveBindings:nativeBindings,emit,clock,live:()=>live,assertSourceCurrent:async()=>live&&rawCurrent,readChain,assertRouteComplete:async(db:any,ch:any)=>(await routeReview(db,ch))?.complete===true};
    assert.equal(await advanceRegisteredBHarvestWorldObservationV1(revise(chain.state,{recoverable_standing_wet_kg:chain.state.recoverable_standing_wet_kg+1}),obsConfig),false);
    // If exact stock already zero, the forged test above is not different.
    const next=await advanceRegisteredBHarvestWorldObservationV1(chain.state,obsConfig);assert(next);evidence=next.evidence;retainedWorld=next.state;amounts.push(expected);
   }
   const chain=await readChain(pool(false)),rr=await routeReview(pool(false),chain);assert(chain&&rr?.complete);assert.equal(chain.state.recoverable_standing_wet_kg,0);assert.equal(amounts.reduce((n,x)=>n+x,0),53);assert(amounts.length>1&&new Set(amounts).size>1);assert.equal(new Set(sourceRefs).size,amounts.length);assert.equal(await adapter.refresh(),null);
   const counts=(await query("SELECT record_json#>>'{payload,kind}' kind,count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' GROUP BY kind")).rows;assert(!counts.some((x:any)=>['WORK_RECEIPT','WORK_CLAIM'].includes(x.kind)));for(const k of ['HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION'])assert.equal(counts.find((x:any)=>x.kind===k)?.n,amounts.length);
   const stageCount=(await query("SELECT count(*)::int n FROM public.facts WHERE source='test-only/independent-harvest-route-observation/v1'")).rows[0].n;assert.equal(stageCount,amounts.length*3);assert.equal(rr.total_custody.stored_dry_kg+rr.total_custody.water_removed_kg,53);assert.equal(rr.total_custody.reservation_wet_kg,0);assert.equal(chain.state.downstream_reserved_kg,53); // canonical reservations never silently recycled
   assert.equal(await readRegisteredBHarvestJournalV1(pool(false),{scope:{...sc7,field_id:'wrong-field'},consent,initial_state:world,clock}),null);
   live=false;assert.equal(await routeReview(pool(false),chain),null);live=true;
   console.log('D49_B_MULTIBATCH_ROUTE_PROOF',JSON.stringify({test_only:true,source_region:'CA-MB',batches:amounts,initial_standing_wet_kg:53,remaining_standing_wet_kg:chain.state.recoverable_standing_wet_kg,route_stages:stageCount,stored_dry_kg:rr.total_custody.stored_dry_kg,water_removed_kg:rr.total_custody.water_removed_kg,canonical_reserved_wet_kg:chain.state.downstream_reserved_kg,actual_harvest_kg:null,actual_revenue:null}));
  }finally{adapter.close();}
 }finally{await db.close();rmSync(dir,{recursive:true,force:true});}
});


test('independent route device same in-flight wait observes actual minimum wall and monotonic time, never restarts or extends grant',async()=>{
 const {waitRegisteredBRouteDeviceElapsedV1:wait}=await import('../../../../scripts/product/e2e01/manager-local-modeled-harvest-reference.mjs');
 let wall=1000,mono=0,live=true;const delays:number[]=[];
 const input={minimum_ms:100,until:1300,clock:()=>wall,monotonic:()=>mono,grantCurrent:()=>live,sleep:async(ms:number)=>{delays.push(ms);const actual=delays.length===1?99:ms;wall+=actual;mono+=actual;}};
 assert.deepEqual(await wait(input),{status:'OBSERVED',device_started_at_ms:1000,observed_at_ms:1100});assert.deepEqual(delays,[100,1]);
 wall=1000;mono=0;delays.length=0;live=true;
 const revoked=await wait({...input,sleep:async(ms:number)=>{delays.push(ms);wall+=99;mono+=99;live=false;}});assert.equal(revoked.status,'HOLD');assert.equal(revoked.reason,'ROUTE_DEVICE_GRANT_OR_WINDOW_ENDED');assert.deepEqual(delays,[100]);
 wall=1000;mono=0;delays.length=0;live=true;
 const insufficient=await wait({...input,until:1100});assert.equal(insufficient.status,'HOLD');assert.equal(insufficient.reason,'ROUTE_DEVICE_WINDOW_INSUFFICIENT');assert.equal(delays.length,0);
 wall=1000;mono=0;delays.length=0;
 const both=await wait({...input,sleep:async(ms:number)=>{delays.push(ms);wall+=ms;mono+=delays.length===1?99.4:ms;}});assert.equal(both.status,'OBSERVED');assert.deepEqual(delays,[100,1]);assert.equal(both.observed_at_ms,1101);
});
