import type { LegacyKeywordMappingRecord } from '@/lib/types/v2';

/**
 * Rainguard V2.0 Legacy 10-Keyword Mapping Registry (STEP 04 — DATA ONLY)
 * - 대표 서비스 귀속과 연락처 귀속(CT01/CT02)을 독립 관리.
 * - 빗물누수(675개)는 CT02 확정. 기존 dynamicHome.ts(L190-239) 분석 결과
 *   '폭우 시 외벽/창틀 접합부 방수·골조 미세 균열·실내 물자국 원인 점검'의 복합 외부 누수 의도를 가지므로
 *   S04(건물방수, CT02)를 1순위 목적지 후보로 권고하되, S01(CT01) 자동 매핑은 엄격 차단한다.
 */

export const LEGACY_KEYWORD_MAPPING_REGISTRY_V2: readonly LegacyKeywordMappingRecord[] = [
  {
    legacyKeyword: '창틀코킹',
    legacyGroup: 'SERVICES',
    targetServiceCode: 'S01',
    targetServiceId: 'window-caulking',
    requiredContactProfileId: 'CT01',
    mappingPolicy: 'DIRECT',
    searchIntentSummary: '아파트·빌라 노후 창틀 실리콘 전면 제거 및 창호 전용 실런트 코킹 재시공',
    preservationRequirements: '노후 실리콘 100% 제거, 프라이머 도포, 고내후성 실런트 충진 공정 유지',
    notes: 'S01 대표 키워드 1:1 매핑',
  },
  {
    legacyKeyword: '창틀누수',
    legacyGroup: 'SERVICES',
    targetServiceCode: 'S01',
    targetServiceId: 'window-caulking',
    requiredContactProfileId: 'CT01',
    mappingPolicy: 'CLUSTER_MERGE',
    searchIntentSummary: '비 올 때 창틀 주변 물자국·하부 누수 원인 역추적 및 외벽·창호 접합부 보수',
    preservationRequirements: 'S01 본문·FAQ에 창틀 하부 누수, 배수구(물구멍) 점검, 벽지 물자국 진단 내용 보존',
    notes: 'S01 keywordCluster 통합',
  },
  {
    legacyKeyword: '창틀실리콘',
    legacyGroup: 'SERVICES',
    targetServiceCode: 'S01',
    targetServiceId: 'window-caulking',
    requiredContactProfileId: 'CT01',
    mappingPolicy: 'CLUSTER_MERGE',
    searchIntentSummary: '갈라지고 박리된 노후 창틀 실리콘 전면 교체 및 기밀성 보강',
    preservationRequirements: 'S01 본문·FAQ에 덧방 불가 사유 및 비초산 창호 전용 실런트 설명 보존',
    notes: 'S01 keywordCluster 통합',
  },
  {
    legacyKeyword: '샷시실리콘',
    legacyGroup: 'SERVICES',
    targetServiceCode: 'S01',
    targetServiceId: 'window-caulking',
    requiredContactProfileId: 'CT01',
    mappingPolicy: 'CLUSTER_MERGE',
    searchIntentSummary: '알루미늄/PVC 샷시 프레임 흔들림·접합부 틈새 광폭 실리콘 코킹 보강',
    preservationRequirements: 'S01 본문·FAQ에 알루미늄/PVC 샷시 대응 및 광폭 코킹 설명 보존',
    notes: 'S01 keywordCluster 통합',
  },
  {
    legacyKeyword: '빗물누수',
    legacyGroup: 'SERVICES',
    targetServiceCode: 'S04',
    targetServiceId: 'building-waterproofing',
    requiredContactProfileId: 'CT02',
    mappingPolicy: 'SEPARATE_REVIEW_RECOMMENDED',
    searchIntentSummary: '폭우·강풍 시 건물 외벽·창틀 접합부·골조 미세 균열로 침투하는 외부 빗물누수 원인 탐지 및 원천 방수',
    preservationRequirements:
      'S04 건물방수 콘텐츠에 폭우/태풍 시 빗물 유입 경로 진단, 상부 세대 낙수 및 외벽·창틀 접합부 방수, 실내 물자국/곰팡이 점검 항목 필수 보존. CT02(010-4667-5568) 강제 유지, S01(CT01) 자동 매핑 금지.',
    notes:
      'P02: 675개 개별 URL은 STEP 04 별도 검수표(RAINGUARD_V2_RAIN_LEAK_MAPPING_REVIEW_V1.0.csv)로 검증. S04(CT02) 1순위 후보 권고, 모호지역/미확정 지역은 REVIEW 격리.',
  },
  {
    legacyKeyword: '외벽보수',
    legacyGroup: 'SERVICES',
    targetServiceCode: 'S03',
    targetServiceId: 'exterior-wall-waterproofing',
    requiredContactProfileId: 'CT02',
    mappingPolicy: 'CLUSTER_MERGE',
    searchIntentSummary: '콘크리트 외벽 크랙 V-컷팅, 에폭시 씰러, 탄성 퍼티 및 적벽돌 줄눈 보수',
    preservationRequirements: 'P03 CONFIRMED: S03 외벽방수 본문·FAQ에 외벽 균열 V-컷팅·에폭시 보강·적벽돌 메지 보수 설명 필수 보존',
    notes: 'P03 S03 통합 확정 + CT02',
  },
  {
    legacyKeyword: '외벽방수',
    legacyGroup: 'WATERPROOF_SERVICES',
    targetServiceCode: 'S03',
    targetServiceId: 'exterior-wall-waterproofing',
    requiredContactProfileId: 'CT02',
    mappingPolicy: 'DIRECT',
    searchIntentSummary: '외벽 균열 실링, 고압 세척 및 고성능 침투 발수 코팅 방수 시공',
    preservationRequirements: '외벽 흡수율 진단, 로프 고소 발수 코팅 2회 도포 공정 및 전용 FAQ 보존(실리콘 FAQ 오류 제거)',
    notes: 'S03 대표 키워드 1:1 매핑',
  },
  {
    legacyKeyword: '옥상방수',
    legacyGroup: 'WATERPROOF_SERVICES',
    targetServiceCode: 'S02',
    targetServiceId: 'rooftop-waterproofing',
    requiredContactProfileId: 'CT02',
    mappingPolicy: 'DIRECT',
    searchIntentSummary: '옥상 바닥 균열, 들뜬 우레탄 철거·연삭, 드레인/파라펫 보수 및 우레탄 중·상도 시공',
    preservationRequirements: '바닥 면갈이, 에어벤트·배수구 점검, 우레탄 탑코팅 공정 및 옥상 전용 FAQ 보존',
    notes: 'S02 대표 키워드 1:1 매핑',
  },
  {
    legacyKeyword: '건물방수',
    legacyGroup: 'WATERPROOF_SERVICES',
    targetServiceCode: 'S04',
    targetServiceId: 'building-waterproofing',
    requiredContactProfileId: 'CT02',
    mappingPolicy: 'DIRECT',
    searchIntentSummary: '옥상·외벽·창틀 접합부 등 건물 외부 복합 누수 통합 탐지 및 종합 방수',
    preservationRequirements: '빌라·상가·다가구 복합 누수 종합 진단, 층간 조인트·물홈통 점검 및 건물방수 전용 FAQ 보존',
    notes: 'S04 대표 키워드 1:1 매핑',
  },
  {
    legacyKeyword: '외벽도색',
    legacyGroup: 'WATERPROOF_SERVICES',
    targetServiceCode: 'S06',
    targetServiceId: 'exterior-painting',
    requiredContactProfileId: 'CT02',
    mappingPolicy: 'DIRECT',
    searchIntentSummary: '노후 외벽 페인트 박리·초킹 제거, 크랙 퍼티 처리 및 방수 탄성 페인트 도장',
    preservationRequirements: '게라 바탕정리, 외벽 퍼티, 방수성 탄성 도료 2회 도포 및 보양·낙진 방지 FAQ 보존',
    notes: 'S06 대표 키워드 1:1 매핑',
  },
];
