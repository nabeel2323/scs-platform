import { afterEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { MerchantService } from '../../../modules/merchant/merchant.service';
import { MerchantDocumentCleanupWorker } from '../../../modules/merchant/merchant-document-cleanup.worker';

afterEach(() => vi.unstubAllEnvs());

function makeCleanupService(options?: { referenced?: { id: string } | null; deleteError?: Error }) {
  const intent = { id: 'intent-1', stagingKey: 'quarantine/docs/org-1/store-1/intent-1', finalStorageKey: 'docs/org-1/store-1/intent-1/registration.pdf', attemptCount: 1 };
  const txMock = { execute: vi.fn().mockResolvedValue({ rows: [intent] }) };
  type MockTransaction = typeof txMock;
  const transaction = vi.fn(async (callback: (transaction: MockTransaction) => Promise<unknown>) => callback(txMock));
  const withActorContext = vi.fn(async (_actor: unknown, operation: () => Promise<unknown>) => operation());
  const findFirst = vi.fn().mockResolvedValue(options?.referenced ?? null);
  const updates: unknown[] = [];
  const update = vi.fn(() => ({ set: (values: unknown) => ({ where: vi.fn(async () => { updates.push(values); return []; }) }) }));
  const db = { withActorContext, db: { transaction, query: { businessDocuments: { findFirst } }, update } };
  const storage = { deleteObject: vi.fn().mockImplementation(async () => { if (options?.deleteError) throw options.deleteError; }) };
  return { service: new MerchantService(db as any, {} as any, storage as any), storage, findFirst, updates };
}

describe('MerchantService.cleanupStaleDocumentUploadIntents', () => {
  it('deletes only unreferenced quarantine and final objects after configured retention', async () => {
    vi.stubEnv('MERCHANT_DOCUMENT_QUARANTINE_RETENTION_DAYS', '30');
    const test = makeCleanupService();
    await expect(test.service.cleanupStaleDocumentUploadIntents()).resolves.toEqual({ claimed: 1, committed: 0, cleaned: 1, retried: 0, failed: 0 });
    expect(test.storage.deleteObject).toHaveBeenNthCalledWith(1, 'scs-uploads', 'quarantine/docs/org-1/store-1/intent-1');
    expect(test.storage.deleteObject).toHaveBeenNthCalledWith(2, 'scs-uploads', 'docs/org-1/store-1/intent-1/registration.pdf');
    expect(test.findFirst).toHaveBeenCalledOnce();
  });

  it('preserves a final object and removes its quarantine copy when referenced by a business document', async () => {
    vi.stubEnv('MERCHANT_DOCUMENT_QUARANTINE_RETENTION_DAYS', '30');
    const test = makeCleanupService({ referenced: { id: 'document-1' } });
    await expect(test.service.cleanupStaleDocumentUploadIntents()).resolves.toMatchObject({ committed: 1, cleaned: 0 });
    expect(test.storage.deleteObject).toHaveBeenCalledOnce();
    expect(test.storage.deleteObject).toHaveBeenCalledWith('scs-uploads', 'quarantine/docs/org-1/store-1/intent-1');
    expect(test.updates).toContainEqual(expect.objectContaining({ status: 'FINALIZED', documentId: 'document-1' }));
  });

  it('schedules a bounded retry when storage deletion fails', async () => {
    vi.stubEnv('MERCHANT_DOCUMENT_QUARANTINE_RETENTION_DAYS', '30');
    const test = makeCleanupService({ deleteError: new Error('storage unavailable') });
    await expect(test.service.cleanupStaleDocumentUploadIntents()).resolves.toMatchObject({ retried: 1, failed: 0 });
    expect(test.updates).toContainEqual(expect.objectContaining({ status: 'CLEANUP_PENDING', lastErrorCode: 'STORAGE_CLEANUP_FAILED' }));
  });

  it('requires an explicitly configured retention period', async () => {
    vi.stubEnv('MERCHANT_DOCUMENT_QUARANTINE_RETENTION_DAYS', '');
    const test = makeCleanupService();
    await expect(test.service.cleanupStaleDocumentUploadIntents()).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('MerchantDocumentCleanupWorker', () => {
  it('remains disabled unless explicitly enabled', () => {
    vi.stubEnv('MERCHANT_DOCUMENT_CLEANUP_WORKER_ENABLED', 'false');
    const merchants = { cleanupStaleDocumentUploadIntents: vi.fn() };
    const worker = new MerchantDocumentCleanupWorker(merchants as any);
    worker.onModuleInit();
    expect((worker as any).timer).toBeNull();
    expect(merchants.cleanupStaleDocumentUploadIntents).not.toHaveBeenCalled();
    worker.onModuleDestroy();
  });

  it('does not start without an approved retention value', () => {
    vi.stubEnv('MERCHANT_DOCUMENT_CLEANUP_WORKER_ENABLED', 'true');
    vi.stubEnv('MERCHANT_DOCUMENT_QUARANTINE_RETENTION_DAYS', '');
    const worker = new MerchantDocumentCleanupWorker({ cleanupStaleDocumentUploadIntents: vi.fn() } as any);
    worker.onModuleInit();
    expect((worker as any).timer).toBeNull();
    worker.onModuleDestroy();
  });

  it('runs a cleanup poll when enabled with a valid retention value', async () => {
    vi.stubEnv('MERCHANT_DOCUMENT_CLEANUP_WORKER_ENABLED', 'true');
    vi.stubEnv('MERCHANT_DOCUMENT_QUARANTINE_RETENTION_DAYS', '30');
    vi.stubEnv('MERCHANT_DOCUMENT_CLEANUP_INTERVAL_MS', '30000');
    const merchants = { cleanupStaleDocumentUploadIntents: vi.fn().mockResolvedValue({ claimed: 0, committed: 0, cleaned: 0, retried: 0, failed: 0 }) };
    const worker = new MerchantDocumentCleanupWorker(merchants as any);
    worker.onModuleInit();
    await (worker as any).poll();
    expect(merchants.cleanupStaleDocumentUploadIntents).toHaveBeenCalledOnce();
    worker.onModuleDestroy();
  });
});
