// Patch a separate copy of the existing FDW gateway, preserving original login/CSRF/session/revocation.
import {readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {hash} from './contract.mjs';
const args=process.argv.slice(3), observe=args.includes('--r1-observe'),verifyExisting=args.includes('--verify-existing'),r2=args.includes('--r2-decide');
if(observe&&r2||!process.argv[2]||new Set(args).size!==args.length||args.some(a=>!['--r1-observe','--r2-decide','--verify-existing'].includes(a)))throw Error('GATEWAY_MODE_INVALID');
const kit=resolve(process.argv[2]), root=process.cwd(), dist=resolve(root,observe?'apps/web/.local-manager-r1-observe/dist':r2?'apps/web/.local-manager-r2-decide/dist':'apps/web/.local-manager-e2e01/dist');
const src=join(kit,'oidc-session-gateway.mjs'), dst=join(kit,observe?'oidc-session-gateway-r1-observe.mjs':r2?'oidc-session-gateway-r2-decide.mjs':'oidc-session-gateway-e2e01.mjs');
if(verifyExisting!==existsSync(dst))throw Error('GATEWAY_COPY_STATE_MISMATCH');
let s=readFileSync(src,'utf8').replace(/\r\n/g,'\n');
const expected=JSON.parse(readFileSync(new URL('./fdw-source-digests.json',import.meta.url),'utf8'));
if(hash(s.trimEnd())!==expected.gateway)throw Error('GATEWAY_SOURCE_DIGEST_MISMATCH');
import {deriveGateway,deriveObserveGateway} from './gateway-derive.mjs';
import {spawnSync} from 'node:child_process';
const assets=readdirSync(join(dist,'assets')).filter(x=>/^[A-Za-z0-9_.-]+\.(js|css|woff2?|png|svg)$/.test(x));
if(!assets.some(x=>x.endsWith('.js'))||!existsSync(join(dist,'index.html')))throw Error('WEB_BUILD_REQUIRED');
const map=Object.fromEntries([[observe?'/customer/workspace':r2?'/manager/decisions':'/manager',join(dist,'index.html')],...assets.map(x=>['/manager-assets/assets/'+x,join(dist,'assets',x)])]);
s=observe?deriveObserveGateway(s,map,new URL('./gateway-derive.mjs',import.meta.url).href):deriveGateway(s,map,new URL('./contract.mjs',import.meta.url).href,r2);
if((observe||r2)&&spawnSync(process.execPath,['--input-type=module','--check'],{input:s,encoding:'utf8'}).status!==0)throw Error('R1_GATEWAY_SYNTAX_INVALID');
if(verifyExisting){
 if(!readFileSync(dst).equals(Buffer.from(s,'utf8')))throw Error('GATEWAY_COPY_BYTES_CHANGED');
 console.log('PRIOR_GATEWAY_COPY_REUSED=PASS');
}else{
 writeFileSync(dst,s,{flag:'wx'});
 console.log('GATEWAY_COPY_PREPARED');
}
