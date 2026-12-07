#!/usr/bin/env bash
# Disable older per-release runtime logins only after the new Render release is healthy.
set -euo pipefail

: "${STAGING_DATABASE_URL:?STAGING_DATABASE_URL is required}"
: "${STAGING_PGSSLROOTCERT_PEM:?STAGING_PGSSLROOTCERT_PEM is required}"
: "${CURRENT_RUNTIME_ROLE:?CURRENT_RUNTIME_ROLE is required}"

if ! command -v psql >/dev/null 2>&1; then
  sudo apt-get update -qq
  sudo apt-get install -y postgresql-client
fi

umask 077
SSL_DIR="$(mktemp -d)"
trap 'rm -rf "$SSL_DIR"' EXIT
SSL_FILE="$SSL_DIR/staging-ca.pem"
printf '%s\n' "$STAGING_PGSSLROOTCERT_PEM" > "$SSL_FILE"

mapfile -t DB_PARTS < <(node <<'NODE'
const url = new URL(process.env.STAGING_DATABASE_URL);
if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
  throw new Error('STAGING_DATABASE_URL must be a PostgreSQL URL.');
}
const values = [
  url.hostname,
  url.port || '5432',
  decodeURIComponent(url.pathname.replace(/^\//, '')),
  decodeURIComponent(url.username),
  decodeURIComponent(url.password),
];
if (values.some((value) => !value)) throw new Error('Staging database URL is incomplete.');
for (const value of values) process.stdout.write(Buffer.from(value).toString('base64') + '\n');
NODE
)
if [[ "${#DB_PARTS[@]}" -ne 5 ]]; then
  echo "Could not safely parse the staging database connection settings."
  exit 1
fi

decode_part() { printf '%s' "$1" | base64 --decode; }
export PGHOST="$(decode_part "${DB_PARTS[0]}")"
export PGPORT="$(decode_part "${DB_PARTS[1]}")"
export PGDATABASE="$(decode_part "${DB_PARTS[2]}")"
export PGUSER="$(decode_part "${DB_PARTS[3]}")"
export PGPASSWORD="$(decode_part "${DB_PARTS[4]}")"
export PGSSLMODE=verify-full
export PGCONNECT_TIMEOUT=15
export PGSSLROOTCERT="$SSL_FILE"

psql -X -v ON_ERROR_STOP=1 -v current_runtime_role="$CURRENT_RUNTIME_ROLE" <<'SQL'
SELECT format('ALTER ROLE %I NOLOGIN', rolname)
FROM pg_roles
WHERE left(rolname, 7) = 'scs_rt_'
  AND rolname <> :'current_runtime_role'
  AND rolcanlogin
\gexec

SELECT format('REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM %I', rolname)
FROM pg_roles
WHERE left(rolname, 7) = 'scs_rt_'
  AND rolname <> :'current_runtime_role'
\gexec

SELECT format('REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM %I', rolname)
FROM pg_roles
WHERE left(rolname, 7) = 'scs_rt_'
  AND rolname <> :'current_runtime_role'
\gexec

SELECT format('REVOKE EXECUTE ON FUNCTION %s FROM %I', p.oid::regprocedure, old_role.rolname)
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
CROSS JOIN pg_roles old_role
WHERE n.nspname = 'public'
  AND p.proowner = (SELECT oid FROM pg_roles WHERE rolname = 'postgres')
  AND NOT p.prosecdef
  AND left(old_role.rolname, 7) = 'scs_rt_'
  AND old_role.rolname <> :'current_runtime_role'
\gexec

SELECT format('REVOKE USAGE ON SCHEMA public, extensions FROM %I', rolname)
FROM pg_roles
WHERE left(rolname, 7) = 'scs_rt_'
  AND rolname <> :'current_runtime_role'
\gexec

SELECT format('REVOKE CONNECT ON DATABASE %I FROM %I', current_database(), rolname)
FROM pg_roles
WHERE left(rolname, 7) = 'scs_rt_'
  AND rolname <> :'current_runtime_role'
\gexec

SELECT format(
  'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL PRIVILEGES ON TABLES FROM %I',
  rolname
)
FROM pg_roles
WHERE left(rolname, 7) = 'scs_rt_'
  AND rolname <> :'current_runtime_role'
\gexec

SELECT format(
  'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL PRIVILEGES ON SEQUENCES FROM %I',
  rolname
)
FROM pg_roles
WHERE left(rolname, 7) = 'scs_rt_'
  AND rolname <> :'current_runtime_role'
\gexec
SQL

echo "Previous staging runtime logins disabled."
