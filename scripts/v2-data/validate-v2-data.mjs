import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const WORKSPACE = process.cwd();
const V2_DIR = path.join(WORKSPACE, 'src', 'data', 'v2');
const EXPORT_DIR =
  process.env.RAINGUARD_EXPORT_DIR ||
  'C:\\Users\\wogus\\.gemini\\antigravity\\brain\\78d6caf4-7f25-472f-8b50-21cdb07c97ce\\audit_exports';

const results = {
  executedAt: new Date().toISOString(),
  totalTests: 0,
  passed: 0,
  failed: 0,
  suites: {},
  failures: [],
};

function runTest(suite, name, fn) {
  results.totalTests++;
  if (!results.suites[suite]) results.suites[suite] = { total: 0, passed: 0, failed: 0 };
  results.suites[suite].total++;
  try {
    fn();
    results.passed++;
    results.suites[suite].passed++;
  } catch (err) {
    results.failed++;
    results.suites[suite].failed++;
    results.failures.push({ suite, name, message: err.message });
  }
}

function loadJson(file) {
  return JSON.parse(fs.readFileSync(path.join(V2_DIR, file), 'utf8'));
}

function parseCsvRows(filePath) {
  const txt = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const lines = txt.split(/\r?\n/).filter(Boolean);
  const parseLine = (line) => {
    const res = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (inQ) {
        if (c === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (c === '"') inQ = false;
        else cur += c;
      } else if (c === '"') inQ = true;
      else if (c === ',') {
        res.push(cur);
        cur = '';
      } else cur += c;
    }
    res.push(cur);
    return res;
  };
  const header = parseLine(lines[0]);
  const rows = lines.slice(1).map((l) => parseLine(l));
  return { header, rows };
}

const regions = loadJson('regions.data.json');
const sourceMapping = loadJson('region-source-mapping.json');
const ambiguity = loadJson('region-ambiguity.json');
const coverage = loadJson('service-coverage.json');
const candidates = loadJson('page-candidates.json');
const migration = loadJson('url-migration.json');

const contactPolicySrc = fs.readFileSync(path.join(V2_DIR, 'contact-policy.registry.ts'), 'utf8');
const servicesSrc = fs.readFileSync(path.join(V2_DIR, 'services.registry.ts'), 'utf8');

// ---------------------------------------------------------------------------
// Suite A: Service Registry & Contact Policy
// ---------------------------------------------------------------------------
runTest('A_SERVICE_REGISTRY', '6 representative services S01~S06 defined', () => {
  const { rows } = parseCsvRows(path.join(EXPORT_DIR, 'RAINGUARD_V2_SERVICE_REGISTRY_V1.0.csv'));
  assert.equal(rows.length, 6);
  const codes = rows.map((r) => r[0]);
  assert.deepEqual(codes, ['S01', 'S02', 'S03', 'S04', 'S05', 'S06']);
});

runTest('A_SERVICE_REGISTRY', 'No duplicate serviceId or slug', () => {
  const { rows } = parseCsvRows(path.join(EXPORT_DIR, 'RAINGUARD_V2_SERVICE_REGISTRY_V1.0.csv'));
  assert.equal(new Set(rows.map((r) => r[1])).size, 6);
  assert.equal(new Set(rows.map((r) => r[2])).size, 6);
});

runTest('A_SERVICE_REGISTRY', 'S01=CT01, S02~S06=CT02, all enableKakao=true', () => {
  const { rows } = parseCsvRows(path.join(EXPORT_DIR, 'RAINGUARD_V2_SERVICE_REGISTRY_V1.0.csv'));
  assert.equal(rows[0][4], 'CT01');
  for (let i = 1; i < 6; i++) assert.equal(rows[i][4], 'CT02');
  for (const r of rows) assert.equal(r[11], 'true');
});

runTest('A_SERVICE_REGISTRY', '010-8460-1530 excluded from active contact policy', () => {
  assert.ok(contactPolicySrc.includes("EXCLUDED_LEGACY_PHONES = ['010-8460-1530']"));
  assert.ok(!contactPolicySrc.includes("phone: '010-8460-1530'"));
  assert.ok(contactPolicySrc.includes("DEFAULT_CONTACT_PROFILE_ID: ContactProfileId = 'CT02'"));
});

runTest('A_SERVICE_REGISTRY', 'S06 exterior-painting has no borrowed portfolio cases', () => {
  const { rows } = parseCsvRows(path.join(EXPORT_DIR, 'RAINGUARD_V2_SERVICE_REGISTRY_V1.0.csv'));
  const s06 = rows.find((r) => r[0] === 'S06');
  assert.equal(s06[8], '');
  assert.ok(servicesSrc.includes('existingPortfolioIds: []'));
});

