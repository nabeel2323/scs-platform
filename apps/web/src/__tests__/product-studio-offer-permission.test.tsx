import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import StepOffer from '../app/merchant/product-studio/steps/StepOffer';
import type { StudioState } from '../hooks/useProductStudio';

describe('Product Studio offer permission gate', () => {
  it('allows product-only users to save a product without exposing offer write fields', () => {
    const state = {
      storeId: '', categoryId: '', brandId: '', productTypeId: '', productTypeSchema: null,
      title: 'Sample product', titleAr: '', slug: '', description: '', descriptionAr: '',
      gtin: '', ean: '', mpn: '', condition: 'NEW', useExistingProductId: null,
      selectedExistingVariantId: null, attributeValues: {}, variantDimensions: {},
      enabledCombinations: new Set<string>(), currency: 'SAR', basePriceMinor: 0, moq: 1,
      leadTimeDays: 3, warehouseId: '', mediaItems: [], productId: null,
      productUpdatedAt: null, status: 'DRAFT', rejectionReason: null,
    } as StudioState;
    render(<StepOffer state={state} setState={vi.fn() as any} canWriteOffers={false} />);
    expect(screen.getByRole('status').textContent ?? '').toContain('catalog:offers:write');
    expect(screen.queryByLabelText(/Base Price/)).toBeNull();
  });
});
