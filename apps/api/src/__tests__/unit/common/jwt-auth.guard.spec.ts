import { describe, expect, it, vi } from 'vitest';
import { UnauthorizedException, ServiceUnavailableException } from '@nestjs/common';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';

function makeContext() {
  const request = { headers: { authorization: 'Bearer access.token' } };
  return { switchToHttp: () => ({ getRequest: () => request }), request } as any;
}

function makeGuard(session: { id: string } | null = { id: 'session-1' }) {
  const jwt = { verify: vi.fn().mockReturnValue({ sub: 'user-1', sid: 'session-1', jti: 'token-1', exp: 9999999999 }) };
  const redis = { client: { get: vi.fn().mockResolvedValue(null) } };
  const database = {
    db: { query: { sessions: { findFirst: vi.fn().mockResolvedValue(session) } } },
  };
  return { guard: new JwtAuthGuard(jwt as any, redis as any, database as any), jwt, redis, database };
}

describe('JwtAuthGuard durable session revocation', () => {
  it('accepts a signed token only when its session is live', async () => {
    const { guard, database } = makeGuard();
    const context = makeContext();
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(database.db.query.sessions.findFirst).toHaveBeenCalledOnce();
    expect(context.request.user.sid).toBe('session-1');
  });
  it('rejects a token whose session is revoked, missing, or expired', async () => {
    const { guard } = makeGuard(null);
    await expect(guard.canActivate(makeContext())).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it('rejects legacy tokens without a session id', async () => {
    const { guard, jwt, database } = makeGuard();
    jwt.verify.mockReturnValue({ sub: 'user-1', jti: 'legacy-token', exp: 9999999999 });
    await expect(guard.canActivate(makeContext())).rejects.toBeInstanceOf(UnauthorizedException);
    expect(database.db.query.sessions.findFirst).not.toHaveBeenCalled();
  });
  it('fails closed when the session store cannot be checked', async () => {
    const { guard, database } = makeGuard();
    database.db.query.sessions.findFirst.mockRejectedValue(new Error('database unavailable'));
    await expect(guard.canActivate(makeContext())).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
  it('rejects a token on the Redis denylist before checking the session', async () => {
    const { guard, redis, database } = makeGuard();
    redis.client.get.mockResolvedValue('1');
    await expect(guard.canActivate(makeContext())).rejects.toBeInstanceOf(UnauthorizedException);
    expect(database.db.query.sessions.findFirst).not.toHaveBeenCalled();
  });
});
