/**
 * The dashboard's "Soft Pastel" decoration.
 *
 * Airy health-app surfaces: a pale mint/blue-grey canvas, white rounded cards,
 * near-black ink, pastel enamel icon tiles and black pill controls. Decoration
 * only — status copy still reads the five semantic colour families (`palette`),
 * so a healthy number never borrows a decorative hue.
 *
 * This module stays separate because `palette.test.ts` exempts its hexes from
 * the global scan and confines its import to the dashboard (PtOsDashboard and
 * its cockpit Next Best Action card). The same sweets on a finance screen
 * would be colour without meaning.
 */

import type { CSSProperties } from 'react';
import { rgba } from '@/lib/palette';

export const pastel = {
  // Ink — near-black, AA on white.
  ink: '#202020',
  ink2: '#3A3F42',
  muted: '#5F7179',
  faint: '#8C9DA4',

  // Airy canvas hues from the reference palette.
  white: '#FFFFFF',
  mist: '#B1C2CA',
  sage: '#D2E6DF',

  // Pastel companions (decorative only).
  rose: '#E8B7C2',
  roseDeep: '#C98A99',
  roseInk: '#8B4353',
  violet: '#CFC3E6',
  violetDeep: '#8E7CB8',
  purple: '#8E7CB8',
  indigo: '#6B8390',
  blue: '#B1C2CA',
  blueDeep: '#6F8A96',
  orange: '#F2C6A0',
  amber: '#F1DDB8',
  goldDeep: '#B89055',
  green: '#8BCBB4',
  greenDeep: '#4E8F7A',
  greenInk: '#28614F',
  mint: '#D2E6DF',
  amberInk: '#7A5A12',

  // Light card equivalents of the former dark AI surfaces.
  obsidian: '#FFFFFF',
  obsidian2: '#F4F8F7',
  obsidian3: '#EAF2EF',

  shadow: '#202020',
} as const;

export type EnamelTone = 'rose' | 'amber' | 'green' | 'blue' | 'violet';

/** Soft pastel squircle ramps: pale highlight, tinted mid, dried-pastel foot. */
export const enamel: Record<EnamelTone, { from: string; mid: string; to: string; glow: string }> = {
  rose:   { from: '#F7DDE3', mid: '#EEC7D1', to: '#E1AEBB', glow: 'rgba(201,138,153,0.35)' },
  amber:  { from: '#FAF0DC', mid: '#F2E0BD', to: '#E6CD9F', glow: 'rgba(184,144,85,0.30)' },
  green:  { from: '#E8F4EF', mid: '#D2E6DF', to: '#B7D5CB', glow: 'rgba(78,143,122,0.28)' },
  blue:   { from: '#E7EEF1', mid: '#B1C2CA', to: '#93A9B2', glow: 'rgba(111,138,150,0.28)' },
  violet: { from: '#EFEBF8', mid: '#DDD4EF', to: '#C7B9E2', glow: 'rgba(142,124,184,0.28)' },
};

/** KPI tile families: a soft pastel wash, ink icon and its own chart hue. */
export const kpiTone = {
  rose:  { icon: 'rose' as EnamelTone,  wash: '#F3D4DC', ink: '#8B4353', chart: '#C98A99' },
  amber: { icon: 'amber' as EnamelTone, wash: '#F3E4C8', ink: '#7A5A12', chart: '#B89055' },
  mint:  { icon: 'green' as EnamelTone, wash: '#D2E6DF', ink: '#28614F', chart: '#4E8F7A' },
} as const;

/** The fixed pale ambient canvas behind the cards. */
export const canvasBackground = [
  'radial-gradient(900px 640px at 0% -10%, rgba(210,230,223,0.92) 0%, rgba(210,230,223,0) 60%)',
  'radial-gradient(820px 620px at 100% 0%, rgba(177,194,202,0.55) 0%, rgba(177,194,202,0) 62%)',
  'radial-gradient(700px 540px at 50% 100%, rgba(210,230,223,0.65) 0%, rgba(210,230,223,0) 65%)',
  'linear-gradient(160deg, #F7FAF9 0%, #ECF3F1 48%, #F2F6F5 100%)',
].join(', ');

