import type { HeroSlotId } from '@/lib/types/v2';

/**
 * Rainguard V2.0 7-Slot Hero & Service Card Image Registry (STEP 06)
 * Adapted from Teumsaecare V2.0 content/media/hero-slots.ts.
 * - H00 preserves existing main Hero (/hero-caulking.jpg).
 * - H01~H06 connect verified WebP derivatives in public/images/v2/services/.
 * - All 6 scenes visually verified against actual construction photos.
 * - Image readiness is strictly independent of PageDocument publication approval.
 */

export interface RainguardHeroSlotDefinition {
  readonly slotId: HeroSlotId;
  readonly serviceId: string | null;
  readonly label: string;
  readonly aspectRatio: '16/10';
  readonly objectFit: 'cover';
  readonly heroObjectPosition: string;
  readonly cardObjectPosition: string;
  readonly desktopObjectPosition: string;
  readonly mobileObjectPosition: string;
  readonly overlayGradient: string;
  readonly imageStatus: 'EXISTING_MAIN' | 'OPTIMIZED_READY' | 'PENDING_STEP_06';
  readonly approvedPublicPath: string | null;
  readonly width: number;
  readonly height: number;
  readonly alt: string;
  readonly sourceFile: string | null;
  readonly sourceHash: string | null;
  readonly cropRiskNote: string;
}

export const RAINGUARD_BRAND_BLUE_HEX = '#2563eb';

const RAINGUARD_HERO_OVERLAY =
  'linear-gradient(135deg, rgba(15,23,42,0.88) 0%, rgba(37,99,235,0.78) 58%, rgba(15,23,42,0.90) 100%)';

