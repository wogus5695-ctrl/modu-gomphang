import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ProvinceCode } from '@/lib/types/v2';
import { getPageCandidateByPath, getRegionById } from '@/lib/v2/resolver';
import { buildMetadataForCandidateV2 } from '@/lib/v2/meta-engine';
import { isPreviewEnvironmentV2 } from '@/lib/v2/indexing-engine';
import { PHASE1_APPROVED_PAGE_IDS_V2, PHASE1_PUBLICATION_ENABLED_V2 } from '@/data/v2/publication.registry';
import { getProvinceMetaV2, isCandidateAccessibleV2 } from '@/lib/v2/navigation-hubs';
import V2AreaHubView from '@/components/v2/V2AreaHubView';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ provinceSlug: string; districtSlug: string }>;
};

function resolveDistrictHub(provinceSlug: string, districtSlug: string) {
  const prov = getProvinceMetaV2(provinceSlug);
  if (!prov) return null;
  const candidate = getPageCandidateByPath(`/areas/${prov.code}/${districtSlug}`);
  if (!candidate || !isCandidateAccessibleV2(candidate)) return null;
  const district = getRegionById(candidate.regionId);
  if (!district || district.level !== 'SIGUGUN' || district.provinceId !== prov.code) return null;
  return { prov, candidate, district };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { provinceSlug, districtSlug } = await params;
  const resolved = resolveDistrictHub(provinceSlug, districtSlug);
  if (!resolved) {
    return { title: { absolute: '페이지를 찾을 수 없습니다 | 레인가드' }, robots: { index: false, follow: false } };
  }
  const meta = buildMetadataForCandidateV2(resolved.candidate, {
    isPreviewEnv: isPreviewEnvironmentV2(),
    publicationEnabled: PHASE1_PUBLICATION_ENABLED_V2,
    approvedPageIds: PHASE1_APPROVED_PAGE_IDS_V2,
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
      images: [{ url: meta.openGraph.imageUrl }],
    },
  };
}

export default async function V2DistrictAreaPage({ params }: Props) {
  const { provinceSlug, districtSlug } = await params;
  const resolved = resolveDistrictHub(provinceSlug, districtSlug);
  if (!resolved) {
    notFound();
  }
  return (
    <V2AreaHubView
      candidate={resolved.candidate}
      provinceCode={resolved.prov.code as ProvinceCode}
      district={resolved.district}
    />
  );
}
