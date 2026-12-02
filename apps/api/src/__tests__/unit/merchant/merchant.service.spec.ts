import { describe, it, expect, vi } from 'vitest';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { MerchantService } from '../../../modules/merchant/merchant.service';
import { products } from '../../../modules/catalog/catalog.schema';
import {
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
    expect(result.resolvedAt === null).toBe(decision === 'REVISION');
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
  it.each(['APPROVED', 'REJECTED'])('refuses already %s requests', async (status) => {
    const test = setup(status);
    await expect(
      test.service.reviewVerification('request', 'reviewer', 'APPROVED'),
    ).rejects.toThrow('already resolved');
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
  function mockUploadDb() {
    const values = vi.fn().mockResolvedValue(undefined);
    const insert = vi.fn(() => ({ values }));
    const findFirst = vi.fn().mockResolvedValue({ id: 'doc-1' });
    const db = {
      withActorContext: vi.fn(async (_context: unknown, operation: () => Promise<unknown>) => operation()),
      db: { insert, query: { businessDocuments: { findFirst } } },
    };
    return { db, values };
  }

  it('persists the client-supplied storageKey so downloads presign the uploaded object', async () => {
    const { db, values } = mockUploadDb();
    const storage = {
      createPresignedGetUrl: vi.fn(),
      createPresignedPutUrl: vi.fn(),
      headObject: vi.fn().mockResolvedValue({ ContentLength: 123, ContentType: 'application/pdf' }),
    };
    const service = new MerchantService(db as any, { publish: vi.fn() } as any, storage as any);

    await service.uploadDocument({
      orgId: 'org-1',
      storeId: 'store-1',
      docType: 'COMMERCIAL_REG',
      fileName: 'cr.pdf',
      mimeType: 'application/pdf',
      fileSize: 123,
      uploadedBy: 'user-1',
      storageKey: 'docs/org-1/store-1/00000000-0000-4000-8000-000000000003/cr.pdf',
    });

    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        fileName: 'cr.pdf',
        storageKey: 'docs/org-1/store-1/00000000-0000-4000-8000-000000000003/cr.pdf',
      }),
    );
  });

  it('rejects cross-tenant callers before checking storage metadata', async () => {
    const { db, values } = mockUploadDb();
    const storage = { headObject: vi.fn() };
    const service = new MerchantService(db as any, { publish: vi.fn() } as any, storage as any);
    await expect(service.uploadDocument({
      orgId: 'org-B', storeId: 'store-B', docType: 'COMMERCIAL_REG', fileName: 'cr.pdf',
      mimeType: 'application/pdf', fileSize: 123, uploadedBy: 'user-1',
      storageKey: 'docs/org-B/store-B/00000000-0000-4000-8000-000000000003/cr.pdf',
    }, { sub: 'user-1', role: 'MERCHANT', activeOrg: 'org-A' } as any)).rejects.toThrow(ForbiddenException);
    expect(storage.headObject).not.toHaveBeenCalled();
    expect(values).not.toHaveBeenCalled();
  });

  it('rejects registration when the uploaded object does not exist', async () => {
    const { db, values } = mockUploadDb();
    const storage = { headObject: vi.fn().mockRejectedValue(new Error('NoSuchKey')) };
    const service = new MerchantService(db as any, { publish: vi.fn() } as any, storage as any);

    await expect(service.uploadDocument({
      orgId: 'org-1',
      storeId: 'store-1',
      docType: 'COMMERCIAL_REG',
      fileName: 'cr.pdf',
      mimeType: 'application/pdf',
      fileSize: 123,
      uploadedBy: 'user-1',
      storageKey: 'docs/org-1/store-1/00000000-0000-4000-8000-000000000003/cr.pdf',
    })).rejects.toThrow('Uploaded document object was not found in storage');
    expect(values).not.toHaveBeenCalled();
  });

  it('rejects a storage key outside the requested organization/store scope', async () => {
    const { db, values } = mockUploadDb();
    const storage = { headObject: vi.fn() };
    const service = new MerchantService(db as any, { publish: vi.fn() } as any, storage as any);

    await expect(service.uploadDocument({
      orgId: 'org-1',
      storeId: 'store-1',
      docType: 'COMMERCIAL_REG',
      fileName: 'cr.pdf',
      mimeType: 'application/pdf',
      fileSize: 123,
      uploadedBy: 'user-1',
      storageKey: 'docs/org-1/store-2/00000000-0000-4000-8000-000000000003/cr.pdf',
    })).rejects.toThrow('Document storage key does not match its organization/store');
    expect(storage.headObject).not.toHaveBeenCalled();
    expect(values).not.toHaveBeenCalled();
  });

  it('rejects mismatched object size or MIME metadata', async () => {
    const { db, values } = mockUploadDb();
    const storage = { headObject: vi.fn().mockResolvedValue({ ContentLength: 124, ContentType: 'application/pdf' }) };
    const service = new MerchantService(db as any, { publish: vi.fn() } as any, storage as any);

    await expect(service.uploadDocument({
      orgId: 'org-1',
      storeId: 'store-1',
      docType: 'COMMERCIAL_REG',
      fileName: 'cr.pdf',
      mimeType: 'application/pdf',
      fileSize: 123,
      uploadedBy: 'user-1',
      storageKey: 'docs/org-1/store-1/00000000-0000-4000-8000-000000000003/cr.pdf',
    })).rejects.toThrow('Uploaded document size does not match');
    expect(values).not.toHaveBeenCalled();
  });

  it('falls back to a deterministic docs/{orgId}/{docId}/{fileName} key when none is supplied', async () => {
    const { db, values } = mockUploadDb();
    const storage = { createPresignedGetUrl: vi.fn(), createPresignedPutUrl: vi.fn() };
    const service = new MerchantService(db as any, { publish: vi.fn() } as any, storage as any);

    await service.uploadDocument({
      orgId: 'org-1',
      docType: 'COMMERCIAL_REG',
      fileName: 'cr.pdf',
      uploadedBy: 'user-1',
    });

    const inserted = values.mock.calls.at(-1)?.[0] as { storageKey: string };
    expect(inserted.storageKey).toMatch(/^docs\/org-1\/[^/]+\/cr\.pdf$/);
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
