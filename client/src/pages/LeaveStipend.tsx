import { useEffect, useState, useMemo, type ElementType } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calendar, GraduationCap, DownloadSimple } from '@phosphor-icons/react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { appAlert } from '../context/AppDialogContext';
import { hasNavPermission } from '../lib/navAccess';
import { AppPageContainer } from '../components/layout/AppPageContainer';
import PageHeader from '../components/layout/PageHeader';
import { PanelCard } from '../components/layout/PanelCard';
import { EmptyState } from '../components/layout/StatePanels';
import { ErrorBanner } from '../components/layout/ErrorBanner';
import { ApprovalStatusBadge } from '@/components/mkd/WorkflowStatusBadge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { apiAbsoluteUrl } from '@/lib/apiBase';
import { formatApiError } from '@/lib/apiErrors';

interface LeaveRequest {
  id: string;
  type: string;
  examLevel?: string | null;
  fromDate: string;
  toDate: string;
  days: number;
  halfDay?: boolean;
  status: string;
  reason?: string | null;
  user: { firstName: string; lastName: string; initials: string };
}

interface LeaveBalance {
  isArticle: boolean;
  articleshipStart?: string;
  articleshipEnd?: string;
  limits: { exam: number; casual: number; sick: number };
  used: { exam: number; casual: number; sick: number };
  remaining: { exam: number; casual: number; sick: number };
  firmLeave?: {
    credit: number;
    usedFromLeaves: number;
    attendanceDebitDays: number;
    softLateCount: number;
    hardLateCount: number;
    noAttdCount: number;
    used: number;
    remaining: number;
  };
}

interface StipendRecord {
  id: string;
  month: number;
  year: number;
  articleYear: number;
  amount: number;
  status: string;
  paidAt?: string | null;
  user: { firstName: string; lastName: string };
}

type LeaveTab = 'apply' | 'history' | 'inbox' | 'calendar' | 'stipend' | 'ediary' | 'compoff' | 'holidays';

/** Must match server FINAL_LEAVE_APPROVER_EMAILS — these may Sanction after manager approval. */
const FINAL_LEAVE_SANCTION_EMAILS = [
  'arunmehta@mkdandeker.com',
  'poosaidurai@mkdandeker.com',
  'shanmugam@mkdandeker.com',
  'dhara@mkdandeker.com',
  'deepikat@mkdandeker.com',
  'nirmal@mkdandeker.com',
  'anandgupta@mkdandeker.com',
];

function canSanctionLeaveFinally(email?: string | null): boolean {
  return FINAL_LEAVE_SANCTION_EMAILS.includes((email || '').trim().toLowerCase());
}

interface CompOffRequest {
  id: string;
  workDate: string;
  days: number;
  reason?: string | null;
  managerRemark?: string | null;
  rejectionReason?: string | null;
  status: string;
  user: { firstName: string; lastName: string; initials: string };
}

