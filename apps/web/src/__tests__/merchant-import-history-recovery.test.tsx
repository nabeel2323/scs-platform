import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockAuthFetch, mockFetchMyStores, mockUser } = vi.hoisted(() => ({
  mockAuthFetch: vi.fn(),
  mockFetchMyStores: vi.fn(),
  mockUser: { role: 'MERCHANT_STAFF', perms: ['catalog:products:read'] as string[] },
}));

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('@scs/ui-kit', () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));
vi.mock('../components/AuthProvider', () => ({
  useAuth: () => ({ user: mockUser }),
}));
vi.mock('../lib/auth', () => ({
  authFetch: (...args: unknown[]) => mockAuthFetch(...args),
}));
vi.mock('../lib/api', () => ({
  fetchMyStores: (...args: unknown[]) => mockFetchMyStores(...args),
}));

import MerchantImportHistoryPage from '../app/merchant/imports/page';

const jobs = [
  {
    id: 'job-ready',
    storeId: 'store-1',
    fileName: 'ready.csv',
    fileType: 'CSV',
    status: 'READY',
    totalRows: 10,
    errorRows: 0,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    stats: {},
  },
  {
    id: 'job-failed',
    storeId: 'store-1',
    fileName: 'failed.csv',
    fileType: 'CSV',
    status: 'FAILED',
    totalRows: 5,
    errorRows: 2,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    stats: {},
  },
];

describe('merchant import history permissions', () => {
  beforeEach(() => {
    mockAuthFetch.mockReset();
    mockFetchMyStores.mockReset();
    mockUser.perms = ['catalog:products:read'];
    mockFetchMyStores.mockResolvedValue([
      { id: 'store-1', displayName: 'Test Store', status: 'ACTIVE' },
    ]);
    mockAuthFetch.mockResolvedValue({ ok: true, json: async () => jobs });
  });

  afterEach(() => cleanup());

  it('lets read-only members view history and download reports without showing write actions', async () => {
    render(<MerchantImportHistoryPage />);

    expect(await screen.findByText('ready.csv')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Error Report' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    expect(screen.queryByRole('link', { name: /New Import/ })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Start Your First Import' })).toBeNull();
  });

  it('shows import mutations only to members with merchant:products:write', async () => {
    mockUser.perms = ['catalog:products:read', 'merchant:products:write'];
    render(<MerchantImportHistoryPage />);

    expect(await screen.findByText('ready.csv')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /New Import/ })).toBeTruthy();
  });
});
