// API endpoints: admin, superAdmin, settings, features, invitations, integrations.
//
// Lifted verbatim from the single `api` object in the 4,185-line api.ts.
// Method names, URLs and request shapes are unchanged; index.ts composes these
// back into the same `api` object every consumer already imports.

import { http, apiBase } from '../../http';
import { qsOf } from '../qs';
import type {
  SubPlan,
  ActiveSession, ActivityEntry, AiEngineAuditEntry, AiEngineHealthResponse, AiEngineModel,
  AiEngineName, AiEngineSettings, AiModelRate, AiModelUsage, AiOverview, AiRouting,
  AiSettings, AiStudioUsage, AiTrendPoint, Announcement, AnnouncementInput,
  AnnouncementPreview, AuditEntry, AuditFilters, AuditPaging, AuditQuery, Coupon, FeatureCatalogue,
  FeatureOverrideRow, ImpersonationSession, ImpersonationSessionRecord, ImpersonationAction, Invitation, InvitationDetail, RevenueForecast,
  ClientActivationPreview, ClientLoginStatus,
  MeProfile, MeCoach, MeMembership, MeSessionBalance, MePayment, MeAttendance, MeMeasurement, MeSession,
  PtLedgerOverview,
  MeExerciseProgress, MeWorkoutState, MeWorkoutSession, MeDietPlan, MeCheckin, MeCheckinInput, MeContact, MeContactInput, MeForms, MeAchievements, MeMessageThread, ChatMessage, MePhoto, MePhotoType,
  MeAiHistory,
  MeLastPerformance, MeWorkoutLogInput, MeWorkoutSummary, MeGoals, MeGoal, MeGoalInput, MeRecap, MeRenewal,
  MeRequestState, MePauseInput, MeFitnessHistory,
  MeFormCheck, SessionFeedback, SessionFeedbackInput,
  MeBooking, MeBookingAvailability,
  ProgressRetestOverview, ProgressComparison, ProgressHabitLog, ProgressHabitDashboard,
  ProgressHabitPreferences, ProgressDashboard,
  InvitationPreview, InvoiceQuery, InvoiceTotals, LoginEvent, LoginEventQuery,
  OrgBillingProfile, OrgInternalNotes, OrgUser, Organization, OrganizationDetail,
  PlatformUser, PlatformUserQuery, PlatformUserSummary,
  PlanChangeQuote, PlatformAnalytics, PlatformBillingSettings, PlatformFeature,
  PlatformOverview, PlatformPaymentSettings, PlatformPaymentSettingsInput, ResolvedFeature,
  SecurityOverview, SecurityThreats, StorageObject, StorageOverview, StorageStudio,
  StorageTrendPoint, SubCheckoutQueueRow, SubCheckoutStats, SubDetail, SubKpis, SubStudio,
  DataRequest, DataRequestType, LegalHold,
  SubscriptionInvoice, SubscriptionMetrics, SupportOverview, SupportTicket, SystemHealth,
  TicketMessage, TicketPriority, TicketStatus, UpiRejectReason,
  CommandCenterSnapshot, CommandCenterCommand, CommandCenterRunResult,
  CommandCenterRunResponse, CommandCenterApproval, CommandCenterApprovalMode,
  CommandCenterSettings,
  CommandCenterApiRestartStatus, CommandCenterDryRun,
  CommandCenterStreamTicket, AiModelInventory,
  SystemAlert, SystemAlertList, GuardianReport, GuardianNarration, CommandCenterTimeline,
  CommandCenterAvailability, AlertSilence, AlertSilenceList,
  LogTail, LogHistory,
  PlatformKpis, TenancyHealth, TenancyOrphans, TenancyOrphanRow,
  TenancyAttemptRow, TenancyKnownGap,
  TenancyIsolationRunResult, StudioHealth, StudioMemberships,
  StudioPtRevenue, PlatformSearchResponse, PlatformSearchKind,
  HostingerAssistantAnswer, HostingerApprovalSummary, HostingerCatalogue,
  HostingerCredential, HostingerCredentialState, HostingerDashboard,
  HostingerDockerProject, HostingerHistoryRow, HostingerOperationParams,
  HostingerOperationResult, HostingerPendingApproval, HostingerPlan,
  HostingerSlot, HostingerStatus, HostingerVpsDetail,
} from '../types';

// The `admin` namespace held exportDatabase() and backupDatabase(). Both are
// gone: neither had a backend route — /api/admin serves only the four reset
// operations — and nothing in the app called either, so they were two ways to
// wire a button straight to a 404. If database export/backup is wanted, add it
// as a feature with a route behind it, not as a client stub.

