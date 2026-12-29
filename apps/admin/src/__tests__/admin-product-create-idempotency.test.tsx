import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  adminCreateProduct: vi.fn(),
  adminUpdateProduct: vi.fn(),
  adminGetProductAttributeValues: vi.fn(),
  adminSetProductAttributeValues: vi.fn(),
  adminRequest: vi.fn(),
  fetchAdminCategories: vi.fn(),
  fetchAdminBrands: vi.fn(),
  fetchProductTypes: vi.fn(),
  fetchProductTypeSchema: vi.fn(),
  push: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push }),
  usePathname: () => '/en/products/new',
}));

vi.mock('../lib/api', () => ({
  adminCreateProduct: mocks.adminCreateProduct,
  adminUpdateProduct: mocks.adminUpdateProduct,
  adminGetProductAttributeValues: mocks.adminGetProductAttributeValues,
  adminSetProductAttributeValues: mocks.adminSetProductAttributeValues,
  adminRequest: mocks.adminRequest,
  fetchAdminCategories: mocks.fetchAdminCategories,
  fetchAdminBrands: mocks.fetchAdminBrands,
  fetchProductTypes: mocks.fetchProductTypes,
  fetchProductTypeSchema: mocks.fetchProductTypeSchema,
  AdminApiError: class AdminApiError extends Error {
    status = 500;
    body: Record<string, unknown> = {};
  },
}));

import ProductForm from '../components/product-editor/ProductForm';

describe('Admin ProductForm create idempotency', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchAdminCategories.mockResolvedValue([]);
    mocks.fetchAdminBrands.mockResolvedValue([]);
    mocks.fetchProductTypes.mockResolvedValue([]);
    mocks.fetchProductTypeSchema.mockResolvedValue(null);
    mocks.adminSetProductAttributeValues.mockResolvedValue(undefined);
  });

  it('reuses the same idempotency key after an ambiguous create failure', async () => {
    mocks.adminCreateProduct
      .mockRejectedValueOnce(new Error('Network response was lost'))
      .mockResolvedValueOnce({ id: 'product-1', status: 'DRAFT' });

    render(<ProductForm mode="create" canWrite />);

    fireEvent.change(document.getElementById('title')!, {
      target: { value: 'Retry-safe product' },
    });
    fireEvent.change(document.getElementById('slug')!, {
      target: { value: 'retry-safe-product' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create Product' }));
    await waitFor(() => expect(mocks.adminCreateProduct).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Network response was lost')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Create Product' }));
    await waitFor(() => expect(mocks.adminCreateProduct).toHaveBeenCalledTimes(2));

    const firstKey = mocks.adminCreateProduct.mock.calls[0]?.[1];
    const retryKey = mocks.adminCreateProduct.mock.calls[1]?.[1];
    expect(firstKey).toEqual(expect.any(String));
    expect(retryKey).toBe(firstKey);
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/products/product-1/edit'));
  });
});
