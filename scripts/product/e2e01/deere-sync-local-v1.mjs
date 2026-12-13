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
let lock;try{lock=openSync(at('cycle.lock'),'wx',0o600);}catch{console.error('SYNC_LOCKED_OR_STALE_LOCK');process.exit(2);}
try{
 const mode=process.argv[2];
 if(mode==='--initialize'){
  if(existsSync(at('credentials.dpapi')))throw Error('EXISTING_CREDENTIALS_DO_NOT_OVERWRITE');
  // Read secrets in the local PowerShell console, encrypt immediately.
  const r=spawnSync('powershell.exe',['-NoProfile','-Command',"$ErrorActionPreference='Stop'; $h=@{}; foreach($k in @('client_id','client_secret','refresh_token')) { $s=Read-Host -Prompt $k -AsSecureString; $b=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); try {$h[$k]=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($b)} finally {[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b)} }; $h|ConvertTo-Json -Compress|ForEach-Object {ConvertFrom-SecureString (ConvertTo-SecureString $_ -AsPlainText -Force)}"],{stdin:'inherit',stdio:['inherit','pipe','inherit'],encoding:'utf8',windowsHide:true});
  if(r.status!==0||!r.stdout.trim())throw Error('CREDENTIAL_INITIALIZATION_FAILED');
  const encrypted=r.stdout.trim().split(/\r?\n/).at(-1);const check=JSON.parse(decrypt(encrypted));
  if(!['client_id','client_secret','refresh_token'].every(k=>typeof check[k]==='string'&&check[k].length>0&&!/\s/.test(check[k])))throw Error('INVALID_CREDENTIAL_INPUT');
  atomic(at('credentials.dpapi'),encrypted);atomic(at('grant.json'),JSON.stringify({...target,active:true,test_only:true,production_hold:true,expires_at:new Date(Date.now()+24*3600000).toISOString()}));
  console.log('DEERE_DPAPI_INITIALIZED / LOCAL_GRANT_24H / NO_NETWORK');
 }else if(mode==='--revoke'){
  atomic(at('grant.json'),JSON.stringify({...target,active:false,test_only:true,production_hold:true,expires_at:new Date().toISOString()}));console.log('DEERE_LOCAL_GRANT_REVOKED / NO_NETWORK');
 }else if(mode==='--run'){
  const result=await syncDeereOnceV1({
   readGrant:grant,readState:()=>existsSync(at('state.json'))?readJson(at('state.json')):null,
   readCredentials:()=>JSON.parse(decrypt(readFileSync(at('credentials.dpapi'),'utf8'))),saveCredentials:store,
   async request(url,init){const res=await fetch(url,{...init,redirect:'manual',signal:AbortSignal.timeout(30000)});const reader=res.body?.getReader();let size=0,parts=[];if(reader)while(true){const x=await reader.read();if(x.done)break;size+=x.value.byteLength;if(size>1024*1024){await reader.cancel();throw Error('SOURCE_SIZE');}parts.push(Buffer.from(x.value));}return {status:res.status,bytes:Buffer.concat(parts)};},
   putObject(hash,bytes){const p=join(at('objects'),hash+'.json');if(sha(bytes)!==hash)throw Error('OBJECT_HASH_MISMATCH');if(existsSync(p)){if(sha(readFileSync(p))!==hash)throw Error('OBJECT_HASH_MISMATCH');return false;}atomic(p,bytes);if(sha(readFileSync(p))!==hash)throw Error('OBJECT_HASH_MISMATCH');return true;},
   saveState:s=>atomic(at('state.json'),JSON.stringify(s,null,2))
  });
  atomic(at('last-attempt.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
  if(!['UPDATED','UNCHANGED','NOT_DUE','SOURCE_GRANT_INACTIVE'].includes(result.status))process.exitCode=2;
 }else throw Error('USE_INITIALIZE_RUN_OR_REVOKE');
}catch(e){const m=String(e?.message??'');console.error(/^(?:EXISTING_CREDENTIALS_DO_NOT_OVERWRITE|CREDENTIAL_INITIALIZATION_FAILED|INVALID_CREDENTIAL_INPUT|USE_INITIALIZE_RUN_OR_REVOKE)$/.test(m)?m:'DEERE_LOCAL_RUNNER_FAILED');process.exitCode=2;}
finally{closeSync(lock);unlinkSync(at('cycle.lock'));}
