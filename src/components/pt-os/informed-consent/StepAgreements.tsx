'use client';

import { Check, ShieldCheck } from 'lucide-react';
import type { InformedConsentFormData } from './types';
import { FINAL_ACK_FIELDS } from './types';
import type { InformedConsentAcknowledgements } from '@/lib/api';

interface StepAgreementsProps {
  form: InformedConsentFormData;
  set: <K extends keyof InformedConsentFormData>(key: K, val: InformedConsentFormData[K]) => void;
  error?: string;
  /** Overrides "Step 2 of 3" when this is one step of a longer flow. */
  stepLabel?: string;
}

export function StepAgreements({ form, set, error, stepLabel }: StepAgreementsProps) {
  const toggle = (key: keyof InformedConsentAcknowledgements) => {
    set('acknowledgements', { ...form.acknowledgements, [key]: !form.acknowledgements[key] });
  };

  return (
    <div className="space-y-7">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'var(--gray-900)' }}>
          <ShieldCheck size={20} color="var(--indigo-300)" />
        </div>
        <div>
          <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-[color:var(--text-primary)] leading-none">Confidentiality, Participation & Declaration</h2>
          <p className="text-[13px] text-[color:var(--text-muted)] mt-1.5">{stepLabel || 'Step 2 of 3'} — all items must be checked to continue.</p>
        </div>
      </div>

      <div className="space-y-2.5">
        {FINAL_ACK_FIELDS.map((f) => {
          const checked = Boolean(form.acknowledgements[f.key]);
          return (
            <button
              key={f.key} type="button" onClick={() => toggle(f.key)}
              className="flex w-full items-start gap-3 rounded-[14px] px-4 py-3.5 text-left transition-all"
              style={{ background: checked ? 'rgb(var(--rgb-brand) / 0.05)' : 'var(--bg-subtle)', border: checked ? '1.5px solid var(--brand)' : '1.5px solid var(--border)' }}
            >
              <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-[6px]" style={{ background: checked ? 'var(--brand)' : 'var(--bg-card)', border: checked ? 'none' : '1.5px solid var(--border-2)' }}>
                {checked && <Check size={13} color="#fff" strokeWidth={3} />}
              </span>
              <span className="text-[13px] font-[600] leading-snug" style={{ color: checked ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                {f.label}
                <span className="ml-0.5 text-[var(--gold)]" aria-hidden>*</span>
              </span>
            </button>
          );
        })}
      </div>

      {error && <p className="text-[12px] font-medium" style={{ color: 'var(--danger-text)' }}>{error}</p>}
    </div>
  );
}

export default StepAgreements;
