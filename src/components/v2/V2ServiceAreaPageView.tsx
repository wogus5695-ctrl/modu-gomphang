import React from 'react';
import Link from 'next/link';
import type {
  PageCandidateRecord,
  RainguardServiceDefinition,
  RegionDefinitionV2,
} from '@/lib/types/v2';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Breadcrumbs from '@/components/Breadcrumbs';
import ContactCTA from '@/components/ContactCTA';
import LocalProcess from '@/components/sections/LocalProcess';
import LocalCosts from '@/components/sections/LocalCosts';
import LocalFAQ from '@/components/sections/LocalFAQ';
import LocalPortfolio from '@/components/sections/LocalPortfolio';
import V2ServiceHero from '@/components/v2/V2ServiceHero';
import V2RegionalManuscriptSlot from '@/components/v2/V2RegionalManuscriptSlot';
import { getRegionById, resolveContactForCandidate } from '@/lib/v2/resolver';
import { buildJsonLdForCandidateV2 } from '@/lib/v2/schema-engine';
import { isLocalQaModeEnabledV2 } from '@/lib/v2/indexing-engine';
import { buildAreaHubPathV2, buildRegionalServicePathV2, buildServicePathV2 } from '@/lib/v2/url-engine';
import {
  getBreadcrumbsForCandidateV2,
  getChildDongLinksForServiceAreaV2,
  getDisambiguatedRegionLabelV2,
  getServiceLinksForRegionV2,
} from '@/lib/v2/navigation-hubs';
import {
  getMatchedPortfolioForServiceV2,
  getServiceContentSpecV2,
} from '@/lib/v2/content-adapter';
import { getRegionalManuscriptByPageIdV2 } from '@/data/v2/regional-manuscripts.registry';

interface V2ServiceAreaPageViewProps {
  readonly candidate: PageCandidateRecord;
  readonly service: RainguardServiceDefinition;
  readonly region: RegionDefinitionV2;
}

