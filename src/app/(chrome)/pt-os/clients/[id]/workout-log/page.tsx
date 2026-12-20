'use client';

import { Fragment, use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { m } from 'framer-motion';
import {
  Plus, Search, List as ListIcon, Calendar as CalendarIcon,
  History, Loader2, AlertCircle, ChevronLeft, ChevronRight, Dumbbell,
  TrendingUp, Flame, CheckCircle2, Clock, Sparkles, Activity,
  Timer, Trophy, Percent, CalendarDays, ClipboardCheck,
} from 'lucide-react';
import Guard from '@/components/Guard';
import {
  Button, Dialog, DialogContent, DialogHeader, DialogTitle,
  PullToRefresh, FormField, SelectInput, EmptyState, TextInput,
  KpiCard, PageActions, PageContainer, PageHero,
} from '@/components/ui';
import {
  PremiumAreaChart, PremiumBarChart, PremiumDonutChart, PremiumLineChart,
} from '@/components/visualizations';
import { AnimatedCounter } from '@/components/fitness/AnimatedCounter';
import { api } from '@/lib/api';
import type {
  WorkoutSession, WorkoutProgressPoint, WorkoutAssignment,
  WorkoutAssignmentDetail, TrainingAnalytics, WorkoutPendingReview,
} from '@/lib/api';
import {
  computeWorkoutAnalytics, currentWeekStreak, isEmptyCompletedSession,
  muscleDistribution, rangeForPreset, dayKey, addDays,
  type DateRange, type HeatmapDay, type RangePreset,
} from '@/lib/workout-log-analytics';
import { screeningBlockOf } from '@/lib/screeningBlock';
import { useToast } from '@/lib/toast';
import { dbDay, fmtDate, fmtDayMonth } from '@/lib/format';
import { errorMessage } from '@/lib/forms/errors';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

type ViewMode = 'list' | 'calendar' | 'timeline';

const QUICK_EXERCISES = ['Bench Press', 'Squat', 'Deadlift'];

const RANGE_PRESETS: Array<{ id: RangePreset; label: string }> = [
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: '6mo', label: '6M' },
  { id: '1y', label: '1Y' },
  { id: 'custom', label: 'Custom' },
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.05 } },
};
const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] as const } },
};

function statusStyle(status: string) {
  if (status === 'completed') return { label: 'Completed', bg: 'var(--success-bg)', color: 'var(--success-text)' };
  // Retired after submission: the row stays for the audit trail, but the
  // workout no longer counts as work.
  if (status === 'voided') return { label: 'Voided', bg: 'var(--bg-subtle)', color: 'var(--text-secondary)' };
  // An empty log left open on an earlier day, closed by the server's sweep
  // (migration 220). Still listed — it can be opened and finished — but it
  // was never a workout, so it reads as one that did not happen.
  if (status === 'abandoned') return { label: 'Not logged', bg: 'var(--bg-subtle)', color: 'var(--text-secondary)' };
  return { label: 'In Progress', bg: 'var(--warning-bg)', color: 'var(--warning-text)' };
}

