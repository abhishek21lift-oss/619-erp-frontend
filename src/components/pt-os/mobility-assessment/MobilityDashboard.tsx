'use client';

import { Gauge } from 'lucide-react';
import { DonutChart } from '@/components/ui';
import FitnessRadarChart from '@/components/pt-os/FitnessRadarChart';
import type { BodyRegionScore } from '@/lib/mobility-calculations';
import { band, palette } from '@/lib/palette';

const READINESS_COLOR: Record<string, string> = {
  Excellent: band.best, Good: band.good, Average: band.mid,
  'Below Average': band.poor, 'Poor': band.worst,
};

function scoreColor(score: number | null): string {
  if (score == null) return palette.gray[400];
  if (score >= 80) return band.best;
  if (score >= 60) return band.good;
  if (score >= 40) return band.mid;
  return band.worst;
}

interface MobilityDashboardProps {
  mobilityScore: number | null;
  mobilityCategory: string | null;
  bodyRegions: BodyRegionScore[];
}

export function MobilityDashboard({ mobilityScore, mobilityCategory, bodyRegions }: MobilityDashboardProps) {
  const radarData = bodyRegions.map((r) => ({ category: r.region, score: (r.score ?? 0) * 20 }));
  const readinessColor = mobilityCategory ? READINESS_COLOR[mobilityCategory] : 'var(--text-muted)';

  return (
    <div className="rounded-[24px] overflow-hidden" style={{ background: 'linear-gradient(135deg,var(--gray-900) 0%,var(--gray-800) 100%)', boxShadow: '0 12px 40px rgb(var(--rgb-gray-900) / 0.25)' }}>
      <div className="p-7 sm:p-10">
        <div className="flex items-start gap-4 mb-7">
          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'rgb(var(--rgb-brand) / 0.15)' }}>
            <Gauge size={20} color="var(--brand-lo)" />
          </div>
          <div>
            <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-white leading-none">Mobility Dashboard</h2>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          <div>
            <DonutChart
              data={[
                { name: 'Score', value: mobilityScore ?? 0, color: scoreColor(mobilityScore) },
                { name: 'Remaining', value: 100 - (mobilityScore ?? 0), color: 'rgb(var(--rgb-white) / 0.08)' },
              ]}
              centerValue={<span style={{ color: '#fff' }}>{mobilityScore ?? '—'}</span>}
              centerLabel="Mobility Score"
              hideLegend
              thin
              height={220}
            />
            {mobilityCategory && (
              <div className="mt-3 flex justify-center">
                <span className="rounded-full px-3 py-1 text-[12.5px] font-[800]" style={{ background: `color-mix(in srgb, ${readinessColor} 14.9%, transparent)`, color: readinessColor }}>
                  {mobilityCategory}
                </span>
              </div>
            )}
          </div>
          <FitnessRadarChart data={radarData} height={260} />
        </div>
      </div>
    </div>
  );
}

export default MobilityDashboard;
