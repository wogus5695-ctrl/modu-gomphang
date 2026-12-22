import React from 'react';
import Image from 'next/image';
import type { ContactProfileV2, RainguardServiceDefinition } from '@/lib/types/v2';
import { getHeroSlotByIdV2 } from '@/lib/v2/hero-slots';

interface V2ServiceHeroProps {
  readonly service: RainguardServiceDefinition;
  readonly badgeText: string;
  readonly heading: string;
  readonly description: string;
  readonly contact: ContactProfileV2;
  readonly trackLabelPrefix: string;
  readonly isRegional?: boolean;
}

/**
 * Rainguard V2.0 Full-Background Image Hero (STEP 08-06)
 * Reuses Teumsaecare V2.0 full-bleed background Hero structure (V2UnifiedTemplates.tsx)
 * with Rainguard blue brand identity (#2563eb) and approved H01~H06 WebP derivatives.
 * - Full-bleed background <Image fill priority fetchPriority="high"> (LCP optimized)
 * - Dual responsive dark/blue gradient overlay for crisp text/CTA readability
 * - Preserves service-specific focal points (including S03 exterior-wall center 25%)
 * - Single H1 per page; never modifies existing main homepage Hero H00.
 */
export default function V2ServiceHero({
  service,
  badgeText,
  heading,
  description,
  contact,
  trackLabelPrefix,
  isRegional = false,
}: V2ServiceHeroProps) {
  const slot = getHeroSlotByIdV2(service.heroSlotId);

  return (
    <section
      aria-labelledby="v2-hero-heading"
      data-hero-layout="full-background"
      data-hero-slot={slot.slotId}
      data-image-status={slot.imageStatus}
      className="relative w-full overflow-hidden bg-slate-900 text-white min-h-[380px] md:min-h-[460px] flex items-center"
    >
      {/* Full-Bleed Service Representative Background Image */}
      {slot.approvedPublicPath && (
        <Image
          src={slot.approvedPublicPath}
          alt={slot.alt}
          fill
          priority
          fetchPriority="high"
          sizes="100vw"
          style={{ objectPosition: slot.heroObjectPosition }}
          className="object-cover"
        />
      )}

      {/* Mobile Vertical Overlay */}
      <div
        aria-hidden="true"
        className="absolute inset-0 lg:hidden"
        style={{
          background:
            'linear-gradient(180deg, rgba(15,23,42,0.72) 0%, rgba(30,58,138,0.74) 52%, rgba(15,23,42,0.86) 100%)',
        }}
      />

      {/* PC Left-to-Right Directional Overlay (crisp left text, clear right photo) */}
      <div
        aria-hidden="true"
        className="hidden lg:block absolute inset-0"
        style={{
          background:
            'linear-gradient(95deg, rgba(15,23,42,0.90) 0%, rgba(30,58,138,0.76) 48%, rgba(15,23,42,0.34) 100%)',
        }}
      />

      {/* Foreground Content */}
      <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 md:py-16">
        <div className="flex flex-col items-center text-center lg:items-start lg:text-left max-w-[660px] space-y-4 drop-shadow-[0_1px_2px_rgba(15,23,42,0.45)]">
          <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-slate-900/65 border border-blue-200/35 text-blue-100 text-xs sm:text-[13px] font-bold tracking-wide">
            {badgeText}
          </span>

          <h1
            id="v2-hero-heading"
            className="text-[28px] sm:text-[38px] lg:text-[46px] font-black text-white leading-[1.18] tracking-tight break-keep"
          >
            {heading}
          </h1>

          <span aria-hidden="true" className="w-12 h-[2px] rounded-full bg-blue-300/75" />

          <p className="text-[15px] sm:text-base lg:text-[17px] text-white/95 leading-[1.72] break-keep max-w-xl">
            {description}
          </p>

          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center lg:justify-start gap-3 pt-2 w-full sm:w-auto">
            <a
              href={contact.phoneHref}
              aria-label={`전화 상담 (${contact.phone})`}
              className="w-full sm:w-auto inline-flex items-center justify-center min-h-[50px] px-6 py-3 bg-[#2563eb] text-white font-bold text-sm sm:text-base rounded-xl hover:bg-blue-700 transition-colors shadow-lg whitespace-nowrap"
              data-track-category="conversion"
              data-track-action="call_click"
              data-track-label={`${trackLabelPrefix}_${service.serviceCode}`}
              data-contact-profile={contact.contactProfileId}
            >
              📞 전화 상담 · {contact.phone}
            </a>
            <a
              href={contact.kakaoChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="카카오톡 상담 바로가기"
              className="w-full sm:w-auto inline-flex items-center justify-center min-h-[50px] px-6 py-3 bg-[#F7E600] text-gray-900 font-bold text-sm sm:text-base rounded-xl hover:bg-[#e6d500] transition-colors shadow-lg whitespace-nowrap"
              data-track-category="conversion"
              data-track-action="kakao_click"
              data-track-label={`${trackLabelPrefix}_${service.serviceCode}`}
              data-contact-profile={contact.contactProfileId}
            >
              💬 카카오톡 상담
            </a>
          </div>

          {isRegional && (
            <p className="pt-1 text-[11px] sm:text-xs text-white/85">
              서비스 이해를 돕기 위한 대표 시공 사진입니다.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
