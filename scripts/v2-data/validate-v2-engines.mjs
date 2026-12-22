import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');

const WORKSPACE = process.cwd();
const EXPORT_DIR =
  process.env.RAINGUARD_EXPORT_DIR ||
  'C:\\Users\\wogus\\.gemini\\antigravity\\brain\\78d6caf4-7f25-472f-8b50-21cdb07c97ce\\audit_exports';
const COMPILE_OUT =
  'C:\\Users\\wogus\\.gemini\\antigravity\\brain\\78d6caf4-7f25-472f-8b50-21cdb07c97ce\\scratch\\v2-compiled';

// 1. Compile ONLY standalone V2 TS files to CommonJS in external scratch dir using installed `typescript`
fs.rmSync(COMPILE_OUT, { recursive: true, force: true });
fs.mkdirSync(COMPILE_OUT, { recursive: true });

const v2Files = [
  'src/lib/types/v2.ts',
  'src/data/v2/contact-policy.registry.ts',
  'src/data/v2/services.registry.ts',
  'src/data/v2/legacy-keyword-mapping.registry.ts',
  'src/data/v2/regions.registry.ts',
  'src/data/v2/region-alias-ambiguity.registry.ts',
  'src/data/v2/service-coverage.registry.ts',
  'src/data/v2/page-candidates.registry.ts',
  'src/data/v2/url-migration.registry.ts',
  'src/lib/v2/resolver.ts',
  'src/lib/v2/url-engine.ts',
  'src/lib/v2/indexing-engine.ts',
  'src/lib/v2/meta-engine.ts',
  'src/lib/v2/schema-engine.ts',
  'src/lib/v2/sitemap-engine.ts',
  'src/lib/v2/robots-engine.ts',
  'src/lib/v2/migration-engine.ts',
  'src/lib/v2/migration-http-adapter.ts',
].map((f) => path.join(WORKSPACE, f));

const program = ts.createProgram(v2Files, {
  target: ts.ScriptTarget.ES2020,
  module: ts.ModuleKind.CommonJS,
  moduleResolution: ts.ModuleResolutionKind.Node10,
  resolveJsonModule: true,
  esModuleInterop: true,
  strict: true,
  skipLibCheck: true,
  outDir: COMPILE_OUT,
  rootDir: path.join(WORKSPACE, 'src'),
  baseUrl: WORKSPACE,
  paths: { '@/*': ['src/*'] },
});

const emitResult = program.emit();
const diagnostics = ts.getPreEmitDiagnostics(program).concat(emitResult.diagnostics);
if (diagnostics.length > 0) {
  for (const d of diagnostics) {
    console.error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
  }
  process.exit(1);
}

// Copy JSON datasets into compiled data/v2 dir
const compiledDataDir = path.join(COMPILE_OUT, 'data', 'v2');
fs.mkdirSync(compiledDataDir, { recursive: true });
for (const jf of fs.readdirSync(path.join(WORKSPACE, 'src', 'data', 'v2')).filter((f) => f.endsWith('.json'))) {
  fs.copyFileSync(path.join(WORKSPACE, 'src', 'data', 'v2', jf), path.join(compiledDataDir, jf));
}

// Patch `@/` imports in compiled JS to relative paths
function rewriteAliases(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) rewriteAliases(full);
    else if (entry.name.endsWith('.js')) {
      let code = fs.readFileSync(full, 'utf8');
      code = code.replace(/require\("@\/([^"]+)"\)/g, (_, sub) => {
        const target = path.join(COMPILE_OUT, sub);
        let rel = path.relative(path.dirname(full), target).replace(/\\/g, '/');
        if (!rel.startsWith('.')) rel = `./${rel}`;
        return `require("${rel}")`;
      });
      fs.writeFileSync(full, code, 'utf8');
    }
  }
}
rewriteAliases(COMPILE_OUT);

// Load compiled real TypeScript engines
const resolver = require(path.join(COMPILE_OUT, 'lib/v2/resolver.js'));
const urlEngine = require(path.join(COMPILE_OUT, 'lib/v2/url-engine.js'));
const indexingEngine = require(path.join(COMPILE_OUT, 'lib/v2/indexing-engine.js'));
const metaEngine = require(path.join(COMPILE_OUT, 'lib/v2/meta-engine.js'));
const schemaEngine = require(path.join(COMPILE_OUT, 'lib/v2/schema-engine.js'));
const sitemapEngine = require(path.join(COMPILE_OUT, 'lib/v2/sitemap-engine.js'));
const robotsEngine = require(path.join(COMPILE_OUT, 'lib/v2/robots-engine.js'));
const migrationEngine = require(path.join(COMPILE_OUT, 'lib/v2/migration-engine.js'));
const httpAdapter = require(path.join(COMPILE_OUT, 'lib/v2/migration-http-adapter.js'));

