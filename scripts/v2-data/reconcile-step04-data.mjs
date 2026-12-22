import fs from 'node:fs';
import path from 'node:path';

const WORKSPACE = process.cwd();
const V2_DIR = process.env.RAINGUARD_V2_OUT_DIR || path.join(WORKSPACE, 'src', 'data', 'v2');
const EXPORT_DIR =
  process.env.RAINGUARD_EXPORT_DIR ||
  'C:\\Users\\wogus\\.gemini\\antigravity\\brain\\78d6caf4-7f25-472f-8b50-21cdb07c97ce\\audit_exports';

function loadJson(name) {
  return JSON.parse(fs.readFileSync(path.join(V2_DIR, name), 'utf8'));
}
function saveJson(name, data) {
  fs.writeFileSync(path.join(V2_DIR, name), JSON.stringify(data, null, 2), 'utf8');
}
function writeCsv(fileName, headers, dataRows) {
  const esc = (v) => {
    const s = Array.isArray(v) ? v.join('|') : v === null || v === undefined ? '' : String(v);
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lines = [headers.join(','), ...dataRows.map((r) => headers.map((h) => esc(r[h])).join(','))];
  fs.writeFileSync(path.join(EXPORT_DIR, fileName), '\uFEFF' + lines.join('\n'), 'utf8');
}

const regions = loadJson('regions.data.json');
const ambiguity = loadJson('region-ambiguity.json');
const coverage = loadJson('service-coverage.json');
const candidates = loadJson('page-candidates.json');

// 1. Add separated official code fields (beopjeongCode, haengjeongCode) to Region Master (no guessing)
const updatedRegions = regions.map((r) => ({
  ...r,
  beopjeongCode: r.beopjeongCode ?? null,
  haengjeongCode: r.haengjeongCode ?? null,
}));

// 2. Add Incheon SIDO_ONLY (10 existing URLs) to Region Review Queue if not present
const hasIncheonSido = ambiguity.some((a) => a.legacyRegionName === '인천' && a.ambiguityCategory === 'SIDO_ONLY');
const updatedAmbiguity = hasIncheonSido
  ? ambiguity
  : [
      ...ambiguity,
      {
        legacyRegionName: '인천',
        ambiguityCategory: 'SIDO_ONLY',
        candidateRegionIds: ['incheon'],
        existingResolverResult: 'EXPANSION_REGIONS_DATA:인천 광역시 단독 쿼리 URL 10건 생성',
        ambiguityReason:
          '인천 광역권 전체 검색 의도 — 특정 자치구로 임의 매핑 금지. 광역 서비스 페이지(DEFER) 또는 /areas/incheon 허브 연계 여부 검토 필요',
        resolutionEvidence: 'STEP 05A §05-C 광역권 검토 큐 보완 (기존 URL 10건 REVIEW 상태)',
        reviewStatus: 'REVIEW_REQUIRED',
      },
    ];

// 3. Trace all 182 legacySourceCount === 0 SERVICE_AREA candidates
const regionById = new Map(updatedRegions.map((r) => [r.regionId, r]));
const homonymousRegionIds = new Set(
  updatedAmbiguity.filter((a) => a.ambiguityCategory === 'HOMONYMOUS_DONG').flatMap((a) => a.candidateRegionIds)
);

const zeroCandidates = candidates.filter((c) => c.pageType === 'SERVICE_AREA' && c.legacySourceCount === 0);
const zeroKeys = new Set();
const reconciliationRows = [];

for (const c of zeroCandidates) {
  const reg = regionById.get(c.regionId);
  const isYangcheon = c.regionId.startsWith('seoul-yangcheongu');
  const isHomonymous = homonymousRegionIds.has(c.regionId);

  let category = 'EVIDENCE_UNCONFIRMED';
  let prevCovStatus = 'EXISTING_KEYWORD_CONFIRMED';
  let newCovStatus = 'UNVERIFIED_HOLD';
  let reason = '';

  if (isYangcheon) {
    category = 'YANGCHEON_RESTORED_CANDIDATE';
    prevCovStatus = 'RESTORED_REGION_CANDIDATE';
    newCovStatus = 'RESTORED_REGION_CANDIDATE';
    reason = 'P06 양천구 복원 대상(기존 Sitemap 키워드 없음, 자동 발행 금지 유지)';
  } else if (isHomonymous) {
    category = 'HOMONYMOUS_DONG_SEPARATED';
    prevCovStatus = 'EXISTING_KEYWORD_CONFIRMED';
    newCovStatus = 'HOMONYMOUS_DONG_SEPARATED_CANDIDATE';
    reason = `동일 동명(${reg?.name}) 분리 생성 후보 — 원본 키워드는 존재하나 기존 단독 쿼리 URL이 모호하여 REVIEW 격리됨`;
    zeroKeys.add(`${c.serviceId}::${c.regionId}`);
  } else {
    reason = '근거 미확인 후보 — 자동 발행 차단';
  }

  reconciliationRows.push({
    pageId: c.pageId,
    serviceId: c.serviceId,
    regionId: c.regionId,
    regionFullName: reg?.fullName || '',
    canonicalPathCandidate: c.canonicalPathCandidate,
    legacySourceCount: c.legacySourceCount,
    reconciliationCategory: category,
    previousCoverageStatus: prevCovStatus,
    updatedCoverageStatus: newCovStatus,
    reason,
  });
}

// 4. Update Service Coverage statuses for homonymous separated candidates
let coverageReclassified = 0;
const updatedCoverage = coverage.map((cov) => {
  if (zeroKeys.has(`${cov.serviceId}::${cov.regionId}`) && cov.coverageStatus === 'EXISTING_KEYWORD_CONFIRMED') {
    coverageReclassified++;
    return {
      ...cov,
      coverageStatus: 'HOMONYMOUS_DONG_SEPARATED_CANDIDATE',
      notes: '동일 동명 분리 후보(기존 단독 URL은 AMBIGUOUS 격리, 자동 발행 제외)',
    };
  }
  return cov;
});

// 5. Add existingLiveStatus to Page Candidates (separate existing live protection vs V2 publication)
const EXISTING_LIVE_PATHS = new Set([
  '/',
  '/services',
  '/services/window-caulking',
  '/portfolio',
  '/portfolio/bucheon-sangdong-apartment',
  '/portfolio/incheon-guwol-apartment',
  '/portfolio/seocho-bangbae-apartment',
]);
const updatedCandidates = candidates.map((c) => ({
  ...c,
  existingLiveStatus: EXISTING_LIVE_PATHS.has(c.canonicalPathCandidate) ? 'LIVE_PROTECTED' : 'NONE',
}));

// Save updated V2 JSON datasets
saveJson('regions.data.json', updatedRegions);
saveJson('region-ambiguity.json', updatedAmbiguity);
saveJson('service-coverage.json', updatedCoverage);
saveJson('page-candidates.json', updatedCandidates);

// Export Reconciliation CSV + Versioned V1.1 CSVs (never overwrite STEP 04 V1.0 CSVs!)
writeCsv(
  'RAINGUARD_V2_STEP05A_DATA_RECONCILIATION_V1.0.csv',
  ['pageId', 'serviceId', 'regionId', 'regionFullName', 'canonicalPathCandidate', 'legacySourceCount', 'reconciliationCategory', 'previousCoverageStatus', 'updatedCoverageStatus', 'reason'],
  reconciliationRows
);
writeCsv(
  'RAINGUARD_V2_REGION_MASTER_V1.1.csv',
  ['regionId', 'name', 'fullName', 'level', 'regionSlug', 'provinceId', 'cityId', 'districtId', 'parentRegionId', 'subdivisionType', 'officialCode', 'beopjeongCode', 'haengjeongCode', 'officialCodeType', 'aliases', 'documentTargetClass', 'serviceCoverage', 'verificationStatus', 'sourceReference', 'effectiveDate'],
  updatedRegions
);
writeCsv(
  'RAINGUARD_V2_REGION_REVIEW_QUEUE_V1.1.csv',
  ['legacyRegionName', 'ambiguityCategory', 'candidateRegionIds', 'existingResolverResult', 'ambiguityReason', 'resolutionEvidence', 'reviewStatus'],
  updatedAmbiguity
);
writeCsv(
  'RAINGUARD_V2_SERVICE_COVERAGE_V1.1.csv',
  ['coverageId', 'serviceCode', 'serviceId', 'regionId', 'provinceId', 'coverageStatus', 'hasLegacyKeyword', 'publicationStatus', 'notes'],
  updatedCoverage
);
writeCsv(
  'RAINGUARD_V2_PAGE_CANDIDATES_V1.1.csv',
  ['pageId', 'pageType', 'serviceId', 'regionId', 'canonicalPathCandidate', 'relatedKeywords', 'contactProfileId', 'legacySourceCount', 'contentStatus', 'existingLiveStatus', 'publicationStatus', 'verificationStatus'],
  updatedCandidates
);

const byCat = reconciliationRows.reduce((a, r) => { a[r.reconciliationCategory] = (a[r.reconciliationCategory] || 0) + 1; return a; }, {});
const covByStatus = updatedCoverage.reduce((a, c) => { a[c.coverageStatus] = (a[c.coverageStatus] || 0) + 1; return a; }, {});
console.log(JSON.stringify({
  zeroCandidatesTotal: reconciliationRows.length,
  reconciliationByCategory: byCat,
  coverageReclassified,
  updatedCoverageByStatus: covByStatus,
  updatedAmbiguityCount: updatedAmbiguity.length,
  liveProtectedCount: updatedCandidates.filter((c) => c.existingLiveStatus === 'LIVE_PROTECTED').length,
}, null, 2));
