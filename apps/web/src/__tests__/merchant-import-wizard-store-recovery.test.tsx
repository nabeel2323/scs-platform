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
vi.mock('../components/AuthProvider', () => ({
  useAuth: () => ({
    user: { activeOrgId: 'org-1', perms: ['merchant:products:write'] },
  }),
}));
vi.mock('../lib/api', () => ({ fetchMyStores: mocks.fetchMyStores }));
vi.mock('../lib/auth', () => ({ authFetch: mocks.authFetch }));
vi.mock('../lib/merchant-store', () => ({
  filterStoresByAccess: async (stores: unknown[]) => stores,
  pickStore: (stores: unknown[]) => stores[0] ?? null,
}));

import MerchantImportPage from '../app/merchant/import/page';

describe('merchant import wizard availability', () => {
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

  it('shows the CSV/XLSX import workspace for an accessible active-organization store', async () => {
    render(<MerchantImportPage />);

    expect(await screen.findByRole('heading', { name: 'Import products' })).toBeTruthy();
    expect(screen.getByText(/Store-scoped CSV\/XLSX imports/)).toBeTruthy();
    expect(screen.getByText(/CSV or XLSX, up to 25 MB/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Import history' }).getAttribute('href')).toBe(
      '/merchant/imports',
    );
    expect(mocks.authFetch).toHaveBeenCalledWith(
      expect.stringContaining('/v1/stores/store-1/imports'),
    );
    expect(screen.queryByText(/merchant-scoped import API is not implemented/i)).toBeNull();
  });
});
