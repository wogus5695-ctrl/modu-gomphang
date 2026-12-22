import rawStore from './regional-manuscripts.json';

/**
 * Rainguard V2.0 SIMPLE_7 Regional Manuscript Registry (STEP 08)
 * - Stores ONLY the 3 approved Gemini manuscript fields per page_id:
 *   1. displayHeading (E: section_title)
 *   2. paragraphs (F: section_body -> 3 paragraphs)
 *   3. consultCardItems (G: preparation_items -> 3 items)
 * - Strictly separated from PageCandidate publication/indexing/migration state.
 */

export interface RegionalManuscriptRecordV2 {
  readonly pageId: string;
  readonly displayHeading: string;
  readonly paragraphs: readonly string[];
  readonly consultCardItems: readonly string[];
  readonly contentHash: string;
}

interface RegionalManuscriptStoreV2 {
  readonly schemaVersion: string;
  readonly sourceFile: string;
  readonly sourceSha256: string;
  readonly totalCount: number;
  readonly items: Readonly<Record<string, RegionalManuscriptRecordV2>>;
}

const STORE = rawStore as RegionalManuscriptStoreV2;

export const REGIONAL_MANUSCRIPT_TOTAL_COUNT_V2 = STORE.totalCount;

export function getRegionalManuscriptByPageIdV2(
  pageId?: string | null
): RegionalManuscriptRecordV2 | null {
  if (!pageId) return null;
  const item = STORE.items[pageId];
  if (!item || !item.displayHeading || item.paragraphs.length === 0) return null;
  return item;
}
