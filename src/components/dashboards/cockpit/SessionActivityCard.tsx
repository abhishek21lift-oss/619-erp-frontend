'use client';

// The dashboard's Session Activity card. Kept out of PtOsDashboard.tsx so the
// home screen composes cockpit cards instead of owning every detail.

import { m } from 'framer-motion';
import { Activity } from 'lucide-react';
import { palette, identity } from '@/lib/palette';
import {
  pastel as vivid, enamelFill, wellSurface, type EnamelTone,
} from '@/components/dashboards/pastelTheme';
import type { OpsData } from '@/components/dashboards/PtOsDashboard';
import { Glass, Skel, TrendBadge } from './dashboardShared';

const C = {
  primary: vivid.ink,
  success: palette.emerald[500],
  successText: palette.emerald[700],
  warningText: palette.amber[700],
  ink: vivid.ink,
  muted: vivid.muted,
};

const TRAINER_COLORS = identity;

export default function SessionActivityCard({ ops, loading }: { ops: OpsData | null | undefined; loading: boolean }) {
  const stats = ops?.session_stats;
  const trainerSessions = ops?.trainer_sessions ?? [];
  const completionRate = stats && stats.this_month_total > 0
    ? (stats.this_month_completed / stats.this_month_total) * 100 : null;
  const momDelta = stats && stats.last_month_completed_to_date > 0
    ? ((stats.this_month_completed - stats.last_month_completed_to_date)
      / stats.last_month_completed_to_date) * 100
    : null;
  const maxCompleted = Math.max(...trainerSessions.map(t => t.completed), 1);
  // A solo studio has nobody to compare against, and "Unassigned" is not a
  // person — it is the SQL label for a session whose client had no trainer on
  // record. Rendering that as "Unassigned 11 done · Abhishek 0 done" blames
  // the trainer for work they did. Show the breakdown only when there are two
  // named trainers, or when the one named trainer and the unassigned bucket
  // both hold completed work.
  const namedTrainers = trainerSessions.filter((t) => t.trainer_name !== 'Unassigned');
  const showTrainerBreakdown = namedTrainers.length > 1
    || (namedTrainers.length === 1
      && namedTrainers[0].completed > 0
      && trainerSessions.length > 1);

  return (
    <Glass className="p-4 sm:p-5" wash={vivid.greenDeep}>
      <div className="flex items-center justify-between mb-3.5">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-[15px] shrink-0"
            style={enamelFill('green')}>
            <Activity size={19} />
          </span>
          <div>
            <h3 className="text-[17px] sm:text-[18px] font-[840] tracking-[-0.025em]" style={{ color: C.ink }}>Session Activity</h3>
            <p className="text-[12px] font-[500]" style={{ color: C.muted }}>Workouts logged this month</p>
          </div>
        </div>
        {momDelta !== null && (
          <div className="flex shrink-0 flex-col items-end gap-0.5">
            <TrendBadge pct={momDelta} />
            {/* The comparison is equal-period: this month so far against last
                month up to the same day. Unlabelled, the same percentage read
                as a full-month comparison and distorted a normal month. */}
            <span className="text-[12px] font-[600]" style={{ color: C.muted }}>
              vs same point last mo.
            </span>
          </div>
        )}
      </div>

      {loading && !ops && <div className="space-y-2">{[1,2,3].map(i=><Skel key={i} h="h-10" r="rounded-[12px]" />)}</div>}

      {stats && (
        <>
          {/* Three counts off the workout log — sessions STARTED this month,
              the subset FINISHED, and last month's finished total up to the
              same day, so the tile and the badge share one basis.

              They used to come off pt_sessions, the booking diary, where
              nothing ever moves a row past 'scheduled': Done and Last month
              were counting a status no code path writes, so both read 0 next
              to a real Total however many workouts the studio ran. Finishing a
              workout sets workout_sessions.status, which is where these count
              from now.

              Number in ink, label muted, hue only on the marker beside it —
              a 20px figure set in a tint of its own colour was the least
              readable text on the card. */}
          <div className="grid grid-cols-3 gap-2 mb-3.5">
            {[
              { label: 'Total',    value: stats.this_month_total,     color: C.primary },
              { label: 'Done',     value: stats.this_month_completed, color: C.success },
              { label: 'Last mo. to date', value: stats.last_month_completed_to_date, color: palette.indigo[700] },
            ].map(t => (
              <div key={t.label} className="rounded-[16px] p-2.5" style={wellSurface}>
                <p className="mb-0.5 flex items-center gap-1 text-[12px] font-[700] uppercase tracking-[0.06em]" style={{ color: C.muted }}>
                  <span className="h-[6px] w-[6px] shrink-0 rounded-full" style={{ background: t.color }} aria-hidden />
                  {t.label}
                </p>
                <p className="text-[20px] font-[860] tracking-[-0.02em] tabular-nums" style={{ color: C.ink }}>{t.value}</p>
              </div>
            ))}
          </div>

          {completionRate !== null && (
            <div className="mb-4">
              <div className="flex justify-between mb-1.5">
                <span className="text-[12px] font-[650]" style={{ color: C.muted }}>Completion rate</span>
                <span className="text-[12px] font-[750]" style={{ color: C.successText }}>{completionRate.toFixed(0)}%</span>
              </div>
              <div className="h-2 rounded-full overflow-hidden" style={{ background: `color-mix(in srgb, ${vivid.greenDeep} 14.9%, transparent)` }}>
                <m.div className="h-full rounded-full" style={{ background: `linear-gradient(90deg, ${vivid.greenDeep}, ${vivid.green})` }}
                  initial={{ width: 0 }} animate={{ width: `${completionRate}%` }}
                  transition={{ duration: 0.8, ease: [0.16,1,0.3,1] }} />
              </div>
            </div>
          )}

          {showTrainerBreakdown && (
            <div className="space-y-2.5">
              <p className="text-[12px] font-[700] uppercase tracking-[0.08em]" style={{ color: C.muted }}>By Trainer</p>
              {trainerSessions.map((t, i) => {
                const color = TRAINER_COLORS[i % TRAINER_COLORS.length];
                const pct = (t.completed / maxCompleted) * 100;
                return (
                  <m.div key={t.trainer_name}
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.06 }}>
                    <div className="mb-1 flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                      <span className="min-w-0 flex-1 truncate text-[12px] font-[640]" style={{ color: C.ink }}>{t.trainer_name}</span>
                      <div className="ml-auto flex items-center gap-x-1.5 text-[12px] font-[650]">
                        <span style={{ color: C.successText }}>{t.completed} done</span>
                        {t.scheduled > 0 && <span style={{ color: C.primary }}>{t.scheduled} booked</span>}
                        {t.missed > 0 && <span style={{ color: C.warningText }}>{t.missed} missed</span>}
                      </div>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: `color-mix(in srgb, ${color} 8.24%, transparent)` }}>
                      <m.div className="h-full rounded-full" style={{ background: color }}
                        initial={{ width: 0 }} animate={{ width: `${pct}%` }}
                        transition={{ delay: 0.2 + i*0.06, duration: 0.55, ease: [0.16,1,0.3,1] }} />
                    </div>
                  </m.div>
                );
              })}
            </div>
          )}
        </>
      )}
    </Glass>
  );
}
