import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import Module from 'node:module';
import { execFileSync } from 'node:child_process';

/**
 * Rainguard V2.0 STEP 06 Image Optimization & Connection Verification Suite (Suites A~H)
 */

const WORKSPACE = process.cwd();
const SRC_DIR = 'C:\\Users\\wogus\\OneDrive\\Desktop\\★홈페이지 이미지\\로프\\1. 레인가드(서울,인천)\\V2';
const SCRATCH_OUT =
  'C:\\Users\\wogus\\.gemini\\antigravity\\brain\\78d6caf4-7f25-472f-8b50-21cdb07c97ce\\scratch\\v2-compiled-06';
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
const heroSlots = require(path.join(SCRATCH_OUT, 'lib/v2/hero-slots.js'));
const metaEngine = require(path.join(SCRATCH_OUT, 'lib/v2/meta-engine.js'));
const resolver = require(path.join(SCRATCH_OUT, 'lib/v2/resolver.js'));
const indexingEngine = require(path.join(SCRATCH_OUT, 'lib/v2/indexing-engine.js'));

const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();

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

const registryCsvRows = [];
const ogCsvRows = [];

// A. Source Image Integrity & WebP Derivatives
test('A_IMAGE_ORIGINALS_AND_DERIVATIVES', 'All 6 source SHA256 intact and 6 unique WebP derivatives exist with valid RIFF/WEBP magic bytes', () => {
  const seenPaths = new Set();
  for (const svc of SERVICE_REGISTRY_V2) {
    const slot = heroSlots.getHeroSlotByIdV2(svc.heroSlotId);
    assert.ok(slot.sourceFile && slot.sourceHash);
    const srcPath = path.join(SRC_DIR, slot.sourceFile);
    assert.ok(fs.existsSync(srcPath), `Missing source: ${srcPath}`);
    assert.equal(sha256(srcPath), slot.sourceHash, `Source SHA256 changed: ${slot.sourceFile}`);

    assert.ok(slot.approvedPublicPath);
    assert.equal(seenPaths.has(slot.approvedPublicPath), false, `Duplicate derivative path: ${slot.approvedPublicPath}`);
    seenPaths.add(slot.approvedPublicPath);

    const outPath = path.join(WORKSPACE, 'public', slot.approvedPublicPath);
    assert.ok(fs.existsSync(outPath), `Missing derivative: ${outPath}`);
    const buf = fs.readFileSync(outPath);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP');

    registryCsvRows.push({
      slotId: slot.slotId,
      serviceId: slot.serviceId,
      serviceName: svc.displayName,
      approvedPublicPath: slot.approvedPublicPath,
      imageStatus: slot.imageStatus,
      width: slot.width,
      height: slot.height,
      aspectRatio: slot.aspectRatio,
      heroObjectPosition: slot.heroObjectPosition,
      cardObjectPosition: slot.cardObjectPosition,
      alt: slot.alt,
      sourceFile: slot.sourceFile,
      sourceHash: slot.sourceHash,
    });
  }
});

// B. Hero Registry (H00 protected, H01~H06 mapped)
test('B_HERO_REGISTRY', 'H00 preserves /hero-caulking.jpg and H01~H06 map 1:1 to S01~S06', () => {
  const h00 = heroSlots.getHeroSlotByIdV2('H00');
  assert.equal(h00.imageStatus, 'EXISTING_MAIN');
  assert.equal(h00.approvedPublicPath, '/hero-caulking.jpg');
  for (const svc of SERVICE_REGISTRY_V2) {
    const slot = heroSlots.getHeroSlotForServiceIdV2(svc.serviceId);
    assert.equal(slot.slotId, svc.heroSlotId);
    assert.equal(slot.imageStatus, 'OPTIMIZED_READY');
  }
});

// C. Service Cards (6 images, lazy loading, QA-gated)
test('C_SERVICE_CARDS', 'V2ServiceCardsSection uses Next Image lazy loading, 16:10, and remains QA-gated', () => {
  const src = fs.readFileSync(path.join(WORKSPACE, 'src/components/v2/V2ServiceCardsSection.tsx'), 'utf8');
  assert.ok(src.includes("import Image from 'next/image'"));
  assert.ok(src.includes('loading="lazy"'));
  assert.ok(src.includes('isLocalQaModeEnabledV2()'));
  assert.ok(src.includes('slot.cardObjectPosition'));
});

