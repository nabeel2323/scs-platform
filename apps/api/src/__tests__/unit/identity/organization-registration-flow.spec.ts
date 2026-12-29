import { describe, expect, it, vi } from 'vitest';
import { validate } from 'class-validator';
import { IdentityService } from '../../../modules/identity/identity.service';
import { CreateOrganizationDto } from '../../../modules/identity/dto/create-organization.dto';
import { organizations, organizationMembers } from '../../../modules/identity/identity.schema';
describe('CreateOrganizationDto', () => {
  it('accepts supported organization identity', async () => {
    expect(await validate(Object.assign(new CreateOrganizationDto(), { name: 'Example Trading', type: 'WHOLESALER', country: 'SA' }))).toHaveLength(0);
  });
  it('rejects unsupported type, malformed country and blank name', async () => {
    expect(await validate(Object.assign(new CreateOrganizationDto(), { name: '  ', type: 'MERCHANT', country: 'Saudi Arabia' }))).not.toHaveLength(0);
  });
});
describe('IdentityService organization registration lifecycle', () => {
  it('creates organization and owner membership atomically without revoking the current session', async () => {
    const org = { name: 'Example', type: 'WHOLESALER', country: 'SA', isActive: true };
    const inserts: Array<{ table: unknown; values: unknown }> = [];
    let createdOrgId: string | undefined;
    const tx = {
      insert: vi.fn((table: unknown) => ({
        values: vi.fn(async (values: unknown) => {
          inserts.push({ table, values });
          if (table === organizations) createdOrgId = (values as { id: string }).id;
        }),
      })),
      update: vi.fn(),
    };
    const transaction = vi.fn(async (callback: (value: typeof tx) => Promise<unknown>) => callback(tx));
    const orgLookup = vi.fn().mockImplementation(async () =>
      createdOrgId ? { ...org, id: createdOrgId } : null,
    );
    const db = {
      db: {
        transaction,
        query: {
          organizations: { findFirst: orgLookup },
          roles: { findFirst: vi.fn().mockResolvedValue({ id: 'owner-role' }) },
        },
      },
    };
    const service = new IdentityService(db as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);

    await expect(
      service.createOrg({ name: 'Example', type: 'WHOLESALER', country: 'SA' }, 'user-1'),
    ).resolves.toMatchObject({ id: expect.any(String) });

    expect(transaction).toHaveBeenCalledOnce();
    expect(inserts.map((entry) => entry.table)).toEqual([organizations, organizationMembers]);
    expect(tx.update).not.toHaveBeenCalled();
    expect(createdOrgId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(inserts[1]?.values).toMatchObject({
      orgId: createdOrgId,
      userId: 'user-1',
      roleId: 'owner-role',
      status: 'ACTIVE',
    });
  });

  it('does not create an orphan organization when the owner role is missing', async () => {
    const transaction = vi.fn();
    const db = { db: { transaction, query: { organizations: { findFirst: vi.fn().mockResolvedValue(null) }, roles: { findFirst: vi.fn().mockResolvedValue(null) } } } };
    const service = new IdentityService(db as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    await expect(service.createOrg({ name: 'Example', type: 'WHOLESALER', country: 'SA' }, 'user-1')).rejects.toThrow('Merchant owner role is not configured');
    expect(transaction).not.toHaveBeenCalled();
  });
  it('replays an organization create when the same owner, key and payload are retried', async () => {
    const key = '8b7b6f1a-34f0-4b79-9d8b-1e5b7d4a9c01';
    const existing = { id: key, name: 'Example', type: 'WHOLESALER', country: 'SA', legalName: null, taxId: null };
    const db = { db: {
      transaction: vi.fn(),
      query: {
        roles: { findFirst: vi.fn().mockResolvedValue({ id: 'owner-role' }) },
        organizations: { findFirst: vi.fn().mockResolvedValue(existing) },
        organizationMembers: { findFirst: vi.fn().mockResolvedValue({ status: 'ACTIVE', roleId: 'owner-role' }) },
      },
    }};
    const service = new IdentityService(db as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    await expect(service.createOrg({ name: 'Example', type: 'WHOLESALER', country: 'SA' }, 'user-1', key))
      .resolves.toEqual(existing);
    expect(db.db.transaction).not.toHaveBeenCalled();
  });

  it('rejects reuse of an organization idempotency key with changed payload', async () => {
    const key = '8b7b6f1a-34f0-4b79-9d8b-1e5b7d4a9c01';
    const db = { db: {
      transaction: vi.fn(),
      query: {
        roles: { findFirst: vi.fn().mockResolvedValue({ id: 'owner-role' }) },
        organizations: { findFirst: vi.fn().mockResolvedValue({ id: key, name: 'Original', type: 'WHOLESALER', country: 'SA', legalName: null, taxId: null }) },
        organizationMembers: { findFirst: vi.fn().mockResolvedValue({ status: 'ACTIVE', roleId: 'owner-role' }) },
      },
    }};
    const service = new IdentityService(db as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    await expect(service.createOrg({ name: 'Changed', type: 'WHOLESALER', country: 'SA' }, 'user-1', key))
      .rejects.toThrow('Idempotency key was reused with different organization details');
    expect(db.db.transaction).not.toHaveBeenCalled();
  });

  function joinHarness(options: {
    org?: { id: string; name: string; isActive: boolean };
    lockedOrg?: { id: string; name: string; isActive: boolean };
    membership?: { status: string } | null;
  } = {}) {
    const org = options.org ?? { id: 'org-1', name: 'Example', isActive: true };
    const lockedOrg = options.lockedOrg ?? org;
    const inserts: unknown[] = [];
    const tx = {
      select: vi.fn(() => {
        let selectedTable: unknown;
        const query: any = {
          from: vi.fn((table: unknown) => { selectedTable = table; return query; }),
          where: vi.fn(() => query),
          for: vi.fn(async () => selectedTable === organizations
            ? [lockedOrg]
            : options.membership ? [options.membership] : []),
        };
        return query;
      }),
      insert: vi.fn((table: unknown) => ({
        values: vi.fn(async (value: unknown) => { inserts.push({ table, value }); }),
      })),
    };
    const transaction = vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx));
    const db = { db: {
      transaction,
      query: {
        organizations: { findFirst: vi.fn().mockResolvedValue(org) },
        roles: { findFirst: vi.fn().mockResolvedValue({ id: 'member-role' }) },
      },
    }};
    const service = new IdentityService(db as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    return { service, transaction, tx, inserts };
  }

  it('joins an active organization transactionally without revoking the current session', async () => {
    const h = joinHarness();
    await expect(h.service.joinOrgByInvite('user-1', 'ABC123')).resolves.toMatchObject({ id: 'org-1' });
    expect(h.transaction).toHaveBeenCalledOnce();
    expect(h.tx.insert).toHaveBeenCalledWith(organizationMembers);
    expect(h.inserts).toHaveLength(1);
  });

  it('returns an existing active membership when a join response is retried', async () => {
    const h = joinHarness({ membership: { status: 'ACTIVE' } });
    await expect(h.service.joinOrgByInvite('user-1', 'ABC123')).resolves.toMatchObject({ id: 'org-1' });
    expect(h.transaction).toHaveBeenCalledOnce();
    expect(h.tx.insert).not.toHaveBeenCalled();
    expect(h.inserts).toHaveLength(0);
  });

  it('does not reactivate a revoked membership through an invite retry', async () => {
    const h = joinHarness({ membership: { status: 'REVOKED' } });
    await expect(h.service.joinOrgByInvite('user-1', 'ABC123'))
      .rejects.toThrow('Existing organization membership is inactive');
    expect(h.tx.insert).not.toHaveBeenCalled();
  });

  it('rechecks organization activation under the transaction lock', async () => {
    const h = joinHarness({
      org: { id: 'org-1', name: 'Example', isActive: true },
      lockedOrg: { id: 'org-1', name: 'Example', isActive: false },
    });
    await expect(h.service.joinOrgByInvite('user-1', 'ABC123')).rejects.toThrow('Organization is not active');
    expect(h.tx.insert).not.toHaveBeenCalled();
  });

  it('does not join an organization that is already inactive', async () => {
    const h = joinHarness({ org: { id: 'org-1', name: 'Example', isActive: false } });
    await expect(h.service.joinOrgByInvite('user-1', 'ABC123')).rejects.toThrow('Organization is not active');
    expect(h.transaction).not.toHaveBeenCalled();
  });
});
