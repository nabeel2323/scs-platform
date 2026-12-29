import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { api, auth } = vi.hoisted(() => ({
  api: {
    fetchMyStores: vi.fn(),
    fetchShippingMethods: vi.fn(),
    fetchDeliveryZones: vi.fn(),
  },
  auth: {
    user: { id: 'merchant-1', role: 'MERCHANT_OWNER', activeOrgId: 'org-1', perms: ['merchant:shipping:write'] },
    loading: false,
  },
}));

vi.mock('../components/AuthProvider', () => ({ useAuth: () => auth }));
vi.mock('../lib/api', () => ({
  fetchMyStores: (...args: unknown[]) => api.fetchMyStores(...args),
}));
vi.mock('../lib/buyer-api', () => ({
  fetchShippingMethods: (...args: unknown[]) => api.fetchShippingMethods(...args),
  fetchDeliveryZones: (...args: unknown[]) => api.fetchDeliveryZones(...args),
  createShippingMethod: vi.fn(),
  updateShippingMethod: vi.fn(),
  deactivateShippingMethod: vi.fn(),
  createDeliveryZone: vi.fn(),
  updateDeliveryZone: vi.fn(),
  attachMethodToZone: vi.fn(),
  detachMethodFromZone: vi.fn(),
}));
vi.mock('../lib/merchant-store', () => ({
  pickStore: (stores: Array<{ id: string; orgId: string }>, activeOrgId?: string | null) =>
    stores.find((store) => store.orgId === activeOrgId) ?? stores[0],
  filterStoresByAccess: async <T,>(stores: T[], canAccess: (store: T) => Promise<boolean>) =>
    (await Promise.all(stores.map(async (store) => ({ store, accessible: await canAccess(store) }))))
      .filter((item) => item.accessible).map((item) => item.store),
  isStoreAccessDenied: (error: unknown) =>
    !!error && typeof error === 'object' && 'status' in error &&
    ((error as { status?: number }).status === 403 || (error as { status?: number }).status === 404),
}));
vi.mock('../components/Shared', () => ({
  LoadingSpinner: () => <div>Loading</div>,
  EmptyState: ({ title, description }: { title: string; description?: string }) =>
    <section><h2>{title}</h2>{description ? <p>{description}</p> : null}</section>,
  ErrorBanner: ({ message, onRetry }: { message: string; onRetry?: () => void }) =>
    <div role="alert"><span>{message}</span>{onRetry ? <button onClick={onRetry}>Retry</button> : null}</div>,
}));
vi.mock('@scs/ui-kit', () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
  Card: ({ children }: { children: React.ReactNode }) => <section>{children}</section>,
  Button: ({ children, onClick, disabled }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean }) =>
    <button onClick={onClick} disabled={disabled}>{children}</button>,
  TextInput: ({ label, value, onChange }: { label: string; value: string; onChange: (event: React.ChangeEvent<HTMLInputElement>) => void }) =>
    <label>{label}<input value={value} onChange={onChange} /></label>,
  Select: ({ label, value, onChange, options }: { label: string; value: string; onChange: (event: React.ChangeEvent<HTMLSelectElement>) => void; options: Array<{ value: string; label: string }> }) =>
    <label>{label}<select value={value} onChange={onChange}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>,
  colors: { brand: { 700: '#123', 50: '#eee', 500: '#456' }, muted: '#777', borderLight: '#ddd', bgSubtle: '#eee', ok: '#080' },
  typeScale: { h3: {}, body: {}, bodySm: {} },
  radii: { sm: 4, md: 6 },
}));

import MerchantShippingPage from '../app/merchant/shipping/page';

const stores = [
  { id: 'store-1', orgId: 'org-1', displayName: 'North Store' },
  { id: 'store-2', orgId: 'org-1', displayName: 'South Store' },
  { id: 'other-org-store', orgId: 'org-2', displayName: 'Other Org Store' },
];

describe('merchant shipping organization scope and read recovery', () => {
  beforeEach(() => {
    auth.user = { id: 'merchant-1', role: 'MERCHANT_OWNER', activeOrgId: 'org-1', perms: ['merchant:shipping:write'] };
    auth.loading = false;
    api.fetchMyStores.mockReset().mockResolvedValue(stores);
    api.fetchShippingMethods.mockReset().mockResolvedValue([]);
    api.fetchDeliveryZones.mockReset().mockResolvedValue([]);
  });

  afterEach(() => cleanup());

  it('waits for auth initialization and only selects stores in the active organization', async () => {
    auth.loading = true;
    const view = render(<MerchantShippingPage />);
    expect(api.fetchMyStores).not.toHaveBeenCalled();

    auth.loading = false;
    view.rerender(<MerchantShippingPage />);

    const selector = await screen.findByLabelText('Store');
    expect(selector.querySelector('option[value="other-org-store"]')).toBeNull();
    expect(selector.querySelector('option[value="store-1"]')).toBeTruthy();
  });

  it('shows a retryable error instead of a false empty state when methods fail to load', async () => {
    api.fetchMyStores.mockResolvedValue([stores[0]]);
    api.fetchShippingMethods
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('Shipping methods unavailable'))
      .mockResolvedValueOnce([]);

    render(<MerchantShippingPage />);

    expect((await screen.findByRole('alert')).textContent).toContain('Shipping methods unavailable');
    expect(screen.queryByText('No shipping methods configured.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No shipping methods configured.')).toBeTruthy();
  });

  it('shows a retryable error instead of a false empty state when zones fail to load', async () => {
    api.fetchMyStores.mockResolvedValue([stores[0]]);
    api.fetchDeliveryZones
      .mockRejectedValueOnce(new Error('Delivery zones unavailable'))
      .mockResolvedValueOnce([]);

    render(<MerchantShippingPage />);

    expect((await screen.findByRole('alert')).textContent).toContain('Delivery zones unavailable');
    expect(screen.queryByText('No delivery zones configured. All addresses are served by default.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No delivery zones configured. All addresses are served by default.')).toBeTruthy();
  });
});
