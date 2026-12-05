import { describe, expect, it } from 'vitest';
import {
  fingerprintCreateProductRequest,
  type CreateProductInput,
} from '../../../modules/catalog/catalog.service';

const base: CreateProductInput = {
  storeId: '123e4567-e89b-42d3-a456-426614174000',
  title: 'Test product',
  titleAr: 'منتج',
  condition: 'NEW',
  images: ['https://cdn.example.test/a.jpg'],
};

describe('product-create idempotency fingerprint', () => {
  it('is stable for semantically identical payloads regardless of object property insertion order', () => {
    const reordered = {
      images: base.images,
      condition: base.condition,
      titleAr: base.titleAr,
      title: base.title,
      storeId: base.storeId,
    } satisfies CreateProductInput;
    expect(fingerprintCreateProductRequest(base)).toBe(fingerprintCreateProductRequest(reordered));
  });

  it('changes when a persisted product-create field changes', () => {
    expect(fingerprintCreateProductRequest(base)).not.toBe(
      fingerprintCreateProductRequest({ ...base, title: 'Different product' }),
    );
  });

  it('normalizes omitted optional fields to the effective product defaults', () => {
    expect(fingerprintCreateProductRequest(base)).toBe(
      fingerprintCreateProductRequest({
        ...base,
        titleAr: 'منتج',
        condition: undefined,
        images: undefined,
        description: undefined,
        descriptionAr: undefined,
        categoryId: undefined,
        brandId: undefined,
        productTypeId: undefined,
        gtin: undefined,
        ean: undefined,
        mpn: undefined,
      }),
    );
  });
});
