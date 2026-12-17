'use client';

import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hasPtTerm, type PtTermFields } from '@/lib/pt-term';
import type { ScreeningSummary } from '@/lib/screening';
import { useRouter } from 'next/navigation';
import { m, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Calendar, Award, Clock, Dumbbell,
  Check, Sparkles, AlertCircle, Loader2, X, Download, FileSignature,
  ShieldAlert, IndianRupee,
} from 'lucide-react';
import Guard from '@/components/Guard';
import { Button, PageContainer, PageHero } from '@/components/ui';
import FloatInput from '@/components/ui/FloatInput';
import { FormSection } from '@/components/ui/form';
import SearchableSelect from '@/components/pt-os/SearchableSelect';
import { AGREEMENT_TEXT, PAYMENT_METHODS, ageFrom } from '@/lib/enrollment';
import { SignaturePad } from '@/components/pt-os/shared/SignaturePad';
import { GOAL_TYPE_META } from '@/components/pt-os/goal-assessment/types';
import type { PtPackage } from '@/components/packages/PackageForm';
import { api } from '@/lib/api';
import { ApiError, apiBase, tenantAuthHeaders } from '@/lib/http';
import { toMoneyOrNull } from '@/lib/forms/normalize';
import { todayISO } from '@/lib/forms/domain';
import { useToast } from '@/lib/toast';
import { useAutoSaveDraft } from '@/hooks/useAutoSaveDraft';
import { useDialogA11y } from '@/hooks/useDialogA11y';
import { errorMessage } from '@/lib/forms/errors';
import {
  clientEnrollSchema,
  ENROLL_SESSIONS_PER_WEEK,
  ENROLL_SESSION_MINUTES,
  ENROLL_EQUIPMENT,
} from '@/lib/forms/schemas/client';
import { ptEndDate, renewalBalance } from '@/lib/forms/schemas/renewPt';
import {
  formatWeeklyCommitment,
  trainingDaysFrom,
  weeklyCommitmentMinutes,
} from '@/lib/goal-plan';
import { recommendTrainingSplit, buildRoutineBlueprint } from '@/lib/goal-scheduling';
import JourneyNextButton from '@/components/pt-os/client/JourneyNextButton';
import { dbDay } from '@/lib/format';

/* ─────────────────────────────────────────────────────── TYPES */
interface EnrollFormData {
  startDate: string;
  duration: string; // '1'..'12'
  trainerId: string;
  trainerName: string;
  trainingMode: 'Offline' | 'Online' | 'Hybrid' | '';
  workoutExperienceLevel: string;
  previousTrainerExperience: boolean;
  workoutTime: string;
  trainingDays: string[];
  sessionsPerWeek: string; // '1'..'7'
  sessionMinutes: string; // '30'..'90'
  equipment: string;
  // Payment Details — mirrors the existing pt_clients.final_amount /
  // paid_amount columns already used across the rest of the app (add-client,
  // renew, payments, dues, commissions). Kept as strings like every other
  // field here; parsed with Number() at the validation/computation/submit
  // boundaries, never stored as a parsed number in form state.
  finalAmount: string;
  amountPaid: string;
  /** How the enrolling payment was taken. One of PAYMENT_METHODS. */
  paymentMethod: string;
  /** First-enrolment entitlement source: catalogue package or custom term. */
  enrolmentMode: 'catalogue' | 'custom';
  packageId: string;
  /** Custom explicit session entitlement; blank means the suggested count. */
  sessionCount: string;
}

/** What the header needs to make the page about a person rather than a form. */
interface ClientMeta {
  name: string;
  photoUrl: string | null;
  dob: string | null;
  weight: number | null;
  goal: string | null;
  memberSince: string | null;
}

interface FormErrors {
  startDate?: string; duration?: string; trainingMode?: string;
  workoutTime?: string; trainingDays?: string; sessionsPerWeek?: string;
  sessionMinutes?: string; equipment?: string;
  finalAmount?: string; amountPaid?: string; paymentMethod?: string;
  [key: string]: string | undefined;
}

/* ─────────────────────────────────────────────────────── CONSTANTS */
const DURATIONS = Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1} Month${i > 0 ? 's' : ''}` }));

const TRAINING_MODES = [
  { value: 'Offline', label: 'Offline', icon: '🏢' },
  { value: 'Online', label: 'Online', icon: '💻' },
  { value: 'Hybrid', label: 'Hybrid', icon: '🔄' },
];

// Same value set as pt_lifestyle_assessments.workout_experience_level.
const WORKOUT_EXPERIENCE_OPTIONS = [
  { value: 'beginner', label: 'Beginner', icon: '🚫' },
  { value: 'intermediate', label: 'Intermediate', icon: '🏋️' },
  { value: 'advanced', label: 'Advanced', icon: '🔥' },
  { value: 'athlete', label: 'Athlete', icon: '🏆' },
];

const DAYS = [
  { key: 'Mon', letter: 'M', full: 'Monday' },
  { key: 'Tue', letter: 'T', full: 'Tuesday' },
  { key: 'Wed', letter: 'W', full: 'Wednesday' },
  { key: 'Thu', letter: 'T', full: 'Thursday' },
  { key: 'Fri', letter: 'F', full: 'Friday' },
  { key: 'Sat', letter: 'S', full: 'Saturday' },
  { key: 'Sun', letter: 'S', full: 'Sunday' },
];

const TRAINING_DAYS_OPTIONS = ENROLL_SESSIONS_PER_WEEK.map((v) => ({
  value: v, label: `${v} day${v === '1' ? '' : 's'}`,
}));

const SESSION_MINUTES_OPTIONS = ENROLL_SESSION_MINUTES.map((v) => ({
  value: v, label: `${v} minutes`,
}));

const EQUIPMENT_OPTIONS = [
  { value: 'full_gym', label: 'Full Gym' },
  { value: 'dumbbells', label: 'Dumbbells Only' },
  { value: 'bodyweight', label: 'Bodyweight' },
  { value: 'bands', label: 'Resistance Bands' },
] satisfies { value: (typeof ENROLL_EQUIPMENT)[number]; label: string }[];

const EASE = [0.16, 1, 0.3, 1] as const;

/* ─────────────────────────────────────────────────────── HELPERS */
function fmtDateLong(d: string): string {
  if (!d) return '—';
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? '—' : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });
}
function daysBetween(a: string, b: string): number {
  const d1 = new Date(a), d2 = new Date(b);
  if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return 0;
  return Math.round((d2.getTime() - d1.getTime()) / 86400000);
}
function fmtINR(n: number): string {
  return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}
/** A native `<input type="time">` only ever displays a 24-hour "HH:MM"
 *  value — a client enrolled before this field became one converts its
 *  preferred_workout_time from the old picker's "5:00 AM" label format so
 *  the time still shows up here instead of appearing blank. */
function to24Hour(v: string): string {
  if (!v) return '';
  if (/^\d{2}:\d{2}$/.test(v)) return v;
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(v.trim());
  if (!m) return '';
  let h = parseInt(m[1], 10) % 12;
  if (m[3].toUpperCase() === 'PM') h += 12;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}
/**
 * One money field's value, read the way the rest of the app reads money.
 *
 * `Number('8,000')` is NaN and `parseFloat('8,000')` is 8, and this form used
 * one of each: the validator refused the separator and the balance preview
 * quietly showed ₹8. Writing eight thousand with a comma is how a studio owner
 * writes eight thousand, so neither answer was acceptable.
 *
 * `toMoneyOrNull` strips the separator and the rupee sign, rounds at the paise
 * through a scaled integer, and still distinguishes absent (null) from
 * unparseable (NaN) — which the schema needs, because "Amount Paid is
 * required" and "Enter a valid amount" are different messages.
 */
function money(raw: string): number | null {
  const n = toMoneyOrNull(raw);
  return n === null || Number.isNaN(n) ? null : n;
}

/* ─────────────────────────────────────────────────────── VALIDATION */
/** The canonical schema's errors, keyed by field. Used both on blur and on
 *  submit so early feedback cannot word a rule differently from the save. */
function fieldErrors(form: EnrollFormData): FormErrors {
  const parsed = clientEnrollSchema.safeParse(form);
  const out: FormErrors = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const k = issue.path[0];
      if (typeof k === 'string' && !out[k]) out[k] = issue.message;
    }
  }
  return out;
}

// Payment fields are the trainer's, like every other field on this form: they
// own the studio. They used to be admin/manager-only, which — once the trainer
// became the owner — left the one person running the studio unable to record
// what a client paid at enrolment.
function initForm(): EnrollFormData {
  return {
    startDate: todayISO(), duration: '',
    trainerId: '', trainerName: '', trainingMode: '', workoutExperienceLevel: '',
    previousTrainerExperience: false, workoutTime: '',
    trainingDays: [], sessionsPerWeek: '', sessionMinutes: '60', equipment: 'full_gym',
    finalAmount: '', amountPaid: '', paymentMethod: '',
    enrolmentMode: 'custom', packageId: '', sessionCount: '',
  };
}

/** Inclusive end date from an exact day count (catalogue snapshot). */
function addDaysIso(start: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !Number.isFinite(days) || days < 1) return '';
  const d = new Date(`${start}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + days - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/* ─────────────────────────────────────────────────────── PAGE EXPORT */
