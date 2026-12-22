import type {
  PageCandidateRecord,
  ProvinceCode,
  RainguardServiceDefinition,
  RegionDefinitionV2,
} from '@/lib/types/v2';
import { REGION_MASTER_V2 } from '@/data/v2/regions.registry';
import { SERVICE_REGISTRY_V2 } from '@/data/v2/services.registry';
import {
  getPageCandidateByPath,
  getRegionById,
  getServiceById,
  getServiceBySlug,
  getServiceCoverage,
} from './resolver';
import { buildAreaHubPathV2, buildRegionalServicePathV2, buildServicePathV2 } from './url-engine';
import { evaluateV2IndexingGate, isLocalQaModeEnabledV2 } from './indexing-engine';
import {
  ALL_APPROVED_PAGE_IDS_V2,
  ALL_REGIONAL_APPROVED_PAGE_IDS_V2,
  PHASE1_PUBLICATION_ENABLED_V2,
  isApprovedPublishedPageIdV2,
} from '@/data/v2/publication.registry';
import type { V2BreadcrumbItem } from './schema-engine';

/**
 * Rainguard V2.0 Navigation Hubs & Hierarchical Link Resolver (STEP 05B)
 * Reuses Teumsaecare V2.0 hierarchical navigation pattern for Seoul / Gyeonggi / Incheon.
 * - Uses REGION_MASTER_V2, SERVICE_REGISTRY_V2, PAGE_CANDIDATES_REGISTRY_V2 as SSOT.
 * - Never auto-expands S05 (roof-waterproofing) regional candidates.
 * - Never exposes unpublished V2 candidates when Local QA Mode is OFF.
 */

export interface ProvinceMetaV2 {
  readonly code: ProvinceCode;
  readonly name: string;
  readonly shortName: string;
  readonly path: string;
  readonly districtCount: number;
}

const PROVINCE_LABELS: Readonly<Record<ProvinceCode, { name: string; shortName: string }>> = {
  seoul: { name: '서울특별시', shortName: '서울' },
  gyeonggi: { name: '경기도', shortName: '경기' },
  incheon: { name: '인천광역시', shortName: '인천' },
};

const PROVINCE_ORDER: readonly ProvinceCode[] = ['seoul', 'gyeonggi', 'incheon'];

// Pre-index districts and dongs once at module load
const DISTRICTS_BY_PROVINCE = new Map<ProvinceCode, RegionDefinitionV2[]>();
const DONGS_BY_DISTRICT = new Map<string, RegionDefinitionV2[]>();

for (const code of PROVINCE_ORDER) {
  DISTRICTS_BY_PROVINCE.set(code, []);
}

const PARENT_CLASSIFICATION_TO_CITY_ID: Readonly<Record<string, string>> = {
  'gyeonggi-bucheon-wonmigu': 'gyeonggi-bucheon',
  'gyeonggi-bucheon-sosagu': 'gyeonggi-bucheon',
  'gyeonggi-bucheon-ojeonggu': 'gyeonggi-bucheon',
  'gyeonggi-anyang-manangu': 'gyeonggi-anyang',
  'gyeonggi-anyang-dongangu': 'gyeonggi-anyang',
  'gyeonggi-seongnam-sujeonggu': 'gyeonggi-seongnam',
  'gyeonggi-seongnam-jungwongu': 'gyeonggi-seongnam',
  'gyeonggi-seongnam-bundanggu': 'gyeonggi-seongnam',
};

for (const r of REGION_MASTER_V2) {
  if (r.documentTargetClass !== 'INDEPENDENT_CANDIDATE') continue;
  if (r.level === 'SIGUGUN') {
    DISTRICTS_BY_PROVINCE.get(r.provinceId)?.push(r);
  } else if (r.level === 'DONG' && r.districtId) {
    const list = DONGS_BY_DISTRICT.get(r.districtId) ?? [];
    list.push(r);
    DONGS_BY_DISTRICT.set(r.districtId, list);
    // Attach general-gu dongs (whose parent gu is PARENT_CLASSIFICATION) under their parent city hub/district too
    const parentCityId = PARENT_CLASSIFICATION_TO_CITY_ID[r.districtId];
    if (parentCityId) {
      const cityList = DONGS_BY_DISTRICT.get(parentCityId) ?? [];
      cityList.push(r);
      DONGS_BY_DISTRICT.set(parentCityId, cityList);
    }
  }
}

for (const list of DISTRICTS_BY_PROVINCE.values()) {
  list.sort((a, b) => a.fullName.localeCompare(b.fullName, 'ko'));
}
for (const list of DONGS_BY_DISTRICT.values()) {
  list.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}

