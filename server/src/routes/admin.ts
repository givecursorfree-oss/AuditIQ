import { Router, Response } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { prisma } from '../index.js';
import { authenticate, authorize, AuthRequest } from '../middleware/auth.js';
import { disconnectUserSockets } from '../lib/chatRealtime.js';
import logger from '../lib/logger.js';
import { normalizeEmail } from '../lib/emailNormalize.js';
import type { Prisma } from '@prisma/client';
import { optionalString, optionalEmail } from '../lib/zodHelpers.js';

const router = Router();

// All admin routes require authentication + admin/partner permissions
router.use(authenticate);

// ─── ROLES ───

const EMPLOYEE_ROLE_NAMES = ['Staff', 'Intern', 'Manager', 'HR', 'Accounts', 'Partner', 'Admin'] as const;

const SHARED_ROLE_NAMES = [...EMPLOYEE_ROLE_NAMES, 'Client'];

function rolesForFirm(firmId: string): Prisma.RoleWhereInput {
  return {
    OR: [
      { firmId },
      { firmId: null, OR: [
        { isSystem: true },
        { name: { in: SHARED_ROLE_NAMES } },
        { users: { some: { firmId } } },
      ] },
    ],
  };
}

function roleDetails(firmId: string) {
  return {
    permissions: { include: { permission: true } },
    firmSettings: { where: { firmId } },
    _count: { select: { users: { where: { firmId } } } },
  } satisfies Prisma.RoleInclude;
}

async function listFirmRoles(firmId: string, id?: string) {
  const roles = await prisma.role.findMany({
    where: { ...rolesForFirm(firmId), id },
    include: roleDetails(firmId),
    orderBy: { name: 'asc' },
  });
  const permissionIds = [...new Set(roles.flatMap(({ firmSettings: [settings] }) =>
    Array.isArray(settings?.permissionIds) ? settings.permissionIds.filter((value): value is string => typeof value === 'string') : []
  ))];
  const permissions = permissionIds.length ? await prisma.permission.findMany({ where: { id: { in: permissionIds } } }) : [];

  return roles.map(({ firmSettings: [settings], ...role }) => {
    const effectivePermissions = Array.isArray(settings?.permissionIds)
      ? permissions.filter(({ id }) => (settings.permissionIds as string[]).includes(id))
      : role.permissions.map(({ permission }) => permission);
    return {
      id: role.id,
      name: role.name,
      description: settings?.description ?? role.description,
      isSystem: role.firmId === null || role.isSystem,
      isActive: settings?.isActive ?? role.isActive,
      userCount: role._count.users,
      permissions: effectivePermissions,
      createdAt: role.createdAt,
    };
  });
}

async function findAssignableRole(id: string, firmId: string) {
  const role = await prisma.role.findUnique({
    where: { id, AND: rolesForFirm(firmId) },
    include: { firmSettings: { where: { firmId }, select: { isActive: true } } },
  });
  if (!role || !(role.firmSettings[0]?.isActive ?? role.isActive)) return null;
  return role;
}

/** Role rows the Add employee list needs. Missing rows leave the dropdown empty. */
async function ensureEmployeeRoles(): Promise<void> {
  await Promise.all(
    EMPLOYEE_ROLE_NAMES.map((name) =>
      prisma.role.upsert({
        where: { name },
        create: { name, isSystem: name !== 'Intern', isActive: true },
        update: {},
      })
    )
  );
}

// GET /api/admin/roles — List all roles with permission counts
router.get('/roles', authorize('Partner', 'Admin', 'HR'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const firmId = req.user!.firmId;
    if (!firmId) {
      res.status(400).json({ error: 'Your account is not linked to a firm' });
      return;
    }
    await ensureEmployeeRoles();
    const result = await listFirmRoles(firmId);

    // HR may assign Partner when adding staff; Admin stays Partner/Admin-only
    const hidden = req.user!.role === 'HR' ? ['Admin', 'Client'] : [];
    res.json(result.filter((r) => r.isActive && !hidden.includes(r.name)));
  } catch (err) {
    logger.error('Fetch roles error:', err);
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

// POST /api/admin/roles — Create a new role
const createRoleSchema = z.object({
  name: z.string().min(1).max(50),
  description: z.string().optional(),
  permissionIds: z.array(z.string()).optional(),
});

router.post('/roles', authorize('Partner', 'Admin'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const firmId = req.user!.firmId;
    if (!firmId) {
      res.status(400).json({ error: 'Your account is not linked to a firm' });
      return;
    }
    const data = createRoleSchema.parse(req.body);
    if (SHARED_ROLE_NAMES.some((name) => name.toLowerCase() === data.name.toLowerCase())) {
      res.status(409).json({ error: 'Role name already exists' });
      return;
    }

    const existing = await prisma.role.findUnique({ where: { name: data.name } });
    if (existing) {
      res.status(409).json({ error: 'Role name already exists' });
      return;
    }

    const role = await prisma.role.create({
      data: {
        name: data.name,
        firmId,
        description: data.description,
        permissions: data.permissionIds?.length
          ? {
              create: data.permissionIds.map((pid) => ({
                permissionId: pid,
              })),
            }
          : undefined,
      },
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        action: 'CREATE_ROLE',
        entity: 'Role',
        entityId: role.id,
        details: JSON.stringify({ name: role.name }),
        userId: req.user!.id,
      },
    });

    res.status(201).json({
      id: role.id,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      isActive: role.isActive,
      userCount: role._count.users,
      permissions: role.permissions.map((rp) => ({
        id: rp.permission.id,
        module: rp.permission.module,
        action: rp.permission.action,
      })),
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: err.errors });
      return;
    }
    if ((err as { code?: string }).code === 'P2002') {
      res.status(409).json({ error: 'Role name already exists' });
      return;
    }
    logger.error('Create role error:', err);
    res.status(500).json({ error: 'Failed to create role' });
  }
});

