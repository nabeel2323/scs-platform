import { describe, it, expect, vi } from 'vitest';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { MerchantService } from '../../../modules/merchant/merchant.service';
import { products } from '../../../modules/catalog/catalog.schema';
import {
  businessDocuments,
  stores,
  storeMembers,
  verificationRequests,
} from '../../../modules/merchant/merchant.schema';
import { organizations } from '../../../modules/identity/identity.schema';
import { PgDialect } from 'drizzle-orm/pg-core';

/**
 * A4-8 — merchant customers endpoint returns snake_case rows from raw SQL,
 * but both clients (web and mobile) parse camelCase keys. The service must
 * map the response so the contract is stable.
 */

function createMocks() {
  const execute = vi.fn();
  const db = {
    db: {
      execute,
      query: {
        stores: {
          findMany: vi.fn(),
        },
      },
    },
  };
  const outbox = { publish: vi.fn() };
  const storage = {
    createPresignedGetUrl: vi.fn(),
    createPresignedPutUrl: vi.fn(),
    putObject: vi.fn(),
    getObject: vi.fn(),
    deleteObject: vi.fn(),
    exists: vi.fn(),
  };

  return { db, outbox, storage, execute };
}

describe('MerchantService.reviewVerification', () => {
  function setup(
    status = 'SUBMITTED',
    missing?: 'request' | 'store',
    mismatch = false,
    orgVerificationStatus = 'PENDING',
  ) {
    const request = { id: 'request', storeId: 'store', orgId: 'org', status };
    const lock = vi
      .fn()
      .mockResolvedValueOnce(missing === 'request' ? [] : [request])
      .mockResolvedValueOnce(
        missing === 'store' ? [] : [{ id: 'store', orgId: mismatch ? 'wrong' : 'org' }],
      )
      .mockResolvedValueOnce([{ verificationStatus: orgVerificationStatus }]);
    const updates: { table: unknown; values: any; predicate: any }[] = [];
    const insert = vi.fn().mockResolvedValue(undefined);
    const tx = {
      select: () => ({ from: () => ({ where: () => ({ for: lock }) }) }),
      update: (table: unknown) => ({
        set: (values: any) => ({
          where: (predicate: any) => {
            updates.push({ table, values, predicate });
            return {
              returning: async () =>
                table === verificationRequests ? [{ ...request, ...values }] : [{ id: 'product' }],
            };
          },
        }),
      }),
      insert: () => ({ values: insert }),
    };
    const transaction = vi.fn(async (callback: any) => callback(tx));
    const outbox = { publish: vi.fn() };
    const service = new MerchantService({ db: { transaction } } as any, outbox as any, {} as any);
    return { service, updates, insert, transaction, outbox, lock };
  }
  it('locks request/store, batches scoped activation, and inserts transactional outbox', async () => {
    const test = setup();
    const result = await test.service.reviewVerification(
      'request',
      'reviewer',
      'APPROVED',
      'Reviewed',
    );
    expect(test.lock.mock.calls).toEqual([['update'], ['update'], ['update']]);
    expect(result.autoActivatedProductCount).toBe(1);
    const productUpdate = test.updates.find((update) => update.table === products)!;
    expect(productUpdate.values).toMatchObject({
      status: 'ACTIVE',
      isAvailable: true,
      updatedAt: result.reviewedAt,
    });
    const query = new PgDialect().sqlToQuery(productUpdate.predicate);
    expect(query.params).toContain('store');
    expect(query.params).toContain('DRAFT');
    expect(query.sql).toContain('"products"."deleted_at" is null');
    expect(query.sql).toContain('count(distinct ref)');
    expect(test.updates.find((update) => update.table === stores)?.values.updatedAt).toBe(
      result.reviewedAt,
    );
    const documentUpdate = test.updates.find((update) => update.table === businessDocuments)!;
    const documentPredicate = new PgDialect().sqlToQuery(documentUpdate.predicate);
    expect(documentPredicate.params).toEqual(expect.arrayContaining(['PENDING', 'store', 'org']));
    expect(documentPredicate.sql).toContain('verification_status');
    expect(test.updates.some((update) => update.table === organizations)).toBe(true);
    expect(test.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({ autoActivatedProductCount: 1 }),
      }),
    );
    expect(test.outbox.publish).not.toHaveBeenCalled();
  });
  it.each(['REJECTED', 'REVISION'] as const)('%s does not activate products', async (decision) => {
    const test = setup();
    const result = await test.service.reviewVerification(
      'request', 'reviewer', decision,
      decision === 'REVISION' ? 'Please provide an updated document' : undefined,
      decision === 'REJECTED' ? ['The submitted certificate is expired'] : undefined,
    );
    expect(result.autoActivatedProductCount).toBe(0);
    const organizationUpdate = test.updates.find((update) => update.table === organizations);
    expect(organizationUpdate?.values.verificationStatus).toBe(
      decision === 'REJECTED' ? 'REJECTED' : 'IN_REVIEW',
    );
    expect(test.updates.some((update) => update.table === products)).toBe(false);
    expect(result.resolvedAt).toBeTruthy();
  });
  it.each([
    ['APPROVED', 'VERIFIED'],
    ['REJECTED', 'REJECTED'],
    ['REVISION', 'IN_REVIEW'],
  ] as const)(
    'applies the %s review decision to the shared organization status even if it was previously VERIFIED',
    async (decision, expectedStatus) => {
      const test = setup('SUBMITTED', undefined, false, 'VERIFIED');
      await test.service.reviewVerification(
        'request',
        'reviewer',
        decision,
        decision === 'REVISION' ? 'Please update the organization/store documents' : undefined,
        decision === 'REJECTED' ? ['Submitted verification documents are invalid'] : undefined,
      );
      expect(test.lock.mock.calls).toEqual([['update'], ['update'], ['update']]);
      expect(test.updates.find((update) => update.table === organizations)?.values.verificationStatus)
        .toBe(expectedStatus);
    },
  );
  it.each(['APPROVED', 'REJECTED', 'REVISION'])('refuses non-open %s requests', async (status) => {
    const test = setup(status);
    await expect(
      test.service.reviewVerification('request', 'reviewer', 'APPROVED'),
    ).rejects.toThrow('not open for review');
    expect(test.updates).toHaveLength(0);
  });
  it.each(['request', 'store'] as const)('rejects missing %s without writes', async (missing) => {
    const test = setup('SUBMITTED', missing);
    await expect(
      test.service.reviewVerification('request', 'reviewer', 'APPROVED'),
    ).rejects.toThrow('not found');
    expect(test.updates).toHaveLength(0);
  });
  it('rejects organization mismatch', async () => {
    const test = setup('SUBMITTED', undefined, true);
    await expect(
      test.service.reviewVerification('request', 'reviewer', 'APPROVED'),
    ).rejects.toThrow('does not match');
    expect(test.updates).toHaveLength(0);
  });
  it('validates decisions and bounded notes before opening a transaction', async () => {
    const test = setup();
    await expect(
      test.service.reviewVerification('request', 'reviewer', 'INVALID' as any),
    ).rejects.toThrow();
    await expect(
      test.service.reviewVerification('request', 'reviewer', 'APPROVED', 'x'.repeat(5001)),
    ).rejects.toThrow();
    await expect(
      test.service.reviewVerification('request', 'reviewer', 'REJECTED', undefined, [
        'x'.repeat(501),
      ]),
    ).rejects.toThrow();
    expect(test.transaction).not.toHaveBeenCalled();
  });
  it('propagates an outbox failure to the transaction', async () => {
    const test = setup();
    test.insert.mockRejectedValue(new Error('outbox unavailable'));
    await expect(
      test.service.reviewVerification('request', 'reviewer', 'APPROVED'),
    ).rejects.toThrow('outbox unavailable');
  });
});

