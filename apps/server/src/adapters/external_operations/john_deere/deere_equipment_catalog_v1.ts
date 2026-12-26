// Bounded read-only equipment directory for a separately approved customer scope.
// Official endpoint: https://developer.deere.com/dev-docs/equipment
// No OAuth refresh, default credentials, location, control, or field binding.
// The host must supply a verified current grant and restricted transport.
import { createHash } from 'node:crypto';

export const deereEquipmentEndpointV1='https://equipmentapi.deere.com/isg/equipment';
export type DeereEquipmentReadGrantV1={
  readonly organization_id:string;
  readonly approval_ref:string;
  readonly valid_from_ms:number;
  readonly valid_until_ms:number;
  readonly endpoint:typeof deereEquipmentEndpointV1;
  readonly scope:'eq1';
  readonly purpose:'TEST_ONLY_EQUIPMENT_DIRECTORY_READ';
  readonly test_only:true;
  readonly production_hold:true;
};
type PageRequest={method:'GET';url:string;accept:'application/json';redirect:'error'};
type Transport=(request:Readonly<PageRequest>)=>Promise<{status:number;body:Buffer}>;
type Row={provider_equipment_id:string|null;provider_erid:string|null;display_name:string;
  category:'Machine'|'Implement';make:string|null;model:string|null;
  directory_presence:'PROVIDER_REPORTED_NOT_FIELD_AVAILABILITY';actual_available_quantity:null;
  actual_available_windows:null;canonical_field_binding:null;action_authority:false};
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
function requireValue(ok:unknown,code:string):asserts ok{if(!ok)throw Error(code);}
const numericID=(v:unknown):string|null=>
  typeof v==='string'&&/^\d{1,20}$/.test(v)?v:typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?String(v):null;
const text=(v:unknown,max=300):string|null=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v)?v:null;
const uuid=(v:unknown):string|null=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v)?v.toLowerCase():null;
const record=(o:unknown):o is Record<string,unknown>=>!!o&&typeof o==='object'&&!Array.isArray(o);
const named=(v:unknown):string|null=>{
  const x=Array.isArray(v)?v.length===1?v[0]:null:v;
  return record(x)?text(x.name):null;
};
function grantKey(v:DeereEquipmentReadGrantV1){return JSON.stringify([
  v.organization_id,v.approval_ref,v.valid_from_ms,v.valid_until_ms,v.endpoint,v.scope,v.purpose,v.test_only,v.production_hold]);}
