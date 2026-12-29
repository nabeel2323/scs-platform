import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const navigation = vi.hoisted(() => ({ pathname: '/ar/users' }));
const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  adminRequest: vi.fn(),
  useAdminResource: vi.fn(),
}));

vi.mock('next/navigation', () => ({ usePathname: () => navigation.pathname }));
vi.mock('../lib/auth', () => ({ getUser: () => mocks.getUser() }));
vi.mock('../lib/api', () => ({
  adminRequest: (...args: unknown[]) => mocks.adminRequest(...args),
}));
vi.mock('../hooks/useRequirePerms', () => ({
  useRequirePerms: () => ({ hasAccess: true }),
}));
vi.mock('../hooks/useAdminTable', () => ({
  useAdminResource: (...args: unknown[]) => mocks.useAdminResource(...args),
}));
vi.mock('../components/RecordFields', () => ({
  ErrorNotice: ({ message }: { message?: string }) =>
    message ? <div role="alert">{message}</div> : null,
  RecordFields: () => null,
  textValue: (value: unknown) => String(value ?? '—'),
}));

import {
  BrandEditor,
  CategoryEditor,
  DisputeActions,
  OfferGovernanceActions,
  UserMemberships,
  UserStatusActions,
} from '../components/EntityActions';

describe('Admin entity action localization', () => {
  beforeEach(() => {
    navigation.pathname = '/ar/users';
    mocks.getUser.mockReturnValue({ id: 'admin-1' });
    mocks.adminRequest.mockResolvedValue({});
    mocks.useAdminResource.mockImplementation((url: string | null) => {
      if (url === 'admin/roles') {
        return {
          data: [{ id: 'role-1', key: 'ORG_ADMIN', name: 'Org Admin', permissions: [] }],
          loading: false,
          error: null,
          reload: vi.fn(),
        };
      }
      if (url === 'admin/organizations') {
        return {
          data: [{ id: 'org-1', name: 'North Wholesale', type: 'WHOLESALER' }],
          loading: false,
          error: null,
          reload: vi.fn(),
        };
      }
      if (url === 'admin/permissions') {
        return {
          data: {
            actorPermissions: [],
            actorRoleKeys: [],
            actorIsMerchant: false,
            actorOrgIds: [],
          },
          loading: false,
          error: null,
          reload: vi.fn(),
        };
      }
      return {
        data: { data: [], total: 0 },
        loading: false,
        error: null,
        reload: vi.fn(),
      };
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('localizes user status actions and confirmation while preserving the status endpoint', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(
      <UserStatusActions
        record={{ id: 'user-2', status: 'ACTIVE' }}
        onDone={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'إيقاف' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'إلغاء التنشيط' })).toBeTruthy();
    expect(document.querySelector('[dir="rtl"][lang="ar"]')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'إيقاف' }));
    expect(confirm).toHaveBeenCalledWith(
      'هل تريد إيقاف هذا المستخدم؟ سيتأثر وصوله إلى النظام.',
    );
    await waitFor(() =>
      expect(mocks.adminRequest).toHaveBeenCalledWith(
        'admin/users/user-2',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ status: 'SUSPENDED' }),
        }),
      ),
    );
  });

  it('localizes membership controls without bypassing role assignment gates', () => {
    render(
      <UserMemberships
        record={{ id: 'user-2', organizations: [] }}
        onDone={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'عضويات المؤسسات (0)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'تعيين دور' }));
    expect(screen.getByLabelText('المؤسسة')).toBeTruthy();
    expect(screen.getByLabelText('الدور')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'إلغاء' })).toBeTruthy();
  });

  it('localizes dispute resolution templates and preserves resolution codes', () => {
    render(
      <DisputeActions
        record={{ id: 'dispute-1', status: 'OPEN' }}
        onDone={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'حل النزاع' })).toBeTruthy();
    expect(screen.getByLabelText('قالب القرار')).toBeTruthy();
    expect(screen.getByRole('option', { name: 'استرداد كامل للمشتري' })).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'إرسال القرار' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('localizes category and brand forms and applies RTL metadata', () => {
    const { rerender } = render(
      <CategoryEditor onDone={vi.fn()} onCancel={vi.fn()} />,
    );

    expect(screen.getByLabelText('الاسم (بالإنجليزية)')).toBeTruthy();
    expect(screen.getByLabelText('الاسم (بالعربية)')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'الفئة الرئيسية' })).toBeTruthy();
    expect(document.querySelector('form[dir="rtl"][lang="ar"]')).toBeTruthy();

    rerender(<BrandEditor onDone={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByLabelText('رابط الشعار')).toBeTruthy();
    expect(screen.getByLabelText('الوصف')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'حفظ العلامة التجارية' })).toBeTruthy();
    expect(document.querySelector('form[dir="rtl"][lang="ar"]')).toBeTruthy();
  });

  it('localizes offer governance controls and confirmation text', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(
      <OfferGovernanceActions
        record={{ id: 'offer-1', status: 'PROPOSED' }}
        onDone={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'اعتماد العرض' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'رفض العرض' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'اعتماد العرض' }));
    expect(confirm).toHaveBeenCalledWith(
      'هل تريد اعتماد هذا العرض؟ سيصبح نشطاً ومرئياً للمشترين.',
    );
    await waitFor(() =>
      expect(mocks.adminRequest).toHaveBeenCalledWith(
        'admin/offers/offer-1/approve',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
  });

  it('uses English labels and LTR metadata on English routes', () => {
    navigation.pathname = '/en/disputes';
    render(
      <DisputeActions
        record={{ id: 'dispute-2', status: 'OPEN' }}
        onDone={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Resolve dispute' })).toBeTruthy();
    expect(document.querySelector('form[dir="ltr"][lang="en"]')).toBeTruthy();
  });
});
