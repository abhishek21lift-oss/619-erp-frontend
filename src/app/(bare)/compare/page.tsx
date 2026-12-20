import type { Metadata } from 'next';
import Link from 'next/link';
import PublicPageShell, { PageHero, PageSection, InfoCard } from '@/components/landing/PublicPage';
import FaqSection from '@/components/landing/FaqSection';
import FinalCta from '@/components/landing/FinalCta';
import { COMPARE_FAQ } from '@/components/landing/seo-page-faqs';
import { PRIMARY_BUTTON, SECONDARY_BUTTON, C } from '@/components/landing/tokens';
import { buildPublicPageStructuredData } from '@/lib/public-page-structured-data';
import { SITE_URL } from '@/lib/seo-routes';
import { toJsonLd } from '@/lib/schema-org';

const TITLE = 'Compare PT Studio & Gym Software for India';
const DESCRIPTION =
  'Date-stamped comparisons of MY PT STUDIO with Trainaq, CoachFit and Trainerize using each provider’s public pricing and product pages — check every figure yourself.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
  },
  alternates: { canonical: '/compare' },
  openGraph: {
    url: `${SITE_URL}/compare`,
    siteName: 'MY PT STUDIO',
    title: TITLE,
    description: DESCRIPTION,
    type: 'website',
  },
};

const COMPARISONS = [
  {
    name: 'Trainaq',
    href: '/compare/trainaq',
    summary:
      'India-focused coaching platform with a free plan for 2 clients and paid plans in INR plus GST, a broad coaching feature set and a 7-day trial.',
  },
  {
    name: 'CoachFit',
    href: '/compare/coachfit',
    summary:
      'Gym management software for Indian gyms at one per-gym price, with add-ons for extra branches and WhatsApp messages, and a 5-day free trial.',
  },
  {
    name: 'Trainerize',
    href: '/compare/trainerize',
    summary:
      'Global coaching platform priced in USD with a free 1-client plan, seat-based paid plans, 10% annual saving and several paid add-ons.',
  },
] as const;

export default function ComparePage() {
  const jsonLd = toJsonLd(
    buildPublicPageStructuredData({
      route: '/compare',
      name: 'Compare gym and personal trainer software for India',
      description: DESCRIPTION,
      crumbs: [
        { name: 'Home', route: '/' },
        { name: 'Compare', route: '/compare' },
      ],
      faq: COMPARE_FAQ,
      softwareOffers: [],
    }),
  );

  return (
    <PublicPageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PageHero
        eyebrow="Compare"
        title="Compare PT studio software, honestly"
        sub="Three date-stamped comparisons built from each provider’s own public pricing and product pages. MY PT STUDIO is our own product, so every competitor link is included for you to check the details yourself."
        actions={
          <>
            <Link href="/pricing" className={`${PRIMARY_BUTTON} h-[44px] w-auto max-sm:w-full px-7 text-[17px]`}>
              See our live pricing
            </Link>
            <Link href="/start-free" className={`${SECONDARY_BUTTON} h-[44px] w-auto max-sm:w-full px-7 text-[17px]`}>
              Start free
            </Link>
          </>
        }
        note="Facts on these comparison pages were checked on 18 December 2026. Providers change plans and prices — confirm on their site before deciding."
      />

      <PageSection
        id="comparisons"
        eyebrow="Comparisons"
        title="Pick the comparison that matches your shortlist"
        sub="Each page lists what the provider publishes, what MY PT STUDIO does, and how to choose between them — without ratings, reviews or disparaging claims."
      >
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {COMPARISONS.map((c) => (
            <InfoCard key={c.name} title={`MY PT STUDIO vs ${c.name}`}>
              <p>{c.summary}</p>
              <p className="mt-4">
                <Link
                  href={c.href}
                  className="font-[500] underline underline-offset-4"
                  style={{ color: C.blueHi }}
                >
                  Read the {c.name} comparison
                </Link>
              </p>
            </InfoCard>
          ))}
        </div>
      </PageSection>

      <PageSection
        id="method"
        alt
        eyebrow="How we compare"
        title="Dated facts, source links, no invented proof"
        sub="A comparison is only useful if you can verify it. Here is the approach every page follows."
      >
        <div className="mt-12 grid gap-4 sm:grid-cols-2">
          <InfoCard title="Public pages, checked on the date shown">
            Every competitor detail comes from the provider’s own public pricing or product page, with the date we checked it. We link the source page on each comparison so you can confirm the latest price, plan limit and tax treatment.
          </InfoCard>
          <InfoCard title="Our own product is described plainly">
            We list what MY PT STUDIO includes from the product itself — INR pricing, UPI and cash payment tracking, GST-aware invoices, WhatsApp reminders, QR check-in, PAR-Q and assessments, AI drafts reviewed by the trainer, and a member login. No ratings, no customer logos, no testimonials we cannot substantiate.
          </InfoCard>
          <InfoCard title="Pricing is never copied as ours">
            Our plans are shown live from the public plan catalogue on the{' '}
            <Link href="/pricing" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
              pricing page
            </Link>
            . If the catalogue cannot load, the page says so rather than showing a stale price.
          </InfoCard>
          <InfoCard title="Fit over features">
            Software choice depends on how your studio collects money, how many clients you manage, whether you follow up on WhatsApp and whether staff or branches need access. Each comparison says who each tool may suit so you can shortlist for your own workflow.
          </InfoCard>
        </div>
      </PageSection>

      <FaqSection
        id="compare-faq"
        eyebrow="Comparison FAQ"
        title="How these comparisons work"
        sub="What the dates mean, why competitor prices move and what these pages do not claim."
        items={COMPARE_FAQ}
      />

      <FinalCta />
    </PublicPageShell>
  );
}
