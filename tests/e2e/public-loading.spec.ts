import { expect, test } from '@playwright/test';

test('fast public pages keep their minimum presentation time before fading', async ({page}) => {
  await page.clock.install();
  await page.route('**/api/public/rankings', route => route.fulfill({json:{data:{month:'2026-12',entries:[]}}}));
  await page.goto('/about');
  const entrance = page.getByRole('dialog', {name:'朧月館', exact:true});
  await expect(entrance).toBeVisible();
  await page.clock.runFor(1000);
  await expect(entrance).not.toHaveClass(/is-leaving/);
  await page.clock.runFor(850);
  await expect(entrance).toHaveClass(/is-leaving/);
  await page.clock.runFor(200);
  await expect(entrance).toHaveCount(0);
  await page.getByRole('link', {name:'排行榜', exact:true}).click();
  const next = page.getByRole('dialog', {name:'片刻，續一席月夜', exact:true});
  await expect(next).toBeVisible();
  await page.clock.runFor(400);
  await expect(next).not.toHaveClass(/is-leaving/);
  await page.clock.runFor(450);
  await expect(next).toHaveClass(/is-leaving/);
  await page.clock.runFor(200);
  await expect(next).toHaveCount(0);
  await expect(page.locator('main')).toBeFocused();
});

test('slow public loading waits for requests without restarting its minimum time', async ({page}) => {
  await page.clock.install();
  await page.setViewportSize({width:390,height:844});
  let releaseStaff = () => {}, releaseMenu = () => {};
  let staffReads = 0, menuReads = 0;
  const staffReady = new Promise<void>(resolve => {releaseStaff=resolve;});
  const menuReady = new Promise<void>(resolve => {releaseMenu=resolve;});
  await page.route('**/api/public/staff', async route => {
    staffReads++; await staffReady;
    await route.fulfill({json:{data:{}}});
  });
  await page.route('**/api/public/menu', async route => {
    menuReads++; await menuReady;
    await route.fulfill({status:503,json:{error:{code:'TEST_UNAVAILABLE',message:'合成測試：菜單暫時無法讀取'}}});
  });
  await page.goto('/staff');
  const entrance=page.getByRole('dialog',{name:'朧月館',exact:true});
  await expect(entrance).toBeVisible();
  await expect(entrance.getByRole('button')).toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(entrance).toBeFocused();
  expect(await page.locator('body').evaluate(el=>el.style.overflow)).toBe('hidden');
  await page.clock.runFor(2500);
  await expect(entrance).not.toHaveClass(/is-leaving/);
  const initialStaffReads = staffReads;
  releaseStaff();
  await page.getByText('目前沒有公開的店員資料',{exact:true}).waitFor({state:'attached'});
  await page.clock.runFor(200);
  await expect(entrance).toHaveCount(0);
  await expect(page.getByText('目前沒有公開的店員資料',{exact:true})).toBeVisible();
  await expect(page.locator('main')).toBeFocused();
  await page.getByRole('button',{name:'選單',exact:true}).click();
  await page.getByRole('link',{name:'菜單',exact:true}).click();
  const next=page.getByRole('dialog',{name:'片刻，續一席月夜',exact:true});
  await expect(next).toBeVisible();
  await expect(next.getByRole('button')).toHaveCount(0);
  await page.clock.runFor(1200);
  await expect(next).not.toHaveClass(/is-leaving/);
  const initialMenuReads = menuReads;
  releaseMenu();
  await page.getByRole('alert', {includeHidden:true}).waitFor({state:'attached'});
  await page.clock.runFor(200);
  await expect(next).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('合成測試：菜單暫時無法讀取');
  await expect(page.locator('main')).toBeFocused();
  expect(await page.locator('body').evaluate(el=>el.style.overflow)).toBe('');
  expect(initialStaffReads).toBeGreaterThan(0); expect(initialMenuReads).toBeGreaterThan(0);
  expect(staffReads).toBe(initialStaffReads); expect(menuReads).toBe(initialMenuReads);
});

test('reduced motion skips the decorative minimum on a ready page', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.clock.install();
  await page.goto('/about');
  await page.clock.runFor(100);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('main')).toBeFocused();
});

test('reduced motion stops the umbrella and Escape leaves the request running', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  let release = () => {};
  const ready = new Promise<void>(resolve => {release=resolve;});
  await page.route('**/api/public/staff', async route => {
    await ready; await route.fulfill({json:{data:{}}});
  });
  await page.goto('/staff');
  const loading=page.getByRole('dialog',{name:'朧月館',exact:true});
  await expect(loading).toBeVisible();
  expect(await loading.locator('img').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  await page.keyboard.press('Escape');
  await expect(loading).toHaveCount(0);
  await expect(page.getByRole('status').filter({hasText:'載入店員資料中'})).toBeVisible();
  expect(await page.locator('body').evaluate(el=>el.style.overflow)).toBe('');
  release();
  await expect(page.getByText('目前沒有公開的店員資料',{exact:true})).toBeVisible();
});


test('initial and subsequent loading release content after 30 seconds without extra requests', async ({page}) => {
  await page.clock.install();
  let releaseStaff = () => {}, releaseMenu = () => {};
  let staffReads = 0, menuReads = 0;
  const staffReady = new Promise<void>(resolve => { releaseStaff = resolve; });
  const menuReady = new Promise<void>(resolve => { releaseMenu = resolve; });
  await page.route('**/api/public/staff', async route => {
    staffReads++; await staffReady;
    await route.fulfill({json:{data:{}}});
  });
  await page.route('**/api/public/menu', async route => {
    menuReads++; await menuReady;
    await route.fulfill({status:503,json:{error:{code:'TEST_UNAVAILABLE',message:'合成逾時後錯誤'}}});
  });
  await page.goto('/staff');
  const entrance = page.getByRole('dialog', {name:'朧月館',exact:true});
  await expect(entrance).toBeVisible();
  await page.clock.runFor(29_000);
  await expect(entrance).toBeVisible();
  await page.clock.runFor(1_100);
  await expect(entrance).toHaveCount(0);
  await expect(page.locator('main')).toBeFocused();
  await expect(page.getByRole('link',{name:'排行榜',exact:true})).toBeVisible();
  expect(await page.locator('body').evaluate(el => el.style.overflow)).toBe('');
  const initialStaffReads = staffReads;
  releaseStaff();
  await expect(page.getByText('目前沒有公開的店員資料',{exact:true})).toBeVisible();
  await expect(entrance).toHaveCount(0);
  await page.getByRole('link',{name:'菜單',exact:true}).click();
  const next = page.getByRole('dialog',{name:'片刻，續一席月夜',exact:true});
  await expect(next).toBeVisible();
  await expect(next.getByRole('button')).toHaveCount(0);
  await page.clock.runFor(29_000);
  await expect(next).toBeVisible();
  await page.clock.runFor(1_100);
  await expect(next).toHaveCount(0);
  await expect(page.locator('main')).toBeFocused();
  const initialMenuReads = menuReads;
  releaseMenu();
  await expect(page.getByRole('alert')).toContainText('合成逾時後錯誤');
  expect(initialStaffReads).toBeGreaterThan(0); expect(initialMenuReads).toBeGreaterThan(0);
  expect(staffReads).toBe(initialStaffReads); expect(menuReads).toBe(initialMenuReads);
});
