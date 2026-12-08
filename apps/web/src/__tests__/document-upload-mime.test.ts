import { describe, expect, it } from 'vitest';
import { createDocumentUploadIdempotencyKey, resolveDocumentMimeType } from '../lib/api';

describe('resolveDocumentMimeType', () => {
  it.each([
    ['certificate.pdf', '', 'application/pdf'],
    ['photo.JPG', 'image/jpeg', 'image/jpeg'],
    ['certificate.docx', 'application/octet-stream', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['certificate.doc', '', 'application/msword'],
  ])('resolves %s using its supported extension', (name, type, expected) => {
    expect(resolveDocumentMimeType({ name, type })).toBe(expected);
  });

  it('rejects unsupported extensions and mismatched browser MIME types', () => {
    expect(() => resolveDocumentMimeType({ name: 'payload.html', type: 'text/html' })).toThrow('Unsupported document format');
    expect(() => resolveDocumentMimeType({ name: 'certificate.pdf', type: 'image/png' })).toThrow('does not match');
  });
});

function makeFile(content: string, name = 'certificate.pdf', type = 'application/pdf'): File {
  const file = new File([content], name, { type });
  Object.defineProperty(file, 'arrayBuffer', {
    value: async () => new TextEncoder().encode(content).buffer as ArrayBuffer,
  });
  return file;
}

describe('createDocumentUploadIdempotencyKey', () => {
  it('recreates the same UUID for the same selected file and scope after refresh', async () => {
    const file = makeFile('merchant evidence');
    const input = { file, docType: 'COMMERCIAL_REG', orgId: 'org-1', storeId: 'store-1' };
    const first = await createDocumentUploadIdempotencyKey(input);
    const second = await createDocumentUploadIdempotencyKey({
      ...input,
      file: makeFile('merchant evidence'),
    });
    expect(first).toBe(second);
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });

  it('uses a distinct key for a different document category or file content', async () => {
    const file = makeFile('merchant evidence');
    const first = await createDocumentUploadIdempotencyKey({ file, docType: 'COMMERCIAL_REG', orgId: 'org-1' });
    const otherType = await createDocumentUploadIdempotencyKey({ file, docType: 'TAX_CERT', orgId: 'org-1' });
    const otherContent = await createDocumentUploadIdempotencyKey({
      file: makeFile('different evidence'),
      docType: 'COMMERCIAL_REG', orgId: 'org-1',
    });
    // Same filename, MIME type and byte length must not collapse distinct evidence.
    const sameMetadataDifferentBytes = await createDocumentUploadIdempotencyKey({
      file: makeFile('merchant evidencf'),
      docType: 'COMMERCIAL_REG', orgId: 'org-1',
    });
    expect(otherType).not.toBe(first);
    expect(otherContent).not.toBe(first);
    expect(sameMetadataDifferentBytes).not.toBe(first);
  });
});
