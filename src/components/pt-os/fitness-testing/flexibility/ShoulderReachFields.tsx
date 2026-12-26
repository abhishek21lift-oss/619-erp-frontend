'use client';

import { SHOULDER_REACH_RESULTS } from '@/lib/flexibility-protocol';
import type { AbleShoulderReach, FlexibilityFormState, ShoulderReachResult, Side } from '@/lib/flexibility-protocol';
import { EnumSelect, ResultStrip, SideCard, SidesGrid, YesNoChips } from './fields';

type SideKey = keyof Side<unknown>;
const SIDES = ['left', 'right'] as const;

const REACH_LABEL: Record<ShoulderReachResult, string> = {
  overlap: 'Overlap',
  touch: 'Touch',
  gap: 'Gap',
};

interface Props {
  state: FlexibilityFormState['shoulderReach'];
  /** null when the test is marked unable — nothing is derived then. */
  derived: AbleShoulderReach | null;
  patch: (p: Partial<FlexibilityFormState['shoulderReach']>) => void;
}

/** K11 shoulder reach: one hand over the shoulder, the other up the back. */
export function ShoulderReachFields({ state: s, derived, patch }: Props) {
  const setReach = (side: SideKey, v: ShoulderReachResult | '') => patch({ reach: { ...s.reach, [side]: v } });
  const setPain = (side: SideKey, v: boolean | null) => patch({ pain: { ...s.pain, [side]: v } });

  const items = SIDES.map((side) => {
    const reach = s.reach[side];
    const done = reach !== '';
    const prefix = side === 'left' ? 'Left' : 'Right';
    const verdict = done && derived ? (derived.sides_interpretation[side] ?? 'Awaiting measurement') : 'Awaiting measurement';
    return {
      side: done ? `${prefix} ${REACH_LABEL[reach]}` : prefix,
      verdict,
      tone: !done ? 'neutral' as const : verdict === 'Possible restriction' ? 'watch' as const : 'ok' as const,
    };
  });
  const tone = items.some((i) => i.tone === 'watch') ? 'watch' : items.some((i) => i.tone === 'ok') ? 'ok' : 'info';

  return (
    <div className="space-y-4">
      <SidesGrid>
        {SIDES.map((side) => {
          const prefix = side === 'left' ? 'Left' : 'Right';
          return (
            <SideCard key={side} side={side} label={`${prefix} arm over shoulder`}>
              <EnumSelect
                label="Fingertip reach"
                ariaLabel={`${prefix} fingertip reach`}
                value={s.reach[side]}
                options={['', ...SHOULDER_REACH_RESULTS] as const}
                optionLabel={(v) => (v === '' ? 'Not recorded' : REACH_LABEL[v])}
                onChange={(v) => setReach(side, v)}
              />
              <YesNoChips
                label="Pain"
                ariaLabel={`${prefix} pain`}
                value={s.pain[side]}
                onChange={(v) => setPain(side, v)}
              />
            </SideCard>
          );
        })}
      </SidesGrid>

      {derived ? (
        <ResultStrip tone={tone} items={items} />
      ) : (
        <ResultStrip tone="info" unavailable />
      )}
    </div>
  );
}

export default ShoulderReachFields;