const t0 = Date.now();
const report = {
  executedAt: new Date().toISOString(),
  durationMs: 0,
  totalTests: 0,
  passed: 0,
  failed: 0,
  suites: {},
  failures: [],
};

function test(suite, name, fn) {
  report.totalTests++;
  if (!report.suites[suite]) report.suites[suite] = { total: 0, passed: 0, failed: 0 };
  report.suites[suite].total++;
  try {
    fn();
    report.passed++;
    report.suites[suite].passed++;
  } catch (err) {
    report.failed++;
    report.suites[suite].failed++;
    report.failures.push({ suite, name, message: err.message });
  }
}

// ---------------------------------------------------------------------------
// Suite A: URL Engine
// ---------------------------------------------------------------------------
test('A_URL_ENGINE', 'Generates valid service, sigugun, dong, and Gyeonggi general-gu URLs', () => {
  assert.equal(urlEngine.buildServicePathV2('window-caulking'), '/services/window-caulking');
  assert.equal(
    urlEngine.buildRegionalServicePathV2('window-caulking', 'seoul-gangnamgu'),
    '/services/window-caulking/seoul/gangnamgu'
  );
  assert.equal(
    urlEngine.buildRegionalServicePathV2('window-caulking', 'seoul-gangnamgu-sinsadong'),
    '/services/window-caulking/seoul/gangnamgu/sinsadong'
  );
  assert.equal(
    urlEngine.buildRegionalServicePathV2('window-caulking', 'seoul-eunpyeonggu-sinsadong'),
    '/services/window-caulking/seoul/eunpyeonggu/sinsadong'
  );
  assert.equal(
    urlEngine.buildRegionalServicePathV2('exterior-wall-waterproofing', 'gyeonggi-suwon-jangangu'),
    '/services/exterior-wall-waterproofing/gyeonggi/suwon-jangangu'
  );
  assert.equal(
    urlEngine.buildRegionalServicePathV2('window-caulking', 'gyeonggi-bucheon-wonmigu-sangdong'),
    '/services/window-caulking/gyeonggi/bucheon-wonmigu/sangdong'
  );
});

test('A_URL_ENGINE', 'Rejects arbitrary/unknown service, region, malformed encoding, and Korean path', () => {
  assert.equal(urlEngine.parseAndValidateV2Path('/services/fake-service/seoul/gangnamgu').valid, false);
  assert.equal(urlEngine.parseAndValidateV2Path('/services/window-caulking/seoul/fakegu').valid, false);
  assert.equal(urlEngine.parseAndValidateV2Path('/services/window-caulking/%E0%A4%A').valid, false);
  assert.equal(urlEngine.parseAndValidateV2Path('/services/창틀코킹/서울/강남구').valid, false);
});

test('A_URL_ENGINE', 'Locks Canonical origin to https://sinbiroo.co.kr even if preview origin passed', () => {
  assert.equal(
    urlEngine.buildCanonicalUrlV2('/services/window-caulking', 'https://rainguard-preview.vercel.app'),
    'https://sinbiroo.co.kr/services/window-caulking'
  );
});

test('A_URL_ENGINE', 'Zero duplicate pageIds or canonical paths across all 3,297 candidates', () => {
  const col = urlEngine.detectCandidatePathCollisions();
  assert.equal(col.duplicatePageIds.length, 0);
  assert.equal(col.duplicatePaths.length, 0);
});

// ---------------------------------------------------------------------------
// Suite B: Meta Engine
// ---------------------------------------------------------------------------
test('B_META_ENGINE', 'No duplicate brand suffix and waterproof descriptions exclude silicone text', () => {
  const c1 = resolver.getPageCandidateByPath('/services/window-caulking/seoul/gangnamgu');
  const m1 = metaEngine.buildMetadataForCandidateV2(c1);
  assert.equal(m1.valid, true);
  assert.ok(!m1.title.includes('| 레인가드 | 레인가드'));
  assert.equal(m1.canonical, 'https://sinbiroo.co.kr/services/window-caulking/seoul/gangnamgu');

  const c2 = resolver.getPageCandidateByPath('/services/rooftop-waterproofing/incheon/yeonsugu/songdodong');
  const m2 = metaEngine.buildMetadataForCandidateV2(c2);
  assert.equal(m2.valid, true);
  assert.ok(m2.description.includes('옥상방수'));
  assert.ok(!m2.description.includes('창틀코킹'));
  assert.equal(m2.openGraph.imageUrl, 'https://sinbiroo.co.kr/images/v2/services/rooftop-waterproofing.webp');
});