/** White pastel card surface. `wash` adds a faint family bloom. */
export function tileSurface(wash?: string): CSSProperties {
  const base = 'linear-gradient(170deg, rgba(255,255,255,0.98) 0%, rgba(246,250,249,0.96) 100%)';
  const washLayer = wash
    ? `radial-gradient(120% 120% at 100% 0%, ${rgba(wash, 0.24)} 0%, rgba(255,255,255,0) 55%), ${base}`
    : base;
  return {
    backgroundColor: pastel.white,
    backgroundImage: washLayer,
    border: '1px solid rgba(32,32,32,0.06)',
    boxShadow: wash
      ? `inset 0 1px 0 rgba(255,255,255,0.9), 0 1px 2px rgba(32,32,32,0.04), 0 22px 44px -32px ${rgba(wash, 0.75)}, 0 2px 8px rgba(32,32,32,0.04)`
      : 'inset 0 1px 0 rgba(255,255,255,0.9), 0 1px 2px rgba(32,32,32,0.04), 0 22px 44px -32px rgba(32,32,32,0.24)',
  };
}

/** Pastel-tinted KPI tile; base fill comes from the card's bg class. */
export function kpiSurface(wash: string): CSSProperties {
  return {
    backgroundColor: pastel.white,
    backgroundImage:
      `radial-gradient(130% 130% at 100% 0%, ${rgba(wash, 0.55)} 0%, rgba(255,255,255,0) 58%),`
      + ' linear-gradient(165deg, rgba(255,255,255,0.98) 0%, rgba(247,251,250,0.96) 100%)',
    borderColor: 'rgba(32,32,32,0.06)',
    boxShadow:
      'inset 0 1.5px 0 rgba(255,255,255,0.95),'
      + ` 0 20px 40px -28px ${rgba(wash, 0.8)}, 0 4px 12px rgba(32,32,32,0.05)`,
  };
}

/** Soft light card for the Next Best Action / AI Coach surfaces. */
export const obsidianSurface: CSSProperties = {
  color: pastel.ink,
  backgroundColor: pastel.white,
  backgroundImage:
    'radial-gradient(120% 120% at 100% 0%, rgba(210,230,223,0.78) 0%, rgba(210,230,223,0) 55%),'
    + ' linear-gradient(165deg, #FFFFFF 0%, #F5F9F8 100%)',
  border: '1px solid rgba(32,32,32,0.07)',
  boxShadow:
    'inset 0 1px 0 rgba(255,255,255,0.9), 0 1px 2px rgba(32,32,32,0.04),'
    + ' 0 22px 44px -32px rgba(32,32,32,0.26)',
};

/** The 1.5px pastel rim around the AI cards. */
export const iridescentBorder: CSSProperties = {
  background: 'linear-gradient(135deg, rgba(210,230,223,0.95), rgba(177,194,202,0.70), rgba(210,230,223,0.95))',
  padding: 1.5,
  mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
  WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
  maskComposite: 'exclude',
  WebkitMaskComposite: 'xor',
  opacity: 0.9,
};

/** Text and panel inks for the light AI cards (fixed dark-on-light). */
export const obsidianInk = {
  primary: '#202020',
  soft: 'rgba(32,32,32,0.68)',
  muted: 'rgba(32,32,32,0.52)',
  highlight: '#28614F',
  panel: 'rgba(210,230,223,0.22)',
  panelBorder: 'rgba(32,32,32,0.07)',
  panelSheen: 'inset 0 1px 0 rgba(255,255,255,0.8)',
  chip: 'rgba(32,32,32,0.05)',
  chipBorder: 'rgba(32,32,32,0.08)',
  secondary: 'rgba(255,255,255,0.72)',
} as const;

/** Pastel squircle fill for an icon glyph. */
export function enamelFill(tone: EnamelTone): CSSProperties {
  const e = enamel[tone];
  return {
    color: pastel.ink,
    backgroundImage:
      'linear-gradient(180deg, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0) 48%),'
      + ` linear-gradient(150deg, ${e.from} 0%, ${e.mid} 52%, ${e.to} 100%)`,
    boxShadow:
      'inset 0 1px 0 rgba(255,255,255,0.8), 0 6px 14px -8px ' + e.glow + ','
      + ' 0 0 0 1px rgba(32,32,32,0.05)',
  };
}

/** Soft white pill for daily actions and compact controls. */
export const chipSurface: CSSProperties = {
  backgroundColor: pastel.white,
  backgroundImage: 'linear-gradient(160deg, rgba(255,255,255,0.98) 0%, rgba(241,247,245,0.96) 100%)',
  border: '1px solid rgba(32,32,32,0.08)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9), 0 6px 14px -10px rgba(32,32,32,0.22)',
};

/** Inset pale well for nested rows, stat chips and chart frames. */
export const wellSurface: CSSProperties = {
  backgroundColor: 'rgba(244,249,247,0.9)',
  backgroundImage: 'linear-gradient(165deg, rgba(248,251,250,0.96) 0%, rgba(255,255,255,0.9) 100%)',
  border: '1px solid rgba(32,32,32,0.05)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9), 0 8px 18px -18px rgba(32,32,32,0.25)',
};

