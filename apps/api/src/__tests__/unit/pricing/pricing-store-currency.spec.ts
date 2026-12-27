import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { PricingService } from '../../../modules/pricing/pricing.service';

describe('PricingService.createPriceList store currency defaults', () => {
  function makeService(store: { currency: string } | null) {
    const inserted: Record<string, unknown>[] = [];
    const db = {
      db: {
        query: {
          stores: { findFirst: vi.fn(async () => store) },
          priceLists: { findFirst: vi.fn(async () => inserted[0] ?? null) },
        },
        insert: () => ({
          values: async (row: Record<string, unknown>) => {
            inserted.push(row);
          },
        }),
      },
    };
    const service = new PricingService(
      db as never,
      { publish: vi.fn() } as never,
      { variantBelongsToStore: vi.fn() } as never,
    );
    return { service, inserted };
  }

  it('uses persisted store currency when API omits currency', async () => {
    const { service, inserted } = makeService({ currency: 'AED' });
    await service.createPriceList({ storeId: 'store-1', name: 'Default B2B' });
    expect(inserted[0]).toMatchObject({
      storeId: 'store-1',
      currency: 'AED',
      channel: 'B2B',
    });
  });

  it('preserves an explicit currency', async () => {
    const { service, inserted } = makeService({ currency: 'AED' });
    await service.createPriceList({ storeId: 'store-1', name: 'USD B2B', currency: 'USD' });
    expect(inserted[0]).toMatchObject({ currency: 'USD' });
  });

  it('rejects a missing store before inserting', async () => {
    const { service, inserted } = makeService(null);
    await expect(
      service.createPriceList({ storeId: 'missing', name: 'Default B2B' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(inserted).toHaveLength(0);
  });
});
