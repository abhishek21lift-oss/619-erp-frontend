/**
 * The dashboard's "Apple Vivid Glass — Rich Edition" decoration.
 *
 * Satin glass tiles, enamel icons, a vivid ambient canvas and one obsidian AI
 * surface. Decoration only: status copy still reads the five semantic colour
 * families (`palette`), so a healthy number never borrows a decorative hue.
 *
 * This module stays separate because `palette.test.ts` exempts its hexes from
 * the global scan and confines its import to the dashboard (PtOsDashboard and
 * its cockpit Next Best Action card). The same sweets on a finance screen
 * would be colour without meaning.
 */

import type { CSSProperties } from 'react';
import { rgba } from '@/lib/palette';

export const vivid = {
  // Ink — deep plum, AA on white.
  ink: '#1F1024',
  ink2: '#3A1D2E',
  muted: '#765A68',
  faint: '#96798A',

  // Brand rose and its vivid companions.
  rose: '#FF375F',
  roseDeep: '#B3124B',
  roseInk: '#A8133F',
  violet: '#BF5AF2',
  violetDeep: '#8B5CF6',
  purple: '#4F2BD8',
  indigo: '#5E5CE6',

  // Apple system accents.
  blue: '#0A84FF',
  blueDeep: '#2B3FD8',
  orange: '#FF9F0A',
  amber: '#FFC24D',
  goldDeep: '#C98A2E',
  green: '#30D158',
  greenDeep: '#16B981',
  greenInk: '#0F6B34',
  mint: '#00C7BE',
  amberInk: '#8A4B00',

  // Obsidian AI surfaces.
  obsidian: '#150E2E',
  obsidian2: '#21133F',
  obsidian3: '#2A102E',

  // Warm plum used for card ambient shadows.
  shadow: '#3C1446',
} as const;

export type EnamelTone = 'rose' | 'amber' | 'green' | 'blue' | 'violet';

/** Glossy squircle ramps: light bloom at the top-left, deep tone at the foot. */
export const enamel: Record<EnamelTone, { from: string; mid: string; to: string; glow: string }> = {
  rose:   { from: '#FF9EBB', mid: '#FF375F', to: '#B3124B', glow: 'rgba(179,18,75,0.55)' },
  amber:  { from: '#FFD36B', mid: '#FF9F0A', to: '#E85D04', glow: 'rgba(232,93,4,0.55)' },
  green:  { from: '#7DF0A8', mid: '#22C55E', to: '#0D9488', glow: 'rgba(13,148,136,0.5)' },
  blue:   { from: '#7CD0FF', mid: '#0A84FF', to: '#2B3FD8', glow: 'rgba(43,63,216,0.55)' },
  violet: { from: '#C9A6FF', mid: '#8B5CF6', to: '#4F2BD8', glow: 'rgba(79,43,216,0.55)' },
};

/** KPI tile families: a soft satin wash, a glossy icon and its own spark hue. */
export const kpiTone = {
  rose:  { icon: 'rose' as EnamelTone,   wash: vivid.rose,      ink: vivid.roseInk,  chart: vivid.rose },
  amber: { icon: 'amber' as EnamelTone,  wash: vivid.orange,    ink: vivid.amberInk, chart: vivid.orange },
  mint:  { icon: 'green' as EnamelTone,  wash: vivid.greenDeep, ink: vivid.greenInk, chart: vivid.greenDeep },
} as const;

/** The fixed ambient canvas behind the glass tiles. */
export const canvasBackground = [
  'radial-gradient(860px 660px at 0% -8%, rgba(255,154,92,0.52) 0%, rgba(255,154,92,0) 60%)',
  'radial-gradient(860px 700px at 100% -10%, rgba(124,77,255,0.44) 0%, rgba(124,77,255,0) 62%)',
  'radial-gradient(800px 660px at 100% 58%, rgba(255,92,157,0.34) 0%, rgba(255,92,157,0) 60%)',
  'radial-gradient(760px 640px at -4% 78%, rgba(34,199,221,0.30) 0%, rgba(34,199,221,0) 60%)',
  'radial-gradient(860px 660px at 48% 114%, rgba(255,180,77,0.38) 0%, rgba(255,180,77,0) 62%)',
  'linear-gradient(155deg, #F9F0F5 0%, #F2EAF7 46%, #FAEDF1 100%)',
].join(', ');

