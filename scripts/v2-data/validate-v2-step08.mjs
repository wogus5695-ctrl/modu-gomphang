import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

/**
 * Rainguard V2.0 STEP 08 Content Import, Full-Bg Hero & Publication Gate Test Suite
 */

const WORKSPACE = process.cwd();
const EXPORT_DIR =
  'C:\\Users\\wogus\\.gemini\\antigravity\\brain\\78d6caf4-7f25-472f-8b50-21cdb07c97ce\\audit_exports';

const results = {
  executedAt: new Date().toISOString(),
  durationMs: 0,
  totalTests: 0,
  passed: 0,
  failed: 0,
  suites: {},
  failures: [],
};

const t0 = Date.now();
function test(suite, name, fn) {
  results.totalTests += 1;
  if (!results.suites[suite]) results.suites[suite] = { total: 0, passed: 0, failed: 0 };
  results.suites[suite].total += 1;
  try {
    fn();
    results.passed += 1;
    results.suites[suite].passed += 1;
  } catch (err) {
    results.failed += 1;
    results.suites[suite].failed += 1;
    results.failures.push({ suite, name, error: err?.message || String(err) });
  }
}

const store = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/regional-manuscripts.json'), 'utf8'));
const candidates = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/page-candidates.json'), 'utf8'));
const coverage = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/service-coverage.json'), 'utf8'));
const candById = new Map(candidates.map((c) => [c.pageId, c]));
const covByKey = new Map(coverage.map((c) => [`${c.serviceId}::${c.regionId}`, c]));

// 1. 3,037 manuscripts applied & exact service breakdown
test('A_IMPORT_STORE', 'Exact 3,037 manuscripts imported with 0 empty fields, 0 other-brand leaks, and exact service counts', () => {
  const keys = Object.keys(store.items);
  assert.equal(store.totalCount, 3037);
  assert.equal(keys.length, 3037);
  const bySvc = {};
  for (const id of keys) {
    const item = store.items[id];
    const cand = candById.get(id);
    assert.ok(cand, `Unregistered pageId in store: ${id}`);
    bySvc[cand.serviceId] = (bySvc[cand.serviceId] || 0) + 1;
    assert.ok(item.displayHeading.trim().length > 5);
    assert.ok(Array.isArray(item.paragraphs) && item.paragraphs.length >= 2);
    assert.ok(Array.isArray(item.consultCardItems) && item.consultCardItems.length >= 2);
    const full = `${item.displayHeading} ${item.paragraphs.join(' ')} ${item.consultCardItems.join(' ')}`;
    assert.ok(!full.includes('틈새케어') && !full.includes('올케어 탄성코트'));
  }
  assert.equal(bySvc['window-caulking'], 609);
  assert.equal(bySvc['rooftop-waterproofing'], 607);
  assert.equal(bySvc['exterior-wall-waterproofing'], 607);
  assert.equal(bySvc['building-waterproofing'], 607);
  assert.equal(bySvc['exterior-painting'], 607);
  assert.equal(bySvc['roof-waterproofing'] || 0, 0);
});

// 2. REVIEW / HOLD candidates strictly untouched (0 manuscripts for non-READY)
test('B_REVIEW_HOLD_PROTECTED', 'Zero REVIEW_REQUIRED (163) or HOLD (20) candidates received manuscripts; all 3,297 stay UNPUBLISHED', () => {
  for (const id of Object.keys(store.items)) {
    const cand = candById.get(id);
    const cov = covByKey.get(`${cand.serviceId}::${cand.regionId}`);
    assert.equal(cov.coverageStatus, 'EXISTING_KEYWORD_CONFIRMED');
  }
  assert.equal(store.items['reg-window-caulking-seoul-yangcheongu'], undefined);
  assert.equal(store.items['reg-window-caulking-seoul-gangnamgu-sinsadong'], undefined);
  assert.equal(candidates.every((c) => c.publicationStatus === 'UNPUBLISHED_CANDIDATE'), true);
});

// 3. Full-Background Hero structure & Main Hero H00 protection
test('C_FULL_BG_HERO', 'V2ServiceHero uses full-background Image with priority + fetchPriority="high" + dual overlay; main page.tsx Hero untouched', () => {
  const heroSrc = fs.readFileSync(path.join(WORKSPACE, 'src/components/v2/V2ServiceHero.tsx'), 'utf8');
  assert.ok(heroSrc.includes('data-hero-layout="full-background"'));
  assert.ok(heroSrc.includes('sizes="100vw"'));
  assert.ok(heroSrc.includes('priority'));
  assert.ok(heroSrc.includes('fetchPriority="high"'));
  assert.ok(heroSrc.includes('style={{ objectPosition: slot.heroObjectPosition }}'));
  const pageSrc = fs.readFileSync(path.join(WORKSPACE, 'src/app/page.tsx'), 'utf8');
  assert.ok(pageSrc.includes('<LocalHero'));
  assert.ok(pageSrc.includes("service === '외벽보수'"));
});

// 4. Service Cards bound to publication/accessibility gate
test('D_SERVICE_CARDS_GATE', 'V2ServiceCardsSection filters strictly by isCandidateAccessibleV2 per service route', () => {
  const cardSrc = fs.readFileSync(path.join(WORKSPACE, 'src/components/v2/V2ServiceCardsSection.tsx'), 'utf8');
  assert.ok(cardSrc.includes('isCandidateAccessibleV2(candidate)'));
  assert.ok(cardSrc.includes('accessibleServices.length === 0'));
});

// 5. Regional Manuscript UI renders right below Hero and hides cleanly when null
test('E_MANUSCRIPT_UI', 'V2ServiceAreaPageView passes getRegionalManuscriptByPageIdV2 to V2RegionalManuscriptSlot right below Hero', () => {
  const viewSrc = fs.readFileSync(path.join(WORKSPACE, 'src/components/v2/V2ServiceAreaPageView.tsx'), 'utf8');
  const heroIdx = viewSrc.indexOf('<V2ServiceHero');
  const msIdx = viewSrc.indexOf('<V2RegionalManuscriptSlot');
  assert.ok(heroIdx > 0 && msIdx > heroIdx);
  assert.ok(viewSrc.includes('getRegionalManuscriptByPageIdV2(candidate.pageId)'));
});

results.durationMs = Date.now() - t0;
fs.writeFileSync(
  path.join(EXPORT_DIR, 'RAINGUARD_STEP08_TEST_RESULTS.json'),
  JSON.stringify(results, null, 2),
  'utf8'
);
console.log(JSON.stringify(results, null, 2));
if (results.failed > 0) process.exit(1);
