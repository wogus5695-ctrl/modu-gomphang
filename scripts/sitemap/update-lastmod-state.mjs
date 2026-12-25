/**
 * Rainguard V2 — Persistent Sitemap Lastmod State CLI (STEP SM-03)
 *
 * Modes:
 *   --bootstrap                 Explicit initial baseline state creation (refuses overwrite unless --force-bootstrap)
 *   --write                     Incremental update for changed/new URLs and changed child XML hashes
 *   --check                     Strict read-only integrity & drift verification (exit 1 on any mismatch)
 *   --migrate-fp-only           Explicit fingerprint version migration preserving all existing lastmod dates
 *   --touch-url=<url>           Explicit single-URL lastmod update for JSX/JSON-LD edits not covered by L1/L2 hashes
 *                               (requires --changed-at=YYYY-MM-DD and --reason=<text>; optional --dry-run)
 *
 * Optional flags:
 *   --date=YYYY-MM-DD           Explicit KST change date for --write (never allows future date or regression)
 *   --set-sitemap-lastmod=YYYY-MM-DD  Initial release date for child sitemap XMLs currently null (or single --sitemap-group=<id>)
 *   --sitemap-group=<id>        Restrict --set-sitemap-lastmod to one explicit child sitemap group
 *   --state-path=<path>         Custom state file path (for isolated testing)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FINGERPRINT_VERSION,
  computeSitemapSnapshot,
  shortHash,
} from './fingerprint.mjs';

export const DEFAULT_STATE_REL_PATH = 'src/data/v2/sitemap-lastmod-state.json';

export function getTodayKstYmd(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Deterministic 1-line-per-URL JSON serialization so editing 1 page produces a minimal 2-line Git diff.
 * Contains zero volatile timestamps (e.g. generatedAt).
 */
export function serializeStateDeterministic(state) {
  const lines = [
    '{',
    `  "schemaVersion": ${JSON.stringify(state.schemaVersion)},`,
    `  "fingerprintVersion": ${JSON.stringify(state.fingerprintVersion)},`,
    '  "sitemaps": {',
  ];

  const smKeys = Object.keys(state.sitemaps);
  smKeys.forEach((k, idx) => {
    const comma = idx < smKeys.length - 1 ? ',' : '';
    lines.push(`    ${JSON.stringify(k)}: ${JSON.stringify(state.sitemaps[k])}${comma}`);
  });

  lines.push('  },');
  lines.push('  "urls": {');

  const urlKeys = Object.keys(state.urls).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  urlKeys.forEach((u, idx) => {
    const comma = idx < urlKeys.length - 1 ? ',' : '';
    lines.push(`    ${JSON.stringify(u)}: ${JSON.stringify(state.urls[u])}${comma}`);
  });

  lines.push('  }');
  lines.push('}');
  return `${lines.join('\n')}\n`;
}

/**
 * Verified initial baseline date resolver (STEP SM-02 / SM-03 audited Git history):
 * - 2026-12-22: V2 Phase 1 (f717411), S01 regional (33a9a55), S02/S03/S04/S06 regional (eb7e76e),
 *               and GlobalPortfolioSection unification (57c4de0) on /, /services, /services/[slug],
 *               /areas/**, and all 3,037 V2 regional pages.
 * - 2026-04-24: Portfolio detail 3 pages (664aa33 rebranding final content edit; post.date is construction/publish date).
 * - null (BASELINE_UNVERIFIED): V1 /?k= 855 URLs & /portfolio index (individual content edit date unverified).
 * - Child sitemap XML lastmod: initialized to null (Safeguard 02: never auto-inherited from max page lastmod).
 */
export function resolveBootstrapUrlLastmod(loc, group, baseUrl) {
  const rest = loc.slice(baseUrl.length);
  if (group === 'legacy') {
    return { lm: null, src: 'BASELINE_UNVERIFIED' };
  }
  if (group === 'portfolio') {
    return { lm: '2026-04-24', src: 'GIT_CONTENT_HISTORY' };
  }
  if (group === 'pages') {
    if (rest === '/portfolio') {
      return { lm: null, src: 'BASELINE_UNVERIFIED' };
    }
    return { lm: '2026-12-22', src: 'GIT_CONTENT_HISTORY' };
  }
  if (group === 'areas') {
    return { lm: '2026-12-22', src: 'GIT_CONTENT_HISTORY' };
  }
  // All 5 V2 regional service groups (window-caulking, rooftop, exterior-wall, building, exterior-painting)
  return { lm: '2026-12-22', src: 'GIT_CONTENT_HISTORY' };
}

