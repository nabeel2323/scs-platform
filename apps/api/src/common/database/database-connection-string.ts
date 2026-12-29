const SSL_QUERY_PARAMETERS = [
  'sslmode',
  'sslrootcert',
  'sslcert',
  'sslkey',
  'sslpassword',
  'sslcrl',
] as const;

/**
 * Remove URL-level TLS options when the caller supplies an explicit SSL config.
 * node-postgres connection-string parsing can otherwise override the CA bundle
 * and rejectUnauthorized settings passed separately to Pool.
 */
export function stripDatabaseUrlSslOptions(connectionString: string): string {
  const parsed = new URL(connectionString);
  for (const parameter of SSL_QUERY_PARAMETERS) {
    parsed.searchParams.delete(parameter);
  }
  return parsed.toString();
}
