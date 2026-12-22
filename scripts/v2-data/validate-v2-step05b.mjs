import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import Module from 'node:module';
import { execFileSync } from 'node:child_process';

/**
 * Rainguard V2.0 STEP 05B Automated Verification Suite (Suites A~G)
 * Tests routing, Local QA Mode, CT01/CT02 contact policy, universal KakaoTalk CTA,
 * Metadata/Schema wiring, hardened Migration approval gate, and internal links.
 */

const WORKSPACE = process.cwd();
const SCRATCH_OUT =
  'C:\\Users\\wogus\\.gemini\\antigravity\\brain\\78d6caf4-7f25-472f-8b50-21cdb07c97ce\\scratch\\v2-compiled-05b';
const EXPORT_DIR =
  'C:\\Users\\wogus\\.gemini\\antigravity\\brain\\78d6caf4-7f25-472f-8b50-21cdb07c97ce\\audit_exports';

fs.rmSync(SCRATCH_OUT, { recursive: true, force: true });
fs.mkdirSync(SCRATCH_OUT, { recursive: true });

const norm = (p) => p.replace(/\\/g, '/');
const tempTsConfig = path.join(SCRATCH_OUT, 'tsconfig.test.json');
fs.writeFileSync(
  tempTsConfig,
  JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        module: 'CommonJS',
        moduleResolution: 'Node',
        esModuleInterop: true,
        resolveJsonModule: true,
        strict: true,
        skipLibCheck: true,
        outDir: norm(SCRATCH_OUT),
        rootDir: norm(path.join(WORKSPACE, 'src')),
        baseUrl: norm(WORKSPACE),
        typeRoots: [norm(path.join(WORKSPACE, 'node_modules/@types'))],
        paths: { '@/*': ['src/*'] },
      },
      include: [
        norm(path.join(WORKSPACE, 'src/lib/types/v2.ts')),
        norm(path.join(WORKSPACE, 'src/data/v2/*.ts')),
        norm(path.join(WORKSPACE, 'src/lib/v2/*.ts')),
        norm(path.join(WORKSPACE, 'src/data/brandHub.ts')),
        norm(path.join(WORKSPACE, 'src/data/portfolio.ts')),
        norm(path.join(WORKSPACE, 'src/data/contactProfiles.ts')),
      ],
    },
    null,
    2
  )
);

const tscBin = path.join(WORKSPACE, 'node_modules', 'typescript', 'bin', 'tsc');
execFileSync(process.execPath, [tscBin, '-p', tempTsConfig], { stdio: 'inherit' });

const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const mapped = path.join(SCRATCH_OUT, request.slice(2));
    return origResolve.call(this, mapped, parent, isMain, options);
  }
  return origResolve.call(this, request, parent, isMain, options);
};

const require = Module.createRequire(import.meta.url);
const resolver = require(path.join(SCRATCH_OUT, 'lib/v2/resolver.js'));
const urlEngine = require(path.join(SCRATCH_OUT, 'lib/v2/url-engine.js'));
const metaEngine = require(path.join(SCRATCH_OUT, 'lib/v2/meta-engine.js'));
const schemaEngine = require(path.join(SCRATCH_OUT, 'lib/v2/schema-engine.js'));
const indexingEngine = require(path.join(SCRATCH_OUT, 'lib/v2/indexing-engine.js'));
const migrationEngine = require(path.join(SCRATCH_OUT, 'lib/v2/migration-engine.js'));
const contactResolver = require(path.join(SCRATCH_OUT, 'lib/v2/contact-resolver.js'));
const contactProfiles = require(path.join(SCRATCH_OUT, 'data/contactProfiles.js'));
const navHubs = require(path.join(SCRATCH_OUT, 'lib/v2/navigation-hubs.js'));
const contentAdapter = require(path.join(SCRATCH_OUT, 'lib/v2/content-adapter.js'));
const { SERVICE_REGISTRY_V2 } = require(path.join(SCRATCH_OUT, 'data/v2/services.registry.js'));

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

