'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { m } from 'framer-motion';
import { ArrowRight, Check, Move } from 'lucide-react';
import Guard from '@/components/Guard';
import ClientPicker from '@/components/pt-os/shared/ClientPicker';
import { api } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { useAutoSaveDraft } from '@/hooks/useAutoSaveDraft';
import { calcMobilityScore, classifyMobility, calcMobilityReferrals } from '@/lib/mobility-calculations';
import ReferralBanner from '@/components/pt-os/shared/ReferralBanner';
import {
  STEPS, initMobilityForm, n, unscoredBodyRegions, unscoredMobilityTests,
  bodyRegionsFromStored, mobilityTestsFromStored,
} from '@/components/pt-os/mobility-assessment/types';
import type { MobilityFormData, StepId } from '@/components/pt-os/mobility-assessment/types';
import AssessmentHistoryHub from '@/components/pt-os/shared/AssessmentHistoryHub';
import {
  AssessmentLoading, AssessmentWizardFrame, WizardPrimaryButton,
} from '@/components/pt-os/shared/AssessmentWizardFrame';
import StepBodyRegions from '@/components/pt-os/mobility-assessment/StepBodyRegions';
import StepFunctionalTests from '@/components/pt-os/mobility-assessment/StepFunctionalTests';
import StepPerformanceMetrics from '@/components/pt-os/mobility-assessment/StepPerformanceMetrics';
import MobilityDashboard from '@/components/pt-os/mobility-assessment/MobilityDashboard';
import MobilityComparison from '@/components/pt-os/mobility-assessment/MobilityComparison';
import MobilityCard from '@/components/pt-os/mobility-assessment/MobilityCard';
import { errorMessage } from '@/lib/forms/errors';
import AssessmentDateField, { assessmentDateIssue } from '@/components/pt-os/shared/AssessmentDateField';
import { rangeIssue } from '@/lib/forms/ranges';
import { dbDay } from '@/lib/format';

const EASE = [0.16, 1, 0.3, 1] as const;

/** What each step needs before it can be left, and before the form can be
 *  saved. Scores are deliberately not defaulted, so the wizard has to ask. */
function validateStep(id: StepId, form: MobilityFormData): string | undefined {
  if (id === 1) {
    const dateErr = assessmentDateIssue(form.assessmentDate);
    if (dateErr) return dateErr;
    const missing = unscoredBodyRegions(form);
    if (missing) return `Score every body region before continuing — ${missing} still unscored.`;
  }
  if (id === 2) {
    const missing = unscoredMobilityTests(form);
    if (missing) return `Score every movement screen before continuing — ${missing} still unscored.`;
  }
  if (id === 3) {
    return rangeIssue(['Grip strength', form.gripStrengthKg, 1, 150, 'kg'], ['Vertical jump', form.verticalJumpCm, 1, 150, 'cm'],
      ['Balance test', form.balanceTestSeconds, 0, 600, 's'], ['Reaction time', form.reactionTimeMs, 50, 3000, 'ms']);
  }
  return undefined;
}

function formFromRow(row: Record<string, unknown>): MobilityFormData {
  const fresh = initMobilityForm();
  return {
    ...fresh,
    assessmentDate: dbDay(row.assessment_date) || fresh.assessmentDate,
    bodyRegions: bodyRegionsFromStored(row.body_regions),
    mobilityTests: mobilityTestsFromStored(row.mobility_tests),
    gripStrengthKg: row.grip_strength_kg != null ? String(row.grip_strength_kg) : '',
    verticalJumpCm: row.vertical_jump_cm != null ? String(row.vertical_jump_cm) : '',
    sitReachCm: row.sit_reach_cm != null ? String(row.sit_reach_cm) : '',
    balanceTestSeconds: row.balance_test_seconds != null ? String(row.balance_test_seconds) : '',
    reactionTimeMs: row.reaction_time_ms != null ? String(row.reaction_time_ms) : '',
    performanceNotes: row.performance_notes ? String(row.performance_notes) : '',
  };
}

export default function PtMobilityAssessmentPage() {
  return (
    <Guard>
      <Suspense fallback={<AssessmentLoading />}>
        <MobilityContent />
      </Suspense>
    </Guard>
  );
}

function MobilityContent() {
  const router = useRouter();
  const sp = useSearchParams();
  const { toast } = useToast();
  const clientId = sp.get('client_id') || '';

  if (!clientId) return <ClientPicker title="Mobility Assessment" icon={<Move size={20} color="#fff" />} basePath="/pt-os/mobility-assessment" />;
  return <MobilityHub key={clientId} clientId={clientId} router={router} toast={toast} />;
}

/* ─────────────────────────────────────────────────────── HUB (list + wizard) */
interface MobilityHubProps {
  clientId: string;
  router: ReturnType<typeof useRouter>;
  toast: ReturnType<typeof useToast>['toast'];
}

