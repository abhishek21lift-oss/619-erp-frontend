'use client';

import React, { Suspense, useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { m, AnimatePresence, useInView } from 'framer-motion';
import qrcode from 'qrcode-generator';
import {
  User, Mail, Phone, MapPin, Activity, Shield,
  Bell, Smartphone, Monitor, Tablet, Moon, Sun, Globe,
  CheckCircle2, XCircle, Lock, Key, Eye, EyeOff,
  RefreshCw, LogOut, ShieldCheck, AlertTriangle,
  History, Fingerprint, Copy, Loader2, Settings,
  Zap, Calendar, Wifi, Camera, FileSignature, Dumbbell, ClipboardList,
  Award, Plus, BadgeCheck, Briefcase, GraduationCap, Trophy, Images, ChevronRight, QrCode, Building2,
} from 'lucide-react';
import Guard from '@/components/Guard';
import { useTheme } from '@/components/ThemeProvider';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, FloatInput } from '@/components/ui';
import { api } from '@/lib/api';
import type {
  ProfileMe, NotificationPreferences, UserPreferences, ProfileDevice, ProfileSession,
  ActivityEvent, Certification, CoachingMode, ProfileGym, WorkingHours,
  ProfileEducation, ProfileAchievement, ProfileTab,
} from '@/lib/api';
import { AboutSection } from '@/components/profile/AboutSection';
import { ProfessionalSection, WorkingHoursEditor } from '@/components/profile/ProfessionalSection';
import { EducationSection } from '@/components/profile/EducationSection';
import { AchievementsSection } from '@/components/profile/AchievementsSection';
import { CompletionPanel } from '@/components/profile/CompletionPanel';
import { tones, gradient, type ToneName } from '@/components/profile/profileTheme';
import { ProfileHero } from '@/components/profile/ProfileHero';
import { useFounder } from '@/lib/use-founder';
import { PortfolioSkeleton } from '@/components/profile/PortfolioSection';
import StudioDetailsCard from '@/components/profile/StudioDetailsCard';

/**
 * The gallery is the heaviest thing on this page — a media grid, an upload
 * dialog and a lightbox — and most visits to /settings/profile never open it.
 * `ssr: false` because it is entirely client state: rendering it on the server
 * would produce an empty grid and then immediately replace it.
 */
const PortfolioSection = dynamic(() => import('@/components/profile/PortfolioSection'), {
  ssr: false,
  loading: () => <PortfolioSkeleton />,
});
import { apiBase, ApiError } from '@/lib/http';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/lib/toast';
import { fmtDate } from '@/lib/format';
import { errorMessage } from '@/lib/forms/errors';
import {
  profileIssues, issueMap, issueSummary,
  PROFILE_LIMITS, type ProfileIssueMap,
} from '@/lib/forms/schemas/profile';
import {
  FieldSurface, FormField, TextField, TextInput, DateFieldControl, SelectInput,
  useStandaloneField,
} from '@/components/ui/form';
import { checkFile, AVATAR_RULES, GALLERY_RULES, LOGO_RULES } from '@/lib/forms/files';
import UpiSettingsPanel from '@/components/payments/UpiSettingsPanel';

/* ─────────────────────────────────────────
   HELPERS
───────────────────────────────────────── */
/** The server compares emails trimmed and lower-cased; so must the client. */
function normaliseEmail(value: string): string {
  return value.trim().toLowerCase();
}

function initials(name: string) {
  const n = name.trim();
  if (!n) return '?';
  return n.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
}

function pwStrength(pw: string): { score: number; label: string; color: string } {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[A-Z]/.test(pw)) s++;
  if (/[0-9]/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  if (s <= 1) return { score: s, label: 'Weak', color: 'var(--danger-text)' };
  if (s <= 2) return { score: s, label: 'Fair', color: 'var(--warning-text)' };
  if (s <= 3) return { score: s, label: 'Good', color: 'var(--brand)' };
  return { score: s, label: 'Strong', color: 'var(--success-text)' };
}

