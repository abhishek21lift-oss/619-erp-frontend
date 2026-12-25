'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { m } from 'framer-motion';
import {
  ArrowRight, Check, HeartPulse,
} from 'lucide-react';
import Guard from '@/components/Guard';
import ClientPicker from '@/components/pt-os/shared/ClientPicker';
import { api } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { useAutoSaveDraft } from '@/hooks/useAutoSaveDraft';
import {
  classifySleep, calcStressScore, classifyHydration, classifyActivity,
  calcNutritionScore, calcRecoveryScore, classifyRisk, calcHabitRiskScore,
  buildLifestyleRiskFactors, calcLifestyleScore, classifyLifestyleReadiness,
  STRESS_MANAGEMENT_OPTIONS,
} from '@/lib/lifestyle-calculations';
import type { BreakfastHabit, StressManagementTechnique, OccupationType } from '@/lib/lifestyle-calculations';
import { STEPS, initLifestyleForm, n, COACH_NOTE_FIELDS, unsetSliders } from '@/components/pt-os/lifestyle-assessment/types';
import type { LifestyleFormData, FormErrors, StepId, CoachNotes } from '@/components/pt-os/lifestyle-assessment/types';
import AssessmentHistoryHub from '@/components/pt-os/shared/AssessmentHistoryHub';
import {
  AssessmentLoading, AssessmentWizardFrame, WizardPrimaryButton,
} from '@/components/pt-os/shared/AssessmentWizardFrame';
import StepSleep from '@/components/pt-os/lifestyle-assessment/StepSleep';
import StepStress from '@/components/pt-os/lifestyle-assessment/StepStress';
import StepOccupationActivity from '@/components/pt-os/lifestyle-assessment/StepOccupationActivity';
import AssessmentDateField, { assessmentDateIssue } from '@/components/pt-os/shared/AssessmentDateField';
import { rangeIssue } from '@/lib/forms/ranges';
import StepSmokingAlcohol from '@/components/pt-os/lifestyle-assessment/StepSmokingAlcohol';
import StepAdditionalFactors from '@/components/pt-os/lifestyle-assessment/StepAdditionalFactors';
import LifestyleDashboard from '@/components/pt-os/lifestyle-assessment/LifestyleDashboard';
import HabitRiskBadges from '@/components/pt-os/lifestyle-assessment/HabitRiskBadges';
import WeeklyHabitGoals from '@/components/pt-os/lifestyle-assessment/WeeklyHabitGoals';
import CoachNotesPanel from '@/components/pt-os/shared/CoachNotesPanel';
import LifestyleComparison from '@/components/pt-os/lifestyle-assessment/LifestyleComparison';
import AssessmentScoreCard from '@/components/pt-os/shared/AssessmentScoreCard';
import { errorMessage } from '@/lib/forms/errors';
import { dbDay } from '@/lib/format';
import type { ClientInterview } from '@/lib/journey';

const EASE = [0.16, 1, 0.3, 1] as const;

function validateStep(id: StepId, form: LifestyleFormData): string | undefined {
  if (id === 1) return assessmentDateIssue(form.assessmentDate);
  if (id === 4 && !form.smokingStatus) return 'Please select a smoking status.';
  if (id === 4 && !form.alcoholStatus) return 'Please select an alcohol status.';
  if (id === 4) {
    return rangeIssue(['Cigarettes per day', form.cigarettesPerDay, 0, 100], ['Years of smoking', form.yearsSmoking, 0, 80],
      ['Drinks per week', form.drinksPerWeek, 0, 100]);
  }
  return undefined;
}

interface NutritionHabits {
  waterIntakeLiters: string;
  mealFrequency: string;
  breakfastHabit: BreakfastHabit | '';
  lateNightEating: boolean | null;
}

/** The water and meal answers an older Lifestyle record still holds. */
function legacyHabits(row: Record<string, unknown> | null): NutritionHabits {
  return {
    waterIntakeLiters: row?.water_intake_liters != null ? String(row.water_intake_liters) : '',
    mealFrequency: row?.meal_frequency != null ? String(row.meal_frequency) : '',
    breakfastHabit: (row?.breakfast_habit as BreakfastHabit) || '',
    lateNightEating: typeof row?.late_night_eating === 'boolean' ? row.late_night_eating : null,
  };
}

/** Nutrition owns water and meals; a Lifestyle record's own answers are the
 *  per-field fallback, the same order as the API's resolveNutritionHabits. */
