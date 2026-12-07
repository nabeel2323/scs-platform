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
        productTypeId: 'type-1',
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

  it('submits scalar and typed values in one atomic request and preserves the draft on failure', async () => {
    adminRequest
      .mockResolvedValueOnce({
        id: 'variant-1',
        productId: 'product-1',
        productTypeId: 'type-1',
        sku: 'SKU-001',
        title: 'Blue Large',
        titleAr: null,
        barcode: null,
        unit: 'PCS',
        weightGrams: 250,
        updatedAt: '2026-12-06T00:00:00.000Z',
      })
      .mockResolvedValueOnce([{ attributeDefinitionId: 'color-id', value: 'blue' }])
      .mockRejectedValueOnce(new Error('Atomic variant update failed'));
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
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Navy Large' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(await screen.findByText(/Atomic variant update failed/)).toBeTruthy();
    expect((screen.getByLabelText('Color') as HTMLSelectElement).value).toBe('navy');
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Navy Large');
    expect(adminRequest).toHaveBeenCalledTimes(3);
    const [url, options] = adminRequest.mock.calls[2] as [string, RequestInit];
    expect(url).toContain('/variants/variant-1');
    expect(url).not.toContain('/attribute-values');
    const payload = JSON.parse(String(options.body));
    expect(payload.title).toBe('Navy Large');
    expect(payload.attributeValues).toEqual([{ attributeDefinitionId: 'color-id', value: 'navy' }]);
  });

});
