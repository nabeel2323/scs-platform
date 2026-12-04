import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { IdentityService } from '../../../modules/identity/identity.service';
import { onboardingCheckpoints } from '../../../modules/identity/identity.schema';

const serviceFor = (db: Record<string, unknown>) =>
  new IdentityService(db as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);

describe('IdentityService onboarding checkpoints', () => {
  it('returns an unexpired checkpoint without resetting progress', async () => {
    const row = {
      actorId: 'actor-1',
      flowType: 'REGISTER',
      stage: 'DOCUMENTS',
      resourceIds: { organizationId: 'org-1' },
      operationKeys: {},
      expiresAt: new Date(Date.now() + 60_000),
    };
    const findFirst = vi.fn().mockResolvedValue(row);
    const insert = vi.fn();
    const service = serviceFor({ db: { query: { onboardingCheckpoints: { findFirst } }, insert } });

    await expect(service.getOnboardingCheckpoint('actor-1', 'REGISTER')).resolves.toBe(row);
    expect(findFirst).toHaveBeenCalledOnce();
    expect(insert).not.toHaveBeenCalled();
  });

  it('reinitializes an expired/missing checkpoint with a 30-day expiry', async () => {
    const refreshed = { actorId: 'actor-1', flowType: 'REGISTER', stage: 'PROFILE' };
    const findFirst = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(refreshed);
    const onConflictDoUpdate = vi.fn().mockResolvedValue(undefined);
    const values = vi.fn().mockReturnValue({ onConflictDoUpdate });
    const insert = vi.fn().mockReturnValue({ values });
    const service = serviceFor({ db: { query: { onboardingCheckpoints: { findFirst } }, insert } });

    await expect(service.getOnboardingCheckpoint('actor-1', 'REGISTER')).resolves.toBe(refreshed);
    expect(insert).toHaveBeenCalledWith(onboardingCheckpoints);
    expect(values).toHaveBeenCalledWith(expect.objectContaining({
      actorId: 'actor-1',
      flowType: 'REGISTER',
      stage: 'PROFILE',
      resourceIds: {},
      operationKeys: {},
      expiresAt: expect.any(Date),
    }));
    expect(onConflictDoUpdate).toHaveBeenCalledOnce();
    expect(findFirst).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid flow/stage and requires an organization for returning-organization onboarding', async () => {
    const service = serviceFor({ db: { query: { organizationMembers: { findFirst: vi.fn() } } } });
    await expect(service.saveOnboardingCheckpoint('actor-1', {
      flowType: 'INVALID' as 'REGISTER', stage: 'PROFILE',
    })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveOnboardingCheckpoint('actor-1', {
      flowType: 'REGISTER', stage: 'UNKNOWN',
    })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.saveOnboardingCheckpoint('actor-1', {
      flowType: 'ONBOARD', stage: 'PROFILE',
    })).rejects.toThrow('Organization is required');
  });

  it('requires active organization membership and stores only allow-listed resource IDs and UUID operation keys', async () => {
    const findFirst = vi.fn().mockResolvedValue({ status: 'ACTIVE' });
    const checkpoint = { actorId: 'actor-1', flowType: 'ONBOARD', stage: 'STORE' };
    const findCheckpoint = vi.fn().mockResolvedValue(checkpoint);
    const onConflictDoUpdate = vi.fn().mockResolvedValue(undefined);
    const values = vi.fn().mockReturnValue({ onConflictDoUpdate });
    const insert = vi.fn().mockReturnValue({ values });
    const service = serviceFor({
      db: { query: {
        organizationMembers: { findFirst },
        onboardingCheckpoints: { findFirst: findCheckpoint },
      }, insert },
    });

    await expect(service.saveOnboardingCheckpoint('actor-1', {
      flowType: 'ONBOARD',
      stage: 'STORE',
      orgId: 'org-1',
      resourceIds: { organizationId: 'org-1', storeId: 'store-1', ignored: 'x' } as any,
      operationKeys: {
        store: '8b7b6f1a-34f0-4b79-9d8b-1e5b7d4a9c01',
        warehouse: 'not-a-uuid',
      },
    })).resolves.toBe(checkpoint);

    expect(values).toHaveBeenCalledWith(expect.objectContaining({
      resourceIds: { organizationId: 'org-1', storeId: 'store-1' },
      operationKeys: { store: '8b7b6f1a-34f0-4b79-9d8b-1e5b7d4a9c01' },
      stage: 'STORE',
      orgId: 'org-1',
    }));
  });

  it('rejects inactive or missing organization membership and clears only the actor flow checkpoint', async () => {
    const findFirst = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ status: 'SUSPENDED' });
    const delWhere = vi.fn().mockResolvedValue(undefined);
    const where = vi.fn().mockReturnValue({ where: delWhere });
    const del = vi.fn().mockReturnValue({ where });
    const service = serviceFor({ db: {
      query: { organizationMembers: { findFirst } },
      delete: del,
    } });

    await expect(service.saveOnboardingCheckpoint('actor-1', {
      flowType: 'ONBOARD', stage: 'PROFILE', orgId: 'org-1',
    })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.saveOnboardingCheckpoint('actor-1', {
      flowType: 'ONBOARD', stage: 'PROFILE', orgId: 'org-1',
    })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.clearOnboardingCheckpoint('actor-1', 'ONBOARD')).resolves.toEqual({ cleared: true });
    expect(del).toHaveBeenCalledWith(onboardingCheckpoints);
    expect(where).toHaveBeenCalledOnce();
  });
}

  it('reinitializes an expired checkpoint instead of returning stale progress', async () => {
    const expired = {
      actorId: 'actor-1',
      flowType: 'ONBOARD',
      stage: 'DOCUMENTS',
      expiresAt: new Date(Date.now() - 1),
    };
    const refreshed = {
      actorId: 'actor-1',
      flowType: 'ONBOARD',
      stage: 'PROFILE',
      expiresAt: new Date(Date.now() + 30 * 86400000),
    };
    const findFirst = vi.fn().mockResolvedValueOnce(expired).mockResolvedValueOnce(refreshed);
    const onConflictDoUpdate = vi.fn().mockResolvedValue(undefined);
    const values = vi.fn().mockReturnValue({ onConflictDoUpdate });
    const insert = vi.fn().mockReturnValue({ values });
    const service = serviceFor({ db: { query: { onboardingCheckpoints: { findFirst } }, insert } });

    await expect(service.getOnboardingCheckpoint('actor-1', 'ONBOARD')).resolves.toBe(refreshed);
    expect(onConflictDoUpdate).toHaveBeenCalledOnce();
    expect(values).toHaveBeenCalledWith(expect.objectContaining({
      actorId: 'actor-1',
      flowType: 'ONBOARD',
      stage: 'PROFILE',
      resourceIds: {},
      operationKeys: {},
      expiresAt: expect.any(Date),
    }));
  });

  it('saves a REGISTER checkpoint without organization membership or optional metadata', async () => {
    const checkpoint = {
      actorId: 'actor-1',
      flowType: 'REGISTER',
      stage: 'BUSINESS',
      orgId: null,
      resourceIds: {},
      operationKeys: {},
      expiresAt: new Date(Date.now() + 30 * 86400000),
    };
    const findFirst = vi.fn().mockResolvedValue(checkpoint);
    const findMembership = vi.fn();
    const onConflictDoUpdate = vi.fn().mockResolvedValue(undefined);
    const values = vi.fn().mockReturnValue({ onConflictDoUpdate });
    const insert = vi.fn().mockReturnValue({ values });
    const service = serviceFor({
      db: {
        query: {
          onboardingCheckpoints: { findFirst },
          organizationMembers: { findFirst: findMembership },
        },
        insert,
      },
    });

    await expect(service.saveOnboardingCheckpoint('actor-1', {
      flowType: 'REGISTER',
      stage: 'BUSINESS',
    })).resolves.toBe(checkpoint);

    expect(findMembership).not.toHaveBeenCalled();
    expect(values).toHaveBeenCalledWith(expect.objectContaining({
      actorId: 'actor-1',
      flowType: 'REGISTER',
      orgId: null,
      stage: 'BUSINESS',
      resourceIds: {},
      operationKeys: {},
      expiresAt: expect.any(Date),
    }));
  });
});
