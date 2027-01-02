const UUID_LIKE = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** Return a human-facing attribute label without ever falling back to an internal UUID. */
export function resolveProductStudioAttributeLabel(
  definition: { name?: string | null; code?: string | null } | null | undefined,
  fallback: string,
): string {
  for (const candidate of [definition?.name, definition?.code]) {
    const label = candidate?.trim();
    if (label && !UUID_LIKE.test(label)) return label;
  }
  return fallback;
}

export function applyProductGovernanceResult<
  T extends { status?: string; productUpdatedAt?: string | null },
>(
  state: T,
  result: { status: string; updatedAt?: string | null },
): T {
  return {
    ...state,
    status: result.status,
    productUpdatedAt: result.updatedAt ?? state.productUpdatedAt,
  };
}

export function parseMajorUnitPriceToMinor(value: string): number | null {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{0,2})?$/.test(normalized)) return null;

  const [whole = '0', fraction = ''] = normalized.split('.');
  const minorUnits = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(minorUnits) && minorUnits > 0 ? minorUnits : null;
}

export function isValidOfferPriceMinor(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

export interface ProductStudioOfferTarget {
  storeId: string;
  productId: string;
  variantId: string | null;
  currency: string;
  basePriceMinor: number;
  moq: number;
  leadTimeDays: number | null;
  warehouseId: string | null;
}

export type ProductStudioExistingOffer = Omit<ProductStudioOfferTarget, 'basePriceMinor'> & {
  basePriceMinor: number | null;
};

export function matchesExistingProductStudioOffer(
  existing: ProductStudioExistingOffer,
  desired: ProductStudioOfferTarget,
): boolean {
  return (
    existing.storeId === desired.storeId &&
    existing.productId === desired.productId &&
    (existing.variantId ?? null) === desired.variantId &&
    existing.currency === desired.currency &&
    existing.basePriceMinor === desired.basePriceMinor &&
    existing.moq === desired.moq &&
    (existing.leadTimeDays ?? null) === desired.leadTimeDays &&
    (existing.warehouseId ?? null) === desired.warehouseId
  );
}

export function buildOfferTargetKey(input: {
  storeId: string;
  productId: string;
  variantId: string | null;
}): string {
  return `${input.storeId}:${input.productId}:${input.variantId ?? 'product'}`;
}

export function resolveProductPersistenceTarget(input: {
  productId: string | null;
  useExistingProductId: string | null;
}): { productId: string | null; isExistingCanonical: boolean } {
  return {
    productId: input.useExistingProductId ?? input.productId,
    isExistingCanonical: Boolean(input.useExistingProductId),
  };
}

export async function persistProductStudioMedia(
  productId: string,
  mediaItems: Array<{ url: string; storageKey?: string; altText: string }>,
  fetchExisting: (productId: string) => Promise<Array<{ url: string }>>,
  add: (
    productId: string,
    input: { url: string; mediaType: string; altText?: string; sortOrder: number },
  ) => Promise<unknown>,
): Promise<void> {
  if (mediaItems.length === 0) return;

  const existing = await fetchExisting(productId);
  const existingUrls = new Set(existing.map((item) => item.url));
  let nextSortOrder = existing.length;

  for (const item of mediaItems) {
    // Persist the canonical storage key for uploaded objects, not the signed/display URL.
    // Display URLs can change or expire and therefore cannot be used as retry identities.
    const url = (item.storageKey?.trim() || item.url).trim();
    if (!url || existingUrls.has(url)) continue;

    await add(productId, {
      url,
      mediaType: 'IMAGE',
      altText: item.altText.trim() || undefined,
      sortOrder: nextSortOrder,
    });
    existingUrls.add(url);
    nextSortOrder += 1;
  }
}

export interface ProductStudioContinueOptions {
  step: string;
  saving: boolean;
  /** Whether the persisted product has edits that must be saved before leaving this step. */
  isDirty?: boolean;
  productId: string | null;
  title: string;
  storeId: string;
  requiresOffer?: boolean;
  offerPriceMinor?: number;
  saveProduct: (options: { includeOffer: false }) => Promise<string | null>;
  setError: (message: string) => void;
  goNext: () => void;
}

/**
 * The offer step must persist the product and its variants before continuing,
 * but the offer itself is created only from the final review/save action.
 */
export async function continueProductStudioStep({
  step,
  saving,
  isDirty = false,
  productId,
  title,
  storeId,
  requiresOffer = false,
  offerPriceMinor = 0,
  saveProduct,
  setError,
  goNext,
}: ProductStudioContinueOptions): Promise<boolean> {
  if (saving) return false;

  if (step === 'offer' && requiresOffer && !isValidOfferPriceMinor(offerPriceMinor)) {
    setError('Enter a valid offer price greater than zero before continuing.');
    return false;
  }

  if (step === 'offer' && (!productId || isDirty)) {
    if (!productId && (!storeId || !title.trim())) {
      setError('Choose a store and enter a product title before continuing.');
      return false;
    }

    const savedProductId = await saveProduct({ includeOffer: false });
    if (!savedProductId) return false;
  }

  goNext();
  return true;
}
