// Node 24, loopback-only, OIDC Authorization Code + PKCE session gateway.
// API adapter only; this is NOT a second GEOX Site or an identity authority.
// Integrate with the *existing* V12 Site by an explicitly reviewed same-origin proxy.
import {createServer} from 'node:http';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const base=dirname(fileURLToPath(import.meta.url));
const cfg=JSON.parse(readFileSync(join(base,'.local','runtime-config.json'),'utf8'));
const issuer='https://auth.fdw.localhost:18443/realms/fdw-local';
const oauthBase=issuer+'/protocol/openid-connect';
const callbackUrl='http://127.0.0.1:14173/auth/callback';
const gatewayBase='http://127.0.0.1:14173';
const siteClientId='fdw-site';
const fdwService='http://127.0.0.1:14174';
if(process.versions.node.split('.')[0]!=='24')throw new Error('NODE_24_REQUIRED');
if(!cfg.keycloakClientSecret || cfg.expectedHead!=='526138b81d35688b28c9184d665b6e972899a0c0')throw new Error('GATEWAY_CONFIG_UNQUALIFIED');
const adminCookieFlag='HttpOnly; SameSite=Lax; Path=/';
const pending=new Map(),sessions=new Map();
const opaque=()=>randomBytes(32).toString('base64url');
const cookie=(name,value,ttl)=>`${name}=${value}; ${adminCookieFlag}; Max-Age=${ttl}`;
function parseCookie(input=''){return Object.fromEntries(input.split(';').map(x=>x.trim().split('=')).filter(x=>x.length===2));}
const send=(res,status,body,headers={})=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer',...headers});res.end(JSON.stringify(body));};
const abort=(res,code,status=403)=>send(res,status,{error:code});
function same(a,b){if(typeof a!=='string'||typeof b!=='string')return false;const aa=Buffer.from(a),bb=Buffer.from(b);return aa.length===bb.length&&timingSafeEqual(aa,bb);}
const noCache={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
async function tokenRequest(form){const response=await fetch(oauthBase+'/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({...form,client_id:siteClientId,client_secret:cfg.keycloakClientSecret})});if(!response.ok)throw new Error('KEYCLOAK_TOKEN_EXCHANGE_FAILED');return response.json();}
async function revoke(token){const r=await fetch(oauthBase+'/revoke',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token,client_id:siteClientId,client_secret:cfg.keycloakClientSecret})});return r.ok;}
function sessionFrom(req){const id=parseCookie(req.headers.cookie).fdw_session;const session=sessions.get(id);if(!session||session.expires<Date.now()){sessions.delete(id);return null;}return{id,session};}
function safeForward(pathname,method){
 if(!['GET','POST','PATCH'].includes(method))return false;
 if(['/api/bootstrap','/api/resources','/api/cases','/api/field-data','/api/field-data/import','/api/p16','/api/p16/report','/api/water-ledger'].includes(pathname))return true;
 return /^\/api\/cases\/[A-Za-z0-9._-]{1,180}(?:\/(review|decision|external-record|report|alternatives|context-refresh|manual-operations|followups|workflow|inspection-ledger|upstream-evidence))?$/.test(pathname);
}
const server=createServer(async(req,res)=>{
 try{
  if(req.headers.host!=='127.0.0.1:14173')return abort(res,'LOOPBACK_HOST_REQUIRED',403);
  const url=new URL(req.url,gatewayBase),path=url.pathname,method=req.method;
  if(path==='/auth/login'&&method==='GET'){
   const id=opaque(),state=opaque(),verifier=opaque(),nonce=opaque(),challenge=createHash('sha256').update(verifier).digest('base64url');
   pending.set(id,{state,verifier,nonce,expires:Date.now()+300_000});
   if(pending.size>40)pending.clear();
   const auth=new URL(oauthBase+'/auth');
   for(const [k,v]of Object.entries({client_id:siteClientId,response_type:'code',scope:'openid',redirect_uri:callbackUrl,code_challenge_method:'S256',code_challenge:challenge,state,nonce}))auth.searchParams.set(k,v);
   res.writeHead(302,{location:auth.toString(),'set-cookie':cookie('fdw_pending',id,300),...noCache});return res.end();
  }
  if(path==='/auth/callback'&&method==='GET'){
   const id=parseCookie(req.headers.cookie).fdw_pending,p=pending.get(id);pending.delete(id);
   if(!p||p.expires<Date.now()||!same(url.searchParams.get('state'),p.state)||!url.searchParams.get('code'))return abort(res,'OIDC_CALLBACK_STATE_INVALID');
   const result=await tokenRequest({grant_type:'authorization_code',code:url.searchParams.get('code'),redirect_uri:callbackUrl,code_verifier:p.verifier});
   if(typeof result.access_token!=='string'||typeof result.id_token!=='string'||!Number.isFinite(result.expires_in)||result.expires_in<=0)return abort(res,'OIDC_TOKEN_RESPONSE_INVALID');
   // Client secret, exact code redirect, state, PKCE and TLS bind this result.
   // All FDW business requests independently revalidate JWT, live introspection
   // and Keycloak userinfo group; do not treat this session as business authority.
   const sessionId=opaque(),csrf=opaque(),expires=Date.now()+Math.min(result.expires_in,3600)*1000;
   if(sessions.size>=25){sessions.clear();return abort(res,'LOGIN_CAPACITY_EXCEEDED',503);}
   sessions.set(sessionId,{token:result.access_token,idToken:result.id_token,csrf,expires});
   res.writeHead(302,{location:'/auth/complete','set-cookie':[cookie('fdw_pending','',0),cookie('fdw_session',sessionId,Math.floor((expires-Date.now())/1000))],...noCache});return res.end();
  }
  if(path==='/auth/complete'&&method==='GET')return send(res,200,{authenticated:Boolean(sessionFrom(req)),message:'Return to original V12 Site after same-origin route integration; business authority requires separate FDW verification.'});
  if(path==='/api/session'&&method==='GET'){
   const item=sessionFrom(req);return send(res,200,item?{authenticated:true,csrf:item.session.csrf,expiresAt:new Date(item.session.expires).toISOString()}:{authenticated:false});
  }
  if(path==='/auth/logout'&&method==='POST'){
   const item=sessionFrom(req);
   if(!item)return abort(res,'SESSION_REQUIRED',401);
   if(!same(req.headers['x-fdw-csrf'],item.session.csrf)||req.headers.origin&&req.headers.origin!==gatewayBase)return abort(res,'CSRF_OR_ORIGIN_INVALID');
   sessions.delete(item.id);let revoked=false;
   try{revoked=await revoke(item.session.token);}catch{}
   const logout=new URL(oauthBase+'/logout');logout.searchParams.set('id_token_hint',item.session.idToken);logout.searchParams.set('post_logout_redirect_uri',gatewayBase+'/auth/logged-out');logout.searchParams.set('client_id',siteClientId);
   return send(res,200,{localSessionCleared:true,providerRevocation:revoked?'CONFIRMED':'UNCONFIRMED',endSessionUrl:logout.toString()},{'set-cookie':cookie('fdw_session','',0)});
  }
  if(path==='/auth/logged-out'&&method==='GET')return send(res,200,{authenticated:false,logout:'CLIENT_SESSION_CLEARED'});
  if(!path.startsWith('/api/')||!safeForward(path,method))return abort(res,'GATEWAY_ROUTE_NOT_FOUND',404);
  const item=sessionFrom(req);if(!item)return abort(res,'SESSION_REQUIRED',401);
  if(['POST','PATCH'].includes(method)&&(!same(req.headers['x-fdw-csrf'],item.session.csrf)||req.headers.origin&&req.headers.origin!==gatewayBase))return abort(res,'CSRF_OR_ORIGIN_INVALID');
  const headers={authorization:'Bearer '+item.session.token,'x-fdw-tenant-ref':JSON.stringify({issuer,id:'fdw-local-tenant-a',version:'1'})};
  if(['POST','PATCH'].includes(method)){
   if(!req.headers['idempotency-key']||!/^[A-Za-z0-9._-]{8,200}$/.test(req.headers['idempotency-key']))return abort(res,'IDEMPOTENCY_KEY_REQUIRED',400);
   headers['idempotency-key']=req.headers['idempotency-key'];headers['content-type']='application/json';
   if(!String(req.headers['content-type']||'').startsWith('application/json'))return abort(res,'JSON_REQUIRED',400);
  }
  let bytes=0,parts=[];for await(const chunk of req){bytes+=chunk.length;if(bytes>200_000)return abort(res,'REQUEST_TOO_LARGE',413);parts.push(chunk);}
  const upstream=await fetch(fdwService+path+url.search,{method,headers,redirect:'error',signal:AbortSignal.timeout(30_000),...(bytes?{body:Buffer.concat(parts)}:{})});
  const result=await upstream.text();if(result.length>1_000_000)return abort(res,'RESPONSE_TOO_LARGE',502);
  res.writeHead(upstream.status,{'content-type':'application/json; charset=utf-8',...noCache});return res.end(result);
 }catch(e){return abort(res,e?.message||'GATEWAY_UNAVAILABLE',503);}
});
server.listen(14173,'127.0.0.1',()=>console.log(JSON.stringify({event:'FDW_LOCAL_OIDC_GATEWAY_LISTENING',port:14173,customerSiteV12Integrated:false,identity:'REAL_KEYCLOAK_REQUIRED'})));
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>server.close(()=>process.exit(0)));