export default function LeaveStipend() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const isIntern = user?.role === 'Intern';
  const isAdmin = user?.role === 'Admin';
  const canApply = Boolean(user && user.role !== 'Admin' && hasNavPermission(user, 'leave', 'apply'));
  const canManage = Boolean(user && hasNavPermission(user, 'leave', 'manage'));
  const canCompOffManage = Boolean(
    user && ['Partner', 'Admin', 'Manager', 'HR'].includes(user.role)
  );
  const canCompOffRequest = Boolean(user && user.role !== 'Admin');
  const canManageHolidays = Boolean(user && ['Partner', 'Admin', 'HR'].includes(user.role));

  const [tab, setTab] = useState<LeaveTab>('apply');
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [myLeaves, setMyLeaves] = useState<LeaveRequest[]>([]);
  const [inbox, setInbox] = useState<LeaveRequest[]>([]);
  const [balance, setBalance] = useState<LeaveBalance | null>(null);
  const [historyView, setHistoryView] = useState<
    'all' | 'Pending' | 'Manager Approved' | 'Approved' | 'Rejected'
  >('all');
  const [stipends, setStipends] = useState<StipendRecord[]>([]);
  const [icaiMin, setIcaiMin] = useState<Record<string, number>>({});
  const [calendar, setCalendar] = useState<LeaveRequest[]>([]);
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [compOffs, setCompOffs] = useState<CompOffRequest[]>([]);
  const [compOffForm, setCompOffForm] = useState({
    workDate: new Date().toISOString().slice(0, 10),
    reason: '',
    halfDay: false,
  });
  const [compOffReview, setCompOffReview] = useState<{
    id: string;
    status: 'ManagerApproved' | 'HrCredited' | 'Rejected';
  } | null>(null);
  const [compOffRemark, setCompOffRemark] = useState('');
  const [compOffView, setCompOffView] = useState<
    'Pending' | 'ManagerApproved' | 'HrCredited' | 'Rejected' | 'all'
  >('Pending');
  const [holidays, setHolidays] = useState<{ id: string; date: string; name: string }[]>([]);
  const [holidayDate, setHolidayDate] = useState(new Date().toISOString().slice(0, 10));
  const [holidayName, setHolidayName] = useState('');
  const [editingHolidayId, setEditingHolidayId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [applyForm, setApplyForm] = useState({
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    type: 'Casual' as 'Casual' | 'Sick' | 'Exam' | 'Study' | 'Earned',
    examLevel: 'Intermediate' as 'Foundation' | 'Intermediate' | 'Final',
    reason: '',
    halfDay: false,
  });

  const [focusLeaveId, setFocusLeaveId] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [inboxView, setInboxView] = useState<'Pending' | 'Manager Approved' | 'Approved' | 'Rejected' | 'all'>(
    'Pending'
  );

  const visibleTabs = useMemo(() => {
    const tabs: { k: LeaveTab; l: string }[] = [];
    if (canApply) tabs.push({ k: 'apply', l: 'Apply for leave' });
    if (canApply) tabs.push({ k: 'history', l: 'My leave history' });
    if (canManage) tabs.push({ k: 'inbox', l: 'Leave management' });
    if (canApply || canManage) tabs.push({ k: 'calendar', l: 'Calendar' });
    if (canCompOffRequest || canCompOffManage) tabs.push({ k: 'compoff', l: 'Comp-off' });
    if (canManageHolidays) tabs.push({ k: 'holidays', l: 'Firm holidays' });
    if (isIntern) {
      tabs.push({ k: 'stipend', l: 'Stipend' });
      tabs.push({ k: 'ediary', l: 'E-Diary export' });
    }
    return tabs;
  }, [canApply, canManage, canCompOffRequest, canCompOffManage, canManageHolidays, isIntern]);

  async function load() {
    setLoadError(null);
    const tasks: Promise<void>[] = [
      api.get<LeaveRequest[]>('/attendance/leaves').then((r) => setLeaves(r.data)),
      api
        .get<LeaveRequest[]>('/attendance/leaves', { params: { mine: '1' } })
        .then((r) => setMyLeaves(r.data))
        .catch(() => setMyLeaves([])),
      api.get<LeaveBalance>('/attendance/leaves/balance').then((r) => setBalance(r.data)),
      api.get(`/stipend`).then((r) => {
        setStipends(r.data.records || []);
        setIcaiMin(r.data.icaiMinimum || {});
      }),
      api.get<LeaveRequest[]>(`/attendance/leaves/calendar?month=${month}`).then((r) => setCalendar(r.data)),
    ];
    {
      const compOffQs =
        compOffView === 'all' ? '' : `?status=${encodeURIComponent(compOffView)}`;
      tasks.push(
        api
          .get<CompOffRequest[]>(`/hr-masters/comp-off${compOffQs}`)
          .then((r) => setCompOffs(r.data))
          .catch(() => setCompOffs([]))
      );
    }
    if (canManageHolidays) {
      tasks.push(
        api
          .get<{ holidays: { id: string; date: string; name: string }[] }>('/hr-masters/holidays')
          .then((r) => setHolidays(r.data.holidays || []))
          .catch(() => setHolidays([]))
      );
    }
    if (canManage) {
      const q = inboxView === 'all' ? 'all' : encodeURIComponent(inboxView);
      tasks.push(
        api.get<LeaveRequest[]>(`/attendance/leaves/inbox?status=${q}`).then((r) => setInbox(r.data))
      );
    }
    // Each panel degrades independently; surface only if every call fails
    const results = await Promise.allSettled(tasks);
    if (results.every((r) => r.status === 'rejected')) {
      const first = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
      setLoadError(formatApiError(first?.reason ?? new Error('Failed to load leave data')));
    }
  }

  useEffect(() => {
    void load();
  }, [month, canManage, canManageHolidays, inboxView, compOffView]);

  // Real-time calendar: refresh while Calendar tab is open
  useEffect(() => {
    if (tab !== 'calendar') return;
    const id = window.setInterval(() => {
      void api
        .get<LeaveRequest[]>(`/attendance/leaves/calendar?month=${month}`)
        .then((r) => setCalendar(r.data))
        .catch(() => undefined);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [tab, month]);

  useEffect(() => {
    const raw = searchParams.get('tab');
    const leaveId = searchParams.get('leaveId');
    const q = ((raw === 'manage' ? 'inbox' : raw) as LeaveTab | null);
    if (leaveId && canManage) {
      setTab('inbox');
      setInboxView('all');
      setFocusLeaveId(leaveId);
      return;
    }
    if (q && visibleTabs.some((t) => t.k === q)) {
      setTab(q);
      return;
    }
    if (isAdmin && canManage) setTab('inbox');
    else if (canApply) setTab('apply');
    else if (canManage) setTab('inbox');
    else if (visibleTabs[0]) setTab(visibleTabs[0].k);
  }, [searchParams, visibleTabs, isAdmin, canApply, canManage]);

  useEffect(() => {
    const done = searchParams.get('mailDone');
    const err = searchParams.get('mailError');
    if (!done && !err) return;
    const messages: Record<string, { title: string; message: string }> = {
      approved: { title: 'Leave sanctioned', message: 'The leave application was approved.' },
      'manager-approved': { title: 'Leave approved', message: 'Forwarded for final sanction.' },
      rejected: { title: 'Leave rejected', message: 'The leave application was rejected.' },
      'comp-off-approved': { title: 'Comp off approved', message: 'The comp-off request is approved on the portal.' },
      'comp-off-rejected': { title: 'Comp off rejected', message: 'The comp-off request was rejected.' },
      'no-permission': { title: 'Not allowed', message: 'Your account cannot approve or reject leave.' },
      'cannot-approve': { title: 'Cannot approve', message: 'This leave is not in a state you can approve.' },
      'action-failed': { title: 'Action failed', message: 'Could not update this leave. Open Leave Management to try again.' },
      'comp-off-failed': { title: 'Comp off', message: 'Could not update this comp-off request.' },
    };
    const key = done || err || '';
    const copy = messages[key] || { title: 'Leave', message: 'Opened from email.' };
    void appAlert(copy).then(() => {
      const next = new URLSearchParams(searchParams);
      next.delete('mailDone');
      next.delete('mailError');
      setSearchParams(next, { replace: true });
    });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!focusLeaveId || tab !== 'inbox') return;
    const el = document.getElementById(`leave-${focusLeaveId}`);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [focusLeaveId, tab, inbox, leaves]);

  const canFinalSanction = canSanctionLeaveFinally(user?.email);

  const myHistoryRows = useMemo(() => {
    if (historyView === 'all') return myLeaves;
    return myLeaves.filter((l) => l.status === historyView);
  }, [myLeaves, historyView]);

  const inboxRows = useMemo(() => {
    const base = canManage ? inbox : leaves.filter((l) => l.status === 'Pending');
    if (!focusLeaveId) return base;
    if (base.some((l) => l.id === focusLeaveId)) return base;
    const focused = (canManage ? inbox : leaves).find((l) => l.id === focusLeaveId);
    return focused ? [focused, ...base] : base;
  }, [inbox, leaves, focusLeaveId, canManage]);

  const selectTab = (k: LeaveTab) => {
    setTab(k);
    setSearchParams(k === 'apply' ? {} : { tab: k });
  };

  async function applyLeave() {
    if (applying) return;
    setApplying(true);
    try {
      await api.post('/attendance/leaves', {
        ...applyForm,
        endDate: applyForm.halfDay ? applyForm.startDate : applyForm.endDate,
        halfDay: applyForm.halfDay,
        examLevel: applyForm.type === 'Exam' ? applyForm.examLevel : undefined,
      });
      await appAlert({
        title: 'Leave submitted',
        message: 'Your leave request was sent for manager review.',
      });
      setApplyForm({ ...applyForm, reason: '' });
      await load();
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string } } };
      await appAlert({ title: 'Could not apply', message: err?.response?.data?.error || 'Failed' });
    } finally {
      setApplying(false);
    }
  }

  async function approveLeave(id: string, status: 'Manager Approved' | 'Approved' | 'Rejected') {
    try {
      await api.patch(`/attendance/leaves/${id}`, { status });
      if (status === 'Approved') {
        await appAlert({ title: 'Done', message: 'Leave sanctioned successfully.' });
      } else if (status === 'Rejected') {
        await appAlert({ title: 'Done', message: 'Leave rejected.' });
      } else {
        await appAlert({ title: 'Done', message: 'Leave forwarded for final sanction.' });
      }
      await load();
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string } } };
      await appAlert({ title: 'Action failed', message: err?.response?.data?.error || 'Failed' });
    }
  }

  async function applyCompOff() {
    try {
      await api.post('/hr-masters/comp-off', {
        workDate: compOffForm.workDate,
        reason: compOffForm.reason || undefined,
        halfDay: compOffForm.halfDay,
        days: compOffForm.halfDay ? 0.5 : 1,
      });
      await appAlert({
        title: 'Comp-off submitted',
        message: 'Sent to Manager/Partner for approval. HR will credit leave after verification.',
      });
      setCompOffForm({ ...compOffForm, reason: '', halfDay: false });
      await load();
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string } } };
      await appAlert({ title: 'Could not submit', message: err?.response?.data?.error || 'Failed' });
    }
  }

  function startCompOffReview(id: string, status: 'ManagerApproved' | 'HrCredited' | 'Rejected') {
    setCompOffReview({ id, status });
    setCompOffRemark('');
  }

  async function confirmCompOffReview() {
    if (!compOffReview) return;
    const { id, status } = compOffReview;
    try {
      await api.patch(`/hr-masters/comp-off/${id}`, {
        status,
        managerRemark: compOffRemark.trim() || undefined,
        rejectionReason: status === 'Rejected' ? compOffRemark.trim() || undefined : undefined,
      });
      setCompOffReview(null);
      setCompOffRemark('');
      await appAlert({
        title: 'Done',
        message:
          status === 'HrCredited'
            ? 'Leave credit added to the article assistant’s firm leave balance.'
            : status === 'ManagerApproved'
              ? 'Forwarded to HR for leave credit.'
              : 'Comp-off rejected.',
      });
      await load();
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string } } };
      await appAlert({ title: 'Action failed', message: err?.response?.data?.error || 'Failed' });
    }
  }

  async function addHoliday() {
    try {
      if (editingHolidayId) {
        await api.patch(`/hr-masters/holidays/${editingHolidayId}`, {
          date: holidayDate,
          name: holidayName,
        });
        await appAlert({ title: 'Holiday updated', message: 'Firm holiday saved.' });
        setEditingHolidayId(null);
      } else {
        await api.post('/hr-masters/holidays', { date: holidayDate, name: holidayName || undefined });
        await appAlert({
          title: 'Holiday added',
          message: `${holidayDate}${holidayName ? ` (${holidayName})` : ''} is on the firm holiday list (comp-off eligible).`,
        });
      }
      setHolidayName('');
      await load();
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string } } };
      await appAlert({ title: 'Could not save', message: err?.response?.data?.error || 'Failed' });
    }
  }

  async function editHoliday(h: { id: string; date: string; name: string }) {
    setEditingHolidayId(h.id);
    setHolidayDate(h.date);
    setHolidayName(h.name || '');
  }

  async function deleteHoliday(id: string) {
    try {
      await api.delete(`/hr-masters/holidays/${id}`);
      if (editingHolidayId === id) {
        setEditingHolidayId(null);
        setHolidayName('');
      }
      await load();
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string } } };
      await appAlert({ title: 'Could not delete', message: err?.response?.data?.error || 'Failed' });
    }
  }

  function downloadEDiary() {
    window.open(apiAbsoluteUrl('/api/articleship/e-diary/export'), '_blank');
  }

  const pageTitle = canManage && !canApply ? 'Leave management' : isIntern ? 'Leave & Stipend' : 'Apply for leave';

  return (
    <AppPageContainer>
      <PageHeader
        title={pageTitle}
        description={
          isAdmin
            ? 'Review and sanction leave requests for your firm.'
            : user?.role === 'HR'
              ? 'Firm leave inbox, calendar, comp-off credits, and balances for staff and articles.'
            : isIntern
              ? 'ICAI articleship leave balances, stipend, and e-diary.'
              : 'Apply for leave and track pending, approved, and rejected requests.'
        }
      />

      {loadError && <ErrorBanner message={loadError} onRetry={() => void load()} className="mb-4" />}

      {balance && balance.isArticle && tab !== 'apply' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <BalanceCard label="Exam Leave" used={balance.used.exam} limit={balance.limits.exam} icon={GraduationCap} />
          <BalanceCard label="Casual Leave" used={balance.used.casual} limit={balance.limits.casual} icon={Calendar} />
          <BalanceCard label="Sick Leave" used={balance.used.sick} limit={balance.limits.sick} icon={Calendar} />
          {balance.firmLeave && (
            <BalanceCard
              label="Firm leave (24)"
              used={balance.firmLeave.used}
              limit={balance.firmLeave.credit}
              icon={Calendar}
            />
          )}
        </div>
      )}
      {balance?.firmLeave && tab !== 'apply' && (
        <p className="text-xs text-muted-foreground">
          Firm leave includes casual leave taken plus attendance debits (late / no attendance).
          Soft late {balance.firmLeave.softLateCount} · Hard late {balance.firmLeave.hardLateCount} ·
          No attendance {balance.firmLeave.noAttdCount} · Attendance debit{' '}
          {balance.firmLeave.attendanceDebitDays} days.
        </p>
      )}

      <div className="flex gap-2 border-b border-border overflow-x-auto">
        {visibleTabs.map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => selectTab(t.k)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition whitespace-nowrap ${
              tab === t.k ? 'tab-active' : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {t.l}
          </button>
        ))}
      </div>

      {tab === 'apply' && canApply && (
        <div className="grid gap-4 lg:grid-cols-2">
          <PanelCard title="Apply for leave">
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-sm text-muted-foreground">From</span>
                  <input
                    type="date"
                    className="input-field mt-1 w-full"
                    value={applyForm.startDate}
                    onChange={(e) =>
                      setApplyForm({
                        ...applyForm,
                        startDate: e.target.value,
                        endDate: applyForm.halfDay ? e.target.value : applyForm.endDate,
                      })
                    }
                  />
                </label>
                <label className="block">
                  <span className="text-sm text-muted-foreground">To</span>
                  <input
                    type="date"
                    className="input-field mt-1 w-full"
                    value={applyForm.halfDay ? applyForm.startDate : applyForm.endDate}
                    disabled={applyForm.halfDay}
                    onChange={(e) => setApplyForm({ ...applyForm, endDate: e.target.value })}
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={applyForm.halfDay}
                  onChange={(e) =>
                    setApplyForm({
                      ...applyForm,
                      halfDay: e.target.checked,
                      endDate: e.target.checked ? applyForm.startDate : applyForm.endDate,
                    })
                  }
                />
                Half day
              </label>
              <label className="block">
                <span className="text-sm text-muted-foreground">Leave type</span>
                <select className="input-field mt-1 w-full" value={applyForm.type} onChange={(e) => setApplyForm({ ...applyForm, type: e.target.value as typeof applyForm.type })}>
                  <option value="Casual">Casual</option>
                  <option value="Sick">Sick</option>
                  <option value="Exam">Exam (CA)</option>
                  <option value="Study">Study</option>
                  <option value="Earned">Earned</option>
                </select>
              </label>
              {applyForm.type === 'Exam' && (
                <label className="block">
                  <span className="text-sm text-muted-foreground">Exam level</span>
                  <select className="input-field mt-1 w-full" value={applyForm.examLevel} onChange={(e) => setApplyForm({ ...applyForm, examLevel: e.target.value as typeof applyForm.examLevel })}>
                    <option value="Foundation">Foundation</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Final">Final</option>
                  </select>
                </label>
              )}
              <label className="block">
                <span className="text-sm text-muted-foreground">Reason</span>
                <textarea className="input-field mt-1 w-full" rows={2} value={applyForm.reason} onChange={(e) => setApplyForm({ ...applyForm, reason: e.target.value })} />
              </label>
              <Button type="button" disabled={applying} onClick={() => void applyLeave()}>
                {applying ? 'Submitting…' : 'Submit application'}
              </Button>
            </div>
          </PanelCard>

          <div className="space-y-4">
            {balance?.isArticle ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <BalanceCard label="Exam Leave" used={balance.used.exam} limit={balance.limits.exam} icon={GraduationCap} />
                <BalanceCard label="Casual Leave" used={balance.used.casual} limit={balance.limits.casual} icon={Calendar} />
                <BalanceCard label="Sick Leave" used={balance.used.sick} limit={balance.limits.sick} icon={Calendar} />
                {balance.firmLeave && (
                  <BalanceCard
                    label="Firm leave (24)"
                    used={balance.firmLeave.used}
                    limit={balance.firmLeave.credit}
                    icon={Calendar}
                  />
                )}
              </div>
            ) : balance?.firmLeave ? (
              <BalanceCard
                label="Firm leave"
                used={balance.firmLeave.used}
                limit={balance.firmLeave.credit}
                icon={Calendar}
              />
            ) : null}
            {balance?.firmLeave && (
              <p className="text-xs text-muted-foreground">
                Soft late {balance.firmLeave.softLateCount} · Hard late {balance.firmLeave.hardLateCount} ·
                No attendance {balance.firmLeave.noAttdCount} · Debit{' '}
                {balance.firmLeave.attendanceDebitDays}d · Remaining {balance.firmLeave.remaining}d
              </p>
            )}
            <PanelCard
              title="Calendar"
              action={
                <input
                  type="month"
                  aria-label="Leave calendar month"
                  className="input-field w-auto"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                />
              }
            >
              <LeaveMonthOverview month={month} leaves={calendar} />
            </PanelCard>
          </div>
        </div>
      )}

      {tab === 'history' && canApply && (
        <PanelCard
          title="My leave history"
          bodyClassName="p-0"
          action={
            <select
              className="input-field w-auto"
              aria-label="My leave status filter"
              value={historyView}
              onChange={(e) => setHistoryView(e.target.value as typeof historyView)}
            >
              <option value="all">All</option>
              <option value="Pending">Pending</option>
              <option value="Manager Approved">Manager approved</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Not approved / Rejected</option>
            </select>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-header text-left">
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">From</th>
                  <th className="px-4 py-3">To</th>
                  <th className="px-4 py-3 text-right">Days</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Reason</th>
                </tr>
              </thead>
              <tbody>
                {myHistoryRows.map((l) => (
                  <tr key={l.id} className="border-t border-border">
                    <td className="px-4 py-2">
                      {l.type}
                      {l.examLevel ? ` (${l.examLevel})` : ''}
                      {l.halfDay ? ' · half day' : ''}
                    </td>
                    <td className="px-4 py-2">{new Date(l.fromDate).toLocaleDateString('en-IN')}</td>
                    <td className="px-4 py-2">{new Date(l.toDate).toLocaleDateString('en-IN')}</td>
                    <td className="px-4 py-2 text-right">{l.halfDay ? '0.5' : l.days}</td>
                    <td className="px-4 py-2">
                      <ApprovalStatusBadge status={l.status} />
                    </td>
                    <td className="px-4 py-2 max-w-[14rem] truncate text-muted-foreground">
                      {l.reason || '—'}
                    </td>
                  </tr>
                ))}
                {myHistoryRows.length === 0 && (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState
                        title="No leave applications"
                        description={
                          historyView === 'all'
                            ? 'Leaves you apply for will show here with approval status.'
                            : 'No leaves match this status.'
                        }
                        illustration="person-wait"
                        illustrationSize="sm"
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </PanelCard>
      )}

      {tab === 'inbox' && canManage && (
        <PanelCard
          title="Leave inbox"
          bodyClassName="p-0"
          action={
            <select
              className="input-field w-auto"
              aria-label="Leave status filter"
              value={inboxView}
              onChange={(e) => setInboxView(e.target.value as typeof inboxView)}
            >
              <option value="Pending">Pending</option>
              <option value="Manager Approved">Manager approved</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
              <option value="all">All leaves</option>
            </select>
          }
        >
          <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-header text-left">
                <th className="px-4 py-3">Staff</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">From</th>
                <th className="px-4 py-3">To</th>
                <th className="px-4 py-3 text-right">Days</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {inboxRows.map((l) => (
                <tr
                  key={l.id}
                  id={`leave-${l.id}`}
                  className={`border-t border-border ${focusLeaveId === l.id ? 'bg-primary/5' : ''}`}
                >
                  <td className="px-4 py-2">{l.user.firstName} {l.user.lastName}</td>
                  <td>{l.type}{l.examLevel ? ` (${l.examLevel})` : ''}</td>
                  <td>{new Date(l.fromDate).toLocaleDateString('en-IN')}</td>
                  <td>{new Date(l.toDate).toLocaleDateString('en-IN')}</td>
                  <td className="text-right">{l.halfDay ? '0.5' : l.days}</td>
                  <td><ApprovalStatusBadge status={l.status} /></td>
                  <td className="space-x-1 whitespace-nowrap">
                    {l.status === 'Pending' &&
                      !canFinalSanction &&
                      ['Manager', 'Partner', 'Admin', 'HR'].includes(user?.role || '') && (
                      <Button type="button" variant="success" size="sm" onClick={() => void approveLeave(l.id, 'Manager Approved')}>Approve (Mgr)</Button>
                    )}
                    {l.status === 'Pending' && canFinalSanction && (
                      <Button type="button" size="sm" variant="success" onClick={() => void approveLeave(l.id, 'Approved')}>Sanction</Button>
                    )}
                    {l.status === 'Pending' &&
                      ['Manager', 'Partner', 'Admin', 'HR'].includes(user?.role || '') && (
                      <Button type="button" variant="destructive" size="sm" onClick={() => void approveLeave(l.id, 'Rejected')}>Reject</Button>
                    )}
                  </td>
                </tr>
              ))}
              {inboxRows.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <EmptyState
                      title={inboxView === 'Pending' ? 'No leaves awaiting sanction' : 'No leaves in this view'}
                      description={
                        inboxView === 'Pending'
                          ? 'Leave requests needing sanction will show here.'
                          : 'No leave requests match this filter.'
                      }
                      illustration="person-wait"
                      illustrationSize="sm"
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </PanelCard>
      )}

      {tab === 'calendar' && (
        <PanelCard
          title="Leave calendar"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Live · refreshes every 30s</span>
              <input
                type="month"
                aria-label="Leave calendar month"
                className="input-field w-auto"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              />
            </div>
          }
        >
          <LeaveMonthOverview month={month} leaves={calendar} />
          <div className="mt-4 space-y-2 border-t border-border pt-4">
            <p className="text-sm font-medium">Approved leaves this month</p>
            {calendar.length === 0 && (
              <EmptyState title="No approved leaves in this month" description="Approved leaves for this month will list here." illustration="person-quiet" illustrationSize="sm" />
            )}
            {calendar.map((l) => (
              <div key={l.id} className="flex justify-between items-center p-3 bg-surface-muted rounded">
                <div>
                  <strong>{l.user.firstName} {l.user.lastName}</strong>
                  <span className="text-sm text-muted-foreground ml-2">{l.type}{l.examLevel ? ` (${l.examLevel})` : ''}</span>
                </div>
                <div className="text-sm">
                  {new Date(l.fromDate).toLocaleDateString('en-IN')} → {new Date(l.toDate).toLocaleDateString('en-IN')}
                  <span className="ml-2 text-muted-foreground">({l.halfDay ? '0.5' : l.days}d)</span>
                </div>
              </div>
            ))}
          </div>
        </PanelCard>
      )}

      {tab === 'compoff' && (
        <div className="space-y-4">
          {canCompOffRequest && balance?.isArticle && (
            <PanelCard title="Request comp-off (Sunday / firm holiday)">
              <p className="text-xs text-muted-foreground mb-3">
                Article assistants: work on a Sunday or firm holiday, then send for Manager/Partner approval.
                HR verifies and adds the day to your firm leave credit.
              </p>
              <div className="space-y-3 max-w-xl">
                <label className="block">
                  <span className="text-sm text-muted-foreground">Date worked</span>
                  <input
                    type="date"
                    className="input-field mt-1 w-full"
                    value={compOffForm.workDate}
                    onChange={(e) => setCompOffForm({ ...compOffForm, workDate: e.target.value })}
                  />
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={compOffForm.halfDay}
                    onChange={(e) => setCompOffForm({ ...compOffForm, halfDay: e.target.checked })}
                  />
                  Half day (0.5)
                </label>
                <label className="block">
                  <span className="text-sm text-muted-foreground">Reason / notes</span>
                  <textarea
                    className="input-field mt-1 w-full"
                    rows={2}
                    value={compOffForm.reason}
                    onChange={(e) => setCompOffForm({ ...compOffForm, reason: e.target.value })}
                  />
                </label>
                <Button type="button" onClick={() => void applyCompOff()}>
                  Submit to Manager / Partner
                </Button>
              </div>
            </PanelCard>
          )}
          <Dialog
            open={Boolean(compOffReview)}
            onOpenChange={(open) => {
              if (!open) {
                setCompOffReview(null);
                setCompOffRemark('');
              }
            }}
          >
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>
                  {compOffReview?.status === 'Rejected'
                    ? 'Reject comp-off'
                    : compOffReview?.status === 'HrCredited'
                      ? 'Credit leave'
                      : 'Approve comp-off'}
                </DialogTitle>
              </DialogHeader>
              <label className="block">
                <span className="text-sm text-muted-foreground">Comments / Remarks</span>
                <textarea
                  className="input-field mt-1 w-full"
                  rows={3}
                  value={compOffRemark}
                  onChange={(e) => setCompOffRemark(e.target.value)}
                  aria-label="Comments or remarks"
                  autoFocus
                />
              </label>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setCompOffReview(null);
                    setCompOffRemark('');
                  }}
                >
                  Cancel
                </Button>
                <Button type="button" onClick={() => void confirmCompOffReview()}>
                  Confirm
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <PanelCard
            title="Comp-off requests"
            bodyClassName="p-0"
            action={
              <select
                className="input-field w-auto"
                aria-label="Comp-off status filter"
                value={compOffView}
                onChange={(e) => setCompOffView(e.target.value as typeof compOffView)}
              >
                <option value="Pending">Pending</option>
                <option value="ManagerApproved">Manager approved</option>
                <option value="HrCredited">HR credited</option>
                <option value="Rejected">Rejected</option>
                <option value="all">All requests</option>
              </select>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="table-header text-left">
                    <th className="px-4 py-3">Staff</th>
                    <th className="px-4 py-3">Work date</th>
                    <th className="px-4 py-3 text-right">Days</th>
                    <th className="px-4 py-3">Notes</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {compOffs.map((c) => (
                    <tr key={c.id} className="border-t border-border">
                      <td className="px-4 py-2">
                        {c.user.firstName} {c.user.lastName}
                      </td>
                      <td>{new Date(c.workDate).toLocaleDateString('en-IN')}</td>
                      <td className="text-right">
                        {c.days === 0.5 ? '0.5 (Half day)' : c.days}
                      </td>
                      <td className="px-4 py-2 max-w-[14rem] text-xs text-muted-foreground">
                        {c.reason ? <div>{c.reason}</div> : null}
                        {c.managerRemark ? <div>Mgr: {c.managerRemark}</div> : null}
                        {c.rejectionReason ? <div>Reject: {c.rejectionReason}</div> : null}
                        {!c.reason && !c.managerRemark && !c.rejectionReason ? '—' : null}
                      </td>
                      <td>
                        <ApprovalStatusBadge status={c.status} />
                      </td>
                      <td className="space-x-1 whitespace-nowrap">
                        {c.status === 'Pending' &&
                          ['Manager', 'Partner', 'Admin'].includes(user?.role || '') && (
                            <Button
                              type="button"
                              variant="success"
                              size="sm"
                              onClick={() => startCompOffReview(c.id, 'ManagerApproved')}
                            >
                              Approve (Mgr)
                            </Button>
                          )}
                        {c.status === 'ManagerApproved' &&
                          ['HR', 'Partner', 'Admin'].includes(user?.role || '') && (
                            <Button
                              type="button"
                              size="sm"
                              variant="success"
                              onClick={() => startCompOffReview(c.id, 'HrCredited')}
                            >
                              Credit leave (HR)
                            </Button>
                          )}
                        {!['HrCredited', 'Rejected'].includes(c.status) && canCompOffManage && (
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => startCompOffReview(c.id, 'Rejected')}
                          >
                            Reject
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {compOffs.length === 0 && (
                    <tr>
                      <td colSpan={6}>
                        <EmptyState
                          title={
                            compOffView === 'Pending'
                              ? 'No comp-off awaiting approval'
                              : 'No comp-off in this view'
                          }
                          description={
                            compOffView === 'Pending'
                              ? 'Pending comp-off requests will show here.'
                              : 'No comp-off requests match this filter.'
                          }
                          illustration="person-mail"
                          illustrationSize="sm"
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </PanelCard>
        </div>
      )}

      {tab === 'holidays' && canManageHolidays && (
        <PanelCard title="Firm holiday list (comp-off eligible)">
          <p className="text-xs text-muted-foreground mb-3">
            Sundays are always eligible. Add other firm holidays here so articles can request comp-off for those dates.
          </p>
          <div className="flex flex-wrap items-end gap-3 mb-4">
            <label className="block">
              <span className="text-sm text-muted-foreground">Date</span>
              <input
                type="date"
                className="input-field mt-1"
                value={holidayDate}
                onChange={(e) => setHolidayDate(e.target.value)}
              />
            </label>
            <label className="block min-w-[12rem] flex-1">
              <span className="text-sm text-muted-foreground">Name of the Festival</span>
              <input
                type="text"
                className="input-field mt-1"
                value={holidayName}
                onChange={(e) => setHolidayName(e.target.value)}
              />
            </label>
            <Button type="button" onClick={() => void addHoliday()}>
              {editingHolidayId ? 'Save holiday' : 'Add holiday'}
            </Button>
            {editingHolidayId && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditingHolidayId(null);
                  setHolidayName('');
                  setHolidayDate(new Date().toISOString().slice(0, 10));
                }}
              >
                Cancel
              </Button>
            )}
          </div>
          {holidays.length === 0 ? (
            <EmptyState title="No firm holidays configured yet" illustration="box" illustrationSize="sm" />
          ) : (
            <ul className="text-sm space-y-2">
              {holidays.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                  <span>
                    {new Date(`${h.date}T00:00:00`).toLocaleDateString('en-IN', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                    {h.name ? ` — ${h.name}` : ''}
                  </span>
                  <span className="flex gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => void editHoliday(h)}>
                      Edit
                    </Button>
                    <Button type="button" size="sm" variant="destructive" onClick={() => void deleteHoliday(h.id)}>
                      Delete
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </PanelCard>
      )}

      {tab === 'stipend' && (
        <div className="space-y-3">
          <PanelCard title="ICAI minimum stipend (per month)">
            <ul className="form-grid-3 text-sm">
              <li>Year 1: <strong>₹{icaiMin[1] || 4000}</strong></li>
              <li>Year 2: <strong>₹{icaiMin[2] || 5000}</strong></li>
              <li>Year 3: <strong>₹{icaiMin[3] || 6000}</strong></li>
            </ul>
          </PanelCard>
          <PanelCard title="Stipend records" bodyClassName="p-0">
          <div className="overflow-x-auto">
          <table className="w-full text-sm">
              <thead>
                <tr className="table-header text-left">
                  <th className="px-4 py-3">Staff</th><th className="px-4 py-3">Month</th><th className="px-4 py-3">Article Yr</th>
                  <th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Paid on</th>
                </tr>
              </thead>
              <tbody>
                {stipends.map((s) => (
                  <tr key={s.id} className="border-t border-border">
                    <td className="px-4 py-2">{s.user.firstName} {s.user.lastName}</td>
                    <td>{s.month}/{s.year}</td>
                    <td>{s.articleYear}</td>
                    <td className="text-right">₹{Number(s.amount).toLocaleString('en-IN')}</td>
                    <td><ApprovalStatusBadge status={s.status} /></td>
                    <td>{s.paidAt ? new Date(s.paidAt).toLocaleDateString('en-IN') : '—'}</td>
                  </tr>
                ))}
                {stipends.length === 0 && <tr><td colSpan={6}><EmptyState title="No stipend records" illustration="wallet" illustrationSize="sm" /></td></tr>}
              </tbody>
            </table>
          </div>
          </PanelCard>
        </div>
      )}

      {tab === 'ediary' && (
        <PanelCard title="ICAI E-Diary export" className="max-w-2xl">
          <div className="space-y-3">
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <GraduationCap size={20} className="shrink-0" />
            Downloads a structured fortnightly text report you can paste into the ICAI SSP Portal E-Diary.
          </p>
          <Button type="button" className="gap-2" onClick={downloadEDiary}>
            <DownloadSimple size={16} /> Download fortnightly E-Diary
          </Button>
          </div>
        </PanelCard>
      )}
    </AppPageContainer>
  );
}

function LeaveMonthOverview({ month, leaves }: { month: string; leaves: LeaveRequest[] }) {
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const firstDow = new Date(y, m - 1, 1).getDay(); // 0=Sun
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  function dayKey(d: number) {
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function leavesOnDay(d: number) {
    const key = dayKey(d);
    const t = new Date(`${key}T12:00:00`).getTime();
    return leaves.filter((l) => {
      const from = new Date(l.fromDate);
      from.setHours(0, 0, 0, 0);
      const to = new Date(l.toDate);
      to.setHours(23, 59, 59, 999);
      return t >= from.getTime() && t <= to.getTime();
    });
  }

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground mb-1">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d} className="py-1">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (d == null) return <div key={`e-${i}`} className="min-h-16 rounded-md bg-muted/20" />;
          const onDay = leavesOnDay(d);
          const isToday = dayKey(d) === todayKey;
          return (
            <div
              key={d}
              className={`min-h-16 rounded-md border p-1 text-left ${
                isToday ? 'border-primary bg-primary/5' : 'border-border bg-card'
              } ${onDay.length ? 'ring-1 ring-warning/40' : ''}`}
            >
              <div className="text-xs font-semibold text-foreground">{d}</div>
              <div className="mt-0.5 space-y-0.5 overflow-hidden">
                {onDay.slice(0, 3).map((l) => (
                  <div
                    key={l.id}
                    className="truncate rounded px-0.5 text-[10px] leading-tight bg-warning/15 text-foreground"
                    title={`${l.user.firstName} ${l.user.lastName} — ${l.type}`}
                  >
                    {l.user.initials || l.user.firstName.slice(0, 1)} · {l.type}
                  </div>
                ))}
                {onDay.length > 3 && (
                  <div className="text-[10px] text-muted-foreground">+{onDay.length - 3} more</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {leaves.length} approved leave{leaves.length === 1 ? '' : 's'} overlapping this month.
      </p>
    </div>
  );
}

function BalanceCard({ label, used, limit, icon: Icon }: { label: string; used: number; limit: number; icon: ElementType }) {
  const pct = Math.min(100, (used / limit) * 100);
  const IconComp = Icon as React.ComponentType<{ className?: string }>;
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-start justify-between">
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="text-lg sm:text-xl font-semibold text-foreground">
            {limit - used} <span className="text-sm text-muted-foreground">/ {limit} days left</span>
          </p>
        </div>
        <div className="flex size-10 items-center justify-center rounded-lg border border-border bg-muted/30 shrink-0">
          <IconComp className="size-5 text-muted-foreground" />
        </div>
      </div>
      <div className="mt-3 h-2 bg-surface-muted rounded">
        <div className="h-2 bg-primary rounded" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