function withNutrition(nutrition: NutritionHabits | null, legacy: NutritionHabits): NutritionHabits {
  return {
    waterIntakeLiters: nutrition?.waterIntakeLiters || legacy.waterIntakeLiters || '',
    mealFrequency: nutrition?.mealFrequency || legacy.mealFrequency || '',
    breakfastHabit: nutrition?.breakfastHabit || legacy.breakfastHabit || '',
    lateNightEating: nutrition?.lateNightEating ?? legacy.lateNightEating,
  };
}

function formFromRow(row: Record<string, unknown>): LifestyleFormData {
  const fresh = initLifestyleForm();
  const coachNotesRaw = (row.coach_notes as Partial<CoachNotes> | null) || {};
  return {
    ...fresh,
    assessmentDate: dbDay(row.assessment_date) || fresh.assessmentDate,
    sleepDurationHours: row.sleep_duration_hours != null ? String(row.sleep_duration_hours) : fresh.sleepDurationHours,
    bedTime: row.bed_time ? String(row.bed_time).slice(0, 5) : '',
    wakeTime: row.wake_time ? String(row.wake_time).slice(0, 5) : '',
    sleepQuality: row.sleep_quality != null ? String(row.sleep_quality) : '',
    stressLevel: row.stress_level != null ? String(row.stress_level) : fresh.stressLevel,
    mentalHealthPerception: row.mental_health_perception != null ? String(row.mental_health_perception) : fresh.mentalHealthPerception,
    stressManagementTechniques: Array.isArray(row.stress_management_techniques)
      ? (row.stress_management_techniques as string[])
          .filter((v): v is StressManagementTechnique => STRESS_MANAGEMENT_OPTIONS.some((o) => o.value === v))
      : [],
    dailyStepsBracket: (row.daily_steps_bracket as LifestyleFormData['dailyStepsBracket']) || '',
    smokingStatus: (row.smoking_status as LifestyleFormData['smokingStatus']) || '',
    cigarettesPerDay: row.cigarettes_per_day != null ? String(row.cigarettes_per_day) : '',
    yearsSmoking: row.years_smoking != null ? String(row.years_smoking) : '',
    alcoholStatus: (row.alcohol_status as LifestyleFormData['alcoholStatus']) || '',
    drinksPerWeek: row.drinks_per_week != null ? String(row.drinks_per_week) : '',
    screenTimeBracket: (row.screen_time_bracket as LifestyleFormData['screenTimeBracket']) || '',
    travelFrequency: (row.travel_frequency as LifestyleFormData['travelFrequency']) || '',
    energyLevel: row.energy_level != null ? String(row.energy_level) : fresh.energyLevel,
    recoveryQuality: (row.recovery_quality as LifestyleFormData['recoveryQuality']) || '',
    coachNotes: { ...fresh.coachNotes, ...coachNotesRaw },
  };
}

export default function PtLifestyleAssessmentPage() {
  return (
    <Guard>
      <Suspense fallback={<AssessmentLoading />}>
        <LifestyleContent />
      </Suspense>
    </Guard>
  );
}

function LifestyleContent() {
  const router = useRouter();
  const sp = useSearchParams();
  const { toast } = useToast();
  const clientId = sp.get('client_id') || '';

  if (!clientId) return <ClientPicker title="Lifestyle" icon={<HeartPulse size={20} color="#fff" />} basePath="/pt-os/lifestyle-assessment" />;
  return <LifestyleHub key={clientId} clientId={clientId} router={router} toast={toast} />;
}

/* ─────────────────────────────────────────────────────── HUB (list + wizard) */
interface LifestyleHubProps {
  clientId: string;
  router: ReturnType<typeof useRouter>;
  toast: ReturnType<typeof useToast>['toast'];
}

