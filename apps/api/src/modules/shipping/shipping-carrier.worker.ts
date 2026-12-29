import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { eq, and, or, isNull, lt, lte, like, inArray, sql } from 'drizzle-orm';
import { DatabaseService } from '../../common/database/database.service';
import { StorageService } from '../../common/storage/storage.service';
import { MerchantService } from '../merchant/index';
import { CarrierWebhookRoutingService } from './carrier-webhook-routing';
import { ShippingProviderRegistry } from './shipping-registry';
import { CarrierCredentialsService } from './carrier-credentials.service';
import { CarrierConfigurationsService } from './carrier-configurations.service';
import { outboxEvents } from '../audit/audit.schema';
import { shipments } from '../orders/shipment.schema';
import { orders } from '../orders/orders.schema';
import { carrierWebhookEvents, carrierCredentials, shipmentLabels, carrierLabelCleanupIntents } from './shipping.schema';
import {
  generateIdempotencyKey,
  CarrierCreateStatus,
  CreateShipmentRequest,
  CancelPickupRequest,
} from './shipping.types';
import {
  classifyCarrierError,
  NonRetryableCarrierError,
  RetryableCarrierError,
  UnsupportedCarrierOperationError,
} from './carrier-errors';
import { carrierEndpointAllowlistRegistry } from './ssrf-protection';
import { CarrierObservabilityService } from './carrier-observability';
import { CarrierEmailResolver } from './carrier-email-resolver';
import { CarrierRetryPolicy } from './carrier-retry-policy';
import { CarrierCircuitBreaker } from './carrier-circuit-breaker';
import { isWorkerEnabled } from '../../common/workers/worker-runtime';

/**
 * ShippingCarrierWorker — dedicated worker for shipping.carrier.* outbox events.
 *
 * M7.2.3-C HARDENED:
 *   - Atomic claiming via SELECT ... FOR UPDATE SKIP LOCKED
 *   - Lease tracking (locked_at, locked_by) for crash recovery
 *   - Lease recovery: stale PROCESSING events are reset to PENDING
 *   - RECOVERY_REQUIRED state for uncertain CreateShipment timeouts
 *   - Circuit breaker integration (per-provider)
 *   - Centralized retry policy with exponential backoff + jitter
 *   - Dead-letter state after retry budget exhaustion
 *   - Provider isolation: ManualDeliveryProvider never affected by circuit breaker
 *
 * Supported event types:
 *   - shipping.carrier.create  — create shipment with external carrier
 *   - shipping.carrier.cancel  — cancel external carrier shipment
 *   - shipping.carrier.label   — generate shipping label
 *   - shipping.carrier.track   — poll tracking updates
 *   - shipping.carrier.webhook.retry — async webhook retry
 */
