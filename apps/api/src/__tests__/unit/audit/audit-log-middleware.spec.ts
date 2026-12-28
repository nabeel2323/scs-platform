import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { AuditLogMiddleware } from '../../../modules/audit/audit-log.middleware';

function makeRequest(path: string) {
  return {
    method: 'POST',
    originalUrl: path,
    requestId: 'request-123',
    ip: '127.0.0.1',
    user: { sub: 'actor-1', role: 'MERCHANT_OWNER', activeOrg: 'org-1' },
    get: () => 'vitest',
  } as unknown as Request & { requestId: string };
}

function makeResponse(statusCode: number) {
  let finish: (() => void) | undefined;
  const response = {
    statusCode,
    on: vi.fn((event: string, listener: () => void) => {
      if (event === 'finish') finish = listener;
      return response;
    }),
  } as unknown as Response;
  return { response, finish: () => finish?.() };
}

describe('AuditLogMiddleware', () => {
  it('records rejected mutations with an explicit failure outcome and status', async () => {
    const record = vi.fn().mockResolvedValue(undefined);
    const audit = {
      runWithRequestScope: (_id: string, operation: (scope: { hasExplicitRecord: boolean }) => void) =>
        operation({ hasExplicitRecord: false }),
      record,
    };
    const db = {
      withActorContext: vi.fn(async (_context: unknown, operation: () => Promise<void>) => operation()),
    };
    const middleware = new AuditLogMiddleware(audit as any, db as any);
    const { response, finish } = makeResponse(400);

    middleware.use(makeRequest('/v1/merchant/offers') as Request, response, vi.fn() as NextFunction);
    finish();
    expect(record).toHaveBeenCalledOnce();

    expect(record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'offer.created',
      metadata: expect.objectContaining({
        status: 400,
        result: 'FAILURE',
        requestId: 'request-123',
      }),
    }));
  });

  it('does not add a generic duplicate when a domain audit event exists', () => {
    const record = vi.fn();
    let requestScope: { hasExplicitRecord: boolean } | undefined;
    const audit = {
      runWithRequestScope: (_id: string, operation: (scope: { hasExplicitRecord: boolean }) => void) => {
        requestScope = { hasExplicitRecord: false };
        operation(requestScope);
      },
      record,
    };
    const db = { withActorContext: vi.fn() };
    const middleware = new AuditLogMiddleware(audit as any, db as any);
    const { response, finish } = makeResponse(200);

    middleware.use(
      makeRequest('/v1/products/00000000-0000-0000-0000-000000000001/attribute-values') as Request,
      response,
      (() => { if (requestScope) requestScope.hasExplicitRecord = true; }) as NextFunction,
    );
    finish();

    expect(record).not.toHaveBeenCalled();
    expect(db.withActorContext).not.toHaveBeenCalled();
  });
});
