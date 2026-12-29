import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const navigation = vi.hoisted(() => ({ pathname: '/en/products' }));

vi.mock('next/navigation', () => ({ usePathname: () => navigation.pathname }));

const mocks = vi.hoisted(() => ({
  adminRequest: vi.fn(),
  moderateAdminProduct: vi.fn(),
}));

vi.mock('../hooks/useRequirePerms', () => ({
  useRequirePerms: () => ({ hasAccess: true, missingPerms: [] }),
  AccessDenied: () => null,
}));

vi.mock('../lib/api', () => ({
  adminRequest: mocks.adminRequest,
  moderateAdminProduct: mocks.moderateAdminProduct,
}));

import { ProductModerationActions } from '../components/ProductDetails';

describe('Admin product moderation UI — P11 workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    navigation.pathname = '/en/products';
    mocks.adminRequest.mockResolvedValue({});
    mocks.moderateAdminProduct.mockResolvedValue({});
  });

  it('starts review only for SUBMITTED products', async () => {
    const onDone = vi.fn();
    render(<ProductModerationActions id="product-1" status="SUBMITTED" updatedAt="2026-12-04T10:00:00.000Z" onDone={onDone} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start review' }));
    await waitFor(() => expect(mocks.adminRequest).toHaveBeenCalledWith(
      'admin/products/product-1/start-review',
      expect.objectContaining({ method: 'POST' }),
    ));
    expect(onDone).toHaveBeenCalledWith('UNDER_REVIEW');
  });

  it('approves UNDER_REVIEW products through the P11 endpoint', async () => {
    const onDone = vi.fn();
    render(<ProductModerationActions id="product-2" status="UNDER_REVIEW" updatedAt="2026-12-04T10:00:00.000Z" onDone={onDone} />);
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(mocks.adminRequest).toHaveBeenCalledWith(
      'admin/products/product-2/p11-moderate',
      expect.objectContaining({ method: 'POST' }),
    ));
    expect(onDone).toHaveBeenCalledWith('APPROVED');
  });

  it('requires a rejection reason before calling the P11 endpoint', async () => {
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue('Missing required specification');
    const onDone = vi.fn();
    render(<ProductModerationActions id="product-3" status="UNDER_REVIEW" updatedAt="2026-12-04T10:00:00.000Z" onDone={onDone} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(mocks.adminRequest).toHaveBeenCalledOnce());
    const [, init] = mocks.adminRequest.mock.calls[0]!;
    expect(JSON.parse(init.body as string)).toMatchObject({
      decision: 'REJECTED',
      reason: 'Missing required specification',
    });
    expect(onDone).toHaveBeenCalledWith('REJECTED');
    prompt.mockRestore();
  });


  it('renders Arabic moderation actions with RTL direction and localized rejection prompt', async () => {
    navigation.pathname = '/ar/products';
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue('بيانات ناقصة');
    render(<ProductModerationActions id="product-ar" status="UNDER_REVIEW" onDone={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'اعتماد' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'رفض' })).toBeTruthy();
    expect(document.querySelector('[dir="rtl"][lang="ar"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'رفض' }));
    await waitFor(() => expect(prompt).toHaveBeenCalledWith('أدخل سبب رفض هذا المنتج:'));
    prompt.mockRestore();
  });

  it('does not expose approval or rejection for DRAFT products', () => {
    render(<ProductModerationActions id="product-4" status="DRAFT" onDone={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull();
  });
});
