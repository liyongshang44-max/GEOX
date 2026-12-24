# Customer TEST_ONLY native launcher: optional read ports

The existing trusted native launcher calls `startCustomerAdrNativeHostV1`.
That exact lifecycle now accepts an optional `sourceBindings` object and
constructs the three fixed source adapters before opening the ADR runtime.
The launcher forwards the composed options through its existing
`startEmbeddedManagerV1(startManagerLocal, options)` callback. Do not use a
second manager/gateway, configuration-driven module imports or new routes.

The absence of every optional source preserves the previous startup and
existing product behavior. No config, CLI flag, fixture, retained file, old
Deere Sandbox token, or manager assertion creates source authority. When an
optional source is explicitly configured but its trusted reader is missing,
preflight/startup must hold before disrupting the predecessor. These bindings
are read-only; they do not permit automatic actuation, source refresh, or
warehouse deduction.

The future separately approved native cutover must construct `sourceBindings`
from fixed, independently verified source authority/custody adapters in the
trusted launcher, not from user-supplied code or ordinary manager JSON:

| Key | Required existing live source contract | Candidate config |
| --- | --- | --- |
| `irrigation` | `readAdmissions(a,p)`, `readContext(hash)`, `assertAuthority(a)`, `assertCurrentAdmission(a,p,row)`; exact same-field/season/zone, qualified hydraulic and science context, retained original bytes with current independent authority. Native trace alone is not proof. | No new authorization switch; omit if unadmitted. |
| `deere` | `resolveCurrentAuthority(a)` returns exact existing org `eq1` source grant + retained exact field binding + independently approved mapping. | `r2DeereEquipmentDirectory: {mode:'TEST_ONLY',retained_directory:<canonical private POSIX dir>}`; custody pointer only. Files by `<catalog_sha256>.json`. |
| `execution` | Existing authenticated current `resolveDisplay(a,'plans')` and `resolveExecutionCase({authority,credential,plan_ref,index_source_fact_ref,task_ref})` returning exact native Case/Plan/Task evidence, no old private CI/B5 simulation. | `r2ExecutionEvidence:'TEST_ONLY'`, existing opt-in. |

Do not set these options or construct any callbacks for the existing GEOXFIELD
runtime until its independent source approvals, exact admitted data, and
owner-approved cutover are available. No approval is included here. After
independent admission, check live configuration/authority, field/season/version,
retained bytes and original provider rights before activating; confirm same
manager route, revocation/expiry deny and historical readback within permitted
scope. Never make an operation request merely because a reader is wired.

Run the lifecycle plus `customer-admitted-irrigation.test.mjs`,
`customer-deere-equipment-directory.test.mjs`,
`customer-execution-evidence-reader.test.mjs` in the existing isolated native
workflow. Fixtures prove engineering behavior only. Current original customer
real qualified inputs, Deere source/mapping and execution case authority must be
provided before the corresponding actual acceptance items can be checked.