// ── The Command Center API (platform control plane) ───────────────────────
//
// Backed by /api/platform/*. These calls were addressed to /api/super-admin
// until the control plane was separated out; the backend still mounts that
// path, so the rename here is not a cutover and nothing breaks if one is
// missed. The new name is the boundary's name rather than a role's — see the
// mount comment in the backend's src/server.js for why that distinction is
// worth a rename.
//
// Reaching any of it requires more than a role. The backend gates the whole
// namespace on requirePlatformOwner: role='super_admin', a live grant in
// platform_owners, a session opened at the Command Center door, and no
// impersonation in flight.
/** A studio application awaiting review in the Command Centre. */
export interface StudioRegistration {
  id: string;
  full_name: string;
  business_name: string;
  mobile: string;
  email: string;
  status: 'pending' | 'approved' | 'rejected';
  organization_id: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * A document in the shared MPTS corpus — the platform-wide knowledge every
 * studio's AI generation is grounded in, alongside the studio's own documents.
 *
 * `status` is ingestion (extraction + chunking + embedding); `approval_status`
 * is the review gate. A document is retrievable only when BOTH are ready and
 * approved, which is why the console shows them as two separate states.
 */
export interface PlatformKnowledgeDocument {
  id: string;
  title: string;
  source_version: string | null;
  category: 'sop' | 'guide' | 'policy';
  filename: string;
  mime_type: string;
  file_size_bytes: number;
  content_hash: string | null;
  status: 'processing' | 'ready' | 'failed';
  error_message: string | null;
  chunk_count: number;
  approval_status: 'pending' | 'approved' | 'revoked';
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  /** Derived by the server: approval_status === 'approved'. */
  is_active: boolean;
}

export const superAdmin = {
  registrations: (status: 'pending' | 'approved' | 'rejected' | 'all' = 'pending') =>
    http<{ data: StudioRegistration[]; counts: Record<string, number> }>(
      `/api/platform/registrations?status=${status}`,
    ),
  approveRegistration: (id: string, note?: string) =>
    http<{ data: { id: string; status: string; organization_id: string } }>(
      `/api/platform/registrations/${id}/approve`,
      { method: 'POST', body: JSON.stringify({ note: note ?? '' }) },
    ),
  rejectRegistration: (id: string, note?: string) =>
    http<{ data: StudioRegistration }>(
      `/api/platform/registrations/${id}/reject`,
      { method: 'POST', body: JSON.stringify({ note: note ?? '' }) },
    ),
  /**
   * The platform user directory — every account, across every studio.
   *
   * Filters are sent only when set, so an empty query is the whole platform
   * rather than a request full of blanks. The server caps `limit` at 200
   * regardless of what is asked for, and returns the UNPAGED total alongside
   * the page so the header count does not require fetching everything.
   */
  listUsers: (query: PlatformUserQuery = {}) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    }
    const suffix = qs.toString() ? `?${qs}` : '';
    return http<{ data: PlatformUser[]; total: number; limit: number; offset: number }>(
      `/api/platform/users${suffix}`,
    );
  },
  userSummary: () =>
    http<{ data: PlatformUserSummary }>('/api/platform/users/summary'),
  /** Creates a separate org-less operator account and emails a setup link. */
  createOperator: (data: { name: string; email: string }) =>
    http<{ data: { id: string; name: string; email: string; message: string } }>(
      '/api/platform/users/operators',
      { method: 'POST', body: JSON.stringify(data) },
    ),
  /** Re-grants cross-tenant access to an existing org-less operator account. */
  grantPlatformAccess: (userId: string) =>
    http<{ data: { id: string; message: string } }>(
      `/api/platform/users/${userId}/platform-access`, { method: 'POST' },
    ),
  /** Revokes the grant and ends every session for that operator. */
  revokePlatformAccess: (userId: string) =>
    http<{ data: { id: string; message: string } }>(
      `/api/platform/users/${userId}/platform-access`, { method: 'DELETE' },
    ),
  listOrgs: () =>
    http<{ data: Organization[] }>('/api/platform/organizations'),
  getOrg: (id: string) =>
    http<{ data: OrganizationDetail }>(`/api/platform/organizations/${id}`),
  /**
   * Omitting `password` selects the INVITATION path: the account is created
   * with no usable password and the owner is emailed a single-use link.
   * Passing one keeps the original behaviour, for when SMTP is unavailable.
   */
  createOrg: (data: { name: string; trainer_name?: string; email: string; mobile?: string; password?: string }) =>
    http<{ data: {
      organization: Organization;
      owner: OrgUser;
      onboarding: 'invitation' | 'password';
      invitation: Invitation | null;
      /** Whether the invitation email actually left. False is actionable. */
      email_sent: boolean;
      email_error: string | null;
    } }>('/api/platform/organizations', {
      method: 'POST', body: JSON.stringify(data),
    }),
  updateOrg: (id: string, data: { name?: string; status?: 'active' | 'suspended'; storage_limit_mb?: number | null }) =>
    http<{ data: Organization }>(`/api/platform/organizations/${id}`, {
      method: 'PATCH', body: JSON.stringify(data),
    }),
  setUserActive: (id: string, is_active: boolean) =>
    http<{ data: OrgUser }>(`/api/platform/users/${id}`, {
      method: 'PATCH', body: JSON.stringify({ is_active }),
    }),
  resetPassword: (id: string, password: string) =>
    http<{ data: { id: string; message: string } }>(`/api/platform/users/${id}/reset-password`, {
      method: 'POST', body: JSON.stringify({ password }),
    }),
  /**
   * Emails the account a link to set their own password. Unlike the public
   * forgot-password endpoint, this one reports what actually happened —
   * 503 if SMTP is unconfigured, 502 if the send failed — so "no email
   * arrived" is never indistinguishable from "email is not set up".
   */
  sendPasswordSetup: (id: string) =>
    http<{ data: { id: string; email: string; expires_in_minutes: number; message: string } }>(
      `/api/platform/users/${id}/send-password-setup`, { method: 'POST' },
    ),
  uploadOrgLogo: (id: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return http<{ data: Organization }>(`/api/platform/organizations/${id}/logo`, {
      method: 'POST', body: formData,
    });
  },
  overview: () =>
    http<{ data: PlatformOverview }>('/api/platform/overview'),
  /** Name, email and active state only — the server refuses a role change. */
  updateUser: (id: string, data: { name?: string; email?: string; is_active?: boolean }) =>
    http<{ data: OrgUser }>(`/api/platform/users/${id}`, {
      method: 'PATCH', body: JSON.stringify(data),
    }),
  deleteUser: (id: string) =>
    http<{ data: { id: string; message: string } }>(`/api/platform/users/${id}`, {
      method: 'DELETE',
    }),
  listActivity: (params: { org_id?: string; user_id?: string; action?: string; limit?: number; offset?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.org_id) qs.set('org_id', params.org_id);
    if (params.user_id) qs.set('user_id', params.user_id);
    if (params.action) qs.set('action', params.action);
    if (params.limit != null) qs.set('limit', String(params.limit));
    if (params.offset != null) qs.set('offset', String(params.offset));
    const q = qs.toString();
    return http<{ data: ActivityEntry[]; paging: { limit: number; offset: number; count: number } }>(
      `/api/platform/activity${q ? `?${q}` : ''}`,
    );
  },
  // ── Admin Management operator actions ──────────────────────────────
  /** Revokes every live session for one account (bumps token_version).
   *  Deliberately does not touch the password. */
  forceLogout: (userId: string) =>
    http<{ data: { id: string; message: string } }>(`/api/platform/users/${userId}/force-logout`, { method: 'POST' }),
  /** Clears the enrolled authenticator and revokes sessions with it. */
  resetMfa: (userId: string) =>
    http<{ data: { id: string; was_enabled: boolean; message: string } }>(`/api/platform/users/${userId}/reset-mfa`, { method: 'POST' }),
  /** Extends the studio's current period (or trial) by a delta. */
  bonusDays: (orgId: string, days: number, reason?: string) =>
    http<{ data: { id: string; field: string; previous: string | null; days: number } }>(
      `/api/platform/organizations/${orgId}/subscription/bonus-days`,
      { method: 'POST', body: JSON.stringify({ days, ...(reason ? { reason } : {}) }) },
    ),
  orgNotes: (orgId: string) =>
    http<{ data: OrgInternalNotes }>(`/api/platform/organizations/${orgId}/notes`),
  saveOrgNotes: (orgId: string, notes: string) =>
    http<{ data: OrgInternalNotes }>(`/api/platform/organizations/${orgId}/notes`, {
      method: 'PUT', body: JSON.stringify({ notes }),
    }),

  /** Audit Centre. Distinct from `activity` above: that is the dashboard's
   *  recent-events feed, this is the filterable investigative view with a
   *  real total and the previous value of each change. */
  audit: (params: AuditQuery = {}) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    }
    const q = qs.toString();
    return http<{ data: AuditEntry[]; paging: AuditPaging & { count: number } }>(
      `/api/platform/audit${q ? `?${q}` : ''}`,
    );
  },
  auditFilters: () => http<AuditFilters>('/api/platform/audit/filters'),
  /** Built rather than fetched: the browser must navigate to it so the file
   *  downloads with the server's Content-Disposition. */
  auditExportUrl: (params: AuditQuery = {}) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '' && k !== 'limit' && k !== 'offset') qs.set(k, String(v));
    }
    const q = qs.toString();
    return `${apiBase()}/api/platform/audit/export${q ? `?${q}` : ''}`;
  },
  systemHealth: () => http<SystemHealth>('/api/platform/system-health'),

  /** Command Center. One call returns every card; a card that failed reports
   *  its own status inside the payload rather than failing the request, so this
   *  never rejects just because one dependency is down. */
  commandCenter: (opts: { cards?: string[]; fresh?: boolean } = {}) => {
    const qs = new URLSearchParams();
    if (opts.cards?.length) qs.set('cards', opts.cards.join(','));
    if (opts.fresh) qs.set('fresh', '1');
    const q = qs.toString();
    return http<{ data: CommandCenterSnapshot }>(
      `/api/platform/command-center/snapshot${q ? `?${q}` : ''}`,
    );
  },

  /** The full AI model inventory: every model the gateway's catalog lists,
   *  joined to the routing tiers that name it and to its last served request.
   *  Too large for the snapshot tick, so it is read on demand. `fresh`
   *  re-reads the gateway rather than its 10-second memo. Takes no host,
   *  provider or model — the server reads only its own configured gateway. */
  commandCenterAiModels: (opts: { fresh?: boolean } = {}) =>
    http<{ data: AiModelInventory }>(
      `/api/platform/command-center/ai/models${opts.fresh ? '?fresh=1' : ''}`,
    ),

  /** Mint the single-use ticket that authenticates the realtime stream.
   *
   *  A POST because it creates a credential. Called on connect and again on
   *  every reconnect: a ticket is spent by the socket it opens and expires in
   *  well under a minute, so it is never worth caching. */
  commandCenterStreamTicket: () =>
    http<{ data: CommandCenterStreamTicket }>(
      '/api/platform/command-center/stream-ticket',
      { method: 'POST' },
    ),

  /** The server's allow-list of operational commands, including the ones that
   *  cannot run here — each carries its own `unavailable_reason`. The client
   *  keeps no list of its own, so what it gates and what the server enforces
   *  cannot drift apart. */
  commandCenterCommands: () =>
    http<{ data: { commands: CommandCenterCommand[]; approvals: CommandCenterApprovalMode } }>(
      '/api/platform/command-center/commands',
    ),

  /** The pending approval queue and the caller's own recent requests. */
  commandCenterApprovals: (opts: { limit?: number } = {}) =>
    http<{ data: {
      pending: CommandCenterApproval[];
      mine: CommandCenterApproval[];
      mode: CommandCenterApprovalMode;
    } }>(
      `/api/platform/command-center/approvals${opts.limit ? `?limit=${opts.limit}` : ''}`,
    ),

  approveCommandCenterApproval: (id: string, note?: string) =>
    http<{ data: CommandCenterApproval }>(
      `/api/platform/command-center/approvals/${encodeURIComponent(id)}/approve`,
      { method: 'POST', body: { note } },
    ),

  denyCommandCenterApproval: (id: string, note?: string) =>
    http<{ data: CommandCenterApproval }>(
      `/api/platform/command-center/approvals/${encodeURIComponent(id)}/deny`,
      { method: 'POST', body: { note } },
    ),

  /** Withdraw your own pending request. Only the requester may cancel. */
  cancelCommandCenterApproval: (id: string) =>
    http<{ data: CommandCenterApproval }>(
      `/api/platform/command-center/approvals/${encodeURIComponent(id)}/cancel`,
      { method: 'POST' },
    ),

  /** Alert delivery + host thresholds, operator-tunable. */
  commandCenterSettings: () =>
    http<{ data: CommandCenterSettings }>('/api/platform/command-center/settings'),

  updateCommandCenterSettings: (body: {
    alert_webhook_url?: string | null;
    alert_sms_numbers?: string[];
    alert_whatsapp_numbers?: string[];
    host_thresholds?: Partial<CommandCenterSettings['host_thresholds']>;
  }) =>
    http<{ data: CommandCenterSettings }>('/api/platform/command-center/settings', {
      method: 'PUT',
      body,
    }),

  /**
   * Run one allow-listed command.
   *
   * The failure statuses are meaningful and callers are expected to branch on
   * them, since each needs a different response from the UI: 428 means a typed
   * confirmation is required (re-send `confirm` equal to the command name), 429
   * means the command is on cooldown, 503 means the capability is absent on
   * this deployment. They arrive as `ApiError.status`.
   */
  runCommandCenterCommand: (
    name: string,
    body: { queue?: string; confirm?: string; dryRun?: boolean; approval_id?: string } = {},
    /** Sent as x-request-id, so the caller knows the audit id before the
     *  response — which, for the API restart, may never arrive. */
    opts: { requestId?: string } = {},
  ) =>
    http<{ data: CommandCenterRunResponse }>(
      `/api/platform/command-center/commands/${encodeURIComponent(name)}`,
      { method: 'POST', body, ...(opts.requestId ? { headers: { 'x-request-id': opts.requestId } } : {}) },
    ),

  /** The API restart's outcome, recorded by the NEW API process once it has
   *  booted and read its own health. Polled after "Restart API container". */
  commandCenterApiRestartStatus: (requestId: string) =>
    http<{ data: CommandCenterApiRestartStatus }>(
      `/api/platform/command-center/commands/container.restart/status/${encodeURIComponent(requestId)}`,
    ),

  /** Alert Center. Returns the alerts and the badge counts in one call — the
   *  console polls this and would otherwise ask for both every tick. */
  commandCenterAlerts: (opts: { scope?: 'live' | 'resolved' | 'all'; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (opts.scope) qs.set('scope', opts.scope);
    if (opts.limit) qs.set('limit', String(opts.limit));
    const q = qs.toString();
    return http<{ data: SystemAlertList }>(
      `/api/platform/command-center/alerts${q ? `?${q}` : ''}`,
    );
  },

  /** "What changed": alert lifecycle events plus audited operator commands,
   *  newest first. `hours` is clamped server-side to 1..720. */
  commandCenterTimeline: (opts: { hours?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (opts.hours) qs.set('hours', String(opts.hours));
    if (opts.limit) qs.set('limit', String(opts.limit));
    const q = qs.toString();
    return http<{ data: CommandCenterTimeline }>(
      `/api/platform/command-center/timeline${q ? `?${q}` : ''}`,
    );
  },

  /** Persisted card status, bucketed for a rail. Answers "has this been
   *  flapping" across restarts, which the in-memory snapshot cannot. */
  commandCenterAvailability: (opts: { hours?: number } = {}) => {
    const qs = new URLSearchParams();
    if (opts.hours) qs.set('hours', String(opts.hours));
    const q = qs.toString();
    return http<{ data: CommandCenterAvailability }>(
      `/api/platform/command-center/availability${q ? `?${q}` : ''}`,
    );
  },

  /** Alert silence windows in force. Notification only — detection continues. */
  commandCenterSilences: () =>
    http<{ data: AlertSilenceList }>('/api/platform/command-center/silences'),

  createAlertSilence: (body: { source: string | null; reason: string; minutes: number }) =>
    http<{ data: AlertSilence }>('/api/platform/command-center/silences', {
      method: 'POST', body,
    }),

  cancelAlertSilence: (id: string) =>
    http<{ data: AlertSilence }>(
      `/api/platform/command-center/silences/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),

  /** "Seen, I am on it." Does not stop the alert tracking the condition, so an
   *  acknowledged alert that fixes itself still auto-resolves. */
  acknowledgeAlert: (id: string) =>    http<{ data: SystemAlert }>(
      `/api/platform/command-center/alerts/${encodeURIComponent(id)}/ack`,
      { method: 'POST' },
    ),

  /** Close by hand. Recorded as `manual`, which is what keeps bad detection
   *  visible: a wall of manual closures means the thresholds are wrong. */
  resolveAlert: (id: string) =>
    http<{ data: SystemAlert }>(
      `/api/platform/command-center/alerts/${encodeURIComponent(id)}/resolve`,
      { method: 'POST' },
    ),

  /** AI Guardian. Deterministic correlations across cards — no AI is called on
   *  this path, so it is safe to poll. */
  commandCenterGuardian: (opts: { fresh?: boolean } = {}) =>
    http<{ data: GuardianReport }>(
      `/api/platform/command-center/guardian${opts.fresh ? '?fresh=1' : ''}`,
    ),

  /** Narrate ONE finding. A POST, and separate from the read above, because it
   *  costs money: narrating on every poll would spend tokens restating text
   *  already on screen. The model is given the finding and its evidence, never
   *  the raw metrics, and cannot change the diagnosis or the confidence. */
  explainGuardianFinding: (id: string) =>
    http<{ data: GuardianNarration }>(
      `/api/platform/command-center/guardian/${encodeURIComponent(id)}/explain`,
      { method: 'POST' },
    ),

  /** The live tail: the API process's in-memory ring. Pass `since` to poll
   *  without re-shipping the whole window. */
  commandCenterLogs: (opts: { level?: string; q?: string; since?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams();
    if (opts.level) qs.set('level', opts.level);
    if (opts.q) qs.set('q', opts.q);
    if (opts.since) qs.set('since', String(opts.since));
    if (opts.limit) qs.set('limit', String(opts.limit));
    const q = qs.toString();
    return http<{ data: LogTail }>(`/api/platform/command-center/logs${q ? `?${q}` : ''}`);
  },

  /** Persisted history: errors and above, durable across restarts, and the only
   *  place the WORKER container's errors are visible. */
  commandCenterLogHistory: (
    opts: {
      level?: string; source?: 'api' | 'worker'; q?: string; limit?: number;
      /** Keyset cursor: the `next_before` from the previous page. */
      before?: string;
      /** Skip the stats aggregate. The poll tick passes false. */
      stats?: boolean;
    } = {},
  ) => {
    const qs = new URLSearchParams();
    if (opts.level) qs.set('level', opts.level);
    if (opts.source) qs.set('source', opts.source);
    if (opts.q) qs.set('q', opts.q);
    if (opts.limit) qs.set('limit', String(opts.limit));
    if (opts.before) qs.set('before', opts.before);
    if (opts.stats === false) qs.set('stats', '0');
    const q = qs.toString();
    return http<{ data: LogHistory }>(`/api/platform/command-center/logs/history${q ? `?${q}` : ''}`);
  },

  // ── Billing Centre ──────────────────────────────────────────────────────
  billingSettings: () => http<{ data: PlatformBillingSettings }>('/api/platform/billing/settings'),
  saveBillingSettings: (patch: Partial<PlatformBillingSettings>) =>
    http<{ data: PlatformBillingSettings }>('/api/platform/billing/settings', {
      method: 'PUT', body: JSON.stringify(patch),
    }),
  invoices: (params: InvoiceQuery = {}) =>
    http<{ data: SubscriptionInvoice[]; totals: InvoiceTotals; page: { limit: number; offset: number; has_more: boolean } }>(
      `/api/platform/billing/invoices${qsOf(params)}`,
    ),
  /** Built rather than fetched, same as auditExportUrl: the browser must
   *  navigate to it so the file lands with the server's Content-Disposition. */
  invoicesExportUrl: (params: InvoiceQuery = {}) =>
    `${apiBase()}/api/platform/billing/invoices/export${qsOf(params, ['limit', 'offset'])}`,
  invoicePdfUrl: (id: string) => `${apiBase()}/api/platform/billing/invoices/${id}/pdf`,
  orgBillingProfile: (orgId: string) =>
    http<{ data: OrgBillingProfile }>(`/api/platform/organizations/${orgId}/billing-profile`),
  saveOrgBillingProfile: (orgId: string, patch: Partial<OrgBillingProfile>) =>
    http<{ data: OrgBillingProfile }>(`/api/platform/organizations/${orgId}/billing-profile`, {
      method: 'PUT', body: JSON.stringify(patch),
    }),

  // ── Feature Manager ─────────────────────────────────────────────────────
  features: () => http<{ data: FeatureCatalogue }>('/api/platform/features'),
  updateFeature: (key: string, patch: { global_enabled?: boolean; default_enabled?: boolean; is_plan_gated?: boolean }) =>
    http<{ data: PlatformFeature }>(`/api/platform/features/${key}`, {
      method: 'PATCH', body: JSON.stringify(patch),
    }),
  setFeaturePlans: (key: string, plans: Record<string, boolean>) =>
    http<{ data: unknown }>(`/api/platform/features/${key}/plans`, {
      method: 'PUT', body: JSON.stringify({ plans }),
    }),
  featureOverrides: (key: string) =>
    http<{ data: FeatureOverrideRow[] }>(`/api/platform/features/${key}/overrides`),
  orgFeatures: (orgId: string) =>
    http<{ data: ResolvedFeature[] }>(`/api/platform/organizations/${orgId}/features`),
  setOrgFeature: (orgId: string, key: string, body: { enabled: boolean; reason: string; expires_at?: string }) =>
    http<{ data: unknown }>(`/api/platform/organizations/${orgId}/features/${key}`, {
      method: 'PUT', body: JSON.stringify(body),
    }),
  clearOrgFeature: (orgId: string, key: string) =>
    http<{ data: { cleared: boolean } }>(`/api/platform/organizations/${orgId}/features/${key}`, {
      method: 'DELETE',
    }),

  // ── Notification Centre ─────────────────────────────────────────────────
  announcements: (status?: string) =>
    http<{ data: Announcement[] }>(`/api/platform/announcements${status ? `?status=${status}` : ''}`),
  createAnnouncement: (body: AnnouncementInput) =>
    http<{ data: Announcement }>('/api/platform/announcements', {
      method: 'POST', body: JSON.stringify(body),
    }),
  updateAnnouncement: (id: string, patch: Partial<AnnouncementInput>) =>
    http<{ data: Announcement }>(`/api/platform/announcements/${id}`, {
      method: 'PATCH', body: JSON.stringify(patch),
    }),
  /** Read-only: computes reach without delivering anything. */
  previewAnnouncement: (id: string) =>
    http<{ data: AnnouncementPreview }>(`/api/platform/announcements/${id}/preview`, { method: 'POST' }),
  sendAnnouncement: (id: string) =>
    http<{ data: Announcement }>(`/api/platform/announcements/${id}/send`, { method: 'POST' }),
  scheduleAnnouncement: (id: string, scheduledFor: string) =>
    http<{ data: Announcement }>(`/api/platform/announcements/${id}/schedule`, {
      method: 'POST', body: JSON.stringify({ scheduled_for: scheduledFor }),
    }),
  cancelAnnouncement: (id: string) =>
    http<{ data: Announcement }>(`/api/platform/announcements/${id}/cancel`, { method: 'POST' }),
  deleteAnnouncement: (id: string) =>
    http<{ data: { deleted: boolean } }>(`/api/platform/announcements/${id}`, { method: 'DELETE' }),

  // ── Security Centre ─────────────────────────────────────────────────────
  /** Cross-studio product analytics. Read-only; `months` is clamped 3–24 server-side. */
  analytics: (months?: number) =>
    http<{ data: PlatformAnalytics }>(
      `/api/platform/analytics${months ? `?months=${months}` : ''}`),

  securityOverview: () => http<{ data: SecurityOverview }>('/api/platform/security/overview'),
  loginEvents: (params: LoginEventQuery = {}) =>
    http<{ data: LoginEvent[]; paging: AuditPaging }>(
      `/api/platform/security/login-events${qsOf(params)}`,
    ),
  securityThreats: (params: { hours?: number; min?: number } = {}) =>
    http<{ data: SecurityThreats }>(`/api/platform/security/threats${qsOf(params)}`),
  activeSessions: (orgId?: string) =>
    http<{ data: ActiveSession[] }>(`/api/platform/security/sessions${orgId ? `?org_id=${orgId}` : ''}`),

  // ── AI Control Centre ───────────────────────────────────────────────────
  /** Invitation management. `status` filters on the DERIVED status. */
  listInvitations: (params: { org_id?: string; status?: string; q?: string } = {}) =>
    http<{ data: Invitation[]; counts: Record<string, number>; smtp_configured: boolean }>(
      `/api/platform/invitations${qsOf(params)}`),
  resendInvitation: (id: string) =>
    http<{ data: Invitation }>(`/api/platform/invitations/${id}/resend`, { method: 'POST' }),
  /**
   * A POST because it MUTATES: the raw token is never stored, so there is no
   * existing link to read. This mints a new one and invalidates the old.
   */
  invitationLink: (id: string) =>
    http<{ data: { url: string; expires_at: string; invitation: Invitation } }>(
      `/api/platform/invitations/${id}/link`, { method: 'POST' }),
  cancelInvitation: (id: string) =>
    http<{ data: Invitation }>(`/api/platform/invitations/${id}/cancel`, { method: 'POST' }),
  invitationEvents: (id: string) =>
    http<{ data: InvitationDetail }>(`/api/platform/invitations/${id}/events`),

  aiOverview: (days = 30) => http<{ data: AiOverview }>(`/api/platform/ai/overview?days=${days}`),
  aiByStudio: (days = 30) => http<{ data: AiStudioUsage[] }>(`/api/platform/ai/by-studio?days=${days}`),
  aiByModel: (days = 30) => http<{ data: AiModelUsage[] }>(`/api/platform/ai/by-model?days=${days}`),
  aiTrend: (days = 30) => http<{ data: AiTrendPoint[] }>(`/api/platform/ai/trend?days=${days}`),
  aiSettings: () => http<{ data: AiSettings }>('/api/platform/ai/settings'),

  /**
   * Which MODEL each tier routes to — separate from aiSettings, which governs
   * how much a studio may spend rather than what it spends it on.
   */
  aiRouting: () => http<{ data: AiRouting }>('/api/platform/ai/routing'),
  /**
   * Omit a tier to leave it alone; send null to clear its override and fall
   * back to the deploy's environment variable. Those are different intents.
   */
  saveAiRouting: (patch: {
    primary_model?: string | null;
    secondary_model?: string | null;
    fallback_model?: string | null;
  }) => http<{ data: unknown }>('/api/platform/ai/routing', {
    method: 'PUT', body: JSON.stringify(patch),
  }),

  /** Exclusive global engine switch + OpenCode policy/configuration. */
  aiEngine: () => http<{ data: AiEngineSettings }>('/api/platform/ai/engine'),
  saveAiEngine: (patch: {
    config_version: number;
    active_engine?: AiEngineName;
    opencode_model?: string | null;
    opencode_allowed_tools?: string[];
    opencode_require_free?: boolean;
    opencode_allow_paid?: boolean;
    opencode_policy_ack?: boolean;
  }) => http<{ data: AiEngineSettings; effective_model?: string | null }>('/api/platform/ai/engine', {
    method: 'PUT', body: JSON.stringify(patch),
  }),
  aiEngineModels: (params: { engine?: AiEngineName; refresh?: boolean } = {}) =>
    http<{ data: { engine: AiEngineName; models: AiEngineModel[]; stale: boolean; problem?: string } }>(
      `/api/platform/ai/engine/models${qsOf({
        engine: params.engine,
        refresh: params.refresh ? '1' : undefined,
      })}`,
    ),
  aiEngineHealth: () =>
    http<{ data: AiEngineHealthResponse }>('/api/platform/ai/engine/health'),
  aiEngineAudit: (params: { limit?: number; before?: number } = {}) =>
    http<{ data: AiEngineAuditEntry[] }>(`/api/platform/ai/engine/audit${qsOf(params)}`),
  saveAiSettings: (patch: { enforcement_enabled?: boolean; default_monthly_tokens?: number | null; monthly_cost_inr?: number | null; warn_at_pct?: number }) =>
    http<{ data: AiSettings; studios_already_over: number | null }>('/api/platform/ai/settings', {
      method: 'PUT', body: JSON.stringify(patch),
    }),
  saveAiRate: (model: string, body: { provider?: string | null; prompt_per_1k_inr: number; completion_per_1k_inr: number }) =>
    http<{ data: AiModelRate }>(`/api/platform/ai/rates/${encodeURIComponent(model)}`, {
      method: 'PUT', body: JSON.stringify(body),
    }),
  setOrgAiLimit: (orgId: string, body: { monthly_tokens: number | null; reason?: string }) =>
    http<{ data: unknown }>(`/api/platform/organizations/${orgId}/ai-limit`, {
      method: 'PUT', body: JSON.stringify(body),
    }),
  clearOrgAiLimit: (orgId: string) =>
    http<{ data: { cleared: boolean } }>(`/api/platform/organizations/${orgId}/ai-limit`, { method: 'DELETE' }),

  // ── Support Centre (platform side) ──────────────────────────────────────
  supportOverview: () => http<{ data: SupportOverview }>('/api/platform/support/overview'),
  supportTickets: (params: { status?: string; priority?: string; category?: string; org_id?: string; unassigned?: string; q?: string; limit?: number } = {}) =>
    http<{ data: SupportTicket[] }>(`/api/platform/support/tickets${qsOf(params)}`),
  supportTicket: (id: string) => http<{ data: SupportTicket }>(`/api/platform/support/tickets/${id}`),
  replyToTicket: (id: string, body: string, isInternal = false) =>
    http<{ data: TicketMessage }>(`/api/platform/support/tickets/${id}/messages`, {
      method: 'POST', body: JSON.stringify({ body, is_internal: isInternal }),
    }),
  updateTicket: (id: string, patch: { status?: TicketStatus; priority?: TicketPriority; assigned_to?: string | null }) =>
    http<{ data: SupportTicket }>(`/api/platform/support/tickets/${id}`, {
      method: 'PATCH', body: JSON.stringify(patch),
    }),

  // ── Storage accounting ──────────────────────────────────────────────────
  // Every response carries `measuring_since`: objects written before the
  // ledger existed have no row, so these are bytes ACCOUNTED, not bytes in
  // the bucket. The UI is expected to say so.
  storageOverview: (days = 30) => http<{ data: StorageOverview }>(`/api/platform/storage/overview?days=${days}`),
  storageByStudio: () =>
    http<{ data: StorageStudio[]; meta: { measuring_since: string | null } }>('/api/platform/storage/by-studio'),
  storageTrend: (days = 30) => http<{ data: StorageTrendPoint[] }>(`/api/platform/storage/trend?days=${days}`),
  storageLargest: (limit = 25) => http<{ data: StorageObject[] }>(`/api/platform/storage/largest?limit=${limit}`),

  // ── Data & Privacy (DSAR + legal hold) ───────────────────────────────────
  // The export is a POST that returns a file, so the panel downloads it with
  // fetch + blob rather than this helper; this builds the URL.
  dataRequestExportUrl: (id: string) => `${apiBase()}/api/platform/data-requests/${id}/export`,
  listDataRequests: (params: { organization_id?: string; status?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.organization_id) qs.set('organization_id', params.organization_id);
    if (params.status) qs.set('status', params.status);
    const q = qs.toString();
    return http<{ data: DataRequest[] }>(`/api/platform/data-requests${q ? `?${q}` : ''}`);
  },
  createDataRequest: (data: { organization_id: string; pt_client_id?: string | null; type: DataRequestType; reason: string }) =>
    http<{ data: DataRequest }>('/api/platform/data-requests', {
      method: 'POST', body: JSON.stringify(data),
    }),
  eraseDataRequest: (id: string, data: { confirm: 'ERASE'; reason: string }) =>
    http<{ data: { request: DataRequest; result: Record<string, unknown> } }>(
      `/api/platform/data-requests/${id}/erase`, { method: 'POST', body: JSON.stringify(data) },
    ),
  rejectDataRequest: (id: string, reason: string) =>
    http<{ data: DataRequest }>(`/api/platform/data-requests/${id}/reject`, {
      method: 'POST', body: JSON.stringify({ reason }),
    }),
  listLegalHolds: (params: { organization_id?: string; active?: boolean } = {}) => {
    const qs = new URLSearchParams();
    if (params.organization_id) qs.set('organization_id', params.organization_id);
    if (params.active) qs.set('active', 'true');
    const q = qs.toString();
    return http<{ data: LegalHold[] }>(`/api/platform/legal-holds${q ? `?${q}` : ''}`);
  },
  placeLegalHold: (data: { organization_id: string; pt_client_id?: string | null; reason: string }) =>
    http<{ data: LegalHold }>('/api/platform/legal-holds', {
      method: 'POST', body: JSON.stringify(data),
    }),
  releaseLegalHold: (id: string, reason: string) =>
    http<{ data: LegalHold }>(`/api/platform/legal-holds/${id}/release`, {
      method: 'POST', body: JSON.stringify({ reason }),
    }),

  impersonate: (orgId: string, opts: { userId?: string; mode?: 'read_only' | 'full'; reason: string }) =>
    http<{ data: ImpersonationSession }>(`/api/platform/organizations/${orgId}/impersonate`, {
      method: 'POST',
      body: JSON.stringify({
        reason: opts.reason,
        ...(opts.userId ? { user_id: opts.userId } : {}),
        ...(opts.mode ? { mode: opts.mode } : {}),
      }),
    }),
  // ── Impersonation sessions (migration 285) ──────────────────────────────
  // `asPlatform` is load-bearing: these calls must run as the operator's
  // platform session, not as the studio identity currently being impersonated.
  impersonationSessions: (params: { status?: 'all' | 'active' | 'ended'; organizationId?: string; limit?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.status) q.set('status', params.status);
    if (params.organizationId) q.set('organization_id', params.organizationId);
    if (params.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return http<{ data: ImpersonationSessionRecord[] }>(`/api/platform/impersonation/sessions${qs ? `?${qs}` : ''}`, { asPlatform: true });
  },
  impersonationSessionActions: (id: string) =>
    http<{ data: ImpersonationAction[] }>(`/api/platform/impersonation/sessions/${id}/actions`, { asPlatform: true }),
  endImpersonationSession: (id: string) =>
    http<{ data: { id: string; ended_at: string; end_reason: string } }>(`/api/platform/impersonation/sessions/${id}/end`, {
      method: 'POST', asPlatform: true,
    }),
  revokeImpersonationSession: (id: string, reason?: string) =>
    http<{ data: { id: string; ended_at: string; end_reason: string; revoked_at: string } }>(`/api/platform/impersonation/sessions/${id}/revoke`, {
      method: 'POST', asPlatform: true, body: JSON.stringify({ reason }),
    }),
  // ── Subscription / billing management ──
  subscriptions: () =>
    http<{ data: { studios: SubStudio[]; kpis: SubKpis } }>('/api/platform/subscriptions'),
  /** SaaS run-rate metrics: MRR/ARR, plan mix, conversion, founders, trends. */
  /** The plan catalogue, on the platform boundary. /api/subscription/plans is
   *  a tenant route and refuses a Command Center session. */
  plans: () =>
    http<{ data: { plans: SubPlan[]; founder_slots_remaining: number; founder_limit: number } }>('/api/platform/plans'),
  subscriptionMetrics: () =>
    http<{ data: SubscriptionMetrics }>('/api/platform/subscription-metrics'),
  /** Cash-trend and MRR run-rate projections, two separate models. */
  revenueForecast: (months = 6) =>
    http<{ data: RevenueForecast }>(`/api/platform/revenue-forecast?months=${months}`),

  // ── Coupons ──────────────────────────────────────────────────────────────
  listCoupons: () => http<{ data: Coupon[] }>('/api/platform/coupons'),
  couponRedemptions: (id: string) =>
    http<{ data: { id: string; organization_name: string | null; gross_amount_inr: number; discount_inr: number; net_amount_inr: number; redeemed_at: string }[] }>(
      `/api/platform/coupons/${id}/redemptions`),
  createCoupon: (data: {
    code: string; description?: string;
    discount_type: 'percent' | 'fixed'; discount_value: number;
    max_discount_inr?: number | null; min_amount_inr?: number | null;
    applies_to_plans?: string[] | null;
    max_redemptions?: number | null; max_per_org?: number | null;
    valid_from?: string | null; valid_until?: string | null;
  }) => http<{ data: Coupon }>('/api/platform/coupons', { method: 'POST', body: JSON.stringify(data) }),
  updateCoupon: (id: string, data: Partial<Pick<Coupon, 'description' | 'is_active' | 'max_redemptions' | 'max_per_org' | 'valid_from' | 'valid_until' | 'min_amount_inr' | 'max_discount_inr'>>) =>
    http<{ data: Coupon }>(`/api/platform/coupons/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  /** Only possible while unused — a redeemed coupon is deactivated, not deleted. */
  deleteCoupon: (id: string) =>
    http<{ data: { deleted: boolean } }>(`/api/platform/coupons/${id}`, { method: 'DELETE' }),
  getSubscription: (orgId: string) =>
    http<{ data: SubDetail }>(`/api/platform/organizations/${orgId}/subscription`),
  activateSubscription: (orgId: string, body: { plan_code: string; amount_inr?: number; method?: string; reference?: string; notes?: string; period_months?: number }) =>
    http<{ data: {
      plan_code: string; amount_inr: number; gross_amount_inr: number;
      period_end: string; invoice_number: string;
      founder_granted: boolean; founder_number: number | null;
    } }>(`/api/platform/organizations/${orgId}/subscription/activate`, { method: 'POST', body: JSON.stringify(body) }),
  freezeSubscription: (orgId: string, reason?: string) =>
    http<{ data: unknown }>(`/api/platform/organizations/${orgId}/subscription/freeze`, { method: 'POST', body: JSON.stringify({ reason }) }),
  reactivateSubscription: (orgId: string, reason?: string) =>
    http<{ data: unknown }>(`/api/platform/organizations/${orgId}/subscription/reactivate`, { method: 'POST', body: JSON.stringify({ reason }) }),
  cancelSubscription: (orgId: string) =>
    http<{ data: unknown }>(`/api/platform/organizations/${orgId}/subscription/cancel`, { method: 'POST', body: JSON.stringify({}) }),
  changeExpiry: (orgId: string, body: { trial_ends_at?: string | null; current_period_end?: string | null }) =>
    http<{ data: unknown }>(`/api/platform/organizations/${orgId}/subscription/expiry`, { method: 'PATCH', body: JSON.stringify(body) }),
  grantFounder: (orgId: string) =>
    http<{ data: unknown }>(`/api/platform/organizations/${orgId}/subscription/founder`, { method: 'POST', body: JSON.stringify({}) }),
  // ── Subscription self-checkout queue (the command centre) ───────────────
  platformPaymentSettings: () =>
    http<{ data: PlatformPaymentSettings | null; configured: boolean; enabled: boolean }>(
      '/api/platform/platform-payment-settings'),
  savePlatformPaymentSettings: (body: PlatformPaymentSettingsInput) =>
    http<{ data: PlatformPaymentSettings }>('/api/platform/platform-payment-settings', {
      method: 'PUT', body: JSON.stringify(body),
    }),
  subscriptionRequests: (params: { status?: string; q?: string; limit?: number; offset?: number } = {}) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') qs.set(k, String(v));
    const q = qs.toString();
    return http<{
      data: SubCheckoutQueueRow[]; total: number; stats: SubCheckoutStats;
      reject_reasons: Record<UpiRejectReason, string>;
    }>(`/api/platform/subscription-requests${q ? `?${q}` : ''}`);
  },
  approveSubscriptionRequest: (id: string) =>
    http<{ data: { request: SubCheckoutQueueRow; activation: unknown } }>(
      `/api/platform/subscription-requests/${id}/approve`, { method: 'POST' }),
  rejectSubscriptionRequest: (id: string, reason: UpiRejectReason, note?: string) =>
    http<{ data: { reason: UpiRejectReason; note: string | null } }>(
      `/api/platform/subscription-requests/${id}/reject`, {
        method: 'POST', body: JSON.stringify({ reason, note }),
      }),

  refundPayment: (paymentId: string) =>
    http<{ data: unknown }>(`/api/platform/subscription-payments/${paymentId}/refund`, { method: 'POST', body: JSON.stringify({}) }),
  /** Price a studio's requested plan change before executing it (proration credit, amount due). */
  changeQuote: (orgId: string, planCode: string) =>
    http<{ data: PlanChangeQuote }>(`/api/platform/organizations/${orgId}/subscription/change-quote?plan_code=${encodeURIComponent(planCode)}`),
  /** Execute a studio's requested upgrade/renewal once payment is confirmed — credits unused
   *  time on the current plan and restarts the period from now (never use activateSubscription
   *  for this: it stacks time on top instead of crediting it, double-granting days). */
  changePlan: (orgId: string, body: { plan_code: string; amount_inr?: number; method?: string; reference?: string; notes?: string }) =>
    http<{ data: {
      plan_code: string; amount_inr: number; period_end: string; invoice_number: string;
      new_plan: { code: string; name: string };
    } }>(`/api/platform/organizations/${orgId}/subscription/change`, { method: 'POST', body: JSON.stringify(body) }),

  // ── Command Centre Phase 5 — home-screen KPIs, tenancy health, studio 360, search ──
  // Every endpoint here is server-gated by PLATFORM_GUARD; the client treats
  // the response as already-trusted. Shapes mirror the actual server payload
  // so a name drift surfaces as a TS error rather than a runtime "undefined"
  // deep in a render. Mounted in super-admin.routes.js after the mail router.
  kpis: () =>
    http<{ data: PlatformKpis; cached: boolean }>('/api/platform/overview/kpis'),

  // Tenancy Health card — five independent sections, no aggregation. Honest
  // state: 247 RLS policies on public, 0 org-scoped today. Surfacing that as
  // WARNING is the point; green-padded "everything is fine" would be the lie.
  tenancyHealth: () =>
    http<{ data: TenancyHealth }>('/api/platform/tenancy-health'),
  tenancyOrphans: () =>
    http<{ data: TenancyOrphans }>('/api/platform/tenancy/orphans'),
  tenancyCrossTenantAttempts: (limit = 50, offset = 0) =>
    http<{ data: TenancyAttemptRow[]; total: number; limit: number; offset: number }>(`/api/platform/tenancy/cross-tenant-attempts?limit=${limit}&offset=${offset}`),
  tenancyKnownGaps: () =>
    http<{ data: TenancyKnownGap[] }>('/api/platform/tenancy/known-gaps'),
  // POST is the only mutation. 5-min per-user cooldown; backend returns
  // `cooldown_remaining_s` so the UI can show "Run again in 4m 12s".
  runIsolationTests: () =>
    http<{ data: TenancyIsolationRunResult }>('/api/platform/tenancy/run-isolation-tests', { method: 'POST', body: JSON.stringify({}) }),

  // Studio 360 — read-only, scoped to a single org_id in the URL. The path
  // is the auth: UUID_RE validated server-side, never a body-supplied id.
  studioHealth: (id: string) =>
    http<{ data: StudioHealth }>(`/api/platform/studios/${id}/health`),
  studioMemberships: (id: string, limit = 50, offset = 0) =>
    http<{ data: StudioMemberships }>(`/api/platform/studios/${id}/memberships?limit=${limit}&offset=${offset}`),
  studioPtRevenue: (id: string) =>
    http<{ data: StudioPtRevenue }>(`/api/platform/studios/${id}/pt-revenue`),

  // Global ⌘K search. `kinds` defaults server-side to studio/owner/trainer/client
  // when omitted. Every result carries `org_id`; the type system makes that
  // visible to consumers.
  search: (q: string, kinds?: PlatformSearchKind[]) =>
    http<{ data: PlatformSearchResponse['data']; query: string; kinds: PlatformSearchKind[]; total: number }>(
      `/api/platform/search?q=${encodeURIComponent(q)}${kinds && kinds.length ? `&kinds=${kinds.join(',')}` : ''}`
    ),

  // ── Hostinger hosting console ───────────────────────────────────────────
  //
  // The credential is write-only: it goes up in the body of connect/rotate and
  // comes back as a hint. No endpoint here returns it, and nothing in this file
  // may put it anywhere else (a query string would land in an access log).
  //
  // `/operations/read` and `/operations/execute` take an operation ID and a
  // params object. That is not a generic proxy: the backend validates the id
  // against its 61-operation allow-list and the parameters against the schema
  // for THAT operation, so an unknown id is a 400 rather than a forwarded call.
  hostingerStatus: () =>
    http<HostingerStatus>('/api/platform/hostinger/status'),
  hostingerConnect: (token: string, label?: string) =>
    http<{ state: HostingerCredentialState; unchanged: boolean; credential: HostingerCredential }>(
      '/api/platform/hostinger/credential',
      { method: 'POST', body: JSON.stringify({ token, ...(label ? { label } : {}) }) },
    ),
  hostingerRotate: (token: string, label?: string) =>
    http<{ state: HostingerCredentialState; unchanged: boolean; credential: HostingerCredential }>(
      '/api/platform/hostinger/credential/rotate',
      { method: 'POST', body: JSON.stringify({ token, ...(label ? { label } : {}) }) },
    ),
  hostingerVerify: () =>
    http<{ ok: boolean; status?: number; message?: string; code?: string }>(
      '/api/platform/hostinger/credential/verify',
      { method: 'POST', body: JSON.stringify({}) },
    ),
  hostingerRevoke: () =>
    http<{ revoked: boolean; credential: HostingerCredential }>('/api/platform/hostinger/credential', { method: 'DELETE' }),
  hostingerCredentialHistory: (limit = 50) =>
    http<{ credentials: HostingerCredential[] }>(`/api/platform/hostinger/credential/history?limit=${limit}`),
  hostingerCatalogue: () =>
    http<HostingerCatalogue>('/api/platform/hostinger/catalogue'),
  // `force` skips the server's 15-second memo. Left off for a mount and a
  // refresh-click that follows a mutation; a poll would spend the upstream
  // budget, which is shared with every other user of the same token.
  hostingerDashboard: (force = false) =>
    http<HostingerDashboard>(`/api/platform/hostinger/dashboard${force ? '?force=true' : ''}`),
  hostingerVps: (virtualMachineId: number) =>
    http<HostingerVpsDetail>(`/api/platform/hostinger/vps/${virtualMachineId}`),
  hostingerDockerProject: (virtualMachineId: number, projectName: string) =>
    http<HostingerDockerProject>(`/api/platform/hostinger/vps/${virtualMachineId}/docker/${encodeURIComponent(projectName)}`),
  hostingerWebsiteFiles: (username: string, domain: string, params: { directory?: string; path?: string; from_line?: number; max_lines?: number } = {}) =>
    http<{ ok: boolean; files: unknown; content: unknown; error: { code: string; message: string } | null }>(
      `/api/platform/hostinger/websites/${encodeURIComponent(username)}/${encodeURIComponent(domain)}/files${qsOf(params as Record<string, unknown>)}`,
    ),
  hostingerRead: (operation: string, params: HostingerOperationParams = {}) =>
    http<{ operation: string; data: unknown }>('/api/platform/hostinger/operations/read', {
      method: 'POST', body: JSON.stringify({ operation, params }),
    }),
  hostingerPlan: (operation: string, params: HostingerOperationParams = {}) =>
    http<HostingerPlan>('/api/platform/hostinger/operations/plan', {
      method: 'POST', body: JSON.stringify({ operation, params }),
    }),
  /**
   * Run an approved write.
   *
   * `secrets` is the one thing that is deliberately NOT replayed from the
   * request that created the plan — the operator types a root password here,
   * at the moment of execution, and the server never stores it.
   */
  hostingerExecute: (args: { operation: string; approvalId: string; confirmation?: string; secrets?: Record<string, string> }) =>
    http<HostingerOperationResult>('/api/platform/hostinger/operations/execute', {
      method: 'POST',
      body: JSON.stringify({
        operation: args.operation,
        approval_id: args.approvalId,
        ...(args.confirmation ? { confirmation: args.confirmation } : {}),
        ...(args.secrets && Object.keys(args.secrets).length ? { secrets: args.secrets } : {}),
      }),
    }),
  hostingerApprovals: (limit = 20) =>
    http<{ approvals: HostingerPendingApproval[] }>(`/api/platform/hostinger/approvals?limit=${limit}`),
  hostingerDenyApproval: (id: string) =>
    http<{ denied: boolean; approval_id: string }>(`/api/platform/hostinger/approvals/${id}/deny`, { method: 'POST', body: JSON.stringify({}) }),
  hostingerHistory: (params: { limit?: number; offset?: number; action?: string } = {}) =>
    http<{ rows: HostingerHistoryRow[]; total: number }>(`/api/platform/hostinger/history${qsOf(params as Record<string, unknown>)}`),
  hostingerAsk: (question: string) =>
    http<HostingerAssistantAnswer>('/api/platform/hostinger/assistant', {
      method: 'POST', body: JSON.stringify({ question }),
    }),

  // ── Shared MPTS corpus (platform-wide AI knowledge) ──────────────────
  //
  // These documents are not one studio's: an approved document is a generation
  // source for every studio. Upload starts `pending`; only an explicit approve
  // makes it retrievable, and approving a newer version of the same title
  // revokes the older one server-side.
  knowledge: {
    list: () =>
      http<{ data: PlatformKnowledgeDocument[]; corpus_version: string }>(
        '/api/platform/ai/knowledge',
      ),
    upload: (
      file: File,
      title: string,
      category: PlatformKnowledgeDocument['category'],
      sourceVersion?: string,
    ) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', title);
      formData.append('category', category);
      if (sourceVersion) formData.append('source_version', sourceVersion);
      return http<{ data: PlatformKnowledgeDocument }>('/api/platform/ai/knowledge', {
        method: 'POST',
        body: formData,
      });
    },
    approve: (id: string) =>
      http<{ data: PlatformKnowledgeDocument; corpus_version: string }>(
        `/api/platform/ai/knowledge/${id}/approve`,
        { method: 'POST' },
      ),
    revoke: (id: string) =>
      http<{ data: PlatformKnowledgeDocument; corpus_version: string }>(
        `/api/platform/ai/knowledge/${id}/revoke`,
        { method: 'POST' },
      ),
    reindex: (id: string) =>
      http<{ message: string }>(`/api/platform/ai/knowledge/${id}/reindex`, { method: 'POST' }),
    delete: (id: string) =>
      http<{ message: string }>(`/api/platform/ai/knowledge/${id}`, { method: 'DELETE' }),
  },
};

