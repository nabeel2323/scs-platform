import { describe, expect, it } from 'vitest';
import { AdminController } from '../../../modules/admin/admin.controller';
import { PERMISSIONS_KEY } from '../../../common/guards/current-user.decorator';

function permissionsFor(methodName: string): string[] {
  const descriptor = Object.getOwnPropertyDescriptor(AdminController.prototype, methodName);
  expect(descriptor?.value).toBeDefined();
  return (Reflect as any).getMetadata(PERMISSIONS_KEY, descriptor!.value) ?? [];
}

describe('Admin product governance endpoint permissions', () => {
  it('keeps moderation queue and history read-only', () => {
    expect(permissionsFor('getModerationQueue')).toEqual(['admin:merchants:read']);
    expect(permissionsFor('getAdminModerationHistory')).toEqual(['admin:merchants:read']);
  });

  it.each(['startProductReview', 'moderateProductP11'])(
    '%s requires product moderation permission',
    (methodName) => {
      expect(permissionsFor(methodName)).toEqual(['admin:products:moderate']);
    },
  );
});
