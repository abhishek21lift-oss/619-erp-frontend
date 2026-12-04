'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { m } from 'framer-motion';
import {
  ArrowLeft, ArrowRight, Check, Loader2, Salad,
} from 'lucide-react';
import Guard from '@/components/Guard';
import { Button, PageHero } from '@/components/ui';
import ClientPicker from '@/components/pt-os/shared/ClientPicker';
import { api } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { useAutoSaveDraft } from '@/hooks/useAutoSaveDraft';
import {
  calcDietQualityScore, assessProtein, calcDailyFluidIntake, calcHydrationScore,
  calcDigestiveHealthScore, calcSupplementScore, calcNutritionRiskScore,
  buildNutritionRiskFactors, calcNutritionScore, classifyNutritionReadiness,
} from '@/lib/nutrition-calculations';
import { STEPS, initNutritionForm, n, COACH_NOTE_FIELDS } from '@/components/pt-os/nutrition-assessment/types';
import type { NutritionFormData, FormErrors, StepId, CoachNotes } from '@/components/pt-os/nutrition-assessment/types';
import StepperTimeline from '@/components/pt-os/shared/StepperTimeline';
import AssessmentHistoryHub from '@/components/pt-os/shared/AssessmentHistoryHub';
import StepDietPreference from '@/components/pt-os/nutrition-assessment/StepDietPreference';
import StepFoodRestrictions, { FOOD_ALLERGY_OPTIONS, FOODS_TO_AVOID_OPTIONS } from '@/components/pt-os/nutrition-assessment/StepFoodRestrictions';
import StepFavouriteFoods, { FAVOURITE_FOOD_OPTIONS } from '@/components/pt-os/nutrition-assessment/StepFavouriteFoods';
import StepSupplements from '@/components/pt-os/nutrition-assessment/StepSupplements';
import StepDigestiveHealth from '@/components/pt-os/nutrition-assessment/StepDigestiveHealth';
import StepMealPatternBehaviour from '@/components/pt-os/nutrition-assessment/StepMealPatternBehaviour';
import StepHydrationCravings from '@/components/pt-os/nutrition-assessment/StepHydrationCravings';
import StepContext from '@/components/pt-os/nutrition-assessment/StepContext';
import NutritionDashboard from '@/components/pt-os/nutrition-assessment/NutritionDashboard';
import NutritionRiskBadges from '@/components/pt-os/nutrition-assessment/NutritionRiskBadges';
import CoachNotesPanel from '@/components/pt-os/shared/CoachNotesPanel';
import NutritionComparison from '@/components/pt-os/nutrition-assessment/NutritionComparison';
import AssessmentScoreCard from '@/components/pt-os/shared/AssessmentScoreCard';
import { errorMessage } from '@/lib/forms/errors';
import type { ParqForm } from '@/lib/api/types';
import AssessmentDateField, { assessmentDateIssue } from '@/components/pt-os/shared/AssessmentDateField';
import { rangeIssue } from '@/lib/forms/ranges';
import { dbDay } from '@/lib/format';

const EASE = [0.16, 1, 0.3, 1] as const;

function validateStep(id: StepId, form: NutritionFormData): string | undefined {
  if (id === 1) return assessmentDateIssue(form.assessmentDate);
  if (id === 4 && form.takesSupplements === null) return 'Please indicate whether the client takes supplements.';
  if (id === 6) return rangeIssue(['Meals per day', form.mealsPerDay, 1, 10], ['Snacks per day', form.snacksPerDay, 0, 15]);
  if (id === 7) {
    return rangeIssue(['Water', form.waterIntakeLiters, 0, 10, 'L'], ['Tea', form.teaCupsPerDay, 0, 30, 'cups'],
      ['Coffee', form.coffeeCupsPerDay, 0, 30, 'cups'], ['Soft drinks', form.softDrinksPerDay, 0, 30],
      ['Juices', form.juicesPerDay, 0, 30]);
  }
  return undefined;
}

/** "Other" values, comma-separated: one box used to hold one — a second
 *  allergy typed there was lost. */
