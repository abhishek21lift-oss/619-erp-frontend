import type { Metadata } from 'next';
import Link from 'next/link';
import PublicPageShell, { PageHero, PageSection, InfoCard } from '@/components/landing/PublicPage';
import FaqSection from '@/components/landing/FaqSection';
import FinalCta from '@/components/landing/FinalCta';
import { GYM_SOFTWARE_INDIA_FAQ } from '@/components/landing/seo-page-faqs';
import { PRIMARY_BUTTON, SECONDARY_BUTTON, C } from '@/components/landing/tokens';
import { buildPublicPageStructuredData } from '@/lib/public-page-structured-data';
import { SITE_URL } from '@/lib/seo-routes';
import { toJsonLd } from '@/lib/schema-org';

const TITLE = 'Gym Software in India for Trainers & Studios';
const DESCRIPTION =
  'Gym & fitness studio software in India — client management, training, QR check-in, UPI & cash payments, GST invoices and WhatsApp reminders in one place.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
  },
  alternates: { canonical: '/gym-software-india' },
  openGraph: {
    url: `${SITE_URL}/gym-software-india`,
    siteName: 'MY PT STUDIO',
    title: TITLE,
    description: DESCRIPTION,
    type: 'website',
  },
};

const FEATURES = [
  {
    title: 'Client records & onboarding',
    body: 'One profile per client: contact details, PAR-Q and consent, goals, assessments, measurements, notes and full history from the first session.',
  },
  {
    title: 'Training & nutrition',
    body: 'Programme builder, templates, exercise library with cues, nutrition plans and progress tracking. AI drafts workouts and diet plans; you review and edit before a client sees them.',
  },
  {
    title: 'Attendance & QR check-in',
    body: 'Mobile-first QR check-in that runs on a phone at the studio door, with attendance and sessions tracked against the client — no desktop terminal required.',
  },
  {
    title: 'Payments & invoices',
    body: 'Record UPI and cash payments in rupees, verify a UPI transfer before marking it paid, and track dues, invoices and package balances in one ledger.',
  },
  {
    title: 'Renewals & retention',
    body: 'See whose package is running out before they lapse. Renewals are flagged early, with retention signals for clients who may be drifting away.',
  },
  {
    title: 'WhatsApp & client portal',
    body: 'Renewal nudges, birthday wishes and check-in reminders on WhatsApp — plus a Member Login where each client sees only their own training, attendance and payments.',
  },
];

export default function GymSoftwareIndiaPage() {
  const jsonLd = toJsonLd(
    buildPublicPageStructuredData({
      route: '/gym-software-india',
      name: 'Gym & Fitness Studio Software in India',
      description: DESCRIPTION,
      crumbs: [
        { name: 'Home', route: '/' },
        { name: 'Gym software India', route: '/gym-software-india' },
      ],
      faq: GYM_SOFTWARE_INDIA_FAQ,
      softwareOffers: [],
    }),
  );

  return (
    <PublicPageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PageHero
        eyebrow="Gym & fitness studio software for India"
        title="Gym software in India, built around personal training"
        sub="MY PT STUDIO is gym and fitness studio software for Indian personal trainers and small studios: client management, programmes, QR check-in, UPI and cash payments, GST-aware invoices, WhatsApp reminders and renewals in one workspace."
        actions={
          <>
            <Link href="/start-free" className={`${PRIMARY_BUTTON} h-[44px] w-auto max-sm:w-full px-7 text-[17px]`}>
              Start free
            </Link>
            <Link href="/pricing" className={`${SECONDARY_BUTTON} h-[44px] w-auto max-sm:w-full px-7 text-[17px]`}>
              See pricing in INR
            </Link>
          </>
        }
        note="Web-based · 7-day free trial after approval · No card required"
      />

      <PageSection
        id="what-it-does"
        eyebrow="What it handles"
        title="One workspace for the gym desk and the training floor"
        sub="The same client record feeds training, attendance and money — so the trainer and the desk never work from different versions of the truth."
      >
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <InfoCard key={f.title} title={f.title}>
              {f.body}
            </InfoCard>
          ))}
        </div>
      </PageSection>

      <PageSection
        id="built-for-india"
        alt
        eyebrow="Built for India"
        title="Made for how Indian studios actually get paid and follow up"
        sub="Software only lasts if it matches the way clients pay and reply in India. Those two things drive the design."
      >
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <InfoCard title="INR pricing">
            Plans are priced in Indian rupees and shown live on the pricing page, including any active founder offer. No USD conversion to work out.
          </InfoCard>
          <InfoCard title="UPI & cash first">
            Clients pay studios by UPI or cash. Record both, verify UPI transfers before marking them paid, and keep dues and invoices in the same ledger.
          </InfoCard>
          <InfoCard title="GST-ready invoices">
            Configure your GST percentage in UPI settings so receipts show the tax breakdown, with invoices and dues tied to the client.
          </InfoCard>
          <InfoCard title="WhatsApp & QR">
            Follow-ups go out on WhatsApp where Indian clients reply, and QR check-in runs on a staff phone at the studio door.
          </InfoCard>
        </div>
      </PageSection>

      <PageSection
        id="who-it-fits"
        eyebrow="Honest fit"
        title="Who MY PT STUDIO is right for"
        sub="We would rather you pick the right tool than discover a missing module after migrating."
      >
        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          <InfoCard title="A strong fit if you…">
            <ul className="space-y-2">
              <li>• Run personal training, small-group coaching or online coaching and manage clients yourself.</li>
              <li>• Need assessments, PAR-Q, programmes, progress and payments on one client record.</li>
              <li>• Collect UPI and cash and want dues, invoices and renewals in one place.</li>
              <li>• Follow up with clients on WhatsApp and want the studio desk to work from a phone.</li>
            </ul>
          </InfoCard>
          <InfoCard title="Not the right fit for…">
            <ul className="space-y-2">
              <li>• Retail billing or supplement inventory — MY PT STUDIO deliberately has no inventory or POS module. Keep a retail till for that.</li>
              <li>• An enterprise with departments, payroll or procurement needs. This is software for trainers and small studios, not an ERP.</li>
            </ul>
          </InfoCard>
        </div>
        <p className="mt-8 text-center text-[13.5px]" style={{ color: C.muted }}>
          See how the studio workflow fits together on{' '}
          <Link href="/pt-os" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
            PT OS
          </Link>
          , check{' '}
          <Link href="/compare" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
            comparisons with other platforms
          </Link>{' '}
          or view{' '}
          <Link href="/pricing" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
            live pricing
          </Link>
          .
        </p>
      </PageSection>

      <FaqSection
        id="faq"
        eyebrow="Gym software FAQ"
        title="Questions Indian studio owners ask"
        sub="What MY PT STUDIO does, who it fits and how it handles UPI, GST and WhatsApp."
        items={GYM_SOFTWARE_INDIA_FAQ}
      />

      <FinalCta />
    </PublicPageShell>
  );
}
