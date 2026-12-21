import { useState, useEffect } from 'react';
import {
  PencilSimple as Edit2,
  Check,
  X,
  SpinnerGap as Loader2,
} from '@phosphor-icons/react';
import api from '../../services/api';
import { appAlert, appConfirm } from '../../context/AppDialogContext';
import type { Firm } from '../../types';
import { getApiErrorMessage, pickFormPayload } from '@/lib/formPayload';
import { useAuth } from '../../context/AuthContext';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const FIRM_FIELD_KEYS = [
  'name', 'registrationNo', 'pan', 'gstin', 'address', 'city', 'state', 'pincode', 'phone', 'email', 'website', 'expenseSubmissionWindowDays', 'bioDeviationMinutes',
] as const;

const FIRM_FIELDS: { key: keyof Firm; label: string }[] = [
  { key: 'name', label: 'Firm Name' },
  { key: 'registrationNo', label: 'FRN' },
  { key: 'pan', label: 'PAN' },
  { key: 'gstin', label: 'GSTIN' },
  { key: 'address', label: 'Address' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'pincode', label: 'Pincode' },
  { key: 'phone', label: 'Phone' },
  { key: 'email', label: 'Email' },
  { key: 'website', label: 'Website' },
  { key: 'expenseSubmissionWindowDays', label: 'Expense submission window (days)' },
  { key: 'bioDeviationMinutes', label: 'Biometric vs app deviation (minutes)' },
];

export default function SettingsFirmTab() {
  const { user } = useAuth();
  const isHrOnly = user?.role === 'HR';
  const visibleFields = isHrOnly
    ? FIRM_FIELDS.filter((f) => f.key === 'expenseSubmissionWindowDays' || f.key === 'bioDeviationMinutes')
    : FIRM_FIELDS;
  const [firm, setFirm] = useState<Firm | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Partial<Firm>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/admin/firm')
      .then(({ data }) => { setFirm(data); setForm(data); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    if (!isHrOnly && !form.name?.trim()) {
      setError('Firm name is required.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const keys = isHrOnly
        ? (['expenseSubmissionWindowDays', 'bioDeviationMinutes'] as const)
        : FIRM_FIELD_KEYS;
      const payload = pickFormPayload(form as Record<string, unknown>, [...keys]);
      const { data } = await api.put('/admin/firm', payload);
      setFirm(data);
      setForm(data);
      setEditing(false);
      await appAlert({ title: 'Saved', message: 'Firm settings updated successfully.' });
    } catch (err) {
      const message = getApiErrorMessage(err, 'Failed to update firm settings');
      setError(message);
      await appAlert({ title: 'Could not save', message });
    } finally {
      setSaving(false);
    }
  };

  const [savingTwoFactor, setSavingTwoFactor] = useState(false);
  const toggleTwoFactor = async (requireTwoFactor: boolean) => {
    if (requireTwoFactor && !(await appConfirm({
      title: 'Require 2FA?',
      message: 'Admins and Partners without an authenticator will be signed out and must set one up at their next sign-in.',
      confirmLabel: 'Require 2FA',
      cancelLabel: 'Cancel',
    }))) return;
    setSavingTwoFactor(true);
    try {
      const { data } = await api.put('/admin/firm', { requireTwoFactor });
      setFirm(data);
      setForm(data);
    } catch (err) {
      await appAlert({ title: 'Could not save', message: getApiErrorMessage(err, 'Failed to update two-factor setting') });
    } finally {
      setSavingTwoFactor(false);
    }
  };

  if (loading) {
    return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>{isHrOnly ? 'HR attendance & claims settings' : 'Firm Profile'}</CardTitle>
          <CardDescription>
            {isHrOnly
              ? 'Claim submit window and biometric vs app login deviation limit'
              : 'Manage your CA firm details and contact information'}
          </CardDescription>
        </div>
        {!editing ? (
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Edit2 size={14} /> Edit
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="icon" onClick={() => { setEditing(false); setForm(firm || {}); setError(''); }}>
              <X size={14} />
            </Button>
            <Button type="button" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check size={14} />}
              {saving ? 'Saving...' : 'Save'}
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent>
        {error && (
          <div className="mb-4 p-3 bg-destructive/10 border border-destructive/30 rounded-lg text-destructive text-sm">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {visibleFields.map(({ key, label }) => (
            <div key={key} className="space-y-2">
              <Label>{label}</Label>
              {editing ? (
                key === 'expenseSubmissionWindowDays' || key === 'bioDeviationMinutes' ? (
                  <Input
                    type="number"
                    min={key === 'bioDeviationMinutes' ? 0 : 1}
                    max={key === 'bioDeviationMinutes' ? 240 : 30}
                    value={String(
                      (form as Record<string, unknown>)[key] ??
                        (key === 'bioDeviationMinutes' ? 30 : 3)
                    )}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        [key]:
                          parseInt(e.target.value, 10) ||
                          (key === 'bioDeviationMinutes' ? 30 : 3),
                      })
                    }
                  />
                ) : (
                  <Input
                    value={(form as Record<string, any>)[key] || ''}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  />
                )
              ) : (
                <p className="text-sm text-foreground py-2">
                  {(firm as Record<string, any>)?.[key] ??
                    (key === 'expenseSubmissionWindowDays'
                      ? 3
                      : key === 'bioDeviationMinutes'
                        ? 30
                        : '—')}
                </p>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
    {user?.role === 'Admin' && firm && (
      <Card>
        <CardHeader>
          <CardTitle>Two-factor authentication</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-4">
          <Label htmlFor="firm-require-2fa">Require 2FA for Admins and Partners</Label>
          <Switch
            id="firm-require-2fa"
            checked={Boolean(firm.requireTwoFactor)}
            disabled={savingTwoFactor}
            onCheckedChange={toggleTwoFactor}
          />
        </CardContent>
      </Card>
    )}
    </div>
  );
}
