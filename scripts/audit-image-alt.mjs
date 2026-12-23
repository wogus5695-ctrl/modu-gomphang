#!/usr/bin/env node
/**
 * Rainguard V2 — Reusable Full Image ALT & Indexability Audit Script
 * (STEP SEO-ALT-01)
 *
 * Features:
 * - Auto-discovers URLs from /sitemap.xml (no hardcoded URL counts)
 * - Supports local production server (default http://127.0.0.1:3000) or single HTML inspection
 * - Preserves dynamic query strings (e.g. /?k=...)
 * - Strips <script>, <style>, and HTML comments to inspect only rendered <img> tags
 * - Separates CSS background-image from <img> ALT checks
 * - Classifies: ok, missing_alt, empty_alt, whitespace_alt, abnormal_alt, decorative_empty_alt
 * - Aggregates by image src, service, and template
 * - Records fetch/HTTP failures separately
 * - Saves JSON and CSV reports
 * - Exits with non-zero code (1) on ALT errors or fetch failures
 * - Zero external network submission, zero deployment, zero source mutation
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const OFFICIAL_ORIGIN = 'https://sinbiroo.co.kr';
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

const HTML_ENTITY_MAP = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

export function decodeHtmlEntities(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39|#x27);/gi, (m) => {
      const key = m.toLowerCase();
      return HTML_ENTITY_MAP[key] ?? m;
    })
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

export function stripNonRenderedBlocks(html) {
  if (typeof html !== 'string') return '';
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
}

export function parseTagAttributes(attrString) {
  const attrs = {};
  // Matches: name="val", name='val', name=unquoted, or boolean name
  const attrRegex = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = attrRegex.exec(attrString)) !== null) {
    const rawName = match[1];
    if (!rawName || rawName === '/') continue;
    const name = rawName.toLowerCase();
    const hasValue = match[2] !== undefined || match[3] !== undefined || match[4] !== undefined;
    const value = hasValue ? decodeHtmlEntities(match[2] ?? match[3] ?? match[4] ?? '') : '';
    attrs[name] = value;
  }
  return attrs;
}

export function extractImgTags(html) {
  const cleaned = stripNonRenderedBlocks(html);
  const imgs = [];
  const imgRegex = /<img\b([\s\S]*?)\/?>/gi;
  let match;
  let index = 0;
  while ((match = imgRegex.exec(cleaned)) !== null) {
    index += 1;
    const rawTag = match[0];
    const attrs = parseTagAttributes(match[1] || '');
    const hasAlt = Object.prototype.hasOwnProperty.call(attrs, 'alt');
    imgs.push({
      index,
      src: attrs.src ?? '',
      hasAlt,
      alt: hasAlt ? attrs.alt : null,
      ariaHidden: (attrs['aria-hidden'] ?? '').toLowerCase() === 'true',
      role: (attrs.role ?? '').toLowerCase(),
      loading: attrs.loading ?? '',
      dataNimg: attrs['data-nimg'] ?? '',
      rawTag: rawTag.slice(0, 300),
    });
  }
  return imgs;
}

export function extractCssBackgroundImages(html) {
  const cleaned = stripNonRenderedBlocks(html);
  const matches = [];
  const bgRegex = /background(?:-image)?\s*:\s*[^;"']*url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi;
  let match;
  while ((match = bgRegex.exec(cleaned)) !== null) {
    matches.push({
      url: decodeHtmlEntities(match[2] || '').trim(),
      raw: match[0].slice(0, 200),
    });
  }
  return matches;
}

const PLACEHOLDER_ALT_REGEX =
  /^(image|img|photo|picture|placeholder|todo|tbd|sample|test|temp|untitled|banner|icon|hero|thumbnail|thumb|이미지|사진|샘플|임시|테스트|배너|아이콘)$/i;
const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|svg|avif|bmp|ico)(\?.*)?$/i;
const NULL_UNDEFINED_REGEX =
  /(?:^|[\s_\-/:,.()[\]])(undefined|null|nan)(?:$|[\s_\-/:,.()[\]])|\[object\s+object\]/i;

export function classifyAlt(img) {
  const reasons = [];

  if (!img.hasAlt || img.alt === null) {
    return {
      status: 'missing_alt',
      severity: 'error',
      reasons: ['alt_attribute_missing'],
    };
  }

  const rawAlt = img.alt;
  const trimmed = rawAlt.trim();
  const isDecorative =
    img.ariaHidden || img.role === 'presentation' || img.role === 'none';

  if (rawAlt.length === 0) {
    if (isDecorative) {
      return {
        status: 'decorative_empty_alt',
        severity: 'review',
        reasons: ['decorative_img_empty_alt_naver_review'],
      };
    }
    return {
      status: 'empty_alt',
      severity: 'error',
      reasons: ['empty_alt_string'],
    };
  }

  if (trimmed.length === 0) {
    return {
      status: 'whitespace_alt',
      severity: 'error',
      reasons: ['whitespace_only_alt'],
    };
  }

  if (NULL_UNDEFINED_REGEX.test(trimmed)) {
    reasons.push('contains_null_or_undefined');
  }

  if (
    /^(\/|https?:\/\/)/i.test(trimmed) ||
    (!/\s/.test(trimmed) && IMAGE_EXT_REGEX.test(trimmed))
  ) {
    reasons.push('raw_image_path_as_alt');
  }

  if (PLACEHOLDER_ALT_REGEX.test(trimmed)) {
    reasons.push('unapproved_placeholder_alt');
  }

  // Check excessive token repetition (same 2+ char token repeated >= 4 times)
  const tokens = trimmed
    .toLowerCase()
    .split(/[\s,·|/]+/)
    .filter((t) => t.length >= 2);
  const counts = new Map();
  for (const t of tokens) {
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  for (const [, count] of counts) {
    if (count >= 4) {
      reasons.push('excessive_keyword_repetition');
      break;
    }
  }

  if (reasons.length > 0) {
    return {
      status: 'abnormal_alt',
      severity: 'error',
      reasons,
    };
  }

  return {
    status: 'ok',
    severity: 'ok',
    reasons: [],
  };
}

export function extractIndexability(html, headers = {}, httpStatus = 200, redirectLocation = null) {
  const metaRobotsValues = [];
  const metaRegex = /<meta\b([^>]*?)>/gi;
  let m;
  while ((m = metaRegex.exec(html)) !== null) {
    const attrs = parseTagAttributes(m[1]);
    const name = (attrs.name ?? '').toLowerCase();
    if (name === 'robots' || name === 'googlebot' || name === 'yeti') {
      if (attrs.content) metaRobotsValues.push(`${name}:${attrs.content}`);
    }
  }

  let canonical = null;
  const linkRegex = /<link\b([^>]*?)>/gi;
  while ((m = linkRegex.exec(html)) !== null) {
    const attrs = parseTagAttributes(m[1]);
    if ((attrs.rel ?? '').toLowerCase() === 'canonical' && attrs.href) {
      canonical = attrs.href;
      break;
    }
  }

  const xRobotsTag = headers['x-robots-tag'] ?? headers['X-Robots-Tag'] ?? null;
  const combinedRobots = [
    ...metaRobotsValues,
    ...(xRobotsTag ? [`header:${xRobotsTag}`] : []),
  ]
    .join(' | ')
    .toLowerCase();

  return {
    httpStatus,
    redirectLocation,
    metaRobots: metaRobotsValues.join(' | ') || null,
    xRobotsTag,
    canonical,
    hasNoindex: combinedRobots.includes('noindex'),
    hasNofollow: combinedRobots.includes('nofollow'),
  };
}

export function classifyTemplateAndService(urlStr) {
  let u;
  try {
    u = new URL(urlStr, OFFICIAL_ORIGIN);
  } catch {
    return { template: 'unknown', service: 'unknown' };
  }

  const pathname = u.pathname;
  const kParam = u.searchParams.get('k');

  if (pathname === '/' && kParam) {
    const decoded = decodeURIComponent(kParam);
    const parts = decoded.split('-');
    const svc = parts[parts.length - 1] || 'legacy-unknown';
    return { template: 'legacy_v1_query', service: `v1:${svc}` };
  }

  if (pathname === '/') {
    return { template: 'home', service: 'brand-home' };
  }

  if (/^\/sitemap-(seoul|gyeonggi|incheon)$/.test(pathname)) {
    return { template: 'legacy_sitemap_hub', service: 'sitemap-hub' };
  }

  if (pathname === '/services') {
    return { template: 'services_hub', service: 'services-hub' };
  }

  const v2ServiceMatch = pathname.match(/^\/services\/([^/]+)$/);
  if (v2ServiceMatch) {
    return { template: 'v2_service_rep', service: v2ServiceMatch[1] };
  }

  const v2DistrictMatch = pathname.match(/^\/services\/([^/]+)\/([^/]+)\/([^/]+)$/);
  if (v2DistrictMatch) {
    return { template: 'v2_regional_district', service: v2DistrictMatch[1] };
  }

  const v2DongMatch = pathname.match(/^\/services\/([^/]+)\/([^/]+)\/([^/]+)\/([^/]+)$/);
  if (v2DongMatch) {
    return { template: 'v2_regional_dong', service: v2DongMatch[1] };
  }

  if (pathname === '/areas' || pathname.startsWith('/areas/')) {
    return { template: 'v2_area_hub', service: 'area-hub' };
  }

  if (pathname === '/portfolio') {
    return { template: 'portfolio_list', service: 'portfolio' };
  }

  if (pathname.startsWith('/portfolio/')) {
    return { template: 'portfolio_detail', service: 'portfolio' };
  }

  return { template: 'other', service: 'other' };
}

export function auditHtml(html, urlStr, meta = {}) {
  const imgs = extractImgTags(html);
  const cssBgImages = extractCssBackgroundImages(html);
  const { template, service } = classifyTemplateAndService(urlStr);

  const imageResults = imgs.map((img) => {
    const classification = classifyAlt(img);
    return {
      ...img,
      ...classification,
    };
  });

  const issues = imageResults.filter((r) => r.severity === 'error');
  const decorativeReviews = imageResults.filter((r) => r.status === 'decorative_empty_alt');

  const indexability = extractIndexability(
    html,
    meta.headers || {},
    meta.httpStatus ?? 200,
    meta.redirectLocation ?? null
  );

  return {
    url: urlStr,
    template,
    service,
    totalImages: imageResults.length,
    okCount: imageResults.filter((r) => r.status === 'ok').length,
    missingAltCount: imageResults.filter((r) => r.status === 'missing_alt').length,
    emptyAltCount: imageResults.filter((r) => r.status === 'empty_alt').length,
    whitespaceAltCount: imageResults.filter((r) => r.status === 'whitespace_alt').length,
    abnormalAltCount: imageResults.filter((r) => r.status === 'abnormal_alt').length,
    decorativeEmptyAltCount: decorativeReviews.length,
    cssBackgroundImageCount: cssBgImages.length,
    issues,
    decorativeReviews,
    images: imageResults,
    indexability,
  };
}

export function parseSitemapXmlUrls(xmlText) {
  const urls = [];
  const locRegex = /<loc>([\s\S]*?)<\/loc>/gi;
  let match;
  while ((match = locRegex.exec(xmlText)) !== null) {
    const raw = decodeHtmlEntities(match[1].trim());
    if (raw) urls.push(raw);
  }
  return urls;
}

export function rewriteToTargetOrigin(sitemapUrl, targetBaseUrl) {
  const src = new URL(sitemapUrl);
  const target = new URL(targetBaseUrl);
  // Preserve exact pathname and search (including ?k=... query string)
  return `${target.origin}${src.pathname}${src.search}`;
}

function csvEscape(val) {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(rows, columns) {
  const header = columns.join(',');
  const lines = rows.map((row) => columns.map((col) => csvEscape(row[col])).join(','));
  return '\uFEFF' + [header, ...lines].join('\r\n') + '\r\n';
}

function parseCliArgs(argv) {
  const opts = {
    baseUrl: 'http://127.0.0.1:3000',
    sitemapPath: '/sitemap.xml',
    concurrency: 24,
    limit: 0,
    outDir: 'reports/seo-alt-01',
    htmlFile: null,
    urlListFile: null,
    allowRemote: false,
    timeoutMs: 15000,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--base-url' && argv[i + 1]) opts.baseUrl = argv[++i];
    else if (arg === '--sitemap-path' && argv[i + 1]) opts.sitemapPath = argv[++i];
    else if (arg === '--concurrency' && argv[i + 1]) opts.concurrency = Math.max(1, Number(argv[++i]) || 16);
    else if (arg === '--limit' && argv[i + 1]) opts.limit = Math.max(0, Number(argv[++i]) || 0);
    else if (arg === '--out-dir' && argv[i + 1]) opts.outDir = argv[++i];
    else if (arg === '--html-file' && argv[i + 1]) opts.htmlFile = argv[++i];
    else if (arg === '--url-list-file' && argv[i + 1]) opts.urlListFile = argv[++i];
    else if (arg === '--timeout-ms' && argv[i + 1]) opts.timeoutMs = Math.max(1000, Number(argv[++i]) || 15000);
    else if (arg === '--allow-remote') opts.allowRemote = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
  }
  return opts;
}

async function fetchWithTimeout(url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        'user-agent': 'Rainguard-SEO-ALT-Audit/1.0',
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });
    const text = await res.text();
    const headersObj = {};
    res.headers.forEach((v, k) => {
      headersObj[k.toLowerCase()] = v;
    });
    return {
      status: res.status,
      headers: headersObj,
      redirectLocation: res.headers.get('location'),
      body: text,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function runPool(items, concurrency, worker) {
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

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(`
Rainguard V2 Image ALT & Indexability Audit Script

Usage:
  node scripts/audit-image-alt.mjs [options]

Options:
  --base-url <url>        Target server origin (default: http://127.0.0.1:3000)
  --sitemap-path <path>   Sitemap path on target server (default: /sitemap.xml)
  --url-list-file <file>  Optional newline-delimited URL list file instead of sitemap
  --html-file <file>      Inspect a single local HTML file directly
  --concurrency <n>       Concurrent local requests (default: 24)
  --limit <n>             Limit number of URLs (0 = all URLs)
  --out-dir <dir>         Output directory for JSON/CSV reports (default: reports/seo-alt-01)
  --allow-remote          Allow non-localhost target (hard-capped at --limit <= 20)
  --timeout-ms <ms>       Request timeout in ms (default: 15000)
`);
    process.exit(0);
  }

  // Mode 1: Single local HTML file inspection
  if (opts.htmlFile) {
    const html = await fs.readFile(opts.htmlFile, 'utf8');
    const result = auditHtml(html, `file://${path.resolve(opts.htmlFile)}`);
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.issues.length > 0 ? 1 : 0);
  }

  // Safety guard against accidental production mass-crawling
  const parsedBase = new URL(opts.baseUrl);
  const isLocal = LOCAL_HOSTS.has(parsedBase.hostname);
  if (!isLocal) {
    if (!opts.allowRemote) {
      console.error(
        `[ABORT] Refusing remote host "${parsedBase.hostname}" without --allow-remote flag.`
      );
      process.exit(2);
    }
    if (!opts.limit || opts.limit > 20) {
      console.error(
        `[ABORT] Remote audits require --limit between 1 and 20 to prevent production traffic load.`
      );
      process.exit(2);
    }
    opts.concurrency = Math.min(opts.concurrency, 4);
  }

  const startedAt = new Date().toISOString();
  let rawUrls = [];

  if (opts.urlListFile) {
    const content = await fs.readFile(opts.urlListFile, 'utf8');
    rawUrls = content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
  } else {
    const sitemapUrl = new URL(opts.sitemapPath, parsedBase.origin).toString();
    console.log(`[AUDIT] Fetching sitemap: ${sitemapUrl}`);
    const sitemapRes = await fetchWithTimeout(sitemapUrl, opts.timeoutMs);
    if (sitemapRes.status !== 200) {
      console.error(`[FATAL] Failed to fetch sitemap: HTTP ${sitemapRes.status}`);
      process.exit(2);
    }
    rawUrls = parseSitemapXmlUrls(sitemapRes.body);
  }

  const totalSitemapUrls = rawUrls.length;
  const uniqueUrls = Array.from(new Set(rawUrls));
  const targetUrls = opts.limit > 0 ? uniqueUrls.slice(0, opts.limit) : uniqueUrls;
  const isFullAudit = !opts.limit || targetUrls.length === uniqueUrls.length;

  console.log(
    `[AUDIT] Total URLs: ${totalSitemapUrls} | Unique: ${uniqueUrls.length} | Auditing: ${targetUrls.length} (${isFullAudit ? 'FULL' : 'SAMPLE'}) | Concurrency: ${opts.concurrency}`
  );

  const summary = {
    startedAt,
    completedAt: null,
    baseUrl: parsedBase.origin,
    mode: isFullAudit ? 'FULL' : 'SAMPLE',
    totalSitemapUrls,
    uniqueUrlsCount: uniqueUrls.length,
    auditedUrlsCount: targetUrls.length,
    succeededCount: 0,
    failedCount: 0,
    httpStatusDistribution: {},
    totals: {
      images: 0,
      ok: 0,
      missingAlt: 0,
      emptyAlt: 0,
      whitespaceAlt: 0,
      abnormalAlt: 0,
      decorativeEmptyAlt: 0,
      cssBackgroundImages: 0,
    },
    byService: {},
    byTemplate: {},
    byImageSrcIssues: {},
    indexabilitySummary: {
      indexAllowed: 0,
      noindex: 0,
      redirect: 0,
      canonicalMismatch: 0,
      httpError: 0,
    },
  };

  const issueRows = [];
  const decorativeRows = [];
  const failedRows = [];
  const indexabilityIssueRows = [];
  const allIndexabilityRows = [];

  let completed = 0;

  await runPool(targetUrls, opts.concurrency, async (canonicalSitemapUrl) => {
    const fetchUrl = rewriteToTargetOrigin(canonicalSitemapUrl, parsedBase.origin);
    const { template, service } = classifyTemplateAndService(canonicalSitemapUrl);

    if (!summary.byService[service]) {
      summary.byService[service] = {
        urls: 0,
        images: 0,
        errors: 0,
        missingAlt: 0,
        emptyAlt: 0,
        whitespaceAlt: 0,
        abnormalAlt: 0,
        decorativeEmptyAlt: 0,
        fetchFailures: 0,
      };
    }
    if (!summary.byTemplate[template]) {
      summary.byTemplate[template] = {
        urls: 0,
        images: 0,
        errors: 0,
        missingAlt: 0,
        emptyAlt: 0,
        whitespaceAlt: 0,
        abnormalAlt: 0,
        decorativeEmptyAlt: 0,
        fetchFailures: 0,
      };
    }

    summary.byService[service].urls += 1;
    summary.byTemplate[template].urls += 1;

    try {
      const res = await fetchWithTimeout(fetchUrl, opts.timeoutMs);
      const statusKey = String(res.status);
      summary.httpStatusDistribution[statusKey] =
        (summary.httpStatusDistribution[statusKey] ?? 0) + 1;

      if (res.status >= 300 && res.status < 400) {
        summary.succeededCount += 1;
        summary.indexabilitySummary.redirect += 1;
        const row = {
          url: canonicalSitemapUrl,
          template,
          service,
          httpStatus: res.status,
          category: 'C_REDIRECT',
          metaRobots: null,
          xRobotsTag: res.headers['x-robots-tag'] ?? null,
          canonical: null,
          redirectLocation: res.redirectLocation,
        };
        indexabilityIssueRows.push(row);
        allIndexabilityRows.push(row);
      } else if (res.status >= 400) {
        summary.failedCount += 1;
        summary.byService[service].fetchFailures += 1;
        summary.byTemplate[template].fetchFailures += 1;
        summary.indexabilitySummary.httpError += 1;
        failedRows.push({
          url: canonicalSitemapUrl,
          fetchUrl,
          template,
          service,
          httpStatus: res.status,
          error: `HTTP ${res.status}`,
        });
        const row = {
          url: canonicalSitemapUrl,
          template,
          service,
          httpStatus: res.status,
          category: 'E_HTTP_ERROR',
          metaRobots: null,
          xRobotsTag: res.headers['x-robots-tag'] ?? null,
          canonical: null,
          redirectLocation: null,
        };
        indexabilityIssueRows.push(row);
        allIndexabilityRows.push(row);
      } else {
        summary.succeededCount += 1;
        const pageAudit = auditHtml(res.body, canonicalSitemapUrl, {
          headers: res.headers,
          httpStatus: res.status,
          redirectLocation: res.redirectLocation,
        });

        summary.totals.images += pageAudit.totalImages;
        summary.totals.ok += pageAudit.okCount;
        summary.totals.missingAlt += pageAudit.missingAltCount;
        summary.totals.emptyAlt += pageAudit.emptyAltCount;
        summary.totals.whitespaceAlt += pageAudit.whitespaceAltCount;
        summary.totals.abnormalAlt += pageAudit.abnormalAltCount;
        summary.totals.decorativeEmptyAlt += pageAudit.decorativeEmptyAltCount;
        summary.totals.cssBackgroundImages += pageAudit.cssBackgroundImageCount;

        const errCount = pageAudit.issues.length;
        for (const bucket of [summary.byService[service], summary.byTemplate[template]]) {
          bucket.images += pageAudit.totalImages;
          bucket.errors += errCount;
          bucket.missingAlt += pageAudit.missingAltCount;
          bucket.emptyAlt += pageAudit.emptyAltCount;
          bucket.whitespaceAlt += pageAudit.whitespaceAltCount;
          bucket.abnormalAlt += pageAudit.abnormalAltCount;
          bucket.decorativeEmptyAlt += pageAudit.decorativeEmptyAltCount;
        }

        for (const issue of pageAudit.issues) {
          const srcKey = issue.src || '(empty-src)';
          if (!summary.byImageSrcIssues[srcKey]) {
            summary.byImageSrcIssues[srcKey] = {
              count: 0,
              statuses: {},
              sampleUrls: [],
            };
          }
          summary.byImageSrcIssues[srcKey].count += 1;
          summary.byImageSrcIssues[srcKey].statuses[issue.status] =
            (summary.byImageSrcIssues[srcKey].statuses[issue.status] ?? 0) + 1;
          if (summary.byImageSrcIssues[srcKey].sampleUrls.length < 5) {
            summary.byImageSrcIssues[srcKey].sampleUrls.push(canonicalSitemapUrl);
          }

          issueRows.push({
            url: canonicalSitemapUrl,
            template,
            service,
            imgIndex: issue.index,
            src: issue.src,
            status: issue.status,
            reasons: issue.reasons.join(';'),
            alt: issue.alt ?? '',
            ariaHidden: issue.ariaHidden,
          });
        }

        for (const dec of pageAudit.decorativeReviews) {
          decorativeRows.push({
            url: canonicalSitemapUrl,
            template,
            service,
            imgIndex: dec.index,
            src: dec.src,
            status: dec.status,
            ariaHidden: dec.ariaHidden,
            role: dec.role,
          });
        }

        // Indexability classification
        const idxInfo = pageAudit.indexability;
        const normalizedExpected = canonicalSitemapUrl.replace(/\/$/, '') || OFFICIAL_ORIGIN;
        const normalizedCanonical = idxInfo.canonical
          ? idxInfo.canonical.replace(/\/$/, '')
          : null;
        const canonicalMismatch =
          normalizedCanonical !== null && normalizedCanonical !== normalizedExpected;

        let category = 'A_INDEX_ALLOWED';
        if (idxInfo.hasNoindex) {
          category = 'B_NOINDEX';
          summary.indexabilitySummary.noindex += 1;
        } else if (canonicalMismatch) {
          category = 'D_CANONICAL_MISMATCH';
          summary.indexabilitySummary.canonicalMismatch += 1;
        } else {
          summary.indexabilitySummary.indexAllowed += 1;
        }

        const idxRow = {
          url: canonicalSitemapUrl,
          template,
          service,
          httpStatus: res.status,
          category,
          metaRobots: idxInfo.metaRobots,
          xRobotsTag: idxInfo.xRobotsTag,
          canonical: idxInfo.canonical,
          redirectLocation: idxInfo.redirectLocation,
        };
        allIndexabilityRows.push(idxRow);
        if (category !== 'A_INDEX_ALLOWED') {
          indexabilityIssueRows.push(idxRow);
        }
      }
    } catch (err) {
      summary.failedCount += 1;
      summary.byService[service].fetchFailures += 1;
      summary.byTemplate[template].fetchFailures += 1;
      summary.indexabilitySummary.httpError += 1;
      failedRows.push({
        url: canonicalSitemapUrl,
        fetchUrl,
        template,
        service,
        httpStatus: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    completed += 1;
    if (completed % 500 === 0 || completed === targetUrls.length) {
      console.log(`[AUDIT] Progress: ${completed}/${targetUrls.length}`);
    }
  });

  summary.completedAt = new Date().toISOString();

  await fs.mkdir(opts.outDir, { recursive: true });

  await Promise.all([
    fs.writeFile(
      path.join(opts.outDir, 'alt-audit-summary.json'),
      JSON.stringify(summary, null, 2),
      'utf8'
    ),
    fs.writeFile(
      path.join(opts.outDir, 'alt-issues.csv'),
      toCsv(issueRows, [
        'url',
        'template',
        'service',
        'imgIndex',
        'src',
        'status',
        'reasons',
        'alt',
        'ariaHidden',
      ]),
      'utf8'
    ),
    fs.writeFile(
      path.join(opts.outDir, 'alt-decorative-review.csv'),
      toCsv(decorativeRows, [
        'url',
        'template',
        'service',
        'imgIndex',
        'src',
        'status',
        'ariaHidden',
        'role',
      ]),
      'utf8'
    ),
    fs.writeFile(
      path.join(opts.outDir, 'failed-urls.csv'),
      toCsv(failedRows, ['url', 'fetchUrl', 'template', 'service', 'httpStatus', 'error']),
      'utf8'
    ),
    fs.writeFile(
      path.join(opts.outDir, 'indexability-issues.csv'),
      toCsv(indexabilityIssueRows, [
        'url',
        'template',
        'service',
        'httpStatus',
        'category',
        'metaRobots',
        'xRobotsTag',
        'canonical',
        'redirectLocation',
      ]),
      'utf8'
    ),
    fs.writeFile(
      path.join(opts.outDir, 'indexability-summary.json'),
      JSON.stringify(
        {
          startedAt: summary.startedAt,
          completedAt: summary.completedAt,
          auditedUrlsCount: summary.auditedUrlsCount,
          indexabilitySummary: summary.indexabilitySummary,
          issues: indexabilityIssueRows,
        },
        null,
        2
      ),
      'utf8'
    ),
  ]);

  const totalAltErrors =
    summary.totals.missingAlt +
    summary.totals.emptyAlt +
    summary.totals.whitespaceAlt +
    summary.totals.abnormalAlt;

  console.log('\n=== RAINGUARD ALT AUDIT COMPLETE ===');
  console.log(`Audited URLs: ${summary.auditedUrlsCount} (Succeeded: ${summary.succeededCount}, Failed: ${summary.failedCount})`);
  console.log(`Total <img>: ${summary.totals.images} | OK: ${summary.totals.ok}`);
  console.log(
    `Errors -> missing: ${summary.totals.missingAlt}, empty: ${summary.totals.emptyAlt}, whitespace: ${summary.totals.whitespaceAlt}, abnormal: ${summary.totals.abnormalAlt}`
  );
  console.log(
    `Separate Review -> decorative_empty_alt: ${summary.totals.decorativeEmptyAlt}, css_bg_images: ${summary.totals.cssBackgroundImages}`
  );
  console.log(`Indexability ->`, summary.indexabilitySummary);
  console.log(`Reports saved to: ${path.resolve(opts.outDir)}`);

  if (totalAltErrors > 0 || summary.failedCount > 0) {
    process.exit(1);
  }
  process.exit(0);
}

const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  main().catch((err) => {
    console.error('[FATAL]', err);
    process.exit(2);
  });
}
