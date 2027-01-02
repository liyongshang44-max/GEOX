import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync,readdirSync,readFileSync,cpSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {readManagerWebAssets,managerWebSourceIdentity,writeManagerWebBuildReceipt,verifyManagerWebBuild} from './manager-web-assets.mjs';

const base='/manager-assets/assets/';
const valid=`<script type="module" src="${base}entry-1.js"></script><link rel="stylesheet" href='${base}styles-1.css'>`;
function fixture(t,html=valid){
 const dir=mkdtempSync(join(tmpdir(),'geox-web-assets-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const dist=join(dir,'dist'), assets=join(dist,'assets'), index=join(dist,'index.html');
 mkdirSync(assets,{recursive:true});
 writeFileSync(index,html);
 for(const name of ['styles-1.css','leaflet-1.js','entry-1.js'])writeFileSync(join(assets,name),'test');
 return {dir,dist,assets,index};
}
test('returns the same deterministic asset mapping used by gateway',t=>{
 const {dir,dist,index,assets}=fixture(t);
 assert.deepEqual(readManagerWebAssets(dist),{index,assets:['entry-1.js','leaflet-1.js','styles-1.css'].map(n=>[base+n,join(assets,n)])});
 assert.deepEqual(readdirSync(dir),['dist']);
});
test('missing exact entry is rejected even while Leaflet and CSS remain',t=>{
 const {dist,assets}=fixture(t);
 rmSync(join(assets,'entry-1.js'));
 assert.throws(()=>readManagerWebAssets(dist),/WEB_BUILD_ENTRY_ASSET_NOT_SERVED/);
});
test('missing exact stylesheet is rejected',t=>{
 const {dist,assets}=fixture(t);
 rmSync(join(assets,'styles-1.css'));
 assert.throws(()=>readManagerWebAssets(dist),/WEB_BUILD_ENTRY_ASSET_NOT_SERVED/);
});
test('rejects references outside the gateway mapping',async t=>{
 for(const replacement of [base+'../entry-1.js',base+'entry-1.js?download=1','/assets/entry-1.js','https://example.test/entry-1.js']){
  await t.test(replacement,t=>{
   const {dist}=fixture(t,valid.replace(base+'entry-1.js',replacement));
   assert.throws(()=>readManagerWebAssets(dist),/WEB_BUILD_ENTRY_ASSET_NOT_SERVED/);
  });
 }
});
test('a zero-byte file, directory, or symlink cannot stand in for the entry',async t=>{
 for(const kind of ['empty','directory','symlink']){
  await t.test(kind,t=>{
   const {dist,assets}=fixture(t), entry=join(assets,'entry-1.js');
   rmSync(entry);
   if(kind==='empty')writeFileSync(entry,'');
   if(kind==='directory')mkdirSync(entry);
   if(kind==='symlink')symlinkSync(join(assets,'leaflet-1.js'),entry);
   assert.throws(()=>readManagerWebAssets(dist),/WEB_BUILD_ASSET_NOT_REGULAR/);
  });
 }
});

function sourceFixture(t){
 const f=fixture(t);
 const git=(...args)=>execFileSync('git',['-C',f.dir,...args],{stdio:'ignore'});
 git('init','-q');
 git('config','user.email','fixture@example.invalid');git('config','user.name','Fixture');
 mkdirSync(join(f.dir,'apps/web/src'),{recursive:true});
 const source=join(f.dir,'apps/web/src/entry.tsx');writeFileSync(source,'original');
 git('add','apps/web/src/entry.tsx');git('commit','-qm','original');
 return {...f,git,source};
}
test('R2 launch preflight requires an exact source and output receipt',t=>{
 const {dir,dist,assets}=sourceFixture(t);
 assert.throws(()=>verifyManagerWebBuild(dir,dist,'r2-decide'),/WEB_BUILD_RECEIPT_REQUIRED/);
 const before=managerWebSourceIdentity(dir);
 writeManagerWebBuildReceipt(dir,dist,'r2-decide',before);
 assert.deepEqual(verifyManagerWebBuild(dir,dist,'r2-decide'),readManagerWebAssets(dist));
 assert.throws(()=>verifyManagerWebBuild(dir,dist,'e2e01'),/WEB_BUILD_SOURCE_VERSION_MISMATCH/);
 writeFileSync(join(assets,'entry-1.js'),'changed after build');
 assert.throws(()=>verifyManagerWebBuild(dir,dist,'r2-decide'),/WEB_BUILD_OUTPUT_DIGEST_MISMATCH/);
});
test('unchanged dirty source survives a Git object abbreviation change, while source edits still require rebuild',t=>{
 const {dir,dist,git,source}=sourceFixture(t);
 writeFileSync(source,'dirty candidate');
 git('config','core.abbrev','7');
 const before=managerWebSourceIdentity(dir);
 writeManagerWebBuildReceipt(dir,dist,'r2-decide',before);
 // Fetching unrelated objects can increase Git's automatic abbreviation length.
 // The actual source/tree/HEAD and built output have not changed.
 git('config','core.abbrev','12');
 assert.deepEqual(managerWebSourceIdentity(dir),before);
 assert.deepEqual(verifyManagerWebBuild(dir,dist,'r2-decide',{allowDirty:true}),readManagerWebAssets(dist));
 writeFileSync(source,'real source edit');
 assert.throws(()=>verifyManagerWebBuild(dir,dist,'r2-decide',{allowDirty:true}),/WEB_BUILD_SOURCE_VERSION_MISMATCH/);
});

test('a fresh clean checkout at a different exact HEAD cannot reuse the old UI',t=>{
 const {dir,dist,git,source}=sourceFixture(t);
 writeManagerWebBuildReceipt(dir,dist,'r2-decide',managerWebSourceIdentity(dir));
 writeFileSync(source,'next version');git('add','apps/web/src/entry.tsx');git('commit','-qm','next');
 assert.throws(()=>verifyManagerWebBuild(dir,dist,'r2-decide'),/WEB_BUILD_SOURCE_VERSION_MISMATCH/);
});
test('development reuse is limited to the same dirty snapshot; launch stays clean-only',t=>{
 const {dir,dist,source}=sourceFixture(t);
 writeFileSync(source,'dirty');const before=managerWebSourceIdentity(dir);
 assert.equal(before.dirty,true);
 writeManagerWebBuildReceipt(dir,dist,'r2-decide',before);
 assert.throws(()=>verifyManagerWebBuild(dir,dist,'r2-decide'),/WEB_BUILD_SOURCE_NOT_CLEAN/);
 assert.deepEqual(verifyManagerWebBuild(dir,dist,'r2-decide',{allowDirty:true}),readManagerWebAssets(dist));
 writeFileSync(join(dir,'apps/web/src/new.tsx'),'new');
 assert.throws(()=>verifyManagerWebBuild(dir,dist,'r2-decide',{allowDirty:true}),/WEB_BUILD_SOURCE_VERSION_MISMATCH/);
});
test('refuses to stamp output if the source changed during build',t=>{
 const {dir,dist,source}=sourceFixture(t);
 const before=managerWebSourceIdentity(dir);writeFileSync(source,'changed');
 assert.throws(()=>writeManagerWebBuildReceipt(dir,dist,'r2-decide',before),/WEB_BUILD_SOURCE_CHANGED_DURING_BUILD/);
});

test('candidate gateway staging rejects missing customer configuration before any filesystem write',t=>{
 const {dir}=fixture(t), before=readdirSync(dir);
 const script=new URL('./prepare-gateway.mjs',import.meta.url);
 assert.throws(()=>execFileSync(process.execPath,[fileURLToPath(script),dir,'--r2-decide','--candidate-copy'],{stdio:'pipe'}),/CUSTOMER_CANDIDATE_COPY_REQUIRES_EXACT_CUSTOMER/);
 assert.deepEqual(readdirSync(dir),before);
});

// Real original FDW gateway bytes are supplied by the existing private
// acceptance fixture, not manufactured or retrieved from a customer host.
test('ADR listener-specific gateway copies preserve the same-HEAD base and previous listener copy', {skip:!process.env.GEOX_TEST_FDW_GATEWAY_SOURCE},t=>{
 const f=sourceFixture(t),kit=join(f.dir,'kit'),ownerPolicy=join(f.dir,'owner.json'),configPath=join(f.dir,'config.json');
 mkdirSync(kit);cpSync(process.env.GEOX_TEST_FDW_GATEWAY_SOURCE,join(kit,'oidc-session-gateway.mjs'));
 const out=join(f.dir,'apps/web/.local-manager-r2-decide/dist');mkdirSync(out,{recursive:true});cpSync(f.dist,out,{recursive:true});
 writeManagerWebBuildReceipt(f.dir,out,'r2-decide',managerWebSourceIdentity(f.dir));
 const subject='90cfa68e-fda1-4eb9-82d1-2128595dba57',until=new Date(Date.now()+300000).toISOString();
 const policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'Isolated gateway',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:[],approval_ref:'owner-land',expires_at:until};
 writeFileSync(ownerPolicy,JSON.stringify(policy));
 const cfg={customerWorkspace:'TEST_ONLY',r2DecisionWorkbench:'TEST_ONLY',writeAdmitted:true,subject,ownerPolicy,fdwKit:kit};
 const script=fileURLToPath(new URL('./prepare-gateway.mjs',import.meta.url));
 const run=(c,verify=false)=>{writeFileSync(configPath,JSON.stringify(c));return execFileSync(process.execPath,[script,kit,'--r2-decide','--candidate-copy',...(verify?['--verify-existing']:[]),'--customer-config='+configPath],{cwd:f.dir,encoding:'utf8'});};
 run(cfg);
 const base=readdirSync(kit).filter(x=>x.startsWith('oidc-session-gateway-field_customer_'))[0];
 const baseBytes=readFileSync(join(kit,base));
 const field=base.match(/(field_customer_[a-f0-9]{32})-/)[1];
 const edge={mode:'TEST_ONLY',field_id:field,route_approval_ref:'isolated-proof',valid_until:until,slots:[],pdf_registration_sources:[{selectionId:'approved-origin',display_name:'Isolated proof'}]};
 const adr=port=>({...cfg,r2CustomerAdrSourceGateway:edge,r2CustomerAdrReviewerGateway:{mode:'TEST_ONLY',origin:'http://127.0.0.1:'+port,route_approval_ref:edge.route_approval_ref}});
 const first=run(adr(32123)).match(/ADR_GATEWAY_CANDIDATE_FILE=(.*)/)[1];
 const firstBytes=readFileSync(first);
 assert.match(run(adr(32123),true),/PRIOR_GATEWAY_COPY_REUSED=PASS/);
 const second=run(adr(32124)).match(/ADR_GATEWAY_CANDIDATE_FILE=(.*)/)[1];
 assert.notEqual(first,second);assert.notEqual(first,join(kit,base));
 assert.deepEqual(readFileSync(first),firstBytes);assert.deepEqual(readFileSync(join(kit,base)),baseBytes);
 assert.match(run(cfg,true),/PRIOR_GATEWAY_COPY_REUSED=PASS/);
});
