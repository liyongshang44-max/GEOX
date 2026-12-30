import test from 'node:test';
import assert from 'node:assert/strict';
import {managerSessionFromLogin,ensureManagerAccess,revokeManagerSession} from './manager-session-continuity.mjs';
// Synthetic identity claims ONLY; actual FDW verifies signed JWTs independently.
const token=(sub='manager',extra={})=>'synthetic.'+Buffer.from(JSON.stringify({iss:'https://auth.test/realms/test',sub,azp:'fdw-site',sid:'test-session',...extra})).toString('base64url')+'.signature';
const base=0;
const initial=()=>({access_token:token(),id_token:'id',expires_in:60,refresh_token:'refresh-1',refresh_expires_in:7200});
function fixture(options={}){
 let at=options.at??20000,refresh=0,inspections=0,revoked=[];
 const session=managerSessionFromLogin(initial(),'csrf',{now:base,reviewer:options.reviewer??false});
 const sessions=new Map([['a',session]]),item={id:'a',session};
 const deps={item,sessions,now:()=>at,exchange:async r=>{refresh++;assert.equal(r,'refresh-1');return {access_token:token(),expires_in:60,refresh_token:'refresh-2',refresh_expires_in:7200};},introspect:async t=>{inspections++;assert.equal(t,token());return true;},revoke:async t=>{revoked.push(t);return true;}};
 return {session,sessions,item,deps,setAt:n=>at=n,counts:()=>({refresh,inspections}),revoked};
}
test('active manager renews once across concurrent requests, same CSRF and hard cap',async()=>{
 const f=fixture();
 assert.equal(f.session.expires,3600000);
 assert.deepEqual(await Promise.all([ensureManagerAccess(f.deps),ensureManagerAccess(f.deps),ensureManagerAccess(f.deps)]),[true,true,true]);
 assert.deepEqual(f.counts(),{refresh:1,inspections:1});
 assert.equal(f.session.csrf,'csrf');assert.equal(f.session.refreshToken,'refresh-2');assert.equal(f.session.accessExpires,80000);assert.equal(f.session.expires,3600000);
});
test('no renewal far from expiry, already-expired access or reviewer session',async()=>{
 const f=fixture({at:1000});assert.equal(await ensureManagerAccess(f.deps),true);assert.deepEqual(f.counts(),{refresh:0,inspections:0});
 f.setAt(60000);assert.equal(await ensureManagerAccess(f.deps),false);
 const reviewer=fixture({reviewer:true});assert.equal(reviewer.session.refreshToken,undefined);assert.equal(reviewer.session.expires,60000);assert.equal(await ensureManagerAccess(reviewer.deps),true);assert.deepEqual(reviewer.counts(),{refresh:0,inspections:0});
});
test('inactive token, failed refresh, wrong identity, and absolute expiry fail closed',async()=>{
 const f=fixture();f.deps.introspect=async()=>false;assert.equal(await ensureManagerAccess(f.deps),false);assert.equal(f.sessions.size,0);assert.equal(f.counts().refresh,0);
 const g=fixture();g.deps.exchange=async()=>{throw Error('invalid_grant');};assert.equal(await ensureManagerAccess(g.deps),false);assert.equal(g.sessions.size,0);
 const h=fixture();h.deps.exchange=async()=>({access_token:token('wrong'),refresh_token:'wrong-refresh',expires_in:60});assert.equal(await ensureManagerAccess(h.deps),false);assert.equal(h.sessions.size,0);assert.deepEqual(h.revoked,['wrong-refresh',token('wrong')]);
 const k=fixture();k.session.expires=20000;assert.equal(await ensureManagerAccess(k.deps),false);assert.deepEqual(k.counts(),{refresh:0,inspections:0});
});
test('logout racing rotation cannot revive a deleted session and issued tokens are revoked',async()=>{
 const f=fixture();f.deps.exchange=async()=>{f.sessions.delete('a');return {access_token:token(),refresh_token:'refresh-2',expires_in:60};};
 assert.equal(await ensureManagerAccess(f.deps),false);assert.equal(f.sessions.size,0);assert.deepEqual(f.revoked,['refresh-2',token()]);
 const g=fixture();assert.equal(await revokeManagerSession(g.session,g.deps.revoke),true);assert.deepEqual(g.revoked,['refresh-1',token()]);
});
test('missing refresh token metadata falls back to old bounded access lifetime',()=>{
 const s=managerSessionFromLogin({...initial(),refresh_expires_in:undefined},'csrf',{now:base});
 assert.equal(s.expires,60000);assert.equal(s.refreshToken,undefined);
});
