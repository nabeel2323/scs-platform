import { ConflictException, Logger } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AllExceptionsFilter } from '../../../common/filters/all-exceptions.filter';

function createHost() {
  const response = {
    setHeader: vi.fn(),
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
  };
  const request = {
    method: 'GET',
    path: '/v1/admin/data-quality',
    url: '/v1/admin/data-quality',
  };
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;
  return { host, response };
}

describe('AllExceptionsFilter diagnostics', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs safe diagnostics for unexpected errors without exposing exception messages', () => {
    const logger = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { host, response } = createHost();
    const filter = new AllExceptionsFilter();

    filter.catch(new Error('sensitive SQL value must not be logged'), host);

    expect(logger).toHaveBeenCalledOnce();
    const logged = String(logger.mock.calls[0]?.[0]);
    expect(logged).toContain('"name":"Error"');
    expect(logged).toContain('"method":"GET"');
    expect(logged).toContain('"path":"/v1/admin/data-quality"');
    expect(logged).not.toContain('sensitive SQL value');
    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 500,
        detail: 'An unexpected error occurred',
      }),
    );
  });

  it('includes a PostgreSQL SQLSTATE without logging driver error details', () => {
    const logger = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { host } = createHost();
    const filter = new AllExceptionsFilter();
    const error = Object.assign(new Error('private database detail'), { code: '42501' });

    filter.catch(error, host);

    const logged = String(logger.mock.calls[0]?.[0]);
    expect(logged).toContain('"sqlState":"42501"');
    expect(logged).not.toContain('private database detail');
  });


  it.each([
    ['22P02', 400, 'An identifier or value has an invalid format'],
    ['22007', 400, 'A date value has an invalid format'],
    ['22001', 400, 'One or more values exceed the allowed length'],
    ['23514', 400, 'The supplied values do not meet the required rules'],
    ['23505', 409, 'A record with these details already exists'],
    ['23503', 409, 'A related record could not be found'],
  ])(
    'maps PostgreSQL %s to a safe client response without exposing driver details',
    (sqlState, status, safeDetail) => {
      const logger = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      const { host, response } = createHost();
      const filter = new AllExceptionsFilter();
      const privateDriverMessage =
        'duplicate key value violates unique constraint "users_email_key": Key (email)=(private@example.com)';

      filter.catch(Object.assign(new Error(privateDriverMessage), { code: sqlState }), host);

      expect(response.status).toHaveBeenCalledWith(status);
      expect(response.json).toHaveBeenCalledWith(
        expect.objectContaining({
          status,
          detail: safeDetail,
          code: sqlState,
        }),
      );
      const payload = response.json.mock.calls[0]?.[0];
      expect(JSON.stringify(payload)).not.toContain(privateDriverMessage);
      expect(JSON.stringify(payload)).not.toContain('private@example.com');
      const logged = String(logger.mock.calls[0]?.[0]);
      expect(logged).toContain(sqlState);
      expect(logged).not.toContain(privateDriverMessage);
      expect(logged).not.toContain('private@example.com');
    },
  );

  it('preserves only the supported optimistic-lock metadata in RFC 7807 409 responses', () => {
    const { host, response } = createHost();
    const filter = new AllExceptionsFilter();
    const currentUpdatedAt = new Date('2027-01-02T12:00:00.000Z');

    filter.catch(
      new ConflictException({
        statusCode: 409,
        message: 'CONFLICT',
        type: 'https://api.scsp.dev/errors/client/stale-state',
        currentStatus: 'UNDER_REVIEW',
        currentUpdatedAt,
        internalDebugValue: 'must not be exposed',
      }),
      host,
    );

    expect(response.setHeader).toHaveBeenCalledWith('Content-Type', 'application/problem+json');
    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 409,
        type: 'https://api.scsp.dev/errors/client/stale-state',
        detail: 'CONFLICT',
        currentStatus: 'UNDER_REVIEW',
        currentUpdatedAt,
      }),
    );
    expect(response.json).toHaveBeenCalledWith(
      expect.not.objectContaining({ internalDebugValue: 'must not be exposed' }),
    );
  });
});
