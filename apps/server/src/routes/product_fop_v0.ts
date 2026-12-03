// Separate successor FOP-01 read endpoint. Do not alter frozen FOUI Wave-02
// three-route Product contract or legacy operation/approval/dispatch surfaces.
import type { FastifyInstance } from "fastify";
import {
  enforceFieldScopeOrDeny, enforceRouteRoleAuth,
} from "../auth/route_role_authz.js";
import { resolveCustomerScope } from "../services/customer/customer_scope_v1.js";
import {
  CustomerProductProjectionReadErrorV1,
  type CustomerProductReadScopeV1,
} from "../product_projection/customer/customer_product_projection_builder_v1.js";
import { PRODUCT_API_V1_BASE } from "./product_v1.js";
import { PRODUCT_API_RESPONSE_SCHEMA_V1 } from "../product_projection/customer/customer_product_projection_contracts_v1.js";
import {
  projectIrrigationOutcomeCaseV0,
  type FopReadSourcesV0,
} from "../product_projection/customer/irrigation_outcome_case_v1.js";

export type AuthorizedIrrigationEventReaderV0 = (
  scope: CustomerProductReadScopeV1 & { field_id: string },
  caseId: string,
) => Promise<FopReadSourcesV0 | null>;
export function registerFopProductReadV0Routes(
  app: FastifyInstance, options: { irrigationEventReader?: AuthorizedIrrigationEventReaderV0 } = {},
): void {
  // FOP read-only surface: does not acquire FDW identity, launch P27, or
  // query GEOX facts by field/time fallback. Requires a trusted injected source.
  app.get(`${PRODUCT_API_V1_BASE}/fields/:fieldRef/irrigation-events/:caseId`, async (request, reply) => {
    try {
      const auth = enforceRouteRoleAuth(request, reply, "fields", { asNotFound: true });
      if (!auth) return;
      const fieldRef = String((request.params as { fieldRef?: unknown }).fieldRef ?? "").trim();
      const caseId = String((request.params as { caseId?: unknown }).caseId ?? "").trim();
      if (!fieldRef || !caseId || fieldRef.length > 128 || caseId.length > 128 ||
        !/^[A-Za-z0-9_.:-]+$/.test(fieldRef) || !/^[A-Za-z0-9_.:-]+$/.test(caseId)) {
        throw new CustomerProductProjectionReadErrorV1("NOT_FOUND", 404);
      }
      if (!enforceFieldScopeOrDeny(auth, fieldRef, reply, { asNotFound: true })) return;
      if (!options.irrigationEventReader) {
        throw new CustomerProductProjectionReadErrorV1("FOP_CASE_SOURCE_AUTHORITY_UNAVAILABLE", 503);
      }
      const cs = resolveCustomerScope(auth);
      if (cs.scope_mode === "DENIED") {
        throw new CustomerProductProjectionReadErrorV1("NOT_FOUND", 404);
      }
      const scope = {
        tenant_id: String(auth.tenant_id), project_id: String(auth.project_id),
        group_id: String(auth.group_id), field_id: fieldRef,
        allowed_field_ids: cs.allowed_field_ids, can_preview_all_fields: cs.can_preview_all_fields,
      };
      const sources = await options.irrigationEventReader(scope, caseId);
      // Re-check current session and field authority after asynchronous I/O.
      const current = enforceRouteRoleAuth(request, reply, "fields", { asNotFound: true });
      if (!current) return;
      if (!enforceFieldScopeOrDeny(current, fieldRef, reply, { asNotFound: true })) return;
      if (String(current.tenant_id) !== scope.tenant_id ||
          String(current.project_id) !== scope.project_id ||
          String(current.group_id) !== scope.group_id ||
          String(current.actor_id) !== String(auth.actor_id) ||
          String(current.token_id) !== String(auth.token_id) ||
          String(current.role) !== String(auth.role)) {
        throw new CustomerProductProjectionReadErrorV1("NOT_FOUND", 404);
      }
      if (!sources) throw new CustomerProductProjectionReadErrorV1("NOT_FOUND", 404);
      if (sources.case_record?.ref?.id !== caseId || !sources.scope ||
          sources.scope.tenant_id !== scope.tenant_id ||
          sources.scope.project_id !== scope.project_id ||
          sources.scope.group_id !== scope.group_id ||
          sources.scope.field_id !== scope.field_id) {
        throw new CustomerProductProjectionReadErrorV1("NOT_FOUND", 404);
      }
      const generatedAt = new Date().toISOString();
      const projection = projectIrrigationOutcomeCaseV0(sources, generatedAt);
      reply.header("cache-control", "no-store");
      reply.header("x-geox-product-contract", "FOUI_PRODUCT_PROJECTION");
      reply.header("x-geox-product-authority-ceiling", "NON_AUTHORITATIVE_PRODUCT_PROJECTION_ONLY");
      return reply.send({
        schema_version: PRODUCT_API_RESPONSE_SCHEMA_V1,
        request_id: String(request.id ?? "unknown"),
        generated_at: generatedAt,
        derivation_version: "fop_irrigation_event_read_v0",
        projection,
      });
    } catch (error) {
      const mapped = error instanceof CustomerProductProjectionReadErrorV1
        ? error : new CustomerProductProjectionReadErrorV1("FOP_PRODUCT_READ_UNAVAILABLE", 503);
      reply.header("cache-control", "no-store");
      reply.code(mapped.statusCode).send({
        schema_version: "geox.product-api.error.v1",
        error: mapped.code, request_id: String(request.id ?? "unknown"),
      });
    }
  });

}


