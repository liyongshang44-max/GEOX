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

## Internal autonomous reference host (TEST_ONLY)

The backend entry `startManagerAutonomousNativeHostV1` composes
`createManagerAutonomousServiceAuthorityV1`,
`createManagerAutonomousNativeReaderV1`, and the existing bounded
`createManagerAutonomousVirtualRuntimeV1`. It is a trusted-code composition,
not a new Manager endpoint or another listening Manager/gateway. It requires a
separately verified **SERVICE_ACCOUNT** assertion and a live, independently
admitted owner delegation pinned to tenant/project/group/field/season/program
and exact saved program fact. The normal HUMAN Manager authorizer is unchanged.
No client issuance, credentials, default activation flag, external acquisition,
formal Task, B-Line receipt, or real operating fact is granted by this API.
Only retained, separately authorized source readers may be supplied. The
native reader opens a repeatable-read/read-only transaction, calls the existing
Program, seasonal/historical/soil and scientific preview functions and refuses
a different version. Missing or changed evidence stays unavailable; it never
fills an unauthorized scientific input. The existing reference candidate is
not a dose. The virtual simulator's dose/price/resource evidence comes from an
explicit separate synthetic scenario policy and is not a scientific or field
claim.

The isolated regression branch uses the original real browser-created Program
and persisted test PGlite database, logs out and closes the manager app and
browser, creates a separate signed test service assertion, launches a real
child backend process, interrupts it after the virtual receipt is durably
recorded, and restarts with a new service credential. Only the fixture source
and virtual-world ports are synthetic. The process must replay the exact
modeled receipt without a second model run, emit the next normalized simulated
observation, re-evaluate, handle disconnect and revoke, and leave actual
Program facts unchanged. This is **not** real FDW client onboarding or a
native B-Line/operating-ledger execution receipt. No current customer policy,
predecessor runtime, production control or H6 gate is modified. Real FDW
principal and source admission, as well as formal isolated B-Line receipt and
operating consumption, remain independent deployment requirements.

### Native simulated operating association (private acceptance only)

The `manager_native_simulated_operating_v1` bridge does not broaden the
existing B4/B5 private simulation environment. It additionally requires the
explicit B6 isolated test flag, exact native database/runtime principal and
separately current owner permit. The binding is written against the original
saved Program and the current FDW case's exact crop-cycle/season, immutable
native CREATED operation Plan, before any native Task or receipt exists. It
verifies the approved window and depth against the Program constraints; this
binding is not permission to dispatch. An operation plan cannot bind a second
Program/version. After the original B4/B5 native receipt and AsExecuted record,
the bridge uses the existing native simulation reader and existing controlled
comparison cost projection. The unique receipt-derived FOP fact is a separate
`fop/autonomous/native-simulated-operating/test-only/v1` source; no
`manager/season-operating/v1` voucher, stock, actual volume, actual cost or
production evidence is written. The private regression exercises prebinding,
exact native receipt association, idempotent replay and live permit revoke.
A true autonomous FDW case service identity remains a separate authorized
integration; the present private native case reader uses its existing
authenticated FDW manager test fixture.

### Manager product isolated trial entry

The explicit trusted local composition `r2AutonomousProductTrial` (native
local host option `autonomousProductTrial`) supplies only an independently
admitted synthetic scenario, distinct formal-provider service identity and
retained source/model ports. No environment/customer JSON flag, ordinary
manager credential, external provider or physical device can enable it.
The ordinary manager can authorize exactly one bounded modeled operation
for the current field/season/Program fact; the original product module
starts the existing native reader and autonomous model host. It persists
consent, checkpoint, model claim and receipt in the existing scoped fact
store, separated from actual/native B-Line records. The user can leave the
page; the runtime drives itself. Work/exception references and estimated
model results are visible from the original plan and operating page; all
actual quantities/costs remain unknown. Revocation prevents further model
claims; a reconstructed controller reads the original persisted receipt.
Interruption before terminal is held, not silently restarted; a new
trusted runtime must re-establish separately admitted service/source
conditions. No production or real-customer deployment is authorized.
