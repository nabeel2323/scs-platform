import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const navigation = vi.hoisted(() => ({ pathname: '/ar/product-types' }));
const api = vi.hoisted(() => ({
  fetchProductTypes: vi.fn(),
  fetchAdminCategories: vi.fn(),
  fetchProductTypeSchema: vi.fn(),
  createProductType: vi.fn(),
  publishProductType: vi.fn(),
  updateProductTypeCategory: vi.fn(),
}));

vi.mock('next/navigation', () => ({ usePathname: () => navigation.pathname }));
vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));
vi.mock('../lib/api', () => ({
  fetchProductTypes: (...args: unknown[]) => api.fetchProductTypes(...args),
  fetchAdminCategories: (...args: unknown[]) => api.fetchAdminCategories(...args),
  fetchProductTypeSchema: (...args: unknown[]) => api.fetchProductTypeSchema(...args),
  createProductType: (...args: unknown[]) => api.createProductType(...args),
  publishProductType: (...args: unknown[]) => api.publishProductType(...args),
  updateProductTypeCategory: (...args: unknown[]) => api.updateProductTypeCategory(...args),
}));
vi.mock('../hooks/useRequirePerms', () => ({
  useRequirePerms: () => ({ hasAccess: true, missingPerms: [] }),
  AccessDenied: () => <div>Access denied</div>,
}));
vi.mock('@scs/ui-kit', () => ({ SkeletonTable: () => <div role="status">Loading table</div> }));
vi.mock('../components/DetailDialog', () => ({
  default: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div role="dialog" aria-label={title}>{children}</div>
  ),
}));
vi.mock('../components/management.module.css', () => ({ default: {} }));

import ProductTypesPage from '../app/product-types/page';

const productType = {
  id: 'type-1',
  code: 'laptop',
  name: 'Laptop',
  nameAr: 'حاسوب محمول',
  status: 'DRAFT',
  version: 1,
  categoryId: null,
  variantDimensions: ['RAM'],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

describe('Admin product type localization', () => {
  beforeEach(() => {
    navigation.pathname = '/ar/product-types';
    api.fetchProductTypes.mockReset().mockResolvedValue([productType]);
    api.fetchAdminCategories.mockReset().mockResolvedValue([]);
    api.fetchProductTypeSchema.mockReset().mockResolvedValue({
      id: 'type-1', attributes: [], groups: [], variantDimensions: [],
    });
    api.createProductType.mockReset().mockResolvedValue(productType);
    api.publishProductType.mockReset().mockResolvedValue({ ...productType, status: 'PUBLISHED' });
    api.updateProductTypeCategory.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders Arabic product type management with RTL metadata and localized actions', async () => {
    render(<ProductTypesPage />);

    expect(await screen.findByRole('heading', { name: 'أنواع المنتجات' })).toBeTruthy();
    expect(document.querySelector('[lang="ar"][dir="rtl"]')).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'الاسم' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'إنشاء نوع منتج' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'عرض' }).getAttribute('href')).toBe('/ar/product-types/type-1');
    expect(screen.getAllByText('مسودة').length).toBeGreaterThan(0);
  });

  it('renders English product type management with LTR metadata', async () => {
    navigation.pathname = '/en/product-types';
    render(<ProductTypesPage />);

    expect(await screen.findByRole('heading', { name: 'Product Types' })).toBeTruthy();
    expect(document.querySelector('[lang="en"][dir="ltr"]')).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create product type' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View' }).getAttribute('href')).toBe('/en/product-types/type-1');
  });

  it('uses a localized publish confirmation and preserves the existing API action', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<ProductTypesPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'نشر' }));
    expect(confirm).toHaveBeenCalledWith('هل تريد نشر نوع المنتج هذا؟ سيصبح متاحاً للتجار.');
    await waitFor(() => expect(api.publishProductType).toHaveBeenCalledWith('type-1'));
  });
});