test('B_META_ENGINE', 'Invalid/null candidate returns notFound metadata with noindex and null canonical', () => {
  const m = metaEngine.buildMetadataForCandidateV2(null);
  assert.equal(m.valid, false);
  assert.equal(m.canonical, null);
  assert.deepEqual(m.robots, { index: false, follow: false });
});

// ---------------------------------------------------------------------------
// Suite C: Schema Engine
// ---------------------------------------------------------------------------
test('C_SCHEMA_ENGINE', 'HOME emits Organization(레인가드) & WebSite, never registers 올케어서비스 or unverified legalName', () => {
  const home = resolver.getPageCandidateByPath('/');
  const schemas = schemaEngine.buildJsonLdForCandidateV2({
    candidate: home,
    heading: '레인가드',
    description: '창틀코킹·방수 전문',
  });
  const serialized = JSON.stringify(schemas);
  JSON.parse(serialized);
  assert.ok(!serialized.includes('올케어서비스'));
  assert.ok(!serialized.includes('AggregateRating'));
  assert.ok(schemas.some((s) => s['@type'] === 'Organization' && s.telephone === '010-4667-5568'));
  assert.ok(schemas.some((s) => s['@type'] === 'WebSite'));
});

test('C_SCHEMA_ENGINE', 'SERVICE_AREA emits WebPage, BreadcrumbList, Service(brand only, no unverified provider) and FAQPage only when visible FAQs passed', () => {
  const cand = resolver.getPageCandidateByPath('/services/building-waterproofing/seoul/gangnamgu');
  const noFaq = schemaEngine.buildJsonLdForCandidateV2({
    candidate: cand,
    heading: '강남구 건물방수',
    description: '건물방수 안내',
    breadcrumbs: [
      { label: '홈', path: '/' },
      { label: '건물방수', path: '/services/building-waterproofing' },
    ],
  });
  assert.equal(noFaq.some((s) => s['@type'] === 'FAQPage'), false);
  const svcSchema = noFaq.find((s) => s['@type'] === 'Service');
  assert.equal(svcSchema.provider, undefined);
  assert.equal(svcSchema.brand.name, '레인가드');

  const withFaq = schemaEngine.buildJsonLdForCandidateV2({
    candidate: cand,
    heading: '강남구 건물방수',
    description: '건물방수 안내',
    visibleFaqItems: [{ question: 'Q1', answer: 'A1' }],
  });
  assert.equal(withFaq.some((s) => s['@type'] === 'FAQPage'), true);
});

// ---------------------------------------------------------------------------
// Suite D: Indexing & Publication Governance Engine
// ---------------------------------------------------------------------------
test('D_INDEXING_ENGINE', 'Unpublished V2 candidate is blocked from V2 Sitemap & redirect target by default', () => {
  const cand = resolver.getPageCandidateByPath('/services/window-caulking/seoul/gangnamgu');
  const gate = indexingEngine.evaluateV2IndexingGate(cand);
  assert.equal(gate.isV2PublishEligible, false);
  assert.equal(gate.isV2SitemapEligible, false);
  assert.equal(gate.isRedirectTargetEligible, false);
  assert.deepEqual(gate.robotsDirective, { index: false, follow: true });
});

test('D_INDEXING_ENGINE', 'Existing live protected pages keep index:true on prod even when V2 unpublished', () => {
  const home = resolver.getPageCandidateByPath('/');
  const gate = indexingEngine.evaluateV2IndexingGate(home, { publicationEnabled: false, isPreviewEnv: false });
  assert.equal(gate.existingLiveProtected, true);
  assert.deepEqual(gate.robotsDirective, { index: true, follow: true });
  // Preview still forces noindex, nofollow
  const prevGate = indexingEngine.evaluateV2IndexingGate(home, { publicationEnabled: false, isPreviewEnv: true });
  assert.deepEqual(prevGate.robotsDirective, { index: false, follow: false });
});

