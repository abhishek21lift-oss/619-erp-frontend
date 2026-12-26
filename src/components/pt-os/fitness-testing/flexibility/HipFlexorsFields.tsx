'use client';

import { HIP_TIGHTNESS, THIGH_POSITIONS } from '@/lib/flexibility-protocol';
import type { AbleHipFlexors, FlexibilityFormState, Side, ThighPosition } from '@/lib/flexibility-protocol';
import { EnumSelect, Measurement, ResultStrip, SideCard, SidesGrid, YesNoChips } from './fields';

type SideKey = keyof Side<unknown>;
const SIDES = ['left', 'right'] as const;

const POSITION_LABEL: Record<ThighPosition, string> = {
  below: 'Below the line',
  at: 'Level with the line',
  above: 'Above the line',
};

interface Props {
  state: FlexibilityFormState['hipFlexors'];
  /** null when the test is marked unable — nothing is derived then. */
  derived: AbleHipFlexors | null;
  patch: (p: Partial<FlexibilityFormState['hipFlexors']>) => void;
}

/** Thomas test: where the relaxed thigh sits, and whether the pelvis had to move. */
export function HipFlexorsFields({ state: x, derived, patch }: Props) {
  const setPosition = (side: SideKey, v: ThighPosition | '') => patch({ thighPosition: { ...x.thighPosition, [side]: v } });
  const setKneeFlexion = (side: SideKey, v: string) => patch({ kneeFlexionDeg: { ...x.kneeFlexionDeg, [side]: v } });
  const setPain = (side: SideKey, v: boolean | null) => patch({ pain: { ...x.pain, [side]: v } });
  const setPelvic = (side: SideKey, v: boolean | null) => patch({ pelvic: { ...x.pelvic, [side]: v } });
  const setTightness = (side: SideKey, v: (typeof HIP_TIGHTNESS)[number]) => patch({ tightness: { ...x.tightness, [side]: v } });

  const measuredSide = (side: (typeof SIDES)[number]) =>
    x.thighPosition[side] !== '' && x.pelvic[side] != null;

  const items = SIDES.map((side) => {
    const done = measuredSide(side);
    const verdict = done && derived ? (derived.sides_interpretation[side] ?? 'Awaiting measurement') : 'Awaiting measurement';
    return {
      side: side === 'left' ? 'Left' : 'Right',
      verdict,
      tone: !done ? 'neutral' as const
        : verdict === 'Possible hip flexor restriction' ? 'watch' as const : 'ok' as const,
    };
  });
  const tone = items.some((i) => i.tone === 'watch') ? 'watch' : items.some((i) => i.tone === 'ok') ? 'ok' : 'info';

  return (
    <div className="space-y-4">
      <SidesGrid>
        {SIDES.map((side) => {
          const prefix = side === 'left' ? 'Left' : 'Right';
          return (
            <SideCard key={side} side={side}>
              <EnumSelect
                label="Thigh position"
                ariaLabel={`${prefix} thigh position`}
                value={x.thighPosition[side]}
                options={['', ...THIGH_POSITIONS] as const}
                optionLabel={(v) => (v === '' ? 'Not recorded' : POSITION_LABEL[v])}
                onChange={(v) => setPosition(side, v)}
              />
              <Measurement
                label="Knee flexion"
                ariaLabel={`${prefix} knee flexion`}
                value={x.kneeFlexionDeg[side]}
                onChange={(v) => setKneeFlexion(side, v)}
                suffix="°"
                min={0}
                max={160}
              />
              <YesNoChips
                label="Pelvic compensation"
                ariaLabel={`${prefix} pelvic compensation`}
                value={x.pelvic[side]}
                onChange={(v) => setPelvic(side, v)}
              />
              <YesNoChips
                label="Pain"
                ariaLabel={`${prefix} pain`}
                value={x.pain[side]}
                onChange={(v) => setPain(side, v)}
              />
              <EnumSelect
                label="Tightness"
                ariaLabel={`${prefix} tightness`}
                value={x.tightness[side]}
                options={HIP_TIGHTNESS}
                onChange={(v) => setTightness(side, v)}
                wide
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

export default HipFlexorsFields;
