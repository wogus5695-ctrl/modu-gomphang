/**
 * Rainguard V2 — Standalone Sitemap Content Fingerprint Engine (STEP SM-03)
 *
 * - Completely independent of scripts/indexnow/* (zero imports from indexnow).
 * - Uses structured data evaluation (not raw source hashing) so comments, formatting,
 *   and pure CSS changes NEVER cause false-positive lastmod updates.
 * - Executes the exact same URL collection & partitioning code from src/lib/v2/sitemap-core.ts.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';

export const FINGERPRINT_VERSION = 'FP_V1';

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

export function normalizeText(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFC').replace(/\r\n/g, '\n').trim();
}

export function canonicalJson(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'string') return JSON.stringify(normalizeText(value));
  if (typeof value === 'number' || typeof value === 'boolean') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(String(value));
}

export function sha256Hex(input) {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

/** 32-hex-char (128-bit) deterministic digest to keep Git state JSON compact and diff-friendly. */
export function shortHash(input) {
  return sha256Hex(input).slice(0, 32);
}

export function hashCanonical(obj) {
  return shortHash(canonicalJson(obj));
}

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

async function importWorkspaceModule(workspaceDir, relPath) {
  return import(pathToFileURL(path.join(workspaceDir, relPath)).href);
}

/**
 * Extracts structured SERVICE_CONTENT_SPECS object from src/lib/v2/content-adapter.ts
 * by evaluating the literal object in a sandboxed VM so comments & formatting never alter hashes.
 */
function loadStructuredServiceContentSpecs(workspaceDir, brandHubContent) {
  const src = fs.readFileSync(path.join(workspaceDir, 'src/lib/v2/content-adapter.ts'), 'utf8');
  const startMatch = src.match(/const SERVICE_CONTENT_SPECS[^=]*=\s*\{/);
  if (!startMatch) {
    throw new Error('Could not locate SERVICE_CONTENT_SPECS in src/lib/v2/content-adapter.ts');
  }
  const braceStart = startMatch.index + startMatch[0].length - 1;
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let escaped = false;
  let braceEnd = -1;

  for (let i = braceStart; i < src.length; i++) {
    const ch = src[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '"') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === '`') inTemplate = false;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === '`') {
      inTemplate = true;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        braceEnd = i;
        break;
      }
    }
  }

  if (braceEnd === -1) {
    throw new Error('Unbalanced braces while parsing SERVICE_CONTENT_SPECS');
  }

  const objLiteral = src.slice(braceStart, braceEnd + 1);
  return vm.runInNewContext(`(${objLiteral})`, { BRAND_HUB_CONTENT: brandHubContent });
}

/**
 * Extracts per-service normalized template strings from src/lib/dynamicHome.ts
 * while stripping single-line/block comments so comment edits do not trigger false positives.
 */
function loadLegacyDynamicServiceTemplates(workspaceDir) {
  const raw = fs.readFileSync(path.join(workspaceDir, 'src/lib/dynamicHome.ts'), 'utf8');
  // Strip block comments and line comments outside URLs
  const stripped = raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|\s)\/\/.*$/gm, '$1');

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
    const idx = stripped.indexOf(marker);
    if (idx === -1) continue;
    let nextIdx = stripped.length;
    for (const other of keys) {
      if (other === k) continue;
      const oi = stripped.indexOf(`'${other}': {`, idx + marker.length);
      if (oi !== -1 && oi < nextIdx) nextIdx = oi;
    }
    const fallbackIdx = stripped.indexOf('const fallback =', idx + marker.length);
    if (fallbackIdx !== -1 && fallbackIdx < nextIdx) nextIdx = fallbackIdx;
    // Normalize runs of whitespace so formatting-only edits do not change hash
    templates[k] = normalizeText(stripped.slice(idx, nextIdx)).replace(/\s+/g, ' ');
  }
  return templates;
}

function loadActiveRedirectsList(workspaceDir) {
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
  return { enabled, urls: new Set(urls) };
}

function buildV2MetaPayload(candidate, svc, reg, regionById, heroSlot) {
  let rawTitle = '창틀코킹 · 방수 · 외벽도색 전문';
  let description =
    '레인가드는 서울·경기·인천 지역 창틀코킹, 옥상방수, 외벽방수, 건물방수, 지붕방수, 외벽도색 정석 시공을 안내합니다.';
  let h1 = rawTitle;

  if (candidate.pageType === 'SERVICE_INDEX') {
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
  }

  return {
    title: `${rawTitle} | 레인가드`,
    description,
    h1,
    ogImagePath: heroSlot?.approvedPublicPath ?? '/web-thumbnail(2).jpg',
    ogImageAlt: heroSlot?.alt ?? '레인가드 창틀코킹·방수·외벽도색 전문',
  };
}

