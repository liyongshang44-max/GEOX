import type { Pool } from "pg";

import { appendSkillDefinitionFact, digestJson, type SkillDefinitionFactPayload } from "../../domain/skill_registry/facts.js";
import { computeSkillRegistryReadRowsV1, filterSkillRegistryReadRowsV1, projectSkillRegistryReadV1, type SkillRegistryReadRow } from "../../projections/skill_registry_read_v1.js";
import type { TenantTriple } from "./skill_trace_service.js";
import type { AoActAuthContextV0 } from "../../auth/ao_act_authz_v0.js";
import { appendSkillBinding } from "./skill_binding_service.js";
import { CropPackageErrorV1, type ManagerCropPackageRequestV1 } from "./crop_package_service_v1.js";
import { recordSecurityAuditEventV1 } from "../security_audit_service_v1.js";
import { builtinCropSkillV1, CROP_SKILL_CAPABILITY_V1, normalizeCropSkillCodeV1, parseRegisteredCropDescriptorV1 } from "../../../../../packages/crop-skills/src/index.js";

type SkillRow = {
  fact_type: string;
  fact_id: string;
  skill_id: string;
  version: string;
  category: string | null;
  legacy_category: string | null;
  status: string | null;
  scope_type: string | null;
  rollout_mode: string | null;
  result_status: string | null;
  crop_code: string | null;
  device_type: string | null;
  trigger_stage: string | null;
  bind_target: string | null;
  operation_id: string | null;
  field_id: string | null;
  device_id: string | null;
  lifecycle_version: number | null;
  payload_json: any;
  occurred_at: string;
  updated_at_ts_ms: number;
};

export async function listSkills(pool: Pool, tenant: TenantTriple, filters: Record<string, unknown>) {
  const projected = await computeSkillRegistryReadRowsV1(pool, tenant);
  const rows = filterSkillRegistryReadRowsV1(projected, {
    ...tenant,
    category: typeof filters.category === "string" ? filters.category : undefined,
    status: typeof filters.status === "string" ? filters.status : undefined,
    crop_code: typeof filters.crop_code === "string" ? filters.crop_code : undefined,
    device_type: typeof filters.device_type === "string" ? filters.device_type : undefined,
    trigger_stage: typeof filters.trigger_stage === "string" ? filters.trigger_stage : undefined,
    bind_target: typeof filters.bind_target === "string" ? filters.bind_target : undefined,
    fact_type: "skill_definition_v1",
  });
  const bindingRows = filterSkillRegistryReadRowsV1(projected, {
    ...tenant,
    crop_code: typeof filters.crop_code === "string" ? filters.crop_code : undefined,
    bind_target: typeof filters.bind_target === "string" ? filters.bind_target : undefined,
    fact_type: "skill_binding_v1",
  });

  const bindingMap = new Map<string, string>();
  for (const row of bindingRows) {
    const key = `${row.skill_id}::${row.version}`;
    if (!bindingMap.has(key)) bindingMap.set(key, String(row.status ?? "DISABLED").toUpperCase());
  }

  return rows.map((row) => ({
    skill_id: row.skill_id,
    version: row.version,
    display_name: String(row.payload_json?.display_name ?? row.skill_id),
    category: row.category ?? "unknown",
    legacy_category: row.legacy_category,
    skill_type: row.category ?? "unknown",
    status: row.status,
    trigger_stage: row.trigger_stage,
    scope_type: row.scope_type,
    rollout_mode: row.rollout_mode,
    crop_code: row.crop_code,
    device_type: row.device_type,
    binding_status: bindingMap.get(`${row.skill_id}::${row.version}`) ?? "UNBOUND",
    updated_at: row.occurred_at,
  }));
}

