import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../common/database/database.service';
import { outboxEvents } from '../audit/audit.schema';
import { organizationMembers, users } from '../identity/identity.schema';
import { verificationRequests } from '../merchant/merchant.schema';
import { NotificationsService } from './notifications.service';

const EVENT_CONTRACTS: Record<string, { decision: string; template: string }> = {
  'merchant.verification.approved.v1': { decision: 'APPROVED', template: 'verification.approved' },
  'merchant.verification.rejected.v1': { decision: 'REJECTED', template: 'verification.rejected' },
  'merchant.verification.revision.v1': { decision: 'REVISION', template: 'verification.revision' },
};
const EVENT_TYPES = Object.keys(EVENT_CONTRACTS);
const POLL_INTERVAL_MS = 5_000;
const LEASE_TIMEOUT_MS = 2 * 60_000;
const CLAIM_BATCH_SIZE = 10;
const MAX_ATTEMPTS = 8;

class NonRetryableNotificationEventError extends Error {}

@Injectable()
export class MerchantVerificationNotificationWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MerchantVerificationNotificationWorker.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  readonly workerId = `merchant-notify-${randomUUID().slice(0, 8)}`;

  constructor(
    private readonly db: DatabaseService,
    private readonly notifications: NotificationsService,
  ) {}

  private withWorkerContext<T>(operation: () => Promise<T>, activeOrgId?: string): Promise<T> {
    return this.db.withActorContext(
      { actorKind: 'worker', workerId: this.workerId, activeOrgId },
      operation,
    );
  }

  onModuleInit(): void {
    if (
      process.env['MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ENABLED'] !== 'true' ||
      process.env['MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ROLLOUT'] !== 'IN_APP_V1'
    ) {
      this.logger.warn(
        'Merchant verification notification worker is disabled; set both MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ENABLED=true and MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ROLLOUT=IN_APP_V1 only after approved rollout.',
      );
      return;
    }
    this.timer = setInterval(() => void this.poll(), POLL_INTERVAL_MS);
    this.timer.unref?.();
    this.logger.log(`Merchant verification notification worker ${this.workerId} started.`);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async poll(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.recoverStaleLeases();
      const events = await this.claimEvents();
      for (const event of events) await this.processEvent(event);
    } catch (error: any) {
      this.logger.error(`Notification outbox poll failed: ${error?.message || 'unknown error'}`);
    } finally {
      this.running = false;
    }
  }

  private async recoverStaleLeases(): Promise<void> {
    const cutoff = new Date(Date.now() - LEASE_TIMEOUT_MS);
    await this.withWorkerContext(() => this.db.db
      .update(outboxEvents)
      .set({
        status: sql`CASE WHEN ${outboxEvents.attempts} + 1 >= ${MAX_ATTEMPTS} THEN 'DEAD_LETTER' ELSE 'PENDING' END`,
        attempts: sql`${outboxEvents.attempts} + 1`,
        lastError: 'Merchant notification lease expired',
        nextAttemptAt: new Date(),
        lockedAt: null,
        lockedBy: null,
      })
      .where(and(
        eq(outboxEvents.status, 'PROCESSING'),
        lt(outboxEvents.lockedAt, cutoff),
        inArray(outboxEvents.eventType, EVENT_TYPES),
      )));
  }

  private async claimEvents(): Promise<any[]> {
    try {
      const result = await this.withWorkerContext(() => this.db.db.execute(sql`
        UPDATE outbox_events
        SET status = 'PROCESSING',
            locked_at = NOW(),
            locked_by = ${this.workerId}
        WHERE id IN (
          SELECT id
          FROM outbox_events
          WHERE status = 'PENDING'
            AND event_type IN (
              'merchant.verification.approved.v1',
              'merchant.verification.rejected.v1',
              'merchant.verification.revision.v1'
            )
            AND (next_attempt_at IS NULL OR next_attempt_at <= NOW())
          ORDER BY created_at
          LIMIT ${CLAIM_BATCH_SIZE}
          FOR UPDATE SKIP LOCKED
        )
          AND status = 'PENDING'
        RETURNING
          id,
          event_type AS "eventType",
          aggregate_id AS "aggregateId",
          payload,
          metadata,
          status,
          attempts,
          organization_id AS "organizationId",
          store_id AS "storeId",
          locked_by AS "lockedBy"
      `));
      return result.rows ?? [];
    } catch (error: any) {
      this.logger.error(`Notification outbox claim failed: ${error?.message || 'unknown error'}`);
      return [];
    }
  }

  private async processEvent(event: any): Promise<void> {
    try {
      const contract = EVENT_CONTRACTS[event.eventType];
      if (!contract) {
        throw new NonRetryableNotificationEventError('Unsupported merchant verification event type');
      }
      const organizationId = event.organizationId as string | undefined;
      if (!organizationId || !event.storeId || !event.aggregateId) {
        throw new NonRetryableNotificationEventError('Verification event is missing tenant or aggregate scope');
      }

      const emitted = await this.withWorkerContext(async () => {
        const payload = event.payload as Record<string, unknown> | null;
        if (
          !payload ||
          payload['schemaVersion'] !== 1 ||
          payload['requestId'] !== event.aggregateId ||
          payload['storeId'] !== event.storeId ||
          payload['decision'] !== contract.decision
        ) {
          throw new NonRetryableNotificationEventError('Verification event payload contract mismatch');
        }

        const request = await this.db.db.query.verificationRequests.findFirst({
          where: eq(verificationRequests.id, event.aggregateId),
          columns: { id: true, orgId: true, storeId: true, submittedBy: true, status: true },
        });
        if (
          !request ||
          request.orgId !== organizationId ||
          request.storeId !== event.storeId ||
          request.status !== contract.decision
        ) {
          throw new NonRetryableNotificationEventError('Verification event does not match the current tenant-scoped decision');
        }

        const membership = await this.db.db.query.organizationMembers.findFirst({
          where: and(
            eq(organizationMembers.orgId, organizationId),
            eq(organizationMembers.userId, request.submittedBy),
            eq(organizationMembers.status, 'ACTIVE'),
          ),
          columns: { id: true },
        });
        const user = await this.db.db.query.users.findFirst({
          where: and(eq(users.id, request.submittedBy), eq(users.status, 'ACTIVE')),
          columns: { id: true },
        });

        let notification: { created: boolean; id: string | null; type: string; title: string; body: string } | null = null;
        if (membership && user) {
          notification = await this.notifications.sendInAppFromOutbox(
            request.submittedBy,
            contract.template,
            {
              requestId: request.id,
              storeId: request.storeId,
              reason: 'Please review the decision details in your merchant dashboard.',
            },
            event.id,
          );
        }

        const acknowledged = await this.db.db
          .update(outboxEvents)
          .set({
            status: 'DISPATCHED',
            dispatchedAt: new Date(),
            lockedAt: null,
            lockedBy: null,
            lastError: null,
          })
          .where(and(
            eq(outboxEvents.id, event.id),
            eq(outboxEvents.status, 'PROCESSING'),
            eq(outboxEvents.lockedBy, this.workerId),
          ))
          .returning({ id: outboxEvents.id });
        if (acknowledged.length !== 1) {
          throw new Error('Notification outbox lease was lost before acknowledgement');
        }

        return notification?.created && notification.id
          ? { userId: request.submittedBy, notification: {
              id: notification.id,
              type: notification.type,
              title: notification.title,
              body: notification.body,
            } }
          : null;
      }, organizationId);

      // The insert and DISPATCHED acknowledgement committed together. Realtime is
      // only a best-effort hint after commit; REST history remains authoritative.
      if (emitted) {
        this.notifications.emitNotificationFromOutbox(emitted.userId, emitted.notification);
      }
    } catch (error: any) {
      await this.handleFailure(event, error);
    }
  }

  private async handleFailure(event: any, error: any): Promise<void> {
    const attempts = Number(event.attempts || 0) + 1;
    const terminal = error instanceof NonRetryableNotificationEventError || attempts >= MAX_ATTEMPTS;
    const status = terminal ? 'DEAD_LETTER' : 'PENDING';
    const delayMs = Math.min(15 * 60_000, 1_000 * (2 ** Math.min(attempts, 10)));
    const safeMessage = error instanceof NonRetryableNotificationEventError
      ? error.message.slice(0, 300)
      : 'Notification event processing failed';

    await this.withWorkerContext(() => this.db.db
      .update(outboxEvents)
      .set({
        status,
        attempts,
        lastError: safeMessage,
        nextAttemptAt: terminal ? null : new Date(Date.now() + delayMs),
        lockedAt: null,
        lockedBy: null,
      })
      .where(and(
        eq(outboxEvents.id, event.id),
        eq(outboxEvents.status, 'PROCESSING'),
        eq(outboxEvents.lockedBy, this.workerId),
      )));
    this.logger.error(`Merchant verification event ${event.id} failed (attempt ${attempts}) → ${status}: ${safeMessage}`);
  }
}
