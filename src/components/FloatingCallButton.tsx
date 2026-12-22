"use client";

import React from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { resolveContactInfo } from '@/data/contactProfiles';

export default function FloatingCallButton() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const resolved = resolveContactInfo(pathname, searchParams.get("k"));

  return (
    <a 
      href={resolved.phoneHref}
      className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 sm:right-6 z-[60] flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 bg-blue-600 text-white rounded-full shadow-2xl hover:bg-blue-700 transition-all transform hover:scale-110 active:scale-95 group md:w-auto md:px-6 md:rounded-2xl"
      aria-label={`전화 상담하기 (${resolved.phone})`}
      data-track-category="conversion"
      data-track-action="call_click"
      data-track-label="floating_button"
      data-contact-profile={resolved.contactProfileId}
    >
      <div className="flex items-center gap-2">
        <span className="text-2xl animate-bounce group-hover:animate-none">📞</span>
        <span className="hidden md:inline font-black text-lg">실시간 전화 상담</span>
      </div>
      
      {/* Pulse Animation */}
      <span className="absolute inset-0 rounded-full bg-blue-400 animate-ping opacity-20 -z-10"></span>
    </a>
  );
}
