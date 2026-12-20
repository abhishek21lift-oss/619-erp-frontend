'use client';

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useStore } from '@tanstack/react-form';
import { useAppForm } from '@/lib/forms/useAppForm';
import {
  ptSessionSchema, blankPtSession, toPtSessionPayload,
  SESSION_DURATION_OPTIONS, MAX_SESSION_NOTES,
} from '@/lib/forms/schemas/ptSession';
import {
  DateFieldControl, TimeFieldControl, SelectField, TextAreaField,
} from '@/components/ui/form';
import { m, AnimatePresence } from 'framer-motion';
import {
  Calendar, Clock, List, LayoutGrid, ChevronLeft, ChevronRight,
  Plus, Search, Dumbbell, Users, ClipboardList, AlertTriangle,
  CheckCircle2, X, RefreshCw, Repeat, User, Train,
  MoreHorizontal, Edit3, Trash2, Copy,
} from 'lucide-react';
import { enrolmentState, ENROLMENT_META, type ClientRow } from '@/lib/enrolment';
import { toInputDate, toHHMM } from '@/lib/format';
import Guard from '@/components/Guard';

import { PremiumModal } from '@/components/premium/PremiumModal';
import { FloatingPanel } from '@/components/premium/FloatingPanel';
import { StatusPill } from '@/components/premium/StatusPill';
import { PremiumTable } from '@/components/premium/PremiumTable';
import { cn } from '@/components/ui/cn';
import { Button, PageActions, PageHero } from '@/components/ui';
import { api } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { identity } from '@/lib/palette';
import { activatable } from '@/lib/a11y';
import { errorMessage } from '@/lib/forms/errors';

/* ────────────────────────────────────────────────────────────────────
   TYPES
──────────────────────────────────────────────────────────────────── */
type ViewMode = 'calendar' | 'timeline' | 'weekly' | 'daily';

type SessionStatus = 'scheduled' | 'completed' | 'cancelled';

type SessionType = '1-on-1' | 'Group' | 'Assessment';

interface PTSession {
  id: string;
  client: string;
  client_id?: string;
  trainer: string;
  date: string;
  time: string;
  duration: number;
  type: SessionType;
  status: SessionStatus;
  notes: string;
  recurring: boolean;
  clientAvatar: string;
}

interface NewSessionData {
  client: string;
  client_id?: string;
  trainer: string;
  date: string;
  time: string;
  duration: number;
  type: SessionType;
  notes: string;
  recurring: boolean;
}

/* ────────────────────────────────────────────────────────────────────
   CONSTANTS
──────────────────────────────────────────────────────────────────── */
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const TIME_SLOTS = Array.from({ length: 14 }, (_, i) => `${String(6 + i).padStart(2, '0')}:00`);

const TYPE_COLORS: Record<SessionType, string> = {
  '1-on-1': 'var(--text-brand)',
  'Group': 'var(--warning-text)',
  'Assessment': 'var(--success-text)',
};

/* ────────────────────────────────────────────────────────────────────
   HELPERS
──────────────────────────────────────────────────────────────────── */
function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year: number, month: number): number {
  return new Date(year, month, 1).getDay();
}

function initials(name: string) {
  return name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
}

function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

// session_date is a Postgres DATE, which node-postgres hands back as a JS Date,
// so res.json() sends "2026-08-02T00:00:00.000Z" rather than "2026-08-02".
// Every day cell on the grid compares against a plain YYYY-MM-DD, so passing
// the raw value straight through meant a booked session matched no day at all
// and simply never appeared — the booking looked like it had not happened.
// start_time is the same story one field over: "06:00:00" against the "06:00"
// the time input and the conflict check both use.
function mapApiSession(s: Record<string, unknown>, trainerArr: { id: string; name: string }[]): PTSession {
  const clientName = String(s.client_name ?? '');
  return {
    id: String(s.id ?? ''),
    client: clientName,
    client_id: s.client_id != null ? String(s.client_id) : '',
    trainer: trainerArr.find((t) => t.id === s.trainer_id)?.name ?? String(s.trainer_id ?? ''),
    date: toInputDate(s.session_date as string | null),
    time: toHHMM(s.start_time as string | null),
    duration: Number(s.duration_minutes) || 60,
    type: capitalize(String(s.session_type ?? '1-on-1')) as SessionType,
    status: (s.status as SessionStatus) ?? 'scheduled',
    notes: String(s.notes ?? ''),
    recurring: Boolean(s.recurrence_id),
    clientAvatar: initials(clientName),
  };
}

const AVATAR_COLORS = identity;

/**
 * A Date as YYYY-MM-DD in the viewer's own zone.
 *
 * `toISOString()` gives the UTC date, so in India (UTC+05:30) it names the
 * PREVIOUS day for any local time before 05:30 — the calendar highlighted the
 * wrong cell as "today" and opened on the wrong day, rolling over at 5.30am
 * instead of at 12. `en-CA` formats as YYYY-MM-DD, which is the shape
 * `session_date` comes back as and what every comparison here expects.
 */
function localDateStr(d: Date) {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d);
}

function todayStr() {
  return localDateStr(new Date());
}

