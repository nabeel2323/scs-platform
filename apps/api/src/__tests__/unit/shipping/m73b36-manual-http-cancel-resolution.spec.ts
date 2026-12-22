import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CarrierAdminController } from '../../../modules/shipping/carrier-admin.controller';

function buildController() {
  const shipment = {
    id: 'shipment-1',
    storeId: 'store-1',
    orderId: 'order-1',
    shipmentCancelStatus: 'UNKNOWN',
    carrierCancelStatus: 'UNKNOWN',
    carrierCancelAttemptedAt: new Date(Date.now() - 60_000),
    shipmentCancelAttemptedAt: new Date(Date.now() - 60_000),
    cancelledAt: null,
  };
  const updateReturning = vi.fn().mockResolvedValue([{ id: shipment.id }]);
  const updateWhere = vi.fn(() => ({ returning: updateReturning }));
  const updateSet = vi.fn(() => ({ where: updateWhere }));
  const update = vi.fn(() => ({ set: updateSet }));
  const insertValues = vi.fn().mockResolvedValue(undefined);
  const db = {
    withActorContext: vi.fn(async (_context: unknown, operation: () => Promise<unknown>) => operation()),
    db: {
      query: {
        shipments: { findFirst: vi.fn().mockResolvedValue(shipment) },
        stores: { findFirst: vi.fn().mockResolvedValue({ orgId: 'org-1' }) },
        orders: { findFirst: vi.fn().mockResolvedValue({ storeId: 'store-1' }) },
      },
      update,
      insert: vi.fn(() => ({ values: insertValues })),
    },
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const controller = new CarrierAdminController(
    {} as any,
    {} as any,
    {} as any,
    audit as any,
    db as any,
  );
  return { controller, db, audit, update, updateSet, insertValues };
}

describe('CarrierAdminController manual shipment cancellation resolution', () => {
  const admin = { sub: 'admin-1', role: 'SUPER_ADMIN', activeOrg: null } as any;

  it('records a verified carrier cancellation and its audit event atomically', async () => {
    const { controller, db, audit, insertValues } = buildController();

    await expect(controller.resolveShipmentCancellation(admin, 'shipment-1', {
      resolution: 'CANCELLED',
      evidence: 'Carrier portal confirms cancellation reference ABC-123.',
    })).resolves.toEqual({
      shipmentId: 'shipment-1',
      resolution: 'CANCELLED',
      shipmentCancelStatus: 'SUCCESS',
      localShipmentCancelled: true,
    });

    expect(db.withActorContext).toHaveBeenCalledOnce();
    expect(insertValues).toHaveBeenCalledWith(expect.objectContaining({
      shipmentId: 'shipment-1',
      eventType: 'CARRIER_CANCEL_CONFIRMED',
      actorType: 'ADMIN',
      metadata: expect.objectContaining({ manuallyResolved: true }),
    }));
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'carrier.shipment.cancel.resolve',
      resourceId: 'shipment-1',
    }));
  });

  it('records NOT_CANCELLED as failed without marking the local shipment cancelled', async () => {
    const { controller, updateSet, insertValues } = buildController();

    await expect(controller.resolveShipmentCancellation(admin, 'shipment-1', {
      resolution: 'NOT_CANCELLED',
      evidence: 'Carrier portal confirms the shipment is still active.',
    })).resolves.toEqual({
      shipmentId: 'shipment-1',
      resolution: 'NOT_CANCELLED',
      shipmentCancelStatus: 'FAILED',
      localShipmentCancelled: false,
    });

    expect(updateSet).toHaveBeenCalledWith(expect.objectContaining({
      shipmentCancelStatus: 'FAILED',
      shipmentCancelError: 'Admin verified carrier shipment was not cancelled.',
    }));
    expect(insertValues).toHaveBeenCalledWith(expect.objectContaining({
      eventType: 'CARRIER_CANCEL_REJECTED',
    }));
  });

  it('rejects a resolution without verification evidence', async () => {
    const { controller, db } = buildController();

    await expect(controller.resolveShipmentCancellation(admin, 'shipment-1', {
      resolution: 'NOT_CANCELLED',
      evidence: 'no',
    })).rejects.toBeInstanceOf(BadRequestException);

    expect(db.withActorContext).not.toHaveBeenCalled();
  });

  it('does not accept a stale or already-resolved claim when the compare-and-set misses', async () => {
    const { controller, audit, insertValues } = buildController();
    // Force the atomic claim update to lose its race.
    const db = (controller as any).db.db;
    db.update = vi.fn(() => ({
      set: vi.fn(() => ({
        where: vi.fn(() => ({ returning: vi.fn().mockResolvedValue([]) })),
      })),
    }));

    await expect(controller.resolveShipmentCancellation(admin, 'shipment-1', {
      resolution: 'NOT_CANCELLED',
      evidence: 'Carrier portal confirms the shipment remains active.',
    })).rejects.toBeInstanceOf(ConflictException);

    expect(insertValues).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
});


