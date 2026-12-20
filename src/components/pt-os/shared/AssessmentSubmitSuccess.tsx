'use client';

import { CheckCircle2, Download, Printer, Mail } from 'lucide-react';
import { Button } from '@/components/ui';
import JourneyNextButton from '@/components/pt-os/client/JourneyNextButton';
import type { JourneyStepKey } from '@/lib/journey';
import { downloadPdf, viewPdf } from '@/lib/pdf-actions';

interface AssessmentSubmitSuccessProps {
  heading: string;
  message: string;
  clientId: string;
  /** The journey step this record completes, for "Continue to …". */
  current: JourneyStepKey;
  pdfUrl?: string;
  pdfTitle: string;
  pdfFilename: string;
  mailSubject: string;
  mailIntro: string;
  /** Shown when PDF generation has not finished yet. */
  pendingNote: string;
}

/** The post-submit screen shared by PAR-Q and Informed Consent. */
export function AssessmentSubmitSuccess({
  heading, message, clientId, current, pdfUrl, pdfTitle, pdfFilename,
  mailSubject, mailIntro, pendingNote,
}: AssessmentSubmitSuccessProps) {
  const mailBody = encodeURIComponent(`${mailIntro}${pdfUrl ? `\n\nSigned PDF: ${pdfUrl}` : ''}`);

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center py-10 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full" style={{ background: 'rgb(var(--rgb-emerald-500) / 0.12)' }}>
        <CheckCircle2 size={32} style={{ color: 'var(--emerald-500)' }} />
      </div>
      <h1 className="mt-5 text-[24px] font-[860] tracking-[-0.02em]" style={{ color: 'var(--text-primary)' }}>{heading}</h1>
      <p className="mt-2 text-[13.5px]" style={{ color: 'var(--text-muted)' }}>{message}</p>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Button
          iconLeft={<Download size={14} />} disabled={!pdfUrl}
          onClick={() => { if (pdfUrl) void downloadPdf(pdfUrl, pdfFilename); }}
        >
          Download PDF
        </Button>
        <Button
          variant="outline" iconLeft={<Printer size={14} />} disabled={!pdfUrl}
          onClick={() => { if (pdfUrl) viewPdf(pdfUrl, pdfTitle); }}
        >
          Print
        </Button>
        <Button
          variant="outline" iconLeft={<Mail size={14} />}
          onClick={() => { window.location.href = `mailto:?subject=${encodeURIComponent(mailSubject)}&body=${mailBody}`; }}
        >
          Email
        </Button>
      </div>
      {!pdfUrl && (
        <p className="mt-3 text-[12px]" style={{ color: 'var(--text-disabled)' }}>{pendingNote}</p>
      )}

      <JourneyNextButton className="mt-8" clientId={clientId} current={current} />
    </div>
  );
}

export default AssessmentSubmitSuccess;
