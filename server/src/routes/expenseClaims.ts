import { Router, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import prisma from '../lib/prisma.js';
import { authenticate, authorize, AuthRequest } from '../middleware/auth.js';
import logger from '../lib/logger.js';
import { getEnv } from '../lib/env.js';
import { validateUploadOrRemove } from '../lib/fileSignature.js';
import { validateAmount, validatePartialAmount } from '../lib/expenseClaimPolicy.js';
import { evaluateFoodLateSittingPolicy } from '../lib/foodClaimPolicy.js';
import { verifyLateHoursClaim } from '../lib/lateHoursPolicy.js';
import { getFingerprintLogoffTime } from '../lib/biometricService.js';
import { getComputerLogoffTime } from '../lib/appLogoff.js';
import { attendanceDayFilter } from '../lib/attendanceDates.js';
import { logClaimAudit } from '../lib/claimAudit.js';
import { queueClaimReceiptOcr, recheckBareIdentifierOcr } from '../lib/claimReceiptOcr.js';
import {
  createParticipantsAndApprovals,
  finalizeClaimWithoutManagers,
  recomputeClaimStatus,
  type ParticipantInput,
} from '../lib/claimGroupApproval.js';
import { listLookupValues, LOOKUP_ACTIVITY } from '../lib/hrLookups.js';

const router = Router();
router.use(authenticate);

const uploadDir = path.join(process.cwd(), getEnv().UPLOAD_DIR, 'expense-claims');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: getEnv().MAX_FILE_SIZE_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['.pdf', '.jpg', '.jpeg', '.png'].includes(path.extname(file.originalname).toLowerCase());
    cb(null, ok);
  },
});

/** Browsers sometimes send PDF as octet-stream — normalize from extension. */
function receiptMimeType(file: Express.Multer.File): string {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  return file.mimetype || 'application/octet-stream';
}

const claimInclude = {
  staff: { select: { id: true, firstName: true, lastName: true, email: true } },
  expensePayer: { select: { id: true, firstName: true, lastName: true, firmId: true } },
  visitedBy: { select: { id: true, firstName: true, lastName: true, firmId: true } },
  client: { select: { id: true, name: true, firmId: true } },
  receipts: { select: { id: true, fileName: true, mimeType: true, uploadedAt: true } },
  managerReviewedBy: { select: { firstName: true, lastName: true } },
  participants: {
    include: {
      user: { select: { id: true, firstName: true, lastName: true } },
      client: { select: { id: true, name: true, firmId: true } },
      manager: { select: { id: true, firstName: true, lastName: true } },
    },
  },
  managerApprovals: {
    include: {
      manager: { select: { id: true, firstName: true, lastName: true } },
    },
  },
};

const engagementPick = {
  id: true,
  title: true,
  serviceCode: true,
  financialYear: true,
  type: true,
} as const;

function scopedReference<T extends { firmId: string | null }>(record: T | null | undefined, firmId: string) {
  if (!record || record.firmId !== firmId) return null;
  const { firmId: _firmId, ...fields } = record;
  return fields;
}

/** Load engagement titles without a join, so a removed engagement does not fail the claim read. */
async function hydrateEngagements<
  T extends {
    engagementId: string | null;
    firmId: string;
    client?: { id: string; name: string; firmId: string | null } | null;
    expensePayer?: { id: string; firstName: string; lastName: string; firmId: string | null } | null;
    visitedBy?: { id: string; firstName: string; lastName: string; firmId: string | null } | null;
    participants?: Array<{
      userId: string;
      managerId: string | null;
      engagementId: string | null;
      client?: { id: string; name: string; firmId: string | null } | null;
    }>;
  },
>(rows: T[]) {
  const ids = [
    ...new Set(
      rows
        .flatMap((row) => [row.engagementId, ...(row.participants ?? []).map((p) => p.engagementId)])
        .filter((id): id is string => Boolean(id))
    ),
  ];
  const found = ids.length
    ? await prisma.engagement.findMany({
        where: { id: { in: ids }, firmId: { in: [...new Set(rows.map((row) => row.firmId))] } },
        select: { ...engagementPick, firmId: true },
      })
    : [];
  const byId = new Map(found.map((row) => [row.id, row]));
  return rows.map((row) => ({
    ...row,
    engagement: scopedReference(row.engagementId ? byId.get(row.engagementId) : null, row.firmId),
    client: scopedReference(row.client, row.firmId),
    visitedBy: scopedReference(row.visitedBy, row.firmId),
    expensePayer: scopedReference(row.expensePayer, row.firmId),
    participants: (row.participants ?? []).map((p) => ({
      ...p,
      engagement: scopedReference(p.engagementId ? byId.get(p.engagementId) : null, row.firmId),
      client: scopedReference(p.client, row.firmId),
    })),
  }));
}

function receiptRequiredForClaim(claim: { claimType: string; travelMode?: string | null; receipts: unknown[] }) {
  if (claim.claimType === 'travel' && claim.travelMode === 'own_vehicle') return false;
  return true;
}

function stripOcrForEmployee<T extends { ocrDetectedAmount?: unknown; ocrStatus?: unknown }>(claim: T, role: string): T {
  if (['Partner', 'Admin', 'Manager', 'Accounts'].includes(role)) return claim;
  const { ocrDetectedAmount: _a, ocrStatus: _s, ...rest } = claim as T & Record<string, unknown>;
  return rest as T;
}

type ClaimParties = {
  staffId: string;
  expensePayerId: string | null;
  visitedById: string | null;
  participants: Array<{ userId: string; managerId?: string | null; engagementId?: string | null }>;
};

