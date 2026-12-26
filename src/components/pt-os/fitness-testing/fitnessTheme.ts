/**
 * Fitness Testing colour — the assessment wizard and its results dashboard,
 * dressed like Apple Fitness: gradient squircles, one hue per fitness domain,
 * an activity ring for the overall score.
 *
 * The five palette families still carry every STATE on these screens: a
 * score band is emerald / amber / red, an unsafe BP reading is red, a stale
 * PAR-Q is amber. What this file adds is decoration — the domain hues and the
 * ring — none of which may borrow a family that means something, or a
 * dashboard of green tiles reads as a dashboard of "all good". The scoring
 * thresholds are untouched; this file only paints.
 *
 * The tenth deliberate exception to the palette, made like the others: its
 * own token file, exempt from the palette scan in palette.test.ts, and
 * confined to the fitness-testing module and its page by the test beside it.
 */

import type { CSSProperties } from 'react';
import { emerald, amber, indigo, gray, red, tint } from '@/lib/palette';
import type {
  FitnessCategory, BpCategory, RhrCategory, Spo2Category, BmiCategory, AnthropometricRisk, BodyFatCategory,
} from '@/lib/fitness-calculations';
import type { FlexibilityTestKey } from '@/lib/flexibility-protocol';

// The same hues as the member spectrum and the front desk's, so the
// decorative colour across the app stays one family.
const spectrum = {
  pink:   { 400: '#F472B6', 500: '#EC4899', 600: '#DB2777' },
  orange: { 400: '#FB923C', 500: '#F97316' },
  yellow: { 400: '#FACC15' },
  indigo: { 400: '#818CF8', 500: '#6366F1', 600: '#4F46E5', 700: '#4338CA' },
  violet: { 400: '#A78BFA', 500: '#8B5CF6', 600: '#7C3AED' },
  cyan:   { 400: '#22D3EE', 500: '#06B6D4' },
  sky:    { 400: '#38BDF8', 500: '#0EA5E9', 700: '#0369A1' },
  teal:   { 400: '#2DD4BF', 500: '#14B8A6', 700: '#0F766E' },
} as const;

export type Tone = { from: string; to: string; wash: string; glow: string };

const tone = (from: string, to: string, rgb: string): Tone => ({
  from, to, wash: `rgba(${rgb},0.10)`, glow: `rgba(${rgb},0.34)`,
});

export const tones = {
  aqua:   tone(spectrum.teal[400],   spectrum.cyan[500],   '20,184,166'),
  indigo: tone(spectrum.indigo[400], spectrum.violet[600], '99,102,241'),
  sunset: tone(spectrum.orange[400], spectrum.pink[500],   '249,115,22'),
  berry:  tone(spectrum.pink[400],   spectrum.violet[500], '236,72,153'),
  sky:    tone(spectrum.sky[400],    spectrum.indigo[500], '14,165,233'),
  gold:   tone(spectrum.yellow[400], spectrum.orange[500], '250,204,21'),
  violet: tone(spectrum.violet[400], spectrum.pink[500],   '139,92,246'),
  cyan:   tone(spectrum.cyan[400],   spectrum.sky[500],    '34,211,238'),
} as const;

/** A gradient fill for a squircle, tile or bar. */
export function gradient(t: Tone, angle = 135): string {
  return `linear-gradient(${angle}deg, ${t.from}, ${t.to})`;
}

/** One hue per fitness domain. Identity, not state — the score bands below
 *  are what says how the client actually did. */
export const domain = {
  cardio:          tones.berry,
  strength:        tones.sunset,
  endurance:       tones.aqua,
  mobility:        tones.gold,
  bodyComposition: tones.violet,
  anthropometric:  tones.sky,
  healthRisk:      tones.indigo,
} as const;

/** The wizard's steps by StepId: vitals lead in indigo, the battery steps
 *  take their domain's hue, the measurements in between are sky. */
export const stepTones = {
  1: tones.indigo,
  2: tones.sky,
  3: tones.violet,
  4: tones.berry,
  5: tones.sunset,
  6: tones.aqua,
  7: tones.gold,
} as const;

/** One accent per wizard chapter, in order. Decoration only; clinical state
 *  still comes from the five palette families below. */
