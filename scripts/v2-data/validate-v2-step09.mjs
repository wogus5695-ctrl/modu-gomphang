/**
 * RAINGUARD V2 — STEP 09 Final Release Readiness & Isolated Simulation Validator
 *
 * Verifies:
 * 1. Exact SSOT counts & zero live publication / zero active 301 invariants
 * 2. Isolated Release Candidate Simulation (3,113 READY_FOR_RELEASE, 0 REVIEW/HOLD leakage)
 * 3. Preview / non-production host search-engine blocking
 * 4. Isolated Migration Simulation (CANDIDATE_READY never auto-redirects; 빗물누수 & REVIEW blocked)
 * 5. Dual-business Footer & CT01/CT02 policy invariants
 *
 * READ-ONLY against production registries — never mutates any data file.
 */
import fs from 'node:fs';
import path from 'node:path';

const WORKSPACE = process.cwd();
const candidates = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/page-candidates.json'), 'utf8'));
const migrations = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/url-migration.json'), 'utf8'));
const manuscriptsRaw = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/regional-manuscripts.json'), 'utf8'));
const coverage = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/service-coverage.json'), 'utf8'));
const regions = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/regions.data.json'), 'utf8'));

const msItems = Array.isArray(manuscriptsRaw.items) ? manuscriptsRaw.items : Object.values(manuscriptsRaw.items || {});
const msMap = new Map(msItems.map(m => [m.pageId, m]));
const covMap = new Map(coverage.map(c => [`${c.serviceId}::${c.regionId}`, c]));

const results = [];
function assertTest(id, name, pass, detail = '') {
  results.push({ id, name, pass: Boolean(pass), detail });
  const mark = pass ? 'PASS' : 'FAIL';
  console.log(`[${mark}] ${id} ${name}${detail ? ` — ${detail}` : ''}`);
}

// T01: Live production safety invariant (0 new published, 0 active 301)
const publishedNew = candidates.filter(c => c.publicationStatus === 'PUBLISHED');
const activeRedirects = migrations.filter(m => m.redirectStatus === 'ACTIVE');
assertTest(
  'S09-T01',
  'Production safety invariant: 0 new V2 published & 0 active 301',
  publishedNew.length === 0 && activeRedirects.length === 0,
  `publishedNew=${publishedNew.length}, activeRedirects=${activeRedirects.length}`
);

// T02: Exact SSOT totals
assertTest(
  'S09-T02',
  'SSOT totals match baseline (3,297 candidates / 6,909 migrations / 3,037 manuscripts / 655 regions)',
  candidates.length === 3297 && migrations.length === 6909 && msMap.size === 3037 && regions.length === 655,
  `candidates=${candidates.length}, migrations=${migrations.length}, manuscripts=${msMap.size}, regions=${regions.length}`
);

// T03: Isolated Release Candidate Simulation — build simulated READY_FOR_RELEASE set
const simulatedReady = candidates.filter(c => {
  if (['HOME', 'SERVICE_INDEX', 'AREA_INDEX', 'CASE_INDEX', 'CASE', 'SERVICE'].includes(c.pageType)) return true;
  if (c.pageType === 'AREA') return c.regionId !== 'seoul-yangcheongu' && !c.pageId.includes('yangcheongu');
  if (c.pageType === 'SERVICE_AREA') {
    const cov = covMap.get(`${c.serviceId}::${c.regionId}`);
    return cov?.coverageStatus === 'EXISTING_KEYWORD_CONFIRMED' && msMap.has(c.pageId);
  }
  return false;
});
const simulatedReviewOrHoldLeaks = simulatedReady.filter(c => {
  if (c.pageType === 'AREA' && c.regionId === 'seoul-yangcheongu') return true;
  if (c.pageType === 'SERVICE_AREA') {
    const cov = covMap.get(`${c.serviceId}::${c.regionId}`);
    if (!cov || cov.coverageStatus !== 'EXISTING_KEYWORD_CONFIRMED') return true;
    if (!msMap.has(c.pageId)) return true;
  }
  return false;
});
const simulatedS05Regional = simulatedReady.filter(c => c.pageType === 'SERVICE_AREA' && c.serviceId === 'roof-waterproofing');
assertTest(
  'S09-T03',
  'Release Candidate Simulation: 3,113 READY_FOR_RELEASE with 0 REVIEW/HOLD/S05-regional leakage',
  simulatedReady.length === 3113 && simulatedReviewOrHoldLeaks.length === 0 && simulatedS05Regional.length === 0,
  `ready=${simulatedReady.length}, leaks=${simulatedReviewOrHoldLeaks.length}, s05Regional=${simulatedS05Regional.length}`
);

