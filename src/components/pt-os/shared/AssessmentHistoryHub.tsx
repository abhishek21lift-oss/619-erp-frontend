'use client';

import type { ReactNode } from 'react';
import { AlertCircle, Plus } from 'lucide-react';
import { Button, PageActions, PageHero } from '@/components/ui';
import { AssessmentLoading } from './AssessmentWizardFrame';
import { AssessmentHistoryList } from './AssessmentHistoryList';

interface AssessmentHistoryHubProps {
  title: string;
  icon: ReactNode;
  emptyLabel: string;
  loading: boolean;
  loadError: string;
  onRetry: () => void;
  onNew: () => void;
  assessments: Record<string, unknown>[];
  renderCard: (assessment: Record<string, unknown>) => ReactNode;
  renderComparison?: (initial: Record<string, unknown>, latest: Record<string, unknown>) => ReactNode;
  newLabel?: string;
  historyLabel?: string;
  emptyActionLabel?: string;
  /** A notice above the comparison/history, e.g. the PAR-Q screening preview. */
  beforeList?: ReactNode;
  afterList?: ReactNode;
}

/** The list half of an assessment module: loading/error states, hero, the
 *  initial-vs-latest comparison and the client's assessment history. */
export function AssessmentHistoryHub({
  title, icon, emptyLabel, loading, loadError, onRetry, onNew,
  assessments, renderCard, renderComparison,
  newLabel = 'New Assessment', historyLabel, emptyActionLabel, beforeList, afterList,
}: AssessmentHistoryHubProps) {
  if (loading) return <AssessmentLoading />;
  if (loadError) {
    return (
      <div className="mx-auto max-w-md py-24 text-center">
        <AlertCircle size={32} style={{ color: 'var(--red-500)', margin: '0 auto 12px' }} />
        <p className="text-[14px] font-[600] text-[color:var(--text-secondary)]">{loadError}</p>
        <Button variant="outline" className="mt-4" onClick={onRetry}>Retry</Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl py-6 space-y-5">
      <PageHero icon={icon} title={title} />
      <PageActions>
        <Button iconLeft={<Plus size={14} />} onClick={onNew}>
          {newLabel}
        </Button>
      </PageActions>

      <AssessmentHistoryList
        assessments={assessments}
        renderCard={renderCard}
        renderComparison={renderComparison}
        emptyLabel={emptyLabel}
        emptyActionLabel={emptyActionLabel}
        onNew={onNew}
        historyLabel={historyLabel}
        beforeList={beforeList}
        afterList={afterList}
      />
    </div>
  );
}

export default AssessmentHistoryHub;