// Explicit isolated manager composition. Existing FDW identity and land/business
// READ are required on each request, with no legacy bearer or client claim fallback.
export function registerFopManagerNativeReadTestOnlyV0(app: FastifyInstance, pool: import("pg").Pool,
  authority: import("../auth/manager_authority_v1.js").ManagerAuthorizerV1,
  readCase: (credential:string,scope:import("../product_projection/customer/irrigation_outcome_case_v1.js").FopScopeV0,caseId:string)=>Promise<unknown>,
  comparison?: Omit<NonNullable<FopReadSourcesV0["controlled_comparison"]>,"scope"|"operation_plan_id">) {
  if(process.env.FOP_B5_NATIVE_READ_TEST_ONLY!=="1"||process.env.GEOX_RUNTIME_ENV!=="test"||
     process.env.NODE_ENV==="production"||process.env.P6_TEST_ONLY!=="1"||
     process.env.GITHUB_REPOSITORY!=="liyongshang44-max/farm-decision-workspace"||
     process.env.GITHUB_HEAD_REF!=="acceptance/fop01b-native-b1-private"||
     process.env.GITHUB_ACTIONS!=="true"||process.env.RUNNER_ENVIRONMENT!=="github-hosted"||
     process.env.GITHUB_EVENT_NAME!=="pull_request")throw Error("FOP_B5_PRIVATE_COMPOSITION_REQUIRED");
  app.get("/api/v1/manager/fields/:fieldRef/business-cases/:caseId/native-outcome",async(req,reply)=>{
    reply.header("cache-control","no-store");
    try{
      const {fieldRef,caseId}=req.params as {fieldRef:string;caseId:string};
      if(!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(fieldRef)||! /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(caseId))
        return reply.status(404).send({error:"NOT_FOUND"});
      const credential=/^Bearer (\S+)$/.exec(String(req.headers.authorization??""))?.[1];
      if(!credential)return reply.status(401).send({error:"MANAGER_CREDENTIAL_REQUIRED"});
      const grant=await authority.authorize(credential,fieldRef,"READ_FIELD_GEOMETRY");
      const scope={tenant_id:grant.tenant_id,project_id:grant.project_id,group_id:grant.group_id,field_id:fieldRef};
      const {readNativeFopSimulationEventV0}=await import("../product_projection/customer/fop_fdW_p16_test_only_source_v0.js");
      const sources=await readNativeFopSimulationEventV0(pool,scope,caseId,async({scope:s,caseId:id})=>readCase(credential,s,id));
      // Re-read current FDW case and current land grant after the DB read.
      const current=await authority.authorize(credential,fieldRef,"READ_FIELD_GEOMETRY");
      if(current.actor_id!==grant.actor_id||current.tenant_id!==scope.tenant_id||
         current.project_id!==scope.project_id||current.group_id!==scope.group_id||
         current.mapping_version!==grant.mapping_version)throw Error("MANAGER_SCOPE_CHANGED");
      const {readActualManagerFdwP16CaseV0}=await import("../product_projection/customer/fop_fdW_p16_test_only_source_v0.js");
      const reread=await readActualManagerFdwP16CaseV0(scope,caseId,async({scope:s,caseId:id})=>readCase(credential,s,id));
      if(reread.case_record.ref.content_hash!==sources.case_record.ref.content_hash||
         reread.case_record.ref.version!==sources.case_record.ref.version)throw Error("FOP_CASE_CHANGED_DURING_READ");
      authority.assertCurrent(current,fieldRef,"READ_FIELD_GEOMETRY");
      if(comparison && sources.link_candidates.length===1) sources.controlled_comparison={...structuredClone(comparison),scope,operation_plan_id:sources.link_candidates[0].operation_plan_id};
      const projection=projectIrrigationOutcomeCaseV0(sources,new Date().toISOString());
      return reply.send({projection,evidence_class:"TEST_ONLY",production:false,physical_execution:false});
    }catch(e){
      const status=Number((e as any)?.status??(e as any)?.statusCode);
      return reply.status([401,403,404,409,503].includes(status)?status:503).send({error:"FOP_NATIVE_OUTCOME_READ_HELD"});
    }
  });
}
