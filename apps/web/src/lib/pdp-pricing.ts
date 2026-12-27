import type { BuyerProductOffer, ProductVariant } from './buyer-api';

export type PdpPriceSource = 'offer' | 'price-list' | 'none';

export interface ResolvedPdpPrice {
  unitPriceMinor: number | undefined;
  currency: string;
  source: PdpPriceSource;
  offer: BuyerProductOffer | null;
}

function priceListTierFor(variant: ProductVariant, quantity: number): number | undefined {
  const pricing = variant.pricing;
  if (!pricing) return undefined;

  let bestPrice: number | undefined;
  let bestMinQty = -1;
  for (const tier of pricing.tiers ?? []) {
    if (tier.minQty > quantity) continue;
    if (tier.maxQty !== null && tier.maxQty !== undefined && quantity >= tier.maxQty) continue;
    if (tier.minQty > bestMinQty) {
      bestMinQty = tier.minQty;
      bestPrice = tier.unitPriceMinor;
    }
  }
  return bestPrice ?? pricing.unitPriceMinor;
}

/**
 * Prefer an active offer. Its linked price-list tier may fill a missing base
 * amount only when the PDP has resolved that exact price list. With no offer,
 * the product's normal price-list tier remains the fallback.
 */
export function resolvePdpVariantPrice(
  variant: ProductVariant,
  offers: BuyerProductOffer[],
  currentStoreId: string | null,
  quantity: number,
): ResolvedPdpPrice {
  const eligible = offers.filter(
    (offer) =>
      offer.status === 'ACTIVE' &&
      offer.isAvailable &&
      (!currentStoreId || offer.storeId === currentStoreId) &&
      (offer.variantId === variant.id || offer.variantId === null),
  );
  const compareOfferPrice = (a: BuyerProductOffer, b: BuyerProductOffer) => {
    if (a.basePriceMinor == null) return b.basePriceMinor == null ? 0 : 1;
    if (b.basePriceMinor == null) return -1;
    return a.basePriceMinor - b.basePriceMinor;
  };
  const exactOffers = eligible.filter((offer) => offer.variantId === variant.id);
  const productOffers = eligible.filter((offer) => offer.variantId === null);
  const candidates = exactOffers.length > 0 ? exactOffers : productOffers;
  // Never compare minor-unit amounts across currencies. Prefer the resolved
  // price-list currency, otherwise use the first available offer currency.
  const preferredCurrency = variant.pricing?.currency ?? candidates[0]?.currency;
  const comparableOffers = preferredCurrency
    ? candidates.filter((offer) => offer.currency === preferredCurrency)
    : candidates;
  const offer = (comparableOffers.length > 0 ? comparableOffers : candidates)
    .sort(compareOfferPrice)[0] ?? null;
  const tierPrice = priceListTierFor(variant, quantity);
  const tierMatchesOffer = !offer || (
    offer.priceListId != null && offer.priceListId === variant.pricing?.priceListId
  );
  const unitPriceMinor = offer?.basePriceMinor ?? (tierMatchesOffer ? tierPrice : undefined);

  const source: PdpPriceSource = offer?.basePriceMinor != null ? 'offer' : unitPriceMinor != null ? 'price-list' : 'none';
  const currency = source === 'price-list'
    ? variant.pricing?.currency ?? offer?.currency ?? 'SAR'
    : offer?.currency ?? variant.pricing?.currency ?? 'SAR';

  return { unitPriceMinor, currency, source, offer };
}
