import type { Pool } from "pg";
import { z } from "zod";
import type { AoActAuthContextV0 } from "../../auth/ao_act_authz_v0.js";
import { appendSkillBindingFact, appendSkillDefinitionFact, digestJson } from "../../domain/skill_registry/facts.js";
import { computeSkillRegistryReadRowsV1, type SkillRegistryReadRow } from "../../projections/skill_registry_read_v1.js";
import { recordSecurityAuditEventV1 } from "../security_audit_service_v1.js";
import { builtinCropSkillV1, CROP_SKILL_CAPABILITY_V1, normalizeCropSkillCodeV1, parseRegisteredCropDescriptorV1 } from "../../../../../packages/crop-skills/src/index.js";

const identifier = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const scope = z.object({ tenant_id: z.string().min(1), project_id: z.string().min(1), group_id: z.string().min(1) }).strict();
const methodRefs = z.object({thermal_method_id:identifier.nullable(),reviewed_sowing_adapter:identifier.nullable(),production_science_adapter:identifier.nullable()}).strict();
const common = { schema: z.literal("geox.manager.crop-package.v1"), scope, crop_code: identifier, version: identifier, expected_binding_fact_id: z.string().min(1).nullable(), reason: z.string().trim().min(1).max(1000) };
export const ManagerCropPackageRequestV1Schema = z.discriminatedUnion("action", [
  z.object({ ...common, action: z.literal("install"), descriptor: z.object({ crop_code: identifier, label: z.string(), products: z.array(z.object({ product_type: identifier, label: z.string() }).strict()).min(1).max(16),methods:methodRefs.optional() }).strict() }).strict(),
  z.object({ ...common, action: z.literal("disable") }).strict(),
]);
type Request = z.infer<typeof ManagerCropPackageRequestV1Schema>;
export class CropPackageErrorV1 extends Error {
  constructor(readonly status: 400|403|404|409, message: string) { super(message); }
}
const isDescriptor = (r: SkillRegistryReadRow) => r.fact_type === "skill_definition_v1" && r.category === "agronomy" && Array.isArray(r.payload_json?.capabilities) && r.payload_json.capabilities.includes(CROP_SKILL_CAPABILITY_V1);
const latest = (rows: SkillRegistryReadRow[]) => {
  if (!rows.length) return null;
  const ts = rows.reduce((max,row)=>Math.max(max,row.updated_at_ts_ms),0);
  const at = rows.filter(row => row.updated_at_ts_ms === ts);
  if (at.length !== 1 || ts <= 0) throw new CropPackageErrorV1(409, "AMBIGUOUS_CROP_PACKAGE_HISTORY");
  return at[0];
};