describe('CarrierAdminController manual pickup cancellation resolution', () => {
  const admin = { sub: 'admin-1', role: 'SUPER_ADMIN', activeOrg: null } as any;

  it('records verified pickup cancellation without cancelling the shipment', async () => {
    const { controller, db, audit, updateSet, insertValues } = buildController();

    await expect(controller.resolvePickupCancellation(admin, 'shipment-1', {
      resolution: 'CANCELLED',
      evidence: 'Carrier portal confirms pickup cancellation reference PU-123.',
    })).resolves.toEqual({
      shipmentId: 'shipment-1',
      resolution: 'CANCELLED',
      carrierCancelStatus: 'SUCCEEDED',
      localShipmentCancelled: false,
    });

    expect(db.withActorContext).toHaveBeenCalledOnce();
    expect(updateSet).toHaveBeenCalledWith(expect.objectContaining({
      carrierCancelStatus: 'SUCCEEDED',
      carrierCancelError: null,
    }));
    expect(insertValues).toHaveBeenCalledWith(expect.objectContaining({
      eventType: 'CARRIER_PICKUP_CANCEL_CONFIRMED',
      metadata: expect.objectContaining({
        manuallyResolved: true,
        operation: 'pickup-cancellation',
      }),
    }));
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'carrier.pickup.cancel.resolve',
      resourceId: 'shipment-1',
    }));
  });

  it('keeps a verified active pickup in reconciliation without retrying', async () => {
    const { controller, updateSet, insertValues } = buildController();

    await expect(controller.resolvePickupCancellation(admin, 'shipment-1', {
      resolution: 'NOT_CANCELLED',
      evidence: 'Carrier portal confirms the pickup remains scheduled.',
    })).resolves.toEqual({
      shipmentId: 'shipment-1',
      resolution: 'NOT_CANCELLED',
      carrierCancelStatus: 'RECONCILIATION_REQUIRED',
      localShipmentCancelled: false,
    });

    expect(updateSet).toHaveBeenCalledWith(expect.objectContaining({
      carrierCancelStatus: 'RECONCILIATION_REQUIRED',
      carrierCancelErrorClass: 'manual_verification',
    }));
    expect(insertValues).toHaveBeenCalledWith(expect.objectContaining({
      eventType: 'CARRIER_PICKUP_CANCEL_REJECTED',
    }));
  });

  it('rejects missing evidence before opening a database actor context', async () => {
    const { controller, db } = buildController();

    await expect(controller.resolvePickupCancellation(admin, 'shipment-1', {
      resolution: 'CANCELLED',
      evidence: 'no',
    })).rejects.toBeInstanceOf(BadRequestException);

    expect(db.withActorContext).not.toHaveBeenCalled();
  });

  it('rejects a lost compare-and-set race without writing an event or audit record', async () => {
    const { controller, audit, insertValues } = buildController();
    (controller as any).db.db.update = vi.fn(() => ({
      set: vi.fn(() => ({
        where: vi.fn(() => ({ returning: vi.fn().mockResolvedValue([]) })),
      })),
    }));

    await expect(controller.resolvePickupCancellation(admin, 'shipment-1', {
      resolution: 'NOT_CANCELLED',
      evidence: 'Carrier portal confirms the pickup remains active.',
    })).rejects.toBeInstanceOf(ConflictException);

    expect(insertValues).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
});
