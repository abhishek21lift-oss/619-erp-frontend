'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import {
  Check, Camera, CheckCircle2, Award, FileSpreadsheet, X, Sparkles, ArrowLeft, Plus,
} from 'lucide-react';
import { getSheetCacheSync, lookupByMobile } from '@/lib/sheet-import';
import { useRouter } from 'next/navigation';
import Guard from '@/components/Guard';
import { Button, PageContainer, PageHero } from '@/components/ui';
import { api } from '@/lib/api';
import FloatInput from '@/components/ui/FloatInput';
import PhotoCropModal from '@/components/pt-os/PhotoCropModal';
import ClientLoginCard from '@/components/pt-os/ClientLoginCard';
import SearchableSelect from '@/components/pt-os/SearchableSelect';
import { CLIENT_SOURCES, RELATIONSHIPS } from '@/lib/client-intake';
import { ageFrom } from '@/lib/enrollment';
import { useAutoSaveDraft } from '@/hooks/useAutoSaveDraft';
import { useToast } from '@/lib/toast';
import { readImageAsDataUrl, AVATAR_RULES } from '@/lib/forms/files';
import { errorMessage } from '@/lib/forms/errors';
import { clientCreateSchema, GENDERS } from '@/lib/forms/schemas/client';

/* ─────────────────────────────────────────────────────── TYPES */
interface FormData {
  name: string;
  gender: 'Male' | 'Female' | 'Other' | '';
  dob: string;
  mobile: string;
  whatsapp: string;
  whatsappSameAsMobile: boolean;
  email: string;
  emergencyContact: string;
  emergencyPhone: string;
  /** How the emergency contact is related to the client — replaces Occupation. */
  emergencyRelationship: string;
  address: string;
  clientSource: string;
  photoDataUrl: string | null;
}

// No `address` key any more — nothing can fail on a field with no rule.
// Field errors keyed by schema field name; a missing key means no error.
type FormErrors = Record<string, string>;

// Occupation used to sit in this slot. It was required, and nothing on the
// intake path read it back — while the emergency contact beside it was a name
// and a number with no way of saying who that person is. In an actual
// emergency "Priya, 98xxxxxxxx" is a number the trainer cannot introduce
// themselves to; mother, spouse and neighbour are three different calls.
//
// Occupation itself has not gone anywhere: the lifestyle assessment still
// collects it and the training brief still reads it. This form just stopped
// being the place it is asked for.
//
// RELATIONSHIPS and CLIENT_SOURCES come from lib/client-intake, shared with
// the client edit form so the screen that corrects a value offers the same
// options as the screen that captured it.

function initForm(): FormData {
  return {
    name: '', gender: '', dob: '', mobile: '', whatsapp: '', whatsappSameAsMobile: true,
    email: '', emergencyContact: '', emergencyPhone: '', emergencyRelationship: '',
    address: '', clientSource: '', photoDataUrl: null,
  };
}

/** True once the operator has named an emergency contact in either field. */
function hasEmergencyContact(form: FormData): boolean {
  return Boolean(form.emergencyContact.trim() || form.emergencyPhone.trim());
}

/* ─────────────────────────────────────────────────────── VALIDATION */
// Counts what the form asks for, not what it insists on: 3 required (name,
// gender, mobile) plus 5 that fill the profile out. Address and Occupation
// were counted as required here; with Occupation gone and Address optional,
// both move into the optional half rather than out of the count, so a
// complete-looking form still reads 100%.
function computeProgress(form: FormData, fieldErrors: Record<string, string>): number {
  let filled = 0;
  const total = 8;
  if (form.name.trim() && !fieldErrors.name) filled++;
  if (form.gender && !fieldErrors.gender) filled++;
  if (form.mobile.trim() && !fieldErrors.mobile) filled++;
  if (form.dob.trim() && !fieldErrors.dob) filled++;
  if (form.email.trim() && !fieldErrors.email) filled++;
  if (form.emergencyPhone.trim() && !fieldErrors.emergencyPhone) filled++;
  if (form.emergencyRelationship.trim()) filled++;
  if (form.clientSource.trim()) filled++;
  return Math.round((filled / total) * 100);
}

