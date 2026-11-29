// API endpoints: auth, webauthn, profile.
//
// Lifted verbatim from the single `api` object in the 4,185-line api.ts.
// Method names, URLs and request shapes are unchanged; index.ts composes these
// back into the same `api` object every consumer already imports.

import { http } from '../../http';
import type { PagePortal } from '../../portals';
import type {
  NotificationPreferences, PortfolioItem, PortfolioKind, ProfileMe, ProfileUpdate, StudioContact,
  StudioContactInput, User, UserPreferences,
} from '../types';

export const auth = {
  /** Self-serve trial application. Public — the applicant has no account yet. */
  registerStudio: (body: {
    full_name: string; business_name: string; mobile: string; email: string; password: string;
  }) =>
    http<{ data: { status: string } }>('/api/registrations', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  /**
   * `portal` says which sign-in screen the person used: 'trainer' for
   * Trainer Login, 'member' for Member Login, 'platform' for the Command
   * Center. The server refuses the mismatch — a client cannot sign in through
   * Trainer Login and vice versa — so this is not a UI hint, it is part of the
   * request.
   *
   * For 'platform' it is more than a refusal: the door decides the SESSION's
   * audience. A token minted at the studio door cannot drive the platform
   * control plane whatever role the account holds, and one minted here cannot
   * act inside a studio. See the backend's middleware/platformAuth.js.
   *
   * Omitted rather than defaulted here, so the server's own default
   * ('trainer') is the single place that decision lives.
   */
  login: (email: string, password: string, mfaCode?: string, portal?: 'trainer' | 'member' | 'platform' | 'unified') =>
    http<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: {
        email,
        password,
        ...(mfaCode ? { mfa_code: mfaCode } : {}),
        ...(portal ? { portal } : {}),
      },
    }),
  googleLogin: (credential: string, portal?: 'trainer' | 'member' | 'platform' | 'unified') =>
    http<{ user: User }>('/api/auth/google-login', {
      method: 'POST',
      // A 401 here is a rejected credential, not an expired session: do not
      // spend a refresh round-trip and re-POST (which would double the bcrypt
      // work and the audit rows). The sign-in pages are sessionless anyway.
      skipAuth: true,
      body: { credential, ...(portal ? { portal } : {}) },
    }),
  googleLink: (body: {
    credential: string;
    password: string;
    portal?: 'trainer' | 'member' | 'platform' | 'unified';
  }) =>
    http<{ user: User }>('/api/auth/google-link', {
      method: 'POST',
      skipAuth: true,
      body,
    }),
  me: () => http<{ user: User }>('/api/auth/me'),
  // The refresh token travels in the httpOnly cookie. The cached FCM token is
  // named explicitly so the server revokes the device in this same request
  // instead of racing a separate DELETE /api/v1/devices. Never swallowed here
  // — logout must know whether the session actually ended.
  logout: (deviceToken?: string) =>
    http('/api/auth/logout', {
      method: 'POST',
      body: deviceToken ? { device_token: deviceToken } : {},
      keepalive: true,
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    http<{ message?: string }>('/api/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    }),
  // Forgot/reset. The backend answers forgotPassword identically whether or
  // not the address exists — do not "improve" the UI by reporting which,
  // that is deliberate anti-enumeration behaviour and the copy must match it.
  forgotPassword: (email: string) =>
    http<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: { email },
    }),
  resetPassword: (token: string, password: string) =>
    http<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: { token, password },
    }),
  // listUsers / createUser / toggleUser / deleteUser went with the staff
  // roles: a studio has one trainer, created with the studio, and members get
  // their logins from the client record.
};

