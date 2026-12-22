import { MetadataRoute } from 'next';
import { isPreviewEnvironmentV2 } from '@/lib/v2/indexing-engine';

export default function robots(): MetadataRoute.Robots {
  if (isPreviewEnvironmentV2()) {
    return {
      rules: {
        userAgent: '*',
        disallow: '/',
      },
    };
  }

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: '/private/',
    },
    sitemap: 'https://sinbiroo.co.kr/sitemap.xml',
  };
}
