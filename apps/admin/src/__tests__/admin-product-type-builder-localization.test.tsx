import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const state = vi.hoisted(() => ({ pathname: '/ar/product-types/type-1' }));
const api = vi.hoisted(() => ({
  fetchProductTypeSchema: vi.fn(),
  fetchAttributes: vi.fn(),
  adminRequest: vi.fn(),
  setProductTypeAttributes: vi.fn(),
  setVariantDimensions: vi.fn(),
  publishProductType: vi.fn(),
  fetchAdminCategories: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => state.pathname,
  useParams: () => ({ id: 'type-1' }),
}));
vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));
vi.mock('../lib/api', () => ({
  fetchProductTypeSchema: (...args: unknown[]) => api.fetchProductTypeSchema(...args),
  fetchAttributes: (...args: unknown[]) => api.fetchAttributes(...args),
  adminRequest: (...args: unknown[]) => api.adminRequest(...args),
  setProductTypeAttributes: (...args: unknown[]) => api.setProductTypeAttributes(...args),
  setVariantDimensions: (...args: unknown[]) => api.setVariantDimensions(...args),
  publishProductType: (...args: unknown[]) => api.publishProductType(...args),
  fetchAdminCategories: (...args: unknown[]) => api.fetchAdminCategories(...args),
}));
vi.mock('../hooks/useRequirePerms', () => ({
  useRequirePerms: () => ({ hasAccess: true, missingPerms: [] }),
  AccessDenied: () => <div>Access denied</div>,
}));
vi.mock('../components/detail', () => ({
  AdminDetailHeader: ({ title, actions, backLabel, backHref }: { title: string; actions?: React.ReactNode; backLabel: string; backHref: string }) => (
    <header><a href={backHref}>{backLabel}</a><h1>{title}</h1>{actions}</header>
  ),
  AdminDetailTabs: ({ tabs, onChange }: { tabs: { key: string; label: string }[]; onChange: (key: string) => void }) => (
    <nav>{tabs.map(tab => <button key={tab.key} type="button" onClick={() => onChange(tab.key)}>{tab.label}</button>)}</nav>
  ),
  AdminDetailSection: ({ title, children }: { title: string; children: React.ReactNode }) => <section><h2>{title}</h2>{children}</section>,
  AdminKeyValueGrid: ({ items }: { items: { key: string; label: string; value: React.ReactNode }[] }) => <div>{items.map(item => <div key={item.key}><span>{item.label}</span>{item.value}</div>)}</div>,
  AdminStatusBadge: ({ status }: { status: string }) => <span>{status}</span>,
  AdminEntityLink: ({ name }: { name: string }) => <span>{name}</span>,
  AdminCopyButton: () => null,
  AdminLoadingSkeleton: () => <div role="status">Loading</div>,
  AdminErrorState: ({ title, message }: { title: string; message: string }) => <div role="alert">{title}: {message}</div>,
  AdminEmptyState: ({ title, description }: { title: string; description: string }) => <div>{title} {description}</div>,
  formatDate: () => 'Today',
}));
vi.mock('../components/management.module.css', () => ({ default: {} }));

import ProductTypeBuilderPage from '../app/product-types/[id]/page';

const attributes = [
  { id: 'ram', name: 'RAM', code: 'ram', type: 'SELECT', scope: 'VARIANT', description: 'Memory size', unit: 'GB' },
  { id: 'brand', name: 'Brand', code: 'brand', type: 'TEXT', scope: 'PRODUCT' },
];

function schema() {
  return {
    id: 'type-1', name: 'Laptop', nameAr: 'حاسوب محمول', code: 'laptop', status: 'PUBLISHED',
    version: 2, categoryId: null, groups: [],
    attributes: attributes.map((attribute, index) => ({
      attributeDefinitionId: attribute.id, definition: attribute, displayOrder: index,
      isRequired: false, isFilterable: false, isSearchable: false, isComparable: false,
      visibleInListing: true, visibleInDetail: true, options: [],
    })),
    variantDimensions: [],
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z',
  };
}

describe('Admin product type builder localization', () => {
  beforeEach(() => {
    state.pathname = '/ar/product-types/type-1';
    api.fetchProductTypeSchema.mockReset().mockResolvedValue(schema());
    api.fetchAttributes.mockReset().mockResolvedValue(attributes);
    api.adminRequest.mockReset().mockResolvedValue({ products: [], totalCount: 0, totalVariantCount: 0, canPublish: true, errors: [], warnings: [] });
    api.fetchAdminCategories.mockReset().mockResolvedValue([]);
    api.setProductTypeAttributes.mockReset().mockResolvedValue(undefined);
    api.setVariantDimensions.mockReset().mockResolvedValue(undefined);
    api.publishProductType.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('renders Arabic detail, attribute tree, configuration and variant panels in RTL', async () => {
    render(<ProductTypeBuilderPage />);
    expect(await screen.findByRole('heading', { name: 'Laptop' })).toBeTruthy();
    expect(document.querySelector('[lang="ar"][dir="rtl"]')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'العودة إلى أنواع المنتجات' }).getAttribute('href')).toBe('/ar/product-types');

    fireEvent.click(screen.getByRole('button', { name: 'منشئ الخصائص' }));
    expect(screen.getByRole('textbox', { name: 'ابحث عن الخصائص…' })).toBeTruthy();
    expect(screen.getByText('أبعاد المتغيرات')).toBeTruthy();
    fireEvent.click(screen.getAllByText('RAM')[0]!);
    expect(screen.getByText('مطلوب')).toBeTruthy();
    expect(screen.getByText('قابل للتصفية')).toBeTruthy();
    expect(screen.getByText('ترتيب العرض')).toBeTruthy();
    expect(screen.getByText('لا يمكن استخدامها كأبعاد للمتغير')).toBeTruthy();
  });

  it('renders English detail and builder labels in LTR', async () => {
    state.pathname = '/en/product-types/type-1';
    render(<ProductTypeBuilderPage />);
    expect(await screen.findByRole('heading', { name: 'Laptop' })).toBeTruthy();
    expect(document.querySelector('[lang="en"][dir="ltr"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Attribute Builder' }));
    expect(screen.getByRole('textbox', { name: 'Search attributes…' })).toBeTruthy();
    expect(screen.getByText('Variant Dimensions')).toBeTruthy();
    fireEvent.click(screen.getAllByText('RAM')[0]!);
    expect(screen.getByText('Required')).toBeTruthy();
    expect(screen.getByText('Display Order')).toBeTruthy();
    expect(screen.getByText('Cannot be Variant Dimensions')).toBeTruthy();
  });

  it('preserves save API payloads and save confirmation while using Arabic labels', async () => {
    render(<ProductTypeBuilderPage />);
    await screen.findByRole('heading', { name: 'Laptop' });
    fireEvent.click(screen.getByRole('button', { name: 'منشئ الخصائص' }));
    fireEvent.click(screen.getAllByText('RAM')[0]!);
    fireEvent.click(screen.getAllByRole('checkbox')[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'حفظ' }));
    expect(await screen.findByText('تم الحفظ بنجاح')).toBeTruthy();
    expect(api.setProductTypeAttributes).toHaveBeenCalledWith('type-1', expect.arrayContaining([
      expect.objectContaining({ attributeDefinitionId: 'ram', isRequired: true }),
      expect.objectContaining({ attributeDefinitionId: 'brand' }),
    ]));
    expect(api.setVariantDimensions).toHaveBeenCalledWith('type-1', []);
  });
});