// ── WebAuthn / Passkey — user-level biometric auth ─────────────────────────
export const webauthn = {
  // Registration (user must be logged in)
  registerOptions: () =>
    http<Record<string, unknown>>('/api/auth/webauthn/register/options', { method: 'POST' }),
  registerVerify: (body: { registration: Record<string, unknown>; deviceName?: string }) =>
    http<{ success: boolean; credential: { id: string; device_name: string; created_at: string } }>(
      '/api/auth/webauthn/register/verify', { method: 'POST', body: JSON.stringify(body) }
    ),

  // Login (no session required)
  loginOptions: (body?: { email?: string }) =>
    http<Record<string, unknown>>('/api/auth/webauthn/login/options', {
      method: 'POST',
      body: JSON.stringify(body ?? {}),
    }),
  loginVerify: (body: { authentication: Record<string, unknown> }) =>
    http<{ user: { id: string; name?: string; email: string; role?: string; trainer_id?: string; pt_client_id?: string } }>(
      '/api/auth/webauthn/login/verify', { method: 'POST', body: JSON.stringify(body) }
    ),

  // Action verification (user must be logged in)
  actionOptions: () =>
    http<Record<string, unknown>>('/api/auth/webauthn/action/options', { method: 'POST' }),
  actionVerify: (body: { authentication: Record<string, unknown> }) =>
    http<{ verified: boolean; actionToken: string }>(
      '/api/auth/webauthn/action/verify', { method: 'POST', body: JSON.stringify(body) }
    ),

  // Credential management (user's own passkeys)
  listCredentials: () =>
    http<{ credentials: { id: string; credential_id: string; device_name: string; device_type: string; backed_up: boolean; is_active: boolean; created_at: string; last_used_at: string | null }[] }>(
      '/api/auth/webauthn/credentials'
    ),
  deleteCredential: (id: string) =>
    http<{ success: boolean }>(`/api/auth/webauthn/credentials/${id}`, { method: 'DELETE' }),
  renameCredential: (id: string, deviceName: string) =>
    http<{ success: boolean; credential: { id: string; device_name: string } }>(
      `/api/auth/webauthn/credentials/${id}`,
      { method: 'PATCH', body: JSON.stringify({ deviceName }) }
    ),
  toggleCredential: (id: string) =>
    http<{ success: boolean; is_active: boolean }>(
      `/api/auth/webauthn/credentials/${id}/toggle`,
      { method: 'PUT' }
    ),

  // Studio passkey management — the trainer, over their own studio's
  // accounts. The server keeps the historical "/admin" path segment for
  // compatibility; every route behind it is requireTrainer and org-scoped.
  // Shapes are what the server actually returns (they used to be typed as a
  // camelCase shape it never sent, so the page rendered blanks).
  studioStats: () =>
    http<StudioPasskeyStats>('/api/auth/webauthn/admin/stats'),
  studioCredentials: () =>
    http<{ credentials: StudioPasskeyCredential[] }>('/api/auth/webauthn/admin/credentials'),
  studioRevokeCredential: (id: string) =>
    http<{ success: boolean }>(`/api/auth/webauthn/admin/credentials/${id}`, { method: 'DELETE' }),
  studioAuditLogs: (limit = 100) =>
    http<{ logs: StudioPasskeyAuditLog[] }>(`/api/auth/webauthn/admin/audit-logs?limit=${limit}`),
};

// ── Android device biometric sign-in ───────────────────────────────────────
// Native shell only: the server verifies an ECDSA signature from a Keystore key
// bound to a strong biometric. No token is returned — the response sets the
// same httpOnly cookies as password login.
export const deviceAuth = {
  registerOptions: () =>
    http<{ challenge: string }>('/api/auth/device/register/options', { method: 'POST' }),
  registerVerify: (body: {
    challenge: string; deviceId: string; publicKey: string; signature: string; label?: string;
  }) =>
    http<{ success: boolean; deviceId: string }>('/api/auth/device/register/verify', {
      method: 'POST', body: JSON.stringify(body),
    }),
  loginOptions: (body: { deviceId: string }) =>
    http<{ challenge: string }>('/api/auth/device/login/options', {
      method: 'POST', body: JSON.stringify(body),
    }),
  loginVerify: (body: { deviceId: string; challenge: string; signature: string; portal?: PagePortal }) =>
    http<{ user: User }>('/api/auth/device/login/verify', {
      method: 'POST', body: JSON.stringify(body),
    }),
};

export type StudioPasskeyStats = {
  total_credentials: number;
  active_credentials: number;
  users_with_passkeys: number;
  used_last_7_days: number;
};
export type StudioPasskeyCredential = {
  id: string; user_id: string; user_name: string; user_email: string;
  device_name: string; device_type: string; backed_up: boolean; backup_eligible: boolean;
  is_active: boolean; created_at: string; last_used_at: string | null;
};
export type StudioPasskeyAuditLog = {
  id: string; user_id: string | null; user_name: string | null;
  action: string; entity_id: string | null; new_data: Record<string, unknown> | null;
  ip_address: string | null; user_agent: string | null; created_at: string;
};

