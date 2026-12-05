import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../common/tenant-scope', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../common/tenant-scope')>();
  return {
    ...actual,
    assertProductEditableByMerchant: vi.fn().mockResolvedValue(undefined),
  };
});

import { CatalogController } from '../../../modules/catalog/catalog.controller';
import {
  isScopedProductMediaUploadKey,
  matchesCatalogImageSignature,
} from '../../../modules/catalog/catalog.service';

describe('catalog media upload security policy', () => {
  it('accepts only a UUID upload key scoped to the exact product and actor', () => {
    const key = 'uploads/products/product-a/user-a/123e4567-e89b-12d3-a456-426614174000';
    expect(isScopedProductMediaUploadKey(key, 'product-a', 'user-a')).toBe(true);
    expect(isScopedProductMediaUploadKey(key, 'product-b', 'user-a')).toBe(false);
    expect(isScopedProductMediaUploadKey(key, 'product-a', 'user-b')).toBe(false);
    expect(isScopedProductMediaUploadKey(key.replace(/123e4567.*/, 'not-a-uuid'), 'product-a', 'user-a')).toBe(false);
  });

  it('checks JPEG, PNG and WebP signatures instead of trusting the declared MIME type', () => {
    expect(matchesCatalogImageSignature(Buffer.from([0xff, 0xd8, 0xff, 0x00]), 'image/jpeg')).toBe(true);
    expect(matchesCatalogImageSignature(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png')).toBe(true);
    expect(matchesCatalogImageSignature(Buffer.from('RIFF0000WEBP'), 'image/webp')).toBe(true);
    expect(matchesCatalogImageSignature(Buffer.from('not-an-image'), 'image/png')).toBe(false);
    expect(matchesCatalogImageSignature(Buffer.from([0xff, 0xd8, 0xff]), 'image/png')).toBe(false);
    expect(matchesCatalogImageSignature(Buffer.from('GIF89a'), 'image/gif')).toBe(false);
  });

  it('authorizes product ownership before signing a size- and MIME-bound upload', async () => {
    const withActorContext = vi.fn(async (_context: unknown, operation: () => Promise<unknown>) => operation());
    const storage = { createPresignedPutUrl: vi.fn().mockResolvedValue('https://signed.example.test/put') };
    const controller = new CatalogController(
      {} as any, {} as any, storage as any, {} as any,
      { withActorContext } as any, {} as any, {} as any,
    );
    const user = { sub: 'user-a', role: 'MERCHANT_OWNER', activeOrg: 'org-a' } as any;

    const result = await controller.presignMedia(user, 'product-a', {
      fileName: 'photo.png', mimeType: 'image/png', fileSize: 2048,
    });

    expect(withActorContext).toHaveBeenCalledOnce();
    expect(storage.createPresignedPutUrl).toHaveBeenCalledOnce();
    const [bucket, key, mime, expiry, size] = storage.createPresignedPutUrl.mock.calls[0]!;
    expect(bucket).toBe('scs-media');
    expect(key).toMatch(/^uploads\/products\/product-a\/user-a\/[0-9a-f-]{36}$/i);
    expect(mime).toBe('image/png');
    expect(expiry).toBe(900);
    expect(size).toBe(2048);
    expect(result).toMatchObject({ uploadUrl: 'https://signed.example.test/put' });
  });

  it.each([
    { fileName: 'x.png', mimeType: 'image/gif', fileSize: 100 },
    { fileName: 'x.png', mimeType: 'image/png', fileSize: 0 },
    { fileName: 'x.png', mimeType: 'image/png', fileSize: 5 * 1024 * 1024 + 1 },
  ])('rejects invalid upload policy before generating a presigned URL', async (body) => {
    const storage = { createPresignedPutUrl: vi.fn() };
    const controller = new CatalogController(
      {} as any, {} as any, storage as any, {} as any,
      { withActorContext: vi.fn() } as any, {} as any, {} as any,
    );

    await expect(controller.presignMedia(
      { sub: 'user-a', role: 'MERCHANT_OWNER', activeOrg: 'org-a' } as any,
      'product-a',
      body,
    )).rejects.toThrow();
    expect(storage.createPresignedPutUrl).not.toHaveBeenCalled();
  });
});
