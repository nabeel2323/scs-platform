import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MerchantController } from '../../../modules/merchant/merchant.controller';
import { AdminController } from '../../../modules/admin/admin.controller';
import { PERMISSIONS_KEY } from '../../../common/guards/current-user.decorator';
import { ForbiddenException } from '@nestjs/common';
import { assertStoreInOrg, assertStoreMember } from '../../../common/tenant-scope';

vi.mock('../../../common/tenant-scope', () => ({
  assertStoreInOrg: vi.fn(),
  assertStoreMember: vi.fn(),
}));

describe('MerchantController store detail access', () => {
  it('separates read-only verification queue/detail access from review authority', () => {
    expect(Reflect.getMetadata(PERMISSIONS_KEY, AdminController.prototype.verificationQueue)).toEqual(['admin:merchants:read']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, MerchantController.prototype.getVerificationQueue)).toEqual(['admin:merchants:read']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, MerchantController.prototype.getVerificationRequest)).toEqual(['admin:merchants:read']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, MerchantController.prototype.reviewVerification)).toEqual(['merchant:verification:review']);
  });
  it('uses read permission for merchant document downloads', () => {
    expect(Reflect.getMetadata(PERMISSIONS_KEY, MerchantController.prototype.presignMerchantDocument)).toEqual([
      'merchant:stores:read',
    ]);
  });

  it('rejects store creation outside the active tenant even if the caller may manage another tenant', async () => {
    const merchantService = { createStore: vi.fn() };
    const controller = new MerchantController(merchantService as any, {} as any, {} as any);
    await expect(controller.createStore(
      { sub: 'merchant-a', activeOrg: 'org-a' } as any,
      { orgId: 'org-b', displayName: 'Store B' } as any,
    )).rejects.toBeInstanceOf(ForbiddenException);
    expect(merchantService.createStore).not.toHaveBeenCalled();
  });

  it('passes a supplied idempotency key to store creation', async () => {
    const merchantService = { createStore: vi.fn().mockResolvedValue({ id: 'store-a' }) };
    const controller = new MerchantController(merchantService as any, {} as any, {} as any);
    await expect(controller.createStore(
      { sub: 'merchant-a', activeOrg: 'org-a' } as any,
      { orgId: 'org-a', displayName: 'Store A' } as any,
      '8b7b6f1a-34f0-4b79-9d8b-1e5b7d4a9c04',
    )).resolves.toEqual({ id: 'store-a' });
    expect(merchantService.createStore).toHaveBeenCalledWith(
      { orgId: 'org-a', displayName: 'Store A' }, 'merchant-a', '8b7b6f1a-34f0-4b79-9d8b-1e5b7d4a9c04',
    );
  });

  it('creates a store only under the active tenant', async () => {
    const merchantService = { createStore: vi.fn().mockResolvedValue({ id: 'store-a' }) };
    const controller = new MerchantController(merchantService as any, {} as any, {} as any);
    await expect(controller.createStore(
      { sub: 'merchant-a', activeOrg: 'org-a' } as any,
      { orgId: 'org-a', displayName: 'Store A' } as any,
    )).resolves.toEqual({ id: 'store-a' });
    expect(merchantService.createStore).toHaveBeenCalledWith(
      { orgId: 'org-a', displayName: 'Store A' },
      'merchant-a',
    );
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(assertStoreInOrg).mockResolvedValue(undefined as any);
    vi.mocked(assertStoreMember).mockResolvedValue(undefined);
  });

  it('requires active-org and store membership before returning an internal store record', async () => {
    const merchantService = {
      resolveStoreId: vi.fn().mockResolvedValue('store-a'),
      getStore: vi
        .fn()
        .mockResolvedValue({ id: 'store-a', orgId: 'org-a', metadata: { internal: true } }),
    };
    const db = {};
    const controller = new MerchantController(merchantService as any, {} as any, db as any);
    const user = { sub: 'merchant-a', role: 'MERCHANT_OWNER', activeOrg: 'org-a' };

    await expect(controller.getStore(user as any, 'store-a')).resolves.toEqual({
      id: 'store-a',
      orgId: 'org-a',
      metadata: { internal: true },
    });

    expect(merchantService.resolveStoreId).toHaveBeenCalledWith('store-a');
    expect(assertStoreInOrg).toHaveBeenCalledWith(db, user, 'store-a');
    expect(assertStoreMember).toHaveBeenCalledWith(db, user, 'store-a');
    expect(merchantService.getStore).toHaveBeenCalledWith('store-a');
  });

  it('does not return the internal store record when membership authorization fails', async () => {
    vi.mocked(assertStoreMember).mockRejectedValue(new Error('not a member'));
    const merchantService = {
      resolveStoreId: vi.fn().mockResolvedValue('store-a'),
      getStore: vi.fn(),
    };
    const controller = new MerchantController(merchantService as any, {} as any, {} as any);

    await expect(
      controller.getStore({ sub: 'buyer-a', role: 'BUYER', activeOrg: 'org-a' } as any, 'store-a'),
    ).rejects.toThrow('not a member');
    expect(merchantService.getStore).not.toHaveBeenCalled();
  });

  it('uses the public projection for slug-based storefront reads', async () => {
    const merchantService = {
      getPublicStoreBySlug: vi
        .fn()
        .mockResolvedValue({ id: 'store-a', slug: 'store-a', displayName: 'Store A' }),
    };
    const controller = new MerchantController(merchantService as any, {} as any, {} as any);

    await expect(controller.getStoreBySlug('store-a')).resolves.toEqual({
      id: 'store-a',
      slug: 'store-a',
      displayName: 'Store A',
    });
    expect(merchantService.getPublicStoreBySlug).toHaveBeenCalledWith('store-a');
  });
});
