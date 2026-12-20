'use client';

import { ChevronRight, AlertTriangle } from 'lucide-react';
import { DonutChart } from '@/components/ui';
import { fmtDate } from '@/lib/format';

const READINESS_STYLE: Record<string, { bg: string; color: string }> = {
  Excellent: { bg: 'rgb(var(--rgb-emerald-500) / 0.15)', color: 'var(--emerald-500)' },
  Good: { bg: 'rgb(var(--rgb-amber-500) / 0.15)', color: 'var(--amber-600)' },
  Average: { bg: 'rgb(var(--rgb-amber-500) / 0.15)', color: 'var(--amber-500)' },
  'Needs Improvement': { bg: 'rgb(var(--rgb-red-500) / 0.15)', color: 'var(--red-500)' },
  'High Risk': { bg: 'rgb(var(--rgb-red-600) / 0.18)', color: 'var(--red-600)' },
  'Insufficient data': { bg: 'var(--bg-subtle)', color: 'var(--text-muted)' },
};

interface AssessmentScoreCardProps {
  assessment: Record<string, unknown>;
  /** The row's score column, e.g. `lifestyle_score`. */
  scoreKey: string;
  /** The row's readiness-band column, e.g. `lifestyle_readiness`. */
  readinessKey: string;
  onClick: () => void;
}

/** One assessment in a client's history: score ring, date, readiness band. */
export function AssessmentScoreCard({ assessment, scoreKey, readinessKey, onClick }: AssessmentScoreCardProps) {
  const rawScore = assessment[scoreKey];
  const score = typeof rawScore === 'number' ? rawScore : null;
  const rawReadiness = assessment[readinessKey];
  const readiness = rawReadiness ? String(rawReadiness) : null;
  const style = readiness ? READINESS_STYLE[readiness] : null;
  const date = assessment.assessment_date ? fmtDate(assessment.assessment_date) : '—';
  const riskCount = Array.isArray(assessment.risk_factors) ? assessment.risk_factors.length : 0;

  return (
    <button
      type="button" onClick={onClick}
      className="flex w-full items-center gap-4 rounded-[20px] p-5 text-left transition-all hover:scale-[1.01]"
      style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: '0 4px 16px rgb(var(--rgb-gray-900) / 0.06)' }}
    >
      <div className="flex-shrink-0" style={{ width: 64 }}>
        <DonutChart
          data={[
            { name: 'Score', value: score ?? 0, color: 'var(--amber-500)' },
            { name: 'Remaining', value: 100 - (score ?? 0), color: 'var(--bg-subtle)' },
          ]}
          centerValue={<span style={{ fontSize: 13 }}>{score ?? '—'}</span>}
          hideLegend thin height={64}
        />
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-[14px] font-[760] text-[color:var(--text-primary)]">{date}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {readiness && style && (
            <span className="rounded-full px-2.5 py-0.5 text-[12px] font-[700]" style={{ background: style.bg, color: style.color }}>
              {readiness}
            </span>
          )}
          {riskCount > 0 && (
            <span className="flex items-center gap-1 text-[12px] font-[600]" style={{ color: 'var(--red-600)' }}>
              <AlertTriangle size={11} /> {riskCount} risk{riskCount > 1 ? 's' : ''}
            </span>
          )}
        </div>
      </div>

      <ChevronRight size={16} style={{ color: 'var(--border-2)', flexShrink: 0 }} />
    </button>
  );
}

export default AssessmentScoreCard;
