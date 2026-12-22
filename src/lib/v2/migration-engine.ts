import type { UrlMigrationRecord } from '@/lib/types/v2';
import { OFFICIAL_SITE_ORIGIN_V2 } from '@/data/v2/contact-policy.registry';
import { URL_MIGRATION_REGISTRY_V2 } from '@/data/v2/url-migration.registry';
import { getPageCandidateById } from './resolver';
import { evaluateV2IndexingGate, type IndexingContextOptions } from './indexing-engine';

/**
 * Rainguard V2.0 Sequential URL Migration Engine (STEP 05A — ISOLATED)
 * - O(1) static Map lookup over all 6,909 STEP 04 Migration Registry entries
 * - Enforces all 12 activation conditions before returning shouldRedirect=true
 * - Global default OFF, individual default INACTIVE (0 active redirects in STEP 05A)
 * - Preserves approved tracking params (UTM, gclid, Naver ads), drops `k`, blocks Open Redirects
 */

export const APPROVED_TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'gclid',
  'fbclid',
  'n_media',
  'n_query',
  'n_rank',
  'n_ad_group',
  'n_ad',
  'n_keyword_id',
  'n_keyword',
  'n_campaign_type',
  'n_ad_group_type',
  'NaPm',
]);

export interface MigrationApprovalRecord {
  readonly approvedBy: string;
  readonly approvedAt: string;
  readonly regionVerified: boolean;
  readonly contentIntegrityVerified: boolean;
  readonly searchIntentVerified: boolean;
}

export interface MigrationRuntimeConfig extends IndexingContextOptions {
  /** Condition 1: Global master switch (strictly defaults to false / OFF) */
  readonly globalRedirectEnabled?: boolean;
  /** Condition 2: Explicitly activated legacy URLs (cannot bypass explicit approval or verification) */
  readonly activeLegacyUrls?: ReadonlySet<string>;
  /** Condition 7~9: Explicit operator approval + independent region/content/intent verification records */
  readonly operatorApprovalRecords?: ReadonlyMap<string, MigrationApprovalRecord>;
  /** Condition 12: Live accessibility verified target pageIds */
  readonly verifiedAccessiblePageIds?: ReadonlySet<string>;
}

export interface MigrationEvaluationResult {
  readonly matched: boolean;
  readonly shouldRedirect: boolean;
  readonly statusCode: 301 | null;
  readonly destinationUrl: string | null;
  readonly record: UrlMigrationRecord | null;
  readonly blockingReasons: readonly string[];
  readonly preservedTrackingParams: readonly string[];
}

// Build O(1) lookup indices once at module load
const MIGRATION_BY_KEY = new Map<string, UrlMigrationRecord>();

function normalizeLookupKey(pathname: string, rawKParam: string | null): string | null {
  const cleanPath = pathname.replace(/\/+/g, '/').replace(/\/$/, '') || '/';
  if (cleanPath === '/' && rawKParam !== null) {
    const trimmed = rawKParam.trim();
    if (!trimmed) return null;
    let decoded: string;
    try {
      decoded = decodeURIComponent(trimmed);
    } catch {
      return null; // malformed percent encoding
    }
    const normalizedK = decoded.replace(/\s+/g, '-');
    return `/?k=${encodeURIComponent(normalizedK)}`;
  }
  return cleanPath;
}

for (const rec of URL_MIGRATION_REGISTRY_V2) {
  try {
    const u = new URL(rec.legacyUrl);
    const k = u.searchParams.get('k');
    const key = normalizeLookupKey(u.pathname, k);
    if (key) MIGRATION_BY_KEY.set(key, rec);
  } catch {
    // ignore malformed registry URL (caught by validator)
  }
}

export function getMigrationMapSize(): number {
  return MIGRATION_BY_KEY.size;
}

