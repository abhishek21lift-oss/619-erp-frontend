'use client';

import * as React from 'react';
import { ResponsiveLine } from '@nivo/line';
import type { LineCurveFactoryId } from '@nivo/core';
import { series as seriesPalette } from '../theme/colors';
import { border } from '../theme/shape';
import { chartMargin, pointLayout } from '../theme/spacing';
import { axis } from '../theme/chartStyle';
import { useChartWidth, useIsCompactChart, scaleMargin } from '../theme/responsive';
import { fittedLeftMargin, fittedRightMargin, fittedTickValues } from '../theme/axisFit';
import { nivoThemeFor } from '../theme/nivoTheme';
import { defaultFormat } from '../theme/format';
import { buildGradientFill, gradientPreset } from '../theme/gradients';
import { toNivoSeries, type PremiumSeriesSpec } from './seriesData';
import { ChartTooltipCard } from './ChartTooltip';
import { useChartMotion } from './useChartMotion';
import type { Surface } from '../theme/surface';

export interface ChartMarker {
  axis: 'x' | 'y';
  value: number | string;
  label?: string;
  color?: string;
  dash?: string;
}

export interface LineChartCoreProps {
  data: readonly Record<string, unknown>[];
  xKey: string;
  series: readonly PremiumSeriesSpec[];
  colorByKey: Record<string, string>;
  labelByKey: Record<string, string>;
  enableArea: boolean;
  curve?: LineCurveFactoryId;
  formatValue?: (v: number) => string;
  surface?: Surface;
  showPoints?: boolean;
  ariaLabel?: string;
  /** Dashed reference lines, e.g. a daily target. */
  markers?: readonly ChartMarker[];
  /**
   * Bottom of the y domain. Omit for the old 0-based scale; `'auto'` pads the
   * data range so a body metric (78 → 72 kg) is not flattened against zero.
   */
  yMin?: number | 'auto';
}

/** Y domain for the line/area chart. Exported so the padding can be tested. */
export function lineYDomain(
  data: readonly Record<string, unknown>[],
  series: readonly PremiumSeriesSpec[],
  yMin?: number | 'auto',
): { min: number; max: number | 'auto' } {
  if (yMin === undefined) return { min: 0, max: 'auto' };
  if (typeof yMin === 'number') return { min: yMin, max: 'auto' };
  const values = data.flatMap((row) => series
    .map((s) => Number(row[s.key]))
    .filter((v) => Number.isFinite(v)));
  if (!values.length) return { min: 0, max: 'auto' };
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = (hi - lo || Math.abs(hi) * 0.1 || 1) * 0.15;
  return { min: lo - pad, max: hi + pad };
}

/**
 * Shared render internals for PremiumLineChart and PremiumAreaChart — the
 * only difference between the two is `enableArea`, so this is where the
 * actual <ResponsiveLine> lives, once. Not part of the public API: both
 * chart components own their loading/empty/error/shell wiring, this only
 * draws the plot once there is real data to draw. Every layout constant
 * below is a theme token (shape.ts / spacing.ts / chartStyle.ts).
 */
export function LineChartCore({
  data,
  xKey,
  series,
  colorByKey,
  labelByKey,
  enableArea,
  curve = 'monotoneX',
  formatValue = defaultFormat,
  surface = 'auto',
  showPoints = true,
  ariaLabel,
  yMin,
  markers,
}: LineChartCoreProps) {
  const motionProps = useChartMotion();
  const compact = useIsCompactChart();
  const [wrapRef, measuredWidth] = useChartWidth();
  const chartWidth = measuredWidth > 0 ? measuredWidth : (compact ? 320 : 520);
  const nivoData = React.useMemo(() => toNivoSeries(data, xKey, series), [data, xKey, series]);
  const xLabels = React.useMemo(() => data.map((row) => String(row[xKey] ?? '')), [data, xKey]);

  const yDomain = React.useMemo(() => lineYDomain(data, series, yMin), [data, series, yMin]);

  // Reserve the gutter the tick labels actually need — a fixed 32px left in
  // compact mode cut "72.7k kg" down to "… kg" — and keep the last x label
  // inside the SVG edge.
  const margin = React.useMemo(() => {
    const base = scaleMargin(chartMargin.line, compact);
    const values = data.flatMap((row) => series
      .map((s) => Number(row[s.key]))
      .filter((v) => Number.isFinite(v)));
    return {
      ...base,
      left: fittedLeftMargin(base.left, values, formatValue),
      right: fittedRightMargin(
        base.right,
        xLabels.length ? [xLabels[0], xLabels[xLabels.length - 1]] : [],
      ),
    };
  }, [compact, data, series, formatValue, xLabels]);

  const tickValues = React.useMemo(
    () => fittedTickValues(xLabels, Math.max(40, chartWidth - margin.left - margin.right)),
    [xLabels, chartWidth, margin.left, margin.right],
  );

  const gradient = React.useMemo(
    () => buildGradientFill(
      series.map((s) => ({ id: s.key, color: colorByKey[s.key] })),
      enableArea ? gradientPreset.area : gradientPreset.none,
    ),
    [series, colorByKey, enableArea],
  );

  return (
    <div ref={wrapRef} style={{ width: '100%', height: '100%' }}>
    <ResponsiveLine
      data={nivoData}
      xScale={{ type: 'point' }}
      yScale={{ type: 'linear', ...yDomain, stacked: false, nice: yMin === undefined }}
      curve={curve}
      margin={margin}
      colors={(d) => colorByKey[String(d.id)] ?? seriesPalette[0]}
      lineWidth={border.lineWidth}
      enableArea={enableArea}
      areaOpacity={enableArea ? 1 : 0}
      areaBaselineValue={yDomain.min}
      defs={enableArea ? gradient.defs : []}
      fill={enableArea ? gradient.fill : []}
      enablePoints={showPoints}
      pointSize={pointLayout.size}
      pointColor={{ theme: 'background' }}
      pointBorderWidth={border.pointWidth}
      pointBorderColor={{ from: 'seriesColor' }}
      enableGridX={false}
      enableGridY
      axisTop={null}
      axisRight={null}
      axisBottom={{ tickSize: axis.tickSize, tickPadding: axis.tickPaddingX, tickValues }}
      axisLeft={{ tickSize: axis.tickSize, tickPadding: axis.tickPaddingY, format: (v) => formatValue(Number(v)) }}
      enableSlices="x"
      useMesh
      role="img"
      isFocusable
      markers={markers?.map((m) => ({
        axis: m.axis,
        value: m.value,
        legend: m.label,
        legendPosition: 'top-right',
        lineStyle: { stroke: m.color ?? 'var(--text-disabled)', strokeWidth: 1.5, strokeDasharray: m.dash ?? '4 4' },
        textStyle: { fill: 'var(--text-muted)', fontSize: 12 },
      }))}
      theme={nivoThemeFor(surface)}
      {...motionProps}
      sliceTooltip={({ slice }) => (
        <ChartTooltipCard
          heading={slice.points[0]?.data.xFormatted}
          surface={surface}
          rows={slice.points.map((p) => ({
            label: labelByKey[p.seriesId] ?? String(p.seriesId),
            value: formatValue(Number(p.data.y)),
            color: p.seriesColor,
          }))}
        />
      )}
      ariaLabel={ariaLabel}
    />
    </div>
  );
}
