import { describe, expect, it, vi } from 'vitest';
import { CatalogImportService } from '../../../modules/catalog-import/catalog-import.service';

const caller = { sub: '00000000-0000-4000-8000-000000000001', role: 'SUPER_ADMIN', activeOrg: null };

function emptyPlan() {
  return {
    categories: [], brands: [], attributeGroups: [], attributes: [], attributeOptions: [],
    productTypes: [], productTypeAttributes: [], products: [], productAttributes: [],
    variants: [], variantAttributes: [], sources: [],
    summary: { totalCreate: 0, totalUpdate: 0, totalUnchanged: 0, byEntity: {} },
  };
}

describe('CatalogImportService durable plan recovery', () => {
  it('rehydrates plan, nested resolver maps, errors and publishability without process cache', async () => {
    const job = {
      id: 'import-1',
      planSnapshot: emptyPlan(),
      refsSnapshot: {
        brandIds: { brand: 'brand-id' },
        categoryIds: { category: 'category-id' },
        attributeGroupIds: { group: 'group-id' },
        attributeIds: { color: 'attribute-id' },
        attributeOptions: { color: { blue: 'option-id' } },
        productTypeIds: { phone: 'type-id' },
        productIds: { phone: 'product-id' },
        variantIds: { 'PHONE-BLUE': 'variant-id' },
        attributeTypes: { color: 'SELECT' },
      },
      stats: {
        previewPublishability: {
          totalProductTypes: 1,
          publishable: 1,
          notPublishable: 0,
          warnings: 0,
          details: [],
        },
      },
    };
    const errorRows = [{
      sheet: 'products',
      rowNumber: 4,
      entityType: 'products',
      externalKey: 'phone',
      field: 'title',
      errorCode: 'REQUIRED',
      errorMessage: 'Title is required',
      rawValue: null,
      suggestedFix: 'Provide a title',
      severity: 'ERROR',
    }];
    const jobQuery = {
      from: () => ({
        where: () => ({
          limit: async () => [job],
        }),
      }),
    };
    const errorsQuery = {
      from: () => ({
        where: () => ({
          orderBy: async () => errorRows,
        }),
      }),
    };
    const db = {
      withActorContext: async (_actor: unknown, operation: () => Promise<unknown>) => operation(),
      db: {
        select: vi.fn()
          .mockReturnValueOnce(jobQuery)
          .mockReturnValueOnce(errorsQuery),
      },
    };
    const service = new CatalogImportService(
      db as any, {} as any, {} as any, {} as any, {} as any,
      {} as any, {} as any, {} as any, {} as any, {} as any,
    );

    const restored = await (service as any).loadPlanSnapshot('import-1', caller);

    expect(restored.plan).toEqual(job.planSnapshot);
    expect(restored.refs.attributeOptions.get('color')?.get('blue')).toBe('option-id');
    expect(restored.refs.attributeTypes.get('color')).toBe('SELECT');
    expect(restored.errors[0]).toMatchObject({
      entityType: 'products',
      rowNumber: 4,
      errorMessage: 'Title is required',
    });
    expect(restored.previewPublishability).toEqual(job.stats.previewPublishability);
  });

  it('rejects imports with missing durable plan snapshots', async () => {
    const jobQuery = {
      from: () => ({
        where: () => ({
          limit: async () => [{ id: 'import-2', planSnapshot: null, refsSnapshot: null }],
        }),
      }),
    };
    const errorsQuery = {
      from: () => ({
        where: () => ({
          orderBy: async () => [],
        }),
      }),
    };
    const db = {
      withActorContext: async (_actor: unknown, operation: () => Promise<unknown>) => operation(),
      db: { select: vi.fn().mockReturnValueOnce(jobQuery).mockReturnValueOnce(errorsQuery) },
    };
    const service = new CatalogImportService(
      db as any, {} as any, {} as any, {} as any, {} as any,
      {} as any, {} as any, {} as any, {} as any, {} as any,
    );

    await expect((service as any).loadPlanSnapshot('import-2', caller))
      .rejects.toThrow('No durable validated plan is available');
  });
});
