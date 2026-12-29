import { afterEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { scanDocumentWithClamAv, validateDocumentContent } from '../../../modules/merchant/document-upload-security';
afterEach(() => vi.unstubAllEnvs());
describe('merchant document content validation', () => {
  it('accepts a PDF only when signature, extension and declared MIME agree', () => {
    const result=validateDocumentContent(Buffer.from('%PDF-1.7\nminimal test document\n%%EOF'),'registration.pdf','application/pdf');
    expect(result.mimeType).toBe('application/pdf');expect(result.sha256).toMatch(/^[a-f0-9]{64}$/);
  });
  it('rejects a signature that conflicts with the declared format', () => {
    expect(()=>validateDocumentContent(Buffer.from('%PDF-1.7\n%%EOF'),'registration.jpg','image/jpeg')).toThrow(BadRequestException);
  });
  it('rejects malformed DOCX ZIP containers', () => {
    expect(()=>validateDocumentContent(Buffer.from([0x50,0x4b,0x03,0x04,0,0,0,0]),'registration.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document')).toThrow(BadRequestException);
  });
  it('fails closed when the ClamAV endpoint or version is not configured', async () => {
    vi.stubEnv('CLAMAV_HOST','');vi.stubEnv('CLAMAV_VERSION','');
    await expect(scanDocumentWithClamAv(Buffer.from('test'))).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