function hasClaimConflict(claim: ClaimParties, actor: NonNullable<AuthRequest['user']>): boolean {
  const beneficiaries = new Set([
    claim.staffId, claim.expensePayerId, claim.visitedById, ...claim.participants.map((p) => p.userId),
  ].filter(Boolean));
  const allowedSelf = actor.role === 'Manager' && getEnv().EXPENSE_SELF_APPROVER_ID === actor.id &&
    beneficiaries.size === 1;
  return beneficiaries.has(actor.id) && !allowedSelf;
}

async function hasCurrentApprovalScope(
  claim: ClaimParties & { firmId: string },
  actor: NonNullable<AuthRequest['user']>
): Promise<boolean> {
  const assigned = claim.participants.filter((participant) => participant.managerId === actor.id);
  if (!assigned.length || hasClaimConflict(claim, actor)) return false;

  const engagementIds = assigned.map((participant) => participant.engagementId)
    .filter((id): id is string => Boolean(id));
  const [reports, engagements] = await Promise.all([
    prisma.user.findMany({
      where: { id: { in: assigned.map((participant) => participant.userId) }, firmId: claim.firmId, reportsToId: actor.id },
      select: { id: true },
    }),
    prisma.engagement.findMany({
      where: {
        id: { in: engagementIds },
        firmId: claim.firmId,
        OR: [{ managerId: actor.id }, { partnerInChargeId: actor.id }],
      },
      select: { id: true },
    }),
  ]);
  const reportIds = new Set(reports.map(({ id }) => id));
  const assignedEngagementIds = new Set(engagements.map(({ id }) => id));
  return assigned.every((participant) =>
    reportIds.has(participant.userId) ||
    (participant.engagementId && assignedEngagementIds.has(participant.engagementId)) ||
    (participant.userId === actor.id && actor.role === 'Manager' && getEnv().EXPENSE_SELF_APPROVER_ID === actor.id)
  );
}

async function canViewClaimEvidence(
  claim: ClaimParties & { firmId: string; managerApprovals: Array<{ managerId: string }> },
  actor: NonNullable<AuthRequest['user']>
): Promise<boolean> {
  if (hasClaimConflict(claim, actor)) return false;
  if (actor.role === 'Admin') return true;
  return ['Manager', 'Partner'].includes(actor.role) &&
    claim.managerApprovals.some((approval) => approval.managerId === actor.id) &&
    await hasCurrentApprovalScope(claim, actor);
}

function claimWithoutAttendance<T extends { policyFlags: Prisma.JsonValue }>(claim: T): T {
  return { ...claim, policyFlags: null };
}

async function findFirmClaim(req: AuthRequest, id: string) {
  return prisma.expenseClaim.findFirst({
    where: { id, firmId: req.user!.firmId! },
    include: { receipts: true, participants: true, managerApprovals: true },
  });
}

async function buildFoodPolicyFlags(
  staffId: string,
  expenseDate: Date,
  knownFingerprint?: string | null
) {
  const late = await prisma.lateHoursClaim.findFirst({
    where: { staffId, date: expenseDate, status: 'approved' },
    select: { actualEndTime: true },
  });
  const att = await prisma.attendance.findFirst({
    where: { userId: staffId, date: attendanceDayFilter(expenseDate) },
    select: { location: true, checkOut: true },
  });
  const [computerLogoffTime, fingerprintLogoffTime] = await Promise.all([
    getComputerLogoffTime(staffId, expenseDate),
    knownFingerprint !== undefined ? Promise.resolve(knownFingerprint) : getFingerprintLogoffTime(staffId, expenseDate),
  ]);

  const location = att?.location || 'Office';
  const officeDay = location === 'Office';
  // Office: Bio Out is departure evidence. Client Place / WFH: approved App Out.
  const departureTime = officeDay
    ? fingerprintLogoffTime || computerLogoffTime
    : computerLogoffTime || late?.actualEndTime || null;
  const departureSource = officeDay
    ? fingerprintLogoffTime
      ? 'bio'
      : computerLogoffTime
        ? 'app'
        : 'none'
    : computerLogoffTime
      ? 'app'
      : 'none';

  const endTime = late?.actualEndTime ?? departureTime;
  const sitting = evaluateFoodLateSittingPolicy(expenseDate, endTime);

  const extraReasons: string[] = [];
  if (officeDay && !fingerprintLogoffTime) extraReasons.push('Missing biometric Out — review');
  if (!officeDay && !computerLogoffTime) extraReasons.push('Missing app Out for Client Place / WFH — review');
  if (
    officeDay &&
    fingerprintLogoffTime &&
    computerLogoffTime &&
    fingerprintLogoffTime !== computerLogoffTime
  ) {
    extraReasons.push('App Out and Bio Out conflict — review');
  }

  const logoff = endTime
    ? verifyLateHoursClaim({
        actualEndTime: endTime,
        computerLogoffTime: officeDay ? computerLogoffTime : computerLogoffTime,
        fingerprintLogoffTime: officeDay ? fingerprintLogoffTime : fingerprintLogoffTime,
      })
    : {
        flagged: extraReasons.length > 0 || (!computerLogoffTime && !fingerprintLogoffTime),
        flagReason:
          extraReasons[0] ||
          (!computerLogoffTime && !fingerprintLogoffTime
            ? 'No computer or biometric log-off record for this date'
            : null),
        computerMismatchMinutes: null,
        fingerprintMismatchMinutes: null,
      };

  const logoffMismatch = logoff.flagged || extraReasons.length > 0;
  const logoffMismatchReason = [logoff.flagReason, ...extraReasons].filter(Boolean).join('; ') || null;

  return {
    ...sitting,
    computerLogoffTime,
    fingerprintLogoffTime,
    departureTime,
    departureSource,
    location,
    logoffMismatch,
    logoffMismatchReason,
  };
}

type StoredFoodFlags = {
  fingerprintLogoffTime?: string | null;
  people?: Array<{ userId: string; fingerprintLogoffTime?: string | null }>;
};

