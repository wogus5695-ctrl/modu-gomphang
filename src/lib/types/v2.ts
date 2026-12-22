/**
 * Rainguard V2.0 Core Data Contracts (STEP 04 — DATA ONLY)
 * Reuses Teumsaecare V2.0 data contracts with Rainguard 3-province & migration extensions.
 * Standalone module: NOT imported by existing operating code in STEP 04.
 */

export type EditorialStatus = 'DRAFT' | 'REVIEW' | 'READY';
export type VisibilityStatus = 'PRIVATE' | 'PUBLIC' | 'RETIRED';
export type IndexPolicy = 'ALLOW' | 'NOINDEX';

export type ContactProfileId = 'CT01' | 'CT02';
export type ServiceCode = 'S01' | 'S02' | 'S03' | 'S04' | 'S05' | 'S06';
export type HeroSlotId = 'H00' | 'H01' | 'H02' | 'H03' | 'H04' | 'H05' | 'H06';
export type ProvinceCode = 'seoul' | 'gyeonggi' | 'incheon';

export type PageType =
  | 'HOME'
  | 'SERVICE_INDEX'
  | 'SERVICE'
  | 'AREA_INDEX'
  | 'AREA'
  | 'SERVICE_AREA'
  | 'CASE_INDEX'
  | 'CASE';

export type RegionLevel = 'SIDO' | 'SIGUGUN' | 'DONG';
export type RegionSubdivisionType =
  | 'SIDO'
  | 'SI'
  | 'GU'
  | 'GUN'
  | 'HAENGJEONG_DONG'
  | 'BEOPJEONG_DONG'
  | 'EUP_MYEON'
  | 'NON_STANDARD_ALIAS';

export type DocumentTargetClass =
  | 'INDEPENDENT_CANDIDATE'
  | 'PARENT_CLASSIFICATION'
  | 'COMPOSITE_KEYWORD_AREA'
  | 'REGION_ALIAS'
  | 'DEFERRED_REVIEW';

export type VerificationStatus =
  | 'OBSERVED'
  | 'UNVERIFIED'
  | 'DATA_VERIFICATION_REQUIRED'
  | 'DEFERRED_REVIEW';

export type OfficialCodeType = 'BEOPJEONG_DONG' | 'HAENGJEONG_DONG' | 'UNVERIFIED';

export type MappingType =
  | 'ONE_TO_ONE'
  | 'MANY_TO_ONE'
  | 'AMBIGUOUS'
  | 'NO_EQUIVALENT'
  | 'UNCHANGED';

export type MigrationAction =
  | 'KEEP'
  | 'REDIRECT'
  | 'MERGE'
  | 'REVIEW'
  | 'RETIRE'
  | 'FIX_BROKEN_REFERENCE';

export type ContactCompatibility = 'MATCH' | 'CONFLICT' | 'UNRESOLVED' | 'NOT_APPLICABLE';

export interface ContactProfileV2 {
  readonly contactProfileId: ContactProfileId;
  readonly label: string;
  readonly phone: string;
  readonly phoneHref: string;
  readonly enableKakao: true; // P05 CONFIRMED: all user-facing pages expose KakaoTalk CTA
  readonly kakaoChannelUrl: string;
  readonly kakaoChannelVerificationStatus: VerificationStatus;
  readonly scopeDescription: string;
}

export interface RainguardServiceDefinition {
  readonly serviceCode: ServiceCode;
  readonly serviceId: string;
  readonly slug: string;
  readonly displayName: string;
  readonly primaryKeyword: string;
  readonly keywordCluster: readonly string[];
  readonly legacyKeywordAliases: readonly string[];
  readonly contactProfileId: ContactProfileId;
  readonly heroSlotId: HeroSlotId;
  readonly relatedServiceIds: readonly string[];
  readonly existingPortfolioIds: readonly string[];
  readonly contentSpecReference: string;
  readonly serviceCoverage: 'EXISTING_CONFIRMED' | 'APPROVED_EXPANSION_CANDIDATE';
  readonly publicationStatus: 'UNPUBLISHED_CANDIDATE';
  readonly displayOrder: number;
  readonly active: boolean;
}

export interface LegacyKeywordMappingRecord {
  readonly legacyKeyword: string;
  readonly legacyGroup: 'SERVICES' | 'WATERPROOF_SERVICES';
  readonly targetServiceCode: ServiceCode | null;
  readonly targetServiceId: string | null;
  readonly requiredContactProfileId: ContactProfileId;
  readonly mappingPolicy: 'DIRECT' | 'CLUSTER_MERGE' | 'SEPARATE_REVIEW_RECOMMENDED';
  readonly searchIntentSummary: string;
  readonly preservationRequirements: string;
  readonly notes: string;
}

