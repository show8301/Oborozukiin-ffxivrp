import { expect, test } from '@playwright/test';
import type { ParticleInstance } from '../../src/client/pages/public/sakura/particles';

const host = '#public-sakura';
async function ready(page: import('@playwright/test').Page) {
  await expect(page.locator('.public-loading')).toHaveCount(0);
  await expect(page.locator(host)).toHaveAttribute('data-state', 'running');
}

test('one persistent canvas across all five public pages; decoration does not consume input or add API reads; exit releases instance', async ({ page }) => {
  let reads = 0;
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) reads++; });
  await page.goto('/about'); await ready(page);
  const canvas = await page.locator(`${host} canvas`).elementHandle();
  expect(await page.evaluate(() => window.pJSDom?.length)).toBe(1);
  expect(await page.evaluate(() => window.pJSDom?.[0]?.pJS.particles.array.length)).toBe(24);
  expect(await page.evaluate(() => new Set(window.pJSDom?.[0]?.pJS.particles.array.map(p => p.variant)).size)).toBe(3);
  expect(await page.evaluate(() => new Set(window.pJSDom?.[0]?.pJS.particles.array.map(p => p.angle)).size)).toBeGreaterThan(1);
  expect(await page.locator(host).evaluate(el => getComputedStyle(el).pointerEvents)).toBe('none');
  for (const name of ['店員介紹', '菜單', '排行榜', '首頁', '關於本院']) {
    await page.getByRole('link', { name, exact: true }).click();
    // Wait for the new route to commit: the previous page also has no loader,
    // so checking only that condition can race the next page's initial reads.
    await expect(page.getByRole('heading',{level:1,name:name==='首頁'?'朧月館':name,exact:true})).toHaveCount(1);
    await ready(page);
    expect(await canvas?.evaluate(el => el.isConnected)).toBe(true);
    expect(await page.evaluate(() => window.pJSDom?.length)).toBe(1);
    await expect(page.locator(`${host} canvas`)).toHaveCount(1);
  }
  const baseline = reads;
  await page.mouse.move(400, 400); await page.mouse.wheel(0, 350);
  await page.waitForTimeout(250);
  expect(reads).toBe(baseline);
  const saved = await page.evaluateHandle(() => window.pJSDom?.[0]);
  const portalEntry = page.getByRole('button', { name: '快速連點五下進入店員專區' });
  await portalEntry.scrollIntoViewIfNeeded();
  await portalEntry.click({clickCount:5});
  await expect(page.locator(host)).toHaveCount(0);
  expect(await page.evaluate(() => window.pJSDom?.length)).toBe(0);
  expect(await saved.evaluate((instance: ParticleInstance | undefined) => ({
    connected: instance?.pJS.canvas.el.isConnected,
    remaining: instance?.pJS.particles.array.length,
  }))).toEqual({ connected: false, remaining: 0 });
  for (const route of ['/login', '/pos', '/admin/users']) {
    await page.goto(route);
    await expect(page.locator(host)).toHaveCount(0);
    expect(await page.evaluate(() => window.pJSDom?.length ?? 0)).toBe(0);
  }
});

test('bounded mouse repulsion, coincident pointer remains finite, hidden pause and resumed loop', async ({ page }) => {
  await page.goto('/about'); await ready(page);
  const push = await page.evaluate(() => {
    const p = window.pJSDom?.[0]?.pJS;
    if (!p) throw new Error('missing instance');
    window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX: 300, clientY: 300 }));
    const near = { x: 320, y: 300, radius: 8 };
    const far = { x: 600, y: 300, radius: 8 };
    const extended = { x: 450, y: 300, radius: 8 };
    const center = { x: 300, y: 300, radius: 8 };
    p.fn.modes.repulseParticle(near); p.fn.modes.repulseParticle(far); p.fn.modes.repulseParticle(center); p.fn.modes.repulseParticle(extended);
    return { near: near.x - 320, far: far.x - 600, extended: extended.x - 450, finite: Number.isFinite(center.x) && Number.isFinite(center.y) };
  });
  expect(push.near).toBeGreaterThan(1); expect(push.near).toBeLessThan(10);
  expect(push.far).toBe(0); expect(push.finite).toBe(true);
  expect(push.extended).toBeGreaterThan(0);
  // Simulated visibility transition exercises the actual document handler;
  // no browser background power/throttling result is inferred from this test.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator(host)).toHaveAttribute('data-state', 'paused');
  const frozen = await page.evaluate(() => window.pJSDom?.[0]?.pJS.particles.array.map(p => [p.x, p.y]));
  await page.waitForTimeout(180);
  expect(await page.evaluate(() => window.pJSDom?.[0]?.pJS.particles.array.map(p => [p.x, p.y]))).toEqual(frozen);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator(host)).toHaveAttribute('data-state', 'running');
  await expect.poll(() => page.evaluate(() => window.pJSDom?.[0]?.pJS.particles.array.map(p => [p.x, p.y]))).not.toEqual(frozen);
});

