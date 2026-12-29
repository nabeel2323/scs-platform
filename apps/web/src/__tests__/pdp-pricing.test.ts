import { describe, expect, it } from 'vitest';
import type { BuyerProductOffer, ProductVariant } from '../lib/buyer-api';
import { resolvePdpVariantPrice } from '../lib/pdp-pricing';

const variant: ProductVariant = {
  id: 'v1', productId: 'p1', sku: 'SKU-1', barcode: null, title: 'Variant',
  titleAr: null, unit: 'piece', weightGrams: null, isActive: true,
  pricing: {
    priceListId: 'list-1', priceListName: 'Wholesale', currency: 'AED',
    unitPriceMinor: 9000, minQty: 1,
    tiers: [
      { minQty: 1, maxQty: 10, unitPriceMinor: 9000 },
      { minQty: 10, maxQty: null, unitPriceMinor: 8000 },
    ],
  },
};

function makeOffer(overrides: Partial<BuyerProductOffer> = {}): BuyerProductOffer {
  return {
    id: 'offer-1', storeId: 'store-1', productId: 'p1', variantId: 'v1',
    status: 'ACTIVE', currency: 'USD', basePriceMinor: 7000,
    compareAtPriceMinor: null, moq: 1, orderIncrement: null,
    leadTimeDays: null, isAvailable: true, priceListId: null,
    ...overrides,
  };
}

describe('PDP purchase price resolution', () => {
  it('prefers an active offer amount and currency', () => {
    expect(resolvePdpVariantPrice(variant, [makeOffer()], 'store-1', 1)).toMatchObject({
      unitPriceMinor: 7000, currency: 'USD', source: 'offer',
    });
  });

  it('uses the matching referenced price-list tier when the offer has no base amount', () => {
    expect(resolvePdpVariantPrice(
      variant, [makeOffer({ basePriceMinor: null, priceListId: 'list-1' })], 'store-1', 12,
    )).toMatchObject({ unitPriceMinor: 8000, currency: 'AED', source: 'price-list' });
  });

  it('does not borrow a tier from a different referenced price list', () => {
    expect(resolvePdpVariantPrice(
      variant, [makeOffer({ basePriceMinor: null, priceListId: 'other' })], 'store-1', 1,
    )).toMatchObject({ unitPriceMinor: undefined, source: 'none' });
  });

  it('does not borrow a price-list tier when a base-less offer has no list reference', () => {
    expect(resolvePdpVariantPrice(
      variant, [makeOffer({ basePriceMinor: null })], 'store-1', 1,
    )).toMatchObject({ unitPriceMinor: undefined, source: 'none' });
  });

  it('uses the product price-list tier when no active offer exists', () => {
    expect(resolvePdpVariantPrice(variant, [], 'store-1', 12)).toMatchObject({
      unitPriceMinor: 8000, currency: 'AED', source: 'price-list', offer: null,
    });
  });

  it('does not use another seller offer for an owned product', () => {
    expect(resolvePdpVariantPrice(variant, [makeOffer({ storeId: 'store-2' })], 'store-1', 1)).toMatchObject({
      unitPriceMinor: 9000, currency: 'AED', source: 'price-list', offer: null,
    });
  });

  it('does not compare canonical-product offer amounts across currencies', () => {
    const canonicalVariant = { ...variant, pricing: null };
    const offers = [
      makeOffer({ basePriceMinor: 6500, currency: 'USD' }),
      makeOffer({ id: 'offer-2', storeId: 'store-2', basePriceMinor: 6000, currency: 'AED' }),
      makeOffer({ id: 'offer-3', storeId: 'store-3', basePriceMinor: 6200, currency: 'USD' }),
    ];
    expect(resolvePdpVariantPrice(canonicalVariant, offers, null, 1)).toMatchObject({
      unitPriceMinor: 6200, currency: 'USD', source: 'offer', offer: { id: 'offer-3' },
    });
  });

  it('prefers the variant price-list currency when seller offers use multiple currencies', () => {
    const offers = [
      makeOffer({ basePriceMinor: 6500, currency: 'USD' }),
      makeOffer({ id: 'offer-2', storeId: 'store-2', basePriceMinor: 6000, currency: 'AED' }),
    ];
    expect(resolvePdpVariantPrice(variant, offers, null, 1)).toMatchObject({
      unitPriceMinor: 6000, currency: 'AED', source: 'offer', offer: { id: 'offer-2' },
    });
  });
});
