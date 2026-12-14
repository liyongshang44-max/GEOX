// TEST_ONLY: one bounded Deere Sandbox polling cycle. No native DB or control writes.
import {createHash} from 'node:crypto';
export const target=Object.freeze({org_id:'9593400',field_id:'6f6c9453-a32c-432c-a285-71a7ec4099bb'});
const host='https://sandboxapi.deere.com',root='/platform/organizations/'+target.org_id+'/fields/'+target.field_id;
const tokenUrl='https://signin.johndeere.com/oauth2/aus78tnlaysMraFhC1t7/v1/token';
// Exact TEST_ONLY Postman authorization configuration; do not expand scopes.
const redirectUri='https://oauth.pstmn.io/v1/callback',scope='ag1 ag2 eq1 offline_access';
const oauthError=bytes=>{try{const e=json(bytes)?.error;return ['invalid_grant','invalid_client','invalid_request','invalid_scope','unauthorized_client','unsupported_grant_type','server_error','temporarily_unavailable'].includes(e)?e:'UNCLASSIFIED';}catch{return 'UNCLASSIFIED';}};
const sha=b=>createHash('sha256').update(b).digest('hex');
const need=(x,code)=>{if(!x)throw Error(code);};
const safeToken=x=>typeof x==='string'&&x.length>0&&x.length<=16384&&!/\s/.test(x);
const iso=x=>new Date(x).toISOString();
const validGrant=(g,now)=>g?.test_only===true&&g?.production_hold===true&&g?.active===true&&g.org_id===target.org_id&&g.field_id===target.field_id&&Number.isFinite(Date.parse(g.expires_at))&&Date.parse(g.expires_at)>now;
const identity=(o,rel,uri)=>Array.isArray(o?.links)&&o.links.filter(x=>x?.rel===rel).length===1&&o.links.some(x=>x.rel===rel&&x.uri===uri);
const json=b=>JSON.parse(Buffer.from(b).toString('utf8'));
export async function syncDeereOnceV1(p){
 const now=p.clock??Date.now, start=now(), counts={oauth:0,get:0,new_objects:0};
 const report=(status,extra={})=>({schema:'geox.asset.deere.sync.v1',...target,test_only:true,production_hold:true,status,started_utc:iso(start),finished_utc:iso(now()),counts,...extra});
 let state=null;
 try{
  const grant=await p.readGrant();
  const allowed=async()=>{const g=await p.readGrant();need(validGrant(g,now())&&JSON.stringify(g)===JSON.stringify(grant),'SOURCE_GRANT_REVOKED');};
  if(!validGrant(grant,start))return report('SOURCE_GRANT_INACTIVE');
  state=await p.readState();
  if(state!==null){need(state.schema==='geox.asset.deere.sync-state.v1'&&state.org_id===target.org_id&&state.field_id===target.field_id&&Number.isFinite(Date.parse(state.next_due_utc))&&Array.isArray(state.hashes)&&state.hashes.length<=22&&state.hashes.every(x=>typeof x.name==='string'&&/^[a-f0-9]{64}$/.test(x.sha256)),'SYNC_STATE_INVALID');}
  if(state&&Date.parse(state.next_due_utc)>start)return report('NOT_DUE',{last_success_utc:state.last_success_utc,next_due_utc:state.next_due_utc});
  const creds=await p.readCredentials();need(safeToken(creds?.client_id)&&safeToken(creds?.client_secret)&&safeToken(creds?.refresh_token),'CREDENTIALS_REQUIRED');
  // No retry of a refresh exchange whose outcome is uncertain.
  await allowed();counts.oauth++;
  const auth=await p.request(tokenUrl,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:creds.refresh_token,redirect_uri:redirectUri,scope,client_id:creds.client_id,client_secret:creds.client_secret}).toString()});
  if(auth.status===400||auth.status===401)return report('REAUTH_REQUIRED',{http_status:auth.status,oauth_error:oauthError(auth.bytes),last_success_utc:state?.last_success_utc??null});
  need(auth.status===200,'OAUTH_HTTP_'+auth.status);
  const tok=json(auth.bytes);need(safeToken(tok.access_token)&&String(tok.token_type).toLowerCase()==='bearer'&&Number.isFinite(tok.expires_in)&&tok.expires_in>0,'OAUTH_RESPONSE_INVALID');
  if(tok.refresh_token!==undefined){need(safeToken(tok.refresh_token),'OAUTH_REFRESH_INVALID');if(tok.refresh_token!==creds.refresh_token)await p.saveCredentials({...creds,refresh_token:tok.refresh_token});}
  await allowed();
  const token=tok.access_token, tokenDeadline=now()+tok.expires_in*1000;
  const snapshots=[];
  const get=async(name,url)=>{
   await allowed();need(now()<tokenDeadline,'ACCESS_TOKEN_EXPIRED');counts.get++;
   const response=await p.request(url,{method:'GET',headers:{authorization:'Bearer '+token,accept:'application/vnd.deere.axiom.v3+json','accept-uom-system':'METRIC'}});
   need(response.status===200,'SOURCE_HTTP_'+response.status);
   const bytes=Buffer.from(response.bytes);need(bytes.length>0&&bytes.length<=1024*1024,'SOURCE_SIZE');
   const data=json(bytes);snapshots.push({name,bytes,sha256:sha(bytes)});return data;
  };
  const field=await get('field',host+root);need(field['@type']==='Field'&&field.id===target.field_id&&field.archived===false&&identity(field,'self',host+root)&&identity(field,'owningOrganization',host+'/platform/organizations/'+target.org_id),'FIELD_SCOPE_MISMATCH');
  const boundary=await get('boundaries',host+root+'/boundaries');need(identity(boundary,'self',host+root+'/boundaries')&&Array.isArray(boundary.values)&&boundary.total===boundary.values.length&&boundary.values.length<=20&&!boundary.links.some(x=>x.rel==='next'),'BOUNDARY_PAGE_UNSUPPORTED');
  const active=boundary.values.filter(x=>x.active===true&&x.archived===false);need(active.length===1&&typeof active[0].id==='string'&&identity(active[0],'field',host+root)&&identity(active[0],'owningOrganization',host+'/platform/organizations/'+target.org_id)&&identity(active[0],'self',host+root+'/boundaries/'+active[0].id)&&identity(field,'activeBoundary',host+root+'/boundaries/'+active[0].id),'BOUNDARY_SCOPE_MISMATCH');
  const seen=new Set(),ids=new Set();let url=host+root+'/fieldOperations',total=null,page=0;
  while(url){
   need(page<20&&!seen.has(url),'OPERATION_PAGE_LIMIT');seen.add(url);
   const obj=await get('operations-'+String(++page).padStart(2,'0'),url);
   need(identity(obj,'self',url)&&Array.isArray(obj.values)&&Number.isSafeInteger(obj.total)&&obj.total>=0&&obj.total<=10000&&(total===null||total===obj.total),'OPERATION_PAGE_INVALID');total=obj.total;
   for(const op of obj.values){need(typeof op?.id==='string'&&op.id.length<=128&&!ids.has(op.id),'OPERATION_ID_AMBIGUOUS');ids.add(op.id);}
   const next=obj.links.filter(x=>x.rel==='next');need(next.length<=1,'OPERATION_PAGE_INVALID');url=null;
   if(next.length){const n=new URL(next[0].uri);need(n.origin===host&&n.pathname===root+'/fieldOperations'&&!n.username&&!n.password&&!n.hash&&!!n.search,'OPERATION_PAGE_SCOPE');url=n.href;}
  }
  need(ids.size===total,'OPERATION_PAGE_INCOMPLETE');
  const hashes=snapshots.map(({name,sha256})=>({name,sha256})),changed=!state||JSON.stringify(state.hashes)!==JSON.stringify(hashes);
  for(const s of snapshots){await allowed();if(await p.putObject(s.sha256,s.bytes))counts.new_objects++;}
  const end=now(),next={schema:'geox.asset.deere.sync-state.v1',...target,hashes,last_success_utc:iso(end),last_change_utc:changed?iso(end):state.last_change_utc,next_due_utc:iso(end+3600000),operations_returned_total:ids.size,active_boundary_id:active[0].id};
  await allowed();await p.saveState(next);
  return report(changed?'UPDATED':'UNCHANGED',{last_success_utc:next.last_success_utc,last_change_utc:next.last_change_utc,next_due_utc:next.next_due_utc,operations_returned_total:ids.size,hashes,canonical_field_binding:null,geox_db_written:false});
 }catch(e){
  const m=String(e?.message??'');const code=/^(?:SOURCE_GRANT_REVOKED|SYNC_STATE_INVALID|CREDENTIALS_REQUIRED|OAUTH_HTTP_\d+|OAUTH_RESPONSE_INVALID|OAUTH_REFRESH_INVALID|ACCESS_TOKEN_EXPIRED|SOURCE_HTTP_\d+|SOURCE_SIZE|FIELD_SCOPE_MISMATCH|BOUNDARY_PAGE_UNSUPPORTED|BOUNDARY_SCOPE_MISMATCH|OPERATION_PAGE_LIMIT|OPERATION_PAGE_INVALID|OPERATION_ID_AMBIGUOUS|OPERATION_PAGE_SCOPE|OPERATION_PAGE_INCOMPLETE|OBJECT_HASH_MISMATCH)$/.test(m)?m:'SYNC_TRANSPORT_OR_STORAGE_FAILED';
  return report(code==='SOURCE_HTTP_401'||code==='SOURCE_HTTP_403'?'REAUTH_OR_SCOPE_REQUIRED':code,{last_success_utc:state?.last_success_utc??null});
 }
}
