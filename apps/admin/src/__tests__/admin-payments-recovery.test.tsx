import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const {
  perms,
  fetchAdminPayments,
  fetchPaymentVerificationQueue,
  verifyPayment,
  fetchStalePayments,
  fetchRequestedRefunds,
  fetchApprovedRefunds,
  approveRefund,
  completeManualRefund,
  route,
} = vi.hoisted(() => ({
  perms: [] as string[],
  fetchAdminPayments: vi.fn(),
  fetchPaymentVerificationQueue: vi.fn(),
  verifyPayment: vi.fn(),
  fetchStalePayments: vi.fn(),
  fetchRequestedRefunds: vi.fn(),
  fetchApprovedRefunds: vi.fn(),
  approveRefund: vi.fn(),
  completeManualRefund: vi.fn(),
  route: { pathname: '/en/payments' },
}));

const mockState = vi.hoisted(() => ({ currentRole: 'ADMIN' as string }));

vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));

vi.mock('../lib/api', () => ({
  fetchAdminPayments: (...args: unknown[]) => fetchAdminPayments(...args),
  fetchPaymentVerificationQueue: (...args: unknown[]) => fetchPaymentVerificationQueue(...args),
  verifyPayment: (...args: unknown[]) => verifyPayment(...args),
  fetchStalePayments: (...args: unknown[]) => fetchStalePayments(...args),
  fetchRequestedRefunds: (...args: unknown[]) => fetchRequestedRefunds(...args),
  fetchApprovedRefunds: (...args: unknown[]) => fetchApprovedRefunds(...args),
  approveRefund: (...args: unknown[]) => approveRefund(...args),
  completeManualRefund: (...args: unknown[]) => completeManualRefund(...args),
}));
vi.mock('../lib/auth', () => ({ getUser: () => ({ role: mockState.currentRole }) }));
vi.mock('../hooks/useRequirePerms', () => ({
  useRequirePerms: (required: string[]) => {
    const missingPerms = required.filter((permission) => !perms.includes(permission));
    return { hasAccess: missingPerms.length === 0, missingPerms };
  },
  AccessDenied: ({ missingPerms }: { missingPerms: string[] }) => (
    <div>Access denied: {missingPerms.join(', ')}</div>
  ),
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
  colors: {
    border: '#ddd',
    borderLight: '#eee',
    muted: '#888',
    bgSubtle: '#fafafa',
    brand: { 700: '#333' },
  },
  radii: { sm: 4 },
}));

import AdminPaymentsPage from '../app/payments/page';

const payment = {
  id: 'payment-1',
  orderId: 'order-12345678',
  paymentMethod: 'BANK_TRANSFER',
  status: 'AWAITING_VERIFICATION',
  amountMinor: 12500,
  currency: 'SAR',
  confirmedAmountMinor: null,
  receiptUrl: null,
  receiptReference: 'REF-001',
  expiresAt: null,
  createdAt: '2026-11-22T10:00:00.000Z',
};

