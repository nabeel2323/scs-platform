import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { fetchMyStores, authFetch, routerPush } = vi.hoisted(() => ({
  fetchMyStores: vi.fn(),
  authFetch: vi.fn(),
  routerPush: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: routerPush }),
}));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('@scs/ui-kit', () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));
vi.mock('../lib/api', () => ({
  fetchMyStores: (...args: unknown[]) => fetchMyStores(...args),
}));
vi.mock('../lib/auth', () => ({
  authFetch: (...args: unknown[]) => authFetch(...args),
}));

import MerchantImportPage from '../app/merchant/import/page';

describe('merchant import wizard route', () => {
  beforeEach(() => {
    fetchMyStores.mockReset();
    authFetch.mockReset();
    routerPush.mockReset();
    fetchMyStores.mockResolvedValue([
      { id: 'store-1', displayName: 'Example Store', status: 'ACTIVE' },
    ]);
  });

  afterEach(() => cleanup());

  it('loads the store and exposes the API-backed CSV/XLSX upload wizard', async () => {
    render(<MerchantImportPage />);

    expect(await screen.findByText('Example Store')).toBeTruthy();
    expect(screen.getByText('Supports CSV and XLSX files')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download Template' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Next: Map Columns/ }).hasAttribute('disabled')).toBe(true);
    expect(screen.queryByText(/merchant-scoped import API is not implemented/i)).toBeNull();
    expect(authFetch).not.toHaveBeenCalled();
  });

  it('shows the onboarding path when the caller has no store', async () => {
    fetchMyStores.mockResolvedValueOnce([]);
    render(<MerchantImportPage />);

    expect(await screen.findByText(/No store found/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Onboard a store' }).getAttribute('href')).toBe(
      '/merchant/onboard',
    );
  });
});