export async function getSkillDetail(pool: Pool, tenant: TenantTriple, skill_id: string) {
  const projected = await computeSkillRegistryReadRowsV1(pool, tenant);
  const rows = projected.filter((row) => row.skill_id === skill_id).slice(0, 500) as SkillRow[];
  if (!rows.length) return null;

  const defs = rows.filter((r) => r.fact_type === "skill_definition_v1");
  const bindings = rows.filter((r) => r.fact_type === "skill_binding_v1");
  const runs = rows.filter((r) => r.fact_type === "skill_run_v1");
  const latestDef = defs[0] ?? rows[0];
  const activeVersion = defs.find((d) => String(d.status ?? "").toUpperCase() === "ACTIVE")?.version ?? latestDef.version;
  const latestRuns = runs.slice(0, 20);

  const definition = latestDef.payload_json ?? {};
  return {
    skill_id,
    skill_version: String(definition.skill_version ?? definition.version ?? latestDef.version ?? "v1"),
    skill_category: String(definition.skill_category ?? definition.category ?? latestDef.category ?? "unknown").toLowerCase(),
    risk_level: definition.risk_level ?? null,
    capabilities: Array.isArray(definition.capabilities) ? definition.capabilities : [],
    required_evidence: Array.isArray(definition.required_evidence) ? definition.required_evidence : [],
    binding_conditions: definition.binding_conditions ?? {},
    fallback_policy: definition.fallback_policy ?? {},
    audit_policy: definition.audit_policy ?? {},
    enabled: typeof definition.enabled === "boolean" ? definition.enabled : String(latestDef.status ?? "").toUpperCase() === "ACTIVE",
    definition,
    current_enabled_version: activeVersion,
    compatibility: {
      crop_code: latestDef.crop_code,
      device_type: latestDef.device_type,
      trigger_stage: latestDef.trigger_stage,
      scope_type: latestDef.scope_type,
      bind_targets: Array.from(new Set(bindings.map((x) => x.bind_target).filter(Boolean))),
    },
    default_config: latestDef.payload_json?.default_config ?? {},
    recent_run_summary: {
      total: latestRuns.length,
      success: latestRuns.filter((r) => String(r.result_status ?? "").toUpperCase() === "SUCCESS").length,
      failed: latestRuns.filter((r) => String(r.result_status ?? "").toUpperCase() === "FAILED").length,
      timeout: latestRuns.filter((r) => String(r.result_status ?? "").toUpperCase() === "TIMEOUT").length,
      latest_at: latestRuns[0]?.occurred_at ?? null,
    },
  };
}

