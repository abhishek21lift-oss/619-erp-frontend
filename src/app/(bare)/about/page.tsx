import type { Metadata } from 'next';
import Link from 'next/link';
import PublicPageShell, { PageHero, PageSection, InfoCard } from '@/components/landing/PublicPage';
import FinalCta from '@/components/landing/FinalCta';
import { PRIMARY_BUTTON, SECONDARY_BUTTON, C } from '@/components/landing/tokens';
import { buildPublicPageStructuredData } from '@/lib/public-page-structured-data';
import { SITE_URL } from '@/lib/seo-routes';
import { toJsonLd } from '@/lib/schema-org';

const TITLE = 'About MY PT STUDIO — Built for Indian Trainers';
const DESCRIPTION =
  'What MY PT STUDIO is, who it is built for and how we work: one workspace for Indian personal trainers and PT studios — clients, training, payments and follow-ups.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
  },
  alternates: { canonical: '/about' },
  openGraph: {
    url: `${SITE_URL}/about`,
    siteName: 'MY PT STUDIO',
    title: TITLE,
    description: DESCRIPTION,
    type: 'website',
  },
};

const PRINCIPLES = [
  {
    title: 'India-first, not adapted for it',
    body: 'Plans are priced in Indian rupees, payments are recorded as UPI and cash, receipts can reflect your GST setting, follow-ups go out on WhatsApp and QR check-in runs on a phone at the studio door. The studio desk should work the way Indian studios already do.',
  },
  {
    title: 'No invented proof',
    body: 'We do not publish testimonials, customer logos, ratings or case studies we cannot substantiate. You will find plain descriptions of what the product does, live prices from the plan catalogue, and comparisons sourced from public provider pages with the date we checked them.',
  },
  {
    title: 'One client record, scoped to your studio',
    body: 'Client profiles, PAR-Q and consent, assessments, programmes, progress, attendance and payments belong to one record so your team never works from two versions of the truth. Every request is scoped to the studio that owns the data.',
  },
  {
    title: 'AI assists the trainer, never replaces them',
    body: 'AI features draft workouts, diet plans and insights from the context in the workspace. Trainers review and edit every draft before a client sees it. The output is a starting point for a professional, not medical advice.',
  },
];

export default function AboutPage() {
  const jsonLd = toJsonLd(
    buildPublicPageStructuredData({
      route: '/about',
      name: 'About MY PT STUDIO',
      description: DESCRIPTION,
      crumbs: [
        { name: 'Home', route: '/' },
        { name: 'About', route: '/about' },
      ],
      softwareOffers: [],
    }),
  );

  return (
    <PublicPageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PageHero
        eyebrow="About"
        title="Built for the trainer who also runs the business"
        sub="MY PT STUDIO is a business management platform for personal trainers, PT-led gyms and small studios in India. Clients, programmes, nutrition, assessments, payments and follow-ups live in one workspace."
        actions={
          <>
            <Link href="/pt-os" className={`${PRIMARY_BUTTON} h-[44px] w-auto max-sm:w-full px-7 text-[17px]`}>
              See how PT OS works
            </Link>
            <Link href="/pricing" className={`${SECONDARY_BUTTON} h-[44px] w-auto max-sm:w-full px-7 text-[17px]`}>
              See live pricing
            </Link>
          </>
        }
      />

      <PageSection
        id="why"
        eyebrow="Why it exists"
        title="Training clients is the easy part to describe — running the studio is the hard part"
        sub="A trainer’s day lives across a workout diary, a payment notebook, WhatsApp chats, attendance registers and renewal reminders. When each sits in a different place, clients slip through the gaps and nobody can see the whole studio at once."
      >
        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          <InfoCard title="What MY PT STUDIO brings together">
            <ul className="space-y-2">
              <li>• Client profiles with PAR-Q, consent, goals, assessments, measurements and notes.</li>
              <li>• Workout and nutrition builders, exercise library, progress tracking and AI drafts the trainer reviews.</li>
              <li>• Packages, UPI and cash payments, verification, dues, receipts and GST-aware invoices.</li>
              <li>• Attendance and QR check-in, renewals, retention signals and WhatsApp reminders.</li>
              <li>• A Member Login where each client sees only their own membership, payments, attendance and progress.</li>
            </ul>
          </InfoCard>
          <InfoCard title="Who we build for">
            <p>
              Independent personal trainers, boutique PT studios and PT-led gyms — especially in India — where the person coaching clients also runs the business around them.
            </p>
            <p className="mt-3">
              It is not a retail POS, supplement inventory system or enterprise HR/payroll suite. We would rather be clear about that than pretend to be everything to everyone; our{' '}
              <Link href="/gym-software-india" className="font-[500] underline underline-offset-4" style={{ color: C.blueHi }}>
                gym software in India guide
              </Link>{' '}
              spells out where the product fits and where it does not.
            </p>
          </InfoCard>
        </div>
      </PageSection>

      <PageSection
        id="principles"
        alt
        eyebrow="How we work"
        title="Four choices that shape the product"
        sub="These are deliberate decisions, not marketing lines. They explain why the product and this website look the way they do."
      >
        <div className="mt-12 grid gap-4 sm:grid-cols-2">
          {PRINCIPLES.map((p) => (
            <InfoCard key={p.title} title={p.title}>
              {p.body}
            </InfoCard>
          ))}
        </div>
      </PageSection>

      <PageSection
        id="contact-about"
        eyebrow="Questions"
        title="Talk to us before you commit"
        sub="If you are choosing software for a studio, ask us how your specific workflow would run here. We answer by email at the support address published across the product."
      >
        <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
          <a
            href="mailto:support@myptstudio.com"
            className={`${PRIMARY_BUTTON} h-[44px] w-auto max-sm:w-full px-7 text-[17px]`}
          >
            support@myptstudio.com
          </a>
          <Link
            href="/contact"
            className="inline-flex h-12 items-center px-4 text-[17px] font-[500] underline underline-offset-4"
            style={{ color: C.blueHi }}
          >
            More ways to reach us
          </Link>
        </div>
        <p className="mt-6 text-center text-[13px]" style={{ color: C.faint }}>
          We publish only the contact details we can verify — email is the support channel we list.
        </p>
      </PageSection>

      <FinalCta />
    </PublicPageShell>
  );
}