function computeChildXmlHashes(coreMod, rawEntries, urlRecordsMap, options) {
  const tempState = {
    schemaVersion: coreMod.SITEMAP_STATE_SCHEMA_VERSION,
    fingerprintVersion: options.fingerprintVersion ?? FINGERPRINT_VERSION,
    sitemaps: {},
    urls: urlRecordsMap,
  };

  const partitioned = coreMod.buildPartitionedSitemaps(rawEntries, {
    baseUrl: coreMod.OFFICIAL_SITEMAP_ORIGIN,
    state: tempState,
    strict: true,
    approvedServiceSlugs: options.approvedServiceSlugs,
    approvedPortfolioIds: options.approvedPortfolioIds,
    forbiddenUrls: options.forbiddenUrls,
  });

  const hashes = {};
  for (const cfg of coreMod.SITEMAP_GROUP_ORDER) {
    const entries = partitioned.groups[cfg.id];
    const xml = coreMod.renderChildSitemapXmlFromEntries(entries, { isPreview: false });
    hashes[cfg.id] = {
      path: cfg.path,
      xmlHash: shortHash(xml),
      urlCount: entries.length,
    };
  }
  return { partitioned, hashes };
}

export async function runBootstrapState(options = {}) {
  const workspaceDir = options.workspaceDir ?? process.cwd();
  const statePath = options.statePath ?? path.join(workspaceDir, DEFAULT_STATE_REL_PATH);
  const dryRun = options.dryRun ?? false;
  const force = options.force ?? false;

  if (!dryRun && !force && fs.existsSync(statePath)) {
    throw new Error(
      `Refusing to overwrite existing state file at ${statePath}. Use --write for incremental updates or --force-bootstrap explicitly.`
    );
  }

  const snapshot = await computeSitemapSnapshot({
    workspaceDir,
    overrides: options.overrides,
  });
  const { coreMod } = snapshot;

  const urls = {};
  for (const entry of snapshot.partition.allEntries) {
    const fp = snapshot.fingerprintsByUrl[entry.loc];
    const { lm, src } = resolveBootstrapUrlLastmod(
      entry.loc,
      entry.group,
      coreMod.OFFICIAL_SITEMAP_ORIGIN
    );
    urls[entry.loc] = {
      g: fp.g,
      l1: fp.l1,
      l2: fp.l2,
      lm,
      src,
    };
  }

  const { hashes } = computeChildXmlHashes(coreMod, snapshot.rawEntries, urls, {
    approvedServiceSlugs: snapshot.approvedServiceSlugs,
    approvedPortfolioIds: snapshot.approvedPortfolioIds,
    forbiddenUrls: snapshot.activeRedirects.enabled ? snapshot.activeRedirects.urls : undefined,
  });

  // Safeguard 02: Child sitemap XML lastmod is NOT auto-inherited from max page lastmod.
  // Initialized to null until explicit production release date or subsequent XML hash change.
  const explicitSitemapDate = options.setSitemapLastmod ?? null;
  if (explicitSitemapDate && !coreMod.isValidIsoDateYmd(explicitSitemapDate)) {
    throw new Error(`Invalid --set-sitemap-lastmod date: ${explicitSitemapDate}`);
  }

  const sitemaps = {};
  for (const cfg of coreMod.SITEMAP_GROUP_ORDER) {
    const h = hashes[cfg.id];
    sitemaps[cfg.id] = {
      path: h.path,
      xmlHash: h.xmlHash,
      urlCount: h.urlCount,
      lastmod: explicitSitemapDate,
      lastmodSource: explicitSitemapDate ? 'EXPLICIT_RELEASE' : 'BASELINE_UNVERIFIED',
    };
  }

  const state = {
    schemaVersion: coreMod.SITEMAP_STATE_SCHEMA_VERSION,
    fingerprintVersion: FINGERPRINT_VERSION,
    sitemaps,
    urls,
  };

  const jsonText = serializeStateDeterministic(state);
  if (!dryRun) {
    fs.mkdirSync(path.dirname(statePath), { recursive: true });
    fs.writeFileSync(statePath, jsonText, 'utf8');
  }

  return { state, jsonText, snapshot };
}

