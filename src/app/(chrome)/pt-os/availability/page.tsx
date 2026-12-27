'use client';

/**
 * Availability: the trainer's side of client self-booking.
 *
 * Three things live here because they all answer "when can a client take a
 * session": the weekly bookable windows, time off, and the slot settings that
 * turn windows into slots. Publishing a week replaces it wholesale, which is
 * why the whole week is edited in one place and saved with one button.
 *
 * Nothing here computes slots — the server does, on every read — so this page
 * never shows a stale slot list. It shows what it will publish and lets the
 * server refuse a bad week.
 */

import { useState } from 'react';
import Link from 'next/link';
import {
  CalendarClock, Copy, ExternalLink, Loader2, Plus, RefreshCw, Trash2, Bell, Check,
} from 'lucide-react';
import Guard from '@/components/Guard';
import {
  Button, EmptyState, FormField, PageContainer, PageHero, TextInput,
} from '@/components/ui';
import { FormCard, FormSection } from '@/components/ui/form';
import { api } from '@/lib/api';
import type { AvailabilityWindow, BookingSettings, TimeOff, TrainerAvailability } from '@/lib/api';
import { apiBase } from '@/lib/http';
import { useAsync } from '@/lib/use-async';
import { useToast } from '@/lib/toast';
import { errorMessage } from '@/lib/forms/errors';
import { WEEKDAYS, validateWindows } from '@/lib/booking/availability';

type SettingKey =
  | 'slot_minutes' | 'buffer_minutes' | 'min_notice_hours'
  | 'horizon_days' | 'cancel_cutoff_hours';

const SETTING_KEYS: SettingKey[] = [
  'slot_minutes', 'buffer_minutes', 'min_notice_hours',
  'horizon_days', 'cancel_cutoff_hours',
];

// Kept as typed strings, like NumberField: a cleared box must stay empty, not
// become 0. The one conversion happens in saveSettings after validation.
const settingsText = (s: BookingSettings): Record<SettingKey, string> =>
  Object.fromEntries(SETTING_KEYS.map((k) => [k, String(s[k])])) as Record<SettingKey, string>;

export default function AvailabilityPage() {
  return (
    <Guard role="trainer">
      <Inner />
    </Guard>
  );
}

function Inner() {
  const availability = useAsync(() => api.pt.availability().then((r) => r.data), []);

  return (
    <PageContainer>
      <PageHero
        icon={<CalendarClock size={20} color="#fff" />}
        title="Availability"
      />

      {availability.loading ? (
        <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin" /></div>
      ) : availability.error ? (
        <EmptyState
          icon={<CalendarClock size={22} />}
          title="Could not load availability"
          description={errorMessage(availability.error, 'Try again in a moment.')}
        />
      ) : availability.data ? (
        // Mounted only once the week is known, so the editor can seed its
        // state from props without an effect that would clobber typing.
        <Editor data={availability.data} onSaved={availability.refetch} />
      ) : null}
    </PageContainer>
  );
}