function LifestyleHub({ clientId, toast }: LifestyleHubProps) {
  const [clientName, setClientName] = useState('');
  const [assessments, setAssessments] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState<'list' | 'wizard'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);

  // Water and meals are asked in Nutrition; this wizard scores them from the
  // latest Nutrition assessment (as the API does on save).
  const [nutritionHabits, setNutritionHabits] = useState<NutritionHabits | null>(null);
  // Occupation is owned by the Interview and shown read-only for activity
  // scoring; the programme level is owned by PT Enrolment.
  const [interviewOccupation, setInterviewOccupation] = useState<string | null>(null);
  const [enrolmentLevel, setEnrolmentLevel] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [clientRes, listRes, nutritionRes, interviewsRes] = await Promise.all([
        api.pt.client(clientId) as Promise<{ data?: Record<string, unknown> }>,
        api.progress.lifestyleAssessments.list({ client_id: clientId }) as Promise<{ data?: Record<string, unknown>[] }>,
        api.progress.nutritionAssessments.list({ client_id: clientId }) as Promise<{ data?: Record<string, unknown>[] }>,
        api.pt.interviews.list(clientId) as Promise<{ data?: ClientInterview[] }>,
      ]);
      const c = clientRes?.data;
      if (!c) { setLoadError('Client not found.'); setLoading(false); return; }
      setClientName(String(c.name ?? ''));
      const level = c.workout_experience_level;
      setEnrolmentLevel(level != null && String(level).trim() !== '' ? String(level) : null);
      const interviews = Array.isArray(interviewsRes?.data) ? interviewsRes.data : [];
      const withOccupation = interviews.filter((row) => row.occupation_type);
      const sourced = withOccupation.find((row) => row.status === 'completed') ?? withOccupation[0] ?? null;
      setInterviewOccupation(sourced?.occupation_type ?? null);
      setAssessments(Array.isArray(listRes?.data) ? listRes.data : []);
      const latestNutrition = (nutritionRes?.data ?? [])[0];
      setNutritionHabits(latestNutrition ? {
        waterIntakeLiters: latestNutrition.water_intake_liters != null ? String(latestNutrition.water_intake_liters) : '',
        mealFrequency: latestNutrition.meals_per_day != null ? String(latestNutrition.meals_per_day) : '',
        breakfastHabit: (latestNutrition.breakfast_regularity as BreakfastHabit) || '',
        lateNightEating: typeof latestNutrition.late_night_eating === 'boolean' ? latestNutrition.late_night_eating : null,
      } : null);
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
    return <LifestyleWizard clientId={clientId} clientName={clientName} editing={editing || null} nutritionHabits={nutritionHabits}
      interviewOccupation={interviewOccupation} enrolmentLevel={enrolmentLevel} toast={toast} onDone={closeWizard} />;
  }

  return (
    <AssessmentHistoryHub
      title={`${clientName}'s Lifestyle`}
      icon={<HeartPulse size={18} />}
      emptyLabel="No lifestyle assessments yet."
      loading={loading}
      loadError={loadError}
      onRetry={loadData}
      onNew={() => openWizard(null)}
      assessments={assessments}
      renderComparison={(initial, latest) => <LifestyleComparison initial={initial} latest={latest} />}
      renderCard={(a) => (
        <AssessmentScoreCard
          key={String(a.id)} assessment={a}
          scoreKey="lifestyle_score" readinessKey="lifestyle_readiness"
          onClick={() => openWizard(String(a.id))}
        />
      )}
    />
  );
}

/* ─────────────────────────────────────────────────────── WIZARD */
interface LifestyleWizardProps {
  clientId: string;
  clientName: string;
  editing: Record<string, unknown> | null;
  nutritionHabits: NutritionHabits | null;
  interviewOccupation: string | null;
  enrolmentLevel: string | null;
  toast: ReturnType<typeof useToast>['toast'];
  onDone: (refresh: boolean) => void;
}

