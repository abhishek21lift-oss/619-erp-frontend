import type { Metadata } from 'next';
import Link from 'next/link';
import PublicPageShell, { PageHero, PageSection, InfoCard } from '@/components/landing/PublicPage';
import FinalCta from '@/components/landing/FinalCta';
import { C } from '@/components/landing/tokens';
import { buildPublicPageStructuredData } from '@/lib/public-page-structured-data';
import { SITE_URL } from '@/lib/seo-routes';
import { toJsonLd } from '@/lib/schema-org';

const TITLE = 'Privacy — How MY PT STUDIO Handles Data';
const DESCRIPTION =
  'Plain-language privacy notice for MY PT STUDIO: what studio, trainer and client data the workspace handles, why, who processes it, and how to ask a privacy question.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
  },
  alternates: { canonical: '/privacy' },
  openGraph: {
    url: `${SITE_URL}/privacy`,
    siteName: 'MY PT STUDIO',
    title: TITLE,
    description: DESCRIPTION,
    type: 'website',
  },
};

const EFFECTIVE_DATE = '18 December 2026';

export default function PrivacyPage() {
  const jsonLd = toJsonLd(
    buildPublicPageStructuredData({
      route: '/privacy',
      name: 'Privacy — How MY PT STUDIO Handles Data',
      description: DESCRIPTION,
      crumbs: [
        { name: 'Home', route: '/' },
        { name: 'Privacy', route: '/privacy' },
      ],
    }),
  );

  return (
    <PublicPageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PageHero
        eyebrow="Privacy"
        title="How MY PT STUDIO handles data"
        sub="A plain-language description of the data the workspace handles, why it handles it, who processes it and how to ask a question — written from how the product works today."
        note={`Effective ${EFFECTIVE_DATE} · Pending formal legal review · Questions: support@myptstudio.com`}
      />

      <PageSection
        id="roles"
        align="left"
        eyebrow="Your studio and us"
        title="Who is responsible for what"
      >
        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <InfoCard title="Your studio controls its client records">
            Each studio decides which client details it collects, why it collects them and who on its team can see them. Your studio is responsible for having the right consent from its clients — including PAR-Q, health information and progress photos — and for how it uses coaching advice.
          </InfoCard>
          <InfoCard title="MY PT STUDIO provides and runs the platform">
            We host the workspace, scope every request to the studio that owns the data, and process data to provide the features your studio uses. We do not share one studio’s client data with another studio.
          </InfoCard>
        </div>
      </PageSection>

      <PageSection
        id="what-we-collect"
        alt
        align="left"
        eyebrow="What is collected"
        title="The data the product handles"
        sub="This list follows the actual product surfaces: studio accounts, client records, payments, communication and security."
      >
        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <InfoCard title="Studio account and staff details">
            Name, business name, mobile number, email address, password you set, and security details such as two-factor authentication or passkey credentials when you enable them. If you choose “Sign in with Google”, Google handles that sign-in and shares your basic account identity with us.
          </InfoCard>
          <InfoCard title="Client records entered by your studio">
            Client name, contact details, PAR-Q and consent responses, health and fitness notes, assessments, measurements, goals, workout and nutrition plans, progress logs, attendance and session history, and any notes or photos your studio uploads.
          </InfoCard>
          <InfoCard title="Payments, invoices and dues">
            Package and membership details, payment amounts in rupees, UPI or cash payment records, verification status, dues, receipts and GST settings your studio chooses to use for client receipts. Your subscription billing record also holds plan and invoice details.
          </InfoCard>
          <InfoCard title="Communication and follow-ups">
            Client mobile numbers and message content needed to send WhatsApp renewal nudges, birthday wishes, check-in reminders and campaigns that your studio schedules, plus support emails you send to us.
          </InfoCard>
          <InfoCard title="Sign-in and technical data">
            Session cookies are httpOnly and are required to keep you signed in, including separate cookies for different portals. Standard server logs and security events help protect the service from abuse.
          </InfoCard>
          <InfoCard title="Error monitoring (optional)">
            When error monitoring is enabled, the app sends crash details to Sentry with user info, cookies, headers, request bodies and query parameters explicitly disabled. The public site and app do not load advertising pixels.
          </InfoCard>
        </div>
      </PageSection>

      <PageSection
        id="how-we-use"
        align="left"
        eyebrow="Why it is used"
        title="How data is used inside the product"
      >
        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <InfoCard title="Run the workspace you signed up for">
            Show your team the clients, programmes, attendance and payments you manage; calculate dues, balances and reports; send the reminders and follow-ups you schedule; and let each client sign in to see only their own membership, payments, attendance and progress.
          </InfoCard>
          <InfoCard title="Security and account access">
            Authenticate sign-in, enforce studio boundaries on every request, support two-factor codes and passkeys, and revoke sessions when needed. Passwords and tokens are handled by the backend authentication flow, not stored in the marketing site.
          </InfoCard>
          <InfoCard title="AI drafts and assistance">
            When you use an AI feature, the request goes through our backend with the context needed to produce a draft — workouts, diet plans or insights. AI output is a draft for your trainer to review and edit, not medical advice, and it is not shared across studios.
          </InfoCard>
          <InfoCard title="Support, billing and legal duties">
            Reply to your support emails, maintain subscription and tax invoices, investigate misuse or security incidents, and meet legal or accounting obligations that apply to us.
          </InfoCard>
        </div>
        <p className="mt-6 text-[13.5px] leading-[1.6]" style={{ color: C.muted }}>
          We do not sell your data, and we do not use one studio’s client data to train or advertise to another studio’s clients.
        </p>
      </PageSection>

      <PageSection
        id="sharing"
        alt
        align="left"
        eyebrow="Who processes it"
        title="Service providers and disclosures"
        sub="Data is processed by infrastructure and service providers that help run the product, only as needed for those services."
      >
        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <InfoCard title="Infrastructure and storage">
            Hosting, database and file-storage providers that keep the application and studio records running. Access is limited to what is needed to operate the service.
          </InfoCard>
          <InfoCard title="Messaging and optional services">
            WhatsApp delivery for messages your studio schedules; email delivery for account and support messages; an AI processing provider when you request an AI draft; Sentry if error monitoring is enabled; Google if you choose Google sign-in. Each receives only the data needed for that function.
          </InfoCard>
          <InfoCard title="Legal and safety disclosures">
            We may disclose data if required by law, to respond to valid legal process, or to protect the safety, rights and security of the service, our users or the public. Where allowed, we will tell the affected studio.
          </InfoCard>
          <InfoCard title="What we do not do">
            We do not sell personal data, and we do not run a third-party advertising network on the public site. We do not publish partner addresses, legal entity details or a jurisdiction on this plain-language page until those details are verified and legally reviewed.
          </InfoCard>
        </div>
      </PageSection>

      <PageSection
        id="retention"
        align="left"
        eyebrow="Keeping and deleting data"
        title="How long data stays and how to request deletion"
      >
        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <InfoCard title="While your studio uses the service">
            Studio and client records stay available while the account is active so your team and clients can use the workspace. Backups and security logs may persist for a limited period after deletion takes effect.
          </InfoCard>
          <InfoCard title="Requesting deletion or access">
            The studio owner can email{' '}
            <a href="mailto:support@myptstudio.com" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
              support@myptstudio.com
            </a>{' '}
            from the account email to ask what data is held or to request deletion. We will confirm what will be deleted and any records we must keep for legal or accounting reasons. Clients should ask their studio first to correct or export their record; if that is not possible, email us and we will help route the request.
          </InfoCard>
        </div>
      </PageSection>

      <PageSection
        id="security"
        alt
        align="left"
        eyebrow="Security"
        title="How the workspace protects studio boundaries"
      >
        <div className="mt-10 grid gap-4 lg:grid-cols-2">
          <InfoCard title="Built into the app">
            Requests are scoped to your studio, connections use HTTPS, sign-in supports two-factor codes and passkeys, and password resets can sign out other devices. Client accounts only see their own records in the Member Login.
          </InfoCard>
          <InfoCard title="What no service can promise">
            No method of transmission or storage is perfectly secure. Keep your login details private, use two-factor authentication or passkeys, and email us immediately if you suspect your studio account has been accessed without permission.
          </InfoCard>
        </div>
      </PageSection>

      <PageSection id="privacy-contact" align="left" eyebrow="Questions & review" title="Contact and review status">
        <div className="mt-8 max-w-3xl">
          <p className="text-[14.5px] leading-[1.65]" style={{ color: C.muted }}>
            Email{' '}
            <a href="mailto:support@myptstudio.com" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
              support@myptstudio.com
            </a>{' '}
            for any privacy question or correction. This plain-language notice is written from the product’s current behaviour and is pending formal legal review; a legally reviewed version will replace it with the same substance. See also the{' '}
            <Link href="/terms" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
              terms of use
            </Link>
            .
          </p>
        </div>
      </PageSection>

      <FinalCta />
    </PublicPageShell>
  );
}