// PUT /api/admin/roles/:id — Update a role  
const updateRoleSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  description: z.string().optional(),
  isActive: z.boolean().optional(),
  permissionIds: z.array(z.string()).optional(),
});

router.put('/roles/:id', authorize('Partner', 'Admin'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const firmId = req.user!.firmId;
    if (!firmId) {
      res.status(400).json({ error: 'Your account is not linked to a firm' });
      return;
    }
    const data = updateRoleSchema.parse(req.body);
    const { id } = req.params;

    const existing = await prisma.role.findFirst({ where: { id, ...rolesForFirm(firmId) } });
    if (!existing) {
      res.status(404).json({ error: 'Role not found' });
      return;
    }
    const newName = data.name !== existing.name ? data.name : undefined;
    if (newName && (existing.firmId !== firmId || existing.isSystem)) {
      res.status(400).json({ error: 'Shared role names cannot be renamed' });
      return;
    }
    if (newName && SHARED_ROLE_NAMES.some((name) => name.toLowerCase() === newName.toLowerCase())) {
      res.status(409).json({ error: 'Role name already exists' });
      return;
    }
    const permissionIds = data.permissionIds && [...new Set(data.permissionIds)];
    if (permissionIds?.length && await prisma.permission.count({ where: { id: { in: permissionIds } } }) !== permissionIds.length) {
      res.status(400).json({ error: 'Invalid permission ID' });
      return;
    }
    const settings = { description: data.description, isActive: data.isActive, permissionIds };
    await prisma.$transaction(async (tx) => {
      if (newName) {
        await tx.role.update({ where: { id, firmId }, data: { name: newName } });
        await tx.user.updateMany({ where: { roleId: id, firmId }, data: { role: newName } });
      }
      await tx.firmRoleSettings.upsert({
        where: { firmId_roleId: { firmId, roleId: id } },
        create: { firmId, roleId: id, ...settings },
        update: settings,
      });
      await tx.auditLog.create({
        data: {
          action: 'UPDATE_ROLE',
          entity: 'Role',
          entityId: id,
          details: JSON.stringify({ changes: data }),
          userId: req.user!.id,
        },
      });
    });
    const [role] = await listFirmRoles(firmId, id);
    res.json(role);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: err.errors });
      return;
    }
    if ((err as { code?: string }).code === 'P2002') {
      res.status(409).json({ error: 'Role name already exists' });
      return;
    }
    logger.error('Update role error:', err);
    res.status(500).json({ error: 'Failed to update role' });
  }
});

// DELETE /api/admin/roles/:id
router.delete('/roles/:id', authorize('Partner', 'Admin'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const firmId = req.user!.firmId;
    if (!firmId) {
      res.status(400).json({ error: 'Your account is not linked to a firm' });
      return;
    }
    const { id } = req.params;

    const role = await prisma.role.findUnique({
      where: { id, firmId },
      include: { _count: { select: { users: true } } },
    });

    if (!role) {
      res.status(404).json({ error: 'Role not found' });
      return;
    }

    if (role.isSystem) {
      res.status(403).json({ error: 'Cannot delete system roles' });
      return;
    }

    if (role._count.users > 0) {
      res.status(409).json({ error: 'Cannot delete role with assigned users. Reassign users first.' });
      return;
    }

    await prisma.role.delete({ where: { id, firmId } });

    await prisma.auditLog.create({
      data: {
        action: 'DELETE_ROLE',
        entity: 'Role',
        entityId: id,
        details: JSON.stringify({ name: role.name }),
        userId: req.user!.id,
      },
    });

    res.json({ message: 'Role deleted successfully' });
  } catch (err) {
    logger.error('Delete role error:', err);
    res.status(500).json({ error: 'Failed to delete role' });
  }
});

