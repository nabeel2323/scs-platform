import { describe, expect, it, vi } from 'vitest';
import { CarrierAdminController } from '../../../modules/shipping/carrier-admin.controller';

describe('CarrierAdminController manual label retry authorization', () => {
  it('requires explicit not-generated confirmation and evidence', async () => {
    const transaction = vi.fn();
    const controller = Object.create(CarrierAdminController.prototype) as any;
    controller.db = { withActorContext: vi.fn(), db: { transaction } };

    await expect(controller.authorizeLabelRetry(
      { sub: 'admin-1', role: 'SUPER_ADMIN', activeOrg: null },
      'event-1',
      { resolution: 'CONFIRMED_NOT_GENERATED', evidence: 'too short' },
    )).rejects.toThrow('10–1000 characters');
    expect(controller.db.withActorContext).not.toHaveBeenCalled();
  });

  it('requeues only a dead-letter uncertain event after tenant and label checks', async () => {
    const selectRows = [
      [{
        id: 'event-1',
        eventType: 'shipping.carrier.label',
        aggregateId: 'shipment-1',
        payload: { labelGenerationAttempted: true, labelGenerationProviderKey: 'aramex' },
        status: 'DEAD_LETTER',
        attempts: 1,
      }],
      [{
        id: 'shipment-1',
        storeId: 'store-1',
        orderId: 'order-1',
        shippingProviderKey: 'aramex',
        carrierShipmentId: 'waybill-1',
      }],
      [{ orgId: 'org-1' }],
      [{ storeId: 'store-1' }],
      [],
    ];
    const select = vi.fn(() => {
      const chain: any = {
        from: () => chain,
        where: () => chain,
        for: () => chain,
        limit: () => Promise.resolve(selectRows.shift() ?? []),
      };
      return chain;
    });
    const returning = vi.fn().mockResolvedValue([{ id: 'event-1' }]);
    const updateWhere = vi.fn(() => ({ returning }));
    const set = vi.fn(() => ({ where: updateWhere }));
    const tx = { select, update: vi.fn(() => ({ set })) };
    const auditRecord = vi.fn().mockResolvedValue(undefined);
    const controller = Object.create(CarrierAdminController.prototype) as any;
    controller.db = {
      withActorContext: vi.fn(async (_context: unknown, operation: () => Promise<unknown>) => operation()),
      db: { transaction: vi.fn(async (operation: (tx: unknown) => Promise<unknown>) => operation(tx)) },
    };
    controller.audit = { record: auditRecord };

    const result = await controller.authorizeLabelRetry(
      { sub: 'admin-1', role: 'SUPER_ADMIN', activeOrg: null },
      'event-1',
      {
        resolution: 'CONFIRMED_NOT_GENERATED',
        evidence: 'Carrier portal checked; no label exists for this waybill.',
      },
    );

    expect(result).toEqual({
      eventId: 'event-1',
      shipmentId: 'shipment-1',
      providerKey: 'aramex',
      status: 'RETRY_AUTHORIZED',
    });
    expect(set).toHaveBeenCalledWith(expect.objectContaining({
      status: 'PENDING',
      attempts: 0,
      lockedAt: null,
      lockedBy: null,
    }));
    expect(auditRecord).toHaveBeenCalledWith(expect.objectContaining({
      action: 'carrier.label.retry.authorize',
      resourceId: 'event-1',
      orgId: 'org-1',
    }));
  });
});
