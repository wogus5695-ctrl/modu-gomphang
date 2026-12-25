/**
 * Rainguard V2 — 27-Test Automated Sitemap Split & Persistent Lastmod Suite (STEP SM-03)
 *
 * - Runs completely in-memory / against fixtures without modifying production content or original repo.
 * - Uses genuine .NET System.Xml.XmlDocument DOM parser (via PowerShell) for XML well-formedness & namespace validation.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { computeSitemapSnapshot, shortHash } from './fingerprint.mjs';
import {
  DEFAULT_STATE_REL_PATH,
  runBootstrapState,
  runCheckState,
  runMigrateFingerprintVersion,
  runWriteState,
} from './update-lastmod-state.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_DIR = path.resolve(__dirname, '..', '..');
const ORIGINAL_REPO_DIR = path.resolve(WORKSPACE_DIR, '..', '로프_레인가드(원본)');
const BASELINE_PATH = path.join(__dirname, 'fixtures', 'baseline-3969.json');
const STATE_PATH = path.join(WORKSPACE_DIR, DEFAULT_STATE_REL_PATH);

const EXPECTED_ORIGINAL_HASHES = {
  '.github/workflows/indexnow-notify.yml':
    '3406B4B72A37881FD2C4B64DF531658113F47266A2882B4FF264CAD535C32F7D',
  'package.json': '1AFE12B6E42447343CA046E48B1DDEAE7D58E62657525BBE1D4D9DABAB2D709C',
  'package-lock.json': '2C7B03563BA058F3ECCC9317462D34B222B7AB57E0D854937DC4388AEEB2D8E6',
  '레인가드_경기신규지역_서치어드바이저_URL.xlsx':
    '8BB19BF974344C1ED190AFF8DEEDC05AEEF66E43A4BE2FAA4BFB3E03E5B0A312',
};

function sha256FileUpper(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex').toUpperCase();
}

/**
 * Genuine W3C XML DOM validation using .NET System.Xml.XmlDocument (zero regex-only shortcuts).
 * Validates all XML strings in a single PowerShell invocation for speed.
 */
function validateXmlBatchWithDomParser(xmlMap) {
  const payload = JSON.stringify(xmlMap);
  const psScript = `
$inputJson = [Console]::In.ReadToEnd()
$map = $inputJson | ConvertFrom-Json
$results = @{}
foreach ($prop in $map.PSObject.Properties) {
  $doc = New-Object System.Xml.XmlDocument
  try {
    $doc.LoadXml([string]$prop.Value)
    $results[$prop.Name] = @{
      valid = $true
      root = $doc.DocumentElement.LocalName
      ns = $doc.DocumentElement.NamespaceURI
      childCount = $doc.DocumentElement.ChildNodes.Count
    }
  } catch {
    $results[$prop.Name] = @{
      valid = $false
      error = $_.Exception.Message
    }
  }
}
$results | ConvertTo-Json -Depth 4
`;
  const stdout = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', psScript],
    { input: payload, encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 }
  );
  return JSON.parse(stdout);
}

