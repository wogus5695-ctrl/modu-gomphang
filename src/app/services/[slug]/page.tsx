import { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { services } from "@/data/services";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ContactForm from "@/components/ContactForm";
import Breadcrumbs from "@/components/Breadcrumbs";
import { notFound } from "next/navigation";
import { getMetadata } from "@/lib/seo";
import { getPageCandidateByPath, getServiceBySlug } from "@/lib/v2/resolver";
import { buildMetadataForCandidateV2 } from "@/lib/v2/meta-engine";
import { getDistrictLinksForServiceV2, getProvincesV2, isCandidateAccessibleV2 } from "@/lib/v2/navigation-hubs";
import { isLocalQaModeEnabledV2, isPreviewEnvironmentV2 } from "@/lib/v2/indexing-engine";
import { PHASE1_APPROVED_PAGE_IDS_V2, PHASE1_PUBLICATION_ENABLED_V2 } from "@/data/v2/publication.registry";
import { getHeroSlotByIdV2 } from "@/lib/v2/hero-slots";
import { resolveContactForRouteV2 } from "@/lib/v2/contact-resolver";
import V2ServicePageView from "@/components/v2/V2ServicePageView";
import GlobalPortfolioSection from "@/components/sections/GlobalPortfolioSection";

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const service = services.find((s) => s.slug === slug);

  if (!service) {
    // Check V2 representative service (strictly gated by Local QA / publication gate)
    const v2Service = getServiceBySlug(slug);
    const candidate = v2Service ? getPageCandidateByPath(`/services/${v2Service.slug}`) : null;
    if (v2Service && candidate && isCandidateAccessibleV2(candidate)) {
      const meta = buildMetadataForCandidateV2(candidate, {
        isPreviewEnv: isPreviewEnvironmentV2(),
        publicationEnabled: PHASE1_PUBLICATION_ENABLED_V2,
        approvedPageIds: PHASE1_APPROVED_PAGE_IDS_V2,
      });
      if (meta.valid) {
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
        };
      }
    }
    return {
      title: { absolute: "서비스를 찾을 수 없습니다 | 레인가드" },
      robots: { index: false, follow: false },
    };
  }

  // 중복을 방지하고 서비스별 명확한 SEO 주제 정보 주입
  const metaTitle = slug === 'window-caulking' 
    ? "아파트 창틀코킹 전문 | 빗물누수·창틀누수 완벽 보수"
    : `${service.title} | 빗물누수·실리콘 재시공 전문`;

  const metaDesc = slug === 'window-caulking'
    ? "레인가드의 아파트 창틀코킹 매뉴얼 및 시공 안내. 노후된 샷시 실리콘 제거부터 고성능 실런트 재시공까지, 창틀누수의 근본 원인을 찾아 빗물 침투를 완벽하게 차단합니다."
    : service.description;

  return getMetadata({
    title: metaTitle,
    description: metaDesc,
    path: `/services/${service.slug}`,
    ogImage: service.heroImage,
  });
}

