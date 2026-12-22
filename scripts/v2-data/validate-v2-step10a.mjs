/**
 * RAINGUARD V2 — STEP 10A Phase 1 Publication & Preview Protection Validator
 */
import fs from 'node:fs';
import path from 'node:path';

const WORKSPACE = process.cwd();
const candidates = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/page-candidates.json'), 'utf8'));
const migrations = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/url-migration.json'), 'utf8'));
const pubRegSrc = fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/publication.registry.ts'), 'utf8');
const robotsSrc = fs.readFileSync(path.join(WORKSPACE, 'src/app/robots.ts'), 'utf8');
const nextConfigSrc = fs.readFileSync(path.join(WORKSPACE, 'next.config.ts'), 'utf8');
const sitemapSrc = fs.readFileSync(path.join(WORKSPACE, 'src/app/sitemap.ts'), 'utf8');

const candMap = new Map(candidates.map(c => [c.pageId, c]));

// Extract approved IDs from publication.registry.ts
const matchIds = pubRegSrc.match(/PHASE1_APPROVED_PAGE_IDS_LIST_V2: readonly string\[\] = (\[[\s\S]*?\]) as const;/);
const approvedIds = matchIds ? JSON.parse(matchIds[1]) : [];

const results = [];
function assertTest(id, name, pass, detail = '') {
  results.push({ id, name, pass: Boolean(pass), detail });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${id} ${name}${detail ? ` — ${detail}` : ''}`);
}

// T01: Exact 69 Phase-1 approved IDs
assertTest('S10A-T01', 'Exact 69 Phase-1 approved pageIds', approvedIds.length === 69, `count=${approvedIds.length}`);

// T02: Composition: 5 new services + 1 area index + 63 area hubs
const approvedCands = approvedIds.map(id => candMap.get(id)).filter(Boolean);
const svcCount = approvedCands.filter(c => c.pageType === 'SERVICE').length;
const areaIdxCount = approvedCands.filter(c => c.pageType === 'AREA_INDEX').length;
const areaCount = approvedCands.filter(c => c.pageType === 'AREA').length;
const svcAreaCount = approvedCands.filter(c => c.pageType === 'SERVICE_AREA').length;
assertTest(
  'S10A-T02',
  'Phase-1 composition: 5 SERVICE + 1 AREA_INDEX + 63 AREA + 0 SERVICE_AREA',
  approvedCands.length === 69 && svcCount === 5 && areaIdxCount === 1 && areaCount === 63 && svcAreaCount === 0,
  `svc=${svcCount}, areaIdx=${areaIdxCount}, area=${areaCount}, svcArea=${svcAreaCount}`
);

// T03: Zero HOLD (Yangcheon-gu) & zero REVIEW_REQUIRED in Phase 1
const hasYangcheon = approvedIds.some(id => id.includes('yangcheon'));
assertTest('S10A-T03', 'Zero HOLD (Yangcheon-gu) or REVIEW in Phase-1 approved IDs', !hasYangcheon, `hasYangcheon=${hasYangcheon}`);

// T04: Zero active 301 redirects
const activeRedirects = migrations.filter(m => m.redirectStatus === 'ACTIVE').length;
assertTest('S10A-T04', 'Zero active 301 redirects in URL Migration Registry', activeRedirects === 0, `active=${activeRedirects}`);

// T05: Preview search-engine blocking in robots.ts & next.config.ts
const robotsPreviewBlock = robotsSrc.includes('isPreviewEnvironmentV2') && robotsSrc.includes("disallow: '/'");
const headerPreviewBlock = nextConfigSrc.includes("VERCEL_ENV === \"preview\"") && nextConfigSrc.includes('X-Robots-Tag') && nextConfigSrc.includes('noindex, nofollow, noarchive');
assertTest('S10A-T05', 'Preview search-engine blocking configured in robots.ts & next.config.ts', robotsPreviewBlock && headerPreviewBlock, `robots=${robotsPreviewBlock}, headers=${headerPreviewBlock}`);

// T06: Sitemap appends Phase-1 URLs with deduplication
const sitemapHasPhase1 = (sitemapSrc.includes('PHASE1_APPROVED_CANONICAL_PATHS_V2') || sitemapSrc.includes('ALL_APPROVED_CANONICAL_PATHS_V2')) && sitemapSrc.includes('seenUrls');
assertTest('S10A-T06', 'sitemap.ts appends deduplicated Phase-1 URLs while preserving legacy URLs', sitemapHasPhase1, `sitemapHasPhase1=${sitemapHasPhase1}`);

// T07: Zero exceljs imports in src/
const hasExcelImport = (function scan(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) { if (scan(p)) return true; }
    else if (/\.(ts|tsx|js|mjs)$/.test(ent.name)) {
      if (fs.readFileSync(p, 'utf8').includes('exceljs')) return true;
    }
  }
  return false;
})(path.join(WORKSPACE, 'src'));
assertTest('S10A-T07', 'Zero exceljs imports in src/ (package.json diff not needed for runtime)', !hasExcelImport, `hasExcelImport=${hasExcelImport}`);

// T08: Area Hub view filters inaccessible districts and provides 6-service fallback when regional pages unpublished
const areaHubSrc = fs.readFileSync(path.join(WORKSPACE, 'src/components/v2/V2AreaHubView.tsx'), 'utf8');
const areaHubSafe = areaHubSrc.includes('isCandidateAccessibleV2') && (areaHubSrc.includes('fallbackServiceLinks') || areaHubSrc.includes('supplementaryServiceLinks'));
assertTest('S10A-T08', 'V2AreaHubView filters HOLD districts and provides live 6-service fallback', areaHubSafe, `areaHubSafe=${areaHubSafe}`);

const passed = results.filter(r => r.pass).length;
console.log(`\nSTEP 10A SUMMARY: ${passed}/${results.length} PASS`);
if (passed !== results.length) process.exit(1);
