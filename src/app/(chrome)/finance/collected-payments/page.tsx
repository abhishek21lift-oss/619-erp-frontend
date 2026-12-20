'use client';

import { useEffect, useMemo, useState, useCallback } from 'react';
import { useSeededSearch } from '@/lib/use-seeded-search';
import { useRouter } from 'next/navigation';
import { m } from 'framer-motion';
import Guard from '@/components/Guard';
import { api } from '@/lib/api';
import type { Payment } from '@/lib/api';
import type { PaymentStats } from '@/lib/api/endpoints/money';
import { Button, KpiCard, PageContainer, PageHero, PullToRefresh, SearchField } from '@/components/ui';
import { ChartDataTable, PremiumDonutChart } from '@/components/visualizations';
import {
  Banknote, ArrowUpDown, User, Wallet,
  Smartphone, CreditCard, Receipt, CalendarDays, Inbox,
  Layers, IndianRupee, List, TrendingUp,
} from 'lucide-react';
import { errorMessage } from '@/lib/forms/errors';
import { mint } from '@/lib/palette';
import { todayISO } from '@/lib/forms/domain';

/**
 * The window the page reads. "Today" is what Today's Sales used to be — a
 * separate page over the same two endpoints — so it lives here as a period,
 * and /sales/today opens this page with ?period=today.
 */
type Period = 'today' | 'month' | 'all';
const PERIODS: { id: Period; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'month', label: 'This month' },
  { id: 'all', label: 'All' },
];
/** The studio's own calendar day, not UTC's: before 5:30am IST the UTC date
 *  is still yesterday, and "today" would read yesterday's takings. */
function rangeOf(period: Period): { from: string; to: string } | undefined {
  if (period === 'all') return undefined;
  const to = todayISO();
  return { from: period === 'today' ? to : `${to.slice(0, 7)}-01`, to };
}

const fmtINR = (n: number) => '₹' + n.toLocaleString('en-IN');

const METHOD_ICONS: Record<string, React.ReactNode> = {
  UPI: <Smartphone size={14} />,
  Cash: <Wallet size={14} />,
  Card: <CreditCard size={14} />,
  Bank: <Receipt size={14} />,
};

// Distinct hues: a donut cannot separate two methods that share one.
const METHOD_COLORS: Record<string, string> = {
  UPI: 'var(--brand)',
  Cash: 'var(--emerald-500)',
  Card: mint[500],
  Bank: 'var(--amber-500)',
};

// Chips use the studio tokens; the chart keeps METHOD_COLORS for its palette.
const METHOD_TONES: Record<string, { ink: string; bg: string }> = {
  UPI: { ink: 'var(--text-brand)', bg: 'var(--brand-soft)' },
  Cash: { ink: 'var(--success-text)', bg: 'var(--success-bg)' },
  Card: { ink: 'var(--success-accent-text)', bg: 'var(--success-accent-soft)' },
  Bank: { ink: 'var(--warning-text)', bg: 'var(--warning-bg)' },
  other: { ink: 'var(--text-muted)', bg: 'var(--bg-subtle)' },
};

const PAGE_SIZE = 25;

export default function CollectedPaymentsPage() {
  return <Guard role="trainer"><Inner /></Guard>;
}

