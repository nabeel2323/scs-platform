import { describe, expect, it } from 'vitest';
import { AssignRolePermissionsDtoSchema } from '../../../modules/admin/dto/assign-role-permissions.dto';

describe('AssignRolePermissionsDtoSchema', () => {
  it('accepts an empty permission list so a role can be fully cleared', () => {
    expect(AssignRolePermissionsDtoSchema.parse({ permissionIds: [] })).toEqual({ permissionIds: [] });
  });

  it('rejects malformed permission IDs', () => {
    expect(() => AssignRolePermissionsDtoSchema.parse({ permissionIds: ['not-a-uuid'] })).toThrow();
  });
});
