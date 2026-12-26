'use client';

import { TIGHTNESS } from '@/lib/flexibility-protocol';
import type { AbleHamstrings, FlexibilityFormState, Side } from '@/lib/flexibility-protocol';
import { EnumSelect, Measurement, ResultStrip, SideCard, SidesGrid, YesNoChips } from './fields';

type SideKey = keyof Side<unknown>;
const SIDES = ['left', 'right'] as const;

interface Props {
  state: FlexibilityFormState['hamstrings'];
  /** null when the test is marked unable — nothing is derived then. */
  derived: AbleHamstrings | null;
  patch: (p: Partial<FlexibilityFormState['hamstrings']>) => void;
}

/** Hamstrings: hip flexion angle with the knee straight, against the 70–80° reference. */
export function HamstringsFields({ state: h, derived, patch }: Props) {
  const setAngle = (side: SideKey, v: string) => patch({ angleDeg: { ...h.angleDeg, [side]: v } });
  const setKnee = (side: SideKey, v: boolean | null) => patch({ kneeExtended: { ...h.kneeExtended, [side]: v } });
  const setPain = (side: SideKey, v: boolean | null) => patch({ pain: { ...h.pain, [side]: v } });
  const setPelvic = (side: SideKey, v: boolean | null) => patch({ pelvic: { ...h.pelvic, [side]: v } });
  const setTightness = (side: SideKey, v: (typeof TIGHTNESS)[number]) => patch({ tightness: { ...h.tightness, [side]: v } });

  const measuredSide = (side: (typeof SIDES)[number]) =>
    h.angleDeg[side].trim() !== '' && h.kneeExtended[side] != null && h.pelvic[side] != null;

  const items = SIDES.map((side) => {
    const done = measuredSide(side);
    const prefix = side === 'left' ? 'Left' : 'Right';
    const angle = h.angleDeg[side].trim();
    const validity = derived?.sides_validity[side];
    const interpretation = derived?.sides_interpretation[side] ?? null;
    const verdict = !done || !derived
      ? 'Awaiting measurement'
      : validity === 'invalid_repeat'
        ? 'Repeat test'
        : (interpretation ?? 'Awaiting measurement');
    return {
      side: done && angle !== '' ? `${prefix} ${angle}°` : prefix,
      verdict,
      tone: !done || !derived
        ? 'neutral' as const
        : validity === 'invalid_repeat' || interpretation === 'Below reference range'
          ? 'watch' as const
          : 'ok' as const,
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
              <Measurement
                label="Hip flexion angle"
                ariaLabel={`${prefix} hip flexion angle`}
                value={h.angleDeg[side]}
                onChange={(v) => setAngle(side, v)}
                suffix="°"
                min={0}
                max={180}
              />
              <YesNoChips
                label="Knee fully straight"
                ariaLabel={`${prefix} knee fully extended`}
                value={h.kneeExtended[side]}
                onChange={(v) => setKnee(side, v)}
              />
              <YesNoChips
                label="Pelvic compensation"
                ariaLabel={`${prefix} pelvic compensation`}
                value={h.pelvic[side]}
                onChange={(v) => setPelvic(side, v)}
              />
              <YesNoChips
                label="Pain"
                ariaLabel={`${prefix} pain`}
                value={h.pain[side]}
                onChange={(v) => setPain(side, v)}
              />
              <EnumSelect
                label="Tightness"
                ariaLabel={`${prefix} tightness`}
                value={h.tightness[side]}
                options={TIGHTNESS}
                onChange={(v) => setTightness(side, v)}
              />
            </SideCard>
          );
        })}
      </SidesGrid>

      {derived ? (
        <ResultStrip
          tone={tone}
          items={items}
          refPill={`Ref ${derived.reference.min_deg}–${derived.reference.max_deg}°`}
        >
          <p className="w-full text-[12px] leading-[1.4]" style={{ color: 'var(--text-muted)' }}>
            {derived.reference.note}
          </p>
        </ResultStrip>
      ) : (
        <ResultStrip tone="info" unavailable />
      )}
    </div>
  );
}

export default HamstringsFields;
