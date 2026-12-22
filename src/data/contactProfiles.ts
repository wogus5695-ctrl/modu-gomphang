import { resolveContactForRouteV2 } from '@/lib/v2/contact-resolver';
import {
  CONTACT_POLICY_REGISTRY_V2,
  KAKAO_CHANNEL_CONFIG,
} from '@/data/v2/contact-policy.registry';

/**
 * 레인가드 상담 프로필 데이터 정의 (STEP 05B — CT01/CT02 단일 정본 연결)
 * - CT01: 010-7774-5823 (창틀코킹/창틀누수/창틀실리콘/샷시실리콘)
 * - CT02: 010-4667-5568 (빗물누수/외벽보수/방수/외벽도색/메인/공통 페이지)
 * - 기존 010-8460-1530 제외, 모든 사용자용 페이지 카카오톡 상담 노출 (P05 CONFIRMED)
 */

export interface ContactProfile {
  id: string;
  name: string;
  phone: string;
  phoneHref: string;
  enableKakao: boolean;
  kakaoUrl: string;
  description: string;
}

export const CONTACT_PROFILES: Record<string, ContactProfile> = {
  CT01: {
    id: 'CT01',
    name: CONTACT_POLICY_REGISTRY_V2.CT01.label,
    phone: CONTACT_POLICY_REGISTRY_V2.CT01.phone,
    phoneHref: CONTACT_POLICY_REGISTRY_V2.CT01.phoneHref,
    enableKakao: true,
    kakaoUrl: KAKAO_CHANNEL_CONFIG.url,
    description: CONTACT_POLICY_REGISTRY_V2.CT01.scopeDescription,
  },
  CT02: {
    id: 'CT02',
    name: CONTACT_POLICY_REGISTRY_V2.CT02.label,
    phone: CONTACT_POLICY_REGISTRY_V2.CT02.phone,
    phoneHref: CONTACT_POLICY_REGISTRY_V2.CT02.phoneHref,
    enableKakao: true,
    kakaoUrl: KAKAO_CHANNEL_CONFIG.url,
    description: CONTACT_POLICY_REGISTRY_V2.CT02.scopeDescription,
  },
  // Legacy key compatibility aliases mapped strictly to CT01/CT02 (zero 010-8460-1530)
  default: {
    id: 'CT02',
    name: CONTACT_POLICY_REGISTRY_V2.CT02.label,
    phone: CONTACT_POLICY_REGISTRY_V2.CT02.phone,
    phoneHref: CONTACT_POLICY_REGISTRY_V2.CT02.phoneHref,
    enableKakao: true,
    kakaoUrl: KAKAO_CHANNEL_CONFIG.url,
    description: CONTACT_POLICY_REGISTRY_V2.CT02.scopeDescription,
  },
  waterproof: {
    id: 'CT02',
    name: CONTACT_POLICY_REGISTRY_V2.CT02.label,
    phone: CONTACT_POLICY_REGISTRY_V2.CT02.phone,
    phoneHref: CONTACT_POLICY_REGISTRY_V2.CT02.phoneHref,
    enableKakao: true,
    kakaoUrl: KAKAO_CHANNEL_CONFIG.url,
    description: CONTACT_POLICY_REGISTRY_V2.CT02.scopeDescription,
  },
};

export function getContactProfile(profileId: string): ContactProfile {
  return CONTACT_PROFILES[profileId] || CONTACT_PROFILES.CT02;
}

export function resolveContactInfo(
  pathname: string,
  kParam: string | null | undefined
): {
  contactProfileId: 'CT01' | 'CT02';
  phone: string;
  phoneHref: string;
  enableKakao: true;
  kakaoUrl: string;
} {
  const resolved = resolveContactForRouteV2(pathname, kParam);
  return {
    contactProfileId: resolved.contactProfileId,
    phone: resolved.phone,
    phoneHref: resolved.phoneHref,
    enableKakao: true,
    kakaoUrl: resolved.kakaoChannelUrl,
  };
}
