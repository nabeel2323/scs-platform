import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import ManagementPage from '../components/ManagementPage';
import { adminRequest } from '../lib/api';

const navigation = vi.hoisted(() => ({
  query: '',
  replace: vi.fn(),
  allowed: true,
  allowedPermissions: null as string[] | null,
  requiredPerms: [] as string[],
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: navigation.replace }),
  usePathname: () => '/ar/users',
  useSearchParams: () => new URLSearchParams(navigation.query),
  useParams: () => ({ id: 'user-1' }),
}));

vi.mock('../lib/api', () => ({
  adminRequest: vi.fn(),
  fetchDisputeEvents: vi.fn(),
  fetchAdminUserDetail: vi.fn(),
  fetchPermissions: vi.fn(),
  fetchAdminOrganizationDetail: vi.fn(),
  fetchAdminOrderDetail: vi.fn(),
  fetchCategoryContents: vi.fn(),
  fetchRoleDetail: vi.fn(),
  fetchProductTypeSchema: vi.fn(),
  fetchAttributes: vi.fn(),
  moderateAdminProduct: vi.fn(),
  fetchAdminPayments: vi.fn(),
  fetchPaymentVerificationQueue: vi.fn(),
  fetchStalePayments: vi.fn(),
  verifyPayment: vi.fn(),
  fetchAdminSettlements: vi.fn(),
  markSettlementPaid: vi.fn(),
}));

vi.mock('../hooks/useRequirePerms', () => ({
  useRequirePerms: (requiredPerms: string[]) => {
    navigation.requiredPerms = requiredPerms;
    const hasAccess =
      navigation.allowed &&
      (navigation.allowedPermissions === null ||
        requiredPerms.every((permission) => navigation.allowedPermissions!.includes(permission)));
    return {
      hasAccess,
      missingPerms: hasAccess
        ? []
        : requiredPerms.filter(
            (permission) => !navigation.allowedPermissions?.includes(permission),
          ),
    };
  },
  AccessDenied: () => <p>Access Denied</p>,
}));

beforeEach(() => {
  vi.clearAllMocks();
  navigation.query = '';
  navigation.allowed = true;
  navigation.allowedPermissions = null;
  navigation.requiredPerms = [];
});

afterEach(() => {
  cleanup();
});

describe('Admin management localization', () => {
  it('renders the shared Users table, labels, actions and pagination in Arabic RTL', async () => {
    vi.mocked(adminRequest).mockResolvedValue({
      data: [
        {
          id: 'user-ar-1',
          fullName: 'مستخدم تجريبي',
          email: 'user@example.test',
          status: 'ACTIVE',
          locale: 'ar',
          createdAt: '2026-12-01T10:00:00.000Z',
          updatedAt: '2026-12-02T10:00:00.000Z',
        },
      ],
      total: 1,
      limit: 25,
      offset: 0,
    } as never);

    render(<ManagementPage entity="users" />);

    expect(await screen.findByText('إدارة المستخدمين')).toBeTruthy();
    expect(screen.getByLabelText('بحث')).toBeTruthy();
    expect(screen.getByRole('option', { name: 'الاسم الكامل' })).toBeTruthy();
    expect(await screen.findByText('البريد الإلكتروني')).toBeTruthy();
    expect(await screen.findByRole('link', { name: 'عرض مستخدم تجريبي' })).toBeTruthy();
    const pagination = screen.getByRole('navigation', {
      name: 'التنقل بين صفحات الجدول',
    });
    expect(pagination.textContent).toContain('عرض');
    expect(pagination.textContent).toContain('من');
    expect(document.querySelector('.shell')?.getAttribute('dir')).toBe('rtl');
  });
});