/**
 * Loads all sitemap data sources and computes deterministic L1 & L2 content fingerprints
 * for every active canonical sitemap URL.
 *
 * Accepts `overrides` for pure in-memory unit testing without mutating any files on disk.
 */
export async function computeSitemapSnapshot(options = {}) {
  const workspaceDir = options.workspaceDir ?? process.cwd();
  const overrides = options.overrides ?? {};

  const [
    coreMod,
    pubMod,
    servicesRegMod,
    heroSlotsMod,
    sitemapKeywordsMod,
    portfolioMod,
    legacyServicesMod,
    brandHubMod,
  ] = await Promise.all([
    importWorkspaceModule(workspaceDir, 'src/lib/v2/sitemap-core.ts'),
    importWorkspaceModule(workspaceDir, 'src/data/v2/publication.registry.ts'),
    importWorkspaceModule(workspaceDir, 'src/data/v2/services.registry.ts'),
    importWorkspaceModule(workspaceDir, 'src/lib/v2/hero-slots.ts'),
    importWorkspaceModule(workspaceDir, 'src/data/sitemapKeywords.ts'),
    importWorkspaceModule(workspaceDir, 'src/data/portfolio.ts'),
    importWorkspaceModule(workspaceDir, 'src/data/services.ts'),
    importWorkspaceModule(workspaceDir, 'src/data/brandHub.ts'),
  ]);

  const pageCandidates =
    overrides.pageCandidates ?? readJsonFile(path.join(workspaceDir, 'src/data/v2/page-candidates.json'));
  const regionsData =
    overrides.regionsData ?? readJsonFile(path.join(workspaceDir, 'src/data/v2/regions.data.json'));
  const manuscriptsStore =
    overrides.manuscriptsStore ??
    readJsonFile(path.join(workspaceDir, 'src/data/v2/regional-manuscripts.json'));

  const activeRedirects = overrides.activeRedirects ?? loadActiveRedirectsList(workspaceDir);
  const brandHubContent = overrides.brandHubContent ?? brandHubMod.BRAND_HUB_CONTENT;
  const portfolioCases = overrides.portfolioCases ?? portfolioMod.portfolioCases;
  const legacyServices = overrides.legacyServices ?? legacyServicesMod.services;
  const v2ApprovedPaths = overrides.v2ApprovedCanonicalPaths ?? pubMod.ALL_APPROVED_CANONICAL_PATHS_V2;

  const serviceSpecs =
    overrides.serviceContentSpecs ??
    loadStructuredServiceContentSpecs(workspaceDir, brandHubContent);
  const legacyDynamicTemplates =
    overrides.legacyDynamicTemplates ?? loadLegacyDynamicServiceTemplates(workspaceDir);

  const serviceById = new Map(servicesRegMod.SERVICE_REGISTRY_V2.map((s) => [s.serviceId, s]));
  const regionById = new Map(regionsData.map((r) => [r.regionId, r]));
  const candidateByPath = new Map(pageCandidates.map((c) => [c.canonicalPathCandidate, c]));
  const heroSlotByServiceId = new Map(
    Object.values(heroSlotsMod.RAINGUARD_HERO_SLOTS_V2)
      .filter((s) => s.serviceId)
      .map((s) => [s.serviceId, s])
  );
  const manuscriptItems = manuscriptsStore.items ?? {};

  // 1. Collect & partition canonical URLs using the EXACT production core engine
  const rawEntries = coreMod.collectCanonicalSitemapEntries({
    baseUrl: coreMod.OFFICIAL_SITEMAP_ORIGIN,
    seoulData: sitemapKeywordsMod.SEOUL_DATA,
    newRegionsData: sitemapKeywordsMod.NEW_REGIONS_DATA,
    expansionRegionsData: sitemapKeywordsMod.EXPANSION_REGIONS_DATA,
    legacyServicesList: sitemapKeywordsMod.SERVICES,
    waterproofServicesList: sitemapKeywordsMod.WATERPROOF_SERVICES,
    portfolioCases,
    legacyServiceRecords: legacyServices,
    activeRedirectsEnabled: activeRedirects.enabled,
    activeLegacyRedirectUrls: activeRedirects.urls,
    phase1PublicationEnabled: pubMod.PHASE1_PUBLICATION_ENABLED_V2,
    v2ApprovedCanonicalPaths: v2ApprovedPaths,
    extraEntries: overrides.extraEntries,
  });

  const approvedServiceSlugs = new Set([
    ...legacyServices.map((s) => s.slug),
    ...servicesRegMod.SERVICE_REGISTRY_V2.filter((s) => s.active).map((s) => s.slug),
  ]);
  const approvedPortfolioIds = new Set(portfolioCases.map((p) => p.id));

  const partition = coreMod.buildPartitionedSitemaps(rawEntries, {
    baseUrl: coreMod.OFFICIAL_SITEMAP_ORIGIN,
    state: null,
    strict: true,
    approvedServiceSlugs,
    approvedPortfolioIds,
    forbiddenUrls: activeRedirects.enabled ? activeRedirects.urls : undefined,
  });

  // 2. Compute per-service L2 fingerprints from structured spec + registry + hero slot
  const l2ByServiceId = new Map();
  for (const svc of servicesRegMod.SERVICE_REGISTRY_V2) {
    const spec = serviceSpecs[svc.serviceId] ?? null;
    const slot = heroSlotByServiceId.get(svc.serviceId) ?? null;
    const l2Payload = {
      serviceId: svc.serviceId,
      displayName: svc.displayName,
      primaryKeyword: svc.primaryKeyword,
      keywordCluster: svc.keywordCluster,
      spec: spec
        ? {
            headlineSummary: spec.headlineSummary,
            scopeItems: spec.scopeItems,
            processSteps: spec.processSteps,
            costFactors: spec.costFactors,
            faqs: spec.faqs,
            heroImageSrc: spec.heroImageSrc,
            processImageSrc: spec.processImageSrc,
          }
        : null,
      heroSlot: slot
        ? {
            approvedPublicPath: slot.approvedPublicPath,
            alt: slot.alt,
            sourceHash: slot.sourceHash,
          }
        : null,
    };
    l2ByServiceId.set(svc.serviceId, hashCanonical(l2Payload));
  }

  // Helper index of active V2 regional paths per service and per area hub for internal-link detection
  const v2PathsSet = new Set(v2ApprovedPaths);
  const childLinksByPrefix = (prefix) =>
    v2ApprovedPaths.filter((p) => p.startsWith(prefix)).sort();

  const portfolioById = new Map(portfolioCases.map((p) => [p.id, p]));
  const legacyServiceBySlug = new Map(legacyServices.map((s) => [s.slug, s]));

  // 3. Compute per-URL L1 & L2 fingerprints
  const fingerprintsByUrl = {};

  for (const entry of partition.allEntries) {
    const loc = entry.loc;
    const rest = loc.slice(coreMod.OFFICIAL_SITEMAP_ORIGIN.length);

    if (entry.group === 'legacy') {
      const kEncoded = rest.slice('/?k='.length);
      const decoded = decodeURIComponent(kEncoded);
      const parts = decoded.split('-');
      const svcName = parts.pop() || '';
      const regionName = parts.join(' ');
      const l1 = hashCanonical({
        type: 'LEGACY_QUERY',
        loc,
        regionName,
        svcName,
        serviceTemplate: legacyDynamicTemplates[svcName] ?? '',
        commonCostFactors: brandHubContent.costFactors,
      });
      fingerprintsByUrl[loc] = { g: entry.group, l1, l2: null };
      continue;
    }

    if (entry.group === 'portfolio') {
      const id = rest.slice('/portfolio/'.length);
      const post = portfolioById.get(id);
      const l1 = hashCanonical({
        type: 'PORTFOLIO_DETAIL',
        loc,
        post: post
          ? {
              id: post.id,
              region: post.region,
              location: post.location,
              service: post.service,
              siteType: post.siteType,
              title: post.title,
              summary: post.summary,
              problem: post.problem,
              workDetails: post.workDetails,
              resultSummary: post.resultSummary,
              beforeImg: post.beforeImg,
              afterImg: post.afterImg,
              date: post.date,
            }
          : null,
      });
      fingerprintsByUrl[loc] = { g: entry.group, l1, l2: null };
      continue;
    }

    if (entry.group === 'pages') {
      if (rest === '' || rest === '/') {
        const l1 = hashCanonical({
          type: 'HOME',
          loc,
          brandHub: {
            subtitle: brandHubContent.subtitle,
            intro: brandHubContent.intro,
            localProblems: brandHubContent.localProblems,
            workProcess: brandHubContent.workProcess,
            costFactors: brandHubContent.costFactors,
            faqs: brandHubContent.faqs,
            ctaHeader: brandHubContent.ctaHeader,
            ctaSummary: brandHubContent.ctaSummary,
          },
          featuredPortfolioIds: portfolioCases.slice(0, 3).map((p) => ({
            id: p.id,
            title: p.title,
            summary: p.summary,
          })),
        });
        fingerprintsByUrl[loc] = { g: entry.group, l1, l2: null };
        continue;
      }

      if (rest === '/services') {
        const l1 = hashCanonical({
          type: 'SERVICE_INDEX',
          loc,
          legacyServices: legacyServices.map((s) => ({
            slug: s.slug,
            title: s.title,
            shortDesc: s.shortDesc,
          })),
          v2Services: servicesRegMod.SERVICE_REGISTRY_V2.filter((s) => s.active).map((s) => ({
            slug: s.slug,
            displayName: s.displayName,
            primaryKeyword: s.primaryKeyword,
          })),
        });
        fingerprintsByUrl[loc] = { g: entry.group, l1, l2: null };
        continue;
      }

      if (rest === '/portfolio') {
        const l1 = hashCanonical({
          type: 'PORTFOLIO_INDEX',
          loc,
          cases: portfolioCases.map((p) => ({
            id: p.id,
            title: p.title,
            region: p.region,
            summary: p.summary,
            date: p.date,
          })),
        });
        fingerprintsByUrl[loc] = { g: entry.group, l1, l2: null };
        continue;
      }

      // Service intro page (/services/{slug})
      const slug = rest.slice('/services/'.length);
      const lsvc = legacyServiceBySlug.get(slug);
      const v2Svc = serviceById.get(slug);
      if (lsvc) {
        const l1 = hashCanonical({
          type: 'LEGACY_SERVICE_INTRO',
          loc,
          title: lsvc.title,
          shortDesc: lsvc.shortDesc,
          description: lsvc.description,
          heroImage: lsvc.heroImage,
          features: lsvc.features,
          content: lsvc.content,
          regionalLinksCount:
            slug === 'window-caulking' ? childLinksByPrefix('/services/window-caulking/').length : 0,
        });
        const l2 = v2Svc ? l2ByServiceId.get(v2Svc.serviceId) ?? null : null;
        fingerprintsByUrl[loc] = { g: entry.group, l1, l2 };
        continue;
      }

      const cand = candidateByPath.get(rest);
      const slot = v2Svc ? heroSlotByServiceId.get(v2Svc.serviceId) ?? null : null;
      const meta = cand ? buildV2MetaPayload(cand, v2Svc, null, regionById, slot) : null;
      const l1 = hashCanonical({
        type: 'V2_SERVICE_INTRO',
        loc,
        meta,
        districtLinksCount: childLinksByPrefix(`/services/${slug}/`).length,
      });
      const l2 = v2Svc ? l2ByServiceId.get(v2Svc.serviceId) ?? null : null;
      fingerprintsByUrl[loc] = { g: entry.group, l1, l2 };
      continue;
    }

    if (entry.group === 'areas') {
      const cand = candidateByPath.get(rest);
      const reg = cand?.regionId ? regionById.get(cand.regionId) ?? null : null;
      const meta = cand ? buildV2MetaPayload(cand, null, reg, regionById, null) : null;
      const childHubLinks =
        rest === '/areas'
          ? v2ApprovedPaths.filter((p) => /^\/areas\/[^/]+$/.test(p)).sort()
          : childLinksByPrefix(`${rest}/`);
      const l1 = hashCanonical({
        type: 'AREA_HUB',
        loc,
        meta,
        regionFullName: reg?.fullName ?? null,
        childHubLinks,
        activeServiceCount: servicesRegMod.SERVICE_REGISTRY_V2.filter((s) => s.active).length,
      });
      fingerprintsByUrl[loc] = { g: entry.group, l1, l2: null };
      continue;
    }

    // V2 Regional Service Page (window-caulking, rooftop, exterior-wall, building, exterior-painting)
    const cand = candidateByPath.get(rest);
    const svc = cand?.serviceId ? serviceById.get(cand.serviceId) ?? null : null;
    const reg = cand?.regionId ? regionById.get(cand.regionId) ?? null : null;
    const slot = svc ? heroSlotByServiceId.get(svc.serviceId) ?? null : null;
    const meta = cand ? buildV2MetaPayload(cand, svc, reg, regionById, slot) : null;
    const rawMs = cand ? manuscriptItems[cand.pageId] ?? null : null;
    const manuscript = rawMs
      ? {
          displayHeading: rawMs.displayHeading,
          paragraphs: rawMs.paragraphs,
          consultCardItems: rawMs.consultCardItems,
        }
      : null;

    const l1 = hashCanonical({
      type: 'V2_SERVICE_AREA',
      loc,
      meta,
      manuscript,
      hasParentHub: reg?.districtId ? v2PathsSet.has(`/areas/${reg.provinceId}/${regionById.get(reg.districtId)?.regionSlug ?? ''}`) : false,
    });
    const l2 = svc ? l2ByServiceId.get(svc.serviceId) ?? null : null;
    fingerprintsByUrl[loc] = { g: entry.group, l1, l2 };
  }

  return {
    coreMod,
    rawEntries,
    partition,
    approvedServiceSlugs,
    approvedPortfolioIds,
    activeRedirects,
    fingerprintsByUrl,
  };
}
