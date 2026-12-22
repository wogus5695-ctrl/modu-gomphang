import type { PageCandidateRecord } from '@/lib/types/v2';
import { OFFICIAL_SITE_ORIGIN_V2 } from '@/data/v2/contact-policy.registry';
import { getRegionById, getServiceById, getServiceCoverage } from './resolver';
import { isValidV2Path } from './url-engine';

/**
 * Rainguard V2.0 Indexing & 9-Stage Publication Governance Engine (STEP 05A — ISOLATED)
 * Adapted from Teumsaecare V2.0 lib/seo/indexing-engine.ts.
 *
 * CORE GUARANTEES:
 * - PageCandidate existence !== Operator Publication Approval
 * - Existing live URLs (existingLiveStatus === 'LIVE_PROTECTED') are NEVER forced 404/noindex
 *   just because their V2 candidate is UNPUBLISHED_CANDIDATE.
 * - New V2 candidates cannot enter V2 Sitemap or index=true unless ALL governance gates pass.
 */

export const OFFICIAL_SITE_HOST_V2 = new URL(OFFICIAL_SITE_ORIGIN_V2).hostname; // 'sinbiroo.co.kr'
export const V2_PUBLICATION_ENV_KEY = 'RAINGUARD_V2_PUBLICATION_ENABLED';
export const V2_LOCAL_QA_ENV_KEY = 'RAINGUARD_V2_LOCAL_QA';

/**
 * §10 Local QA Mode:
 * - Strictly default OFF
 * - Strictly blocked on Vercel / production / preview deployments
 * - Cannot be enabled by URL query params or Host headers
 * - Does NOT alter publication status, Sitemap inclusion, or Migration activation
 */
export function isLocalQaModeEnabledV2(env: Record<string, string | undefined> = process.env): boolean {
  if (env.VERCEL === '1' || env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview') {
    return false;
  }
  return env[V2_LOCAL_QA_ENV_KEY] === 'true';
}

/**
 * Returns true when running on a Vercel Preview deployment (or non-production Vercel preview env).
 * Used to enforce Preview-only search-engine blocking (noindex, nofollow, Disallow: /).
 */
export function isPreviewEnvironmentV2(env: Record<string, string | undefined> = process.env): boolean {
  return env.VERCEL_ENV === 'preview';
}

const EXISTING_PROTECTED_PREFIXES = [
  '/portfolio',
  '/service-area',
  '/sitemap-seoul',
  '/sitemap-gyeonggi',
  '/sitemap-incheon',
  '/sitemap-check',
  '/window-caulking/',
  '/leak-repair/',
] as const;

const EXISTING_PROTECTED_EXACT = new Set([
  '/',
  '/services',
  '/services/window-caulking',
  '/services/leak-repair',
  '/portfolio',
  '/service-area',
  '/sitemap-seoul',
  '/sitemap-gyeonggi',
  '/sitemap-incheon',
  '/sitemap-check',
]);

/**
 * §06 C: Protects ALL existing operating routes (6,750 /?k=..., legacy service/regional/hub/portfolio)
 * independently of V2 candidate publication status.
 */
export function isExistingProtectedLegacyRouteV2(pathname: string, kParam?: string | null): boolean {
  const cleanPath = pathname.replace(/\/+/g, '/').replace(/\/$/, '') || '/';
  if (cleanPath === '/' && kParam) return true;
  if (EXISTING_PROTECTED_EXACT.has(cleanPath)) return true;
  return EXISTING_PROTECTED_PREFIXES.some((prefix) => cleanPath.startsWith(prefix));
}

export interface IndexingContextOptions {
  readonly publicationEnabled?: boolean;
  readonly isPreviewEnv?: boolean;
  readonly approvedPageIds?: ReadonlySet<string>;
  readonly contentCompletedPageIds?: ReadonlySet<string>;
}

export interface V2IndexingGateResult {
  readonly existingLiveProtected: boolean;
  readonly isV2PublishEligible: boolean;
  readonly isV2SitemapEligible: boolean;
  readonly isRedirectTargetEligible: boolean;
  readonly robotsDirective: { readonly index: boolean; readonly follow: boolean };
  readonly blockingReasons: readonly string[];
}