// ── Profile (My Profile page) ────────────────────────────────────
export const profile = {
  me: () => http<ProfileMe>('/api/profile/me'),
  /**
   * Partial by design: the server only writes the credential fields this
   * request actually carries, so a form that does not show certifications
   * cannot wipe them by saving a phone number.
   */
  updateMe: (data: ProfileUpdate) =>
    http<ProfileMe>('/api/profile/me', { method: 'PUT', body: JSON.stringify(data) }),
  uploadAvatar: (file: File) => {
    const formData = new FormData();
    formData.append('avatar', file);
    return http<{ avatarUrl: string }>('/api/profile/avatar', { method: 'POST', body: formData });
  },
  uploadCover: (file: File) => {
    const formData = new FormData();
    formData.append('cover', file);
    return http<{ coverUrl: string }>('/api/profile/cover', { method: 'POST', body: formData });
  },
  /** Clears the banner and removes the object. Returns `{ coverUrl: null }`. */
  removeCover: () =>
    http<{ coverUrl: null }>('/api/profile/cover', { method: 'DELETE' }),

  /** The studio's logo — the trainer's to set. Sidebar and member app. */
  uploadStudioLogo: (file: File) => {
    const formData = new FormData();
    formData.append('logo', file);
    return http<{ logoUrl: string }>('/api/profile/studio-logo', { method: 'POST', body: formData });
  },
  removeStudioLogo: () =>
    http<{ logoUrl: null }>('/api/profile/studio-logo', { method: 'DELETE' }),

  /** The studio's contact details — the trainer's to write, shown to members. */
  studio: () => http<StudioContact>('/api/profile/studio'),
  updateStudio: (data: StudioContactInput) =>
    http<StudioContact>('/api/profile/studio', { method: 'PUT', body: JSON.stringify(data) }),

  /**
   * Portfolio actions are immediate and per-item, so they never touch the
   * page's dirty baseline — unlike every field on the main form, there is
   * nothing here a Save button could batch.
   */
  portfolio: {
    list: () => http<PortfolioItem[]>('/api/profile/portfolio'),
    /**
     * One item per request. `after` is required for a before/after and
     * `externalUrl` for a video link; the server enforces both, and a
     * half-formed item is refused rather than stored broken.
     */
    create: (data: {
      kind: PortfolioKind;
      file: File;
      after?: File;
      externalUrl?: string;
      title?: string;
      caption?: string;
    }) => {
      const fd = new FormData();
      fd.append('kind', data.kind);
      fd.append('file', data.file);
      if (data.after) fd.append('after', data.after);
      if (data.externalUrl) fd.append('external_url', data.externalUrl);
      if (data.title) fd.append('title', data.title);
      if (data.caption) fd.append('caption', data.caption);
      return http<PortfolioItem>('/api/profile/portfolio', { method: 'POST', body: fd });
    },
    /** Partial, like `PUT /me`: an omitted field is left alone. */
    update: (id: string, data: { title?: string; caption?: string; pinned?: boolean }) =>
      http<PortfolioItem>(`/api/profile/portfolio/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    remove: (id: string) =>
      http<{ id: string; removed: boolean }>(`/api/profile/portfolio/${id}`, { method: 'DELETE' }),
    /**
     * The submitted ids must be exactly what the server holds. If another tab
     * changed the gallery this throws a 409 whose `payload.items` is the
     * current list — re-render from that rather than guessing what was missed.
     */
    reorder: (ids: string[]) =>
      http<PortfolioItem[]>('/api/profile/portfolio/order', { method: 'PUT', body: JSON.stringify({ ids }) }),
  },
  mfa: {
    setup: () => http<{ secret: string; qrUrl: string }>('/api/profile/mfa/setup', { method: 'POST' }),
    verify: (code: string) =>
      http<{ recoveryCodes: string[] }>('/api/profile/mfa/verify', { method: 'POST', body: JSON.stringify({ code }) }),
    disable: (currentPassword: string) =>
      http<{ message: string }>('/api/profile/mfa', {
        method: 'DELETE', body: JSON.stringify({ currentPassword }),
      }),
  },
  notifications: {
    get: () => http<NotificationPreferences>('/api/profile/notifications'),
    update: (data: NotificationPreferences) =>
      http<NotificationPreferences>('/api/profile/notifications', { method: 'PUT', body: JSON.stringify(data) }),
  },
  preferences: {
    get: () => http<UserPreferences>('/api/profile/preferences'),
    update: (data: UserPreferences) =>
      http<UserPreferences>('/api/profile/preferences', { method: 'PUT', body: JSON.stringify(data) }),
  },
  revokeAllSessions: () => http<{ message: string }>('/api/profile/sessions/revoke-all', { method: 'POST' }),
};
