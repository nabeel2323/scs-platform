import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { IdentityService } from '../../../modules/identity/identity.service';
import { organizations, organizationUpdateRequests } from '../../../modules/identity/identity.schema';

function serviceFor(org: Record<string, unknown>, options: { member?: unknown; pending?: unknown } = {}) {
  const findOrg = vi.fn().mockResolvedValue(org);
  const findMember = vi.fn().mockResolvedValue(options.member ?? { id: 'membership-1' });
  const findPending = vi.fn().mockResolvedValue(options.pending ?? null);
  const where = vi.fn().mockResolvedValue(undefined);
  const set = vi.fn(() => ({ where }));
  const update = vi.fn(() => ({ set }));
  const returning = vi.fn().mockResolvedValue([{ id: 'update-1', status: 'PENDING' }]);
  const values = vi.fn(() => ({ returning }));
  const insert = vi.fn(() => ({ values }));
  const select = vi.fn(() => ({
    from: () => ({ where: () => ({ for: vi.fn().mockResolvedValue([org]) }) }),
  }));
  const transaction = vi.fn(async (callback: (tx: any) => Promise<unknown>) =>
    callback({ select, update }),
  );
  const db = {
    db: {
      transaction,
      query: {
        organizations: { findFirst: findOrg },
        organizationMembers: { findFirst: findMember },
        organizationUpdateRequests: { findFirst: findPending },
      },
      update,
      insert,
    },
  };
  const identity = new IdentityService(
    db as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
  );
  return { identity, update, insert, values, findOrg, findMember, findPending, select, transaction };
}

describe('IdentityService verified organization legal-detail workflow', () => {
  it('rejects direct legal-detail edits for VERIFIED organizations', async () => {
    const h = serviceFor({ id: 'org-1', isActive: true, verificationStatus: 'VERIFIED' });
    await expect(h.identity.updateOrg('org-1', { legalName: 'Changed Legal Name' }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(h.transaction).toHaveBeenCalledOnce();
    expect(h.update).not.toHaveBeenCalled();
  });

  it('allows business type changes before verification', async () => {
    const h = serviceFor({ id: 'org-1', isActive: true, verificationStatus: 'PENDING' });
    await expect(h.identity.updateOrg('org-1', { type: 'WHOLESALER' }))
      .resolves.toMatchObject({ id: 'org-1' });
    expect(h.update).toHaveBeenCalledWith(organizations);
  });

  it('rejects invalid business types on direct edits', async () => {
    const h = serviceFor({ id: 'org-1', isActive: true, verificationStatus: 'PENDING' });
    await expect(h.identity.updateOrg('org-1', { type: 'PLATFORM' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(h.update).not.toHaveBeenCalled();
  });

  it('allows country changes before verification', async () => {
    const h = serviceFor({ id: 'org-1', isActive: true, verificationStatus: 'PENDING' });
    await expect(h.identity.updateOrg('org-1', { country: 'NL' })).resolves.toMatchObject({ id: 'org-1' });
    expect(h.update).toHaveBeenCalledWith(organizations);
  });

  it('rejects invalid country codes on direct edits', async () => {
    const h = serviceFor({ id: 'org-1', isActive: true, verificationStatus: 'PENDING' });
    await expect(h.identity.updateOrg('org-1', { country: 'NLD' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(h.update).not.toHaveBeenCalled();
  });

  it('allows direct edits before verification', async () => {
    const h = serviceFor({ id: 'org-1', isActive: true, verificationStatus: 'PENDING' });
    await expect(h.identity.updateOrg('org-1', { legalName: 'Changed Legal Name' }))
      .resolves.toMatchObject({ id: 'org-1' });
    expect(h.transaction).toHaveBeenCalledOnce();
    expect(h.update).toHaveBeenCalledWith(organizations);
  });

  it('allows business type changes through the verified-organization approval workflow', async () => {
    const h = serviceFor({ id: 'org-1', isActive: true, verificationStatus: 'VERIFIED' });
    await expect(h.identity.requestOrgUpdate('org-1', 'user-1', { type: 'WHOLESALER' }))
      .resolves.toMatchObject({ id: 'update-1', status: 'PENDING' });
    expect(h.insert).toHaveBeenCalledWith(organizationUpdateRequests);
  });

  it('rejects invalid business types in update requests', async () => {
    const h = serviceFor({ id: 'org-1', isActive: true, verificationStatus: 'VERIFIED' });
    await expect(h.identity.requestOrgUpdate('org-1', 'user-1', { type: 'PLATFORM' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(h.insert).not.toHaveBeenCalled();
  });

  it('allows country changes through the verified-organization approval workflow', async () => {
    const h = serviceFor({ id: 'org-1', isActive: true, verificationStatus: 'VERIFIED' });
    await expect(h.identity.requestOrgUpdate('org-1', 'user-1', { country: 'NL' }))
      .resolves.toMatchObject({ id: 'update-1', status: 'PENDING' });
    expect(h.insert).toHaveBeenCalledWith(organizationUpdateRequests);
  });

  it('rejects invalid country codes in update requests', async () => {
    const h = serviceFor({ id: 'org-1', isActive: true, verificationStatus: 'VERIFIED' });
    await expect(h.identity.requestOrgUpdate('org-1', 'user-1', { country: 'NLD' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(h.insert).not.toHaveBeenCalled();
  });

  it('allows an active organization member to request legal-detail changes after verification', async () => {
    const h = serviceFor({ id: 'org-1', isActive: true, verificationStatus: 'VERIFIED' });
    await expect(h.identity.requestOrgUpdate('org-1', 'user-1', { legalName: 'Changed Legal Name' }))
      .resolves.toMatchObject({ id: 'update-1', status: 'PENDING' });
    expect(h.findMember).toHaveBeenCalledOnce();
    expect(h.insert).toHaveBeenCalledWith(organizationUpdateRequests);
  });

  it('rejects update requests before organization verification', async () => {
    const h = serviceFor({ id: 'org-1', isActive: true, verificationStatus: 'PENDING' });
    await expect(h.identity.requestOrgUpdate('org-1', 'user-1', { legalName: 'Changed Legal Name' }))
      .rejects.toBeInstanceOf(ConflictException);
    // Membership is checked first, before organization verification state.
    expect(h.findMember).toHaveBeenCalledOnce();
    expect(h.insert).not.toHaveBeenCalled();
  });
});


describe('IdentityService.updateOrg missing organization guard', () => {
  it('returns NotFoundException when the organization row is missing', async () => {
    const h = serviceFor(undefined as any);

    await expect(h.identity.updateOrg('missing-org', { legalName: 'Changed Legal Name' }))
      .rejects.toThrow('Organization not found');
    expect(h.transaction).toHaveBeenCalledOnce();
    expect(h.update).not.toHaveBeenCalled();
  });
});
