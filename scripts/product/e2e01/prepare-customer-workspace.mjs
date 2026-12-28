// Owner-operated independent customer opening. Reuses the existing local Keycloak
// and writes only a fresh customer configuration. Never starts or replaces services.
import {readFileSync,mkdirSync,writeFileSync,existsSync,renameSync,rmSync} from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {issuer,customerWorkspaceProfile,hash} from './contract.mjs';
// Trusted in-process provisioner and legacy owner CLI share this exact opening.
// Callers must already hold their own admin authority. No manager route calls it.
export async function prepareCustomerWorkspaceV1({mode,existingConfig,outDir,identity,farmName,expiresAt,approvalRef,actions,layoutPath=null,openingRequestId=null,env=process.env,assertCurrent}){
 const open=mode==='--open',verify=mode==='--verify-open';
 if(typeof assertCurrent!=='function'||![null,'--open','--verify-open'].includes(mode)||![existingConfig,outDir,identity,farmName,expiresAt,approvalRef,actions].every(Boolean)||
  openingRequestId!==null&&(!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(openingRequestId)||!open&&!verify))throw Error('CUSTOMER_PREPARATION_INPUT_INVALID');
 const check=()=>{if(!Number.isFinite(Date.parse(expiresAt))||Date.parse(expiresAt)<=Date.now())throw Error('CUSTOMER_APPROVAL_INVALID');if(assertCurrent()!==true)throw Error('CUSTOMER_PROVISIONING_APPROVAL_NOT_CURRENT');};
 check();
const original=JSON.parse(readFileSync(resolve(existingConfig),'utf8')),out=resolve(outDir);
if(existsSync(out)!==verify||original.customerWorkspace!==undefined||original.subject===identity||!original.fdwKit||!original.migrationSubject||!original.migrationSource||!original.migrationPhysical)throw Error('CUSTOMER_PREPARATION_INPUT_INVALID');
const layoutBytes=layoutPath?readFileSync(resolve(layoutPath)):null;
if(layoutBytes&&(!layoutBytes.length||layoutBytes.length>65536))throw Error('CUSTOMER_FARM_LAYOUT_INVALID');
const layout=layoutBytes?JSON.parse(layoutBytes.toString('utf8')):null;
if(layoutBytes&&(!layout||typeof layout!=='object'||Array.isArray(layout)))throw Error('CUSTOMER_FARM_LAYOUT_INVALID');
const layoutSha=layoutBytes?createHash('sha256').update(layoutBytes).digest('hex'):null;
const exactKeys=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
// Reuse existing explicitly approved policy sections. Symbolic new field
// slots are resolved only after the exact independent Keycloak subject exists.
// No existing field, actual stock, source credential, document or season is
// copied into the customer. A layout is not a field registration or deployment.
function bindLayout(policy,template){
 if(!exactKeys(template,['r2_farm_scope','r2_independent_farm_setup','r2_additional_field_reads']))throw Error('CUSTOMER_FARM_LAYOUT_INVALID');
 const profile=customerWorkspaceProfile(policy,policy.subject),anchor=profile.field_id,second='field_customer_'+hash('geox.customer.secondary.v1|'+anchor.slice('field_customer_'.length)).slice(0,32);
 const f=template.r2_farm_scope,g=template.r2_independent_farm_setup,rows=template.r2_additional_field_reads;
 if(!Array.isArray(f?.field_ids)||f.field_ids.length!==2||f.field_ids[0]!=='PRIMARY'||f.field_ids[1]!=='SECONDARY'||!Array.isArray(rows)||rows.length<1||rows.length>18)throw Error('CUSTOMER_FARM_LAYOUT_INVALID');
 if(!Array.isArray(g?.actions)||g.actions.some(a=>!['READ_SETUP','CONFIRM_FARM_DIRECTORY'].includes(a))||!g.actions.includes('CONFIRM_FARM_DIRECTORY'))throw Error('CUSTOMER_FARM_LAYOUT_SCOPE_INVALID');
 const allowed=new Set(['field_id','farm_id','status','approval_ref','valid_until','registration','boundary_write','plan_write','first_season_write','work_access','operating_write','science_access','resource_access','measure_write','soil_access']);
 const slots=new Set();
 const extra=rows.map(row=>{
  if(!row||Object.keys(row).some(k=>!allowed.has(k))||!/^FIELD_(?:[3-9]|1[0-9]|20)$/.test(row.field_id??'')||slots.has(row.field_id)||row.farm_id!==f.farm_id)throw Error('CUSTOMER_FARM_LAYOUT_SCOPE_INVALID');
  const requires={boundary_write:['UPDATE_FIELD'],plan_write:['WRITE_FIELD_PROGRAM'],first_season_write:['WRITE_FIELD_PROGRAM','CREATE_PLANNED_SEASON'],work_access:['READ_FIELD_WORK_RECORD','WRITE_FIELD_WORK_RECORD'],operating_write:['WRITE_FIELD_PROGRAM'],science_access:['READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS'],resource_access:['READ_SHARED_RESOURCES','WRITE_SHARED_RESOURCES'],measure_write:['WRITE_FIELD_PROGRAM','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS'],soil_access:['READ_SOIL_DOCUMENT','UPLOAD_SOIL_DOCUMENT','CONFIRM_SOIL_DOCUMENT']};
  for(const [scope,needed] of Object.entries(requires))if(row[scope]?.status==='ACTIVE'&&!needed.every(a=>policy.field_grants.includes(a)))throw Error('CUSTOMER_FARM_LAYOUT_SCOPE_INVALID');
  slots.add(row.field_id);
  const field_id='field_customer_'+hash('geox.customer.new-field-slot.v1|'+policy.subject+'|'+row.field_id).slice(0,32);
  return {...row,field_id};
 });
 return {...policy,r2_farm_scope:{...f,field_ids:[anchor,second]},r2_independent_farm_setup:g,r2_additional_field_reads:extra};
}
const policyFor=subject=>{const p={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:farmName,revision:1,status:'ACTIVE',create_status:'ACTIVE',field_grants:actions.split(','),approval_ref:approvalRef,expires_at:expiresAt};return layout?bindLayout(p,layout):p;};
const validate=subject=>{const policy=policyFor(subject),profile=customerWorkspaceProfile(policy,subject);if(!policy.field_grants.includes('READ_FIELD_GEOMETRY')||Date.parse(expiresAt)<=Date.now())throw Error('CUSTOMER_APPROVAL_INVALID');return {policy,profile};};
const expectedConfig=subject=>{
 const {policy,profile}=validate(subject);
 const config={fdwKit:original.fdwKit,ownerPolicy:join(out,'owner-land-grants.json'),subject,writeAdmitted:true,pgContainerId:original.pgContainerId,migrationSubject:original.migrationSubject,migrationSource:original.migrationSource,migrationPhysical:original.migrationPhysical,r2DecisionWorkbench:'TEST_ONLY',customerWorkspace:'TEST_ONLY'};
 return {policy,profile,config};
};
const readJson=path=>JSON.parse(readFileSync(path,'utf8'));
const assertPreparedConfig=subject=>{
 const {policy,profile,config}=expectedConfig(subject);
 if(!isDeepStrictEqual(readJson(config.ownerPolicy),policy)||!isDeepStrictEqual(readJson(join(out,'config.json')),JSON.parse(JSON.stringify(config))))throw Error('CUSTOMER_PREPARED_CONFIG_MISMATCH');
 return profile;
};
const writeConfig=subject=>{
 check();const {policy,profile,config}=expectedConfig(subject);
 writeFileSync(config.ownerPolicy,JSON.stringify(policy,null,2)+'\n',{flag:'wx',mode:0o600});
 writeFileSync(join(out,'config.json'),JSON.stringify(config,null,2)+'\n',{flag:'wx',mode:0o600});
 return {test_only:true,production_hold:true,farm_name:profile.farm_name,required_keycloak_group:profile.requiredGroup,field_id:profile.field_id,scope:profile.scope,config_path:join(out,'config.json'),expires_at:policy.expires_at,...(layoutSha?{farm_layout_sha256:layoutSha,configured_registration_slots:policy.r2_additional_field_reads.filter(x=>x.status==='ACTIVE'&&x.registration?.status==='ACTIVE').map(x=>x.field_id)}:{}),service_started:false,database_written:false};
};
if(!open&&!verify){
 validate(identity);check();mkdirSync(out);
 return {exitCode:0,receipt:{status:'PREPARED_NOT_INSTALLED',...writeConfig(identity),actual_identity_and_membership_verified:false}};
}else{
 // Explicit owner administrative opening, local FDW realm only. Credentials are
 // supplied locally in environment, never accepted as command-line arguments.
 if(!/^geox-customer-[a-z0-9][a-z0-9-]{2,48}$/.test(identity))throw Error('CUSTOMER_NEW_USERNAME_REQUIRED');
 validate('00000000-0000-4000-8000-000000000001');
 const adminUser=env.GEOX_FDW_ADMIN_USERNAME,adminPassword=env.GEOX_FDW_ADMIN_PASSWORD,tempPassword=env.GEOX_CUSTOMER_TEMP_PASSWORD;
 if(!adminUser||!adminPassword||open&&(!tempPassword||tempPassword.length<12||tempPassword===adminPassword))throw Error('CUSTOMER_LOCAL_ADMIN_OR_TEMP_PASSWORD_REQUIRED');
 // Keep existing TLS verification (NODE_EXTRA_CA_CERTS from the FDW kit).
 const origin=new URL(issuer).origin,adminBase=origin+'/admin/realms/fdw-local';
 const opts={redirect:'error',signal:AbortSignal.timeout(10000)};
 check();const tokenResponse=await fetch(origin+'/realms/master/protocol/openid-connect/token',{...opts,method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'password',client_id:'admin-cli',username:adminUser,password:adminPassword})});
 if(!tokenResponse.ok)throw Error('FDW_ADMIN_LOGIN_DENIED_'+tokenResponse.status);
 const token=(await tokenResponse.json()).access_token;if(typeof token!=='string'||!token)throw Error('FDW_ADMIN_TOKEN_MISSING');
 const request=async(method,tail,body,expected)=>{
  check();if(verify&&method!=='GET')throw Error('CUSTOMER_VERIFY_READ_ONLY');
  const response=await fetch(adminBase+tail,{...opts,signal:AbortSignal.timeout(10000),method,headers:{authorization:'Bearer '+token,accept:'application/json',...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(response.status!==expected)throw Error('FDW_ADMIN_'+method+'_'+expected+'_GOT_'+response.status);
  return response;
 };
 const json=async tail=>(await request('GET',tail,undefined,200)).json();
 const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
 const locationId=(response,collection)=>{const raw=response.headers.get('location');if(!raw)throw Error('FDW_ADMIN_CREATE_ID_MISSING');const u=new URL(raw,origin),prefix='/admin/realms/fdw-local/'+collection+'/';if(u.origin!==origin||u.search||u.hash||!u.pathname.startsWith(prefix))throw Error('FDW_ADMIN_LOCATION_INVALID');const value=u.pathname.slice(prefix.length);if(!uuid.test(value))throw Error('FDW_ADMIN_CREATE_ID_INVALID');return value;};
 const verifyOpening=async(receipt,profile)=>{
  const path='/users/'+receipt.subject,user=await json(path),group=await json('/groups/'+receipt.group_id),memberships=await json(path+'/groups');
  if(user.id!==receipt.subject||user.username!==identity||typeof user.enabled!=='boolean'||group.id!==receipt.group_id||group.path!==profile.requiredGroup||
   !Array.isArray(memberships)||memberships.length!==1||memberships[0].id!==receipt.group_id||memberships[0].path!==profile.requiredGroup)throw Error('CUSTOMER_FINAL_READBACK_INVALID');
  return user.enabled;
 };
 const receiptPath=join(out,'OPENING.json');
 if(verify){
  // Read-only reconciliation for a prepared attempt. Never retry activation or
  // adopt another account found by username after a partially completed open.
  const receipt=readJson(receiptPath),last=receipt.status==='HOLD_READ_BACK_EXISTING_ATTEMPT'?receipt.last_confirmed_status:receipt.status;
  if(receipt.test_only!==true||receipt.production_hold!==true||receipt.username!==identity||receipt.farm_name!==farmName||(receipt.opening_request_id??null)!==openingRequestId||(receipt.farm_layout_sha256??null)!==layoutSha||
    !uuid.test(receipt.subject??'')||receipt.subject===original.subject)throw Error('CUSTOMER_PREPARED_ATTEMPT_REQUIRED');
  const beforeConfig=['DISABLED_USER_CREATED','GROUP_CREATED','MEMBERSHIP_VERIFIED'];
  if(beforeConfig.includes(last)){
   // No complete config to compare yet. Only a journal with the exact
   // matching approval can establish the known disabled subject.
   if(receipt.approval_ref!==approvalRef||receipt.expires_at!==expiresAt||
     (last==='DISABLED_USER_CREATED'?receipt.group_id!==null:!uuid.test(receipt.group_id??'')))throw Error('CUSTOMER_PREPARED_ATTEMPT_REQUIRED');
   const profile=validate(receipt.subject).profile,path='/users/'+receipt.subject,user=await json(path);
   if(user.id!==receipt.subject||user.username!==identity||user.enabled!==false)throw Error('CUSTOMER_DISABLED_USER_READBACK_INVALID');
   const memberships=await json(path+'/groups');
   let linked=false;
   if(!Array.isArray(memberships))throw Error('CUSTOMER_MEMBERSHIP_READBACK_INVALID');
   if(receipt.group_id){
    const group=await json('/groups/'+receipt.group_id);
    if(group.id!==receipt.group_id||group.path!==profile.requiredGroup)throw Error('CUSTOMER_GROUP_READBACK_INVALID');
    linked=memberships.length===1&&memberships[0].id===receipt.group_id&&memberships[0].path===profile.requiredGroup;
   }
   if(!linked&&(memberships.length||last==='MEMBERSHIP_VERIFIED'))throw Error('CUSTOMER_MEMBERSHIP_READBACK_INVALID');
   // A matching account is not approval to complete configuration or to
   // activate it. Report HOLD even if both files happened to be written.
   check();return {exitCode:2,receipt:{status:'ACCOUNT_DISABLED_PREPARATION_INCOMPLETE',last_confirmed_status:last,account_enabled:false,
    actual_identity_and_membership_verified:linked,configuration_verified:false,test_only:true,production_hold:true,service_started:false,database_written:false}};
  }else{
   if(!uuid.test(receipt.group_id??'')||
     !['CONFIG_PREPARED_USER_DISABLED','ACCOUNT_AND_MEMBERSHIP_OPENED_CONFIG_PREPARED'].includes(last))throw Error('CUSTOMER_PREPARED_ATTEMPT_REQUIRED');
  const enabled=await verifyOpening(receipt,assertPreparedConfig(receipt.subject));
  assertPreparedConfig(receipt.subject);
  check();return {exitCode:0,receipt:{status:enabled?'ACCOUNT_ENABLED_MEMBERSHIP_AND_CONFIG_VERIFIED':'ACCOUNT_DISABLED_MEMBERSHIP_AND_CONFIG_VERIFIED',
   test_only:true,production_hold:true,account_enabled:enabled,actual_identity_and_membership_verified:true,service_started:false,database_written:false}};
  }
 }else{
  const matches=await json('/users?exact=true&username='+encodeURIComponent(identity));
  if(!Array.isArray(matches)||matches.length)throw Error('CUSTOMER_USERNAME_ALREADY_EXISTS_OR_UNKNOWN');
  check();mkdirSync(out);
  const receipt={status:'OPENING_STARTED',test_only:true,production_hold:true,username:identity,farm_name:farmName,approval_ref:approvalRef,expires_at:expiresAt,...(openingRequestId?{opening_request_id:openingRequestId}:{}),...(layoutSha?{farm_layout_sha256:layoutSha}:{}),subject:null,group_id:null,actual_identity_and_membership_verified:false,service_started:false,database_written:false};
  const save=()=>{
   const stage=join(out,'.opening-'+randomUUID()+'.tmp');
   try{writeFileSync(stage,JSON.stringify(receipt,null,2)+'\n',{flag:'wx',mode:0o600});renameSync(stage,receiptPath);}
   finally{rmSync(stage,{force:true});}
  };
  save();
  try{
   // Leave the identity disabled until membership and local config are verified.
   const created=await request('POST','/users',{username:identity,enabled:false,credentials:[{type:'password',value:tempPassword,temporary:true}],requiredActions:['UPDATE_PASSWORD']},201);
   receipt.subject=locationId(created,'users');receipt.status='DISABLED_USER_CREATED';save();
   if(receipt.subject===original.subject)throw Error('CUSTOMER_SUBJECT_COLLISION');
   const userPath='/users/'+receipt.subject,createdUser=await json(userPath);
   if(createdUser.id!==receipt.subject||createdUser.username!==identity||createdUser.enabled!==false)throw Error('CUSTOMER_DISABLED_USER_READBACK_INVALID');
   const {profile}=validate(receipt.subject),groupName=profile.requiredGroup.slice(1);
   const groups=await json('/groups?exact=true&search='+encodeURIComponent(groupName));
   if(!Array.isArray(groups)||groups.length)throw Error('CUSTOMER_GROUP_ALREADY_EXISTS_OR_UNKNOWN');
   receipt.group_id=locationId(await request('POST','/groups',{name:groupName},201),'groups');receipt.status='GROUP_CREATED';save();
   const group=await json('/groups/'+receipt.group_id);
   if(group.id!==receipt.group_id||group.path!==profile.requiredGroup)throw Error('CUSTOMER_GROUP_READBACK_INVALID');
   await request('PUT',userPath+'/groups/'+receipt.group_id,undefined,204);
   const membership=await json(userPath+'/groups');
   if(!Array.isArray(membership)||membership.length!==1||membership[0].id!==receipt.group_id||membership[0].path!==profile.requiredGroup)throw Error('CUSTOMER_MEMBERSHIP_READBACK_INVALID');
   receipt.status='MEMBERSHIP_VERIFIED';save();
   Object.assign(receipt,writeConfig(receipt.subject));receipt.status='CONFIG_PREPARED_USER_DISABLED';save();
   assertPreparedConfig(receipt.subject);
   await request('PUT',userPath,{...createdUser,enabled:true},204);
   if(!await verifyOpening(receipt,profile))throw Error('CUSTOMER_FINAL_READBACK_INVALID');
   assertPreparedConfig(receipt.subject);
   check();receipt.status='ACCOUNT_AND_MEMBERSHIP_OPENED_CONFIG_PREPARED';receipt.actual_identity_and_membership_verified=true;save();return {exitCode:0,receipt};
  }catch(e){
   // Unknown outcomes are deliberately not retried or destructively rolled back.
   // The owner can read the exact username and journal before deciding recovery.
   receipt.last_confirmed_status=receipt.status;receipt.status='HOLD_READ_BACK_EXISTING_ATTEMPT';receipt.error=typeof e?.message==='string'&&/^[A-Z0-9_]+$/.test(e.message)?e.message:'CUSTOMER_OPENING_OPERATION_FAILED';save();
   return {exitCode:2,receipt,errorStream:true};
  }
 }
}

}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
const argv=process.argv.slice(2),open=argv[0]==='--open',verify=argv[0]==='--verify-open';if(open||verify)argv.shift();
const [existingConfig,outDir,identity,farmName,expiresAt,approvalRef,actions,...rest]=argv;
const layoutPath=rest.length===2&&rest[0]==='--farm-layout'?rest[1]:null;
if(rest.length&&!layoutPath||![existingConfig,outDir,identity,farmName,expiresAt,approvalRef,actions].every(Boolean))throw Error('USAGE: node prepare-customer-workspace.mjs [--open | --verify-open] existing-config.json new-directory actual-subject-or-new-username "farm name" expires-at-UTC owner-approval-ref comma-separated-approved-field-actions [--farm-layout owner-approved-existing-policy-sections.json]');
 const result=await prepareCustomerWorkspaceV1({mode:open?'--open':verify?'--verify-open':null,existingConfig,outDir,identity,farmName,expiresAt,approvalRef,actions,layoutPath,assertCurrent:()=>true});
 const output=result.errorStream?console.error:console.log;output(JSON.stringify(result.receipt));process.exitCode=result.exitCode;
}
