import {resolve} from 'node:path';
import {writeFileSync,mkdirSync,existsSync,readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const args=process.argv.slice(2);
const observe=args.length===1&&args[0]==='--r1-observe';
const r2=args.length===1&&args[0]==='--r2-decide';
const customerCapture=args.length===1&&args[0]==='--customer-capture';
if(args.length&&!observe&&!r2&&!customerCapture)throw Error('WEB_BUILD_MODE_INVALID');

const root=process.cwd(),web=resolve(root,'apps/web');
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('base64');
const jsDigest='20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';

function assertBuildArtifacts(dist,mode){
 const code=mode==='r2-decide'?'R2_DECIDE_TEST_BUILD_MISSING':'E2E01_TEST_BUILD_MISSING';
 const indexPath=resolve(dist,'index.html');
 if(!existsSync(indexPath))throw Error(code+'_INDEX');
 const html=readFileSync(indexPath,'utf8');
 const refs=[...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(x=>x[1]);
 const assets=refs.map(x=>x.split('?')[0]).filter(x=>x.startsWith('/manager-assets/assets/'));
 const js=assets.filter(x=>x.endsWith('.js'));
 if(!js.length)throw Error(code+'_ENTRY_ASSET');
 for(const ref of assets){
  const file=resolve(dist,ref.slice('/manager-assets/'.length));
  if(!existsSync(file))throw Error(code+'_ASSET');
 }
}

async function buildMode(mode,reuseExisting=false){
 const isObserve=mode==='r1-observe',isR2=mode==='r2-decide';
 const local=resolve(web,isObserve?'.local-manager-r1-observe':isR2?'.local-manager-r2-decide':'.local-manager-e2e01');
 const dist=resolve(local,'dist');
 if(isObserve||isR2){
  const source=resolve(web,'src/vendor/leaflet-1.9.4');
  if(sha(resolve(source,'leaflet.js'))!==jsDigest||sha(resolve(source,'leaflet.css'))!=='p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=')throw Error('R1_LEAFLET_SOURCE_INTEGRITY');
 }
 if(existsSync(local)){
  if(!reuseExisting)throw Error('E2E01_WEB_BUILD_ALREADY_EXISTS');
  assertBuildArtifacts(dist,mode);
  if(isObserve||isR2){
   const assets=resolve(dist,'assets'),matches=readdirSync(assets).filter(n=>/^leaflet-[A-Za-z0-9_-]+\\.js$/.test(n));
   if(matches.length!==1||sha(resolve(assets,matches[0]))!==jsDigest)throw Error('R1_LEAFLET_EMITTED_JS_INTEGRITY');
  }
  console.log(mode==='r1-observe'?'R1_OBSERVE_FOUI_WEB_READY':isR2?'R2_DECIDE_TEST_ONLY_WEB_READY':'E2E01_WEB_READY');
  return;
 }
 mkdirSync(local);
 const entry=isObserve?'../src/features/customer/ManagerObserveGatewayEntry.tsx':'../src/features/manager/LocalManagerE2E01.tsx';
 writeFileSync(resolve(local,'index.html'),'<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GEOX Manager</title><div id="root"></div><script type="module" src="'+entry+'"></script></html>');
 const {build}=await import(pathToFileURL(resolve(web,'node_modules/vite/dist/node/index.js')).href);
 await build({configFile:false,root:local,base:'/manager-assets/',esbuild:{jsx:'automatic'},define:{'import.meta.env.VITE_GEOX_R2_DECIDE':JSON.stringify(isR2?'1':'0')},resolve:{alias:{'@geox/contracts':resolve(root,'packages/contracts/src/index.ts')}},build:{outDir:dist,emptyOutDir:false}});
 assertBuildArtifacts(dist,mode);
 if(isObserve||isR2){
  const assets=resolve(dist,'assets'),matches=readdirSync(assets).filter(n=>/^leaflet-[A-Za-z0-9_-]+\\.js$/.test(n));
  if(matches.length!==1||sha(resolve(assets,matches[0]))!==jsDigest)throw Error('R1_LEAFLET_EMITTED_JS_INTEGRITY');
  console.log('R1_LEAFLET_SOURCE_AND_EMITTED_JS_INTEGRITY=PASS');
 }
 console.log(isObserve?'R1_OBSERVE_FOUI_WEB_BUILT':isR2?'R2_DECIDE_TEST_ONLY_WEB_BUILT':'E2E01_WEB_BUILT');
}

if(customerCapture){
 await buildMode('e2e01',true);
 await buildMode('r2-decide',true);
 console.log('R2_DECIDE_CUSTOMER_CAPTURE_BUILD_ARTIFACTS_READY');
}else{
 await buildMode(observe?'r1-observe':r2?'r2-decide':'e2e01');
}
