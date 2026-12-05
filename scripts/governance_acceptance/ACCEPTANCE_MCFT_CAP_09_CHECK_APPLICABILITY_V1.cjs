#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");

const {
  AUTHORITY_PATH,
  REGISTRY_PATH,
  prepareApplicabilityContext,
  planApplicability,
  resolveDependencyResolvers,
} = require("./PLAN_MCFT_CAP_09_CHECK_APPLICABILITY_V1.cjs");

function acceptCurrentCropRegistryDependencies() {
  const crypto = require("node:crypto");
  const os = require("node:os");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mcft-crop-dependency-"));
  const prefix = "docs/digital_twin/mcft/cap_09/";
  const registryRef = `${prefix}GEOX-MCFT-CAP-09-EFFECTIVE-CURRENT-CROP-AUTHORITY-REGISTRY-V1.json`;
  const resolverId = "T4R1_CURRENT_CROP_ROLLING_REFRESH";
  const siblingId = "TWIN_V2_ROLLING_STAGE_AUTHORITY_RESOLVER_SEAM_V1";
  const ref = (day) => `${prefix}GEOX-MCFT-CAP-09-T4R1-EFFECTIVE-CURRENT-CROP-AUTHORITY-2026-09-${day}T04Z-V1.json`;
  const write = (rel, value) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), value);
  };
  // These are dependency fixtures, deliberately not runtime-authority proofs.
  const bytes = JSON.stringify({ dependency_fixture: true });
  const digest = `sha256:${crypto.createHash("sha256").update(bytes).digest("hex")}`;
  const row = (day) => ({ authority_ref: ref(day), authority_sha256: digest,
    authority_as_of: `2026-09-${day}T04:00:00.000Z`, authority_valid_until: `2026-09-${day}T10:00:00.000Z`,
    graduation_status: "EFFECTIVE_FOR_RUNTIME_CONSUMPTION_ROLLING_REFRESH" });
  const registry = { schema_version: "geox_mcft_cap09_effective_current_crop_authority_registry_v1",
    registry_id: "MCFT_CAP09_EFFECTIVE_CURRENT_CROP_AUTHORITY_REGISTRY_V1", status: "ACTIVE",
    selection_policy: "LATEST_EFFECTIVE_AUTHORITY_AS_OF_NOT_AFTER_LOGICAL_TIME_WITHIN_VALIDITY_WINDOW",
    candidate_artifacts_admissible: false, entries: [row("09"), row("10")] };
  const authority = { dependency_resolvers: Object.fromEntries([resolverId, siblingId].map((id) => [id,
    { kind: "EXACT_PATH_SET", paths: ["retained-exact.txt"], current_crop_registry_ref: registryRef }])) };
  const resolve = (r = registry, a = authority) => {
    write(registryRef, JSON.stringify(r));
    return resolveDependencyResolvers(root, a);
  };
  const negative = (mutate, expectedCode) => {
    const candidate = structuredClone(registry);
    mutate(candidate);
    const result = resolve(candidate);
    assert.equal(result.errors.length, 2, expectedCode);
    assert(result.errors.every((error) => error.code === "RESOLVER_EXCEPTION" && error.detail.includes(expectedCode)), JSON.stringify(result.errors));
    assert.deepEqual(Object.keys(result.resolved), [], "INVALID_REGISTRY_MUST_NOT_CONTRIBUTE_OWNED_PATHS");
  };
  try {
    write("retained-exact.txt", "retained\n");
    for (const day of ["09", "10", "11"]) write(ref(day), bytes);
    const before = resolve({ ...registry, entries: registry.entries.slice(0, 1) });
    assert.equal(before.errors.length, 0);
    assert(!before.resolved[resolverId].paths.includes(ref("10")), "UNREGISTERED_EXISTING_FILE_MUST_REMAIN_UNOWNED");
    const after = resolve();
    assert.deepEqual(after.errors, []);
    for (const id of [resolverId, siblingId]) {
      assert.deepEqual(after.resolved[id].paths, ["retained-exact.txt", registryRef, ref("09"), ref("10")].sort());
      assert(!after.resolved[id].paths.includes(ref("11")), "NO_FILENAME_GLOB_ADMISSION");
    }
    negative((r) => { r.entries[1].authority_sha256 = `sha256:${"0".repeat(64)}`; }, "CURRENT_CROP_DEPENDENCY_DIGEST_MISMATCH");
    negative((r) => { r.entries[1].authority_ref = "../outside.json"; }, "CURRENT_CROP_DEPENDENCY_REF_INVALID");
    negative((r) => { r.entries[1].authority_ref = ref("10").replace("-V1.json", "-CANDIDATE-V1.json"); }, "CURRENT_CROP_DEPENDENCY_REF_INVALID");
    negative((r) => { r.entries.push({ ...r.entries[0] }); }, "CURRENT_CROP_DEPENDENCY_DUPLICATE_ENTRY");
    negative((r) => { r.entries[1].authority_as_of = r.entries[0].authority_as_of; }, "CURRENT_CROP_DEPENDENCY_DUPLICATE_ENTRY");
    negative((r) => { r.candidate_artifacts_admissible = true; }, "CURRENT_CROP_DEPENDENCY_REGISTRY_CONTRACT_INVALID");
    negative((r) => { r.registry_id = "OTHER_REGISTRY"; }, "CURRENT_CROP_DEPENDENCY_REGISTRY_CONTRACT_INVALID");
    negative((r) => { r.entries[1].authority_valid_until = "invalid"; }, "CURRENT_CROP_DEPENDENCY_ENTRY_INVALID");
    negative((r) => { r.entries[1].graduation_status = "CANDIDATE"; }, "CURRENT_CROP_DEPENDENCY_ENTRY_INVALID");
    const wrongBinding = structuredClone(authority);
    wrongBinding.dependency_resolvers[resolverId].current_crop_registry_ref = "other-registry.json";
    assert(resolve(registry, wrongBinding).errors[0].detail.includes("CURRENT_CROP_DEPENDENCY_REGISTRY_BINDING_INVALID"));
    fs.rmSync(path.join(root, ref("10")));
    negative(() => {}, "CURRENT_CROP_DEPENDENCY_SOURCE_MISSING");
    return { status: "PASS", scope: "CURRENT_CROP_REGISTRY_DEPENDENCY_OWNERSHIP_ONLY", positive_cases: 2, negative_cases: 11, production_effect: false };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

const currentCropDependencyResult = acceptCurrentCropRegistryDependencies();
if (process.argv.includes("--current-crop-registry-only")) {
  process.stdout.write(`${JSON.stringify(currentCropDependencyResult)}\n`);
  process.exit(0);
}

const ROOT = path.resolve(__dirname, "../..");
const OUT = path.join(ROOT, "acceptance-output/MCFT_CAP_09_CHECK_APPLICABILITY_V1_RESULT.json");
const CURRENT_HEAD_SHA = cp.execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
const PREPARED_CONTEXTS = new WeakMap();

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function byId(plan, id) {
  const row = plan.decisions.find((item) => item.check_id === id);
  assert.ok(row, `CHECK_DECISION_REQUIRED:${id}`);
  return row;
}

function preparedContext(authority, registry) {
  let byRegistry = PREPARED_CONTEXTS.get(authority);
  if (!byRegistry) {
    byRegistry = new WeakMap();
    PREPARED_CONTEXTS.set(authority, byRegistry);
  }
  let prepared = byRegistry.get(registry);
  if (!prepared) {
    prepared = prepareApplicabilityContext({
      root: ROOT,
      authority,
      registry,
      generation: null,
      headSha: CURRENT_HEAD_SHA,
    });
    byRegistry.set(registry, prepared);
  }
  return prepared;
}

function plan(authority, registry, changedPaths, stage = "SUCCESSOR_SUBJECT_PRE_MERGE") {
  return planApplicability({
    root: ROOT,
    authority,
    registry,
    changedPaths,
    stage,
    baseSha: authority.frozen_successor_subject_sha,
    headSha: CURRENT_HEAD_SHA,
    preparedContext: preparedContext(authority, registry),
  });
}

function hasAuthorityError(result, code) {
  return (result.authority_errors || []).some((row) => row.code === code);
}

function assertCheckContract(authority) {
  const resolverIds = new Set(Object.keys(authority.dependency_resolvers || {}));
  const allowedStages = new Set(authority.allowed_stages || []);
  for (const check of authority.checks || []) {
    const id = check.check_id || "<missing>";
    for (const field of ["owner", "historical_evidence_policy", "execution_workflow_status", "fail_policy", "carry_forward_policy"]) {
      assert.equal(typeof check[field], "string", `CHECK_CONTRACT_STRING_REQUIRED:${id}:${field}`);
      assert.ok(check[field].length > 0, `CHECK_CONTRACT_STRING_EMPTY:${id}:${field}`);
    }
    assert(Array.isArray(check.generation_scope) && check.generation_scope.length > 0, `CHECK_GENERATION_SCOPE_REQUIRED:${id}`);
    assert(check.generation_scope.every((value) => typeof value === "string" && value.length > 0), `CHECK_GENERATION_SCOPE_INVALID:${id}`);
    assert(Array.isArray(check.authority_refs) && check.authority_refs.length > 0, `CHECK_AUTHORITY_REFS_REQUIRED:${id}`);
    for (const ref of check.authority_refs) {
      assert.equal(typeof ref, "string", `CHECK_AUTHORITY_REF_INVALID:${id}`);
      assert(fs.existsSync(path.join(ROOT, ref)), `CHECK_AUTHORITY_REF_UNRESOLVABLE:${id}:${ref}`);
    }
    assert(Array.isArray(check.resolver_ids) && check.resolver_ids.length > 0, `CHECK_RESOLVER_IDS_REQUIRED:${id}`);
    for (const resolverId of check.resolver_ids) assert(resolverIds.has(resolverId), `CHECK_RESOLVER_REF_UNRESOLVABLE:${id}:${resolverId}`);
    assert(Array.isArray(check.requalification_triggers) && check.requalification_triggers.length > 0, `CHECK_REQUALIFICATION_TRIGGERS_REQUIRED:${id}`);
    for (const resolverId of check.requalification_triggers) assert(resolverIds.has(resolverId), `CHECK_REQUALIFICATION_TRIGGER_UNRESOLVABLE:${id}:${resolverId}`);
    assert(Array.isArray(check.applicable_stages) && check.applicable_stages.length > 0, `CHECK_APPLICABLE_STAGES_REQUIRED:${id}`);
    for (const stage of check.applicable_stages) assert(allowedStages.has(stage), `CHECK_STAGE_UNDECLARED:${id}:${stage}`);

    if (check.execution_workflow_status === "NOT_IMPLEMENTED_AT_FROZEN_SUBJECT") {
      assert.equal(check.execution_workflow, null, `UNIMPLEMENTED_WORKFLOW_MUST_NOT_INVENT_PATH:${id}`);
    } else {
      assert.equal(typeof check.execution_workflow, "string", `IMPLEMENTED_WORKFLOW_PATH_REQUIRED:${id}`);
      assert(fs.existsSync(path.join(ROOT, check.execution_workflow)), `IMPLEMENTED_WORKFLOW_PATH_UNRESOLVABLE:${id}:${check.execution_workflow}`);
    }
  }
}

function acceptT0SuccessorDependencyPreservation() {
  const {
    t0SuccessorDependencyDelta,
    validateAm19T0GraduationCarryForwardV1,
    validatePhase5T0GraduationCarryForwardV1,
  } = require("./PREFLIGHT_MCFT_CAP_09_ALL_BLOCKERS_V1.cjs");
  const authority = readJson(AUTHORITY_PATH);
  const registry = readJson(REGISTRY_PATH);
  const head = cp.execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  const closure = "18fa562804124f69f5a64f0fa549bdf69c656ea3";
  if (cp.spawnSync("git", ["merge-base", "--is-ancestor", closure, head], { cwd: ROOT }).status !== 0) {
    return { status: "NOT_APPLICABLE", reason: "PRE_T0_CLOSURE_SUBJECT" };
  }
  const am19 = {
    check_id: "LEGACY_AM19_PERSISTENT_24T", status: "REQUIRED",
    reason_code: "APPLICABLE_WITHOUT_CARRY_FORWARD_EVIDENCE",
    dependency_digest: "sha256:2ec59117bc25b8848fed8acaeccfe0f20a20fcc0db87ecb7258722bc320263f0",
  };
  const phase5 = {
    check_id: "PHASE5_PRODUCTION_EQUIVALENT_CONTAINERS", status: "REQUIRED",
    reason_code: "APPLICABLE_WITHOUT_CARRY_FORWARD_EVIDENCE",
    dependency_digest: "sha256:058d42929efedbbc7f55bf6ca4c2380260731e1c652f27226e86e3f832518965",
  };
  const a = validateAm19T0GraduationCarryForwardV1(am19, head, head, authority, registry, true);
  const b = validatePhase5T0GraduationCarryForwardV1(phase5, head, head, authority, true);
  const isolationSubject = "1b71a973064aca0ee2cf5db62a494d23d26c33d5";
  const isolated = cp.spawnSync("git", ["merge-base", "--is-ancestor", isolationSubject, head], { cwd: ROOT }).status === 0;
  if (isolated) {
    const preservedAtIsolation = [
      "apps/server/src/external_evidence/provider/gfs_raw_bundle_evidence_decoder_v1.ts",
      "apps/server/src/external_evidence/provider/run_scientific_python_v1.ts",
    ];
    const changedAfterIsolation = [
      "apps/server/src/domain/soil_water/hourly_water_balance_v1.ts",
      "apps/server/src/domain/twin_runtime/pure_72h_forecast_math_v1.ts",
      "apps/server/src/persistence/twin_runtime/postgres_external_formal_evidence_ingress_v1.ts",
    ];
    const introducedAfterIsolation = [
      "apps/server/src/domain/soil_water/customer_scalar_assimilation_v1.ts",
      "apps/server/src/domain/twin_runtime/cook_awdb_test_station_binding_v1.ts",
      "apps/server/src/domain/twin_runtime/customer_scalar_runtime_config_v1.ts",
    ];
    // This is a fail-closed inventory of every path that prevents historical T0 carry-forward.
    // None of these paths is promoted or whitelisted by this assertion.
    const expectedForbiddenPaths = [
      ...preservedAtIsolation,
      ...changedAfterIsolation,
      ...introducedAfterIsolation,
    ].sort();
    assert.equal(a.status, "FAIL");
    assert.deepEqual(Object.keys(a.checks).filter(key => !a.checks[key]), ["post_t0_complete_check_surface_preserved"]);
    assert.deepEqual(a.post_t0_delta.forbidden_paths, expectedForbiddenPaths);
    for (const rel of preservedAtIsolation) {
      const row = a.post_t0_delta.file_checks.find(entry => entry.path === rel);
      const reviewed = cp.execFileSync("git", ["rev-parse", isolationSubject + ":" + rel], { cwd: ROOT, encoding: "utf8" }).trim();
      assert.equal(row.current_blob_sha, reviewed);
      assert.equal(row.worktree_matches_head, true);
    }
    for (const rel of changedAfterIsolation) {
      const row = a.post_t0_delta.file_checks.find(entry => entry.path === rel);
      const reviewed = cp.execFileSync("git", ["rev-parse", isolationSubject + ":" + rel], { cwd: ROOT, encoding: "utf8" }).trim();
      assert.notEqual(row.current_blob_sha, reviewed);
      assert.equal(row.worktree_matches_head, true);
    }
    for (const rel of introducedAfterIsolation) {
      const row = a.post_t0_delta.file_checks.find(entry => entry.path === rel);
      const reviewed = cp.spawnSync("git", ["rev-parse", isolationSubject + ":" + rel], { cwd: ROOT, encoding: "utf8" });
      assert.notEqual(reviewed.status, 0);
      assert.match(row.current_blob_sha, /^[a-f0-9]{40}$/);
      assert.equal(row.worktree_matches_head, true);
    }
  } else {
    assert.equal(a.status, "PASS", JSON.stringify(a.checks));
    assert(a.post_t0_delta.file_checks.every((row) => row.match));
  }
  assert.equal(b.status, "PASS", JSON.stringify(b.checks));
  assert.equal(a.post_t0_delta.path_count, isolated ? 100 : 99);
  assert.equal(b.post_t0_delta.path_count, 56);
  assert(b.post_t0_delta.file_checks.every((row) => row.match));

  const wrongDigest = validateAm19T0GraduationCarryForwardV1(
    { ...am19, dependency_digest: "sha256:" + "0".repeat(64) }, head, head, authority, registry, true);
  assert.equal(wrongDigest.status, "FAIL");
  assert.equal(wrongDigest.checks.dependency_digest_match, false);
  const changedAuthority = structuredClone(authority);
  changedAuthority.checks.find((row) => row.check_id === phase5.check_id).authority_ref = "changed-contract";
  const wrongContract = validatePhase5T0GraduationCarryForwardV1(phase5, head, head, changedAuthority, true);
  assert.equal(wrongContract.status, "FAIL");
  assert.equal(wrongContract.checks.current_check_matches_t0, false);

  const missingAuthority = structuredClone(authority);
  missingAuthority.dependency_resolvers[am19.check_id].additional_exact_paths.push("missing-t0-dependency.txt");
  const missing = t0SuccessorDependencyDelta(head, head, missingAuthority, am19.check_id);
  assert(missing.forbidden_paths.includes("missing-t0-dependency.txt"));
  const unsupportedAuthority = structuredClone(authority);
  unsupportedAuthority.dependency_resolvers[phase5.check_id].kind = "UNKNOWN";
  assert(t0SuccessorDependencyDelta(head, head, unsupportedAuthority, phase5.check_id)
    .forbidden_paths.includes("UNSUPPORTED_T0_DEPENDENCY_RESOLVER"));
  const oldBase = t0SuccessorDependencyDelta(head, "8f63c498bd48978e2dd525ad57b6b8fdb7ada560", authority, am19.check_id);
  assert.equal(oldBase.base_descends_from_t0, false);
  const nonexistentHead = t0SuccessorDependencyDelta("0".repeat(40), head, authority, phase5.check_id);
  assert.equal(nonexistentHead.exact_checkout, false);
  assert.equal(nonexistentHead.base_precedes_head, false);
  assert(nonexistentHead.forbidden_paths.length > 0);
  return { status: "PASS", am19_complete_dependency_files: a.post_t0_delta.path_count, am19_historical_preservation: a.status, phase5_complete_dependency_files: 56,
    wrong_digest_rejected: true, changed_contract_rejected: true, missing_dependency_rejected: true,
    unsupported_resolver_rejected: true, pre_closure_base_rejected: true, wrong_checkout_rejected: true,
    historical_qualification_rerun: false, other_check_qualification_preserved: false };
}

function main() {
  const t0SuccessorDependencyPreservation = acceptT0SuccessorDependencyPreservation();
  const authority = readJson(AUTHORITY_PATH);
  const registry = readJson(REGISTRY_PATH);
  assert.equal(authority.authority_id, "MCFT_CAP09_CHECK_APPLICABILITY_V1");
  assert.equal(registry.frozen_subject_sha, authority.frozen_successor_subject_sha);

  // CP-1: every registered check must expose a complete central machine-readable contract.
  assertCheckContract(authority);

  // Authority itself must resolve every exact path / import root / external graph now.
  const primaryPreparedContext = preparedContext(authority, registry);
  assert.strictEqual(primaryPreparedContext, preparedContext(authority, registry));
  assert.throws(
    () => planApplicability({
      root: ROOT,
      authority,
      registry,
      changedPaths: [],
      stage: "SUCCESSOR_SUBJECT_PRE_MERGE",
      generation: null,
      baseSha: authority.frozen_successor_subject_sha,
      headSha: "0".repeat(40),
      preparedContext: primaryPreparedContext,
    }),
    /CONTROL_PLANE_PREPARED_CONTEXT_SUBJECT_MISMATCH/,
  );
  const resolved = primaryPreparedContext.resolverResult;
  assert.deepEqual(resolved.errors, [], `CONTROL_PLANE_RESOLVER_ERRORS:${JSON.stringify(resolved.errors)}`);
  for (const [id, row] of Object.entries(resolved.resolved)) {
    assert.equal(row.missing.length, 0, `CONTROL_PLANE_RESOLVER_MISSING:${id}:${JSON.stringify(row.missing)}`);
    assert(row.paths.length > 0, `CONTROL_PLANE_RESOLVER_EMPTY:${id}`);
  }
  const failedV4Policy = primaryPreparedContext.failedV4Policy;
  assert.deepEqual(failedV4Policy.errors, [], `FAILED_V4_AUTHORITY_POLICY_ERRORS:${JSON.stringify(failedV4Policy.errors)}`);
  assert(failedV4Policy.subjects.has("26c1383f7f45abb76c99e28ec3d06714e85d1b2c"), "FAILED_V4_SUBJECT_MUST_BE_FORBIDDEN");

  // CP-4: control-plane-only maintenance cannot carry historical evidence whose resolved
  // dependency digest has already changed on the current successor. Shared collector refactoring
  // therefore keeps EA5C1 fail-closed as REQUALIFY even when this synthetic changed-path set
  // contains only the control-plane authority itself.
  const controlOnly = plan(authority, registry, [AUTHORITY_PATH]);
  assert.equal(controlOnly.status, "PASS");
  assert.equal(controlOnly.unknown_changed_paths.length, 0);
  assert.equal(controlOnly.authority_errors.length, 0);
  assert.equal(byId(controlOnly, "CONTROL_PLANE_INTEGRITY").status, "REQUALIFY");
  for (const id of [
    "V13_AUTONOMOUS_FORCING_FOUNDATION",
    "V13_HOLISTIC_SCHEMA",
    "V13_NEXT_TICK_VIABILITY",
  ]) {
    const row = byId(controlOnly, id);
    assert.equal(row.status, "REQUALIFY", `EXPANDED_V13_RESOLVER_MUST_REQUALIFY:${id}`);
    assert(
      ["DEPENDENCY_SET_EXPANDED_SINCE_FROZEN_SUBJECT", "GOVERNED_DEPENDENCY_CHANGED"].includes(row.reason_code),
      `EXPANDED_V13_RESOLVER_REASON_REQUIRED:${id}`,
    );
    assert.equal(row.dependency_digest_match, false, `EXPANDED_V13_RESOLVER_DIGEST_MUST_DIFFER:${id}`);
  }
  const controlOnlyEa5c1 = byId(controlOnly, "EA5C1_DURABLE_RAW_RESTRICTED_INGRESS");
  assert.equal(controlOnlyEa5c1.status, "REQUALIFY", "SHARED_COLLECTOR_DIGEST_DRIFT_MUST_REQUALIFY_EA5C1");
  assert.equal(controlOnlyEa5c1.dependency_digest_match, false, "EA5C1_SHARED_COLLECTOR_DIGEST_MUST_DIFFER");
  assert(
    ["DEPENDENCY_DIGEST_CHANGED", "DEPENDENCY_SET_EXPANDED_SINCE_FROZEN_SUBJECT"].includes(controlOnlyEa5c1.reason_code),
    "EA5C1_SHARED_COLLECTOR_REQUALIFICATION_REASON_REQUIRED",
  );
  for (const id of [
    "EA5E2_RUNTIME_DEPENDENCY_GRAPH",
    "LEGACY_AM19_PERSISTENT_24T",
    "PHASE1_TYPED_RUNTIME_COMPOSITION",
    "PHASE2_EVIDENCE_PROVIDER_MODULES",
    "PHASE3_EVIDENCE_RUNTIME_FOUNDATION",
    "PHASE4_TWIN_RUNTIME_FOUNDATION",
    "PHASE5_PRODUCTION_EQUIVALENT_CONTAINERS",
  ]) assert.equal(byId(controlOnly, id).status, "REQUIRED", `EXPANDED_DEPENDENCY_SET_REQUIRES_FRESH_PROOF:${id}`);
  for (const id of ["V13_PRODUCER_DRIVEN_QUALIFICATION", "END_TO_END_EVIDENCE_SUPPLY_DEADLINE", "EXACT_ONE_PRODUCTION_OWNER", "FORMAL_V5_ACTIVATION"]) {
    assert.equal(byId(controlOnly, id).status, "NOT_APPLICABLE", `PREMERGE_FUTURE_CHECK_MUST_BE_NA:${id}`);
  }

  // CP-4: unknown changed path must fail closed. No regex fallback is allowed.
  const unknown = plan(authority, registry, ["docs/__mcft_cap09_unowned_path_should_fail__.md"]);
  assert.equal(unknown.status, "FAIL");
  assert.deepEqual(unknown.unknown_changed_paths, ["docs/__mcft_cap09_unowned_path_should_fail__.md"]);

  const ea5c1Check = authority.checks.find((row) => row.check_id === "EA5C1_DURABLE_RAW_RESTRICTED_INGRESS");
  assert.ok(ea5c1Check, "EA5C1_CHECK_REQUIRED");
  assert.equal(ea5c1Check.execution_workflow_status, "IMPLEMENTED_AT_SUCCESSOR_HEAD");
  assert.equal(ea5c1Check.execution_workflow, ".github/workflows/mcft-cap-09-ea5c1-durable-raw-restricted-ingress.yml");

  const successorEa5c1AcceptancePath = "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_EA5C1_SUCCESSOR_REPLAY_COMPLETE_INGRESS_V1.ts";
  const successorEa5c1AcceptancePlan = plan(authority, registry, [successorEa5c1AcceptancePath]);
  assert.equal(successorEa5c1AcceptancePlan.status, "PASS");
  assert.equal(successorEa5c1AcceptancePlan.unknown_changed_paths.length, 0);
  assert.equal(byId(successorEa5c1AcceptancePlan, "EA5C1_DURABLE_RAW_RESTRICTED_INGRESS").status, "REQUALIFY");
  assert(
    byId(successorEa5c1AcceptancePlan, "EA5C1_DURABLE_RAW_RESTRICTED_INGRESS")
      .changed_dependencies.includes(successorEa5c1AcceptancePath),
  );

  // CP-4: shared collector maintenance has a legal successor requalification route.
  const collectorPath = "apps/server/src/external_evidence/mcft_cap09_external_collector_canonicalizer_v1.ts";
  const collectorChange = plan(authority, registry, [collectorPath]);
  assert.equal(collectorChange.status, "PASS");
  assert.equal(collectorChange.unknown_changed_paths.length, 0);
  assert.equal(byId(collectorChange, "EA5C1_DURABLE_RAW_RESTRICTED_INGRESS").status, "REQUALIFY");
  assert(byId(collectorChange, "EA5C1_DURABLE_RAW_RESTRICTED_INGRESS").changed_dependencies.includes(collectorPath));

  // CP-4: the EA3 collector proof route is part of the EA5C1 successor
  // qualification surface, not an ungoverned side gate.
  for (const ea3ProofPath of [
    ".github/workflows/mcft-cap-09-ea3-external-collector-canonicalizer.yml",
    "scripts/governance_acceptance/ACCEPTANCE_MCFT_CAP_09_EA3_EXTERNAL_COLLECTOR_CANONICALIZER.cjs",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_EA3_EXTERNAL_COLLECTOR_CANONICALIZER.ts",
  ]) {
    const ea3ProofPlan = plan(authority, registry, [ea3ProofPath]);
    assert.equal(ea3ProofPlan.status, "PASS");
    assert.equal(ea3ProofPlan.unknown_changed_paths.length, 0);
    assert.equal(byId(ea3ProofPlan, "EA5C1_DURABLE_RAW_RESTRICTED_INGRESS").status, "REQUALIFY");
    assert(
      byId(ea3ProofPlan, "EA5C1_DURABLE_RAW_RESTRICTED_INGRESS")
        .changed_dependencies.includes(ea3ProofPath),
    );
  }

  // CP-4: known changed dependency. Shared ingress changes must requalify EA5C1.
  const ingressPath = "apps/server/src/persistence/twin_runtime/postgres_external_formal_evidence_ingress_v1.ts";
  const ingress = plan(authority, registry, [ingressPath]);
  assert.equal(ingress.status, "PASS");
  assert.equal(byId(ingress, "EA5C1_DURABLE_RAW_RESTRICTED_INGRESS").status, "REQUALIFY");
  assert(byId(ingress, "EA5C1_DURABLE_RAW_RESTRICTED_INGRESS").changed_dependencies.includes(ingressPath));

  // CP-4: historical source changes must explicitly requalify historical evidence.
  const legacyPath = "scripts/runtime_acceptance/RUN_MCFT_CAP_09_AMENDMENT_19_PERSISTENT_24T_QUALIFICATION_V1.ts";
  const legacy = plan(authority, registry, [legacyPath]);
  assert.equal(legacy.status, "PASS");
  assert.equal(byId(legacy, "LEGACY_AM19_PERSISTENT_24T").status, "REQUALIFY");
  assert(byId(legacy, "LEGACY_AM19_PERSISTENT_24T").changed_dependencies.includes(legacyPath));

  // CP-4: forward ACL carry-forward remediation crosses Phase3, V13,
  // production-equivalent containers, and production-owner provisioning.
  const evidenceAclCarryforwardPath = "apps/server/db/migrations/2026_09_01_mcft_cap_09_v13_evidence_runtime_phase3_acl_carryforward.sql";
  const evidenceAclCarryforward = plan(authority, registry, [evidenceAclCarryforwardPath]);
  assert.equal(evidenceAclCarryforward.status, "PASS");
  assert.equal(evidenceAclCarryforward.unknown_changed_paths.length, 0);
  for (const id of [
    "PHASE3_EVIDENCE_RUNTIME_FOUNDATION",
    "V13_AUTONOMOUS_FORCING_FOUNDATION",
    "PHASE5_PRODUCTION_EQUIVALENT_CONTAINERS",
  ]) {
    const row = byId(evidenceAclCarryforward, id);
    assert.equal(row.status, "REQUALIFY", "EVIDENCE_ACL_CARRYFORWARD_MUST_REQUALIFY:" + id);
    assert(row.changed_dependencies.includes(evidenceAclCarryforwardPath), "EVIDENCE_ACL_CARRYFORWARD_DEPENDENCY_REQUIRED:" + id);
  }
  assert.equal(byId(evidenceAclCarryforward, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
  const evidenceAclCarryforwardPostMerge = plan(
    authority,
    registry,
    [evidenceAclCarryforwardPath],
    "POST_MERGE_V13_QUALIFICATION",
  );
  assert.equal(evidenceAclCarryforwardPostMerge.status, "PASS");
  const ownerCarryforward = byId(evidenceAclCarryforwardPostMerge, "EXACT_ONE_PRODUCTION_OWNER");
  assert.equal(ownerCarryforward.status, "REQUALIFY", "EVIDENCE_ACL_CARRYFORWARD_OWNER_CLOSURE_MUST_REQUALIFY");
  assert(ownerCarryforward.changed_dependencies.includes(evidenceAclCarryforwardPath), "EVIDENCE_ACL_CARRYFORWARD_OWNER_DEPENDENCY_REQUIRED");

  // CP-4: planner-readiness focused proofs are centrally owned and may not become unknown paths.
  const kbsMultiIntervalPlannerProofPath = "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_KBS_RAW_HOURLY_MULTI_INTERVAL_PRODUCT_PATH_V1.ts";
  const kbsMultiIntervalPlannerProof = plan(authority, registry, [kbsMultiIntervalPlannerProofPath]);
  assert.equal(kbsMultiIntervalPlannerProof.status, "PASS");
  assert.equal(kbsMultiIntervalPlannerProof.unknown_changed_paths.length, 0);
  assert.equal(byId(kbsMultiIntervalPlannerProof, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");

  // CP-4: source-specific progress is production Evidence Runtime code and must be Phase3-owned.
  const sourceProgressRuntime = plan(authority, registry, ["apps/server/src/external_evidence/mcft_cap09_evidence_source_progress_v1.ts"]);
  assert.equal(sourceProgressRuntime.status, "PASS");
  assert.equal(sourceProgressRuntime.unknown_changed_paths.length, 0);
  assert.equal(byId(sourceProgressRuntime, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
  assert(byId(sourceProgressRuntime, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").changed_dependencies.includes("apps/server/src/external_evidence/mcft_cap09_evidence_source_progress_v1.ts"));

  const sourceProgressProof = plan(authority, registry, ["scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_EVIDENCE_SOURCE_PROGRESS_V1.ts"]);
  assert.equal(sourceProgressProof.status, "PASS");
  assert.equal(sourceProgressProof.unknown_changed_paths.length, 0);
  assert.equal(byId(sourceProgressProof, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");

  // CP-4: acquisition-horizon runtime contract is Phase3-owned; policy/proof are planner-owner closure paths.
  const horizonRuntime = plan(authority, registry, ["apps/server/src/external_evidence/mcft_cap09_production_evidence_acquisition_horizon_v1.ts"]);
  assert.equal(horizonRuntime.status, "PASS");
  assert.equal(horizonRuntime.unknown_changed_paths.length, 0);
  assert.equal(byId(horizonRuntime, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
  assert(byId(horizonRuntime, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").changed_dependencies.includes("apps/server/src/external_evidence/mcft_cap09_production_evidence_acquisition_horizon_v1.ts"));

  for (const horizonPlannerPath of [
    "docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-PRODUCTION-EVIDENCE-ACQUISITION-HORIZON-AUTHORITY-V1.json",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_EVIDENCE_ACQUISITION_HORIZON_V1.ts",
    "apps/server/src/external_evidence/mcft_cap09_production_evidence_source_planner_v1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_EVIDENCE_SOURCE_PLANNER_V1.ts",
    "apps/server/src/external_evidence/provider/kbs_raw_hourly_publication_snapshot_v1.ts",
    "apps/server/src/external_evidence/kbs_raw_hourly_publication_baseline_store_v1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_KBS_PUBLICATION_BASELINE_V1.ts",
    "apps/server/db/migrations/2026_09_01_mcft_cap_09_kbs_publication_baseline_pointer.sql",
    "apps/server/src/external_evidence/mcft_cap09_kbs_publication_baseline_pointer_v1.ts",
    "apps/server/src/persistence/external_evidence/postgres_kbs_publication_baseline_pointer_v1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_KBS_PUBLICATION_BASELINE_POINTER_V1.ts",
    "apps/server/src/external_evidence/provider/kbs_raw_hourly_publication_comparison_v1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_KBS_PUBLICATION_SNAPSHOT_COMPARISON_V1.ts",
    "docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-PRODUCTION-KBS-BASELINE-POINTER-SCHEMA-REMEDIATION-AUTHORITY-V1.json",
    "scripts/runtime_acceptance/MCFT_CAP_09_PRODUCTION_KBS_BASELINE_POINTER_SCHEMA_REMEDIATION_ARM_V1.json",
    "scripts/governance_acceptance/PREFLIGHT_MCFT_CAP_09_PRODUCTION_KBS_BASELINE_POINTER_SCHEMA_REMEDIATION_V1.cjs",
    "scripts/runtime_acceptance/RUN_MCFT_CAP_09_PRODUCTION_KBS_BASELINE_POINTER_SCHEMA_REMEDIATION_V1.cjs",
    ".github/workflows/mcft-cap-09-production-kbs-baseline-pointer-schema-remediation.yml",
  ]) {
    const horizonPlanner = plan(authority, registry, [horizonPlannerPath]);
    assert.equal(horizonPlanner.status, "PASS");
    assert.equal(horizonPlanner.unknown_changed_paths.length, 0);
    assert.equal(byId(horizonPlanner, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
  }

  // CP-4: pure production Evidence planner core is Phase3-owned; focused proof is owner-closure-owned.
  const purePlannerRuntime = plan(authority, registry, ["apps/server/src/external_evidence/mcft_cap09_production_evidence_source_planner_v1.ts"]);
  assert.equal(purePlannerRuntime.status, "PASS");
  assert.equal(purePlannerRuntime.unknown_changed_paths.length, 0);
  assert.equal(byId(purePlannerRuntime, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
  assert(byId(purePlannerRuntime, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").changed_dependencies.includes("apps/server/src/external_evidence/mcft_cap09_production_evidence_source_planner_v1.ts"));

  const purePlannerProof = plan(authority, registry, ["scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_EVIDENCE_SOURCE_PLANNER_V1.ts"]);
  assert.equal(purePlannerProof.status, "PASS");
  assert.equal(purePlannerProof.unknown_changed_paths.length, 0);
  assert.equal(byId(purePlannerProof, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");

  // CP-4: KBS publication snapshot inspection and private baseline manifest are Phase3-owned.
  for (const kbsPublicationRuntimePath of ["apps/server/src/external_evidence/provider/kbs_raw_hourly_publication_snapshot_v1.ts", "apps/server/src/external_evidence/kbs_raw_hourly_publication_baseline_store_v1.ts"]) {
    const result = plan(authority, registry, [kbsPublicationRuntimePath]);
    assert.equal(result.status, "PASS");
    assert.equal(result.unknown_changed_paths.length, 0);
    assert.equal(byId(result, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
    assert(byId(result, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").changed_dependencies.includes(kbsPublicationRuntimePath));
  }
  const kbsPublicationProof = plan(authority, registry, ["scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_KBS_PUBLICATION_BASELINE_V1.ts"]);
  assert.equal(kbsPublicationProof.status, "PASS");
  assert.equal(kbsPublicationProof.unknown_changed_paths.length, 0);
  assert.equal(byId(kbsPublicationProof, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");

  // CP-4: KBS publication baseline pointer schema/contract/repository are Phase3-owned.
  for (const kbsBaselinePointerRuntimePath of [
    "apps/server/db/migrations/2026_09_01_mcft_cap_09_kbs_publication_baseline_pointer.sql",
    "apps/server/src/external_evidence/mcft_cap09_kbs_publication_baseline_pointer_v1.ts",
    "apps/server/src/persistence/external_evidence/postgres_kbs_publication_baseline_pointer_v1.ts",
  ]) {
    const result = plan(authority, registry, [kbsBaselinePointerRuntimePath]);
    assert.equal(result.status, "PASS");
    assert.equal(result.unknown_changed_paths.length, 0);
    assert.equal(byId(result, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
    assert(byId(result, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").changed_dependencies.includes(kbsBaselinePointerRuntimePath));
  }
  const kbsBaselinePointerProof = plan(authority, registry, ["scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_KBS_PUBLICATION_BASELINE_POINTER_V1.ts"]);
  assert.equal(kbsBaselinePointerProof.status, "PASS");
  assert.equal(kbsBaselinePointerProof.unknown_changed_paths.length, 0);
  assert.equal(byId(kbsBaselinePointerProof, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");

  // CP-4: production KBS pointer schema remediation control surfaces are owner-closure-owned.
  for (const kbsPointerRemediationPath of ["docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-PRODUCTION-KBS-BASELINE-POINTER-SCHEMA-REMEDIATION-AUTHORITY-V1.json","scripts/runtime_acceptance/MCFT_CAP_09_PRODUCTION_KBS_BASELINE_POINTER_SCHEMA_REMEDIATION_ARM_V1.json","scripts/governance_acceptance/PREFLIGHT_MCFT_CAP_09_PRODUCTION_KBS_BASELINE_POINTER_SCHEMA_REMEDIATION_V1.cjs","scripts/runtime_acceptance/RUN_MCFT_CAP_09_PRODUCTION_KBS_BASELINE_POINTER_SCHEMA_REMEDIATION_V1.cjs",".github/workflows/mcft-cap-09-production-kbs-baseline-pointer-schema-remediation.yml"]) {
    const result = plan(authority, registry, [kbsPointerRemediationPath]);
    assert.equal(result.status, "PASS");
    assert.equal(result.unknown_changed_paths.length, 0);
    assert.equal(byId(result, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
    const postMergeResult = plan(authority, registry, [kbsPointerRemediationPath], "POST_MERGE_V13_QUALIFICATION");
    assert.equal(byId(postMergeResult, "EXACT_ONE_PRODUCTION_OWNER").status, "REQUALIFY");
    assert(byId(postMergeResult, "EXACT_ONE_PRODUCTION_OWNER").changed_dependencies.includes(kbsPointerRemediationPath));
  }

  // CP-4: KBS retained snapshot comparison is Phase3-owned; focused proof is owner-closure-owned.
  const kbsSnapshotComparisonRuntime = plan(authority, registry, ["apps/server/src/external_evidence/provider/kbs_raw_hourly_publication_comparison_v1.ts"]);
  assert.equal(kbsSnapshotComparisonRuntime.status, "PASS");
  assert.equal(kbsSnapshotComparisonRuntime.unknown_changed_paths.length, 0);
  assert.equal(byId(kbsSnapshotComparisonRuntime, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
  assert(byId(kbsSnapshotComparisonRuntime, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").changed_dependencies.includes("apps/server/src/external_evidence/provider/kbs_raw_hourly_publication_comparison_v1.ts"));
  const kbsSnapshotComparisonProof = plan(authority, registry, ["scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_KBS_PUBLICATION_SNAPSHOT_COMPARISON_V1.ts"]);
  assert.equal(kbsSnapshotComparisonProof.status, "PASS");
  assert.equal(kbsSnapshotComparisonProof.unknown_changed_paths.length, 0);
  assert.equal(byId(kbsSnapshotComparisonProof, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");

  // CP-4: shared verified retained-raw replay is governed by both Phase3 and Phase7 import closure.
  const retainedReplayShared = plan(authority, registry, ["apps/server/src/external_evidence/verified_retained_raw_replay_v1.ts"]);
  assert.equal(retainedReplayShared.status, "PASS");
  assert.equal(retainedReplayShared.unknown_changed_paths.length, 0);
  assert.equal(byId(retainedReplayShared, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
  assert.equal(byId(retainedReplayShared, "PHASE7_PRIVATE_CANDIDATE_PROMOTION_COMPOSITION").status, "REQUALIFY");
  assert(byId(retainedReplayShared, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").changed_dependencies.includes("apps/server/src/external_evidence/verified_retained_raw_replay_v1.ts"));
  assert(byId(retainedReplayShared, "PHASE7_PRIVATE_CANDIDATE_PROMOTION_COMPOSITION").changed_dependencies.includes("apps/server/src/external_evidence/verified_retained_raw_replay_v1.ts"));
  const retainedReplayProof = plan(authority, registry, ["scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_VERIFIED_RETAINED_RAW_REPLAY_V1.ts"]);
  assert.equal(retainedReplayProof.status, "PASS");
  assert.equal(retainedReplayProof.unknown_changed_paths.length, 0);
  assert.equal(byId(retainedReplayProof, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
  assert.equal(byId(retainedReplayProof, "PHASE7_PRIVATE_CANDIDATE_PROMOTION_COMPOSITION").status, "REQUALIFY");

  // CP-4: KBS publication cycle service is Phase3-owned and owner-closure-visible.
  for (const kbsPublicationCyclePath of ["apps/server/src/external_evidence/mcft_cap09_kbs_raw_hourly_publication_cycle_service_v1.ts","scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_KBS_RAW_HOURLY_PUBLICATION_CYCLE_V1.ts"]) {
    const result = plan(authority, registry, [kbsPublicationCyclePath]);
    assert.equal(result.status, "PASS");
    assert.equal(result.unknown_changed_paths.length, 0);
    assert.equal(byId(result, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
    assert.equal(byId(result, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
    assert(byId(result, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").changed_dependencies.includes(kbsPublicationCyclePath));
    const postMergeResult = plan(authority, registry, [kbsPublicationCyclePath], "POST_MERGE_V13_QUALIFICATION");
    assert.equal(byId(postMergeResult, "EXACT_ONE_PRODUCTION_OWNER").status, "REQUALIFY");
    assert(byId(postMergeResult, "EXACT_ONE_PRODUCTION_OWNER").changed_dependencies.includes(kbsPublicationCyclePath));
  }

  // CP-4: exact fact replay provenance is Phase3-owned and production-owner-visible.
  for (const replayPath of ["apps/server/src/persistence/external_evidence/postgres_external_evidence_fact_replay_provenance_v1.ts","scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_EXTERNAL_EVIDENCE_FACT_REPLAY_PROVENANCE_V1.ts"]) {
    const replayPlan = plan(authority, registry, [replayPath]);
    assert.equal(replayPlan.status, "PASS");
    assert.equal(replayPlan.unknown_changed_paths.length, 0);
    assert.equal(byId(replayPlan, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
    assert.equal(byId(replayPlan, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
    assert(byId(replayPlan, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").changed_dependencies.includes(replayPath));
    const replayPostMergePlan = plan(authority, registry, [replayPath], "POST_MERGE_V13_QUALIFICATION");
    assert.equal(byId(replayPostMergePlan, "EXACT_ONE_PRODUCTION_OWNER").status, "REQUALIFY");
    assert(byId(replayPostMergePlan, "EXACT_ONE_PRODUCTION_OWNER").changed_dependencies.includes(replayPath));
  }

  // CP-4: GFS partial-pair rehydration is Phase3-owned and owner-visible.
  for (const gfsPartialPath of ["apps/server/src/external_evidence/mcft_cap09_gfs_partial_pair_rehydration_v1.ts", "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_GFS_PARTIAL_PAIR_REHYDRATION_V1.ts"]) {
    const gfsPartialPlan = plan(authority, registry, [gfsPartialPath]);
    assert.equal(gfsPartialPlan.status, "PASS");
    assert.equal(gfsPartialPlan.unknown_changed_paths.length, 0);
    assert.equal(byId(gfsPartialPlan, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
    assert.equal(byId(gfsPartialPlan, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
    const gfsPartialPostMergePlan = plan(authority, registry, [gfsPartialPath], "POST_MERGE_V13_QUALIFICATION");
    assert.equal(byId(gfsPartialPostMergePlan, "EXACT_ONE_PRODUCTION_OWNER").status, "REQUALIFY");
    assert(byId(gfsPartialPostMergePlan, "EXACT_ONE_PRODUCTION_OWNER").changed_dependencies.includes(gfsPartialPath));
  }

  // CP-4: source due policy and durable poll schedule are Phase3-owned and owner-visible post-merge.
  for (const sourcePollPath of ["apps/server/src/external_evidence/mcft_cap09_evidence_source_poll_schedule_v1.ts","apps/server/src/external_evidence/mcft_cap09_production_evidence_source_due_policy_v1.ts","apps/server/src/persistence/external_evidence/postgres_evidence_source_poll_schedule_v1.ts","apps/server/db/migrations/2026_09_01_mcft_cap_09_evidence_source_poll_schedule.sql","scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_EVIDENCE_SOURCE_DUE_POLICY_V1.ts","scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_EVIDENCE_SOURCE_POLL_SCHEDULE_POSTGRES_V1.ts","docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-PRODUCTION-EVIDENCE-SOURCE-DUE-POLICY-AUTHORITY-V1.json"]) {
    const sourcePollPlan = plan(authority, registry, [sourcePollPath]);
    assert.equal(sourcePollPlan.status, "PASS");
    assert.equal(sourcePollPlan.unknown_changed_paths.length, 0);
    assert.equal(byId(sourcePollPlan, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
    assert.equal(byId(sourcePollPlan, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
    const sourcePollPostMerge = plan(authority, registry, [sourcePollPath], "POST_MERGE_V13_QUALIFICATION");
    assert.equal(byId(sourcePollPostMerge, "EXACT_ONE_PRODUCTION_OWNER").status, "REQUALIFY");
    assert(byId(sourcePollPostMerge, "EXACT_ONE_PRODUCTION_OWNER").changed_dependencies.includes(sourcePollPath));
  }

  // CP-4: source-poll production schema remediation controls are owner-closure-owned.
  for (const sourcePollRemediationPath of ["docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-PRODUCTION-EVIDENCE-SOURCE-POLL-SCHEDULE-SCHEMA-REMEDIATION-AUTHORITY-V1.json","scripts/runtime_acceptance/MCFT_CAP_09_PRODUCTION_EVIDENCE_SOURCE_POLL_SCHEDULE_SCHEMA_REMEDIATION_ARM_V1.json","scripts/governance_acceptance/PREFLIGHT_MCFT_CAP_09_PRODUCTION_EVIDENCE_SOURCE_POLL_SCHEDULE_SCHEMA_REMEDIATION_V1.cjs","scripts/runtime_acceptance/RUN_MCFT_CAP_09_PRODUCTION_EVIDENCE_SOURCE_POLL_SCHEDULE_SCHEMA_REMEDIATION_V1.cjs",".github/workflows/mcft-cap-09-production-evidence-source-poll-schedule-schema-remediation.yml"]) {
    const sourcePollRemediationPlan = plan(authority, registry, [sourcePollRemediationPath]);
    assert.equal(sourcePollRemediationPlan.status, "PASS");
    assert.equal(sourcePollRemediationPlan.unknown_changed_paths.length, 0);
    assert.equal(byId(sourcePollRemediationPlan, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
    const sourcePollRemediationPostMerge = plan(authority, registry, [sourcePollRemediationPath], "POST_MERGE_V13_QUALIFICATION");
    assert.equal(byId(sourcePollRemediationPostMerge, "EXACT_ONE_PRODUCTION_OWNER").status, "REQUALIFY");
    assert(byId(sourcePollRemediationPostMerge, "EXACT_ONE_PRODUCTION_OWNER").changed_dependencies.includes(sourcePollRemediationPath));
  }

  // CP-4: GFS target/due readiness is Phase3-owned and owner-visible post-merge.
  {
    const gfsReadinessPath = "docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-PRODUCTION-GFS-TARGET-DUE-READINESS-V1.json";
    const gfsReadinessPlan = plan(authority, registry, [gfsReadinessPath]);
    assert.equal(gfsReadinessPlan.status, "PASS");
    assert.equal(gfsReadinessPlan.unknown_changed_paths.length, 0);
    assert.equal(byId(gfsReadinessPlan, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
    assert.equal(byId(gfsReadinessPlan, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
    const gfsReadinessPostMerge = plan(authority, registry, [gfsReadinessPath], "POST_MERGE_V13_QUALIFICATION");
    assert.equal(byId(gfsReadinessPostMerge, "EXACT_ONE_PRODUCTION_OWNER").status, "REQUALIFY");
    assert(byId(gfsReadinessPostMerge, "EXACT_ONE_PRODUCTION_OWNER").changed_dependencies.includes(gfsReadinessPath));
  }

  // CP-4: GFS target/due pure policy is Phase3-owned and owner-visible post-merge.
  for (const gfsTargetDuePath of ["apps/server/src/external_evidence/mcft_cap09_production_gfs_target_due_policy_v1.ts","scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_GFS_TARGET_DUE_POLICY_V1.ts"]) {
    const gfsTargetDuePlan = plan(authority, registry, [gfsTargetDuePath]);
    assert.equal(gfsTargetDuePlan.status, "PASS");
    assert.equal(gfsTargetDuePlan.unknown_changed_paths.length, 0);
    assert.equal(byId(gfsTargetDuePlan, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
    assert.equal(byId(gfsTargetDuePlan, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
    const gfsTargetDuePostMerge = plan(authority, registry, [gfsTargetDuePath], "POST_MERGE_V13_QUALIFICATION");
    assert.equal(byId(gfsTargetDuePostMerge, "EXACT_ONE_PRODUCTION_OWNER").status, "REQUALIFY");
    assert(byId(gfsTargetDuePostMerge, "EXACT_ONE_PRODUCTION_OWNER").changed_dependencies.includes(gfsTargetDuePath));
  }

  // CP-4: durable GFS retry schedule is Phase3-owned and owner-visible post-merge.
  for (const gfsRetryPath of ["apps/server/src/external_evidence/mcft_cap09_gfs_retry_schedule_v1.ts","apps/server/src/persistence/external_evidence/postgres_gfs_retry_schedule_v1.ts","scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_GFS_RETRY_SCHEDULE_POSTGRES_V1.ts"]) {
    const gfsRetryPlan = plan(authority, registry, [gfsRetryPath]);
    assert.equal(gfsRetryPlan.status, "PASS");
    assert.equal(gfsRetryPlan.unknown_changed_paths.length, 0);
    assert.equal(byId(gfsRetryPlan, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
    assert.equal(byId(gfsRetryPlan, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
    const gfsRetryPostMerge = plan(authority, registry, [gfsRetryPath], "POST_MERGE_V13_QUALIFICATION");
    assert.equal(byId(gfsRetryPostMerge, "EXACT_ONE_PRODUCTION_OWNER").status, "REQUALIFY");
    assert(byId(gfsRetryPostMerge, "EXACT_ONE_PRODUCTION_OWNER").changed_dependencies.includes(gfsRetryPath));
  }

  // CP-4: single-host attempt seam is Phase3-owned and owner-visible post-merge.
  {
    const attemptPath = "apps/server/src/external_evidence/mcft_cap09_evidence_runtime_host_attempt_v1.ts";
    const attemptPlan = plan(authority, registry, [attemptPath]);
    assert.equal(attemptPlan.status, "PASS");
    assert.equal(attemptPlan.unknown_changed_paths.length, 0);
    assert.equal(byId(attemptPlan, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
    assert.equal(byId(attemptPlan, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
    const attemptPostMerge = plan(authority, registry, [attemptPath], "POST_MERGE_V13_QUALIFICATION");
    assert.equal(byId(attemptPostMerge, "EXACT_ONE_PRODUCTION_OWNER").status, "REQUALIFY");
    assert(byId(attemptPostMerge, "EXACT_ONE_PRODUCTION_OWNER").changed_dependencies.includes(attemptPath));
  }

  // CP-4: source-plan executor core is Phase3-owned and owner-visible post-merge.
  for (const executorPath of ["apps/server/src/external_evidence/mcft_cap09_production_evidence_source_plan_executor_v1.ts","scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_EVIDENCE_SOURCE_PLAN_EXECUTOR_V1.ts"]) {
    const executorPlan = plan(authority, registry, [executorPath]);
    assert.equal(executorPlan.status, "PASS");
    assert.equal(executorPlan.unknown_changed_paths.length, 0);
    assert.equal(byId(executorPlan, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
    assert.equal(byId(executorPlan, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
    const executorPostMerge = plan(authority, registry, [executorPath], "POST_MERGE_V13_QUALIFICATION");
    assert.equal(byId(executorPostMerge, "EXACT_ONE_PRODUCTION_OWNER").status, "REQUALIFY");
    assert(byId(executorPostMerge, "EXACT_ONE_PRODUCTION_OWNER").changed_dependencies.includes(executorPath));
  }

  // CP-4: provider-attempt fence surfaces are Phase3-owned and owner-visible post-merge.
  for (const providerFencePath of ["apps/server/src/external_evidence/mcft_cap09_evidence_runtime_provider_attempt_fence_v1.ts","apps/server/src/external_evidence/mcft_cap09_production_provider_attempt_fence_v1.ts","scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_PROVIDER_ATTEMPT_FENCE_V1.ts"]) {
    const providerFencePlan=plan(authority,registry,[providerFencePath]);
    assert.equal(providerFencePlan.status,"PASS");
    assert.equal(providerFencePlan.unknown_changed_paths.length,0);
    assert.equal(byId(providerFencePlan,"PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status,"REQUALIFY");
    assert.equal(byId(providerFencePlan,"EXACT_ONE_PRODUCTION_OWNER").status,"NOT_APPLICABLE");
    const providerFencePostMerge=plan(authority,registry,[providerFencePath],"POST_MERGE_V13_QUALIFICATION");
    assert.equal(byId(providerFencePostMerge,"EXACT_ONE_PRODUCTION_OWNER").status,"REQUALIFY");
    assert(byId(providerFencePostMerge,"EXACT_ONE_PRODUCTION_OWNER").changed_dependencies.includes(providerFencePath));
  }

  // CP-4: canonical GFS hourly target history is Phase3-owned and owner-visible post-merge.
  for (const gfsTargetHistoryPath of ["apps/server/src/external_evidence/mcft_cap09_gfs_target_pair_history_v1.ts","apps/server/src/persistence/external_evidence/postgres_gfs_target_pair_history_v1.ts","scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_GFS_TARGET_PAIR_HISTORY_POSTGRES_V1.ts"]) {
    const historyPlan = plan(authority, registry, [gfsTargetHistoryPath]);
    assert.equal(historyPlan.status, "PASS");
    assert.equal(historyPlan.unknown_changed_paths.length, 0);
    assert.equal(byId(historyPlan, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
    assert.equal(byId(historyPlan, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
    const historyPostMerge = plan(authority, registry, [gfsTargetHistoryPath], "POST_MERGE_V13_QUALIFICATION");
    assert.equal(byId(historyPostMerge, "EXACT_ONE_PRODUCTION_OWNER").status, "REQUALIFY");
    assert(byId(historyPostMerge, "EXACT_ONE_PRODUCTION_OWNER").changed_dependencies.includes(gfsTargetHistoryPath));
  }

  // CP-4: production planner dependency assembly is Phase3-owned and owner-visible post-merge.
  for (const plannerAssemblyPath of ["apps/server/src/external_evidence/mcft_cap09_production_evidence_planner_assembly_v1.ts","scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_EVIDENCE_PLANNER_ASSEMBLY_V1.ts"]) {
    const plannerAssemblyPlan = plan(authority, registry, [plannerAssemblyPath]);
    assert.equal(plannerAssemblyPlan.status, "PASS");
    assert.equal(plannerAssemblyPlan.unknown_changed_paths.length, 0);
    assert.equal(byId(plannerAssemblyPlan, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
    assert.equal(byId(plannerAssemblyPlan, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
    const postMergeAssemblyPlan = plan(authority, registry, [plannerAssemblyPath], "POST_MERGE_V13_QUALIFICATION");
    assert.equal(byId(postMergeAssemblyPlan, "EXACT_ONE_PRODUCTION_OWNER").status, "REQUALIFY");
    assert(byId(postMergeAssemblyPlan, "EXACT_ONE_PRODUCTION_OWNER").changed_dependencies.includes(plannerAssemblyPath));
  }

  // CP-4: the single-host arbitration and compiled host planner are Phase3-owned
  // runtime dependencies, and remain visible to the post-merge owner gate.
  const hostPlannerPaths = [
    "apps/server/src/external_evidence/mcft_cap09_production_evidence_source_arbitration_v1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_EVIDENCE_SOURCE_ARBITRATION_V1.ts",
    "docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-PRODUCTION-EVIDENCE-SOURCE-ARBITRATION-AUTHORITY-V1.json",
    "apps/server/src/external_evidence/mcft_cap09_production_evidence_host_planner_v1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_EVIDENCE_HOST_PLANNER_V1.ts",
  ];
  const hostPlannerPlan = plan(authority, registry, hostPlannerPaths);
  assert.equal(hostPlannerPlan.status, "PASS");
  assert.equal(hostPlannerPlan.unknown_changed_paths.length, 0);
  assert.equal(byId(hostPlannerPlan, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
  assert.equal(byId(hostPlannerPlan, "EXACT_ONE_PRODUCTION_OWNER").status, "NOT_APPLICABLE");
  const postMergeHostPlannerPlan = plan(authority, registry, hostPlannerPaths, "POST_MERGE_V13_QUALIFICATION");
  assert.equal(byId(postMergeHostPlannerPlan, "EXACT_ONE_PRODUCTION_OWNER").status, "REQUALIFY");
  for (const hostPlannerPath of hostPlannerPaths) {
    assert(byId(postMergeHostPlannerPlan, "EXACT_ONE_PRODUCTION_OWNER").changed_dependencies.includes(hostPlannerPath));
  }

  // CP-4: Phase3 Evidence Runtime changes require fresh exact-head workflow evidence.
  const phase3Path = "apps/server/src/external_evidence/mcft_cap09_evidence_runtime_host_v1.ts";
  const phase3 = plan(authority, registry, [phase3Path]);
  assert.equal(phase3.status, "PASS");
  assert.equal(byId(phase3, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
  assert(byId(phase3, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").changed_dependencies.includes(phase3Path));

  // CP-4: the Phase7 capture/promotion adapter crosses three governed closures.
  const phase7CrossPlaneAdapter = "apps/server/src/external_evidence/mcft_cap09_phase7_private_candidate_capture_promotion_v1.ts";
  const phase7CrossPlane = plan(authority, registry, [phase7CrossPlaneAdapter]);
  assert.equal(phase7CrossPlane.status, "PASS");
  assert.equal(phase7CrossPlane.unknown_changed_paths.length, 0);
  for (const id of [
    "PHASE3_EVIDENCE_RUNTIME_FOUNDATION",
    "V13_AUTONOMOUS_FORCING_FOUNDATION",
    "V13_HOLISTIC_SCHEMA",
    "V13_NEXT_TICK_VIABILITY",
    "PHASE7_PRIVATE_CANDIDATE_PROMOTION_COMPOSITION",
  ]) {
    const row = byId(phase7CrossPlane, id);
    assert.equal(row.status, "REQUALIFY", `PHASE7_CROSS_PLANE_ADAPTER_MUST_REQUALIFY:${id}`);
    assert(row.changed_dependencies.includes(phase7CrossPlaneAdapter), `PHASE7_CROSS_PLANE_ADAPTER_DEPENDENCY_REQUIRED:${id}`);
  }

  // CP-4: Phase3 cadence/fenced-writer dependencies must be centrally owned.
  for (const phase3Path of [
    "apps/server/src/external_evidence/mcft_cap09_evidence_supply_cadence_profile_v1.ts",
    "apps/server/src/persistence/external_evidence/postgres_evidence_runtime_governed_ingress_v1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PHASE3_EVIDENCE_SUPPLY_CADENCE_PROFILES_V1.ts",
  ]) {
    const phase3Owned = plan(authority, registry, [phase3Path]);
    assert.equal(phase3Owned.status, "PASS");
    assert.equal(phase3Owned.unknown_changed_paths.length, 0);
    assert.equal(byId(phase3Owned, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").status, "REQUALIFY");
    assert(byId(phase3Owned, "PHASE3_EVIDENCE_RUNTIME_FOUNDATION").changed_dependencies.includes(phase3Path));
  }

  // CP-4: Phase4 Twin Runtime product roots and transitive canonical dependencies
  // are governed by import closure and require fresh exact-head qualification.
  for (const phase4Path of [
    "apps/server/src/runtime/twin_runtime/mcft_cap09_twin_runtime_host_v1.ts",
    "apps/server/src/runtime/twin_runtime/mcft_cap09_twin_runtime_composition_v1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PHASE4_TWIN_RUNTIME_HOST_V1.ts",
  ]) {
    const phase4 = plan(authority, registry, [phase4Path]);
    assert.equal(phase4.status, "PASS");
    assert.equal(phase4.unknown_changed_paths.length, 0);
    assert.equal(byId(phase4, "PHASE4_TWIN_RUNTIME_FOUNDATION").status, "REQUALIFY");
    assert(byId(phase4, "PHASE4_TWIN_RUNTIME_FOUNDATION").changed_dependencies.includes(phase4Path));
  }
  const phase4Spec = authority.dependency_resolvers.PHASE4_TWIN_RUNTIME_FOUNDATION;
  const phase4Explicit = new Set([...(phase4Spec.roots || []), ...(phase4Spec.additional_exact_paths || [])]);
  const phase4Resolved = resolved.resolved.PHASE4_TWIN_RUNTIME_FOUNDATION.paths;
  const phase4Transitive = phase4Resolved.find((candidate) => !phase4Explicit.has(candidate));
  assert.ok(phase4Transitive, "PHASE4_TRANSITIVE_CANONICAL_DEPENDENCY_REQUIRED_FOR_SELFTEST");
  const phase4TransitivePlan = plan(authority, registry, [phase4Transitive]);
  assert.equal(phase4TransitivePlan.status, "PASS");
  assert.equal(byId(phase4TransitivePlan, "PHASE4_TWIN_RUNTIME_FOUNDATION").status, "REQUALIFY");
  assert(byId(phase4TransitivePlan, "PHASE4_TWIN_RUNTIME_FOUNDATION").changed_dependencies.includes(phase4Transitive));

  // CP-4: Phase5 production-equivalent packaging is explicitly and narrowly owned.
  // Resolve the complete path set in one plan so generated-graph resolvers are materialized once.
  const phase5Paths = [
    ".github/workflows/mcft-cap-09-phase5-production-equivalent-containers.yml",
    "apps/server/scripts/write_dist_entries.cjs",
    "apps/server/src/external_evidence/mcft_cap09_evidence_runtime_process_v1.ts",
    "apps/server/src/infra/mcft_cap09_phase5_service_principal_bootstrap_v1.ts",
    "apps/server/src/infra/mcft_cap09_phase5_service_principal_v1.ts",
    "apps/server/src/runtime/mcft_cap09_production_process_lifecycle_v1.ts",
    "apps/server/src/runtime/mcft_cap09_production_runtime_start_authority_v1.ts",
    "apps/server/src/runtime/mcft_cap09_production_service_identity_v1.ts",
    "apps/server/src/runtime/twin_runtime/mcft_cap09_twin_runtime_process_v1.ts",
    "apps/server/src/runtime/twin_runtime/mcft_cap09_twin_runtime_host_v1.ts",
    "apps/server/src/runtime/twin_runtime/postgres_persistent_sequential_scheduler_adapter_v1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PHASE5_PROCESS_BOUNDARY_V1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PHASE5_SERVICE_PRINCIPALS_V1.ts",
    "apps/server/src/external_evidence/qualification/mcft_cap09_phase5_controlled_evidence_work_items_v1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PHASE5_CONTROLLED_PROVIDER_WORK_ITEMS_V1.ts",
    "apps/server/src/external_evidence/qualification/mcft_cap09_phase5_evidence_runtime_qualification_v1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PHASE5_EVIDENCE_QUALIFICATION_ENTRYPOINT_V1.ts",
    "apps/server/src/runtime/twin_runtime/qualification/mcft_cap09_phase5_twin_runtime_qualification_v1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PHASE5_TWIN_QUALIFICATION_CLOCK_V1.ts",
    "docker-compose.mcft-cap09-phase5-qualification.yml",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PHASE5_QUALIFICATION_COMPOSE_V1.ts",
    "docker-compose.mcft-cap09-production.yml",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_LOCAL_TWO_SERVICE_LAUNCHER_V1.ts",
    "apps/server/src/persistence/twin_runtime/postgres_mcft_cap09_twin_canonical_fact_writer_v1.ts",
    "apps/server/src/persistence/twin_runtime/postgres_forecast_scenario_repository_v1.ts",
    "apps/server/src/persistence/twin_runtime/postgres_forecast_scenario_recovery_repository_v1.ts",
    "apps/server/db/migrations/2026_08_27_mcft_cap_09_phase5_twin_fact_writer_acl.sql",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PHASE5_TWIN_CANONICAL_FACT_WRITER_V1.ts",
    ".github/workflows/mcft-cap-09-phase5-two-service-accelerated-24t.yml",
    "docker/mcft-cap09-runtime.Dockerfile",
    "apps/server/src/external_evidence/qualification/mcft_cap09_phase5_capture_a0_fixture_v1.ts",
    "apps/server/src/runtime/twin_runtime/qualification/mcft_cap09_phase5_prepare_24t_v1.ts",
    "apps/server/src/runtime/twin_runtime/qualification/mcft_cap09_phase5_prepare_24t_v2.ts",
    "apps/server/src/runtime/twin_runtime/qualification/mcft_cap09_phase5_verify_24t_v1.ts",
    "docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-PRODUCTION-HOSTING-ARCHITECTURE-AND-DEVELOPMENT-ROUTE-V1.md",
    "scripts/runtime_acceptance/ADJUDICATE_MCFT_CAP_09_PHASE5_TEMPORAL_SETTLEMENT_V1.cjs",
    "scripts/runtime_acceptance/SEED_MCFT_CAP_09_PHASE5_TWIN_FENCING_FIXTURE_V1.ts",
    "apps/server/src/external_evidence/mcft_cap09_evidence_runtime_composition_v1.ts",
    "apps/server/src/external_evidence/provider/gfs_nomads_live_provider_v1.ts",
    "apps/server/src/runtime/twin_runtime/mcft_cap09_twin_runtime_composition_v1.ts",
    "apps/server/db/migrations/2026_09_01_mcft_cap_09_v13_evidence_runtime_phase3_acl_carryforward.sql",
    "scripts/runtime_acceptance/MCFT_CAP_09_PRODUCTION_RUNTIME_START_ARM_V1.json",
    "scripts/runtime_acceptance/BUILD_MCFT_CAP_09_PRODUCTION_RUNTIME_START_AUTHORITY_V1.cjs",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_RUNTIME_START_AUTHORITY_BUILDER_V1.cjs",
  ];
  const phase5 = plan(authority, registry, phase5Paths);
  assert.equal(phase5.status, "PASS");
  assert.deepEqual(phase5.unknown_changed_paths, []);
  const phase5Decision = byId(phase5, "PHASE5_PRODUCTION_EQUIVALENT_CONTAINERS");
  assert.equal(phase5Decision.status, "REQUALIFY");
  for (const phase5Path of phase5Paths) assert(phase5Decision.changed_dependencies.includes(phase5Path));

  // CP-4: runtime root changes invalidate v13 carry-forward by dependency closure.
  const runtimePath = "apps/server/src/runtime/twin_runtime/external_formal_forcing_autonomous_controller_service_v1.ts";
  const runtime = plan(authority, registry, [runtimePath]);
  assert.equal(runtime.status, "PASS");
  for (const id of ["V13_AUTONOMOUS_FORCING_FOUNDATION", "V13_HOLISTIC_SCHEMA", "V13_NEXT_TICK_VIABILITY"]) {
    assert.equal(byId(runtime, id).status, "REQUALIFY", `V13_RUNTIME_CHANGE_MUST_REQUALIFY:${id}`);
  }

  // CP-4: a transitive shared dependency discovered by import closure must be governed too.
  const v13Spec = authority.dependency_resolvers.V13_AUTONOMOUS_FORCING_IMPORT_CLOSURE;
  const v13Explicit = new Set([...(v13Spec.roots || []), ...(v13Spec.additional_exact_paths || [])]);
  const transitivePath = resolved.resolved.V13_AUTONOMOUS_FORCING_IMPORT_CLOSURE.paths.find((candidate) => !v13Explicit.has(candidate));
  assert.ok(transitivePath, "V13_TRANSITIVE_SHARED_DEPENDENCY_REQUIRED_FOR_SELFTEST");
  const transitive = plan(authority, registry, [transitivePath]);
  assert.equal(transitive.status, "PASS");
  assert.equal(byId(transitive, "V13_AUTONOMOUS_FORCING_FOUNDATION").status, "REQUALIFY");
  assert(byId(transitive, "V13_AUTONOMOUS_FORCING_FOUNDATION").changed_dependencies.includes(transitivePath));

  // CP-4: historical evidence mutation with a still-well-formed digest string must not carry forward.
  const mutatedRegistry = clone(registry);
  const mutatedEntry = mutatedRegistry.entries.find((row) => row.evidence_id === "EA5C1_SUCCESSOR_REVALIDATION_3BBF096E");
  assert.ok(mutatedEntry);
  mutatedEntry.artifact_digest = `sha256:${"0".repeat(64)}`;
  const mutatedEvidence = plan(authority, mutatedRegistry, []);
  assert.equal(mutatedEvidence.status, "FAIL");
  assert.equal(byId(mutatedEvidence, "EA5C1_DURABLE_RAW_RESTRICTED_INGRESS").status, "UNKNOWN");
  assert.equal(byId(mutatedEvidence, "EA5C1_DURABLE_RAW_RESTRICTED_INGRESS").reason_code, "CARRY_FORWARD_EVIDENCE_INVALID_OR_MISSING");

  // CP-4: duplicate check IDs are a global authority-definition failure.
  const duplicateAuthority = clone(authority);
  duplicateAuthority.checks.push(clone(duplicateAuthority.checks[0]));
  const duplicateCheck = plan(duplicateAuthority, registry, []);
  assert.equal(duplicateCheck.status, "FAIL");
  assert(hasAuthorityError(duplicateCheck, "DUPLICATE_CHECK_ID"));

  // CP-4: a missing central authority ref must make the meta-gate fail closed.
  const missingCentralAuthority = clone(authority);
  const missingCentralAuthorityCheck = missingCentralAuthority.checks.find((row) => row.check_id === "V13_AUTONOMOUS_FORCING_FOUNDATION");
  missingCentralAuthorityCheck.authority_refs = ["docs/__mcft_cap09_missing_authority_ref__.json"];
  assert.throws(() => assertCheckContract(missingCentralAuthority), /CHECK_AUTHORITY_REF_UNRESOLVABLE/);

  // CP-4: a check pointing at a missing dependency authority/resolver ref must fail closed in the planner.
  const missingAuthority = clone(authority);
  const missingAuthorityCheck = missingAuthority.checks.find((row) => row.check_id === "V13_AUTONOMOUS_FORCING_FOUNDATION");
  missingAuthorityCheck.resolver_ids = ["__MCFT_CAP09_MISSING_AUTHORITY_REF__"];
  const missingAuthorityResult = plan(missingAuthority, registry, []);
  assert.equal(missingAuthorityResult.status, "FAIL");
  assert(hasAuthorityError(missingAuthorityResult, "CHECK_DEPENDENCY_AUTHORITY_REF_MISSING"));
  assert.equal(byId(missingAuthorityResult, "V13_AUTONOMOUS_FORCING_FOUNDATION").status, "UNKNOWN");

  // CP-4: missing immutable artifact refs must fail closed rather than silently carrying historical evidence.
  const missingArtifactRegistry = clone(registry);
  const missingArtifact = missingArtifactRegistry.entries.find((row) => row.evidence_id === "V13_HOLISTIC_SCHEMA_3BBF096E");
  assert.ok(missingArtifact);
  missingArtifact.artifact_id = null;
  const missingArtifactResult = plan(authority, missingArtifactRegistry, []);
  assert.equal(missingArtifactResult.status, "FAIL");
  assert.equal(byId(missingArtifactResult, "V13_HOLISTIC_SCHEMA").status, "UNKNOWN");

  // CP-4: step 4 may be implemented at the successor head without being treated as qualified.
  const producerQualification = authority.checks.find((row) => row.check_id === "V13_PRODUCER_DRIVEN_QUALIFICATION");
  assert.ok(producerQualification, "FUTURE_CHECK_REQUIRED:V13_PRODUCER_DRIVEN_QUALIFICATION");
  assert.equal(producerQualification.execution_workflow_status, "IMPLEMENTED_AT_SUCCESSOR_HEAD");
  assert.equal(producerQualification.execution_workflow, ".github/workflows/mcft-cap-09-v13-producer-driven-live-qualification.yml");
  assert.equal(producerQualification.diagnostic_command, null, "V13_PRODUCER_DRIVEN_QUALIFICATION_MUST_USE_IMMUTABLE_WORKFLOW_EVIDENCE_NOT_INLINE_DIAGNOSTIC");
  assert.deepEqual(producerQualification.resolver_ids, ["V13_RUNTIME_SEMANTIC_CLOSURE"]);
  assert.deepEqual(producerQualification.requalification_triggers, ["V13_RUNTIME_SEMANTIC_CLOSURE"]);
  const v13RuntimePaths = new Set(resolved.resolved.V13_RUNTIME_SEMANTIC_CLOSURE.paths);
  const v13HarnessPaths = new Set(resolved.resolved.V13_QUALIFICATION_HARNESS_CLOSURE.paths);
  for (const harnessOnlyPath of [
    ".github/workflows/mcft-cap-09-v13-producer-driven-live-qualification.yml",
    "scripts/runtime_acceptance/MCFT_CAP_09_V13_PRODUCER_DRIVEN_LIVE_QUALIFICATION_ARM.json",
    "scripts/governance_acceptance/PREFLIGHT_MCFT_CAP_09_V13_PRODUCER_LIVE_APPLICABILITY_V1.cjs",
    "docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-QUALIFICATION-CONTROL-PLANE-V1.json",
    "scripts/governance_acceptance/ACCEPTANCE_MCFT_CAP_09_V13_RUNTIME_HARNESS_RESOLVER_MIGRATION_V1.cjs",
    ".github/workflows/mcft-cap-09-post-merge-v13-control-plane-v1.yml",
    ".github/workflows/mcft-cap-09-qualification-control-plane-v1.yml",
    "scripts/governance_acceptance/ACCEPTANCE_MCFT_CAP_09_CHECK_APPLICABILITY_V1.cjs",
  ]) {
    assert(v13HarnessPaths.has(harnessOnlyPath), `V13_HARNESS_PATH_REQUIRED:${harnessOnlyPath}`);
    assert(!v13RuntimePaths.has(harnessOnlyPath), `V13_HARNESS_PATH_MUST_NOT_INVALIDATE_RUNTIME_EVIDENCE:${harnessOnlyPath}`);
  }
  for (const id of [
    "V13_AUTONOMOUS_FORCING_FOUNDATION",
    "V13_HOLISTIC_SCHEMA",
    "V13_NEXT_TICK_VIABILITY",
    "V13_PRODUCER_DRIVEN_QUALIFICATION",
  ]) {
    assert.deepEqual(authority.checks.find((row) => row.check_id === id).resolver_ids, ["V13_RUNTIME_SEMANTIC_CLOSURE"], `V13_RUNTIME_CHECK_RESOLVER_MIGRATION_REQUIRED:${id}`);
  }
  assert.equal(byId(plan(authority, registry, [], "POST_MERGE_V13_QUALIFICATION"), "V13_PRODUCER_DRIVEN_QUALIFICATION").status, "REQUIRED");

  // H6 Formal-v5 productionization is a successor consumer seam. It must be governed
  // without silently promoting the new consumer modules into already-frozen V13/Twin-v2
  // producer authority closures.
  const h6Resolver = resolved.resolved.FORMAL_V5_H6_SUCCESSOR_SEAM_V1;
  assert.ok(h6Resolver, "FORMAL_V5_H6_SUCCESSOR_RESOLVER_REQUIRED");
  const h6Paths = new Set(h6Resolver.paths);
  const twinV2StagePaths = new Set(resolved.resolved.TWIN_V2_STAGE_AUTHORITY_SUCCESSOR_V1.paths);
  for (const h6ConsumerPath of [
    "apps/server/src/runtime/twin_runtime/external_formal_v5_amendment19_runner_v2.ts",
    "apps/server/src/domain/twin_runtime/external_formal_prewindow_authority_bundle_v5.ts",
    "apps/server/src/domain/twin_runtime/external_formal_prewindow_authority_bundle_v5.test.ts",
    "scripts/runtime_acceptance/mcft_cap09_formal_v5_manifest_from_stage_authority_v1.ts",
    "scripts/runtime_acceptance/mcft_cap09_formal_v5_manifest_from_stage_authority_v1.test.ts",
  ]) {
    assert(h6Paths.has(h6ConsumerPath), `FORMAL_V5_H6_CONSUMER_PATH_REQUIRED:${h6ConsumerPath}`);
  }
  assert.equal(
    v13RuntimePaths.has("apps/server/src/runtime/twin_runtime/external_formal_v5_amendment19_runner_v2.ts"),
    false,
    "FORMAL_V5_H6_RUNNER_MUST_NOT_REOPEN_FROZEN_V13_PRODUCER_CLOSURE",
  );
  for (const rel of [
    "apps/server/src/domain/twin_runtime/external_formal_prewindow_authority_bundle_v5.ts",
    "apps/server/src/domain/twin_runtime/external_formal_prewindow_authority_bundle_v5.test.ts",
    "scripts/runtime_acceptance/mcft_cap09_formal_v5_manifest_from_stage_authority_v1.ts",
    "scripts/runtime_acceptance/mcft_cap09_formal_v5_manifest_from_stage_authority_v1.test.ts",
  ]) {
    assert.equal(twinV2StagePaths.has(rel), false, `FORMAL_V5_H6_CONSUMER_MUST_NOT_REOPEN_TWIN_V2_PRODUCER_AUTHORITY:${rel}`);
  }
  const h6Check = authority.checks.find((row) => row.check_id === "FORMAL_V5_H6_SUCCESSOR_SEAM");
  assert.ok(h6Check, "FORMAL_V5_H6_SUCCESSOR_CHECK_REQUIRED");
  assert.deepEqual(h6Check.resolver_ids, ["FORMAL_V5_H6_SUCCESSOR_SEAM_V1"]);
  assert.deepEqual(h6Check.requalification_triggers, ["FORMAL_V5_H6_SUCCESSOR_SEAM_V1"]);
  assert.deepEqual(h6Check.applicable_stages, ["SUCCESSOR_SUBJECT_PRE_MERGE", "POST_MERGE_V13_QUALIFICATION"]);
  assert.equal(h6Check.diagnostic_command, "node scripts/governance_acceptance/ACCEPTANCE_MCFT_CAP_09_FORMAL_V5_H6_PRODUCTION_ACTIVATION_SEAM_V1.cjs");

  const h6RunnerPath = "apps/server/src/runtime/twin_runtime/external_formal_v5_amendment19_runner_v2.ts";
  const h6RunnerChange = plan(authority, registry, [h6RunnerPath]);
  assert.equal(h6RunnerChange.status, "PASS");
  assert.equal(h6RunnerChange.unknown_changed_paths.length, 0);
  assert.equal(byId(h6RunnerChange, "FORMAL_V5_H6_SUCCESSOR_SEAM").status, "REQUALIFY");
  assert(byId(h6RunnerChange, "FORMAL_V5_H6_SUCCESSOR_SEAM").changed_dependencies.includes(h6RunnerPath));
  for (const id of ["V13_AUTONOMOUS_FORCING_FOUNDATION", "V13_HOLISTIC_SCHEMA", "V13_NEXT_TICK_VIABILITY"]) {
    assert.equal(
      byId(h6RunnerChange, id).changed_dependencies.includes(h6RunnerPath),
      false,
      `FORMAL_V5_H6_RUNNER_MUST_NOT_PROPAGATE_TO_FROZEN_V13_PRODUCER_CHECK:${id}`,
    );
  }
  assert.equal(byId(h6RunnerChange, "FORMAL_V5_ACTIVATION").status, "NOT_APPLICABLE");

  const h6StageConsumerPath = "apps/server/src/domain/twin_runtime/external_formal_prewindow_authority_bundle_v5.ts";
  const h6StageConsumerChange = plan(authority, registry, [h6StageConsumerPath]);
  assert.equal(h6StageConsumerChange.status, "PASS");
  assert.equal(h6StageConsumerChange.unknown_changed_paths.length, 0);
  assert.equal(byId(h6StageConsumerChange, "FORMAL_V5_H6_SUCCESSOR_SEAM").status, "REQUALIFY");
  assert(byId(h6StageConsumerChange, "FORMAL_V5_H6_SUCCESSOR_SEAM").changed_dependencies.includes(h6StageConsumerPath));
  for (const id of [
    "TWIN_V2_STAGE_AUTHORITY_SUCCESSOR",
    "PRODUCTION_TWIN_PROCESS_V2_ROUTING",
    "BIOLOGICAL_STAGE_EFFECTIVENESS_GRADUATION",
  ]) {
    assert.equal(
      byId(h6StageConsumerChange, id).changed_dependencies.includes(h6StageConsumerPath),
      false,
      `FORMAL_V5_H6_STAGE_CONSUMER_MUST_NOT_PROPAGATE_TO_FROZEN_PRODUCER_CHECK:${id}`,
    );
  }
  assert.equal(byId(h6StageConsumerChange, "FORMAL_V5_ACTIVATION").status, "NOT_APPLICABLE");

  // Step 5 may be implemented without being treated as qualified. Its dependency
  // closure is deliberately separate from Step 4 so timing work cannot invalidate
  // the already-closed producer-driven qualification.
  const timingQualification = authority.checks.find((row) => row.check_id === "END_TO_END_EVIDENCE_SUPPLY_DEADLINE");
  assert.ok(timingQualification, "FUTURE_CHECK_REQUIRED:END_TO_END_EVIDENCE_SUPPLY_DEADLINE");
  assert.deepEqual(timingQualification.resolver_ids, ["V13_TIMING_QUALIFICATION_CLOSURE"]);
  assert.equal(timingQualification.execution_workflow_status, "IMPLEMENTED_AT_SUCCESSOR_HEAD");
  assert.equal(timingQualification.execution_workflow, ".github/workflows/mcft-cap-09-v13-frozen-timing-authority.yml");
  assert.equal(timingQualification.diagnostic_command, null);
  const timingPaths = new Set(resolved.resolved.V13_TIMING_QUALIFICATION_CLOSURE.paths);
  const step4Paths = new Set(resolved.resolved.V13_RUNTIME_SEMANTIC_CLOSURE.paths);
  for (const timingOnlyPath of [
    ".github/workflows/mcft-cap-09-v13-exact-head-timing-measurement.yml",
    ".github/workflows/mcft-cap-09-v13-exact-head-timing-sample.yml",
    ".github/workflows/mcft-cap-09-v13-frozen-timing-authority.yml",
    "scripts/runtime_acceptance/RUN_MCFT_CAP_09_V13_EXACT_HEAD_TIMING_SAMPLE_V1.ts",
    "scripts/runtime_acceptance/AGGREGATE_MCFT_CAP_09_V13_EXACT_HEAD_TIMING_MEASUREMENT_V1.ts",
    "scripts/runtime_acceptance/VALIDATE_MCFT_CAP_09_V13_FROZEN_TIMING_AUTHORITY_V1.ts",
    "scripts/runtime_acceptance/MCFT_CAP_09_V13_EXACT_HEAD_TIMING_MEASUREMENT_ARM_V1.json",
    "docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-FORMAL-FORCING-ACQUISITION-BUDGET-AUTHORITY-V1.json",
    ".github/workflows/mcft-cap-09-v13-controlled-timing-delay-matrix.yml",
    "scripts/runtime_acceptance/RUN_MCFT_CAP_09_V13_CONTROLLED_TIMING_DELAY_MATRIX_V1.ts",
  ]) {
    assert(timingPaths.has(timingOnlyPath), `TIMING_CLOSURE_PATH_REQUIRED:${timingOnlyPath}`);
    assert(!step4Paths.has(timingOnlyPath), `TIMING_PATH_MUST_NOT_REOPEN_STEP4:${timingOnlyPath}`);
  }
  assert.equal(byId(plan(authority, registry, [], "POST_MERGE_V13_QUALIFICATION"), "END_TO_END_EVIDENCE_SUPPLY_DEADLINE").status, "REQUIRED");

  // Production-owner graduation has its own bounded closure. The workflow is
  // intentionally fail-closed while the arm is false / non-GitHub host binding is absent,
  // so a read-only preflight success cannot be registered as exact-owner closure evidence.
  const ownerQualification = authority.checks.find((row) => row.check_id === "EXACT_ONE_PRODUCTION_OWNER");
  assert.ok(ownerQualification, "FUTURE_CHECK_REQUIRED:EXACT_ONE_PRODUCTION_OWNER");
  assert.deepEqual(ownerQualification.resolver_ids, ["PRODUCTION_OWNER_GRADUATION_CLOSURE"]);
  assert.equal(ownerQualification.execution_workflow_status, "IMPLEMENTED_AT_SUCCESSOR_HEAD");
  assert.equal(ownerQualification.execution_workflow, ".github/workflows/mcft-cap-09-production-owner-graduation-gate.yml");
  assert.equal(ownerQualification.diagnostic_command, null);
  const ownerPaths = new Set(resolved.resolved.PRODUCTION_OWNER_GRADUATION_CLOSURE.paths);
  for (const ownerOnlyPath of [
    ".github/workflows/mcft-cap-09-production-owner-graduation-gate.yml",
    "docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-PRODUCTION-OWNER-GRADUATION-GATE-V1.json",
    "scripts/runtime_acceptance/MCFT_CAP_09_PRODUCTION_OWNER_CUTOVER_ARM_V1.json",
    "scripts/runtime_acceptance/MCFT_CAP_09_PRODUCTION_RUNTIME_START_ARM_V1.json",
    "scripts/runtime_acceptance/BUILD_MCFT_CAP_09_PRODUCTION_RUNTIME_START_AUTHORITY_V1.cjs",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_RUNTIME_START_AUTHORITY_BUILDER_V1.cjs",
    "scripts/governance_acceptance/PREFLIGHT_MCFT_CAP_09_PRODUCTION_OWNER_GRADUATION_V1.cjs",
    ".github/workflows/mcft-cap-09-production-owner-provisioning-readiness.yml",
    "docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-PRODUCTION-OWNER-PROVISIONING-AUTHORITY-V1.json",
    "scripts/runtime_acceptance/MCFT_CAP_09_PRODUCTION_OWNER_PROVISIONING_ARM_V1.json",
    "scripts/governance_acceptance/PREFLIGHT_MCFT_CAP_09_PRODUCTION_OWNER_PROVISIONING_V1.cjs",
    ".github/workflows/mcft-cap-09-production-runtime-credential-bind-one-shot.yml",
    ".github/workflows/mcft-cap-09-production-runtime-credential-readiness.yml",
    "scripts/runtime_acceptance/VERIFY_MCFT_CAP_09_PRODUCTION_RUNTIME_CREDENTIAL_READINESS_V1.cjs",
    "docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-PRODUCTION-NON-GITHUB-HOST-BINDING-AUTHORITY-V1.json",
    "docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-LOCAL-OPERATOR-HOST-STATIC-ADMISSION-EVIDENCE-V1.json",
    "scripts/runtime_acceptance/MCFT_CAP_09_PRODUCTION_NON_GITHUB_HOST_BINDING_ARM_V1.json",
    "scripts/governance_acceptance/PREFLIGHT_MCFT_CAP_09_PRODUCTION_NON_GITHUB_HOST_BINDING_V1.cjs",
    "scripts/runtime_acceptance/VERIFY_MCFT_CAP_09_PRODUCTION_NON_GITHUB_HOST_BINDING_READINESS_V1.cjs",
    ".github/workflows/mcft-cap-09-production-non-github-host-binding-readiness.yml",
    ".github/workflows/mcft-cap-09-production-owner-provisioning-bundle-postgres.yml",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_OWNER_PROVISIONING_BUNDLE_POSTGRES_V1.ts",
    ".github/workflows/mcft-cap-09-production-service-login-provision-one-shot.yml",
    "scripts/runtime_acceptance/RUN_MCFT_CAP_09_PRODUCTION_SERVICE_LOGIN_PROVISIONING_V1.ts",
    ".github/workflows/mcft-cap-09-production-service-login-readiness.yml",
    "scripts/runtime_acceptance/VERIFY_MCFT_CAP_09_PRODUCTION_SERVICE_LOGIN_READINESS_V1.cjs",
    ".github/workflows/mcft-cap-09-production-operational-database-candidate-preflight.yml",
    ".github/workflows/mcft-cap-09-production-operational-database-provision-one-shot.yml",
    "docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-PRODUCTION-OPERATIONAL-DATABASE-CANDIDATE-V1.json",
    "scripts/runtime_acceptance/MCFT_CAP_09_PRODUCTION_OPERATIONAL_DATABASE_PROVISION_ARM_V1.json",
    "scripts/governance_acceptance/PREFLIGHT_MCFT_CAP_09_PRODUCTION_OPERATIONAL_DATABASE_CANDIDATE_V1.cjs",
    ".github/workflows/mcft-cap-09-production-operational-schema-acl-readiness.yml",
    "scripts/runtime_acceptance/MCFT_CAP_09_PRODUCTION_OPERATIONAL_SCHEMA_ACL_ARM_V1.json",
    ".github/workflows/mcft-cap-09-production-operational-schema-acl-materialize-one-shot.yml",
    "scripts/runtime_acceptance/RUN_MCFT_CAP_09_PRODUCTION_OPERATIONAL_SCHEMA_ACL_MATERIALIZATION_V1.ts",
    "docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-PRODUCTION-EVIDENCE-ACL-CARRYFORWARD-REMEDIATION-AUTHORITY-V1.json",
    "scripts/runtime_acceptance/MCFT_CAP_09_PRODUCTION_EVIDENCE_ACL_CARRYFORWARD_REMEDIATION_ARM_V1.json",
    "scripts/governance_acceptance/PREFLIGHT_MCFT_CAP_09_PRODUCTION_EVIDENCE_ACL_CARRYFORWARD_REMEDIATION_V1.cjs",
    "scripts/runtime_acceptance/RUN_MCFT_CAP_09_PRODUCTION_EVIDENCE_ACL_CARRYFORWARD_REMEDIATION_V1.cjs",
    ".github/workflows/mcft-cap-09-production-evidence-acl-carryforward-remediation.yml",
    ".github/workflows/mcft-cap-09-production-evidence-target-planner-readiness.yml",
    "scripts/governance_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_EVIDENCE_TARGET_PLANNER_READINESS_V1.cjs",
    "docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-PRODUCTION-EVIDENCE-TARGET-PLANNER-READINESS-V1.json",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_KBS_RAW_HOURLY_MULTI_INTERVAL_PRODUCT_PATH_V1.ts",
    "apps/server/src/external_evidence/mcft_cap09_evidence_source_progress_v1.ts",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_EVIDENCE_SOURCE_PROGRESS_V1.ts",
    "apps/server/src/external_evidence/mcft_cap09_production_evidence_acquisition_horizon_v1.ts",
    "docs/digital_twin/mcft/cap_09/GEOX-MCFT-CAP-09-PRODUCTION-EVIDENCE-ACQUISITION-HORIZON-AUTHORITY-V1.json",
    "scripts/runtime_acceptance/ACCEPTANCE_MCFT_CAP_09_PRODUCTION_EVIDENCE_ACQUISITION_HORIZON_V1.ts",
  ]) {
    assert(ownerPaths.has(ownerOnlyPath), `OWNER_CLOSURE_PATH_REQUIRED:${ownerOnlyPath}`);
    assert(!timingPaths.has(ownerOnlyPath), `OWNER_PATH_MUST_NOT_REOPEN_TIMING:${ownerOnlyPath}`);
    assert(!step4Paths.has(ownerOnlyPath), `OWNER_PATH_MUST_NOT_REOPEN_STEP4:${ownerOnlyPath}`);
  }
  assert.equal(byId(plan(authority, registry, [], "POST_MERGE_V13_QUALIFICATION"), "EXACT_ONE_PRODUCTION_OWNER").status, "REQUIRED");

  // Formal-v5 remains unimplemented and fail closed until owner graduation closes.
  const formalActivation = authority.checks.find((row) => row.check_id === "FORMAL_V5_ACTIVATION");
  assert.ok(formalActivation, "FUTURE_CHECK_REQUIRED:FORMAL_V5_ACTIVATION");
  assert.equal(formalActivation.execution_workflow_status, "NOT_IMPLEMENTED_AT_FROZEN_SUBJECT");
  assert.equal(formalActivation.execution_workflow, null);

  // CP-4: a failed-v4 subject is forbidden for carry-forward by the actual Formal-store authority.
  const failedV4Registry = clone(registry);
  const failedV4Entry = failedV4Registry.entries.find((row) => row.evidence_id === "V13_SUCCESSOR_SUBJECT_3BBF096E");
  assert.ok(failedV4Entry);
  failedV4Entry.subject_sha = "26c1383f7f45abb76c99e28ec3d06714e85d1b2c";
  const failedV4Reuse = plan(authority, failedV4Registry, []);
  assert.equal(failedV4Reuse.status, "FAIL");
  assert.equal(byId(failedV4Reuse, "V13_AUTONOMOUS_FORCING_FOUNDATION").status, "FORBIDDEN");
  assert.equal(byId(failedV4Reuse, "V13_AUTONOMOUS_FORCING_FOUNDATION").reason_code, "FAILED_V4_EVIDENCE_REUSE_FORBIDDEN");

  // CP-4: generation/stage N/A must be explicit, while post-merge obligations are enumerated without serial short-circuit.
  const postMerge = plan(authority, registry, [], "POST_MERGE_V13_QUALIFICATION");
  assert.equal(postMerge.status, "PASS");
  assert.equal(byId(postMerge, "LEGACY_AM19_PERSISTENT_24T").status, "NOT_APPLICABLE");
  for (const id of ["V13_PRODUCER_DRIVEN_QUALIFICATION", "END_TO_END_EVIDENCE_SUPPLY_DEADLINE", "EXACT_ONE_PRODUCTION_OWNER"]) {
    assert.equal(byId(postMerge, id).status, "REQUIRED", `POSTMERGE_CHECK_MUST_BE_REQUIRED:${id}`);
  }
  assert.equal(byId(postMerge, "FORMAL_V5_ACTIVATION").status, "NOT_APPLICABLE");

  const formalV5 = plan(authority, registry, [], "POST_GRADUATION_FORMAL_V5_ACTIVATION");
  assert.equal(formalV5.status, "PASS");
  assert.equal(byId(formalV5, "V13_PRODUCER_DRIVEN_QUALIFICATION").status, "NOT_APPLICABLE");
  assert.equal(byId(formalV5, "END_TO_END_EVIDENCE_SUPPLY_DEADLINE").status, "NOT_APPLICABLE");
  assert.equal(byId(formalV5, "EXACT_ONE_PRODUCTION_OWNER").status, "REQUIRED");
  assert.equal(byId(formalV5, "FORMAL_V5_ACTIVATION").status, "REQUIRED");

  // ACTIVE route changes are activation dependencies, even when frozen V13/V2 code is unchanged.
  for (const rel of [
    "apps/server/src/runtime/twin_runtime/mcft_cap09_formal_v5_twin_runtime_process_v1.ts",
    "apps/server/src/external_evidence/mcft_cap09_formal_v5_forcing_runtime_process_v1.ts",
    "docker-compose.mcft-cap09-formal-v5-active.yml",
    "scripts/runtime_acceptance/RUN_MCFT_CAP_09_FORMAL_V5_ACTIVE_PRODUCTION_CUTOVER_V1.ts",
  ]) {
    const changedRoute = plan(authority, registry, [rel], "POST_GRADUATION_FORMAL_V5_ACTIVATION");
    assert.equal(changedRoute.status, "PASS", `G11_ACTIVATION_PLAN_INVALID:${rel}`);
    const activation = byId(changedRoute, "FORMAL_V5_ACTIVATION");
    assert.equal(activation.status, "REQUALIFY", `G11_ROUTE_MUST_REQUALIFY_ACTIVATION:${rel}`);
    assert.equal(activation.reason_code, "GOVERNED_DEPENDENCY_CHANGED");
    assert.ok(activation.changed_dependencies.includes(rel));
  }

  const proof = {
    status: "PASS",
    acceptance_id: "MCFT_CAP09_CHECK_APPLICABILITY_V1",
    t0_successor_dependency_preservation: t0SuccessorDependencyPreservation,
    frozen_successor_subject_sha: authority.frozen_successor_subject_sha,
    resolver_count: Object.keys(resolved.resolved).length,
    prepared_applicability_context_reused_for_same_subject: true,
    all_resolvers_materialized_without_missing_paths: true,
    central_check_contract_complete_and_resolvable: true,
    unimplemented_future_workflows_explicit_without_invented_paths: true,
    control_plane_only_change_preserves_only_resolvable_frozen_dependencies: true,
    expanded_dependency_sets_require_fresh_requalification: true,
    phase7_cross_plane_adapter_requalifies_phase3_v13_and_phase7: true,
    known_changed_dependency_requalifies: true,
    unknown_changed_path_fails_closed: true,
    shared_ingress_dependency_change_requalifies_ea5c1: true,
    historical_source_change_requalifies_historical_evidence: true,
    transitive_shared_dependency_uses_generated_closure: true,
    historical_evidence_mutation_fails_closed: true,
    duplicate_check_id_fails_closed: true,
    missing_central_authority_ref_fails_closed: true,
    missing_authority_ref_fails_closed: true,
    missing_evidence_artifact_ref_fails_closed: true,
    not_applicable_generation_is_machine_recorded: true,
    failed_v4_reuse_is_forbidden: true,
    v13_runtime_change_uses_generated_dependency_closure: true,
    formal_v5_h6_consumer_seam_is_governed_without_reopening_frozen_producer_closures: true,
    postmerge_obligations_enumerated_without_serial_short_circuit: true,
    cp4_frozen_negative_case_matrix_complete: true,
    regex_fallback_used: false,
    runtime_mutation: false,
    production_workflow_activation: false,
    formal_database_mutation: false,
    provider_request: false,
    graduation_effect: false,
    mcft_cap09_completed: false
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(proof, null, 2) + "\n");
  process.stdout.write(JSON.stringify(proof, null, 2) + "\n");
}

function acceptHistoricalAncestrySeparation() {
  const {verifyPhase2HistoricalBase}=require('./REPLAY_MCFT_CAP09_ADOPTED_MAIN_HISTORY_FOR_CUTOVER_V1.cjs');
  const base='adfaf9fdbd2c75923fb298e26b5d5d106a0fc61a';
  const boundary={status:'PASS',reason_code:'HISTORICAL_3692_EXACT_SCOPE_VERIFIED_AT_ADOPTED_SUBJECT',
    historical_candidate_subject_sha:'3857b91b8ab2b4eddff9e7b1b0b30f9bc37d7358',
    historical_candidate_base_sha:'5945e459edb212da39b9fe107f87cc07782dd93c',
    adopted_main_sha:base,production_authorized:false,execute_authorized:false};
  // Real local Git ancestry: exact base and a known descendant are accepted, reversed ancestry is not.
  assert.equal(verifyPhase2HistoricalBase(boundary,base).current_candidate_qualified,false);
  const descendant={...boundary,adopted_main_sha:cp.execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()};
  assert.equal(verifyPhase2HistoricalBase(descendant,base).historical_base_recognized,true);
  assert.throws(()=>verifyPhase2HistoricalBase({...boundary,adopted_main_sha:boundary.historical_candidate_subject_sha},base));
  for(const [key,value] of [['status','FAIL'],['execute_authorized',true],['production_authorized',true],
    ['historical_candidate_subject_sha','a'.repeat(40)],['historical_candidate_base_sha',base],['reason_code','GENERIC_PASS'],['adopted_main_sha','not-a-sha']])
    assert.throws(()=>verifyPhase2HistoricalBase({...boundary,[key]:value},base));
  assert.throws(()=>verifyPhase2HistoricalBase(boundary,'a'.repeat(40)));
  // Crucially, historical recognition cannot grant current candidate qualification.
  const authority=readJson(AUTHORITY_PATH),registry=readJson(REGISTRY_PATH);
  const unknownPath='scripts/runtime_acceptance/UNREGISTERED_AFTER_ADOPTED_BASE.cjs';
  const unknown=plan(authority,registry,[unknownPath]);
  assert.equal(unknown.status,'FAIL');assert(unknown.unknown_changed_paths.includes(unknownPath));
  const controller='scripts/runtime_acceptance/MCFT_CAP09_REAL_PIPELINE_DELAY_V1.cjs';
  const changed=plan(authority,registry,[controller]);
  const decision=byId(changed,'LOCAL_CUTOVER_EXACT_SCOPE_20261011_ENGINEERING_ONLY');
  assert(['REQUALIFY','REQUIRED'].includes(decision.status),'ANCESTRY_MUST_NOT_CARRY_FORWARD_CHANGED_CONTROLLER');
  assert(decision.changed_dependencies.includes(controller));
  return {status:'PASS',historical_base_recognition_only:true,unknown_descendant_path_rejected:true,
    changed_controller_requires_qualification:true,current_candidate_qualified:false,execute_authorized:false};
}

try {
  if (process.argv.includes("--historical-ancestry-selftest")) {
    process.stdout.write(JSON.stringify(acceptHistoricalAncestrySeparation())+"\n");
  } else if (process.argv.includes("--t0-successor-selftest")) {
    process.stdout.write(JSON.stringify(acceptT0SuccessorDependencyPreservation()) + "\n");
  } else {
    main();
  }
} catch (error) {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ status: "FAIL", error: error instanceof Error ? error.message : String(error) }, null, 2) + "\n");
  throw error;
}
