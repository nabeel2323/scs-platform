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

import MerchantImportHistoryPage from '../app/merchant/imports/page';

describe('merchant import history availability', () => {
  afterEach(() => cleanup());

  it('explains that merchant import history is not backed by an API and links to the catalogue', () => {
    render(<MerchantImportHistoryPage />);

    expect(screen.getByRole('heading', { name: 'Merchant imports are not available yet' })).toBeTruthy();
    expect(screen.getByText(/merchant-scoped import API is not implemented/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open merchant catalogue' }).getAttribute('href')).toBe(
      '/merchant/catalog',
    );
  });
});
