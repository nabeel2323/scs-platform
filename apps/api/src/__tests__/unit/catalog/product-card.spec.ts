import { describe, it, expect } from 'vitest';
import { inspect } from 'node:util';
import { enrichProductCards } from '../../../modules/catalog/product-card';

/**
 * Listing-card enrichment (A5-2) — search hits must carry the seller and a
 * price, and must keep coming from the cart's own resolver.
 */

interface Row {
  [key: string]: unknown;
}

/**
 * Fake covering the three reads `enrichProductCards` makes: sellers, active
 * variants, then one candidate-tier query per (store, MOQ) batch. Predicates are
 * ignored — the batch boundaries and the rendered SQL are asserted instead.
 */
function fakeDb(options: {
  stores?: Row[];
  variants?: Row[];
  priceBatches?: Row[][];
  offers?: Row[];
}) {
  const counts = { stores: 0, variants: 0, resolveVariants: 0, prices: 0 };
  const whereSql: string[] = [];
  const offerWhereSql: string[] = [];
  let variantReadResolved = false;

  const db = {
    query: {
      stores: {
        findMany: async () => {
          counts.stores += 1;
          return options.stores ?? [];
        },
      },
      productVariants: {
        findMany: async () => {
          // First caller (enrichProductCards) counts as the card-level read;
          // subsequent calls come from resolveOfferPrices.
          if (!variantReadResolved) {
            variantReadResolved = true;
            counts.variants += 1;
          } else {
            counts.resolveVariants += 1;
          }
          return options.variants ?? [];
        },
      },
      merchantOffers: {
        findMany: async (config?: { where?: unknown }) => {
          if (config?.where) offerWhereSql.push(inspect(config.where, { depth: 12, breakLength: Infinity, compact: true }));
          return options.offers ?? [];
        },
      },
    },
    select: () => {
      const builder: Record<string, unknown> = {
        from: () => builder,
        innerJoin: () => builder,
        where: (clause: unknown) => {
          whereSql.push(inspect(clause, { depth: 12, breakLength: Infinity, compact: true }));
          return builder;
        },
        orderBy: () => builder,
        then: (resolve: (rows: Row[]) => unknown) =>
          Promise.resolve(options.priceBatches?.[counts.prices++] ?? []).then(resolve),
      };
      return builder;
    },
  };

  return { db: db as unknown as Parameters<typeof enrichProductCards>[0], counts, whereSql, offerWhereSql };
}

const AL_NOOR = {
  id: 'store-1',
  displayName: 'Al Noor Trading',
  slug: 'al-noor',
  verificationStatus: 'VERIFIED',
  currency: 'SAR',
  status: 'ACTIVE',
};

const LIST = [
  { id: 'p-rice', storeId: 'store-1', moq: 10, title: 'Rice' },
  { id: 'p-oil', storeId: 'store-1', moq: 25, title: 'Oil' },
];

function tier(variantId: string, unitPriceMinor: number, currency = 'SAR'): Row {
  return {
    variantId,
    minQty: 1,
    unitPriceMinor,
    priceListId: 'pl-wholesale',
    priceListName: 'Wholesale',
    currency,
  };
}

