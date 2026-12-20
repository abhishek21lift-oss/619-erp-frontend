'use client';

// Six months of one KPI, as a chart.
//
// ── Why this is its own file ──────────────────────────────────────────────
//
// The dashboard is the home screen — the single most loaded authenticated
// route in the product — and it must not pull a chart library into its
// initial bundle so four 32px sparklines can render. So it lives here and the
// dashboard loads it with next/dynamic: first paint costs nothing, the bars
// arrive a moment later into a box that is already the right size, so nothing
// on the screen moves when they do. The marks themselves are plain elements:
// six bars need no charting runtime.
//
// ── The marks ─────────────────────────────────────────────────────────────
//
// Bars, not a line. Six points is too few for a line to describe a shape, and
// a bar anchored to the baseline reads as a magnitude — which is what a month
// of revenue is.
//
// No axes, no grid, no legend: at 32px tall there is no room for a scale, and
// a single series is named by the tile it sits in. The last month is solid
// and the earlier ones are a tint of the same hue, so the eye lands on now.

export interface KpiSparklineProps {
  /** Oldest first. */
  data: { label: string; value: number }[];
  /** The tile's hue. The last bar wears it; earlier months take a tint. */
  color: string;
  /** Names the series for screen readers and for the tooltip. */
  metric: string;
  /** Rendered into the tooltip, e.g. ₹90,000. */
  format?: (n: number) => string;
  height?: number;
  /**
   * Fill for the months BEFORE the last one. Defaults to the hue at 22%,
   * which is right on a white card and close to invisible on a saturated one
   * — the KPI tiles pass white bars over their own colour, where 22% white
   * reads as smudge rather than as a bar.
   */
  trackFill?: string;
}

export default function KpiSparkline({
  data, color, metric, format = (n) => String(Math.round(n)), height = 32,
  trackFill,
}: KpiSparklineProps) {
  if (data.length === 0) return null;

  // Baseline at zero: without a floor a flat six months of the same number
  // renders as six full-height bars, which reads as growth.
  const max = Math.max(...data.map((d) => (Number.isFinite(d.value) ? d.value : 0)), 0);
  const scale = max > 0 ? max : 1;
  const track = trackFill ?? `color-mix(in srgb, ${color} 21.96%, transparent)`;
  const lastFill = `linear-gradient(180deg, color-mix(in srgb, ${color} 95%, transparent), color-mix(in srgb, ${color} 55%, transparent))`;

  return (
    <div
      // Full-bleed: the chart is the card's bottom edge, not a box inside it.
      className="flex w-full items-end gap-[3px]"
      style={{ height }}
      // The chart is one image as far as assistive tech is concerned, and the
      // label carries the numbers — a bar chart nobody can read is a decoration.
      role="img"
      aria-label={`${metric}, last ${data.length} months: ${data.map((d) => Math.round(d.value)).join(', ')}`}
    >
      {data.map((d, i) => {
        const value = Number.isFinite(d.value) ? Math.max(0, d.value) : 0;
        const last = i === data.length - 1;
        return (
          <div
            key={d.label}
            title={`${d.label}: ${format(value)}`}
            style={{
              flex: '1 1 0',
              minWidth: 2,
              // minPointSize 3: a zero month still shows a sliver at the baseline.
              height: `${Math.max((value / scale) * 100, 3)}%`,
              borderRadius: '4px 4px 0 0',
              background: last ? lastFill : track,
            }}
          />
        );
      })}
    </div>
  );
}
