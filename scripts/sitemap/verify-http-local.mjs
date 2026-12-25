/**
 * Rainguard V2 — Local HTTP XML & HTML Regression Verifier (STEP SM-04)
 *
 * Usage:
 *   node scripts/sitemap/verify-http-local.mjs --port=3104 --mode=prod-full
 *   node scripts/sitemap/verify-http-local.mjs --port=3104 --mode=xml-only
 *   node scripts/sitemap/verify-http-local.mjs --port=3104 --mode=preview
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASELINE_PATH = path.join(__dirname, 'fixtures', 'baseline-3969.json');

const XML_ROUTES = [
  '/sitemap.xml',
  '/sitemap-pages.xml',
  '/sitemap-areas.xml',
  '/sitemap-window-caulking.xml',
  '/sitemap-rooftop.xml',
  '/sitemap-exterior-wall.xml',
  '/sitemap-building.xml',
  '/sitemap-exterior-painting.xml',
  '/sitemap-portfolio.xml',
  '/sitemap-legacy.xml',
];

function sha256Hex(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex').toUpperCase();
}

function parseXmlBatchWithDom(xmlMap) {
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
    { input: JSON.stringify(xmlMap), encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 }
  );
  return JSON.parse(stdout);
}

function extractUrlEntriesFromXml(xmlText) {
  const blocks = [...xmlText.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
  const getTag = (b, t) => {
    const m = b.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`));
    return m ? m[1] : null;
  };
  return blocks.map((b) => ({
    loc: getTag(b, 'loc'),
    lastmod: getTag(b, 'lastmod'),
    changefreq: getTag(b, 'changefreq'),
    priority: getTag(b, 'priority') !== null ? Number(getTag(b, 'priority')) : null,
  }));
}

async function fetchXmlEndpoints(baseOrigin) {
  const records = [];
  const bodies = {};
  for (const route of XML_ROUTES) {
    const res = await fetch(`${baseOrigin}${route}`, { redirect: 'manual' });
    const text = await res.text();
    bodies[route] = text;
    records.push({
      route,
      status: res.status,
      contentType: res.headers.get('content-type'),
      xContentTypeOptions: res.headers.get('x-content-type-options'),
      cacheControl: res.headers.get('cache-control'),
      xRobotsTag: res.headers.get('x-robots-tag'),
      location: res.headers.get('location'),
      bytes: Buffer.byteLength(text, 'utf8'),
      sha256: sha256Hex(text),
      hasLocalhost: text.includes('localhost'),
      hasVercelApp: text.includes('vercel.app'),
      hasProdOrigin: text.includes('sinbiroo.co.kr'),
    });
  }
  const dom = parseXmlBatchWithDom(bodies);
  for (const rec of records) {
    rec.dom = dom[rec.route];
  }
  return { records, bodies };
}

function compareHttpXmlToBaseline(bodies) {
  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
  const childRoutes = XML_ROUTES.slice(1);
  const allHttpEntries = [];
  const perGroupCount = {};
  const byLastmod = {};
  let doubleEncodedV1 = 0;

  for (const r of childRoutes) {
    const list = extractUrlEntriesFromXml(bodies[r]);
    perGroupCount[r] = list.length;
    for (const item of list) {
      allHttpEntries.push(item);
      const lmKey = item.lastmod ?? 'OMITTED';
      byLastmod[lmKey] = (byLastmod[lmKey] || 0) + 1;
      if (r === '/sitemap-legacy.xml' && item.loc?.includes('%25')) doubleEncodedV1++;
    }
  }

  const baseByLoc = new Map(baseline.entries.map((e) => [e.loc, e]));
  const httpByLoc = new Map();
  let duplicates = 0;
  for (const e of allHttpEntries) {
    if (httpByLoc.has(e.loc)) duplicates++;
    httpByLoc.set(e.loc, e);
  }

  let missing = 0;
  let extra = 0;
  let priorityMismatches = 0;
  let changefreqMismatches = 0;

  for (const [loc, b] of baseByLoc) {
    const h = httpByLoc.get(loc);
    if (!h) {
      missing++;
      continue;
    }
    if (h.priority !== b.priority) priorityMismatches++;
    if (h.changefreq !== b.changefreq) changefreqMismatches++;
  }
  for (const loc of httpByLoc.keys()) {
    if (!baseByLoc.has(loc)) extra++;
  }

  const indexHasLastmod = bodies['/sitemap.xml'].includes('<lastmod>');
  const indexHasPriority = bodies['/sitemap.xml'].includes('<priority>');
  const indexHasChangefreq = bodies['/sitemap.xml'].includes('<changefreq>');

  return {
    baselineTotal: baseline.entries.length,
    httpTotal: allHttpEntries.length,
    httpUnique: httpByLoc.size,
    duplicates,
    missing,
    extra,
    priorityMismatches,
    changefreqMismatches,
    doubleEncodedV1,
    perGroupCount,
    byLastmod,
    indexHasLastmod,
    indexHasPriority,
    indexHasChangefreq,
    allHttpEntries,
  };
}

function inspectHtml(html) {
  const rm =
    html.match(/<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']robots["']/i);
  const cm =
    html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) ||
    html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i);
  const tm = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const h1m = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const hasTel = /href=["']tel:[^"']+["']/i.test(html);
  return {
    metaRobots: rm ? rm[1] : '(none=index,follow)',
    canonical: cm ? cm[1] : null,
    hasTitle: Boolean(tm && tm[1].trim().length > 0),
    hasH1: Boolean(h1m && h1m[1].replace(/<[^>]+>/g, '').trim().length > 0),
    hasTel,
  };
}

async function verifySpecialRoutes(baseOrigin) {
  const checks = [
    '/robots.txt',
    '/rss.xml',
    '/sitemap-seoul',
    '/sitemap-gyeonggi',
    '/sitemap-incheon',
    '/sitemap-check',
    '/?k=%EA%B0%95%EC%84%9C%EA%B5%AC-%EC%B0%BD%ED%8B%80%EC%BD%94%ED%82%B9',
    '/?k=%EA%B0%95%EC%84%9C%EA%B5%AC-%EB%B9%97%EB%AC%BC%EB%88%84%EC%88%98',
    '/?k=%EA%B0%88%ED%98%84%EB%8F%99-%EC%B0%BD%ED%8B%80%EC%BD%94%ED%82%B9',
  ];
  const out = [];
  for (const p of checks) {
    const res = await fetch(`${baseOrigin}${p}`, { redirect: 'manual' });
    const body = await res.text();
    const rec = {
      path: p,
      status: res.status,
      contentType: res.headers.get('content-type'),
      location: res.headers.get('location'),
      xRobotsTag: res.headers.get('x-robots-tag'),
    };
    if (p === '/robots.txt') {
      rec.body = body.trim();
    } else if (p === '/rss.xml') {
      rec.bytes = Buffer.byteLength(body, 'utf8');
      rec.hasRssTag = body.includes('<rss');
    } else if (res.status === 200) {
      Object.assign(rec, inspectHtml(body));
    }
    out.push(rec);
  }
  return out;
}

async function runFullHtmlRegression(baseOrigin, allHttpEntries, concurrency = 12) {
  const t0 = Date.now();
  const total = allHttpEntries.length;
  let idx = 0;
  let ok200 = 0;
  let non200 = 0;
  let canonicalMismatch = 0;
  let noindexCount = 0;
  let missingTitle = 0;
  let missingH1 = 0;
  let missingTel = 0;
  const sampleIssues = [];

  async function worker() {
    while (idx < total) {
      const i = idx++;
      const entry = allHttpEntries[i];
      const rel = entry.loc.slice('https://sinbiroo.co.kr'.length) || '/';
      try {
        const res = await fetch(`${baseOrigin}${rel}`, { redirect: 'manual' });
        if (res.status !== 200) {
          non200++;
          if (sampleIssues.length < 15) {
            sampleIssues.push({ loc: entry.loc, status: res.status, location: res.headers.get('location') });
          }
          continue;
        }
        ok200++;
        const html = await res.text();
        const info = inspectHtml(html);
        const xRobots = res.headers.get('x-robots-tag');
        const expectedCanon = entry.loc;
        // Root canonical may be https://sinbiroo.co.kr or https://sinbiroo.co.kr/
        const canonOk =
          info.canonical === expectedCanon ||
          (expectedCanon === 'https://sinbiroo.co.kr' && info.canonical === 'https://sinbiroo.co.kr/');
        if (!canonOk) {
          canonicalMismatch++;
          if (sampleIssues.length < 15) {
            sampleIssues.push({ loc: entry.loc, issue: 'canonicalMismatch', got: info.canonical });
          }
        }
        if ((info.metaRobots && info.metaRobots.toLowerCase().includes('noindex')) || (xRobots && xRobots.toLowerCase().includes('noindex'))) {
          noindexCount++;
          if (sampleIssues.length < 15) {
            sampleIssues.push({ loc: entry.loc, issue: 'noindex', metaRobots: info.metaRobots, xRobots });
          }
        }
        if (!info.hasTitle) missingTitle++;
        if (!info.hasH1) missingH1++;
        if (!info.hasTel) missingTel++;
      } catch (err) {
        non200++;
        if (sampleIssues.length < 15) {
          sampleIssues.push({ loc: entry.loc, issue: 'fetchError', error: err.message });
        }
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return {
    checked: total,
    ok200,
    non200,
    canonicalMismatch,
    noindexCount,
    missingTitle,
    missingH1,
    missingTel,
    elapsedSec: Math.round(((Date.now() - t0) / 1000) * 10) / 10,
    sampleIssues,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const getArg = (p, def) => {
    const f = args.find((a) => a.startsWith(`${p}=`));
    return f ? f.slice(p.length + 1) : def;
  };
  const port = getArg('--port', '3104');
  const mode = getArg('--mode', 'xml-only');
  const baseOrigin = `http://127.0.0.1:${port}`;

  const { records, bodies } = await fetchXmlEndpoints(baseOrigin);
  const out = { mode, port, xmlEndpoints: records };

  if (mode === 'preview') {
    const robotsRes = await fetch(`${baseOrigin}/robots.txt`, { redirect: 'manual' });
    out.previewRobots = {
      status: robotsRes.status,
      xRobotsTag: robotsRes.headers.get('x-robots-tag'),
      body: (await robotsRes.text()).trim(),
    };
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  const cmp = compareHttpXmlToBaseline(bodies);
  const { allHttpEntries, ...cmpSummary } = cmp;
  out.baselineComparison = cmpSummary;

  if (mode === 'prod-full') {
    out.specialRoutes = await verifySpecialRoutes(baseOrigin);
    out.htmlRegression = await runFullHtmlRegression(baseOrigin, allHttpEntries, 12);
  }

  console.log(JSON.stringify(out, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
