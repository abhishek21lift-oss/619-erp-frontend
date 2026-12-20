// src/components/pt-os/informed-consent/statusConfig.ts
// Colored badge config for InformedConsentStatus — shared by the hub card,
// the client-profile Documents card, and the dashboard widget.
import type { InformedConsentStatus } from '@/lib/api';

export interface StatusStyle { label: string; bg: string; color: string; }

const STATUS_STYLE: Record<InformedConsentStatus, StatusStyle> = {
  draft:                       { label: 'Draft',                bg: 'rgb(var(--rgb-gray-400) / 0.15)', color: 'var(--gray-500)' },
  pending_client_signature:    { label: 'Pending Client Sign',   bg: 'rgb(var(--rgb-amber-500) / 0.15)',  color: 'var(--amber-600)' },
  pending_trainer_signature:   { label: 'Pending Trainer Sign',  bg: 'rgb(var(--rgb-amber-500) / 0.15)',  color: 'var(--amber-600)' },
  completed:                   { label: 'Completed',             bg: 'rgb(var(--rgb-emerald-500) / 0.15)',  color: 'var(--emerald-600)' },
  revoked:                     { label: 'Revoked',                bg: 'rgb(var(--rgb-red-600) / 0.15)',   color: 'var(--red-600)' },
  expired:                     { label: 'Expired',                bg: 'rgb(var(--rgb-red-600) / 0.15)',   color: 'var(--red-600)' },
  archived:                    { label: 'Archived',               bg: 'rgb(var(--rgb-gray-400) / 0.15)', color: 'var(--gray-400)' },
};

export function statusStyle(status: InformedConsentStatus): StatusStyle {
  return STATUS_STYLE[status] ?? STATUS_STYLE.draft;
}