/** Satin glass card surface. `wash` adds the family bloom (decoration only). */
export function tileSurface(wash?: string): CSSProperties {
  const base = 'linear-gradient(165deg, rgba(255,255,255,0.90) 0%, rgba(255,252,255,0.68) 100%)';
  const washLayer = wash
    ? `radial-gradient(125% 120% at 100% 0%, ${rgba(wash, 0.20)} 0%, transparent 58%), radial-gradient(125% 120% at 6% -18%, ${rgba(wash, 0.12)} 0%, transparent 58%), ${base}`
    : `radial-gradient(110% 95% at 100% 0%, rgba(255,55,95,0.10) 0%, transparent 56%), radial-gradient(100% 90% at 0% 100%, rgba(10,132,255,0.08) 0%, transparent 56%), ${base}`;
  return {
    backgroundColor: 'rgba(255,255,255,0.86)',
    backgroundImage: washLayer,
    border: '1px solid rgba(255,255,255,0.96)',
    boxShadow:
      'inset 0 1.5px 0 rgba(255,255,255,0.95), inset 0 -1px 0 rgba(255,255,255,0.5),'
      + ` 0 30px 60px -34px ${rgba(vivid.shadow, 0.55)}, 0 4px 14px rgba(60,20,70,0.07)`
      + (wash ? `, 0 20px 44px -32px ${rgba(wash, 0.7)}` : ''),
    backdropFilter: 'blur(30px) saturate(180%)',
    WebkitBackdropFilter: 'blur(30px) saturate(180%)',
  };
}

/** Satin enamel KPI surface; base fill comes from the card's bg class. */
export function kpiSurface(wash: string): CSSProperties {
  return {
    backgroundImage:
      `radial-gradient(130% 130% at 100% 0%, ${rgba(wash, 0.30)} 0%, rgba(255,255,255,0) 58%),`
      + ` linear-gradient(158deg, ${rgba(wash, 0.24)} 0%, rgba(255,252,255,0.86) 74%)`,
    borderColor: rgba(wash, 0.28),
    boxShadow:
      'inset 0 1.5px 0 rgba(255,255,255,0.95),'
      + ` 0 20px 40px -28px ${rgba(wash, 0.65)}, 0 4px 12px rgba(60,20,70,0.06)`,
  };
}

/** Apple Intelligence obsidian surface for the Next Best Action card. */
export const obsidianSurface: CSSProperties = {
  color: '#FFFFFF',
  backgroundColor: vivid.obsidian,
  backgroundImage:
    'radial-gradient(95% 75% at 0% 0%, rgba(10,132,255,0.45) 0%, rgba(10,132,255,0) 58%),'
    + ' radial-gradient(95% 75% at 100% 100%, rgba(255,55,95,0.42) 0%, rgba(255,55,95,0) 58%),'
    + ' radial-gradient(80% 60% at 100% 0%, rgba(191,90,242,0.32) 0%, rgba(191,90,242,0) 60%),'
    + ` linear-gradient(160deg, ${vivid.obsidian} 0%, ${vivid.obsidian2} 50%, ${vivid.obsidian3} 100%)`,
  border: '1px solid rgba(255,255,255,0.18)',
  boxShadow:
    'inset 0 1.5px 0 rgba(255,255,255,0.24),'
    + ' 0 34px 64px -34px rgba(40,12,80,0.88), 0 6px 18px rgba(40,12,80,0.28)',
};

/** The 1.5px conic rim around the obsidian card. */
export const iridescentBorder: CSSProperties = {
  background: 'conic-gradient(from 140deg, #5CD6FF, #8B5CF6, #FF5C8A, #FFB340, #7DF0A8, #5CD6FF)',
  padding: 1.5,
  mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
  WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
  maskComposite: 'exclude',
  WebkitMaskComposite: 'xor',
  opacity: 0.85,
};