function MobilityHub({ clientId, toast }: MobilityHubProps) {
  const [clientName, setClientName] = useState('');
  const [assessments, setAssessments] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState<'list' | 'wizard'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [clientRes, listRes] = await Promise.all([
        api.pt.client(clientId) as Promise<{ data?: Record<string, unknown> }>,
        api.progress.mobilityPerformanceAssessments.list({ client_id: clientId }) as Promise<{ data?: Record<string, unknown>[] }>,
      ]);
      const c = clientRes?.data;
      if (!c) { setLoadError('Client not found.'); setLoading(false); return; }
      setClientName(String(c.name ?? ''));
      setAssessments(Array.isArray(listRes?.data) ? listRes.data : []);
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
    return <MobilityWizard clientId={clientId} clientName={clientName} editing={editing || null} toast={toast} onDone={closeWizard} />;
  }

  return (
    <AssessmentHistoryHub
      title={`${clientName}'s Mobility`}
      icon={<Move size={18} />}
      emptyLabel="No mobility assessments yet."
      loading={loading}
      loadError={loadError}
      onRetry={loadData}
      onNew={() => openWizard(null)}
      assessments={assessments}
      renderComparison={(initial, latest) => <MobilityComparison initial={initial} latest={latest} />}
      renderCard={(a) => <MobilityCard key={String(a.id)} assessment={a} onClick={() => openWizard(String(a.id))} />}
    />
  );
}

/* ─────────────────────────────────────────────────────── WIZARD */
interface MobilityWizardProps {
  clientId: string;
  clientName: string;
  editing: Record<string, unknown> | null;
  toast: ReturnType<typeof useToast>['toast'];
  onDone: (refresh: boolean) => void;
}

function MobilityWizard({ clientId, clientName, editing, toast, onDone }: MobilityWizardProps) {
  const assessmentId = editing ? String(editing.id) : null;
  const initial = useMemo(() => (editing ? formFromRow(editing) : initMobilityForm()), [editing]);

  const [form, setForm] = useState<MobilityFormData>(initial);
  const [step, setStep] = useState<StepId>(1);
  const [reviewMode, setReviewMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const initFormRef = useRef<MobilityFormData>(initial);
  // The legacy sit-and-reach value as stored, so an unchanged form does not
  // post it back to a field Fitness Testing owns.
  const initialSitReachRef = useRef(n(initial.sitReachCm));

  const draftKey = `mobility-assessment-draft.v1:${clientId}:${assessmentId || 'new'}`;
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

  const set = useCallback(<K extends keyof MobilityFormData>(key: K, val: MobilityFormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  }, []);

  const analysis = useMemo(() => {
    const mobilityScore = calcMobilityScore(form.bodyRegions, form.mobilityTests);
    const mobilityCategory = classifyMobility(mobilityScore, form.bodyRegions, form.mobilityTests);
    const referrals = calcMobilityReferrals(form.bodyRegions, form.mobilityTests);
    return { mobilityScore, mobilityCategory, referrals };
  }, [form.bodyRegions, form.mobilityTests]);

  const handleNext = () => {
    const err = validateStep(step, form);
    if (err) { toast.error(err); return; }
    if (step === 3) { setReviewMode(true); return; }
    setStep((s) => (s + 1) as StepId);
  };

  // The timeline offers exactly one forward jump (step + 1), so route that
  // through handleNext() — a click must not skip the score check. Backward
  // clicks are re-viewing an answered step and stay unguarded.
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
      await api.progress.mobilityPerformanceAssessments.delete(assessmentId);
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
    // Back-navigation can leave an earlier step unanswered, and a loaded
    // record may predate the unscored state. Check every step before posting.
    const allErrors: Partial<Record<StepId, string>> = {};
    for (const s of STEPS) {
      const err = validateStep(s.id, form);
      if (err) allErrors[s.id] = err;
    }
    const firstInvalid = STEPS.find((s) => allErrors[s.id]);
    if (firstInvalid) {
      setReviewMode(false);
      setStep(firstInvalid.id);
      toast.error(allErrors[firstInvalid.id]!);
      return;
    }
    setSaving(true);
    try {
      // Blank goes as null so an edit can clear a value — `undefined` dropped
      // the key and the old number stayed.
      const payload: Record<string, unknown> = {
        client_id: clientId,
        assessment_date: form.assessmentDate,
        body_regions: form.bodyRegions,
        mobility_tests: form.mobilityTests,
        grip_strength_kg: n(form.gripStrengthKg) ?? null,
        vertical_jump_cm: n(form.verticalJumpCm) ?? null,
        // Only a cleared legacy value is sent (as null); an unchanged one is
        // omitted, because Fitness Testing owns the field and a non-null
        // write here is refused with 422 FIELD_MOVED.
        ...(n(form.sitReachCm) !== initialSitReachRef.current
          ? { sit_reach_cm: n(form.sitReachCm) }
          : {}),
        balance_test_seconds: n(form.balanceTestSeconds) ?? null,
        reaction_time_ms: n(form.reactionTimeMs) ?? null,
        performance_notes: form.performanceNotes.trim() || null,
      };

      if (assessmentId) {
        await api.progress.mobilityPerformanceAssessments.update(assessmentId, payload);
        toast.success('Assessment updated.');
      } else {
        await api.progress.mobilityPerformanceAssessments.create(payload);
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
      icon={<Move size={18} />}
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
      <ReferralBanner referrals={analysis.referrals} />
      {!reviewMode ? (
        <m.div key={step} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }}>
          {step === 1 && (
            <div className="space-y-6">
              <AssessmentDateField value={form.assessmentDate} onChange={(v) => set('assessmentDate', v)} />
              <StepBodyRegions form={form} set={set} />
            </div>
          )}
          {step === 2 && <StepFunctionalTests form={form} set={set} />}
          {step === 3 && <StepPerformanceMetrics form={form} set={set} />}
        </m.div>
      ) : (
        <m.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }} className="space-y-5">
          <MobilityDashboard mobilityScore={analysis.mobilityScore} mobilityCategory={analysis.mobilityCategory} bodyRegions={form.bodyRegions} />
        </m.div>
      )}
    </AssessmentWizardFrame>
  );
}
