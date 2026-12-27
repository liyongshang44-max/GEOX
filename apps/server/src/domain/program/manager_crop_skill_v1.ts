// Resolve the manager-facing descriptor from the existing Skill Registry's
// read-only fact projection, in the same scoped transaction as the plan.
import type {PoolClient} from "pg";
import type {ManagerAuthorityV1} from "../../auth/manager_authority_v1.js";
import {computeSkillRegistryReadRowsV1,type SkillRegistryReadRow} from "../../projections/skill_registry_read_v1.js";
import {BUILTIN_CROP_DESCRIPTORS_V1,cropScienceReferencesChangedV1,CROP_SKILL_CAPABILITY_V1,normalizeCropSkillCodeV1,parseRegisteredCropDescriptorV1,type CropSkillSnapshotV1} from "../../../../../packages/crop-skills/src/index.js";

import {resolveManagerProductionScienceAdapterV1} from "../decision/manager_reviewed_production_adapters_v1.js";

const descriptorSemantics="MANAGER_CROP_CAPABILITY_DESCRIPTOR_NOT_SCIENTIFIC_AUTHORITY" as const;
export async function managerCropSkillCatalogV1(c:PoolClient,a:ManagerAuthorityV1){
  const rows=await computeSkillRegistryReadRowsV1(c,a,{managerCropHistory:true});
  const catalog=new Map(BUILTIN_CROP_DESCRIPTORS_V1.map(row=>[row.crop_code,row]));
  const exact=(r:SkillRegistryReadRow)=>r.tenant_id===a.tenant_id&&r.project_id===a.project_id&&r.group_id===a.group_id&&r.scope_type==="TENANT"&&r.trigger_stage==="before_recommendation"&&!!r.crop_code;
  const definitions=rows.filter(r=>r.fact_type==="skill_definition_v1"&&exact(r));
  const hasDescriptor=(r:SkillRegistryReadRow)=>r.category==="agronomy"&&Array.isArray(r.payload_json?.capabilities)&&r.payload_json.capabilities.includes(CROP_SKILL_CAPABILITY_V1);
  // Recognize a previously registered crop capability by its historical
  // skill/crop identity, even if a later definition removes the capability
  // or a binding points to a new, not-yet-defined version. Such a change must
  // not silently reactivate the prior version or built-in descriptor.
  const known=definitions.filter(hasDescriptor);
  const bindings=rows.filter(r=>r.fact_type==="skill_binding_v1"&&exact(r)&&r.bind_target===a.tenant_id&&known.some(d=>d.skill_id===r.skill_id&&d.crop_code===r.crop_code));
  const codes=new Set(bindings.map(r=>normalizeCropSkillCodeV1(r.crop_code!)));
  const disabled=new Set<string>();
  const uniqueLatest=(values:SkillRegistryReadRow[])=>{
    if(!values.length)return null;
    const ts=values.reduce((latest,v)=>Math.max(latest,v.updated_at_ts_ms),0);
    const latest=values.filter(v=>v.updated_at_ts_ms===ts);
    return ts>0&&latest.length===1?latest[0]:null;
  };
  for(const code of codes){
    // Latest exact tenant/crop binding governs all registered versions.
    // Equal-time binding or definition rows are ambiguous, irrespective of
    // their fact IDs, serialization order or apparent ACTIVE status.
    const newest=uniqueLatest(bindings.filter(r=>normalizeCropSkillCodeV1(r.crop_code!)===code));
    catalog.delete(code);
    if(!newest||newest.status!=="ACTIVE"||newest.category!=="agronomy"||newest.rollout_mode!=="DIRECT"){disabled.add(code);continue;}
    const definition=uniqueLatest(definitions.filter(d=>d.skill_id===newest.skill_id&&d.version===newest.version&&d.crop_code===newest.crop_code));
    const value=definition&&hasDescriptor(definition)&&definition.status==="ACTIVE"&&definition.payload_json?.enabled===true&&definition.rollout_mode==="DIRECT"
      ?parseRegisteredCropDescriptorV1(definition.payload_json.binding_conditions?.manager_crop_descriptor_v1,code):null;
    if(!value){disabled.add(code);continue;}
    catalog.set(code,{...value,skill_id:newest.skill_id,version:newest.version,definition_fact_id:definition!.fact_id,binding_fact_id:newest.fact_id,semantics:descriptorSemantics});
  }
  return {active:[...catalog.values()],disabled:[...disabled]};
}
export async function currentManagerCropSkillV1(c:PoolClient,a:ManagerAuthorityV1,crop:string):Promise<CropSkillSnapshotV1|null>{
  return (await managerCropSkillCatalogV1(c,a)).active.find(d=>d.crop_code===normalizeCropSkillCodeV1(crop))??null;
}


// A legacy exact Program may predate the descriptor architecture. Keep its
// existing independently qualified reader path unless the Registry explicitly
// disables that crop. New known but unadapted crop descriptors do not grant
// scientific capacity. Each existing scientific reader keeps its own source,
// crop, product, regional and qualification checks.
export async function managerCropProductionScienceEnabledV1(c:PoolClient,a:ManagerAuthorityV1,p:{payload:{crop_code:string;crop_skill_snapshot?:unknown}}){
  const catalog=await managerCropSkillCatalogV1(c,a),code=normalizeCropSkillCodeV1(p.payload.crop_code);
  if(catalog.disabled.includes(code))return false;
  const skill=catalog.active.find(d=>d.crop_code===code);
  const saved=p.payload.crop_skill_snapshot as CropSkillSnapshotV1|undefined;
  // Historical plans replay exact qualified evidence separately. A CURRENT
  // evaluation must not silently use a reviewed sowing adapter which a newer
  // registered crop package removed (or start one without a plan snapshot).
  if(cropScienceReferencesChangedV1(skill,saved,code)||saved&&skill&&saved.production_science_adapter!==skill.production_science_adapter)return false;
  return !!resolveManagerProductionScienceAdapterV1(code,skill?.production_science_adapter)||(!skill?.definition_fact_id&&saved===undefined);
}
