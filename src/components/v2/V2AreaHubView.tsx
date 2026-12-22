import React from 'react';
import Link from 'next/link';
import type { PageCandidateRecord, ProvinceCode, RegionDefinitionV2 } from '@/lib/types/v2';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Breadcrumbs from '@/components/Breadcrumbs';
import ContactCTA from '@/components/ContactCTA';
import { resolveContactForCandidate, getPageCandidateByPath } from '@/lib/v2/resolver';
import { SERVICE_REGISTRY_V2 } from '@/data/v2/services.registry';
import { buildJsonLdForCandidateV2 } from '@/lib/v2/schema-engine';
import { isLocalQaModeEnabledV2 } from '@/lib/v2/indexing-engine';
import { buildAreaHubPathV2, buildServicePathV2 } from '@/lib/v2/url-engine';
import {
  getBreadcrumbsForCandidateV2,
  getDistrictsForProvinceV2,
  getDongsForDistrictV2,
  getProvinceMetaV2,
  getProvincesV2,
  getServiceLinksForRegionV2,
  isCandidateAccessibleV2,
} from '@/lib/v2/navigation-hubs';

interface V2AreaHubViewProps {
  readonly candidate: PageCandidateRecord;
  readonly provinceCode?: ProvinceCode;
  readonly district?: RegionDefinitionV2;
}

