import type { RainguardServiceDefinition, RegionDefinitionV2 } from '@/lib/types/v2';
import { BRAND_HUB_CONTENT } from '@/data/brandHub';
import { portfolioCases, waterproofPortfolioCases, type PortfolioCase } from '@/data/portfolio';
import type { V2VisibleFaqItem } from './schema-engine';

/**
 * Rainguard V2.0 Existing Content Reuse Adapter (STEP 05B)
 * - Reuses existing Rainguard portfolio cases (strictly matched by service.existingPortfolioIds).
 * - Blocks wrong-service fallback (e.g., S06 exterior-painting never borrows waterproof/caulking cases).
 * - Prepares typed RegionalManuscriptSlotV2 interface for STEP 07~08 Gemini manuscripts without fabricating text.
 */

export interface RegionalManuscriptSlotV2 {
  readonly status: 'PENDING_STEP_07_08';
  readonly serviceId: string;
  readonly regionId: string;
  readonly manuscriptBody: null;
  readonly note: string;
}

export interface ServiceContentSpecV2 {
  readonly serviceId: string;
  readonly headlineSummary: string;
  readonly scopeItems: readonly string[];
  readonly processSteps: readonly { readonly title: string; readonly description: string }[];
  readonly costFactors: readonly string[];
  readonly faqs: readonly V2VisibleFaqItem[];
  readonly heroImageSrc: string;
  readonly processImageSrc: string;
  readonly isWaterproofStyle: boolean;
}

const ALL_EXISTING_PORTFOLIO: readonly PortfolioCase[] = [
  ...portfolioCases,
  ...waterproofPortfolioCases,
];

const PORTFOLIO_BY_ID = new Map<string, PortfolioCase>(
  ALL_EXISTING_PORTFOLIO.map((c) => [c.id, c])
);

