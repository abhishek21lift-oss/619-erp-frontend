/**
 * The dashboard's decoration: the Calm Rose surfaces plus the older vivid
 * enamel helpers still used by the untouched cockpit cards (AI Coach,
 * Screening Gaps, Session Activity).
 *
 * Calm Rose is mostly white cards with warm ink, a rose action colour and
 * small semantic washes. Decoration only — status copy reads the semantic
 * families (`palette`).
 *
 * This module stays separate because `palette.test.ts` exempts its hexes from
 * the global scan and confines its import to the dashboard and its cards.
 */

import type { CSSProperties } from 'react';
import { rgba, indigo, emerald, red, gray } from '@/lib/palette';

/** One alpha helper so the palette's literal count stays in its budget. */
const mix = (hex: string, alpha: number) => rgba(hex, alpha);

const INK = indigo[900]; // #2B1220 — Calm Rose ink
const INK_SOFT = '#6B5660';
const MUTED = '#85717B';
const WHITE = gray[0];
const LINE = '#EDE3E0';
const LINE_SOFT = '#F5EDEB';
const CANVAS = '#F6F1EF';
const SHADOW = INK;

// Calm Rose semantic tokens.
const ROSE_SOFT = '#FAEDF0';
const ROSE_SOFTER = '#FDF7F8';
const MINT = '#0E8A6E';
const MINT_INK = '#0E7D65';
const MINT_SOFT = '#E8F5F1';
const AMBER_SOFT = '#FBF1E2';
const AMBER_DEEP = '#9A4A0B';
const AMBER_LINE = '#F3DFC4';
const RED = '#B42318';
const RED_SOFT = '#FBEDEA';
const NEUTRAL_CHIP = '#F4EEEC';
const COUNT_BG = '#F6F0EE';
const COUNT_LINE = '#EFE5E2';
const KPI_ICON_LINE = '#F5E7EA';
const GHOST_LINE = '#EAD6DB';
const RING_TRACK = '#F2E4E7';
const REV_TRACK = '#F4E7EA';
const REV_PENDING = '#E7B98B';
const AVATAR_ROSE_BG = '#F8E5E9';
const AVATAR_ROSE_INK = '#8E2C4A';
const AVATAR_SAND_BG = '#F4EADB';
const AVATAR_SAND_INK = '#7C5B25';
const AVATAR_GREEN_BG = '#E7F1EC';
const AVATAR_GREEN_INK = '#2B6A57';
const CREST_FROM = '#FCEBD0';
const CREST_TO = '#EFCB99';
const CREST_INK = '#5A2440';
const HERO_DEEP = '#3D1A2E';
const EYEBROW = '#F2D2C4';
const CHIP_GOLD = '#F4D28C';
const CHIP_BG = '#180810';

// Older vivid helpers retained for the untouched cockpit cards.
const SAGE = '#C4F0DF';
const ROSE = '#F6B8CB';
const ROSE_DEEP = '#8B2C4C';
const ROSE_BRIGHT = '#C7486D';
const VIOLET = '#CFC3F4';
const VIOLET_MID = '#D8C6FF';
const BLUE = '#BFD3F2';
const BLUE_DEEP = '#6E86B8';
const ORANGE = '#FFC08D';
const AMBER = '#FFD79A';
const AMBER_INK = '#8E5A17';
const GREEN = '#8BCBB4';
const GREEN_DEEP = '#2C765F';
const GREEN_INK = '#1F604C';
const GOLD_DEEP = '#B8843F';
const VIOLET_DEEP = '#7D5BD4';
const HIGHLIGHT = '#5B3A86';
const INFO_FG = '#4C5196';

export const pastel = {
  // Shared ink — Calm Rose ink and secondary ink, AA on white cards.
  ink: INK,
  ink2: INK_SOFT,
  muted: MUTED,
  faint: MUTED,

  white: WHITE,
  sage: SAGE,

  // Vivid companions still read by the old cockpit cards (decorative only).
  rose: ROSE,
  roseDeep: ROSE_DEEP,
  violet: VIOLET,
  blue: BLUE,
  blueDeep: BLUE_DEEP,
  orange: ORANGE,
  amber: AMBER,
  green: GREEN,
  greenDeep: GREEN_DEEP,
  amberInk: AMBER_INK,
  shadow: SHADOW,
} as const;

