import { axis } from './chartStyle';
import { fontSize } from './typography';

/**
 * Axis gutters and tick density for Nivo charts.
 *
 * Nivo clips anything the SVG viewport does not hold, so a narrow chart with a
 * fixed gutter cuts y-axis labels down to fragments ("… kg", "… min") and a
 * tick per category turns the x-axis into overlapping text. These helpers
 * reserve the gutter the labels actually need and thin the category ticks to
 * the ones that fit. Pure functions so the fit is testable without layout.
 */

/** Rough pixel width of an axis label at the chart tick size. */
export function tickTextWidth(label: string): number {
  return Math.ceil(label.length * fontSize.xs * 0.62);
}

/** Left gutter wide enough for the longest y tick the formatter will print. */
export function fittedLeftMargin(
  base: number,
  values: number[],
  formatValue: (v: number) => string,
): number {
  const finite = values.filter((v) => Number.isFinite(v));
  if (!finite.length) return base;
  const max = Math.max(...finite);
  const min = Math.min(0, ...finite);
  // The top tick can sit slightly above the data max, and yMin: 'auto' puts
  // ticks below the data min — cover both ends so neither is clipped.
  const labels = [min, 0, max, max * 1.1].map((v) => formatValue(v));
  const widest = Math.max(...labels.map(tickTextWidth));
  return Math.max(base, widest + axis.tickPaddingY + 6);
}

/** Right gutter wide enough that the last x label is not clipped by the SVG edge. */
export function fittedRightMargin(base: number, edgeLabels: string[]): number {
  const widest = Math.max(0, ...edgeLabels.map(tickTextWidth));
  return Math.max(base, Math.ceil(widest / 2) + 3);
}

/**
 * Thin category ticks to the labels that fit in the plot width: every Nth,
 * and the last only when it still clears its neighbour.
 */
export function fittedTickValues(labels: string[], plotWidth: number): string[] {
  if (labels.length <= 1) return labels;
  const widest = Math.max(...labels.map(tickTextWidth));
  const step = widest + 12;
  const fit = Math.max(1, Math.floor(plotWidth / step));
  if (labels.length <= fit) return labels;
  const stride = Math.ceil(labels.length / fit);
  const out: string[] = [];
  for (let i = 0; i < labels.length; i += stride) out.push(labels[i]);
  const last = labels[labels.length - 1];
  if (out[out.length - 1] !== last) {
    const prevIndex = (out.length - 1) * stride;
    const lastIndex = labels.length - 1;
    if ((lastIndex - prevIndex) * (plotWidth / labels.length) >= widest + 8) out.push(last);
  }
  return out;
}

/** Whole-number ticks for count charts — never "2.5 sessions". */
export function integerTickValues(maxValue: number, maxTicks = 6): number[] {
  const max = Math.max(0, Math.ceil(maxValue));
  if (max === 0) return [0];
  if (max <= 10) return Array.from({ length: max + 1 }, (_, i) => i);
  const step = Math.max(1, Math.ceil(max / maxTicks));
  const ticks: number[] = [];
  for (let v = 0; v <= max; v += step) ticks.push(v);
  return ticks;
}