export default function V2ServiceAreaPageView({
  candidate,
  service,
  region,
}: V2ServiceAreaPageViewProps) {
  const contact = resolveContactForCandidate(candidate);
  const spec = getServiceContentSpecV2(service.serviceId);
  const matchedPortfolio = getMatchedPortfolioForServiceV2(service);
  const breadcrumbs = getBreadcrumbsForCandidateV2(candidate);
  const manuscript = getRegionalManuscriptByPageIdV2(candidate.pageId);
  const isQaMode = isLocalQaModeEnabledV2();

  const regionLabel = getDisambiguatedRegionLabelV2(region);
  const shortRegionLabel = regionLabel.replace(/^(서울특별시|경기도|인천광역시)\s+/, '');
  const heading = `${shortRegionLabel} ${service.displayName}`;

  const parentDistrict =
    region.level === 'DONG' && region.districtId ? getRegionById(region.districtId) : null;
  const parentDistrictServiceHref = parentDistrict
    ? buildRegionalServicePathV2(service.slug, parentDistrict.regionId)
    : null;

  const childDongLinks =
    region.level === 'SIGUGUN'
      ? getChildDongLinksForServiceAreaV2(service.slug, region)
      : [];
  const siblingServiceLinks = getServiceLinksForRegionV2(region, service.serviceId);

  const areaHubHref =
    (region.level === 'SIGUGUN'
      ? buildAreaHubPathV2(region.provinceId, region.regionId)
      : parentDistrict
        ? buildAreaHubPathV2(region.provinceId, parentDistrict.regionId)
        : buildAreaHubPathV2(region.provinceId)) ?? `/areas/${region.provinceId}`;

  const schemas = buildJsonLdForCandidateV2({
    candidate,
    heading,
    description: `${regionLabel} ${service.displayName} 전문 시공 안내. ${spec.headlineSummary}`,
    breadcrumbs,
    visibleFaqItems: spec.faqs,
  });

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
          [LOCAL QA MODE] 미발행 지역 서비스 후보 ({candidate.pageId} · {contact.contactProfileId} {contact.phone} · {manuscript ? '원고 반영' : '원고 미작성/HOLD'} · NOINDEX)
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

        {/* Full-Background V2 Regional Service Hero (STEP 08-06) */}
        <V2ServiceHero
          service={service}
          badgeText={`${regionLabel} · ${service.displayName}`}
          heading={`${heading} 전문 시공`}
          description={spec.headlineSummary}
          contact={contact}
          trackLabelPrefix="v2_area_hero"
          isRegional
        />

        {/* SIMPLE_7 Regional Manuscript Section (renders 3 paragraphs + 3 prep items; hidden if absent) */}
        <V2RegionalManuscriptSlot
          manuscript={manuscript}
          regionBadgeLabel={`${shortRegionLabel} ${service.displayName}`}
        />

        {/* Service Scope */}
        <section
          aria-label="지역 시공 작업 범위"
          className="py-10 bg-gray-50 border-b border-gray-100"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-xl md:text-2xl font-black text-gray-900 mb-4">
              {shortRegionLabel} {service.displayName} 점검 및 작업 범위
            </h2>
            <ul className="grid md:grid-cols-2 gap-4">
              {spec.scopeItems.map((item, idx) => (
                <li
                  key={idx}
                  className="bg-white p-5 rounded-2xl border border-gray-100 text-gray-700 font-medium"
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
          title={`${service.displayName} 정석 시공 프로세스`}
          process={[...spec.processSteps]}
          imageSrc={spec.processImageSrc}
        />

        <LocalCosts costFactors={[...spec.costFactors]} />

        <LocalFAQ
          title={`${service.displayName} 자주 묻는 질문`}
          faqs={[...spec.faqs]}
        />

        {matchedPortfolio.length > 0 && (
          <div id="cases">
            <LocalPortfolio
              title={`${service.displayName} 관련 시공 사례`}
              portfolio={[...matchedPortfolio]}
              isWaterproof={spec.isWaterproofStyle}
            />
          </div>
        )}

        {/* Hierarchical Internal Links */}
        <section className="py-14 bg-gray-50 border-y border-gray-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            {/* Parent / Hub links */}
            <div className="flex flex-wrap gap-3">
              <Link
                href={buildServicePathV2(service.slug) ?? `/services/${service.slug}`}
                className="px-4 py-2.5 bg-white border border-gray-200 hover:border-blue-500 rounded-xl text-sm font-bold text-gray-800 hover:text-blue-600 transition-colors"
              >
                ← {service.displayName} 대표 안내
              </Link>
              {parentDistrict && parentDistrictServiceHref && (
                <Link
                  href={parentDistrictServiceHref}
                  className="px-4 py-2.5 bg-white border border-gray-200 hover:border-blue-500 rounded-xl text-sm font-bold text-gray-800 hover:text-blue-600 transition-colors"
                >
                  ↑ {parentDistrict.name} {service.displayName} 전체 보기
                </Link>
              )}
              <Link
                href={areaHubHref}
                className="px-4 py-2.5 bg-white border border-gray-200 hover:border-blue-500 rounded-xl text-sm font-bold text-gray-800 hover:text-blue-600 transition-colors"
              >
                {parentDistrict ? parentDistrict.name : region.name} 시공지역 허브 →
              </Link>
            </div>

            {/* Child dongs (for district pages) */}
            {childDongLinks.length > 0 && (
              <div className="bg-white p-6 rounded-2xl border border-gray-100">
                <h2 className="text-lg font-black text-gray-900 mb-4">
                  {shortRegionLabel} 하위 읍·면·동 {service.displayName} 안내
                </h2>
                <div className="flex flex-wrap gap-2">
                  {childDongLinks.map((item) => (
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
            )}

            {/* Other services in this same region */}
            {siblingServiceLinks.length > 0 && (
              <div className="bg-white p-6 rounded-2xl border border-gray-100">
                <h2 className="text-lg font-black text-gray-900 mb-4">
                  {shortRegionLabel} 다른 시공 서비스 안내
                </h2>
                <div className="flex flex-wrap gap-2">
                  {siblingServiceLinks.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="px-4 py-2 rounded-xl bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white text-sm font-bold transition-colors"
                    >
                      {item.label} →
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
                {shortRegionLabel} {service.displayName} 무료 견적 상담
              </h2>
              <p className="text-blue-100 mb-10 text-base md:text-lg">
                현장 사진과 증상을 보내주시면 빠르게 시공 범위와 예상 일정을 안내해 드립니다.
              </p>
              <ContactCTA resolvedContact={contact} />
            </div>
          </div>
        </section>
      </main>

      <Footer resolvedContact={contact} dynamicKeyword={`${shortRegionLabel} ${service.displayName}`} />
    </div>
  );
}
