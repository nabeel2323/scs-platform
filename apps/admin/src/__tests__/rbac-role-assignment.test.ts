import { describe, expect, it } from 'vitest';
import {
  canAssignAdminRole,
  canAssignAdminRoleToOrg,
  canRemoveAdminRoleMembership,
} from '../lib/rbac';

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

  it('requires target-organization membership or admin:roles:write for tenant role assignment', () => {
    const actor = {
      roles: ['ADMIN'],
      perms: ['admin:users:write', 'catalog:products:write'],
      orgIds: ['org-1'],
      isMerchant: false,
    };
    const role = { key: 'MERCHANT_STAFF', permissions: ['catalog:products:write'] };
    expect(canAssignAdminRoleToOrg(role, actor, 'org-1')).toBe(true);
    expect(canAssignAdminRoleToOrg(role, actor, 'org-2')).toBe(false);
    expect(canAssignAdminRoleToOrg(
      role,
      { ...actor, perms: [...actor.perms, 'admin:roles:write'] },
      'org-2',
    )).toBe(true);
  });

  it('matches API authorization for removing tenant and platform memberships', () => {
    const actor = {
      roles: ['ADMIN'],
      perms: ['admin:users:write'],
      orgIds: ['org-1'],
      isMerchant: false,
    };
    expect(canRemoveAdminRoleMembership({ orgId: 'org-1', roleKey: 'MERCHANT_STAFF' }, actor)).toBe(true);
    expect(canRemoveAdminRoleMembership({ orgId: 'org-2', roleKey: 'MERCHANT_STAFF' }, actor)).toBe(false);
    expect(canRemoveAdminRoleMembership({ orgId: 'org-2', roleKey: 'ADMIN' }, actor)).toBe(false);
    expect(canRemoveAdminRoleMembership(
      { orgId: 'org-2', roleKey: 'ADMIN' },
      { ...actor, perms: ['admin:roles:write'] },
    )).toBe(true);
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
