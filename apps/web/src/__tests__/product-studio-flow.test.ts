import { describe, expect, it, vi } from 'vitest';
import { toVariantAttributeValues } from '../lib/sku-utils';
import {
  buildOfferTargetKey,
  applyProductGovernanceResult,
  continueProductStudioStep,
  matchesExistingProductStudioOffer,
  isValidOfferPriceMinor,
  parseMajorUnitPriceToMinor,
  persistProductStudioMedia,
  resolveProductPersistenceTarget,
  resolveProductStudioAttributeLabel,
} from '../lib/product-studio-flow';

describe('applyProductGovernanceResult', () => {
  it('updates the visible status and optimistic-lock timestamp from the mutation response', () => {
    const current = {
      status: 'DRAFT',
      productUpdatedAt: '2026-12-28T10:00:00.000Z',
      title: 'Monitor',
    };

    expect(
      applyProductGovernanceResult(current, {
        status: 'SUBMITTED',
        updatedAt: '2026-12-28T10:05:00.000Z',
      }),
    ).toEqual({
      status: 'SUBMITTED',
      productUpdatedAt: '2026-12-28T10:05:00.000Z',
      title: 'Monitor',
    });
  });

  it('preserves the previous timestamp when a transition response omits it', () => {
    const current = {
      status: 'PUBLISHED',
      productUpdatedAt: '2026-12-28T10:00:00.000Z',
    };

    expect(applyProductGovernanceResult(current, { status: 'APPROVED' })).toEqual({
      status: 'APPROVED',
      productUpdatedAt: '2026-12-28T10:00:00.000Z',
    });
  });
});

describe('parseMajorUnitPriceToMinor', () => {
  it('converts a user-facing major-unit amount to the fixed two-decimal minor-unit contract', () => {
    expect(parseMajorUnitPriceToMinor('999')).toBe(99900);
    expect(parseMajorUnitPriceToMinor('999.00')).toBe(99900);
    expect(parseMajorUnitPriceToMinor('12.5')).toBe(1250);
    expect(parseMajorUnitPriceToMinor('0.01')).toBe(1);
  });

  it('rejects zero, malformed, over-precision and unsafe values', () => {
    expect(parseMajorUnitPriceToMinor('')).toBeNull();
    expect(parseMajorUnitPriceToMinor('0.00')).toBeNull();
    expect(parseMajorUnitPriceToMinor('1.005')).toBeNull();
    expect(parseMajorUnitPriceToMinor('-2')).toBeNull();
    expect(parseMajorUnitPriceToMinor('1e3')).toBeNull();
    expect(parseMajorUnitPriceToMinor('90071992547410')).toBeNull();
  });
});

describe('isValidOfferPriceMinor', () => {
  it('accepts only positive safe integer minor-unit prices', () => {
    expect(isValidOfferPriceMinor(1)).toBe(true);
    expect(isValidOfferPriceMinor(12500)).toBe(true);
    expect(isValidOfferPriceMinor(0)).toBe(false);
    expect(isValidOfferPriceMinor(-5)).toBe(false);
    expect(isValidOfferPriceMinor(1.5)).toBe(false);
    expect(isValidOfferPriceMinor(Number.POSITIVE_INFINITY)).toBe(false);
  });
});

describe('matchesExistingProductStudioOffer', () => {
  const desired = {
    storeId: 'store-a',
    productId: 'product-a',
    variantId: 'variant-a',
    currency: 'SAR',
    basePriceMinor: 250000,
    moq: 1,
    leadTimeDays: 5,
    warehouseId: 'warehouse-a',
  };

  it('recognizes an offer committed before a client retry', () => {
    expect(matchesExistingProductStudioOffer({ ...desired }, desired)).toBe(true);
  });

  it('does not mistake a different variant or commercial terms for the requested offer', () => {
    expect(matchesExistingProductStudioOffer({ ...desired, variantId: 'variant-b' }, desired)).toBe(
      false,
    );
    expect(matchesExistingProductStudioOffer({ ...desired, basePriceMinor: 260000 }, desired)).toBe(
      false,
    );
  });
});

describe('buildOfferTargetKey', () => {
  it('scopes the offer retry marker by store, product and variant', () => {
    expect(
      buildOfferTargetKey({ storeId: 'store-a', productId: 'product-a', variantId: 'variant-a' }),
    ).not.toBe(
      buildOfferTargetKey({ storeId: 'store-a', productId: 'product-a', variantId: 'variant-b' }),
    );
    expect(
      buildOfferTargetKey({ storeId: 'store-a', productId: 'product-a', variantId: null }),
    ).not.toBe(
      buildOfferTargetKey({ storeId: 'store-b', productId: 'product-a', variantId: null }),
    );
  });
});

