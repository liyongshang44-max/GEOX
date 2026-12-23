// Optional route admission for the existing TEST_ONLY customer-local gateway only.
// Route reachability is not administrator, original-retention, or scientific-use authority.
import {isDeepStrictEqual} from 'node:util';
import {customerAdrRouteFieldScopeV1} from './contract.mjs';

const ns='/api/v1/manager/customer-adr-sources';
const slotPattern=/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
const fieldPattern=/^field_customer_[a-f0-9]{32}$/;
const approvalPattern=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const strictTime=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
const sameKeys=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const date=v=>typeof v==='string'&&strictTime.test(v)&&Number.isFinite(Date.parse(v))?Date.parse(v):NaN;

function validEdge(edge,field){
 const hasPdf=edge&&Object.hasOwn(edge,'pdf_slots');
 const pdf=hasPdf?edge.pdf_slots:[],hasDraft=edge&&Object.hasOwn(edge,'pdf_draft_enabled'),hasRegistration=edge&&Object.hasOwn(edge,'pdf_registration_sources');
 const sources=hasRegistration?edge.pdf_registration_sources:[];
 const registrationOk=Array.isArray(sources)&&(!hasRegistration||sources.length>0)&&sources.length<=16&&sources.every(x=>sameKeys(x,['selectionId','display_name'])&&slotPattern.test(x.selectionId)&&typeof x.display_name==='string'&&x.display_name.trim()===x.display_name&&x.display_name.length>0&&x.display_name.length<=120)&&new Set(sources.map(x=>x.selectionId)).size===sources.length;
 const slotsOk=Array.isArray(pdf)&&pdf.length<=(hasPdf?16:0)&&(!hasPdf||pdf.length>0)&&pdf.every(x=>sameKeys(x,['slotId','expected_sha256'])&&slotPattern.test(x.slotId)&&/^[a-f0-9]{64}$/.test(x.expected_sha256))&&new Set(pdf.map(x=>x.slotId)).size===pdf.length&&new Set(pdf.map(x=>x.expected_sha256)).size===pdf.length;
 return slotsOk&&registrationOk&&(!hasDraft||hasPdf&&edge.pdf_draft_enabled===true)&&sameKeys(edge,['mode','field_id','route_approval_ref','valid_until','slots',...(hasPdf?['pdf_slots']:[]),...(hasDraft?['pdf_draft_enabled']:[]),...(hasRegistration?['pdf_registration_sources']:[])])&&edge.mode==='TEST_ONLY'&&fieldPattern.test(field)&&edge.field_id===field
  &&typeof edge.route_approval_ref==='string'&&approvalPattern.test(edge.route_approval_ref)&&Number.isFinite(date(edge.valid_until))
  &&Array.isArray(edge.slots)&&(edge.slots.length>0||pdf.length>0||sources.length>0)&&edge.slots.length<=16&&new Set(edge.slots).size===edge.slots.length&&edge.slots.every(x=>typeof x==='string'&&slotPattern.test(x)&&!pdf.some(y=>y.slotId===x));
}

export function validateCustomerAdrGatewayEdge(edge,field){
 if(!validEdge(edge,field))throw Error('CUSTOMER_ADR_GATEWAY_TEST_ONLY_BINDING_INVALID');
 return Object.freeze({...edge,slots:Object.freeze([...edge.slots]),...(edge.pdf_slots?{pdf_slots:Object.freeze(edge.pdf_slots.map(x=>Object.freeze({...x})))}:{}),...(edge.pdf_registration_sources?{pdf_registration_sources:Object.freeze(edge.pdf_registration_sources.map(x=>Object.freeze({...x})))}:{})});
}

// The config extractor is shared by the gateway preparation and local manager composition.
// The owner-provided workspace approval cannot silently substitute for a route opt-in.
export function customerAdrLocalGatewayBinding(config,profile,policy,clock=Date.now){
 const configured=config?.r2CustomerAdrSourceGateway;
 if(configured===undefined)return null;
 const now=clock(),field=configured?.field_id,scope=profile&&policy?customerAdrRouteFieldScopeV1(policy,profile,field,now):null;
 if(config?.customerWorkspace!=='TEST_ONLY'||config?.r2DecisionWorkbench!=='TEST_ONLY'||config?.writeAdmitted!==true||!profile||profile.subject!==config.subject
   ||policy?.subject!==config.subject||!scope||!validEdge(configured,field)
   ||scope.refs.includes(configured.route_approval_ref)||date(configured.valid_until)>scope.until
   ||!Number.isFinite(now)||date(configured.valid_until)<=now)throw Error('CUSTOMER_ADR_GATEWAY_TEST_ONLY_BINDING_INVALID');
 return validateCustomerAdrGatewayEdge(configured,field);
}

