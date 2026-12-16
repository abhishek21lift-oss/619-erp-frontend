/**
 * The app hero's paint — the plum slab PageHero and the client profile wear,
 * plus the studio dashboard's onyx black-card billboard (`heroOnyx*`).
 *
 * ── Why this is its own file ───────────────────────────────────────────────
 *
 * The hero runs a dark surface the rest of the app does not: the plum ink
 * ramp (#4C1D3D → #2B1220) is the studio's stage, not a card colour. It is
 * legal here and nowhere else, because a card or a chart reaching for the
 * hero plum would be a second, drifting surface. `token-files.ts` exempts
 * this path from the palette scan and `palette.test.ts` confines the export
 * to the three heroes.
 *
 * ── How the depth is built ─────────────────────────────────────────────────
 *
 * One light source, not a stack of soft gradients — the first attempt at this
 * painted three big radials and read as fog. The slab is lit at the top and
 * falls to plum ink at its bottom edge, which makes it sit like a solid.
 * On top of that: a 1px gradient bevel, film grain, a specular streak and a
 * vignette (all in globals.css as `.hero-*`, because they are identical on
 * every hero and carry no brand colour), then two rim lights — gold at the
 * bottom-left, cream at the bottom-right — which are what bring the colour.
 *
 * The crest's gold coin is the one warm object in the composition.
 */

/** Lit at the top, plum ink at the bottom edge. */
export const heroBase = 'linear-gradient(172deg, #4C1D3D 0%, #2B1220 42%, #2B1220 100%)';

/** The rose spotlight behind the crest, warming to a trace of gold. */
export const heroSpotlight =
  'radial-gradient(52% 70% at 50% 2%, rgba(163,55,87,0.55) 0%, rgba(227,185,74,0.12) 42%, transparent 70%)';

/** Gold rim at the bottom-left. */
export const heroRimCool =
  'radial-gradient(52% 44% at 4% 106%, rgba(227,185,74,0.22) 0%, transparent 64%)';

/** Cream rim at the bottom-right. */
export const heroRimWarm =
  'radial-gradient(26% 30% at 98% 98%, rgba(255,187,148,0.16) 0%, transparent 62%)';

/** The gold coin the dashboard crest sits on. */
export const heroCrest =
  'radial-gradient(circle at 34% 24%, #FFF6E4 0%, #F4D6B0 24%, #D9AE79 50%, #8A5A2B 76%, #2E1C0C 100%)';

/**
 * The studio dashboard's onyx black-card billboard. Its own deck: a black
 * satin ground rather than the shared plum, with engraved champagne arcs laid
 * over it in PtOsDashboard. Kept here because palette.test.ts exempts this
 * file's hexes and confines them to the three heroes.
 */
export const heroOnyxBackground =
  'radial-gradient(120% 150% at 50% -28%, #2C2126 0%, #1A1418 36%, #110D10 72%, #0A0709 100%)';

/** The champagne-gold seal that crowns the onyx billboard. */
export const heroOnyxCrest =
  'radial-gradient(circle at 34% 24%, #FFF2D9 0%, #E8C894 26%, #C79A5C 52%, #8A5E30 78%, #3A2410 100%)';

/** Gold foil for the billboard's Cinzel wordmark. */
export const heroOnyxWordmark =
  'linear-gradient(180deg, #FBF0D8 0%, #E6C793 40%, #C79C66 72%, #A87A48 100%)';

/** The diamond that separates weekday and date on the onyx billboard. */
export const heroOnyxDiamond = 'linear-gradient(135deg, #F6E3C2, #B68D5A)';

/** Lift and rim for the onyx billboard: deep black drop, champagne inner rim. */
export const heroOnyxShadow =
  '0 34px 70px -34px rgba(0,0,0,0.72), 0 14px 28px -18px rgba(0,0,0,0.48),'
  + ' inset 0 0 0 1px rgba(212,175,122,0.24), inset 0 1px 0 rgba(255,240,215,0.12)';

/**
 * The full hero's background. `spot` replaces the amber spotlight with a
 * section's own light — a tint over the slab, never a fill behind the text.
 */
export function heroBackground(spot?: string): string {
  const light = spot
    ? `radial-gradient(52% 70% at 50% 2%, ${spot} 0%, transparent 68%)`
    : heroSpotlight;
  return [light, heroRimCool, heroRimWarm, heroBase].join(', ');
}

/**
 * The shadow the card casts. Two of them, not one: a near-black drop for the
 * lift and a coloured glow for the ambient bounce, so the hero reads as a lit
 * object on the page rather than a rectangle pasted onto it.
 */
export function heroShadow(glow = 'rgba(217,119,6,0.30)'): string {
  return '0 48px 92px -30px rgba(2,5,12,0.95),'
    + ` 0 22px 60px -26px ${glow},`
    + ' 0 14px 34px rgba(2,5,12,0.55),'
    + ' 0 2px 6px rgba(2,5,12,0.40),'
    + ' inset 0 26px 42px -34px rgba(255,214,160,0.40)';
}

/**
 * The compact band: the same slab, one soft tint from the left, no spotlight.
 * A 64px strip cannot carry a full light rig — it would read as a smear under
 * the title — so this is the slab plus its section colour and nothing else.
 */
export function heroCompactBackground(spot: string): string {
  return [`radial-gradient(90% 150% at 0% 0%, ${spot} 0%, transparent 72%)`, heroBase].join(', ');
}

/** The compact band's shadow — the same idea, at a strip's scale. */
export function heroCompactShadow(glow: string): string {
  return `0 18px 40px -22px rgba(2,5,12,0.80), 0 10px 26px -18px ${glow},`
    + ' inset 0 1px 0 rgba(255,255,255,0.10)';
}
