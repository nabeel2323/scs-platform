'use client';

import type { Store } from './api';

/**
 * Active-store preference (audit A2-1).
 *
 * Merchants can own several stores within one organization, but every merchant
 * page used to pin `stores[0]`, so the extra stores were unreachable in the UI.
 * The selection is kept in localStorage (not the JWT): it is a per-browser view
 * preference, whereas `activeOrg` is a server-issued token claim.
 */
const STORAGE_KEY = 'scs_active_store_id';

export function rememberStoreId(storeId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, storeId);
  } catch {
    /* private mode / quota — the preference is non-essential */
  }
}

/**
 * The store a merchant page should operate on: the remembered one when it still
 * belongs to the caller's active organization, otherwise the newest store.
 */
export function pickStore(stores: Store[], activeOrgId?: string | null): Store | undefined {
  // A platform operator may receive stores across multiple organizations.
  // Never let a browser-wide remembered store escape the active tenant.
  const scopedStores = activeOrgId
    ? stores.filter((store) => store.orgId === activeOrgId)
    : stores;
  if (activeOrgId && scopedStores.length === 0) return undefined;

  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const remembered = saved ? scopedStores.find((store) => store.id === saved) : undefined;
      if (remembered) return remembered;
    } catch {
      /* fall through to the default below */
    }
  }
  return scopedStores[0];
}


/**
 * Keep only stores for which the caller can use a page-specific API surface.
 * The caller owns the authorization probe and should return false only for
 * expected access-denied/not-found responses; transient failures must reject.
 */
export async function filterStoresByAccess<T extends { id: string }>(
  stores: T[],
  canAccess: (store: T) => Promise<boolean>,
): Promise<T[]> {
  const results = await Promise.all(
    stores.map(async (store) => ({ store, accessible: await canAccess(store) })),
  );
  return results.filter((result) => result.accessible).map((result) => result.store);
}

/** Expected authorization/not-found responses mean a store is not selectable on a page. */
export function isStoreAccessDenied(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('status' in error)) return false;
  const status = (error as { status?: unknown }).status;
  return status === 403 || status === 404;
}
