'use client';

import { Suspense, useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  TrendingUp, Loader2, Sparkles, AlertTriangle, AlertCircle, CheckCircle2,
  User, TrendingDown, Minus, Target, Brain, RefreshCw,
} from 'lucide-react';
import { m, type Variants } from 'framer-motion';
import { api } from '@/lib/api';
import type { AiProgressAnalysis, AiProgressDataCounts, AiWeightPoint } from '@/lib/api';
import Guard from '@/components/Guard';
import { PageContainer, PageHero } from '@/components/ui';
import { PremiumLineChart } from '@/components/visualizations';
import { generationErrorMessage, mapApiError } from '@/lib/forms/errors';
import { ApiError } from '@/lib/http';
import { AiClientPicker } from '@/components/ai/AiClientPicker';

const ACCENT = 'var(--amber-400)';

interface Client { id: string | number; name: string; email?: string; }

interface AnalysisError {
  message: string;
  retryable: boolean;
  /** The MPTS grounding gate refused before any model call. */
  gate: boolean;
  /** The gate's `detail`: empty | unavailable | stale. */
  detail?: string;
}

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  show: (i: number) => ({
    opacity: 1, y: 0,
    transition: { delay: i * 0.08, duration: 0.5, ease: [0.22, 1, 0.36, 1] },
  }),
};

function TrendBadge({ direction }: { direction: string }) {
  const up = direction === 'up' || direction === 'improving';
  const down = direction === 'down' || direction === 'declining';
  if (up) return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--success-text)' }}>
      <TrendingUp size={15} />
      <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Up</span>
    </div>
  );
  if (down) return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--danger-text)' }}>
      <TrendingDown size={15} />
      <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Down</span>
    </div>
  );
  // Unknown is "no data", never "Stable" — absence of a reading must not
  // render as a flat trend.
  if (direction === 'stable' || direction === 'flat') return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--text-muted)' }}>
      <Minus size={15} />
      <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Stable</span>
    </div>
  );
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--text-muted)' }}>
      <Minus size={15} />
      <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>No data</span>
    </div>
  );
}

/**
 * The gate's own sentence, written for the trainer on this screen. The server
 * copy names the internal intent ("PROGRESS analysis") and sends a trainer to
 * the platform console; this says the same thing without either.
 */
function gateMessage(detail?: string): string {
  if (detail === 'stale') {
    return 'The approved methodology index needs a reindex before this analysis can run. Ask your platform admin to reindex the methodology documents — nothing was generated.';
  }
  if (detail === 'unavailable') {
    return 'The knowledge base could not be checked just now. Try again shortly — nothing was generated.';
  }
  return 'No approved methodology passage could be found for this analysis, so it cannot be generated. Ask your platform admin to check the approved methodology documents — or add one in your studio knowledge base. Nothing was generated.';
}

/**
 * AI progress analysis, optionally pre-selected from the link that opened it.
 *
 * ── Why the search param is read at all ────────────────────────────────────
 *
 * The member profile's AI tab links here as `?client_id=<id>`. This page had
 * no useSearchParams at all — `selectedClient` started null and was only ever
 * set by the search dropdown — so a trainer who tapped "AI progress analysis"
 * on a client's profile landed on a page that asked them which client they
 * meant. The link navigated; it just dropped the context that made it useful.
 */
