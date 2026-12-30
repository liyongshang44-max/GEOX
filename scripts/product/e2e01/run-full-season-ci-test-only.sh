#!/bin/bash
# Existing isolated normal A business observer, not a second simulator or a
# production launcher. One fresh DB, one current model owner, one ordinary
# browser path. If anything fails retain observed evidence, no replay.
set -euo pipefail
umask 077
test "${GITHUB_REPOSITORY:-}" = 'liyongshang44-max/GEOX'
test "${GITHUB_EVENT_NAME:-}" = push
test "${GITHUB_REF:-}" = refs/heads/work/geox-full-season-d102-test-only
test "${GITHUB_RUN_ATTEMPT:-}" = 1
test "${RUNNER_OS:-}" = Linux
test "$(git rev-parse HEAD)" = "${GITHUB_SHA:?}"
test -z "$(git status --porcelain --untracked-files=no)"
test -x "${GEOX_TEST_MANAGER_CHROMIUM_EXECUTABLE:?}"
pg="${GEOX_CI_POSTGRES_DIR:?}/bin"
"$pg/postgres" --version | grep -F 'PostgreSQL) 17.12'
root="$PWD"
output="${RUNNER_TEMP:?}/geox-full-season-evidence"
test -d "$output"
test ! -e "$output/evidence.json"
test ! -e "$output/evidence.json.partial.json"
private="$(mktemp -d "$RUNNER_TEMP/geox-full-season-private.XXXXXX")"
originals="$private/public-originals"
mkdir -m 700 "$originals"
# No existing DB/real identity/asset credentials; the browser and original
# host enforce isolated TEST_ONLY. The only external reads below are
# explicitly pinned public source originals BEFORE any manager host starts.
unset DATABASE_URL MCFT_I1_READ_DATABASE_URL PGPASSWORD PGHOST PGPORT PGUSER PGDATABASE PGSSLMODE PGSERVICE PGSERVICEFILE
unset GEOX_TOKENS_JSON GEOX_TOKENS_FILE GEOX_TOKEN_SSOT_PATH GH_TOKEN GITHUB_TOKEN GEOX_CUSTOMER_WEATHER_API_KEY WEATHER_API_KEY OPEN_METEO_API_KEY OPENMETEO_API_KEY
unset GEOX_TEST_A_REGISTRATION_PREFLIGHT_ONLY GEOX_TEST_A_LABEL_EDITION
export NODE_ENV=test MCFT_I1_TEST_ONLY=1 GEOX_TEST_A_REGIONAL_MODE=FULL_SETTLED_SEASON
fetch_exact() {
  local name="$1" url="$2" expected="$3" actual
  curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --retry 2 --connect-timeout 20 --max-time 180 --max-filesize 33554432 "$url" -o "$originals/$name"
  actual="$(sha256sum "$originals/$name" | cut -d' ' -f1)"
  printf '%s\t%s\t%s\t%s\n' "$name" "$url" "$expected" "$actual" >> "$output/public-originals.tsv"
  test "$actual" = "$expected" || { echo "EXACT_PUBLIC_ORIGINAL_SHA_MISMATCH $name" >&2; return 1; }
  chmod 400 "$originals/$name"
}
printf 'file\tapproved_https_source\texpected_sha256\tactual_sha256\n' > "$output/public-originals.tsv"
fetch_exact seedbed.html 'https://www.gov.mb.ca/agriculture/crops/crop-management/grain-corn/corn-seed-bed-preparation.html' 6920d2b0619725236e88741e1d6085da6c9c1a76985a6543dd244346bba3a6ef
fetch_exact cool.html 'https://www.gov.mb.ca/agriculture/crops/crop-management/planting-corn-early-cool-spring.html' 58d7c08c2cc0ce9276608337b7116f6cfac854b3bd128d3e4acc72d99b19dbd2
fetch_exact nutrient.html 'https://www.gov.mb.ca/agriculture/crops/crop-management/grain-corn/corn-soil-nutrition-and-fertilizers.html' 252f92d8c53b52ac930dd38de639dd965f7dc93e4454de76b99aaeb5a85d1f90
fetch_exact nutrient-method.html 'https://www.gov.mb.ca/agriculture/crops/soil-fertility/soil-fertility-guide/fertilizer-recommendation-guidelines.html' 5970a8bc650a24ad2ad3947687be45a24e76e4e6059549576f5aa6b800f0c9ed
fetch_exact manitoba-copyright.html 'https://gov.mb.ca/legal/copyright.html' bce75d2d4fb17083a77615b102c23881adfc0dd080071a6b3bee93277dc00902
fetch_exact OpenMB-Information-Data-Use-Licence.pdf 'https://www.gov.mb.ca/asset_library/en/legal/OpenMB-Information-Data-Use-Licence.pdf' 50ca4d7aa0ff9d2a8eebfe6acd1fb4faaca4c4225c78ff3c0a7dbfcd159f5bae
fetch_exact manitoba-harvest.html 'https://gov.mb.ca/agriculture/crops/crop-management/grain-corn/corn-harvesting-and-storage.html' 944d090e02ca175481e3e7690b193b6233eea4be0d156660fe6fe1211e634002
fetch_exact growth.html 'https://www.gov.mb.ca/agriculture/crops/crop-management/grain-corn/how-a-corn-plant-grows.html' d97f99709fa5db8c6b2b49f1420c9b8d57de4af9aed677576b61ba84edaa99e2
fetch_exact CD6621EN.pdf 'https://openknowledge.fao.org/server/api/core/bitstreams/adb9d711-428b-42da-a47f-db6f8b804848/content' 85c5657fa6b8519e2111ea8cdb1b39cbe440bd710a9cd154aed7dd57edc5e64d
export GEOX_MB_SOWING_ORIGINAL_DIR="$originals" GEOX_TEST_A_HARVEST_ORIGINAL_DIR="$originals"
export GEOX_TEST_A_MB_GROWTH_ORIGINAL="$originals/growth.html" GEOX_TEST_A_FAO_REV2025_ORIGINAL="$originals/CD6621EN.pdf"
export GEOX_TEST_A_REGIONAL_EVIDENCE="$output/evidence.json"

