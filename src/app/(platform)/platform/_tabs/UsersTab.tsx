'use client';

// Users — the platform account directory.
//
// The one module the console did not have. Accounts were reachable only
// through the studio that owns them, so questions that span studios — who holds
// platform access, who has never signed in, which logins are still live for a
// suspended studio — meant opening studios one at a time.
//
// ── What it deliberately shows ──────────────────────────────────────────────
//
// Platform access is the GRANT, not the role. An account whose role says
// super_admin but which holds no live platform_owners row cannot reach the
// console, and a directory that printed the role as though it were access would
// describe a permission that does not exist. The badge reads has_platform_grant.
//
// Sessions are live refresh tokens, so "3 sessions" means three devices could
// act as this account right now — which is the number that matters when
// deciding whether to force a logout, and is not inferable from is_active.
//
// MFA is shown only for operators: that is the only role the backend lets
// enrol it (profile.js gates /mfa on requireSuperAdmin). "No MFA" on a trainer
// or member would report a gap they cannot close.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Loader2, ShieldCheck, Users2, UserX, Clock, UserPlus, LogOut, RotateCcw,
} from 'lucide-react';
import { EmptyState, FormField, SearchField, SelectInput, TextInput } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useCommandCenterRefresh } from '@/contexts/command-center-refresh';
import type { PlatformUser, PlatformUserQuery, PlatformUserSummary } from '@/lib/api';
import { roleLabel } from '@/lib/roles';
import { fmtDate } from '../_shared/format';
import { Center, ErrorState, inputCls, inputStyle } from '../_shared/ui';
import { errorMessage } from '@/lib/forms/errors';
import { CcCard, CcDonut, CcHBars } from '@/components/platform/cc-viz';
import { ccState } from '@/components/platform/ccTheme';

const PAGE = 50;

type RoleFilter = '' | 'trainer' | 'member' | 'platform';
type StatusFilter = '' | 'active' | 'inactive' | 'deleted';

/**
 * The summary, drawn. Counts come from the server in one pass, unpaged.
 * While they load the donuts read "—", never 0: a real zero and "not yet
 * known" are different facts.
 *
 * `total` includes soft-deleted accounts (matching the directory footer and
 * the State donut); `live` is the Accounts and Engagement denominator.
 */
function SummaryStrip({ s }: { s: PlatformUserSummary | null }) {
  const live = s ? s.total - s.deleted : 0;
  const other = s ? Math.max(0, live - s.owners - s.members - s.platform) : 0;
  return (
    <div className="order-last mt-6 grid gap-4 lg:order-none lg:mt-0 lg:mb-5">
      <CcCard tone="teal" eyebrow="Accounts" title={s ? `${live} on the platform` : 'Accounts'} icon={<Users2 size={15} />}>
        <CcDonut stack size={136} centerLabel="accounts" empty={s ? 'No account' : 'Loading'} data={s ? [
          { label: 'Trainers', value: s.owners },
          { label: 'Members', value: s.members },
          { label: 'Platform operators', value: s.platform },
          ...(other ? [{ label: 'Other staff', value: other }] : []),
        ] : []} />
      </CcCard>
      <CcCard tone="sky" eyebrow="State" title="Active, disabled, deleted" icon={<ShieldCheck size={15} />}>
        <CcDonut stack size={136} centerLabel="accounts" empty={s ? 'No account' : 'Loading'} data={s ? [
          { label: 'Active', value: s.active, color: ccState.healthy },
          { label: 'Disabled', value: s.inactive, color: ccState.warning },
          { label: 'Deleted', value: s.deleted, color: ccState.unknown },
        ] : []} />
      </CcCard>
      <CcCard tone="purple" eyebrow="Engagement" title="Who is actually signing in" icon={<Clock size={15} />}>
        {s ? (
          <CcHBars max={Math.max(1, live)} rows={[
            { label: 'Never signed in', value: s.never_signed_in, sub: `${s.never_signed_in} of ${live}` },
            { label: 'Dormant 90 days', value: s.dormant_90d, sub: `${s.dormant_90d} of ${live}` },
          ]} />
        ) : <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>—</p>}
      </CcCard>
    </div>
  );
}

