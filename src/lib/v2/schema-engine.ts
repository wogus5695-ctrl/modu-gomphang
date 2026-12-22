import type { PageCandidateRecord } from '@/lib/types/v2';
import { OFFICIAL_SITE_ORIGIN_V2 } from '@/data/v2/contact-policy.registry';
import { buildCanonicalUrlV2 } from './url-engine';
import { getRegionById, getServiceById, resolveContactForCandidate } from './resolver';
import { BRAND_NAME_V2 } from './meta-engine';

/**
 * Rainguard V2.0 Schema Engine (STEP 05A/05B)
 * Adapted from Teumsaecare V2.0 lib/seo/schema-engine.ts.
 * STRICT GUARDRAILS:
 * - Zero fake Review / AggregateRating / unverified address / unverified price
 * - Never registers website operator (올케어서비스) as Service provider
 * - §06 D: CT01/CT02 business entity attribution is UNVERIFIED -> never auto-generates Service.provider legalName
 * - Emits FAQPage ONLY when actual visible FAQ items are passed
 */

export interface V2BreadcrumbItem {
  readonly label: string;
  readonly path: string;
}

export interface V2VisibleFaqItem {
  readonly question: string;
  readonly answer: string;
}

export function buildJsonLdForCandidateV2(params: {
  readonly candidate: PageCandidateRecord;
  readonly heading: string;
  readonly description: string;
  readonly breadcrumbs?: readonly V2BreadcrumbItem[];
  readonly visibleFaqItems?: readonly V2VisibleFaqItem[];
  readonly contentUpdatedAt?: string;
}): readonly Record<string, unknown>[] {
  const { candidate, heading, description, breadcrumbs = [], visibleFaqItems = [], contentUpdatedAt } = params;
  const pageUrl = buildCanonicalUrlV2(candidate.canonicalPathCandidate);
  if (!pageUrl) return [];

  const origin = OFFICIAL_SITE_ORIGIN_V2;
  const contact = resolveContactForCandidate(candidate);
  const logoUrl = `${origin}/logo.png`;

  const schemas: Record<string, unknown>[] = [];

  if (candidate.pageType === 'HOME') {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      '@id': `${origin}/#organization`,
      name: BRAND_NAME_V2,
      url: `${origin}/`,
      telephone: contact.phone,
      sameAs: [contact.kakaoChannelUrl],
      logo: {
        '@type': 'ImageObject',
        url: logoUrl,
      },
    });
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': `${origin}/#website`,
      name: `${BRAND_NAME_V2} 창틀코킹·방수·외벽도색 전문`,
      url: `${origin}/`,
      publisher: { '@id': `${origin}/#organization` },
    });
  } else {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      '@id': `${pageUrl}#webpage`,
      name: heading,
      description,
      url: pageUrl,
      ...(contentUpdatedAt ? { dateModified: contentUpdatedAt } : {}),
    });
  }

  if (breadcrumbs.length >= 2) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbs.map((b, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: b.label,
        item: buildCanonicalUrlV2(b.path) ?? `${origin}/`,
      })),
    });
  }

  if (
    candidate.pageType === 'SERVICE' ||
    candidate.pageType === 'SERVICE_AREA' ||
    candidate.pageType === 'AREA'
  ) {
    const svc = getServiceById(candidate.serviceId);
    const reg = getRegionById(candidate.regionId);
    // §06 D: CT01/CT02 business entity attribution is UNVERIFIED; do NOT auto-generate
    // Service.provider with legalName or register website operator (올케어서비스) as provider.
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: heading,
      serviceType: svc?.displayName ?? '창틀코킹·방수·외벽도색',
      description,
      url: pageUrl,
      brand: {
        '@type': 'Brand',
        name: BRAND_NAME_V2,
      },
      ...(reg && reg.serviceCoverage === 'EXISTING_CONFIRMED'
        ? {
            areaServed: {
              '@type': 'AdministrativeArea',
              name: reg.fullName,
            },
          }
        : {}),
    });
  }

  if (visibleFaqItems.length > 0) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: visibleFaqItems.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    });
  }

  return schemas;
}
