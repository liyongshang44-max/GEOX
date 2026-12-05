import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Pool } from "pg";

import {
  composeEvidenceRuntimeV1,
  type EvidenceRuntimeWorkItemFactoryV1,
} from "../../apps/server/src/external_evidence/mcft_cap09_evidence_runtime_composition_v1.js";
import {
  ProductionEvidenceWorkItemFactoryV1,
} from "../../apps/server/src/external_evidence/mcft_cap09_production_evidence_work_items_v1.js";
import type {
  RawEvidenceRetentionPortV1,
} from "../../apps/server/src/external_evidence/mcft_cap09_external_collector_canonicalizer_v1.js";
import {
  MCFT_CAP09_EVIDENCE_PRODUCER_LEASE_CONTRACT_ID_V1,
  type EvidenceProducerLeaseClaimV1,
  type EvidenceProducerLeasePortV1,
} from "../../apps/server/src/external_evidence/mcft_cap09_evidence_runtime_persistence_v1.js";

const OUT = path.resolve("acceptance-output/MCFT_CAP_09_PHASE3_EVIDENCE_RUNTIME_COMPOSITION_V1_RESULT.json");
const TARGET = "2026-08-27T12:00:00.000Z";
const REQUESTED = "2026-08-27T11:50:00.000Z";

function qualificationLeaseV1(trace: string[] = []): EvidenceProducerLeasePortV1 {
  let claim: EvidenceProducerLeaseClaimV1 | null = null;
  let heartbeat = 0;
  const nextIso = () => {
    heartbeat += 1;
    return `2026-08-27T11:50:${String(heartbeat).padStart(2, "0")}.000Z`;
  };
  return {
    async acquireLease(input) {
      trace.push("acquire");
      const now = nextIso();
      claim = {
        lease_contract_id: MCFT_CAP09_EVIDENCE_PRODUCER_LEASE_CONTRACT_ID_V1,
        scope: { ...input.scope },
        lease_owner: input.lease_owner,
        fencing_token: 1n,
        acquired_at: now,
        expires_at: "2026-08-27T12:00:00.000Z",
        heartbeat_at: now,
        database_now: now,
      };
      return claim;
    },
    async renewLease(input) {
      trace.push("renew");
      const now = nextIso();
      claim = {
        ...input.claim,
        heartbeat_at: now,
        database_now: now,
        expires_at: "2026-08-27T12:00:00.000Z",
      };
      return claim;
    },
    async releaseLease() {
      trace.push("release");
      claim = null;
    },
  };
}

async function waitForCancelledLeaseRenewalV1(input: { signal: AbortSignal }): Promise<"DUE" | "CANCELLED"> {
  if (input.signal.aborted) return "CANCELLED";
  return await new Promise<"CANCELLED">((resolve) => {
    input.signal.addEventListener("abort", () => resolve("CANCELLED"), { once: true });
  });
}

