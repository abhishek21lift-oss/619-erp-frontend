'use client';

// Data & Privacy — DSAR export / erasure and legal holds.
//
// Two actions here are irreversible or legally significant, so they are not
// one click: erasure needs the word ERASE typed AND a reason, and releasing a
// hold needs a reason. The export is a download, not a stored copy; the server
// keeps only a manifest, and this screen says so.
//
// IDs are entered explicitly in v1. A picker is a nicer screen backed by the
// same two ids; it can come later without changing the API.

import { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck, Loader2, Download, Eraser, Lock, Unlock, Plus, RefreshCw, AlertTriangle,
} from 'lucide-react';
import { api } from '@/lib/api';
import { apiBase, tenantAuthHeaders } from '@/lib/http';
import { errorMessage } from '@/lib/forms/errors';
import { TextInput, SelectInput, FormField } from '@/components/ui/form';
import { Panel, SectionLabel } from './console';
import type { DataRequest, DataRequestType, LegalHold } from '@/lib/api/types';

function shortDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isFinite(d.getTime())
    ? d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';
}

function scopeOf(row: { pt_client_id: string | null }): string {
  return row.pt_client_id ?? 'whole studio';
}

export default function PrivacyCentre() {
  const [requests, setRequests] = useState<DataRequest[]>([]);
  const [holds, setHolds] = useState<LegalHold[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    organization_id: '', pt_client_id: '', type: 'export' as DataRequestType, reason: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [action, setAction] = useState<{ kind: 'erase' | 'reject'; id: string } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [actionConfirm, setActionConfirm] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  const [holdForm, setHoldForm] = useState({ organization_id: '', pt_client_id: '', reason: '' });
  const [holdError, setHoldError] = useState('');
  const [placing, setPlacing] = useState(false);
  const [releasing, setReleasing] = useState<{ id: string; reason: string } | null>(null);
  const [releaseError, setReleaseError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [r, h] = await Promise.all([api.superAdmin.listDataRequests(), api.superAdmin.listLegalHolds()]);
      setRequests(r.data);
      setHolds(h.data);
    } catch (e) {
      setError(errorMessage(e, 'Could not load data requests'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const create = async () => {
    setFormError('');
    if (!form.organization_id.trim()) return setFormError('Studio id is required.');
    if (!form.reason.trim()) return setFormError('Reason is required.');
    setSaving(true);
    try {
      await api.superAdmin.createDataRequest({
        organization_id: form.organization_id.trim(),
        pt_client_id: form.pt_client_id.trim() || null,
        type: form.type,
        reason: form.reason.trim(),
      });
      setForm({ organization_id: '', pt_client_id: '', type: 'export', reason: '' });
      await load();
    } catch (e) {
      setFormError(errorMessage(e, 'Could not record the request'));
    } finally {
      setSaving(false);
    }
  };

  const download = async (row: DataRequest) => {
    setError('');
    try {
      const res = await fetch(api.superAdmin.dataRequestExportUrl(row.id), {
        method: 'POST', credentials: 'include', headers: { ...tenantAuthHeaders() },
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1]
        ?? `dsar-${row.id}.json`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      await load();
    } catch (e) {
      setError(errorMessage(e, 'Could not build the export'));
    }
  };

  const runAction = async () => {
    if (!action) return;
    setActionError('');
    if (!actionReason.trim()) return setActionError('Reason is required.');
    if (action.kind === 'erase' && actionConfirm !== 'ERASE') {
      return setActionError('Type ERASE to confirm.');
    }
    setBusy(true);
    try {
      if (action.kind === 'erase') {
        await api.superAdmin.eraseDataRequest(action.id, { confirm: 'ERASE', reason: actionReason.trim() });
      } else {
        await api.superAdmin.rejectDataRequest(action.id, actionReason.trim());
      }
      setAction(null);
      setActionReason('');
      setActionConfirm('');
      await load();
    } catch (e) {
      setActionError(errorMessage(e, action.kind === 'erase'
        ? 'Erasure was refused'
        : 'Could not reject the request'));
    } finally {
      setBusy(false);
    }
  };

  const placeHold = async () => {
    setHoldError('');
    if (!holdForm.organization_id.trim()) return setHoldError('Studio id is required.');
    if (!holdForm.reason.trim()) return setHoldError('Reason is required.');
    setPlacing(true);
    try {
      await api.superAdmin.placeLegalHold({
        organization_id: holdForm.organization_id.trim(),
        pt_client_id: holdForm.pt_client_id.trim() || null,
        reason: holdForm.reason.trim(),
      });
      setHoldForm({ organization_id: '', pt_client_id: '', reason: '' });
      await load();
    } catch (e) {
      setHoldError(errorMessage(e, 'Could not place the hold'));
    } finally {
      setPlacing(false);
    }
  };

  const releaseHold = async () => {
    if (!releasing) return;
    setReleaseError('');
    if (!releasing.reason.trim()) return setReleaseError('Reason is required.');
    setBusy(true);
    try {
      await api.superAdmin.releaseLegalHold(releasing.id, releasing.reason.trim());
      setReleasing(null);
      await load();
    } catch (e) {
      setReleaseError(errorMessage(e, 'Could not release the hold'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <p className="max-w-[72ch] text-[12px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Exports are generated on demand and downloaded as JSON — the platform keeps only a
          manifest. Erasure anonymises the member, revokes the login and removes AI chats;
          payments and invoices are retained for their legal retention period.
        </p>
        <button type="button" onClick={load} disabled={loading}
          className="flex shrink-0 items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-[12px] font-[650]"
          style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
          {loading ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
          Refresh
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-[10px] px-3 py-2 text-[12px]"
          style={{ background: 'rgb(var(--rgb-red-600) / 0.08)', color: 'var(--danger-text)' }}>{error}</p>
      )}

      <SectionLabel hint="recorded ask → explicit action">Data requests</SectionLabel>

      <Panel>
        <div className="grid gap-2 sm:grid-cols-[1.3fr_1fr_110px_1.6fr_auto]">
          <FormField label="Studio id">
            <TextInput className="w-full" value={form.organization_id}
              onChange={(e) => setForm({ ...form, organization_id: e.target.value })} />
          </FormField>
          <FormField label="Member id (blank = studio)">
            <TextInput className="w-full" value={form.pt_client_id}
              onChange={(e) => setForm({ ...form, pt_client_id: e.target.value })} />
          </FormField>
          <FormField label="Type">
            <SelectInput className="w-full" value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as DataRequestType })}>
              <option value="export">export</option>
              <option value="erasure">erasure</option>
            </SelectInput>
          </FormField>
          <FormField label="Reason">
            <TextInput className="w-full" value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </FormField>
          <div className="flex items-end">
            <button type="button" onClick={create} disabled={saving}
              className="flex w-full items-center justify-center gap-1.5 rounded-[9px] px-3 py-2 text-[12px] font-[700] text-white disabled:opacity-50"
              style={{ background: 'var(--brand)' }}>
              {saving ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
              Record
            </button>
          </div>
        </div>
        {formError && <p role="alert" className="mt-2 text-[12px]" style={{ color: 'var(--danger-text)' }}>{formError}</p>}
      </Panel>

      <Panel padded={false} className="overflow-hidden">
        {requests.length === 0 && !loading ? (
          <p className="py-8 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>No data requests recorded.</p>
        ) : (
          <div className="overflow-x-auto" role="region" aria-label="Data requests" tabIndex={0}>
            <table className="w-full min-w-[740px] text-left">
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  {['Studio', 'Member', 'Type', 'Status', 'Reason', 'Actions'].map((h) => (
                    <th key={h} className="px-3 py-2 text-[12px] font-[750] uppercase tracking-wide"
                      style={{ color: 'var(--text-disabled)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td className="px-3 py-2.5">
                      <p className="text-[12px] font-[650]" style={{ color: 'var(--text-primary)' }}>
                        {r.organization_id.slice(0, 8)}…
                      </p>
                      <p className="text-[12px]" style={{ color: 'var(--text-disabled)' }}>{shortDate(r.requested_at)}</p>
                    </td>
                    <td className="px-3 py-2.5 text-[12px]" style={{ color: 'var(--text-secondary)' }}>{scopeOf(r)}</td>
                    <td className="px-3 py-2.5 text-[12px]" style={{ color: 'var(--text-secondary)' }}>{r.type}</td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-full px-1.5 py-0.5 text-[12px] font-[750] uppercase tracking-wide"
                        style={{
                          background: 'var(--bg-subtle)',
                          color: r.status === 'completed' ? 'var(--success-text)'
                            : r.status === 'failed' ? 'var(--danger-text)' : 'var(--text-secondary)',
                        }}>{r.status}</span>
                      {r.error && (
                        <p className="mt-1 max-w-[190px] text-[12px]" style={{ color: 'var(--danger-text)' }}>{r.error}</p>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="max-w-[220px] text-[12px]" style={{ color: 'var(--text-secondary)' }}>{r.reason}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {r.status === 'pending' && r.type === 'export' && (
                          <button type="button" onClick={() => download(r)}
                            className="flex items-center gap-1 rounded-[7px] px-2 py-1 text-[12px] font-[650]"
                            style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
                            <Download size={11} /> Export
                          </button>
                        )}
                        {r.status === 'pending' && r.type === 'erasure' && (
                          <button type="button" aria-label={`Erase ${r.id}`}
                            onClick={() => { setAction({ kind: 'erase', id: r.id }); setActionError(''); setActionReason(''); setActionConfirm(''); }}
                            className="flex items-center gap-1 rounded-[7px] px-2 py-1 text-[12px] font-[650]"
                            style={{ background: 'rgb(var(--rgb-red-600) / 0.08)', color: 'var(--danger-text)' }}>
                            <Eraser size={11} /> Erase
                          </button>
                        )}
                        {r.status === 'pending' && (
                          <button type="button" onClick={() => { setAction({ kind: 'reject', id: r.id }); setActionError(''); setActionReason(''); }}
                            className="rounded-[7px] px-2 py-1 text-[12px] font-[650]"
                            style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                            Reject
                          </button>
                        )}
                      </div>

                      {action?.id === r.id && (
                        <div className="mt-2 rounded-[9px] p-2"
                          style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                          {action.kind === 'erase' && (
                            <FormField label="Type ERASE to confirm" density="compact">
                              <TextInput className="w-full" value={actionConfirm}
                                onChange={(e) => setActionConfirm(e.target.value)} />
                            </FormField>
                          )}
                          <FormField
                            label={action.kind === 'erase' ? 'Reason for erasure' : 'Reason for rejection'}
                            density="compact">
                            <TextInput className="w-full" value={actionReason}
                              onChange={(e) => setActionReason(e.target.value)} />
                          </FormField>
                          {actionError && <p role="alert" className="mb-1 text-[12px]" style={{ color: 'var(--danger-text)' }}>{actionError}</p>}
                          <div className="flex gap-1">
                            <button type="button" onClick={runAction} disabled={busy}
                              className="flex items-center gap-1 rounded-[7px] px-2 py-1 text-[12px] font-[700] text-white disabled:opacity-50"
                              style={{ background: action.kind === 'erase' ? 'var(--danger)' : 'var(--brand)' }}>
                              {busy ? <Loader2 size={11} className="animate-spin" /> : <ShieldCheck size={11} />}
                              {action.kind === 'erase' ? 'Confirm erasure' : 'Confirm rejection'}
                            </button>
                            <button type="button" onClick={() => setAction(null)}
                              className="rounded-[7px] px-2 py-1 text-[12px]"
                              style={{ color: 'var(--text-muted)' }}>Cancel</button>
                          </div>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <SectionLabel hint="freezes erasure only">Legal holds</SectionLabel>

      <Panel>
        <div className="grid gap-2 sm:grid-cols-[1.3fr_1fr_1.6fr_auto]">
          <FormField label="Studio id for the hold">
            <TextInput className="w-full" value={holdForm.organization_id}
              onChange={(e) => setHoldForm({ ...holdForm, organization_id: e.target.value })} />
          </FormField>
          <FormField label="Member id (blank = studio)">
            <TextInput className="w-full" value={holdForm.pt_client_id}
              onChange={(e) => setHoldForm({ ...holdForm, pt_client_id: e.target.value })} />
          </FormField>
          <FormField label="Reason">
            <TextInput className="w-full" value={holdForm.reason}
              onChange={(e) => setHoldForm({ ...holdForm, reason: e.target.value })} />
          </FormField>
          <div className="flex items-end">
            <button type="button" onClick={placeHold} disabled={placing}
              className="flex w-full items-center justify-center gap-1.5 rounded-[9px] px-3 py-2 text-[12px] font-[700] text-white disabled:opacity-50"
              style={{ background: 'var(--brand)' }}>
              {placing ? <Loader2 size={12} className="animate-spin" /> : <Lock size={12} />}
              Place hold
            </button>
          </div>
        </div>
        {holdError && <p role="alert" className="mt-2 text-[12px]" style={{ color: 'var(--danger-text)' }}>{holdError}</p>}
      </Panel>

      <Panel padded={false} className="overflow-hidden">
        {holds.length === 0 && !loading ? (
          <p className="py-8 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>No legal holds on record.</p>
        ) : (
          <div className="overflow-x-auto" role="region" aria-label="Legal holds" tabIndex={0}>
            <table className="w-full min-w-[680px] text-left">
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  {['Scope', 'Reason', 'Placed', 'Placed by', 'Release'].map((h) => (
                    <th key={h} className="px-3 py-2 text-[12px] font-[750] uppercase tracking-wide"
                      style={{ color: 'var(--text-disabled)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {holds.map((h) => (
                  <tr key={h.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td className="px-3 py-2.5 text-[12px]" style={{ color: 'var(--text-secondary)' }}>{scopeOf(h)}</td>
                    <td className="px-3 py-2.5 text-[12px]" style={{ color: 'var(--text-primary)' }}>{h.reason}</td>
                    <td className="px-3 py-2.5 text-[12px]" style={{ color: 'var(--text-secondary)' }}>{shortDate(h.placed_at)}</td>
                    <td className="px-3 py-2.5 text-[12px]" style={{ color: 'var(--text-secondary)' }}>{h.placed_by_name ?? '—'}</td>
                    <td className="px-3 py-2.5">
                      {h.released_at ? (
                        <span className="text-[12px]" style={{ color: 'var(--text-disabled)' }}>released {shortDate(h.released_at)}</span>
                      ) : releasing?.id === h.id ? (
                        <div>
                          <TextInput aria-label="Reason for release" className="w-full"
                            value={releasing.reason}
                            onChange={(e) => setReleasing({ id: h.id, reason: e.target.value })} />
                          {releaseError && <p role="alert" className="mt-1 text-[12px]" style={{ color: 'var(--danger-text)' }}>{releaseError}</p>}
                          <div className="mt-1 flex gap-1">
                            <button type="button" onClick={releaseHold} disabled={busy}
                              className="flex items-center gap-1 rounded-[7px] px-2 py-1 text-[12px] font-[700] text-white disabled:opacity-50"
                              style={{ background: 'var(--brand)' }}>
                              {busy ? <Loader2 size={11} className="animate-spin" /> : <Unlock size={11} />} Release
                            </button>
                            <button type="button" onClick={() => setReleasing(null)}
                              className="rounded-[7px] px-2 py-1 text-[12px]" style={{ color: 'var(--text-muted)' }}>Cancel</button>
                          </div>
                        </div>
                      ) : (
                        <button type="button" onClick={() => { setReleasing({ id: h.id, reason: '' }); setReleaseError(''); }}
                          className="flex items-center gap-1 rounded-[7px] px-2 py-1 text-[12px] font-[650]"
                          style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
                          <Unlock size={11} /> Release
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <p className="flex items-start gap-1.5 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
        <AlertTriangle size={12} className="mt-0.5 shrink-0" />
        Uploaded file bytes are not bundled in an export. Photo and consent URLs are listed; download
        them from the studio before erasure.
      </p>
    </div>
  );
}
