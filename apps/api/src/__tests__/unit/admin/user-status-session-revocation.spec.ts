import { describe, expect, it, vi } from 'vitest';
import { AdminService } from '../../../modules/admin/admin.service';
import { sessions, users } from '../../../modules/identity/identity.schema';

function makeService(status: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE') {
  const userLock = { rows: [{ id: 'user-1', status: 'ACTIVE' }] };
  const superAdminLock = { rows: [] };
  const execute = vi.fn()
    .mockResolvedValueOnce(userLock)
    .mockResolvedValueOnce(superAdminLock);
  const update = vi.fn().mockImplementation(() => ({
    set: vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    }),
  }));
  const tx = { execute, update };
  const transaction = vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx));
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new AdminService(
    { db: { transaction } } as any,
    {} as any,
    {} as any,
    audit as any,
    {} as any,
    {} as any,
    {} as any,
  );
  return { service, tx, transaction, audit, status };
}

describe('AdminService.updateUserStatus session revocation', () => {
  it.each(['SUSPENDED', 'INACTIVE'] as const)('revokes all live sessions when status becomes %s', async (status) => {
    const { service, tx, transaction } = makeService(status);

    await service.updateUserStatus('user-1', status, 'admin-1');

    expect(transaction).toHaveBeenCalledOnce();
    expect(tx.update).toHaveBeenCalledWith(users);
    expect(tx.update).toHaveBeenCalledWith(sessions);
    expect(tx.update.mock.calls.map(([table]) => table)).toEqual([users, sessions]);
  });

  it('does not revoke sessions when a user is activated', async () => {
    const { service, tx, transaction } = makeService('ACTIVE');

    await service.updateUserStatus('user-1', 'ACTIVE', 'admin-1');

    expect(transaction).toHaveBeenCalledOnce();
    expect(tx.update).toHaveBeenCalledOnce();
    expect(tx.update).toHaveBeenCalledWith(users);
    expect(tx.update).not.toHaveBeenCalledWith(sessions);
  });
});
