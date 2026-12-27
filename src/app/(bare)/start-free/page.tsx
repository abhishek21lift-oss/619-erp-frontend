'use client';

// The way in for someone who does not have an account yet.
//
// "Start free" used to go to /login, which is a dead end for exactly the person
// that button is aimed at. This is a public page — no Guard, no AppShell —
// because the applicant has nothing to authenticate with.
//
// The application usually goes into a queue and a human at the Command Centre
// approves it, so the honest end state is "pending" — not a welcome screen with
// a login button that refuses them. If the Command Centre has switched on
// registration auto-approval, the API provisions the studio in the same
// request and the response says so.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PublicNav, { PUBLIC_NAV_CLEARANCE } from '@/components/PublicNav';
import AuthShell, { AuthCard, type AuthAside } from '@/components/landing/AuthShell';
import AuthInput, { RevealButton } from '@/components/landing/AuthField';
import { C, PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/components/landing/tokens';
import {
  AlertTriangle, ArrowRight, Building2, CheckCircle2, Clock, Loader2, Lock, Mail, Phone, User,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { startFreeRedirect } from '@/lib/portals';
import PublicPullToRefresh from '@/components/PublicPullToRefresh';
import { errorMessage } from '@/lib/forms/errors';

type Field = 'full_name' | 'business_name' | 'mobile' | 'email' | 'password';

const BLANK: Record<Field, string> = {
  full_name: '', business_name: '', mobile: '', email: '', password: '',
};

/** Mirrors the server's rules so the applicant hears about a problem before submitting. */
function validate(form: Record<Field, string>): Partial<Record<Field, string>> {
  const e: Partial<Record<Field, string>> = {};
  const digits = form.mobile.replace(/\D/g, '');

  if (form.full_name.trim().length < 2) e.full_name = 'Please enter your full name.';
  if (form.business_name.trim().length < 2) e.business_name = 'Please enter your business name.';
  if (!(digits.length === 10 || (digits.length === 12 && digits.startsWith('91')) || (digits.length === 11 && digits.startsWith('0'))))
    e.mobile = 'Enter a 10-digit mobile number.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = 'Enter a valid email address.';
  if (form.password.length < 8) e.password = 'Use at least 8 characters.';
  return e;
}


export default function StartFreePage() {
  const [form, setForm] = useState<Record<Field, string>>(BLANK);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [done, setDone] = useState(false);
  const [approved, setApproved] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Live trial length from the same public endpoint the landing page uses.
  // Null until it loads: the page says "free trial" rather than guess a number.
  const [trialDays, setTrialDays] = useState<number | null>(null);

  const router = useRouter();
  const { user, loading } = useAuth();

  // Start Free is trainer onboarding. A member or platform session is sent to
  // its own home; a trainer stays on the form.
  useEffect(() => {
    if (loading || !user) return;
    const target = startFreeRedirect(user.role);
    if (target) router.replace(target);
  }, [user, loading, router]);

  useEffect(() => {
    const base = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
    const url = (p: string) =>
      (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1')
        ? p
        : `${base}${p}`;
    fetch(url('/api/public/plans'))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.data?.trial_days) setTrialDays(j.data.trial_days);
      })
      .catch(() => {});
  }, []);

  const errors = useMemo(() => validate(form), [form]);
  const valid = Object.keys(errors).length === 0;

  const set = useCallback((k: Field, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setServerError('');
  }, []);

  const submit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    // Reveal every problem at once rather than one per attempt.
    setTouched({ full_name: true, business_name: true, mobile: true, email: true, password: true });
    if (!valid || submitting) return;

    setSubmitting(true);
    setServerError('');
    try {
      const res = await api.auth.registerStudio({
        full_name: form.full_name.trim(),
        business_name: form.business_name.trim(),
        mobile: form.mobile.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      setApproved(res.data?.status === 'approved');
      setDone(true);
    } catch (err) {
      setServerError(errorMessage(err, 'Something went wrong. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }, [form, valid, submitting]);

  if (done) return (
    <>
      <PublicPullToRefresh />
      {approved
        ? <StudioLive email={form.email.trim()} trialDays={trialDays} />
        : <PendingApproval email={form.email.trim()} trialDays={trialDays} />}
    </>
  );

  const aside: AuthAside = {
    eyebrow: trialDays ? `Start free · ${trialDays}-day trial` : 'Start free',
    headline: 'Open your studio. Run it from one place.',
    sub: 'Create the account your clients, programmes, sessions and payments will live in. Every new studio is reviewed by our team, and your trial starts on the day it is approved — not before.',
    notes: [
      'No card needed to apply',
      'A person reviews every new studio',
      `${trialDays ? `${trialDays}-day trial` : 'Free trial'}, counted from approval`,
      'INR pricing, no lock-in after the trial',
    ],
  };

  const field = (k: Field) => ({
    value: form[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value),
    onBlur: () => setTouched((t) => ({ ...t, [k]: true })),
    error: touched[k] ? errors[k] : undefined,
  });

  return (
    <>
      <PublicPullToRefresh />
      <AuthShell
        nav={<PublicNav action="sign-in" />}
        mainStyle={{
          // Clears the fixed bar: its own notch reserve plus its content height.
          paddingTop: PUBLIC_NAV_CLEARANCE,
          paddingBottom: 'calc(env(safe-area-inset-bottom) + 3rem)',
          paddingLeft: 'max(1rem, env(safe-area-inset-left))',
          paddingRight: 'max(1rem, env(safe-area-inset-right))',
        }}
        aside={aside}
      >
        <AuthCard
          title="Start free"
          subtitle={<>Create your studio account. No card required · <span className="font-[500]" style={{ color: C.blueHi }}>{trialDays ? `${trialDays}-day free trial` : 'Free trial'}</span></>}
          footer={
            <p className="mt-5 text-center text-[13px]" style={{ color: C.muted }}>
              Already have an account?{' '}
              <Link href="/login" className="font-[500] hover:underline" style={{ color: C.blueHi }}>Log in</Link>
              {' · '}
              <Link href="/#pricing" className="font-[500] hover:underline" style={{ color: C.blueHi }}>See plans</Link>
            </p>
          }
        >
          <form data-no-pull-refresh onSubmit={submit} noValidate className="mt-6 space-y-4">
            <AuthInput name="full_name" label="Full name" icon={User} autoComplete="name"
              {...field('full_name')} />

            <AuthInput name="business_name" label="Business name" icon={Building2} autoComplete="organization"
              {...field('business_name')} />

            <AuthInput name="mobile" label="Mobile number" icon={Phone} type="tel" autoComplete="tel"
              inputMode="numeric"
              {...field('mobile')} />

            <AuthInput name="email" label="Email address" icon={Mail} type="email" autoComplete="email"
              inputMode="email" autoCapitalize="none" spellCheck={false}
              {...field('email')} />

            <AuthInput name="password" label="Create password" icon={Lock}
              type={showPassword ? 'text' : 'password'} autoComplete="new-password"
              {...field('password')}
              trailing={<RevealButton shown={showPassword} onToggle={() => setShowPassword((v) => !v)} />} />

            {serverError && (
              <p role="alert" className="flex items-start gap-2 rounded-[14px] px-3.5 py-3 text-[13.5px] leading-[1.45]"
                style={{ background: C.redSoft, color: C.red }}>
                <AlertTriangle size={16} className="mt-px shrink-0" /> {serverError}
              </p>
            )}

            <button type="submit" disabled={submitting} className={`${PRIMARY_BUTTON} mt-2 h-[54px] w-full text-[15px]`}>
              {submitting
                ? <><Loader2 size={17} className="animate-spin" /> Creating your account…</>
                : <>Create account <ArrowRight size={17} strokeWidth={2.5} /></>}
            </button>
          </form>
        </AuthCard>

        <section aria-labelledby="start-free-what" className="mt-8 space-y-6">
          <div
            className="rounded-[20px] p-6"
            style={{ background: C.panel, border: `1px solid ${C.lineSoft}` }}
          >
            <h2
              id="start-free-what"
              className="text-[17px] font-[600] tracking-[-0.01em]"
              style={{ color: C.ink }}
            >
              What your studio gets from day one
            </h2>
            <p className="mt-2 text-[13.5px] leading-[1.6]" style={{ color: C.muted }}>
              One workspace for the personal-training side of your studio: client records, PAR-Q
              and consent, assessments, programmes and nutrition, UPI and cash payments, GST-aware
              invoices, QR check-in, WhatsApp reminders and a separate Member Login for clients.
            </p>
            <p className="mt-3 text-[13.5px] leading-[1.6]" style={{ color: C.muted }}>
              AI drafts workouts and diet plans for you to review and edit before a client sees
              them. Every plan is priced in INR and shown live on the{' '}
              <Link href="/pricing" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
                pricing page
              </Link>
              .
            </p>
          </div>

          <div
            className="rounded-[20px] p-6"
            style={{ background: C.panel, border: `1px solid ${C.lineSoft}` }}
          >
            <h2
              id="start-free-how"
              className="text-[17px] font-[600] tracking-[-0.01em]"
              style={{ color: C.ink }}
            >
              How the {trialDays ? `${trialDays}-day ` : ''}free trial works
            </h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-[13.5px] leading-[1.55]" style={{ color: C.muted }}>
              <li>Create your studio account above — no card is required to apply.</li>
              <li>Our team reviews every new studio. Nothing is live or charged before approval.</li>
              <li>
                Your {trialDays ? `${trialDays}-day ` : ''}trial starts the day your studio is
                approved, and you sign in with the password you just created.
              </li>
              <li>Try the workspace with your own clients, then choose a plan that fits your studio.</li>
            </ol>
            <p className="mt-4 text-[13.5px] leading-[1.6]" style={{ color: C.muted }}>
              Wondering how MY PT STUDIO compares with gym management software? Read{' '}
              <Link href="/gym-software-india" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
                gym software in India
              </Link>
              ,{' '}
              <Link href="/pt-os" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
                how PT OS works
              </Link>{' '}
              or the{' '}
              <Link href="/compare" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
                honest comparisons
              </Link>
              .
            </p>
          </div>

          <p className="text-center text-[12.5px] leading-[1.6]" style={{ color: C.faint }}>
            Already have an account?{' '}
            <Link href="/login" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
              Log in
            </Link>
            . Questions before signing up?{' '}
            <Link href="/contact" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
              Contact us
            </Link>
            .
          </p>
        </section>
      </AuthShell>
    </>
  );
}

/** Shown when auto-approval is on and the studio was provisioned immediately. */
function StudioLive({ email, trialDays }: { email: string; trialDays: number | null }) {
  return (
    <AuthShell
      nav={<PublicNav action="sign-in" />}
      mainStyle={{
        paddingTop: PUBLIC_NAV_CLEARANCE,
        paddingBottom: 'calc(env(safe-area-inset-bottom) + 3rem)',
        paddingLeft: 'max(1rem, env(safe-area-inset-left))',
        paddingRight: 'max(1rem, env(safe-area-inset-right))',
      }}
      aside={{
        eyebrow: 'Studio approved',
        headline: 'Your studio is live.',
        sub: 'Your account is active and your free trial starts now. Sign in with the email and password you just created.',
      }}
    >
      <AuthCard
        title={
          <span className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px]" style={{ background: C.emeraldSoft, color: C.emerald }}>
              <CheckCircle2 size={20} />
            </span>
            Your studio is live
          </span>
        }
      >
        <p className="mt-4 text-[14px] leading-relaxed" style={{ color: C.body }}>
          Your studio account is active and your {trialDays ? `${trialDays}-day ` : ''}free trial
          has started. Nothing has been charged.
        </p>

        {email && (
          <p className="mt-3 text-[13px]" style={{ color: C.muted }}>
            Sign in with <span className="font-[600]" style={{ color: C.ink }}>{email}</span> and the
            password you just created.
          </p>
        )}

        <Link href="/login" className={`${PRIMARY_BUTTON} mt-6 h-12 w-full text-[14px]`}>
          Sign in to your studio <ArrowRight size={16} strokeWidth={2.5} />
        </Link>
        <Link href="/" className={`${SECONDARY_BUTTON} mt-3 h-12 w-full text-[14px]`}>
          Back to home
        </Link>
      </AuthCard>
    </AuthShell>
  );
}

/**
 * What happens when registration is waiting for manual approval.
 *
 * Deliberately not a success page that implies they can now log in — approval
 * is a human step, and a "Go to login" button here would send them to a door
 * that refuses them.
 */
function PendingApproval({ email, trialDays }: { email: string; trialDays: number | null }) {
  const steps = [
    'Our team reviews your application.',
    `Your ${trialDays ? `${trialDays}-day ` : ''}free trial starts the moment it’s approved — not now, so you don’t lose a day waiting.`,
    'Sign in with the password you just created.',
  ];
  return (
    <AuthShell
      nav={<PublicNav action="sign-in" />}
      mainStyle={{
        paddingTop: PUBLIC_NAV_CLEARANCE,
        paddingBottom: 'calc(env(safe-area-inset-bottom) + 3rem)',
        paddingLeft: 'max(1rem, env(safe-area-inset-left))',
        paddingRight: 'max(1rem, env(safe-area-inset-right))',
      }}
      aside={{
        eyebrow: 'Application received',
        headline: 'Your studio is in the queue.',
        sub: 'Nothing is live yet, and nothing has been charged. Once the Command Centre approves your studio, you sign in and your trial begins.',
      }}
    >
      <AuthCard
        title={
          <span className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px]" style={{ background: C.goldSoft, color: C.goldHi }}>
              <Clock size={20} />
            </span>
            Pending Approval
          </span>
        }
      >
        <p className="mt-4 text-[14px] leading-relaxed" style={{ color: C.body }}>
          Your account has been created successfully. It is currently awaiting approval from the
          MY&nbsp;PT&nbsp;STUDIO Command Centre. You will receive a notification once your account
          has been activated.
        </p>

        {email && (
          <p className="mt-3 text-[13px]" style={{ color: C.muted }}>
            We&apos;ll email <span className="font-[600]" style={{ color: C.ink }}>{email}</span> when you&apos;re live.
          </p>
        )}

        <div className="mt-6 border-t pt-5" style={{ borderColor: C.lineSoft }}>
          <p className="text-[13px] font-[600]" style={{ color: C.ink }}>
            What happens next
          </p>
          <ol className="mt-3 space-y-3">
            {steps.map((s, i) => (
              <li key={s} className="flex gap-3 text-[13.5px] leading-[1.5]" style={{ color: C.body }}>
                <span className="text-[12px] font-[600] leading-[1.9] tabular-nums" style={{ color: C.blueHi }}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                {s}
              </li>
            ))}
          </ol>
        </div>

        <Link href="/" className={`${SECONDARY_BUTTON} mt-6 h-12 w-full text-[14px]`}>
          Back to home
        </Link>
      </AuthCard>
    </AuthShell>
  );
}
