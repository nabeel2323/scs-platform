import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import MerchantImportPage from '../app/merchant/import/page';

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('@scs/ui-kit', () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

describe('merchant import wizard route', () => {
  it('does not expose a CSV upload wizard for unsupported merchant API endpoints', () => {
    render(<MerchantImportPage />);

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
