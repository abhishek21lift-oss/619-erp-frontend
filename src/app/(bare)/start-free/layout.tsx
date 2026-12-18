// Metadata for /start-free, one of the three indexable routes (lib/seo-routes.ts).
//
// A layout rather than a server-component wrapper around the page, which is
// what `/` needed. The two differ for a structural reason, not a stylistic
// one: `/` is the index route of the (chrome) group, so a layout beside it
// would apply to all 105 pages in that group. This route has its own folder,
// so a layout here reaches exactly one URL and the page below stays a
// `'use client'` file with nothing about it changed.
//
// The root layout's default is `robots: { index: false, follow: false }` — see
// the comment there. This is the opt-in.

import type { Metadata } from 'next';
import FaqSection from '@/components/landing/FaqSection';
import { TRIAL_FAQ } from '@/components/landing/seo-page-faqs';
import { START_FREE_STRUCTURED_DATA_JSON } from '@/lib/start-free-structured-data';

export const metadata: Metadata = {
  // "Start free" alone carried no topic. The root template appends the brand.
  title: 'Start Free — Personal Trainer Software',
  description:
    'Start a free MY PT STUDIO trial — clients, training, nutrition, progress, payments and analytics for personal trainers, in one place.',
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
  },
  alternates: { canonical: '/start-free' },
  openGraph: {
    url: 'https://myptstudio.com/start-free',
    siteName: 'MY PT STUDIO',
    title: 'Start Free — Personal Trainer Software',
    description:
      'Start a free MY PT STUDIO trial — clients, training, nutrition, progress, payments and analytics for personal trainers, in one place.',
  },
};

export default function StartFreeLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* In the layout, not a component: it must be in the HTML a crawler gets. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: START_FREE_STRUCTURED_DATA_JSON }}
      />
      {children}
      <FaqSection
        id="start-free-faq"
        eyebrow="Free trial FAQ"
        title="Starting your free trial, answered"
        sub="How approval, the trial start date and the first few days in the workspace actually work."
        items={TRIAL_FAQ}
      />
    </>
  );
}
