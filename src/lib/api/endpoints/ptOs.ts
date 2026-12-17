// API endpoints: pt.
//
// Lifted verbatim from the single `api` object in the 4,185-line api.ts.
// Method names, URLs and request shapes are unchanged; index.ts composes these
// back into the same `api` object every consumer already imports.

import { http } from '../../http';
import { buildQs } from '../qs';
import type {
  MeGoals,
  AvailabilityWindow, BookingSettings, TimeOff, TrainerAvailability,
  ActivityLogEntry, CheckinInsight, Client360, ClientBirthday, ClientSnapshot, CoachGeneration, PtLead, PtSession, RosterSignalSweep, TrainingBrief,
  TransformationRow,
  ChurnInsight, ChurnRiskResult, ChurnRiskRow,
  FormCheckComment, TrainerFormCheck,
  SessionFeedback, SessionFeedbackFilters, SessionFeedbackSummary,
  PtTermExtension, PtGymClosure, PtClosurePreview, PtGymClosureApplyResult,
  PtLedgerPolicy, PtLedgerClientOverview, PtLedgerTerm, PtLedgerEntry, PtLedgerCorrectionResult,
} from '../types';
import type { ClientInterview, ClientJourney } from '../../journey';

// ── PT OS ────────────────────────────────────────────────────
export const pt = {
  dashboard: () =>
    http<{ data: unknown }>('/api/pt-os/dashboard'),
  /** Org-level PT session ledger policy (migration 311). */
  ledgerPolicy: () =>
    http<{ data: PtLedgerPolicy }>('/api/pt-os/pt-ledger/policy'),
  saveLedgerPolicy: (body: Partial<PtLedgerPolicy>) =>
    http<{ data: PtLedgerPolicy }>('/api/pt-os/pt-ledger/policy', {
      method: 'PUT', body: JSON.stringify(body),
    }),
  /** One client's ledger authority, balances, terms and append-only history. */
  ledger: (clientId: string) =>
    http<{ data: PtLedgerClientOverview }>(`/api/pt-os/clients/${encodeURIComponent(clientId)}/pt-ledger`),
  correctLedgerTerm: (clientId: string, termId: string, body: {
    valid_until?: string; session_delta?: number; reason: string; idempotency_key?: string;
  }) =>
    http<{ data: PtLedgerCorrectionResult }>(
      `/api/pt-os/clients/${encodeURIComponent(clientId)}/pt-ledger/terms/${encodeURIComponent(termId)}/correct`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  pauseLedgerTerm: (clientId: string, termId: string) =>
    http<{ data: PtLedgerTerm }>(
      `/api/pt-os/clients/${encodeURIComponent(clientId)}/pt-ledger/terms/${encodeURIComponent(termId)}/pause`,
      { method: 'POST' },
    ),
  resumeLedgerTerm: (clientId: string, termId: string) =>
    http<{ data: PtLedgerTerm }>(
      `/api/pt-os/clients/${encodeURIComponent(clientId)}/pt-ledger/terms/${encodeURIComponent(termId)}/resume`,
      { method: 'POST' },
    ),
  manualCredit: (clientId: string, body: {
    quantity: number; valid_until?: string; note?: string; idempotency_key?: string;
  }) =>
    http<{ data: PtLedgerEntry | null; duplicate?: boolean }>(
      `/api/pt-os/clients/${encodeURIComponent(clientId)}/pt-ledger/manual-credit`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  useManualCredit: (clientId: string, body?: { quantity?: number; note?: string; idempotency_key?: string }) =>
    http<{ data: PtLedgerEntry | null; duplicate?: boolean }>(
      `/api/pt-os/clients/${encodeURIComponent(clientId)}/pt-ledger/manual-credit/use`,
      { method: 'POST', body: JSON.stringify(body ?? {}) },
    ),
  adjustLedgerCredit: (clientId: string, body: {
    term_id?: string | null; quantity: number; note?: string; idempotency_key?: string;
  }) =>
    http<{ data: PtLedgerEntry | null; duplicate?: boolean }>(
      `/api/pt-os/clients/${encodeURIComponent(clientId)}/pt-ledger/adjust`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  reverseLedgerEntry: (clientId: string, body: {
    ledger_id: string; reason?: string; idempotency_key?: string;
  }) =>
    http<{ data: { reversed: boolean; duplicate?: boolean; ledger_id?: string; term_id?: string } }>(
      `/api/pt-os/clients/${encodeURIComponent(clientId)}/pt-ledger/reverse`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  /** Undo a completed appointment; compensates its ledger consumption. */
  reverseSessionCompletion: (sessionId: string, body?: { reason?: string }) =>
    http<{ data: PtSession }>(
      `/api/pt-os/sessions/${encodeURIComponent(sessionId)}/reverse-completion`,
      { method: 'POST', body: JSON.stringify(body ?? {}) },
    ),
  clients: (params?: { search?: string; status?: string; dues?: string; term?: 'ended'; limit?: number; offset?: number }) =>
    http<{ data: unknown[]; total: number }>(`/api/pt-os/clients${buildQs(params)}`),
  /** Each active client's first and latest recorded weight. */
  transformations: () =>
    http<{ data: TransformationRow[] }>('/api/pt-os/transformations'),
  /**
   * The whole roster's signals in one read.
   *
   * Every other method here answers a question about ONE client, when somebody
   * opens them — which meant finding the clients who need a call required
   * opening every profile. This sweeps instead. Scoped server-side to the
   * caller's studio.
   */
  signals: (params?: { weeks?: number }) =>
    http<{ data: RosterSignalSweep }>(`/api/pt-os/signals${buildQs(params)}`),
  /** Ranked roster with reasons and one next action per client. */
  churnRisk: () =>
    http<{ data: ChurnRiskResult }>('/api/pt-os/churn-risk'),
  markChurnFollowup: (id: string, body: { outcome: 'contacted' | 'snoozed'; snooze_until?: string; note?: string }) =>
    http<{ data: ChurnRiskRow }>(`/api/pt-os/churn-risk/${id}/followup`, { method: 'POST', body: JSON.stringify(body) }),
  /** One roster-level narrative; deterministic when nothing is flagged. */
  churnInsight: () =>
    http<{ data: ChurnInsight; model: string; tier: string; used_fallback: boolean }>(
      '/api/ai/business/churn', { method: 'POST' }),
  /** The form-review queue; pending is what still needs watching. */
  formChecks: (status: 'pending' | 'reviewed' | 'all' = 'pending') =>
    http<{ data: TrainerFormCheck[] }>(`/api/pt-os/form-checks?status=${status}`),
  /** One check with its video and every comment in video order. */
  formCheck: (id: string) =>
    http<{ data: TrainerFormCheck }>(`/api/pt-os/form-checks/${encodeURIComponent(id)}`),
  commentFormCheck: (id: string, atSeconds: number, body: string) =>
    http<{ data: FormCheckComment }>(`/api/pt-os/form-checks/${encodeURIComponent(id)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ at_seconds: atSeconds, body }),
    }),
  reviewFormCheck: (id: string) =>
    http<{ data: TrainerFormCheck }>(`/api/pt-os/form-checks/${encodeURIComponent(id)}/reviewed`, {
      method: 'POST',
    }),

  /**
   * Session ratings, newest first. Submitted only unless `status` says
   * otherwise; `flagged` narrows to 3/5 and below. Aggregates live in
   * feedbackSummary, never computed from this page of rows.
   */
  feedback: (params: SessionFeedbackFilters = {}) => {
    const q: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) q[k] = typeof v === 'boolean' ? (v ? '1' : '0') : v;
    }
    return http<{ data: SessionFeedback[]; total: number }>(`/api/pt-os/feedback${buildQs(q)}`);
  },
  /** Average, rated count, five-star count, distribution and monthly trend. */
  feedbackSummary: () =>
    http<{ data: SessionFeedbackSummary }>('/api/pt-os/feedback/summary'),
  /** One rating, inside the caller's studio. */
  feedbackOne: (id: string) =>
    http<{ data: SessionFeedback }>(`/api/pt-os/feedback/${encodeURIComponent(id)}`),
  client: (id: string) =>
    http<{ data: unknown }>(`/api/pt-os/clients/${id}`),
  /**
   * Everything needed to write this client a programme, in one read.
   *
   * Assembled server-side from the six assessments that already exist —
   * PAR-Q, fitness testing, posture, mobility, lifestyle and goals — plus
   * four weeks of the log. It reports its own gaps in `missing` rather than
   * omitting them, because a brief that hides what nobody measured gets
   * designed against as though it were complete.
   */
  trainingBrief: (id: string) =>
    http<{ data: TrainingBrief }>(`/api/pt-os/clients/${id}/training-brief`),
  /**
   * The whole trainer dashboard in one read: membership, KPIs, assessment,
   * training, nutrition, attendance, progress, goals, finance, timeline and
   * insights. Each section comes from the service that already owns it.
   */
  client360: (id: string) =>
    http<{ data: Client360 }>(`/api/pt-os/clients/${id}/360`),
  /**
   * What a trainer would otherwise have to remember about this client:
   * a lapsing term, a month with no measurements, a missed session, how far
   * they are from the number they came here for.
   */
  snapshot: (id: string) =>
    http<{ data: ClientSnapshot }>(`/api/pt-os/clients/${id}/snapshot`),
  /**
   * Ask a model to interpret this client's readings.
   *
   * POST and on demand: a profile is opened dozens of times a day and an LLM
   * call on every open is money and latency for an answer that has not
   * changed. Falls back to the derived prompts server-side, so this never
   * returns an empty card because the API was down.
   */
  coach: (id: string) =>
    http<{ data: CoachGeneration }>(`/api/pt-os/clients/${id}/coach`, { method: 'POST' }),
  /**
   * Ask a model what's notable in this client's recent weekly check-ins.
   * POST and on demand, same reasoning as coach() above — check-in history
   * doesn't change between two page opens an hour apart.
   */
  /** The goals the member set for themselves in the member app, with the
   *  progress they see. Read-only on this side. */
  memberGoals: (id: string) =>
    http<{ data: MeGoals }>(`/api/pt-os/clients/${id}/member-goals`),
  checkinInsight: (id: string) =>
    http<{ data: CheckinInsight }>(`/api/pt-os/clients/${id}/checkin-insight`, { method: 'POST' }),
  create: (data: Record<string, unknown>) =>
    http<{ data: unknown }>('/api/pt-os/clients', { method: 'POST', body: JSON.stringify(data) }),
  uploadPhoto: (id: string, photo: string) =>
    http<{ data: unknown }>(`/api/pt-os/clients/${id}/photo`, { method: 'POST', body: JSON.stringify({ photo }) }),
  trainers: (params?: Record<string, string>) =>
    http<{ data: unknown[] }>(`/api/pt-os/trainers${buildQs(params)}`),
  sessions: (params?: { trainer_id?: string; date?: string }) =>
    http<{ data: unknown[] }>(`/api/pt-os/sessions${buildQs(params)}`),
  /** The signed-in user's own sessions as a trainer (never another's). */
  mySessions: (params?: { from?: string; to?: string }) =>
    http<{ data: PtSession[]; total: number; trainer_linked: boolean }>(
      `/api/pt-os/sessions/my${buildQs(params)}`,
    ),
  createSession: (data: Record<string, unknown>) =>
    // `data` is a single session row normally, or an array of 4 when
    // booked as recurring (weekly occurrences share one recurrence_id).
    http<{ data: unknown | unknown[] }>('/api/pt-os/sessions', { method: 'POST', body: JSON.stringify(data) }),
  updateSession: (id: string, data: Record<string, unknown>) =>
    http<{ data: unknown }>(`/api/pt-os/sessions/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  payments: (params?: { client_id?: string; trainer_id?: string }) =>
    http<{ data: unknown[] }>(`/api/pt-os/payments${buildQs(params)}`),
  createPayment: (data: Record<string, unknown>) =>
    http<{ data: unknown }>('/api/pt-os/payments', { method: 'POST', body: JSON.stringify(data) }),
  balanceSheet: () =>
    http<{ data: unknown[]; total: number; total_outstanding: number }>('/api/pt-os/balance-sheet'),
  clientBirthdays: () =>
    http<{ data: ClientBirthday[]; total: number; today_count: number }>('/api/pt-os/clients/birthdays'),
  // commissions / payouts / trainer-performance went with the multi-coach
  // model: there is no staff roster to pay out.
  revenue: () =>
    http<{ data: unknown[] }>('/api/pt-os/revenue'),
  updateClient: (id: string, data: Record<string, unknown>) =>
    http<{ data: unknown }>(`/api/pt-os/clients/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  /**
   * The trainer's permission for this client to train without them.
   * Its own route so the change has its own audit entry; revoking never
   * cancels a workout the client already started.
   */
  setSelfWorkout: (id: string, allow: boolean) =>
    http<{ data: { id: string; allow_self_workout: boolean } }>(
      `/api/pt-os/clients/${id}/self-workout`,
      { method: 'PATCH', body: JSON.stringify({ allow_self_workout: allow }) },
    ),
  deleteClient: (id: string) =>
    http<{ message: string }>(`/api/pt-os/clients/${id}`, { method: 'DELETE' }),
  subscriptions: (id: string) =>
    http<{ data: unknown[]; total: number }>(`/api/pt-os/clients/${id}/subscriptions`),
  /** Extension history for one client, newest first. */
  termExtensions: (id: string) =>
    http<{ data: PtTermExtension[] }>(`/api/pt-os/clients/${id}/pt-extensions`),
  /** Give one client their term days back (a closure or a manual correction). */
  extendTerm: (id: string, data: { days: number; reason: string }) =>
    http<{ data: unknown }>(`/api/pt-os/clients/${id}/pt-extensions`, {
      method: 'POST', body: JSON.stringify(data),
    }),
  /** Every closure the studio has recorded, newest first. */
  gymClosures: () =>
    http<{ data: PtGymClosure[] }>('/api/pt-os/pt-extensions/gym-closures'),
  /** Who a closure would affect and by how many days. Read-only. */
  previewGymClosure: (data: { start_date: string; end_date: string }) =>
    http<{ data: PtClosurePreview }>('/api/pt-os/pt-extensions/gym-closure/preview', {
      method: 'POST', body: JSON.stringify(data),
    }),
  /** Apply a closure: extends every affected client in one transaction. */
  applyGymClosure: (data: { start_date: string; end_date: string; reason?: string }) =>
    http<{ data: PtGymClosureApplyResult }>('/api/pt-os/pt-extensions/gym-closure', {
      method: 'POST', body: JSON.stringify(data),
    }),
  /** Every intake-journey step's state and the next one (lib/journey.ts). */
  journey: (id: string) =>
    http<{ data: ClientJourney }>(`/api/pt-os/clients/${id}/journey`),
  /** Step 1: the K11 welcome and gym tour. Idempotent — the first stamp wins. */
  completeWelcomeTour: (id: string) =>
    http<{ data: { id: string; welcome_tour_completed_at: string } }>(
      `/api/pt-os/clients/${id}/welcome-tour`, { method: 'POST' },
    ),
  /** The Client Interview step (migration 227). */
  interviews: {
    list: (clientId: string) =>
      http<{ data: ClientInterview[] }>(`/api/pt-os/clients/${clientId}/interviews`),
    create: (clientId: string, data: Record<string, unknown>) =>
      http<{ data: ClientInterview }>(`/api/pt-os/clients/${clientId}/interviews`, { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Record<string, unknown>) =>
      http<{ data: ClientInterview }>(`/api/pt-os/interviews/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  },
  /**
   * The studio's own business-write audit trail — client/payment/commission
   * changes made by its own staff. Always scoped server-side to the caller's
   * organization; no org filter to pass here.
   */
  activityLog: (params?: { action?: string; entity_type?: string; entity_id?: string; limit?: number; offset?: number }) =>
    http<{ data: ActivityLogEntry[]; paging: { limit: number; offset: number; total: number; count: number } }>(
      `/api/pt-os/activity-log${buildQs(params)}`,
    ),
  leads: {
    list: (params?: { status?: string; q?: string }) =>
      http<{ data: PtLead[]; total: number }>(`/api/pt-os/leads${buildQs(params)}`),
    create: (data: Record<string, unknown>) =>
      http<{ data: PtLead }>('/api/pt-os/leads', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Record<string, unknown>) =>
      http<{ data: PtLead }>(`/api/pt-os/leads/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    delete: (id: string) =>
      http<{ message: string }>(`/api/pt-os/leads/${id}`, { method: 'DELETE' }),
    convert: (id: string) =>
      http<{ data: { client_id: string } }>(`/api/pt-os/leads/${id}/convert`, { method: 'POST' }),
  },
  /**
   * Client self-booking, trainer side. Publishing a week replaces it wholesale,
   * so always send all seven days the trainer wants bookable.
   */
  availability: () => http<{ data: TrainerAvailability }>('/api/pt-os/availability'),
  saveAvailability: (windows: AvailabilityWindow[]) =>
    http<{ data: { windows: AvailabilityWindow[]; warnings: { id: string; session_date: string; start_time: string }[] } }>(
      '/api/pt-os/availability',
      { method: 'PUT', body: JSON.stringify({ windows }) },
    ),
  timeOff: () => http<{ data: TimeOff[] }>('/api/pt-os/time-off'),
  addTimeOff: (data: { starts_on: string; ends_on: string; reason?: string }) =>
    http<{ data: TimeOff }>('/api/pt-os/time-off', { method: 'POST', body: JSON.stringify(data) }),
  removeTimeOff: (id: string) =>
    http<{ data: { id: string } }>(`/api/pt-os/time-off/${id}`, { method: 'DELETE' }),
  bookingSettings: () => http<{ data: BookingSettings }>('/api/pt-os/booking-settings'),
  saveBookingSettings: (data: Omit<BookingSettings, 'ics_token'>) =>
    http<{ data: BookingSettings }>('/api/pt-os/booking-settings', {
      method: 'PUT', body: JSON.stringify(data),
    }),
  /** Replaces the feed URL; the old one stops working immediately. */
  rotateCalendarToken: () =>
    http<{ data: { ics_token: string } }>('/api/pt-os/booking-settings/calendar-token/rotate', {
      method: 'POST',
    }),
};

// ── Remote screening ─────────────────────────────────────────
//
// A one-time link lets an online client fill and sign their PAR-Q and informed
// consent on their own phone, before they have a login or a PT package. The
// token is the only credential on the public half.

export interface FormSigningPreview {
  client_name: string;
  studio_name: string;
  email: string | null;
  expires_at: string;
}

export interface ScreeningLinkResult {
  url: string;
  emailed: boolean;
  email: string | null;
  expires_at: string;
}

/** Public, no session. */
export const formSigning = {
  preview: (token: string) =>
    http<{ data: FormSigningPreview }>(`/api/public/form-signing/${encodeURIComponent(token)}`),
  submit: (token: string, body: Record<string, unknown>) =>
    http<{ data: { parq_form_id: string; risk_level: string } }>(
      `/api/public/form-signing/${encodeURIComponent(token)}`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
};

/** Trainer side: issue a link, email it when the client has an address, and
 *  return the copyable URL either way. */
export const screeningLink = {
  create: (clientId: string) =>
    http<{ data: ScreeningLinkResult }>('/api/form-links', {
      method: 'POST', body: JSON.stringify({ client_id: clientId }),
    }),
};