function splitList(text: string): string[] {
  return text.split(',').map((v) => v.trim()).filter(Boolean);
}

function splitOther(values: string[], known: string[]): { known: string[]; other: string } {
  const knownSet = new Set(known);
  return {
    known: values.filter((v) => knownSet.has(v)),
    other: values.filter((v) => !knownSet.has(v)).join(', '),
  };
}

function formFromRow(row: Record<string, unknown>): NutritionFormData {
  const fresh = initNutritionForm();
  const allergiesRaw = Array.isArray(row.food_allergies) ? (row.food_allergies as string[]) : [];
  const avoidRaw = Array.isArray(row.foods_to_avoid) ? (row.foods_to_avoid as string[]) : [];
  const favRaw = Array.isArray(row.favourite_foods) ? (row.favourite_foods as string[]) : [];
  const allergies = splitOther(allergiesRaw, FOOD_ALLERGY_OPTIONS);
  const avoid = splitOther(avoidRaw, FOODS_TO_AVOID_OPTIONS);
  const fav = splitOther(favRaw, FAVOURITE_FOOD_OPTIONS);
  const coachNotesRaw = (row.coach_notes as Partial<CoachNotes> | null) || {};

  return {
    ...fresh,
    assessmentDate: dbDay(row.assessment_date) || fresh.assessmentDate,
    dietPreferences: Array.isArray(row.diet_preferences) ? (row.diet_preferences as string[]) : [],
    // One cast each, not a validator: the API only ever stores the enum values
    // the schema accepts, and a stale row cannot carry anything else.
    dietaryPattern: (row.dietary_pattern as NutritionFormData['dietaryPattern']) || '',
    foodCulture: (row.food_culture as NutritionFormData['foodCulture']) || '',
    regionalCuisines: Array.isArray(row.regional_cuisines) ? (row.regional_cuisines as string[]) : [],
    mealTimingPreference: (row.meal_timing_preference as NutritionFormData['mealTimingPreference']) || '',
    foodAllergies: allergies.known, foodAllergyOther: allergies.other,
    foodsToAvoid: avoid.known, foodsToAvoidOther: avoid.other,
    foodsToAvoidReason: (row.foods_to_avoid_reason as NutritionFormData['foodsToAvoidReason']) || '',
    favouriteFoods: fav.known, favouriteFoodOther: fav.other,
    takesSupplements: typeof row.takes_supplements === 'boolean' ? row.takes_supplements : null,
    supplements: Array.isArray(row.supplements) ? row.supplements as NutritionFormData['supplements'] : [],
    digestiveIssues: Array.isArray(row.digestive_issues) ? row.digestive_issues as NutritionFormData['digestiveIssues'] : null,
    mealsPerDay: row.meals_per_day != null ? String(row.meals_per_day) : '',
    breakfastRegularity: (row.breakfast_regularity as NutritionFormData['breakfastRegularity']) || '',
    lunchRegularity: (row.lunch_regularity as NutritionFormData['lunchRegularity']) || '',
    dinnerRegularity: (row.dinner_regularity as NutritionFormData['dinnerRegularity']) || '',
    snacksPerDay: row.snacks_per_day != null ? String(row.snacks_per_day) : '',
    lateNightEating: typeof row.late_night_eating === 'boolean' ? row.late_night_eating : null,
    eatingOutFrequency: (row.eating_out_frequency as NutritionFormData['eatingOutFrequency']) || '',
    weekendEatingHabits: (row.weekend_eating_habits as NutritionFormData['weekendEatingHabits']) || '',
    eatingBehaviours: Array.isArray(row.eating_behaviours) ? (row.eating_behaviours as string[]) : [],
    waterIntakeLiters: row.water_intake_liters != null ? String(row.water_intake_liters) : '',
    teaCupsPerDay: row.tea_cups_per_day != null ? String(row.tea_cups_per_day) : '',
    coffeeCupsPerDay: row.coffee_cups_per_day != null ? String(row.coffee_cups_per_day) : '',
    softDrinksPerDay: row.soft_drinks_per_day != null ? String(row.soft_drinks_per_day) : '',
    juicesPerDay: row.juices_per_day != null ? String(row.juices_per_day) : '',
    cravings: Array.isArray(row.cravings) ? (row.cravings as string[]) : [],
    cravingFrequency: (row.craving_frequency as NutritionFormData['cravingFrequency']) || '',
    mealPreparer: (row.meal_preparer as NutritionFormData['mealPreparer']) || '',
    nutritionBudget: (row.nutrition_budget as NutritionFormData['nutritionBudget']) || '',
    medicalNotes: row.medical_notes ? String(row.medical_notes) : '',
    coachNotes: { ...fresh.coachNotes, ...coachNotesRaw },
  };
}

