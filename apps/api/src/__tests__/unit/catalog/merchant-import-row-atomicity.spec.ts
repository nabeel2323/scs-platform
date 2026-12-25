import { describe, expect, it, vi } from 'vitest';
import { CatalogService } from '../../../modules/catalog/catalog.service';
import { ImportValidationService } from '../../../modules/catalog/import-validation.service';

function createCatalogService(db: any) {
  return new CatalogService(
    db,
    { client: { del: vi.fn() } } as any,
    {} as any,
    { createPresignedGetUrl: vi.fn() } as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );
}

describe('merchant import shared-brand scope', () => {
  it('resolves an existing platform brand without creating a shared brand', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const insert = vi.fn();
    const service = createCatalogService({
      db: { query: { brands: { findFirst } }, insert },
    });

    await expect((service as any).findExistingBrand('Unlisted Brand')).resolves.toBeNull();

    expect(findFirst).toHaveBeenCalledTimes(1);
    expect(insert).not.toHaveBeenCalled();
  });

  it('marks a missing platform brand as a blocking preview error', async () => {
    const emptySelect = {
      where: vi.fn().mockResolvedValue([]),
      then: (resolve: (value: any[]) => unknown) => resolve([]),
    };
    const db = {
      db: {
        select: vi.fn(() => ({
          from: vi.fn(() => emptySelect),
        })),
      },
    };
    const validator = new ImportValidationService(db as any);

    const result = await validator.validateRows(
      'store-1',
      { name: 'name', sku: 'sku', priceMinor: 'price', brand: 'brand' },
      [{ name: 'Widget', sku: 'W-1', price: '1000', brand: 'Unlisted Brand' }],
      1,
    );

    expect(result.validRows).toBe(0);
    expect(result.errorCount).toBe(1);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: 'brand',
          errorCode: 'REFERENCE_NOT_FOUND',
          severity: 'ERROR',
          suggestedFix: 'Ask a platform administrator to add the brand, then re-run the import',
        }),
      ]),
    );
  });
});

describe('merchant import row savepoints', () => {
  it('rolls back a failed row while allowing valid sibling rows in the same chunk to commit', async () => {
    const updatePayloads: Record<string, unknown>[] = [];
    const returning = vi.fn().mockResolvedValue([{ id: 'chunk-1' }]);
    const where = vi.fn(() => {
      const result = Promise.resolve(undefined) as Promise<unknown> & { returning: typeof returning };
      result.returning = returning;
      return result;
    });
    const set = vi.fn((payload: Record<string, unknown>) => {
      updatePayloads.push(payload);
      return { where };
    });
    const update = vi.fn(() => ({ set }));

    const rowRollbacks: unknown[] = [];
    const rowTransaction = vi.fn(async (operation: (tx: any) => Promise<unknown>) => {
      try {
        return await operation({ transactionLabel: 'row-savepoint' });
      } catch (error) {
        rowRollbacks.push(error);
        throw error;
      }
    });
    const tx = { update, transaction: rowTransaction };
    const db = {
      withActorContext: async (_context: unknown, operation: () => Promise<unknown>) => operation(),
      db: {
        update,
        transaction: async (operation: (tx: any) => Promise<unknown>) => operation(tx),
      },
    };
    const service = createCatalogService(db);
    const importRow = vi.spyOn(service as any, 'importRow').mockImplementation(
      async (_storeId: string, _priceListId: string, _mapping: Record<string, string>, row: { sku: string }) => {
        if (row.sku === 'BAD-1') throw new Error('invalid typed attribute');
        return row.sku === 'GOOD-1' ? 'created' : 'updated';
      },
    );

    await (service as any).processChunk(
      'job-1',
      { id: 'chunk-1', attemptCount: 0, startRow: 0 },
      [
        { name: 'First', sku: 'GOOD-1' },
        { name: 'Broken', sku: 'BAD-1' },
        { name: 'Last', sku: 'GOOD-2' },
      ],
      {},
      'price-list-1',
      'store-1',
      { sub: 'merchant-1', role: 'MERCHANT_OWNER', activeOrg: 'org-1' },
    );

    expect(rowTransaction).toHaveBeenCalledTimes(3);
    expect(rowRollbacks).toHaveLength(1);
    expect(importRow).toHaveBeenCalledTimes(3);
    expect(importRow.mock.calls.every((call) => (call[5] as any)?.transactionLabel === 'row-savepoint')).toBe(true);
    expect(updatePayloads).toContainEqual(
      expect.objectContaining({
        status: 'COMPLETED',
        processedRows: 3,
        createdCount: 1,
        updatedCount: 1,
        errorCount: 1,
      }),
    );
  });
});
