import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes,createHash} from 'node:crypto';
import {cp,mkdtemp,mkdir,rename,rm} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {S3Client,CreateBucketCommand,ListBucketsCommand,ListObjectsV2Command} from '@aws-sdk/client-s3';
import {S3CompatiblePrivateEvidenceObjectClientV1} from '../src/external_evidence/s3_compatible_private_evidence_object_client_v1.ts';

const host='127.0.0.1',bucket='geox-cook-test-raw',region='us-east-1';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function binaryDigest(bin){const h=createHash('sha256');for await(const chunk of createReadStream(bin))h.update(chunk);return h.digest('hex');}
async function port(){
 const s=createServer();await new Promise((ok,fail)=>{s.once('error',fail);s.listen(0,host,ok);});
 const p=s.address().port;await new Promise((ok,fail)=>s.close(e=>e?fail(e):ok()));return p;
}
// A ready HTTP handler is not yet proof that the authenticated S3 service
// can serve commands. Retry only the observed startup-specific S3 response.
// All credential, policy, unexpected transport and other S3 failures remain
// fatal; do not repeat bucket creation, object operations or recovery.
export async function waitDisposableMinioS3ReadyV1({running,health,probe,pause=()=>delay(150),attempts=100}){
 assert(Number.isSafeInteger(attempts)&&attempts>=1&&attempts<=100);
 for(let i=0;i<attempts;i++){
  if(!running())break;
  let ready=false;
  try{ready=await health();}catch{/* HTTP startup only */}
  if(ready){
   try{await probe();if(running())return true;break;}
   catch(e){if(e?.name!=='XMinioServerNotInitialized'||(e?.$metadata?.httpStatusCode!==undefined&&e.$metadata.httpStatusCode!==503))throw e;}
  }
  if(i+1<attempts)await pause();
 }
 return false;
}
// Native, disposable MinIO only. No preexisting endpoint, credentials,
// bucket, data path or real provider requests can be supplied.
export async function openDisposableMinioV1(bin){
 assert.equal(process.platform,'linux');assert.equal(resolve(bin),bin);
 const binarySha=await binaryDigest(bin);
 const root=await mkdtemp(join(tmpdir(),'geox-test-minio-recovery-'));
 const source=join(root,'source'),backup=join(root,'backup'),retired=join(root,'retired'),restored=join(root,'restored');
 const key='geox'+randomBytes(16).toString('hex'),secret=randomBytes(32).toString('hex');
 let proc,exit,client,sdk,active,closed=false,copied=false;
 const stop=async()=>{
  client=undefined;sdk?.destroy();sdk=undefined;
  if(!proc)return;
  if(proc.exitCode===null&&proc.signalCode===null)proc.kill('SIGTERM');
  let timer;
  const result=await Promise.race([exit,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Disposable MinIO shutdown timeout')),15000);})]).finally(()=>clearTimeout(timer));
  proc=undefined;assert.deepEqual(result,{code:0,signal:null},'MinIO did not complete graceful shutdown');
 };
 const close=async()=>{
  if(closed)return;closed=true;
  try{await stop();}
  finally{
   if(proc&&proc.exitCode===null&&proc.signalCode===null){proc.kill('SIGKILL');await exit;}
   await rm(root,{recursive:true,force:true});
  }
 };
 const start=async path=>{
  assert.equal(await binaryDigest(bin),binarySha,'MinIO binary changed during recovery');
  const api=await port();let consolePort=await port();while(consolePort===api)consolePort=await port();
  const endpoint='http://'+host+':'+api;
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^(MINIO_|AWS_)/.test(k)));
  Object.assign(env,{MINIO_ROOT_USER:key,MINIO_ROOT_PASSWORD:secret,MINIO_BROWSER:'off',MINIO_UPDATE:'off',MINIO_SITE_REGION:region});
  proc=spawn(bin,['server','--address',host+':'+api,'--console-address',host+':'+consolePort,path],{env,stdio:['ignore','ignore','pipe']});
  const logs=[];proc.stderr.on('data',b=>{if(logs.length<20)logs.push(String(b));});
  exit=new Promise(ok=>{proc.once('exit',(code,signal)=>ok({code,signal}));proc.once('error',e=>ok({error:e.message}));});
  sdk=new S3Client({endpoint,region,forcePathStyle:true,credentials:{accessKeyId:key,secretAccessKey:secret},maxAttempts:1});
  const ready=await waitDisposableMinioS3ReadyV1({
   running:()=>proc.exitCode===null&&proc.signalCode===null,
   health:async()=>(await fetch(endpoint+'/minio/health/ready',{signal:AbortSignal.timeout(500)})).ok,
   probe:async()=>{
    const result=await sdk.send(new ListBucketsCommand({}),{abortSignal:AbortSignal.timeout(1500)});
    assert.equal(result.$metadata.httpStatusCode,200);
   }
  });
  if(ready){
   client=new S3CompatiblePrivateEvidenceObjectClientV1({endpoint,bucket,region,access_key_id:key,secret_access_key:secret,allow_insecure_http_for_test:true});
   active=path;return;
  }
  throw Error('Disposable MinIO unavailable: '+logs.join('').slice(-500).replaceAll(key,'[redacted]').replaceAll(secret,'[redacted]'));
 };
 const keys=async()=>{
  assert(sdk);
  const response=await sdk.send(new ListObjectsV2Command({Bucket:bucket,MaxKeys:1000}));
  assert.equal(response.IsTruncated,false);
  return (response.Contents??[]).map(x=>x.Key).sort();
 };
 const snapshot=async()=>{
  const names=await keys();assert(names.length>1&&names.every(x=>/^mcft-s2-test-only-v1\//.test(x)));
  const result=[];
  for(const name of names){const object=await client.getObject(name);assert.equal(object.status,200);const sha256=hash(object.body);assert.equal(object.headers['x-amz-meta-sha256'],sha256);result.push({name,bytes:object.body.length,sha256,content_type:object.headers['content-type']});}
  return result;
 };
 try{
  await mkdir(source,{mode:0o700});
  await start(source);
  await sdk.send(new CreateBucketCommand({Bucket:bucket}));
  assert.deepEqual(await keys(),[]);
 }catch(e){await close().catch(()=>{});throw e;}
 return {
  objects:{getObject(k,statuses){assert(client);return client.getObject(k,statuses);},putObject(x){assert(client);return client.putObject(x);}},
  snapshot,close,binarySha,
  async coldCopyAndRestore(){
   assert.equal(active,source);assert.equal(copied,false);copied=true;
   const before=await snapshot();await stop();
   await cp(source,backup,{recursive:true,force:false,errorOnExist:true});
   await rename(source,retired);await cp(backup,restored,{recursive:true,force:false,errorOnExist:true});
   await start(restored);assert.equal(active,restored);
   assert.deepEqual(await snapshot(),before);return before;
  }
 };
}
