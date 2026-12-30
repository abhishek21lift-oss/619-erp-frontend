'use client';
import { useState, useEffect, useCallback } from 'react';
import { m } from 'framer-motion';
import Guard from '@/components/Guard';
import { PageContainer, PageHero } from '@/components/ui';
import { ChartDataTable, PremiumDonutChart, semantic, series as chartSeries } from '@/components/visualizations';
import { Star, MessageSquare, ThumbsUp, ThumbsDown, Clock, CheckCircle2, User, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { FormField, SelectInput, TextInput } from '@/components/ui/form';

interface Feedback { id: string; member: string; trainer?: string; rating: number; category: string; message: string; status: 'open' | 'resolved' | 'in_progress'; date: string; sentiment: 'positive' | 'neutral' | 'negative'; }

/** Server counts over every row — the list endpoint caps at 50. */
interface FeedbackStats {
  avg_rating: number;
  total: number;
  positive: number;
  /** Server count for rating = 3; absent on an older API. */
  neutral?: number;
  negative: number;
  open: number;
  nps: number;
}

const CATS = ['All', 'Trainer', 'Facility', 'Equipment', 'Overall', 'Timing', 'Billing', 'Other'];

const KPIS = [
  { label: 'Avg Rating', key: 'rating', color: 'var(--amber-600)', bg: 'linear-gradient(135deg, rgb(var(--rgb-amber-500) / 0.1), rgb(var(--rgb-amber-600) / 0.05))' },
  { label: 'Total', key: 'total', color: 'var(--brand)', bg: 'linear-gradient(135deg, rgb(var(--rgb-brand) / 0.1), rgb(var(--rgb-brand) / 0.05))' },
  { label: 'Positive', key: 'positive', color: 'var(--emerald-500)', bg: 'linear-gradient(135deg, rgb(var(--rgb-emerald-500) / 0.1), rgb(var(--rgb-emerald-500) / 0.05))' },
  { label: 'Open', key: 'open', color: 'var(--amber-500)', bg: 'linear-gradient(135deg, rgb(var(--rgb-amber-500) / 0.1), rgb(var(--rgb-amber-600) / 0.05))' },
  { label: 'NPS Score', key: 'nps', color: 'var(--brand)', bg: 'linear-gradient(135deg, rgb(var(--rgb-brand) / 0.1), rgb(var(--rgb-indigo-600) / 0.05))' },
];

const containerVariants = { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { staggerChildren: 0.05 } } };
const itemVariants = { hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] } } };

export default function FeedbackPage() { return <Guard role="trainer"><FeedbackContent /></Guard>; }