export function customerAdrSourceGatewayRoute(method,path,edge,clock=Date.now){
 if(edge===null||!validEdge(edge,edge?.field_id)||date(edge.valid_until)<=clock()||!Number.isFinite(clock())||typeof path!=='string')return false;
 if(path===ns+'/admission')return method==='GET';
 if(path===ns+'/pdf-admission'||path===ns+'/pdf-originals')return method==='GET'&&!!edge.pdf_slots;
 if(path===ns+'/pdf-draft-admission')return method==='GET'&&edge.pdf_draft_enabled===true;
 if(path===ns+'/pdf-registration-admission')return method==='GET'&&!!edge.pdf_registration_sources;
 if(path===ns+'/pdf-registered-originals'||path===ns+'/pdf-registered-draft-admission')return method==='GET'&&!!edge.pdf_registration_sources;
 if(path.startsWith(ns+'/pdf-registered-originals/')&&path.endsWith('/draft-claims'))return method==='POST'&&!!edge.pdf_registration_sources&&/^private-pdf-[a-f0-9]{64}$/.test(path.slice((ns+'/pdf-registered-originals/').length,-'/draft-claims'.length));
 if(path.startsWith(ns+'/pdf-registrations/')){const selection=path.slice((ns+'/pdf-registrations/').length);return method==='POST'&&slotPattern.test(selection)&&!!edge.pdf_registration_sources?.some(x=>x.selectionId===selection);}
 if(path.startsWith(ns+'/pdf-originals/')){
  const tail=path.slice((ns+'/pdf-originals/').length);
  if(tail.endsWith('/draft-claims')){const slot=tail.slice(0,-'/draft-claims'.length);return method==='POST'&&edge.pdf_draft_enabled===true&&slotPattern.test(slot)&&!!edge.pdf_slots?.some(x=>x.slotId===slot);}
  const slot=tail;
  return (method==='GET'||method==='POST')&&slotPattern.test(slot)&&!!edge.pdf_slots?.some(x=>x.slotId===slot);
 }
 const base=ns+'/originals/';
 if(method!=='GET'&&method!=='POST'||!path.startsWith(base))return false;
 const slot=path.slice(base.length);
 return slotPattern.test(slot)&&edge.slots.includes(slot);
}

