import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import { execFileSync } from 'node:child_process';

const WORKSPACE = process.cwd();
const V2_DATA_DIR = process.env.RAINGUARD_V2_OUT_DIR || path.join(WORKSPACE, 'src', 'data', 'v2');
const EXPORT_DIR =
  process.env.RAINGUARD_EXPORT_DIR ||
  'C:\\Users\\wogus\\.gemini\\antigravity\\brain\\78d6caf4-7f25-472f-8b50-21cdb07c97ce\\audit_exports';

fs.mkdirSync(V2_DATA_DIR, { recursive: true });
fs.mkdirSync(EXPORT_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// 1. Deterministic Korean -> Revised Romanization slug converter
// ---------------------------------------------------------------------------
const INITIALS = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
const MEDIALS = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
const FINALS = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'l', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];

const SLUG_OVERRIDES = {
  서울: 'seoul',
  경기: 'gyeonggi',
  인천: 'incheon',
  강서구: 'gangseogu',
  마포구: 'mapogu',
  서대문구: 'seodaemungu',
  은평구: 'eunpyeonggu',
  종로구: 'jongnogu',
  중구: 'junggu',
  용산구: 'yongsangu',
  동작구: 'dongjakgu',
  관악구: 'gwanakgu',
  영등포구: 'yeongdeungpogu',
  금천구: 'geumcheongu',
  구로구: 'gurogu',
  서초구: 'seochogu',
  강남구: 'gangnamgu',
  송파구: 'songpagu',
  강동구: 'gangdonggu',
  광진구: 'gwangjingu',
  성동구: 'seongdonggu',
  동대문구: 'dongdaemungu',
  중랑구: 'jungnanggu',
  노원구: 'nowongu',
  강북구: 'gangbukgu',
  도봉구: 'dobonggu',
  성북구: 'seongbukgu',
  양천구: 'yangcheongu',
  김포시: 'gimpo',
  부천시: 'bucheon',
  원미구: 'wonmigu',
  소사구: 'sosagu',
  오정구: 'ojeonggu',
  광명시: 'gwangmyeong',
  안양시: 'anyang',
  만안구: 'manangu',
  동안구: 'dongangu',
  과천시: 'gwacheon',
  시흥시: 'siheung',
  성남시: 'seongnam',
  수정구: 'sujeonggu',
  중원구: 'jungwongu',
  분당구: 'bundanggu',
  하남시: 'hanam',
  수원시: 'suwon',
  장안구: 'jangangu',
  권선구: 'gwonseongu',
  팔달구: 'paldalgu',
  영통구: 'yeongtonggu',
  구리시: 'guri',
  양주시: 'yangju',
  고양시: 'goyang',
  덕양구: 'deogyanggu',
  일산동구: 'ilsandonggu',
  일산서구: 'ilsanseogu',
  광주시: 'gwangju',
  안산시: 'ansan',
  상록구: 'sangnokgu',
  단원구: 'danwongu',
  군포시: 'gunpo',
  의왕시: 'uiwang',
  남양주시: 'namyangju',
  의정부시: 'uijeongbu',
  제물포구: 'jemulpogu',
  영종구: 'yeongjonggu',
  미추홀구: 'michuholgu',
  연수구: 'yeonsugu',
  남동구: 'namdonggu',
  부평구: 'bupyeonggu',
  계양구: 'gyeyanggu',
  서해구: 'seohaegu',
  검단구: 'geomdangu',
};

function romanizeKorean(text) {
  if (SLUG_OVERRIDES[text]) return SLUG_OVERRIDES[text];
  let out = '';
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const idx = code - 0xac00;
      const ini = Math.floor(idx / 588);
      const med = Math.floor((idx % 588) / 28);
      const fin = idx % 28;
      out += INITIALS[ini] + MEDIALS[med] + FINALS[fin];
    } else if (/[a-zA-Z0-9]/.test(ch)) {
      out += ch.toLowerCase();
    } else if (ch === ' ' || ch === '-') {
      out += '-';
    }
  }
  return out.replace(/-+/g, '-').replace(/^-|-$/g, '');
}

// ---------------------------------------------------------------------------
// 2. Load existing Rainguard source data (READ-ONLY)
// ---------------------------------------------------------------------------
function loadTsExports(relPath, exportNames) {
  const src = fs.readFileSync(path.join(WORKSPACE, relPath), 'utf8');
  const js =
    src
      .replace(/export interface[\s\S]*?\n\}\n/g, '')
      .replace(/export const /g, 'const ')
      .replace(/export function[\s\S]*$/g, '')
      .replace(/:\s*Record<[^>]+>/g, '')
      .replace(/:\s*Province\[\]/g, '') +
    `\nmodule.exports = { ${exportNames.join(', ')} };`;
  const m = new Module(relPath);
  m._compile(js, relPath);
  return m.exports;
}

const { SEOUL_DATA, NEW_REGIONS_DATA, EXPANSION_REGIONS_DATA, SERVICES, WATERPROOF_SERVICES } =
  loadTsExports('src/data/sitemapKeywords.ts', [
    'SEOUL_DATA',
    'NEW_REGIONS_DATA',
    'EXPANSION_REGIONS_DATA',
    'SERVICES',
    'WATERPROOF_SERVICES',
  ]);

const { WINDOW_CAULKING_ALLOWED_REGIONS } = loadTsExports('src/data/allowedKeywords.ts', [
  'WINDOW_CAULKING_ALLOWED_REGIONS',
]);

const { regions: LEGACY_REGIONS_TS } = loadTsExports('src/data/regions.ts', ['regions']);

// ---------------------------------------------------------------------------
// 3. Official Administrative Hierarchy Normalization Tables
//    Sources verified 2026-12-22:
//    - 인천 2026-07-01 행정체제 개편 (제물포구·영종구·서해구·검단구)
//    - 부천 2024-01-01 원미구·소사구·오정구 복원
//    - 서울 양천구 (목동·신정동·신월동)
//    - 수원 팔달구 팔달로 (법정동 팔달로1~3가 / 행정동 행궁동)
// ---------------------------------------------------------------------------
const BUCHEON_DONG_TO_GU = {
  상동: '원미구',
  약대동: '원미구',
  중동: '원미구',
  심곡동: '원미구',
  원미동: '원미구',
  소사동: '원미구',
  도당동: '원미구',
  춘의동: '원미구',
  역곡동: '원미구',
  송내동: '소사구',
  심곡본동: '소사구',
  소사본동: '소사구',
  괴안동: '소사구',
  범박동: '소사구',
  옥길동: '소사구',
  오정동: '오정구',
  신흥동: '오정구',
  원종동: '오정구',
  고강동: '오정구',
  성곡동: '오정구',
};

const SEONGNAM_DONG_TO_GU = {
  신흥동: '수정구',
  태평동: '수정구',
  상대원동: '중원구',
  야탑동: '분당구',
  서현동: '분당구',
  수내동: '분당구',
  정자동: '분당구',
  판교동: '분당구',
};

const ANYANG_DONG_TO_GU = {
  안양동: '만안구',
  석수동: '만안구',
  박달동: '만안구',
  비산동: '동안구',
  관양동: '동안구',
  평촌동: '동안구',
  호계동: '동안구',
};

const GYEONGGI_GU_TO_CITY = {
  장안구: '수원시',
  권선구: '수원시',
  팔달구: '수원시',
  영통구: '수원시',
  덕양구: '고양시',
  일산동구: '고양시',
  일산서구: '고양시',
  상록구: '안산시',
  단원구: '안산시',
  원미구: '부천시',
  소사구: '부천시',
  오정구: '부천시',
  수정구: '성남시',
  중원구: '성남시',
  분당구: '성남시',
  만안구: '안양시',
  동안구: '안양시',
};

const GYEONGGI_CITY_ALIAS = {
  김포: '김포시',
  부천: '부천시',
  광명: '광명시',
  안양: '안양시',
  과천: '과천시',
  시흥: '시흥시',
  성남: '성남시',
  하남: '하남시',
  수원: '수원시',
  수원시: '수원시',
  구리: '구리시',
  구리시: '구리시',
  양주: '양주시',
  양주시: '양주시',
  고양: '고양시',
  고양시: '고양시',
  '경기 광주': '광주시',
  광주시: '광주시',
  안산: '안산시',
  안산시: '안산시',
  군포: '군포시',
  군포시: '군포시',
  의왕: '의왕시',
  의왕시: '의왕시',
  남양주: '남양주시',
  남양주시: '남양주시',
  의정부: '의정부시',
  의정부시: '의정부시',
};

const INCHEON_2026_DONG_TO_GU = {
  // 제물포구 (구 중구 내륙 + 구 동구 전역)
  신포동: '제물포구',
  연안동: '제물포구',
  신흥동: '제물포구',
  도원동: '제물포구',
  율목동: '제물포구',
  동인천동: '제물포구',
  개항동: '제물포구',
  만석동: '제물포구',
  화수동: '제물포구',
  화평동: '제물포구',
  송현동: '제물포구',
  송림동: '제물포구',
  금창동: '제물포구',
  // 영종구 (구 중구 도서)
  영종동: '영종구',
  운서동: '영종구',
  용유동: '영종구',
  // 서해구 (구 서구 아라뱃길 남부)
  검암동: '서해구',
  경서동: '서해구',
  연희동: '서해구',
  청라동: '서해구',
  가정동: '서해구',
  신현동: '서해구',
  원창동: '서해구',
  석남동: '서해구',
  가좌동: '서해구',
  // 검단구 (구 서구 아라뱃길 북부)
  검단동: '검단구',
  불로동: '검단구',
  대곡동: '검단구',
  원당동: '검단구',
  당하동: '검단구',
  오류동: '검단구',
  왕길동: '검단구',
  마전동: '검단구',
  아라동: '검단구',
};

// ---------------------------------------------------------------------------
// 4. Build Region Master & Region Source Mapping (702 raw entries + Yangcheon)
// ---------------------------------------------------------------------------
const regionMap = new Map();
const sourceMappings = [];
const aliasAccumulator = new Map();