export function isCandidateAccessibleV2(candidate: PageCandidateRecord | null | undefined): boolean {
  if (!candidate) return false;
  if (isLocalQaModeEnabledV2()) return true;
  if (candidate.existingLiveStatus === 'LIVE_PROTECTED') return true;
  if (isApprovedPublishedPageIdV2(candidate.pageId)) {
    const gate = evaluateV2IndexingGate(candidate, {
      publicationEnabled: PHASE1_PUBLICATION_ENABLED_V2,
      isPreviewEnv: false,
      approvedPageIds: ALL_APPROVED_PAGE_IDS_V2,
      contentCompletedPageIds: ALL_REGIONAL_APPROVED_PAGE_IDS_V2,
    });
    return gate.isV2PublishEligible;
  }
  const gate = evaluateV2IndexingGate(candidate);
  return gate.isV2PublishEligible;
}

export function getProvincesV2(): readonly ProvinceMetaV2[] {
  return PROVINCE_ORDER.map((code) => {
    const allDistricts = DISTRICTS_BY_PROVINCE.get(code) ?? [];
    const accessibleCount = allDistricts.filter((dist) => {
      const hubPath = buildAreaHubPathV2(code, dist.regionId);
      const hubCandidate = hubPath ? getPageCandidateByPath(hubPath) : null;
      return isCandidateAccessibleV2(hubCandidate);
    }).length;
    return {
      code,
      name: PROVINCE_LABELS[code].name,
      shortName: PROVINCE_LABELS[code].shortName,
      path: buildAreaHubPathV2(code) ?? `/areas/${code}`,
      districtCount: accessibleCount,
    };
  });
}

export function getProvinceMetaV2(provinceCode: string): ProvinceMetaV2 | null {
  if (provinceCode !== 'seoul' && provinceCode !== 'gyeonggi' && provinceCode !== 'incheon') {
    return null;
  }
  return getProvincesV2().find((p) => p.code === provinceCode) ?? null;
}

export function getDistrictsForProvinceV2(provinceCode: ProvinceCode): readonly RegionDefinitionV2[] {
  return DISTRICTS_BY_PROVINCE.get(provinceCode) ?? [];
}

export function getDongsForDistrictV2(districtRegionId: string): readonly RegionDefinitionV2[] {
  return DONGS_BY_DISTRICT.get(districtRegionId) ?? [];
}

/**
 * Returns a human-readable disambiguated display label for a region.
 * - Gyeonggi general districts include parent city (e.g. "경기도 수원시 장안구" / "수원시 장안구")
 * - Homonymous dongs include parent district (e.g. "서울 강남구 신사동")
 */
export function getDisambiguatedRegionLabelV2(region: RegionDefinitionV2): string {
  return region.fullName;
}

export interface NavLinkItemV2 {
  readonly label: string;
  readonly href: string;
  readonly badge?: string;
}

/**
 * Returns crawlable regional links for a representative service (grouped by province).
 * Strictly excludes S05 roof-waterproofing regional expansion candidates (NEW_EXPANSION_CANDIDATE).
 */
export function getDistrictLinksForServiceV2(
  serviceSlug: string,
  provinceCode: ProvinceCode
): readonly NavLinkItemV2[] {
  const service = getServiceBySlug(serviceSlug);
  if (!service) return [];

  const districts = getDistrictsForProvinceV2(provinceCode);
  const links: NavLinkItemV2[] = [];

  for (const dist of districts) {
    const cov = getServiceCoverage(service.serviceId, dist.regionId);
    const label = dist.fullName.replace(/^(서울특별시|경기도|인천광역시)\s+/, '');
    if (cov && cov.coverageStatus !== 'NEW_EXPANSION_CANDIDATE' && cov.coverageStatus !== 'UNVERIFIED_HOLD') {
      const href = buildRegionalServicePathV2(service.slug, dist.regionId);
      const candidate = href ? getPageCandidateByPath(href) : null;
      if (href && candidate && isCandidateAccessibleV2(candidate)) {
        links.push({
          label,
          href,
          badge: cov.coverageStatus === 'RESTORED_REGION_CANDIDATE' ? '복원 후보' : undefined,
        });
        continue;
      }
    }
    // If district-level SERVICE_AREA is not published, check if child DONG pages ARE published
    // (e.g. Gyeonggi general-gu districts) and link to the published Area Hub so 100% of dongs are reachable.
    const childDongs = getChildDongLinksForServiceAreaV2(service.slug, dist);
    if (childDongs.length > 0) {
      const hubPath = buildAreaHubPathV2(provinceCode, dist.regionId);
      const hubCand = hubPath ? getPageCandidateByPath(hubPath) : null;
      if (hubPath && hubCand && isCandidateAccessibleV2(hubCand)) {
        links.push({
          label,
          href: hubPath,
          badge: `동별 ${childDongs.length}곳`,
        });
      }
    }
  }

  return links;
}

/**
 * Returns child dong links for a district-level SERVICE_AREA page.
 */
