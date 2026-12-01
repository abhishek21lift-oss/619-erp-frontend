// src/lib/sheet-import.ts
// -------------------------------------------------------------
// Read side of the one-time member-sheet import. The upload/parse path is
// gone; the New-Member form still looks a mobile number up in any legacy
// cache left in this tab's sessionStorage, so that lookup stays here.
// -------------------------------------------------------------

const STORAGE_KEY = '619erp.sheetData.v1';

// ── Public types ─────────────────────────────────────────────
export interface SheetMember {
  // keys mirror the New-Member form fields
  first_name?: string;
  last_name?: string;
  name?: string;
  email?: string;
  mobile?: string;
  alt_mobile?: string;
  emergency_no?: string;
  dob?: string;          // YYYY-MM-DD
  anniversary?: string;  // YYYY-MM-DD
  gender?: 'Male' | 'Female' | 'Other' | '';
  reference_no?: string;
  aadhaar_no?: string;
  pan_no?: string;
  gst_no?: string;
  company_name?: string;
  weight?: string;
  interested_in?: string;  // primary fitness goal
  trainer_name?: string;   // assigned trainer
  address?: string;
  street?: string;
  city?: string;
  state?: string;
  country?: string;
  pincode?: string;
  package_type?: string;   // subscription plan name
  pt_start_date?: string;
  pt_end_date?: string;
  base_amount?: string;
  discount?: string;
  final_amount?: string;
  paid_amount?: string;    // selling price
  payment_method?: string;
  payment_date?: string;
  notes?: string;
  // anything we couldn't map ends up here for transparency
  _raw?: Record<string, unknown>;
}

export interface SheetCache {
  rows: SheetMember[];
  importedAt: string; // ISO
  fileName: string;
  rowCount: number;
}

export function getSheetCacheSync(): SheetCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    if (raw.startsWith('{')) return JSON.parse(raw) as SheetCache;
    return null;
  } catch {
    return null;
  }
}

// ── Value normalisers ────────────────────────────────────────
function normalizeMobile(v: unknown): string {
  if (v == null) return '';
  const digits = String(v).replace(/\D+/g, '');
  // strip leading country code if 11-12 digits and starts with 91
  if (digits.length >= 11 && digits.startsWith('91'))
    return digits.slice(-10);
  return digits.slice(-10); // last 10 always
}

export function lookupByMobile(mobile: string): SheetMember | null {
  const m = normalizeMobile(mobile);
  if (m.length < 10) return null;
  const cache = getSheetCacheSync();
  if (!cache) return null;
  return cache.rows.find(r => r.mobile === m) ?? null;
}
