import { describe, expect, it } from 'vitest';
import { canManageStoreMembers } from '../lib/merchant-store-permissions';

const members = [
  { userId: 'owner', role: 'OWNER' },
  { userId: 'admin', role: 'ADMIN' },
  { userId: 'staff', role: 'MEMBER' },
];

describe('store member management affordances', () => {
  it('allows only store OWNER/ADMIN members with the API permission', () => {
    expect(canManageStoreMembers({ id: 'owner', role: 'MERCHANT_OWNER', perms: ['merchant:products:write'] }, members)).toBe(true);
    expect(canManageStoreMembers({ id: 'admin', role: 'MERCHANT_STAFF', perms: ['merchant:products:write'] }, members)).toBe(true);
    expect(canManageStoreMembers({ id: 'staff', role: 'MERCHANT_STAFF', perms: ['merchant:products:write'] }, members)).toBe(false);
  });

  it('honors the same platform bypass roles as the API', () => {
    expect(canManageStoreMembers({ id: 'platform', role: 'ADMIN', perms: [] }, members)).toBe(true);
    expect(canManageStoreMembers({ id: 'platform', role: 'FINANCE', perms: ['merchant:products:write'] }, members)).toBe(false);
  });
});
