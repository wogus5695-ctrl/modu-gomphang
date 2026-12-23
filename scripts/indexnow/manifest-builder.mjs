/**
 * Rainguard V2.1 IndexNow — Deterministic Public URL Manifest & L1/L2/L3 Fingerprint Builder
 *
 * - Strictly read-only against existing V2 registries & content sources (zero src/ edits).
 * - Zero external npm packages (Node.js 24 built-ins + native TS type-stripping).
 * - Recomputes regional manuscript SHA-256 directly from { displayHeading, paragraphs, consultCardItems }
 *   instead of blindly trusting stored contentHash.
 * - Excludes generatedAt, sourceCommit, productionDeploymentId from all Fingerprints.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execSync } from 'node:child_process';

export const MANIFEST_SCHEMA_VERSION = 'RAINGUARD_INDEXNOW_MANIFEST_V1';
export const OFFICIAL_SITE_HOST = 'sinbiroo.co.kr';
export const OFFICIAL_SITE_ORIGIN = 'https://sinbiroo.co.kr';
export const BRAND_NAME = '레인가드';

const SERVICE_DESC_TEMPLATES = {
  'window-caulking': (r) =>
    r
      ? `${r} 아파트·빌라 창틀코킹 및 창틀누수 보수 안내. 노후 창틀실리콘 전면 제거와 고내후성 실런트 재시공으로 빗물 유입을 차단합니다.`
      : '레인가드 아파트·빌라 창틀코킹 전문 안내. 노후 창틀실리콘 제거부터 고내후성 실런트 기밀 마감까지 정석 시공을 안내합니다.',
  'rooftop-waterproofing': (r) =>
    r
      ? `${r} 옥상방수 및 노후 우레탄 방수층 보수 안내. 옥상 바닥 균열, 들뜸 철거, 배수구 주변 누수 점검과 우레탄 방수 공정을 안내합니다.`
      : '레인가드 옥상방수 전문 안내. 노후 우레탄 방수층 철거, 바닥 연삭, 배수구·파라펫 균열 보수 및 중·상도 방수 시공을 안내합니다.',
  'exterior-wall-waterproofing': (r) =>
    r
      ? `${r} 외벽방수 및 외벽 크랙 보수 안내. 콘크리트 외벽 균열 V-컷팅 보강, 줄눈 보수 및 고성능 침투 발수 코팅 시공을 안내합니다.`
      : '레인가드 외벽방수·외벽보수 전문 안내. 외벽 균열 V-컷팅 보강, 에폭시 씰러, 발수 코팅을 통한 외부 누수 차단 시공을 안내합니다.',
  'building-waterproofing': (r) =>
    r
      ? `${r} 건물방수 및 복합 빗물누수 차단 안내. 옥상·외벽·접합부 등 건물 외부 누수 경로를 종합 진단하고 부위별 맞춤 방수 시공을 안내합니다.`
      : '레인가드 건물방수 전문 안내. 빌라·상가·다가구 건물의 복합 빗물누수 원인을 종합 진단하고 부위별 방수 공정을 안내합니다.',
  'roof-waterproofing': (r) =>
    r
      ? `${r} 지붕방수 및 지붕 틈새 누수 보수 안내. 노후 지붕재·아스팔트 싱글·접합부 누수 점검 및 방수 보수 시공을 안내합니다.`
      : '레인가드 지붕방수 전문 안내. 주택·상가 지붕재 노후와 접합부 틈새 누수를 점검하고 현장 조건에 맞는 지붕방수 시공을 안내합니다.',
  'exterior-painting': (r) =>
    r
      ? `${r} 외벽도색 및 방수성 탄성 도장 안내. 노후 외벽 페인트 박리·초킹 바탕 정리, 미세 균열 퍼티 보수 및 내후성 도장 공정을 안내합니다.`
      : '레인가드 외벽도색 전문 안내. 노후 외벽 바탕 정리, 균열 퍼티 처리, 방수 탄성 페인트 도장을 통한 건물 외관 보호 시공을 안내합니다.',
};

/**
 * Deterministic text normalization: NFC + LF + edge trim.
 * Preserves Korean spacing, numbers, and punctuation so meaningful edits are never masked.
 */
export function normalizeText(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFC').replace(/\r\n/g, '\n').trim();
}

/**
 * Recursive deterministic JSON serialization with ASCII-sorted keys.
 */
