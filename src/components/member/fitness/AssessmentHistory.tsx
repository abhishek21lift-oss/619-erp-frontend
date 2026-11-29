'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, GitCompare, Minus } from 'lucide-react';
import {
  CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Card, Section, longDate } from '@/components/member/MemberUI';
import { scoreNum } from '@/lib/fitness-calculations';
import type { MeFitnessAssessment } from '@/lib/api';
import { ProgressComparison } from '@/components/pt-os/fitness-testing/ProgressComparison';
import { assessmentLabel, assessmentState, categoriesFrom, overallDelta } from './domains';
import { FitnessPill } from './FitnessPill';

function shortDate(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function TrendChart({ points }: { points: { date: string; label: string; value: number }[] }) {
  const summary = points.map((p) => `${p.label}: ${p.value} of 100`).join(', ');
  return (
    <div className="h-[164px] w-full" role="img" aria-label={`Overall score over time. ${summary}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 10, right: 10, bottom: 0, left: -18 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} width={34} />
          <Tooltip
            contentStyle={{
              background: 'var(--bg-elevated)', border: '1px solid var(--border)',
              borderRadius: 10, fontSize: 12, color: 'var(--text-primary)',
            }}
            formatter={(value) => [`${value}/100`, 'Overall score']}
          />
          <Line
            type="monotone" dataKey="value" stroke="var(--brand)" strokeWidth={2}
            dot={{ r: 3, fill: 'var(--brand)' }} isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function Delta({ value }: { value: number | 'not-comparable' }) {
  if (value === 'not-comparable') {
    return (
      <span className="text-[10px] font-[650]" style={{ color: 'var(--text-muted)' }}>
        Coverage differs
      </span>
    );
  }
  const tone = value === 0 ? 'var(--text-muted)' : value > 0 ? 'var(--success-text)' : 'var(--danger-text)';
  const Icon = value === 0 ? Minus : value > 0 ? ArrowUp : ArrowDown;
  return (
    <span className="inline-flex items-center gap-0.5 text-[10.5px] font-[740] tabular-nums" style={{ color: tone }}>
      <Icon size={11} aria-hidden />
      {value > 0 ? '+' : ''}{value}
      <span className="sr-only"> points versus previous test</span>
    </span>
  );
}

export default function AssessmentHistory({
  assessments,
  selectedId,
  gender,
  onSelect,
}: {
  assessments: MeFitnessAssessment[];
  selectedId: string;
  gender: string | null;
  onSelect: (id: string) => void;
}) {
  const [compareOpen, setCompareOpen] = useState(false);
  // Default to the previous test against the one on screen: comparing the
  // oldest (possibly partial) test against the latest reads as missing data,
  // not as progress.
  const [compareA, setCompareA] = useState(assessments[1]?.id ?? assessments[0]?.id ?? '');
  const [compareB, setCompareB] = useState(selectedId);

  useEffect(() => { setCompareB(selectedId); }, [selectedId]);

  const trend = useMemo(
    () => assessments
      .filter((a) => scoreNum(a.overall_fitness_score) != null && a.assessment_date)
      .map((a) => ({
        date: a.assessment_date as string,
        label: shortDate(a.assessment_date as string),
        value: scoreNum(a.overall_fitness_score) as number,
      }))
      .reverse(),
    [assessments],
  );

  const first = assessments.find((a) => a.id === compareA);
  const second = assessments.find((a) => a.id === compareB);
  const canCompare = Boolean(first && second && first.id !== second.id);
  const firstIndex = first ? assessments.findIndex((a) => a.id === first.id) : -1;
  const secondIndex = second ? assessments.findIndex((a) => a.id === second.id) : -1;
  // Newest first, so the higher index is the older test. The comparison
  // component always reads older → newer.
  const older = firstIndex > secondIndex ? first : second;
  const newer = firstIndex > secondIndex ? second : first;

  return (
    <Section
      title="Assessment history"
      aside={<span className="text-[10px] font-[650] tabular-nums" style={{ color: 'var(--text-muted)' }}>{assessments.length} {assessments.length === 1 ? 'test' : 'tests'}</span>}
    >
      {trend.length >= 2 && (
        <Card className="mb-2.5 px-2 pb-1 pt-3">
          <TrendChart points={trend} />
        </Card>
      )}

      <Card>
        {assessments.map((a, i) => {
          const score = scoreNum(a.overall_fitness_score);
          const max = scoreNum(a.overall_max);
          const active = a.id === selectedId;
          const previous = assessments[i + 1];
          const delta = overallDelta(a, previous);
          const state = assessmentState(a, categoriesFrom(a, gender));
          const status = max == null
            ? 'Legacy'
            : state === 'complete' ? 'Complete' : state === 'reduced' ? 'All categories' : 'Partial';
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => onSelect(a.id)}
              aria-pressed={active}
              className="flex min-h-[58px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand)]"
              style={{
                borderBottom: i === assessments.length - 1 ? undefined : '1px solid var(--border)',
                background: active ? 'var(--brand-soft)' : undefined,
              }}
            >
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[12.5px] font-[740]" style={{ color: 'var(--text-primary)' }}>
                    {longDate(a.assessment_date) ?? 'Date not recorded'}
                  </span>
                  {i === 0 && <FitnessPill label="Latest" tone="brand" />}
                  {status && (
                    <FitnessPill
                      label={status}
                      tone={status === 'Complete' ? 'good' : status === 'All categories' ? 'brand' : status === 'Partial' ? 'warning' : 'neutral'}
                    />
                  )}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  <span>{assessmentLabel(a.assessment_type)}</span>
                  {delta != null && <Delta value={delta} />}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-[15px] font-[820] leading-none tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {score == null ? '—' : score}
                </span>
                <span className="mt-1 block text-[9px] font-[650] uppercase tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
                  / 100
                </span>
              </span>
            </button>
          );
        })}
      </Card>

      {assessments.length >= 2 && (
        <div className="mt-2.5">
          <button
            type="button"
            onClick={() => setCompareOpen((v) => !v)}
            aria-expanded={compareOpen}
            aria-controls="fitness-compare-panel"
            className="inline-flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[14px] px-3.5 text-[11.5px] font-[740] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-brand)' }}
          >
            <span className="inline-flex items-center gap-2">
              <GitCompare size={14} aria-hidden />
              Compare two assessments
            </span>
            <ChevronDown
              size={14}
              aria-hidden
              className={`transition-transform duration-150 motion-reduce:transition-none ${compareOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {compareOpen && (
            <div id="fitness-compare-panel" className="mt-2.5">
              <Card className="p-3">
                <div className="grid grid-cols-2 gap-2">
                  <label className="min-w-0">
                    <span className="mb-1 block text-[9.5px] font-[740] uppercase tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
                      First test
                    </span>
                    <select
                      value={compareA}
                      onChange={(e) => setCompareA(e.target.value)}
                      className="min-h-[44px] w-full rounded-[12px] px-2 text-[12px] font-[650]"
                      style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
                    >
                      {assessments.map((a) => (
                        <option key={a.id} value={a.id}>
                          {longDate(a.assessment_date) ?? '—'} · {assessmentLabel(a.assessment_type)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="min-w-0">
                    <span className="mb-1 block text-[9.5px] font-[740] uppercase tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
                      Second test
                    </span>
                    <select
                      value={compareB}
                      onChange={(e) => setCompareB(e.target.value)}
                      className="min-h-[44px] w-full rounded-[12px] px-2 text-[12px] font-[650]"
                      style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
                    >
                      {assessments.map((a) => (
                        <option key={a.id} value={a.id}>
                          {longDate(a.assessment_date) ?? '—'} · {assessmentLabel(a.assessment_type)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {!canCompare && (
                  <p className="mt-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Choose two different tests to compare them.
                  </p>
                )}
              </Card>
              {canCompare && older && newer && (
                <div className="mt-2.5">
                  <ProgressComparison
                    initial={older as unknown as Record<string, unknown>}
                    latest={newer as unknown as Record<string, unknown>}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Section>
  );
}
