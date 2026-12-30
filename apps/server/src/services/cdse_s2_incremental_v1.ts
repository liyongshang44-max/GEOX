// TEST_ONLY single-AOI cycle. Existing host must supply current source rights and exclusive ownership.
// Uses the existing private Evidence object client (GET/PUT), not the formal fact writer or Cook cursor.
import {validManagerPolygonV1} from '../domain/field/manager_polygon_v1.js';
import {digest,sha256} from '../domain/field/soil_csv_p2_v1.js';
import {openCdseS2FieldReferenceV1,type S2FieldBoundaryV1} from './cdse_s2_field_reference_v1.js';
const algorithm='B08_MINUS_B04_OVER_SUM_SCL_4_5_6_POSITIVE_DENOMINATOR_NEAREST_V1';
const day=86400000,hex=/^[a-f0-9]{64}$/,scene=/^S2[ABC]_MSIL2A_\d{8}T\d{6}_N\d{4}_R\d{3}_T[0-9A-Z]{5}_\d{8}T\d{6}(?:\.SAFE)?$/;
const id=(s:string)=>s.replace(/\.SAFE$/,'');
function need(v:unknown,code:string):asserts v{if(!v)throw Error('S2_INCREMENTAL_'+code);}
const iso=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const scope=(b:S2FieldBoundaryV1)=>({tenant_id:b.tenant_id,project_id:b.project_id,group_id:b.group_id,field_id:b.field_id});
type Asset={bytes:Buffer;sha256:string;request_sha256:string;retrieved_at:string};
type Row={scene_id:string;sensing_time_utc:string;status:'SCENE_REFERENCE_AVAILABLE'|'NO_VALID_PIXELS'|'NO_SCENE_STATISTICS';ndvi:number|null;valid_coverage:number|null;statistics_sha256:string;rgb_sha256:string|null};
type OriginalRef={sha256:string;request_sha256:string;retrieved_at:string};
type StoredRow=Row&{catalog_sha256:string;available_at:string;originals:{catalog:OriginalRef;statistics:OriginalRef;rgb:OriginalRef|null}};
type Prior={scope:ReturnType<typeof scope>;boundary_sha256:string;boundary_version:string;receipt_sha256s:string[];rows:Row[];test_only:true};
type AttemptBudget={key:string;binding:string;max:number;authorized_at:string|null};
type AttemptReservation=AttemptBudget&{used:number};
type State={attempt_budgets?:AttemptReservation[];schema:'S2_INCREMENTAL_TEST_ONLY_V1';scope:ReturnType<typeof scope>;boundary_sha256:string;boundary_version:string;algorithm:string;rows:StoredRow[];seed_receipts:string[];last_catalog:OriginalRef|null;next_due_ms:number;last_checked_at:string|null;last_status:string};
// Structural subset of S3CompatiblePrivateEvidenceObjectClientV1, scoped to a private TEST_ONLY prefix.
type Objects={getObject(key:string,allowedStatuses:readonly number[]):Promise<{status:number;body:Buffer}>;putObject(input:{key:string;body:Buffer;content_type:string;metadata:Readonly<Record<string,string>>}):Promise<unknown>};
type Ports={objects:Objects;assertCurrent:(b:Readonly<S2FieldBoundaryV1>)=>void|Promise<void>;assertExclusive:(scopeKey:string)=>void|Promise<void>;loadRetained:()=>Promise<Prior|null>;loadCredentials:()=>Promise<{clientId:string;clientSecret:string}>;fetch?:typeof fetch;attemptBudget?:AttemptBudget};
// Lifetime is per service instance. Secrets are provided by its existing secure local configuration;
// no browser credentials, secret files, token persistence, logs or automatic immediate retries.
export function createCdseS2IncrementalV1(ports:Ports){
 let token:{value:string;expires:number}|null=null,active=false,boundKey:string|null=null;
 async function cycle(boundary:S2FieldBoundaryV1){
  need(!active,'BUSY');active=true;
  try{
   const b=structuredClone(boundary),sc=scope(b);need(Object.values(sc).every(x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x))&&validManagerPolygonV1(b.geometry)&&/^\d+$/.test(b.updated_ts_ms)&&hex.test(b.boundary_sha256)&&digest({geometry:b.geometry,updated_ts_ms:b.updated_ts_ms})===b.boundary_sha256,'BOUNDARY');
   const key='mcft-s2-test-only-v1/'+digest(sc)+'/'+b.boundary_sha256+'/'+digest(algorithm),stateKey=key+'/state.json';
   need(boundKey===null||boundKey===key,'INSTANCE_SCOPE_CHANGED');boundKey=key;
   const guard=async()=>{try{await ports.assertCurrent(structuredClone(b));await ports.assertExclusive(key);}catch{token=null;throw Error('S2_INCREMENTAL_AUTHORITY_OR_LEASE_LOST');}};
   const get=async(k:string,max:number)=>{await guard();const r=await ports.objects.getObject(k,[200,404]);await guard();need(r.status===404||r.status===200&&r.body.length>0&&r.body.length<=max,'STORE_READ');return r.status===404?null:r.body;};
   const put=async(k:string,bytes:Buffer,content_type:string)=>{await guard();await ports.objects.putObject({key:k,body:bytes,content_type,metadata:{'x-amz-meta-sha256':sha256(bytes)}});const actual=await get(k,bytes.length);need(actual?.equals(bytes),'STORE_READBACK');};
   const rawKey=(hash:string)=>key+'/raw/'+hash;
   const verifyRaw=async(hash:string)=>{need(hex.test(hash),'RAW_HASH');const bytes=await get(rawKey(hash),4_000_000);need(bytes&&sha256(bytes)===hash,'RAW_MISSING_OR_CORRUPT');return bytes;};
   const retain=async(a:Asset,mime:string)=>{need(hex.test(a.sha256)&&sha256(a.bytes)===a.sha256&&iso(a.retrieved_at)&&hex.test(a.request_sha256),'RAW_INVALID');const found=await get(rawKey(a.sha256),4_000_000);if(found)need(found.equals(a.bytes),'RAW_CONFLICT');else await put(rawKey(a.sha256),a.bytes,mime);};
   const refOk=(a:OriginalRef)=>a&&hex.test(a.sha256)&&hex.test(a.request_sha256)&&iso(a.retrieved_at);
   const ref=(a:Asset):OriginalRef=>({sha256:a.sha256,request_sha256:a.request_sha256,retrieved_at:a.retrieved_at});
   const rowOk=(r:Row)=>scene.test(r.scene_id)&&iso(r.sensing_time_utc)&&hex.test(r.statistics_sha256)&&((r.status==='SCENE_REFERENCE_AVAILABLE'&&typeof r.ndvi==='number'&&Number.isFinite(r.ndvi)&&Math.abs(r.ndvi)<=1&&typeof r.valid_coverage==='number'&&r.valid_coverage>0&&r.valid_coverage<=1&&typeof r.rgb_sha256==='string'&&hex.test(r.rgb_sha256))||(r.status==='NO_VALID_PIXELS'&&r.ndvi===null&&r.valid_coverage===0&&r.rgb_sha256===null)||(r.status==='NO_SCENE_STATISTICS'&&r.ndvi===null&&r.valid_coverage===null&&r.rgb_sha256===null));
   await guard();const prior=await ports.loadRetained();await guard();
   if(prior)need(prior.test_only===true&&digest(prior.scope)===digest(sc)&&prior.boundary_sha256===b.boundary_sha256&&prior.boundary_version===b.updated_ts_ms&&prior.receipt_sha256s.length>0&&prior.receipt_sha256s.every(x=>hex.test(x))&&prior.rows.every(rowOk),'RETAINED_SCOPE');
   const raw=await get(stateKey,1_000_000);const state:State=raw?JSON.parse(raw.toString('utf8')):{schema:'S2_INCREMENTAL_TEST_ONLY_V1',scope:sc,boundary_sha256:b.boundary_sha256,boundary_version:b.updated_ts_ms,algorithm,rows:[],seed_receipts:prior?.receipt_sha256s??[],last_catalog:null,next_due_ms:0,last_checked_at:null,last_status:'NOT_RUN'};
   need(state.schema==='S2_INCREMENTAL_TEST_ONLY_V1'&&digest(state.scope)===digest(sc)&&state.boundary_sha256===b.boundary_sha256&&state.boundary_version===b.updated_ts_ms&&state.algorithm===algorithm&&Array.isArray(state.rows)&&state.rows.length<=512&&Array.isArray(state.seed_receipts)&&state.seed_receipts.every(h=>hex.test(h)&&prior?.receipt_sha256s.includes(h))&&(state.last_catalog===null||refOk(state.last_catalog))&&Number.isSafeInteger(state.next_due_ms)&&state.next_due_ms>=0&&(state.last_checked_at===null||iso(state.last_checked_at))&&state.rows.every(r=>rowOk(r)&&hex.test(r.catalog_sha256)&&iso(r.available_at)&&refOk(r.originals?.catalog)&&r.originals.catalog.sha256===r.catalog_sha256&&refOk(r.originals.statistics)&&r.originals.statistics.sha256===r.statistics_sha256&&(r.rgb_sha256===null?r.originals.rgb===null:!!r.originals.rgb&&refOk(r.originals.rgb)&&r.originals.rgb.sha256===r.rgb_sha256)),'STATE_INVALID');
   const budgetOk=(x:AttemptBudget)=>x&&typeof x.key==='string'&&hex.test(x.key)&&typeof x.binding==='string'&&hex.test(x.binding)&&Number.isSafeInteger(x.max)&&x.max>=1&&x.max<=4&&(x.authorized_at===null||iso(x.authorized_at)&&Date.parse(x.authorized_at)<=Date.now());
   const entries=state.attempt_budgets;
   need(entries===undefined||Array.isArray(entries)&&entries.length>=1&&entries.length<=64&&entries.every(x=>x&&Object.keys(x).length===5&&budgetOk(x)&&Number.isSafeInteger(x.used)&&x.used>=1&&x.used<=x.max)&&new Set(entries.map(x=>x.key)).size===entries.length,'ATTEMPT_BUDGET_STATE_INVALID');
   const seen=new Set<string>(),checked=new Set<string>();const verify=async(h:string)=>{if(!checked.has(h)){await verifyRaw(h);checked.add(h);}};if(state.last_catalog)await verify(state.last_catalog.sha256);for(const r of state.rows){need(!seen.has(id(r.scene_id)),'STATE_DUPLICATE');seen.add(id(r.scene_id));await verify(r.catalog_sha256);await verify(r.statistics_sha256);if(r.rgb_sha256)await verify(r.rgb_sha256);}
   for(const r of prior?.rows??[])seen.add(id(r.scene_id));
   const lastValid=()=>{const r=[...(prior?.rows??[]),...state.rows].filter(r=>r.status==='SCENE_REFERENCE_AVAILABLE').sort((a,b)=>b.sensing_time_utc.localeCompare(a.sensing_time_utc))[0];return r?{scene_id:r.scene_id,sensing_time_utc:r.sensing_time_utc,ndvi:r.ndvi,valid_coverage:r.valid_coverage,statistics_sha256:r.statistics_sha256,rgb_sha256:r.rgb_sha256}:null;};
   const result=(status:string,processed:number)=>({status,processed,last_status:state.last_status,next_due_ms:state.next_due_ms,last_checked_at:state.last_checked_at,last_valid:lastValid(),test_only:true,action_authority:false});
   const save=()=>{const bytes=Buffer.from(JSON.stringify(state));need(bytes.length<=1_000_000,'STATE_CAPACITY');return put(stateKey,bytes,'application/json');};
   if(Date.now()<state.next_due_ms){await guard();return result('NOT_DUE',0);}
   // Reserve a due provider attempt under the existing exclusive scope and
   // verified state write BEFORE loading credentials. A failed or interrupted
   // attempt remains spent. NOT_DUE never writes or spends.
   const budget=ports.attemptBudget;
   if(budget){
    need(Object.keys(budget).length===4&&budgetOk(budget),'ATTEMPT_BUDGET_INVALID');
    const found=entries?.find(x=>x.key===budget.key);
    if(found){
     need(found.binding===budget.binding&&found.max===budget.max&&found.authorized_at===budget.authorized_at,'ATTEMPT_BUDGET_BINDING_CHANGED');
     need(found.used<found.max,'ATTEMPT_BUDGET_EXHAUSTED');
     found.used++;
    }else{
     // A legacy grant cannot be proved unspent against a pre-existing state.
     // Only an explicitly new authorization following prior recorded activity
     // may initialise an entry on such a state. Never infer a missing counter.
     need(!raw||budget.authorized_at!==null&&(state.last_checked_at===null||Date.parse(state.last_checked_at)<Date.parse(budget.authorized_at)),'ATTEMPT_BUDGET_PRIOR_USE_UNKNOWN');
     need((entries?.length??0)<64,'ATTEMPT_BUDGET_CAPACITY');
     state.attempt_budgets=[...(entries??[]),{...budget,used:1}];
    }
    await save();await guard();
   }else need(entries===undefined,'ATTEMPT_BUDGET_REQUIRED');
   state.seed_receipts=[...new Set([...state.seed_receipts,...(prior?.receipt_sha256s??[])])];
   let retryAt=0,processed=0;
   const transport:typeof fetch=async(input,init)=>{await guard();const response=await (ports.fetch??fetch)(input,init);if(response.status===401)token=null;if(response.status===429){const h=response.headers.get('retry-after');const ms=h&&/^\d+$/.test(h)?Number(h)*1000:h?Date.parse(h)-Date.now():0;retryAt=Date.now()+Math.max(60_000,Number.isFinite(ms)?ms:0);}await guard();return response;};
   try{
    if(!token||token.expires<=Date.now()+60_000){await guard();const c=await ports.loadCredentials();await guard();need(c.clientId&&c.clientSecret,'CREDENTIAL_REQUIRED');const started=Date.now();const r=await transport('https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id:c.clientId,client_secret:c.clientSecret})});need(r.ok,'OAUTH_HTTP_'+r.status);const reader=r.body?.getReader();need(reader,'OAUTH_RESPONSE');const parts:Buffer[]=[];let size=0;try{while(true){const a=await reader.read();if(a.done)break;size+=a.value.length;if(size>65536){await reader.cancel();throw Error('S2_INCREMENTAL_OAUTH_RESPONSE_LIMIT');}parts.push(Buffer.from(a.value));}}finally{reader.releaseLock();}await guard();const j=JSON.parse(Buffer.concat(parts).toString('utf8'));need(typeof j.access_token==='string'&&j.access_token.length>40&&!/\s/.test(j.access_token)&&String(j.token_type).toLowerCase()==='bearer'&&Number.isSafeInteger(j.expires_in)&&j.expires_in>60&&j.expires_in<=86400,'OAUTH_RESPONSE');token={value:j.access_token,expires:started+j.expires_in*1000};}
    const now=Date.now(),to=new Date(now).toISOString(),from=new Date(now-30*day).toISOString();
    const session=await openCdseS2FieldReferenceV1({boundary:b,from,to},{accessToken:token.value,assertCurrent:guard,fetch:transport});
    need(session.meta.algorithm===algorithm,'ALGORITHM');await retain(session.catalog,'application/geo+json');state.last_catalog=ref(session.catalog);
    const pending=session.meta.scenes.filter(s=>!seen.has(id(s.scene_id))).sort((a,b)=>b.sensing_time_utc.localeCompare(a.sensing_time_utc)||a.scene_id.localeCompare(b.scene_id));
    for(const s of pending.slice(0,3)){need(state.rows.length<512,'STATE_CAPACITY');const r=await session.readScene(s.scene_id);await retain(r.statistics,'application/json');if(r.rgb)await retain(r.rgb,'image/png');const row:StoredRow={scene_id:s.scene_id,sensing_time_utc:s.sensing_time_utc,status:r.status,ndvi:r.ndvi,valid_coverage:r.valid_coverage,statistics_sha256:r.statistics.sha256,rgb_sha256:r.rgb?.sha256??null,catalog_sha256:session.catalog.sha256,available_at:r.rgb?.retrieved_at??r.statistics.retrieved_at,originals:{catalog:ref(session.catalog),statistics:ref(r.statistics),rgb:r.rgb?ref(r.rgb):null}};need(rowOk(row),'RESULT_INVALID');state.rows.push(row);await save();processed++;}
    state.last_checked_at=session.catalog.retrieved_at;state.last_status=pending.length>3?'MORE_NEW_SCENES':processed?'UPDATED':'NO_NEW_SCENES';state.next_due_ms=Date.now()+day;await save();await guard();return result(state.last_status,processed);
   }catch(e){await guard();const code=e instanceof Error?e.message:'';state.last_status=retryAt?'RATE_LIMITED':/^S2_(?:INCREMENTAL_)?(?:OAUTH_HTTP_|HTTP_)\d{3}$/.test(code)?code:'SOURCE_OR_STORAGE_FAILURE';state.next_due_ms=Math.max(Date.now()+3600000,retryAt);await save();await guard();return result(state.last_status,processed);}
  }finally{active=false;}
 }
 return {cycle};
}
