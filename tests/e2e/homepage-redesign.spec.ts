import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function fixture(page: Page, missing = false) {
  await page.route('**/api/public/staff', route => route.fulfill({ json: { data: { SERVER: [{ id: 'home-preview-person', nickname: missing ? '合成長姓名的公開店員' : '合成人物', characterName: '合成角色', position: 'SERVER', introduction: missing ? '合成長文排版測試。'.repeat(120) : '合成介紹，測試照片與文字同時呈現。', keywords: [], services: [], rpLevels: [], offerings: [], personalServices: [], avatarId: missing ? null : 'home-preview-photo', photoIds: [] }] } } }));
  await page.route('**/api/media/home-preview-photo', route => route.fulfill({ path: 'public/design/staff-a.webp', contentType: 'image/webp' }));
  await page.route('**/api/public/next-business-date', route => route.fulfill({ json: { data: { id: 'home-preview-date', startsAt: 1797944400000, endsAt: 1797962400000 } } }));
}

test('native scrolling replays each scene, line brushes reflect wrapping and no API reads are added', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await fixture(page);
  let reads = 0;
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/public/')) reads++; });
  await page.goto('/'); await expect(page.locator('.public-loading')).toHaveCount(0);
  await expect(page.locator('main')).toBeFocused();
  await expect(page.locator('.home2-hero-content')).toHaveCSS('opacity', '1');
  expect(await page.locator('body').evaluate(el => el.style.overflow)).toBe('');
  const baseline = reads;
  const about = page.locator('[data-home-scene="about"]');
  const height = await about.evaluate(el => el.getBoundingClientRect().height);
  await about.scrollIntoViewIfNeeded();
  await expect(about).toHaveAttribute('data-home-visit', '1');
  await expect(page.locator('[data-home-part="about-body"]')).toHaveCSS('clip-path', 'inset(0%)');
  expect(await about.evaluate(el => el.getBoundingClientRect().height)).toBe(height);
  const news = page.locator('[data-home-scene="news"]');
  await news.scrollIntoViewIfNeeded();
  await expect(news.locator('.home2-brush-stroke').first()).toBeAttached();
  expect(await news.locator('.home2-brush-stroke').count()).toBeGreaterThan(3);
  await expect(news.locator('[data-home-part="news-body"] [data-home-ink]')).toHaveCSS('opacity', '1');
  const visits = Number(await news.getAttribute('data-home-visit'));
  await page.locator('.site-footer').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-home-part="staff-body"]')).toHaveCSS('opacity', '1');
  await expect(page.locator('[data-home-part="footer-body"]')).toHaveCSS('opacity', '1');
  await news.scrollIntoViewIfNeeded();
  await expect.poll(async () => Number(await news.getAttribute('data-home-visit'))).toBeGreaterThan(visits);
  await expect(news.locator('[data-home-part="news-body"] [data-home-ink]')).toHaveCSS('opacity', '1');
  expect(reads).toBe(baseline);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator('#public-sakura canvas')).toHaveCount(1);
  // The last section cannot scroll past the document end. Its trigger must
  // also work when the viewport is much taller than the footer itself.
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.locator('.site-footer').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-home-part="footer-body"]')).toHaveCSS('opacity', '1');
});

test('mobile long copy, missing photo, menu keys and the renewed inner-page layout remain usable', async ({ page }) => {
  await fixture(page, true); await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/');
  await expect(page.locator('.public-loading')).toHaveCount(0);
  await expect(page.locator('.home2-staff-no-photo')).toHaveCount(1);
  await expect(page.locator('.home2-staff-intro')).toHaveText('合成長文排版測試。'.repeat(120));
  await expect(page.locator('.home2-staff-portrait')).toHaveCount(0);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.getByRole('button', { name: '選單', exact: true }).press('Enter');
  await expect(page.locator('#site-nav')).toHaveClass(/is-open/);
  await page.getByRole('link', { name: '關於本院', exact: true }).press('Enter');
  await expect(page.locator('.about-booklet')).toBeVisible();
  await expect(page.locator('.home-renewal')).toHaveCount(1);
  await expect(page.locator('.home2-hero')).toHaveCount(0);
  await expect(page.locator('.home-motion-ready')).toHaveCount(0);
});

test('focus reveals immediately, live reduced motion clears masks and leaving home cancels its animations', async ({ page }) => {
  await fixture(page); await page.goto('/');
  await expect(page.locator('.public-loading')).toHaveCount(0);
  const link = page.locator('.home2-staff-link');
  await link.focus();
  await expect(page.locator('[data-home-scene="staff"]')).toHaveClass(/is-home-focused/);
  await expect(link).toBeFocused();
  await expect(page.locator('[data-home-part="staff-body"]')).toHaveCSS('opacity', '1');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.home-motion-ready')).toHaveCount(0);
  await expect(page.locator('.home2-brush-layer')).toHaveCount(0);
  expect(await page.locator('.home-renewal').evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0);
  const old = await page.locator('.home2-hero-content').elementHandle();
  await page.getByRole('link', { name: '關於本院', exact: true }).click();
  await expect(page.locator('.about-booklet')).toBeVisible();
  expect(await old?.evaluate(el => ({ connected: el.isConnected, animations: el.getAnimations().length }))).toEqual({ connected: false, animations: 0 });
  await expect(page.locator('main')).toBeFocused();
});

