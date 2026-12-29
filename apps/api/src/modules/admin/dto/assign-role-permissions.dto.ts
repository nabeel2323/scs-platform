import { z } from 'zod';

export const AssignRolePermissionsDtoSchema = z.object({
  permissionIds: z.array(z.string().uuid('Invalid permission ID')),
});

export type AssignRolePermissionsDto = z.infer<typeof AssignRolePermissionsDtoSchema>;