/* ────────────────────────────────────────────────────────────────────
   LOADING SKELETON
──────────────────────────────────────────────────────────────────── */
function SessionsSkeleton() {
  return (
    <div className="rounded-[20px] p-5 animate-pulse"
      style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
      <div className="h-3 w-32 rounded mb-4" style={{ background: 'var(--bg-subtle)' }} />
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-3 mb-3">
          <div className="h-9 w-9 rounded-[10px]" style={{ background: 'var(--bg-subtle)' }} />
          <div className="flex-1">
            <div className="h-3 w-28 rounded" style={{ background: 'var(--bg-subtle)' }} />
            <div className="h-2.5 w-40 mt-1.5 rounded" style={{ background: 'var(--bg-subtle)' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────
   PAGE
──────────────────────────────────────────────────────────────────── */
export default function ScheduleSessionPage() {
  return <Guard><SchedulePageContent /></Guard>;
}

function SchedulePageContent() {
  const [view, setView] = useState<ViewMode>('calendar');
  const [sessions, setSessions] = useState<PTSession[]>([]);
  const [search, setSearch] = useState('');

  const today = todayStr();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showSessionPanel, setShowSessionPanel] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  /* ── API State ── */
  const [trainerList, setTrainerList] = useState<{ id: string; name: string }[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState('');
  const { toast } = useToast();

  const fetchSessions = useCallback(async () => {
    try {
      setSessionsLoading(true);
      setSessionsError('');
      // One call for the whole studio, not one per trainer.
      //
      // This used to fan out `api.pt.sessions({ trainer_id })` across the
      // trainer list and flatten the results, which quietly made the trainer
      // list a FILTER on the calendar. Any session whose trainer_id was null
      // — nothing validates it on POST /sessions — or whose trainer was
      // inactive, soft-deleted, or attached to no organization was absent
      // from every one of those responses, so it never rendered and no empty
      // state explained why. A studio with sessions booked saw a calendar
      // with one dot on it. Worse, `trainerArr.length === 0` short-circuited
      // to `[]`, so a studio with no trainer record showed no sessions at all
      // rather than the ones it had.
      //
      // GET /api/pt-os/sessions without trainer_id already returns the
      // studio's whole list, tenant-scoped server-side. Trainers are still
      // fetched — the booking dialog and the workload panel need the names —
      // but they no longer decide what the calendar can see.
      const [trainersRes, sessionsRes] = await Promise.all([
        api.pt.trainers(),
        api.pt.sessions(),
      ]);
      const trainerArr = (Array.isArray(trainersRes?.data) ? trainersRes.data : []) as { id: string; name: string }[];
      setTrainerList(trainerArr);
      const allSessionsData = (Array.isArray(sessionsRes?.data) ? sessionsRes.data : []) as Record<string, unknown>[];
      setSessions(allSessionsData.map((s) => mapApiSession(s, trainerArr)));
    } catch (err) {
      setSessionsError(errorMessage(err, 'Failed to load sessions'));
    } finally {
      setSessionsLoading(false);
    }
    // No `toast` dependency any more: the per-trainer fan-out needed a
    // per-call error toast because one trainer's request could fail while the
    // others succeeded. A single request either works or lands in the catch
    // above, which the page already renders as an error state with a retry.
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (search && !s.client.toLowerCase().includes(search.toLowerCase()) && !s.trainer.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [sessions, search]);

  const sessionsForDate = useMemo(() => {
    return filteredSessions.filter((s) => s.date === selectedDate).sort((a, b) => a.time.localeCompare(b.time));
  }, [filteredSessions, selectedDate]);

  const weekDates = useMemo(() => {
    const start = new Date(year, month, parseInt(selectedDate.split('-')[2]) || 1);
    const day = start.getDay();
    const diff = start.getDate() - day;
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(diff + i);
      // Local, not UTC. `new Date(y, m, d)` is local midnight, and east of
      // Greenwich toISOString() turns that back into the PREVIOUS day — so
      // the Weekly view was built from dates one off from the ones it
      // displayed, and matched no sessions on the boundary day.
      return localDateStr(d);
    });
  }, [year, month, selectedDate]);

  const navigateMonth = (dir: number) => {
    setCurrentDate(new Date(year, month + dir, 1));
  };

  /* ── Clients for modal ── */
  const [modalClients, setModalClients] = useState<ClientRow[]>([]);
  const [modalClientsLoading, setModalClientsLoading] = useState(false);

  // Every client in the studio, not the ones assigned to a trainer.
  //
  // This used to call api.pt.clients({ trainer_id }). Only three of the
  // twenty-two clients have a trainer_id set, and all three of those are
  // expired — so the booking dialog listed three expired people and hid every
  // active client. There was no way to book a session for someone currently
  // training, which is the entire purpose of the screen.
  const fetchClients = useCallback(async () => {
    try {
      setModalClientsLoading(true);
      const clientsRes = await api.pt.clients();
      const clients = clientsRes.data as ClientRow[];
      setModalClients(Array.isArray(clients) ? clients : []);
    } catch {
      setModalClients([]);
    } finally {
      setModalClientsLoading(false);
    }
  }, []);

  const handleCreateSession = async (data: NewSessionData) => {
    const hasConflict = sessions.some(
      (s) => s.date === data.date && s.trainer === data.trainer && s.time === data.time && s.status === 'scheduled'
    );
    if (hasConflict) {
      setConflict(true);
      return;
    }
    setConflict(false);

    // The dialog fills this in from the studio's own trainer, so reaching here
    // means the studio has no trainer record at all — which is a setup problem,
    // not something to fix by picking one.
    const trainerObj = trainerList.find((t) => t.name === data.trainer) ?? trainerList[0];
    if (!trainerObj) {
      toast.error('This studio has no trainer set up yet, so a session cannot be booked.');
      return;
    }

    try {
      const res = await api.pt.createSession({
        trainer_id: trainerObj.id,
        client_id: data.client_id,
        title: 'PT Session',
        date: data.date,
        start_time: data.time,
        notes: data.notes,
        duration_minutes: data.duration,
        session_type: data.type.toLowerCase(),
        recurring: data.recurring,
      });
      const created = Array.isArray(res?.data) ? res.data : [res?.data];
      const newSessions = (created as Record<string, unknown>[])
        .filter(Boolean)
        .map((s) => mapApiSession({ ...s, client_name: data.client }, trainerList));
      setSessions((prev) => [...newSessions, ...prev]);
      setShowCreateModal(false);
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not book the session.'));
    }
  };

  const updateSessionStatus = async (id: string, status: SessionStatus) => {
    const prevSessions = sessions;
    setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
    try {
      await api.pt.updateSession(id, { status });
    } catch (err: unknown) {
      setSessions(prevSessions);
      toast.error(errorMessage(err, 'Could not update the session.'));
    }
  };

  /** Undo a completed session explicitly; the server compensates ledger use. */
  const reverseSessionCompletion = async (id: string) => {
    const reason = window.prompt(
      'Why is this completion being reversed? The session returns to scheduled and any session credit used is restored.',
      '',
    );
    if (reason === null) return;
    if (reason.trim().length > 500) {
      toast.error('Keep the reason to 500 characters.');
      return;
    }
    const prevSessions = sessions;
    try {
      await api.pt.reverseSessionCompletion(id, { reason: reason.trim() });
      setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, status: 'scheduled' } : s)));
      toast.success('Completion reversed.');
    } catch (err: unknown) {
      setSessions(prevSessions);
      toast.error(errorMessage(err, 'Could not reverse this completion.'));
    }
  };

  return (
    <div>
      {/* ── HEADER ── */}
      {/* Header — in normal flow on the page background (no sticky bar). */}
      <div>
        <div className="mx-auto max-w-screen-xl pb-4 pt-1">
          <PageHero
            icon={<Calendar size={20} />}
            title="Schedule Session"
          />
          <PageActions className="mt-3">
            <Button onClick={() => setShowCreateModal(true)} iconLeft={<Plus size={15} />}>
              Book Session
            </Button>
          </PageActions>

          {/* View Toggles */}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="inline-flex overflow-hidden rounded-[12px] p-0.5"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-xs)' }}>
              {([
                { id: 'calendar' as ViewMode, label: 'Calendar', icon: <Calendar size={12} /> },
                { id: 'timeline' as ViewMode, label: 'Timeline', icon: <Clock size={12} /> },
                { id: 'weekly' as ViewMode, label: 'Weekly', icon: <LayoutGrid size={12} /> },
                { id: 'daily' as ViewMode, label: 'Daily', icon: <List size={12} /> },
              ]).map((v) => (
                <button
                  key={v.id}
                  onClick={() => setView(v.id)}
                  className="flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-[12px] font-[660] transition-all"
                  style={{
                    background: view === v.id ? 'var(--gradient-brand)' : 'transparent',
                    color: view === v.id ? '#fff' : 'var(--text-disabled)',
                    boxShadow: view === v.id ? 'var(--shadow-brand)' : 'none',
                  }}
                >
                  {v.icon} {v.label}
                </button>
              ))}
            </div>

            {/* Search */}
            <div className="relative flex flex-1 min-w-[180px] max-w-[260px] items-center gap-2 rounded-[12px] px-3 py-1.5"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-xs)' }}>
              <Search size={12} style={{ color: 'var(--text-disabled)' }} />
              <input aria-label="Search sessions" value={search} onChange={(e) => setSearch(e.target.value)}
                className="flex-1 bg-transparent text-[12px] font-[500] outline-none" style={{ color: 'var(--text-primary)' }} />
            </div>

            {/* Date Nav */}
            <div className="flex items-center gap-1.5">
              <button onClick={() => navigateMonth(-1)} aria-label="Previous month" className="relative flex h-7 w-7 items-center justify-center rounded-[8px] transition hover:bg-black/5 after:absolute after:-inset-[10px] after:content-['']">
                <ChevronLeft size={13} style={{ color: 'var(--text-muted)' }} />
              </button>
              <span className="text-[13px] font-[680] min-w-[140px] text-center" style={{ color: 'var(--text-primary)' }}>
                {MONTHS[month]} {year}
              </span>
              <button onClick={() => navigateMonth(1)} aria-label="Next month" className="relative flex h-7 w-7 items-center justify-center rounded-[8px] transition hover:bg-black/5 after:absolute after:-inset-[10px] after:content-['']">
                <ChevronRight size={13} style={{ color: 'var(--text-muted)' }} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── MAIN CONTENT ── */}
      <div className="mx-auto max-w-screen-xl py-6">
        {sessionsLoading ? (
          <SessionsSkeleton />
        ) : sessionsError ? (
          <div className="rounded-[20px] p-8 text-center"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
            <div className="flex justify-center mb-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-[16px]" style={{ background: 'var(--brand-soft)' }}>
                <RefreshCw size={22} style={{ color: 'var(--brand)' }} />
              </div>
            </div>
            <h3 className="text-[16px] font-[760]" style={{ color: 'var(--text-primary)' }}>Failed to load sessions</h3>
            <p className="mt-1 text-[13px]" style={{ color: 'var(--text-disabled)' }}>{sessionsError}</p>
            <Button variant="primary" iconLeft={<RefreshCw size={13} />} onClick={fetchSessions} className="mt-4">
              Retry
            </Button>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {/* ── CALENDAR VIEW ── */}
            {view === 'calendar' && (
              <m.div key="calendar" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6">
                {/* Calendar Grid */}
                <div className="rounded-[20px] p-5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
                  <div className="grid grid-cols-7 gap-1 mb-2">
                    {WEEKDAYS.map((d) => (
                      <div key={d} className="text-center text-[12px] font-[700] uppercase tracking-wider py-2" style={{ color: 'var(--text-disabled)' }}>{d}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {Array.from({ length: firstDay }).map((_, i) => (
                      <div key={`empty-${i}`} className="h-[54px] sm:h-[68px]" />
                    ))}
                    {Array.from({ length: daysInMonth }).map((_, i) => {
                      const day = i + 1;
                      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                      const isSelected = selectedDate === dateStr;
                      const isToday = dateStr === today;
                      const daySessions = filteredSessions.filter((s) => s.date === dateStr);
                      return (
                        <button
                          key={day}
                          onClick={() => setSelectedDate(dateStr)}
                          className={cn(
                            'relative rounded-[12px] p-1 text-left transition-all',
                          )}
                          style={{
                            background: isSelected ? 'var(--gradient-brand)' : isToday ? 'var(--brand-soft)' : 'transparent',
                            border: isToday && !isSelected ? '1.5px solid var(--border-2)' : '1.5px solid transparent',
                            minHeight: 54,
                          }}
                        >
                          <span className={cn(
                            'flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-[700]',
                            isSelected ? 'text-white' : '',
                          )}
                            style={{ color: isSelected ? '#fff' : 'var(--text-primary)' }}>
                            {day}
                          </span>
                          {daySessions.length > 0 && (
                            <div className="flex gap-0.5 mt-0.5 flex-wrap">
                              {daySessions.slice(0, 3).map((s) => (
                                <div key={s.id}
                                  className="h-1 w-1.5 rounded-full"
                                  style={{ background: s.status === 'scheduled' ? 'var(--brand)' : s.status === 'completed' ? 'var(--success)' : 'var(--text-disabled)' }}
                                />
                              ))}
                              {daySessions.length > 3 && (
                                <span className="text-[12px] font-[700]" style={{ color: 'var(--text-disabled)' }}>+{daySessions.length - 3}</span>
                              )}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sessions for selected date */}
                <div>
                  <div className="rounded-[20px] p-5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
                    <p className="text-[12px] font-[700] uppercase tracking-wider mb-4" style={{ color: 'var(--text-disabled)' }}>
                      Sessions · {selectedDate}
                    </p>
                    {sessionsForDate.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-10 text-center">
                        <div className="flex h-12 w-12 items-center justify-center rounded-[14px] mb-3" style={{ background: 'var(--brand-soft)' }}>
                          <Calendar size={20} style={{ color: 'var(--brand)' }} />
                        </div>
                        <p className="text-[13px] font-[600]" style={{ color: 'var(--text-disabled)' }}>No sessions scheduled</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {sessionsForDate.map((session, idx) => (
                          <m.div
                            key={session.id}
                            initial={{ opacity: 0, x: -8 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: idx * 0.04 }}
                            className="flex items-center gap-3 rounded-[14px] p-3.5 transition-all cursor-pointer hover:bg-black/[0.02] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                            style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
                            {...activatable(() => setShowSessionPanel(session.id), {
                              label: `Open ${session.client} at ${session.time}`,
                            })}
                          >
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[12px] font-[700] text-white"
                              style={{ background: AVATAR_COLORS[parseInt(session.id) % AVATAR_COLORS.length] }}>
                              {session.clientAvatar}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-[12.5px] font-[680]" style={{ color: 'var(--text-primary)' }}>{session.client}</p>
                              <p className="text-[12px]" style={{ color: 'var(--text-disabled)' }}>{session.time} · {session.duration}min · {session.trainer}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="rounded-full px-2 py-0.5 text-[12px] font-[700]"
                                style={{ background: `color-mix(in srgb, ${TYPE_COLORS[session.type]} 7.06%, transparent)`, color: TYPE_COLORS[session.type] }}>
                                {session.type}
                              </span>
                              <StatusPill status={session.status} />
                            </div>
                          </m.div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </m.div>
            )}

            {/* ── TIMELINE VIEW ── */}
            {view === 'timeline' && (
              <m.div key="timeline" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <div className="rounded-[20px] p-6" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
                  <p className="text-[12px] font-[700] uppercase tracking-wider mb-5" style={{ color: 'var(--text-disabled)' }}>
                    Timeline · {selectedDate}
                  </p>
                  <div className="relative">
                    <div className="absolute left-[15px] top-0 bottom-0 w-0.5" style={{ background: 'var(--bg-subtle)' }} />
                    {sessionsForDate.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-16 text-center">
                        <div className="flex h-12 w-12 items-center justify-center rounded-[14px] mb-3" style={{ background: 'var(--brand-soft)' }}>
                          <Clock size={20} style={{ color: 'var(--brand)' }} />
                        </div>
                        <p className="text-[13px] font-[600]" style={{ color: 'var(--text-disabled)' }}>No sessions on this day</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {sessionsForDate.map((session, idx) => (
                          <m.div
                            key={session.id}
                            initial={{ opacity: 0, x: -12 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: idx * 0.06 }}
                            className="relative flex gap-5 cursor-pointer group rounded-[14px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                            {...activatable(() => setShowSessionPanel(session.id), {
                              label: `Open ${session.client} at ${session.time}`,
                            })}
                          >
                            <div className="flex flex-col items-center shrink-0 w-[60px]">
                              <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 z-10"
                                style={{
                                  background: session.status === 'completed' ? 'var(--success)' : session.status === 'cancelled' ? 'var(--text-disabled)' : 'var(--bg-card)',
                                  borderColor: session.status === 'completed' ? 'var(--success)' : session.status === 'cancelled' ? 'var(--text-disabled)' : 'var(--brand)',
                                }}>
                                {session.status === 'completed' ? <CheckCircle2 size={12} color="white" /> : <span className="text-[12px] font-[800]" style={{ color: 'var(--brand)' }}>{session.time.split(':')[0]}</span>}
                              </div>
                              <span className="mt-1 text-[12px] font-[600]" style={{ color: 'var(--text-disabled)' }}>{session.time}</span>
                            </div>
                            <div className="flex-1 rounded-[14px] p-3.5 transition-all border"
                              style={{ background: 'var(--bg-card)', borderColor: 'rgb(var(--rgb-black) / 0.07)' }}>
                              <div className="flex items-center justify-between gap-3">
                                <div>
                                  <p className="text-[13px] font-[700]" style={{ color: 'var(--text-primary)' }}>{session.client}</p>
                                  <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-disabled)' }}>
                                    {session.trainer} · {session.duration}min · {session.type}
                                  </p>
                                </div>
                                <StatusPill status={session.status} />
                              </div>
                              {session.notes && (
                                <p className="mt-2 text-[12px] italic" style={{ color: 'var(--text-disabled)' }}>{session.notes}</p>
                              )}
                            </div>
                          </m.div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </m.div>
            )}

            {/* ── WEEKLY VIEW ── */}
            {view === 'weekly' && (
              <m.div key="weekly" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <div className="rounded-[20px] overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
                  <div className="grid grid-cols-7 border-b" style={{ borderColor: 'rgb(var(--rgb-black) / 0.07)' }}>
                    {WEEKDAYS.map((day, i) => {
                      const dateStr = weekDates[i];
                      const isToday = dateStr === today;
                      return (
                        <div key={day} className={cn('p-3 text-center border-r', i === 6 && 'border-r-0')}
                          style={{ borderColor: 'var(--border)', background: isToday ? 'var(--brand-soft)' : 'transparent' }}>
                          <p className="text-[12px] font-[700] uppercase tracking-wider" style={{ color: 'var(--text-disabled)' }}>{day}</p>
                          <p className={cn('text-[16px] font-[800] mt-0.5', isToday && 'text-[var(--brand)]')}
                            style={{ color: isToday ? 'var(--brand)' : 'var(--text-primary)' }}>
                            {dateStr.split('-')[2]}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-7">
                    {weekDates.map((dateStr, colIdx) => {
                      const daySessions = filteredSessions.filter((s) => s.date === dateStr);
                      return (
                        <div key={dateStr} className={cn('p-2 border-r min-h-[200px]', colIdx === 6 && 'border-r-0')}
                          style={{ borderColor: 'rgb(var(--rgb-black) / 0.07)' }}>
                          {daySessions.length === 0 ? (
                            <p className="text-[12px] text-center mt-6" style={{ color: 'var(--text-disabled)' }}>No sessions</p>
                          ) : (
                            <div className="space-y-1">
                              {daySessions.map((s) => (
                                <div key={s.id}
                                  className="rounded-[8px] p-2 cursor-pointer transition-all hover:opacity-80"
                                  style={{
                                    background: s.status === 'scheduled' ? 'var(--brand-soft)' : s.status === 'completed' ? 'var(--success-bg)' : 'var(--bg-subtle)',
                                    border: '1px solid var(--border)',
                                  }}
                                  {...activatable(() => setShowSessionPanel(s.id), {
                                    label: `Open session with ${s.client} at ${s.time}`,
                                  })}
                                >
                                  <p className="text-[12px] font-[700] truncate" style={{ color: 'var(--text-primary)' }}>{s.client}</p>
                                  <p className="text-[12px]" style={{ color: 'var(--text-disabled)' }}>{s.time} · {s.duration}min</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </m.div>
            )}

            {/* ── DAILY VIEW ── */}
            {view === 'daily' && (
              <m.div key="daily" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6">
                  <PremiumTable
                    columns={[
                      { key: 'client', header: 'Client', render: (s: PTSession) => (
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-[9px] text-[12px] font-[700] text-white"
                            style={{ background: AVATAR_COLORS[parseInt(s.id) % AVATAR_COLORS.length] }}>{s.clientAvatar}</div>
                          <div>
                            <p className="text-[12.5px] font-[660]" style={{ color: 'var(--text-primary)' }}>{s.client}</p>
                          </div>
                        </div>
                      )},
                      { key: 'trainer', header: 'Trainer', render: (s: PTSession) => (
                        <div className="flex items-center gap-2">
                          <Train size={12} style={{ color: 'var(--text-disabled)' }} />
                          <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>{s.trainer}</span>
                        </div>
                      )},
                      { key: 'time', header: 'Time', render: (s: PTSession) => (
                        <div className="flex items-center gap-2">
                          <Clock size={12} style={{ color: 'var(--text-disabled)' }} />
                          <span className="text-[12px] font-[600]" style={{ color: 'var(--text-primary)' }}>{s.time}</span>
                          <span className="text-[12px]" style={{ color: 'var(--text-disabled)' }}>({s.duration}min)</span>
                        </div>
                      )},
                      { key: 'type', header: 'Type', render: (s: PTSession) => (
                        <span className="rounded-full px-2 py-0.5 text-[12px] font-[700]"
                          style={{ background: `color-mix(in srgb, ${TYPE_COLORS[s.type]} 7.06%, transparent)`, color: TYPE_COLORS[s.type] }}>
                          {s.type}
                        </span>
                      )},
                      { key: 'status', header: 'Status', render: (s: PTSession) => <StatusPill status={s.status} /> },
                    ]}
                    data={sessionsForDate}
                    keyExtractor={(s) => s.id}
                    emptyMessage="No sessions found"
                  />
                  <div>
                    <div className="rounded-[20px] p-5" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
                      <p className="text-[12px] font-[700] uppercase tracking-wider mb-3" style={{ color: 'var(--text-disabled)' }}>Trainer Availability</p>
                      <div className="space-y-3">
                        {trainerList.map((trainer, i) => {
                          const busySessions = sessionsForDate.filter((s) => s.trainer === trainer.name && s.status === 'scheduled');
                          return (
                            <div key={trainer.id} className="flex items-center gap-3">
                              <div className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[12px] font-[700] text-white"
                                style={{ background: AVATAR_COLORS[i % AVATAR_COLORS.length] }}>
                                {initials(trainer.name)}
                              </div>
                              <div className="flex-1">
                                <p className="text-[12px] font-[650]" style={{ color: 'var(--text-primary)' }}>{trainer.name}</p>
                              </div>
                              {busySessions.length > 0 ? (
                                <span className="text-[12px] font-[600] rounded-full px-2 py-0.5" style={{ background: 'var(--warning-bg)', color: 'var(--warning-text)' }}>
                                  {busySessions.length} booked
                                </span>
                              ) : (
                                <span className="text-[12px] font-[600] rounded-full px-2 py-0.5" style={{ background: 'var(--success-bg)', color: 'var(--success-text)' }}>
                                  Available
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </m.div>
            )}
          </AnimatePresence>
        )}
      </div>

      {/* ── CREATE SESSION MODAL ── */}
      <CreateSessionModal
        open={showCreateModal}
        onClose={() => { setShowCreateModal(false); setConflict(false); }}
        onConfirm={handleCreateSession}
        conflict={conflict}
        onDismissConflict={() => setConflict(false)}
        trainerOptions={trainerList.map((t) => t.name)}
        clientOptions={modalClients}
        clientOptionsLoading={modalClientsLoading}
        onOpened={fetchClients}
      />

      {/* ── SESSION DETAIL PANEL ── */}
      <SessionDetailPanel
        sessionId={showSessionPanel}
        sessions={sessions}
        onClose={() => setShowSessionPanel(null)}
        onUpdateStatus={updateSessionStatus}
        onReverseCompletion={reverseSessionCompletion}
      />
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────
   CREATE SESSION MODAL
──────────────────────────────────────────────────────────────────── */
function CreateSessionModal({
  open, onClose, onConfirm, conflict, onDismissConflict,
  trainerOptions, clientOptions, clientOptionsLoading, onOpened,
}: {
  open: boolean; onClose: () => void; onConfirm: (data: NewSessionData) => void | Promise<void>;
  conflict: boolean; onDismissConflict: () => void;
  trainerOptions: string[]; clientOptions: ClientRow[]; clientOptionsLoading: boolean;
  onOpened: () => void;
}) {
  const [step, setStep] = useState(1);
  const [clientSearch, setClientSearch] = useState('');

  // ── On the form platform ─────────────────────────────────────────────────
  //
  // This was `useState<NewSessionData>` with four native controls and no
  // schema between them and api.pt.createSession. The only gate was
  // `disabled={!form.client || !form.time}` — two non-empty strings.
  //
  // `type="date"` and `type="time"` are RENDERING hints, not guarantees: where
  // the native picker is unavailable they degrade to plain text boxes, and
  // "6pm", "25:00" and an empty date all arrive as ordinary strings. `duration`
  // looked safest and was not: `parseInt(e.target.value)` answers NaN for
  // anything unexpected, and NaN serialises to null — a session with no length.
  //
  // See lib/forms/schemas/ptSession.ts, including what is deliberately NOT
  // validated: a date in the past stays legal, because trainers book the
  // session that renews a lapsed client and log sessions that already happened.
  const f = useAppForm({
    schema: ptSessionSchema,
    defaultValues: blankPtSession(),
    onSubmit: async (values) => { await onConfirm(toPtSessionPayload(values)); },
    // The dialog stays mounted and is reopened; its own close effect resets it.
    keepValuesOnSuccess: true,
  });
  const { form, isSubmitting } = f;
  const values = useStore(form.store, (st) => st.values);

  // A studio has one trainer: its owner. The dialog used to ask which, from a
  // list of one, and made it required — so booking took an extra tap that had
  // no alternative answer. It is now filled in and shown as fact.
  const defaultTrainer = trainerOptions[0] ?? '';

  useEffect(() => {
    if (!open) return;
    onOpened();
    if (values.trainer !== defaultTrainer) form.setFieldValue('trainer', defaultTrainer);
    // onOpened is a useCallback with no deps; re-running on identity would refetch forever.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultTrainer]);

  // Reset only once the modal has actually closed, not the instant a confirm
  // or cancel is clicked — this used to run inline in handleConfirm, which
  // snapped the dialog back to the step 1 form the moment "Confirm Booking"
  // was clicked, before the booking request had even finished. It looked
  // exactly like the click had been undone. The 200ms delay lets the modal's
  // own fade-out finish before the fields underneath it change.
  // A ref to the current form api, so the reset effect below can call it
  // without listing `f` as a dependency. `f` is a fresh object every render;
  // depending on it would re-arm this timer on every keystroke, and the reset
  // would fire 200ms after the dialog was last typed in rather than 200ms
  // after it closed — clearing the form under the person using it.
  const formApi = useRef(f);
  formApi.current = f;

  useEffect(() => {
    if (open) return;
    const t = setTimeout(() => {
      setStep(1);
      setClientSearch('');
      // resetTo, not a fresh useState object — see useAppForm's own note on why
      // re-seeding through defaultValues is undone by the next render.
      formApi.current.resetTo(blankPtSession(defaultTrainer));
    }, 200);
    return () => clearTimeout(t);
  }, [open, defaultTrainer]);

  const handleConfirm = async () => {
    if (step === 1) {
      // Step 1 → 2 is a review gate, not the submit. Validation runs on the
      // real submit below, where the schema can mark the offending field.
      if (!values.client_id || !values.time) return;
      setStep(2);
      return;
    }
    await f.submit();
  };

  const handleClose = () => {
    onClose();
  };

  // Twenty-two names in a two-column grid is a wall. Search narrows it; the
  // full list is still the default, because most studios have few enough to
  // scan.
  const resolvedClients = clientSearch.trim()
    ? clientOptions.filter((c) => c.name.toLowerCase().includes(clientSearch.trim().toLowerCase()))
    : clientOptions;

  return (
    <PremiumModal
      open={open}
      onClose={handleClose}
      title={step === 1 ? 'Book PT Session' : 'Review & Confirm'}
      icon={<Calendar size={16} />}
      size="lg"
      footer={
        <div className="flex gap-3 w-full justify-end">
          <Button variant="outline" size="sm" onClick={handleClose} disabled={isSubmitting}>Cancel</Button>
          {(step === 1 || conflict) ? (
            <Button variant="primary" size="sm" onClick={handleConfirm} disabled={!values.client_id || !values.time || isSubmitting}>
              {step === 1 ? 'Continue' : isSubmitting ? 'Booking…' : 'Book Anyway'}
            </Button>
          ) : (
            <Button variant="success" size="sm" iconLeft={<CheckCircle2 size={13} />} onClick={handleConfirm} disabled={isSubmitting}>
              {isSubmitting ? 'Booking…' : 'Confirm Booking'}
            </Button>
          )}
        </div>
      }
    >
      {conflict && (
        <m.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
          className="mb-4 flex items-center gap-2.5 rounded-[12px] p-3.5 text-[12.5px] font-[600]"
          style={{ background: 'var(--warning-bg)', border: '1px solid var(--warning-border)', color: 'var(--warning-text)' }}>
          <AlertTriangle size={14} /> Booking conflict detected! This time slot overlaps with an existing session.
        </m.div>
      )}

      {step === 1 ? (
        <div className="space-y-4">
          {/* Client */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-disabled)' }}>Client *</p>
              {!clientOptionsLoading && (
                <span className="text-[12px] font-[600]" style={{ color: 'var(--text-disabled)' }}>
                  {resolvedClients.length} of {clientOptions.length}
                </span>
              )}
            </div>

            {clientOptions.length > 6 && (
              <input aria-label="Search clients"
                type="text"
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                className="mb-2 h-[44px] w-full rounded-[10px] px-3 text-[12.5px] outline-none"
                style={{ background: 'var(--bg-subtle)', border: '1.5px solid var(--border)', color: 'var(--text-primary)' }}
              />
            )}

            {clientOptionsLoading ? (
              <div className="grid grid-cols-2 gap-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-9 rounded-[10px] animate-pulse" style={{ background: 'var(--bg-subtle)' }} />
                ))}
              </div>
            ) : resolvedClients.length === 0 ? (
              <p className="rounded-[10px] px-3 py-3 text-[12px]" style={{ background: 'var(--bg-subtle)', color: 'var(--text-disabled)' }}>
                {clientSearch.trim() ? `No client matches "${clientSearch.trim()}".` : 'No clients yet.'}
              </p>
            ) : (
              <div className="grid max-h-[220px] grid-cols-2 gap-2 overflow-y-auto">
                {resolvedClients.map((c) => {
                  const selected = values.client_id === c.id;
                  // Booking a session for someone whose package expired, or who
                  // was never enrolled, is allowed — a trainer may be booking
                  // the session that renews them. It just must not be a
                  // surprise, so the state is on the tile rather than found out
                  // afterwards.
                  const meta = ENROLMENT_META[enrolmentState(c)];
                  return (
                    <button key={c.id} type="button" onClick={() => { form.setFieldValue('client', c.name); form.setFieldValue('client_id', c.id); }}
                      className="flex flex-col items-start gap-1 rounded-[10px] px-3 py-2.5 text-left text-[12px] font-[600] transition-all"
                      style={{
                        background: selected ? 'var(--brand-soft)' : 'var(--bg-subtle)',
                        border: selected ? '1.5px solid var(--border-2)' : '1.5px solid var(--border)',
                        color: selected ? 'var(--text-brand)' : 'var(--text-muted)',
                      }}
                    >
                      <span className="w-full truncate">{c.name}</span>
                      <span className="rounded-full px-1.5 py-0.5 text-[12px] font-[700] uppercase tracking-wide"
                        style={{ background: meta.bg, color: meta.color }}>
                        {meta.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Trainer — not a choice. The studio belongs to one trainer, so this
              is shown as fact rather than asked for. */}
          <div>
            <p className="mb-2 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-disabled)' }}>Trainer</p>
            <div className="flex items-center gap-2 rounded-[10px] px-3 py-2.5 text-[12px] font-[600]"
              style={{ background: 'var(--bg-subtle)', border: '1.5px solid var(--border)', color: 'var(--text-secondary)' }}>
              <User size={13} style={{ color: 'var(--text-disabled)' }} />
              {defaultTrainer || 'No trainer on this studio'}
            </div>
          </div>

          {/* Date/Time */}
          <div className="grid grid-cols-3 gap-3">
            <form.Field name="date">
              {(field) => (
                <DateFieldControl field={field} label="Date" required
                  serverError={f.errors.fieldErrors.date} />
              )}
            </form.Field>
            <form.Field name="time">
              {(field) => (
                <TimeFieldControl field={field} label="Time" required
                  serverError={f.errors.fieldErrors.time} />
              )}
            </form.Field>
            <form.Field name="duration">
              {(field) => (
                <SelectField field={field} label="Duration" required
                  options={SESSION_DURATION_OPTIONS}
                  serverError={f.errors.fieldErrors.duration} />
              )}
            </form.Field>
          </div>

          {/* Session Type */}
          <div>
            <p className="mb-2 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-disabled)' }}>Session Type</p>
            <div className="grid grid-cols-3 gap-2">
              {(['1-on-1', 'Group', 'Assessment'] as const).map((t) => (
                <button key={t} type="button" onClick={() => form.setFieldValue('type', t)}
                  className="rounded-[10px] px-3 py-2.5 text-[12px] font-[600] transition-all"
                  style={{
                    background: values.type === t ? 'var(--brand-soft)' : 'var(--bg-subtle)',
                    border: values.type === t ? '1.5px solid var(--border-2)' : '1.5px solid var(--border)',
                    color: values.type === t ? 'var(--text-brand)' : 'var(--text-muted)',
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Notes */}
          {/* The design system renders the label, so the hand-rolled heading
              that used to sit above this textarea would now be a duplicate. */}
          <form.Field name="notes">
            {(field) => (
              <TextAreaField field={field} label="Notes"
                maxLength={MAX_SESSION_NOTES}
                serverError={f.errors.fieldErrors.notes} />
            )}
          </form.Field>

          {/* Recurring */}
          <button type="button" onClick={() => form.setFieldValue('recurring', !values.recurring)}
            className="flex items-center gap-2.5 rounded-[10px] px-3.5 py-2.5 text-[12px] font-[600] transition-all"
            style={{
              background: values.recurring ? 'var(--brand-soft)' : 'var(--bg-subtle)',
              border: values.recurring ? '1.5px solid var(--border-2)' : '1.5px solid var(--border)',
              color: values.recurring ? 'var(--text-brand)' : 'var(--text-muted)',
            }}>
            <Repeat size={13} />
            {values.recurring ? 'Recurring weekly' : 'Make this a recurring session'}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {[
            { k: 'Client', v: values.client },
            { k: 'Trainer', v: values.trainer },
            { k: 'Date', v: values.date },
            { k: 'Time', v: values.time },
            { k: 'Duration', v: `${values.duration} min` },
            { k: 'Type', v: values.type },
            { k: 'Recurring', v: values.recurring ? 'Yes (weekly)' : 'No' },
            { k: 'Notes', v: values.notes || '—' },
          ].map((item) => (
            <div key={item.k} className="flex justify-between py-1.5 border-b" style={{ borderColor: 'rgb(var(--rgb-black) / 0.07)' }}>
              <span className="text-[12px]" style={{ color: 'var(--text-disabled)' }}>{item.k}</span>
              <span className="text-[12px] font-[650]" style={{ color: 'var(--text-primary)' }}>{item.v}</span>
            </div>
          ))}
        </div>
      )}
    </PremiumModal>
  );
}

/* ────────────────────────────────────────────────────────────────────
   SESSION DETAIL PANEL
──────────────────────────────────────────────────────────────────── */
function SessionDetailPanel({
  sessionId, sessions, onClose, onUpdateStatus, onReverseCompletion,
}: {
  sessionId: string | null; sessions: PTSession[]; onClose: () => void;
  onUpdateStatus: (id: string, status: SessionStatus) => void;
  onReverseCompletion: (id: string) => void | Promise<void>;
}) {
  const session = sessions.find((s) => s.id === sessionId);

  if (!session) return null;

  return (
    <FloatingPanel
      open={!!sessionId}
      onClose={onClose}
      title={session.client}
      subtitle={`Session with ${session.trainer}`}
      icon={<Dumbbell size={16} />}
      size="md"
    >
      <div className="space-y-5">
        {/* Status & Type */}
        <div className="flex items-center gap-3">
          <StatusPill status={session.status} pulse={session.status === 'scheduled'} />
          <span className="rounded-full px-2.5 py-0.5 text-[12px] font-[700]"
            style={{ background: `color-mix(in srgb, ${TYPE_COLORS[session.type]} 7.06%, transparent)`, color: TYPE_COLORS[session.type] }}>
            {session.type}
          </span>
          {session.recurring && (
            <span className="flex items-center gap-1 text-[12px] font-[600]" style={{ color: 'var(--text-disabled)' }}>
              <Repeat size={11} /> Weekly
            </span>
          )}
        </div>

        {/* Details Grid */}
        <div className="grid grid-cols-2 gap-3">
          {[
            { label: 'Date', value: session.date },
            { label: 'Time', value: session.time },
            { label: 'Duration', value: `${session.duration} minutes` },
            { label: 'Client', value: session.client },
            { label: 'Trainer', value: session.trainer },
            { label: 'ID', value: `#${session.id}` },
          ].map((item) => (
            <div key={item.label} className="rounded-[10px] p-3" style={{ background: 'var(--bg-subtle)' }}>
              <p className="text-[12px] font-[700] uppercase tracking-wider" style={{ color: 'var(--text-disabled)' }}>{item.label}</p>
              <p className="mt-1 text-[13px] font-[650]" style={{ color: 'var(--text-primary)' }}>{item.value}</p>
            </div>
          ))}
        </div>

        {/* Notes */}
        {session.notes && (
          <div className="rounded-[12px] p-3.5" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
            <p className="text-[12px] font-[700] uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-disabled)' }}>Session Notes</p>
            <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>{session.notes}</p>
          </div>
        )}

        {/* Actions */}
        {session.status === 'completed' ? (
          <div>
            <p className="text-[12px] font-[700] uppercase tracking-wider mb-2" style={{ color: 'var(--text-disabled)' }}>Completed Session</p>
            <p className="mb-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
              A completed session is final. If it was marked complete by mistake, reverse the completion —
              any session credit consumed is restored on the ledger.
            </p>
            <button
              type="button"
              onClick={() => { void onReverseCompletion(session.id); onClose(); }}
              className="w-full rounded-[10px] px-3 py-2 text-[12px] font-[700]"
              style={{ background: 'var(--warning-bg)', color: 'var(--warning-text)', border: '1.5px solid var(--warning-border)' }}
            >
              Reverse completion
            </button>
          </div>
        ) : (
          <div>
            <p className="text-[12px] font-[700] uppercase tracking-wider mb-2" style={{ color: 'var(--text-disabled)' }}>Update Status</p>
            <div className="flex gap-2">
              {(['scheduled', 'completed', 'cancelled'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => { onUpdateStatus(session.id, status); onClose(); }}
                  className={cn(
                    'flex-1 rounded-[10px] px-3 py-2 text-[12px] font-[700] transition-all',
                    session.status === status && 'ring-2',
                  )}
                  style={{
                    background: status === 'completed' ? 'var(--success-bg)' : status === 'cancelled' ? 'var(--danger-bg)' : 'var(--brand-soft)',
                    color: status === 'completed' ? 'var(--success-text)' : status === 'cancelled' ? 'var(--danger-text)' : 'var(--text-brand)',
                    borderColor: status === 'completed' ? 'var(--success)' : status === 'cancelled' ? 'var(--danger)' : 'var(--brand)',
                    border: '1.5px solid transparent',
                    ...(session.status === status ? { borderColor: status === 'completed' ? 'var(--success)' : status === 'cancelled' ? 'var(--danger)' : 'var(--brand)' } : {}),
                  }}
                >
                  {status === 'completed' ? 'Complete' : status === 'cancelled' ? 'Cancel' : 'Schedule'}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </FloatingPanel>
  );
}
