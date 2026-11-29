'use client';

import React, { Suspense, useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { m, AnimatePresence } from 'framer-motion';
import {
  Dumbbell, Plus, Search, User, FileText, LayoutGrid, List,
  Users, Trophy, CalendarDays, Sparkles, X, ShieldAlert, Loader2, Check,
} from 'lucide-react';
import Guard from '@/components/Guard';
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, PageActions, PageContainer, PageHero } from '@/components/ui';
import { api } from '@/lib/api';
import type { WorkoutPlan, LibraryExercise, TrainingBrief, WorkoutPlanAssignment } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { assignWorkoutPlan } from '@/lib/workoutAssign';
import { AnimatedCounter } from '@/components/fitness/AnimatedCounter';
import { WorkoutPlanCard } from '@/components/fitness/WorkoutPlanCard';
import { ExerciseCard } from '@/components/fitness/ExerciseCard';
import { AiCoachPanel } from '@/components/fitness/AiCoachPanel';
import TrainingBriefPanel from '@/components/pt-os/TrainingBriefPanel';
import { errorMessage } from '@/lib/forms/errors';

interface ClientOption { id: string; name: string; }

/** The one accent this page uses. Six rotating card gradients were six
 *  different meanings for a colour that never meant anything. */
const ACCENT = '#A33757';

/**
 * Which week of a programme a client is actually in.
 *
 * Derived from the assignment's own start date, so it is a measured fact
 * rather than a guess: no start date, a date the parser cannot read, or a
 * programme that has not begun yet all return null and the card simply omits
 * the counter. Clamped to the plan's length so a client six months into a
 * four-week block reads "Week 4 / 4" rather than "Week 27 / 4".
 */
function currentWeekOf(startDate: string | null | undefined, durationWeeks: number): number | null {
  if (!startDate || !durationWeeks) return null;
  const start = new Date(startDate);
  if (Number.isNaN(start.getTime())) return null;
  const days = Math.floor((Date.now() - start.getTime()) / 86_400_000);
  if (days < 0) return null;
  return Math.min(durationWeeks, Math.floor(days / 7) + 1);
}

/**
 * Weeks since an assignment started, NOT held to the plan's length — what
 * currentWeekOf deliberately clamps. Null without a readable start date.
 */
function weeksSince(startDate: string | null | undefined): number | null {
  if (!startDate) return null;
  const start = new Date(startDate);
  if (Number.isNaN(start.getTime())) return null;
  const days = Math.floor((Date.now() - start.getTime()) / 86_400_000);
  return days < 0 ? null : Math.floor(days / 7) + 1;
}

/**
 * An assigned client whose package is live. Missing status reads as live.
 * Frozen and not-yet-enrolled clients are not training either, so they stay
 * out of the studio's numbers too — only the card's wording differs.
 */
const isLiveClient = (a: { client_status?: string | null }) => (a.client_status ?? 'active') === 'active';

/**
 * What to flag on a plan card about the assignment it shows (training audit
 * T-6). The clamped "Week 4 / 4" hid a block in its seventh week, and an
 * expired client's programme read as running.
 */
function assignmentNote(a: { client_status?: string | null; start_date?: string | null } | undefined, durationWeeks: number): string | null {
  if (!a) return null;
  if (!isLiveClient(a)) {
    // Named by the client's actual state — the roster's own words for them.
    // Every non-active client used to read "expired", which sent a trainer to
    // re-assign a programme for a client who was only frozen.
    switch (a.client_status) {
      case 'expired': return "Client's package has expired";
      case 'frozen':  return 'Client is frozen';
      case 'pending': return 'Client is not enrolled yet';
      default:        return `Client is ${String(a.client_status).replace(/_/g, ' ')}`;
    }
  }
  const wk = weeksSince(a.start_date);
  if (wk != null && durationWeeks > 0 && wk > durationWeeks) {
    const over = wk - durationWeeks;
    return `Finished ${over} week${over === 1 ? '' : 's'} ago — re-assign to run it again`;
  }
  return null;
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.05 } },
};
const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] as const } },
};

export default function WorkoutPlansPage() {
  return (
    <Guard role="trainer">
      <Suspense fallback={<div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}><Loader2 size={22} className="animate-spin" /></div>}>
        <Inner />
      </Suspense>
    </Guard>
  );
}

