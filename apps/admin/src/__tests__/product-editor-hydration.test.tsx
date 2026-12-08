import { describe, expect, it, vi } from 'vitest';
import { loadAdminProductEditData } from '../lib/product-editor-hydration';

function createLoaders() {
  return {
    loadProduct: vi.fn().mockResolvedValue({ id: 'product-1', productTypeId: 'type-1' }),
    loadCategories: vi.fn().mockResolvedValue([]),
    loadBrands: vi.fn().mockResolvedValue([]),
    loadProductTypes: vi.fn().mockResolvedValue([]),
    loadVariants: vi.fn().mockResolvedValue([{ id: 'variant-1' }]),
    loadMedia: vi.fn().mockResolvedValue([{ id: 'media-1' }]),
    loadAttributeValues: vi.fn().mockResolvedValue([{ attributeDefinitionId: 'attr-1' }]),
    loadProductTypeSchema: vi.fn().mockResolvedValue({ id: 'type-1' }),
  };
}

describe('Admin product edit hydration', () => {
  it('fails the complete edit load when variants cannot be loaded', async () => {
    const loaders = createLoaders();
    loaders.loadVariants.mockRejectedValueOnce(new Error('variants unavailable'));

    await expect(loadAdminProductEditData(loaders)).rejects.toThrow('variants unavailable');
  });

  it('fails the complete edit load when media cannot be loaded', async () => {
    const loaders = createLoaders();
    loaders.loadMedia.mockRejectedValueOnce(new Error('media unavailable'));

    await expect(loadAdminProductEditData(loaders)).rejects.toThrow('media unavailable');
  });

  it('fails the complete edit load when typed attributes cannot be loaded', async () => {
    const loaders = createLoaders();
    loaders.loadAttributeValues.mockRejectedValueOnce(new Error('attributes unavailable'));

    await expect(loadAdminProductEditData(loaders)).rejects.toThrow('attributes unavailable');
  });

  it('accepts a legacy product type whose schema endpoint returns 404', async () => {
    const loaders = createLoaders();
    loaders.loadProductTypeSchema.mockRejectedValueOnce(
      Object.assign(new Error('Product type schema not found'), { status: 404 }),
    );

    const result = await loadAdminProductEditData(loaders);

    expect(result.productTypeSchema).toBeNull();
    expect(result.variants).toHaveLength(1);
    expect(result.media).toHaveLength(1);
    expect(result.attributeValues).toHaveLength(1);
  });

  it('does not swallow authorization or server errors from product-type schema loading', async () => {
    const loaders = createLoaders();
    loaders.loadProductTypeSchema.mockRejectedValueOnce(
      Object.assign(new Error('Forbidden'), { status: 403 }),
    );

    await expect(loadAdminProductEditData(loaders)).rejects.toThrow('Forbidden');
  });

  it('loads the full snapshot before returning it to the editor', async () => {
    const loaders = createLoaders();

    const result = await loadAdminProductEditData(loaders);

    expect(result.product).toMatchObject({ id: 'product-1' });
    expect(result.variants).toEqual([{ id: 'variant-1' }]);
    expect(result.media).toEqual([{ id: 'media-1' }]);
    expect(result.attributeValues).toEqual([{ attributeDefinitionId: 'attr-1' }]);
    expect(result.productTypeSchema).toEqual({ id: 'type-1' });
  });
});
