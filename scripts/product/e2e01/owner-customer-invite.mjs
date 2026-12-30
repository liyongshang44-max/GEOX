// TEST_ONLY local Owner-operated invitation. This is an interaction layer over
// the existing opening command, not a registration endpoint or a new role.
import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual,createHash} from 'node:crypto';
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {prepareCustomerWorkspaceV1} from './prepare-customer-workspace.mjs';

const digest=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const html=`<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GEOX 客户邀请</title><link rel="stylesheet" href="/invite.css"><main><h1>客户邀请</h1><p>仅供已授权的本机 Owner 操作。TEST_ONLY，不开放自助注册。</p><section><h2>本次已批准范围</h2><pre id="scope">正在核对…</pre></section><form><label>客户登录名<input name="username" required pattern="geox-customer-[a-z0-9][a-z0-9-]{2,48}" placeholder="geox-customer-..."></label><label>农场名称<input name="farmName" maxlength="120" required></label><label><input type="checkbox" name="confirm" required>我确认本次邀请在上述已批准范围内</label><button type="submit" disabled>开通客户</button></form><p>初始密码由已授权的本机管理员环境提供；本页不读取或显示密码。开通后仍需原客户环境部署及首次登录。</p><button id="verify" disabled>只读核对本次开通</button><pre id="result" role="status" aria-live="polite"></pre></main><script src="/invite.js" defer></script></html>`;
const css=`body{font:16px system-ui,sans-serif;background:#f4f7f3;color:#173020;margin:0}main{max-width:620px;margin:2rem auto;padding:1.25rem}section,form{background:white;padding:1.2rem;border:1px solid #c6d8c8;border-radius:12px;margin:1rem 0}h1{font-size:1.8rem}h2{font-size:1rem}label{display:block;margin:.85rem 0}input:not([type=checkbox]){display:block;padding:.65rem;width:95%;margin-top:.3rem;border:1px solid #748678;border-radius:6px}button{padding:.65rem 1rem;border:0;border-radius:6px;background:#236249;color:white;font:inherit}button:disabled{opacity:.5}pre{white-space:pre-wrap;overflow-wrap:anywhere}`;
const client=`(()=>{const cap=location.hash.slice(1);history.replaceState(null,'',location.pathname);const form=document.querySelector('form'),submit=form.querySelector('button'),verify=document.querySelector('#verify'),scope=document.querySelector('#scope'),result=document.querySelector('#result');const show=(x)=>{result.textContent=JSON.stringify(x,null,2)};const call=async(path,body)=>{const r=await fetch(path,{method:body?'POST':'GET',headers:{'x-geox-owner-capability':cap,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return r.json();};let accepted=false;call('/scope').then(x=>{scope.textContent=x.ok?JSON.stringify(x.scope,null,2):'没有有效的本机操作许可，请重新启动邀请工具。';submit.disabled=!x.ok;}).catch(()=>{scope.textContent='无法核对邀请范围';});form.addEventListener('submit',async e=>{e.preventDefault();if(accepted)return;submit.disabled=true;const d=new FormData(form);try{const x=await call('/open',{username:d.get('username'),farmName:d.get('farmName'),confirm:d.get('confirm')==='on'});show(x);accepted=x.attempted===true;verify.disabled=!accepted;if(!accepted)submit.disabled=false;}catch{accepted=true;verify.disabled=false;show({status:'结果不明，请只读核对，不要重复开户'});}});verify.addEventListener('click',async()=>{verify.disabled=true;try{show(await call('/verify',{}));}catch{show({status:'核对失败，请沿原恢复流程处理'});}finally{verify.disabled=false;}});})();`;

