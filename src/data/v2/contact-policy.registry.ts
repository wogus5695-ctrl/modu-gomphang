import type { ContactProfileId, ContactProfileV2 } from '@/lib/types/v2';

/**
 * Rainguard V2.0 Contact Policy Registry (STEP 04 — DATA ONLY)
 * - CT01: 010-7774-5823 (창틀코킹 S01 및 창틀코킹 관련 키워드)
 * - CT02: 010-4667-5568 (방수/도색 S02~S06, 빗물누수, 외벽보수, 메인 및 공통 페이지)
 * - 010-8460-1530: 신규 운영 정책에서 완전 제외
 * - P05 CONFIRMED: 모든 사용자용 페이지에 카카오톡 상담 버튼 노출
 */

export const OFFICIAL_SITE_ORIGIN_V2 = 'https://sinbiroo.co.kr';
export const DEFAULT_CONTACT_PROFILE_ID: ContactProfileId = 'CT02'; // P04 CONFIRMED
export const EXCLUDED_LEGACY_PHONES = ['010-8460-1530'] as const;

export const KAKAO_CHANNEL_CONFIG = {
  // 기존 레인가드 코드(ContactCTA.tsx, layout.tsx)에서 확인된 채널 URL.
  // STEP 05B 착수 전 실제 채널 활성 여부 및 운영 주체 검증 필요(P05 DATA_VERIFICATION_REQUIRED).
  url: 'http://pf.kakao.com/_xkAXxlX',
  exposeOnAllUserPages: true as const,
  verificationStatus: 'DATA_VERIFICATION_REQUIRED' as const,
} as const;

export const CONTACT_POLICY_REGISTRY_V2: Readonly<Record<ContactProfileId, ContactProfileV2>> = {
  CT01: {
    contactProfileId: 'CT01',
    label: '창틀코킹 전문 상담',
    phone: '010-7774-5823',
    phoneHref: 'tel:01077745823',
    enableKakao: true,
    kakaoChannelUrl: KAKAO_CHANNEL_CONFIG.url,
    kakaoChannelVerificationStatus: KAKAO_CHANNEL_CONFIG.verificationStatus,
    scopeDescription: '창틀코킹(S01) 및 관련 키워드(창틀누수, 창틀실리콘, 샷시실리콘)',
  },
  CT02: {
    contactProfileId: 'CT02',
    label: '방수·외벽·빗물누수 및 대표 상담',
    phone: '010-4667-5568',
    phoneHref: 'tel:01046675568',
    enableKakao: true,
    kakaoChannelUrl: KAKAO_CHANNEL_CONFIG.url,
    kakaoChannelVerificationStatus: KAKAO_CHANNEL_CONFIG.verificationStatus,
    scopeDescription:
      '메인 홈페이지, 공통 페이지(/services, /areas, /portfolio), 빗물누수, 외벽보수, 옥상방수(S02), 외벽방수(S03), 건물방수(S04), 지붕방수(S05), 외벽도색(S06)',
  },
};

export const LEGACY_KEYWORD_CONTACT_POLICY: Readonly<Record<string, ContactProfileId>> = {
  창틀코킹: 'CT01',
  창틀누수: 'CT01',
  창틀실리콘: 'CT01',
  샷시실리콘: 'CT01',
  빗물누수: 'CT02',
  외벽보수: 'CT02',
  외벽방수: 'CT02',
  옥상방수: 'CT02',
  건물방수: 'CT02',
  외벽도색: 'CT02',
  지붕방수: 'CT02',
};

export const FOOTER_BUSINESS_ENTITIES_V2 = {
  serviceProvider: {
    role: 'CUSTOMER_SERVICE_AND_FIELD' as const,
    businessName: '하이씰', // STEP 05A 운영자 제공 정보 반영 (실제 계약·CT01/CT02 귀속 관계는 추측 금지)
    representativeName: '권병훈',
    businessNumber: '740-14-02758',
    verificationStatus: 'OBSERVED' as const,
  },
  websiteOperator: {
    role: 'WEBSITE_OPERATOR' as const,
    businessName: '올케어서비스',
    representativeName: '김재현',
    businessNumber: '405-15-02677',
    verificationStatus: 'OBSERVED' as const,
  },
} as const;
