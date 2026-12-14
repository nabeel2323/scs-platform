import { describe, expect, it } from 'vitest';
import type { Store } from '../lib/api';
import { filterStoresByAccess, isStoreAccessDenied, pickStore } from '../lib/merchant-store';
import {
  canManageStoreMembers,
  canModifyStoreMember,
  getAssignableStoreMemberRoles,
  getChangeableStoreMemberRoles,
} from '../lib/merchant-store-permissions';

const members = [
  { userId: 'owner', role: 'OWNER', status: 'ACTIVE' },
  { userId: 'admin', role: 'ADMIN', status: 'ACTIVE' },
  { userId: 'staff', role: 'MEMBER', status: 'ACTIVE' },
  { userId: 'inactive-owner', role: 'OWNER', status: 'INACTIVE' },
];

describe('store member management affordances', () => {
  it('allows only store OWNER/ADMIN members with the API permission', () => {
    expect(canManageStoreMembers({ id: 'owner', role: 'MERCHANT_OWNER', perms: ['merchant:products:write'] }, members)).toBe(true);
    expect(canManageStoreMembers({ id: 'admin', role: 'MERCHANT_STAFF', perms: ['merchant:products:write'] }, members)).toBe(true);
    expect(canManageStoreMembers({ id: 'staff', role: 'MERCHANT_STAFF', perms: ['merchant:products:write'] }, members)).toBe(false);
    expect(canManageStoreMembers({ id: 'inactive-owner', role: 'MERCHANT_OWNER', perms: ['merchant:products:write'] }, members)).toBe(false);
  });

  it('requires the same write permission alternatives as the API for platform managers', () => {
    expect(canManageStoreMembers(
      { id: 'platform-admin', role: 'ADMIN', perms: ['merchant:stores:write'] },
      members,
    )).toBe(true);
    expect(canManageStoreMembers(
      { id: 'platform-admin', role: 'ADMIN', perms: ['admin:users:write'] },
      members,
    )).toBe(false);
  });

  it('matches the API store ADMIN role matrix and prevents owner escalation', () => {
    const actor = { id: 'admin', role: 'MERCHANT_STAFF', perms: ['merchant:products:write'] };
    expect(getAssignableStoreMemberRoles(actor, members)).toEqual(['MEMBER']);
    expect(canModifyStoreMember(actor, members, 'new-user', 'add', 'MEMBER')).toBe(true);
    expect(canModifyStoreMember(actor, members, 'new-user', 'add', 'OWNER')).toBe(false);
    expect(getChangeableStoreMemberRoles(actor, members, 'staff')).toEqual(['ADMIN']);
    expect(canModifyStoreMember(actor, members, 'staff', 'role_change', 'OWNER')).toBe(false);
    expect(canModifyStoreMember(actor, members, 'owner', 'remove')).toBe(false);
    expect(canModifyStoreMember(actor, members, 'admin', 'deactivate')).toBe(true);
    const withPeerAdmin = [...members, { userId: 'admin-2', role: 'ADMIN', status: 'ACTIVE' }];
    expect(canModifyStoreMember(actor, withPeerAdmin, 'admin-2', 'deactivate')).toBe(false);
  });

  it('allows a store OWNER to assign and manage all store roles except self role changes', () => {
    const actor = { id: 'owner', role: 'MERCHANT_OWNER', perms: ['merchant:products:write'] };
    expect(getAssignableStoreMemberRoles(actor, members)).toEqual(['OWNER', 'ADMIN', 'MEMBER']);
    expect(getChangeableStoreMemberRoles(actor, members, 'staff')).toEqual(['OWNER', 'ADMIN']);
    expect(canModifyStoreMember(actor, members, 'owner', 'role_change', 'ADMIN')).toBe(false);
  });

  it('honors the same platform bypass roles as the API', () => {
    expect(canManageStoreMembers({ id: 'platform', role: 'ADMIN', perms: ['merchant:stores:write'] }, members)).toBe(true);
    expect(canManageStoreMembers({ id: 'platform', role: 'FINANCE', perms: ['merchant:products:write'] }, members)).toBe(false);
  });
});


describe('active organization store resolution', () => {
  const stores = [
    { id: 'store-a', orgId: 'org-a' },
    { id: 'store-b', orgId: 'org-b' },
    { id: 'store-a2', orgId: 'org-a' },
  ] as unknown as Store[];

  it('selects only a store belonging to the active organization', () => {
    expect(pickStore(stores, 'org-b')?.id).toBe('store-b');
  });

  it('never falls back to another organization when the active organization has no stores', () => {
    expect(pickStore(stores, 'org-missing')).toBeUndefined();
  });

  it('preserves the default behavior when no active organization is supplied', () => {
    expect(pickStore(stores)?.id).toBe('store-a');
  });
});


describe('page-specific store access filtering', () => {
  const stores = [
    { id: 'member-store', orgId: 'org-a' },
    { id: 'non-member-store', orgId: 'org-a' },
  ] as unknown as Store[];

  it('keeps only stores whose page-specific read probe succeeds', async () => {
    const accessible = await filterStoresByAccess(stores, async (store) => store.id === 'member-store');
    expect(accessible.map((store) => store.id)).toEqual(['member-store']);
  });

  it('does not silently hide stores when the access probe fails unexpectedly', async () => {
    await expect(filterStoresByAccess(stores, async (store) => {
      if (store.id === 'non-member-store') throw new Error('network unavailable');
      return true;
    })).rejects.toThrow('network unavailable');
  });
});


describe('store access error classification', () => {
  it('treats forbidden and missing store responses as inaccessible', () => {
    expect(isStoreAccessDenied({ status: 403 })).toBe(true);
    expect(isStoreAccessDenied({ status: 404 })).toBe(true);
  });

  it('does not hide stores for server, network, or untyped errors', () => {
    expect(isStoreAccessDenied({ status: 500 })).toBe(false);
    expect(isStoreAccessDenied(new Error('network unavailable'))).toBe(false);
    expect(isStoreAccessDenied(null)).toBe(false);
  });
});