function FeedbackContent() {
  const { toast } = useToast();
  const [items, setItems] = useState<Feedback[]>([]);
  const [stats, setStats] = useState<FeedbackStats | null>(null);
  const [statsFailed, setStatsFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cat, setCat] = useState('All');
  const [statusF, setStatusF] = useState<'all' | 'open' | 'in_progress' | 'resolved'>('all');
  const [showReply, setShowReply] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [resolving, setResolving] = useState<string | null>(null);

  /**
   * Refresh the totals behind the KPIs and the donut.
   *
   * A failure clears them and raises `statsFailed`, which the donut renders
   * as an error. It never throws: it runs beside the list load and after a
   * resolve, and neither should be reported as failed because a count could
   * not be refreshed.
   */
  const loadStats = useCallback(async () => {
    try {
      setStats(await api.feedback.stats());
      setStatsFailed(false);
    } catch {
      setStats(null);
      setStatsFailed(true);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      // The list may be capped; the totals behind the KPIs and the donut
      // never are. A stats failure leaves the list usable and the figures
      // blank rather than quietly deriving them from the 50 rows on screen.
      const [data] = await Promise.all([
        api.feedback.list() as Promise<Feedback[]>,
        loadStats(),
      ]);
      setItems(Array.isArray(data) ? data : []);
    }
    catch (err: any) { setError(err?.message || 'Failed to load feedback'); }
    finally { setLoading(false); }
  }, [loadStats]);

  async function handleResolve(id: string) {
    setResolving(id);
    try {
      await api.feedback.resolve(id);
      setItems(p => p.map(f => f.id === id ? { ...f, status: 'resolved' as const } : f));
      setShowReply(null); setReply('');
      // Resolving changes the open count and the sentiment denominator.
      await loadStats();
      toast.success('Feedback resolved');
    } catch (err: any) { toast.error(err?.message || 'Failed to resolve feedback'); }
    finally { setResolving(null); }
  }

  async function handleReply(id: string) {
    if (!reply.trim()) return;
    try {
      await api.feedback.reply(id, { reply: reply });
      toast.success('Reply sent');
      await handleResolve(id);
    } catch (err: any) { toast.error(err?.message || 'Failed to send reply'); }
  }

  useEffect(() => { void load(); }, [load]);

  const filtered = items.filter(f => (cat === 'All' || f.category === cat) && (statusF === 'all' || f.status === statusF));
  const total = stats ? Number(stats.total) : null;
  const positive = stats ? Number(stats.positive) : null;
  const negative = stats ? Number(stats.negative) : null;
  // A row can be filed without a rating, so `total` is not the sum of the
  // three sentiment buckets. Prefer the server's own neutral count; only an
  // older API without it falls back to the subtraction.
  const neutral = stats
    ? (stats.neutral != null
        ? Number(stats.neutral)
        : Math.max(0, (total ?? 0) - (positive ?? 0) - (negative ?? 0)))
    : 0;
  const avgRating = stats?.avg_rating != null ? Number(stats.avg_rating).toFixed(1) : '—';
  const open = stats ? Number(stats.open) : null;
  const nps = stats ? Math.round(Number(stats.nps)) : null;

  // The server buckets ratings the same way the list does: 4–5 positive,
  // 3 neutral, 1–2 negative. A row filed without a rating belongs to none of
  // the three, which is why neutral is not the remainder of `total`.
  const sentiment = stats
    ? [
        { name: 'Positive', value: positive ?? 0, color: semantic.success },
        { name: 'Neutral', value: neutral, color: chartSeries[6] },
        { name: 'Negative', value: negative ?? 0, color: semantic.danger },
      ]
    : [];

  function stars(n: number) { return Array.from({ length: 5 }, (_, i) => i < n ? '★' : '☆').join(''); }
  function statusColor(s: string) { return s === 'resolved' ? 'var(--emerald-500)' : s === 'in_progress' ? 'var(--amber-600)' : 'var(--amber-500)'; }
  function statusBg(s: string) { return s === 'resolved' ? 'rgb(var(--rgb-emerald-500) / 0.1)' : s === 'in_progress' ? 'rgb(var(--rgb-amber-600) / 0.1)' : 'rgb(var(--rgb-amber-500) / 0.08)'; }
  function sentimentIcon(s: string) {
    return s === 'positive' ? <ThumbsUp size={13} color="var(--emerald-500)" /> : s === 'negative' ? <ThumbsDown size={13} color="var(--amber-500)" /> : <span style={{ fontSize: 14, lineHeight: 1 }}>😐</span>;
  }

  return (
    <PageContainer>
      <PageHero
        icon={<Star size={20} />}
        title="Member Feedback"

      />

      {error && <div role="alert" style={{ borderRadius: 14, padding: '14px 20px', background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)', fontWeight: 600, fontSize: 13 }}>{error}</div>}

      {/* ── KPI CARDS ── */}
      <m.div variants={containerVariants} initial="hidden" animate="visible"
        className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {KPIS.map((k, i) => {
          const vals = [avgRating, total ?? '—', positive ?? '—', open ?? '—', nps ?? '—'];
          const suffixes = [' ⭐', '', '', '', '%'];
          return (
            <m.div key={k.label} variants={itemVariants}
              style={{ position: 'relative', overflow: 'hidden', borderRadius: 20, padding: '22px 24px', background: k.bg, border: `1px solid color-mix(in srgb, ${k.color} 13.33%, transparent)`, boxShadow: 'var(--shadow-xs)' }}>
              <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', display: 'block', marginBottom: 8 }}>{k.label}</span>
              <div style={{ fontSize: 30, fontWeight: 800, color: k.color, lineHeight: 1.2, letterSpacing: '-0.02em' }}>{loading ? '—' : vals[i]}{suffixes[i]}</div>
            </m.div>
          );
        })}
      </m.div>

      <PremiumDonutChart
        data={sentiment}
        centerValue={nps ?? undefined}
        centerLabel="NPS"
        title="Sentiment mix"
        subtitle={total != null ? `Sentiment across all ${total} feedback ${total === 1 ? 'entry' : 'entries'}` : 'Positive, neutral and negative ratings'}
        height={260}
        className="mt-4"
        loading={loading && !stats}
        error={!loading && statsFailed ? 'Feedback totals could not be loaded.' : null}
        onRetry={() => { void load(); }}
        emptyTitle="No feedback yet"
        emptyDescription="Sentiment appears once a member rates a session."
        ariaLabel={stats
          ? `Feedback sentiment across ${total ?? 0} entries: ${positive ?? 0} positive, ${neutral} neutral, ${negative ?? 0} negative.`
          : 'Feedback sentiment'}
      />

      <ChartDataTable
        title="Sentiment breakdown"
        caption={`Feedback sentiment across ${total ?? 0} entries`}
        columns={[{ header: 'Sentiment' }, { header: 'Entries' }]}
        rows={stats
          ? [
              { key: 'positive', cells: ['Positive', positive ?? 0] },
              { key: 'neutral', cells: ['Neutral', neutral] },
              { key: 'negative', cells: ['Negative', negative ?? 0] },
            ]
          : []}
        emptyMessage={statsFailed ? 'Feedback totals could not be loaded.' : 'No feedback yet.'}
        className="mt-4"
      />

      {/* ── FILTERS ── */}
      <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
        style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {CATS.map(c => (
            <button key={c} onClick={() => setCat(c)}
              style={{ padding: '7px 16px', borderRadius: 8, border: `1px solid ${cat === c ? 'var(--brand)' : 'var(--border)'}`, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                background: cat === c ? 'linear-gradient(135deg, var(--brand), var(--brand-lo))' : 'var(--bg-card)', color: cat === c ? '#fff' : 'var(--text-secondary)' }}>{c}</button>
          ))}
        </div>
        <FormField label="Filter by status" labelHidden className="w-full max-w-[160px]">
          <SelectInput value={statusF} onChange={e => setStatusF(e.target.value as any)}
            style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '7px 32px 7px 12px', fontSize: 12, fontWeight: 500, color: 'var(--text-primary)', background: 'var(--bg-card)', fontFamily: 'inherit' }}>
            <option value="all">All Status</option><option value="open">Open</option><option value="in_progress">In Progress</option><option value="resolved">Resolved</option>
          </SelectInput>
        </FormField>
      </m.div>

      {/* ── FEEDBACK LIST ── */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 20px' }}><Loader2 size={32} style={{ color: 'var(--border-3)', animation: 'spin 1s linear infinite' }} /></div>
      ) : (
        <m.div variants={containerVariants} initial="hidden" animate="visible" style={{ display: 'grid', gap: 12 }}>
          {filtered.map(f => (
            <m.div key={f.id} variants={itemVariants}
              style={{ borderRadius: 20, background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-xs)', overflow: 'hidden' }}>
              <div style={{ padding: '18px 22px' }}>
                <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                  <div style={{ width: 46, height: 46, borderRadius: '50%', background: 'linear-gradient(135deg, rgb(var(--rgb-brand) / 0.12), rgb(var(--rgb-brand) / 0.06))', color: 'var(--brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: '1px solid rgb(var(--rgb-brand) / 0.15)' }}>
                    <User size={22} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>{f.member}</span>
                      {f.trainer && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>→ {f.trainer}</span>}
                      <span style={{ color: 'var(--amber-600)', fontSize: 16, letterSpacing: '-1px' }}>{stars(f.rating)}</span>
                      <span style={{ fontSize: 12, fontWeight: 700, padding: '2px 10px', borderRadius: 20, background: statusBg(f.status), color: statusColor(f.status), textTransform: 'capitalize' }}>{f.status.replace('_', ' ')}</span>
                      {sentimentIcon(f.sentiment)}
                    </div>
                    <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, fontStyle: 'italic' }}>"{f.message}"</p>
                    <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 12, color: 'var(--text-disabled)', display: 'flex', alignItems: 'center', gap: 3 }}><Clock size={11} />{f.date}</span>
                      {f.status !== 'resolved' && (
                        <>
                          <button onClick={() => setShowReply(showReply === f.id ? null : f.id)}
                            style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600, padding: '5px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-subtle)', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                            <MessageSquare size={12} /> Reply
                          </button>
                          <button onClick={() => handleResolve(f.id)} disabled={resolving === f.id}
                            style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600, padding: '5px 14px', borderRadius: 8, border: '1px solid rgb(var(--rgb-emerald-500) / 0.25)', background: 'rgb(var(--rgb-emerald-500) / 0.08)', color: 'var(--emerald-500)', cursor: 'pointer' }}>
                            {resolving === f.id ? <Loader2 size={12} /> : <CheckCircle2 size={12} />} Mark Resolved
                          </button>
                        </>
                      )}
                    </div>
                    {showReply === f.id && (
                      <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
                        <FormField label="Reply to the member" labelHidden className="flex-1">
                          <TextInput value={reply} onChange={e => setReply(e.target.value)}
                            style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '9px 14px', fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', background: 'var(--bg-subtle)', fontFamily: 'inherit' }} />
                        </FormField>
                        <button onClick={() => handleReply(f.id)}
                          style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, padding: '8px 18px', borderRadius: 10, background: 'linear-gradient(135deg, var(--brand), var(--brand-lo))', color: '#fff', border: 'none', cursor: 'pointer', boxShadow: '0 4px 14px rgb(var(--rgb-brand) / 0.3)' }}>
                          Send &amp; Resolve
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </m.div>
          ))}
          {filtered.length === 0 && (
            <div style={{ padding: '64px 20px', textAlign: 'center', background: 'var(--bg-card)', borderRadius: 20, border: '1px solid var(--border)' }}>
              <Star size={40} style={{ color: 'var(--border-3)', marginBottom: 14 }} />
              <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-secondary)', margin: 0 }}>No feedback found</p>
              <p style={{ fontSize: 12, color: 'var(--text-disabled)', marginTop: 4 }}>Try adjusting your filters.</p>
            </div>
          )}
        </m.div>
      )}
    </PageContainer>
  );
}
