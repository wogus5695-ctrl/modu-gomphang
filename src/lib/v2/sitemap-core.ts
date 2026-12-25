/**
 * Rainguard V2 — Pure Sitemap Core Engine (STEP SM-03)
 *
 * - Zero Next.js runtime imports and zero `@/` path aliases so BOTH Next.js 16 Route Handlers
 *   and standalone Node.js 24 CLI/test scripts execute the exact same canonical logic.
 * - Strictly preserves all 3,969 legacy/V2 URLs, percent-encoding, priority, and changefreq.
 * - Never calls `new Date()` for `<lastmod>`; relies solely on persistent state JSON.
 */

export const OFFICIAL_SITEMAP_ORIGIN = 'https://sinbiroo.co.kr';
export const SITEMAP_XML_NAMESPACE = 'http://www.sitemaps.org/schemas/sitemap/0.9';
export const SITEMAP_STATE_SCHEMA_VERSION = 'RAINGUARD_SITEMAP_LASTMOD_V1';
export const SITEMAP_FINGERPRINT_VERSION = 'FP_V1';

export type SitemapGroupId =
  | 'pages'
  | 'areas'
  | 'window-caulking'
  | 'rooftop'
  | 'exterior-wall'
  | 'building'
  | 'exterior-painting'
  | 'portfolio'
  | 'legacy';

export type SitemapChangeFreq =
  | 'always'
  | 'hourly'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'never';

export type LastmodSource =
  | 'CONTENT_HASH_CHANGE'
  | 'INITIAL_PUBLISH'
  | 'GIT_CONTENT_HISTORY'
  | 'PORTFOLIO_DATA_DATE'
  | 'BASELINE_UNVERIFIED'
  | 'EXPLICIT_RELEASE'
  | 'MANUAL_TOUCH';

export interface SitemapGroupConfig {
  readonly id: SitemapGroupId;
  readonly path: string;
}

export const SITEMAP_GROUP_ORDER: readonly SitemapGroupConfig[] = [
  { id: 'pages', path: '/sitemap-pages.xml' },
  { id: 'areas', path: '/sitemap-areas.xml' },
  { id: 'window-caulking', path: '/sitemap-window-caulking.xml' },
  { id: 'rooftop', path: '/sitemap-rooftop.xml' },
  { id: 'exterior-wall', path: '/sitemap-exterior-wall.xml' },
  { id: 'building', path: '/sitemap-building.xml' },
  { id: 'exterior-painting', path: '/sitemap-exterior-painting.xml' },
  { id: 'portfolio', path: '/sitemap-portfolio.xml' },
  { id: 'legacy', path: '/sitemap-legacy.xml' },
] as const;

export const SITEMAP_SERVICE_GROUP_MAP: Readonly<Record<string, SitemapGroupId>> = {
  'window-caulking': 'window-caulking',
  'rooftop-waterproofing': 'rooftop',
  'exterior-wall-waterproofing': 'exterior-wall',
  'building-waterproofing': 'building',
  'exterior-painting': 'exterior-painting',
};

export const FORBIDDEN_SITEMAP_PATHS: ReadonlySet<string> = new Set([
  '/sitemap-seoul',
  '/sitemap-gyeonggi',
  '/sitemap-incheon',
  '/sitemap-check',
]);

export interface RawSitemapEntry {
  readonly loc: string;
  readonly priority: number;
  readonly changefreq: SitemapChangeFreq;
}

export interface CanonicalSitemapEntry extends RawSitemapEntry {
  readonly group: SitemapGroupId;
  readonly lastmod?: string;
}

export interface SitemapLastmodUrlRecord {
  readonly g: SitemapGroupId;
  readonly l1: string;
  readonly l2: string | null;
  readonly lm: string | null;
  readonly src: LastmodSource;
}

export interface SitemapLastmodGroupRecord {
  readonly path: string;
  readonly xmlHash: string;
  readonly urlCount: number;
  readonly lastmod: string | null;
  readonly lastmodSource: LastmodSource;
}

