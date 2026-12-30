import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { adminRequest, route } = vi.hoisted(() => ({
  adminRequest: vi.fn(),
  route: { pathname: '/en/commission' },
}));

vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));

vi.mock('../lib/api', () => ({ adminRequest: (...args: unknown[]) => adminRequest(...args) }));
vi.mock('../hooks/useRequirePerms', () => ({
  useRequirePerms: () => ({ hasAccess: true, missingPerms: [] }),
  AccessDenied: () => <div>Access denied</div>,
}));
vi.mock('@scs/ui-kit', () => ({
  PageHeader: ({ title }: { title: string }) => (
    <header>
      <h1>{title}</h1>
    </header>
  ),
  Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  colors: {},
  radii: {},
  typeScale: {},
}));

import CommissionPage from '../app/commission/page';

describe('admin commission reversal read recovery', () => {
  beforeEach(() => {
    route.pathname = '/en/commission';
    adminRequest.mockReset();
    adminRequest.mockResolvedValue([]);
  });
  afterEach(() => cleanup());

  it('renders Arabic commission labels and RTL metadata from the route locale', async () => {
    route.pathname = '/ar/commission';

    render(<CommissionPage />);

    expect(await screen.findByRole('heading', { name: 'متابعة العمولات' })).toBeTruthy();
    expect(document.querySelector('main[lang="ar"][dir="rtl"]')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'تحديث' })).toBeTruthy();
    expect(screen.getByText('لم يتم العثور على أي عمليات عكس للعمولات.')).toBeTruthy();
  });

  it('does not show an empty reversal state after a failed read and retries', async () => {
    adminRequest
      .mockRejectedValueOnce(new Error('Commission service unavailable'))
      .mockResolvedValueOnce([]);

    render(<CommissionPage />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Commission service unavailable',
    );
    expect(screen.queryByText('No commission reversals found.')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Retry commission reversals' }));
    expect(await screen.findByText('No commission reversals found.')).toBeTruthy();
    expect(adminRequest).toHaveBeenCalledTimes(2);
  });
});