const EASE = [0.16, 1, 0.3, 1] as const;
// v2: the shape changed (occupation out, emergencyRelationship and
// clientSource in). Restoring a v1 draft would put a key in state that no
// field renders and that the submit payload ignores.
const DRAFT_KEY = 'pt-os.new-client.draft.v2';

/* ─────────────────────────────────────────────────────── PAGE EXPORT */
export default function NewPTClientPage() {
  return <Guard><NewClientForm /></Guard>;
}

/* ─────────────────────────────────────────────────────── SECTION (editorial dividers, no card) */
interface SectionProps {
  index: string;
  title: string;
  note?: string;
  last?: boolean;
  children: React.ReactNode;
}
function Section({ index, title, note, last, children }: SectionProps) {
  return (
    <section className={last ? '' : 'mb-7 border-b pb-7'} style={last ? undefined : { borderColor: 'var(--border)' }}>
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <span className="font-display text-[12px] font-[700] tracking-[0.03em]" style={{ color: 'var(--warning-text)' }}>{index}</span>
          <h2 className="font-display text-[19px] font-[700] leading-tight tracking-[-0.018em]" style={{ color: 'var(--text-primary)' }}>{title}</h2>
        </div>
        {note && <span className="shrink-0 text-[12px] font-[560]" style={{ color: 'var(--text-muted)' }}>{note}</span>}
      </div>
      <div className="mt-3.5">{children}</div>
    </section>
  );
}

