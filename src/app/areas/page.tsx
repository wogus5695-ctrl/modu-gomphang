import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPageCandidateByPath } from '@/lib/v2/resolver';
import { buildMetadataForCandidateV2 } from '@/lib/v2/meta-engine';
import { isPreviewEnvironmentV2 } from '@/lib/v2/indexing-engine';
import { PHASE1_APPROVED_PAGE_IDS_V2, PHASE1_PUBLICATION_ENABLED_V2 } from '@/data/v2/publication.registry';
import { isCandidateAccessibleV2 } from '@/lib/v2/navigation-hubs';
import V2AreaHubView from '@/components/v2/V2AreaHubView';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const candidate = getPageCandidateByPath('/areas');
  if (!candidate || !isCandidateAccessibleV2(candidate)) {
    return { title: { absolute: '페이지를 찾을 수 없습니다 | 레인가드' }, robots: { index: false, follow: false } };
  }
  const meta = buildMetadataForCandidateV2(candidate, {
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

export default function V2AreasIndexPage() {
  const candidate = getPageCandidateByPath('/areas');
  if (!candidate || !isCandidateAccessibleV2(candidate)) {
    notFound();
  }
  return <V2AreaHubView candidate={candidate} />;
}
