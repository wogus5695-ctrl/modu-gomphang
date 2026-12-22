import type { RegionDefinitionV2 } from '@/lib/types/v2';
import regionsData from './regions.data.json';

/**
 * Rainguard V2.0 Region Master Registry (STEP 04 — DATA ONLY)
 * Generated deterministically from normalized Seoul / Gyeonggi / Incheon official hierarchy.
 */
export const REGION_MASTER_V2: readonly RegionDefinitionV2[] = regionsData as readonly RegionDefinitionV2[];

export function getRegionByIdV2(regionId: string): RegionDefinitionV2 | undefined {
  return REGION_MASTER_V2.find((r) => r.regionId === regionId);
}
