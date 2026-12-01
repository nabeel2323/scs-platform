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

const PLATFORM_BYPASS_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SYSTEM']);

export function canManageStoreMembers(
  actor: StoreMemberAccessActor | null,
  members: StoreMemberAccessRecord[],
): boolean {
  if (!actor) return false;
  if (PLATFORM_BYPASS_ROLES.has(actor.role ?? '')) return true;
  if (!actor.perms?.includes('merchant:products:write')) return false;

  const membership = members.find((member) => member.userId === actor.id);
  return membership?.status === 'ACTIVE' &&
    (membership.role === 'OWNER' || membership.role === 'ADMIN');
}