export function evaluateMigrationRequest(
  rawRequestUrl: string,
  config: MigrationRuntimeConfig = {}
): MigrationEvaluationResult {
  const noRedirect = (
    matched: boolean,
    record: UrlMigrationRecord | null,
    reasons: string[]
  ): MigrationEvaluationResult => ({
    matched,
    shouldRedirect: false,
    statusCode: null,
    destinationUrl: null,
    record,
    blockingReasons: reasons,
    preservedTrackingParams: [],
  });

  let parsedUrl: URL;
  try {
    parsedUrl = rawRequestUrl.startsWith('http://') || rawRequestUrl.startsWith('https://')
      ? new URL(rawRequestUrl)
      : new URL(rawRequestUrl, OFFICIAL_SITE_ORIGIN_V2);
  } catch {
    return noRedirect(false, null, ['MALFORMED_REQUEST_URL']);
  }

  // Validate raw query encoding and duplicate `k` parameter
  const kValues = parsedUrl.searchParams.getAll('k');
  if (kValues.length > 1) {
    return noRedirect(false, null, ['DUPLICATE_K_PARAM_BLOCKED']);
  }
  // Check raw query string for invalid percent-encoding (URLSearchParams silently replaces invalid % sequences)
  if (parsedUrl.search.includes('%')) {
    try {
      decodeURIComponent(parsedUrl.search);
    } catch {
      return noRedirect(false, null, ['MALFORMED_PERCENT_ENCODING']);
    }
  }

  const rawK = kValues.length === 1 ? kValues[0] : null;
  if (rawK !== null && !rawK.trim()) {
    return noRedirect(false, null, ['EMPTY_K_PARAM']);
  }

  const lookupKey = normalizeLookupKey(parsedUrl.pathname, rawK);
  if (!lookupKey) {
    return noRedirect(false, null, ['UNNORMALIZABLE_PATH']);
  }

  const record = MIGRATION_BY_KEY.get(lookupKey) ?? null;
  if (!record) {
    return noRedirect(false, null, ['NOT_IN_MIGRATION_REGISTRY']);
  }

  // Enforce all 12 activation conditions
  const reasons: string[] = [];

  // 1. Global flag ON
  if (!config.globalRedirectEnabled) {
    reasons.push('GLOBAL_REDIRECT_FLAG_OFF');
  }
  // 2. Individual approval / active
  const isIndividuallyActive =
    record.redirectStatus === 'ACTIVE' || Boolean(config.activeLegacyUrls?.has(record.legacyUrl));
  if (!isIndividuallyActive) {
    reasons.push('INDIVIDUAL_REDIRECT_INACTIVE');
  }
  // 3. Action must be REDIRECT or MERGE
  if (record.migrationAction !== 'REDIRECT' && record.migrationAction !== 'MERGE') {
    reasons.push(`ACTION_NOT_REDIRECTABLE:${record.migrationAction}`);
  }
  // 4. Valid destination exists and belongs strictly to OFFICIAL_SITE_ORIGIN_V2 (blocks Open Redirect)
  if (!record.targetUrl || !record.targetPageId) {
    reasons.push('MISSING_TARGET_DESTINATION');
  } else if (!record.targetUrl.startsWith(`${OFFICIAL_SITE_ORIGIN_V2}/`)) {
    reasons.push('EXTERNAL_OR_INVALID_TARGET_ORIGIN');
  }

  // 5 & 6. Destination V2 page publication + indexing policy gate
  const targetCandidate = getPageCandidateById(record.targetPageId);
  if (!targetCandidate) {
    reasons.push('TARGET_PAGE_CANDIDATE_NOT_FOUND');
  } else {
    const gate = evaluateV2IndexingGate(targetCandidate, config);
    if (!gate.isRedirectTargetEligible) {
      reasons.push(...gate.blockingReasons.map((r) => `TARGET_GATE:${r}`));
    }
  }

  // 7, 8, 9. Explicit operator approval & independent region/content/search-intent verification
  // CANDIDATE_READY alone NEVER authorizes activation; activeLegacyUrls CANNOT bypass approval.
  const approval = config.operatorApprovalRecords?.get(record.legacyUrl);
  const hasExplicitApproval =
    (record.reviewStatus === 'APPROVED' || Boolean(approval?.approvedBy && approval?.approvedAt)) &&
    Boolean(approval);

  if (record.reviewStatus === 'REVIEW_REQUIRED' || record.reviewStatus === 'FIX_REQUIRED' || record.reviewStatus === 'KEEP_EXISTING') {
    reasons.push(`REVIEW_STATUS_BLOCKED:${record.reviewStatus}`);
  } else if (!hasExplicitApproval) {
    reasons.push(`EXPLICIT_OPERATOR_APPROVAL_REQUIRED:${record.reviewStatus}`);
  }

  if (record.mappingType === 'AMBIGUOUS' || record.mappingType === 'NO_EQUIVALENT') {
    reasons.push(`MAPPING_TYPE_BLOCKED:${record.mappingType}`);
  }
  if (!approval?.regionVerified) {
    reasons.push('REGION_VERIFICATION_REQUIRED');
  }
  if (!approval?.contentIntegrityVerified) {
    reasons.push('CONTENT_INTEGRITY_VERIFICATION_REQUIRED');
  }
  if (!approval?.searchIntentVerified) {
    reasons.push('SEARCH_INTENT_VERIFICATION_REQUIRED');
  }

  // 10. Contact policy compatibility MUST be MATCH
  if (record.contactCompatibility !== 'MATCH') {
    reasons.push(`CONTACT_COMPATIBILITY_BLOCKED:${record.contactCompatibility}`);
  }

  // 10 & 11. Self-redirect loop & chain check
  if (record.targetUrl) {
    const destUrlObj = new URL(record.targetUrl);
    const destKey = normalizeLookupKey(destUrlObj.pathname, destUrlObj.searchParams.get('k'));
    if (destKey === lookupKey) {
      reasons.push('SELF_REDIRECT_LOOP_DETECTED');
    }
    if (destKey && MIGRATION_BY_KEY.has(destKey)) {
      const chained = MIGRATION_BY_KEY.get(destKey)!;
      if (chained.migrationAction === 'REDIRECT' || chained.migrationAction === 'MERGE') {
        reasons.push('REDIRECT_CHAIN_DETECTED');
      }
    }
  }

  // 12. Target live accessibility verification
  if (!record.targetPageId || !config.verifiedAccessiblePageIds?.has(record.targetPageId)) {
    reasons.push('TARGET_ACCESSIBILITY_UNVERIFIED');
  }

  if (reasons.length > 0) {
    return noRedirect(true, record, reasons);
  }

  // Build final destination URL: drop `k` and arbitrary `redirect`/`next`, preserve approved tracking params
  const finalUrl = new URL(record.targetUrl!);
  const preserved: string[] = [];
  for (const [key, value] of parsedUrl.searchParams.entries()) {
    if (APPROVED_TRACKING_PARAMS.has(key)) {
      finalUrl.searchParams.append(key, value);
      preserved.push(key);
    }
  }

  return {
    matched: true,
    shouldRedirect: true,
    statusCode: 301,
    destinationUrl: finalUrl.toString(),
    record,
    blockingReasons: [],
    preservedTrackingParams: preserved,
  };
}

