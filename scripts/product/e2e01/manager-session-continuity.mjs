// Derived TEST_ONLY manager gateway only. The frozen FDW source is unchanged.
// An in-memory, IdP-authorized refresh never substitutes for FDW JWT,
// introspection, userinfo, group or per-operation scope checks.
const lifetime=3600_000, renewBefore=45_000;
const boundedToken=t=>typeof t==='string'&&t.length>0&&t.length<=16384&&!/\s/.test(t);
function identity(token){
 try{
  const p=JSON.parse(Buffer.from(token.split('.')[1],'base64url'));
  const sid=p.sid??p.session_state;
  if(![p.iss,p.sub,p.azp,sid].every(x=>typeof x==='string'&&x.length>0))return null;
  return JSON.stringify([p.iss,p.sub,p.azp,sid]);
 }catch{return null;}
}
export function managerSessionFromLogin(result,csrf,{reviewer=false,now=Date.now()}={}){
 const accessExpires=now+Math.min(result.expires_in,3600)*1000;
 const key=identity(result.access_token);
 const renewable=!reviewer&&key&&boundedToken(result.refresh_token)&&Number.isFinite(result.refresh_expires_in)&&result.refresh_expires_in>0;
 const expires=renewable?now+Math.min(lifetime,result.refresh_expires_in*1000):accessExpires;
 return {token:result.access_token,idToken:result.id_token,csrf,expires,accessExpires:Math.min(expires,accessExpires),
  ...(renewable?{refreshToken:result.refresh_token,identity:key}:{}),renewal:null};
}
export async function ensureManagerAccess({item,sessions,exchange,introspect,revoke,now=Date.now}){
 if(!item||sessions.get(item.id)!==item.session)return false;
 const s=item.session;
 const valid=()=>sessions.get(item.id)===s&&now()<s.expires&&now()<s.accessExpires;
 // Never renew an already expired access token; real active refresh must
 // be initiated before expiration and the current token must still be active.
 if(!valid())return false;
 if(!s.refreshToken||s.accessExpires-now()>renewBefore)return true;
 if(!s.renewal){
  s.renewal=(async()=>{
   try{
    if(!await introspect(s.token)||!valid()){sessions.delete(item.id);return false;}
    const token=await exchange(s.refreshToken);
    const sameIdentity=boundedToken(token?.access_token)&&identity(token.access_token)===s.identity;
    const newRefresh=boundedToken(token?.refresh_token)?token.refresh_token:s.refreshToken;
    if(!valid()||!sameIdentity||!Number.isFinite(token?.expires_in)||token.expires_in<=0){
     if(sessions.get(item.id)===s)sessions.delete(item.id);
     // Revoke only tokens issued by this authenticated exchange if logout or
     // invalid response won the race. Never expose or log them.
     if(boundedToken(token?.refresh_token))try{await revoke(token.refresh_token);}catch{}
     if(boundedToken(token?.access_token))try{await revoke(token.access_token);}catch{}
     return false;
    }
    if(Number.isFinite(token.refresh_expires_in)&&token.refresh_expires_in>0)s.expires=Math.min(s.expires,now()+token.refresh_expires_in*1000);
    s.accessExpires=Math.min(s.expires,now()+Math.min(token.expires_in,3600)*1000);
    s.token=token.access_token;s.refreshToken=newRefresh;
    return valid();
   }catch{
    // No ambiguous retry or business replay. The existing session is denied
    // on an uncertain renewal, and the owner performs a normal OIDC login.
    if(sessions.get(item.id)===s)sessions.delete(item.id);
    return false;
   }
  })();
 }
 try{return await s.renewal&&valid();}finally{s.renewal=null;}
}
export async function revokeManagerSession(session,revoke){
 let ok=true;
 for(const t of new Set([session.refreshToken,session.token].filter(boundedToken))){
  try{if(!await revoke(t))ok=false;}catch{ok=false;}
 }
 return ok;
}
// Validate the exact anchors on the already-verified original FDW gateway
// after route derivation. No fallback changes to the frozen original.
export function deriveManagerSessionContinuity(source,moduleUrl){
 let s=source;
 function once(a,b){if(s.split(a).length!==2)throw Error('MANAGER_SESSION_GATEWAY_ANCHOR_MISMATCH:'+a.slice(0,60));s=s.replace(a,()=>b);}
 once("const pending=new Map(),sessions=new Map();","const pending=new Map(),sessions=new Map();\nimport {managerSessionFromLogin,ensureManagerAccess,revokeManagerSession} from "+JSON.stringify(moduleUrl)+";");
 once("function sessionFrom(req){",
  "async function managerAccess(item){return ensureManagerAccess({item,sessions,exchange:refresh_token=>tokenRequest({grant_type:'refresh_token',refresh_token}),introspect:async token=>{const r=await fetch(oauthBase+'/token/introspect',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token,client_id:siteClientId,client_secret:cfg.keycloakClientSecret})});if(!r.ok)return false;return (await r.json()).active===true;},revoke});}\nfunction sessionFrom(req){");
 once("const sessionId=opaque(),csrf=opaque(),expires=Date.now()+Math.min(result.expires_in,3600)*1000;",
  "const sessionId=opaque(),csrf=opaque(),session=managerSessionFromLogin(result,csrf,{reviewer:p.reviewerEntry===true}),expires=session.expires;");
 once("if(sessions.size>=25){sessions.clear();return abort(res,'LOGIN_CAPACITY_EXCEEDED',503);}",
  "for(const [id,old] of sessions)if(old.expires<=Date.now())sessions.delete(id);if(sessions.size>=25)return abort(res,'LOGIN_CAPACITY_EXCEEDED',503);");
 once("sessions.set(sessionId,{token:result.access_token,idToken:result.id_token,csrf,expires});","sessions.set(sessionId,session);");
 once("const item=sessionFrom(req);return send(res,200,item?{authenticated:true,csrf:item.session.csrf,expiresAt:new Date(item.session.expires).toISOString()}:{authenticated:false});",
  "const item=sessionFrom(req);const active=item&&await managerAccess(item);return send(res,200,active?{authenticated:true,csrf:item.session.csrf,expiresAt:new Date(item.session.accessExpires).toISOString()}:{authenticated:false});");
 once("try{revoked=await revoke(item.session.token);}catch{}","try{revoked=await revokeManagerSession(item.session,revoke);}catch{}");
 once("const headers={authorization:'Bearer '+item.session.token,",
  "if(!await managerAccess(item))return abort(res,'SESSION_REQUIRED',401);\n  const headers={authorization:'Bearer '+item.session.token,");
 return s;
}