describe('MerchantService.getCustomersByOrg', () => {
  it('returns an empty array when the org has no stores', async () => {
    const mocks = createMocks();
    mocks.db.db.query.stores.findMany.mockResolvedValue([]);
    const service = new MerchantService(mocks.db as any, mocks.outbox as any, mocks.storage as any);

    const result = await service.getCustomersByOrg('org-1');

    expect(result).toEqual([]);
    expect(mocks.execute).not.toHaveBeenCalled();
  });

  it('aggregates Drizzle order rows into per-buyer camelCase summaries', async () => {
    const mocks = createMocks();
    mocks.db.db.query.stores.findMany.mockResolvedValue([{ id: 'store-1' }, { id: 'store-2' }]);
    // The service now uses Drizzle's query builder and aggregates in JS.
    // Each row represents a single order with buyer contact info.
    const selectFn = vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        innerJoin: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockResolvedValue([
              {
                buyerId: 'buyer-1',
                buyerName: 'Alice',
                buyerPhone: '+1234567890',
                buyerEmail: 'alice@example.com',
                totalMinor: 5000,
                currency: 'SAR',
                createdAt: new Date('2026-09-01T10:00:00Z'),
              },
              {
                buyerId: 'buyer-1',
                buyerName: 'Alice',
                buyerPhone: '+1234567890',
                buyerEmail: 'alice@example.com',
                totalMinor: 5000,
                currency: 'SAR',
                createdAt: new Date('2026-08-20T08:00:00Z'),
              },
              {
                buyerId: 'buyer-1',
                buyerName: 'Alice',
                buyerPhone: '+1234567890',
                buyerEmail: 'alice@example.com',
                totalMinor: 2500,
                currency: 'AED',
                createdAt: new Date('2026-08-10T12:00:00Z'),
              },
              {
                buyerId: 'buyer-2',
                buyerName: 'Bob',
                buyerPhone: null,
                buyerEmail: 'bob@example.com',
                totalMinor: 4000,
                currency: 'SAR',
                createdAt: new Date('2026-08-15T14:30:00Z'),
              },
              {
                buyerId: 'buyer-2',
                buyerName: 'Bob',
                buyerPhone: null,
                buyerEmail: 'bob@example.com',
                totalMinor: 3500,
                currency: 'SAR',
                createdAt: new Date('2026-08-10T09:00:00Z'),
              },
            ]),
          }),
        }),
      }),
    });
    (mocks.db.db as any).select = selectFn;
    const service = new MerchantService(mocks.db as any, mocks.outbox as any, mocks.storage as any);

    const result = await service.getCustomersByOrg('org-1');

    expect(result).toEqual([
      {
        buyerId: 'buyer-1',
        buyerName: 'Alice',
        buyerPhone: '+1234567890',
        buyerEmail: 'alice@example.com',
        orderCount: 3,
        totalSpentMinor: 12500,
        spentByCurrency: [
          { currency: 'SAR', totalMinor: 10000 },
          { currency: 'AED', totalMinor: 2500 },
        ],
        lastOrderAt: new Date('2026-09-01T10:00:00Z'),
      },
      {
        buyerId: 'buyer-2',
        buyerName: 'Bob',
        buyerPhone: null,
        buyerEmail: 'bob@example.com',
        orderCount: 2,
        totalSpentMinor: 7500,
        spentByCurrency: [{ currency: 'SAR', totalMinor: 7500 }],
        lastOrderAt: new Date('2026-08-15T14:30:00Z'),
      },
    ]);
  });

  it('handles null totalMinor values gracefully', async () => {
    const mocks = createMocks();
    mocks.db.db.query.stores.findMany.mockResolvedValue([{ id: 'store-1' }]);
    // A buyer whose order has null totalMinor (e.g. a zero-value or incomplete order).
    // Number(null) === 0, so the aggregation must not throw.
    const selectFn = vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        innerJoin: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockResolvedValue([
              {
                buyerId: 'buyer-1',
                buyerName: 'Alice',
                buyerPhone: null,
                buyerEmail: null,
                totalMinor: null,
                currency: 'SAR',
                createdAt: new Date('2026-08-01T10:00:00Z'),
              },
            ]),
          }),
        }),
      }),
    });
    (mocks.db.db as any).select = selectFn;
    const service = new MerchantService(mocks.db as any, mocks.outbox as any, mocks.storage as any);

    const result = await service.getCustomersByOrg('org-1');

    expect(result).toEqual([
      {
        buyerId: 'buyer-1',
        buyerName: 'Alice',
        buyerPhone: null,
        buyerEmail: null,
        orderCount: 1,
        totalSpentMinor: 0,
        spentByCurrency: [{ currency: 'SAR', totalMinor: 0 }],
        lastOrderAt: new Date('2026-08-01T10:00:00Z'),
      },
    ]);
  });
});