// ─── PERMISSIONS ───

// GET /api/admin/permissions — List all available permissions
router.get('/permissions', authorize('Partner', 'Admin'), async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const permissions = await prisma.permission.findMany({
      orderBy: [{ module: 'asc' }, { action: 'asc' }],
    });
    res.json(permissions);
  } catch (err) {
    logger.error('Fetch permissions error:', err);
    res.status(500).json({ error: 'Failed to fetch permissions' });
  }
});

// ─── USERS ───

// GET /api/admin/users — List all users with roles
router.get('/users', authorize('Partner', 'Admin', 'Manager', 'HR'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const users = await prisma.user.findMany({
      where: { firmId: req.user!.firmId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        initials: true,
        role: true,
        roleId: true,
        roleRef: { select: { id: true, name: true } },
        designation: true,
        phone: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: [{ isActive: 'desc' }, { firstName: 'asc' }],
    });
    res.json(users);
  } catch (err) {
    logger.error('Fetch users error:', err);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// PUT /api/admin/users/:id — Update user (role assignment, toggle active)
const updateUserSchema = z.object({
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  designation: z.string().optional(),
  phone: z.string().optional(),
  roleId: z.string().optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).optional(),
});

router.put('/users/:id', authorize('Partner', 'Admin', 'HR'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const firmId = req.user!.firmId;
    if (!firmId) {
      res.status(400).json({ error: 'Your account is not linked to a firm' });
      return;
    }
    const data = updateUserSchema.parse(req.body);
    const { id } = req.params;

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing || existing.firmId !== firmId) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    if (req.user!.role === 'HR' && ['Partner', 'Admin'].includes(existing.role)) {
      res.status(403).json({ error: 'HR cannot modify Partner or Admin accounts' });
      return;
    }
    if (id === req.user!.id && data.isActive === false) {
      res.status(403).json({ error: 'You cannot deactivate your own account' });
      return;
    }

    // If roleId changes, also update the legacy role string
    let legacyRole: string | undefined;
    if (data.roleId) {
      const role = await findAssignableRole(data.roleId, firmId);
      if (!role) {
        res.status(400).json({ error: 'Invalid role ID' });
        return;
      }
      if (req.user!.role === 'HR' && ['Partner', 'Admin'].includes(role.name)) {
        res.status(403).json({ error: 'HR cannot assign Partner or Admin roles' });
        return;
      }
      legacyRole = role.name;
    }

    const initials = data.firstName && data.lastName
      ? (data.firstName[0] + data.lastName[0]).toUpperCase()
      : undefined;

    if (legacyRole === 'Admin' && !['Partner', 'Admin'].includes(req.user!.role)) {
      res.status(403).json({ error: 'Only Partners or Admins can assign the Admin role' });
      return;
    }
    if (id === req.user!.id && legacyRole && legacyRole !== existing.role) {
      res.status(403).json({ error: 'You cannot change your own role' });
      return;
    }

    const { password, ...profileFields } = data;
    const passwordHash = password ? await bcrypt.hash(password, 12) : undefined;

    const user = await prisma.user.update({
      where: { id },
      data: {
        firstName: profileFields.firstName,
        lastName: profileFields.lastName,
        designation: profileFields.designation,
        phone: profileFields.phone,
        roleId: profileFields.roleId,
        role: legacyRole,
        isActive: profileFields.isActive,
        initials,
        ...(profileFields.isActive === false ? {
          refreshToken: null,
          refreshTokenHash: null,
          sessionStartedAt: null,
          presenceStatus: 'offline',
          presenceUpdatedAt: new Date(),
        } : {}),
        ...(passwordHash
          ? { passwordHash, refreshTokenHash: null, refreshToken: null, mustChangePassword: true }
          : {}),
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        initials: true,
        role: true,
        roleId: true,
        roleRef: { select: { id: true, name: true } },
        designation: true,
        phone: true,
        isActive: true,
      },
    });

    if (!user.isActive || passwordHash || user.role !== existing.role || user.roleId !== existing.roleId) {
      disconnectUserSockets(id);
    }

    if (passwordHash) {
      await prisma.clientPortalUser.updateMany({
        where: { userId: id },
        data: { passwordHash },
      });
    }

    await prisma.auditLog.create({
      data: {
        action: 'UPDATE_USER',
        entity: 'User',
        entityId: user.id,
        details: JSON.stringify({
          changes: {
            ...profileFields,
            ...(passwordHash ? { passwordChanged: true } : {}),
          },
        }),
        userId: req.user!.id,
      },
    });

    res.json(user);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: err.errors });
      return;
    }
    logger.error('Update user error:', err);
    res.status(500).json({ error: 'Failed to update user' });
  }
});

// POST /api/admin/users — Create a new user (admin creates for firm)
const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  roleId: z.string(),
  designation: z.string().optional(),
  phone: z.string().optional(),
});

