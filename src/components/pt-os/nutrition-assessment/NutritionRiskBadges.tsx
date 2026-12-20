'use client';

import { AlertTriangle } from 'lucide-react';

interface NutritionRiskBadgesProps {
  riskFactors: string[];
}

/** Colored warning chips for detected nutrition risks (Low Protein Intake,
 *  Poor Hydration, Frequent Digestive Issues, Excess Sugar/Processed Food,
 *  Nutrient Deficiency Risk, Alcohol Risk, Smoking Impact on Nutrition —
 *  the last two sourced from the client's latest Lifestyle Assessment). */
export function NutritionRiskBadges({ riskFactors }: NutritionRiskBadgesProps) {
  if (riskFactors.length === 0) return null;

  return (
    <div className="rounded-[24px] overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: '0 4px 24px rgb(var(--rgb-gray-900) / 0.06)' }}>
      <div className="h-1 w-full" style={{ background: 'linear-gradient(90deg,var(--gray-900),var(--gray-700))' }} />
      <div className="p-7 sm:p-10">
        <div className="flex items-start gap-4 mb-6">
          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'var(--gray-900)' }}>
            <AlertTriangle size={20} color="var(--amber-500)" />
          </div>
          <div>
            <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-[color:var(--text-primary)] leading-none">Nutrition Risk Detection</h2>
            <p className="text-[13px] text-[color:var(--text-muted)] mt-1.5">Flagged from this assessment&apos;s answers.</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {riskFactors.map((r) => (
            <span key={r} className="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12.5px] font-[700]" style={{ background: 'rgb(var(--rgb-red-500) / 0.1)', color: 'var(--red-600)', border: '1px solid rgb(var(--rgb-red-500) / 0.25)' }}>
              <AlertTriangle size={12} /> {r}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export default NutritionRiskBadges;