const SERVICE_CONTENT_SPECS: Readonly<Record<string, ServiceContentSpecV2>> = {
  'window-caulking': {
    serviceId: 'window-caulking',
    headlineSummary:
      '아파트·빌라 외벽 창틀 실리콘 노후와 미세 균열로 발생하는 빗물누수를 기존 실리콘 완전 제거 및 창호 전용 실런트 재시공으로 해결합니다.',
    scopeItems: [
      '기존 경화·들뜸 실리콘 완전 제거 및 접착면 이물질 정리',
      '프라이머 도포 후 창호 전용 변성 실리콘 두툼한 충진 마감',
      '베란다·거실·안방·주방 외부 샷시 테두리 빗물 유입 차단',
      '시공 완료 후 누수 취약 부위 최종 점검 및 사후 관리 안내',
    ],
    processSteps: BRAND_HUB_CONTENT.workProcess,
    costFactors: BRAND_HUB_CONTENT.costFactors,
    faqs: BRAND_HUB_CONTENT.faqs,
    heroImageSrc: '/hero-caulking.jpg',
    processImageSrc: '/process-caulking.jpg',
    isWaterproofStyle: false,
  },
  'rooftop-waterproofing': {
    serviceId: 'rooftop-waterproofing',
    headlineSummary:
      '옥상 바닥 균열, 들뜸, 배수구 주변 누수로 인한 천장 빗물 침투를 표면 정리·균열 보수·우레탄/방수 도막 시공으로 체계적으로 차단합니다.',
    scopeItems: [
      '옥상 바닥 노후 방수층 및 이물질 고압 정리·건조',
      '바닥 균열부 V컷팅 보수 및 우수관·파라펫 취약부 실링 보강',
      '하도 프라이머·중도 방수층·상도 보호 코팅 단계별 도포',
      '물고임 구간 및 배수 경로 점검을 통한 재누수 예방',
    ],
    processSteps: [
      { title: '옥상 누수 원인 점검', description: '바닥 균열, 파라펫 접합부, 우수관 주변 누수 경로를 확인합니다.' },
      { title: '바탕 정리 및 균열 보수', description: '들뜬 기존 도막을 제거하고 크랙 부위를 전용 보수재로 충진합니다.' },
      { title: '하도·중도·상도 방수 시공', description: '규정 도막 두께를 준수해 방수층과 내후성 상도 코팅을 시공합니다.' },
      { title: '최종 마감 및 배수 확인', description: '취약 부위 마감 상태와 배수 흐름을 확인하고 시공을 마무리합니다.' },
    ],
    costFactors: [
      '옥상 시공 면적(평수) 및 바닥 바탕면 손상 정도',
      '기존 방수층 철거 및 바탕 정리 범위',
      '파라펫·우수관·구조물 주변 보강 작업량',
      '현장 접근성 및 자재 양중 조건',
    ],
    faqs: [
      {
        question: '옥상방수는 비가 온 직후에도 바로 시공할 수 있나요?',
        answer: '바닥면 함수율이 높으면 방수층 들뜸 원인이 될 수 있어 충분한 건조 상태를 확인한 뒤 시공 일정을 안내해 드립니다.',
      },
      {
        question: '부분 보수와 전체 옥상방수 중 어떤 시공이 적합한가요?',
        answer: '현장 사진과 바닥 노후 상태를 확인해 국소 균열 보수가 가능한지, 전체 방수층 재시공이 필요한지 정확히 안내해 드립니다.',
      },
    ],
    heroImageSrc: '/waterproof-thumbnail.jpg',
    processImageSrc: '/waterproof-thumbnail.jpg',
    isWaterproofStyle: true,
  },
  'exterior-wall-waterproofing': {
    serviceId: 'exterior-wall-waterproofing',
    headlineSummary:
      '외벽 크랙, 벽돌·석재 줄눈 탈락, 조인트 틈새로 스며드는 빗물을 외벽보수(균열 보강)와 침투성 발수·방수 코팅으로 차단합니다.',
    scopeItems: [
      '외벽 미세·구조 균열(크랙) 보수 및 탄성 실런트 충진',
      '외벽보수(탈락 모르타르·줄눈 보강) 및 창호 주변 접합부 점검',
      '적벽돌·드라이비트·콘크리트 마감재별 맞춤 발수·방수 도포',
      '로프·고소 작업 안전 기준 준수 및 외벽 전체 누수 경로 차단',
    ],
    processSteps: [
      { title: '외벽 균열 및 누수 진단', description: '외벽 크랙, 줄눈 손상, 코킹 이음부 등 빗물 유입 경로를 파악합니다.' },
      { title: '외벽보수 및 크랙 보강', description: '균열 부위 이물질을 제거하고 외벽 전용 보수재로 탄탄히 보강합니다.' },
      { title: '발수·방수 코팅 시공', description: '외벽 재질에 적합한 발수제 또는 방수 코팅재를 균일하게 도포합니다.' },
      { title: '마감 검수 및 안내', description: '시공 부위 접착 및 방수 마감 상태를 점검하고 관리 방법을 안내합니다.' },
    ],
    costFactors: [
      '건물 층수, 외벽 면적 및 외장재 종류(벽돌·콘크리트·드라이비트 등)',
      '외벽보수(크랙 보수·줄눈 보강) 범위와 손상 정도',
      '로프 작업 또는 스카이장비 사용 여부',
      '작업 동선 및 현장 안전 확보 조건',
    ],
    faqs: [
      {
        question: '외벽보수와 외벽방수를 함께 진행해야 하나요?',
        answer: '균열이 있는 상태에서 발수제만 도포하면 틈새로 빗물이 다시 유입될 수 있어, 외벽보수(크랙 보강) 후 방수·발수 시공을 함께 진행하는 것이 안전합니다.',
      },
      {
        question: '비 오는 날 벽면 안쪽이 젖는 증상도 외벽방수로 해결되나요?',
        answer: '외벽 크랙이나 줄눈 노후가 원인인 경우 외벽보수 및 방수 시공으로 해결되며, 현장 점검을 통해 창틀·옥상 등 복합 원인 여부도 함께 확인합니다.',
      },
    ],
    heroImageSrc: '/waterproof-thumbnail.jpg',
    processImageSrc: '/waterproof-thumbnail.jpg',
    isWaterproofStyle: true,
  },
  'building-waterproofing': {
    serviceId: 'building-waterproofing',
    headlineSummary:
      '빌라·상가·단독주택의 외벽, 옥상, 지하, 화단 등 복합적인 빗물누수 원인을 정밀 점검하고 건물 구조에 맞춘 종합 건물방수 시공을 진행합니다.',
    scopeItems: [
      '복합 빗물누수(외벽·옥상·계단실·화단·지하) 원인별 정밀 진단',
      '구조물 이음부·균열부 보강 및 방수층 재형성',
      '빗물 유입 경로 차단을 위한 부위별 맞춤 방수 공법 적용',
      '장마·태풍 대비 취약부 집중 보강 및 사후 점검 안내',
    ],
    processSteps: [
      { title: '복합 누수 경로 점검', description: '실내 누수 흔적과 외부 구조물을 대조해 빗물 유입 지점을 특정합니다.' },
      { title: '바탕 정리 및 취약부 보수', description: '손상된 마감재와 균열을 정리하고 방수 기초면을 안정화합니다.' },
      { title: '부위별 맞춤 건물방수 시공', description: '옥상·외벽·화단·지하 등 부위 특성에 맞는 방수 자재를 시공합니다.' },
      { title: '마감 점검 및 사후 관리', description: '누수 취약 구간 마감 상태를 최종 확인하고 관리 요령을 안내합니다.' },
    ],
    costFactors: [
      '누수 발생 부위 수(외벽·옥상·화단·지하 등 복합 여부)',
      '건물 규모, 시공 면적 및 구조적 난이도',
      '적용 방수 공법 및 보수 자재 사양',
      '현장 접근성 및 작업 장비 필요 여부',
    ],
    faqs: [
      {
        question: '비가 올 때마다 천장이나 벽면에서 빗물누수가 발생하는데 어디가 원인인지 모릅니다.',
        answer: '건물 누수는 옥상·외벽·창틀 등 여러 경로가 겹치는 경우가 많습니다. 현장 사진과 증상을 먼저 공유해 주시면 점검 범위를 정확히 안내해 드립니다.',
      },
      {
        question: '상가나 다가구 빌라 건물 전체 방수도 상담 가능한가요?',
        answer: '네, 단독주택·빌라·상가 등 건물 규모와 누수 부위에 맞춰 부분 보수부터 전체 건물방수까지 맞춤 견적을 안내해 드립니다.',
      },
    ],
    heroImageSrc: '/waterproof-thumbnail.jpg',
    processImageSrc: '/waterproof-thumbnail.jpg',
    isWaterproofStyle: true,
  },
  'roof-waterproofing': {
    serviceId: 'roof-waterproofing',
    headlineSummary:
      '경사 지붕, 아스팔트 싱글, 기와·판넬 지붕의 노후 틈새와 이음부 누수를 지붕 재질에 맞는 전용 방수·실링 공법으로 차단합니다.',
    scopeItems: [
      '지붕재(싱글·판넬·슬래브) 들뜸 및 파손 구간 점검·보수',
      '용마루·처마·배수홈통·관통부 틈새 전용 방수 실링',
      '지붕 경사면 누수 취약부 방수 도막 및 보강 시트 시공',
      '강풍·집중호우 대비 지붕 이음부 마감 보강',
    ],
    processSteps: [
      { title: '지붕 상태 및 누수 구간 확인', description: '지붕재 노후도, 틈새, 배수홈통 주변 누수 원인을 점검합니다.' },
      { title: '이물질 정리 및 파손부 보수', description: '이끼·먼지·들뜬 자재를 정리하고 틈새를 보강합니다.' },
      { title: '지붕 전용 방수 시공', description: '지붕 재질에 적합한 방수 도료 및 실링재로 꼼꼼히 시공합니다.' },
      { title: '배수 및 마감 최종 점검', description: '우수 흐름과 취약부 마감 상태를 확인하고 마무리합니다.' },
    ],
    costFactors: [
      '지붕 형태(경사도) 및 마감재 종류(싱글·판넬·기와 등)',
      '시공 면적 및 파손·들뜸 보수 범위',
      '안전 설비 및 고소 작업 접근 조건',
    ],
    faqs: [
      {
        question: '아스팔트 싱글이나 판넬 지붕도 방수 시공이 가능한가요?',
        answer: '지붕 재질과 손상 상태에 따라 틈새 보강 및 전용 방수 공법을 적용하며, 현장 사진 확인 후 적합한 시공 방식을 안내해 드립니다.',
      },
    ],
    heroImageSrc: '/waterproof-thumbnail.jpg',
    processImageSrc: '/waterproof-thumbnail.jpg',
    isWaterproofStyle: true,
  },
  'exterior-painting': {
    serviceId: 'exterior-painting',
    headlineSummary:
      '노후된 건물 외벽의 변색·박리·미세 크랙을 바탕 정리와 균열 보수 후 내후성 방수 탄성 페인트로 깔끔하게 재도장합니다.',
    scopeItems: [
      '노후 도막·이물질 정리 및 외벽 균열 퍼티 보수',
      '부착력 강화를 위한 외벽 전용 하도(바인더/프라이머) 도포',
      '내후성·방수 기능성 외벽 도료 균일 도장',
      '건물 외관 보호 및 창호·주변 보양 작업 철저 준수',
    ],
    processSteps: [
      { title: '외벽 상태 확인 및 보양', description: '외벽 박리·균열 상태를 점검하고 창호 및 주변을 보양합니다.' },
      { title: '바탕 정리 및 크랙 보수', description: '들뜬 구도막을 제거하고 균열 부위를 깔끔하게 보수합니다.' },
      { title: '하도·상도 외벽도색 시공', description: '외벽 전용 하도와 내후성 외벽 도료를 규정 횟수로 도장합니다.' },
      { title: '보양 제거 및 최종 검수', description: '도장 균일도와 마감 상태를 확인하고 현장을 정리합니다.' },
    ],
    costFactors: [
      '건물 층수, 외벽 면적 및 기존 도막 손상 정도',
      '크랙 보수 및 바탕 정리 작업량',
      '도료 종류(탄성·방수·일반 외벽 도료) 및 도장 횟수',
      '로프 작업 또는 장비 사용 여부',
    ],
    faqs: [
      {
        question: '외벽도색 시 방수 기능도 함께 기대할 수 있나요?',
        answer: '외벽 균열 보수와 함께 방수·탄성 외벽 도료를 적용하면 외관 개선과 함께 빗물 침투 예방에도 도움이 됩니다.',
      },
    ],
    heroImageSrc: '/waterproof-thumbnail.jpg',
    processImageSrc: '/waterproof-thumbnail.jpg',
    isWaterproofStyle: true,
  },
};

export function getServiceContentSpecV2(serviceId: string): ServiceContentSpecV2 {
  return SERVICE_CONTENT_SPECS[serviceId] ?? SERVICE_CONTENT_SPECS['building-waterproofing'];
}

/**
 * Strictly returns ONLY existing portfolio cases mapped to this serviceId.
 * S06 (exterior-painting) has existingPortfolioIds: [] -> returns [] (never borrows other service cases).
 */
export function getMatchedPortfolioForServiceV2(
  service: RainguardServiceDefinition
): readonly PortfolioCase[] {
  return service.existingPortfolioIds
    .map((id) => PORTFOLIO_BY_ID.get(id))
    .filter((c): c is PortfolioCase => Boolean(c));
}

export function createPendingRegionalManuscriptSlotV2(
  service: RainguardServiceDefinition,
  region: RegionDefinitionV2
): RegionalManuscriptSlotV2 {
  return {
    status: 'PENDING_STEP_07_08',
    serviceId: service.serviceId,
    regionId: region.regionId,
    manuscriptBody: null,
    note: `${region.fullName} ${service.displayName} 지역특화 원고 연결 슬롯 (STEP 07~08 별도 생산 예정)`,
  };
}
