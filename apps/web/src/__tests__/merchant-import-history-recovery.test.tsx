import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetchMyStores: vi.fn(),
  authFetch: vi.fn(),
}));

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('../../../components/AuthProvider', () => ({
  useAuth: () => ({
    user: { activeOrgId: 'org-1', perms: ['catalog:products:read', 'merchant:products:write'] },
  }),
}));
vi.mock('../../../lib/api', () => ({ fetchMyStores: mocks.fetchMyStores }));
vi.mock('../../../lib/auth', () => ({ authFetch: mocks.authFetch }));
vi.mock('../../../lib/merchant-store', () => ({
  filterStoresByAccess: async (stores: unknown[]) => stores,
  pickStore: (stores: unknown[]) => stores[0] ?? null,
}));

import MerchantImportHistoryPage from '../app/merchant/imports/page';

describe('merchant import history', () => {
  beforeEach(() => {
    mocks.fetchMyStores.mockResolvedValue([{
      id: 'store-1', orgId: 'org-1', displayName: 'Test store',
    }]);
    mocks.authFetch.mockResolvedValue({
      ok: true,
      json: async () => [],
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('loads the active organization store and shows its import history', async () => {
    render(<MerchantImportHistoryPage />);

    expect(await screen.findByRole('heading', { name: 'Import history' })).toBeTruthy();
    expect(await screen.findByText('No import jobs for this store yet.')).toBeTruthy();
    expect(mocks.authFetch).toHaveBeenCalledWith(
      expect.stringContaining('/v1/stores/store-1/imports'),
    );
  });
});
