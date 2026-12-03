const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const cp = require("node:child_process");

const W4_ACCEPTED = "f23cc22eb8158a1d9840f042f13ad3fd27b5fe8a";
const BLINE_ACCEPTED = "413386acc04fa2d3404f09d2d1fa8702472e83f1";
const PROTECTED_MAIN = "ca2a96d131bc1d3b2935e7b7460752bdbf79f9bd";
const CLEAN_SETTLEMENT_BASE = "41c64e6b56bf78fac192d2aaf4333986c41b55f1";
const CLEAN_SETTLEMENT_PARENT = "d19913c88b81b618507ff6da6fc4f3699123cdd6";
const SEALED_EVIDENCE = "459933bc4be0d8b9a5fbe7d330e579d74357ad1a";
const SEALED_TREE = "511a38a6eec77a8484a0e1d17f4f66afc40af4e3";
const TASK_SERVICE = "apps/server/src/domain/controlplane/task_service.ts";
const W4_GATE = "scripts/governance_acceptance/ACCEPTANCE_BLINE_W4_EXECUTION_DEVICE_RECEIPT_PROVENANCE_V1.cjs";
const W6B2_GATE = "scripts/governance_acceptance/ACCEPTANCE_BLINE_W6B2_COMMERCIAL_PRINCIPAL_ISOLATION_V1.cjs";
const W6B2_ARTIFACT = "docs/architecture/semantic_convergence/GEOX-BLINE-W6B2-COMMERCIAL-PRINCIPAL-ISOLATION-V1.json";
const BOOTSTRAP = "apps/server/src/infra/bline_commercial_principal_bootstrap_v1.ts";
const DIST = "apps/server/scripts/write_dist_entries.cjs";
const COMPOSE = "docker-compose.commercial_v1.yml";
const ENV_EXAMPLE = ".env.commercial_v1.example";
const TOKENS = "config/auth/security_acceptance_tokens.json";