test('initial artwork readiness waits without rereading data and a failed brand image has a text fallback', async ({ page }) => {
  await page.clock.install(); await fixture(page);
  let release = () => {}, reads = 0;
  const artwork = new Promise<void>(resolve => { release = resolve; });
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/public/')) reads++; });
  await page.route('**/brand/ozi-brand-vertical.png', async route => { await artwork; await route.fulfill({ status: 404, body: '' }); });
  await page.goto('/');
  await page.clock.runFor(2500);
  const loading = page.getByRole('dialog', { name: '朧月館', exact: true });
  await expect(loading).not.toHaveClass(/is-leaving/);
  const baseline = reads; release();
  await expect(loading.locator('.entrance-brand-fallback')).toHaveText('朧月館');
  await page.clock.runFor(1700);
  await expect(page.locator('.public-loading')).toHaveCount(0);
  expect(reads).toBe(baseline);
  await expect(page.locator('main')).toBeFocused();
});

test('late tall portrait growth still enters without a fixed crop or hiding the scene', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 745 }); await fixture(page);
  await page.route('**/api/media/home-preview-photo', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="1600"><rect width="600" height="1600" fill="#89716c"/></svg>' }));
  await page.goto('/'); await expect(page.locator('.public-loading')).toHaveCount(0);
  const scene = page.locator('[data-home-scene="staff"]');
  await scene.scrollIntoViewIfNeeded();
  await expect(page.locator('.home2-staff-portrait img')).toHaveJSProperty('naturalHeight', 1600);
  await expect(page.locator('[data-home-part="staff-image"]')).toHaveCSS('opacity', '1');
  await expect(page.locator('[data-home-part="staff-body"]')).toHaveCSS('opacity', '1');
  const ratio = await page.locator('.home2-staff-portrait img').evaluate(el => el.getBoundingClientRect().height / el.getBoundingClientRect().width);
  expect(ratio).toBeCloseTo(1600 / 600, 2);
});

test('continued native scrolling lets sections two through four finish their existing animations naturally', async ({ page }) => {
  await fixture(page); await page.setViewportSize({ width: 1440, height: 900 });
  // Stable landscape dimensions avoid an unrelated late portrait resize
  // completing the scene while this test checks only native scrolling.
  await page.route('**/api/media/home-preview-photo', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="500"><rect width="900" height="500" fill="#89716c"/></svg>' }));
  await page.goto('/'); await expect(page.locator('.public-loading')).toHaveCount(0);
  for (const name of ['about', 'news', 'staff']) {
    const scene = page.locator(`[data-home-scene="${name}"]`);
    await scene.scrollIntoViewIfNeeded();
    await expect(scene).toHaveAttribute('data-home-visit', '1');
    await page.mouse.wheel(0, 180);
    await expect(scene).not.toHaveClass(/is-home-focused/);
    expect(await scene.evaluate(el => el.getAnimations({ subtree: true }).some(animation => animation.playState === 'running'))).toBe(true);
    await expect.poll(() => scene.evaluate(el => el.getAnimations({ subtree: true }).some(animation => animation.playState === 'running'))).toBe(false);
    const ink = name === 'news' ? scene.locator('[data-home-part="news-body"] [data-home-ink]') : scene.locator(`[data-home-part="${name}-body"]`);
    await expect(ink).toHaveCSS('opacity', '1');
  }
  expect(await page.locator('body').evaluate(el => el.style.overflow)).toBe('');
});

test('about and staff headings reveal in their own column without moving through the viewport', async ({ page }) => {
  await fixture(page); await page.setViewportSize({ width: 1440, height: 900 });
  await page.route('**/api/media/home-preview-photo', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="500"><rect width="900" height="500" fill="#89716c"/></svg>' }));
  await page.goto('/'); await expect(page.locator('.public-loading')).toHaveCount(0);
  for (const [name, duration] of [['about', 520], ['staff', 1000]] as const) {
    const scene = page.locator(`[data-home-scene="${name}"]`);
    await scene.scrollIntoViewIfNeeded();
    await expect(scene).toHaveAttribute('data-home-visit', '1');
    const title = scene.locator(`[data-home-part="${name}-title"]`);
    const position = () => title.evaluate(el => {
      const own = el.getBoundingClientRect(), column = el.parentElement!.getBoundingClientRect();
      return { left: own.left - column.left, top: own.top - column.top };
    });
    const before = await position();
    await page.waitForTimeout(160);
    await page.mouse.wheel(0, 180);
    const after = await position();
    expect(Math.abs(after.left - before.left)).toBeLessThan(1);
    expect(Math.abs(after.top - before.top)).toBeLessThan(1);
    expect(await title.evaluate(el => el.getAnimations().map(animation => animation.effect?.getTiming().duration))).toContain(duration);
    await expect(title).toHaveCSS('transform', 'none');
    if (name === 'staff') {
      const image = scene.locator('[data-home-part="staff-image"]');
      await expect(image).toHaveCSS('transform', 'none');
      expect(await image.evaluate(el => el.getAnimations().flatMap(animation => (animation.effect as KeyframeEffect).getKeyframes()).every(frame => !frame.transform || frame.transform === 'none'))).toBe(true);
    }
  }
  expect(await page.locator('.home2-reading-space').evaluate(el => getComputedStyle(el, '::before').animationName)).toBe('none');
});
