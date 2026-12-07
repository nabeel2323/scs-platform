import { describe, expect, it } from 'vitest';
import { stripDatabaseUrlSslOptions } from '../../../common/database/database-connection-string';

describe('stripDatabaseUrlSslOptions', () => {
  it('removes URL-level SSL overrides while preserving the database endpoint', () => {
    const input =
      'postgresql://scs_runtime:secret@aws-1-eu-west-1.pooler.supabase.com:5432/postgres' +
      '?sslmode=require&sslrootcert=%2Ftmp%2Fca.pem&sslcert=client.crt&sslkey=client.key' +
      '&sslpassword=key-secret&sslcrl=crl.pem&application_name=scs-api';

    const result = new URL(stripDatabaseUrlSslOptions(input));

    expect(result.protocol).toBe('postgresql:');
    expect(result.username).toBe('scs_runtime');
    expect(result.password).toBe('secret');
    expect(result.hostname).toBe('aws-1-eu-west-1.pooler.supabase.com');
    expect(result.port).toBe('5432');
    expect(result.pathname).toBe('/postgres');
    for (const parameter of [
      'sslmode',
      'sslrootcert',
      'sslcert',
      'sslkey',
      'sslpassword',
      'sslcrl',
    ]) {
      expect(result.searchParams.has(parameter)).toBe(false);
    }
    expect(result.searchParams.get('application_name')).toBe('scs-api');
  });

  it('preserves non-TLS query parameters when no SSL overrides are present', () => {
    const input = 'postgresql://scs_runtime:secret@db.example.com:5432/postgres?application_name=scs-api';
    expect(stripDatabaseUrlSslOptions(input)).toBe(input);
  });
});
