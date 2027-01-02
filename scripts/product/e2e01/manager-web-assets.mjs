import {lstatSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const assetPrefix='/manager-assets/assets/';
const assetName=/^[A-Za-z0-9_.-]+\.(js|css|woff2?|png|svg)$/;

function stat(path){
 try{return lstatSync(path);}catch(error){
  if(error.code!=='ENOENT'&&error.code!=='ENOTDIR')throw error;
  return null;
 }
}

// Use the exact paths the existing gateway can serve. A neighbouring bundle
// is not evidence that the entry actually referenced by index.html exists.
export function readManagerWebAssets(dist){
 const index=join(dist,'index.html'), assetDir=join(dist,'assets');
 if(!stat(dist)?.isDirectory()||!stat(assetDir)?.isDirectory())throw Error('WEB_BUILD_REQUIRED');
 const entry=stat(index);
 if(!entry?.isFile()||entry.size===0)throw Error('WEB_BUILD_INDEX_INVALID');
 const assets=readdirSync(assetDir).filter(name=>assetName.test(name)).sort().map(name=>{
  const path=join(assetDir,name), info=stat(path);
  if(!info?.isFile()||info.size===0)throw Error('WEB_BUILD_ASSET_NOT_REGULAR');
  return [assetPrefix+name,path];
 });
 const served=new Set(assets.map(([route])=>route));
 const tags=readFileSync(index,'utf8').match(/<(?:script|link)\b[^>]*>/gi)??[];
 let scripts=0;
 for(const tag of tags){
  const script=/^<script\b/i.test(tag);
  const attr=tag.match(script?/\ssrc\s*=\s*(["'])(.*?)\1/i:/\shref\s*=\s*(["'])(.*?)\1/i);
  if(!attr){
   if(script)throw Error('WEB_BUILD_SCRIPT_INVALID');
   continue;
  }
  const route=attr[2];
  if(!served.has(route))throw Error('WEB_BUILD_ENTRY_ASSET_NOT_SERVED');
  if(script){
   if(!route.endsWith('.js'))throw Error('WEB_BUILD_SCRIPT_INVALID');
   scripts++;
  }
 }
 if(!scripts)throw Error('WEB_BUILD_ENTRY_SCRIPT_MISSING');
 return {index,assets};
}

// Stamp the existing build output rather than treating a previous directory as
// proof of the current product. Dirty worktrees remain usable for isolated
// development, but a change in the source snapshot always requires a rebuild.
const digest=value=>createHash('sha256').update(value).digest('hex');
const stampPath=dist=>join(dirname(dist),'manager-web-build.json');
export function managerWebSourceIdentity(root){
 const git=args=>execFileSync('git',['-C',root,...args],{maxBuffer:64*1024*1024});
 const head=git(['rev-parse','HEAD']).toString('utf8').trim();
 if(!/^[a-f0-9]{40}$/.test(head))throw Error('WEB_BUILD_SOURCE_HEAD_INVALID');
 // Full blob IDs are stable when a read-only fetch changes Git's automatic
 // abbreviation length; the exact dirty source and output checks remain.
 const delta=git(['diff','--no-ext-diff','--no-textconv','--binary','--full-index','HEAD','--']);
 // Generated/ignored build output is excluded; new source files must be part of
 // the development snapshot too, even before the developer stages them.
 const paths=git(['ls-files','--others','--exclude-standard','-z','--','apps/web/src','packages','scripts/product/e2e01']).toString('utf8').split('\0').filter(Boolean).sort();
 const extra=paths.map(path=>{
  const file=resolve(root,path);
  if(!stat(file)?.isFile())throw Error('WEB_BUILD_UNTRACKED_SOURCE_NOT_REGULAR');
  return [path,digest(readFileSync(file))];
 });
 return {head,tracked_diff_sha256:digest(delta),untracked:extra,dirty:delta.length!==0||extra.length!==0};
}
function webBuildReceipt(dist,mode,source){
 const mapping=readManagerWebAssets(dist);
 return {mode,source,files:[['index.html',digest(readFileSync(mapping.index))],...mapping.assets.map(([route,path])=>[route,digest(readFileSync(path))])]};
}
export function writeManagerWebBuildReceipt(root,dist,mode,before){
 const after=managerWebSourceIdentity(root);
 if(JSON.stringify(before)!==JSON.stringify(after))throw Error('WEB_BUILD_SOURCE_CHANGED_DURING_BUILD');
 writeFileSync(stampPath(dist),JSON.stringify(webBuildReceipt(dist,mode,after))+'\n',{flag:'wx'});
}
export function verifyManagerWebBuild(root,dist,mode,{allowDirty=false}={}){
 const source=managerWebSourceIdentity(root);
 if(!allowDirty&&source.dirty)throw Error('WEB_BUILD_SOURCE_NOT_CLEAN');
 if(!stat(stampPath(dist))?.isFile())throw Error('WEB_BUILD_RECEIPT_REQUIRED');
 let saved;
 try{saved=JSON.parse(readFileSync(stampPath(dist),'utf8'));}catch{throw Error('WEB_BUILD_RECEIPT_INVALID');}
 if(saved?.mode!==mode||JSON.stringify(saved.source)!==JSON.stringify(source))throw Error('WEB_BUILD_SOURCE_VERSION_MISMATCH');
 if(JSON.stringify(saved.files)!==JSON.stringify(webBuildReceipt(dist,mode,source).files))throw Error('WEB_BUILD_OUTPUT_DIGEST_MISMATCH');
 return readManagerWebAssets(dist);
}

// Offline launch preflight. No service startup, gateway copy, or network.
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [mode,...extra]=process.argv.slice(2);
 const builds=new Map([['--r2-decide','.local-manager-r2-decide'],['--r1-observe','.local-manager-r1-observe'],['--e2e01','.local-manager-e2e01']]);
 if(extra.length||!builds.has(mode))throw Error('WEB_PREFLIGHT_MODE_INVALID');
 const dist=resolve('apps/web',builds.get(mode),'dist');
 const {assets}=mode==='--r2-decide'?verifyManagerWebBuild(process.cwd(),dist,'r2-decide'):readManagerWebAssets(dist);
 console.log(JSON.stringify({status:'PASS_LOCAL_WEB_ASSET_MAPPING',mode,assets:assets.length,test_only:true}));
}
