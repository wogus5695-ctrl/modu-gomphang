import type { PageCandidateRecord } from '@/lib/types/v2';
import { OFFICIAL_SITE_ORIGIN_V2 } from '@/data/v2/contact-policy.registry';
import { buildCanonicalUrlV2 } from './url-engine';
import { getRegionById, getServiceById } from './resolver';
import { evaluateV2IndexingGate, type IndexingContextOptions } from './indexing-engine';
import { getHeroSlotForServiceIdV2 } from './hero-slots';

/**
 * Rainguard V2.0 Meta Engine (STEP 05A — ISOLATED)
 * Adapted from Teumsaecare V2.0 lib/seo/meta-engine.ts.
 * - Zero duplicate "| 레인가드 | 레인가드" brand suffix
 * - Service-accurate description (fixes RG-02 waterproof silicone mismatch)
 * - Uses ONLY verified existing local public/ image paths until STEP 06 operator images arrive
 * - Never echoes arbitrary/invalid user inputs into Title/Description/Canonical
 */

export const BRAND_NAME_V2 = '레인가드';

// Verified existing local public/ images for non-service pages;
// SERVICE / SERVICE_AREA use STEP 06 optimized service representative WebP from hero-slots.ts.
const EXISTING_VERIFIED_OG_IMAGES: Readonly<Record<string, { path: string; width: number; height: number; alt: string }>> = {
  default: {
    path: '/web-thumbnail(2).jpg',
    width: 1200,
    height: 630,
    alt: '레인가드 창틀코킹·방수·외벽도색 전문',
  },
};

const SERVICE_DESC_TEMPLATES: Readonly<Record<string, (regionLabel?: string) => string>> = {
  'window-caulking': (r) =>
    r
      ? `${r} 아파트·빌라 창틀코킹 및 창틀누수 보수 안내. 노후 창틀실리콘 전면 제거와 고내후성 실런트 재시공으로 빗물 유입을 차단합니다.`
      : '레인가드 아파트·빌라 창틀코킹 전문 안내. 노후 창틀실리콘 제거부터 고내후성 실런트 기밀 마감까지 정석 시공을 안내합니다.',
  'rooftop-waterproofing': (r) =>
    r
      ? `${r} 옥상방수 및 노후 우레탄 방수층 보수 안내. 옥상 바닥 균열, 들뜸 철거, 배수구 주변 누수 점검과 우레탄 방수 공정을 안내합니다.`
      : '레인가드 옥상방수 전문 안내. 노후 우레탄 방수층 철거, 바닥 연삭, 배수구·파라펫 균열 보수 및 중·상도 방수 시공을 안내합니다.',
  'exterior-wall-waterproofing': (r) =>
    r
      ? `${r} 외벽방수 및 외벽 크랙 보수 안내. 콘크리트 외벽 균열 V-컷팅 보강, 줄눈 보수 및 고성능 침투 발수 코팅 시공을 안내합니다.`
      : '레인가드 외벽방수·외벽보수 전문 안내. 외벽 균열 V-컷팅 보강, 에폭시 씰러, 발수 코팅을 통한 외부 누수 차단 시공을 안내합니다.',
  'building-waterproofing': (r) =>
    r
      ? `${r} 건물방수 및 복합 빗물누수 차단 안내. 옥상·외벽·접합부 등 건물 외부 누수 경로를 종합 진단하고 부위별 맞춤 방수 시공을 안내합니다.`
      : '레인가드 건물방수 전문 안내. 빌라·상가·다가구 건물의 복합 빗물누수 원인을 종합 진단하고 부위별 방수 공정을 안내합니다.',
  'roof-waterproofing': (r) =>
    r
      ? `${r} 지붕방수 및 지붕 틈새 누수 보수 안내. 노후 지붕재·아스팔트 싱글·접합부 누수 점검 및 방수 보수 시공을 안내합니다.`
      : '레인가드 지붕방수 전문 안내. 주택·상가 지붕재 노후와 접합부 틈새 누수를 점검하고 현장 조건에 맞는 지붕방수 시공을 안내합니다.',
  'exterior-painting': (r) =>
    r
      ? `${r} 외벽도색 및 방수성 탄성 도장 안내. 노후 외벽 페인트 박리·초킹 바탕 정리, 미세 균열 퍼티 보수 및 내후성 도장 공정을 안내합니다.`
      : '레인가드 외벽도색 전문 안내. 노후 외벽 바탕 정리, 균열 퍼티 처리, 방수 탄성 페인트 도장을 통한 건물 외관 보호 시공을 안내합니다.',
};

export interface V2GeneratedMetadata {
  readonly valid: boolean;
  readonly title: string;
  readonly description: string;
  readonly canonical: string | null;
  readonly robots: { readonly index: boolean; readonly follow: boolean };
  readonly openGraph: {
    readonly title: string;
    readonly description: string;
    readonly url: string | null;
    readonly siteName: string;
    readonly locale: 'ko_KR';
    readonly type: 'website' | 'article';
    readonly imageUrl: string;
    readonly imageWidth: number;
    readonly imageHeight: number;
    readonly imageAlt: string;
  };
  readonly twitter: {
    readonly card: 'summary_large_image';
    readonly title: string;
    readonly description: string;
    readonly imageUrl: string;
  };
}

