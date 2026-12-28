# GEOX Native Product E2E-01 — local candidate only
CTO bounded manager integration. No default runtime registration, production authority, MCFT task or new database.
The existing FDW adapter is consumed with real JWT/introspection/UserInfo. The local Owner directory is a separate explicit revocable policy file, bound to the approved principal and single scope. It never infers a field grant from creation. PREWRITE permits active or revoked CREATE with zero land grants; the independent process-fixed writeAdmitted=false guard verifies the real create authority but never enters a write transaction; CREATE has only CREATE_FIELD; FIELD revokes CREATE and supplies exact field actions only after Owner approval and actual field readback. Read on every request; deny missing/invalid.
The local server also restricts paths and create body before native route execution. Gateway preserves existing OIDC, CSRF, token custody; a derived copy is prepared, never overwrites original. The local React entry reuses ManagerWorkspaceV1. Native ADR configuration deliberately absent until provider Owner supplies qualified plan, release and audit. 503 is engineering HOLD, not science. No historical research access in this local lane.
Before opening write: actual authenticated A and denied B, disallowed create target, caller tenant injection, revoked CREATE, and database before/after native facts/fields/polygons/product tables digest. Then explicit Owner phase transition. No tests alone establish local acceptance.

### 2026-11-27 bounded CREATE transition
Browser receipt: manager A prewrite CREATE authorized (req-6); same verified subject and CREATE capability after revocation, land grant denied (req-8). Browser B inventory denied per operator screenshot; no per-request B trace collected. Operator database proof: 9/9 rows/digests unchanged. No live write claimed. Admit-Create.ps1 consumes the explicit CTO-bounded local owner decision, requires revision 2 REVOKED, original baseline unchanged, exact target absent and native public ACL, restarts only manager API with PREWRITE still revoked, then publishes revision 3 CREATE. No field grant issued. Subsequent independent field grant requires actual persisted creation fact and scope readback. No ADR, MCFT or production authority change.

### P1 closure / P3 independent of P2 (CTO 2026-11-27)
P1 native creation fact field_1f8eacbb3086959bf7606eda24e4dc9b49a076aad83ade816a8333ec896c47b5 and unrelated nine-table baseline verified by Windows. Owner policy revision 4 FIELD (CREATE revoked, seven bounded actions); browser field record opened, no boundary yet. Public reference geometry candidate RVO PDOK BRP feature 25281db9-db71-5965-94f3-e591ada7c278 (2025 final silage maize). Public Domain Mark 1.0. Native exact geometry validation and source receipt required before manual browser admission. No KBS/USDA/other-field soil equivalence. P2 remains independent. Empty selected documents can call actual A01/A07 only, no manufactured datum/manifest, no A08 or action claim. Existing full-context path unchanged. ADR Railway service is sleeping at d63c3058; formal release, deployment, exact scoped principal/audit/credentials and target mapping not proven. No synthetic authority accepted.

### 2026-11-27 actual boundary / P3 / ADR readiness
Operator browser receipts: boundary update success and confirmed boundary; review_geox_e2e01_001 CORN/SOYBEAN 2027-04-01–2027-10-01 persisted and history listed, no documents and zero assessment refs. Official RVO feature retrieved twice, raw SHA c0c90cffb60894fef08f2a72d0980f267736a2fc45686c46bda319ca76c5e133 and geometry SHA 8d4202262136ccbff713cef151349888f516031342bb1da38a7deda90384497f match. Read-only native reconciliation script added; execution pending. Actual ADR HTTPS /ready 200 bootstrapMode SYNTHETIC_SMOKE; formal provider not admitted. Exact-head b207e3e CI 15 SUCCESS / 5 SKIPPED including real upstream A01/A07 TEST_ONLY. Formal ADR owner must provide governed customer/pilot checkpoint, released crop-suitability scope, target binding, exact request-level authorization audits and credential delivery; cannot promote smoke state or invent soil context. No production deployment change. P2 remains independent.

### Read back an interrupted independent customer opening (TEST_ONLY)

If `prepare-customer-workspace.mjs --open` stops after preparing the files,
use `--verify-open` in place of `--open`, with the same existing config,
customer directory, username, farm name, expiry, approval reference and
approved field actions. Use the original local FDW trusted CA and admin
credentials. The customer temporary password is not needed for readback.

