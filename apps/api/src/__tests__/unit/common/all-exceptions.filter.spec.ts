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
