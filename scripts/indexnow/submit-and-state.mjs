/**
 * Rainguard V2.1 IndexNow — Submission Client, Retry Policy & State Manager
 *
 * - Official Endpoint: https://searchadvisor.naver.com/indexnow (POST JSON)
 * - Batch size: 100 URLs/POST (project operational policy; official max is 10,000)
 * - Auto-discovers IndexNow Key from public/<32-hex>.txt (no redundant Secret needed)
 * - Write-Ahead pending preservation BEFORE API calls (zero lost events on interruption/failure)
 * - Permanent deduplication by eventKey in submission-history.jsonl (never resends identical event even >24h)
 * - Fail-Closed if baseline-manifest.json is missing/corrupted in incremental mode
 * - DRY RUN guarantees 0 actual HTTP API calls
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRainguardManifest, OFFICIAL_SITE_HOST } from './manifest-builder.mjs';
import {
  diffManifests,
  validateChangedEvents,
  verifyProductionDeployment,
} from './diff-and-validate.mjs';

export const NAVER_INDEXNOW_ENDPOINT = 'https://searchadvisor.naver.com/indexnow';
export const OPERATIONAL_BATCH_SIZE = 100;
export const DEFAULT_INTER_BATCH_DELAY_MS = 1000;
export const MAX_RETRIES_429_5XX = 3;
export const MAX_RETRIES_NETWORK = 2;

const KEY_FILE_REGEX = /^([0-9a-f]{32})\.txt$/;

/**
 * Discovers the Rainguard IndexNow key directly from public/<32-hex>.txt
 * (verifying file content matches filename stem) unless explicitly overridden.
 */
export function resolveIndexNowKey(workspaceDir = process.cwd(), explicitKey = null) {
  if (explicitKey) {
    if (!/^[a-zA-Z0-9-]{8,128}$/.test(explicitKey)) {
      throw new Error('INVALID_EXPLICIT_INDEXNOW_KEY');
    }
    return explicitKey;
  }
  const publicDir = path.join(workspaceDir, 'public');
  if (!fs.existsSync(publicDir)) {
    throw new Error('PUBLIC_DIR_NOT_FOUND');
  }
  const matches = [];
  for (const fname of fs.readdirSync(publicDir)) {
    const m = fname.match(KEY_FILE_REGEX);
    if (!m) continue;
    const keyCandidate = m[1];
    const content = fs.readFileSync(path.join(publicDir, fname), 'utf8').trim();
    if (content === keyCandidate) {
      matches.push(keyCandidate);
    }
  }
  if (matches.length !== 1) {
    throw new Error(`INDEXNOW_KEY_FILE_RESOLUTION_FAILED:found=${matches.length}`);
  }
  return matches[0];
}

export function loadStateFiles(stateDir) {
  const baselinePath = path.join(stateDir, 'baseline-manifest.json');
  const historyPath = path.join(stateDir, 'submission-history.jsonl');
  const pendingPath = path.join(stateDir, 'pending-submissions.json');

  let baseline = null;
  if (fs.existsSync(baselinePath)) {
    try {
      baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
    } catch (err) {
      throw new Error(`FAIL_CLOSED: CORRUPTED_BASELINE_MANIFEST:${err.message}`);
    }
  }

  const acceptedEventKeys = new Set();
  if (fs.existsSync(historyPath)) {
    const lines = fs.readFileSync(historyPath, 'utf8').split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      try {
        const rec = JSON.parse(line);
        if (
          (rec.outcome === 'ACCEPTED_200' || rec.outcome === 'PENDING_KEY_202') &&
          Array.isArray(rec.eventKeys)
        ) {
          for (const ek of rec.eventKeys) acceptedEventKeys.add(ek);
        }
      } catch {
        // Ignore malformed trailing line
      }
    }
  }

  let pending = [];
  if (fs.existsSync(pendingPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(pendingPath, 'utf8'));
      pending = Array.isArray(parsed.items) ? parsed.items : [];
    } catch {
      pending = [];
    }
  }

  return { baseline, acceptedEventKeys, pending, baselinePath, historyPath, pendingPath };
}

