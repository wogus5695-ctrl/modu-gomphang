import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { parseAndValidateV2Path } from '@/lib/v2/url-engine';
import { getPageCandidateByPath, getRegionById, getServiceById } from '@/lib/v2/resolver';
import { buildMetadataForCandidateV2 } from '@/lib/v2/meta-engine';
import { isPreviewEnvironmentV2 } from '@/lib/v2/indexing-engine';
import {
  ALL_APPROVED_PAGE_IDS_V2,
  ALL_REGIONAL_APPROVED_PAGE_IDS_V2,
  PHASE1_PUBLICATION_ENABLED_V2,
} from '@/data/v2/publication.registry';
import { isCandidateAccessibleV2 } from '@/lib/v2/navigation-hubs';
import V2ServiceAreaPageView from '@/components/v2/V2ServiceAreaPageView';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{
    slug: string;
    provinceSlug: string;
    districtSlug: string;
    regionSlug: string;
  }>;
};

function resolveDongCandidate(
  slug: string,
  provinceSlug: string,
  districtSlug: string,
  regionSlug: string
) {
  const path = `/services/${slug}/${provinceSlug}/${districtSlug}/${regionSlug}`;
  const parsed = parseAndValidateV2Path(path);
  if (!parsed.valid || !parsed.normalizedPath) return null;

  const candidate = getPageCandidateByPath(parsed.normalizedPath);
  if (!candidate || candidate.pageType !== 'SERVICE_AREA' || !isCandidateAccessibleV2(candidate)) return null;

  const service = getServiceById(candidate.serviceId);
  const region = getRegionById(candidate.regionId);
  if (!service || !region || region.level !== 'DONG') return null;

  const parentDistrict = region.districtId ? getRegionById(region.districtId) : null;
  if (
    !parentDistrict ||
    region.provinceId !== provinceSlug ||
    parentDistrict.regionSlug !== districtSlug ||
    region.regionSlug !== regionSlug
  ) {
    return null;
  }

  return { candidate, service, region };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, provinceSlug, districtSlug, regionSlug } = await params;
  const resolved = resolveDongCandidate(slug, provinceSlug, districtSlug, regionSlug);
  if (!resolved) {
    return {
      title: { absolute: '페이지를 찾을 수 없습니다 | 레인가드' },
      robots: { index: false, follow: false },
    };
  }
  const meta = buildMetadataForCandidateV2(resolved.candidate, {
    isPreviewEnv: isPreviewEnvironmentV2(),
    publicationEnabled: PHASE1_PUBLICATION_ENABLED_V2,
    approvedPageIds: ALL_APPROVED_PAGE_IDS_V2,
    contentCompletedPageIds: ALL_REGIONAL_APPROVED_PAGE_IDS_V2,
  });
  if (!meta.valid) return { title: { absolute: '페이지를 찾을 수 없습니다 | 레인가드' }, robots: { index: false, follow: false } };
  return {
    title: { absolute: meta.title },
    description: meta.description,
    alternates: meta.canonical ? { canonical: meta.canonical } : undefined,
    robots: meta.robots,
    openGraph: {
      title: meta.openGraph.title,
      description: meta.openGraph.description,
      url: meta.openGraph.url ?? undefined,
      images: [
        {
          url: meta.openGraph.imageUrl,
          width: meta.openGraph.imageWidth,
          height: meta.openGraph.imageHeight,
          alt: meta.openGraph.imageAlt,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: meta.twitter.title,
      description: meta.twitter.description,
      images: [meta.twitter.imageUrl],
    },
  };
}

export default async function V2DongServicePage({ params }: Props) {
  const { slug, provinceSlug, districtSlug, regionSlug } = await params;
  const resolved = resolveDongCandidate(slug, provinceSlug, districtSlug, regionSlug);
  if (!resolved) {
    notFound();
  }
  return (
    <V2ServiceAreaPageView
      candidate={resolved.candidate}
      service={resolved.service}
      region={resolved.region}
    />
  );
}
