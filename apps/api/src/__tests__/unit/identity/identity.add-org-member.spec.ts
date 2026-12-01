import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  ForbiddenException,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { IdentityService } from '../../../modules/identity/identity.service';

process.env['OTP_HMAC_SECRET'] = 'test-hmac-secret-for-unit-tests-only-32chars-min!!';

/**
 * Identity Service — addOrgMember privilege-escalation regression tests.
 *
 * Security bug: POST /v1/organizations/:id/members inserted the caller-supplied
 * `roleId` with no validation, so a MERCHANT_OWNER (which legitimately holds
 * `identity:organizations:write`) could grant SUPER_ADMIN/ADMIN/MODERATOR to any
 * user. Because buildClaims/getProfile resolve JWT role+perms purely from the
 * membership's roleId, this yielded full platform privileges.
 *
 * The fix enforces, server-side:
 *   1. roleId must exist;
 *   2. non-platform actors may only assign merchant-scoped roles;
 *   3. non-platform actors must be an ACTIVE member of the target org;
 *   4. the target user must exist.
 * Platform actors (holding `admin:users:write`) bypass 2 & 3.
 */

// ── Mock builder (mirrors identity.n-plus-one.spec.ts) ──────────────
function createMocks() {
  const db = {
    query: {
      sessions: { findMany: vi.fn(), findFirst: vi.fn() },
      users: { findMany: vi.fn(), findFirst: vi.fn() },
      organizationMembers: { findMany: vi.fn(), findFirst: vi.fn() },
      organizations: { findMany: vi.fn(), findFirst: vi.fn() },
      roles: { findMany: vi.fn(), findFirst: vi.fn() },
      rolePermissions: { findMany: vi.fn().mockResolvedValue([]) },
      permissions: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn() },
    },
    update: vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) }),
    }),
    insert: vi.fn().mockReturnValue({ values: vi.fn().mockResolvedValue(undefined) }),
  };
  const transaction = {
    execute: vi.fn().mockResolvedValue(undefined),
    query: db.query,
    delete: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) }),
    insert: vi.fn().mockReturnValue({ values: vi.fn().mockResolvedValue(undefined) }),
    update: vi.fn().mockReturnValue({ set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) }) }),
  };
  (db as any).transaction = vi.fn(async (operation: (tx: typeof transaction) => Promise<unknown>) => operation(transaction));

  const mockDb = {
    withActorContext: vi.fn(async (_context: unknown, operation: () => Promise<unknown>) => operation()),
    db,
  } as any;
  const mockRedis = {
    client: { get: vi.fn(), set: vi.fn(), del: vi.fn(), incr: vi.fn(), expire: vi.fn() },
  } as any;
  const mockJwt = { sign: vi.fn().mockReturnValue('signed.token'), verify: vi.fn() } as any;
  const mockRateLimit = { checkAndIncrement: vi.fn(), resetAttempts: vi.fn() } as any;
  const mockAudit = { record: vi.fn().mockResolvedValue(undefined) } as any;

  return { db, transaction, mockDb, mockRedis, mockJwt, mockRateLimit, mockAudit };
}

function createService(mocks: ReturnType<typeof createMocks>) {
  const otpDeliveryService = {
    deliverOtp: vi.fn().mockResolvedValue({ success: false, status: 'failed', errorReason: 'NOT_CONFIGURED', deliveryOutcome: 'rejected' }),
    isChannelAvailable: vi.fn().mockReturnValue(false),
    getAvailableChannels: vi.fn().mockReturnValue([]),
  };
  return new IdentityService(
    mocks.mockDb,
    mocks.mockRedis,
    mocks.mockJwt,
    mocks.mockRateLimit,
    mocks.mockAudit,
    otpDeliveryService as any,
    { getMockProvider: () => null } as any,
  );
}

const ORG_ID = 'org-1';
const MERCHANT_OWNER_ACTOR = {
  sub: 'owner-1',
  perms: ['identity:organizations:write', 'merchant:products:write', 'merchant:stores:write'],
};
const PLATFORM_ADMIN_ACTOR = { sub: 'admin-1', perms: ['admin:users:write'] };

