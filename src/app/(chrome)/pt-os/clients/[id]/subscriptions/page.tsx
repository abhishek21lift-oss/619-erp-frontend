'use client';

import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { m } from 'framer-motion';
import {
  ArrowLeft, Repeat, Layers, PiggyBank, IndianRupee, AlertTriangle,
  CheckCircle, RefreshCw, User, Dumbbell, Calendar, UserPlus, CalendarPlus,
} from 'lucide-react';
import Guard from '@/components/Guard';
import { hasPtTerm } from '@/lib/pt-term';
import { Button, DonutChart, HeroChip, PageActions, PageHero } from '@/components/ui';
import { api, type PtTermExtension } from '@/lib/api';

interface PtSubscriptionTerm {
  id: string;
  plan_name?: string;
  start_date?: string;
  end_date?: string;
  duration_months?: number;
  selling_price: number;
  amount_paid: number;
  balance_amount: number;
  trainer_name?: string;
  status: string;
  source?: string;
  created_at?: string;
}

interface PtClientDetail {
  id: string; client_id?: string; unique_id?: string; name: string;
  trainer_id?: string; trainer_name?: string;
  package_type?: string;
  final_amount: number; paid_amount: number; balance_amount: number;
  status: string; days_left: number | null; due_status?: string;
  pt_start_date?: string; pt_end_date?: string;
  has_pt_term?: boolean;
}

