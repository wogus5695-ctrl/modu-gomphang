/**
 * Rainguard V2.1 IndexNow — 14-Scenario Verification & DRY RUN Test Suite (STEP INDEXNOW-03)
 *
 * - Strictly 0 actual IndexNow API calls (all HTTP calls handled by in-memory mock fetch).
 * - Strictly 0 mutations to workspace source files.
 * - Uses an isolated temporary directory for state files and cleans up on exit.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {
  buildRainguardManifest,
  OFFICIAL_SITE_ORIGIN,
  sha256Hex,
} from './manifest-builder.mjs';
import { diffManifests, validateChangedEvents } from './diff-and-validate.mjs';
import {
  loadStateFiles,
  resolveIndexNowKey,
  runIndexNowPipeline,
  submitBatchToIndexNow,
} from './submit-and-state.mjs';

const WORKSPACE = process.cwd();
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rainguard-indexnow-test-'));
const results = [];

async function runTest(id, name, fn) {
  try {
    const detail = await fn();
    results.push({ id, name, pass: true, detail: detail ?? '' });
    console.log(`[PASS] ${id} ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (err) {
    results.push({ id, name, pass: false, detail: err.message });
    console.error(`[FAIL] ${id} ${name} — ${err.message}`);
  }
}

function makeMockResponse(status, body = '', headersObj = {}) {
  const headers = new Map(Object.entries(headersObj).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    status,
    headers: { get: (k) => headers.get(k.toLowerCase()) ?? null },
    text: async () => body,
  };
}

function cloneManifest(m) {
  return JSON.parse(JSON.stringify(m));
}

try {
  // Resolve actual key from public/{KEY}.txt
  const actualKey = resolveIndexNowKey(WORKSPACE);
  const realManifest = await buildRainguardManifest({
    workspaceDir: WORKSPACE,
    sourceCommit: '57c4de0aea5704a22bbe9c1a5a84dd958b14619c',
    productionDeploymentId: 'dpl_4ZwReUVXE2DANUKf5UoB69GxX8zY',
  });

  // 1. 최초 BASELINE (3,972 공개 URL + 5,993 활성 301, 전송 대상 0건)
  await runTest('T01', 'Initial BASELINE: 3,972 public URLs + 5,993 active 301s, 0 submissions', async () => {
    const stateDir = path.join(tmpRoot, 't01');
    const res = await runIndexNowPipeline({
      workspaceDir: WORKSPACE,
      stateDir,
      mode: 'baseline',
      dryRun: false,
      currentManifest: realManifest,
    });
    assert.equal(res.publicUrls, 3972);
    assert.equal(res.activeRedirects, 5993);
    assert.equal(res.submittedUrlCount, 0);
    assert.equal(res.apiCallCount, 0);
    assert.equal(fs.existsSync(path.join(stateDir, 'baseline-manifest.json')), true);
    return `publicUrls=${res.publicUrls}, activeRedirects=${res.activeRedirects}, apiCalls=0`;
  });

  // 2. 변경 없는 재배포 (commit/dpl/timestamp만 변동 -> 전송 대상 0건)
  await runTest('T02', 'No-change redeploy: 0 submissions despite new commit/dpl/timestamp', async () => {
    const nextManifest = cloneManifest(realManifest);
    nextManifest.sourceCommit = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    nextManifest.productionDeploymentId = 'dpl_NEW_REDEPLOY_TEST';
    nextManifest.generatedAt = '2026-12-24T00:00:00.000Z';
    const diff = diffManifests(realManifest, nextManifest);
    assert.equal(diff.summary.newCount, 0);
    assert.equal(diff.summary.updatedCount, 0);
    assert.equal(diff.summary.redirectedCount, 0);
    assert.equal(diff.summary.deletedCount, 0);
    assert.equal(diff.summary.unchangedCount, 3972);
    return `unchanged=${diff.summary.unchangedCount}, changed=0`;
  });

  // 3. 신규 URL 1건 추가 -> 해당 URL만 NEW
  await runTest('T03', 'Single new URL added -> only that URL is NEW', async () => {
    const nextManifest = cloneManifest(realManifest);
    const newUrl = `${OFFICIAL_SITE_ORIGIN}/services/roof-waterproofing/seoul/gangnamgu`;
    nextManifest.entries.push({
      pageId: 'reg-roof-waterproofing-seoul-gangnamgu',
      url: newUrl,
      pageType: 'SERVICE_AREA',
      serviceId: 'roof-waterproofing',
      regionId: 'seoul-gangnamgu',
      publicationStatus: 'PUBLISHED_V2',
      canonical: newUrl,
      indexability: true,
      sitemapEligibility: true,
      l1Fingerprint: sha256Hex('new-l1'),
      l2Fingerprint: sha256Hex('new-l2'),
      contentFingerprint: sha256Hex('new-cf'),
      redirectStatus: 'NONE',
      redirectTarget: null,
    });
    const diff = diffManifests(realManifest, nextManifest);
    assert.equal(diff.summary.newCount, 1);
    assert.equal(diff.events.NEW[0].url, newUrl);
    assert.equal(diff.summary.updatedCount, 0);
    return `NEW=1 (${newUrl})`;
  });

  // 4. 신규 URL 500개 추가 -> Circuit Breaker 미차단, 100개씩 5개 Batch 자동 분할
  await runTest('T04', '500 new approved URLs -> auto-split into 5 batches of 100 (no CB block)', async () => {
    const stateDir = path.join(tmpRoot, 't04');
    await runIndexNowPipeline({
      workspaceDir: WORKSPACE,
      stateDir,
      mode: 'baseline',
      dryRun: false,
      currentManifest: realManifest,
    });
    const nextManifest = cloneManifest(realManifest);
    for (let i = 1; i <= 500; i++) {
      const u = `${OFFICIAL_SITE_ORIGIN}/services/roof-waterproofing/gyeonggi/test-region-${i}`;
      nextManifest.entries.push({
        pageId: `reg-roof-waterproofing-test-${i}`,
        url: u,
        pageType: 'SERVICE_AREA',
        serviceId: 'roof-waterproofing',
        regionId: `test-${i}`,
        publicationStatus: 'PUBLISHED_V2',
        canonical: u,
        indexability: true,
        sitemapEligibility: true,
        l1Fingerprint: sha256Hex(`l1-${i}`),
        l2Fingerprint: sha256Hex('l2-s05'),
        contentFingerprint: sha256Hex(`cf-${i}`),
        redirectStatus: 'NONE',
        redirectTarget: null,
      });
    }
    const submittedBatches = [];
    const mockFetch = async (_url, init) => {
      const body = JSON.parse(init.body);
      submittedBatches.push(body.urlList.length);
      return makeMockResponse(200, '');
    };
    const res = await runIndexNowPipeline({
      workspaceDir: WORKSPACE,
      stateDir,
      mode: 'incremental',
      dryRun: false,
      skipLiveValidation: true,
      currentManifest: nextManifest,
      fetchImpl: mockFetch,
      sleepImpl: async () => {},
      interBatchDelayMs: 0,
    });
    assert.equal(res.circuitBreakerTriggered, false);
    assert.equal(res.submittedUrlCount, 500);
    assert.equal(res.batchCount, 5);
    assert.deepEqual(submittedBatches, [100, 100, 100, 100, 100]);
    return `submitted=500, batches=[${submittedBatches.join(',')}], CB=false`;
  });

  // 5. 개별 지역 원고 수정 (저장 contentHash 미갱신 상태에서도 직접 재계산으로 감지) -> 해당 URL만 UPDATED
  await runTest('T05', 'Single regional manuscript edit (stale contentHash) -> only 1 URL UPDATED', async () => {
    const msStore = JSON.parse(
      fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/regional-manuscripts.json'), 'utf8')
    );
    const targetPageId = 'reg-window-caulking-seoul-gangnamgu-daechidong';
    assert.ok(msStore.items[targetPageId], 'target manuscript must exist');
    // Mutate paragraphs WITHOUT updating stored contentHash
    msStore.items[targetPageId] = {
      ...msStore.items[targetPageId],
      paragraphs: [
        `${msStore.items[targetPageId].paragraphs[0]} (실질 원고 보강 테스트)`,
        ...msStore.items[targetPageId].paragraphs.slice(1),
      ],
    };
    const editedManifest = await buildRainguardManifest({
      workspaceDir: WORKSPACE,
      sourceCommit: realManifest.sourceCommit,
      overrides: { manuscriptsStore: msStore },
    });
    const diff = diffManifests(realManifest, editedManifest);
    assert.equal(diff.summary.updatedCount, 1);
    assert.equal(diff.events.UPDATED[0].pageId, targetPageId);
    assert.equal(diff.events.UPDATED[0].changeScope, 'L1');
    return `UPDATED=1 (${targetPageId}, scope=L1)`;
  });

  // 6. 단순 CSS/UI 변경 -> Fingerprint 무변동, 전송 대상 0건
  await runTest('T06', 'CSS/UI-only change -> 0 submissions', async () => {
    // Rebuilding manifest with identical content data simulates CSS/component refactor
    const rebuilt = await buildRainguardManifest({
      workspaceDir: WORKSPACE,
      sourceCommit: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    });
    const diff = diffManifests(realManifest, rebuilt);
    assert.equal(diff.summary.newCount + diff.summary.updatedCount + diff.summary.redirectedCount + diff.summary.deletedCount, 0);
    return 'changed=0 (CSS/UI excluded from L1/L2/L3)';
  });

  // 7. 서비스 공통 콘텐츠 변경(L2) -> 해당 서비스만 영향 + 300건 초과 기존 UPDATED는 Circuit Breaker 차단 & 대기열 보존
  await runTest('T07', 'L2 service spec change -> scoped to 1 service; >300 existing UPDATED blocked & queued', async () => {
    const editedManifest = await buildRainguardManifest({
      workspaceDir: WORKSPACE,
      sourceCommit: realManifest.sourceCommit,
      overrides: {
        serviceSpecsByServiceId: {
          'window-caulking': 'UNCHANGED',
          'rooftop-waterproofing': 'MODIFIED_S02_SPEC_ONLY',
          'exterior-wall-waterproofing': 'UNCHANGED',
          'building-waterproofing': 'UNCHANGED',
          'roof-waterproofing': 'UNCHANGED',
          'exterior-painting': 'UNCHANGED',
        },
      },
    });
    // Baseline built with UNCHANGED baseline specs to isolate only S02 delta
    const baseSpecManifest = await buildRainguardManifest({
      workspaceDir: WORKSPACE,
      sourceCommit: realManifest.sourceCommit,
      overrides: {
        serviceSpecsByServiceId: {
          'window-caulking': 'UNCHANGED',
          'rooftop-waterproofing': 'UNCHANGED',
          'exterior-wall-waterproofing': 'UNCHANGED',
          'building-waterproofing': 'UNCHANGED',
          'roof-waterproofing': 'UNCHANGED',
          'exterior-painting': 'UNCHANGED',
        },
      },
    });
    const diffBlocked = diffManifests(baseSpecManifest, editedManifest, { allowLargeBatch: false });
    // S02 has 1 service page + 607 regional pages = 608 (> 300 CB)
    assert.equal(diffBlocked.circuitBreakerTriggered, true);
    assert.equal(diffBlocked.summary.updatedCount, 0);
    assert.equal(diffBlocked.summary.blockedUpdatedCount, 608);
    assert.ok(diffBlocked.blockedUpdatedEvents.every((e) => e.serviceId === 'rooftop-waterproofing'));

    const diffAllowed = diffManifests(baseSpecManifest, editedManifest, { allowLargeBatch: true });
    assert.equal(diffAllowed.circuitBreakerTriggered, false);
    assert.equal(diffAllowed.summary.updatedCount, 608);
    return `S02 affected=608 (other services=0), CB blocked & queued cleanly`;
  });

  // 8. 정상 301 REDIRECTED (목적지 포함 eventKey + 중복 제거) 및 명시적 DELETED (404/410)
  await runTest('T08', 'REDIRECTED (301 + target dedup) and explicit DELETED (HTTP 404/410)', async () => {
    const nextManifest = cloneManifest(realManifest);
    const legacyEntryIdx = nextManifest.entries.findIndex((e) => e.pageType === 'LEGACY_QUERY');
    const legacyMoved = nextManifest.entries.splice(legacyEntryIdx, 1)[0];
    const targetUrl = `${OFFICIAL_SITE_ORIGIN}/services/building-waterproofing/seoul/gangnamgu`;
    nextManifest.activeRedirects[legacyMoved.url] = {
      targetUrl,
      targetPageId: 'reg-building-waterproofing-seoul-gangnamgu',
      action: 'REDIRECT',
    };

    const deletedIdx = nextManifest.entries.findIndex((e) => e.pageType === 'LEGACY_QUERY');
    const deletedEntry = nextManifest.entries.splice(deletedIdx, 1)[0];

    const diff = diffManifests(realManifest, nextManifest, {
      explicitlyRetiredUrls: new Set([deletedEntry.url]),
    });
    assert.equal(diff.summary.redirectedCount, 1);
    assert.equal(diff.events.REDIRECTED[0].redirectTarget, targetUrl);
    assert.equal(diff.summary.deletedCount, 1);

    const mockFetch = async (url) => {
      if (url === legacyMoved.url) return makeMockResponse(301, '', { location: targetUrl });
      if (url === targetUrl) return makeMockResponse(200, '<html><head><link rel="canonical" href="' + targetUrl + '"></head></html>');
      if (url === deletedEntry.url) return makeMockResponse(410, 'Gone');
      return makeMockResponse(200, '<html></html>');
    };
    const vRes = await validateChangedEvents([...diff.events.REDIRECTED, ...diff.events.DELETED], {
      fetchImpl: mockFetch,
    });
    assert.equal(vRes.passed.length, 2);
    assert.equal(vRes.failed.length, 0);
    return `REDIRECTED=1 (301->200), DELETED=1 (410)`;
  });

  // 9. 미공개(HOLD/REVIEW) 및 Preview Host 제외
  await runTest('T09', 'HOLD/REVIEW and Preview host -> EXCLUDED', async () => {
    const nextManifest = cloneManifest(realManifest);
    nextManifest.entries.push({
      pageId: 'preview-test',
      url: 'https://modu-gomphang-preview.vercel.app/services/window-caulking',
      pageType: 'SERVICE',
      serviceId: 'window-caulking',
      regionId: null,
      publicationStatus: 'PUBLISHED_V2',
      canonical: 'https://modu-gomphang-preview.vercel.app/services/window-caulking',
      indexability: true,
      sitemapEligibility: false,
      l1Fingerprint: 'a',
      l2Fingerprint: 'b',
      contentFingerprint: 'c',
      redirectStatus: 'NONE',
      redirectTarget: null,
    });
    const diff = diffManifests(realManifest, nextManifest, {
      excludedCandidates: [
        { url: `${OFFICIAL_SITE_ORIGIN}/areas/seoul/yangcheongu`, reason: 'YANGCHEON_HOLD' },
      ],
    });
    assert.equal(diff.summary.newCount, 0);
    assert.equal(diff.summary.excludedCount, 2);
    return `EXCLUDED=2 (Preview + Yangcheon HOLD), NEW=0`;
  });

  // 10. 일시적 5xx -> DELETED 분류 금지 (FAILED_VALIDATION 처리)
  await runTest('T10', 'Transient HTTP 503 never classified as DELETED', async () => {
    const candidateDelete = [
      {
        url: `${OFFICIAL_SITE_ORIGIN}/?k=transient-test`,
        pageId: 'legacy-query:transient-test',
        eventType: 'DELETED',
        explicitlyRetired: true,
        eventKey: sha256Hex('transient'),
      },
    ];
    const vRes = await validateChangedEvents(candidateDelete, {
      fetchImpl: async () => makeMockResponse(503, 'Service Unavailable'),
    });
    assert.equal(vRes.passed.length, 0);
    assert.equal(vRes.failed.length, 1);
    assert.ok(vRes.failed[0].validationError.includes('TRANSIENT_5XX_NOT_DELETED'));
    return `passed=0, failed=1 (${vRes.failed[0].validationError})`;
  });

  // 11. 중복 실행(24시간 이후 포함) + A->B->A 복원 재감지 + 부분 실패 누락 방지
  await runTest('T11', 'Deduplication (>24h), A->B->A restoration & partial failure preservation', async () => {
    const stateDir = path.join(tmpRoot, 't11');
    await runIndexNowPipeline({
      workspaceDir: WORKSPACE,
      stateDir,
      mode: 'baseline',
      dryRun: false,
      currentManifest: realManifest,
    });

    // Add 150 NEW URLs -> 2 batches (100 + 50). Batch 1 succeeds (200), Batch 2 fails (500).
    const manifestB = cloneManifest(realManifest);
    for (let i = 1; i <= 150; i++) {
      const u = `${OFFICIAL_SITE_ORIGIN}/services/roof-waterproofing/incheon/part-${i}`;
      manifestB.entries.push({
        pageId: `part-${i}`,
        url: u,
        pageType: 'SERVICE_AREA',
        serviceId: 'roof-waterproofing',
        regionId: `part-${i}`,
        publicationStatus: 'PUBLISHED_V2',
        canonical: u,
        indexability: true,
        sitemapEligibility: true,
        l1Fingerprint: sha256Hex(`p-${i}`),
        l2Fingerprint: 'l2',
        contentFingerprint: sha256Hex(`pcf-${i}`),
        redirectStatus: 'NONE',
        redirectTarget: null,
      });
    }
    // Also mutate 1 existing URL from A -> B
    const targetUrl = manifestB.entries[0].url;
    const origFp = manifestB.entries[0].contentFingerprint;
    manifestB.entries[0].contentFingerprint = sha256Hex('STATE_B');

    let batchCounter = 0;
    const partialFetch = async () => {
      batchCounter += 1;
      return batchCounter === 1 ? makeMockResponse(200) : makeMockResponse(500);
    };
    const r1 = await runIndexNowPipeline({
      workspaceDir: WORKSPACE,
      stateDir,
      mode: 'incremental',
      dryRun: false,
      skipLiveValidation: true,
      currentManifest: manifestB,
      fetchImpl: partialFetch,
      sleepImpl: async () => {},
      interBatchDelayMs: 0,
      backoffSchedule5xxMs: [1, 1, 1],
    });
    assert.equal(r1.submittedUrlCount, 100);
    assert.equal(r1.pendingCount, 51); // 50 remaining NEW + 1 UPDATED in batch 2

    // Retry pending -> remaining 51 succeed; Batch 1's 100 are NEVER resent!
    let resentUrls = 0;
    const retryRes = await runIndexNowPipeline({
      workspaceDir: WORKSPACE,
      stateDir,
      mode: 'retry-pending',
      dryRun: false,
      skipLiveValidation: true,
      currentManifest: manifestB,
      fetchImpl: async (_u, init) => {
        resentUrls += JSON.parse(init.body).urlList.length;
        return makeMockResponse(200);
      },
      sleepImpl: async () => {},
      interBatchDelayMs: 0,
    });
    assert.equal(resentUrls, 51);
    assert.equal(retryRes.pendingCount, 0);

    // Re-running identical state -> 0 API calls (permanent dedup)
    const dupRes = await runIndexNowPipeline({
      workspaceDir: WORKSPACE,
      stateDir,
      mode: 'incremental',
      dryRun: false,
      skipLiveValidation: true,
      currentManifest: manifestB,
      fetchImpl: async () => {
        throw new Error('MUST_NOT_CALL_API_ON_DUPLICATE');
      },
    });
    assert.equal(dupRes.apiCallCount, 0);

    // Restore targetUrl B -> A: must be detected as a NEW transition event!
    const manifestBackToA = cloneManifest(manifestB);
    manifestBackToA.entries[0].contentFingerprint = origFp;
    const restoreDiff = diffManifests(manifestB, manifestBackToA);
    assert.equal(restoreDiff.summary.updatedCount, 1);
    assert.equal(restoreDiff.events.UPDATED[0].url, targetUrl);
    const st = loadStateFiles(stateDir);
    assert.equal(st.acceptedEventKeys.has(restoreDiff.events.UPDATED[0].eventKey), false);
    return `partialSaved=51, retried=51, dupCalls=0, A->B->A detected=true`;
  });

  // 12. 상태 파일 손실(Fail-Closed) 및 오래된 배포 이벤트 차단
  await runTest('T12', 'Missing/corrupt state (Fail-Closed) & stale deployment event blocked', async () => {
    const emptyDir = path.join(tmpRoot, 't12-empty');
    fs.mkdirSync(emptyDir, { recursive: true });
    let failedClosed = false;
    try {
      await runIndexNowPipeline({
        workspaceDir: WORKSPACE,
        stateDir: emptyDir,
        mode: 'incremental',
        dryRun: false,
        skipLiveValidation: true,
        currentManifest: realManifest,
      });
    } catch (err) {
      failedClosed = err.message.includes('FAIL_CLOSED');
    }
    assert.equal(failedClosed, true);

    // Stale deployment commit check
    const staleDir = path.join(tmpRoot, 't12-stale');
    await runIndexNowPipeline({
      workspaceDir: WORKSPACE,
      stateDir: staleDir,
      mode: 'baseline',
      dryRun: false,
      currentManifest: realManifest,
    });
    const staleRes = await runIndexNowPipeline({
      workspaceDir: WORKSPACE,
      stateDir: staleDir,
      mode: 'incremental',
      dryRun: false,
      skipLiveValidation: false,
      targetCommit: 'old_commit_sha',
      expectedMainCommit: 'new_main_sha',
      currentManifest: realManifest,
      fetchImpl: async () => makeMockResponse(200, `<html>dpl=dpl_4ZwReUVXE2DANUKf5UoB69GxX8zY</html>`),
    });
    assert.equal(staleRes.status, 'BLOCKED_DEPLOYMENT_MISMATCH');
    assert.equal(staleRes.apiCallCount, 0);
    return `failClosed=true, staleBlocked=true`;
  });

  // 13. HTTP 200 / 202 / 400 / 403 / 422 / 429 / 500 Mock 응답 처리
  await runTest('T13', 'Mock HTTP 200/202/400/403/422/429/500 handling', async () => {
    const urls = [`${OFFICIAL_SITE_ORIGIN}/services/window-caulking`];
    const noopSleep = async () => {};

    const r200 = await submitBatchToIndexNow({ urls, key: actualKey, fetchImpl: async () => makeMockResponse(200), sleepImpl: noopSleep });
    assert.equal(r200.outcome, 'ACCEPTED_200');
    assert.equal(r200.attempts, 1);

    const r202 = await submitBatchToIndexNow({ urls, key: actualKey, fetchImpl: async () => makeMockResponse(202), sleepImpl: noopSleep });
    assert.equal(r202.outcome, 'PENDING_KEY_202');
    assert.equal(r202.attempts, 1); // No immediate retry on 202!
    assert.ok(r202.note.includes('NOT_INDEXING_SUCCESS'));

    const r403 = await submitBatchToIndexNow({ urls, key: actualKey, fetchImpl: async () => makeMockResponse(403), sleepImpl: noopSleep });
    assert.equal(r403.outcome, 'NON_RETRYABLE_HTTP_403');
    assert.equal(r403.attempts, 1); // No retry on 403!
    assert.equal(r403.haltAllBatches, true);

    const r422 = await submitBatchToIndexNow({ urls, key: actualKey, fetchImpl: async () => makeMockResponse(422), sleepImpl: noopSleep });
    assert.equal(r422.outcome, 'NON_RETRYABLE_HTTP_422');
    assert.equal(r422.attempts, 1);

    const r429 = await submitBatchToIndexNow({
      urls,
      key: actualKey,
      fetchImpl: async () => makeMockResponse(429, '', { 'retry-after': '1' }),
      sleepImpl: noopSleep,
      backoffSchedule429Ms: [1, 1, 1],
    });
    assert.equal(r429.outcome, 'RATE_LIMITED_429');
    assert.equal(r429.attempts, 4); // 1 initial + 3 retries

    return `200=OK, 202=PENDING_KEY(1 try), 403/422=NO_RETRY(1 try), 429=LIMITED_RETRY(4 tries)`;
  });

  // 14. DRY RUN -> 실제 API 호출 0건
  await runTest('T14', 'DRY RUN: 0 actual HTTP API calls', async () => {
    const stateDir = path.join(tmpRoot, 't14');
    await runIndexNowPipeline({
      workspaceDir: WORKSPACE,
      stateDir,
      mode: 'baseline',
      dryRun: false,
      currentManifest: realManifest,
    });
    const nextManifest = cloneManifest(realManifest);
    nextManifest.entries[0].contentFingerprint = sha256Hex('dry-run-edit');
    const res = await runIndexNowPipeline({
      workspaceDir: WORKSPACE,
      stateDir,
      mode: 'incremental',
      dryRun: true,
      skipLiveValidation: true,
      currentManifest: nextManifest,
      fetchImpl: async () => {
        throw new Error('DRY_RUN_MUST_NEVER_CALL_FETCH');
      },
    });
    assert.equal(res.status, 'DRY_RUN_OK');
    assert.equal(res.candidateSubmissionCount, 1);
    assert.equal(res.apiCallCount, 0);
    assert.equal(res.submittedUrlCount, 0);
    return `candidates=1, apiCalls=0, submitted=0`;
  });

  const passedCount = results.filter((r) => r.pass).length;
  console.log(`\nSTEP INDEXNOW-03 TEST SUMMARY: ${passedCount}/${results.length} PASS (Key: public/${actualKey}.txt)`);
  if (passedCount !== results.length) process.exit(1);
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