/** The ring's pastel sweep: ink → blue-grey → pale sage. */
export const targetRingStops = [pastel.ink, pastel.blueDeep, pastel.blue, pastel.sage] as const;

/** Black pill for primary onboarding actions. */
export const roseAction: CSSProperties = {
  backgroundColor: pastel.ink,
  backgroundImage: 'linear-gradient(180deg, #363636 0%, #202020 100%)',
  border: '1px solid rgba(32,32,32,0.9)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18), 0 10px 20px -12px rgba(32,32,32,0.55)',
};

/** Pastel mint pill for the completed / messaging states. */
export const greenAction: CSSProperties = {
  color: pastel.ink,
  backgroundColor: pastel.sage,
  backgroundImage: 'linear-gradient(160deg, #E8F4EF 0%, #D2E6DF 52%, #B7D5CB 100%)',
  border: '1px solid rgba(32,32,32,0.08)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.75), 0 10px 20px -14px rgba(78,143,122,0.55)',
};

/** Theme-agnostic variables the dashboard container scopes to itself. */
export const glassVars = {
  '--border': 'rgba(32,32,32,0.08)',
  '--border-2': 'rgba(32,32,32,0.12)',
  '--bg-subtle': 'rgba(210,230,223,0.35)',
} as const;

/** Nested money bar, tinted soft green (collected) or soft amber (pending). */
export function moneyBarSurface(tone: 'green' | 'amber'): CSSProperties {
  const c = tone === 'green' ? pastel.greenDeep : pastel.orange;
  return {
    backgroundColor: pastel.white,
    backgroundImage:
      `radial-gradient(120% 100% at 100% 0%, ${rgba(c, 0.20)} 0%, rgba(255,255,255,0) 55%),`
      + ' linear-gradient(165deg, rgba(255,255,255,0.96) 0%, rgba(244,249,247,0.94) 100%)',
    border: '1px solid rgba(32,32,32,0.06)',
    boxShadow: `inset 0 1px 0 rgba(255,255,255,0.9), 0 10px 20px -18px ${rgba(pastel.shadow, 0.45)}`,
  };
}

/** Hairlines for cards on the light dashboard island. */
export const hairline = 'rgba(32,32,32,0.08)';
export const hairlineWarm = 'rgba(177,194,202,0.40)';
export const ringTrackSoft = 'rgba(32,32,32,0.08)';
export const skeletonFill = 'rgba(32,32,32,0.06)';

/** Fixed success/danger pills on the light dashboard island. */
export const trendUp: CSSProperties = {
  background: 'rgba(16,185,129,0.12)',
  border: '1px solid rgba(16,185,129,0.24)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5)',
  color: '#047857',
};
export const trendDown: CSSProperties = {
  background: 'rgba(239,68,68,0.10)',
  border: '1px solid rgba(239,68,68,0.22)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5)',
  color: '#B91C1C',
};

/** Fixed urgency tones for the light AI cards. */
export const obsidianTones = {
  critical: {
    fg: '#8B4353',
    bg: 'rgba(232,183,194,0.22)',
    border: 'rgba(201,138,153,0.38)',
    label: 'Urgent',
    enamel: 'rose' as EnamelTone,
  },
  warning: {
    fg: '#7A5A12',
    bg: 'rgba(241,221,184,0.38)',
    border: 'rgba(184,144,85,0.35)',
    label: 'Soon',
    enamel: 'amber' as EnamelTone,
  },
  info: {
    fg: '#42606C',
    bg: 'rgba(177,194,202,0.26)',
    border: 'rgba(111,138,150,0.30)',
    label: 'Nice to do',
    enamel: 'blue' as EnamelTone,
  },
} as const;

/** Pale inset panel inside the AI cards. */
export const obsidianPanel: CSSProperties = {
  background: obsidianInk.panel,
  border: `1px solid ${obsidianInk.panelBorder}`,
  boxShadow: obsidianInk.panelSheen,
};

/** Black pill for the primary AI-card action. */
export const aiAction: CSSProperties = {
  color: '#FFFFFF',
  backgroundColor: pastel.ink,
  backgroundImage: 'linear-gradient(180deg, #363636 0%, #202020 100%)',
  border: '1px solid rgba(32,32,32,0.9)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18), 0 10px 20px -12px rgba(32,32,32,0.55)',
};

/** Soft semantic icon tile used for attention rows. */
export function softIcon(bg: string, fg: string): CSSProperties {
  return {
    background: `linear-gradient(150deg, rgba(255,255,255,0.75) 0%, ${rgba(bg, 0.30)} 100%)`,
    color: fg,
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.75), 0 0 0 1px rgba(32,32,32,0.05)',
  };
}
