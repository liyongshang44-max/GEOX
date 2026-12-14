// apps/server/scripts/write_dist_entries.cjs
// Purpose: create stable compiled Runtime entrypoints for the server, jobs worker,
// MCFT-CAP-09 production hosts, external database-platform bootstrap, and dedicated
// MCFT-CAP-07 one-shot migration workload.
// Boundary: file packaging only; generated Runtime entrypoints do not share credentials
// or collapse independent Evidence/Twin/database authorities.

const fs = require("node:fs");
const path = require("node:path");

const base = path.resolve(__dirname, "..");
const dist = path.join(base, "dist");
fs.mkdirSync(dist, { recursive: true });

// Byte-identical ADR #238 research consumer; package beside its TypeScript callers.
const acidityRelative = path.join("src", "domain", "agronomy", "preseason-soil-acidity-v1.mjs");
const acidityDest = path.join(dist, "apps", "server", acidityRelative);
fs.mkdirSync(path.dirname(acidityDest), { recursive: true });
fs.copyFileSync(path.join(base, acidityRelative), acidityDest);
// Byte-identical ADR #240 source projector, used by existing Basis routes.
const productionEvidenceRelative = path.join("src", "domain", "agronomy", "production-evidence-v1.mjs");
fs.copyFileSync(path.join(base, productionEvidenceRelative), path.join(dist, "apps", "server", productionEvidenceRelative));
for (const name of ["nl-grain-maize-sowing-v1.mjs","nl-maize-n-reference-v1.mjs","maize-irrigation-reference-v1.mjs","nl-maize-pk-reference-v1.mjs","manager-production-science-reference-v1.mjs"]) {
  const rel=path.join("src","domain","agronomy",name);
  fs.copyFileSync(path.join(base,rel),path.join(dist,"apps","server",rel));
}

// Public offline regional routing dataset, no customer geometry or credential.
const regionRelative=path.join("src","services","field-region-ne50m-v5.1.2.json");
const regionDest=path.join(dist,"apps","server",regionRelative);
fs.mkdirSync(path.dirname(regionDest),{recursive:true});
fs.copyFileSync(path.join(base,regionRelative),regionDest);