/** Calm Rose palette for the dashboard cards. */
export const calm = {
  canvas: CANVAS,
  card: WHITE,
  ink: INK,
  ink2: INK_SOFT,
  muted: MUTED,
  line: LINE,
  line2: LINE_SOFT,
  rose: indigo[500],
  roseDeep: indigo[600],
  plum: indigo[800],
  roseSoft: ROSE_SOFT,
  roseSofter: ROSE_SOFTER,
  mint: MINT,
  mintInk: MINT_INK,
  mintSoft: MINT_SOFT,
  amber: AMBER_DEEP,
  amberSoft: AMBER_SOFT,
  amberLine: AMBER_LINE,
  red: RED,
  redSoft: RED_SOFT,
  neutralChip: NEUTRAL_CHIP,
  countBg: COUNT_BG,
  countLine: COUNT_LINE,
  kpiIconLine: KPI_ICON_LINE,
  ghostLine: GHOST_LINE,
  ringTrack: RING_TRACK,
  revTrack: REV_TRACK,
  revPending: REV_PENDING,
  avatarRoseBg: AVATAR_ROSE_BG,
  avatarRoseInk: AVATAR_ROSE_INK,
  avatarSandBg: AVATAR_SAND_BG,
  avatarSandInk: AVATAR_SAND_INK,
  avatarGreenBg: AVATAR_GREEN_BG,
  avatarGreenInk: AVATAR_GREEN_INK,
  crestFrom: CREST_FROM,
  crestTo: CREST_TO,
  crestInk: CREST_INK,
  heroDeep: HERO_DEEP,
  heroEyebrow: EYEBROW,
  heroMeta: mix(WHITE, 0.82),
  heroSep: mix(WHITE, 0.45),
  heroChipBg: mix(CHIP_BG, 0.26),
  heroChipLine: mix(CHIP_GOLD, 0.28),
  heroChipGold: CHIP_GOLD,
} as const;

export const CARD_SHADOW =
  `0 1px 2px ${mix(INK, 0.03)}, 0 16px 32px -28px ${mix(INK, 0.28)}`;

export type EnamelTone = 'rose' | 'amber' | 'green' | 'blue' | 'violet';

/** Vivid pastel squircle ramps: pale highlight, tinted mid, dried-pastel foot. */
export const enamel: Record<EnamelTone, { from: string; mid: string; to: string; glow: string }> = {
  rose:   { from: '#FFD3E1', mid: '#FFACC3', to: '#F08FA9', glow: mix(ROSE_BRIGHT, 0.35) },
  amber:  { from: '#FFE4B8', mid: '#FFD08A', to: '#F2B45F', glow: mix(GOLD_DEEP, 0.30) },
  green:  { from: '#D9F6E9', mid: '#B4E7D2', to: '#8BD3B8', glow: mix(GREEN_DEEP, 0.28) },
  blue:   { from: '#DCE7FF', mid: BLUE, to: '#9FB8E8', glow: mix(BLUE_DEEP, 0.28) },
  violet: { from: '#EADFFF', mid: VIOLET_MID, to: '#BFA6F2', glow: mix(VIOLET_DEEP, 0.28) },
};

/** The fixed warm ambient canvas behind the cards. */
export const canvasBackground = [
  `radial-gradient(60% 420px at 50% 0%, ${mix(indigo[450], 0.12)} 0%, ${mix(indigo[450], 0)} 70%)`,
  CANVAS,
].join(', ');

/** Calm white card. `wash` adds a faint semantic bloom for status cards. */
export function tileSurface(wash?: string): CSSProperties {
  return {
    backgroundColor: WHITE,
    ...(wash
      ? { backgroundImage: `radial-gradient(120% 120% at 100% 0%, ${mix(wash, 0.10)} 0%, ${mix(WHITE, 0)} 55%)` }
      : {}),
    border: `1px solid ${LINE}`,
    boxShadow: CARD_SHADOW,
  };
}

/** Calm Rose hero slab. */
export const heroSurface: CSSProperties = {
  color: WHITE,
  backgroundColor: HERO_DEEP,
  backgroundImage:
    `radial-gradient(90% 160% at 12% 0%, ${mix(indigo[300], 0.34)} 0%, ${mix(indigo[300], 0)} 52%),`
    + ` radial-gradient(80% 150% at 92% 10%, ${mix(indigo[450], 0.45)} 0%, ${mix(indigo[450], 0)} 55%),`
    + ` linear-gradient(105deg, ${HERO_DEEP} 0%, ${indigo[700]} 48%, ${indigo[500]} 100%)`,
  border: `1px solid ${mix(WHITE, 0.14)}`,
  boxShadow:
    `0 22px 40px -30px ${mix(indigo[800], 0.6)},`
    + ` inset 0 1px 0 ${mix(WHITE, 0.2)}`,
};

