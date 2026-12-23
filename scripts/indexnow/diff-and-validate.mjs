/**
 * Rainguard V2.1 IndexNow — 7-State Diff Engine, Circuit Breaker & Live URL Validator
 *
 * Overrides applied from STEP INDEXNOW-03 §04:
 * - Approved NEW URLs are NEVER blocked by the 300-URL Circuit Breaker (500/1,000+ NEW URLs auto-batch at 100/POST).
 * - Circuit Breaker (default 300) applies ONLY to abnormal bulk UPDATED of existing URLs unless allowLargeBatch=true.
 * - Blocked / unsubmitted events are preserved for pending-submissions.json.
 * - Event identity (eventKey) captures transition prevFingerprint -> currFingerprint + redirectTarget:
 *     * Same event is NEVER resent even after >24h.
 *     * Content change A -> B -> A generates a new eventKey (B->A != A->B), so restorations are detected.
 *     * REDIRECTED eventKey includes actual redirectTarget.
 * - DELETED requires BOTH explicit removal/RETIRE in source AND live HTTP 404/410 (never 5xx/timeout/200).
 * - Production deployment version verification validates commit alignment + live domain reflection (never dpl-change alone).
 */

import { OFFICIAL_SITE_HOST, OFFICIAL_SITE_ORIGIN, sha256Hex } from './manifest-builder.mjs';

export const DEFAULT_BULK_UPDATE_CIRCUIT_BREAKER = 300;
export const DEFAULT_HTTP_CONCURRENCY = 5;
export const DEFAULT_HTTP_TIMEOUT_MS = 10000;

export const L3_REPRESENTATIVE_HUB_URLS = new Set([
  OFFICIAL_SITE_ORIGIN,
  `${OFFICIAL_SITE_ORIGIN}/services`,
  `${OFFICIAL_SITE_ORIGIN}/portfolio`,
  `${OFFICIAL_SITE_ORIGIN}/services/window-caulking`,
  `${OFFICIAL_SITE_ORIGIN}/services/rooftop-waterproofing`,
  `${OFFICIAL_SITE_ORIGIN}/services/exterior-wall-waterproofing`,
  `${OFFICIAL_SITE_ORIGIN}/services/building-waterproofing`,
  `${OFFICIAL_SITE_ORIGIN}/services/roof-waterproofing`,
  `${OFFICIAL_SITE_ORIGIN}/services/exterior-painting`,
]);

/**
 * Computes a deterministic transition event key.
 * - Distinguishes A->B from B->A (content restoration).
 * - Includes redirectTarget for REDIRECTED events.
 */
export function computeEventKey({ url, eventType, prevFingerprint = 'NONE', currFingerprint = 'NONE', redirectTarget = '' }) {
  return sha256Hex(`${url}|${eventType}|${prevFingerprint}->${currFingerprint}|${redirectTarget}`);
}

/**
 * Compares baselineManifest (previous confirmed live production state) against currentManifest.
 * Returns categorized 7-state events + Circuit Breaker decisions.
 */