describe('IdentityService.addOrgMember — privilege-escalation guard', () => {
  let service: IdentityService;
  let mocks: ReturnType<typeof createMocks>;

  beforeEach(() => {
    mocks = createMocks();
    service = createService(mocks);
  });

  it('rejects a MERCHANT_OWNER assigning SUPER_ADMIN (Forbidden)', async () => {
    mocks.db.query.roles.findFirst.mockResolvedValue({ id: 'role-sa', key: 'SUPER_ADMIN' });

    await expect(
      service.addOrgMember(ORG_ID, 'victim', 'role-sa', MERCHANT_OWNER_ACTOR),
    ).rejects.toThrow(ForbiddenException);

    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it('rejects a MERCHANT_OWNER assigning ADMIN and MODERATOR (Forbidden)', async () => {
    mocks.db.query.roles.findFirst.mockResolvedValue({ id: 'role-admin', key: 'ADMIN' });
    await expect(
      service.addOrgMember(ORG_ID, 'victim', 'role-admin', MERCHANT_OWNER_ACTOR),
    ).rejects.toThrow(ForbiddenException);

    mocks.db.query.roles.findFirst.mockResolvedValue({ id: 'role-mod', key: 'MODERATOR' });
    await expect(
      service.addOrgMember(ORG_ID, 'victim', 'role-mod', MERCHANT_OWNER_ACTOR),
    ).rejects.toThrow(ForbiddenException);

    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it('rejects an unknown roleId (BadRequest)', async () => {
    mocks.db.query.roles.findFirst.mockResolvedValue(undefined);

    await expect(
      service.addOrgMember(ORG_ID, 'u2', 'does-not-exist', MERCHANT_OWNER_ACTOR),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects an actor who is not a member of the target org (tenant scoping)', async () => {
    mocks.db.query.roles.findFirst.mockResolvedValue({ id: 'role-staff', key: 'MERCHANT_STAFF' });
    // actor membership lookup → not a member
    mocks.db.query.organizationMembers.findFirst.mockResolvedValueOnce(null);

    await expect(
      service.addOrgMember(ORG_ID, 'u2', 'role-staff', { sub: 'outsider', perms: ['identity:organizations:write'] }),
    ).rejects.toThrow(ForbiddenException);

    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it('rejects when the target user does not exist (NotFound)', async () => {
    mocks.db.query.roles.findFirst.mockResolvedValue({ id: 'role-staff', key: 'MERCHANT_STAFF' });
    mocks.db.query.organizationMembers.findFirst.mockResolvedValueOnce({ id: 'm-owner' }); // actor is a member
    mocks.db.query.users.findFirst.mockResolvedValue(undefined); // target missing

    await expect(
      service.addOrgMember(ORG_ID, 'ghost', 'role-staff', MERCHANT_OWNER_ACTOR),
    ).rejects.toThrow(NotFoundException);
  });

  it('allows a MERCHANT_OWNER (ACTIVE member) to add a MERCHANT_STAFF', async () => {
    mocks.db.query.roles.findFirst.mockResolvedValue({ id: 'role-staff', key: 'MERCHANT_STAFF' });
    mocks.db.query.organizationMembers.findFirst
      .mockResolvedValueOnce({ id: 'm-owner', status: 'ACTIVE' }) // actor membership
      .mockResolvedValueOnce(null); // no existing membership for target
    mocks.db.query.users.findFirst.mockResolvedValue({ id: 'u2' });

    const result = await service.addOrgMember(ORG_ID, 'u2', 'role-staff', MERCHANT_OWNER_ACTOR);

    expect(result).toEqual({ orgId: ORG_ID, userId: 'u2', roleId: 'role-staff', status: 'ACTIVE' });
    expect(mocks.transaction.insert).toHaveBeenCalledTimes(1);
  });

  it('rejects platform-role assignment through the organization membership endpoint', async () => {
    mocks.db.query.roles.findFirst.mockResolvedValue({ id: 'role-admin', key: 'ADMIN' });

    await expect(
      service.addOrgMember(ORG_ID, 'u3', 'role-admin', PLATFORM_ADMIN_ACTOR),
    ).rejects.toThrow(ForbiddenException);

    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it('prevents a platform actor from granting tenant permissions it does not hold', async () => {
    mocks.db.query.roles.findFirst.mockResolvedValue({ id: 'role-staff', key: 'MERCHANT_STAFF' });
    mocks.db.query.rolePermissions.findMany.mockResolvedValue([{ permissionId: 'perm-products-write' }]);
    mocks.db.query.permissions.findMany.mockResolvedValue([
      { id: 'perm-products-write', key: 'merchant:products:write' },
    ]);

    await expect(
      service.addOrgMember(ORG_ID, 'u3', 'role-staff', PLATFORM_ADMIN_ACTOR),
    ).rejects.toThrow('missing permission merchant:products:write');

    expect(mocks.db.insert).not.toHaveBeenCalled();
  });

  it('still rejects duplicate membership (Conflict) for an allowed role', async () => {
    mocks.db.query.roles.findFirst.mockResolvedValue({ id: 'role-staff', key: 'MERCHANT_STAFF' });
    mocks.db.query.organizationMembers.findFirst
      .mockResolvedValueOnce({ id: 'm-owner', status: 'ACTIVE' }) // actor membership
      .mockResolvedValueOnce({ id: 'm-existing' }); // target already a member
    mocks.db.query.users.findFirst.mockResolvedValue({ id: 'u2' });

    await expect(
      service.addOrgMember(ORG_ID, 'u2', 'role-staff', MERCHANT_OWNER_ACTOR),
    ).rejects.toThrow(/already a member/);

    expect(mocks.db.insert).not.toHaveBeenCalled();
  });
});

describe('IdentityService.removeOrgMember — final owner protection', () => {
  let service: IdentityService;
  let mocks: ReturnType<typeof createMocks>;

  beforeEach(() => {
    mocks = createMocks();
    service = createService(mocks);
  });

  it('rejects removal of the final active MERCHANT_OWNER', async () => {
    mocks.db.query.organizationMembers.findFirst.mockResolvedValue({
      orgId: ORG_ID,
      userId: 'owner-1',
      roleId: 'role-owner',
      status: 'ACTIVE',
    });
    mocks.db.query.roles.findFirst.mockResolvedValue({ key: 'MERCHANT_OWNER' });
    mocks.db.query.organizationMembers.findMany.mockResolvedValue([
      { roleId: 'role-owner' },
    ]);
    mocks.db.query.roles.findMany.mockResolvedValue([
      { id: 'role-owner', key: 'MERCHANT_OWNER' },
    ]);

    await expect(service.removeOrgMember(ORG_ID, 'owner-1')).rejects.toThrow(ConflictException);
    expect((mocks.db as any).transaction).toHaveBeenCalledTimes(1);
  });

  it('allows removal of an owner when another active owner remains', async () => {
    mocks.db.query.organizationMembers.findFirst.mockResolvedValue({
      orgId: ORG_ID,
      userId: 'owner-1',
      roleId: 'role-owner',
      status: 'ACTIVE',
    });
    mocks.db.query.roles.findFirst.mockResolvedValue({ key: 'MERCHANT_OWNER' });
    mocks.db.query.organizationMembers.findMany.mockResolvedValue([
      { roleId: 'role-owner' },
      { roleId: 'role-owner-2' },
    ]);
    mocks.db.query.roles.findMany.mockResolvedValue([
      { id: 'role-owner', key: 'MERCHANT_OWNER' },
      { id: 'role-owner-2', key: 'MERCHANT_OWNER' },
    ]);

    await expect(service.removeOrgMember(ORG_ID, 'owner-1')).resolves.toEqual({ success: true });
  });
});

describe('IdentityService.listRoles — merchant-scoped role exposure', () => {
  let service: IdentityService;
  let mocks: ReturnType<typeof createMocks>;

  beforeEach(() => {
    mocks = createMocks();
    service = createService(mocks);
  });

  it('returns only merchant-assignable roles together with their permission keys', async () => {
    mocks.db.query.roles.findMany.mockResolvedValue([
      { id: 'role-owner', key: 'MERCHANT_OWNER', name: 'Merchant Owner' },
      { id: 'role-staff', key: 'MERCHANT_STAFF', name: 'Merchant Staff' },
    ]);
    mocks.db.query.rolePermissions.findMany.mockResolvedValue([
      { roleId: 'role-owner', permissionId: 'perm-store-write' },
      { roleId: 'role-staff', permissionId: 'perm-product-write' },
    ]);
    mocks.db.query.permissions.findMany.mockResolvedValue([
      { id: 'perm-store-write', key: 'merchant:stores:write' },
      { id: 'perm-product-write', key: 'merchant:products:write' },
    ]);

    const result = await service.listRoles();

    expect(result).toEqual([
      {
        id: 'role-owner',
        key: 'MERCHANT_OWNER',
        name: 'Merchant Owner',
        permissions: ['merchant:stores:write'],
      },
      {
        id: 'role-staff',
        key: 'MERCHANT_STAFF',
        name: 'Merchant Staff',
        permissions: ['merchant:products:write'],
      },
    ]);
    // The role query must be scoped with the merchant allow-list.
    expect(mocks.db.query.roles.findMany).toHaveBeenCalledTimes(1);
    expect(mocks.db.query.roles.findMany.mock.calls[0]?.[0]).toHaveProperty('where');
  });
});
