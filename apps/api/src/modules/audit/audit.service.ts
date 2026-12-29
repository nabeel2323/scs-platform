import { Injectable, Logger } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../common/database/database.service';
import { recordOpsCounter } from '../operations/ops-counters';
import { auditLogs } from './audit.schema';

/**
 * Audit trail writer (§3.9).
 *
 * `audit_logs` is append-only and enforces a CHECK on actor_type, so every
 * write is normalised here. Other modules may inject AuditService to record
 * domain-specific entries with before/after snapshots; the HTTP middleware
 * covers all mutating requests generically.
 */

export type AuditActorType = 'BUYER' | 'MERCHANT' | 'DRIVER' | 'ADMIN' | 'SYSTEM';

export interface AuditEntry {
  actorType: AuditActorType;
  actorId?: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  orgId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  userAgent?: string | null;
}

/** HTTP context a service-layer caller can forward when it has no `req`. */
export interface AuditRequestContext {
  ip?: string | null;
  userAgent?: string | null;
}

/** Role claim → actor_type. Unrecognised roles degrade to SYSTEM. */
const ROLE_TO_ACTOR_TYPE: Record<string, AuditActorType> = {
  SUPER_ADMIN: 'ADMIN',
  ADMIN: 'ADMIN',
  MODERATOR: 'ADMIN',
  MERCHANT_OWNER: 'MERCHANT',
  MERCHANT_STAFF: 'MERCHANT',
  BUYER: 'BUYER',
  DRIVER: 'DRIVER',
};

/** Column widths from migration 0002_platform — overlong values would fail the write. */
const ACTION_MAX = 60;
const RESOURCE_MAX = 60;
const USER_AGENT_MAX = 300;

const IP_PATTERN = /^(\d{1,3}\.){3}\d{1,3}$|^[0-9a-fA-F:]+$/;


interface AuditRequestScope {
  requestId: string;
  hasExplicitRecord: boolean;
}

const RESOURCE_ALIASES: Record<string, string> = {
  products: 'product',
  'merchant/offers': 'offer',
  merchant_offer: 'offer',
  'admin/product-types': 'product-type',
  product_types: 'product-type',
  product_type: 'product-type',
  product_attribute_values: 'product-attribute-value',
};

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  private readonly requestScope = new AsyncLocalStorage<AuditRequestScope>();

  constructor(private readonly db: DatabaseService) {}

  /** Run the HTTP request pipeline in a scope shared with service-level audit writes. */
  runWithRequestScope<T>(requestId: string, operation: (scope: AuditRequestScope) => T): T {
    const scope = { requestId, hasExplicitRecord: false };
    return this.requestScope.run(scope, () => operation(scope));
  }

  /** True when a domain service has already written the canonical event for this request. */
  hasExplicitRecordForCurrentRequest(): boolean {
    return this.requestScope.getStore()?.hasExplicitRecord ?? false;
  }

  /** Maps a JWT role claim onto the actor_type CHECK constraint. */
  static actorTypeForRole(role?: string | null): AuditActorType {
    if (!role) return 'SYSTEM';
    return ROLE_TO_ACTOR_TYPE[role] ?? 'SYSTEM';
  }

  /**
   * Appends an audit row. Deliberately never throws: losing an audit entry is
   * a defect, but it must not fail the request that triggered it.
   *
   * P13 Phase 4 (alert 9): the non-throwing contract is preserved, so durability
   * is recovered through observability instead — every outcome increments an ops
   * counter and the P13 monitor raises a CRITICAL `p13.audit.write_failed` alert
   * when the failure count is non-zero. A silently lost audit trail therefore
   * becomes an alert, not an assumption.
   */
  async record(entry: AuditEntry): Promise<void> {
    try {
      const requestScope = this.requestScope.getStore();
      const responseStatus = entry.metadata?.['status'];
      const result =
        entry.metadata?.['result'] ??
        (typeof responseStatus === 'number'
          ? responseStatus >= 400 ? 'FAILURE' : 'SUCCESS'
          : requestScope ? 'SUCCESS' : undefined);
      const metadata = {
        ...(entry.metadata ?? {}),
        ...(requestScope ? { requestId: requestScope.requestId } : {}),
        ...(result !== undefined ? { result } : {}),
      };
      const persist = async () => {
        await this.db.db.insert(auditLogs).values({
          id: randomUUID(),
          actorType: entry.actorType,
          actorId: entry.actorId ?? null,
          action: entry.action.slice(0, ACTION_MAX),
          resource: (RESOURCE_ALIASES[entry.resource] ?? entry.resource).slice(0, RESOURCE_MAX),
          resourceId: entry.resourceId ?? null,
          orgId: entry.orgId ?? null,
          metadata,
          ip: AuditService.normalizeIp(entry.ip),
          userAgent: entry.userAgent?.slice(0, USER_AGENT_MAX) ?? null,
        });
      };

      // Preserve a caller/worker transaction when one is already active. For
      // service calls made after their business DB phase has committed, use the
      // dedicated audit principal instead of writing through the root pool.
      if (this.db.currentActorContext) {
        await persist();
      } else {
        await this.db.withActorContext(
          {
            actorKind: 'audit',
            actorId: entry.actorId?.trim() || 'audit-service',
            actorRole: entry.actorType,
            activeOrgId: entry.orgId ?? null,
          },
          persist,
        );
      }
      if (requestScope) requestScope.hasExplicitRecord = true;
      recordOpsCounter('audit_write_success_total');
    } catch (err) {
      recordOpsCounter(
        'audit_write_failures_total',
        1,
        `${entry.action}/${entry.resource}: ${err instanceof Error ? err.message : String(err)}`,
      );
      this.logger.error(
        `Audit write failed (${entry.action} ${entry.resource}): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  /** `inet` rejects malformed input; proxy chains and unix sockets must not fail the write. */
  private static normalizeIp(ip?: string | null): string | null {
    if (!ip) return null;
    // Express reports IPv4-mapped IPv6 as ::ffff:127.0.0.1 — inet accepts it,
    // but a comma-separated X-Forwarded-For chain does not.
    const candidate = ip.split(',')[0]?.trim();
    if (!candidate || !IP_PATTERN.test(candidate)) return null;
    return candidate;
  }
}