describe('resolveProductPersistenceTarget', () => {
  it('prefers the selected canonical product over a stale wizard product ID', () => {
    expect(
      resolveProductPersistenceTarget({
        productId: 'stale-wizard-product',
        useExistingProductId: 'canonical-product-1',
      }),
    ).toEqual({
      productId: 'canonical-product-1',
      isExistingCanonical: true,
    });
  });

  it('updates a product created earlier in this wizard', () => {
    expect(
      resolveProductPersistenceTarget({
        productId: 'merchant-product-1',
        useExistingProductId: null,
      }),
    ).toEqual({
      productId: 'merchant-product-1',
      isExistingCanonical: false,
    });
  });

  it('creates a product only when neither an existing nor wizard product ID exists', () => {
    expect(
      resolveProductPersistenceTarget({
        productId: null,
        useExistingProductId: null,
      }),
    ).toEqual({
      productId: null,
      isExistingCanonical: false,
    });
  });
});

describe('persistProductStudioMedia', () => {
  it('adds only media URLs not already persisted for the product', async () => {
    const fetchExisting = vi.fn().mockResolvedValue([{ url: 'https://cdn.example.com/one.jpg' }]);
    const add = vi.fn().mockResolvedValue({ id: 'media-two' });

    await persistProductStudioMedia(
      'product-a',
      [
        { url: 'https://cdn.example.com/one.jpg', altText: 'Existing' },
        { url: 'https://cdn.example.com/two.jpg', altText: 'New image' },
      ],
      fetchExisting,
      add,
    );

    expect(add).toHaveBeenCalledOnce();
    expect(add).toHaveBeenCalledWith('product-a', {
      url: 'https://cdn.example.com/two.jpg',
      mediaType: 'IMAGE',
      altText: 'New image',
      sortOrder: 1,
    });
  });

  it('persists and deduplicates uploaded media by storage key instead of display URL', async () => {
    const fetchExisting = vi.fn().mockResolvedValue([{ url: 'products/product-a/image-one.webp' }]);
    const add = vi.fn().mockResolvedValue({ id: 'media-two' });

    await persistProductStudioMedia(
      'product-a',
      [
        {
          storageKey: 'products/product-a/image-one.webp',
          url: 'https://api.example.com/v1/media/products/product-a/image-one.webp',
          altText: 'Existing upload',
        },
        {
          storageKey: 'products/product-a/image-two.webp',
          url: 'https://api.example.com/v1/media/products/product-a/image-two.webp',
          altText: 'New upload',
        },
      ],
      fetchExisting,
      add,
    );

    expect(add).toHaveBeenCalledOnce();
    expect(add).toHaveBeenCalledWith('product-a', {
      url: 'products/product-a/image-two.webp',
      mediaType: 'IMAGE',
      altText: 'New upload',
      sortOrder: 1,
    });
  });

  it('does not create media records for an empty media selection', async () => {
    const fetchExisting = vi.fn();
    const add = vi.fn();

    await persistProductStudioMedia('product-a', [], fetchExisting, add);

    expect(fetchExisting).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });
});

