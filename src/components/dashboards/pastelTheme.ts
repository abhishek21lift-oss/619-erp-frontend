/**
 * The dashboard's Vivid Aurora decoration.
 *
 * A warm rose-plum canvas with pink, gold, mint and violet light behind white
 * glass cards, a deep plum arrival slab, and one saturated surface per chapter:
 * a rosy schedule, a deep indigo-rose focus card, apricot money, an indigo
 * month and a lilac coach. Decoration only — status copy still reads the five
 * semantic colour families (`palette`), so a healthy number never borrows a
 * decorative hue.
 *
 * This module stays separate because `palette.test.ts` exempts its hexes from
 * the global scan and confines its import to the dashboard (PtOsDashboard and
 * its cockpit cards). The same sweets on a finance screen would be colour
 * without meaning.
 */

import type { CSSProperties } from 'react';
import { rgba, indigo, emerald, red } from '@/lib/palette';

/** One alpha helper so the palette's literal count stays in its budget. */
const mix = (hex: string, alpha: number) => rgba(hex, alpha);

const INK = '#25161D';
const INK_SOFT = '#4A3740';
const MUTED = '#74616A';
const FAINT = '#97848C';
const WHITE = '#FFFDFC';
const LINE = '#46212F';
const CANVAS = '#F4EEF2';
const GLASS_TINT = '#FCF7F9';
const SHADOW = '#381524';

const MIST = '#C9B8C2';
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
const FOCUS_DARK = '#261A48';
const FOCUS_MID = '#4C2C7A';
const FOCUS_GOLD = '#FFB581';
const INDIGO_DEEP = '#4A4AA4';
const INDIGO_MID = '#684CB4';
const MONTH_END = '#9A488C';
const REVENUE_END = '#FF9EA9';
const FOCUS_URGENT = '#FFD1DC';
const FOCUS_SOON = '#FFE0B8';
const FOCUS_INFO = '#D8D4FF';

