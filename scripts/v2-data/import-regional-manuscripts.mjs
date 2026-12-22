import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import Module from 'node:module';

/**
 * Rainguard V2.0 SIMPLE_7 Regional Manuscript Import Engine (STEP 08)
 * Adapted from Teumsaecare V2.0 lib/content/simple-content-engine.ts & gemini-import-engine.ts.
 *
 * Modes:
 *   --dry-run   : Full 15-point integrity check + batch reconciliation + Dry-run (0 workspace writes)
 *   --apply     : Backup + apply 3 manuscript fields ONLY (displayHeading, paragraphs, consultCardItems)
 *                 to isolated src/data/v2/regional-manuscripts.json + idempotency check
 *   --rollback  : Restore src/data/v2/regional-manuscripts.json from latest STEP 08 backup
 */

const WORKSPACE = process.cwd();
const requireFromWs = Module.createRequire(path.join(WORKSPACE, 'package.json'));
const ExcelJS = requireFromWs('exceljs');

const MANUSCRIPT_DIR = 'C:\\Users\\wogus\\OneDrive\\Desktop\\★홈페이지 이미지\\로프\\1. 레인가드(서울,인천)\\V2\\원고';
const EXPORT_DIR =
  'C:\\Users\\wogus\\.gemini\\antigravity\\brain\\78d6caf4-7f25-472f-8b50-21cdb07c97ce\\audit_exports';
const BACKUP_DIR = path.join(EXPORT_DIR, 'backups_step08');

const FULL_XLSX = path.join(MANUSCRIPT_DIR, 'RAINGUARD_STEP07C_FULL_CONTENT_V1.0.xlsx');
const INPUT_SSOT_XLSX = path.join(EXPORT_DIR, 'RAINGUARD_STEP07A_GEMINI_INPUT_V1.0.xlsx');
const PRIOR_BATCH_FILES = [
  'RAINGUARD_STEP07B_GEMINI_TEST_5_COMPLETED.xlsx',
  'RAINGUARD_STEP07C_BATCH_001_COMPLETED.xlsx',
  'RAINGUARD_STEP07C_BATCH_002_COMPLETED.xlsx',
  'RAINGUARD_STEP07C_BATCH_003_COMPLETED.xlsx',
  'RAINGUARD_STEP07C_BATCH_004_COMPLETED.xlsx',
  'RAINGUARD_STEP07C_BATCH_005_COMPLETED.xlsx',
  'RAINGUARD_STEP07C_BATCH_006_COMPLETED.xlsx',
];
const BATCH_007_FILE = 'RAINGUARD_STEP07C_BATCH_007_COMPLETED.xlsx';

const OUT_JSON_PATH = path.join(WORKSPACE, 'src', 'data', 'v2', 'regional-manuscripts.json');
const SIMPLE_HEADERS = [
  'page_id',
  'region_name',
  'service_name',
  'related_keywords',
  'section_title',
  'section_body',
  'preparation_items',
];
const OTHER_BRANDS = ['틈새케어', '올케어 탄성코트', '올케어탄성코트'];

const args = new Set(process.argv.slice(2));
const mode = args.has('--apply') ? 'apply' : args.has('--rollback') ? 'rollback' : 'dry-run';

function sha256Text(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex').toUpperCase();
}
function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
}
function cellToString(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((t) => t.text ?? '').join('');
    }
    if ('result' in val) return String(val.result ?? '');
    if ('text' in val) return String(val.text ?? '');
  }
  return String(val);
}

async function readSimple7Xlsx(filePath) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  const ws = wb.getWorksheet('CONTENT') || wb.worksheets[0];
  const headers = ws.getRow(1).values.slice(1).map((v) => cellToString(v).trim());
  const rows = [];
  let formulaCells = 0;
  let externalRefs = 0;

  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const vals = [];
    let allEmpty = true;
    for (let c = 1; c <= 7; c++) {
      const raw = row.getCell(c).value;
      if (raw && typeof raw === 'object' && 'formula' in raw) formulaCells += 1;
      const s = cellToString(raw);
      if (s.trim() !== '') allEmpty = false;
      if (s.startsWith('=') || (s.includes('[') && s.includes('.xlsx]'))) externalRefs += 1;
      vals.push(s);
    }
    if (allEmpty) continue;
    rows.push({
      rowNumber: r,
      page_id: vals[0].trim(),
      region_name: vals[1].trim(),
      service_name: vals[2].trim(),
      related_keywords: vals[3].trim(),
      section_title: vals[4].trim(),
      section_body: vals[5].replace(/\r\n/g, '\n').trim(),
      preparation_items: vals[6].replace(/\r\n/g, '\n').trim(),
    });
  }
  return { sheetName: ws.name, headers, rows, formulaCells, externalRefs };
}

