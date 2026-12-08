import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import type { ManagerAuthorityV1 } from "../../auth/manager_authority_v1.js";
import { projectFieldProgramDeclaredContextV1 } from "../../context/field_program_context_projection_v1.js";
import { contextSnapshotV1Schema } from "../../contracts/canonical_context_v1.js";
import { ProgramHoldV1, readExactManagerProgramV1, readCurrentManagerProgramV1 } from "../program/manager_field_program_v1.js";

const source="manager/decision-time-basis/v1";
const missing=["MCFT_STATE","MCFT_FORECAST","MCFT_SCENARIO","ADR_APPLICABILITY","EVIDENCE_QUALIFICATION","POLICY","ACTION_WINDOW","RESOURCE_AVAILABILITY"] as const;
export async function captureManagerDecisionTimeBasisV1(c:PoolClient,a:ManagerAuthorityV1,programId:string,programFactId:string,requestId:string,assertCurrent:()=>void) {
  // Caller supplies an exact program reference, never a decision time or authority ref.
  // REPEATABLE READ transaction required by the owning command route.
  const program=await readExactManagerProgramV1(c,a,programId,programFactId);
  const current=await readCurrentManagerProgramV1(c,a,programId);
  if(current.fact_id!==program.fact_id)throw new ProgramHoldV1(409,"DECISION_PROGRAM_VERSION_CONFLICT");
  const clock=await c.query("SELECT clock_timestamp() AS now");
  const decisionTime=new Date(clock.rows[0].now).toISOString();
  if(Date.parse(program.occurred_at)>Date.parse(decisionTime) || program.payload.updated_ts>Date.parse(decisionTime))
    throw new ProgramHoldV1(409,"DECISION_PROGRAM_FROM_FUTURE");
  const fact_id="r2_basis_"+createHash("sha256").update(JSON.stringify([a.tenant_id,a.project_id,a.group_id,a.field_id,a.actor_id,requestId])).digest("hex");
  const projected=projectFieldProgramDeclaredContextV1({
    field_program:{type:"field_program_v1",payload:program.payload},
    decision_time:decisionTime,source_ref:"field_program_fact_v1:"+program.fact_id,
    snapshot_id:"context_snapshot:field_program_fact:"+program.fact_id+":"+fact_id,
  });
  const snapshot=contextSnapshotV1Schema.parse({
    ...projected.snapshot,
    assertions:projected.assertions.map(x=>({
      ...x,assertion_id:x.assertion_id+":"+program.fact_id,
      value:x.kind==="CUSTOMER_GOAL"?{...program.payload.goal_profile,targets:program.payload.targets??null}:x.value,
      limitations:[...x.limitations,"DECLARED_NOT_OBSERVED"],
    })),
    limitations:[...projected.snapshot.limitations,"PROGRAM_ONLY_PARTIAL","NO_HISTORICAL_REPLAY","NO_ACTION_AUTHORITY"],
  });
  const basis={
    status:"PARTIAL" as const, decision_time:decisionTime,evidence_cutoff:decisionTime,
    program_fact_id:program.fact_id,program_fact_occurred_at:program.occurred_at,
    program_source_hash:null,program_revision:program.payload.revision??null,
    source_binding:"EXACT_PROGRAM_FACT_VISIBLE_AT_CAPTURE" as const,
    authority_state:"TRACE_ONLY" as const,
    captured_by:a.actor_id,grant_source_ref:a.grant_source_ref,
    missing_sources:[...missing],state_refs:[],forecast_refs:[],scenario_refs:[],knowledge_claim_refs:[],
    policy_refs:[],permission_refs:[],action_window_refs:[],
    uncertainty:"UNKNOWN",freshness:"NOT_ESTABLISHED",
    test_only:true,production_eligible:false,action_authority:false,
  };
  assertCurrent();
  const q=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",
    [fact_id,decisionTime,source,JSON.stringify({type:"context_snapshot_v1",payload:snapshot,basis})]);
  if(q.rowCount!==1)throw new ProgramHoldV1(409,"DECISION_BASIS_REQUEST_ALREADY_USED");
  return {fact_id,snapshot,basis};
}
export async function readManagerDecisionTimeBasisV1(c:PoolClient,a:ManagerAuthorityV1,factId:string) {
  const q=await c.query(`SELECT fact_id,occurred_at,record_json FROM public.facts
    WHERE fact_id=$1 AND source=$2 AND record_json->>'type'='context_snapshot_v1'
      AND record_json#>>'{payload,scope,tenant_id}'=$3 AND record_json#>>'{payload,scope,project_id}'=$4
      AND record_json#>>'{payload,scope,group_id}'=$5 AND record_json#>>'{payload,scope,field_id}'=$6 LIMIT 2`,
    [factId,source,a.tenant_id,a.project_id,a.group_id,a.field_id]);
  if(q.rows.length!==1)throw new ProgramHoldV1(404,"NOT_FOUND");
  const row=q.rows[0],record=row.record_json;
  const snapshot=contextSnapshotV1Schema.parse(record.payload);
  const basis=record.basis;
  if(!basis || snapshot.decision_time!==basis.decision_time || basis.decision_time!==basis.evidence_cutoff ||
    new Date(row.occurred_at).toISOString()!==basis.decision_time || basis.status!=="PARTIAL" ||
    basis.authority_state!=="TRACE_ONLY" || basis.test_only!==true || basis.production_eligible!==false ||
    basis.action_authority!==false || snapshot.scope.zone_id!==null ||
    !snapshot.assertions.every(x=>x.source_ref==="field_program_fact_v1:"+basis.program_fact_id))
    throw new ProgramHoldV1(409,"DECISION_BASIS_IDENTITY_INVALID");
  // Read the persisted snapshot itself, not a current Program/State/Forecast.
  return {fact_id:String(row.fact_id),snapshot,basis};
}
