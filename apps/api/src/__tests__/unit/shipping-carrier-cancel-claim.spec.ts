import { describe, expect, it, vi } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import { ShippingCarrierWorker } from '../../modules/shipping/shipping-carrier.worker';

function buildWorker(claimedRows: Array<{ id: string }>) {
  let claimPredicate: unknown;
  const returning = vi.fn().mockResolvedValue(claimedRows);
  const where = vi.fn((predicate: unknown) => {
    claimPredicate = predicate;
    return { returning };
  });
  const set = vi.fn().mockReturnValue({ where });
  const update = vi.fn().mockReturnValue({ set });
  const shipment = {
    id: 'shipment-cancel-1',
    orderId: 'order-1',
    storeId: 'store-1',
    shippingProviderKey: 'test-carrier',
    carrierCancelStatus: 'PENDING',
    carrierPickupId: 'pickup-1',
    carrierCancelRetries: 0,
  };
  const provider = {
    type: 'CARRIER',
    capabilities: { canCancelPickup: true },
    cancelPickup: vi.fn().mockResolvedValue({ supported: true, cancelled: true }),
  };
  const database = {
    db: {
      query: { shipments: { findFirst: vi.fn().mockResolvedValue(shipment) } },
      update,
    },
    withActorContext: vi.fn(async (_context: unknown, operation: () => Promise<unknown>) => operation()),
  };
  const worker = Object.create(ShippingCarrierWorker.prototype) as any;
  worker.db = database;
  worker.workerId = 'cancel-claim-test-worker';
  worker.registry = { findProvider: vi.fn().mockReturnValue(provider) };
  worker.circuitBreaker = {
    canRequest: vi.fn().mockReturnValue(true),
    recordSuccess: vi.fn(),
    recordFailure: vi.fn(),
  };
  worker.logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  worker.assertOutboxTenantMatchesShipment = vi.fn().mockResolvedValue('org-1');
  return { worker, provider, update, claimPredicate: () => claimPredicate };
}

describe('ShippingCarrierWorker pickup cancellation claim', () => {
  it('does not call the carrier when another worker already owns the cancellation', async () => {
    const { worker, provider, claimPredicate } = buildWorker([]);
    await worker.handleCancel({
      aggregateId: 'shipment-cancel-1',
      storeId: 'store-1',
      organizationId: 'org-1',
    });

    expect(provider.cancelPickup).not.toHaveBeenCalled();
    const query = new PgDialect().sqlToQuery(claimPredicate() as any);
    expect(query.sql).toContain('"carrier_cancel_status"');
    expect(query.sql).toContain('"carrier_cancel_attempted_at"');
    expect(query.params).toEqual(expect.arrayContaining([
      'shipment-cancel-1',
      'IN_PROGRESS',
      'PENDING',
      'RETRY',
      'FAILED',
    ]));
  });

  it('does not retry a pickup cancellation that an admin manually verified as not cancelled', async () => {
    const { worker, provider, update } = buildWorker([]);
    const shipment = {
      id: 'shipment-cancel-1',
      orderId: 'order-1',
      storeId: 'store-1',
      shippingProviderKey: 'test-carrier',
      carrierCancelStatus: 'FAILED',
      carrierCancelErrorClass: 'manual_verification',
      carrierPickupId: 'pickup-1',
      carrierCancelRetries: 0,
    };
    worker.db.db.query.shipments.findFirst.mockResolvedValue(shipment);

    await worker.handleCancel({
      aggregateId: 'shipment-cancel-1',
      storeId: 'store-1',
      organizationId: 'org-1',
    });

    expect(provider.cancelPickup).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('calls the carrier only after the atomic claim succeeds', async () => {
    const { worker, provider, update } = buildWorker([{ id: 'shipment-cancel-1' }]);
    await worker.handleCancel({
      aggregateId: 'shipment-cancel-1',
      storeId: 'store-1',
      organizationId: 'org-1',
    });

    expect(provider.cancelPickup).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledTimes(2);
  });
});