export async function runWriteState(options = {}) {
  const workspaceDir = options.workspaceDir ?? process.cwd();
  const statePath = options.statePath ?? path.join(workspaceDir, DEFAULT_STATE_REL_PATH);
  const dryRun = options.dryRun ?? false;
  const todayKst = getTodayKstYmd(options.now ?? new Date());
  const changeDate = options.date ?? todayKst;

  const snapshot = await computeSitemapSnapshot({
    workspaceDir,
    overrides: options.overrides,
  });
  const { coreMod } = snapshot;

  if (!coreMod.isValidIsoDateYmd(changeDate)) {
    throw new Error(`Invalid change date (expected YYYY-MM-DD): ${changeDate}`);
  }
  if (changeDate > todayKst) {
    throw new Error(`Future date rejected: ${changeDate} > today(${todayKst})`);
  }

  let prevState = options.prevState;
  if (!prevState) {
    if (!fs.existsSync(statePath)) {
      throw new Error(`State file missing at ${statePath}. Run --bootstrap explicitly first.`);
    }
    prevState = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  }
  if (!coreMod.isValidSitemapState(prevState)) {
    throw new Error('Existing state JSON failed schema validation.');
  }
  if (prevState.fingerprintVersion !== FINGERPRINT_VERSION) {
    throw new Error(
      `Fingerprint version mismatch (state=${prevState.fingerprintVersion}, current=${FINGERPRINT_VERSION}). Run --migrate-fp-only explicitly.`
    );
  }

  const nextUrls = {};
  const addedUrls = [];
  const updatedUrls = [];
  const unchangedUrls = [];
  const removedUrls = [];

  const currentLocs = new Set(snapshot.partition.allEntries.map((e) => e.loc));
  for (const prevLoc of Object.keys(prevState.urls)) {
    if (!currentLocs.has(prevLoc)) {
      removedUrls.push(prevLoc);
    }
  }

  for (const entry of snapshot.partition.allEntries) {
    const loc = entry.loc;
    const fp = snapshot.fingerprintsByUrl[loc];
    const prev = prevState.urls[loc];

    if (!prev) {
      addedUrls.push(loc);
      nextUrls[loc] = {
        g: fp.g,
        l1: fp.l1,
        l2: fp.l2,
        lm: changeDate,
        src: 'INITIAL_PUBLISH',
      };
      continue;
    }

    const contentChanged = prev.l1 !== fp.l1 || prev.l2 !== fp.l2;
    if (contentChanged) {
      if (prev.lm && changeDate < prev.lm) {
        throw new Error(`Date regression rejected for ${loc}: ${changeDate} < ${prev.lm}`);
      }
      updatedUrls.push(loc);
      nextUrls[loc] = {
        g: fp.g,
        l1: fp.l1,
        l2: fp.l2,
        lm: changeDate,
        src: 'CONTENT_HASH_CHANGE',
      };
    } else {
      unchangedUrls.push(loc);
      nextUrls[loc] = {
        g: fp.g,
        l1: prev.l1,
        l2: prev.l2,
        lm: prev.lm,
        src: prev.src,
      };
    }
  }

  const { hashes } = computeChildXmlHashes(coreMod, snapshot.rawEntries, nextUrls, {
    approvedServiceSlugs: snapshot.approvedServiceSlugs,
    approvedPortfolioIds: snapshot.approvedPortfolioIds,
    forbiddenUrls: snapshot.activeRedirects.enabled ? snapshot.activeRedirects.urls : undefined,
  });

  const explicitSitemapDate = options.setSitemapLastmod ?? null;
  const targetSitemapGroup = options.sitemapGroup ?? null;
  if (explicitSitemapDate) {
    if (!coreMod.isValidIsoDateYmd(explicitSitemapDate) || explicitSitemapDate > todayKst) {
      throw new Error(`Invalid --set-sitemap-lastmod date: ${explicitSitemapDate}`);
    }
  }
  if (targetSitemapGroup && !coreMod.SITEMAP_GROUP_ORDER.some((c) => c.id === targetSitemapGroup)) {
    throw new Error(`Unknown --sitemap-group: ${targetSitemapGroup}`);
  }

  const nextSitemaps = {};
  const updatedSitemaps = [];
  for (const cfg of coreMod.SITEMAP_GROUP_ORDER) {
    const h = hashes[cfg.id];
    const prevSm = prevState.sitemaps[cfg.id];
    const xmlChanged = !prevSm || prevSm.xmlHash !== h.xmlHash || prevSm.urlCount !== h.urlCount;

    // Safe guard: --set-sitemap-lastmod without --sitemap-group ONLY initializes child sitemaps
    // whose lastmod is currently null, preventing accidental overwrite of already-tracked unchanged XMLs.
    const shouldApplyExplicitDate =
      Boolean(explicitSitemapDate) &&
      (targetSitemapGroup ? cfg.id === targetSitemapGroup : !prevSm?.lastmod);

    if (shouldApplyExplicitDate) {
      if (prevSm?.lastmod && explicitSitemapDate < prevSm.lastmod) {
        throw new Error(
          `Sitemap date regression rejected for ${cfg.id}: ${explicitSitemapDate} < ${prevSm.lastmod}`
        );
      }
      nextSitemaps[cfg.id] = {
        path: h.path,
        xmlHash: h.xmlHash,
        urlCount: h.urlCount,
        lastmod: explicitSitemapDate,
        lastmodSource: 'EXPLICIT_RELEASE',
      };
      if (prevSm?.lastmod !== explicitSitemapDate || xmlChanged) {
        updatedSitemaps.push(cfg.id);
      }
    } else if (xmlChanged) {
      if (prevSm?.lastmod && changeDate < prevSm.lastmod) {
        throw new Error(
          `Sitemap date regression rejected for ${cfg.id}: ${changeDate} < ${prevSm.lastmod}`
        );
      }
      updatedSitemaps.push(cfg.id);
      nextSitemaps[cfg.id] = {
        path: h.path,
        xmlHash: h.xmlHash,
        urlCount: h.urlCount,
        lastmod: changeDate,
        lastmodSource: 'CONTENT_HASH_CHANGE',
      };
    } else {
      nextSitemaps[cfg.id] = {
        path: h.path,
        xmlHash: prevSm.xmlHash,
        urlCount: prevSm.urlCount,
        lastmod: prevSm.lastmod,
        lastmodSource: prevSm.lastmodSource,
      };
    }
  }

  const nextState = {
    schemaVersion: coreMod.SITEMAP_STATE_SCHEMA_VERSION,
    fingerprintVersion: FINGERPRINT_VERSION,
    sitemaps: nextSitemaps,
    urls: nextUrls,
  };

  const jsonText = serializeStateDeterministic(nextState);
  if (!dryRun) {
    fs.writeFileSync(statePath, jsonText, 'utf8');
  }

  return {
    state: nextState,
    jsonText,
    summary: {
      totalUrls: Object.keys(nextUrls).length,
      addedCount: addedUrls.length,
      updatedCount: updatedUrls.length,
      unchangedCount: unchangedUrls.length,
      removedCount: removedUrls.length,
      updatedSitemaps,
      addedUrls,
      updatedUrls,
      removedUrls,
    },
  };
}