function sh(args, opts = {}) {
  return cp.execFileSync("git", ["-c", "core.quotepath=false", ...args], { encoding: "utf8", ...opts }).trim();
}
function read(p) { return fs.readFileSync(p, "utf8"); }
function show(ref, p) { return cp.execFileSync("git", ["show", `${ref}:${p}`], { encoding: "utf8" }); }
function assert(c, m, d) { if (!c) throw new Error(m + (d === undefined ? "" : ": " + JSON.stringify(d))); }
function lines(s) { return String(s || "").split(/\r?\n/).filter(Boolean).sort(); }
function assertAncestor(ancestor, descendant, label) {
  try { cp.execFileSync("git", ["merge-base", "--is-ancestor", ancestor, descendant], { stdio: "ignore" }); }
  catch { throw new Error(`${label}: ${ancestor} is not an ancestor of ${descendant}`); }
}
function isAncestor(ancestor, descendant) {
  try {
    cp.execFileSync("git", ["merge-base", "--is-ancestor", ancestor, descendant], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}
function commitParents(ref) {
  const parts = sh(["rev-list", "--parents", "-n", "1", ref]).split(/\s+/);
  return parts.slice(1);
}
function tree(ref) {
  return sh(["rev-parse", `${ref}^{tree}`]);
}
function serviceBlock(compose, name) {
  const rows = compose.split(/\r?\n/);
  const start = rows.findIndex((line) => line === `  ${name}:`);
  assert(start >= 0, `missing compose service ${name}`);
  let end = rows.length;
  for (let i = start + 1; i < rows.length; i += 1) {
    if (/^  [A-Za-z0-9][A-Za-z0-9_-]*:\s*$/.test(rows[i])) { end = i; break; }
  }
  return rows.slice(start, end).join("\n");
}
function extractBlineDistEntry(text) {
  const startMarker = '  {\n    name: path.join("database", "bline_commercial_principal_bootstrap.js"),';
  const start = text.indexOf(startMarker);
  assert(start >= 0, "accepted B-Line dist bootstrap entry missing");
  const endMarker = "\n  },";
  const end = text.indexOf(endMarker, start);
  assert(end >= 0, "accepted B-Line dist bootstrap entry is unterminated");
  return text.slice(start, end + endMarker.length);
}

// Current product qualification is separate from the historical W4 settlement proof.
// No product candidate SHA exceptions. Unknown changes to protected security
// sources fail closed; approved implementation surfaces require native tests.
const event = JSON.parse(read(process.env.GITHUB_EVENT_PATH));
assert(process.env.GITHUB_EVENT_NAME === "pull_request", "CURRENT_W4_PR_REQUIRED");
const pr = event.pull_request;
assert(pr?.base?.ref === "main" && pr.base.repo.id === event.repository.id &&
  pr.head.repo.id === event.repository.id, "CURRENT_W4_MAIN_REPOSITORY_REQUIRED");
const base = pr.base.sha, candidate = pr.head.sha;
assert(/^[a-f0-9]{40}$/.test(base) && /^[a-f0-9]{40}$/.test(candidate), "CURRENT_W4_SHA_REQUIRED");
const head = sh(["rev-parse", "HEAD"]);
assert(head === process.env.GITHUB_SHA, "CURRENT_W4_CHECKOUT_SUBJECT");
assert(JSON.stringify(commitParents(head)) === JSON.stringify([base,candidate]), "CURRENT_W4_EXACT_MERGE_PARENTS");
assert(tree(head) === tree(candidate), "CURRENT_W4_EXACT_MERGE_TREE");
assertAncestor(base,candidate,"current protected base");
assert(sh(["rev-parse","refs/remotes/origin/main"]) === base, "CURRENT_W4_STALE_MAIN");
assertAncestor(CLEAN_SETTLEMENT_BASE,base,"accepted settlement lineage");
assert(tree(CLEAN_SETTLEMENT_BASE) === SEALED_TREE && tree(SEALED_EVIDENCE) === SEALED_TREE,
  "CURRENT_W4_SEALED_EVIDENCE_DRIFT");
assert(sh(["rev-parse",head+":"+W4_GATE]) === sh(["rev-parse","2144d63477176f939a0d40d39b96ca97522af8db:"+W4_GATE]),
  "CURRENT_W4_HISTORICAL_GATE_DRIFT");

const protectedFiles = [
  "docs/architecture/semantic_convergence/GEOX-BLINE-W4-EXECUTION-DEVICE-RECEIPT-PROVENANCE-V1.json",
  "docs/architecture/semantic_convergence/GEOX-BLINE-PRODUCTION-CALLER-AUTHORITY-INVENTORY-V1.json",
  "apps/executor/src/runtime_loop.ts",
  "apps/executor/src/run_dispatch_once.ts",
  "apps/server/src/domain/auth/roles.ts",
  "apps/server/src/auth/device_credential_auth_v1.ts",
  "apps/server/src/routes/device_heartbeat_v1.ts",
  "apps/server/src/routes/sensing_fact_envelope_v1.ts",
  "apps/server/src/routes/control_ao_sense.ts",
  "apps/server/src/domain/controlplane/task_service.ts",
  "apps/server/src/routes/control_ao_act.ts",
  "apps/server/src/routes/decision_engine_v1.ts",
  "apps/server/src/routes/fail_safe_v1.ts",
  "apps/server/src/routes/v1/operator_dispatch_actions.ts",
  "apps/server/scripts/p1_smoke_device_ready.mjs",
  "apps/server/scripts/p1_skill_loop_minimal.mjs",
  "scripts/acceptance/p1_device_identity_fixture.cjs",
  "scripts/acceptance/run_acceptance.cjs",
  "scripts/governance_acceptance/ACCEPTANCE_P1_SMOKE_PREFLIGHT_IDEMPOTENT_V1.cjs",
  "scripts/runtime_acceptance/ACCEPTANCE_BLINE_W4_EXECUTION_DEVICE_RECEIPT_PROVENANCE_V1.ts",
  "scripts/runtime_acceptance/ACCEPTANCE_BLINE_W4_COMMERCIAL_EXECUTION_DEVICE_RECEIPT_PROVENANCE_V1.ts"
];
const evolvable = new Set([
  "apps/executor/src/run_dispatch_once.ts",
  "apps/server/src/domain/controlplane/task_service.ts",
  "apps/server/src/routes/decision_engine_v1.ts",
  "apps/server/src/routes/control_ao_act.ts"
]);
// Scope determined by actual Git blobs and modes, including cumulative changes
// after the historical settlement; no candidate-supplied changed-file list.
function entry(ref,p) {
  const result=sh(["ls-tree",ref,"--",p]);
  assert(result && result.split("\n").length===1 && /^100(?:644|755) blob [a-f0-9]{40}\t/.test(result),
    "CURRENT_W4_PROTECTED_ENTRY_REQUIRED",p);
  return result.split("\t")[0];
}
const rows=protectedFiles.map(p=>({path:p,sealed:entry(CLEAN_SETTLEMENT_BASE,p),base:entry(base,p),head:entry(head,p)}));
for(const row of rows){
  if(!evolvable.has(row.path))assert(row.sealed===row.base&&row.base===row.head,
    "CURRENT_W4_UNMAPPED_SECURITY_SOURCE_CHANGE",row);
  else assert(row.sealed.split(" ")[0]===row.base.split(" ")[0]&&row.base.split(" ")[0]===row.head.split(" ")[0],
    "CURRENT_W4_MODE_DRIFT",row);
}
const changed=rows.filter(r=>r.base!==r.head);
const cumulative=rows.filter(r=>r.sealed!==r.head);
const acceptedTokens = JSON.parse(show(W4_ACCEPTED, TOKENS));
const currentTokens = JSON.parse(read(TOKENS));
const acceptedById = new Map((acceptedTokens.tokens || []).map((x) => [String(x.token_id || "").trim(), x]));
const currentById = new Map((currentTokens.tokens || []).map((x) => [String(x.token_id || "").trim(), x]));
assert(acceptedById.size === (acceptedTokens.tokens || []).length, "W4 accepted token fixture has duplicate/missing token_id");
assert(currentById.size === (currentTokens.tokens || []).length, "W4 successor token fixture has duplicate/missing token_id");
for (const [tokenId, before] of acceptedById) {
  const after = currentById.get(tokenId);
  assert(after, "W4 predecessor principal removed", tokenId);
  assert(JSON.stringify(after) === JSON.stringify(before), "W4 predecessor principal changed", tokenId);
}
const additive = (currentTokens.tokens || []).filter((x) => !acceptedById.has(String(x.token_id || "").trim()));
const w4ForbiddenScopes = new Set(["action.task.dispatch", "action.receipt.submit", "ao_act.receipt.write", "ao_act.task.write", "telemetry.write"]);
for (const principal of additive) {
  assert(String(principal.role || "").trim() !== "executor", "W4 successor added executor principal", principal.token_id);
  const scopes = Array.isArray(principal.scopes) ? principal.scopes : [];
  const leaked = scopes.filter((scope) => w4ForbiddenScopes.has(String(scope)));
  assert(leaked.length === 0, "W4 successor additive principal gained execution/device/receipt authority", { token_id: principal.token_id, leaked });
}

const w6b2ExactFiles = [W6B2_ARTIFACT, BOOTSTRAP, COMPOSE, ENV_EXAMPLE, W6B2_GATE];
const w6b2Drift = lines(sh(["diff", "--name-only", BLINE_ACCEPTED, head, "--", ...w6b2ExactFiles]));
// Inherit the already merged #3803 broker restart repair, not an exemption
// for arbitrary Compose changes. All other W6B2 protected files stay exact.
assertAncestor("dbbef0ee9be9a116219c962fc6c6b358e8994ee5",base,"accepted broker restart repair");
const restartBefore=show(CLEAN_SETTLEMENT_BASE,COMPOSE);
const restartNeedle='        mosquitto_passwd -b -c /tmp/mosquitto-config/passwords ';
assert(restartBefore.split(restartNeedle).length===2,"W6B2_RESTART_FIXTURE_CARDINALITY");
const restartExpected=restartBefore.replace(restartNeedle,
  "        # Rebuild this container-local derived file on every broker process start.\n"+
  "        # mosquitto_passwd -c refuses an existing path; mounted credentials remain untouched.\n"+
  "        rm -f /tmp/mosquitto-config/passwords\n"+restartNeedle);
assert(show(BLINE_ACCEPTED,COMPOSE)===restartBefore &&
  show("dbbef0ee9be9a116219c962fc6c6b358e8994ee5",COMPOSE)===restartExpected &&
  show(base,COMPOSE)===restartExpected && read(COMPOSE)===restartExpected,
  "W6B2_BROKER_RESTART_EXACT_SUCCESSOR");
assert(JSON.stringify(w6b2Drift)===JSON.stringify([COMPOSE]),
  "W6B2_UNADJUDICATED_SOURCE_DRIFT",w6b2Drift);

const inv = JSON.parse(read(W6B2_ARTIFACT));
assert(inv.version === "GEOX-BLINE-W6B2-COMMERCIAL-PRINCIPAL-ISOLATION-V1", "W6-B2 artifact version drift");
assert(inv.database_principals?.telemetry_ingest === "geox_telemetry_ingest_v1", "telemetry DB principal isolation drift");
assert(inv.database_principals?.jobs === "geox_jobs_v1", "jobs DB principal isolation drift");
assert(inv.database_principals?.executor === "geox_executor_runtime_v1", "executor DB principal isolation drift");

const bootstrap = read(BOOTSTRAP);
for (const marker of [
  'BLINE_COMMERCIAL_TELEMETRY_ROLE_V1 = "geox_telemetry_ingest_v1"',
  'BLINE_COMMERCIAL_JOBS_ROLE_V1 = "geox_jobs_v1"',
  'BLINE_COMMERCIAL_EXECUTOR_ROLE_V1 = "geox_executor_runtime_v1"',
  "REVOKE ${MCFT_CAP07_RUNTIME_ROLE_V1} FROM ${BLINE_COMMERCIAL_TELEMETRY_ROLE_V1}",
  "REVOKE ${MCFT_CAP07_RUNTIME_ROLE_V1} FROM ${BLINE_COMMERCIAL_JOBS_ROLE_V1}",
  "REVOKE ${MCFT_CAP07_RUNTIME_ROLE_V1} FROM ${BLINE_COMMERCIAL_EXECUTOR_ROLE_V1}",
  "BLINE_COMMERCIAL_PRINCIPAL_BOOTSTRAP_INVALID:ROLE_GRAPH"
]) assert(bootstrap.includes(marker), "W6-B2 principal bootstrap marker missing", marker);
assert(!bootstrap.includes("GRANT ${MCFT_CAP07_RUNTIME_ROLE_V1} TO"), "W6-B2 must not reuse MCFT runtime principal membership");
assert(!bootstrap.includes("ALTER ROLE ${MCFT_CAP07_RUNTIME_ROLE_V1}"), "W6-B2 must not mutate frozen MCFT runtime role");

const compose = read(COMPOSE);
const server = serviceBlock(compose, "server");
const telemetry = serviceBlock(compose, "telemetry-ingest");
const jobs = serviceBlock(compose, "jobs");
const executor = serviceBlock(compose, "executor");
const mqtt = serviceBlock(compose, "mqtt");

assert(telemetry.includes("postgres://geox_telemetry_ingest_v1:$$(cat /run/geox/telemetry/db_password)"), "telemetry DB principal not isolated");
assert(jobs.includes("postgres://geox_jobs_v1:$$(cat /run/geox/jobs/db_password)"), "jobs DB principal not isolated");
assert(executor.includes("postgres://geox_executor_runtime_v1:$$(cat /run/geox/executor/db_password)"), "executor DB principal not isolated");
assert(telemetry.includes("GEOX_MQTT_USERNAME: ${GEOX_TELEMETRY_MQTT_USERNAME:-geox_telemetry_ingest_v1}"), "telemetry MQTT identity drift");
assert(telemetry.includes('GEOX_MQTT_PASSWORD="$$(cat /run/geox/telemetry/mqtt_password)"'), "telemetry MQTT credential isolation drift");
assert(executor.includes("GEOX_MQTT_USERNAME: ${GEOX_EXECUTOR_MQTT_USERNAME:-geox_executor_v1}"), "executor MQTT identity drift");
assert(executor.includes('GEOX_MQTT_PASSWORD="$$(cat /run/geox/executor/mqtt_password)"'), "executor MQTT credential isolation drift");
assert(mqtt.includes("topic read telemetry/+/+"), "telemetry MQTT telemetry read ACL missing");
assert(mqtt.includes("topic read heartbeat/+/+"), "telemetry MQTT heartbeat read ACL missing");
assert(mqtt.includes("topic write #"), "executor MQTT publish-only ACL missing");
for (const [name, block] of [["server", server], ["jobs", jobs]]) {
  assert(!block.includes("GEOX_MQTT_USERNAME:"), `${name} received broker username`);
  assert(!block.includes("GEOX_MQTT_PASSWORD:"), `${name} received broker password`);
}
assert(!telemetry.includes("GEOX_AO_ACT_TOKEN:"), "telemetry-ingest received shared AO-ACT token");
assert(!jobs.includes("GEOX_AO_ACT_TOKEN:"), "jobs received shared AO-ACT token");
assert(executor.includes("GEOX_AO_ACT_TOKEN: ${GEOX_EXECUTOR_TOKEN:?GEOX_EXECUTOR_TOKEN is required}"), "executor dedicated AO-ACT principal drift");

// #3646 changed only the independent Twin V2 qualification entrypoint.
assertAncestor("a268e1dfb056fe702a0dd31974d8ddf451775dbd",base,"accepted Twin V2 packaging");
const sealedDist=show(CLEAN_SETTLEMENT_BASE,DIST);
const oldEntry='mcft_cap09_phase5_prepare_24t_v1.js';
assert(sealedDist.split(oldEntry).length===2 && sealedDist===show(SEALED_EVIDENCE,DIST),
  "CURRENT_W4_SEALED_PACKAGING_DRIFT");
const expectedDist=sealedDist.replace(oldEntry,'mcft_cap09_phase5_prepare_24t_v2.js');
assert(show("a268e1dfb056fe702a0dd31974d8ddf451775dbd",DIST)===expectedDist &&
  show(base,DIST)===expectedDist && read(DIST)===expectedDist,
  "CURRENT_W4_SHARED_PACKAGING_EXACT_SUCCESSOR");
console.log(JSON.stringify({
  status:"PASS_W4_CURRENT_SOURCE_BOUNDARY_ONLY", qualification_mode:"CURRENT_PRODUCT_SECURITY_INVARIANTS",
  base_sha:base, head_sha:candidate, checkout_sha:head, checkout_tree:tree(head),
  protected_count:rows.length, inherited_count:rows.length-changed.length,
  affected_protected_files:changed, cumulative_product_changes:cumulative,
  all_protected_blob_modes:rows, frozen_w6b2_source_drift:w6b2Drift,
  accepted_inherited_infrastructure_changes:["#3803 exact broker restart repair","#3646 exact independent packaging entrypoint"],
  unadjudicated_w6b2_source_drift:[],
  historical_evidence_preserved:true, runtime_qualification:"REQUIRED_SEPARATELY",
  production_authorized:false
},null,2));