export function normalizeHostHeaderV2(rawHost?: string | null): string {
  if (!rawHost) return '';
  return rawHost.split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
}

export function isOfficialProductionHostV2(rawHost?: string | null): boolean {
  return normalizeHostHeaderV2(rawHost) === OFFICIAL_SITE_HOST_V2;
}

export function evaluateHostAccessV2(options: {
  readonly host?: string | null;
  readonly isPreviewEnv?: boolean;
  readonly publicationEnabled?: boolean;
}): { readonly allowed: boolean; readonly reason: string } {
  if (options.isPreviewEnv) return { allowed: false, reason: 'PREVIEW_ENV_BLOCKED' };
  if (!isOfficialProductionHostV2(options.host)) {
    return { allowed: false, reason: `NON_OFFICIAL_HOST:${normalizeHostHeaderV2(options.host) || 'EMPTY'}` };
  }
  if (!options.publicationEnabled) {
    return { allowed: false, reason: 'V2_PUBLICATION_DISABLED' };
  }
  return { allowed: true, reason: 'OFFICIAL_PRODUCTION_ENABLED' };
}

export function evaluateV2IndexingGate(
  candidate: PageCandidateRecord,
  options: IndexingContextOptions = {}
): V2IndexingGateResult {
  const blockingReasons: string[] = [];
  const pubEnabled = options.publicationEnabled ?? false; // strictly fail-closed default OFF
  const isPreview = options.isPreviewEnv ?? false;
  const approvedSet = options.approvedPageIds ?? new Set<string>();
  const contentCompletedSet = options.contentCompletedPageIds ?? new Set<string>();

  const existingLiveProtected = candidate.existingLiveStatus === 'LIVE_PROTECTED';

  if (isPreview) blockingReasons.push('PREVIEW_ENV_BLOCKED');
  if (!isValidV2Path(candidate.canonicalPathCandidate)) {
    blockingReasons.push(`INVALID_PATH:${candidate.canonicalPathCandidate}`);
  }

  // Regional & Service Coverage verification
  if (candidate.pageType === 'SERVICE_AREA') {
    const svc = getServiceById(candidate.serviceId);
    const reg = getRegionById(candidate.regionId);
    const cov = getServiceCoverage(candidate.serviceId, candidate.regionId);

    if (!svc || !svc.active) blockingReasons.push('INVALID_OR_INACTIVE_SERVICE');
    if (!reg || reg.documentTargetClass !== 'INDEPENDENT_CANDIDATE') {
      blockingReasons.push('UNCONFIRMED_OR_NON_CANDIDATE_REGION');
    }
    if (!cov) {
      blockingReasons.push('MISSING_SERVICE_COVERAGE');
    } else if (cov.coverageStatus === 'UNVERIFIED_HOLD' || cov.coverageStatus === 'NEW_EXPANSION_CANDIDATE') {
      blockingReasons.push(`COVERAGE_NOT_ELIGIBLE:${cov.coverageStatus}`);
    }
    if (candidate.contentStatus === 'PENDING_CONTENT' && !contentCompletedSet.has(candidate.pageId)) {
      blockingReasons.push('REGIONAL_CONTENT_PENDING');
    }
  }

  // Operator publication approval gate
  const isApproved = approvedSet.has(candidate.pageId);
  if (!isApproved) {
    blockingReasons.push('OPERATOR_PUBLICATION_APPROVAL_REQUIRED');
  }
  if (!pubEnabled) {
    blockingReasons.push('GLOBAL_V2_PUBLICATION_OFF');
  }

  const isV2PublishEligible = blockingReasons.length === 0;
  const isV2SitemapEligible = isV2PublishEligible;
  const isRedirectTargetEligible = isV2PublishEligible;

  // Existing live pages stay indexable on production unless explicitly preview-blocked
  const robotsDirective = isPreview
    ? { index: false, follow: false }
    : existingLiveProtected || isV2PublishEligible
      ? { index: true, follow: true }
      : { index: false, follow: true };

  return {
    existingLiveProtected,
    isV2PublishEligible,
    isV2SitemapEligible,
    isRedirectTargetEligible,
    robotsDirective,
    blockingReasons,
  };
}