function storedFoodFlags(value: Prisma.JsonValue | null): StoredFoodFlags {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as StoredFoodFlags;
}

/** Other non-rejected food claims covering the same person on the same calendar day. */
async function sameDayFoodDuplicateMap(
  firmId: string,
  expenseDate: Date,
  userIds: string[],
  excludeClaimId?: string
): Promise<Map<string, string[]>> {
  const unique = [...new Set(userIds.filter(Boolean))];
  const out = new Map<string, string[]>();
  if (unique.length === 0) return out;

  const rows = await prisma.expenseClaimParticipant.findMany({
    where: {
      userId: { in: unique },
      claim: {
        firmId,
        claimType: 'food',
        expenseDate,
        claimStatus: { not: 'rejected' },
        ...(excludeClaimId ? { id: { not: excludeClaimId } } : {}),
      },
    },
    select: { userId: true, claimId: true },
  });

  for (const row of rows) {
    const list = out.get(row.userId) ?? [];
    if (!list.includes(row.claimId)) list.push(row.claimId);
    out.set(row.userId, list);
  }
  return out;
}

/** Attendance punch can land after submit, so manager views re-read app log-off. */
async function withFreshAppLogoff<
  T extends {
    id: string;
    firmId: string;
    claimType: string;
    expenseDate: Date;
    expensePayerId: string | null;
    staffId: string;
    policyFlags: Prisma.JsonValue;
    participants?: Array<{ userId: string }>;
  },
>(claim: T): Promise<T> {
  if (claim.claimType !== 'food') return claim;
  const existing = storedFoodFlags(claim.policyFlags);
  const payerId = claim.expensePayerId ?? claim.staffId;
  const payerFlags = await buildFoodPolicyFlags(
    payerId,
    claim.expenseDate,
    existing.fingerprintLogoffTime ?? null
  );
  const personIds =
    Array.isArray(existing.people) && existing.people.length > 0
      ? existing.people.map((p) => p.userId)
      : (claim.participants ?? []).map((p) => p.userId);
  const dupMap = await sameDayFoodDuplicateMap(claim.firmId, claim.expenseDate, personIds, claim.id);
  const people =
    personIds.length > 0
      ? await Promise.all(
          personIds.map(async (userId) => {
            const prior = Array.isArray(existing.people)
              ? existing.people.find((p) => p.userId === userId)
              : undefined;
            const flags = await buildFoodPolicyFlags(
              userId,
              claim.expenseDate,
              prior?.fingerprintLogoffTime ?? null
            );
            const duplicateClaimIds = dupMap.get(userId) ?? [];
            return {
              ...prior,
              userId,
              ...flags,
              duplicateSameDay: duplicateClaimIds.length > 0,
              ...(duplicateClaimIds.length > 0 ? { duplicateClaimIds } : {}),
            };
          })
        )
      : undefined;
  return {
    ...claim,
    policyFlags: { ...existing, ...payerFlags, ...(people ? { people } : {}) } as Prisma.JsonValue,
  };
}

const participantSchema = z.object({
  userId: z.string().min(1),
  engagementId: z.string().optional(),
  clientId: z.string().optional(),
  workType: z.string().optional(),
  workTypeOther: z.string().optional(),
  notes: z.string().optional(),
  managerId: z.string().optional(),
});

const createSchema = z.object({
  claimType: z.enum(['food', 'travel']),
  amount: z.number().positive(),
  expensePayerId: z.string().optional(),
  engagementId: z.string().optional(),
  clientId: z.string().optional(),
  workType: z.string().optional(),
  workTypeOther: z.string().optional(),
  expenseDate: z.string(),
  description: z.string().optional(),
  /** Claim-level approver; applied to participants that omit managerId. */
  managerId: z.string().optional(),
  participants: z.array(participantSchema).optional(),
  // Travel v0.2
  travelTime: z.string().optional(),
  jurisdiction: z.string().optional(),
  centreState: z.string().optional(),
  location: z.string().optional(),
  mapLink: z.string().optional(),
  visitedById: z.string().optional(),
  period: z.string().optional(),
  issue: z.string().optional(),
  replyFromDepartment: z.string().optional(),
  travelMode: z.enum(['cab', 'own_vehicle']).optional(),
});

function canSubmit(role: string) {
  return ['Intern', 'Staff', 'Partner', 'Admin', 'Manager'].includes(role);
}

async function getOwnPendingApproval(claimId: string, userId: string) {
  return prisma.expenseClaimManagerApproval.findFirst({
    where: { claimId, managerId: userId, status: 'pending' },
  });
}

