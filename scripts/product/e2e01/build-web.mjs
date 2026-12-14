import {resolve} from 'node:path';
import {writeFileSync,mkdirSync,existsSync,readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const args=process.argv.slice(2), observe=args.length===1&&args[0]==='--r1-observe';
const r2=args.length===1&&args[0]==='--r2-decide';
if(args.length&&!observe&&!r2)throw Error('WEB_BUILD_MODE_INVALID');
const root=process.cwd(), web=resolve(root,'apps/web'), local=resolve(web,observe?'.local-manager-r1-observe':r2?'.local-manager-r2-decide':'.local-manager-e2e01'), dist=resolve(local,'dist');
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('base64');
const jsDigest='20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
if(observe||r2){const source=resolve(web,'src/vendor/leaflet-1.9.4');if(sha(resolve(source,'leaflet.js'))!==jsDigest||sha(resolve(source,'leaflet.css'))!=='p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=')throw Error('R1_LEAFLET_SOURCE_INTEGRITY');}
if(existsSync(local))throw Error('E2E01_WEB_BUILD_ALREADY_EXISTS');
mkdirSync(local);
const entry=observe?'../src/features/customer/ManagerObserveGatewayEntry.tsx':'../src/features/manager/LocalManagerE2E01.tsx';
writeFileSync(resolve(local,'index.html'),'<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GEOX Manager</title><div id="root"></div><script type="module" src="'+entry+'"></script></html>');
const {build}=await import(pathToFileURL(resolve(web,'node_modules/vite/dist/node/index.js')).href);
await build({configFile:false,root:local,base:'/manager-assets/',esbuild:{jsx:'automatic'},define:{'import.meta.env.VITE_GEOX_R2_DECIDE':JSON.stringify(r2?'1':'0')},resolve:{alias:{'@geox/contracts':resolve(root,'packages/contracts/src/index.ts')}},build:{outDir:dist,emptyOutDir:false}});
if(observe||r2){const assets=resolve(dist,'assets'),matches=readdirSync(assets).filter(n=>/^leaflet-[A-Za-z0-9_-]+\.js$/.test(n));if(matches.length!==1||sha(resolve(assets,matches[0]))!==jsDigest)throw Error('R1_LEAFLET_EMITTED_JS_INTEGRITY');console.log('R1_LEAFLET_SOURCE_AND_EMITTED_JS_INTEGRITY=PASS');}
console.log(observe?'R1_OBSERVE_FOUI_WEB_BUILT':r2?'R2_DECIDE_TEST_ONLY_WEB_BUILT':'E2E01_WEB_BUILT');
