import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { AppPageContainer } from '@/components/layout/AppPageContainer';
import { PanelCard } from '@/components/layout/PanelCard';
import PageHeader from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CLAIM_TYPE_LABELS, TRAVEL_MODE_LABELS, formatInr } from '@/lib/expenseClaims';
import { appAlert, appConfirm } from '@/context/AppDialogContext';
import { appToast } from '@/context/AppToastContext';
import { getApiErrorMessage } from '@/lib/formPayload';
import { ErrorBanner } from '@/components/layout/ErrorBanner';

type StaffOption = { id: string; firstName: string; lastName: string };
type EngOption = { id: string; title: string; client?: { id: string; name: string } | null };
type ClientOption = { id: string; name: string };

type ParticipantForm = {
  userId: string;
  engagementId: string;
  clientId: string;
  workType: string;
  notes: string;
};

export function NewStaffClaimForm() {
  const { claimType } = useParams<{ claimType: 'food' | 'travel' }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const type = claimType === 'travel' ? 'travel' : 'food';

  const [engagements, setEngagements] = useState<EngOption[]>([]);
  const [staffList, setStaffList] = useState<StaffOption[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [activities, setActivities] = useState<string[]>([]);
  const [form, setForm] = useState({
    expensePayerId: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    travelTime: '',
    amount: '',
    jurisdiction: '',
    centreState: '',
    location: '',
    mapLink: '',
    period: '',
    issue: '',
    replyFromDepartment: '',
    travelMode: '' as '' | 'cab' | 'own_vehicle',
  });
  const [participants, setParticipants] = useState<ParticipantForm[]>([
    {
      userId: '',
      engagementId: '',
      clientId: '',
      workType: type === 'travel' ? 'Travel' : '',
      notes: '',
    },
  ]);
  const [files, setFiles] = useState<FileList | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [metaError, setMetaError] = useState<string | null>(null);

  useEffect(() => {
    setMetaError(null);
    void Promise.all([
      api.get<{ engagements: EngOption[] }>('/engagements?limit=100').then((r) => setEngagements(r.data.engagements ?? [])),
      api.get<{ workTypes: string[]; activityClassifications?: string[] }>('/expense-claims/meta/work-types').then((r) => {
        const list = r.data.activityClassifications?.length ? r.data.activityClassifications : r.data.workTypes;
        setActivities(list.filter((w) => (type === 'travel' ? true : w !== 'Travel')));
      }),
      api.get<{ staff: StaffOption[] }>('/expense-claims/meta/staff').then((r) => setStaffList(r.data.staff)),
      api
        .get<{ clients: ClientOption[]; activityClassifications: string[] }>(
          '/expense-claims/meta/form-options'
        )
        .then((r) => {
          setClients(r.data.clients ?? []);
          if (r.data.activityClassifications?.length) {
            setActivities(
              r.data.activityClassifications.filter((w) => (type === 'travel' ? true : w !== 'Travel'))
            );
          }
        }),
    ]).catch((e) => setMetaError(getApiErrorMessage(e, 'Could not load claim form data')));
  }, [type]);

  useEffect(() => {
    if (!user?.id) return;
    setParticipants((prev) => {
      if (prev.length === 1 && !prev[0].userId) {
        return [{ ...prev[0], userId: user.id }];
      }
      return prev;
    });
    setForm((f) => ({
      ...f,
      expensePayerId: f.expensePayerId || user.id,
    }));
  }, [user?.id]);

  const proofRequired = type === 'food' || form.travelMode === 'cab';

  function updateParticipant(idx: number, patch: Partial<ParticipantForm>) {
    setParticipants((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  }

  function addParticipant() {
    setParticipants((prev) => [
      ...prev,
      {
        userId: '',
        engagementId: '',
        clientId: '',
        workType: type === 'travel' ? 'Travel' : '',
        notes: '',
      },
    ]);
  }

  function removeParticipant(idx: number) {
    if (participants.length <= 1) return;
    setParticipants((prev) => prev.filter((_, i) => i !== idx));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (proofRequired && !files?.length) {
      await appAlert({ title: 'Receipt required', message: 'Upload at least one image or PDF.' });
      return;
    }
    if (
      type === 'travel' &&
      (!form.travelTime.trim() ||
        !form.jurisdiction.trim() ||
        !form.location.trim() ||
        !form.period.trim() ||
        !form.issue.trim() ||
        !form.travelMode)
    ) {
      await appAlert({ title: 'Incomplete', message: 'Fill all required travel fields.' });
      return;
    }

    const filled = participants.filter((p) => p.userId);

    if (filled.length === 0) {
      await appAlert({ title: 'People required', message: 'Select at least one person covered.' });
      return;
    }

    const amount = parseFloat(form.amount);
    const ok = await appConfirm({
      title: 'Submit claim',
      message: `Send ${CLAIM_TYPE_LABELS[type]} claim for ${formatInr(amount)}?`,
      confirmLabel: 'Submit',
    });
    if (!ok) return;
    setSubmitting(true);
    try {
      const first = filled[0]!;
      const { data: claim } = await api.post<{ id: string }>('/expense-claims', {
        claimType: type,
        amount: parseFloat(form.amount),
        expensePayerId: form.expensePayerId || undefined,
        engagementId: first.engagementId || undefined,
        clientId: first.clientId || undefined,
        workType: first.workType || (type === 'travel' ? 'Travel' : undefined),
        expenseDate: form.expenseDate,
        description: first.notes || undefined,
        travelTime: type === 'travel' ? form.travelTime || undefined : undefined,
        jurisdiction: type === 'travel' ? form.jurisdiction : undefined,
        centreState: type === 'travel' ? form.centreState || undefined : undefined,
        location: type === 'travel' ? form.location : undefined,
        mapLink: type === 'travel' ? form.mapLink || undefined : undefined,
        period: type === 'travel' ? form.period : undefined,
        issue: type === 'travel' ? form.issue : undefined,
        replyFromDepartment: type === 'travel' ? form.replyFromDepartment || undefined : undefined,
        travelMode: type === 'travel' ? form.travelMode || undefined : undefined,
        participants: filled.map((p) => ({
          userId: p.userId,
          engagementId: p.engagementId || undefined,
          clientId: p.clientId || undefined,
          workType: p.workType || undefined,
          notes: p.notes || undefined,
        })),
      });
      if (files?.length) {
        try {
          const fd = new FormData();
          Array.from(files).forEach((f) => fd.append('files', f));
          await api.post(`/expense-claims/${claim.id}/receipts`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
        } catch (uploadErr) {
          await api.delete(`/expense-claims/${claim.id}`).catch(() => {});
          throw uploadErr;
        }
      }
      appToast({ message: 'Claim submitted for approval', variant: 'success' });
      navigate('/claims');
    } catch (err) {
      await appAlert({ title: 'Error', message: getApiErrorMessage(err, 'Submit failed') });
    } finally {
      setSubmitting(false);
    }
  }

  const count = participants.filter((p) => p.userId).length || 1;
  const share = form.amount ? Math.round((parseFloat(form.amount) / count) * 100) / 100 : 0;

  return (
    <AppPageContainer>
      <PageHeader title={`New ${CLAIM_TYPE_LABELS[type]} claim`} />
      {metaError && <ErrorBanner message={metaError} className="mb-4" />}
      <PanelCard>
        <form onSubmit={(e) => void submit(e)} className="space-y-4 max-w-xl">
          <div>
            <Label htmlFor="claim-amount">{type === 'travel' ? 'Travel Amount (INR)' : 'Amount (INR)'}</Label>
            <Input id="claim-amount"
              type="number"
              min="0.01"
              step="0.01"
              inputMode="decimal"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              required
            />
            {count > 1 && form.amount && (
              <p className="text-xs mt-1">
                {formatInr(form.amount)} · {count} people · {formatInr(share)}/person
              </p>
            )}
          </div>

          {type === 'travel' ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="claim-date">Date</Label>
                  <Input id="claim-date"
                    type="date"
                    value={form.expenseDate}
                    onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="claim-time">Time</Label>
                  <Input id="claim-time"
                    type="time"
                    value={form.travelTime}
                    onChange={(e) => setForm({ ...form, travelTime: e.target.value })}
                    required
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="claim-jurisdiction">Jurisdiction</Label>
                <Input id="claim-jurisdiction"
                  value={form.jurisdiction}
                  onChange={(e) => setForm({ ...form, jurisdiction: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label htmlFor="claim-centre">Centre / State</Label>
                <Input id="claim-centre" value={form.centreState} onChange={(e) => setForm({ ...form, centreState: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="claim-location">Location</Label>
                <Input id="claim-location"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label htmlFor="claim-map">Map Link</Label>
                <Input id="claim-map" value={form.mapLink} onChange={(e) => setForm({ ...form, mapLink: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="claim-period">Period</Label>
                <Input id="claim-period" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} required />
              </div>
              <div>
                <Label htmlFor="claim-issue">Issue</Label>
                <Textarea id="claim-issue" value={form.issue} onChange={(e) => setForm({ ...form, issue: e.target.value })} required />
              </div>
              <div>
                <Label htmlFor="claim-reply">Reply from Department</Label>
                <Textarea id="claim-reply"
                  value={form.replyFromDepartment}
                  onChange={(e) => setForm({ ...form, replyFromDepartment: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="claim-travel-mode">Travel Mode</Label>
                <Select
                  value={form.travelMode}
                  onValueChange={(v) => setForm({ ...form, travelMode: v as 'cab' | 'own_vehicle' })}
                  required
                >
                  <SelectTrigger id="claim-travel-mode">
                    <SelectValue placeholder="Select mode" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(TRAVEL_MODE_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="claim-payer">Paid by</Label>
                <Select value={form.expensePayerId} onValueChange={(v) => setForm({ ...form, expensePayerId: v })}>
                  <SelectTrigger id="claim-payer">
                    <SelectValue placeholder="Self" />
                  </SelectTrigger>
                  <SelectContent>
                    {staffList.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.firstName} {s.lastName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          ) : (
            <>
              <div>
                <Label htmlFor="claim-payer">Paid by</Label>
                <Select value={form.expensePayerId} onValueChange={(v) => setForm({ ...form, expensePayerId: v })}>
                  <SelectTrigger id="claim-payer">
                    <SelectValue placeholder="Self" />
                  </SelectTrigger>
                  <SelectContent>
                    {staffList.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.firstName} {s.lastName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="claim-date">Date</Label>
                <Input id="claim-date"
                  type="date"
                  value={form.expenseDate}
                  onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
                  required
                />
              </div>
            </>
          )}
          <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>People covered</Label>
                  <Button type="button" size="sm" variant="outline" onClick={addParticipant}>
                    Add
                  </Button>
                </div>
                {participants.map((p, idx) => {
                  const rowEngagements = p.clientId
                    ? engagements.filter((e) => e.client?.id === p.clientId)
                    : engagements;
                  return (
                  <div key={idx} className="grid gap-2 border rounded-lg p-3 sm:grid-cols-2">
                    <div>
                      <Label htmlFor={`claim-person-${idx}`}>Person</Label>
                      <Select value={p.userId || undefined} onValueChange={(v) => updateParticipant(idx, { userId: v })}>
                        <SelectTrigger id={`claim-person-${idx}`}>
                          <SelectValue placeholder="Select person" />
                        </SelectTrigger>
                        <SelectContent>
                          {staffList.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.firstName} {s.lastName}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor={`claim-engagement-${idx}`}>Engagement</Label>
                      <Select
                        value={p.engagementId || undefined}
                        onValueChange={(v) => {
                          const eng = engagements.find((e) => e.id === v);
                          updateParticipant(idx, {
                            engagementId: v,
                            clientId: eng?.client?.id ?? p.clientId,
                          });
                        }}
                      >
                        <SelectTrigger id={`claim-engagement-${idx}`}>
                          <SelectValue placeholder="Optional" />
                        </SelectTrigger>
                        <SelectContent>
                          {rowEngagements.map((e) => (
                            <SelectItem key={e.id} value={e.id}>
                              {e.client?.name ? `${e.client.name} — ` : ''}{e.title}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor={`claim-client-${idx}`}>Client Name</Label>
                      <Select
                        value={p.clientId || undefined}
                        onValueChange={(v) => {
                          const eng = engagements.find((e) => e.id === p.engagementId);
                          updateParticipant(idx, {
                            clientId: v,
                            engagementId: eng?.client?.id === v ? p.engagementId : '',
                          });
                        }}
                      >
                        <SelectTrigger id={`claim-client-${idx}`}>
                          <SelectValue placeholder="Optional" />
                        </SelectTrigger>
                        <SelectContent>
                          {clients.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor={`claim-activity-${idx}`}>Activity Classification</Label>
                      <Select
                        value={p.workType || undefined}
                        onValueChange={(v) => updateParticipant(idx, { workType: v })}
                      >
                        <SelectTrigger id={`claim-activity-${idx}`}>
                          <SelectValue placeholder="Optional" />
                        </SelectTrigger>
                        <SelectContent>
                          {activities.map((w) => (
                            <SelectItem key={w} value={w}>
                              {w}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="sm:col-span-2">
                      <Label htmlFor={`claim-notes-${idx}`}>Notes</Label>
                      <Textarea id={`claim-notes-${idx}`}
                        value={p.notes}
                        onChange={(e) => updateParticipant(idx, { notes: e.target.value })}
                        rows={2}
                      />
                    </div>
                    {participants.length > 1 && (
                      <div className="flex items-end sm:col-span-2">
                        <Button type="button" size="sm" variant="ghost" onClick={() => removeParticipant(idx)}>
                          Remove
                        </Button>
                      </div>
                    )}
                  </div>
                  );
                })}
          </div>

          <div>
            <Label htmlFor="claim-receipt">Receipt / proof</Label>
            <Input id="claim-receipt"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,image/*,application/pdf"
              capture="environment"
              multiple
              onChange={(e) => setFiles(e.target.files)}
              required={proofRequired}
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Submitting…' : 'Submit'}
            </Button>
            <Button type="button" variant="outline" asChild>
              <Link to="/claims">Cancel</Link>
            </Button>
          </div>
        </form>
      </PanelCard>
    </AppPageContainer>
  );
}
