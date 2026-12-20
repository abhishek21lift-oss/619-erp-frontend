import type { Metadata } from 'next';
import Link from 'next/link';
import PublicPageShell, { PageHero, PageSection, InfoCard } from '@/components/landing/PublicPage';
import FaqSection from '@/components/landing/FaqSection';
import FinalCta from '@/components/landing/FinalCta';
import { TRAINAQ_FAQ } from '@/components/landing/seo-page-faqs';
import { PRIMARY_BUTTON, SECONDARY_BUTTON, C } from '@/components/landing/tokens';
import { buildPublicPageStructuredData } from '@/lib/public-page-structured-data';
import { SITE_URL } from '@/lib/seo-routes';
import { toJsonLd } from '@/lib/schema-org';

const TITLE = 'MY PT STUDIO vs Trainaq for India PT Studios';
const DESCRIPTION =
  'Compare MY PT STUDIO with Trainaq for an Indian PT studio: each product’s publicly listed pricing, features and fit, verified from Trainaq’s own page on 18 December 2026.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
  },
  alternates: { canonical: '/compare/trainaq' },
  openGraph: {
    url: `${SITE_URL}/compare/trainaq`,
    siteName: 'MY PT STUDIO',
    title: TITLE,
    description: DESCRIPTION,
    type: 'website',
  },
};

const REVIEWED = '18 December 2026';
const TRAINAQ_URL = 'https://trainaq.com/in/pricing';

export default function TrainaqComparePage() {
  const jsonLd = toJsonLd(
    buildPublicPageStructuredData({
      route: '/compare/trainaq',
      name: 'MY PT STUDIO vs Trainaq for Indian PT studios',
      description: DESCRIPTION,
      crumbs: [
        { name: 'Home', route: '/' },
        { name: 'Compare', route: '/compare' },
        { name: 'Trainaq', route: '/compare/trainaq' },
      ],
      faq: TRAINAQ_FAQ,
      softwareOffers: [],
    }),
  );

  return (
    <PublicPageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PageHero
        eyebrow="Compare · Trainaq"
        title="MY PT STUDIO vs Trainaq for Indian PT studios"
        sub="Trainaq is an India-focused coaching platform with a free plan and paid plans in rupees plus GST. Here is what it publishes, what MY PT STUDIO does, and how to choose — based on public pages checked on 18 December 2026."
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
        note={`Competitor details checked ${REVIEWED} on trainaq.com/in/pricing. Plans and offers change — confirm the current terms there.`}
      />

      <PageSection
        id="at-a-glance"
        eyebrow="At a glance"
        title="What each platform publishes"
        sub="Two products built for coaches and studios, with different pricing structures and strengths. Compare the facts against your own workflow."
      >
        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          <InfoCard title="Trainaq — from its India pricing page">
            <ul className="space-y-2">
              <li>• Free plan: ₹0/month with 2 clients and 1 coach account.</li>
              <li>• Paid plans priced in INR plus 18% GST: Starter ₹333/month or ₹3,999/year (up to 10 active clients), Pro ₹750/month or ₹8,999/year (up to 50 active clients), Studio ₹1,667/month or ₹19,999/year (up to 200 active clients) on the cards as of {REVIEWED}. The page shows a Founder offer of 14 months for the price of 12 on yearly plans (first 100 coaches or till 31 Dec), and its FAQ lists standard monthly prices of ₹399, ₹899 and ₹1,999.</li>
              <li>• Every paid plan starts with a 7-day free trial, no card needed.</li>
              <li>• Publishes a broad coaching feature set: programme builder, diet and nutrition plans, 3D exercise demos, group classes, AI features on paid plans, Zoom/Meet integrations and a payment gateway add-on on higher plans.</li>
            </ul>
            <p className="mt-4 text-[13px]">
              Source:{' '}
              <a
                href={TRAINAQ_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-[500] underline underline-offset-4"
                style={{ color: C.blueHi }}
              >
                trainaq.com/in/pricing
              </a>
            </p>
          </InfoCard>
          <InfoCard title="MY PT STUDIO — built for the PT studio desk">
            <ul className="space-y-2">
              <li>• One client record for PAR-Q and consent, assessments, goals, programmes, nutrition, progress, attendance and payments.</li>
              <li>• UPI and cash payment recording with UPI transfer verification, dues, receipts and GST-aware invoices in rupees.</li>
              <li>• QR check-in that runs on a phone at the studio door, and WhatsApp renewal nudges, birthday wishes and check-in reminders.</li>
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
        title="Choose by how you coach and how clients pay"
        sub="There is no single best tool. These prompts help you weigh the differences for an Indian studio."
      >
        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          <InfoCard title="Trainaq may suit you if…">
            <ul className="space-y-2">
              <li>• You want a ₹0 plan to test with 2 clients before paying.</li>
              <li>• You sell online or hybrid coaching and want 3D exercise demos, group classes, Zoom/Meet integrations or a coaching website builder in the same product.</li>
              <li>• You are comfortable checking which capabilities sit in the Starter, Pro and Studio tiers and which are add-ons.</li>
            </ul>
          </InfoCard>
          <InfoCard title="MY PT STUDIO may suit you if…">
            <ul className="space-y-2">
              <li>• Your studio runs on client records, assessments and PAR-Q, in-person attendance and QR check-in.</li>
              <li>• You collect UPI and cash payments and want verification, dues, receipts and GST-aware invoices tied to the same client record.</li>
              <li>• You follow up with Indian clients on WhatsApp and want renewal nudges, birthdays and check-in reminders in one place.</li>
              <li>• You want a separate Member Login for clients and plain INR pricing shown live before you sign up.</li>
            </ul>
          </InfoCard>
        </div>
        <p className="mt-8 text-center text-[13.5px]" style={{ color: C.muted }}>
          Compare more options on the{' '}
          <Link href="/compare" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
            comparison hub
          </Link>
          , or see how{' '}
          <Link href="/pt-os" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
            PT OS
          </Link>{' '}
          fits a training studio.
        </p>
      </PageSection>

      <FaqSection
        id="trainaq-faq"
        eyebrow="Trainaq comparison FAQ"
        title="Trainaq pricing and differences, answered"
        sub="What Trainaq publishes, what its trial includes and where MY PT STUDIO is built differently."
        items={TRAINAQ_FAQ}
      />

      <FinalCta />
    </PublicPageShell>
  );
}
