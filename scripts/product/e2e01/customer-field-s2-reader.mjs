// Manager display and original-plan consumption share this exact read-only
// source adapter. No collection, write permission or source grant is created.
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {readRetainedS2FieldReferenceV1,readS2UnseededIncrementalFieldReferenceV1} from '../../../apps/server/src/services/retained_s2_field_reference_v1.ts';
import {customerWorkspaceS2Selection} from './contract.mjs';

const must=(v,c)=>{if(!v)throw Error(c);};
const algorithm='B08_MINUS_B04_OVER_SUM_SCL_4_5_6_POSITIVE_DENOMINATOR_NEAREST_V1';
export const fieldS2ReadPrefix=(scope,sha)=>'mcft-s2-test-only-v1/'+digest(scope)+'/'+sha+'/'+digest(algorithm);

export function createCustomerFieldS2Reader({customer,subject,config,readPolicy,assertAuthority,assertLandCurrent,readBoundary,loadReadObjects}){
 return async a=>{
  try{
   const fid=a.field_id;
   assertAuthority(a,fid,'READ_FIELD_GEOMETRY');
   await assertLandCurrent(fid);
   const sel=customerWorkspaceS2Selection(readPolicy(),subject,a);
   if(!sel)return null;
   const sc={...customer.scope,field_id:fid},pin=digest(sel);
   const current=async()=>{
    assertAuthority(a,fid,'READ_FIELD_GEOMETRY');await assertLandCurrent(fid);
    const next=customerWorkspaceS2Selection(readPolicy(),subject,a);
    must(next&&digest(next)===pin,'CUSTOMER_S2_SELECTION_CHANGED');
    assertAuthority(a,fid,'READ_FIELD_GEOMETRY');
   };
   const boundary=async()=>{
    await current();const b=await readBoundary(fid);await current();
    must(b&&Object.entries(sc).every(([k,v])=>b[k]===v)&&b.updated_ts_ms===sel.boundary_version&&b.boundary_sha256===sel.boundary_sha256,'CUSTOMER_S2_BOUNDARY_CHANGED');
    return b;
   };
   let retained;
   if(sel.provider==='CDSE_S2_UNSEEDED_INCREMENTAL'){
    const extra=fid!==customer.field_id;
    const entries=config.additionalIncrementalReads;
    const matching=Array.isArray(entries)?entries.filter(row=>row?.field_id===fid):[];
    const reader=extra?(matching.length===1?matching[0]:null):config.incrementalRead;
    const prefix=fieldS2ReadPrefix(sc,sel.boundary_sha256);
    if(!reader||extra&&(!['field_id','test_only','bucket','prefix','approval_ref'].every(k=>Object.hasOwn(reader,k))||Object.keys(reader).length!==5)||
       reader.test_only!==true||reader.bucket!=='geox-cook-test-raw'||reader.prefix!==prefix||reader.approval_ref!==sel.approval_ref)return null;
    const b=await boundary();
    const client=await loadReadObjects(fid,reader);
    if(!client||typeof client.getObject!=='function')return null;
    retained=await readS2UnseededIncrementalFieldReferenceV1(b,{getObject:async(key,statuses)=>{
     must(key===prefix+'/state.json'||key.startsWith(prefix+'/raw/')&&/^[a-f0-9]{64}$/.test(key.slice((prefix+'/raw/').length)),'CUSTOMER_S2_OBJECT_OUTSIDE_PREFIX');
     await boundary();const result=await client.getObject(key,statuses);await boundary();return result;
    }},new Date(sel.valid_until).toISOString());
   }else{
    if(fid!==customer.field_id||!Array.isArray(config.receipts)||JSON.stringify(config.receipts.map(e=>e.sha256))!==JSON.stringify(sel.receipt_sha256s))return null;
    retained=readRetainedS2FieldReferenceV1(config.receipts,sc);
   }
   await boundary();
   if(retained.boundary_sha256!==sel.boundary_sha256||retained.boundary_version!==sel.boundary_version)return null;
   return {...retained,source_display_valid_until:sel.valid_until,source_selection_sha256:pin};
  }catch{return null;}
 };
}