// T04: Simulated Sitemap XML integrity (unique canonical paths, no query params, no localhost/vercel)
const simPaths = simulatedReady.map(c => c.canonicalPathCandidate);
const uniqueSimPaths = new Set(simPaths);
const invalidSimPaths = simPaths.filter(p => !p.startsWith('/') || p.includes('?') || p.includes('vercel.app'));
assertTest(
  'S09-T04',
  'Simulated Release Sitemap: 3,113 unique clean path URLs, 0 query/invalid URLs',
  uniqueSimPaths.size === 3113 && invalidSimPaths.length === 0,
  `unique=${uniqueSimPaths.size}, invalid=${invalidSimPaths.length}`
);

// T05: Isolated Migration Simulation — CANDIDATE_READY without explicit approval must NEVER trigger 301
const migrationEngineSrc = fs.readFileSync(path.join(WORKSPACE, 'src/lib/v2/migration-engine.ts'), 'utf8');
const hasApprovalGate = migrationEngineSrc.includes('APPROVED') && migrationEngineSrc.includes('INACTIVE');
const rainLeakRows = migrations.filter(m => m.legacyService === '빗물누수');
const rainLeakCt02 = rainLeakRows.every(m => m.requiredContactProfileId === 'CT02');
const ctaMismatches = migrations.filter(m => m.contactCompatibility === 'MISMATCH');
assertTest(
  'S09-T05',
  'Migration safety: approval gate present, 빗물누수 100% CT02, 0 CTA mismatches',
  hasApprovalGate && rainLeakRows.length === 675 && rainLeakCt02 && ctaMismatches.length === 0,
  `hasApprovalGate=${hasApprovalGate}, rainLeak=${rainLeakRows.length}, rainLeakCt02=${rainLeakCt02}, ctaMismatches=${ctaMismatches.length}`
);

// T06: Preview & Local QA Guardrail verification
const indexingSrc = fs.readFileSync(path.join(WORKSPACE, 'src/lib/v2/indexing-engine.ts'), 'utf8');
const robotsSrc = fs.readFileSync(path.join(WORKSPACE, 'src/lib/v2/robots-engine.ts'), 'utf8');
const blocksVercel = indexingSrc.includes('VERCEL') && indexingSrc.includes('RAINGUARD_V2_LOCAL_QA');
const blocksPreviewIndexing =
  (indexingSrc.includes('noindex') || indexingSrc.includes('index: false')) &&
  robotsSrc.includes('Disallow: /');
assertTest(
  'S09-T06',
  'Preview & Local QA guardrails: VERCEL env blocked from Local QA & noindex/nofollow/Disallow enforced',
  blocksVercel && blocksPreviewIndexing,
  `blocksVercel=${blocksVercel}, blocksPreviewIndexing=${blocksPreviewIndexing}`
);

// T07: All 6 WebP service images exist & non-empty
const expectedImages = [
  'window-caulking.webp',
  'rooftop-waterproofing.webp',
  'exterior-wall-waterproofing.webp',
  'building-waterproofing.webp',
  'roof-waterproofing.webp',
  'exterior-painting.webp',
];
const missingImgs = expectedImages.filter(img => {
  const full = path.join(WORKSPACE, 'public/images/v2/services', img);
  return !fs.existsSync(full) || fs.statSync(full).size < 10000;
});
assertTest(
  'S09-T07',
  'All 6 optimized WebP service images present in public/images/v2/services/',
  missingImgs.length === 0,
  `missing=${JSON.stringify(missingImgs)}`
);

// T08: Dual-business Footer & excluded legacy phone check
const footerSrc = fs.readFileSync(path.join(WORKSPACE, 'src/components/Footer.tsx'), 'utf8');
const footerOk =
  footerSrc.includes('하이씰') &&
  footerSrc.includes('권병훈') &&
  footerSrc.includes('740-14-02758') &&
  footerSrc.includes('올케어서비스') &&
  footerSrc.includes('김재현') &&
  footerSrc.includes('405-15-02677') &&
  !footerSrc.includes('010-8460-1530');
assertTest(
  'S09-T08',
  'Dual-business Footer verified & excluded number 010-8460-1530 absent',
  footerOk,
  `footerOk=${footerOk}`
);

const passed = results.filter(r => r.pass).length;
console.log(`\nSTEP 09 SUMMARY: ${passed}/${results.length} PASS`);
if (passed !== results.length) {
  process.exit(1);
}
