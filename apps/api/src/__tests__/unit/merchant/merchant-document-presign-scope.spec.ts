import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { MerchantController } from '../../../modules/merchant/merchant.controller';

describe('MerchantController document presign tenant scope', () => {
  it('creates a server-owned quarantine intent before signing its upload URL', async () => {
    const intent = { id: 'upload-1', storageKey: 'quarantine/docs/org-1/store-1/00000000-0000-4000-8000-000000000003' };
    const merchantService = { createDocumentUploadIntent: vi.fn().mockResolvedValue(intent) };
    const storage = { createPresignedPutUrl: vi.fn().mockResolvedValue('https://upload.example') };
    const controller = new MerchantController(merchantService as any, storage as any, {} as any);
    const user = { sub: 'user-1', role: 'MERCHANT', activeOrg: 'org-1' } as any;
    const body = { orgId: 'org-1', storeId: 'store-1', fileName: 'cr.pdf', mimeType: 'application/pdf', fileSize: 1024 } as any;
    const result = await controller.presignDocumentUpload(user, body);
    expect(merchantService.createDocumentUploadIntent).toHaveBeenCalledWith(body, user);
    expect(result).toEqual({ uploadUrl: 'https://upload.example', storageKey: intent.storageKey, uploadId: 'upload-1' });
    expect(result.storageKey).toMatch(/^quarantine\/docs\/org-1\/store-1\/[0-9a-f-]{36}$/i);
    expect(storage.createPresignedPutUrl).toHaveBeenCalledWith(process.env['S3_UPLOADS_BUCKET'] || 'scs-uploads', intent.storageKey, 'application/pdf', 900, 1024);
  });

  it('rejects a different organization before creating an intent or signing a URL', async () => {
    const merchantService = { createDocumentUploadIntent: vi.fn() };
    const storage = { createPresignedPutUrl: vi.fn() };
    const controller = new MerchantController(merchantService as any, storage as any, {} as any);
    await expect(controller.presignDocumentUpload(
      { sub: 'user-1', role: 'MERCHANT', activeOrg: 'org-1' } as any,
      { orgId: 'org-2', fileName: 'cr.pdf', mimeType: 'application/pdf', fileSize: 1024 } as any,
    )).rejects.toBeInstanceOf(ForbiddenException);
    expect(merchantService.createDocumentUploadIntent).not.toHaveBeenCalled();
    expect(storage.createPresignedPutUrl).not.toHaveBeenCalled();
  });
});
