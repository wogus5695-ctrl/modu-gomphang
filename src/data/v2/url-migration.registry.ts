import type { UrlMigrationRecord } from '@/lib/types/v2';
import migrationData from './url-migration.json';

/**
 * Rainguard V2.0 URL Migration Registry (STEP 04 — DATA ONLY)
 * Tracks all 6,909 legacy inventory URLs. All redirectStatus values are strictly INACTIVE.
 */
export const URL_MIGRATION_REGISTRY_V2: readonly UrlMigrationRecord[] =
  migrationData as readonly UrlMigrationRecord[];