export const chapterAccent = {
  1: '#a33757', 2: '#d95f7a', 3: '#ff9500', 4: '#30b0c7',
  5: '#4a9fe0', 6: '#5856d6', 7: '#34c759',
} as const;
export const chapterAccents = [
  chapterAccent[1], chapterAccent[2], chapterAccent[3], chapterAccent[4],
  chapterAccent[5], chapterAccent[6], chapterAccent[7],
] as const;

/** For the small dark cards that carry text on the light page — the AI
 *  motivation quote. Deep enough that white body text stays readable. */
export const deepMesh = `linear-gradient(135deg, ${spectrum.indigo[700]} 0%, ${spectrum.violet[600]} 100%)`;

/** The overall-score ring: Apple's Move ring — pink through orange to gold. */
export const ringStops = [spectrum.pink[400], spectrum.orange[400], spectrum.yellow[400]] as const;

/** A decorative hairline for the top of a card. */
export const sweep = `linear-gradient(90deg, ${spectrum.pink[400]}, ${spectrum.violet[400]}, ${spectrum.teal[400]})`;

/* ── State, from the five families ─────────────────────────────────────────
   Everything below is semantic: how the client did, not which domain the
   test belongs to. The 85 / 70 / 50 cutoffs are the 100-point framework's
   tiers. */

/** A 0–100 score onto the app's status ramp: Optimal and Fit share the good
 *  family, Moderate is amber, below 50 is red. The `-text` tokens are the ones
 *  that clear 3:1 as a 6px fill against --border and 4.5:1 as pill text. */
export function bandFill(score: number): string {
  if (score >= 70) return 'var(--success-text)';
  if (score >= 50) return 'var(--warning-text)';
  return 'var(--danger-text)';
}

/** The same score as pill text on a tint. Same token as the fill: the band's
 *  ink has to clear AA at 11.5px, which is the stricter of the two jobs. */
export function bandInk(score: number): string {
  return bandFill(score);
}

/** The tint behind band text — the status `-bg` pair for the same band. */
export function bandBg(score: number): string {
  if (score >= 70) return 'var(--success-bg)';
  if (score >= 50) return 'var(--warning-bg)';
  return 'var(--danger-bg)';
}

/** The tier as a word, so a bare number is never the only reading. */
export function bandLabel(score: number): string {
  if (score >= 85) return 'Optimal';
  if (score >= 70) return 'Fit';
  if (score >= 50) return 'Moderate';
  return 'Needs Attention';
}

/** A classification pill: the wording is the classification's, the colour
 *  is the band's. */
export function categoryPill(category: FitnessCategory): { bg: string; color: string } {
  const color =
    category === 'Superior' || category === 'Excellent' || category === 'Very Good' || category === 'Good' || category === 'Well Above Average' ? emerald[600]
      : category === 'Fair' || category === 'Above Average' || category === 'Average' ? amber[600]
        : red[600];
  const alpha =
    category === 'Superior' || category === 'Excellent' || category === 'Very Good' || category === 'Well Above Average'
      || category === 'Poor' || category === 'Very Poor' || category === 'Below Supported Range' ? 0.16
      : 0.11;
  return { bg: tint(color, alpha), color };
}

/** A blood-pressure classification pill. Clinical bands: normal, watch
 *  (including hypotension, which now cautions), and the bands that stop
 *  exertion testing. */
export function bpPill(category: BpCategory): { bg: string; color: string } {
  const color =
    category === 'Normal' ? emerald[600]
      : category === 'Elevated' || category === 'Hypertension Stage 1' || category === 'Hypotension' ? amber[600]
        : red[600];
  return { bg: tint(color, 0.13), color };
}

/** A resting-heart-rate pill. "Low" is a description, not a diagnosis —
 *  athlete context is applied to the safety decision, not to the label. */
export function rhrPill(category: RhrCategory): { bg: string; color: string } {
  const color =
    category === 'Normal' ? emerald[600]
      : category === 'Low' || category === 'High Normal' ? amber[600]
        : red[600];
  return { bg: tint(color, 0.13), color };
}

export function spo2Pill(category: Spo2Category): { bg: string; color: string } {
  const color =
    category === 'Normal' ? emerald[600]
      : category === 'Mild Hypoxia' ? amber[600]
        : red[600];
  return { bg: tint(color, 0.13), color };
}