function addAlias(regionId, alias) {
  if (!alias) return;
  if (!aliasAccumulator.has(regionId)) aliasAccumulator.set(regionId, new Set());
  aliasAccumulator.get(regionId).add(alias);
}

function upsertRegion(def) {
  if (regionMap.has(def.regionId)) {
    const existing = regionMap.get(def.regionId);
    for (const a of def.aliases || []) addAlias(def.regionId, a);
    // upgrade serviceCoverage if EXISTING_CONFIRMED
    if (def.serviceCoverage === 'EXISTING_CONFIRMED' && existing.serviceCoverage !== 'EXISTING_CONFIRMED') {
      existing.serviceCoverage = 'EXISTING_CONFIRMED';
    }
    if (def.documentTargetClass === 'INDEPENDENT_CANDIDATE' && existing.documentTargetClass === 'PARENT_CLASSIFICATION') {
      existing.documentTargetClass = 'INDEPENDENT_CANDIDATE';
    }
    return existing;
  }
  const rec = { ...def, aliases: [...(def.aliases || [])] };
  regionMap.set(def.regionId, rec);
  for (const a of rec.aliases) addAlias(def.regionId, a);
  return rec;
}

// 4.1 Provinces (3)
upsertRegion({
  regionId: 'seoul',
  name: '서울',
  fullName: '서울특별시',
  level: 'SIDO',
  regionSlug: 'seoul',
  provinceId: 'seoul',
  cityId: null,
  districtId: null,
  parentRegionId: null,
  subdivisionType: 'SIDO',
  officialCode: null,
  officialCodeType: 'UNVERIFIED',
  aliases: ['서울특별시', '서울시'],
  documentTargetClass: 'PARENT_CLASSIFICATION',
  serviceCoverage: 'EXISTING_CONFIRMED',
  verificationStatus: 'OBSERVED',
  sourceReference: 'OFFICIAL_SIDO_SEOUL',
  effectiveDate: '2026-07-01',
});
upsertRegion({
  regionId: 'gyeonggi',
  name: '경기',
  fullName: '경기도',
  level: 'SIDO',
  regionSlug: 'gyeonggi',
  provinceId: 'gyeonggi',
  cityId: null,
  districtId: null,
  parentRegionId: null,
  subdivisionType: 'SIDO',
  officialCode: null,
  officialCodeType: 'UNVERIFIED',
  aliases: ['경기도'],
  documentTargetClass: 'PARENT_CLASSIFICATION',
  serviceCoverage: 'EXISTING_CONFIRMED',
  verificationStatus: 'OBSERVED',
  sourceReference: 'OFFICIAL_SIDO_GYEONGGI',
  effectiveDate: '2026-07-01',
});
upsertRegion({
  regionId: 'incheon',
  name: '인천',
  fullName: '인천광역시',
  level: 'SIDO',
  regionSlug: 'incheon',
  provinceId: 'incheon',
  cityId: null,
  districtId: null,
  parentRegionId: null,
  subdivisionType: 'SIDO',
  officialCode: null,
  officialCodeType: 'UNVERIFIED',
  aliases: ['인천광역시', '인천시'],
  documentTargetClass: 'PARENT_CLASSIFICATION',
  serviceCoverage: 'EXISTING_CONFIRMED',
  verificationStatus: 'OBSERVED',
  sourceReference: 'OFFICIAL_SIDO_INCHEON_2026',
  effectiveDate: '2026-07-01',
});

function ensureCity(provinceId, cityName, targetClass = 'INDEPENDENT_CANDIDATE', coverage = 'EXISTING_CONFIRMED') {
  const citySlug = romanizeKorean(cityName);
  const regionId = `${provinceId}-${citySlug}`;
  const provFull = provinceId === 'seoul' ? '서울특별시' : provinceId === 'gyeonggi' ? '경기도' : '인천광역시';
  return upsertRegion({
    regionId,
    name: cityName,
    fullName: `${provFull} ${cityName}`,
    level: 'SIGUGUN',
    regionSlug: citySlug,
    provinceId,
    cityId: regionId,
    districtId: null,
    parentRegionId: provinceId,
    subdivisionType: cityName.endsWith('구') ? 'GU' : cityName.endsWith('군') ? 'GUN' : 'SI',
    officialCode: null,
    officialCodeType: 'UNVERIFIED',
    aliases: [],
    documentTargetClass: targetClass,
    serviceCoverage: coverage,
    verificationStatus: 'OBSERVED',
    sourceReference:
      provinceId === 'incheon'
        ? 'INCHEON_REORG_2026_07_01'
        : cityName === '부천시'
          ? 'BUCHEON_3GU_RESTORE_2024_01_01'
          : 'OFFICIAL_ADMIN_HIERARCHY',
    effectiveDate: provinceId === 'incheon' ? '2026-07-01' : '2024-01-01',
  });
}

function ensureGyeonggiGu(cityName, guName, targetClass = 'INDEPENDENT_CANDIDATE', coverage = 'EXISTING_CONFIRMED') {
  const cityRec = ensureCity('gyeonggi', cityName, 'INDEPENDENT_CANDIDATE', 'EXISTING_CONFIRMED');
  const citySlug = cityRec.regionSlug;
  const guSlug = `${citySlug}-${romanizeKorean(guName)}`;
  const regionId = `gyeonggi-${guSlug}`;
  return upsertRegion({
    regionId,
    name: guName,
    fullName: `경기도 ${cityName} ${guName}`,
    level: 'SIGUGUN',
    regionSlug: guSlug,
    provinceId: 'gyeonggi',
    cityId: cityRec.regionId,
    districtId: regionId,
    parentRegionId: cityRec.regionId,
    subdivisionType: 'GU',
    officialCode: null,
    officialCodeType: 'UNVERIFIED',
    aliases: [`${cityName} ${guName}`],
    documentTargetClass: targetClass,
    serviceCoverage: coverage,
    verificationStatus: 'OBSERVED',
    sourceReference: cityName === '부천시' ? 'BUCHEON_3GU_RESTORE_2024_01_01' : 'OFFICIAL_GYEONGGI_GENERAL_GU',
    effectiveDate: '2024-01-01',
  });
}

function ensureDong(parentRec, cleanDongName, rawDongName, coverage = 'EXISTING_CONFIRMED', sourceRef = 'SITEMAP_KEYWORDS_NORMALIZED') {
  const dongSlug = romanizeKorean(cleanDongName);
  const regionId = `${parentRec.regionId}-${dongSlug}`;
  const subdiv = cleanDongName.endsWith('읍') || cleanDongName.endsWith('면') ? 'EUP_MYEON' : 'HAENGJEONG_DONG';
  const aliases = rawDongName && rawDongName !== cleanDongName ? [rawDongName] : [];
  return upsertRegion({
    regionId,
    name: cleanDongName,
    fullName: `${parentRec.fullName} ${cleanDongName}`,
    level: 'DONG',
    regionSlug: dongSlug,
    provinceId: parentRec.provinceId,
    cityId: parentRec.cityId,
    districtId: parentRec.districtId || parentRec.regionId,
    parentRegionId: parentRec.regionId,
    subdivisionType: subdiv,
    officialCode: null,
    officialCodeType: 'UNVERIFIED',
    aliases,
    documentTargetClass: 'INDEPENDENT_CANDIDATE',
    serviceCoverage: coverage,
    verificationStatus: 'OBSERVED',
    sourceReference: sourceRef,
    effectiveDate: parentRec.provinceId === 'incheon' ? '2026-07-01' : '2024-01-01',
  });
}

// Helper to strip region prefixes from prefixed dong strings (e.g., "인천 중구 신포동" -> "신포동", "남양주 다산동" -> "다산동")
function stripDongPrefix(rawDong) {
  const tokens = rawDong.trim().split(/\s+/);
  return tokens[tokens.length - 1];
}

// First-occurrence tracker (matching sitemap.ts exact order)
const seenRawRegionNames = new Set();
const rawRegionToCandidates = new Map();
let sourceOrder = 0;

function recordSource(sourceGroup, rawParentName, rawRegionName, rawLevel, normalizedRegionId, normalizationType, verificationStatus, notes) {
  sourceOrder++;
  const isFirst = !seenRawRegionNames.has(rawRegionName);
  seenRawRegionNames.add(rawRegionName);
  if (normalizedRegionId) {
    if (!rawRegionToCandidates.has(rawRegionName)) rawRegionToCandidates.set(rawRegionName, new Set());
    rawRegionToCandidates.get(rawRegionName).add(normalizedRegionId);
  }
  sourceMappings.push({
    sourceOrder,
    sourceFile: 'src/data/sitemapKeywords.ts',
    sourceGroup,
    rawRegionName,
    rawParentName,
    rawLevel,
    generatesLegacyQueryUrl: true,
    isFirstOccurrenceInSitemap: isFirst,
    normalizedRegionId,
    normalizationType,
    verificationStatus,
    notes,
  });
}

// 4.2 Process SEOUL_DATA (23 gus)
for (const entry of SEOUL_DATA) {
  const guRec = ensureCity('seoul', entry.gu, 'INDEPENDENT_CANDIDATE', 'EXISTING_CONFIRMED');
  recordSource('SEOUL_DATA', '서울특별시', entry.gu, 'gu', guRec.regionId, 'DIRECT_VALID', 'OBSERVED', '서울 자치구');
  for (const dong of entry.dongs) {
    const dRec = ensureDong(guRec, dong, dong, 'EXISTING_CONFIRMED', 'SEOUL_DATA');
    recordSource('SEOUL_DATA', entry.gu, dong, 'dong', dRec.regionId, 'DIRECT_VALID', 'OBSERVED', '서울 하위 동');
  }
}

