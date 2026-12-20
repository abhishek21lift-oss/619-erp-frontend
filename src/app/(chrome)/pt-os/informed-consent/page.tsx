'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { m } from 'framer-motion';
import { ArrowRight, Check, AlertCircle, FileSignature, Plus } from 'lucide-react';
import Guard from '@/components/Guard';
import { Button, EmptyState, PageActions, PageContainer, PageHero } from '@/components/ui';
import ClientPicker from '@/components/pt-os/shared/ClientPicker';
import { AssessmentSubmitSuccess } from '@/components/pt-os/shared/AssessmentSubmitSuccess';
import { downloadPdf, viewPdf } from '@/lib/pdf-actions';
import ConsentSummary from '@/components/pt-os/informed-consent/ConsentSummary';
import { api } from '@/lib/api';
import type { InformedConsent } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { useAutoSaveDraft } from '@/hooks/useAutoSaveDraft';
import { restoreKeepingIdentity } from '@/lib/draft-identity';
import {
  AssessmentLoading, AssessmentWizardFrame, WizardPrimaryButton,
} from '@/components/pt-os/shared/AssessmentWizardFrame';
import {
  STEPS, type StepId, type InformedConsentFormData,
  initInformedConsentForm, formFromRecord, amendFormFromRecord, nextStepId, prevStepId, validateStep, firstIncompleteStep,
  buildCreatePayload, buildUpdatePayload,
} from '@/components/pt-os/informed-consent/types';
import StepAgreements from '@/components/pt-os/informed-consent/StepAgreements';
import StepExerciseProgrammeConsent from '@/components/pt-os/informed-consent/StepExerciseProgrammeConsent';
import StepSignatures from '@/components/pt-os/informed-consent/StepSignatures';
import { errorMessage } from '@/lib/forms/errors';
import { ApiError } from '@/lib/http';
import { dbDay } from '@/lib/format';

interface FormErrors { [key: string]: string | undefined; }

const EASE = [0.16, 1, 0.3, 1] as const;

export default function InformedConsentPage() {
  return (
    <Guard>
      <Suspense fallback={<AssessmentLoading />}>
        <InformedConsentContent />
      </Suspense>
    </Guard>
  );
}

function InformedConsentContent() {
  const sp = useSearchParams();
  const { toast } = useToast();
  const clientId = sp.get('client_id') || '';

  if (!clientId) return <ClientPicker title="Informed Consent" icon={<FileSignature size={20} color="#fff" />} basePath="/pt-os/informed-consent" />;
  return <ConsentHub key={clientId} clientId={clientId} toast={toast} />;
}

/* ─────────────────────────────────────────────────────── HUB */
interface ConsentHubProps {
  clientId: string;
  toast: ReturnType<typeof useToast>['toast'];
}

