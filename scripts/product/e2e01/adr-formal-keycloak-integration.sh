#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "${GITHUB_EVENT_NAME:-}" == pull_request ]]
export GEOX_RUNTIME_INTEGRATION_TEST_ONLY=1
if [[ "${GEOX_ACTUAL_ISOLATED_MANAGER:-}" == 1 ]]; then
  [[ "${GITHUB_REPOSITORY:-}" == liyongshang44-max/farm-decision-workspace && "${P6_TEST_ONLY:-}" == 1 &&
     "${GEOX_REAL_MANAGER_INTEGRATION:-}" == 1 && "${GEOX_CUSTOMER_ADR_OIDC_INTEGRATION:-}" != 1 &&
     -n "${GEOX_TEST_PRODUCT_BOOTSTRAP_URL:-}" && -n "${FDW_ORIGINAL_SOURCE:-}" &&
     -n "${FDW_NATIVE_SOURCE:-}" && -n "${ADR_NATIVE_SOURCE:-}" ]]
fi
native_keycloak=${GEOX_ACTUAL_NATIVE_KEYCLOAK:-0}
[[ "$native_keycloak" == 0 || "$native_keycloak" == 1 ]]
if [[ "$native_keycloak" == 1 ]]; then
  [[ "${GEOX_ACTUAL_ISOLATED_MANAGER:-}" == 1 ]]
