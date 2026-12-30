import type { Locale } from './index';

export const adminRolesMessages = {
  ar: {
    title: 'إدارة الأدوار', subtitle: 'إدارة أدوار المنصة وتعيينات الصلاحيات الخاصة بها.',
    role: 'الدور', permissions: 'الصلاحيات', actions: 'الإجراءات', noRoles: 'لم يتم العثور على أدوار.',
    view: 'عرض', permissionCount: '{count} صلاحية', accessDenied: 'تم رفض الوصول. الصلاحية المطلوبة: admin:users:read',
    unableToLoadRoles: 'تعذر تحميل الأدوار', loadRolesFailed: 'فشل تحميل الأدوار.', retry: 'إعادة المحاولة',
    unableToLoadRole: 'تعذر تحميل الدور', loadRoleFailed: 'فشل تحميل الدور.',
    savePermissions: 'حفظ الصلاحيات', saving: 'جارٍ الحفظ…', assignedPermissions: '{count} صلاحية معيّنة',
    protectedRole: 'دور محمي:', protectedRoleDescription: 'لا يمكن تعديل صلاحيات SUPER_ADMIN. تتطلب التغييرات تفويضاً على مستوى المنصة.',
    permissionAssignments: 'تعيينات الصلاحيات', editDenied: 'ليست لديك صلاحية تعديل صلاحيات الأدوار. الصلاحية المطلوبة:',
    selectPermissionsHelp: 'حدد الصلاحيات التي ينبغي أن يمنحها هذا الدور، ثم احفظ. يتم تسجيل التغييرات في سجل التدقيق. يمكنك منح الصلاحيات التي تملكها حالياً فقط؛ ولا يمكن تعيين صلاحيات المنصة إلا لأدوار المنصة. ويمكنك دائماً إزالة الصلاحيات الحالية.',
    saveFailed: 'تعذر تحديث صلاحيات الدور.', members: 'الأعضاء:', memberCount: '{count} عضو من المؤسسة لديهم هذا الدور حالياً.',
    roleMembersImpact: 'تُطبّق تغييرات الصلاحيات على جميع أعضاء هذا الدور في كل المؤسسات.',
  },
  en: {
    title: 'Role Management', subtitle: 'Manage platform roles and their permission assignments.',
    role: 'Role', permissions: 'Permissions', actions: 'Actions', noRoles: 'No roles found.',
    view: 'View', permissionCount: '{count} permissions', accessDenied: 'Access denied. Required: admin:users:read',
    unableToLoadRoles: 'Unable to load roles', loadRolesFailed: 'Failed to load roles.', retry: 'Retry',
    unableToLoadRole: 'Unable to load role', loadRoleFailed: 'Failed to load role.',
    savePermissions: 'Save Permissions', saving: 'Saving…', assignedPermissions: '{count} assigned permissions',
    protectedRole: 'Protected role:', protectedRoleDescription: 'SUPER_ADMIN permissions cannot be modified. Changes require platform-level authorization.',
    permissionAssignments: 'Permission Assignments', editDenied: 'You do not have permission to edit role permissions. Required:',
    selectPermissionsHelp: 'Select the permissions this role should grant, then save. Changes are audited. You can only grant permissions you currently hold; platform-only permissions can be assigned only to platform roles. Existing permissions can still be removed.',
    saveFailed: 'Failed to update role permissions.', members: 'Members:', memberCount: '{count} organization member(s) currently hold this role.',
    roleMembersImpact: 'Permission changes apply to all members of this role across all organizations.',
  },
} as const;

export type AdminRolesMessageKey = keyof (typeof adminRolesMessages)['ar'];
export function getAdminRolesMessage(locale: Locale, key: AdminRolesMessageKey): string {
  return adminRolesMessages[locale][key];
}
