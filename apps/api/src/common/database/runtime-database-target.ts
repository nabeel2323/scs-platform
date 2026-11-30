import {
  resolveDatabaseCliTarget,
  type DatabaseCliTargetPolicy,
} from '../../../infra/drizzle/cli-target-guard';

/**
 * The API automatically applies development/test migrations and RBAC seed data
 * during DatabaseService startup. Keep that write-capable runtime path on an
 * explicitly named local database; a remote staging URL must never become a
 * "development" connection merely because NODE_ENV was mis-set.
 */
export function resolveRuntimeDatabaseTarget(
  nodeEnv: string,
  connectionString: string,
  env: NodeJS.ProcessEnv = process.env,
): DatabaseCliTargetPolicy | null {
  const normalizedNodeEnv = nodeEnv.trim().toLowerCase();
  if (normalizedNodeEnv !== 'development' && normalizedNodeEnv !== 'test') {
    return null;
  }

  const policy = resolveDatabaseCliTarget('migration', connectionString, env);
  if (policy.environment !== normalizedNodeEnv) {
    throw new Error('SCS_ENVIRONMENT must match the effective NODE_ENV for local runtime database access.');
  }
  return policy;
}
