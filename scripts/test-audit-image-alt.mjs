#!/usr/bin/env node
/**
 * Self-Verification Test Suite for scripts/audit-image-alt.mjs
 * (STEP SEO-ALT-01 Section 7)
 *
 * Tests all required cases using isolated synthetic HTML without touching production pages:
 * 1. Normal ALT
 * 2. Missing alt attribute
 * 3. alt=""
 * 4. alt="   "
 * 5. Contains undefined
 * 6. Contains null
 * 7. Decorative aria-hidden="true" with alt=""
 * 8. CSS background-image (separated from <img> ALT checks)
 * 9. Normal Korean image description
 * Plus extra edge cases: raw image path as ALT, unapproved placeholder, script/RSC payload isolation
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditHtml,
  classifyAlt,
  extractCssBackgroundImages,
  extractImgTags,
} from './audit-image-alt.mjs';

test('1. Normal ALT (English/general descriptive)', () => {
  const html = `<main><img src="/logo.png" alt="Rainguard waterproofing brand logo" /></main>`;
  const res = auditHtml(html, 'https://sinbiroo.co.kr/');
  assert.equal(res.totalImages, 1);
  assert.equal(res.okCount, 1);
  assert.equal(res.issues.length, 0);
  assert.equal(res.images[0].status, 'ok');
});

test('2. Missing alt attribute', () => {
  const html = `<main><img src="/hero-caulking.jpg" class="w-full" /></main>`;
  const res = auditHtml(html, 'https://sinbiroo.co.kr/');
  assert.equal(res.missingAltCount, 1);
  assert.equal(res.issues.length, 1);
  assert.equal(res.issues[0].status, 'missing_alt');
});

test('3. Empty alt="" on non-decorative image', () => {
  const html = `<main><img src="/portfolio-01-after.jpg" alt="" /></main>`;
  const res = auditHtml(html, 'https://sinbiroo.co.kr/');
  assert.equal(res.emptyAltCount, 1);
  assert.equal(res.issues.length, 1);
  assert.equal(res.issues[0].status, 'empty_alt');
});

test('4. Whitespace-only alt="   "', () => {
  const html = `<main><img src="/portfolio-02-after.jpg" alt="   \t  " /></main>`;
  const res = auditHtml(html, 'https://sinbiroo.co.kr/');
  assert.equal(res.whitespaceAltCount, 1);
  assert.equal(res.issues.length, 1);
  assert.equal(res.issues[0].status, 'whitespace_alt');
});

test('5. ALT containing undefined', () => {
  const html = `<main><img src="/hero-caulking.jpg" alt="강남구 undefined 창틀코킹 시공 현장" /></main>`;
  const res = auditHtml(html, 'https://sinbiroo.co.kr/');
  assert.equal(res.abnormalAltCount, 1);
  assert.equal(res.issues[0].status, 'abnormal_alt');
  assert.ok(res.issues[0].reasons.includes('contains_null_or_undefined'));
});

test('6. ALT containing null', () => {
  const html = `<main><img src="/hero-caulking.jpg" alt="null 시공 완료 사진" /></main>`;
  const res = auditHtml(html, 'https://sinbiroo.co.kr/');
  assert.equal(res.abnormalAltCount, 1);
  assert.equal(res.issues[0].status, 'abnormal_alt');
  assert.ok(res.issues[0].reasons.includes('contains_null_or_undefined'));
});

test('7. Decorative aria-hidden="true" image with alt="" classified separately for Naver review', () => {
  const html = `<section><img src="/decor-bg.webp" alt="" aria-hidden="true" /></section>`;
  const res = auditHtml(html, 'https://sinbiroo.co.kr/');
  assert.equal(res.decorativeEmptyAltCount, 1);
  assert.equal(res.emptyAltCount, 0);
  assert.equal(res.issues.length, 0);
  assert.equal(res.decorativeReviews.length, 1);
  assert.equal(res.decorativeReviews[0].status, 'decorative_empty_alt');
});

test('8. CSS background-image separated from <img> ALT checks', () => {
  const html = `
    <div style="background-image: url('/images/hero-bg.png')">
      <p>No img tag here</p>
    </div>
  `;
  const res = auditHtml(html, 'https://sinbiroo.co.kr/');
  assert.equal(res.totalImages, 0);
  assert.equal(res.issues.length, 0);
  assert.equal(res.cssBackgroundImageCount, 1);
  assert.equal(extractCssBackgroundImages(html)[0].url, '/images/hero-bg.png');
});

test('9. Normal Korean image description', () => {
  const html = `<main><img src="/images/v2/services/window-caulking.webp" alt="로프 작업자가 건물 외벽 창틀에 실리콘 코킹 보수 작업을 진행하는 모습" /></main>`;
  const res = auditHtml(html, 'https://sinbiroo.co.kr/services/window-caulking');
  assert.equal(res.totalImages, 1);
  assert.equal(res.okCount, 1);
  assert.equal(res.issues.length, 0);
});

test('10. Edge cases: raw image path, placeholder, and script/RSC isolation', () => {
  const html = `
    <script>self.__next_f.push([1, "<img src='/fake.jpg'>"])</script>
    <!-- <img src="/commented.jpg"> -->
    <img src="/a.jpg" alt="/images/a.jpg" />
    <img src="/b.jpg" alt="placeholder" />
  `;
  const imgs = extractImgTags(html);
  assert.equal(imgs.length, 2);
  assert.equal(classifyAlt(imgs[0]).status, 'abnormal_alt');
  assert.ok(classifyAlt(imgs[0]).reasons.includes('raw_image_path_as_alt'));
  assert.equal(classifyAlt(imgs[1]).status, 'abnormal_alt');
  assert.ok(classifyAlt(imgs[1]).reasons.includes('unapproved_placeholder_alt'));
});