export function savePendingFile(pendingPath, items) {
  fs.mkdirSync(path.dirname(pendingPath), { recursive: true });
  fs.writeFileSync(
    pendingPath,
    JSON.stringify({ updatedAt: new Date().toISOString(), count: items.length, items }, null, 2),
    'utf8'
  );
}

export function appendHistoryRecord(historyPath, record) {
  fs.mkdirSync(path.dirname(historyPath), { recursive: true });
  fs.appendFileSync(historyPath, `${JSON.stringify(record)}\n`, 'utf8');
}

export function saveBaselineFile(baselinePath, manifest) {
  fs.mkdirSync(path.dirname(baselinePath), { recursive: true });
  fs.writeFileSync(baselinePath, JSON.stringify(manifest, null, 2), 'utf8');
}

export function chunkArray(arr, size = OPERATIONAL_BATCH_SIZE) {
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Submits a single batch (<=100 URLs) to IndexNow with official status code handling
 * and project operational limited backoff policy.
 */
export async function submitBatchToIndexNow({
  urls,
  key,
  host = OFFICIAL_SITE_HOST,
  endpoint = NAVER_INDEXNOW_ENDPOINT,
  fetchImpl = globalThis.fetch,
  sleepImpl = defaultSleep,
  backoffSchedule429Ms = [15000, 45000, 90000],
  backoffSchedule5xxMs = [5000, 15000, 45000],
  backoffScheduleNetMs = [5000, 15000],
  timeoutMs = 15000,
}) {
  const payload = JSON.stringify({ host, key, urlList: urls });
  let attempts = 0;

  while (true) {
    attempts += 1;
    let resp;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        resp = await fetchImpl(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: payload,
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      if (attempts <= MAX_RETRIES_NETWORK) {
        const waitMs = backoffScheduleNetMs[attempts - 1] ?? 5000;
        await sleepImpl(waitMs);
        continue;
      }
      return {
        httpStatus: null,
        outcome: 'UNCERTAIN_NETWORK_ERROR',
        retryable: true,
        haltAllBatches: false,
        attempts,
        error: err.message,
      };
    }

    const status = resp.status;

    if (status === 200) {
      return {
        httpStatus: 200,
        outcome: 'ACCEPTED_200',
        note: 'API_RECEIVED_NOT_INDEXING_GUARANTEE',
        retryable: false,
        haltAllBatches: false,
        attempts,
      };
    }

    if (status === 202) {
      // Official: URL received, key verification pending. NEVER treat as indexing success or retry immediately.
      return {
        httpStatus: 202,
        outcome: 'PENDING_KEY_202',
        note: 'KEY_VERIFICATION_PENDING_NOT_INDEXING_SUCCESS',
        retryable: false,
        haltAllBatches: false,
        attempts,
      };
    }

    if (status === 400 || status === 403 || status === 422) {
      // Non-retryable protocol/auth/schema error: halt immediately without retry
      return {
        httpStatus: status,
        outcome: `NON_RETRYABLE_HTTP_${status}`,
        retryable: false,
        haltAllBatches: status === 400 || status === 403,
        attempts,
      };
    }

    if (status === 429) {
      if (attempts <= MAX_RETRIES_429_5XX) {
        const retryAfterSec = Number(resp.headers?.get?.('retry-after'));
        const waitMs =
          Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? Math.min(retryAfterSec * 1000, 120000)
            : backoffSchedule429Ms[attempts - 1] ?? 15000;
        await sleepImpl(waitMs);
        continue;
      }
      return {
        httpStatus: 429,
        outcome: 'RATE_LIMITED_429',
        retryable: true,
        haltAllBatches: true,
        attempts,
      };
    }

    if (status >= 500) {
      if (attempts <= MAX_RETRIES_429_5XX) {
        const waitMs = backoffSchedule5xxMs[attempts - 1] ?? 5000;
        await sleepImpl(waitMs);
        continue;
      }
      return {
        httpStatus: status,
        outcome: `SERVER_ERROR_${status}`,
        retryable: true,
        haltAllBatches: false,
        attempts,
      };
    }

    return {
      httpStatus: status,
      outcome: `UNEXPECTED_HTTP_${status}`,
      retryable: false,
      haltAllBatches: false,
      attempts,
    };
  }
}

/**
 * End-to-end orchestrator supporting baseline / incremental / retry-pending + dryRun.
 */
export async function runIndexNowPipeline(options = {}) {
  const {
    workspaceDir = process.cwd(),
    stateDir,
    mode = 'incremental', // 'baseline' | 'incremental' | 'retry-pending'
    dryRun = true,
    allowLargeBatch = false,
    includeL3Global = false,
    skipLiveValidation = false,
    endpoint = NAVER_INDEXNOW_ENDPOINT,
    liveOrigin = 'https://sinbiroo.co.kr',
    targetCommit = null,
    expectedMainCommit = null,
    expectedDeploymentId = null,
    fetchImpl = globalThis.fetch,
    sleepImpl = defaultSleep,
    interBatchDelayMs = DEFAULT_INTER_BATCH_DELAY_MS,
    batchSize = OPERATIONAL_BATCH_SIZE,
    manifestOverrides = {},
    explicitKey = null,
    runId = `run-${Date.now()}`,
  } = options;

  if (!stateDir) throw new Error('STATE_DIR_REQUIRED');

  const key = resolveIndexNowKey(workspaceDir, explicitKey);
  const state = loadStateFiles(stateDir);

  // Build deterministic current manifest
  const currentManifest =
    options.currentManifest ??
    (await buildRainguardManifest({
      workspaceDir,
      sourceCommit: targetCommit ?? undefined,
      productionDeploymentId: expectedDeploymentId,
      overrides: manifestOverrides,
    }));

  // MODE 1: INITIAL BASELINE (strictly 0 API calls)
  if (mode === 'baseline') {
    if (!dryRun) {
      saveBaselineFile(state.baselinePath, currentManifest);
      savePendingFile(state.pendingPath, []);
    }
    return {
      mode: 'baseline',
      dryRun,
      status: 'OK',
      publicUrls: currentManifest.counts.publicUrls,
      activeRedirects: currentManifest.counts.activeRedirects,
      submittedUrlCount: 0,
      apiCallCount: 0,
      batchCount: 0,
      pendingCount: 0,
    };
  }

  // Fail-Closed if baseline is missing in incremental/retry-pending mode
  if (!state.baseline || !Array.isArray(state.baseline.entries)) {
    throw new Error('FAIL_CLOSED: baseline-manifest.json is missing; refusing to classify all URLs as NEW');
  }

  // Verify live production deployment alignment (unless explicitly skipped for offline unit test)
  let sitemapUrls = null;
  if (!skipLiveValidation) {
    const deployCheck = await verifyProductionDeployment({
      key,
      targetCommit: targetCommit ?? currentManifest.sourceCommit,
      expectedMainCommit: expectedMainCommit ?? currentManifest.sourceCommit,
      expectedDeploymentId,
      origin: liveOrigin,
      fetchImpl,
    });
    if (!deployCheck.ok) {
      return {
        mode,
        dryRun,
        status: 'BLOCKED_DEPLOYMENT_MISMATCH',
        reasons: deployCheck.reasons,
        submittedUrlCount: 0,
        apiCallCount: 0,
      };
    }
    sitemapUrls = deployCheck.sitemapUrls;
    if (deployCheck.liveDeploymentId) {
      currentManifest.productionDeploymentId = deployCheck.liveDeploymentId;
    }
  }

  // Diff baseline vs current
  const diffResult = diffManifests(state.baseline, currentManifest, {
    allowLargeBatch,
    includeL3Global,
  });

  // Merge prior pending events (re-evaluated against current state) + new diff events
  const candidateEvents = [];
  const seenEventKeys = new Set();

  const addCandidate = (ev) => {
    if (!ev.eventKey) return;
    if (state.acceptedEventKeys.has(ev.eventKey)) return; // Permanently deduplicated (>24h safe)
    if (seenEventKeys.has(ev.eventKey)) return;
    seenEventKeys.add(ev.eventKey);
    candidateEvents.push(ev);
  };

  if (mode === 'retry-pending' || state.pending.length > 0) {
    for (const p of state.pending) {
      if (p.retryable === false) continue;
      addCandidate({ ...p, eventType: p.originalEventType ?? p.eventType });
    }
  }

  if (mode === 'incremental') {
    for (const ev of diffResult.events.NEW) addCandidate(ev);
    for (const ev of diffResult.events.UPDATED) addCandidate(ev);
    for (const ev of diffResult.events.REDIRECTED) addCandidate(ev);
    for (const ev of diffResult.events.DELETED) addCandidate(ev);
    for (const ev of diffResult.redirectTargetNotifications) addCandidate(ev);
  }

  // Preserve Circuit-Breaker blocked existing UPDATED events in pending
  const nextPendingMap = new Map();
  for (const b of diffResult.blockedUpdatedEvents) {
    nextPendingMap.set(b.eventKey, {
      ...b,
      reason: 'CIRCUIT_BREAKER_BULK_UPDATE_BLOCKED',
      retryable: true,
    });
  }

  // Validate changed events against live server (only changed URLs!)
  let validatedEvents = candidateEvents;
  let failedValidationEvents = [];
  if (!skipLiveValidation && candidateEvents.length > 0) {
    const vRes = await validateChangedEvents(candidateEvents, {
      sitemapUrls,
      origin: liveOrigin,
      fetchImpl,
    });
    validatedEvents = vRes.passed;
    failedValidationEvents = vRes.failed;
    for (const f of failedValidationEvents) {
      nextPendingMap.set(f.eventKey, f);
    }
  }

  // Deduplicate URLs across events for submission (1 URL submitted at most once per run)
  const dedupedEvents = [];
  const seenUrls = new Set();
  for (const ev of validatedEvents) {
    if (seenUrls.has(ev.url)) continue;
    seenUrls.add(ev.url);
    dedupedEvents.push(ev);
  }

  const batches = chunkArray(dedupedEvents, batchSize);

  // DRY RUN: strictly 0 API calls and 0 state mutations
  if (dryRun) {
    return {
      mode,
      dryRun: true,
      status: 'DRY_RUN_OK',
      diffSummary: diffResult.summary,
      circuitBreakerTriggered: diffResult.circuitBreakerTriggered,
      failedValidationCount: failedValidationEvents.length,
      candidateSubmissionCount: dedupedEvents.length,
      batchCount: batches.length,
      batchSizes: batches.map((b) => b.length),
      submittedUrlCount: 0,
      apiCallCount: 0,
      pendingCount: nextPendingMap.size,
    };
  }

  // WRITE-AHEAD SAFETY (§04-C): persist all unsubmitted events to pending BEFORE calling IndexNow API
  for (const ev of dedupedEvents) {
    nextPendingMap.set(ev.eventKey, { ...ev, status: 'IN_FLIGHT', retryable: true });
  }
  savePendingFile(state.pendingPath, [...nextPendingMap.values()]);

  // Submit batches sequentially
  let apiCallCount = 0;
  let submittedUrlCount = 0;
  const batchResults = [];

  for (let i = 0; i < batches.length; i++) {
    const batch = batches[i];
    const urls = batch.map((e) => e.url);
    const eventKeys = batch.map((e) => e.eventKey);
    const eventTypes = [...new Set(batch.map((e) => e.eventType))];

    const res = await submitBatchToIndexNow({
      urls,
      key,
      host: OFFICIAL_SITE_HOST,
      endpoint,
      fetchImpl,
      sleepImpl,
      backoffSchedule429Ms: options.backoffSchedule429Ms,
      backoffSchedule5xxMs: options.backoffSchedule5xxMs,
      backoffScheduleNetMs: options.backoffScheduleNetMs,
    });
    apiCallCount += res.attempts;
    batchResults.push({ batchIndex: i, size: urls.length, ...res });

    appendHistoryRecord(state.historyPath, {
      runId,
      timestamp: new Date().toISOString(),
      commitSha: currentManifest.sourceCommit,
      deploymentId: currentManifest.productionDeploymentId,
      batchIndex: i,
      urlCount: urls.length,
      urls,
      eventKeys,
      eventTypes,
      httpStatus: res.httpStatus,
      outcome: res.outcome,
      note: res.note ?? null,
    });

    if (res.outcome === 'ACCEPTED_200' || res.outcome === 'PENDING_KEY_202') {
      submittedUrlCount += urls.length;
      for (const ek of eventKeys) nextPendingMap.delete(ek);
    } else {
      // Keep failed batch events in pending with exact outcome
      for (const ev of batch) {
        nextPendingMap.set(ev.eventKey, {
          ...ev,
          lastOutcome: res.outcome,
          lastHttpStatus: res.httpStatus,
          retryable: res.retryable,
        });
      }
      if (res.haltAllBatches) break;
    }

    if (i < batches.length - 1 && interBatchDelayMs > 0) {
      await sleepImpl(interBatchDelayMs);
    }
  }

  // Persist updated pending queue & update baseline to current live production state
  savePendingFile(state.pendingPath, [...nextPendingMap.values()]);
  saveBaselineFile(state.baselinePath, currentManifest);

  return {
    mode,
    dryRun: false,
    status: nextPendingMap.size === 0 ? 'COMPLETED' : 'COMPLETED_WITH_PENDING',
    diffSummary: diffResult.summary,
    circuitBreakerTriggered: diffResult.circuitBreakerTriggered,
    failedValidationCount: failedValidationEvents.length,
    submittedUrlCount,
    apiCallCount,
    batchCount: batches.length,
    batchResults,
    pendingCount: nextPendingMap.size,
  };
}

// CLI entrypoint
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
) {
  const args = new Map();
  for (const a of process.argv.slice(2)) {
    const [k, v] = a.replace(/^--/, '').split('=');
    args.set(k, v ?? 'true');
  }
  const mode = args.get('mode') ?? 'incremental';
  const dryRun = args.get('dry-run') !== 'false' && process.env.INDEXNOW_DRY_RUN !== 'false';
  const stateDir = args.get('state-dir') ?? path.join(process.cwd(), '.indexnow-state-local');
  const allowLargeBatch = args.get('allow-large-batch') === 'true';
  const includeL3Global = args.get('include-l3-global') === 'true';
  const skipLiveValidation = args.get('skip-live-validation') === 'true';

  const result = await runIndexNowPipeline({
    stateDir,
    mode,
    dryRun,
    allowLargeBatch,
    includeL3Global,
    skipLiveValidation,
    targetCommit: process.env.TARGET_COMMIT || null,
    expectedMainCommit: process.env.EXPECTED_MAIN_COMMIT || null,
    expectedDeploymentId: process.env.EXPECTED_DEPLOYMENT_ID || null,
    explicitKey: process.env.RAINGUARD_INDEXNOW_KEY || null,
  });

  console.log(JSON.stringify(result, null, 2));
  if (result.status === 'BLOCKED_DEPLOYMENT_MISMATCH') process.exit(1);
}