// ---------------------------------------------------------------------------
// A. Existing URL Protection
// ---------------------------------------------------------------------------
test('A_EXISTING_URL_PROTECTION', 'All existing operating route types recognized as LIVE protected regardless of V2 status', () => {
  const existingPaths = [
    ['/', '강남구-창틀코킹'],
    ['/', '강남구-빗물누수'],
    ['/', null],
    ['/services', null],
    ['/services/window-caulking', null],
    ['/services/leak-repair', null],
    ['/window-caulking/seoul/gangnamgu', null],
    ['/portfolio', null],
    ['/portfolio/bucheon-sangdong-apartment', null],
    ['/sitemap-seoul', null],
    ['/sitemap-gyeonggi', null],
    ['/sitemap-incheon', null],
  ];
  for (const [p, k] of existingPaths) {
    assert.equal(indexingEngine.isExistingProtectedLegacyRouteV2(p, k), true, `Must protect ${p}`);
  }
});

// ---------------------------------------------------------------------------
// B. New Path-based Routing
// ---------------------------------------------------------------------------
test('B_NEW_ROUTING', 'All 6 representative services + Seoul/Gyeonggi/Incheon SIGUGUN/DONG/general-gu/homonymous/Yangcheon resolve cleanly', () => {
  const validPaths = [
    '/services/window-caulking',
    '/services/rooftop-waterproofing',
    '/services/exterior-wall-waterproofing',
    '/services/building-waterproofing',
    '/services/roof-waterproofing',
    '/services/exterior-painting',
    '/areas',
    '/areas/seoul',
    '/areas/gyeonggi',
    '/areas/incheon',
    '/areas/seoul/gangnamgu',
    '/services/window-caulking/seoul/gangnamgu',
    '/services/window-caulking/seoul/gangnamgu/sinsadong',
    '/services/window-caulking/seoul/eunpyeonggu/sinsadong',
    '/services/window-caulking/seoul/yangcheongu',
    '/services/exterior-wall-waterproofing/gyeonggi/suwon-jangangu',
    '/services/window-caulking/gyeonggi/bucheon-wonmigu/sangdong',
    '/services/rooftop-waterproofing/incheon/yeonsugu/songdodong',
  ];
  for (const p of validPaths) {
    const res = urlEngine.parseAndValidateV2Path(p);
    assert.equal(res.valid, true, `Expected valid V2 path: ${p} (reason: ${res.reason})`);
  }
});

test('B_NEW_ROUTING', 'Invalid service, invalid region, mismatched parent, and S05 roof regional expansion return INVALID', () => {
  const invalidPaths = [
    '/services/unknown-service',
    '/services/window-caulking/seoul/not-a-gu',
    '/services/window-caulking/incheon/gangnamgu',
    '/services/window-caulking/seoul/gangnamgu/songdodong',
    '/services/roof-waterproofing/seoul/gangnamgu',
  ];
  for (const p of invalidPaths) {
    const res = urlEngine.parseAndValidateV2Path(p);
    assert.equal(res.valid, false, `Expected INVALID V2 path: ${p}`);
  }
});

// ---------------------------------------------------------------------------
// C. Publication State & Local QA Mode
// ---------------------------------------------------------------------------
test('C_PUBLICATION_QA_MODE', 'Local QA mode defaults OFF and is strictly blocked on Vercel/production/preview envs', () => {
  assert.equal(indexingEngine.isLocalQaModeEnabledV2({}), false);
  assert.equal(indexingEngine.isLocalQaModeEnabledV2({ RAINGUARD_V2_LOCAL_QA: 'true', VERCEL: '1' }), false);
  assert.equal(indexingEngine.isLocalQaModeEnabledV2({ RAINGUARD_V2_LOCAL_QA: 'true', VERCEL_ENV: 'production' }), false);
  assert.equal(indexingEngine.isLocalQaModeEnabledV2({ RAINGUARD_V2_LOCAL_QA: 'true', VERCEL_ENV: 'preview' }), false);
  assert.equal(indexingEngine.isLocalQaModeEnabledV2({ RAINGUARD_V2_LOCAL_QA: 'true' }), true);
});

