export interface AssignableRole {
  key: string;
  permissions: string[];
}

export interface RoleAssignmentActor {
  role?: string;
  perms?: string[];
}

export const PLATFORM_ROLE_KEYS = new Set(['SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'FINANCE']);

export function canAssignAdminRole(
  role: AssignableRole,
  actor: RoleAssignmentActor | null | undefined,
): boolean {
  if (!actor) return false;

  const actorPermissions = new Set(actor.perms ?? []);
  // No role, including a tenant role, may grant permissions the actor does not hold.
  if (!role.permissions.every((permission) => actorPermissions.has(permission))) return false;

  if (!PLATFORM_ROLE_KEYS.has(role.key)) return true;
  if (actor.role === 'MERCHANT_OWNER' || actor.role === 'MERCHANT_STAFF') return false;
  if (role.key === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') return false;
  return actorPermissions.has('admin:roles:write');
}
