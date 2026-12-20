'use client';

/**
 * "Extend PT period" — give one client their term days back, by hand.
 *
 * Used for a studio closure, a medical pause the trainer decided on their own,
 * or a correction. Only the end date moves (the client, the term-managed
 * session balance and the current subscription snapshot); no sessions are
 * added, because the grant is for the term's original length.
 */

import { m, useReducedMotion } from 'framer-motion';
import { CalendarPlus, Loader2, X } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui';
import { FormErrorBanner, NumberField, TextAreaField } from '@/components/ui/form';
import { useDialogA11y } from '@/hooks/useDialogA11y';
import { useAppForm } from '@/lib/forms/useAppForm';
import {
  MAX_EXTENSION_DAYS, blankTermExtension, termExtensionSchema, toTermExtensionPayload,
} from '@/lib/forms/schemas/termExtension';
import { useToast } from '@/lib/toast';

type ExtendClient = {
  id: string;
  name: string;
  pt_end_date?: string | null;
};

function fmtDate(v?: string | null) {
  if (!v) return '—';
  const d = new Date(`${String(v).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function ExtendTermSheet({ client, onClose, onExtended }: {
  client: ExtendClient;
  onClose: () => void;
  onExtended: () => void;
}) {
  const reduce = useReducedMotion();
  const ref = useDialogA11y({ open: true, onClose });
  const { toast } = useToast();

  const f = useAppForm({
    schema: termExtensionSchema,
    defaultValues: blankTermExtension(),
    onSubmit: async (values) => {
      await api.pt.extendTerm(client.id, toTermExtensionPayload(values));
    },
    onSuccess: (values) => {
      toast.success(
        `PT period extended by ${values.days} day${values.days === 1 ? '' : 's'} for ${client.name}.`,
      );
      onExtended();
      onClose();
    },
  });

  const { form, isSubmitting } = f;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center" data-no-pull-refresh>
      <div className="absolute inset-0" style={{ background: 'rgb(var(--rgb-gray-900) / 0.5)' }} onClick={onClose} aria-hidden />
      <m.div ref={ref} role="dialog" aria-modal="true" aria-labelledby="extend-term-title"
        initial={reduce ? false : { y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="relative max-h-[92vh] w-full max-w-[480px] overflow-y-auto rounded-t-[24px] p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:m-4 sm:rounded-[24px]"
        style={{ background: 'var(--bg-canvas)' }}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="extend-term-title" className="text-[18px] font-[820]" style={{ color: 'var(--text-primary)' }}>
              Extend PT period
            </h2>
            <p className="mt-0.5 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              {client.name} gets these days added to the end of their current PT term. Sessions are not added — only the time to use them.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close"
            className="grid h-[44px] w-[44px] shrink-0 place-items-center rounded-full"
            style={{ background: 'var(--bg-subtle)', color: 'var(--text-primary)' }}>
            <X size={18} aria-hidden />
          </button>
        </div>

        {client.pt_end_date && (
          <p className="mb-4 rounded-[12px] px-3 py-2.5 text-[12.5px]"
            style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
            Current term ends <strong style={{ color: 'var(--text-primary)' }}>{fmtDate(client.pt_end_date)}</strong>.
          </p>
        )}

        <form onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); void f.submit(); }} noValidate className="space-y-4">
          <form.Field name="days">
            {(field) => (
              <NumberField field={field} label="Days to add" required mode="integer"
                min={1} max={MAX_EXTENSION_DAYS} suffix="days"
                serverError={f.errors.fieldErrors.days} />
            )}
          </form.Field>
          <form.Field name="reason">
            {(field) => (
              <TextAreaField field={field} label="Reason" required rows={2}
                serverError={f.errors.fieldErrors.reason} />
            )}
          </form.Field>
          <FormErrorBanner errors={f.errors} onRetry={() => void f.submit()} />
          <Button type="submit" disabled={isSubmitting}
            className="!w-full !rounded-[14px] !py-3 !font-[700]"
            style={{ background: isSubmitting ? 'var(--bg-subtle)' : 'var(--gradient-brand)', color: '#fff' }}>
            {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <CalendarPlus size={16} />}
            Extend period
          </Button>
        </form>
      </m.div>
    </div>
  );
}
