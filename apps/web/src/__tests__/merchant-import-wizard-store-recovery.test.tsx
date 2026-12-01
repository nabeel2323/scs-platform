import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('@scs/ui-kit', () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

import MerchantImportPage from '../app/merchant/import/page';

describe('merchant import wizard availability', () => {
  afterEach(() => cleanup());

  it('does not expose a CSV/XLSX wizard without matching merchant API endpoints', () => {
    render(<MerchantImportPage />);

    expect(screen.getByRole('heading', { name: 'Merchant imports are not available yet' })).toBeTruthy();
    expect(screen.getByText(/merchant-scoped import API is not implemented/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open merchant catalogue' }).getAttribute('href')).toBe(
      '/merchant/catalog',
    );
  });
});