- `ACCOUNT_ENABLED_MEMBERSHIP_AND_CONFIG_VERIFIED`: that account is enabled and
  its dedicated group membership and prepared config match the approval.
- `ACCOUNT_DISABLED_MEMBERSHIP_AND_CONFIG_VERIFIED`: the same checks passed, but
  the account is still disabled. Readback will not enable it.
- `ACCOUNT_DISABLED_PREPARATION_INCOMPLETE` (exit 2): the new journal
  pins the exact disabled account and original approval, but opening never
  reached a verified prepared config. Readback can identify an existing
  dedicated group link without making or activating one. Keep the attempt
  on hold; the administrator must reconcile the existing attempt.
- On missing, mismatched, revoked or expired evidence, stop and have the
  existing administrator reconcile the attempt. Do not rerun opening under
  a different username to work around an uncertain result.

Readback does not create/change a user, start services, write the product
database or establish that a customer can log in and complete farm work.

For an independently approved multi-field opening, the same opening command
can accept `--farm-layout owner-approved-layout.json`. Supply the existing
`r2_farm_scope`, `r2_independent_farm_setup`, and
`r2_additional_field_reads` policy sections with all approvals and expiry
bounds explicitly populated. The two initial field IDs must be symbolic
`PRIMARY` and `SECONDARY`; additional slots use distinct `FIELD_3` through
`FIELD_20`. After the new Keycloak subject is known, only these placeholders
are bound to the customer's deterministic field IDs. The opening journal
pins the exact layout bytes; `--verify-open` must use the same layout.
This is controlled TEST_ONLY opening, not public sign-up: it registers no
land or season, issues no third-party source or warehouse permissions,
creates no scientific qualification, and starts no service. The manager
must subsequently save actual field registration through the authorized
product controls. No layout is inferred from field creation.


### Check the built manager entry before starting services (TEST_ONLY)

From the GEOX checkout root, after building the R2 manager UI, run
`node scripts/product/e2e01/manager-web-assets.mjs --r2-decide`.
This checks that the exact scripts and styles linked by the built HTML can
be served by the existing gateway, and that the R2 build receipt matches the
current clean source commit and the exact bytes of the output. Another bundle
(e.g. Leaflet) does not substitute for a missing entry. Old or modified build
outputs must not be reused; make a fresh build in a clean checkout of the
intended candidate rather than restarting a service against old assets. The
isolated `--customer-capture` development path can reuse only the same source
snapshot and unchanged output, not an earlier version. The check does not
rebuild, write a gateway copy, start services, or establish that identity,
PostgreSQL, or private object storage are reachable. R2 gateway preparation
applies the same source and asset check before deriving the gateway.

### Independent weather for additional authorized fields (TEST_ONLY)

Keep the original first-field weather selection as-is. An additional field
may be covered by an explicit `r2_additional_field_weather_sources` entry
with the same approved Open-Meteo source selection schema, but its own
field identity and distinct source-use approval, bounded by its land grant.
A land grant or an existing first-field approval is not this permission.
The original retained KNMI file remains first-field-only.

The optional `ownerFieldWeatherRefresh` config accepts a single original
window or an array of independent windows. Each additional window names its
exact `fieldId` and already approved `approvalRef` and `validUntil`. The
existing two-hour TEST_ONLY ceiling and refresh cadence remain in force.
The host rechecks the live land relationship, source selection and saved
boundary before using cached data or making any provider request. It never
provisions credentials, extends an expiry, or transfers another field's
authorization.

### MET Norway forecast-only source (TEST_ONLY)

