import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { ANY_PERMISSIONS_KEY } from '../../../common/guards/current-user.decorator';
import { OrdersController } from '../../../modules/orders/orders.controller';

describe('OrdersController cancellation authorization', () => {
  it('allows buyer cancellation or merchant order-write permission', () => {
    expect(Reflect.getMetadata(ANY_PERMISSIONS_KEY, OrdersController.prototype.cancelOrder)).toEqual([
      'orders:cancel',
      'merchant:orders:write',
    ]);
  });
});
