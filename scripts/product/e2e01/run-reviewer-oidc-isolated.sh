#!/usr/bin/env bash
set -euo pipefail
# Real disposable Keycloak, exact original FDW gateway and native ADR private
# runtime, no customer service or existing identity realm. Mandatory opt-in.
[[ "${GEOX_TEST_ONLY_NATIVE_REVIEWER:-}" == 1 ]] || exit 2
root=$(cd "$(dirname "$0")/../../.." && pwd)
tools=$(cd "${GEOX_ISOLATED_TOOLS:?}" && pwd)
cd "$root"
test -f "$tools/keycloak-dist/keycloak-26.8.2/version.txt"
grep -Fxq 'Keycloak - Version 26.8.2' "$tools/keycloak-dist/keycloak-26.8.2/version.txt"
node --input-type=module <<'JS'
import net from 'node:net';
for(const port of [18443,14173])await new Promise((ok,reject)=>{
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
certutil -A -d "sql:$d/browser-home/.pki/nssdb" -n geox-reviewer-fixture -t 'C,,' -i "$d/tls.crt"
node --input-type=module - "$d" <<'JS'
import {writeFileSync} from 'node:fs';import {join} from 'node:path';import {randomBytes} from 'node:crypto';
const d=process.argv[2],pwd=()=>randomBytes(24).toString('hex');
const secret={admin:pwd(),client:pwd(),manager:pwd(),reviewer:pwd(),foreign:pwd()};
writeFileSync(join(d,'secrets.json'),JSON.stringify(secret),{mode:0o600});
const subjects={manager:'11111111-1111-4111-8111-111111111111',reviewer:'22222222-2222-4222-8222-222222222222',foreign:'33333333-3333-4333-8333-333333333333'};
// Keycloak >=26.6.2 requires the introspecting client in access-token aud.
// Include the exact disposable client; never switch off audience validation.
writeFileSync(join(d,'kc/data/import/fdw-local-realm.json'),JSON.stringify({
 realm:'fdw-local',enabled:true,sslRequired:'all',registrationAllowed:false,accessTokenLifespan:300,
 groups:[{name:'fixture-manager'},{name:'fixture-reviewer'},{name:'fixture-other'}],
 users:Object.entries(subjects).map(([name,id])=>({id,username:name,enabled:true,email:name+'@fixture.invalid',emailVerified:true,firstName:'Isolated',lastName:name,groups:['/fixture-'+(name==='foreign'?'other':name)],credentials:[{type:'password',value:secret[name],temporary:false}]})),
 clients:[{clientId:'fdw-site',enabled:true,protocol:'openid-connect',publicClient:false,secret:secret.client,standardFlowEnabled:true,directAccessGrantsEnabled:false,
 redirectUris:['http://127.0.0.1:14173/auth/callback','http://127.0.0.1:14173/auth/logged-out'],webOrigins:['http://127.0.0.1:14173'],attributes:{'pkce.code.challenge.method':'S256','post.logout.redirect.uris':'http://127.0.0.1:14173/auth/logged-out'},protocolMappers:[{name:'fixture-introspection-audience',protocol:'openid-connect',protocolMapper:'oidc-audience-mapper',config:{'included.client.audience':'fdw-site','id.token.claim':'false','access.token.claim':'true'}},{name:'fdw-live-groups',protocol:'openid-connect',protocolMapper:'oidc-group-membership-mapper',config:{'claim.name':'groups','full.path':'true','userinfo.token.claim':'true','access.token.claim':'false','id.token.claim':'false'}}]}]
}),{mode:0o600});
writeFileSync(join(d,'dns.mjs'),`import dns from 'node:dns';import {syncBuiltinESMExports} from 'node:module';const lookup=dns.lookup;dns.lookup=function(host,options,cb){if(host==='auth.fdw.localhost'){if(typeof options==='function'){cb=options;options={}};const all=typeof options==='object'&&options.all;return queueMicrotask(()=>all?cb(null,[{address:'127.0.0.1',family:4}]):cb(null,'127.0.0.1',4))}return lookup.apply(this,arguments)};syncBuiltinESMExports();`);
JS
read_secret() { node -e 'process.stdout.write(require(process.argv[1])[process.argv[2]])' "$d/secrets.json" "$1"; }
export KC_BOOTSTRAP_ADMIN_USERNAME=integration-admin KC_BOOTSTRAP_ADMIN_PASSWORD="$(read_secret admin)"
"$d/kc/bin/kc.sh" start-dev --import-realm --hostname=https://auth.fdw.localhost:18443 --https-certificate-file="$d/tls.crt" --https-certificate-key-file="$d/tls.key" --https-port=18443 --http-enabled=false --http-host=127.0.0.1 >"$d/kc.log" 2>&1 & pid=$!
ready=0; for i in $(seq 1 180); do
 if curl -sfS --noproxy '*' --cacert "$d/tls.crt" --resolve auth.fdw.localhost:18443:127.0.0.1 https://auth.fdw.localhost:18443/realms/fdw-local/.well-known/openid-configuration >/dev/null 2>&1; then ready=1; break; fi
 if ! kill -0 "$pid" 2>/dev/null; then tail -15 "$d/kc.log"; exit 1;fi; sleep 1
done
test "$ready" = 1 || { tail -15 "$d/kc.log"; exit 1; }
echo ISOLATED_REVIEWER_KEYCLOAK_TLS_READY
c=$(cd "$tools" && node --input-type=module -e "import c from '@sparticuz/chromium'; console.log(await c.executablePath())")
HOME="$d/browser-home" NODE_EXTRA_CA_CERTS="$d/tls.crt" NODE_OPTIONS="--import=$d/dns.mjs" GEOX_TEST_REVIEWER_FIXTURE="$d" GEOX_TEST_CHROMIUM="$c" node --import tsx --test scripts/product/e2e01/customer-adr-reviewer-oidc.test.mjs