test('C_PUBLICATION_QA_MODE', 'Unpublished V2 candidates are inaccessible when Local QA Mode is OFF', () => {
  const prev = process.env.RAINGUARD_V2_LOCAL_QA;
  delete process.env.RAINGUARD_V2_LOCAL_QA;
  // STEP 10C: Unpublished S02 regional & Yangcheon HOLD remain strictly inaccessible when QA OFF
  const unpublishedRegional = resolver.getPageCandidateByPath('/services/rooftop-waterproofing/incheon/yeonsugu/songdodong');
  const holdHub = resolver.getPageCandidateByPath('/areas/seoul/yangcheongu');
  assert.equal(navHubs.isCandidateAccessibleV2(unpublishedRegional), false);
  assert.equal(navHubs.isCandidateAccessibleV2(holdHub), false);
  process.env.RAINGUARD_V2_LOCAL_QA = 'true';
  assert.equal(navHubs.isCandidateAccessibleV2(unpublishedRegional), true);
  assert.equal(navHubs.isCandidateAccessibleV2(holdHub), true);
  if (prev === undefined) delete process.env.RAINGUARD_V2_LOCAL_QA;
  else process.env.RAINGUARD_V2_LOCAL_QA = prev;
});

// ---------------------------------------------------------------------------
// D. Contact Policy (CT01/CT02 + Universal Kakao + Zero 010-8460-1530)
// ---------------------------------------------------------------------------
const contactQaRows = [];
test('D_CONTACT_POLICY', 'All 10 legacy keywords across Seoul/Gyeonggi/Incheon + 6 new services + main/common enforce CT01/CT02 & Kakao ON & zero 010-8460-1530', () => {
  const cases = [
    ['/', null, 'CT02', '010-4667-5568'],
    ['/services', null, 'CT02', '010-4667-5568'],
    ['/areas', null, 'CT02', '010-4667-5568'],
    ['/portfolio', null, 'CT02', '010-4667-5568'],
    ['/services/window-caulking', null, 'CT01', '010-7774-5823'],
    ['/services/window-caulking/incheon/yeonsugu', null, 'CT01', '010-7774-5823'],
    ['/services/window-caulking/gyeonggi/suwon-jangangu', null, 'CT01', '010-7774-5823'],
    ['/services/rooftop-waterproofing', null, 'CT02', '010-4667-5568'],
    ['/services/exterior-wall-waterproofing', null, 'CT02', '010-4667-5568'],
    ['/services/building-waterproofing', null, 'CT02', '010-4667-5568'],
    ['/services/roof-waterproofing', null, 'CT02', '010-4667-5568'],
    ['/services/exterior-painting', null, 'CT02', '010-4667-5568'],
    ['/services/leak-repair', null, 'CT02', '010-4667-5568'],
    ['/', '강남구-창틀코킹', 'CT01', '010-7774-5823'],
    ['/', '부평구-창틀코킹', 'CT01', '010-7774-5823'],
    ['/', '수원시-창틀누수', 'CT01', '010-7774-5823'],
    ['/', '송도동-창틀실리콘', 'CT01', '010-7774-5823'],
    ['/', '분당구-샷시실리콘', 'CT01', '010-7774-5823'],
    ['/', '강남구-빗물누수', 'CT02', '010-4667-5568'],
    ['/', '부평구-빗물누수', 'CT02', '010-4667-5568'],
    ['/', '강남구-외벽보수', 'CT02', '010-4667-5568'],
    ['/', '인천-외벽방수', 'CT02', '010-4667-5568'],
    ['/', '수원시-옥상방수', 'CT02', '010-4667-5568'],
    ['/', '강남구-건물방수', 'CT02', '010-4667-5568'],
    ['/', '강남구-외벽도색', 'CT02', '010-4667-5568'],
    ['/', '알수없는지역-알수없는작업', 'CT02', '010-4667-5568'],
  ];

  for (const [pathname, k, expectedId, expectedPhone] of cases) {
    const r1 = contactResolver.resolveContactForRouteV2(pathname, k);
    const r2 = contactProfiles.resolveContactInfo(pathname, k);
    assert.equal(r1.contactProfileId, expectedId, `Profile mismatch for ${pathname}?k=${k}`);
    assert.equal(r1.phone, expectedPhone, `Phone mismatch for ${pathname}?k=${k}`);
    assert.equal(r2.phone, expectedPhone, `Legacy bridge mismatch for ${pathname}?k=${k}`);
    assert.notEqual(r1.phone, '010-8460-1530');
    assert.equal(r1.enableKakao, true);
    assert.equal(r1.kakaoChannelUrl, 'http://pf.kakao.com/_xkAXxlX');
    contactQaRows.push({
      route: k ? `${pathname}?k=${k}` : pathname,
      expectedProfile: expectedId,
      actualProfile: r1.contactProfileId,
      phone: r1.phone,
      phoneHref: r1.phoneHref,
      kakaoEnabled: r1.enableKakao,
      kakaoUrl: r1.kakaoChannelUrl,
      status: 'PASS',
    });
  }
});