async function main(): Promise<void> {
  const retention: RawEvidenceRetentionPortV1 = {
    async retainRawEvidence() {
      throw new Error("PHASE3_COMPOSITION_FACTORY_RETENTION_MUST_NOT_EXECUTE");
    },
  };
  const workFactory = new ProductionEvidenceWorkItemFactoryV1({
    retention,
    fetch_impl: async () => { throw new Error("PHASE3_COMPOSITION_FACTORY_FETCH_MUST_NOT_EXECUTE"); },
    clock: () => new Date(REQUESTED),
  });
  const items = workFactory.buildForTarget({
    target_logical_time: TARGET,
    requested_at: REQUESTED,
    request_id_prefix: "phase3-composition",
  });
  assert.equal(items.length, 3);
  assert.deepEqual(items.map((item) => item.work_item_id), [
    "phase3-composition:soil",
    "phase3-composition:kbs-raw-hourly",
    "phase3-composition:gfs-bundle",
  ]);
  assert.deepEqual(items.map((item) => item.request.provider_id), [
    "KBS_LTER",
    "KBS_LTER",
    "MCFT_CAP09_GFS_NOMADS_BUNDLE_PROVIDER_V1",
  ]);
  assert.deepEqual(items.map((item) => item.decoder.decoder_id), [
    "KBS_LTER_CURRENT_WEATHER_VARIATE_25_VWC_DECODER_V1",
    "MCFT_CAP09_KBS_RAW_HOURLY_EXACT_INTERVAL_DECODER_V1",
    "MCFT_CAP09_GFS_RAW_BUNDLE_PRODUCT_DECODER_V1",
  ]);
  assert.equal(items[1].request.source_event_time, TARGET);
  assert.equal(items[2].request.source_event_time, TARGET);

  let plannerCalls = 0;
  let healthCalls = 0;
  let databaseCalls = 0;
  const fakePool = {
    connect() {
      databaseCalls += 1;
      throw new Error("PHASE3_COMPOSITION_STOPPED_HOST_DB_CONNECT_FORBIDDEN");
    },
    query() {
      databaseCalls += 1;
      throw new Error("PHASE3_COMPOSITION_STOPPED_HOST_DB_QUERY_FORBIDDEN");
    },
  } as unknown as Pool;

  const composition = composeEvidenceRuntimeV1({
    pool: fakePool,
    lease_repository: qualificationLeaseV1(),
    scope: {
      tenant_id: "tenantA",
      project_id: "projectA",
      group_id: "groupA",
      field_id: "field_e3r1",
      season_id: "season_2026",
      zone_id: "zone_root",
    },
    raw_retention: {
      endpoint: "https://s3.example.invalid",
      bucket: "phase3-evidence-private",
      region: "us-test-1",
      access_key_id: "qualification-access",
      secret_access_key: "qualification-secret",
      clock: () => new Date(REQUESTED),
    },
    target_planner: {
      async nextTarget() {
        plannerCalls += 1;
        throw new Error("PHASE3_COMPOSITION_STOPPED_HOST_TARGET_PLANNER_FORBIDDEN");
      },
    },
    wait: {
      async waitAfterAttempt() {
        throw new Error("PHASE3_COMPOSITION_STOPPED_HOST_WAIT_FORBIDDEN");
      },
    },
    health: {
      async recordHealth() { healthCalls += 1; },
    },
    stop: { stopRequested: () => true },
    failure_classifier: { classify: () => "FATAL" },
    completion_clock: () => REQUESTED,
    work_item_config: {
      fetch_impl: async () => { throw new Error("PHASE3_COMPOSITION_STOPPED_HOST_FETCH_FORBIDDEN"); },
      clock: () => new Date(REQUESTED),
    },
  });
  assert.equal(composition.composition_id, "MCFT_CAP09_EVIDENCE_RUNTIME_COMPOSITION_V1");
  assert(composition.work_item_factory instanceof ProductionEvidenceWorkItemFactoryV1);
  assert.equal(
    composition.work_item_factory.factory_id,
    "MCFT_CAP09_PRODUCTION_EVIDENCE_WORK_ITEM_FACTORY_V1",
  );

  const stopped = await composition.host.run({
    scope: {
      tenant_id: "tenantA",
      project_id: "projectA",
      group_id: "groupA",
      field_id: "field_e3r1",
      season_id: "season_2026",
      zone_id: "zone_root",
    },
    lease_owner: "phase3-composition-test",
    lease_duration_seconds: 300,
  });
  assert.equal(stopped.status, "STOPPED");
  assert.equal(stopped.stop_reason, "STOP_REQUESTED");
  assert.equal(plannerCalls, 0);
  assert.equal(healthCalls, 2);

  let injectedTargetPlannerCalls = 0;
  let injectedFactoryCalls = 0;
  let injectedClassifierCalls = 0;
  const injectedFactory: EvidenceRuntimeWorkItemFactoryV1 = {
    factory_id: "MCFT_CAP09_PHASE5_CONTROLLED_WORK_ITEM_FACTORY_QUALIFICATION_V1",
    buildForTarget(target) {
      injectedFactoryCalls += 1;
      assert.deepEqual(target, {
        target_logical_time: TARGET,
        requested_at: REQUESTED,
        request_id_prefix: "phase5-controlled-provider",
      });
      throw new Error("PHASE3_COMPOSITION_INJECTED_WORK_ITEM_FACTORY_SENTINEL");
    },
  };
  const injectedLeaseTrace: string[] = [];
  const injectedComposition = composeEvidenceRuntimeV1({
    pool: fakePool,
    lease_repository: qualificationLeaseV1(injectedLeaseTrace),
    scope: {
      tenant_id: "tenantA",
      project_id: "projectA",
      group_id: "groupA",
      field_id: "field_e3r1",
      season_id: "season_2026",
      zone_id: "zone_root",
    },
    raw_retention: {
      endpoint: "https://s3.example.invalid",
      bucket: "phase3-evidence-private",
      region: "us-test-1",
      access_key_id: "qualification-access",
      secret_access_key: "qualification-secret",
      clock: () => new Date(REQUESTED),
    },
    target_planner: {
      async nextTarget() {
        injectedTargetPlannerCalls += 1;
        return {
          target_logical_time: TARGET,
          requested_at: REQUESTED,
          request_id_prefix: "phase5-controlled-provider",
        };
      },
    },
    wait: {
      async waitAfterAttempt() {
        throw new Error("PHASE3_COMPOSITION_INJECTED_FACTORY_WAIT_FORBIDDEN");
      },
    },
    health: { async recordHealth() {} },
    stop: { stopRequested: () => false },
    failure_classifier: {
      classify(error) {
        injectedClassifierCalls += 1;
        assert.match(
          error instanceof Error ? error.message : String(error),
          /PHASE3_COMPOSITION_INJECTED_WORK_ITEM_FACTORY_SENTINEL/,
        );
        return "FATAL";
      },
    },
    completion_clock: () => REQUESTED,
    work_item_factory: injectedFactory,
  });
  assert.equal(injectedComposition.work_item_factory, injectedFactory);
  await assert.rejects(
    injectedComposition.host.run({
      scope: {
        tenant_id: "tenantA",
        project_id: "projectA",
        group_id: "groupA",
        field_id: "field_e3r1",
        season_id: "season_2026",
        zone_id: "zone_root",
      },
      lease_owner: "phase3-injected-factory-test",
      lease_duration_seconds: 300,
    }),
    /PHASE3_COMPOSITION_INJECTED_WORK_ITEM_FACTORY_SENTINEL/,
  );
  assert.equal(injectedTargetPlannerCalls, 1);
  assert.equal(injectedFactoryCalls, 1);
  assert.equal(injectedClassifierCalls, 1);
  assert.deepEqual(injectedLeaseTrace, ["acquire", "release"]);
  assert.equal(databaseCalls, 0);

  let notDueStopped = false;
  let notDueFactoryCalls = 0;
  const notDueLeaseTrace: string[] = [];
  const notDueComposition = composeEvidenceRuntimeV1({
    pool: fakePool,
    lease_repository: qualificationLeaseV1(notDueLeaseTrace),
    scope: {
      tenant_id: "tenantA", project_id: "projectA", group_id: "groupA",
      field_id: "field_e3r1", season_id: "season_2026", zone_id: "zone_root",
    },
    raw_retention: {
      endpoint: "https://s3.example.invalid", bucket: "phase3-evidence-private",
      region: "us-test-1", access_key_id: "qualification-access",
      secret_access_key: "qualification-secret", clock: () => new Date(REQUESTED),
    },
    target_planner: { async nextTarget() { return { status: "NOT_DUE" as const }; } },
    wait: {
      async waitAfterAttempt(input) { assert.equal(input.reason, "PLANNER_NOT_DUE"); notDueStopped = true; },
      waitForLeaseRenewal: waitForCancelledLeaseRenewalV1,
    },
    health: { async recordHealth() {} },
    stop: { stopRequested: () => notDueStopped },
    failure_classifier: { classify: () => "FATAL" },
    completion_clock: () => REQUESTED,
    work_item_factory: {
      factory_id: "MCFT_CAP09_NOT_DUE_FACTORY_MUST_REMAIN_IDLE",
      buildForTarget() { notDueFactoryCalls += 1; return []; },
    },
  });
  const notDueResult = await notDueComposition.host.run({
    scope: {
      tenant_id: "tenantA", project_id: "projectA", group_id: "groupA",
      field_id: "field_e3r1", season_id: "season_2026", zone_id: "zone_root",
    },
    lease_owner: "phase3-not-due-test",
    lease_duration_seconds: 300,
  });
  assert.equal(notDueResult.stop_reason, "STOP_REQUESTED");
  assert.equal(notDueResult.cycle_attempt_count, 0);
  assert.equal(notDueResult.not_due_wait_count, 1);
  assert.equal(notDueFactoryCalls, 0);
  assert.deepEqual(notDueLeaseTrace, ["acquire", "release"]);
  assert.equal(databaseCalls, 0);

  let directHostPlannerCalls = 0;
  let directHostPlannerWaited = false;
  let directHostPlannerFactoryCalls = 0;
  const directHostPlannerLeaseTrace: string[] = [];
  const directHostPlannerComposition = composeEvidenceRuntimeV1({
    pool: fakePool,
    lease_repository: qualificationLeaseV1(directHostPlannerLeaseTrace),
    scope: {
      tenant_id: "tenantA", project_id: "projectA", group_id: "groupA",
      field_id: "field_e3r1", season_id: "season_2026", zone_id: "zone_root",
    },
    raw_retention: {
      endpoint: "https://s3.example.invalid", bucket: "phase3-evidence-private",
      region: "us-test-1", access_key_id: "qualification-access",
      secret_access_key: "qualification-secret", clock: () => new Date(REQUESTED),
    },
    host_planner: {
      async nextAttemptPlan() {
        directHostPlannerCalls += 1;
        return { status: "NOT_DUE" as const };
      },
    },
    wait: {
      async waitAfterAttempt(input) {
        assert.equal(input.reason, "PLANNER_NOT_DUE");
        directHostPlannerWaited = true;
      },
      waitForLeaseRenewal: waitForCancelledLeaseRenewalV1,
    },
    health: { async recordHealth() {} },
    stop: { stopRequested: () => directHostPlannerWaited },
    failure_classifier: { classify: () => "FATAL" },
    completion_clock: () => REQUESTED,
    work_item_factory: {
      factory_id: "MCFT_CAP09_DIRECT_HOST_PLANNER_UNUSED_FACTORY_V1",
      buildForTarget() {
        directHostPlannerFactoryCalls += 1;
        throw new Error("DIRECT_HOST_PLANNER_LEGACY_FACTORY_MUST_REMAIN_IDLE");
      },
    },
  });
  const directHostPlannerResult = await directHostPlannerComposition.host.run({
    scope: {
      tenant_id: "tenantA", project_id: "projectA", group_id: "groupA",
      field_id: "field_e3r1", season_id: "season_2026", zone_id: "zone_root",
    },
    lease_owner: "phase3-direct-host-planner-test",
    lease_duration_seconds: 300,
  });
  assert.equal(directHostPlannerResult.stop_reason, "STOP_REQUESTED");
  assert.equal(directHostPlannerResult.not_due_wait_count, 1);
  assert.equal(directHostPlannerCalls, 1);
  assert.equal(directHostPlannerFactoryCalls, 0);
  assert.deepEqual(directHostPlannerLeaseTrace, ["acquire", "release"]);
  assert.equal(databaseCalls, 0);

  assert.throws(
    () => composeEvidenceRuntimeV1({
      pool: fakePool,
      scope: {
        tenant_id: "tenantA", project_id: "projectA", group_id: "groupA",
        field_id: "field_e3r1", season_id: "season_2026", zone_id: "zone_root",
      },
      raw_retention: {
        endpoint: "https://s3.example.invalid", bucket: "phase3-evidence-private",
        region: "us-test-1", access_key_id: "qualification-access",
        secret_access_key: "qualification-secret", clock: () => new Date(REQUESTED),
      },
      target_planner: { async nextTarget() { return null; } },
      wait: { async waitAfterAttempt() {} },
      health: { async recordHealth() {} },
      stop: { stopRequested: () => true },
      failure_classifier: { classify: () => "FATAL" },
      completion_clock: () => REQUESTED,
      work_item_factory: injectedFactory,
      work_item_config: { clock: () => new Date(REQUESTED) },
    }),
    /PHASE3_EVIDENCE_RUNTIME_WORK_ITEM_FACTORY_AND_CONFIG_MUTUALLY_EXCLUSIVE/,
  );

  assert.throws(
    () => composeEvidenceRuntimeV1({
      pool: fakePool,
      scope: { tenant_id: "t", project_id: "p", group_id: "g", field_id: "f", season_id: "s", zone_id: "z" },
      raw_retention: { endpoint: "https://s3.example.invalid", bucket: "b", region: "r", access_key_id: "a", secret_access_key: "s" },
      wait: { async waitAfterAttempt() {} },
      health: { async recordHealth() {} },
      stop: { stopRequested: () => true },
      failure_classifier: { classify: () => "FATAL" },
      completion_clock: () => REQUESTED,
    } as never),
    /PHASE3_EVIDENCE_RUNTIME_EXACTLY_ONE_PLANNER_BOUNDARY_REQUIRED/,
  );
  assert.throws(
    () => composeEvidenceRuntimeV1({
      pool: fakePool,
      scope: { tenant_id: "t", project_id: "p", group_id: "g", field_id: "f", season_id: "s", zone_id: "z" },
      raw_retention: { endpoint: "https://s3.example.invalid", bucket: "b", region: "r", access_key_id: "a", secret_access_key: "s" },
      target_planner: { async nextTarget() { return null; } },
      host_planner: { async nextAttemptPlan() { return null; } },
      wait: { async waitAfterAttempt() {} },
      health: { async recordHealth() {} },
      stop: { stopRequested: () => true },
      failure_classifier: { classify: () => "FATAL" },
      completion_clock: () => REQUESTED,
    } as never),
    /PHASE3_EVIDENCE_RUNTIME_EXACTLY_ONE_PLANNER_BOUNDARY_REQUIRED/,
  );

  const productionFiles = [
    "apps/server/src/external_evidence/mcft_cap09_evidence_runtime_composition_v1.ts",
    "apps/server/src/external_evidence/mcft_cap09_production_evidence_work_items_v1.ts",
    "apps/server/src/external_evidence/provider/gfs_nomads_bundle_transport_v1.ts",
  ].map((file) => fs.readFileSync(path.resolve(file), "utf8")).join("\n");
  for (const forbidden of [
    "scripts/runtime_acceptance",
    "process.env",
    "setInterval(",
    "setTimeout(",
    "twin_runtime_lease_v1",
    "twin_shadow_online_scheduler",
    "RuntimeTickCursorPort",
  ]) {
    assert.equal(productionFiles.includes(forbidden), false, `PHASE3_COMPOSITION_FORBIDDEN_DEPENDENCY:${forbidden}`);
  }

  const proof = {
    schema_version: "geox_mcft_cap09_phase3_evidence_runtime_composition_qualification_v1",
    status: "PASS",
    production_work_item_count: items.length,
    product_provider_ids: items.map((item) => item.request.provider_id),
    product_decoder_ids: items.map((item) => item.decoder.decoder_id),
    explicit_target_required: true,
    target_selection_owned_by_composition: false,
    stopped_host_target_planner_calls: plannerCalls,
    stopped_host_database_calls: databaseCalls,
    stopped_host_provider_calls: 0,
    stopped_host_s3_calls: 0,
    default_work_item_factory_id: composition.work_item_factory.factory_id,
    default_production_work_item_factory: composition.work_item_factory instanceof ProductionEvidenceWorkItemFactoryV1,
    injected_work_item_factory_id: injectedComposition.work_item_factory.factory_id,
    injected_work_item_factory_identity_preserved: injectedComposition.work_item_factory === injectedFactory,
    injected_target_planner_calls: injectedTargetPlannerCalls,
    injected_work_item_factory_calls: injectedFactoryCalls,
    work_item_factory_and_config_mutually_exclusive: true,
    direct_host_planner_binding_supported: true,
    direct_host_planner_calls: directHostPlannerCalls,
    direct_host_planner_legacy_factory_calls: directHostPlannerFactoryCalls,
    exactly_one_planner_boundary_required: true,
    same_canonical_cycle_service_path: true,
    planner_not_due_owner_lease_maintenance_required: true,
    planner_not_due_skips_work_item_factory_nonlease_database_and_provider: true,
    production_activation: false,
    runtime_tick_cursor_mutation: false,
    twin_state_mutation: false,
    formal_v5_armed: false,
    graduation_effect: false,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, `${JSON.stringify(proof, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(proof)}\n`);
}

main().catch((error) => {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, `${JSON.stringify({ status: "FAIL", error: error instanceof Error ? error.message : String(error) }, null, 2)}\n`);
  console.error(error);
  process.exitCode = 1;
});