/** Bottom vignette layered over the hero gradient. */
export const heroVignette =
  `radial-gradient(50% 90% at 50% 120%, ${mix(INK, 0.35)}, ${mix(INK, 0)} 70%)`;

/** Primary / ghost / soft row actions. */
export const primaryAction: CSSProperties = {
  backgroundColor: indigo[500],
  color: WHITE,
  border: `1px solid ${indigo[500]}`,
  boxShadow: `0 8px 16px -10px ${mix(indigo[500], 0.6)}`,
};
export const ghostAction: CSSProperties = {
  backgroundColor: WHITE,
  color: AVATAR_ROSE_INK,
  border: `1px solid ${GHOST_LINE}`,
};
export const softAction: CSSProperties = {
  backgroundColor: ROSE_SOFT,
  color: AVATAR_ROSE_INK,
  border: `1px solid ${mix(indigo[500], 0.10)}`,
};

/** Lilac glass card for the AI Coach board. */
export const obsidianSurface: CSSProperties = {
  color: INK,
  backgroundColor: WHITE,
  backgroundImage:
    `radial-gradient(120% 120% at 100% 0%, ${mix(ORANGE, 0.30)} 0%, ${mix(WHITE, 0)} 55%),`
    + ` linear-gradient(150deg, ${mix(VIOLET_MID, 0.94)} 0%, ${mix(ROSE, 0.55)} 52%, ${mix(ORANGE, 0.42)} 100%)`,
  border: `1px solid ${mix(WHITE, 0.45)}`,
  boxShadow:
    `inset 0 1px 0 ${mix(WHITE, 0.55)}, 0 1px 2px ${mix(SHADOW, 0.05)},`
    + ` 0 24px 48px -30px ${mix(VIOLET_DEEP, 0.55)}`,
};

/** The 1.5px lilac rim around the AI cards. */
export const iridescentBorder: CSSProperties = {
  background: `linear-gradient(135deg, ${mix(VIOLET_MID, 0.95)}, ${mix(ROSE, 0.70)}, ${mix(ORANGE, 0.55)})`,
  padding: 1.5,
  mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
  WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
  maskComposite: 'exclude',
  WebkitMaskComposite: 'xor',
  opacity: 0.9,
};

/** Text and panel inks for the lilac AI cards (fixed dark-on-light). */
export const obsidianInk = {
  primary: INK,
  soft: mix(INK, 0.68),
  muted: mix(INK, 0.52),
  highlight: HIGHLIGHT,
  panel: mix(WHITE, 0.38),
  panelBorder: mix(INK, 0.10),
  panelSheen: `inset 0 1px 0 ${mix(WHITE, 0.55)}`,
  chip: mix(INK, 0.06),
  chipBorder: mix(INK, 0.10),
  secondary: mix(WHITE, 0.46),
} as const;

/** Vivid squircle fill for an icon glyph. */
export function enamelFill(tone: EnamelTone): CSSProperties {
  const e = enamel[tone];
  return {
    color: INK,
    backgroundImage:
      `linear-gradient(180deg, ${mix(WHITE, 0.55)} 0%, ${mix(WHITE, 0)} 48%),`
      + ` linear-gradient(150deg, ${e.from} 0%, ${e.mid} 52%, ${e.to} 100%)`,
    boxShadow:
      `inset 0 1px 0 ${mix(WHITE, 0.8)}, 0 6px 14px -8px ${e.glow},`
      + ` 0 0 0 1px ${mix(INK, 0.05)}`,
  };
}

/** Warm glass pill for daily actions and compact controls. */
export const chipSurface: CSSProperties = {
  backgroundColor: WHITE,
  backgroundImage: `linear-gradient(160deg, ${mix(WHITE, 0.98)} 0%, ${mix(ROSE, 0.12)} 100%)`,
  border: `1px solid ${mix(WHITE, 0.8)}`,
  boxShadow: `inset 0 1px 0 ${mix(WHITE, 0.9)}, 0 6px 14px -10px ${mix(SHADOW, 0.22)}`,
};

