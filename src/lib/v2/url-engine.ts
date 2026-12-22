import type { PageCandidateRecord, ProvinceCode, RegionDefinitionV2 } from '@/lib/types/v2';
import { OFFICIAL_SITE_ORIGIN_V2 } from '@/data/v2/contact-policy.registry';
import { PAGE_CANDIDATES_REGISTRY_V2 } from '@/data/v2/page-candidates.registry';
import {
  getPageCandidateByPath,
  getRegionById,
  getServiceBySlug,
  getServiceCoverage,
} from './resolver';

/**
 * Rainguard V2.0 URL Engine (STEP 05A — ISOLATED)
 * Adapted from Teumsaecare V2.0 lib/routing/url-engine.ts.
 * - Strict canonical origin locked to https://sinbiroo.co.kr
 * - Strict path format validation (lowercase ASCII slugs only, zero arbitrary input reflection)
 * - Explicit INVALID result for unknown services, regions, parent mismatches, or missing candidates
 */

export const VALID_V2_PATH_REGEX = /^\/$|^(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)+$/;
const VALID_PROVINCES = new Set<ProvinceCode>(['seoul', 'gyeonggi', 'incheon']);

export interface ParsedV2PathResult {
  readonly valid: boolean;
  readonly reason: string | null;
  readonly normalizedPath: string | null;
  readonly canonicalUrl: string | null;
  readonly pageCandidate: PageCandidateRecord | null;
  readonly serviceId: string | null;
  readonly regionId: string | null;
  readonly queryString: string;
}

export function normalizeV2Path(rawPath: string): string | null {
  if (typeof rawPath !== 'string') return null;
  const trimmed = rawPath.trim();
  if (!trimmed) return null;
  const withoutQuery = trimmed.split('?')[0].split('#')[0];
  let decoded: string;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    return null; // malformed percent encoding
  }
  const collapsed = decoded.replace(/\/+/g, '/').replace(/\/$/, '');
  if (!collapsed || collapsed === '') return '/';
  return collapsed.startsWith('/') ? collapsed : `/${collapsed}`;
}

export function isValidV2Path(pathStr: string): boolean {
  const norm = normalizeV2Path(pathStr);
  if (!norm) return false;
  return VALID_V2_PATH_REGEX.test(norm);
}

export function buildCanonicalUrlV2(
  relativePath: string,
  origin: string = OFFICIAL_SITE_ORIGIN_V2
): string | null {
  const norm = normalizeV2Path(relativePath);
  if (!norm || !VALID_V2_PATH_REGEX.test(norm)) return null;
  const cleanOrigin = origin.replace(/\/+$/, '');
  // Never emit localhost / preview / non-official origin in canonical URLs
  if (cleanOrigin !== OFFICIAL_SITE_ORIGIN_V2) {
    return norm === '/' ? `${OFFICIAL_SITE_ORIGIN_V2}/` : `${OFFICIAL_SITE_ORIGIN_V2}${norm}`;
  }
  return norm === '/' ? `${cleanOrigin}/` : `${cleanOrigin}${norm}`;
}

export function buildServicePathV2(serviceSlug: string): string | null {
  const svc = getServiceBySlug(serviceSlug);
  if (!svc || !svc.active) return null;
  const p = `/services/${svc.slug}`;
  return isValidV2Path(p) ? p : null;
}

export function buildAreaHubPathV2(provinceSlug?: ProvinceCode, districtRegionId?: string): string | null {
  if (!provinceSlug) return '/areas';
  if (!VALID_PROVINCES.has(provinceSlug)) return null;
  if (!districtRegionId) return `/areas/${provinceSlug}`;
  const reg = getRegionById(districtRegionId);
  if (!reg || reg.level !== 'SIGUGUN' || reg.provinceId !== provinceSlug) return null;
  const p = `/areas/${provinceSlug}/${reg.regionSlug}`;
  return isValidV2Path(p) ? p : null;
}

