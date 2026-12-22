import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { SERVICE_REGISTRY_V2 } from '@/data/v2/services.registry';
import { getHeroSlotByIdV2 } from '@/lib/v2/hero-slots';
import { getServiceContentSpecV2 } from '@/lib/v2/content-adapter';
import { buildServicePathV2 } from '@/lib/v2/url-engine';
import { getPageCandidateByPath } from '@/lib/v2/resolver';
import { isCandidateAccessibleV2 } from '@/lib/v2/navigation-hubs';
import { isLocalQaModeEnabledV2 } from '@/lib/v2/indexing-engine';

/**
 * Rainguard V2.0 Main 6 Representative Service Cards (STEP 06)
 * - Single SSOT: SERVICE_REGISTRY_V2 (S01~S06) + RAINGUARD_HERO_SLOTS_V2 (H01~H06)
 * - PC: 3 columns x 2 rows | Mobile: 2 columns x 3 rows
 * - Full-card crawlable <Link href> (zero nested links)
 * - 16:10 lazy-loaded Next.js <Image> with service-specific focal points
 * - Strictly hidden on production when Local QA Mode is OFF so 0 unpublished V2 URLs are linked live.
 */
export default function V2ServiceCardsSection() {
  // STEP 08-07: Bind card visibility directly to each service route's publication/accessibility gate.
  // In QA OFF production mode, unpublished V2 services are excluded (0 broken/404 links exposed).
  const accessibleServices = SERVICE_REGISTRY_V2.filter((svc) => {
    const href = buildServicePathV2(svc.slug);
    const candidate = href ? getPageCandidateByPath(href) : null;
    return isCandidateAccessibleV2(candidate);
  });

  if (accessibleServices.length === 0) {
    return null;
  }

  const isQaMode = isLocalQaModeEnabledV2();
  const areasCandidate = getPageCandidateByPath('/areas');
  const showAreasLink = isCandidateAccessibleV2(areasCandidate);

  return (
    <section
      aria-labelledby="v2-service-cards-heading"
      data-v2-service-cards="true"
      className="py-12 md:py-16 bg-gray-50 border-y border-gray-100"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <span className="inline-block px-3 py-1 rounded-full bg-blue-50 text-[#2563eb] text-xs font-bold mb-2">
              {isQaMode ? '[LOCAL QA] 대표 시공 서비스 6종' : '대표 시공 서비스'}
            </span>
            <h2
              id="v2-service-cards-heading"
              className="text-2xl md:text-3xl font-black text-gray-900 tracking-tight break-keep"
            >
              레인가드 전문 시공 분야
            </h2>
          </div>
          {showAreasLink && (
            <Link
              href="/areas"
              className="text-sm font-bold text-[#2563eb] hover:text-blue-800 underline underline-offset-4 whitespace-nowrap"
            >
              서울·경기·인천 시공지역 탐색 →
            </Link>
          )}
        </div>

        {/* PC 3x2 / Mobile 2x3 */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
          {accessibleServices.map((svc) => {
            const href = buildServicePathV2(svc.slug) ?? `/services/${svc.slug}`;
            const slot = getHeroSlotByIdV2(svc.heroSlotId);
            const spec = getServiceContentSpecV2(svc.serviceId);

            return (
              <Link
                key={svc.serviceId}
                href={href}
                data-service-card={svc.serviceCode}
                className="group bg-white rounded-2xl border border-gray-200 hover:border-[#2563eb] hover:shadow-lg transition-all overflow-hidden flex flex-col focus:outline-none focus:ring-2 focus:ring-[#2563eb]"
              >
                {/* 16:10 Optimized Service Image */}
                <div
                  data-card-slot={slot.slotId}
                  style={{
                    aspectRatio: '16 / 10',
                    backgroundImage: slot.approvedPublicPath ? undefined : slot.overlayGradient,
                  }}
                  className="w-full relative overflow-hidden bg-slate-900"
                >
                  {slot.approvedPublicPath ? (
                    <>
                      <Image
                        src={slot.approvedPublicPath}
                        alt={slot.alt}
                        fill
                        loading="lazy"
                        sizes="(max-width: 1024px) 50vw, 33vw"
                        style={{ objectPosition: slot.cardObjectPosition }}
                        className="object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900/35 via-transparent to-transparent"
                      />
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-white">
                      <span className="text-sm sm:text-base font-black tracking-tight">
                        {svc.displayName}
                      </span>
                    </div>
                  )}
                </div>

                {/* Card Body */}
                <div className="p-3.5 sm:p-5 flex-grow flex flex-col justify-between gap-2">
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-gray-900 group-hover:text-[#2563eb] transition-colors">
                      {svc.displayName}
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm text-gray-600 leading-relaxed line-clamp-2 break-keep">
                      {spec.headlineSummary}
                    </p>
                  </div>
                  <span className="inline-flex items-center text-xs sm:text-sm font-bold text-[#2563eb] pt-1">
                    자세히 보기 →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