function Badge({ children, tone }: { children: React.ReactNode; tone: 'ok' | 'warn' | 'bad' | 'mute' | 'brand' }) {
  const palette = {
    ok:    { bg: 'rgb(var(--rgb-emerald-500) / 0.10)',  fg: 'var(--emerald-700)', bd: 'rgb(var(--rgb-emerald-500) / 0.24)' },
    warn:  { bg: 'rgb(var(--rgb-amber-500) / 0.10)',  fg: 'var(--amber-700)', bd: 'rgb(var(--rgb-amber-500) / 0.24)' },
    bad:   { bg: 'rgb(var(--rgb-red-600) / 0.08)',   fg: 'var(--red-700)', bd: 'rgb(var(--rgb-red-600) / 0.22)' },
    brand: { bg: 'rgb(var(--rgb-brand) / 0.10)',   fg: 'var(--brand)', bd: 'rgb(var(--rgb-brand) / 0.24)' },
    mute:  { bg: 'var(--bg-subtle)',       fg: 'var(--text-muted)', bd: 'var(--border)' },
  }[tone];
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-[700] whitespace-nowrap"
      style={{ background: palette.bg, color: palette.fg, border: `1px solid ${palette.bd}` }}
    >
      {children}
    </span>
  );
}

function statusOf(u: PlatformUser): { label: string; tone: 'ok' | 'warn' | 'bad' | 'mute' } {
  if (u.deleted_at) return { label: 'Deleted', tone: 'bad' };
  if (!u.is_active) return { label: 'Disabled', tone: 'warn' };
  return { label: 'Active', tone: 'ok' };
}

/** Access is the grant; the role badge only says what the role is. */
function RoleBadge({ u }: { u: PlatformUser }) {
  if (u.role !== 'super_admin') return <Badge tone="mute">{roleLabel(u.role)}</Badge>;
  return u.has_platform_grant
    ? <Badge tone="brand">Platform</Badge>
    : <Badge tone="mute">No platform access</Badge>;
}

function SecurityBadges({ u }: { u: PlatformUser }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {u.role === 'super_admin' && (
        u.mfa_enabled ? <Badge tone="ok">MFA</Badge> : <Badge tone="mute">No MFA</Badge>
      )}
      {u.active_sessions > 0 && (
        <Badge tone={u.active_sessions > 3 ? 'warn' : 'mute'}>
          {u.active_sessions} live {u.active_sessions === 1 ? 'session' : 'sessions'}
        </Badge>
      )}
    </div>
  );
}

const ACTION_BTN = 'flex min-h-[34px] items-center gap-1 rounded-[9px] px-2 text-[12px] font-[650] disabled:opacity-40';

function ManageActions({ u, meId, busy, onSignOut, onRevoke, onGrant }: {
  u: PlatformUser;
  meId: string | undefined;
  busy: string;
  onSignOut: (u: PlatformUser) => void;
  onRevoke: (u: PlatformUser) => void;
  onGrant: (u: PlatformUser) => void;
}) {
  if (u.role !== 'super_admin' || u.deleted_at) return null;
  const canSignOut = u.has_platform_grant && u.active_sessions > 0;
  // The server refuses self-revocation (another operator must do it).
  const canRevoke = u.has_platform_grant && u.id !== meId;
  const canRestore = !u.has_platform_grant && !u.organization_id;
  if (!canSignOut && !canRevoke && !canRestore) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {canSignOut && (
        <button
          onClick={() => onSignOut(u)}
          disabled={busy === `signout:${u.id}`}
          className={ACTION_BTN}
          style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
          title="Sign out of every device (password unchanged)"
        >
          <LogOut size={12} />
          Sign out
        </button>
      )}
      {canRevoke && (
        <button
          onClick={() => onRevoke(u)}
          disabled={busy === `revoke:${u.id}`}
          className={ACTION_BTN}
          style={{ background: 'rgb(var(--rgb-red-600) / 0.08)', border: '1px solid rgb(var(--rgb-red-600) / 0.22)', color: 'var(--danger-text)' }}
        >
          <UserX size={12} />
          Revoke
        </button>
      )}
      {canRestore && (
        <button
          onClick={() => onGrant(u)}
          disabled={busy === `grant:${u.id}`}
          className={ACTION_BTN}
          style={{ background: 'rgb(var(--rgb-emerald-500) / 0.10)', border: '1px solid rgb(var(--rgb-emerald-500) / 0.24)', color: 'var(--emerald-700)' }}
        >
          <RotateCcw size={12} />
          Restore access
        </button>
      )}
    </div>
  );
}

