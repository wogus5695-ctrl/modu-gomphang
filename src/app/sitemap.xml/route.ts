import {
  createSitemapXmlResponse,
  renderSitemapIndexXml,
} from '@/lib/v2/sitemap-index-builder';

export const dynamic = 'force-static';

export function GET() {
  return createSitemapXmlResponse(renderSitemapIndexXml());
}
