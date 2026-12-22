import type { PageCandidateRecord } from '@/lib/types/v2';
import { OFFICIAL_SITE_ORIGIN_V2 } from '@/data/v2/contact-policy.registry';
import { PAGE_CANDIDATES_REGISTRY_V2 } from '@/data/v2/page-candidates.registry';
import { buildCanonicalUrlV2 } from './url-engine';
import {
  evaluateHostAccessV2,
  evaluateV2IndexingGate,
  type IndexingContextOptions,
} from './indexing-engine';

/**
 * Rainguard V2.0 Sitemap Engine (STEP 05A — ISOLATED)
 * Adapted from Teumsaecare V2.0 lib/seo/indexing-engine.ts + app/sitemap.xml/route.ts.
 * - Strictly separates V2 Sitemap from existing live src/app/sitemap.ts
 * - Never emits new Date() as lastmod (requires factual contentUpdatedAt map)
 * - Untrusted / Preview / non-official Host ALWAYS receives an empty valid XML
 */

export interface V2SitemapBuildOptions extends IndexingContextOptions {
  readonly host?: string | null;
  readonly candidates?: readonly PageCandidateRecord[];
  readonly contentUpdatedAtByPageId?: Readonly<Record<string, string>>;
  readonly excludedRedirectSourceUrls?: ReadonlySet<string>;
}

export interface V2SitemapBuildResult {
  readonly xml: string;
  readonly urlCount: number;
  readonly hostAllowed: boolean;
  readonly hostReason: string;
  readonly byteLength: number;
  readonly urls: readonly string[];
}

export function buildV2SitemapXml(options: V2SitemapBuildOptions = {}): V2SitemapBuildResult {
  const hostEval = evaluateHostAccessV2({
    host: options.host,
    isPreviewEnv: options.isPreviewEnv,
    publicationEnabled: options.publicationEnabled,
  });

  if (!hostEval.allowed) {
    const emptyXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n</urlset>`;
    return {
      xml: emptyXml,
      urlCount: 0,
      hostAllowed: false,
      hostReason: hostEval.reason,
      byteLength: Buffer.byteLength(emptyXml, 'utf8'),
      urls: [],
    };
  }

  const candidates = options.candidates ?? PAGE_CANDIDATES_REGISTRY_V2;
  const updatedMap = options.contentUpdatedAtByPageId ?? {};
  const excludedSources = options.excludedRedirectSourceUrls ?? new Set<string>();
  const seenLocs = new Set<string>();
  const nodes: string[] = [];
  const urls: string[] = [];

  for (const c of candidates) {
    const gate = evaluateV2IndexingGate(c, options);
    if (!gate.isV2SitemapEligible) continue;
    const loc = buildCanonicalUrlV2(c.canonicalPathCandidate, OFFICIAL_SITE_ORIGIN_V2);
    if (!loc || seenLocs.has(loc) || excludedSources.has(loc)) continue;
    seenLocs.add(loc);
    urls.push(loc);
    const lastmod = updatedMap[c.pageId];
    const lastmodTag = lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : '';
    nodes.push(`  <url>\n    <loc>${loc}</loc>${lastmodTag}\n  </url>`);
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${nodes.join('\n')}\n</urlset>`;
  return {
    xml,
    urlCount: urls.length,
    hostAllowed: true,
    hostReason: hostEval.reason,
    byteLength: Buffer.byteLength(xml, 'utf8'),
    urls,
  };
}
