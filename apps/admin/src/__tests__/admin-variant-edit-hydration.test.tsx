import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { adminRequest, fetchProductTypeSchema, push } = vi.hoisted(() => ({
  adminRequest: vi.fn(),
  fetchProductTypeSchema: vi.fn(),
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
  fetchProductTypeSchema: (...args: unknown[]) => fetchProductTypeSchema(...args),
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
    fetchProductTypeSchema.mockReset();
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
      .mockResolvedValueOnce({ productTypeId: 'type-1' })
      .mockRejectedValueOnce(new Error('Attribute service unavailable'));

    render(<VariantEditPage />);

    expect(await screen.findByText(/Attribute service unavailable/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save Changes' })).toBeNull();
    expect(screen.queryByLabelText('SKU')).toBeNull();
  });

  it('renders typed variant attributes and preserves them after a partial save', async () => {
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
      .mockResolvedValueOnce({ productTypeId: 'type-1' })
      .mockResolvedValueOnce([{ attributeDefinitionId: 'color-id', value: 'blue' }])
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('Attribute write failed'))
      .mockResolvedValueOnce({
        id: 'variant-1',
        productId: 'product-1',
        sku: 'SKU-001',
        title: 'Blue Large',
        titleAr: null,
        barcode: null,
        unit: 'PCS',
        weightGrams: 250,
        updatedAt: '2026-12-06T00:01:00.000Z',
      });
    fetchProductTypeSchema.mockResolvedValue({
      attributes: [{
        attributeDefinitionId: 'color-id',
        required: false,
        scope: 'VARIANT',
        definition: { id: 'color-id', code: 'color', name: 'Color', type: 'SELECT', scope: 'VARIANT' },
        options: [{ id: 'blue', value: 'blue', label: 'Blue' }, { id: 'navy', value: 'navy', label: 'Navy' }],
      }],
    });

    render(<VariantEditPage />);

    const color = await screen.findByLabelText('Color');
    expect((color as HTMLSelectElement).value).toBe('blue');
    fireEvent.change(color, { target: { value: 'navy' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(await screen.findByText(/Variant details were saved, but typed attributes were not/)).toBeTruthy();
    expect((screen.getByLabelText('Color') as HTMLSelectElement).value).toBe('navy');
    expect((screen.getByRole('button', { name: 'Save Changes' }) as HTMLButtonElement).disabled).toBe(false);
  });

});