describe('MerchantService.uploadDocument', () => {
  it('rejects direct final-key registration without a server-created quarantine intent', async () => {
    const service = new MerchantService({} as any, {} as any, {} as any);
    await expect(service.uploadDocument({
      orgId: 'org-1', storeId: 'store-1', docType: 'COMMERCIAL_REG',
      fileName: 'cr.pdf', mimeType: 'application/pdf', fileSize: 123,
      uploadedBy: 'user-1', storageKey: 'docs/org-1/store-1/arbitrary/cr.pdf',
    })).rejects.toThrow('A valid upload intent is required');
  });
});

describe('MerchantService.presignForMerchant', () => {
  function setup(doc: any, membership: any) {
    const findFirstDoc = vi.fn().mockResolvedValue(doc);
    const findFirstMember = vi.fn().mockResolvedValue(membership);
    const db = {
      db: {
        query: {
          businessDocuments: { findFirst: findFirstDoc },
          organizationMembers: { findFirst: findFirstMember },
        },
        update: vi.fn().mockReturnValue({
          set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) }),
        }),
      },
    };
    const storage = { createPresignedGetUrl: vi.fn().mockResolvedValue('https://presigned-url') };
    const service = new MerchantService(db as any, { publish: vi.fn() } as any, storage as any);
    return { service, findFirstDoc, findFirstMember, storage };
  }

  it('returns presigned URL when user is an org member', async () => {
    const doc = { id: 'doc-1', orgId: 'org-1', storageKey: 'docs/org-1/doc-1/cr.pdf' };
    const membership = { userId: 'user-1', orgId: 'org-1' };
    const { service, storage } = setup(doc, membership);

    const result = await service.presignForMerchant('doc-1', 'user-1');

    expect(result.downloadUrl).toBe('https://presigned-url');
    expect(storage.createPresignedGetUrl).toHaveBeenCalled();
  });

  it('throws ForbiddenException when user is not an org member', async () => {
    const doc = { id: 'doc-1', orgId: 'org-1', storageKey: 'docs/org-1/doc-1/cr.pdf' };
    const { service } = setup(doc, null);

    await expect(service.presignForMerchant('doc-1', 'intruder')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('throws NotFoundException when document does not exist', async () => {
    const { service } = setup(null, null);

    await expect(service.presignForMerchant('nonexistent', 'user-1')).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('MerchantService.createStore', () => {
  it('creates the store, initial OWNER membership and outbox event in one transaction', async () => {
    const createdStore = {
      id: 'store-created',
      orgId: 'org-1',
      slug: 'new-store',
      displayName: 'New Store',
    };
    const storesFindFirst = vi
      .fn()
      .mockResolvedValueOnce(null) // slug uniqueness check
      .mockResolvedValueOnce(createdStore); // read-back after commit
    const inserted: Array<{ table: unknown; values: unknown }> = [];
    const tx = {
      insert: (table: unknown) => ({
        values: async (values: unknown) => {
          inserted.push({ table, values });
          return undefined;
        },
      }),
    };
    const transaction = vi.fn(
      async (callback: (transactionClient: typeof tx) => Promise<unknown>) => callback(tx),
    );
    const db = {
      db: {
        transaction,
        query: {
          organizations: { findFirst: vi.fn().mockResolvedValue({ id: 'org-1' }) },
          organizationMembers: { findFirst: vi.fn().mockResolvedValue({ status: 'ACTIVE' }) },
          stores: { findFirst: storesFindFirst },
        },
      },
    };
    const outbox = { publish: vi.fn().mockResolvedValue('event-1') };
    const service = new MerchantService(db as any, outbox as any, {} as any);

    const result = await service.createStore(
      { orgId: 'org-1', displayName: 'New Store' } as any,
      'user-1',
    );

    expect(result).toEqual(createdStore);
    expect(transaction).toHaveBeenCalledOnce();
    expect(inserted.find((row) => row.table === stores)?.values).toMatchObject({
      id: expect.any(String),
      orgId: 'org-1',
      displayName: 'New Store',
    });
    expect(inserted.find((row) => row.table === storeMembers)?.values).toMatchObject({
      storeId: expect.any(String),
      userId: 'user-1',
      role: 'OWNER',
      status: 'ACTIVE',
    });
    const createdStoreInsert = inserted.find((row) => row.table === stores)?.values as {
      id: string;
    };
    expect(inserted.find((row) => row.table === storeMembers)?.values).toMatchObject({
      storeId: createdStoreInsert.id,
    });
    expect(outbox.publish).toHaveBeenCalledWith(
      'merchant.store.created',
      createdStoreInsert.id,
      expect.objectContaining({ storeId: createdStoreInsert.id, orgId: 'org-1' }),
      { userId: 'user-1' },
      null,
      tx,
    );
  });

  it('propagates an outbox failure so the store transaction can roll back', async () => {
    const inserted: unknown[] = [];
    const tx = {
      insert: (table: unknown) => ({
        values: async (values: unknown) => {
          inserted.push({ table, values });
          return undefined;
        },
      }),
    };
    const transaction = vi.fn(
      async (callback: (transactionClient: typeof tx) => Promise<unknown>) => callback(tx),
    );
    const db = {
      db: {
        transaction,
        query: {
          organizations: { findFirst: vi.fn().mockResolvedValue({ id: 'org-1' }) },
          organizationMembers: { findFirst: vi.fn().mockResolvedValue({ status: 'ACTIVE' }) },
          stores: { findFirst: vi.fn().mockResolvedValue(null) },
        },
      },
    };
    const outbox = { publish: vi.fn().mockRejectedValue(new Error('outbox unavailable')) };
    const service = new MerchantService(db as any, outbox as any, {} as any);

    await expect(
      service.createStore({ orgId: 'org-1', displayName: 'New Store' } as any, 'user-1'),
    ).rejects.toThrow('outbox unavailable');
    expect(inserted).toHaveLength(2);
    expect(outbox.publish).toHaveBeenCalledOnce();
  });
});

describe('MerchantService onboarding create idempotency', () => {
  it('replays store creation only for the same owner and matching payload', async () => {
    const key = '8b7b6f1a-34f0-4b79-9d8b-1e5b7d4a9c02';
    const existingStore = {
      id: key, orgId: 'org-1', displayName: 'Example Store', description: null,
      logoUrl: null, coverUrl: null, currency: 'SAR', timezone: 'Asia/Riyadh',
      locale: 'ar', address: {},
    };
    const transaction = vi.fn();
    const db = { db: {
      transaction,
      query: {
        organizations: { findFirst: vi.fn().mockResolvedValue({ id: 'org-1' }) },
        organizationMembers: { findFirst: vi.fn().mockResolvedValue({ status: 'ACTIVE' }) },
        stores: { findFirst: vi.fn().mockResolvedValue(existingStore) },
        storeMembers: { findFirst: vi.fn().mockResolvedValue({ status: 'ACTIVE', role: 'OWNER' }) },
      },
    }};
    const service = new MerchantService(db as any, { publish: vi.fn() } as any, {} as any);
    await expect(service.createStore({ orgId: 'org-1', displayName: 'Example Store' }, 'user-1', key))
      .resolves.toEqual(existingStore);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('replays warehouse creation only for the same store and matching payload', async () => {
    const key = '8b7b6f1a-34f0-4b79-9d8b-1e5b7d4a9c03';
    const existingStore = { id: 'store-1', orgId: 'org-1' };
    const existingWarehouse = {
      id: key, storeId: 'store-1', name: 'Main Warehouse', address: {},
      managerName: null, managerPhone: null, status: 'ACTIVE',
    };
    const transaction = vi.fn();
    const db = { db: {
      transaction,
      query: {
        stores: { findFirst: vi.fn().mockResolvedValue(existingStore) },
        warehouses: { findFirst: vi.fn().mockResolvedValue(existingWarehouse) },
      },
    }};
    const service = new MerchantService(db as any, { publish: vi.fn() } as any, {} as any);
    await expect(service.createWarehouse('store-1', { name: 'Main Warehouse' }, key))
      .resolves.toEqual(existingWarehouse);
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe('MerchantService document upload intent idempotency', () => {
  it('reuses the same actor-scoped staging intent for an identical file retry', async () => {
    const key = '8b7b6f1a-34f0-4b79-9d8b-1e5b7d4a9c05';
    const input = {
      orgId: 'org-1', storeId: 'store-1', fileName: 'certificate.pdf',
      mimeType: 'application/pdf', fileSize: 1024,
    };
    const existing = {
      id: key, ...input, uploadedBy: 'user-1',
      stagingKey: 'quarantine/docs/org-1/store-1/upload-key',
      status: 'UPLOADING', documentId: null,
    };
    const insert = vi.fn();
    const db = { db: {
      insert,
      query: { documentUploadIntents: { findFirst: vi.fn().mockResolvedValue(existing) } },
    }};
    const service = new MerchantService(db as any, { publish: vi.fn() } as any, {} as any);
    (service as any).runWithDocumentActor = (_caller: unknown, operation: () => Promise<unknown>) => operation();
    (service as any).assertDocumentUploadScope = vi.fn().mockResolvedValue(undefined);

    await expect(service.createDocumentUploadIntent(input, { sub: 'user-1', role: 'MERCHANT_OWNER', activeOrg: 'org-1' }, key))
      .resolves.toEqual({ id: key, storageKey: existing.stagingKey });
    expect(insert).not.toHaveBeenCalled();
  });

  it('rejects a document idempotency key reused across actors or file metadata', async () => {
    const key = '8b7b6f1a-34f0-4b79-9d8b-1e5b7d4a9c05';
    const existing = {
      id: key, orgId: 'org-1', storeId: 'store-1', fileName: 'other.pdf',
      mimeType: 'application/pdf', fileSize: 1024, uploadedBy: 'user-2',
      stagingKey: 'quarantine/docs/org-1/store-1/upload-key', status: 'UPLOADING', documentId: null,
    };
    const db = { db: {
      insert: vi.fn(),
      query: { documentUploadIntents: { findFirst: vi.fn().mockResolvedValue(existing) } },
    }};
    const service = new MerchantService(db as any, { publish: vi.fn() } as any, {} as any);
    (service as any).runWithDocumentActor = (_caller: unknown, operation: () => Promise<unknown>) => operation();
    (service as any).assertDocumentUploadScope = vi.fn().mockResolvedValue(undefined);

    await expect(service.createDocumentUploadIntent({
      orgId: 'org-1', storeId: 'store-1', fileName: 'certificate.pdf',
      mimeType: 'application/pdf', fileSize: 1024,
    }, { sub: 'user-1', role: 'MERCHANT_OWNER', activeOrg: 'org-1' }, key))
      .rejects.toThrow('Idempotency key was reused with different document details');
  });
});


describe('MerchantService cleaned document upload intent recovery', () => {
  const key = '8b7b6f1a-34f0-4b79-9d8b-1e5b7d4a9c06';
  const input = {
    orgId: 'org-1', storeId: 'store-1', fileName: 'certificate.pdf',
    mimeType: 'application/pdf', fileSize: 1024,
  };
  const caller = { sub: 'user-1', role: 'MERCHANT_OWNER', activeOrg: 'org-1' };

  it('reopens a fully cleaned, unregistered intent with the same deterministic key', async () => {
    const existing = {
      id: key, ...input, uploadedBy: caller.sub, stagingKey: 'quarantine/docs/org-1/store-1/retry',
      finalStorageKey: 'docs/org-1/store-1/retry/certificate.pdf', status: 'CLEANED',
      documentId: null, attemptCount: 4,
    };
    const returning = vi.fn().mockResolvedValue([{ id: key }]);
    const where = vi.fn().mockReturnValue({ returning });
    const set = vi.fn().mockReturnValue({ where });
    const update = vi.fn().mockReturnValue({ set });
    const db = { db: {
      update,
      query: { documentUploadIntents: { findFirst: vi.fn().mockResolvedValue(existing) } },
    }};
    const service = new MerchantService(db as any, { publish: vi.fn() } as any, {} as any);
    (service as any).runWithDocumentActor = (_caller: unknown, operation: () => Promise<unknown>) => operation();
    (service as any).assertDocumentUploadScope = vi.fn().mockResolvedValue(undefined);

    await expect(service.createDocumentUploadIntent(input, caller, key))
      .resolves.toEqual({ id: key, storageKey: existing.stagingKey });
    expect(update).toHaveBeenCalledOnce();
    expect(set).toHaveBeenCalledWith(expect.objectContaining({
      status: 'UPLOADING', attemptCount: 0, leaseOwner: null, leaseExpiresAt: null,
      nextAttemptAt: null, cleanedAt: null, lastErrorCode: null,
    }));
  });

  it('does not hand out a staging key while cleanup still owns the intent', async () => {
    const existing = {
      id: key, ...input, uploadedBy: caller.sub, stagingKey: 'quarantine/docs/org-1/store-1/retry',
      finalStorageKey: 'docs/org-1/store-1/retry/certificate.pdf', status: 'CLEANING',
      documentId: null,
    };
    const update = vi.fn();
    const db = { db: {
      update,
      query: { documentUploadIntents: { findFirst: vi.fn().mockResolvedValue(existing) } },
    }};
    const service = new MerchantService(db as any, { publish: vi.fn() } as any, {} as any);
    (service as any).runWithDocumentActor = (_caller: unknown, operation: () => Promise<unknown>) => operation();
    (service as any).assertDocumentUploadScope = vi.fn().mockResolvedValue(undefined);

    await expect(service.createDocumentUploadIntent(input, caller, key))
      .rejects.toThrow('Document upload intent is being finalized or cleaned');
    expect(update).not.toHaveBeenCalled();
  });
});
