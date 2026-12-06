'use client';

import React, { Suspense, useState, useEffect, useCallback, useMemo } from 'react';
import { useSeededSearch } from '@/lib/use-seeded-search';
import { useRouter, useSearchParams } from 'next/navigation';
import { m, AnimatePresence } from 'framer-motion';
import {
  Salad, Plus, Search, Coffee, UtensilsCrossed, Moon, Apple,
  Sparkles, Activity, GlassWater, X, Pill,
  Target, Loader2, Users, Info, TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer, XAxis, YAxis, CartesianGrid,
  Tooltip as ChartTooltip, LineChart, Line, ReferenceLine,
} from 'recharts';
import Guard from '@/components/Guard';
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DonutChart, PageActions, PageContainer, PageHero, FormField, TextInput } from '@/components/ui';
import { clampNumericText } from '@/components/ui/FloatInput';
import { api } from '@/lib/api';
import type {
  Meal as ApiMeal, DietTemplate as ApiDietTemplate, DietTemplateMeal,
  DietAssignment, NutritionLog, FoodRef,
} from '@/lib/api';
import { useToast } from '@/lib/toast';
import { ProgressRing } from '@/components/fitness/ProgressRing';
import { MealCard } from '@/components/fitness/MealCard';
import { SpotlightCard } from '@/components/fitness/SpotlightCard';
import { AiCoachPanel } from '@/components/fitness/AiCoachPanel';
import { identity } from '@/lib/palette';
import { errorMessage } from '@/lib/forms/errors';
import { useAppForm } from '@/lib/forms/useAppForm';
import { todayISO } from '@/lib/forms/domain';
import { mealSchema, blankMeal, toMealPayload, MEAL_TYPE_OPTIONS } from '@/lib/forms/schemas/meal';
import { TextField, NumberField, SelectField, TextAreaField, FormErrorBanner, SearchField, SelectInput } from '@/components/ui/form';
import {
  defaultQuantity, foodLineMacros, servingLabel, sumFoodLines, formNumber,
  type FoodLineDraft,
} from '@/lib/food-lines';

type MealType = 'Breakfast' | 'Lunch' | 'Snacks' | 'Dinner' | 'Pre Workout' | 'Post Workout';

interface Meal {
  id: string; type: MealType; name: string; calories: number;
  protein: number | null; carbs: number | null; fats: number | null;
  time: string; emoji: string;
  serving_size?: string | null; description?: string | null;
}

interface DietTemplate {
  id: string; name: string; description: string; goal: string;
  calories: number; protein: number | null; carbs: number | null; fats: number | null;
  meals: number; mealList: DietTemplateMeal[]; color: string;
}

interface Supplement {
  id: string; name: string; dosage: string; timing: string; benefit: string; emoji: string;
}

interface ClientOption { id: string; name: string; }

const MEAL_TYPES: { id: MealType; icon: React.ReactNode; label: string; time: string; color: string }[] = [
  { id: 'Breakfast', icon: <Coffee size={13} />, label: 'Breakfast', time: '6-9 AM', color: 'var(--warning-text)' },
  { id: 'Lunch', icon: <UtensilsCrossed size={13} />, label: 'Lunch', time: '12-2 PM', color: 'var(--brand-lo)' },
  { id: 'Snacks', icon: <Apple size={13} />, label: 'Snacks', time: '4-5 PM', color: 'var(--brand-lo)' },
  { id: 'Dinner', icon: <Moon size={13} />, label: 'Dinner', time: '7-9 PM', color: 'var(--brand-lo)' },
  { id: 'Pre Workout', icon: <Activity size={13} />, label: 'Pre Workout', time: 'Before training', color: 'var(--warning-text)' },
  { id: 'Post Workout', icon: <Activity size={13} />, label: 'Post Workout', time: 'After training', color: 'var(--brand-lo)' },
];

// Macro donut (protein/carbs/fats). Tokens, not hex: the semantic ramp
// already changes with the theme, so there is no second palette to drift.
const MACRO_COLORS = { protein: 'var(--brand)', carbs: 'var(--warning)', fats: 'var(--brand)' };

const MEAL_TYPE_TO_API: Record<MealType, string> = {
  'Breakfast': 'breakfast', 'Lunch': 'lunch', 'Snacks': 'snacks', 'Dinner': 'dinner',
  'Pre Workout': 'pre_workout', 'Post Workout': 'post_workout',
};
const MEAL_EMOJI: Record<MealType, string> = {
  'Breakfast': '🍳', 'Lunch': '🍽️', 'Snacks': '🍎', 'Dinner': '🌙', 'Pre Workout': '⚡', 'Post Workout': '💪',
};

const GOAL_LABELS: Record<string, string> = {
  weight_loss: 'Weight Loss', muscle_gain: 'Muscle Gain', maintenance: 'Maintenance',
  keto: 'Keto', vegan: 'Vegan', custom: 'Custom',
};
const TEMPLATE_COLORS = identity;

function apiMealTypeToLocal(apiType: string): MealType {
  const found = (Object.entries(MEAL_TYPE_TO_API) as [MealType, string][]).find(([, v]) => v === apiType);
  return found ? found[0] : 'Breakfast';
}

function mapApiMeal(row: ApiMeal): Meal {
  const type = apiMealTypeToLocal(row.meal_type);
  return {
    id: row.id, type, name: row.name,
    calories: row.calories, protein: row.protein_g, carbs: row.carbs_g, fats: row.fats_g,
    time: MEAL_TYPES.find((mt) => mt.id === type)?.time ?? '',
    emoji: MEAL_EMOJI[type],
    serving_size: row.serving_size, description: row.description,
  };
}

function mapApiTemplate(row: ApiDietTemplate, idx: number): DietTemplate {
  return {
    id: row.id, name: row.name, description: row.description ?? '',
    goal: GOAL_LABELS[row.goal] ?? row.goal,
    calories: row.daily_calories, protein: row.daily_protein_g, carbs: row.daily_carbs_g, fats: row.daily_fats_g,
    meals: row.meal_count, mealList: row.meals ?? [],
    color: TEMPLATE_COLORS[idx % TEMPLATE_COLORS.length],
  };
}

function EmptyChartState({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '36px 12px', textAlign: 'center' }}>
      <TrendingUp size={22} style={{ color: 'var(--text-disabled)', opacity: 0.5 }} />
      <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>{label}</p>
    </div>
  );
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.05 } },
};
const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] as const } },
};

