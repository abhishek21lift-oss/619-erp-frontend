'use client';

/**
 * Gym closures → give every overlapping PT term its days back.
 *
 * A closure is entered as a date range. "Preview" shows every client whose
 * current term overlaps it, how many of the closure's days fall inside their
 * term, and the new end date each would get. Nothing is written until Apply.
 * Applying records the closure once and extends all previewed clients in one
 * transaction; applying the same dates again is refused by the server.
 */

import { useState } from 'react';
import { useStore } from '@tanstack/react-form';
import { m } from 'framer-motion';
import {
  CalendarDays, CalendarOff, Loader2, AlertTriangle, CheckCircle2, Users, History,
} from 'lucide-react';
import Guard from '@/components/Guard';
import { Button, PageContainer, PageHero } from '@/components/ui';
import {
  DateFieldControl, FormErrorBanner, FormSection, FormCard, TextAreaField,
} from '@/components/ui/form';
import { api, type PtClosurePreview, type PtGymClosure } from '@/lib/api';
import { useAsync, refetchQuietly } from '@/lib/use-async';
import { errorMessage } from '@/lib/forms/errors';
import { useAppForm } from '@/lib/forms/useAppForm';
import {
  blankGymClosure, gymClosureSchema, toGymClosurePayload, type GymClosureState,
} from '@/lib/forms/schemas/termExtension';
import { useToast } from '@/lib/toast';