/** Text and panel inks for the obsidian AI surface (fixed light-on-dark). */
export const obsidianInk = {
  primary: '#FFFFFF',
  soft: 'rgba(255,240,248,0.74)',
  muted: 'rgba(255,240,248,0.60)',
  highlight: '#8FD8FF',
  panel: 'rgba(255,255,255,0.08)',
  panelBorder: 'rgba(255,255,255,0.15)',
  panelSheen: 'inset 0 1px 0 rgba(255,255,255,0.14)',
  chip: 'rgba(255,255,255,0.12)',
  chipBorder: 'rgba(255,255,255,0.24)',
  secondary: 'rgba(255,255,255,0.14)',
} as const;

/** Glossy squircle fill for an enamel icon glyph. */
export function enamelFill(tone: EnamelTone): CSSProperties {
  const e = enamel[tone];
  return {
    color: '#FFFFFF',
    backgroundImage:
      'linear-gradient(180deg, rgba(255,255,255,0.50) 0%, rgba(255,255,255,0) 46%),'
      + ` linear-gradient(150deg, ${e.from} 0%, ${e.mid} 48%, ${e.to} 100%)`,
    boxShadow:
      'inset 0 1px 0 rgba(255,255,255,0.65), inset 0 -2px 4px rgba(0,0,0,0.2),'
      + ` 0 8px 16px -5px ${e.glow}, 0 0 0 1px rgba(255,255,255,0.38)`,
  };
}

/** Satin glass pill for daily actions and compact controls. */
export const chipSurface: CSSProperties = {
  backgroundImage:
    'linear-gradient(160deg, rgba(255,255,255,0.92) 0%, rgba(255,246,250,0.72) 100%)',
  border: '1px solid rgba(255,255,255,0.98)',
  boxShadow:
    'inset 0 1.5px 0 #FFFFFF, inset 0 -1px 0 rgba(255,255,255,0.5),'
    + ' 0 14px 26px -18px rgba(60,20,70,0.6), 0 2px 6px rgba(60,20,70,0.06)',
};

/** Inset satin well for nested rows, stat chips and chart frames. */
export const wellSurface: CSSProperties = {
  backgroundImage:
    'linear-gradient(165deg, rgba(255,255,255,0.82) 0%, rgba(255,249,252,0.62) 100%)',
  border: '1px solid rgba(255,255,255,0.96)',
  boxShadow: 'inset 0 1px 0 #FFFFFF, 0 10px 20px -18px rgba(60,20,70,0.5)',
};

/** The ring's vivid sweep: amber → pink → violet → blue. */
export const targetRingStops = [vivid.orange, vivid.rose, vivid.violet, vivid.blue] as const;

/** Primary rose action slab for onboarding buttons. */
export const roseAction: CSSProperties = {
  backgroundImage: 'linear-gradient(160deg, #FF8AA8 0%, #E0326F 44%, #9C1A52 100%)',
  border: '1px solid rgba(255,214,150,0.5)',
  boxShadow:
    'inset 0 1.5px 0 rgba(255,255,255,0.45), inset 0 -2px 4px rgba(80,10,40,0.3),'
    + ' 0 12px 24px -8px rgba(224,50,111,0.75)',
};

/** Mint/emerald success slab for the completed states. */
export const greenAction: CSSProperties = {
  backgroundImage: 'linear-gradient(160deg, #7DF0A8 0%, #16B981 48%, #0F6B34 100%)',
  border: '1px solid rgba(190,255,220,0.55)',
  boxShadow:
    'inset 0 1.5px 0 rgba(255,255,255,0.45), 0 12px 24px -8px rgba(22,185,129,0.6)',
};

/** Theme-agnostic glass variables the dashboard container scopes to itself. */
export const glassVars = {
  '--border': 'rgba(148,163,184,0.30)',
  '--border-2': 'rgba(148,163,184,0.42)',
  '--bg-subtle': 'rgba(148,163,184,0.14)',
} as const;

