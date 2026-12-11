'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { m } from 'framer-motion';
import { ArrowRight, Check, ShieldCheck, Plus } from 'lucide-react';
import Guard from '@/components/Guard';
import { Button } from '@/components/ui';
import ClientPicker from '@/components/pt-os/shared/ClientPicker';
import { api } from '@/lib/api';
import type { ParqForm, ParqFormDetail, ParqDocument } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { useAutoSaveDraft } from '@/hooks/useAutoSaveDraft';
import { computeParqRisk, clearanceApprovalProblem } from '@/lib/parq-calculations';
import AssessmentHistoryHub from '@/components/pt-os/shared/AssessmentHistoryHub';
import {
  AssessmentLoading, AssessmentWizardFrame, WizardPrimaryButton,
} from '@/components/pt-os/shared/AssessmentWizardFrame';
import {
  STEPS, type StepId, type ParqFormData, type FormErrors,
  initParqForm, visibleSteps, stepPositionLabel, nextStepId, prevStepId,
  CONSENT_CHECKBOX_FIELDS, PARQ_QUESTIONS,
} from '@/components/pt-os/parq/types';
import { formFromRow, buildFormPayload, buildClearancePayload, buildConsentPayload, answersKey } from '@/components/pt-os/parq/mappers';
import StepCurrentHealth from '@/components/pt-os/parq/StepCurrentHealth';
import StepPastHistory from '@/components/pt-os/parq/StepPastHistory';
import StepParqQuestionnaire from '@/components/pt-os/parq/StepParqQuestionnaire';
import StepMedicalClearance from '@/components/pt-os/parq/StepMedicalClearance';
import StepConsent from '@/components/pt-os/parq/StepConsent';

import ParqCard from '@/components/pt-os/parq/ParqCard';
import ScreeningNotice, { latestScreened, screeningIssues } from '@/components/pt-os/parq/ScreeningNotice';
import { errorMessage } from '@/lib/forms/errors';
import { restoreKeepingIdentity } from '@/lib/draft-identity';
import { AssessmentSubmitSuccess } from '@/components/pt-os/shared/AssessmentSubmitSuccess';
import { dbDay } from '@/lib/format';

const EASE = [0.16, 1, 0.3, 1] as const;

function validateStep(
  step: StepId, form: ParqFormData, riskLevel: 'low' | 'medium' | 'high', documents: ParqDocument[],
): string | undefined {
  if (step === 1) {
    const unanswered = form.parqAnswers.filter((a) => !a.answer).length;
    if (unanswered > 0) return `Please answer all ${PARQ_QUESTIONS.length} PAR-Q questions (${unanswered} remaining).`;
  }
  // A high-risk form can be submitted before the client has seen a doctor —
  // the form is recorded and training stays blocked. What cannot happen is an
  // APPROVED clearance with nothing behind it; the backend refuses that too.
  if (step === 2 && riskLevel === 'high') {
    const hasCertificate = documents.some((d) => d.doc_type === 'medical_certificate' || d.doc_type === 'medical_report');
    const problem = clearanceApprovalProblem(form.medicalClearance, hasCertificate);
    if (problem) return problem;
  }
  if (step === 5) {
    const allChecked = CONSENT_CHECKBOX_FIELDS.every((f) => form.consentCheckboxes[f.key]);
    if (!allChecked) return 'The client must confirm their answers are true.';
    if (!form.clientSignature) return 'Client signature is required.';
  }
  return undefined;
}

export default function PtParqPage() {
  return (
    <Guard>
      <Suspense fallback={<AssessmentLoading />}>
        <ParqContent />
      </Suspense>
    </Guard>
  );
}

function ParqContent() {
  const sp = useSearchParams();
  const { toast } = useToast();
  const clientId = sp.get('client_id') || '';

  if (!clientId) return <ClientPicker title="PAR-Q" icon={<ShieldCheck size={20} color="#fff" />} basePath="/pt-os/parq" />;
  return <ParqHub key={clientId} clientId={clientId} toast={toast} />;
}

