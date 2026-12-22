import assert from 'node:assert/strict';
import {spawn,execFile} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {chmod,cp,lstat,mkdtemp,readdir,rename,rm,stat,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {promisify} from 'node:util';
import pg from 'pg';

const exec=promisify(execFile);
const loopback='127.0.0.1';
async function freePort(){
 const socket=createServer();
 await new Promise((ok,fail)=>{socket.once('error',fail);socket.listen(0,loopback,ok);});
 const {port}=socket.address();
 await new Promise((ok,fail)=>socket.close(e=>e?fail(e):ok()));
 return port;
}

// This fixture cannot take a connection string, existing data directory, or
// customer database name. Both clusters are born under one temporary root.
export async function openDisposableRecoveryV1(bin){
 assert.equal(process.platform,'linux');
 assert.equal(resolve(bin),bin);
 const init=join(bin,'initdb'),server=join(bin,'postgres');
 assert.match((await exec(server,['--version'],{timeout:5000})).stdout,/^postgres \(PostgreSQL\) 17\.12(?: \(Debian 17\.12-0\+deb13u1\))?\s*$/u);
 const root=await mkdtemp(join(tmpdir(),'geox-product-recovery-'));
 const original=join(root,'source'),retired=join(root,'retired'),backup=join(root,'backup'),restored=join(root,'restored');
 const role='geox_fixture',tag='geox_recovery_test_'+randomUUID().replaceAll('-',''),password=randomBytes(33).toString('base64url');
 let proc,exit,pool,active,closed=false,copied=false;
 async function stop(){
  const old=pool;pool=undefined;if(old)await old.end();
  if(!proc)return;
  if(proc.exitCode===null&&proc.signalCode===null)proc.kill('SIGINT');
  let timer;
  const result=await Promise.race([exit,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Disposable PG shutdown timeout')),12000);})]).finally(()=>clearTimeout(timer));
  proc=undefined;
  assert.deepEqual(result,{code:0,signal:null});
 }
 async function start(path){
  const port=await freePort();
  proc=spawn(server,['-D',path,'-h',loopback,'-p',String(port),'-k','','-c','cluster_name='+tag,'-c','shared_buffers=32MB'],
     {stdio:['ignore','ignore','pipe']});
  const logs=[];proc.stderr.on('data',b=>{if(logs.length<30)logs.push(String(b));});
  exit=new Promise(ok=>{proc.once('error',e=>ok({spawn_error:e.message}));proc.once('exit',(code,signal)=>ok({code,signal}));});
  for(let n=0;n<100;n++){
   if(proc.exitCode!==null||proc.signalCode!==null)break;
   const c=new pg.Client({host:loopback,port,user:role,password,database:'postgres',connectionTimeoutMillis:500,statement_timeout:15000});
   try{await c.connect();}catch(e){await c.end().catch(()=>{});if(e.code!=='ECONNREFUSED'&&e.code!=='57P03')throw e;await delay(100);continue;}
   try{
    const r=(await c.query("SELECT current_setting('cluster_name') AS tag,current_setting('data_directory') AS dir,current_setting('server_version_num') AS version, current_user AS usr")).rows[0];
    assert.deepEqual(r,{tag,dir:path,version:'170012',usr:role});
   }catch(e){await c.end().catch(()=>{});throw e;}
   await c.end();
   // Use the real connection pool: a concurrently polled read-only transaction
   // must not change the transaction state of a separate fixture/business write.
   pool=new pg.Pool({host:loopback,port,user:role,password,database:'postgres',max:8,connectionTimeoutMillis:2000,statement_timeout:15000});
   pool.on('error',()=>{});
   active=path;return;
  }
  throw Error('Disposable PostgreSQL failed to start: '+logs.join('').slice(-1000));
 }
 async function close(){
  if(closed)return;
  closed=true;
  try{await stop();}
  finally{
   if(proc&&proc.exitCode===null&&proc.signalCode===null){proc.kill('SIGKILL');await exit;}
   await rm(root,{recursive:true,force:true});
  }
 }
 try{
  const pw=join(root,'fixture-password');
  await writeFile(pw,password+'\n',{mode:0o600});
  await exec(init,['-D',original,'--no-locale','--encoding=UTF8','--username='+role,'--pwfile='+pw,'--auth-host=scram-sha-256','--auth-local=scram-sha-256'],{timeout:30000});
  await rm(pw);await start(original);
 }catch(e){await close().catch(()=>{});throw e;}
 return {
  exec(sql){assert(pool);return pool.query(sql);},
  query(sql,values){assert(pool);return pool.query(sql,values);},
  connect(){assert(pool);return pool.connect();},
  close,
  async coldCopyAndRestore(){
   assert.equal(active,original);assert.equal(copied,false);copied=true;
   await stop();
   assert.equal((await lstat(join(original,'pg_wal'))).isSymbolicLink(),false);
   assert.deepEqual(await readdir(join(original,'pg_tblspc')),[]);
   await assert.rejects(stat(join(original,'postmaster.pid')),{code:'ENOENT'});
   await cp(original,backup,{recursive:true,force:false,errorOnExist:true});
   await rename(original,retired); // never rebound to the original during recovery
   await cp(backup,restored,{recursive:true,force:false,errorOnExist:true});
   await chmod(restored,0o700);
   await start(restored);assert.equal(active,restored);
  }
 };
}
