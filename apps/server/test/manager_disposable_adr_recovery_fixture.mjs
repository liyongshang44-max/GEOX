// TEST_ONLY: one independently admitted private ADR checkpoint is recovered
// together with the existing disposable customer product stores. No real grants.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createCustomerAdrNativeCompositionV1} from '../../../scripts/product/e2e01/customer-adr-native-composition.mjs';
import {composeCustomerAdrLocalAdmission,customerAdrLocalGatewayBinding,customerAdrSourceGatewayRoute} from '../../../scripts/product/e2e01/customer-adr-local-admission.mjs';
import {issuer,hash} from '../../../scripts/product/e2e01/contract.mjs';

export async function openDisposableAdrRecoveryV1({source,profile,policy,subject,expires,field}){
 assert.equal(execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:source,encoding:'utf8'}).trim(),'f7bebfbcef9a3a3e1274441e5af3cec3b04ea2b7');
 assert.equal(execFileSync('git',['status','--porcelain','--untracked-files=no'],{cwd:source,encoding:'utf8'}).trim(),'');
 const load=p=>import(pathToFileURL(join(source,p)).href);
 const {createDynamicPdfCustomerFixtureV1,makeSowingPreviewPdf}=await load('acceptance/source-materialization/customer-private-pdf-dynamic-customer.fixture.mjs');
 const {openCustomerPrivatePdfRuntimeV1:open}=await load('deploy/adr-pilot-host/customer-private-pdf-runtime-v1.mjs');
 const bytes=makeSowingPreviewPdf(),actor={type:'USER',principalId:subject,organizationId:profile.organizationRef.id,tenantId:profile.scope.tenant_id};
 const fx=createDynamicPdfCustomerFixtureV1({original:bytes,actor,reviewerActor:{...actor,principalId:'isolated-independent-adr-reviewer'},fieldId:field,targetCountry:'NL'});
 let composition,entry,restoredPath,snapshot;
 try{
  fx.grantPdfExtraction();fx.state.close();
  const config={r2DecisionWorkbench:'TEST_ONLY',customerWorkspace:'TEST_ONLY',writeAdmitted:true,subject,
   r2CustomerAdrSourceGateway:{mode:'TEST_ONLY',field_id:field,route_approval_ref:'isolated-recovery-pdf-route',valid_until:expires,slots:[],pdf_registration_sources:[{selectionId:fx.sourceSelection,display_name:fx.displayName}]}};
  const readBinding=()=>customerAdrLocalGatewayBinding(config,profile,policy,Date.now);
  const binding=readBinding();
  const route={mode:'TEST_ONLY',fieldId:field,approvalRef:binding.route_approval_ref,validUntil:expires,pdfSlots:[],sourceSelections:[fx.sourceSelection]};
  const authority={...fx.runtimeAuthority,assertRouteAdmission:b=>{try{return readBinding().route_approval_ref===b.approvalRef;}catch{return false;}},
   authenticateCustomer:()=>null,resolveSowingSelection:()=>null,resolvePhosphorusSelection:()=>null};
  function reopen(statePath){
   const runtime=open({testOnly:true,statePath,clock:fx.clock,route,authority});
   try{
    composition=createCustomerAdrNativeCompositionV1({runtime,organizationId:actor.organizationId,
     resolveGrant:async({assertion:a,action})=>{
      if(a.subject!==subject||!['REGISTER_PDF_ORIGINAL','READ_PDF_ORIGINAL','DRAFT_PDF_CLAIMS'].includes(action))return null;
      const now=Date.now();return {status:'ACTIVE',issuer,subject,canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,
       mapping_version:a.mapping_version,source_ref:{issuer,id:'isolated-recovery-source-'+action,version:'1'},organization_id:actor.organizationId,tenant_id:actor.tenantId,
       checked_at:new Date(now).toISOString(),valid_until:new Date(Math.min(Date.parse(expires),now+15000)).toISOString(),action};
     },resolveReviewedSelection:()=>null});
    entry=composeCustomerAdrLocalAdmission({binding,profile,readCurrentBinding:readBinding,backend:composition.backend});
   }catch(e){runtime.close();throw e;}
  }
  reopen(fx.statePath);
  return Object.freeze({
   get entry(){return entry;},
   routeAllowed:(method,path)=>customerAdrSourceGatewayRoute(method,path,binding,Date.now),
   bytes,displayName:fx.displayName,sourceSelection:fx.sourceSelection,originalHash:'sha256:'+hash(bytes),
   async coldCopyAndRestore(){
    composition.close();snapshot=await readFile(fx.statePath);
    const dir=join(dirname(fx.statePath),'joined-cold-restore');
    await mkdir(dir,{mode:0o700});restoredPath=join(dir,'state.json');
    await writeFile(restoredPath,snapshot,{flag:'wx',mode:0o600});
    reopen(restoredPath);
   },
   async assertRestoredUnchanged(){assert(restoredPath&&snapshot);assert.deepEqual(await readFile(restoredPath),snapshot);assert.deepEqual(await readFile(fx.statePath),snapshot);return hash(snapshot);},
   revokeSourceProof:()=>fx.revokeSourceProof(),
   close(){try{composition?.close();}finally{fx.close();}}
  });
 }catch(e){try{composition?.close();}finally{fx.close();}throw e;}
}