// ── Settings ──────────────────────────────────────────────
export const settings = {
  /** All key-value settings (system_settings table) */
  getAll: () =>
    http<{ settings: Record<string, unknown> }>('/api/settings'),

  /** Update generic settings (key-value) */
  update: (data: Record<string, string>) =>
    http<{ message: string; count: number }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

};

// ── Feature flags ─────────────────────────────────────────
// The studio's read-only view of what the platform has enabled for it. The
// organization comes off the session server-side; there is no parameter for
// which studio to ask about. A platform operator gets `{}` (no tenant, so no
// per-studio answer) — see features-context for why that reads as "all on".
export const features = {
  map: () => http<{ data: Record<string, boolean> }>('/api/features'),
};

// ── Invitations (public) ──────────────────────────────────
// Used by an admin who has no session yet. The token in the URL is the only
// credential, so nothing here sends an Authorization header.
export const invitations = {
  preview: (token: string) =>
    http<{ data: InvitationPreview }>(`/api/invitations/${encodeURIComponent(token)}`),
  accept: (token: string, password: string) =>
    http<{ data: { activated: boolean; email: string } }>(
      `/api/invitations/${encodeURIComponent(token)}/accept`,
      { method: 'POST', body: JSON.stringify({ password }) }
    ),
};

// ── The signed-in member's own data ───────────────────────
// Every one of these is scoped server-side to req.user.pt_client_id — no
// route takes an id, so there is nothing here for a caller to tamper with.
// See src/modules/client-portal on the backend.
export const me = {
  profile: () => http<{ data: MeProfile }>('/api/me/profile'),
  coach: () => http<{ data: MeCoach }>('/api/me/coach'),
  membership: () => http<{ data: MeMembership }>('/api/me/membership'),
  /** PT session packages the member still holds. Empty when the studio does not track them. */
  sessionBalance: () => http<{ data: MeSessionBalance[] }>('/api/me/session-balance'),
  /** The member's own session ledger: authority, balances, terms and history. */
  ptLedger: () => http<{ data: PtLedgerOverview }>('/api/me/pt-ledger'),
  payments: () => http<{ data: MePayment[] }>('/api/me/payments'),
  attendance: () => http<{ data: MeAttendance[] }>('/api/me/attendance'),
  measurements: () => http<{ data: MeMeasurement[] }>('/api/me/measurements'),
  /** Sessions the trainer logged, newest first, with the sets done. */
  sessions: () => http<{ data: MeSession[] }>('/api/me/sessions'),
  /** Free slots inside the trainer's published availability, starting today. */
  bookingAvailability: (days?: number) =>
    http<{ data: MeBookingAvailability }>(
      `/api/me/booking/availability${days ? `?days=${days}` : ''}`,
    ),
  /** This client's upcoming booked sessions, with the cutoff already applied. */
  bookings: () => http<{ data: MeBooking[] }>('/api/me/booking'),
  book: (date: string, start: string) =>
    http<{ data: MeBooking }>('/api/me/booking', {
      method: 'POST', body: JSON.stringify({ date, start }),
    }),
  rescheduleBooking: (id: string, date: string, start: string) =>
    http<{ data: MeBooking }>(`/api/me/booking/${id}`, {
      method: 'PATCH', body: JSON.stringify({ date, start }),
    }),
  cancelBooking: (id: string) =>
    http<{ data: { id: string; status: string } }>(`/api/me/booking/${id}`, { method: 'DELETE' }),
  workout: () => http<MeWorkoutState>('/api/me/workout'),
  /**
   * One exercise's per-session best, from the member's own logged sets.
   *
   * Same arithmetic as the trainer's analytics screen, scoped to the signed-in
   * member. Strength and cardio come back on the same rows; a session only
   * carries the shape it recorded.
   */
  workoutProgress: (exerciseName: string) =>
    http<{ data: MeExerciseProgress[] }>(
      `/api/me/workout/progress?exercise_name=${encodeURIComponent(exerciseName)}`,
    ),
  diet: () => http<{ data: MeDietPlan[] }>('/api/me/diet'),
  checkins: () => http<{ data: { this_week: string; checkins: MeCheckin[] } }>('/api/me/checkins'),
  /** This week's check-in. The server picks the week; nothing here names a client. */
  submitCheckin: (body: MeCheckinInput) =>
    http<{ data: MeCheckin }>('/api/me/checkins', { method: 'POST', body: JSON.stringify(body) }),
  /** Mobile and/or address. Anything else about the record is the trainer's to change. */
  /** The member's own profile photo: a cropped, downscaled JPEG/PNG/WebP data URL. */
  setPhoto: (photo: string) =>
    http<{ data: { photo_url: string | null } }>('/api/me/photo', { method: 'POST', body: JSON.stringify({ photo }) }),
  removePhoto: () =>
    http<{ data: { photo_url: string | null } }>('/api/me/photo', { method: 'DELETE' }),
  updateContact: (body: MeContactInput) =>
    http<{ data: MeContact }>('/api/me/profile', { method: 'PATCH', body: JSON.stringify(body) }),
  /** The member's conversation with their studio; opening it marks the studio's messages read. */
  messages: (before?: string) =>
    http<{ data: MeMessageThread }>(`/api/me/messages${before ? `?before=${encodeURIComponent(before)}` : ''}`),
  messagesUnread: () => http<{ data: { unread: number } }>('/api/me/messages/unread-count'),
  sendMessage: (body: string) =>
    http<{ data: ChatMessage }>('/api/me/messages', { method: 'POST', body: JSON.stringify({ body }) }),
  /** The member's own AI thread. The stream endpoint is lib/ai-stream.ts. */
  aiHistory: () => http<{ data: MeAiHistory }>('/api/me/ai/history'),
  aiClear: () =>
    http<{ data: { cleared: boolean } }>('/api/me/ai/history', { method: 'DELETE' }),
  /** Progress photos, the trainer's and the member's own. */
  photos: () => http<{ data: MePhoto[] }>('/api/me/progress-photos'),
  /** Multipart upload. The server decides the type from the bytes; send a compressed JPEG. */
  uploadPhoto: (file: Blob, photoType: MePhotoType, takenAt?: string) => {
    const form = new FormData();
    form.append('photo_type', photoType);
    if (takenAt) form.append('taken_at', takenAt);
    form.append('photo', file, 'progress.jpg');
    return http<{ data: MePhoto }>('/api/me/progress-photos', { method: 'POST', body: form });
  },
  /** Only the member's own uploads; a trainer's photo is a 404. */
  deletePhoto: (id: string) =>
    http<void>(`/api/me/progress-photos/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  /** Lift videos the member sent, newest first, each with the trainer's comments. */
  formChecks: () => http<{ data: MeFormCheck[] }>('/api/me/form-checks'),
  /** Multipart: an MP4 or MOV of 60 MB at most, decided by the bytes server-side. */
  uploadFormCheck: (file: Blob, exercise: string, note?: string) => {
    const form = new FormData();
    form.append('exercise', exercise);
    if (note) form.append('note', note);
    form.append('video', file, 'lift.mp4');
    return http<{ data: MeFormCheck }>('/api/me/form-checks', { method: 'POST', body: form });
  },

  /**
   * Post-session feedback. `pending` is what still needs an answer; the
   * submitted rows are the member's own history. Identity is the session's —
   * no route takes a client id.
   */
  feedback: (status: 'pending' | 'submitted' | 'all' = 'all') =>
    http<{ data: SessionFeedback[] }>(`/api/me/feedback?status=${status}`),
  /** The one submission. 409 means this session was already rated. */
  submitFeedback: (id: string, body: SessionFeedbackInput) =>
    http<{ data: SessionFeedback }>(`/api/me/feedback/${encodeURIComponent(id)}`, {
      method: 'POST', body: JSON.stringify(body),
    }),
  /** Records and streaks. */
  achievements: () => http<{ data: MeAchievements }>('/api/me/achievements'),
  /** Latest PAR-Q and informed consent. */
  forms: () => http<{ data: MeForms }>('/api/me/forms'),
  /** Last time's sets and best-ever weight for each named exercise. */
  lastPerformance: (names: string[]) => {
    const qs = names.map((n) => `name=${encodeURIComponent(n)}`).join('&');
    return http<{ data: MeLastPerformance }>(`/api/me/workout/last${qs ? `?${qs}` : ''}`);
  },
  /** Save a finished workout. 201 when created, 200 when the request id was already logged. */
  logWorkout: (body: MeWorkoutLogInput) =>
    http<{ data: MeWorkoutSummary }>('/api/me/workouts', { method: 'POST', body: JSON.stringify(body) }),
  /**
   * Start today's workout, or resume the one already open. The server owns the
   * decision: the permission, the prescription snapshot and the single open
   * session. 403 SELF_WORKOUT_NOT_ALLOWED when the trainer has not enabled it.
   */
  startWorkout: (body: { assignment_id?: string | null; day_of_week?: number | null } = {}) =>
    http<{ data: { session: MeWorkoutSession; resumed: boolean; conflict?: boolean } }>('/api/me/workout/sessions', {
      method: 'POST', body: JSON.stringify(body),
    }),
  /** Autosave the in-progress workout. Safe on every change; 409 once submitted. */
  autosaveWorkout: (id: string, draft: unknown) =>
    http<{ data: { saved_at: string } }>(`/api/me/workout/sessions/${encodeURIComponent(id)}`, {
      method: 'PATCH', body: JSON.stringify({ draft }),
    }),
  /** Finalise the workout and queue it for the trainer's review. */
  submitWorkout: (id: string, input: MeWorkoutLogInput) =>
    http<{ data: { created: boolean; session_id: string; summary: MeWorkoutSummary } }>(
      `/api/me/workout/sessions/${encodeURIComponent(id)}/submit`,
      { method: 'POST', body: JSON.stringify({ draft: input }) },
    ),
  /** Discard an open workout. The row stays as 'abandoned'; nothing is deleted. */
  discardWorkout: (id: string) =>
    http<void>(`/api/me/workout/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  /**
   * Reopen a submitted workout the trainer asked changes on. The same record
   * comes back as the open session, with a draft rebuilt from what was logged.
   */
  reopenWorkout: (id: string) =>
    http<{ data: { session_id: string; draft: unknown } }>(
      `/api/me/workout/sessions/${encodeURIComponent(id)}/reopen`,
      { method: 'POST' },
    ),
  /** Module 5: countdown, seven-domain comparison, daily habits, goal and workouts in one read. */
  progress: (params: { date?: string; days?: number } = {}) =>
    http<{ data: ProgressDashboard }>(`/api/me/progress${qsOf(params)}`),
  retest: () => http<{ data: ProgressRetestOverview }>('/api/me/progress/retest'),
  comparison: () => http<{ data: ProgressComparison }>('/api/me/progress/comparison'),
  /** Read-only: the member's own fitness assessments, newest first, plus the latest mobility screening. */
  fitnessTests: () => http<{ data: MeFitnessHistory }>('/api/me/fitness-tests'),
  habitLogs: (from: string, to: string) =>
    http<{ data: ProgressHabitLog[] }>(`/api/me/habits${qsOf({ from, to })}`),
  todayHabit: (date?: string) =>
    http<{ data: ProgressHabitLog | null }>(`/api/me/habits/today${qsOf({ date })}`),
  saveHabit: (body: Record<string, unknown>) =>
    http<{ data: ProgressHabitLog }>('/api/me/habits', { method: 'POST', body: JSON.stringify(body) }),
  habitPreferences: () =>
    http<{ data: ProgressHabitPreferences }>('/api/me/habit-preferences'),
  saveHabitPreferences: (body: Partial<ProgressHabitPreferences>) =>
    http<{ data: ProgressHabitPreferences }>('/api/me/habit-preferences', {
      method: 'PUT', body: JSON.stringify(body),
    }),
  /** The member's goals, with progress computed from the records, and the studio's weight target. */
  goals: () => http<{ data: MeGoals }>('/api/me/goals'),
  createGoal: (body: MeGoalInput) =>
    http<{ data: MeGoal }>('/api/me/goals', { method: 'POST', body: JSON.stringify(body) }),
  deleteGoal: (id: string) => http<void>(`/api/me/goals/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  /** Where the plan stands, and the trainer's renewal offer if there is one. */
  renewal: () => http<{ data: MeRenewal }>('/api/me/renewal'),
  /** Ask the trainer for a renewal. `sent: false` when a request is already waiting. */
  requestRenewal: (note?: string) =>
    http<{ data: { sent: boolean } }>('/api/me/renewal/request', { method: 'POST', body: JSON.stringify({ note }) }),
  /** Whether a pause request is still waiting for the trainer. */
  pause: () => http<{ data: MeRequestState }>('/api/me/pause'),
  /** Ask the trainer to pause the plan. `sent: false` when a request is already waiting. */
  requestPause: (body: MePauseInput) =>
    http<{ data: { sent: boolean } }>('/api/me/pause/request', { method: 'POST', body: JSON.stringify(body) }),
  /** Whether a deletion request is still waiting for the trainer. */
  deletion: () => http<{ data: MeRequestState }>('/api/me/deletion'),
  /** Ask the studio to delete the account. Nothing is deleted until they act. */
  requestDeletion: () =>
    http<{ data: { sent: boolean } }>('/api/me/deletion/request', { method: 'POST' }),
  /** Built rather than fetched: opened as a download, the session cookie authorises it. */
  exportUrl: () => `${apiBase()}/api/me/export`,
  /** A PDF receipt for one of the member's payments; opened in a new tab, the session cookie authorises it. */
  paymentReceiptUrl: (paymentId: string) => `${apiBase()}/api/me/payments/${encodeURIComponent(paymentId)}/receipt`,
  /** One month in numbers; the latest month with activity when `month` is omitted. */
  recap: (month?: string) =>
    http<{ data: MeRecap }>(`/api/me/recap${month ? `?month=${encodeURIComponent(month)}` : ''}`),
  /** Built rather than fetched: opened in a new tab, the session cookie authorises it. */
  consentPdfUrl: (consentId: string) => `${apiBase()}/api/me/forms/consent/${encodeURIComponent(consentId)}/pdf`,
};

// ── Client activation (public) ────────────────────────────
// Used by a CLIENT who has no session yet — the token in the URL is the only
// credential, so nothing here sends an Authorization header. Sibling of
// `invitations` above, which does the same for studio owners.
export const clientActivation = {
  preview: (token: string) =>
    http<{ data: ClientActivationPreview }>(`/api/client-activation/${encodeURIComponent(token)}`),
  accept: (token: string, password: string) =>
    http<{ data: { activated: boolean; email: string } }>(
      `/api/client-activation/${encodeURIComponent(token)}/accept`,
      { method: 'POST', body: JSON.stringify({ password }) }
    ),
};

// ── Client logins (trainer side) ──────────────────────────
// Staff only and org-scoped on the server; a client id from here is checked
// against the caller's studio before anything is read or written.
export const clientLogin = {
  status: (clientId: string) =>
    http<{ data: ClientLoginStatus }>(`/api/client-login/${encodeURIComponent(clientId)}`),
  activate: (clientId: string) =>
    http<{ data: ClientLoginStatus; email_sent: boolean }>(
      `/api/client-login/${encodeURIComponent(clientId)}/activate`, { method: 'POST', body: '{}' }
    ),
  resend: (clientId: string) =>
    http<{ data: ClientLoginStatus; email_sent: boolean }>(
      `/api/client-login/${encodeURIComponent(clientId)}/resend`, { method: 'POST', body: '{}' }
    ),
  deactivate: (clientId: string) =>
    http<{ data: ClientLoginStatus }>(
      `/api/client-login/${encodeURIComponent(clientId)}/deactivate`, { method: 'POST', body: '{}' }
    ),
};

// ── Integrations ───────────────────────────────────────────────
//
// `test` and `connect` are gone along with the endpoints behind them. They
// stored an API key that nothing in the backend ever read, behind a "test"
// that only checked the string's prefix. A provider is added by wiring it for
// real and naming it in the backend's PROVIDERS map, not by POSTing a secret
// here. `disconnect` stays: rows written by the old flow still exist and this
// is how a studio clears one.
export const integrations = {
  list: () => http<unknown[]>('/api/integrations'),
  disconnect: (id: string) =>
    http<{ success: boolean; message: string }>(`/api/integrations/${id}/disconnect`, { method: 'POST' }),
};

// ── WhatsApp (self-hosted gateway) ─────────────────────────────
//
// A separate namespace from `integrations` above, matching the backend: those
// routes are generic `/:id/connect` handlers over a table of API keys, and this
// is a device pairing with a lifecycle. The backend mounts
// /api/integrations/whatsapp BEFORE the generic router precisely so these paths
// are not swallowed by `/:id/connect` with id='whatsapp'.

/** The states the gateway can report. Mirrors whatsapp_instances.status. */
export type WhatsAppState =
  | 'never_connected'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'reconnecting'
  | 'logged_out'
  | 'qr_timeout'
  | 'failed';

export interface WhatsAppStatus {
  state: WhatsAppState;
  phone_e164: string | null;
  connected_at?: string | null;
  disconnected_at?: string | null;
  last_error_code?: string | null;
  updated_at?: string | null;
  /** False when the gateway is not deployed — the card says so rather than erroring. */
  configured: boolean;
  /** True when the gateway could not be reached and this is the last known state. */
  stale: boolean;
}

export interface WhatsAppQr {
  /**
   * The raw pairing string, rendered to a QR client-side.
   *
   * Never persisted anywhere. Anyone who scans it links a device to the
   * studio's WhatsApp account, so it lives only in component state for the
   * seconds it is on screen.
   */
  qr: string;
  expires_in_ms: number;
}

export const whatsapp = {
  // No ttl passed anywhere in this namespace: http.ts only caches when a `ttl`
  // or `cacheMs` is given, and a cached WhatsApp status is a status that has
  // stopped tracking the connection it exists to report.
  status: () => http<WhatsAppStatus>('/api/integrations/whatsapp/status'),
  connect: () =>
    http<{ success: boolean; state: WhatsAppState }>('/api/integrations/whatsapp/connect', {
      method: 'POST',
    }),
  // Polled every couple of seconds while the modal is open; a cached QR is a
  // QR that has already expired.
  qr: () => http<WhatsAppQr>('/api/integrations/whatsapp/qr'),
  reconnect: () =>
    http<{ success: boolean; state: WhatsAppState }>('/api/integrations/whatsapp/reconnect', {
      method: 'POST',
    }),
  /** Pause: the socket closes but credentials are kept, so no new QR is needed. */
  disconnect: () =>
    http<{ success: boolean; state: WhatsAppState }>('/api/integrations/whatsapp/disconnect', {
      method: 'POST',
    }),
  /** Unlink: logs out of WhatsApp and destroys the session. A new QR is required. */
  unlink: () => http<{ success: boolean }>('/api/integrations/whatsapp', { method: 'DELETE' }),
};
