import type { ContactProfileId, ContactProfileV2 } from '@/lib/types/v2';
import {
  CONTACT_POLICY_REGISTRY_V2,
  DEFAULT_CONTACT_PROFILE_ID,
  LEGACY_KEYWORD_CONTACT_POLICY,
} from '@/data/v2/contact-policy.registry';

/**
 * Rainguard V2.0 Single Source of Truth Contact Resolver (STEP 05B)
 * - S01 (창틀코킹/창틀누수/창틀실리콘/샷시실리콘) -> CT01 (010-7774-5823)
 * - S02~S06, 빗물누수, 외벽보수, 메인, 공통 페이지 -> CT02 (010-4667-5568)
 * - 010-8460-1530 strictly excluded
 * - KakaoTalk CTA (http://pf.kakao.com/_xkAXxlX) enabled on ALL user-facing pages
 * - Deterministic on both Server (SSR) and Client (Hydration)
 */

const CT01_PATH_PREFIXES = ['/services/window-caulking', '/window-caulking'] as const;

export function resolveContactProfileIdForRouteV2(
  pathname: string,
  kParam?: string | null
): ContactProfileId {
  const cleanPath = (pathname || '/').replace(/\/+/g, '/').replace(/\/$/, '') || '/';

  // 1. Legacy query URL (/?k=지역-작업명)
  if (cleanPath === '/' && kParam) {
    let decoded = kParam;
    try {
      decoded = decodeURIComponent(kParam);
    } catch {
      decoded = kParam;
    }
    const normalized = decoded.trim().replace(/\s+/g, '-');
    const parts = normalized.split('-').filter(Boolean);
    const serviceToken = parts[parts.length - 1] ?? '';

    if (serviceToken && serviceToken in LEGACY_KEYWORD_CONTACT_POLICY) {
      return LEGACY_KEYWORD_CONTACT_POLICY[serviceToken];
    }
    // Check substring match for known CT01 keywords ONLY if not 빗물누수
    if (!normalized.includes('빗물누수')) {
      for (const kw of ['창틀코킹', '창틀누수', '창틀실리콘', '샷시실리콘']) {
        if (normalized.endsWith(kw)) return 'CT01';
      }
    }
    return DEFAULT_CONTACT_PROFILE_ID; // CT02
  }

  // 2. Main page (/) without k -> CT02 (P04 CONFIRMED)
  if (cleanPath === '/') {
    return DEFAULT_CONTACT_PROFILE_ID;
  }

  // 3. Path-based window-caulking routes -> CT01
  if (
    CT01_PATH_PREFIXES.some(
      (prefix) => cleanPath === prefix || cleanPath.startsWith(`${prefix}/`)
    )
  ) {
    return 'CT01';
  }

  // 4. All other services (S02~S06, leak-repair) & common pages (/services, /areas, /portfolio) -> CT02
  return DEFAULT_CONTACT_PROFILE_ID;
}

export function resolveContactForRouteV2(
  pathname: string,
  kParam?: string | null
): ContactProfileV2 {
  const profileId = resolveContactProfileIdForRouteV2(pathname, kParam);
  return CONTACT_POLICY_REGISTRY_V2[profileId];
}
