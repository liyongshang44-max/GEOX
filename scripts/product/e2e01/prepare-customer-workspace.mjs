// Owner-operated independent customer opening. Reuses the existing local Keycloak
// and writes only a fresh customer configuration. Never starts or replaces services.
import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {issuer,customerWorkspaceProfile} from './contract.mjs';
const argv=process.argv.slice(2),open=argv[0]==='--open';if(open)argv.shift();
const [existingConfig,outDir,identity,farmName,expiresAt,approvalRef,actions,...rest]=argv;
if(rest.length||![existingConfig,outDir,identity,farmName,expiresAt,approvalRef,actions].every(Boolean))throw Error('USAGE: node prepare-customer-workspace.mjs [--open] existing-config.json new-directory actual-subject-or-new-username "farm name" expires-at-UTC owner-approval-ref comma-separated-approved-field-actions');
const original=JSON.parse(readFileSync(resolve(existingConfig),'utf8')),out=resolve(outDir);
if(existsSync(out)||original.customerWorkspace!==undefined||original.subject===identity||!original.fdwKit||!original.migrationSubject||!original.migrationSource||!original.migrationPhysical)throw Error('CUSTOMER_PREPARATION_INPUT_INVALID');
const policyFor=subject=>({schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:farmName,revision:1,status:'ACTIVE',create_status:'ACTIVE',field_grants:actions.split(','),approval_ref:approvalRef,expires_at:expiresAt});
const validate=subject=>{const policy=policyFor(subject),profile=customerWorkspaceProfile(policy,subject);if(!policy.field_grants.includes('READ_FIELD_GEOMETRY')||Date.parse(expiresAt)<=Date.now())throw Error('CUSTOMER_APPROVAL_INVALID');return {policy,profile};};
const writeConfig=subject=>{
 const {policy,profile}=validate(subject);
 const config={fdwKit:original.fdwKit,ownerPolicy:join(out,'owner-land-grants.json'),subject,writeAdmitted:true,pgContainerId:original.pgContainerId,migrationSubject:original.migrationSubject,migrationSource:original.migrationSource,migrationPhysical:original.migrationPhysical,r2DecisionWorkbench:'TEST_ONLY',customerWorkspace:'TEST_ONLY'};
 writeFileSync(config.ownerPolicy,JSON.stringify(policy,null,2)+'\n',{flag:'wx',mode:0o600});
 writeFileSync(join(out,'config.json'),JSON.stringify(config,null,2)+'\n',{flag:'wx',mode:0o600});
 return {test_only:true,production_hold:true,farm_name:profile.farm_name,required_keycloak_group:profile.requiredGroup,field_id:profile.field_id,scope:profile.scope,config_path:join(out,'config.json'),expires_at:policy.expires_at,service_started:false,database_written:false};
};
if(!open){
 validate(identity);mkdirSync(out);
 console.log(JSON.stringify({status:'PREPARED_NOT_INSTALLED',...writeConfig(identity),actual_identity_and_membership_verified:false}));
}else{
 // Explicit owner administrative opening, local FDW realm only. Credentials are
 // supplied locally in environment, never accepted as command-line arguments.
 if(!/^geox-customer-[a-z0-9][a-z0-9-]{2,48}$/.test(identity))throw Error('CUSTOMER_NEW_USERNAME_REQUIRED');
 validate('00000000-0000-4000-8000-000000000001');
 const adminUser=process.env.GEOX_FDW_ADMIN_USERNAME,adminPassword=process.env.GEOX_FDW_ADMIN_PASSWORD,tempPassword=process.env.GEOX_CUSTOMER_TEMP_PASSWORD;
 if(!adminUser||!adminPassword||!tempPassword||tempPassword.length<12||tempPassword===adminPassword)throw Error('CUSTOMER_LOCAL_ADMIN_OR_TEMP_PASSWORD_REQUIRED');
 // Keep existing TLS verification (NODE_EXTRA_CA_CERTS from the FDW kit).
 const origin=new URL(issuer).origin,adminBase=origin+'/admin/realms/fdw-local';
 const opts={redirect:'error',signal:AbortSignal.timeout(10000)};
 const tokenResponse=await fetch(origin+'/realms/master/protocol/openid-connect/token',{...opts,method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'password',client_id:'admin-cli',username:adminUser,password:adminPassword})});
 if(!tokenResponse.ok)throw Error('FDW_ADMIN_LOGIN_DENIED_'+tokenResponse.status);
 const token=(await tokenResponse.json()).access_token;if(typeof token!=='string'||!token)throw Error('FDW_ADMIN_TOKEN_MISSING');
 const request=async(method,tail,body,expected)=>{
  const response=await fetch(adminBase+tail,{...opts,signal:AbortSignal.timeout(10000),method,headers:{authorization:'Bearer '+token,accept:'application/json',...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(response.status!==expected)throw Error('FDW_ADMIN_'+method+'_'+expected+'_GOT_'+response.status);
  return response;
 };
 const json=async tail=>(await request('GET',tail,undefined,200)).json();
 const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
 const locationId=response=>{const raw=response.headers.get('location');if(!raw)throw Error('FDW_ADMIN_CREATE_ID_MISSING');const u=new URL(raw,origin);if(u.origin!==origin||!u.pathname.startsWith('/admin/realms/fdw-local/'))throw Error('FDW_ADMIN_LOCATION_INVALID');const value=u.pathname.split('/').pop();if(!uuid.test(value))throw Error('FDW_ADMIN_CREATE_ID_INVALID');return value;};
 const matches=await json('/users?exact=true&username='+encodeURIComponent(identity));
 if(!Array.isArray(matches)||matches.length)throw Error('CUSTOMER_USERNAME_ALREADY_EXISTS_OR_UNKNOWN');
 mkdirSync(out);
 const receipt={status:'OPENING_STARTED',test_only:true,production_hold:true,username:identity,farm_name:farmName,subject:null,group_id:null,actual_identity_and_membership_verified:false,service_started:false,database_written:false};
 const receiptPath=join(out,'OPENING.json');
 const save=()=>writeFileSync(receiptPath,JSON.stringify(receipt,null,2)+'\n',{mode:0o600});
 save();
 try{
  // Leave the identity disabled until membership and local config are verified.
  const created=await request('POST','/users',{username:identity,enabled:false,credentials:[{type:'password',value:tempPassword,temporary:true}],requiredActions:['UPDATE_PASSWORD']},201);
  receipt.subject=locationId(created);receipt.status='DISABLED_USER_CREATED';save();
  if(receipt.subject===original.subject)throw Error('CUSTOMER_SUBJECT_COLLISION');
  const userPath='/users/'+receipt.subject,createdUser=await json(userPath);
  if(createdUser.id!==receipt.subject||createdUser.username!==identity||createdUser.enabled!==false)throw Error('CUSTOMER_DISABLED_USER_READBACK_INVALID');
  const {profile}=validate(receipt.subject),groupName=profile.requiredGroup.slice(1);
  const groups=await json('/groups?exact=true&search='+encodeURIComponent(groupName));
  if(!Array.isArray(groups)||groups.length)throw Error('CUSTOMER_GROUP_ALREADY_EXISTS_OR_UNKNOWN');
  receipt.group_id=locationId(await request('POST','/groups',{name:groupName},201));receipt.status='GROUP_CREATED';save();
  const group=await json('/groups/'+receipt.group_id);
  if(group.id!==receipt.group_id||group.path!==profile.requiredGroup)throw Error('CUSTOMER_GROUP_READBACK_INVALID');
  await request('PUT',userPath+'/groups/'+receipt.group_id,undefined,204);
  const membership=await json(userPath+'/groups');
  if(!Array.isArray(membership)||membership.length!==1||membership[0].id!==receipt.group_id||membership[0].path!==profile.requiredGroup)throw Error('CUSTOMER_MEMBERSHIP_READBACK_INVALID');
  receipt.status='MEMBERSHIP_VERIFIED';save();
  Object.assign(receipt,writeConfig(receipt.subject));receipt.status='CONFIG_PREPARED_USER_DISABLED';save();
  await request('PUT',userPath,{...createdUser,enabled:true},204);
  const finalUser=await json(userPath),finalGroups=await json(userPath+'/groups');
  if(finalUser.id!==receipt.subject||finalUser.username!==identity||finalUser.enabled!==true||!Array.isArray(finalGroups)||finalGroups.length!==1||finalGroups[0].id!==receipt.group_id||finalGroups[0].path!==profile.requiredGroup)throw Error('CUSTOMER_FINAL_READBACK_INVALID');
  receipt.status='ACCOUNT_AND_MEMBERSHIP_OPENED_CONFIG_PREPARED';receipt.actual_identity_and_membership_verified=true;save();console.log(JSON.stringify(receipt));
 }catch(e){
  // Unknown outcomes are deliberately not retried or destructively rolled back.
  // The owner can read the exact username and journal before deciding recovery.
  receipt.last_confirmed_status=receipt.status;receipt.status='HOLD_READ_BACK_EXISTING_ATTEMPT';receipt.error=typeof e?.message==='string'&&/^[A-Z0-9_]+$/.test(e.message)?e.message:'CUSTOMER_OPENING_OPERATION_FAILED';save();
  console.error(JSON.stringify(receipt));process.exitCode=2;
 }
}