fi
native_kc_pid=
dir=$(mktemp -d)
cleanup(){ if [[ -n "$native_kc_pid" ]]; then kill -TERM "$native_kc_pid" 2>/dev/null || true; for _ in 1 2 3 4 5; do kill -0 "$native_kc_pid" 2>/dev/null || break; sleep 1; done; kill -KILL "$native_kc_pid" 2>/dev/null || true; wait "$native_kc_pid" 2>/dev/null || true; fi; docker rm -f geox-int-keycloak geox-int-keycloak-pg >/dev/null 2>&1 || true; docker network rm geox-int-keycloak-net >/dev/null 2>&1 || true; rm -rf "$dir"; }
trap cleanup EXIT
# Use a separate container network, temporary database and generated TLS key.
chmod 755 "$dir"
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj '/CN=auth.fdw.localhost' -addext 'subjectAltName=DNS:auth.fdw.localhost' -keyout "$dir/tls.key" -out "$dir/tls.crt" >/dev/null 2>&1
chmod 644 "$dir/tls.key" "$dir/tls.crt"
node --input-type=module - "$dir" <<'JS'
import {randomBytes} from 'node:crypto';import {writeFileSync} from 'node:fs';import {join} from 'node:path';
const d=process.argv[2],secret=()=>randomBytes(32).toString('hex'),admin=secret(),pg=secret(),secrets={A01:secret(),A07:secret()};
const ids={A01:'geox-runtime-integration-a01',A07:'geox-runtime-integration-a07'};
const managerTest=process.env.GEOX_REAL_MANAGER_INTEGRATION==='1';
if(managerTest&&process.env.GITHUB_REPOSITORY!=='liyongshang44-max/farm-decision-workspace')throw Error('PRIVATE_FDW_CI_REQUIRED');
const site={clientId:'fdw-site',secret:secret(),username:'fdw-integration-manager',password:secret()};
const mapper=(name,protocolMapper,config)=>({name,protocol:'openid-connect',protocolMapper,config});
const siteClient={clientId:site.clientId,secret:site.secret,enabled:true,protocol:'openid-connect',publicClient:false,clientAuthenticatorType:'client-secret',standardFlowEnabled:true,implicitFlowEnabled:false,directAccessGrantsEnabled:false,serviceAccountsEnabled:false,redirectUris:['http://127.0.0.1:14173/auth/callback'],webOrigins:['http://127.0.0.1:14173'],attributes:{'pkce.code.challenge.method':'S256','access.token.header.type.rfc9068':'true','post.logout.redirect.uris':'http://127.0.0.1:14173/auth/logged-out','access.token.lifespan':process.env.GEOX_T14_IDENTITY_JOINT==='1'?'60':'300'},protocolMappers:[
 mapper('fdw-human-only','oidc-hardcoded-claim-mapper',{'claim.name':'principal_kind','claim.value':'HUMAN','jsonType.label':'String','access.token.claim':'true','id.token.claim':'false'}),
 mapper('fdw-audience','oidc-audience-mapper',{'included.custom.audience':'fdw-business','access.token.claim':'true','id.token.claim':'false','introspection.token.claim':'true'}),
 mapper('fdw-self-introspection-audience','oidc-audience-mapper',{'included.client.audience':'fdw-site','access.token.claim':'true','id.token.claim':'false','introspection.token.claim':'true'}),
 mapper('fdw-live-groups','oidc-group-membership-mapper',{'claim.name':'groups','full.path':'true','userinfo.token.claim':'true','access.token.claim':'false','id.token.claim':'false'})
]};
writeFileSync(join(d,'fdw-local-realm.json'),JSON.stringify({realm:'fdw-local',enabled:true,sslRequired:'all',accessTokenLifespan:120,...(managerTest?{groups:[{name:'fdw-manager-a'}],users:[{username:site.username,enabled:true,emailVerified:true,email:'manager@example.invalid',firstName:'Integration',lastName:'Manager',groups:['/fdw-manager-a'],credentials:[{type:'password',value:site.password,temporary:false}]}]}:{}),clients:[...Object.entries(ids).map(([k,clientId])=>({clientId,enabled:true,protocol:'openid-connect',publicClient:false,clientAuthenticatorType:'client-secret',secret:secrets[k],serviceAccountsEnabled:true,standardFlowEnabled:false,directAccessGrantsEnabled:false})),...(managerTest?[siteClient]:[])]}));
writeFileSync(join(d,'config.json'),JSON.stringify({ca:join(d,'tls.crt'),admin,secrets,...(managerTest?{site}:{})}),{mode:0o600});
writeFileSync(join(d,'pg.env'),'POSTGRES_DB=keycloak\nPOSTGRES_USER=keycloak\nPOSTGRES_PASSWORD='+pg+'\n',{mode:0o600});
writeFileSync(join(d,'kc.env'),'KC_BOOTSTRAP_ADMIN_USERNAME=integration-admin\nKC_BOOTSTRAP_ADMIN_PASSWORD='+admin+'\nKC_DB_PASSWORD='+pg+'\n',{mode:0o600});
JS
docker network create geox-int-keycloak-net >/dev/null
if [[ "$native_keycloak" == 1 ]]; then
  docker run -d --name geox-int-keycloak-pg --network geox-int-keycloak-net -p 127.0.0.1:15436:5432 --env-file "$dir/pg.env" postgres:18.6 >/dev/null
else
  docker run -d --name geox-int-keycloak-pg --network geox-int-keycloak-net --env-file "$dir/pg.env" postgres:18.6 >/dev/null
fi
# The initialization server listens on a Unix socket before the final TCP
# server starts. Do not mistake that temporary server for Keycloak readiness.
pg_ready=0
for i in $(seq 1 60); do
  if docker exec geox-int-keycloak-pg pg_isready -h 127.0.0.1 -U keycloak -d keycloak >/dev/null 2>&1; then
    pg_ready=1
    break
  fi
  sleep 1
done
if [[ "$pg_ready" != 1 ]]; then
  echo HOLD_ISOLATED_KEYCLOAK_PG_TCP_NOT_READY >&2
  docker inspect --format 'PG_CONTAINER_STATUS={{.State.Status}} PG_EXIT_CODE={{.State.ExitCode}}' geox-int-keycloak-pg >&2
  exit 1