describe('admin payments read recovery', () => {
  beforeEach(() => {
    route.pathname = '/en/payments';
    mockState.currentRole = 'ADMIN';
    perms.splice(
      0,
      perms.length,
      'admin:payments:read',
      'admin:payments:verify',
      'admin:refunds:read',
      'admin:refunds:approve',
    );
    fetchAdminPayments.mockReset().mockResolvedValue([]);
    fetchPaymentVerificationQueue.mockReset().mockResolvedValue([payment]);
    verifyPayment.mockReset().mockResolvedValue(payment);
    fetchStalePayments.mockReset().mockResolvedValue([]);
    fetchRequestedRefunds.mockReset().mockResolvedValue([]);
    fetchApprovedRefunds.mockReset().mockResolvedValue([]);
    approveRefund.mockReset().mockResolvedValue({});
    completeManualRefund.mockReset().mockResolvedValue({});
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders Arabic payment labels and RTL metadata from the route locale', async () => {
    route.pathname = '/ar/payments';

    render(<AdminPaymentsPage />);

    expect(await screen.findByRole('heading', { name: 'المدفوعات' })).toBeTruthy();
    expect(document.querySelector('main[lang="ar"][dir="rtl"]')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'قائمة انتظار التحقق' })).toBeTruthy();
    expect(screen.getByText('بانتظار التحقق')).toBeTruthy();
  });

  it('preserves the last successful payment rows when a refresh fails', async () => {
    fetchPaymentVerificationQueue
      .mockResolvedValueOnce([payment])
      .mockRejectedValueOnce(new Error('Payment service temporarily unavailable'));

    render(<AdminPaymentsPage />);

    expect(await screen.findByText('REF-001')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry payments' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Payment service temporarily unavailable',
    );
    expect(screen.getByText('REF-001')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain(
      'Showing the last successfully loaded results.',
    );
    expect(screen.queryByText('No payments found in this view.')).toBeNull();
  });

  it('allows a verification-only user to access the payment queue without payments read permission', async () => {
    perms.splice(0, perms.length, 'admin:payments:verify');

    render(<AdminPaymentsPage />);

    expect(await screen.findByText('REF-001')).toBeTruthy();
    expect(screen.queryByText(/Access denied/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Verification Queue' })).toBeTruthy();
  });

  it('does not render a false empty state after an initial read failure', async () => {
    fetchPaymentVerificationQueue
      .mockRejectedValueOnce(new Error('Payment service unavailable'))
      .mockResolvedValueOnce([]);

    render(<AdminPaymentsPage />);

    expect((await screen.findByRole('alert')).textContent).toContain('Payment service unavailable');
    expect(screen.queryByText('No payments found in this view.')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Retry payments' }));
    expect(await screen.findByText('No payments found in this view.')).toBeTruthy();
  });

  it('records evidence for an externally completed manual refund without moving funds', async () => {
    const approvedRefund = {
      id: 'refund-approved-1',
      paymentRecordId: 'payment-1',
      orderId: 'order-12345678',
      amountMinor: 12500,
      currency: 'SAR',
      status: 'APPROVED',
      reason: 'CUSTOMER_REQUEST',
      requestedBy: 'buyer-1',
      approvedBy: 'admin-1',
      createdAt: '2026-12-25T10:00:00.000Z',
    };
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    fetchApprovedRefunds.mockReset().mockResolvedValueOnce([approvedRefund]).mockResolvedValueOnce([]);
    render(<AdminPaymentsPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Approved — Manual Completion' }));
    const evidence = await screen.findByLabelText('Completion evidence for refund refund-approved-1');
    fireEvent.change(evidence, { target: { value: 'Bank transfer TXN-2026-123 completed 2026-12-25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record completion' }));

    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('This does not transfer money'));
    expect(completeManualRefund).toHaveBeenCalledWith(
      'refund-approved-1',
      'Bank transfer TXN-2026-123 completed 2026-12-25',
    );
    expect(await screen.findByText('No approved refunds awaiting manual completion.')).toBeTruthy();
    expect(await screen.findByText('Manual refund completion evidence recorded. No funds were moved by this action.')).toBeTruthy();
  });


  it('keeps manual completion unavailable to Finance while allowing approved-queue read access', async () => {
    mockState.currentRole = 'FINANCE';
    perms.splice(0, perms.length, 'admin:refunds:read');
    const approvedRefund = {
      id: 'refund-approved-finance',
      paymentRecordId: 'payment-2',
      orderId: 'order-87654321',
      amountMinor: 5000,
      currency: 'SAR',
      status: 'APPROVED',
      reason: 'CUSTOMER_REQUEST',
      requestedBy: 'buyer-2',
      approvedBy: 'admin-1',
      createdAt: '2026-12-25T10:00:00.000Z',
    };
    fetchApprovedRefunds.mockReset().mockResolvedValue([approvedRefund]);
    render(<AdminPaymentsPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Approved — Manual Completion' }));
    expect(await screen.findByText('order-87')).toBeTruthy();
    expect(screen.getByText('Platform staff only')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Record completion' })).toBeNull();
  });


  it('allows Finance to read refund requests but not approve them', async () => {
    mockState.currentRole = 'FINANCE';
    perms.splice(0, perms.length, 'admin:refunds:read');
    fetchRequestedRefunds.mockReset().mockResolvedValue([{
      id: 'refund-requested-finance',
      paymentRecordId: 'payment-3',
      orderId: 'order-11223344',
      amountMinor: 7200,
      currency: 'SAR',
      status: 'REQUESTED',
      reason: 'CUSTOMER_REQUEST',
      requestedBy: 'buyer-3',
      approvedBy: null,
      createdAt: '2026-12-25T10:00:00.000Z',
    }]);
    render(<AdminPaymentsPage />);

    expect(await screen.findByText('order-11')).toBeTruthy();
    expect(screen.getByText('Platform staff only')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Approve refund' })).toBeNull();
  });

});
