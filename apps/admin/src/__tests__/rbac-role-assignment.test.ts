import { describe, expect, it } from 'vitest';
import { canAssignAdminRole } from '../lib/rbac';

describe('admin role assignment affordances', () => {
  it('allows tenant roles but prevents merchants from selecting platform roles', () => {
    const merchant = { role: 'MERCHANT_OWNER', perms: ['admin:roles:write'] };
    expect(canAssignAdminRole({ key: 'MERCHANT_STAFF', permissions: [] }, merchant)).toBe(true);
    expect(canAssignAdminRole({ key: 'FINANCE', permissions: ['finance:approvals:read'] }, merchant)).toBe(false);
  });

  it('requires every target permission for tenant role assignment too', () => {
    const limitedAdmin = { role: 'ADMIN', perms: ['admin:roles:write', 'merchant:stores:read'] };
    expect(canAssignAdminRole({ key: 'MERCHANT_STAFF', permissions: ['merchant:products:write'] }, limitedAdmin)).toBe(false);
    expect(canAssignAdminRole({ key: 'MERCHANT_STAFF', permissions: ['merchant:stores:read'] }, limitedAdmin)).toBe(true);
  });

  it('requires role-write and every target permission for platform role assignment', () => {
    const admin = { role: 'ADMIN', perms: ['admin:roles:write', 'admin:users:read'] };
    expect(canAssignAdminRole({ key: 'ADMIN', permissions: ['admin:users:read'] }, admin)).toBe(true);
    expect(canAssignAdminRole({ key: 'FINANCE', permissions: ['finance:approvals:read'] }, admin)).toBe(false);
    expect(canAssignAdminRole({ key: 'SUPER_ADMIN', permissions: [] }, admin)).toBe(false);
  });

  it('uses the effective active-role set when checking platform-role assignment', () => {
    const multiRoleMerchant = {
      roles: ['ADMIN', 'MERCHANT_STAFF'],
      isMerchant: true,
      perms: ['admin:roles:write', 'finance:approvals:read'],
    };
    expect(canAssignAdminRole(
      { key: 'FINANCE', permissions: ['finance:approvals:read'] },
      multiRoleMerchant,
    )).toBe(false);
  });

  it('allows SUPER_ADMIN to assign a platform role when the permission set is held', () => {
    const superAdmin = { role: 'SUPER_ADMIN', perms: ['admin:roles:write', 'finance:approvals:read'] };
    expect(canAssignAdminRole({ key: 'FINANCE', permissions: ['finance:approvals:read'] }, superAdmin)).toBe(true);
    expect(canAssignAdminRole({ key: 'SUPER_ADMIN', permissions: [] }, superAdmin)).toBe(true);
  });
});