/** An adult Asian BMI band. Normal is the only green band. */
export function bmiPill(category: BmiCategory): { bg: string; color: string } {
  const color =
    category === 'Normal' ? emerald[600]
      : category === 'Obese' ? red[600]
        : amber[600];
  return { bg: tint(color, 0.13), color };
}

/** K11 body-fat bands. Athletic and acceptable are both healthy; the range the
 *  table leaves undefined between them is amber because it carries no health
 *  label, and Overfat is the only red band. */
export function bodyFatPill(category: BodyFatCategory): { bg: string; color: string } {
  const color =
    category === 'Athletic / Ideal' || category === 'Acceptable / Average' ? emerald[600]
      : category === 'Overfat / High Risk' ? red[600]
        : amber[600];
  return { bg: tint(color, 0.13), color };
}

/** The low-risk cut-off is the only published side of the waist/WHR norms, so
 *  the other value is amber (review) — never red, which would invent a
 *  moderate/high-risk band the guideline does not define. */
export function riskPill(risk: AnthropometricRisk): { bg: string; color: string } {
  const color = risk === 'Low risk' ? emerald[600] : amber[600];
  return { bg: tint(color, 0.13), color };
}

/* ── Flexibility battery ───────────────────────────────────────────────────
   One decorative hue per test, matching the approved rich prototype. These
   paint identity only: whether a result is OK or needs a check still reads
   from the success / warning tokens and the derived interpretation.

   Colours are assembled from the existing spectrum / palette constants and
   color-mix washes so this file stays inside its frozen literal budget. */

export interface FlexibilityTone {
  /** Primary hue (darker stop) and its light partner. */
  a: string;
  b: string;
  /** Readable ink for a label on the washes. */
  ink: string;
  /** Card wash stops. */
  s1: string;
  s2: string;
  line: string;
  glow: string;
}

const flexTone = (a: string, b: string, ink: string): FlexibilityTone => ({
  a,
  b,
  ink,
  s1: `color-mix(in srgb, ${a} 7%, var(--bg-card))`,
  s2: `color-mix(in srgb, ${b} 15%, var(--bg-card))`,
  line: `color-mix(in srgb, ${a} 22%, transparent)`,
  glow: `color-mix(in srgb, ${a} 38%, transparent)`,
});

export const flexibilityTones: Record<FlexibilityTestKey, FlexibilityTone> = {
  quadriceps: flexTone(spectrum.orange[500], spectrum.orange[400], amber[700]),
  hamstrings: flexTone(spectrum.pink[600], spectrum.pink[400], indigo[600]),
  hip_flexors: flexTone(spectrum.violet[600], spectrum.violet[400], spectrum.violet[600]),
  sit_and_reach: flexTone(spectrum.teal[700], spectrum.teal[400], spectrum.teal[700]),
  shoulder_reach: flexTone(spectrum.sky[500], spectrum.sky[400], spectrum.sky[700]),
};

/** The summary's amber document tone, reused from the quadriceps wash family. */
export const flexibilitySummaryTone: FlexibilityTone =
  flexTone(amber[700], amber[500], amber[700]);

export const flexTile = (t: FlexibilityTone, angle = 145): string =>
  `linear-gradient(${angle}deg, ${t.b}, ${t.a})`;

export const flexCardBg = (t: FlexibilityTone): string =>
  `linear-gradient(115deg, ${t.s1} 0%, ${t.s2} 100%)`;

export const flexPendingCardBg = (t: FlexibilityTone): string =>
  `linear-gradient(115deg, var(--bg-card) 0%, ${t.s1} 100%)`;

export const flexTestHeroBg = (t: FlexibilityTone): string =>
  `linear-gradient(120deg, ${t.s2} 0%, ${t.s1} 55%, var(--bg-card) 100%)`;

/** CSS custom properties consumed by the fields in `flexibility/fields.tsx`. */
export function flexibilityVars(t: FlexibilityTone): CSSProperties {
  return {
    '--flex-a': t.a,
    '--flex-b': t.b,
    '--flex-ink': t.ink,
    '--flex-s1': t.s1,
    '--flex-s2': t.s2,
    '--flex-line': t.line,
    '--flex-glow': t.glow,
  } as CSSProperties;
}

