'use client';

import type { ReactNode } from 'react';
import { History, Plus } from 'lucide-react';
import { WizardPrimaryButton } from './AssessmentWizardFrame';

interface AssessmentHistoryListProps {
  assessments: Record<string, unknown>[];
  renderCard: (assessment: Record<string, unknown>) => ReactNode;
  renderComparison?: (initial: Record<string, unknown>, latest: Record<string, unknown>) => ReactNode;
  emptyLabel: string;
  onNew: () => void;
  /** "Assessment History" by default; Goals and PAR-Q call it their own thing. */
  historyLabel?: string;
  emptyActionLabel?: string;
  /** A notice that belongs above the comparison/history, e.g. the PAR-Q
   *  screening gate preview. */
  beforeList?: ReactNode;
  /** A journey hand-off or similar, below the history. */
  afterList?: ReactNode;
}

/** The list half of an assessment module: initial-vs-latest comparison and
 *  the client's history, shared by every module that keeps a list of records. */
export function AssessmentHistoryList({
  assessments, renderCard, renderComparison, emptyLabel, onNew,
  historyLabel = 'Assessment History', emptyActionLabel = 'Start First Assessment', beforeList, afterList,
}: AssessmentHistoryListProps) {
  const sorted = [...assessments].sort((a, b) =>
    String(b.assessment_date ?? '').localeCompare(String(a.assessment_date ?? '')));
  const initial = sorted[sorted.length - 1];
  const latest = sorted[0];

  return (
    <>
      {beforeList}
      {sorted.length >= 2 && renderComparison?.(initial, latest)}

      <div className="space-y-3">
        {sorted.length === 0 && (
          <div className="rounded-[20px] p-10 text-center" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <p className="text-[14px] font-[600] text-[color:var(--text-muted)]">{emptyLabel}</p>
            <WizardPrimaryButton className="mt-4" iconLeft={<Plus size={14} />} onClick={onNew}>
              {emptyActionLabel}
            </WizardPrimaryButton>
          </div>
        )}
        {sorted.length > 0 && (
          <div className="flex items-center gap-2 px-1">
            <History size={14} style={{ color: 'var(--text-muted)' }} />
            <p className="text-[12.5px] font-[700] text-[color:var(--text-muted)]">{historyLabel}</p>
          </div>
        )}
        {sorted.map(renderCard)}
      </div>
      {afterList}
    </>
  );
}

export default AssessmentHistoryList;