/** Satin nested money bar, tinted green (collected) or amber (pending). */
export function moneyBarSurface(tone: 'green' | 'amber'): CSSProperties {
  const c = tone === 'green' ? vivid.greenDeep : vivid.orange;
  return {
    backgroundImage:
      `radial-gradient(120% 100% at 100% 0%, ${rgba(c, 0.18)} 0%, rgba(255,255,255,0) 55%),`
      + ' linear-gradient(165deg, rgba(255,255,255,0.84) 0%, rgba(255,249,252,0.64) 100%)',
    border: '1px solid rgba(255,255,255,0.96)',
    boxShadow: `inset 0 1px 0 #FFFFFF, 0 10px 20px -18px ${rgba(vivid.shadow, 0.5)}`,
  };
}

/** Hairlines for paper-like cards on the light dashboard island. */
export const hairline = 'rgba(60,20,70,0.08)';
export const hairlineWarm = 'rgba(201,138,46,0.24)';
export const ringTrackSoft = 'rgba(120,120,128,0.13)';
export const skeletonFill = 'rgba(60,20,70,0.08)';

/** Fixed success/danger pills on the light dashboard island. */
export const trendUp: CSSProperties = {
  background: 'linear-gradient(160deg, rgba(48,209,88,0.26), rgba(48,209,88,0.12))',
  border: '1px solid rgba(48,209,88,0.32)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5)',
  color: '#0F6B34',
};
export const trendDown: CSSProperties = {
  background: 'linear-gradient(160deg, rgba(255,59,48,0.22), rgba(255,59,48,0.10))',
  border: '1px solid rgba(255,59,48,0.30)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5)',
  color: '#B42318',
};

/** Fixed urgency tones for the obsidian AI cards (light ink on dark glass). */
export const obsidianTones = {
  critical: {
    fg: '#FFB3C4',
    bg: 'rgba(255,55,95,0.22)',
    border: 'rgba(255,92,138,0.45)',
    label: 'Urgent',
    enamel: 'rose' as EnamelTone,
  },
  warning: {
    fg: '#FFD78F',
    bg: 'rgba(255,159,10,0.22)',
    border: 'rgba(255,179,64,0.45)',
    label: 'Soon',
    enamel: 'amber' as EnamelTone,
  },
  info: {
    fg: '#9BD8FF',
    bg: 'rgba(10,132,255,0.22)',
    border: 'rgba(92,214,255,0.42)',
    label: 'Nice to do',
    enamel: 'blue' as EnamelTone,
  },
} as const;

/** Frosted inset panel inside the obsidian AI surfaces. */
export const obsidianPanel: CSSProperties = {
  background: obsidianInk.panel,
  border: `1px solid ${obsidianInk.panelBorder}`,
  boxShadow: obsidianInk.panelSheen,
  backdropFilter: 'blur(12px)',
  WebkitBackdropFilter: 'blur(12px)',
};

/** Iridescent primary action inside the AI cards. */
export const aiAction: CSSProperties = {
  color: '#FFFFFF',
  backgroundImage: 'linear-gradient(160deg, #7CD0FF 0%, #5B6CF5 36%, #A855F7 66%, #FF5C8A 100%)',
  border: '1px solid rgba(255,255,255,0.32)',
  boxShadow:
    'inset 0 1.5px 0 rgba(255,255,255,0.45), 0 12px 24px -8px rgba(120,85,240,0.80)',
};

/** Soft semantic chip (icon tile) used for attention rows. */
export function softIcon(bg: string, fg: string): CSSProperties {
  return {
    background: `linear-gradient(150deg, rgba(255,255,255,0.75) 0%, ${rgba(bg, 0.75)} 100%)`,
    color: fg,
    boxShadow:
      'inset 0 1px 0 rgba(255,255,255,0.75), 0 0 0 1px rgba(255,255,255,0.5)',
  };
}