export const flexibilityHero = {
  bg: `linear-gradient(118deg, ${indigo[900]} 0%, ${indigo[800]} 40%, ${chapterAccent[1]} 76%, ${spectrum.orange[400]} 100%)`,
  shadow: `0 18px 34px -22px ${tint(indigo[900], 0.85)}`,
  tile: `linear-gradient(150deg, ${amber[200]}, ${spectrum.orange[400]})`,
  tileInk: indigo[900],
  tileShadow: `0 12px 22px -12px ${tint(spectrum.orange[400], 0.9)}`,
  ringStops: [['0%', spectrum.yellow[400]], ['55%', spectrum.orange[400]], ['100%', spectrum.pink[400]]] as const,
  ringTrack: tint(gray[0], 0.16),
  glowWarm: `radial-gradient(circle, ${tint(spectrum.orange[400], 0.65)}, ${tint(spectrum.orange[400], 0)} 68%)`,
  glowRose: `radial-gradient(circle, ${tint(spectrum.pink[400], 0.34)}, ${tint(spectrum.pink[400], 0)} 70%)`,
  eyebrow: tint(gray[0], 0.72),
  sub: tint(gray[0], 0.82),
  ringSub: tint(gray[0], 0.8),
} as const;

export const flexibilityBanners = {
  watch: {
    bg: `linear-gradient(118deg, ${amber[900]} 0%, ${amber[800]} 45%, ${amber[600]} 100%)`,
    shadow: `0 18px 34px -22px ${tint(amber[800], 0.85)}`,
  },
  ok: {
    bg: `linear-gradient(118deg, ${emerald[900]} 0%, ${emerald[700]} 50%, ${emerald[500]} 100%)`,
    shadow: `0 18px 34px -22px ${tint(emerald[700], 0.8)}`,
  },
  glow: `radial-gradient(circle, ${tint(gray[0], 0.28)}, ${tint(gray[0], 0)} 68%)`,
} as const;

export const flexibilityResultTones = {
  ok: {
    bg: `linear-gradient(120deg, ${emerald[50]}, ${emerald[100]})`,
    border: emerald[200],
    icon: `linear-gradient(145deg, ${emerald[400]}, ${emerald[600]})`,
    iconShadow: `0 8px 16px -9px ${tint(emerald[600], 0.8)}`,
  },
  watch: {
    bg: `linear-gradient(120deg, ${amber[50]}, ${amber[100]})`,
    border: amber[200],
    icon: `linear-gradient(145deg, ${amber[400]}, ${amber[600]})`,
    iconShadow: `0 8px 16px -9px ${tint(amber[600], 0.8)}`,
  },
  info: {
    bg: 'var(--bg-subtle)',
    border: 'var(--border)',
    icon: 'var(--bg-card)',
    iconShadow: 'none',
  },
} as const;

export const flexibilitySafety = {
  bg: `linear-gradient(135deg, ${amber[50]}, ${amber[100]})`,
  icon: `linear-gradient(145deg, ${amber[400]}, ${amber[600]})`,
  iconShadow: `0 6px 12px -7px ${tint(amber[600], 0.75)}`,
} as const;

export const flexibilitySummaryStates = {
  ok: {
    bg: `linear-gradient(145deg, ${emerald[400]}, ${emerald[600]})`,
    shadow: `0 7px 14px -8px ${tint(emerald[600], 0.75)}`,
  },
  watch: {
    bg: `linear-gradient(145deg, ${amber[400]}, ${amber[600]})`,
    shadow: `0 7px 14px -8px ${tint(amber[600], 0.75)}`,
  },
  neutral: {
    bg: 'var(--bg-subtle)',
    shadow: 'none',
  },
} as const;

export const flexibilityShadows = {
  card: `0 14px 28px -24px ${tint(gray[900], 0.45)}`,
  chip: `0 4px 10px -8px ${tint(gray[900], 0.35)}`,
  glass: `0 6px 12px -10px ${tint(gray[900], 0.4)}`,
} as const;

/** The rose primary action shared by every test screen. */
export const flexibilityPrimary = {
  bg: `linear-gradient(135deg, ${indigo[450]}, ${indigo[500]} 45%, ${indigo[600]})`,
  shadow: `0 12px 22px -12px ${tint(indigo[500], 0.85)}`,
} as const;