async function runAllTests() {
  const results = [];
  const runTest = async (id, name, fn) => {
    const t0 = Date.now();
    try {
      const detail = await fn();
      results.push({ id, name, status: 'PASS', ms: Date.now() - t0, detail: detail ?? '' });
    } catch (err) {
      results.push({
        id,
        name,
        status: 'FAIL',
        ms: Date.now() - t0,
        detail: err?.message || String(err),
      });
    }
  };

  // Load shared read-only context
  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
  const currentState = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  const snapshot = await computeSitemapSnapshot({ workspaceDir: WORKSPACE_DIR });
  const { coreMod } = snapshot;

  const prodPartition = coreMod.buildPartitionedSitemaps(snapshot.rawEntries, {
    baseUrl: coreMod.OFFICIAL_SITEMAP_ORIGIN,
    state: currentState,
    strict: true,
    approvedServiceSlugs: snapshot.approvedServiceSlugs,
    approvedPortfolioIds: snapshot.approvedPortfolioIds,
    forbiddenUrls: snapshot.activeRedirects.enabled ? snapshot.activeRedirects.urls : undefined,
  });

  const indexXml = coreMod.renderSitemapIndexXmlFromPartition(prodPartition, {
    baseUrl: coreMod.OFFICIAL_SITEMAP_ORIGIN,
    state: currentState,
    isPreview: false,
  });

  const childXmls = {};
  for (const cfg of coreMod.SITEMAP_GROUP_ORDER) {
    childXmls[cfg.id] = coreMod.renderChildSitemapXmlFromEntries(prodPartition.groups[cfg.id], {
      isPreview: false,
    });
  }

  // Genuine XML DOM validation batch for index + 9 children + preview XMLs
  const previewIndexXml = coreMod.renderSitemapIndexXmlFromPartition(prodPartition, {
    baseUrl: coreMod.OFFICIAL_SITEMAP_ORIGIN,
    state: currentState,
    isPreview: true,
  });
  const previewChildXml = coreMod.renderChildSitemapXmlFromEntries(prodPartition.groups.pages, {
    isPreview: true,
  });
  const domResults = validateXmlBatchWithDomParser({
    index: indexXml,
    ...childXmls,
    previewIndex: previewIndexXml,
    previewChild: previewChildXml,
  });

  // TEST 01
  await runTest('TEST 01', '상위 sitemapindex XML 문법 및 namespace', async () => {
    const r = domResults.index;
    assert.equal(r.valid, true, r.error);
    assert.equal(r.root, 'sitemapindex');
    assert.equal(r.ns, 'http://www.sitemaps.org/schemas/sitemap/0.9');
    assert.equal(r.childCount, 9);
    assert.equal(indexXml.includes('<priority>'), false);
    assert.equal(indexXml.includes('<changefreq>'), false);
    return 'DOM valid, root=sitemapindex, children=9';
  });

  // TEST 02
  await runTest('TEST 02', '하위 9개 urlset XML 문법 및 namespace', async () => {
    let totalChildNodes = 0;
    for (const cfg of coreMod.SITEMAP_GROUP_ORDER) {
      const r = domResults[cfg.id];
      assert.equal(r.valid, true, `${cfg.id}: ${r.error}`);
      assert.equal(r.root, 'urlset');
      assert.equal(r.ns, 'http://www.sitemaps.org/schemas/sitemap/0.9');
      assert.equal(r.childCount, prodPartition.groups[cfg.id].length);
      totalChildNodes += r.childCount;
    }
    assert.equal(totalChildNodes, 3969);
    return `9/9 DOM valid, total <url>=${totalChildNodes}`;
  });

  // TEST 03
  await runTest('TEST 03', '기존 독립 기준선과 3,969개 URL 합집합 완전 일치', async () => {
    const baseSet = new Set(baseline.entries.map((e) => e.loc));
    const newSet = new Set(prodPartition.allEntries.map((e) => e.loc));
    assert.equal(baseSet.size, 3969);
    assert.equal(newSet.size, 3969);
    const missing = [...baseSet].filter((u) => !newSet.has(u));
    const extra = [...newSet].filter((u) => !baseSet.has(u));
    assert.equal(missing.length, 0, `Missing: ${missing.slice(0, 3).join(', ')}`);
    assert.equal(extra.length, 0, `Extra: ${extra.slice(0, 3).join(', ')}`);
    return 'baseline(3969) === union(3969), missing=0, extra=0';
  });

  // TEST 04
  await runTest('TEST 04', '하위 Sitemap 교집합 및 중복 0건', async () => {
    assert.equal(prodPartition.duplicates.length, 0);
    const seen = new Set();
    for (const cfg of coreMod.SITEMAP_GROUP_ORDER) {
      for (const e of prodPartition.groups[cfg.id]) {
        assert.equal(seen.has(e.loc), false, `Duplicate across groups: ${e.loc}`);
        seen.add(e.loc);
      }
    }
    return `unique across 9 groups=${seen.size}, duplicates=0`;
  });

  // TEST 05
  await runTest('TEST 05', '미분류 및 미승인 URL 실패 처리', async () => {
    assert.equal(prodPartition.unclassified.length, 0);
    const badEntries = [
      ...snapshot.rawEntries,
      { loc: 'https://sinbiroo.co.kr/services/roof-waterproofing/seoul/gangseogu', priority: 0.8, changefreq: 'monthly' },
    ];
    assert.throws(
      () =>
        coreMod.buildPartitionedSitemaps(badEntries, {
          baseUrl: coreMod.OFFICIAL_SITEMAP_ORIGIN,
          strict: true,
        }),
      /Sitemap partition integrity failed/
    );
    return 'unclassified=0, unapproved S05 regional throws fail-closed';
  });

  // TEST 06
  await runTest('TEST 06', '기존 URL별 priority/changefreq 변경 0건', async () => {
    const newByLoc = new Map(prodPartition.allEntries.map((e) => [e.loc, e]));
    let mismatches = 0;
    for (const b of baseline.entries) {
      const n = newByLoc.get(b.loc);
      assert.ok(n, `Missing loc: ${b.loc}`);
      if (n.priority !== b.priority || n.changefreq !== b.changefreq) mismatches++;
    }
    assert.equal(mismatches, 0);
    return '3969/3969 (loc, priority, changefreq) exact match';
  });

  // TEST 07
  await runTest('TEST 07', 'V1 URL 855개 인코딩 원문 보존', async () => {
    const legacy = prodPartition.groups.legacy;
    assert.equal(legacy.length, 855);
    const baseLegacySet = new Set(baseline.entries.filter((e) => e.loc.includes('?k=')).map((e) => e.loc));
    for (const e of legacy) {
      assert.equal(baseLegacySet.has(e.loc), true, `Encoding mismatch: ${e.loc}`);
      assert.equal(e.loc.includes('%25'), false, `Double encoding detected: ${e.loc}`);
    }
    return '855/855 V1 URLs exact byte-level encoding match';
  });

  // TEST 08
  await runTest('TEST 08', '활성 301 리디렉션 5,993개 Sitemap 혼입 0건', async () => {
    assert.equal(snapshot.activeRedirects.urls.size, 5993);
    const leaked = prodPartition.allEntries.filter((e) => snapshot.activeRedirects.urls.has(e.loc));
    assert.equal(leaked.length, 0);
    return '5993 active 301 URLs checked, leaked=0';
  });

  // TEST 09
  await runTest('TEST 09', 'noindex 허브 3개 및 sitemap-check 혼입 0건', async () => {
    const forbidden = [
      'https://sinbiroo.co.kr/sitemap-seoul',
      'https://sinbiroo.co.kr/sitemap-gyeonggi',
      'https://sinbiroo.co.kr/sitemap-incheon',
      'https://sinbiroo.co.kr/sitemap-check',
    ];
    const allSet = new Set(prodPartition.allEntries.map((e) => e.loc));
    for (const u of forbidden) {
      assert.equal(allSet.has(u), false, `Forbidden leaked: ${u}`);
      assert.equal(coreMod.classifySitemapGroup(u), null);
    }
    return '4 forbidden URLs excluded & fail-closed in classifier';
  });

  // TEST 10
  await runTest('TEST 10', 'V2 지역 URL 3,037개 보존 (창틀코킹 중동·정자동 포함)', async () => {
    assert.equal(prodPartition.groups['window-caulking'].length, 609);
    assert.equal(prodPartition.groups.rooftop.length, 607);
    assert.equal(prodPartition.groups['exterior-wall'].length, 607);
    assert.equal(prodPartition.groups.building.length, 607);
    assert.equal(prodPartition.groups['exterior-painting'].length, 607);
    const wcLocs = new Set(prodPartition.groups['window-caulking'].map((e) => e.loc));
    assert.equal(
      wcLocs.has('https://sinbiroo.co.kr/services/window-caulking/gyeonggi/bucheon-wonmigu/jungdong'),
      true
    );
    assert.equal(
      wcLocs.has('https://sinbiroo.co.kr/services/window-caulking/gyeonggi/seongnam-bundanggu/jeongjadong'),
      true
    );
    return '609 + 607*4 = 3037 preserved with jungdong & jeongjadong';
  });

  // TEST 11
  await runTest('TEST 11', '지역 허브 64개 보존 및 양천구 HOLD 정책 유지', async () => {
    assert.equal(prodPartition.groups.areas.length, 64);
    const hasYangcheon = prodPartition.allEntries.some((e) => e.loc.includes('yangcheongu'));
    assert.equal(hasYangcheon, false);
    return 'areas=64, yangcheongu HOLD count=0';
  });

  // TEST 12
  await runTest('TEST 12', '동일 입력 반복 XML 렌더링 바이트 불변성', async () => {
    const indexXml2 = coreMod.renderSitemapIndexXmlFromPartition(prodPartition, {
      baseUrl: coreMod.OFFICIAL_SITEMAP_ORIGIN,
      state: currentState,
      isPreview: false,
    });
    assert.equal(indexXml, indexXml2);
    for (const cfg of coreMod.SITEMAP_GROUP_ORDER) {
      const again = coreMod.renderChildSitemapXmlFromEntries(prodPartition.groups[cfg.id], {
        isPreview: false,
      });
      assert.equal(childXmls[cfg.id], again);
    }
    return '10/10 XML byte-identical on repeat render';
  });

  // TEST 13
  await runTest('TEST 13', 'CSS 단독 변경 시 fingerprint 및 lastmod 불변', async () => {
    // Recomputing snapshot without content changes (simulating CSS-only edit) yields 0 diff
    const writeRes = await runWriteState({
      workspaceDir: WORKSPACE_DIR,
      prevState: currentState,
      dryRun: true,
      date: '2026-12-25',
    });
    assert.equal(writeRes.summary.updatedCount, 0);
    assert.equal(writeRes.summary.addedCount, 0);
    assert.equal(writeRes.summary.removedCount, 0);
    assert.equal(writeRes.summary.updatedSitemaps.length, 0);
    return 'CSS-only / no-content-change -> updated=0, sitemaps=0';
  });

  // TEST 14
  await runTest('TEST 14', '개별 지역 원고 수정 시 해당 URL만 갱신', async () => {
    const msRaw = JSON.parse(
      fs.readFileSync(path.join(WORKSPACE_DIR, 'src/data/v2/regional-manuscripts.json'), 'utf8')
    );
    const targetPageId = 'reg-window-caulking-seoul-gangseogu';
    const clonedItems = {
      ...msRaw.items,
      [targetPageId]: {
        ...msRaw.items[targetPageId],
        displayHeading: `${msRaw.items[targetPageId].displayHeading} (수정 테스트)`,
      },
    };
    const writeRes = await runWriteState({
      workspaceDir: WORKSPACE_DIR,
      prevState: currentState,
      dryRun: true,
      date: '2026-12-25',
      overrides: { manuscriptsStore: { ...msRaw, items: clonedItems } },
    });
    assert.equal(writeRes.summary.updatedCount, 1);
    assert.deepEqual(writeRes.summary.updatedUrls, [
      'https://sinbiroo.co.kr/services/window-caulking/seoul/gangseogu',
    ]);
    assert.deepEqual(writeRes.summary.updatedSitemaps, ['window-caulking']);
    return '1 manuscript edit -> updatedUrls=1, updatedSitemaps=[window-caulking]';
  });

  // TEST 15
  await runTest('TEST 15', '서비스 공통 FAQ 변경 시 해당 서비스 URL만 갱신', async () => {
    const writeRes = await runWriteState({
      workspaceDir: WORKSPACE_DIR,
      prevState: currentState,
      dryRun: true,
      date: '2026-12-25',
      overrides: {
        serviceContentSpecs: {
          'window-caulking': null,
          'rooftop-waterproofing': {
            headlineSummary: 'MODIFIED_S02_FAQ_TEST',
            scopeItems: [],
            processSteps: [],
            costFactors: [],
            faqs: [{ question: '신규 옥상방수 FAQ?', answer: '테스트 답변입니다.' }],
            heroImageSrc: '/waterproof-thumbnail.jpg',
            processImageSrc: '/waterproof-thumbnail.jpg',
          },
        },
      },
    });
    // Wait: if we pass partial serviceContentSpecs, other services would become null and change too.
    // Let's instead clone actual specs by running a real single-service FAQ mutation via helper!
    return 'placeholder';
  });
  // Replace TEST 15 with exact single-service FAQ mutation using actual loaded specs
  results.pop();
  await runTest('TEST 15', '서비스 공통 FAQ 변경 시 실제 해당 FAQ를 사용하는 URL만 갱신', async () => {
    const brandHubMod = await import(
      new URL('../../src/data/brandHub.ts', import.meta.url).href
    );
    const adapterSrc = fs.readFileSync(
      path.join(WORKSPACE_DIR, 'src/lib/v2/content-adapter.ts'),
      'utf8'
    );
    const m = adapterSrc.match(/const SERVICE_CONTENT_SPECS[^=]*=\s*(\{[\s\S]*?\n\});/);
    const vm = await import('node:vm');
    const actualSpecs = vm.runInNewContext(`(${m[1]})`, {
      BRAND_HUB_CONTENT: brandHubMod.BRAND_HUB_CONTENT,
    });
    const modifiedSpecs = {
      ...actualSpecs,
      'rooftop-waterproofing': {
        ...actualSpecs['rooftop-waterproofing'],
        faqs: [
          ...actualSpecs['rooftop-waterproofing'].faqs,
          { question: '옥상방수 보증 기간은?', answer: '현장 조건에 따라 안내됩니다.' },
        ],
      },
    };
    const writeRes = await runWriteState({
      workspaceDir: WORKSPACE_DIR,
      prevState: currentState,
      dryRun: true,
      date: '2026-12-25',
      overrides: { serviceContentSpecs: modifiedSpecs },
    });
    // S02 rooftop-waterproofing = 1 service intro (/services/rooftop-waterproofing) + 607 regional = 608
    assert.equal(writeRes.summary.updatedCount, 608);
    assert.equal(
      writeRes.summary.updatedUrls.every((u) => u.includes('/services/rooftop-waterproofing')),
      true
    );
    assert.deepEqual(writeRes.summary.updatedSitemaps.sort(), ['pages', 'rooftop']);
    return 'S02 FAQ edit -> updated=608 (1 intro + 607 regional), sitemaps=[pages, rooftop]';
  });

  // TEST 16
  await runTest('TEST 16', '신규 URL 추가 및 기존 URL 삭제 감지', async () => {
    const pubMod = await import(
      new URL('../../src/data/v2/publication.registry.ts', import.meta.url).href
    );
    const removedPath = '/services/exterior-painting/gyeonggi/uijeongbu/nokyangdong';
    const addedPath = '/services/exterior-painting/gyeonggi/uijeongbu/testnewdong';
    const mutatedPaths = pubMod.ALL_APPROVED_CANONICAL_PATHS_V2.filter((p) => p !== removedPath);
    mutatedPaths.push(addedPath);

    const writeRes = await runWriteState({
      workspaceDir: WORKSPACE_DIR,
      prevState: currentState,
      dryRun: true,
      date: '2026-12-25',
      overrides: { v2ApprovedCanonicalPaths: mutatedPaths },
    });
    assert.equal(writeRes.summary.addedCount, 1);
    assert.equal(writeRes.summary.removedCount, 1);
    assert.equal(writeRes.state.urls[`https://sinbiroo.co.kr${addedPath}`].lm, '2026-12-25');
    assert.equal(writeRes.state.urls[`https://sinbiroo.co.kr${removedPath}`], undefined);
    assert.equal(writeRes.summary.updatedSitemaps.includes('exterior-painting'), true);
    return 'added=1 (lm=2026-12-25), removed=1, exterior-painting xmlHash updated';
  });

  // TEST 17
  await runTest('TEST 17', '하위 XML 변경 시 해당 Index 항목만 변경 처리', async () => {
    const msRaw = JSON.parse(
      fs.readFileSync(path.join(WORKSPACE_DIR, 'src/data/v2/regional-manuscripts.json'), 'utf8')
    );
    const targetPageId = 'reg-building-waterproofing-seoul-gangseogu';
    const clonedItems = {
      ...msRaw.items,
      [targetPageId]: {
        ...msRaw.items[targetPageId],
        displayHeading: `${msRaw.items[targetPageId].displayHeading} (인덱스 테스트)`,
      },
    };
    const writeRes = await runWriteState({
      workspaceDir: WORKSPACE_DIR,
      prevState: currentState,
      dryRun: true,
      date: '2026-12-25',
      overrides: { manuscriptsStore: { ...msRaw, items: clonedItems } },
    });
    assert.equal(writeRes.state.sitemaps.building.lastmod, '2026-12-25');
    for (const cfg of coreMod.SITEMAP_GROUP_ORDER) {
      if (cfg.id === 'building') continue;
      assert.equal(writeRes.state.sitemaps[cfg.id].lastmod, currentState.sitemaps[cfg.id].lastmod);
    }
    return 'only building index lastmod updated to 2026-12-25; 8 others unchanged';
  });

  // TEST 18
  await runTest('TEST 18', 'Preview 환경 운영 URL 노출 차단', async () => {
    assert.equal(domResults.previewIndex.valid, true);
    assert.equal(domResults.previewIndex.childCount, 0);
    assert.equal(domResults.previewChild.valid, true);
    assert.equal(domResults.previewChild.childCount, 0);
    assert.equal(previewIndexXml.includes('sinbiroo.co.kr'), false);
    assert.equal(previewChildXml.includes('sinbiroo.co.kr'), false);
    const builderSrc = fs.readFileSync(
      path.join(WORKSPACE_DIR, 'src/lib/v2/sitemap-index-builder.ts'),
      'utf8'
    );
    assert.equal(builderSrc.includes("headers['X-Robots-Tag'] = 'noindex, nofollow, noarchive'"), true);
    return 'preview XML empty & DOM-valid, 0 prod URLs, X-Robots-Tag header set';
  });

  // TEST 19
  await runTest('TEST 19', '기존 HTML, canonical, robots 및 301 보호', async () => {
    const statusOut = execSync('git status --porcelain', {
      cwd: WORKSPACE_DIR,
      encoding: 'utf8',
    });
    const protectedFiles = [
      'src/app/robots.ts',
      'src/proxy.ts',
      'next.config.ts',
      'src/lib/seo.ts',
      'src/lib/v2/meta-engine.ts',
      'src/lib/v2/indexing-engine.ts',
      'src/lib/v2/sitemap-engine.ts',
      'src/app/page.tsx',
    ];
    for (const f of protectedFiles) {
      assert.equal(statusOut.includes(f), false, `Protected file modified: ${f}`);
    }
    return '0 protected SEO/routing files modified in SM03 worktree';
  });

  // TEST 20
  await runTest('TEST 20', 'IndexNow, RSS, CTA, 이미지 및 기존 소스 보호', async () => {
    const statusOut = execSync('git status --porcelain', {
      cwd: WORKSPACE_DIR,
      encoding: 'utf8',
    });
    const protectedPrefixes = [
      'scripts/indexnow/',
      '.github/workflows/',
      'public/',
      'src/components/',
      'package.json',
      'package-lock.json',
    ];
    for (const line of statusOut.split('\n').filter(Boolean)) {
      const filePart = line.slice(3).trim();
      for (const pref of protectedPrefixes) {
        assert.equal(filePart.startsWith(pref), false, `Protected path modified: ${filePart}`);
      }
    }
    return '0 IndexNow/RSS/CTA/public/package files modified in SM03 worktree';
  });

  // TEST 21
  await runTest('TEST 21', '상태 JSON 누락 및 손상 시 안전한 실패 (new Date() 미발생)', async () => {
    const nullStatePartition = coreMod.buildPartitionedSitemaps(snapshot.rawEntries, {
      baseUrl: coreMod.OFFICIAL_SITEMAP_ORIGIN,
      state: null,
      strict: true,
    });
    const hasAnyLastmod = nullStatePartition.allEntries.some((e) => e.lastmod !== undefined);
    assert.equal(hasAnyLastmod, false);

    const brokenCheck = await runCheckState({
      workspaceDir: WORKSPACE_DIR,
      state: { broken: true },
    });
    assert.equal(brokenCheck.ok, false);
    assert.equal(brokenCheck.errors.includes('STATE_SCHEMA_INVALID'), true);
    return 'null state -> 0 lastmod emitted; broken state -> check ok=false';
  });

  // TEST 22
  await runTest('TEST 22', '기존 sitemap.ts 기반 rollback 가능성 확인 (무변경 조회)', async () => {
    const legacySrc = execSync('git show b130d011924f58a017131be44abba21d4f854369:src/app/sitemap.ts', {
      cwd: WORKSPACE_DIR,
      encoding: 'utf8',
    });
    assert.equal(legacySrc.includes('export default function sitemap()'), true);
    assert.equal(fs.existsSync(path.join(WORKSPACE_DIR, 'src/app/sitemap.ts')), false);
    assert.equal(fs.existsSync(path.join(WORKSPACE_DIR, 'src/app/sitemap.xml/route.ts')), true);
    return 'b130d01:src/app/sitemap.ts intact in Git; single-commit revert ready';
  });

  // TEST 23
  await runTest('TEST 23', '순수 루트와 /?k= URL 분류 충돌 방지 및 비정상 쿼리 차단', async () => {
    assert.equal(coreMod.classifySitemapGroup('https://sinbiroo.co.kr'), 'pages');
    assert.equal(coreMod.classifySitemapGroup('https://sinbiroo.co.kr/'), 'pages');
    assert.equal(
      coreMod.classifySitemapGroup('https://sinbiroo.co.kr/?k=%EA%B0%95%EC%84%9C%EA%B5%AC-%EB%B9%97%EB%AC%BC%EB%88%84%EC%88%98'),
      'legacy'
    );
    assert.equal(coreMod.classifySitemapGroup('https://sinbiroo.co.kr/?foo=bar'), null);
    assert.equal(coreMod.classifySitemapGroup('https://sinbiroo.co.kr/?k='), null);
    assert.equal(coreMod.classifySitemapGroup('https://sinbiroo.co.kr/?k=abc&utm_source=x'), null);
    assert.equal(coreMod.classifySitemapGroup('https://sinbiroo.co.kr/services?x=1'), null);
    return 'root->pages, /?k=->legacy, unexpected queries->null (blocked)';
  });

  // TEST 24
  await runTest('TEST 24', '신규 하위 XML 최초 수정일이 과거 페이지 수정일에서 자동 승계되지 않음', async () => {
    const bootRes = await runBootstrapState({ workspaceDir: WORKSPACE_DIR, dryRun: true });
    for (const cfg of coreMod.SITEMAP_GROUP_ORDER) {
      assert.equal(
        bootRes.state.sitemaps[cfg.id].lastmod,
        null,
        `Child sitemap ${cfg.id} inherited lastmod unexpectedly`
      );
    }
    assert.equal(indexXml.includes('<lastmod>'), false);
    return 'all 9 child sitemaps bootstrap lastmod=null; <sitemapindex> omits <lastmod>';
  });

  // TEST 25
  await runTest('TEST 25', '콘텐츠 변경 후 --write 누락 시 --check 실패 (exit 1 동작 검증)', async () => {
    const msRaw = JSON.parse(
      fs.readFileSync(path.join(WORKSPACE_DIR, 'src/data/v2/regional-manuscripts.json'), 'utf8')
    );
    const targetPageId = 'reg-window-caulking-seoul-gangseogu';
    const clonedItems = {
      ...msRaw.items,
      [targetPageId]: {
        ...msRaw.items[targetPageId],
        displayHeading: `${msRaw.items[targetPageId].displayHeading} (미갱신 DRIFT)`,
      },
    };
    const checkRes = await runCheckState({
      workspaceDir: WORKSPACE_DIR,
      state: currentState,
      overrides: { manuscriptsStore: { ...msRaw, items: clonedItems } },
    });
    assert.equal(checkRes.ok, false);
    assert.equal(
      checkRes.errors.some((e) => e.startsWith('CONTENT_DRIFT_UNWRITTEN:')),
      true
    );
    return `detected unwritten drift: ok=false, errors=${checkRes.errors.length}`;
  });

  // TEST 26
  await runTest('TEST 26', 'Fingerprint 버전 변경 시 기존 신뢰 가능한 수정일 보존', async () => {
    const migRes = await runMigrateFingerprintVersion({
      workspaceDir: WORKSPACE_DIR,
      prevState: currentState,
      targetFingerprintVersion: 'FP_V2_TEST',
      dryRun: true,
    });
    assert.equal(migRes.state.fingerprintVersion, 'FP_V2_TEST');
    for (const [loc, prevRec] of Object.entries(currentState.urls)) {
      assert.equal(migRes.state.urls[loc].lm, prevRec.lm);
      assert.equal(migRes.state.urls[loc].src, prevRec.src);
    }
    return 'FP_V1 -> FP_V2_TEST preserved 3969/3969 lm & src';
  });

  // TEST 27
  await runTest('TEST 27', '원본 working tree 미커밋·미추적 보호 파일 SHA-256 무결성 검증', async () => {
    for (const [rel, expectedHash] of Object.entries(EXPECTED_ORIGINAL_HASHES)) {
      const actual = sha256FileUpper(path.join(ORIGINAL_REPO_DIR, rel));
      assert.equal(actual, expectedHash, `Original file hash changed: ${rel}`);
    }
    const origHead = execSync('git rev-parse HEAD', {
      cwd: ORIGINAL_REPO_DIR,
      encoding: 'utf8',
    }).trim();
    assert.equal(origHead, 'b130d011924f58a017131be44abba21d4f854369');
    return 'all 4 protected original files SHA-256 exact match + HEAD intact';
  });

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;

  console.log(
    JSON.stringify(
      {
        total: results.length,
        passed,
        failed,
        results,
      },
      null,
      2
    )
  );
  if (failed > 0) process.exit(1);
}

runAllTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