// 4.3 Process NEW_REGIONS_DATA (10 entries: 8 Gyeonggi + 1 Seoul 성북구 + 1 Incheon 부평)
for (const entry of NEW_REGIONS_DATA) {
  if (entry.gu === '성북구') {
    const guRec = ensureCity('seoul', '성북구', 'INDEPENDENT_CANDIDATE', 'EXISTING_CONFIRMED');
    recordSource('NEW_REGIONS_DATA', '서울특별시(기존 경기권 오분류)', '성북구', 'gu', guRec.regionId, 'PROVINCE_MISCLASSIFICATION_FIXED', 'OBSERVED', 'NEW_REGIONS_DATA 내 서울 성북구 권역 정정');
    for (const dong of entry.dongs) {
      const dRec = ensureDong(guRec, dong, dong, 'EXISTING_CONFIRMED', 'NEW_REGIONS_DATA_SEOUL_FIX');
      recordSource('NEW_REGIONS_DATA', '성북구', dong, 'dong', dRec.regionId, 'PROVINCE_MISCLASSIFICATION_FIXED', 'OBSERVED', '서울 성북구 하위 동');
    }
    continue;
  }
  if (entry.gu === '부평') {
    const guRec = ensureCity('incheon', '부평구', 'INDEPENDENT_CANDIDATE', 'EXISTING_CONFIRMED');
    addAlias(guRec.regionId, '부평');
    recordSource('NEW_REGIONS_DATA', '인천광역시(기존 경기권 오분류)', '부평', 'gu', guRec.regionId, 'PROVINCE_MISCLASSIFICATION_FIXED', 'OBSERVED', '부평 -> 인천 부평구 통합 및 권역 정정');
    for (const dong of entry.dongs) {
      const dRec = ensureDong(guRec, dong, dong, 'EXISTING_CONFIRMED', 'NEW_REGIONS_DATA_INCHEON_FIX');
      recordSource('NEW_REGIONS_DATA', '부평', dong, 'dong', dRec.regionId, 'PROVINCE_MISCLASSIFICATION_FIXED', 'OBSERVED', '인천 부평구 하위 동(EXPANSION 부평구와 중복 통합 대상)');
    }
    continue;
  }

  // Gyeonggi cities in NEW_REGIONS_DATA
  const officialCity = GYEONGGI_CITY_ALIAS[entry.gu] || entry.gu;
  const cityRec = ensureCity('gyeonggi', officialCity, 'INDEPENDENT_CANDIDATE', 'EXISTING_CONFIRMED');
  if (entry.gu !== officialCity) addAlias(cityRec.regionId, entry.gu);
  recordSource('NEW_REGIONS_DATA', '경기도', entry.gu, 'si_alias', cityRec.regionId, entry.gu !== officialCity ? 'ALIAS_NORMALIZED' : 'DIRECT_VALID', 'OBSERVED', `경기도 ${officialCity}`);

  for (const dong of entry.dongs) {
    let parentRec = cityRec;
    if (officialCity === '부천시' && BUCHEON_DONG_TO_GU[dong]) {
      parentRec = ensureGyeonggiGu('부천시', BUCHEON_DONG_TO_GU[dong], 'PARENT_CLASSIFICATION', 'EXISTING_CONFIRMED');
    } else if (officialCity === '성남시' && SEONGNAM_DONG_TO_GU[dong]) {
      parentRec = ensureGyeonggiGu('성남시', SEONGNAM_DONG_TO_GU[dong], 'PARENT_CLASSIFICATION', 'EXISTING_CONFIRMED');
    } else if (officialCity === '안양시' && ANYANG_DONG_TO_GU[dong]) {
      parentRec = ensureGyeonggiGu('안양시', ANYANG_DONG_TO_GU[dong], 'PARENT_CLASSIFICATION', 'EXISTING_CONFIRMED');
    }
    const dRec = ensureDong(parentRec, dong, dong, 'EXISTING_CONFIRMED', 'NEW_REGIONS_DATA');
    recordSource('NEW_REGIONS_DATA', entry.gu, dong, 'dong', dRec.regionId, 'DIRECT_VALID', 'OBSERVED', `${parentRec.fullName} 하위 동`);
  }
}

// 4.4 Process EXPANSION_REGIONS_DATA (46 entries)
const INCHEON_2026_GUS = new Set(['제물포구', '영종구', '미추홀구', '연수구', '남동구', '부평구', '계양구', '서해구', '검단구']);
const INCHEON_LEGACY_1_TO_N = new Set(['인천 중구', '인천 서구']);
const INCHEON_PREFIX_ALIAS = {
  '인천 남동구': '남동구',
  '인천 연수구': '연수구',
  '인천 계양구': '계양구',
  '인천 미추홀구': '미추홀구',
  '인천 동구': '제물포구', // 구 동구 전역 -> 제물포구 1:1 통합
};

for (const entry of EXPANSION_REGIONS_DATA) {
  const gu = entry.gu;

  if (gu === '인천') {
    recordSource('EXPANSION_REGIONS_DATA', '인천광역시', '인천', 'sido', 'incheon', 'DIRECT_VALID', 'OBSERVED', '광역시 단위(상위 분류)');
    continue;
  }

  if (INCHEON_LEGACY_1_TO_N.has(gu)) {
    const candidates = gu === '인천 중구' ? '제물포구+영종구' : '서해구+검단구';
    recordSource('EXPANSION_REGIONS_DATA', '인천광역시(2026-07 개편 1:N 분리)', gu, 'legacy_gu', null, 'INCHEON_REORG_1_TO_N_ISOLATED', 'DEFERRED_REVIEW', `2026-07-01 행정체제 개편으로 ${candidates}로 1:2 분리되어 단일 통합 금지`);
    for (const rawDong of entry.dongs) {
      const cleanDong = stripDongPrefix(rawDong);
      const targetGuName = INCHEON_2026_DONG_TO_GU[cleanDong];
      if (targetGuName) {
        const guRec = ensureCity('incheon', targetGuName, 'INDEPENDENT_CANDIDATE', 'EXISTING_CONFIRMED');
        const dRec = ensureDong(guRec, cleanDong, rawDong, 'EXISTING_CONFIRMED', 'INCHEON_REORG_2026_RESOLVED');
        addAlias(dRec.regionId, rawDong);
        recordSource('EXPANSION_REGIONS_DATA', gu, rawDong, 'legacy_prefixed_dong', dRec.regionId, 'INCHEON_REORG_RESOLVED', 'OBSERVED', `구 ${gu} 하위 동 -> 2026-07-01 ${targetGuName} ${cleanDong} 확정 매핑`);
      }
    }
    continue;
  }

  if (INCHEON_PREFIX_ALIAS[gu]) {
    const targetGuName = INCHEON_PREFIX_ALIAS[gu];
    const guRec = ensureCity('incheon', targetGuName, 'INDEPENDENT_CANDIDATE', 'EXISTING_CONFIRMED');
    addAlias(guRec.regionId, gu);
    const nType = gu === '인천 동구' ? 'INCHEON_REORG_RESOLVED' : 'ALIAS_NORMALIZED';
    recordSource('EXPANSION_REGIONS_DATA', '인천광역시', gu, 'gu_alias', guRec.regionId, nType, 'OBSERVED', gu === '인천 동구' ? '구 인천 동구 전역 -> 제물포구 통합' : `${gu} -> ${targetGuName} 별칭 통합`);
    for (const rawDong of entry.dongs) {
      const cleanDong = stripDongPrefix(rawDong);
      const dRec = ensureDong(guRec, cleanDong, rawDong, 'EXISTING_CONFIRMED', 'INCHEON_REORG_2026_RESOLVED');
      addAlias(dRec.regionId, rawDong);
      recordSource('EXPANSION_REGIONS_DATA', gu, rawDong, 'legacy_prefixed_dong', dRec.regionId, 'INCHEON_REORG_RESOLVED', 'OBSERVED', `구 ${gu} 하위 동 -> ${targetGuName} ${cleanDong}`);
    }
    continue;
  }

  if (INCHEON_2026_GUS.has(gu)) {
    const guRec = ensureCity('incheon', gu, 'INDEPENDENT_CANDIDATE', 'EXISTING_CONFIRMED');
    const isBupyeongDup = gu === '부평구';
    recordSource('EXPANSION_REGIONS_DATA', '인천광역시', gu, 'gu', guRec.regionId, isBupyeongDup ? 'SAME_REGION_DUPLICATE_MERGED' : 'DIRECT_VALID', 'OBSERVED', isBupyeongDup ? 'NEW_REGIONS_DATA:부평과 동일 행정구역 통합' : '인천 2026-07-01 현행 자치구');
    for (const rawDong of entry.dongs) {
      const cleanDong = stripDongPrefix(rawDong);
      const dRec = ensureDong(guRec, cleanDong, rawDong, 'EXISTING_CONFIRMED', 'EXPANSION_REGIONS_DATA');
      if (rawDong !== cleanDong) addAlias(dRec.regionId, rawDong);
      recordSource('EXPANSION_REGIONS_DATA', gu, rawDong, 'dong', dRec.regionId, isBupyeongDup ? 'SAME_REGION_DUPLICATE_MERGED' : 'DIRECT_VALID', 'OBSERVED', isBupyeongDup ? '부평구 8개 동 중복 통합' : `인천 ${gu} 하위 동`);
    }
    continue;
  }

  // Gyeonggi general gus in EXPANSION_REGIONS_DATA
  if (GYEONGGI_GU_TO_CITY[gu]) {
    const parentCity = GYEONGGI_GU_TO_CITY[gu];
    const guRec = ensureGyeonggiGu(parentCity, gu, 'INDEPENDENT_CANDIDATE', 'EXISTING_CONFIRMED');
    recordSource('EXPANSION_REGIONS_DATA', parentCity, gu, 'gu', guRec.regionId, 'DIRECT_VALID', 'OBSERVED', `경기도 ${parentCity} 일반구 ${gu}`);
    for (const rawDong of entry.dongs) {
      if (rawDong === '팔달로') {
        recordSource('EXPANSION_REGIONS_DATA', gu, rawDong, 'non_standard', null, 'NON_STANDARD_ISOLATED', 'DEFERRED_REVIEW', '공식 법정동은 팔달로1가~3가, 관할 행정동은 행궁동. 비표준 단독 문자열 격리');
        continue;
      }
      const cleanDong = stripDongPrefix(rawDong);
      const dRec = ensureDong(guRec, cleanDong, rawDong, 'EXISTING_CONFIRMED', 'EXPANSION_REGIONS_DATA');
      if (rawDong !== cleanDong) addAlias(dRec.regionId, rawDong);
      recordSource('EXPANSION_REGIONS_DATA', gu, rawDong, 'dong', dRec.regionId, 'DIRECT_VALID', 'OBSERVED', `${guRec.fullName} 하위 동`);
    }
    continue;
  }

  // Gyeonggi cities / aliases in EXPANSION_REGIONS_DATA
  const officialCity = GYEONGGI_CITY_ALIAS[gu] || gu;
  const cityRec = ensureCity('gyeonggi', officialCity, 'INDEPENDENT_CANDIDATE', 'EXISTING_CONFIRMED');
  if (gu !== officialCity) addAlias(cityRec.regionId, gu);
  recordSource('EXPANSION_REGIONS_DATA', '경기도', gu, gu === officialCity ? 'si' : 'si_alias', cityRec.regionId, gu !== officialCity ? 'ALIAS_NORMALIZED' : 'DIRECT_VALID', 'OBSERVED', `경기도 ${officialCity}`);
  for (const rawDong of entry.dongs) {
    const cleanDong = stripDongPrefix(rawDong);
    const dRec = ensureDong(cityRec, cleanDong, rawDong, 'EXISTING_CONFIRMED', 'EXPANSION_REGIONS_DATA');
    if (rawDong !== cleanDong) addAlias(dRec.regionId, rawDong);
    recordSource('EXPANSION_REGIONS_DATA', gu, rawDong, 'dong', dRec.regionId, 'DIRECT_VALID', 'OBSERVED', `${cityRec.fullName} 하위 읍/면/동`);
  }
}

