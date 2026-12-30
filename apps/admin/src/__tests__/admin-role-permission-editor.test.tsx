import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { fetchRoleDetail, fetchPermissions, updateRolePermissions, pathname } = vi.hoisted(() => ({
  fetchRoleDetail: vi.fn(),
  fetchPermissions: vi.fn(),
  updateRolePermissions: vi.fn(),
  pathname: { value: '/en/roles/role-1' },
}));

vi.mock('next/navigation', () => ({ useParams: () => ({ id: 'role-1' }), usePathname: () => pathname.value }));
vi.mock('../lib/api', () => ({
  fetchRoleDetail: (...args: unknown[]) => fetchRoleDetail(...args),
  fetchPermissions: (...args: unknown[]) => fetchPermissions(...args),
  updateRolePermissions: (...args: unknown[]) => updateRolePermissions(...args),
}));
vi.mock('../hooks/useRequirePerms', () => ({
  useRequirePerms: () => ({ hasAccess: true }),
}));
vi.mock('../components/detail', () => ({
  AdminLoadingSkeleton: () => <div role="status">Loading</div>,
  AdminErrorState: ({ title, message, onRetry }: { title: string; message: string; onRetry: () => void }) => (
    <div role="alert">{title}: {message}<button onClick={onRetry}>Retry</button></div>
  ),
}));

import RoleDetailPage from '../app/roles/[id]/page';

describe('admin role permission editor', () => {
  beforeEach(() => {
    fetchRoleDetail.mockReset();
    fetchPermissions.mockReset();
    updateRolePermissions.mockReset();
    pathname.value = '/en/roles/role-1';
    fetchRoleDetail.mockResolvedValue({
      id: 'role-1',
      key: 'MERCHANT_STAFF',
      name: 'Merchant Staff',
      permissions: ['catalog:products:read'],
      permissionIds: ['permission-1'],
      memberCount: 2,
    });
    fetchPermissions.mockResolvedValue({
      total: 2,
      actorPermissions: ['admin:roles:write', 'catalog:products:read', 'catalog:products:write'],
      actorRoleKeys: ['ADMIN'],
      actorOrgIds: ['org-1'],
      actorIsMerchant: false,
      domains: [{
        domain: 'catalog',
        permissions: [
          { id: 'permission-1', key: 'catalog:products:read', description: 'Read products', scope: 'TENANT' },
          { id: 'permission-2', key: 'catalog:products:write', description: 'Write products', scope: 'TENANT' },
        ],
      }],
    });
    updateRolePermissions.mockResolvedValue({ id: 'role-1', key: 'MERCHANT_STAFF', name: 'Merchant Staff', permissions: [], permissionIds: [] });
  });
  afterEach(() => cleanup());

  it('renders Arabic role controls and RTL direction on the Arabic route', async () => {
    pathname.value = '/ar/roles/role-1';
    render(<RoleDetailPage />);
    expect(await screen.findByRole('button', { name: 'حفظ الصلاحيات' })).toBeTruthy();
    expect(screen.getByText('تعيينات الصلاحيات')).toBeTruthy();
    expect(document.querySelector('[dir="rtl"]')).toBeTruthy();
  });

  it('loads the full catalogue and submits database permission IDs, not permission keys', async () => {
    render(<RoleDetailPage />);

    const writePermission = await screen.findByRole('checkbox', { name: /catalog:products:write/ });
    fireEvent.click(writePermission);
    fireEvent.click(screen.getByRole('button', { name: 'Save Permissions' }));

    await waitFor(() => expect(updateRolePermissions).toHaveBeenCalledWith(
      'role-1',
      ['permission-1', 'permission-2'],
    ));
  });

  it('does not allow the Finance role to receive the admin-only refund approval permission', async () => {
    fetchRoleDetail.mockResolvedValue({
      id: 'role-1', key: 'FINANCE', name: 'Finance Approver', permissions: [], permissionIds: [], memberCount: 1,
    });
    fetchPermissions.mockResolvedValue({
      total: 1,
      actorPermissions: ['admin:roles:write', 'admin:refunds:approve'],
      actorRoleKeys: ['ADMIN'],
      actorOrgIds: [],
      actorIsMerchant: false,
      domains: [{ domain: 'payments', permissions: [
        { id: 'refund-approve', key: 'admin:refunds:approve', description: 'Approve refunds', scope: 'PLATFORM' },
      ] }],
    });

    render(<RoleDetailPage />);
    const permission = await screen.findByRole('checkbox', { name: /admin:refunds:approve/ });
    expect(permission).toHaveProperty('disabled', true);
  });

  it('allows clearing every permission from a role', async () => {
    render(<RoleDetailPage />);

    const readPermission = await screen.findByRole('checkbox', { name: /catalog:products:read/ });
    fireEvent.click(readPermission);
    fireEvent.click(screen.getByRole('button', { name: 'Save Permissions' }));

    await waitFor(() => expect(updateRolePermissions).toHaveBeenCalledWith('role-1', []));
  });
});
