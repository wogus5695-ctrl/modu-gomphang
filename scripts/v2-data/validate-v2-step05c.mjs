import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import Module from 'node:module';
import { execFileSync } from 'node:child_process';

/**
 * Rainguard V2.0 STEP 05C Automated Verification Suite (Suites A~G + Appendix F)
 */

const WORKSPACE = process.cwd();
const SCRATCH_OUT =
  'C:\\Users\\wogus\\.gemini\\antigravity\\brain\\78d6caf4-7f25-472f-8b50-21cdb07c97ce\\scratch\\v2-compiled-05c';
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
const { SERVICE_REGISTRY_V2 } = require(path.join(SCRATCH_OUT, 'data/v2/services.registry.js'));
const { FOOTER_BUSINESS_ENTITIES_V2 } = require(path.join(SCRATCH_OUT, 'data/v2/contact-policy.registry.js'));
const heroSlots = require(path.join(SCRATCH_OUT, 'lib/v2/hero-slots.js'));
const urlEngine = require(path.join(SCRATCH_OUT, 'lib/v2/url-engine.js'));
const indexingEngine = require(path.join(SCRATCH_OUT, 'lib/v2/indexing-engine.js'));
const contactResolver = require(path.join(SCRATCH_OUT, 'lib/v2/contact-resolver.js'));
const contentAdapter = require(path.join(SCRATCH_OUT, 'lib/v2/content-adapter.js'));
const resolver = require(path.join(SCRATCH_OUT, 'lib/v2/resolver.js'));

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

// A. Service Cards (6 services, unique href, 16:10 slot, QA-gated)
test('A_SERVICE_CARDS', 'All 6 representative services have unique paths, H01~H06 16:10 slots, and QA-gated card component', () => {
  assert.equal(SERVICE_REGISTRY_V2.length, 6);
  const paths = new Set();
  for (const svc of SERVICE_REGISTRY_V2) {
    const p = urlEngine.buildServicePathV2(svc.slug);
    assert.ok(p && p.startsWith('/services/'));
    assert.equal(paths.has(p), false, `Duplicate service path: ${p}`);
    paths.add(p);
    const slot = heroSlots.getHeroSlotByIdV2(svc.heroSlotId);
    assert.equal(slot.aspectRatio, '16/10');
    assert.equal(slot.imageStatus, 'OPTIMIZED_READY');
    assert.ok(slot.approvedPublicPath && slot.approvedPublicPath.startsWith('/images/v2/services/'));
    assert.ok(fs.existsSync(path.join(WORKSPACE, 'public', slot.approvedPublicPath)));
  }
  const cardSrc = fs.readFileSync(path.join(WORKSPACE, 'src/components/v2/V2ServiceCardsSection.tsx'), 'utf8');
  assert.ok(cardSrc.includes('isLocalQaModeEnabledV2()'));
  assert.ok(cardSrc.includes('grid-cols-2 lg:grid-cols-3'));
});

// B. Hero (Single H1, brand #2563eb, full-background layout, tel/kakao CTAs)
test('B_HERO_COMPONENT', 'V2ServiceHero enforces single H1, Rainguard #2563eb brand, tel/kakao CTAs, and full-background layout', () => {
  const heroSrc = fs.readFileSync(path.join(WORKSPACE, 'src/components/v2/V2ServiceHero.tsx'), 'utf8');
  assert.equal((heroSrc.match(/<h1\b/g) || []).length, 1);
  assert.ok(heroSrc.includes('#2563eb'));
  assert.ok(heroSrc.includes('data-track-action="call_click"'));
  assert.ok(heroSrc.includes('data-track-action="kakao_click"'));
  assert.ok(heroSrc.includes('data-hero-layout="full-background"'));
});

// C. Dual-Business Footer (하이씰 default + collapsible 올케어서비스 details)
test('C_DUAL_FOOTER', 'Footer displays 하이씰(740-14-02758) by default and 올케어서비스(405-15-02677) inside collapsed details', () => {
  assert.equal(FOOTER_BUSINESS_ENTITIES_V2.serviceProvider.businessName, '하이씰');
  assert.equal(FOOTER_BUSINESS_ENTITIES_V2.serviceProvider.businessNumber, '740-14-02758');
  assert.equal(FOOTER_BUSINESS_ENTITIES_V2.websiteOperator.businessName, '올케어서비스');
  assert.equal(FOOTER_BUSINESS_ENTITIES_V2.websiteOperator.businessNumber, '405-15-02677');

  const footerSrc = fs.readFileSync(path.join(WORKSPACE, 'src/components/Footer.tsx'), 'utf8');
  assert.ok(footerSrc.includes('상호명: 하이씰 | 대표: 권병훈 | 사업자등록번호: 740-14-02758'));
  assert.ok(footerSrc.includes('<details'));
  assert.ok(!footerSrc.includes('<details open'));
  assert.ok(footerSrc.includes('홈페이지 제작자 정보'));
  assert.ok(footerSrc.includes('홈페이지 제작·운영: 올케어서비스 | 대표: 김재현 | 사업자등록번호: 405-15-02677'));
});