// No caller input becomes an organization, tenant, membership, or grant. The
// separately supplied resolver/transaction ports are mandatory and must still
// enforce native material admission independently of this route edge.
export function composeCustomerAdrLocalAdmission({binding,profile,readCurrentBinding,backend,clock=Date.now}={}){
 if(!binding)return undefined;
 if(!profile||!fieldPattern.test(binding.field_id)||!(binding.field_id===profile.field_id||binding.field_id===profile.second_field_id||profile.additional_science_ids?.includes(binding.field_id))||typeof readCurrentBinding!=='function'||backend?.mode!=='TEST_ONLY'
  ||typeof backend.resolveGrant!=='function'||typeof backend.uploadOriginal!=='function'||typeof backend.readOriginal!=='function')throw Error('CUSTOMER_ADR_TEST_ONLY_NATIVE_BACKEND_REQUIRED');
 const hasPdf=!!binding.pdf_slots,hasDraft=binding.pdf_draft_enabled===true,hasRegistration=!!binding.pdf_registration_sources;
 if(hasPdf!==!!backend.pdfOriginals||hasPdf&&(typeof backend.pdfOriginals.uploadOriginal!=='function'||typeof backend.pdfOriginals.readOriginal!=='function'))throw Error('CUSTOMER_ADR_PDF_NATIVE_BACKEND_REQUIRED');
 if(hasDraft!==(typeof backend.pdfOriginals?.draftClaims==='function'))throw Error('CUSTOMER_ADR_PDF_DRAFT_NATIVE_BACKEND_REQUIRED');
 if(hasRegistration!==!!backend.pdfRegistration||hasRegistration&&(typeof backend.pdfRegistration.preflight!=='function'||typeof backend.pdfRegistration.registerOriginal!=='function'||typeof backend.pdfRegistration.listOriginals!=='function'||typeof backend.pdfRegistration.draftClaims!=='function'))throw Error('CUSTOMER_ADR_PDF_REGISTRATION_NATIVE_BACKEND_REQUIRED');
 const grantCheck=(a,g)=>a&&a.issuer===profile.tenantRef.issuer&&a.principal_kind==='HUMAN'&&a.membership_status==='ACTIVE'
  &&isDeepStrictEqual(a.canonical_tenant_ref,profile.tenantRef)&&isDeepStrictEqual(a.membership_ref,profile.membershipRef)
  &&g?.subject===a.subject&&g.organization_id===profile.organizationRef.id&&g.tenant_id===profile.scope.tenant_id
  &&g.source_ref?.id!==binding.route_approval_ref;
 const active=()=>{try{return isDeepStrictEqual(binding,readCurrentBinding())&&date(binding.valid_until)>clock();}catch{return false;}};
 const method=(port,action,pdf=false)=>(async input=>{
  const denied=()=>Object.assign(Error('CUSTOMER_SOURCE_SELECTION_DENIED'),{code:'CUSTOMER_SOURCE_SELECTION_DENIED'});
  const assertCurrent=async()=>{
   if(!active()||input.grant?.action!==action||input.grant.organization_id!==profile.organizationRef.id||input.grant.tenant_id!==profile.scope.tenant_id
    ||!customerAdrSourceGatewayRoute(action==='INTAKE_ORIGINAL'||action==='INTAKE_PDF_ORIGINAL'||action==='DRAFT_PDF_CLAIMS'?'POST':'GET',ns+(pdf?'/pdf-originals/':'/originals/')+input.slotId+(action==='DRAFT_PDF_CLAIMS'?'/draft-claims':''),binding,clock))throw denied();
   await input.assertCurrent();
   if(!active())throw denied();
  };
  await assertCurrent();return (pdf?backend.pdfOriginals:backend)[port]({...input,assertCurrent});
 });
 const registrationMethod=(name,method,action)=>(async input=>{
  const denied=()=>Object.assign(Error('CUSTOMER_SOURCE_SELECTION_DENIED'),{code:'CUSTOMER_SOURCE_SELECTION_DENIED'});
  const path=name==='draftClaims'?ns+'/pdf-registered-originals/'+input.slotId+'/draft-claims':name==='listOriginals'?ns+'/pdf-registered-originals':name==='registerOriginal'?ns+'/pdf-registrations/'+input.sourceSelection:ns+'/pdf-registration-admission';
  const selected=()=>name==='draftClaims'?/^private-pdf-[a-f0-9]{64}$/.test(input.slotId):binding.pdf_registration_sources?.some(x=>x.selectionId===input.sourceSelection);
  const assertCurrent=async()=>{if(!active()||input.grant?.action!==action||input.grant.organization_id!==profile.organizationRef.id||input.grant.tenant_id!==profile.scope.tenant_id||!selected()||!customerAdrSourceGatewayRoute(method,path,binding,clock))throw denied();await input.assertCurrent();if(!active())throw denied();};
  await assertCurrent();return backend.pdfRegistration[name]({...input,assertCurrent});
 });
 return Object.freeze({mode:'TEST_ONLY',async resolveGrant({assertion,action}){
  if(!active())return null;
  const grant=await backend.resolveGrant({assertion,action});
  return active()&&grantCheck(assertion,grant)?grant:null;
 },uploadOriginal:method('uploadOriginal','INTAKE_ORIGINAL'),readOriginal:method('readOriginal','READ_ORIGINAL'),...(hasPdf?{pdfOriginals:Object.freeze({field_id:binding.field_id,slots:binding.pdf_slots,uploadOriginal:method('uploadOriginal','INTAKE_PDF_ORIGINAL',true),readOriginal:method('readOriginal','READ_PDF_ORIGINAL',true),...(hasDraft?{draftClaims:method('draftClaims','DRAFT_PDF_CLAIMS',true)}:{})})}:{}),...(hasRegistration?{pdfRegistration:Object.freeze({field_id:binding.field_id,sources:binding.pdf_registration_sources,preflight:registrationMethod('preflight','GET','REGISTER_PDF_ORIGINAL'),registerOriginal:registrationMethod('registerOriginal','POST','REGISTER_PDF_ORIGINAL'),listOriginals:registrationMethod('listOriginals','GET','READ_PDF_ORIGINAL'),draftClaims:registrationMethod('draftClaims','POST','DRAFT_PDF_CLAIMS')})}:{})});
}

