import { Logger } from '@nestjs/common';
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
});
