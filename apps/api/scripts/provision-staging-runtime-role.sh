#!/usr/bin/env bash
# Provision an isolated, least-privilege API login for one guarded staging release.
# The role is versioned per workflow attempt so a failed deploy never invalidates
# the credential used by the currently healthy Render instance.
set -euo pipefail

: "${STAGING_DATABASE_URL:?STAGING_DATABASE_URL is required}"
: "${STAGING_PGSSLROOTCERT_PEM:?STAGING_PGSSLROOTCERT_PEM is required}"
: "${RENDER_API_KEY:?RENDER_API_KEY is required}"
: "${RENDER_SERVICE_ID:?RENDER_SERVICE_ID is required}"
: "${GITHUB_RUN_ID:?GITHUB_RUN_ID is required}"
: "${GITHUB_RUN_ATTEMPT:?GITHUB_RUN_ATTEMPT is required}"

if ! command -v psql >/dev/null 2>&1; then
  sudo apt-get update -qq
  sudo apt-get install -y postgresql-client
fi

umask 077
SSL_DIR="$(mktemp -d)"
RESPONSE_FILE="$(mktemp)"
cleanup() {
  rm -rf "$SSL_DIR"
  rm -f "$RESPONSE_FILE"
}
trap cleanup EXIT

SSL_FILE="$SSL_DIR/staging-ca.pem"
printf '%s\n' "$STAGING_PGSSLROOTCERT_PEM" > "$SSL_FILE"
if [[ ! -s "$SSL_FILE" ]]; then
  echo "Staging database CA bundle is empty."
  exit 1
fi

# Parse the existing staging migration URL without ever putting its password in
# a process argument or command output. libpq receives credentials via environment.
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
MIGRATION_PGUSER="$PGUSER"

RUNTIME_ROLE="scs_rt_${GITHUB_RUN_ID}_${GITHUB_RUN_ATTEMPT}"
if [[ ! "$RUNTIME_ROLE" =~ ^[a-z_][a-z0-9_]{0,62}$ ]]; then
  echo "Generated runtime role name is invalid."
  exit 1
fi

RUNTIME_PASSWORD="$(openssl rand -hex 32)"
echo "::add-mask::$RUNTIME_PASSWORD"

echo "Creating least-privilege runtime role and grants for this staging release."
psql -X -v ON_ERROR_STOP=1 -v runtime_role="$RUNTIME_ROLE" <<'SQL'
SELECT format('CREATE ROLE %I LOGIN', :'runtime_role')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'runtime_role')
\gexec

-- PostgreSQL CREATEROLE cannot alter the SUPERUSER attribute, even to NOSUPERUSER.
-- CREATE ROLE already defaults to NOSUPERUSER; the verifier below enforces that invariant.
ALTER ROLE :"runtime_role"
  LOGIN NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;

SELECT format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), :'runtime_role')
\gexec

GRANT USAGE ON SCHEMA public, extensions TO :"runtime_role";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO :"runtime_role";
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO :"runtime_role";

-- Migration bookkeeping is owned by the release runner, not the application API.
SELECT format('REVOKE ALL PRIVILEGES ON TABLE %s FROM %I', c.oid::regclass, :'runtime_role')
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('_migration_log', 'backfill_errors')
\gexec

-- The only current postgres-owned public helper is a non-SECURITY-DEFINER
-- normalization routine used by application search. Extension functions owned
-- by Supabase already expose their supported calls through PUBLIC EXECUTE.
SELECT format('GRANT EXECUTE ON FUNCTION %s TO %I', p.oid::regprocedure, :'runtime_role')
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proowner = (SELECT oid FROM pg_roles WHERE rolname = 'postgres')
  AND NOT p.prosecdef
\gexec

-- Migrations run as postgres. Give this runtime login the same bounded DML rights
-- on future public objects without transferring ownership or CREATE privileges.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"runtime_role";
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO :"runtime_role";
SQL

# psql's \password meta-command hashes the password client-side; plaintext is not
# embedded in ALTER ROLE SQL or sent as a SQL statement.
printf '%s\n%s\n' "$RUNTIME_PASSWORD" "$RUNTIME_PASSWORD" |
  psql -X -v ON_ERROR_STOP=1 -c "\\password $RUNTIME_ROLE" >/dev/null

# Supavisor's shared pooler requires role.project-ref; direct and dedicated
# pooler endpoints use the bare role name. Preserve the existing endpoint.
RUNTIME_PGUSER="$RUNTIME_ROLE"
if [[ "$PGHOST" == *.pooler.supabase.com ]]; then
  if [[ "$MIGRATION_PGUSER" != *.* ]]; then
    echo "Shared Supabase pooler username is missing its project-ref suffix."
    exit 1
  fi
  RUNTIME_PGUSER="$RUNTIME_ROLE.${MIGRATION_PGUSER#*.}"
fi

