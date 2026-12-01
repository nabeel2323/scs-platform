import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import MerchantImportHistoryPage from '../app/merchant/imports/page';

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('@scs/ui-kit', () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

describe('merchant import history route', () => {
  it('explains that merchant-scoped import history is unavailable without an API', () => {
    render(<MerchantImportHistoryPage />);

    expect(
      screen.getByRole('heading', { name: 'Merchant imports are not available yet' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/merchant-scoped import API is not implemented in this release/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open merchant catalogue' })).toHaveAttribute(
      'href',
      '/merchant/catalog',
    );
  });
});