export function buildRegionalServicePathV2(serviceSlug: string, regionId: string): string | null {
  const svc = getServiceBySlug(serviceSlug);
  if (!svc || !svc.active) return null;
  const reg = getRegionById(regionId);
  if (!reg || reg.documentTargetClass !== 'INDEPENDENT_CANDIDATE') return null;

  if (reg.level === 'SIGUGUN') {
    const p = `/services/${svc.slug}/${reg.provinceId}/${reg.regionSlug}`;
    return isValidV2Path(p) ? p : null;
  }
  if (reg.level === 'DONG') {
    const parent = getRegionById(reg.parentRegionId);
    if (!parent || parent.level !== 'SIGUGUN') return null;
    const p = `/services/${svc.slug}/${reg.provinceId}/${parent.regionSlug}/${reg.regionSlug}`;
    return isValidV2Path(p) ? p : null;
  }
  return null;
}

export function parseAndValidateV2Path(rawUrlOrPath: string): ParsedV2PathResult {
  const invalid = (reason: string): ParsedV2PathResult => ({
    valid: false,
    reason,
    normalizedPath: null,
    canonicalUrl: null,
    pageCandidate: null,
    serviceId: null,
    regionId: null,
    queryString: '',
  });

  if (typeof rawUrlOrPath !== 'string' || !rawUrlOrPath.trim()) {
    return invalid('EMPTY_INPUT');
  }

  let pathnamePart = rawUrlOrPath.trim();
  let queryString = '';
  if (pathnamePart.startsWith('http://') || pathnamePart.startsWith('https://')) {
    try {
      const u = new URL(pathnamePart);
      pathnamePart = u.pathname;
      queryString = u.search;
    } catch {
      return invalid('MALFORMED_URL');
    }
  } else {
    const qIdx = pathnamePart.indexOf('?');
    if (qIdx !== -1) {
      queryString = pathnamePart.slice(qIdx);
      pathnamePart = pathnamePart.slice(0, qIdx);
    }
  }

  const normalized = normalizeV2Path(pathnamePart);
  if (!normalized) return invalid('MALFORMED_PERCENT_ENCODING');
  if (!VALID_V2_PATH_REGEX.test(normalized)) return invalid('INVALID_PATH_FORMAT');

  const candidate = getPageCandidateByPath(normalized);
  if (!candidate) {
    return invalid('UNREGISTERED_PAGE_CANDIDATE');
  }

  // Verify service, region, parent hierarchy, and coverage for SERVICE_AREA pages
  if (candidate.pageType === 'SERVICE_AREA') {
    const svc = getServiceBySlug(candidate.serviceId);
    if (!svc || !svc.active) return invalid('INVALID_SERVICE');
    const reg: RegionDefinitionV2 | null = getRegionById(candidate.regionId);
    if (!reg || reg.documentTargetClass !== 'INDEPENDENT_CANDIDATE') return invalid('INVALID_REGION');
    if (reg.level === 'DONG') {
      const parent = getRegionById(reg.parentRegionId);
      if (!parent || parent.provinceId !== reg.provinceId) return invalid('PARENT_HIERARCHY_MISMATCH');
    }
    const cov = getServiceCoverage(svc.serviceId, reg.regionId);
    if (!cov) return invalid('MISSING_SERVICE_COVERAGE');
  }

  const canonicalUrl = buildCanonicalUrlV2(normalized);
  if (!canonicalUrl) return invalid('CANONICAL_BUILD_FAILED');

  return {
    valid: true,
    reason: null,
    normalizedPath: normalized,
    canonicalUrl,
    pageCandidate: candidate,
    serviceId: candidate.serviceId,
    regionId: candidate.regionId,
    queryString,
  };
}

export function detectCandidatePathCollisions(
  candidates: readonly PageCandidateRecord[] = PAGE_CANDIDATES_REGISTRY_V2
): { readonly duplicatePageIds: readonly string[]; readonly duplicatePaths: readonly string[] } {
  const seenIds = new Set<string>();
  const dupIds = new Set<string>();
  const seenPaths = new Set<string>();
  const dupPaths = new Set<string>();

  for (const c of candidates) {
    if (seenIds.has(c.pageId)) dupIds.add(c.pageId);
    seenIds.add(c.pageId);
    if (seenPaths.has(c.canonicalPathCandidate)) dupPaths.add(c.canonicalPathCandidate);
    seenPaths.add(c.canonicalPathCandidate);
  }
  return { duplicatePageIds: [...dupIds], duplicatePaths: [...dupPaths] };
}
