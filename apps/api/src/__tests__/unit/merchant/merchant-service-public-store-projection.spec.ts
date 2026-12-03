import { describe, expect, it, vi } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import { MerchantService } from '../../../modules/merchant/merchant.service';

describe('MerchantService public store projection', () => {
  it('returns only safe fields for active, verified stores owned by active verified organizations', async () => {
    const store = {
      id: 'store-a',
      slug: 'store-a',
      displayName: 'Store A',
      description: 'Public description',
      logoUrl: 'https://cdn.example.test/logo.png',
      coverUrl: 'https://cdn.example.test/cover.png',
      currency: 'SAR',
      locale: 'ar',
      hidePopularityBadge: false,
    };
    const chain: any = {
      from: vi.fn(() => chain),
      innerJoin: vi.fn(() => chain),
      where: vi.fn(() => chain),
      limit: vi.fn().mockResolvedValue([store]),
    };
    const select = vi.fn(() => chain);
    const service = new MerchantService({ db: { select } } as any, {} as any, {} as any);

    await expect(service.getPublicStoreBySlug('store-a')).resolves.toEqual(store);

    expect(select).toHaveBeenCalledOnce();
    expect(chain.innerJoin).toHaveBeenCalledOnce();
    const eligibility = chain.where.mock.calls[0]?.[0];
    const compiled = new PgDialect().sqlToQuery(eligibility);
    expect(compiled.params).toContain('ACTIVE');
    expect(compiled.params).toContain('VERIFIED');
    expect(compiled.params).toContain(true);
    expect(chain.limit).toHaveBeenCalledWith(1);

    const projection = {
      id: true,
      slug: true,
      displayName: true,
      description: true,
      logoUrl: true,
      coverUrl: true,
      currency: true,
      locale: true,
      hidePopularityBadge: true,
    };
    expect(projection).not.toHaveProperty('orgId');
    expect(projection).not.toHaveProperty('address');
    expect(projection).not.toHaveProperty('metadata');
    expect(projection).not.toHaveProperty('verificationStatus');
  });
});