function fmtINR(n: number | string | null | undefined) {
  return '₹' + Number(n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

async function fetchExtensionHistory(clientId: string): Promise<{ data: PtTermExtension[]; failed: boolean }> {
  try {
    const res = await api.pt.termExtensions(clientId);
    return { data: Array.isArray(res?.data) ? res.data : [], failed: false };
  } catch {
    return { data: [], failed: true };
  }
}

function fmtDate(d?: string) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function StatusBadge({ status, days_left }: { status: string; days_left: number | null }) {
  const styles: Record<string, { label: string; bg: string; fg: string }> = {
    active: { label: 'Active', bg: 'rgb(var(--rgb-emerald-500) / 0.094)', fg: 'var(--emerald-500)' },
    expired: { label: 'Expired', bg: 'rgb(var(--rgb-red-500) / 0.09)', fg: 'var(--red-500)' },
    frozen: { label: 'Frozen', bg: 'rgb(var(--rgb-brand) / 0.09)', fg: 'var(--brand)' },
  };
  let s = styles[status] || { label: status, bg: 'rgb(var(--rgb-gray-500) / 0.09)', fg: 'var(--gray-500)' };
  if (status === 'active' && days_left !== null && days_left <= 7)
    s = { label: 'Expiring', bg: 'rgb(var(--rgb-red-600) / 0.094)', fg: 'var(--red-600)' };
  return (
    <span className="text-[12px] font-bold uppercase tracking-[0.06em] px-2.5 py-1 rounded-[8px]"
      style={{ background: s.bg, color: s.fg }}>
      {s.label}
    </span>
  );
}

function termStatus(startDate?: string, endDate?: string) {
  const now = new Date();
  if (!endDate) return { label: 'Active', bg: 'rgb(var(--rgb-emerald-500) / 0.12)', color: 'var(--emerald-600)' };
  const end = new Date(endDate);
  const start = startDate ? new Date(startDate) : null;
  if (end < now) return { label: 'Expired', bg: 'rgb(var(--rgb-gray-500) / 0.10)', color: 'var(--gray-500)' };
  if (start && start > now) return { label: 'Upcoming', bg: 'rgb(var(--rgb-brand) / 0.12)', color: 'var(--brand-lo)' };
  return { label: 'Active', bg: 'rgb(var(--rgb-emerald-500) / 0.12)', color: 'var(--emerald-600)' };
}

const GradientCard = ({ children, from, to }: { children: React.ReactNode; from: string; to: string }) => (
  <m.div
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    className="rounded-[16px] p-5 relative overflow-hidden"
    style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
  >
    <div className="absolute inset-0 opacity-10" style={{
      backgroundImage: 'radial-gradient(circle at 20% 50%, rgb(var(--rgb-white) / 0.8) 0%, transparent 60%)',
    }} />
    {children}
  </m.div>
);

function Skeleton() {
  return (
    <div className="animate-pulse space-y-5 p-6">
      {[1, 2, 3].map((i) => (
        <div key={i} className="rounded-[18px] p-5 h-28" style={{ background: 'var(--bg-card)' }} />
      ))}
    </div>
  );
}

export default function PtClientSubscriptionsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  const [client, setClient] = useState<PtClientDetail | null>(null);
  const [terms, setTerms] = useState<PtSubscriptionTerm[]>([]);
  const [extensions, setExtensions] = useState<PtTermExtension[]>([]);
  const [extensionsError, setExtensionsError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAll = async () => {
    try {
      setLoading(true);
      setError('');
      const [clientRes, subsRes, extRes] = await Promise.all([
        api.pt.client(id),
        api.pt.subscriptions(id),
        fetchExtensionHistory(id),
      ]);
      setClient((clientRes as any)?.data ?? null);
      setTerms(Array.isArray((subsRes as any)?.data) ? (subsRes as any).data : []);
      setExtensions(extRes.data);
      setExtensionsError(extRes.failed);
    } catch (err: any) {
      setError(err?.message || 'Failed to load subscription history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, [id]);

  const totalTerms = terms.length;
  // Lifetime money reads the LIVE client row, never the snapshots: a snapshot
  // is written once at sale time and no payment path updates it, so summing
  // amount_paid/balance_amount across terms undercounts every payment made
  // after enrollment (the profile documents the same rule). Fee is the one
  // figure snapshots keep correctly — a sale price never changes afterwards.
  const lifetimeFee = terms.reduce((s, t) => s + Number(t.selling_price ?? 0), 0);
  const lifetimePaid = Number(client?.paid_amount ?? terms.reduce((s, t) => s + Number(t.amount_paid ?? 0), 0));
  const lifetimeBalance = Math.max(lifetimeFee - lifetimePaid, 0);

  const paymentsByTermData = terms.map((t, idx) => ({
    name: t.plan_name || `Term ${idx + 1}`,
    value: Number(t.amount_paid ?? 0),
  }));

  return (
    <Guard>
      <div className="min-h-screen">
        {loading ? (
          <Skeleton />
        ) : error ? (
          <div className="flex flex-col items-center justify-center min-h-[60vh] p-8">
            <div className="flex h-14 w-14 items-center justify-center rounded-[16px] mb-4" style={{ background: 'rgb(var(--rgb-red-500) / 0.10)' }}>
              <RefreshCw size={22} style={{ color: 'var(--red-500)' }} />
            </div>
            <p className="text-[14px]" style={{ color: 'var(--text-muted)' }}>{error}</p>
            <Button variant="primary" iconLeft={<RefreshCw size={13} />} onClick={fetchAll} className="mt-4">Retry</Button>
          </div>
        ) : client ? (
          <div className="mx-auto max-w-screen-xl pt-1 pb-6">
            <PageHero
              className="mb-3"
              icon={<Layers size={20} />}
              title={client.name}
            >
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={client.status} days_left={client.days_left} />
                {client.trainer_name && <HeroChip icon={<User size={12} />}>{client.trainer_name}</HeroChip>}
                {client.package_type && <HeroChip icon={<Dumbbell size={12} />}>{client.package_type}</HeroChip>}
              </div>
            </PageHero>
            <PageActions className="mb-5">
              <Button variant="secondary" iconLeft={<ArrowLeft size={14} />}
                onClick={() => router.push(`/pt-os/clients/${id}`)}>
                Profile
              </Button>
              {/* Renew only continues a term; a client without one is enrolled. */}
              {hasPtTerm(client) ? (
                <Button iconLeft={<Repeat size={14} />}
                  onClick={() => router.push(`/pt-os/clients/${id}/renew`)}>
                  Renew PT
                </Button>
              ) : (
                <Button iconLeft={<UserPlus size={14} />}
                  onClick={() => router.push(`/pt-os/clients/${id}/enroll`)}>
                  Enroll in PT
                </Button>
              )}
            </PageActions>

            {/* ── Summary Cards ── */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              <GradientCard from="var(--brand)" to="var(--brand)">
                <div className="relative z-10">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-[9px]" style={{ background: 'rgb(var(--rgb-white) / 0.15)' }}>
                      <Layers size={15} style={{ color: 'rgb(var(--rgb-white) / 0.9)' }} />
                    </div>
                  </div>
                  <p className="text-[12px] font-[600] uppercase tracking-wider" style={{ color: 'rgb(var(--rgb-white) / 0.65)' }}>Total Terms</p>
                  <p className="text-[22px] font-[800] tracking-[-0.02em] mt-0.5" style={{ color: '#fff' }}>{totalTerms}</p>
                </div>
              </GradientCard>

              <GradientCard from="var(--brand)" to="var(--brand-lo)">
                <div className="relative z-10">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-[9px]" style={{ background: 'rgb(var(--rgb-white) / 0.15)' }}>
                      <PiggyBank size={15} style={{ color: 'rgb(var(--rgb-white) / 0.9)' }} />
                    </div>
                  </div>
                  <p className="text-[12px] font-[600] uppercase tracking-wider" style={{ color: 'rgb(var(--rgb-white) / 0.65)' }}>Lifetime Paid</p>
                  <p className="text-[22px] font-[800] tracking-[-0.02em] mt-0.5" style={{ color: '#fff' }}>{fmtINR(lifetimePaid)}</p>
                </div>
              </GradientCard>

              <GradientCard from="var(--brand)" to="var(--brand)">
                <div className="relative z-10">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-[9px]" style={{ background: 'rgb(var(--rgb-white) / 0.15)' }}>
                      <IndianRupee size={15} style={{ color: 'rgb(var(--rgb-white) / 0.9)' }} />
                    </div>
                  </div>
                  <p className="text-[12px] font-[600] uppercase tracking-wider" style={{ color: 'rgb(var(--rgb-white) / 0.65)' }}>Lifetime Fee</p>
                  <p className="text-[22px] font-[800] tracking-[-0.02em] mt-0.5" style={{ color: '#fff' }}>{fmtINR(lifetimeFee)}</p>
                </div>
              </GradientCard>

              <GradientCard
                from={lifetimeBalance > 0 ? 'var(--amber-500)' : 'var(--emerald-500)'}
                to={lifetimeBalance > 0 ? 'var(--amber-800)' : 'var(--emerald-800)'}
              >
                <div className="relative z-10">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-[9px]" style={{ background: 'rgb(var(--rgb-white) / 0.15)' }}>
                      {lifetimeBalance > 0
                        ? <AlertTriangle size={15} style={{ color: 'rgb(var(--rgb-white) / 0.9)' }} />
                        : <CheckCircle size={15} style={{ color: 'rgb(var(--rgb-white) / 0.9)' }} />}
                    </div>
                  </div>
                  <p className="text-[12px] font-[600] uppercase tracking-wider" style={{ color: 'rgb(var(--rgb-white) / 0.65)' }}>Outstanding Balance</p>
                  <p className="text-[22px] font-[800] tracking-[-0.02em] mt-0.5" style={{ color: '#fff' }}>{fmtINR(lifetimeBalance)}</p>
                </div>
              </GradientCard>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* ── Term-by-term list ── */}
              <m.div
                initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
                className="lg:col-span-2 rounded-[18px] p-6"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: '0 1px 4px rgb(var(--rgb-black) / 0.05)' }}
              >
                <div className="flex items-center gap-3 mb-5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-[11px]"
                    style={{ background: 'rgb(var(--rgb-brand) / 0.12)', border: '1px solid rgb(var(--rgb-brand) / 0.2)' }}>
                    <Repeat size={15} className="text-indigo-500" />
                  </div>
                  <div>
                    <h3 className="text-[14px] font-[740]" style={{ color: 'var(--text-primary)' }}>Term-by-Term History</h3>
                    <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>{totalTerms} term{totalTerms !== 1 ? 's' : ''} total, oldest first</p>
                  </div>
                </div>

                {totalTerms === 0 ? (
                  <div className="flex flex-col items-center justify-center py-14">
                    <div className="flex h-12 w-12 items-center justify-center rounded-[12px] mb-3" style={{ background: 'var(--bg-subtle)' }}>
                      <Repeat size={22} style={{ color: 'var(--text-disabled)' }} />
                    </div>
                    <p className="text-[13px] font-[500]" style={{ color: 'var(--text-muted)' }}>No subscription terms recorded yet</p>
                    <p className="text-[12px] mt-1" style={{ color: 'var(--text-disabled)' }}>Enroll or renew this client's PT to start their history</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {terms.map((t, idx) => {
                      const isLast = idx === terms.length - 1;
                      const st = termStatus(t.start_date, t.end_date);
                      return (
                        <m.div key={t.id ?? idx}
                          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.03 }}
                          className="overflow-hidden rounded-[16px] p-4"
                          style={isLast
                            ? { background: 'rgb(var(--rgb-brand) / 0.06)', border: '1.5px solid rgb(var(--rgb-brand) / 0.18)' }
                            : { background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                          <div className="flex items-start justify-between gap-3 mb-3">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-[800] text-indigo-600"
                                style={{ background: 'rgb(var(--rgb-brand) / 0.12)' }}>{idx + 1}</span>
                              <div className="min-w-0">
                                <div className="flex min-w-0 items-center gap-2">
                                  <p className="min-w-0 truncate text-[13px] font-[700]" style={{ color: 'var(--text-primary)' }}>{t.plan_name || '—'}</p>
                                  {isLast && (
                                    <span className="shrink-0 rounded-[5px] px-1.5 py-0.5 text-[12px] font-[800] uppercase tracking-wider text-indigo-600"
                                      style={{ background: 'rgb(var(--rgb-brand) / 0.12)' }}>Current</span>
                                  )}
                                </div>
                                <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                  {t.duration_months ? `${t.duration_months}m · ` : ''}
                                  {fmtDate(t.start_date)} → {fmtDate(t.end_date)}
                                  {t.trainer_name ? ` · ${t.trainer_name}` : ''}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 rounded-[7px] px-2 py-0.5 text-[12px] font-[700] uppercase tracking-wider"
                              style={{ background: st.bg, color: st.color }}>{st.label}</span>
                          </div>
                          <div className={`grid gap-2 ${isLast ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3'}`}>
                            {[
                              { label: 'Fee', value: fmtINR(t.selling_price), color: 'var(--text-primary)' },
                              { label: 'Paid', value: fmtINR(t.amount_paid), color: 'var(--emerald-600)' },
                              { label: 'Balance', value: fmtINR(t.balance_amount), color: Number(t.balance_amount) > 0 ? 'var(--red-500)' : 'var(--emerald-600)' },
                              ...(isLast ? [{ label: 'Days Left', value: client.days_left !== null ? `${client.days_left}d` : '—', color: 'var(--brand-lo)' }] : []),
                            ].map((f) => (
                              <div key={f.label} className="rounded-[10px] p-2.5" style={{ background: 'var(--bg-card)' }}>
                                <p className="text-[12px] font-[700] uppercase tracking-wider mb-0.5" style={{ color: 'var(--text-muted)' }}>{f.label}</p>
                                <p className="text-[12.5px] font-[760] tabular-nums" style={{ color: f.color }}>{f.value}</p>
                              </div>
                            ))}
                          </div>
                        </m.div>
                      );
                    })}
                  </div>
                )}
              </m.div>

              {/* ── Payments by Term donut ── */}
              <m.div
                initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
                className="rounded-[18px] p-6"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: '0 1px 4px rgb(var(--rgb-black) / 0.05)' }}
              >
                <div className="flex items-center gap-2 mb-1">
                  <div className="flex h-7 w-7 items-center justify-center rounded-[8px]" style={{ background: 'rgb(var(--rgb-brand) / 0.12)' }}>
                    <PiggyBank size={13} style={{ color: 'var(--brand-lo)' }} />
                  </div>
                  <span className="text-[12px] font-[700]" style={{ color: 'var(--text-primary)' }}>Payments by Term</span>
                </div>
                {paymentsByTermData.length < 2 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center">
                    <Calendar size={26} style={{ color: 'var(--text-disabled)', opacity: 0.5 }} className="mb-2" />
                    <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                      {totalTerms === 0 ? 'No terms to chart yet.' : 'Renew this client to see the split across terms.'}
                    </p>
                  </div>
                ) : (
                  <DonutChart data={paymentsByTermData} centerLabel="lifetime paid" valueFormatter={fmtINR} height={220} thin />
                )}
                <p className="mt-3 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  {totalTerms} term{totalTerms !== 1 ? 's' : ''} · {fmtINR(lifetimePaid)} total paid
                </p>
              </m.div>
            </div>

            {(extensions.length > 0 || extensionsError) && (
              <m.div
                initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
                className="mt-5 rounded-[18px] p-6"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: '0 1px 4px rgb(var(--rgb-black) / 0.05)' }}
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex h-9 w-9 items-center justify-center rounded-[11px]"
                    style={{ background: 'rgb(var(--rgb-brand) / 0.12)', border: '1px solid rgb(var(--rgb-brand) / 0.2)' }}>
                    <CalendarPlus size={15} style={{ color: 'var(--brand-lo)' }} />
                  </div>
                  <div>
                    <h3 className="text-[14px] font-[740]" style={{ color: 'var(--text-primary)' }}>Period Extensions</h3>
                    <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                      {extensionsError
                        ? 'Extension history could not be loaded'
                        : `${extensions.length} extension${extensions.length !== 1 ? 's' : ''} · days given back when the studio was closed`}
                    </p>
                  </div>
                </div>
                {extensionsError ? (
                  <div role="alert" className="rounded-[12px] p-4"
                    style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)' }}>
                    <p className="text-[12.5px]" style={{ color: 'var(--danger-text)' }}>
                      We could not load this client&apos;s extension history.
                    </p>
                    <Button variant="secondary" onClick={fetchAll} className="!mt-3">Try again</Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {extensions.map((e) => (
                      <div key={e.id} className="flex flex-wrap items-start justify-between gap-2 rounded-[12px] p-3"
                        style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                        <div className="min-w-0">
                          <p className="text-[13px] font-[700]" style={{ color: 'var(--text-primary)' }}>
                            +{e.days} day{e.days === 1 ? '' : 's'}
                            <span className="ml-2 rounded-[5px] px-1.5 py-0.5 text-[12px] font-[800] uppercase tracking-wider"
                              style={{ background: 'rgb(var(--rgb-brand) / 0.12)', color: 'var(--brand-lo)' }}>
                              {e.source === 'gym_closure' ? 'Gym closure' : 'Manual'}
                            </span>
                          </p>
                          <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                            {fmtDate(e.old_end_date)} → {fmtDate(e.new_end_date)}
                            {e.closure_start_date && e.closure_end_date
                              ? ` · closure ${fmtDate(e.closure_start_date)}–${fmtDate(e.closure_end_date)}` : ''}
                          </p>
                          {e.reason && (
                            <p className="mt-1 text-[12px]" style={{ color: 'var(--text-secondary)' }}>{e.reason}</p>
                          )}
                        </div>
                        <span className="shrink-0 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
                          {fmtDate(e.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </m.div>
            )}
          </div>
        ) : null}
      </div>
    </Guard>
  );
}
