// P6-B: consume FDW formal identity, never issue or exchange credentials.
 // No default production provider. A GEOX directory owner must supply the exact land grant.
export type ExternalRefV1 = {issuer:string;id:string;version:string};
export type ManagerActionV1 = "CREATE_FIELD"|"UPDATE_FIELD"|"READ_FIELD_GEOMETRY"|"READ_SOIL_DOCUMENT"|"UPLOAD_SOIL_DOCUMENT"|"CONFIRM_SOIL_DOCUMENT"|"REQUEST_CROP_REVIEW"|"READ_CROP_REVIEW"|"READ_FIELD_PROGRAM"|"WRITE_FIELD_PROGRAM"|"CAPTURE_DECISION_BASIS"|"READ_DECISION_BASIS"|"CREATE_PLANNED_SEASON"|"CLOSE_PRODUCTION_SEASON"|"READ_FIELD_RESOURCES"|"READ_HISTORICAL_PRODUCTION"|"WRITE_HISTORICAL_PRODUCTION"|"READ_PRODUCTION_INPUTS"|"WRITE_PRODUCTION_INPUTS"|"READ_FIELD_ASSET_ARCHIVE"|"WRITE_FIELD_ASSET_ARCHIVE"|"READ_SHARED_RESOURCES"|"WRITE_SHARED_RESOURCES"|"READ_FIELD_WORK_RECORD"|"WRITE_FIELD_WORK_RECORD";
export type VerifiedAssertion = {issuer:string;subject:string;principal_kind:string;canonical_tenant_ref:ExternalRefV1;membership_ref:ExternalRefV1;membership_status:string;mapping_version:string;credential_ref:string;valid_until:string};
export type FormalIdentityPortV1 = {
 readonly kind:"FORMAL_PROVIDER_NEUTRAL_IDENTITY";
 verify(credential:string,tenant:ExternalRefV1):Promise<unknown>;
 authorize(context:unknown):VerifiedAssertion;
 authorizeResource(context:unknown,request:{action:"CREATE_FIELD"}):unknown;
 invalidate(context:unknown):void;
};

