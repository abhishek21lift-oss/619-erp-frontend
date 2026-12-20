import type { Metadata } from 'next';
import Link from 'next/link';
import PublicPageShell, { PageHero, PageSection, InfoCard } from '@/components/landing/PublicPage';
import FinalCta from '@/components/landing/FinalCta';
import { PRIMARY_BUTTON, C } from '@/components/landing/tokens';
import { buildPublicPageStructuredData } from '@/lib/public-page-structured-data';
import { SITE_URL } from '@/lib/seo-routes';
import { toJsonLd } from '@/lib/schema-org';

const TITLE = 'Contact MY PT STUDIO Support';
const DESCRIPTION =
  'Reach the MY PT STUDIO team by email at support@myptstudio.com for help with your studio account, free trial, billing, data requests or feedback.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
  },
  alternates: { canonical: '/contact' },
  openGraph: {
    url: `${SITE_URL}/contact`,
    siteName: 'MY PT STUDIO',
    title: TITLE,
    description: DESCRIPTION,
    type: 'website',
  },
};

export default function ContactPage() {
  const jsonLd = toJsonLd(
    buildPublicPageStructuredData({
      route: '/contact',
      name: 'Contact MY PT STUDIO',
      description: DESCRIPTION,
      crumbs: [
        { name: 'Home', route: '/' },
        { name: 'Contact', route: '/contact' },
      ],
    }),
  );

  return (
    <PublicPageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PageHero
        eyebrow="Contact"
        title="Contact MY PT STUDIO"
        sub="Email is the support channel we publish. Write to us from the address on your studio account where possible, so we have the context to find your studio and help."
        actions={
          <a
            href="mailto:support@myptstudio.com"
            className={`${PRIMARY_BUTTON} h-[44px] w-auto max-sm:w-full px-7 text-[17px]`}
          >
            support@myptstudio.com
          </a>
        }
        note="We do not publish a phone line, walk-in address or contact form — email is the channel we list."
      />

      <PageSection
        id="topics"
        eyebrow="What to write about"
        title="Pick the topic closest to your question"
        sub="A clear subject line helps us route your email. Include your studio name and the email address you sign in with; never email your password or full client health records."
      >
        <div className="mt-12 grid gap-4 sm:grid-cols-2">
          <InfoCard title="Studio account or free trial">
            Questions about creating your studio, approval review, signing in, two-factor codes, passkeys or the 7-day trial that starts on approval. You can also read{' '}
            <Link href="/start-free" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
              how Start free works
            </Link>
            .
          </InfoCard>
          <InfoCard title="Plans, billing and invoices">
            Questions about the live plans on the{' '}
            <Link href="/pricing" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
              pricing page
            </Link>
            , your subscription invoice, GST details on it or founder places. Check the pricing page first for current plan limits and prices.
          </InfoCard>
          <InfoCard title="Privacy and data requests">
            Ask about your studio’s data, request account deletion, or raise a privacy question. See the{' '}
            <Link href="/privacy" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
              privacy notice
            </Link>{' '}
            for what we collect and how requests work. If you are a client, your trainer’s studio controls your client record — contact them first where possible.
          </InfoCard>
          <InfoCard title="Feedback or corrections">
            Spotted a wrong fact on a comparison page, a broken flow or wording that misdescribes the product? Tell us what you saw and which page, and we will check it. The{' '}
            <Link href="/terms" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
              terms of use
            </Link>{' '}
            and{' '}
            <Link href="/compare" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
              comparisons
            </Link>{' '}
            are also linked here for reference.
          </InfoCard>
        </div>
      </PageSection>

      <FinalCta />
    </PublicPageShell>
  );
}