function ConsentHub({ clientId, toast }: ConsentHubProps) {
  const [clientName, setClientName] = useState('');
  const [record, setRecord] = useState<InformedConsent | null>(null);
  // Every version, not just the newest. The list call always returned these
  // and the page threw them away, so an amended consent looked like it had
  // never been amended.
  const [history, setHistory] = useState<InformedConsent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState<'summary' | 'wizard'>('summary');

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [clientRes, listRes] = await Promise.all([
        api.pt.client(clientId) as Promise<{ data?: Record<string, unknown> }>,
        api.progress.informedConsent.list({ client_id: clientId }),
      ]);
      const c = clientRes?.data;
      if (!c) { setLoadError('Client not found.'); setLoading(false); return; }
      setClientName(String(c.name ?? ''));
      const rows = listRes?.data ?? [];
      // Rows are ordered by created_at DESC — the newest row is always the
      // current version (an archived row is always superseded by a newer one).
      setRecord(rows[0] ?? null);
      setHistory(rows);
    } catch (err: unknown) {
      setLoadError(errorMessage(err, 'Failed to load client.'));
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => { loadData(); }, [loadData]);

  const openWizard = () => setView('wizard');
  const closeWizard = (refresh: boolean) => { setView('summary'); if (refresh) loadData(); };

  if (loading) return <AssessmentLoading />;
  if (loadError) {
    return (
      <div className="mx-auto max-w-md py-24 text-center">
        <AlertCircle size={32} style={{ color: 'var(--red-500)', margin: '0 auto 12px' }} />
        <p className="text-[14px] font-[600] text-[color:var(--text-secondary)]">{loadError}</p>
        <Button variant="outline" className="mt-4" onClick={loadData}>Retry</Button>
      </div>
    );
  }

  if (view === 'wizard') {
    return <ConsentWizard clientId={clientId} clientName={clientName} record={record} toast={toast} onDone={closeWizard} />;
  }

  // No consent on file. This is the one state with genuinely nothing to show,
  // so it gets a real empty state and a single obvious next step rather than
  // the record layout with every section blank.
  if (!record) {
    // Carries the same PageHero as every other screen in this flow.
    //
    // It was the one state without one: PAR-Q and Goal Setting both open on a
    // hero with the client's name and the primary action in it, and this
    // screen opened on a bare card floating at the top of the page. The
    // inconsistency was most visible exactly where it mattered least to the
    // code and most to the user — the first screen of the intake sequence.
    //
    // The action sits under the hero, matching PAR-Q. The EmptyState below
    // keeps its explanatory copy but no longer carries the button, so there is
    // one obvious next step rather than two identical ones stacked.
    return (
      <PageContainer>
        <PageHero
          icon={<FileSignature size={20} />}
          title={`${clientName || 'This client'}'s Consent`}
        />
        <PageActions>
          <Button onClick={openWizard} iconLeft={<Plus size={16} />}>
            Start Consent
          </Button>
        </PageActions>

        <div className="mx-auto w-full max-w-3xl space-y-3">
          <EmptyState
            icon={<FileSignature size={20} />}
            title={`No informed consent for ${clientName || 'this client'}`}
            description="A signed consent is required before the first session. This takes a few minutes and produces a PDF you can keep."
          />
        </div>
      </PageContainer>
    );
  }

  return (
    <ConsentSummary
      clientName={clientName}
      record={record}
      history={history}
      onUploadClearance={async (file) => {
        try {
          await api.progress.informedConsent.uploadClearance(record.id, file);
          toast.success('Medical clearance uploaded.');
          await loadData();
        } catch (err: unknown) {
          toast.error(errorMessage(err, 'Could not upload the clearance.'));
        }
      }}
      onAmend={openWizard}
      onContinue={openWizard}
      onDownload={() => {
        if (record.pdf_url) downloadPdf(record.pdf_url, `Informed Consent - ${clientName || 'client'}.pdf`);
      }}
      onPrint={() => { if (record.pdf_url) viewPdf(record.pdf_url, `Informed Consent - ${clientName || 'client'}`); }}
    />
  );
}

/* ─────────────────────────────────────────────────────── WIZARD */
interface ConsentWizardProps {
  clientId: string;
  clientName: string;
  record: InformedConsent | null;
  toast: ReturnType<typeof useToast>['toast'];
  onDone: (refresh: boolean) => void;
}

interface SubmitResult { pdfUrl?: string; }

/** The live consent a create collided with (409 ACTIVE_CONSENT_EXISTS), if that is what this error is. */
function activeConsentId(err: unknown): string | null {
  if (!(err instanceof ApiError) || err.status !== 409 || err.code !== 'ACTIVE_CONSENT_EXISTS') return null;
  const id = (err.payload as { error?: { id?: unknown } } | undefined)?.error?.id;
  return typeof id === 'string' ? id : null;
}