function parseParagraphs(body) {
  const byBlank = body
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/\n+/g, ' ').trim())
    .filter(Boolean);
  if (byBlank.length >= 2) return byBlank;
  return body
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

function parsePrepItems(raw) {
  return raw
    .split(/\n+/)
    .map((line) => line.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
}

if (mode === 'rollback') {
  const backupFile = path.join(BACKUP_DIR, 'regional-manuscripts.before-step08.json');
  if (fs.existsSync(backupFile)) {
    fs.copyFileSync(backupFile, OUT_JSON_PATH);
    console.log(JSON.stringify({ mode: 'rollback', restoredFrom: backupFile, status: 'PASS' }, null, 2));
  } else {
    fs.writeFileSync(OUT_JSON_PATH, JSON.stringify({ schemaVersion: 'SIMPLE_7_V1', updatedAt: null, items: {} }, null, 2));
    console.log(JSON.stringify({ mode: 'rollback', resetToEmpty: true, status: 'PASS' }, null, 2));
  }
  process.exit(0);
}

// Load Rainguard SSOT (READ-ONLY)
const pageCandidates = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/page-candidates.json'), 'utf8'));
const coverage = JSON.parse(fs.readFileSync(path.join(WORKSPACE, 'src/data/v2/service-coverage.json'), 'utf8'));
const candidateById = new Map(pageCandidates.map((p) => [p.pageId, p]));
const covByKey = new Map(coverage.map((c) => [`${c.serviceId}::${c.regionId}`, c]));

// Read FULL_CONTENT_V1.0.xlsx & INPUT_SSOT_XLSX
const fullData = await readSimple7Xlsx(FULL_XLSX);
const ssotData = await readSimple7Xlsx(INPUT_SSOT_XLSX);

const ssotById = new Map(ssotData.rows.map((r, i) => [r.page_id, { ...r, order: i }]));
const fullById = new Map();
const duplicateIds = [];
for (const r of fullData.rows) {
  if (fullById.has(r.page_id)) duplicateIds.push(r.page_id);
  else fullById.set(r.page_id, r);
}

// Read prior batches (2,405) and batch 007 (632)
const priorMap = new Map();
for (const fname of PRIOR_BATCH_FILES) {
  const b = await readSimple7Xlsx(path.join(MANUSCRIPT_DIR, fname));
  for (const r of b.rows) priorMap.set(r.page_id, { ...r, sourceFile: fname });
}
const batch007 = await readSimple7Xlsx(path.join(MANUSCRIPT_DIR, BATCH_007_FILE));
const batch007Map = new Map(batch007.rows.map((r) => [r.page_id, r]));

// Run 15-point integrity checks
const issues = [];
let protectedFieldMismatches = 0;
let orderMismatches = 0;
let missingEG = 0;
let priorMismatches = 0;
let batch007Mismatches = 0;
let otherBrandHits = [];
let unmappedIds = [];
let reviewHoldTouched = [];
const byService = {};
const validationCsvRows = [];

const SERVICE_NAME_TO_ID = {
  창틀코킹: 'window-caulking',
  옥상방수: 'rooftop-waterproofing',
  외벽방수: 'exterior-wall-waterproofing',
  건물방수: 'building-waterproofing',
  지붕방수: 'roof-waterproofing',
  외벽도색: 'exterior-painting',
};

fullData.rows.forEach((r, idx) => {
  byService[r.service_name] = (byService[r.service_name] || 0) + 1;
  const ssot = ssotById.get(r.page_id);
  const cand = candidateById.get(r.page_id);
  const rowIssues = [];

  if (!ssot) {
    unmappedIds.push(r.page_id);
    rowIssues.push('NOT_IN_SSOT_INPUT');
  } else {
    if (ssot.order !== idx) orderMismatches += 1;
    if (
      ssot.region_name !== r.region_name ||
      ssot.service_name !== r.service_name ||
      ssot.related_keywords !== r.related_keywords
    ) {
      protectedFieldMismatches += 1;
      rowIssues.push('PROTECTED_AD_MISMATCH');
    }
  }

  if (!cand) {
    if (!unmappedIds.includes(r.page_id)) unmappedIds.push(r.page_id);
    rowIssues.push('NOT_IN_PAGE_CANDIDATES');
  } else {
    const cov = covByKey.get(`${cand.serviceId}::${cand.regionId}`);
    if (!cov || cov.coverageStatus !== 'EXISTING_KEYWORD_CONFIRMED') {
      reviewHoldTouched.push(r.page_id);
      rowIssues.push(`NON_READY_COVERAGE:${cov?.coverageStatus}`);
    }
    if (SERVICE_NAME_TO_ID[r.service_name] !== cand.serviceId) {
      rowIssues.push('SERVICE_ID_MISMATCH');
    }
  }

  if (!r.section_title || !r.section_body || !r.preparation_items) {
    missingEG += 1;
    rowIssues.push('MISSING_EG');
  }

  const combinedText = `${r.section_title}\n${r.section_body}\n${r.preparation_items}`;
  for (const b of OTHER_BRANDS) {
    if (combinedText.includes(b)) {
      otherBrandHits.push({ page_id: r.page_id, brand: b });
      rowIssues.push(`OTHER_BRAND:${b}`);
    }
  }

  const prior = priorMap.get(r.page_id);
  if (prior) {
    if (
      prior.section_title !== r.section_title ||
      prior.section_body !== r.section_body ||
      prior.preparation_items !== r.preparation_items
    ) {
      priorMismatches += 1;
      rowIssues.push(`PRIOR_BATCH_MISMATCH:${prior.sourceFile}`);
    }
  }

  const b7 = batch007Map.get(r.page_id);
  if (b7) {
    if (
      b7.section_title !== r.section_title ||
      b7.section_body !== r.section_body ||
      b7.preparation_items !== r.preparation_items
    ) {
      batch007Mismatches += 1;
      rowIssues.push('BATCH007_MISMATCH');
    }
  }

  const paragraphs = parseParagraphs(r.section_body);
  const consultCardItems = parsePrepItems(r.preparation_items);

  if (rowIssues.length > 0) issues.push({ page_id: r.page_id, issues: rowIssues });

  validationCsvRows.push({
    page_id: r.page_id,
    service_name: r.service_name,
    region_name: r.region_name,
    sourceBatch: prior ? prior.sourceFile : b7 ? BATCH_007_FILE : 'UNKNOWN',
    paragraphCount: paragraphs.length,
    prepItemCount: consultCardItems.length,
    protectedFieldsOk: !rowIssues.includes('PROTECTED_AD_MISMATCH'),
    status: rowIssues.length === 0 ? 'PASS' : 'FAIL',
    issues: rowIssues.join('|'),
  });
});

// Check missing SSOT IDs not present in FULL
const missingFromFull = ssotData.rows.filter((r) => !fullById.has(r.page_id)).map((r) => r.page_id);

// Sample check on BATCH 007 (건물방수 & 외벽도색)
const b7ByService = {};
for (const r of batch007.rows) {
  b7ByService[r.service_name] = (b7ByService[r.service_name] || 0) + 1;
}
const b7Samples = [
  ...batch007.rows.filter((r) => r.service_name === '건물방수').slice(0, 3),
  ...batch007.rows.filter((r) => r.service_name === '외벽도색').slice(0, 3),
].map((r) => ({
  page_id: r.page_id,
  region_name: r.region_name,
  service_name: r.service_name,
  section_title: r.section_title,
  paragraphCount: parseParagraphs(r.section_body).length,
  prepItemCount: parsePrepItems(r.preparation_items).length,
}));

const headerOk = JSON.stringify(fullData.headers) === JSON.stringify(SIMPLE_HEADERS);
const dryRunPass =
  headerOk &&
  fullData.sheetName === 'CONTENT' &&
  fullData.rows.length === 3037 &&
  duplicateIds.length === 0 &&
  missingFromFull.length === 0 &&
  unmappedIds.length === 0 &&
  protectedFieldMismatches === 0 &&
  missingEG === 0 &&
  orderMismatches === 0 &&
  priorMismatches === 0 &&
  batch007Mismatches === 0 &&
  fullData.formulaCells === 0 &&
  fullData.externalRefs === 0 &&
  otherBrandHits.length === 0 &&
  reviewHoldTouched.length === 0 &&
  issues.length === 0;

const dryRunReport = {
  executedAt: new Date().toISOString(),
  mode,
  sourceFile: FULL_XLSX,
  sourceSha256: sha256File(FULL_XLSX),
  sheetName: fullData.sheetName,
  headersValid: headerOk,
  totalRows: fullData.rows.length,
  ssotExpectedRows: ssotData.rows.length,
  priorApprovedExpected: priorMap.size,
  batch007Expected: batch007.rows.length,
  byService,
  batch007ByService: b7ByService,
  checks: {
    duplicatePageIds: duplicateIds.length,
    missingFromFull: missingFromFull.length,
    unmappedIds: unmappedIds.length,
    protectedFieldMismatches,
    missingEG,
    orderMismatches,
    priorApprovedMismatches: priorMismatches,
    batch007Mismatches,
    formulaCells: fullData.formulaCells,
    externalRefs: fullData.externalRefs,
    otherBrandHitsCount: otherBrandHits.length,
    reviewHoldTouchedCount: reviewHoldTouched.length,
  },
  protectedChangesPlanned: 0,
  newPagesPublished: 0,
  redirectsActivated: 0,
  batch007Samples: b7Samples,
  dryRunStatus: dryRunPass ? 'PASS' : 'FAIL',
  sampleIssues: issues.slice(0, 20),
};

fs.writeFileSync(
  path.join(EXPORT_DIR, 'RAINGUARD_STEP08_IMPORT_DRY_RUN.json'),
  JSON.stringify(dryRunReport, null, 2),
  'utf8'
);

if (mode === 'dry-run') {
  console.log(JSON.stringify(dryRunReport, null, 2));
  if (!dryRunPass) process.exit(1);
  process.exit(0);
}

// APPLY MODE
if (!dryRunPass) {
  console.error('DRY_RUN_FAILED — aborting apply!');
  console.log(JSON.stringify(dryRunReport, null, 2));
  process.exit(1);
}

fs.mkdirSync(BACKUP_DIR, { recursive: true });
const backupPath = path.join(BACKUP_DIR, 'regional-manuscripts.before-step08.json');
if (fs.existsSync(OUT_JSON_PATH)) {
  fs.copyFileSync(OUT_JSON_PATH, backupPath);
} else {
  fs.writeFileSync(
    backupPath,
    JSON.stringify({ schemaVersion: 'SIMPLE_7_V1', updatedAt: null, items: {} }, null, 2),
    'utf8'
  );
}

const buildStorePayload = () => {
  const items = {};
  for (const r of fullData.rows) {
    const displayHeading = r.section_title;
    const paragraphs = parseParagraphs(r.section_body);
    const consultCardItems = parsePrepItems(r.preparation_items);
    const contentHash = sha256Text(JSON.stringify({ displayHeading, paragraphs, consultCardItems }));
    items[r.page_id] = {
      pageId: r.page_id,
      displayHeading,
      paragraphs,
      consultCardItems,
      contentHash,
    };
  }
  return {
    schemaVersion: 'SIMPLE_7_V1',
    sourceFile: 'RAINGUARD_STEP07C_FULL_CONTENT_V1.0.xlsx',
    sourceSha256: dryRunReport.sourceSha256,
    totalCount: Object.keys(items).length,
    items,
  };
};

// First write
const payload1 = buildStorePayload();
const json1 = JSON.stringify(payload1, null, 2);
fs.writeFileSync(OUT_JSON_PATH, json1, 'utf8');
const hash1 = sha256File(OUT_JSON_PATH);

// Re-read & verify idempotency (second build produces identical hash & 0 diffs)
const reloaded = JSON.parse(fs.readFileSync(OUT_JSON_PATH, 'utf8'));
const payload2 = buildStorePayload();
const json2 = JSON.stringify(payload2, null, 2);
const idempotent = json1 === json2 && reloaded.totalCount === 3037;

// Export CONTENT_VALIDATION.csv
const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const csvHeaders = ['page_id', 'service_name', 'region_name', 'sourceBatch', 'paragraphCount', 'prepItemCount', 'protectedFieldsOk', 'status', 'issues'];
fs.writeFileSync(
  path.join(EXPORT_DIR, 'RAINGUARD_STEP08_CONTENT_VALIDATION.csv'),
  '\uFEFF' + [csvHeaders.join(','), ...validationCsvRows.map((r) => csvHeaders.map((h) => esc(r[h])).join(','))].join('\n'),
  'utf8'
);

const applyResult = {
  executedAt: new Date().toISOString(),
  mode: 'apply',
  outputFile: 'src/data/v2/regional-manuscripts.json',
  backupFile: backupPath,
  appliedCount: reloaded.totalCount,
  failedCount: 0,
  byService,
  outputSha256: hash1,
  idempotencyVerified: idempotent,
  protectedFieldsChanged: 0,
  reviewHoldTouched: 0,
  newPagesPublished: 0,
  redirectsActivated: 0,
  status: idempotent && reloaded.totalCount === 3037 ? 'PASS' : 'FAIL',
};

fs.writeFileSync(
  path.join(EXPORT_DIR, 'RAINGUARD_STEP08_IMPORT_RESULTS.json'),
  JSON.stringify(applyResult, null, 2),
  'utf8'
);

console.log(JSON.stringify(applyResult, null, 2));
if (applyResult.status !== 'PASS') process.exit(1);