/** POST /api/expense-claims */
router.post('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!canSubmit(req.user!.role)) {
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }
    const body = createSchema.parse(req.body);
    const amountErr = validateAmount(body.amount);
    if (amountErr) {
      res.status(400).json({ error: amountErr });
      return;
    }

    if (body.claimType === 'travel') {
      const missing: string[] = [];
      if (!body.travelTime?.trim()) missing.push('travelTime');
      if (!body.jurisdiction?.trim()) missing.push('jurisdiction');
      if (!body.location?.trim()) missing.push('location');
      if (!body.period?.trim()) missing.push('period');
      if (!body.issue?.trim()) missing.push('issue');
      if (!body.travelMode) missing.push('travelMode');
      if (missing.length) {
        res.status(400).json({ error: `Travel claim requires: ${missing.join(', ')}` });
        return;
      }
    }

    const participantRows: ParticipantInput[] =
      body.participants && body.participants.length > 0
        ? body.participants.map((p) => ({
            ...p,
            notes: p.notes?.trim() || undefined,
            managerId: p.managerId ?? body.managerId,
          }))
        : [
            {
              userId: body.claimType === 'travel' && body.visitedById ? body.visitedById : req.user!.id,
              engagementId: body.engagementId,
              clientId: body.clientId,
              workType: body.workType,
              workTypeOther: body.workTypeOther,
              managerId: body.managerId,
            },
          ];

    const visitedById = body.claimType === 'travel' ? body.visitedById?.trim() || undefined : undefined;

    const firm = await prisma.firm.findFirst({
      where: { id: req.user!.firmId! },
      select: { expenseSubmissionWindowDays: true },
    });
    const windowDays = firm?.expenseSubmissionWindowDays ?? 3;
    const expenseDate = new Date(body.expenseDate);
    if (Number.isNaN(expenseDate.getTime())) {
      res.status(400).json({ error: 'Invalid expense date' });
      return;
    }
    const today = new Date();
    const startExpense = Date.UTC(
      expenseDate.getUTCFullYear(),
      expenseDate.getUTCMonth(),
      expenseDate.getUTCDate()
    );
    const startToday = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
    const daysLate = Math.floor((startToday - startExpense) / 86_400_000);
    if (daysLate < 0) {
      res.status(400).json({ error: 'Expense date cannot be in the future' });
      return;
    }
    if (daysLate > windowDays) {
      res.status(400).json({
        error: `Claims must be submitted within ${windowDays} day(s) of the expense date (T+${windowDays})`,
      });
      return;
    }

    const actor = req.user!;
    const firmId = actor.firmId!;
    const payerId = body.expensePayerId ?? actor.id;
    const headerEng = body.engagementId ?? participantRows[0]?.engagementId;
    const headerClient = body.clientId ?? participantRows[0]?.clientId;
    const parties = { staffId: actor.id, expensePayerId: payerId, visitedById: visitedById ?? null, participants: participantRows };

    const userIds = [...new Set([actor.id, payerId, ...(visitedById ? [visitedById] : []), ...participantRows.map((p) => p.userId)])];
    const engagementIds = [...new Set([headerEng, ...participantRows.map((p) => p.engagementId)].filter((id): id is string => Boolean(id)))];
    const clientIds = [...new Set([headerClient, ...participantRows.map((p) => p.clientId)].filter((id): id is string => Boolean(id)))];
    const [users, engagements, clients, approvers] = await Promise.all([
      prisma.user.findMany({
        where: { id: { in: userIds }, firmId, isActive: true, role: { not: 'Client' } },
        select: { id: true, reportsToId: true },
      }),
      prisma.engagement.findMany({
        where: { id: { in: engagementIds }, firmId },
        select: { id: true, clientId: true, managerId: true, partnerInChargeId: true },
      }),
      prisma.client.findMany({ where: { id: { in: clientIds }, firmId }, select: { id: true } }),
      prisma.user.findMany({
        where: { firmId, isActive: true, role: { in: ['Partner', 'Admin', 'Manager'] } },
        select: { id: true, role: true },
      }),
    ]);
    if (users.length !== userIds.length || engagements.length !== engagementIds.length || clients.length !== clientIds.length) {
      res.status(400).json({ error: 'A claim reference is not available in your firm' });
      return;
    }
    const engagementById = new Map(engagements.map((engagement) => [engagement.id, engagement]));
    const userById = new Map(users.map((user) => [user.id, user]));
    const approverById = new Map(approvers.map((approver) => [approver.id, approver]));
    const pairs = [...participantRows, { engagementId: headerEng, clientId: headerClient }];
    if (pairs.some(({ engagementId, clientId }) =>
      engagementId && clientId && engagementById.get(engagementId)?.clientId !== clientId
    )) {
      res.status(400).json({ error: 'Engagement and client do not match' });
      return;
    }
    for (const participant of participantRows) {
      const engagement = participant.engagementId ? engagementById.get(participant.engagementId) : undefined;
      const possible = [
        userById.get(participant.userId)?.reportsToId,
        engagement?.managerId,
        engagement?.partnerInChargeId,
        participant.userId === getEnv().EXPENSE_SELF_APPROVER_ID ? participant.userId : undefined,
      ];
      participant.managerId = possible.find((id): id is string => {
        const candidate = id ? approverById.get(id) : undefined;
        return Boolean(candidate && !hasClaimConflict(parties, { ...actor, ...candidate }));
      });
      if (!participant.managerId) {
        res.status(400).json({ error: 'No independent reporting or engagement approver is configured for a participant' });
        return;
      }
    }

    const headerWork = body.workType ?? participantRows[0]?.workType ?? (body.claimType === 'travel' ? 'Travel' : 'Food');

    let policyFlags: Record<string, unknown> | undefined;
    if (body.claimType === 'food') {
      const coveredIds = [...new Set(participantRows.map((p) => p.userId))];
      const dupMap = await sameDayFoodDuplicateMap(req.user!.firmId!, expenseDate, coveredIds);
      const perPerson = await Promise.all(
        coveredIds.map(async (uid) => {
          const flags = await buildFoodPolicyFlags(uid, expenseDate);
          const duplicateClaimIds = dupMap.get(uid) ?? [];
          return {
            userId: uid,
            ...flags,
            duplicateSameDay: duplicateClaimIds.length > 0,
            ...(duplicateClaimIds.length > 0 ? { duplicateClaimIds } : {}),
          };
        })
      );
      const payerFlags = await buildFoodPolicyFlags(payerId, expenseDate);
      policyFlags = {
        ...payerFlags,
        people: perPerson,
        lateSittingException:
          perPerson.some((f) => f.lateSittingException) || !!payerFlags.lateSittingException,
        lateSittingReason:
          perPerson.find((f) => f.lateSittingReason)?.lateSittingReason ?? payerFlags.lateSittingReason,
        logoffMismatch: perPerson.some((f) => f.logoffMismatch) || !!payerFlags.logoffMismatch,
        logoffMismatchReason:
          perPerson.find((f) => f.logoffMismatchReason)?.logoffMismatchReason ??
          payerFlags.logoffMismatchReason,
      };
    }

    const claim = await prisma.$transaction(async (tx) => {
      const newClaim = await tx.expenseClaim.create({
        data: {
          firmId: req.user!.firmId!,
          staffId: req.user!.id,
          expensePayerId: payerId,
          claimType: body.claimType,
          expenseDate,
          amount: body.amount,
          engagementId: headerEng,
          clientId: headerClient,
          workType: headerWork,
          workTypeOther: body.workTypeOther ?? participantRows[0]?.workTypeOther,
          description: body.description ?? participantRows.find((p) => p.notes)?.notes,
          travelTime: body.travelTime,
          jurisdiction: body.jurisdiction,
          centreState: body.centreState,
          location: body.location,
          mapLink: body.mapLink,
          visitedById,
          period: body.period,
          issue: body.issue,
          replyFromDepartment: body.replyFromDepartment,
          travelMode: body.travelMode,
          policyFlags: policyFlags != null ? (policyFlags as Prisma.InputJsonValue) : undefined,
          participantCount: participantRows.length,
          claimStatus: 'pending_approval',
          processingStatus: 'unprocessed',
          ocrStatus: 'pending',
        },
      });
      await createParticipantsAndApprovals(newClaim.id, body.amount, participantRows, tx);
      return newClaim;
    });
    await logClaimAudit(claim.id, 'submitted', req.user!.id, {
      claimType: body.claimType,
      amount: body.amount,
      participantCount: participantRows.length,
    });

    const full = await prisma.expenseClaim.findUnique({ where: { id: claim.id }, include: claimInclude });
    const [hydrated] = full ? await hydrateEngagements([full]) : [];
    res.status(201).json(stripOcrForEmployee(claimWithoutAttendance(hydrated!), req.user!.role));
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: err.errors });
      return;
    }
    logger.error('Create claim error', { error: (err as Error).message });
    res.status(500).json({ error: 'Failed to create claim' });
  }
});