/* ─────────────────────────────────────────────────────── HUB (list + wizard) */
interface ParqHubProps {
  clientId: string;
  toast: ReturnType<typeof useToast>['toast'];
}

function ParqHub({ clientId, toast }: ParqHubProps) {
  const [clientName, setClientName] = useState('');
  const [forms, setForms] = useState<ParqForm[]>([]);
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
        api.progress.parqForms.list({ client_id: clientId }),
      ]);
      const c = clientRes?.data;
      if (!c) { setLoadError('Client not found.'); setLoading(false); return; }
      setClientName(String(c.name ?? ''));
      const sorted = [...(listRes?.data ?? [])].sort((a, b) => String(b.assessment_date ?? '').localeCompare(String(a.assessment_date ?? '')));
      setForms(sorted);
    } catch (err: unknown) {
      setLoadError(errorMessage(err, 'Failed to load client.'));
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => { loadData(); }, [loadData]);

  const openWizard = (id: string | null) => { setEditingId(id); setView('wizard'); };
  const latest = useMemo(() => latestScreened(forms), [forms]);
  const issues = useMemo(() => screeningIssues(latest), [latest]);

  const markReviewed = async () => {
    if (!latest?.id) return;
    try {
      await api.progress.parqForms.update(String(latest.id), { status: 'reviewed' });
      toast.success('Screening marked reviewed.');
      await loadData();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not mark the screening reviewed.'));
    }
  };
  const closeWizard = (refresh: boolean) => { setView('list'); setEditingId(null); if (refresh) loadData(); };

  if (view === 'wizard') {
    return <ParqWizard clientId={clientId} clientName={clientName} formId={editingId} toast={toast} onDone={closeWizard} />;
  }

  return (
    <AssessmentHistoryHub
      title={`${clientName}'s PAR-Q`}
      icon={<ShieldCheck size={20} />}
      emptyLabel="No PAR-Q screenings yet."
      loading={loading}
      loadError={loadError}
      onRetry={loadData}
      onNew={() => openWizard(null)}
      newLabel="New Screening"
      historyLabel="Screening History"
      emptyActionLabel="Start First Screening"
      assessments={forms as unknown as Record<string, unknown>[]}
      beforeList={latest ? (
        <ScreeningNotice
          form={latest} issues={issues}
          onOpen={() => openWizard(String(latest.id))}
          onNewScreening={() => openWizard(null)}
          onMarkReviewed={markReviewed}
        />
      ) : null}
      renderCard={(a) => (
        <ParqCard
          key={String(a.id)}
          form={a as unknown as ParqForm}
          onClick={() => openWizard(String(a.id))}
        />
      )}
    />
  );
}

/* ─────────────────────────────────────────────────────── WIZARD */
interface ParqWizardProps {
  clientId: string;
  clientName: string;
  formId: string | null;
  toast: ReturnType<typeof useToast>['toast'];
  onDone: (refresh: boolean) => void;
}

interface SubmitResult { pdfUrl?: string; }

