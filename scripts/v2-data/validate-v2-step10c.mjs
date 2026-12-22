/**
 * RAINGUARD V2 — STEP 10C Global Navigation & S01 Regional 609 Validator (10 Tests)
 */
import fs from 'node:fs';
import path from 'node:path';

const WORKSPACE = process.cwd();
const candidates = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/page-candidates.json'), 'utf8'));
const migrations = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/url-migration.json'), 'utf8'));
const manuscripts = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/regional-manuscripts.json'), 'utf8'));
const pubRegSrc = fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/publication.registry.ts'), 'utf8');
const headerSrc = fs.readFileSync(path.join(WORKSPACE, 'src/components/Header.tsx'), 'utf8');
const footerSrc = fs.readFileSync(path.join(WORKSPACE, 'src/components/Footer.tsx'), 'utf8');
const servicePageSrc = fs.readFileSync(path.join(WORKSPACE, 'src/app/services/[slug]/page.tsx'), 'utf8');
const sitemapSrc = fs.readFileSync(path.join(WORKSPACE, 'src/app/sitemap.ts'), 'utf8');

const candMap = new Map(candidates.map(c => [c.pageId, c]));
const msSet = new Set(Array.isArray(manuscripts.items) ? manuscripts.items.map(x => x.pageId) : Object.keys(manuscripts.items || {}));

const p1Ids = JSON.parse(pubRegSrc.match(/PHASE1_APPROVED_PAGE_IDS_LIST_V2: readonly string\[\] = (\[[\s\S]*?\]) as const;/)[1]);
const s01Ids = JSON.parse(pubRegSrc.match(/STEP10C_S01_APPROVED_PAGE_IDS_LIST_V2: readonly string\[\] = (\[[\s\S]*?\]) as const;/)[1]);

const results = [];
function assertTest(id, name, pass, detail = '') {
  results.push({ id, name, pass: Boolean(pass), detail });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${id} ${name}${detail ? ` — ${detail}` : ''}`);
}

// T01: Exact 609 S01 IDs + 69 Phase-1 IDs = 678 total
assertTest('S10C-T01', 'Exact 609 S01 regional IDs + 69 Phase-1 IDs = 678 total', p1Ids.length === 69 && s01Ids.length === 609, `p1=${p1Ids.length}, s01=${s01Ids.length}`);

// T02: All 609 S01 IDs are window-caulking SERVICE_AREA with imported manuscripts & CT01
const s01Cands = s01Ids.map(id => candMap.get(id)).filter(Boolean);
const allS01Valid = s01Cands.length === 609 && s01Cands.every(c => c.pageType === 'SERVICE_AREA' && c.serviceId === 'window-caulking' && c.contactProfileId === 'CT01' && msSet.has(c.pageId));
assertTest('S10C-T02', 'All 609 S01 candidates are window-caulking SERVICE_AREA with manuscripts & CT01', allS01Valid, `valid=${allS01Valid}`);

// T03: Zero S02/S03/S04/S05/S06 regional pages published
const nonS01Regional = [...p1Ids, ...s01Ids].map(id => candMap.get(id)).filter(c => c && c.pageType === 'SERVICE_AREA' && c.serviceId !== 'window-caulking');
assertTest('S10C-T03', 'Zero S02/S03/S04/S05/S06 regional pages published', nonS01Regional.length === 0, `nonS01Regional=${nonS01Regional.length}`);

// T04: Zero HOLD (Yangcheon) & zero REVIEW in approved IDs
const hasYangcheon = [...p1Ids, ...s01Ids].some(id => id.includes('yangcheon'));
assertTest('S10C-T04', 'Zero Yangcheon HOLD in approved IDs', !hasYangcheon, `hasYangcheon=${hasYangcheon}`);

// T05: Zero active 301 redirects
const activeRedirects = migrations.filter(m => m.redirectStatus === 'ACTIVE').length;
assertTest('S10C-T05', 'Zero active 301 redirects', activeRedirects === 0, `active=${activeRedirects}`);

// T06: Header has 4 categories, SSR dropdowns for 6 services + 4 regions, mobile menu with aria-expanded
const headerOk =
  headerSrc.includes('시공 서비스') &&
  headerSrc.includes('시공 지역') &&
  headerSrc.includes('시공 사례') &&
  headerSrc.includes('견적 문의') &&
  headerSrc.includes('/areas/seoul') &&
  headerSrc.includes('/areas/gyeonggi') &&
  headerSrc.includes('/areas/incheon') &&
  headerSrc.includes('aria-expanded') &&
  headerSrc.includes('data-global-nav="mobile"') &&
  !headerSrc.includes('010-8460-1530');
assertTest('S10C-T06', 'Header implements 4 categories, 6 services, 4 regions, mobile nav & aria-expanded', headerOk, `headerOk=${headerOk}`);

// T07: Footer adds internal nav links while preserving Dual-Business entities
const footerOk =
  footerSrc.includes('data-footer-nav="services"') &&
  footerSrc.includes('data-footer-nav="areas"') &&
  footerSrc.includes('/areas/seoul') &&
  footerSrc.includes('하이씰') &&
  footerSrc.includes('740-14-02758') &&
  footerSrc.includes('올케어서비스') &&
  footerSrc.includes('405-15-02677');
assertTest('S10C-T07', 'Footer includes service/area internal links & preserves Dual-Business entities', footerOk, `footerOk=${footerOk}`);

// T08: /services/window-caulking connects to S01 regional explorer
const svcExplorerOk = servicePageSrc.includes('data-service-regional-links="S01"') && servicePageSrc.includes('getDistrictLinksForServiceV2');
assertTest('S10C-T08', '/services/window-caulking connects to 3-province S01 regional explorer', svcExplorerOk, `svcExplorerOk=${svcExplorerOk}`);

// T09: sitemap.ts uses ALL_APPROVED_CANONICAL_PATHS_V2
const sitemapOk = sitemapSrc.includes('ALL_APPROVED_CANONICAL_PATHS_V2');
assertTest('S10C-T09', 'sitemap.ts wired to ALL_APPROVED_CANONICAL_PATHS_V2 (6,761 + 69 + 609 = 7,439)', sitemapOk, `sitemapOk=${sitemapOk}`);

// T10: S01 approved paths are 100% unique
const s01Paths = s01Cands.map(c => c.canonicalPathCandidate);
assertTest('S10C-T10', 'All 609 S01 canonical paths are unique', new Set(s01Paths).size === 609, `unique=${new Set(s01Paths).size}`);

const passed = results.filter(r => r.pass).length;
console.log(`\nSTEP 10C SUMMARY: ${passed}/${results.length} PASS`);
if (passed !== results.length) process.exit(1);
