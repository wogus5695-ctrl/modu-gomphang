"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { resolveContactInfo } from "@/data/contactProfiles";
import type { ContactProfileV2 } from "@/lib/types/v2";

interface HeaderProps {
  isWaterproof?: boolean;
  isIncheonCaulking?: boolean;
  isNewExpansion?: boolean;
  resolvedContact?: ContactProfileV2;
}

function HeaderInner({
  resolvedContact,
  kParam,
}: {
  resolvedContact?: ContactProfileV2;
  kParam: string | null;
}) {
  const pathname = usePathname();
  const isLocalPage =
    pathname &&
    pathname !== "/" &&
    !pathname.startsWith("/portfolio") &&
    !pathname.startsWith("/services") &&
    !pathname.startsWith("/areas");
  const navPrefix = isLocalPage ? "" : "/";

  const resolved = resolvedContact
    ? {
        phone: resolvedContact.phone,
        phoneHref: resolvedContact.phoneHref,
        contactProfileId: resolvedContact.contactProfileId,
      }
    : resolveContactInfo(pathname, kParam);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-gray-100 bg-white/90 backdrop-blur-md shadow-sm">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-20 sm:h-24 flex items-center justify-between gap-2">
        <Link href="/" className="flex items-center group shrink-0">
          <Image
            src="/logo.png"
            alt="레인가드 창틀코킹 방수 전문 브랜드 로고"
            width={320}
            height={80}
            className="h-12 sm:h-16 md:h-20 w-auto transition-transform group-hover:scale-105"
          />
        </Link>
        <nav className="hidden md:flex gap-8 text-sm sm:text-base">
          <Link href={`${navPrefix}#services`} className="text-gray-700 hover:text-blue-600 font-semibold transition-colors whitespace-nowrap">
            서비스 안내
          </Link>
          <Link href={`${navPrefix}#cases`} className="text-gray-700 hover:text-blue-600 font-semibold transition-colors whitespace-nowrap">
            시공 사례
          </Link>
          <Link
            href={`${navPrefix}#contact`}
            className="text-gray-700 hover:text-blue-600 font-semibold transition-colors whitespace-nowrap"
            data-track-category="conversion"
            data-track-action="inquiry_click"
            data-track-label="header_nav"
          >
            견적 문의
          </Link>
        </nav>
        <a
          href={resolved.phoneHref}
          aria-label={`전화 문의 (${resolved.phone})`}
          className="inline-flex items-center justify-center px-3.5 py-2 sm:px-5 sm:py-2.5 bg-blue-600 text-white text-xs sm:text-base font-bold rounded-lg hover:bg-blue-700 transition-all shadow-md hover:shadow-lg transform hover:-translate-y-0.5 whitespace-nowrap shrink-0"
          data-track-category="conversion"
          data-track-action="call_click"
          data-track-label="header_button"
          data-contact-profile={resolved.contactProfileId}
        >
          📞 전화 문의
        </a>
      </div>
    </header>
  );
}

function HeaderWithSearchParams({ resolvedContact }: { resolvedContact?: ContactProfileV2 }) {
  const searchParams = useSearchParams();
  return <HeaderInner resolvedContact={resolvedContact} kParam={searchParams.get("k")} />;
}

export default function Header({ resolvedContact }: HeaderProps) {
  if (resolvedContact) {
    return <HeaderInner resolvedContact={resolvedContact} kParam={null} />;
  }
  return (
    <Suspense fallback={<HeaderInner kParam={null} />}>
      <HeaderWithSearchParams />
    </Suspense>
  );
}