// ---------------------------------------------------------------------------
// E. Metadata, Schema & Content Reuse Guardrails
// ---------------------------------------------------------------------------
test('E_META_SCHEMA_CONTENT', 'S06 exterior-painting has 0 borrowed portfolio cases; Schema omits unverified Service.provider', () => {
  const s06 = SERVICE_REGISTRY_V2.find((s) => s.serviceCode === 'S06');
  assert.equal(contentAdapter.getMatchedPortfolioForServiceV2(s06).length, 0);

  const cand = resolver.getPageCandidateByPath('/services/exterior-painting/seoul/gangnamgu');
  const meta = metaEngine.buildMetadataForCandidateV2(cand, { isPreviewEnv: true });
  assert.equal(meta.valid, true);
  assert.deepEqual(meta.robots, { index: false, follow: false });
  assert.ok(!meta.title.includes('| 레인가드 | 레인가드'));

  const schemas = schemaEngine.buildJsonLdForCandidateV2({
    candidate: cand,
    heading: '강남구 외벽도색',
    description: meta.description,
    breadcrumbs: navHubs.getBreadcrumbsForCandidateV2(cand),
  });
  const svcSchema = schemas.find((s) => s['@type'] === 'Service');
  assert.equal(svcSchema.provider, undefined);
  assert.ok(!JSON.stringify(schemas).includes('올케어서비스'));
});

// ---------------------------------------------------------------------------
// F. Hardened Migration Safety Gate (§06 B)
// ---------------------------------------------------------------------------
test('F_MIGRATION_SAFETY', 'CANDIDATE_READY + activeLegacyUrls alone CANNOT bypass explicit operator approval or independent verifications', () => {
  const legacy = 'https://sinbiroo.co.kr/?k=%EA%B0%95%EB%82%A8%EA%B5%AC-%EC%B0%BD%ED%8B%80%EC%BD%94%ED%82%B9';
  const targetPageId = 'reg-window-caulking-seoul-gangnamgu';

  // 1. Missing operatorApprovalRecords -> BLOCKED even with globalRedirectEnabled + activeLegacyUrls
  const noApproval = migrationEngine.evaluateMigrationRequest(legacy, {
    globalRedirectEnabled: true,
    publicationEnabled: true,
    activeLegacyUrls: new Set([legacy]),
    approvedPageIds: new Set([targetPageId]),
    contentCompletedPageIds: new Set([targetPageId]),
    verifiedAccessiblePageIds: new Set([targetPageId]),
  });
  assert.equal(noApproval.shouldRedirect, false);
  assert.ok(noApproval.blockingReasons.some((r) => r.startsWith('EXPLICIT_OPERATOR_APPROVAL_REQUIRED')));

  // 2. Partial verification (searchIntentVerified=false) -> BLOCKED
  const partialApproval = migrationEngine.evaluateMigrationRequest(legacy, {
    globalRedirectEnabled: true,
    publicationEnabled: true,
    activeLegacyUrls: new Set([legacy]),
    operatorApprovalRecords: new Map([
      [
        legacy,
        {
          approvedBy: 'operator',
          approvedAt: '2026-12-22T00:00:00Z',
          regionVerified: true,
          contentIntegrityVerified: true,
          searchIntentVerified: false,
        },
      ],
    ]),
    approvedPageIds: new Set([targetPageId]),
    contentCompletedPageIds: new Set([targetPageId]),
    verifiedAccessiblePageIds: new Set([targetPageId]),
  });
  assert.equal(partialApproval.shouldRedirect, false);
  assert.ok(partialApproval.blockingReasons.includes('SEARCH_INTENT_VERIFICATION_REQUIRED'));

  // 3. Homonymous REVIEW (247 isolated) -> BLOCKED even with approval map
  const homonymous = 'https://sinbiroo.co.kr/?k=%EC%8B%A0%EC%82%AC%EB%8F%99-%EC%B0%BD%ED%8B%80%EC%BD%94%ED%82%B9';
  const homRes = migrationEngine.evaluateMigrationRequest(homonymous, {
    globalRedirectEnabled: true,
    publicationEnabled: true,
    activeLegacyUrls: new Set([homonymous]),
  });
  assert.equal(homRes.shouldRedirect, false);
  assert.ok(homRes.blockingReasons.includes('REVIEW_STATUS_BLOCKED:REVIEW_REQUIRED'));
});