fi
echo ISOLATED_KEYCLOAK_PG_TCP_READY
if [[ "$native_keycloak" == 1 ]]; then
  # Check the host's published loopback port, not just Docker-internal readiness.
  timeout 3 bash -c ': > /dev/tcp/127.0.0.1/15436' 2>/dev/null || { echo HOLD_ISOLATED_KEYCLOAK_PG_LOOPBACK_NOT_READY; exit 1; }
  # Official public release asset. No GitHub credentials are sent.
  curl -fsSL --proto '=https' --proto-redir '=https' --max-time 180     'https://github.com/keycloak/keycloak/releases/download/26.8.2/keycloak-26.8.2.tar.gz' -o "$dir/keycloak.tar.gz"
  printf '%s  %s\n' 'dd124787283918bc597628887168333465ee2a811a389e0003569e52be7e487f' "$dir/keycloak.tar.gz" | sha256sum -c --status
  tar -xzf "$dir/keycloak.tar.gz" -C "$dir"
  native_home="$dir/keycloak-26.8.2"
  mkdir -p "$native_home/data/import"
  install -m 0600 "$dir/fdw-local-realm.json" "$native_home/data/import/fdw-local-realm.json"
  (
    set +x
    set -a
    source "$dir/kc.env"
    set +a
    exec "$native_home/bin/kc.sh" start --import-realm --cache=local --hostname=https://auth.fdw.localhost:18443       --http-host=127.0.0.1 --https-port=18443       --https-certificate-file="$dir/tls.crt" --https-certificate-key-file="$dir/tls.key" --http-enabled=false       --db=postgres --db-url=jdbc:postgresql://127.0.0.1:15436/keycloak --db-username=keycloak
  ) >"$dir/native-keycloak.log" 2>&1 &
  native_kc_pid=$!
  echo ISOLATED_KEYCLOAK_OFFICIAL_NATIVE_STARTED
else
  docker run -d --name geox-int-keycloak --network geox-int-keycloak-net -p 127.0.0.1:18443:8443 --env-file "$dir/kc.env" -v "$dir/tls.key:/opt/keycloak/conf/tls.key:ro" -v "$dir/tls.crt:/opt/keycloak/conf/tls.crt:ro" -v "$dir/fdw-local-realm.json:/opt/keycloak/data/import/fdw-local-realm.json:ro" quay.io/keycloak/keycloak:26.8.2 start --import-realm --hostname=https://auth.fdw.localhost:18443 --https-certificate-file=/opt/keycloak/conf/tls.crt --https-certificate-key-file=/opt/keycloak/conf/tls.key --http-enabled=false --db=postgres --db-url=jdbc:postgresql://geox-int-keycloak-pg:5432/keycloak --db-username=keycloak >/dev/null
fi
ready=0
curl_status=0
for i in $(seq 1 120); do
  if curl -fsS --noproxy '*' --cacert "$dir/tls.crt" --resolve auth.fdw.localhost:18443:127.0.0.1 https://auth.fdw.localhost:18443/realms/fdw-local/.well-known/openid-configuration >/dev/null 2>&1; then
    ready=1
    break
  else
    curl_status=$?
  fi
  sleep 2
