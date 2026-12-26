# Customer TEST_ONLY native launcher: optional read ports

The existing trusted native launcher calls `startCustomerAdrNativeHostV1`.
That exact lifecycle now accepts an optional `sourceBindings` object and
constructs the fixed source adapters before opening the ADR runtime.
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
| `mcft` | `{mode:'TEST_ONLY',observationHistory?,historicalForecast?,customerNativeTwin?}`; observation uses the existing retained product-PG reader and exact independently approved display grants + server cursor secret. Historical uses the existing sourceId/read-only DB/role/sourcePool and exact forecast grant resolver, optionally separate residual grant resolver. Native uses independently admitted retained PG sourcePool and exact display grant resolver + live isCurrent; composes the existing native snapshot reader rather than interpreting new model data. | No new config or authorization switch. Omit unless independently admitted sources exist. |
| `thermal` | `readAdmissions(a,scope)`, `readContext(hash)`, `assertAuthority(a)`, `assertCurrentAdmission(a,scope,row)` over retained independently hash-bound exact field/season/program/boundary, actual sowing, local-day extrema and cultivar-region authority. A qualified singleton may trigger review of existing FOP stage-sensitive candidates only, explicitly zone/region; no field-wide observed stage, Kc, dose, or action. Existing direct trusted read/assertCurrent port remains supported. | No authorization switch; omit if unavailable. |
| `execution` | Existing authenticated current `resolveDisplay(a,'plans')` and `resolveExecutionCase({authority,credential,plan_ref,index_source_fact_ref,task_ref})` returning exact native Case/Plan/Task evidence, no old private CI/B5 simulation. | `r2ExecutionEvidence:'TEST_ONLY'`, existing opt-in. |

The separately admitted existing `customerAdrReviewSource` trusted host port also accepts an `A01_A08_APPLICABILITY` provider with the exact independent per-operation admission/binding/credential and distinct current result display and original plan trace rights. The native A08 result is a crop-specific applicability comparison, not a nutrient/irrigation prescription or production qualification. A01/A07-only operation stays supported.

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

MCFT source notes: the existing Cook observation/native policies identify a
specific test field and database; the bounded E2E01 T14 Owner native-display
policy is not valid for the independent customer workspace policy. Neither is
a transferable source grant. The existing primary independent customer read
route requires live geometry authorization and separate exact dataset, season,
zone, source-policy or native-run authorization. A weather/NDVI display,
irrigation trace, model forecast or manager field permission is not a
substitute for observation, native-display, historical forecast or residual
authorization. Residual disclosure must be independently admitted, never
inferred from historical forecast permission. The native launcher supplies
these existing trusted resolver/pool contracts only after verifying custody and
current authorization. It does not open a new database, acquire provider
credentials, call a model or issue approval. No existing GEOXFIELD independent
MCFT source was verified by the D5 composition work; remain unavailable until
there is such a source.

Run the added fixed source composition fixture with the existing disposable
`GEOX_TEST_SOWING_PGLITE_MODULE` test dependency and the original native-host
lifecycle fixture. The PGlite test creates only an in-memory schema and
synthetic records, switches to a fixture-only SELECT role, serves the ordinary
Manager GETs through the real product module, and checks cross-season exclusion,
exact forecast/residual and native pair, live independent source revocation,
workspace revocation and unchanged fact count. This is not field evidence or
an authorization for any deployed GEOX source.
