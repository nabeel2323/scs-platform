type ProductRecord = Record<string, unknown>;

interface AdminProductEditLoaders<
  TProduct extends ProductRecord,
  TCategory,
  TBrand,
  TProductType,
  TVariant,
  TMedia,
  TAttribute,
  TSchema,
> {
  loadProduct: () => Promise<TProduct>;
  loadCategories: () => Promise<TCategory[]>;
  loadBrands: () => Promise<TBrand[]>;
  loadProductTypes: () => Promise<TProductType[]>;
  loadVariants: () => Promise<TVariant[]>;
  loadMedia: () => Promise<TMedia[]>;
  loadAttributeValues: () => Promise<TAttribute[]>;
  loadProductTypeSchema: (productTypeId: string) => Promise<TSchema>;
}

function isNotFound(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === 'object' &&
    'status' in error &&
    (error as { status?: unknown }).status === 404,
  );
}

/**
 * Loads the complete Admin product-edit snapshot before exposing the form.
 * A missing legacy product-type schema (404) is supported; all other failed
 * dependencies reject the load so the editor cannot save partial state.
 */
export async function loadAdminProductEditData<
  TProduct extends ProductRecord,
  TCategory,
  TBrand,
  TProductType,
  TVariant,
  TMedia,
  TAttribute,
  TSchema,
>(loaders: AdminProductEditLoaders<
  TProduct,
  TCategory,
  TBrand,
  TProductType,
  TVariant,
  TMedia,
  TAttribute,
  TSchema
>) {
  const [product, categories, brands, productTypes, variants, media, attributeValues] =
    await Promise.all([
      loaders.loadProduct(),
      loaders.loadCategories(),
      loaders.loadBrands(),
      loaders.loadProductTypes(),
      loaders.loadVariants(),
      loaders.loadMedia(),
      loaders.loadAttributeValues(),
    ]);

  const rawProductTypeId = product['productTypeId'] ?? product['product_type_id'];
  const productTypeId = typeof rawProductTypeId === 'string' ? rawProductTypeId : null;
  let productTypeSchema: TSchema | null = null;

  if (productTypeId) {
    try {
      productTypeSchema = await loaders.loadProductTypeSchema(productTypeId);
    } catch (error) {
      if (!isNotFound(error)) throw error;
    }
  }

  return {
    product,
    categories,
    brands,
    productTypes,
    variants,
    media,
    attributeValues,
    productTypeSchema,
  };
}
