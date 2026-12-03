import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { MerchantController } from '../../../modules/merchant/merchant.controller';

describe('MerchantController document presign tenant scope', () => {
  it('binds the presigned object key to the active organization and optional store', async () => {
    const merchantService = { assertDocumentUploadScopeForPresign: vi.fn().mockResolvedValue(undefined) };
    const storage = { createPresignedPutUrl: vi.fn().mockResolvedValue('https://upload.example') };
    const controller = new MerchantController(merchantService as any, storage as any, {} as any);

    const result = await controller.presignDocumentUpload(
      { sub: 'user-1', role: 'MERCHANT', activeOrg: 'org-1' } as any,
      { orgId: 'org-1', storeId: 'store-1', fileName: 'cr.pdf', mimeType: 'application/pdf', fileSize: 1024 } as any,
    );

    expect(merchantService.assertDocumentUploadScopeForPresign).toHaveBeenCalledWith(
      { orgId: 'org-1', storeId: 'store-1' },
      { sub: 'user-1', role: 'MERCHANT', activeOrg: 'org-1' },
    );
    expect(result.storageKey).toMatch(/^docs\/org-1\/store-1\/[0-9a-f-]{36}\/cr\.pdf$/i);
    expect(storage.createPresignedPutUrl).toHaveBeenCalledWith(
      process.env['S3_UPLOADS_BUCKET'] || 'scs-uploads',
      result.storageKey,
      'application/pdf',
      900,
      1024,
    );
  });

  it('rejects a different organization before generating a presigned URL', async () => {
    const merchantService = { assertDocumentUploadScopeForPresign: vi.fn() };
    const storage = { createPresignedPutUrl: vi.fn() };
    const controller = new MerchantController(merchantService as any, storage as any, {} as any);

    await expect(controller.presignDocumentUpload(
      { sub: 'user-1', role: 'MERCHANT', activeOrg: 'org-1' } as any,
      { orgId: 'org-2', fileName: 'cr.pdf', mimeType: 'application/pdf' } as any,
    )).rejects.toBeInstanceOf(ForbiddenException);
    expect(merchantService.assertDocumentUploadScopeForPresign).not.toHaveBeenCalled();
    expect(storage.createPresignedPutUrl).not.toHaveBeenCalled();
  });
});
