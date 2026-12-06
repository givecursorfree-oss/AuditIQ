import type { Prisma } from '@prisma/client';
import prisma from './prisma.js';
import { isFinalLeaveApproverEmail } from './leaveNotify.js';

export function canManagerApproveLeave(role: string): boolean {
  return ['Manager', 'Partner', 'Admin', 'HR'].includes(role);
}

export function canFinalApproveLeave(role: string): boolean {
  return ['Partner', 'Admin', 'HR'].includes(role);
}

/** Final Sanction / Reject after manager approval — only named partners. */
export function canFinalSanctionLeave(role: string, email?: string | null): boolean {
  return canFinalApproveLeave(role) && isFinalLeaveApproverEmail(email);
}

export type LeaveDecisionStatus = 'Manager Approved' | 'Approved' | 'Rejected';

export type LeaveDecisionResult =
  | { ok: true; leave: { id: string; status: string; type: string; days: number; userId: string } }
  | { ok: false; status: number; error: string };

/** Resolve what "Approve" from email should do for this actor and leave state. */
export function resolveEmailApproveStatus(
  role: string,
  leaveStatus: string,
  actorEmail?: string | null
): LeaveDecisionStatus | null {
  if (leaveStatus === 'Pending') {
    if (canFinalSanctionLeave(role, actorEmail)) return 'Approved';
    if (canManagerApproveLeave(role)) return 'Manager Approved';
    return null;
  }
  if (leaveStatus === 'Manager Approved' && canFinalSanctionLeave(role, actorEmail)) return 'Approved';
  return null;
}

export async function applyLeaveDecision(input: {
  leaveId: string;
  actorId: string;
  actorRole: string;
  actorFirmId: string | null;
  actorEmail?: string | null;
  status: LeaveDecisionStatus;
  rejectionReason?: string;
}): Promise<LeaveDecisionResult> {
  const leave = await prisma.leaveRequest.findUnique({ where: { id: input.leaveId } });
  if (!leave) return { ok: false, status: 404, error: 'Leave request not found' };

  const applicant = await prisma.user.findUnique({
    where: { id: leave.userId },
    select: { id: true, firmId: true },
  });
  if (!applicant || applicant.firmId !== input.actorFirmId) {
    return { ok: false, status: 404, error: 'Leave request not found' };
  }
  if (leave.userId === input.actorId) {
    return { ok: false, status: 403, error: 'You cannot approve your own leave' };
  }

  const data: Prisma.LeaveRequestUpdateManyMutationInput = {};
  const counterUpdate: Prisma.ArticleshipRecordUpdateManyMutationInput = {};

  if (input.status === 'Manager Approved') {
    if (!canManagerApproveLeave(input.actorRole)) {
      return { ok: false, status: 403, error: 'Only Manager, HR, or above can perform this action' };
    }
    if (leave.status !== 'Pending') {
      return { ok: false, status: 400, error: `Cannot move from ${leave.status} to Manager Approved` };
    }
    data.status = 'Manager Approved';
    data.managerApprovedAt = new Date();
    data.managerApprovedBy = input.actorId;
  } else if (input.status === 'Approved') {
    if (!canFinalSanctionLeave(input.actorRole, input.actorEmail)) {
      return {
        ok: false,
        status: 403,
        error: 'Only designated partners can grant final leave sanction',
      };
    }
    if (leave.status !== 'Manager Approved' && leave.status !== 'Pending') {
      return { ok: false, status: 400, error: `Cannot approve a leave that is ${leave.status}` };
    }
    data.status = 'Approved';
    data.partnerApprovedAt = new Date();
    data.partnerApprovedBy = input.actorId;

    if (leave.type === 'Exam') counterUpdate.examLeaveUsed = { increment: leave.days };
    else if (leave.type === 'Casual') counterUpdate.casualLeaveUsed = { increment: leave.days };
    else if (leave.type === 'Sick') counterUpdate.sickLeaveUsed = { increment: leave.days };

  } else {
    if (!canManagerApproveLeave(input.actorRole)) {
      return { ok: false, status: 403, error: 'Only Manager, HR, or above can reject' };
    }
    if (leave.status === 'Approved' || leave.status === 'Rejected') {
      return { ok: false, status: 400, error: `Leave is already ${leave.status}` };
    }
    // After manager approval, only designated partners may reject
    if (leave.status === 'Manager Approved' && !canFinalSanctionLeave(input.actorRole, input.actorEmail)) {
      return { ok: false, status: 403, error: 'Leave is awaiting partner sanction' };
    }
    data.status = 'Rejected';
    data.rejectedAt = new Date();
    data.rejectedBy = input.actorId;
    data.rejectionReason = input.rejectionReason;
  }

  const status = input.status;
  const notifTitle =
    status === 'Approved'
      ? 'Leave sanctioned'
      : status === 'Rejected'
        ? 'Leave rejected'
        : 'Leave updated';
  const notifMessage =
    status === 'Approved'
      ? `Your ${leave.type} leave (${leave.days} day${leave.days > 1 ? 's' : ''}) has been sanctioned.`
      : status === 'Rejected'
        ? `Your ${leave.type} leave (${leave.days} day${leave.days > 1 ? 's' : ''}) was rejected.`
        : `Your ${leave.type} leave (${leave.days} day${leave.days > 1 ? 's' : ''}) was updated to ${status}.`;

  const applied = await prisma.$transaction(async (tx) => {
    const { count } = await tx.leaveRequest.updateMany({
      where: { id: leave.id, status: leave.status },
      data: { ...data, approverId: input.actorId },
    });
    if (count === 0) return false;
    if (Object.keys(counterUpdate).length > 0) {
      await tx.articleshipRecord.updateMany({
        where: { userId: leave.userId },
        data: counterUpdate,
      });
    }
    await tx.notification.create({
      data: {
        userId: leave.userId,
        title: notifTitle,
        message: notifMessage,
        type: status === 'Approved' ? 'success' : status === 'Rejected' ? 'danger' : 'info',
      },
    });
    return true;
  });
  if (!applied) return { ok: false, status: 409, error: 'Leave status changed. Refresh and try again.' };

  return {
    ok: true,
    leave: {
      id: leave.id,
      status,
      type: leave.type,
      days: leave.days,
      userId: leave.userId,
    },
  };
}
