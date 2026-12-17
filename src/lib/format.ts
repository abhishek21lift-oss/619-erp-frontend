// src/lib/format.ts
// Single source of truth for how the app shows dates and money.
// Rule: every visible date is rendered DD-MM-YYYY. We never leak ISO
// timestamps like "2026-05-03T00:00:00.000Z" into the UI.

/** Strip a trailing time-of-day off an ISO string ("...T00:00:00.000Z"). */
function stripTime(s: string): string {
  return s.replace(/T.*$/, '');
}

/** Does this ISO string carry a time-of-day, i.e. name an instant? */
function hasTime(s: string): boolean {
  return /T\d{2}:\d{2}/.test(s);
}

/** The viewer's calendar day as YYYY-MM-DD. */
function localYmd(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Render any date-ish input as DD-MM-YYYY.
 *
 * Accepts:
 *  - ISO strings ("2026-05-03", "2026-05-03T00:00:00.000Z")
 *  - DD-MM-YYYY strings (returned untouched)
 *  - Date objects
 *  - null / undefined / empty → "—"
 */
export function fmtDate(value?: unknown): string {
  if (!value) return '—';

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '—';
    return toDDMMYYYY(value);
  }

  const raw = String(value).trim();
  if (!raw) return '—';

  // Already DD-MM-YYYY?
  if (/^\d{2}-\d{2}-\d{4}$/.test(raw)) return raw;

  // A timestamp names an instant. Parsing it keeps a DATE column — which the
  // API serializes at local midnight — on the day it was stored, instead of
  // the previous UTC day. Date-only strings have no instant to shift.
  if (hasTime(raw)) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) return toDDMMYYYY(d);
  }

  // YYYY-MM-DD or with timestamp
  const noTime = stripTime(raw);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(noTime);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;

  // Fall back to Date parsing
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) return toDDMMYYYY(d);
  return raw;
}

function toDDMMYYYY(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

/** A date-only YYYY-MM-DD names a calendar day, not a UTC instant. */
function parseDisplayDate(value: string | Date): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const raw = value.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * "21 Oct 2026" — the medium date the client profile and its panels use.
 *
 * `fmtDate` above is the app's numeric date; this is the same day written
 * with a month word, for the profile's card labels. Both live here so a
 * second copy cannot drift from the first.
 */
export function fmtDateMedium(value?: string | Date | null): string {
  if (!value) return '—';
  const d = parseDisplayDate(value);
  if (!d) return String(value);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** "04 Nov 2026, 10:56 am" — a timestamp with the same date style. */
export function fmtDateTimeMedium(value?: string | Date | null): string {
  if (!value) return '—';
  const d = parseDisplayDate(value);
  if (!d) return String(value);
  const date = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return `${date}, ${time}`;
}

/** "21 Oct" — a chart axis label, where the year is already in context. */
export function fmtDayMonth(value?: string | Date | null): string {
  if (!value) return '—';
  const d = parseDisplayDate(value);
  if (!d) return String(value);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

/**
 * The value an <input type="date"> needs is YYYY-MM-DD. Accepts any of
 * the formats fmtDate accepts and returns the input-friendly version.
 */
export function toInputDate(value?: unknown): string {
  if (!value) return '';
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    return localYmd(value);
  }
  const raw = String(value).trim();
  if (hasTime(raw)) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) return localYmd(d);
  }
  const noTime = stripTime(raw);
  if (/^\d{4}-\d{2}-\d{2}$/.test(noTime)) return noTime;
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(noTime);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return '';
}

/**
 * The studio calendar day a DATE column names, as YYYY-MM-DD.
 *
 * The API serializes a DATE at local midnight, so the UTC day in its JSON
 * timestamp is the day before. Use this for grouping, filtering and date
 * inputs; use `fmtDate` for display.
 */
export function dbDay(value?: unknown): string {
  return toInputDate(value);
}

/**
 * A Postgres TIME as HH:MM.
 *
 * time columns come back as "06:00:00", while <input type="time">, the slot
 * labels and any time comparison in the app all speak "06:00". Comparing the
 * two forms directly silently never matches, which is how the Schedule
 * Session page's duplicate-booking guard managed to never fire once.
 */
export function toHHMM(value?: string | null): string {
  if (!value) return '';
  const m = /^(\d{1,2}):(\d{2})/.exec(String(value).trim());
  if (!m) return '';
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}

/**
 * "06:00" / "06:00:00" → "6:00 AM".
 *
 * Lives here rather than in a component because two screens render the same
 * field: the dashboard's Today card and the /pt-os/today list it links to.
 * They had a private copy each and only one of them had it, so the same 6am
 * slot read "6:00 AM" on the card and "06:00" on the page you reached by
 * tapping the card. Returns the input unchanged if it is not a time.
 */
export function fmtTime12(value?: string | null): string | null {
  if (!value) return null;
  const [h, m] = String(value).split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return String(value);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

/** ₹ formatter with Indian grouping. */
export function fmtMoney(n: number | string | null | undefined): string {
  return '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