/* ─────────────────────────────────────────────────────── MAIN FORM */
function NewClientForm() {
  const router = useRouter();
  const { toast } = useToast();

  const [form, setForm] = useState<FormData>(initForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [droppedImageSrc, setDroppedImageSrc] = useState<string | null>(null);
  const [photoDragOver, setPhotoDragOver] = useState(false);
  const [sheetRowCount, setSheetRowCount] = useState<number | null>(null);
  const [autofillNote, setAutofillNote] = useState('');
  const autofillTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initFormRef = useRef<FormData>(initForm());

  /* ── Auto-save draft (photo excluded — see useAutoSaveDraft) ── */
  const draftData = useMemo(() => {
    const { photoDataUrl: _omit, ...rest } = form;
    return rest;
  }, [form]);
  const isDirty = useMemo(
    () => JSON.stringify(draftData) !== JSON.stringify((() => { const { photoDataUrl: _o, ...r } = initFormRef.current; return r; })()),
    [draftData],
  );
  const { restore, clear, saveNow } = useAutoSaveDraft({ key: DRAFT_KEY, data: draftData, isDirty });

  useEffect(() => {
    const draft = restore();
    if (draft) {
      setForm((f) => ({ ...f, ...draft }));
      toast.info('Restored your unsaved draft.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isDirty || showSuccess) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty, showSuccess]);

  useEffect(() => {
    const cache = getSheetCacheSync();
    if (cache?.rowCount) setSheetRowCount(cache.rowCount);
  }, []);

  /* ── Sheet-import autofill (trimmed to the fields this form still collects) ── */
  useEffect(() => {
    if (autofillTimer.current) clearTimeout(autofillTimer.current);
    const digits = form.mobile.replace(/\D/g, '');
    if (digits.length < 10) { setAutofillNote(''); return; }
    autofillTimer.current = setTimeout(() => {
      const rec = lookupByMobile(form.mobile);
      if (!rec) return;
      let filled = 0;
      setForm((prev) => {
        const next = { ...prev };
        const sheetName = rec.name || [rec.first_name, rec.last_name].filter(Boolean).join(' ');
        if (sheetName && !prev.name) { next.name = sheetName; filled++; }
        const gMap: Record<string, FormData['gender']> = { male: 'Male', female: 'Female', other: 'Other', m: 'Male', f: 'Female' };
        const gKey = (rec.gender || '').toLowerCase().trim();
        const mappedGender = gMap[gKey];
        if (mappedGender && !prev.gender) { next.gender = mappedGender; filled++; }
        if (rec.dob && !prev.dob) { next.dob = rec.dob; filled++; }
        if (rec.email && !prev.email) { next.email = rec.email; filled++; }
        if (rec.address && !prev.address) { next.address = rec.address; filled++; }
        if (rec.emergency_no && !prev.emergencyPhone) { next.emergencyPhone = rec.emergency_no; filled++; }
        return next;
      });
      if (filled > 0) setAutofillNote(`Auto-filled ${filled} field${filled > 1 ? 's' : ''} from imported sheet`);
    }, 350);
    return () => { if (autofillTimer.current) clearTimeout(autofillTimer.current); };
  }, [form.mobile]);

  const set = useCallback(<K extends keyof FormData>(key: K, val: FormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  }, []);

  // Canonical field errors, computed once per render from the Zod schema.
  const fieldErrors = useMemo(() => {
    const result = clientCreateSchema.safeParse(form);
    const out: Record<string, string> = {};
    if (!result.success) {
      for (const issue of result.error.issues) {
        const k = issue.path[0];
        if (typeof k === 'string' && !out[k]) out[k] = String(issue.message);
      }
    }
    return out;
  }, [form]);

  const touchField = useCallback((key: string) => {
    setErrors((prev) => ({ ...prev, [key]: fieldErrors[key] ?? undefined }));
  }, [fieldErrors]);

  const progress = useMemo(() => computeProgress(form, fieldErrors), [form, fieldErrors]);
  const age = ageFrom(form.dob || null);

  const handleWhatsappToggle = (checked: boolean) => {
    setForm((prev) => ({ ...prev, whatsappSameAsMobile: checked, whatsapp: checked ? prev.mobile : prev.whatsapp }));
  };

  // Keep WhatsApp mirrored live while "same as mobile" is checked.
  useEffect(() => {
    if (form.whatsappSameAsMobile) set('whatsapp', form.mobile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.mobile, form.whatsappSameAsMobile]);

  const handleSaveDraft = () => {
    const ok = saveNow();
    toast[ok ? 'success' : 'error'](ok ? 'Draft saved.' : 'Could not save draft — storage unavailable.');
  };

  const handleCancel = () => {
    if (isDirty && !window.confirm('Discard unsaved changes?')) return;
    router.back();
  };

  const handleSubmit = async () => {
    const result = clientCreateSchema.safeParse(form);
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const k = issue.path[0];
        if (typeof k === 'string' && !fieldErrors[k]) fieldErrors[k] = String(issue.message);
      }
      setErrors(fieldErrors);
      toast.error('Please fix the highlighted fields.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.pt.create({
        name: form.name.trim(),
        gender: form.gender,
        dob: form.dob,
        mobile: form.mobile.replace(/\D/g, ''),
        whatsapp: form.whatsappSameAsMobile
          ? form.mobile.replace(/\D/g, '')
          : (form.whatsapp.replace(/\D/g, '') || undefined),
        email: form.email.trim() || undefined,
        emergency_contact: form.emergencyContact.trim() || undefined,
        emergency_phone: form.emergencyPhone.replace(/\D/g, '') || undefined,
        emergency_contact_relationship: form.emergencyRelationship.trim() || undefined,
        address: form.address.trim() || undefined,
        client_source: form.clientSource || undefined,
      } as Record<string, unknown>);
      const created = (res as { data?: { id?: string } })?.data;
      clear();
      setShowSuccess(true);
      setCreatedId(created?.id || null);
      if (form.photoDataUrl && created?.id) {
        try {
          await api.pt.uploadPhoto(created.id, form.photoDataUrl);
        } catch {
          toast.warning('Client created, but the photo upload failed. You can add it from the client profile.');
        }
      }
    } catch (err: unknown) {
      const message = errorMessage(err, 'Failed to create client.');
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setPhotoDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const result = await readImageAsDataUrl(file, AVATAR_RULES);
    if (!result.ok) { toast.error(result.message); return; }
    setDroppedImageSrc(result.dataUrl);
    setCropModalOpen(true);
  };

  /* ── SUCCESS SCREEN ── */
  if (showSuccess) {
    return (
      <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex min-h-[80vh] items-center justify-center px-5">
        <div className="w-full max-w-md text-center">
          <div className="relative inline-flex items-center justify-center mb-8">
            <m.div
              initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.1, type: 'spring', stiffness: 220, damping: 18 }}
              className="relative flex h-28 w-28 items-center justify-center rounded-[32px]"
              style={{ background: 'var(--gradient-brand)', boxShadow: 'var(--shadow-brand-lg)' }}
            >
              <m.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3, type: 'spring', stiffness: 300 }}>
                <CheckCircle2 size={52} color="#fff" strokeWidth={1.5} />
              </m.div>
            </m.div>
          </div>

          <m.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
            <h2 className="text-[32px] font-[900] tracking-[-0.04em] text-slate-900 leading-none mb-3">Client Onboarded!</h2>
            <p className="text-[15px] text-slate-500 leading-relaxed mb-6">
              <span className="font-[700] text-slate-800">{form.name}</span> has been registered.
            </p>
          </m.div>

          <m.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="flex flex-col gap-3 justify-center mt-6">
            {/* A login is the first thing this person needs, and the trainer is
                already looking at the screen that has their email in it. Asking
                for it later means remembering to come back. */}
            {createdId && form.email.trim() && (
              <div className="mb-1 text-left">
                <ClientLoginCard clientId={createdId} />
              </div>
            )}
            <Button
              style={{ background: 'var(--gradient-brand)', color: '#fff' }}
              onClick={() => router.push(`/pt-os/welcome-tour?client_id=${createdId}`)}
            >
              <Sparkles size={17} className="mr-2" />
              {'Start Welcome & Tour'}
            </Button>
            {/* Step 1 of the K11 sequence is the welcome and gym tour. Screening
                is not lost: the journey points at it after the tour, and a
                provisional enrolment stays pending until it is done. */}
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button variant="outline" onClick={() => router.push(`/pt-os/clients/${createdId}`)}>
                View Client Profile
              </Button>
              <Button variant="ghost" onClick={() => { setShowSuccess(false); setForm(initForm()); initFormRef.current = initForm(); setErrors({}); }}>
                Onboard Another
              </Button>
            </div>
          </m.div>
        </div>
      </m.div>
    );
  }

  return (
    <PageContainer>

      {/* Quiet studio top row: Back replaces the old footer Cancel; the hero
          below remains the live shared PageHero, unchanged. */}
      <div className="flex w-full items-center gap-2.5">
        <button
          type="button"
          onClick={handleCancel}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full pr-1 text-[12px] font-[620] transition-opacity hover:opacity-80 active:opacity-70"
          style={{ color: 'var(--text-muted)' }}
        >
          <span
            aria-hidden
            className="flex h-[38px] w-[38px] items-center justify-center rounded-full border"
            style={{
              background: 'var(--bg-card)',
              borderColor: 'var(--border)',
              color: 'var(--text-primary)',
              boxShadow: '0 1px 2px rgb(var(--rgb-gray-900) / 0.04)',
            }}
          >
            <ArrowLeft size={17} strokeWidth={2.1} />
          </span>
          Back
        </button>
        <span
          className="ml-auto inline-flex items-center gap-1.5 text-[12px] font-[650]"
          style={{ color: 'var(--text-muted)' }}
        >
          <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--gold)' }} />
          Draft autosaved
        </span>
      </div>

      {/* ── PAGE HEADER ── */}
      {/* The form keeps its max-w-3xl reading measure — a column of inputs is
          unusable at 1280px — but the hero and the container around it now sit
          where the dashboard's do — currently `pt-1`, read off PageContainer
          rather than repeated here so a future change there does not leave
          this comment describing a gap that no longer exists. */}
      <PageHero
        icon={<Award size={20} />}
        title="New PT Client"

      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] font-[800] uppercase tracking-wider" style={{ color: 'rgb(var(--rgb-white) / 0.66)' }}>Progress</span>
          <span className="text-[12px] font-[800] tabular-nums text-white">{progress}%</span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full"
          style={{ background: 'rgb(var(--rgb-white) / 0.16)' }}
          role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}
          aria-label="Form completion">
          <m.div
            className="h-full rounded-full"
            style={{ background: 'var(--gradient-brand)' }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.4, ease: EASE }}
          />
        </div>
      </PageHero>

      <div className="mx-auto w-full max-w-3xl">
        {/* ── SHEET IMPORT BANNER ── */}
        {sheetRowCount !== null && (
          <m.div
            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            className="mb-5 flex items-center gap-3 rounded-[14px] px-4 py-3"
            style={{ background: 'rgb(var(--rgb-indigo-600) / 0.07)', border: '1px solid rgb(var(--rgb-indigo-600) / 0.18)' }}
          >
            <FileSpreadsheet size={15} style={{ color: 'var(--success-text)', flexShrink: 0 }} />
            <span className="text-[12.5px] font-[640] flex-1" style={{ color: 'var(--success-text)' }}>
              {sheetRowCount} records imported — enter mobile number to auto-fill fields
            </span>
            <button onClick={() => setSheetRowCount(null)} className="opacity-60 hover:opacity-100 transition-opacity">
              <X size={13} style={{ color: 'var(--success-text)' }} />
            </button>
          </m.div>
        )}

        <m.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }}>

          {/* ═══ 01 BASIC INFORMATION ═══ */}
          <Section index="01" title="Basic information" note="* required">
            <div className="flex flex-col gap-4">
              <FloatInput tone="brand"
                label="Full Name" required value={form.name}
                onChange={(v) => set('name', v)}
                onBlur={() => touchField('name')}
                error={errors.name}
              />

              {/*
                Required, single-select, and until now three bare <button>s.
                They looked correct and said nothing: no name for the set, no
                way to report WHICH one is chosen, and an error message sitting
                beside a group it was not attached to. A screen reader user
                heard "Male, button" three times and could not tell that one
                was already selected — on a field the form refuses to submit
                without.

                role="group" + aria-pressed rather than role="radiogroup":
                radiogroup obliges a roving tabindex and arrow-key navigation,
                and declaring the role without implementing the interaction
                model is worse than not declaring it, because assistive
                technology then promises behaviour that is not there. Tab
                through three toggle buttons is honest and works today.
              */}
              <div role="group" aria-labelledby="gender-label" aria-describedby={errors.gender ? 'gender-error' : undefined}>
                <p id="gender-label" className="mb-1.5 text-[12px] font-[650] leading-none" style={{ color: 'var(--field-label)' }}>
                  Gender <span style={{ color: 'var(--danger-text)' }}>*</span>
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {GENDERS.map((g) => {
                    const selected = form.gender === g;
                    return (
                      <button
                        key={g} type="button"
                        aria-pressed={selected}
                        onClick={() => { set('gender', g); setErrors((e) => { const n = { ...e }; delete n.gender; return n; }); }}
                        className="min-h-[44px] rounded-full px-3 text-[12.5px] transition-colors duration-150"
                        style={{
                          background: selected ? 'var(--choice-selected-bg)' : 'var(--field-bg)',
                          color: selected ? 'var(--choice-selected-fg)' : 'var(--text-secondary)',
                          border: '1px solid transparent',
                          fontWeight: selected ? 680 : 600,
                        }}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
                {errors.gender && <p id="gender-error" role="alert" className="mt-1.5 text-[12px] font-medium" style={{ color: 'var(--danger-text)' }}>{errors.gender}</p>}
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-3">
                <FloatInput tone="brand"
                  label="Date of Birth" type="date" value={form.dob}
                  onChange={(v) => set('dob', v)}
                  onBlur={() => touchField('dob')}
                  error={errors.dob}
                />
                <FloatInput tone="brand" label="Age" value={age !== null ? String(age) : ''} onChange={() => {}} disabled />
              </div>

              <div>
                <FloatInput tone="brand"
                  label="Contact Number" type="tel" required value={form.mobile}
                  onChange={(v) => set('mobile', v)}
                  onBlur={() => touchField('mobile')}
                  error={errors.mobile}
                />
                <AnimatePresence>
                  {autofillNote && (
                    <m.div
                      initial={{ opacity: 0, y: -4, height: 0 }} animate={{ opacity: 1, y: 0, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                      className="mt-1.5 flex items-center gap-2 rounded-[10px] px-3 py-2"
                      style={{ background: 'rgb(var(--rgb-indigo-600) / 0.08)', border: '1px solid rgb(var(--rgb-indigo-600) / 0.18)' }}
                    >
                      <CheckCircle2 size={12} style={{ color: 'var(--success-text)', flexShrink: 0 }} />
                      <span className="text-[12px] font-[640]" style={{ color: 'var(--success-text)' }}>{autofillNote}</span>
                    </m.div>
                  )}
                </AnimatePresence>
              </div>

              <div>
                <FloatInput tone="brand"
                  label="WhatsApp Number" type="tel" optional value={form.whatsapp}
                  onChange={(v) => set('whatsapp', v)}
                  onBlur={() => touchField('whatsapp')}
                  error={errors.whatsapp}
                  disabled={form.whatsappSameAsMobile}
                />
                <label className="mt-1 flex min-h-[44px] cursor-pointer select-none items-center gap-2">
                  <input
                    type="checkbox" checked={form.whatsappSameAsMobile}
                    onChange={(e) => handleWhatsappToggle(e.target.checked)}
                    className="h-[18px] w-[18px] rounded accent-[var(--choice-selected-bg)]"
                  />
                  <span className="text-[12.5px] font-[560]" style={{ color: 'var(--text-secondary)' }}>Same as Mobile</span>
                </label>
              </div>

              <FloatInput tone="brand"
                label="Email Address" type="email" optional value={form.email}
                onChange={(v) => set('email', v)}
                onBlur={() => touchField('email')}
                error={errors.email}
              />
            </div>
          </Section>

          {/* ═══ 02 EMERGENCY CONTACT ═══ */}
          <Section index="02" title="Emergency contact">
            <div className="flex flex-col gap-4">
              <FloatInput tone="brand"
                label="Emergency Contact Name" optional value={form.emergencyContact}
                onChange={(v) => set('emergencyContact', v)}
              />

              <FloatInput tone="brand"
                label="Emergency Contact Number" type="tel" optional value={form.emergencyPhone}
                onChange={(v) => set('emergencyPhone', v)}
                onBlur={() => touchField('emergencyPhone')}
                error={errors.emergencyPhone}
              />

              <div className="grid grid-cols-2 gap-3">
                <SearchableSelect
                  label="Relationship"
                  required={hasEmergencyContact(form)}
                  optional={!hasEmergencyContact(form)}
                  value={form.emergencyRelationship}
                  onChange={(v) => { set('emergencyRelationship', v); setErrors((e) => { const n = { ...e }; delete n.emergencyRelationship; return n; }); }}
                  options={RELATIONSHIPS}
                  error={errors.emergencyRelationship}
                />

                {/* Closed list — allowCustom off. See CLIENT_SOURCES above. */}
                <SearchableSelect
                  label="Client Source"
                  optional
                  value={form.clientSource}
                  onChange={(v) => set('clientSource', v)}
                  options={CLIENT_SOURCES}
                  allowCustom={false}
                />
              </div>

              <FloatInput tone="brand"
                label="Address" optional value={form.address}
                onChange={(v) => set('address', v)}
                multiline autoGrow
              />
            </div>
          </Section>

          {/* ═══ 03 PROFILE PHOTO ═══ */}
          <Section index="03" title="Profile photo" note="Optional" last>
            {form.photoDataUrl ? (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={form.photoDataUrl} alt="Client preview" width={56} height={56} decoding="async" className="h-[56px] w-[56px] rounded-full object-cover" style={{ border: '1px solid var(--border)' }} />
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setCropModalOpen(true)} className="min-h-[44px] rounded-full px-3 text-[12px] font-[650]" style={{ color: 'var(--action-text)' }}>
                    Change Photo
                  </button>
                  <button type="button" onClick={() => set('photoDataUrl', null)} className="min-h-[44px] rounded-full px-3 text-[12px] font-[650]" style={{ color: 'var(--text-muted)' }}>
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <div
                role="button" tabIndex={0}
                onDragOver={(e) => { e.preventDefault(); setPhotoDragOver(true); }}
                onDragLeave={() => setPhotoDragOver(false)}
                onDrop={handlePhotoDrop}
                onClick={() => setCropModalOpen(true)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCropModalOpen(true); } }}
                className="flex min-h-[56px] w-full cursor-pointer items-center gap-3 rounded-[18px] px-1 py-2 text-left transition-colors duration-150"
                style={{
                  background: photoDragOver ? 'var(--brand-soft)' : 'transparent',
                  boxShadow: photoDragOver ? '0 0 0 2px var(--brand)' : 'none',
                }}
              >
                <span
                  className="relative flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full"
                  style={{ background: 'var(--field-bg)', color: 'var(--text-muted)' }}
                >
                  <Camera size={20} />
                  <span
                    aria-hidden
                    className="absolute -bottom-0.5 -right-0.5 flex h-[22px] w-[22px] items-center justify-center rounded-full"
                    style={{ background: 'var(--brand)', color: 'var(--gray-0)', border: '2px solid var(--canvas-quiet, var(--bg-canvas))' }}
                  >
                    <Plus size={11} strokeWidth={2.6} />
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] font-[650] leading-tight" style={{ color: 'var(--text-primary)' }}>
                    {photoDragOver ? 'Drop here' : 'Add a profile photo'}
                  </span>
                  <span className="mt-1 block text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    JPG or PNG · Optional
                  </span>
                </span>
                <span className="shrink-0 text-[12px] font-[680]" style={{ color: 'var(--action-text)' }}>
                  {photoDragOver ? 'Drop' : 'Upload'}
                </span>
              </div>
            )}
          </Section>

        </m.div>
      </div>

      {/* ── STICKY FOOTER ── quiet Save Draft + pill rose-gradient Create Client */}
      <div className="page-action-bar" style={{ background: 'var(--canvas-quiet, var(--bg-card))', borderTop: '1px solid var(--border)' }}>
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <Button
            variant="ghost"
            size="lg"
            onClick={handleSaveDraft}
            className="rounded-full px-3 text-[13px] font-[620]"
          >
            Save Draft
          </Button>
          <Button
            size="lg"
            iconLeft={!saving ? <Check size={14} /> : undefined}
            loading={saving} disabled={saving}
            onClick={handleSubmit}
            className="rounded-full px-5 text-[13px] font-[690]"
            style={{ background: 'var(--gradient-brand)', color: 'var(--gray-0)' }}
          >
            {saving ? 'Creating...' : 'Create Client'}
          </Button>
        </div>
      </div>

      <PhotoCropModal
        open={cropModalOpen}
        initialImageSrc={droppedImageSrc}
        onClose={() => { setCropModalOpen(false); setDroppedImageSrc(null); }}
        onConfirm={(dataUrl) => { set('photoDataUrl', dataUrl); setDroppedImageSrc(null); }}
      />
    </PageContainer>
  );
}