export interface SitemapLastmodState {
  readonly schemaVersion: string;
  readonly fingerprintVersion: string;
  readonly sitemaps: Readonly<Record<string, SitemapLastmodGroupRecord>>;
  readonly urls: Readonly<Record<string, SitemapLastmodUrlRecord>>;
}

export interface SitemapDataSources {
  readonly baseUrl?: string;
  readonly seoulData: readonly { readonly gu: string; readonly dongs: readonly string[] }[];
  readonly newRegionsData: readonly { readonly gu: string; readonly dongs: readonly string[] }[];
  readonly expansionRegionsData: readonly { readonly gu: string; readonly dongs: readonly string[] }[];
  readonly legacyServicesList: readonly string[];
  readonly waterproofServicesList: readonly string[];
  readonly portfolioCases: readonly { readonly id: string; readonly date: string }[];
  readonly legacyServiceRecords: readonly { readonly slug: string }[];
  readonly activeRedirectsEnabled: boolean;
  readonly activeLegacyRedirectUrls: ReadonlySet<string>;
  readonly phase1PublicationEnabled: boolean;
  readonly v2ApprovedCanonicalPaths: readonly string[];
  readonly extraEntries?: readonly RawSitemapEntry[];
}

export interface SitemapPartitionResult {
  readonly groups: Readonly<Record<SitemapGroupId, readonly CanonicalSitemapEntry[]>>;
  readonly allEntries: readonly CanonicalSitemapEntry[];
  readonly totalUrls: number;
  readonly unclassified: readonly string[];
  readonly duplicates: readonly string[];
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDateYmd(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function isValidSitemapState(state: unknown): state is SitemapLastmodState {
  if (!state || typeof state !== 'object') return false;
  const s = state as Record<string, unknown>;
  if (s.schemaVersion !== SITEMAP_STATE_SCHEMA_VERSION) return false;
  if (typeof s.fingerprintVersion !== 'string' || s.fingerprintVersion.length === 0) return false;
  if (!s.sitemaps || typeof s.sitemaps !== 'object' || Array.isArray(s.sitemaps)) return false;
  if (!s.urls || typeof s.urls !== 'object' || Array.isArray(s.urls)) return false;
  return true;
}

/**
 * Collects all canonical sitemap entries with exact parity to the legacy src/app/sitemap.ts
 * URL generation, filtering, priority, and changefreq rules (without new Date()).
 */
export function collectCanonicalSitemapEntries(sources: SitemapDataSources): readonly RawSitemapEntry[] {
  const baseUrl = sources.baseUrl ?? OFFICIAL_SITEMAP_ORIGIN;

  // 1. V1 dynamic regional URLs (/?k=지역명-작업명)
  const regionalUrls: RawSitemapEntry[] = [];
  const generatedKeysSet = new Set<string>();

  const addRegionalUrl = (regionName: string, service: string, priority: number) => {
    const rawKey = `${regionName}-${service}`;
    const urlKey = rawKey.replace(/\s+/g, '-');
    if (generatedKeysSet.has(urlKey)) return;
    generatedKeysSet.add(urlKey);

    regionalUrls.push({
      loc: `${baseUrl}/?k=${encodeURIComponent(urlKey)}`,
      changefreq: 'monthly',
      priority,
    });
  };

  const allRegions = [...sources.seoulData, ...sources.newRegionsData];
  for (const region of allRegions) {
    for (const service of sources.legacyServicesList) {
      addRegionalUrl(region.gu, service, 0.8);
    }
    for (const service of sources.waterproofServicesList) {
      addRegionalUrl(region.gu, service, 0.8);
    }
    for (const dong of region.dongs) {
      for (const service of sources.legacyServicesList) {
        addRegionalUrl(dong, service, 0.7);
      }
    }
    for (const dong of region.dongs) {
      for (const service of sources.waterproofServicesList) {
        addRegionalUrl(dong, service, 0.7);
      }
    }
  }

  const combinedServices = [...sources.legacyServicesList, ...sources.waterproofServicesList];
  for (const region of sources.expansionRegionsData) {
    for (const service of combinedServices) {
      addRegionalUrl(region.gu, service, 0.8);
    }
    for (const dong of region.dongs) {
      for (const service of combinedServices) {
        addRegionalUrl(dong, service, 0.7);
      }
    }
  }

  // 2. Portfolio detail URLs (/portfolio/[id])
  const portfolioUrls: RawSitemapEntry[] = sources.portfolioCases.map((post) => ({
    loc: `${baseUrl}/portfolio/${post.id}`,
    changefreq: 'monthly',
    priority: 0.6,
  }));

  // 3. Legacy service intro URLs (/services/[slug])
  const serviceUrls: RawSitemapEntry[] = sources.legacyServiceRecords.map((service) => ({
    loc: `${baseUrl}/services/${service.slug}`,
    changefreq: 'weekly',
    priority: 0.8,
  }));

  // 4. Static core URLs
  const staticUrls: RawSitemapEntry[] = [
    { loc: baseUrl, changefreq: 'daily', priority: 1 },
    { loc: `${baseUrl}/services`, changefreq: 'weekly', priority: 0.9 },
    { loc: `${baseUrl}/portfolio`, changefreq: 'weekly', priority: 0.9 },
  ];

  const legacyEntriesAll: RawSitemapEntry[] = [
    ...staticUrls,
    ...serviceUrls,
    ...portfolioUrls,
    ...regionalUrls,
  ];

  const legacyEntries: RawSitemapEntry[] = sources.activeRedirectsEnabled
    ? legacyEntriesAll.filter((item) => !sources.activeLegacyRedirectUrls.has(item.loc))
    : legacyEntriesAll;

  if (!sources.phase1PublicationEnabled) {
    return sources.extraEntries ? [...legacyEntries, ...sources.extraEntries] : legacyEntries;
  }

  const seenUrls = new Set(legacyEntries.map((item) => item.loc));
  const v2Entries: RawSitemapEntry[] = [];

  for (const canonicalPath of sources.v2ApprovedCanonicalPaths) {
    const fullUrl = `${baseUrl}${canonicalPath}`;
    if (seenUrls.has(fullUrl)) continue;
    seenUrls.add(fullUrl);
    const isRepService = /^\/services\/[^/]+$/.test(canonicalPath);
    v2Entries.push({
      loc: fullUrl,
      changefreq: isRepService ? 'weekly' : 'monthly',
      priority: isRepService ? 0.9 : 0.8,
    });
  }

  return sources.extraEntries
    ? [...legacyEntries, ...v2Entries, ...sources.extraEntries]
    : [...legacyEntries, ...v2Entries];
}

/**
 * Classifies a single canonical URL into exactly one SitemapGroupId.
 * Returns null for any unapproved, forbidden, unexpected-query, or unknown URL (fail-closed).
 *
 * Safeguard 01: Checks query string BEFORE root path so `/?k=...` never collides with `/`
 * and unexpected queries like `/?foo=bar` are never silently placed into `pages`.
 */
export function classifySitemapGroup(
  loc: string,
  options: {
    readonly baseUrl?: string;
    readonly approvedServiceSlugs?: ReadonlySet<string>;
    readonly approvedPortfolioIds?: ReadonlySet<string>;
  } = {}
): SitemapGroupId | null {
  const baseUrl = options.baseUrl ?? OFFICIAL_SITEMAP_ORIGIN;
  if (!loc.startsWith(baseUrl)) return null;

  const rest = loc.slice(baseUrl.length);
  if (rest.length > 0 && !rest.startsWith('/') && !rest.startsWith('?')) {
    return null;
  }
  if (rest.includes('#')) return null;

  const qIdx = rest.indexOf('?');
  const rawPath = qIdx === -1 ? rest : rest.slice(0, qIdx);
  const rawQuery = qIdx === -1 ? undefined : rest.slice(qIdx + 1);

  // Forbidden noindex/internal paths must never enter any group
  if (FORBIDDEN_SITEMAP_PATHS.has(rawPath)) {
    return null;
  }

  // 1. Query URLs: ONLY `/?k=<non-empty>` without additional query params -> legacy
  if (rawQuery !== undefined) {
    if (
      rawPath === '/' &&
      rawQuery.startsWith('k=') &&
      rawQuery.length > 2 &&
      !rawQuery.includes('&')
    ) {
      return 'legacy';
    }
    return null;
  }

  // 2. Pure root & static core pages
  if (rawPath === '' || rawPath === '/' || rawPath === '/services' || rawPath === '/portfolio') {
    return 'pages';
  }

  // 3. Area hubs (/areas and /areas/**)
  if (rawPath === '/areas' || rawPath.startsWith('/areas/')) {
    return 'areas';
  }

  // 4. Portfolio detail pages (/portfolio/[id])
  if (rawPath.startsWith('/portfolio/')) {
    const segs = rawPath.split('/').filter(Boolean);
    if (segs.length !== 2) return null;
    if (options.approvedPortfolioIds && !options.approvedPortfolioIds.has(segs[1])) {
      return null;
    }
    return 'portfolio';
  }

  // 5. Service intro (/services/{slug}) and Service regional pages (/services/{slug}/{prov}/...)
  if (rawPath.startsWith('/services/')) {
    const segs = rawPath.split('/').filter(Boolean);
    if (segs.length === 2) {
      if (options.approvedServiceSlugs && !options.approvedServiceSlugs.has(segs[1])) {
        return null;
      }
      return 'pages';
    }
    if (segs.length >= 4) {
      const mappedGroup = SITEMAP_SERVICE_GROUP_MAP[segs[1]];
      return mappedGroup ?? null;
    }
    return null;
  }

  return null;
}

/**
 * Partitions raw entries into the 9 child sitemap groups with strict validation.
 * Throws if `strict` is true (default) and any unclassified, duplicate, or forbidden URL exists.
 */
export function buildPartitionedSitemaps(
  rawEntries: readonly RawSitemapEntry[],
  options: {
    readonly baseUrl?: string;
    readonly state?: SitemapLastmodState | null;
    readonly strict?: boolean;
    readonly approvedServiceSlugs?: ReadonlySet<string>;
    readonly approvedPortfolioIds?: ReadonlySet<string>;
    readonly forbiddenUrls?: ReadonlySet<string>;
  } = {}
): SitemapPartitionResult {
  const strict = options.strict ?? true;
  const validState = isValidSitemapState(options.state) ? options.state : null;

  const buckets: Record<SitemapGroupId, CanonicalSitemapEntry[]> = {
    pages: [],
    areas: [],
    'window-caulking': [],
    rooftop: [],
    'exterior-wall': [],
    building: [],
    'exterior-painting': [],
    portfolio: [],
    legacy: [],
  };

  const seenLocs = new Set<string>();
  const duplicates: string[] = [];
  const unclassified: string[] = [];

  for (const item of rawEntries) {
    if (seenLocs.has(item.loc)) {
      duplicates.push(item.loc);
      continue;
    }
    seenLocs.add(item.loc);

    if (options.forbiddenUrls && options.forbiddenUrls.has(item.loc)) {
      unclassified.push(item.loc);
      continue;
    }

    const group = classifySitemapGroup(item.loc, {
      baseUrl: options.baseUrl,
      approvedServiceSlugs: options.approvedServiceSlugs,
      approvedPortfolioIds: options.approvedPortfolioIds,
    });

    if (!group) {
      unclassified.push(item.loc);
      continue;
    }

    const stateRec = validState?.urls[item.loc];
    const lastmod = stateRec && isValidIsoDateYmd(stateRec.lm) ? stateRec.lm : undefined;

    buckets[group].push({
      loc: item.loc,
      group,
      priority: item.priority,
      changefreq: item.changefreq,
      ...(lastmod ? { lastmod } : {}),
    });
  }

  if (strict && (unclassified.length > 0 || duplicates.length > 0)) {
    throw new Error(
      `Sitemap partition integrity failed: unclassified=${unclassified.length} (${unclassified.slice(0, 3).join(', ')}), duplicates=${duplicates.length}`
    );
  }

  // Deterministic ASCII sort within each group for byte-stable XML output
  const allEntries: CanonicalSitemapEntry[] = [];
  for (const cfg of SITEMAP_GROUP_ORDER) {
    buckets[cfg.id].sort((a, b) => (a.loc < b.loc ? -1 : a.loc > b.loc ? 1 : 0));
    allEntries.push(...buckets[cfg.id]);
  }

  return {
    groups: buckets,
    allEntries,
    totalUrls: allEntries.length,
    unclassified,
    duplicates,
  };
}

/**
 * Renders a deterministic `<urlset>` XML string for a single child sitemap group.
 */
export function renderChildSitemapXmlFromEntries(
  entries: readonly CanonicalSitemapEntry[],
  options: { readonly isPreview?: boolean } = {}
): string {
  if (options.isPreview) {
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${SITEMAP_XML_NAMESPACE}">\n</urlset>\n`;
  }

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<urlset xmlns="${SITEMAP_XML_NAMESPACE}">`,
  ];

  for (const entry of entries) {
    lines.push('  <url>');
    lines.push(`    <loc>${escapeXml(entry.loc)}</loc>`);
    if (entry.lastmod && isValidIsoDateYmd(entry.lastmod)) {
      lines.push(`    <lastmod>${entry.lastmod}</lastmod>`);
    }
    lines.push(`    <changefreq>${entry.changefreq}</changefreq>`);
    lines.push(`    <priority>${entry.priority}</priority>`);
    lines.push('  </url>');
  }

  lines.push('</urlset>');
  return `${lines.join('\n')}\n`;
}

/**
 * Renders a deterministic `<sitemapindex>` XML string referencing all non-empty child sitemaps.
 * Safeguard 02: Child sitemap `<lastmod>` comes ONLY from explicit `state.sitemaps[id].lastmod`
 * (never auto-inherited from max page lastmod). Omitted when null/unknown.
 */
export function renderSitemapIndexXmlFromPartition(
  partition: SitemapPartitionResult,
  options: {
    readonly baseUrl?: string;
    readonly state?: SitemapLastmodState | null;
    readonly isPreview?: boolean;
  } = {}
): string {
  if (options.isPreview) {
    return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="${SITEMAP_XML_NAMESPACE}">\n</sitemapindex>\n`;
  }

  const baseUrl = options.baseUrl ?? OFFICIAL_SITEMAP_ORIGIN;
  const validState = isValidSitemapState(options.state) ? options.state : null;

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<sitemapindex xmlns="${SITEMAP_XML_NAMESPACE}">`,
  ];

  for (const cfg of SITEMAP_GROUP_ORDER) {
    const groupEntries = partition.groups[cfg.id];
    if (!groupEntries || groupEntries.length === 0) continue; // Never emit empty child sitemap

    const groupState = validState?.sitemaps[cfg.id];
    const groupLastmod =
      groupState && isValidIsoDateYmd(groupState.lastmod) ? groupState.lastmod : undefined;

    lines.push('  <sitemap>');
    lines.push(`    <loc>${escapeXml(`${baseUrl}${cfg.path}`)}</loc>`);
    if (groupLastmod) {
      lines.push(`    <lastmod>${groupLastmod}</lastmod>`);
    }
    lines.push('  </sitemap>');
  }

  lines.push('</sitemapindex>');
  return `${lines.join('\n')}\n`;
}