router.post('/users', authorize('Partner', 'Admin', 'HR'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const firmId = req.user!.firmId;
    if (!firmId) {
      res.status(400).json({ error: 'Your account is not linked to a firm' });
      return;
    }
    const data = createUserSchema.parse(req.body);
    const email = normalizeEmail(data.email);

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }

    const role = await findAssignableRole(data.roleId, firmId);
    if (!role) {
      res.status(400).json({ error: 'Invalid role ID' });
      return;
    }
    if (req.user!.role === 'HR' && ['Partner', 'Admin'].includes(role.name)) {
      res.status(403).json({ error: 'HR cannot create Partner or Admin accounts' });
      return;
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const initials = (data.firstName[0] + data.lastName[0]).toUpperCase();

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName: data.firstName,
        lastName: data.lastName,
        initials,
        role: role.name,
        roleId: role.id,
        designation: data.designation,
        phone: data.phone,
        firmId: req.user!.firmId,
        emailVerified: true,
        mustChangePassword: true,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        initials: true,
        role: true,
        roleId: true,
        roleRef: { select: { id: true, name: true } },
        designation: true,
        phone: true,
        isActive: true,
        createdAt: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        action: 'CREATE_USER',
        entity: 'User',
        entityId: user.id,
        details: JSON.stringify({ email: user.email, role: role.name }),
        userId: req.user!.id,
      },
    });

    res.status(201).json(user);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: err.errors });
      return;
    }
    logger.error('Create user error:', err);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

// ─── FIRM SETTINGS ───

// GET /api/admin/firm — Get firm details
router.get('/firm', authorize('Partner', 'Admin', 'HR'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const firm = await prisma.firm.findFirst({
      where: { users: { some: { id: req.user!.id } } },
    });

    if (!firm) {
      res.status(404).json({ error: 'Firm not found' });
      return;
    }

    res.json(firm);
  } catch (err) {
    logger.error('Fetch firm error:', err);
    res.status(500).json({ error: 'Failed to fetch firm details' });
  }
});

// PUT /api/admin/firm — Update firm settings
const updateFirmSchema = z.object({
  name: z.string().min(1).optional(),
  registrationNo: optionalString,
  pan: optionalString,
  gstin: optionalString,
  address: optionalString,
  city: optionalString,
  state: optionalString,
  pincode: optionalString,
  phone: optionalString,
  email: optionalEmail,
  website: optionalString,
  expenseSubmissionWindowDays: z.number().int().min(1).max(30).optional(),
  bioDeviationMinutes: z.number().int().min(0).max(240).optional(),
  requireTwoFactor: z.boolean().optional(),
});

router.put('/firm', authorize('Partner', 'Admin', 'HR'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const data = updateFirmSchema.parse(req.body);
    if (data.requireTwoFactor !== undefined && req.user!.role !== 'Admin') {
      res.status(403).json({ error: 'Only an Admin can change the two-factor requirement' });
      return;
    }

    if (req.user!.role === 'HR') {
      const keys = Object.keys(data).filter((k) => (data as Record<string, unknown>)[k] !== undefined);
      const allowed = new Set(['expenseSubmissionWindowDays', 'bioDeviationMinutes']);
      if (!keys.length || keys.some((k) => !allowed.has(k))) {
        res.status(403).json({
          error: 'HR can only update expense submission window and biometric deviation minutes',
        });
        return;
      }
    }

    const firm = await prisma.firm.findFirst({
      where: { users: { some: { id: req.user!.id } } },
    });

    if (!firm) {
      res.status(404).json({ error: 'Firm not found' });
      return;
    }

    const updated = await prisma.firm.update({
      where: { id: firm.id },
      data,
    });

    await prisma.auditLog.create({
      data: {
        action: 'UPDATE_FIRM',
        entity: 'Firm',
        entityId: firm.id,
        details: JSON.stringify({ changes: data }),
        userId: req.user!.id,
      },
    });

    res.json(updated);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: err.errors });
      return;
    }
    logger.error('Update firm error:', err);
    res.status(500).json({ error: 'Failed to update firm settings' });
  }
});

// ─── AUDIT LOGS ───

// GET /api/admin/audit-logs — View audit trail
router.get('/audit-logs', authorize('Partner', 'Admin'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const firmId = req.user!.firmId;
    if (!firmId) {
      res.status(400).json({ error: 'Your account is not linked to a firm' });
      return;
    }
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
    const skip = (page - 1) * limit;
    const firmScope = { user: { firmId } };

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where: firmScope,
        include: {
          user: { select: { firstName: true, lastName: true, initials: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.auditLog.count({ where: firmScope }),
    ]);

    res.json({ logs, total, page, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    logger.error('Fetch audit logs error:', err);
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
});

export default router;
