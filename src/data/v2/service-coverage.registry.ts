import type { ServiceCoverageRecord } from '@/lib/types/v2';
import coverageData from './service-coverage.json';

/**
 * Rainguard V2.0 Service Coverage Registry (STEP 04 — DATA ONLY)
 * Separates existing keyword-backed coverage from S05/Yangcheon expansion candidates.
 */
export const SERVICE_COVERAGE_REGISTRY_V2: readonly ServiceCoverageRecord[] =
  coverageData as readonly ServiceCoverageRecord[];
