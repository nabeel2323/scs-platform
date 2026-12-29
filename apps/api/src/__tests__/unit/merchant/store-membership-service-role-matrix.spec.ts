import { describe, expect, it, vi } from 'vitest';
import { StoreMembershipService } from '../../../modules/merchant/store-membership.service';

function makeService(callerRole: string, targetRole: string) {
  const findFirst = vi.fn()
    .mockResolvedValueOnce({ role: callerRole, status: 'ACTIVE' })
    .mockResolvedValueOnce({ role: targetRole, status: 'ACTIVE' });
  const db = { query: { storeMembers: { findFirst } } };
  return new StoreMembershipService({ db } as any, {} as any);
}

const adminCaller = { sub: 'store-admin', role: 'MERCHANT_STAFF', activeOrg: 'org-1' };

describe('StoreMembershipService role matrix', () => {
  it('prevents a store ADMIN from promoting a MEMBER to OWNER', async () => {
    const service = makeService('ADMIN', 'MEMBER');
    await expect(
      service.assertCanModifyMember('store-1', adminCaller, 'member-1', 'role_change', 'MEMBER', 'OWNER'),
    ).rejects.toThrow('Store admins cannot promote members to owners');
  });

  it('allows a store ADMIN to promote a MEMBER to peer ADMIN', async () => {
    const service = makeService('ADMIN', 'MEMBER');
    await expect(
      service.assertCanModifyMember('store-1', adminCaller, 'member-1', 'role_change', 'MEMBER', 'ADMIN'),
    ).resolves.toBeUndefined();
  });

  it('prevents a store ADMIN from changing an existing OWNER or peer ADMIN', async () => {
    const ownerService = makeService('ADMIN', 'OWNER');
    await expect(
      ownerService.assertCanModifyMember('store-1', adminCaller, 'owner-1', 'role_change', 'OWNER', 'ADMIN'),
    ).rejects.toThrow('Store admins cannot modify store owners');

    const peerAdminService = makeService('ADMIN', 'ADMIN');
    await expect(
      peerAdminService.assertCanModifyMember('store-1', adminCaller, 'admin-2', 'role_change', 'ADMIN', 'MEMBER'),
    ).rejects.toThrow('Store admins cannot modify other admins');
  });
});