/** The active goal from the Goals page, as a label. */
function activeGoalLabel(goals: Record<string, unknown>[] | undefined): string | null {
  const g = (goals ?? []).find((x) => x.is_active);
  if (!g) return null;
  if (g.goal_type === 'custom') return String(g.goal_other ?? '') || 'Custom goal';
  return GOAL_TYPE_META.find((m) => m.value === g.goal_type)?.label ?? String(g.goal_type ?? '');
}

export default function PTEnrollmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Guard><EnrollForm clientId={id} /></Guard>;
}

/* ─────────────────────────────────────────────────────── MAIN FORM */
function EnrollForm({ clientId }: { clientId: string }) {
  const router = useRouter();
  const { toast } = useToast();

  const [clientName, setClientName] = useState('');
  const [clientMeta, setClientMeta] = useState<ClientMeta | null>(null);
  // The agreement gate, and what comes after it.
  const [agreementOpen, setAgreementOpen] = useState(false);
  // The digital agreement sheet: a document the client signs, previously
  // dismissible only by tapping the backdrop and with focus left on the page
  // behind it.
  const agreementRef = useDialogA11y({
    open: agreementOpen,
    onClose: () => setAgreementOpen(false),
  });
  const [agreementChecked, setAgreementChecked] = useState(false);
  const [signature, setSignature] = useState('');
  const [enrolled, setEnrolled] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [hasRenewed, setHasRenewed] = useState(false);
  // This client already has a term, so this page is editing it rather than
  // enrolling them. An edit must not re-open the signed agreement: correcting a
  // start date or a fee is not a new contract, and the only way past that gate
  // is a fresh signature the client never gave.
  const [editing, setEditing] = useState(false);
  // The term actually on file. The form's live dates are a preview of unsaved
  // edits, so they cannot describe the current term.
  const [termStart, setTermStart] = useState('');
  const [termEnd, setTermEnd] = useState('');
  const [termDuration, setTermDuration] = useState('');
  const [termMoney, setTermMoney] = useState({ fee: 0, paid: 0 });
  // Sent back unchanged. The server auto-promotes to 'active' whenever a term
  // is in the payload, which would flip a provisional (screening-pending)
  // enrolment on the strength of an edit.
  const [clientStatus, setClientStatus] = useState('');
  // What a NEW client's screening is still missing. It no longer stops the
  // enrolment: the server writes the term and keeps the client 'pending' until
  // the consent and PAR-Q are complete, and this warns the trainer up front.
  const [screeningMissing, setScreeningMissing] = useState<{ consent: boolean; parq: boolean; block: string | null } | null>(null);
  // The server kept this enrolment provisional — term written, activation
  // waiting on screening. Read from the PATCH response, not guessed here.
  const [activationPending, setActivationPending] = useState(false);
  const [form, setForm] = useState<EnrollFormData>(initForm);
  const [packages, setPackages] = useState<PtPackage[]>([]);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  // Persistent (not auto-dismissing) save-failure banner. A toast alone was
  // reported as "click Finish, nothing happens" — whatever the underlying
  // cause, a transient toast is too easy to miss entirely on a fast failure.
  // This stays on screen with the raw error text until the user dismisses
  // it or a save succeeds.
  const [submitError, setSubmitError] = useState<string | null>(null);
  const initFormRef = useRef<EnrollFormData>(initForm());

  // Scroll-to-error targets: a validation failure that only shows a toast +
  // an inline error message is easy to miss when the offending field is
  // scrolled off-screen (e.g. the user is down at the sticky Finish button).
  // handleSubmit scrolls the first invalid field into view on block.
  const fieldRefs = useRef<Partial<Record<keyof FormErrors, HTMLDivElement | null>>>({});
  const bindFieldRef = (key: keyof FormErrors) => (el: HTMLDivElement | null) => {
    fieldRefs.current[key] = el;
  };

  const draftKey = `pt-os.enroll.${clientId}.draft.v1`;
  const isDirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(initFormRef.current), [form]);
  const { restore, clear, saveNow } = useAutoSaveDraft({ key: draftKey, data: form, isDirty });

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const listPackages = api.automation?.ptPackages?.list;
      const packagesPromise: Promise<PtPackage[]> = typeof listPackages === 'function'
        ? Promise.resolve(listPackages({ is_active: 'true' }))
            .then((r) => (Array.isArray(r?.data) ? (r.data as PtPackage[]) : []))
            .catch(() => [] as PtPackage[])
        : Promise.resolve([] as PtPackage[]);
      const [clientRes, renewalsRes, goalsRes, loadedPackages] = await Promise.all([
        api.pt.client(clientId) as Promise<{ data?: Record<string, unknown> }>,
        api.clients.renewalHistory(clientId).catch(() => ({ data: [] as unknown[] })),
        // The goal shown here is the one set on the Goals page. The profile's
        // own `goal` text was a second, older goal nothing kept in step.
        (api.progress.goals.list({ client_id: clientId }) as Promise<{ data?: Record<string, unknown>[] }>)
          .catch((err: unknown) => { console.warn('[enroll] goals unavailable', err); return { data: [] as Record<string, unknown>[] }; }),
        packagesPromise,
      ]);
      const c = clientRes?.data;
      const activePackages = loadedPackages.filter((p) => p && p.is_active !== false);
      setPackages(activePackages);
      if (!c) { setLoadError('Client not found.'); setLoading(false); return; }
      // A client who has renewed is not enrolled again: their paid total is a
      // lifetime figure and this screen treats it as this term's, so saving
      // here either fails or rewrites their payment history (payments audit
      // PAY-1). The server refuses it too (USE_RENEW); this says so up front.
      setHasRenewed(Array.isArray(renewalsRes?.data) && renewalsRes.data.length > 0);
      const hasTerm = hasPtTerm(c as PtTermFields);
      // An END DATE is what every path that actually creates a term writes —
      // enrol, renew, and a member's UPI purchase (backend lib/ptTerm.js).
      // hasPtTerm also accepts a price on the row, and a package sets one at
      // creation; treating that as "already enrolled" would skip the
      // signature on somebody's first term.
      const hasExistingTerm = /^\d{4}-\d{2}-\d{2}/.test(String(c.pt_end_date ?? '').trim());
      setEditing(hasExistingTerm);
      setTermStart(dbDay(c.pt_start_date));
      setTermEnd(dbDay(c.pt_end_date));
      setTermDuration(String(c.duration_months ?? ''));
      setTermMoney({ fee: Number(c.final_amount) || 0, paid: Number(c.paid_amount) || 0 });
      setClientStatus(String(c.status ?? ''));
      const screening = c.screening as ScreeningSummary | undefined;
      if (screening && !hasTerm && !screening.complete) {
        setScreeningMissing({
          consent: screening.consent.status !== 'completed',
          parq: !screening.parq.complete || screening.parq.status === 'none' || screening.parq.status === 'in_progress',
          block: screening.block?.message ?? null,
        });
      } else {
        setScreeningMissing(null);
      }
      setClientName(String(c.name ?? ''));
      setClientMeta({
        name: String(c.name ?? ''),
        photoUrl: c.photo_url ? String(c.photo_url) : null,
        dob: c.dob ? String(c.dob) : null,
        weight: Number(c.weight) > 0 ? Number(c.weight) : null,
        goal: activeGoalLabel(goalsRes?.data) ?? (c.goal ? String(c.goal) : null),
        // joining_date is the studio's own record of when they signed up;
        // created_at is when the row happened to be typed in. Prefer the
        // first and fall back to the second.
        memberSince: (c.joining_date ?? c.created_at) ? String(c.joining_date ?? c.created_at) : null,
      });

      const days = typeof c.preferred_training_days === 'string' && c.preferred_training_days
        ? c.preferred_training_days.split(',').map((d) => d.trim()).filter(Boolean)
        : [];

      const loaded: EnrollFormData = {
        // An existing term's start date is kept; a client with no term starts
        // today. Client creation used to stamp pt_start_date on everyone, so a
        // stale "start" from the day they were added would otherwise pre-fill.
        startDate: (hasTerm && dbDay(c.pt_start_date)) || todayISO(),
        duration: c.duration_months ? String(c.duration_months) : '',
        trainerId: String(c.trainer_id ?? ''),
        trainerName: String(c.trainer_name ?? ''),
        trainingMode: (String(c.training_mode ?? '') as EnrollFormData['trainingMode']) || '',
        workoutExperienceLevel: String(c.workout_experience_level ?? ''),
        previousTrainerExperience: Boolean(c.previous_trainer_experience),
        workoutTime: to24Hour(String(c.preferred_workout_time ?? '')),
        trainingDays: days,
        sessionsPerWeek: c.sessions_per_week ? String(c.sessions_per_week) : '',
        sessionMinutes: c.session_minutes ? String(c.session_minutes) : '',
        equipment: String(c.equipment ?? ''),
        // pt_clients.final_amount / paid_amount default to 0 (NOT NULL) in the
        // database, so a freshly created client would otherwise pre-fill these
        // money fields with "0" before any real price has been entered.
        // Treat 0 as "not set yet" here so the fields start blank. Note the
        // numeric coercion: Postgres returns numeric columns as strings, so a
        // zero comes back as "0.00" — which is truthy and would slip through a
        // plain `c.final_amount ?` check.
        finalAmount: Number(c.final_amount) > 0 ? String(c.final_amount) : '',
        amountPaid: Number(c.paid_amount) > 0 ? String(c.paid_amount) : '',
        paymentMethod: String(c.payment_method ?? ''),
        enrolmentMode: !hasExistingTerm && activePackages.length > 0 ? 'catalogue' : 'custom',
        packageId: '',
        sessionCount: '',
      };

      // A draft written before the client row was last saved is stale — the
      // server copy already holds anything that changed since.
      const draft = restore(c.updated_at ? { notBefore: Date.parse(String(c.updated_at)) } : undefined);
      const finalForm = draft ? { ...loaded, ...draft } : loaded;
      setForm(finalForm);
      initFormRef.current = loaded;
      if (draft) toast.info('Restored your unsaved draft.');
    } catch (err: unknown) {
      setLoadError(errorMessage(err, 'Failed to load client.'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const set = useCallback(<K extends keyof EnrollFormData>(key: K, val: EnrollFormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  }, []);

  const validateOnBlur = (key: keyof FormErrors) => {
    const next = fieldErrors(form)[key];
    setErrors((e) => ({ ...e, [key]: next }));
  };

  const selectedPackage = useMemo(
    () => packages.find((p) => p.id === form.packageId) ?? null,
    [packages, form.packageId],
  );
  const catalogueMode = !editing && form.enrolmentMode === 'catalogue';
  const isCatalogue = catalogueMode && selectedPackage != null;
  const endDate = useMemo(() => {
    if (isCatalogue && selectedPackage) {
      return addDaysIso(form.startDate, Number(selectedPackage.duration_days));
    }
    // An existing term keeps its exact end date on an unchanged re-submission —
    // catalogue terms can span an exact day count that month arithmetic would
    // otherwise shift, and the ledger treats a changed window as immutable.
    if (editing && termEnd && form.startDate === termStart && form.duration === termDuration) {
      return termEnd;
    }
    return ptEndDate(form.startDate, Number(form.duration)) ?? '';
  }, [form.startDate, form.duration, isCatalogue, selectedPackage, editing, termEnd, termStart, termDuration]);
  /** The header chips. Built as a list so a client missing a date of birth or
   *  a goal gets a shorter row rather than a row of em-dashes. */
  const heroFacts = useMemo(() => {
    const out: { label: string; value: string }[] = [];
    if (!clientMeta) return out;
    if (clientMeta.memberSince) {
      const y = new Date(clientMeta.memberSince).getUTCFullYear();
      if (Number.isFinite(y)) out.push({ label: 'Member since', value: String(y) });
    }
    const age = ageFrom(clientMeta.dob);
    if (age != null) out.push({ label: 'Age', value: String(age) });
    if (clientMeta.weight != null) out.push({ label: 'Weight', value: `${clientMeta.weight} kg` });
    if (clientMeta.goal) out.push({ label: 'Goal', value: clientMeta.goal });
    return out;
  }, [clientMeta]);

  const balanceDue = useMemo(
    () => renewalBalance(money(form.finalAmount) ?? 0, money(form.amountPaid) ?? 0),
    [form.finalAmount, form.amountPaid],
  );
  const isPaidInFull = (money(form.finalAmount) ?? 0) > 0 && balanceDue === 0;
  // D7: months × 4 × sessions/week is the ledger's default session grant and
  // the suggested default for a custom term. Total Weeks is the calendar span
  // to the end date instead, so a 3-month term reads ~13 weeks, not 12.
  const fourWeekMonths = form.duration ? Number(form.duration) * 4 : 0;
  const estimatedSessions = fourWeekMonths && form.sessionsPerWeek ? fourWeekMonths * Number(form.sessionsPerWeek) : 0;
  const totalWeeks = form.startDate && endDate
    ? Math.max(1, Math.round(daysBetween(form.startDate, endDate) / 7))
    : fourWeekMonths;
  const customSessionSuggestion = estimatedSessions > 0 ? estimatedSessions : 0;
  const customSessionCount = form.sessionCount.trim() !== ''
    ? Number(form.sessionCount)
    : customSessionSuggestion;
  const entitlementCount = isCatalogue
    ? Number(selectedPackage?.session_count ?? 0)
    : (!editing ? customSessionCount : 0);
  const daysRemaining = endDate ? daysBetween(todayISO(), endDate) : null;
  const startsToday = form.startDate === todayISO();
  const endingSoon = daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= 7;

  const toggleDay = (key: string) => {
    setForm((prev) => ({
      ...prev,
      trainingDays: prev.trainingDays.includes(key)
        ? prev.trainingDays.filter((d) => d !== key)
        : [...prev.trainingDays, key],
    }));
    setErrors((e) => ({ ...e, trainingDays: undefined }));
  };

  const choosePackage = (pkgId: string) => {
    const pkg = packages.find((p) => p.id === pkgId) ?? null;
    setForm((prev) => ({
      ...prev,
      packageId: pkgId,
      ...(pkg ? {
        finalAmount: String(pkg.price),
        duration: String(Math.max(1, Math.min(60, Math.round(Number(pkg.duration_days) / 30) || 1))),
      } : {}),
    }));
    setErrors((e) => ({ ...e, packageId: undefined, duration: undefined, finalAmount: undefined }));
  };

  const availability = useMemo(() => {
    const days = trainingDaysFrom(form.sessionsPerWeek, 3);
    const preferredDays = DAYS.filter((d) => form.trainingDays.includes(d.key)).map((d) => d.full);
    const schedule = recommendTrainingSplit(form.sessionsPerWeek, {
      goal: clientMeta?.goal ?? '',
      experience: form.workoutExperienceLevel,
      preferredDays,
    });
    const blueprint = buildRoutineBlueprint({
      goal: clientMeta?.goal ?? '',
      experience: form.workoutExperienceLevel,
      equipment: form.equipment,
      trainingDays: days,
      split: schedule.split,
    });
    return {
      days,
      schedule,
      blueprint,
      commitment: formatWeeklyCommitment(weeklyCommitmentMinutes(days, form.sessionMinutes)),
    };
  }, [
    form.sessionsPerWeek,
    form.trainingDays,
    form.workoutExperienceLevel,
    form.equipment,
    form.sessionMinutes,
    clientMeta?.goal,
  ]);

  const handleBack = () => {
    if (isDirty && !window.confirm('Discard unsaved changes?')) return;
    router.push(`/pt-os/clients/${clientId}`);
  };

  const handleSaveDraft = () => {
    const ok = saveNow();
    toast[ok ? 'success' : 'error'](ok ? 'Draft saved.' : 'Could not save draft — storage unavailable.');
  };

  // The backend (Render free tier) spins down after ~15 min idle and can take
  // 30-60s to wake on the next request; the production API path also goes
  // through Next.js's rewrite proxy (next.config.js), which has its own
  // timeout shorter than that cold-start window. A save attempt that lands
  // during a cold start fails with a 5xx/timeout or a raw network error —
  // easy to mistake for "nothing happening" since it's otherwise identical
  // to a fast failure. Retry once automatically with an explanatory message
  // before surfacing a real error, so the (very likely) second attempt —
  // which lands on an already-warm backend — just works.
  const savePayload = () => api.pt.updateClient(clientId, {
    // A client stays 'pending' ("Not Enrolled") from creation until something
    // actually enrolls them — this save IS that enrollment. The server keeps
    // them 'pending' when their screening is incomplete (provisional
    // enrolment) and promotes them once the consent and PAR-Q are done.
    //
    // On an edit the status travels back unchanged. Omitting it is not the
    // same thing: the server promotes to 'active' whenever a term is in the
    // body, so leaving it out would activate a provisional client as a side
    // effect of fixing a typo.
    status: editing ? clientStatus : 'active',
    pt_start_date: form.startDate,
    pt_end_date: endDate,
    duration_months: Number(form.duration),
    trainer_id: form.trainerId || undefined,
    trainer_name: form.trainerName || undefined,
    training_mode: form.trainingMode,
    workout_experience_level: form.workoutExperienceLevel || undefined,
    previous_trainer_experience: form.previousTrainerExperience,
    preferred_workout_time: form.workoutTime,
    preferred_training_days: form.trainingDays.join(', '),
    sessions_per_week: Number(form.sessionsPerWeek),
    session_minutes: form.sessionMinutes ? Number(form.sessionMinutes) : null,
    equipment: form.equipment || null,
    // Payment fields. They used to be admin/manager-only and were left off
    // for anyone else — which, once the trainer became the studio's owner,
    // meant the one person running the studio could not record what a client
    // paid at enrolment. The trainer owns the studio; the fields are theirs.
    ...{
      // The SAME reading the schema and the balance preview use. Two parsers
      // on one value would make the one that reaches the server the looser of
      // the two. `?? 0` is unreachable — the schema refuses a null before the
      // agreement opens — and is kept because "unreachable" and "cannot
      // happen" are different.
      final_amount: money(form.finalAmount) ?? 0,
      paid_amount: money(form.amountPaid) ?? 0,
      // Empty means "not recorded". Sending '' would fail the server's enum
      // check and take the whole enrolment down with it.
      ...(form.paymentMethod ? { payment_method: form.paymentMethod } : {}),
    },
    // First enrolment writes the purchased entitlement snapshot. Catalogue
    // packages send only the package id (the server owns sessions/days/price);
    // custom sends the explicit session entitlement. An edit never sends
    // either — a ledger client's term shape is immutable through PATCH.
    ...(!editing && isCatalogue && selectedPackage ? { pt_package_id: selectedPackage.id } : {}),
    ...(!editing && !isCatalogue && Number.isInteger(customSessionCount) && customSessionCount > 0
      ? { pt_session_count: customSessionCount } : {}),
    // The agreement travels with the enrolment rather than in a second
    // request: a signature saved separately can succeed while the enrolment
    // it belongs to fails, and then the client has agreed to nothing.
    ...(signature ? {
      agreement_accepted_at: new Date().toISOString(),
      agreement_signature: signature,
      agreement_text: AGREEMENT_TEXT,
    } : {}),
  });

  const attemptSave = async (isRetry: boolean) => {
    try {
      const res = await savePayload();
      setActivationPending(Boolean((res as { data?: { activation_pending?: boolean } })?.data?.activation_pending));
      clear();
      setSubmitError(null);
      setSaving(false);
      // Deliberately does NOT navigate. The form is downloadable only once it
      // has been saved, and pushing straight to the profile would take that
      // away half a second after earning it.
      setEnrolled(true);
      toast.success(editing ? 'Enrolment updated.' : 'Client enrolled in PT.');
    } catch (err: unknown) {
      // No HTTP response at all (err isn't an ApiError) or a 5xx — both are
      // consistent with a proxy timeout / backend cold start. A 4xx is a
      // real validation/logic error from the server — never retried.
      const isTransient = !(err instanceof ApiError) || err.isServer;
      console.error('[enroll] save failed', err);
      // errorMessage, not the server's own text.
      //
      // This used to render `HTTP 500 · undefined — <whatever the body said>`
      // straight onto the screen. Two things wrong with that, and the second
      // is the serious one: it is developer output in front of a studio owner,
      // and a 5xx body can carry a SQL error, a stack frame or an internal
      // path — so the screen that says the enrolment failed was also the
      // screen that said which table it failed on. The console.error above
      // keeps the full detail where it belongs, for whoever is debugging.
      const detail = errorMessage(err, 'Could not save the enrollment. Try again.');

      if (isTransient && !isRetry) {
        toast.info('Save failed — retrying once…', { duration: 6000 });
        setTimeout(() => { attemptSave(true); }, 3000);
        return; // keep the button in its saving state through the retry
      }
      setSubmitError(detail);
      setSaving(false);
    }
  };

  const handleSubmit = () => {
    // Canonical schema validation: one rule set governs the enrolment form,
    // including cross-field rules (amount paid cannot exceed final amount).
    const nextErrors = fieldErrors(form);
    if (!editing) {
      if (catalogueMode && !selectedPackage) {
        nextErrors.packageId = packages.length > 0
          ? 'Select a PT package.' : 'This studio has no active PT packages. Use a custom enrolment.';
      }
      if (!catalogueMode && form.sessionCount.trim() !== '') {
        if (!Number.isInteger(customSessionCount) || customSessionCount < 1 || customSessionCount > 1000) {
          nextErrors.sessionCount = 'Session entitlement must be a whole number between 1 and 1000.';
        }
      }
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      // Order matches on-screen top-to-bottom position so the first hit is
      // the first invalid field the user would actually see when scrolled up.
      const order: (keyof FormErrors)[] = [
        'packageId', 'startDate', 'duration', 'sessionCount', 'finalAmount', 'amountPaid',
        'trainingMode', 'workoutTime', 'trainingDays', 'sessionsPerWeek',
        'sessionMinutes', 'equipment',
      ];
      const firstKey = order.find((k) => nextErrors[k]);
      toast.error((firstKey && nextErrors[firstKey]) || 'Please fix the highlighted fields.');
      if (firstKey) fieldRefs.current[firstKey]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    // An edit is not a new agreement. Re-signing would overwrite the signature
    // and timestamp of the contract that was actually made, and there is no
    // honest way to get a fresh one for a corrected start date.
    if (editing) {
      setSubmitError(null);
      setSaving(true);
      attemptSave(false);
      return;
    }
    // Everything is valid — now the agreement. It opens here rather than
    // being a step earlier in the form because a client should sign the
    // finished terms, not a draft of them.
    setSubmitError(null);
    setAgreementOpen(true);
  };

  /** From the agreement sheet's Done button. The only path that saves. */
  const confirmAndSave = () => {
    setAgreementOpen(false);
    setSubmitError(null);
    setSaving(true);
    attemptSave(false);
  };

  /**
   * The enrolment form, as a file.
   *
   * Fetched rather than linked because the endpoint is cookie-authenticated
   * and needs credentials; an <a download> to a cross-origin API URL sends
   * none and downloads the login page instead.
   */
  const downloadPdf = async () => {
    setDownloading(true);
    try {
      // Raw fetch() because this needs the PDF as a Blob, which http() does
      // not return. The identity headers still have to travel — see
      // tenantAuthHeaders().
      const res = await fetch(`${apiBase()}/api/pt-os/clients/${clientId}/enrollment-pdf`, {
        credentials: 'include',
        headers: { ...tenantAuthHeaders() },
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pt-enrolment-${(clientName || 'client').replace(/[^a-z0-9]+/gi, '-')}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Revoked on the next tick, not immediately: Safari has not started
      // reading the blob when click() returns.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not download the form.'));
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 size={28} className="animate-spin" style={{ color: 'var(--brand)' }} />
      </div>
    );
  }

  if (hasRenewed) {
    return (
      <div className="mx-auto max-w-md py-24 text-center">
        <AlertCircle size={32} style={{ color: 'var(--warning-text)', margin: '0 auto 12px' }} />
        <p className="text-[15px] font-[700] text-slate-700">{clientName || 'This client'} has already renewed</p>
        <p className="mt-2 text-[13px] text-slate-500">
          Start their next term from Renew PT, and record any money on the Payments tab. Enrolling again would
          overwrite what they have already paid.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button variant="outline" onClick={() => router.push(`/pt-os/clients/${clientId}`)}>Back to profile</Button>
          <Button onClick={() => router.push(`/pt-os/clients/${clientId}/renew`)}>Renew PT</Button>
        </div>
      </div>
    );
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

  /* ── Done ──
     Replaces the old behaviour of pushing straight to the client profile.
     The form only becomes downloadable once it is saved, and navigating away
     half a second after that would take it away again. */
  if (enrolled) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <m.div
          initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 320, damping: 22 }}
          className="mx-auto flex h-16 w-16 items-center justify-center rounded-full"
          style={{ background: 'var(--success-bg)', border: '1px solid var(--success-border)' }}
        >
          <Check size={30} style={{ color: 'var(--success-text)' }} />
        </m.div>
        <h2 className="mt-4 text-[19px] font-[820] tracking-[-0.02em] text-slate-900">
          {editing ? 'Enrolment updated' : activationPending ? 'Enrolled — activation pending screening' : 'Enrolled'}
        </h2>
        <p className="mt-1 text-[13px] font-[560] text-slate-500">
          {clientName} is on a {form.duration}-month programme starting {fmtDateLong(form.startDate)}.
        </p>
        {activationPending && (
          <div role="status" className="mt-3 rounded-[12px] px-3 py-2.5 text-left"
            style={{ background: 'var(--warning-bg)', border: '1px solid var(--warning-border)' }}>
            <p className="text-[12.5px] font-[640]" style={{ color: 'var(--warning-text)' }}>
              The term is written, but the client stays pending until the Informed Consent is completed and the PAR-Q is fully answered.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => router.push(`/pt-os/informed-consent?client_id=${clientId}`)}>
                Complete Informed Consent
              </Button>
              <Button size="sm" variant="outline" onClick={() => router.push(`/pt-os/parq?client_id=${clientId}`)}>
                Complete PAR-Q
              </Button>
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={downloadPdf}
            disabled={downloading}
            className="inline-flex h-[46px] items-center justify-center gap-2 rounded-[14px] text-[13.5px] font-[720] text-white transition-opacity disabled:opacity-60"
            style={{ background: 'var(--gradient-brand)' }}
          >
            {downloading ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            {downloading ? 'Preparing…' : 'Download enrolment form (PDF)'}
          </button>
          {/* The next journey step — Informed Consent, after a provisional enrolment. */}
          <JourneyNextButton clientId={clientId} current="enrolment" />
          <button
            type="button"
            onClick={() => router.push(`/pt-os/clients/${clientId}`)}
            className="inline-flex h-[46px] items-center justify-center rounded-[14px] text-[13px] font-[700] text-slate-600"
            style={{ background: 'var(--bg-subtle)' }}
          >
            Go to client profile
          </button>
        </div>
      </div>
    );
  }

  return (
    <PageContainer>

      {/* ── Hero ──
          Was an award icon and "Hari Narayan Singh · Program Setup", which is
          the form describing itself. This page is about a person, and the
          facts that make it feel that way — how long they have been a
          member, their age and weight, what they are training for — are the
          hero's children, conditionally: a client missing a date of birth or
          a goal gets a shorter row rather than a row of "—". */}
      <PageHero
        icon={<Award size={20} />}
        title={clientName || 'Client'}

      >
        {heroFacts.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {heroFacts.map((f) => (
              <span key={f.label}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-[650] text-white"
                style={{ background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.2)' }}>
                <span className="text-[10px] font-[750] uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.66)' }}>
                  {f.label}
                </span>
                {f.value}
              </span>
            ))}
          </div>
        )}
      </PageHero>

      <div className="mx-auto max-w-3xl space-y-5">

        {/* An existing term is edited below, but the page still has to say
            what is on file and let the trainer retrieve the signed form. */}
        {editing && (
          <section
            aria-labelledby="existing-enrolment-title"
            className="rounded-[16px] px-4 py-3.5"
            style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-2)' }}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p id="existing-enrolment-title" className="text-[10.5px] font-[750] uppercase tracking-[0.12em]"
                  style={{ color: 'var(--text-muted)' }}>
                  Existing enrolment
                </p>
                <p className="mt-1 text-[13.5px] font-[720]" style={{ color: 'var(--text-primary)' }}>
                  {fmtDateLong(termStart)} → {fmtDateLong(termEnd)}
                  {termDuration ? ` · ${termDuration} month${termDuration === '1' ? '' : 's'}` : ''}
                </p>
                <p className="mt-0.5 text-[12px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  Fee {fmtINR(termMoney.fee)} · Paid {fmtINR(termMoney.paid)} · Balance {fmtINR(renewalBalance(termMoney.fee, termMoney.paid))}
                </p>
                <p className="mt-1.5 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  Dates and session count for a ledger-tracked client are corrected from the{' '}
                  <a href={`/pt-os/session-balance?client_id=${encodeURIComponent(clientId)}`}
                    className="font-[700] underline" style={{ color: 'var(--text-brand)' }}>
                    Session ledger
                  </a>
                  ; saving a changed term here is refused.
                </p>
              </div>
              <button
                type="button"
                onClick={downloadPdf}
                disabled={downloading}
                className="inline-flex h-[40px] w-full shrink-0 items-center justify-center gap-1.5 rounded-[12px] px-3.5 text-[12px] font-[700] transition-opacity disabled:opacity-60 sm:w-auto"
                style={{ background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-2)' }}
              >
                {downloading ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                {downloading ? 'Preparing…' : 'Download enrolment form (PDF)'}
              </button>
            </div>
          </section>
        )}

        {/* ── SMART ALERTS ── */}
        <AnimatePresence>
          {startsToday && (
            <m.div
              key="today" initial={{ opacity: 0, y: -8, height: 0 }} animate={{ opacity: 1, y: 0, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
              className="flex items-center gap-2 rounded-[14px] px-4 py-3"
              style={{ background: 'var(--brand-soft)', border: '1px solid var(--border-2)' }}
            >
              <Sparkles size={14} style={{ color: 'var(--text-brand)', flexShrink: 0 }} />
              <span className="text-[12.5px] font-[640]" style={{ color: 'var(--success-text)' }}>Client starts today.</span>
            </m.div>
          )}
          {endingSoon && (
            <m.div
              key="ending" initial={{ opacity: 0, y: -8, height: 0 }} animate={{ opacity: 1, y: 0, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
              className="flex items-center gap-2 rounded-[14px] px-4 py-3"
              style={{ background: 'var(--warning-bg)', border: '1px solid var(--warning-border)' }}
            >
              <AlertCircle size={14} style={{ color: 'var(--warning-text)', flexShrink: 0 }} />
              <span className="text-[12.5px] font-[640]" style={{ color: 'var(--warning-text)' }}>
                Program ends in {daysRemaining} day{daysRemaining !== 1 ? 's' : ''}.
              </span>
            </m.div>
          )}
        </AnimatePresence>

        {screeningMissing && (
          <div role="alert" className="rounded-[14px] px-4 py-3"
            style={{ background: 'var(--warning-bg)', border: '1px solid var(--warning-border)' }}>
            <div className="flex items-start gap-2">
              <ShieldAlert size={15} style={{ color: 'var(--warning-text)', flexShrink: 0, marginTop: 1 }} />
              <div className="min-w-0">
                <p className="text-[12.5px] font-[700]" style={{ color: 'var(--warning-text)' }}>
                  Screening is incomplete. The client will be enrolled but activated only after Informed Consent and PAR-Q.
                </p>
                {screeningMissing.block && (
                  <p className="mt-1 text-[12px]" style={{ color: 'var(--warning-text)' }}>{screeningMissing.block}</p>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  {screeningMissing.consent && (
                    <Button size="sm" variant="outline" onClick={() => router.push(`/pt-os/informed-consent?client_id=${clientId}`)}>
                      Complete Informed Consent
                    </Button>
                  )}
                  {screeningMissing.parq && (
                    <Button size="sm" variant="outline" onClick={() => router.push(`/pt-os/parq?client_id=${clientId}`)}>
                      Complete PAR-Q
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* The enrolment form, in section cards. */}
        <m.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }}>
          <div>
            <div className="space-y-5">

              <FormSection icon={<Calendar size={14} />} title="Plan"
                description="How long the term runs, and where it is trained" tone="rose">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div ref={bindFieldRef('startDate')}>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11.5px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      PT Start Date <span style={{ color: 'var(--brand)' }}>*</span>
                    </span>
                    <button type="button" onClick={() => set('startDate', todayISO())} className="text-[11px] font-[700]" style={{ color: 'var(--brand)' }}>
                      Today
                    </button>
                  </div>
                  <FloatInput
                    label="" ariaLabel="PT Start Date" type="date" value={form.startDate}
                    onChange={(v) => set('startDate', v)}
                    onBlur={() => validateOnBlur('startDate')}
                    error={errors.startDate}
                  />
                </div>

                <div ref={bindFieldRef('duration')}>
                  <SearchableSelect
                    label="PT Duration" required allowCustom={false}
                    value={form.duration}
                    onChange={(v) => { set('duration', v); setErrors((e) => ({ ...e, duration: undefined })); }}
                    options={DURATIONS}
                    error={errors.duration}
                  />
                </div>
              </div>

              <div>
                <FloatInput label="PT End Date" upperLifted value={fmtDateLong(endDate)} onChange={() => {}} disabled />
              </div>

              {!editing && (
                <div ref={bindFieldRef('packageId')}>
                  <p className="mb-2 text-[11.5px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Enrolment Type
                  </p>
                  <div role="group" aria-label="Enrolment type" className="flex flex-wrap gap-2">
                    {([
                      { value: 'catalogue' as const, label: 'Catalogue package', hint: 'Exact sessions, days and price' },
                      { value: 'custom' as const, label: 'Custom enrolment', hint: 'Choose sessions and amount' },
                    ]).map((opt) => {
                      const active = form.enrolmentMode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => { set('enrolmentMode', opt.value); setErrors((e) => ({ ...e, packageId: undefined, sessionCount: undefined })); }}
                          className="min-h-[44px] flex-1 rounded-[12px] px-3.5 py-2 text-left transition-all"
                          style={active
                            ? { background: 'var(--brand-soft)', border: '1.5px solid var(--brand)', color: 'var(--text-brand)' }
                            : { background: 'var(--bg-card)', border: '1.5px solid var(--border)', color: 'var(--text-secondary)' }}
                        >
                          <span className="block text-[12.5px] font-[720]">{opt.label}</span>
                          <span className="mt-0.5 block text-[10.5px] font-[560]" style={{ color: 'var(--text-muted)' }}>{opt.hint}</span>
                        </button>
                      );
                    })}
                  </div>

                  {catalogueMode ? (
                    packages.length === 0 ? (
                      <p className="mt-3 rounded-[12px] px-3 py-2.5 text-[12px]"
                        style={{ background: 'var(--warning-bg)', color: 'var(--warning-text)', border: '1px solid var(--warning-border)' }}>
                        No active PT packages in this studio. Create one under Packages, or switch to Custom enrolment.
                      </p>
                    ) : (
                      <>
                        <div className="mt-3">
                          <SearchableSelect
                            label="PT Package"
                            required
                            allowCustom={false}
                            value={form.packageId}
                            onChange={(v) => choosePackage(v)}
                            options={packages.map((p) => ({
                              value: p.id,
                              label: `${p.name} · ${p.session_count} sessions · ${p.duration_days} days · ${fmtINR(Number(p.price))}`,
                            }))}
                            error={errors.packageId}
                          />
                        </div>
                        {selectedPackage && (
                          <div className="mt-3 rounded-[14px] p-3.5" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                            <p className="text-[11px] font-[700] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Package snapshot</p>
                            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                              {[
                                { label: 'Sessions', val: String(selectedPackage.session_count) },
                                { label: 'Duration', val: `${selectedPackage.duration_days} days` },
                                { label: 'Price', val: fmtINR(Number(selectedPackage.price)) },
                                { label: 'Valid until', val: endDate ? fmtDateLong(endDate) : '—' },
                              ].map((r) => (
                                <div key={r.label}>
                                  <p className="text-[10px] font-[650]" style={{ color: 'var(--text-muted)' }}>{r.label}</p>
                                  <p className="text-[12.5px] font-[760]" style={{ color: 'var(--text-primary)' }}>{r.val}</p>
                                </div>
                              ))}
                            </div>
                            <p className="mt-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              Sessions, validity and price are snapshotted at enrolment. Later package changes do not alter this client&apos;s term.
                            </p>
                          </div>
                        )}
                      </>
                    )
                  ) : (
                    <div className="mt-3">
                      <p className="mb-2 text-[11.5px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                        Session Entitlement
                      </p>
                      <FloatInput
                        label="" ariaLabel="Session Entitlement"
                        numeric="integer"
                        value={form.sessionCount}
                        onChange={(v) => { set('sessionCount', v); setErrors((e) => ({ ...e, sessionCount: undefined })); }}
                        onBlur={() => validateOnBlur('sessionCount')}
                        error={errors.sessionCount}
                      />
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                        <span>
                          {customSessionSuggestion > 0
                            ? `Suggested: ${customSessionSuggestion} sessions (${form.duration} × 4 × ${form.sessionsPerWeek}/week). Edit to override; blank uses the suggestion.`
                            : 'Enter months and sessions/week to see a suggested count (months × 4 × sessions/week).'}
                        </span>
                        {customSessionSuggestion > 0 && form.sessionCount.trim() !== '' && (
                          <button type="button" onClick={() => { set('sessionCount', ''); setErrors((e) => ({ ...e, sessionCount: undefined })); }}
                            className="font-[700]" style={{ color: 'var(--text-brand)' }}>
                            Use suggested
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Training Mode */}
              <div ref={bindFieldRef('trainingMode')}>
                <SearchableSelect
                  label="Training Mode" required allowCustom={false}
                  value={form.trainingMode}
                  onChange={(v) => { set('trainingMode', v as EnrollFormData['trainingMode']); setErrors((e) => ({ ...e, trainingMode: undefined })); }}
                  options={TRAINING_MODES}
                  error={errors.trainingMode}
                />
              </div>
              </FormSection>

              <FormSection icon={<IndianRupee size={14} />} title="Payment"
                description="Leave it part-paid and the balance stays on the client" tone="amber">
              <div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div ref={bindFieldRef('finalAmount')}>
                    <p className="mb-2 text-[11.5px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Final / Selling Price <span style={{ color: 'var(--brand)' }}>*</span>
                    </p>
                    <FloatInput
                      label="" ariaLabel="Final / Selling Price"
                      numeric="decimal"
                      prefix={<span className="text-[13px] font-[700]">₹</span>}
                      value={form.finalAmount}
                      onChange={(v) => set('finalAmount', v)}
                      onBlur={() => validateOnBlur('finalAmount')}
                      error={errors.finalAmount}
                    />
                  </div>
                  <div ref={bindFieldRef('amountPaid')}>
                    <p className="mb-2 text-[11.5px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Amount Paid <span style={{ color: 'var(--brand)' }}>*</span>
                    </p>
                    <FloatInput
                      label="" ariaLabel="Amount Paid"
                      numeric="decimal"
                      prefix={<span className="text-[13px] font-[700]">₹</span>}
                      value={form.amountPaid}
                      onChange={(v) => set('amountPaid', v)}
                      onBlur={() => validateOnBlur('amountPaid')}
                      error={errors.amountPaid}
                    />
                  </div>
                </div>
                <div className="mt-4">
                  <p className="mb-2 text-[11.5px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Balance / Due
                  </p>
                  <FloatInput
                    label="" ariaLabel="Balance / Due"
                    value={fmtINR(balanceDue)}
                    onChange={() => {}}
                    disabled
                  />
                  <AnimatePresence>
                    {isPaidInFull && (
                      <m.div
                        initial={{ opacity: 0, y: -6, height: 0 }} animate={{ opacity: 1, y: 0, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                        className="mt-2 flex items-center gap-1.5 rounded-[10px] px-3 py-2"
                        style={{ background: 'var(--success-bg)', border: '1px solid var(--success-border)' }}
                      >
                        <Check size={13} style={{ color: 'var(--success-text)', flexShrink: 0 }} />
                        <span className="text-[12px] font-[700]" style={{ color: 'var(--success-text)' }}>Paid in Full</span>
                      </m.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* ── Payment method ──
                    After the balance, because the amount is the question and
                    the method is the follow-up. Chips rather than a dropdown:
                    five options, all short, and this is the one field on the
                    page somebody fills in while a client is standing in front
                    of them.

                    The values are the server's enum, not labels — a 400 comes
                    back for anything else, which is the right place for that
                    rule to live. */}
                <div className="mt-4">
                  <p className="mb-2 text-[11.5px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Payment Method
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {PAYMENT_METHODS.map((pm) => {
                      const active = form.paymentMethod === pm.value;
                      return (
                        <button
                          key={pm.value}
                          type="button"
                          // Tapping the active one clears it: nothing forces a
                          // method, and a chip you cannot un-pick is a trap.
                          onClick={() => set('paymentMethod', active ? '' : pm.value)}
                          className="inline-flex h-[38px] items-center gap-1.5 rounded-[12px] px-3.5 text-[12.5px] font-[680] transition-all disabled:opacity-50"
                          style={active
                            ? { background: 'var(--brand-soft)', border: '1.5px solid var(--brand)', color: 'var(--text-brand)' }
                            : { background: 'var(--bg-card)', border: '1.5px solid var(--border)', color: 'var(--text-secondary)' }}
                        >
                          <span aria-hidden>{pm.icon}</span>{pm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              </FormSection>

              {/* Training Availability — the same section the Goal Setting
                  wizard asks for, consolidated here because this is the screen
                  that owns the client's enrolled schedule. The old form asked
                  for experience, time, days and sessions as four unrelated
                  fields; this card asks them together and shows the schedule
                  they produce. */}
              <div
                className="rounded-[20px] border p-5 sm:p-6"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border)' }}
              >
                <div className="mb-4 flex items-center gap-2">
                  <Calendar size={15} style={{ color: 'var(--brand)' }} />
                  <h3 className="text-[13px] font-[800] uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                    Training Availability
                  </h3>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div ref={bindFieldRef('sessionsPerWeek')}>
                    <SearchableSelect
                      label="Training Days / Week" required allowCustom={false}
                      value={form.sessionsPerWeek}
                      onChange={(v) => { set('sessionsPerWeek', v); setErrors((e) => ({ ...e, sessionsPerWeek: undefined })); }}
                      options={TRAINING_DAYS_OPTIONS}
                      error={errors.sessionsPerWeek}
                    />
                  </div>
                  <div ref={bindFieldRef('sessionMinutes')}>
                    <SearchableSelect
                      label="Session Length" allowCustom={false}
                      value={form.sessionMinutes}
                      onChange={(v) => { set('sessionMinutes', v); setErrors((e) => ({ ...e, sessionMinutes: undefined })); }}
                      options={SESSION_MINUTES_OPTIONS}
                      error={errors.sessionMinutes}
                    />
                  </div>
                </div>

                {/* Preferred Training Days */}
                <div ref={bindFieldRef('trainingDays')} className="mt-5">
                  <p className="mb-3 text-[11.5px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Preferred Training Days <span style={{ color: 'var(--brand)' }}>*</span>
                  </p>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {DAYS.map(({ key, letter, full }) => {
                      const selected = form.trainingDays.includes(key);
                      return (
                        <button
                          key={key} type="button" title={full} aria-label={full} aria-pressed={selected}
                          onClick={() => toggleDay(key)}
                          className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-[14px] font-[800] transition-all duration-200"
                          style={{
                            background: selected ? 'var(--gradient-brand)' : 'var(--bg-subtle)',
                            color: selected ? '#fff' : 'var(--text-muted)',
                            border: selected ? 'none' : '1.5px solid var(--border)',
                            boxShadow: selected ? 'var(--shadow-brand)' : 'none',
                            transform: selected ? 'scale(1.05)' : 'scale(1)',
                          }}
                        >
                          {letter}
                        </button>
                      );
                    })}
                  </div>
                  {form.trainingDays.length > 0 && (
                    <p className="mt-2.5 text-[11.5px] font-[600] text-slate-500">
                      {DAYS.filter((d) => form.trainingDays.includes(d.key)).map((d) => `✓ ${d.full}`).join('   ')}
                    </p>
                  )}
                  {errors.trainingDays && <p className="mt-1.5 text-[11px] font-medium" style={{ color: 'var(--danger-text)' }}>{errors.trainingDays}</p>}
                </div>

                {/* Preferred Workout Time — a native time field: tap it and the
                    device's own time picker opens, rather than choosing from a
                    fixed list of slots. */}
                <div ref={bindFieldRef('workoutTime')} className="mt-5">
                  <FloatInput
                    label="Preferred Workout Time" upperLifted required
                    type="time" value={form.workoutTime}
                    onChange={(v) => { set('workoutTime', v); setErrors((e) => ({ ...e, workoutTime: undefined })); }}
                    onBlur={() => validateOnBlur('workoutTime')}
                    error={errors.workoutTime}
                  />
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <SearchableSelect
                      label="Workout Experience" allowCustom={false}
                      value={form.workoutExperienceLevel}
                      onChange={(v) => set('workoutExperienceLevel', v)}
                      options={WORKOUT_EXPERIENCE_OPTIONS}
                    />
                  </div>
                  <div ref={bindFieldRef('equipment')}>
                    <SearchableSelect
                      label="Equipment" allowCustom={false}
                      value={form.equipment}
                      onChange={(v) => { set('equipment', v); setErrors((e) => ({ ...e, equipment: undefined })); }}
                      options={EQUIPMENT_OPTIONS}
                      error={errors.equipment}
                    />
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-3 rounded-[14px] px-4 py-3" style={{ background: 'var(--bg-subtle)' }}>
                  <Clock size={17} style={{ color: 'var(--text-brand)', flexShrink: 0 }} />
                  <div>
                    <p className="text-[10.5px] font-[700] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Weekly Time Commitment</p>
                    <p className="text-[15px] font-[800]" style={{ color: 'var(--text-primary)' }}>{availability.commitment}</p>
                  </div>
                  <p className="ml-auto text-[11.5px] font-[600]" style={{ color: 'var(--text-muted)' }}>
                    {availability.days} × {form.sessionMinutes || '—'} min
                  </p>
                </div>

                <div className="mt-3 rounded-[14px] p-4" style={{ background: 'var(--bg-subtle)' }}>
                  <p className="text-[13px] font-[760]" style={{ color: 'var(--text-primary)' }}>{availability.schedule.label}</p>
                  <p className="mt-1 text-[12px]" style={{ color: 'var(--text-muted)' }}>{availability.schedule.notes}</p>
                </div>

                <div className="mt-3 grid grid-cols-7 gap-1.5">
                  {availability.schedule.calendar.map((d) => (
                    <div
                      key={d.dayIndex}
                      className="rounded-[10px] p-1.5 text-center"
                      style={{
                        background: d.type === 'training' ? 'var(--brand-soft)' : 'var(--bg-subtle)',
                        border: d.type === 'training' ? '1px solid var(--border-2)' : '1px solid var(--border)',
                      }}
                    >
                      <p className="text-[9.5px] font-[700] uppercase" style={{ color: 'var(--text-muted)' }}>{d.dayName.slice(0, 3)}</p>
                      <p className="mt-0.5 text-[9.5px] font-[600] leading-tight" style={{ color: d.type === 'training' ? 'var(--text-brand)' : 'var(--text-muted)' }}>
                        {d.type === 'training' ? (d.session || 'Train') : 'Rest'}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-3 rounded-[14px] p-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                  <div className="mb-2 flex items-center gap-2">
                    <Dumbbell size={15} style={{ color: 'var(--text-brand)' }} />
                    <p className="text-[12.5px] font-[760]" style={{ color: 'var(--text-primary)' }}>Routine Blueprint Preview</p>
                  </div>
                  <ul className="space-y-1 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                    <li>Warm-up: {availability.blueprint.sessionTemplate.warmup}</li>
                    <li>Main lifts: {availability.blueprint.sessionTemplate.mainLifts.sets} sets × {availability.blueprint.sessionTemplate.mainLifts.reps} reps @ {availability.blueprint.sessionTemplate.mainLifts.rpeOrRir}, rest {availability.blueprint.sessionTemplate.mainLifts.rest}</li>
                    <li>Accessories: {availability.blueprint.sessionTemplate.accessories.sets} sets × {availability.blueprint.sessionTemplate.accessories.reps}</li>
                    <li>Core: {availability.blueprint.sessionTemplate.core.sets} sets × {availability.blueprint.sessionTemplate.core.reps}</li>
                    <li>Deload every 4-6 weeks; reassess every {availability.blueprint.reassessmentWeeks} weeks.</li>
                  </ul>
                </div>
              </div>

              {/* Previously worked with a trainer — moved here from the PAR-Q
                  health screening. It's a training-history question that
                  belongs with the rest of this client's fitness background,
                  not in a medical screening. */}
              <div>
                <p className="mb-3 text-[11.5px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Previously Worked With a Trainer?
                </p>
                <div className="flex gap-2.5">
                  {([true, false] as const).map((val) => {
                    const selected = form.previousTrainerExperience === val;
                    return (
                      <button
                        key={String(val)} type="button" aria-pressed={selected}
                        onClick={() => set('previousTrainerExperience', val)}
                        className="flex-1 rounded-[12px] py-3 text-[13px] font-[700] transition-all duration-200"
                        style={{
                          background: selected ? 'var(--gradient-brand)' : 'var(--bg-subtle)',
                          color: selected ? '#fff' : 'var(--text-muted)',
                          border: selected ? 'none' : '1.5px solid var(--border)',
                          boxShadow: selected ? 'var(--shadow-brand)' : 'none',
                        }}
                      >
                        {val ? 'Yes' : 'No'}
                      </button>
                    );
                  })}
                </div>
              </div>

            </div>
          </div>
        </m.div>

        {/* ── PROGRAM SUMMARY ── */}
        <AnimatePresence>
          {(form.startDate || form.duration) && (
            <m.div
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
              className="rounded-[20px] p-6"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex items-center gap-2 mb-4">
                <Calendar size={15} style={{ color: 'var(--brand)' }} />
                <h3 className="text-[13px] font-[800] uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>Program Summary</h3>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: 'Start Date', val: fmtDateLong(form.startDate) },
                  { label: 'End Date', val: fmtDateLong(endDate) },
                  { label: 'Duration', val: form.duration ? `${form.duration} mo` : '—' },
                  { label: 'Total Weeks', val: totalWeeks || '—' },
                  { label: 'Selling Price', val: form.finalAmount ? fmtINR(money(form.finalAmount) ?? 0) : '—' },
                  { label: 'Amount Paid', val: form.finalAmount ? fmtINR(money(form.amountPaid) ?? 0) : '—' },
                  { label: 'Balance Due', val: form.finalAmount ? fmtINR(balanceDue) : '—', success: Boolean(form.finalAmount) && isPaidInFull },
                  { label: 'Sessions / Week', val: form.sessionsPerWeek || '—' },
                  { label: 'Session Length', val: form.sessionMinutes ? `${form.sessionMinutes} min` : '—' },
                  { label: 'Weekly Commitment', val: availability.commitment },
                  { label: 'Estimated Sessions', val: estimatedSessions || '—' },
                  ...(!editing ? [{
                    label: 'Session Entitlement',
                    val: isCatalogue
                      ? `${entitlementCount} (package)`
                      : entitlementCount > 0 ? String(entitlementCount) : '—',
                  }] : []),
                  { label: 'Training Mode', val: form.trainingMode || '—' },
                  { label: 'Workout Experience', val: WORKOUT_EXPERIENCE_OPTIONS.find((o) => o.value === form.workoutExperienceLevel)?.label || '—' },
                  { label: 'Equipment', val: EQUIPMENT_OPTIONS.find((o) => o.value === form.equipment)?.label || '—' },
                ].map((r) => (
                  <div key={r.label}>
                    <p className="text-[10.5px] font-[600]" style={{ color: 'var(--text-muted)' }}>{r.label}</p>
                    <AnimatePresence mode="wait">
                      <m.p
                        key={String(r.val)}
                        initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} transition={{ duration: 0.15 }}
                        className="text-[13px] font-[720]"
                        style={{ color: r.success ? 'var(--success-text)' : 'var(--text-primary)' }}
                      >
                        {r.val}
                      </m.p>
                    </AnimatePresence>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Estimated Sessions uses a 4-week month (months × 4 × sessions/week), matching the session ledger; Total Weeks is the calendar span to the end date.
              </p>
            </m.div>
          )}
        </AnimatePresence>

        {/* ── SAVE FAILURE (persistent — a toast alone was reported as
             invisible; this stays put right above Finish, where the user's
             attention already is, until dismissed or a save succeeds) ── */}
        <AnimatePresence>
          {submitError && (
            <m.div
              initial={{ opacity: 0, y: 8, height: 0 }} animate={{ opacity: 1, y: 0, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
              className="flex items-start gap-3 rounded-[14px] px-4 py-3"
              style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)' }}
            >
              <AlertCircle size={15} style={{ color: 'var(--danger-text)', flexShrink: 0, marginTop: 1 }} />
              <div className="flex-1 min-w-0">
                <p className="text-[12.5px] font-[700]" style={{ color: 'var(--danger-text)' }}>Could not save enrollment</p>
                <p className="mt-0.5 text-[11.5px] font-[560] break-words" style={{ color: 'var(--danger-text)' }}>{submitError}</p>
                <button type="button" onClick={handleSubmit} className="mt-2 text-[11.5px] font-[700]" style={{ color: 'var(--danger-text)' }}>
                  Try Again
                </button>
              </div>
              <button type="button" onClick={() => setSubmitError(null)} className="opacity-60 hover:opacity-100 transition-opacity">
                <X size={13} style={{ color: 'var(--danger-text)' }} />
              </button>
            </m.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── STICKY FOOTER ── */}
      <div className="page-action-bar" style={{ background: 'var(--bg-card)', borderTop: '1px solid var(--border)' }}>
        <div className="mx-auto max-w-3xl px-5 sm:px-8 py-3.5 flex items-center justify-between gap-3">
          <Button variant="outline" iconLeft={<ArrowLeft size={14} />} onClick={handleBack}>Back</Button>
          <div className="flex items-center gap-3">
            <Button variant="ghost" onClick={handleSaveDraft}>Save Draft</Button>
            <Button
              iconLeft={!saving ? <Check size={14} /> : undefined}
              loading={saving} disabled={saving}
              onClick={handleSubmit}
              style={{ background: 'var(--gradient-brand)', color: '#fff' }}
            >
              {saving ? 'Saving...' : editing ? 'Save changes' : 'Finish'}
            </Button>
          </div>
        </div>
      </div>

      {/* ── Digital agreement ──
          The last thing before the enrolment is written. It opens from Finish
          rather than sitting as a step in the form, because a client should
          sign the finished terms and not a draft of them — and because a
          signature captured half way through a form is a signature on
          whatever the form said at the time.

          Both gates are real: the box must be ticked AND the pad must have
          something on it. Either alone is an agreement nobody made. */}
      <AnimatePresence>
        {agreementOpen && (
          <>
            <m.div
              key="agree-scrim"
              data-no-pull-refresh
              className="fixed inset-0 z-[130]"
              style={{ background: 'var(--bg-overlay)' }}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setAgreementOpen(false)}
            />
            <m.div
              key="agree-sheet"
              ref={agreementRef}
              data-no-pull-refresh
              role="dialog" aria-modal="true" aria-label="Digital agreement"
              className="fixed inset-x-0 bottom-0 z-[140] flex max-h-[88dvh] flex-col overflow-hidden rounded-t-[24px] bg-white sm:inset-x-auto sm:bottom-8 sm:left-1/2 sm:w-[520px] sm:-translate-x-1/2 sm:rounded-[24px]"
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ duration: 0.3, ease: EASE }}
              style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
            >
              <div className="flex shrink-0 items-center gap-2.5 border-b px-5 py-3.5" style={{ borderColor: 'var(--border)' }}>
                <span className="flex h-8 w-8 items-center justify-center rounded-[10px]"
                  style={{ background: 'var(--brand-soft)', color: 'var(--text-brand)' }}>
                  <FileSignature size={15} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-[800] text-slate-900">Digital Agreement</p>
                  <p className="text-[11px] font-[560] text-slate-400">{clientName}</p>
                </div>
                <button type="button" onClick={() => setAgreementOpen(false)} aria-label="Close agreement"
                  className="flex h-8 w-8 items-center justify-center rounded-full" style={{ background: 'var(--bg-subtle)' }}>
                  <X size={15} className="text-slate-700" />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
                <p className="rounded-[14px] px-3.5 py-3 text-[12px] font-[540] leading-[1.6] text-slate-700"
                  style={{ background: 'var(--bg-subtle)' }}>
                  {AGREEMENT_TEXT}
                </p>

                <label className="mt-3.5 flex cursor-pointer items-start gap-2.5 rounded-[14px] px-3.5 py-3"
                  style={{ background: agreementChecked ? 'var(--brand-soft)' : 'var(--bg-subtle)',
                           border: `1.5px solid ${agreementChecked ? 'var(--brand)' : 'transparent'}` }}>
                  <input
                    type="checkbox"
                    checked={agreementChecked}
                    onChange={(e) => setAgreementChecked(e.target.checked)}
                    className="mt-[2px] h-[18px] w-[18px] shrink-0 accent-[var(--brand)]"
                  />
                  <span className="text-[12.5px] font-[680] leading-[1.45] text-slate-800">
                    I agree to the terms above on behalf of, and with the consent of, {clientName || 'the client'}.
                  </span>
                </label>

                <div className="mt-3.5">
                  <SignaturePad
                    label="Client signature"
                    required
                    onChange={setSignature}
                    onClear={() => setSignature('')}
                  />
                </div>
              </div>

              <div className="shrink-0 border-t px-5 py-3.5" style={{ borderColor: 'var(--border)' }}>
                <button
                  type="button"
                  onClick={confirmAndSave}
                  disabled={!agreementChecked || !signature}
                  className="flex h-[46px] w-full items-center justify-center gap-2 rounded-[14px] text-[13.5px] font-[750] text-white transition-opacity disabled:opacity-40"
                  style={{ background: 'var(--gradient-brand)' }}
                >
                  <Check size={15} />
                  {!agreementChecked ? 'Tick the box to continue'
                    : !signature ? 'Sign to continue'
                    : 'Done'}
                </button>
              </div>
            </m.div>
          </>
        )}
      </AnimatePresence>
    </PageContainer>
  );
}