export async function runMigrateFingerprintVersion(options = {}) {
  const workspaceDir = options.workspaceDir ?? process.cwd();
  const statePath = options.statePath ?? path.join(workspaceDir, DEFAULT_STATE_REL_PATH);
  const targetVersion = options.targetFingerprintVersion ?? FINGERPRINT_VERSION;
  const dryRun = options.dryRun ?? false;

  const snapshot = await computeSitemapSnapshot({
    workspaceDir,
    overrides: options.overrides,
  });
  const { coreMod } = snapshot;

  let prevState = options.prevState;
  if (!prevState) {
    if (!fs.existsSync(statePath)) {
      throw new Error(`State file missing at ${statePath}`);
    }
    prevState = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  }
  if (!coreMod.isValidSitemapState(prevState)) {
    throw new Error('Existing state JSON failed schema validation.');
  }

  const nextUrls = {};
  for (const entry of snapshot.partition.allEntries) {
    const loc = entry.loc;
    const fp = snapshot.fingerprintsByUrl[loc];
    const prev = prevState.urls[loc];
    nextUrls[loc] = {
      g: fp.g,
      l1: fp.l1,
      l2: fp.l2,
      // Strictly preserve existing lastmod & source during algorithm migration
      lm: prev ? prev.lm : null,
      src: prev ? prev.src : 'BASELINE_UNVERIFIED',
    };
  }

  const { hashes } = computeChildXmlHashes(coreMod, snapshot.rawEntries, nextUrls, {
    fingerprintVersion: targetVersion,
    approvedServiceSlugs: snapshot.approvedServiceSlugs,
    approvedPortfolioIds: snapshot.approvedPortfolioIds,
    forbiddenUrls: snapshot.activeRedirects.enabled ? snapshot.activeRedirects.urls : undefined,
  });

  const nextSitemaps = {};
  for (const cfg of coreMod.SITEMAP_GROUP_ORDER) {
    const h = hashes[cfg.id];
    const prevSm = prevState.sitemaps[cfg.id];
    nextSitemaps[cfg.id] = {
      path: h.path,
      xmlHash: h.xmlHash,
      urlCount: h.urlCount,
      lastmod: prevSm ? prevSm.lastmod : null,
      lastmodSource: prevSm ? prevSm.lastmodSource : 'BASELINE_UNVERIFIED',
    };
  }

  const nextState = {
    schemaVersion: coreMod.SITEMAP_STATE_SCHEMA_VERSION,
    fingerprintVersion: targetVersion,
    sitemaps: nextSitemaps,
    urls: nextUrls,
  };

  const jsonText = serializeStateDeterministic(nextState);
  if (!dryRun) {
    fs.writeFileSync(statePath, jsonText, 'utf8');
  }

  return { state: nextState, jsonText };
}

