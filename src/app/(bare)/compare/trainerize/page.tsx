import type { Metadata } from 'next';
import Link from 'next/link';
import PublicPageShell, { PageHero, PageSection, InfoCard } from '@/components/landing/PublicPage';
import FaqSection from '@/components/landing/FaqSection';
import FinalCta from '@/components/landing/FinalCta';
import { TRAINERIZE_FAQ } from '@/components/landing/seo-page-faqs';
import { PRIMARY_BUTTON, SECONDARY_BUTTON, C } from '@/components/landing/tokens';
import { buildPublicPageStructuredData } from '@/lib/public-page-structured-data';
import { SITE_URL } from '@/lib/seo-routes';
import { toJsonLd } from '@/lib/schema-org';

const TITLE = 'MY PT STUDIO vs Trainerize for Indian PT Studios';
const DESCRIPTION =
  'Compare MY PT STUDIO with ABC Trainerize for an Indian PT studio: Trainerize’s USD pricing, add-ons and fit against MY PT STUDIO’s INR pricing and India-focused workflow, checked 18 December 2026.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
  },
  alternates: { canonical: '/compare/trainerize' },
  openGraph: {
    url: `${SITE_URL}/compare/trainerize`,
    siteName: 'MY PT STUDIO',
    title: TITLE,
    description: DESCRIPTION,
    type: 'website',
  },
};

const REVIEWED = '18 December 2026';
const TRAINERIZE_URL = 'https://www.trainerize.com/pricing/';

export default function TrainerizeComparePage() {
  const jsonLd = toJsonLd(
    buildPublicPageStructuredData({
      route: '/compare/trainerize',
      name: 'MY PT STUDIO vs ABC Trainerize for Indian PT studios',
      description: DESCRIPTION,
      crumbs: [
        { name: 'Home', route: '/' },
        { name: 'Compare', route: '/compare' },
        { name: 'Trainerize', route: '/compare/trainerize' },
      ],
      faq: TRAINERIZE_FAQ,
      softwareOffers: [],
    }),
  );

  return (
    <PublicPageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PageHero
        eyebrow="Compare · Trainerize"
        title="MY PT STUDIO vs Trainerize for Indian PT studios"
        sub="ABC Trainerize is a global coaching platform priced in USD with a free 1-client plan and add-ons. Here is what it publishes, what MY PT STUDIO does, and how to choose — based on public pages checked on 18 December 2026."
        actions={
          <>
            <Link href="/start-free" className={`${PRIMARY_BUTTON} h-[44px] w-auto max-sm:w-full px-7 text-[17px]`}>
              Start free
            </Link>
            <Link href="/pricing" className={`${SECONDARY_BUTTON} h-[44px] w-auto max-sm:w-full px-7 text-[17px]`}>
              See our live pricing
            </Link>
          </>
        }
        note={`Competitor details checked ${REVIEWED} on trainerize.com/pricing. Plans, USD prices and add-ons change — confirm the current terms there.`}
      />

      <PageSection
        id="at-a-glance"
        eyebrow="At a glance"
        title="Global USD coaching platform vs an India-first studio workspace"
        sub="Both cover client tracking and programme delivery. The practical differences show up in currency, tax, payments and the daily Indian studio workflow."
      >
        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          <InfoCard title="ABC Trainerize — from its pricing page">
            <ul className="space-y-2">
              <li>• Free plan for 1 client, with the mobile app, workout programmes, basic meal and macro tracking and in-app messaging.</li>
              <li>• Pricing cards show Grow at $9/month (2 client seats) and Pro at $23/month (5 client seats), scaling with client seats; its pricing FAQ quotes $10 and $25 a month and says annual billing saves 10%. All prices are in USD and subject to applicable taxes.</li>
              <li>• Several capabilities are paid add-ons, such as Advanced Nutrition Coaching, Video Coaching, Stripe Integrated Payments and a Pro custom branded app.</li>
              <li>• Publishes a global coaching feature set with iOS/Android client apps and optional branded apps; its free trial is risk-free with no card required.</li>
            </ul>
            <p className="mt-4 text-[13px]">
              Source:{' '}
              <a
                href={TRAINERIZE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-[500] underline underline-offset-4"
                style={{ color: C.blueHi }}
              >
                trainerize.com/pricing
              </a>
            </p>
          </InfoCard>
          <InfoCard title="MY PT STUDIO — priced and built for India">
            <ul className="space-y-2">
              <li>• One client record for PAR-Q and consent, assessments, goals, programmes, nutrition, progress, attendance and payments.</li>
              <li>• UPI and cash payment recording with UPI transfer verification, dues, receipts and GST-aware invoices in rupees.</li>
              <li>• QR check-in on a phone at the studio door, plus WhatsApp renewal nudges, birthday wishes and check-in reminders where Indian clients reply.</li>
              <li>• AI drafts workouts and diet plans for the trainer to review and edit before a client sees them.</li>
              <li>• Client Member Login showing each client only their own membership, payments, attendance and progress.</li>
              <li>• Live INR pricing on the <Link href="/pricing" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>pricing page</Link> and a 7-day free trial starting the day your studio is approved, with no card required to apply.</li>
            </ul>
          </InfoCard>
        </div>
      </PageSection>

      <PageSection
        id="fit"
        alt
        eyebrow="Which fits you"
        title="Choose by where your clients are and how they pay"
        sub="If your business spans currencies and countries, a global platform may fit. If your studio runs on rupees, UPI and WhatsApp, compare the day-to-day workflow."
      >
        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          <InfoCard title="Trainerize may suit you if…">
            <ul className="space-y-2">
              <li>• You coach clients internationally and want USD pricing, a free 1-client plan and mobile apps for iOS and Android.</li>
              <li>• You need add-ons such as nutrition coaching, video coaching or Stripe payments, and you have checked their USD cost on top of the plan.</li>
              <li>• You are comfortable working out applicable taxes and forex charges on a USD subscription.</li>
            </ul>
          </InfoCard>
          <InfoCard title="MY PT STUDIO may suit you if…">
            <ul className="space-y-2">
              <li>• Most of your clients are in India and pay by UPI or cash, and you want those payments recorded and verified against the client record.</li>
              <li>• You need GST-aware invoices for client payments and plain INR plans shown live before you sign up.</li>
              <li>• Your studio runs in person with QR check-in at the door, assessments and PAR-Q, and follow-ups on WhatsApp.</li>
              <li>• You want a practical workspace rather than buying a global app stack add-on by add-on.</li>
            </ul>
          </InfoCard>
        </div>
        <p className="mt-8 text-center text-[13.5px]" style={{ color: C.muted }}>
          Compare more options on the{' '}
          <Link href="/compare" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
            comparison hub
          </Link>
          , or see our{' '}
          <Link href="/pricing" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
            live INR pricing
          </Link>
          .
        </p>
      </PageSection>

      <FaqSection
        id="trainerize-faq"
        eyebrow="Trainerize comparison FAQ"
        title="Trainerize pricing and differences, answered"
        sub="What Trainerize publishes in USD, how taxes work and where MY PT STUDIO is built differently for India."
        items={TRAINERIZE_FAQ}
      />

      <FinalCta />
    </PublicPageShell>
  );
}
