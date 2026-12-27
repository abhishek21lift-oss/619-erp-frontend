'use client';

import type { ReactNode } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Button, PageContainer, PageHero } from '@/components/ui';
import { FormCard } from '@/components/ui/form';
import type { ButtonProps } from '@/components/ui';
import StepperTimeline from './StepperTimeline';

/** The brand CTA every assessment wizard's primary action uses. */
export const WIZARD_PRIMARY_STYLE = {
  background: 'linear-gradient(135deg, var(--brand), var(--brand-lo))',
  color: '#fff',
} as const;

/** A primary action in the wizard footer, so the gradient is defined once. */
export function WizardPrimaryButton({ style, ...props }: ButtonProps) {
  return <Button {...props} className="rounded-full" style={{ ...WIZARD_PRIMARY_STYLE, ...style }} />;
}

/** The full-page spinner every assessment page shows while it loads. */
export function AssessmentLoading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Loader2 size={28} className="animate-spin" style={{ color: 'var(--brand-lo)' }} />
    </div>
  );
}

interface AssessmentWizardFrameProps<Id extends number> {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  steps?: readonly { id: Id; label: string }[];
  current?: Id;
  onStep?: (id: Id) => void;
  /** Review/summary screens hide the stepper. */
  reviewMode?: boolean;
  onBack: () => void;
  backDisabled?: boolean;
  onSaveDraft?: () => void;
  saveDraftDisabled?: boolean;
  saveDraftLoading?: boolean;
  onDelete?: () => void;
  deleteDisabled?: boolean;
  /** The wizard's primary actions, right side of the footer. */
  actions: ReactNode;
  /** Post-save screens keep the hero but drop the sticky footer. */
  hideFooter?: boolean;
  children: ReactNode;
}

/**
 * The wizard half of an assessment module: constrained hero + stepper, the
 * step body, and the sticky footer. Every assessment page used to copy this
 * markup (including the same inline brand gradient) — the shape lives here now.
 */
export function AssessmentWizardFrame<Id extends number>({
  icon, title, subtitle, steps, current, onStep, reviewMode = false,
  onBack, backDisabled, onSaveDraft, saveDraftDisabled, saveDraftLoading,
  onDelete, deleteDisabled, actions, hideFooter = false, children,
}: AssessmentWizardFrameProps<Id>) {
  return (
    <PageContainer>
      <div className="mx-auto max-w-[832px] pt-1">
        <PageHero icon={icon} title={title} subtitle={subtitle}>
          {!reviewMode && steps && current != null && onStep && (
            <StepperTimeline steps={steps} current={current} onStep={onStep} />
          )}
        </PageHero>
      </div>

      <div className="mx-auto max-w-[832px] py-6 space-y-5">
        {reviewMode ? children : <FormCard>{children}</FormCard>}
      </div>

      {!hideFooter && (
      <div
        className="page-action-bar"
        style={{ background: 'var(--canvas-quiet, var(--bg-card))', borderTop: '1px solid var(--border)' }}
      >
        <div className="mx-auto max-w-[832px] px-5 sm:px-8 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button variant="outline" iconLeft={<ArrowLeft size={14} />} onClick={onBack} disabled={backDisabled}>
              Back
            </Button>
            {onDelete && (
              <Button variant="ghost" onClick={onDelete} disabled={deleteDisabled} style={{ color: 'var(--danger-text)' }}>
                Delete
              </Button>
            )}
          </div>
          <div className="flex items-center gap-3">
            {onSaveDraft && (
              <Button variant="ghost" onClick={onSaveDraft} disabled={saveDraftDisabled} loading={saveDraftLoading}>
                Save Draft
              </Button>
            )}
            {actions}
          </div>
        </div>
      </div>
      )}
    </PageContainer>
  );
}

export default AssessmentWizardFrame;
