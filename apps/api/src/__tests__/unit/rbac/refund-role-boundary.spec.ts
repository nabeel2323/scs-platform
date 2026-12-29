import { describe, expect, it } from 'vitest';
import { canRoleReceivePermission } from '../../../common/database/rbac-seed.data';

describe('refund role permission boundary', () => {
  it('allows Finance to read refunds but not receive admin-only refund approval', () => {
    expect(canRoleReceivePermission('FINANCE', 'admin:refunds:read')).toBe(true);
    expect(canRoleReceivePermission('FINANCE', 'admin:refunds:approve')).toBe(false);
    expect(canRoleReceivePermission('ADMIN', 'admin:refunds:approve')).toBe(true);
    expect(canRoleReceivePermission('SUPER_ADMIN', 'admin:refunds:approve')).toBe(true);
  });
});
