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

  it('joins an active organization without revoking the current session for switchOrg', async () => {
    const org = { id: 'org-1', name: 'Example', isActive: true };
    const inserts: unknown[] = [];
    const tx = {
      insert: vi.fn((table: unknown) => ({
        values: vi.fn(async (value: unknown) => { inserts.push({ table, value }); }),
      })),
      update: vi.fn(),
    };
    const transaction = vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx));
    const organizationLookup = vi.fn().mockResolvedValueOnce(org).mockResolvedValueOnce(org);
    const db = { db: {
      transaction,
      query: {
        organizations: { findFirst: organizationLookup },
        organizationMembers: { findFirst: vi.fn().mockResolvedValue(null) },
        roles: { findFirst: vi.fn().mockResolvedValue({ id: 'member-role' }) },
      },
    }};
    const service = new IdentityService(db as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    await expect(service.joinOrgByInvite('user-1', 'ABC123')).resolves.toMatchObject({ id: 'org-1' });
    expect(transaction).toHaveBeenCalledOnce();
    expect(tx.update).not.toHaveBeenCalled();
    expect(inserts).toHaveLength(1);
  });

  it('does not join an inactive organization', async () => {
    const db = { db: { query: { organizations: { findFirst: vi.fn().mockResolvedValue({ id: 'org-1', isActive: false }) } } } };
    const service = new IdentityService(db as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    await expect(service.joinOrgByInvite('user-1', 'ABC123')).rejects.toThrow('Organization is not active');
  });
});
