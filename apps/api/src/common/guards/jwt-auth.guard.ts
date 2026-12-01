import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { RedisService } from '../redis/redis.service';
import { denylistKey } from '../auth/token-denylist';
import { DatabaseService } from '../database/database.service';
import { sessions } from '../../modules/identity/identity.schema';
import { and, eq, gt, isNull } from 'drizzle-orm';

/**
 * JWT Auth Guard — validates Bearer token from Authorization header.
 *
 * Attaches decoded payload to `request.user`:
 *   { sub, activeOrg, role, perms, sid?, jti?, iat, exp }
 *
 * Enforces both the per-token Redis denylist and the durable session row. The
 * latter makes logout, refresh rotation/reuse, password changes, device revocation,
 * and RBAC changes effective immediately across all API replicas.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly redis: RedisService,
    private readonly database: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const token = this.extractToken(request);

    if (!token) {
      throw new UnauthorizedException({
        type: 'https://errors.scs.local/unauthorized',
        title: 'Unauthorized',
        status: 401,
        detail: 'Missing or invalid Authorization header',
      });
    }

    let payload: { sub?: string; sid?: string; jti?: string };
    try {
      payload = this.jwt.verify(token);
    } catch {
      throw new UnauthorizedException({
        type: 'https://errors.scs.local/unauthorized',
        title: 'Unauthorized',
        status: 401,
        detail: 'Invalid or expired access token',
      });
    }

    // Reject tokens explicitly revoked before expiry (API-B9).
    if (payload.jti) {
      const revoked = await this.redis.client.get(denylistKey(payload.jti));
      if (revoked) {
        throw new UnauthorizedException({
          type: 'https://errors.scs.local/unauthorized',
          title: 'Unauthorized',
          status: 401,
          detail: 'Access token has been revoked',
        });
      }
    }

    // Every current access token must be anchored to a live server-side session.
    // Legacy tokens without sid cannot be revoked reliably and fail closed.
    if (!payload.sub || !payload.sid) {
      throw new UnauthorizedException({
        type: 'https://errors.scs.local/unauthorized',
        title: 'Unauthorized',
        status: 401,
        detail: 'Access token is missing its session context; please authenticate again',
      });
    }
    let liveSession: { id: string } | undefined;
    try {
      liveSession = await this.database.withActorContext(
        { actorKind: 'authentication', authOperation: 'refresh_token' },
        () => this.database.db.query.sessions.findFirst({
          where: and(
            eq(sessions.id, payload.sid!),
            eq(sessions.userId, payload.sub!),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, new Date()),
          ),
          columns: { id: true },
        }),
      );
    } catch {
      throw new ServiceUnavailableException('Unable to verify access-token session');
    }
    if (!liveSession) {
      throw new UnauthorizedException({
        type: 'https://errors.scs.local/unauthorized',
        title: 'Unauthorized',
        status: 401,
        detail: 'Access token session has been revoked or expired',
      });
    }

    // Attach user context to request
    (request as any).user = payload;

    return true;
  }

  private extractToken(request: Request): string | null {
    const header = request.headers['authorization'];
    if (!header || typeof header !== 'string') return null;

    const [type, token] = header.split(' ');
    if (type !== 'Bearer' || !token) return null;

    return token;
  }
}
