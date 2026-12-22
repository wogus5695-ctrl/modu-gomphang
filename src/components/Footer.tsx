"use client";

import React, { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { resolveContactInfo } from "@/data/contactProfiles";
import { SERVICE_REGISTRY_V2 } from "@/data/v2/services.registry";
import type { ContactProfileV2 } from "@/lib/types/v2";

interface FooterProps {
  dynamicKeyword?: string;
  isWaterproof?: boolean;
  isMainPage?: boolean;
  isIncheonCaulking?: boolean;
  isNewExpansion?: boolean;
  footerDesc?: string;
  resolvedContact?: ContactProfileV2;
}

function FooterInner({
  dynamicKeyword,
  footerDesc,
  resolvedContact,
  kParam,
}: {
  dynamicKeyword?: string;
  footerDesc?: string;
  resolvedContact?: ContactProfileV2;
  kParam: string | null;
}) {
  const pathname = usePathname();

  const resolved = resolvedContact
    ? {
        contactProfileId: resolvedContact.contactProfileId,
        phone: resolvedContact.phone,
        phoneHref: resolvedContact.phoneHref,
        kakaoUrl: resolvedContact.kakaoChannelUrl,
      }
    : resolveContactInfo(pathname, kParam);
  const phone = resolved.phone;

  return (
    <footer className="bg-white border-t border-gray-100 pt-16 pb-28">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid md:grid-cols-4 gap-10 items-start mb-12">
          <div className="flex flex-col gap-4 md:col-span-1">
            <div className="flex items-center">
              <Image
                src="/logo.png"
                alt="레인가드 창틀코킹 방수 전문 브랜드 로고"
                width={120}
                height={30}
                className="h-6 md:h-7 w-auto opacity-80"
              />
            </div>
            <p className="text-gray-600 text-sm leading-relaxed max-w-sm">
              {footerDesc || (
                <>
                  레인가드는 {dynamicKeyword ? <strong>{dynamicKeyword}</strong> : "아파트 및 주거 시설의 빗물누수"} 문제를 완벽하게 해결하는 창틀코킹 및 누수 보수 전문 브랜드입니다. 정밀 점검과 전문 실리콘 코킹 공법으로 안전한 주거 환경을 약속합니다.
                </>
              )}
            </p>
          </div>

          <nav aria-label="푸터 시공 서비스 안내" data-footer-nav="services" className="space-y-3">
            <p className="text-gray-900 font-bold text-sm">주요 시공 서비스</p>
            <ul className="grid grid-cols-2 md:grid-cols-1 gap-2 text-sm text-gray-600">
              {SERVICE_REGISTRY_V2.filter((s) => s.active).map((svc) => (
                <li key={svc.slug}>
                  <Link href={`/services/${svc.slug}`} className="hover:text-blue-600 transition-colors">
                    {svc.displayName}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="푸터 시공 지역 안내" data-footer-nav="areas" className="space-y-3">
            <p className="text-gray-900 font-bold text-sm">시공 지역 안내</p>
            <ul className="grid grid-cols-2 md:grid-cols-1 gap-2 text-sm text-gray-600">
              <li>
                <Link href="/areas" className="hover:text-blue-600 transition-colors">
                  전체 시공 지역
                </Link>
              </li>
              <li>
                <Link href="/areas/seoul" className="hover:text-blue-600 transition-colors">
                  서울특별시
                </Link>
              </li>
              <li>
                <Link href="/areas/gyeonggi" className="hover:text-blue-600 transition-colors">
                  경기도
                </Link>
              </li>
              <li>
                <Link href="/areas/incheon" className="hover:text-blue-600 transition-colors">
                  인천광역시
                </Link>
              </li>
              <li>
                <Link href="/portfolio" className="hover:text-blue-600 transition-colors">
                  시공 사례
                </Link>
              </li>
            </ul>
          </nav>

          <div className="space-y-4">
            <p className="text-gray-900 font-bold text-lg mb-4">고객센터</p>
            <div className="space-y-2">
              <a
                href={resolved.phoneHref}
                aria-label={`고객센터 전화 상담 (${phone})`}
                data-track-category="conversion"
                data-track-action="call_click"
                data-track-label="footer_phone"
                data-contact-profile={resolved.contactProfileId}
                className="text-3xl font-black text-blue-600 hover:text-blue-700 transition-colors block"
              >
                {phone}
              </a>
              <p className="text-gray-500 text-sm">평일/주말 09:00 ~ 20:00 (연중무휴)</p>
              <a
                href={resolved.kakaoUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-track-category="conversion"
                data-track-action="kakao_click"
                data-track-label="footer_kakao"
                data-contact-profile={resolved.contactProfileId}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-gray-800 hover:text-blue-600 underline underline-offset-4 transition-colors"
              >
                💬 카카오톡 채널 상담 바로가기
              </a>
            </div>
          </div>
        </div>
        <div className="pt-8 border-t border-gray-100 space-y-3">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
            {/* 기본 표시 사업자 정보 (시공 서비스·고객상담) */}
            <p className="text-gray-600 text-xs tracking-tight leading-relaxed" data-footer-entity="primary">
              상호명: 하이씰 | 대표: 권병훈 | 사업자등록번호: 740-14-02758
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/service-area"
                className="hidden text-gray-400 hover:text-gray-600 text-xs underline decoration-gray-200 underline-offset-2 transition-colors tracking-tight"
              >
                서비스 지역 전체보기
              </Link>
              <p className="text-gray-400 text-xs">
                © {new Date().getFullYear()} 레인가드. All rights reserved.
              </p>
            </div>
          </div>

          {/* 홈페이지 제작자 정보 (기본 접힘 상태, 역할 명확 구분 — 우측 하단 플로팅 버튼 겹침 방지 좌측 배치) */}
          <div className="flex flex-col items-start gap-2">
            <p className="text-gray-400/80 text-[11px] tracking-tight break-keep">
              * {dynamicKeyword ? <strong>{dynamicKeyword}</strong> : "서울·경기·인천"} 지역 창틀코킹 및 건물방수 상담 가능
            </p>
            <details className="text-[11px] text-gray-400" data-footer-entity="website-operator">
              <summary className="cursor-pointer underline underline-offset-2 hover:text-gray-700 transition-colors select-none">
                홈페이지 제작자 정보
              </summary>
              <div className="mt-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-[11px] text-gray-600 leading-relaxed">
                홈페이지 제작·운영: 올케어서비스 | 대표: 김재현 | 사업자등록번호: 405-15-02677
              </div>
            </details>
          </div>
        </div>
      </div>
    </footer>
  );
}

function FooterWithSearchParams(props: FooterProps) {
  const searchParams = useSearchParams();
  return (
    <FooterInner
      dynamicKeyword={props.dynamicKeyword}
      footerDesc={props.footerDesc}
      resolvedContact={props.resolvedContact}
      kParam={searchParams.get("k")}
    />
  );
}

export default function Footer(props: FooterProps) {
  if (props.resolvedContact) {
    return (
      <FooterInner
        dynamicKeyword={props.dynamicKeyword}
        footerDesc={props.footerDesc}
        resolvedContact={props.resolvedContact}
        kParam={null}
      />
    );
  }
  return (
    <Suspense
      fallback={
        <FooterInner
          dynamicKeyword={props.dynamicKeyword}
          footerDesc={props.footerDesc}
          kParam={null}
        />
      }
    >
      <FooterWithSearchParams {...props} />
    </Suspense>
  );
}
