// Windows current-user DPAPI, one explicit TEST_ONLY cycle. Run from the same
// Windows account. No secrets in arguments, environment, console or GitHub.
import {mkdirSync,readFileSync,writeFileSync,renameSync,openSync,closeSync,unlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {syncDeereOnceV1,target} from './deere-sync-v1.mjs';
const dir=join(homedir(),'GEOX-E2E01-LOCAL','deere-sync-test-only-v1');
const at=n=>join(dir,n),sha=b=>createHash('sha256').update(b).digest('hex');
const atomic=(file,b)=>{const tmp=file+'.'+randomUUID()+'.tmp';try{writeFileSync(tmp,b,{flag:'wx',mode:0o600});renameSync(tmp,file);}finally{if(existsSync(tmp))unlinkSync(tmp);}};
const readJson=f=>JSON.parse(readFileSync(f,'utf8').replace(/^\uFEFF/,''));
const ps=(command,input)=>{const r=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],{input,encoding:'utf8',windowsHide:true,maxBuffer:1024*1024});if(r.status!==0)throw Error('DPAPI_FAILED');return r.stdout.trim();};
const encrypt=s=>ps("$ErrorActionPreference='Stop'; $x=[Console]::In.ReadToEnd(); ConvertFrom-SecureString (ConvertTo-SecureString $x -AsPlainText -Force)",s);
const decrypt=s=>ps("$ErrorActionPreference='Stop'; $x=[Console]::In.ReadToEnd(); $s=ConvertTo-SecureString $x; $b=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); try {[Console]::Write([Runtime.InteropServices.Marshal]::PtrToStringBSTR($b))} finally {[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b)}",s);
const store=c=>atomic(at('credentials.dpapi'),encrypt(JSON.stringify(c)));
const grant=()=>{try{return readJson(at('grant.json'));}catch{return null;}};
if(process.platform!=='win32'){console.error('WINDOWS_DPAPI_REQUIRED');process.exit(2);}
mkdirSync(dir,{recursive:true});mkdirSync(at('objects'),{recursive:true});
// Revocation may occur while the runner holds its exclusive cycle lock.
if(process.argv[2]==='--revoke'){atomic(at('grant.json'),JSON.stringify({...target,active:false,test_only:true,production_hold:true,expires_at:new Date().toISOString()}));console.log('DEERE_LOCAL_GRANT_REVOKED / NO_NETWORK');process.exit(0);}
let lock;try{lock=openSync(at('cycle.lock'),'wx',0o600);}catch{console.error('SYNC_LOCKED_OR_STALE_LOCK');process.exit(2);}
try{
 const mode=process.argv[2];
 if(mode==='--initialize'){
  if(existsSync(at('credentials.dpapi')))throw Error('EXISTING_CREDENTIALS_DO_NOT_OVERWRITE');
  // Read secrets in the local PowerShell console, encrypt immediately.
  console.log('Enter locally, in order: Client ID, Client Secret, Refresh Token. Each entry is masked; press Enter after each.');
  const r=spawnSync('powershell.exe',['-NoProfile','-Command',"$ErrorActionPreference='Stop'; $h=@{}; foreach($k in @('client_id','client_secret','refresh_token')) { $s=Read-Host -Prompt $k -AsSecureString; $b=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); try {$h[$k]=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($b)} finally {[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b)} }; $h|ConvertTo-Json -Compress|ForEach-Object {ConvertFrom-SecureString (ConvertTo-SecureString $_ -AsPlainText -Force)}"],{stdin:'inherit',stdio:['inherit','pipe','inherit'],encoding:'utf8',windowsHide:true});
  if(r.status!==0||!r.stdout.trim())throw Error('CREDENTIAL_INITIALIZATION_FAILED');
  const encrypted=r.stdout.trim().split(/\r?\n/).at(-1);const check=JSON.parse(decrypt(encrypted));
  if(!['client_id','client_secret','refresh_token'].every(k=>typeof check[k]==='string'&&check[k].length>0&&!/\s/.test(check[k])))throw Error('INVALID_CREDENTIAL_INPUT');
  atomic(at('credentials.dpapi'),encrypted);atomic(at('grant.json'),JSON.stringify({...target,active:true,test_only:true,production_hold:true,expires_at:new Date(Date.now()+24*3600000).toISOString()}));
  console.log('DEERE_DPAPI_INITIALIZED / LOCAL_GRANT_24H / NO_NETWORK');
 }else if(mode==='--replace-refresh-token'){
  // Explicit recovery after a rejected refresh; never renew the source grant here.
  const g=grant(),last=readJson(at('last-attempt.json'));
  if(!g||g.active!==true||g.test_only!==true||g.production_hold!==true||g.org_id!==target.org_id||g.field_id!==target.field_id||!Number.isFinite(Date.parse(g.expires_at))||Date.parse(g.expires_at)<=Date.now())throw Error('SOURCE_GRANT_INACTIVE');
  if(last.status!=='REAUTH_REQUIRED'||last.oauth_error!=='invalid_grant'||last.org_id!==target.org_id||last.field_id!==target.field_id||last.test_only!==true||last.production_hold!==true||last.counts?.get!==0)throw Error('REFRESH_RECOVERY_NOT_REQUIRED');
  const old=JSON.parse(decrypt(readFileSync(at('credentials.dpapi'),'utf8')));
  console.log('Enter the NEW Refresh Token from the Refresh Token field, not Access Token. Input is masked.');
  const r=spawnSync('powershell.exe',['-NoProfile','-Command',"$ErrorActionPreference='Stop'; $s=Read-Host -Prompt refresh_token -AsSecureString; ConvertFrom-SecureString $s"],{stdin:'inherit',stdio:['inherit','pipe','inherit'],encoding:'utf8',windowsHide:true});
  if(r.status!==0||!r.stdout.trim())throw Error('CREDENTIAL_INITIALIZATION_FAILED');
  const next=decrypt(r.stdout.trim().split(/\r?\n/).at(-1));
  if(typeof next!=='string'||next.length===0||next.length>16384||/\s/.test(next))throw Error('INVALID_CREDENTIAL_INPUT');
  if(next===old.refresh_token)throw Error('REFRESH_TOKEN_UNCHANGED');
  if(JSON.stringify(grant())!==JSON.stringify(g)||Date.parse(g.expires_at)<=Date.now())throw Error('SOURCE_GRANT_INACTIVE');
  store({...old,refresh_token:next});
  console.log('DEERE_REFRESH_TOKEN_REPLACED / ORIGINAL_GRANT_RETAINED / NO_NETWORK');
 }else if(mode==='--renew-grant'){
  if(!existsSync(at('credentials.dpapi')))throw Error('CREDENTIALS_REQUIRED');
  atomic(at('grant.json'),JSON.stringify({...target,active:true,test_only:true,production_hold:true,expires_at:new Date(Date.now()+24*3600000).toISOString()}));console.log('DEERE_LOCAL_GRANT_RENEWED_24H / NO_NETWORK');
 }else if(mode==='--run'){
  const result=await syncDeereOnceV1({
   readGrant:grant,readState:()=>{
    if(!existsSync(at('state.json')))return null;
    const s=readJson(at('state.json'));if(!Array.isArray(s.hashes)||s.hashes.length>22)throw Error('SYNC_STATE_INVALID');
    for(const h of s.hashes){if(!/^[a-f0-9]{64}$/.test(h.sha256)||sha(readFileSync(join(at('objects'),h.sha256+'.json')))!==h.sha256)throw Error('OBJECT_HASH_MISMATCH');}return s;
   },
   readCredentials:()=>JSON.parse(decrypt(readFileSync(at('credentials.dpapi'),'utf8'))),saveCredentials:store,
   async request(url,init){const res=await fetch(url,{...init,redirect:'manual',signal:AbortSignal.timeout(30000)});const reader=res.body?.getReader();let size=0,parts=[];if(reader)while(true){const x=await reader.read();if(x.done)break;size+=x.value.byteLength;if(size>1024*1024){await reader.cancel();throw Error('SOURCE_SIZE');}parts.push(Buffer.from(x.value));}return {status:res.status,bytes:Buffer.concat(parts)};},
   putObject(hash,bytes){const p=join(at('objects'),hash+'.json');if(sha(bytes)!==hash)throw Error('OBJECT_HASH_MISMATCH');if(existsSync(p)){if(sha(readFileSync(p))!==hash)throw Error('OBJECT_HASH_MISMATCH');return false;}atomic(p,bytes);if(sha(readFileSync(p))!==hash)throw Error('OBJECT_HASH_MISMATCH');return true;},
   saveState:s=>atomic(at('state.json'),JSON.stringify(s,null,2))
  });
  atomic(at('last-attempt.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
  if(!['UPDATED','UNCHANGED','NOT_DUE','SOURCE_GRANT_INACTIVE'].includes(result.status))process.exitCode=2;
 }else throw Error('USE_INITIALIZE_RUN_REPLACE_REFRESH_TOKEN_RENEW_GRANT_OR_REVOKE');
}catch(e){const m=String(e?.message??'');console.error(/^(?:EXISTING_CREDENTIALS_DO_NOT_OVERWRITE|CREDENTIAL_INITIALIZATION_FAILED|INVALID_CREDENTIAL_INPUT|SOURCE_GRANT_INACTIVE|REFRESH_RECOVERY_NOT_REQUIRED|REFRESH_TOKEN_UNCHANGED|USE_INITIALIZE_RUN_REPLACE_REFRESH_TOKEN_RENEW_GRANT_OR_REVOKE)$/.test(m)?m:'DEERE_LOCAL_RUNNER_FAILED');process.exitCode=2;}
finally{closeSync(lock);unlinkSync(at('cycle.lock'));}
