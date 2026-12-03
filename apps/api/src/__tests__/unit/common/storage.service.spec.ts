import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSignedUrl: vi.fn(),
}));

vi.mock('@aws-sdk/client-s3', () => ({
  S3Client: class {
    send = vi.fn();
    constructor(_options: unknown) {}
  },
  CopyObjectCommand: class { constructor(public input: Record<string, unknown>) {} },
  DeleteObjectCommand: class { constructor(public input: unknown) {} },
  GetObjectCommand: class { constructor(public input: unknown) {} },
  HeadObjectCommand: class { constructor(public input: unknown) {} },
  PutObjectCommand: class { constructor(public input: Record<string, unknown>) {} },
}));

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: mocks.getSignedUrl,
}));

import { StorageService } from '../../../common/storage/storage.service';

describe('StorageService presigned document uploads', () => {
  beforeEach(() => {
    vi.stubEnv('S3_ENDPOINT', 'https://s3.example.test');
    vi.stubEnv('S3_REGION', 'us-east-1');
    vi.stubEnv('S3_ACCESS_KEY', 'test-access-key');
    vi.stubEnv('S3_SECRET_KEY', 'test-secret-key');
    vi.stubEnv('S3_UPLOADS_BUCKET', 'scs-uploads');
    vi.stubEnv('S3_MEDIA_BUCKET', 'scs-media');
    mocks.getSignedUrl.mockReset().mockResolvedValue('https://signed.example.test/upload');
  });

  it('signs Content-Length when the expected upload size is supplied', async () => {
    const storage = new StorageService();

    await expect(
      storage.createPresignedPutUrl(
        'scs-uploads',
        'docs/org/store/file/document.pdf',
        'application/pdf',
        900,
        1024,
      ),
    ).resolves.toBe('https://signed.example.test/upload');

    const [, command, options] = mocks.getSignedUrl.mock.calls[0] as [
      unknown,
      { input: Record<string, unknown> },
      { signableHeaders?: Set<string> },
    ];
    expect(command.input).toMatchObject({
      Bucket: 'scs-uploads',
      Key: 'docs/org/store/file/document.pdf',
      ContentType: 'application/pdf',
      ContentLength: 1024,
    });
    expect(options.signableHeaders).toEqual(new Set(['content-length']));
  });

  it('does not force a Content-Length signature when no expected size is provided', async () => {
    const storage = new StorageService();

    await storage.createPresignedPutUrl(
      'scs-uploads',
      'docs/org/store/file/document.pdf',
      'application/pdf',
    );

    const options = mocks.getSignedUrl.mock.calls[0]?.[2] as {
      signableHeaders?: Set<string>;
    };
    expect(options.signableHeaders).toBeUndefined();
  });
});