export function canonicalJson(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'string') return JSON.stringify(normalizeText(value));
  if (typeof value === 'number' || typeof value === 'boolean') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    const pairs = keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`);
    return `{${pairs.join(',')}}`;
  }
  return JSON.stringify(String(value));
}

export function sha256Hex(input) {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

export function hashCanonical(obj) {
  return sha256Hex(canonicalJson(obj));
}

function getCurrentGitCommit(workspaceDir) {
  try {
    return execSync('git rev-parse HEAD', {
      cwd: workspaceDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return process.env.GITHUB_SHA || 'UNKNOWN';
  }
}

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

async function importWorkspaceTs(workspaceDir, relPath) {
  const abs = path.join(workspaceDir, relPath);
  return import(pathToFileURL(abs).href);
}

/**
 * Extracts per-service spec slices from src/lib/v2/content-adapter.ts
 * without requiring `@/` alias resolution.
 */
function extractServiceSpecsByServiceId(workspaceDir, brandHubContent) {
  const adapterSrc = fs.readFileSync(
    path.join(workspaceDir, 'src/lib/v2/content-adapter.ts'),
    'utf8'
  );
  const serviceIds = [
    'window-caulking',
    'rooftop-waterproofing',
    'exterior-wall-waterproofing',
    'building-waterproofing',
    'roof-waterproofing',
    'exterior-painting',
  ];
  const specs = {};
  for (let i = 0; i < serviceIds.length; i++) {
    const sid = serviceIds[i];
    const startMarker = `'${sid}': {`;
    const startIdx = adapterSrc.indexOf(startMarker);
    if (startIdx === -1) {
      specs[sid] = '';
      continue;
    }
    const nextSid = serviceIds[i + 1];
    const endIdx = nextSid
      ? adapterSrc.indexOf(`'${nextSid}': {`, startIdx + startMarker.length)
      : adapterSrc.indexOf('export function getServiceContentSpecV2', startIdx);
    const slice = endIdx > startIdx ? adapterSrc.slice(startIdx, endIdx) : adapterSrc.slice(startIdx);
    specs[sid] =
      sid === 'window-caulking'
        ? { adapterSlice: normalizeText(slice), brandHub: brandHubContent }
        : { adapterSlice: normalizeText(slice) };
  }
  return specs;
}

/**
 * Extracts active 301 legacy URL list & enabled flag from s01-active-redirects.registry.ts.
 */
function loadActiveRedirectsConfig(workspaceDir) {
  const src = fs.readFileSync(
    path.join(workspaceDir, 'src/data/v2/s01-active-redirects.registry.ts'),
    'utf8'
  );
  const enabledMatch = src.match(
    /export const STEP10D2_S01_ACTIVE_REDIRECTS_ENABLED_V2\s*=\s*(true|false)/
  );
  const enabled = enabledMatch ? enabledMatch[1] === 'true' : false;
  const listMatch = src.match(
    /export const STEP10D2_S01_ACTIVE_LEGACY_URLS_LIST_V2\s*:\s*readonly string\[\]\s*=\s*(\[[\s\S]*?\])\s*as const;/
  );
  const urls = listMatch ? JSON.parse(listMatch[1]) : [];
  return { enabled, urls };
}

/**
 * Extracts per-service dynamic home template text from src/lib/dynamicHome.ts
 * so edits to legacy dynamic copy for one service affect only that service's legacy URLs.
 */
function extractLegacyDynamicTemplates(workspaceDir) {
  const src = fs.readFileSync(path.join(workspaceDir, 'src/lib/dynamicHome.ts'), 'utf8');
  const keys = [
    '창틀코킹',
    '창틀누수',
    '창틀실리콘',
    '샷시실리콘',
    '빗물누수',
    '외벽보수',
    '외벽방수',
    '옥상방수',
    '건물방수',
    '외벽도색',
  ];
  const templates = {};
  for (const k of keys) {
    const marker = `'${k}': {`;
    const idx = src.indexOf(marker);
    if (idx === -1) continue;
    // Slice up to next service key or fallback return
    let nextIdx = src.length;
    for (const other of keys) {
      if (other === k) continue;
      const oi = src.indexOf(`'${other}': {`, idx + marker.length);
      if (oi !== -1 && oi < nextIdx) nextIdx = oi;
    }
    const fallbackIdx = src.indexOf('const fallback =', idx + marker.length);
    if (fallbackIdx !== -1 && fallbackIdx < nextIdx) nextIdx = fallbackIdx;
    templates[k] = normalizeText(src.slice(idx, nextIdx));
  }
  return templates;
}

function buildMetaSummary(candidate, svc, reg, regionById, heroSlot) {
  let rawTitle = '창틀코킹 · 방수 · 외벽도색 전문';
  let description =
    '레인가드는 서울·경기·인천 지역 창틀코킹, 옥상방수, 외벽방수, 건물방수, 지붕방수, 외벽도색 정석 시공을 안내합니다.';
  let h1 = rawTitle;

  if (candidate.pageType === 'HOME') {
    rawTitle = '창틀코킹 · 방수 · 외벽도색 전문';
    h1 = rawTitle;
  } else if (candidate.pageType === 'SERVICE_INDEX') {
    rawTitle = '전문 시공 서비스 안내';
    description =
      '레인가드의 6대 전문 서비스(창틀코킹, 옥상방수, 외벽방수, 건물방수, 지붕방수, 외벽도색) 시공 안내를 확인하세요.';
    h1 = rawTitle;
  } else if (candidate.pageType === 'SERVICE' && svc) {
    rawTitle = `${svc.displayName} 전문 시공 안내`;
    description = (SERVICE_DESC_TEMPLATES[svc.serviceId] || (() => description))();
    h1 = rawTitle;
  } else if (candidate.pageType === 'SERVICE_AREA' && svc && reg) {
    const parent = reg.level === 'DONG' ? regionById.get(reg.parentRegionId) : null;
    const regionLabel = parent ? `${parent.name} ${reg.name}` : reg.name;
    rawTitle = `${regionLabel} ${svc.displayName} 시공 안내`;
    description = (SERVICE_DESC_TEMPLATES[svc.serviceId] || (() => description))(regionLabel);
    h1 = `${regionLabel} ${svc.displayName} 전문 시공`;
  } else if (candidate.pageType === 'AREA_INDEX') {
    rawTitle = '서울·경기·인천 시공지역 안내';
    description = '서울, 경기, 인천 전 권역의 창틀코킹·방수·외벽도색 시공 안내 지역을 확인해 보세요.';
    h1 = rawTitle;
  } else if (candidate.pageType === 'AREA' && reg) {
    rawTitle = `${reg.fullName} 창틀코킹·방수 시공 안내`;
    description = `${reg.fullName} 지역에서 필요한 창틀코킹, 옥상방수, 외벽방수, 건물방수, 지붕방수, 외벽도색 서비스를 안내합니다.`;
    h1 = `${reg.fullName} 시공지역 안내`;
  } else if (candidate.pageType === 'CASE_INDEX') {
    rawTitle = '실제 시공 사례 (포트폴리오)';
    description = '레인가드의 실제 창틀코킹 및 방수 시공 사례와 비포·애프터 결과를 확인해 보세요.';
    h1 = rawTitle;
  } else if (candidate.pageType === 'CASE') {
    rawTitle = '시공 사례 상세 보고서';
    description = '레인가드의 실제 현장 문제 진단과 단계별 시공 과정, 완료 결과를 확인하세요.';
    h1 = rawTitle;
  }

  return {
    title: `${rawTitle} | ${BRAND_NAME}`,
    description,
    h1,
    ogImagePath: heroSlot?.approvedPublicPath ?? '/web-thumbnail(2).jpg',
    ogImageAlt: heroSlot?.alt ?? '레인가드 창틀코킹·방수·외벽도색 전문',
  };
}

/**
 * Builds the complete deterministic Manifest for Rainguard V2.1.
 * Accepts optional `overrides` for isolated unit/mock testing without mutating workspace files.
 */
export async function buildRainguardManifest(options = {}) {
  const workspaceDir = options.workspaceDir ?? process.cwd();
  const sourceCommit = options.sourceCommit ?? getCurrentGitCommit(workspaceDir);
  const productionDeploymentId = options.productionDeploymentId ?? null;
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const overrides = options.overrides ?? {};

  // 1. Load existing V2 JSON & TS registries (READ-ONLY)
  const pageCandidates = overrides.pageCandidates ?? readJsonFile(path.join(workspaceDir, 'src/data/v2/page-candidates.json'));
  const regionsData = overrides.regionsData ?? readJsonFile(path.join(workspaceDir, 'src/data/v2/regions.data.json'));
  const manuscriptsStore = overrides.manuscriptsStore ?? readJsonFile(path.join(workspaceDir, 'src/data/v2/regional-manuscripts.json'));
  const urlMigrations = overrides.urlMigrations ?? readJsonFile(path.join(workspaceDir, 'src/data/v2/url-migration.json'));

  const [
    pubMod,
    servicesRegMod,
    heroSlotsMod,
    contactPolicyMod,
    sitemapKeywordsMod,
    portfolioMod,
    legacyServicesMod,
    brandHubMod,
  ] = await Promise.all([
    importWorkspaceTs(workspaceDir, 'src/data/v2/publication.registry.ts'),
    importWorkspaceTs(workspaceDir, 'src/data/v2/services.registry.ts'),
    importWorkspaceTs(workspaceDir, 'src/lib/v2/hero-slots.ts'),
    importWorkspaceTs(workspaceDir, 'src/data/v2/contact-policy.registry.ts'),
    importWorkspaceTs(workspaceDir, 'src/data/sitemapKeywords.ts'),
    importWorkspaceTs(workspaceDir, 'src/data/portfolio.ts'),
    importWorkspaceTs(workspaceDir, 'src/data/services.ts'),
    importWorkspaceTs(workspaceDir, 'src/data/brandHub.ts'),
  ]);

  const activeRedirectsCfg = overrides.activeRedirectsCfg ?? loadActiveRedirectsConfig(workspaceDir);
  const activeLegacySet = new Set(activeRedirectsCfg.enabled ? activeRedirectsCfg.urls : []);

  const serviceSpecsByServiceId =
    overrides.serviceSpecsByServiceId ??
    extractServiceSpecsByServiceId(workspaceDir, brandHubMod.BRAND_HUB_CONTENT);
  const legacyDynamicTemplates =
    overrides.legacyDynamicTemplates ?? extractLegacyDynamicTemplates(workspaceDir);

  const serviceById = new Map(servicesRegMod.SERVICE_REGISTRY_V2.map((s) => [s.serviceId, s]));
  const regionById = new Map(regionsData.map((r) => [r.regionId, r]));
  const candidateByPath = new Map(pageCandidates.map((c) => [c.canonicalPathCandidate, c]));
  const heroSlotByServiceId = new Map(
    Object.values(heroSlotsMod.RAINGUARD_HERO_SLOTS_V2)
      .filter((s) => s.serviceId)
      .map((s) => [s.serviceId, s])
  );

  // 2. Compute L2 Fingerprints per serviceId (6 representative services)
  const l2FingerprintByServiceId = new Map();
  for (const svc of servicesRegMod.SERVICE_REGISTRY_V2) {
    const slot = heroSlotByServiceId.get(svc.serviceId) ?? null;
    const l2Payload = {
      serviceId: svc.serviceId,
      displayName: svc.displayName,
      primaryKeyword: svc.primaryKeyword,
      keywordCluster: svc.keywordCluster,
      spec: serviceSpecsByServiceId[svc.serviceId] ?? null,
      heroSlot: slot
        ? {
            approvedPublicPath: slot.approvedPublicPath,
            alt: slot.alt,
            sourceHash: slot.sourceHash,
          }
        : null,
    };
    l2FingerprintByServiceId.set(svc.serviceId, hashCanonical(l2Payload));
  }

  // 3. Compute L3 Global Content Hash (Representative Portfolio 3 cards + Contact Policy)
  const globalPortfolioCases = (overrides.portfolioCases ?? portfolioMod.portfolioCases).slice(0, 3);
  const contactPolicy = overrides.contactPolicy ?? contactPolicyMod.CONTACT_POLICY_REGISTRY_V2;
  const globalContentHash = hashCanonical({
    globalPortfolio: globalPortfolioCases.map((c) => ({
      id: c.id,
      title: c.title,
      summary: c.summary,
      beforeImg: c.beforeImg,
      afterImg: c.afterImg,
    })),
    contactPolicy: {
      CT01: { phone: contactPolicy.CT01.phone, kakao: contactPolicy.CT01.kakaoChannelUrl },
      CT02: { phone: contactPolicy.CT02.phone, kakao: contactPolicy.CT02.kakaoChannelUrl },
    },
  });

  // 4. Build Active 301 Redirects Map (5,993 existing active legacy URLs)
  const migrationByLegacyUrl = new Map(urlMigrations.map((m) => [m.legacyUrl, m]));
  const activeRedirects = {};
  for (const legacyUrl of activeLegacySet) {
    const rec = migrationByLegacyUrl.get(legacyUrl);
    activeRedirects[legacyUrl] = {
      targetUrl: rec?.targetUrl ?? null,
      targetPageId: rec?.targetPageId ?? null,
      action: rec?.migrationAction ?? 'REDIRECT',
    };
  }
  if (overrides.extraActiveRedirects) {
    for (const [k, v] of Object.entries(overrides.extraActiveRedirects)) {
      activeRedirects[k] = v;
      activeLegacySet.add(k);
    }
  }

  // 5. Collect Public URLs in exact parity with src/app/sitemap.ts
  const entriesByUrl = new Map();

  function addEntry(entry) {
    if (entriesByUrl.has(entry.url)) return;
    entriesByUrl.set(entry.url, entry);
  }

  // 5a. Static URLs (/, /sitemap-seoul, /sitemap-incheon, /sitemap-gyeonggi, /services, /portfolio)
  const staticSpecs = [
    { path: '/', pageType: 'HOME', pageId: 'home', candidatePath: '/' },
    { path: '/sitemap-seoul', pageType: 'STATIC', pageId: 'static:/sitemap-seoul', candidatePath: null },
    { path: '/sitemap-incheon', pageType: 'STATIC', pageId: 'static:/sitemap-incheon', candidatePath: null },
    { path: '/sitemap-gyeonggi', pageType: 'STATIC', pageId: 'static:/sitemap-gyeonggi', candidatePath: null },
    { path: '/services', pageType: 'SERVICE_INDEX', pageId: 'services-index', candidatePath: '/services' },
    { path: '/portfolio', pageType: 'CASE_INDEX', pageId: 'portfolio-index', candidatePath: '/portfolio' },
  ];
  for (const s of staticSpecs) {
    const url = s.path === '/' ? OFFICIAL_SITE_ORIGIN : `${OFFICIAL_SITE_ORIGIN}${s.path}`;
    const canonical = s.path === '/' ? `${OFFICIAL_SITE_ORIGIN}/` : url;
    const cand = s.candidatePath ? candidateByPath.get(s.candidatePath) : null;
    const meta = cand
      ? buildMetaSummary(cand, null, null, regionById, null)
      : { title: `${s.pageId} | ${BRAND_NAME}`, description: '', h1: s.pageId, ogImagePath: '/web-thumbnail(2).jpg', ogImageAlt: BRAND_NAME };
    const l1Fingerprint = hashCanonical({ canonical, meta, pageType: s.pageType });
    const contentFingerprint = sha256Hex(`${l1Fingerprint}|NONE`);
    addEntry({
      pageId: cand?.pageId ?? s.pageId,
      url,
      pageType: s.pageType,
      serviceId: null,
      regionId: null,
      publicationStatus: 'LIVE_LEGACY',
      canonical,
      indexability: true,
      sitemapEligibility: true,
      l1Fingerprint,
      l2Fingerprint: null,
      contentFingerprint,
      redirectStatus: 'NONE',
      redirectTarget: null,
    });
  }

  // 5b. Legacy Service URLs (/services/window-caulking, /services/leak-repair)
  for (const lsvc of legacyServicesMod.services) {
    const relPath = `/services/${lsvc.slug}`;
    const url = `${OFFICIAL_SITE_ORIGIN}${relPath}`;
    const v2Svc = serviceById.get(lsvc.slug) ?? null;
    const cand = candidateByPath.get(relPath) ?? null;
    if (v2Svc && cand) {
      const slot = heroSlotByServiceId.get(v2Svc.serviceId) ?? null;
      const meta = buildMetaSummary(cand, v2Svc, null, regionById, slot);
      const l1Fingerprint = hashCanonical({ canonical: url, meta });
      const l2Fingerprint = l2FingerprintByServiceId.get(v2Svc.serviceId) ?? null;
      const contentFingerprint = sha256Hex(`${l1Fingerprint}|${l2Fingerprint ?? 'NONE'}`);
      addEntry({
        pageId: cand.pageId,
        url,
        pageType: 'SERVICE',
        serviceId: v2Svc.serviceId,
        regionId: null,
        publicationStatus: 'PUBLISHED_V2',
        canonical: url,
        indexability: true,
        sitemapEligibility: true,
        l1Fingerprint,
        l2Fingerprint,
        contentFingerprint,
        redirectStatus: 'NONE',
        redirectTarget: null,
      });
    } else {
      const l1Fingerprint = hashCanonical({
        canonical: url,
        title: lsvc.title,
        shortDesc: lsvc.shortDesc,
        description: lsvc.description,
        heroImage: lsvc.heroImage,
        features: lsvc.features,
        content: lsvc.content,
      });
      const contentFingerprint = sha256Hex(`${l1Fingerprint}|NONE`);
      addEntry({
        pageId: `legacy-service:${lsvc.slug}`,
        url,
        pageType: 'LEGACY_SERVICE',
        serviceId: null,
        regionId: null,
        publicationStatus: 'LIVE_LEGACY',
        canonical: url,
        indexability: true,
        sitemapEligibility: true,
        l1Fingerprint,
        l2Fingerprint: null,
        contentFingerprint,
        redirectStatus: 'NONE',
        redirectTarget: null,
      });
    }
  }

  // 5c. Portfolio Case Detail URLs (/portfolio/[id])
  for (const post of overrides.portfolioCases ?? portfolioMod.portfolioCases) {
    const url = `${OFFICIAL_SITE_ORIGIN}/portfolio/${post.id}`;
    const l1Fingerprint = hashCanonical({
      canonical: url,
      id: post.id,
      region: post.region,
      service: post.service,
      title: post.title,
      summary: post.summary,
      problem: post.problem,
      workDetails: post.workDetails,
      resultSummary: post.resultSummary,
      beforeImg: post.beforeImg,
      afterImg: post.afterImg,
      date: post.date,
    });
    const contentFingerprint = sha256Hex(`${l1Fingerprint}|NONE`);
    addEntry({
      pageId: `portfolio:${post.id}`,
      url,
      pageType: 'CASE',
      serviceId: null,
      regionId: null,
      publicationStatus: 'LIVE_LEGACY',
      canonical: url,
      indexability: true,
      sitemapEligibility: true,
      l1Fingerprint,
      l2Fingerprint: null,
      contentFingerprint,
      redirectStatus: 'NONE',
      redirectTarget: null,
    });
  }

  // 5d. Unmigrated Legacy Regional Query URLs (/?k=...) — exact parity with src/app/sitemap.ts
  const generatedKeysSet = new Set();
  const addLegacyQuery = (regionName, serviceName) => {
    const rawKey = `${regionName}-${serviceName}`;
    const urlKey = rawKey.replace(/\s+/g, '-');
    if (generatedKeysSet.has(urlKey)) return;
    generatedKeysSet.add(urlKey);
    const encodedKey = encodeURIComponent(urlKey);
    const url = `${OFFICIAL_SITE_ORIGIN}/?k=${encodedKey}`;
    if (activeLegacySet.has(url)) return; // Actively 301-redirected -> excluded from public entries
    const l1Fingerprint = hashCanonical({
      canonical: url,
      regionName,
      serviceName,
      template: legacyDynamicTemplates[serviceName] ?? '',
    });
    const contentFingerprint = sha256Hex(`${l1Fingerprint}|NONE`);
    addEntry({
      pageId: `legacy-query:${urlKey}`,
      url,
      pageType: 'LEGACY_QUERY',
      serviceId: null,
      regionId: null,
      publicationStatus: 'LIVE_LEGACY',
      canonical: url,
      indexability: true,
      sitemapEligibility: true,
      l1Fingerprint,
      l2Fingerprint: null,
      contentFingerprint,
      redirectStatus: 'NONE',
      redirectTarget: null,
    });
  };

  const { SEOUL_DATA, NEW_REGIONS_DATA, EXPANSION_REGIONS_DATA, SERVICES, WATERPROOF_SERVICES } =
    sitemapKeywordsMod;
  for (const region of [...SEOUL_DATA, ...NEW_REGIONS_DATA]) {
    for (const s of SERVICES) addLegacyQuery(region.gu, s);
    for (const s of WATERPROOF_SERVICES) addLegacyQuery(region.gu, s);
    for (const dong of region.dongs) {
      for (const s of SERVICES) addLegacyQuery(dong, s);
    }
    for (const dong of region.dongs) {
      for (const s of WATERPROOF_SERVICES) addLegacyQuery(dong, s);
    }
  }
  const combinedServices = [...SERVICES, ...WATERPROOF_SERVICES];
  for (const region of EXPANSION_REGIONS_DATA) {
    for (const s of combinedServices) addLegacyQuery(region.gu, s);
    for (const dong of region.dongs) {
      for (const s of combinedServices) addLegacyQuery(dong, s);
    }
  }

  // 5e. V2 Approved Canonical Paths (Phase 1 [69] + STEP 10C S01 [609] + STEP 10E [2,428] = 3,106)
  const approvedPaths = overrides.approvedCanonicalPaths ?? pubMod.ALL_APPROVED_CANONICAL_PATHS_V2;
  const manuscriptItems = manuscriptsStore.items ?? {};

  for (const canonicalPath of approvedPaths) {
    const url = `${OFFICIAL_SITE_ORIGIN}${canonicalPath}`;
    if (entriesByUrl.has(url)) continue;
    const cand = candidateByPath.get(canonicalPath);
    if (!cand) continue;

    const svc = cand.serviceId ? serviceById.get(cand.serviceId) ?? null : null;
    const reg = cand.regionId ? regionById.get(cand.regionId) ?? null : null;
    const slot = svc ? heroSlotByServiceId.get(svc.serviceId) ?? null : null;
    const meta = buildMetaSummary(cand, svc, reg, regionById, slot);

    // Recompute manuscript hash directly from actual text fields (never blindly trust stored contentHash)
    const rawMs = manuscriptItems[cand.pageId] ?? null;
    const directManuscriptHash = rawMs
      ? hashCanonical({
          displayHeading: rawMs.displayHeading,
          paragraphs: rawMs.paragraphs,
          consultCardItems: rawMs.consultCardItems,
        })
      : null;

    const l1Fingerprint = hashCanonical({
      canonical: url,
      meta,
      manuscriptHash: directManuscriptHash,
    });
    const l2Fingerprint = svc ? l2FingerprintByServiceId.get(svc.serviceId) ?? null : null;
    const contentFingerprint = sha256Hex(`${l1Fingerprint}|${l2Fingerprint ?? 'NONE'}`);

    addEntry({
      pageId: cand.pageId,
      url,
      pageType: cand.pageType,
      serviceId: cand.serviceId,
      regionId: cand.regionId,
      publicationStatus: 'PUBLISHED_V2',
      canonical: url,
      indexability: true,
      sitemapEligibility: true,
      l1Fingerprint,
      l2Fingerprint,
      contentFingerprint,
      redirectStatus: 'NONE',
      redirectTarget: null,
    });
  }

  // Optional synthetic extra entries for isolated testing (never mutating workspace files)
  if (Array.isArray(overrides.extraEntries)) {
    for (const e of overrides.extraEntries) {
      addEntry(e);
    }
  }

  // Deterministic ordering by URL
  const entries = [...entriesByUrl.values()].sort((a, b) => a.url.localeCompare(b.url));
  const sortedActiveRedirects = {};
  for (const k of Object.keys(activeRedirects).sort()) {
    sortedActiveRedirects[k] = activeRedirects[k];
  }

  return {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    siteHost: OFFICIAL_SITE_HOST,
    sourceCommit,
    productionDeploymentId,
    generatedAt,
    globalContentHash,
    counts: {
      publicUrls: entries.length,
      activeRedirects: Object.keys(sortedActiveRedirects).length,
    },
    entries,
    activeRedirects: sortedActiveRedirects,
  };
}

// CLI entrypoint for quick local inspection (READ-ONLY stdout)
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const manifest = await buildRainguardManifest();
  const byType = {};
  for (const e of manifest.entries) byType[e.pageType] = (byType[e.pageType] || 0) + 1;
  console.log(
    JSON.stringify(
      {
        schemaVersion: manifest.schemaVersion,
        siteHost: manifest.siteHost,
        sourceCommit: manifest.sourceCommit,
        counts: manifest.counts,
        globalContentHash: manifest.globalContentHash,
        byType,
      },
      null,
      2
    )
  );
}