export default function PtNutritionAssessmentPage() {
  return (
    <Guard>
      <Suspense fallback={<div className="flex min-h-[60vh] items-center justify-center"><Loader2 size={28} className="animate-spin" style={{ color: '#852E4E' }} /></div>}>
        <NutritionContent />
      </Suspense>
    </Guard>
  );
}

function NutritionContent() {
  const router = useRouter();
  const sp = useSearchParams();
  const { toast } = useToast();
  const clientId = sp.get('client_id') || '';

  if (!clientId) return <ClientPicker title="Nutrition Assessment" icon={<Salad size={20} color="#fff" />} basePath="/pt-os/nutrition-assessment" />;
  return <NutritionHub key={clientId} clientId={clientId} router={router} toast={toast} />;
}

/* ─────────────────────────────────────────────────────── HUB (list + wizard) */
interface NutritionHubProps {
  clientId: string;
  router: ReturnType<typeof useRouter>;
  toast: ReturnType<typeof useToast>['toast'];
}

function NutritionHub({ clientId, toast }: NutritionHubProps) {
  const [clientName, setClientName] = useState('');
  const [assessments, setAssessments] = useState<Record<string, unknown>[]>([]);
  const [parq, setParq] = useState<ParqForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState<'list' | 'wizard'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [clientRes, listRes, parqRes] = await Promise.all([
        api.pt.client(clientId) as Promise<{ data?: Record<string, unknown> }>,
        api.progress.nutritionAssessments.list({ client_id: clientId }) as Promise<{ data?: Record<string, unknown>[] }>,
        // A PAR-Q read is context for the summary, never a reason to fail the page.
        api.progress.parqForms.list({ client_id: clientId }).catch(() => ({ data: [] as ParqForm[] })) as Promise<{ data?: ParqForm[] }>,
      ]);
      const c = clientRes?.data;
      if (!c) { setLoadError('Client not found.'); setLoading(false); return; }
      setClientName(String(c.name ?? ''));
      setAssessments(Array.isArray(listRes?.data) ? listRes.data : []);
      const forms = Array.isArray(parqRes?.data) ? parqRes.data : [];
      setParq(forms.find((f) => f.status !== 'draft') ?? null);
    } catch (err: unknown) {
      setLoadError(errorMessage(err, 'Failed to load client.'));
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => { loadData(); }, [loadData]);

  const openWizard = (id: string | null) => { setEditingId(id); setView('wizard'); };
  const closeWizard = (refresh: boolean) => { setView('list'); setEditingId(null); if (refresh) loadData(); };

  if (view === 'wizard') {
    const editing = editingId ? assessments.find((a) => String(a.id) === editingId) : null;
    return <NutritionWizard clientId={clientId} clientName={clientName} editing={editing || null} parq={parq} toast={toast} onDone={closeWizard} />;
  }

  return (
    <AssessmentHistoryHub
      title={`${clientName}'s Nutrition`}
      icon={<Salad size={18} />}
      emptyLabel="No nutrition assessments yet."
      loading={loading}
      loadError={loadError}
      onRetry={loadData}
      onNew={() => openWizard(null)}
      assessments={assessments}
      renderComparison={(initial, latest) => <NutritionComparison initial={initial} latest={latest} />}
      renderCard={(a) => (
        <AssessmentScoreCard
          key={String(a.id)} assessment={a}
          scoreKey="nutrition_score" readinessKey="nutrition_readiness"
          onClick={() => openWizard(String(a.id))}
        />
      )}
    />
  );
}