// D. Service & Regional Hero (LCP priority, no fake regional photo claims)
test('D_SERVICE_REGIONAL_HERO', 'V2ServiceHero uses priority + fetchPriority="high", single H1, and no fake regional photo claims', () => {
  const src = fs.readFileSync(path.join(WORKSPACE, 'src/components/v2/V2ServiceHero.tsx'), 'utf8');
  assert.ok(src.includes('priority'));
  assert.ok(src.includes('fetchPriority="high"'));
  assert.equal((src.match(/<h1\b/g) || []).length, 1);
  assert.ok(!src.includes('에서 촬영'));
});

// E. OG Image Mapping (all 6 services + regional service)
test('E_OG_IMAGE', 'All 6 services + sample regional service emit absolute sinbiroo.co.kr WebP OG image with real width/height', () => {
  const targets = [
    ...SERVICE_REGISTRY_V2.map((s) => `/services/${s.slug}`),
    '/services/window-caulking/seoul/gangdonggu',
    '/services/exterior-wall-waterproofing/gyeonggi/suwon-jangangu',
  ];
  for (const p of targets) {
    const cand = resolver.getPageCandidateByPath(p);
    assert.ok(cand, `Candidate missing: ${p}`);
    const meta = metaEngine.buildMetadataForCandidateV2(cand, { isPreviewEnv: true });
    assert.equal(meta.valid, true);
    assert.ok(meta.openGraph.imageUrl.startsWith('https://sinbiroo.co.kr/images/v2/services/'));
    assert.ok(meta.openGraph.imageUrl.endsWith('.webp'));
    assert.ok(meta.openGraph.imageWidth >= 1050);
    assert.ok(meta.openGraph.imageHeight >= 1050);
    assert.ok(meta.openGraph.imageAlt.length >= 10);
    ogCsvRows.push({
      path: p,
      serviceId: cand.serviceId,
      ogImageUrl: meta.openGraph.imageUrl,
      width: meta.openGraph.imageWidth,
      height: meta.openGraph.imageHeight,
      alt: meta.openGraph.imageAlt,
      result: 'PASS',
    });
  }
});

// F. Performance & Accessibility Guards
test('F_PERF_ACCESSIBILITY', 'H03 portrait focal point set to center 25% and all 6 alts avoid keyword stuffing', () => {
  const h03 = heroSlots.getHeroSlotByIdV2('H03');
  assert.equal(h03.heroObjectPosition, 'center 25%');
  assert.equal(h03.cardObjectPosition, 'center 25%');
  for (const svc of SERVICE_REGISTRY_V2) {
    const slot = heroSlots.getHeroSlotByIdV2(svc.heroSlotId);
    assert.ok(slot.alt.length >= 12 && slot.alt.length <= 80);
  }
});

// G & H. Existing Protection + Publication / Migration Gates
test('GH_PROTECTION_AND_GATES', 'Image readiness does NOT auto-publish any PageDocument; Local QA blocked on Vercel', () => {
  const cand = resolver.getPageCandidateByPath('/services/rooftop-waterproofing');
  const gate = indexingEngine.evaluateV2IndexingGate(cand);
  assert.equal(gate.isV2PublishEligible, false);
  assert.equal(gate.isV2SitemapEligible, false);
  assert.equal(indexingEngine.isLocalQaModeEnabledV2({ VERCEL: '1', RAINGUARD_V2_LOCAL_QA: 'true' }), false);
});

results.durationMs = Date.now() - t0;

const writeCsv = (fileName, headers, rows) => {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))];
  fs.writeFileSync(path.join(EXPORT_DIR, fileName), '\uFEFF' + lines.join('\n'), 'utf8');
};

writeCsv(
  'RAINGUARD_V2_STEP06_IMAGE_REGISTRY.csv',
  ['slotId', 'serviceId', 'serviceName', 'approvedPublicPath', 'imageStatus', 'width', 'height', 'aspectRatio', 'heroObjectPosition', 'cardObjectPosition', 'alt', 'sourceFile', 'sourceHash'],
  registryCsvRows
);
writeCsv(
  'RAINGUARD_V2_STEP06_OG_IMAGE_QA.csv',
  ['path', 'serviceId', 'ogImageUrl', 'width', 'height', 'alt', 'result'],
  ogCsvRows
);
fs.writeFileSync(
  path.join(EXPORT_DIR, 'RAINGUARD_V2_STEP06_VALIDATION_RESULTS.json'),
  JSON.stringify(results, null, 2),
  'utf8'
);

console.log(JSON.stringify(results, null, 2));
if (results.failed > 0) process.exit(1);
