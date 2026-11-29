import { describe, expect, it, vi } from 'vitest';
import { ShipmentOperationsController } from '../../../modules/shipping/shipment-operations.controller';
import type { JwtPayload } from '../../../common/guards/current-user.decorator';

describe('ShipmentOperationsController database actor scope', () => {
  it('binds database operations to the verified caller and active organization', async () => {
    const operation = vi.fn().mockResolvedValue('scoped-result');
    const withActorContext = vi.fn(async (_context: unknown, callback: () => Promise<unknown>) => callback());
    const controller = Object.create(ShipmentOperationsController.prototype) as any;
    controller.db = { withActorContext };
    const user = { sub: 'merchant-user-a', role: 'MERCHANT_OWNER', activeOrg: 'org-a' } as JwtPayload;

    await expect(controller.withCallerDatabaseContext(user, operation)).resolves.toBe('scoped-result');
    expect(withActorContext).toHaveBeenCalledWith(
      {
        actorKind: 'user',
        actorId: 'merchant-user-a',
        actorRole: 'MERCHANT_OWNER',
        activeOrgId: 'org-a',
      },
      operation,
    );
  });

  it('fails closed before opening a database scope when caller identity is incomplete', async () => {
    const withActorContext = vi.fn();
    const controller = Object.create(ShipmentOperationsController.prototype) as any;
    controller.db = { withActorContext };
    const user = { sub: 'merchant-user-a', role: '', activeOrg: 'org-a' } as JwtPayload;

    expect(() => controller.withCallerDatabaseContext(user, async () => 'not-run')).toThrow(
      /database context is missing/,
    );
    expect(withActorContext).not.toHaveBeenCalled();
  });

  it('scopes the privileged LOST RTS discriminator read and verifies shipment ownership', async () => {
    const shipment = { id: 'shipment-a', storeId: 'store-a', orderId: 'order-a', exceptionType: 'LOST' };
    const findFirst = vi.fn().mockResolvedValue(shipment);
    const withActorContext = vi.fn(async (_context: unknown, callback: () => Promise<unknown>) => callback());
    const assertShipmentAccessible = vi.fn().mockResolvedValue('org-a');
    const requestAndApproveLostRTS = vi.fn().mockResolvedValue({ status: 'RTS_PENDING' });
    const controller = Object.create(ShipmentOperationsController.prototype) as any;
    controller.db = {
      withActorContext,
      db: { query: { shipments: { findFirst } } },
    };
    controller.assertShipmentAccessible = assertShipmentAccessible;
    controller.ordersService = { requestAndApproveLostRTS };
    const user = { sub: 'admin-user', role: 'SUPER_ADMIN', activeOrg: null } as JwtPayload;

    await expect(controller.requestRTS('shipment-a', user, { notes: 'Lost parcel' }))
      .resolves.toEqual({ status: 'RTS_PENDING' });

    expect(withActorContext).toHaveBeenCalledWith(
      {
        actorKind: 'user',
        actorId: 'admin-user',
        actorRole: 'SUPER_ADMIN',
        activeOrgId: null,
      },
      expect.any(Function),
    );
    expect(findFirst).toHaveBeenCalled();
    expect(assertShipmentAccessible).toHaveBeenCalledWith(shipment, {
      sub: 'admin-user',
      role: 'SUPER_ADMIN',
      activeOrg: null,
    });
    expect(requestAndApproveLostRTS).toHaveBeenCalledWith('shipment-a', 'Lost parcel', {
      sub: 'admin-user',
      role: 'SUPER_ADMIN',
      activeOrg: null,
    });
  });

  it('does not enter the privileged LOST RTS transition when shipment ownership validation fails', async () => {
    const shipment = { id: 'shipment-other', storeId: 'store-b', orderId: 'order-b', exceptionType: 'LOST' };
    const findFirst = vi.fn().mockResolvedValue(shipment);
    const withActorContext = vi.fn(async (_context: unknown, callback: () => Promise<unknown>) => callback());
    const assertShipmentAccessible = vi.fn().mockRejectedValue(new Error('cross-tenant shipment'));
    const requestAndApproveLostRTS = vi.fn();
    const controller = Object.create(ShipmentOperationsController.prototype) as any;
    controller.db = {
      withActorContext,
      db: { query: { shipments: { findFirst } } },
    };
    controller.assertShipmentAccessible = assertShipmentAccessible;
    controller.ordersService = { requestAndApproveLostRTS };
    const user = { sub: 'admin-user', role: 'ADMIN', activeOrg: 'org-a' } as JwtPayload;

    await expect(controller.requestRTS('shipment-other', user, { notes: 'Lost parcel' }))
      .rejects.toThrow('cross-tenant shipment');
    expect(requestAndApproveLostRTS).not.toHaveBeenCalled();
  });
});