function ParqWizard({ clientId, clientName, formId, toast, onDone }: ParqWizardProps) {
  const [form, setForm] = useState<ParqFormData>(initParqForm());
  const [errors, setErrors] = useState<FormErrors>({});
  const [step, setStep] = useState<StepId>(1);
  const [saving, setSaving] = useState(false);
  const [creatingDraft, setCreatingDraft] = useState(false);
  const [detailLoading, setDetailLoading] = useState(Boolean(formId));
  const [currentFormId, setCurrentFormId] = useState<string | null>(formId);
  const [clearanceId, setClearanceId] = useState<string | null>(null);
  const [consentCreated, setConsentCreated] = useState(false);
  // The answers the signature on file attests to. An edit that changes any
  // of them used to keep the old signature and the old PDF.
  const [signedAnswers, setSignedAnswers] = useState<string | null>(null);
  const [documents, setDocuments] = useState<ParqDocument[]>([]);
  const [submitResult, setSubmitResult] = useState<SubmitResult | null>(null);
  const initFormRef = useRef<ParqFormData>(form);
  const restoredRef = useRef(false);

  const draftKey = `parq-draft.v1:${clientId}:${formId || 'new'}`;
  const isDirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(initFormRef.current), [form]);
  const { restore, clear, saveNow } = useAutoSaveDraft({ key: draftKey, data: form, isDirty });

  // Load existing form detail (edit mode) or autofill from the client record (new).
  useEffect(() => {
    let cancelled = false;
    async function load() {
      let base = initParqForm();
      // The profile's identity, when it loaded — laid over any restored draft.
      let profileIdentity: Partial<ParqFormData> | null = null;
      let profileOccupation: string | null = null;
      // When the server copy was saved, so an older local draft cannot be
      // laid over newer answers (another device, or this form submitted
      // since the draft was written).
      let serverSavedAt = 0;
      if (formId) {
        setDetailLoading(true);
        try {
          const res = await api.progress.parqForms.get(formId);
          const row = res?.data as ParqFormDetail | undefined;
          if (row) {
            base = formFromRow(row);
            serverSavedAt = Date.parse(String(row.updated_at ?? row.created_at ?? '')) || 0;
            if (!cancelled) {
              setDocuments(row.documents ?? []);
              if (row.medical_clearance?.id) setClearanceId(String(row.medical_clearance.id));
              if (row.consent) {
                setConsentCreated(true);
                setSignedAnswers(answersKey(formFromRow(row)));
              }
            }
          }
        } catch (err: unknown) {
          if (!cancelled) toast.error(errorMessage(err, 'Failed to load this screening.'));
        } finally {
          if (!cancelled) setDetailLoading(false);
        }
      } else {
        try {
          const res = await api.pt.client(clientId) as { data?: Record<string, unknown> };
          const c = res?.data;
          if (c) {
            profileIdentity = {
              fullName: String(c.name ?? ''),
              gender: String(c.gender ?? ''),
              dob: dbDay(c.dob),
              mobile: String(c.mobile ?? ''),
              email: String(c.email ?? ''),
              heightCm: c.height != null ? String(c.height) : '',
              weightKg: c.weight != null ? String(c.weight) : '',
              trainerName: String(c.trainer_name ?? ''),
              emergencyContact: String(c.emergency_contact ?? ''),
              emergencyPhone: String(c.emergency_phone ?? ''),
            };
            profileOccupation = String(c.occupation ?? '');
            base = {
              ...base,
              ...profileIdentity,
              pastHistory: { ...base.pastHistory, occupation: profileOccupation },
            };
          }
        } catch { /* non-fatal — leave fields blank for manual entry */ }
      }
      if (cancelled) return;

      // Merge a local draft on top of the freshly loaded/autofilled baseline.
      if (!restoredRef.current) {
        restoredRef.current = true;
        const draft = restore({ notBefore: serverSavedAt });
        if (draft) {
          // Identity comes from the profile as it is now, never from the draft.
          base = restoreKeepingIdentity(base, draft, profileIdentity);
          if (profileOccupation !== null) {
            base = { ...base, pastHistory: { ...base.pastHistory, occupation: profileOccupation } };
          }
          toast.info('Restored your unsaved draft.');
        } else if (serverSavedAt) {
          clear();
        }
      }
      initFormRef.current = base;
      setForm(base);
    }
    load();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId, clientId]);

  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const set = useCallback(<K extends keyof ParqFormData>(key: K, val: ParqFormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  }, []);

  const risk = useMemo(() => computeParqRisk(form.parqAnswers), [form.parqAnswers]);

  // Answers changed after signing → the old signature no longer covers them.
  const resignRequired = consentCreated && signedAnswers != null && answersKey(form) !== signedAnswers;
  const needsConsent = !consentCreated || resignRequired;
  useEffect(() => {
    if (!resignRequired) return;
    setForm((f) => ({ ...f, clientSignature: '', consentCheckboxes: { ...f.consentCheckboxes, info_true: false } }));
  }, [resignRequired]);
  const riskLevel = risk.riskLevel;
  const stepperSteps = useMemo(() => visibleSteps(riskLevel).map((s) => ({ id: s.id, label: s.label })), [riskLevel]);
  const isLastStep = nextStepId(step, riskLevel) == null;

  const handleSubmit = useCallback(async () => {
    setSaving(true);
    try {
      const payload = buildFormPayload(form, clientId);
      // A reviewed screening keeps its review; the server drops it back to
      // submitted by itself if this save changed any answer.
      payload.status = form.status === 'reviewed' ? 'reviewed' : 'submitted';
      let fid = currentFormId;
      if (fid) {
        await api.progress.parqForms.update(fid, payload);
      } else {
        const res = await api.progress.parqForms.create(payload);
        fid = res?.data?.id ? String(res.data.id) : null;
        if (fid) setCurrentFormId(fid);
      }
      if (!fid) throw new Error('Could not save the form.');

      // Any clearance detail at all — an approval status set on its own used
      // to be dropped because no doctor or hospital name had been typed.
      const mc = form.medicalClearance;
      const clearanceTouched = mc.approval_status !== 'pending'
        || [mc.doctor_name, mc.hospital, mc.clearance_date, mc.certificate_url, mc.doctor_contact, mc.expiry_date].some((v) => v.trim());
      if (riskLevel === 'high' && clearanceTouched) {
        const clearancePayload = buildClearancePayload(form);
        if (clearanceId) {
          await api.progress.parqClearance.update(clearanceId, clearancePayload);
        } else {
          const cRes = await api.progress.parqClearance.create(fid, clearancePayload);
          if (cRes?.data?.id) setClearanceId(String(cRes.data.id));
        }
      }

      let pdfUrl: string | undefined;
      if (needsConsent) {
        const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : undefined;
        const consentPayload = buildConsentPayload(form, userAgent);
        const consentRes = await api.progress.parqConsent.create(fid, consentPayload);
        pdfUrl = consentRes?.data?.pdf_url;
        setConsentCreated(true);
        setSignedAnswers(answersKey(form));
      }

      clear();
      toast.success('PAR-Q form submitted.');
      setSubmitResult({ pdfUrl });
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to submit PAR-Q form.'));
    } finally {
      setSaving(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, clientId, currentFormId, riskLevel, clearanceId, needsConsent]);

  const handleNext = async () => {
    const stepDef = STEPS.find((s) => s.id === step)!;
    const err = validateStep(step, form, riskLevel, documents);
    // The `stepDef.key !== 'review'` exclusion that used to wrap this is gone
    // with the review step: every remaining step has its own error slot, so
    // there is no longer a step whose validation result belongs nowhere.
    setErrors((e) => ({ ...e, [stepDef.key]: err }));
    if (err) { toast.error(err); return; }

    if (step === 1 && !currentFormId) {
      setCreatingDraft(true);
      try {
        const payload = buildFormPayload(form, clientId);
        const res = await api.progress.parqForms.create(payload);
        const newId = res?.data?.id ? String(res.data.id) : null;
        if (!newId) throw new Error('Server did not return a form id.');
        setCurrentFormId(newId);
      } catch (e: unknown) {
        toast.error(errorMessage(e, 'Could not start the form.'));
        setCreatingDraft(false);
        return;
      }
      setCreatingDraft(false);
    }

    const next = nextStepId(step, riskLevel);
    if (next == null) { await handleSubmit(); return; }
    setStep(next);
  };

  // Deep-audit finding: the stepper's own click handler used to call
  // setStep(id) directly, so clicking the next node in the timeline (which
  // StepperTimeline already limits to at most one step ahead) skipped the
  // validation handleNext() runs — a user could reach the Client Declaration
  // having answered none of the PAR-Q questions. The one forward jump the
  // stepper can ever offer is exactly nextStepId(step, riskLevel), so
  // routing it through handleNext() reuses its validation and draft-
  // creation logic instead of duplicating it. Any other click is backward
  // (or the current step) and stays a plain, unguarded setStep — nothing
  // is lost by re-viewing an already-completed step.
  const handleStepClick = (id: StepId) => {
    if (id === nextStepId(step, riskLevel)) { void handleNext(); return; }
    setStep(id);
  };

  const handleBack = () => {
    const prev = prevStepId(step, riskLevel);
    if (prev != null) { setStep(prev); return; }
    if (isDirty && !window.confirm('Discard unsaved changes?')) return;
    onDone(false);
  };

  const handleSaveDraft = () => {
    const ok = saveNow();
    toast[ok ? 'success' : 'error'](ok ? 'Draft saved.' : 'Could not save draft — storage unavailable.');
  };

  if (detailLoading) return <AssessmentLoading />;

  if (submitResult) {
    return (
      <AssessmentSubmitSuccess
        heading="PAR-Q Submitted"
        message={`Recorded for ${clientName}.`}
        clientId={clientId}
        current="parq"
        pdfUrl={submitResult.pdfUrl}
        pdfTitle={`PAR-Q - ${clientName}`}
        pdfFilename={`PAR-Q - ${clientName}.pdf`}
        mailSubject={`PAR-Q — ${clientName}`}
        mailIntro={`PAR-Q + Health Screening for ${clientName}.`}
        pendingNote="The signed PDF will appear here once it finishes generating — check the screening history shortly."
      />
    );
  }

  return (
    <AssessmentWizardFrame
      icon={<ShieldCheck size={18} />}
      title={currentFormId ? 'Edit Screening' : 'New Screening'}
      steps={stepperSteps}
      current={step}
      onStep={(id) => handleStepClick(id as StepId)}
      onBack={handleBack}
      backDisabled={saving || creatingDraft}
      onSaveDraft={handleSaveDraft}
      saveDraftDisabled={saving}
      actions={(
        <WizardPrimaryButton
          iconLeft={!(saving || creatingDraft) ? (isLastStep ? <Check size={14} /> : <ArrowRight size={14} />) : undefined}
          loading={saving || creatingDraft} disabled={saving || creatingDraft}
          onClick={handleNext}
        >
          {saving ? 'Submitting...' : creatingDraft ? 'Starting...' : isLastStep ? 'Submit' : 'Next'}
        </WizardPrimaryButton>
      )}
    >
      <m.div key={step} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }}>
        {step === 1 && (
          <div className="space-y-5">
            <StepParqQuestionnaire form={form} set={set} error={errors.parqQuestionnaire} stepLabel={stepPositionLabel('parqQuestionnaire', riskLevel)} />
          </div>
        )}
        {step === 2 && riskLevel === 'high' && (
          <StepMedicalClearance
            form={form} set={set} error={errors.medicalClearance}
            formId={currentFormId} documents={documents}
            onDocumentUploaded={(doc) => setDocuments((d) => [...d, doc])}
            stepLabel={stepPositionLabel('medicalClearance', riskLevel)}
          />
        )}
        {step === 3 && <StepPastHistory form={form} set={set} error={errors.pastHistory} stepLabel={stepPositionLabel('pastHistory', riskLevel)} />}
        {step === 4 && <StepCurrentHealth form={form} set={set} error={errors.currentHealth} stepLabel={stepPositionLabel('currentHealth', riskLevel)} />}
        {step === 5 && <StepConsent form={form} set={set} error={errors.consent} stepLabel={stepPositionLabel('consent', riskLevel)} resignRequired={resignRequired} />}
      </m.div>
    </AssessmentWizardFrame>
  );
}