test('mobile tier, touch leaves pointer alone, live reduced-motion toggle destroys and recreates only one instance', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/staff'); await ready(page);
  expect(await page.evaluate(() => window.pJSDom?.[0]?.pJS.particles.array.length)).toBe(9);
  const unchanged = await page.evaluate(() => {
    window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'touch', clientX: 300, clientY: 300 }));
    const near = { x: 320, y: 300, radius: 8 };
    window.pJSDom?.[0]?.pJS.fn.modes.repulseParticle(near);
    return near.x;
  });
  expect(unchanged).toBe(320);
  await page.getByRole('button', { name: '選單', exact: true }).press('Enter');
  await page.getByRole('link', { name: '菜單', exact: true }).press('Enter'); await ready(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator(host)).toHaveAttribute('data-state', 'reduced');
  await expect(page.locator(`${host} canvas`)).toHaveCount(0);
  expect(await page.evaluate(() => window.pJSDom?.length)).toBe(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await ready(page);
  expect(await page.evaluate(() => window.pJSDom?.length)).toBe(1);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(() => page.evaluate(() => window.pJSDom?.[0]?.pJS.particles.array.length)).toBe(24);
  await page.setViewportSize({ width: 320, height: 568 });
  await expect.poll(() => page.evaluate(() => window.pJSDom?.[0]?.pJS.particles.array.length)).toBe(9);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test('initial reduced motion skips all decoration resources; blocked script leaves navigation usable', async ({ page }) => {
  let resources = 0;
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path === '/vendor/particles.js/particles-2.0.0.min.js' || path === '/design/sakura-petals.png') resources++;
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/about');
  await expect(page.locator(host)).toHaveAttribute('data-state', 'reduced');
  expect(resources).toBe(0);
  await page.route('**/particles-2.0.0.min.js', route => route.abort());
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator(host)).toHaveAttribute('data-state', 'unavailable');
  await expect(page.locator('.public-loading')).toHaveCount(0);
  await page.getByRole('link', { name: '店員介紹', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: '店員介紹', exact: true })).toBeVisible();
  await expect(page.locator(`${host} canvas`)).toHaveCount(0);
});

test('petals drift opposite the scroll direction, then return to the natural fall', async ({page}) => {
  await page.goto('/about'); await ready(page);
  for (const width of [1440,390]) {
    await page.setViewportSize({width,height:844});
    await expect.poll(() => page.evaluate(() => window.pJSDom?.[0]?.pJS.particles.array.length)).toBe(width===1440?24:9);
    const movement = await page.evaluate(async () => {
      const p = window.pJSDom?.[0]?.pJS;
      if (!p) throw new Error('missing instance');
      const wait = (ms:number) => new Promise<void>(resolve=>setTimeout(resolve,ms));
      const measure = async (to?:number) => {
        for (const petal of p.particles.array) {petal.x=p.canvas.w/2;petal.y=p.canvas.h/2;}
        const initialAverage = p.particles.array.reduce((sum,petal)=>sum+petal.y,0)/p.particles.array.length;
        if (to!==undefined) window.scrollTo({top:to,behavior:'instant'});
        await wait(180);
        return p.particles.array.reduce((sum,petal)=>sum+petal.y,0)/p.particles.array.length-initialAverage;
      };
      window.scrollTo({top:0,behavior:'instant'});
      await wait(1300);
      const steady = await measure();
      const downward = await measure(560);
      await wait(1300);
      const beforeUp = window.scrollY;
      const upward = await measure(0);
      await wait(1300);
      const settled = await measure();
      return {steady,downward,beforeUp,upward,settled};
    });
    expect(movement.beforeUp).toBeGreaterThan(100);
    expect(movement.steady).toBeGreaterThan(0);
    expect(movement.downward).toBeLessThan(-2);
    expect(movement.upward).toBeGreaterThan(movement.steady+5);
    expect(movement.settled).toBeGreaterThan(0);
    expect(Math.abs(movement.settled-movement.steady)).toBeLessThan(4);
  }
});