describe('continueProductStudioStep', () => {
  it('does not advance when product persistence fails on the offer step', async () => {
    const saveProduct = vi.fn().mockResolvedValue(null);
    const goNext = vi.fn();
    const setError = vi.fn();

    await expect(
      continueProductStudioStep({
        step: 'offer',
        saving: false,
        productId: null,
        title: 'Laptop',
        storeId: 'store-a',
        saveProduct,
        setError,
        goNext,
      }),
    ).resolves.toBe(false);

    expect(saveProduct).toHaveBeenCalledWith({ includeOffer: false });
    expect(goNext).not.toHaveBeenCalled();
  });

  it('blocks an invalid offer price before persisting or advancing', async () => {
    const saveProduct = vi.fn();
    const goNext = vi.fn();
    const setError = vi.fn();
    await expect(
      continueProductStudioStep({
        step: 'offer',
        saving: false,
        productId: 'product-a',
        title: 'Laptop',
        storeId: 'store-a',
        requiresOffer: true,
        offerPriceMinor: -5,
        saveProduct,
        setError,
        goNext,
      }),
    ).resolves.toBe(false);
    expect(setError).toHaveBeenCalledWith(
      'Enter a valid offer price greater than zero before continuing.',
    );
    expect(saveProduct).not.toHaveBeenCalled();
    expect(goNext).not.toHaveBeenCalled();
  });

  it('blocks incomplete product identity before attempting persistence', async () => {
    const saveProduct = vi.fn();
    const goNext = vi.fn();
    const setError = vi.fn();

    await expect(
      continueProductStudioStep({
        step: 'offer',
        saving: false,
        productId: null,
        title: '  ',
        storeId: 'store-a',
        saveProduct,
        setError,
        goNext,
      }),
    ).resolves.toBe(false);

    expect(setError).toHaveBeenCalledWith(
      'Choose a store and enter a product title before continuing.',
    );
    expect(saveProduct).not.toHaveBeenCalled();
    expect(goNext).not.toHaveBeenCalled();
  });

  it('advances only after the product is persisted', async () => {
    const saveProduct = vi.fn().mockResolvedValue('product-a');
    const goNext = vi.fn();

    await expect(
      continueProductStudioStep({
        step: 'offer',
        saving: false,
        productId: null,
        title: 'Laptop',
        storeId: 'store-a',
        saveProduct,
        setError: vi.fn(),
        goNext,
      }),
    ).resolves.toBe(true);

    expect(goNext).toHaveBeenCalledOnce();
  });

  it('does not start another save or advance while a save is in progress', async () => {
    const saveProduct = vi.fn();
    const goNext = vi.fn();

    await expect(
      continueProductStudioStep({
        step: 'offer',
        saving: true,
        productId: null,
        title: 'Laptop',
        storeId: 'store-a',
        saveProduct,
        setError: vi.fn(),
        goNext,
      }),
    ).resolves.toBe(false);

    expect(saveProduct).not.toHaveBeenCalled();
    expect(goNext).not.toHaveBeenCalled();
  });

  it('does not advance when an existing product update fails', async () => {
    const saveProduct = vi.fn().mockResolvedValue(null);
    const setError = vi.fn();
    const goNext = vi.fn();

    await expect(
      continueProductStudioStep({
        step: 'offer',
        saving: false,
        isDirty: true,
        productId: 'product-a',
        title: 'Updated laptop',
        storeId: 'store-a',
        saveProduct,
        setError,
        goNext,
      }),
    ).resolves.toBe(false);

    expect(saveProduct).toHaveBeenCalledWith({ includeOffer: false });
    expect(goNext).not.toHaveBeenCalled();
  });

  it('does not create the product again after its ID has been persisted', async () => {
    const saveProduct = vi.fn();
    const goNext = vi.fn();

    await expect(
      continueProductStudioStep({
        step: 'offer',
        saving: false,
        productId: 'product-a',
        title: 'Laptop',
        storeId: 'store-a',
        saveProduct,
        setError: vi.fn(),
        goNext,
      }),
    ).resolves.toBe(true);

    expect(saveProduct).not.toHaveBeenCalled();
    expect(goNext).toHaveBeenCalledOnce();
  });
});


describe('toVariantAttributeValues', () => {
  it('maps Product Studio combo keys to the typed API create contract', () => {
    expect(toVariantAttributeValues(JSON.stringify([
      { attrId: 'attribute-color', value: 'navy' },
      { attrId: 'attribute-size', value: 'large' },
    ]))).toEqual([
      { attributeDefinitionId: 'attribute-color', value: 'navy' },
      { attributeDefinitionId: 'attribute-size', value: 'large' },
    ]);
  });

  it('rejects malformed combinations instead of sending invalid attribute IDs', () => {
    expect(() => toVariantAttributeValues(JSON.stringify([{ value: 'navy' }]))).toThrow(
      'Variant combination contains an invalid attribute value.',
    );
    expect(() => toVariantAttributeValues(JSON.stringify({ attrId: 'attribute-color', value: 'navy' }))).toThrow(
      'Variant combination must be an array of attribute values.',
    );
  });
});


describe('resolveProductStudioAttributeLabel', () => {
  const internalId = '7e4a0c8f-9d21-4a6e-8b3f-1234567890ab';

  it('prefers a readable attribute name and trims surrounding whitespace', () => {
    expect(
      resolveProductStudioAttributeLabel(
        { name: '  Screen size  ', code: 'screen-size' },
        'Unnamed attribute',
      ),
    ).toBe('Screen size');
  });

  it('uses a readable attribute code when the display name is unavailable', () => {
    expect(
      resolveProductStudioAttributeLabel(
        { name: ' ', code: 'memory-gb' },
        'Unnamed attribute',
      ),
    ).toBe('memory-gb');
  });

  it('never exposes UUID-shaped names or codes as a fallback', () => {
    expect(
      resolveProductStudioAttributeLabel(
        { name: internalId, code: internalId },
        'Unnamed attribute',
      ),
    ).toBe('Unnamed attribute');
    expect(resolveProductStudioAttributeLabel(null, 'Unnamed attribute')).toBe('Unnamed attribute');
  });
});