router.post('/:id/receipts', upload.array('files', 10), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const claim = await findFirmClaim(req, String(req.params.id));
    if (!claim) {
      res.status(404).json({ error: 'Claim not found' });
      return;
    }
    if (claim.staffId !== req.user!.id && !['Partner', 'Admin'].includes(req.user!.role)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    if (claim.claimStatus !== 'pending_approval') {
      res.status(400).json({ error: 'Claim is not editable' });
      return;
    }
    const files = (req.files as Express.Multer.File[]) ?? [];
    if (files.length === 0) {
      res.status(400).json({ error: 'No files uploaded' });
      return;
    }
    const created = [];
    for (const file of files) {
      const sigErr = validateUploadOrRemove(file.path, file.originalname);
      if (sigErr) {
        res.status(400).json({ error: sigErr });
        return;
      }
      created.push(
        await prisma.expenseClaimReceipt.create({
          data: {
            expenseClaimId: claim.id,
            fileName: file.originalname,
            storagePath: file.path,
            mimeType: receiptMimeType(file),
          },
        })
      );
    }
    await prisma.expenseClaim.update({ where: { id: claim.id }, data: { ocrStatus: 'pending' } });
    queueClaimReceiptOcr(claim.id);
    res.status(201).json({ receipts: created });
  } catch {
    res.status(500).json({ error: 'Failed to upload receipts' });
  }
});

router.post('/:id/reocr', authorize('Partner', 'Admin', 'Manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const claim = await findFirmClaim(req, String(req.params.id));
    if (!claim) {
      res.status(404).json({ error: 'Claim not found' });
      return;
    }
    if (claim.receipts.length === 0) {
      res.status(400).json({ error: 'No receipts' });
      return;
    }
    await prisma.expenseClaim.update({ where: { id: claim.id }, data: { ocrStatus: 'pending' } });
    queueClaimReceiptOcr(claim.id);
    res.json({ ok: true, ocrStatus: 'pending' });
  } catch {
    res.status(500).json({ error: 'Failed to re-run OCR' });
  }
});

router.get('/receipts/:receiptId/download', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const receipt = await prisma.expenseClaimReceipt.findFirst({
      where: { id: String(req.params.receiptId), expenseClaim: { firmId: req.user!.firmId! } },
      include: { expenseClaim: { select: { id: true, staffId: true, expensePayerId: true } } },
    });
    if (!receipt) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    const role = req.user!.role;
    const ok =
      receipt.expenseClaim.staffId === req.user!.id ||
      receipt.expenseClaim.expensePayerId === req.user!.id ||
      ['Partner', 'Admin', 'Manager', 'Accounts'].includes(role) ||
      (await prisma.expenseClaimParticipant.findFirst({
        where: { claimId: receipt.expenseClaim.id, userId: req.user!.id },
        select: { id: true },
      })) != null;
    if (!ok) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    if (!fs.existsSync(receipt.storagePath)) {
      res.status(404).json({ error: 'File missing' });
      return;
    }
    res.download(path.resolve(receipt.storagePath), receipt.fileName);
  } catch {
    res.status(500).json({ error: 'Download failed' });
  }
});

