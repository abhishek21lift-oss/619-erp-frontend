'use client';

import { Section, Card, longDate } from '@/components/member/MemberUI';
import { spectrum } from '@/components/member/memberTheme';
import { scoreNum } from '@/lib/fitness-calculations';
import type { MeFitnessAssessment } from '@/lib/api';
import BodyScoreMap from './BodyScoreMap';
import {
  assessedCount, assessmentLabel, assessmentState, overallStatus,
  type CategoryKey, type FitnessCategory,
} from './domains';
import { FitnessPill, toneForTier } from './FitnessPill';

const RING = 120;
const STROKE = 11;

function ScoreRing({ score }: { score: number | null }) {
  const r = (RING - STROKE) / 2;
  const pct = score == null ? 0 : Math.max(0, Math.min(100, score));
  const center = RING / 2;

  return (
    <div className="relative shrink-0" style={{ width: RING, height: RING }}>
      <svg
        width={RING}
        height={RING}
        viewBox={`0 0 ${RING} ${RING}`}
        role="img"
        aria-label={score == null ? 'Overall fitness score not available' : `Overall fitness score ${score} out of 100`}
      >
        <defs>
          <linearGradient id="member-fitness-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={spectrum.pink[500]} />
            <stop offset="55%" stopColor={spectrum.violet[500]} />
            <stop offset="100%" stopColor={spectrum.cyan[500]} />
          </linearGradient>
        </defs>
        <circle cx={center} cy={center} r={r} fill="none" stroke="var(--border)" strokeWidth={STROKE} opacity="0.55" />
        <circle
          cx={center} cy={center} r={r} fill="none" stroke="url(#member-fitness-ring)" strokeWidth={STROKE}
          strokeLinecap="round" pathLength={100} transform={`rotate(-90 ${center} ${center})`}
          strokeDasharray={`${pct} 100`}
        />
      </svg>
      <div aria-hidden className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[31px] font-[850] leading-none tabular-nums tracking-[-0.04em]" style={{ color: 'var(--text-primary)' }}>
          {score ?? '—'}
        </span>
        <span className="mt-1 text-[9.5px] font-[720] uppercase tracking-[0.1em]" style={{ color: 'var(--text-muted)' }}>
          / 100
        </span>
      </div>
    </div>
  );
}

export default function FitnessOverview({
  assessment,
  categories,
  openKey,
  onMarker,
}: {
  assessment: MeFitnessAssessment;
  categories: FitnessCategory[];
  openKey?: CategoryKey | null;
  onMarker?: (key: CategoryKey) => void;
}) {
  const overall = scoreNum(assessment.overall_fitness_score);
  const points = scoreNum(assessment.overall_points);
  const max = scoreNum(assessment.overall_max);
  const available = assessedCount(categories);
  const state = assessmentState(assessment, categories);
  const status = overallStatus(assessment, categories);
  const date = longDate(assessment.assessment_date);

  const statusTone = state === 'complete' && assessment.tier
    ? toneForTier(assessment.tier)
    : status.tone;

  const coverageText = state === 'complete'
    ? 'All seven categories measured. The score is comparable.'
    : state === 'reduced'
      ? `All seven categories measured, but this battery offered ${max == null ? 'fewer than 100' : max} of 100 points. The score is scaled over the points available.`
      : 'Unmeasured categories are excluded from the score. They are never counted as zero.';

  return (
    <Section
      title="Fitness overview"
      aside={<span className="text-[10px] font-[650]" style={{ color: 'var(--text-muted)' }}>{assessmentLabel(assessment.assessment_type)}</span>}
    >
      <Card className="p-4">
        <div className="flex items-center gap-4">
          <ScoreRing score={overall} />
          <div className="min-w-0 flex-1">
            <p className="text-[9.5px] font-[760] uppercase tracking-[0.11em]" style={{ color: 'var(--text-muted)' }}>
              Overall fitness score
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <FitnessPill label={status.label} tone={statusTone} />
            </div>
            <p className="mt-2 text-[11.5px] font-[600]" style={{ color: 'var(--text-secondary)' }}>
              {assessmentLabel(assessment.assessment_type)}
              {date ? ` · ${date}` : ''}
            </p>
            <p className="mt-1.5 text-[10.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
              {points != null && max != null
                ? `Scored ${points} of ${max} available points${state === 'complete' ? '' : ', scaled to 100'}.`
                : 'No points breakdown is stored for this test.'}
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-[14px] px-3 py-3" style={{ background: 'var(--bg-subtle)' }}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-[760] uppercase tracking-[0.09em]" style={{ color: 'var(--text-muted)' }}>
              Assessment coverage
            </p>
            <p className="text-[11px] font-[760] tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {available} of {categories.length}
            </p>
          </div>
          <div className="mt-2 flex gap-1" aria-hidden>
            {categories.map((c) => (
              <span
                key={c.key}
                className="h-1.5 flex-1 rounded-full"
                style={{ background: c.assessed ? c.color : 'var(--border)' }}
              />
            ))}
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed" style={{ color: state === 'partial' ? 'var(--warning-text)' : 'var(--text-muted)' }}>
            {coverageText}
          </p>
        </div>

        <div className="mt-3 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
          <BodyScoreMap categories={categories} openKey={openKey} onSelect={onMarker} />
        </div>
      </Card>
    </Section>
  );
}