export function getChildDongLinksForServiceAreaV2(
  serviceSlug: string,
  districtRegion: RegionDefinitionV2
): readonly NavLinkItemV2[] {
  const service = getServiceBySlug(serviceSlug);
  if (!service || districtRegion.level !== 'SIGUGUN') return [];

  const dongs = getDongsForDistrictV2(districtRegion.regionId);
  const links: NavLinkItemV2[] = [];

  for (const dong of dongs) {
    const cov = getServiceCoverage(service.serviceId, dong.regionId);
    if (!cov || cov.coverageStatus === 'NEW_EXPANSION_CANDIDATE' || cov.coverageStatus === 'UNVERIFIED_HOLD') {
      continue;
    }
    const href = buildRegionalServicePathV2(service.slug, dong.regionId);
    if (!href) continue;
    const candidate = getPageCandidateByPath(href);
    if (!candidate || !isCandidateAccessibleV2(candidate)) continue;
    links.push({
      label: dong.fullName.replace(/^(서울특별시|경기도|인천광역시)\s+/, ''),
      href,
      badge:
        cov.coverageStatus === 'HOMONYMOUS_DONG_SEPARATED_CANDIDATE'
          ? '동명 분리'
          : cov.coverageStatus === 'RESTORED_REGION_CANDIDATE'
            ? '복원 후보'
            : undefined,
    });
  }

  return links;
}

/**
 * Returns available service links for a given region (used on /areas/[province]/[district] and sibling service switchers).
 */
export function getServiceLinksForRegionV2(
  region: RegionDefinitionV2,
  excludeServiceId?: string | null
): readonly NavLinkItemV2[] {
  const links: NavLinkItemV2[] = [];

  for (const svc of SERVICE_REGISTRY_V2) {
    if (!svc.active || svc.serviceId === excludeServiceId) continue;
    const cov = getServiceCoverage(svc.serviceId, region.regionId);
    if (!cov || cov.coverageStatus === 'NEW_EXPANSION_CANDIDATE' || cov.coverageStatus === 'UNVERIFIED_HOLD') {
      continue;
    }
    const href = buildRegionalServicePathV2(svc.slug, region.regionId);
    if (!href) continue;
    const candidate = getPageCandidateByPath(href);
    if (!candidate || !isCandidateAccessibleV2(candidate)) continue;
    links.push({
      label: `${region.name} ${svc.displayName}`,
      href,
    });
  }

  return links;
}

export function getRelatedServiceLinksV2(service: RainguardServiceDefinition): readonly NavLinkItemV2[] {
  const links: NavLinkItemV2[] = [];
  for (const relId of service.relatedServiceIds) {
    const rel = getServiceById(relId);
    if (!rel) continue;
    const href = buildServicePathV2(rel.slug);
    if (!href) continue;
    const candidate = getPageCandidateByPath(href);
    if (!candidate) continue;
    if (rel.slug === 'window-caulking' || isCandidateAccessibleV2(candidate)) {
      links.push({ label: rel.displayName, href });
    }
  }
  return links;
}

export function getBreadcrumbsForCandidateV2(candidate: PageCandidateRecord): readonly V2BreadcrumbItem[] {
  const items: V2BreadcrumbItem[] = [{ label: '홈', path: '/' }];

  if (candidate.pageType === 'SERVICE') {
    const svc = getServiceById(candidate.serviceId);
    items.push({ label: '서비스 안내', path: '/services' });
    if (svc) items.push({ label: svc.displayName, path: candidate.canonicalPathCandidate });
    return items;
  }

  if (candidate.pageType === 'SERVICE_AREA') {
    const svc = getServiceById(candidate.serviceId);
    const reg = getRegionById(candidate.regionId);
    items.push({ label: '서비스 안내', path: '/services' });
    if (svc) items.push({ label: svc.displayName, path: buildServicePathV2(svc.slug) ?? `/services/${svc.slug}` });
    if (reg) {
      const prov = getProvinceMetaV2(reg.provinceId);
      if (prov) items.push({ label: prov.name, path: prov.path });
      if (reg.level === 'DONG' && reg.districtId) {
        const dist = getRegionById(reg.districtId);
        if (dist && svc) {
          const distHref = buildRegionalServicePathV2(svc.slug, dist.regionId);
          if (distHref) items.push({ label: dist.name, path: distHref });
        }
      }
      items.push({ label: reg.name, path: candidate.canonicalPathCandidate });
    }
    return items;
  }

  if (candidate.pageType === 'AREA_INDEX') {
    items.push({ label: '시공지역 안내', path: '/areas' });
    return items;
  }

  if (candidate.pageType === 'AREA') {
    items.push({ label: '시공지역 안내', path: '/areas' });
    const segs = candidate.canonicalPathCandidate.replace(/^\/+/, '').split('/');
    const provCode = segs[1];
    const prov = provCode ? getProvinceMetaV2(provCode) : null;
    if (prov) {
      items.push({ label: prov.name, path: prov.path });
    }
    if (segs.length >= 3 && candidate.regionId) {
      const dist = getRegionById(candidate.regionId);
      if (dist) items.push({ label: dist.name, path: candidate.canonicalPathCandidate });
    }
    return items;
  }

  return items;
}
