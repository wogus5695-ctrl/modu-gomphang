import type { RainguardServiceDefinition } from '@/lib/types/v2';

/**
 * Rainguard V2.0 Service Registry (STEP 04 — DATA ONLY)
 * P01 CONFIRMED: 6 representative services (S01~S06, aligned with Teumsaecare V2.0).
 * - 기존 레인가드 시공사례 8건(portfolioCases 3건 + waterproofPortfolioCases 5건)을 실제 작업에 맞게 연결.
 * - S06(외벽도색)은 전용 시공사례 미보유 → 타 작업 사례 차용 금지(existingPortfolioIds: []).
 * - S05(지붕방수)는 승인 대표 서비스이나 기존 지역 키워드 미보유 → 자동 전체 확장 금지(APPROVED_EXPANSION_CANDIDATE).
 */

export const SERVICE_REGISTRY_V2: readonly RainguardServiceDefinition[] = [
  {
    serviceCode: 'S01',
    serviceId: 'window-caulking',
    slug: 'window-caulking',
    displayName: '창틀코킹',
    primaryKeyword: '창틀코킹',
    keywordCluster: [
      '창틀코킹',
      '창틀누수',
      '창틀실리콘',
      '샷시실리콘',
      '베란다 창틀코킹',
      '아파트 창틀코킹',
    ],
    legacyKeywordAliases: ['창틀코킹', '창틀누수', '창틀실리콘', '샷시실리콘'],
    contactProfileId: 'CT01',
    heroSlotId: 'H01',
    relatedServiceIds: ['exterior-wall-waterproofing', 'building-waterproofing'],
    existingPortfolioIds: [
      'bucheon-sangdong-apartment',
      'incheon-guwol-apartment',
      'seocho-bangbae-apartment',
    ],
    contentSpecReference: 'SERVICE_SPEC_S01_WINDOW_CAULKING',
    serviceCoverage: 'EXISTING_CONFIRMED',
    publicationStatus: 'UNPUBLISHED_CANDIDATE',
    displayOrder: 1,
    active: true,
  },
  {
    serviceCode: 'S02',
    serviceId: 'rooftop-waterproofing',
    slug: 'rooftop-waterproofing',
    displayName: '옥상방수',
    primaryKeyword: '옥상방수',
    keywordCluster: ['옥상방수', '옥상누수', '옥상 우레탄방수', '옥상 바닥 균열 보수'],
    legacyKeywordAliases: ['옥상방수'],
    contactProfileId: 'CT02',
    heroSlotId: 'H02',
    relatedServiceIds: ['building-waterproofing', 'roof-waterproofing', 'exterior-wall-waterproofing'],
    existingPortfolioIds: ['waterproof-case-2'],
    contentSpecReference: 'SERVICE_SPEC_S02_ROOFTOP_WATERPROOFING',
    serviceCoverage: 'EXISTING_CONFIRMED',
    publicationStatus: 'UNPUBLISHED_CANDIDATE',
    displayOrder: 2,
    active: true,
  },
  {
    serviceCode: 'S03',
    serviceId: 'exterior-wall-waterproofing',
    slug: 'exterior-wall-waterproofing',
    displayName: '외벽방수',
    primaryKeyword: '외벽방수',
    keywordCluster: [
      '외벽방수',
      '외벽보수',
      '외벽 크랙 보수',
      '외벽 균열 보강',
      '외벽 발수 코팅',
      '외벽누수',
    ],
    legacyKeywordAliases: ['외벽방수', '외벽보수'], // P03 CONFIRMED: 외벽보수 -> S03 통합
    contactProfileId: 'CT02',
    heroSlotId: 'H03',
    relatedServiceIds: ['building-waterproofing', 'exterior-painting', 'window-caulking'],
    existingPortfolioIds: ['waterproof-case-3'],
    contentSpecReference: 'SERVICE_SPEC_S03_EXTERIOR_WALL_WATERPROOFING',
    serviceCoverage: 'EXISTING_CONFIRMED',
    publicationStatus: 'UNPUBLISHED_CANDIDATE',
    displayOrder: 3,
    active: true,
  },
  {
    serviceCode: 'S04',
    serviceId: 'building-waterproofing',
    slug: 'building-waterproofing',
    displayName: '건물방수',
    primaryKeyword: '건물방수',
    keywordCluster: [
      '건물방수',
      '건물 누수 보수',
      '빗물누수 차단',
      '빌라·상가 복합 누수',
      '화단 방수',
    ],
    legacyKeywordAliases: ['건물방수'],
    contactProfileId: 'CT02',
    heroSlotId: 'H04',
    relatedServiceIds: ['exterior-wall-waterproofing', 'rooftop-waterproofing', 'roof-waterproofing'],
    existingPortfolioIds: ['waterproof-case-1', 'waterproof-case-5'],
    contentSpecReference: 'SERVICE_SPEC_S04_BUILDING_WATERPROOFING',
    serviceCoverage: 'EXISTING_CONFIRMED',
    publicationStatus: 'UNPUBLISHED_CANDIDATE',
    displayOrder: 4,
    active: true,
  },
  {
    serviceCode: 'S05',
    serviceId: 'roof-waterproofing',
    slug: 'roof-waterproofing',
    displayName: '지붕방수',
    primaryKeyword: '지붕방수',
    keywordCluster: ['지붕방수', '지붕누수', '지붕 틈새 보수', '아스팔트 싱글 방수'],
    legacyKeywordAliases: [], // 기존 지역 키워드 없음 -> 자동 전체 지역 확장 금지
    contactProfileId: 'CT02',
    heroSlotId: 'H05',
    relatedServiceIds: ['rooftop-waterproofing', 'building-waterproofing'],
    existingPortfolioIds: ['waterproof-case-4'],
    contentSpecReference: 'SERVICE_SPEC_S05_ROOF_WATERPROOFING',
    serviceCoverage: 'APPROVED_EXPANSION_CANDIDATE',
    publicationStatus: 'UNPUBLISHED_CANDIDATE',
    displayOrder: 5,
    active: true,
  },
  {
    serviceCode: 'S06',
    serviceId: 'exterior-painting',
    slug: 'exterior-painting',
    displayName: '외벽도색',
    primaryKeyword: '외벽도색',
    keywordCluster: ['외벽도색', '외벽도장', '외벽페인트', '방수 탄성 페인트', '건물 외관 도장'],
    legacyKeywordAliases: ['외벽도색'],
    contactProfileId: 'CT02',
    heroSlotId: 'H06',
    relatedServiceIds: ['exterior-wall-waterproofing', 'building-waterproofing'],
    existingPortfolioIds: [], // 전용 시공사례 미보유(타 서비스 사례 차용 금지)
    contentSpecReference: 'SERVICE_SPEC_S06_EXTERIOR_PAINTING',
    serviceCoverage: 'EXISTING_CONFIRMED',
    publicationStatus: 'UNPUBLISHED_CANDIDATE',
    displayOrder: 6,
    active: true,
  },
];

export function getServiceByIdV2(serviceId: string): RainguardServiceDefinition | undefined {
  return SERVICE_REGISTRY_V2.find((s) => s.serviceId === serviceId);
}

export function getServiceByCodeV2(serviceCode: string): RainguardServiceDefinition | undefined {
  return SERVICE_REGISTRY_V2.find((s) => s.serviceCode === serviceCode);
}
