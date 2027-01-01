import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CatalogService } from '../../../modules/catalog/catalog.service';

function makeService(options: {
  product?: { storeId: string | null; status: string } | null;
  publicStore?: boolean;
}) {
  const productFindFirst = vi.fn().mockResolvedValue(
    options.product === undefined ? { storeId: null, status: 'ACTIVE' } : options.product,
  );
  const limit = vi.fn().mockResolvedValue(options.publicStore === false ? [] : [{ id: 'store-a' }]);
  const where = vi.fn(() => ({ limit }));
  const innerJoin = vi.fn(() => ({ where }));
  const from = vi.fn(() => ({ innerJoin }));
  const select = vi.fn(() => ({ from }));
  const db = {
    withActorContext: vi.fn(async (_actor: unknown, operation: () => Promise<unknown>) => operation()),
    db: { query: { products: { findFirst: productFindFirst } }, select },
  };
  const redis = { client: { get: vi.fn().mockResolvedValue(null), set: vi.fn().mockResolvedValue('OK') } };
  const service = new CatalogService(
    db as any, redis as any, {} as any, {} as any, {} as any,
    {} as any, {} as any, {} as any, {} as any, {} as any,
  );
  return { service, db, limit, redis };
}

describe('CatalogService anonymous product visibility', () => {
  it('allows an ACTIVE canonical product without a single owning store', async () => {
    const h = makeService({ product: { storeId: null, status: 'ACTIVE' } });
    await expect(h.service.assertPublicProductVisible('product-a')).resolves.toBeUndefined();
    expect(h.db.withActorContext).toHaveBeenCalledWith({ actorKind: 'anonymous' }, expect.any(Function));
  });

  it('allows an ACTIVE merchant product only when its store and organization are publicly eligible', async () => {
    const h = makeService({ product: { storeId: 'store-a', status: 'ACTIVE' }, publicStore: true });
    await expect(h.service.assertPublicProductVisible('product-a')).resolves.toBeUndefined();
    expect(h.limit).toHaveBeenCalledOnce();
  });

  it('returns a restricted public projection without governance or arbitrary metadata', async () => {
    const h = makeService({ product: { storeId: null, status: 'ACTIVE' } });
    vi.spyOn(h.service as any, '_getProductDetailUncached').mockResolvedValue({
      id: 'product-a', storeId: null, title: 'Public product', titleAr: null,
      slug: 'public-product', description: 'Description', descriptionAr: null,
      status: 'ACTIVE', condition: 'NEW', isAvailable: true, moq: 1, images: ['products/private-key.jpg', 'https://cdn.example.test/public.jpg'],
      attributes: { legacySecret: true }, metadata: { internal: true },
      rejectionReason: 'internal-only', reviewedBy: 'admin-user',
      createdAt: '2027-01-01T00:00:00.000Z', updatedAt: '2027-01-01T00:00:00.000Z',
      categoryName: null, brandName: null, store: null, media: [], variants: [],
      attributeValues: [], imageCount: 0,
    });
    const result = await h.service.getPublicProductDetail('product-a');
    expect(result.title).toBe('Public product');
    expect(result.images).toEqual(['https://cdn.example.test/public.jpg']);
    expect(result.attributes).toEqual({});
    expect(result).not.toHaveProperty('metadata');
    expect(result).not.toHaveProperty('rejectionReason');
    expect(result).not.toHaveProperty('reviewedBy');
    expect(h.redis.client.set).toHaveBeenCalledOnce();
  });

  it.each([
    ['missing product', null, true],
    ['unpublished product', { storeId: null, status: 'DRAFT' }, true],
    ['ineligible merchant store', { storeId: 'store-a', status: 'ACTIVE' }, false],
  ])('hides %s from anonymous callers', async (_label, product, publicStore) => {
    const h = makeService({ product: product as any, publicStore: publicStore as boolean });
    await expect(h.service.assertPublicProductVisible('product-a')).rejects.toBeInstanceOf(NotFoundException);
  });
});
