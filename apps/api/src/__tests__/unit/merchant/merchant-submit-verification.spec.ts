import { describe, expect, it, vi } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { MerchantService } from '../../../modules/merchant/merchant.service';
import { stores, verificationRequests } from '../../../modules/merchant/merchant.schema';
import { organizations } from '../../../modules/identity/identity.schema';

function setup(existing = false, orgVerificationStatus = 'PENDING') {
  const storeLock = vi.fn().mockResolvedValue([{ id: 'store-1', orgId: 'org-1' }]);
  const orgLock = vi.fn().mockResolvedValue([{ verificationStatus: orgVerificationStatus }]);
  const pending = vi.fn().mockResolvedValue(existing ? [{ id: 'old' }] : []);
  const select = vi.fn(() => {
    const callNumber = select.mock.calls.length;
    return {
      from: () => ({
        where: () =>
          callNumber <= 2
            ? { for: callNumber === 1 ? storeLock : orgLock }
            : { limit: pending },
      }),
    };
  });
  const insertValues = vi.fn().mockResolvedValue(undefined);
  const tx: any = {
    select,
    insert: vi.fn(() => ({ values: insertValues })),
    update: vi.fn(() => ({
      set: vi.fn(() => ({ where: vi.fn().mockResolvedValue(undefined) })),
    })),
  };
  const transaction = vi.fn(async (callback: (transaction: any) => Promise<unknown>) =>
    callback(tx),
  );
  const db = {
    db: {
      transaction,
      query: {
        stores: {
          findFirst: vi.fn().mockResolvedValue({ id: 'store-1', orgId: 'org-1', displayName: 'Example Store' }),
        },
        verificationRequests: {
          findFirst: vi.fn().mockResolvedValue({
            id: 'new',
            storeId: 'store-1',
            orgId: 'org-1',
            status: 'SUBMITTED',
          }),
        },
        organizations: {
          findFirst: vi.fn().mockResolvedValue({
            id: 'org-1',
            name: 'Example',
            isActive: true,
          }),
        },
      },
    },
  };
  return {
    service: new MerchantService(db as any, { publish: vi.fn() } as any, {} as any),
    tx,
    storeLock,
    orgLock,
    pending,
    insertValues,
  };
}

describe('MerchantService.submitVerification concurrency', () => {
  it('locks the store before checking pending requests and inserting', async () => {
    const h = setup();
    await h.service.submitVerification('store-1', 'user-1');

    expect(h.tx.select).toHaveBeenCalledTimes(3);
    expect(h.storeLock).toHaveBeenCalledWith('update');
    expect(h.orgLock).toHaveBeenCalledWith('update');
    expect(h.pending).toHaveBeenCalledOnce();
    expect(h.tx.insert).toHaveBeenCalledWith(verificationRequests);
    expect(h.insertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        storeId: 'store-1',
        orgId: 'org-1',
        status: 'SUBMITTED',
      }),
    );
    expect(h.tx.update).toHaveBeenCalledWith(stores);
    expect(h.tx.update).toHaveBeenCalledWith(organizations);
  });

  it('rejects a pending duplicate without writes', async () => {
    const h = setup(true);
    await expect(h.service.submitVerification('store-1', 'user-1')).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(h.storeLock).toHaveBeenCalledWith('update');
    expect(h.orgLock).toHaveBeenCalledWith('update');
    expect(h.pending).toHaveBeenCalledOnce();
    expect(h.tx.insert).not.toHaveBeenCalled();
    expect(h.tx.update).not.toHaveBeenCalled();
  });
});

describe('MerchantService.submitVerification organization status', () => {
  it('preserves VERIFIED organization status when submitting another store', async () => {
    const h = setup(false, 'VERIFIED');
    await h.service.submitVerification('store-1', 'user-1');
    expect(h.tx.update).toHaveBeenCalledWith(stores);
    expect(h.tx.update).not.toHaveBeenCalledWith(organizations);
  });
});