# Original D95 actual bootstrap. No customer business facts, no existing DB.
# The bootstrap verifies PostgreSQL17.12/pgcrypto1.3, dedicated loopback and
# exact four native role protections before it returns its private credentials.
dbdir="$private/db"
mkdir -m700 "$dbdir"
openssl rand -hex 32 > "$dbdir/admin-password"
"$pg/initdb" -D "$dbdir/data" -U agent --pwfile="$dbdir/admin-password" --auth=scram-sha-256 --no-locale -E UTF8 > "$dbdir/initdb.log"
"$pg/pg_ctl" -D "$dbdir/data" -l "$dbdir/server.log" -o '-h 127.0.0.1 -p 55480 -c unix_socket_directories=' -w start
export GEOX_I1_REAL_CONNECTION_FILE="$dbdir/connection.json"
export GEOX_CI_ADMIN_PASSWORD_FILE="$dbdir/admin-password"
cleanup() {
  local result=$?
  trap - EXIT
  # Original read-only role, no cleanup writes to facts; only a sanitary
  # aggregate count, never passwords, credentials, original source bytes or
  # a database directory. Partial observer evidence is independent.
  if test -s "$GEOX_I1_REAL_CONNECTION_FILE"; then
    node --input-type=module <<'NODE' > "$output/fact-counts-readonly.json" 2>"$dbdir/count-error.log" || true
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {Pool} from 'pg';
const c=JSON.parse(await readFile(process.env.GEOX_I1_REAL_CONNECTION_FILE,'utf8'));
assert.equal(c.database,'geox_pv02_i1_test');assert.equal(c.host,'127.0.0.1');assert.equal(c.port,55480);
const pool=new Pool({host:c.host,port:c.port,database:c.database,user:'geox_i1_isolated_reader_v1',password:c.secrets.geox_i1_isolated_reader_v1,max:1});
const db=await pool.connect();try{
 await db.query('BEGIN READ ONLY');
 const id=(await db.query('SELECT current_database() AS db,session_user AS principal')).rows[0];assert.equal(id.db,c.database);assert.equal(id.principal,'geox_i1_isolated_reader_v1');
 const r=(await db.query("SELECT source,record_json->>'type' AS type,record_json#>>'{payload,kind}' AS kind,count(*)::int AS count FROM public.facts GROUP BY 1,2,3 ORDER BY 1,2,3")).rows;
 await db.query('COMMIT');console.log(JSON.stringify({test_only:true,production_hold:true,physical_execution:false,readonly:true,counts:r},null,2));
}finally{db.release();await pool.end();}
NODE
  fi
  "$pg/pg_ctl" -D "$dbdir/data" -m fast -w stop || true
  exit "$result"
}
trap cleanup EXIT
export PGPASSWORD="$(<"$dbdir/admin-password")"
"$pg/createdb" -h 127.0.0.1 -p 55480 -U agent geox_pv02_i1_test
"$pg/psql" -h 127.0.0.1 -p 55480 -U agent -d geox_pv02_i1_test -v ON_ERROR_STOP=1 -c 'CREATE EXTENSION pgcrypto'
unset PGPASSWORD
# Bootstrap private error logs are not uploaded; only original safe success
# proof marker. Do not put the administrative password in CLI arguments.
if ! node --import tsx --input-type=module <<'NODE' > "$dbdir/bootstrap.log" 2>&1
import {bootstrapManagerLocalIsolatedI1DatabaseV1 as boot} from './scripts/product/e2e01/manager-local-isolated-i1-database.mjs';
import {readFile} from 'node:fs/promises';
await boot({adminPassword:(await readFile(process.env.GEOX_CI_ADMIN_PASSWORD_FILE,'utf8')).trim(),connectionFile:process.env.GEOX_I1_REAL_CONNECTION_FILE,root:process.cwd()});
NODE
then
  printf 'ISOLATED_BOOTSTRAP_FAILED\n' > "$output/bootstrap-status.txt"
  exit 1