function Editor({ data, onSaved }: { data: TrainerAvailability; onSaved: () => Promise<void> }) {
  const { toast } = useToast();
  const [windows, setWindows] = useState<AvailabilityWindow[]>(data.windows);
  const [timeOff, setTimeOff] = useState<TimeOff[]>(data.timeOff);
  const [settings, setSettings] = useState<Record<SettingKey, string>>(
    () => settingsText(data.settings),
  );
  const [token, setToken] = useState<string | null>(data.settings.ics_token);
  const [busy, setBusy] = useState<null | 'week' | 'timeoff' | 'settings' | 'token'>(null);

  const [range, setRange] = useState({ starts_on: '', ends_on: '', reason: '' });

  const feedUrl = token
    ? `${apiBase().replace(/\/+$/, '')}/api/public/calendar/${token}.ics`
    : null;
  const googleUrl = feedUrl
    ? `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(feedUrl.replace(/^https?:/, 'webcal:'))}`
    : null;

  const addWindow = (weekday: number) => setWindows((prev) => [
    ...prev,
    { weekday, start_time: '07:00', end_time: '09:00' },
  ]);

  const patchWindow = (index: number, patch: Partial<AvailabilityWindow>) =>
    setWindows((prev) => prev.map((w, i) => (i === index ? { ...w, ...patch } : w)));

  const removeWindow = (index: number) =>
    setWindows((prev) => prev.filter((_, i) => i !== index));

  async function saveWeek() {
    const problem = validateWindows(windows);
    if (problem) {
      toast.error(problem);
      return;
    }
    setBusy('week');
    try {
      const res = await api.pt.saveAvailability(windows);
      const { warnings } = res.data;
      if (warnings.length > 0) {
        toast.warning(
          `${warnings.length} booked session${warnings.length > 1 ? 's are' : ' is'} outside these hours. `
          + 'They stay booked — move them from Sessions if needed.',
        );
      } else {
        toast.success('Availability saved');
      }
      await onSaved();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save this week.'));
    } finally {
      setBusy(null);
    }
  }

  async function addTimeOff() {
    if (!range.starts_on || !range.ends_on) {
      toast.error('Pick both dates.');
      return;
    }
    if (range.starts_on > range.ends_on) {
      toast.error('The end date must be on or after the start date.');
      return;
    }
    setBusy('timeoff');
    try {
      const res = await api.pt.addTimeOff({
        starts_on: range.starts_on,
        ends_on: range.ends_on,
        ...(range.reason.trim() ? { reason: range.reason.trim() } : {}),
      });
      setTimeOff((prev) => [...prev, res.data]);
      setRange({ starts_on: '', ends_on: '', reason: '' });
      toast.success('Time off added');
    } catch (err) {
      // 409 TIME_OFF_CONFLICT names the sessions in the way.
      toast.error(errorMessage(err, 'Could not add that time off.'));
    } finally {
      setBusy(null);
    }
  }

  async function removeTimeOff(id: string) {
    if (!window.confirm('Remove this time off? The slots it blocked reopen for booking.')) return;
    setBusy('timeoff');
    try {
      await api.pt.removeTimeOff(id);
      setTimeOff((prev) => prev.filter((t) => t.id !== id));
      toast.success('Time off removed');
    } catch (err) {
      toast.error(errorMessage(err, 'Could not remove that time off.'));
    } finally {
      setBusy(null);
    }
  }

  async function saveSettings() {
    if (SETTING_KEYS.some((k) => !/^\d+$/.test(settings[k]))) {
      toast.error('Booking settings must be whole numbers.');
      return;
    }
    const values = Object.fromEntries(
      SETTING_KEYS.map((k) => [k, Number(settings[k])]),
    ) as Record<SettingKey, number>;
    setBusy('settings');
    try {
      const res = await api.pt.saveBookingSettings(values);
      setSettings(settingsText(res.data));
      setToken(res.data.ics_token);
      toast.success('Booking settings saved');
      await onSaved();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save booking settings.'));
    } finally {
      setBusy(null);
    }
  }

  async function rotateToken() {
    if (!window.confirm(
      'Rotate the calendar link? Any calendar already subscribed to the old link stops updating until you add the new one.',
    )) return;
    setBusy('token');
    try {
      const res = await api.pt.rotateCalendarToken();
      setToken(res.data.ics_token);
      toast.success('Calendar link rotated — add the new link to your calendar.');
    } catch (err) {
      toast.error(errorMessage(err, 'Could not rotate the calendar link.'));
    } finally {
      setBusy(null);
    }
  }

  const number = (key: SettingKey) => ({
    inputMode: 'numeric' as const,
    value: settings[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setSettings((prev) => ({ ...prev, [key]: e.target.value })),
  });

  return (
    <div className="mx-auto w-full max-w-[832px] space-y-5">
      <FormCard>
      {/* ── Weekly windows ─────────────────────────────────────────────── */}
      <FormSection index="01" title="Weekly hours"
        description="Clients can book inside these windows only. Adding a window does not create sessions — it opens the hour.">

        <div className="space-y-3">
          {WEEKDAYS.map((name, weekday) => {
            const day = windows
              .map((w, index) => ({ w, index }))
              .filter(({ w }) => w.weekday === weekday);

            return (
              <div key={name} className="grid gap-2 sm:grid-cols-[110px_1fr] sm:items-start">
                <p className="pt-2 text-[13px] font-semibold text-[color:var(--text-primary)]">{name}</p>
                <div className="space-y-2">
                  {day.length === 0 && (
                    <p className="pt-2 text-[12px] text-[color:var(--text-muted)]">Closed</p>
                  )}
                  {day.map(({ w, index }) => (
                    <div key={index} className="flex items-center gap-2">
                      <TextInput
                        type="time"
                        aria-label={`${name} start`}
                        value={w.start_time}
                        onChange={(e) => patchWindow(index, { start_time: e.target.value })}
                      />
                      <span className="text-[color:var(--text-muted)]">–</span>
                      <TextInput
                        type="time"
                        aria-label={`${name} end`}
                        value={w.end_time}
                        onChange={(e) => patchWindow(index, { end_time: e.target.value })}
                      />
                      <button
                        type="button"
                        aria-label={`Remove ${name} window`}
                        onClick={() => removeWindow(index)}
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] text-[color:var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[color:var(--danger-text)]"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => addWindow(weekday)}
                    className="inline-flex min-h-[44px] items-center gap-1 text-[12px] font-[680] text-[color:var(--brand)] hover:underline"
                  >
                    <Plus size={13} /> Add window
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex justify-end">
          <Button onClick={saveWeek} disabled={busy !== null} className="rounded-full"
            style={{ background: 'var(--gradient-brand)', color: '#fff' }}>
            {busy === 'week' ? 'Saving…' : 'Save weekly hours'}
          </Button>
        </div>
      </FormSection>

      {/* ── Time off ───────────────────────────────────────────────────── */}
      <FormSection index="02" title="Time off"
        description="Whole days with no bookings. Days that already have a session are refused — move those sessions first.">

        <div className="grid gap-2 sm:grid-cols-4">
          <FormField label="From">
            <TextInput type="date" value={range.starts_on}
              onChange={(e) => setRange((r) => ({ ...r, starts_on: e.target.value }))} />
          </FormField>
          <FormField label="To">
            <TextInput type="date" value={range.ends_on}
              onChange={(e) => setRange((r) => ({ ...r, ends_on: e.target.value }))} />
          </FormField>
          <FormField label="Reason (optional)">
            <TextInput value={range.reason}
              onChange={(e) => setRange((r) => ({ ...r, reason: e.target.value }))} />
          </FormField>
          <div className="self-end pb-0.5">
            <Button variant="outline" onClick={addTimeOff} disabled={busy !== null} className="rounded-full">
              {busy === 'timeoff' ? 'Adding…' : 'Add time off'}
            </Button>
          </div>
        </div>

        {timeOff.length > 0 && (
          <ul className="mt-4 divide-y border-t" style={{ borderColor: 'var(--border)' }}>
            {timeOff.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                <p className="text-[13px] text-[color:var(--text-primary)]">
                  {t.starts_on === t.ends_on ? t.starts_on : `${t.starts_on} → ${t.ends_on}`}
                  {t.reason ? <span className="text-[color:var(--text-muted)]"> · {t.reason}</span> : null}
                </p>
                <button
                  type="button"
                  aria-label={`Remove time off ${t.starts_on}`}
                  onClick={() => removeTimeOff(t.id)}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] text-[color:var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[color:var(--danger-text)]"
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </FormSection>

      {/* ── Slot settings ──────────────────────────────────────────────── */}
      <FormSection index="03" title="Booking settings"
        description="These decide how a window becomes bookable slots.">

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <FormField label="Session length (min)">
            <TextInput {...number('slot_minutes')} min={15} max={240} />
          </FormField>
          <FormField label="Buffer after (min)">
            <TextInput {...number('buffer_minutes')} min={0} max={60} />
          </FormField>
          <FormField label="Minimum notice (h)">
            <TextInput {...number('min_notice_hours')} min={0} max={168} />
          </FormField>
          <FormField label="Book up to (days ahead)">
            <TextInput {...number('horizon_days')} min={1} max={90} />
          </FormField>
          <FormField label="Cancel/reschedule cutoff (h)">
            <TextInput {...number('cancel_cutoff_hours')} min={0} max={168} />
          </FormField>
        </div>

        <div className="mt-4 flex justify-end">
          <Button onClick={saveSettings} disabled={busy !== null} className="rounded-full"
            style={{ background: 'var(--gradient-brand)', color: '#fff' }}>
            {busy === 'settings' ? 'Saving…' : 'Save settings'}
          </Button>
        </div>
      </FormSection>

      {/* ── Calendar feed ──────────────────────────────────────────────── */}
      <FormSection index="04" title="Calendar feed"
        description="A read-only subscription: booked sessions appear in your calendar, and nothing in the calendar can change them. Saving booking settings the first time creates the link; later saves keep it. Treat the link as a password — anyone holding it can read your sessions.">

        {feedUrl ? (
          <div className="space-y-2">
            <TextInput readOnly value={feedUrl} aria-label="Calendar feed URL"
              onFocus={(e) => e.currentTarget.select()} />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline" className="rounded-full"
                onClick={() => {
                  navigator.clipboard.writeText(feedUrl)
                    .then(() => toast.success('Link copied'))
                    .catch(() => toast.error('Could not copy — select the link and copy it.'));
                }}
              >
                <Copy size={14} /> Copy link
              </Button>
              {googleUrl && (
                <a
                  href={googleUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 py-2 text-[13px] font-[660] text-[color:var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <ExternalLink size={14} /> Add to Google Calendar
                </a>
              )}
              <Button variant="outline" className="rounded-full" onClick={rotateToken} disabled={busy !== null}>
                <RefreshCw size={14} /> {busy === 'token' ? 'Rotating…' : 'Rotate link'}
              </Button>
            </div>
          </div>
        ) : (
          <p className="inline-flex items-center gap-1.5 text-[12px] text-[color:var(--text-muted)]">
            <Check size={13} /> Save booking settings once to create your link.
          </p>
        )}
      </FormSection>

      {/* ── Reminders ──────────────────────────────────────────────────── */}
      <FormSection index="05" title="Reminders" last>
        <p className="flex flex-wrap items-center gap-2 rounded-[14px] px-3.5 py-3 text-[13px]"
          style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
          <Bell size={15} style={{ color: 'var(--brand)' }} />
          Clients get an in-app reminder 24 hours and 2 hours before every
          session. To also send it on WhatsApp, turn on the session reminder
          rule.
          <Link href="/engagement/automation" className="font-[680]" style={{ color: 'var(--brand)' }}>
            Open Automation
          </Link>
        </p>
      </FormSection>
      </FormCard>
    </div>
  );
}
