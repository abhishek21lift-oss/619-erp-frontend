import type { Metadata } from 'next';
import Link from 'next/link';
import PublicPageShell, { PageHero, PageSection, InfoCard } from '@/components/landing/PublicPage';
import FinalCta from '@/components/landing/FinalCta';
import { C } from '@/components/landing/tokens';
import { buildPublicPageStructuredData } from '@/lib/public-page-structured-data';
import { SITE_URL } from '@/lib/seo-routes';
import { toJsonLd } from '@/lib/schema-org';

const TITLE = 'Terms of Use — MY PT STUDIO';
const DESCRIPTION =
  'Plain-language terms of use for MY PT STUDIO: studio accounts, the 7-day trial, INR plans and GST, acceptable use, AI drafts, coaching responsibility and account closure.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
  },
  alternates: { canonical: '/terms' },
  openGraph: {
    url: `${SITE_URL}/terms`,
    siteName: 'MY PT STUDIO',
    title: TITLE,
    description: DESCRIPTION,
    type: 'website',
  },
};

const EFFECTIVE_DATE = '18 December 2026';

export default function TermsPage() {
  const jsonLd = toJsonLd(
    buildPublicPageStructuredData({
      route: '/terms',
      name: 'Terms of Use — MY PT STUDIO',
      description: DESCRIPTION,
      crumbs: [
        { name: 'Home', route: '/' },
        { name: 'Terms', route: '/terms' },
      ],
    }),
  );

  return (
    <PublicPageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PageHero
        eyebrow="Terms"
        title="Terms of use in plain language"
        sub="What MY PT STUDIO provides, how accounts and trials work, what we expect when you use the workspace and where responsibility sits between your studio and us."
        note={`Effective ${EFFECTIVE_DATE} · Plain-language summary pending formal legal review · Questions: support@myptstudio.com`}
      />

      <PageSection
        id="service"
        align="left"
        eyebrow="The service"
        title="What MY PT STUDIO is"
      >
        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <InfoCard title="A workspace for trainers and studios">
            MY PT STUDIO is a web-based business management platform for personal trainers, PT-led gyms and small studios. It brings client records, assessments, programmes, nutrition, progress, attendance, payments, invoices and follow-ups together — with a separate Member Login for clients to see their own record.
          </InfoCard>
          <InfoCard title="What it is not">
            It is not a medical service, a retail point-of-sale, a supplement inventory system, a payroll suite or an emergency service. It does not replace a qualified professional’s judgement about exercise, nutrition or health.
          </InfoCard>
        </div>
      </PageSection>

      <PageSection
        id="accounts"
        alt
        align="left"
        eyebrow="Accounts and trial"
        title="Applying, approval and the free trial"
      >
        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <InfoCard title="Accurate details and account security">
            Give accurate details when you create a studio, keep your sign-in credentials private and use two-factor codes or passkeys where available. The studio owner is responsible for who on the team has access and for telling us promptly if an account is compromised.
          </InfoCard>
          <InfoCard title="Every new studio is reviewed">
            Creating an account puts your application in a review queue. A person reviews every new studio before it opens. We may decline or suspend an application or account if it appears fraudulent, abusive, unlawful or a security risk.
          </InfoCard>
          <InfoCard title="Free trial">
            The free trial lasts 7 days — or the length shown live on the pricing page — and starts on the day our team approves your studio, not when you submit the form. No card is required to apply. Nothing is charged during the trial.
          </InfoCard>
          <InfoCard title="After the trial">
            You choose a plan from the live catalogue on the{' '}
            <Link href="/pricing" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
              pricing page
            </Link>
            . Plans differ by billing period and active-client limit, and features are listed with each plan. If the plan catalogue cannot load, no price or limit is shown rather than a stale guess.
          </InfoCard>
        </div>
      </PageSection>

      <PageSection
        id="billing"
        align="left"
        eyebrow="Plans and billing"
        title="INR pricing, GST and your own client payments"
      >
        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <InfoCard title="Subscription pricing in rupees">
            MY PT STUDIO plans are priced in Indian rupees (INR) and shown live on the pricing page, including any active launch or founder offer while it lasts. Your subscription invoice shows the plan and applicable tax details as recorded in the billing settings. The formal legal version will add complete billing, renewal, cancellation and refund clauses after legal review.
          </InfoCard>
          <InfoCard title="Your studio’s payments and tax invoices">
            Your studio decides what it charges its clients and how it collects payment. You are responsible for the accuracy of UPI, cash, package, dues and tax records you enter, for the GST rate you set in UPI settings, and for the invoices or receipts you issue to your clients.
          </InfoCard>
          <InfoCard title="Use of AI drafts">
            AI features produce draft workouts, diet plans, messages or insights from the context in the workspace. Outputs can be incomplete or wrong and must be reviewed and edited by your trainer before a client sees them. AI output is not medical advice.
          </InfoCard>
          <InfoCard title="Trial and plan limits">
            Plans include limits such as active clients and billing period. Please keep to your plan’s limits; using features beyond your plan or sharing access outside your studio may lead us to ask you to upgrade or suspend the account. Billing questions: support@myptstudio.com.
          </InfoCard>
        </div>
      </PageSection>

      <PageSection
        id="acceptable-use"
        alt
        align="left"
        eyebrow="Acceptable use"
        title="How the workspace must be used"
      >
        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <InfoCard title="Do not misuse the service">
            Do not use MY PT STUDIO for unlawful, harmful or infringing activity, attempt to access another studio’s data, bypass authentication or rate limits, scrape or overload the service, upload malware, or resell access without written permission.
          </InfoCard>
          <InfoCard title="Only enter data you have the right to enter">
            Make sure you have the necessary consent and authority to store client details, PAR-Q responses, health information, photos, payment records and any message content you send through the workspace. Do not enter data you have no right to hold.
          </InfoCard>
        </div>
      </PageSection>

      <PageSection
        id="coaching-responsibility"
        align="left"
        eyebrow="Coaching and health"
        title="Your studio remains responsible for its clients"
      >
        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <InfoCard title="Professional judgement stays with your trainer">
            Your studio is responsible for screening clients, reviewing PAR-Q and consent, deciding whether an exercise or nutrition plan is appropriate, supervising sessions and following up on health concerns. AI drafts and template plans are tools for your trainer, not a substitute for professional judgement.
          </InfoCard>
          <InfoCard title="Not for emergencies">
            The workspace and its messaging tools are not monitored for emergencies. Do not rely on them for urgent medical help; direct clients to appropriate local emergency services and qualified health professionals.
          </InfoCard>
        </div>
      </PageSection>

      <PageSection
        id="data-and-ending"
        alt
        align="left"
        eyebrow="Data, availability and ending use"
        title="Your data, the service’s availability and closing your account"
      >
        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <InfoCard title="Your data and privacy">
            Your studio keeps ownership of the records it enters. You give us permission to host and process that data only as needed to run the features you use, as described in the{' '}
            <Link href="/privacy" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
              privacy notice
            </Link>
            . Each client Member Login is limited to that client’s own record.
          </InfoCard>
          <InfoCard title="Availability and changes">
            We work to keep the platform available and secure, and may run maintenance, fix bugs or change features. We do not promise uninterrupted availability on this page, and the formal legal terms will state the availability commitment after review.
          </InfoCard>
          <InfoCard title="Ending use">
            You can stop using the workspace and ask to close your studio account by emailing support@myptstudio.com from the account email. We may suspend or end access if these terms are breached, if required by law or to protect the service and its users.
          </InfoCard>
          <InfoCard title="Liability and governing law (pending review)">
            No legal entity name, address, GSTIN or governing jurisdiction is invented here. Those formal details, together with complete liability and dispute-resolution terms, will be published in the legally reviewed version of these terms after legal review.
          </InfoCard>
        </div>
        <p className="mt-6 text-[13.5px] leading-[1.6]" style={{ color: C.muted }}>
          This plain-language summary describes how we intend the service to be used and is pending formal legal review. If you need a contract or terms signed before subscribing, email{' '}
          <a href="mailto:support@myptstudio.com" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
            support@myptstudio.com
          </a>{' '}
          and we will tell you what we can provide. See also the{' '}
          <Link href="/privacy" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
            privacy notice
          </Link>
          .
        </p>
      </PageSection>

      <FinalCta />
    </PublicPageShell>
  );
}
