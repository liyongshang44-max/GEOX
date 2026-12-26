#!/usr/bin/env bash
# TEST_ONLY: real PostgreSQL dump/restore with a local Docker CLI transport fixture.
# No running Docker daemon, real container ID or database endpoint can be supplied.
set -euo pipefail
: "${GEOX_TEST_PG_SERVER_BIN:?set to a local PostgreSQL 17.12 server bin directory}"
: "${GEOX_TEST_PG_CLIENT_BIN:?set to a local PostgreSQL 17.12 client bin directory}"
: "${GEOX_TEST_PWSH:?set to a local PowerShell executable}"
repo=$(cd "$(dirname "$0")/../../.." && pwd)
server=$GEOX_TEST_PG_SERVER_BIN; client=$GEOX_TEST_PG_CLIENT_BIN; pwsh=$GEOX_TEST_PWSH
[[ $server = /* && $client = /* && $pwsh = /* ]]
"$server/postgres" --version | grep -Eq '^postgres \(PostgreSQL\) 17\.12'
"$client/pg_restore" --version | grep -Eq '^pg_restore \(PostgreSQL\) 17\.12'
fixture=$(mktemp -d)
cleanup() {
  if [[ -e "$fixture/pg/postmaster.pid" ]]; then "$server/pg_ctl" -D "$fixture/pg" -w -m fast stop >/dev/null || return 1; fi
  rm -rf -- "$fixture"
}
trap cleanup EXIT
export FIXTURE_ROOT="$fixture" FIXTURE_PG_CLIENT="$client"
unset PGSERVICE PGSERVICEFILE PGDATABASE PGUSER PGPASSFILE PGOPTIONS PGHOSTADDR
export PGHOST=127.0.0.1 PGPORT
PGPORT=$(python3 - <<'PY'
import socket
with socket.socket() as s:
    s.bind(('127.0.0.1', 0))
    print(s.getsockname()[1])
PY
)
PGPASSWORD=$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')
export PGPASSWORD
printf '%s\n' "$PGPASSWORD" > "$fixture/password"
"$server/initdb" -D "$fixture/pg" --auth=scram-sha-256 --pwfile="$fixture/password" --no-locale -U geox_fixture >"$fixture/init.log"
rm -- "$fixture/password"
"$server/pg_ctl" -D "$fixture/pg" -l "$fixture/pg.log" -o "-h 127.0.0.1 -p $PGPORT -c unix_socket_directories='' -c shared_buffers=32MB" -w start >/dev/null

mkdir -p "$fixture/bin" "$fixture/container" "$fixture/home"/{cache,config,data}
cat >"$fixture/bin/docker" <<'PY'
#!/usr/bin/env python3
import os, re, shutil, subprocess, sys
from pathlib import Path
root = Path(os.environ['FIXTURE_ROOT']) / 'container'
pg = Path(os.environ['FIXTURE_PG_CLIENT'])
cid = 'e' * 64
def local_path(p):
    assert re.fullmatch(r'/tmp/geox-(?:restore|backup)-[a-f0-9]{32}(/archive\.dump)?', p)
    return str(root / p.split('/', 2)[2])
args = sys.argv[1:]
if args == ['inspect', '--format', '{{.Id}} {{.State.Running}}', '--', 'fixture-container']:
    print(cid + ' true')
elif args[0] == 'cp' and args[2].startswith(cid + ':'):
    staged = Path(local_path(args[2].split(':', 1)[1]))
    shutil.copyfile(args[1], staged)
    if os.environ.get('FIXTURE_CORRUPT_RESTORE_COPY') == '1':
        with staged.open('ab') as file:
            file.write(b'fixture restore transport mismatch')
elif args[0] == 'cp' and args[1].startswith(cid + ':'):
    dest = Path(args[2])
    assert dest.parent == root.parent
    shutil.copyfile(local_path(args[1].split(':', 1)[1]), dest)
    if os.environ.get('FIXTURE_CORRUPT_COPY') == '1':
        with dest.open('ab') as file:
            file.write(b'fixture transport mismatch')
elif args[:2] == ['exec', cid]:
    cmd, *rest = args[2:]
    if cmd == 'mkdir' and rest[:3] == ['-m', '0700', '--']:
        Path(local_path(rest[-1])).mkdir(mode=0o700)
    elif cmd == 'rm' and rest[:2] == ['-rf', '--']:
        shutil.rmtree(local_path(rest[-1]))
    elif cmd == 'sha256sum' and rest[0] == '--':
        from hashlib import sha256
        data = Path(local_path(rest[1])).read_bytes()
        print(sha256(data).hexdigest() + '  ' + rest[1])
    elif cmd in ('pg_restore', 'pg_dump', 'createdb'):
        rest = [local_path(a) if a.startswith(('/tmp/geox-restore-', '/tmp/geox-backup-'))
                else '--file=' + local_path(a.removeprefix('--file='))
                if a.startswith('--file=/tmp/geox-backup-') else a for a in rest]
        sys.exit(subprocess.run([str(pg / cmd), *rest]).returncode)
    else:
        sys.exit('Unexpected fixture operation')
else:
    sys.exit('Unexpected container selector')
PY
chmod u+x "$fixture/bin/docker"
export PATH="$fixture/bin:$PATH" HOME="$fixture/home" XDG_CACHE_HOME="$fixture/home/cache" XDG_CONFIG_HOME="$fixture/home/config" XDG_DATA_HOME="$fixture/home/data" POWERSHELL_TELEMETRY_OPTOUT=1

psql_local() { "$client/psql" -X -U geox_fixture -v ON_ERROR_STOP=1 "$@"; }
psql_local -d postgres -c 'CREATE ROLE limited LOGIN' >/dev/null
psql_local -d postgres -v pw="$PGPASSWORD" <<'SQL' >/dev/null
ALTER ROLE limited PASSWORD :'pw';
CREATE DATABASE source_fixture;
CREATE DATABASE target_fixture;
CREATE DATABASE rollback_fixture;
SQL
for spec in source_fixture:new_plan target_fixture:old_plan rollback_fixture:old_plan; do
  db=${spec%:*}; value=${spec#*:}
  psql_local -d "$db" -c "CREATE TABLE manager_plan(label text NOT NULL); INSERT INTO manager_plan VALUES ('$value')" >/dev/null
done
psql_local -d rollback_fixture -c 'ALTER TABLE manager_plan OWNER TO limited; REVOKE CREATE ON SCHEMA public FROM PUBLIC, limited' >/dev/null
backup() {
  "$pwsh" -NoProfile -NonInteractive -File "$repo/backup_db.ps1" -RepoRoot "$fixture" -ContainerName fixture-container -DbUser geox_fixture "$@"
}
backup -OutputFile source.dump -DatabaseName source_fixture
before=$(sha256sum "$fixture/source.dump")
if backup -OutputFile source.dump -DatabaseName source_fixture >"$fixture/backup.log" 2>&1; then exit 1; fi
grep -q OUTPUT_ALREADY_EXISTS "$fixture/backup.log"
[[ $(sha256sum "$fixture/source.dump") == "$before" ]]
if backup -OutputFile missing.dump -DatabaseName does_not_exist >"$fixture/backup.log" 2>&1; then exit 1; fi
grep -q DUMP_FAILED "$fixture/backup.log"
[[ ! -e "$fixture/missing.dump" ]]
if FIXTURE_CORRUPT_COPY=1 backup -OutputFile mismatch.dump -DatabaseName source_fixture >"$fixture/backup.log" 2>&1; then exit 1; fi
grep -q COPY_VERIFICATION_FAILED "$fixture/backup.log"
[[ ! -e "$fixture/mismatch.dump" && $(sha256sum "$fixture/source.dump") == "$before" ]]
[[ -z $(find "$fixture" -maxdepth 1 -name '.geox-backup-stage-*' -print) ]]
echo 'PASS_TEST_ONLY_NATIVE_PG_BACKUP_VERIFIED_NO_OVERWRITE_AND_HASH_MISMATCH'
printf 'not an archive\n' > "$fixture/bad.dump"

restore() {
  "$pwsh" -NoProfile -NonInteractive -File "$repo/restore_db.ps1" -RepoRoot "$fixture" -ContainerName fixture-container "$@"
}
value() { psql_local -At -d "$1" -c 'SELECT label FROM manager_plan'; }
reject() { if restore "$@" >"$fixture/last.log" 2>&1; then echo 'Expected restore failure' >&2; return 1; fi; }

reject -DumpFile bad.dump -DatabaseName target_fixture -DbUser geox_fixture -CreateDb
grep -q ARCHIVE_CHECK_FAILED "$fixture/last.log"
[[ $(value target_fixture) == old_plan ]]
digest=${before%% *}
restore -DumpFile source.dump -DatabaseName preflight_only -DbUser geox_fixture -ExpectedSha256 "$digest" -VerifyOnly
[[ -z $(psql_local -At -d postgres -c "SELECT datname FROM pg_database WHERE datname='preflight_only'") ]]
[[ $(value target_fixture) == old_plan ]]
reject -DumpFile source.dump -DatabaseName preflight_only -DbUser geox_fixture -ExpectedSha256 "$(printf '%064d' 0)" -CreateDb
grep -q EXPECTED_HASH_MISMATCH "$fixture/last.log"
reject -DumpFile source.dump -DatabaseName preflight_only -DbUser geox_fixture -VerifyOnly -CreateDb
grep -q VERIFY_ONLY_CONFLICT "$fixture/last.log"
FIXTURE_CORRUPT_RESTORE_COPY=1 reject -DumpFile source.dump -DatabaseName preflight_only -DbUser geox_fixture -CreateDb
grep -q COPY_VERIFICATION_FAILED "$fixture/last.log"
archive_bytes=$(wc -c < "$fixture/source.dump")
for cut in 16 32 64 96 128; do
  head -c "$((archive_bytes-cut))" "$fixture/source.dump" > "$fixture/truncated.dump"
  if "$client/pg_restore" --list "$fixture/truncated.dump" >/dev/null 2>&1 &&
     ! "$client/pg_restore" --file=/dev/null "$fixture/truncated.dump" >/dev/null 2>&1; then break; fi
done
"$client/pg_restore" --list "$fixture/truncated.dump" >/dev/null
reject -DumpFile truncated.dump -DatabaseName preflight_only -DbUser geox_fixture -CreateDb
grep -q ARCHIVE_CONTENT_CHECK_FAILED "$fixture/last.log"
[[ -z $(psql_local -At -d postgres -c "SELECT datname FROM pg_database WHERE datname='preflight_only'") ]]
[[ $(value target_fixture) == old_plan ]]
echo 'PASS_TEST_ONLY_NATIVE_PG_RESTORE_PREFLIGHT_HASH_COPY_AND_TRUNCATED_BODY_NO_DB_CHANGE'
reject -DumpFile source.dump -DatabaseName target_fixture -DbUser geox_fixture -CreateDb
grep -q CREATE_NEW_ONLY_FAILED "$fixture/last.log"
[[ $(value target_fixture) == old_plan ]]
reject -DumpFile source.dump -DatabaseName rollback_fixture -DbUser limited
grep -qi 'permission denied for schema public' "$fixture/last.log"
grep -q RESTORE_TRANSACTION_FAILED "$fixture/last.log"
[[ $(value rollback_fixture) == old_plan ]]
restore -DumpFile source.dump -DatabaseName new_fixture -DbUser geox_fixture -CreateDb
[[ $(value new_fixture) == new_plan ]]
restore -DumpFile source.dump -DatabaseName target_fixture -DbUser geox_fixture
[[ $(value target_fixture) == new_plan && $(value rollback_fixture) == old_plan ]]
[[ -z $(ls -A "$fixture/container") ]]
echo 'PASS_TEST_ONLY_NATIVE_PG_RESTORE_BAD_DUMP_EXISTING_NEW_TRANSACTION_AND_READBACK'