/** One relative format for the whole column; the exact date is the title. */
function lastSeen(iso?: string | null): string {
  if (!iso) return 'Never';
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function UsersTab() {
  const meId = useAuth().user?.id;
  const [rows, setRows] = useState<PlatformUser[]>([]);
  const [summary, setSummary] = useState<PlatformUserSummary | null>(null);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // `q` is what the box shows; `search` is what has been sent. Separating them
  // is what makes the debounce below visible rather than laggy — the field
  // stays responsive while the request waits.
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<RoleFilter>('');
  const [status, setStatus] = useState<StatusFilter>('');

  // Operator team. The account is created first and the setup link is emailed
  // in the same request, so there is no half-made login the operator has to
  // finish by hand.
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busy, setBusy] = useState('');
  const [action, setAction] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => { setSearch(q.trim()); setOffset(0); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const query = useMemo<PlatformUserQuery>(() => ({
    q: search || undefined,
    role: role || undefined,
    status: status || undefined,
    limit: PAGE,
    offset,
  }), [search, role, status, offset]);

  // Responses can arrive out of order when filters change quickly; only the
  // newest request may write the table.
  const reqId = useRef(0);
  const load = useCallback(async (): Promise<boolean> => {
    const id = ++reqId.current;
    setLoading(true);
    setError('');
    try {
      const res = await api.superAdmin.listUsers(query);
      if (id !== reqId.current) return true;
      setRows(res.data ?? []);
      setTotal(res.total ?? 0);
      return true;
    } catch (e) {
      if (id !== reqId.current) return true;
      setError(errorMessage(e, 'Could not load the directory'));
      return false;
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [query]);

  useEffect(() => { void load(); }, [load]);

  // The summary is unfiltered by design — it describes the platform, not the
  // current query — so it loads once and after a refresh or team change.
  const loadSummary = useCallback(async (): Promise<boolean> => {
    try {
      const r = await api.superAdmin.userSummary();
      setSummary(r.data);
      return true;
    } catch {
      setSummary(null);
      return false;
    }
  }, []);
  useEffect(() => { void loadSummary(); }, [loadSummary]);

  // One loader for the shell's refresh button and pull-to-refresh. It must
  // throw on failure so the shell can report it.
  const refreshAll = useCallback(async () => {
    const results = await Promise.all([load(), loadSummary()]);
    if (results.includes(false)) throw new Error('Could not refresh the directory');
  }, [load, loadSummary]);
  useCommandCenterRefresh(refreshAll);

  const afterChange = async (ok: boolean, text: string) => {
    setAction({ ok, text });
    await Promise.all([load(), loadSummary()]);
  };

  const createOperator = async () => {
    setSubmitting(true);
    setAction(null);
    try {
      const r = await api.superAdmin.createOperator({ name: newName.trim(), email: newEmail.trim() });
      setShowCreate(false);
      setNewName('');
      setNewEmail('');
      await afterChange(true, r.data.message);
    } catch (e) {
      setAction({ ok: false, text: errorMessage(e, 'Could not create the operator') });
    } finally {
      setSubmitting(false);
    }
  };

  const grantAccess = async (u: PlatformUser) => {
    if (!window.confirm(`Restore platform access for ${u.name}? Their previous sessions stay ended, so they must sign in again.`)) return;
    setBusy(`grant:${u.id}`);
    try {
      const r = await api.superAdmin.grantPlatformAccess(u.id);
      await afterChange(true, r.data.message);
    } catch (e) {
      setAction({ ok: false, text: errorMessage(e, 'Could not grant access') });
    } finally {
      setBusy('');
    }
  };

  const revokeAccess = async (u: PlatformUser) => {
    if (!window.confirm(`Revoke platform access for ${u.name}? They lose the console immediately and every session ends.`)) return;
    setBusy(`revoke:${u.id}`);
    try {
      const r = await api.superAdmin.revokePlatformAccess(u.id);
      await afterChange(true, r.data.message);
    } catch (e) {
      setAction({ ok: false, text: errorMessage(e, 'Could not revoke access') });
    } finally {
      setBusy('');
    }
  };

  const signOut = async (u: PlatformUser) => {
    if (!window.confirm(`Sign ${u.name} out of every device? Their password does not change; they can sign back in.`)) return;
    setBusy(`signout:${u.id}`);
    try {
      await api.superAdmin.forceLogout(u.id);
      await afterChange(true, `${u.name} was signed out of every device.`);
    } catch (e) {
      setAction({ ok: false, text: errorMessage(e, 'Could not end the sessions') });
    } finally {
      setBusy('');
    }
  };

  const filtering = Boolean(search || role || status);

  if (error && !rows.length) return <ErrorState error={error} onRetry={load} />;

  return (
    <div className="flex flex-col">
      <SummaryStrip s={summary} />

      {/* Controls */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="min-w-[200px] flex-1">
          <SearchField
            label="Search accounts by name or email"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        <FormField label="Filter by role" labelHidden>
          <SelectInput
            className={inputCls}
            style={{ ...inputStyle, width: 'auto' }}
            value={role}
            onChange={(e) => { setRole(e.target.value as RoleFilter); setOffset(0); }}
          >
            <option value="">All roles</option>
            <option value="trainer">Trainers</option>
            <option value="member">Members</option>
            <option value="platform">Platform operators</option>
          </SelectInput>
        </FormField>

        <FormField label="Filter by account status" labelHidden>
          <SelectInput
            className={inputCls}
            style={{ ...inputStyle, width: 'auto' }}
            value={status}
            onChange={(e) => { setStatus(e.target.value as StatusFilter); setOffset(0); }}
          >
            <option value="">Any status</option>
            <option value="active">Active</option>
            <option value="inactive">Disabled</option>
            <option value="deleted">Deleted</option>
          </SelectInput>
        </FormField>

        <button
          onClick={() => { setShowCreate((v) => !v); setAction(null); }}
          className="flex min-h-[44px] items-center gap-1.5 rounded-[11px] px-3 text-[12px] font-[700]"
          style={{ background: 'rgb(var(--rgb-brand) / 0.10)', border: '1px solid rgb(var(--rgb-brand) / 0.24)', color: 'var(--brand)' }}
        >
          <UserPlus size={13} />
          Add operator
        </button>
      </div>

      {showCreate && (
        <div className="mb-4 rounded-[14px] p-3.5" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <p className="text-[13px] font-[750]" style={{ color: 'var(--text-primary)' }}>Add a platform operator</p>
          <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Creates a separate account with no studio. They receive an emailed link to set their own
            password, and must enrol two-factor before the console opens.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <FormField label="Name" className="min-w-[180px] flex-1">
              <TextInput
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                autoComplete="off"
              />
            </FormField>
            <FormField label="Email" className="min-w-[220px] flex-1">
              <TextInput
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                autoComplete="off"
              />
            </FormField>
            <button
              onClick={createOperator}
              disabled={submitting || !newName.trim() || !newEmail.trim()}
              className="flex min-h-[44px] items-center gap-1.5 rounded-[11px] px-4 text-[12px] font-[700] disabled:opacity-40"
              style={{ background: 'var(--brand)', color: '#fff' }}
            >
              {submitting
                ? <Loader2 size={13} className="animate-spin" />
                : <UserPlus size={13} />}
              Create &amp; email link
            </button>
          </div>
        </div>
      )}

      {action && (
        <p
          role="status"
          className="mb-3 text-[12px] font-[650]"
          style={{ color: action.ok ? 'var(--success-text)' : 'var(--danger-text)' }}
        >
          {action.text}
        </p>
      )}
      {error && rows.length > 0 && (
        <p role="alert" className="mb-3 text-[12px] font-[650]" style={{ color: 'var(--danger-text)' }}>
          {error}
        </p>
      )}

      {loading && !rows.length ? (
        <Center><Loader2 size={22} className="animate-spin" style={{ color: 'var(--brand)' }} /></Center>
      ) : !rows.length ? (
        <EmptyState
          icon={<Users2 size={22} />}
          title={filtering ? 'No accounts match' : 'No accounts yet'}
          description={
            filtering
              ? 'Nothing on the platform matches these filters. Clearing them shows every account.'
              : 'Accounts appear here as studios are created and their owners are invited.'
          }
        />
      ) : (
        <>
          {/* Phones: one card per account. The seven-column table is 2.4 screens
              wide on a 360px viewport and its actions scrolled away from the
              name, so it only renders from md up. */}
          <ul className="space-y-2.5 md:hidden">
            {rows.map((u) => {
              const st = statusOf(u);
              return (
                <li
                  key={u.id}
                  className="rounded-[14px] p-3.5"
                  style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-[650]" style={{ color: 'var(--text-primary)' }}>{u.name}</div>
                      <div className="break-words text-[12px]" style={{ color: 'var(--text-muted)' }}>{u.email}</div>
                    </div>
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <RoleBadge u={u} />
                    {u.organization_name && (
                      <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>{u.organization_name}</span>
                    )}
                    {u.organization_status === 'suspended' && <Badge tone="warn">Studio suspended</Badge>}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <SecurityBadges u={u} />
                    <span
                      className="text-[12px]"
                      style={{ color: 'var(--text-muted)' }}
                      title={u.last_login ? fmtDate(u.last_login) : undefined}
                    >
                      {lastSeen(u.last_login)}
                    </span>
                  </div>
                  <div className="mt-2 empty:hidden">
                    <ManageActions u={u} meId={meId} busy={busy} onSignOut={signOut} onRevoke={revokeAccess} onGrant={grantAccess} />
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Horizontal scroll on the CONTAINER, so the page itself never
              scrolls sideways; the Account column sticks while scrolled. */}
          <div className="hidden overflow-x-auto rounded-[14px] md:block" style={{ border: '1px solid var(--border)' }} role="region" aria-label="Platform users" tabIndex={0}>
            <table className="w-full min-w-[860px] border-collapse text-[13px]">
              <thead>
                <tr style={{ background: 'var(--bg-subtle)' }}>
                  {['Account', 'Studio', 'Role', 'Status', 'Security', 'Last seen', 'Manage'].map((h, i) => (
                    <th
                      key={h}
                      className={`px-3 py-2.5 text-left text-[12px] font-[750] uppercase tracking-wide${i === 0 ? ' sticky left-0 z-10' : ''}`}
                      style={{ color: 'var(--text-muted)', background: i === 0 ? 'var(--bg-subtle)' : undefined }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => {
                  const st = statusOf(u);
                  return (
                    <tr key={u.id} style={{ borderTop: '1px solid var(--border)' }}>
                      <td
                        className="sticky left-0 z-10 px-3 py-2.5"
                        style={{ background: 'var(--bg-canvas)', boxShadow: '1px 0 0 var(--border)' }}
                      >
                        <div className="font-[650]" style={{ color: 'var(--text-primary)' }}>{u.name}</div>
                        <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>{u.email}</div>
                      </td>
                      <td className="px-3 py-2.5" style={{ color: 'var(--text-muted)' }}>
                        {u.organization_name ?? <span title="Platform accounts belong to no studio">—</span>}
                        {u.organization_status === 'suspended' && (
                          <div className="mt-0.5"><Badge tone="warn">Studio suspended</Badge></div>
                        )}
                      </td>
                      <td className="px-3 py-2.5"><RoleBadge u={u} /></td>
                      <td className="px-3 py-2.5"><Badge tone={st.tone}>{st.label}</Badge></td>
                      <td className="px-3 py-2.5"><SecurityBadges u={u} /></td>
                      <td
                        className="px-3 py-2.5 whitespace-nowrap"
                        style={{ color: 'var(--text-muted)' }}
                        title={u.last_login ? fmtDate(u.last_login) : undefined}
                      >
                        {lastSeen(u.last_login)}
                      </td>
                      <td className="px-3 py-2.5">
                        <ManageActions u={u} meId={meId} busy={busy} onSignOut={signOut} onRevoke={revokeAccess} onGrant={grantAccess} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Paging. Shown always, not only when there is a next page, so the
              total is visible — "showing 50 of 50" and "showing 50 of 3,200"
              are very different things to an operator. */}
          <div className="mt-3 flex items-center justify-between text-[12px]" style={{ color: 'var(--text-muted)' }}>
            <span className="tabular-nums">
              {offset + 1}–{Math.min(offset + rows.length, total)} of {total.toLocaleString()}
            </span>
            <div className="flex gap-2">
              <button
                disabled={offset === 0 || loading}
                onClick={() => setOffset(Math.max(0, offset - PAGE))}
                className="min-h-[44px] rounded-[10px] px-3 font-[650] disabled:opacity-40"
                style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
              >
                Previous
              </button>
              <button
                disabled={offset + rows.length >= total || loading}
                onClick={() => setOffset(offset + PAGE)}
                className="min-h-[44px] rounded-[10px] px-3 font-[650] disabled:opacity-40"
                style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default UsersTab;
