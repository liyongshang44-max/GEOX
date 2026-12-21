import {lstatSync,readFileSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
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

// Offline launch preflight. No service startup, gateway copy, or network.
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [mode,...extra]=process.argv.slice(2);
 const builds=new Map([['--r2-decide','.local-manager-r2-decide'],['--r1-observe','.local-manager-r1-observe'],['--e2e01','.local-manager-e2e01']]);
 if(extra.length||!builds.has(mode))throw Error('WEB_PREFLIGHT_MODE_INVALID');
 const {assets}=readManagerWebAssets(resolve('apps/web',builds.get(mode),'dist'));
 console.log(JSON.stringify({status:'PASS_LOCAL_WEB_ASSET_MAPPING',mode,assets:assets.length,test_only:true}));
}
