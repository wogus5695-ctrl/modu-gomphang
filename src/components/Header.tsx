"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown, Menu, X } from "lucide-react";
import { resolveContactInfo } from "@/data/contactProfiles";
import { SERVICE_REGISTRY_V2 } from "@/data/v2/services.registry";
import type { ContactProfileV2 } from "@/lib/types/v2";

interface HeaderProps {
  isWaterproof?: boolean;
  isIncheonCaulking?: boolean;
  isNewExpansion?: boolean;
  resolvedContact?: ContactProfileV2;
}

const SERVICE_NAV_ITEMS = SERVICE_REGISTRY_V2.filter((s) => s.active).map((s) => ({
  code: s.serviceCode,
  label: s.displayName,
  href: `/services/${s.slug}`,
}));

const AREA_NAV_ITEMS = [
  { label: "전체 시공 지역", href: "/areas" },
  { label: "서울특별시", href: "/areas/seoul" },
  { label: "경기도", href: "/areas/gyeonggi" },
  { label: "인천광역시", href: "/areas/incheon" },
] as const;

function HeaderInner({
  resolvedContact,
  kParam,
}: {
  resolvedContact?: ContactProfileV2;
  kParam: string | null;
}) {
  const pathname = usePathname();
  const [openDropdown, setOpenDropdown] = useState<"services" | "areas" | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSection, setMobileSection] = useState<"services" | "areas" | null>("services");
  const navRef = useRef<HTMLDivElement | null>(null);

  const isLocalPage =
    pathname &&
    pathname !== "/" &&
    !pathname.startsWith("/portfolio") &&
    !pathname.startsWith("/services") &&
    !pathname.startsWith("/areas");
  const contactHref = isLocalPage ? "#contact" : "/#contact";

  const resolved = resolvedContact
    ? {
        phone: resolvedContact.phone,
        phoneHref: resolvedContact.phoneHref,
        kakaoUrl: resolvedContact.kakaoChannelUrl,
        contactProfileId: resolvedContact.contactProfileId,
      }
    : resolveContactInfo(pathname, kParam);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenDropdown(null);
        setMobileMenuOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, []);

  const closeAll = () => {
    setOpenDropdown(null);
    setMobileMenuOpen(false);
  };

  return (
    <header
      ref={navRef}
      className="sticky top-0 z-50 w-full border-b border-gray-100 bg-white/95 backdrop-blur-md shadow-sm"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-20 sm:h-24 flex items-center justify-between gap-2">
        <Link href="/" onClick={closeAll} className="flex items-center group shrink-0">
          <Image
            src="/logo.png"
            alt="레인가드 창틀코킹 방수 전문 브랜드 로고"
            width={320}
            height={80}
            className="h-12 sm:h-16 md:h-20 w-auto transition-transform group-hover:scale-105"
          />
        </Link>

        {/* PC Global Navigation (SSR HTML <a href> always present for crawlers & users) */}
        <nav
          aria-label="주 메뉴"
          data-global-nav="pc"
          className="hidden md:flex items-center gap-7 lg:gap-8 text-sm lg:text-base"
        >
          {/* 1. 시공 서비스 */}
          <div
            className="relative group"
            onMouseEnter={() => setOpenDropdown("services")}
            onMouseLeave={() => setOpenDropdown(null)}
          >
            <button
              type="button"
              aria-expanded={openDropdown === "services"}
              aria-controls="nav-services-menu"
              onClick={() => setOpenDropdown((prev) => (prev === "services" ? null : "services"))}
              className="inline-flex items-center gap-1 py-2 text-gray-700 hover:text-blue-600 font-semibold transition-colors whitespace-nowrap"
            >
              <span>시공 서비스</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${openDropdown === "services" ? "rotate-180 text-blue-600" : ""}`}
                aria-hidden="true"
              />
            </button>
            <div
              id="nav-services-menu"
              data-nav-dropdown="services"
              className={`absolute left-0 top-full pt-1 w-56 transition-all ${
                openDropdown === "services"
                  ? "opacity-100 visible pointer-events-auto"
                  : "opacity-0 invisible pointer-events-none group-hover:opacity-100 group-hover:visible group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:visible group-focus-within:pointer-events-auto"
              }`}
            >
              <ul className="rounded-xl bg-white border border-gray-200 shadow-lg py-2">
                {SERVICE_NAV_ITEMS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={closeAll}
                      className="block px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-blue-50 hover:text-blue-600 transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 2. 시공 지역 */}
          <div
            className="relative group"
            onMouseEnter={() => setOpenDropdown("areas")}
            onMouseLeave={() => setOpenDropdown(null)}
          >
            <button
              type="button"
              aria-expanded={openDropdown === "areas"}
              aria-controls="nav-areas-menu"
              onClick={() => setOpenDropdown((prev) => (prev === "areas" ? null : "areas"))}
              className="inline-flex items-center gap-1 py-2 text-gray-700 hover:text-blue-600 font-semibold transition-colors whitespace-nowrap"
            >
              <span>시공 지역</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${openDropdown === "areas" ? "rotate-180 text-blue-600" : ""}`}
                aria-hidden="true"
              />
            </button>
            <div
              id="nav-areas-menu"
              data-nav-dropdown="areas"
              className={`absolute left-0 top-full pt-1 w-48 transition-all ${
                openDropdown === "areas"
                  ? "opacity-100 visible pointer-events-auto"
                  : "opacity-0 invisible pointer-events-none group-hover:opacity-100 group-hover:visible group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:visible group-focus-within:pointer-events-auto"
              }`}
            >
              <ul className="rounded-xl bg-white border border-gray-200 shadow-lg py-2">
                {AREA_NAV_ITEMS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={closeAll}
                      className="block px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-blue-50 hover:text-blue-600 transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 3. 시공 사례 */}
          <Link
            href="/portfolio"
            onClick={closeAll}
            className="text-gray-700 hover:text-blue-600 font-semibold transition-colors whitespace-nowrap"
          >
            시공 사례
          </Link>

          {/* 4. 견적 문의 */}
          <Link
            href={contactHref}
            onClick={closeAll}
            className="text-gray-700 hover:text-blue-600 font-semibold transition-colors whitespace-nowrap"
            data-track-category="conversion"
            data-track-action="inquiry_click"
            data-track-label="header_nav"
          >
            견적 문의
          </Link>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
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

          <button
            type="button"
            aria-label={mobileMenuOpen ? "모바일 메뉴 닫기" : "모바일 메뉴 열기"}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-global-nav"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer (rendered in SSR HTML, toggled cleanly via className) */}
      <nav
        id="mobile-global-nav"
        aria-label="모바일 주 메뉴"
        data-global-nav="mobile"
        className={`md:hidden border-t border-gray-100 bg-white overflow-hidden transition-all ${
          mobileMenuOpen ? "max-h-[80vh] opacity-100" : "max-h-0 opacity-0 pointer-events-none"
        }`}
      >
        <div className="px-4 py-4 space-y-3 overflow-y-auto max-h-[75vh]">
          {/* Mobile: 시공 서비스 */}
          <div className="border-b border-gray-100 pb-2">
            <button
              type="button"
              aria-expanded={mobileSection === "services"}
              onClick={() => setMobileSection((prev) => (prev === "services" ? null : "services"))}
              className="w-full flex items-center justify-between py-2.5 text-left font-bold text-gray-900"
            >
              <span>시공 서비스</span>
              <ChevronDown
                className={`w-4 h-4 text-gray-500 transition-transform ${mobileSection === "services" ? "rotate-180 text-blue-600" : ""}`}
                aria-hidden="true"
              />
            </button>
            <ul className={`grid grid-cols-2 gap-2 pb-2 ${mobileSection === "services" ? "block" : "hidden"}`}>
              {SERVICE_NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={closeAll}
                    className="block px-3 py-2.5 rounded-lg bg-gray-50 hover:bg-blue-50 text-sm font-semibold text-gray-800 hover:text-blue-600"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Mobile: 시공 지역 */}
          <div className="border-b border-gray-100 pb-2">
            <button
              type="button"
              aria-expanded={mobileSection === "areas"}
              onClick={() => setMobileSection((prev) => (prev === "areas" ? null : "areas"))}
              className="w-full flex items-center justify-between py-2.5 text-left font-bold text-gray-900"
            >
              <span>시공 지역</span>
              <ChevronDown
                className={`w-4 h-4 text-gray-500 transition-transform ${mobileSection === "areas" ? "rotate-180 text-blue-600" : ""}`}
                aria-hidden="true"
              />
            </button>
            <ul className={`grid grid-cols-2 gap-2 pb-2 ${mobileSection === "areas" ? "block" : "hidden"}`}>
              {AREA_NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={closeAll}
                    className="block px-3 py-2.5 rounded-lg bg-gray-50 hover:bg-blue-50 text-sm font-semibold text-gray-800 hover:text-blue-600"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Mobile: 시공 사례 & 견적 문의 */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Link
              href="/portfolio"
              onClick={closeAll}
              className="block text-center px-3 py-2.5 rounded-lg border border-gray-200 text-sm font-bold text-gray-800 hover:border-blue-500 hover:text-blue-600"
            >
              시공 사례
            </Link>
            <Link
              href={contactHref}
              onClick={closeAll}
              data-track-category="conversion"
              data-track-action="inquiry_click"
              data-track-label="mobile_header_nav"
              className="block text-center px-3 py-2.5 rounded-lg border border-gray-200 text-sm font-bold text-gray-800 hover:border-blue-500 hover:text-blue-600"
            >
              견적 문의
            </Link>
          </div>

          {/* Mobile: CTA (전화 + 카카오톡) */}
          <div className="grid grid-cols-2 gap-2 pt-2">
            <a
              href={resolved.phoneHref}
              aria-label={`전화 상담 (${resolved.phone})`}
              data-track-category="conversion"
              data-track-action="call_click"
              data-track-label="mobile_menu_phone"
              data-contact-profile={resolved.contactProfileId}
              className="inline-flex items-center justify-center px-3 py-3 rounded-xl bg-blue-600 text-white text-sm font-bold"
            >
              📞 {resolved.phone}
            </a>
            <a
              href={resolved.kakaoUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-track-category="conversion"
              data-track-action="kakao_click"
              data-track-label="mobile_menu_kakao"
              data-contact-profile={resolved.contactProfileId}
              className="inline-flex items-center justify-center px-3 py-3 rounded-xl bg-[#FEE500] text-[#191919] text-sm font-bold"
            >
              💬 카카오톡 상담
            </a>
          </div>
        </div>
      </nav>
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