// ---------------------------------------------------------------------------
// Suite B: Region Master
// ---------------------------------------------------------------------------
const regionById = new Map(regions.map((r) => [r.regionId, r]));

runTest('B_REGION_MASTER', 'regionId uniqueness (0 duplicates)', () => {
  assert.equal(regionById.size, regions.length);
});

runTest('B_REGION_MASTER', 'All non-SIDO regions have existing parentRegionId and 0 cycles', () => {
  for (const r of regions) {
    if (r.level === 'SIDO') {
      assert.equal(r.parentRegionId, null);
    } else {
      assert.ok(r.parentRegionId && regionById.has(r.parentRegionId), `Missing parent for ${r.regionId}`);
      // cycle check
      const seen = new Set([r.regionId]);
      let cur = r.parentRegionId;
      while (cur) {
        assert.ok(!seen.has(cur), `Cycle detected at ${cur}`);
        seen.add(cur);
        cur = regionById.get(cur)?.parentRegionId || null;
      }
    }
  }
});

runTest('B_REGION_MASTER', 'Yangcheon-gu restored with 3 official legal dongs', () => {
  assert.ok(regionById.has('seoul-yangcheongu'));
  assert.ok(regionById.has('seoul-yangcheongu-mokdong'));
  assert.ok(regionById.has('seoul-yangcheongu-sinjeongdong'));
  assert.ok(regionById.has('seoul-yangcheongu-sinwoldong'));
});

runTest('B_REGION_MASTER', 'Homonymous dongs separated into distinct regionIds (e.g. 신사동 x3)', () => {
  const sinsa = regions.filter((r) => r.name === '신사동');
  assert.equal(sinsa.length, 3);
  assert.ok(regionById.has('seoul-gangnamgu-sinsadong'));
  assert.ok(regionById.has('seoul-eunpyeonggu-sinsadong'));
  assert.ok(regionById.has('seoul-gwanakgu-sinsadong'));
});

runTest('B_REGION_MASTER', 'Incheon 2026-07 9 districts present and 1:N legacy districts isolated', () => {
  for (const slug of ['jemulpogu', 'yeongjonggu', 'michuholgu', 'yeonsugu', 'namdonggu', 'bupyeonggu', 'gyeyanggu', 'seohaegu', 'geomdangu']) {
    assert.ok(regionById.has(`incheon-${slug}`), `Missing incheon-${slug}`);
  }
  const inc1ToN = ambiguity.filter((a) => a.ambiguityCategory === 'INCHEON_REORG_1_TO_N');
  assert.equal(inc1ToN.length, 2);
});

runTest('B_REGION_MASTER', 'Bucheon 2024 3 general districts (원미/소사/오정구) represented', () => {
  assert.ok(regionById.has('gyeonggi-bucheon-wonmigu'));
  assert.ok(regionById.has('gyeonggi-bucheon-sosagu'));
  assert.ok(regionById.has('gyeonggi-bucheon-ojeonggu'));
});

runTest('B_REGION_MASTER', 'All 702 raw source entries tracked in source mapping', () => {
  assert.equal(sourceMapping.length, 702);
});

// ---------------------------------------------------------------------------
// Suite C: Page Candidates & URL Uniqueness
// ---------------------------------------------------------------------------
const candById = new Map(candidates.map((c) => [c.pageId, c]));
const VALID_PATH = /^\/$|^(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)+$/;

runTest('C_PAGE_CANDIDATES', 'pageId and canonicalPathCandidate uniqueness (0 collisions)', () => {
  assert.equal(candById.size, candidates.length);
  const paths = new Set(candidates.map((c) => c.canonicalPathCandidate));
  assert.equal(paths.size, candidates.length);
  for (const c of candidates) {
    assert.ok(VALID_PATH.test(c.canonicalPathCandidate), `Invalid path: ${c.canonicalPathCandidate}`);
  }
});

runTest('C_PAGE_CANDIDATES', 'All candidates strictly UNPUBLISHED_CANDIDATE and S05 not auto-expanded', () => {
  for (const c of candidates) {
    assert.equal(c.publicationStatus, 'UNPUBLISHED_CANDIDATE');
  }
  const s05Regional = candidates.filter((c) => c.pageType === 'SERVICE_AREA' && c.serviceId === 'roof-waterproofing');
  assert.equal(s05Regional.length, 0);
});

// ---------------------------------------------------------------------------
// Suite D: URL Migration Registry & Contact Integrity
// ---------------------------------------------------------------------------
const ALLOWED_MAPPING_TYPES = new Set(['ONE_TO_ONE', 'MANY_TO_ONE', 'AMBIGUOUS', 'NO_EQUIVALENT', 'UNCHANGED']);
const ALLOWED_ACTIONS = new Set(['KEEP', 'REDIRECT', 'MERGE', 'REVIEW', 'RETIRE', 'FIX_BROKEN_REFERENCE']);