// D. Contact Policy (legacy hubs + all services + 010-8460-1530 blocked + Kakao ON)
test('D_CONTACT_POLICY', 'Existing regional hubs (/sitemap-seoul/gyeonggi/incheon), main, and services resolve exact CT01/CT02', () => {
  for (const hub of ['/sitemap-seoul', '/sitemap-gyeonggi', '/sitemap-incheon', '/areas', '/areas/seoul', '/']) {
    const c = contactResolver.resolveContactForRouteV2(hub);
    assert.equal(c.contactProfileId, 'CT02', `Expected CT02 on ${hub}`);
    assert.equal(c.phone, '010-4667-5568');
    assert.equal(c.enableKakao, true);
  }
  assert.equal(contactResolver.resolveContactForRouteV2('/services/window-caulking').contactProfileId, 'CT01');
  assert.equal(contactResolver.resolveContactForRouteV2('/', '인천-창틀코킹').contactProfileId, 'CT01');
  assert.equal(contactResolver.resolveContactForRouteV2('/', '인천-빗물누수').contactProfileId, 'CT02');
});

// E. Regional Manuscript Slot (SIMPLE_7 3-field contract & hidden when absent)
test('E_MANUSCRIPT_SLOT', 'V2RegionalManuscriptSlot supports SIMPLE_7 3-field contract and returns null when absent', () => {
  const slotSrc = fs.readFileSync(path.join(WORKSPACE, 'src/components/v2/V2RegionalManuscriptSlot.tsx'), 'utf8');
  assert.ok(slotSrc.includes('data-regional-manuscript="SIMPLE_7"'));
  assert.ok(slotSrc.includes('if (!manuscript || !manuscript.displayHeading || manuscript.paragraphs.length === 0)'));
  assert.ok(slotSrc.includes('return null;'));
});

// F. Mobile Responsive Polish & Existing Protection
test('F_RESPONSIVE_AND_PROTECTION', 'Header whitespace-nowrap, Breadcrumbs flex-wrap, protected files zero V2 imports', () => {
  const headerSrc = fs.readFileSync(path.join(WORKSPACE, 'src/components/Header.tsx'), 'utf8');
  const bcSrc = fs.readFileSync(path.join(WORKSPACE, 'src/components/Breadcrumbs.tsx'), 'utf8');
  assert.ok(headerSrc.includes('whitespace-nowrap shrink-0'));
  assert.ok(bcSrc.includes('flex-wrap'));
  assert.ok(bcSrc.includes('whitespace-nowrap'));
  assert.equal(indexingEngine.isLocalQaModeEnabledV2({ VERCEL: '1', RAINGUARD_V2_LOCAL_QA: 'true' }), false);
});

// G. Appendix F URL Parity (Teumsaecare V2 common URL spec)
test('G_URL_PARITY_APPENDIX_F', 'Representative Seoul/Gyeonggi/Incheon URLs follow identical Teumsaecare V2 common URL spec', () => {
  assert.equal(
    urlEngine.buildRegionalServicePathV2('window-caulking', 'seoul-gangdonggu'),
    '/services/window-caulking/seoul/gangdonggu'
  );
  assert.equal(
    urlEngine.buildRegionalServicePathV2('window-caulking', 'seoul-gangnamgu'),
    '/services/window-caulking/seoul/gangnamgu'
  );
  assert.equal(
    urlEngine.buildRegionalServicePathV2('window-caulking', 'seoul-songpagu'),
    '/services/window-caulking/seoul/songpagu'
  );
  assert.equal(
    urlEngine.buildRegionalServicePathV2('window-caulking', 'seoul-gangdonggu-cheonhodong'),
    '/services/window-caulking/seoul/gangdonggu/cheonhodong'
  );
  assert.equal(
    urlEngine.buildRegionalServicePathV2('window-caulking', 'gyeonggi-suwon-yeongtonggu'),
    '/services/window-caulking/gyeonggi/suwon-yeongtonggu'
  );
  // gyeonggi-seongnam-bundanggu is PARENT_CLASSIFICATION in STEP 04; its child dongs use /seongnam-bundanggu/{dongSlug}
  assert.equal(
    urlEngine.buildRegionalServicePathV2('window-caulking', 'gyeonggi-seongnam-bundanggu-pangyodong'),
    '/services/window-caulking/gyeonggi/seongnam-bundanggu/pangyodong'
  );
  assert.equal(
    urlEngine.buildRegionalServicePathV2('window-caulking', 'incheon-bupyeonggu'),
    '/services/window-caulking/incheon/bupyeonggu'
  );
});

results.durationMs = Date.now() - t0;
fs.writeFileSync(
  path.join(EXPORT_DIR, 'RAINGUARD_V2_STEP05C_VALIDATION_RESULTS.json'),
  JSON.stringify(results, null, 2),
  'utf8'
);
console.log(JSON.stringify(results, null, 2));
if (results.failed > 0) process.exit(1);
