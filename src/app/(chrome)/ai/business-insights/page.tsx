'use client';

import { useEffect, useRef, useState } from 'react';
import {
  BarChart3, Loader2, Sparkles, TrendingUp, TrendingDown, Minus,
  AlertCircle, AlertTriangle, RefreshCw, Info,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { AiBusinessInsights, AiBusinessRawData } from '@/lib/api';
import Guard from '@/components/Guard';
import { PageContainer, PageHero } from '@/components/ui';
import { PremiumBarChart } from '@/components/visualizations';
import { errorMessage } from '@/lib/forms/errors';

const PERIODS = [
  { label: 'Last 7 days', value: '7d' },
  { label: 'Last 30 days', value: '30d' },
  { label: 'Last 90 days', value: '90d' },
  { label: 'Last 6 months', value: '180d' },
  { label: 'Last year', value: '365d' },
];

function TrendIcon({ direction }: { direction: string }) {
  if (direction === 'up' || direction === 'increasing') return <TrendingUp className="h-4 w-4 text-emerald-500" />;
  if (direction === 'down' || direction === 'decreasing') return <TrendingDown className="h-4 w-4 text-red-500" />;
  return <Minus className="h-4 w-4 text-[var(--text-disabled)]" />;
}

/** Null is "no basis", never zero — a missing KPI renders as an em dash. */
function fmt(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(1)}K`;
  return `₹${n}`;
}

function pct(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return `${n}%`;
}

export default function BusinessInsightsPage() {
  const [period, setPeriod] = useState('30d');
  const [loading, setLoading] = useState(false);
  const [insights, setInsights] = useState<AiBusinessInsights | null>(null);
  const [raw, setRaw] = useState<AiBusinessRawData | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [isEmpty, setIsEmpty] = useState(false);
  const [error, setError] = useState('');
  // One in-flight request at a time. `disabled={loading}` is a render behind
  // a fast double click, and a slow older response must never overwrite the
  // newer period the trainer just picked.
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => () => inFlight.current?.abort(), []);

  const handleGenerate = async () => {
    if (inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller;
    setError('');
    setLoading(true);
    // A re-run keeps the previous results on screen while loading — wiping
    // good numbers for a spinner is how a slow model call reads as data loss.
    try {
      const days = parseInt(period, 10);
      const to = new Date();
      const from = new Date(to.getTime() - days * 86400 * 1000);
      const fmtDate = (d: Date) => d.toISOString().slice(0, 10);
      const res = await api.ai.businessInsights({ from: fmtDate(from), to: fmtDate(to) }, controller.signal);
      if (controller.signal.aborted) return;
      setInsights(res.data);
      setRaw(res.raw_data ?? null);
      setIsEmpty(Boolean(res.empty));
      setUpdatedAt(new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }));
    } catch (e: unknown) {
      if (controller.signal.aborted) return;
      const msg = errorMessage(e, 'Failed to generate insights.');
      const status = (e as { status?: number })?.status;
      const code = (e as { code?: string })?.code;
      if (status === 403) {
        setError('Business Insights is available to the studio trainer only.');
      } else if (status === 501) {
        setError('AI is not configured for this studio. Add an API key in Settings → AI, then retry.');
      } else if (status === 422 || code === 'AI_UNPARSEABLE') {
        setError('The model replied but did not return a usable report. Retry — if it keeps failing, switch the fallback model in Settings → AI.');
      } else if (status === 503 || code === 'AI_UNAVAILABLE') {
        setError(insights
          ? 'The AI service is unavailable right now. Your previous report is still shown below. Retry in a moment.'
          : 'The AI service is unavailable right now. Nothing was generated — retry in a moment.');
      } else {
        setError(msg);
      }
    } finally {
      if (inFlight.current === controller) {
        inFlight.current = null;
        setLoading(false);
      }
    }
  };

  const kpis = insights?.kpis;
  const periodLabel = PERIODS.find((p) => p.value === period)?.label ?? '';

  return (
    <Guard role="trainer">
      <PageContainer>

        <PageHero
          icon={<BarChart3 size={20} />}
          title="AI Business Insights"

        />

      <div className="mx-auto w-full max-w-4xl space-y-5">

        {/* Controls */}
        <div className="space-y-4 rounded-[20px] border border-[var(--border)] bg-[var(--bg-card)] p-5" style={{ boxShadow: 'var(--shadow-xs)' }}>
          <div className="space-y-1">
            <span id="analysis-period-label" className="text-sm font-medium text-[var(--text-primary)]">Analysis Period</span>
            <div role="group" aria-labelledby="analysis-period-label" className="flex flex-wrap gap-2">
              {PERIODS.map((p) => (
                <button
                  key={p.value}
                  onClick={() => setPeriod(p.value)}
                  disabled={loading}
                  aria-pressed={period === p.value}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50 ${period === p.value ? 'bg-brand-500 text-white' : 'border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="flex-1">{error}</span>
              <button
                onClick={handleGenerate}
                className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-sm font-semibold text-red-700 hover:bg-red-100"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry
              </button>
            </div>
          )}

          <button
            onClick={handleGenerate}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl bg-brand-500 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-600 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {loading ? 'Analysing…' : insights ? 'Regenerate Insights' : 'Generate Insights'}
          </button>
        </div>

        {/* First-run hint */}
        {!insights && !loading && !error && (
          <div className="flex items-start gap-2 rounded-[20px] border border-brand-100 bg-brand-50 p-5 text-sm text-brand-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            Pick a period above and generate.
          </div>
        )}

        {/* Loading skeleton — only when there is nothing to show yet */}
        {loading && !insights && (
          <div className="space-y-4" aria-label="Loading insights">
            <div className="h-24 animate-pulse rounded-[20px] bg-[var(--bg-subtle)]" />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-[20px] bg-[var(--bg-subtle)]" />
              ))}
            </div>
          </div>
        )}

        {insights && (
          <div className="animate-in fade-in slide-in-from-bottom-4 space-y-5 duration-300">
            {/* Freshness. The report is the trainer's, not a billboard for
                the engine behind it — no model or provider identifiers are
                shown. */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
              {updatedAt && <span>Updated {updatedAt}</span>}
              <button
                onClick={handleGenerate}
                disabled={loading}
                className="flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>

            {/* Empty period: the backend answered deterministically, no model ran */}
            {isEmpty && (
              <div role="status" className="flex items-start gap-2 rounded-[20px] border border-brand-200 bg-brand-50 p-4 text-sm text-brand-800">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">No activity in this period</p>
                  <p className="mt-1 text-brand-700">
                    {insights.executive_summary || 'Record clients, sessions or payments, then generate again.'}
                  </p>
                </div>
              </div>
            )}

            {/* AI-estimate disclaimer */}
            {!isEmpty && (
              <div className="flex items-start gap-2 rounded-[20px] border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  The findings below are <strong>AI-generated estimates</strong> — direction and
                  judgement, not audited figures. Check them against the verified studio
                  actuals first. Trend magnitudes have no prior-period baseline behind them.
                </span>
              </div>
            )}

            {/* Executive summary */}
            {!isEmpty && (insights.executive_summary || insights.summary) && (
              <div className="rounded-[20px] border border-[var(--border)] bg-[var(--bg-card)] p-5" style={{ boxShadow: 'var(--shadow-xs)' }}>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">Executive Summary</h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{insights.executive_summary || insights.summary}</p>
                {(insights.period || raw?.period) && (
                  <div className="mt-2 text-xs text-[var(--text-disabled)]">
                    Period: <strong className="text-[var(--text-secondary)]">
                      {raw?.period ? `${raw.period.from} → ${raw.period.to}` : insights.period}
                    </strong>
                  </div>
                )}
              </div>
            )}

            {/* KPIs — AI reading, null-safe */}
            {!isEmpty && kpis && (
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[
                  { label: 'Collections', sub: periodLabel, value: fmt(kpis.mrr), from: 'var(--logo-blue-hi)', to: 'var(--brand)' },
                  { label: 'Renewal rate', sub: 'expired cohort', value: pct(kpis.renewal_rate_pct), from: 'var(--emerald-500)', to: 'var(--emerald-600)' },
                  { label: 'Utilisation', sub: 'this month', value: pct(kpis.avg_session_utilisation_pct), from: 'var(--amber-500)', to: 'var(--amber-600)' },
                  { label: 'Revenue / trainer', sub: 'period', value: fmt(kpis.revenue_per_trainer), from: 'var(--indigo-400)', to: 'var(--logo-blue-hi)' },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="relative overflow-hidden rounded-[20px] border border-[var(--border)] bg-[var(--bg-card)] p-4"
                    style={{ boxShadow: 'var(--shadow-xs)' }}
                  >
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
                      style={{ background: `linear-gradient(90deg, ${k.from}, ${k.to})` }}
                    />
                    <div className="text-xl font-bold tracking-tight text-[var(--text-primary)]">{k.value}</div>
                    <div className="mt-1 text-xs font-semibold text-[var(--text-secondary)]">{k.label}</div>
                    <div className="text-xs text-[var(--text-disabled)]">{k.sub}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Studio actuals — verified SQL numbers, the fact half of the page */}
            {raw && (
              <div className="rounded-[20px] border border-emerald-200 bg-emerald-50 p-5">
                <h3 className="font-semibold text-emerald-800">Studio actuals <span className="ml-1 text-xs font-medium text-emerald-600">(verified, this period)</span></h3>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm lg:grid-cols-4">
                  {[
                    ['Collections', fmt(raw.revenue.total_revenue)],
                    ['Payments', String(raw.revenue.total_payments)],
                    ['Active members', String(raw.members.active_members)],
                    [`New (${periodLabel.toLowerCase()})`, String(raw.members.new_members_period)],
                    ['PT sessions', String(raw.sessions.total_sessions)],
                    ['Outstanding dues', fmt(raw.outstanding_dues.total_dues)],
                    ['Renewal rate', pct(raw.renewals.renewal_rate)],
                    ['Active share', pct(raw.renewals.active_share_pct)],
                  ].map(([term, val]) => (
                    <div key={term} className="rounded-xl bg-[var(--bg-card)] px-3 py-2">
                      <dt className="text-xs text-[var(--text-secondary)]">{term}</dt>
                      <dd className="text-sm font-bold text-[var(--text-primary)]">{val}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {/* Revenue by month — real series from raw_data */}
            {raw && raw.monthly_revenue.length > 0 && (
              <PremiumBarChart
                data={raw.monthly_revenue.map((m) => ({ month: m.month_name || `M${m.month_num}`, revenue: m.revenue }))}
                xKey="month"
                bars={[{ key: 'revenue', label: 'Collections', color: 'var(--brand)' }]}
                title="Collections by month"
                subtitle="Verified payment totals for the current year"
                formatValue={(v) => fmt(v)}
              />
            )}

            {/* Trends — AI estimates: direction + reading, magnitudes only with a baseline */}
            {!isEmpty && insights.trends?.length ? (
              <div className="space-y-3 rounded-[20px] border border-[var(--border)] bg-[var(--bg-card)] p-5" style={{ boxShadow: 'var(--shadow-xs)' }}>
                <h3 className="font-semibold text-[var(--text-primary)]">Trends <span className="ml-1 text-xs font-medium text-[var(--text-disabled)]">(AI estimates)</span></h3>
                {insights.trends.map((t, i) => (
                  <div key={i} className="flex items-center gap-3 border-b border-[var(--border)] py-2 last:border-0">
                    <TrendIcon direction={t.direction} />
                    <div className="flex-1">
                      <div className="text-sm font-medium text-[var(--text-primary)]">{t.metric}</div>
                      <div className="text-xs text-[var(--text-secondary)]">{t.insight}</div>
                    </div>
                    {Number.isFinite(t.change_pct) ? (
                      <span
                        title="AI estimate — no prior-period baseline was supplied"
                        className={`text-sm font-semibold ${t.direction === 'up' || t.direction === 'increasing' ? 'text-emerald-600' : t.direction === 'down' || t.direction === 'decreasing' ? 'text-red-600' : 'text-[var(--text-disabled)]'}`}
                      >
                        ~{(t.change_pct as number) > 0 ? '+' : ''}{t.change_pct}%
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-[var(--text-disabled)]" title="No prior-period baseline was supplied">no baseline</span>
                    )}
                  </div>
                ))}
              </div>
            ) : null}

            {!isEmpty && insights.opportunities?.length ? (
              <div className="space-y-3 rounded-[20px] border border-emerald-200 bg-emerald-50 p-5">
                <h3 className="font-semibold text-emerald-700">Growth Opportunities</h3>
                {insights.opportunities.map((o, i) => (
                  <div key={i} className="flex gap-3">
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700">{i + 1}</div>
                    <div>
                      <div className="text-sm font-medium text-emerald-800">{o.opportunity}</div>
                      <div className="mt-0.5 flex gap-4 text-xs text-[var(--text-secondary)]">
                        <span>Impact: {o.estimated_impact || '—'}</span>
                        <span>Effort: {o.effort || '—'}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {!isEmpty && insights.risks?.length ? (
              <div className="rounded-[20px] border border-amber-200 bg-amber-50 p-5">
                <div className="flex items-center gap-2 font-semibold text-amber-700">
                  <AlertTriangle className="h-4 w-4" />
                  Business Risks
                </div>
                {insights.risks.map((r, i) => (
                  <div key={i} className="border-b border-amber-200 pb-3 pt-3 last:border-0 last:pb-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-amber-800">{r.risk}</span>
                      {r.severity && (
                        <span className={`rounded px-1.5 py-0.5 text-[12px] font-medium ${r.severity === 'high' ? 'bg-red-100 text-red-700' : r.severity === 'medium' ? 'bg-amber-100 text-amber-700' : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'}`}>
                          {r.severity}
                        </span>
                      )}
                    </div>
                    {r.recommended_action && <p className="mt-1 text-xs text-amber-700">{r.recommended_action}</p>}
                  </div>
                ))}
              </div>
            ) : null}

            {!isEmpty && insights.recommendations?.length ? (
              <div className="space-y-3 rounded-[20px] border border-[var(--border)] bg-[var(--bg-card)] p-5" style={{ boxShadow: 'var(--shadow-xs)' }}>
                <h3 className="font-semibold text-[var(--text-primary)]">Action Plan</h3>
                {insights.recommendations
                  .slice()
                  .sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999))
                  .map((r, i) => (
                  <div key={i} className="flex items-start gap-3 border-b border-[var(--border)] py-2 last:border-0">
                    <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-500/10 text-xs font-bold text-brand-700">{r.priority ?? '–'}</div>
                    <div className="flex-1">
                      <div className="text-sm font-medium text-[var(--text-primary)]">{r.action}</div>
                      {r.rationale && <div className="mt-0.5 text-xs text-[var(--text-secondary)]">{r.rationale}</div>}
                    </div>
                    {r.timeframe && <div className="shrink-0 text-xs text-[var(--text-disabled)]">{r.timeframe}</div>}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </div>
      </PageContainer>
    </Guard>
  );
}