export function auditMigrationLoopsAndChains(): {
  readonly selfLoops: readonly string[];
  readonly chains: readonly string[];
  readonly externalTargets: readonly string[];
} {
  const selfLoops: string[] = [];
  const chains: string[] = [];
  const externalTargets: string[] = [];

  for (const [srcKey, rec] of MIGRATION_BY_KEY.entries()) {
    if (!rec.targetUrl) continue;
    if (!rec.targetUrl.startsWith(`${OFFICIAL_SITE_ORIGIN_V2}/`)) {
      externalTargets.push(rec.legacyUrl);
      continue;
    }
    const u = new URL(rec.targetUrl);
    const destKey = normalizeLookupKey(u.pathname, u.searchParams.get('k'));
    if (destKey === srcKey && (rec.migrationAction === 'REDIRECT' || rec.migrationAction === 'MERGE')) {
      selfLoops.push(rec.legacyUrl);
    } else if (destKey && MIGRATION_BY_KEY.has(destKey)) {
      const nextRec = MIGRATION_BY_KEY.get(destKey)!;
      if (
        (rec.migrationAction === 'REDIRECT' || rec.migrationAction === 'MERGE') &&
        (nextRec.migrationAction === 'REDIRECT' || nextRec.migrationAction === 'MERGE')
      ) {
        chains.push(`${rec.legacyUrl} -> ${rec.targetUrl}`);
      }
    }
  }

  return { selfLoops, chains, externalTargets };
}