/* ─────────────────────────────────────────────────────── WIZARD */
interface NutritionWizardProps {
  clientId: string;
  clientName: string;
  editing: Record<string, unknown> | null;
  parq: ParqForm | null;
  toast: ReturnType<typeof useToast>['toast'];
  onDone: (refresh: boolean) => void;
}

function NutritionWizard({ clientId, clientName, editing, parq, toast, onDone }: NutritionWizardProps) {
  const assessmentId = editing ? String(editing.id) : null;
  const initial = useMemo(() => (editing ? formFromRow(editing) : initNutritionForm()), [editing]);

  const [form, setForm] = useState<NutritionFormData>(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  const [step, setStep] = useState<StepId>(1);
  const [reviewMode, setReviewMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const initFormRef = useRef<NutritionFormData>(initial);

  const draftKey = `nutrition-assessment-draft.v1:${clientId}:${assessmentId || 'new'}`;
  const isDirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(initFormRef.current), [form]);
  const { restore, clear, saveNow } = useAutoSaveDraft({ key: draftKey, data: form, isDirty });

  useEffect(() => {
    // Never lay a local draft over a record saved after it.
    const savedAt = editing ? Date.parse(String(editing.updated_at ?? editing.created_at ?? '')) || 0 : 0;
    const draft = restore(savedAt ? { notBefore: savedAt } : undefined);
    if (draft) { setForm({ ...initial, ...draft }); toast.info('Restored your unsaved draft.'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const set = useCallback(<K extends keyof NutritionFormData>(key: K, val: NutritionFormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  }, []);

  const analysis = useMemo(() => {
    const dietQualityScore = calcDietQualityScore(
      form.foodsToAvoid, form.favouriteFoods, form.cravings, form.cravingFrequency || null, form.eatingBehaviours,
      form.breakfastRegularity || null, form.lateNightEating
    );
    const protein = assessProtein(form.favouriteFoods, form.takesSupplements, form.supplements);
    const dailyFluidIntake = calcDailyFluidIntake(n(form.waterIntakeLiters), n(form.teaCupsPerDay), n(form.coffeeCupsPerDay), n(form.softDrinksPerDay), n(form.juicesPerDay));
    // Alcohol quantity is asked in Lifestyle; the server applies it.
    const hydrationScore = calcHydrationScore(n(form.waterIntakeLiters), n(form.softDrinksPerDay), null);
    const digestiveHealthScore = calcDigestiveHealthScore(form.digestiveIssues);
    const supplementScore = calcSupplementScore(form.takesSupplements, form.supplements);

    // Alcohol/Smoking risk inputs come from a cross-module lookup of the
    // client's latest Lifestyle Assessment — the backend fetches and applies
    // this authoritatively on save. The live wizard preview simply omits
    // those two risk factors until the assessment is saved and re-fetched.
    const riskInputs = {
      proteinAssessment: protein.assessment, hydrationScore, digestiveHealthScore,
      cravings: form.cravings, cravingFrequency: form.cravingFrequency || null,
      medicalConditions: null, medicalNotes: form.medicalNotes || null,
      alcoholStatus: null, smokingStatus: null,
    };
    const nutritionRiskScore = calcNutritionRiskScore(riskInputs);
    const riskFactors = buildNutritionRiskFactors(riskInputs);

    const nutritionScoreVal = calcNutritionScore(
      { dietQuality: dietQualityScore, protein: protein.score, hydration: hydrationScore, digestive: digestiveHealthScore, supplement: supplementScore },
      nutritionRiskScore
    );
    const nutritionReadiness = classifyNutritionReadiness(nutritionScoreVal);

    return {
      dietQualityScore, proteinScore: protein.score, proteinAssessment: protein.assessment,
      dailyFluidIntake, hydrationScore, digestiveHealthScore, supplementScore,
      nutritionRiskScore, riskFactors, nutritionScore: nutritionScoreVal, nutritionReadiness,
    };
  }, [form]);

  const handleNext = () => {
    const stepDef = STEPS.find((s) => s.id === step)!;
    const err = validateStep(step, form);
    setErrors((e) => ({ ...e, [stepDef.key]: err }));
    if (err) { toast.error(err); return; }
    if (step === 8) { setReviewMode(true); return; }
    setStep((s) => (s + 1) as StepId);
  };

  // The timeline offers exactly one forward jump, so route it through
  // handleNext() — a click must not skip that step's validation.
  const handleStepClick = (id: StepId) => {
    if (id === step + 1) { handleNext(); return; }
    setStep(id);
  };

  const handleBack = () => {
    if (reviewMode) { setReviewMode(false); return; }
    if (step > 1) { setStep((s) => (s - 1) as StepId); return; }
    if (isDirty && !window.confirm('Discard unsaved changes?')) return;
    onDone(false);
  };

  const handleSaveDraft = () => {
    const ok = saveNow();
    toast[ok ? 'success' : 'error'](ok ? 'Draft saved.' : 'Could not save draft — storage unavailable.');
  };

  const handleSubmit = async () => {
    // Back-navigation can leave an earlier step unanswered; check every step
    // before posting rather than trusting the one the user happens to be on.
    const allErrors: FormErrors = {};
    for (const s of STEPS) {
      const err = validateStep(s.id, form);
      if (err) allErrors[s.key] = err;
    }
    const firstInvalid = STEPS.find((s) => allErrors[s.key]);
    if (firstInvalid) {
      setErrors(allErrors);
      setReviewMode(false);
      setStep(firstInvalid.id);
      toast.error(allErrors[firstInvalid.key]!);
      return;
    }
    setSaving(true);
    try {
      const foodAllergies = [...form.foodAllergies, ...splitList(form.foodAllergyOther)];
      const foodsToAvoid = [...form.foodsToAvoid, ...splitList(form.foodsToAvoidOther)];
      const favouriteFoods = [...form.favouriteFoods, ...splitList(form.favouriteFoodOther)];

      const payload: Record<string, unknown> = {
        // Blank is sent as null (or []) so an edit can clear an answer. The
        // fields this wizard does not ask stay undefined, so an older value is kept.
        client_id: clientId,
        assessment_date: form.assessmentDate,
        diet_preferences: form.dietPreferences,
        dietary_pattern: form.dietaryPattern || null,
        food_culture: form.foodCulture || null,
        regional_cuisines: form.regionalCuisines,
        meal_timing_preference: form.mealTimingPreference || null,
        food_allergies: foodAllergies,
        foods_to_avoid: foodsToAvoid,
        foods_to_avoid_reason: form.foodsToAvoidReason || null,
        favourite_foods: favouriteFoods,
        takes_supplements: form.takesSupplements ?? null,
        supplements: form.supplements,
        digestive_issues: form.digestiveIssues,
        meals_per_day: n(form.mealsPerDay) ?? null,
        breakfast_regularity: form.breakfastRegularity || null,
        lunch_regularity: form.lunchRegularity || null,
        dinner_regularity: form.dinnerRegularity || null,
        snacks_per_day: n(form.snacksPerDay) ?? null,
        late_night_eating: form.lateNightEating ?? null,
        eating_out_frequency: form.eatingOutFrequency || null,
        weekend_eating_habits: form.weekendEatingHabits || null,
        eating_behaviours: form.eatingBehaviours,
        water_intake_liters: n(form.waterIntakeLiters) ?? null,
        tea_cups_per_day: n(form.teaCupsPerDay) ?? null,
        coffee_cups_per_day: n(form.coffeeCupsPerDay) ?? null,
        soft_drinks_per_day: n(form.softDrinksPerDay) ?? null,
        juices_per_day: n(form.juicesPerDay) ?? null,
        cravings: form.cravings,
        craving_frequency: form.cravingFrequency || null,
        meal_preparer: form.mealPreparer || null,
        nutrition_budget: form.nutritionBudget || null,
        medical_notes: form.medicalNotes || null,
        coach_notes: form.coachNotes,
      };

      if (assessmentId) {
        await api.progress.nutritionAssessments.update(assessmentId, payload);
        toast.success('Assessment updated.');
      } else {
        await api.progress.nutritionAssessments.create(payload);
        toast.success('Assessment saved.');
      }
      clear();
      onDone(true);
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to save assessment.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pb-28">
      {/* The shared hero, as on Consent, PAR-Q, Fitness and Goal. This page
          had its own plain header, and a Cancel that discarded the wizard
          without the "Discard changes?" check Back makes; Back on the first
          step is the way out now. */}
      <div className="mx-auto max-w-3xl pt-1">
        <PageHero icon={<Salad size={18} />} title={assessmentId ? 'Edit Assessment' : 'New Assessment'}>
          {!reviewMode && <StepperTimeline steps={STEPS} current={step} onStep={handleStepClick} />}
        </PageHero>
      </div>

      <div className="mx-auto max-w-3xl py-6 space-y-5">
        {!reviewMode ? (
          <m.div key={step} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }}>
            {step === 1 && (
              <div className="space-y-6">
                <AssessmentDateField value={form.assessmentDate} onChange={(v) => set('assessmentDate', v)} />
                <StepDietPreference form={form} set={set} error={errors.dietPreference} />
              </div>
            )}
            {step === 2 && <StepFoodRestrictions form={form} set={set} error={errors.foodRestrictions} />}
            {step === 3 && <StepFavouriteFoods form={form} set={set} error={errors.favouriteFoods} />}
            {step === 4 && <StepSupplements form={form} set={set} error={errors.supplements} />}
            {step === 5 && <StepDigestiveHealth form={form} set={set} />}
            {step === 6 && <StepMealPatternBehaviour form={form} set={set} error={errors.mealPatternBehaviour} />}
            {step === 7 && <StepHydrationCravings form={form} set={set} error={errors.hydrationCravings} />}
            {step === 8 && (
              <StepContext
                form={form}
                set={set}
                clientId={clientId}
                parq={parq}
                legacyMedicalConditions={Array.isArray(editing?.medical_conditions)
                  ? editing.medical_conditions as string[] : []}
              />
            )}
          </m.div>
        ) : (
          <m.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }} className="space-y-5">
            <NutritionDashboard scores={analysis} />
            <NutritionRiskBadges riskFactors={analysis.riskFactors} />
            <CoachNotesPanel
                fields={COACH_NOTE_FIELDS}
                notes={form.coachNotes}
                onChange={(key, value) => set('coachNotes', { ...form.coachNotes, [key]: value })}
              />
          </m.div>
        )}
      </div>

      <div className="page-action-bar" style={{ background: 'var(--bg-card)', backdropFilter: 'blur(20px)', borderTop: '1px solid var(--border)' }}>
        <div className="mx-auto max-w-3xl px-5 sm:px-8 py-3.5 flex items-center justify-between gap-3">
          <Button variant="outline" iconLeft={<ArrowLeft size={14} />} onClick={handleBack}>Back</Button>
          <div className="flex items-center gap-3">
            <Button variant="ghost" onClick={handleSaveDraft}>Save Draft</Button>
            {!reviewMode ? (
              <Button
                iconLeft={<ArrowRight size={14} />}
                onClick={handleNext}
                style={{ background: 'linear-gradient(135deg, #A33757, #852E4E)', color: '#fff' }}
              >
                {step === 8 ? 'Review' : 'Next'}
              </Button>
            ) : (
              <Button
                iconLeft={!saving ? <Check size={14} /> : undefined}
                loading={saving} disabled={saving}
                onClick={handleSubmit}
                style={{ background: 'linear-gradient(135deg, #A33757, #852E4E)', color: '#fff' }}
              >
                {saving ? 'Saving...' : assessmentId ? 'Update Assessment' : 'Save Assessment'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
