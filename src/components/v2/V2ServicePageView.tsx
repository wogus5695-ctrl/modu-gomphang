import React from 'react';
import Link from 'next/link';
import type { PageCandidateRecord, RainguardServiceDefinition } from '@/lib/types/v2';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Breadcrumbs from '@/components/Breadcrumbs';
import ContactCTA from '@/components/ContactCTA';
import LocalProcess from '@/components/sections/LocalProcess';
import LocalCosts from '@/components/sections/LocalCosts';
import LocalFAQ from '@/components/sections/LocalFAQ';
import LocalPortfolio from '@/components/sections/LocalPortfolio';
import V2ServiceHero from '@/components/v2/V2ServiceHero';
import { resolveContactForCandidate } from '@/lib/v2/resolver';
import { buildJsonLdForCandidateV2 } from '@/lib/v2/schema-engine';
import { isLocalQaModeEnabledV2 } from '@/lib/v2/indexing-engine';
import {
  getBreadcrumbsForCandidateV2,
  getDistrictLinksForServiceV2,
  getProvincesV2,
  getRelatedServiceLinksV2,
} from '@/lib/v2/navigation-hubs';
import { getMatchedPortfolioForServiceV2, getServiceContentSpecV2 } from '@/lib/v2/content-adapter';

interface V2ServicePageViewProps {
  readonly candidate: PageCandidateRecord;
  readonly service: RainguardServiceDefinition;
}