runTest('D_MIGRATION_REGISTRY', 'Tracks all 6,909 legacy inventory rows with 0 duplicate legacyUrl', () => {
  assert.equal(migration.length, 6909);
  const uniqueUrls = new Set(migration.map((m) => m.legacyUrl));
  assert.equal(uniqueUrls.size, 6909);
});

runTest('D_MIGRATION_REGISTRY', 'Only allowed mappingType and migrationAction values used (no mappingType=REVIEW)', () => {
  for (const m of migration) {
    assert.ok(ALLOWED_MAPPING_TYPES.has(m.mappingType), `Invalid mappingType: ${m.mappingType}`);
    assert.ok(ALLOWED_ACTIONS.has(m.migrationAction), `Invalid migrationAction: ${m.migrationAction}`);
  }
});

runTest('D_MIGRATION_REGISTRY', 'Zero active redirects in STEP 04', () => {
  const active = migration.filter((m) => m.redirectStatus !== 'INACTIVE');
  assert.equal(active.length, 0);
});

runTest('D_MIGRATION_REGISTRY', 'Zero contact conflicts and zero rain-leak CT01 auto-mappings', () => {
  const conflicts = migration.filter((m) => m.contactCompatibility === 'CONFLICT');
  assert.equal(conflicts.length, 0);
  const rainLeaks = migration.filter((m) => m.legacyService === '빗물누수');
  assert.equal(rainLeaks.length, 675);
  for (const r of rainLeaks) {
    assert.equal(r.requiredContactProfileId, 'CT02');
    assert.notEqual(r.targetServiceId, 'window-caulking');
    assert.notEqual(r.targetContactProfileId, 'CT01');
  }
});

runTest('D_MIGRATION_REGISTRY', 'All targetPageId references exist in PageDocument Candidates', () => {
  for (const m of migration) {
    if (m.targetPageId) {
      assert.ok(candById.has(m.targetPageId), `Missing targetPageId: ${m.targetPageId}`);
    }
  }
});

// ---------------------------------------------------------------------------
// Suite E: External CSV Field-Count & Schema Integrity (all 9 CSVs)
// ---------------------------------------------------------------------------
const CSV_SPECS = [
  ['RAINGUARD_V2_SERVICE_REGISTRY_V1.0.csv', 12],
  ['RAINGUARD_V2_REGION_MASTER_V1.0.csv', 18],
  ['RAINGUARD_V2_REGION_SOURCE_MAPPING_V1.0.csv', 12],
  ['RAINGUARD_V2_REGION_REVIEW_QUEUE_V1.0.csv', 7],
  ['RAINGUARD_V2_SERVICE_COVERAGE_V1.0.csv', 9],
  ['RAINGUARD_V2_PAGE_CANDIDATES_V1.0.csv', 11],
  ['RAINGUARD_V2_URL_MIGRATION_REGISTRY_V1.0.csv', 24],
  ['RAINGUARD_V2_RAIN_LEAK_MAPPING_REVIEW_V1.0.csv', 13],
  ['RAINGUARD_V2_OPERATOR_DECISION_REGISTER_V1.3.csv', 11],
];

for (const [csvFile, expectedCols] of CSV_SPECS) {
  runTest('E_CSV_INTEGRITY', `${csvFile} has exactly ${expectedCols} columns on every row`, () => {
    const { header, rows } = parseCsvRows(path.join(EXPORT_DIR, csvFile));
    assert.equal(header.length, expectedCols, `Header cols mismatch in ${csvFile}`);
    for (let i = 0; i < rows.length; i++) {
      assert.equal(rows[i].length, expectedCols, `Row ${i + 2} cols mismatch in ${csvFile}`);
    }
  });
}

runTest('E_CSV_INTEGRITY', 'Operator Decision Register V1.3 P02 approvalStatus is CONFIRMED', () => {
  const { rows } = parseCsvRows(path.join(EXPORT_DIR, 'RAINGUARD_V2_OPERATOR_DECISION_REGISTER_V1.3.csv'));
  const p02 = rows.find((r) => r[0] === 'P02');
  assert.ok(p02);
  assert.equal(p02[7], 'CONFIRMED');
  assert.equal(p02[8], 'DATA_VERIFICATION_REQUIRED');
});

// Save validation results JSON
const outJson = path.join(EXPORT_DIR, 'RAINGUARD_V2_STEP04_VALIDATION_RESULTS.json');
fs.writeFileSync(outJson, JSON.stringify(results, null, 2), 'utf8');
console.log(JSON.stringify(results, null, 2));

if (results.failed > 0) {
  process.exit(1);
}