function timeAgo(iso?: string | null): string {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '—';
  const diffSec = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.round(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return fmtDate(iso);
}

const ACTIVITY_LABELS: Record<string, string> = {
  'profile.update': 'Profile details updated',
  'profile.avatar.update': 'Profile photo changed',
  'profile.password.update': 'Password changed',
  'profile.mfa.enable': 'Two-factor authentication enabled',
  'profile.mfa.disable': 'Two-factor authentication disabled',
  'profile.sessions.revoke_all': 'Signed out of all devices',
  'parq.submit': 'PAR-Q screening submitted',
  'parq.consent.sign': 'PAR-Q consent signed',
  'informed_consent.create': 'Informed consent created',
  'informed_consent.completed': 'Informed consent completed',
  'informed_consent.revoke': 'Informed consent revoked',
  'informed_consent.new_version': 'Informed consent updated',
  'informed_consent.clearance_upload': 'Medical clearance uploaded',
  'workout.assign.blocked': 'Workout assignment blocked',
  'workout.assign.warned': 'Workout assignment flagged',
  'workout_log.session.create': 'Workout session logged',
  'workout_log.session.delete': 'Workout session deleted',
};

function activityIcon(category: string): { icon: React.ReactNode; tone: ToneName } {
  const map: Record<string, { icon: React.ReactNode; tone: ToneName }> = {
    profile:          { icon: <User size={11} />,          tone: 'indigo' },
    parq:             { icon: <ShieldCheck size={11} />,   tone: 'gold' },
    informed_consent: { icon: <FileSignature size={11} />, tone: 'violet' },
    workout:          { icon: <Dumbbell size={11} />,      tone: 'sunset' },
    workout_log:      { icon: <ClipboardList size={11} />, tone: 'mint' },
  };
  return map[category] ?? { icon: <Activity size={11} />, tone: 'sky' };
}

function deviceIcon(type: string, size = 16, color = 'var(--brand)') {
  if (type === 'mobile') return <Smartphone size={size} style={{ color }} />;
  if (type === 'tablet') return <Tablet size={size} style={{ color }} />;
  return <Monitor size={size} style={{ color }} />;
}

/* ─────────────────────────────────────────
   FADE-UP WRAPPER
───────────────────────────────────────── */
function FadeUp({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  return (
    <m.div ref={ref}
      initial={{ opacity: 0, y: 18 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.45, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </m.div>
  );
}

/* ─────────────────────────────────────────
   GLASS CARD
───────────────────────────────────────── */
function GlassCard({ children, className = '', style = {}, glow = false, tone }: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  glow?: boolean;
  /** A faint wash of the section's colour in the top corner. */
  tone?: ToneName;
}) {
  const t = tone ? tones[tone] : null;
  return (
    <div
      className={`relative overflow-hidden rounded-[26px] ${className}`}
      style={{
        background: t
          ? `radial-gradient(420px circle at 0% 0%, ${t.wash}, transparent 62%), var(--bg-card)`
          : 'var(--bg-card)',
        border: '1px solid var(--border)',
        boxShadow: glow && t
          ? `0 18px 40px -24px ${t.glow}, 0 2px 12px rgb(var(--rgb-gray-900) / 0.05)`
          : '0 2px 20px rgb(var(--rgb-gray-900) / 0.06)',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/* ─────────────────────────────────────────
   CREDENTIALS
───────────────────────────────────────── */

/** The editable copy of a certificate — the server's derived fields removed. */
type CertDraft = Omit<Certification, 'status' | 'daysLeft'>;

type Snapshot = {
  name: string; email: string; phone: string; location: string; bio: string;
  jobTitle: string; experienceSince: string;
  philosophy: string; trainingStyle: string; designation: string;
  /** Serialised, so the dirty check compares values rather than references. */
  specialisations: string; certifications: string;
  languages: string; coachingModes: string; previousGyms: string; workingHours: string;
  education: string; achievements: string;
};

/**
 * How a certificate's expiry reads.
 *
 * Four states, not three. "No expiry recorded" is deliberately not folded into
 * valid: the certificate might never expire, or might have lapsed two years
 * ago, and showing those the same way is the failure this whole feature is
 * meant to prevent. Every state carries an icon and a word — colour never
 * carries the meaning alone.
 */
const CERT_STATUS: Record<Certification['status'], { label: string; color: string; bg: string; icon: React.ReactNode }> = {
  expired:  { label: 'Expired',  color: 'var(--danger-text)', bg: 'var(--danger-bg)',  icon: <XCircle size={11} /> },
  expiring: { label: 'Renew soon', color: 'var(--warning-text)', bg: 'var(--warning-bg)', icon: <AlertTriangle size={11} /> },
  valid:    { label: 'Valid',    color: 'var(--success-text)', bg: 'var(--success-bg)', icon: <CheckCircle2 size={11} /> },
  unknown:  { label: 'No expiry set', color: 'var(--text-muted)', bg: 'var(--bg-subtle)', icon: <AlertTriangle size={11} /> },
};

function certExpiryLine(status: Certification['status'], daysLeft: number | null, expiresOn: string | null) {
  if (status === 'unknown' || daysLeft === null) return 'No expiry date recorded';
  if (status === 'expired') {
    const d = Math.abs(daysLeft);
    return `Lapsed ${d === 0 ? 'today' : `${d} day${d === 1 ? '' : 's'} ago`} · ${fmtDate(expiresOn)}`;
  }
  if (daysLeft === 0) return `Expires today · ${fmtDate(expiresOn)}`;
  return `${daysLeft} day${daysLeft === 1 ? '' : 's'} left · ${fmtDate(expiresOn)}`;
}

/**
 * One certificate, editable in place.
 *
 * The status pill is driven by the SERVER's verdict for the saved copy. While a
 * row is being edited the pill is hidden rather than recomputed in the browser,
 * because a locally-derived "Valid" is exactly the reassurance nobody should
 * get from an unverified clock.
 */
function CertificateRow({ cert, index, issues, saved, onChange, onRemove }: {
  cert: CertDraft;
  index: number;
  issues: ProfileIssueMap;
  saved: Certification | undefined;
  onChange: (next: CertDraft) => void;
  onRemove: () => void;
}) {
  const edited = !saved
    || saved.name !== cert.name || saved.issuer !== cert.issuer
    || saved.issued_on !== cert.issued_on || saved.expires_on !== cert.expires_on
    || saved.credential_id !== cert.credential_id;
  const meta = saved && !edited ? CERT_STATUS[saved.status] : null;
  const at = (key: string) => issues[`certifications.${index}.${key}`];

  const name = useStandaloneField(
    `cert-${cert.id}-name`, cert.name,
    (v: string) => onChange({ ...cert, name: v }),
    { error: at('name') },
  );
  const issuer = useStandaloneField(
    `cert-${cert.id}-issuer`, cert.issuer,
    (v: string) => onChange({ ...cert, issuer: v }),
    { error: at('issuer') },
  );
  const credentialId = useStandaloneField(
    `cert-${cert.id}-credential`, cert.credential_id,
    (v: string) => onChange({ ...cert, credential_id: v }),
    { error: at('credential_id') },
  );
  // '' clears the date. The server distinguishes that from omitting the field,
  // so the empty string becomes null on the way into the draft rather than
  // being coerced anywhere later.
  const issuedOn = useStandaloneField(
    `cert-${cert.id}-issued`, cert.issued_on || '',
    (v: string) => onChange({ ...cert, issued_on: v || null }),
    { error: at('issued_on') },
  );
  const expiresOn = useStandaloneField(
    `cert-${cert.id}-expires`, cert.expires_on || '',
    (v: string) => onChange({ ...cert, expires_on: v || null }),
    { error: at('expires_on') },
  );

  return (
    <FieldSurface surface="nested">
      <div
        className="rounded-2xl p-4"
        style={{
          background: 'var(--bg-subtle)',
          border: '1px solid var(--border)',
        }}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          {/* The name gets the full width and the status sits UNDER it, beside
              the sentence that explains it. Sharing a row with the pill truncated
              real certification names on a phone — "NASM Certified Personal Tr" —
              and split the status from its own explanation. */}
          <div className="min-w-0 flex-1">
            <TextField
              field={name}
              label="Certification"
              density="compact"
              maxLength={PROFILE_LIMITS.certificationName}
            />
            {meta && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[12px] font-[760] whitespace-nowrap"
                  style={{ background: meta.bg, color: meta.color }}
                >
                  {meta.icon} {meta.label}
                </span>
                <span className="text-[12px] font-[560]" style={{ color: 'var(--text-muted)' }}>
                  {certExpiryLine(saved!.status, saved!.daysLeft, saved!.expires_on)}
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${cert.name || 'certification'}`}
            className="mt-[18px] flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-disabled)' }}
          >
            <XCircle size={15} />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <TextField
            field={issuer} label="Issuing body" density="compact" maxLength={PROFILE_LIMITS.certificationIssuer}
          />
          <TextField
            field={credentialId} label="Credential ID" density="compact" maxLength={PROFILE_LIMITS.credentialId}
          />
          <DateFieldControl field={issuedOn} label="Issued" density="compact" />
          <DateFieldControl field={expiresOn} label="Expires" density="compact" />
        </div>
      </div>
    </FieldSurface>
  );
}

/** Free-text tags. Enter or comma commits; backspace on an empty box removes. */
function SpecialisationEditor({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState('');

  const commit = (raw: string) => {
    const v = raw.replace(/\s+/g, ' ').trim();
    if (!v) return;
    // Matches the server, which de-duplicates case-insensitively and keeps the
    // spelling that was typed first.
    if (value.some((x) => x.toLowerCase() === v.toLowerCase())) { setDraft(''); return; }
    onChange([...value, v]);
    setDraft('');
  };

  return (
    <div>
      <div className="mb-2.5 flex flex-wrap gap-2">
        {value.length === 0 && (
          <p className="text-[12px]" style={{ color: 'var(--text-disabled)' }}>
            Nothing added yet — try “Strength &amp; Conditioning” or “Post-natal”.
          </p>
        )}
        {value.map((sp) => (
          <span
            key={sp}
            className="inline-flex items-center gap-1.5 rounded-full py-1.5 pl-3 pr-1.5 text-[12px] font-[680]"
            style={{ background: tones.rose.wash, color: tones.rose.ink, border: `1px solid ${tones.rose.glow}` }}
          >
            {sp}
            <button
              onClick={() => onChange(value.filter((x) => x !== sp))}
              aria-label={`Remove ${sp}`}
              className="flex h-7 w-7 items-center justify-center rounded-full transition-opacity hover:opacity-70"
            >
              <XCircle size={13} />
            </button>
          </span>
        ))}
      </div>
      <FormField label="Add a specialisation" labelHidden>
        <TextInput
          value={draft}
          onChange={(e) => {
            // A comma is how people naturally separate these, so treat it as Enter
            // rather than letting it become part of the tag.
            if (e.target.value.includes(',')) commit(e.target.value.replace(/,/g, ''));
            else setDraft(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); commit(draft); }
            if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => commit(draft)}
          className="rounded-xl px-3.5 py-2.5 text-[12.5px] font-[560]"
          style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
        />
      </FormField>
    </div>
  );
}

/* ─────────────────────────────────────────
   SECTION HEADER
───────────────────────────────────────── */
/**
 * A section's title with its tile — Settings-app style: a white glyph on the
 * section's own gradient, so a long page is scannable by colour before a
 * word of it is read.
 */
function SectionHeader({ icon, title, subtitle, tone = 'indigo' }: {
  icon: React.ReactNode; title: string; subtitle?: string; tone?: ToneName;
}) {
  const t = tones[tone];
  return (
    <div className="mb-5 flex items-center gap-3">
      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] text-white"
        aria-hidden
        style={{ background: gradient(t), boxShadow: `0 6px 16px -6px ${t.glow}, inset 0 1px 0 rgb(var(--rgb-white) / 0.35)` }}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <h2 className="text-[15px] font-[800] tracking-[-0.015em]" style={{ color: 'var(--text-primary)' }}>{title}</h2>
        {subtitle && <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>{subtitle}</p>}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   FLOAT INPUT (GLASS)
───────────────────────────────────────── */


/* ─────────────────────────────────────────
   IOS TOGGLE
───────────────────────────────────────── */
function Toggle({ enabled, onChange, disabled, label }: {
  enabled: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  /** The control's accessible name. A switch with no name is a mystery. */
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!enabled)}
      className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-50"
      style={{ background: 'transparent', border: 'none', cursor: disabled ? 'not-allowed' : 'pointer' }}
    >
      {/* A 44px target around a 26px track. The visual stays iOS-sized; the
          thing a thumb has to hit does not. */}
      <span
        aria-hidden
        className="relative block rounded-full transition-colors"
        style={{
          width: 44, height: 26,
          background: enabled ? 'var(--brand)' : 'var(--border-3)',
          boxShadow: enabled ? '0 0 14px rgb(var(--rgb-brand) / 0.35)' : 'none',
        }}
      >
        <m.span
          aria-hidden
          animate={{ x: enabled ? 20 : 2 }}
          transition={{ type: 'spring', stiffness: 600, damping: 32 }}
          style={{
            position: 'absolute',
            top: 3, left: 0, width: 20, height: 20,
            borderRadius: 999,
            background: 'white',
            boxShadow: '0 1px 4px rgb(var(--rgb-gray-900) / 0.18)',
          }}
        />
      </span>
    </button>
  );
}

/* ─────────────────────────────────────────
   STAT CHIP
───────────────────────────────────────── */
function StatChip({ icon, label, value, tone }: {
  icon: React.ReactNode; label: string; value: string;
  tone: ToneName;
}) {
  const t = tones[tone];
  return (
    <m.div
      whileHover={{ y: -3, boxShadow: `0 14px 30px -14px ${t.glow}` }}
      whileTap={{ scale: 0.97 }}
      className="relative flex-shrink-0 overflow-hidden rounded-[20px] p-4"
      style={{
        background: `radial-gradient(160px circle at 100% 0%, ${t.wash}, transparent 70%), var(--bg-card)`,
        border: '1px solid var(--border)',
        boxShadow: '0 2px 12px rgb(var(--rgb-gray-900) / 0.06)',
        minWidth: 150,
        cursor: 'default',
      }}
    >
      <div
        className="mb-3 flex h-10 w-10 items-center justify-center rounded-[12px] text-white"
        style={{ background: gradient(t), boxShadow: `0 8px 18px -8px ${t.glow}, inset 0 1px 0 rgb(var(--rgb-white) / 0.35)` }}
      >
        {icon}
      </div>
      <p className="text-[17px] font-[840] tracking-[-0.02em]" style={{ color: 'var(--text-primary)' }}>{value}</p>
      <p className="mt-0.5 text-[12px] font-[600]" style={{ color: 'var(--text-muted)' }}>{label}</p>
    </m.div>
  );
}

/* ─────────────────────────────────────────
   SETTING ROW
───────────────────────────────────────── */
function SettingRow({ label, description, children, accent = false }: {
  label: string; description?: string;
  children: React.ReactNode; accent?: boolean;
}) {
  return (
    <div
      className="flex items-center justify-between gap-4 px-4 py-3.5 rounded-2xl transition-colors"
      style={{
        background: accent ? tones.mint.wash : 'var(--bg-subtle)',
        border: '1px solid var(--border)',
      }}
    >
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-[660]" style={{ color: 'var(--text-primary)' }}>{label}</p>
        {description && (
          <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>{description}</p>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/* ─────────────────────────────────────────
   SELECT ROW (native select, glass-styled)
───────────────────────────────────────── */
function SelectRow({ label, description, value, options, onChange }: {
  label: string; description?: string; value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <SettingRow label={label} description={description}>
      <FormField label={label} labelHidden>
        <SelectInput
          value={value}
          onChange={e => onChange(e.target.value)}
          className="rounded-[10px] px-2.5 py-1.5 text-[12px] font-[660]"
          style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
        >
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </SelectInput>
      </FormField>
    </SettingRow>
  );
}

/* ─────────────────────────────────────────
   SKELETON
───────────────────────────────────────── */
function ProfileSkeleton() {
  return (
    <div>
      <div className="mx-auto max-w-screen-xl py-8">
        <div className="animate-pulse space-y-5">
          <div className="h-48 w-full rounded-3xl" style={{ background: 'var(--border)' }} />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[340px_1fr]">
            <div className="space-y-4">
              {[80, 60, 90].map(w => (
                <div key={w} className="h-10 rounded-2xl" style={{ background: 'var(--border)', width: `${w}%` }} />
              ))}
            </div>
            <div className="space-y-3">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="h-16 rounded-2xl" style={{ background: 'var(--border)' }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   STICKY SAVE BAR
───────────────────────────────────────── */
/**
 * The sticky Save bar.
 *
 * ── The bug this shape exists to prevent ────────────────────────────────────
 *
 * It used to be `{msg ? <message/> : <buttons/>}`. A failed save set `msg` and
 * nothing ever cleared it: the only two `setSaveMsg(null)` calls lived inside
 * `handleSave` and `handleDiscard`, which were reached from the very buttons
 * the message had just replaced. So the first server rejection — an
 * out-of-range year, a half-filled time range — left the page with a sentence
 * where its Save button had been, several screens of unsaved edits still in
 * memory, and no way back except a reload that threw all of them away.
 *
 * The message and the buttons now share the bar. A failure is something to
 * read and act on, not something that takes away the means of acting.
 */
function StickySaveBar({ open, dirty, saving, onSave, onDiscard, msg }: {
  /** Whether the bar is on screen at all. */
  open: boolean;
  /** Whether there is anything to save. Separate from `open`, which stays true
   *  briefly after a save so the confirmation can be read. */
  dirty: boolean;
  saving: boolean;
  onSave: () => void; onDiscard: () => void;
  msg: { type: 'success' | 'error'; text: string } | null;
}) {
  // Whether the bar is centred (desktop) or spans the gutter (phone). Read as
  // a media query rather than assumed, because the x offset has to be handed
  // to Framer Motion — CSS cannot supply half of a transform it is animating.
  const [centred, setCentred] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 640px)');
    const sync = () => setCentred(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return (
    <AnimatePresence>
      {open && (
        <m.div
          initial={{ y: 100, opacity: 0, x: centred ? '-50%' : 0 }}
          animate={{ y: 0, opacity: 1, x: centred ? '-50%' : 0 }}
          exit={{ y: 100, opacity: 0, x: centred ? '-50%' : 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 35 }}
          /*
            Spans the width on a phone, centres on desktop.

            It used to be `left-1/2` with `transform: translateX(-50%)` in the
            inline style. Framer Motion animates `y` by writing `transform`, so
            it overwrote that centring outright: the bar's LEFT edge sat at 50%
            of the viewport and Save ran off the right of the screen with no way
            to reach it. Anything that has to compose with a motion transform
            belongs in the motion props, not in `style` — hence `x` below rather
            than a CSS translate.

            On a phone the answer is not to centre it at all: full width with a
            gutter gives the buttons room and puts them under the thumb.
          */
          className="fixed above-bottom-nav left-4 right-4 z-50 flex flex-wrap items-center justify-end gap-2.5 rounded-2xl px-4 py-3 sm:left-1/2 sm:right-auto sm:w-auto sm:flex-nowrap sm:gap-3 sm:px-5"
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            boxShadow: '0 4px 24px rgb(var(--rgb-black) / 0.12)',
          }}
        >
          {/* One live region, whatever it currently says. `alert` for a
              failure so it interrupts; `status` for a confirmation so it does
              not. Rendered unconditionally — a region created at the moment it
              first has content is frequently missed by screen readers. */}
          <span
            className="mr-auto flex min-w-0 items-center gap-2"
            role={msg?.type === 'error' ? 'alert' : 'status'}
            aria-live={msg?.type === 'error' ? 'assertive' : 'polite'}
          >
            {msg?.type === 'success' && <CheckCircle2 size={14} className="shrink-0" style={{ color: 'var(--success-text)' }} />}
            {msg?.type === 'error' && <XCircle size={14} className="shrink-0" style={{ color: 'var(--danger-text)' }} />}
            <span
              className="text-[12.5px] font-[600]"
              style={{
                color: msg?.type === 'success' ? 'var(--success-text)'
                  : msg?.type === 'error' ? 'var(--danger-text)'
                  : 'var(--text-secondary)',
                fontWeight: msg ? 600 : 500,
              }}
            >
              {msg ? msg.text : 'Unsaved changes'}
            </span>
          </span>

          <button
            type="button"
            onClick={onDiscard}
            disabled={!dirty || saving}
            className="rounded-xl px-3 py-1.5 text-[12px] font-[620] transition-colors disabled:opacity-45"
            style={{ minHeight: 44, color: 'var(--text-muted)', background: 'var(--bg-subtle)' }}
          >
            Discard
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving || !dirty}
            className="flex items-center gap-2 rounded-xl px-4 py-1.5 text-[12px] font-[700] transition-all"
            style={{
              minHeight: 44,
              background: 'var(--gradient-brand)',
              color: 'white',
              boxShadow: 'var(--shadow-brand)',
              opacity: saving || !dirty ? 0.7 : 1,
            }}
          >
            {saving ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </m.div>
      )}
    </AnimatePresence>
  );
}

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Calcutta', label: 'India (IST, UTC+5:30)' },
  { value: 'Asia/Dubai', label: 'Dubai (UTC+4:00)' },
  { value: 'Asia/Singapore', label: 'Singapore (UTC+8:00)' },
  { value: 'Europe/London', label: 'London (UTC+0:00)' },
  { value: 'America/New_York', label: 'New York (UTC-5:00)' },
];
const DATE_FORMAT_OPTIONS = [
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
];
const FREQUENCY_OPTIONS: { value: string; label: string }[] = [
  { value: 'instant', label: 'Instant' },
  { value: 'daily', label: 'Daily digest' },
  { value: 'weekly', label: 'Weekly digest' },
];

const NOTIFICATION_ROWS: { key: keyof NotificationPreferences; label: string; description: string }[] = [
  { key: 'email_payments', label: 'Payment Emails', description: 'Receipts and payment confirmations' },
  { key: 'email_reports', label: 'Report Emails', description: 'Scheduled business reports' },
  { key: 'email_marketing', label: 'Marketing Emails', description: 'Product news and offers' },
  { key: 'push_logins', label: 'Login Alerts (Push)', description: 'Browser/app push on new sign-ins' },
  { key: 'push_tasks', label: 'Task Push', description: 'Assigned tasks and reminders' },
  { key: 'push_mentions', label: 'Mention Push', description: 'When someone mentions you' },
  { key: 'whatsapp_alerts', label: 'WhatsApp Alerts', description: 'Critical alerts via WhatsApp' },
];

/** The page's tabs: the three scored profile tabs, then the account tabs. */
type ProfileTabId = ProfileTab | 'security' | 'preferences' | 'upi';

/* ─────────────────────────────────────────
   PAGE
───────────────────────────────────────── */
// useSearchParams needs a Suspense boundary above it.
export default function ProfilePage() {
  return <Suspense fallback={null}><ProfilePageInner /></Suspense>;
}

function ProfilePageInner() {
  const founderNumber = useFounder();
  // `user` is the session. The studio name comes from there rather than from
  // the profile form — see the note at the top of ProfileHero.
  const { logout, user, updateUser } = useAuth();
  const { toast } = useToast();
  // ProfileTab is the subset a completion step can link to; Security,
  // Preferences and UPI Payments hold nothing that is scored, so they are
  // named separately. UPI Payments is the studio's collection settings, so it
  // is the trainer's alone.
  const isTrainer = user?.role === 'trainer';
  const [tab, setTab] = useState<ProfileTabId>('overview');
  // The UPI panel owns its own draft. It is mounted on first visit and then
  // kept mounted (hidden) across tab changes, so switching to Security no
  // longer throws away a half-typed VPA or a staged switch.
  const [upiVisited, setUpiVisited] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  // ?tab= opens a tab directly, so the avatar menu's "Security" lands on the
  // security panel (it replaced a second, thinner /settings page). Keyed on
  // the query, not read once: following that link while already on this page
  // is a same-route navigation that keeps this component mounted.
  const tabParam = useSearchParams().get('tab');
  useEffect(() => {
    const t = tabParam;
    if (t === 'overview' || t === 'credentials' || t === 'portfolio' || t === 'security' || t === 'preferences') setTab(t);
    // /finance/payment-settings redirects here with ?tab=upi.
    else if (t === 'upi' && isTrainer) { setTab('upi'); setUpiVisited(true); }
  }, [tabParam, isTrainer]);

  // Two visual groups, one tablist. The split is the point: a trainer looking
  // for 2FA or payments should not have to swipe a segmented-looking strip to
  // discover them.
  const tabs: { id: ProfileTabId; label: string; icon: React.ReactElement<{ size?: number }>; group: 'profile' | 'settings' }[] = [
    { id: 'overview', label: 'Overview', icon: <User size={14} />, group: 'profile' },
    { id: 'credentials', label: 'Credentials', icon: <Award size={14} />, group: 'profile' },
    { id: 'portfolio', label: 'Portfolio', icon: <Images size={14} />, group: 'profile' },
    { id: 'security', label: 'Security', icon: <Lock size={14} />, group: 'settings' },
    { id: 'preferences', label: 'Preferences', icon: <Settings size={14} />, group: 'settings' },
    ...(isTrainer ? [{ id: 'upi' as const, label: 'UPI', icon: <QrCode size={14} />, group: 'settings' as const }] : []),
  ];
  const tabOrder = tabs.map(t => t.id);
  const selectTab = (id: ProfileTabId) => {
    setTab(id);
    if (id === 'upi') setUpiVisited(true);
  };
  const focusTab = (id: ProfileTabId) => {
    selectTab(id);
    document.getElementById(`profile-tab-${id}`)?.focus();
  };
  const onTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, id: ProfileTabId) => {
    const i = tabOrder.indexOf(id);
    let next: ProfileTabId | undefined;
    if (e.key === 'ArrowRight') next = tabOrder[(i + 1) % tabOrder.length];
    else if (e.key === 'ArrowLeft') next = tabOrder[(i - 1 + tabOrder.length) % tabOrder.length];
    else if (e.key === 'Home') next = tabOrder[0];
    else if (e.key === 'End') next = tabOrder[tabOrder.length - 1];
    if (next) { e.preventDefault(); focusTab(next); }
  };

  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  const [me, setMe] = useState<ProfileMe | null>(null);
  const [notifications, setNotifications] = useState<NotificationPreferences | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [device, setDevice] = useState<ProfileDevice | null>(null);
  const [session, setSession] = useState<ProfileSession | null>(null);
  const [activityItems, setActivityItems] = useState<ActivityEvent[]>([]);
  const [activityTotal, setActivityTotal] = useState(0);
  const [activityLoading, setActivityLoading] = useState(true);

  /* Personal info form + dirty tracking */
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [bio, setBio] = useState('');
  /* Professional credentials */
  const [jobTitle, setJobTitle] = useState('');
  const [experienceSince, setExperienceSince] = useState('');
  const [specialisations, setSpecialisations] = useState<string[]>([]);
  const [certifications, setCertifications] = useState<CertDraft[]>([]);

  /* Professional profile (migration 133) */
  const [philosophy, setPhilosophy] = useState('');
  const [trainingStyle, setTrainingStyle] = useState('');
  const [designation, setDesignation] = useState('');
  const [languages, setLanguages] = useState<string[]>([]);
  const [coachingModes, setCoachingModes] = useState<CoachingMode[]>([]);
  const [previousGyms, setPreviousGyms] = useState<ProfileGym[]>([]);
  const [workingHours, setWorkingHours] = useState<WorkingHours>({});
  const [education, setEducation] = useState<ProfileEducation[]>([]);
  const [achievements, setAchievements] = useState<ProfileAchievement[]>([]);

  const originalRef = useRef<Snapshot>({
    name: '', email: '', phone: '', location: '', bio: '',
    jobTitle: '', experienceSince: '', philosophy: '', trainingStyle: '', designation: '',
    specialisations: '[]', certifications: '[]',
    languages: '[]', coachingModes: '[]', previousGyms: '[]', workingHours: '{}',
    education: '[]', achievements: '[]',
  });
  // The two lists compare by serialised value rather than reference: editing a
  // certificate replaces the array, so an identity check would call the form
  // dirty the moment anything was touched and never clean again.
  const isDirty = name !== originalRef.current.name
    || email !== originalRef.current.email
    || phone !== originalRef.current.phone
    || location !== originalRef.current.location
    || bio !== originalRef.current.bio
    || jobTitle !== originalRef.current.jobTitle
    || experienceSince !== originalRef.current.experienceSince
    || philosophy !== originalRef.current.philosophy
    || trainingStyle !== originalRef.current.trainingStyle
    || designation !== originalRef.current.designation
    || JSON.stringify(specialisations) !== originalRef.current.specialisations
    || JSON.stringify(certifications) !== originalRef.current.certifications
    || JSON.stringify(languages) !== originalRef.current.languages
    || JSON.stringify(coachingModes) !== originalRef.current.coachingModes
    || JSON.stringify(previousGyms) !== originalRef.current.previousGyms
    || JSON.stringify(workingHours) !== originalRef.current.workingHours
    || JSON.stringify(education) !== originalRef.current.education
    || JSON.stringify(achievements) !== originalRef.current.achievements;

  // The form state survives tab changes, so this is only for the two ways it
  // does not: a reload or a closed tab.
  useEffect(() => {
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  /** Load a server row into the form and reset the dirty baseline together. */
  const hydrate = useCallback((row: ProfileMe) => {
    setMe(row);
    setName(row.name); setEmail(row.email); setPhone(row.phone);
    setLocation(row.location); setBio(row.bio);
    setJobTitle(row.jobTitle || '');
    setExperienceSince(row.experienceSince || '');
    setSpecialisations(row.specialisations || []);
    setPhilosophy(row.philosophy || '');
    setTrainingStyle(row.trainingStyle || '');
    setDesignation(row.designation || '');
    setLanguages(row.languages || []);
    setCoachingModes(row.coachingModes || []);
    setPreviousGyms(row.previousGyms || []);
    setWorkingHours(row.workingHours || {});
    setEducation(row.education || []);
    setAchievements(row.achievements || []);
    // Drop the server's computed status from the editable copy: it is derived,
    // and keeping it in the draft would make the dirty check fire whenever the
    // clock rolled a certificate from "valid" to "expiring".
    const drafts: CertDraft[] = (row.certifications || []).map((x) => ({
      id: x.id, name: x.name, issuer: x.issuer,
      issued_on: x.issued_on, expires_on: x.expires_on, credential_id: x.credential_id,
    }));
    setCertifications(drafts);
    originalRef.current = {
      name: row.name, email: row.email, phone: row.phone, location: row.location, bio: row.bio,
      jobTitle: row.jobTitle || '', experienceSince: row.experienceSince || '',
      philosophy: row.philosophy || '', trainingStyle: row.trainingStyle || '',
      designation: row.designation || '',
      specialisations: JSON.stringify(row.specialisations || []),
      certifications: JSON.stringify(drafts),
      languages: JSON.stringify(row.languages || []),
      coachingModes: JSON.stringify(row.coachingModes || []),
      previousGyms: JSON.stringify(row.previousGyms || []),
      workingHours: JSON.stringify(row.workingHours || {}),
      education: JSON.stringify(row.education || []),
      achievements: JSON.stringify(row.achievements || []),
    };
  }, []);

  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  /**
   * Per-field messages from the profile schema, keyed by path.
   *
   * Populated only by a save ATTEMPT. Validating as you type would put "Name
   * the institution" under a row a second after it was added, which is not a
   * mistake yet — it is a row someone is about to fill in.
   */
  const [fieldIssues, setFieldIssues] = useState<ProfileIssueMap>({});
  /**
   * A same-frame re-entry guard.
   *
   * `saving` is state, so two taps in one frame both read `false` and both
   * fire the PUT. A ref is written synchronously and is the only thing that
   * can stop the second.
   */
  const savingRef = useRef(false);

  /* Avatar + cover banner */
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);

  /* Password */
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showCur, setShowCur] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConf, setShowConf] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  /* MFA */
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; qrUrl: string } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disableMfaOpen, setDisableMfaOpen] = useState(false);
  const [disableMfaPw, setDisableMfaPw] = useState('');
  const [disableMfaError, setDisableMfaError] = useState<string | null>(null);
  const [signOutAllOpen, setSignOutAllOpen] = useState(false);

  /* Re-authentication for changing the sign-in email (server requires it) */
  const [reauthOpen, setReauthOpen] = useState(false);
  const [reauthPw, setReauthPw] = useState('');
  const [reauthError, setReauthError] = useState<string | null>(null);
  const [signingOutAll, setSigningOutAll] = useState(false);

  const strength = useMemo(() => pwStrength(newPw), [newPw]);
  const pwMatch = confirmPw.length > 0 && newPw === confirmPw;
  const pwMismatch = confirmPw.length > 0 && newPw !== confirmPw;

  const eyeBtn = (show: boolean, toggle: () => void, label: string) => (
    <button type="button" onClick={toggle} aria-label={label}
      className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:opacity-70">
      {show
        ? <EyeOff size={13} style={{ color: 'var(--text-disabled)' }} />
        : <Eye size={13} style={{ color: 'var(--text-disabled)' }} />}
    </button>
  );

  /* ── Load everything ── */
  const loadProfile = useCallback(() => {
    setPageLoading(true);
    setPageError(null);
    api.profile.me()
      // hydrate() sets `me` as well as the form fields and the dirty baseline,
      // so they can never drift apart.
      .then(hydrate)
      .catch(err => setPageError(errorMessage(err, 'Could not load profile')))
      .finally(() => setPageLoading(false));
    api.profile.notifications.get().then(setNotifications).catch(() => {});
    api.profile.preferences.get().then(setPreferences).catch(() => {});
  }, [hydrate]);

  const fetchActivity = useCallback(async () => {
    setActivityLoading(true);
    try {
      const [feed, devices, sessions] = await Promise.all([
        api.activity.list({ limit: 8 }),
        api.activity.devices(),
        api.activity.sessions(),
      ]);
      setActivityItems(feed?.events ?? []);
      setActivityTotal(feed?.total ?? 0);
      setDevice(Array.isArray(devices) && devices.length > 0 ? devices[0] : null);
      setSession(Array.isArray(sessions) && sessions.length > 0 ? sessions[0] : null);
    } catch {
      setActivityItems([]);
      setActivityTotal(0);
      setDevice(null);
      setSession(null);
    } finally {
      setActivityLoading(false);
    }
  }, []);

  useEffect(() => { loadProfile(); fetchActivity(); }, [loadProfile, fetchActivity]);

  /* ── Save personal info ── */
  /*
   * `currentPassword` is passed only from the re-authentication dialog. The
   * email is the account's sign-in identity, so the server refuses to change
   * it without the current password; an unchanged email (resent on every
   * save) needs none.
   */
  const handleSave = async (currentPassword?: string) => {
    if (savingRef.current) return;

    /*
     * Validate the whole draft before anything is sent.
     *
     * The server validates all of this properly, and on the first problem it
     * refuses the ENTIRE save with one sentence naming a positional index —
     * "Education 2 has an invalid year". That sentence arrived in a bar at the
     * bottom of a page several screens long, with nothing highlighted and no
     * way to tell which row was meant, while twenty correct fields went
     * nowhere. Checking here puts the message on the input that caused it, and
     * on the tab that input is on.
     */
    const issues = profileIssues({
      designation, bio, philosophy, trainingStyle,
      certifications, previousGyms, education, achievements, workingHours, languages,
    });
    if (issues.length > 0) {
      setFieldIssues(issueMap(issues));
      // Every field this schema covers lives on the Credentials tab. An error
      // on a panel the user cannot see is the same as no error at all.
      setTab('credentials');
      setSaveMsg({ type: 'error', text: issueSummary(issues) });
      return;
    }
    setFieldIssues({});

    const emailChanged = normaliseEmail(email) !== normaliseEmail(originalRef.current.email);
    if (emailChanged && !currentPassword) {
      setReauthPw('');
      setReauthError(null);
      setReauthOpen(true);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setSaveMsg(null);
    try {
      const row = await api.profile.updateMe({
        name, email, phone, location, bio,
        ...(emailChanged ? { currentPassword } : {}),
        job_title: jobTitle,
        philosophy, training_style: trainingStyle, designation,
        languages, coaching_modes: coachingModes,
        previous_gyms: previousGyms, working_hours: workingHours,
        education, achievements,
        // '' clears the date; the server distinguishes that from omitting it.
        experience_since: experienceSince || '',
        specialisations,
        // status/daysLeft are the server's to compute — sending them back
        // would let a stale browser assert a certificate is still valid.
        certifications: certifications.map(({ id, name: n, issuer, issued_on, expires_on, credential_id }) => ({
          id, name: n, issuer, issued_on, expires_on, credential_id,
        })),
      });
      hydrate(row);
      // The shell (top bar, sidebar) reads name and email from the session user.
      updateUser({ name: row.name, email: row.email });
      setReauthOpen(false);
      setReauthPw('');
      if (emailChanged) {
        toast.success('Sign-in email changed. A notice was sent to your previous address.');
      }
      setSaveMsg({ type: 'success', text: 'All changes saved' });
      setTimeout(() => setSaveMsg(null), 3000);
    } catch (err: unknown) {
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === 'REAUTH_REQUIRED' || code === 'REAUTH_FAILED' || code === 'REAUTH_RATE_LIMITED') {
        // Keep the user in the dialog, where the password they need to fix is.
        setReauthError(errorMessage(err, 'Could not verify your password'));
        setReauthOpen(true);
        return;
      }
      setReauthOpen(false);
      const msg = errorMessage(err, 'Failed to save');
      setSaveMsg({ type: 'error', text: msg });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    const o = originalRef.current;
    setName(o.name); setEmail(o.email); setPhone(o.phone); setLocation(o.location); setBio(o.bio);
    setJobTitle(o.jobTitle); setExperienceSince(o.experienceSince);
    setPhilosophy(o.philosophy); setTrainingStyle(o.trainingStyle); setDesignation(o.designation);
    setLanguages(JSON.parse(o.languages));
    setCoachingModes(JSON.parse(o.coachingModes));
    setPreviousGyms(JSON.parse(o.previousGyms));
    setWorkingHours(JSON.parse(o.workingHours));
    setEducation(JSON.parse(o.education));
    setAchievements(JSON.parse(o.achievements));
    setSpecialisations(JSON.parse(o.specialisations));
    setCertifications(JSON.parse(o.certifications));
    setSaveMsg(null);
    setFieldIssues({});
  };

  /**
   * Re-read the profile for its DERIVED fields only.
   *
   * An upload or a portfolio change moves the completion score, and the score
   * is the server's to compute. Merging the whole row back in would be a
   * hydrate() in disguise: it would overwrite whatever is half-typed in the
   * form and reset the dirty baseline underneath the Save bar. So only the
   * fields no input is bound to are taken.
   */
  const refreshDerived = useCallback(async () => {
    try {
      const row = await api.profile.me();
      setMe(prev => (prev ? {
        ...prev,
        completion: row.completion,
        portfolioCount: row.portfolioCount,
        avatarUrl: row.avatarUrl,
        coverUrl: row.coverUrl,
      } : row));
    } catch {
      // A stale ring is not worth an error toast on top of whichever one the
      // action that triggered this already showed.
    }
  }, []);

  /* ── Avatar upload ── */
  const handleAvatarFile = async (file: File) => {
    // The guard this replaces tested `file.type` against a regex, and
    // `File.type` is derived by the browser from the EXTENSION — so renaming
    // anything to `me.png` passed it. Two of them, with two different size
    // limits and two different wordings for the same refusal. Both now read
    // the leading bytes against the shared avatar rules, which also catch a
    // file that carries a correct signature and still does not decode.
    const check = await checkFile(file, AVATAR_RULES);
    if (!check.ok) { toast.error(check.message); return; }
    setAvatarUploading(true);
    try {
      const { avatarUrl } = await api.profile.uploadAvatar(file);
      setMe(prev => prev ? { ...prev, avatarUrl } : prev);
      // The top bar and sidebar read the session, so they change now.
      updateUser({ avatar_url: avatarUrl });
      toast.success('Profile photo updated');
      refreshDerived();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to upload photo'));
    } finally {
      setAvatarUploading(false);
    }
  };

  /* ── Cover banner ── */
  const handleCoverFile = async (file: File) => {
    // GALLERY rather than AVATAR: a banner is wide, an animated GIF is a
    // legitimate choice for one, and the minimum dimension that keeps an
    // avatar from rendering blurred is not the one a banner needs.
    const check = await checkFile(file, GALLERY_RULES);
    if (!check.ok) { toast.error(check.message); return; }
    setCoverBusy(true);
    try {
      const { coverUrl } = await api.profile.uploadCover(file);
      setMe(prev => prev ? { ...prev, coverUrl } : prev);
      toast.success('Cover banner updated');
      refreshDerived();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to upload banner'));
    } finally {
      setCoverBusy(false);
    }
  };

  const handleCoverRemove = async () => {
    setCoverBusy(true);
    try {
      await api.profile.removeCover();
      setMe(prev => prev ? { ...prev, coverUrl: null } : prev);
      toast.success('Cover banner removed');
      refreshDerived();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to remove banner'));
    } finally {
      setCoverBusy(false);
    }
  };

  /* ── Studio logo (the trainer's studio) ── */
  const handleLogoFile = async (file: File) => {
    const check = await checkFile(file, LOGO_RULES);
    if (!check.ok) { toast.error(check.message); return; }
    setLogoBusy(true);
    try {
      const { logoUrl } = await api.profile.uploadStudioLogo(file);
      updateUser({ organization_logo_url: logoUrl });
      toast.success('Studio logo updated');
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to upload logo'));
    } finally {
      setLogoBusy(false);
    }
  };

  const handleLogoRemove = async () => {
    setLogoBusy(true);
    try {
      await api.profile.removeStudioLogo();
      updateUser({ organization_logo_url: null });
      toast.success('Studio logo removed');
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to remove logo'));
    } finally {
      setLogoBusy(false);
    }
  };

  /* ── Change password ── */
  const handleChangePw = async () => {
    setChangingPw(true);
    setPwMsg(null);
    try {
      await api.auth.changePassword(currentPw, newPw);
      setPwMsg({ type: 'success', text: 'Password updated successfully' });
      setCurrentPw(''); setNewPw(''); setConfirmPw('');
    } catch (err: unknown) {
      setPwMsg({ type: 'error', text: errorMessage(err, 'Failed to change password') });
    } finally {
      setChangingPw(false);
    }
  };

  /* ── MFA ── */
  const startMfaSetup = async () => {
    setMfaBusy(true);
    try {
      const res = await api.profile.mfa.setup();
      setMfaSetup(res);
      setMfaCode('');
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to start two-factor setup'));
    } finally {
      setMfaBusy(false);
    }
  };

  const verifyMfa = async () => {
    if (mfaCode.length !== 6) return;
    setMfaBusy(true);
    try {
      const res = await api.profile.mfa.verify(mfaCode);
      setRecoveryCodes(res.recoveryCodes);
      setMfaSetup(null);
      setMfaCode('');
      setMe(prev => prev ? { ...prev, mfaEnabled: true } : prev);
      toast.success('Two-factor authentication enabled');
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Invalid code — please try again'));
    } finally {
      setMfaBusy(false);
    }
  };

  const disableMfa = async () => {
    if (!disableMfaPw) return;
    setMfaBusy(true);
    setDisableMfaError(null);
    try {
      await api.profile.mfa.disable(disableMfaPw);
      setMe(prev => prev ? { ...prev, mfaEnabled: false } : prev);
      setDisableMfaOpen(false);
      setDisableMfaPw('');
      toast.success('Two-factor authentication disabled');
    } catch (err: unknown) {
      setDisableMfaError(errorMessage(err, 'Failed to disable two-factor authentication'));
    } finally {
      setMfaBusy(false);
    }
  };

  const mfaQrSvg = useMemo(() => {
    if (!mfaSetup) return '';
    const qr = qrcode(0, 'M');
    qr.addData(mfaSetup.qrUrl);
    qr.make();
    return qr.createSvgTag({ scalable: true });
  }, [mfaSetup]);

  /* ── Notifications (write-through) ── */
  const toggleNotification = async (key: keyof NotificationPreferences, value: boolean) => {
    if (!notifications) return;
    const next = { ...notifications, [key]: value };
    setNotifications(next);
    try {
      await api.profile.notifications.update(next);
    } catch (err: unknown) {
      setNotifications(notifications);
      toast.error(errorMessage(err, 'Failed to save notification preference'));
    }
  };

  const setFrequency = async (value: string) => {
    if (!notifications) return;
    const next = { ...notifications, frequency: value };
    setNotifications(next);
    try {
      await api.profile.notifications.update(next);
    } catch (err: unknown) {
      setNotifications(notifications);
      toast.error(errorMessage(err, 'Failed to save notification frequency'));
    }
  };

  const { setTheme } = useTheme();

  /* ── Preferences (write-through) ── */
  // Goes through ThemeProvider, like the header toggle does.
  //
  // This used to hand-roll the same side effects against localStorage
  // ['619-theme'] — mirroring AppShell, which was itself the wrong half of the
  // split. Two keys ('619-theme' here and in AppShell, 'theme' in
  // ThemeProvider and the pre-paint script) meant this control changed the
  // page but not the context, and the next page load fell back to the system
  // preference and discarded the choice. One writer now.
  //
  // 'system' still resolves here rather than in the provider: the provider's
  // Theme type is the RESOLVED value, and what the user picked is already
  // persisted server-side in `preferences.theme`.
  const applyThemeLive = (theme: 'light' | 'dark' | 'system') => {
    const resolved = theme === 'system'
      ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : theme;
    setTheme(resolved);
  };

  const setPreference = async <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => {
    if (!preferences) return;
    const next = { ...preferences, [key]: value };
    setPreferences(next);
    if (key === 'theme') applyThemeLive(value as 'light' | 'dark' | 'system');
    try {
      await api.profile.preferences.update(next);
    } catch (err: unknown) {
      setPreferences(preferences);
      toast.error(errorMessage(err, 'Failed to save preference'));
    }
  };

  /* ── Sign out everywhere ── */
  const handleSignOutAll = async () => {
    setSigningOutAll(true);
    try {
      await api.profile.revokeAllSessions();
      toast.success('Signed out of all devices');
      logout();
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Failed to sign out everywhere'));
      setSigningOutAll(false);
    }
  };

  if (pageLoading) return <Guard><ProfileSkeleton /></Guard>;

  if (pageError) {
    return (
      <Guard>
        <div className="flex min-h-[60vh] items-center justify-center">
          <GlassCard className="p-10 text-center max-w-sm mx-4">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: 'var(--danger-bg)' }}>
              <AlertTriangle size={24} style={{ color: 'var(--danger-text)' }} />
            </div>
            <p className="text-[16px] font-[760]" style={{ color: 'var(--text-primary)' }}>Failed to load profile</p>
            <p className="mt-1 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>{pageError}</p>
            <button
              onClick={loadProfile}
              className="mt-6 flex items-center gap-2 rounded-xl px-5 py-2.5 text-[13px] font-[700] text-white mx-auto"
              style={{ background: 'var(--gradient-brand)', boxShadow: 'var(--shadow-brand)' }}
            >
              <RefreshCw size={13} /> Retry
            </button>
          </GlassCard>
        </div>
      </Guard>
    );
  }

  const displayName = me?.name || 'User';
  const roleLabel = me?.role ? me.role.charAt(0).toUpperCase() + me.role.slice(1) : '—';

  return (
    <Guard>
      {/* No page-level background: .shell-main (globals.css) already paints
          the canvas with --bg-canvas. A --bg-subtle panel on top of it read
          as a grey block inset from the page edges. The banded sections
          below keep their own backgrounds and inner padding — those are
          deliberate bands, not a page wrapper. */}
      {/* A compact title row returns here for two reasons: the page needs an
          h1, and "Preview as member" belongs where the public profile starts.
          The old bordered breadcrumb band stays gone. .shell-main's own
          padding stays, because it is the same small gap every other hero in
          the app sits below. */}
      <div>

        {/* ── MAIN ── */}
        {/* The bottom padding clears the fixed mobile bottom nav AND the
            floating save bar above it — without it the last card sat under
            both with no way to scroll further. Matches the pattern the
            dashboard and Leads pages already use. */}
        <div className="mx-auto max-w-screen-xl pb-[calc(var(--bottom-nav-h,4rem)+env(safe-area-inset-bottom,0px)+5.5rem)] lg:pb-10">

          {/* ── TITLE + PREVIEW ── */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-[22px] font-[880] tracking-[-0.03em]" style={{ color: 'var(--text-primary)' }}>
                My Profile
              </h1>
              <p className="mt-0.5 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                What members see, and how your account works.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl px-4 text-[12.5px] font-[720] transition-colors hover:bg-[var(--bg-hover)]"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
            >
              <Eye size={14} style={{ color: 'var(--brand)' }} />
              <span className="hidden sm:inline">Preview as member</span>
              <span className="sm:hidden">Preview</span>
            </button>
          </div>

          {/* ── HERO ── */}
          {/* Reads `me`, not the form state: this is who the server says you
              are, and it must not change while somebody is typing a new name
              into a field they have not saved yet. */}
          {me && (
            <FadeUp>
              <ProfileHero
                me={me}
                organizationName={user?.organization_name}
                founderNumber={founderNumber}
                resolveUrl={(p) => `${apiBase()}${p}`}
                roleLabel={roleLabel}
                memberSince={fmtDate(me.createdAt)}
                avatarUploading={avatarUploading}
                coverBusy={coverBusy}
                onPickAvatar={handleAvatarFile}
                onPickCover={handleCoverFile}
                onRemoveCover={handleCoverRemove}
                studioLogo={isTrainer ? {
                  url: user?.organization_logo_url ?? null,
                  busy: logoBusy,
                  onPick: handleLogoFile,
                  onRemove: handleLogoRemove,
                } : undefined}
              />
            </FadeUp>
          )}

          {/* ── QUICK STATS ── */}
          <FadeUp delay={0.06}>
            <div className="mb-7 overflow-x-auto pb-2 -mx-1 px-1" style={{ scrollbarWidth: 'none' }}>
              <div className="flex gap-3" style={{ minWidth: 'max-content' }}>
                {[
                  { icon: <Calendar size={17} />, label: 'Member since', value: fmtDate(me?.createdAt), tone: 'indigo' as const },
                  // Login only challenges super_admin for a second factor; for
                  // any other role this chip reported a setting that did nothing.
                  ...(me?.role === 'super_admin' ? [{ icon: <Shield size={17} />, label: 'Two-factor auth', value: me?.mfaEnabled ? 'Enabled' : 'Disabled', tone: (me?.mfaEnabled ? 'mint' : 'gold') as ToneName }] : []),
                  { icon: <ShieldCheck size={17} />, label: 'Role', value: roleLabel, tone: 'berry' as const },
                  { icon: <History size={17} />, label: 'All-time actions', value: String(activityTotal), tone: 'sunset' as const },
                  ...(me ? [{ icon: <Award size={17} />, label: 'Certifications', value: String(me.credentialSummary.total - me.credentialSummary.expired), tone: 'lime' as const }] : []),
                ].map((s, i) => (
                  <FadeUp key={s.label} delay={0.04 * i}>
                    <StatChip {...s} />
                  </FadeUp>
                ))}
              </div>
            </div>
          </FadeUp>

          {/* ── TABS ── */}
          {/* Sticky, wrapped, and grouped. The old strip was a horizontal
              scroller with a hidden scrollbar: on a phone the last three tabs
              were off-screen with no cue. Two rows of three fit every width;
              the active tab is solid brand, not a per-tab gradient. */}
          <div className="below-topbar sticky z-30 mb-7" style={{ background: 'var(--bg-canvas)', paddingBottom: 8 }}>
            <div
              role="tablist"
              aria-label="My Profile and Settings"
              aria-orientation="horizontal"
              className="flex flex-col gap-1.5 rounded-[20px] p-1.5 sm:flex-row sm:items-center"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: '0 2px 12px rgb(var(--rgb-gray-900) / 0.05)' }}
            >
              {(['profile', 'settings'] as const).map((group) => (
                <React.Fragment key={group}>
                  {group === 'settings' && (
                    <>
                      <p aria-hidden className="px-1 pt-1 text-[12px] font-[760] uppercase tracking-[0.12em] sm:hidden" style={{ color: 'var(--text-disabled)' }}>
                        Settings
                      </p>
                      <span aria-hidden className="mx-1 hidden w-px self-stretch sm:block" style={{ background: 'var(--border)' }} />
                    </>
                  )}
                  <div role="presentation" className="grid flex-1 grid-cols-3 gap-1 sm:flex">
                    {tabs.filter((t) => t.group === group).map((t) => {
                      const on = tab === t.id;
                      return (
                        <button
                          key={t.id}
                          id={`profile-tab-${t.id}`}
                          role="tab"
                          aria-selected={on}
                          aria-controls="profile-tabpanel"
                          tabIndex={on ? 0 : -1}
                          onClick={() => selectTab(t.id)}
                          onKeyDown={(e) => onTabKeyDown(e, t.id)}
                          className="relative flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[14px] px-2 text-[12px] font-[720] transition-colors sm:flex-none sm:gap-2 sm:px-3.5 sm:text-[12.5px]"
                          style={{ color: on ? '#fff' : 'var(--text-secondary)' }}
                        >
                          {on && (
                            <m.span layoutId="profile-tab-pill" aria-hidden
                              className="absolute inset-0 rounded-[14px]"
                              transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                              style={{ background: 'var(--brand)', boxShadow: '0 8px 18px -8px rgb(var(--rgb-brand) / 0.45)' }} />
                          )}
                          <span className="relative grid h-5 w-5 place-items-center rounded-[7px]"
                            style={on ? undefined : { background: 'var(--brand-soft)', color: 'var(--brand)' }}>
                            {React.cloneElement(t.icon, { size: on ? 14 : 12 })}
                          </span>
                          <span className="relative">{t.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* ── TAB CONTENT ── */}
          <div id="profile-tabpanel" role="tabpanel" aria-labelledby={`profile-tab-${tab}`} tabIndex={0}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] focus-visible:ring-offset-2">
          <AnimatePresence mode="wait">

            {/* ═══ OVERVIEW ═══ */}
            {tab === 'overview' && (
              <m.div key="overview" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="grid grid-cols-1 gap-6 lg:grid-cols-2">

                {/* Leads the tab: it is the one thing on this page that says
                    what to do next, and it is useless below the fold.
                    lg:col-span-2 because the checklist reads as a list, not
                    as a column beside another card. */}
                {me?.completion && (
                  <GlassCard className="p-6 lg:col-span-2" glow tone="sunset">
                    <SectionHeader tone="sunset"
                      icon={<BadgeCheck size={15} />}
                      title="Profile completion"
                    />
                    <CompletionPanel completion={me.completion} onGoToTab={setTab} />
                  </GlassCard>
                )}

                {/* Personal Information */}
                <FadeUp>
                  <GlassCard className="p-6" tone="indigo">
                    <SectionHeader tone="indigo" icon={<User size={15} />} title="Personal Information" />
                    <div className="flex flex-col gap-3">
                      <FloatInput tone="brand" upperLifted label="Full Name" value={name} onChange={setName} required />
                      <FloatInput tone="brand" upperLifted label="Email Address" type="email" value={email} onChange={setEmail} required />
                      <FloatInput tone="brand" upperLifted label="Phone Number" value={phone} onChange={setPhone} />
                      <FloatInput tone="brand" upperLifted label="Location" value={location} onChange={setLocation} />
                      {/* One editor for the bio, on Credentials. A second
                          textarea here looked like a second source of truth. */}
                      <div className="rounded-xl px-3.5 py-3" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[12px] font-[760] uppercase tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>About you</p>
                          <button type="button" onClick={() => selectTab('credentials')}
                            className="inline-flex min-h-[24px] items-center text-[12px] font-[700]"
                            style={{ color: 'var(--brand)' }}>
                            Edit
                          </button>
                        </div>
                        <p className="mt-1 line-clamp-3 text-[12.5px] leading-relaxed"
                          style={{ color: bio ? 'var(--text-secondary)' : 'var(--text-disabled)' }}>
                          {bio || 'Add a bio on the Credentials tab so members know how you coach.'}
                        </p>
                      </div>
                    </div>
                  </GlassCard>
                </FadeUp>

                <FadeUp>
                  <GlassCard className="p-6" tone="mint">
                    <SectionHeader tone="mint" icon={<Building2 size={15} />} title="Studio details" />
                    <StudioDetailsCard />
                  </GlassCard>
                </FadeUp>

                {/* Activity Timeline */}
                <FadeUp delay={0.05}>
                  <GlassCard className="p-6" tone="violet">
                    <SectionHeader tone="violet" icon={<History size={15} />} title="Activity Timeline" />
                    {activityLoading ? (
                      <div className="flex items-center justify-center py-10">
                        <Loader2 size={18} className="animate-spin" style={{ color: 'var(--text-disabled)' }} />
                      </div>
                    ) : activityItems.length === 0 ? (
                      <p className="py-6 text-center text-[12.5px]" style={{ color: 'var(--text-disabled)' }}>No recent activity recorded</p>
                    ) : (
                      <div className="relative pl-5">
                        <div className="absolute left-[9px] top-2 bottom-2 w-px"
                          style={{ background: `linear-gradient(to bottom, ${tones.violet.glow}, transparent)` }} />
                        <div className="flex flex-col gap-4">
                          {activityItems.map((item, i) => {
                            const ico = activityIcon(item.category);
                            return (
                              <m.div key={item.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: i * 0.06, duration: 0.35 }} className="relative flex items-start gap-3">
                                <div className="absolute -left-[22px] flex h-5 w-5 items-center justify-center rounded-full text-white"
                                  style={{ background: gradient(tones[ico.tone]), boxShadow: `0 0 0 3px var(--bg-card)`, top: 0 }}>
                                  {ico.icon}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-[12.5px] font-[660]" style={{ color: 'var(--text-primary)' }}>
                                    {ACTIVITY_LABELS[item.type] ?? item.description}
                                  </p>
                                  {item.ip && (
                                    <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>IP {item.ip}</p>
                                  )}
                                </div>
                                <span className="shrink-0 whitespace-nowrap text-[12px] font-[500]" style={{ color: 'var(--text-muted)', paddingTop: 2 }}>
                                  {timeAgo(item.createdAt)}
                                </span>
                              </m.div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </GlassCard>
                </FadeUp>

                {/* Current Session */}
                <FadeUp delay={0.08}>
                  <GlassCard className="p-6 lg:col-span-2" tone="sky">
                    <SectionHeader tone="sky" icon={<Wifi size={15} />} title="Current Session" />
                    {!device || !session ? (
                      <p className="text-[12.5px]" style={{ color: 'var(--text-disabled)' }}>Session info unavailable.</p>
                    ) : (
                      <div className="flex flex-col gap-4">
                        <div className="flex items-center gap-3 rounded-2xl p-4"
                          style={{ background: tones.sky.wash, border: `1px solid ${tones.sky.glow}` }}>
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px]"
                            style={{ background: gradient(tones.sky), boxShadow: `0 8px 18px -8px ${tones.sky.glow}` }}>
                            {deviceIcon(device.type, 18, '#fff')}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-[13px] font-[660]" style={{ color: 'var(--text-primary)' }}>{device.name}</p>
                              <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-[760] uppercase"
                                style={{ background: 'var(--success-bg)', color: 'var(--success-text)' }}>
                                <Wifi size={7} /> This device
                              </span>
                            </div>
                            <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                              {device.ip} · {device.location} · Signed in {timeAgo(session.createdAt)}
                            </p>
                          </div>
                        </div>
                        <div className="rounded-2xl p-4" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                          <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                            Only the device you&apos;re on now is tracked. To end every login, use Sign out
                            everywhere in the Security tab.
                          </p>
                        </div>
                      </div>
                    )}
                  </GlassCard>
                </FadeUp>

              </m.div>
            )}

            {/* ═══ SECURITY ═══ */}
            {/* ═══ CREDENTIALS ═══ */}
            {tab === 'credentials' && (
              <m.div key="credentials" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col gap-6">

                {/* The banner exists because a lapsed certificate is an
                    insurance problem, not an admin one. It leads the tab
                    rather than sitting under the list — the whole reason
                    expiry dates are stored per certificate instead of as one
                    block of text is to be able to say this sentence. */}
                {me && (me.credentialSummary.expired > 0 || me.credentialSummary.expiring > 0) && (
                  <div className="rounded-2xl p-4"
                    style={{
                      background: me.credentialSummary.expired > 0 ? 'var(--danger-bg)' : 'var(--warning-bg)',
                      border: `1px solid ${me.credentialSummary.expired > 0 ? 'var(--danger-border)' : 'var(--warning-border)'}`,
                    }}>
                    <p className="flex items-start gap-2.5 text-[12.5px] font-[620] leading-relaxed"
                      style={{ color: me.credentialSummary.expired > 0 ? 'var(--danger-text)' : 'var(--warning-text)' }}>
                      <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                      <span>
                        {me.credentialSummary.expired > 0 && (
                          <><strong>{me.credentialSummary.expired}</strong> certification{me.credentialSummary.expired === 1 ? ' has' : 's have'} expired. </>
                        )}
                        {me.credentialSummary.expiring > 0 && (
                          <><strong>{me.credentialSummary.expiring}</strong> expire{me.credentialSummary.expiring === 1 ? 's' : ''} within 60 days. </>
                        )}
                        Renew before taking sessions against them.
                      </span>
                    </p>
                  </div>
                )}

                <GlassCard className="p-6" glow tone="sunset">
                  <SectionHeader tone="sunset"
                    icon={<Briefcase size={15} />}
                    title="Professional profile"
                  />
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <FloatInput tone="brand" upperLifted label="Job title" value={jobTitle} onChange={setJobTitle} />
                      <p className="mt-1.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                        Used when no designation is set.
                      </p>
                    </div>
                    <div>
                      <FormField label="Coaching since">
                        <TextInput
                          type="date" value={experienceSince}
                          onChange={(e) => setExperienceSince(e.target.value)}
                          className="rounded-xl px-3.5 py-3 text-[13px] font-[560]"
                          style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
                        />
                      </FormField>
                      {/* A date is stored and the duration derived, so this
                          never silently goes stale the way a typed "8 years"
                          would. */}
                      <p className="mt-1.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                        {me?.yearsExperience != null
                          ? `${me.yearsExperience} year${me.yearsExperience === 1 ? '' : 's'} of experience`
                          : 'Set a date and the years keep themselves current'}
                      </p>
                    </div>
                  </div>
                </GlassCard>

                <GlassCard className="p-6" tone="berry">
                  <SectionHeader tone="berry"
                    icon={<User size={15} />}
                    title="About"
                  />
                  <AboutSection
                    bio={bio} philosophy={philosophy} trainingStyle={trainingStyle} languages={languages}
                    set={(patch) => {
                      if (patch.bio !== undefined) setBio(patch.bio);
                      if (patch.philosophy !== undefined) setPhilosophy(patch.philosophy);
                      if (patch.trainingStyle !== undefined) setTrainingStyle(patch.trainingStyle);
                      if (patch.languages !== undefined) setLanguages(patch.languages);
                    }}
                  />
                </GlassCard>

                <GlassCard className="p-6" tone="indigo">
                  <SectionHeader tone="indigo"
                    icon={<Briefcase size={15} />}
                    title="Professional information"
                  />
                  <ProfessionalSection
                    issues={fieldIssues}
                    designation={designation} coachingModes={coachingModes} previousGyms={previousGyms}
                    set={(patch) => {
                      if (patch.designation !== undefined) setDesignation(patch.designation);
                      if (patch.coachingModes !== undefined) setCoachingModes(patch.coachingModes);
                      if (patch.previousGyms !== undefined) setPreviousGyms(patch.previousGyms);
                    }}
                  />
                </GlassCard>

                <GlassCard className="p-6" tone="mint">
                  <SectionHeader tone="mint"
                    icon={<Calendar size={15} />}
                    title="Availability"
                    subtitle="Split shifts are supported."
                  />
                  <WorkingHoursEditor
                    issues={fieldIssues}
                    value={workingHours} onChange={setWorkingHours}
                    weeklyMinutes={me?.weeklyMinutes ?? 0}
                  />
                </GlassCard>

                <GlassCard className="p-6" tone="rose">
                  <SectionHeader tone="rose"
                    icon={<Dumbbell size={15} />}
                    title="Specialisations"
                  />
                  <SpecialisationEditor value={specialisations} onChange={setSpecialisations} />
                </GlassCard>

                <GlassCard className="p-6" tone="sky">
                  <SectionHeader tone="sky"
                    icon={<GraduationCap size={15} />}
                    title="Education"
                  />
                  <EducationSection value={education} onChange={setEducation} issues={fieldIssues} />
                </GlassCard>

                <GlassCard className="p-6" tone="gold">
                  <SectionHeader tone="gold"
                    icon={<Trophy size={15} />}
                    title="Achievements"
                    subtitle="Newest first"
                  />
                  <AchievementsSection value={achievements} onChange={setAchievements} issues={fieldIssues} />
                </GlassCard>

                <GlassCard className="p-6" tone="lime">
                  <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                    <SectionHeader tone="lime"
                      icon={<Award size={15} />}
                      title="Certifications"
                      subtitle={me && me.credentialSummary.total > 0
                        ? `${me.credentialSummary.total} on file${me.credentialSummary.unknown > 0 ? ` · ${me.credentialSummary.unknown} with no expiry recorded` : ''}`
                        : 'Qualifications, with the dates that matter'}
                    />
                    <button
                      onClick={() => setCertifications((prev) => [...prev, {
                        // Local-only id; the server issues its own on save.
                        id: `new_${Date.now().toString(36)}`,
                        name: '', issuer: '', issued_on: null, expires_on: null, credential_id: '',
                      }])}
                      className="flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-[700] text-white transition-transform hover:scale-[1.03]"
                      style={{ background: gradient(tones.lime), boxShadow: `0 4px 14px ${tones.lime.glow}` }}
                    >
                      <Plus size={13} /> Add
                    </button>
                  </div>

                  {certifications.length === 0 ? (
                    <div className="rounded-2xl px-4 py-10 text-center"
                      style={{ background: 'var(--bg-subtle)', border: '1px dashed var(--border)' }}>
                      <BadgeCheck size={26} className="mx-auto mb-2.5" style={{ color: 'var(--text-disabled)' }} />
                      <p className="text-[13px] font-[680]" style={{ color: 'var(--text-primary)' }}>No certifications yet</p>
                      <p className="mx-auto mt-1 max-w-[380px] text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                        Add your qualifications and expiry dates — you&apos;ll be warned before one lapses.
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {certifications.map((cert, i) => (
                        <CertificateRow
                          key={cert.id}
                          cert={cert}
                          index={i}
                          issues={fieldIssues}
                          saved={me?.certifications.find((x) => x.id === cert.id)}
                          onChange={(next) => setCertifications((prev) => prev.map((x, j) => (j === i ? next : x)))}
                          onRemove={() => setCertifications((prev) => prev.filter((_, j) => j !== i))}
                        />
                      ))}
                    </div>
                  )}
                </GlassCard>
              </m.div>
            )}

            {/* ═══ PORTFOLIO ═══ */}
            {tab === 'portfolio' && (
              <m.div key="portfolio" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}>
                <GlassCard className="p-5 sm:p-6" tone="berry">
                  <SectionHeader tone="berry"
                    icon={<Images size={15} />}
                    title="Portfolio"
                    subtitle="Saved as you go, not on Save"
                  />
                  {/* Nothing here feeds the dirty baseline: every action is
                      its own request, which is why this section owns its
                      state and the rest of the page does not. */}
                  <PortfolioSection
                    resolveUrl={(p) => `${apiBase()}${p}`}
                    onChanged={refreshDerived}
                    notify={{ success: toast.success, error: toast.error }}
                  />
                </GlassCard>
              </m.div>
            )}

            {tab === 'security' && (
              <m.div key="security" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="grid grid-cols-1 gap-6 lg:grid-cols-2">

                {/* Two-Factor Authentication — platform operators only, since
                    that is the only role routes/auth.js challenges for it. */}
                {me?.role === 'super_admin' && (
                <FadeUp>
                  <GlassCard className="p-6" glow tone="mint">
                    <SectionHeader tone="mint" icon={<Fingerprint size={15} />} title="Two-Factor Authentication" subtitle="Authenticator app (TOTP)" />

                    {me?.mfaEnabled ? (
                      <div className="flex flex-col gap-4">
                        <div className="flex items-center gap-2.5 rounded-xl px-4 py-3"
                          style={{ background: 'var(--success-bg)', border: '1px solid var(--success-border)' }}>
                          <ShieldCheck size={14} style={{ color: 'var(--success-text)' }} />
                          <span className="text-[12px] font-[640]" style={{ color: 'var(--success-text)' }}>Active</span>
                        </div>
                        <button onClick={() => setDisableMfaOpen(true)}
                          className="self-start rounded-xl px-4 py-2 text-[12px] font-[700] transition-all"
                          style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', border: '1px solid var(--danger-border)' }}>
                          Disable 2FA
                        </button>
                      </div>
                    ) : mfaSetup ? (
                      <div className="flex flex-col gap-4">
                        <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                          <div className="shrink-0 rounded-2xl p-3" style={{ background: '#fff', width: 168, height: 168 }}
                            dangerouslySetInnerHTML={{ __html: mfaQrSvg }} />
                          <div className="flex-1 space-y-2">
                            <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                              Scan with Google Authenticator, Authy, or any TOTP app. Can&apos;t scan? Enter this code manually:
                            </p>
                            <div className="flex items-center gap-2 rounded-[10px] px-3 py-2" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                              <code className="flex-1 truncate text-[12px] font-[700]" style={{ color: 'var(--text-primary)' }}>{mfaSetup.secret}</code>
                              <button onClick={() => { navigator.clipboard?.writeText(mfaSetup.secret).catch(() => {}); toast.success('Secret copied'); }}
                                className="flex h-6 w-6 items-center justify-center rounded-lg transition-opacity hover:opacity-70">
                                <Copy size={12} style={{ color: 'var(--text-muted)' }} />
                              </button>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-end gap-2">
                          <div className="flex-1">
                            <FloatInput tone="brand" upperLifted label="6-digit code" value={mfaCode} onChange={v => setMfaCode(v.replace(/\D/g, '').slice(0, 6))} />
                          </div>
                          <button onClick={verifyMfa} disabled={mfaCode.length !== 6 || mfaBusy}
                            className="flex items-center gap-2 rounded-xl px-4 py-3 text-[12.5px] font-[720] text-white transition-all"
                            style={{ background: 'var(--gradient-brand)', opacity: (mfaCode.length !== 6 || mfaBusy) ? 0.55 : 1 }}>
                            {mfaBusy ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                            Verify
                          </button>
                        </div>
                        <button onClick={() => setMfaSetup(null)} className="self-start text-[12px] font-[640]" style={{ color: 'var(--text-muted)' }}>
                          Cancel setup
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-4">
                        <div className="flex items-center gap-2.5 rounded-xl px-4 py-3"
                          style={{ background: 'var(--warning-bg)', border: '1px solid var(--warning-border)' }}>
                          <AlertTriangle size={14} style={{ color: 'var(--warning-text)' }} />
                          <span className="text-[12px] font-[640]" style={{ color: 'var(--warning-text)' }}>Not enabled</span>
                        </div>
                        <button onClick={startMfaSetup} disabled={mfaBusy}
                          className="flex items-center justify-center gap-2 self-start rounded-xl px-4 py-2.5 text-[12.5px] font-[720] text-white transition-all"
                          style={{ background: 'var(--gradient-brand)', boxShadow: 'var(--shadow-brand)' }}>
                          {mfaBusy ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
                          Set Up Two-Factor Authentication
                        </button>
                      </div>
                    )}
                  </GlassCard>
                </FadeUp>
                )}

                {/* Login Alerts + Sign out everywhere */}
                <FadeUp delay={0.05}>
                  <GlassCard className="p-6" tone="violet">
                    <SectionHeader tone="violet" icon={<Bell size={15} />} title="Login Security" />
                    <div className="flex flex-col gap-3">
                      <SettingRow label="Login Alerts" description="Email me on new sign-ins" accent>
                        <Toggle
                          label="Login alerts by email"
                          enabled={!!notifications?.email_logins}
                          disabled={!notifications}
                          onChange={v => toggleNotification('email_logins', v)}
                        />
                      </SettingRow>
                      <div className="flex items-center justify-between gap-4 rounded-2xl p-4"
                        style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)' }}>
                        <div>
                          <p className="text-[13px] font-[660]" style={{ color: 'var(--text-primary)' }}>Sign out everywhere</p>
                          <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>Invalidates every active login, including this one</p>
                        </div>
                        <button onClick={() => setSignOutAllOpen(true)}
                          className="shrink-0 rounded-xl px-3 py-1.5 text-[12px] font-[700] transition-all"
                          style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', border: '1px solid var(--danger-border)' }}>
                          Sign out all
                        </button>
                      </div>
                      <Link href="/settings/passkeys"
                        className="flex items-center justify-between gap-4 rounded-2xl p-4 transition-colors hover:bg-[var(--bg-hover)]"
                        style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                        <span>
                          <span className="block text-[13px] font-[660]" style={{ color: 'var(--text-primary)' }}>Passkeys &amp; Face ID</span>
                          <span className="block text-[12px]" style={{ color: 'var(--text-muted)' }}>Sign in without a password on this device</span>
                        </span>
                        <ChevronRight size={15} aria-hidden style={{ color: 'var(--text-muted)' }} />
                      </Link>
                    </div>
                  </GlassCard>
                </FadeUp>

                {/* Change Password */}
                <FadeUp delay={0.08}>
                  <GlassCard className="p-6 lg:col-span-2" tone="rose">
                    <SectionHeader tone="rose" icon={<Lock size={15} />} title="Change Password" />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="flex flex-col gap-3">
                        <FloatInput tone="brand" upperLifted label="Current Password" type={showCur ? 'text' : 'password'} value={currentPw} onChange={setCurrentPw}
                          suffix={eyeBtn(showCur, () => setShowCur(v => !v), showCur ? 'Hide current password' : 'Show current password')} required />
                        <FloatInput tone="brand" upperLifted label="New Password" type={showNew ? 'text' : 'password'} value={newPw} onChange={setNewPw}
                          suffix={eyeBtn(showNew, () => setShowNew(v => !v), showNew ? 'Hide new password' : 'Show new password')} required />
                        {newPw.length > 0 && (
                          <div>
                            <div className="flex gap-1 mb-1.5">
                              {[1, 2, 3, 4].map(i => (
                                <m.div key={i} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }}
                                  className="h-1.5 flex-1 rounded-full origin-left"
                                  style={{ background: i <= strength.score ? strength.color : 'var(--border-2)' }} />
                              ))}
                            </div>
                            <p className="text-right text-[12px] font-[660]" style={{ color: strength.color }}>{strength.label}</p>
                          </div>
                        )}
                        <FloatInput tone="brand" upperLifted label="Confirm New Password" type={showConf ? 'text' : 'password'} value={confirmPw} onChange={setConfirmPw}
                          suffix={
                            <div className="flex items-center gap-1.5">
                              {pwMatch && <CheckCircle2 size={13} style={{ color: 'var(--success-text)' }} />}
                              {pwMismatch && <XCircle size={13} style={{ color: 'var(--danger-text)' }} />}
                              {eyeBtn(showConf, () => setShowConf(v => !v), showConf ? 'Hide confirm password' : 'Show confirm password')}
                            </div>
                          } />
                        {pwMismatch && <p className="pl-1 text-[12px]" style={{ color: 'var(--danger-text)' }}>Passwords do not match</p>}
                      </div>

                      <div className="flex flex-col justify-between gap-4">
                        <div className="rounded-2xl p-4" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                          <p className="mb-3 text-[12px] font-[760] uppercase tracking-wider" style={{ color: 'var(--text-disabled)' }}>Requirements</p>
                          <div className="space-y-2.5">
                            {[
                              { label: 'At least 8 characters', ok: newPw.length >= 8 },
                              { label: 'Uppercase letter', ok: /[A-Z]/.test(newPw) },
                              { label: 'Number included', ok: /[0-9]/.test(newPw) },
                              { label: 'Special character', ok: /[^A-Za-z0-9]/.test(newPw) },
                            ].map(r => (
                              <div key={r.label} className="flex items-center gap-2.5">
                                <m.div animate={{ scale: r.ok ? 1.1 : 1 }} transition={{ type: 'spring', stiffness: 500 }}>
                                  {r.ok
                                    ? <CheckCircle2 size={13} style={{ color: 'var(--success-text)', flexShrink: 0 }} />
                                    : <AlertTriangle size={13} style={{ color: 'var(--text-disabled)', flexShrink: 0 }} />}
                                </m.div>
                                <span className="text-[12px]" style={{ color: r.ok ? 'var(--text-primary)' : 'var(--text-muted)' }}>{r.label}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {pwMsg && (
                          <div className="flex items-center gap-2 rounded-xl px-4 py-3 text-[12px] font-[620]"
                            style={{
                              background: pwMsg.type === 'success' ? 'var(--success-bg)' : 'var(--danger-bg)',
                              border: pwMsg.type === 'success' ? '1px solid var(--success-border)' : '1px solid var(--danger-border)',
                              color: pwMsg.type === 'success' ? 'var(--success-text)' : 'var(--danger-text)',
                            }}>
                            {pwMsg.type === 'success' ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                            {pwMsg.text}
                          </div>
                        )}

                        <button onClick={handleChangePw} disabled={!currentPw || !newPw || !pwMatch || changingPw}
                          className="flex items-center justify-center gap-2 rounded-xl py-3 text-[13px] font-[720] text-white transition-all"
                          style={{
                            background: 'var(--gradient-brand)',
                            boxShadow: 'var(--shadow-brand)',
                            opacity: (!currentPw || !newPw || !pwMatch || changingPw) ? 0.55 : 1,
                          }}>
                          {changingPw ? <Loader2 size={14} className="animate-spin" /> : <Key size={14} />}
                          {changingPw ? 'Updating…' : 'Update Password'}
                        </button>
                      </div>
                    </div>
                  </GlassCard>
                </FadeUp>
              </m.div>
            )}

            {/* ═══ PREFERENCES ═══ */}
            {tab === 'preferences' && (
              <m.div key="preferences" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="grid grid-cols-1 gap-6 lg:grid-cols-2">

                {/* Theme */}
                <FadeUp>
                  <GlassCard className="p-6" tone="gold">
                    <SectionHeader tone="gold" icon={<Sun size={15} />} title="Appearance" />
                    <div className="grid grid-cols-3 gap-2">
                      {([
                        { id: 'light', label: 'Light', icon: <Sun size={18} />, tone: 'gold' },
                        { id: 'dark', label: 'Dark', icon: <Moon size={18} />, tone: 'indigo' },
                        { id: 'system', label: 'System', icon: <Monitor size={18} />, tone: 'sky' },
                      ] as const).map(opt => {
                        const on = preferences?.theme === opt.id;
                        const t = tones[opt.tone];
                        return (
                          <m.button key={opt.id} whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}
                            onClick={() => setPreference('theme', opt.id)}
                            disabled={!preferences}
                            aria-pressed={on}
                            className="flex flex-col items-center gap-2 rounded-[18px] p-4 text-center transition-all disabled:opacity-50"
                            style={{
                              background: on ? t.wash : 'var(--bg-subtle)',
                              border: on ? `1.5px solid ${t.glow}` : '1px solid var(--border)',
                              boxShadow: on ? `0 10px 22px -14px ${t.glow}` : 'none',
                            }}>
                            <span className="grid h-10 w-10 place-items-center rounded-[12px] text-white"
                              style={{ background: gradient(t), opacity: on ? 1 : 0.8 }}>
                              {opt.icon}
                            </span>
                            <span className="text-[12px] font-[720]" style={{ color: on ? 'var(--text-primary)' : 'var(--text-muted)' }}>{opt.label}</span>
                          </m.button>
                        );
                      })}
                    </div>
                  </GlassCard>
                </FadeUp>

                {/* Locale */}
                <FadeUp delay={0.04}>
                  <GlassCard className="p-6" tone="sky">
                    <SectionHeader tone="sky" icon={<Globe size={15} />} title="Locale" />
                    <div className="flex flex-col gap-2.5">
                      <SettingRow label="Language">
                        <span className="text-[12.5px] font-[660]" style={{ color: 'var(--text-primary)' }}>English (India)</span>
                      </SettingRow>
                      {preferences && (
                        <>
                          <SelectRow label="Timezone" value={preferences.timezone}
                            options={TIMEZONE_OPTIONS} onChange={v => setPreference('timezone', v)} />
                          <SelectRow label="Date Format" value={preferences.dateFormat}
                            options={DATE_FORMAT_OPTIONS} onChange={v => setPreference('dateFormat', v)} />
                          <SettingRow label="Compact Mode" description="Denser spacing across the app">
                            <Toggle label="Compact mode" enabled={preferences.compactMode} onChange={v => setPreference('compactMode', v)} />
                          </SettingRow>
                        </>
                      )}
                    </div>
                  </GlassCard>
                </FadeUp>

                {/* Notifications */}
                <FadeUp delay={0.08}>
                  <GlassCard className="p-6 lg:col-span-2" tone="berry">
                    <SectionHeader tone="berry" icon={<Bell size={15} />} title="Notification Preferences" />
                    {notifications ? (
                      <>
                        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl p-4" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                          <div>
                            <p className="text-[13px] font-[660]" style={{ color: 'var(--text-primary)' }}>Digest Frequency</p>
                            <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>How often batched notifications are sent</p>
                          </div>
                          <div className="flex gap-1.5 rounded-xl p-1" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                            {FREQUENCY_OPTIONS.map(f => (
                              <button key={f.value} onClick={() => setFrequency(f.value)}
                                className="rounded-[9px] px-3 py-1.5 text-[12px] font-[700] transition-all"
                                style={{
                                  background: notifications.frequency === f.value ? gradient(tones.berry) : 'transparent',
                                  color: notifications.frequency === f.value ? '#fff' : 'var(--text-muted)',
                                }}>
                                {f.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {NOTIFICATION_ROWS.map(n => (
                            <SettingRow key={n.key} label={n.label} description={n.description}>
                              <Toggle label={n.label} enabled={notifications[n.key] as boolean} onChange={v => toggleNotification(n.key, v)} />
                            </SettingRow>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center justify-center py-10">
                        <Loader2 size={18} className="animate-spin" style={{ color: 'var(--text-disabled)' }} />
                      </div>
                    )}
                  </GlassCard>
                </FadeUp>
              </m.div>
            )}

          </AnimatePresence>

          {/* Mounted on first visit, then hidden rather than unmounted. The
              panel owns a draft and a staged switch; a tab change must not
              throw them away. */}
          {isTrainer && upiVisited && (
            <div className={tab === 'upi' ? '' : 'hidden'}>
              <UpiSettingsPanel />
            </div>
          )}
          </div>
        </div>

        {/* ── STICKY SAVE BAR ── */}
        {/* Hidden on UPI: that panel owns its own draft and Save button, and
            two stacked save bars would ask the trainer which one commits. */}
        <StickySaveBar
          open={tab !== 'upi' && (isDirty || !!saveMsg)} dirty={isDirty} saving={saving}
          onSave={() => { void handleSave(); }} onDiscard={() => setDiscardOpen(true)} msg={saveMsg}
        />

        {/* ── DISCARD CONFIRM ── */}
        <Dialog open={discardOpen} onOpenChange={setDiscardOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Discard unsaved changes?</DialogTitle>
            </DialogHeader>
            <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              This resets every field on Overview and Credentials to the last saved values. It cannot be undone.
            </p>
            <DialogFooter>
              <button onClick={() => setDiscardOpen(false)}
                className="min-h-[44px] rounded-[10px] px-4 text-[12.5px] font-[700]"
                style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
                Keep editing
              </button>
              <button onClick={() => { handleDiscard(); setDiscardOpen(false); }}
                className="min-h-[44px] rounded-[10px] px-4 text-[12.5px] font-[700] text-white"
                style={{ background: 'var(--danger)' }}>
                Discard changes
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── PREVIEW AS MEMBER ── */}
        <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
          <DialogContent className="max-w-[420px]">
            <DialogHeader>
              <DialogTitle>Preview as member</DialogTitle>
            </DialogHeader>
            <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              Your saved profile. Unsaved edits are not shown.
            </p>
            <div className="overflow-hidden rounded-2xl" style={{ border: '1px solid var(--border)' }}>
              <div className="h-24" style={{ background: gradient(tones.indigo) }} />
              <div className="px-4 pb-4">
                <div className="-mt-8 flex items-end gap-3">
                  {me?.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`${apiBase()}${me.avatarUrl}`} alt="" width={64} height={64} decoding="async"
                      className="h-16 w-16 rounded-full object-cover"
                      style={{ border: '3px solid var(--bg-card)' }} />
                  ) : (
                    <span className="grid h-16 w-16 place-items-center rounded-full text-[22px] font-[880] text-white"
                      style={{ background: gradient(tones.rose), border: '3px solid var(--bg-card)' }}>
                      {initials(me?.name || '')}
                    </span>
                  )}
                  <div className="min-w-0 pb-1">
                    <p className="truncate text-[16px] font-[820]" style={{ color: 'var(--text-primary)' }}>
                      {me?.name || 'Your name'}
                    </p>
                    <p className="truncate text-[12px] font-[640]" style={{ color: 'var(--text-muted)' }}>
                      {me?.designation || me?.jobTitle || 'Personal Trainer'}
                    </p>
                  </div>
                </div>
                {me?.bio && (
                  <p className="mt-3 whitespace-pre-line text-[12.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {me.bio}
                  </p>
                )}
                {(me?.specialisations?.length ?? 0) > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {me!.specialisations.slice(0, 5).map((sp) => (
                      <span key={sp} className="rounded-full px-2.5 py-1 text-[12px] font-[680]"
                        style={{ background: tones.rose.wash, color: tones.rose.ink, border: `1px solid ${tones.rose.glow}` }}>
                        {sp}
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  {me?.location && <span className="inline-flex items-center gap-1"><MapPin size={11} />{me.location}</span>}
                  {user?.organization_name && <span className="inline-flex items-center gap-1"><Briefcase size={11} />{user.organization_name}</span>}
                  {me && me.credentialSummary.total - me.credentialSummary.expired > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <Award size={11} />{me.credentialSummary.total - me.credentialSummary.expired} certifications
                    </span>
                  )}
                </div>
              </div>
            </div>
            <DialogFooter>
              <button onClick={() => setPreviewOpen(false)}
                className="min-h-[44px] rounded-[10px] px-4 text-[12.5px] font-[700] text-white"
                style={{ background: 'var(--brand)' }}>
                Close
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── RECOVERY CODES MODAL ── */}
        <Dialog open={!!recoveryCodes} onOpenChange={(open) => { if (!open) setRecoveryCodes(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Save your recovery codes</DialogTitle>
            </DialogHeader>
            <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              Each code works once. Store them somewhere safe.
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-[12px] p-4" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
              {(recoveryCodes ?? []).map(code => (
                <code key={code} className="text-[12.5px] font-[700] tracking-wider" style={{ color: 'var(--text-primary)' }}>{code}</code>
              ))}
            </div>
            <DialogFooter>
              <button
                onClick={() => { navigator.clipboard?.writeText((recoveryCodes ?? []).join('\n')).catch(() => {}); toast.success('Recovery codes copied'); }}
                className="flex items-center gap-2 rounded-[10px] px-4 py-2 text-[12.5px] font-[700]"
                style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
                <Copy size={13} /> Copy all
              </button>
              <button onClick={() => setRecoveryCodes(null)}
                className="rounded-[10px] px-4 py-2 text-[12.5px] font-[700] text-white"
                style={{ background: 'var(--gradient-brand)' }}>
                Done
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── CONFIRM PASSWORD TO CHANGE SIGN-IN EMAIL ── */}
        <Dialog open={reauthOpen} onOpenChange={(open) => { if (!open && !saving) { setReauthOpen(false); setReauthPw(''); setReauthError(null); } }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirm it&apos;s you</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={(e) => { e.preventDefault(); if (reauthPw) void handleSave(reauthPw); }}
              className="flex flex-col gap-3"
            >
              <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                You&apos;re changing your sign-in email to <strong style={{ color: 'var(--text-primary)' }}>{email.trim()}</strong>.
                Enter your current password to continue. We&apos;ll let your previous address know.
              </p>
              <FloatInput
                tone="brand" upperLifted label="Current Password" type="password"
                value={reauthPw} onChange={(v) => { setReauthPw(v); setReauthError(null); }}
                error={reauthError ?? undefined} required
              />
              <DialogFooter>
                <button type="button" onClick={() => { setReauthOpen(false); setReauthPw(''); setReauthError(null); }} disabled={saving}
                  className="rounded-[10px] px-4 py-2 text-[12.5px] font-[700]"
                  style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
                  Cancel
                </button>
                <button type="submit" disabled={saving || !reauthPw}
                  className="flex items-center gap-2 rounded-[10px] px-4 py-2 text-[12.5px] font-[700] text-white"
                  style={{ background: 'var(--gradient-brand)', opacity: saving || !reauthPw ? 0.6 : 1 }}>
                  {saving ? <Loader2 size={13} className="animate-spin" /> : <Lock size={13} />}
                  Confirm &amp; save
                </button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* ── DISABLE MFA CONFIRM ── */}
        <Dialog open={disableMfaOpen} onOpenChange={(open) => {
          if (!open && !mfaBusy) { setDisableMfaOpen(false); setDisableMfaPw(''); setDisableMfaError(null); }
        }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Disable two-factor authentication?</DialogTitle>
            </DialogHeader>
            <form onSubmit={(e) => { e.preventDefault(); void disableMfa(); }} className="flex flex-col gap-3">
              <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                Your account will only be protected by your password. Enter your current password to confirm.
              </p>
              <FloatInput
                tone="brand" upperLifted label="Current Password" type="password"
                value={disableMfaPw}
                onChange={(v) => { setDisableMfaPw(v); setDisableMfaError(null); }}
                error={disableMfaError ?? undefined} required
              />
              <DialogFooter>
                <button type="button" onClick={() => { setDisableMfaOpen(false); setDisableMfaPw(''); setDisableMfaError(null); }}
                  className="rounded-[10px] px-4 py-2 text-[12.5px] font-[700]"
                  style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
                  Cancel
                </button>
                <button type="submit" disabled={mfaBusy || !disableMfaPw}
                  className="flex items-center gap-2 rounded-[10px] px-4 py-2 text-[12.5px] font-[700] text-white"
                  style={{ background: 'var(--danger)', opacity: (mfaBusy || !disableMfaPw) ? 0.6 : 1 }}>
                  {mfaBusy ? <Loader2 size={13} className="animate-spin" /> : null}
                  Disable 2FA
                </button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* ── SIGN OUT EVERYWHERE CONFIRM ── */}
        <Dialog open={signOutAllOpen} onOpenChange={setSignOutAllOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Sign out of all devices?</DialogTitle>
            </DialogHeader>
            <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              This immediately ends every active login, including this one — you&apos;ll need to sign in again right after.
            </p>
            <DialogFooter>
              <button onClick={() => setSignOutAllOpen(false)}
                className="rounded-[10px] px-4 py-2 text-[12.5px] font-[700]"
                style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
                Cancel
              </button>
              <button onClick={handleSignOutAll} disabled={signingOutAll}
                className="flex items-center gap-2 rounded-[10px] px-4 py-2 text-[12.5px] font-[700] text-white"
                style={{ background: 'var(--danger)', opacity: signingOutAll ? 0.6 : 1 }}>
                {signingOutAll ? <Loader2 size={13} className="animate-spin" /> : <LogOut size={13} />}
                Sign out everywhere
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <style>{`
            @media (prefers-reduced-motion: reduce) {
              *, *::before, *::after { animation-duration:.01ms!important; transition-duration:.01ms!important }
            }
            .overflow-x-auto::-webkit-scrollbar { display: none; }
          `}</style>
      </div>
    </Guard>
  );
}
