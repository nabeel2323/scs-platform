import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AdminService } from '../../../modules/admin/admin.service';

function makeService() {
  const product = { id: 'product-1' };
  const rows = [
    {
      id: 'media-1',
      productId: 'product-1',
      mediaType: 'IMAGE',
      url: 'products/product-1/hero.jpg',
      altText: 'Hero',
      altTextAr: null,
      sortOrder: 0,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    },
  ];
  const findProduct = vi.fn().mockResolvedValue(product);
  const findMedia = vi.fn().mockResolvedValue(rows);
  const service = Object.create(AdminService.prototype) as any;
  service.db = {
    db: {
      query: {
        products: { findFirst: findProduct },
        productMedia: { findMany: findMedia },
      },
    },
  };
  service.storage = {
    createPresignedGetUrl: vi.fn().mockResolvedValue('https://signed.example.test/hero.jpg'),
    createPresignedPutUrl: vi.fn().mockResolvedValue('https://signed.example.test/upload'),
    headObject: vi.fn().mockResolvedValue({ ContentLength: 3, ContentType: 'image/jpeg' }),
    readObjectBuffer: vi.fn().mockResolvedValue(Buffer.from([0xff, 0xd8, 0xff])),
    copyObject: vi.fn().mockResolvedValue(undefined),
    deleteObject: vi.fn().mockResolvedValue(undefined),
  };
  service.audit = { record: vi.fn().mockResolvedValue(undefined) };
  return { service, findProduct, findMedia, rows };
}