echo "Verifying the new role can connect and has only the required application grants."
ROLE_CHECK="$(
  PGUSER="$RUNTIME_PGUSER" PGPASSWORD="$RUNTIME_PASSWORD" psql -X -v ON_ERROR_STOP=1 -Atc "
    SELECT
      session_user = current_user
      AND r.rolcanlogin
      AND NOT r.rolsuper
      AND NOT r.rolcreatedb
      AND NOT r.rolcreaterole
      AND NOT r.rolbypassrls
      AND NOT r.rolreplication
      AND NOT r.rolinherit
      -- Supabase records an unavoidable, non-inheriting/non-settable ADMIN
      -- membership from postgres to each role it creates (granted by supabase_admin).
      -- Permit only that administrative edge; the runtime role must not itself be
      -- a member of another role or be granted to any other principal.
      AND NOT EXISTS (
        SELECT 1
        FROM pg_auth_members m
        JOIN pg_roles member_role ON member_role.oid = m.member
        JOIN pg_roles grantor_role ON grantor_role.oid = m.grantor
        WHERE m.member = r.oid
          OR (
            m.roleid = r.oid
            AND NOT (
              member_role.rolname = 'postgres'
              AND grantor_role.rolname = 'supabase_admin'
              AND m.admin_option
              AND NOT m.inherit_option
              AND NOT m.set_option
            )
          )
      )
      AND has_database_privilege(current_user, current_database(), 'CONNECT')
      AND NOT has_database_privilege(current_user, current_database(), 'CREATE')
      AND has_schema_privilege(current_user, 'public', 'USAGE')
      AND has_schema_privilege(current_user, 'extensions', 'USAGE')
      AND NOT has_schema_privilege(current_user, 'public', 'CREATE')
      AND NOT has_schema_privilege(current_user, 'extensions', 'CREATE')
      AND NOT COALESCE(has_table_privilege(current_user, to_regclass('public._migration_log'), 'SELECT'), false)
      AND NOT COALESCE(has_table_privilege(current_user, to_regclass('public.backfill_errors'), 'SELECT'), false)
      AND NOT EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind IN ('r', 'p')
          AND c.relowner = (SELECT oid FROM pg_roles WHERE rolname = current_user)
      )
      AND NOT EXISTS (
        SELECT 1 FROM pg_namespace n
        WHERE n.nspname = 'public'
          AND n.nspowner = (SELECT oid FROM pg_roles WHERE rolname = current_user)
      )
      AND NOT EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind IN ('r', 'p')
          AND c.relname NOT IN ('_migration_log', 'backfill_errors')
          AND NOT (
            has_table_privilege(current_user, c.oid, 'SELECT')
            AND has_table_privilege(current_user, c.oid, 'INSERT')
            AND has_table_privilege(current_user, c.oid, 'UPDATE')
            AND has_table_privilege(current_user, c.oid, 'DELETE')
          )
      )
      AND NOT EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind IN ('r', 'p')
          AND c.relname NOT IN ('_migration_log', 'backfill_errors')
          AND (
            has_table_privilege(current_user, c.oid, 'TRUNCATE')
            OR has_table_privilege(current_user, c.oid, 'REFERENCES')
            OR has_table_privilege(current_user, c.oid, 'TRIGGER')
          )
      )
      AND NOT EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind = 'S'
          AND NOT (
            has_sequence_privilege(current_user, c.oid, 'USAGE')
            AND has_sequence_privilege(current_user, c.oid, 'SELECT')
            AND NOT has_sequence_privilege(current_user, c.oid, 'UPDATE')
          )
      )
    FROM pg_roles r
    WHERE r.rolname = current_user
  "
)"
if [[ "$ROLE_CHECK" != "t" ]]; then
  echo "Runtime role privilege verification failed; refusing to update Render."
  exit 1
fi

update_render_variable() {
  local key="$1"
  local value="$2"
  local status
  # Serialize through stdin so the URL/password is not placed in curl or node argv.
  status="$(
    RENDER_ENV_VALUE="$value" node -e 'process.stdout.write(JSON.stringify({ value: process.env.RENDER_ENV_VALUE }))' |
      curl --silent --show-error --output "$RESPONSE_FILE" --write-out '%{http_code}' \
        --request PUT \
        "https://api.render.com/v1/services/$RENDER_SERVICE_ID/env-vars/$key" \
        --header "Authorization: Bearer $RENDER_API_KEY" \
        --header 'Content-Type: application/json' \
        --data-binary @-
  )"
  if [[ "$status" != "200" ]]; then
    echo "Render environment update failed for $key (HTTP $status); response suppressed."
    exit 1
  fi
}

# Build a runtime-only URL from the existing, working staging migration endpoint.
# This keeps its host, port, database, TLS options, and pooler routing while replacing
# the privileged postgres credentials. The API service will not retain the admin URL.
RUNTIME_DATABASE_URL="$(
  RUNTIME_ROLE="$RUNTIME_ROLE" RUNTIME_PASSWORD="$RUNTIME_PASSWORD" node <<'NODE'
const url = new URL(process.env.STAGING_DATABASE_URL);
const role = process.env.RUNTIME_ROLE;
const password = process.env.RUNTIME_PASSWORD;
const originalUser = decodeURIComponent(url.username);
if (!originalUser) throw new Error('Staging database URL has no username.');
if (url.hostname.toLowerCase().endsWith('.pooler.supabase.com')) {
  const projectRef = originalUser.split('.').slice(1).join('.');
  if (!projectRef) throw new Error('Shared pooler username has no project-ref suffix.');
  url.username = role + '.' + projectRef;
} else {
  url.username = role;
}
url.password = password;
process.stdout.write(url.toString());
NODE
)"
echo "::add-mask::$RUNTIME_DATABASE_URL"

# Replace only Render's existing DATABASE_URL. The admin credential remains in the
# staging GitHub Environment secret for migrations; it is no longer available to API
# runtime code. Other Render variables, including the existing CA file setting, remain.
update_render_variable "DATABASE_URL" "$RUNTIME_DATABASE_URL"

echo "Dedicated staging runtime identity provisioned, verified, and assigned to DATABASE_URL."
echo "runtime_role=$RUNTIME_ROLE" >> "$GITHUB_OUTPUT"