function Inner() {
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const presetClientId = searchParams.get('client_id');

  const openCreate = useCallback(() => {
    router.push(presetClientId
      ? `/pt-os/workout-plans/new?client_id=${encodeURIComponent(presetClientId)}`
      : '/pt-os/workout-plans/new');
  }, [router, presetClientId]);

  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [activeBodyPart, setActiveBodyPart] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  // The library holds 890 exercises; a page holds 50. `exercises` is one page,
  // so it can never be the count — the card showed 50 for every studio no
  // matter how large its library was. The API has always returned the real
  // total beside the rows; nothing read it.
  const [exerciseTotal, setExerciseTotal] = useState(0);
  const [exercises, setExercises] = useState<LibraryExercise[]>([]);
  const [bodyParts, setBodyParts] = useState<string[]>([]);
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [assignPlan, setAssignPlan] = useState<WorkoutPlan | null>(null);
  // Archived plans are hidden by default. The switch exists because the only
  // route back from an archive is a list that can show one.
  const [showArchived, setShowArchived] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  // Arriving with ?client_id= is the client profile's "Workout Plans" button:
  // somebody has opened ONE client meaning to design for them.
  //
  // With a client in scope the brief is the landing tab: it is the thing you
  // came to read before designing anything, and burying it behind a tap makes
  // it as unread as the six screens it replaces.
  const [activeTab, setActiveTab] = useState<'brief' | 'plans' | 'library' | 'ai'>(
    presetClientId ? 'brief' : 'plans',
  );
  /** Filled by the brief panel, so the hero can name the client it describes. */
  const [briefClient, setBriefClient] = useState<TrainingBrief['client'] | null>(null);
  const [briefCompleteness, setBriefCompleteness] = useState(0);
  const [aiPanelOpen, setAiPanelOpen] = useState(false);

  // ── Plan Builder state ──

  // Server-side search, debounced. The old filter ran over the 50 rows the
  // first page happened to contain, so typing "romanian" found nothing unless
  // a Romanian deadlift was in that page — the exercise existed and the tab
  // said it did not.
  useEffect(() => {
    const term = searchQuery.trim();
    // The body-region chip is a SERVER filter, like the search: filtering the
    // fifty rows already on screen hid most of the library. The request is
    // cancelled on the next keystroke or chip so a slow answer for an old
    // filter cannot land after a fast one for the current filter.
    let cancelled = false;
    const t = setTimeout(() => {
      api.exercises.list({
        ...(term ? { q: term } : {}),
        ...(activeBodyPart !== 'All' ? { body_region: activeBodyPart } : {}),
      })
        .then((r) => {
          if (cancelled) return;
          setExercises(r.exercises || []);
          setExerciseTotal(r.total ?? (r.exercises || []).length);
        })
        .catch(() => { /* keep what is on screen rather than blanking it */ });
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [searchQuery, activeBodyPart]);

  const fetchData = useCallback(async () => {
    setDataLoading(true);
    try {
      const [exRes, metaRes, plRes, clRes] = await Promise.all([
        api.exercises.list(),
        api.exercises.meta(),
        api.workouts.plans.list({
          ...(presetClientId ? { client_id: presetClientId } : {}),
          ...(showArchived ? { include_archived: 1 } : {}),
        }),
        api.pt.clients(),
      ]);
      // /api/exercises returns a paged envelope, and its filter facets are
      // muscle regions rather than the old free-text body_part strings.
      setExercises(exRes.exercises || []);
      setExerciseTotal(exRes.total ?? (exRes.exercises || []).length);
      setBodyParts(Object.keys(metaRes.muscles_by_region || {}));
      setPlans(Array.isArray(plRes) ? plRes : []);
      const clientArr = Array.isArray(clRes?.data) ? clRes.data : [];
      setClients((clientArr as Record<string, unknown>[]).map((c) => ({ id: String(c.id), name: String(c.name ?? '') })));
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to load data'));
    } finally { setDataLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetClientId, showArchived]);

  useEffect(() => { fetchData(); }, [fetchData]);

  /** Assign a plan. The backend screening gate hard-blocks only clients
   *  whose PAR-Q explicitly flags them as medically blocked; missing
   *  paperwork assigns fine and comes back as screening_warnings, which we
   *  surface as a nudge with a direct link to start the PAR-Q. Shared with
   *  New Programme's own assign-on-create call — see workoutAssign.ts for
   *  why that sharing matters. */
  const assignPlanToClient = useCallback(
    (plan: WorkoutPlan, client: ClientOption) =>
      assignWorkoutPlan(plan, client, toast, (path) => router.push(path)),
    [toast, router],
  );

  /**
   * Assign to several clients at once.
   *
   * One request per client rather than a new batch endpoint: the assign route
   * is transactional and retires each client's previous plan, so batching them
   * would mean rewriting that transaction. Results are reported per client and
   * the list refreshes once.
   */
  const handleAssignMany = useCallback(async (selected: ClientOption[]) => {
    if (!assignPlan) return;
    const results = await Promise.all(selected.map((c) => assignPlanToClient(assignPlan, c)));
    const ok = results.filter(Boolean).length;
    if (ok > 0) fetchData();
    if (ok === selected.length) setAssignPlan(null);
  }, [assignPlan, assignPlanToClient, fetchData]);

  const handleDuplicatePlan = useCallback(async (plan: WorkoutPlan) => {
    try {
      const res = await api.workouts.plans.duplicate(plan.id);
      toast.success(`Duplicated as "${res.plan.name}" — assign it when ready.`);
      fetchData();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not duplicate plan.'));
    }
  }, [toast, fetchData]);

  const handleArchivePlan = useCallback(async (plan: WorkoutPlan) => {
    if (!window.confirm(`Archive "${plan.name}"? It keeps its exercises and history, and can be restored.`)) return;
    try {
      await api.workouts.plans.archive(plan.id);
      toast.success('Plan archived.');
      fetchData();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not archive plan.'));
    }
  }, [toast, fetchData]);

  const handleRestorePlan = useCallback(async (plan: WorkoutPlan) => {
    try {
      await api.workouts.plans.unarchive(plan.id);
      toast.success('Plan restored.');
      fetchData();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not restore plan.'));
    }
  }, [toast, fetchData]);

  const handleDeletePlan = useCallback(async (plan: WorkoutPlan) => {
    if (!window.confirm(`Delete "${plan.name}"? This cannot be undone.`)) return;
    try {
      await api.workouts.plans.delete(plan.id);
      toast.success('Plan deleted.');
      fetchData();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not delete plan.'));
    }
  }, [toast, fetchData]);

  const filteredExercises = exercises.filter((ex) => {
    // The region is filtered server-side now. This only hides the previous
    // filter's rows during the 250ms before the new page arrives, so the
    // heading never sits above exercises from another body region.
    if (activeBodyPart !== 'All' && (ex.body_region ?? ex.body_part) !== activeBodyPart) return false;
    return true;
  });

  /**
   * The assignment covering each plan, by plan id.
   *
   * A plan can legitimately have several — reassigned after a break, or two
   * clients on the same template. The card shows one name, so this keeps the
   * most recently started, which is the one a trainer means by "who is on
   * this". `assignmentCount` is what the card would need to say "and 2 more";
   * for now the extra rows still count toward the KPIs below.
   */
  const assignmentByPlan = React.useMemo(() => {
    const map = new Map<string, WorkoutPlanAssignment>();
    for (const p of plans) {
      for (const a of p.assignments ?? []) {
        const prev = map.get(p.id);
        if (!prev || (a.start_date ?? '') > (prev.start_date ?? '')) map.set(p.id, a);
      }
    }
    return map;
  }, [plans]);

  /** Every enrolment on screen, flattened — the basis of the two people KPIs. */
  // Clients whose package is live only (training audit T-6): an expired
  // client's programme stays visible on its card, flagged, but it is not load
  // the trainer is delivering — it made "Assigned Clients" 4 for 3 people and
  // doubled "Sessions / Week".
  const roster = React.useMemo(
    () => plans.flatMap((p) => (p.assignments ?? []).filter(isLiveClient)),
    [plans],
  );

  const clientNameById = React.useMemo(
    () => new Map(clients.map((c) => [c.id, c.name])),
    [clients],
  );

  /**
   * The four numbers a trainer actually manages by.
   *
   * Each is either measured or an em dash — never a zero standing in for
   * "we could not read that". Active Plans and Avg Completion come from the
   * plans themselves; the two that describe people come from assignments,
   * so they go unknown together when that read fails.
   */
  const activePlans = plans.filter((p) => p.is_active !== false).length;

  /**
   * Averaged across the people training, not across the plans.
   *
   * Dividing by plans folds every unassigned draft in as a zero, so the
   * studio's completion fell every time a trainer started writing something.
   */
  const avgProgress = roster.length
    ? Math.round(roster.reduce((sum, a) => sum + (Number(a.progress_pct) || 0), 0) / roster.length)
    : 0;

  /** People, not enrolments: one client on three programmes is one client. */
  const assignedClients = React.useMemo(
    () => new Set(roster.map((a) => a.client_id)).size,
    [roster],
  );

  /**
   * Sessions a week — the load the trainer has to actually deliver.
   *
   * Multiplied by the roster rather than summed over plans: two clients on
   * one 3x/week programme is six sessions to run, not three. One meaning in
   * both modes now, so the label no longer has to change with the mode.
   */
  const sessionsPerWeek = React.useMemo(
    () => plans.reduce(
      (sum, p) => sum + (p.assignments ?? []).filter(isLiveClient).length * (Number(p.sessions_per_week) || 0),
      0,
    ),
    [plans],
  );

  return (
    <div style={{ minHeight: '100%', position: 'relative' }}>
      <PageContainer>
        {/* ── Hero ──
            The shared arrival slab: the page's name, its icon and the one
            control that belongs to it. The page's actions sit in the row
            below, like every other page. It used to carry its own emerald
            aurora, which made this the one page whose header was a different
            object from every other page's. */}
        <PageHero
          icon={<Dumbbell size={20} />}
          title={briefClient?.name ?? 'Workout Plans'}
        >
          {/* View toggle — compact, and only where a grid exists to toggle.
              A layout control, not a call to action, so it stays on the hero. */}
          <div className="flex justify-end">
            <div
              className="flex shrink-0 gap-0.5 rounded-full p-1"
              style={{ background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.22)' }}
            >
              {(['grid', 'list'] as const).map((v) => (
                <button key={v} type="button" onClick={() => setView(v)}
                  aria-pressed={view === v}
                  aria-label={v === 'grid' ? 'Grid view' : 'List view'}
                  className="flex h-11 w-11 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                  style={{
                    background: view === v ? '#FFFFFF' : 'transparent',
                    color: view === v ? '#047857' : 'rgba(255,255,255,0.72)',
                  }}>
                  {v === 'grid' ? <LayoutGrid size={16} /> : <List size={16} />}
                </button>
              ))}
            </div>
          </div>
        </PageHero>
        <PageActions>
          <Button onClick={openCreate} iconLeft={<Plus size={18} />}>
            New Plan
          </Button>
          {/* AI, at the weight it deserves: a quiet secondary beside the
              primary, replacing the 52px floating button that used to sit on
              top of the plan cards. */}
          <Button
            variant="secondary"
            onClick={() => setAiPanelOpen(true)}
            aria-label="Open AI Assist"
            iconLeft={<Sparkles size={17} />}
          >
            AI Assist
          </Button>
        </PageActions>

        {/* ── KPI cards ──
            Out of the hero and onto the page, as cards like every other KPI
            row in the app. Inside a tinted gradient panel they were tiles on a
            tile. */}
        {/* ── KPIs ──
            Deliberately lighter than a plan card: no spotlight, no tinted
            icon chip, no per-metric colour. A hairline, a small grey label
            and one large number, so the row reads as context above the
            content rather than competing with it.

            A metric that could not be read still shows an em dash rather
            than a zero, which would be a claim about the studio rather than
            about the request. */}
        <m.div variants={containerVariants} initial="hidden" animate="visible"
          className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {(presetClientId
              ? [
                { label: 'Their Plans', value: plans.length as number | null, icon: <FileText size={13} /> },
                { label: 'Brief Complete', value: briefClient ? briefCompleteness : null, icon: <Trophy size={13} />, suffix: '%' },
                { label: 'Avg Completion', value: avgProgress, icon: <Trophy size={13} />, suffix: '%' },
                { label: 'Sessions / Week', value: sessionsPerWeek, icon: <CalendarDays size={13} /> },
              ]
              : [
                { label: 'Active Plans', value: activePlans as number | null, icon: <FileText size={13} /> },
                // "Assigned Clients" is sayable now: the plans endpoint
                // returns each plan's roster, already narrowed server-side to
                // this caller's studio and, for a trainer, their own clients.
                // It used to read "Clients" and count the whole roster,
                // because assignments could not be read without a client_id.
                { label: 'Assigned Clients', value: assignedClients, icon: <Users size={13} /> },
                { label: 'Avg Completion', value: avgProgress, icon: <Trophy size={13} />, suffix: '%' },
                { label: 'Sessions / Week', value: sessionsPerWeek, icon: <CalendarDays size={13} /> },
              ]
            ).map((s) => (
              <m.div key={s.label} variants={itemVariants}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                // Same treatment on all four, never a per-metric colour — the
                // row stays context, it just answers "is this interactive"
                // now, which a flat hairline card did not.
                className="rounded-[14px] px-3.5 py-3 transition-shadow hover:shadow-[0_10px_24px_-10px_rgba(15,23,42,0.14)]"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                <div className="flex items-center gap-1.5">
                  <span style={{ color: 'var(--text-disabled)' }}>{s.icon}</span>
                  <span
                    className="truncate text-[10.5px] font-[700] uppercase"
                    style={{ color: 'var(--text-muted)', letterSpacing: '0.07em' }}
                  >
                    {s.label}
                  </span>
                </div>
                <div
                  className="mt-1.5 text-[24px] font-[800] tabular-nums sm:text-[26px]"
                  style={{ color: 'var(--text-primary)', letterSpacing: '-0.03em', lineHeight: 1.1 }}
                >
                  {dataLoading || s.value === null
                    ? <span style={{ color: 'var(--text-disabled)' }}>—</span>
                    : <AnimatedCounter value={s.value} suffix={s.suffix} />}
                </div>
              </m.div>
            ))}
        </m.div>

        {/* ── Tabs ──
            The old row was `overflow-x-auto` with `flexShrink: 0` tabs, so on
            a 390px phone "AI Suggestions" sat off the right edge with nothing
            to indicate it was there — the reported cut-off. These share the
            width instead: each tab is `flex-1` over a `min-w-0` basis, so
            three (or four, with a client in scope) always fit and the row can
            never overflow. Labels are short enough not to need truncating at
            that width, and the count moves under the label on the narrowest
            screens rather than pushing the text out. */}
        <div
          className="flex gap-0.5 rounded-[12px] p-1"
          style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
          role="tablist"
          aria-label="Workout plans sections"
        >
          {[
            // Only with a client in scope — there is no brief for "the studio".
            ...(presetClientId ? [{ key: 'brief', label: 'Brief' }] : []),
            { key: 'plans', label: 'Plans', count: plans.length },
            { key: 'library', label: 'Exercises', count: exerciseTotal },
            { key: 'ai', label: 'AI Assistant' },
          ].map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key as typeof activeTab)}
                className="flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[9px] px-1.5 transition-colors"
                style={{
                  // 44px explicitly, not padding: globals.css sets the root
                  // font size to 14px, so a rem-expressed "44px" measures 38.
                  minHeight: 44,
                  border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                  fontSize: 12.5, fontWeight: 700,
                  background: active ? 'var(--bg-card)' : 'transparent',
                  color: active ? ACCENT : 'var(--text-muted)',
                  boxShadow: active ? '0 1px 3px rgba(15,23,42,0.10)' : 'none',
                }}>
                <span className="truncate">{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className="shrink-0 text-[11px] font-[700] tabular-nums"
                    style={{ color: active ? ACCENT : 'var(--text-disabled)', opacity: active ? 0.75 : 1 }}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          {/* ── Plans Tab ── */}
          {/* ── Client brief ──
              The reason this page exists when you arrive from a client. Every
              input a programme needs, assembled from assessments that were
              already taken and until now only readable one screen at a time. */}
          {activeTab === 'brief' && presetClientId && (
            <TrainingBriefPanel clientId={presetClientId} onLoaded={(b) => { setBriefClient(b.client); setBriefCompleteness(b.completeness_pct); }} />
          )}

          {activeTab === 'plans' && (
            <m.div key="plans" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <div className="mb-3 flex justify-end">
                <Button
                  variant={showArchived ? 'secondary' : 'ghost'}
                  size="md"
                  className="min-h-[44px]"
                  aria-pressed={showArchived}
                  onClick={() => setShowArchived((v) => !v)}
                >
                  Show archived
                </Button>
              </div>
              {dataLoading ? (
                <div style={{ display: 'grid', gridTemplateColumns: view === 'grid' ? 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))' : '1fr', gap: 12 }}>
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="animate-shimmer" style={{ height: 180, borderRadius: 16, border: '1px solid var(--border)' }} />
                  ))}
                </div>
              ) : plans.length === 0 ? (
                <div className="flex flex-col items-center px-5 py-14 text-center">
                  <span
                    className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-[15px] text-white"
                    style={{ background: 'linear-gradient(135deg, #A33757, #852E4E)', boxShadow: '0 6px 16px -4px rgba(163,55,87,0.40)' }}
                  >
                    <Dumbbell size={22} />
                  </span>
                  <p className="text-[15px] font-[750]" style={{ color: 'var(--text-primary)' }}>
                    No workout plans yet
                  </p>
                  <p className="mt-1 max-w-[34ch] text-[12.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    Build a programme from scratch, or let AI draft one from a client&apos;s brief.
                  </p>
                  <button
                    type="button"
                    onClick={openCreate}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-[11px] px-4 text-[13px] font-[700] text-white transition-transform active:scale-[0.98]"
                    style={{ background: 'linear-gradient(135deg, #A33757, #FB9590)', minHeight: 44, boxShadow: '0 3px 12px -2px rgba(163,55,87,0.40)' }}
                  >
                    <Plus size={15} /> New Plan
                  </button>
                </div>
              ) : (
                <m.div variants={containerVariants} initial="hidden" animate="visible"
                  style={{ display: 'grid', gridTemplateColumns: view === 'grid' ? 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))' : '1fr', gap: 12 }}>
                  {plans.map((plan) => {
                    const assignment = assignmentByPlan.get(plan.id);
                    // Opening a card shows the programme; editing it opens the
                    // builder. Both address the plan, whether or not a client
                    // is in scope: the builder used to have a second URL under
                    // /pt-os/clients/[id]/training/builder, and which one you
                    // arrived through changed nothing about what you could do
                    // when you got there.
                    const builderHref = `/pt-os/workout-plans/${plan.id}`;
                    const editHref = `/pt-os/workout-plans/${plan.id}/builder`;
                    return (
                      <m.div key={plan.id} variants={itemVariants}>
                        <WorkoutPlanCard
                          name={plan.name}
                          // Read rather than trusted. NOT NULL in the schema
                          // today, but a plan from an older migration or an
                          // import can arrive without it, and `null.replace`
                          // here throws during render — taking the whole
                          // /pt-os segment to its error boundary rather than
                          // dropping one card.
                          goal={plan.goal ? plan.goal.replace(/_/g, ' ') : undefined}
                          prescription={[
                            plan.duration_weeks ? `${plan.duration_weeks} week${plan.duration_weeks === 1 ? '' : 's'}` : null,
                            plan.sessions_per_week ? `${plan.sessions_per_week} session${plan.sessions_per_week === 1 ? '' : 's'}/week` : null,
                          ].filter(Boolean).join(' · ') || undefined}
                          exerciseCount={plan.exercise_count}
                          // The assigned client's own progress when there is
                          // one, since that is the number the week counter
                          // beside it describes; the plan's own otherwise.
                          progress={assignment?.progress_pct ?? plan.progress}
                          clientName={assignment?.client_name ?? null}
                          currentWeek={currentWeekOf(assignment?.start_date, plan.duration_weeks)}
                          durationWeeks={plan.duration_weeks}
                          note={assignmentNote(assignment, plan.duration_weeks)}
                          compact={view === 'list'}
                          onOpen={() => router.push(builderHref)}
                          onEdit={() => router.push(editHref)}
                          onAssign={() => setAssignPlan(plan)}
                          onDuplicate={() => handleDuplicatePlan(plan)}
                          onDelete={() => handleDeletePlan(plan)}
                          archived={plan.is_active === false}
                          onArchive={plan.is_active === false ? undefined : () => handleArchivePlan(plan)}
                          onRestore={plan.is_active === false ? () => handleRestorePlan(plan) : undefined}
                          onAddExercises={() => router.push(editHref)}
                        />
                      </m.div>
                    );
                  })}
                </m.div>
              )}
            </m.div>
          )}

          {/* ── Library Tab ── */}
          {activeTab === 'library' && (
            <m.div key="library" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              {/* Filter bar — search goes full-width above the chips on mobile */}
              <div className="mb-4 flex flex-col gap-3">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-subtle)', borderRadius: 8, padding: '8px 12px', border: '1px solid var(--border)' }}>
                  <Search size={13} color="var(--text-disabled)" />
                  <input aria-label="Search exercises" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                    style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', color: 'var(--text-primary)', fontSize: 13, fontWeight: 500 }} />
                  {searchQuery && <button onClick={() => setSearchQuery('')} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text-disabled)', padding: 0, display: 'flex' }}><X size={13} /></button>}
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
                  {(['All', ...bodyParts.slice(0, 12)]).map((bp) => (
                    <button key={bp}
                      onClick={() => setActiveBodyPart(bp)}
                      style={{ flexShrink: 0, whiteSpace: 'nowrap', padding: '5px 14px', borderRadius: 20, border: '1px solid', cursor: 'pointer', fontSize: 11, fontWeight: 700, fontFamily: 'inherit', textTransform: 'capitalize', transition: 'all 0.18s', background: activeBodyPart === bp ? 'rgba(163,55,87,0.1)' : 'transparent', color: activeBodyPart === bp ? '#852E4E' : 'var(--text-muted)', borderColor: activeBodyPart === bp ? 'rgba(163,55,87,0.3)' : 'var(--border)' }}>
                      {bp}
                    </button>
                  ))}
                </div>
              </div>

              {dataLoading ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="animate-shimmer" style={{ height: 220, borderRadius: 16, border: '1px solid var(--border)' }} />
                  ))}
                </div>
              ) : (
                <m.div variants={containerVariants} initial="hidden" animate="visible"
                  className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {filteredExercises.slice(0, 24).map((ex) => (
                    <m.div key={ex.id} variants={itemVariants}>
                      <ExerciseCard
                        id={ex.id}
                        name={ex.name}
                        muscleGroup={ex.muscle_group}
                        equipment={ex.equipment ?? undefined}
                        difficulty={ex.difficulty}
                        gifUrl={ex.gif_url ?? undefined}
                        setsDefault={ex.sets_default ?? undefined}
                        repsDefault={ex.reps_default ?? undefined}
                        restSeconds={ex.rest_seconds ?? undefined}
                      />
                    </m.div>
                  ))}
                  {filteredExercises.length === 0 && (
                    <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '48px 20px', color: 'var(--text-muted)', fontSize: 13 }}>
                      No exercises found matching your filters.
                    </div>
                  )}
                </m.div>
              )}
              {!dataLoading && (
                <div className="mt-4 flex justify-end">
                  <Link href="/pt-os/exercise-library"
                    className="text-[12.5px] font-[700] hover:underline" style={{ color: ACCENT }}>
                    {exerciseTotal > 0
                      ? `View all ${exerciseTotal.toLocaleString()} in Exercise Library`
                      : 'Browse the Exercise Library'} →
                  </Link>
                </div>
              )}
            </m.div>
          )}

          {/* ── AI Tab ── */}
          {activeTab === 'ai' && (
            <m.div key="ai" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <div className="mx-auto max-w-[640px] px-1 py-6 text-center sm:py-8">
                <span
                  className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-[18px] text-white"
                  style={{ background: 'linear-gradient(135deg, #A33757, #852E4E)', boxShadow: '0 6px 18px -4px rgba(163,55,87,0.45)' }}
                >
                  <Sparkles size={24} />
                </span>
                <h2 className="text-[18px] font-[750]" style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                  AI Workout Coach
                </h2>
                <button onClick={() => setAiPanelOpen(true)}
                  className="mt-5 inline-flex items-center gap-2 rounded-[12px] px-5 text-[13.5px] font-[700] text-white transition-transform active:scale-[0.98]"
                  style={{ background: 'linear-gradient(135deg, #A33757, #FB9590)', minHeight: 44, boxShadow: '0 4px 16px -3px rgba(163,55,87,0.45)' }}>
                  <Sparkles size={15} /> Open AI Coach
                </button>

                <div className="mt-7 grid grid-cols-1 gap-2.5 text-left sm:grid-cols-3">
                  {[
                    { title: 'Personalised plans', desc: 'Built around age, weight, goal and experience.' },
                    { title: 'Weekly schedule', desc: 'A day-by-day split with exercises already chosen.' },
                    { title: 'Progression notes', desc: 'How to load the programme week over week.' },
                  ].map((f) => (
                    <div key={f.title}
                      className="rounded-[14px] p-3.5 transition-shadow hover:shadow-[0_10px_24px_-10px_rgba(15,23,42,0.14)]"
                      style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                      <h4 className="text-[12.5px] font-[700]" style={{ color: 'var(--text-primary)' }}>{f.title}</h4>
                      <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>{f.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </PageContainer>

      {/* The floating AI button is gone. It was a fixed 52px disc pinned above
          the bottom nav, which put it directly over the last plan card's
          action row — covering the controls a trainer actually presses, on
          the one viewport where they are hardest to hit. AI is now the
          "AI Assist" button in the header and the AI Assistant tab, both of
          which open this same panel. */}

      {/* ── AI Coach Panel ── */}
      <AnimatePresence>
        {aiPanelOpen && (
          <>
            <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.25)', zIndex: 8999 }}
              onClick={() => setAiPanelOpen(false)} />
            <AiCoachPanel type="workout" onClose={() => setAiPanelOpen(false)} />
          </>
        )}
      </AnimatePresence>

      <AssignClientModal
        plan={assignPlan}
        onClose={() => setAssignPlan(null)}
        onAssign={handleAssignMany}
      />

    </div>
  );
}

/* ── Assign-to-client modal — PAR-Q gate pre-check happens on selection ── */
function AssignClientModal({
  plan, onClose, onAssign,
}: {
  plan: WorkoutPlan | null;
  onClose: () => void;
  onAssign: (clients: ClientOption[]) => Promise<void>;
}) {
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    if (!plan) { setClients([]); setSearch(''); setSelected(new Set()); return; }
    setLoading(true);
    api.pt.clients().then((r: { data?: unknown[] }) => {
      const arr = Array.isArray(r?.data) ? r.data : [];
      setClients((arr as Record<string, unknown>[]).map((c) => ({ id: String(c.id), name: String(c.name ?? '') })));
    }).finally(() => setLoading(false));
  }, [plan]);

  const filtered = clients.filter((c) => c.name.toLowerCase().includes(search.toLowerCase()));

  const toggle = (client: ClientOption) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(client.id)) next.delete(client.id);
      else next.add(client.id);
      return next;
    });
  };

  const assignSelected = async () => {
    const chosen = clients.filter((c) => selected.has(c.id));
    if (chosen.length === 0) return;
    setAssigning(true);
    try {
      await onAssign(chosen);
    } finally {
      setAssigning(false);
    }
  };

  return (
    <Dialog open={Boolean(plan)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign &quot;{plan?.name}&quot;</DialogTitle>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
            Pick one or more clients. Each gets the plan as their active programme.
          </p>
        </DialogHeader>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-subtle)', borderRadius: 8, padding: '8px 12px', border: '1px solid var(--border)' }}>
          <Search size={13} color="var(--text-disabled)" />
          <input
            autoFocus
            aria-label="Search clients"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', color: 'var(--text-primary)', fontSize: 13, fontWeight: 500 }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '10px 12px', borderRadius: 10, background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)' }}>
          <ShieldAlert size={14} color="#d97706" style={{ marginTop: 1, flexShrink: 0 }} />
          <p style={{ margin: 0, fontSize: 11.5, color: '#92400e', lineHeight: 1.5 }}>
            A medical stop blocks assignment: a high-risk PAR-Q without valid clearance, revoked consent, or a physician&apos;s advice against exercise. An expired or frozen term blocks it too, and a client who has never enrolled needs completed screening first. Otherwise, missing or out-of-date screening is a warning — the plan is assigned and the outstanding item is shown afterwards.
          </p>
        </div>

        <div style={{ maxHeight: 320, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {loading && <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}><Loader2 size={18} className="animate-spin" /></div>}
          {!loading && filtered.length === 0 && (
            <p style={{ textAlign: 'center', padding: 24, fontSize: 12.5, color: 'var(--text-muted)' }}>No clients found.</p>
          )}
          {!loading && filtered.map((c) => {
            const on = selected.has(c.id);
            return (
              <button
                key={c.id}
                type="button"
                disabled={assigning}
                aria-pressed={on}
                onClick={() => toggle(c)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
                  padding: '10px 12px', borderRadius: 10,
                  border: `1px solid ${on ? 'var(--brand, #A33757)' : 'var(--border)'}`,
                  background: on ? 'rgba(163,55,87,0.07)' : 'var(--bg-card)',
                  cursor: assigning ? 'not-allowed' : 'pointer', textAlign: 'left',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                  <User size={13} color="var(--text-disabled)" /> {c.name}
                </span>
                <span
                  aria-hidden
                  style={{
                    display: 'grid', placeItems: 'center', width: 20, height: 20, borderRadius: 6,
                    border: `1px solid ${on ? 'var(--brand, #A33757)' : 'var(--border)'}`,
                    background: on ? 'var(--brand, #A33757)' : 'transparent',
                    color: '#fff', flexShrink: 0,
                  }}
                >
                  {on && <Check size={13} strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={assigning}>Cancel</Button>
          <Button onClick={() => void assignSelected()} disabled={assigning || selected.size === 0}>
            {assigning
              ? <><Loader2 size={14} className="animate-spin" /> Assigning…</>
              : selected.size > 0 ? `Assign to ${selected.size} client${selected.size === 1 ? '' : 's'}` : 'Assign'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
