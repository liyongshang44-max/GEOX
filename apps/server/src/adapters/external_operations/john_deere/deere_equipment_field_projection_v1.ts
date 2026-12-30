// Consume a retained, independently authorized equipment directory in the
// existing field-resource read surface. Never call the provider during a UI GET.
import {createHash} from 'node:crypto';
import type {ManagerAuthorityV1} from '../../../auth/manager_authority_v1.js';

export type DeereEquipmentFieldBindingV1=Readonly<{
 status:'ACTIVE';test_only:true;production_hold:true;
 purpose:'READ_FIELD_EQUIPMENT_DIRECTORY';
 tenant_id:string;project_id:string;group_id:string;field_id:string;actor_id:string;
 organization_id:string;equipment_ids:readonly string[];
 source_approval_ref:string;binding_version:string;catalog_sha256:string;
 valid_from_ms:number;valid_until_ms:number;
}>;
export type DeereFieldEquipmentViewV1={
 field_id:string;provider:'JOHN_DEERE_OPERATIONS_CENTER';semantics:'AUTHORIZED_DIRECTORY_ONLY';
 retrieved_at_ms:number;valid_until_ms:number;source_version:string;
 equipment:{provider_equipment_id:string;display_name:string;category:'Machine'|'Implement';
 make:string|null;model:string|null;actual_available_quantity:null;actual_available_windows:null;action_authority:false}[];
 action_authority:false;
};
export type DeereEquipmentFieldDirectoryV1={
 readonly mode:"TEST_ONLY";
 read(a:ManagerAuthorityV1):null|{view:DeereFieldEquipmentViewV1;assertCurrent:()=>boolean};
};
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
const id=(x:unknown):x is string=>typeof x==='string'&&/^[0-9]{1,20}$/.test(x);
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const label=(x:unknown):x is string=>typeof x==='string'&&x.trim().length>0&&x.length<=300&&!/[\x00-\x1f\x7f]/.test(x);
const integer=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0;
const fingerprint=(b:DeereEquipmentFieldBindingV1)=>JSON.stringify([
 b.status,b.test_only,b.production_hold,b.purpose,b.tenant_id,b.project_id,b.group_id,b.field_id,b.actor_id,
 b.organization_id,[...b.equipment_ids].sort(),b.source_approval_ref,b.binding_version,b.catalog_sha256,b.valid_from_ms,b.valid_until_ms]);
function permitted(a:ManagerAuthorityV1,b:DeereEquipmentFieldBindingV1|null,now:number):b is DeereEquipmentFieldBindingV1{
 return !!b&&a.field_id!==null&&a.action==='READ_FIELD_RESOURCES'&&a.valid_until_ms>now&&b.status==='ACTIVE'&&
 b.test_only===true&&b.production_hold===true&&b.purpose==='READ_FIELD_EQUIPMENT_DIRECTORY'&&
 (['tenant_id','project_id','group_id','field_id','actor_id'] as const).every(k=>a[k]===b[k])&&
 id(b.organization_id)&&Array.isArray(b.equipment_ids)&&b.equipment_ids.length>0&&b.equipment_ids.length<=200&&
 b.equipment_ids.every(id)&&new Set(b.equipment_ids).size===b.equipment_ids.length&&label(b.source_approval_ref)&&
 label(b.binding_version)&&hex(b.catalog_sha256)&&integer(b.valid_from_ms)&&integer(b.valid_until_ms)&&
 b.valid_from_ms<=now&&now<b.valid_until_ms;
}
export function createManagerDeereEquipmentFieldDirectoryV1(ports:{
 // Both ports are trusted, independently authorized, local/read-only. No
 // default lookup, no inferred field ownership, no live provider transport.
 resolveCurrentBinding:(a:ManagerAuthorityV1)=>DeereEquipmentFieldBindingV1|null;
 readRetainedCatalog:(binding:Readonly<DeereEquipmentFieldBindingV1>)=>Buffer|null;
 nowMs:()=>number;
}):DeereEquipmentFieldDirectoryV1{
 return {mode:"TEST_ONLY",read(a){
  try{
   const now=ports.nowMs(),original=ports.resolveCurrentBinding(a);
   if(!permitted(a,original,now))return null;
   const binding=structuredClone(original),key=fingerprint(binding);
   const bytes=ports.readRetainedCatalog(binding);
   if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>1024*1024||sha(bytes)!==binding.catalog_sha256)return null;
   const c=JSON.parse(bytes.toString('utf8'));
   if(c.provider!=='JOHN_DEERE_OPERATIONS_CENTER'||c.source!=='AUTHORIZED_EQUIPMENT_DIRECTORY_READ_ONLY'||
     c.organization_id!==binding.organization_id||c.approval_ref!==binding.source_approval_ref||
     c.directory_complete!==true||c.test_only!==true||c.production_hold!==true||c.action_authority!==false||
     c.actual_availability!=='NOT_ESTABLISHED'||c.source_fact_id!==null||!integer(c.retrieved_at_ms)||
     !integer(c.valid_until_ms)||c.retrieved_at_ms>now||c.valid_until_ms<=now||c.retrieved_at_ms>=c.valid_until_ms||
     !Array.isArray(c.rows)||c.rows.length>500)return null;
   const equipment:DeereFieldEquipmentViewV1['equipment']=[],seen=new Set<string>();
   for(const r of c.rows){
    if(!r||r.provider_equipment_id===null)continue; // ERID-only never maps.
    if(!id(r.provider_equipment_id)||seen.has(r.provider_equipment_id))return null;
    seen.add(r.provider_equipment_id);
    if(!binding.equipment_ids.includes(r.provider_equipment_id))continue;
    if(!label(r.display_name)||!['Machine','Implement'].includes(r.category)||
     !(r.make===null||label(r.make))||!(r.model===null||label(r.model))||
     r.directory_presence!=='PROVIDER_REPORTED_NOT_FIELD_AVAILABILITY'||r.actual_available_quantity!==null||
     r.actual_available_windows!==null||r.canonical_field_binding!==null||r.action_authority!==false)return null;
    equipment.push({provider_equipment_id:r.provider_equipment_id,display_name:r.display_name,category:r.category,
      make:r.make,model:r.model,actual_available_quantity:null,actual_available_windows:null,action_authority:false});
   }
   // The approved binding cannot silently disappear from an incomplete catalog.
   if(equipment.length!==binding.equipment_ids.length)return null;
   const until=Math.min(binding.valid_until_ms,c.valid_until_ms,a.valid_until_ms);
   const assertCurrent=()=>{try{
    const time=ports.nowMs(),b=ports.resolveCurrentBinding(a);
    return time<until&&permitted(a,b,time)&&fingerprint(b)===key;
   }catch{return false;}};
   if(!assertCurrent())return null;
   return {view:{field_id:binding.field_id,provider:'JOHN_DEERE_OPERATIONS_CENTER',semantics:'AUTHORIZED_DIRECTORY_ONLY',
     retrieved_at_ms:c.retrieved_at_ms,valid_until_ms:until,source_version:binding.catalog_sha256,equipment,action_authority:false},assertCurrent};
  }catch{return null;}
 }};
}
