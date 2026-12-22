import type { RegionAmbiguityRecord, RegionSourceMappingRecord } from '@/lib/types/v2';
import sourceMappingData from './region-source-mapping.json';
import ambiguityData from './region-ambiguity.json';

/**
 * Rainguard V2.0 Region Source Traceability & Ambiguity Registry (STEP 04 — DATA ONLY)
 */
export const REGION_SOURCE_MAPPING_V2: readonly RegionSourceMappingRecord[] =
  sourceMappingData as readonly RegionSourceMappingRecord[];

export const REGION_AMBIGUITY_REGISTRY_V2: readonly RegionAmbiguityRecord[] =
  ambiguityData as readonly RegionAmbiguityRecord[];