router.get('/mine', async (req: AuthRequest, res: Response): Promise<void> => {
  if (!canSubmit(req.user!.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const claims = await prisma.expenseClaim.findMany({
    where: {
      firmId: req.user!.firmId!,
      OR: [
        { staffId: req.user!.id },
        { expensePayerId: req.user!.id },
        { participants: { some: { userId: req.user!.id } } },
      ],
    },
    include: claimInclude,
    orderBy: { createdAt: 'desc' },
  });
  const hydrated = await hydrateEngagements(claims);
  res.json({ claims: hydrated.map((c) => stripOcrForEmployee(claimWithoutAttendance(c), req.user!.role)) });
});

/** DELETE /api/expense-claims/:id — submitter rollback when no receipts (orphan after failed upload) */
router.delete('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const claim = await findFirmClaim(req, String(req.params.id));
    if (!claim || claim.staffId !== req.user!.id) {
      res.status(404).json({ error: 'Claim not found' });
      return;
    }
    if (claim.claimStatus !== 'pending_approval' || claim.receipts.length > 0) {
      res.status(400).json({ error: 'Only pending claims without receipts can be deleted' });
      return;
    }
    await prisma.expenseClaimManagerApproval.deleteMany({ where: { claimId: claim.id } });
    await prisma.expenseClaimParticipant.deleteMany({ where: { claimId: claim.id } });
    await prisma.expenseClaim.delete({ where: { id: claim.id } });
    res.json({ ok: true });
  } catch (err) {
    logger.error('Delete claim error', { error: (err as Error).message });
    res.status(500).json({ error: 'Failed to delete claim' });
  }
});

/** Fix claims marked rejected while other managers still have pending/approved rows. */
async function healWronglyRejectedClaims(firmId: string): Promise<void> {
  const broken = await prisma.expenseClaim.findMany({
    where: {
      firmId,
      claimStatus: 'rejected',
      managerApprovals: { some: { status: { not: 'rejected' } } },
    },
    select: { id: true },
    take: 50,
  });
  for (const row of broken) {
    await recomputeClaimStatus(row.id);
  }
}

/** Approver Food-Travel inbox. ?status=pending|approved|rejected|all (default pending). */
router.get('/pending', authorize('Partner', 'Admin', 'Manager'), async (req: AuthRequest, res: Response) => {
  const role = req.user!.role;
  const uid = req.user!.id;
  const firmId = req.user!.firmId!;
  const viewRaw = String(req.query.status || 'pending').toLowerCase();
  const view = ['pending', 'approved', 'rejected', 'all'].includes(viewRaw) ? viewRaw : 'pending';

  await healWronglyRejectedClaims(firmId);

  let where: Prisma.ExpenseClaimWhereInput;
  if (role === 'Admin') {
    if (view === 'pending') {
      where = { firmId, claimStatus: { in: ['pending_approval', 'partially_approved'] } };
    } else if (view === 'approved') {
      where = { firmId, claimStatus: { in: ['approved', 'partially_approved'] } };
    } else if (view === 'rejected') {
      where = { firmId, claimStatus: 'rejected' };
    } else {
      where = { firmId };
    }
  } else if (view === 'pending') {
    where = {
      firmId,
      claimStatus: { in: ['pending_approval', 'partially_approved'] },
      managerApprovals: { some: { managerId: uid, status: 'pending' } },
    };
  } else if (view === 'approved') {
    where = {
      firmId,
      managerApprovals: {
        some: { managerId: uid, status: { in: ['approved', 'partially_approved'] } },
      },
    };
  } else if (view === 'rejected') {
    where = {
      firmId,
      managerApprovals: { some: { managerId: uid, status: 'rejected' } },
    };
  } else {
    where = {
      firmId,
      managerApprovals: { some: { managerId: uid } },
    };
  }

  const claims = await prisma.expenseClaim.findMany({
    where,
    include: claimInclude,
    orderBy: view === 'pending' ? { submittedAt: 'asc' } : { submittedAt: 'desc' },
    take: view === 'pending' ? undefined : 100,
  });
  const hydrated = await hydrateEngagements(claims);
  const fresh = await Promise.all(hydrated.map(async (claim) => await canViewClaimEvidence(claim, req.user!)
    ? withFreshAppLogoff(claim) : claimWithoutAttendance(claim)));
  for (const claim of fresh) recheckBareIdentifierOcr(claim);
  res.json({ claims: fresh, status: view });
});

router.get('/approved', authorize('Partner', 'Admin', 'Manager', 'Accounts'), async (req: AuthRequest, res: Response) => {
  const claims = await prisma.expenseClaim.findMany({
    where: {
      firmId: req.user!.firmId!,
      claimStatus: { in: ['approved', 'partially_approved'] },
      processingStatus: 'unprocessed',
    },
    include: claimInclude,
    orderBy: { managerReviewedAt: 'asc' },
  });
  const hydrated = await hydrateEngagements(claims);
  const fresh = await Promise.all(hydrated.map(async (claim) => await canViewClaimEvidence(claim, req.user!)
    ? withFreshAppLogoff(claim) : claimWithoutAttendance(claim)));
  for (const claim of fresh) recheckBareIdentifierOcr(claim);
  res.json({ claims: fresh });
});

