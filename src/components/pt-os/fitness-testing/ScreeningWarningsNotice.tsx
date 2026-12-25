'use client';

// The save response already returns `screening_warnings`; the page used to
// show them only as a toast. Same strings, now also inline after save.
function asWarnings(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((w): w is string => typeof w === 'string' && w.trim().length > 0);
}

export function ScreeningWarningsNotice({ warnings }: { warnings: string[] }) {
  const list = asWarnings(warnings);
  if (!list.length) return null;
  return (
    <div
      role="status"
      className="rounded-[20px] p-5"
      style={{ background: 'rgb(var(--rgb-amber-500) / 0.08)', border: '1px solid rgb(var(--rgb-amber-500) / 0.25)' }}
    >
      <p className="text-[14px] font-[760]" style={{ color: 'var(--text-primary)' }}>Screening notes</p>
      <ul className="mt-2 space-y-1.5">
        {list.map((w) => (
          <li key={w} className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>{w}</li>
        ))}
      </ul>
    </div>
  );
}
