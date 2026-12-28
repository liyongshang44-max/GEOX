// TEST_ONLY acceptance evidence, not a product writer or an authorization
// service. Count observed manager-origin business requests, not an asserted
// number of clicks or a claim that every observed action is necessary.
import {createHash} from 'node:crypto';
const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const businessMethods=new Set(['POST','PUT','PATCH','DELETE']);
const interventionRoles=new Set(['FARM_MANAGER','FIELD_EXECUTOR','FARM_OWNER','ENGINEER']);
const interventionOrigins=new Set(['TEST_BROWSER_ACTION','INDEPENDENT_MODELED_HUMAN_EVENT','TEST_OPERATOR_ACTION']);
const interventionPurposes=new Set(['GOAL','AUTHORIZATION','DATA_ENTRY','OBSERVATION','EXECUTION_ACCEPTANCE','EXECUTION','RESULT_REPORT','EXCEPTION','ENGINEERING_PREPARATION','OTHER']);
const interventionOutcomes=new Set(['OBSERVED_COMPLETE','OBSERVED_ATTEMPT','OBSERVED_REJECTED','UNKNOWN']);
const interventionReasonClasses=new Set(['OWNER_OR_SAFETY_AUTHORITY','PHYSICAL_EXECUTION_REQUIRED','SOURCE_UNAVAILABLE','REPEATED_ENTRY_CANDIDATE','EXCEPTION_REQUIRES_JUDGMENT','ENGINEERING_DEPENDENCY','NOT_YET_ASSESSED']);
const eventLabel=v=>typeof v==='string'&&/^[A-Z][A-Z0-9_]{0,89}$/.test(v);