fi
grep -E '^D23_(MANAGER_DEVICE_ROW_LOCK_ONLY_PASS|ISOLATED_PG_BOOTSTRAP_OK) ' "$dbdir/bootstrap.log" > "$output/bootstrap-status.txt"
grep -q '^D23_ISOLATED_PG_BOOTSTRAP_OK ' "$output/bootstrap-status.txt"
unset GEOX_CI_ADMIN_PASSWORD_FILE
cd "$root"
# No time acceleration, shortened step, observer bypass or fallback. The
# original driver owns the 4-hour lease, real H and actual work duration.
node --import tsx --test apps/server/test/manager_local_registered_a_sowing_startup_v1.test.mjs 2>&1 \
 | sed -uE 's/ticket=[a-f0-9]{64}/ticket=REDACTED/g' | tee "$output/run.log"
# A skipped node:test must never look like completion.
node --input-type=module <<'NODE'
import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const e=JSON.parse(await readFile(process.env.GEOX_TEST_A_REGIONAL_EVIDENCE,'utf8'));
if(process.env.GEOX_TEST_A_IRRIGATION_ADJACENT_ONLY==='1'){
 assert.equal(e.status,'PASS_ONE_NORMAL_A_SAME_PLAN_IRRIGATION_ADJACENT_TEST_ONLY_NOT_COMPLETE_SEASON');
 assert.equal(e.connected.device_count,18);assert.equal(e.original_counts.WORK_CLAIM,2);assert.equal(e.original_counts.WORK_RECEIPT,2);assert.equal(e.work_model.effect_refs.length,3);
 assert.equal(e.original_counts.CLAIM,1);assert.equal(e.original_counts.RECEIPT,1);assert.equal(e.model_water.receipts.length,1);assert(e.adjacent_native_root_pair&&e.adjacent_native_root_pair.receipt_id===e.model_water.receipts[0]);assert.equal(e.adjacent_stop.state,'STOPPED');assert.equal(e.adjacent_stop.stop_requested,true);assert.equal(e.adjacent_stop_terminal.reason,'AUTHORITY_REVOKED');
}else assert.equal(e.status,'PASS_ONE_NORMAL_A_SAME_PLAN_COMPLETE_MODELED_SCOPE_TEST_ONLY_NOT_REAL_PRODUCTION');
for(const key of ['one_farm','one_field','one_season','one_plan','one_consent','production_hold'])assert.equal(e[key],true);
assert.equal(e.physical_execution,false);assert.equal(e.actual_business_complete,false);
assert.equal(e.background_isolated_server_api_mutations,0);
NODE