router.patch('/:id/approve', authorize('Partner', 'Admin', 'Manager'), async (req: AuthRequest, res: Response) => {
  const existing = await findFirmClaim(req, String(req.params.id));
  if (!existing || !['pending_approval', 'partially_approved'].includes(existing.claimStatus)) {
    res.status(400).json({ error: 'Claim not pending' });
    return;
  }
  if (receiptRequiredForClaim(existing) && existing.receipts.length === 0) {
    res.status(400).json({ error: 'Receipt required' });
    return;
  }

  if (hasClaimConflict(existing, req.user!)) {
    res.status(403).json({ error: 'This claim requires an independent approver' });
    return;
  }
  const own = await hasCurrentApprovalScope(existing, req.user!)
    ? await getOwnPendingApproval(existing.id, req.user!.id)
    : null;
  if (own) {
    const decision = await prisma.expenseClaimManagerApproval.updateMany({
      where: { id: own.id, status: 'pending' },
      data: {
        status: 'approved',
        approvedAmount: own.teamAmount,
        reviewedById: req.user!.id,
        reviewedAt: new Date(),
      },
    });
    if (!decision.count) {
      res.status(409).json({ error: 'This approval has already been decided' });
      return;
    }
    await recomputeClaimStatus(existing.id);
    await logClaimAudit(existing.id, 'approved', req.user!.id, { managerId: req.user!.id });
  } else if (req.user!.role === 'Admin') {
    const approvalCount = await prisma.expenseClaimManagerApproval.count({ where: { claimId: existing.id } });
    if (approvalCount === 0) {
      await finalizeClaimWithoutManagers(existing.id, req.user!.id, {
        approvedAmount: Number(existing.amount),
        status: 'approved',
      });
    } else {
      await prisma.expenseClaimManagerApproval.updateMany({
        where: { claimId: existing.id, status: 'pending' },
        data: {
          status: 'approved',
          reviewedById: req.user!.id,
          reviewedAt: new Date(),
        },
      });
      const approvals = await prisma.expenseClaimManagerApproval.findMany({ where: { claimId: existing.id } });
      for (const a of approvals) {
        if (a.approvedAmount == null) {
          await prisma.expenseClaimManagerApproval.update({
            where: { id: a.id },
            data: { approvedAmount: a.teamAmount },
          });
        }
      }
      await recomputeClaimStatus(existing.id);
    }
    await logClaimAudit(existing.id, 'approved', req.user!.id, { override: true });
  } else {
    res.status(403).json({ error: 'No pending approval for you' });
    return;
  }

  const claim = await prisma.expenseClaim.findUnique({ where: { id: existing.id }, include: claimInclude });
  const [hydrated] = claim ? await hydrateEngagements([claim]) : [];
  res.json(hydrated ?? null);
});

router.patch('/:id/reject', authorize('Partner', 'Admin', 'Manager'), async (req: AuthRequest, res: Response) => {
  const body = z.object({ reason: z.string().min(1) }).parse(req.body);
  const existing = await findFirmClaim(req, String(req.params.id));
  if (!existing || !['pending_approval', 'partially_approved'].includes(existing.claimStatus)) {
    res.status(400).json({ error: 'Claim not pending' });
    return;
  }

  if (hasClaimConflict(existing, req.user!)) {
    res.status(403).json({ error: 'This claim requires an independent approver' });
    return;
  }
  const own = await hasCurrentApprovalScope(existing, req.user!)
    ? await getOwnPendingApproval(existing.id, req.user!.id)
    : null;
  if (own) {
    const decision = await prisma.expenseClaimManagerApproval.updateMany({
      where: { id: own.id, status: 'pending' },
      data: {
        status: 'rejected',
        rejectReasonInternal: body.reason,
        reviewedById: req.user!.id,
        reviewedAt: new Date(),
      },
    });
    if (!decision.count) {
      res.status(409).json({ error: 'This approval has already been decided' });
      return;
    }
    await recomputeClaimStatus(existing.id);
  } else if (req.user!.role === 'Admin') {
    await prisma.expenseClaim.update({
      where: { id: existing.id },
      data: {
        claimStatus: 'rejected',
        rejectReasonInternal: body.reason,
        managerReviewedById: req.user!.id,
        managerReviewedAt: new Date(),
      },
    });
    await prisma.expenseClaimManagerApproval.updateMany({
      where: { claimId: existing.id },
      data: { status: 'rejected', rejectReasonInternal: body.reason },
    });
  } else {
    res.status(403).json({ error: 'No pending approval for you' });
    return;
  }
  await logClaimAudit(existing.id, 'rejected', req.user!.id, { reason: body.reason });
  const claim = await prisma.expenseClaim.findUnique({ where: { id: existing.id }, include: claimInclude });
  const [hydrated] = claim ? await hydrateEngagements([claim]) : [];
  res.json(hydrated ?? null);
});

router.patch('/:id/partial-approve', authorize('Partner', 'Admin', 'Manager'), async (req: AuthRequest, res: Response) => {
  const body = z.object({ approvedAmount: z.number().positive(), reason: z.string().min(1) }).parse(req.body);
  const existing = await findFirmClaim(req, String(req.params.id));
  if (!existing || !['pending_approval', 'partially_approved'].includes(existing.claimStatus)) {
    res.status(400).json({ error: 'Claim not pending' });
    return;
  }
  if (receiptRequiredForClaim(existing) && existing.receipts.length === 0) {
    res.status(400).json({ error: 'Receipt required' });
    return;
  }

  if (hasClaimConflict(existing, req.user!)) {
    res.status(403).json({ error: 'This claim requires an independent approver' });
    return;
  }
  const own = await hasCurrentApprovalScope(existing, req.user!)
    ? await getOwnPendingApproval(existing.id, req.user!.id)
    : null;
  if (own) {
    const partialErr = validatePartialAmount(Number(own.teamAmount), body.approvedAmount);
    if (partialErr) {
      res.status(400).json({ error: partialErr });
      return;
    }
    const decision = await prisma.expenseClaimManagerApproval.updateMany({
      where: { id: own.id, status: 'pending' },
      data: {
        status: 'partially_approved',
        approvedAmount: body.approvedAmount,
        partialApproveReason: body.reason,
        reviewedById: req.user!.id,
        reviewedAt: new Date(),
      },
    });
    if (!decision.count) {
      res.status(409).json({ error: 'This approval has already been decided' });
      return;
    }
    await recomputeClaimStatus(existing.id);
    await logClaimAudit(existing.id, 'partially_approved', req.user!.id, {
      managerId: req.user!.id,
      approved: body.approvedAmount,
      reason: body.reason,
    });
  } else if (req.user!.role === 'Admin') {
    const partialErr = validatePartialAmount(Number(existing.amount), body.approvedAmount);
    if (partialErr) {
      res.status(400).json({ error: partialErr });
      return;
    }
    const approvalCount = await prisma.expenseClaimManagerApproval.count({ where: { claimId: existing.id } });
    if (approvalCount === 0) {
      await finalizeClaimWithoutManagers(existing.id, req.user!.id, {
        approvedAmount: body.approvedAmount,
        status: 'partially_approved',
        reason: body.reason,
      });
    } else {
      // Mark all pending manager rows as partially_approved proportionally to team share
      const pending = await prisma.expenseClaimManagerApproval.findMany({
        where: { claimId: existing.id, status: 'pending' },
      });
      const pendingSum = pending.reduce((s, a) => s + Number(a.teamAmount), 0) || Number(existing.amount);
      for (const a of pending) {
        const slice =
          Math.round((body.approvedAmount * (Number(a.teamAmount) / pendingSum)) * 100) / 100;
        await prisma.expenseClaimManagerApproval.update({
          where: { id: a.id },
          data: {
            status: 'partially_approved',
            approvedAmount: slice,
            partialApproveReason: body.reason,
            reviewedById: req.user!.id,
            reviewedAt: new Date(),
          },
        });
      }
      await recomputeClaimStatus(existing.id);
    }
    await logClaimAudit(existing.id, 'partially_approved', req.user!.id, {
      claimed: existing.amount,
      approved: body.approvedAmount,
      reason: body.reason,
    });
    const claim = await prisma.expenseClaim.findUnique({ where: { id: existing.id }, include: claimInclude });
    const [hydrated] = claim ? await hydrateEngagements([claim]) : [];
    res.json(hydrated ?? null);
    return;
  } else {
    res.status(403).json({ error: 'No pending approval for you' });
    return;
  }

  const claim = await prisma.expenseClaim.findUnique({ where: { id: existing.id }, include: claimInclude });
  const [hydrated] = claim ? await hydrateEngagements([claim]) : [];
  res.json(hydrated ?? null);
});