export default function V2AreaHubView({ candidate, provinceCode, district }: V2AreaHubViewProps) {
  const contact = resolveContactForCandidate(candidate);
  const breadcrumbs = getBreadcrumbsForCandidateV2(candidate);
  const provinces = getProvincesV2();
  const provinceMeta = provinceCode ? getProvinceMetaV2(provinceCode) : null;
  const isQaMode = isLocalQaModeEnabledV2();

  const heading = district
    ? `${district.fullName.replace(/^(서울특별시|경기도|인천광역시)\s+/, '')} 시공 서비스 안내`
    : provinceMeta
      ? `${provinceMeta.name} 시공지역 안내`
      : '서울·경기·인천 시공지역 안내';

  const description = district
    ? `${district.fullName} 창틀코킹·옥상방수·외벽방수·건물방수·외벽도색 지역별 시공 안내입니다.`
    : provinceMeta
      ? `${provinceMeta.name} 시·군·구별 레인가드 창틀코킹 및 건물방수 시공 안내입니다.`
      : '서울·경기·인천 3광역권 시·군·구 및 읍·면·동별 레인가드 시공 안내 허브입니다.';

  const schemas = buildJsonLdForCandidateV2({
    candidate,
    heading,
    description,
    breadcrumbs,
  });

  const districts = provinceCode && !district
    ? getDistrictsForProvinceV2(provinceCode).filter((dist) => {
        const hubPath = buildAreaHubPathV2(provinceCode, dist.regionId);
        const hubCandidate = hubPath ? getPageCandidateByPath(hubPath) : null;
        return isCandidateAccessibleV2(hubCandidate);
      })
    : [];
  const dongs = district ? getDongsForDistrictV2(district.regionId) : [];
  const districtServiceLinks = district ? getServiceLinksForRegionV2(district) : [];
  const regionalServiceSlugsPresent = new Set(
    districtServiceLinks.map((item) => item.href.split('/')[2]).filter(Boolean)
  );
  const supplementaryServiceLinks = district
    ? SERVICE_REGISTRY_V2.filter((svc) => {
        if (regionalServiceSlugsPresent.has(svc.slug)) return false;
        const href = buildServicePathV2(svc.slug);
        const cand = href ? getPageCandidateByPath(href) : null;
        return isCandidateAccessibleV2(cand);
      }).map((svc) => ({
        label: `${district.name} ${svc.displayName} 안내`,
        href: buildServicePathV2(svc.slug) ?? `/services/${svc.slug}`,
      }))
    : [];
  const displayServiceLinks = [...districtServiceLinks, ...supplementaryServiceLinks];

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
          [LOCAL QA MODE] 미발행 지역 허브 ({candidate.canonicalPathCandidate} · {contact.contactProfileId} {contact.phone} · NOINDEX)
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

        <section className="py-12 md:py-16 bg-white border-b border-gray-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <span className="inline-block px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold mb-4">
              SERVICE AREAS
            </span>
            <h1 className="text-3xl md:text-5xl font-black text-gray-900 mb-4 break-keep">
              {heading}
            </h1>
            <p className="text-base md:text-lg text-gray-600 max-w-2xl leading-relaxed break-keep">
              {description}
            </p>
          </div>
        </section>

        {/* Level 1: /areas -> 3 Provinces */}
        {!provinceCode && (
          <section className="py-14 bg-gray-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid md:grid-cols-3 gap-6">
              {provinces.map((prov) => (
                <Link
                  key={prov.code}
                  href={prov.path}
                  className="bg-white p-8 rounded-2xl border border-gray-200 hover:border-blue-500 hover:shadow-lg transition-all flex flex-col justify-between gap-4"
                >
                  <div>
                    <span className="inline-block px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold mb-3">
                      {prov.districtCount}개 시·군·구
                    </span>
                    <h2 className="text-2xl font-black text-gray-900 mb-2">{prov.name}</h2>
                    <p className="text-sm text-gray-600">
                      {prov.name} 관할 시·군·구 및 읍·면·동별 서비스 안내를 확인하세요.
                    </p>
                  </div>
                  <span className="text-sm font-bold text-blue-600">지역 목록 보기 →</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Level 2: /areas/[provinceSlug] -> Districts */}
        {provinceCode && !district && (
          <section className="py-14 bg-gray-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-black text-gray-900">
                  {provinceMeta?.name} 시·군·구 목록 ({districts.length}곳)
                </h2>
                <Link href="/areas" className="text-sm font-bold text-blue-600 hover:underline">
                  ← 전체 광역권
                </Link>
              </div>
              <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {districts.map((dist) => (
                  <Link
                    key={dist.regionId}
                    href={buildAreaHubPathV2(provinceCode, dist.regionId) ?? `/areas/${provinceCode}/${dist.regionSlug}`}
                    className="bg-white p-4 rounded-xl border border-gray-200 hover:border-blue-500 hover:bg-blue-50/40 font-bold text-gray-800 hover:text-blue-700 transition-colors flex items-center justify-between"
                  >
                    <span>{dist.fullName.replace(/^(서울특별시|경기도|인천광역시)\s+/, '')}</span>
                    <span className="text-blue-500">→</span>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Level 3: /areas/[provinceSlug]/[districtSlug] -> Services + Dongs */}
        {provinceCode && district && (
          <section className="py-14 bg-gray-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
              <div className="bg-white p-6 md:p-8 rounded-2xl border border-gray-200">
                <h2 className="text-xl md:text-2xl font-black text-gray-900 mb-4">
                  {district.name} 제공 시공 서비스
                </h2>
                <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {displayServiceLinks.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="px-4 py-3.5 rounded-xl bg-blue-50 hover:bg-blue-600 text-blue-800 hover:text-white font-bold text-sm transition-colors flex items-center justify-between"
                    >
                      <span>{item.label}</span>
                      <span>→</span>
                    </Link>
                  ))}
                </div>
              </div>

              {dongs.length > 0 && (
                <div className="bg-white p-6 md:p-8 rounded-2xl border border-gray-200">
                  <h2 className="text-xl md:text-2xl font-black text-gray-900 mb-4">
                    {district.name} 하위 읍·면·동 안내 ({dongs.length}곳)
                  </h2>
                  <div className="space-y-4">
                    {dongs.map((dong) => {
                      const dongSvcLinks = getServiceLinksForRegionV2(dong);
                      return (
                        <div
                          key={dong.regionId}
                          className="p-4 rounded-xl bg-gray-50 border border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-3"
                        >
                          <span className="font-bold text-gray-900 text-sm">
                            {dong.fullName.replace(/^(서울특별시|경기도|인천광역시)\s+/, '')}
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {dongSvcLinks.length > 0 ? (
                              dongSvcLinks.map((lnk) => (
                                <Link
                                  key={lnk.href}
                                  href={lnk.href}
                                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-blue-600 text-gray-700 hover:text-white text-xs font-semibold border border-gray-200 transition-colors"
                                >
                                  {lnk.label.replace(`${dong.name} `, '')}
                                </Link>
                              ))
                            ) : (
                              <span className="px-3 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold">
                                출장 시공·상담 가능 지역
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        <section id="contact" className="py-16 bg-white">
          <div className="max-w-4xl mx-auto px-4">
            <div className="bg-blue-600 text-white p-8 md:p-14 rounded-[40px] shadow-2xl text-center">
              <h2 className="text-2xl md:text-4xl font-black mb-4">
                레인가드 전문 상담 문의
              </h2>
              <p className="text-blue-100 mb-8 text-base md:text-lg">
                전화와 카카오톡으로 빠르고 정확하게 안내해 드립니다.
              </p>
              <ContactCTA resolvedContact={contact} />
            </div>
          </div>
        </section>
      </main>

      <Footer resolvedContact={contact} />
    </div>
  );
}
