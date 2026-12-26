'use client';

import { TIGHTNESS } from '@/lib/flexibility-protocol';
import type { AbleQuadriceps, FlexibilityFormState, Side } from '@/lib/flexibility-protocol';
import { EnumSelect, Measurement, ResultStrip, SideCard, SidesGrid, YesNoChips } from './fields';

type SideKey = keyof Side<unknown>;
const SIDES = ['left', 'right'] as const;

interface Props {
  state: FlexibilityFormState['quadriceps'];
  /** null when the test is marked unable — nothing is derived then. */
  derived: AbleQuadriceps | null;
  patch: (p: Partial<FlexibilityFormState['quadriceps']>) => void;
}

/** Quadriceps / prone knee bend: heel-to-buttock contact with the pelvis held. */
export function QuadricepsFields({ state: q, derived, patch }: Props) {
  const setContact = (side: SideKey, v: boolean | null) => patch({ contact: { ...q.contact, [side]: v } });
  const setDistance = (side: SideKey, v: string) => patch({ distanceCm: { ...q.distanceCm, [side]: v } });
  const setPain = (side: SideKey, v: boolean | null) => patch({ pain: { ...q.pain, [side]: v } });
  const setPelvic = (side: SideKey, v: boolean | null) => patch({ pelvic: { ...q.pelvic, [side]: v } });
  const setTightness = (side: SideKey, v: (typeof TIGHTNESS)[number]) => patch({ tightness: { ...q.tightness, [side]: v } });

  const measured = (side: (typeof SIDES)[number]) =>
    q.contact[side] != null && q.pain[side] != null && q.pelvic[side] != null;

  const items = SIDES.map((side) => {
    const done = measured(side);
    const verdict = done && derived ? (derived.sides_interpretation[side] ?? 'Awaiting measurement') : 'Awaiting measurement';
    return {
      side: side === 'left' ? 'Left' : 'Right',
      verdict,
      tone: !done ? 'neutral' as const : verdict === 'Possible tightness' ? 'watch' as const : 'ok' as const,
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
              <YesNoChips
                label="Heel touched buttock"
                ariaLabel={`${prefix} heel touched buttock`}
                value={q.contact[side]}
                onChange={(v) => setContact(side, v)}
              />
              {q.contact[side] !== true && (
                <Measurement
                  label="Heel-to-buttock distance"
                  ariaLabel={`${prefix} heel-to-buttock distance`}
                  value={q.distanceCm[side]}
                  onChange={(v) => setDistance(side, v)}
                  suffix="cm"
                  min={0}
                  max={60}
                />
              )}
              <YesNoChips
                label="Pelvic compensation"
                ariaLabel={`${prefix} pelvic compensation`}
                value={q.pelvic[side]}
                onChange={(v) => setPelvic(side, v)}
              />
              <YesNoChips
                label="Pain"
                ariaLabel={`${prefix} pain`}
                value={q.pain[side]}
                onChange={(v) => setPain(side, v)}
              />
              <EnumSelect
                label="Tightness"
                ariaLabel={`${prefix} tightness`}
                value={q.tightness[side]}
                options={TIGHTNESS}
                onChange={(v) => setTightness(side, v)}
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

export default QuadricepsFields;
