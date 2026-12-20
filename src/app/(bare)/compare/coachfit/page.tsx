import type { Metadata } from 'next';
import Link from 'next/link';
import PublicPageShell, { PageHero, PageSection, InfoCard } from '@/components/landing/PublicPage';
import FaqSection from '@/components/landing/FaqSection';
import FinalCta from '@/components/landing/FinalCta';
import { COACHFIT_FAQ } from '@/components/landing/seo-page-faqs';
import { PRIMARY_BUTTON, SECONDARY_BUTTON, C } from '@/components/landing/tokens';
import { buildPublicPageStructuredData } from '@/lib/public-page-structured-data';
import { SITE_URL } from '@/lib/seo-routes';
import { toJsonLd } from '@/lib/schema-org';

const TITLE = 'MY PT STUDIO vs CoachFit for Indian PT Studios';
const DESCRIPTION =
  'Compare MY PT STUDIO with CoachFit for an Indian gym or PT studio: each product’s publicly listed pricing, features and fit, checked from CoachFit’s own pricing page on 18 December 2026.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
  },
  alternates: { canonical: '/compare/coachfit' },
  openGraph: {
    url: `${SITE_URL}/compare/coachfit`,
    siteName: 'MY PT STUDIO',
    title: TITLE,
    description: DESCRIPTION,
    type: 'website',
  },
};

const REVIEWED = '18 December 2026';
const COACHFIT_URL = 'https://www.coachfit.in/pricing';

export default function CoachFitComparePage() {
  const jsonLd = toJsonLd(
    buildPublicPageStructuredData({
      route: '/compare/coachfit',
      name: 'MY PT STUDIO vs CoachFit for Indian gyms and PT studios',
      description: DESCRIPTION,
      crumbs: [
        { name: 'Home', route: '/' },
        { name: 'Compare', route: '/compare' },
        { name: 'CoachFit', route: '/compare/coachfit' },
      ],
      faq: COACHFIT_FAQ,
      softwareOffers: [],
    }),
  );

  return (
    <PublicPageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PageHero
        eyebrow="Compare · CoachFit"
        title="MY PT STUDIO vs CoachFit for Indian gyms"
        sub="CoachFit is gym management software for Indian gyms with one per-gym price and add-ons for branches and WhatsApp messages. Here is what it publishes, what MY PT STUDIO does, and how to choose — based on public pages checked on 18 December 2026."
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
        note={`Competitor details checked ${REVIEWED} on coachfit.in/pricing. Plans and add-on rates change — confirm the current terms there.`}
      />

      <PageSection
        id="at-a-glance"
        eyebrow="At a glance"
        title="One is built around the gym desk; one around the trainer’s client record"
        sub="Both handle Indian payments and WhatsApp, but the centre of the product is different. Match it to who runs your studio day to day."
      >
        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          <InfoCard title="CoachFit — from its pricing page">
            <ul className="space-y-2">
              <li>• One price for one gym: ₹299/month or ₹2,999/year, with unlimited members and unlimited staff.</li>
              <li>• Extra branches are listed at ₹199/month or ₹1,999/year per branch.</li>
              <li>• Automated WhatsApp messages are billed from prepaid credit rather than included flat.</li>
              <li>• Public pricing page lists a 5-day free trial with no card required, and a gym-management feature set: memberships, leads and enquiries, reception kiosk, UPI collection, biometric attendance, staff and payroll, multiple branches, member and trainer apps.</li>
            </ul>
            <p className="mt-4 text-[13px]">
              Source:{' '}
              <a
                href={COACHFIT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-[500] underline underline-offset-4"
                style={{ color: C.blueHi }}
              >
                coachfit.in/pricing
              </a>
            </p>
          </InfoCard>
          <InfoCard title="MY PT STUDIO — built for personal-training studios">
            <ul className="space-y-2">
              <li>• One client record for PAR-Q and consent, assessments, goals, programmes, nutrition, progress, attendance and payments.</li>
              <li>• Programme builder, exercise library with cues, nutrition plans and AI drafts the trainer reviews and edits before a client sees them.</li>
              <li>• UPI and cash payment recording with UPI transfer verification, dues, receipts and GST-aware invoices in rupees.</li>
              <li>• QR check-in on a phone at the studio door, plus WhatsApp renewal nudges, birthday wishes and check-in reminders.</li>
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
        title="Choose by the work that fills your day"
        sub="A front-desk-led gym and a PT-led studio need different software. Here is an honest split."
      >
        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          <InfoCard title="CoachFit may suit you if…">
            <ul className="space-y-2">
              <li>• You run a front-desk-led gym with walk-ins, membership renewals, biometric turnstiles and staff payroll.</li>
              <li>• You want one flat price for unlimited members and staff, and paid branch add-ons for multiple locations.</li>
              <li>• You prefer a 5-day trial and can top up WhatsApp message credit separately.</li>
            </ul>
          </InfoCard>
          <InfoCard title="MY PT STUDIO may suit you if…">
            <ul className="space-y-2">
              <li>• Your business is personal training, small-group coaching or a boutique PT studio rather than a high-volume gym floor.</li>
              <li>• You need assessments, PAR-Q and consent, training and nutrition plans, progress tracking and client check-ins on the same record as payments.</li>
              <li>• You collect UPI and cash and want verification, dues, invoices and GST-aware receipts without a separate ledger.</li>
              <li>• You do not need retail POS or supplement inventory — MY PT STUDIO deliberately leaves those out, and a gym that needs them may be better served by gym-management software.</li>
            </ul>
          </InfoCard>
        </div>
        <p className="mt-8 text-center text-[13.5px]" style={{ color: C.muted }}>
          Compare more options on the{' '}
          <Link href="/compare" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
            comparison hub
          </Link>
          , or read about{' '}
          <Link href="/gym-software-india" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
            gym software in India
          </Link>
          .
        </p>
      </PageSection>

      <FaqSection
        id="coachfit-faq"
        eyebrow="CoachFit comparison FAQ"
        title="CoachFit pricing and differences, answered"
        sub="What CoachFit publishes, who its flat per-gym pricing is aimed at and where MY PT STUDIO is built differently."
        items={COACHFIT_FAQ}
      />

      <FinalCta />
    </PublicPageShell>
  );
}
