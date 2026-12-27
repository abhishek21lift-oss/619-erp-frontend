'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '@tanstack/react-form';
import { m } from 'framer-motion';
import { ClipboardCheck, Plus, Loader2, Check } from 'lucide-react';
import Guard from '@/components/Guard';
import { useAsync } from '@/lib/use-async';
import { api, Client } from '@/lib/api';
import { Button, PageHero } from '@/components/ui';
import {
  ChoiceChips, DateFieldControl, FormErrorBanner, NumberField, SelectField, TextAreaField, FormSection, FormCard,
} from '@/components/ui/form';
import { ChartDataTable, PremiumAreaChart, PremiumBarChart, semantic } from '@/components/visualizations';
import WeeklyCheckinInsightCard from '@/components/pt-os/WeeklyCheckinInsightCard';
import { mondayYmd } from '@/lib/attendance-view';
import { fmtDayMonth } from '@/lib/format';
import { adherenceTrend } from '@/lib/insights/metrics';
import { useAppForm } from '@/lib/forms/useAppForm';
import {
  WEEKLY_CHECKIN_MOOD_OPTIONS, blankWeeklyCheckin, toWeeklyCheckinPayload,
  weeklyCheckinSchema,
} from '@/lib/forms/schemas/weeklyCheckin';

interface CheckinRow {
  id: string;
  week_start_date?: unknown;
  weight?: number;
  workout_count?: number;
  mood?: string;
  adherence_pct?: number;
}

