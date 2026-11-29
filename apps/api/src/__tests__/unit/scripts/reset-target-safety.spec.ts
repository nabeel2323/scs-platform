import { describe, expect, it } from 'vitest';
import { readResetAuthorization } from '../../../../infra/drizzle/reset-target-safety';

const baseEnv = {
  SCS_ENVIRONMENT: 'development',
  SCS_DB_RESET_DATABASE: 'scs_platform',
  SCS_DB_RESET_ROLE: 'scs_local_admin',
  SCS_DB_RESET_CONFIRM: 'DROP:development:scs_platform',
} as NodeJS.ProcessEnv;

describe('direct PostgreSQL reset target safety', () => {
  it('accepts an explicitly confirmed local development target with exact database and role', () => {
    expect(
      readResetAuthorization(
        'postgresql://scs:secret@localhost:5432/scs_platform',
        baseEnv,
      ),
    ).toEqual({
      environment: 'development',
      expectedDatabase: 'scs_platform',
      expectedRole: 'scs_local_admin',
    });
  });

  it('accepts an explicitly confirmed disposable test target', () => {
    expect(
      readResetAuthorization(
        'postgres://scs:secret@127.0.0.1:5432/scs_test',
        {
          ...baseEnv,
          SCS_ENVIRONMENT: 'test',
          SCS_DB_RESET_DATABASE: 'scs_test',
          SCS_DB_RESET_ROLE: 'scs_test_admin',
          SCS_DB_RESET_CONFIRM: 'DROP:test:scs_test',
        } as NodeJS.ProcessEnv,
      ),
    ).toMatchObject({ environment: 'test', expectedDatabase: 'scs_test', expectedRole: 'scs_test_admin' });
  });

  it('rejects staging and production regardless of approval tokens', () => {
    for (const environment of ['staging', 'production']) {
      expect(() =>
        readResetAuthorization('postgres://scs:secret@localhost:5432/scs_platform', {
          ...baseEnv,
          SCS_ENVIRONMENT: environment,
          SCS_STAGING_RESET_APPROVAL: 'I_APPROVE_STAGING_RESET:scs_platform',
        } as NodeJS.ProcessEnv),
      ).toThrow(/staging and production resets are prohibited/);
    }
  });

  it('rejects remote database hosts', () => {
    expect(() =>
      readResetAuthorization(
        'postgres://scs:secret@staging.example.com:5432/scs_platform',
        baseEnv,
      ),
    ).toThrow(/local PostgreSQL host/);
  });

  it('rejects a URL database path that differs from the approved target', () => {
    expect(() =>
      readResetAuthorization(
        'postgres://scs:secret@localhost:5432/other_database',
        baseEnv,
      ),
    ).toThrow(/database path does not match/);
  });

  it('requires an exact local reset role and destructive confirmation', () => {
    const missingRole = { ...baseEnv };
    delete missingRole['SCS_DB_RESET_ROLE'];
    expect(() =>
      readResetAuthorization('postgres://scs:secret@localhost:5432/scs_platform', missingRole),
    ).toThrow(/SCS_DB_RESET_ROLE/);

    expect(() =>
      readResetAuthorization('postgres://scs:secret@localhost:5432/scs_platform', {
        ...baseEnv,
        SCS_DB_RESET_CONFIRM: 'DROP:development:another_db',
      }),
    ).toThrow(/SCS_DB_RESET_CONFIRM/);
  });
});