// Share the same live owner route opt-in with the native custody runtime.
// A trusted executable host opens the native runtime using this exact route
// and assertRouteAdmission. Both manager and independently logged-in
// reviewer then reject a removed/replaced field, changed approval, source
// selection, expiry or owner-policy/identity path. This is transport and
// scope admission only; native source, role and use grants remain required.
export function createCustomerAdrNativeRouteGuardV1({config,profile,readConfig=()=>config,readPolicy,clock=Date.now}={}){
 if(typeof readPolicy!=='function'||typeof readConfig!=='function'||typeof clock!=='function'||!profile)
  throw Error('CUSTOMER_ADR_NATIVE_ROUTE_GUARD_REQUIRED');
 const initial=customerAdrLocalGatewayBinding(config,profile,readPolicy(),clock);
 if(!initial)throw Error('CUSTOMER_ADR_NATIVE_ROUTE_GUARD_REQUIRES_OPT_IN');
 const identityPaths=Object.freeze({subject:config.subject,ownerPolicy:config.ownerPolicy,fdwKit:config.fdwKit});
 const target=Object.freeze({mode:'TEST_ONLY',fieldId:initial.field_id,approvalRef:initial.route_approval_ref,validUntil:initial.valid_until,
  structuredSlots:Object.freeze([...initial.slots]),pdfSlots:Object.freeze(initial.pdf_slots?.map(x=>x.slotId)??[]),
  sourceSelections:Object.freeze(initial.pdf_registration_sources?.map(x=>x.selectionId)??[])});
 const readCurrentBinding=()=>{
  const currentConfig=readConfig();
  if(!currentConfig||currentConfig.subject!==identityPaths.subject||currentConfig.ownerPolicy!==identityPaths.ownerPolicy||currentConfig.fdwKit!==identityPaths.fdwKit)
   throw Error('CUSTOMER_ADR_NATIVE_ROUTE_GUARD_IDENTITY_PATH_CHANGED');
  return customerAdrLocalGatewayBinding(currentConfig,profile,readPolicy(),clock);
 };
 function assertRouteAdmission(candidate){
  try{return isDeepStrictEqual(candidate,target)&&isDeepStrictEqual(initial,readCurrentBinding())&&date(initial.valid_until)>clock();}
  catch{return false;}
 }
 if(!assertRouteAdmission(target))throw Error('CUSTOMER_ADR_NATIVE_ROUTE_GUARD_NOT_CURRENT');
 return Object.freeze({binding:initial,route:target,readCurrentBinding,assertRouteAdmission});
}

// Composition seam for the existing Manager launch lifecycle. An executable
// host must supply the native provider directly; no path/URL loaded from cfg
// and no caller-supplied fallback. The route edge and provider are all-or-none.
export function prepareCustomerAdrManagerEntry({config,profile,readConfig=()=>config,readPolicy,backend,clock=Date.now}={}){
 const optedIn=config?.r2CustomerAdrSourceGateway!==undefined;
 if(!optedIn){
  if(backend!==undefined)throw Error('CUSTOMER_ADR_MANAGER_ENTRY_OPT_IN_REQUIRED');
  return Object.freeze({routeAllowed:()=>false,customerAdrSources:undefined});
 }
 if(typeof readPolicy!=='function')throw Error('CUSTOMER_ADR_MANAGER_ENTRY_POLICY_REQUIRED');
 const guard=createCustomerAdrNativeRouteGuardV1({config,profile,readConfig,readPolicy,clock});
 const binding=guard.binding,readCurrentBinding=guard.readCurrentBinding;
 const customerAdrSources=composeCustomerAdrLocalAdmission({binding,profile,readCurrentBinding,backend,clock});
 return Object.freeze({
  routeAllowed(method,path){
   try{return guard.assertRouteAdmission(guard.route)&&customerAdrSourceGatewayRoute(method,path,binding,clock);}
   catch{return false;}
  },customerAdrSources
 });
}
