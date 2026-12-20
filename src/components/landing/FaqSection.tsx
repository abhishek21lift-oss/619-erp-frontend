'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Container, Reveal, Section, SectionHeader } from './primitives';
import { C, SHADOW } from './tokens';
import { HOME_FAQ, type FaqItem } from './faq-content';

/**
 * FAQ — accordion. Defaults are the homepage's answers; `/pt-os` passes its
 * own list and header.
 *
 * Every answer stays mounted in the HTML so a crawler that runs no JavaScript
 * still reads all of them. Closed panels are collapsed, transparent and
 * `aria-hidden`; opening one only animates height and opacity.
 */
export default function FaqSection({
  items = HOME_FAQ,
  id = 'resources',
  eyebrow = 'Resources & FAQ',
  title = 'Questions, answered',
  sub = 'The basics most studios ask us before starting. Deeper answers live in the help centre after you sign in.',
}: {
  items?: FaqItem[];
  id?: string;
  eyebrow?: ReactNode;
  title?: ReactNode;
  sub?: ReactNode;
} = {}) {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <Section id={id} aria-labelledby={`${id}-title`}>
      <Container className="max-w-3xl">
        <SectionHeader
          id={`${id}-title`}
          eyebrow={eyebrow}
          title={title}
          sub={sub}
        />

        <div className="mt-12 space-y-3">
          {items.map((f, i) => {
            const isOpen = open === i;
            return (
              <Reveal key={f.q} delay={0.03 * i} y={16}>
                <div
                  className="overflow-hidden rounded-[16px] transition-shadow duration-200"
                  style={{ background: C.panel, boxShadow: SHADOW.card, outline: isOpen ? `1px solid ${C.blue}` : 'none' }}
                >
                  <button
                    type="button"
                    onClick={() => setOpen(isOpen ? null : i)}
                    aria-expanded={isOpen}
                    aria-controls={`faq-panel-${i}`}
                    id={`faq-button-${i}`}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                  >
                    <span className="text-[15px] font-[500] leading-snug" style={{ color: C.ink }}>{f.q}</span>
                    <span
                      className={`shrink-0 transition-transform duration-200 motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`}
                      aria-hidden
                    >
                      <ChevronDown size={17} style={{ color: isOpen ? C.blueHi : C.faint }} />
                    </span>
                  </button>
                  <div
                    id={`faq-panel-${i}`}
                    role="region"
                    aria-labelledby={`faq-button-${i}`}
                    aria-hidden={!isOpen}
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
                  >
                    <div className="overflow-hidden">
                      <p className="max-w-[65ch] px-5 pb-5 text-[14px] leading-[1.6]" style={{ color: C.muted }}>{f.a}</p>
                    </div>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </Container>
    </Section>
  );
}