done
if [[ "$ready" != 1 ]]; then
  case "$curl_status" in
    7) probe=TCP ;;
    28) probe=TIMEOUT ;;
    22) probe=HTTP ;;
    35|51|53|54|58|59|60|64|66|77|80|82|83|90|91|98) probe=TLS ;;
    *) probe=OTHER ;;
  esac
  echo HOLD_ISOLATED_KEYCLOAK_NOT_READY
  printf 'HOLD_ISOLATED_KEYCLOAK_PROBE_%s\n' "$probe"
  if [[ "$native_keycloak" == 1 ]]; then
    if kill -0 "$native_kc_pid" 2>/dev/null; then
      echo HOLD_ISOLATED_KEYCLOAK_DIAG_NATIVE_RUNNING
    else
      native_exit=0
      wait "$native_kc_pid" || native_exit=$?
      native_kc_pid=
      printf 'HOLD_ISOLATED_KEYCLOAK_DIAG_NATIVE_EXIT_%s\n' "$native_exit"
    fi
    services=(IDP_PG:geox-int-keycloak-pg)
  else
    services=(KC:geox-int-keycloak IDP_PG:geox-int-keycloak-pg)
  fi
  for entry in "${services[@]}"; do
    label=${entry%%:*}
    service=${entry#*:}
    report=$(docker inspect --format '{{.State.Status}} {{.State.ExitCode}} {{.State.OOMKilled}}' "$service" 2>/dev/null) || report=''
    if [[ "$report" =~ ^(created|running|paused|restarting|removing|exited|dead)\ ([0-9]{1,3})\ (true|false)$ ]]; then
      state=${BASH_REMATCH[1]}; status_code=${BASH_REMATCH[2]}; oom=${BASH_REMATCH[3]}
      printf 'HOLD_ISOLATED_KEYCLOAK_DIAG_%s_%s_EXIT_%s_OOM_%s\n' "$label" "${state^^}" "$status_code" "${oom^^}"
    else
      printf 'HOLD_ISOLATED_KEYCLOAK_DIAG_%s_UNAVAILABLE\n' "$label"
    fi
  done
  exit 1
fi
echo ISOLATED_KEYCLOAK_26_8_2_TLS_READY
# Trust only this disposable runner's test CA. Never disable browser or Node TLS.
if [[ "${GEOX_REAL_MANAGER_INTEGRATION:-}" == 1 ]]; then
  [[ "${GITHUB_REPOSITORY:-}" == liyongshang44-max/farm-decision-workspace ]]
  if ! command -v certutil >/dev/null; then sudo apt-get update -qq && sudo apt-get install -y -qq libnss3-tools; fi
  mkdir -p "$HOME/.pki/nssdb"
  if [[ ! -f "$HOME/.pki/nssdb/cert9.db" ]]; then certutil -N -d "sql:$HOME/.pki/nssdb" --empty-password; fi
  certutil -A -d "sql:$HOME/.pki/nssdb" -n geox-runtime-isolated-keycloak -t "C,," -i "$dir/tls.crt"
  printf '127.0.0.1 auth.fdw.localhost\n' | sudo tee -a /etc/hosts >/dev/null
  export NODE_EXTRA_CA_CERTS="$dir/tls.crt"
fi
node scripts/product/e2e01/adr-formal-keycloak-integration.mjs "$dir/config.json"
if [[ "${GEOX_ACTUAL_ISOLATED_MANAGER:-}" == 1 ]]; then
  pnpm exec tsx scripts/product/e2e01/customer-adr-real-manager-launch.fixture.mjs "$dir/config.json"
  exit 0
fi
if [[ "${FOP_B1_NATIVE_TEST_ONLY:-}" == 1 ]]; then
  [[ "${GITHUB_REPOSITORY:-}" == liyongshang44-max/farm-decision-workspace && "${GITHUB_HEAD_REF:-}" == acceptance/fop01b-native-b1-private ]]
  GEOX_ISOLATED_KEYCLOAK_CONFIG="$dir/config.json" bash scripts/acceptance/p6-bc-native-commands.sh --fop-b1-native-test-only
  exit 0
fi
rounds='1 2'
if [[ "${GEOX_T14_IDENTITY_JOINT:-}" == 1 ]]; then [[ "${GEOX_REAL_MANAGER_INTEGRATION:-}" == 1 && -n "${P6_KNMI_HISTORY_SOURCE:-}" && -n "${P6_PDOK_GEOMETRY:-}" ]]; rounds='1'; fi
for round in $rounds; do
  echo "REAL_SERVICE_NATIVE_BUSINESS_ROUND=$round"
  GEOX_ISOLATED_KEYCLOAK_CONFIG="$dir/config.json" bash scripts/acceptance/p6-bc-native-commands.sh --a07-joint-test-only
done
