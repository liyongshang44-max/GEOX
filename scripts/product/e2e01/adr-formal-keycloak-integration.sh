#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "${GITHUB_EVENT_NAME:-}" == pull_request ]]
export GEOX_RUNTIME_INTEGRATION_TEST_ONLY=1
dir=$(mktemp -d)
cleanup(){ docker rm -f geox-int-keycloak geox-int-keycloak-pg >/dev/null 2>&1 || true; docker network rm geox-int-keycloak-net >/dev/null 2>&1 || true; rm -rf "$dir"; }
trap cleanup EXIT
# Use a separate container network, temporary database and generated TLS key.
chmod 755 "$dir"
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj '/CN=auth.fdw.localhost' -addext 'subjectAltName=DNS:auth.fdw.localhost' -keyout "$dir/tls.key" -out "$dir/tls.crt" >/dev/null 2>&1
chmod 644 "$dir/tls.key" "$dir/tls.crt"
node --input-type=module - "$dir" <<'JS'
import {randomBytes} from 'node:crypto';import {writeFileSync} from 'node:fs';import {join} from 'node:path';
const d=process.argv[2],secret=()=>randomBytes(32).toString('hex'),admin=secret(),pg=secret(),secrets={A01:secret(),A07:secret()};
const ids={A01:'geox-runtime-integration-a01',A07:'geox-runtime-integration-a07'};
writeFileSync(join(d,'fdw-local-realm.json'),JSON.stringify({realm:'fdw-local',enabled:true,sslRequired:'all',accessTokenLifespan:120,clients:Object.entries(ids).map(([k,clientId])=>({clientId,enabled:true,protocol:'openid-connect',publicClient:false,clientAuthenticatorType:'client-secret',secret:secrets[k],serviceAccountsEnabled:true,standardFlowEnabled:false,directAccessGrantsEnabled:false}))}));
writeFileSync(join(d,'config.json'),JSON.stringify({ca:join(d,'tls.crt'),admin,secrets}),{mode:0o600});
writeFileSync(join(d,'pg.env'),'POSTGRES_DB=keycloak\nPOSTGRES_USER=keycloak\nPOSTGRES_PASSWORD='+pg+'\n',{mode:0o600});
writeFileSync(join(d,'kc.env'),'KC_BOOTSTRAP_ADMIN_USERNAME=integration-admin\nKC_BOOTSTRAP_ADMIN_PASSWORD='+admin+'\nKC_DB_PASSWORD='+pg+'\n',{mode:0o600});
JS
docker network create geox-int-keycloak-net >/dev/null
docker run -d --name geox-int-keycloak-pg --network geox-int-keycloak-net --env-file "$dir/pg.env" postgres:18.6 >/dev/null
for i in $(seq 1 60); do if docker exec geox-int-keycloak-pg pg_isready -U keycloak -d keycloak >/dev/null 2>&1; then break; fi; sleep 1; done
docker exec geox-int-keycloak-pg pg_isready -U keycloak -d keycloak >/dev/null
docker run -d --name geox-int-keycloak --network geox-int-keycloak-net -p 127.0.0.1:18443:8443 --env-file "$dir/kc.env" -v "$dir/tls.key:/opt/keycloak/conf/tls.key:ro" -v "$dir/tls.crt:/opt/keycloak/conf/tls.crt:ro" -v "$dir/fdw-local-realm.json:/opt/keycloak/data/import/fdw-local-realm.json:ro" quay.io/keycloak/keycloak:26.8.2 start --import-realm --hostname=https://auth.fdw.localhost:18443 --https-certificate-file=/opt/keycloak/conf/tls.crt --https-certificate-key-file=/opt/keycloak/conf/tls.key --http-enabled=false --db=postgres --db-url=jdbc:postgresql://geox-int-keycloak-pg:5432/keycloak --db-username=keycloak >/dev/null
ready=0
for i in $(seq 1 120); do if curl -fsS --noproxy '*' --cacert "$dir/tls.crt" --resolve auth.fdw.localhost:18443:127.0.0.1 https://auth.fdw.localhost:18443/realms/fdw-local/.well-known/openid-configuration >/dev/null 2>&1; then ready=1; break; fi; sleep 2; done
[[ "$ready" == 1 ]] || { echo HOLD_ISOLATED_KEYCLOAK_NOT_READY; exit 1; }
echo ISOLATED_KEYCLOAK_26_8_2_TLS_READY
node scripts/product/e2e01/adr-formal-keycloak-integration.mjs "$dir/config.json"
for round in 1 2; do
  echo "REAL_SERVICE_NATIVE_BUSINESS_ROUND=$round"
  GEOX_ISOLATED_KEYCLOAK_CONFIG="$dir/config.json" bash scripts/acceptance/p6-bc-native-commands.sh --a07-joint-test-only
done