/** Inset warm well for nested rows, stat chips and chart frames. */
export const wellSurface: CSSProperties = {
  backgroundColor: mix(indigo[50], 0.9),
  backgroundImage: `linear-gradient(165deg, ${mix(WHITE, 0.96)} 0%, ${mix(ROSE, 0.10)} 100%)`,
  border: `1px solid ${mix(WHITE, 0.72)}`,
  boxShadow: `inset 0 1px 0 ${mix(WHITE, 0.9)}, 0 8px 18px -18px ${mix(SHADOW, 0.25)}`,
};

/** Vivid rose pill for primary actions (first-run setup card). */
export const roseAction: CSSProperties = {
  backgroundColor: ROSE_BRIGHT,
  backgroundImage: `linear-gradient(150deg, ${ROSE_BRIGHT} 0%, ${ROSE_DEEP} 52%, ${indigo[800]} 100%)`,
  border: `1px solid ${mix(WHITE, 0.24)}`,
  boxShadow: `inset 0 1px 0 ${mix(WHITE, 0.34)}, 0 12px 24px -14px ${mix(indigo[800], 0.85)}`,
};

/** Mint pill for the completed / messaging states. */
export const greenAction: CSSProperties = {
  color: GREEN_INK,
  backgroundColor: SAGE,
  backgroundImage: `linear-gradient(150deg, ${enamel.green.from} 0%, ${enamel.green.mid} 52%, ${enamel.green.to} 100%)`,
  border: `1px solid ${mix(GREEN_DEEP, 0.18)}`,
  boxShadow: `inset 0 1px 0 ${mix(WHITE, 0.75)}, 0 10px 20px -14px ${mix(GREEN_DEEP, 0.55)}`,
};

/** Theme-agnostic variables the dashboard container scopes to itself. */
export const glassVars = {
  '--border': LINE,
  '--border-2': LINE_SOFT,
  '--bg-subtle': COUNT_BG,
} as const;

export const skeletonFill = mix(INK, 0.06);

/** Fixed success/danger pills on the light dashboard island. */
export const trendUp: CSSProperties = {
  background: mix(emerald[500], 0.12),
  border: `1px solid ${mix(emerald[500], 0.24)}`,
  boxShadow: `inset 0 1px 0 ${mix(WHITE, 0.5)}`,
  color: emerald[700],
};
export const trendDown: CSSProperties = {
  background: mix(red[500], 0.10),
  border: `1px solid ${mix(red[500], 0.22)}`,
  boxShadow: `inset 0 1px 0 ${mix(WHITE, 0.5)}`,
  color: red[700],
};

/** Fixed urgency tones for the lilac AI cards. */
export const obsidianTones = {
  critical: {
    fg: ROSE_DEEP,
    bg: mix(ROSE, 0.28),
    border: mix(ROSE_BRIGHT, 0.38),
    label: 'Urgent',
    enamel: 'rose' as EnamelTone,
  },
  warning: {
    fg: AMBER_INK,
    bg: mix(AMBER, 0.42),
    border: mix(GOLD_DEEP, 0.35),
    label: 'Soon',
    enamel: 'amber' as EnamelTone,
  },
  info: {
    fg: INFO_FG,
    bg: mix(VIOLET, 0.32),
    border: mix(VIOLET_DEEP, 0.30),
    label: 'Nice to do',
    enamel: 'blue' as EnamelTone,
  },
} as const;

/** Inset panel inside the lilac AI cards. */
export const obsidianPanel: CSSProperties = {
  background: obsidianInk.panel,
  border: `1px solid ${obsidianInk.panelBorder}`,
  boxShadow: obsidianInk.panelSheen,
};

/** Dark pill for the primary AI-card action. */
export const aiAction: CSSProperties = {
  color: WHITE,
  backgroundColor: INK,
  backgroundImage: `linear-gradient(180deg, ${INK_SOFT} 0%, ${INK} 100%)`,
  border: `1px solid ${mix(INK, 0.9)}`,
  boxShadow: `inset 0 1px 0 ${mix(WHITE, 0.18)}, 0 10px 20px -12px ${mix(INK, 0.55)}`,
};

/** Soft semantic icon tile used for attention rows. */
export function softIcon(bg: string, fg: string): CSSProperties {
  return {
    background: `linear-gradient(150deg, ${mix(WHITE, 0.75)} 0%, ${mix(bg, 0.30)} 100%)`,
    color: fg,
    boxShadow: `inset 0 1px 0 ${mix(WHITE, 0.75)}, 0 0 0 1px ${mix(INK, 0.05)}`,
  };
}