function ConsentWizard({ clientId, clientName, record, toast, onDone }: ConsentWizardProps) {
  // What this wizard is doing to the record on file:
  //   resume — finishing a draft in place;
  //   amend  — a new version of a completed consent. Its first save PATCHes
  //            the completed record, which the server archives and replaces
  //            with a draft (the one-live-consent-per-client rule means a
  //            second POST can never succeed while it is live);
  //   renew  — a new consent after a revoked or expired one;
  //   new    — nothing on file.
  const mode: 'resume' | 'amend' | 'renew' | 'new' = !record ? 'new'
    : record.status === 'completed' ? 'amend'
    : record.status === 'draft' ? 'resume'
    : 'renew';
  const isResume = mode === 'resume';
  const [form, setForm] = useState<InformedConsentFormData>(() => {
    if (!record || mode === 'new') return initInformedConsentForm();
    return isResume ? formFromRecord(record) : amendFormFromRecord(record);
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [step, setStep] = useState<StepId>(
    // "Continue signing" on a draft should land on what is still missing, not
    // make the client read two finished pages again.
    () => (isResume ? firstIncompleteStep(form) : 1),
  );
  const [saving, setSaving] = useState(false);
  const [creatingDraft, setCreatingDraft] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(
    (mode === 'resume' || mode === 'amend') && record ? record.id : null,
  );
  const [submitResult, setSubmitResult] = useState<SubmitResult | null>(null);
  const initFormRef = useRef<InformedConsentFormData>(form);
  const restoredRef = useRef(false);

  const draftKey = `informed-consent-draft.v1:${clientId}`;
  const isDirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(initFormRef.current), [form]);
  const { restore, clear, saveNow } = useAutoSaveDraft({ key: draftKey, data: form, isDirty });

  // Auto-fill from the client profile when starting fresh (no existing record).
  // An amendment or renewal starts from the record's own details instead.
  useEffect(() => {
    if (mode !== 'new') return;
    let cancelled = false;
    async function load() {
      setDetailLoading(true);
      let base = initInformedConsentForm();
      // The profile's identity, when it loaded — laid over any restored draft.
      let profileIdentity: Partial<InformedConsentFormData> | null = null;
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
            emergencyContact: String(c.emergency_contact ?? ''),
            emergencyPhone: String(c.emergency_phone ?? ''),
            address: String(c.address ?? ''),
            occupation: String(c.occupation ?? ''),
          };
          base = { ...base, ...profileIdentity };
        }
      } catch { /* non-fatal — leave fields blank for manual entry */ }
      if (cancelled) return;

      if (!restoredRef.current) {
        restoredRef.current = true;
        const draft = restore();
        // Identity comes from the profile as it is now, never from the draft.
        if (draft) { base = restoreKeepingIdentity(base, draft, profileIdentity); toast.info('Restored your unsaved draft.'); }
      }
      initFormRef.current = base;
      setForm(base);
      setDetailLoading(false);
    }
    load();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);

  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const set = useCallback(<K extends keyof InformedConsentFormData>(key: K, val: InformedConsentFormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  }, []);

  const stepperSteps = useMemo(() => STEPS.map((s) => ({ id: s.id, label: s.label })), []);
  const isLastStep = nextStepId(step) == null;

  // Persists whatever has been filled in so far. Returns the saved record —
  // possibly a new version, if this PATCH versioned a completed one.
  const persist = useCallback(async (): Promise<InformedConsent> => {
    let targetId = currentId;
    if (!targetId) {
      try {
        const res = await api.progress.informedConsent.create(buildCreatePayload(form, clientId));
        const saved = res?.data;
        if (!saved?.id) throw new Error('Server did not return a record id.');
        setCurrentId(saved.id);
        return saved;
      } catch (err: unknown) {
        // Someone (another tab, another device) started or finished a consent
        // for this client since the page loaded. Save into that record — a
        // draft is continued, a completed one is versioned — rather than
        // failing the step.
        const existing = activeConsentId(err);
        if (!existing) throw err;
        targetId = existing;
      }
    }
    const res = await api.progress.informedConsent.update(targetId, buildUpdatePayload(form));
    const saved = res?.data;
    if (!saved?.id) throw new Error('Server did not return a record id.');
    if (saved.id !== currentId) setCurrentId(saved.id);
    return saved;
  }, [currentId, form, clientId]);

  const handleFinish = useCallback(async () => {
    setSaving(true);
    try {
      const saved = await persist();
      const id = saved.id;
      // The witness signs FIRST. The record completes — and stops accepting
      // signatures — the moment client and trainer have both signed, so a
      // witness signing last was refused (409): the consent was saved but
      // the operator was told it had failed, and the witness never recorded.
      if (form.witnessSignature) {
        await api.progress.informedConsent.sign(id, {
          signer: 'witness', signature: form.witnessSignature, witness_name: form.witnessName || undefined,
        });
      }
      // A remote-signed consent already carries the client's signature from
      // their own phone. Re-signing it here would be refused (ALREADY_SIGNED)
      // and the trainer's countersignature would never be captured.
      if (!saved.client_signature) {
        await api.progress.informedConsent.sign(id, { signer: 'client', signature: form.clientSignature });
      }
      const res = await api.progress.informedConsent.sign(id, { signer: 'trainer', signature: form.trainerSignature });
      const final = res?.data;
      clear();
      toast.success('Informed consent completed.');
      setSubmitResult({ pdfUrl: final?.pdf_url ?? undefined });
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to complete the consent.'));
    } finally {
      setSaving(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, persist]);

  const handleNext = async () => {
    const err = validateStep(step, form);
    setErrors((e) => ({ ...e, [`step${step}`]: err }));
    if (err) { toast.error(err); return; }

    // An amendment is not saved step by step: its first save archives the
    // signed consent, and until the new version is signed the client would
    // have no consent on file at all. The form stays local (and in the
    // autosaved draft) until Finish, which saves and signs in one go.
    const next = nextStepId(step);
    // The last step saves inside handleFinish, once. Saving here as well ran
    // two saves from one render's closure: when the first one created or
    // versioned the record, the second still held the old id.
    if (next == null) { await handleFinish(); return; }
    if (mode === 'amend' && currentId === record?.id) { setStep(next); return; }

    setCreatingDraft(!currentId);
    try {
      await persist();
    } catch (e: unknown) {
      toast.error(errorMessage(e, 'Could not save progress.'));
      setCreatingDraft(false);
      return;
    }
    setCreatingDraft(false);
    setStep(next);
  };

  // Deep-audit finding: the stepper's own click handler used to call
  // setStep(id) directly, so clicking the next node in the timeline (which
  // StepperTimeline already limits to at most one step ahead) skipped the
  // validation handleNext() runs — a user could reach the Signatures step
  // having never ticked the confidentiality/voluntary-participation/final-
  // declaration acknowledgements. The one forward jump the stepper can ever
  // offer is exactly nextStepId(step), so routing it through handleNext()
  // reuses its validation and persist-progress logic instead of duplicating
  // it. Any other click is backward (or the current step) and stays a
  // plain, unguarded setStep — nothing is lost by re-viewing a completed step.
  const handleStepClick = (id: StepId) => {
    if (id === nextStepId(step)) { void handleNext(); return; }
    setStep(id);
  };

  const handleBack = () => {
    const prev = prevStepId(step);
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
        heading="Consent Completed"
        message={`Signed and recorded for ${clientName}.`}
        clientId={clientId}
        current="consent"
        pdfUrl={submitResult.pdfUrl}
        pdfTitle={`Informed Consent - ${clientName || 'client'}`}
        pdfFilename={`Informed Consent - ${clientName || 'client'}.pdf`}
        mailSubject={`Informed Consent — ${clientName}`}
        mailIntro={`Personal Training Informed Consent for ${clientName}.`}
        pendingNote="The signed PDF will appear here once it finishes generating — check back shortly."
      />
    );
  }

  return (
    <AssessmentWizardFrame
      icon={<FileSignature size={18} />}
      title={mode === 'amend' ? 'Amend Consent' : mode === 'resume' ? 'Continue Consent' : 'New Informed Consent'}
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
          {saving ? 'Finishing...' : creatingDraft ? 'Saving...' : isLastStep ? 'Finish' : 'Next'}
        </WizardPrimaryButton>
      )}
    >
      <m.div key={step} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }}>
        {step === 1 && <StepExerciseProgrammeConsent form={form} set={set} error={errors.step1} />}
        {step === 2 && <StepAgreements form={form} set={set} error={errors.step2} />}
        {step === 3 && <StepSignatures form={form} set={set} error={errors.step3} />}
      </m.div>
    </AssessmentWizardFrame>
  );
}