export interface RegionDefinitionV2 {
  readonly regionId: string;
  readonly name: string;
  readonly fullName: string;
  readonly level: RegionLevel;
  readonly regionSlug: string;
  readonly provinceId: ProvinceCode;
  readonly cityId: string | null;
  readonly districtId: string | null;
  readonly parentRegionId: string | null;
  readonly subdivisionType: RegionSubdivisionType;
  readonly officialCode: string | null;
  readonly beopjeongCode: string | null;
  readonly haengjeongCode: string | null;
  readonly officialCodeType: OfficialCodeType;
  readonly aliases: readonly string[];
  readonly documentTargetClass: DocumentTargetClass;
  readonly serviceCoverage: 'EXISTING_CONFIRMED' | 'RESTORED_CANDIDATE' | 'UNVERIFIED';
  readonly verificationStatus: VerificationStatus;
  readonly sourceReference: string;
  readonly effectiveDate: string;
}

export interface RegionSourceMappingRecord {
  readonly sourceOrder: number;
  readonly sourceFile: string;
  readonly sourceGroup: string;
  readonly rawRegionName: string;
  readonly rawParentName: string;
  readonly rawLevel: string;
  readonly generatesLegacyQueryUrl: boolean;
  readonly isFirstOccurrenceInSitemap: boolean;
  readonly normalizedRegionId: string | null;
  readonly normalizationType:
    | 'DIRECT_VALID'
    | 'SAME_REGION_DUPLICATE_MERGED'
    | 'HOMONYMOUS_DONG_SEPARATED'
    | 'ALIAS_NORMALIZED'
    | 'PROVINCE_MISCLASSIFICATION_FIXED'
    | 'INCHEON_REORG_1_TO_N_ISOLATED'
    | 'INCHEON_REORG_RESOLVED'
    | 'NON_STANDARD_ISOLATED'
    | 'YANGCHEON_RESTORED';
  readonly verificationStatus: VerificationStatus;
  readonly notes: string;
}

export interface RegionAmbiguityRecord {
  readonly legacyRegionName: string;
  readonly ambiguityCategory: 'HOMONYMOUS_DONG' | 'INCHEON_REORG_1_TO_N' | 'NON_STANDARD_NAME' | 'SIDO_ONLY';
  readonly candidateRegionIds: readonly string[];
  readonly existingResolverResult: string;
  readonly ambiguityReason: string;
  readonly resolutionEvidence: string;
  readonly reviewStatus: 'REVIEW_REQUIRED';
}

export interface ServiceCoverageRecord {
  readonly coverageId: string;
  readonly serviceCode: ServiceCode;
  readonly serviceId: string;
  readonly regionId: string;
  readonly provinceId: ProvinceCode;
  readonly coverageStatus:
    | 'EXISTING_KEYWORD_CONFIRMED'
    | 'HOMONYMOUS_DONG_SEPARATED_CANDIDATE'
    | 'NEW_EXPANSION_CANDIDATE'
    | 'RESTORED_REGION_CANDIDATE'
    | 'UNVERIFIED_HOLD';
  readonly hasLegacyKeyword: boolean;
  readonly publicationStatus: 'UNPUBLISHED_CANDIDATE';
  readonly notes: string;
}

export interface PageCandidateRecord {
  readonly pageId: string;
  readonly pageType: PageType;
  readonly serviceId: string | null;
  readonly regionId: string | null;
  readonly canonicalPathCandidate: string;
  readonly relatedKeywords: readonly string[];
  readonly contactProfileId: ContactProfileId;
  readonly legacySourceCount: number;
  readonly contentStatus: 'PENDING_CONTENT' | 'EXISTING_REUSE';
  readonly existingLiveStatus: 'LIVE_PROTECTED' | 'NONE';
  readonly publicationStatus: 'UNPUBLISHED_CANDIDATE';
  readonly verificationStatus: VerificationStatus;
}

export interface UrlMigrationRecord {
  readonly legacyUrl: string;
  readonly legacyKeyword: string;
  readonly legacyRouteType: string;
  readonly legacySitemapStatus: string;
  readonly legacyCanonical: string;
  readonly legacyService: string;
  readonly legacyRegion: string;
  readonly legacyContactProfileId: string;
  readonly requiredContactProfileId: ContactProfileId | 'NONE';
  readonly targetServiceId: string | null;
  readonly targetRegionId: string | null;
  readonly targetPageId: string | null;
  readonly targetUrl: string | null;
  readonly targetContactProfileId: ContactProfileId | 'NONE';
  readonly contactCompatibility: ContactCompatibility;
  readonly mappingType: MappingType;
  readonly migrationAction: MigrationAction;
  readonly migrationReason: string;
  readonly publicationStatus: 'UNPUBLISHED' | 'EXISTING_LIVE' | 'BROKEN_SOURCE';
  readonly redirectStatus: 'INACTIVE' | 'ACTIVE'; // STEP 04~05B data values are strictly INACTIVE
  readonly reviewStatus: 'CANDIDATE_READY' | 'APPROVED' | 'REVIEW_REQUIRED' | 'KEEP_EXISTING' | 'FIX_REQUIRED';
  readonly candidateRegionIds: readonly string[];
  readonly evidence: string;
  readonly notes: string;
}