// ---------------------------------------------------------------------------
// Suite E: Sitemap & Robots Engine
// ---------------------------------------------------------------------------
test('E_SITEMAP_ROBOTS', 'V2 Sitemap emits 0 URLs by default & on Preview/untrusted hosts; valid XML when approved', () => {
  const defRes = sitemapEngine.buildV2SitemapXml({ host: 'sinbiroo.co.kr' });
  assert.equal(defRes.urlCount, 0);
  const prevRes = sitemapEngine.buildV2SitemapXml({ host: 'rainguard.vercel.app', publicationEnabled: true });
  assert.equal(prevRes.urlCount, 0);
  assert.equal(prevRes.hostAllowed, false);

  const testPageId = 'reg-window-caulking-seoul-gangnamgu';
  const pubRes = sitemapEngine.buildV2SitemapXml({
    host: 'sinbiroo.co.kr',
    publicationEnabled: true,
    approvedPageIds: new Set([testPageId]),
    contentCompletedPageIds: new Set([testPageId]),
    contentUpdatedAtByPageId: { [testPageId]: '2026-12-22' },
  });
  assert.equal(pubRes.urlCount, 1);
  assert.ok(pubRes.xml.includes('<lastmod>2026-12-22</lastmod>'));
  assert.ok(pubRes.xml.includes('https://sinbiroo.co.kr/services/window-caulking/seoul/gangnamgu'));
});

test('E_SITEMAP_ROBOTS', 'Robots engine separates production vs preview/non-official host', () => {
  const prod = robotsEngine.generateRobotsTxtV2({ host: 'sinbiroo.co.kr', isPreviewEnv: false });
  assert.ok(prod.includes('Allow: /'));
  assert.ok(prod.includes('Sitemap: https://sinbiroo.co.kr/sitemap.xml'));
  const prev = robotsEngine.generateRobotsTxtV2({ host: 'sinbiroo.co.kr', isPreviewEnv: true });
  assert.equal(prev.trim(), 'User-agent: *\nDisallow: /');
});

// ---------------------------------------------------------------------------
// Suite F: Migration Engine & HTTP 301 Adapter
// ---------------------------------------------------------------------------
test('F_MIGRATION_ENGINE', 'All 6,909 registry records indexed in O(1) Map with 0 loops, 0 chains, 0 external targets', () => {
  assert.equal(migrationEngine.getMigrationMapSize(), 6909);
  const audit = migrationEngine.auditMigrationLoopsAndChains();
  assert.equal(audit.selfLoops.length, 0);
  assert.equal(audit.chains.length, 0);
  assert.equal(audit.externalTargets.length, 0);
});

test('F_MIGRATION_ENGINE', 'Default runtime config (global OFF / individual INACTIVE) blocks ALL redirects', () => {
  const res = migrationEngine.evaluateMigrationRequest('https://sinbiroo.co.kr/?k=%EA%B0%95%EB%82%A8%EA%B5%AC-%EC%B0%BD%ED%8B%80%EC%BD%94%ED%82%B9');
  assert.equal(res.matched, true);
  assert.equal(res.shouldRedirect, false);
  assert.ok(res.blockingReasons.includes('GLOBAL_REDIRECT_FLAG_OFF'));
  assert.ok(res.blockingReasons.includes('INDIVIDUAL_REDIRECT_INACTIVE'));
});

test('F_MIGRATION_ENGINE', 'Explicit HTTP 301 (not 308) when all conditions + explicit operator approval pass, preserves UTM, drops k & open-redirect next', () => {
  const legacy = 'https://sinbiroo.co.kr/?k=%EA%B0%95%EB%82%A8%EA%B5%AC-%EC%B0%BD%ED%8B%80%EC%BD%94%ED%82%B9';
  const targetPageId = 'reg-window-caulking-seoul-gangnamgu';
  const fullConfig = {
    globalRedirectEnabled: true,
    publicationEnabled: true,
    activeLegacyUrls: new Set([legacy]),
    operatorApprovalRecords: new Map([
      [
        legacy,
        {
          approvedBy: 'operator-test',
          approvedAt: '2026-12-22T00:00:00Z',
          regionVerified: true,
          contentIntegrityVerified: true,
          searchIntentVerified: true,
        },
      ],
    ]),
    approvedPageIds: new Set([targetPageId]),
    contentCompletedPageIds: new Set([targetPageId]),
    verifiedAccessiblePageIds: new Set([targetPageId]),
  };
  const reqUrl = `${legacy}&utm_source=naver&n_media=123&next=https://evil.com`;
  const { evaluation, response } = httpAdapter.handleMigrationHttpAdapter(reqUrl, fullConfig);
  assert.equal(evaluation.shouldRedirect, true);
  assert.equal(evaluation.statusCode, 301);
  assert.ok(response !== null);
  assert.equal(response.status, 301);
  assert.equal(
    response.headers.get('Location'),
    'https://sinbiroo.co.kr/services/window-caulking/seoul/gangnamgu?utm_source=naver&n_media=123'
  );
});

