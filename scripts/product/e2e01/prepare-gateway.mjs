// Patch a separate copy of the existing FDW gateway, preserving original login/CSRF/session/revocation.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {readManagerWebAssets,verifyManagerWebBuild,managerWebSourceIdentity} from './manager-web-assets.mjs';
import {hash,customerWorkspaceProfile} from './contract.mjs';
import {customerAdrLocalGatewayBinding} from './customer-adr-local-admission.mjs';
const args=process.argv.slice(3), observe=args.includes('--r1-observe'),verifyExisting=args.includes('--verify-existing'),r2=args.includes('--r2-decide'),candidateCopy=args.includes('--candidate-copy');
const customerArgs=args.filter(x=>x.startsWith('--customer-config='));
if(customerArgs.length>1||customerArgs.length&&!r2)throw Error('CUSTOMER_GATEWAY_MODE_INVALID');
const customerCfg=customerArgs.length?JSON.parse(readFileSync(resolve(customerArgs[0].slice('--customer-config='.length)),'utf8')):null;
if(customerCfg&&(customerCfg.customerWorkspace!=='TEST_ONLY'||customerCfg.r2DecisionWorkbench!=='TEST_ONLY'))throw Error('CUSTOMER_GATEWAY_CONFIG_INVALID');
const policy=customerCfg?JSON.parse(readFileSync(resolve(customerCfg.ownerPolicy),'utf8')):null;
const customer=customerCfg?customerWorkspaceProfile(policy,customerCfg.subject):null;
const adrEdge=customerAdrLocalGatewayBinding(customerCfg,customer,policy);
if(candidateCopy&&!customer)throw Error('CUSTOMER_CANDIDATE_COPY_REQUIRES_EXACT_CUSTOMER');
if(observe&&r2||!process.argv[2]||new Set(args).size!==args.length||args.some(a=>!['--r1-observe','--r2-decide','--verify-existing','--candidate-copy'].includes(a)&&!a.startsWith('--customer-config=')))throw Error('GATEWAY_MODE_INVALID');
const kit=resolve(process.argv[2]), root=process.cwd(), dist=resolve(root,observe?'apps/web/.local-manager-r1-observe/dist':r2?'apps/web/.local-manager-r2-decide/dist':'apps/web/.local-manager-e2e01/dist');
const candidateHead=candidateCopy?managerWebSourceIdentity(root).head:null;
// An approved ADR-enabled gateway cannot overwrite an already staged base
// candidate or a previous listener binding at the same source HEAD.
const adrSuffix=candidateCopy&&adrEdge?'-adr-'+hash(JSON.stringify([adrEdge,customerCfg?.r2CustomerAdrReviewerGateway??null])).slice(0,24):'';
const src=join(kit,'oidc-session-gateway.mjs'), dst=join(kit,customer?'oidc-session-gateway-'+customer.field_id+(candidateHead?'-'+candidateHead:'')+adrSuffix+'.mjs':observe?'oidc-session-gateway-r1-observe.mjs':r2?'oidc-session-gateway-r2-decide.mjs':'oidc-session-gateway-e2e01.mjs');
if(verifyExisting!==existsSync(dst))throw Error('GATEWAY_COPY_STATE_MISMATCH');
let s=readFileSync(src,'utf8').replace(/\r\n/g,'\n');
const expected=JSON.parse(readFileSync(new URL('./fdw-source-digests.json',import.meta.url),'utf8'));
if(hash(s.trimEnd())!==expected.gateway)throw Error('GATEWAY_SOURCE_DIGEST_MISMATCH');
import {deriveGateway,deriveObserveGateway} from './gateway-derive.mjs';
import {spawnSync} from 'node:child_process';
const {index,assets}=r2?verifyManagerWebBuild(root,dist,'r2-decide'):readManagerWebAssets(dist);
if(candidateCopy&&managerWebSourceIdentity(root).head!==candidateHead)throw Error('CUSTOMER_CANDIDATE_SOURCE_CHANGED');
const map=Object.fromEntries([[observe?'/customer/workspace':r2?'/manager/decisions':'/manager',index],...assets]);
s=observe?deriveObserveGateway(s,map,new URL('./gateway-derive.mjs',import.meta.url).href):deriveGateway(s,map,new URL('./contract.mjs',import.meta.url).href,r2,false,customer?.field_id??null,customer?.second_field_id??null,customer?.setup_enabled===true,adrEdge,customer?.additional_field_ids??[],customer?.additional_plan_write_ids??[],customer?.additional_boundary_write_ids??[],customer?.additional_work_ids??[],customer?.additional_operating_write_ids??[],customer?.additional_science_ids??[],customer?.additional_resource_ids??[],customer?.additional_measure_write_ids??[],customerCfg?.r2CustomerAdrReviewerGateway??null);
// Customer R2 only: retain the original verified FDW identity boundaries.
import {deriveManagerSessionContinuity} from './manager-session-continuity.mjs';
if(r2&&customer)s=deriveManagerSessionContinuity(s,new URL('./manager-session-continuity.mjs',import.meta.url).href);
// The existing product gateway callback/host is 14177, not the retained R1 port.
if(customer)s=s.replaceAll('14173','14177');
if((observe||r2)&&spawnSync(process.execPath,['--input-type=module','--check'],{input:s,encoding:'utf8'}).status!==0)throw Error('R1_GATEWAY_SYNTAX_INVALID');
if(verifyExisting){
 if(!readFileSync(dst).equals(Buffer.from(s,'utf8')))throw Error('GATEWAY_COPY_BYTES_CHANGED');
 console.log('PRIOR_GATEWAY_COPY_REUSED=PASS');
}else{
 writeFileSync(dst,s,{flag:'wx'});
 console.log('GATEWAY_COPY_PREPARED');
}

// Non-ADR consumers retain their current output; the trusted host can read
// the exact separately prepared ADR copy without guessing or scanning files.
if(adrSuffix)console.log('ADR_GATEWAY_CANDIDATE_FILE='+dst);
