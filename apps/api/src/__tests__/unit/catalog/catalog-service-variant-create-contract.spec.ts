import { describe, expect, it, vi } from 'vitest';
import { CatalogService } from '../../../modules/catalog/catalog.service';

describe('CatalogService.createVariant typed attribute contract', () => {
  it('persists Product Studio attributeValues using their real definition IDs', async () => {
    const selectLimit = vi.fn().mockResolvedValue([]);
    const lock = vi.fn(() => ({ limit: selectLimit }));
    const where = vi.fn(() => ({ for: lock }));
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));
    const insertValues = vi.fn().mockResolvedValue(undefined);
    const insert = vi.fn(() => ({ values: insertValues }));
    const db = {
      db: {
        transaction: vi.fn(async (operation: (tx: unknown) => Promise<unknown>) =>
          operation({ select, insert }),
        ),
      },
    };
    const setVariantAttributeValues = vi.fn().mockResolvedValue(undefined);
    const service = new CatalogService(
      db as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { setVariantAttributeValues } as any,
      {} as any,
      {} as any,
      {} as any,
    );
    vi.spyOn(service, 'getProduct').mockResolvedValue({ id: 'product-1', storeId: null } as any);
    vi.spyOn(service, 'getVariant').mockResolvedValue({ id: 'variant-1' } as any);

    await service.createVariant('product-1', {
      sku: 'LAPTOP-NAVY-L',
      attributeValues: [
        { attributeDefinitionId: 'attribute-color', value: 'navy' },
        { attributeDefinitionId: 'attribute-size', value: 'large' },
      ],
    });

    expect(setVariantAttributeValues).toHaveBeenCalledWith('product-1', expect.any(String), [
      { attributeDefinitionId: 'attribute-color', value: 'navy' },
      { attributeDefinitionId: 'attribute-size', value: 'large' },
    ]);
    expect(insertValues).toHaveBeenCalledOnce();
  });

  it('rejects array-shaped legacy attributes rather than treating array indexes as definition IDs', async () => {
    const service = new CatalogService(
      { db: {} } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { setVariantAttributeValues: vi.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
    );
    vi.spyOn(service, 'getProduct').mockResolvedValue({ id: 'product-1', storeId: null } as any);

    await expect(
      service.createVariant('product-1', {
        sku: 'LAPTOP-NAVY-L',
        attributes: [{ attrId: 'attribute-color', value: 'navy' }] as any,
      }),
    ).rejects.toThrow('Variant attributes must be an object. Use attributeValues for typed values.');
  });
});
