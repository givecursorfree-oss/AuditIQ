import prisma from './prisma.js';

export type PermissionKey = `${string}:${string}`;

const SYSTEM_ROLES = ['Partner', 'Admin', 'Manager', 'Staff', 'Intern', 'Client'] as const;

export function isPrivilegedRole(role: string): boolean {
  return role === 'Admin' || role === 'Partner';
}

/** Partner, Admin, and Manager — firm-level operational leadership. */
export const FIRM_LEADERSHIP_ROLES = ['Partner', 'Admin', 'Manager'] as const;

export function isFirmLeadershipRole(role: string): boolean {
  return (FIRM_LEADERSHIP_ROLES as readonly string[]).includes(role);
}

export const PARTNER_ADMIN_ROLES = ['Partner', 'Admin'] as const;

export function isPartnerAdminRole(role: string): boolean {
  return (PARTNER_ADMIN_ROLES as readonly string[]).includes(role);
}

/** Link legacy users (role string only) to the matching Role row so permissions resolve. */
export async function ensureUserRoleLinked(userId: string, roleName: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, roleId: true, roleRef: { select: { name: true } } },
  });
  if (!user) return;

  const roleMismatch =
    user.role !== roleName || (user.roleRef != null && user.roleRef.name !== user.role);

  if ((!user.roleId || roleMismatch) && SYSTEM_ROLES.includes(roleName as (typeof SYSTEM_ROLES)[number])) {
    const role = await prisma.role.findFirst({
      where: { name: user.role, firmId: null },
      select: { id: true },
    });
    if (role) {
      await prisma.user.update({
        where: { id: userId },
        data: { roleId: role.id },
      });
    }
  }
}

/** Load the same effective permissions for API authorization and the sidebar. */
export async function getUserPermissionKeys(
  userId: string,
  roleName: string
): Promise<PermissionKey[]> {
  await ensureUserRoleLinked(userId, roleName);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      firmId: true,
      roleRef: {
        select: {
          id: true,
          firmId: true,
          isActive: true,
          permissions: { select: { permission: { select: { module: true, action: true } } } },
        },
      },
    },
  });
  if (!user) return [];
  const role = user.roleRef ?? await prisma.role.findFirst({
    where: { name: roleName, firmId: null },
    select: {
      id: true,
      firmId: true,
      isActive: true,
      permissions: { select: { permission: { select: { module: true, action: true } } } },
    },
  });
  if (!role || (role.firmId && role.firmId !== user.firmId)) return [];

  const settings = user.firmId ? await prisma.firmRoleSettings.findUnique({
    where: { firmId_roleId: { firmId: user.firmId, roleId: role.id } },
    select: { isActive: true, permissionIds: true },
  }) : null;
  if (!(settings?.isActive ?? role.isActive)) return [];

  const permissions = Array.isArray(settings?.permissionIds)
    ? await prisma.permission.findMany({
        where: { id: { in: settings.permissionIds.filter((id): id is string => typeof id === 'string') } },
        select: { module: true, action: true },
      })
    : role.permissions.map(({ permission }) => permission);
  return permissions.map(({ module, action }) => `${module}:${action}` as PermissionKey);
}

export function hasPermissionKey(
  keys: PermissionKey[],
  module: string,
  action: string
): boolean {
  if ((keys as string[]).includes('*')) return true;
  return keys.includes(`${module}:${action}`);
}