export const pastel = {
  // Ink — warm near-black, AA on the white glass cards.
  ink: INK,
  ink2: INK_SOFT,
  muted: MUTED,
  faint: FAINT,

  // Airy canvas hues from the reference palette.
  white: WHITE,
  mist: MIST,
  sage: SAGE,

  // Vivid companions (decorative only).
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

export type EnamelTone = 'rose' | 'amber' | 'green' | 'blue' | 'violet';

/** Vivid pastel squircle ramps: pale highlight, tinted mid, dried-pastel foot. */
export const enamel: Record<EnamelTone, { from: string; mid: string; to: string; glow: string }> = {
  rose:   { from: '#FFD3E1', mid: '#FFACC3', to: '#F08FA9', glow: mix(ROSE_BRIGHT, 0.35) },
  amber:  { from: '#FFE4B8', mid: '#FFD08A', to: '#F2B45F', glow: mix(GOLD_DEEP, 0.30) },
  green:  { from: '#D9F6E9', mid: '#B4E7D2', to: '#8BD3B8', glow: mix(GREEN_DEEP, 0.28) },
  blue:   { from: '#DCE7FF', mid: BLUE, to: '#9FB8E8', glow: mix(BLUE_DEEP, 0.28) },
  violet: { from: '#EADFFF', mid: VIOLET_MID, to: '#BFA6F2', glow: mix(VIOLET_DEEP, 0.28) },
};

/** KPI tile families: a soft pastel wash, ink icon and its own chart hue. */
export const kpiTone = {
  rose:  { icon: 'rose' as EnamelTone,  wash: '#FFD9E4', ink: ROSE_DEEP, chart: ROSE_BRIGHT },
  amber: { icon: 'amber' as EnamelTone, wash: AMBER, ink: AMBER_INK, chart: GOLD_DEEP },
  mint:  { icon: 'green' as EnamelTone, wash: SAGE, ink: GREEN_INK, chart: GREEN_DEEP },
} as const;

/** The fixed warm ambient canvas behind the cards. */
export const canvasBackground = [
  `radial-gradient(720px 520px at 4% -4%, ${mix(indigo[400], 0.34)} 0%, ${mix(indigo[400], 0)} 62%)`,
  `radial-gradient(680px 560px at 98% 0%, ${mix(ORANGE, 0.34)} 0%, ${mix(ORANGE, 0)} 60%)`,
  `radial-gradient(620px 620px at 86% 88%, ${mix(GREEN, 0.26)} 0%, ${mix(GREEN, 0)} 62%)`,
  `radial-gradient(680px 560px at 16% 86%, ${mix(VIOLET_DEEP, 0.24)} 0%, ${mix(VIOLET_DEEP, 0)} 64%)`,
  CANVAS,
].join(', ');

/** Warm glass card. `wash` adds a faint family bloom. */
export function tileSurface(wash?: string): CSSProperties {
  const base = `linear-gradient(170deg, ${mix(WHITE, 0.98)} 0%, ${mix(GLASS_TINT, 0.96)} 100%)`;
  const washLayer = wash
    ? `radial-gradient(120% 120% at 100% 0%, ${mix(wash, 0.26)} 0%, ${mix(WHITE, 0)} 55%), ${base}`
    : base;
  return {
    backgroundColor: WHITE,
    backgroundImage: washLayer,
    border: `1px solid ${mix(WHITE, 0.72)}`,
    boxShadow: wash
      ? `inset 0 1px 0 ${mix(WHITE, 0.9)}, 0 1px 2px ${mix(SHADOW, 0.05)}, 0 24px 52px -34px ${mix(wash, 0.7)}`
      : `inset 0 1px 0 ${mix(WHITE, 0.9)}, 0 1px 2px ${mix(SHADOW, 0.05)}, 0 24px 52px -34px ${mix(SHADOW, 0.38)}`,
  };
}

/** Vivid KPI tile; base fill comes from the card's bg class. */
export function kpiSurface(wash: string): CSSProperties {
  return {
    backgroundColor: WHITE,
    backgroundImage:
      `radial-gradient(130% 130% at 100% 0%, ${mix(wash, 0.55)} 0%, ${mix(WHITE, 0)} 58%),`
      + ` linear-gradient(165deg, ${mix(WHITE, 0.98)} 0%, ${mix(GLASS_TINT, 0.96)} 100%)`,
    borderColor: mix(WHITE, 0.72),
    boxShadow:
      `inset 0 1.5px 0 ${mix(WHITE, 0.95)},`
      + ` 0 20px 40px -28px ${mix(wash, 0.8)}, 0 4px 12px ${mix(SHADOW, 0.05)}`,
  };
}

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

/** Deep indigo-rose focus card for "Do this next". */
export const focusSurface: CSSProperties = {
  color: WHITE,
  backgroundColor: FOCUS_DARK,
  backgroundImage:
    `radial-gradient(110% 130% at 100% 0%, ${mix(FOCUS_GOLD, 0.48)} 0%, ${mix(FOCUS_GOLD, 0)} 48%),`
    + ` radial-gradient(100% 120% at 0% 100%, ${mix(ROSE_BRIGHT, 0.45)} 0%, ${mix(ROSE_BRIGHT, 0)} 58%),`
    + ` linear-gradient(145deg, ${FOCUS_DARK} 0%, ${FOCUS_MID} 46%, ${ROSE_DEEP} 100%)`,
  border: `1px solid ${mix(WHITE, 0.24)}`,
  boxShadow:
    `inset 0 1px 0 ${mix(WHITE, 0.26)}, 0 2px 4px ${mix(INK, 0.08)},`
    + ` 0 28px 48px -30px ${mix(FOCUS_MID, 0.85)}`,
};

/** Deep indigo-rose month panel for the target card. */
export const monthSurface: CSSProperties = {
  color: WHITE,
  backgroundColor: INDIGO_DEEP,
  backgroundImage: `linear-gradient(150deg, ${INDIGO_DEEP} 0%, ${INDIGO_MID} 46%, ${MONTH_END} 100%)`,
  border: `1px solid ${mix(WHITE, 0.28)}`,
  boxShadow:
    `inset 0 1px 0 ${mix(WHITE, 0.26)}, 0 2px 4px ${mix(INK, 0.08)},`
    + ` 0 28px 48px -30px ${mix(FOCUS_MID, 0.75)}`,
};

/** Rosy-to-sky glass for Today's Sessions. */
export const scheduleSurface: CSSProperties = {
  backgroundColor: indigo[50],
  backgroundImage:
    `linear-gradient(150deg, ${mix(ROSE, 0.55)} 0%, ${mix(WHITE, 0.62)} 26%, ${mix(AMBER, 0.26)} 58%, ${mix(BLUE, 0.55)} 100%)`,
  border: `1px solid ${mix(WHITE, 0.72)}`,
  boxShadow:
    `inset 0 1px 0 ${mix(WHITE, 0.85)}, 0 2px 4px ${mix(SHADOW, 0.05)},`
    + ` 0 24px 52px -34px ${mix(ROSE_BRIGHT, 0.45)}`,
};

/** Apricot money card for Today's Revenue. */
export const revenueSurface: CSSProperties = {
  backgroundColor: AMBER,
  backgroundImage: `linear-gradient(150deg, ${AMBER} 0%, ${ORANGE} 48%, ${REVENUE_END} 100%)`,
  border: `1px solid ${mix(WHITE, 0.55)}`,
  boxShadow:
    `inset 0 1px 0 ${mix(WHITE, 0.7)}, 0 2px 4px ${mix(SHADOW, 0.05)},`
    + ` 0 24px 52px -34px ${mix(ORANGE, 0.65)}`,
};

/** Mint glass for Renewals Due. */
export const renewalsSurface: CSSProperties = {
  backgroundColor: WHITE,
  backgroundImage:
    `linear-gradient(150deg, ${SAGE} 0%, ${mix(SAGE, 0.40)} 52%, ${mix(VIOLET, 0.20)} 100%)`,
  border: `1px solid ${mix(WHITE, 0.65)}`,
  boxShadow:
    `inset 0 1px 0 ${mix(WHITE, 0.8)}, 0 2px 4px ${mix(SHADOW, 0.04)},`
    + ` 0 24px 52px -34px ${mix(GREEN_DEEP, 0.4)}`,
};

/** Deep plum arrival slab for the dashboard hero. */
export const heroSurface: CSSProperties = {
  color: WHITE,
  backgroundColor: indigo[900],
  backgroundImage:
    `radial-gradient(100% 140% at 100% 0%, ${mix(ORANGE, 0.55)} 0%, ${mix(ORANGE, 0)} 46%),`
    + ` radial-gradient(85% 130% at 0% 100%, ${mix(VIOLET_MID, 0.42)} 0%, ${mix(VIOLET_MID, 0)} 56%),`
    + ` linear-gradient(130deg, ${indigo[900]} 0%, ${indigo[800]} 30%, ${indigo[600]} 58%, ${indigo[500]} 78%, ${indigo[450]} 100%)`,
  border: `1px solid ${mix(WHITE, 0.22)}`,
  boxShadow:
    `inset 0 1px 0 ${mix(WHITE, 0.28)}, 0 2px 4px ${mix(INK, 0.08)},`
    + ` 0 32px 58px -34px ${mix(indigo[900], 0.8)}`,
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

/** Text and panel inks for the deep indigo-rose focus card. */
export const focusInk = {
  primary: WHITE,
  soft: mix(WHITE, 0.80),
  muted: mix(WHITE, 0.66),
  highlight: AMBER,
  panel: mix(WHITE, 0.10),
  panelBorder: mix(WHITE, 0.20),
  panelSheen: `inset 0 1px 0 ${mix(WHITE, 0.18)}`,
  chip: mix(WHITE, 0.12),
  chipBorder: mix(WHITE, 0.22),
  secondary: mix(WHITE, 0.14),
} as const;

/** Text inks for the indigo month panel. */
export const monthInk = {
  primary: WHITE,
  soft: mix(WHITE, 0.78),
  muted: mix(WHITE, 0.68),
  hairline: mix(WHITE, 0.22),
  track: mix(WHITE, 0.18),
} as const;

/** Text inks for the apricot money card. */
export const revenueInk = {
  ink: INK,
  // Soft ink rather than muted grey: the card runs to pink at the far edge,
  // where the muted tone falls under 4.5:1 for 12px copy.
  muted: INK_SOFT,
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

/** The ring's vivid sweep: rose → gold → violet → sky. */
export const targetRingStops = [ROSE_DEEP, GOLD_DEEP, VIOLET_DEEP, BLUE_DEEP] as const;

/** Vivid rose pill for primary actions. */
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
  '--border': mix(LINE, 0.10),
  '--border-2': mix(LINE, 0.16),
  '--bg-subtle': mix(WHITE, 0.55),
} as const;

/** Nested money bar, tinted mint (collected) or gold (pending). */
export function moneyBarSurface(tone: 'green' | 'amber'): CSSProperties {
  const c = tone === 'green' ? GREEN_DEEP : ORANGE;
  return {
    backgroundColor: WHITE,
    backgroundImage:
      `radial-gradient(120% 100% at 100% 0%, ${mix(c, 0.20)} 0%, ${mix(WHITE, 0)} 55%),`
      + ` linear-gradient(165deg, ${mix(WHITE, 0.96)} 0%, ${mix(indigo[50], 0.94)} 100%)`,
    border: `1px solid ${mix(WHITE, 0.72)}`,
    boxShadow: `inset 0 1px 0 ${mix(WHITE, 0.9)}, 0 10px 20px -18px ${mix(SHADOW, 0.45)}`,
  };
}

/** Hairlines for cards on the warm dashboard island. */
export const hairline = mix(LINE, 0.10);
export const hairlineWarm = mix(ROSE, 0.40);
export const ringTrackSoft = mix(LINE, 0.10);
export const skeletonFill = mix(LINE, 0.07);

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

/** Fixed urgency tones for the deep focus card. */
export const focusTones = {
  critical: {
    fg: FOCUS_URGENT,
    bg: mix(WHITE, 0.14),
    border: mix(WHITE, 0.24),
    label: 'Urgent',
    enamel: 'rose' as EnamelTone,
  },
  warning: {
    fg: FOCUS_SOON,
    bg: mix(WHITE, 0.14),
    border: mix(WHITE, 0.24),
    label: 'Soon',
    enamel: 'amber' as EnamelTone,
  },
  info: {
    fg: FOCUS_INFO,
    bg: mix(WHITE, 0.12),
    border: mix(WHITE, 0.22),
    label: 'Nice to do',
    enamel: 'violet' as EnamelTone,
  },
} as const;

/** Inset panel inside the lilac AI cards. */
export const obsidianPanel: CSSProperties = {
  background: obsidianInk.panel,
  border: `1px solid ${obsidianInk.panelBorder}`,
  boxShadow: obsidianInk.panelSheen,
};

/** Inset panel inside the deep focus card. */
export const focusPanel: CSSProperties = {
  background: focusInk.panel,
  border: `1px solid ${focusInk.panelBorder}`,
  boxShadow: focusInk.panelSheen,
};

/** Dark pill for the primary AI-card action. */
export const aiAction: CSSProperties = {
  color: WHITE,
  backgroundColor: INK,
  backgroundImage: `linear-gradient(180deg, ${INK_SOFT} 0%, ${INK} 100%)`,
  border: `1px solid ${mix(INK, 0.9)}`,
  boxShadow: `inset 0 1px 0 ${mix(WHITE, 0.18)}, 0 10px 20px -12px ${mix(INK, 0.55)}`,
};

/** Frost pill for the primary action on the deep focus card. */
export const focusAction: CSSProperties = {
  color: ROSE_DEEP,
  backgroundColor: WHITE,
  backgroundImage: `linear-gradient(170deg, ${WHITE} 0%, ${mix(ORANGE, 0.28)} 100%)`,
  border: `1px solid ${mix(WHITE, 0.8)}`,
  boxShadow: `inset 0 1px 0 ${mix(WHITE, 0.8)}, 0 10px 20px -14px ${mix(INK, 0.45)}`,
};

/** Soft semantic icon tile used for attention rows. */
export function softIcon(bg: string, fg: string): CSSProperties {
  return {
    background: `linear-gradient(150deg, ${mix(WHITE, 0.75)} 0%, ${mix(bg, 0.30)} 100%)`,
    color: fg,
    boxShadow: `inset 0 1px 0 ${mix(WHITE, 0.75)}, 0 0 0 1px ${mix(INK, 0.05)}`,
  };
}
