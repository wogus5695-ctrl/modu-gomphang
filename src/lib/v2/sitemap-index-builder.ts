import { portfolioCases } from '@/data/portfolio';
import { services } from '@/data/services';
import {
  SEOUL_DATA,
  NEW_REGIONS_DATA,
  EXPANSION_REGIONS_DATA,
  SERVICES,
  WATERPROOF_SERVICES,
} from '@/data/sitemapKeywords';
import {
  ALL_APPROVED_CANONICAL_PATHS_V2,
  PHASE1_PUBLICATION_ENABLED_V2,
} from '@/data/v2/publication.registry';
import {
  STEP10D2_S01_ACTIVE_LEGACY_URLS_V2,
  STEP10D2_S01_ACTIVE_REDIRECTS_ENABLED_V2,
} from '@/data/v2/s01-active-redirects.registry';
import { SERVICE_REGISTRY_V2 } from '@/data/v2/services.registry';
import sitemapLastmodStateRaw from '@/data/v2/sitemap-lastmod-state.json';
import { isPreviewEnvironmentV2 } from './indexing-engine';
import {
  OFFICIAL_SITEMAP_ORIGIN,
  buildPartitionedSitemaps,
  collectCanonicalSitemapEntries,
  isValidSitemapState,
  renderChildSitemapXmlFromEntries,
  renderSitemapIndexXmlFromPartition,
  type SitemapGroupId,
  type SitemapLastmodState,
  type SitemapPartitionResult,
} from './sitemap-core';

export {
  SITEMAP_GROUP_ORDER,
  classifySitemapGroup,
  type SitemapGroupId,
  type SitemapPartitionResult,
} from './sitemap-core';

function loadValidatedSitemapState(): SitemapLastmodState | null {
  if (isValidSitemapState(sitemapLastmodStateRaw)) {
    return sitemapLastmodStateRaw;
  }
  return null;
}

const APPROVED_SERVICE_SLUGS: ReadonlySet<string> = new Set([
  ...services.map((s) => s.slug),
  ...SERVICE_REGISTRY_V2.filter((s) => s.active).map((s) => s.slug),
]);

const APPROVED_PORTFOLIO_IDS: ReadonlySet<string> = new Set(portfolioCases.map((p) => p.id));

let cachedPartition: SitemapPartitionResult | null = null;

export function getProductionSitemapPartition(): SitemapPartitionResult {
  if (cachedPartition) return cachedPartition;

  const rawEntries = collectCanonicalSitemapEntries({
    baseUrl: OFFICIAL_SITEMAP_ORIGIN,
    seoulData: SEOUL_DATA,
    newRegionsData: NEW_REGIONS_DATA,
    expansionRegionsData: EXPANSION_REGIONS_DATA,
    legacyServicesList: SERVICES,
    waterproofServicesList: WATERPROOF_SERVICES,
    portfolioCases,
    legacyServiceRecords: services,
    activeRedirectsEnabled: STEP10D2_S01_ACTIVE_REDIRECTS_ENABLED_V2,
    activeLegacyRedirectUrls: STEP10D2_S01_ACTIVE_LEGACY_URLS_V2,
    phase1PublicationEnabled: PHASE1_PUBLICATION_ENABLED_V2,
    v2ApprovedCanonicalPaths: ALL_APPROVED_CANONICAL_PATHS_V2,
  });

  cachedPartition = buildPartitionedSitemaps(rawEntries, {
    baseUrl: OFFICIAL_SITEMAP_ORIGIN,
    state: loadValidatedSitemapState(),
    strict: true,
    approvedServiceSlugs: APPROVED_SERVICE_SLUGS,
    approvedPortfolioIds: APPROVED_PORTFOLIO_IDS,
    forbiddenUrls: STEP10D2_S01_ACTIVE_REDIRECTS_ENABLED_V2
      ? STEP10D2_S01_ACTIVE_LEGACY_URLS_V2
      : undefined,
  });

  return cachedPartition;
}

export function renderSitemapIndexXml(options?: { readonly isPreview?: boolean }): string {
  const isPreview = options?.isPreview ?? isPreviewEnvironmentV2();
  const partition = getProductionSitemapPartition();
  return renderSitemapIndexXmlFromPartition(partition, {
    baseUrl: OFFICIAL_SITEMAP_ORIGIN,
    state: loadValidatedSitemapState(),
    isPreview,
  });
}

export function renderChildSitemapXml(
  groupId: SitemapGroupId,
  options?: { readonly isPreview?: boolean }
): string {
  const isPreview = options?.isPreview ?? isPreviewEnvironmentV2();
  const partition = getProductionSitemapPartition();
  return renderChildSitemapXmlFromEntries(partition.groups[groupId], { isPreview });
}

export function createSitemapXmlResponse(
  xml: string,
  options?: { readonly isPreview?: boolean }
): Response {
  const isPreview = options?.isPreview ?? isPreviewEnvironmentV2();
  const headers: Record<string, string> = {
    'Content-Type': 'application/xml; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': isPreview ? 'no-store' : 'public, max-age=0, must-revalidate',
  };

  if (isPreview) {
    headers['X-Robots-Tag'] = 'noindex, nofollow, noarchive';
  }

  return new Response(xml, { status: 200, headers });
}
