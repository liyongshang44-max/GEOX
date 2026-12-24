// TEST_ONLY trusted host binding for a separately approved, already retained
// Deere equipment directory. No OAuth/provider transport, grant issuance,
// acquisition, catalog writes, field assignment or actual availability inference.
// Config is custody only; the independent live authority port is mandatory.
import {constants, closeSync, fstatSync, lstatSync, openSync, readSync, realpathSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';
import {createHash} from 'node:crypto';
import {deereEquipmentEndpointV1} from '../../../apps/server/src/adapters/external_operations/john_deere/deere_equipment_catalog_v1.ts';
import {createManagerDeereEquipmentFieldDirectoryV1} from '../../../apps/server/src/adapters/external_operations/john_deere/deere_equipment_field_projection_v1.ts';

const own=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const label=x=>typeof x==='string'&&x.length>0&&x.length<=200&&x===x.trim()&&!/[\x00-\x1f\x7f]/.test(x);
const id=x=>typeof x==='string'&&/^\d{1,20}$/.test(x);
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>0;
const hash=x=>createHash('sha256').update(x).digest('hex');
const scope=['tenant_id','project_id','group_id','field_id','actor_id'];
const grantKeys=['organization_id','approval_ref','valid_from_ms','valid_until_ms','endpoint','scope','purpose','test_only','production_hold'];
const bindingKeys=['status','test_only','production_hold','purpose',...scope,'organization_id','equipment_ids','source_approval_ref','binding_version','catalog_sha256','valid_from_ms','valid_until_ms'];
const priorRef=a=>a?.grant_source_ref?.id;
function configKey(c){
 if(!own(c,['mode','retained_directory'])||c.mode!=='TEST_ONLY'||typeof c.retained_directory!=='string'||
    !isAbsolute(c.retained_directory)||!c.retained_directory.startsWith('/')||c.retained_directory==='/'||
    /[\x00-\x1f\x7f]/.test(c.retained_directory))return null;
 return c.retained_directory;
}
function admissible(a,x,now){
 if(!own(x,['grant','binding','mapping_approval_ref'])||!int(now)||
    a.action!=='READ_FIELD_RESOURCES'||!a.field_id||!label(priorRef(a))||!int(a.valid_until_ms)||now>=a.valid_until_ms)return null;
 const {grant:g,binding:b,mapping_approval_ref:map}=x;
 if(!own(g,grantKeys)||!own(b,bindingKeys)||!id(g.organization_id)||!label(g.approval_ref)||!label(map)||
    g.approval_ref===map||[g.approval_ref,map].includes(priorRef(a))||
    g.endpoint!==deereEquipmentEndpointV1||g.scope!=='eq1'||g.purpose!=='TEST_ONLY_EQUIPMENT_DIRECTORY_READ'||
    g.test_only!==true||g.production_hold!==true||
    !int(g.valid_from_ms)||!int(g.valid_until_ms)||g.valid_from_ms>now||now>=g.valid_until_ms||
    b.status!=='ACTIVE'||b.test_only!==true||b.production_hold!==true||b.purpose!=='READ_FIELD_EQUIPMENT_DIRECTORY'||
    !scope.every(k=>label(a[k])&&a[k]===b[k])||b.organization_id!==g.organization_id||b.source_approval_ref!==g.approval_ref||
    !Array.isArray(b.equipment_ids)||b.equipment_ids.length<1||b.equipment_ids.length>200||!b.equipment_ids.every(id)||
    new Set(b.equipment_ids).size!==b.equipment_ids.length||!label(b.binding_version)||!hex(b.catalog_sha256)||
    !int(b.valid_from_ms)||!int(b.valid_until_ms)||b.valid_from_ms>now||now>=b.valid_until_ms||
    b.valid_from_ms<g.valid_from_ms||b.valid_until_ms>g.valid_until_ms)return null;
 // The existing projection rechecks this fingerprint at return. Include both
 // independent approval identities and the entire source grant version/window.
 const key=hash(JSON.stringify([grantKeys.map(k=>g[k]),bindingKeys.map(k=>b[k]),map]));
 return {grant:structuredClone(g), binding:{...structuredClone(b),binding_version:key}};
}
const privateEntry=s=>typeof process.getuid==='function'&&s.uid===process.getuid()&&(s.mode&0o077)===0;
const sameFile=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs&&a.mode===b.mode&&a.uid===b.uid;
function readPrivateCatalog(root,b,g){
 if(realpathSync(root)!==root)return null;
 const dir=lstatSync(root);if(!dir.isDirectory()||!privateEntry(dir))return null;
 const path=join(root,b.catalog_sha256+'.json');
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const before=fstatSync(fd);
  if(!before.isFile()||!privateEntry(before)||before.nlink!==1||before.size<1||before.size>1024*1024)return null;
  const bytes=Buffer.alloc(before.size+1);let read=0,n;
  while(read<bytes.length&&(n=readSync(fd,bytes,read,bytes.length-read,null))>0)read+=n;
  const after=fstatSync(fd),endDir=lstatSync(root);
  if(read!==before.size||!sameFile(before,after)||realpathSync(root)!==root||!endDir.isDirectory()||
    !privateEntry(endDir)||endDir.dev!==dir.dev||endDir.ino!==dir.ino)return null;
  const original=bytes.subarray(0,read);
  if(hash(original)!==b.catalog_sha256)return null;
  const c=JSON.parse(original.toString('utf8'));
  // A retained catalog acquired before its grant, or retaining a purported
  // lifetime exceeding that grant, is not an authorized positive result.
  if(!int(c.retrieved_at_ms)||!int(c.valid_until_ms)||c.retrieved_at_ms<g.valid_from_ms||c.valid_until_ms>g.valid_until_ms)return null;
  return original;
 }finally{closeSync(fd);}
}

export function createCustomerDeereEquipmentDirectoryV1({config,readConfig,resolveCurrentAuthority,clock=Date.now}={}){
 const root=configKey(config);
 // No opt-in, or not independently wired: keep the native resource surface.
 if(root===null||typeof readConfig!=='function'||typeof resolveCurrentAuthority!=='function'||typeof clock!=='function')return undefined;
 const current=a=>{
  try{
   if(configKey(readConfig())!==root)return null;
   return admissible(a,resolveCurrentAuthority(a),clock());
  }catch{return null;}
 };
 return Object.freeze({mode:'TEST_ONLY',read(a){
  // All operations are deliberately synchronous, bounded retained reads.
  // Each UI read gets an independent closure and independent live checks.
  const port=createManagerDeereEquipmentFieldDirectoryV1({
   nowMs:clock,
   resolveCurrentBinding:()=>current(a)?.binding??null,
   readRetainedCatalog:b=>{
    const live=current(a);
    if(!live||live.binding.binding_version!==b.binding_version)return null;
    return readPrivateCatalog(root,b,live.grant);
   }
  });
  return port.read(a);
 }});
}
