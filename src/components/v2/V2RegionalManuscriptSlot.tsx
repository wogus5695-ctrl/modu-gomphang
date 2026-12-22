import React from 'react';
import type { RegionalManuscriptRecordV2 } from '@/data/v2/regional-manuscripts.registry';

/**
 * Rainguard V2.0 SIMPLE_7 Regional Manuscript Section (STEP 08)
 * Adapted from Teumsaecare V2.0 regional_intro editorial layout.
 * - Renders ONLY the 3 approved SIMPLE_7 fields:
 *   1. displayHeading (E: section_title)
 *   2. paragraphs (F: section_body -> 3 paragraphs)
 *   3. consultCardItems (G: preparation_items -> 3 items)
 * - Strictly returns null when manuscript is absent (HOLD/REVIEW/unwritten pages expose 0 empty sections).
 */

interface V2RegionalManuscriptSlotProps {
  readonly manuscript: RegionalManuscriptRecordV2 | null;
  readonly regionBadgeLabel?: string;
}

export default function V2RegionalManuscriptSlot({
  manuscript,
  regionBadgeLabel,
}: V2RegionalManuscriptSlotProps) {
  if (!manuscript || !manuscript.displayHeading || manuscript.paragraphs.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="v2-regional-manuscript-heading"
      data-regional-manuscript="SIMPLE_7"
      data-manuscript-page-id={manuscript.pageId}
      className="py-12 md:py-16 bg-white border-b border-gray-100"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl space-y-6">
          {regionBadgeLabel && (
            <span className="inline-block px-3 py-1 rounded-full bg-blue-50 text-[#2563eb] text-xs font-bold tracking-tight">
              {regionBadgeLabel} · 지역 맞춤 안내
            </span>
          )}

          <h2
            id="v2-regional-manuscript-heading"
            className="text-2xl sm:text-3xl font-black text-gray-900 leading-snug tracking-tight break-keep"
          >
            {manuscript.displayHeading}
          </h2>

          {/* 3-Paragraph Regional Body */}
          <div className="space-y-4 text-[15.5px] sm:text-base text-gray-700 leading-[1.82] break-keep">
            {manuscript.paragraphs.map((paragraph, idx) => (
              <p key={idx} data-manuscript-paragraph={idx + 1}>
                {paragraph}
              </p>
            ))}
          </div>

          {/* 3-Item Consultation Preparation Card */}
          {manuscript.consultCardItems.length > 0 && (
            <div className="mt-6 rounded-2xl border border-blue-100 bg-blue-50/50 p-5 sm:p-6">
              <h3 className="text-base sm:text-lg font-black text-gray-900 mb-3">
                상담 전 확인·준비 사항
              </h3>
              <ul className="space-y-2.5">
                {manuscript.consultCardItems.map((item, idx) => (
                  <li
                    key={idx}
                    data-manuscript-prep-item={idx + 1}
                    className="flex items-start gap-2.5 text-sm sm:text-[15px] text-gray-800 leading-relaxed break-keep"
                  >
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#2563eb] text-white text-xs font-bold shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
