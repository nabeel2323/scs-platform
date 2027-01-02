import { describe, expect, it, vi } from 'vitest';
import { CatalogService } from '../../../modules/catalog/catalog.service';

describe('CatalogService.getVariantMatrix DECIMAL dimensions', () => {
  it('derives selectable DECIMAL options and combination values from typed variant attributes', async () => {
    const db = {
      db: {
        query: {
          productTypeAttributes: {
            findMany: vi.fn().mockResolvedValue([
              { attributeDefinitionId: 'attribute-weight', displayOrder: 0 },
              { attributeDefinitionId: 'attribute-color', displayOrder: 1 },
            ]),
          },
          attributeDefinitions: {
            findMany: vi.fn().mockResolvedValue([
              {
                id: 'attribute-weight',
                code: 'weight_kg',
                name: 'Weight',
                nameAr: 'الوزن',
                unit: 'kg',
                type: 'DECIMAL',
                scope: 'VARIANT',
              },
              {
                id: 'attribute-color',
                code: 'color',
                name: 'Color',
                nameAr: 'اللون',
                unit: null,
                type: 'SELECT',
                scope: 'VARIANT',
              },
            ]),
          },
          attributeOptions: {
            findMany: vi.fn().mockResolvedValue([
              { id: 'color-blue', attributeId: 'attribute-color', value: 'blue', sortOrder: 0 },
              { id: 'color-red', attributeId: 'attribute-color', value: 'red', sortOrder: 1 },
            ]),
          },
          variantAttributeValues: {
            findMany: vi.fn().mockResolvedValue([
              { variantId: 'variant-a', attributeDefinitionId: 'attribute-weight', valueNumber: '1.25', valueText: null, optionValue: null },
              { variantId: 'variant-a', attributeDefinitionId: 'attribute-color', valueNumber: null, valueText: null, optionValue: 'blue' },
              { variantId: 'variant-b', attributeDefinitionId: 'attribute-weight', valueNumber: '1.50', valueText: null, optionValue: null },
              { variantId: 'variant-b', attributeDefinitionId: 'attribute-color', valueNumber: null, valueText: null, optionValue: 'red' },
            ]),
          },
        },
      },
    };
    const service = new CatalogService(
      db as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    vi.spyOn(service, 'getProduct').mockResolvedValue({ id: 'product-1', productTypeId: 'type-1' } as any);
    vi.spyOn(service, 'listVariantsByProduct').mockResolvedValue([
      { id: 'variant-a', sku: 'SKU-A', title: 'Light', isActive: true },
      { id: 'variant-b', sku: 'SKU-B', title: 'Heavy', isActive: true },
      { id: 'variant-inactive', sku: 'SKU-X', title: 'Archived', isActive: false },
    ] as any);

    const matrix = await service.getVariantMatrix('product-1');

    expect(matrix.dimensions).toEqual([
      expect.objectContaining({
        attributeDefinitionId: 'attribute-weight',
        code: 'weight_kg',
        name: 'Weight',
        unit: 'kg',
        options: ['1.25', '1.50'],
      }),
      expect.objectContaining({
        attributeDefinitionId: 'attribute-color',
        code: 'color',
        options: ['blue', 'red'],
      }),
    ]);
    expect(matrix.combinations).toEqual([
      expect.objectContaining({
        variantId: 'variant-a',
        values: { 'attribute-weight': '1.25', 'attribute-color': 'blue' },
      }),
      expect.objectContaining({
        variantId: 'variant-b',
        values: { 'attribute-weight': '1.50', 'attribute-color': 'red' },
      }),
    ]);
  });

  it('does not offer DECIMAL values that belong only to inactive variants', async () => {
    const db = {
      db: {
        query: {
          productTypeAttributes: { findMany: vi.fn().mockResolvedValue([{ attributeDefinitionId: 'attribute-size', displayOrder: 0 }]) },
          attributeDefinitions: {
            findMany: vi.fn().mockResolvedValue([{
              id: 'attribute-size', code: 'size_mm', name: 'Size', nameAr: null,
              unit: 'mm', type: 'DECIMAL', scope: 'VARIANT',
            }]),
          },
          attributeOptions: { findMany: vi.fn().mockResolvedValue([]) },
          variantAttributeValues: { findMany: vi.fn() },
        },
      },
    };
    const service = new CatalogService(
      db as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    vi.spyOn(service, 'getProduct').mockResolvedValue({ id: 'product-1', productTypeId: 'type-1' } as any);
    vi.spyOn(service, 'listVariantsByProduct').mockResolvedValue([
      { id: 'variant-inactive', sku: 'SKU-X', title: 'Archived', isActive: false },
    ] as any);

    const matrix = await service.getVariantMatrix('product-1');

    expect(matrix.dimensions[0]?.options).toEqual([]);
    expect(matrix.combinations).toEqual([]);
    expect(db.db.query.variantAttributeValues.findMany).not.toHaveBeenCalled();
  });
});