// 4.5 P06 CONFIRMED: Restore Seoul Yangcheon-gu (allowedKeywords.ts L32 + regions.ts L38)
const yangcheonGu = ensureCity('seoul', '양천구', 'INDEPENDENT_CANDIDATE', 'RESTORED_CANDIDATE');
addAlias(yangcheonGu.regionId, '양천');
// Official 3 legal dongs of Yangcheon-gu (목동, 신정동, 신월동) registered as RESTORED_CANDIDATE (not auto-published)
for (const yd of ['목동', '신정동', '신월동']) {
  const yRec = ensureDong(yangcheonGu, yd, yd, 'RESTORED_CANDIDATE', 'P06_YANGCHEON_OFFICIAL_LEGAL_DONG');
  yRec.subdivisionType = 'BEOPJEONG_DONG';
}

// Finalize aliases on all Region Master records
const regionMaster = [...regionMap.values()].map((r) => ({
  ...r,
  aliases: [...(aliasAccumulator.get(r.regionId) || [])].filter((a) => a !== r.name),
}));

// ---------------------------------------------------------------------------
// 5. Identify Ambiguous Regions (Homonymous Dongs + Incheon 1:N + Non-standard)
// ---------------------------------------------------------------------------
const ambiguousRawRegionNames = new Set();
const ambiguityRecords = [];

// 5.1 Homonymous dongs (distinct normalized regionIds sharing the same rawRegionName)
for (const [rawName, idSet] of rawRegionToCandidates.entries()) {
  if (idSet.size > 1) {
    ambiguousRawRegionNames.add(rawName);
    const candidates = [...idSet];
    const firstSource = sourceMappings.find((s) => s.rawRegionName === rawName && s.isFirstOccurrenceInSitemap);
    ambiguityRecords.push({
      legacyRegionName: rawName,
      ambiguityCategory: 'HOMONYMOUS_DONG',
      candidateRegionIds: candidates,
      existingResolverResult: `sitemap.ts 최초 출현 기준 ${firstSource?.sourceGroup}:${firstSource?.rawParentName} 1건만 URL 생성 (${rawName})`,
      ambiguityReason: `서로 다른 ${candidates.length}개 행정구역에 동일 지명 '${rawName}' 존재 — 단독 쿼리 문자열로는 대상 행정구역 특정 불가`,
      resolutionEvidence: candidates.map((id) => regionMap.get(id)?.fullName || id).join(' | '),
      reviewStatus: 'REVIEW_REQUIRED',
    });
  }
}

// Mark sourceMappings for homonymous dongs
for (const sm of sourceMappings) {
  if (ambiguousRawRegionNames.has(sm.rawRegionName)) {
    sm.normalizationType = 'HOMONYMOUS_DONG_SEPARATED';
  }
}

// 5.2 Incheon 1:N legacy districts
ambiguityRecords.push({
  legacyRegionName: '인천 중구',
  ambiguityCategory: 'INCHEON_REORG_1_TO_N',
  candidateRegionIds: ['incheon-jemulpogu', 'incheon-yeongjonggu'],
  existingResolverResult: 'EXPANSION_REGIONS_DATA:인천 중구 단독 구 URL 생성',
  ambiguityReason: '2026-07-01 인천 행정체제 개편으로 구 중구가 제물포구(내륙)+영종구(도서)로 1:2 분리됨',
  resolutionEvidence: '인천광역시 제물포구·영종구 및 검단구 설치 등에 관한 법률 (2026-07-01 시행)',
  reviewStatus: 'REVIEW_REQUIRED',
});
ambiguityRecords.push({
  legacyRegionName: '인천 서구',
  ambiguityCategory: 'INCHEON_REORG_1_TO_N',
  candidateRegionIds: ['incheon-seohaegu', 'incheon-geomdangu'],
  existingResolverResult: 'EXPANSION_REGIONS_DATA:인천 서구 단독 구 URL 생성',
  ambiguityReason: '2026-07-01 인천 행정체제 개편으로 구 서구가 서해구(아라뱃길 남부)+검단구(북부)로 1:2 분리됨',
  resolutionEvidence: '인천광역시 제물포구·영종구 및 검단구 설치 등에 관한 법률 (2026-07-01 시행)',
  reviewStatus: 'REVIEW_REQUIRED',
});
ambiguityRecords.push({
  legacyRegionName: '팔달로',
  ambiguityCategory: 'NON_STANDARD_NAME',
  candidateRegionIds: ['gyeonggi-suwon-paldalgu-haenggungdong'],
  existingResolverResult: 'EXPANSION_REGIONS_DATA:팔달구 하위 팔달로 URL 생성',
  ambiguityReason: '공식 법정동은 팔달로1가·2가·3가이며 관할 행정동은 행궁동. 단독 문자열 팔달로는 비표준',
  resolutionEvidence: '수원시 팔달구 공식 법정동·행정동 현황',
  reviewStatus: 'REVIEW_REQUIRED',
});

// ---------------------------------------------------------------------------
// 6. Service Coverage & PageDocument Candidates (All UNPUBLISHED_CANDIDATE)
// ---------------------------------------------------------------------------
const SERVICES_META = [
  { code: 'S01', id: 'window-caulking', name: '창틀코킹', contact: 'CT01', hasLegacy: true, related: ['창틀코킹', '창틀누수', '창틀실리콘', '샷시실리콘'] },
  { code: 'S02', id: 'rooftop-waterproofing', name: '옥상방수', contact: 'CT02', hasLegacy: true, related: ['옥상방수', '옥상누수'] },
  { code: 'S03', id: 'exterior-wall-waterproofing', name: '외벽방수', contact: 'CT02', hasLegacy: true, related: ['외벽방수', '외벽보수', '외벽 크랙 보수'] },
  { code: 'S04', id: 'building-waterproofing', name: '건물방수', contact: 'CT02', hasLegacy: true, related: ['건물방수', '빗물누수 차단', '빌라·상가 누수'] },
  { code: 'S05', id: 'roof-waterproofing', name: '지붕방수', contact: 'CT02', hasLegacy: false, related: ['지붕방수', '지붕누수'] },
  { code: 'S06', id: 'exterior-painting', name: '외벽도색', contact: 'CT02', hasLegacy: true, related: ['외벽도색', '외벽도장', '방수 페인트'] },
];

function buildCanonicalPath(serviceSlug, regionRec) {
  if (regionRec.level === 'SIGUGUN') {
    return `/services/${serviceSlug}/${regionRec.provinceId}/${regionRec.regionSlug}`;
  }
  if (regionRec.level === 'DONG') {
    const parent = regionMap.get(regionRec.parentRegionId);
    if (!parent) return null;
    return `/services/${serviceSlug}/${regionRec.provinceId}/${parent.regionSlug}/${regionRec.regionSlug}`;
  }
  return null;
}

const serviceCoverage = [];
const pageCandidates = [];
const pageCandidateByKey = new Map(); // `${serviceId}::${regionId}` -> candidate

// 6.1 Core & Hub Page Candidates
const corePages = [
  { pageId: 'home', pageType: 'HOME', serviceId: null, regionId: null, path: '/', contact: 'CT02', contentStatus: 'EXISTING_REUSE' },
  { pageId: 'services-index', pageType: 'SERVICE_INDEX', serviceId: null, regionId: null, path: '/services', contact: 'CT02', contentStatus: 'EXISTING_REUSE' },
  { pageId: 'areas-index', pageType: 'AREA_INDEX', serviceId: null, regionId: null, path: '/areas', contact: 'CT02', contentStatus: 'PENDING_CONTENT' },
  { pageId: 'areas-seoul', pageType: 'AREA', serviceId: null, regionId: 'seoul', path: '/areas/seoul', contact: 'CT02', contentStatus: 'PENDING_CONTENT' },
  { pageId: 'areas-gyeonggi', pageType: 'AREA', serviceId: null, regionId: 'gyeonggi', path: '/areas/gyeonggi', contact: 'CT02', contentStatus: 'PENDING_CONTENT' },
  { pageId: 'areas-incheon', pageType: 'AREA', serviceId: null, regionId: 'incheon', path: '/areas/incheon', contact: 'CT02', contentStatus: 'PENDING_CONTENT' },
  { pageId: 'portfolio-index', pageType: 'CASE_INDEX', serviceId: null, regionId: null, path: '/portfolio', contact: 'CT02', contentStatus: 'EXISTING_REUSE' },
  { pageId: 'case-bucheon-sangdong-apartment', pageType: 'CASE', serviceId: 'window-caulking', regionId: 'gyeonggi-bucheon-wonmigu-sangdong', path: '/portfolio/bucheon-sangdong-apartment', contact: 'CT01', contentStatus: 'EXISTING_REUSE' },
  { pageId: 'case-incheon-guwol-apartment', pageType: 'CASE', serviceId: 'window-caulking', regionId: 'incheon-namdonggu-guwoldong', path: '/portfolio/incheon-guwol-apartment', contact: 'CT01', contentStatus: 'EXISTING_REUSE' },
  { pageId: 'case-seocho-bangbae-apartment', pageType: 'CASE', serviceId: 'window-caulking', regionId: 'seoul-seochogu-bangbaedong', path: '/portfolio/seocho-bangbae-apartment', contact: 'CT01', contentStatus: 'EXISTING_REUSE' },
];
for (const cp of corePages) {
  pageCandidates.push({
    pageId: cp.pageId,
    pageType: cp.pageType,
    serviceId: cp.serviceId,
    regionId: cp.regionId,
    canonicalPathCandidate: cp.path,
    relatedKeywords: [],
    contactProfileId: cp.contact,
    legacySourceCount: 0,
    contentStatus: cp.contentStatus,
    publicationStatus: 'UNPUBLISHED_CANDIDATE',
    verificationStatus: 'OBSERVED',
  });
}

