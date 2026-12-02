'use client';

import { useState, useEffect } from 'react';
import { m } from 'framer-motion';
import {
  Clock, CheckCircle2, XCircle,
  RefreshCw, Calendar, Dumbbell,
} from 'lucide-react';
import Guard from '@/components/Guard';
import { PageActions, Button, PageContainer, PageHero, SearchField, EmptyState } from '@/components/ui';
import { cardSurface } from '@/components/ui/Card';
import { api } from '@/lib/api';

type Session = {
  id: string;
  client_id: string;
  client_name: string;
  client_mobile: string;
  trainer_id: string;
  session_date: string;
  session_time: string;
  status: string;
  notes?: string;
  duration_minutes?: number;
  session_type?: string;
};

const STATUS_STYLES: Record<string, { label: string; color: string; ink: string; bg: string }> = {
  scheduled: { label: 'Scheduled', color: 'var(--brand)', ink: 'var(--brand)', bg: 'var(--brand-glow-2)' },
  completed: { label: 'Completed', color: 'var(--success-text)', ink: 'var(--success-text)', bg: 'var(--success-bg)' },
  cancelled: { label: 'Cancelled', color: 'var(--danger-text)', ink: 'var(--danger-text)', bg: 'var(--danger-bg)' },
  // no_show with an underscore — that is the only spelling the pt_sessions
  // status CHECK constraint permits, so it is what actually comes back from
  // the API. Keyed as 'no-show' here, this entry never matched: the lookup
  // fell through to the 'scheduled' default and no-shows rendered as a blue
  // "Scheduled" badge.
  no_show: { label: 'No Show', color: 'var(--warning-text)', ink: 'var(--warning-text)', bg: 'var(--warning-bg)' },
};

const STATUS_ICONS: Record<string, React.ElementType> = {
  scheduled: Clock,
  completed: CheckCircle2,
  cancelled: XCircle,
  no_show: XCircle,
};

function fmtTime(t?: string) {
  if (!t) return '—';
  try {
    const d = new Date(`2000-01-01T${t}`);
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  } catch {
    return t.slice(0, 5);
  }
}

function fmtDate(d?: string) {
  if (!d) return '—';
  try {
    return new Date(d + 'T00:00:00').toLocaleDateString('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric',
    });
  } catch {
    return d;
  }
}

export default function PTSessionsPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [error, setError] = useState('');

  useEffect(() => {
    loadSessions();
  }, []);

  async function loadSessions() {
    setLoading(true);
    setError('');
    try {
      const trainersRes = (await api.pt.trainers()) as { data: any[] };
      const trainerArr = Array.isArray(trainersRes?.data) ? trainersRes.data : [];
      const all: Session[] = [];
      for (const t of trainerArr.slice(0, 20)) {
        try {
          const sRes = (await api.pt.sessions({ trainer_id: t.id })) as { data: any[] };
          const list = Array.isArray(sRes?.data) ? sRes.data : [];
          all.push(...list.map((s: any) => ({
            id: s.id, client_id: s.client_id,
            client_name: s.client_name || '',
            client_mobile: '',
            trainer_id: s.trainer_id,
            session_date: s.session_date ?? '',
            session_time: s.start_time || '',
            status: s.status,
            notes: s.notes,
            session_type: s.title,
          })));
        } catch { /* skip */ }
      }
      all.sort((a, b) => (b.session_date + 'T' + (b.session_time || ''))
        .localeCompare(a.session_date + 'T' + (a.session_time || '')));
      setSessions(all);
    } catch {
      setError('Failed to load sessions');
    } finally {
      setLoading(false);
    }
  }

  const filtered = sessions.filter(s => {
    if (statusFilter !== 'all' && s.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.client_name?.toLowerCase().includes(q) ||
      s.client_mobile?.includes(q)
    );
  });

  return (
    <Guard>
      <PageContainer>
        <PageHero
          icon={<Calendar size={20} />}
          title="Session History"
        />
        <PageActions>
          <Button
            variant="secondary"
            onClick={loadSessions}
            aria-label="Refresh sessions"
            iconLeft={<RefreshCw size={15} strokeWidth={2} className={loading ? 'animate-spin' : ''} />}
          >
            Refresh
          </Button>
        </PageActions>

        {/* Filters */}
        <div className="mb-5 flex flex-col gap-3">
          <div className="relative w-full">
            <SearchField
              label="Search by client name or mobile"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
            {['all', 'scheduled', 'completed', 'cancelled', 'no_show'].map(st => {
              const cfg = STATUS_STYLES[st] || { label: st, color: 'var(--text-muted)', ink: 'var(--text-muted)', bg: 'var(--bg-subtle)' };
              const active = statusFilter === st;
              return (
                <button key={st} onClick={() => setStatusFilter(st)}
                  className="shrink-0 rounded-full px-4 py-2 text-[12px] font-semibold transition-all duration-150"
                  style={{
                    background: active ? cfg.ink : 'var(--bg-subtle)',
                    color: active ? '#fff' : 'var(--text-muted)',
                    minHeight: 36,
                  }}
                >
                  {st === 'all' ? 'All' : cfg.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Session List */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-[var(--brand-glow)] border-t-[var(--brand)]" />
          </div>
        ) : error ? (
          <EmptyState
            icon={<XCircle className="h-6 w-6" />}
            title={error}
            action={<Button variant="secondary" size="sm" onClick={loadSessions}>Try again</Button>}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Calendar className="h-7 w-7" strokeWidth={1.5} />}
            title="No sessions found"
            description="Try a different search or status."
          />
        ) : (
          <div className="space-y-2">
            {filtered.map((s, i) => {
              const cfg = STATUS_STYLES[s.status] || STATUS_STYLES.scheduled;
              const Icon = STATUS_ICONS[s.status] || Clock;
              return (
                <m.div
                  key={s.id || i}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03, duration: 0.2 }}
                  className="group flex items-center gap-3 rounded-[16px] px-4 py-3.5 transition-all duration-200 active:scale-[0.985] hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)]"
                  style={{ ...cardSurface, minHeight: 72 }}
                >
                  {/* Status icon */}
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] transition-colors duration-200"
                    style={{ background: cfg.bg }}
                  >
                    <Icon size={18} style={{ color: cfg.color }} strokeWidth={1.5} />
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {s.client_name || 'Unknown Client'}
                    </p>
                    <div className="mt-0.5 flex items-center gap-3 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                      <span className="flex items-center gap-1">
                        <Calendar size={11} strokeWidth={1.5} />
                        {fmtDate(s.session_date)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock size={11} strokeWidth={1.5} />
                        {fmtTime(s.session_time)}
                      </span>
                      {s.session_type && (
                        <span className="flex items-center gap-1">
                          <Dumbbell size={11} strokeWidth={1.5} />
                          {s.session_type}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Status badge */}
                  <div
                    className="shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold"
                    style={{ background: cfg.bg, color: cfg.color }}
                  >
                    {cfg.label}
                  </div>
                </m.div>
              );
            })}
          </div>
        )}
      </PageContainer>
    </Guard>
  );
}