function fmtDate(v?: string | null) {
  if (!v) return '—';
  const d = new Date(`${String(v).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

type PreviewResult = PtClosurePreview & { values: GymClosureState };
export default function PtExtensionsPage() {
  const { toast } = useToast();
  const closures = useAsync<PtGymClosure[]>(() => api.pt.gymClosures().then((r) => r.data), []);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [applying, setApplying] = useState(false);

  const f = useAppForm({
    schema: gymClosureSchema,
    defaultValues: blankGymClosure(),
    onSubmit: async (values) => {
      const payload = toGymClosurePayload(values);
      const res = await api.pt.previewGymClosure({
        start_date: payload.start_date,
        end_date: payload.end_date,
      });
      setPreview({
        ...res.data,
        values: { start_date: payload.start_date, end_date: payload.end_date, reason: payload.reason ?? '' },
      });
    },
  });
  const { form, isSubmitting } = f;

  // Preview is only valid for the dates that produced it. A reason edit does
  // not change who is affected, so it is compared separately below.
  const liveValues = useStore(form.store, (s) => s.values) as GymClosureState;
  const previewDatesMatch = Boolean(
    preview
    && liveValues.start_date === preview.values.start_date
    && liveValues.end_date === preview.values.end_date,
  );
  const previewDays = previewDatesMatch && preview ? preview.days : 0;

  async function applyClosure() {
    if (!preview || !previewDatesMatch) return;
    setApplying(true);
    try {
      const res = await api.pt.applyGymClosure({
        start_date: preview.values.start_date,
        end_date: preview.values.end_date,
        reason: (liveValues.reason || '').trim() || undefined,
      });
      const extended = res.data.clients?.length ?? preview.clients.length;
      toast.success(`Closure recorded. ${extended} PT period${extended === 1 ? '' : 's'} extended.`);
      setPreview(null);
      f.resetTo(blankGymClosure());
      refetchQuietly(closures);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not apply the closure.'));
    } finally {
      setApplying(false);
    }
  }

  const history = closures.data ?? [];

  return (
    <Guard>
      <PageContainer>
        <PageHero
          icon={<CalendarDays size={20} />}
          title="PT Period Extensions"
          subtitle="Give PT clients their days back when the gym is closed."
        />

        <div className="mx-auto w-full max-w-[832px] space-y-5">
          {/* ── Closure form + preview ── */}
          <FormCard>
          <FormSection index="01" title="Gym closure"
            description="Preview who is affected before anything is changed." last>
            <form onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); void f.submit(); }}
              noValidate className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <form.Field name="start_date">
                  {(field) => (
                    <DateFieldControl field={field} label="Closed from" required
                      serverError={f.errors.fieldErrors.start_date} />
                  )}
                </form.Field>
                <form.Field name="end_date">
                  {(field) => (
                    <DateFieldControl field={field} label="Closed until" required
                      serverError={f.errors.fieldErrors.end_date} />
                  )}
                </form.Field>
              </div>
              <form.Field name="reason">
                {(field) => (
                  <TextAreaField field={field} label="Reason" rows={2}
                    description="Optional — shown in each client's extension history."
                    serverError={f.errors.fieldErrors.reason} />
                )}
              </form.Field>
              <FormErrorBanner errors={f.errors} onRetry={() => void f.submit()} />
              <Button type="submit" disabled={isSubmitting}
                className="!w-full !rounded-[14px] !py-3 !font-[700]"
                style={{ background: isSubmitting ? 'var(--bg-subtle)' : 'var(--gradient-brand)', color: '#fff' }}>
                {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <CalendarOff size={16} />}
                Preview affected clients
              </Button>
            </form>

            {preview && !previewDatesMatch && (
              <p className="mt-4 rounded-[12px] px-3 py-2.5 text-[12.5px]"
                style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
                Dates changed — preview again to see who the new range affects.
              </p>
            )}

            {preview && previewDatesMatch && (
              <div className="mt-5" data-testid="closure-preview">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] font-[750]" style={{ color: 'var(--text-primary)' }}>
                    {preview.clients.length === 0
                      ? 'No PT periods overlap this closure'
                      : `${preview.clients.length} client${preview.clients.length === 1 ? '' : 's'} affected`}
                  </p>
                  <span className="rounded-full px-2.5 py-1 text-[12px] font-[700]"
                    style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                    {previewDays} closure day{previewDays === 1 ? '' : 's'}
                  </span>
                </div>

                {preview.clients.length > 0 ? (
                  <div className="max-h-[340px] space-y-2 overflow-y-auto pr-0.5">
                    {preview.clients.map((c) => (
                      <div key={c.id} className="rounded-[12px] p-3"
                        style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                        <div className="flex items-center justify-between gap-3">
                          <p className="min-w-0 truncate text-[13px] font-[700]"
                            style={{ color: 'var(--text-primary)' }}>{c.name}</p>
                          <span className="shrink-0 rounded-full px-2 py-0.5 text-[12px] font-[750]"
                            style={{ background: 'rgb(var(--rgb-emerald-500) / 0.12)', color: 'var(--emerald-600)' }}>
                            +{c.overlap_days} day{c.overlap_days === 1 ? '' : 's'}
                          </span>
                        </div>
                        <p className="mt-1 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                          {fmtDate(c.pt_end_date)} → {fmtDate(c.new_end_date)}
                          {c.status === 'expired' ? ' · expired, will reactivate' : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-[12px] px-3 py-4 text-center text-[12.5px]"
                    style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                    No active PT term falls inside these dates, so there is nothing to extend.
                  </p>
                )}

                {preview.clients.length > 0 && (
                  <div className="mt-4 rounded-[14px] p-3"
                    style={{ background: 'rgb(var(--rgb-brand) / 0.06)', border: '1px solid rgb(var(--rgb-brand) / 0.18)' }}>
                    <p className="flex items-start gap-2 text-[12px] leading-snug"
                      style={{ color: 'var(--text-secondary)' }}>
                      <AlertTriangle size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--brand)' }} aria-hidden />
                      Each client gets the days of this closure that fall inside their term. Sessions are not added, and this cannot be applied twice for the same dates.
                    </p>
                    <Button
                      type="button"
                      onClick={() => void applyClosure()}
                      disabled={applying}
                      className="!mt-3 !w-full !rounded-[14px] !py-3 !font-[700]"
                      style={{ background: applying ? 'var(--bg-subtle)' : 'var(--gradient-brand)', color: '#fff' }}>
                      {applying ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                      Extend {preview.clients.length} client{preview.clients.length === 1 ? '' : 's'}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </FormSection>
          </FormCard>

          {/* ── History ── */}
          <section className="relative rounded-[21px] border px-3.5 py-5 sm:rounded-[26px] sm:px-8 sm:py-7"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-card)' }}>
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-[11px]"
                style={{ background: 'rgb(var(--rgb-brand) / 0.12)', border: '1px solid rgb(var(--rgb-brand) / 0.2)' }}>
                <History size={15} style={{ color: 'var(--brand-lo)' }} />
              </div>
              <div>
                <h2 className="font-display text-[19px] font-[700] leading-tight tracking-[-0.018em]" style={{ color: 'var(--text-primary)' }}>Closure history</h2>
                <p className="mt-0.5 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                  Every closure recorded for this studio, newest first
                </p>
              </div>
            </div>

            {closures.error ? (
              <div role="alert" className="rounded-[14px] p-4"
                style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)' }}>
                <p className="text-[13px] font-[700]" style={{ color: 'var(--danger-text)' }}>
                  Could not load closure history
                </p>
                <Button variant="secondary" onClick={() => refetchQuietly(closures)} className="!mt-3">
                  Try again
                </Button>
              </div>
            ) : closures.loading && !closures.hasResolved ? (
              <div className="grid h-32 place-items-center" aria-busy="true">
                <Loader2 size={20} className="animate-spin" style={{ color: 'var(--text-muted)' }} />
              </div>
            ) : history.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-[12px]"
                  style={{ background: 'var(--bg-subtle)' }}>
                  <CalendarDays size={22} style={{ color: 'var(--text-disabled)' }} />
                </div>
                <p className="text-[13px] font-[560]" style={{ color: 'var(--text-muted)' }}>No closures recorded yet</p>
                <p className="mt-1 text-[12px]" style={{ color: 'var(--text-disabled)' }}>
                  Preview a closure to see its effect on PT periods.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {history.map((g, idx) => (
                  <m.div key={g.id}
                    initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(idx * 0.03, 0.2) }}
                    className="rounded-[14px] p-4"
                    style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-[750]" style={{ color: 'var(--text-primary)' }}>
                          {fmtDate(g.start_date)} → {fmtDate(g.end_date)}
                        </p>
                        {g.reason && (
                          <p className="mt-1 text-[12px]" style={{ color: 'var(--text-secondary)' }}>{g.reason}</p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-[750]"
                        style={{ background: 'rgb(var(--rgb-brand) / 0.10)', color: 'var(--brand-lo)' }}>
                        {g.days} day{g.days === 1 ? '' : 's'} closed
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]"
                      style={{ color: 'var(--text-muted)' }}>
                      <span className="inline-flex items-center gap-1.5">
                        <Users size={12} aria-hidden />
                        {g.clients_extended} client{g.clients_extended === 1 ? '' : 's'} extended
                      </span>
                      <span>{g.total_days} total day{g.total_days === 1 ? '' : 's'} given back</span>
                      <span>Recorded {fmtDate(g.created_at)}</span>
                    </div>
                  </m.div>
                ))}
              </div>
            )}
          </section>
        </div>
      </PageContainer>
    </Guard>
  );
}