const normalize=p=>p.split('?')[0];
function classify(method,path,body){
 const p=normalize(path);
 if(p==='/auth/login')return {kind:'SESSION_LOGIN',business:false};
 if(p==='/auth/logout')return {kind:'SESSION_LOGOUT',business:false};
 if(p==='/api/session')return {kind:'SESSION_READ',business:false};
 if(!p.startsWith('/api/v1/'))return null;
 if(!businessMethods.has(method))return {kind:'READ_ONLY_REQUEST',business:false};
 if(/\/autonomous-trial$/.test(p)){
  return {kind:body?.action==='START'?'START_AUTHORIZATION':body?.action==='STOP'?'STOP_AUTHORIZATION':'UNCLASSIFIED_MANAGER_MUTATION',business:true};
 }
 if(/\/production-inputs$/.test(p))return {kind:body?.mode==='PREVIEW_SEED_LABEL'?'SEED_PHOTO_INPUT':body?.expected_fact_id?'PRODUCTION_INPUT_CORRECTION':body?.seed?'SEED_CONFIRMATION':'PRODUCTION_INPUT_SAVE',business:true};
 if(method==='POST'&&/\/manager\/fields$/.test(p))return {kind:'FIELD_REGISTRATION',business:true};
 if(method==='PUT'&&/\/manager\/fields\/[^/]+$/.test(p))return {kind:body?.polygon_geojson?'FIELD_BOUNDARY_SAVE':'FIELD_UPDATE',business:true};
 if(method==='POST'&&/\/programs$/.test(p))return {kind:body?.intent_only===true?'PRODUCTION_TARGET_INTENT_SAVE':'PRODUCTION_PLAN_AND_SEASON_SAVE',business:true};
 if(method==='PUT'&&/\/programs\/[^/]+$/.test(p))return {kind:body?.bind_intent===true?'PRODUCTION_TARGET_BIND_REAL_SEASON':'PRODUCTION_PLAN_CORRECTION',business:true};
 if(/\/seasons$/.test(p))return {kind:'SEASON_SAVE',business:true};
 if(/\/decision-bases$/.test(p))return {kind:'DECISION_BASIS_REQUEST_TRIGGER_UNRESOLVED',business:true};
 if(method==='POST'&&/\/work-records$/.test(p)&&body?.observation_declaration)return {kind:'NECESSARY_OBSERVATION_DECLARATION',business:true};
 if(method==='POST'&&/\/production-measures\/[^/]+\/review$/.test(p)&&body?.action==='COMPLETE'&&body?.manual_execution_evidence)return {kind:'MANUAL_WORK_EXECUTION_DECLARATION',business:true};
 if(/\/(?:production-measures|soil-work|work-records)(?:\/[^/]+\/(?:feedback|review))?$/.test(p))return {kind:'MANUAL_WORK_OR_FEEDBACK',business:true};
 if(/\/operating-records$/.test(p))return {kind:'MANUAL_OPERATING_RECORD',business:true};
 if(method==='POST'&&/\/resources\/device-connections\/batch$/.test(p))return {kind:'DEVICE_CONNECTION_COLLECTION_CONFIRMATION',business:true};
 if(/\/simulated-device-connection$/.test(p)||(method==='POST'&&/\/resources\/device-connections\/[^/]+$/.test(p)))return {kind:'DEVICE_CONNECTION_CONFIRMATION',business:true};
 return {kind:'UNCLASSIFIED_MANAGER_MUTATION',business:true};
}
function pathPattern(path){
 // Retain the route shape, not actual field ids, queries, tokens, source
 // values, GPS coordinates, or attached photos/documents.
 return normalize(path).replace(/(\/fields\/)[^/]+/g,'$1:field').replace(/(\/seasons\/)[^/]+/g,'$1:season').replace(/(\/programs\/)[^/]+/g,'$1:program').replace(/(\/versions\/)[^/]+/g,'$1:version').replace(/(\/production-measures\/)[^/]+(?=\/(?:review|feedback)$)/g,'$1:work').replace(/(\/device-connections\/)(?!batch$)[^/]+/g,'$1:device');
}
function bodyOf(req){try{return req.postDataJSON()??null;}catch{return null;}}
export function createManagerBusinessInterventionLedgerV1({scenario}){
 if(typeof scenario!=='string'||!scenario.startsWith('TEST_ONLY'))throw Error('TEST_ONLY_MEASUREMENT_SCENARIO_REQUIRED');
 const events=[],pending=new Map();let sequence=0,phase='INITIAL_SETUP',observer=null,trigger='MANAGER_API_OR_UI',backgroundStart=null,backgroundEnd=null;
 const append=e=>{const entry={sequence:++sequence,at_ms:Date.now(),phase,...e};events.push(entry);return entry;};
 function addRequest(key,{method,path,body,actor,observedTrigger}){
  const p=normalize(path);if(!p.startsWith('/api/v1/')&&!['/auth/login','/auth/logout','/api/session'].includes(p))return;
  pending.set(key,{method,path,body,actor,trigger:observedTrigger??trigger,phase,started_at_ms:Date.now(),sequence:++sequence});
 }
 function complete(key,status,bodyOverride=undefined){
  const r=pending.get(key);if(!r)return;pending.delete(key);
  const body=bodyOverride===undefined?r.body:bodyOverride,c=classify(r.method,r.path,body);if(!c)return;
  events.push({sequence:r.sequence,at_ms:r.started_at_ms,finished_at_ms:Date.now(),phase:r.phase,kind:c.kind,category:'HTTP_REQUEST',actor:r.actor,trigger:r.trigger,method:r.method,route:pathPattern(r.path),business:c.business,status:typeof status==='number'?status:null,outcome:typeof status==='number'?(status>=200&&status<300?'HTTP_SUCCESS':'HTTP_REJECTED'):'TRANSPORT_UNCONFIRMED',...(typeof body?.request_id==='string'?{intent_sha256:sha(body.request_id)}:{}),...(c.kind==='DEVICE_CONNECTION_COLLECTION_CONFIRMATION'?{collection_device_count:Array.isArray(body?.device_ids)&&body.device_ids.length<=32?body.device_ids.length:null,...(typeof body?.proposal_sha256==='string'&&/^[a-f0-9]{64}$/.test(body.proposal_sha256)?{collection_intent_sha256:sha(body.proposal_sha256)}:{})}:{})});
 }
 const installServerObserver=(app,{isManagerRequest})=>{
  if(observer)throw Error('INTERVENTION_OBSERVER_ALREADY_ATTACHED');observer='SERVER_REQUEST_RESPONSE_HOOKS';
  app.addHook('onRequest',async req=>{addRequest(req,{method:req.method,path:req.raw.url??'',actor:isManagerRequest(req)?'MANAGER_SESSION':'UNATTRIBUTED_REQUEST'});});
  app.addHook('onResponse',async(req,reply)=>{complete(req,reply.statusCode,req.body??null);});
 };
 // For normal product launched as a child process, observe the actual ordinary
 // browser context. One observer mode per ledger; avoid counting twice.
 const attachBrowserContext=(context,{origin})=>{
  if(observer&&observer!=='BROWSER_REQUEST_RESPONSE_EVENTS')throw Error('INTERVENTION_OBSERVER_ALREADY_ATTACHED');observer='BROWSER_REQUEST_RESPONSE_EVENTS';
  context.on('request',r=>{const u=new URL(r.url());if(u.origin===origin)addRequest(r,{method:r.method(),path:u.pathname,body:bodyOf(r),actor:'MANAGER_BROWSER'});});
  context.on('response',r=>complete(r.request(),r.status()));
  context.on('requestfailed',r=>complete(r,null));
 };
 async function withTrigger(label,fn){const previous=trigger;trigger=label;try{return await fn();}finally{trigger=previous;}}
 function recordEnvironmentPrerequisite(kind,status='COMPLETED',detail=null){append({category:'ENVIRONMENT_PREREQUISITE',actor:'TEST_OPERATOR_OR_INDEPENDENT_OWNER',kind,status,detail,business:false});}
 function recordTechnicalAction(kind,detail=null){append({category:'TEST_TECHNICAL_ACTION',actor:'TEST_OPERATOR',kind,detail,business:false});}
 function recordException(kind,detail=null){append({category:'OBSERVED_EXCEPTION_OR_WORLD_EVENT',actor:'PRODUCT_OR_SIMULATED_WORLD',kind,detail,business:false});}
 function recordManagerInputAction(kind,{channel='BROWSER_UI',detail=null}={}){if(!['BROWSER_UI','TEST_DRIVER_DIRECT_MANAGER_API'].includes(channel))throw Error('INTERVENTION_ACTION_CHANNEL_INVALID');append({category:'OBSERVED_TEST_MANAGER_BUSINESS_INPUT',actor:'TEST_MANAGER',kind,channel,detail,business:false});}
 // A role-tagged observation is not a HTTP request count, not proof of a
 // real person or of necessity, and not summed with existing manager inputs.
 // Record only an action actually observed in the independent model/test;
 // no values, identities, source credentials or inferred field count.
 function recordObservedHumanIntervention(kind,{role,origin,purpose,outcome,reason_class='NOT_YET_ASSESSED',field_labels=[]}={}){
  if(!eventLabel(kind)||!interventionRoles.has(role)||!interventionOrigins.has(origin)||!interventionPurposes.has(purpose)||!interventionOutcomes.has(outcome)||!interventionReasonClasses.has(reason_class)||!Array.isArray(field_labels)||field_labels.length>64||field_labels.some(x=>!eventLabel(x)))throw Error('OBSERVED_HUMAN_INTERVENTION_INVALID');
  append({category:'OBSERVED_MODEL_TEST_ROLE_INTERVENTION',actor:'TEST_OBSERVER',role,origin,kind,purpose,outcome,reason_class,field_labels:[...field_labels],business:false,actual_human_identity_established:false});
 }
 function recordDirectManagerAction(kind,status,detail=null){append({category:'DIRECT_MANAGER_AUTHORITY_ACTION',actor:'MANAGER_SESSION',trigger:'TEST_DRIVER_DIRECT_MANAGER_AUTHORITY',kind,business:true,status,outcome:status>=200&&status<300?'HTTP_SUCCESS':'HTTP_REJECTED',detail});}
 function beginBackground({browser_closed,session_logged_out}){
  if(backgroundStart||backgroundEnd||phase!=='INITIAL_SETUP')throw Error('INTERVENTION_BACKGROUND_WINDOW_INVALID');
  const busy=[...pending.values()].filter(r=>businessMethods.has(r.method)&&r.path.startsWith('/api/v1/')).length;
  backgroundStart=append({category:'PHASE_BOUNDARY',kind:'BACKGROUND_STARTED',actor:'TEST_OBSERVER',browser_closed,session_logged_out,pending_mutation_requests:busy,business:false});phase='BACKGROUND';
 }
 function endBackground(){
  if(!backgroundStart||backgroundEnd||phase!=='BACKGROUND')throw Error('INTERVENTION_BACKGROUND_WINDOW_INVALID');
  backgroundEnd=append({category:'PHASE_BOUNDARY',kind:'BACKGROUND_ENDED',actor:'TEST_OBSERVER',pending_mutation_requests:[...pending.values()].filter(r=>r.phase==='BACKGROUND'&&businessMethods.has(r.method)&&r.path.startsWith('/api/v1/')).length,business:false});phase='REVIEW_AND_STOP';
 }
 function summarize({observed_business_scope='PARTIAL_SIMULATED_BUSINESS',durable_authorization_count=null,actual_business_complete=false,business_stage_status={observed:[],uncompleted:['FULL_ACTUAL_BUSINESS_NOT_ESTABLISHED']}}={}){
  if(actual_business_complete!==false)throw Error('TEST_ONLY_CANNOT_CERTIFY_ACTUAL_BUSINESS_COMPLETION');
  const ordered=[...events].sort((a,b)=>a.sequence-b.sequence),manager=e=>['MANAGER_SESSION','MANAGER_BROWSER'].includes(e.actor)&&e.trigger!=='TEST_SECURITY_PROBE',mut=e=>e.business===true&&manager(e);
  const business=ordered.filter(mut),bg=business.filter(e=>e.phase==='BACKGROUND');
  const unclassified=business.filter(e=>e.kind==='UNCLASSIFIED_MANAGER_MUTATION');
  const unattributed=ordered.filter(e=>e.business===true&&!manager(e)&&e.trigger!=='TEST_SECURITY_PROBE');
  const pendingMutations=[...pending.values()].filter(r=>businessMethods.has(r.method)&&r.path.startsWith('/api/v1/')).length;
  const observedWindow=!!observer&&!!backgroundStart&&!!backgroundEnd&&backgroundStart.pending_mutation_requests===0&&backgroundEnd.pending_mutation_requests===0&&!unattributed.some(e=>e.phase==='BACKGROUND');
  const backgroundMeasured=observedWindow&&observer==='SERVER_REQUEST_RESPONSE_HOOKS';
  const count=(kind,filter=business)=>filter.filter(e=>e.kind===kind).length;
  const success=business.filter(e=>e.outcome==='HTTP_SUCCESS');
  const inputActions=ordered.filter(e=>e.category==='OBSERVED_TEST_MANAGER_BUSINESS_INPUT');
  const roleEvents=ordered.filter(e=>e.category==='OBSERVED_MODEL_TEST_ROLE_INTERVENTION');
  const roleStats=Object.fromEntries([...interventionRoles].map(role=>{const rows=roleEvents.filter(e=>e.role===role);return [role,{observed_events:rows.length,completed_events:rows.filter(e=>e.outcome==='OBSERVED_COMPLETE').length,attempt_or_rejected_events:rows.filter(e=>['OBSERVED_ATTEMPT','OBSERVED_REJECTED'].includes(e.outcome)).length,unknown_events:rows.filter(e=>e.outcome==='UNKNOWN').length,explicit_field_entry_events:rows.reduce((sum,e)=>sum+e.field_labels.length,0),needs_assessment:rows.filter(e=>e.reason_class==='NOT_YET_ASSESSED').length}];}));

  const start=count('START_AUTHORIZATION',success);
  const failed=business.filter(e=>e.outcome!=='HTTP_SUCCESS');
  const collections=business.filter(e=>e.kind==='DEVICE_CONNECTION_COLLECTION_CONFIRMATION'),collectionIntents=collections.filter(e=>e.collection_intent_sha256).map(e=>e.collection_intent_sha256);
  const stats={observer,observed_business_scope,actual_business_complete,business_completion_status:'INCOMPLETE_ACTUAL_BUSINESS',business_stage_status,full_business_required_human_interventions:null,full_business_required_count_status:'NOT_ESTABLISHED',metric_semantics:'OBSERVED_MANAGER_ORIGIN_BUSINESS_REQUEST_ATTEMPTS_IN_TEST_NOT_NECESSARY_HUMAN_CLICKS_OR_CUSTOMER_COMPLETION',
   observed_test_manager_ui_business_inputs:inputActions.filter(e=>e.channel==='BROWSER_UI').length,observed_test_manager_direct_api_business_inputs:inputActions.filter(e=>e.channel==='TEST_DRIVER_DIRECT_MANAGER_API').length,observed_test_manager_direct_authority_actions:business.filter(e=>e.category==='DIRECT_MANAGER_AUTHORITY_ACTION').length,observed_test_manager_business_inputs_during_background:inputActions.filter(e=>e.phase==='BACKGROUND').length,input_action_semantics:'EXPLICIT_TEST_DRIVER_OBSERVED_INPUTS_NOT_EVERY_CLICK_OR_KEYSTROKE_NOT_NECESSITY',
   device_connection_collection_attempts:collections.length,device_connection_collection_http_success:collections.filter(e=>e.outcome==='HTTP_SUCCESS').length,device_connection_collection_failed_or_unconfirmed:collections.filter(e=>e.outcome!=='HTTP_SUCCESS').length,device_connection_collection_repeated_exact_proposal_attempts:collectionIntents.length-new Set(collectionIntents).size,observed_device_connection_collection_ui_inputs:inputActions.filter(e=>e.kind==='DEVICE_CONNECTION_COLLECTION_CONFIRMATION'&&e.channel==='BROWSER_UI').length,manager_business_request_attempts:business.length,manager_business_http_success:success.length,manager_business_rejected_or_unconfirmed:failed.length,initial_setup_business_attempts:business.filter(e=>e.phase==='INITIAL_SETUP').length,
   manager_actions_during_background:backgroundMeasured?bg.length:null,background_measurement_status:backgroundMeasured?'OBSERVED_SERVER_WINDOW_COMPLETE':observedWindow?'OBSERVED_BROWSER_CONTEXTS_ONLY_SERVER_SCOPE_UNKNOWN':'UNKNOWN_OR_INCOMPLETE_WINDOW',observed_browser_business_requests_during_background:observedWindow&&observer==='BROWSER_REQUEST_RESPONSE_EVENTS'?bg.length:null,background_browser_closed:backgroundStart?.browser_closed??null,background_session_logged_out:backgroundStart?.session_logged_out??null,
   review_and_stop_business_attempts:business.filter(e=>e.phase==='REVIEW_AND_STOP').length,user_start_authorizations:start,user_stop_authorizations:count('STOP_AUTHORIZATION',success),seed_confirmations:count('SEED_CONFIRMATION',success),
   manual_correction_attempts:business.filter(e=>e.kind.endsWith('_CORRECTION')).length,unclassified_manager_mutations:unclassified.length,unattributed_mutation_attempts:unattributed.length,pending_mutation_requests:pendingMutations,
   deliberate_security_probe_attempts:ordered.filter(e=>e.business&&e.trigger==='TEST_SECURITY_PROBE').length,environment_prerequisite_events:ordered.filter(e=>e.category==='ENVIRONMENT_PREREQUISITE').length,technical_test_actions:ordered.filter(e=>e.category==='TEST_TECHNICAL_ACTION').length,
   observed_exceptions_or_world_events:ordered.filter(e=>e.category==='OBSERVED_EXCEPTION_OR_WORLD_EVENT').length,manager_read_requests:ordered.filter(e=>e.kind==='READ_ONLY_REQUEST'&&manager(e)).length,session_lifecycle_requests:ordered.filter(e=>['SESSION_LOGIN','SESSION_LOGOUT'].includes(e.kind)).length,
   durable_authorization_count,authorization_count_reconciled:durable_authorization_count===null?null:start===durable_authorization_count,
   role_intervention_observations:roleEvents.length?roleStats:null,role_intervention_observation_coverage:roleEvents.length?'OBSERVED_MODEL_TEST_ROLE_EVENTS_ONLY_NOT_COMPLETE':'NOT_INSTRUMENTED_UNKNOWN',
   observed_role_intervention_event_count:roleEvents.length||null,role_intervention_semantics:'ROLE_EVENTS_AND_EXPLICIT_FIELD_ENTRIES_ARE_SEPARATE_NOT_ADDITIVE_TO_HTTP_OR_INPUT_COUNTS_NOT_REAL_NECESSITY',
   successful_request_intents_not_deduplicated_into_clicks:true,test_only:true,production_hold:true};
  return {schema:'geox.test-only.business-intervention-ledger.v1',scenario,summary:stats,events:ordered,evidence_sha256:sha({scenario,summary:stats,events:ordered})};
 }
 return {installServerObserver,attachBrowserContext,withTrigger,recordEnvironmentPrerequisite,recordTechnicalAction,recordException,recordManagerInputAction,recordObservedHumanIntervention,recordDirectManagerAction,beginBackground,endBackground,summarize};
}
