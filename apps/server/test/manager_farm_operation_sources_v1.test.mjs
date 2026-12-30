import test from 'node:test';
import assert from 'node:assert/strict';
import {createManagerAuthorizerV1,ManagerAuthorityErrorV1} from '../src/auth/manager_authority_v1.ts';

const ref=(id,version='V1')=>({issuer:'test-directory',id,version});
const now=Date.parse('2026-12-19T14:00:00.000Z'), ts=n=>new Date(n).toISOString();
const tenant=ref('tenant'), membership=ref('membership');
const binding=(field_id)=>({field_id,tenant_id:'tenant',project_id:'project',group_id:'group'});
const key={warehouse_id:'W',lot_id:'L1'};
const assertDeny=()=>err=>err instanceof ManagerAuthorityErrorV1&&err.message==='MANAGER_AUTHORITY_DENIED';
function fixture({enable=true,seed=true, mutateScope,mutateStock,allow,state={}}={}){
 const context=Symbol('verified');const counts={scope:0,stock:0};
 const assertion={issuer:'test-identity',subject:'manager-A',principal_kind:'HUMAN',canonical_tenant_ref:tenant,
  membership_ref:membership,membership_status:'ACTIVE',mapping_version:'mapping',credential_ref:'a'.repeat(64),valid_until:ts(now+9000)};
 const evidence={status:'ACTIVE',issuer:assertion.issuer,subject:assertion.subject,canonical_tenant_ref:tenant,
  membership_ref:membership,mapping_version:'mapping',source_ref:ref('scope'),checked_at:ts(now),valid_until:ts(now+9000)};
 const auth=createManagerAuthorizerV1({
  issuer:assertion.issuer,canonicalTenantRef:tenant,clock:()=>state.clock??now,
  identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){if(token!=='actual-fixture')throw Error();return context;},
   authorize(c){assert.equal(c,context);return assertion;},authorizeResource(){throw Error('unexpected create');},invalidate(){}},
  async resolveLandGrant({field_id,action}){if(!['A','B'].includes(field_id)||allow?.(field_id,action,counts)===false)return null;
   return {...evidence,...binding(field_id),source_ref:ref(field_id+'-'+action),actor_id:'manager',action};},
  ...(enable?{farmOperationSources:{
   async resolveFarmScope(){counts.scope++;const s={...evidence,purpose:'MANAGER_FARM_SCOPE',farm_id:'farm',tenant_id:'tenant',
    coverage:'COMPLETE',fields:['A','B'].map(binding)};return mutateScope?mutateScope(s,counts):s;},
   ...(seed?{async resolveSharedSeedStock(input){assert.equal(input.farm_id,'farm');assert.equal(input.assertion.subject,'manager-A');counts.stock++;const b={...evidence,purpose:'READ_SHARED_SEED_STOCK',farm_id:'farm',tenant_id:'tenant',
     farm_source_ref:ref('scope'),source_ref:ref('W-L1'),...key,allowed_field_ids:['A','B'],unit:'SEED',net_available_seeds:2500000};
     return mutateStock?mutateStock(b,counts):b;}}:{})
  }}:{})
 });
 return {auth,counts,read:(field='A',lot=key)=>auth.readFarmOperationSources('actual-fixture',field,lot)};
}
test('legacy authorizer adds no farm capability if no trusted provider is composed',async()=>{
 const {auth,counts}=fixture({enable:false});
 assert.equal(auth.readFarmOperationSources,undefined);
 assert.equal((await auth.authorize('actual-fixture','A','READ_FIELD_GEOMETRY')).field_id,'A');
 assert.deepEqual(counts,{scope:0,stock:0});
});
test('independent same-farm and exact-lot proofs bind to existing manager grants',async()=>{
 const {read,counts}=fixture();const result=await read('A',{...key,farm_id:'untrusted-display-id'});
 assert.deepEqual(result,{farm_id:'farm',scope_ref:ref('scope'),valid_until_ms:now+9000,coverage:'COMPLETE',fields:['A','B'].map(binding),
  stock:{...key,net_available_seeds:2500000,source_ref:ref('W-L1')}});
 assert.deepEqual(counts,{scope:2,stock:2});
});
test('invalid login and ungranted field never call the sources',async()=>{
 const {auth,read,counts}=fixture();
 await assert.rejects(()=>auth.readFarmOperationSources('wrong','A',key),assertDeny());
 await assert.rejects(()=>read('C'),assertDeny());assert.deepEqual(counts,{scope:0,stock:0});
});
test('a missing plan read or partial directory excludes the full-farm stock view',async()=>{
 for(const opts of [{allow:(f,a)=>f!=='B'||a!=='READ_FIELD_PROGRAM'},{mutateScope:s=>({...s,coverage:'PARTIAL'})}]){
  const {read,counts}=fixture(opts);const r=await read();
  assert.equal(r.coverage,'PARTIAL');assert.equal(r.stock,null);assert.equal(counts.stock,0);
  assert.equal(r.fields.length,opts.allow?1:2);
 }
});
test('a missing stock provider or an absent independent stock read retains only field evidence',async()=>{
 for(const opts of [{seed:false},{mutateStock:()=>null}]){
  const {read}=fixture(opts);const r=await read();assert.equal(r.coverage,'COMPLETE');assert.equal(r.stock,null);
 }
});
test('missing farm identity, duplicate fields or a renewed farm scope rejects',async()=>{
 for(const mutateScope of [s=>({...s,farm_id:''}),s=>({...s,fields:[s.fields[0],s.fields[0]]}),
    (s,c)=>c.scope===2?{...s,source_ref:ref('scope','V2')}:s]){
  await assert.rejects(()=>fixture({mutateScope}).read(),assertDeny());
 }
});
test('warehouse or lot changes at same version, different farm or stock authority denies',async()=>{
 for(const mutateStock of [b=>({...b,lot_id:'L2'}),b=>({...b,warehouse_id:'W2'}),
   b=>({...b,farm_id:'other'}),b=>({...b,allowed_field_ids:['A']}),b=>({...b,purpose:'TRANSFER_SEED_STOCK'}),
   b=>({...b,farm_source_ref:ref('scope','old')}),b=>({...b,subject:'another-manager'})]){
  await assert.rejects(()=>fixture({mutateStock}).read(),assertDeny());
 }
});
test('revocation between checks or changed stock snapshot suppresses the result',async()=>{
 for(const opts of [
  {allow:(field,action,c)=>!(field==='B'&&c.scope===2)},
  {mutateStock:(b,c)=>c.stock===2?null:b},
  {mutateStock:(b,c)=>c.stock===2?{...b,source_ref:ref('W-L1','V2')}:b},
  {mutateStock:(b,c)=>c.stock===2?{...b,net_available_seeds:b.net_available_seeds-1}:b}
 ])await assert.rejects(()=>fixture(opts).read(),assertDeny());
});
