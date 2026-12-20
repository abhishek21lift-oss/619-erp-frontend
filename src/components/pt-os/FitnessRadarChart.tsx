'use client';

export interface RadarDatum {
  category: string;
  // Null = not measured. Passed straight through so a missing test renders
  // as a gap, never as a zero.
  score: number | null;
}

interface FitnessRadarChartProps {
  data: RadarDatum[];
  height?: number;
  /**
   * 'onDark' is the original rendering, for the navy result cards the other
   * dashboards use. 'onCard' paints for a themed `--bg-card` surface, so the
   * chart follows the app's light/dark mode instead of assuming navy.
   */
  variant?: 'onDark' | 'onCard';
  /** The series colour. Defaults to the app's primary blue. */
  accent?: string;
}

const VIEW_W = 400;
const CX = VIEW_W / 2;

function pointAt(cx: number, cy: number, radius: number, index: number, count: number): [number, number] {
  const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
  return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
}

function polygon(points: Array<[number, number]>): string {
  return points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

/** Seven-step fitness radar (BP / Anthropometrics / Body Composition / Cardio / Strength / Endurance / Flexibility). */
export function FitnessRadarChart({
  data, height = 280, variant = 'onDark', accent = 'var(--brand)',
}: FitnessRadarChartProps) {
  const onCard = variant === 'onCard';
  const labelFill = onCard ? 'currentColor' : 'rgb(var(--rgb-white) / 0.65)';
  const gridStroke = onCard ? 'currentColor' : 'rgb(var(--rgb-white) / 0.12)';
  const gridOpacity = onCard ? 0.14 : 1;
  const cy = height / 2;
  // Leave room around the web for the category labels at the edges.
  const radius = Math.max(40, Math.min(115, height / 2 - 40));
  const count = data.length;

  const measured = data
    .map((d, i) => ({ ...d, index: i }))
    .filter((d) => d.score != null && Number.isFinite(d.score));
  const scoredPoints = measured.map((d) => ({
    ...d,
    xy: pointAt(CX, cy, radius * Math.min(100, Math.max(0, d.score as number)) / 100, d.index, count),
  }));

  return (
    <div
      role="img"
      aria-label="Radar chart of the seven fitness steps, each plotted as a percentage of the points it measured."
      style={{ width: '100%', height }}
    >
      <svg
        viewBox={`0 0 ${VIEW_W} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        width="100%"
        height="100%"
      >
        {/* Grid rings at 25 / 50 / 75 / 100% — no radius ticks; the step cards
            carry the numbers, so putting them on the web would only add noise. */}
        {[25, 50, 75, 100].map((pct) => (
          <polygon
            key={pct}
            points={polygon(data.map((_, i) => pointAt(CX, cy, (radius * pct) / 100, i, count)))}
            fill="none"
            stroke={gridStroke}
            strokeOpacity={gridOpacity}
          />
        ))}

        {/* Spokes */}
        {data.map((d, i) => {
          const [x, y] = pointAt(CX, cy, radius, i, count);
          return (
            <line
              key={`spoke-${d.category}-${i}`}
              x1={CX}
              y1={cy}
              x2={x}
              y2={y}
              stroke={gridStroke}
              strokeOpacity={gridOpacity}
            />
          );
        })}

        {/* The measured series. Null categories are simply not plotted, so a
            missing test reads as a gap rather than a collapse to zero. */}
        {scoredPoints.length >= 3 && (
          <polygon
            points={polygon(scoredPoints.map((p) => p.xy))}
            fill={accent}
            fillOpacity={0.35}
            stroke={accent}
            strokeWidth={2}
            strokeLinejoin="round"
          />
        )}
        {scoredPoints.map((p) => (
          <circle key={`dot-${p.category}-${p.index}`} cx={p.xy[0]} cy={p.xy[1]} r={3} fill={accent}>
            <title>{`${p.category}: ${p.score}%`}</title>
          </circle>
        ))}

        {/* Category labels around the edge. */}
        {data.map((d, i) => {
          const [x, y] = pointAt(CX, cy, radius + 12, i, count);
          const dx = x - CX;
          const anchor = Math.abs(dx) < 6 ? 'middle' : dx > 0 ? 'start' : 'end';
          return (
            <text
              key={`label-${d.category}-${i}`}
              x={x}
              y={y}
              textAnchor={anchor}
              dominantBaseline="middle"
              fill={labelFill}
              fontSize={12}
              fontWeight={600}
            >
              {d.category}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

export default FitnessRadarChart;
