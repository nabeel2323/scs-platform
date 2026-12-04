import { describe, expect, it } from 'vitest';
import { validate } from 'class-validator';
import { CreateStoreDto } from '../../../modules/merchant/dto/create-store.dto';
import { CreateWarehouseDto } from '../../../modules/merchant/dto/create-warehouse.dto';
import { UploadDocumentDto } from '../../../modules/merchant/dto/upload-document.dto';
import { PresignDocumentUploadDto } from '../../../modules/merchant/dto/presign-document-upload.dto';

describe('merchant registration request DTOs', () => {
  it('validates store identity and rejects malformed currency/slug', async () => {
    const valid = Object.assign(new CreateStoreDto(), { orgId: '00000000-0000-4000-8000-000000000001', displayName: 'Store A', currency: 'SAR', locale: 'en', slug: 'store-a' });
    const invalid = Object.assign(new CreateStoreDto(), { orgId: 'not-an-id', displayName: ' ', currency: 'SA', slug: '../bad' });
    expect(await validate(valid)).toHaveLength(0);
    expect(await validate(invalid)).not.toHaveLength(0);
  });
  it('requires a valid warehouse name', async () => {
    expect(await validate(Object.assign(new CreateWarehouseDto(), { name: '  ' }))).not.toHaveLength(0);
    expect(await validate(Object.assign(new CreateWarehouseDto(), { name: 'Main warehouse' }))).toHaveLength(0);
  });
  it('validates document type, MIME type, size and generated storage key', async () => {
    const valid = Object.assign(new UploadDocumentDto(), {
      orgId: '00000000-0000-4000-8000-000000000001',
      storeId: '00000000-0000-4000-8000-000000000002',
      docType: 'COMMERCIAL_REG', fileName: 'cr.pdf', mimeType: 'application/pdf',
      fileSize: 10 * 1024 * 1024, storageKey: 'quarantine/docs/00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000003',
    });
    const invalid = Object.assign(new UploadDocumentDto(), {
      orgId: 'org', docType: 'UNKNOWN', fileName: '../cr.pdf', mimeType: 'text/html',
      fileSize: 10 * 1024 * 1024 + 1, storageKey: 'arbitrary/path',
    });
    expect(await validate(valid)).toHaveLength(0);
    expect(await validate(invalid)).not.toHaveLength(0);
  });
  it('allows only supported document MIME types for presigned uploads', async () => {
    const valid = Object.assign(new PresignDocumentUploadDto(), { orgId: '00000000-0000-4000-8000-000000000001', storeId: '00000000-0000-4000-8000-000000000002', fileName: 'cr.pdf', mimeType: 'application/pdf', fileSize: 1024 });
    const invalid = Object.assign(new PresignDocumentUploadDto(), { orgId: 'not-a-uuid', fileName: 'cr.pdf', mimeType: 'text/html', fileSize: 10 * 1024 * 1024 + 1 });
    expect(await validate(valid)).toHaveLength(0);
    expect(await validate(invalid)).not.toHaveLength(0);
    const missingSize = Object.assign(new PresignDocumentUploadDto(), { orgId: '00000000-0000-4000-8000-000000000001', fileName: 'cr.pdf', mimeType: 'application/pdf' });
    expect(await validate(missingSize)).not.toHaveLength(0);
  });
});