// A trusted local proprietor can submit an already approved independent
// invitation directly, without a browser, CLI subprocess, new role or service.
// The request contains only identity/farm data. The independently controlled
// live approval port pins authority, exact source config and one destination.
const key=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const requestKeys=['request_id','username','farmName'];
const approvalKeys=['schema','mode','status','request_id','username','farm_name','approval_ref','expires_at','field_actions','existing_config_sha256','farm_layout_sha256','output_directory_sha256','production_hold','physical_execution'];
const hashText=x=>createHash('sha256').update(x).digest('hex');
const validRequest=x=>exact(x,requestKeys)&&key(x.request_id)&&typeof x.username==='string'&&/^geox-customer-[a-z0-9][a-z0-9-]{2,48}$/.test(x.username)&&typeof x.farmName==='string'&&x.farmName===x.farmName.trim()&&x.farmName.length>0&&x.farmName.length<=120&&!/[\x00-\x1f]/.test(x.farmName);
export function createOwnerApprovedCustomerProvisionerV1({existingConfig,outputDirectory,layoutPath=null,readApproval,env=process.env}){
 if(typeof readApproval!=='function'||env.NODE_EXTRA_CA_CERTS!==process.env.NODE_EXTRA_CA_CERTS||(env.NODE_TLS_REJECT_UNAUTHORIZED==='0'||process.env.NODE_TLS_REJECT_UNAUTHORIZED==='0'))throw Error('OWNER_TRUSTED_PROVISIONER_REQUIRED');
 const config=realpathSync(existingConfig),target=resolve(outputDirectory),root=realpathSync(dirname(target)),out=join(root,basename(target)),layout=layoutPath?realpathSync(layoutPath):null;
 if(!statSync(root).isDirectory()||!env.GEOX_FDW_ADMIN_USERNAME||!env.GEOX_FDW_ADMIN_PASSWORD)throw Error('OWNER_LOCAL_INVITE_INPUT_REQUIRED');
 const configHash=digest(config),layoutHash=layout?digest(layout):null,outputHash=hashText(out);
 const readCurrent=(r)=>{
  if(!validRequest(r))return null;
  const live=readApproval(r.request_id);
  if(!exact(live,approvalKeys)||live.schema!=='geox.local-owner-customer-invitation.v1'||live.mode!=='TEST_ONLY'||live.status!=='ACTIVE'||live.production_hold!==true||live.physical_execution!==false||
   live.request_id!==r.request_id||live.username!==r.username||live.farm_name!==r.farmName||!key(live.approval_ref)||!Number.isFinite(Date.parse(live.expires_at))||Date.parse(live.expires_at)<=Date.now()||
   !Array.isArray(live.field_actions)||!live.field_actions.includes('READ_FIELD_GEOMETRY')||!live.field_actions.every(key)||new Set(live.field_actions).size!==live.field_actions.length||
   live.existing_config_sha256!==configHash||live.farm_layout_sha256!==layoutHash||live.output_directory_sha256!==outputHash||digest(config)!==configHash||(layout&&digest(layout)!==layoutHash))return null;
  return structuredClone(live);
 };
 let attempted=false,active=false,requestPin=null;
 async function run(request,verify){
  if(active)throw Error('OWNER_INVITATION_BUSY');
  const r=structuredClone(request),approval=readCurrent(r);
  if(!approval)throw Error('OWNER_PROVISIONING_APPROVAL_NOT_CURRENT');
  if(!verify&&attempted)throw Error('OWNER_INVITATION_ALREADY_ATTEMPTED');
  if(requestPin&&!isDeepStrictEqual(requestPin,r))throw Error('OWNER_INVITATION_REQUEST_CHANGED');
  if(!verify&&(!env.GEOX_CUSTOMER_TEMP_PASSWORD||env.GEOX_CUSTOMER_TEMP_PASSWORD.length<12||env.GEOX_CUSTOMER_TEMP_PASSWORD===env.GEOX_FDW_ADMIN_PASSWORD))throw Error('OWNER_LOCAL_INVITE_INPUT_REQUIRED');
  active=true;attempted=true;requestPin=r;
  const assertCurrent=()=>{try{return isDeepStrictEqual(readCurrent(r),approval);}catch{return false;}};
  try{return await prepareCustomerWorkspaceV1({mode:verify?'--verify-open':'--open',existingConfig:config,outDir:out,identity:r.username,farmName:r.farmName,openingRequestId:r.request_id,
   approvalRef:approval.approval_ref,expiresAt:approval.expires_at,actions:approval.field_actions.join(','),layoutPath:layout,env,assertCurrent});}
  finally{active=false;}
 }
 return {open:r=>run(r,false),verify:r=>run(r,true)};
}
export async function startOwnerCustomerInvite({existingConfig,outputDirectory,approvalRef,expiresAt,actions,layoutPath=null,env=process.env}){
 const config=realpathSync(existingConfig),target=resolve(outputDirectory),root=realpathSync(dirname(target)),out=join(root,basename(target)),layout=layoutPath?realpathSync(layoutPath):null;
 if(!statSync(root).isDirectory()||!env.GEOX_FDW_ADMIN_USERNAME||!env.GEOX_FDW_ADMIN_PASSWORD||!env.GEOX_CUSTOMER_TEMP_PASSWORD||env.GEOX_CUSTOMER_TEMP_PASSWORD.length<12||env.GEOX_CUSTOMER_TEMP_PASSWORD===env.GEOX_FDW_ADMIN_PASSWORD)throw Error('OWNER_LOCAL_INVITE_INPUT_REQUIRED');
 if(typeof approvalRef!=='string'||!approvalRef.trim()||typeof actions!=='string'||!actions.split(',').includes('READ_FIELD_GEOMETRY')||!Number.isFinite(Date.parse(expiresAt))||Date.parse(expiresAt)<=Date.now())throw Error('OWNER_LOCAL_INVITE_APPROVAL_REQUIRED');
 const configHash=digest(config),layoutHash=layout?digest(layout):null;
 const token=randomBytes(32).toString('hex'),expected=Buffer.from(token);let attempt=null,busy=false;
 const scope={approval_ref:approvalRef,expires_at:expiresAt,field_actions:actions.split(','),approved_farm_layout:!!layout,test_only:true,production_hold:true};
 let permit=null;
 const provisioner=createOwnerApprovedCustomerProvisionerV1({existingConfig:config,outputDirectory:out,layoutPath:layout,env,readApproval:id=>permit?.request_id===id?permit:null});
 async function invoke(mode){
  try{
   const value=await (mode==='--open'?provisioner.open(attempt):provisioner.verify(attempt)),raw=value.receipt;
   const result={status:typeof raw?.status==='string'&&/^[A-Z0-9_]+$/.test(raw.status)?raw.status:'HOLD_READ_BACK_EXISTING_ATTEMPT',exit_code:value.exitCode,test_only:true,production_hold:true};
   for(const key of ['actual_identity_and_membership_verified','account_enabled','configuration_verified','service_started','database_written'])if(typeof raw?.[key]==='boolean')result[key]=raw[key];
   return result;
  }catch{return {status:'HOLD_READ_BACK_EXISTING_ATTEMPT',exit_code:1,test_only:true,production_hold:true};}
 }
 const server=createServer(async(req,res)=>{
  const send=(status,body,type='application/json; charset=utf-8')=>{res.writeHead(status,{'content-type':type,'cache-control':'no-store','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",'referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-frame-options':'DENY'});res.end(type.startsWith('application/json')?JSON.stringify(body):body);};
  const origin='http://127.0.0.1:'+server.address().port;
  if(req.headers.host!==origin.slice(7)||req.socket.remoteAddress!=='127.0.0.1')return send(403,{status:'LOCAL_OWNER_ONLY'});
  if(req.method==='GET'&&req.url==='/')return send(200,html,'text/html; charset=utf-8');
  if(req.method==='GET'&&req.url==='/invite.css')return send(200,css,'text/css; charset=utf-8');
  if(req.method==='GET'&&req.url==='/invite.js')return send(200,client,'text/javascript; charset=utf-8');
  const cap=Buffer.from(String(req.headers['x-geox-owner-capability']??''));if(cap.length!==expected.length||!timingSafeEqual(cap,expected))return send(403,{status:'LOCAL_OWNER_CAPABILITY_REQUIRED'});
  if(req.method==='GET'&&req.url==='/scope')return send(200,{ok:true,scope});
  if(req.method!=='POST'||!['/open','/verify'].includes(req.url))return send(404,{status:'NOT_FOUND'});
  if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,{status:'LOCAL_OWNER_ORIGIN_REQUIRED'});
  let body,size=0;try{const chunks=[];for await(const b of req){size+=b.length;if(size>4096){send(413,{status:'BODY_TOO_LARGE'});return;}chunks.push(b);}body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(400,{status:'INVALID_REQUEST'});}
  if(!body||typeof body!=='object'||Array.isArray(body))return send(400,{status:'INVALID_REQUEST'});
  if(busy)return send(409,{status:'OWNER_INVITATION_BUSY',attempted:!!attempt});
  try{if(digest(config)!==configHash||(layout&&digest(layout)!==layoutHash)||Date.parse(expiresAt)<=Date.now())return send(409,{status:'OWNER_APPROVAL_OR_CONFIG_CHANGED',attempted:!!attempt});}catch{return send(409,{status:'OWNER_APPROVAL_OR_CONFIG_UNAVAILABLE',attempted:!!attempt});}
  if(req.url==='/open'){
   if(attempt)return send(409,{status:'OWNER_INVITATION_ALREADY_ATTEMPTED',attempted:true});
   if(Object.keys(body).sort().join(',')!=='confirm,farmName,username'||body.confirm!==true||typeof body.username!=='string'||!/^geox-customer-[a-z0-9][a-z0-9-]{2,48}$/.test(body.username)||typeof body.farmName!=='string'||body.farmName.trim().length<1||body.farmName.length>120)return send(400,{status:'INVALID_OWNER_INVITATION',attempted:false});
   attempt={request_id:'owner-invite-'+randomBytes(16).toString('hex'),username:body.username,farmName:body.farmName.trim()};
   // The existing local Owner confirms one exact invitation under startup
   // authority. Browser input cannot select entitlement, paths or expiry.
   permit={schema:'geox.local-owner-customer-invitation.v1',mode:'TEST_ONLY',status:'ACTIVE',request_id:attempt.request_id,username:attempt.username,farm_name:attempt.farmName,
    approval_ref:approvalRef,expires_at:expiresAt,field_actions:actions.split(','),existing_config_sha256:configHash,farm_layout_sha256:layoutHash,output_directory_sha256:hashText(out),production_hold:true,physical_execution:false};
  }else if(!attempt||Object.keys(body).length)return send(400,{status:'NO_EXACT_OPENING_ATTEMPT',attempted:!!attempt});
  busy=true;try{const value=await invoke(req.url==='/open'?'--open':'--verify-open');send(value.exit_code===0?200:409,{...value,attempted:true});}catch{send(409,{status:'HOLD_READ_BACK_EXISTING_ATTEMPT',attempted:true,test_only:true,production_hold:true});}finally{busy=false;}
 });
 await new Promise((ok,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',ok);});
 return {server,url:'http://127.0.0.1:'+server.address().port+'/#'+token};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [existingConfig,outputDirectory,approvalRef,expiresAt,actions,...rest]=process.argv.slice(2);const layoutPath=rest.length===2&&rest[0]==='--farm-layout'?rest[1]:null;
 if(![existingConfig,outputDirectory,approvalRef,expiresAt,actions].every(Boolean)||rest.length&&!layoutPath)throw Error('USAGE: node owner-customer-invite.mjs existing-config.json fresh-customer-directory approved-reference expires-at-UTC comma-separated-approved-actions [--farm-layout approved-layout.json]');
 const {url}=await startOwnerCustomerInvite({existingConfig,outputDirectory,approvalRef,expiresAt,actions,layoutPath});
 console.log('TEST_ONLY 本机 Owner 邀请页面（私有操作链接，勿分享）：'+url);
}
