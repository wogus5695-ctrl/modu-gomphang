/**
 * Rainguard V2 — Operational Sitemap Validation Suite (STEP SM-04)
 *
 * - Completely decoupled from fixed 3,969 migration count and original repo absolute paths.
 * - Safe to run after future regional expansions, service launches, or V1 301 retirements.
 * - Validates live registry invariants + in-memory fixtures for +1 new region, -1 removed/301 URL,
 *   and all CLI error/safety guards (--touch-url, --set-sitemap-lastmod, future/invalid/regression dates).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeSitemapSnapshot } from './fingerprint.mjs';
import {
  DEFAULT_STATE_REL_PATH,
  runCheckState,
  runMigrateFingerprintVersion,
  runTouchUrlState,
  runWriteState,
} from './update-lastmod-state.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_DIR = path.resolve(__dirname, '..', '..');
const STATE_PATH = path.join(WORKSPACE_DIR, DEFAULT_STATE_REL_PATH);

async function main() {
  const results = [];
  const run = async (id, name, fn) => {
    const t0 = Date.now();
    try {
      const detail = await fn();
      results.push({ id, name, status: 'PASS', ms: Date.now() - t0, detail: detail ?? '' });
    } catch (err) {
      results.push({ id, name, status: 'FAIL', ms: Date.now() - t0, detail: err?.message || String(err) });
    }
  };

  const state = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  const snapshot = await computeSitemapSnapshot({ workspaceDir: WORKSPACE_DIR });
  const { coreMod } = snapshot;

  const partition = coreMod.buildPartitionedSitemaps(snapshot.rawEntries, {
    baseUrl: coreMod.OFFICIAL_SITEMAP_ORIGIN,
    state,
    strict: true,
    approvedServiceSlugs: snapshot.approvedServiceSlugs,
    approvedPortfolioIds: snapshot.approvedPortfolioIds,
    forbiddenUrls: snapshot.activeRedirects.enabled ? snapshot.activeRedirects.urls : undefined,
  });

  // OP 01: Dynamic registry parity (no hardcoded 3969)
  await run('OP-01', '승인 발행 레지스트리 ↔ Sitemap 합집합 동적 일치', async () => {
    assert.equal(partition.unclassified.length, 0);
    assert.equal(partition.duplicates.length, 0);
    assert.equal(partition.totalUrls, snapshot.rawEntries.length);
    return `dynamic totalUrls=${partition.totalUrls}, dupes=0, unclassified=0`;
  });

  // OP 02: Domain, noindex, 301, unexpected query invariants
  await run('OP-02', '공식 도메인·noindex·301·비정상 쿼리 차단 정책', async () => {
    for (const e of partition.allEntries) {
      assert.equal(e.loc.startsWith('https://sinbiroo.co.kr'), true);
      assert.equal(snapshot.activeRedirects.urls.has(e.loc), false);
      assert.equal(coreMod.FORBIDDEN_SITEMAP_PATHS.has(e.loc.slice('https://sinbiroo.co.kr'.length)), false);
    }
    assert.equal(coreMod.classifySitemapGroup('https://sinbiroo.co.kr/?unexpected=1'), null);
    return 'all entries official domain, 0 active-301, 0 forbidden, unexpected queries blocked';
  });

  // OP 03: Priority & changefreq policy rules (dynamic)
  await run('OP-03', 'priority 및 changefreq 유형별 정책 준수', async () => {
    const validCf = new Set(['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never']);
    for (const e of partition.allEntries) {
      assert.equal(typeof e.priority === 'number' && e.priority >= 0 && e.priority <= 1, true);
      assert.equal(validCf.has(e.changefreq), true);
      if (e.group === 'portfolio') assert.equal(e.priority, 0.6);
      if (e.group === 'areas') assert.equal(e.priority, 0.8);
    }
    return `validated priority/changefreq rules across ${partition.totalUrls} entries`;
  });

  // OP 04: State JSON integrity & valid dates (--check)
  await run('OP-04', '상태 JSON 무결성 및 날짜 유효성 (--check)', async () => {
    const res = await runCheckState({ workspaceDir: WORKSPACE_DIR, state });
    assert.equal(res.ok, true, res.errors.join('; '));
    return `ok=true, totalUrls=${res.totalUrls}`;
  });

  // OP 05: Fixture — +1 new approved region auto-included & tracked
  await run('OP-05', '신규 지역 1개 승인 확장 fixture 자동 편입 및 감지', async () => {
    const pubMod = await import(new URL('../../src/data/v2/publication.registry.ts', import.meta.url).href);
    const newPath = '/services/rooftop-waterproofing/gyeonggi/suwon-yeongtonggu/newtestdong';
    const nextPaths = [...pubMod.ALL_APPROVED_CANONICAL_PATHS_V2, newPath];
    const writeRes = await runWriteState({
      workspaceDir: WORKSPACE_DIR,
      prevState: state,
      dryRun: true,
      date: '2026-12-25',
      overrides: { v2ApprovedCanonicalPaths: nextPaths },
    });
    assert.equal(writeRes.summary.addedCount, 1);
    assert.equal(writeRes.summary.totalUrls, partition.totalUrls + 1);
    assert.equal(writeRes.state.urls[`https://sinbiroo.co.kr${newPath}`].g, 'rooftop');
    assert.equal(writeRes.state.urls[`https://sinbiroo.co.kr${newPath}`].lm, '2026-12-25');
    assert.deepEqual(writeRes.summary.updatedSitemaps.sort(), ['pages', 'rooftop']);
    return `added +1 -> total=${writeRes.summary.totalUrls}, updatedSitemaps=[pages, rooftop]`;
  });

  // OP 06: Fixture — 1 V1 URL promoted to active 301 auto-excluded & tracked
  await run('OP-06', 'V1 URL 1개 301 전환 제외 fixture 자동 감지', async () => {
    const sampleLegacyUrl = partition.groups.legacy[0].loc;
    const expandedRedirects = new Set(snapshot.activeRedirects.urls);
    expandedRedirects.add(sampleLegacyUrl);
    const writeRes = await runWriteState({
      workspaceDir: WORKSPACE_DIR,
      prevState: state,
      dryRun: true,
      date: '2026-12-25',
      overrides: { activeRedirects: { enabled: true, urls: expandedRedirects } },
    });
    assert.equal(writeRes.summary.removedCount, 1);
    assert.equal(writeRes.summary.totalUrls, partition.totalUrls - 1);
    assert.equal(writeRes.state.urls[sampleLegacyUrl], undefined);
    assert.deepEqual(writeRes.summary.updatedSitemaps, ['legacy']);
    return `301-retired 1 V1 URL -> total=${writeRes.summary.totalUrls}, updatedSitemaps=[legacy]`;
  });

  // OP 07: --touch-url single URL update + preservation across subsequent --write
  await run('OP-07', '--touch-url 단일 URL 수동 갱신 및 이후 --write 보존', async () => {
    const targetUrl = 'https://sinbiroo.co.kr/portfolio';
    const touchRes = await runTouchUrlState({
      workspaceDir: WORKSPACE_DIR,
      prevState: state,
      touchUrl: targetUrl,
      changedAt: '2026-12-25',
      reason: 'Portfolio page JSX copy update',
      dryRun: true,
    });
    assert.equal(touchRes.state.urls[targetUrl].lm, '2026-12-25');
    assert.equal(touchRes.state.urls[targetUrl].src, 'MANUAL_TOUCH');
    assert.equal(touchRes.state.sitemaps.pages.lastmod, '2026-12-25');
    assert.equal(touchRes.state.sitemaps.areas.lastmod, null);

    // Subsequent normal --write must preserve the manual date
    const afterWrite = await runWriteState({
      workspaceDir: WORKSPACE_DIR,
      prevState: touchRes.state,
      dryRun: true,
      date: '2026-12-25',
    });
    assert.equal(afterWrite.summary.updatedCount, 0);
    assert.equal(afterWrite.state.urls[targetUrl].lm, '2026-12-25');
    assert.equal(afterWrite.state.urls[targetUrl].src, 'MANUAL_TOUCH');
    return 'touched 1 URL, updated only [pages] xmlHash, preserved across --write';
  });

  // OP 08: CLI safety rejections (unknown URL, wildcard, missing reason, future date, invalid date, regression)
  await run('OP-08', 'CLI 오류 입력 차단 (미승인 URL·벌크·사유 누락·미래/잘못된/역행 날짜)', async () => {
    const expectReject = async (fn, pattern) => {
      let threw = false;
      try { await fn(); } catch (e) { threw = pattern.test(e.message); }
      assert.equal(threw, true, `Expected rejection matching ${pattern}`);
    };
    await expectReject(
      () => runTouchUrlState({ workspaceDir: WORKSPACE_DIR, prevState: state, touchUrl: 'https://sinbiroo.co.kr/nonexistent', changedAt: '2026-12-25', reason: 'test', dryRun: true }),
      /not an active approved/
    );
    await expectReject(
      () => runTouchUrlState({ workspaceDir: WORKSPACE_DIR, prevState: state, touchUrl: 'https://sinbiroo.co.kr/*', changedAt: '2026-12-25', reason: 'test', dryRun: true }),
      /no bulk\/wildcards/
    );
    await expectReject(
      () => runTouchUrlState({ workspaceDir: WORKSPACE_DIR, prevState: state, touchUrl: 'https://sinbiroo.co.kr', changedAt: '2026-12-25', reason: '', dryRun: true }),
      /Missing or too-short --reason/
    );
    await expectReject(
      () => runTouchUrlState({ workspaceDir: WORKSPACE_DIR, prevState: state, touchUrl: 'https://sinbiroo.co.kr', changedAt: '2026-12-31', reason: 'future test', dryRun: true }),
      /Future date rejected/
    );
    await expectReject(
      () => runTouchUrlState({ workspaceDir: WORKSPACE_DIR, prevState: state, touchUrl: 'https://sinbiroo.co.kr', changedAt: '2026-02-30', reason: 'invalid date', dryRun: true }),
      /Invalid --changed-at/
    );
    await expectReject(
      () => runTouchUrlState({ workspaceDir: WORKSPACE_DIR, prevState: state, touchUrl: 'https://sinbiroo.co.kr', changedAt: '2026-12-01', reason: 'regression test', dryRun: true }),
      /Date regression rejected/
    );
    await expectReject(
      () => runWriteState({ workspaceDir: WORKSPACE_DIR, prevState: state, date: '2099-01-01', dryRun: true }),
      /Future date rejected/
    );
    return '7/7 invalid CLI inputs safely rejected with zero mutation';
  });

  // OP 09: --set-sitemap-lastmod safety (never overwrites already-tracked unchanged child XMLs)
  await run('OP-09', '--set-sitemap-lastmod 기추적 하위 XML 덮어쓰기 방지', async () => {
    const partialTracked = {
      ...state,
      sitemaps: {
        ...state.sitemaps,
        pages: { ...state.sitemaps.pages, lastmod: '2026-12-24', lastmodSource: 'EXPLICIT_RELEASE' },
      },
    };
    const res = await runWriteState({
      workspaceDir: WORKSPACE_DIR,
      prevState: partialTracked,
      setSitemapLastmod: '2026-12-25',
      dryRun: true,
    });
    // pages already had 2026-12-24 -> preserved; areas was null -> initialized to 2026-12-25
    assert.equal(res.state.sitemaps.pages.lastmod, '2026-12-24');
    assert.equal(res.state.sitemaps.areas.lastmod, '2026-12-25');
    return 'already-tracked [pages] kept 2026-12-24; null [areas] initialized to 2026-12-25';
  });

  // OP 10: Fingerprint version migration preserves manual & historical dates
  await run('OP-10', 'Fingerprint 버전 마이그레이션 시 기존 날짜 보존', async () => {
    const mig = await runMigrateFingerprintVersion({
      workspaceDir: WORKSPACE_DIR,
      prevState: state,
      targetFingerprintVersion: 'FP_V2_OP_TEST',
      dryRun: true,
    });
    assert.equal(mig.state.fingerprintVersion, 'FP_V2_OP_TEST');
    assert.equal(mig.state.urls['https://sinbiroo.co.kr'].lm, state.urls['https://sinbiroo.co.kr'].lm);
    return 'migrated fingerprintVersion with 0 date loss';
  });

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;
  console.log(JSON.stringify({ suite: 'operational', total: results.length, passed, failed, results }, null, 2));
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