export function diffManifests(baselineManifest, currentManifest, options = {}) {
  const {
    allowLargeBatch = false,
    includeL3Global = false,
    bulkUpdateCircuitBreaker = DEFAULT_BULK_UPDATE_CIRCUIT_BREAKER,
    explicitlyRetiredUrls = new Set(),
    excludedCandidates = [],
  } = options;

  if (!baselineManifest || !Array.isArray(baselineManifest.entries)) {
    throw new Error('FAIL_CLOSED: baseline-manifest.json is missing or corrupted');
  }
  if (!currentManifest || !Array.isArray(currentManifest.entries)) {
    throw new Error('FAIL_CLOSED: current manifest is invalid');
  }

  const prevEntries = new Map(baselineManifest.entries.map((e) => [e.url, e]));
  const currEntries = new Map(currentManifest.entries.map((e) => [e.url, e]));
  const prevRedirects = baselineManifest.activeRedirects ?? {};
  const currRedirects = currentManifest.activeRedirects ?? {};

  const globalL3Changed =
    Boolean(baselineManifest.globalContentHash) &&
    Boolean(currentManifest.globalContentHash) &&
    baselineManifest.globalContentHash !== currentManifest.globalContentHash;

  const events = {
    NEW: [],
    UPDATED: [],
    REDIRECTED: [],
    DELETED: [],
    UNCHANGED: [],
    EXCLUDED: [],
    FAILED_VALIDATION: [],
  };

  // Record any explicitly excluded candidates (HOLD, REVIEW, Preview, Draft)
  for (const ex of excludedCandidates) {
    events.EXCLUDED.push({
      url: ex.url,
      eventType: 'EXCLUDED',
      reason: ex.reason ?? 'UNPUBLISHED_OR_PREVIEW',
    });
  }

  // 1. Inspect current public URLs -> NEW / UPDATED / UNCHANGED / EXCLUDED
  for (const [url, curr] of currEntries.entries()) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      events.EXCLUDED.push({ url, eventType: 'EXCLUDED', reason: 'INVALID_URL' });
      continue;
    }
    if (parsed.protocol !== 'https:' || parsed.hostname !== OFFICIAL_SITE_HOST) {
      events.EXCLUDED.push({ url, eventType: 'EXCLUDED', reason: 'NON_OFFICIAL_HOST_OR_PREVIEW' });
      continue;
    }
    if (!curr.indexability) {
      events.EXCLUDED.push({ url, eventType: 'EXCLUDED', reason: 'NOT_INDEXABLE' });
      continue;
    }

    const prev = prevEntries.get(url);
    if (!prev) {
      const eventKey = computeEventKey({
        url,
        eventType: 'NEW',
        prevFingerprint: 'NONE',
        currFingerprint: curr.contentFingerprint,
      });
      events.NEW.push({
        url,
        canonical: curr.canonical,
        pageId: curr.pageId,
        pageType: curr.pageType,
        serviceId: curr.serviceId,
        sitemapEligibility: curr.sitemapEligibility,
        eventType: 'NEW',
        prevFingerprint: 'NONE',
        currFingerprint: curr.contentFingerprint,
        eventKey,
      });
      continue;
    }

    const l1l2Changed = prev.contentFingerprint !== curr.contentFingerprint;
    const l3Applies =
      globalL3Changed && (includeL3Global || L3_REPRESENTATIVE_HUB_URLS.has(url));

    if (l1l2Changed || l3Applies) {
      const effectiveCurrFp = l3Applies
        ? sha256Hex(`${curr.contentFingerprint}|L3:${currentManifest.globalContentHash}`)
        : curr.contentFingerprint;
      const effectivePrevFp = l3Applies
        ? sha256Hex(`${prev.contentFingerprint}|L3:${baselineManifest.globalContentHash}`)
        : prev.contentFingerprint;
      const eventKey = computeEventKey({
        url,
        eventType: 'UPDATED',
        prevFingerprint: effectivePrevFp,
        currFingerprint: effectiveCurrFp,
      });
      events.UPDATED.push({
        url,
        canonical: curr.canonical,
        pageId: curr.pageId,
        pageType: curr.pageType,
        serviceId: curr.serviceId,
        sitemapEligibility: curr.sitemapEligibility,
        eventType: 'UPDATED',
        changeScope: l1l2Changed ? (prev.l1Fingerprint !== curr.l1Fingerprint ? 'L1' : 'L2') : 'L3',
        prevFingerprint: effectivePrevFp,
        currFingerprint: effectiveCurrFp,
        eventKey,
      });
    } else {
      events.UNCHANGED.push({ url, pageId: curr.pageId, eventType: 'UNCHANGED' });
    }
  }

  // 2. Inspect previous public URLs no longer in current public entries -> REDIRECTED or DELETED
  for (const [url, prev] of prevEntries.entries()) {
    if (currEntries.has(url)) continue;

    if (currRedirects[url]) {
      const targetUrl = currRedirects[url].targetUrl ?? '';
      const eventKey = computeEventKey({
        url,
        eventType: 'REDIRECTED',
        prevFingerprint: prev.contentFingerprint,
        currFingerprint: `REDIRECT:${targetUrl}`,
        redirectTarget: targetUrl,
      });
      events.REDIRECTED.push({
        url,
        pageId: prev.pageId,
        eventType: 'REDIRECTED',
        redirectTarget: targetUrl,
        eventKey,
      });
    } else {
      // Explicit removal from source registry -> candidate for DELETED (must still pass live 404/410 check!)
      const eventKey = computeEventKey({
        url,
        eventType: 'DELETED',
        prevFingerprint: prev.contentFingerprint,
        currFingerprint: 'DELETED',
      });
      events.DELETED.push({
        url,
        pageId: prev.pageId,
        eventType: 'DELETED',
        explicitlyRetired: explicitlyRetiredUrls.size === 0 || explicitlyRetiredUrls.has(url),
        eventKey,
      });
    }
  }

  // 3. Inspect existing activeRedirects whose destination changed -> REDIRECTED
  for (const [legacyUrl, currRedir] of Object.entries(currRedirects)) {
    const prevRedir = prevRedirects[legacyUrl];
    if (!prevRedir) {
      // Newly added active 301 whose source wasn't in prevEntries (e.g. legacy path)
      if (!prevEntries.has(legacyUrl)) {
        const targetUrl = currRedir.targetUrl ?? '';
        const eventKey = computeEventKey({
          url: legacyUrl,
          eventType: 'REDIRECTED',
          prevFingerprint: 'NONE',
          currFingerprint: `REDIRECT:${targetUrl}`,
          redirectTarget: targetUrl,
        });
        events.REDIRECTED.push({
          url: legacyUrl,
          pageId: `redirect:${legacyUrl}`,
          eventType: 'REDIRECTED',
          redirectTarget: targetUrl,
          eventKey,
        });
      }
      continue;
    }
    if ((prevRedir.targetUrl ?? '') !== (currRedir.targetUrl ?? '')) {
      const targetUrl = currRedir.targetUrl ?? '';
      const eventKey = computeEventKey({
        url: legacyUrl,
        eventType: 'REDIRECTED',
        prevFingerprint: `REDIRECT:${prevRedir.targetUrl ?? ''}`,
        currFingerprint: `REDIRECT:${targetUrl}`,
        redirectTarget: targetUrl,
      });
      events.REDIRECTED.push({
        url: legacyUrl,
        pageId: `redirect:${legacyUrl}`,
        eventType: 'REDIRECTED',
        redirectTarget: targetUrl,
        eventKey,
      });
    }
  }

  // 4. Circuit Breaker: applies ONLY to abnormal bulk UPDATED of existing URLs (NEVER blocks approved NEW URLs!)
  let circuitBreakerTriggered = false;
  let blockedUpdatedEvents = [];
  if (!allowLargeBatch && events.UPDATED.length > bulkUpdateCircuitBreaker) {
    circuitBreakerTriggered = true;
    blockedUpdatedEvents = [...events.UPDATED];
    events.UPDATED = [];
  }

  // 5. Deduplicate REDIRECTED targets if already present in NEW or UPDATED
  const alreadySubmittingUrls = new Set([
    ...events.NEW.map((e) => e.url),
    ...events.UPDATED.map((e) => e.url),
  ]);
  const redirectTargetNotifications = [];
  for (const r of events.REDIRECTED) {
    if (r.redirectTarget && !alreadySubmittingUrls.has(r.redirectTarget) && currEntries.has(r.redirectTarget)) {
      alreadySubmittingUrls.add(r.redirectTarget);
      const targetEntry = currEntries.get(r.redirectTarget);
      redirectTargetNotifications.push({
        url: r.redirectTarget,
        canonical: targetEntry.canonical,
        pageId: targetEntry.pageId,
        pageType: targetEntry.pageType,
        sitemapEligibility: targetEntry.sitemapEligibility,
        eventType: 'UPDATED',
        changeScope: 'REDIRECT_TARGET',
        prevFingerprint: 'REDIRECT_TARGET',
        currFingerprint: targetEntry.contentFingerprint,
        eventKey: computeEventKey({
          url: r.redirectTarget,
          eventType: 'UPDATED',
          prevFingerprint: 'REDIRECT_TARGET',
          currFingerprint: targetEntry.contentFingerprint,
        }),
      });
    }
  }

  return {
    events,
    redirectTargetNotifications,
    globalL3Changed,
    circuitBreakerTriggered,
    blockedUpdatedEvents,
    summary: {
      newCount: events.NEW.length,
      updatedCount: events.UPDATED.length,
      redirectedCount: events.REDIRECTED.length,
      deletedCount: events.DELETED.length,
      unchangedCount: events.UNCHANGED.length,
      excludedCount: events.EXCLUDED.length,
      blockedUpdatedCount: blockedUpdatedEvents.length,
    },
  };
}

