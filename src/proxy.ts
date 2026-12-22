import { NextResponse, type NextRequest } from 'next/server';
import { handleMigrationHttpAdapter } from '@/lib/v2/migration-http-adapter';
import {
  STEP10D2_S01_ACTIVE_REDIRECTS_ENABLED_V2,
  getStep10d2MigrationRuntimeConfigV2,
} from '@/data/v2/s01-active-redirects.registry';

/**
 * Rainguard V2.0 Next.js 16 Proxy — Sequential HTTP 301 Migration (STEP 10D-2)
 * - Fast-path: ONLY evaluates `/` when `?k=` is present, or legacy `/window-caulking/...` paths.
 * - Uses existing O(1) migration-engine + explicit HTTP 301 adapter (not 308).
 * - Preserves approved UTM/Naver tracking parameters, drops `k`, 0 loops, 0 chains.
 */
export function proxy(request: NextRequest) {
  if (!STEP10D2_S01_ACTIVE_REDIRECTS_ENABLED_V2) {
    return NextResponse.next();
  }

  const { pathname, searchParams } = request.nextUrl;
  const isCandidateLegacyQuery = pathname === '/' && searchParams.has('k');
  const isCandidateLegacyPath = pathname.startsWith('/window-caulking/');

  if (!isCandidateLegacyQuery && !isCandidateLegacyPath) {
    return NextResponse.next();
  }

  const { response } = handleMigrationHttpAdapter(
    request.url,
    getStep10d2MigrationRuntimeConfigV2()
  );

  if (response) {
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/window-caulking/:path*'],
};
