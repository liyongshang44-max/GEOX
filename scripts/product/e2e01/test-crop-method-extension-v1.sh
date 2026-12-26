#!/usr/bin/env bash
# Isolated conformance test: register a synthetic specialist module in a
# disposable build, exercise the real manager entry, restore all source/assets.
set -euo pipefail
test -z "${GEOX_TEST_OPENED_CUSTOMER_CONFIG:-}${GEOX_TEST_OIDC_URL:-}${GEOX_TEST_FARM_RECOVERY_PG_BIN:-}"
root="$(pwd)"
catalog="packages/crop-skills/src/reviewed-methods-v1.ts"
adapters="apps/server/src/domain/program/manager_reviewed_thermal_adapters_v1.ts"
production="apps/server/src/domain/decision/manager_reviewed_production_adapters_v1.ts"
web="apps/web/.local-manager-r2-decide"
test -f "$catalog" && test -f "$adapters" && test -f "$production"
if grep -q TEST_ONLY_CROP_METHODS_V1 "$catalog" || grep -q TEST_ONLY_CROP_THERMAL_ADAPTERS_V1 "$adapters" || grep -q TEST_ONLY_CROP_PRODUCTION_ADAPTERS_V1 "$production"; then exit 2; fi
tmp="$(mktemp -d)"
cp "$catalog" "$tmp/catalog.ts"
cp "$adapters" "$tmp/adapters.ts"
cp "$production" "$tmp/production.ts"
had_web=0
if test -d "$web"; then mv "$web" "$tmp/web"; had_web=1; fi
restore() {
  cp "$tmp/catalog.ts" "$root/$catalog"
  cp "$tmp/adapters.ts" "$root/$adapters"
  cp "$tmp/production.ts" "$root/$production"
  if test -d "$root/$web"; then mv "$root/$web" "$tmp/test-web"; fi
  if test "$had_web" = 1; then mv "$tmp/web" "$root/$web"; fi
  rm -rf "$tmp"
}
trap restore EXIT
python3 - "$catalog" "$adapters" "$production" <<'PY'
import sys
from pathlib import Path
catalog, adapters, production = map(Path, sys.argv[1:])
a = catalog.read_text()
anchor = "export const REVIEWED_CROP_METHODS_V1: readonly ReviewedCropMethodV1[] = Object.freeze(["
assert a.count(anchor) == 1
catalog.write_text('import {TEST_ONLY_CROP_METHODS_V1,TEST_ONLY_PRODUCTION_METHODS_V1} from "../test/fixtures/thermal-methods-v1.js";\n' + a.replace(anchor, anchor + "\n  ...TEST_ONLY_CROP_METHODS_V1, ...TEST_ONLY_PRODUCTION_METHODS_V1,"))
b = adapters.read_text()
anchor = "Object.freeze({"
assert b.count(anchor) == 1
adapters.write_text('import {TEST_ONLY_CROP_THERMAL_ADAPTERS_V1} from "../../../test/fixtures/crop_method_extension_v1.js";\n' + b.replace(anchor, anchor + "\n ...TEST_ONLY_CROP_THERMAL_ADAPTERS_V1,"))
c=production.read_text()
anchor="export const managerReviewedProductionAdaptersV1:Readonly<Record<string,ManagerProductionScienceAdapterV1>>=Object.freeze({"
assert c.count(anchor)==1
production.write_text('import {TEST_ONLY_CROP_PRODUCTION_ADAPTERS_V1} from "../../../test/fixtures/crop_production_extension_v1.js";\n'+c.replace(anchor,anchor+"\n ...TEST_ONLY_CROP_PRODUCTION_ADAPTERS_V1,"))
PY
node scripts/product/e2e01/build-web.mjs --r2-decide
GEOX_TEST_FARM_ACCEPTANCE=midseason-intake GEOX_TEST_FARM_LOW_BURDEN_UI=1 GEOX_TEST_FARM_CROP_SKILL=1 GEOX_TEST_FARM_DYNAMIC_CROP_METHOD=1 GEOX_TEST_FARM_THERMAL_PROGRESS=1 node --import tsx --test apps/server/test/manager_independent_farm_product_browser_v1.test.mjs
