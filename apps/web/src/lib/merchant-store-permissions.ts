export interface StoreMemberAccessActor {
  id: string;
  role?: string;
  perms?: string[];
}

export interface StoreMemberAccessRecord {
  userId: string;
  role: string;
  status: string;
}

export type StoreMemberOperation = 'add' | 'remove' | 'role_change' | 'activate' | 'deactivate';

const PLATFORM_BYPASS_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SYSTEM']);
const STORE_ROLES = ['OWNER', 'ADMIN', 'MEMBER'];

export function getStoreMemberRole(
  actor: StoreMemberAccessActor | null,
  members: StoreMemberAccessRecord[],
): string | null {
  if (!actor) return null;
  return members.find((member) => member.userId === actor.id && member.status === 'ACTIVE')?.role ?? null;
}

function hasStoreMembershipWritePermission(actor: StoreMemberAccessActor): boolean {
  return actor.perms?.some((permission) =>
    permission === 'merchant:products:write' || permission === 'merchant:stores:write',
  ) ?? false;
}

export function canManageStoreMembers(
  actor: StoreMemberAccessActor | null,
  members: StoreMemberAccessRecord[],
): boolean {
  if (!actor || !hasStoreMembershipWritePermission(actor)) return false;
  if (PLATFORM_BYPASS_ROLES.has(actor.role ?? '')) return true;
  const role = getStoreMemberRole(actor, members);
  return role === 'OWNER' || role === 'ADMIN';
}

export function getAssignableStoreMemberRoles(
  actor: StoreMemberAccessActor | null,
  members: StoreMemberAccessRecord[],
): string[] {
  if (!actor) return [];
  if (PLATFORM_BYPASS_ROLES.has(actor.role ?? '') || getStoreMemberRole(actor, members) === 'OWNER') {
    return STORE_ROLES;
  }
  return getStoreMemberRole(actor, members) === 'ADMIN' ? ['MEMBER'] : [];
}

export function canModifyStoreMember(
  actor: StoreMemberAccessActor | null,
  members: StoreMemberAccessRecord[],
  targetUserId: string,
  operation: StoreMemberOperation,
  newRole?: string,
): boolean {
  if (!actor) return false;
  const target = members.find((member) => member.userId === targetUserId);
  if (operation !== 'add' && !target) return false;

  const isSelf = actor.id === targetUserId;
  if (operation === 'role_change' && isSelf) return false;

  if (
    target?.role === 'OWNER' &&
    target.status === 'ACTIVE' &&
    ['remove', 'deactivate', 'role_change'].includes(operation) &&
    members.filter((member) => member.role === 'OWNER' && member.status === 'ACTIVE').length <= 1
  ) {
    return false;
  }

  if (!hasStoreMembershipWritePermission(actor)) return false;
  if (PLATFORM_BYPASS_ROLES.has(actor.role ?? '')) return true;
  const callerRole = getStoreMemberRole(actor, members);
  if (callerRole !== 'OWNER' && callerRole !== 'ADMIN') return false;

  if (callerRole === 'OWNER') return true;

  if (operation === 'add') return newRole === 'MEMBER';
  if (isSelf && ['remove', 'activate', 'deactivate'].includes(operation)) return true;
  if (target?.role === 'OWNER') return false;
  if (target?.role === 'ADMIN') return false;
  if (operation === 'role_change') {
    if (target?.role !== 'MEMBER') return false;
    return newRole === undefined || (newRole !== 'OWNER' && newRole !== 'MEMBER');
  }
  return target?.role === 'MEMBER';
}

export function getChangeableStoreMemberRoles(
  actor: StoreMemberAccessActor | null,
  members: StoreMemberAccessRecord[],
  targetUserId: string,
): string[] {
  const target = members.find((member) => member.userId === targetUserId);
  if (!target || !canModifyStoreMember(actor, members, targetUserId, 'role_change')) return [];
  const allowed = getStoreMemberRole(actor, members) === 'ADMIN' &&
    !PLATFORM_BYPASS_ROLES.has(actor?.role ?? '')
    ? ['MEMBER', 'ADMIN']
    : STORE_ROLES;
  return allowed.filter((role) => role !== target.role &&
    canModifyStoreMember(actor, members, targetUserId, 'role_change', role));
}