function withBrandOnce(baseTitle: string): string {
  const clean = baseTitle.replace(/\s*\|\s*레인가드\s*$/g, '').trim();
  return `${clean} | ${BRAND_NAME_V2}`;
}

export function buildNotFoundMetadataV2(): V2GeneratedMetadata {
  const title = withBrandOnce('페이지를 찾을 수 없습니다');
  const description = '요청하신 페이지를 찾을 수 없습니다.';
  const defImg = EXISTING_VERIFIED_OG_IMAGES.default;
  const img = `${OFFICIAL_SITE_ORIGIN_V2}${defImg.path}`;
  return {
    valid: false,
    title,
    description,
    canonical: null,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      url: null,
      siteName: BRAND_NAME_V2,
      locale: 'ko_KR',
      type: 'website',
      imageUrl: img,
      imageWidth: defImg.width,
      imageHeight: defImg.height,
      imageAlt: defImg.alt,
    },
    twitter: { card: 'summary_large_image', title, description, imageUrl: img },
  };
}

export function buildMetadataForCandidateV2(
  candidate: PageCandidateRecord | null | undefined,
  options?: IndexingContextOptions
): V2GeneratedMetadata {
  if (!candidate) return buildNotFoundMetadataV2();

  const canonical = buildCanonicalUrlV2(candidate.canonicalPathCandidate);
  if (!canonical) return buildNotFoundMetadataV2();

  const gate = evaluateV2IndexingGate(candidate, options);
  const svc = getServiceById(candidate.serviceId);
  const reg = getRegionById(candidate.regionId);

  let rawTitle = '창틀코킹 · 방수 · 외벽도색 전문';
  let description =
    '레인가드는 서울·경기·인천 지역 창틀코킹, 옥상방수, 외벽방수, 건물방수, 지붕방수, 외벽도색 정석 시공을 안내합니다.';

  if (candidate.pageType === 'HOME') {
    rawTitle = '창틀코킹 · 방수 · 외벽도색 전문';
  } else if (candidate.pageType === 'SERVICE_INDEX') {
    rawTitle = '전문 시공 서비스 안내';
    description =
      '레인가드의 6대 전문 서비스(창틀코킹, 옥상방수, 외벽방수, 건물방수, 지붕방수, 외벽도색) 시공 안내를 확인하세요.';
  } else if (candidate.pageType === 'SERVICE' && svc) {
    rawTitle = `${svc.displayName} 전문 시공 안내`;
    description = (SERVICE_DESC_TEMPLATES[svc.serviceId] || (() => description))();
  } else if (candidate.pageType === 'SERVICE_AREA' && svc && reg) {
    const parent = reg.level === 'DONG' ? getRegionById(reg.parentRegionId) : null;
    const regionLabel = parent ? `${parent.name} ${reg.name}` : reg.name;
    rawTitle = `${regionLabel} ${svc.displayName} 시공 안내`;
    description = (SERVICE_DESC_TEMPLATES[svc.serviceId] || (() => description))(regionLabel);
  } else if (candidate.pageType === 'AREA_INDEX') {
    rawTitle = '서울·경기·인천 시공지역 안내';
    description = '서울, 경기, 인천 전 권역의 창틀코킹·방수·외벽도색 시공 안내 지역을 확인해 보세요.';
  } else if (candidate.pageType === 'AREA' && reg) {
    rawTitle = `${reg.fullName} 창틀코킹·방수 시공 안내`;
    description = `${reg.fullName} 지역에서 필요한 창틀코킹, 옥상방수, 외벽방수, 건물방수, 지붕방수, 외벽도색 서비스를 안내합니다.`;
  } else if (candidate.pageType === 'CASE_INDEX') {
    rawTitle = '실제 시공 사례 (포트폴리오)';
    description = '레인가드의 실제 창틀코킹 및 방수 시공 사례와 비포·애프터 결과를 확인해 보세요.';
  } else if (candidate.pageType === 'CASE') {
    rawTitle = '시공 사례 상세 보고서';
    description = '레인가드의 실제 현장 문제 진단과 단계별 시공 과정, 완료 결과를 확인하세요.';
  } else {
    return buildNotFoundMetadataV2();
  }

  const title = withBrandOnce(rawTitle);
  const serviceSlot = svc ? getHeroSlotForServiceIdV2(svc.serviceId) : null;
  const useServiceSlot = Boolean(serviceSlot && serviceSlot.approvedPublicPath);
  const defImg = EXISTING_VERIFIED_OG_IMAGES.default;
  const ogRel = useServiceSlot && serviceSlot?.approvedPublicPath ? serviceSlot.approvedPublicPath : defImg.path;
  const imageWidth = useServiceSlot && serviceSlot ? serviceSlot.width : defImg.width;
  const imageHeight = useServiceSlot && serviceSlot ? serviceSlot.height : defImg.height;
  const imageAlt = useServiceSlot && serviceSlot ? serviceSlot.alt : defImg.alt;
  const imageUrl = `${OFFICIAL_SITE_ORIGIN_V2}${ogRel}`;
  const ogType = candidate.pageType === 'CASE' ? 'article' : 'website';

  return {
    valid: true,
    title,
    description,
    canonical,
    robots: gate.robotsDirective,
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: BRAND_NAME_V2,
      locale: 'ko_KR',
      type: ogType,
      imageUrl,
      imageWidth,
      imageHeight,
      imageAlt,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      imageUrl,
    },
  };
}