// 6.2 Representative Service Pages (6)
for (const svc of SERVICES_META) {
  const rec = {
    pageId: `service-${svc.id}`,
    pageType: 'SERVICE',
    serviceId: svc.id,
    regionId: null,
    canonicalPathCandidate: `/services/${svc.id}`,
    relatedKeywords: svc.related,
    contactProfileId: svc.contact,
    legacySourceCount: 0,
    contentStatus: 'PENDING_CONTENT',
    publicationStatus: 'UNPUBLISHED_CANDIDATE',
    verificationStatus: 'OBSERVED',
  };
  pageCandidates.push(rec);
  pageCandidateByKey.set(`SERVICE::${svc.id}`, rec);
}

// 6.3 District Hub Pages (/areas/{province}/{district})
for (const reg of regionMaster) {
  if (reg.level === 'SIGUGUN' && reg.documentTargetClass === 'INDEPENDENT_CANDIDATE') {
    pageCandidates.push({
      pageId: `hub-areas-${reg.regionId}`,
      pageType: 'AREA',
      serviceId: null,
      regionId: reg.regionId,
      canonicalPathCandidate: `/areas/${reg.provinceId}/${reg.regionSlug}`,
      relatedKeywords: [],
      contactProfileId: 'CT02',
      legacySourceCount: 0,
      contentStatus: 'PENDING_CONTENT',
      publicationStatus: 'UNPUBLISHED_CANDIDATE',
      verificationStatus: 'OBSERVED',
    });
  }
}