/**
 * Explicit single-URL lastmod update for meaningful JSX / JSON-LD changes not tracked by L1/L2 hashes.
 * Strictly forbids bulk updates, unapproved URLs, missing reason, future dates, and date regressions.
 */
export async function runTouchUrlState(options = {}) {
  const workspaceDir = options.workspaceDir ?? process.cwd();
  const statePath = options.statePath ?? path.join(workspaceDir, DEFAULT_STATE_REL_PATH);
  const dryRun = options.dryRun ?? false;
  const targetUrl = options.touchUrl;
  const changedAt = options.changedAt;
  const reason = typeof options.reason === 'string' ? options.reason.trim() : '';
  const todayKst = getTodayKstYmd(options.now ?? new Date());

  if (!targetUrl || typeof targetUrl !== 'string' || targetUrl.includes('*') || targetUrl.includes(',')) {
    throw new Error('Invalid --touch-url: exactly one approved canonical URL must be specified (no bulk/wildcards).');
  }
  if (!reason || reason.length < 3) {
    throw new Error('Missing or too-short --reason: explicit change reason (min 3 chars) is required.');
  }

  const snapshot = await computeSitemapSnapshot({
    workspaceDir,
    overrides: options.overrides,
  });
  const { coreMod } = snapshot;

  if (!coreMod.isValidIsoDateYmd(changedAt)) {
    throw new Error(`Invalid --changed-at date (expected YYYY-MM-DD): ${changedAt}`);
  }
  if (changedAt > todayKst) {
    throw new Error(`Future date rejected: ${changedAt} > today(${todayKst})`);
  }

  const approvedEntry = snapshot.partition.allEntries.find((e) => e.loc === targetUrl);
  if (!approvedEntry) {
    throw new Error(`URL is not an active approved sitemap URL: ${targetUrl}`);
  }

  let prevState = options.prevState;
  if (!prevState) {
    if (!fs.existsSync(statePath)) {
      throw new Error(`State file missing at ${statePath}`);
    }
    prevState = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  }
  if (!coreMod.isValidSitemapState(prevState)) {
    throw new Error('Existing state JSON failed schema validation.');
  }

  const prevRec = prevState.urls[targetUrl];
  if (!prevRec) {
    throw new Error(`URL not found in state JSON: ${targetUrl}`);
  }
  if (prevRec.lm && changedAt < prevRec.lm) {
    throw new Error(`Date regression rejected for ${targetUrl}: ${changedAt} < ${prevRec.lm}`);
  }

  const nextUrls = {
    ...prevState.urls,
    [targetUrl]: {
      ...prevRec,
      lm: changedAt,
      src: 'MANUAL_TOUCH',
    },
  };

  const { hashes } = computeChildXmlHashes(coreMod, snapshot.rawEntries, nextUrls, {
    approvedServiceSlugs: snapshot.approvedServiceSlugs,
    approvedPortfolioIds: snapshot.approvedPortfolioIds,
    forbiddenUrls: snapshot.activeRedirects.enabled ? snapshot.activeRedirects.urls : undefined,
  });

  const targetGroup = approvedEntry.group;
  const h = hashes[targetGroup];
  const prevSm = prevState.sitemaps[targetGroup];
  const xmlChanged = !prevSm || prevSm.xmlHash !== h.xmlHash || prevSm.urlCount !== h.urlCount;

  const nextSitemaps = { ...prevState.sitemaps };
  if (xmlChanged) {
    if (prevSm?.lastmod && changedAt < prevSm.lastmod) {
      throw new Error(
        `Sitemap date regression rejected for ${targetGroup}: ${changedAt} < ${prevSm.lastmod}`
      );
    }
    nextSitemaps[targetGroup] = {
      path: h.path,
      xmlHash: h.xmlHash,
      urlCount: h.urlCount,
      lastmod: changedAt,
      lastmodSource: 'MANUAL_TOUCH',
    };
  }

  const nextState = {
    schemaVersion: prevState.schemaVersion,
    fingerprintVersion: prevState.fingerprintVersion,
    sitemaps: nextSitemaps,
    urls: nextUrls,
  };

  const jsonText = serializeStateDeterministic(nextState);
  if (!dryRun) {
    fs.writeFileSync(statePath, jsonText, 'utf8');
  }

  return {
    state: nextState,
    jsonText,
    summary: {
      mode: 'touch-url',
      dryRun,
      targetUrl,
      targetGroup,
      prevLastmod: prevRec.lm,
      nextLastmod: changedAt,
      reason,
      sitemapXmlChanged: xmlChanged,
    },
  };
}

