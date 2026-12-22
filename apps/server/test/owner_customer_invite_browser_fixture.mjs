// Invoked only by the disposable native Keycloak opening harness.
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import {startOwnerCustomerInvite} from '../../../scripts/product/e2e01/owner-customer-invite.mjs';

assert.equal(process.env.GEOX_TEST_ONLY_NATIVE_OPENING,'1');
const [d,expiresAt,actions,layoutPath]=process.argv.slice(2);
const out=join(d,'customer');
const {server,url}=await startOwnerCustomerInvite({existingConfig:join(d,'existing-config.json'),outputDirectory:out,approvalRef:'test-only-opening',expiresAt,actions,layoutPath});
const target=new URL(url),origin=target.origin,cap=target.hash.slice(1);
const request=(route,body,overrides={})=>fetch(origin+route,{method:'POST',headers:{'content-type':'application/json',origin,'x-geox-owner-capability':cap,...overrides},body:JSON.stringify(body)});
let browser;
try{
 assert.equal((await fetch(origin+'/scope')).status,403);
 assert.equal((await request('/open',{username:'geox-customer-d2-intake',farmName:'TEST_ONLY 已开户独立农场',confirm:true},{origin:'https://untrusted.example'})).status,403);
 assert.equal(existsSync(out),false);
 browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage();await page.goto(url);
 await expect(page.getByText('本次已批准范围')).toBeVisible();
 await expect(page.locator('#scope')).toContainText('test-only-opening');
 await expect(page.locator('#scope')).toContainText('READ_FIELD_GEOMETRY');
 await page.getByLabel('客户登录名').fill('geox-customer-d2-intake');
 await page.getByLabel('农场名称').fill('TEST_ONLY 已开户独立农场');
 await page.getByLabel('我确认本次邀请在上述已批准范围内').check();
 await page.getByRole('button',{name:'开通客户'}).click();
 await expect(page.getByRole('status')).toContainText('ACCOUNT_AND_MEMBERSHIP_OPENED_CONFIG_PREPARED',{timeout:30000});
 const opening=JSON.parse(readFileSync(join(out,'OPENING.json'),'utf8'));
 assert.equal(opening.status,'ACCOUNT_AND_MEMBERSHIP_OPENED_CONFIG_PREPARED');assert.equal(opening.actual_identity_and_membership_verified,true);
 assert.equal(opening.service_started,false);assert.equal(opening.database_written,false);
 const paths=['OPENING.json','owner-land-grants.json','config.json'];const before=paths.map(p=>readFileSync(join(out,p)));
 await page.getByRole('button',{name:'只读核对本次开通'}).click();
 await expect(page.getByRole('status')).toContainText('ACCOUNT_ENABLED_MEMBERSHIP_AND_CONFIG_VERIFIED',{timeout:30000});
 assert.equal((await request('/open',{username:'geox-customer-repeated',farmName:'TEST_ONLY 拒绝重复开户',confirm:true})).status,409);
 for(let i=0;i<paths.length;i++)assert.deepEqual(readFileSync(join(out,paths[i])),before[i]);
 console.log('TEST_ONLY_OWNER_INVITATION_REAL_KEYCLOAK_BROWSER_AND_READ_ONLY_VERIFY=PASS');
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
