# GEOX crop package maintenance V1

This is the existing Skill Registry maintenance contract, not a new plugin
runtime. Ordinary farm managers select crops in their existing production plan;
they never install packages or need technical administration permissions.

Authenticated tenant administrators with **both** existing scopes
`skill.definition.write` and `skill.binding.write` can submit a declarative
package to the documented `POST /api/v1/skill/register` endpoint. A field-limited
administrator cannot register a tenant-wide package. No scope is granted by
this implementation or by a manifest.

Example (synthetic names; do not use against a real tenant without approval):

```json
{
  "schema": "geox.manager.crop-package.v1",
  "action": "install",
  "scope": {"tenant_id":"test-tenant","project_id":"test-project","group_id":"test-group"},
  "crop_code": "TEST_CROP_001",
  "version": "1",
  "expected_binding_fact_id": null,
  "reason": "TEST_ONLY package validation",
  "descriptor": {
    "crop_code": "TEST_CROP_001", "label": "Test crop",
    "products": [{"product_type":"TEST_GRAIN","label":"Test grain"}]
  }
}
```

The request is atomically validated and appends existing definition and binding
facts plus an existing security audit event. The response returns exact fact
IDs and version. On upgrade, use a new version and the most recent binding fact
ID. Reinstalling the same current content is a no-op; mutating an installed
version or using a stale expected binding is refused. To disable, submit
`action:"disable"`, the exact current version and binding fact ID, without a
descriptor. Re-enable using the unchanged version and descriptor, with the
current disabled binding fact ID. Existing plan/Basis snapshots remain exact.
A conflicting legacy registration requires explicit review, not an overwrite.

Novel crops support ordinary planning/management, not unproven agronomy.
A descriptor may explicitly select the three existing reviewed method references
using a `methods` object (all three keys required; every value is either null
or the exact reviewed adapter ID applicable to that crop). A reviewed built-in
crop package must use a new version and supply `methods`; prior implicit
built-in and legacy registered definitions remain readable. Example selection
for the existing corn adapter set, with the private reviewed sowing adapter
not selected:

```json
{"thermal_method_id":"CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1",
 "reviewed_sowing_adapter":null,
 "production_science_adapter":"EXISTING_PRODUCTION_SCIENCE_READER_V1"}
```

Unknown or cross-crop method IDs, arbitrary code, and incompatible reserved
commodity IDs are refused. Explicit method selection can only narrow the
reviewed implementation catalogue; it does not qualify a data source, variety,
region or a production recommendation. Existing reviewed models retain all
exact eligibility and source checks. If a relevant method selection changes,
current evaluation waits for a matching plan snapshot, while exact historical
replay retains its original eligibility and pins. Unknown science is not
evaluated, while basic management remains operable. This endpoint does not add
device control, billing, source access, or release authorization.