export default async function ServiceDetailPage({ params }: Props) {
  const { slug } = await params;
  const service = services.find((s) => s.slug === slug);

  if (!service) {
    const v2Service = getServiceBySlug(slug);
    const candidate = v2Service ? getPageCandidateByPath(`/services/${v2Service.slug}`) : null;
    if (v2Service && candidate && isCandidateAccessibleV2(candidate)) {
      return <V2ServicePageView candidate={candidate} service={v2Service} />;
    }
    notFound();
  }

  const resolvedContact = resolveContactForRouteV2(`/services/${service.slug}`);
  const useV2H01Adapter = service.slug === 'window-caulking' && (PHASE1_PUBLICATION_ENABLED_V2 || isLocalQaModeEnabledV2());
  const h01Slot = useV2H01Adapter ? getHeroSlotByIdV2('H01') : null;

  // 주요 활동 지역 추출 (샘플)
  const activeRegions = [
    { p: 'gyeonggi', c: 'bucheon', n: '부천시' },
    { p: 'seoul', c: 'gangnam-gu', n: '강남구' },
    { p: 'gyeonggi', c: 'siheung', n: '시흥시' },
    { p: 'gyeonggi', c: 'ansan', n: '안산시' },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <Header resolvedContact={resolvedContact} />
      
      <main className="flex-grow bg-white">
        {/* Breadcrumbs Section */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
          <Breadcrumbs items={[
            { label: "서비스 안내", href: "/services" },
            { label: service.title, active: true }
          ]} />
        </div>

        {/* Hero Section */}
        <section className="relative py-16 md:py-24 overflow-hidden" aria-labelledby="service-title">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              <div>
                <h1 id="service-title" className="text-4xl md:text-7xl font-black text-gray-900 leading-[1.1] mb-8 break-keep">
                  {service.title.split(' ').map((word, i) => (
                    <span key={i} className={i === 0 ? 'text-blue-600' : ''}>{word} </span>
                  ))}
                </h1>
                <p className="text-xl md:text-2xl text-gray-500 mb-12 leading-relaxed font-medium break-keep">
                  {service.description}
                </p>
                <div className="flex flex-wrap gap-3">
                  <a
                    href={resolvedContact.phoneHref}
                    aria-label={`전화 상담 (${resolvedContact.phone})`}
                    data-track-category="conversion"
                    data-track-action="call_click"
                    data-track-label={`service_hero_${service.slug}`}
                    data-contact-profile={resolvedContact.contactProfileId}
                    className="px-7 py-4 bg-blue-600 text-white text-lg font-bold rounded-2xl shadow-blue-200 shadow-xl hover:shadow-2xl hover:bg-blue-700 transition-all text-center whitespace-nowrap"
                  >
                    📞 전화 상담 · {resolvedContact.phone}
                  </a>
                  <a
                    href={resolvedContact.kakaoChannelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="카카오톡 상담 바로가기"
                    data-track-category="conversion"
                    data-track-action="kakao_click"
                    data-track-label={`service_hero_${service.slug}`}
                    data-contact-profile={resolvedContact.contactProfileId}
                    className="px-7 py-4 bg-[#F7E600] text-gray-900 text-lg font-bold rounded-2xl shadow-xl hover:bg-[#e6d500] transition-all text-center whitespace-nowrap"
                  >
                    💬 카카오톡 상담
                  </a>
                </div>
              </div>
              <div
                className="relative rounded-[40px] overflow-hidden shadow-3xl border-8 border-white transform rotate-1"
                style={{ aspectRatio: h01Slot ? '16 / 10' : '16 / 9' }}
              >
                {h01Slot && h01Slot.approvedPublicPath ? (
                  <Image
                    src={h01Slot.approvedPublicPath}
                    alt={h01Slot.alt}
                    fill
                    priority
                    fetchPriority="high"
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    style={{ objectPosition: h01Slot.heroObjectPosition }}
                    className="object-cover"
                  />
                ) : (
                  <img 
                    src={service.heroImage} 
                    alt={
                      service.title.includes('방수') || service.title.includes('도색')
                        ? `${service.title} 누수 보수 및 방수 시공 이미지`
                        : `${service.title} 정밀 점검 및 창틀코킹 시공 이미지`
                    } 
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Detailed Content */}
        <section className="py-24 bg-gray-50 border-y border-gray-100">
          <div className="max-w-4xl mx-auto px-4">
            <h2 className="text-3xl font-black text-gray-900 mb-12 text-center">레인가드 프리미엄 시공 솔루션</h2>
            <div className="prose prose-xl max-w-none text-gray-600 leading-relaxed whitespace-pre-line mb-20 font-medium text-center break-keep">
              {service.content}
            </div>

            {service.features.length > 0 && (
              <div className="grid md:grid-cols-3 gap-8">
                {service.features.map((feature, idx) => (
                  <div key={idx} className="bg-white p-10 rounded-[32px] shadow-sm border border-gray-100 hover:shadow-xl transition-all duration-500 text-center group">
                    <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center font-black text-2xl mx-auto mb-8 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                      {idx + 1}
                    </div>
                    <h4 className="font-black text-gray-900 text-xl mb-4">{feature.title}</h4>
                    <p className="text-gray-500 text-sm leading-relaxed font-medium">{feature.desc}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Global Unified Representative Portfolio (UI-FIX-01: identical to main homepage) */}
        <GlobalPortfolioSection />

        {/* Internal Linking: Regional Services */}
        <section className="py-24 bg-white border-b border-gray-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-12">
              <h2 className="text-3xl md:text-4xl font-black text-gray-900 mb-4">지역별 전문 서비스 안내</h2>
              <p className="text-gray-500 text-lg font-medium">
                레인가드는 서울·경기·인천 전 지역에서 동일한 품질의 프리미엄 서비스를 제공합니다.
              </p>
            </div>

            {slug === 'window-caulking' ? (
              <div className="space-y-8" data-service-regional-links="S01">
                {getProvincesV2().map((prov) => {
                  const distLinks = getDistrictLinksForServiceV2('window-caulking', prov.code);
                  if (distLinks.length === 0) return null;
                  return (
                    <div key={prov.code} className="bg-gray-50 p-6 rounded-2xl border border-gray-100">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-black text-gray-900">
                          {prov.name} 창틀코킹 시공지역 ({distLinks.length}곳)
                        </h3>
                        <Link
                          href={prov.path}
                          className="text-sm font-bold text-blue-600 hover:underline whitespace-nowrap"
                        >
                          {prov.shortName} 허브 →
                        </Link>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {distLinks.map((lnk) => (
                          <Link
                            key={lnk.href}
                            href={lnk.href}
                            className="px-3.5 py-2 rounded-lg bg-white hover:bg-blue-600 text-gray-800 hover:text-white text-sm font-semibold border border-gray-200 hover:border-blue-600 transition-colors"
                          >
                            {lnk.label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap justify-center gap-4">
                {activeRegions.map((reg, i) => (
                  <Link
                    key={i}
                    href={`/${slug}/${reg.p}/${reg.c}`}
                    className="px-8 py-5 bg-gray-50 hover:bg-blue-600 text-gray-700 hover:text-white rounded-2xl font-black transition-all border border-gray-100 hover:border-blue-600 hover:shadow-xl transform hover:-translate-y-1"
                  >
                    {reg.n} {service.title} 전용 페이지 →
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* CTA Contact Section */}
        <section id="contact" className="py-24 bg-blue-600 text-white relative overflow-hidden" aria-labelledby="contact-title">
          <div className="absolute top-0 left-0 w-64 h-64 bg-white/10 rounded-full -ml-32 -mt-32"></div>
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">
            <h2 id="contact-title" className="text-3xl md:text-6xl font-black mb-8 leading-tight">레인가드 전문가가 <br /> 직접 안내해 드립니다</h2>
            <p className="text-blue-100 mb-16 text-xl font-medium opacity-90">사진 한 장만 보내주셔도 대략적인 견적 확인이 가능합니다.</p>
            
            <div className="bg-white p-10 md:p-16 rounded-[48px] shadow-3xl text-left">
              <ContactForm />
            </div>
          </div>
        </section>
      </main>

      <Footer resolvedContact={resolvedContact} />
    </div>
  );
}
