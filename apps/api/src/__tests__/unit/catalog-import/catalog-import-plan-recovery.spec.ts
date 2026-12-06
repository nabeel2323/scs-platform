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
  it('isolates request overrides when concurrent executions share one instance cache', async () => {
    const sharedPlan: any = emptyPlan();
    sharedPlan.brands.push({
      entityType: 'brands',
      externalKey: 'brand',
      action: 'CREATE',
      data: { name: 'Original' },
    } as any);
    const sharedRefs = {
      brandIds: new Map<string, string>(),
      categoryIds: new Map<string, string>(),
      attributeGroupIds: new Map<string, string>(),
      attributeIds: new Map<string, string>(),
      attributeOptions: new Map<string, Map<string, string>>(),
      productTypeIds: new Map<string, string>(),
      productIds: new Map<string, string>(),
      variantIds: new Map<string, string>(),
      attributeTypes: new Map<string, string>(),
    };
    const cached = { plan: sharedPlan, refs: sharedRefs, errors: [], previewPublishability: undefined };

    let claimCount = 0;
    const db = {
      withActorContext: async (_actor: unknown, operation: () => Promise<unknown>) => operation(),
      db: {
        update: () => ({
          set: (values: Record<string, unknown>) => ({
            where: () => ({
              returning: async () => {
                if (values['status'] !== 'IMPORTING') return [];
                claimCount++;
                return claimCount === 1 ? [{ id: 'import-1' }] : [];
              },
            }),
          }),
        }),
      },
    };

    let signalStarted!: () => void;
    let finishExecution!: (value: unknown) => void;
    const executionStarted = new Promise<void>(resolve => { signalStarted = resolve; });
    const executionGate = new Promise<unknown>(resolve => { finishExecution = resolve; });
    let executedPlan: any;
    const executor = {
      execute: vi.fn(async (plan: unknown) => {
        executedPlan = plan;
        signalStarted();
        return executionGate;
      }),
    };
    const service = new CatalogImportService(
      db as any,
      {} as any,
      { record: vi.fn().mockResolvedValue(undefined) } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      executor as any,
      {} as any,
      {} as any,
    );
    (service as any).loadPlanSnapshot = vi.fn().mockResolvedValue(cached);

    const first = service.execute('import-1', caller, {
      brands: { brand: { name: 'First request' } },
    });
    await executionStarted;

    const second = service.execute('import-1', caller, {
      brands: { brand: { name: 'Losing request' } },
    });
    await expect(second).rejects.toThrow('Import is not READY or is already being executed');

    // The losing request must not be able to mutate the plan already handed to
    // the winning executor, nor the immutable base object retained in the cache.
    expect(executedPlan.brands[0].data.name).toBe('First request');
    expect(sharedPlan.brands[0].data.name).toBe('Original');

    finishExecution({
      created: 1,
      updated: 0,
      unchanged: 0,
      rejected: 0,
      skipped: 0,
      errors: [],
      structuredErrors: [],
      entityOutcomes: new Map(),
    });
    await first;
  });

});