// 6.4 Service × Region Coverage & SERVICE_AREA Page Candidates
// CRITICAL RULE: Do NOT multiply S05 (roof-waterproofing, no legacy keywords) into pageCandidates automatically!
// S05 is recorded in serviceCoverage as NEW_EXPANSION_CANDIDATE only.
const independentRegions = regionMaster.filter((r) => r.documentTargetClass === 'INDEPENDENT_CANDIDATE');
for (const svc of SERVICES_META) {
  for (const reg of independentRegions) {
    let covStatus = 'EXISTING_KEYWORD_CONFIRMED';
    let hasLegacy = true;
    let note = '기존 지역 키워드 근거 확인';

    if (!svc.hasLegacy) {
      covStatus = 'NEW_EXPANSION_CANDIDATE';
      hasLegacy = false;
      note = 'S05 지붕방수: 승인 대표 서비스이나 기존 지역 키워드 미보유 — 자동 발행/대량 후보 제외';
    } else if (reg.serviceCoverage === 'RESTORED_CANDIDATE') {
      covStatus = 'RESTORED_REGION_CANDIDATE';
      hasLegacy = reg.regionId === 'seoul-yangcheongu' && svc.code === 'S01';
      note = 'P06 양천구 복원 지역 (하위 법정동은 공식 Master 등록, 자동 발행 제외)';
    }

    serviceCoverage.push({
      coverageId: `cov-${svc.code}-${reg.regionId}`,
      serviceCode: svc.code,
      serviceId: svc.id,
      regionId: reg.regionId,
      provinceId: reg.provinceId,
      coverageStatus: covStatus,
      hasLegacyKeyword: hasLegacy,
      publicationStatus: 'UNPUBLISHED_CANDIDATE',
      notes: note,
    });

    // Generate PageDocument candidates ONLY for existing-backed services (S01, S02, S03, S04, S06)
    // and confirmed/restored regions (NOT S05 expansion candidates)
    if (svc.hasLegacy) {
      const cPath = buildCanonicalPath(svc.id, reg);
      if (cPath) {
        const cand = {
          pageId: `reg-${svc.id}-${reg.regionId}`,
          pageType: 'SERVICE_AREA',
          serviceId: svc.id,
          regionId: reg.regionId,
          canonicalPathCandidate: cPath,
          relatedKeywords: svc.related.map((k) => `${reg.name} ${k}`),
          contactProfileId: svc.contact,
          legacySourceCount: 0,
          contentStatus: 'PENDING_CONTENT',
          publicationStatus: 'UNPUBLISHED_CANDIDATE',
          verificationStatus: reg.verificationStatus,
        };
        pageCandidates.push(cand);
        pageCandidateByKey.set(`${svc.id}::${reg.regionId}`, cand);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 7. Build URL Migration Registry from RAINGUARD_V2_LEGACY_URL_INVENTORY_V1.1.csv (6,909 rows)
// ---------------------------------------------------------------------------
function parseCsv(filePath) {
  const txt = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const lines = txt.split(/\r?\n/).filter(Boolean);
  const parseLine = (line) => {
    const res = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (inQ) {
        if (c === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (c === '"') {
          inQ = false;
        } else {
          cur += c;
        }
      } else if (c === '"') {
        inQ = true;
      } else if (c === ',') {
        res.push(cur);
        cur = '';
      } else {
        cur += c;
      }
    }
    res.push(cur);
    return res;
  };
  const header = parseLine(lines[0]);
  return lines.slice(1).map((l) => {
    const vals = parseLine(l);
    const obj = {};
    header.forEach((h, i) => (obj[h] = vals[i] ?? ''));
    return obj;
  });
}

const legacyInventory = parseCsv(path.join(EXPORT_DIR, 'RAINGUARD_V2_LEGACY_URL_INVENTORY_V1.1.csv'));

const LEGACY_SVC_MAP = {
  창틀코킹: { id: 'window-caulking', contact: 'CT01', direct: true },
  창틀누수: { id: 'window-caulking', contact: 'CT01', direct: false },
  창틀실리콘: { id: 'window-caulking', contact: 'CT01', direct: false },
  샷시실리콘: { id: 'window-caulking', contact: 'CT01', direct: false },
  빗물누수: { id: 'building-waterproofing', contact: 'CT02', direct: false, isRainLeak: true },
  외벽보수: { id: 'exterior-wall-waterproofing', contact: 'CT02', direct: false },
  외벽방수: { id: 'exterior-wall-waterproofing', contact: 'CT02', direct: true },
  옥상방수: { id: 'rooftop-waterproofing', contact: 'CT02', direct: true },
  건물방수: { id: 'building-waterproofing', contact: 'CT02', direct: true },
  외벽도색: { id: 'exterior-painting', contact: 'CT02', direct: true },
};

// Map rawRegionName -> deterministic normalized regionId (ONLY if unambiguous!)
const rawRegionExactId = new Map();
for (const sm of sourceMappings) {
  if (!ambiguousRawRegionNames.has(sm.rawRegionName) && sm.normalizedRegionId) {
    rawRegionExactId.set(sm.rawRegionName, sm.normalizedRegionId);
  }
}

// Helper for legacy path-based allowedKeywords / regions.ts resolution
function resolveLegacyPathRegion(provinceSlug, rawSlug) {
  const ak = WINDOW_CAULKING_ALLOWED_REGIONS[rawSlug];
  if (ak) {
    if (ak.province === 'seoul') {
      if (!ak.parentDistrict) {
        const guName = ak.name.endsWith('구') ? ak.name : `${ak.name}구`;
        return regionMap.get(`seoul-${romanizeKorean(guName)}`)?.regionId || null;
      }
      const pGu = ak.parentDistrict.endsWith('구') ? ak.parentDistrict : `${ak.parentDistrict}구`;
      return regionMap.get(`seoul-${romanizeKorean(pGu)}-${romanizeKorean(ak.name)}`)?.regionId || null;
    }
    if (ak.province === 'gyeonggi') {
      if (!ak.parentDistrict) {
        const cityName = GYEONGGI_CITY_ALIAS[ak.name] || `${ak.name}시`;
        return regionMap.get(`gyeonggi-${romanizeKorean(cityName)}`)?.regionId || null;
      }
      const cityName = GYEONGGI_CITY_ALIAS[ak.parentDistrict] || `${ak.parentDistrict}시`;
      const cityId = `gyeonggi-${romanizeKorean(cityName)}`;
      // Direct dong under city or under general gu
      for (const r of regionMaster) {
        if (r.provinceId === 'gyeonggi' && r.cityId === cityId && r.level === 'DONG' && r.name === ak.name) {
          return r.regionId;
        }
      }
      return null;
    }
  }
  // regions.ts (22 cities)
  const prov = LEGACY_REGIONS_TS.find((p) => p.slug === provinceSlug);
  const city = prov?.cities.find((c) => c.slug === rawSlug);
  if (city) {
    if (provinceSlug === 'seoul') return regionMap.get(`seoul-${romanizeKorean(city.name)}`)?.regionId || null;
    if (provinceSlug === 'gyeonggi') return regionMap.get(`gyeonggi-${romanizeKorean(city.name)}`)?.regionId || null;
    if (provinceSlug === 'incheon') {
      if (city.name === '서구') return null; // 1:N split (서해구+검단구)
      return regionMap.get(`incheon-${romanizeKorean(city.name)}`)?.regionId || null;
    }
  }
  return null;
}

const migrationRecords = [];
const rainLeakReviewRecords = [];

for (const row of legacyInventory) {
  const rt = row.routeType;

  if (rt === 'HOME' || rt === 'SERVICE_INDEX' || rt === 'CASE_INDEX') {
    const pathPart = new URL(row.legacyUrl).pathname;
    migrationRecords.push({
      legacyUrl: row.legacyUrl,
      legacyKeyword: row.legacyKeyword,
      legacyRouteType: rt,
      legacySitemapStatus: row.sitemapStatus,
      legacyCanonical: row.canonicalStatus,
      legacyService: '',
      legacyRegion: '',
      legacyContactProfileId: rt === 'HOME' ? 'CT02_EXISTING' : 'CT01_DEFAULT',
      requiredContactProfileId: 'CT02',
      targetServiceId: null,
      targetRegionId: null,
      targetPageId: rt === 'HOME' ? 'home' : rt === 'SERVICE_INDEX' ? 'services-index' : 'portfolio-index',
      targetUrl: `https://sinbiroo.co.kr${pathPart}`,
      targetContactProfileId: 'CT02',
      contactCompatibility: 'MATCH',
      mappingType: 'UNCHANGED',
      migrationAction: 'KEEP',
      migrationReason: '기존 핵심 정적 페이지 유지 (P04 CT02 적용)',
      publicationStatus: 'EXISTING_LIVE',
      redirectStatus: 'INACTIVE',
      reviewStatus: 'KEEP_EXISTING',
      candidateRegionIds: [],
      evidence: row.evidence,
      notes: row.notes,
    });
    continue;
  }

  if (rt === 'CASE_DETAIL') {
    const pid = row.legacyKeyword;
    migrationRecords.push({
      legacyUrl: row.legacyUrl,
      legacyKeyword: pid,
      legacyRouteType: rt,
      legacySitemapStatus: row.sitemapStatus,
      legacyCanonical: row.canonicalStatus,
      legacyService: '창틀코킹',
      legacyRegion: row.regionCandidate,
      legacyContactProfileId: 'CT01_DEFAULT',
      requiredContactProfileId: 'CT01',
      targetServiceId: 'window-caulking',
      targetRegionId: null,
      targetPageId: `case-${pid}`,
      targetUrl: row.legacyUrl,
      targetContactProfileId: 'CT01',
      contactCompatibility: 'MATCH',
      mappingType: 'UNCHANGED',
      migrationAction: 'KEEP',
      migrationReason: '기존 시공사례 URL 영구 보호 (확정 요구사항 #17)',
      publicationStatus: 'EXISTING_LIVE',
      redirectStatus: 'INACTIVE',
      reviewStatus: 'KEEP_EXISTING',
      candidateRegionIds: [],
      evidence: row.evidence,
      notes: row.notes,
    });
    continue;
  }

  if (rt === 'SERVICE_DETAIL') {
    const isWindow = row.legacyKeyword === 'window-caulking';
    migrationRecords.push({
      legacyUrl: row.legacyUrl,
      legacyKeyword: row.legacyKeyword,
      legacyRouteType: rt,
      legacySitemapStatus: row.sitemapStatus,
      legacyCanonical: row.canonicalStatus,
      legacyService: row.legacyKeyword,
      legacyRegion: '',
      legacyContactProfileId: 'CT01_DEFAULT',
      requiredContactProfileId: isWindow ? 'CT01' : 'CT02',
      targetServiceId: isWindow ? 'window-caulking' : null,
      targetRegionId: null,
      targetPageId: isWindow ? 'service-window-caulking' : null,
      targetUrl: isWindow ? 'https://sinbiroo.co.kr/services/window-caulking' : null,
      targetContactProfileId: isWindow ? 'CT01' : 'NONE',
      contactCompatibility: isWindow ? 'MATCH' : 'UNRESOLVED',
      mappingType: isWindow ? 'UNCHANGED' : 'AMBIGUOUS',
      migrationAction: isWindow ? 'KEEP' : 'REVIEW',
      migrationReason: isWindow
        ? 'S01 창틀코킹 대표 서비스 URL 유지'
        : '기존 /services/leak-repair는 외벽누수+창틀보수 복합 내용 — S03/S04 최종 목적지 검토 필요',
      publicationStatus: 'EXISTING_LIVE',
      redirectStatus: 'INACTIVE',
      reviewStatus: isWindow ? 'KEEP_EXISTING' : 'REVIEW_REQUIRED',
      candidateRegionIds: [],
      evidence: row.evidence,
      notes: row.notes,
    });
    continue;
  }

  if (rt === 'REGION_HUB_NOINDEX' || rt === 'LEGACY_REGION_HUB') {
    const p = new URL(row.legacyUrl).pathname;
    const targetPath =
      p === '/sitemap-seoul'
        ? '/areas/seoul'
        : p === '/sitemap-incheon'
          ? '/areas/incheon'
          : p === '/sitemap-gyeonggi'
            ? '/areas/gyeonggi'
            : '/areas';
    const targetPid =
      p === '/sitemap-seoul'
        ? 'areas-seoul'
        : p === '/sitemap-incheon'
          ? 'areas-incheon'
          : p === '/sitemap-gyeonggi'
            ? 'areas-gyeonggi'
            : 'areas-index';
    migrationRecords.push({
      legacyUrl: row.legacyUrl,
      legacyKeyword: '',
      legacyRouteType: rt,
      legacySitemapStatus: row.sitemapStatus,
      legacyCanonical: row.canonicalStatus,
      legacyService: '',
      legacyRegion: p.replace('/sitemap-', ''),
      legacyContactProfileId: 'CT01_DEFAULT',
      requiredContactProfileId: 'CT02',
      targetServiceId: null,
      targetRegionId: p.startsWith('/sitemap-') ? p.replace('/sitemap-', '') : null,
      targetPageId: targetPid,
      targetUrl: `https://sinbiroo.co.kr${targetPath}`,
      targetContactProfileId: 'CT02',
      contactCompatibility: 'MATCH',
      mappingType: 'ONE_TO_ONE',
      migrationAction: 'REDIRECT',
      migrationReason: '기존 대량 링크/숨김 허브를 신규 계층형 /areas 허브로 순차 301 이전 후보',
      publicationStatus: 'UNPUBLISHED',
      redirectStatus: 'INACTIVE',
      reviewStatus: 'CANDIDATE_READY',
      candidateRegionIds: [],
      evidence: row.evidence,
      notes: row.notes,
    });
    continue;
  }

  if (rt === 'INTERNAL_QA_ROUTE') {
    migrationRecords.push({
      legacyUrl: row.legacyUrl,
      legacyKeyword: '',
      legacyRouteType: rt,
      legacySitemapStatus: row.sitemapStatus,
      legacyCanonical: row.canonicalStatus,
      legacyService: '',
      legacyRegion: '',
      legacyContactProfileId: 'NONE',
      requiredContactProfileId: 'NONE',
      targetServiceId: null,
      targetRegionId: null,
      targetPageId: null,
      targetUrl: null,
      targetContactProfileId: 'NONE',
      contactCompatibility: 'NOT_APPLICABLE',
      mappingType: 'NO_EQUIVALENT',
      migrationAction: 'RETIRE',
      migrationReason: '내부 QA 전용 경로 — 운영 노출 제거/차단 후보 (STEP 04 미삭제)',
      publicationStatus: 'EXISTING_LIVE',
      redirectStatus: 'INACTIVE',
      reviewStatus: 'CANDIDATE_READY',
      candidateRegionIds: [],
      evidence: row.evidence,
      notes: row.notes,
    });
    continue;
  }

  if (rt === 'BROKEN_RSS_LINK') {
    migrationRecords.push({
      legacyUrl: row.legacyUrl,
      legacyKeyword: row.legacyKeyword,
      legacyRouteType: rt,
      legacySitemapStatus: row.sitemapStatus,
      legacyCanonical: row.canonicalStatus,
      legacyService: '',
      legacyRegion: 'incheon/guwol',
      legacyContactProfileId: 'NONE',
      requiredContactProfileId: 'NONE',
      targetServiceId: 'window-caulking',
      targetRegionId: 'incheon-namdonggu-guwoldong',
      targetPageId: 'case-incheon-guwol-apartment',
      targetUrl: 'https://sinbiroo.co.kr/portfolio/incheon-guwol-apartment',
      targetContactProfileId: 'CT01',
      contactCompatibility: 'NOT_APPLICABLE',
      mappingType: 'NO_EQUIVALENT',
      migrationAction: 'FIX_BROKEN_REFERENCE',
      migrationReason: 'public/rss.xml 오기재 URL — 실제 포트폴리오 ID(incheon-guwol-apartment)로 참조 수정 필요',
      publicationStatus: 'BROKEN_SOURCE',
      redirectStatus: 'INACTIVE',
      reviewStatus: 'FIX_REQUIRED',
      candidateRegionIds: [],
      evidence: row.evidence,
      notes: row.notes,
    });
    continue;
  }

  if (rt === 'LEGACY_PATH_WINDOW_CAULKING' || rt === 'LEGACY_PATH_LEAK_REPAIR') {
    const parts = new URL(row.legacyUrl).pathname.split('/').filter(Boolean);
    const [svcSlug, provSlug, locSlug] = parts;
    const isWindow = rt === 'LEGACY_PATH_WINDOW_CAULKING';
    const resolvedRegionId = resolveLegacyPathRegion(provSlug, locSlug);
    const reqContact = isWindow ? 'CT01' : 'CT02';

    if (isWindow && resolvedRegionId) {
      const cand = pageCandidateByKey.get(`window-caulking::${resolvedRegionId}`);
      if (cand) {
        cand.legacySourceCount++;
        migrationRecords.push({
          legacyUrl: row.legacyUrl,
          legacyKeyword: row.legacyKeyword,
          legacyRouteType: rt,
          legacySitemapStatus: row.sitemapStatus,
          legacyCanonical: row.canonicalStatus,
          legacyService: svcSlug,
          legacyRegion: `${provSlug}/${locSlug}`,
          legacyContactProfileId: 'CT01_DEFAULT',
          requiredContactProfileId: 'CT01',
          targetServiceId: 'window-caulking',
          targetRegionId: resolvedRegionId,
          targetPageId: cand.pageId,
          targetUrl: `https://sinbiroo.co.kr${cand.canonicalPathCandidate}`,
          targetContactProfileId: 'CT01',
          contactCompatibility: 'MATCH',
          mappingType: 'MANY_TO_ONE',
          migrationAction: 'MERGE',
          migrationReason: '레거시 /window-caulking 경로를 신규 S01 경로형 URL로 순차 301 통합',
          publicationStatus: 'UNPUBLISHED',
          redirectStatus: 'INACTIVE',
          reviewStatus: 'CANDIDATE_READY',
          candidateRegionIds: [resolvedRegionId],
          evidence: row.evidence,
          notes: row.notes,
        });
        continue;
      }
    }

    // Unmatched legacy path (e.g. outside 675 legacy cities like Yongin/Hwaseong/Pyeongtaek/Paju or leak-repair ambiguous service)
    migrationRecords.push({
      legacyUrl: row.legacyUrl,
      legacyKeyword: row.legacyKeyword,
      legacyRouteType: rt,
      legacySitemapStatus: row.sitemapStatus,
      legacyCanonical: row.canonicalStatus,
      legacyService: svcSlug,
      legacyRegion: `${provSlug}/${locSlug}`,
      legacyContactProfileId: 'CT01_DEFAULT',
      requiredContactProfileId: reqContact,
      targetServiceId: isWindow ? 'window-caulking' : null,
      targetRegionId: resolvedRegionId,
      targetPageId: null,
      targetUrl: null,
      targetContactProfileId: 'NONE',
      contactCompatibility: 'UNRESOLVED',
      mappingType: resolvedRegionId ? 'AMBIGUOUS' : 'NO_EQUIVALENT',
      migrationAction: 'REVIEW',
      migrationReason: isWindow
        ? '레거시 allowedKeywords 전용 지역(기존 Sitemap 미등록) — 신규 Master 포함 여부 검토 필요'
        : '레거시 /leak-repair 경로 — S03/S04 최종 귀속 및 개편구(인천 서구) 검토 필요',
      publicationStatus: 'UNPUBLISHED',
      redirectStatus: 'INACTIVE',
      reviewStatus: 'REVIEW_REQUIRED',
      candidateRegionIds: resolvedRegionId ? [resolvedRegionId] : [],
      evidence: row.evidence,
      notes: row.notes,
    });
    continue;
  }

  // DYNAMIC_KEYWORD_QUERY (6,750 rows)
  const rawKw = row.legacyKeyword;
  const lastDash = rawKw.lastIndexOf('-');
  const rawRegion = rawKw.slice(0, lastDash);
  const rawSvc = rawKw.slice(lastDash + 1);
  const svcInfo = LEGACY_SVC_MAP[rawSvc];

  // Check ambiguity / isolation first
  const isHomonymous = ambiguousRawRegionNames.has(rawRegion);
  const isIncheon1ToN = INCHEON_LEGACY_1_TO_N.has(rawRegion);
  const isNonStandard = rawRegion === '팔달로';
  const isSidoOnly = rawRegion === '인천';

  let record;
  if (isHomonymous || isIncheon1ToN || isNonStandard || isSidoOnly) {
    const amb = ambiguityRecords.find((a) => a.legacyRegionName === rawRegion);
    const cands = amb ? amb.candidateRegionIds : isSidoOnly ? ['incheon'] : [];
    const mType = isHomonymous || isIncheon1ToN ? 'AMBIGUOUS' : 'NO_EQUIVALENT';
    const reason = isHomonymous
      ? `동일 동명(${rawRegion}) 충돌 — 후보 ${cands.length}개 행정구역 중 임의 선택 금지`
      : isIncheon1ToN
        ? `인천 2026-07 개편 1:2 분리(${rawRegion}) — 단일 신규 구 자동 통합 금지`
        : isNonStandard
          ? `비표준 지역명(${rawRegion}) — 공식 법정동/행정동 확인 후 처리`
          : `광역시 단독 키워드(${rawRegion}) — 광역 서비스 페이지 보류(DEFER)로 검토 격리`;

    record = {
      legacyUrl: row.legacyUrl,
      legacyKeyword: rawKw,
      legacyRouteType: rt,
      legacySitemapStatus: row.sitemapStatus,
      legacyCanonical: row.canonicalStatus,
      legacyService: rawSvc,
      legacyRegion: rawRegion,
      legacyContactProfileId: 'LEGACY_DYNAMIC_REGION_BASED',
      requiredContactProfileId: svcInfo.contact,
      targetServiceId: svcInfo.id,
      targetRegionId: null,
      targetPageId: null,
      targetUrl: null,
      targetContactProfileId: 'NONE',
      contactCompatibility: 'UNRESOLVED',
      mappingType: mType,
      migrationAction: 'REVIEW',
      migrationReason: reason,
      publicationStatus: 'UNPUBLISHED',
      redirectStatus: 'INACTIVE',
      reviewStatus: 'REVIEW_REQUIRED',
      candidateRegionIds: cands,
      evidence: row.evidence,
      notes: svcInfo.isRainLeak ? 'P02 빗물누수 CT02 필수 + 지역 모호/미확정으로 REVIEW 격리' : '',
    };
  } else {
    const targetRegionId = rawRegionExactId.get(rawRegion) || null;
    const cand = targetRegionId ? pageCandidateByKey.get(`${svcInfo.id}::${targetRegionId}`) : null;
    if (cand) {
      cand.legacySourceCount++;
      const isDirect = svcInfo.direct && regionMap.get(targetRegionId)?.name === rawRegion;
      const mType = isDirect ? 'ONE_TO_ONE' : 'MANY_TO_ONE';
      const action = isDirect ? 'REDIRECT' : 'MERGE';
      const contactMatch = cand.contactProfileId === svcInfo.contact ? 'MATCH' : 'CONFLICT';
      record = {
        legacyUrl: row.legacyUrl,
        legacyKeyword: rawKw,
        legacyRouteType: rt,
        legacySitemapStatus: row.sitemapStatus,
        legacyCanonical: row.canonicalStatus,
        legacyService: rawSvc,
        legacyRegion: rawRegion,
        legacyContactProfileId: 'LEGACY_DYNAMIC_REGION_BASED',
        requiredContactProfileId: svcInfo.contact,
        targetServiceId: svcInfo.id,
        targetRegionId,
        targetPageId: cand.pageId,
        targetUrl: `https://sinbiroo.co.kr${cand.canonicalPathCandidate}`,
        targetContactProfileId: cand.contactProfileId,
        contactCompatibility: contactMatch,
        mappingType: mType,
        migrationAction: contactMatch === 'MATCH' ? action : 'REVIEW',
        migrationReason: svcInfo.isRainLeak
          ? 'P02 빗물누수 -> S04 건물방수(CT02) 1순위 목적지 후보 (CT02 일치, 발행 후 순차 301)'
          : isDirect
            ? '대표 작업명 + 정규화 지역 1:1 순차 301 후보'
            : `${rawSvc} -> ${svcInfo.id} 클러스터/별칭 N:1 순차 301 통합 후보`,
        publicationStatus: 'UNPUBLISHED',
        redirectStatus: 'INACTIVE',
        reviewStatus: contactMatch === 'MATCH' ? 'CANDIDATE_READY' : 'REVIEW_REQUIRED',
        candidateRegionIds: [targetRegionId],
        evidence: row.evidence,
        notes: svcInfo.isRainLeak ? 'P02 빗물누수 CT02 정합성 확인 완료(S01 자동 매핑 금지 준수)' : '',
      };
    } else {
      record = {
        legacyUrl: row.legacyUrl,
        legacyKeyword: rawKw,
        legacyRouteType: rt,
        legacySitemapStatus: row.sitemapStatus,
        legacyCanonical: row.canonicalStatus,
        legacyService: rawSvc,
        legacyRegion: rawRegion,
        legacyContactProfileId: 'LEGACY_DYNAMIC_REGION_BASED',
        requiredContactProfileId: svcInfo.contact,
        targetServiceId: svcInfo.id,
        targetRegionId,
        targetPageId: null,
        targetUrl: null,
        targetContactProfileId: 'NONE',
        contactCompatibility: 'UNRESOLVED',
        mappingType: 'NO_EQUIVALENT',
        migrationAction: 'REVIEW',
        migrationReason: '정규화 목적지 후보 미매칭 — 검토 격리',
        publicationStatus: 'UNPUBLISHED',
        redirectStatus: 'INACTIVE',
        reviewStatus: 'REVIEW_REQUIRED',
        candidateRegionIds: [],
        evidence: row.evidence,
        notes: '',
      };
    }
  }

  migrationRecords.push(record);
  if (svcInfo.isRainLeak) {
    rainLeakReviewRecords.push({
      legacyUrl: record.legacyUrl,
      legacyKeyword: record.legacyKeyword,
      legacyRegion: record.legacyRegion,
      requiredContactProfileId: record.requiredContactProfileId,
      recommendedTargetServiceId: record.targetServiceId,
      targetRegionId: record.targetRegionId || '',
      targetUrl: record.targetUrl || '',
      targetContactProfileId: record.targetContactProfileId,
      contactCompatibility: record.contactCompatibility,
      mappingType: record.mappingType,
      migrationAction: record.migrationAction,
      reviewStatus: record.reviewStatus,
      reason: record.migrationReason,
    });
  }
}

// ---------------------------------------------------------------------------
// 8. Write Standalone JSON Datasets inside Rainguard (src/data/v2/*.json)
// ---------------------------------------------------------------------------
fs.writeFileSync(path.join(V2_DATA_DIR, 'regions.data.json'), JSON.stringify(regionMaster, null, 2), 'utf8');
fs.writeFileSync(path.join(V2_DATA_DIR, 'region-source-mapping.json'), JSON.stringify(sourceMappings, null, 2), 'utf8');
fs.writeFileSync(path.join(V2_DATA_DIR, 'region-ambiguity.json'), JSON.stringify(ambiguityRecords, null, 2), 'utf8');
fs.writeFileSync(path.join(V2_DATA_DIR, 'service-coverage.json'), JSON.stringify(serviceCoverage, null, 2), 'utf8');
fs.writeFileSync(path.join(V2_DATA_DIR, 'page-candidates.json'), JSON.stringify(pageCandidates, null, 2), 'utf8');
fs.writeFileSync(path.join(V2_DATA_DIR, 'url-migration.json'), JSON.stringify(migrationRecords, null, 2), 'utf8');

// ---------------------------------------------------------------------------
// 9. Export 8 External Inspection CSVs (RFC 4180 strict quoting, UTF-8 BOM)
// ---------------------------------------------------------------------------
function writeCsv(fileName, headers, dataRows) {
  const esc = (v) => {
    const s = Array.isArray(v) ? v.join('|') : v === null || v === undefined ? '' : String(v);
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lines = [headers.join(','), ...dataRows.map((r) => headers.map((h) => esc(r[h])).join(','))];
  fs.writeFileSync(path.join(EXPORT_DIR, fileName), '\uFEFF' + lines.join('\n'), 'utf8');
}

// 2. SERVICE REGISTRY CSV
const svcRows = [
  { serviceCode: 'S01', serviceId: 'window-caulking', slug: 'window-caulking', displayName: '창틀코킹', contactProfileId: 'CT01', phone: '010-7774-5823', heroSlotId: 'H01', legacyKeywordAliases: '창틀코킹|창틀누수|창틀실리콘|샷시실리콘', existingPortfolioIds: 'bucheon-sangdong-apartment|incheon-guwol-apartment|seocho-bangbae-apartment', serviceCoverage: 'EXISTING_CONFIRMED', publicationStatus: 'UNPUBLISHED_CANDIDATE', enableKakao: 'true' },
  { serviceCode: 'S02', serviceId: 'rooftop-waterproofing', slug: 'rooftop-waterproofing', displayName: '옥상방수', contactProfileId: 'CT02', phone: '010-4667-5568', heroSlotId: 'H02', legacyKeywordAliases: '옥상방수', existingPortfolioIds: 'waterproof-case-2', serviceCoverage: 'EXISTING_CONFIRMED', publicationStatus: 'UNPUBLISHED_CANDIDATE', enableKakao: 'true' },
  { serviceCode: 'S03', serviceId: 'exterior-wall-waterproofing', slug: 'exterior-wall-waterproofing', displayName: '외벽방수', contactProfileId: 'CT02', phone: '010-4667-5568', heroSlotId: 'H03', legacyKeywordAliases: '외벽방수|외벽보수', existingPortfolioIds: 'waterproof-case-3', serviceCoverage: 'EXISTING_CONFIRMED', publicationStatus: 'UNPUBLISHED_CANDIDATE', enableKakao: 'true' },
  { serviceCode: 'S04', serviceId: 'building-waterproofing', slug: 'building-waterproofing', displayName: '건물방수', contactProfileId: 'CT02', phone: '010-4667-5568', heroSlotId: 'H04', legacyKeywordAliases: '건물방수', existingPortfolioIds: 'waterproof-case-1|waterproof-case-5', serviceCoverage: 'EXISTING_CONFIRMED', publicationStatus: 'UNPUBLISHED_CANDIDATE', enableKakao: 'true' },
  { serviceCode: 'S05', serviceId: 'roof-waterproofing', slug: 'roof-waterproofing', displayName: '지붕방수', contactProfileId: 'CT02', phone: '010-4667-5568', heroSlotId: 'H05', legacyKeywordAliases: '', existingPortfolioIds: 'waterproof-case-4', serviceCoverage: 'APPROVED_EXPANSION_CANDIDATE', publicationStatus: 'UNPUBLISHED_CANDIDATE', enableKakao: 'true' },
  { serviceCode: 'S06', serviceId: 'exterior-painting', slug: 'exterior-painting', displayName: '외벽도색', contactProfileId: 'CT02', phone: '010-4667-5568', heroSlotId: 'H06', legacyKeywordAliases: '외벽도색', existingPortfolioIds: '', serviceCoverage: 'EXISTING_CONFIRMED', publicationStatus: 'UNPUBLISHED_CANDIDATE', enableKakao: 'true' },
];
writeCsv(
  'RAINGUARD_V2_SERVICE_REGISTRY_V1.0.csv',
  ['serviceCode', 'serviceId', 'slug', 'displayName', 'contactProfileId', 'phone', 'heroSlotId', 'legacyKeywordAliases', 'existingPortfolioIds', 'serviceCoverage', 'publicationStatus', 'enableKakao'],
  svcRows
);

// 3. REGION MASTER CSV
writeCsv(
  'RAINGUARD_V2_REGION_MASTER_V1.0.csv',
  ['regionId', 'name', 'fullName', 'level', 'regionSlug', 'provinceId', 'cityId', 'districtId', 'parentRegionId', 'subdivisionType', 'officialCode', 'officialCodeType', 'aliases', 'documentTargetClass', 'serviceCoverage', 'verificationStatus', 'sourceReference', 'effectiveDate'],
  regionMaster
);

// 4. REGION SOURCE MAPPING CSV
writeCsv(
  'RAINGUARD_V2_REGION_SOURCE_MAPPING_V1.0.csv',
  ['sourceOrder', 'sourceFile', 'sourceGroup', 'rawRegionName', 'rawParentName', 'rawLevel', 'generatesLegacyQueryUrl', 'isFirstOccurrenceInSitemap', 'normalizedRegionId', 'normalizationType', 'verificationStatus', 'notes'],
  sourceMappings
);

// 5. REGION REVIEW QUEUE CSV
writeCsv(
  'RAINGUARD_V2_REGION_REVIEW_QUEUE_V1.0.csv',
  ['legacyRegionName', 'ambiguityCategory', 'candidateRegionIds', 'existingResolverResult', 'ambiguityReason', 'resolutionEvidence', 'reviewStatus'],
  ambiguityRecords
);

// 6. SERVICE COVERAGE CSV
writeCsv(
  'RAINGUARD_V2_SERVICE_COVERAGE_V1.0.csv',
  ['coverageId', 'serviceCode', 'serviceId', 'regionId', 'provinceId', 'coverageStatus', 'hasLegacyKeyword', 'publicationStatus', 'notes'],
  serviceCoverage
);

// 7. PAGE CANDIDATES CSV
writeCsv(
  'RAINGUARD_V2_PAGE_CANDIDATES_V1.0.csv',
  ['pageId', 'pageType', 'serviceId', 'regionId', 'canonicalPathCandidate', 'relatedKeywords', 'contactProfileId', 'legacySourceCount', 'contentStatus', 'publicationStatus', 'verificationStatus'],
  pageCandidates
);

// 8. URL MIGRATION REGISTRY CSV
writeCsv(
  'RAINGUARD_V2_URL_MIGRATION_REGISTRY_V1.0.csv',
  ['legacyUrl', 'legacyKeyword', 'legacyRouteType', 'legacySitemapStatus', 'legacyCanonical', 'legacyService', 'legacyRegion', 'legacyContactProfileId', 'requiredContactProfileId', 'targetServiceId', 'targetRegionId', 'targetPageId', 'targetUrl', 'targetContactProfileId', 'contactCompatibility', 'mappingType', 'migrationAction', 'migrationReason', 'publicationStatus', 'redirectStatus', 'reviewStatus', 'candidateRegionIds', 'evidence', 'notes'],
  migrationRecords
);

// 9. RAIN LEAK MAPPING REVIEW CSV
writeCsv(
  'RAINGUARD_V2_RAIN_LEAK_MAPPING_REVIEW_V1.0.csv',
  ['legacyUrl', 'legacyKeyword', 'legacyRegion', 'requiredContactProfileId', 'recommendedTargetServiceId', 'targetRegionId', 'targetUrl', 'targetContactProfileId', 'contactCompatibility', 'mappingType', 'migrationAction', 'reviewStatus', 'reason'],
  rainLeakReviewRecords
);

// Print summary statistics
const countBy = (arr, fn) => arr.reduce((acc, x) => { const k = fn(x); acc[k] = (acc[k] || 0) + 1; return acc; }, {});
console.log(
  JSON.stringify(
    {
      rawSourceEntries: sourceMappings.length,
      uniqueRawRegionStrings: seenRawRegionNames.size,
      regionMasterTotal: regionMaster.length,
      regionMasterByProvince: countBy(regionMaster, (r) => r.provinceId),
      regionMasterByLevel: countBy(regionMaster, (r) => r.level),
      regionMasterIndependentCandidates: independentRegions.length,
      yangcheonRestoredRegions: regionMaster.filter((r) => r.regionId.startsWith('seoul-yangcheongu')).map((r) => r.regionId),
      ambiguityQueueCount: ambiguityRecords.length,
      ambiguityByCategory: countBy(ambiguityRecords, (a) => a.ambiguityCategory),
      serviceCoverageTotal: serviceCoverage.length,
      serviceCoverageByStatus: countBy(serviceCoverage, (c) => c.coverageStatus),
      pageCandidatesTotal: pageCandidates.length,
      pageCandidatesByType: countBy(pageCandidates, (p) => p.pageType),
      migrationTotal: migrationRecords.length,
      migrationByAction: countBy(migrationRecords, (m) => m.migrationAction),
      migrationByMappingType: countBy(migrationRecords, (m) => m.mappingType),
      migrationByContactCompat: countBy(migrationRecords, (m) => m.contactCompatibility),
      rainLeakTotal: rainLeakReviewRecords.length,
      rainLeakByAction: countBy(rainLeakReviewRecords, (r) => r.migrationAction),
      rainLeakByReviewStatus: countBy(rainLeakReviewRecords, (r) => r.reviewStatus),
    },
    null,
    2
  )
);

// §06 E: Automatically chain STEP 05A V1.1 reconciliation so re-running build NEVER reverts V1.1 to V1.0
if (process.env.RAINGUARD_SKIP_RECONCILE !== 'true') {
  execFileSync(process.execPath, [path.join(WORKSPACE, 'scripts', 'v2-data', 'reconcile-step04-data.mjs')], {
    stdio: 'inherit',
    env: {
      ...process.env,
      RAINGUARD_V2_OUT_DIR: V2_DATA_DIR,
      RAINGUARD_EXPORT_DIR: EXPORT_DIR,
    },
  });
}