describe('AdminService product media operations', () => {
  it('lists media with signed display URLs while retaining storage identity', async () => {
    const { service } = makeService();
    const result = await service.adminListProductMedia('product-1');

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: 'media-1',
      url: 'products/product-1/hero.jpg',
      displayUrl: 'https://signed.example.test/hero.jpg',
    });
    expect(service.storage.createPresignedGetUrl).toHaveBeenCalledWith(
      'scs-media',
      'products/product-1/hero.jpg',
    );
  });

  it('rejects a missing product before reading media', async () => {
    const { service, findProduct, findMedia } = makeService();
    findProduct.mockResolvedValue(null);

    await expect(service.adminListProductMedia('missing')).rejects.toBeInstanceOf(NotFoundException);
    expect(findMedia).not.toHaveBeenCalled();
  });

  it('presigns a size-bound upload under the product and admin identity', async () => {
    const { service } = makeService();
    const result = await service.adminPresignProductMedia('product-1', 'admin-1', {
      fileName: 'hero.jpg',
      mimeType: 'image/jpeg',
      fileSize: 2048,
    });

    expect(result.uploadUrl).toBe('https://signed.example.test/upload');
    expect(result.storageKey).toMatch(/^uploads\/products\/product-1\/admin-1\/[0-9a-f-]{36}$/i);
    expect(service.storage.createPresignedPutUrl).toHaveBeenCalledWith(
      'scs-media', result.storageKey, 'image/jpeg', 900, 2048,
    );
  });

  it.each([
    { fileName: 'bad.gif', mimeType: 'image/gif', fileSize: 100 },
    { fileName: 'large.png', mimeType: 'image/png', fileSize: 5 * 1024 * 1024 + 1 },
    { fileName: 'empty.png', mimeType: 'image/png', fileSize: 0 },
  ])('rejects invalid presign metadata before generating a URL', async (input) => {
    const { service } = makeService();
    await expect(service.adminPresignProductMedia('product-1', 'admin-1', input))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(service.storage.createPresignedPutUrl).not.toHaveBeenCalled();
  });

  it('verifies and promotes uploaded bytes before attaching Admin media', async () => {
    const { service } = makeService();
    const created = {
      id: 'media-uploaded',
      productId: 'product-1',
      mediaType: 'IMAGE',
      url: 'products/product-1/123e4567-e89b-42d3-a456-426614174000.jpg',
      sortOrder: 1,
      altText: null,
      altTextAr: null,
    };
    const returning = vi.fn().mockResolvedValue([created]);
    service.db.db.insert = vi.fn(() => ({
      values: vi.fn().mockReturnValue({ returning }),
    }));
    const tempKey = 'uploads/products/product-1/admin-1/123e4567-e89b-42d3-a456-426614174000';

    const result = await service.adminAddProductMedia('product-1', { url: tempKey }, 'admin-1');

    expect(service.storage.headObject).toHaveBeenCalledWith('scs-media', tempKey);
    expect(service.storage.readObjectBuffer).toHaveBeenCalledWith('scs-media', tempKey, 5 * 1024 * 1024);
    expect(service.storage.copyObject).toHaveBeenCalledWith(
      'scs-media', tempKey, 'scs-media', expect.stringMatching(/^products\/product-1\/[0-9a-f-]{36}\.jpg$/i), 'image/jpeg',
    );
    expect(service.storage.deleteObject).toHaveBeenCalledWith('scs-media', tempKey);
    expect(result.displayUrl).toBe('https://signed.example.test/hero.jpg');
  });

  it('returns an existing row when an uploaded media attach is retried after a lost response', async () => {
    const { service, findMedia } = makeService();
    const tempKey = 'uploads/products/product-1/admin-1/123e4567-e89b-42d3-a456-426614174000';
    const existing = {
      id: 'media-retried',
      productId: 'product-1',
      mediaType: 'IMAGE',
      url: 'products/product-1/123e4567-e89b-42d3-a456-426614174000.jpg',
      sortOrder: 1,
      altText: null,
      altTextAr: null,
    };
    findMedia.mockResolvedValue([existing]);

    const result = await service.adminAddProductMedia('product-1', { url: tempKey }, 'admin-1');

    expect(result).toMatchObject({
      id: 'media-retried',
      url: existing.url,
      displayUrl: 'https://signed.example.test/hero.jpg',
    });
    expect(service.storage.headObject).not.toHaveBeenCalled();
    expect(service.storage.copyObject).not.toHaveBeenCalled();
    expect(service.db.db.insert).toBeUndefined();
  });

  it('rejects non-HTTP(S) URLs and does not create media rows', async () => {
    const { service } = makeService();
    const values = vi.fn();
    service.db.db.insert = vi.fn(() => ({ values }));

    await expect(service.adminAddProductMedia('product-1', {
      url: 'javascript:alert(1)',
    }, 'admin-1')).rejects.toBeInstanceOf(BadRequestException);

    expect(service.db.db.insert).not.toHaveBeenCalled();
  });

  it('accepts a safe external URL and appends it after existing media', async () => {
    const { service, rows } = makeService();
    const created = {
      id: 'media-2',
      productId: 'product-1',
      mediaType: 'IMAGE',
      url: 'https://cdn.example.test/new.jpg',
      altText: null,
      altTextAr: null,
      sortOrder: 1,
    };
    const returning = vi.fn().mockResolvedValue([created]);
    service.db.db.insert = vi.fn(() => ({
      values: vi.fn().mockReturnValue({ returning }),
    }));

    const result = await service.adminAddProductMedia('product-1', {
      url: 'https://cdn.example.test/new.jpg',
      altText: 'New image',
    }, 'admin-1');

    expect(result).toMatchObject({ ...created, displayUrl: created.url });
    expect(service.db.db.insert).toHaveBeenCalledOnce();
    expect(returning).toHaveBeenCalledOnce();
    expect(service.audit.record).toHaveBeenCalledWith(expect.objectContaining({
      actorType: 'ADMIN', actorId: 'admin-1', action: 'PRODUCT_MEDIA_ADDED', resource: 'product_media',
      resourceId: expect.any(String), metadata: expect.objectContaining({ productId: 'product-1', uploaded: false }),
    }));
    expect(rows).toHaveLength(1);
  });

  it('requires a complete permutation when reordering media', async () => {
    const { service } = makeService();
    const tx = {
      select: vi.fn(() => {
        const query: any = {};
        query.from = vi.fn(() => query);
        query.where = vi.fn(() => query);
        query.orderBy = vi.fn(() => query);
        query.for = vi.fn().mockResolvedValue([{ id: 'media-1' }, { id: 'media-2' }]);
        return query;
      }),
      update: vi.fn(),
    };
    service.db.db.transaction = vi.fn(async (operation: (tx: any) => Promise<unknown>) => operation(tx));

    await expect(service.adminReorderProductMedia('product-1', ['media-1'], 'admin-1'))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(tx.update).not.toHaveBeenCalled();
  });

  it('persists a valid media order in one database transaction', async () => {
    const { service } = makeService();
    const where = vi.fn().mockResolvedValue(undefined);
    const set = vi.fn(() => ({ where }));
    const tx = {
      select: vi.fn(() => {
        const query: any = {};
        query.from = vi.fn(() => query);
        query.where = vi.fn(() => query);
        query.orderBy = vi.fn(() => query);
        query.for = vi.fn().mockResolvedValue([{ id: 'media-1' }, { id: 'media-2' }]);
        return query;
      }),
      update: vi.fn(() => ({ set })),
    };
    service.db.db.transaction = vi.fn(async (operation: (tx: any) => Promise<unknown>) => operation(tx));

    await expect(service.adminReorderProductMedia('product-1', ['media-2', 'media-1'], 'admin-1'))
      .resolves.toEqual({ success: true });
    expect(tx.update).toHaveBeenCalledTimes(2);
    expect(set).toHaveBeenNthCalledWith(1, { sortOrder: 0 });
    expect(set).toHaveBeenNthCalledWith(2, { sortOrder: 1 });
    expect(service.audit.record).toHaveBeenCalledWith(expect.objectContaining({
      actorType: 'ADMIN', actorId: 'admin-1', action: 'PRODUCT_MEDIA_REORDERED', resourceId: 'product-1',
    }));
  });
});