export async function runCheckState(options = {}) {
  const workspaceDir = options.workspaceDir ?? process.cwd();
  const statePath = options.statePath ?? path.join(workspaceDir, DEFAULT_STATE_REL_PATH);
  const todayKst = getTodayKstYmd(options.now ?? new Date());
  const errors = [];

  const snapshot = await computeSitemapSnapshot({
    workspaceDir,
    overrides: options.overrides,
  });
  const { coreMod } = snapshot;

  let state = options.state;
  if (!state) {
    if (!fs.existsSync(statePath)) {
      return { ok: false, errors: [`STATE_MISSING: ${statePath}`] };
    }
    try {
      state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    } catch (err) {
      return { ok: false, errors: [`STATE_CORRUPT_JSON: ${err.message}`] };
    }
  }

  if (!coreMod.isValidSitemapState(state)) {
    return { ok: false, errors: ['STATE_SCHEMA_INVALID'] };
  }

  if (state.fingerprintVersion !== FINGERPRINT_VERSION) {
    errors.push(
      `FINGERPRINT_VERSION_MISMATCH: state=${state.fingerprintVersion} current=${FINGERPRINT_VERSION}`
    );
  }

  const currentLocs = new Set(snapshot.partition.allEntries.map((e) => e.loc));
  const stateLocs = new Set(Object.keys(state.urls));

  for (const loc of currentLocs) {
    if (!stateLocs.has(loc)) {
      errors.push(`MISSING_IN_STATE: ${loc}`);
      continue;
    }
    const rec = state.urls[loc];
    const fp = snapshot.fingerprintsByUrl[loc];
    if (rec.g !== fp.g) {
      errors.push(`GROUP_DRIFT: ${loc} (state=${rec.g}, current=${fp.g})`);
    }
    if (rec.l1 !== fp.l1 || rec.l2 !== fp.l2) {
      errors.push(`CONTENT_DRIFT_UNWRITTEN: ${loc}`);
    }
    if (rec.lm !== null) {
      if (!coreMod.isValidIsoDateYmd(rec.lm)) {
        errors.push(`INVALID_DATE_FORMAT: ${loc} -> ${rec.lm}`);
      } else if (rec.lm > todayKst) {
        errors.push(`FUTURE_DATE: ${loc} -> ${rec.lm} > ${todayKst}`);
      }
    }
  }

  for (const loc of stateLocs) {
    if (!currentLocs.has(loc)) {
      errors.push(`STALE_REMOVED_URL_IN_STATE: ${loc}`);
    }
  }

  const { hashes } = computeChildXmlHashes(coreMod, snapshot.rawEntries, state.urls, {
    approvedServiceSlugs: snapshot.approvedServiceSlugs,
    approvedPortfolioIds: snapshot.approvedPortfolioIds,
    forbiddenUrls: snapshot.activeRedirects.enabled ? snapshot.activeRedirects.urls : undefined,
  });

  for (const cfg of coreMod.SITEMAP_GROUP_ORDER) {
    const h = hashes[cfg.id];
    const smRec = state.sitemaps[cfg.id];
    if (!smRec) {
      errors.push(`MISSING_SITEMAP_RECORD: ${cfg.id}`);
      continue;
    }
    if (smRec.xmlHash !== h.xmlHash) {
      errors.push(`SITEMAP_XML_HASH_DRIFT: ${cfg.id} (state=${smRec.xmlHash}, current=${h.xmlHash})`);
    }
    if (smRec.urlCount !== h.urlCount) {
      errors.push(`SITEMAP_COUNT_DRIFT: ${cfg.id} (state=${smRec.urlCount}, current=${h.urlCount})`);
    }
    if (smRec.lastmod !== null) {
      if (!coreMod.isValidIsoDateYmd(smRec.lastmod)) {
        errors.push(`INVALID_SITEMAP_DATE: ${cfg.id} -> ${smRec.lastmod}`);
      } else if (smRec.lastmod > todayKst) {
        errors.push(`FUTURE_SITEMAP_DATE: ${cfg.id} -> ${smRec.lastmod} > ${todayKst}`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    totalUrls: currentLocs.size,
    errors,
  };
}

// CLI execution
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const hasFlag = (f) => args.includes(f);
  const getArg = (prefix) => {
    const hit = args.find((a) => a.startsWith(`${prefix}=`));
    return hit ? hit.slice(prefix.length + 1) : undefined;
  };

  const statePath = getArg('--state-path');
  const date = getArg('--date');
  const setSitemapLastmod = getArg('--set-sitemap-lastmod');
  const sitemapGroup = getArg('--sitemap-group');
  const touchUrl = getArg('--touch-url');
  const changedAt = getArg('--changed-at');
  const reason = getArg('--reason');
  const dryRun = hasFlag('--dry-run');

  (async () => {
    if (touchUrl !== undefined) {
      const res = await runTouchUrlState({
        statePath,
        touchUrl,
        changedAt,
        reason,
        dryRun,
      });
      console.log(JSON.stringify(res.summary, null, 2));
      return;
    }

    if (hasFlag('--bootstrap')) {
      const res = await runBootstrapState({
        statePath,
        force: hasFlag('--force-bootstrap'),
        setSitemapLastmod,
      });
      const withLm = Object.values(res.state.urls).filter((u) => u.lm !== null).length;
      const withoutLm = Object.values(res.state.urls).filter((u) => u.lm === null).length;
      console.log(
        JSON.stringify(
          {
            mode: 'bootstrap',
            totalUrls: Object.keys(res.state.urls).length,
            withLastmod: withLm,
            withoutLastmod: withoutLm,
            bytes: Buffer.byteLength(res.jsonText, 'utf8'),
          },
          null,
          2
        )
      );
      return;
    }

    if (hasFlag('--write')) {
      const res = await runWriteState({
        statePath,
        date,
        setSitemapLastmod,
        sitemapGroup,
        dryRun,
      });
      console.log(
        JSON.stringify(
          {
            mode: 'write',
            totalUrls: res.summary.totalUrls,
            addedCount: res.summary.addedCount,
            updatedCount: res.summary.updatedCount,
            unchangedCount: res.summary.unchangedCount,
            removedCount: res.summary.removedCount,
            updatedSitemaps: res.summary.updatedSitemaps,
          },
          null,
          2
        )
      );
      return;
    }

    if (hasFlag('--migrate-fp-only')) {
      const res = await runMigrateFingerprintVersion({ statePath });
      console.log(
        JSON.stringify(
          {
            mode: 'migrate-fp-only',
            fingerprintVersion: res.state.fingerprintVersion,
            totalUrls: Object.keys(res.state.urls).length,
          },
          null,
          2
        )
      );
      return;
    }

    if (hasFlag('--check')) {
      const res = await runCheckState({ statePath });
      console.log(
        JSON.stringify(
          {
            mode: 'check',
            ok: res.ok,
            totalUrls: res.totalUrls,
            errorCount: res.errors.length,
            errors: res.errors.slice(0, 20),
          },
          null,
          2
        )
      );
      if (!res.ok) process.exit(1);
      return;
    }

    console.error(
      'Usage: node scripts/sitemap/update-lastmod-state.mjs [--bootstrap | --write | --check | --migrate-fp-only]'
    );
    process.exit(2);
  })().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
