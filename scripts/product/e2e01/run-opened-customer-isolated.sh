#!/usr/bin/env bash
set -euo pipefail
# Disposable real Keycloak + existing manager browser fixture. This is not
# the protected FDW integration runner or a production/deployment entry.
# Optional joint cold-copy recovery: set GEOX_TEST_OPENED_CUSTOMER_NATIVE_PG_BIN
# to a local PostgreSQL 17.12 bin directory. For the additional real private
# object-store leg, set GEOX_TEST_OPENED_CUSTOMER_NATIVE_MINIO_BIN to the
# native MinIO binary built from the existing CI pin. Both create new
# disposable loopback stores; neither can connect to an existing customer store.
# Real MinIO startup is mandatory in that mode; an unavailable binary fails the
# test rather than falling back to the object-map fixture.

[[ "${GEOX_TEST_ONLY_NATIVE_OPENING:-}" == 1 ]] || { echo TEST_ONLY_NATIVE_OPENING_REQUIRED >&2; exit 2; }
root=$(cd "$(dirname "$0")/../../.." && pwd)
tools=$(cd "${GEOX_ISOLATED_TOOLS:?provide isolated tools directory}" && pwd)
cd "$root"
test -f "$tools/keycloak-dist/keycloak-26.8.2/version.txt"
grep -Fxq 'Keycloak - Version 26.8.2' "$tools/keycloak-dist/keycloak-26.8.2/version.txt"
node --input-type=module <<'JS'
import net from 'node:net';
for(const port of [8080,18443,15487])await new Promise((ok,reject)=>{
 const server=net.createServer();server.once('error',reject);server.listen(port,'127.0.0.1',()=>server.close(ok));
});
JS
d=$(mktemp -d)
cleanup(){ if [[ -n "${pid:-}" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi; rm -rf "$d"; }
trap cleanup EXIT
cp -a "$tools/keycloak-dist/keycloak-26.8.2" "$d/kc"
mkdir -p "$d/kc/data/import" "$d/browser-home/.pki/nssdb"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=auth.fdw.localhost' -addext 'subjectAltName=DNS:auth.fdw.localhost' -keyout "$d/tls.key" -out "$d/tls.crt" >/dev/null 2>&1
chmod 600 "$d/tls.key"
certutil -N -d "sql:$d/browser-home/.pki/nssdb" --empty-password
certutil -A -d "sql:$d/browser-home/.pki/nssdb" -n geox-opened-customer-fixture -t 'C,,' -i "$d/tls.crt"
node --input-type=module - "$d" <<'JS'
import {writeFileSync} from 'node:fs';import {join} from 'node:path';import {randomBytes} from 'node:crypto';
const d=process.argv[2],pwd=()=>randomBytes(24).toString('hex');
writeFileSync(join(d,'secrets.json'),JSON.stringify({admin:pwd(),temporary:pwd(),permanent:pwd()}),{mode:0o600});
writeFileSync(join(d,'kc/data/import/fdw-local-realm.json'),JSON.stringify({
 realm:'fdw-local',enabled:true,sslRequired:'all',registrationAllowed:false,accessTokenLifespan:300, clients:[{
 clientId:'geox-manager-fixture',enabled:true,protocol:'openid-connect',publicClient:true,standardFlowEnabled:true,directAccessGrantsEnabled:false,
 redirectUris:['http://127.0.0.1:15487/auth/callback'],webOrigins:['http://127.0.0.1:15487'],attributes:{'pkce.code.challenge.method':'S256'},protocolMappers:[{name:'fdw-live-groups',protocol:'openid-connect',protocolMapper:'oidc-group-membership-mapper',config:{'claim.name':'groups','full.path':'true','userinfo.token.claim':'true','access.token.claim':'false','id.token.claim':'false'}}]
 }]}),{mode:0o600});
writeFileSync(join(d,'existing-config.json'),JSON.stringify({fdwKit:join(d,'fixture-kit'),subject:'00000000-0000-4000-8000-000000000001',pgContainerId:'ISOLATED_NOT_STARTED',migrationSubject:'ISOLATED_NOT_STARTED',migrationSource:'ISOLATED_NOT_STARTED',migrationPhysical:'ISOLATED_NOT_STARTED'}));
writeFileSync(join(d,'dns.mjs'),`import dns from 'node:dns';import {syncBuiltinESMExports} from 'node:module';const lookup=dns.lookup;dns.lookup=function(host,options,cb){if(host==='auth.fdw.localhost'){if(typeof options==='function'){cb=options;options={}};const all=typeof options==='object'&&options.all;return queueMicrotask(()=>all?cb(null,[{address:'127.0.0.1',family:4}]):cb(null,'127.0.0.1',4))}return lookup.apply(this,arguments)};syncBuiltinESMExports();`);
JS
read_secret() { node -e 'process.stdout.write(require(process.argv[1])[process.argv[2]])' "$d/secrets.json" "$1"; }
export KC_BOOTSTRAP_ADMIN_USERNAME=integration-admin KC_BOOTSTRAP_ADMIN_PASSWORD="$(read_secret admin)"
"$d/kc/bin/kc.sh" start-dev --import-realm --hostname=https://auth.fdw.localhost:18443 --https-certificate-file="$d/tls.crt" --https-certificate-key-file="$d/tls.key" --https-port=18443 --http-enabled=false --http-host=127.0.0.1 >"$d/kc.log" 2>&1 & pid=$!
ready=0; for i in $(seq 1 80); do
 if curl -sfS --noproxy '*' --cacert "$d/tls.crt" --resolve auth.fdw.localhost:18443:127.0.0.1 https://auth.fdw.localhost:18443/realms/fdw-local/.well-known/openid-configuration >/dev/null 2>&1; then ready=1; break; fi
 if ! kill -0 "$pid" 2>/dev/null; then tail -15 "$d/kc.log"; exit 1;fi; sleep 1
done
test "$ready" = 1 || { tail -15 "$d/kc.log"; exit 1; }
echo ISOLATED_KEYCLOAK_NATIVE_TLS_READY
if [[ -n "${GEOX_TEST_OPENED_CUSTOMER_NATIVE_PG_BIN:-}" ]]; then
 printf '%s\n' "$pid" > "$d/keycloak-fixture.pid"
 export GEOX_TEST_OPENED_CUSTOMER_RECOVERY_ROOT="$d"
fi
export NODE_EXTRA_CA_CERTS="$d/tls.crt" NODE_OPTIONS="--import=$d/dns.mjs" GEOX_FDW_ADMIN_USERNAME=integration-admin GEOX_FDW_ADMIN_PASSWORD="$(read_secret admin)" GEOX_CUSTOMER_TEMP_PASSWORD="$(read_secret temporary)"
expiry=$(node -e 'console.log(new Date(Date.now()+3600000).toISOString())')
actions=READ_FIELD_GEOMETRY,READ_FIELD_PROGRAM,WRITE_FIELD_PROGRAM,CREATE_PLANNED_SEASON,READ_DECISION_BASIS,CAPTURE_DECISION_BASIS,READ_PRODUCTION_INPUTS,WRITE_PRODUCTION_INPUTS,UPDATE_FIELD,READ_FIELD_WORK_RECORD,WRITE_FIELD_WORK_RECORD
layoutArgs=()
if [[ "${GEOX_TEST_ONLY_NATIVE_FARM_OPENING:-}" == 1 ]]; then
 node --input-type=module - "$d" "$expiry" <<'JS'
import {writeFileSync} from 'node:fs';import {join} from 'node:path';
const [d,expires]=process.argv.slice(2),ref=approval_ref=>({status:'ACTIVE',approval_ref,valid_until:expires});
writeFileSync(join(d,'farm-layout.json'),JSON.stringify({r2_farm_scope:{farm_id:'opened-fixture-farm',revision:1,...ref('farm-scope'),field_ids:['PRIMARY','SECONDARY'],second_access:{...ref('second-read'),actions:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM']}},r2_independent_farm_setup:{mode:'TEST_ONLY',...ref('farm-setup'),actions:['READ_SETUP','CONFIRM_FARM_DIRECTORY']},r2_additional_field_reads:[{field_id:'FIELD_3',farm_id:'opened-fixture-farm',...ref('third-read'),registration:ref('third-register'),boundary_write:ref('third-boundary'),plan_write:ref('third-plan'),first_season_write:ref('third-season')}]}),{mode:0o600});
JS
 layoutArgs=(--farm-layout "$d/farm-layout.json")
fi
node scripts/product/e2e01/prepare-customer-workspace.mjs --open "$d/existing-config.json" "$d/customer" geox-customer-d2-intake 'TEST_ONLY 已开户独立农场' "$expiry" test-only-opening "$actions" "${layoutArgs[@]}" >"$d/opening-result.json"
node -e 'const x=require(process.argv[1]); console.log(JSON.stringify({status:x.status,verified:x.actual_identity_and_membership_verified,service_started:x.service_started,database_written:x.database_written}))' "$d/opening-result.json"
node scripts/product/e2e01/prepare-customer-workspace.mjs --verify-open "$d/existing-config.json" "$d/customer" geox-customer-d2-intake 'TEST_ONLY 已开户独立农场' "$expiry" test-only-opening "$actions" "${layoutArgs[@]}"
c=$(cd "$tools" && node --input-type=module -e "import c from '@sparticuz/chromium'; console.log(await c.executablePath())")
HOME="$d/browser-home" GEOX_TEST_SOWING_PGLITE_MODULE="$tools/node_modules/@electric-sql/pglite/dist/index.js" GEOX_TEST_CHROMIUM="$c" GEOX_TEST_FARM_ACCEPTANCE=midseason-intake GEOX_TEST_FARM_OUTPUT="$d/output" GEOX_TEST_OIDC_URL=https://auth.fdw.localhost:18443/realms/fdw-local GEOX_TEST_OIDC_MODULE="$tools/oidc-fixture/node_modules/openid-client/build/index.js" GEOX_TEST_OIDC_PASSWORD="$(read_secret permanent)" GEOX_TEST_OIDC_TEMP_PASSWORD="$(read_secret temporary)" GEOX_TEST_OPENED_CUSTOMER_CONFIG="$d/customer/config.json" node --import tsx --test apps/server/test/manager_independent_farm_product_browser_v1.test.mjs
