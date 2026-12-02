import { describe, expect, it } from 'vitest';
import { resolveDocumentMimeType } from '../lib/api';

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