The new `MET_NORWAY_LOCATION_FORECAST` source is an alternative, not an
automatic fallback. The manager host still requires its existing exact
independent per-field source-use approval using the
`CURRENT_SAVED_BOUNDARY` selection (primary or additional field). It also
requires a separate human Owner acceptance of the current
[MET API Terms of Service](https://docs.api.met.no/doc/TermsOfService.html).
Only after that acceptance, the Owner may configure `ownerMetWeatherTerms`
with exactly `terms_url` (the preceding URL), `accepted_by_owner: true` and
`approval_ref` (the actual acceptance reference), and set the process-local
`GEOX_MET_WEATHER_CONTACT` to an approved technical contact email. Do not
infer this contact from the customer or treat a source approval as agreement
to the terms. The existing `ownerFieldWeather: TEST_ONLY` enablement and
live land/source rules stay unchanged. No implicit creator or renewal.

The backend identifies the application, rounds only the outgoing query to
four decimals, honors Expires and Retry-After, and shares one request per
rounded location/contact at no faster than a three-hour interval. The
private host cadence file under GEOX-E2E01-LOCAL stores only digested query
keys and not-before timestamps (no clear coordinate or contact); it retains
the request guard across restarts. A separate private, bounded local forecast
cache can restore still-valid normalized hourly forecast values after a host
restart. Its opaque key binds the exact authorized field/boundary/source
selection and rounded query/contact digests; a newer or revoked authorization
cannot use the preceding grant's disk entry. The disk entry contains no
coordinate, contact, raw provider body or grant, retains the original retrieval
time, response digest and display expiry, is checked before use, and is
logically inaccessible after provider/land/source expiry. Expired entries are
pruned on the next successful write; corrupt/unavailable persistent state fails
closed. Restored disk entries are not promoted to the shared provider cache.
The source guard is rechecked before and after each access; a denied cadence
claim does not prolong the provider cooldown or issue a network request.
Missing/expired/corrupt data fails closed; no silent fallback. Future one-hour values are mapped to their interval end
times; coarser totals are not split. Past observations and ET0 are absent,
not inferred. MET Norway and CC BY 4.0 attribution appears in the manager,
and the same-plan weather reference remains a non-authoritative model
forecast, not a qualified field observation or scientific forcing. The
adapter has not requested a live source merely by being configured in code.

### Independently retained satellite references on additional fields (TEST_ONLY)

The original first-field retained display stays unchanged. An additional
field may have a separately approved `r2_additional_s2_incremental_displays`
entry using the existing incremental display shape (exact field, saved
boundary version/hash, source approval and expiry). The owner-local
`ownerS2Reference.additionalIncrementalReads` config selects that field's
bucket and exact derived prefix with the same approval reference. Each field's
read identity must be supplied independently using
`GEOX_CUSTOMER_S2_READ_ACCESS_KEY_ID_<FIELD_HEX_UPPERCASE>` and
`GEOX_CUSTOMER_S2_READ_SECRET_ACCESS_KEY_<FIELD_HEX_UPPERCASE>`.
Do not reuse the anchor reader or collection writer identity.

The product performs exact GET-only original-byte verification for the
display and the same-plan Basis. It does not create acquisition selections,
start collectors, create buckets or grant credentials. A missing, revoked or
changed field/display selection or private prefix stops that field's reads.
An invalid-pixel observation stays unavailable as a vegetation measurement.

### Independently granted non-anchor first active season (TEST_ONLY)

The existing explicit active-season feature flag remains off by default.
With it enabled, the normal manager can choose an ongoing crop season
instead of starting a new planned season on an additional field that has
both its separately approved plan write and first-season creation grants.
The initial saved canonical boundary and empty field are still required.
The original transaction creates exactly one season and one draft plan,
with both grants rechecked, no automatic execution authority and the
reported growth stage marked as a manager declaration. A farm name is a
display label rather than an authorization; the same original approval,
scope and explicit TEST_ONLY profile validation apply to every named farm.

### Disposable opened-customer browser handoff (TEST_ONLY)

The optional `scripts/product/e2e01/run-opened-customer-isolated.sh` reuses
the administrator opening tool and existing manager browser fixture. It
requires an already built R2 UI, an isolated tools directory containing
Keycloak 26.8.2 under `keycloak-dist`, openid-client 6.8.1 under
`oidc-fixture`, and the existing PGlite/Chromium modules. Run only with
free local ports and disposable test assets:

```sh
GEOX_TEST_ONLY_NATIVE_OPENING=1 GEOX_ISOLATED_TOOLS=/absolute/isolated/tools \
  bash scripts/product/e2e01/run-opened-customer-isolated.sh
```

The temporary realm, identity, TLS CA and database are cleaned up. This
checks actual Keycloak account/group opening, first-login password/profile
completion, PKCE/userinfo, a fresh browser login and ordinary manager
operations using the exact opened subject's TEST_ONLY policy. It does not
substitute for the protected FDW native gateway or full-stack acceptance,
modify any Owner environment, or establish production authorization.

Set `GEOX_TEST_ONLY_NATIVE_FARM_OPENING=1` on the same disposable runner to
exercise an explicitly approved multi-field layout, real identity login,
the existing farm directory workflow and ordinary additional-field
registration. No real customer or provider is contacted.


### Additional-field passive work and operating declarations (TEST_ONLY)

An existing approved additional field can have separate, explicitly
approved `work_access` and `operating_write` entries in its current Owner
policy row, using the existing `status`, `approval_ref` and `valid_until`
shape. Neither is inferred from a draft or registration grant.

- Work access requires the existing base READ_FIELD_WORK_RECORD and
  WRITE_FIELD_WORK_RECORD actions and exact current field approval.
- Operating write requires the existing current plan-write grant and an
  independent operating-write approval bounded by that grant. Reading
  operating records continues under the existing exact program read grant.
- Gateways and native authorization evaluate those exact live decisions.
  Removing either isolated approval removes the corresponding ability;
  original field, plan and prior facts are preserved. These records
  are manager declarations, not execution telemetry or inventory debits.

No new real customer access, credential, default permission, dispatch,
source authorization, or release condition is created by this support.

A separately approved additional-field `science_access` uses the same
status, approval-reference and expiry shape. It admits the existing
READ/WRITE_PRODUCTION_INPUTS and READ/CAPTURE_DECISION_BASIS actions only
when all four base customer actions are already granted. The workbench
continues to bind inputs to the same exact field, season and plan version.
An approved private scientific original still requires its own
`r2_production_science_sources` entry with the same field, season,
boundary and original SHA-256; a plan or science-access approval alone
never grants source use. No anchor source permission is inherited.

### Owner-operated customer invitation (TEST_ONLY)

The existing local Owner opening command can also be operated through a
single-use browser form. The same pre-approved reference, expiry, exact
field actions, optional approved farm layout, existing configuration and
fresh output path must be supplied by the existing authorized local Owner:

```text
node scripts/product/e2e01/owner-customer-invite.mjs <existing-config.json> <fresh-customer-directory> <approval-ref> <expires-at-UTC> <approved-field-actions> [--farm-layout <approved-layout.json>]
```

Use the original local administrator and temporary-password environment
variables; the browser form never receives or displays them. Open the
printed private loopback link, enter the invited customer login and farm
name, review the fixed scope, and confirm once. In an interrupted opening,
use the read-only check for that exact attempt instead of retrying account
creation. Close the local process when finished. This is not a public
registration service, a new role, a new grant mechanism, or production
customer deployment. The existing opening receipt and client first-login
process remain the source of truth.

For an **already independently approved** invitation, the same trusted local
Owner module exports `createOwnerApprovedCustomerProvisionerV1`. It does
not start a listener. A separately authorized administrative caller supplies
the existing config, fresh output directory, optional approved layout,
existing admin environment and a synchronous, trusted `readApproval` port.
The opening request contains only `request_id`, `username` and `farmName`.
The current approval pins those exact values, the existing `field_actions`,
approval reference, expiry, config/layout/destination hashes and TEST_ONLY
non-execution flags. Browser or manager request content cannot supply the
approval or credentials. The common original opening transaction checks the
approval before every identity request and local configuration write.

The original one-time local invitation form calls this same function after
Owner confirmation; its public surface remains private loopback. The
`verify` call is read-only for the same exact opening request and never
activates another account or retries an uncertain write. A missing/expired
or revoked approval, mismatch, or unavailable admin authority is HOLD.
The existing program startup and separately authorized source/runtime
admission still have to follow. Mock-transport regression evidence is not
an actual Keycloak opening, a real customer or formal self-registration.

The existing disposable native identity/customer browser harness offers a
separate opt-in to exercise the direct approved-provisioner path against
real isolated Keycloak instead of submitting the local Owner invitation form.

```sh
GEOX_TEST_ONLY_NATIVE_OPENING=1 GEOX_TEST_ONLY_APPROVED_NATIVE_OPENING=1 GEOX_ISOLATED_TOOLS=<existing-native-test-tools> bash scripts/product/e2e01/run-opened-customer-isolated.sh
```

The trusted test harness independently sets the exact approval and checks
missing/expired approval, request/scope substitution, one attempted opening,
revocation and read-only reconciliation; it then uses the original first-login
and independent manager browser test with the actual issued Keycloak subject,
not a preassigned customer identity. It does not enable public registration
or establish commercial identity/owner service authorization. Absent a
formally authorized owner approval source, customer enrollment remains
unadmitted; an authenticated manager cannot manufacture approval. The
existing isolated realm explicitly disables self-registration.


### Stage the next customer gateway without replacing the current one (TEST_ONLY)

For an already opened, explicitly authorized customer, use the existing
`prepare-gateway.mjs` from a clean checkout of the exact candidate with its
verified R2 UI receipt:

```text
node scripts/product/e2e01/prepare-gateway.mjs <existing-fdw-kit> --r2-decide --customer-config=<existing-approved-config.json> --candidate-copy
```

This stages `oidc-session-gateway-<customer-field-id>-<full-source-head>.mjs`
inside the existing kit. It derives from the original pinned FDW source,
not an old customer gateway. It preserves the existing customer route,
identity and permission checks and refuses an existing output. Use the same
command with `--verify-existing` for byte-exact readback. The old gateway,
configuration, original source and old worktree remain untouched for the
existing rollback approach. Do not move a staged gateway between worktrees:
its asset and contract paths bind the candidate checkout. This command
neither starts nor stops services; actual target deployment requires the
current approved runtime, existing backup and Owner-authorized cutover.

### Unified manager candidate and native agronomy PDF readiness (TEST_ONLY)

For a candidate newer than the MET/first satellite local deployment, verify
the exact clean remote checkout and its dependency lock before staging.
The PDF preview adds the locked `pdfjs-dist` dependency and a bundled worker.
Do not reuse an earlier candidate's assets or dependency receipt. Use the
existing frozen workspace install, contracts build and
`node scripts/product/e2e01/build-web.mjs --customer-capture` to prepare both
manager modes (or verify both exact existing build receipts). Only then stage
the candidate gateway as above. An isolated equal source tree build is not
an exact remote HEAD receipt. Keep the original worktree, config, gateway,
database and private object data intact; require a verified backup and
separate cutover approval. Never create, change or renew external-source
grants from a staging script.

The customer PDF route is opt-in and fail-closed. The existing
`r2CustomerAdrSourceGateway` edge alone does not enable extraction or
scientific use. For an approved field, the trusted in-process host must
supply `createCustomerAdrNativeCompositionV1` to `startManagerLocal`,
with the exact existing independent ADR runtime, its current source and
review authorities, and the same field, organization, expiry and source
selection identifiers as the admitted manager edge. The ADR native
runtime requires an existing intact private durable checkpoint, a
single writer and a POSIX executable `/usr/bin/pdftotext`; the ordinary
Windows manager CLI and an unmounted ADR container do not provide that
runtime. No manager config may load an arbitrary provider module or
manufacture a reviewer identity, source proof, or scientific-use grant.
Do not start a second writer for review. Leave the route unconfigured if
any independent authority or runtime prerequisite is missing. Other
authorized manager business remains available. Validate source/reviewer
identities, real source rights and exact current input eligibility once
in the approved target environment; an authored or public out-of-domain
PDF test does not establish customer scientific applicability.

When opening the approved native runtime, use the existing local admission
module's `createCustomerAdrNativeRouteGuardV1` with the exact startup
configuration, customer profile, and host-owned synchronous readers of
the current configuration and owner policy. Supply its `route` and
`assertRouteAdmission` to the private runtime, so the same opt-in is
evaluated at every native transaction including reviewer operations.
The manager also rereads its saved launch configuration for the existing
ADR route: removing or replacing the exact edge, changing owner-policy/
identity paths, revoking the workspace, or expiration stops the former
route even when a previous OIDC session remains. Neither the guard nor
its configuration confers an ADR subject/source/role/use permission.

The independent reviewer may use that same existing FDW login, without
a browser bearer token. Only the approved trusted host may assemble
`createCustomerAdrReviewerIdentityV1` using the existing qualified formal
identity adapter, the exact same tenant and organization, and the existing
current reviewer-subject-to-ADR-principal authority. Pass its verifier to
the native runtime's `listenCustomerPrivatePdfReviewerV1`, not a static
token map. The native reviewer authorizes the existing independent
operation, role, source rights and candidate separately. No manager,
cross-tenant subject, or transport binding may mint that grant.

The local gateway's optional `r2CustomerAdrReviewerGateway` is transport
only: exactly `{mode:"TEST_ONLY",origin:"http://127.0.0.1:<listener-port>",
route_approval_ref:"<same admitted PDF route approval>"}`. Do not set it
unless the approved PDF source edge and the independently authenticated
same-runtime reviewer listener are already available at that exact
loopback origin. The trusted host must retain that listener for the
whole life of the candidate gateway and stop the candidate gateway
when the reviewer listener closes; do not reuse a stale loopback port.
Prepare a separate gateway copy with the existing
script; the only reviewer paths are the existing workbench and four
JSON operations, through the same OIDC login and CSRF boundary. The
workbench's login and logout use the original FDW session. The
production, non-reviewer routes and private source/role authorities are
unchanged. The disposable exact-gateway live Keycloak integration
fixture is `scripts/product/e2e01/run-reviewer-oidc-isolated.sh`;
it requires the separately pinned toolset, original accepted source
and native ADR checkout and is not a deployment or identity provisioning script.

The trusted executable may use `startCustomerAdrNativeHostV1` from
`customer-adr-native-host.mjs` to own the existing in-process native runtime,
independent live reviewer listener, manager launcher and new candidate
FDW gateway together. It requires separate trusted native authority and
reviewer identity ports; it does not create any identity, role, grant,
checkpoint, source proof or scientific qualification. The manager launcher
returns an owned `{stop,closed}` handle (the ordinary CLI is unchanged).
The host's gateway preparer must save and verify the exact live opt-in and
listener binding in a separate candidate configuration; gateway startup
must return an owned process handle with `stop` and `closed`. Any owned
component closing triggers orderly shutdown of the other owned components.
Rollback applies only to the newly started candidate; never pass an existing
unrelated manager or gateway handle. Missing or revoked route admission
blocks startup. No actual target launch without independent operator
authorization, private existing checkpoint and current source rights.

With `--candidate-copy`, an ADR-opted-in gateway has a separate
`-adr-<24-hex-binding-digest>` suffix after the exact source HEAD; ordinary
gateway naming remains unchanged. A new listener/config binding creates a
different immutable copy. `--verify-existing` checks complete bytes, so
even a digest-prefix collision cannot replace a prior copy. Read the
`ADR_GATEWAY_CANDIDATE_FILE` line for the exact candidate file. Do not
reuse a gateway whose old listener has stopped.

For an independently owner-approved single private original-faithfulness
TEST_ONLY session, the paired ADR native authority bootstrap accepts the
exact separately verified original and rights-evidence bytes, creates only
the existing scoped source-read/extraction grants, independent AGRONOMY_REVIEWER
role and review-only governance with empty qualification/deployment scopes.
The original is still registered by actual ordinary manager upload; native
artifact-specific excerpt permission is applied atomically from the existing
independent source approval only, not inferred from the upload.

The trusted executable host can use `createOwnerApprovedAdrTestBindingsV1`
to bind this current independently approved source to the existing
customer profile and exact original route. The manager's verified subject
and native grant, the independent reviewer's exact FDW group and live
assertion, and separate native source/reviewer authority must match.
For the review-only test, no reviewed scientific source is selected for the
existing manager plan; other independently authorized science remains
unchanged. This adapter does not authenticate or enable an account, does not
bootstrap a checkpoint, and does not issue any qualification. Only the
qualified installed identity adapter and verified current owner authorization
may supply an actual target runtime. No test fixture authority may be mounted
as a customer service.
