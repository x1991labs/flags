/**
 * schema.org JSON-LD for public pages. Prices come from the plan definitions,
 * never from literals here.
 */
import type { DocPage } from './docs';
import { guideSteps, type GuidePage } from './guides';
import { offerPrice, planFacts } from './plan-facts';
import { absoluteUrl } from './seo';
import { SITE } from './site';

type JsonLd = Record<string, unknown>;

export const ORGANIZATION_ID = `${SITE.companyUrl}/#organization`;
export const WEBSITE_ID = `${SITE.url}/#website`;
export const SOFTWARE_ID = `${SITE.url}/#software`;

export function organizationJsonLd(): JsonLd {
  return {
    '@type': 'Organization',
    '@id': ORGANIZATION_ID,
    name: SITE.company,
    url: SITE.companyUrl,
    email: SITE.email,
  };
}

export function websiteJsonLd(): JsonLd {
  return {
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    name: SITE.name,
    url: SITE.url,
    publisher: { '@id': ORGANIZATION_ID },
  };
}

export function softwareApplicationJsonLd(): JsonLd {
  const { free } = planFacts();
  const pricingUrl = absoluteUrl('/pricing');
  return {
    '@type': 'SoftwareApplication',
    '@id': SOFTWARE_ID,
    name: SITE.name,
    description: SITE.description,
    url: SITE.url,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Web',
    publisher: { '@id': ORGANIZATION_ID },
    offers: [
      { '@type': 'Offer', name: free.name, price: offerPrice(free.priceMonthlyCents), priceCurrency: 'USD', url: pricingUrl },
    ],
  };
}

export interface Crumb {
  name: string;
  path: string;
}

export function breadcrumbJsonLd(crumbs: Crumb[]): JsonLd {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: absoluteUrl(c.path),
    })),
  };
}

export interface ArticleInfo {
  /** Path of the page, e.g. `/docs/quickstart` or `/guides/kill-switch`. */
  path: string;
  title: string;
  description: string;
}

export function techArticleJsonLd(article: ArticleInfo, dateModified?: Date): JsonLd {
  const url = absoluteUrl(article.path);
  return {
    '@type': 'TechArticle',
    '@id': `${url}#article`,
    headline: article.title,
    description: article.description,
    url,
    mainEntityOfPage: url,
    inLanguage: 'en',
    ...(dateModified ? { dateModified: dateModified.toISOString() } : {}),
    author: { '@id': ORGANIZATION_ID },
    publisher: { '@id': ORGANIZATION_ID },
    isPartOf: { '@id': WEBSITE_ID },
    about: { '@id': SOFTWARE_ID },
  };
}

/** A HowTo for a guide that is a sequence of steps, or null for other guides. */
export function guideHowToJsonLd(guide: GuidePage): JsonLd | null {
  const steps = guideSteps(guide);
  if (steps.length < 2) return null;
  const url = absoluteUrl(`/guides/${guide.slug}`);
  return {
    '@type': 'HowTo',
    '@id': `${url}#howto`,
    name: guide.title,
    description: guide.description,
    url,
    step: steps.map((s, i) => ({
      '@type': 'HowToStep',
      position: i + 1,
      name: s.name,
      text: s.text || s.name,
      url: `${url}#${s.anchor}`,
    })),
  };
}

/** Wrap nodes in one `@graph` document. */
export function jsonLdGraph(nodes: JsonLd[]): JsonLd {
  return { '@context': 'https://schema.org', '@graph': nodes };
}

export function homeJsonLd(): JsonLd {
  return jsonLdGraph([organizationJsonLd(), websiteJsonLd(), softwareApplicationJsonLd()]);
}

export function pricingJsonLd(): JsonLd {
  return jsonLdGraph([
    organizationJsonLd(),
    softwareApplicationJsonLd(),
    breadcrumbJsonLd([
      { name: SITE.name, path: '/' },
      { name: 'Support', path: '/pricing' },
    ]),
  ]);
}

export function docJsonLd(page: DocPage, dateModified?: Date): JsonLd {
  const path = `/docs/${page.slug}`;
  return jsonLdGraph([
    organizationJsonLd(),
    websiteJsonLd(),
    techArticleJsonLd({ path, title: page.title, description: page.description }, dateModified),
    breadcrumbJsonLd([
      { name: SITE.name, path: '/' },
      { name: 'Docs', path: '/docs' },
      { name: page.title, path },
    ]),
  ]);
}

export function guideJsonLd(guide: GuidePage, dateModified?: Date): JsonLd {
  const path = `/guides/${guide.slug}`;
  const howTo = guideHowToJsonLd(guide);
  return jsonLdGraph([
    organizationJsonLd(),
    websiteJsonLd(),
    techArticleJsonLd({ path, title: guide.title, description: guide.description }, dateModified),
    ...(howTo ? [howTo] : []),
    breadcrumbJsonLd([
      { name: SITE.name, path: '/' },
      { name: 'Guides', path: '/guides' },
      { name: guide.title, path },
    ]),
  ]);
}

/** JSON for a `<script type="application/ld+json">`, with `<` escaped so text can't close the tag. */
export function serializeJsonLd(data: JsonLd): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