export type CustomerAdrAdminActionV1 = 'INTAKE_ORIGINAL'|'READ_ORIGINAL'|'INTAKE_PDF_ORIGINAL'|'READ_PDF_ORIGINAL'|'DRAFT_PDF_CLAIMS'|'REGISTER_PDF_ORIGINAL';
export type CustomerAdrAdminGrantV1 = {
 status:'ACTIVE';issuer:string;subject:string;canonical_tenant_ref:ExternalRefV1;membership_ref:ExternalRefV1;
 mapping_version:string;source_ref:ExternalRefV1;organization_id:string;tenant_id:string;
 checked_at:string;valid_until:string;action:CustomerAdrAdminActionV1;
};
export type CustomerAdrAdminGrantResolverV1 = (input:{assertion:VerifiedAssertion;action:CustomerAdrAdminActionV1})=>Promise<CustomerAdrAdminGrantV1|null>;
export type CustomerAdrAdminScopeV1 = {
 readonly grant:Readonly<CustomerAdrAdminGrantV1>;assertCurrent():Promise<void>;
};
export type GeoxLandGrantV1 = {
 status:"ACTIVE"; issuer:string; subject:string; canonical_tenant_ref:ExternalRefV1; membership_ref:ExternalRefV1;
 mapping_version:string; source_ref:ExternalRefV1; actor_id:string; tenant_id:string; project_id:string; group_id:string;
 field_id:string|null; action:ManagerActionV1; checked_at:string; valid_until:string;
 // Optional exact creation reservation supplied by the independent trusted directory.
 create_target_field_id?:string;
};
export type ManagerAuthorityV1 = Readonly<{
 actor_id:string; tenant_id:string;project_id:string;group_id:string;field_id:string|null;action:ManagerActionV1;
 credential_ref:string; grant_source_ref:ExternalRefV1;mapping_version:string;valid_until_ms:number;
 create_target_field_id?:string;
}>;
export class ManagerAuthorityErrorV1 extends Error {
 constructor(public readonly status:401|403|503,code:string){super(code);}
}
// The authoritative directory explicitly authorizes enumeration; a tenant
// membership, CREATE_FIELD or a caller-supplied field id is not an inventory.
export type GeoxLandInventoryV1 = {
 purpose:"LIST_MANAGED_FIELDS";status:"ACTIVE";issuer:string;subject:string;
 canonical_tenant_ref:ExternalRefV1;membership_ref:ExternalRefV1;mapping_version:string;
 source_ref:ExternalRefV1;checked_at:string;valid_until:string;grants:GeoxLandGrantV1[];
};
export type ManagerInventoryAuthorityV1=Readonly<{fields:readonly ManagerAuthorityV1[];valid_until_ms:number}>;
// An optional read-only binding. Firm ownership must come from the existing
// farm directory and warehouse owner, never a field grant or shared declaration.
type SourceIdentity = Pick<GeoxLandGrantV1,'status'|'issuer'|'subject'|'canonical_tenant_ref'|'membership_ref'|'mapping_version'|'source_ref'|'checked_at'|'valid_until'>;
type FarmFieldBinding = {tenant_id:string;project_id:string;group_id:string;field_id:string};
export type ManagerFarmScopeSourceV1 = SourceIdentity & {
 purpose:'MANAGER_FARM_SCOPE';farm_id:string;tenant_id:string;
 // The source, not the UI, asserts whether enumeration was complete.
 coverage:'COMPLETE'|'PARTIAL';fields:FarmFieldBinding[];
};
export type ManagerSharedSeedStockSourceV1 = SourceIdentity & {
 purpose:'READ_SHARED_SEED_STOCK';farm_id:string;tenant_id:string;farm_source_ref:ExternalRefV1;
 warehouse_id:string;lot_id:string;allowed_field_ids:string[];unit:'SEED';net_available_seeds:number;
};
export type ManagerFarmOperationSourcesV1 = {
 resolveFarmScope(input:{assertion:VerifiedAssertion;anchor_field_id:string}):Promise<ManagerFarmScopeSourceV1|null>;
 resolveSharedSeedStock?(input:{assertion:VerifiedAssertion;farm_id:string;farm_source_ref:ExternalRefV1;warehouse_id:string;lot_id:string}):Promise<ManagerSharedSeedStockSourceV1|null>;
};
export type ManagerFarmOperationReadV1 = {
 farm_id:string;scope_ref:Readonly<ExternalRefV1>;valid_until_ms:number;coverage:'COMPLETE'|'PARTIAL';fields:readonly FarmFieldBinding[];
 stock:Readonly<{warehouse_id:string;lot_id:string;net_available_seeds:number;source_ref:ExternalRefV1}>|null;
};
const sameFarmField=(a:FarmFieldBinding,b:FarmFieldBinding)=>a.tenant_id===b.tenant_id&&a.project_id===b.project_id&&a.group_id===b.group_id&&a.field_id===b.field_id;
const allows=(v:unknown):v is string[]=>Array.isArray(v)&&v.length>0&&v.length<=100&&v.every(id)&&new Set(v).size===v.length;

export type ManagerAuthorizerV1 = {
 readFarmOperationSources?(credential:string,anchor_field_id:string,stockKey?:{warehouse_id:string;lot_id:string}):Promise<ManagerFarmOperationReadV1>;
 recheckFarmOperationSources?(credential:string,anchor_field_id:string,saved:ManagerFarmOperationReadV1):Promise<ManagerFarmOperationReadV1>;
 withCustomerAdrAdmin?<T>(credential:string,action:CustomerAdrAdminActionV1,run:(scope:CustomerAdrAdminScopeV1)=>Promise<T>):Promise<T>;
 listAuthorizedFields?(credential:string):Promise<ManagerInventoryAuthorityV1>;
 assertInventoryCurrent?(inventory:ManagerInventoryAuthorityV1):void;
 authorize(credential:string,field:string|null,action:ManagerActionV1):Promise<ManagerAuthorityV1>;assertCurrent(authority:ManagerAuthorityV1,field:string|null,action:ManagerActionV1):void};
