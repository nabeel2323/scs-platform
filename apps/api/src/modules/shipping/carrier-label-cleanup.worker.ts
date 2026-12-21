import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { and, eq, isNull, lte, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../../common/database/database.service';
import { StorageService } from '../../common/storage/storage.service';
import { outboxEvents } from '../audit/audit.schema';
import { carrierLabelCleanupIntents, shipmentLabels } from './shipping.schema';

/**
 * Reclaims carrier label objects whose metadata insert failed.
 *
 * This worker is deliberately opt-in. It holds the outbox row lock while it
 * verifies terminal event state, checks all label references, and deletes the
 * object. A replay must update that same outbox row, so it cannot race deletion.
 */
@Injectable()
export class CarrierLabelCleanupWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CarrierLabelCleanupWorker.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private readonly workerId = `carrier-label-cleanup-${crypto.randomUUID()}`;
  private static readonly BATCH_SIZE = 25;
  private static readonly LEASE_MINUTES = 5;
  private static readonly MAX_ATTEMPTS = 8;

  constructor(
    private readonly db: DatabaseService,
    private readonly storage: StorageService,
  ) {}

  onModuleInit(): void {
    if (process.env['CARRIER_LABEL_CLEANUP_WORKER_ENABLED'] !== 'true') {
      this.logger.log('Carrier label cleanup worker is registered but disabled.');
      return;
    }
    const graceHours = Number(process.env['CARRIER_LABEL_CLEANUP_GRACE_HOURS'] || 24);
    if (!Number.isInteger(graceHours) || graceHours < 24 || graceHours > 720) {
      this.logger.error('Carrier label cleanup worker remains disabled: grace period must be 24–720 hours.');
      return;
    }
    const configured = Number(process.env['CARRIER_LABEL_CLEANUP_INTERVAL_MS']);
    const intervalMs = Number.isFinite(configured) && configured > 0
      ? Math.max(30_000, Math.min(3_600_000, Math.floor(configured)))
      : 300_000;
    this.timer = setInterval(() => { void this.poll(graceHours); }, intervalMs);
    this.logger.warn(`Carrier label cleanup worker enabled; grace=${graceHours}h, interval=${intervalMs}ms.`);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private withWorkerContext<T>(operation: () => Promise<T>): Promise<T> {
    return this.db.withActorContext(
      { actorKind: 'worker', workerId: this.workerId },
      operation,
    );
  }

  private async poll(graceHours: number): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const result = await this.withWorkerContext(() => this.db.db.transaction(async (tx) => {
        const claimed = await tx.execute(sql`
          WITH candidates AS (
            SELECT id
            FROM carrier_label_cleanup_intents
            WHERE status IN ('PENDING', 'CLEANUP_PENDING', 'CLEANING')
              AND created_at <= now() - make_interval(hours => ${graceHours})
              AND (lease_expires_at IS NULL OR lease_expires_at <= now())
              AND (next_attempt_at IS NULL OR next_attempt_at <= now())
            ORDER BY created_at, id
            LIMIT ${CarrierLabelCleanupWorker.BATCH_SIZE}
            FOR UPDATE SKIP LOCKED
          )
          UPDATE carrier_label_cleanup_intents AS intent
          SET status = 'CLEANING',
              lease_owner = ${this.workerId},
              lease_expires_at = now() + make_interval(mins => ${CarrierLabelCleanupWorker.LEASE_MINUTES}),
              attempt_count = attempt_count + 1,
              updated_at = now()
          FROM candidates
          WHERE intent.id = candidates.id
          RETURNING intent.id, intent.event_id AS "eventId",
                    intent.shipment_id AS "shipmentId",
                    intent.storage_bucket AS "storageBucket",
                    intent.storage_key AS "storageKey",
                    intent.attempt_count AS "attemptCount"
        `);
        return ((claimed as any).rows ?? []) as Array<{
          id: string; eventId: string; shipmentId: string;
          storageBucket: string; storageKey: string; attemptCount: number;
        }>;
      }));

      for (const intent of result) {
        try {
          await this.cleanOne(intent);
        } catch (error: any) {
          await this.scheduleRetry(intent, error);
        }
      }
      if (result.length > 0) this.logger.log(`Carrier label cleanup claimed=${result.length}.`);
    } catch (error: any) {
      this.logger.error(`Carrier label cleanup cycle failed: ${error?.message || 'unknown error'}`);
    } finally {
      this.running = false;
    }
  }

  private async cleanOne(intent: {
    id: string; eventId: string; shipmentId: string;
    storageBucket: string; storageKey: string; attemptCount: number;
  }): Promise<void> {
    const bucket = process.env['S3_UPLOADS_BUCKET'] || 'scs-uploads';
    const expectedKey = `shipping-labels/${intent.shipmentId}/${intent.eventId}.pdf`;
    if (intent.storageBucket !== bucket || intent.storageKey !== expectedKey) {
      throw new Error('CARRIER_LABEL_CLEANUP_SCOPE_INVALID');
    }

    await this.withWorkerContext(() => this.db.db.transaction(async (tx) => {
      // Locking the outbox row fences a concurrent replay: a replay cannot
      // transition the event to PROCESSING until this deletion transaction ends.
      const [event] = await tx.select({ id: outboxEvents.id, eventType: outboxEvents.eventType, status: outboxEvents.status })
        .from(outboxEvents)
        .where(eq(outboxEvents.id, intent.eventId))
        .for('update')
        .limit(1);
      if (!event || event.eventType !== 'shipping.carrier.label') {
        throw new Error('CARRIER_LABEL_CLEANUP_EVENT_MISSING');
      }
      if (!['DEAD_LETTER', 'DISPATCHED'].includes(String(event.status))) {
        await tx.update(carrierLabelCleanupIntents)
          .set({ status: 'CLEANUP_PENDING', leaseOwner: null, leaseExpiresAt: null,
            nextAttemptAt: new Date(Date.now() + 60 * 60 * 1000), updatedAt: new Date() })
          .where(and(eq(carrierLabelCleanupIntents.id, intent.id), eq(carrierLabelCleanupIntents.status, 'CLEANING'), eq(carrierLabelCleanupIntents.leaseOwner, this.workerId)));
        return;
      }

      const [reference] = await tx.select({ id: shipmentLabels.id })
        .from(shipmentLabels)
        .where(eq(shipmentLabels.storageKey, intent.storageKey))
        .limit(1);
      if (reference) {
        await tx.update(carrierLabelCleanupIntents)
          .set({ status: 'COMMITTED', leaseOwner: null, leaseExpiresAt: null,
            nextAttemptAt: null, updatedAt: new Date() })
          .where(and(eq(carrierLabelCleanupIntents.id, intent.id), eq(carrierLabelCleanupIntents.status, 'CLEANING'), eq(carrierLabelCleanupIntents.leaseOwner, this.workerId)));
        return;
      }

      // S3 delete is idempotent. If the DB update fails, the lease expires and
      // the next attempt safely repeats the same deterministic delete.
      await this.storage.deleteObject(intent.storageBucket, intent.storageKey);
      await tx.update(carrierLabelCleanupIntents)
        .set({ status: 'CLEANED', leaseOwner: null, leaseExpiresAt: null,
          nextAttemptAt: null, cleanedAt: new Date(), lastErrorCode: null, updatedAt: new Date() })
        .where(and(eq(carrierLabelCleanupIntents.id, intent.id), eq(carrierLabelCleanupIntents.status, 'CLEANING'), eq(carrierLabelCleanupIntents.leaseOwner, this.workerId)));
    }));
  }

  private async scheduleRetry(intent: { id: string; attemptCount: number }, error: any): Promise<void> {
    const terminal = intent.attemptCount >= CarrierLabelCleanupWorker.MAX_ATTEMPTS;
    const backoffSeconds = Math.min(6 * 60 * 60, 60 * 2 ** Math.min(intent.attemptCount - 1, 8));
    try {
      await this.withWorkerContext(() => this.db.db.update(carrierLabelCleanupIntents)
        .set({ status: terminal ? 'FAILED' : 'CLEANUP_PENDING', leaseOwner: null, leaseExpiresAt: null,
          nextAttemptAt: terminal ? null : new Date(Date.now() + backoffSeconds * 1000),
          lastErrorCode: String(error?.message || 'STORAGE_CLEANUP_FAILED').slice(0, 80), updatedAt: new Date() })
        .where(and(eq(carrierLabelCleanupIntents.id, intent.id), eq(carrierLabelCleanupIntents.status, 'CLEANING'), eq(carrierLabelCleanupIntents.leaseOwner, this.workerId))));
      if (terminal) this.logger.error(`Carrier label cleanup ${intent.id} exhausted retries; operator review required.`);
      else this.logger.warn(`Carrier label cleanup ${intent.id} will retry: ${error?.message || 'unknown error'}`);
    } catch (persistError: any) {
      this.logger.error(`Could not persist carrier label cleanup retry state for ${intent.id}: ${persistError?.message || 'unknown error'}`);
    }
  }
}
