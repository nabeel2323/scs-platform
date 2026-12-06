import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const { adminRequest, push } = vi.hoisted(() => ({
  adminRequest: vi.fn(),
  push: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'variant-1' }),
  useRouter: () => ({ push }),
}));
vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));
vi.mock('../lib/api', () => ({
  adminRequest: (...args: unknown[]) => adminRequest(...args),
  AdminApiError: class AdminApiError extends Error {
    status = 500;
    body = {};
  },
}));
vi.mock('../hooks/useRequirePerms', () => ({
  useRequirePerms: () => ({ hasAccess: true, missingPerms: [] }),
}));

import VariantEditPage from '../app/variants/[id]/edit/page';

describe('Admin variant editor hydration safety', () => {
  beforeEach(() => {
    adminRequest.mockReset();
    push.mockReset();
  });

  afterEach(() => cleanup());

  it('does not expose an editable form when typed attribute hydration fails', async () => {
    adminRequest
      .mockResolvedValueOnce({
        id: 'variant-1',
        productId: 'product-1',
        sku: 'SKU-001',
        title: 'Blue Large',
        titleAr: null,
        barcode: null,
        unit: 'PCS',
        weightGrams: 250,
        updatedAt: '2026-12-06T00:00:00.000Z',
      })
      .mockRejectedValueOnce(new Error('Attribute service unavailable'));

    render(<VariantEditPage />);

    expect(await screen.findByText(/Attribute service unavailable/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save Changes' })).toBeNull();
    expect(screen.queryByLabelText('SKU')).toBeNull();
  });
});
