"use client";

import React, { Suspense } from "react";
import { Phone, MessageCircle } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { resolveContactInfo } from "@/data/contactProfiles";
import type { ContactProfileV2 } from "@/lib/types/v2";

interface ContactCTAProps {
  isWaterproof?: boolean;
  isIncheonCaulking?: boolean;
  isNewExpansion?: boolean;
  resolvedContact?: ContactProfileV2;
}

function ContactCTAInner({
  resolvedContact,
  kParam,
}: {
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

  return (
    <div className="flex flex-col md:flex-row items-stretch justify-center gap-4 md:gap-6">
      <a
        href={resolved.phoneHref}
        aria-label={`전화상담 바로가기 (${resolved.phone})`}
        className="flex-1 inline-flex items-center justify-center gap-3 px-8 py-5 bg-[#1B61FC] text-white text-xl md:text-2xl font-black rounded-3xl hover:bg-blue-700 transition-all shadow-xl hover:shadow-2xl transform hover:-translate-y-1 active:scale-95 group"
        data-track-category="conversion"
        data-track-action="call_click"
        data-track-label="main_cta_section"
        data-contact-profile={resolved.contactProfileId}
      >
        <Phone className="w-6 h-6 md:w-8 md:h-8 group-hover:animate-bounce" />
        <span>전화상담 바로가기</span>
      </a>

      <div className="flex-1 relative">
        <a
          href={resolved.kakaoUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="카카오톡 상담 바로가기"
          className="w-full inline-flex items-center justify-center gap-3 px-8 py-5 bg-[#F7E600] text-gray-900 text-xl md:text-2xl font-black rounded-3xl hover:bg-[#e6d500] transition-all shadow-xl hover:shadow-2xl transform hover:-translate-y-1 active:scale-95 group"
          data-track-category="conversion"
          data-track-action="kakao_click"
          data-track-label="main_cta_section"
          data-contact-profile={resolved.contactProfileId}
        >
          <MessageCircle className="w-6 h-6 md:w-8 md:h-8" />
          <span>카톡상담 바로가기</span>
        </a>
      </div>
    </div>
  );
}

function ContactCTAWithSearchParams({ resolvedContact }: { resolvedContact?: ContactProfileV2 }) {
  const searchParams = useSearchParams();
  return <ContactCTAInner resolvedContact={resolvedContact} kParam={searchParams.get("k")} />;
}

export default function ContactCTA({ resolvedContact }: ContactCTAProps) {
  if (resolvedContact) {
    return <ContactCTAInner resolvedContact={resolvedContact} kParam={null} />;
  }
  return (
    <Suspense fallback={<ContactCTAInner kParam={null} />}>
      <ContactCTAWithSearchParams />
    </Suspense>
  );
}