export default function DietPlansPage() {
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
  const clientId = searchParams.get('client_id');
  const macroColors = MACRO_COLORS;

  const [date, setDate] = useState(todayISO);
  const [water, setWater] = useState(0);
  const [savingWater, setSavingWater] = useState(false);
  const [clientName, setClientName] = useState('');
  const [activeAssignment, setActiveAssignment] = useState<DietAssignment | null>(null);
  const [today, setToday] = useState<NutritionLog | null>(null);
  const [intake, setIntake] = useState({ calories: '', protein: '', carbs: '', fats: '' });
  const [savingIntake, setSavingIntake] = useState(false);
  const [endingPlan, setEndingPlan] = useState(false);
  const [history, setHistory] = useState<NutritionLog[]>([]);
  const [meals, setMeals] = useState<Meal[]>([]);
  const [templates, setTemplates] = useState<DietTemplate[]>([]);
  const [supplements, setSupplements] = useState<Supplement[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeMealType, setActiveMealType] = useState<MealType | null>(null);
  // Seeded from ?q= so a hit from the global search lands on that template.
  const [search, setSearch] = useSeededSearch();
  const [goalFilter, setGoalFilter] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'meals' | 'templates' | 'supplements' | 'analytics'>('meals');
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [addMealOpen, setAddMealOpen] = useState(false);
  const [mealDetail, setMealDetail] = useState<Meal | null>(null);
  const [assignTemplate, setAssignTemplate] = useState<DietTemplate | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [mealsRaw, templatesRaw, supplementsRaw] = await Promise.all([
        api.diet.meals.list(),
        api.diet.templates.list(),
        api.diet.supplements.list(),
      ]);
      setMeals(Array.isArray(mealsRaw) ? mealsRaw.map(mapApiMeal) : []);
      setTemplates(Array.isArray(templatesRaw) ? templatesRaw.map(mapApiTemplate) : []);
      setSupplements(Array.isArray(supplementsRaw) ? (supplementsRaw as unknown as Supplement[]) : []);

      if (clientId) {
        const [clientRes, assignRes, trackerRes] = await Promise.all([
          api.pt.client(clientId),
          api.diet.assignments.list({ client_id: clientId, status: 'active' }),
          api.diet.tracker.get({ client_id: clientId, date }),
        ]);
        const c = clientRes?.data as Record<string, unknown> | undefined;
        setClientName(c ? String(c.name ?? '') : '');
        setActiveAssignment(Array.isArray(assignRes) && assignRes.length > 0 ? assignRes[0] : null);
        const t = trackerRes?.today ?? null;
        setToday(t);
        setWater(t?.water_glasses ?? 0);
        setIntake({
          calories: t?.calories_consumed != null ? String(t.calories_consumed) : '',
          protein: t?.protein_g != null ? String(t.protein_g) : '',
          carbs: t?.carbs_g != null ? String(t.carbs_g) : '',
          fats: t?.fats_g != null ? String(t.fats_g) : '',
        });
        // Backend returns the last 7 days newest-first; the trend charts read
        // left-to-right as oldest-first.
        setHistory(Array.isArray(trackerRes?.history) ? [...trackerRes.history].reverse() : []);
      } else {
        setClientName('');
        setActiveAssignment(null);
        setToday(null);
        setIntake({ calories: '', protein: '', carbs: '', fats: '' });
        setWater(0);
        setHistory([]);
      }
    } catch (err: unknown) {
      // An inline error, not a toast over empty rings and "no meals" — a
      // failed read must not read as a client who ate nothing.
      setLoadError(errorMessage(err, 'Failed to load diet data.'));
    } finally { setLoading(false); }
  }, [date, clientId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Number(), because `+` on a string concatenates.
  //
  // protein/carbs/fats are Postgres `numeric`, and node-postgres hands numeric
  // back as a STRING to avoid losing precision — so `0 + "25.0"` was "025.0",
  // which is the stray leading zero on the rings. With one meal it merely looks
  // wrong; with two it is `"025.0" + "30.0"` = "025.030.0", and every number
  // downstream of it — the ring fill, the donut, the remaining-kcal — is NaN.
  const num = (v: unknown) => Number(v) || 0;

  // The rings read what the client actually logged, not the meal library.
  // Summing the library made "consumed" mean "calories on offer", so every
  // ring sat at 100% for a client who had eaten nothing.
  const consumed = num(today?.calories_consumed);
  const totalProtein = num(today?.protein_g);
  const totalCarbs = num(today?.carbs_g);
  const totalFats = num(today?.fats_g);

  // Goals exist only when a plan is assigned. Invented 2400/160/260/65
  // defaults drew progress against a target nobody had set.
  const GOAL_CAL = activeAssignment?.daily_calories ?? null;
  const GOAL_PROT = activeAssignment?.daily_protein_g ?? null;
  const GOAL_CARBS = activeAssignment?.daily_carbs_g ?? null;
  const GOAL_FATS = activeAssignment?.daily_fats_g ?? null;

  const activeTemplate = activeAssignment
    ? templates.find((t) => t.id === activeAssignment.diet_template_id) ?? null
    : null;

  const waterPct = Math.min((water / 8) * 100, 100);

  // Macro-calorie contribution (protein/carbs 4 kcal/g, fats 9 kcal/g) — the
  // "part-to-whole" job the macro donut answers, distinct from the gram-vs-goal
  // meters above which each answer a "single ratio against a limit" job.
  const proteinKcal = totalProtein * 4;
  const carbsKcal = totalCarbs * 4;
  const fatsKcal = totalFats * 9;
  const macroKcalTotal = proteinKcal + carbsKcal + fatsKcal;
  const macroDonutData = useMemo(() => [
    { name: 'Protein', value: proteinKcal, color: macroColors.protein },
    { name: 'Carbs', value: carbsKcal, color: macroColors.carbs },
    { name: 'Fats', value: fatsKcal, color: macroColors.fats },
  ], [proteinKcal, carbsKcal, fatsKcal, macroColors]);

  // 7-day trend series (client-scoped only — history is empty otherwise).
  const calorieTrendData = useMemo(() => (
    history.map((h) => ({
      date: new Date(h.log_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      calories: h.calories_consumed ?? 0,
    }))
  ), [history]);
  const waterTrendData = useMemo(() => (
    history.map((h) => ({
      date: new Date(h.log_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      glasses: h.water_glasses ?? 0,
    }))
  ), [history]);

  const filteredTemplates = templates.filter((t) => {
    if (goalFilter && t.goal !== goalFilter) return false;
    if (search) return t.name.toLowerCase().includes(search.toLowerCase()) || t.description.toLowerCase().includes(search.toLowerCase());
    return true;
  });

  const filteredMeals = meals.filter((m) => !activeMealType || m.type === activeMealType);

  const updateWater = async (next: number) => {
    if (!clientId) {
      toast.info('Open this page from a client’s profile to track their hydration.');
      return;
    }
    const clamped = Math.max(0, Math.min(next, 8));
    const prev = water;
    setWater(clamped);
    setSavingWater(true);
    try {
      await api.diet.tracker.update({ client_id: clientId, log_date: date, water_glasses: clamped });
    } catch (err: unknown) {
      setWater(prev);
      toast.error(errorMessage(err, 'Could not save water intake.'));
    } finally {
      setSavingWater(false);
    }
  };

  const saveIntake = async () => {
    if (!clientId) return;
    const fields = [
      ['calories', 'calories_consumed', 'Calories'],
      ['protein', 'protein_g', 'Protein'],
      ['carbs', 'carbs_g', 'Carbs'],
      ['fats', 'fats_g', 'Fats'],
    ] as const;

    const payload: Record<string, number | null> = {};
    for (const [key, column, label] of fields) {
      const raw = intake[key].trim();
      if (raw === '') { payload[column] = null; continue; }
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) {
        toast.error(`${label} must be a number of 0 or more.`);
        return;
      }
      payload[column] = n;
    }

    setSavingIntake(true);
    try {
      const res = await api.diet.tracker.update({ client_id: clientId, log_date: date, ...payload });
      setToday(res.log);
      toast.success('Intake saved.');
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not save intake.'));
    } finally {
      setSavingIntake(false);
    }
  };

  const endActivePlan = async () => {
    if (!activeAssignment) return;
    setEndingPlan(true);
    try {
      await api.diet.assignments.update(activeAssignment.id, 'completed');
      toast.success('Plan ended.');
      fetchData();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not end this plan.'));
    } finally {
      setEndingPlan(false);
    }
  };

  const handleAssignTemplate = async (template: DietTemplate, client: ClientOption) => {
    try {
      await api.diet.assign({ diet_template_id: template.id, client_id: client.id });
      toast.success(`Assigned "${template.name}" to ${client.name}.`);
      setAssignTemplate(null);
      if (client.id === clientId) fetchData();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not assign this plan.'));
    }
  };

  return (
    <PageContainer>
      {/* Hero */}
      <PageHero
        icon={<Salad size={20} />}
        title="Diet Plans"
      >
        {/* The log date is a filter on what the page shows, so it stays on the
            hero. Add Meal sits in the action row below with every other page's
            actions. */}
        <FormField label="Diet log date" labelHidden className="max-w-[240px]">
          <TextInput
            type="date" value={date} onChange={(e) => setDate(e.target.value)}
            className="h-[44px] font-[600] text-white"
            style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.18)', colorScheme: 'dark' }}
          />
        </FormField>
      </PageHero>
      <PageActions>
        <Button onClick={() => setAddMealOpen(true)} iconLeft={<Plus size={16} />}>
          Add Meal
        </Button>
        {/* AI sits beside the primary as a quiet secondary, not as a floating
            button over the plan cards. */}
        <Button
          variant="secondary"
          onClick={() => setAiPanelOpen(true)}
          aria-label="Open AI Assist"
          iconLeft={<Sparkles size={16} />}
        >
          AI Assist
        </Button>
      </PageActions>

      {loadError ? (
        <div
          role="alert"
          className="mx-auto mt-10 max-w-md rounded-[18px] p-6 text-center"
          style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}
        >
          <p className="text-[15px] font-[700]" style={{ color: 'var(--text-primary)' }}>
            Could not load nutrition data
          </p>
          <p className="mt-1 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>{loadError}</p>
          <Button className="mt-4" onClick={() => void fetchData()}>Retry</Button>
        </div>
      ) : (
      <>
      <div>
        {/* Client-scoping banner */}
        {clientId ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 14px', borderRadius: 10, background: 'rgba(163,55,87,0.08)', border: '1px solid rgba(163,55,87,0.2)', marginBottom: 20, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, fontWeight: 650, color: 'var(--brand-lo)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Users size={13} /> Tracking for {clientName || 'this client'}
              {activeAssignment && <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>&middot; on &quot;{activeAssignment.template_name}&quot;</span>}
            </span>
            <button onClick={() => router.push('/pt-os/diet-plans')} style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 650, color: 'var(--brand-lo)' }}>
              Change client
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderRadius: 10, background: 'var(--bg-subtle)', marginBottom: 20 }}>
            <Info size={13} style={{ color: 'var(--text-disabled)', flexShrink: 0 }} />
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Assign a plan or track water from a client&apos;s profile.</span>
          </div>
        )}

        {/* Active plan — what the client is actually following, with its meals */}
        {activeAssignment && (
          <div style={{ marginBottom: 20, padding: '14px 16px', borderRadius: 14, background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Target size={15} color="var(--brand-lo)" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{activeAssignment.template_name}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  {activeAssignment.daily_calories} kcal
                  {activeAssignment.daily_protein_g != null && ` · ${activeAssignment.daily_protein_g}g P`}
                  {activeAssignment.daily_carbs_g != null && ` · ${activeAssignment.daily_carbs_g}g C`}
                  {activeAssignment.daily_fats_g != null && ` · ${activeAssignment.daily_fats_g}g F`}
                </div>
              </div>
              <button
                onClick={endActivePlan}
                disabled={endingPlan}
                style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-subtle)', color: 'var(--text-muted)', fontSize: 11.5, fontWeight: 700, fontFamily: 'inherit', cursor: endingPlan ? 'wait' : 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}>
                {endingPlan ? <Loader2 size={12} className="animate-spin" /> : <X size={12} />} End plan
              </button>
            </div>
            {activeTemplate && activeTemplate.mealList.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <MealChips meals={activeTemplate.mealList} />
              </div>
            )}
          </div>
        )}

        {/* Macro progress rings */}
        <m.div variants={containerVariants} initial="hidden" animate="visible"
          style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
          {[
            { label: 'Calories', value: consumed, raw: today?.calories_consumed, goal: GOAL_CAL, unit: 'kcal', color: 'var(--danger-text)' },
            { label: 'Protein', value: totalProtein, raw: today?.protein_g, goal: GOAL_PROT, unit: 'g', color: 'var(--brand-lo)' },
            { label: 'Carbs', value: totalCarbs, raw: today?.carbs_g, goal: GOAL_CARBS, unit: 'g', color: 'var(--warning-text)' },
            { label: 'Fats', value: totalFats, raw: today?.fats_g, goal: GOAL_FATS, unit: 'g', color: 'var(--brand-lo)' },
          ].map((macro) => (
            <m.div key={macro.label} variants={itemVariants} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <ProgressRing
                size={90}
                strokeWidth={7}
                progress={macro.goal != null && macro.raw != null ? Math.min((macro.value / macro.goal) * 100, 100) : 0}
                color={macro.color}
                value={macro.raw != null ? String(Math.round(macro.value * 10) / 10) : '—'}
                label={macro.unit}
              />
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textAlign: 'center' }}>
                {macro.label}<br />
                <span style={{ color: 'var(--text-disabled)', fontWeight: 500 }}>
                  /{macro.goal ?? '—'}{macro.goal ? macro.unit : ''}
                </span>
              </span>
            </m.div>
          ))}

          {/* Water intake */}
          <div style={{ flex: 1, minWidth: 200, marginLeft: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', borderRadius: 14, background: 'var(--bg-card)', border: '1px solid var(--border)', opacity: clientId ? 1 : 0.6 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(163,55,87,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <GlassWater size={16} color="var(--brand-lo)" />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--text-disabled)' }}>Hydration</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--brand-lo)' }}>{water}/8 glasses</span>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <div style={{ flex: 1, height: 5, borderRadius: 3, background: 'var(--bg-subtle)', overflow: 'hidden' }}>
                    <m.div initial={{ width: 0 }} animate={{ width: `${waterPct}%` }} transition={{ duration: 0.8, ease: 'easeOut' }}
                      style={{ height: '100%', borderRadius: 3, background: 'linear-gradient(90deg, var(--brand), var(--brand-hi))' }} />
                  </div>
                  <button onClick={() => updateWater(water + 1)} disabled={!clientId || savingWater}
                    style={{ padding: '3px 10px', borderRadius: 6, border: '1px solid rgba(163,55,87,0.3)', background: 'rgba(163,55,87,0.1)', color: 'var(--brand-lo)', fontSize: 11, fontWeight: 700, fontFamily: 'inherit', cursor: clientId ? 'pointer' : 'not-allowed', whiteSpace: 'nowrap' }}>
                    + Glass
                  </button>
                </div>
              </div>
            </div>
          </div>
        </m.div>

        {/* Intake log — the only place the client's real consumption is written */}
        <div style={{ marginTop: 16, padding: '14px 16px', borderRadius: 14, background: 'var(--bg-card)', border: '1px solid var(--border)', opacity: clientId ? 1 : 0.6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <Apple size={14} color="var(--brand-lo)" />
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>Log intake</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>What {clientName || 'the client'} actually ate on this date. Leave a field blank to clear it.</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 8, alignItems: 'end' }}>
            {[
              { key: 'calories', label: 'Calories', unit: 'kcal', mode: 'integer' as const },
              { key: 'protein', label: 'Protein', unit: 'g', mode: 'decimal' as const },
              { key: 'carbs', label: 'Carbs', unit: 'g', mode: 'decimal' as const },
              { key: 'fats', label: 'Fats', unit: 'g', mode: 'decimal' as const },
            ].map((field) => (
              <FormField key={field.key} label={`${field.label} (${field.unit})`} density="compact" className="min-w-0">
                <TextInput
                  inputMode={field.mode === 'integer' ? 'numeric' : 'decimal'} placeholder="—"
                  value={intake[field.key as keyof typeof intake]}
                  onChange={(e) => setIntake((prev) => ({
                    ...prev, [field.key]: clampNumericText(e.target.value, field.mode),
                  }))}
                  disabled={!clientId}
                  style={{ height: 38, minHeight: 38, borderRadius: 9, padding: '0 10px', fontSize: 13 }}
                />
              </FormField>
            ))}
            <button
              onClick={saveIntake}
              disabled={!clientId || savingIntake}
              style={{ height: 38, padding: '0 16px', borderRadius: 9, border: 'none', background: clientId ? 'var(--brand)' : 'var(--bg-subtle)', color: clientId ? '#fff' : 'var(--text-disabled)', fontSize: 12, fontWeight: 700, fontFamily: 'inherit', cursor: clientId && !savingIntake ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              {savingIntake ? <Loader2 size={13} className="animate-spin" /> : null} Save
            </button>
          </div>
        </div>
      </div>

      <div>
        {/* Tabs — the four share the width, so none sits off the right edge
            on a phone. Same rule as workout plans. */}
        <div
          className="mb-5 flex gap-0.5 rounded-[12px] p-1"
          style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
          role="tablist"
          aria-label="Diet plans sections"
        >
          {[
            { key: 'meals', label: 'Meal Library', count: meals.length },
            { key: 'templates', label: 'Templates', count: templates.length },
            { key: 'supplements', label: 'Supplements', count: supplements.length },
            { key: 'analytics', label: 'Analytics' },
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
                  // 44px explicitly: the root font is 14px, so rem would be short.
                  minHeight: 44,
                  border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                  fontSize: 12.5, fontWeight: 700,
                  background: active ? 'var(--bg-card)' : 'transparent',
                  color: active ? 'var(--text-brand)' : 'var(--text-muted)',
                  boxShadow: active ? 'var(--shadow-xs)' : 'none',
                }}>
                <span className="truncate">{tab.label}</span>
                {tab.count !== undefined && (
                  <span className="shrink-0 text-[11px] font-[700] tabular-nums"
                    style={{ color: active ? 'var(--text-brand)' : 'var(--text-disabled)', opacity: active ? 0.75 : 1 }}>
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          {/* Meals Tab */}
          {activeTab === 'meals' && (
            <m.div key="meals" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
                <button onClick={() => setActiveMealType(null)}
                  style={{ padding: '6px 14px', borderRadius: 20, border: '1px solid', cursor: 'pointer', fontSize: 11, fontWeight: 700, fontFamily: 'inherit', transition: 'all 0.18s', background: !activeMealType ? 'rgba(163,55,87,0.1)' : 'transparent', color: !activeMealType ? 'var(--brand-lo)' : 'var(--text-muted)', borderColor: !activeMealType ? 'rgba(163,55,87,0.3)' : 'var(--border)' }}>
                  All Meals
                </button>
                {MEAL_TYPES.map((mt) => (
                  <button key={mt.id} onClick={() => setActiveMealType(activeMealType === mt.id ? null : mt.id)}
                    style={{ padding: '6px 14px', borderRadius: 20, border: '1px solid', cursor: 'pointer', fontSize: 11, fontWeight: 700, fontFamily: 'inherit', transition: 'all 0.18s', display: 'flex', alignItems: 'center', gap: 5, background: activeMealType === mt.id ? `color-mix(in srgb, ${mt.color} 8%, transparent)` : 'transparent', color: activeMealType === mt.id ? mt.color : 'var(--text-muted)', borderColor: activeMealType === mt.id ? `color-mix(in srgb, ${mt.color} 25%, transparent)` : 'var(--border)' }}>
                    {mt.icon}{mt.label} <span style={{ fontSize: 10, color: 'var(--text-disabled)' }}>{mt.time}</span>
                  </button>
                ))}
              </div>

              {loading ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} style={{ height: 150, borderRadius: 16, background: 'var(--bg-subtle)', opacity: 0.6, animation: 'pulse 1.5s ease-in-out infinite' }} />
                  ))}
                </div>
              ) : filteredMeals.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
                  <Salad size={32} style={{ margin: '0 auto 12px', opacity: 0.3 }} />
                  <p style={{ margin: 0, fontSize: 14 }}>No meals in the library yet.</p>
                </div>
              ) : (
                <m.div variants={containerVariants} initial="hidden" animate="visible"
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
                  {filteredMeals.map((meal) => (
                    <m.div key={meal.id} variants={itemVariants}>
                      <MealCard
                        id={meal.id}
                        name={meal.name}
                        mealType={meal.type}
                        time={meal.time}
                        calories={meal.calories}
                        proteinG={meal.protein}
                        carbsG={meal.carbs}
                        fatG={meal.fats}
                        emoji={meal.emoji}
                        onClick={() => setMealDetail(meal)}
                      />
                    </m.div>
                  ))}
                </m.div>
              )}
            </m.div>
          )}

          {/* Templates Tab */}
          {activeTab === 'templates' && (
            <m.div key="templates" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                {[null, ...Object.values(GOAL_LABELS)].map((g) => (
                  <button key={g ?? 'all'} onClick={() => setGoalFilter(g)}
                    style={{ padding: '5px 14px', borderRadius: 20, border: '1px solid', cursor: 'pointer', fontSize: 11, fontWeight: 700, fontFamily: 'inherit', transition: 'all 0.18s', background: goalFilter === g ? 'rgba(163,55,87,0.1)' : 'transparent', color: goalFilter === g ? 'var(--brand-lo)' : 'var(--text-muted)', borderColor: goalFilter === g ? 'rgba(163,55,87,0.3)' : 'var(--border)' }}>
                    {g ?? 'All Goals'}
                  </button>
                ))}
                <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-subtle)', borderRadius: 8, padding: '5px 12px', border: '1px solid var(--border)' }}>
                  <Search size={13} color="var(--text-disabled)" />
                  <input aria-label="Search templates" value={search} onChange={(e) => setSearch(e.target.value)}
                    style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', fontSize: 12, fontWeight: 500, width: 160 }} />
                  {search && <button onClick={() => setSearch('')} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text-disabled)', padding: 0, display: 'flex' }}><X size={12} /></button>}
                </div>
              </div>

              {loading ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} style={{ height: 180, borderRadius: 16, background: 'var(--bg-subtle)', opacity: 0.6 }} />
                  ))}
                </div>
              ) : filteredTemplates.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)', fontSize: 13 }}>
                  No templates found. Create one to get started.
                </div>
              ) : (
                <m.div variants={containerVariants} initial="hidden" animate="visible"
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
                  {filteredTemplates.map((t) => (
                    <m.div key={t.id} variants={itemVariants}>
                      <SpotlightCard spotlightColor="rgba(163,55,87,0.1)" style={{ padding: 20 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                          <div style={{ width: 38, height: 38, borderRadius: 11, background: 'rgba(163,55,87,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
                            <Salad size={18} color="var(--brand-lo)" />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</h4>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.goal}</span>
                          </div>
                        </div>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 12px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{t.description}</p>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                          <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10.5, background: 'rgba(239,68,68,0.1)', color: 'var(--danger-text)' }}>
                            {t.calories} kcal
                          </span>
                          <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10.5, background: 'rgba(163,55,87,0.1)', color: 'var(--brand-lo)' }}>
                            {t.protein}g P
                          </span>
                          <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10.5, background: 'rgba(245,158,11,0.1)', color: 'var(--warning-text)' }}>
                            {t.carbs}g C
                          </span>
                          <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10.5, background: 'rgba(163,55,87,0.1)', color: 'var(--brand-lo)' }}>
                            {t.fats}g F
                          </span>
                        </div>
                        {t.meals > 0 && (
                          <div title={t.mealList.map((m) => m.name).join(', ')}
                            style={{ marginBottom: 12, fontSize: 11, lineHeight: 1.5, color: 'var(--text-disabled)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                            {t.mealList.length > 0
                              ? [...new Set(t.mealList.map((m) => m.name))].join(' · ')
                              : `${t.meals} meals per day`}
                          </div>
                        )}
                        <button onClick={() => setAssignTemplate(t)}
                          style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '8px', borderRadius: 9, border: 'none', background: t.color, color: '#fff', fontSize: 12, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}>
                          <Target size={12} /> Assign to Client
                        </button>
                      </SpotlightCard>
                    </m.div>
                  ))}
                </m.div>
              )}
            </m.div>
          )}

          {/* Supplements Tab */}
          {activeTab === 'supplements' && (
            <m.div key="supplements" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(163,55,87,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Pill size={16} color="var(--brand-lo)" />
                </div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>Supplement Stack</h3>
              </div>

              {loading ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} style={{ height: 110, borderRadius: 14, background: 'var(--bg-subtle)', opacity: 0.6 }} />
                  ))}
                </div>
              ) : supplements.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--text-muted)', fontSize: 13 }}>
                  No supplements configured yet.
                </div>
              ) : (
                <m.div variants={containerVariants} initial="hidden" animate="visible"
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
                  {supplements.map((s) => (
                    <m.div key={s.id} variants={itemVariants}
                      style={{ borderRadius: 14, padding: 14, background: 'var(--bg-card)', border: '1px solid var(--border)', cursor: 'default', transition: 'all 0.25s' }}
                      onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 8px 24px rgba(163,55,87,0.08)'; e.currentTarget.style.borderColor = 'rgba(163,55,87,0.2)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.borderColor = 'var(--border)'; }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                        <span style={{ fontSize: 24 }}>{s.emoji}</span>
                        <div>
                          <h5 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{s.name}</h5>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.dosage}</span>
                        </div>
                      </div>
                      <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: '0 0 6px', lineHeight: 1.4 }}>{s.benefit}</p>
                      <span style={{ fontSize: 10.5, color: 'var(--text-disabled)' }}>Time: {s.timing}</span>
                    </m.div>
                  ))}
                </m.div>
              )}
            </m.div>
          )}

          {/* Analytics Tab */}
          {activeTab === 'analytics' && (
            <m.div key="analytics" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
                {/* Macro composition — part-to-whole share of calories → donut, categorical color */}
                <SpotlightCard style={{ padding: 20 }}>
                  <h4 style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>Macro Composition</h4>
                  {macroKcalTotal === 0 ? (
                    <EmptyChartState label="Log intake to see the macro breakdown." />
                  ) : (
                    <DonutChart
                      data={macroDonutData}
                      centerValue={`${Math.round(macroKcalTotal)}`}
                      centerLabel="kcal from macros"
                      height={220}
                      valueFormatter={(v) => `${Math.round(v)} kcal`}
                    />
                  )}
                  <div style={{ marginTop: 16, padding: '12px 14px', borderRadius: 10, background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span style={{ color: 'var(--text-muted)' }}>Total consumed</span>
                      <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                        {GOAL_CAL != null ? `${consumed} / ${GOAL_CAL} kcal` : `${consumed} kcal`}
                      </span>
                    </div>
                    {GOAL_CAL != null ? (
                      <>
                        <div style={{ marginTop: 8, height: 5, borderRadius: 3, background: 'var(--bg-card)', overflow: 'hidden', border: '1px solid var(--border)' }}>
                          <m.div initial={{ width: 0 }} animate={{ width: `${Math.min((consumed / GOAL_CAL) * 100, 100)}%` }} transition={{ duration: 1.2, ease: 'easeOut' }}
                            style={{ height: '100%', borderRadius: 3, background: 'linear-gradient(90deg, var(--brand), var(--brand-hi))' }} />
                        </div>
                        <div style={{ marginTop: 4, fontSize: 11, color: 'var(--text-disabled)', textAlign: 'right' }}>
                          {Math.max(0, GOAL_CAL - consumed)} kcal remaining
                        </div>
                      </>
                    ) : (
                      <div style={{ marginTop: 4, fontSize: 11, color: 'var(--text-disabled)', textAlign: 'right' }}>
                        No active plan target.
                      </div>
                    )}
                  </div>
                </SpotlightCard>

                {/* Hydration — today's interactive tracker + 7-day trend vs the daily target */}
                <SpotlightCard spotlightColor="rgba(163,55,87,0.08)" style={{ padding: 20 }}>
                  <h4 style={{ margin: '0 0 14px', fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>Hydration Tracker</h4>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                    {Array.from({ length: 8 }).map((_, i) => (
                      <button key={i} onClick={() => updateWater(i + 1)} disabled={!clientId || savingWater}
                        style={{ width: 36, height: 36, borderRadius: 10, border: '1px solid', cursor: clientId ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.18s', background: i < water ? 'rgba(163,55,87,0.15)' : 'var(--bg-subtle)', borderColor: i < water ? 'rgba(163,55,87,0.4)' : 'var(--border)', color: i < water ? 'var(--brand-lo)' : 'var(--text-disabled)', opacity: clientId ? 1 : 0.5 }}>
                        <GlassWater size={15} />
                      </button>
                    ))}
                  </div>
                  <p style={{ margin: '0 0 14px', fontSize: 12, color: 'var(--text-muted)' }}>
                    {!clientId ? 'Select a client to track hydration.' : water >= 8 ? 'Daily goal reached!' : `${8 - water} more glasses to reach your daily goal`}
                  </p>
                  {clientId && waterTrendData.length > 0 && (
                    <>
                      <p style={{ margin: '0 0 8px', fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-disabled)' }}>Last 7 days</p>
                      <ResponsiveContainer width="100%" height={140}>
                        <LineChart data={waterTrendData} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                          <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                          <YAxis domain={[0, 8]} tick={{ fontSize: 10, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} width={30} />
                          <ReferenceLine y={8} stroke="var(--text-disabled)" strokeDasharray="4 4" />
                          <ChartTooltip
                            contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }}
                            labelStyle={{ color: 'var(--text-secondary)', fontWeight: 700, marginBottom: 2 }}
                            formatter={(value) => [`${value} glasses`, 'Water']}
                          />
                          <Line type="monotone" dataKey="glasses" stroke="var(--brand)" strokeWidth={2} dot={{ r: 3, fill: 'var(--brand)' }} activeDot={{ r: 5 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </>
                  )}
                </SpotlightCard>

                {/* 7-day calorie trend vs daily target — Δ to target → line vs baseline */}
                <SpotlightCard spotlightColor="rgba(163,55,87,0.08)" style={{ padding: 20 }}>
                  <h4 style={{ margin: '0 0 14px', fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>7-Day Calorie Trend</h4>
                  {!clientId ? (
                    <EmptyChartState label="Open this page from a client's profile to see their calorie trend." />
                  ) : calorieTrendData.length === 0 ? (
                    <EmptyChartState label="No logged history yet for this client." />
                  ) : (
                    <ResponsiveContainer width="100%" height={240}>
                      <LineChart data={calorieTrendData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                        <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                        <XAxis dataKey="date" tick={{ fontSize: 10.5, fill: 'var(--text-muted)' }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                        <YAxis tick={{ fontSize: 10.5, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} width={44} />
                        {GOAL_CAL != null && (
                          <ReferenceLine y={GOAL_CAL} stroke="var(--text-disabled)" strokeDasharray="4 4" label={{ value: 'Goal', position: 'insideTopRight', fontSize: 10, fill: 'var(--text-disabled)' }} />
                        )}
                        <ChartTooltip
                          contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }}
                          labelStyle={{ color: 'var(--text-secondary)', fontWeight: 700, marginBottom: 2 }}
                          formatter={(value) => [`${value} kcal`, 'Calories']}
                        />
                        <Line type="monotone" dataKey="calories" stroke="var(--brand)" strokeWidth={2} dot={{ r: 3, fill: 'var(--brand)' }} activeDot={{ r: 5 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </SpotlightCard>
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>
      </>
      )}

      {/* AI Coach Panel */}
      <AnimatePresence>
        {aiPanelOpen && (
          <>
            <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.25)', zIndex: 8999 }}
              onClick={() => setAiPanelOpen(false)} />
            <AiCoachPanel type="diet" clientId={clientId ?? undefined} onClose={() => setAiPanelOpen(false)} />
          </>
        )}
      </AnimatePresence>

      <AddMealModal open={addMealOpen} onClose={() => setAddMealOpen(false)} onCreated={fetchData} />
      <MealDetailModal meal={mealDetail} onClose={() => setMealDetail(null)} />
      <AssignTemplateModal template={assignTemplate} meals={meals} presetClientId={clientId} presetClientName={clientName}
        onClose={() => setAssignTemplate(null)} onAssign={handleAssignTemplate} />

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 0.6; }
          50% { opacity: 0.3; }
        }
      `}</style>
    </PageContainer>
  );
}

/* ── Food library: search a food, give a quantity, take its macros ── */

const FOOD_UNITS = ['g', 'ml', 'piece', 'katori', 'slice', 'scoop', 'tbsp', 'tsp', 'medium', 'plate'];
const miniLabel: React.CSSProperties = {
  fontSize: 10.5, fontWeight: 700, letterSpacing: '0.05em',
  textTransform: 'uppercase', color: 'var(--text-muted)',
};
const miniField: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4 };
const numberText = (v: number | null) => (v == null ? '—' : String(formNumber(v)));

function CustomFoodForm({ onCreated, onCancel }: {
  onCreated: (food: FoodRef) => void;
  onCancel: () => void;
}) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('piece');
  const [grams, setGrams] = useState('100');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fats, setFats] = useState('');
  const [fiber, setFiber] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (saving) return;
    setError(null);
    if (!name.trim()) return setError('Food name is required.');
    if (!(Number(grams) > 0)) return setError('Serving grams must be more than 0.');
    if (calories.trim() === '' || !(Number(calories) >= 0)) {
      return setError('Calories per serving are required.');
    }

    setSaving(true);
    try {
      const res = await api.diet.foods.create({
        name: name.trim(), serving_unit: unit, serving_grams: grams.trim(),
        calories: calories.trim(),
        protein_g: protein.trim() || null, carbs_g: carbs.trim() || null,
        fats_g: fats.trim() || null, fiber_g: fiber.trim() || null,
      });
      toast.success(`${res.food.name} added to the library.`);
      onCreated(res.food);
    } catch (err) {
      setError(errorMessage(err, 'Could not add the food.'));
    } finally {
      setSaving(false);
    }
  };

  const onEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // This panel sits inside the meal form; Enter here must not save the meal.
    if (e.key === 'Enter') {
      e.preventDefault();
      void save();
    }
  };

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10, borderRadius: 10, background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
    >
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 8 }}>
        <div style={miniField}>
          <span style={miniLabel}>Food name</span>
          <TextInput value={name} onChange={(e) => setName(e.target.value)} onKeyDown={onEnter}
            maxLength={120} aria-label="Food name" />
        </div>
        <div style={miniField}>
          <span style={miniLabel}>Serving unit</span>
          <SelectInput value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Serving unit">
            {FOOD_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
          </SelectInput>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <div style={miniField}>
          <span style={miniLabel}>Grams per serving</span>
          <TextInput value={grams} onChange={(e) => setGrams(e.target.value)} onKeyDown={onEnter}
            inputMode="decimal" aria-label="Grams per serving" />
        </div>
        <div style={miniField}>
          <span style={miniLabel}>Calories per serving</span>
          <TextInput value={calories} onChange={(e) => setCalories(e.target.value)} onKeyDown={onEnter}
            inputMode="decimal" aria-label="Calories per serving" />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
        {([
          ['Protein', protein, setProtein],
          ['Carbs', carbs, setCarbs],
          ['Fats', fats, setFats],
          ['Fibre', fiber, setFiber],
        ] as const).map(([label, value, set]) => (
          <div key={label} style={miniField}>
            <span style={miniLabel}>{label} (g)</span>
            <TextInput value={value} onChange={(e) => set(e.target.value)} onKeyDown={onEnter}
              inputMode="decimal" aria-label={`${label} per serving in grams`} />
          </div>
        ))}
      </div>

      {error && <p role="alert" style={{ margin: 0, fontSize: 11.5, color: 'var(--danger-text)' }}>{error}</p>}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="button" variant="secondary" onClick={() => void save()} disabled={saving}>
          {saving ? <Loader2 size={13} className="animate-spin" /> : 'Add food'}
        </Button>
      </div>
    </div>
  );
}

function FoodPicker({ lines, onChange }: {
  lines: FoodLineDraft[];
  onChange: (lines: FoodLineDraft[]) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FoodRef[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      setSearching(false);
      setError(null);
      return;
    }

    let alive = true;
    const timer = setTimeout(() => {
      setSearching(true);
      api.diet.foods.list({ search: q, limit: 20 })
        .then((rows) => { if (alive) { setResults(rows); setError(null); } })
        .catch((err) => { if (alive) setError(errorMessage(err, 'Could not search foods.')); })
        .finally(() => { if (alive) setSearching(false); });
    }, 250);

    return () => { alive = false; clearTimeout(timer); };
  }, [query]);

  const add = (food: FoodRef) => {
    onChange([...lines, { food, quantity: defaultQuantity(food) }]);
    setQuery('');
    setResults(null);
  };

  const replace = (index: number, next: FoodLineDraft) => {
    onChange(lines.map((line, i) => (i === index ? next : line)));
  };

  const totals = sumFoodLines(lines);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={miniLabel}>Foods — macros from the library</span>
        <Button type="button" variant="ghost" size="sm" onClick={() => setCreating((v) => !v)}>
          {creating ? 'Close' : '+ New food'}
        </Button>
      </div>

      {creating && (
        <CustomFoodForm
          onCancel={() => setCreating(false)}
          onCreated={(food) => { setCreating(false); add(food); }}
        />
      )}

      <SearchField
        label="Search foods"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
        autoComplete="off"
      />

      {searching && <p style={{ margin: 0, fontSize: 11.5, color: 'var(--text-muted)' }}>Searching…</p>}
      {error && <p role="alert" style={{ margin: 0, fontSize: 11.5, color: 'var(--danger-text)' }}>{error}</p>}
      {!searching && results && results.length === 0 && (
        <p style={{ margin: 0, fontSize: 11.5, color: 'var(--text-muted)' }}>
          No food matches that name. Use “New food” to add it.
        </p>
      )}
      {!searching && results && results.length > 0 && (
        <div style={{ maxHeight: 190, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {results.map((food) => (
            <button
              key={food.id}
              type="button"
              onClick={() => add(food)}
              style={{
                display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8,
                padding: '7px 9px', borderRadius: 8, textAlign: 'left', cursor: 'pointer',
                background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)',
              }}
            >
              <span style={{ fontSize: 12.5, fontWeight: 650 }}>{food.name}</span>
              <span style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                {servingLabel(food)} · {numberText(food.calories)} kcal
              </span>
            </button>
          ))}
        </div>
      )}

      {lines.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {lines.map((line, i) => {
            const macros = foodLineMacros(line.food, line.quantity);
            return (
              <div key={`${line.food.id}-${i}`} style={{ padding: '8px 10px', borderRadius: 10, background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700 }}>{line.food.name}</span>
                  <button
                    type="button"
                    onClick={() => onChange(lines.filter((_, j) => j !== i))}
                    aria-label={`Remove ${line.food.name}`}
                    style={{ border: 'none', background: 'none', padding: 2, cursor: 'pointer', color: 'var(--text-muted)' }}
                  >
                    <X size={13} />
                  </button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 5, flexWrap: 'wrap' }}>
                  <TextInput
                    value={line.quantity}
                    onChange={(e) => replace(i, { ...line, quantity: e.target.value })}
                    inputMode="decimal"
                    aria-label={`Quantity of ${line.food.name} in ${line.food.serving_unit}`}
                    style={{ width: 76, minHeight: 36 }}
                  />
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{line.food.serving_unit}</span>
                  {macros ? (
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {Math.round(macros.calories)} kcal · P {numberText(macros.protein_g)} · C {numberText(macros.carbs_g)} · F {numberText(macros.fats_g)}
                    </span>
                  ) : (
                    <span style={{ fontSize: 11.5, color: 'var(--danger-text)' }}>Enter a quantity above 0</span>
                  )}
                </div>
              </div>
            );
          })}
          <p style={{ margin: '2px 0 0', fontSize: 11.5, fontWeight: 650, color: 'var(--text-secondary)' }}>
            Total: {Math.round(totals.calories)} kcal · P {numberText(totals.protein_g)} · C {numberText(totals.carbs_g)} · F {numberText(totals.fats_g)}
          </p>
        </div>
      )}
    </div>
  );
}

/* ── Add Meal modal ── */
function AddMealModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const { toast } = useToast();
  const [foodLines, setFoodLines] = useState<FoodLineDraft[]>([]);

  const f = useAppForm({
    schema: mealSchema,
    defaultValues: blankMeal(),
    onSubmit: async (values) => {
      const foods = foodLines.map((line) => ({
        food_id: line.food.id,
        quantity: Number(line.quantity),
      }));
      if (foods.some((line) => !(line.quantity > 0))) {
        // A line the trainer added but did not quantify must not be saved as
        // an omission — it would look like the meal contains nothing of it.
        throw new Error('Every food line needs a quantity above 0.');
      }
      await api.diet.meals.create({
        ...toMealPayload(values),
        ...(foods.length ? { foods } : {}),
      });
      toast.success('Meal added to the library.');
    },
    onSuccess: () => {
      f.resetTo(blankMeal());
      setFoodLines([]);
      onClose();
      onCreated();
    },
  });

  const { form, isSubmitting } = f;

  // The four totals are the sum of the food lines; the trainer can still edit
  // them afterwards for anything eaten beside the counted foods.
  useEffect(() => {
    if (!foodLines.length) return;
    const totals = sumFoodLines(foodLines);
    const macro = (v: number | null) => (v == null ? '' : formNumber(v));
    form.setFieldValue('calories', String(Math.round(totals.calories)));
    form.setFieldValue('protein_g', macro(totals.protein_g));
    form.setFieldValue('carbs_g', macro(totals.carbs_g));
    form.setFieldValue('fats_g', macro(totals.fats_g));
  }, [foodLines, form]);

  /**
   * The one way out of this sheet.
   *
   * §7 Create → Cancel → Reopen. `onSuccess` reset the form; no other exit
   * did, so abandoning a half-typed meal and opening the sheet again for the
   * next one showed the previous meal's name and macros already filled in,
   * ready to be saved as a second meal.
   *
   * It has to be ONE function because there are three ways out — the Cancel
   * button, the X, and Escape — and the first of those called `onClose`
   * directly, so a reset hung only on the Dialog's `onOpenChange` missed it.
   */
  const close = useCallback(() => {
    f.resetTo(blankMeal());
    setFoodLines([]);
    onClose();
  }, [f, onClose]);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add Meal</DialogTitle></DialogHeader>
        <form noValidate onSubmit={(e) => { e.preventDefault(); void f.submit(); }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <FormErrorBanner errors={f.errors} onRetry={() => void f.submit()} />

            <form.Field name="name">
              {(field) => (
                <TextField field={field} label="Meal name" required maxLength={120}
                  serverError={f.errors.fieldErrors.name} />
              )}
            </form.Field>

            <form.Field name="meal_type">
              {(field) => (
                <SelectField field={field} label="Meal type" required options={MEAL_TYPE_OPTIONS}
                  serverError={f.errors.fieldErrors.meal_type} />
              )}
            </form.Field>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <form.Field name="calories">
                {(field) => (
                  <NumberField field={field} label="Calories" required mode="integer" suffix="kcal"
                    serverError={f.errors.fieldErrors.calories} />
                )}
              </form.Field>
              <form.Field name="serving_size">
                {(field) => (
                  <TextField field={field} label="Serving size" maxLength={60}
                    serverError={f.errors.fieldErrors.serving_size} />
                )}
              </form.Field>
            </div>

            <FoodPicker lines={foodLines} onChange={setFoodLines} />

            {/* Optional, and BLANK means unknown rather than zero — the three
                columns are nullable, so "we have not measured this yet" is
                storable and is no longer rounded down into a plan's total. */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <form.Field name="protein_g">
                {(field) => (
                  <NumberField field={field} label="Protein" mode="decimal" suffix="g"
                    serverError={f.errors.fieldErrors.protein_g} />
                )}
              </form.Field>
              <form.Field name="carbs_g">
                {(field) => (
                  <NumberField field={field} label="Carbs" mode="decimal" suffix="g"
                    serverError={f.errors.fieldErrors.carbs_g} />
                )}
              </form.Field>
              <form.Field name="fats_g">
                {(field) => (
                  <NumberField field={field} label="Fats" mode="decimal" suffix="g"
                    serverError={f.errors.fieldErrors.fats_g} />
                )}
              </form.Field>
            </div>

            {/* What and how much — the text the member reads under the meal. */}
            <form.Field name="description">
              {(field) => (
                <TextAreaField field={field} label="Description" rows={3} maxLength={2000} showCount
                  description="What to eat and how much — e.g. 2 roti + 1 katori dal, or veg / non-veg options."
                  serverError={f.errors.fieldErrors.description} />
              )}
            </form.Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={close} disabled={isSubmitting}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : 'Add Meal'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ── Meal detail modal (read-only) ── */
function MealDetailModal({ meal, onClose }: { meal: Meal | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(meal)} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        {meal && (
          <>
            <DialogHeader>
              <DialogTitle>{meal.emoji} {meal.name}</DialogTitle>
            </DialogHeader>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
              <span style={{ padding: '3px 10px', borderRadius: 8, fontSize: 11.5, background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>{meal.type}</span>
              {meal.serving_size && <span style={{ padding: '3px 10px', borderRadius: 8, fontSize: 11.5, background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>{meal.serving_size}</span>}
            </div>
            {meal.description && <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 14 }}>{meal.description}</p>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              {[
                { l: 'Calories', v: meal.calories, u: 'kcal', c: 'var(--danger-text)' },
                { l: 'Protein', v: meal.protein, u: 'g', c: 'var(--brand)' },
                { l: 'Carbs', v: meal.carbs, u: 'g', c: 'var(--warning-text)' },
                { l: 'Fats', v: meal.fats, u: 'g', c: 'var(--brand)' },
              ].map((m) => (
                <div key={m.l} style={{ textAlign: 'center', padding: '10px 6px', borderRadius: 10, background: `color-mix(in srgb, ${m.c} 6%, transparent)` }}>
                  <p style={{ margin: 0, fontSize: 16, fontWeight: 800, color: m.c }}>{m.v}</p>
                  <p style={{ margin: '2px 0 0', fontSize: 10, color: 'var(--text-muted)' }}>{m.l} ({m.u})</p>
                </div>
              ))}
            </div>
          </>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* The meals a template carries, as chips — shown on the active plan and in
   the assign dialog so choosing a template never hides what it contains. */
function MealChips({ meals }: { meals: DietTemplateMeal[] }) {
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {meals.map((meal) => (
        <span key={meal.id} style={{ padding: '3px 9px', borderRadius: 7, fontSize: 11, background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
          {meal.name} · {meal.calories} kcal
        </span>
      ))}
    </div>
  );
}

/* ── Assign template to a client modal ── */
function AssignTemplateModal({
  template, meals, presetClientId, presetClientName, onClose, onAssign,
}: {
  template: DietTemplate | null;
  meals: Meal[];
  presetClientId: string | null;
  presetClientName: string;
  onClose: () => void;
  onAssign: (template: DietTemplate, client: ClientOption) => Promise<void>;
}) {
  // shortcut: template rows carry no serving text, so read it from the loaded
  // meal library (first 200). Add serving_size/description to
  // /api/diet/templates when the library outgrows one page.
  const mealById = new Map(meals.map((m) => [m.id, m]));
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [assigningId, setAssigningId] = useState<string | null>(null);

  useEffect(() => {
    if (!template || presetClientId) { setClients([]); setSearch(''); return; }
    setLoading(true);
    api.pt.clients().then((r: { data?: unknown[] }) => {
      const arr = Array.isArray(r?.data) ? r.data : [];
      setClients((arr as Record<string, unknown>[]).map((c) => ({ id: String(c.id), name: String(c.name ?? '') })));
    }).finally(() => setLoading(false));
  }, [template, presetClientId]);

  const filtered = clients.filter((c) => c.name.toLowerCase().includes(search.toLowerCase()));

  const handleSelect = async (client: ClientOption) => {
    if (!template) return;
    setAssigningId(client.id);
    try { await onAssign(template, client); } finally { setAssigningId(null); }
  };

  return (
    <Dialog open={Boolean(template)} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign &quot;{template?.name}&quot;{presetClientId ? ` to ${presetClientName || 'this client'}` : ' to a Client'}</DialogTitle>
        </DialogHeader>

        {template && template.mealList.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
              {template.mealList.length} {template.mealList.length === 1 ? 'meal' : 'meals'} in this plan
            </span>
            <div style={{ maxHeight: 260, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {template.mealList.map((meal) => {
                const detail = mealById.get(meal.meal_id);
                return (
                  <div key={meal.id} style={{ padding: '8px 10px', borderRadius: 10, background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)' }}>{meal.name}</span>
                      <span style={{ fontSize: 11, fontWeight: 650, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{meal.calories} kcal</span>
                    </div>
                    {detail?.serving_size && (
                      <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--text-muted)' }}>{detail.serving_size}</p>
                    )}
                    {detail?.description && (
                      <p style={{ margin: '4px 0 0', fontSize: 11.5, lineHeight: 1.5, whiteSpace: 'pre-line', color: 'var(--text-secondary)' }}>{detail.description}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {presetClientId ? (
          <Button variant="primary" disabled={assigningId !== null}
            onClick={() => handleSelect({ id: presetClientId, name: presetClientName })}>
            {assigningId ? <Loader2 size={14} className="animate-spin" /> : `Confirm assign to ${presetClientName || 'this client'}`}
          </Button>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-subtle)', borderRadius: 10, padding: '8px 12px', border: '1px solid var(--border)' }}>
              <Search size={14} color="var(--text-disabled)" />
              <input aria-label="Search clients" autoFocus value={search} onChange={(e) => setSearch(e.target.value)}
                style={{ flex: 1, background: 'transparent', border: 'none', color: 'var(--text-primary)', fontSize: 13 }} />
            </div>
            <div style={{ maxHeight: 320, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4, marginTop: 10 }}>
              {loading && <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}><Loader2 size={18} className="animate-spin" /></div>}
              {!loading && filtered.length === 0 && <p style={{ textAlign: 'center', padding: 24, fontSize: 12.5, color: 'var(--text-muted)' }}>No clients found.</p>}
              {!loading && filtered.map((c) => (
                <button key={c.id} disabled={assigningId !== null} onClick={() => handleSelect(c)}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-card)', cursor: assigningId !== null ? 'not-allowed' : 'pointer', textAlign: 'left', opacity: assigningId !== null && assigningId !== c.id ? 0.5 : 1 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                    <Users size={13} color="var(--text-disabled)" /> {c.name}
                  </span>
                  {assigningId === c.id && <Loader2 size={14} className="animate-spin" />}
                </button>
              ))}
            </div>
          </>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