const id=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const ref=(v:ExternalRefV1|undefined)=>!!v&&[v.issuer,v.id,v.version].every(x=>typeof x==="string"&&x.trim()===x&&x.length>0&&x.length<=512);
const same=(a:ExternalRefV1,b:ExternalRefV1)=>ref(a)&&ref(b)&&a.issuer===b.issuer&&a.id===b.id&&a.version===b.version;
const denied=()=>new ManagerAuthorityErrorV1(403,"MANAGER_AUTHORITY_DENIED");
const actions=new Set<ManagerActionV1>(["CREATE_FIELD","UPDATE_FIELD","READ_FIELD_GEOMETRY","READ_SOIL_DOCUMENT","UPLOAD_SOIL_DOCUMENT","CONFIRM_SOIL_DOCUMENT","REQUEST_CROP_REVIEW","READ_CROP_REVIEW","READ_FIELD_PROGRAM","WRITE_FIELD_PROGRAM","CAPTURE_DECISION_BASIS","READ_DECISION_BASIS","CREATE_PLANNED_SEASON","CLOSE_PRODUCTION_SEASON","READ_FIELD_RESOURCES","READ_HISTORICAL_PRODUCTION","WRITE_HISTORICAL_PRODUCTION","READ_PRODUCTION_INPUTS","WRITE_PRODUCTION_INPUTS","READ_FIELD_ASSET_ARCHIVE","WRITE_FIELD_ASSET_ARCHIVE","READ_SHARED_RESOURCES","WRITE_SHARED_RESOURCES","READ_FIELD_WORK_RECORD","WRITE_FIELD_WORK_RECORD"]);
export function createManagerAuthorizerV1(config:{
 identity:FormalIdentityPortV1; canonicalTenantRef:ExternalRefV1; issuer:string;
 resolveLandGrant(input:{assertion:VerifiedAssertion;field_id:string|null;action:ManagerActionV1}):Promise<GeoxLandGrantV1|null>;
 resolveLandInventory?(input:{assertion:VerifiedAssertion}):Promise<GeoxLandInventoryV1|null>;
 resolveCustomerAdrAdminGrant?:CustomerAdrAdminGrantResolverV1;
 farmOperationSources?:ManagerFarmOperationSourcesV1;
 clock?:()=>number;
}):ManagerAuthorizerV1 {
 if(config.identity?.kind!=="FORMAL_PROVIDER_NEUTRAL_IDENTITY"||!ref(config.canonicalTenantRef)||!config.issuer||typeof config.resolveLandGrant!=="function")throw new Error("MANAGER_AUTHORITY_PROVIDER_REQUIRED");
 const clock=config.clock??Date.now;
 const issued=new WeakSet<object>(),inventories=new WeakSet<object>();
 function validateAssertion(a:VerifiedAssertion){
  if(a.issuer!==config.issuer||!a.subject||a.principal_kind!=="HUMAN"||a.membership_status!=="ACTIVE"||
     !same(a.canonical_tenant_ref,config.canonicalTenantRef)||!ref(a.membership_ref)||!a.mapping_version||
     !/^(?:sha256:)?[a-f0-9]{64}$/.test(a.credential_ref)||!Number.isFinite(Date.parse(a.valid_until))||Date.parse(a.valid_until)<=clock())throw denied();
 }
 async function withAssertion<T>(credential:string,create:boolean,fn:(a:VerifiedAssertion,refresh:()=>VerifiedAssertion)=>Promise<T>):Promise<T>{
  if(typeof credential!=="string"||!credential||credential.length>16384)throw new ManagerAuthorityErrorV1(401,"MANAGER_CREDENTIAL_REQUIRED");
  let ctx:unknown;let a:VerifiedAssertion;
  try {
   ctx=await config.identity.verify(credential,structuredClone(config.canonicalTenantRef));
   a=structuredClone(config.identity.authorize(ctx));validateAssertion(a);
   if(create)config.identity.authorizeResource(ctx,{action:"CREATE_FIELD"});
  }catch{if(ctx!==undefined)config.identity.invalidate(ctx);throw denied();}
  try {
   const refresh=()=>{
    let current:VerifiedAssertion;
    try{current=config.identity.authorize(ctx);validateAssertion(current);}catch{throw denied();}
    if(current.issuer!==a.issuer||current.subject!==a.subject||current.credential_ref!==a.credential_ref||current.mapping_version!==a.mapping_version||!same(current.membership_ref,a.membership_ref))throw denied();
    return current;
   };
   return await fn(a,refresh);
  }finally{config.identity.invalidate(ctx);}
 }
 function evidenceUntil(a:VerifiedAssertion,g:Pick<GeoxLandGrantV1,"status"|"issuer"|"subject"|"canonical_tenant_ref"|"membership_ref"|"mapping_version"|"source_ref"|"checked_at"|"valid_until">|null){
  const now=clock(),checked=Date.parse(g?.checked_at??""),until=Date.parse(g?.valid_until??"");
  if(!g||g.status!=="ACTIVE"||g.issuer!==a.issuer||g.subject!==a.subject||!same(g.canonical_tenant_ref,a.canonical_tenant_ref)||
    !same(g.membership_ref,a.membership_ref)||g.mapping_version!==a.mapping_version||!ref(g.source_ref)||
    !Number.isFinite(checked)||!Number.isFinite(until)||checked>now||now-checked>60000||until>checked+60000||
    Math.min(until,Date.parse(a.valid_until))<=now)throw denied();
  return Math.min(until,Date.parse(a.valid_until));
 }
 function grant(a:VerifiedAssertion,g:GeoxLandGrantV1|null,field:string|null,action:ManagerActionV1,cap:number){
  const until=evidenceUntil(a,g);
  if(!g||![g.actor_id,g.tenant_id,g.project_id,g.group_id].every(id)||g.field_id!==field||g.action!==action||g.create_target_field_id!==undefined&&(action!=='CREATE_FIELD'||!id(g.create_target_field_id)))throw denied();
  const output=Object.freeze({actor_id:g.actor_id,tenant_id:g.tenant_id,project_id:g.project_id,group_id:g.group_id,
   field_id:field,action,credential_ref:a.credential_ref,grant_source_ref:Object.freeze({...g.source_ref}),
   mapping_version:g.mapping_version,valid_until_ms:Math.min(until,cap),...(g.create_target_field_id===undefined?{}:{create_target_field_id:g.create_target_field_id})});
  if(!Number.isFinite(output.valid_until_ms)||output.valid_until_ms<=clock())throw denied();
  issued.add(output);return output;
 }
 async function readFarmOperationSources(credential:string,anchor_field_id:string,stockKey?:{warehouse_id:string;lot_id:string}):Promise<ManagerFarmOperationReadV1>{
   if(!id(anchor_field_id)||stockKey!==undefined&&(!stockKey||!id(stockKey.warehouse_id)||!id(stockKey.lot_id)))throw denied();
   const requested=stockKey?{warehouse_id:stockKey.warehouse_id,lot_id:stockKey.lot_id}:undefined;
   const sources=config.farmOperationSources!;
   return withAssertion(credential,false,async(_,refresh)=>{
    const lookup=async<T>(fn:()=>Promise<T>)=>{
     try{return structuredClone(await fn());}
     catch(e){if(e instanceof ManagerAuthorityErrorV1)throw e;throw new ManagerAuthorityErrorV1(503,"MANAGER_DIRECTORY_UNAVAILABLE");}
    };
    const land=async(field_id:string,action:ManagerActionV1)=>{
     const row=await lookup(()=>config.resolveLandGrant({assertion:structuredClone(refresh()),field_id,action}));
     if(!row)return null;
     const a=refresh();
     return grant(a,row,field_id,action,Date.parse(a.valid_until));
    };
    const anchor=await land(anchor_field_id,"READ_FIELD_GEOMETRY");
    if(!anchor)throw denied();
    const scope=async()=>{
     const s=await lookup(()=>sources.resolveFarmScope({assertion:structuredClone(refresh()),anchor_field_id}));
     const until=evidenceUntil(refresh(),s);
     if(!s||s.purpose!=="MANAGER_FARM_SCOPE"||!id(s.farm_id)||s.tenant_id!==anchor.tenant_id||
       !["COMPLETE","PARTIAL"].includes(s.coverage)||!Array.isArray(s.fields)||!allows(s.fields.map(f=>f?.field_id))||
       s.fields.some(f=>!f||f.tenant_id!==s.tenant_id||!id(f.project_id)||!id(f.group_id))||
       !s.fields.some(f=>sameFarmField(f,{...anchor,field_id:anchor_field_id})))throw denied();
     return {s,until};
    };
    const initial=await scope();
    const visible=async(s:ManagerFarmScopeSourceV1)=>{
     const authorized: Array<{field:FarmFieldBinding;geometry:ManagerAuthorityV1;program:ManagerAuthorityV1}>=[];
     for(const f of s.fields){
      const g=await land(f.field_id,"READ_FIELD_GEOMETRY");
      if(!g||!sameFarmField(f,{...g,field_id:f.field_id}))continue;
      const p=await land(f.field_id,"READ_FIELD_PROGRAM");
      if(!p||!sameFarmField(f,{...p,field_id:f.field_id})||g.actor_id!==anchor.actor_id||p.actor_id!==anchor.actor_id)continue;
      // Only project business scope, never provider extras.
      authorized.push({field:{tenant_id:f.tenant_id,project_id:f.project_id,group_id:f.group_id,field_id:f.field_id},geometry:g,program:p});
     }
     if(!authorized.some(f=>f.field.field_id===anchor_field_id))throw denied();
     return authorized;
    };
    const first=await visible(initial.s);
    const stock=async(s:ManagerFarmScopeSourceV1,list:typeof first)=>{
     if(!requested||!sources.resolveSharedSeedStock||s.coverage!=="COMPLETE"||s.fields.length!==list.length)return null;
     const b=await lookup(()=>sources.resolveSharedSeedStock!({assertion:structuredClone(refresh()),farm_id:s.farm_id,farm_source_ref:{...s.source_ref},...requested}));
     if(!b)return null;
     const until=evidenceUntil(refresh(),b);
     if(b.purpose!=="READ_SHARED_SEED_STOCK"||b.farm_id!==s.farm_id||b.tenant_id!==s.tenant_id||
        !same(b.farm_source_ref,s.source_ref)||b.warehouse_id!==requested.warehouse_id||b.lot_id!==requested.lot_id||
        !allows(b.allowed_field_ids)||!list.every(({field})=>b.allowed_field_ids.includes(field.field_id))||
        !b.allowed_field_ids.every(fid=>s.fields.some(f=>f.field_id===fid))||
        b.unit!=="SEED"||!Number.isSafeInteger(b.net_available_seeds)||b.net_available_seeds<0)throw denied();
     return {warehouse_id:b.warehouse_id,lot_id:b.lot_id,net_available_seeds:b.net_available_seeds,source_ref:{...b.source_ref},until};
    };
    const observed=await stock(initial.s,first);
    const checked=await scope();
    if(!same(initial.s.source_ref,checked.s.source_ref)||initial.s.farm_id!==checked.s.farm_id||
       initial.s.coverage!==checked.s.coverage||initial.s.fields.length!==checked.s.fields.length||
       !initial.s.fields.every((f,i)=>sameFarmField(f,checked.s.fields[i])))throw denied();
    const nextStock=await stock(checked.s,first);
    if((observed===null)!==(nextStock===null)||observed&&nextStock&&
       (!same(observed.source_ref,nextStock.source_ref)||observed.net_available_seeds!==nextStock.net_available_seeds))throw denied();
    const next=await visible(checked.s);
    if(first.length!==next.length||first.some((f,i)=>!sameFarmField(f.field,next[i].field)||
      !same(f.geometry.grant_source_ref,next[i].geometry.grant_source_ref)||!same(f.program.grant_source_ref,next[i].program.grant_source_ref)))throw denied();
    const expires=Math.min(initial.until,checked.until,anchor.valid_until_ms,observed?.until??Infinity,nextStock?.until??Infinity,
      ...[...first,...next].flatMap(f=>[f.geometry.valid_until_ms,f.program.valid_until_ms]));
    if(expires<=clock())throw denied();
    return {farm_id:checked.s.farm_id,scope_ref:Object.freeze({...checked.s.source_ref}),valid_until_ms:expires,coverage:checked.s.coverage==="COMPLETE"&&next.length===checked.s.fields.length?"COMPLETE":"PARTIAL",
      fields:next.map(f=>f.field),stock:nextStock?{warehouse_id:nextStock.warehouse_id,lot_id:nextStock.lot_id,
       net_available_seeds:nextStock.net_available_seeds,source_ref:nextStock.source_ref}:null};
   });
 }
 async function recheckFarmOperationSources(credential:string,anchor:string,saved:ManagerFarmOperationReadV1){
  // Caller loads a saved server-side comparison; browser-supplied evidence is not accepted by a route.
  if(saved?.coverage!=="COMPLETE"||!saved.stock||!Number.isFinite(saved.valid_until_ms)||saved.valid_until_ms<=clock()||
     !Array.isArray(saved.fields)||!saved.fields.some(f=>f.field_id===anchor))throw denied();
  const live=await readFarmOperationSources(credential,anchor,{warehouse_id:saved.stock.warehouse_id,lot_id:saved.stock.lot_id});
  if(live.coverage!=="COMPLETE"||!live.stock||!same(saved.scope_ref,live.scope_ref)||saved.farm_id!==live.farm_id||
     saved.fields.length!==live.fields.length||!saved.fields.every((f,i)=>sameFarmField(f,live.fields[i]))||
     saved.stock.warehouse_id!==live.stock.warehouse_id||saved.stock.lot_id!==live.stock.lot_id||
     !same(saved.stock.source_ref,live.stock.source_ref)||saved.stock.net_available_seeds!==live.stock.net_available_seeds||
     saved.valid_until_ms<=clock())throw denied();
  return live;
 }
 return Object.freeze({
  ...(config.resolveCustomerAdrAdminGrant?{async withCustomerAdrAdmin<T>(credential:string,action:CustomerAdrAdminActionV1,run:(scope:CustomerAdrAdminScopeV1)=>Promise<T>){
   if(!(['INTAKE_ORIGINAL','READ_ORIGINAL','INTAKE_PDF_ORIGINAL','READ_PDF_ORIGINAL','DRAFT_PDF_CLAIMS','REGISTER_PDF_ORIGINAL'] as const).includes(action))throw denied();
   return withAssertion(credential,false,async(a,refresh)=>{
    const load=async()=>{
     let g:CustomerAdrAdminGrantV1|null;
     try{g=structuredClone(await config.resolveCustomerAdrAdminGrant!({assertion:structuredClone(refresh()),action}));}
     catch(e){if(e instanceof ManagerAuthorityErrorV1)throw e;throw new ManagerAuthorityErrorV1(503,'MANAGER_DIRECTORY_UNAVAILABLE');}
     evidenceUntil(refresh(),g);
     if(!g||g.action!==action||!id(g.organization_id)||!id(g.tenant_id))throw denied();
     return g;
    };
    const current=await load();
    Object.freeze(current.canonical_tenant_ref);Object.freeze(current.membership_ref);Object.freeze(current.source_ref);Object.freeze(current);
    return run({grant:current,assertCurrent:async()=>{
     const next=await load();
     if(next.organization_id!==current.organization_id||next.tenant_id!==current.tenant_id||!same(next.source_ref,current.source_ref))throw denied();
    }});
   });
  }}:{}),
 ...(config.farmOperationSources?{readFarmOperationSources,recheckFarmOperationSources}:{}),
  async authorize(credential:string,field:string|null,action:ManagerActionV1){
   if(!actions.has(action)||(action==="CREATE_FIELD"?field!==null:!id(field)))throw denied();
   return withAssertion(credential,action==="CREATE_FIELD",async(a,refresh)=>{
    let g:GeoxLandGrantV1|null;
    try{g=await config.resolveLandGrant({assertion:structuredClone(a),field_id:field,action});}
    catch{throw new ManagerAuthorityErrorV1(503,"MANAGER_DIRECTORY_UNAVAILABLE");}
    return grant(a,g,field,action,Date.parse(refresh().valid_until));
   });
  },
  async listAuthorizedFields(credential:string){
   return withAssertion(credential,false,async(a,refresh)=>{
    if(!config.resolveLandInventory)throw new ManagerAuthorityErrorV1(503,"MANAGER_LAND_INVENTORY_PROVIDER_REQUIRED");
    let inv:GeoxLandInventoryV1|null;
    try{inv=structuredClone(await config.resolveLandInventory({assertion:structuredClone(a)}));}
    catch{throw new ManagerAuthorityErrorV1(503,"MANAGER_DIRECTORY_UNAVAILABLE");}
    const until=Math.min(evidenceUntil(a,inv),Date.parse(refresh().valid_until));
    if(!inv||inv.purpose!=="LIST_MANAGED_FIELDS"||!Array.isArray(inv.grants)||inv.grants.length>100)throw denied();
    const seen=new Set<string>();
    const fields=inv.grants.map(g=>{
     if(!g||!id(g.field_id)||seen.has(g.field_id))throw denied();
     seen.add(g.field_id);
     return grant(a,g,g.field_id,"READ_FIELD_GEOMETRY",until);
    });
    // One opaque short-lived list authority, including an explicitly empty list.
    // Expiry covers every individual grant and the directory inventory itself.
    const output=Object.freeze({fields:Object.freeze(fields),valid_until_ms:Math.min(until,...fields.map(g=>g.valid_until_ms))});
    if(output.valid_until_ms<=clock())throw denied();inventories.add(output);return output;
   });
  },
  assertInventoryCurrent(a:ManagerInventoryAuthorityV1){
   if(!a||!inventories.has(a)||a.valid_until_ms<=clock()||a.fields.some(g=>!issued.has(g)||g.action!=="READ_FIELD_GEOMETRY"||g.valid_until_ms<=clock()))throw denied();
  },
  assertCurrent(a:ManagerAuthorityV1,field:string|null,action:ManagerActionV1){
   if(!a||!issued.has(a)||a.field_id!==field||a.action!==action||a.valid_until_ms<=clock())throw denied();
  },
 });
}

