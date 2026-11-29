'use client';
/**
 * Member — Fitness Testing.
 *
 * The member's own assessment results, read-only. Everything here was stored
 * by the trainer's scoring engine: the page divides each step by the
 * denominator the battery actually measured and asks `tierForScore` for a
 * label, but it never re-scores a test and has no control that writes anything.
 *
 * All seven framework categories are shown in step order. A category with no
 * stored points is "not assessed" — it is never rendered as a zero and never
 * silently folded into the overall score.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import Guard from '@/components/Guard';
import MemberShell from '@/components/member/MemberShell';
import {
  EmptyState, LoadError, MC, PageSkeleton, PageTitle, Section, longDate,
} from '@/components/member/MemberUI';
import AssessmentHistory from '@/components/member/fitness/AssessmentHistory';
import FitnessCategoryCard from '@/components/member/fitness/FitnessCategoryCard';
import FitnessOverview from '@/components/member/fitness/FitnessOverview';
import { categoriesFrom, type CategoryKey } from '@/components/member/fitness/domains';
import { api } from '@/lib/api';
import type { MeFitnessHistory } from '@/lib/api';

function FitnessBody() {
  const [data, setData] = useState<MeFitnessHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<CategoryKey | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const res = await api.me.fitnessTests();
      const next = res.data;
      setData(next);
      setSelectedId(next.assessments[0]?.id ?? null);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const assessments = useMemo(() => data?.assessments ?? [], [data]);
  const selected = assessments.find((a) => a.id === selectedId) ?? assessments[0];
  const categories = useMemo(
    () => (selected ? categoriesFrom(selected, data?.client?.gender ?? null) : []),
    [selected, data?.client?.gender],
  );

  useEffect(() => { setOpenKey(null); }, [selectedId]);

  const handleMarker = useCallback((key: CategoryKey) => {
    setOpenKey(key);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    window.requestAnimationFrame(() => {
      document.getElementById(`fitness-category-${key}`)?.scrollIntoView?.({
        behavior: reduce ? 'auto' : 'smooth',
        block: 'center',
      });
    });
  }, []);

  const isLatest = assessments[0]?.id === selected?.id;
  const latestDate = selected?.assessment_date ? longDate(selected.assessment_date) : null;

  return (
    <>
      <PageTitle
        accent="progress"
        icon={<ClipboardCheck size={20} />}
        title="Fitness testing"
        sub={latestDate ? `${isLatest ? 'Latest test' : 'Viewing'} ${latestDate}` : 'Your results, explained'}
      />

      {loading ? (
        <PageSkeleton />
      ) : failed ? (
        <LoadError what="fitness results" onRetry={() => void load()} />
      ) : assessments.length === 0 || !selected ? (
        <EmptyState
          icon={<ClipboardCheck size={20} />}
          title="No fitness test yet"
          body="Your first seven-step assessment is your baseline. Your trainer records it at the studio, and the results appear here."
        />
      ) : (
        <>
          <FitnessOverview
            assessment={selected}
            categories={categories}
            openKey={openKey}
            onMarker={handleMarker}
          />

          <Section
            title="Seven fitness categories"
            aside={<span className="text-[10px] font-[650]" style={{ color: MC.muted }}>Tap for details</span>}
          >
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {categories.map((category) => (
                <FitnessCategoryCard
                  key={category.key}
                  category={category}
                  date={selected.assessment_date}
                  open={openKey === category.key}
                  onToggle={() => setOpenKey((current) => (current === category.key ? null : category.key))}
                />
              ))}
            </div>
          </Section>

          <AssessmentHistory
            assessments={assessments}
            selectedId={selected.id}
            gender={data?.client?.gender ?? null}
            onSelect={setSelectedId}
          />

          <p className="mb-2 px-1 text-[11px] leading-relaxed" style={{ color: MC.muted }}>
            Your trainer records these tests at the studio. This page is a read-only view of what they measured.
          </p>
        </>
      )}
    </>
  );
}

export default function MemberFitnessPage() {
  return (
    <Guard role="member">
      <MemberShell>
        <FitnessBody />
      </MemberShell>
    </Guard>
  );
}
