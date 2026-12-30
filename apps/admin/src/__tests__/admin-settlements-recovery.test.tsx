import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { fetchAdminSettlements, markSettlementPaid, hasAccess, route } = vi.hoisted(() => ({
  fetchAdminSettlements: vi.fn(),
  markSettlementPaid: vi.fn(),
  hasAccess: vi.fn(),
  route: { pathname: '/en/settlements' },
}));

vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));

vi.mock('../lib/api', () => ({
  fetchAdminSettlements: (...args: unknown[]) => fetchAdminSettlements(...args),
  markSettlementPaid: (...args: unknown[]) => markSettlementPaid(...args),
}));
vi.mock('../hooks/useRequirePerms', () => ({
  useRequirePerms: () => ({ hasAccess: hasAccess(), missingPerms: [] }),
  AccessDenied: () => <div>Access denied</div>,
}));
vi.mock('@scs/ui-kit', () => ({
  PageHeader: ({ title }: { title: string }) => (
    <header>
      <h1>{title}</h1>
    </header>
  ),
  Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Button: ({
    children,
    onClick,
    disabled,
  }: {
    children: React.ReactNode;
    onClick?: () => void;
    disabled?: boolean;
  }) => (
    <button onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
  colors: { border: '#ddd', borderLight: '#eee', muted: '#888' },
  typeScale: { label: {} },
  radii: { sm: 4 },
}));

import AdminSettlementsPage from '../app/settlements/page';

const settlement = {
  id: 'settlement-1',
  subOrderId: 'suborder-123456',
  merchantStoreId: 'store-123456',
  paymentRecordId: 'payment-1',
  grossMinor: 10000,
  refundMinor: 0,
  commissionMinor: 500,
  feeMinor: 0,
  netMinor: 9500,
  currency: 'SAR',
  status: 'DUE',
  createdAt: '2026-11-22T10:00:00.000Z',
};

describe('admin settlements read recovery', () => {
  beforeEach(() => {
    route.pathname = '/en/settlements';
    hasAccess.mockReset().mockReturnValue(true);
    fetchAdminSettlements
      .mockReset()
      .mockResolvedValue({ data: [], total: 0, limit: 25, offset: 0 });
    markSettlementPaid.mockReset().mockResolvedValue(settlement);
  });

  afterEach(() => cleanup());

  it('renders Arabic settlement labels and RTL metadata from the route locale', async () => {
    route.pathname = '/ar/settlements';

    render(<AdminSettlementsPage />);

    expect(await screen.findByRole('heading', { name: 'التسويات' })).toBeTruthy();
    expect(document.querySelector('main[lang="ar"][dir="rtl"]')).toBeTruthy();
    expect(screen.getByText('لم يتم العثور على أي تسويات.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'تحديث' })).toBeTruthy();
  });

  it('retries an initial failure without presenting a false empty state', async () => {
    fetchAdminSettlements
      .mockRejectedValueOnce(new Error('Settlement service unavailable'))
      .mockResolvedValueOnce({ data: [], total: 0, limit: 25, offset: 0 });

    render(<AdminSettlementsPage />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Settlement service unavailable',
    );
    expect(screen.queryByText('No settlements found.')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Retry settlements' }));
    expect(await screen.findByText('No settlements found.')).toBeTruthy();
  });

  it('shows adjustment settlements and allows their payout', async () => {
    const adjustment = {
      ...settlement,
      id: 'settlement-adjustment-1',
      status: 'ADJUSTMENT',
      grossMinor: 0,
      netMinor: 125,
    };
    fetchAdminSettlements
      .mockResolvedValueOnce({ data: [adjustment], total: 1, limit: 25, offset: 0 })
      .mockResolvedValueOnce({ data: [], total: 0, limit: 25, offset: 0 });
    markSettlementPaid.mockResolvedValueOnce({ ...adjustment, status: 'PAID' });

    render(<AdminSettlementsPage />);

    expect(await screen.findByText('suborder')).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Adjustment' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mark Paid' }));

    expect(await screen.findByText('No settlements found.')).toBeTruthy();
    expect(markSettlementPaid).toHaveBeenCalledWith('settlement-adjustment-1');
  });

  it('labels paid adjustment rows separately from primary paid settlements', async () => {
    const paidAdjustment = {
      ...settlement,
      id: 'settlement-adjustment-paid',
      status: 'PAID',
      metadata: { adjustmentId: 'adjustment-1' },
      grossMinor: 0,
      netMinor: 125,
    };
    fetchAdminSettlements.mockResolvedValueOnce({
      data: [paidAdjustment],
      total: 1,
      limit: 25,
      offset: 0,
    });

    render(<AdminSettlementsPage />);

    expect(await screen.findByText('ADJUSTMENT · PAID')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mark Paid' })).toBeNull();
  });

  it('pages through settlement history beyond the first page', async () => {
    const laterSettlement = { ...settlement, id: 'settlement-26', subOrderId: 'page-two-123456' };
    fetchAdminSettlements
      .mockResolvedValueOnce({ data: [settlement], total: 26, limit: 25, offset: 0 })
      .mockResolvedValueOnce({ data: [laterSettlement], total: 26, limit: 25, offset: 25 });

    render(<AdminSettlementsPage />);

    expect((await screen.findByRole('navigation', { name: 'Settlement pages' })).textContent).toContain('Showing 1–25 of 26 settlements');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(await screen.findByText('page-two')).toBeTruthy();
    expect(fetchAdminSettlements).toHaveBeenLastCalledWith({ limit: 25, offset: 25 });
    expect(screen.getByRole('navigation', { name: 'Settlement pages' }).textContent).toContain('Page 2 of 2');
  });

  it('preserves the last successful rows after a failed same-filter refresh', async () => {
    fetchAdminSettlements
      .mockResolvedValueOnce({ data: [settlement], total: 1, limit: 25, offset: 0 })
      .mockRejectedValueOnce(new Error('Settlement refresh failed'));

    render(<AdminSettlementsPage />);

    expect(await screen.findByText('suborder')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Settlement refresh failed');
    expect(screen.getByText('suborder')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('last successfully loaded results');
  });
});
