import type {
  ContactProfileId,
  ContactProfileV2,
  PageCandidateRecord,
  RainguardServiceDefinition,
  RegionDefinitionV2,
  ServiceCoverageRecord,
} from '@/lib/types/v2';
import {
  CONTACT_POLICY_REGISTRY_V2,
  DEFAULT_CONTACT_PROFILE_ID,
} from '@/data/v2/contact-policy.registry';
import { SERVICE_REGISTRY_V2 } from '@/data/v2/services.registry';
import { REGION_MASTER_V2 } from '@/data/v2/regions.registry';
import { SERVICE_COVERAGE_REGISTRY_V2 } from '@/data/v2/service-coverage.registry';
import { PAGE_CANDIDATES_REGISTRY_V2 } from '@/data/v2/page-candidates.registry';

/**
 * Rainguard V2.0 Unified SSOT Resolver (STEP 05A — ISOLATED)
 * Single O(1) lookup layer shared by URL, Meta, Schema, Indexing, Sitemap, and Migration engines.
 */

const SERVICE_BY_ID = new Map<string, RainguardServiceDefinition>(
  SERVICE_REGISTRY_V2.map((s) => [s.serviceId, s])
);
const SERVICE_BY_SLUG = new Map<string, RainguardServiceDefinition>(
  SERVICE_REGISTRY_V2.map((s) => [s.slug, s])
);
const REGION_BY_ID = new Map<string, RegionDefinitionV2>(
  REGION_MASTER_V2.map((r) => [r.regionId, r])
);
const COVERAGE_BY_KEY = new Map<string, ServiceCoverageRecord>(
  SERVICE_COVERAGE_REGISTRY_V2.map((c) => [`${c.serviceId}::${c.regionId}`, c])
);
const CANDIDATE_BY_ID = new Map<string, PageCandidateRecord>(
  PAGE_CANDIDATES_REGISTRY_V2.map((p) => [p.pageId, p])
);
const CANDIDATE_BY_PATH = new Map<string, PageCandidateRecord>(
  PAGE_CANDIDATES_REGISTRY_V2.map((p) => [p.canonicalPathCandidate, p])
);

export function getServiceById(serviceId?: string | null): RainguardServiceDefinition | null {
  if (!serviceId) return null;
  return SERVICE_BY_ID.get(serviceId) ?? null;
}

export function getServiceBySlug(slug?: string | null): RainguardServiceDefinition | null {
  if (!slug) return null;
  return SERVICE_BY_SLUG.get(slug) ?? null;
}

export function getRegionById(regionId?: string | null): RegionDefinitionV2 | null {
  if (!regionId) return null;
  return REGION_BY_ID.get(regionId) ?? null;
}

export function getServiceCoverage(
  serviceId?: string | null,
  regionId?: string | null
): ServiceCoverageRecord | null {
  if (!serviceId || !regionId) return null;
  return COVERAGE_BY_KEY.get(`${serviceId}::${regionId}`) ?? null;
}

export function getPageCandidateById(pageId?: string | null): PageCandidateRecord | null {
  if (!pageId) return null;
  return CANDIDATE_BY_ID.get(pageId) ?? null;
}

export function getPageCandidateByPath(normalizedPath?: string | null): PageCandidateRecord | null {
  if (!normalizedPath) return null;
  return CANDIDATE_BY_PATH.get(normalizedPath) ?? null;
}

export function resolveContactProfileV2(profileId?: ContactProfileId | null): ContactProfileV2 {
  if (profileId === 'CT01') return CONTACT_POLICY_REGISTRY_V2.CT01;
  return CONTACT_POLICY_REGISTRY_V2[DEFAULT_CONTACT_PROFILE_ID]; // CT02 default (P04 CONFIRMED)
}

export function resolveContactForCandidate(candidate?: PageCandidateRecord | null): ContactProfileV2 {
  if (!candidate) return CONTACT_POLICY_REGISTRY_V2[DEFAULT_CONTACT_PROFILE_ID];
  return resolveContactProfileV2(candidate.contactProfileId);
}