// ---------------------------------------------------------------------------
// G. Internal Links & Hierarchy
// ---------------------------------------------------------------------------
const internalLinkRows = [];
test('G_INTERNAL_LINKS', 'Hierarchical links valid in QA mode, 0 unpublished links exposed when QA OFF, S05 has 0 regional links', () => {
  const prev = process.env.RAINGUARD_V2_LOCAL_QA;
  delete process.env.RAINGUARD_V2_LOCAL_QA;
  assert.equal(navHubs.getDistrictLinksForServiceV2('rooftop-waterproofing', 'seoul').length, 0);

  process.env.RAINGUARD_V2_LOCAL_QA = 'true';
  const seoulCaulking = navHubs.getDistrictLinksForServiceV2('window-caulking', 'seoul');
  const s05Seoul = navHubs.getDistrictLinksForServiceV2('roof-waterproofing', 'seoul');
  const gangnamDongs = navHubs.getChildDongLinksForServiceAreaV2(
    'window-caulking',
    resolver.getRegionById('seoul-gangnamgu')
  );
  assert.ok(seoulCaulking.length >= 25, `Expected >=25 Seoul districts, got ${seoulCaulking.length}`);
  assert.equal(s05Seoul.length, 0, 'S05 roof-waterproofing must have 0 auto-expanded regional links');
  assert.ok(gangnamDongs.length > 0);

  for (const item of [...seoulCaulking.slice(0, 5), ...gangnamDongs.slice(0, 5)]) {
    const valid = urlEngine.parseAndValidateV2Path(item.href).valid;
    assert.equal(valid, true, `Broken internal link: ${item.href}`);
    internalLinkRows.push({ source: 'V2_NAV', label: item.label, href: item.href, validPath: valid, status: 'PASS' });
  }

  if (prev === undefined) delete process.env.RAINGUARD_V2_LOCAL_QA;
  else process.env.RAINGUARD_V2_LOCAL_QA = prev;
});

results.durationMs = Date.now() - t0;

const writeCsv = (fileName, headers, rows) => {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))];
  fs.writeFileSync(path.join(EXPORT_DIR, fileName), '\uFEFF' + lines.join('\n'), 'utf8');
};

fs.writeFileSync(
  path.join(EXPORT_DIR, 'RAINGUARD_V2_STEP05B_VALIDATION_RESULTS.json'),
  JSON.stringify(results, null, 2),
  'utf8'
);
writeCsv(
  'RAINGUARD_V2_STEP05B_CONTACT_QA.csv',
  ['route', 'expectedProfile', 'actualProfile', 'phone', 'phoneHref', 'kakaoEnabled', 'kakaoUrl', 'status'],
  contactQaRows
);
writeCsv(
  'RAINGUARD_V2_STEP05B_INTERNAL_LINK_QA.csv',
  ['source', 'label', 'href', 'validPath', 'status'],
  internalLinkRows
);

console.log(JSON.stringify(results, null, 2));
if (results.failed > 0) process.exit(1);
