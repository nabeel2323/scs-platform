import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../common/tenant-scope', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../common/tenant-scope')>();
  return {
    ...actual,
    assertProductEditableByMerchant: vi.fn().mockResolvedValue(undefined),
  };
});

import { CatalogService } from '../../../modules/catalog/catalog.service';

const actor = { sub: 'user-a', role: 'MERCHANT_OWNER', activeOrg: 'org-a' };
const tempKey = 'uploads/products/product-a/user-a/123e4567-e89b-42d3-a456-426614174000';

function setup(options?: { insertFails?: boolean; contentType?: string; bytes?: Buffer; existingMedia?: Array<Record<string, any>> }) {
  const values = vi.fn().mockImplementation(async () => {
    if (options?.insertFails) throw new Error('database insert failed');
    return undefined;
  });
  const insert = vi.fn(() => ({ values }));
  const db = {
    withActorContext: vi.fn(async (_context: unknown, operation: () => Promise<unknown>) => operation()),
    db: {
      query: {
        products: { findFirst: vi.fn() },
        productVariants: { findFirst: vi.fn() },
        productMedia: { findMany: vi.fn().mockResolvedValue(options?.existingMedia ?? []) },
      },
      insert,
    },
  };
  const storage = {
    headObject: vi.fn().mockResolvedValue({
      ContentLength: 3,
      ContentType: options?.contentType ?? 'image/jpeg',
    }),
    readObjectBuffer: vi.fn().mockResolvedValue(options?.bytes ?? Buffer.from([0xff, 0xd8, 0xff])),
    copyObject: vi.fn().mockResolvedValue(undefined),
    deleteObject: vi.fn().mockResolvedValue(undefined),
  };
  const service = new CatalogService(
    db as any, {} as any, {} as any, storage as any, {} as any,
    {} as any, {} as any, {} as any, {} as any, {} as any,
  );
  vi.spyOn(service, 'getProduct').mockResolvedValue({ id: 'product-a', storeId: 'store-a' } as any);
  vi.spyOn(service as any, 'resolveMediaRow').mockImplementation(async (row) => row);
  return { service, db, storage, insert, values };
}

describe('CatalogService.addMedia verified upload lifecycle', () => {
  beforeEach(() => {
    vi.stubEnv('S3_MEDIA_BUCKET', 'scs-media');
  });

  it('verifies the scoped temporary object, promotes it, and persists only the canonical key', async () => {
    const { service, storage, values } = setup();

    const result = await service.addMedia('product-a', { url: tempKey }, actor);

    expect(storage.headObject).toHaveBeenCalledWith('scs-media', tempKey);
    expect(storage.readObjectBuffer).toHaveBeenCalledWith('scs-media', tempKey, 5 * 1024 * 1024);
    expect(storage.copyObject).toHaveBeenCalledOnce();
    const [, sourceKey, , canonicalKey, contentType] = storage.copyObject.mock.calls[0]!;
    expect(sourceKey).toBe(tempKey);
    expect(canonicalKey).toBe('products/product-a/123e4567-e89b-42d3-a456-426614174000.jpg');
    expect(contentType).toBe('image/jpeg');
    expect(values).toHaveBeenCalledWith(expect.objectContaining({
      productId: 'product-a',
      url: canonicalKey,
      fileSize: 3,
      mimeType: 'image/jpeg',
    }));
    expect(storage.deleteObject).toHaveBeenCalledWith('scs-media', tempKey);
    expect(result).toMatchObject({ productId: 'product-a', url: canonicalKey });
  });

  it('returns the already-attached media row when the same upload key is retried', async () => {
    const canonicalKey = 'products/product-a/123e4567-e89b-42d3-a456-426614174000.jpg';
    const existing = {
      id: 'media-existing',
      productId: 'product-a',
      variantId: null,
      mediaType: 'IMAGE',
      url: canonicalKey,
      sortOrder: 0,
      fileSize: 3,
      mimeType: 'image/jpeg',
    };
    const { service, storage, insert, db } = setup({ existingMedia: [existing] });

    const result = await service.addMedia('product-a', { url: tempKey }, actor);

    expect(result).toEqual(existing);
    expect(storage.headObject).not.toHaveBeenCalled();
    expect(storage.copyObject).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it('rejects a temporary key belonging to another product or actor before storage access', async () => {
    const { service, storage } = setup();

    await expect(service.addMedia('product-a', {
      url: 'uploads/products/product-b/user-a/123e4567-e89b-42d3-a456-426614174000',
    }, actor)).rejects.toBeInstanceOf(ForbiddenException);

    expect(storage.headObject).not.toHaveBeenCalled();
    expect(storage.copyObject).not.toHaveBeenCalled();
  });

  it('rejects metadata and bytes that do not describe an allowed image', async () => {
    const metadataMismatch = setup({ contentType: 'image/gif' });
    await expect(metadataMismatch.service.addMedia('product-a', { url: tempKey }, actor))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(metadataMismatch.storage.copyObject).not.toHaveBeenCalled();

    const signatureMismatch = setup({ bytes: Buffer.from('not-a-jpeg') });
    await expect(signatureMismatch.service.addMedia('product-a', { url: tempKey }, actor))
      .rejects.toThrow('Uploaded file bytes do not match its declared image type');
    expect(signatureMismatch.storage.copyObject).not.toHaveBeenCalled();
  });

  it('removes a promoted object if the database attachment fails', async () => {
    const { service, storage } = setup({ insertFails: true });

    await expect(service.addMedia('product-a', { url: tempKey }, actor))
      .rejects.toThrow('database insert failed');

    expect(storage.copyObject).toHaveBeenCalledOnce();
    const [, , , canonicalKey] = storage.copyObject.mock.calls[0]!;
    expect(storage.deleteObject).toHaveBeenCalledWith('scs-media', canonicalKey);
    expect(storage.deleteObject).not.toHaveBeenCalledWith('scs-media', tempKey);
  });
});