function Inner() {
  const router = useRouter();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [stats, setStats] = useState<PaymentStats | null>(null);
  const [period, setPeriod] = useState<Period>('all');
  // ?period= picks the window on arrival (Today's Sales links here with
  // ?period=today). Read once; after that the switch owns it.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get('period');
    if (p === 'today' || p === 'month' || p === 'all') setPeriod(p);
  }, []);
  const [loading, setLoading] = useState(true);
  // A failed fetch and a studio that has taken nothing are different facts.
  // Without this they shared a state: the catch below set payments to [] and
  // the KPI row rendered a confident zero over an unread ledger.
  const [loadError, setLoadError] = useState<string | null>(null);
  // Two values, not one: `query` is what is in the box right now (so the input
  // stays responsive and can be seeded from ?q= by the global search), `search`
  // is the debounced value the fetch actually uses. The previous version kept
  // the live value in a ref and left the input uncontrolled, which meant a
  // seeded query would filter the list while the box still looked empty.
  const [query, setQuery] = useSeededSearch();
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [sortField, setSortField] = useState<'date' | 'amount'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);

  // Debounce query → search. The cleanup cancels the pending timer on every
  // keystroke and on unmount, so the previous manual ref bookkeeping is gone.
  useEffect(() => {
    const t = setTimeout(() => { setSearch(query); setPage(0); }, 250);
    return () => clearTimeout(t);
  }, [query]);

  // ── Rows for the table, aggregates from the server ──────────────────────
  //
  // GET /api/payments is capped (LIMIT 200 by default), so `payments` below is
  // the most recent page of the ledger, not the ledger. This page used to sum
  // it in the browser and label the result "Total Collected" — which meant any
  // studio past 200 payments saw the last 200 payments' worth of money
  // presented as everything it had ever taken.
  //
  // /api/payments/stats does the SUM in SQL over the whole matching ledger,
  // with the same tenant, branch and soft-delete rules, and returns the method
  // split too. The table still renders rows; only the KPIs changed source.
  const fetchPayments = useCallback(async () => {
    setLoading(true);
    try {
      const range = rangeOf(period);
      const [data, s] = await Promise.all([
        api.payments.list(range),
        api.payments.stats(range).catch(() => null),
      ]);
      setPayments(Array.isArray(data) ? data : []);
      setStats(s);
      setLoadError(null);
    } catch (err) {
      setPayments([]);
      setStats(null);
      setLoadError(errorMessage(err, 'Could not load collected payments'));
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => { fetchPayments(); }, [fetchPayments]);

  const filtered = useMemo(() => {
    let list = [...payments];
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) =>
          (p.client_name?.toLowerCase() || '').includes(q) ||
          (p.receipt_no?.toLowerCase() || '').includes(q) ||
          (p.notes?.toLowerCase() || '').includes(q),
      );
    }
    if (methodFilter !== 'all') {
      list = list.filter((p) => p.method === methodFilter);
    }
    list.sort((a, b) => {
      let cmp: number;
      if (sortField === 'date') {
        cmp = (a.date || '').localeCompare(b.date || '');
      } else {
        cmp = a.amount - b.amount;
      }
      return sortDir === 'desc' ? -cmp : cmp;
    });
    return list;
  }, [payments, search, methodFilter, sortField, sortDir]);

  // Search and method filters act on the rows in hand, so while either is
  // active the figures describe the visible selection and are labelled that
  // way. With no filter applied the KPIs are the server's, over everything.
  const isFiltered = Boolean(search) || methodFilter !== 'all';
  const shownTotal = useMemo(() => filtered.reduce((s, p) => s + p.amount, 0), [filtered]);
  const authoritative = stats != null && !isFiltered;
  const totalCollected = authoritative ? stats!.total : shownTotal;
  const paymentCount = authoritative ? stats!.count : filtered.length;
  // The filter dropdown's options — method NAMES, from the rows in hand.
  const methods = useMemo(() => [...new Set(payments.map((p) => p.method))], [payments]);
  // The KPI is a different question: how many methods the studio actually uses.
  // Taken from the server's per-method sums, because distinct methods within a
  // 200-row page under-reports a studio that has stopped taking cash recently.
  const methodCount = useMemo(() => {
    if (stats) return [stats.cash, stats.upi, stats.card, stats.bank].filter((v) => Number(v) > 0).length;
    return methods.length;
  }, [stats, methods]);
  // Deliberately NOT taken from stats: the endpoint returns sums, not a MAX,
  // and inventing one client-side from a capped page would be the same bug in
  // a new place. Labelled as the largest in view.
  const largestPayment = useMemo(() => filtered.reduce((m, p) => Math.max(m, p.amount), 0), [filtered]);

  const pageCount = Math.ceil(filtered.length / PAGE_SIZE);
  const paged = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const toggleSort = (field: 'date' | 'amount') => {
    if (sortField === field) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  return (
    <PullToRefresh onRefresh={fetchPayments}>
    <PageContainer>
      {loadError && (
        <div
          role="alert"
          className="mb-4 rounded-2xl border px-4 py-3 text-[13px] font-semibold"
          style={{
            background: 'var(--danger-bg)',
            borderColor: 'var(--danger-border)',
            color: 'var(--danger-text)',
          }}
        >
          Collected payments could not be loaded, so the figures below are not a reading.
          <span className="ml-2 font-normal opacity-80">{loadError}</span>
          <button type="button" onClick={fetchPayments} className="ml-3 underline underline-offset-2 font-semibold">
            Try again
          </button>
        </div>
      )}
      {/* ── Hero ──
          This was a cyan-to-violet gradient card with its own corner glows,
          on its own max-w-[1280px] container with mt-1 pt-2 — and then the
          content below it opened a SECOND max-w-1280 container with a
          further 20px of padding, inside .shell-main's gutter. Two nested
          containers, neither of them the dashboard's. */}
      <PageHero
        icon={<Banknote size={20} />}
        title="Collected Payments"

      >
        <div className="grid grid-cols-3 gap-1 rounded-full p-1" role="tablist" aria-label="Period"
          style={{ background: 'rgb(var(--rgb-white) / 0.10)' }}>
          {PERIODS.map((p) => (
            <button key={p.id} type="button" role="tab" aria-selected={period === p.id}
              onClick={() => { setPeriod(p.id); setPage(0); }}
              className="h-[36px] cursor-pointer truncate rounded-full px-3 text-[12.5px] font-[700] transition-colors"
              style={{ background: period === p.id ? '#fff' : 'transparent', color: period === p.id ? 'var(--indigo-900)' : 'rgb(var(--rgb-white) / 0.82)' }}>
              {p.label}
            </button>
          ))}
        </div>
      </PageHero>

      {/* KPI Row — 2-up on mobile instead of stacking full-width. Out of
          the tinted panel and onto the page, as cards. */}
      {!loading && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <KpiCard icon={<Layers size={16} />} label={isFiltered ? 'Payments (filtered)' : 'Total Payments'} value={paymentCount.toString()} accent="sky" />
              <KpiCard icon={<IndianRupee size={16} />} label={isFiltered ? 'Collected (filtered)' : 'Total Collected'} value={fmtINR(totalCollected)} accent="emerald" />
              <KpiCard icon={<List size={16} />} label="Unique Methods" value={methodCount.toString()} accent="violet" />
          <KpiCard icon={<TrendingUp size={16} />} label="Largest In View" value={fmtINR(largestPayment)} accent="amber" />
        </div>
      )}

      {/* By method, from the server's sums over the whole period — the
          breakdown Today's Sales showed, now for any period. */}
      {!loading && stats && (() => {
        const split = ([['Cash', stats.cash], ['UPI', stats.upi], ['Card', stats.card], ['Bank', stats.bank]] as const)
          .filter(([, v]) => Number(v) > 0);
        // One method is just the total again; a split needs two.
        if (split.length < 2) return null;
        const label = split.map(([name, v]) => `${name} ${fmtINR(Number(v))}`).join(', ');
        return (
          <>
            <div className="mt-3 grid items-center gap-4 lg:grid-cols-2">
              <PremiumDonutChart
                data={split.map(([name, v]) => ({ name, value: Number(v), color: METHOD_COLORS[name] }))}
                title="Collected by method"
                subtitle="Server totals for the selected period"
                centerValue={fmtINR(Number(stats.total))}
                centerLabel="collected"
                formatValue={fmtINR}
                height={240}
                // The chips beside it are the legend, with exact amounts.
                showLegend={false}
                ariaLabel={`Collected by method: ${label}`}
              />
              <div className="flex flex-wrap gap-2" aria-label="Collected by method">
                {split.map(([name, v]) => (
                  <span key={name} className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[12px] font-[700]"
                    style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
                    <span style={{ color: METHOD_COLORS[name] }}>{METHOD_ICONS[name]}</span>
                    {name}
                    <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>{fmtINR(Number(v))}</span>
                  </span>
                ))}
              </div>
            </div>
            <ChartDataTable
              title="Collected by method"
              caption={`Collected amount by payment method for the selected period; total ${fmtINR(Number(stats.total))}`}
              columns={[{ header: 'Method' }, { header: 'Collected' }]}
              rows={split.map(([name, v]) => ({ key: name, cells: [name, fmtINR(Number(v))] }))}
              footer={['Total', fmtINR(Number(stats.total))]}
              className="mt-3"
            />
          </>
        );
      })()}

      {/* Main Content */}
      <div>
        {/* Search & Filters */}
        <div className="mb-5 flex flex-col gap-3">
          <SearchField
            label="Search by client, receipt, notes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="flex items-center gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
            {['all', ...methods].map(m => {
              const isActive = methodFilter === m;
              const tone = METHOD_TONES[m] || METHOD_TONES.other;
              return (
                <button key={m} onClick={() => { setMethodFilter(m); setPage(0); }}
                  className="shrink-0 rounded-full px-4 py-2 text-[12px] font-semibold whitespace-nowrap transition-all duration-150"
                  style={{
                    background: isActive ? tone.ink : 'var(--bg-subtle)',
                    color: isActive ? '#fff' : 'var(--text-muted)',
                    minHeight: 36,
                  }}>
                  {m === 'all' ? 'All Methods' : m}
                </button>
              );
            })}
            <span className="ml-auto shrink-0 text-[12px]" style={{ color: 'var(--text-muted)' }}>
              {filtered.length > 0 && `${filtered.length} record${filtered.length !== 1 ? 's' : ''}`}
            </span>
          </div>
        </div>

        {/* Mobile Cards (shown on small screens) */}
        <div className="md:hidden">
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-[88px] rounded-[16px] animate-pulse" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }} />
              ))}
            </div>
          ) : paged.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full" style={{ background: 'var(--bg-subtle)' }}>
                <Inbox size={24} style={{ color: 'var(--text-muted)' }} />
              </div>
              <p className="mb-1 text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>No payments found</p>
              <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>{search ? 'Try a different search term.' : 'Record your first payment to get started.'}</p>
              {!search && (
                <button onClick={() => router.push('/finance/record-payment')}
                  className="mt-4 flex items-center gap-2 rounded-[12px] px-4 py-2.5 text-[13px] font-semibold text-white"
                  style={{ background: 'var(--gradient-brand)' }}>
                  <Banknote size={14} /> Record Payment
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {paged.map((p) => (
                <m.div key={p.id}
                  initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                  className="rounded-[16px] p-4 shadow-xs active:scale-[0.985] transition-all"
                  style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-xs)' }}>
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-9 w-9 shrink-0 rounded-full flex items-center justify-center"
                        style={{ background: 'var(--gradient-brand)' }}>
                        <User size={14} color="white" />
                      </div>
                      <span className="truncate text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>{p.client_name || '—'}</span>
                    </div>
                    <span className="ml-2 shrink-0 text-[18px] font-[800] tabular-nums" style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>{fmtINR(p.amount)}</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-[12px] font-[600]"
                      style={{ background: (METHOD_TONES[p.method] || METHOD_TONES.other).bg, color: (METHOD_TONES[p.method] || METHOD_TONES.other).ink }}>
                      {METHOD_ICONS[p.method] || null}
                      {p.method || 'Other'}
                    </span>
                    {p.receipt_no && <span className="font-mono text-[12px]" style={{ color: 'var(--text-disabled)' }}>{p.receipt_no}</span>}
                    <div className="ml-auto flex items-center gap-1 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
                      <CalendarDays size={11} style={{ color: 'var(--text-muted)' }} />
                      {p.date || '—'}
                    </div>
                  </div>
                  {p.notes && <p className="mt-1.5 truncate text-[12px]" style={{ color: 'var(--text-disabled)' }}>{p.notes}</p>}
                </m.div>
              ))}
            </div>
          )}
          {/* Mobile Pagination */}
          {pageCount > 1 && !loading && (
            <div className="mt-4 flex items-center justify-center gap-2">
              <button disabled={page === 0} onClick={() => setPage(p => Math.max(0, p - 1))}
                className="rounded-[10px] px-4 py-2 text-[13px] font-[600] transition-all disabled:opacity-40"
                style={{ border: '1px solid var(--border)', background: 'var(--bg-card)', color: 'var(--text-primary)' }}>
                Previous
              </button>
              <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>{page + 1} / {pageCount}</span>
              <button disabled={page >= pageCount - 1} onClick={() => setPage(p => Math.min(pageCount - 1, p + 1))}
                className="rounded-[10px] px-4 py-2 text-[13px] font-[600] transition-all disabled:opacity-40"
                style={{ border: '1px solid var(--border)', background: 'var(--bg-card)', color: 'var(--text-primary)' }}>
                Next
              </button>
            </div>
          )}
        </div>

        {/* Desktop Table (hidden on mobile) */}
        <div className="hidden md:block" style={{ background: 'var(--bg-card)', borderRadius: 20, border: '1px solid var(--border)', overflow: 'hidden', boxShadow: 'var(--shadow-xs)' }}>
          <div style={{ overflowX: 'auto' }} role="region" aria-label="Collected payments" tabIndex={0}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)' }}>
                  {['Client', 'Amount', 'Method', 'Receipt', 'Date', 'Notes'].map((h) => (
                    <th key={h} style={{
                      padding: '14px 20px',
                      textAlign: 'left',
                      fontSize: 12,
                      fontWeight: 700,
                      color: 'var(--text-muted)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.8px',
                      whiteSpace: 'nowrap',
                      cursor: h === 'Amount' || h === 'Date' ? 'pointer' : 'default',
                      userSelect: 'none',
                    }}
                      onClick={h === 'Amount' ? () => toggleSort('amount') : h === 'Date' ? () => toggleSort('date') : undefined}>
                      {h}
                      {(h === 'Amount' || h === 'Date') && (
                        <ArrowUpDown size={12} style={{ marginLeft: 4, display: 'inline', opacity: sortField === (h === 'Amount' ? 'amount' : 'date') ? 1 : 0.4, color: 'var(--text-disabled)' }} />
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={6} style={{ padding: '14px 20px' }}>
                        <m.div
                          animate={{ backgroundPosition: ['200% 0', '-200% 0'] }}
                          transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
                          style={{
                            height: 13,
                            width: ['40%', '15%', '12%', '18%', '15%'][i % 5],
                            borderRadius: 6,
                            background: 'linear-gradient(90deg,var(--bg-subtle) 25%,var(--bg-hover) 50%,var(--bg-subtle) 75%)',
                            backgroundSize: '200% 100%',
                          }} />
                      </td>
                    </tr>
                  ))
                ) : paged.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: 64, textAlign: 'center' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                        <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--bg-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <Inbox size={24} style={{ color: 'var(--text-muted)' }} />
                        </div>
                        <div>
                          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>Fresh Start</div>
                          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{search ? 'Try a different search term.' : 'No payments yet. Record your first PT payment to get started.'}</div>
                        </div>
                        {!search && (
                          <Button variant="primary" size="sm" iconLeft={<Banknote size={13} />} onClick={() => router.push('/finance/record-payment')}>
                            + Record Payment
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  paged.map((p) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid var(--border)', transition: 'background 150ms' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-hover)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = '')}>
                      <td style={{ padding: '14px 20px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--gradient-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <User size={14} color="white" />
                          </div>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: 14 }}>{p.client_name || '—'}</span>
                        </div>
                      </td>
                      <td style={{ padding: '14px 20px', fontWeight: 800, fontSize: 15, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>
                        {fmtINR(p.amount)}
                      </td>
                      <td style={{ padding: '14px 20px' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 8, fontSize: 12, fontWeight: 600, background: (METHOD_TONES[p.method] || METHOD_TONES.other).bg, color: (METHOD_TONES[p.method] || METHOD_TONES.other).ink }}>
                          {METHOD_ICONS[p.method] || null}
                          {p.method || 'Other'}
                        </span>
                      </td>
                      <td style={{ padding: '14px 20px', fontSize: 13, color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                        {p.receipt_no || '—'}
                      </td>
                      <td style={{ padding: '14px 20px', fontSize: 13, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <CalendarDays size={13} style={{ color: 'var(--text-muted)' }} />
                          {p.date || '—'}
                        </span>
                      </td>
                      <td style={{ padding: '14px 20px', fontSize: 13, color: 'var(--text-disabled)', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.notes || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {/* Pagination */}
          {pageCount > 1 && (
            <div style={{ padding: '14px 20px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'center', gap: 6, background: 'var(--bg-subtle)' }}>
              <button disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}
                style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid var(--border)', background: page === 0 ? 'var(--bg-subtle)' : 'var(--bg-card)', color: page === 0 ? 'var(--text-disabled)' : 'var(--text-primary)', cursor: page === 0 ? 'not-allowed' : 'pointer', fontSize: 13, fontWeight: 600 }}>
                Previous
              </button>
              {Array.from({ length: Math.min(pageCount, 7) }).map((_, i) => {
                const start = Math.max(0, Math.min(page - 3, pageCount - 7));
                const pIdx = start + i;
                if (pIdx >= pageCount) return null;
                return (
                  <button key={pIdx} onClick={() => setPage(pIdx)}
                    style={{ width: 34, height: 34, borderRadius: 8, border: pIdx === page ? 'none' : '1px solid var(--border)', background: pIdx === page ? 'var(--gradient-brand)' : 'var(--bg-card)', color: pIdx === page ? 'white' : 'var(--text-primary)', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
                    {pIdx + 1}
                  </button>
                );
              })}
              <button disabled={page >= pageCount - 1} onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid var(--border)', background: page >= pageCount - 1 ? 'var(--bg-subtle)' : 'var(--bg-card)', color: page >= pageCount - 1 ? 'var(--text-disabled)' : 'var(--text-primary)', cursor: page >= pageCount - 1 ? 'not-allowed' : 'pointer', fontSize: 13, fontWeight: 600 }}>
                Next
              </button>
            </div>
          )}
        </div>
      </div>
    </PageContainer>
    </PullToRefresh>
  );
}
