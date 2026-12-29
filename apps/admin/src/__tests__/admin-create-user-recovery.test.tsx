import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { createUser, fetchAdminOrganizations, fetchRoles, fetchPermissions, pathname } = vi.hoisted(() => ({
  createUser: vi.fn(),
  fetchAdminOrganizations: vi.fn(),
  fetchRoles: vi.fn(),
  fetchPermissions: vi.fn(),
  pathname: { value: '/en' },
}));

vi.mock('next/navigation', () => ({ usePathname: () => pathname.value }));

vi.mock('../lib/api', () => ({
  createUser: (...args: unknown[]) => createUser(...args),
  fetchAdminOrganizations: (...args: unknown[]) => fetchAdminOrganizations(...args),
  fetchRoles: (...args: unknown[]) => fetchRoles(...args),
  fetchPermissions: (...args: unknown[]) => fetchPermissions(...args),
}));
vi.mock('../hooks/useRequirePerms', () => ({
  useRequirePerms: () => ({ hasAccess: true }),
}));
vi.mock('../components/RecordFields', () => ({
  ErrorNotice: ({ message, retry }: { message?: string; retry?: () => void }) =>
    message ? (
      <div role="alert">
        {message}
        {retry ? (
          <button type="button" onClick={retry}>
            Retry lookup
          </button>
        ) : null}
      </div>
    ) : null,
}));

import { CreateUserForm } from '../components/CreateUserForm';

const organizations = [{ id: 'org-1', name: 'North Wholesale', type: 'WHOLESALER' }];
const roles = [
  {
    id: 'role-1',
    key: 'MERCHANT_ADMIN',
    name: 'Merchant Admin',
    permissions: ['merchant:orders:read'],
  },
];

describe('admin create user form', () => {
  beforeEach(() => {
    pathname.value = '/en';
    createUser.mockReset();
    fetchAdminOrganizations.mockReset();
    fetchRoles.mockReset();
    fetchPermissions.mockReset();
    fetchPermissions.mockResolvedValue({
      domains: [],
      total: 0,
      actorPermissions: ['merchant:orders:read'],
      actorRoleKeys: ['ADMIN'],
      actorOrgIds: ['org-1'],
      actorIsMerchant: false,
    });
    createUser.mockResolvedValue({ id: 'user-1', email: 'jane@example.com', status: 'ACTIVE' });
    fetchAdminOrganizations.mockResolvedValue(organizations);
    fetchRoles.mockResolvedValue(roles);
  });
  afterEach(() => cleanup());

  it('recovers organization and role lookups independently and allows optional phone', async () => {
    fetchAdminOrganizations
      .mockRejectedValueOnce(new Error('Organization directory unavailable'))
      .mockResolvedValueOnce(organizations);
    fetchRoles
      .mockRejectedValueOnce(new Error('Role directory unavailable'))
      .mockResolvedValueOnce(roles);
    const onDone = vi.fn();

    render(<CreateUserForm onCancel={vi.fn()} onDone={onDone} />);

    expect(await screen.findByText('Organization directory unavailable')).toBeTruthy();
    expect(await screen.findByText('Role directory unavailable')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Retry lookup' })[0]!);
    expect(
      await screen.findByRole('option', { name: 'North Wholesale (WHOLESALER)' }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Retry lookup' }));
    expect(
      await screen.findByRole('option', { name: 'MERCHANT_ADMIN — Merchant Admin' }),
    ).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('Jane Doe'), { target: { value: 'Jane Doe' } });
    fireEvent.change(screen.getByPlaceholderText('jane@example.com'), {
      target: { value: 'jane@example.com' },
    });
    expect((screen.getByLabelText('Phone (optional)') as HTMLInputElement).required).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Create User' }));

    await waitFor(() =>
      expect(createUser).toHaveBeenCalledWith(
        expect.objectContaining({
          fullName: 'Jane Doe',
          email: 'jane@example.com',
          phone: undefined,
          locale: 'ar',
          orgId: undefined,
          roleId: undefined,
        }),
      ),
    );
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  });

  it('requires organization and role to be selected together', async () => {
    render(<CreateUserForm onCancel={vi.fn()} onDone={vi.fn()} />);

    expect((screen.getByLabelText('Locale') as HTMLSelectElement).value).toBe('ar');
    expect(screen.getAllByRole('option', { name: /English|Arabic/ })).toHaveLength(2);
    fireEvent.change(await screen.findByLabelText('Organization'), { target: { value: 'org-1' } });
    expect(
      (screen.getByRole('button', { name: 'Create User' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(createUser).not.toHaveBeenCalled();
  });
  it('renders the create-user form in Arabic with Arabic selected as the new account locale', async () => {
    pathname.value = '/ar';
    render(<CreateUserForm onCancel={vi.fn()} onDone={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'إنشاء مستخدم' })).toBeTruthy();
    expect(screen.getByLabelText(/الاسم الكامل/)).toBeTruthy();
    expect(screen.getByLabelText(/البريد الإلكتروني/)).toBeTruthy();
    expect((screen.getByLabelText('اللغة') as HTMLSelectElement).value).toBe('ar');
    expect(document.querySelector('form[dir="rtl"][lang="ar"]')).toBeTruthy();
  });

});