function ProgressAnalysisInner() {
  const sp = useSearchParams();
  const linkedClientId = sp.get('client_id');

  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<AiProgressAnalysis | null>(null);
  const [counts, setCounts] = useState<AiProgressDataCounts | null>(null);
  const [weights, setWeights] = useState<AiWeightPoint[]>([]);
  const [meta, setMeta] = useState<{ model?: string; tier?: string; used_fallback?: boolean } | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [error, setError] = useState<AnalysisError | null>(null);
  // A request belongs to the client it was started for. Switching clients
  // aborts it and clears the previous reading, so client A's analysis can
  // never appear under client B's name.
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => () => inFlight.current?.abort(), []);

  const clearResults = () => {
    setAnalysis(null);
    setCounts(null);
    setWeights([]);
    setMeta(null);
    setUpdatedAt(null);
    setError(null);
  };

  // Resolve the linked client by id.
  //
  // Fetched directly rather than searched for in the list above: that list is
  // the first 20 clients, so a studio with more than twenty would silently
  // fail to find anyone past the twentieth — the bug would look like "the link
  // works for some clients and not others", which is the worst kind to report.
  //
  // Runs once per id. Guarded on selectedClient so it cannot fight a trainer
  // who has since picked somebody else from the dropdown.
  useEffect(() => {
    if (!linkedClientId) return;
    let cancelled = false;
    api.pt.client(linkedClientId)
      .then((res) => {
        const c = (res as { data?: Client | null })?.data;
        if (!cancelled && c) {
          setSelectedClient((current) => current ?? c);
        }
      })
      .catch(() => {
        // A bad or inaccessible id leaves the picker as it was, which is the
        // page working normally rather than an error about a link.
      });
    return () => { cancelled = true; };
  }, [linkedClientId]);

  const handleAnalyze = async () => {
    if (!selectedClient) {
      setError({ message: 'Please select a client first.', retryable: false, gate: false });
      return;
    }
    if (inFlight.current) return;
    const controller = new AbortController();
    inFlight.current = controller;
    setError(null); setLoading(true);
    // A re-run keeps the previous analysis on screen while loading.
    try {
      const res = await api.ai.analyzeProgress(String(selectedClient.id), controller.signal);
      if (controller.signal.aborted) return;
      setAnalysis(res.data);
      setCounts(res.data_counts ?? null);
      setWeights(res.weight_history ?? []);
      setMeta({ model: res.model, tier: res.tier, used_fallback: res.used_fallback });
      setUpdatedAt(new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }));
    } catch (e: unknown) {
      if (controller.signal.aborted) return;
      const mapped = mapApiError(e, { fallback: 'Failed to analyse progress.' });
      const detail = e instanceof ApiError && e.payload && typeof e.payload === 'object'
        ? (e.payload as { detail?: string }).detail
        : undefined;
      // The gate is a configuration state, not a failed request: retrying an
      // empty corpus can never succeed, while an unavailable/transient one can.
      const gate = e instanceof ApiError && e.code === 'INSUFFICIENT_EVIDENCE';
      setError({
        message: gate ? gateMessage(detail) : generationErrorMessage(e, 'Failed to analyse progress.'),
        retryable: mapped.retryable && detail !== 'stale',
        gate,
        detail,
      });
    } finally {
      if (inFlight.current === controller) {
        inFlight.current = null;
        setLoading(false);
      }
    }
  };

  const thinData = counts !== null &&
    counts.assessments === 0 && counts.checkins === 0 &&
    counts.strength_logs === 0 && counts.goals === 0 &&
    // Attendance is a trend source too: sessions alone are a real reading.
    (counts.sessions ?? 0) === 0;

  const rate = analysis?.attendance_trend?.rate_pct;

  return (
    <Guard role="trainer">
      <PageContainer>

        <PageHero
          icon={<TrendingUp size={20} />}
          title="AI Progress Analyzer"
          subtitle="Weight, strength, attendance and goals in one read, with an AI summary and recommendations."
          className="mx-auto w-full max-w-4xl"
        />

      <div className="mx-auto w-full max-w-4xl">

        {/* Client selector */}
        <m.div variants={fadeUp} initial="hidden" animate="show" custom={1}
          className="mb-8 rounded-[24px] border border-[var(--border)] bg-[var(--bg-card)] p-5 sm:p-7"
          style={{ boxShadow: 'var(--shadow-xs)' }}>
          <div className="mb-6 flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[10px]" style={{ background: 'var(--warning-soft)' }}>
              <User size={16} color={ACCENT} />
            </div>
            <span className="text-[15px] font-bold" style={{ color: 'var(--text-primary)' }}>Select Client</span>
          </div>

          <AiClientPicker
            selected={selectedClient}
            onSelect={(c) => {
              inFlight.current?.abort();
              inFlight.current = null;
              setLoading(false);
              clearResults();
              setSelectedClient(c ? { id: c.id, name: c.name, email: c.email } : null);
            }}
          />

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-[10px] px-3.5 py-3 text-[13px] font-medium"
              style={error.gate
                ? { background: 'var(--warning-soft)', border: '1px solid var(--warning-border)', color: 'var(--warning-text)' }
                : { background: 'var(--danger-soft)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)' }}
            >
              {error.gate
                ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
              <div className="min-w-0 flex-1">
                <p className="m-0 leading-[1.5]">{error.message}</p>
                {error.gate && error.detail !== 'unavailable' && error.detail !== 'stale' && (
                  <Link
                    href="/ai-coach/knowledge"
                    className="mt-1.5 inline-flex min-h-11 items-center font-semibold underline underline-offset-2"
                  >
                    Open Knowledge Base
                  </Link>
                )}
              </div>
              {error.retryable && (
                <button
                  onClick={handleAnalyze}
                  className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2.5 font-semibold hover:bg-[var(--bg-hover)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Retry
                </button>
              )}
            </div>
          )}

          <div className="mt-5">
            <button
              onClick={handleAnalyze}
              disabled={loading || !selectedClient}
              className="flex items-center gap-2 rounded-xl px-7 py-3 text-[14px] font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--warning-text)]"
              style={{
                background: !selectedClient || loading ? 'rgb(var(--rgb-amber-400) / 0.3)' : 'var(--gradient-gold)',
                // Gold is a fill, not a theme text surface: keep a dark ink on it
                // in both themes. `--text-primary` turns white in dark mode.
                color: selectedClient && !loading ? 'var(--gray-950)' : 'var(--text-muted)', border: 'none',
                cursor: !selectedClient || loading ? 'not-allowed' : 'pointer',
                boxShadow: selectedClient && !loading ? 'var(--shadow-gold)' : 'none',
              }}
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              {loading ? 'Analysing…' : analysis ? 'Re-analyse Progress' : 'Analyse Progress'}
            </button>
          </div>
        </m.div>

        {/* Loading — only when there is nothing to show yet */}
        {loading && !analysis && (
          <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center gap-4 py-14">
            <div className="flex h-16 w-16 items-center justify-center rounded-[20px]"
              style={{ background: 'var(--warning-soft)', border: '1px solid var(--warning-border)' }}>
              <Loader2 size={28} color={ACCENT} className="animate-spin" />
            </div>
            <div className="text-center">
              <div className="text-[16px] font-bold" style={{ color: 'var(--text-primary)' }}>Analysing progress data…</div>
            </div>
          </m.div>
        )}

        {/* Results */}
        {analysis && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center gap-2">
              {meta && (
                <m.div variants={fadeUp} initial="hidden" animate="show" custom={0}
                  className="flex w-fit items-center gap-2 rounded-[20px] px-3.5 py-2"
                  style={{ background: 'var(--warning-soft)', border: '1px solid var(--warning-border)' }}>
                  <Sparkles size={13} color="var(--amber-500)" />
                  <span className="text-[12px] font-semibold" style={{ color: 'var(--warning-text)' }}>Analysed by {meta.model}</span>
                  {meta.used_fallback && <span className="ml-1 text-[12px]" style={{ color: 'var(--warning-text)' }}>(fallback)</span>}
                </m.div>
              )}
              {updatedAt && (
                <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>Updated {updatedAt}</span>
              )}
              <button
                onClick={handleAnalyze}
                disabled={loading}
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-bold text-brand-700 hover:bg-brand-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>

            {/* Provenance: what the reading rests on */}
            {counts && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[16px] border border-[var(--border)] bg-[var(--bg-card)] px-4 py-3 text-[12px]"
                style={{ boxShadow: 'var(--shadow-xs)', color: 'var(--text-secondary)' }}>
                <span className="font-bold" style={{ color: 'var(--text-primary)' }}>Based on</span>
                <span>{counts.assessments} assessments</span>
                <span>·</span>
                <span>{counts.checkins} check-ins</span>
                <span>·</span>
                <span>{counts.strength_logs} strength logs</span>
                <span>·</span>
                <span>{counts.goals} goals</span>
                {typeof counts.sessions === 'number' && (
                  <>
                    <span>·</span>
                    <span>{counts.sessions} sessions</span>
                  </>
                )}
                {typeof counts.photos === 'number' && (
                  <>
                    <span>·</span>
                    <span>{counts.photos} progress photos</span>
                  </>
                )}
                {thinData && (
                  <span className="font-semibold" style={{ color: 'var(--warning-text)' }}>— almost no records on file; treat the reading below as a starting template, not a verdict.</span>
                )}
              </div>
            )}

            {/* Nothing to trend: say so once, plainly, instead of letting the
                model's template read as an evidence-based verdict. */}
            {thinData && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-[16px] border p-4 text-sm"
                style={{ borderColor: 'var(--warning-border)', background: 'var(--warning-soft)', color: 'var(--text-primary)' }}
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--warning-text)' }} />
                <div>
                  <p className="font-bold" style={{ color: 'var(--warning-text)' }}>Not enough history for a real trend</p>
                  <p className="mt-1" style={{ color: 'var(--text-secondary)' }}>
                    This client has no assessments, check-ins, strength logs, goals or sessions on file.
                    The reading below is a starting template, not an analysis of measured change.
                  </p>
                </div>
              </div>
            )}

            {/* AI-estimate disclaimer */}
            <div
              className="flex items-start gap-2 rounded-[16px] border p-4 text-xs leading-relaxed"
              style={{ borderColor: 'var(--warning-border)', background: 'var(--warning-soft)', color: 'var(--text-secondary)' }}
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--warning-text)' }} />
              <span>
                The reading below is an <strong>AI-generated estimate</strong> from the
                records above — direction and judgement, not measured fact. Figures the
                model states (attendance %, weight deltas) are its arithmetic, not
                computed metrics. Verify before acting on them.
              </span>
            </div>

            {/* Summary */}
            {analysis.summary && (
              <m.div variants={fadeUp} initial="hidden" animate="show" custom={1}
                className="rounded-[20px] p-6"
                style={{ background: 'var(--warning-soft)', border: '1px solid var(--warning-border)' }}>
                <div className="mb-2.5 text-[12px] font-bold uppercase tracking-[0.08em]" style={{ color: 'var(--warning-text)' }}>AI Summary</div>
                <p className="m-0 text-[15px] leading-[1.7]" style={{ color: 'var(--text-primary)' }}>{analysis.summary}</p>
                {analysis.period_analysed && (
                  <div className="mt-3 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    Period analysed: <strong style={{ color: 'var(--text-secondary)' }}>{analysis.period_analysed}</strong>
                  </div>
                )}
              </m.div>
            )}

            {/* Weight history — verified assessment readings */}
            <PremiumLineChart
              data={weights.map((w) => ({ date: w.date, weight: w.weight_kg }))}
              xKey="date"
              lines={[{ key: 'weight', label: 'Weight (kg)' }]}
              title="Weight history"
              subtitle="Verified assessment readings, oldest → newest"
              formatValue={(v) => `${v} kg`}
              emptyTitle="No weight readings yet"
              emptyDescription="Log an assessment with a weight to start the trend."
            />

            {/* Trend cards */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {analysis.weight_trend && (
                <m.div variants={fadeUp} initial="hidden" animate="show" custom={2}
                  className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-card)] p-5"
                  style={{ boxShadow: 'var(--shadow-xs)' }}>
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-[12px] font-bold uppercase tracking-[0.06em]" style={{ color: 'var(--text-muted)' }}>Weight</span>
                    <TrendBadge direction={analysis.weight_trend.direction} />
                  </div>
                  {typeof analysis.weight_trend.change_kg === 'number' && Number.isFinite(analysis.weight_trend.change_kg) ? (
                    <div className="mb-1.5 text-[28px] font-extrabold" style={{ color: 'var(--text-primary)' }}>
                      {analysis.weight_trend.change_kg > 0 ? '+' : ''}{analysis.weight_trend.change_kg}
                      <span className="ml-1 text-[14px] font-medium" style={{ color: 'var(--text-muted)' }}>kg</span>
                    </div>
                  ) : null}
                  <p className="m-0 text-[12px] leading-[1.5]" style={{ color: 'var(--text-muted)' }}>{analysis.weight_trend.insight}</p>
                  <p className="m-0 mt-1.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>AI estimate</p>
                </m.div>
              )}
              {analysis.strength_trend && (
                <m.div variants={fadeUp} initial="hidden" animate="show" custom={3}
                  className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-card)] p-5"
                  style={{ boxShadow: 'var(--shadow-xs)' }}>
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-[12px] font-bold uppercase tracking-[0.06em]" style={{ color: 'var(--text-muted)' }}>Strength</span>
                    <TrendBadge direction={analysis.strength_trend.direction} />
                  </div>
                  <div className="mb-1.5 text-[16px] font-bold" style={{ color: 'var(--text-primary)' }}>{analysis.strength_trend.highlight}</div>
                  <p className="m-0 text-[12px] leading-[1.5]" style={{ color: 'var(--text-muted)' }}>{analysis.strength_trend.insight}</p>
                </m.div>
              )}
              {analysis.attendance_trend && (
                <m.div variants={fadeUp} initial="hidden" animate="show" custom={4}
                  className="rounded-[16px] border border-[var(--border)] bg-[var(--bg-card)] p-5"
                  style={{ boxShadow: 'var(--shadow-xs)' }}>
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-[12px] font-bold uppercase tracking-[0.06em]" style={{ color: 'var(--text-muted)' }}>Attendance</span>
                    <TrendBadge direction={(analysis.attendance_trend as { direction?: string }).direction ?? ''} />
                  </div>
                  <div className="mb-1.5 text-[28px] font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    {typeof rate === 'number' && Number.isFinite(rate) ? rate : '—'}
                    <span className="ml-0.5 text-[14px] font-medium" style={{ color: 'var(--text-muted)' }}>%</span>
                  </div>
                  <p className="m-0 text-[12px] leading-[1.5]" style={{ color: 'var(--text-muted)' }}>{analysis.attendance_trend.insight}</p>
                  <p className="m-0 mt-1.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>AI estimate</p>
                </m.div>
              )}
            </div>

            {/* Wins */}
            {analysis.wins?.length ? (
              <m.div variants={fadeUp} initial="hidden" animate="show" custom={5}
                className="rounded-[20px] px-6 py-5"
                style={{ background: 'var(--success-bg)', border: '1px solid var(--success-border)' }}>
                <div className="mb-3.5 flex items-center gap-2">
                  <CheckCircle2 size={18} color="var(--emerald-500)" />
                  <span className="text-[14px] font-bold" style={{ color: 'var(--success-text)' }}>Wins &amp; Achievements</span>
                </div>
                <div className="flex flex-col gap-2">
                  {analysis.wins.map((w, i) => (
                    <div key={i} className="flex items-start gap-2.5">
                      <div className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--emerald-500)' }} />
                      <span className="text-[14px] leading-[1.5]" style={{ color: 'var(--success-text)' }}>{w}</span>
                    </div>
                  ))}
                </div>
              </m.div>
            ) : null}

            {/* Risks */}
            {analysis.risks?.length ? (
              <m.div variants={fadeUp} initial="hidden" animate="show" custom={6}
                className="overflow-hidden rounded-[20px]"
                style={{ background: 'var(--warning-soft)', border: '1px solid var(--warning-border)' }}>
                <div className="flex items-center gap-2 px-6 py-4" style={{ borderBottom: '1px solid var(--warning-border)' }}>
                  <AlertTriangle size={18} color={ACCENT} />
                  <span className="text-[14px] font-bold" style={{ color: 'var(--warning-text)' }}>Risk Factors</span>
                </div>
                {analysis.risks.map((r, i) => (
                  <div key={i} style={{
                    padding: '16px 24px',
                    borderBottom: i < analysis.risks!.length - 1 ? '1px solid var(--warning-border)' : 'none',
                  }}>
                    <div className="mb-1.5 flex items-center gap-2.5">
                      <span className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>{r.risk}</span>
                      {r.severity && (
                        <span className="rounded-[20px] px-2 py-0.5 text-[12px] font-bold uppercase tracking-[0.05em]"
                          style={{
                            background: r.severity === 'high' ? 'var(--danger-soft)' : r.severity === 'medium' ? 'var(--warning-soft)' : 'var(--neutral-bg)',
                            color: r.severity === 'high' ? 'var(--danger-text)' : r.severity === 'medium' ? 'var(--warning-text)' : 'var(--text-secondary)',
                          }}>{r.severity}</span>
                      )}
                    </div>
                    {r.action && <p className="m-0 text-[13px] leading-[1.5]" style={{ color: 'var(--text-muted)' }}>{r.action}</p>}
                  </div>
                ))}
              </m.div>
            ) : null}

            {/* Recommendations */}
            {analysis.recommendations?.length ? (
              <m.div variants={fadeUp} initial="hidden" animate="show" custom={7}
                className="overflow-hidden rounded-[20px] border border-[var(--border)] bg-[var(--bg-card)]"
                style={{ boxShadow: 'var(--shadow-xs)' }}>
                <div className="flex items-center gap-2 px-6 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
                  <Target size={18} color={ACCENT} />
                  <span className="text-[14px] font-bold" style={{ color: 'var(--text-primary)' }}>Recommendations</span>
                </div>
                {analysis.recommendations
                  .slice()
                  .sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999))
                  .map((r, i) => (
                  <div key={i} className="flex items-start gap-3.5 px-6 py-3.5"
                    style={{ borderBottom: i < analysis.recommendations!.length - 1 ? '1px solid var(--border)' : 'none' }}>
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold"
                      style={{ background: 'var(--warning-soft)', color: 'var(--warning-text)' }}>
                      {r.priority ?? '–'}
                    </div>
                    <div>
                      <div className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>{r.action}</div>
                      {r.rationale && <div className="mt-1 text-[12px] leading-[1.5]" style={{ color: 'var(--text-muted)' }}>{r.rationale}</div>}
                    </div>
                  </div>
                ))}
              </m.div>
            ) : null}

            {/* Next month strategy */}
            {analysis.next_month_strategy && (
              <m.div variants={fadeUp} initial="hidden" animate="show" custom={8}
                className="flex gap-3.5 rounded-[16px] border border-[var(--border)] bg-[var(--bg-card)] px-6 py-5"
                style={{ boxShadow: 'var(--shadow-xs)' }}>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]" style={{ background: 'var(--warning-soft)' }}>
                  <Brain size={18} color={ACCENT} />
                </div>
                <div>
                  <div className="mb-2 text-[12px] font-bold uppercase tracking-[0.08em]" style={{ color: 'var(--warning-text)' }}>Next Month Strategy</div>
                  <p className="m-0 text-[14px] leading-[1.6]" style={{ color: 'var(--text-secondary)' }}>{analysis.next_month_strategy}</p>
                </div>
              </m.div>
            )}

            {/* Motivation */}
            {analysis.motivation_message && (
              <m.div variants={fadeUp} initial="hidden" animate="show" custom={9}
                className="rounded-[16px] px-6 py-5 text-center"
                style={{ background: 'var(--warning-soft)', border: '1px solid var(--warning-border)' }}>
                <p className="m-0 text-[15px] font-medium italic leading-[1.7]" style={{ color: 'var(--text-primary)' }}>
                  &ldquo;{analysis.motivation_message}&rdquo;
                </p>
              </m.div>
            )}
          </div>
        )}
      </div>
      </PageContainer>
    </Guard>
  );
}

/** useSearchParams suspends, so the page export wraps the real component. */
export default function ProgressAnalysisPage() {
  return (
    <Suspense fallback={null}>
      <ProgressAnalysisInner />
    </Suspense>
  );
}
