// Browser recovery retains the actual manager crop. Older W3 recovery records
// predate this field and were only ever created for grain/silage maize.
export function pendingManagerCropV1(value:unknown):string|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const p=value as {crop?:unknown;form?:{yieldBasis?:{product_type?:unknown}}};
 if(Object.prototype.hasOwnProperty.call(p,"crop")){
  return typeof p.crop==="string"&&/^[A-Z0-9][A-Z0-9_.:-]{0,127}$/.test(p.crop)?p.crop==="MAIZE"?"CORN":p.crop:null;
 }
 return ["GRAIN_MAIZE","SILAGE_MAIZE"].includes(String(p.form?.yieldBasis?.product_type))?"CORN":null;
}