@Injectable()
export class ShippingCarrierWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ShippingCarrierWorker.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  /** Unique worker ID for lease tracking. */
  readonly workerId = `worker-${crypto.randomUUID().slice(0, 8)}`;

  /** Polling interval: 5 seconds. */
  private static readonly POLL_INTERVAL_MS = 5_000;

  /** Lease timeout: 5 minutes. Events locked longer than this are considered stale. */
  private static readonly LEASE_TIMEOUT_MS = 5 * 60 * 1000;

  /** Maximum events to claim per poll cycle. */
  private static readonly CLAIM_BATCH_SIZE = 5;

  /** Carrier event types this worker consumes. */
  private static readonly CARRIER_EVENT_PREFIX = 'shipping.carrier.';

  constructor(
    private readonly db: DatabaseService,
    private readonly registry: ShippingProviderRegistry,
    private readonly credentials: CarrierCredentialsService,
    private readonly configurations: CarrierConfigurationsService,
    private readonly observability: CarrierObservabilityService,
    private readonly emailResolver: CarrierEmailResolver,
    private readonly retryPolicy: CarrierRetryPolicy,
    private readonly circuitBreaker: CarrierCircuitBreaker,
    private readonly storage: StorageService,
    private readonly merchant: MerchantService,
    private readonly webhookRouting: CarrierWebhookRoutingService,
  ) {}

  private withWorkerContext<T>(operation: () => Promise<T>, activeOrgId?: string): Promise<T> {
    return this.db.withActorContext(
      { actorKind: 'worker', workerId: this.workerId, activeOrgId },
      operation,
    );
  }

  onModuleInit() {
    if (!isWorkerEnabled(process.env['SHIPPING_CARRIER_WORKER_ENABLED'])) {
      this.logger.warn(
        'ShippingCarrierWorker is disabled; carrier outbox events remain pending until SHIPPING_CARRIER_WORKER_ENABLED=true is explicitly approved.',
      );
      return;
    }

    setTimeout(() => this.startPolling(), 8000);
    this.logger.log(
      `ShippingCarrierWorker ${this.workerId} registered — polling every 5s for carrier events.`,
    );
  }

  onModuleDestroy() {
    this.stopPolling();
  }

  // ── Polling ─────────────────────────────────────────────────────────────

  private startPolling() {
    this.timer = setInterval(() => this.poll(), ShippingCarrierWorker.POLL_INTERVAL_MS);
  }

  private stopPolling() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /**
   * Poll cycle:
   *   1. Recover stale leases (crashed workers)
   *   2. Atomically claim pending events (FOR UPDATE SKIP LOCKED)
   *   3. Process each claimed event
   */
  private async poll() {
    if (this.running) return;
    this.running = true;

    try {
      // Step 1: Recover stale leases
      await this.recoverStaleLeases();

      // Step 2: Atomically claim pending events
      const claimed = await this.claimEvents();

      // Step 3: Process each claimed event
      for (const event of claimed) {
        await this.processEvent(event);
      }
    } catch (err: any) {
      this.logger.error(`Poll error: ${err?.message}`);
    } finally {
      this.running = false;
    }
  }

  // ── Lease Recovery ────────────────────────────────────────────────────────

  /**
   * Reset stale PROCESSING events back to PENDING.
   * A stale event is one where locked_at < NOW() - LEASE_TIMEOUT.
   */
  private async recoverStaleLeases(): Promise<void> {
    try {
      const cutoff = new Date(Date.now() - ShippingCarrierWorker.LEASE_TIMEOUT_MS);

      const recovered = await this.withWorkerContext(() => this.db.db
        .update(outboxEvents)
        .set({
          status: 'PENDING',
          lockedAt: null,
          lockedBy: null,
          attempts: sql`${outboxEvents.attempts} + 1`,
          lastError: 'Lease expired — worker crash detected',
        })
        .where(
          and(
            eq(outboxEvents.status, 'PROCESSING'),
            lt(outboxEvents.lockedAt, cutoff),
            like(outboxEvents.eventType, ShippingCarrierWorker.CARRIER_EVENT_PREFIX + '%'),
          ),
        )
        .returning({ id: outboxEvents.id }));

      if (recovered.length > 0) {
        this.logger.warn(`Recovered ${recovered.length} stale lease (crashed worker events)`);
      }
    } catch (err: any) {
      this.logger.error(`Lease recovery error: ${err?.message}`);
    }
  }

  /**
   * Extend a live carrier event lease only while this worker remains its owner.
   * A failed renewal cannot recreate or take ownership of a transferred lease.
   */
  private async renewLease(eventId: string): Promise<boolean> {
    const renewed = await this.withWorkerContext(() => this.db.db
      .update(outboxEvents)
      .set({ lockedAt: new Date() })
      .where(and(
        eq(outboxEvents.id, eventId),
        eq(outboxEvents.status, 'PROCESSING'),
        eq(outboxEvents.lockedBy, this.workerId),
      ))
      .returning({ id: outboxEvents.id }));
    return renewed.length === 1;
  }

  // ── Atomic Claiming ───────────────────────────────────────────────────────

  /**
   * Atomically claim pending carrier events using FOR UPDATE SKIP LOCKED.
   *
   * This ensures no two workers can claim the same event, even under
   * high concurrency (100+ concurrent workers).
   */
  private async claimEvents(): Promise<any[]> {
    try {
      const now = new Date();

      // Use raw SQL for FOR UPDATE SKIP LOCKED — Drizzle ORM doesn't support this pattern
      const result = await this.withWorkerContext(() => this.db.db.execute(sql`
        UPDATE outbox_events
        SET status = 'PROCESSING',
            locked_at = NOW(),
            locked_by = ${this.workerId}
        WHERE id IN (
          SELECT id FROM outbox_events
          WHERE status = 'PENDING'
            AND (next_attempt_at IS NULL OR next_attempt_at <= ${now})
            AND event_type LIKE ${ShippingCarrierWorker.CARRIER_EVENT_PREFIX + '%'}
          ORDER BY created_at
          LIMIT ${ShippingCarrierWorker.CLAIM_BATCH_SIZE}
          FOR UPDATE SKIP LOCKED
        )
        RETURNING
          id,
          event_type AS "eventType",
          aggregate_id AS "aggregateId",
          payload,
          metadata,
          status,
          attempts,
          last_error AS "lastError",
          dispatched_at AS "dispatchedAt",
          created_at AS "createdAt",
          next_attempt_at AS "nextAttemptAt",
          locked_at AS "lockedAt",
          locked_by AS "lockedBy",
          organization_id AS "organizationId",
          store_id AS "storeId"
      `));

      return result.rows ?? [];
    } catch (err: any) {
      this.logger.error(`Claim error: ${err?.message}`);
      return [];
    }
  }

  // ── Event Processing ──────────────────────────────────────────────────────

  private async processEvent(event: any): Promise<void> {
    const eventId = event.id as string;
    const eventType = event.eventType as string;
    let heartbeatBusy = false;
    let leaseLost = false;
    const heartbeat = setInterval(() => {
      if (heartbeatBusy || leaseLost) return;
      heartbeatBusy = true;
      void this.renewLease(eventId)
        .then((renewed) => {
          if (!renewed) {
            leaseLost = true;
            this.logger.warn(`Carrier event ${eventId} lease ownership was lost; acknowledgement remains fenced.`);
          }
        })
        .catch((err: any) => {
          this.logger.error(`Carrier event ${eventId} lease renewal failed: ${err?.message}`);
        })
        .finally(() => {
          heartbeatBusy = false;
        });
    }, Math.floor(ShippingCarrierWorker.LEASE_TIMEOUT_MS / 3));
    heartbeat.unref?.();

    try {
      this.logger.log(`Processing carrier event: ${eventType} (aggregate: ${event.aggregateId})`);

      switch (eventType) {
        case 'shipping.carrier.create':
          await this.handleCreate(event);
          break;
        case 'shipping.carrier.cancel':
          await this.handleCancel(event);
          break;
        case 'shipping.carrier.label':
          await this.handleLabel(event);
          break;
        case 'shipping.carrier.track':
          await this.handleTrack(event);
          break;
        case 'shipping.carrier.webhook.retry':
          await this.handleWebhookRetry(event);
          break;
        default:
          // Unknown events in the carrier namespace must never be acknowledged.
          // Throwing routes them through retry/dead-letter handling instead of
          // silently marking an unhandled event DISPATCHED.
          throw new UnsupportedCarrierOperationError(
            `Unsupported carrier event type: ${eventType}`,
            { providerKey: 'unknown', operation: 'dispatchEvent' },
          );
      }

      // Mark as dispatched
      await this.withWorkerContext(() => this.db.db
        .update(outboxEvents)
        .set({
          status: 'DISPATCHED',
          dispatchedAt: new Date(),
          lockedAt: null,
          lockedBy: null,
        })
        .where(and(
          eq(outboxEvents.id, eventId),
          eq(outboxEvents.status, 'PROCESSING'),
          eq(outboxEvents.lockedBy, this.workerId),
        )));
    } catch (err: any) {
      await this.handleFailure(eventId, event, err);
    } finally {
      clearInterval(heartbeat);
    }
  }

  // ── Event Handlers ────────────────────────────────────────────────────────

  /**
   * Verify optional outbox tenant metadata against the shipment's authoritative
   * store → organization relationship before any provider side effect.
   */
  private async assertOutboxTenantMatchesShipment(
    event: any,
    shipment: any,
    expectedOrgId?: string,
  ): Promise<string> {
    const eventStoreId = event.storeId || event.metadata?.storeId;
    const providerKey = shipment.shippingProviderKey || 'unknown';
    if (eventStoreId && eventStoreId !== shipment.storeId) {
      throw new NonRetryableCarrierError('Carrier outbox event store does not match its shipment', {
        providerKey,
        operation: 'validateTenant',
      });
    }

    const store = await this.withWorkerContext(() => this.merchant.getStoreTenantContextForSystem(shipment.storeId));
    if (!store?.orgId) {
      throw new NonRetryableCarrierError('Carrier shipment has no valid owning organization', {
        providerKey,
        operation: 'validateTenant',
      });
    }

    const eventOrgId = event.organizationId || event.metadata?.organizationId;
    if (
      (eventOrgId && eventOrgId !== store.orgId) ||
      (expectedOrgId && expectedOrgId !== store.orgId)
    ) {
      throw new NonRetryableCarrierError(
        'Carrier outbox event organization does not match its shipment',
        { providerKey, operation: 'validateTenant' },
      );
    }

    // The shipment's order and store are separate FKs. Verify they describe
    // the same merchant before any carrier/provider side effect or webhook retry.
    const order = await this.withWorkerContext(
      () => this.db.db.query.orders.findFirst({
        where: eq(orders.id, shipment.orderId),
        columns: { storeId: true },
      }),
      store.orgId,
    );
    if (!order || order.storeId !== shipment.storeId) {
      throw new NonRetryableCarrierError('Carrier shipment order does not belong to its store', {
        providerKey,
        operation: 'validateTenant',
      });
    }

    return store.orgId;
  }

  /**
   * Handle shipping.carrier.create.
   *
   * M7.2.3-C SAFETY:
   *   - Checks circuit breaker before calling provider
   *   - On timeout/uncertain result → RECOVERY_REQUIRED (not FAILED)
   *   - Records error classification for retry decision transparency
   *   - Uses centralized retry policy for backoff decisions
   */
  private async handleCreate(event: any): Promise<void> {
    const shipmentId = event.aggregateId;
    if (!shipmentId) throw new Error('shipping.carrier.create requires aggregateId (shipmentId)');

    const shipment = await this.withWorkerContext(() => this.db.db.query.shipments.findFirst({
      where: eq(shipments.id, shipmentId),
    }));
    if (!shipment) throw new Error(`Shipment ${shipmentId} not found`);
    const activeOrgId = await this.assertOutboxTenantMatchesShipment(event, shipment);

    // Guard: already created
    if (shipment.carrierCreateStatus === 'SUCCESS' && shipment.carrierShipmentId) {
      this.logger.log(`Shipment ${shipmentId} already has carrier shipment ID — skipping.`);
      return;
    }

    // Resolve provider
    const providerKey = shipment.shippingProviderKey || 'manual-driver';
    const provider = this.registry.findProvider(providerKey);

    if (!provider) {
      throw new Error(`Provider '${providerKey}' not found in registry`);
    }

    // Manual provider — no carrier creation needed
    if (provider.type === 'MANUAL') {
      await this.withWorkerContext(() => this.db.db
        .update(shipments)
        .set({
          carrierCreateStatus: 'SUCCESS' as any,
          updatedAt: new Date(),
        })
        .where(eq(shipments.id, shipmentId)), activeOrgId);

      this.logger.log(`Shipment ${shipmentId} — manual provider, no carrier creation needed.`);
      return;
    }

    // CARRIER provider — check circuit breaker
    const cbScope = CarrierCircuitBreaker.scopeKey(providerKey);
    if (!this.circuitBreaker.canRequest(cbScope)) {
      this.logger.warn(
        `Circuit breaker OPEN for ${providerKey} — rescheduling shipment ${shipmentId}`,
      );
      // Throw to trigger retry via handleFailure
      throw new RetryableCarrierError(`Circuit breaker open for ${providerKey}`, {
        providerKey,
        operation: 'createShipment',
      });
    }

    // Mark as IN_PROGRESS
    await this.withWorkerContext(() => this.db.db
      .update(shipments)
      .set({
        carrierCreateStatus: 'IN_PROGRESS' as any,
        carrierCreateAttemptedAt: new Date(),
        idempotencyKey: shipment.idempotencyKey || generateIdempotencyKey(shipmentId),
        updatedAt: new Date(),
      })
      .where(eq(shipments.id, shipmentId)), activeOrgId);

    // Resolve consignee email
    let consigneeEmail: string | undefined;
    try {
      const resolved = await this.withWorkerContext(
        () => this.emailResolver.tryResolve(shipmentId),
        activeOrgId,
      );
      if (resolved) consigneeEmail = resolved.email;
    } catch {
      // Email resolution failure is not fatal
    }

    // Build CreateShipmentRequest
    const deliveryAddr = shipment.deliveryAddress as Record<string, unknown> | null;
    const createRequest: CreateShipmentRequest = {
      shipmentId,
      orderId: shipment.orderId,
      storeId: shipment.storeId,
      deliveryAddress: {
        street: (deliveryAddr?.['street'] as string) || '',
        city: (deliveryAddr?.['city'] as string) || '',
        country: (deliveryAddr?.['country'] as string) || '',
        postalCode: deliveryAddr?.['postalCode'] as string | undefined,
        region: deliveryAddr?.['region'] as string | undefined,
        phone: deliveryAddr?.['phone'] as string | undefined,
        recipientName: deliveryAddr?.['recipientName'] as string | undefined,
      },
      serviceType: undefined,
      weightGrams:
        typeof deliveryAddr?.['weightGrams'] === 'number'
          ? (deliveryAddr['weightGrams'] as number)
          : undefined,
      currency: (deliveryAddr?.['currency'] as string) || undefined,
      codAmountMinor:
        typeof deliveryAddr?.['codAmountMinor'] === 'number'
          ? (deliveryAddr['codAmountMinor'] as number)
          : undefined,
      declaredValueMinor:
        typeof deliveryAddr?.['declaredValueMinor'] === 'number'
          ? (deliveryAddr['declaredValueMinor'] as number)
          : undefined,
      idempotencyKey: shipment.idempotencyKey || generateIdempotencyKey(shipmentId),
      consigneeEmail,
      metadata: shipment.metadata as Record<string, unknown>,
    };

    try {
      const result = await provider.createShipment(createRequest);

      // Success — record in circuit breaker
      this.circuitBreaker.recordSuccess(cbScope);

      await this.withWorkerContext(() => this.db.db
        .update(shipments)
        .set({
          carrierCreateStatus: 'SUCCESS' as any,
          carrierShipmentId: result.carrierShipmentId || null,
          carrierTrackingId: result.trackingId || null,
          carrierStatusRaw: result.carrierStatus || null,
          carrierStatusMapped: result.carrierStatus || null,
          lastCarrierSyncAt: new Date(),
          carrierCreateError: null,
          carrierCreateErrorClass: null,
          recoveryStatus: null,
          nextReconciliationAt: null,
          updatedAt: new Date(),
        })
        .where(eq(shipments.id, shipmentId)), activeOrgId);

      this.logger.log(
        `Shipment ${shipmentId} — carrier creation SUCCESS ` +
          `(carrier ID: ${result.carrierShipmentId || 'none'})`,
      );
    } catch (err: any) {
      // Record failure in circuit breaker
      this.circuitBreaker.recordFailure(cbScope);

      const classification = classifyCarrierError(err);
      const isTimeout = this.isTimeoutError(err);

      // UNCERTAIN RESULT (timeout): do NOT mark as FAILED → RECOVERY_REQUIRED
      if (isTimeout) {
        await this.withWorkerContext(() => this.db.db
          .update(shipments)
          .set({
            carrierCreateStatus: 'RECOVERY_REQUIRED' as any,
            carrierCreateError: classification.safeMessage,
            carrierCreateErrorClass: classification.decision,
            recoveryStatus: 'PENDING_RECOVERY',
            nextReconciliationAt: new Date(), // immediate reconciliation
            carrierCreateRetries: (shipment.carrierCreateRetries || 0) + 1,
            updatedAt: new Date(),
          })
          .where(eq(shipments.id, shipmentId)), activeOrgId);

        this.logger.warn(
          `Shipment ${shipmentId} — uncertain result (timeout), marked RECOVERY_REQUIRED`,
        );
        // Don't re-throw: the shipment is in recovery, not a worker failure
        return;
      }

      // TERMINAL errors: mark FAILED immediately
      if (classification.decision === 'terminal' || classification.decision === 'unsupported') {
        await this.withWorkerContext(() => this.db.db
          .update(shipments)
          .set({
            carrierCreateStatus: 'FAILED' as any,
            carrierCreateError: classification.safeMessage,
            carrierCreateErrorClass: classification.decision,
            updatedAt: new Date(),
          })
          .where(eq(shipments.id, shipmentId)), activeOrgId);

        this.logger.error(
          `Shipment ${shipmentId} — terminal carrier error: ${classification.safeMessage}`,
        );
        // Don't retry terminal errors
        return;
      }

      // RETRYABLE errors: update retry count, let handleFailure manage outbox
      await this.withWorkerContext(() => this.db.db
        .update(shipments)
        .set({
          carrierCreateStatus: 'PENDING' as any,
          carrierCreateError: classification.safeMessage,
          carrierCreateErrorClass: classification.decision,
          carrierCreateRetries: (shipment.carrierCreateRetries || 0) + 1,
          updatedAt: new Date(),
        })
        .where(eq(shipments.id, shipmentId)), activeOrgId);

      // Re-throw so handleFailure manages the outbox event
      throw err;
    }
  }

  /**
   * Handle shipping.carrier.cancel.
   *
   * M7.3-B.3.3.1 — Cancellation Execution Foundation.
   *
   * Flow:
   *   1. Load shipment by aggregateId
   *   2. Idempotent guard: SUCCEEDED / NOT_REQUIRED → skip
   *   3. Resolve provider
   *   4. Manual / unsupported → NOT_REQUIRED
   *   5. Missing carrierPickupId → FAILED
   *   6. Check circuit breaker
   *   7. PENDING → IN_PROGRESS
   *   8. Build CancelPickupRequest, call provider.cancelPickup()
   *   9. Deterministic outcome: SUCCEEDED / FAILED / NOT_REQUIRED
   *
   * B3.3.1 scope: only deterministic outcomes. No RETRY, no UNKNOWN.
   * Timeout/indeterminate errors are marked FAILED with a clear marker;
   * B3.3.3 will upgrade these to UNKNOWN.
   */
  private async handleCancel(event: any): Promise<void> {
    const shipmentId = event.aggregateId;
    if (!shipmentId) throw new Error('shipping.carrier.cancel requires aggregateId (shipmentId)');

    // 1. Load shipment
    const shipment = await this.withWorkerContext(() => this.db.db.query.shipments.findFirst({
      where: eq(shipments.id, shipmentId),
    }));
    if (!shipment) throw new Error(`Shipment ${shipmentId} not found`);

    const activeOrgId = await this.assertOutboxTenantMatchesShipment(event, shipment);

    // 2. Idempotent guard
    const cancelStatus = shipment.carrierCancelStatus as string | null;
    if (cancelStatus === 'SUCCEEDED') {
      this.logger.log(`Shipment ${shipmentId} already SUCCEEDED — skipping cancel.`);
      return;
    }
    if (cancelStatus === 'NOT_REQUIRED') {
      this.logger.log(`Shipment ${shipmentId} already NOT_REQUIRED — skipping cancel.`);
      return;
    }
    // A human-verified NOT_CANCELLED result is terminal for this outbox event.
    // Do not let a stale/replayed event turn operator evidence into another
    // external cancellation attempt. A separate admin action is required.
    if (cancelStatus === 'FAILED' && shipment.carrierCancelErrorClass === 'manual_verification') {
      this.logger.log(`Shipment ${shipmentId} pickup cancellation was manually verified as not cancelled; skipping automatic retry.`);
      return;
    }

    // 3. Resolve provider
    const providerKey = shipment.shippingProviderKey || 'manual-driver';
    const provider = this.registry.findProvider(providerKey);
    if (!provider) {
      throw new Error(`Provider '${providerKey}' not found in registry`);
    }

    // 4. Manual provider → NOT_REQUIRED
    if (provider.type === 'MANUAL') {
      await this.withWorkerContext(() => this.db.db
        .update(shipments)
        .set({
          carrierCancelStatus: 'NOT_REQUIRED' as any,
          carrierCancelAttemptedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(shipments.id, shipmentId)), activeOrgId);
      this.logger.log(`Shipment ${shipmentId} — manual provider, cancel NOT_REQUIRED.`);
      return;
    }

    // 5. Check provider capability
    if (!provider.capabilities.canCancelPickup) {
      await this.withWorkerContext(() => this.db.db
        .update(shipments)
        .set({
          carrierCancelStatus: 'NOT_REQUIRED' as any,
          carrierCancelAttemptedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(shipments.id, shipmentId)), activeOrgId);
      this.logger.log(
        `Shipment ${shipmentId} — provider ${providerKey} cannot cancel pickup → NOT_REQUIRED.`,
      );
      return;
    }

    // 6. Verify carrierPickupId exists
    if (!shipment.carrierPickupId) {
      await this.withWorkerContext(() => this.db.db
        .update(shipments)
        .set({
          carrierCancelStatus: 'FAILED' as any,
          carrierCancelError: 'No carrierPickupId on shipment — cannot cancel',
          carrierCancelErrorClass: 'validation',
          carrierCancelAttemptedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(shipments.id, shipmentId)), activeOrgId);
      this.logger.warn(`Shipment ${shipmentId} — no carrierPickupId for cancel.`);
      return;
    }

    // 7. Circuit breaker check
    const cbScope = CarrierCircuitBreaker.scopeKey(providerKey);
    if (!this.circuitBreaker.canRequest(cbScope)) {
      this.logger.warn(
        `Circuit breaker OPEN for ${providerKey} — cannot cancel shipment ${shipmentId}`,
      );
      throw new RetryableCarrierError(`Circuit breaker open for ${providerKey}`, {
        providerKey,
        operation: 'cancelPickup',
      });
    }

    // 8. Atomically claim the pickup-cancellation operation. A previous
    // IN_PROGRESS claim is reclaimable only after the carrier event lease
    // window has expired; an active event heartbeat prevents that overlap.
    const claimAt = new Date();
    const staleClaimBefore = new Date(claimAt.getTime() - ShippingCarrierWorker.LEASE_TIMEOUT_MS);
    const claimed = await this.withWorkerContext(() => this.db.db
      .update(shipments)
      .set({
        carrierCancelStatus: 'IN_PROGRESS' as any,
        carrierCancelAttemptedAt: claimAt,
        carrierCancelIdempotencyKey: `carrier-cancel:${shipmentId}`,
        updatedAt: claimAt,
      })
      .where(and(
        eq(shipments.id, shipmentId),
        or(
          isNull(shipments.carrierCancelStatus),
          inArray(shipments.carrierCancelStatus, ['PENDING', 'RETRY', 'FAILED']),
          and(
            eq(shipments.carrierCancelStatus, 'IN_PROGRESS'),
            lt(shipments.carrierCancelAttemptedAt, staleClaimBefore),
          ),
        ),
      ))
      .returning({ id: shipments.id }), activeOrgId);
    if (claimed.length !== 1) {
      this.logger.log(`Shipment ${shipmentId} pickup cancellation is already owned or terminal; skipping provider call.`);
      return;
    }

    // 9. Build CancelPickupRequest
    const cancelRequest: CancelPickupRequest = {
      carrierPickupId: shipment.carrierPickupId,
      storeId: shipment.storeId,
      shipmentId,
    };

    try {
      const result = await provider.cancelPickup(cancelRequest);

      // Unsupported result → NOT_REQUIRED
      if (!result.supported) {
        await this.withWorkerContext(() => this.db.db
          .update(shipments)
          .set({
            carrierCancelStatus: 'NOT_REQUIRED' as any,
            carrierCancelAttemptedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(and(
            eq(shipments.id, shipmentId),
            eq(shipments.carrierCancelStatus, 'IN_PROGRESS'),
            eq(shipments.carrierCancelAttemptedAt, claimAt),
          )), activeOrgId);
        this.logger.log(`Shipment ${shipmentId} — cancelPickup unsupported → NOT_REQUIRED.`);
        return;
      }

      // Success → SUCCEEDED
      if (result.cancelled) {
        await this.withWorkerContext(() => this.db.db
          .update(shipments)
          .set({
            carrierCancelStatus: 'SUCCEEDED' as any,
            carrierCancelError: null,
            carrierCancelErrorClass: null,
            carrierCancelAttemptedAt: new Date(),
            cancelledAt: new Date(),
            cancellationReason: 'Carrier pickup cancelled via worker',
            updatedAt: new Date(),
          })
          .where(and(
            eq(shipments.id, shipmentId),
            eq(shipments.carrierCancelStatus, 'IN_PROGRESS'),
            eq(shipments.carrierCancelAttemptedAt, claimAt),
          )), activeOrgId);

        this.circuitBreaker.recordSuccess(cbScope);
        this.logger.log(`Shipment ${shipmentId} — carrier cancel SUCCEEDED.`);
        return;
      }

      // Business failure → FAILED (deterministic, no blind retry)
      await this.withWorkerContext(() => this.db.db
        .update(shipments)
        .set({
          carrierCancelStatus: 'FAILED' as any,
          carrierCancelError: (result.reason || 'Carrier cancel failed').slice(0, 2000),
          carrierCancelErrorClass: 'business_failure',
          carrierCancelAttemptedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(
            eq(shipments.id, shipmentId),
            eq(shipments.carrierCancelStatus, 'IN_PROGRESS'),
            eq(shipments.carrierCancelAttemptedAt, claimAt),
          )), activeOrgId);

      this.circuitBreaker.recordFailure(cbScope);
      this.logger.warn(`Shipment ${shipmentId} — carrier cancel FAILED: ${result.reason}`);
    } catch (err: any) {
      this.circuitBreaker.recordFailure(cbScope);
      const classification = classifyCarrierError(err);
      const isTimeout = this.isTimeoutError(err);
      const errMsg = (err?.message || '').toLowerCase();

      // INDETERMINATE TRANSPORT FAILURE (B.3.3.3):
      //   Timeout / ECONNRESET / ECONNABORTED / socket hang up / aborted.
      //   The carrier MAY have processed the cancellation. We cannot know.
      //   → UNKNOWN (never FAILED, never blind retry).
      //   → recovery token: CANCEL_TIMEOUT for timeout/etimedout,
      //     CANCEL_UNKNOWN for other transport failures.
      //   → nextReconciliationAt = NOW() for immediate reconciliation.
      //   → carrier_cancel_retries reset to 0 (reconciliation attempt counter).
      if (isTimeout) {
        const isPureTimeout = errMsg.includes('timeout') || errMsg.includes('etimedout');
        const recoveryToken = isPureTimeout ? 'CANCEL_TIMEOUT' : 'CANCEL_UNKNOWN';

        await this.withWorkerContext(() => this.db.db
          .update(shipments)
          .set({
            carrierCancelStatus: 'UNKNOWN' as any,
            carrierCancelError: classification.safeMessage.slice(0, 2000),
            carrierCancelErrorClass: 'timeout',
            carrierCancelAttemptedAt: new Date(),
            recoveryStatus: recoveryToken as any,
            nextReconciliationAt: new Date(),
            carrierCancelRetries: 0,
            updatedAt: new Date(),
          })
          .where(and(
            eq(shipments.id, shipmentId),
            eq(shipments.carrierCancelStatus, 'IN_PROGRESS'),
            eq(shipments.carrierCancelAttemptedAt, claimAt),
          )), activeOrgId);
        this.logger.warn(
          `Shipment ${shipmentId} — indeterminate cancel (${recoveryToken}), ` +
            `marked UNKNOWN. Reconciliation scheduled.`,
        );
        return;
      }

      // TERMINAL / UNSUPPORTED:
      //   Auth, validation, 404, business failure, malformed response, etc.
      //   B3.3.1 behavior preserved — FAILED, no re-throw.
      if (classification.decision === 'terminal' || classification.decision === 'unsupported') {
        await this.withWorkerContext(() => this.db.db
          .update(shipments)
          .set({
            carrierCancelStatus: 'FAILED' as any,
            carrierCancelError: classification.safeMessage.slice(0, 2000),
            carrierCancelErrorClass: classification.decision,
            carrierCancelAttemptedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(and(
            eq(shipments.id, shipmentId),
            eq(shipments.carrierCancelStatus, 'IN_PROGRESS'),
            eq(shipments.carrierCancelAttemptedAt, claimAt),
          )), activeOrgId);

        this.logger.error(
          `Shipment ${shipmentId} — cancel terminal error (${classification.decision}): ${classification.safeMessage}`,
        );
        return;
      }

      // RETRYABLE (retry / backoff):
      //   B3.3.2 — increment carrierCancelRetries, persist safe error,
      //   set status back to PENDING, re-throw for handleFailure() →
      //   CarrierRetryPolicy → outbox PENDING + nextAttemptAt.
      //   Follows the same pattern as handleCreate() retryable path.
      await this.withWorkerContext(() => this.db.db
        .update(shipments)
        .set({
          carrierCancelStatus: 'PENDING' as any,
          carrierCancelError: classification.safeMessage.slice(0, 2000),
          carrierCancelErrorClass: classification.decision,
          carrierCancelRetries: (shipment.carrierCancelRetries || 0) + 1,
          carrierCancelAttemptedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(
            eq(shipments.id, shipmentId),
            eq(shipments.carrierCancelStatus, 'IN_PROGRESS'),
            eq(shipments.carrierCancelAttemptedAt, claimAt),
          )), activeOrgId);

      this.logger.warn(
        `Shipment ${shipmentId} — cancel retryable error (${classification.decision}), ` +
          `retries: ${(shipment.carrierCancelRetries || 0) + 1}. Re-throwing for outbox retry.`,
      );
      throw err;
    }
  }

  /**
   * Handle shipping.carrier.label.
   */
  private async handleLabel(event: any): Promise<void> {
    const shipmentId = event.aggregateId as string | undefined;
    const eventId = event.id as string | undefined;
    if (!shipmentId) {
      throw new NonRetryableCarrierError(
        'shipping.carrier.label requires aggregateId (shipmentId)',
        { providerKey: 'unknown', operation: 'generateLabel' },
      );
    }
    if (
      !eventId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId)
    ) {
      throw new NonRetryableCarrierError(
        'shipping.carrier.label requires a UUID outbox event id for idempotent persistence',
        { providerKey: 'unknown', operation: 'generateLabel' },
      );
    }

    const shipment = await this.withWorkerContext(() => this.db.db.query.shipments.findFirst({
      where: eq(shipments.id, shipmentId),
    }));
    if (!shipment) {
      throw new NonRetryableCarrierError(`Shipment ${shipmentId} not found`, {
        providerKey: 'unknown',
        operation: 'generateLabel',
      });
    }
    const activeOrgId = await this.assertOutboxTenantMatchesShipment(event, shipment);

    // The outbox event ID is the stable identity for both the object key and
    // shipment_labels row. Providers must explicitly guarantee idempotent label
    // generation before retries are allowed to reuse this persistence identity.
    const existingLabel = await this.withWorkerContext(() => this.db.db.query.shipmentLabels.findFirst({
      where: eq(shipmentLabels.id, eventId),
    }), activeOrgId);
    if (existingLabel) {
      this.logger.log(`Shipment label event ${eventId} already persisted — skipping.`);
      return;
    }

    const providerKey = shipment.shippingProviderKey || 'manual-driver';
    const provider = this.registry.findProvider(providerKey);
    if (!provider) {
      throw new NonRetryableCarrierError(
        `Provider '${providerKey}' is not registered for label generation`,
        { providerKey, operation: 'generateLabel' },
      );
    }
    if (!provider.capabilities.canGenerateLabel) {
      throw new NonRetryableCarrierError(
        `Provider '${providerKey}' does not support label generation`,
        { providerKey, operation: 'generateLabel' },
      );
    }

    const supportsIdempotentLabelRetry = provider.supportsIdempotentGenerateLabelRetry();
    const eventPayload = event.payload && typeof event.payload === 'object' && !Array.isArray(event.payload)
      ? event.payload as Record<string, unknown>
      : {};
    const labelGenerationAttempted = !supportsIdempotentLabelRetry;

    if (labelGenerationAttempted) {
      if (eventPayload['labelGenerationAttempted'] === true) {
        throw new NonRetryableCarrierError(
          'Carrier label generation was already attempted for this event but no label was persisted; automatic retry is suppressed pending manual reconciliation.',
          { providerKey, operation: 'generateLabel' },
        );
      }

      const attemptMarker = {
        labelGenerationAttempted: true,
        labelGenerationProviderKey: providerKey,
      };
      const marked = await this.withWorkerContext(() => this.db.db
        .update(outboxEvents)
        .set({
          payload: sql`COALESCE(${outboxEvents.payload}, '{}'::jsonb) || ${JSON.stringify(attemptMarker)}::jsonb`,
        })
        .where(and(
          eq(outboxEvents.id, eventId),
          eq(outboxEvents.status, 'PROCESSING'),
          eq(outboxEvents.lockedBy, this.workerId),
        ))
        .returning({ id: outboxEvents.id }), activeOrgId);

      if (!marked.length) {
        throw new RetryableCarrierError(
          'Could not persist the label-generation attempt marker; the carrier was not contacted.',
          { providerKey, operation: 'generateLabel' },
        );
      }
      event.payload = { ...eventPayload, ...attemptMarker };
    }

    try {
      const result = await provider.generateLabel(shipmentId);
      if (!result.supported) {
        throw new NonRetryableCarrierError(
          result.reason ?? 'Carrier provider declined label generation',
          { providerKey, operation: 'generateLabel' },
        );
      }

      // Provider label URLs are untrusted input. Reuse the carrier-specific
      // HTTPS/host/DNS allowlist before downloading; redirects are rejected below.
      let labelUrl: URL;
      try {
        labelUrl = new URL(result.labelData);
      } catch {
        throw new NonRetryableCarrierError('Carrier label URL is invalid', {
          providerKey,
          operation: 'downloadLabel',
        });
      }
      if (labelUrl.username || labelUrl.password) {
        throw new NonRetryableCarrierError(
          'Carrier label URL must not contain embedded credentials',
          { providerKey, operation: 'downloadLabel' },
        );
      }
      const validation = await carrierEndpointAllowlistRegistry.validateForProvider(
        result.labelData,
        providerKey,
        true,
      );
      if (!validation.valid) {
        // Never include the provider URL or validator reason in logs/errors: a
        // temporary label URL may contain a signed query token.
        throw new NonRetryableCarrierError('Carrier label URL failed SSRF validation', {
          providerKey,
          operation: 'downloadLabel',
        });
      }

      const maxLabelBytes = 10 * 1024 * 1024;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15_000);
      let pdf: Buffer;
      try {
        const response = await fetch(result.labelData, {
          method: 'GET',
          headers: { Accept: 'application/pdf, application/octet-stream' },
          redirect: 'error',
          signal: controller.signal,
        });

        if (response.status === 429 || response.status >= 500) {
          try {
            await response.body?.cancel();
          } catch {
            /* Ignore response cleanup errors. */
          }
          throw new RetryableCarrierError(`Carrier label download returned HTTP ${response.status}`, {
            providerKey,
            operation: 'downloadLabel',
          });
        }
        if (!response.ok) {
          try {
            await response.body?.cancel();
          } catch {
            /* Ignore response cleanup errors. */
          }
          throw new NonRetryableCarrierError(
            `Carrier label download returned HTTP ${response.status}`,
            { providerKey, operation: 'downloadLabel' },
          );
        }

        const contentType = ((response.headers.get('content-type') || '').split(';')[0] ?? '')
          .trim()
          .toLowerCase();
        if (!['application/pdf', 'application/octet-stream'].includes(contentType)) {
          try {
            await response.body?.cancel();
          } catch {
            /* Ignore response cleanup errors. */
          }
          throw new NonRetryableCarrierError('Carrier label response is not a PDF document', {
            providerKey,
            operation: 'downloadLabel',
          });
        }

        const declaredLength = Number(response.headers.get('content-length') || 0);
        if (declaredLength > maxLabelBytes) {
          try {
            await response.body?.cancel();
          } catch {
            /* Ignore response cleanup errors. */
          }
          throw new NonRetryableCarrierError('Carrier label exceeds the 10 MiB size limit', {
            providerKey,
            operation: 'downloadLabel',
          });
        }
        if (!response.body) {
          throw new NonRetryableCarrierError('Carrier label response has no body', {
            providerKey,
            operation: 'downloadLabel',
          });
        }

        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let totalBytes = 0;
        try {
          while (true) {
            const chunk = await reader.read();
            if (chunk.done) break;
            totalBytes += chunk.value.byteLength;
            if (totalBytes > maxLabelBytes) {
              try {
                await reader.cancel();
              } catch {
                /* Preserve the size-limit error. */
              }
              throw new NonRetryableCarrierError('Carrier label exceeds the 10 MiB size limit', {
                providerKey,
                operation: 'downloadLabel',
              });
            }
            chunks.push(chunk.value);
          }
        } finally {
          reader.releaseLock();
        }

        pdf = Buffer.concat(
          chunks.map((chunk) => Buffer.from(chunk)),
          totalBytes,
        );
        if (pdf.length < 5 || pdf.subarray(0, 5).toString('ascii') !== '%PDF-') {
          throw new NonRetryableCarrierError(
            'Carrier label payload does not have a valid PDF signature',
            { providerKey, operation: 'downloadLabel' },
          );
        }
    } catch (error) {
      if (error instanceof NonRetryableCarrierError || error instanceof RetryableCarrierError) {
        throw error;
      }
      if (controller.signal.aborted) {
        throw new RetryableCarrierError('Carrier label download timed out', {
          providerKey,
          operation: 'downloadLabel',
        });
      }
      throw new RetryableCarrierError('Carrier label download failed', {
        providerKey,
        operation: 'downloadLabel',
      });
    } finally {
      // Keep the timeout active through response-body streaming, not just headers.
      clearTimeout(timeout);
    }

    const bucket = process.env['S3_UPLOADS_BUCKET'] || 'scs-uploads';
    const storageKey = `shipping-labels/${shipmentId}/${eventId}.pdf`;
    await this.storage
      .putObject({
        bucket,
        key: storageKey,
        body: pdf,
        contentType: 'application/pdf',
        metadata: {
          'shipment-id': shipmentId,
          'provider-key': providerKey,
          'outbox-event-id': eventId,
        },
      })
      .catch(() => {
        throw new RetryableCarrierError('Could not persist carrier label object to storage', {
          providerKey,
          operation: 'persistLabel',
        });
      });

    try {
      await this.withWorkerContext(() => this.db.db
        .insert(shipmentLabels)
        .values({
          id: eventId,
          shipmentId,
          labelNumber: shipment.carrierShipmentId?.slice(0, 120) || null,
          storageKey,
          mimeType: 'application/pdf',
          sizeBytes: pdf.length,
          trackingUrl: null,
          isVoid: false,
          providerKey,
          labelType: 'SHIPPING',
          createdAt: new Date(),
        }), activeOrgId);
    } catch {
      // An overlapping retry may have committed the same event's metadata while
      // this insert failed. Never delete an object that a committed row references.
      let persistedLabel: any = null;
      try {
        persistedLabel = await this.withWorkerContext(
          () => this.db.db.query.shipmentLabels.findFirst({
            where: eq(shipmentLabels.id, eventId),
          }),
          activeOrgId,
        );
      } catch (lookupError: any) {
        // Metadata state is unknown. Persist a delayed cleanup obligation; the
        // cleanup worker rechecks every reference while holding the outbox row lock.
        this.logger.error(
          `Could not verify carrier label metadata after insert failure for event ${eventId}; scheduling guarded cleanup: ${lookupError?.message}`,
        );
      }

      if (persistedLabel) {
        if (persistedLabel.shipmentId === shipmentId && persistedLabel.storageKey === storageKey) {
          this.logger.log(`Carrier label event ${eventId} was persisted by a concurrent retry — skipping compensation.`);
          return;
        }
        throw new NonRetryableCarrierError('Carrier label event is already linked to different metadata', {
          providerKey,
          operation: 'persistLabel',
        });
      }

      try {
        await this.withWorkerContext(() => this.db.db
          .insert(carrierLabelCleanupIntents)
          .values({
            id: crypto.randomUUID(),
            eventId,
            shipmentId,
            storageBucket: bucket,
            storageKey,
            status: 'PENDING',
            attemptCount: 0,
            nextAttemptAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
            createdAt: new Date(),
            updatedAt: new Date(),
          })
          .onConflictDoNothing({ target: carrierLabelCleanupIntents.eventId }), activeOrgId);
      } catch (obligationError: any) {
        this.logger.error(
          `CRITICAL: could not persist carrier label cleanup obligation for event ${eventId}; object ${storageKey} may be orphaned: ${obligationError?.message}`,
        );
        throw new RetryableCarrierError('Could not persist carrier label cleanup obligation', {
          providerKey,
          operation: 'persistLabel',
        });
      }
      throw new RetryableCarrierError('Could not persist carrier label metadata; durable cleanup was scheduled', {
        providerKey,
        operation: 'persistLabel',
      });
    }

    this.logger.log(`Persisted carrier PDF label for shipment ${shipmentId} (${pdf.length} bytes)`);
    } catch (error) {
      if (labelGenerationAttempted && error instanceof RetryableCarrierError) {
        throw new NonRetryableCarrierError(
          'Carrier label generation was attempted but the label was not persisted; automatic retry is suppressed pending manual reconciliation.',
          { providerKey, operation: 'generateLabel' },
        );
      }
      throw error;
    }
  }

  /**
   * Handle shipping.carrier.track.
   * Basic implementation — delegates to provider.getTrackingInfo().
   */
  private async handleTrack(event: any): Promise<void> {
    const shipmentId = event.aggregateId;
    if (!shipmentId) throw new Error('shipping.carrier.track requires aggregateId (shipmentId)');

    const shipment = await this.withWorkerContext(() => this.db.db.query.shipments.findFirst({
      where: eq(shipments.id, shipmentId),
    }));
    if (!shipment) throw new Error(`Shipment ${shipmentId} not found`);
    const activeOrgId = await this.assertOutboxTenantMatchesShipment(event, shipment);

    if (!shipment.carrierTrackingId) {
      this.logger.warn(`Shipment ${shipmentId} has no tracking ID — skipping track poll.`);
      return;
    }

    const providerKey = shipment.shippingProviderKey || 'aramex';
    const provider = this.registry.findProvider(providerKey);
    if (!provider) {
      this.logger.warn(`Provider '${providerKey}' not found for tracking poll.`);
      return;
    }

    // Check circuit breaker
    const cbScope = CarrierCircuitBreaker.scopeKey(providerKey);
    if (!this.circuitBreaker.canRequest(cbScope)) {
      this.logger.warn(`Circuit breaker OPEN for ${providerKey} — skipping track poll.`);
      return;
    }

    try {
      const trackingInfo = await provider.getTrackingInfo(
        shipment.carrierTrackingId,
        shipment.storeId,
      );
      this.circuitBreaker.recordSuccess(cbScope);

      if (trackingInfo) {
        await this.withWorkerContext(() => this.db.db
          .update(shipments)
          .set({
            carrierStatusRaw: trackingInfo.status || null,
            lastCarrierSyncAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(shipments.id, shipmentId)), activeOrgId);

        this.logger.log(`Shipment ${shipmentId} tracking updated: ${trackingInfo.status}`);
      }
    } catch (err: any) {
      this.circuitBreaker.recordFailure(cbScope);
      this.logger.error(`Tracking poll failed for ${shipmentId}: ${err?.message}`);
      throw err;
    }
  }

  /**
   * Handle shipping.carrier.webhook.retry — async webhook re-processing.
   *
   * M7.2.4-A: Replaces the previous no-op implementation.
   *
   * Flow:
   *   1. Load the original carrier_webhook_events row by aggregateId (webhookEventId)
   *   2. Idempotent guard: if already processed, no-op
   *   3. Re-attempt shipment linkage (may have failed originally due to timing)
   *   4. Mark as processed on success
   *   5. On failure: re-throw so handleFailure manages outbox retry
   *
   * The persisted webhook event is the authoritative retry source.
   * No external carrier re-delivery is required — this is an internal retry
   * of an already authenticated/persisted webhook event.
   */
  private async handleWebhookRetry(event: any): Promise<void> {
    const webhookEventId = event.aggregateId;
    if (!webhookEventId) {
      throw new Error('shipping.carrier.webhook.retry requires aggregateId (webhookEventId)');
    }

    // This first lookup is a system-worker operation. Tenant context is only
    // selected after a credential or previously linked shipment establishes it.
    const webhookEvent = await this.withWorkerContext(() =>
      this.db.db.query.carrierWebhookEvents.findFirst({
        where: eq(carrierWebhookEvents.id, webhookEventId),
      }),
    );

    if (!webhookEvent) {
      this.logger.warn(`Webhook retry: event ${webhookEventId} not found — skipping.`);
      return;
    }
    if (webhookEvent.processed) {
      this.logger.log(`Webhook retry: event ${webhookEventId} already processed — skipping.`);
      return;
    }

    this.logger.log(
      `Webhook retry: re-processing event ${webhookEventId} ` +
        `(provider: ${webhookEvent.providerKey}, external: ${webhookEvent.externalDeliveryId})`,
    );

    let activeOrgId: string | undefined;
    try {
      // A persisted shipment link never substitutes for the credential that
      // authenticated the inbound webhook. Legacy rows without a credential
      // binding are quarantined for manual review, even when shipment_id exists.
      if (!webhookEvent.credentialId) {
        throw new NonRetryableCarrierError(
          'Legacy webhook event has no authenticated credential binding; manual review required',
          { providerKey: webhookEvent.providerKey, operation: 'webhook.retry' },
        );
      }

      const credential = await this.withWorkerContext(() =>
        this.db.db.query.carrierCredentials.findFirst({
          where: eq(carrierCredentials.id, webhookEvent.credentialId!),
        }),
      );

      if (!credential || !credential.isActive) {
        throw new NonRetryableCarrierError(
          'Webhook credential is missing, inactive or was deleted',
          { providerKey: webhookEvent.providerKey, operation: 'webhook.retry' },
        );
      }
      if (credential && credential.providerKey !== webhookEvent.providerKey) {
        throw new NonRetryableCarrierError(
          'Webhook event provider does not match its bound credential',
          { providerKey: webhookEvent.providerKey, operation: 'webhook.retry' },
        );
      }

      if (!webhookEvent.shipmentId) {
        if (!credential) {
          throw new NonRetryableCarrierError(
            'Unlinked legacy webhook event has no unambiguous credential binding',
            { providerKey: webhookEvent.providerKey, operation: 'webhook.retry' },
          );
        }

        const resolution = await this.withWorkerContext(
          () =>
            this.webhookRouting.resolveShipmentForCredential(
              credential,
              webhookEvent.providerKey,
              webhookEvent.externalDeliveryId,
            ),
          credential.orgId,
        );

        if (resolution.status === 'AMBIGUOUS') {
          throw new NonRetryableCarrierError(
            'Ambiguous carrier shipment reference within credential organization',
            { providerKey: webhookEvent.providerKey, operation: 'webhook.retry' },
          );
        }
        if (resolution.status === 'NOT_FOUND') {
          throw new RetryableCarrierError(
            'No matching shipment found yet for this credential and provider reference',
            { providerKey: webhookEvent.providerKey, operation: 'webhook.retry' },
          );
        }

        activeOrgId = await this.assertOutboxTenantMatchesShipment(
          { organizationId: credential.orgId },
          resolution.shipment,
          credential.orgId,
        );
        await this.withWorkerContext(
          async () => {
            await this.db.db
              .update(carrierWebhookEvents)
              .set({ shipmentId: resolution.shipment.id })
              .where(eq(carrierWebhookEvents.id, webhookEventId));
          },
          activeOrgId,
        );

        this.logger.log(
          `Webhook retry: linked event ${webhookEventId} to shipment ${resolution.shipment.id}`,
        );
      } else {
        const shipment = await this.withWorkerContext(() =>
          this.db.db.query.shipments.findFirst({
            where: eq(shipments.id, webhookEvent.shipmentId!),
          }),
        );
        if (!shipment) {
          throw new NonRetryableCarrierError(
            'Previously linked webhook shipment no longer exists',
            { providerKey: webhookEvent.providerKey, operation: 'webhook.retry' },
          );
        }
        activeOrgId = await this.assertOutboxTenantMatchesShipment(
          credential ? { organizationId: credential.orgId } : {},
          shipment,
          credential?.orgId,
        );
      }

      await this.withWorkerContext(
        async () => {
          await this.db.db
            .update(carrierWebhookEvents)
            .set({
              processed: true,
              processedAt: new Date(),
              processingError: null,
            })
            .where(eq(carrierWebhookEvents.id, webhookEventId));
        },
        activeOrgId,
      );

      this.observability.incrementCounter('carrier_webhook_total', webhookEvent.providerKey);
      this.logger.log(`Webhook retry: event ${webhookEventId} processed successfully.`);
    } catch (processingErr: any) {
      const safeMessage = classifyCarrierError(processingErr).safeMessage;
      await this.withWorkerContext(
        async () => {
          await this.db.db
            .update(carrierWebhookEvents)
            .set({
              processed: false,
              processingError: safeMessage.slice(0, 2000),
            })
            .where(eq(carrierWebhookEvents.id, webhookEventId));
        },
        activeOrgId,
      );

      this.observability.incrementCounter(
        'carrier_webhook_failures_total',
        webhookEvent.providerKey,
      );
      this.logger.error(`Webhook retry: event ${webhookEventId} failed: ${safeMessage}`);
      throw processingErr;
    }
  }

  private async handleFailure(eventId: string, event: any, err: any): Promise<void> {
    const attempts = (event.attempts || 0) + 1;
    const classification = this.retryPolicy.classify(err, attempts);

    let newStatus: string;
    if (classification.isFinal) {
      newStatus = 'DEAD_LETTER';
    } else {
      newStatus = 'PENDING';
    }

    await this.withWorkerContext(() => this.db.db
      .update(outboxEvents)
      .set({
        status: newStatus,
        attempts,
        lastError: classification.safeMessage,
        nextAttemptAt: classification.nextAttemptAt,
        lockedAt: null,
        lockedBy: null,
      })
      .where(and(
        eq(outboxEvents.id, eventId),
        eq(outboxEvents.status, 'PROCESSING'),
        eq(outboxEvents.lockedBy, this.workerId),
      )));

    this.logger.error(
      `Carrier event ${event.eventType} failed (attempt ${attempts}): ` +
        `${classification.safeMessage} → ${newStatus}`,
    );
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  /**
   * Detect timeout/uncertain-result errors.
   * These are errors where we cannot know if the carrier actually processed the request.
   */
  private isTimeoutError(err: any): boolean {
    if (!err) return false;
    const msg = (err.message || '').toLowerCase();
    return (
      msg.includes('timeout') ||
      msg.includes('etimedout') ||
      msg.includes('econnreset') ||
      msg.includes('econnaborted') ||
      msg.includes('socket hang up') ||
      msg.includes('aborted')
    );
  }
}