const entries = [
  {
    name: "server.js",
    content: `import "./apps/server/src/server.js";\n`,
  },
  {
    name: path.join("jobs", "runtime.js"),
    content: `import { runJobsRuntime } from "../apps/server/src/jobs/runtime.js";

runJobsRuntime().catch((error) => {
  console.error(\`FATAL: jobs runtime crashed: \${error instanceof Error ? error.stack ?? error.message : String(error)}\`);
  process.exit(1);
});
`,
  },
  {
    name: path.join("runtime", "mcft_cap09_evidence_runtime.js"),
    content: `import { runMcftCap09ProductionEvidenceRuntimeV1 } from "../apps/server/src/external_evidence/mcft_cap09_evidence_runtime_process_v1.js";

runMcftCap09ProductionEvidenceRuntimeV1().catch((error) => {
  console.error(\`FATAL: MCFT-CAP-09 Evidence Runtime crashed: \${error instanceof Error ? error.stack ?? error.message : String(error)}\`);
  process.exit(1);
});
`,
  },
  {
    name: path.join("runtime", "mcft_cap09_twin_runtime.js"),
    content: `import { runMcftCap09TwinRuntimeProcessV1 } from "../apps/server/src/runtime/twin_runtime/mcft_cap09_twin_runtime_process_v1.js";

runMcftCap09TwinRuntimeProcessV1().catch((error) => {
  console.error(\`FATAL: MCFT-CAP-09 Twin Runtime crashed: \${error instanceof Error ? error.stack ?? error.message : String(error)}\`);
  process.exit(1);
});
`,
  },
  {
    name: path.join("runtime", "mcft_cap09_twin_runtime_v2.js"),
    content: `import { runMcftCap09TwinRuntimeProcessV2 } from "../apps/server/src/runtime/twin_runtime/mcft_cap09_twin_runtime_process_v2.js";

runMcftCap09TwinRuntimeProcessV2().catch((error) => {
  console.error(\`FATAL: MCFT-CAP-09 Twin Runtime V2 crashed: \${error instanceof Error ? error.stack ?? error.message : String(error)}\`);
  process.exit(1);
});
`,
  },
  {
    name: path.join("runtime", "mcft_cap09_evidence_preformal_owner_runtime.js"),
    content: `import { runMcftCap09EvidencePreFormalOwnerRuntimeV1 } from "../apps/server/src/runtime/mcft_cap09_evidence_preformal_owner_runtime_v1.js";

runMcftCap09EvidencePreFormalOwnerRuntimeV1().catch((error) => {
  console.error(\`FATAL: MCFT-CAP-09 Evidence pre-Formal owner runtime crashed: \${error instanceof Error ? error.stack ?? error.message : String(error)}\`);
  process.exit(1);
});
`,
  },
  {
    name: path.join("runtime", "mcft_cap09_twin_preformal_owner_runtime.js"),
    content: `import { runMcftCap09TwinPreFormalOwnerRuntimeV1 } from "../apps/server/src/runtime/mcft_cap09_twin_preformal_owner_runtime_v1.js";

runMcftCap09TwinPreFormalOwnerRuntimeV1().catch((error) => {
  console.error(\`FATAL: MCFT-CAP-09 Twin pre-Formal owner runtime crashed: \${error instanceof Error ? error.stack ?? error.message : String(error)}\`);
  process.exit(1);
});
`,
  },
  {
    name: path.join("qualification", "mcft_cap09_phase5_evidence_runtime.js"),
    content: `import { runMcftCap09Phase5EvidenceRuntimeQualificationV1 } from "../apps/server/src/external_evidence/qualification/mcft_cap09_phase5_evidence_runtime_qualification_v1.js";

runMcftCap09Phase5EvidenceRuntimeQualificationV1().catch((error) => {
  console.error(\`FATAL: MCFT-CAP-09 Phase5 Evidence qualification Runtime crashed: \${error instanceof Error ? error.stack ?? error.message : String(error)}\`);
  process.exit(1);
});
`,
  },
  {
    name: path.join("qualification", "mcft_cap09_phase5_twin_runtime.js"),
    content: `import { runMcftCap09Phase5TwinRuntimeQualificationV1 } from "../apps/server/src/runtime/twin_runtime/qualification/mcft_cap09_phase5_twin_runtime_qualification_v1.js";

runMcftCap09Phase5TwinRuntimeQualificationV1().catch((error) => {
  console.error(\`FATAL: MCFT-CAP-09 Phase5 Twin qualification Runtime crashed: \${error instanceof Error ? error.stack ?? error.message : String(error)}\`);
  process.exit(1);
});
`,
  },
  {
    name: path.join("qualification", "mcft_cap09_phase5_capture_a0_fixture.js"),
    content: `import "../apps/server/src/external_evidence/qualification/mcft_cap09_phase5_capture_a0_fixture_v1.js";\n`,
  },
  {
    name: path.join("qualification", "mcft_cap09_phase5_prepare_24t.js"),
    content: `import "../apps/server/src/runtime/twin_runtime/qualification/mcft_cap09_phase5_prepare_24t_v2.js";\n`,
  },
  {
    name: path.join("qualification", "mcft_cap09_phase5_verify_24t.js"),
    content: `import "../apps/server/src/runtime/twin_runtime/qualification/mcft_cap09_phase5_verify_24t_v1.js";\n`,
  },
  {
    name: path.join("database", "platform_bootstrap.js"),
    content: `import { runMcftCap07DatabasePlatformBootstrapFromEnvironmentV1 } from "../apps/server/src/infra/mcft_cap07_database_platform_bootstrap_v1.js";
import { runRuntimeSchemaCompatibilityBootstrapFromEnvironmentV1 } from "../apps/server/src/infra/runtime_schema_compatibility_bootstrap_v1.js";
import { runBlineStage1SchemaPreprovisionFromEnvironmentV1 } from "../apps/server/src/infra/bline_stage1_schema_preprovision_v1.js";
import { runRuntimeDispatchQueueBootstrapFromEnvironmentV1 } from "../apps/server/src/infra/runtime_dispatch_queue_bootstrap_v1.js";
import { runRuntimeDeviceStatusCompatibilityBootstrapFromEnvironmentV1 } from "../apps/server/src/infra/runtime_device_status_compatibility_bootstrap_v1.js";
import { runRuntimeSkillRegistryCompatibilityBootstrapFromEnvironmentV1 } from "../apps/server/src/infra/runtime_skill_registry_compatibility_bootstrap_v1.js";
import { runRuntimeFieldFertilityCompatibilityBootstrapFromEnvironmentV1 } from "../apps/server/src/infra/runtime_field_fertility_compatibility_bootstrap_v1.js";

async function runDatabasePlatformBootstrapV1() {
  await runMcftCap07DatabasePlatformBootstrapFromEnvironmentV1();
  await runRuntimeSchemaCompatibilityBootstrapFromEnvironmentV1();
  await runBlineStage1SchemaPreprovisionFromEnvironmentV1();
  await runRuntimeDispatchQueueBootstrapFromEnvironmentV1();
  await runRuntimeDeviceStatusCompatibilityBootstrapFromEnvironmentV1();
  await runRuntimeSkillRegistryCompatibilityBootstrapFromEnvironmentV1();
  await runRuntimeFieldFertilityCompatibilityBootstrapFromEnvironmentV1();
}

runDatabasePlatformBootstrapV1().catch((error) => {
  console.error(\`FATAL: database platform bootstrap failed: \${error instanceof Error ? error.stack ?? error.message : String(error)}\`);
  process.exit(1);
});
`,
  },
  {
    name: path.join("database", "mcft_cap09_phase5_service_principals.js"),
    content: `import { runMcftCap09Phase5ServicePrincipalBootstrapFromEnvironmentV1 } from "../apps/server/src/infra/mcft_cap09_phase5_service_principal_bootstrap_v1.js";

runMcftCap09Phase5ServicePrincipalBootstrapFromEnvironmentV1().catch((error) => {
  console.error(\`FATAL: MCFT-CAP-09 Phase5 service-principal bootstrap failed: \${error instanceof Error ? error.stack ?? error.message : String(error)}\`);
  process.exit(1);
});
`,
  },
  {
    name: path.join("database", "mcft_cap07_migration.js"),
    content: `import { runMcftCap07StartupMigrationFromEnvironmentV1 } from "../apps/server/src/infra/mcft_cap07_startup_migration_runner_v1.js";

runMcftCap07StartupMigrationFromEnvironmentV1().catch((error) => {
  console.error(\`FATAL: MCFT-CAP-07 startup migration failed: \${error instanceof Error ? error.stack ?? error.message : String(error)}\`);
  process.exit(1);
});
`,
  },
  {
    name: path.join("database", "bline_commercial_principal_bootstrap.js"),
    content: `import { runBlineCommercialPrincipalBootstrapFromEnvironmentV1 } from "../apps/server/src/infra/bline_commercial_principal_bootstrap_v1.js";

runBlineCommercialPrincipalBootstrapFromEnvironmentV1().catch((error) => {
  console.error(\`FATAL: B-Line Commercial principal bootstrap failed: \${error instanceof Error ? error.stack ?? error.message : String(error)}\`);
  process.exit(1);
});
`,
  },
];

for (const entry of entries) {
  const fp = path.join(dist, entry.name);
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, entry.content, "utf8");
}
