import { describe, expect, it, vi } from 'vitest';
import { MerchantService } from '../../../modules/merchant/merchant.service';
import {
  businessDocuments,
  stores,
  verificationRequests,
} from '../../../modules/merchant/merchant.schema';
import { organizations } from '../../../modules/identity/identity.schema';
import { products } from '../../../modules/catalog/catalog.schema';
import { outboxEvents } from '../../../modules/audit/audit.schema';

function setup(organizationStatus: string, decision: 'APPROVED' | 'REJECTED' | 'REVISION') {
  const request = { id: 'request-1', storeId: 'store-1', orgId: 'org-1', status: 'SUBMITTED' };
  const store = { id: 'store-1', orgId: 'org-1' };
  const organization = { verificationStatus: organizationStatus };
  const selectedRows = [request, store, organization];
  const select = vi.fn(() => {
    const row = selectedRows[select.mock.calls.length - 1];
    const builder: any = {};
    builder.from = vi.fn(() => builder);
    builder.where = vi.fn(() => builder);
    builder.for = vi.fn().mockResolvedValue([row]);
    return builder;
  });
  const updates: Array<{ table: unknown; set: ReturnType<typeof vi.fn> }> = [];
  const update = vi.fn((table: unknown) => {
    const updateCall = {
      table,
      set: vi.fn((values: unknown) => {
        const whereResult: any = Promise.resolve(undefined);
        whereResult.returning = vi.fn().mockResolvedValue(
          table === verificationRequests
            ? [{ ...request, status: decision }]
            : table === products
              ? [{ id: 'product-1' }]
              : [],
        );
        return { where: vi.fn(() => whereResult) };
      }),
    };
    updates.push(updateCall);
    return updateCall;
  });
  const insertValues = vi.fn().mockResolvedValue(undefined);
  const tx = {
    select,
    update,
    insert: vi.fn((table: unknown) => ({
      values: vi.fn((values: unknown) => {
        if (table !== outboxEvents) throw new Error('Unexpected insert table');
        return insertValues(values);
      }),
    })),
  };
  const transaction = vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx));
  const service = new MerchantService({ db: { transaction } } as any, {} as any, {} as any);
  return { service, updates, transaction };
}

describe('MerchantService.reviewVerification organization identity status', () => {
  it.each([
    ['REJECTED', undefined, ['Invalid store-specific evidence']],
    ['REVISION', 'Please replace the store certificate', undefined],
  ] as const)('preserves VERIFIED organization status after a %s store decision', async (decision, notes, rejectionReasons) => {
    const h = setup('VERIFIED', decision);
    await h.service.reviewVerification(
      'request-1',
      'reviewer-1',
      decision,
      notes,
      rejectionReasons,
    );
    const orgUpdate = h.updates.find((item) => item.table === organizations);
    expect(orgUpdate).toBeTruthy();
    expect(orgUpdate?.set).toHaveBeenCalledWith(
      expect.objectContaining({ verificationStatus: 'VERIFIED' }),
    );
  });

  it('still records a rejection for an organization that has not been verified', async () => {
    const h = setup('PENDING', 'REJECTED');
    await h.service.reviewVerification(
      'request-1',
      'reviewer-1',
      'REJECTED',
      undefined,
      ['Invalid legal identity evidence'],
    );
    const orgUpdate = h.updates.find((item) => item.table === organizations);
    expect(orgUpdate?.set).toHaveBeenCalledWith(
      expect.objectContaining({ verificationStatus: 'REJECTED' }),
    );
  });
});