function LifestyleWizard({
  clientId, clientName, editing, nutritionHabits, interviewOccupation, enrolmentLevel, toast, onDone,
}: LifestyleWizardProps) {
  const assessmentId = editing ? String(editing.id) : null;
  const initial = useMemo(() => (editing ? formFromRow(editing) : initLifestyleForm()), [editing]);
  const snapshotOccupation = editing && editing.occupation_type != null && String(editing.occupation_type).trim() !== ''
    ? String(editing.occupation_type)
    : null;
  const occupation = interviewOccupation ?? snapshotOccupation;
  const occupationSource: 'interview' | 'snapshot' | null = interviewOccupation ? 'interview' : snapshotOccupation ? 'snapshot' : null;
  // The live preview reads the same answers the API will: latest Nutrition
  // first, then an older Lifestyle record's own.
  const habits = useMemo(() => withNutrition(nutritionHabits, legacyHabits(editing)), [nutritionHabits, editing]);

  const [form, setForm] = useState<LifestyleFormData>(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  const [step, setStep] = useState<StepId>(1);
  const [reviewMode, setReviewMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const initFormRef = useRef<LifestyleFormData>(initial);

  // v2: occupation, sitting hours and meal regularity moved to the Interview.
  const draftKey = `lifestyle-assessment-draft.v2:${clientId}:${assessmentId || 'new'}`;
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

  const set = useCallback(<K extends keyof LifestyleFormData>(key: K, val: LifestyleFormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  }, []);

  const analysis = useMemo(() => {
    const sleep = classifySleep(n(form.sleepDurationHours), n(form.sleepQuality));
    const stressScore = calcStressScore(n(form.stressLevel));
    // Water and meals are never asked here; they come from the latest
    // Nutrition assessment, or an older Lifestyle record when Nutrition has
    // no answer. The preview reads the same values the API will store.
    const hydration = classifyHydration(n(habits.waterIntakeLiters));
    const activity = classifyActivity(form.dailyStepsBracket || null, occupation as OccupationType | null);
    const nutritionScore = calcNutritionScore(n(habits.mealFrequency), habits.breakfastHabit || null, habits.lateNightEating);
    const recoveryScore = calcRecoveryScore(sleep.score, stressScore, n(form.energyLevel), form.recoveryQuality || null);
    const sedentaryRisk = classifyRisk(activity.score);
    const recoveryRisk = classifyRisk(recoveryScore);
    const habitInputs = {
      smokingStatus: form.smokingStatus || null, alcoholStatus: form.alcoholStatus || null,
      sleepScore: sleep.score, stressScore, hydrationScore: hydration.score, activityScore: activity.score, nutritionScore,
    };
    const habitRiskScore = calcHabitRiskScore(habitInputs);
    const riskFactors = buildLifestyleRiskFactors(habitInputs);
    const lifestyleScore = calcLifestyleScore(
      { sleep: sleep.score, stress: stressScore, hydration: hydration.score, activity: activity.score, nutrition: nutritionScore, recovery: recoveryScore },
      habitRiskScore,
    );
    const lifestyleReadiness = classifyLifestyleReadiness(lifestyleScore);
    return {
      sleepScore: sleep.score, stressScore, hydrationScore: hydration.score, activityScore: activity.score,
      nutritionScore, recoveryScore, sedentaryRisk, recoveryRisk, habitRiskScore, riskFactors, lifestyleScore, lifestyleReadiness,
    };
  }, [form, habits, occupation]);

  const handleNext = () => {
    const stepDef = STEPS.find((s) => s.id === step)!;
    const err = validateStep(step, form);
    setErrors((e) => ({ ...e, [stepDef.key]: err }));
    if (err) { toast.error(err); return; }
    // The sliders are optional, but their knob sits at a value whether or not
    // the client answered; passing Next silently records "Not set" as null.
    const untouched = unsetSliders(step, form);
    if (untouched.length && !window.confirm(
      `${untouched.join(' and ')} ${untouched.length === 1 ? 'is' : 'are'} still "Not set". Continue without ${untouched.length === 1 ? 'it' : 'them'}?`,
    )) return;
    if (step === STEPS.length) { setReviewMode(true); return; }
    setStep((s) => (s + 1) as StepId);
  };

  // Deep-audit finding (shared with the PAR-Q/Informed Consent wizards):
  // The stepper's own click handler lets a click jump one step
  // ahead of `current`, and this used to be wired straight to `setStep`,
  // bypassing handleNext()'s validateStep() call. The one forward jump the
  // timeline can ever offer is exactly `step + 1` (ids here have no gaps), so
  // route it through handleNext() instead of duplicating its validation. Any
  // other click is backward (or the current step) and stays a plain, unguarded
  // setStep.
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

  const handleDelete = async () => {
    if (!assessmentId) return;
    if (!window.confirm('Delete this assessment? This cannot be undone.')) return;
    setSaving(true);
    try {
      await api.progress.lifestyleAssessments.delete(assessmentId);
      clear();
      toast.success('Assessment deleted.');
      onDone(true);
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to delete assessment.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async () => {
    setSaving(true);
    try {
      // Every field this wizard asks is sent, as null when it is blank, so an
      // edit can clear an answer — `undefined` used to drop the key and the
      // old value stayed. Occupation, sitting hours and meal regularity belong
      // to the Interview; water, food preference and meals to Nutrition; and
      // motivation to Goal. They are not sent, so an older assessment keeps
      // what it recorded.
      const payload: Record<string, unknown> = {
        client_id: clientId,
        assessment_date: form.assessmentDate,
        sleep_duration_hours: n(form.sleepDurationHours) ?? null,
        bed_time: form.bedTime || null,
        wake_time: form.wakeTime || null,
        sleep_quality: n(form.sleepQuality) ?? null,
        stress_level: n(form.stressLevel) ?? null,
        mental_health_perception: n(form.mentalHealthPerception) ?? null,
        stress_management_techniques: form.stressManagementTechniques.length ? form.stressManagementTechniques : null,
        daily_steps_bracket: form.dailyStepsBracket || null,
        smoking_status: form.smokingStatus || null,
        cigarettes_per_day: form.smokingStatus && form.smokingStatus !== 'never' ? n(form.cigarettesPerDay) ?? null : null,
        years_smoking: form.smokingStatus && form.smokingStatus !== 'never' ? n(form.yearsSmoking) ?? null : null,
        alcohol_status: form.alcoholStatus || null,
        drinks_per_week: form.alcoholStatus && form.alcoholStatus !== 'never' ? n(form.drinksPerWeek) ?? null : null,
        screen_time_bracket: form.screenTimeBracket || null,
        travel_frequency: form.travelFrequency || null,
        energy_level: n(form.energyLevel) ?? null,
        recovery_quality: form.recoveryQuality || null,
        coach_notes: form.coachNotes,
      };

      if (assessmentId) {
        await api.progress.lifestyleAssessments.update(assessmentId, payload);
        toast.success('Assessment updated.');
      } else {
        await api.progress.lifestyleAssessments.create(payload);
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
    <AssessmentWizardFrame
      icon={<HeartPulse size={18} />}
      title={assessmentId ? 'Edit Assessment' : 'New Assessment'}
      steps={STEPS}
      current={step}
      onStep={handleStepClick}
      reviewMode={reviewMode}
      onBack={handleBack}
      onSaveDraft={handleSaveDraft}
      onDelete={assessmentId ? handleDelete : undefined}
      deleteDisabled={saving}
      actions={!reviewMode ? (
        <WizardPrimaryButton iconLeft={<ArrowRight size={14} />} onClick={handleNext}>
          {step === STEPS.length ? 'Review' : 'Next'}
        </WizardPrimaryButton>
      ) : (
        <WizardPrimaryButton
          iconLeft={!saving ? <Check size={14} /> : undefined}
          loading={saving} disabled={saving}
          onClick={handleSubmit}
        >
          {saving ? 'Saving...' : assessmentId ? 'Update Assessment' : 'Save Assessment'}
        </WizardPrimaryButton>
      )}
    >
      {!reviewMode ? (
        <m.div key={step} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }}>
          {step === 1 && (
            <div className="space-y-6">
              <AssessmentDateField value={form.assessmentDate} onChange={(v) => set('assessmentDate', v)} />
              <StepSleep form={form} set={set} error={errors.sleep} />
            </div>
          )}
          {step === 2 && <StepStress form={form} set={set} />}
          {step === 3 && (
            <StepOccupationActivity
              form={form}
              set={set}
              error={errors.occupationActivity}
              clientId={clientId}
              occupation={occupation}
              occupationSource={occupationSource}
              enrolmentLevel={enrolmentLevel}
            />
          )}
          {step === 4 && <StepSmokingAlcohol form={form} set={set} error={errors.smokingAlcohol} />}
          {step === 5 && <StepAdditionalFactors form={form} set={set} />}
        </m.div>
      ) : (
        <m.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }} className="space-y-5">
          <LifestyleDashboard scores={analysis} />
          <HabitRiskBadges riskFactors={analysis.riskFactors} />
          <WeeklyHabitGoals
            sleepDurationHours={n(form.sleepDurationHours)}
            waterIntakeLiters={n(habits.waterIntakeLiters)}
            dailyStepsBracket={form.dailyStepsBracket || null}
            stressLevel={n(form.stressLevel)}
            mealFrequency={n(habits.mealFrequency)}
          />
          <CoachNotesPanel
              fields={COACH_NOTE_FIELDS}
              notes={form.coachNotes}
              onChange={(key, value) => set('coachNotes', { ...form.coachNotes, [key]: value })}
            />
        </m.div>
      )}
    </AssessmentWizardFrame>
  );
}
