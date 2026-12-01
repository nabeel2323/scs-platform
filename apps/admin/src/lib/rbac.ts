export interface AssignableRole {
  key: string;
  permissions: string[];
}

export interface RoleAssignmentActor {
  role?: string;
  roles?: string[];
  perms?: string[];
  orgIds?: string[];
  isMerchant?: boolean;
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
  const actorRoles = new Set([actor.role, ...(actor.roles ?? [])].filter(Boolean));
  const isMerchant = actor.isMerchant ??
    (actorRoles.has('MERCHANT_OWNER') || actorRoles.has('MERCHANT_STAFF'));
  if (isMerchant) return false;
  if (role.key === 'SUPER_ADMIN' && !actorRoles.has('SUPER_ADMIN')) return false;
  return actorPermissions.has('admin:roles:write');
}

/** Mirrors AdminService.assignRole's target-organization scope requirement. */
export function canAssignAdminRoleToOrg(
  role: AssignableRole,
  actor: RoleAssignmentActor | null | undefined,
  orgId: string,
): boolean {
  if (!canAssignAdminRole(role, actor)) return false;
  if (PLATFORM_ROLE_KEYS.has(role.key)) return true;
  const permissions = new Set(actor?.perms ?? []);
  return permissions.has('admin:roles:write') || Boolean(actor?.orgIds?.includes(orgId));
}

export function canRemoveAdminRoleMembership(
  membership: { orgId: string; roleKey?: string },
  actor: RoleAssignmentActor | null | undefined,
): boolean {
  if (!actor) return false;
  const permissions = new Set(actor.perms ?? []);
  if (PLATFORM_ROLE_KEYS.has(membership.roleKey ?? '')) {
    return !actor.isMerchant && permissions.has('admin:roles:write');
  }
  return permissions.has('admin:roles:write') || Boolean(actor.orgIds?.includes(membership.orgId));
}