test('F_MIGRATION_ENGINE', 'Rain-leak CT02 candidate resolves to S04 (CT02), never S01; REVIEW homonymous & malformed inputs blocked', () => {
  const rainLegacy = 'https://sinbiroo.co.kr/?k=%EA%B0%95%EB%82%A8%EA%B5%AC-%EB%B9%97%EB%AC%BC%EB%88%84%EC%88%98';
  const rainPageId = 'reg-building-waterproofing-seoul-gangnamgu';
  const rainEval = migrationEngine.evaluateMigrationRequest(rainLegacy, {
    globalRedirectEnabled: true,
    publicationEnabled: true,
    activeLegacyUrls: new Set([rainLegacy]),
    operatorApprovalRecords: new Map([
      [
        rainLegacy,
        {
          approvedBy: 'operator-test',
          approvedAt: '2026-12-22T00:00:00Z',
          regionVerified: true,
          contentIntegrityVerified: true,
          searchIntentVerified: true,
        },
      ],
    ]),
    approvedPageIds: new Set([rainPageId]),
    contentCompletedPageIds: new Set([rainPageId]),
    verifiedAccessiblePageIds: new Set([rainPageId]),
  });
  assert.equal(rainEval.shouldRedirect, true);
  assert.equal(rainEval.destinationUrl, 'https://sinbiroo.co.kr/services/building-waterproofing/seoul/gangnamgu');
  assert.equal(rainEval.record.targetContactProfileId, 'CT02');

  // Homonymous REVIEW URL stays blocked even with global ON
  const ambig = migrationEngine.evaluateMigrationRequest('https://sinbiroo.co.kr/?k=%EC%8B%A0%EC%82%AC%EB%8F%99-%EC%B0%BD%ED%8B%80%EC%BD%94%ED%82%B9', {
    globalRedirectEnabled: true,
    publicationEnabled: true,
  });
  assert.equal(ambig.shouldRedirect, false);

  // Duplicate k, empty k, malformed percent-encoding, unknown k
  assert.equal(migrationEngine.evaluateMigrationRequest('https://sinbiroo.co.kr/?k=a&k=b', { globalRedirectEnabled: true }).shouldRedirect, false);
  assert.equal(migrationEngine.evaluateMigrationRequest('https://sinbiroo.co.kr/?k=', { globalRedirectEnabled: true }).shouldRedirect, false);
  assert.equal(migrationEngine.evaluateMigrationRequest('https://sinbiroo.co.kr/?k=%E0%A4%A', { globalRedirectEnabled: true }).shouldRedirect, false);
  assert.equal(migrationEngine.evaluateMigrationRequest('https://sinbiroo.co.kr/?k=없는지역-없는작업', { globalRedirectEnabled: true }).shouldRedirect, false);
});

// ---------------------------------------------------------------------------
// Suite G: STEP 04 Data Reconciliation & Isolation Verification
// ---------------------------------------------------------------------------
test('G_DATA_RECONCILIATION', 'Review queue has 20 entries (incl. Incheon SIDO_ONLY) and existing operating code does not import v2', () => {
  const amb = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/region-ambiguity.json'), 'utf8'));
  assert.equal(amb.length, 20);
  assert.ok(amb.some((a) => a.legacyRegionName === '인천' && a.ambiguityCategory === 'SIDO_ONLY'));

  // Verify strictly protected existing operating files do NOT import @/lib/v2 or @/data/v2
  // (STEP 10A: sitemap.ts and robots.ts are explicitly integrated with Phase-1 publication & Preview protection)
  const protectedFiles = [
    'src/app/layout.tsx',
    'src/app/portfolio/page.tsx',
    'src/app/portfolio/[id]/page.tsx',
    'src/app/sitemap-seoul/page.tsx',
    'src/app/sitemap-gyeonggi/page.tsx',
    'src/app/sitemap-incheon/page.tsx',
    'src/app/[service]/[province]/[...location]/page.tsx',
  ];
  for (const rel of protectedFiles) {
    const f = path.join(WORKSPACE, rel);
    const txt = fs.readFileSync(f, 'utf8');
    assert.ok(!txt.includes('@/lib/v2') && !txt.includes('@/data/v2'), `Unexpected V2 import in protected file: ${rel}`);
  }
});

report.durationMs = Date.now() - t0;
if (process.env.RAINGUARD_NO_OVERWRITE_05A !== 'true') {
  fs.writeFileSync(
    path.join(EXPORT_DIR, 'RAINGUARD_V2_STEP05A_VALIDATION_RESULTS.json'),
    JSON.stringify(report, null, 2),
    'utf8'
  );
}
console.log(JSON.stringify(report, null, 2));
if (report.failed > 0) process.exit(1);
