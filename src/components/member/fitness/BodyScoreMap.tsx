'use client';

/**
 * The seven measured categories on one body, so a member can see where the
 * numbers come from before reading any of them.
 *
 * Read-only illustration, not a medical diagram: each marker is a category,
 * its colour is that category's identity hue, and its status is written in the
 * accessible label and the legend. A category with no stored score keeps a
 * neutral dashed marker — it is not drawn as a failure.
 */

import type { CategoryKey, FitnessCategory } from './domains';

/** Marker position on the 200×340 canvas. */
const MARKERS: Record<CategoryKey, { x: number; y: number; hint: string }> = {
  bp: { x: 70, y: 96, hint: 'Chest' },
  cardio: { x: 130, y: 96, hint: 'Chest' },
  strength: { x: 38, y: 135, hint: 'Arm' },
  anthropometric: { x: 68, y: 168, hint: 'Waist' },
  body: { x: 132, y: 168, hint: 'Abdomen' },
  flexibility: { x: 100, y: 210, hint: 'Hip' },
  endurance: { x: 82, y: 272, hint: 'Thigh' },
};

const WIDTH = 196;
const HEIGHT = 333;

export default function BodyScoreMap({
  categories,
  openKey,
  onSelect,
}: {
  categories: FitnessCategory[];
  openKey?: CategoryKey | null;
  onSelect?: (key: CategoryKey) => void;
}) {
  const summary = categories
    .map((c) => `${c.label}: ${c.pct == null ? 'not assessed' : `${c.pct}%`}`)
    .join('. ');

  return (
    <figure className="flex flex-col items-center gap-3">
      <div
        className="relative"
        style={{ width: WIDTH, height: HEIGHT }}
        role="group"
        aria-label="Body map. Choose a category to open its details."
      >
        <svg
          viewBox="0 0 200 340"
          width={WIDTH}
          height={HEIGHT}
          aria-hidden
          className="absolute inset-0"
        >
          <g fill="var(--bg-subtle)" stroke="var(--border)" strokeWidth="1.5">
            <circle cx="100" cy="38" r="20" />
            <rect x="92" y="56" width="16" height="14" rx="4" />
            {/* Torso */}
            <path d="M70 70 Q100 60 130 70 L138 118 Q141 150 126 170 L128 196 L72 196 L74 170 Q59 150 62 118 Z" />
            {/* Arms */}
            <path d="M68 74 Q50 84 45 110 L39 166 Q38 176 46 177 Q53 178 55 169 L63 122 L64 78 Z" />
            <path d="M132 74 Q150 84 155 110 L161 166 Q162 176 154 177 Q147 178 145 169 L137 122 L136 78 Z" />
            {/* Legs */}
            <path d="M78 196 L74 252 L70 316 Q69 326 78 326 Q85 326 86 316 L90 258 L92 210 Z" />
            <path d="M122 196 L126 252 L130 316 Q131 326 122 326 Q115 326 114 316 L110 258 L108 210 Z" />
          </g>
          {/* A quiet centre line, so the front view reads as one body. */}
          <path d="M100 72 V196" stroke="var(--border)" strokeWidth="1" strokeDasharray="2 5" opacity="0.7" />
        </svg>

        {categories.map((c, i) => {
          const at = MARKERS[c.key];
          const open = openKey === c.key;
          const label = `${c.label}: ${c.assessed ? `${c.status}, ${c.pct}%` : c.status}`;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => onSelect?.(c.key)}
              aria-label={`${label}. Open category details.`}
              aria-controls={`fitness-category-${c.key}`}
              aria-expanded={open}
              className="absolute grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full transition-transform duration-150 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] focus-visible:ring-offset-2 motion-reduce:transition-none"
              style={{
                left: `${(at.x / 200) * 100}%`,
                top: `${(at.y / 340) * 100}%`,
                border: c.assessed ? `2px solid var(--bg-card)` : '2px dashed var(--border)',
                background: 'var(--bg-card)',
                boxShadow: open ? `0 0 0 3px ${c.color}` : 'none',
              }}
            >
              <span
                aria-hidden
                className="grid h-[30px] w-[30px] place-items-center rounded-full text-[10.5px] font-[820]"
                style={c.assessed
                  ? { background: c.color, color: 'white' }
                  : { background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
              >
                {i + 1}
              </span>
              <span className="sr-only">{c.shortLabel}</span>
              <span
                aria-hidden
                className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full"
                style={{
                  background: c.assessed
                    ? c.tier === 'Needs Attention' ? 'var(--danger-text)' : c.tier === 'Moderate' ? 'var(--warning-text)' : 'var(--success-text)'
                    : 'var(--text-disabled)',
                  border: '2px solid var(--bg-card)',
                }}
              />
            </button>
          );
        })}
      </div>

      <figcaption className="w-full">
        <p className="sr-only">{summary}</p>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          {categories.map((c, i) => (
            <li key={c.key} className="flex min-w-0 items-center gap-1.5">
              <span
                aria-hidden
                className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full text-[9.5px] font-[800]"
                style={c.assessed
                  ? { background: c.color, color: 'white' }
                  : { background: 'var(--bg-subtle)', color: 'var(--text-muted)', border: '1px dashed var(--border)' }}
              >
                {i + 1}
              </span>
              <span className="text-[10.5px] font-[620] leading-tight" style={{ color: c.assessed ? 'var(--text-secondary)' : 'var(--text-muted)' }}>
                {c.shortLabel}
                <span className="sr-only">: {c.status}</span>
              </span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
