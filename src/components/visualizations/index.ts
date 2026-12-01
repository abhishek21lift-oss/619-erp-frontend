/**
 * MY PT STUDIO visualization system — public surface.
 *
 * Import chart components from here (`@/components/visualizations`), not by
 * reaching into individual files, so the barrel stays the one place that
 * knows the full component list.
 *
 * Layout: theme/ is the MY PT STUDIO Visualization Design System — colour,
 * gradients, typography, grid lines, axis style, tooltip style, legends,
 * radius, shadow, animation and spacing, plus the two Nivo themes and the
 * responsive hook assembled from them — and primitives/ (ChartShell, the
 * shared tooltip, loading/empty/error states) is what every Premium*
 * component below is built from. A new chart type is built the same way:
 * read layout/colour/motion from theme/, never write a literal.
 */

export { PremiumBarChart } from './PremiumBarChart';

export { PremiumLineChart } from './PremiumLineChart';

export { PremiumAreaChart } from './PremiumAreaChart';

export { PremiumDonutChart } from './PremiumDonutChart';

export { PremiumProgressChart } from './PremiumProgressChart';

export { PremiumSparkline } from './PremiumSparkline';

// The accessible equivalent every chart pairs with: same figures in a real
// table, with caption, column scopes and row headers.
export { ChartDataTable } from './ChartDataTable';

// The full design system — every token group, for a page that needs a raw
// value outside a chart (e.g. colouring a legend chip that lives next to,
// not inside, one) or a future chart type built outside these seven.
export { navy, series, semantic, band, metricTone } from './theme';
