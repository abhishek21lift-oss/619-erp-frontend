'use client';

import { useEffect, useState } from 'react';

import { C } from './landing/tokens';
import type { PublicPlan, PublicStats } from './landing/types';
import type { PublicLandingData } from '@/lib/public-landing';

import LandingNav from './landing/LandingNav';
import PublicPullToRefresh from './PublicPullToRefresh';
import Hero from './landing/Hero';
import TrustBar from './landing/TrustBar';
import StudioAnatomy from './landing/StudioAnatomy';
import ValueProposition from './landing/ValueProposition';
import AiSection from './landing/AiSection';
import PtOsSection from './landing/PtOsSection';
import GymSection from './landing/GymSection';
import FeatureGrid from './landing/FeatureGrid';
import WorkflowSection from './landing/WorkflowSection';
import SecurityStrip from './landing/SecurityStrip';
import PricingSection from './landing/PricingSection';
import FaqSection from './landing/FaqSection';
import FinalCta from './landing/FinalCta';
import Footer from './landing/Footer';

/**
 * The public marketing page.
 *
 * Story order: hero (the studio cube) → capability trust → the six parts of
 * the studio → the gap → AI training layer → for trainers → for PT businesses
 * → feature catalogue → workflow → security → pricing → FAQ → closing CTA →
 * footer.
 *
 * Live data comes from the public, unauthenticated endpoints. Failures are
 * swallowed on purpose: the page must still render if the API is cold or
 * unreachable — it renders without live figures, never with invented ones.
 */
export default function LandingPage({
  initialData = null,
}: { initialData?: PublicLandingData | null }) {
  const [plans, setPlans] = useState<PublicPlan[]>(initialData?.plans ?? []);
  const [founderSlots, setFounderSlots] = useState<number | null>(initialData?.founderSlots ?? null);
  const [trialDays, setTrialDays] = useState(initialData?.trialDays ?? 7);
  // The hero states the trial length only once it is the live figure.
  const [trialLoaded, setTrialLoaded] = useState(initialData?.trialDays != null);
  const [stats, setStats] = useState<PublicStats | null>(initialData?.stats ?? null);

  useEffect(() => {
    const base = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
    const url = (p: string) =>
      (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1')
        ? p
        : `${base}${p}`;

    fetch(url('/api/public/plans'))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j?.data) return;
        setPlans(j.data.plans ?? []);
        setFounderSlots(j.data.founder_slots_remaining ?? null);
        if (j.data.trial_days) { setTrialDays(j.data.trial_days); setTrialLoaded(true); }
      })
      .catch(() => {});

    fetch(url('/api/public/stats'))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.data) setStats(j.data);
      })
      .catch(() => {});
  }, []);

  return (
    <div
      className="relative min-h-screen"
      style={{ background: C.canvas, color: C.body }}
    >
      {/* ambient background — clipped so decorative glows never create
          horizontal document overflow. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div
          className="absolute -left-48 -top-48 h-[560px] w-[560px] rounded-full"
          style={{ background: `radial-gradient(circle, color-mix(in srgb, ${C.blueGlow} 18.04%, transparent), transparent 68%)` }}
        />
        <div
          className="absolute -right-48 top-40 h-[600px] w-[600px] rounded-full"
          style={{ background: `radial-gradient(circle, color-mix(in srgb, ${C.goldGlow} 14.12%, transparent), transparent 68%)` }}
        />
        <div
          className="absolute inset-0"
          style={{ background: 'radial-gradient(120% 90% at 50% -8%, rgb(var(--rgb-brand) / 0.08), transparent 60%)' }}
        />
      </div>

      <LandingNav />
      <PublicPullToRefresh />

      <main id="main-content">
        <Hero trialDays={trialLoaded ? trialDays : null} />
        <TrustBar stats={stats} />
        <StudioAnatomy />
        <ValueProposition />
        <AiSection />
        <PtOsSection />
        <GymSection />
        <FeatureGrid />
        <WorkflowSection />
        <SecurityStrip />
        <PricingSection plans={plans} founderSlots={founderSlots} trialDays={trialDays} />
        <FaqSection />
        <FinalCta trialDays={trialDays} />
      </main>

      <Footer />
    </div>
  );
}