export const RAINGUARD_HERO_SLOTS_V2: Readonly<Record<HeroSlotId, RainguardHeroSlotDefinition>> = {
  H00: {
    slotId: 'H00',
    serviceId: null,
    label: '메인 홈페이지 (기존 Hero 보호)',
    aspectRatio: '16/10',
    objectFit: 'cover',
    heroObjectPosition: 'center center',
    cardObjectPosition: 'center center',
    desktopObjectPosition: 'center center',
    mobileObjectPosition: 'center center',
    overlayGradient: RAINGUARD_HERO_OVERLAY,
    imageStatus: 'EXISTING_MAIN',
    approvedPublicPath: '/hero-caulking.jpg',
    width: 1200,
    height: 800,
    alt: '레인가드 아파트 창틀코킹 및 방수 전문 시공',
    sourceFile: null,
    sourceHash: null,
    cropRiskNote: '기존 메인 Hero 이미지 원형 유지',
  },
  H01: {
    slotId: 'H01',
    serviceId: 'window-caulking',
    label: '창틀코킹 대표 이미지',
    aspectRatio: '16/10',
    objectFit: 'cover',
    heroObjectPosition: 'center 45%',
    cardObjectPosition: 'center 45%',
    desktopObjectPosition: 'center 45%',
    mobileObjectPosition: 'center 45%',
    overlayGradient: RAINGUARD_HERO_OVERLAY,
    imageStatus: 'OPTIMIZED_READY',
    approvedPublicPath: '/images/v2/services/window-caulking.webp',
    width: 1400,
    height: 1400,
    alt: '로프 작업자가 건물 외벽 창틀에 실리콘 코킹 보수 작업을 진행하는 모습',
    sourceFile: '창틀코킹.jpg',
    sourceHash: '3DBBA9555BBB8AD2A51D1128E3D9D1064046482D9E20143EE80D6C611C5EC7F2',
    cropRiskNote: '1:1 정사각형(1400x1400 WebP) — center 45% 기준 작업자 헬멧·손·창틀 접합부 보존 확인',
  },
  H02: {
    slotId: 'H02',
    serviceId: 'rooftop-waterproofing',
    label: '옥상방수 대표 이미지',
    aspectRatio: '16/10',
    objectFit: 'cover',
    heroObjectPosition: 'center 55%',
    cardObjectPosition: 'center 55%',
    desktopObjectPosition: 'center 55%',
    mobileObjectPosition: 'center 55%',
    overlayGradient: RAINGUARD_HERO_OVERLAY,
    imageStatus: 'OPTIMIZED_READY',
    approvedPublicPath: '/images/v2/services/rooftop-waterproofing.webp',
    width: 1600,
    height: 1200,
    alt: '시공 기술자들이 옥상 바닥에 녹색 우레탄 방수 도막을 롤러로 도포하는 현장',
    sourceFile: '옥상방수.JPG',
    sourceHash: '8D82D64EC8BE16A7E204FB5D54D9D63CC8D9FC981444707475C6EBEED2A09299',
    cropRiskNote: '4:3 가로형(1600x1200 WebP) — 16:10 크롭 위험 LOW, 롤러·바닥 도막 핵심 부위 보존',
  },
  H03: {
    slotId: 'H03',
    serviceId: 'exterior-wall-waterproofing',
    label: '외벽방수 대표 이미지',
    aspectRatio: '16/10',
    objectFit: 'cover',
    heroObjectPosition: 'center 25%',
    cardObjectPosition: 'center 25%',
    desktopObjectPosition: 'center 25%',
    mobileObjectPosition: 'center 25%',
    overlayGradient: RAINGUARD_HERO_OVERLAY,
    imageStatus: 'OPTIMIZED_READY',
    approvedPublicPath: '/images/v2/services/exterior-wall-waterproofing.webp',
    width: 1050,
    height: 1400,
    alt: '로프 작업자가 건물 외벽에 발수·방수 코팅제를 분사 시공하는 모습',
    sourceFile: '외벽방수.jpg',
    sourceHash: 'B2062E0F13F56454D9908425988C8C1B454A68E24AC99BE7C73DF25C090DE99E',
    cropRiskNote: '3:4 세로형(1050x1400 WebP, 무확대) — center 25%로 상단 작업자·외벽 분사 장면 보존 및 우하단 가림 배제(향후 가로형 원본 대체 권장)',
  },
  H04: {
    slotId: 'H04',
    serviceId: 'building-waterproofing',
    label: '건물방수 대표 이미지',
    aspectRatio: '16/10',
    objectFit: 'cover',
    heroObjectPosition: 'center 35%',
    cardObjectPosition: 'center 35%',
    desktopObjectPosition: 'center 35%',
    mobileObjectPosition: 'center 35%',
    overlayGradient: RAINGUARD_HERO_OVERLAY,
    imageStatus: 'OPTIMIZED_READY',
    approvedPublicPath: '/images/v2/services/building-waterproofing.webp',
    width: 1400,
    height: 1050,
    alt: '고소작업차를 이용해 다세대 건물 외벽 및 상부 종합 방수 보수를 진행하는 현장',
    sourceFile: '건물방수.jpg',
    sourceHash: '9C3E3992BF59C644123A728C4056505F81AF783E518248D292AC6A8E4E9BF3BB',
    cropRiskNote: '4:3 가로형(1400x1050 WebP, 무확대) — center 35%로 고소작업차 및 건물 외벽 핵심 영역 보존',
  },
  H05: {
    slotId: 'H05',
    serviceId: 'roof-waterproofing',
    label: '지붕방수 대표 이미지',
    aspectRatio: '16/10',
    objectFit: 'cover',
    heroObjectPosition: 'center 45%',
    cardObjectPosition: 'center 45%',
    desktopObjectPosition: 'center 45%',
    mobileObjectPosition: 'center 45%',
    overlayGradient: RAINGUARD_HERO_OVERLAY,
    imageStatus: 'OPTIMIZED_READY',
    approvedPublicPath: '/images/v2/services/roof-waterproofing.webp',
    width: 1400,
    height: 1050,
    alt: '아스팔트 싱글 경사 지붕 표면에 지붕 전용 방수 도료를 도포하는 시공 현장',
    sourceFile: '지붕방수.JPEG',
    sourceHash: '7B2D8098BA240CBABBCA73A28669E9C2099948A0E0C099485B66C7EB36EB79E8',
    cropRiskNote: '4:3 가로형(1400x1050 WebP) — 16:10 크롭 위험 LOW, 싱글 지붕 및 방수 도료 용기 보존',
  },
  H06: {
    slotId: 'H06',
    serviceId: 'exterior-painting',
    label: '외벽도색 대표 이미지',
    aspectRatio: '16/10',
    objectFit: 'cover',
    heroObjectPosition: 'center 45%',
    cardObjectPosition: 'center 45%',
    desktopObjectPosition: 'center 45%',
    mobileObjectPosition: 'center 45%',
    overlayGradient: RAINGUARD_HERO_OVERLAY,
    imageStatus: 'OPTIMIZED_READY',
    approvedPublicPath: '/images/v2/services/exterior-painting.webp',
    width: 1600,
    height: 1200,
    alt: '고소작업차를 이용해 건물 외벽과 상단 난간을 노란색 외벽 페인트로 재도장하는 모습',
    sourceFile: '외벽도색.jpg',
    sourceHash: '97E74B8556A7783807C778935B38B7A0DDD1F21A10748E13A53CB6F61A860A74',
    cropRiskNote: '4:3 가로형(1600x1200 WebP) — 16:10 크롭 위험 LOW, 외벽 도장면 및 고소작업대 보존',
  },
};

export function getHeroSlotByIdV2(slotId: HeroSlotId): RainguardHeroSlotDefinition {
  return RAINGUARD_HERO_SLOTS_V2[slotId] ?? RAINGUARD_HERO_SLOTS_V2.H00;
}

export function getHeroSlotForServiceIdV2(serviceId: string): RainguardHeroSlotDefinition {
  const found = Object.values(RAINGUARD_HERO_SLOTS_V2).find((s) => s.serviceId === serviceId);
  return found ?? RAINGUARD_HERO_SLOTS_V2.H00;
}