/** 12,345 -> 12.3k. Chart axes need a short number, not a full one. */
function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}m`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

export default function WorkoutLogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Guard><WorkoutLogHub clientId={id} /></Guard>;
}

function WorkoutLogHub({ clientId }: { clientId: string }) {
  const router = useRouter();
  const { toast } = useToast();

  const [clientName, setClientName] = useState('');
  // Recent history (latest 100), so changing the analytics range never takes
  // away the session you came here to open.
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  // Member workouts waiting on this trainer. Shown above the history so they
  // are not lost among a year of sessions.
  const [pending, setPending] = useState<WorkoutPendingReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [creating, setCreating] = useState(false);
  const [activeAssignment, setActiveAssignment] = useState<WorkoutAssignment | null>(null);
  const [planDays, setPlanDays] = useState<string[]>([]);
  const [dayPickerOpen, setDayPickerOpen] = useState(false);

  const [view, setView] = useState<ViewMode>('list');
  const [search, setSearch] = useState('');
  const [programFilter, setProgramFilter] = useState('');
  const [calendarMonth, setCalendarMonth] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  // Empty means "nothing chosen yet". It used to be hardcoded to 'Bench
  // Press', so a client who has never benched saw an empty chart under a
  // confident-looking heading. Once the analytics load, the most recent PR
  // names the exercise actually worth charting; the trainer can override.
  const [chartExercise, setChartExercise] = useState('');
  const [chartTouched, setChartTouched] = useState(false);
  const [chartSearch, setChartSearch] = useState('');
  const [progressData, setProgressData] = useState<WorkoutProgressPoint[]>([]);

  const [rangePreset, setRangePreset] = useState<RangePreset>('90d');
  const [customFrom, setCustomFrom] = useState(() => addDays(dayKey(new Date()), -29));
  const [customTo, setCustomTo] = useState(() => dayKey(new Date()));
  const [rangeSessions, setRangeSessions] = useState<WorkoutSession[]>([]);
  const [rangeLoading, setRangeLoading] = useState(true);
  const [rangeError, setRangeError] = useState('');
  const [trainingStats, setTrainingStats] = useState<TrainingAnalytics | null>(null);
  const [statsError, setStatsError] = useState('');
  const rangeRequest = useRef(0);

  const range = useMemo<DateRange>(
    () => rangeForPreset(rangePreset, dayKey(new Date()), { from: customFrom, to: customTo }),
    [rangePreset, customFrom, customTo],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [clientRes, sessionsRes, assignRes, pendingRes] = await Promise.all([
        api.pt.client(clientId) as Promise<{ data?: Record<string, unknown> }>,
        api.progress.workoutLog.sessions.list({ client_id: clientId, limit: 100 }),
        api.workouts.assignments.list({ client_id: clientId, status: 'active' }).catch(() => []),
        api.progress.workoutLog.pendingReview({ client_id: clientId }),
      ]);
      const c = clientRes?.data;
      if (!c) { setLoadError('Client not found.'); setLoading(false); return; }
      setClientName(String(c.name ?? ''));
      setSessions(sessionsRes?.data ?? []);
      setPending(pendingRes?.data ?? []);
      const assignment = Array.isArray(assignRes) && assignRes.length > 0 ? assignRes[0] : null;
      setActiveAssignment(assignment);
      if (assignment) {
        const detail: WorkoutAssignmentDetail = await api.workouts.assignments.detail(assignment.id);
        const days = Array.from(new Set(detail.exercises.map((ex) => WEEKDAYS[ex.day_of_week - 1]).filter(Boolean)));
        setPlanDays(days);
      } else {
        setPlanDays([]);
      }
    } catch (err: unknown) {
      setLoadError(errorMessage(err, 'Failed to load client.'));
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => { loadData(); }, [loadData]);

  /** One range, one sessions read. The analytics read is optional: losing it
   *  costs the muscle/PR panels, not the session stats measured above. */
  const loadRange = useCallback(async () => {
    const request = ++rangeRequest.current;
    setRangeLoading(true);
    setRangeError('');
    setStatsError('');
    try {
      const days = Math.round(
        (Date.parse(`${range.to}T12:00:00Z`) - Date.parse(`${range.from}T12:00:00Z`)) / 86400000,
      ) + 1;
      const weeks = Math.min(Math.max(Math.ceil(days / 7), 1), 52);
      const [sessionsRes, statsResult] = await Promise.all([
        api.progress.workoutLog.sessions.list({
          client_id: clientId, limit: 400, from: range.from, to: range.to,
        }),
        api.progress.workoutLog.analytics({ client_id: clientId, weeks, as_of: range.to })
          .then(
            (res) => ({ ok: true as const, data: res?.data ?? null }),
            (cause: unknown) => ({ ok: false as const, cause }),
          ),
      ]);
      if (request !== rangeRequest.current) return;
      setRangeSessions(sessionsRes?.data ?? []);
      if (statsResult.ok) setTrainingStats(statsResult.data);
      else setStatsError(errorMessage(statsResult.cause, 'Muscle and record breakdown unavailable.'));
    } catch (err: unknown) {
      if (request !== rangeRequest.current) return;
      setRangeError(errorMessage(err, 'Failed to load this range.'));
    } finally {
      if (request === rangeRequest.current) setRangeLoading(false);
    }
  }, [clientId, range.from, range.to]);

  useEffect(() => { loadRange(); }, [loadRange]);

  const loadProgress = useCallback(async () => {
    if (!chartExercise) { setProgressData([]); return; }
    try {
      const res = await api.progress.workoutLog.progress({ client_id: clientId, exercise_name: chartExercise });
      setProgressData(res?.data ?? []);
    } catch { setProgressData([]); }
  }, [clientId, chartExercise]);

  useEffect(() => { loadProgress(); }, [loadProgress]);

  // Default the chart to the exercise this client last set a record on.
  useEffect(() => {
    if (chartTouched || chartExercise) return;
    const recent = trainingStats?.prs?.[0]?.exercise_name;
    if (recent) setChartExercise(recent);
  }, [trainingStats, chartTouched, chartExercise]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadData(), loadRange(), loadProgress()]);
  }, [loadData, loadRange, loadProgress]);

  const createSession = async (opts: { workout_day?: string; freestyle?: boolean } = {}) => {
    setCreating(true);
    setDayPickerOpen(false);
    try {
      const payload: Record<string, unknown> = { client_id: clientId };
      if (opts.freestyle) {
        payload.workout_assignment_id = null;
      } else if (opts.workout_day && activeAssignment) {
        payload.workout_assignment_id = activeAssignment.id;
        payload.program_name = activeAssignment.plan_name;
        payload.workout_day = opts.workout_day;
      }
      const res = await api.progress.workoutLog.sessions.create(payload);
      const newId = res?.data?.id;
      if (!newId) throw new Error('Server did not return a session id.');
      if (res?.screening_warnings?.length) {
        toast.warning(res.screening_warnings.join(' '), {
          duration: 8000, action: { label: 'Start PAR-Q', onClick: () => router.push(`/pt-os/parq?client_id=${clientId}`) },
        });
      }
      router.push(`/pt-os/clients/${clientId}/workout-log/${newId}`);
    } catch (err: unknown) {
      const block = screeningBlockOf(err);
      if (block) {
        toast.error(`This client's ${block.reason} before logging a session.`, {
          duration: 0, action: { label: block.actionLabel, onClick: () => router.push(block.path(clientId)) },
        });
      } else {
        toast.error(errorMessage(err, 'Could not start a new session.'));
      }
      setCreating(false);
    }
  };

  const handleNewSession = () => {
    if (activeAssignment && planDays.length > 0) { setDayPickerOpen(true); return; }
    createSession();
  };

  const programs = useMemo(() => {
    const set = new Set<string>();
    sessions.forEach((s) => { if (s.program_name) set.add(s.program_name); });
    return Array.from(set);
  }, [sessions]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return sessions.filter((s) => {
      if (programFilter && s.program_name !== programFilter) return false;
      if (!q) return true;
      const hay = `${fmtDate(dbDay(s.session_date))} ${s.program_name || ''} ${s.workout_day || ''} ${s.notes || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [sessions, search, programFilter]);

  const sessionsByDay = useMemo(() => {
    const map = new Map<string, WorkoutSession[]>();
    for (const s of sessions) {
      const key = dbDay(s.session_date);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    return map;
  }, [sessions]);

  const analytics = useMemo(
    () => computeWorkoutAnalytics(rangeSessions, trainingStats?.prs ?? [], range),
    [rangeSessions, trainingStats, range],
  );

  const muscles = useMemo(
    () => muscleDistribution(trainingStats?.muscles ?? []),
    [trainingStats],
  );

  const weekly = useMemo(() => analytics.weeks.map((w) => ({
    week: fmtDayMonth(w.week_start),
    Sessions: w.sessions,
    Completed: w.completed,
    Volume: Math.round(w.volume),
    Duration: w.avg_duration,
  })), [analytics.weeks]);

  const durationWeeks = useMemo(
    () => weekly.filter((w) => w.Duration != null),
    [weekly],
  );

  // A streak is a fact about the client, not about the selected range — the
  // 7-day view must not cap a three-month run at one week.
  const weekStreak = useMemo(() => currentWeekStreak(sessions), [sessions]);
  const muscleTotal = useMemo(() => muscles.reduce((sum, m) => sum + m.value, 0), [muscles]);
  const unattributedSets = trainingStats?.unattributed_sets ?? 0;

  const chartProgress = useMemo(
    () => progressData.filter((p) => {
      const day = dbDay(p.session_date);
      return day >= range.from && day <= range.to;
    }),
    [progressData, range.from, range.to],
  );

  const rangeDays = useMemo(
    () => Math.round(
      (Date.parse(`${range.to}T12:00:00Z`) - Date.parse(`${range.from}T12:00:00Z`)) / 86400000,
    ) + 1,
    [range.from, range.to],
  );

  const calendarList = selectedDay ? (sessionsByDay.get(selectedDay) ?? []) : filtered;

  if (loading) {
    return <div className="flex min-h-[60vh] items-center justify-center"><Loader2 size={28} className="animate-spin" style={{ color: 'var(--brand)' }} /></div>;
  }
  if (loadError) {
    return (
      <div className="mx-auto max-w-md py-24 text-center">
        <AlertCircle size={32} style={{ color: 'var(--danger-text)', margin: '0 auto 12px' }} />
        <p className="text-[14px] font-[600] text-slate-600">{loadError}</p>
        <Button variant="outline" className="mt-4" onClick={loadData}>Retry</Button>
      </div>
    );
  }

  const primaryKpis: Array<{
    label: string; value: number | null; suffix?: string; icon: React.ReactNode;
    accent: 'rose' | 'emerald' | 'orange' | 'amber' | 'cyan' | 'purple';
  }> = [
    { label: 'Sessions', value: analytics.total, icon: <Dumbbell size={16} />, accent: 'rose' },
    { label: 'Completion', value: analytics.completion_pct, suffix: '%', icon: <Percent size={16} />, accent: 'emerald' },
    { label: 'Total Volume', value: analytics.total_volume, suffix: ' kg', icon: <Flame size={16} />, accent: 'orange' },
    { label: 'Avg Duration', value: analytics.avg_duration, suffix: ' min', icon: <Timer size={16} />, accent: 'amber' },
    { label: 'Week Streak', value: weekStreak, suffix: weekStreak === 1 ? ' wk' : ' wks', icon: <TrendingUp size={16} />, accent: 'cyan' },
    { label: 'PRs', value: statsError ? null : analytics.pr_count, icon: <Trophy size={16} />, accent: 'purple' },
  ];

  const secondaryKpis = [
    { label: 'Avg Volume', value: analytics.avg_volume, suffix: ' kg' },
    { label: 'Sets Done', value: analytics.completed_sets },
    { label: 'Active Days', value: analytics.active_days },
  ];

  // The default chart is the client's latest PR exercise, which is often not
  // one of the three shortcut chips — show it as the active chip instead of
  // leaving the chart unnamed.
  const chartChips = chartExercise && !QUICK_EXERCISES.includes(chartExercise)
    ? [chartExercise, ...QUICK_EXERCISES]
    : QUICK_EXERCISES;
  const applyChartSearch = () => {
    const name = chartSearch.trim();
    if (!name) return;
    setChartExercise(name);
    setChartTouched(true);
    setChartSearch('');
  };

  return (
    <PullToRefresh onRefresh={refreshAll}>
      <PageContainer className="max-w-4xl">

        {/* The house header, at list-page weight. The bespoke amber slab this
            page used to open on was the only hero in the app painted from a
            module colour rather than the shared one — so the page a coach
            opens after the client profile looked like a different product. */}
        <PageHero
          icon={<Dumbbell size={20} />}
          title={clientName || 'Workout Log'}
          subtitle={activeAssignment ? 'Workout Log · Active programme' : 'Workout Log · Freestyle sessions'}
        />
        <PageActions>
          <Button
            iconLeft={<Plus size={14} />}
            loading={creating}
            disabled={creating}
            onClick={handleNewSession}
          >
            New Session
          </Button>
        </PageActions>

        {/* ── Range filter ──
            Sits above the KPIs because every tile below it is measured for this
            range — the numbers answer the question the picker asks. */}
        <div className="rounded-[22px] p-4 sm:p-5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-[10px] text-white"
                style={{ background: 'var(--brand)' }}>
                <CalendarDays size={15} />
              </span>
              <h2 className="text-[13.5px] font-[780]" style={{ color: 'var(--text-primary)' }}>Analytics range</h2>
            </div>
            <div role="group" aria-label="Analytics range"
              className="grid w-full grid-cols-6 gap-1 rounded-[14px] p-1 sm:w-auto"
              style={{ background: 'var(--bg-subtle)' }}>
              {RANGE_PRESETS.map((p) => {
                const active = rangePreset === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => setRangePreset(p.id)}
                    aria-pressed={active}
                    className="min-h-10 min-w-0 rounded-[11px] px-1 py-1.5 text-[12px] font-[750] transition sm:px-2.5 sm:text-[12px]"
                    style={active
                      ? { background: 'var(--gradient-brand)', color: '#fff', boxShadow: 'var(--shadow-brand)' }
                      : { color: 'var(--text-muted)' }}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {rangePreset === 'custom' && (
            <div className="mt-3 grid grid-cols-2 gap-3">
              <FormField label="From">
                <TextInput
                  type="date" value={customFrom} max={customTo}
                  onChange={(e) => setCustomFrom(e.target.value)}
                />
              </FormField>
              <FormField label="To">
                <TextInput
                  type="date" value={customTo} min={customFrom} max={dayKey(new Date())}
                  onChange={(e) => setCustomTo(e.target.value)}
                />
              </FormField>
            </div>
          )}

          <p className="mt-2 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
            {fmtDate(range.from)} → {fmtDate(range.to)}
            {rangeSessions.length >= 400 && ' · Showing the latest 400 sessions in this range'}
            {rangeDays > 364 && ' · Muscle and PR panels cover the latest 52 weeks'}
          </p>
        </div>

        {/* ── Analytics ── */}
        {rangeLoading ? (
          <div className="flex min-h-[240px] items-center justify-center rounded-[22px]" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <Loader2 size={24} className="animate-spin" style={{ color: 'var(--brand)' }} />
          </div>
        ) : rangeError ? (
          <div role="alert" className="flex items-start gap-2 rounded-[20px] p-4 text-sm"
            style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger-text)' }}>
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1">
              <p className="font-semibold">Could not load this range</p>
              <p className="mt-1">{rangeError}</p>
            </div>
            <Button variant="outline" onClick={loadRange}>Retry</Button>
          </div>
        ) : analytics.total === 0 ? (
          <div className="rounded-[20px]" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <EmptyState
              icon={<Activity size={20} />}
              title={analytics.empty_completed > 0 ? 'No logged work in this range' : 'No sessions in this range'}
              description={analytics.empty_completed > 0
                ? `${analytics.empty_completed} completed ${analytics.empty_completed === 1 ? 'session had' : 'sessions had'} no working sets logged, so ${analytics.empty_completed === 1 ? 'it is' : 'they are'} not counted here. ${analytics.empty_completed === 1 ? 'It stays' : 'They stay'} in the history below marked “No work logged”.`
                : 'Nothing was logged between these dates. Widen the range, or start a session — the recent history below is unaffected.'}
              action={<Button iconLeft={<Plus size={14} />} onClick={handleNewSession}>New Session</Button>}
            />
          </div>
        ) : (
          <>
            {/* ── Primary KPIs ──
                Each tile carries its own accent instead of one module colour, so
                the row stays colourful without turning a status amber into the
                page's identity. The numbers are the server's, unchanged; they
                render only once the selected range has loaded. */}
            <m.div variants={containerVariants} initial="hidden" animate="visible"
              className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {primaryKpis.map((s) => (
                <m.div key={s.label} variants={itemVariants}>
                  <KpiCard
                    label={s.label}
                    value={s.value == null ? '—' : <AnimatedCounter value={s.value} suffix={s.suffix} />}
                    icon={s.icon}
                    accent={s.accent}
                  />
                </m.div>
              ))}
            </m.div>

            {/* Secondary measured totals, as one grouped inset strip rather
                than four more white cards competing with the KPI row. */}
            <div>
              <div className="grid grid-cols-3 gap-px overflow-hidden rounded-[18px]"
                style={{ background: 'var(--border)', border: '1px solid var(--border)' }}>
                {secondaryKpis.map((s) => (
                  <div key={s.label} className="px-3 py-3.5 sm:px-4" style={{ background: 'var(--bg-card)' }}>
                    <p className="text-[12px] font-[750] uppercase tracking-[0.08em]" style={{ color: 'var(--text-disabled)' }}>{s.label}</p>
                    <p className="mt-1.5 text-[19px] font-[800] tracking-[-0.02em]" style={{ color: 'var(--text-primary)' }}>
                      {s.value == null ? '—' : <AnimatedCounter value={s.value} suffix={s.suffix} />}
                    </p>
                  </div>
                ))}
              </div>
              {analytics.empty_completed > 0 && (
                <p className="mt-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  {analytics.empty_completed} completed {analytics.empty_completed === 1 ? 'session' : 'sessions'} had no
                  working sets logged and {analytics.empty_completed === 1 ? 'is' : 'are'} not counted above;{' '}
                  {analytics.empty_completed === 1 ? 'it stays' : 'they stay'} in history marked “No work logged”.
                </p>
              )}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <PremiumAreaChart
                data={weekly}
                xKey="week"
                areas={[{ key: 'Volume', label: 'Volume (kg)', color: 'var(--orange-500)' }]}
                title="Training volume"
                subtitle={`Completed set volume by week · ${fmtDate(range.from)} → ${fmtDate(range.to)}`}
                height={220}
                formatValue={(v) => `${compact(v)} kg`}
                emptyTitle="No volume logged in this range"
                emptyDescription="Log a weighted set to see the weekly load."
              />

              <PremiumBarChart
                data={weekly}
                xKey="week"
                bars={[
                  { key: 'Sessions', label: 'Sessions', color: 'var(--brand)' },
                  { key: 'Completed', label: 'Completed', color: 'var(--emerald-500)' },
                ]}
                title="Sessions by week"
                subtitle="Logged sessions, completed or still open"
                height={220}
                integerTicks
                emptyTitle="No sessions in this range"
                emptyDescription="The calendar above shows what the log contains."
              />

              <PremiumDonutChart
                data={muscles}
                title="Sets by muscle"
                subtitle={unattributedSets > 0
                  ? `Hard sets on library-linked exercises · ${unattributedSets} unattributed set${unattributedSets === 1 ? '' : 's'} not shown`
                  : 'Hard sets on library-linked exercises'}
                centerValue={muscleTotal.toLocaleString('en-IN')}
                centerLabel="hard sets"
                formatValue={(v) => `${Math.round(v).toLocaleString('en-IN')} sets`}
                height={240}
                error={statsError || null}
                onRetry={loadRange}
                emptyTitle="No muscle data yet"
                emptyDescription="Sets appear here once they are linked to a library exercise."
              />

              <PremiumLineChart
                data={durationWeeks}
                xKey="week"
                lines={[{ key: 'Duration', label: 'Avg duration (min)', color: 'var(--mint-500)' }]}
                title="Session duration"
                subtitle="Average logged duration per week"
                height={240}
                formatValue={(v) => `${Math.round(v)} min`}
                emptyTitle="Not enough durations yet"
                emptyDescription="A trend needs two weeks with a saved session duration."
              />
            </div>

            <CalendarHeatmapPanel days={analytics.heatmap} range={range} />
          </>
        )}

        {/* ── Active Plan ── */}
        {activeAssignment && (
          <button onClick={() => router.push(`/pt-os/workout-plans/${activeAssignment.workout_plan_id}`)}
            className="relative flex w-full items-center justify-between gap-4 overflow-hidden rounded-[20px] px-5 py-4 text-left transition hover:-translate-y-0.5"
            style={{
              background: 'var(--gradient-brand)',
              border: '1px solid rgb(var(--rgb-white) / 0.12)',
              boxShadow: 'var(--shadow-brand)',
            }}>
            <div className="relative flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[12px]"
                style={{ background: 'rgb(var(--rgb-white) / 0.16)', border: '1px solid rgb(var(--rgb-white) / 0.22)' }}>
                <Sparkles size={16} color="#fff" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-[750] text-white">{activeAssignment.plan_name}</p>
                <p className="text-[12px] text-white/75">Active plan &middot; {activeAssignment.progress_pct}% complete</p>
              </div>
            </div>
            <div className="relative w-16 flex-shrink-0 sm:w-28">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div className="h-full rounded-full"
                  style={{ width: `${Math.min(100, activeAssignment.progress_pct)}%`, background: '#fff' }} />
              </div>
            </div>
          </button>
        )}

        {/* ── Exercise progress ── */}
        <div className="rounded-[22px] p-4 sm:p-5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
          <div className="mb-3 flex flex-wrap items-center gap-2.5">
            <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[10px] text-white"
              style={{ background: 'var(--brand)' }}>
              <TrendingUp size={15} />
            </span>
            <h3 className="flex-shrink-0 text-[13.5px] font-[780]" style={{ color: 'var(--text-primary)' }}>Exercise Progress</h3>
            {chartExercise && (
              <span className="ml-auto max-w-full rounded-full px-2.5 py-1 text-[12px] font-[750] leading-snug"
                style={{ background: 'var(--brand-soft)', color: 'var(--text-brand)' }}>
                {chartExercise}
              </span>
            )}
          </div>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {chartChips.map((ex) => {
              const active = chartExercise === ex;
              return (
                <button key={ex} onClick={() => { setChartExercise(ex); setChartTouched(true); setChartSearch(''); }}
                  className="rounded-full px-3 py-1.5 text-[12px] font-[700] transition"
                  style={active
                    ? { background: 'var(--gradient-brand)', color: '#fff', boxShadow: 'var(--shadow-brand)' }
                    : { background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                  {ex}
                </button>
              );
            })}
            <div className="flex items-center gap-1.5">
              <div className="relative">
                <Search size={12} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2"
                  style={{ color: 'var(--text-disabled)' }} />
                <input aria-label="Or search exercise"
                  type="text" value={chartSearch}
                  onChange={(e) => setChartSearch(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') applyChartSearch(); }}
                  className="rounded-full py-1.5 pl-7 pr-3 text-[12px] outline-none"
                  style={{
                    background: 'var(--bg-subtle)', border: '1px solid var(--border)',
                    color: 'var(--text-primary)', width: 160,
                  }}
                />
              </div>
              {chartSearch.trim() && (
                <button type="button" onClick={applyChartSearch}
                  className="rounded-full px-3 py-1.5 text-[12px] font-[700]"
                  style={{ background: 'var(--brand-soft)', color: 'var(--text-brand)' }}>
                  Chart
                </button>
              )}
            </div>
          </div>
          {chartProgress.length === 0 ? (
            <p className="py-8 text-center text-[12.5px]" style={{ color: 'var(--text-disabled)' }}>
              {chartExercise
                ? `No logged sets for ${chartExercise} in this range.`
                : 'Choose an exercise above to chart progress.'}
            </p>
          ) : chartProgress.some((p) => p.best_weight != null) ? (
            <PremiumAreaChart
              data={chartProgress.map((p) => ({ date: fmtDate(dbDay(p.session_date)), 'Est. 1RM': p.est_1rm ?? 0, 'Best Weight': p.best_weight ?? 0 }))}
              xKey="date"
              areas={[
                { key: 'Est. 1RM', label: 'Est. 1RM (kg)', color: 'var(--brand)' },
                { key: 'Best Weight', label: 'Best Weight (kg)', color: 'var(--orange-500)' },
              ]}
              height={220}
              bordered={false}
            />
          ) : chartProgress.some((p) => p.best_distance_m != null) ? (
            // A run has no weight to chart. Distance is the number that
            // answers "am I getting fitter" for it, so the same panel shows it
            // rather than an empty strength chart.
            <PremiumAreaChart
              data={chartProgress.map((p) => ({ date: fmtDate(dbDay(p.session_date)), Distance: Math.round((p.best_distance_m ?? 0) / 100) / 10 }))}
              xKey="date"
              areas={[{ key: 'Distance', label: 'Best distance (km)', color: 'var(--brand)' }]}
              height={220}
              bordered={false}
            />
          ) : (
            <PremiumAreaChart
              data={chartProgress.map((p) => ({ date: fmtDate(dbDay(p.session_date)), Duration: Math.round((p.best_duration_seconds ?? 0) / 60) }))}
              xKey="date"
              areas={[{ key: 'Duration', label: 'Longest effort (min)', color: 'var(--brand)' }]}
              height={220}
              bordered={false}
            />
          )}
        </div>

        {/* ── Pending review ──
            Trainer-written workouts go straight into history; a member's own
            submitted workout waits here until the trainer has seen it. */}
        {pending.length > 0 && (
          <div className="rounded-[22px] p-4 sm:p-5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
            <div className="mb-3 flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-[10px] text-white"
                style={{ background: 'var(--brand)' }}>
                <ClipboardCheck size={15} />
              </span>
              <h3 className="text-[13.5px] font-[780]" style={{ color: 'var(--text-primary)' }}>Pending review</h3>
              <span className="rounded-full px-2 py-0.5 text-[12px] font-[800] tabular-nums"
                style={{ background: 'var(--warning-bg)', color: 'var(--warning-text)' }}>
                {pending.length}
              </span>
            </div>
            <ul>
              {pending.map((p) => (
                <li key={p.id} style={{ borderTop: '1px solid var(--border)' }}>
                  <button type="button"
                    onClick={() => router.push(`/pt-os/clients/${clientId}/workout-log/${p.id}?review=1`)}
                    className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left">
                    <span className="min-w-0">
                      <span className="block text-[13px] font-[750]" style={{ color: 'var(--text-primary)' }}>
                        {fmtDate(dbDay(p.session_date))}
                        {p.program_name ? ` · ${p.program_name}` : ''}
                        {p.workout_day ? ` · ${p.workout_day}` : ''}
                      </span>
                      <span className="mt-0.5 block text-[12px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        {p.exercise_count} exercises · {p.set_count} sets ·{' '}
                        {Math.round(p.volume).toLocaleString('en-IN')} kg
                        {p.duration_minutes ? ` · ${p.duration_minutes} min` : ''}
                      </span>
                    </span>
                    <span className="rounded-[10px] px-3 py-1.5 text-[12px] font-[750]"
                      style={{ background: 'var(--warning-bg)', color: 'var(--warning-text)' }}>
                      Review
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* ── History ── */}
        <div className="rounded-[22px] p-4 sm:p-5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-[10px] text-white"
                style={{ background: 'var(--brand)' }}>
                <History size={15} />
              </span>
              <h3 className="text-[13.5px] font-[780]" style={{ color: 'var(--text-primary)' }}>Session History</h3>
            </div>
            <div className="flex gap-1 rounded-[12px] p-1" style={{ background: 'var(--bg-subtle)' }}>
              {([
                { id: 'list', icon: ListIcon },
                { id: 'calendar', icon: CalendarIcon },
                { id: 'timeline', icon: History },
              ] as const).map(({ id: v, icon: Icon }) => (
                <button key={v} onClick={() => { setView(v); setSelectedDay(null); }}
                  aria-label={`${v} view`} aria-pressed={view === v}
                  className="flex h-10 w-10 items-center justify-center rounded-[10px] transition"
                  style={view === v
                    ? { background: 'var(--gradient-brand)', color: '#fff', boxShadow: 'var(--shadow-brand)' }
                    : { color: 'var(--text-muted)' }}>
                  <Icon size={14} />
                </button>
              ))}
            </div>
          </div>

          {view !== 'calendar' && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-disabled)' }} />
                <input aria-label="Search by date, exercise, notes"
                  type="text" value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-[11px] py-2.5 pl-8 pr-3 text-[12.5px] outline-none transition-colors focus:border-[var(--brand)]"
                  style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
                />
              </div>
              {programs.length > 0 && (
                <FormField label="Filter by program" labelHidden>
                  <SelectInput value={programFilter} onChange={(e) => setProgramFilter(e.target.value)}>
                    <option value="">All programs</option>
                    {programs.map((p) => <option key={p} value={p}>{p}</option>)}
                  </SelectInput>
                </FormField>
              )}
            </div>
          )}

          {view === 'calendar' && (
            <CalendarView
              month={calendarMonth} setMonth={setCalendarMonth}
              sessionsByDay={sessionsByDay} selectedDay={selectedDay} setSelectedDay={setSelectedDay}
            />
          )}

          {view === 'list' && <SessionList sessions={filtered} clientId={clientId} router={router} />}
          {view === 'timeline' && <SessionTimeline sessions={filtered} clientId={clientId} router={router} />}
          {view === 'calendar' && (
            <div className="mt-4">
              <SessionList sessions={calendarList} clientId={clientId} router={router} />
            </div>
          )}
        </div>

      <Dialog open={dayPickerOpen} onOpenChange={setDayPickerOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Log a session for {activeAssignment?.plan_name}</DialogTitle>
          </DialogHeader>
          <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>Which day&apos;s exercises will you log?</p>
          <div className="grid grid-cols-2 gap-2">
            {planDays.map((day) => (
              <button key={day} onClick={() => createSession({ workout_day: day })} disabled={creating}
                className="rounded-[12px] px-3 py-2.5 text-[12.5px] font-[700] transition hover:-translate-y-0.5"
                style={{ background: 'var(--brand-soft)', color: 'var(--text-brand)', border: '1px solid var(--border-2)' }}>
                {day}
              </button>
            ))}
          </div>
          <button onClick={() => createSession({ freestyle: true })} disabled={creating}
            className="w-full rounded-[12px] py-2.5 text-[12.5px] font-[650]" style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
            Or start a freestyle session instead
          </button>
        </DialogContent>
      </Dialog>
      </PageContainer>
    </PullToRefresh>
  );
}

// ── Calendar heatmap ────────────────────────────────────────────────────────
//
// A year of training at a glance. Built from the same week buckets as the
// charts, so a day the heatmap calls trained is a day the session list has.
// Columns are Monday–Sunday, matching weekBuckets, and the padding days of the
// first/last week are rendered but never counted.

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Short month ("Nov") for an ISO day, UTC so the label never shifts a day. */
function monthShort(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
}

function CalendarHeatmapPanel({ days, range }: { days: HeatmapDay[]; range: DateRange }) {
  // Tapping a day reads it out below the grid. The old cells exposed their
  // value only through `title`, which is hover-only — invisible on a phone.
  const [selected, setSelected] = useState<string | null>(null);
  const weeks = useMemo(() => {
    const out: HeatmapDay[][] = [];
    for (let i = 0; i < days.length; i += 7) out.push(days.slice(i, i + 7));
    return out;
  }, [days]);

  const maxVolume = Math.max(0, ...days.map((d) => d.volume));
  const maxSessions = Math.max(0, ...days.map((d) => d.sessions));
  const scale = maxVolume > 0 ? maxVolume : maxSessions;
  const tones = [
    'var(--bg-subtle)',
    'color-mix(in srgb, var(--brand) 14%, transparent)',
    'color-mix(in srgb, var(--brand) 28%, transparent)',
    'color-mix(in srgb, var(--brand) 48%, transparent)',
    'color-mix(in srgb, var(--brand) 72%, transparent)',
    'var(--brand)',
  ];
  const toneFor = (day: HeatmapDay) => {
    if (day.sessions === 0) return 0;
    const ratio = scale > 0 ? (maxVolume > 0 ? day.volume / scale : day.sessions / scale) : 0;
    return Math.max(1, Math.min(5, Math.ceil(ratio * 5)));
  };
  const today = dayKey(new Date());
  const selectedDay = selected ? days.find((d) => d.date === selected && d.in_range) ?? null : null;
  const monthLabels = weeks.map((week, i) => {
    const label = monthShort(week[0].date);
    return i === 0 || label !== monthShort(weeks[i - 1][0].date) ? label : '';
  });
  const dayLabel = (day: HeatmapDay) =>
    `${fmtDate(day.date)}: ${day.sessions} ${day.sessions === 1 ? 'session' : 'sessions'}${day.volume > 0 ? `, ${Math.round(day.volume)} kg` : ''}`;

  return (
    <section
      className="rounded-[22px] p-4 sm:p-5"
      style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}
      aria-label="Training calendar heatmap"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] text-white"
            style={{ background: 'var(--brand)' }}>
            <CalendarIcon size={15} />
          </span>
          <h3 className="text-[13.5px] font-[780]" style={{ color: 'var(--text-primary)' }}>Training Calendar</h3>
        </div>
        <div className="flex items-center gap-1.5 text-[12px] font-[650]" style={{ color: 'var(--text-disabled)' }}>
          Less
          {tones.map((t, i) => (
            <span key={i} className="h-2.5 w-2.5 rounded-[3px]" style={{ background: t, border: '1px solid var(--border)' }} />
          ))}
          More
        </div>
      </div>
      <div className="overflow-x-auto pb-1">
        <div
          className="inline-grid gap-[3px]"
          style={{ gridTemplateColumns: `14px repeat(${weeks.length}, 20px)` }}
        >
          <span />
          {monthLabels.map((label, i) => (
            <span key={i} className="whitespace-nowrap text-[12px] font-[700] leading-tight"
              style={{ color: 'var(--text-disabled)' }}>
              {label}
            </span>
          ))}
          {DAY_LETTERS.map((letter, row) => (
            <Fragment key={row}>
              <span className="flex h-5 items-center text-[12px] font-[700]" style={{ color: 'var(--text-disabled)' }}>
                {letter}
              </span>
              {weeks.map((week) => {
                const day = week[row];
                const tone = toneFor(day);
                const boxStyle = {
                  background: day.in_range ? tones[tone] : 'transparent',
                  border: selected === day.date
                    ? '2px solid var(--brand)'
                    : day.date === today && day.in_range
                      ? '1.5px solid var(--brand)'
                      : '1px solid var(--border)',
                  opacity: day.in_range ? 1 : 0.35,
                };
                if (!day.in_range) {
                  return <span key={day.date} aria-hidden className="h-5 w-5 rounded-[3px]" style={boxStyle} />;
                }
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setSelected(selected === day.date ? null : day.date)}
                    aria-pressed={selected === day.date}
                    aria-label={dayLabel(day)}
                    title={dayLabel(day)}
                    className="h-5 w-5 rounded-[3px]"
                    style={boxStyle}
                  />
                );
              })}
            </Fragment>
          ))}
        </div>
      </div>
      <p className="mt-2 text-[12px]" style={{ color: selectedDay ? 'var(--text-secondary)' : 'var(--text-disabled)' }}>
        {selectedDay
          ? `${fmtDate(selectedDay.date)} · ${selectedDay.sessions} ${selectedDay.sessions === 1 ? 'session' : 'sessions'}${selectedDay.volume > 0 ? ` · ${Math.round(selectedDay.volume).toLocaleString('en-IN')} kg` : ''}`
          : `${fmtDate(range.from)} → ${fmtDate(range.to)} · ${days.filter((d) => d.in_range).length} days · tap a day for detail`}
      </p>
    </section>
  );
}

function SessionList({ sessions, clientId, router }: { sessions: WorkoutSession[]; clientId: string; router: ReturnType<typeof useRouter> }) {
  if (sessions.length === 0) {
    return <p className="py-10 text-center text-[13px] font-[600]" style={{ color: 'var(--text-disabled)' }}>No sessions found.</p>;
  }
  return (
    <div className="space-y-2">
      {sessions.map((s) => {
        const style = statusStyle(s.status);
        const noWork = isEmptyCompletedSession(s);
        const program = [s.program_name || 'Freestyle session', s.workout_day].filter(Boolean).join(' · ');
        const facts = [
          s.duration_minutes ? `${s.duration_minutes} min` : '',
          s.exercise_count != null ? `${s.exercise_count} ex` : '',
          s.completed_set_count != null ? `${s.completed_set_count} sets` : '',
        ].filter(Boolean).join(' · ');
        return (
          <button key={s.id} onClick={() => router.push(`/pt-os/clients/${clientId}/workout-log/${s.id}`)}
            className="group flex w-full items-center gap-3 rounded-[16px] p-3.5 text-left transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)]"
            style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[13.5px] font-[750]" style={{ color: 'var(--text-primary)' }}>{fmtDate(dbDay(s.session_date))}</p>
                <span className="rounded-full px-2 py-0.5 text-[12px] font-[700]" style={{ background: style.bg, color: style.color }}>{style.label}</span>
                {noWork && (
                  <span className="rounded-full px-2 py-0.5 text-[12px] font-[700]"
                    style={{ background: 'var(--warning-bg)', color: 'var(--warning-text)' }}>
                    No work logged
                  </span>
                )}
              </div>
              <p className="mt-1 text-[12px] font-[600]" style={{ color: 'var(--text-secondary)' }}>{program}</p>
              {facts && <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>{facts}</p>}
            </div>
            <ChevronRight size={15} className="flex-shrink-0 opacity-40 transition-opacity group-hover:opacity-100" style={{ color: 'var(--text-disabled)' }} />
          </button>
        );
      })}
    </div>
  );
}

function SessionTimeline({ sessions, clientId, router }: { sessions: WorkoutSession[]; clientId: string; router: ReturnType<typeof useRouter> }) {
  if (sessions.length === 0) {
    return <p className="py-10 text-center text-[13px] font-[600]" style={{ color: 'var(--text-disabled)' }}>No sessions found.</p>;
  }
  return (
    <div className="relative space-y-4 pl-6">
      <div className="absolute left-[9px] top-1 bottom-1 w-px" style={{ background: 'var(--border)' }} />
      {sessions.map((s) => {
        const style = statusStyle(s.status);
        return (
          <div key={s.id} className="relative">
            <span className="absolute -left-6 top-1 flex h-4.5 w-4.5 items-center justify-center rounded-full"
              style={{ background: s.status === 'completed' ? 'var(--success)' : s.status === 'abandoned' ? 'var(--text-disabled)' : 'var(--warning)', width: 18, height: 18 }}>
              {s.status === 'completed' ? <CheckCircle2 size={11} color="#fff" /> : <Clock size={10} color="#fff" />}
            </span>
            <button onClick={() => router.push(`/pt-os/clients/${clientId}/workout-log/${s.id}`)}
              className="flex w-full flex-col items-start rounded-[14px] px-3.5 py-2.5 text-left transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)]"
              style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
              <p className="text-[12.5px] font-[750]" style={{ color: 'var(--text-primary)' }}>{fmtDate(dbDay(s.session_date))}</p>
              <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                {[s.program_name || 'Freestyle session', s.workout_day].filter(Boolean).join(' · ')}
                {s.completed_set_count != null ? ` · ${s.completed_set_count} sets` : ''}
                {s.duration_minutes ? ` · ${s.duration_minutes} min` : ''}
                {isEmptyCompletedSession(s) ? ' · No work logged' : ''}
              </p>
            </button>
          </div>
        );
      })}
    </div>
  );
}

function CalendarView({
  month, setMonth, sessionsByDay, selectedDay, setSelectedDay,
}: {
  month: Date;
  setMonth: (d: Date) => void;
  sessionsByDay: Map<string, WorkoutSession[]>;
  selectedDay: string | null;
  setSelectedDay: (d: string | null) => void;
}) {
  const year = month.getFullYear();
  const monthIdx = month.getMonth();
  const firstDay = new Date(year, monthIdx, 1);
  const startWeekday = firstDay.getDay();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const todayKey = dayKey(new Date());

  const cells: (string | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button onClick={() => setMonth(new Date(year, monthIdx - 1, 1))} aria-label="Previous month"
          className="flex h-11 w-11 items-center justify-center rounded-[11px] transition hover:opacity-80"
          style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
          <ChevronLeft size={14} />
        </button>
        <p className="text-[13px] font-[780]" style={{ color: 'var(--text-primary)' }}>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</p>
        <button onClick={() => setMonth(new Date(year, monthIdx + 1, 1))} aria-label="Next month"
          className="flex h-11 w-11 items-center justify-center rounded-[11px] transition hover:opacity-80"
          style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
          <ChevronRight size={14} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <p key={i} className="text-[12px] font-[700]" style={{ color: 'var(--text-disabled)' }}>{d}</p>
        ))}
        {cells.map((key, i) => {
          if (!key) return <div key={i} />;
          const has = sessionsByDay.has(key);
          const isToday = key === todayKey;
          const isSelected = key === selectedDay;
          return (
            <button
              key={i}
              onClick={() => setSelectedDay(isSelected ? null : key)}
              className="flex h-11 flex-col items-center justify-center rounded-[11px] text-[12px] font-[650] transition"
              style={{
                background: isSelected
                  ? 'var(--gradient-brand)'
                  : has ? 'var(--brand-soft)' : 'transparent',
                color: isSelected ? '#fff' : has ? 'var(--text-brand)' : 'var(--text-secondary)',
                border: isToday && !isSelected ? '1.5px solid var(--brand)' : '1px solid transparent',
                boxShadow: isSelected ? 'var(--shadow-brand)' : undefined,
              }}
            >
              {Number(key.slice(-2))}
              {has && <span className="mt-0.5 h-1 w-1 rounded-full" style={{ background: isSelected ? '#fff' : 'var(--brand)' }} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