async function fetchWithTimeout(fetchImpl, url, init = {}, timeoutMs = DEFAULT_HTTP_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

/**
 * Verifies Production deployment alignment BEFORE any IndexNow submission (§04-B).
 * Never relies on a bare dpl-change alone:
 * - Verifies targetCommit === expectedMainCommit (blocks stale deployment events).
 * - Verifies live root URL HTTP 200 & extracts live Vercel deployment ID (`dpl=...`).
 * - Verifies live key file HTTP 200 & exact key match.
 * - Verifies live sitemap.xml HTTP 200 & extracts <loc> set (single fetch per run).
 */
export async function verifyProductionDeployment({
  key,
  targetCommit,
  expectedMainCommit,
  expectedDeploymentId = null,
  origin = OFFICIAL_SITE_ORIGIN,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_HTTP_TIMEOUT_MS,
}) {
  const reasons = [];

  if (targetCommit && expectedMainCommit && targetCommit !== expectedMainCommit) {
    reasons.push(`STALE_DEPLOYMENT_COMMIT:${targetCommit}!=${expectedMainCommit}`);
  }

  let liveDeploymentId = null;
  let sitemapUrls = new Set();

  // 1. Live homepage check + dpl extraction
  try {
    const homeResp = await fetchWithTimeout(fetchImpl, `${origin}/`, { redirect: 'manual' }, timeoutMs);
    if (homeResp.status !== 200) {
      reasons.push(`LIVE_HOME_HTTP_${homeResp.status}`);
    } else {
      const html = await homeResp.text();
      const dplMatch = html.match(/dpl=(dpl_[A-Za-z0-9]+)/);
      liveDeploymentId = dplMatch ? dplMatch[1] : null;
      if (expectedDeploymentId && liveDeploymentId && liveDeploymentId !== expectedDeploymentId) {
        reasons.push(`DEPLOYMENT_ID_MISMATCH:${liveDeploymentId}!=${expectedDeploymentId}`);
      }
    }
  } catch (err) {
    reasons.push(`LIVE_HOME_ERROR:${err.message}`);
  }

  // 2. Live key file HTTP 200 & body === key check
  try {
    const keyResp = await fetchWithTimeout(fetchImpl, `${origin}/${key}.txt`, { redirect: 'manual' }, timeoutMs);
    if (keyResp.status !== 200) {
      reasons.push(`KEY_FILE_HTTP_${keyResp.status}`);
    } else {
      const body = (await keyResp.text()).trim();
      if (body !== key) {
        reasons.push('KEY_FILE_CONTENT_MISMATCH');
      }
    }
  } catch (err) {
    reasons.push(`KEY_FILE_ERROR:${err.message}`);
  }

  // 3. Single sitemap.xml fetch per run
  try {
    const smResp = await fetchWithTimeout(fetchImpl, `${origin}/sitemap.xml`, { redirect: 'manual' }, timeoutMs);
    if (smResp.status !== 200) {
      reasons.push(`SITEMAP_HTTP_${smResp.status}`);
    } else {
      const xml = await smResp.text();
      const matches = xml.matchAll(/<loc>([^<]+)<\/loc>/g);
      for (const m of matches) sitemapUrls.add(m[1].trim());
      if (sitemapUrls.size === 0) reasons.push('SITEMAP_EMPTY');
    }
  } catch (err) {
    reasons.push(`SITEMAP_ERROR:${err.message}`);
  }

  return {
    ok: reasons.length === 0,
    reasons,
    liveDeploymentId,
    sitemapUrls,
  };
}

/**
 * Validates ONLY actual changed events against the live server with bounded concurrency.
 */
export async function validateChangedEvents(
  candidateEvents,
  {
    sitemapUrls = null,
    origin = OFFICIAL_SITE_ORIGIN,
    fetchImpl = globalThis.fetch,
    concurrency = DEFAULT_HTTP_CONCURRENCY,
    timeoutMs = DEFAULT_HTTP_TIMEOUT_MS,
  } = {}
) {
  const passed = [];
  const failed = [];

  await runWithConcurrency(candidateEvents, concurrency, async (ev) => {
    const fail = (reason, retryable = true) => {
      failed.push({ ...ev, eventType: 'FAILED_VALIDATION', originalEventType: ev.eventType, validationError: reason, retryable });
    };

    let parsed;
    try {
      parsed = new URL(ev.url);
    } catch {
      return fail('INVALID_URL', false);
    }
    if (parsed.protocol !== 'https:' || parsed.hostname !== OFFICIAL_SITE_HOST) {
      return fail('NON_OFFICIAL_HOST', false);
    }

    const fetchUrl = origin === OFFICIAL_SITE_ORIGIN ? ev.url : ev.url.replace(OFFICIAL_SITE_ORIGIN, origin);

    if (ev.eventType === 'NEW' || ev.eventType === 'UPDATED') {
      if (ev.sitemapEligibility && sitemapUrls && sitemapUrls.size > 0 && !sitemapUrls.has(ev.url)) {
        return fail('MISSING_FROM_LIVE_SITEMAP', true);
      }
      try {
        const resp = await fetchWithTimeout(fetchImpl, fetchUrl, { redirect: 'manual' }, timeoutMs);
        if (resp.status !== 200) return fail(`HTTP_${resp.status}`, resp.status >= 500 || resp.status === 429);
        const xRobots = (resp.headers.get('x-robots-tag') || '').toLowerCase();
        if (xRobots.includes('noindex')) return fail('X_ROBOTS_NOINDEX', false);
        const html = await resp.text();
        if (!html || !html.toLowerCase().includes('<html')) return fail('INVALID_HTML', true);
        if (/<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(html)) {
          return fail('META_ROBOTS_NOINDEX', false);
        }
        const canonMatch = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i);
        if (canonMatch) {
          const liveCanonical = canonMatch[1].replace(/\/$/, '');
          const expectedCanonical = (ev.canonical || ev.url).replace(/\/$/, '');
          if (liveCanonical !== expectedCanonical) {
            return fail(`CANONICAL_MISMATCH:${liveCanonical}`, false);
          }
        }
        passed.push(ev);
      } catch (err) {
        return fail(`NETWORK_ERROR:${err.message}`, true);
      }
      return;
    }

    if (ev.eventType === 'REDIRECTED') {
      try {
        const resp = await fetchWithTimeout(fetchImpl, fetchUrl, { redirect: 'manual' }, timeoutMs);
        if (resp.status !== 301 && resp.status !== 308) {
          return fail(`EXPECTED_301_308_GOT_${resp.status}`, resp.status >= 500);
        }
        const location = resp.headers.get('location') || '';
        const resolvedLoc = new URL(location, OFFICIAL_SITE_ORIGIN).toString();
        if (ev.redirectTarget && resolvedLoc !== ev.redirectTarget) {
          return fail(`LOCATION_MISMATCH:${resolvedLoc}`, false);
        }
        if (resolvedLoc === ev.url) return fail('REDIRECT_LOOP', false);
        // Verify redirect target returns 200 (no chain)
        const targetFetchUrl = origin === OFFICIAL_SITE_ORIGIN ? resolvedLoc : resolvedLoc.replace(OFFICIAL_SITE_ORIGIN, origin);
        const targetResp = await fetchWithTimeout(fetchImpl, targetFetchUrl, { redirect: 'manual' }, timeoutMs);
        if (targetResp.status !== 200) {
          return fail(`TARGET_NOT_200:${targetResp.status}`, targetResp.status >= 500);
        }
        passed.push(ev);
      } catch (err) {
        return fail(`REDIRECT_CHECK_ERROR:${err.message}`, true);
      }
      return;
    }

    if (ev.eventType === 'DELETED') {
      if (ev.explicitlyRetired === false) {
        return fail('NOT_EXPLICITLY_RETIRED', false);
      }
      try {
        const resp = await fetchWithTimeout(fetchImpl, fetchUrl, { redirect: 'manual' }, timeoutMs);
        // Strictly require 404 or 410; NEVER classify 5xx or 200 as DELETED!
        if (resp.status === 404 || resp.status === 410) {
          passed.push(ev);
        } else if (resp.status >= 500) {
          return fail(`TRANSIENT_5XX_NOT_DELETED:${resp.status}`, true);
        } else {
          return fail(`EXPECTED_404_410_GOT_${resp.status}`, false);
        }
      } catch (err) {
        return fail(`DELETE_CHECK_NETWORK_ERROR:${err.message}`, true);
      }
    }
  });

  return { passed, failed };
}
