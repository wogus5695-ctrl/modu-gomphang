import { OFFICIAL_SITE_ORIGIN_V2 } from '@/data/v2/contact-policy.registry';
import { isOfficialProductionHostV2 } from './indexing-engine';

/**
 * Rainguard V2.0 Robots Engine (STEP 05A — ISOLATED)
 * Adapted from Teumsaecare V2.0 lib/seo/indexing-engine.ts :: generateRobotsTxt.
 * - Preview or non-official hosts receive Disallow: / (note: Disallow alone does not deindex
 *   already-indexed URLs; Preview also requires X-Robots-Tag: noindex, nofollow, noarchive).
 */

export interface RobotsEngineOptions {
  readonly host?: string | null;
  readonly isPreviewEnv?: boolean;
}

export function generateRobotsTxtV2(options: RobotsEngineOptions = {}): string {
  const isPreview = Boolean(options.isPreviewEnv);
  const hostValid = options.host ? isOfficialProductionHostV2(options.host) : true;

  if (isPreview || !hostValid) {
    return `User-agent: *\nDisallow: /\n`;
  }

  return `User-agent: *\nAllow: /\nDisallow: /private/\n\nSitemap: ${OFFICIAL_SITE_ORIGIN_V2}/sitemap.xml\n`;
}