describe('enrichProductCards', () => {
  it('attaches the seller and the cheapest variant price per product', async () => {
    const h = fakeDb({
      stores: [AL_NOOR],
      variants: [
        { id: 'v-rice-25kg', productId: 'p-rice' },
        { id: 'v-rice-50kg', productId: 'p-rice' },
        { id: 'v-oil', productId: 'p-oil' },
      ],
      // MOQ is offer-owned; all products in the same store share one batch at qty=1
      priceBatches: [[tier('v-rice-25kg', 900), tier('v-rice-50kg', 850), tier('v-oil', 1200)]],
    });

    const items = await enrichProductCards(h.db, LIST);

    expect(items.map((i) => i.priceFromMinor)).toEqual([850, 1200]);
    expect(items[0]).toMatchObject({
      store: {
        id: 'store-1',
        name: 'Al Noor Trading',
        slug: 'al-noor',
        verificationStatus: 'VERIFIED',
        currency: 'SAR',
      },
      priceCurrency: 'SAR',
    });
    // Seller and variants are batch reads, not per-row ones.
    expect(h.counts.stores).toBe(1);
    expect(h.counts.variants).toBe(1); // enrichProductCards reads variants once
    expect(h.offerWhereSql[0]).toContain('organizations');
    expect(h.offerWhereSql[0]).toContain('is_active');
    expect(h.offerWhereSql[0]).toContain('verification_status');
  });

  it('batches all products per store at qty=1 (MOQ is offer-owned)', async () => {
    const h = fakeDb({
      stores: [AL_NOOR],
      variants: [
        { id: 'v-rice', productId: 'p-rice' },
        { id: 'v-oil', productId: 'p-oil' },
      ],
      // Both products share a single batch because MOQ is no longer product-level
      priceBatches: [[tier('v-rice', 900), tier('v-oil', 1200)]],
    });

    await enrichProductCards(h.db, LIST);

    // All products in the same store are resolved in one batch at qty=1
    expect(h.counts.prices).toBe(1);
  });

  it('keeps a product whose seller row is missing instead of dropping it', async () => {
    const h = fakeDb({
      stores: [],
      variants: [{ id: 'v-rice', productId: 'p-rice' }],
      priceBatches: [[tier('v-rice', 900, 'USD')]],
    });

    const items = await enrichProductCards(h.db, [LIST[0]!]);

    expect(items).toHaveLength(1);
    expect(items[0]!.store).toBeNull();
    // The price does not depend on the seller row being present.
    expect(items[0]!.priceFromMinor).toBe(900);
    expect(items[0]!.priceCurrency).toBe('USD');
  });

  it('reports no price rather than a false one when nothing is priced', async () => {
    const h = fakeDb({
      stores: [AL_NOOR],
      variants: [], // every variant delisted → no orderable unit to price
    });

    const items = await enrichProductCards(h.db, [LIST[0]!]);

    expect(items[0]!.priceFromMinor).toBeNull();
    expect(items[0]!.store?.name).toBe('Al Noor Trading');
    expect(h.counts.prices).toBe(0);
  });

  it('issues no queries at all for an empty page', async () => {
    const h = fakeDb({});

    expect(await enrichProductCards(h.db, [])).toEqual([]);
    expect(h.counts).toEqual({ stores: 0, variants: 0, resolveVariants: 0, prices: 0 });
  });

  it('returns the exact selected offer and seller matching the displayed card price', async () => {
    const EASTERN = {
      id: 'store-2',
      displayName: 'Eastern Foods',
      slug: 'eastern-foods',
      verificationStatus: 'VERIFIED',
      currency: 'SAR',
      status: 'ACTIVE',
    };
    const h = fakeDb({
      stores: [AL_NOOR, EASTERN],
      variants: [{ id: 'v-rice-25kg', productId: 'p-rice' }],
      priceBatches: [
        [
          {
            priceListId: 'pl-eastern',
            priceListStoreId: 'store-2',
            priceListName: 'Eastern Wholesale',
            currency: 'SAR',
            variantId: 'v-rice-25kg',
            minQty: 5,
            maxQty: null,
            unitPriceMinor: 950,
          },
        ],
        [tier('v-rice-25kg', 1000)],
      ],
      offers: [
        {
          id: 'offer-eastern-rice',
          productId: 'p-rice',
          storeId: 'store-2',
          variantId: 'v-rice-25kg',
          basePriceMinor: 900,
          currency: 'SAR',
          moq: 5,
          priceListId: 'pl-eastern',
        },
      ],
    });

    const [item] = await enrichProductCards(h.db, [LIST[0]!]);

    expect(item).toMatchObject({
      priceFromMinor: 1000,
      priceCurrency: 'SAR',
      activeOfferCount: 1,
      lowestOfferPriceMinor: 950,
      lowestOfferCurrency: 'SAR',
      lowestOfferId: 'offer-eastern-rice',
      lowestOfferStoreId: 'store-2',
      lowestOfferVariantId: 'v-rice-25kg',
      lowestOfferMoq: 5,
      lowestOfferStore: {
        id: 'store-2',
        name: 'Eastern Foods',
        displayName: 'Eastern Foods',
        currency: 'SAR',
      },
    });
  });

  it('does not select or compare an offer priced in a different currency', async () => {
    const h = fakeDb({
      stores: [
        AL_NOOR,
        {
          id: 'store-usd',
          displayName: 'USD Seller',
          slug: 'usd-seller',
          verificationStatus: 'VERIFIED',
          currency: 'USD',
          status: 'ACTIVE',
        },
      ],
      variants: [{ id: 'v-rice-25kg', productId: 'p-rice' }],
      priceBatches: [[tier('v-rice-25kg', 1000, 'SAR')]],
      offers: [
        {
          id: 'offer-usd-rice',
          productId: 'p-rice',
          storeId: 'store-usd',
          variantId: 'v-rice-25kg',
          basePriceMinor: 500,
          currency: 'USD',
          moq: 1,
        },
      ],
    });

    const [item] = await enrichProductCards(h.db, [LIST[0]!]);

    expect(item?.activeOfferCount).toBe(1);
    expect(item?.lowestOfferPriceMinor).toBeNull();
    expect(item?.lowestOfferCurrency).toBeNull();
    expect(item?.lowestOfferId).toBeNull();
    expect(item?.lowestOfferStoreId).toBeNull();
  });

  it('selects the sole available currency offer for a canonical product without an owner price', async () => {
    const h = fakeDb({
      stores: [
        {
          id: 'store-2',
          displayName: 'Eastern Foods',
          slug: 'eastern-foods',
          verificationStatus: 'VERIFIED',
          currency: 'USD',
          status: 'ACTIVE',
        },
      ],
      variants: [{ id: 'v-canonical', productId: 'p-canonical' }],
      offers: [
        {
          id: 'offer-canonical',
          productId: 'p-canonical',
          storeId: 'store-2',
          variantId: null,
          basePriceMinor: 1250,
          currency: 'USD',
          moq: 10,
        },
      ],
    });

    const [item] = await enrichProductCards(h.db, [
      {
        id: 'p-canonical',
        storeId: null,
        moq: 1,
      },
    ]);

    expect(item).toMatchObject({
      priceFromMinor: null,
      lowestOfferPriceMinor: 1250,
      lowestOfferCurrency: 'USD',
      lowestOfferId: 'offer-canonical',
      lowestOfferStoreId: 'store-2',
      lowestOfferVariantId: 'v-canonical',
      lowestOfferMoq: 10,
      lowestOfferStore: { name: 'Eastern Foods' },
    });
  });
});
