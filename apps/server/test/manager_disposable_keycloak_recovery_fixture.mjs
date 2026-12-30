import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {cp,readFile,rename,realpath,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';

const discovery='https://auth.fdw.localhost:18443/realms/fdw-local/.well-known/openid-configuration';
// Only a realm created by run-opened-customer-isolated.sh may be stopped.
// No arbitrary URL, data directory or existing standalone realm is accepted.
export async function restoreDisposableKeycloakV1(root,configPath){
 assert.equal(root,await realpath(root));assert(root.startsWith(resolve(tmpdir())+'/tmp.'));
 assert.equal(configPath,join(root,'customer/config.json'));
 const config=JSON.parse(await readFile(configPath,'utf8'));
 for(const k of ['pgContainerId','migrationSubject','migrationSource','migrationPhysical'])assert.equal(config[k],'ISOLATED_NOT_STARTED');
 const original=join(root,'kc'),backup=join(root,'kc-backup'),restored=join(root,'kc-restored');
 const pid=Number(await readFile(join(root,'keycloak-fixture.pid'),'utf8'));
 assert(Number.isSafeInteger(pid)&&pid>1&&pid!==process.pid);
 const cmd=(await readFile('/proc/'+pid+'/cmdline','utf8')).split('\0');
 assert(cmd.some(arg=>arg.includes(original+'/')||arg.endsWith('='+original)),'not the disposable Keycloak process');
 assert.match(await readFile(join(original,'version.txt'),'utf8'),/^Keycloak - Version 26\.8\.2\s*$/);
 process.kill(pid,'SIGTERM');
 let stopped=false;
 for(let i=0;i<120;i++){
  try{process.kill(pid,0);}catch(e){if(e.code!=='ESRCH')throw e;stopped=true;break;}
  await delay(250);
 }
 assert(stopped,'Disposable Keycloak did not stop');
 assert((await stat(join(original,'data/h2/keycloakdb.mv.db'))).isFile());
 await cp(original,backup,{recursive:true,force:false,errorOnExist:true});
 await rename(original,join(root,'kc-retired'));
 await cp(backup,restored,{recursive:true,force:false,errorOnExist:true});
 // Do not reseed the realm or bootstrap a replacement admin on recovery.
 const env={...process.env};delete env.KC_BOOTSTRAP_ADMIN_USERNAME;delete env.KC_BOOTSTRAP_ADMIN_PASSWORD;
 const proc=spawn(join(restored,'bin/kc.sh'),['start-dev','--hostname=https://auth.fdw.localhost:18443','--https-certificate-file='+join(root,'tls.crt'),'--https-certificate-key-file='+join(root,'tls.key'),'--https-port=18443','--http-enabled=false','--http-host=127.0.0.1'],{env,stdio:['ignore','ignore','pipe']});
 const logs=[];proc.stderr.on('data',b=>{if(logs.length<20)logs.push(String(b));});
 const exit=new Promise(ok=>{proc.once('exit',()=>ok());proc.once('error',()=>ok());});
 const close=async()=>{if(proc.exitCode!==null||proc.signalCode!==null)return;proc.kill('SIGTERM');let timer;await Promise.race([exit,new Promise(ok=>{timer=setTimeout(ok,15000);})]);clearTimeout(timer);if(proc.exitCode===null&&proc.signalCode===null){proc.kill('SIGKILL');await exit;}};
 try{
  for(let i=0;i<100;i++){
   assert(proc.exitCode===null&&proc.signalCode===null,'Restored disposable Keycloak exited');
   try{const r=await fetch(discovery,{signal:AbortSignal.timeout(1000)});if(r.ok){assert.equal((await r.json()).issuer,'https://auth.fdw.localhost:18443/realms/fdw-local');return {close};}}catch(e){if(e.name==='AssertionError')throw e;}
   await delay(500);
  }
  throw Error('Restored disposable Keycloak unavailable');
 }catch(e){await close();throw e;}
}
