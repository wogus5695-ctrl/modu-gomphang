import React from 'react';
import { portfolioCases } from '@/data/portfolio';
import LocalPortfolio from '@/components/sections/LocalPortfolio';

/**
 * Rainguard Global Representative Portfolio Section (UI-FIX-01)
 * - Single Source of Truth shared by Main, all 6 representative service pages,
 *   all 3,037 V2 regional pages, legacy dynamic query pages, and legacy path pages.
 * - Always renders the exact same 3 representative Before & After cases as the main page
 *   with interactive BeforeAfterSlider (no service/region filtering).
 */
const GLOBAL_REPRESENTATIVE_PORTFOLIO = portfolioCases.slice(0, 3);

export default function GlobalPortfolioSection() {
  return (
    <div id="cases" data-global-portfolio="unified-3-cards">
      <LocalPortfolio
        title="대표 시공 사례"
        portfolio={GLOBAL_REPRESENTATIVE_PORTFOLIO}
        isWaterproof={false}
      />
    </div>
  );
}