// Restricted data-only installation through the existing registry, never an
// executable plug-in loader. Existing reviewed scientific methods keep their
// own eligibility checks; a novel crop has no qualified science by default.
export async function applyManagerCropPackageV1(pool: Pool, auth: AoActAuthContextV0, request: Request) {
  if (auth.role !== "admin" || !auth.scopes.includes("skill.definition.write") || !auth.scopes.includes("skill.binding.write") || auth.allowed_field_ids.length) throw new CropPackageErrorV1(403, "SKILL_PACKAGE_WRITE_DENIED");
  if (auth.tenant_id !== request.scope.tenant_id || auth.project_id !== request.scope.project_id || auth.group_id !== request.scope.group_id) throw new CropPackageErrorV1(404, "NOT_FOUND");
  const code = normalizeCropSkillCodeV1(request.crop_code), skill_id = "geox.crop." + code.toLowerCase();
  const builtin=builtinCropSkillV1(code);
  if(builtin && (request.version===builtin.version || request.action==="install"&&!request.descriptor.methods))throw new CropPackageErrorV1(400,"BUILTIN_CROP_REQUIRES_EXPLICIT_REVIEWED_METHODS_AND_NEW_VERSION");
  const descriptor = request.action === "install" ? parseRegisteredCropDescriptorV1(request.descriptor, code) : null;
  if (request.action === "install" && !descriptor) throw new CropPackageErrorV1(400, "INVALID_CROP_DESCRIPTOR");
  const raw = descriptor && { crop_code: descriptor.crop_code, label: descriptor.label, products: descriptor.products,
    ...(request.action==="install"&&request.descriptor.methods?{methods:{thermal_method_id:descriptor.thermal_method_id,reviewed_sowing_adapter:descriptor.reviewed_sowing_adapter,production_science_adapter:descriptor.production_science_adapter}}:{}) };
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [JSON.stringify([request.scope.tenant_id,request.scope.project_id,request.scope.group_id,code])]);
    const rows = await computeSkillRegistryReadRowsV1(client, request.scope, {managerCropHistory:true});
    const definitions = rows.filter(r => r.fact_type === "skill_definition_v1" && r.skill_id === skill_id);
    if (definitions.some(r=>!isDescriptor(r)||r.crop_code!==code.toLowerCase()||r.scope_type!=="TENANT"||r.trigger_stage!=="before_recommendation"||r.rollout_mode!=="DIRECT")) throw new CropPackageErrorV1(409,"CROP_PACKAGE_ID_CONFLICT");
    const known = new Set(rows.filter(r => isDescriptor(r) && r.crop_code === code.toLowerCase()).map(r => r.skill_id));
    const bindings = rows.filter(r => r.fact_type === "skill_binding_v1" && (r.skill_id === skill_id || known.has(r.skill_id)) && r.crop_code === code.toLowerCase() && r.scope_type === "TENANT" && r.trigger_stage === "before_recommendation" && r.bind_target === request.scope.tenant_id);
    const current = latest(bindings);
    if (bindings.some(r=>r.skill_id!==skill_id || r.category!=="agronomy" || r.rollout_mode!=="DIRECT" || !["ACTIVE","DISABLED"].includes(r.status??"")) || (current?.fact_id??null)!==request.expected_binding_fact_id) throw new CropPackageErrorV1(409,"CROP_PACKAGE_BINDING_CHANGED");
    const matching = definitions.filter(r=>r.version===request.version);
    const definition = latest(matching);
    let definitionFactId = definition?.fact_id;
    if(current?.version===request.version&&!definition)throw new CropPackageErrorV1(409,"CROP_PACKAGE_DEFINITION_MISSING");
    const base = {...request.scope,skill_id,version:request.version,category:"AGRONOMY" as const,scope_type:"TENANT" as const,rollout_mode:"DIRECT" as const,trigger_stage:"before_recommendation" as const,crop_code:code};
    if (request.action==="disable") {
      if (!current || current.version!==request.version || !definition) throw new CropPackageErrorV1(409,"CROP_PACKAGE_VERSION_NOT_CURRENT");
      if (current.status==="DISABLED") { await client.query("COMMIT"); return { changed:false,skill_id,version:request.version,definition_fact_id:definition.fact_id,binding_fact_id:current.fact_id,status:"DISABLED" }; }
    } else {
      if (definition && (matching.length!==1 || definition.status!=="ACTIVE" || definition.payload_json?.enabled!==true || digestJson(parseRegisteredCropDescriptorV1(definition.payload_json?.binding_conditions?.manager_crop_descriptor_v1,code))!==digestJson(descriptor))) throw new CropPackageErrorV1(409,"CROP_PACKAGE_VERSION_IMMUTABLE");
      if (!definition) {
        const inserted = await appendSkillDefinitionFact(client,{...base,status:"ACTIVE",display_name:raw!.label,input_schema_digest:digestJson("geox.manager.crop-package.v1"),output_schema_digest:digestJson(raw),enabled:true,binding_priority:0,capabilities:[CROP_SKILL_CAPABILITY_V1],binding_conditions:{manager_crop_descriptor_v1:raw}});
        definitionFactId = inserted.fact_id;
      }
      if (current?.status==="ACTIVE" && current.version===request.version) { await client.query("COMMIT"); return {changed:false,skill_id,version:request.version,definition_fact_id:definitionFactId!,binding_fact_id:current.fact_id,status:"ACTIVE"}; }
    }
    const status = request.action==="install"?"ACTIVE":"DISABLED";
    const binding = await appendSkillBindingFact(client,{...base,status,bind_target:request.scope.tenant_id,priority:0,changed_by_actor_id:auth.actor_id,changed_by_token_id:auth.token_id,change_reason:request.reason},{source:"api/v1/skills/crop-package",require_security_metadata:true});
    // If another legacy writer or an equal-time fact raced this transaction,
    // do not introduce an ambiguous latest registration.
    const after = await computeSkillRegistryReadRowsV1(client,request.scope,{managerCropHistory:true});
    const actual = latest(after.filter(r=>r.fact_type==="skill_binding_v1"&&(r.skill_id===skill_id||known.has(r.skill_id))&&r.crop_code===code.toLowerCase()&&r.scope_type==="TENANT"&&r.trigger_stage==="before_recommendation"&&r.bind_target===request.scope.tenant_id));
    if(actual?.fact_id!==binding.fact_id)throw new CropPackageErrorV1(409,"CROP_PACKAGE_BINDING_CHANGED");
    await recordSecurityAuditEventV1(client,{...request.scope,actor_id:auth.actor_id,token_id:auth.token_id,role:auth.role,action:"skill.crop_package."+request.action,target_type:"skill_binding",target_id:binding.payload.binding_id,result:"ALLOW",reason:request.reason,source:"api/v1/skill/register",metadata:{definition_fact_id:definitionFactId!,binding_fact_id:binding.fact_id,version:request.version,descriptor_only:true}});
    await client.query("COMMIT");
    return {changed:true,skill_id,version:request.version,definition_fact_id:definitionFactId!,binding_fact_id:binding.fact_id,status};
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