export async function updateSkillStatus(pool: Pool, tenant: TenantTriple, skill_id: string, status: "ACTIVE" | "DISABLED") {
  await projectSkillRegistryReadV1(pool, tenant);
  const latestQ = await pool.query<SkillRow>(
    `SELECT * FROM skill_registry_read_v1
     WHERE tenant_id = $1 AND project_id = $2 AND group_id = $3
       AND fact_type = 'skill_definition_v1'
       AND skill_id = $4
     ORDER BY updated_at_ts_ms DESC LIMIT 1`,
    [tenant.tenant_id, tenant.project_id, tenant.group_id, skill_id],
  );
  const latest = latestQ.rows?.[0];
  if (!latest) return null;

  const payload = latest.payload_json as SkillDefinitionFactPayload;
  return appendSkillDefinitionFact(pool, { ...payload, status });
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
export async function applyManagerCropPackageV1(pool: Pool, auth: AoActAuthContextV0, request: ManagerCropPackageRequestV1) {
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
    const binding = await appendSkillBinding(client,{...base,enabled:status==="ACTIVE",bind_target:request.scope.tenant_id,priority:0,changed_by_actor_id:auth.actor_id,changed_by_token_id:auth.token_id,change_reason:request.reason});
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

// Register descriptor-only real device template packages via the same registry
// maintenance and audit surface. No device identity or source grant is issued.
import {DEVICE_TEMPLATE_CAPABILITY_V1,isNewDeviceTemplateCodeV1,parseRegisteredDeviceTemplateV1} from '../../domain/device_templates/device_templates_v1.js';
import {DeviceTemplatePackageErrorV1,readRegisteredDeviceTemplateHistoryV1,deviceTemplateRegistryLockKeyV1} from '../../domain/device_templates/registered_device_template_v1.js';
import type {ManagerDeviceTemplatePackageRequestV1} from './device_template_package_service_v1.js';
export async function applyManagerDeviceTemplatePackageV1(pool:Pool,auth:AoActAuthContextV0,request:ManagerDeviceTemplatePackageRequestV1){
 if(auth.role!=='admin'||!auth.scopes.includes('skill.definition.write')||!auth.scopes.includes('skill.binding.write')||auth.allowed_field_ids.length)throw new DeviceTemplatePackageErrorV1(403,'SKILL_PACKAGE_WRITE_DENIED');
 if(auth.tenant_id!==request.scope.tenant_id||auth.project_id!==request.scope.project_id||auth.group_id!==request.scope.group_id)throw new DeviceTemplatePackageErrorV1(404,'NOT_FOUND');
 const code=request.template_code;if(!isNewDeviceTemplateCodeV1(code))throw new DeviceTemplatePackageErrorV1(400,'DEVICE_TEMPLATE_CODE_INVALID_OR_BUILTIN');
 const raw=request.action==='install'?parseRegisteredDeviceTemplateV1(request.descriptor,code):null;
 if(request.action==='install'&&!raw)throw new DeviceTemplatePackageErrorV1(400,'DEVICE_TEMPLATE_DESCRIPTOR_INVALID');
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[deviceTemplateRegistryLockKeyV1(request.scope,code)]);
  const h=await readRegisteredDeviceTemplateHistoryV1(client,request.scope,code),{skill_id,current}=h;
  if((current?.fact_id??null)!==request.expected_binding_fact_id)throw new DeviceTemplatePackageErrorV1(409,'DEVICE_TEMPLATE_BINDING_CHANGED');
  const matches=h.definitions.filter(x=>x.version===request.version);
  if(matches.length>1)throw new DeviceTemplatePackageErrorV1(409,'DEVICE_TEMPLATE_VERSION_IMMUTABLE');
  const d=matches[0];let definitionFactId=d?.fact_id;
  const base={...request.scope,skill_id,version:request.version,category:'DEVICE' as const,scope_type:'TENANT' as const,rollout_mode:'DIRECT' as const,trigger_stage:'before_recommendation' as const};
  const unchanged=(status:'ACTIVE'|'DISABLED')=>({changed:false,skill_id,version:request.version,definition_fact_id:definitionFactId!,binding_fact_id:current!.fact_id,status});
  if(request.action==='disable'){
   if(!current||current.version!==request.version||!d)throw new DeviceTemplatePackageErrorV1(409,'DEVICE_TEMPLATE_VERSION_NOT_CURRENT');
   if(current.status==='DISABLED'){await client.query('COMMIT');return unchanged('DISABLED');}
  }else{
   if(d&&(d.status!=='ACTIVE'||d.payload_json?.enabled!==true||digestJson(parseRegisteredDeviceTemplateV1(d.payload_json?.binding_conditions?.manager_device_template_v1,code))!==digestJson(raw)))throw new DeviceTemplatePackageErrorV1(409,'DEVICE_TEMPLATE_VERSION_IMMUTABLE');
   if(!d){const def=await appendSkillDefinitionFact(client,{...base,status:'ACTIVE',display_name:raw!.label,input_schema_digest:digestJson('geox.manager.device-template-package.v1'),output_schema_digest:digestJson(raw),enabled:true,binding_priority:0,capabilities:[DEVICE_TEMPLATE_CAPABILITY_V1],binding_conditions:{manager_device_template_v1:raw}});definitionFactId=def.fact_id;}
   if(current?.status==='ACTIVE'&&current.version===request.version){await client.query('COMMIT');return unchanged('ACTIVE');}
  }
  const status=request.action==='install'?'ACTIVE':'DISABLED';
  const binding=await appendSkillBinding(client,{...base,enabled:status==='ACTIVE',bind_target:request.scope.tenant_id,priority:0,changed_by_actor_id:auth.actor_id,changed_by_token_id:auth.token_id,change_reason:request.reason});
  const after=await readRegisteredDeviceTemplateHistoryV1(client,request.scope,code);
  if(after.current?.fact_id!==binding.fact_id)throw new DeviceTemplatePackageErrorV1(409,'DEVICE_TEMPLATE_BINDING_CHANGED');
  await recordSecurityAuditEventV1(client,{...request.scope,actor_id:auth.actor_id,token_id:auth.token_id,role:auth.role,action:'skill.device_template_package.'+request.action,target_type:'skill_binding',target_id:binding.payload.binding_id,result:'ALLOW',reason:request.reason,source:'api/v1/skill/register',metadata:{definition_fact_id:definitionFactId!,binding_fact_id:binding.fact_id,version:request.version,descriptor_only:true}});
  await client.query('COMMIT');return {changed:true,skill_id,version:request.version,definition_fact_id:definitionFactId!,binding_fact_id:binding.fact_id,status};
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}finally{client.release();}
}
