import { describe, expect, it } from 'vitest';
import { assertConnectedRuntimeDatabaseTarget, resolveRuntimeDatabaseTarget } from '../../../common/database/runtime-database-target';

describe('runtime database target guard', () => {
  it('does not apply the local-only policy to production-like runtimes', () => {
    expect(resolveRuntimeDatabaseTarget('production', 'postgres://user:pw@db.example/scs_stage', {})).toBeNull();
    expect(resolveRuntimeDatabaseTarget('staging', 'postgres://user:pw@db.example/scs_stage', {})).toBeNull();
  });

  it('requires an explicitly named and confirmed local development database', () => {
    const env = {
      SCS_ENVIRONMENT: 'development',
      SCS_LOCAL_DATABASE_CONFIRM: 'true',
      SCS_LOCAL_DATABASE: 'scs_platform',
      SCS_LOCAL_DATABASE_ROLE: 'scs',
    } as NodeJS.ProcessEnv;

    expect(resolveRuntimeDatabaseTarget(
      'development',
      'postgres://scs:pw@localhost:5432/scs_platform',
      env,
    )).toMatchObject({
      purpose: 'migration',
      environment: 'development',
      expectedDatabase: 'scs_platform',
      expectedRole: 'scs',
    });
  });

  it('rejects a host query override even when the URL authority is loopback', () => {
    const env = {
      SCS_ENVIRONMENT: 'development',
      SCS_LOCAL_DATABASE_CONFIRM: 'true',
      SCS_LOCAL_DATABASE: 'scs_platform',
      SCS_LOCAL_DATABASE_ROLE: 'scs',
    } as NodeJS.ProcessEnv;

    expect(() => resolveRuntimeDatabaseTarget(
      'development',
      'postgres://scs:pw@localhost:5432/scs_platform?host=staging.example',
      env,
    )).toThrow('host query overrides');
  });

  it('rejects a remote database URL before a runtime pool can be created', () => {
    const env = {
      SCS_ENVIRONMENT: 'development',
      SCS_LOCAL_DATABASE_CONFIRM: 'true',
      SCS_LOCAL_DATABASE: 'scs_platform',
      SCS_LOCAL_DATABASE_ROLE: 'scs',
    } as NodeJS.ProcessEnv;

    expect(() => resolveRuntimeDatabaseTarget(
      'development',
      'postgres://scs:pw@staging.example:5432/scs_platform',
      env,
    )).toThrow('loopback');
  });

  it('requires the SCS environment to match the effective NODE_ENV', () => {
    const env = {
      SCS_ENVIRONMENT: 'development',
      SCS_LOCAL_DATABASE_CONFIRM: 'true',
      SCS_LOCAL_DATABASE: 'scs_platform',
      SCS_LOCAL_DATABASE_ROLE: 'scs',
    } as NodeJS.ProcessEnv;

    expect(() => resolveRuntimeDatabaseTarget(
      'test',
      'postgres://scs:pw@localhost:5432/scs_platform',
      env,
    )).toThrow('must match the effective NODE_ENV');
  });

  it('requires the explicit disposable test target and allows only loopback', () => {
    const env = {
      SCS_ENVIRONMENT: 'test',
      SCS_TEST_DATABASE_CONFIRM: 'true',
      SCS_TEST_DATABASE: 'scs_test',
      SCS_TEST_DATABASE_ROLE: 'scs_test_role',
    } as NodeJS.ProcessEnv;

    expect(resolveRuntimeDatabaseTarget(
      'test',
      'postgres://scs_test_role:pw@127.0.0.1:5432/scs_test',
      env,
    )).toMatchObject({
      purpose: 'migration',
      environment: 'test',
      expectedDatabase: 'scs_test',
      expectedRole: 'scs_test_role',
    });
    expect(() => resolveRuntimeDatabaseTarget(
      'test',
      'postgres://scs_test_role:pw@staging.example:5432/scs_test',
      env,
    )).toThrow('loopback');
  });

  it('rejects a mismatched database path even when the host is local', () => {
    const env = {
      SCS_ENVIRONMENT: 'development',
      SCS_LOCAL_DATABASE_CONFIRM: 'true',
      SCS_LOCAL_DATABASE: 'scs_platform',
      SCS_LOCAL_DATABASE_ROLE: 'scs',
    } as NodeJS.ProcessEnv;

    expect(() => resolveRuntimeDatabaseTarget(
      'development',
      'postgres://scs:pw@localhost:5432/other_database',
      env,
    )).toThrow('database path');
  });

  it('verifies the connected database and both session/effective roles', async () => {
    const policy = {
      purpose: 'migration' as const,
      environment: 'test' as const,
      expectedDatabase: 'scs_test',
      expectedRole: 'scs_test_role',
    };
    const client = {
      query: async () => ({
        rows: [{ current_database: 'scs_test', session_user: 'scs_test_role', current_user: 'scs_test_role' }],
      }),
    };
    await expect(assertConnectedRuntimeDatabaseTarget(client as never, policy)).resolves.toBeUndefined();

    const wrongDatabase = {
      query: async () => ({
        rows: [{ current_database: 'staging', session_user: 'scs_test_role', current_user: 'scs_test_role' }],
      }),
    };
    await expect(assertConnectedRuntimeDatabaseTarget(wrongDatabase as never, policy)).rejects.toThrow('database');

    const wrongRole = {
      query: async () => ({
        rows: [{ current_database: 'scs_test', session_user: 'scs_test_role', current_user: 'postgres' }],
      }),
    };
    await expect(assertConnectedRuntimeDatabaseTarget(wrongRole as never, policy)).rejects.toThrow('role');
  });
});