router.get('/meta/work-types', async (req: AuthRequest, res: Response) => {
  const firmId = req.user?.firmId;
  const fallback = ['Audit', 'GST Return', 'IT Return', 'Stat Audit', 'Consultation', 'Internal', 'Travel', 'Other'];
  let activities = fallback;
  if (firmId) {
    const fromLookup = await listLookupValues(firmId, LOOKUP_ACTIVITY);
    if (fromLookup.length > 0) activities = fromLookup;
  }
  res.json({
    workTypes: fallback,
    activityClassifications: activities,
  });
});

router.get('/meta/staff', authorize('Partner', 'Admin', 'Manager', 'Staff', 'Intern'), async (req: AuthRequest, res: Response) => {
  const staff = await prisma.user.findMany({
    where: { firmId: req.user!.firmId!, isActive: true, role: { in: ['Intern', 'Staff', 'Manager'] } },
    select: { id: true, firstName: true, lastName: true, reportsToId: true },
    orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
  });
  res.json({ staff });
});

/** Clients + Manager/Partner list for claim forms (Articles / Staff). */
router.get('/meta/form-options', authorize('Partner', 'Admin', 'Manager', 'Staff', 'Intern'), async (req: AuthRequest, res: Response) => {
  const firmId = req.user!.firmId!;
  const [clients, approvers, activities] = await Promise.all([
    prisma.client.findMany({
      where: { firmId, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
      take: 500,
    }),
    prisma.user.findMany({
      where: { firmId, isActive: true, role: { in: ['Partner', 'Admin', 'Manager'] } },
      select: { id: true, firstName: true, lastName: true, role: true },
      orderBy: [{ role: 'asc' }, { firstName: 'asc' }, { lastName: 'asc' }],
    }),
    listLookupValues(firmId, LOOKUP_ACTIVITY),
  ]);
  const fallback = ['Audit', 'GST Return', 'IT Return', 'Stat Audit', 'Consultation', 'Internal', 'Travel', 'Other'];
  res.json({
    clients,
    approvers,
    activityClassifications: activities.length > 0 ? activities : fallback,
  });
});

/** GET /api/expense-claims/:id — claim detail (staff own / participants / managers / accounts) */
router.get('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    let claim = await prisma.expenseClaim.findFirst({
      where: { id: String(req.params.id), firmId: req.user!.firmId! },
      include: claimInclude,
    });
    if (!claim) {
      res.status(404).json({ error: 'Claim not found' });
      return;
    }
    // Heal claims wrongly marked rejected when only some managers rejected.
    if (
      claim.claimStatus === 'rejected' &&
      claim.managerApprovals.length > 0 &&
      !claim.managerApprovals.every((a) => a.status === 'rejected')
    ) {
      await recomputeClaimStatus(claim.id);
      claim = await prisma.expenseClaim.findFirst({
        where: { id: claim.id, firmId: req.user!.firmId! },
        include: claimInclude,
      });
      if (!claim) {
        res.status(404).json({ error: 'Claim not found' });
        return;
      }
    }
    const [withEngagement] = await hydrateEngagements([claim]);
    const role = req.user!.role;
    const uid = req.user!.id;
    const isElevated = ['Partner', 'Admin', 'Manager', 'Accounts'].includes(role);
    const isOwner =
      claim.staffId === uid ||
      claim.expensePayerId === uid ||
      claim.visitedById === uid ||
      claim.participants.some((p) => p.userId === uid);
    if (!isElevated && !isOwner) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const fresh = await canViewClaimEvidence(claim, req.user!)
      ? await withFreshAppLogoff(withEngagement) : claimWithoutAttendance(withEngagement);
    if (isElevated) recheckBareIdentifierOcr(fresh);
    res.json(stripOcrForEmployee(fresh, role));
  } catch (err) {
    logger.error('Get claim error', { error: (err as Error).message });
    res.status(500).json({ error: 'Failed to load claim' });
  }
});

export default router;

