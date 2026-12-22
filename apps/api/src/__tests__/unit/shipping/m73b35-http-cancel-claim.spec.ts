import { describe, expect, it, vi } from 'vitest';
import { ShipmentOperationsController } from '../../../modules/shipping/shipment-operations.controller';

function buildController() {
  const shipment = {
    id: 'shipment-http-cancel-1',
    storeId: 'store-1',
    orderId: 'order-1',
    status: 'PREPARING',
    cancelledAt: null,
    cancellationReason: null,
    shippingProviderKey: 'test-carrier',
    carrierShipmentId: 'carrier-shipment-1',
    shipmentCancelStatus: null,
  };
  let readCount = 0;
  const findFirst = vi.fn(async () => {
    readCount += 1;
    return readCount > 2 ? { ...shipment, shipmentCancelStatus: 'IN_PROGRESS' } : shipment;
  });
  let claimCount = 0;
  const update = vi.fn(() => ({
    set: vi.fn(() => ({
      where: vi.fn(() => ({
        returning: vi.fn(async () => {
          claimCount += 1;
          return claimCount === 1 ? [{ id: shipment.id }] : [];
        }),
      })),
    })),
  }));
  const txUpdate = vi.fn(() => ({
    set: vi.fn(() => ({
      where: vi.fn(() => ({
        returning: vi.fn().mockResolvedValue([{ id: shipment.id }]),
      })),
    })),
  }));
  const insertValues = vi.fn().mockResolvedValue(undefined);
  const db = {
    query: { shipments: { findFirst } },
    update,
    transaction: vi.fn(async (operation: (tx: any) => Promise<unknown>) =>
      operation({ update: txUpdate, insert: () => ({ values: insertValues }) }),
    ),
  };
  const provider = {
    type: 'CARRIER',
    capabilities: { canCancel: true },
    cancelShipment: vi.fn().mockResolvedValue({ supported: true, cancelled: true }),
  };
  const controller = Object.create(ShipmentOperationsController.prototype) as any;
  controller.db = {
    db,
    withActorContext: vi.fn(async (_context: unknown, operation: () => Promise<unknown>) => operation()),
  };
  controller.registry = { findProvider: vi.fn().mockReturnValue(provider) };
  controller.toCallerContext = vi.fn().mockReturnValue({
    sub: 'merchant-1',
    role: 'MERCHANT_OWNER',
    activeOrg: 'org-1',
  });
  controller.assertShipmentAccessible = vi.fn().mockResolvedValue('org-1');
  return { controller, provider, update, txUpdate, insertValues };
}

describe('HTTP shipment cancellation claim', () => {
  it('allows only one concurrent request to call the carrier and write the cancellation event', async () => {
    const { controller, provider, txUpdate, insertValues } = buildController();
    const user = { sub: 'merchant-1', role: 'MERCHANT_OWNER', activeOrg: 'org-1' };

    const results = await Promise.all([
      controller.cancelShipment('shipment-http-cancel-1', user, {}),
      controller.cancelShipment('shipment-http-cancel-1', user, {}),
    ]);

    expect(provider.cancelShipment).toHaveBeenCalledOnce();
    expect(txUpdate).toHaveBeenCalledOnce();
    expect(insertValues).toHaveBeenCalledOnce();
    expect(results.filter((result: any) => result.cancelled)).toHaveLength(1);
    expect(results.filter((result: any) => result.cancellationPending)).toHaveLength(1);
  });
});