export default function V2ServicePageView({ candidate, service }: V2ServicePageViewProps) {
  const contact = resolveContactForCandidate(candidate);
  const spec = getServiceContentSpecV2(service.serviceId);
  const matchedPortfolio = getMatchedPortfolioForServiceV2(service);
  const breadcrumbs = getBreadcrumbsForCandidateV2(candidate);
  const provinces = getProvincesV2();
  const relatedServices = getRelatedServiceLinksV2(service);
  const isQaMode = isLocalQaModeEnabledV2();

  const heading = `${service.displayName} 전문 시공 안내`;
  const schemas = buildJsonLdForCandidateV2({
    candidate,
    heading,
    description: spec.headlineSummary,
    breadcrumbs,
    visibleFaqItems: spec.faqs,
  });

  const provinceDistrictGroups = provinces.map((prov) => ({
    province: prov,
    links: getDistrictLinksForServiceV2(service.slug, prov.code),
  }));

  return (
    <div className="flex min-h-screen flex-col font-sans antialiased overflow-x-hidden">
      {schemas.map((schema, idx) => (
        <script
          key={idx}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      ))}

      {isQaMode && (
        <div
          role="status"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 text-xs font-semibold text-center py-2 px-4"
        >
          [LOCAL QA MODE] 미발행 신규 대표 서비스 문서 ({service.serviceCode} · {contact.contactProfileId} {contact.phone} · NOINDEX)
        </div>
      )}

      <Header resolvedContact={contact} />

      <main className="flex-grow bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          <Breadcrumbs
            items={breadcrumbs.slice(1).map((b, idx, arr) => ({
              label: b.label,
              href: idx === arr.length - 1 ? undefined : b.path,
              active: idx === arr.length - 1,
            }))}
          />
        </div>

        {/* Shared V2 Service Hero (STEP 05C) */}
        <V2ServiceHero
          service={service}
          badgeText={`레인가드 대표 서비스 · ${service.serviceCode}`}
          heading={heading}
          description={spec.headlineSummary}
          contact={contact}
          trackLabelPrefix="v2_service_hero"
        />

        {/* Service Scope */}
        <section className="py-14 bg-gray-50 border-b border-gray-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-2xl md:text-3xl font-black text-gray-900 mb-6">
              {service.displayName} 주요 작업 범위
            </h2>
            <ul className="grid md:grid-cols-2 gap-4">
              {spec.scopeItems.map((item, idx) => (
                <li
                  key={idx}
                  className="bg-white p-5 rounded-2xl border border-gray-100 text-gray-700 font-medium leading-relaxed"
                >
                  <span className="text-blue-600 font-black mr-2">0{idx + 1}.</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Reused Mid/Lower Sections */}
        <LocalProcess
          title={`${service.displayName} 시공 프로세스`}
          process={[...spec.processSteps]}
          imageSrc={spec.processImageSrc}
        />

        <LocalCosts costFactors={[...spec.costFactors]} />

        <LocalFAQ
          title={`${service.displayName} 자주 묻는 질문`}
          faqs={[...spec.faqs]}
        />

        {/* Matched Existing Portfolio (S06 has [] -> never borrows other service cases) */}
        {matchedPortfolio.length > 0 && (
          <div id="cases">
            <LocalPortfolio
              title={`${service.displayName} 관련 시공 사례`}
              portfolio={[...matchedPortfolio]}
              isWaterproof={spec.isWaterproofStyle}
            />
          </div>
        )}

        {/* Regional Navigation (Crawlable HTML href links; S05 roof-waterproofing has 0 regional links) */}
        <section className="py-16 bg-gray-50 border-y border-gray-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <h2 className="text-2xl md:text-3xl font-black text-gray-900 mb-2">
                  {service.displayName} 지역별 시공 안내
                </h2>
                <p className="text-gray-600 text-sm md:text-base">
                  서울·경기·인천 권역별 세부 지역 페이지를 통해 확인하실 수 있습니다.
                </p>
              </div>
              <Link
                href="/areas"
                className="text-sm font-bold text-blue-600 hover:text-blue-800 underline underline-offset-4"
              >
                전체 시공지역 허브 보기 →
              </Link>
            </div>

            {service.serviceCode === 'S05' ? (
              <div className="bg-white p-6 rounded-2xl border border-gray-200 text-gray-600 text-sm leading-relaxed">
                지붕방수(S05)는 서울·경기·인천 전 지역 출장 상담이 가능하며, 지역별 상세 안내는 순차적으로 준비 중입니다. 현장 사진을 보내주시면 빠르게 시공 가능 여부를 안내해 드립니다.
              </div>
            ) : (
              <div className="space-y-8">
                {provinceDistrictGroups.map(
                  ({ province, links }) =>
                    links.length > 0 && (
                      <div key={province.code} className="bg-white p-6 rounded-2xl border border-gray-100">
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="text-lg font-black text-gray-900">{province.name}</h3>
                          <Link
                            href={province.path}
                            className="text-xs font-bold text-blue-600 hover:underline"
                          >
                            {province.shortName} 전체 지역 →
                          </Link>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {links.map((item) => (
                            <Link
                              key={item.href}
                              href={item.href}
                              className="px-3.5 py-2 rounded-xl bg-gray-50 hover:bg-blue-600 text-gray-700 hover:text-white text-sm font-semibold border border-gray-100 transition-colors"
                            >
                              {item.label}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )
                )}
              </div>
            )}

            {relatedServices.length > 0 && (
              <div className="mt-10 pt-8 border-t border-gray-200">
                <h3 className="text-lg font-bold text-gray-900 mb-4">함께 많이 찾는 관련 서비스</h3>
                <div className="flex flex-wrap gap-3">
                  {relatedServices.map((rel) => (
                    <Link
                      key={rel.href}
                      href={rel.href}
                      className="px-5 py-2.5 bg-white border border-gray-200 hover:border-blue-500 text-gray-800 hover:text-blue-600 rounded-xl text-sm font-bold transition-colors"
                    >
                      {rel.label} 안내 →
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Contact CTA */}
        <section id="contact" className="py-20 bg-white">
          <div className="max-w-4xl mx-auto px-4">
            <div className="bg-blue-600 text-white p-8 md:p-16 rounded-[40px] shadow-2xl text-center">
              <h2 className="text-2xl md:text-4xl font-black mb-4 leading-tight">
                {service.displayName} 상담 및 무료 견적 문의
              </h2>
              <p className="text-blue-100 mb-10 text-base md:text-lg">
                현장 사진과 증상을 공유해 주시면 담당 전문가가 신속하게 안내해 드립니다.
              </p>
              <ContactCTA resolvedContact={contact} />
            </div>
          </div>
        </section>
      </main>

      <Footer resolvedContact={contact} dynamicKeyword={service.displayName} />
    </div>
  );
}