export default function WeeklyCheckinPage() {
  // Monday, in the trainer's own calendar. It was the Sunday before, computed
  // in UTC — a different week from the member app's, and in India before
  // 05:30 a different day as well. The server snaps any date to its Monday.
  // Captured once so a page left open overnight does not move the week.
  const [initialValues] = useState(() => blankWeeklyCheckin(mondayYmd()));
  const [saved, setSaved] = useState(false);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const f = useAppForm({
    schema: weeklyCheckinSchema,
    defaultValues: initialValues,
    // A successful check-in leaves every value on screen: the trainer logs the
    // next week from the same client, and the old form never cleared itself.
    keepValuesOnSuccess: true,
    onSubmit: async (values) => {
      await api.progress.weeklyCheckins.create(toWeeklyCheckinPayload(values));
      setSaved(true);
      if (savedTimer.current) clearTimeout(savedTimer.current);
      savedTimer.current = setTimeout(() => setSaved(false), 2000);
      // The list is the only confirmation that the upsert landed, so refresh
      // it even though the form stays populated.
      checkins.refetch();
    },
  });
  const { form, errors, isSubmitting } = f;

  // The Check-ins tab links here with ?client_id=; without this the trainer
  // lands on a blank picker and has to find the same client a second time.
  useEffect(() => {
    const preset = new URLSearchParams(window.location.search).get('client_id');
    if (preset) form.setFieldValue('client_id', preset);
  }, [form]);
  const values = useStore(form.store, (s) => s.values);
  const clientId = values.client_id;

  useEffect(() => () => {
    if (savedTimer.current) clearTimeout(savedTimer.current);
  }, []);

  const clients = useAsync<Client[]>(() => api.pt.clients().then(r => r.data as Client[]), []);
  const checkins = useAsync(() => api.progress.weeklyCheckins.list(clientId ? { client_id: clientId } : {}).then(r => r.data), [clientId]);
  // One typed view of the check-in rows, reused everywhere below instead of
  // an `any[]` cast at each call site. Memoised so both trends below keep a
  // stable dependency instead of re-running on every render.
  const checkinRows = useMemo(
    () => (checkins.data ?? []) as CheckinRow[],
    [checkins.data],
  );

  // Oldest-first, real weight readings only — a check-in logged without a
  // weight (mood/sleep only) contributes nothing to this trend rather than a
  // gap plotted as zero.
  const weightTrend = useMemo(() => {
    return checkinRows
      .filter((c): c is CheckinRow & { weight: number } => typeof c.weight === 'number' && Number.isFinite(c.weight))
      .sort((a, b) => String(a.week_start_date).localeCompare(String(b.week_start_date)))
      .map((c) => ({ week: String(c.week_start_date), weight: c.weight }));
  }, [checkinRows]);

  // A check-in without an adherence figure is a gap, not a failed week.
  const adherence = useMemo(
    () => adherenceTrend(checkinRows).map((p) => ({
      label: fmtDayMonth(p.week),
      pct: p.pct,
      color: p.pct >= 80 ? semantic.success : p.pct >= 60 ? semantic.warning : semantic.danger,
    })),
    [checkinRows],
  );

  const pageError = clients.error || checkins.error;

  // Clear a previous "Saved!" before validation runs, so a refused retry can
  // never sit under a success label while the error banner says otherwise.
  function submit() {
    if (savedTimer.current) {
      clearTimeout(savedTimer.current);
      savedTimer.current = null;
    }
    setSaved(false);
    void f.submit();
  }

  if (pageError && !clients.loading && !checkins.loading) {
    return (
      <Guard>
        <div className="mx-auto w-full max-w-7xl pb-6 pt-1 sm:pb-8">
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 320, padding: 40 }}>
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 20,
              padding: '40px 32px',
              textAlign: 'center',
              maxWidth: 400,
              boxShadow: '0 4px 24px rgb(var(--rgb-gray-900) / 0.06)',
            }}>
              <div style={{ fontSize: 40, marginBottom: 16 }}>⚠️</div>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 8px' }}>
                Unable to Load Data
              </h2>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 20px' }}>
                Please try again.
              </p>
              <button
                onClick={() => { clients.refetch(); checkins.refetch(); }}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '10px 24px', borderRadius: 12, border: 'none', cursor: 'pointer',
                  background: 'linear-gradient(135deg, var(--brand-lo), var(--brand))',
                  color: '#fff', fontSize: 13, fontWeight: 700,
                  boxShadow: '0 4px 12px rgb(var(--rgb-indigo-600) / 0.25)',
                }}
              >
                Retry
              </button>
            </div>
          </div>
        </div>
      </Guard>
    );
  }

  return (
    <Guard>
      <div className="mx-auto w-full max-w-[832px] py-6 sm:py-8">
        <PageHero
          className="mb-5"
          icon={<ClipboardCheck size={20} />}
          title="Weekly Check-In"

        />

        <div className="space-y-5">
          <m.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
            <FormCard>
            <FormSection index="01" title="Log check-in"
              description="This week, as the client reported it" last>
            <form
              noValidate
              onSubmit={(e) => { e.preventDefault(); submit(); }}
              className="space-y-4"
            >
              <FormErrorBanner errors={errors} onRetry={submit} />

              <form.Field name="client_id">
                {(field) => (
                  <SelectField
                    field={field}
                    label="Client"
                    required
                    options={(clients.data ?? []).map(c => ({ value: c.id, label: c.name }))}
                    serverError={errors.fieldErrors.client_id}
                  />
                )}
              </form.Field>

              <form.Field name="week_start_date">
                {(field) => (
                  <DateFieldControl
                    field={field}
                    label="Week starting"
                    required
                    serverError={errors.fieldErrors.week_start_date}
                  />
                )}
              </form.Field>

              <div className="grid grid-cols-2 gap-3">
                <form.Field name="weight">
                  {(field) => (
                    <NumberField
                      field={field}
                      label="Weight (kg)"
                      mode="decimal"
                      min={20}
                      max={400}
                      serverError={errors.fieldErrors.weight}
                    />
                  )}
                </form.Field>
                <form.Field name="sleep_hours">
                  {(field) => (
                    <NumberField
                      field={field}
                      label="Sleep (hours)"
                      mode="decimal"
                      min={0}
                      max={24}
                      serverError={errors.fieldErrors.sleep_hours}
                    />
                  )}
                </form.Field>
                <form.Field name="water_glasses">
                  {(field) => (
                    <NumberField
                      field={field}
                      label="Water (glasses)"
                      mode="integer"
                      min={0}
                      max={40}
                      serverError={errors.fieldErrors.water_glasses}
                    />
                  )}
                </form.Field>
                <form.Field name="workout_count">
                  {(field) => (
                    <NumberField
                      field={field}
                      label="Workouts (this week)"
                      mode="integer"
                      min={0}
                      max={21}
                      serverError={errors.fieldErrors.workout_count}
                    />
                  )}
                </form.Field>
              </div>

              <form.Field name="adherence_pct">
                {(field) => (
                  <NumberField
                    field={field}
                    label="Adherence"
                    mode="decimal"
                    min={0}
                    max={100}
                    suffix="%"
                    serverError={errors.fieldErrors.adherence_pct}
                  />
                )}
              </form.Field>

              {/* ── Readiness inputs ──
                  Sleep is already above. These three are the rest of what a
                  recovery score needs: without them it is a sleep score
                  wearing a different name. Each is optional, and the score
                  is computed only from the ones answered. */}
              <div>
                <p className="mb-2 text-[12px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Readiness (optional)
                </p>
                <div className="grid grid-cols-3 gap-3">
                  <form.Field name="stress_level">
                    {(field) => (
                      <NumberField
                        field={field}
                        label="Stress (10 = worst)"
                        mode="integer"
                        min={1}
                        max={10}
                        serverError={errors.fieldErrors.stress_level}
                      />
                    )}
                  </form.Field>
                  <form.Field name="energy_level">
                    {(field) => (
                      <NumberField
                        field={field}
                        label="Energy (10 = best)"
                        mode="integer"
                        min={1}
                        max={10}
                        serverError={errors.fieldErrors.energy_level}
                      />
                    )}
                  </form.Field>
                  <form.Field name="soreness_level">
                    {(field) => (
                      <NumberField
                        field={field}
                        label="Soreness (10 = worst)"
                        mode="integer"
                        min={1}
                        max={10}
                        serverError={errors.fieldErrors.soreness_level}
                      />
                    )}
                  </form.Field>
                </div>
              </div>

              <form.Field name="mood">
                {(field) => (
                  <ChoiceChips
                    field={field}
                    legend="Mood"
                    required
                    options={WEEKLY_CHECKIN_MOOD_OPTIONS}
                    serverError={errors.fieldErrors.mood}
                  />
                )}
              </form.Field>

              <form.Field name="trainer_notes">
                {(field) => (
                  <TextAreaField
                    field={field}
                    label="Trainer notes"
                    rows={2}
                    maxLength={2000}
                    showCount
                    serverError={errors.fieldErrors.trainer_notes}
                  />
                )}
              </form.Field>

              <Button type="submit" disabled={!clientId || isSubmitting}
                className="!w-full !rounded-[14px] !py-3 !font-[700]"
                style={{ background: !clientId || isSubmitting ? 'rgb(var(--rgb-black) / 0.1)' : 'linear-gradient(135deg, var(--brand-lo), var(--brand))', color: '#fff' }}>
                {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : saved ? <Check size={16} /> : <Plus size={16} />}
                {isSubmitting ? 'Saving...' : saved ? 'Saved!' : 'Log Check-In'}
              </Button>
            </form>
            </FormSection>
            </FormCard>
          </m.div>

          <m.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
            className="relative rounded-[21px] border px-3.5 py-5 sm:rounded-[26px] sm:px-8 sm:py-7" style={{ background: 'var(--bg-card)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-card)' }}>
            <h2 className="font-display text-[19px] font-[700] leading-tight tracking-[-0.018em] mb-5" style={{ color: 'var(--text-primary)' }}>Recent check-ins</h2>
            {clientId && checkinRows.length > 0 ? (
              <div className="mb-5">
                <WeeklyCheckinInsightCard clientId={clientId} checkinsCount={checkinRows.length} />
              </div>
            ) : null}
            {/* Only drawn once a client is picked — the list otherwise mixes
                every client's check-ins, and a weight trend across different
                people is not a trend. Needs two real readings for a line to
                describe a direction. */}
            {clientId && adherence.length >= 2 && (
              <PremiumBarChart
                data={adherence}
                xKey="label"
                bars={[{ key: 'pct', label: 'Adherence', color: semantic.info, colorKey: 'color' }]}
                showLegend={false}
                title="Adherence trend"
                subtitle={`Last ${adherence.length} check-ins with a recorded percentage`}
                height={160}
                className="mb-5"
                ariaLabel={`Adherence by week: ${adherence.map((p) => `${p.label} ${p.pct}%`).join(', ')}.`}
              />
            )}
            {clientId && weightTrend.length >= 2 && (
              <PremiumAreaChart
                data={weightTrend}
                xKey="week"
                areas={[{ key: 'weight', label: 'Weight (kg)' }]}
                height={160}
                className="mb-5"
              />
            )}
            {clientId && (adherence.length >= 2 || weightTrend.length >= 2) && (
              <ChartDataTable
                title="Weekly check-in values"
                caption="Recorded adherence and weight by check-in week; a missing value is a gap, not zero"
                columns={[
                  { header: 'Week' },
                  { header: 'Adherence' },
                  { header: 'Weight' },
                ]}
                rows={checkinRows
                  .filter((c) => c.adherence_pct != null || (typeof c.weight === 'number' && Number.isFinite(c.weight)))
                  .slice()
                  .sort((a, b) => String(a.week_start_date).localeCompare(String(b.week_start_date)))
                  .map((c) => ({
                    key: c.id,
                    cells: [
                      fmtDayMonth(String(c.week_start_date)),
                      c.adherence_pct != null ? `${c.adherence_pct}%` : '—',
                      typeof c.weight === 'number' && Number.isFinite(c.weight) ? `${c.weight} kg` : '—',
                    ],
                  }))}
                className="mb-5"
              />
            )}
            <div className="space-y-3 max-h-[500px] overflow-y-auto">
              {checkinRows.map((c) => (
                <div key={c.id} className="rounded-[14px] p-4" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                  <div className="flex justify-between mb-2">
                    <span className="text-[12px] font-semibold" style={{ color: 'var(--text-muted)' }}>Week of {String(c.week_start_date)}</span>
                    {c.adherence_pct != null && (
                      <span className="text-[12px] font-bold" style={{ color: c.adherence_pct >= 80 ? 'var(--emerald-500)' : c.adherence_pct >= 60 ? 'var(--amber-500)' : 'var(--red-500)' }}>
                        {c.adherence_pct}%
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[12px]">
                    {!!c.weight && <div><span style={{ color: 'var(--text-muted)' }}>Wt: </span><span className="font-semibold">{c.weight}kg</span></div>}
                    {!!c.workout_count && c.workout_count > 0 && <div><span style={{ color: 'var(--text-muted)' }}>WOs: </span><span className="font-semibold">{c.workout_count}</span></div>}
                    {!!c.mood && <div><span style={{ color: 'var(--text-muted)' }}>Mood: </span><span className="font-semibold capitalize">{c.mood}</span></div>}
                  </div>
                </div>
              ))}
              {checkinRows.length === 0 && (
                <p className="text-center py-8 text-sm" style={{ color: 'var(--text-muted)' }}>No check-ins yet.</p>
              )}
            </div>
          </m.div>
        </div>
      </div>
    </Guard>
  );
}
