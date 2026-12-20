import type { Metadata } from 'next';
import Link from 'next/link';
import PublicPageShell, { PageHero, PageSection, InfoCard } from '@/components/landing/PublicPage';
import PricingSection from '@/components/landing/PricingSection';
import FaqSection from '@/components/landing/FaqSection';
import FinalCta from '@/components/landing/FinalCta';
import { PRICING_FAQ } from '@/components/landing/seo-page-faqs';
import { PRIMARY_BUTTON, SECONDARY_BUTTON, C } from '@/components/landing/tokens';
import { buildPlanOffers } from '@/lib/home-structured-data';
import { getPublicLandingData } from '@/lib/public-landing';
import { buildPublicPageStructuredData } from '@/lib/public-page-structured-data';
import { SITE_URL, canonicalUrl } from '@/lib/seo-routes';
import { toJsonLd } from '@/lib/schema-org';

export const metadata: Metadata = {
  title: 'Pricing — Gym & Personal Trainer Software',
  description:
    'MY PT STUDIO pricing in INR for gyms and personal trainers in India. Live plans, a 7-day free trial after approval and no card required — clients, training, payments and WhatsApp in one place.',
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
  },
  alternates: { canonical: '/pricing' },
  openGraph: {
    url: `${SITE_URL}/pricing`,
    siteName: 'MY PT STUDIO',
    title: 'Pricing — Gym & Personal Trainer Software',
    description:
      'MY PT STUDIO pricing in INR for gyms and personal trainers in India. Live plans, a 7-day free trial after approval and no card required.',
    type: 'website',
  },
};

const DESCRIPTION =
  'MY PT STUDIO pricing in INR for gyms and personal trainers in India. Live plans, a 7-day free trial after approval and no card required.';

export default async function PricingPage() {
  const data = await getPublicLandingData();
  const plans = data?.plans ?? [];
  const trialDays = data?.trialDays ?? 7;

  const jsonLd = toJsonLd(
    buildPublicPageStructuredData({
      route: '/pricing',
      name: 'Pricing — Gym & Personal Trainer Software in India',
      description: DESCRIPTION,
      crumbs: [
        { name: 'Home', route: '/' },
        { name: 'Pricing', route: '/pricing' },
      ],
      faq: PRICING_FAQ,
      // Live plans, offer URL on this page. Empty plans means no offers key.
      softwareOffers: buildPlanOffers(plans, canonicalUrl('/pricing')),
    }),
  );

  return (
    <PublicPageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PageHero
        eyebrow="Pricing"
        title="Pricing for gym & personal trainer software in India"
        sub="Every plan is billed in Indian rupees (INR) and shown live from the same catalogue checkout uses. Start with a 7-day free trial — no card required, and your trial begins once our team approves your studio."
        actions={
          <>
            <Link href="/start-free" className={`${PRIMARY_BUTTON} h-[44px] w-auto max-sm:w-full px-7 text-[17px]`}>
              Start free
            </Link>
            <Link href="/pt-os" className={`${SECONDARY_BUTTON} h-[44px] w-auto max-sm:w-full px-7 text-[17px]`}>
              See what PT OS includes
            </Link>
          </>
        }
        note="Live plan prices and any active launch offer are shown below."
      />

      <PageSection
        id="billing"
        eyebrow="Indian billing"
        title="Pricing in rupees, built for how Indian studios collect"
        sub="The plans cover the whole PT studio workspace — not just a workout builder. Here is how billing and payments work in day-to-day use."
      >
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <InfoCard title="Live INR plans">
            Prices are listed in Indian rupees and read live from the public plan catalogue, including the active founder offer while places remain.
          </InfoCard>
          <InfoCard title="UPI & cash payments">
            Record UPI transfers and cash for your clients, verify a UPI transfer before marking it paid, and see dues and collections in one place.
          </InfoCard>
          <InfoCard title="GST-aware invoices">
            Set your GST rate in UPI settings so receipts show the tax breakdown. Your MY PT STUDIO subscription invoice carries its own GST details.
          </InfoCard>
          <InfoCard title="7-day trial, then choose">
            Every plan starts with a 7-day free trial from the day your studio application is approved. No card is required to apply.
          </InfoCard>
        </div>
      </PageSection>

      <PricingSection
        plans={plans}
        founderSlots={data?.founderSlots ?? null}
        trialDays={trialDays}
      />

      <PageSection
        id="included"
        eyebrow="What every plan runs"
        title="The software behind the subscription"
        sub="Client records, programmes, assessments, progress, payments, invoices and follow-ups live on one client record — so the plan you pick covers the operations your studio actually uses."
      >
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <InfoCard title="Client management">
            Profiles, PAR-Q and consent, goals, assessments, measurements, notes, attendance and payment history on one record.
          </InfoCard>
          <InfoCard title="Training & nutrition">
            Programme builder, templates, exercise library with cues, nutrition plans and progress tracking — with AI drafts the trainer reviews and edits.
          </InfoCard>
          <InfoCard title="Payments & billing">
            Packages, UPI and cash payment recording, verification, dues, receipts and invoices in rupees.
          </InfoCard>
          <InfoCard title="Engagement">
            WhatsApp renewal nudges, birthday wishes and check-in reminders, plus campaigns and offers you can measure.
          </InfoCard>
          <InfoCard title="Member portal">
            Every client gets their own Member Login to see their own membership, payments, attendance and progress — never another client’s.
          </InfoCard>
          <InfoCard title="Trust & security">
            Every request is scoped to your studio. Sign-in supports two-factor codes and passkeys, and resetting a password signs out other devices.
          </InfoCard>
        </div>
        <p className="mt-8 text-center text-[13.5px]" style={{ color: C.muted }}>
          Want the longer walkthrough? Read{' '}
          <Link href="/pt-os" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
            how PT OS works
          </Link>{' '}
          or{' '}
          <Link href="/gym-software-india" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
            gym software in India
          </Link>
          .
        </p>
      </PageSection>

      <FaqSection
        id="pricing-faq"
        eyebrow="Pricing FAQ"
        title="Pricing questions, answered"
        sub="Straight answers about billing in India, the free trial and what is included."
        items={PRICING_FAQ}
      />

      <FinalCta trialDays={trialDays} />
    </PublicPageShell>
  );
}
