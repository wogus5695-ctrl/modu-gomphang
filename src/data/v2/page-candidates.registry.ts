import type { PageCandidateRecord } from '@/lib/types/v2';
import candidatesData from './page-candidates.json';

/**
 * Rainguard V2.0 PageDocument Candidate Registry (STEP 04 — DATA ONLY)
 * All candidates are strictly UNPUBLISHED_CANDIDATE in STEP 04.
 */
export const PAGE_CANDIDATES_REGISTRY_V2: readonly PageCandidateRecord[] =
  candidatesData as readonly PageCandidateRecord[];
