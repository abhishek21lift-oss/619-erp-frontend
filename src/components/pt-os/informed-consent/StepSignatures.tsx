'use client';

import { FileSignature } from 'lucide-react';
import FloatInput from '@/components/ui/FloatInput';
import SignaturePad from '@/components/pt-os/shared/SignaturePad';
import type { InformedConsentFormData } from './types';

interface StepSignaturesProps {
  form: InformedConsentFormData;
  set: <K extends keyof InformedConsentFormData>(key: K, val: InformedConsentFormData[K]) => void;
  error?: string;
  /** Remote signing: the client signs now, the trainer countersigns later.
   *  Showing the trainer's pad here would ask for a signature nobody in the
   *  room can give. */
  clientOnly?: boolean;
}

export function StepSignatures({ form, set, error, clientOnly = false }: StepSignaturesProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'var(--gray-900)' }}>
          <FileSignature size={20} color="var(--indigo-300)" />
        </div>
        <div>
          <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-[color:var(--text-primary)] leading-none">Digital Signatures</h2>
          <p className="text-[13px] text-[color:var(--text-muted)] mt-1.5">
            {clientOnly
              ? 'Sign below. Your trainer countersigns after you submit.'
              : 'Step 3 of 3 — client and trainer signatures are required.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <SignaturePad label="Client Signature" value={form.clientSignature} onChange={(v) => set('clientSignature', v)} required />
        {!clientOnly && (
          <SignaturePad label="Trainer Signature" value={form.trainerSignature} onChange={(v) => set('trainerSignature', v)} required />
        )}
      </div>

      {/* Moved here from step 1, where it dated a signature that is now
          captured on this step. It defaults to today and is editable, because
          a consent signed on paper at the counter and entered in the evening
          is dated the day it was signed, not the day it was typed — within
          the last 7 days, never ahead of today (the API holds the same line).
          Remote signing is dated by the server, so there is nothing to edit. */}
      {!clientOnly && (
        <div className="sm:max-w-[260px]">
          <FloatInput label="Date signed" type="date" value={form.exerciseConsentDate} onChange={(v) => set('exerciseConsentDate', v)} required />
        </div>
      )}

      {!clientOnly && (
        <div className="space-y-3">
          <p className="text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Witness (optional)</p>
          <FloatInput label="Witness Name" maxLength={255} value={form.witnessName} onChange={(v) => set('witnessName', v)} />
          <SignaturePad label="Witness Signature" value={form.witnessSignature} onChange={(v) => set('witnessSignature', v)} />
        </div>
      )}

      {error && <p className="text-[12px] font-medium" style={{ color: 'var(--danger-text)' }}>{error}</p>}
    </div>
  );
}

export default StepSignatures;