function checkedGrant(v:DeereEquipmentReadGrantV1|null,now:number){
  requireValue(v!==null&&numericID(v.organization_id)===v.organization_id&&text(v.approval_ref,200)&&
    Number.isSafeInteger(now)&&Number.isSafeInteger(v.valid_from_ms)&&Number.isSafeInteger(v.valid_until_ms)&&
    v.valid_from_ms<=now&&now<v.valid_until_ms&&v.endpoint===deereEquipmentEndpointV1&&v.scope==='eq1'&&
    v.purpose==='TEST_ONLY_EQUIPMENT_DIRECTORY_READ'&&v.test_only===true&&v.production_hold===true,
    'DEERE_EQUIPMENT_GRANT_REQUIRED');
  return structuredClone(v);
}
function requestUrl(org:string,category:'Machine'|'Implement',offset:number):string{
  const u=new URL(deereEquipmentEndpointV1);
  u.searchParams.set('organizationIds',org);u.searchParams.set('categories',category);
  u.searchParams.set('archived','false');u.searchParams.set('itemLimit','100');u.searchParams.set('pageOffset',String(offset));
  return u.href;
}
function nextOffset(v:unknown,org:string,category:'Machine'|'Implement',offset:number):number|null{
  requireValue(Array.isArray(v),'DEERE_EQUIPMENT_LINKS_INVALID');
  const next=v.filter(x=>record(x)&&x.rel==='nextPage');
  requireValue(next.length<=1,'DEERE_EQUIPMENT_PAGE_AMBIGUOUS');if(!next.length)return null;
  const link=next[0];requireValue(record(link)&&typeof link.uri==='string','DEERE_EQUIPMENT_NEXT_INVALID');
  let u:URL;try{u=new URL(link.uri);}catch{throw Error('DEERE_EQUIPMENT_NEXT_INVALID');}
  const expected=new URL(requestUrl(org,category,offset+100));
  // Never navigate a provider-provided URL. Verify its scope, then reconstruct.
  requireValue(u.origin===expected.origin&&u.pathname===expected.pathname&&!u.username&&!u.password&&!u.hash&&
    [...u.searchParams.keys()].length===5&&['organizationIds','archived','itemLimit','pageOffset'].every(k=>u.searchParams.get(k)===expected.searchParams.get(k))&&
    u.searchParams.get('categories')?.toLowerCase()===category.toLowerCase()&&new Set(u.searchParams.keys()).size===5,
    'DEERE_EQUIPMENT_NEXT_SCOPE');
  return offset+100;
}
function parseRow(x:unknown,org:string,category:'Machine'|'Implement'):Row{
  requireValue(record(x)&&Array.isArray(x.organization)&&x.organization.length===1&&record(x.organization[0])&&
    numericID(x.organization[0].id)===org&&x.archived===false,'DEERE_EQUIPMENT_ROW_SCOPE');
  if(x['@type']!==undefined)requireValue(typeof x['@type']==='string'&&x['@type'].toLowerCase()===category.toLowerCase(),'DEERE_EQUIPMENT_CATEGORY');
  const name=text(x.name),id=numericID(x.id),erid=uuid(x.ERID);
  requireValue(name&&(id||erid),'DEERE_EQUIPMENT_IDENTITY_INVALID');
  // ERID without an organization-equipment ID is useful for review only. Even
  // a catalog row with an ID is NOT proof of a field's available machinery.
  return {provider_equipment_id:id,provider_erid:erid,display_name:name,category,
    make:named(x.make),model:named(x.model),directory_presence:'PROVIDER_REPORTED_NOT_FIELD_AVAILABILITY',
    actual_available_quantity:null,actual_available_windows:null,canonical_field_binding:null,action_authority:false};
}
export async function readAuthorizedDeereEquipmentCatalogV1(args:{
  currentGrant:()=>DeereEquipmentReadGrantV1|null;
  nowMs:()=>number;
  transport:Transport;
  category:'Machine'|'Implement';
}){
  requireValue(args.category==='Machine'||args.category==='Implement','DEERE_EQUIPMENT_CATEGORY');
  const grant=checkedGrant(args.currentGrant(),args.nowMs());
  const current=()=>{
    const observed=args.nowMs(),x=checkedGrant(args.currentGrant(),observed);
    requireValue(grantKey(grant)===grantKey(x),'DEERE_EQUIPMENT_GRANT_CHANGED');
    return observed;
  };
  const rows:Row[]=[],pages:{offset:number;bytes:number;sha256:string}[]=[];
  const ids=new Set<string>(),erids=new Set<string>();
  let offset=0,reportedTotal:number|null=null;
  // A bounded catalog only; refuse truncation rather than reporting false completeness.
  for(let page=0;page<5;page++){
    current();const request=Object.freeze({method:'GET' as const,url:requestUrl(grant.organization_id,args.category,offset),accept:'application/json' as const,redirect:'error' as const});
    const response=await args.transport(request);current();
    requireValue(response.status===200,'DEERE_EQUIPMENT_PROVIDER_HTTP_'+String(response.status));
    requireValue(Buffer.isBuffer(response.body)&&response.body.length>0&&response.body.length<=2*1024*1024,'DEERE_EQUIPMENT_BODY_SIZE');
    let data:unknown;try{data=JSON.parse(response.body.toString('utf8'));}catch{throw Error('DEERE_EQUIPMENT_JSON');}
    requireValue(record(data)&&Array.isArray(data.values)&&data.values.length<=100,'DEERE_EQUIPMENT_VALUES');
    if(data.total!==undefined){
      requireValue(typeof data.total==='number'&&Number.isSafeInteger(data.total)&&data.total>=0&&data.total<=500&&
        (reportedTotal===null||reportedTotal===data.total),'DEERE_EQUIPMENT_TOTAL');
      reportedTotal=data.total;
    }
    for(const value of data.values){
      const row=parseRow(value,grant.organization_id,args.category);
      requireValue((!row.provider_equipment_id||!ids.has(row.provider_equipment_id))&&(!row.provider_erid||!erids.has(row.provider_erid)),'DEERE_EQUIPMENT_DUPLICATE');
      if(row.provider_equipment_id)ids.add(row.provider_equipment_id);if(row.provider_erid)erids.add(row.provider_erid);rows.push(row);
    }
    pages.push({offset,bytes:response.body.length,sha256:sha(response.body)});
    const next=nextOffset(data.links,grant.organization_id,args.category,offset);
    if(next===null){
      requireValue(reportedTotal===null||reportedTotal===rows.length,'DEERE_EQUIPMENT_INCOMPLETE');
      const retrievedAt=current();
      return Object.freeze({provider:'JOHN_DEERE_OPERATIONS_CENTER' as const,
        source:'AUTHORIZED_EQUIPMENT_DIRECTORY_READ_ONLY' as const,organization_id:grant.organization_id,
        approval_ref:grant.approval_ref,valid_until_ms:grant.valid_until_ms,retrieved_at_ms:retrievedAt,
        pages,rows,directory_complete:true,source_fact_id:null,actual_availability:'NOT_ESTABLISHED' as const,
        action_authority:false as const,test_only:true as const,production_hold:true as const});
    }
    requireValue(data.values.length===100,'DEERE_EQUIPMENT_PAGE_INCONSISTENT');
    offset=next;
  }
  throw Error('DEERE_EQUIPMENT_PAGE_LIMIT');
}
