import type { FaqItem } from '@/components/landing/faq-content';
import type { PlanOffer } from '@/lib/home-structured-data';
import { SITE_URL, canonicalUrl, type PublicSeoRoute } from '@/lib/seo-routes';
import {
  ORGANIZATION_ID,
  ORGANIZATION_NODE,
  SITE_DESCRIPTION,
  SITE_NAME,
  SOFTWARE_FEATURES,
  SOFTWARE_ID,
  WEBSITE_ID,
  WEBSITE_NODE,
} from '@/lib/schema-org';

export type Crumb = { name: string; route: PublicSeoRoute };

/**
 * Schema.org graph for the public P0 pages. Organization, WebSite and the
 * SoftwareApplication keep the homepage's `@id`s so every URL describes one
 * product. Offers come from the live plan payload; no plans means no offers
 * key at all, never a made-up price.
 */
export function buildPublicPageStructuredData({
  route,
  name,
  description,
  crumbs,
  faq = [],
  softwareOffers = null,
}: {
  route: PublicSeoRoute;
  name: string;
  description: string;
  crumbs: readonly Crumb[];
  faq?: readonly FaqItem[];
  /** Pass [] to include the SoftwareApplication node without offers; omit for pages without it. */
  softwareOffers?: readonly PlanOffer[] | null;
}) {
  const pageUrl = canonicalUrl(route);
  const software =
    softwareOffers !== null
      ? {
          '@type': 'SoftwareApplication',
          '@id': SOFTWARE_ID,
          name: SITE_NAME,
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web',
          url: SITE_URL,
          description: SITE_DESCRIPTION,
          publisher: { '@id': ORGANIZATION_ID },
          featureList: SOFTWARE_FEATURES,
          ...(softwareOffers.length > 0 ? { offers: softwareOffers } : {}),
        }
      : null;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      ORGANIZATION_NODE,
      WEBSITE_NODE,
      ...(software ? [software] : []),
      {
        '@type': 'WebPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name,
        description,
        inLanguage: 'en',
        isPartOf: { '@id': WEBSITE_ID },
        ...(software ? { about: { '@id': SOFTWARE_ID } } : {}),
        breadcrumb: { '@id': `${pageUrl}#breadcrumb` },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${pageUrl}#breadcrumb`,
        itemListElement: crumbs.map((crumb, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: crumb.name,
          item: canonicalUrl(crumb.route),
        })),
      },
      ...(faq.length > 0
        ? [
            {
              '@type': 'FAQPage',
              '@id': `${pageUrl}#faq`,
              mainEntity: faq.map(({ q, a }) => ({
                '@type': 'Question',
                name: q,
                acceptedAnswer: { '@type': 'Answer', text: a },
              })),
            },
          ]
        : []),
    ],
  };
}
