import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createManagerAuthorizerV1} from '../src/auth/manager_authority_v1.ts';
import {registerManagerFieldCommandsV1} from '../src/routes/manager_field_commands_v1.ts';
import {registerManagerLandInventoryV1} from '../src/routes/manager_land_inventory_v1.ts';
import {customerWorkspaceProfile,customerWorkspaceDirectory,customerWorkspaceCreateBodyAllowed,customerAdditionalRegistrationGrantCurrent,customerWorkspaceStructuralRoute,customerWorkspaceLiveRoute,issuer,hash} from '../../../scripts/product/e2e01/contract.mjs';

const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const browserPath=process.env.GEOX_TEST_ADDITIONAL_FIELD_CHROMIUM;
test('TEST_ONLY manager can register exact additional slots, with no inherited writes and no replay onto a different slot',{skip:!pg},async t=>{
 const app=Fastify(),{PGlite}=await import(pathToFileURL(pg).href),db=new PGlite();
 let browser,withdrawOnInsert=false;
 t.after(async()=>{await browser?.close();await app.close();await db.close();});
 await db.exec(`
 CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,
  area_ha numeric,area_m2 numeric,geojson_json jsonb,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));`);
 const now=Date.now(),expires=new Date(now+3600000).toISOString();
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
 const basic={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,
  farm_name:'GEOX Independent Test Farm',revision:1,status:'ACTIVE',create_status:'ACTIVE',
  field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM'],approval_ref:'test-owner',expires_at:expires};
 const A=customerWorkspaceProfile(basic,subject).field_id;
 const B='field_customer_'+hash('geox.customer.secondary.v1|'+A.slice('field_customer_'.length)).slice(0,32);
 const C='field_customer_'+'c'.repeat(32),D='field_customer_'+'d'.repeat(32),E='field_customer_'+'e'.repeat(32);
 const row=(field_id,label,registration)=>({field_id,farm_id:'farm-test',status:'ACTIVE',approval_ref:'read-'+label,valid_until:expires,
   ...(registration?{registration:{status:'ACTIVE',approval_ref:'create-'+label,valid_until:expires}}:{})});
 let policy={...basic,r2_farm_scope:{farm_id:'farm-test',revision:1,status:'ACTIVE',approval_ref:'test-farm',valid_until:expires,field_ids:[A,B],
  second_access:{status:'ACTIVE',actions:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'],approval_ref:'read-b',valid_until:expires}},
  r2_independent_farm_setup:{mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'test-setup',valid_until:expires,actions:['CONFIRM_FARM_DIRECTORY']},
  r2_additional_field_reads:[row(C,'c',true),row(D,'d',true),row(E,'e',false)]};
 const revokeD=()=>{policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(x=>x.field_id===D?{...x,registration:{...x.registration,status:'REVOKED'}}:x)};};
 const query=async(sql,values)=>{
  const r=await db.query(sql,values);
  if(withdrawOnInsert&&sql.startsWith('INSERT INTO public.field_index_v1')&&values?.[3]===D){withdrawOnInsert=false;revokeD();}
  return {...r,rowCount:r.rows.length||r.affectedRows||0};
 };
 let queue=Promise.resolve();
 const pool={query,connect:async()=>{const prior=queue;let release;queue=new Promise(ok=>{release=ok;});await prior;return {query,release};}};
 const profile=customerWorkspaceProfile(policy,subject),scope=[profile.scope.tenant_id,profile.scope.project_id,profile.scope.group_id];
 for(const [id,name] of [[A,'TEST_ONLY 原田 A'],[B,'TEST_ONLY 原田 B']])
  await query("INSERT INTO public.field_index_v1 VALUES($1,$2,$3,$4,$5,$5,10,100000,NULL,'ACTIVE',1,1)",[...scope,id,name]);
 // E has authorization to read if registered, but not a registration slot.
 const registry={async relation(){return {ref:{id:'test-registry',version:'1'},value:{second_read:true,second_initial_write:false}};}};
 const read=()=>policy,dirs=customerWorkspaceDirectory(read,profile,
  async fid=>(await query('SELECT 1 FROM field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',[...scope,fid])).rows.length===1,()=>now,registry);
 let wrongMembership=false;
 const assertion=()=>({issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,
  membership_ref:wrongMembership?{...profile.membershipRef,id:'unrelated'}:profile.membershipRef,
  membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:hash('test-registration'),valid_until:expires});
 const authorizer=createManagerAuthorizerV1({issuer,canonicalTenantRef:profile.tenantRef,clock:()=>now,...dirs,
  identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(x){assert.equal(x,'TEST_ONLY');return {};},authorize:assertion,authorizeResource(_ctx,which){assert.equal(which.action,'CREATE_FIELD');return {};},invalidate(){}}});
 const base='/api/v1/manager/fields';
 const reg={isAdditional:fid=>profile.additional_registration_ids.includes(fid),isCurrent:g=>customerAdditionalRegistrationGrantCurrent(policy,profile,g,()=>now)};
 if(browserPath){
  const dist=resolve('apps/web/.local-manager-r2-decide/dist');
  app.get('/manager/decisions',async(_q,r)=>r.type('text/html').send(await readFile(join(dist,'index.html'))));
  app.get('/manager-assets/assets/:name',async(req,r)=>{
   const name=req.params.name;if(!/^[a-zA-Z0-9_.-]+$/.test(name))return r.code(404).send();
   return r.type(name.endsWith('.js')?'application/javascript':'text/css').send(await readFile(join(dist,'assets',name)));
  });
  app.get('/api/session',(req,r)=>req.headers.cookie?.includes('fixture_register=1')?{authenticated:true,csrf:'TEST_CSRF'}:r.code(401).send({authenticated:false}));
  app.get('/auth/login',(_q,r)=>r.header('set-cookie','fixture_register=1; Path=/; HttpOnly; SameSite=Strict').redirect('/manager/decisions'));
 }
 app.addHook('onRequest',async(req,reply)=>{
  if(!req.raw.url.startsWith('/api/v1/'))return;
  if(browserPath&&req.headers.cookie?.includes('fixture_register=1')){
   if(req.method!=='GET'&&req.headers['x-fdw-csrf']!=='TEST_CSRF')return reply.code(403).send({ok:false});
   req.headers.authorization='Bearer TEST_ONLY';
  }
  if(!customerWorkspaceStructuralRoute(req.method,req.raw.url,A,B,true,profile.additional_field_ids)||
     !customerWorkspaceLiveRoute(req.method,req.raw.url,profile,read,()=>now))return reply.code(403).send({ok:false});
 });
 app.addHook('preHandler',async(req,reply)=>{
  if(req.method==='POST'&&req.raw.url===base&&!customerWorkspaceCreateBodyAllowed(req.body,profile))return reply.code(403).send({ok:false});
 });
 registerManagerLandInventoryV1(app,pool,authorizer,profile.farm_name,reg);
 registerManagerFieldCommandsV1(app,pool,authorizer,{additionalRegistration:reg});
 const req=(method,url=base,payload)=>app.inject({method,url,...(payload?{payload}:{}),headers:{authorization:'Bearer TEST_ONLY'}});
 const get=()=>req('GET').then(r=>r.json());
 const initial=await get();
 assert.deepEqual(initial.fields.map(x=>x.field_id).sort(),[A,B].sort());
 assert.equal(initial.additional_registration_field_id,C);
 assert.equal((await req('POST',base,{name:'must not implicitly allocate any extra slot'})).statusCode,403);
 assert.equal((await req('POST',base,{field_id:E,name:'read-only is not registration'})).statusCode,403);
 assert.equal((await req('POST',base,{field_id:D,name:'cannot jump to another proposed slot'})).statusCode,403);
 wrongMembership=true;assert.equal((await req('POST',base,{field_id:C,name:'wrong member'})).statusCode,403);wrongMembership=false;
 const intended={field_id:C,name:'TEST_ONLY 自助登记 C',area_ha:7.5};
 if(browserPath){
  const host=await app.listen({host:'127.0.0.1',port:0}),{chromium,expect}=await import('@playwright/test');
  browser=await chromium.launch({executablePath:browserPath,headless:true,args:['--no-sandbox']});
  const page=await browser.newPage();
  await page.goto(host+'/manager/decisions');await page.getByRole('link',{name:'经理登录'}).click();
  const form=page.getByRole('region',{name:'登记获准的追加田块'});
  await form.getByLabel('追加田块名称',{exact:true}).fill(intended.name);
  await form.getByLabel('追加田块登记面积（ha，可留空）',{exact:true}).fill('7.5');
  const ack=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===base);
  await form.getByRole('button',{name:'确认登记追加田块',exact:true}).click();
  const response=await ack;assert(response.ok(),await response.text());assert.deepEqual(response.request().postDataJSON(),intended);
  const receipt=await response.json();assert.equal(receipt.field_id,C);assert.equal(receipt.field_access_grant_issued,false);
  await expect(page.getByRole('region',{name:'田块目录'}).getByRole('button',{name:/TEST_ONLY 自助登记 C/})).toBeVisible();
  await page.reload();await expect(page.getByRole('region',{name:'田块目录'}).getByRole('button',{name:/TEST_ONLY 自助登记 C/})).toBeVisible();
  console.log('TEST_ONLY_ADDITIONAL_REGISTRATION_BROWSER_PERSISTS_NO_NEW_GRANT=PASS');
 }else{
  const r=await req('POST',base,intended);assert.equal(r.statusCode,200,r.body);assert.equal(r.json().field_access_grant_issued,false);
 }
 const after=await get();assert.equal(after.fields.find(x=>x.field_id===C).area_ha,7.5);assert.equal(after.additional_registration_field_id,D);
 assert.equal((await req('POST',base,intended)).statusCode,403);
 assert.equal((await req('PUT',base+'/'+C,{expected_updated_ts_ms:0,name:'not writable'})).statusCode,403);
 withdrawOnInsert=true;
 const withdrawn=await req('POST',base,{field_id:D,name:'revoked during transaction'});assert.equal(withdrawn.statusCode,403,withdrawn.body);
 const end=await get();assert.equal(end.additional_registration_field_id,undefined);
 assert.deepEqual(end.fields.map(x=>x.field_id).sort(),[A,B,C].sort());
 assert.deepEqual((await db.query("SELECT field_id FROM public.field_index_v1 ORDER BY field_id")).rows.map(r=>r.field_id),[A,B,C].sort());
 assert.equal((await db.query("SELECT count(*)::int AS n FROM facts WHERE record_json->>'type'='field_created_v1'")).rows[0].n,1);
});
